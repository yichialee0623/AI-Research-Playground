// V3.2.1 模式切換測試：② 真實／教學模擬、④ 三種模式；node tests/modes.cjs   （需先 node scripts/build.mjs；使用 dist，真實 ONNX 分片）
// 桌面 Chromium 的手機 viewport 只是版面模擬，不是手機真機測試。
const { chromium } = require('playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), FX = path.join(__dirname, 'fixtures'), SHOT = path.join(ROOT, 'docs/screenshots');
const ref = JSON.parse(fs.readFileSync(path.join(FX, 'hier_ref.json'), 'utf8')), spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/parrot_hier_spec.json'), 'utf8'));
const idx = (k) => ref.images.findIndex((x) => x.key === k), R = (m, k) => ref.models[m].rows[idx(k)];
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png' };
const log = [];
const server = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); log.push({ method: q.method, path: u.pathname }); let p = u.pathname; if (p.endsWith('/')) p += 'index.html'; try { const b = fs.readFileSync(path.join(DIST, p)); r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Content-Length': b.length }); r.end(b); } catch { r.writeHead(404); r.end(); } });

const results = []; const ok = (c, m) => { if (!c) throw new Error(m); }; const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || ''} 期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}`); };
async function t(name, fn) { const t0 = Date.now(); try { await fn(); results.push({ name, ok: true }); console.log('✔', name, `(${((Date.now() - t0) / 1000).toFixed(1)}s)`); } catch (e) { results.push({ name, ok: false, err: String(e.message).split('\n').filter(Boolean)[0] }); console.log('✖', name, '→', String(e.message).split('\n').filter(Boolean)[0]); } }
const ENGINE = /\.onnx$|\.wasm$|ort\.wasm\.min\.mjs|ort-wasm|\/models\/hier\//;
const engineReqs = (from) => log.slice(from).filter((r) => ENGINE.test(r.path)).map((r) => r.path);
const zh = { Normal: '正常', Benign: '良性', OPMD: 'OPMD', 'Oral Cancer': '口腔癌' };
(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://localhost:${server.address().port}/index.html`; const browser = await chromium.launch(), errors = [];
  const open = async (hash, vp = { width: 1280, height: 900 }) => { const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block' }); const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(base + hash); await p.waitForSelector('#t2-panel h3'); return { ctx, p }; };
  const pressed = (p, id) => p.locator('#' + id).getAttribute('aria-pressed');
  const noOverflow = async (p) => { const o = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]); ok(o[0] <= o[1] + 1, `橫向捲動 ${o[0]} > ${o[1]}`); };

  await t('① 二元分類：預設真實模型推論，兩個模式按鈕不變', async () => {
    const { ctx, p } = await open('#/model/binary'); eq(await pressed(p, 'bin-mode-live'), 'true'); eq(await pressed(p, 'bin-mode-sim'), 'false'); ok(await p.locator('#live-binary').count() === 1); await p.click('#bin-mode-sim'); ok(await p.locator('#bin-sim-banner').count() === 1); await ctx.close();
  });
  await t('② 多類別：預設真實模型推論；教學模擬不下載或執行任何模型', async () => {
    const { ctx, p } = await open('#/model/multi'); eq(await pressed(p, 'multi-mode-live'), 'true'); ok(await p.locator('#live-multi').count() === 1, '真實模式介面'); ok(await p.locator('#multi-sim-banner').count() === 0);
    const hidden = await p.locator('section[aria-label="共用影像選擇區"]').evaluate((e) => e.hidden); ok(hidden, '真實模式隱藏共用影像選擇區');
    const from = log.length; await p.click('#multi-mode-sim'); await p.waitForSelector('#multi-sim-banner');
    eq(await pressed(p, 'multi-mode-sim'), 'true'); ok(await p.locator('#live-multi').count() === 0, '殘留真實介面'); ok(await p.locator('.bars').count() === 1, '三類示意分數'); ok(await p.locator('.bars [role=listitem], .bars > *').count() >= 3);
    ok(await p.locator('.flow').count() === 1, '模型架構示意'); ok((await p.locator('#t2-panel').innerText()).includes('不是'), '標示非模型推論'); ok(!(await p.locator('section[aria-label="共用影像選擇區"]').evaluate((e) => e.hidden)), '教學模擬顯示共用影像選擇區');
    const txt = await p.locator('.bars').first().innerText(); ok(/Himmel/.test(txt) && /Mochi/.test(txt) && /Others/.test(txt));
    await p.locator('.picker .thumb').nth(2).click(); await p.waitForTimeout(300); ok(await p.locator('.bars').count() === 1);
    await p.waitForTimeout(500); eq(engineReqs(from).join(','), '', '教學模擬不得載入引擎或模型');
    await p.click('#multi-mode-live'); ok(await p.locator('#live-multi').count() === 1 && await p.locator('#multi-sim-banner').count() === 0, '切回後不殘留教學模擬'); await ctx.close();
  });
  await t('④ 三種模式：預設鸚鵡真實模型；口腔癌研究展示與教學模擬不觸發 ONNX／分片下載', async () => {
    const { ctx, p } = await open('#/model/hier'); eq(await pressed(p, 'hier-mode-parrot'), 'true'); ok(await p.locator('#live-hier').count() === 1 && await p.locator('#hl-run').count() === 1);
    const from = log.length; await p.click('#hier-mode-oral'); await p.waitForSelector('#oral-disclaimer');
    ok(await p.locator('#live-hier').count() === 0, '殘留鸚鵡真實介面'); ok((await p.locator('#oral-disclaimer').innerText()).includes('並非真實醫療影像推論，不提供醫療診斷'));
    ok(await p.locator('#head-table').count() === 1 && await p.locator('#sl-p1').count() === 1 && await p.locator('svg.arch').count() === 1); ok(await p.locator('#hier-sim-banner').count() === 0);
    ok(await p.locator('#formal-compare').count() === 1, '正式研究數據表'); ok((await p.locator('#t2-panel').innerText()).includes('768'), '768 維共享特徵');
    ok(await p.locator('section[aria-label="共用影像選擇區"]').evaluate((e) => e.hidden), '口腔癌模式不需要共用影像');
    await p.click('#hier-mode-sim'); await p.waitForSelector('#hier-sim-banner'); ok(await p.locator('#oral-disclaimer').count() === 0 && await p.locator('#head-table').count() === 0, '殘留口腔癌介面'); ok(await p.locator('#sl-p1').count() === 1);
    ok(!(await p.locator('section[aria-label="共用影像選擇區"]').evaluate((e) => e.hidden)), '教學模擬顯示共用影像'); await p.locator('.picker .thumb').first().click(); await p.waitForTimeout(300);
    eq(engineReqs(from).join(','), '', '非真實模式不得下載模型'); await p.click('#hier-mode-parrot'); ok(await p.locator('#live-hier').count() === 1 && await p.locator('#hier-sim-banner').count() === 0); await ctx.close();
  });
  await t('口腔癌研究展示：任意 p1／p2／p3 下四類路徑機率加總為 100%，Hard／Soft 比較正確', async () => {
    const { ctx, p } = await open('#/model/hier'); await p.click('#hier-mode-oral'); await p.waitForSelector('#sl-p1');
    for (const [a, b, c] of [[95, 90, 20], [0, 0, 0], [100, 100, 100], [50, 50, 50], [30, 70, 90], [60, 40, 99]]) {
      await p.locator('#sl-p1').fill(String(a)); await p.locator('#sl-p2').fill(String(b)); await p.locator('#sl-p3').fill(String(c));
      const sum = await p.evaluate(() => (document.querySelector('.calc-lines').innerText.match(/四類合計 = ([\d.]+)%/) || [])[1]); eq(+sum, 100, `${a}/${b}/${c} 加總`);
      const [p1, p2, p3] = [a, b, c].map((x) => x / 100), pr = [1 - p1, p1 * (1 - p2), p1 * p2 * (1 - p3), p1 * p2 * p3], names = ['Normal', 'Benign', 'OPMD', 'Oral Cancer'];
      const soft = names[pr.indexOf(Math.max(...pr))], hard = p1 < 0.5 ? 'Normal' : p2 < 0.5 ? 'Benign' : p3 < 0.5 ? 'OPMD' : 'Oral Cancer', hs = await p.locator('#oral-hardsoft').innerText();
      const hm = hs.match(/Hard[^：]*：[^→]*→\s*(\S[^\n]*)/), sm = hs.match(/正式決策\）：(\S[^\n]*)/); ok(hm && sm, '找不到 Hard/Soft 文字：' + hs); ok(hm[1].includes(zh[hard]), `Hard ${hm[1]} vs ${hard}`); ok(sm[1].includes(zh[soft]), `Soft ${sm[1]} vs ${soft}`);
    }
    await ctx.close();
  });
  await t('離開鸚鵡真實模型：進行中的推論結束後釋放 Session；快取保留；回來可重建（ResNet18）', async () => {
    const { ctx, p } = await open('#/model/hier'); await p.click('#hl-model-resnet18'); await p.click('[data-sample="himmel-01"]'); await p.waitForTimeout(200); await p.click('#hl-run'); await p.waitForSelector('#hl-result', { timeout: 120000 });
    const leaf = await p.locator('#hl-result').getAttribute('data-leaf'); eq(leaf, 'Himmel'); ok(await p.evaluate(() => PG.LiveHier.isReady()));
    await p.click('#hier-mode-oral'); await p.waitForFunction(() => !PG.LiveHier.isReady(), null, { timeout: 15000 }); await p.click('#hier-mode-parrot'); await p.waitForSelector('#live-hier'); ok(!(await p.evaluate(() => PG.LiveHier.isReady())), '返回後 Session 已釋放');
    await p.click('#hl-model-resnet18'); await p.click('[data-sample="himmel-01"]'); await p.waitForTimeout(200); await p.click('#hl-run'); await p.waitForSelector('#hl-result', { timeout: 120000 }); eq(await p.locator('#hl-result').getAttribute('data-leaf'), 'Himmel'); await ctx.close();
  });
  for (const w of [320, 375, 412]) await t(`手機版面（${w}px viewport 模擬，非真機）：② 教學模擬與 ④ 三種模式無橫向捲動`, async () => {
    const { ctx, p } = await open('#/model/multi', { width: w, height: 800 }); await p.click('#multi-mode-sim'); await p.waitForSelector('#multi-sim-banner'); await noOverflow(p);
    if (w === 375) await p.screenshot({ path: path.join(SHOT, '20-multi-sim-phone.png'), fullPage: true });
    await p.goto(base + '#/model/hier'); await p.waitForSelector('#hier-mode'); await noOverflow(p); await p.click('#hier-mode-oral'); await p.waitForSelector('#oral-disclaimer'); await noOverflow(p);
    if (w === 375) await p.screenshot({ path: path.join(SHOT, '21-hier-oral-phone.png'), fullPage: true });
    await p.click('#hier-mode-sim'); await p.waitForSelector('#hier-sim-banner'); await noOverflow(p); if (w === 375) await p.screenshot({ path: path.join(SHOT, '22-hier-sim-phone.png'), fullPage: true });
    await ctx.close();
  });
  await t('桌面截圖與全頁面無 null／undefined／NaN', async () => {
    const { ctx, p } = await open('#/model/multi'); await p.click('#multi-mode-sim'); await p.waitForSelector('#multi-sim-banner'); await p.screenshot({ path: path.join(SHOT, '20-multi-sim-desktop.png'), fullPage: true });
    const bad = async () => p.evaluate(() => /\b(null|undefined)\b|NaN|\[object/.test(document.getElementById('t2-panel').innerText));
    ok(!(await bad()));
    await p.goto(base + '#/model/hier'); await p.waitForSelector('#hier-mode'); await p.click('#hier-mode-oral'); await p.waitForSelector('#oral-disclaimer'); ok(!(await bad())); await p.screenshot({ path: path.join(SHOT, '21-hier-oral-desktop.png'), fullPage: true });
    await p.click('#hier-mode-sim'); await p.waitForSelector('#hier-sim-banner'); ok(!(await bad())); await p.screenshot({ path: path.join(SHOT, '22-hier-sim-desktop.png'), fullPage: true }); await ctx.close();
  });
  await t('頁面沒有 JavaScript 例外；全程只有同源 GET', async () => { ok(errors.length === 0, errors[0]); ok(log.every((r) => r.method === 'GET')); });
  await browser.close(); server.close(); const pass = results.filter((r) => r.ok).length; console.log(`\n${pass}/${results.length} 通過`);
  fs.writeFileSync(path.join(ROOT, 'modes-results.json'), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results }, null, 2)); process.exit(pass === results.length ? 0 : 1);
})();
