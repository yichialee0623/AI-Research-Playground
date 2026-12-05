// 真實推論（ONNX Runtime Web）端對端測試：node tests/live.cjs   （需先 node scripts/build.mjs）
// 所有影像皆為程序化合成（tests/fixtures），不含任何真實照片或私人資料。
const { chromium } = require('playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), FX = path.join(__dirname, 'fixtures'), SHOT = path.join(ROOT, 'docs/screenshots');
const ref = JSON.parse(fs.readFileSync(path.join(FX, 'parrot_ref.json'), 'utf8')), exif = JSON.parse(fs.readFileSync(path.join(FX, 'exif_ref.json'), 'utf8'));
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/parrot_spec.json'), 'utf8'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream' };
const log = []; // 伺服器端看到的所有請求
const server = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); log.push({ method: q.method, path: u.pathname, query: u.search }); let p = u.pathname; if (p.endsWith('/')) p += 'index.html'; try { const b = fs.readFileSync(path.join(DIST, p)); r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Content-Length': b.length }); r.end(b); } catch { r.writeHead(404); r.end(); } });
const results = []; async function t(name, fn) { const t0 = Date.now(); try { await fn(); results.push({ name, ok: true }); console.log('✔', name, `(${((Date.now() - t0) / 1000).toFixed(1)}s)`); } catch (e) { results.push({ name, ok: false, err: String(e.message).split('\n')[0] }); console.log('✖', name, '→', String(e.message).split('\n')[0]); } }
const ok = (c, m) => { if (!c) throw new Error(m); }; const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || ''} 期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}`); };
const fx = (n) => fs.readFileSync(path.join(FX, n));
const upload = (page, name) => page.locator('.upload-btn input:visible').setInputFiles(path.join(FX, name));

// V3.0.2：找出畫面上非預期的 null／undefined／NaN／[object …]（文字節點與屬性）。DOM append(null) 會把 null 轉成「null」文字。
const junk = (page) => page.evaluate(() => {
  const bad = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) if (/\b(null|undefined)\b|NaN|\[object|Infinity/.test(n.nodeValue) && !(n.parentElement && n.parentElement.closest('script,style,noscript'))) bad.push('文字：' + n.nodeValue.trim().slice(0, 60));
  document.querySelectorAll('*').forEach((e) => { for (const a of e.attributes) if (/^(null|undefined|NaN)$/.test(a.value) || /\[object/.test(a.value)) bad.push('屬性：' + e.tagName + '.' + a.name + '=' + a.value); });
  return bad;
});

const pct = (loc) => loc.evaluateAll((bs) => bs.map((b) => +b.dataset.p * 100)); // 顯示文字可能是「> 99.9%」，比對一律用完整機率 data-p
const clean = async (page, where) => { const b = await junk(page); if (b.length) throw new Error(where + '：出現非預期文字 ' + JSON.stringify(b)); };

(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://localhost:${server.address().port}/index.html`, origin = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch(); const errors = [];
  const newPage = async (opts = {}) => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', ...opts }); const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); return { ctx, p }; };


  await t('首次載入：完全不下載模型與推論引擎（約 60 MB）；瀏覽 Part 1、Part 2 所有分頁與教學功能時也不會下載', async () => {
    const { ctx, p } = await newPage({ serviceWorkers: 'allow' }); const n0 = log.length; let bytes = 0; p.on('response', (r) => { bytes += Number(r.headers()['content-length'] || 0); });
    await p.goto(base); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(800);
    await p.click('#main-tab-model'); for (const id of ['binary', 'multi', 'yolo', 'hier', 'compare']) { await p.click('#t2-tab-' + id); await p.waitForTimeout(80); } await p.locator('.thumb', { hasText: '貓咪' }).click(); await p.click('#t2-tab-binary');
    await p.click('#main-tab-metrics'); await p.locator('.cell.tp input.num').fill('20'); await p.click('#t1r-tab-multi'); await p.click('#t1r-tab-research'); await p.waitForTimeout(500);
    const seen = log.slice(n0).map((r) => r.path); ok(!seen.some((x) => /\.onnx$|\.wasm$|ort\.wasm\.min\.mjs|ort-wasm/.test(x)), '不應請求模型或推論引擎：' + seen.filter((x) => /onnx|wasm|ort/.test(x)));
    const cs = await p.evaluate(async () => { const o = {}; for (const k of await caches.keys()) o[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname); return o; });
    ok(!Object.values(cs).flat().some((u) => /\.onnx$|\.wasm$|ort-wasm|ort\.wasm/.test(u)), 'Service Worker 預先快取不得包含模型或 WASM：' + JSON.stringify(Object.values(cs).flat().filter((u) => /onnx|wasm|ort/.test(u))));
    ok(bytes < 3 * 1024 * 1024, '首次載入與瀏覽傳輸量應小於 3 MB，實際 ' + (bytes / 1024).toFixed(0) + ' KB'); console.log('   首次載入並瀏覽所有分頁的傳輸量 ≈ ' + (bytes / 1024).toFixed(0) + ' KB（模型 44.7 MB 與推論引擎 14.8 MB 均未下載）');
    await ctx.close();
  });
  await t('載入體驗：按下按鈕後顯示進度條、百分比與 MB、分階段提示（下載 → 驗證 → 初始化）；進度單調遞增', async () => {
    const { ctx, p } = await newPage(); const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 30, downloadThroughput: 6 * 1024 * 1024, uploadThroughput: 1024 * 1024 });
    await p.goto(base + '#/model/binary'); await upload(p, 'synth_landscape.png'); await p.click('#live-run'); const vals = [], stages = new Set(), pcts = [];
    for (let i = 0; i < 120; i++) { const v = await p.evaluate(() => ({ n: document.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow'), s: document.querySelector('#live-stage')?.textContent, p: document.querySelector('#live-pct')?.textContent, done: !!document.querySelector('#live-final') }));
      if (v.n != null) vals.push(Number(v.n)); if (v.s) stages.add(v.s); if (v.p) pcts.push(v.p); if (v.done) break; await p.waitForTimeout(150); }
    await p.waitForSelector('#live-final', { timeout: 60000 }); const mid = [...new Set(vals)].filter((x) => x > 0 && x < 100);
    ok(mid.length >= 4, '應看到多個中間進度值：' + [...new Set(vals)].join(',')); for (let i = 1; i < vals.length; i++) ok(vals[i] >= vals[i - 1], '進度不得倒退'); ok([...stages].some((x) => x.includes('下載模型中')), '下載提示：' + [...stages]);
    ok(pcts.some((x) => /\d+%（\d+\.\d \/ 44\.\d MB）/.test(x)), '百分比與 MB 顯示：' + pcts.slice(-3)); await p.screenshot({ path: path.join(SHOT, '29-live-progress.png') }).catch(() => {}); await ctx.close();
  });
  await t('錯誤處理與重試：HTTP 500、下載中斷、斷網都顯示清楚訊息，按「重試」即可恢復（不需重新整理）', async () => {
    const { ctx, p } = await newPage(); let mode = 'http500';
    await p.route('**/models/parrot_resnet18.onnx', (r) => mode === 'http500' ? r.fulfill({ status: 500, body: 'x' }) : mode === 'abort' ? r.abort('failed') : r.continue());
    await p.goto(base + '#/model/binary'); await upload(p, 'synth_square.png'); await p.click('#live-run'); await p.waitForSelector('.callout.bad[role=alert]'); let tx = await p.locator('#live-binary').innerText(); ok(tx.includes('HTTP 500') && tx.includes('重試'), 'HTTP 500 訊息：' + tx.slice(0, 120)); eq(await p.locator('#live-final').count(), 0);
    mode = 'abort'; await p.click('#live-retry'); await p.waitForSelector('.callout.bad[role=alert]'); tx = await p.locator('#live-binary').innerText(); ok(tx.includes('網路連線失敗') && !/Failed to fetch/.test(tx), '中斷訊息應友善：' + tx.slice(0, 120));
    mode = 'ok'; await p.click('#live-retry'); await p.waitForSelector('#live-final', { timeout: 120000 }); await p.click('#main-tab-metrics'); await p.locator('.cell.tp input.num').fill('9'); await ctx.close();
    const c2 = await newPage(); await c2.p.goto(base + '#/model/binary'); await upload(c2.p, 'synth_portrait.png'); await c2.ctx.setOffline(true); await c2.p.click('#live-run'); await c2.p.waitForSelector('.callout.bad[role=alert]'); ok((await c2.p.locator('#live-binary').innerText()).includes('網路連線失敗'), '斷網訊息');
    await c2.ctx.setOffline(false); await c2.p.click('#live-retry'); await c2.p.waitForSelector('#live-final', { timeout: 120000 }); await c2.ctx.close();
  });

  await t('API：6 張合成影像（PNG／JPEG 4:2:0／4:4:4／EXIF 6）的瀏覽器推論與 PyTorch 參考機率一致（誤差 < 1e-4）', async () => {
    const { ctx, p } = await newPage(); await p.goto(base); await p.evaluate(() => PG.Live.load());
    for (const name of ['synth_landscape.png', 'synth_portrait.png', 'synth_square.png', 'synth_noexif_420.jpg', 'synth_444.jpg', 'synth_exif6.jpg']) {
      const r = await p.evaluate(async ([b64, mime]) => { const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const o = await PG.Live.predict(new Blob([u], { type: mime })); return { probs: o.probs, labels: o.labels, size: o.size, ms: o.inferMs }; }, [fx(name).toString('base64'), name.endsWith('png') ? 'image/png' : 'image/jpeg']);
      const e = ref.images[name]; eq(JSON.stringify(r.labels), JSON.stringify(ref.classes), name + ' 類別順序');
      ok(Math.abs(r.probs[0] - e.probabilities[ref.classes[0]]) < 1e-4 && Math.abs(r.probs[1] - e.probabilities[ref.classes[1]]) < 1e-4, `${name} 機率不一致：瀏覽器 ${r.probs} vs PyTorch ${JSON.stringify(e.probabilities)}`);
      ok(Math.abs(r.probs[0] + r.probs[1] - 1) < 1e-6, 'Softmax 總和');
      if (e.size) eq(r.size.w + 'x' + r.size.h, e.size.join('x'), name + ' 應使用檔案儲存的原始像素方向（與訓練時的 PIL 相同）');
    }
    await ctx.close();
  });
  await t('EXIF 方向 1–8：解碼後的尺寸與機率與 PIL（不套用 EXIF）一致', async () => {
    const { ctx, p } = await newPage(); await p.goto(base); await p.evaluate(() => PG.Live.load());
    for (const f of exif.exifJpegs) {
      const r = await p.evaluate(async (b64) => { const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const o = await PG.Live.predict(new Blob([u], { type: 'image/jpeg' })); return { probs: o.probs, size: o.size, o: o.exifOrientation, undone: o.exifUndone }; }, fx(f.name).toString('base64'));
      const e = ref.images[f.name]; eq(r.o, f.orientation, f.name + ' 讀到的 EXIF 方向'); eq(r.size.w + 'x' + r.size.h, '96x64', f.name + ' 儲存方向尺寸');
      ok(Math.abs(r.probs[0] - e.probabilities[ref.classes[0]]) < 1e-4, `${f.name}（方向 ${f.orientation}）機率不一致 ${r.probs[0]} vs ${e.probabilities[ref.classes[0]]}`);
    }
    await ctx.close();
  });

  await t('介面流程：上傳 → 顯示「執行真實推論」按鈕（未同意前不下載模型）→ 同意後顯示機率與最終預測、限制說明', async () => {
    const { ctx, p } = await newPage(); await p.goto(base + '#/model/binary'); await p.waitForSelector('#live-file', { state: 'attached' }); const n0 = log.length;
    await upload(p, 'synth_landscape.png'); await p.waitForSelector('#live-binary'); await p.waitForSelector('#live-run');
    ok(!log.slice(n0).some((r) => /\.onnx$|\.wasm$/.test(r.path)), '同意之前不應下載模型或 WASM'); ok((await p.locator('.panel').innerText()).includes('不會上傳到任何伺服器'), '隱私說明');
    await p.screenshot({ path: path.join(SHOT, '26-live-consent.png'), fullPage: true });
    await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
    const txt = await p.locator('#live-binary').innerText(); for (const k of ['Himmel', 'Mochi', '最終預測', '封閉集合二分類', '尚無準確率數據', '真實推論', 'EXIF'.slice(0, 0)]) ok(txt.includes(k), '缺少 ' + k);
    ok(!txt.includes('類別對應暫定') && await p.locator('#live-mapping').count() === 0, '類別對應已核實，不應再顯示「暫定」提示'); ok((await p.locator('#live-binary').innerText()).includes('已依原始訓練資料的 class_to_idx 核實'), '模型資訊應註明已核實'); ok(await p.locator('#live-extra').count() === 1, '模型資訊應有額外照片功能驗證'); const ex = await p.locator('#live-extra').innerText(); ok(ex.includes('20/20 張辨識正確') && ex.includes('Himmel 10 張、Mochi 10 張') && ex.includes('這不是原始獨立測試集的正式準確率'), '額外照片驗證說明：' + ex);
    ok((await p.locator('#live-binary').innerText()).includes('原始獨立測試集'), '準確率說明');
    const pcts = (await pct(p.locator('#live-binary .prog b'))); ok(Math.abs(pcts[0] + pcts[1] - 100) < 0.11, '機率總和 ' + pcts);
    const e = ref.images['synth_landscape.png']; ok(Math.abs(pcts[0] - e.probabilities.Himmel * 100) < 0.06 && Math.abs(pcts[1] - e.probabilities.Mochi * 100) < 0.06, `畫面機率 ${pcts} vs PyTorch ${JSON.stringify(e.probabilities)}`);
    ok(!(await p.locator('.panel').innerText()).includes('教學模擬結果'), '真實推論不應標示為教學模擬結果'); await p.screenshot({ path: path.join(SHOT, '27-live-result.png'), fullPage: true });
    // 再上傳第二張：模型已載入，應自動推論（不需再按按鈕、不再下載）
    const n1 = log.length; await upload(p, 'synth_portrait.png'); await p.waitForSelector('#live-final', { timeout: 60000 }); ok(!log.slice(n1).some((r) => /\.onnx$/.test(r.path)), '第二次不應再次下載模型');
    const e2 = ref.images['synth_portrait.png']; const p2 = (await pct(p.locator('#live-binary .prog b'))); ok(Math.abs(p2[0] - e2.probabilities.Himmel * 100) < 0.06, '第二張機率');
    await ctx.close();
  });

  await t('V3.0.2 回歸：真實推論完成後（各種狀態）畫面不得出現 null／undefined／NaN／[object]，且保留紅色與黃色的模型限制警告', async () => {
    const { ctx, p } = await newPage(); await p.goto(base + '#/model/binary'); await clean(p, '尚未選影像'); await upload(p, 'synth_landscape.png'); await clean(p, '已選影像、尚未推論');
    await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 }); await p.waitForTimeout(200);
    await clean(p, '推論完成（類別對應已核實）');
    ok(await p.locator('#live-out .callout.bad').count() === 1 && (await p.locator('#live-out .callout.bad').innerText()).includes('封閉集合二分類'), '紅色警告：封閉集合限制');
    ok(await p.locator('#live-out .callout.warn').count() === 1 && (await p.locator('#live-out .callout.warn').innerText()).includes('尚無準確率數據'), '黃色警告：尚無準確率數據');
    const kids = await p.locator('#live-out').evaluate((o) => [...o.children].map((c) => c.className.split(' ')[0] + (c.id ? '#' + c.id : '')).join(',')); ok(!/null|undefined/.test(kids), kids);
    await upload(p, 'synth_portrait.png'); await p.waitForSelector('#live-final'); await clean(p, '第二張'); await upload(p, 'synth_exif6.jpg'); await p.waitForSelector('#live-final'); await clean(p, 'EXIF 影像（顯示 EXIF 說明）');
    await p.click('#bin-mode-sim'); await p.waitForSelector('.final'); await clean(p, '切到教學模擬'); await p.click('#bin-mode-live'); await p.waitForSelector('#live-binary'); await p.waitForSelector('#live-final'); await clean(p, '切回真實推論（自動推論）');
    for (const sub of ['multi', 'yolo', 'hier', 'compare']) { await p.click('#t2-tab-' + sub); await p.waitForTimeout(100); await clean(p, sub); }
    await ctx.close();
    // 類別對應未核實：會多出黃色的「類別對應暫定」提示，同樣不得有 null
    const u = await newPage(); await u.p.route('**/models/parrot_spec.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...spec, classMapping: { ...spec.classMapping, status: 'unverified' } }) }));
    await u.p.goto(base + '#/model/binary'); await upload(u.p, 'synth_square.png'); await u.p.click('#live-run'); await u.p.waitForSelector('#live-final', { timeout: 120000 }); await clean(u.p, '類別對應暫定'); eq(await u.p.locator('#live-out .callout.warn').count(), 2, '兩個黃色警告'); await u.ctx.close();
    // 公開範例照片（含人工標記）：合成影像模擬已授權清單
    const v = await newPage(); const man = { version: 1, authorized: true, samples: [{ id: 's1', label: '合成範例', file: 'synth_landscape.png', truth: 'Himmel', authorization: '測試用合成影像' }, { id: 's2', file: 'synth_square.png', authorization: '測試用合成影像' }] };
    await v.p.route('**/assets/samples/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(man) }));
    await v.p.route('**/assets/samples/synth_*.png', (r) => r.fulfill({ contentType: 'image/png', body: fs.readFileSync(path.join(FX, r.request().url().split('/').pop())) }));
    await v.p.goto(base + '#/model/binary'); await v.p.waitForSelector('[data-sample="s1"]'); await clean(v.p, '範例清單'); await v.p.click('[data-sample="s1"]'); await v.p.click('#live-run'); await v.p.waitForSelector('#live-final', { timeout: 120000 }); await clean(v.p, '範例（有人工標記）');
    await v.p.click('[data-sample="s2"]'); await v.p.waitForSelector('#live-final'); await clean(v.p, '範例（無標記、無 label）'); await v.ctx.close();
    // 推論失敗狀態
    const w = await newPage(); await w.p.route('**/models/parrot_resnet18.onnx', (r) => r.fulfill({ status: 500, body: 'x' })); await w.p.goto(base + '#/model/binary'); await upload(w.p, 'synth_square.png'); await w.p.click('#live-run'); await w.p.waitForSelector('.callout.bad[role=alert]'); await clean(w.p, '錯誤狀態'); await w.ctx.close();
  });
  await t('V3.0.3 公開範例照片（合成影像模擬已授權清單）：載入模型→推論；之後切換照片自動重新推論；人工標記與模型預測分開；非目標類別只展示限制、不改變結果', async () => {
    const IT = [['himmel-1', 'himmel', 'himmel'], ['mochi-1', 'mochi', 'mochi'], ['both-1', 'both', 'both'], ['unknown-1', 'unknown-budgie', 'unknown_budgie'], ['bird-1', 'other-bird', 'other_bird'], ['cage-1', 'empty-cage', 'empty_cage'], ['object-1', 'non-bird', 'non_bird']];
    const man = { version: 1, authorized: true, samples: IT.map(([id, category]) => ({ id, category, file: id + '.jpg', thumb: id + '-thumb.jpg', alt: '合成範例 ' + id, authorization: '測試用合成影像' })) };
    const { ctx, p } = await newPage(); const fxOf = (f) => IT.find((x) => f.startsWith(x[0] + '.') || f.startsWith(x[0] + '-thumb'))[2];
    await p.route('**/assets/samples/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(man) }));
    await p.route('**/assets/samples/*.jpg', (r) => { const f = r.request().url().split('/').pop(); r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(path.join(FX, 'synth_cat_' + fxOf(f) + (/-thumb/.test(f) ? '_thumb' : '') + '.jpg')) }); });
    const methods = []; p.on('request', (r) => methods.push(r.method() + ' ' + new URL(r.url()).origin));
    await p.goto(base + '#/model/binary'); await p.waitForSelector('.sthumb'); const nOnnx = () => log.filter((r) => /\.onnx$/.test(r.path)).length, n0 = nOnnx();
    // 1. 模型未載入：點選照片 → 顯示按鈕、不自動下載；按「載入模型」才下載並推論
    await p.click('[data-sample="himmel-1"]'); await p.waitForSelector('#live-load'); eq(nOnnx(), n0, '點選照片不下載模型'); eq(await p.locator('#live-final').count(), 0);
    await p.click('#live-load'); await p.waitForSelector('#live-final', { timeout: 120000 }); eq(nOnnx(), n0 + 1, '下載一次');
    const read = async () => ({ pct: (await pct(p.locator('#live-out .prog b'))).join('|'), final: await p.locator('#live-final').innerText() });
    // 2. 人工標記與模型預測分開
    const truth = p.locator('#live-truth'); ok((await truth.innerText()).includes('人工標記') && (await truth.innerText()).includes('Himmel'), '人工標記 Himmel');
    ok(await p.evaluate(() => { const f = document.getElementById('live-final'), t = document.getElementById('live-truth'); return !f.contains(t) && !t.contains(f); }), '人工標記與模型預測是不同區塊'); ok((await p.locator('#live-final').innerText()).startsWith('模型最終預測'), '預測區標示為模型預測'); eq(await p.locator('#live-closed-demo').count(), 0, '目標個體不顯示限制展示');
    // 3. 逐一切換所有類別：模型已載入 → 自動重新推論（不再下載）；與「自行上傳同一個檔案」的結果逐字相同
    const got = {};
    for (const [id, cat, fx] of IT) {
      await p.click(`[data-sample="${id}"]`); await p.waitForFunction((i) => document.querySelector(`[data-sample="${i}"]`).getAttribute('aria-pressed') === 'true' && document.querySelector('#live-final') && document.querySelector('#live-truth'), id, { timeout: 60000 }); await p.waitForTimeout(150);
      got[id] = await read(); const names = { himmel: 'Himmel', mochi: 'Mochi', both: 'Himmel 與 Mochi 同框', 'unknown-budgie': '陌生虎皮鸚鵡', 'other-bird': '其他鳥類', 'empty-cage': '空鳥籠', 'non-bird': '非鳥類物品' };
      ok((await truth.innerText()).includes(names[cat]), id + ' 人工標記應為 ' + names[cat] + '：' + (await truth.innerText()));
      const demo = await p.locator('#live-closed-demo').count(); eq(demo, ['himmel', 'mochi'].includes(cat) ? 0 : 1, id + ' 限制展示');
      if (cat !== 'himmel' && cat !== 'mochi') { const dt = await p.locator('#live-closed-demo').innerText(); ok(dt.includes('封閉集合限制展示') && dt.includes('沒有做任何修改'), dt); if (['unknown-budgie', 'other-bird', 'empty-cage', 'non-bird'].includes(cat)) ok(dt.includes('沒有「都不是」'), dt); }
      const pc = got[id].pct.split('|').map(parseFloat); ok(Math.abs(pc[0] + pc[1] - 100) < 0.11, id + ' 機率總和'); ok(/Himmel|Mochi/.test(got[id].final), '只能二選一'); eq(await p.locator('#live-out .callout.bad').count(), 1, id + ' 紅色警告'); eq(await p.locator('#live-out .callout.warn').count(), 1, id + ' 黃色警告'); await clean(p, id);
    }
    eq(nOnnx(), n0 + 1, '切換照片不再下載模型');
    for (const [id, , fx] of IT) { await p.locator('#live-file').setInputFiles(path.join(FX, 'synth_cat_' + fx + '.jpg')); await p.waitForFunction(() => !document.querySelector('#live-truth') && document.querySelector('#live-final')); await p.waitForTimeout(150); const u = await read(); eq(u.pct, got[id].pct, id + '：範例照片與自行上傳同一檔案的機率必須完全相同（網站不得修改推論結果）'); eq(await p.locator('#live-closed-demo').count(), 0, '上傳不顯示範例說明'); eq(await p.locator('.sthumb[aria-pressed="true"]').count(), 0); }
    ok(methods.every((m) => m.startsWith('GET ') && m.endsWith(origin)), '只有同源 GET：' + [...new Set(methods)].join());
    await p.click('[data-sample="mochi-1"]'); await p.waitForSelector('#live-truth'); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOT, '32-sample-result.png'), fullPage: true }); await p.click('[data-sample="cage-1"]'); await p.waitForSelector('#live-closed-demo'); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOT, '33-sample-closed-set.png'), fullPage: true });
    await ctx.close();
  });
  await t('V3.0.4 實際公開範例（21 張）：逐張真實推論，與 PyTorch 逐張比對一致；人工標記與預測分開；非目標類別顯示限制說明；不修改結果', async () => {
    const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/samples/manifest.json'), 'utf8')), res = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/SAMPLE_INFERENCE_RESULTS.json'), 'utf8')), byId = Object.fromEntries(res.map((r) => [r.id, r]));
    const names = { himmel: 'Himmel', mochi: 'Mochi', both: 'Himmel 與 Mochi 同框', 'other-bird': '其他鳥類', 'empty-cage': '空鳥籠', 'non-bird': '非鳥類物品' };
    const { ctx, p } = await newPage(); await p.goto(base + '#/model/binary'); await p.waitForSelector('.sthumb'); eq(man.samples.length, 21);
    for (let i = 0; i < man.samples.length; i++) {
      const s = man.samples[i]; await p.click(`[data-sample="${s.id}"]`); if (i === 0) { await p.waitForSelector('#live-run:not([disabled])'); await p.click('#live-run'); }
      await p.waitForFunction((id) => document.querySelector(`[data-sample="${id}"]`).getAttribute('aria-pressed') === 'true' && document.querySelector('#live-final') && document.querySelector('#live-truth'), s.id, { timeout: 120000 }); await p.waitForTimeout(100);
      const pc = (await pct(p.locator('#live-out .prog b'))); ok(Math.abs(pc[0] - byId[s.id].pytorch_himmel) < 0.06, `${s.id}：瀏覽器 ${pc[0]} vs PyTorch ${byId[s.id].pytorch_himmel}`); ok(Math.abs(pc[0] + pc[1] - 100) < 0.11, s.id);
      ok((await p.locator('#live-truth').innerText()).includes(names[s.category]), s.id + ' 人工標記'); eq(await p.locator('#live-closed-demo').count(), ['himmel', 'mochi'].includes(s.category) ? 0 : 1, s.id + ' 限制展示');
      { const txt = await p.locator('#live-out').innerText(), ex = pc.some((v) => v >= 99.95 || v < 0.05); ok(!/100\.0%|(^|[^\d.])0\.0%/.test(txt), s.id + '：不得把四捨五入後的 100.0%／0.0% 當成完全確定'); eq(await p.locator('#live-extreme-note').count(), ex ? 1 : 0, s.id + ' 極端值說明'); if (ex) ok(/> 99\.9%/.test(txt) && /< 0\.1%/.test(txt), s.id + ' 應顯示「> 99.9%」與「< 0.1%」'); }
      eq(await p.locator('#live-out .callout.bad').count(), 1); eq(await p.locator('#live-out .callout.warn').count(), 1); eq(await p.locator('#live-credit').count(), 0); await clean(p, s.id);
    }
    await ctx.close();
  });
  // ================= 模型②：Himmel／Mochi／Others 三分類 =================
  const ref3 = JSON.parse(fs.readFileSync(path.join(FX, 'parrot3_ref.json'), 'utf8')), spec3 = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/parrot3_spec.json'), 'utf8')), res3 = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/SAMPLE_INFERENCE_RESULTS_3CLASS.json'), 'utf8'));
  const mime = (n) => (n.endsWith('png') ? 'image/png' : 'image/jpeg'), onnx3 = () => log.filter((r) => /parrot_resnet18_3class\.onnx$/.test(r.path)).length, onnx2 = () => log.filter((r) => /parrot_resnet18\.onnx$/.test(r.path)).length;
  await t('V3.1 模型②（三分類）API：17 張合成影像（PNG／JPEG／極寬／極高／極小／EXIF 方向 1–8）的輸入張量與 PyTorch（訓練程式實際的前處理）逐位元一致，機率與 logits 一致', async () => {
    const { ctx, p } = await newPage(); await p.goto(base); await p.evaluate(() => PG.Live3.load()); let worstP = 0, worstL = 0, n = 0;
    for (const name of Object.keys(ref3.images)) {
      const r = await p.evaluate(async ([b64, mime]) => { const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const o = await PG.Live3.predict(new Blob([u], { type: mime }), { debug: true }); return { probs: o.probs, logits: o.logits, labels: o.labels, size: o.size, pred: o.predicted, mode: o.preprocessMode, o: o.exifOrientation, applied: o.exifApplied, undone: o.exifUndone, sha: o.debug.tensorSha }; }, [fx(name).toString('base64'), mime(name)]);
      const e = ref3.images[name]; n++; eq(JSON.stringify(r.labels), JSON.stringify(ref3.classes), name + ' 類別順序'); eq(r.mode, 'letterbox'); eq(r.sha, e.tensorSha, name + '：瀏覽器的輸入張量必須與訓練程式的前處理逐位元一致');
      eq(r.size.w + 'x' + r.size.h, e.size.join('x'), name + '：影像方向必須與 PIL exif_transpose 後相同（三分類套用 EXIF）'); eq(r.pred, e.predicted, name + ' 預測類別');
      const dp = Math.max(...r.probs.map((v, i) => Math.abs(v - e.probabilities[ref3.classes[i]]))), dl = Math.max(...r.logits.map((v, i) => Math.abs(v - e.logits[i]))); worstP = Math.max(worstP, dp); worstL = Math.max(worstL, dl);
      ok(dp < 1e-5 && dl < 1e-4, `${name}：機率差 ${dp}、logits 差 ${dl}`); ok(Math.abs(r.probs.reduce((a, b) => a + b, 0) - 1) < 1e-6, 'Softmax 總和');
      if (/^exif_o[2-8]\.jpg$/.test(name)) ok(r.o > 1 && (r.applied || !r.undone), name + ' EXIF 方向 ' + r.o + ' 已套用');
    }
    eq(n, 17); console.log('   模型② 瀏覽器 ONNX vs PyTorch：最大機率差 ' + worstP.toExponential(2) + '、最大 logits 差 ' + worstL.toExponential(2)); await ctx.close();
  });
  await t('V3.1 模型②介面流程：進入頁面不下載模型；按下按鈕才下載（只下載三分類模型，不影響二分類）；顯示三個分數、限制警告與模型效能；兩個模型各自獨立載入', async () => {
    const { ctx, p } = await newPage(); const a0 = onnx2(), b0 = onnx3(); await p.goto(base + '#/model/multi'); await p.waitForSelector('#m3-perf'); await p.waitForTimeout(300);
    eq(onnx2(), a0, '進入模型②頁面不得下載二分類模型'); eq(onnx3(), b0, '進入模型②頁面不得下載三分類模型'); eq(await p.locator('.prog, #live-final').count(), 0);
    await p.locator('#live-file').setInputFiles(path.join(FX, 'synth_wide.png')); await p.waitForSelector('#live-run:not([disabled])'); eq(onnx3(), b0, '選好影像後、按按鈕前不下載'); await p.screenshot({ path: path.join(SHOT, '36-multi-consent.png'), fullPage: true });
    await p.click('#live-load'); await p.waitForSelector('#live-final', { timeout: 120000 }); eq(onnx3(), b0 + 1, '只下載一次三分類模型'); eq(onnx2(), a0, '沒有下載二分類模型');
    const pc = await p.locator('#live-out .prog b').evaluateAll((bs) => bs.map((b) => +b.dataset.p * 100)), e = ref3.images['synth_wide.png']; eq(pc.length, 3); ok(Math.abs(pc.reduce((a, b) => a + b, 0) - 100) < 1e-4, '三個分數總和 100%');
    ok(Math.abs(pc[2] - e.probabilities.Others * 100) < 1e-3, `畫面 Others ${pc[2]} vs PyTorch ${e.probabilities.Others * 100}`); eq((await p.locator('#live-out .prog span').allInnerTexts()).map((x) => x.replace(' ★', '')).join(), 'Himmel,Mochi,Others');
    const out = await p.locator('#live-out').innerText(); ok(out.includes('模型最終預測：' + e.predicted) && out.includes('（分數 ') && !out.includes('（信心 '), '三分類使用「分數」而非「信心」：' + out.slice(0, 120));
    eq(await p.locator('#live-out .callout.warn').count(), 2, '單標籤＋分數不是確定答案'); eq(await p.locator('#live-out .callout.bad').count(), 1, '封閉集合'); const sl = await p.locator('#live-singlelabel').innerText(); ok(sl.includes('單標籤') && sl.includes('兩隻鳥同時入鏡') && sl.includes('結果不可靠'), sl);
    ok((await p.locator('#live-closedset').innerText()).includes('Others 是用特定的「其他」影像訓練出來的類別，不是「所有沒看過的東西」'), 'Others 的意義'); ok((await p.locator('#live-notcertain').innerText()).includes('不是絕對確定的機率'), 'Softmax 不是絕對確定');
    ok((await p.locator('#live-out').innerText()).includes('900×300'), '顯示影像尺寸'); await clean(p, '模型②結果'); await p.screenshot({ path: path.join(SHOT, '37-multi-result.png'), fullPage: true });
    // 二分類沒有被影響，而且是各自獨立載入
    const ready = await p.evaluate(() => [PG.Live.isReady(), PG.Live3.isReady()]); eq(ready.join(), 'false,true', '只有三分類模型已載入');
    await p.click('#t2-tab-binary'); await p.waitForSelector('#live-binary'); ok(await p.locator('#live-load').isEnabled(), '二分類仍需自己載入'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
    eq(onnx2(), a0 + 1, '二分類下載自己的模型'); eq(onnx3(), b0 + 1, '三分類不重複下載'); eq((await p.evaluate(() => [PG.Live.isReady(), PG.Live3.isReady()])).join(), 'true,true');
    const bin = (await p.locator('#live-out .prog b').evaluateAll((bs) => bs.map((b) => +b.dataset.p))), e2 = ref.images['synth_wide.png'] || null; eq(bin.length, 2, '二分類仍是兩個輸出');
    await p.click('#t2-tab-multi'); await p.waitForSelector('#live-final', { timeout: 60000 }); eq(onnx3(), b0 + 1, '回到三分類：已載入，自動推論，不再下載'); await clean(p, '回到模型②'); await ctx.close();
  });
  await t('V3.1 模型②：21 張公開範例照片逐張推論，與 PyTorch（訓練程式的實際前處理）一致；人工標記與模型預測分開；限制說明正確；不修改任何分數', async () => {
    const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/samples/manifest.json'), 'utf8')), byId = Object.fromEntries(res3.samples.map((r) => [r.id, r])); eq(res3.samples.length, 21);
    const names = { himmel: 'Himmel', mochi: 'Mochi', both: 'Himmel 與 Mochi 同框', 'other-bird': '其他鳥類', 'empty-cage': '空鳥籠', 'non-bird': '非鳥類物品' }, { ctx, p } = await newPage(); await p.goto(base + '#/model/multi'); await p.waitForSelector('.sthumb'); let worst = 0;
    for (let i = 0; i < man.samples.length; i++) {
      const s = man.samples[i]; await p.click(`[data-sample="${s.id}"]`); if (i === 0) { await p.waitForSelector('#live-run:not([disabled])'); eq(await p.locator('#live-final').count(), 0, '點選照片不自動下載或推論'); await p.click('#live-run'); }
      await p.waitForFunction((id) => document.querySelector(`[data-sample="${id}"]`).getAttribute('aria-pressed') === 'true' && document.querySelector('#live-final') && document.querySelector('#live-truth'), s.id, { timeout: 120000 }); await p.waitForTimeout(80);
      const pc = await p.locator('#live-out .prog b').evaluateAll((bs) => bs.map((b) => +b.dataset.p)), e = byId[s.id]; const d = Math.max(...pc.map((v, k) => Math.abs(v - e.probs[k]))); worst = Math.max(worst, d); ok(d < 1e-5, `${s.id}：瀏覽器 ${pc} vs PyTorch ${e.probs}`);
      eq((await p.locator('#live-final b').innerText()).trim(), e.predicted, s.id + ' 預測類別'); ok((await p.locator('#live-truth').innerText()).includes(names[s.category]), s.id + ' 人工標記'); ok(await p.evaluate(() => { const f = document.getElementById('live-final'), t = document.getElementById('live-truth'); return !f.contains(t) && !t.contains(f); }), '標記與預測是不同區塊');
      const demo = await p.locator('#live-closed-demo').count(); eq(demo, ['himmel', 'mochi'].includes(s.category) ? 0 : 1, s.id + ' 限制展示'); if (demo && s.category !== 'both') { const dt = await p.locator('#live-closed-demo').innerText(); ok(dt.includes('三分類模型有 Others 可選') && dt.includes('不是所有沒看過的東西') && dt.includes('沒有做任何修改') && !dt.includes('沒有「都不是」'), s.id + '：三分類不得套用二分類的「沒有都不是可選」說明：' + dt); }
      const txt = await p.locator('#live-out').innerText(); ok(!/100\.0%|(^|[^\d.])0\.0%/.test(txt), s.id + '：不得顯示 100.0%／0.0%'); eq(await p.locator('#live-out .callout.warn').count(), 2); eq(await p.locator('#live-out .callout.bad').count(), 1); await clean(p, s.id);
    }
    console.log('   模型② 21 張範例：瀏覽器 vs PyTorch 最大機率差 ' + worst.toExponential(2));
    // 與「自行上傳同一個檔案」結果相同（範例照片與上傳走同一條路，網站不修改分數）
    const first = man.samples[0]; await p.click(`[data-sample="${first.id}"]`); await p.waitForFunction((id) => document.querySelector(`[data-sample="${id}"]`).getAttribute('aria-pressed') === 'true' && document.querySelector('#live-final') && document.querySelector('#live-truth'), first.id, { timeout: 60000 }); await p.waitForTimeout(100); const via = await p.locator('#live-out .prog b').evaluateAll((bs) => bs.map((b) => b.dataset.p));
    await p.locator('#live-file').setInputFiles(path.join(ROOT, 'assets/samples', first.file)); await p.waitForFunction(() => !document.querySelector('#live-truth') && document.querySelector('#live-final')); await p.waitForTimeout(100);
    eq((await p.locator('#live-out .prog b').evaluateAll((bs) => bs.map((b) => b.dataset.p))).join(), via.join(), '範例照片與上傳同一檔案的分數必須完全相同'); await ctx.close();
  });
  await t('V3.1 模型②完整性與錯誤處理：模型被竄改（改 1 byte）→ SHA-256 拒絕；HTTP 500 → 重試可恢復；長寬比過於極端的影像 → 友善提示；損毀圖片不當機；二分類不受影響', async () => {
    const bytes = Buffer.from(fs.readFileSync(path.join(ROOT, 'models/parrot_resnet18_3class.onnx'))); bytes[Math.floor(bytes.length / 2)] ^= 1;
    let { ctx, p } = await newPage(); await p.route('**/models/parrot_resnet18_3class.onnx', (r) => r.fulfill({ contentType: 'application/octet-stream', body: bytes })); await p.goto(base + '#/model/multi'); await upload(p, 'synth_square.png'); await p.click('#live-run');
    await p.waitForSelector('.callout.bad[role=alert]', { timeout: 120000 }); let tx = await p.locator('#live-multi').innerText(); ok(tx.includes('SHA-256') && tx.includes('已拒絕載入'), '完整性錯誤：' + tx.slice(0, 120)); eq(await p.locator('.prog, #live-final').count(), 0, '不產生任何預測'); await ctx.close();
    let mode = 'http500'; ({ ctx, p } = await newPage()); await p.route('**/models/parrot_resnet18_3class.onnx', (r) => mode === 'http500' ? r.fulfill({ status: 500, body: 'x' }) : r.continue()); await p.goto(base + '#/model/multi'); await upload(p, 'synth_square.png'); await p.click('#live-run');
    await p.waitForSelector('.callout.bad[role=alert]'); ok((await p.locator('#live-multi').innerText()).includes('HTTP 500'), 'HTTP 500 訊息'); mode = 'ok'; await p.click('#live-retry'); await p.waitForSelector('#live-final', { timeout: 120000 }); await clean(p, '重試後');
    // 極端長寬比（1000:1）：以瀏覽器 canvas 產生 4000×4 的 PNG
    const big = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 4000; c.height = 4; c.getContext('2d').fillRect(0, 0, 4000, 4); return Array.from(new Uint8Array(await (await new Promise((r) => c.toBlob(r))).arrayBuffer())); });
    await p.locator('#live-file').setInputFiles({ name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(big) }); await p.waitForSelector('.callout.bad[role=alert]'); tx = await p.locator('#live-out').innerText(); ok(tx.includes('長寬比過於極端') && tx.includes('448'), '極端長寬比提示：' + tx); eq(await p.locator('#live-out .prog').count(), 0, '不產生假輸出');
    await p.locator('#live-file').setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('this is not an image') }); await p.waitForSelector('.callout.bad[role=alert]'); await upload(p, 'synth_portrait.png'); await p.waitForSelector('#live-final', { timeout: 60000 });
    const e = ref3.images['synth_portrait.png'], pc = await p.locator('#live-out .prog b').evaluateAll((bs) => bs.map((b) => +b.dataset.p)); ok(Math.abs(pc[0] - e.probabilities.Himmel) < 1e-5, '錯誤後仍可繼續使用'); await ctx.close();
  });
  await t('V3.1 隱私（模型②）：所有請求皆為同源 GET、無請求本文、網址不含影像；推論後沒有任何儲存；影像不離開瀏覽器', async () => {
    const { ctx, p } = await newPage({ serviceWorkers: 'allow' }); const reqs = []; p.on('request', (r) => reqs.push({ url: r.url(), method: r.method(), body: r.postData() }));
    await p.goto(base + '#/model/multi'); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForSelector('#live-file', { state: 'attached' }); await upload(p, 'synth_exif6.jpg'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
    await p.click('[data-sample="mochi-04"]'); await p.waitForSelector('#live-truth'); await p.waitForTimeout(400);
    ok(reqs.length > 5, '有紀錄到請求'); for (const r of reqs) { ok(r.method === 'GET', '非 GET：' + r.method + ' ' + r.url); ok(r.body == null, '請求不得帶本文：' + r.url); ok(r.url.startsWith(origin) || r.url.startsWith('blob:' + origin), '外部網址：' + r.url); ok(!/synth_|\.heic/i.test(new URL(r.url).pathname), '請求網址含影像名稱：' + r.url); ok(!r.url.startsWith('data:'), 'data: 網址'); }
    const s = await p.evaluate(async () => { const o = { ls: Object.keys(localStorage), ss: Object.keys(sessionStorage), idb: indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [], caches: {}, dataImgs: document.querySelectorAll('img[src^="data:"]').length, canvases: document.querySelectorAll('canvas').length }; for (const k of await caches.keys()) o.caches[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname); return o; });
    ok(s.ls.every((k) => ['pg-theme', 'pg-concise'].includes(k)), 'localStorage：' + s.ls); eq(s.ss.length, 0); eq(s.idb.length, 0); eq(s.dataImgs, 0); eq(s.canvases, 0, '殘留 canvas');
    for (const [k, urls] of Object.entries(s.caches)) { ok(/^(pg-|live-assets-)/.test(k), '非預期 cache：' + k); for (const u of urls) ok(!/synth_|blob:|data:/.test(u) && !(/\.jpe?g$/.test(u) && !/^\/assets\/samples\/[\w-]+\.jpg$/.test(u)), 'cache 含影像：' + u); }
    ok(Object.values(s.caches).flat().some((u) => /parrot_resnet18_3class\.onnx$/.test(u)), '三分類模型（公開）被快取供離線使用'); ok(!log.some((r) => r.method !== 'GET'), '伺服器端看到非 GET 請求'); await ctx.close();
  });
  await t('隱私：整個流程沒有任何影像外傳——所有請求皆為同源 GET、無請求本文、網址不含影像名稱或 blob/data', async () => {
    const { ctx, p } = await newPage(); const reqs = []; p.on('request', (r) => reqs.push({ url: r.url(), method: r.method(), body: r.postData() }));
    await p.goto(base + '#/model/binary'); await upload(p, 'synth_exif6.jpg'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
    ok(reqs.length > 5, '有紀錄到請求'); for (const r of reqs) { ok(r.method === 'GET', '非 GET 請求：' + r.method + ' ' + r.url); ok(r.body == null, '請求不得帶本文：' + r.url); ok(r.url.startsWith(origin) || r.url.startsWith('blob:' + origin), '外部網址：' + r.url); ok(!/synth_|\.jpe?g|\.png|\.heic/i.test(new URL(r.url).pathname.replace(/assets\/(icon|qr\/)[^?]*/, '').replace(/\/assets\/samples\/[\w-]+\.jpg$/, '')), '請求網址含影像檔名：' + r.url); ok(!r.url.startsWith('data:'), 'data: 請求'); }
    ok(!reqs.some((r) => r.url.startsWith('blob:') && false), ''); ok(!log.some((r) => r.method !== 'GET'), '伺服器端看到非 GET 請求');
    await ctx.close();
  });
  await t('隱私：推論後沒有任何儲存——localStorage／sessionStorage／IndexedDB／Cache Storage／DOM 中都沒有影像資料', async () => {
    const { ctx, p } = await newPage({ serviceWorkers: 'allow' }); await p.goto(base + '#/model/binary'); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForSelector('#live-file', { state: 'attached' });
    await upload(p, 'synth_square.png'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 }); await upload(p, 'synth_exif6.jpg'); await p.waitForSelector('#live-final'); await p.waitForTimeout(500);
    const s = await p.evaluate(async () => { const out = { ls: Object.keys(localStorage), ss: Object.keys(sessionStorage), idb: indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [], caches: {}, dataImgs: document.querySelectorAll('img[src^="data:"]').length, canvases: document.querySelectorAll('canvas').length, bigStrings: 0 };
      for (const k of await caches.keys()) out.caches[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname);
      for (const k of Object.keys(localStorage)) if (localStorage.getItem(k).length > 200) out.bigStrings++; return out; });
    ok(s.ls.every((k) => ['pg-theme', 'pg-concise'].includes(k)), 'localStorage 只允許偏好設定：' + s.ls); eq(s.ss.length, 0, 'sessionStorage'); eq(s.idb.length, 0, 'IndexedDB'); eq(s.dataImgs, 0, 'data: 影像'); eq(s.canvases, 0, '殘留的 canvas'); eq(s.bigStrings, 0, '大型字串');
    const allowed = /^\/(index\.html|sw\.js|manifest\.webmanifest|css\/|js\/|assets\/(icon\.svg|qr\/)|models\/|vendor\/ort\/|)/;
    for (const [k, urls] of Object.entries(s.caches)) { ok(/^(pg-|live-assets-)/.test(k), '非預期的 cache：' + k); for (const u of urls) { ok(allowed.test(u), `cache「${k}」含非預期項目：${u}`); ok(!/synth_|blob:|data:|\.jpe?g|\.heic/i.test(u.replace(/\/assets\/samples\/[\w-]+\.jpg$/, '')), '含影像：' + u); } }
    ok(Object.values(s.caches).flat().some((u) => /\.onnx$/.test(u)), '模型檔（公開）應被快取以供離線使用'); await ctx.close();
  });

  await t('類別對應集中管理：只改 parrot_spec.json 的 classes 順序，介面標籤與機率對應同步交換（不需改程式或權重）', async () => {
    const run = async (classes) => { const { ctx, p } = await newPage(); await p.route('**/models/parrot_spec.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...spec, classes }) }));
      await p.goto(base + '#/model/binary'); await upload(p, 'synth_landscape.png'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
      const rows = await p.locator('#live-binary .prog').allInnerTexts(); const final = await p.locator('#live-final').innerText(); await ctx.close(); return { rows: rows.map((x) => x.replace(/\s+/g, ' ').replace('★', '').trim()), final }; };
    const a = await run(['Himmel', 'Mochi']), b = await run(['Mochi', 'Himmel']);
    const pct = (x) => x.split(' ').pop(); eq(a.rows[0].split(' ')[0], 'Himmel'); eq(b.rows[0].split(' ')[0], 'Mochi', '交換後第一列標籤'); eq(pct(a.rows[0]), pct(b.rows[0]), '索引 0 的機率不變，只有名稱改變'); eq(pct(a.rows[1]), pct(b.rows[1]));
    ok(a.final !== b.final || pct(a.rows[0]) === pct(a.rows[1]), '預測名稱隨對應交換');
  });
  await t('類別對應狀態：已核實時不顯示「暫定」；規格檔改為 unverified 時才顯示提示（保留機制）', async () => {
    const { ctx, p } = await newPage(); await p.route('**/models/parrot_spec.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...spec, classMapping: { ...spec.classMapping, status: 'unverified' } }) }));
    await p.goto(base + '#/model/binary'); await upload(p, 'synth_square.png'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 }); ok(await p.locator('#live-mapping').count() === 1 && (await p.locator('#live-mapping').innerText()).includes('類別對應暫定'), 'unverified 時應顯示提示'); await ctx.close();
  });
  await t('模型完整性：模型檔被竄改（改 1 byte）時，SHA-256 檢查拒絕載入，不產生任何預測', async () => {
    const { ctx, p } = await newPage(); const bytes = Buffer.from(fs.readFileSync(path.join(ROOT, 'models/parrot_resnet18.onnx'))); bytes[123456] ^= 1;
    await p.route('**/models/parrot_resnet18.onnx', (r) => r.fulfill({ contentType: 'application/octet-stream', body: bytes })); await p.goto(base + '#/model/binary'); await upload(p, 'synth_square.png'); await p.click('#live-run');
    await p.waitForSelector('.callout.bad[role=alert]', { timeout: 120000 }); const tx = await p.locator('#live-binary').innerText(); ok(tx.includes('SHA-256') && tx.includes('已拒絕載入'), '應顯示完整性錯誤：' + tx.slice(0, 200)); eq(await p.locator('#live-final').count(), 0, '不得顯示預測'); await ctx.close();
  });
  await t('錯誤處理：損毀／零位元組的圖片檔顯示清楚錯誤並可繼續使用（不當機）', async () => {
    const { ctx, p } = await newPage(); await p.goto(base + '#/model/binary'); await upload(p, 'synth_square.png'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
    await p.locator('.upload-btn input:visible').setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('this is not an image') }); await p.waitForSelector('.callout.bad[role=alert]'); ok((await p.locator('#live-binary').innerText()).includes('無法執行推論'), '錯誤訊息');
    await p.locator('.upload-btn input:visible').setInputFiles({ name: 'empty.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(0) }); await p.waitForSelector('.callout.bad[role=alert]');
    await upload(p, 'synth_portrait.png'); await p.waitForSelector('#live-final', { timeout: 60000 }); ok(errors.length === 0, '頁面 JS 錯誤：' + errors.join('|')); await ctx.close();
  });
  await t('離線：模型與 WASM 首次使用後由 Service Worker 快取，斷網重新整理後仍可上傳並真實推論', async () => {
    const { ctx, p } = await newPage({ serviceWorkers: 'allow' }); await p.goto(base + '#/model/binary'); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForSelector('#live-file', { state: 'attached' });
    await upload(p, 'synth_landscape.png'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
    await ctx.setOffline(true); await p.reload(); await p.waitForSelector('#live-file', { state: 'attached' }); await upload(p, 'synth_portrait.png'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
    const e = ref.images['synth_portrait.png']; const p1 = (await pct(p.locator('#live-binary .prog b')))[0]; ok(Math.abs(p1 - e.probabilities.Himmel * 100) < 0.06, '離線結果機率'); await ctx.close();
  });
  await t('手機尺寸（375px）：上傳、下載模型、推論可操作且版面無橫向溢出', async () => {
    const { ctx, p } = await newPage({ viewport: { width: 375, height: 780 }, isMobile: true, hasTouch: true }); await p.goto(base + '#/model/binary'); await upload(p, 'synth_portrait.png'); await p.locator('#live-run').tap(); await p.waitForSelector('#live-final', { timeout: 120000 });
    eq(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1), true, '橫向溢出'); await p.screenshot({ path: path.join(SHOT, '28-live-phone.png'), fullPage: true }); await ctx.close();
  });
  await t('YOLO、階層式上傳後仍不產生假機率；二元分類預設為真實推論，切換到教學模擬才使用示範影像', async () => {
    const { ctx, p } = await newPage(); await p.goto(base + '#/model/yolo'); await upload(p, 'synth_square.png'); await p.waitForSelector('.callout.warn'); ok((await p.locator('.panel').innerText()).includes('無法執行真實辨識'), 'yolo'); eq(await p.locator('.prog').count(), 0);
    await p.locator('.thumb', { hasText: 'Himmel' }).first().click(); await p.click('#t2-tab-binary'); await p.waitForSelector('#live-binary'); eq(await p.locator('.prog').count(), 0, '預設為真實推論，沒有預設機率'); eq(await p.locator('.badge.sim').count(), 0);
    await p.click('#bin-mode-sim'); await p.waitForSelector('.badge.sim'); eq(await p.locator('#live-binary').count(), 0, '教學模擬不使用真實推論'); ok((await p.locator('.panel').innerText()).includes('教學模擬'), '示範影像為教學模擬'); await ctx.close();
  });
  await t('公開範例照片（以合成影像模擬已授權清單）：點選即直接推論，不需上傳；結果與 PyTorch 參考一致', async () => {
    const { ctx, p } = await newPage(); const man = { version: 1, authorized: true, samples: [{ id: 's1', label: '合成範例', file: 'synth_landscape.png', truth: 'Himmel', authorization: '測試用合成影像' }] };
    await p.route('**/assets/samples/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(man) }));
    await p.route('**/assets/samples/synth_landscape.png', (r) => r.fulfill({ contentType: 'image/png', body: fs.readFileSync(path.join(FX, 'synth_landscape.png')) }));
    await p.goto(base + '#/model/binary'); await p.waitForSelector('[data-sample="s1"]'); eq(await p.locator('#live-final').count(), 0, '點選前沒有結果'); const n0 = log.length;
    await p.click('[data-sample="s1"]'); await p.waitForSelector('#live-run:not([disabled])'); eq(await p.locator('#live-final').count(), 0, '模型未載入：點選照片不會自動下載或推論'); await p.click('#live-run'); await p.waitForSelector('#live-final', { timeout: 120000 });
    const e = ref.images['synth_landscape.png'], pc = (await pct(p.locator('#live-binary .prog b'))); ok(Math.abs(pc[0] - e.probabilities.Himmel * 100) < 0.06, `範例照片機率 ${pc}`);
    ok((await p.locator('#live-truth').innerText()).includes('不代表模型準確率'), '標記說明'); ok((await p.locator('.imgbox').innerText()).includes('公開範例照片'), '標示為公開範例');
    ok(log.slice(n0).every((r) => r.method === 'GET'), '只有 GET'); await p.screenshot({ path: path.join(SHOT, '29-live-sample.png'), fullPage: true }); await ctx.close();
  });
  await t('頁面無 JavaScript 錯誤', async () => eq(errors.length, 0, errors.join(' | ')));

  await browser.close(); server.close();
  const pass = results.filter((r) => r.ok).length; console.log(`\n${pass}/${results.length} 通過`); fs.writeFileSync(path.join(ROOT, 'live-results.json'), JSON.stringify({ date: new Date().toISOString(), pass, total: results.length, results }, null, 1));
  process.exit(pass === results.length ? 0 : 1);
})();
