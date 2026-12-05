// 離線版本測試：node tests/offline.cjs
// 產生輕量版與完整版離線 ZIP（本機產物，不進 Git）→ 解壓縮 → 用 ZIP 內附的 scripts/serve.mjs 啟動 → 封鎖所有外部網路（只允許 localhost）→ 檢查功能。
// 完整版：ConvNeXt-Tiny 與 ResNet18 都能離線推論（結果與 PyTorch 參考一致）；輕量版：沒有階層分片，④ 顯示明確錯誤，模型①②仍可用。
const { chromium } = require('playwright'), { execSync, spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const ROOT = path.join(__dirname, '..'), ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/hier_ref.json'), 'utf8')), spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/parrot_hier_spec.json'), 'utf8'));
const results = []; const ok = (c, m) => { if (!c) throw new Error(m || '失敗'); };
async function t(name, fn) { const t0 = Date.now(); try { await fn(); results.push({ name, ok: true }); console.log('✔', name, `(${((Date.now() - t0) / 1000).toFixed(1)}s)`); } catch (e) { results.push({ name, ok: false, err: String(e.message).split('\n').filter(Boolean)[0] }); console.log('✖', name, '→', String(e.message).split('\n').filter(Boolean).slice(0, 2).join(' | ')); } }
const R = (m, k) => ref.models[m].rows[ref.images.findIndex((x) => x.key === k)];
const sizes = {};
(async () => {
  const lite = path.join(ROOT, 'release/AI_Research_Playground_offline.zip'), full = path.join(ROOT, 'release/AI_Research_Playground_offline_full.zip');
  await t('產生輕量版與完整版離線 ZIP；大小、分片數量；稽核（無權重／私人資料／Windows 路徑／hier-lab）', async () => {
    execSync('bash scripts/make-offline-zip.sh', { cwd: ROOT, stdio: 'pipe' }); execSync('bash scripts/make-offline-zip.sh --full', { cwd: ROOT, stdio: 'pipe' });
    sizes.lite = fs.statSync(lite).size; sizes.full = fs.statSync(full).size; const nl = execSync(`unzip -Z1 ${lite}`).toString().split('\n').filter((x) => /models\/hier\/.*\.part/.test(x)).length, nf = execSync(`unzip -Z1 ${full}`).toString().split('\n').filter((x) => /models\/hier\/.*\.part/.test(x)).length;
    ok(nl === 0, '輕量版不應含分片：' + nl); ok(nf === 7, '完整版應含 7 個分片：' + nf); ok(sizes.full - sizes.lite > 130 * 1048576, '完整版應比輕量版大約 149 MiB（壓縮後約 138 MiB）'); sizes.liteShards = nl; sizes.fullShards = nf;
    console.log(`   輕量版 ${(sizes.lite / 1048576).toFixed(1)} MiB，完整版 ${(sizes.full / 1048576).toFixed(1)} MiB`); execFileSync('node', [path.join(ROOT, 'scripts/audit-public.mjs'), lite, full], { cwd: ROOT, stdio: 'pipe' });
  });
  const browser = await chromium.launch();
  async function withEdition(zip, fn) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-off-')); execSync(`unzip -q ${zip} -d ${dir}`); const port = 18000 + Math.floor(Math.random() * 1000);
    const srv = spawn('node', ['scripts/serve.mjs', 'dist', String(port)], { cwd: dir, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }), external = [];
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (route) => { external.push(route.request().url()); route.abort('internetdisconnected'); });   // 停用外部網路
    const p = await ctx.newPage(); try { await fn(p, `http://localhost:${port}/index.html`, external); } finally { await ctx.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  }
  await t('完整版（外部網路已封鎖）：ResNet18 與 ConvNeXt-Tiny 都可離線完成真實推論，與 PyTorch 一致；沒有任何外部請求', async () => {
    await withEdition(full, async (p, base, external) => {
      await p.goto(base + '#/model/hier'); await p.waitForSelector('#live-hier');
      for (const [id, m] of [['resnet18', 'resnet18'], ['convnext_tiny', 'convnext_tiny']]) {
        await p.click('#hl-model-' + id); await p.click('[data-sample="himmel-01"]'); await p.waitForTimeout(150); await p.click('#hl-run'); await p.waitForSelector('#hl-result', { timeout: 120000 });
        const leaf = await p.locator('#hl-result').getAttribute('data-leaf'), lp = await p.locator('#hl-leaves .prog b').evaluateAll((b) => b.map((x) => +x.dataset.p)), r = R(m, 'sample:himmel-01');
        ok(leaf === r.leaf && lp.every((v, i) => Math.abs(v - r.leafProbs[i]) < 1e-5), id + ' 結果與 PyTorch 不一致');
      }
      ok(external.length === 0, '不應有外部請求：' + external);
    });
  });
  await t('輕量版（外部網路已封鎖）：不含階層分片；④ 顯示明確的錯誤與輕量版提示；模型②仍可離線推論', async () => {
    await withEdition(lite, async (p, base) => {
      await p.goto(base + '#/model/hier'); await p.waitForSelector('#live-hier'); await p.click('#hl-model-resnet18'); await p.click('[data-sample="himmel-01"]'); await p.waitForTimeout(150); await p.click('#hl-run'); await p.waitForSelector('#hl-error', { timeout: 60000 });
      const tx = await p.locator('#hl-error').innerText(); ok(/HTTP 404/.test(tx) && /輕量離線版/.test(tx) && /完整離線版/.test(tx), tx); ok(await p.locator('#hl-result').count() === 0);
      await p.goto(base + '#/model/multi'); await p.waitForSelector('#live-multi'); await p.click('[data-sample="himmel-01"]'); await p.waitForTimeout(150); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
    });
  });
  await browser.close(); const pass = results.filter((r) => r.ok).length; console.log(`\n${pass}/${results.length} 通過`);
  fs.writeFileSync(path.join(ROOT, 'offline-results.json'), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results, sizes }, null, 2)); process.exit(pass === results.length ? 0 : 1);
})();
