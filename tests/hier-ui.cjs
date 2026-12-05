// ④ 階層式分類前端（Phase 2）端對端測試：node tests/hier-ui.cjs   （需先 node scripts/build.mjs；使用 dist，真實 ONNX 分片）
// 桌面 Chromium 的手機 viewport 只是版面模擬，不是手機真機測試。
const { chromium } = require('playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), FX = path.join(__dirname, 'fixtures'), SHOT = path.join(ROOT, 'docs/screenshots');
const ref = JSON.parse(fs.readFileSync(path.join(FX, 'hier_ref.json'), 'utf8')), spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/parrot_hier_spec.json'), 'utf8'));
const idx = (k) => ref.images.findIndex((x) => x.key === k), R = (m, k) => ref.models[m].rows[idx(k)];
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png' };
const log = [];
const server = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); log.push({ method: q.method, path: u.pathname }); let p = u.pathname; if (p.endsWith('/')) p += 'index.html'; try { const b = fs.readFileSync(path.join(DIST, p)); r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Content-Length': b.length }); r.end(b); } catch { r.writeHead(404); r.end(); } });
const results = []; const ok = (c, m) => { if (!c) throw new Error(m); }; const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || ''} 期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}`); };
async function t(name, fn) { const t0 = Date.now(); try { await fn(); results.push({ name, ok: true }); console.log('✔', name, `(${((Date.now() - t0) / 1000).toFixed(1)}s)`); } catch (e) { results.push({ name, ok: false, err: String(e.message).split('\n').filter(Boolean)[0] }); console.log('✖', name, '→', String(e.message).split('\n').filter(Boolean).slice(0, 2).join(' | ')); } }
const junk = (page) => page.evaluate(() => { const bad = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (/\b(null|undefined)\b|NaN|\[object|Infinity/.test(n.nodeValue) && !(n.parentElement && n.parentElement.closest('script,style,noscript'))) bad.push(n.nodeValue.trim().slice(0, 60)); return bad; });
const SHARD = /\/models\/hier\/.*\.part\d{3}$/, ENGINE = /\.onnx$|\.wasm$|ort\.wasm\.min\.mjs|ort-wasm/;

(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://localhost:${server.address().port}/index.html`; const browser = await chromium.launch(), errors = [];
  const open = async (vp = { width: 1280, height: 900 }) => { const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block' }); const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(base + '#/model/hier'); await p.waitForSelector('#live-hier'); return { ctx, p }; };
  const pick = (p, id) => p.click(`[data-sample="${id}"]`);
  const final = (p) => p.locator('#hl-result').getAttribute('data-leaf');
  const go = async (p) => { await p.waitForTimeout(150); if (await p.locator('#hl-run').isEnabled()) await p.click('#hl-run'); await wait(p); };
  const wait = (p) => p.waitForSelector('#hl-result', { timeout: 120000 });
  const leaf = (p) => p.locator('#hl-leaves .prog b').evaluateAll((bs) => bs.map((b) => +b.dataset.p));
  const stageP = (p) => p.locator('#hl-stages .stage').evaluateAll((s) => s.map((x) => [...x.querySelectorAll('b[data-p]')].map((b) => +b.dataset.p)));
  const close = (a, b, e, m) => { ok(a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= e), m + '：' + JSON.stringify(a) + ' vs ' + JSON.stringify(b)); };

  await t('第四分頁可開啟；中英文標題；預設 ConvNeXt-Tiny、可選 ResNet18；顯示兩個模型大小與離線說明', async () => {
    const { ctx, p } = await open(); const tx = await p.locator('#live-hier').innerText();
    ok(/階層式分類 Hierarchical Classification/.test(tx), '中英文標題'); await p.click('#hl-arch summary'); const ax = await p.locator('#hl-arch').innerText(); ok(/Shared Backbone/.test(ax) && /Five Parallel Binary Heads/.test(ax) && /Final Argmax/.test(ax), '架構（展開後）');
    eq(await p.getAttribute('#hl-model-convnext_tiny', 'aria-pressed'), 'true'); eq(await p.getAttribute('#hl-model-resnet18', 'aria-pressed'), 'false');
    ok(/約 106 MiB/.test(tx) && /約 43 MiB/.test(tx) && /768 維/.test(tx) && /512 維/.test(tx), '模型大小與特徵維度');
    ok(/ConvNeXt-Tiny 模型較大，低記憶體裝置建議使用 ResNet18。/.test(tx), '低記憶體提示'); ok(/輕量離線 ZIP 不包含階層式模型/.test(tx), '離線說明');
    await p.click('#hl-model-resnet18'); eq(await p.getAttribute('#hl-model-resnet18', 'aria-pressed'), 'true'); ok(await p.locator('#hl-bigwarn').count() === 0, '選 ResNet18 後不再顯示大型模型提示');
    ok((await junk(p)).length === 0, '不應出現 null／undefined／NaN'); ok(!(await p.locator('#live-hier').innerHTML()).includes('hier-lab'), ''); await ctx.close();
  });
  await t('Lazy Loading：進入網站、瀏覽各分頁、開啟第四分頁、選擇範例照片與切換模型都不請求任何階層模型分片、ONNX 或推論引擎', async () => {
    const n0 = log.length; const { ctx, p } = await open(); await p.click('#hl-model-resnet18'); await p.click('#hl-model-convnext_tiny'); await pick(p, 'himmel-01'); await p.waitForTimeout(600);
    for (const s of ['binary', 'multi', 'yolo', 'compare', 'hier']) { await p.click('#t2-tab-' + s); await p.waitForTimeout(100); }
    await p.click('#main-tab-metrics'); await p.waitForTimeout(200);
    const seen = log.slice(n0).map((r) => r.path); ok(!seen.some((x) => SHARD.test(x) || ENGINE.test(x)), '不應請求：' + seen.filter((x) => SHARD.test(x) || ENGINE.test(x))); await ctx.close();
  });
  await t('選範例照片但不按執行：不顯示任何分數（沒有假機率）；上傳照片可用', async () => {
    const { ctx, p } = await open(); await pick(p, 'mochi-01'); ok(await p.locator('#hl-result').count() === 0); ok(/不會顯示任何分數|按「▶ 執行真實推論」/.test(await p.locator('#hl-out').innerText()));
    await p.locator('#live-file').setInputFiles(path.join(FX, 'synth_landscape.png')); ok(await p.locator('#live-hier .imgbox img').count() === 1); ok(await p.locator('#hl-result').count() === 0);
    await p.click('#hl-model-resnet18'); await go(p); const r = R('resnet18', 'fixture:synth_landscape.png'); close(await leaf(p), r.leafProbs, 1e-4, '上傳影像的六類分數'); eq(await final(p), r.leaf); await ctx.close();
  });

  let shared;
  await t('ResNet18 真實推論：載入進度（下載→驗證→初始化）、五個分類頭完整顯示、六類分數與 PyTorch 一致', async () => {
    const { ctx, p } = await open(); shared = { ctx, p }; const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: 25 * 1024 * 1024, uploadThroughput: 1024 * 1024 });
    await p.click('#hl-model-resnet18'); await pick(p, 'himmel-01'); await p.click('#hl-run'); const vals = [], stages = new Set();
    for (let i = 0; i < 200; i++) { const v = await p.evaluate(() => ({ n: document.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow'), s: document.querySelector('#hl-stage')?.textContent, d: !!document.querySelector('#hl-result') })); if (v.n != null) vals.push(+v.n); if (v.s) stages.add(v.s); if (v.d) break; await p.waitForTimeout(40); }
    await wait(p); for (let i = 1; i < vals.length; i++) ok(vals[i] >= vals[i - 1], '進度倒退'); ok([...stages].some((s) => /下載模型分片中/.test(s)), '下載階段：' + [...stages]);
    const r = R('resnet18', 'sample:himmel-01'), sp = await stageP(p); eq(sp.length, 5, '五個分類頭'); sp.forEach((s) => eq(s.length, 2, '正負類兩個分數')); sp.forEach((s) => ok(Math.abs(s[0] + s[1] - 1) < 1e-9));
    const pr = r.logits.map((x) => 1 / (1 + Math.exp(-x))); close(sp.map((s) => s[0]), pr, 1e-5, 'p1–p5'); close(await leaf(p), r.leafProbs, 1e-5, '六類路徑機率'); eq(await final(p), r.leaf); eq(await p.locator('#hl-result').getAttribute('data-three'), r.three);
    const tx = await p.locator('#hl-result').innerText(); for (const s of ['Is it a bird?', 'Is it a parrot?', 'Is it a budgerigar?', 'Is it one of our budgerigars?', 'Himmel or Mochi?', 'Non-Bird', 'Other Parrot', 'Own Budgerigar']) ok(tx.includes(s), '缺少 ' + s);
    ok(/共享同一個 Backbone/.test(tx) && /平行/.test(tx) && /模型分數，不是校準後的機率/.test(tx)); ok((await junk(p)).length === 0);
    await p.screenshot({ path: path.join(SHOT, '19-hier-live-desktop.png'), fullPage: true });
  });
  await t('非鳥類影像：S1 偏低時仍完整顯示 S2–S5；最終答案＝六類 Argmax（不是三類合併 Argmax）；公式代入實際 p 值', async () => {
    const { p } = shared; await pick(p, 'non-bird-01'); await go(p); const r = R('resnet18', 'sample:non-bird-01'); close(await leaf(p), r.leafProbs, 1e-5, '六類'); eq((await stageP(p)).length, 5);
    eq(await final(p), r.leaf); await p.click('#hl-formula summary'); const f = await p.locator('#hl-formula').innerText(); ok(/Himmel = p1 × p2 × p3 × p4 × p5 = /.test(f) && /Non-Bird = 1 − p1|Non Bird = 1 − p1|Non-Bird/.test(f) && /0\.\d{3} × 0\.\d{3}/.test(f), f.slice(0, 200));
    await p.click('#hl-three summary'); ok(/進階：三類合併分布/.test(await p.locator('#hl-three').innerText()));
  });
  await t('Hard／Soft 切換：不重新推論、不發出任何網路請求；Hard 顯示路徑與停止位置；五個分類頭仍完整保留', async () => {
    const { p } = shared; await p.evaluate(() => { window.__pc = 0; const o = PG.LiveHier.predict; PG.LiveHier.predict = function () { window.__pc++; return o.apply(this, arguments); }; });
    const n0 = log.length, before = await leaf(p); await p.click('#hl-m-hard'); await p.waitForSelector('#hl-hardpath'); const items = await p.locator('#hl-hardpath li').evaluateAll((l) => l.map((x) => x.dataset.state)); eq(items.length, 5);
    ok(items[0] === 'pass' || items[0] === 'stop'); const st = items.indexOf('stop'); if (st >= 0) ok(items.slice(st + 1).every((s) => s === 'skipped'), '停止後的階段應為未採用：' + items); eq((await stageP(p)).length, 5); close(await leaf(p), before, 0, '六類分數不變');
    ok(/Hard 決策（教學比較，固定門檻 0\.5）/.test(await p.locator('#hl-final').innerText())); ok(/沒有節省運算/.test(await p.locator('#hl-hardpath').innerText()));
    await p.click('#hl-m-soft'); ok(await p.locator('#hl-hardpath').count() === 0); eq(await p.evaluate(() => window.__pc), 0, 'predict 呼叫次數'); eq(log.slice(n0).length, 0, '切換期間的網路請求數'); await p.screenshot({ path: path.join(SHOT, '19-hier-live-soft-only.png') }).catch(() => {});
  });
  await t('Hard 與 Soft 結果不同時清楚說明差異（ResNet18＋both-02：Soft＝Non_Bird、Hard＝Mochi）', async () => {
    const { p } = shared; await pick(p, 'both-02'); await go(p); const r = R('resnet18', 'sample:both-02'); eq(await final(p), r.leaf); ok(r.leaf !== 'Mochi'); await p.click('#hl-m-hard'); const tx = await p.locator('#hl-differ').innerText();
    ok(/Hard 與 Soft 的答案不同/.test(tx) && /Non Bird/.test(tx) && /Mochi/.test(tx) && /忽略/.test(tx), tx); await p.click('#hl-m-soft'); ok(/提示：若改用「Hard/.test(await p.locator('#hl-differ-note').innerText()));
    await pick(p, 'himmel-01'); await go(p); await p.click('#hl-m-hard'); ok(await p.locator('#hl-differ').count() === 0 && await p.locator('#hl-same').count() === 1); await p.click('#hl-m-soft');
  });
  await t('ConvNeXt-Tiny（預設）：切換模型時清除舊結果；真實推論與 PyTorch 一致；Hard（non-bird-01）與 Soft 不同', async () => {
    const { p } = shared; await p.click('#hl-model-convnext_tiny'); ok(await p.locator('#hl-result').count() === 0, '切換 Backbone 後不得保留舊模型的結果'); await pick(p, 'other-bird-02'); await go(p);
    eq(await p.locator('#hl-result').getAttribute('data-model'), 'convnext_tiny'); const r = R('convnext_tiny', 'sample:other-bird-02'); close(await leaf(p), r.leafProbs, 1e-5, '六類'); eq(await final(p), r.leaf); eq(await p.locator('#hl-result').getAttribute('data-hard-leaf'), 'Himmel');
    ok(await p.locator('#hl-ready').count() === 1); ok(await p.locator('#hl-model-resnet18').innerText().then((x) => !/已載入/.test(x)), 'ResNet18 已被釋放，不應顯示已載入');
    const cur = await p.evaluate(() => PG.LiveHier.currentModel); eq(cur, 'convnext_tiny');
    await pick(p, 'himmel-04'); await go(p); await p.click('#hl-three summary'); ok(/合併後最高分的類別/.test(await p.locator('#hl-three').innerText()) && /不同/.test(await p.locator('#hl-three').innerText()), '三類合併差異說明');
    await p.screenshot({ path: path.join(SHOT, '19-hier-live-convnext.png'), fullPage: true });
  });
  await t('模型切換競態：ConvNeXt 下載到一半改選 ResNet18 → 舊下載被取消、不顯示 ConvNeXt 結果、ResNet18 正常完成', async () => {
    const { ctx, p } = await open(); await p.route('**/models/hier/convnext_tiny/**', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
    await pick(p, 'mochi-01'); await p.click('#hl-run'); await p.waitForSelector('#hl-stage'); await p.click('#hl-model-resnet18'); ok(await p.locator('#hl-result').count() === 0); await go(p);
    eq(await p.locator('#hl-result').getAttribute('data-model'), 'resnet18'); eq(await p.evaluate(() => PG.LiveHier.currentModel), 'resnet18'); const r = R('resnet18', 'sample:mochi-01'); eq(await final(p), r.leaf); ok(await p.locator('#hl-error').count() === 0, '取消不應顯示錯誤');
    await p.waitForTimeout(3500); eq(await p.locator('#hl-result').getAttribute('data-model'), 'resnet18', '延遲抵達的舊請求不得覆蓋結果'); await ctx.close();
  });
  await t('ConvNeXt 載入失敗：清楚的錯誤、重新嘗試、改用 ResNet18 按鈕；不默默切換；失敗後 Session 與狀態被清理', async () => {
    const { ctx, p } = await open(); await p.route('**/models/hier/convnext_tiny/**', (route) => route.fulfill({ status: 500, body: 'x' })); await pick(p, 'himmel-02'); await p.click('#hl-run'); await p.waitForSelector('#hl-error', { timeout: 60000 });
    const tx = await p.locator('#hl-error').innerText(); ok(/ConvNeXt-Tiny 無法完成/.test(tx) && /HTTP 500/.test(tx) && /不會自動切換/.test(tx), tx); eq(await p.getAttribute('#hl-model-convnext_tiny', 'aria-pressed'), 'true', '不得默默切換'); ok(await p.locator('#hl-retry').count() === 1 && await p.locator('#hl-fallback').count() === 1);
    eq(JSON.stringify(await p.evaluate(() => [PG.LiveHier.isReady(), PG.LiveHier.currentModel])), '[false,null]'); ok(await p.locator('#hl-result').count() === 0);
    await p.unroute('**/models/hier/convnext_tiny/**'); await p.click('#hl-retry'); await wait(p); eq(await p.locator('#hl-result').getAttribute('data-model'), 'convnext_tiny', '重試成功後才顯示 ConvNeXt'); await ctx.close();
  });
  await t('ConvNeXt 失敗後按「改用 ResNet18」：明確切換並標示 ResNet18', async () => {
    const { ctx, p } = await open(); await p.route('**/models/hier/convnext_tiny/**', (route) => route.abort('connectionreset')); await pick(p, 'himmel-02'); await p.click('#hl-run'); await p.waitForSelector('#hl-error', { timeout: 60000 }); ok(/網路連線失敗/.test(await p.locator('#hl-error').innerText()));
    await p.click('#hl-fallback'); await wait(p); eq(await p.locator('#hl-result').getAttribute('data-model'), 'resnet18'); eq(await p.getAttribute('#hl-model-resnet18', 'aria-pressed'), 'true'); ok(/ResNet18/.test(await p.locator('#hl-result .badge.live').innerText())); await ctx.close();
  });
  await t('推論階段失敗（例如影像無法解碼）→ 顯示錯誤與重新嘗試／改用 ResNet18，不顯示舊結果', async () => {
    const { ctx, p } = await open(); await p.click('#hl-model-resnet18'); await pick(p, 'himmel-01'); await go(p);
    await p.evaluate(() => { PG.LiveHier.predict = () => Promise.reject(new Error('測試用：推論失敗')); }); await p.click('#hl-run'); await p.waitForSelector('#hl-error'); ok(/測試用：推論失敗/.test(await p.locator('#hl-error').innerText())); ok(await p.locator('#hl-result').count() === 0); await ctx.close();
  });
  const eng = (p) => p.evaluate(() => ({ ready: PG.LiveHier.isReady(), cur: PG.LiveHier.currentModel, status: PG.LiveHier.status }));
  await t('Session 釋放：離開第四分頁（切換子分頁）釋放階層模型 Session；回來可重新載入並推論；模型①②不受影響', async () => {
    const { ctx, p } = await open(); await p.click('#hl-model-resnet18'); await pick(p, 'himmel-01'); await go(p); eq((await eng(p)).cur, 'resnet18');
    await p.click('#t2-tab-yolo'); await p.waitForFunction(() => !PG.LiveHier.isReady(), null, { timeout: 5000 }); eq(JSON.stringify(await eng(p)), JSON.stringify({ ready: false, cur: null, status: 'idle' }));
    ok(await p.locator('#hl-result').count() === 0, '其他分頁不得出現第四分頁的結果');
    await p.click('#t2-tab-hier'); await p.waitForSelector('#live-hier'); ok(await p.locator('#hl-ready').count() === 0, '回來時不應顯示已載入');
    await p.click('#hl-model-resnet18'); await go(p); eq(await final(p), R('resnet18', 'sample:himmel-01').leaf); eq((await eng(p)).cur, 'resnet18');
    await p.click('#main-tab-metrics'); await p.waitForFunction(() => !PG.LiveHier.isReady(), null, { timeout: 5000 }); await ctx.close();
  });
  await t('離開第四分頁時取消下載：不再請求分片、不建立 Session、不顯示結果、沒有錯誤', async () => {
    const { ctx, p } = await open(); let n = 0; await p.route('**/models/hier/convnext_tiny/**', async (route) => { n++; await new Promise((r) => setTimeout(r, 800)); await route.continue(); });
    await pick(p, 'mochi-01'); await p.click('#hl-run'); await p.waitForSelector('#hl-stage'); await p.waitForTimeout(500); await p.click('#t2-tab-binary'); await p.waitForTimeout(4500);
    const e = await eng(p); ok(!e.ready && e.cur === null && e.status !== 'error', JSON.stringify(e)); ok(n < 5, '取消後不應繼續請求所有分片：' + n); ok(await p.locator('#hl-result, #hl-error').count() === 0);
    await p.click('#t2-tab-hier'); await p.unroute('**/models/hier/convnext_tiny/**'); await p.click('#hl-model-resnet18'); await pick(p, 'mochi-01'); await go(p); eq(await final(p), R('resnet18', 'sample:mochi-01').leaf); await ctx.close();
  });
  await t('推論進行中離開分頁：等推論結束才釋放 Session；結果不會出現在其他分頁；之後 Session 已釋放', async () => {
    const { ctx, p } = await open(); await p.click('#hl-model-resnet18'); await pick(p, 'himmel-01'); await go(p);
    await p.evaluate(() => { const d = PG.LiveUtil.decode; PG.LiveUtil.decode = function () { const a = arguments, t = this; return new Promise((r) => setTimeout(r, 1500)).then(() => d.apply(t, a)); }; window.__pending = 0; const o = PG.LiveHier.predict; PG.LiveHier.predict = function () { window.__pending++; return o.apply(this, arguments).finally(() => window.__pending--); }; });
    await pick(p, 'mochi-01'); await p.waitForTimeout(300); ok(await p.evaluate(() => window.__pending) === 1, '推論應進行中'); await p.click('#t2-tab-yolo'); await p.waitForTimeout(300);
    ok((await eng(p)).ready === true, '推論尚未結束時不得釋放 Session'); await p.waitForFunction(() => !PG.LiveHier.isReady(), null, { timeout: 10000 }); eq(await p.evaluate(() => window.__pending), 0, '推論先結束');
    ok(await p.locator('#hl-result').count() === 0 && (await p.locator('.callout.bad').count()) === 0, '其他分頁不得出現舊結果或錯誤'); await ctx.close();
  });
  await t('快速切換分頁與模型 12 次：沒有例外、最後狀態一致、只剩 0–1 個 Session', async () => {
    const { ctx, p } = await open(); await p.click('#hl-model-resnet18'); await pick(p, 'himmel-01'); await go(p);
    for (let i = 0; i < 12; i++) { await p.click(['#t2-tab-yolo', '#t2-tab-hier', '#t2-tab-multi', '#t2-tab-hier'][i % 4]); if (i % 4 === 3) { await p.click('#hl-model-' + (i % 8 === 3 ? 'convnext_tiny' : 'resnet18')); } }
    await p.click('#t2-tab-compare'); await p.waitForFunction(() => !PG.LiveHier.isReady(), null, { timeout: 10000 }); await p.waitForTimeout(500); ok((await eng(p)).status !== 'error'); await ctx.close();
  });
  await t('研究成果：兩種 Backbone 指標、挑戰測試集三類／六類、S1 負類 Recall 說明、原始 PyTorch 標示、不宣稱公平對照', async () => {
    const { ctx, p } = await open(); await p.click('#hl-research-card summary'); await p.waitForSelector('#hl-metrics'); const tx = await p.locator('#hl-research').innerText();
    for (const s of ['90.0%（45/50）', '96.0%（48/50）', '0.9078', '0.9585', '0.9804', '0.9933', '88.0%（44/50）', '0.9009', '0.8437', '0.9786', '0.9799', '5/6', '6/6', '4/6']) ok(tx.includes(s), '缺少 ' + s);
    ok(/原始 PyTorch 研究結果/.test(tx) && /不是在瀏覽器上重新評估/.test(tx) && /50 張/.test(tx) && /6 張/.test(tx)); ok(/並非全面領先/.test(tx) && /驗證集三類 Macro F1/.test(tx) && /不把它當成已完整驗證的公平對照/.test(tx)); ok(/S1 的非鳥類 Recall 偏低/.test(await p.locator('#hl-stage-metrics').innerHTML().then((h) => h.replace(/<[^>]+>/g, ''))));
    const j = fs.readFileSync(path.join(ROOT, 'models/parrot_hier_research.json'), 'utf8'); ok(!/[A-Z]:\\|\/home\/|\.csv|manifest/i.test(j), '研究摘要不得含路徑／檔名'); await ctx.close();
  });
  await t('既有功能不退化：①②③ 分頁可開、④ 下方的教學模擬仍可操作；階層式 hier-lab 不在 dist', async () => {
    const { ctx, p } = await open(); await p.click('#hier-sim summary'); ok(await p.locator('svg.arch').count() >= 1 && await p.locator('#sl-p1').count() === 1); await p.locator('#sl-p2').fill('10'); for (const s of ['binary', 'multi', 'yolo']) { await p.click('#t2-tab-' + s); await p.waitForSelector('.panel > *'); }
    ok(!fs.existsSync(path.join(DIST, 'hier-lab.html')), 'hier-lab.html 不得進入 dist'); await ctx.close();
  });
  for (const w of [320, 360, 375, 412]) await t(`手機版面（${w}px viewport 模擬，非真機）：結果頁無橫向捲動、表格與長條可讀`, async () => {
    const { ctx, p } = await open({ width: w, height: 800 }); await p.click('#hl-model-resnet18'); await pick(p, 'non-bird-02'); await go(p); await p.click('#hl-m-hard'); await p.click('#hl-formula summary'); await p.click('#hl-research-card summary'); await p.click('#hl-stage-metrics summary'); await p.waitForSelector('#hl-stage-convnext');
    const ov = await p.evaluate(() => { const bad = []; const vw = document.documentElement.clientWidth; document.querySelectorAll('#live-hier *').forEach((e) => { if (e.closest('.table-scroll, .flow, .sgroups, .sgrid, details > .calc-lines')) return; const r = e.getBoundingClientRect(); if (r.width && r.right > vw + 1) bad.push(e.tagName + '.' + e.className + ' ' + Math.round(r.right)); }); return { sw: document.documentElement.scrollWidth, vw, bad: bad.slice(0, 5) }; });
    ok(ov.sw <= ov.vw + 1, `橫向捲動 ${ov.sw} > ${ov.vw}`); ok(ov.bad.length === 0, '超出畫面：' + ov.bad); const sc = await p.evaluate(() => [...document.querySelectorAll('#hl-metrics, #hl-stage-convnext')].map((t) => { const w = t.closest('.table-scroll'); return w ? w.scrollWidth - w.clientWidth : 0; })); ok(sc.every((x) => x <= 1), '表格需左右捲動：' + sc);
    if (w === 375) await p.screenshot({ path: path.join(SHOT, '19-hier-live-phone.png'), fullPage: true }); await ctx.close();
  });
  await t('頁面沒有 JavaScript 例外；全程只有同源 GET', async () => { ok(errors.length === 0, errors[0]); ok(log.every((r) => r.method === 'GET')); });
  await shared.ctx.close(); await browser.close(); server.close(); const pass = results.filter((r) => r.ok).length; console.log(`\n${pass}/${results.length} 通過`);
  fs.writeFileSync(path.join(ROOT, 'hier-ui-results.json'), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results }, null, 2)); process.exit(pass === results.length ? 0 : 1);
})();
