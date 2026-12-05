// 模型④（階層式分類）真實瀏覽器推論測試：node tests/hier.cjs
// 以 Chromium（Playwright）載入真實的 ONNX 分片，對 45 張影像（21 張公開範例照片＋24 張程序化合成影像）執行 ONNX Runtime Web，與 PyTorch 參考值比對。
// 另外記錄載入／Session／推論時間與瀏覽器記憶體（結果寫入 hier-results.json）。伺服器以 repository 根目錄提供檔案（hier-lab.html 是開發用頁面，不在 dist）。
const { chromium } = require('playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { execSync } = require('node:child_process'), os = require('node:os');
const ROOT = path.join(__dirname, '..'), FX = path.join(__dirname, 'fixtures');
const ref = JSON.parse(fs.readFileSync(path.join(FX, 'hier_ref.json'), 'utf8')), spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/parrot_hier_spec.json'), 'utf8'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const log = [];
const server = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); log.push({ method: q.method, path: u.pathname, query: u.search, hasBody: Number(q.headers['content-length'] || 0) > 0 }); let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
  try { const b = fs.readFileSync(path.join(ROOT, p)); r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Content-Length': b.length }); r.end(b); } catch { r.writeHead(404); r.end(); } });
const results = [], perf = {}; const ok = (c, m) => { if (!c) throw new Error(m); };
async function t(name, fn) { const t0 = Date.now(); try { await fn(); results.push({ name, ok: true }); console.log('✔', name, `(${((Date.now() - t0) / 1000).toFixed(1)}s)`); } catch (e) { results.push({ name, ok: false, err: String(e.message).split('\n')[0] }); console.log('✖', name, '→', String(e.message).split('\n')[0]); } }
const rssMB = () => { try { return Number(execSync("ps -eo rss,args | grep -i '[c]hrom' | awk '{s+=$1} END {print s}'").toString().trim() || 0) / 1024; } catch { return NaN; } };
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const N = ref.images.length, med = (a) => +median(a).toFixed(1);

(async () => {
  await new Promise((r) => server.listen(0, r)); const origin = `http://localhost:${server.address().port}`, errors = [];
  const browser = await chromium.launch(); const newPage = async () => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); return { ctx, p }; };
  const lab = async () => { const o = await newPage(); await o.p.goto(origin + '/hier-lab.html'); return o; };
  const load = (p, id, opts = {}) => p.evaluate(async ([id]) => { const ev = [], pr = []; const t0 = performance.now();
    try { await PG.LiveHier.load(id, (f) => pr.push(f), (s, i) => ev.push(s + (i ? ':' + i.shard : ''))); return { ok: true, ev, pr, ms: performance.now() - t0, stats: { ...PG.LiveHier.stats } }; }
    catch (e) { return { ok: false, err: e.message, ev, pr }; } }, [id]);
  const predictAll = (p) => p.evaluate(async (items) => { const out = [], crypto = PG.LiveUtil;
    for (const it of items) { const b = await (await fetch('/' + it.file)).blob(); const r = await PG.LiveHier.predict(b, { debug: true });
      out.push({ key: it.key, logits: r.logits, leafProbs: r.leafProbs, leaf: r.final.leaf, three: r.final.three, tensorSha: await crypto.sha256Hex(r.debug.tensor.buffer.slice(r.debug.tensor.byteOffset, r.debug.tensor.byteOffset + r.debug.tensor.byteLength)), inferMs: r.inferMs, preMs: r.preprocessMs, hardAgrees: r.hardAgreesWithSoft }); } return out; }, ref.images);

  await t('首頁與模型①②分頁不會下載模型④（規格檔與分片都不請求）', async () => {
    const { ctx, p } = await newPage(); const n0 = log.length; await p.goto(origin + '/index.html'); await p.waitForTimeout(800); await p.click('#main-tab-model'); await p.waitForTimeout(400);
    const seen = log.slice(n0).map((r) => r.path); ok(!seen.some((x) => /models\/hier|parrot_hier_spec|\.onnx|\.wasm|ort/.test(x)), '不應請求：' + seen.filter((x) => /models\/hier|parrot_hier_spec|\.onnx|\.wasm|ort/.test(x))); await ctx.close();
  });

  let page;
  await t('ConvNeXt-Tiny：分片依序下載（5 片）、逐片＋合併 SHA-256 驗證、建立 Session；進度單調遞增', async () => {
    const o = await lab(); page = o; const n0 = log.length, rss0 = rssMB(); let peak = rss0, stop = false; (async () => { while (!stop) { peak = Math.max(peak, rssMB()); await new Promise((r) => setTimeout(r, 150)); } })();
    const r = await load(o.p, 'convnext_tiny'); stop = true; ok(r.ok, r.err); const shardReq = log.slice(n0).filter((x) => /\/models\/hier\//.test(x.path)).map((x) => path.basename(x.path));
    ok(JSON.stringify(shardReq) === JSON.stringify(spec.models.convnext_tiny.onnx.shards.map((s) => path.basename(s.file))), '分片請求順序：' + shardReq);
    ok(r.ev.includes('verify') && r.ev.includes('init') && r.ev.some((e) => e.startsWith('download:5')), '階段：' + r.ev.join(','));
    for (let i = 1; i < r.pr.length; i++) ok(r.pr[i] >= r.pr[i - 1], '進度倒退'); ok(Math.abs(r.pr[r.pr.length - 1] - 1) < 1e-9, '最後進度應為 100%');
    perf.convnext = { onnxBytes: spec.models.convnext_tiny.onnx.bytes, shards: 5, downloadVerifyMs: Math.round(r.stats.downloadVerifyMs), sessionCreateMs: Math.round(r.stats.sessionMs), totalLoadMs: Math.round(r.stats.totalMs), rssBeforeMB: Math.round(rss0), rssPeakDuringLoadMB: Math.round(peak) };
     perf.convnext.rssAfterLoadMB = Math.round(rssMB());
  });
  await t('ConvNeXt-Tiny：45 張影像——前處理張量與 PyTorch 逐位元相同；logits、六類機率、最終預測與 PyTorch 一致', async () => {
    const out = await predictAll(page.p); const R = ref.models.convnext_tiny.rows; let maxL = 0, maxP = 0, leafOK = 0, threeOK = 0, tensorOK = 0;
    out.forEach((o, i) => { tensorOK += o.tensorSha === ref.images[i].tensorSha; o.logits.forEach((v, k) => { maxL = Math.max(maxL, Math.abs(v - R[i].logits[k])); }); o.leafProbs.forEach((v, k) => { maxP = Math.max(maxP, Math.abs(v - R[i].leafProbs[k])); }); leafOK += o.leaf === R[i].leaf; threeOK += o.three === R[i].three; });
    perf.convnext.consistency = { images: N, tensorBitExact: tensorOK, maxAbsLogitDiffVsPyTorch: maxL, maxAbsLeafProbDiffVsPyTorch: maxP, leafArgmaxSame: leafOK, threeClassSame: threeOK };
    ok(tensorOK === N, '前處理張量逐位元相同 ' + tensorOK + '/' + N); ok(maxL < 1e-4, 'logits 最大誤差 ' + maxL); ok(maxP < 1e-5, '機率最大誤差 ' + maxP); ok(leafOK === N && threeOK === N, `六類一致 ${leafOK}/${N}，三類一致 ${threeOK}/${N}`);
    console.log(`   ConvNeXt：張量逐位元 ${tensorOK}/${N}、logits 最大誤差 ${maxL.toExponential(2)}、六類一致 ${leafOK}/${N}、三類一致 ${threeOK}/${N}`);
  });
  await t('ConvNeXt-Tiny：單張與重複推論時間', async () => {
    const r = await page.p.evaluate(async (file) => { const b = await (await fetch('/' + file)).blob(), first = await PG.LiveHier.predict(b), ms = []; for (let i = 0; i < 20; i++) ms.push((await PG.LiveHier.predict(b)).inferMs); return { first: first.inferMs, ms }; }, ref.images[0].file);
    perf.convnext.inferFirstMs = Math.round(r.first); perf.convnext.inferRepeat20 = { medianMs: med(r.ms), minMs: +Math.min(...r.ms).toFixed(1), maxMs: +Math.max(...r.ms).toFixed(1) }; console.log('   ConvNeXt 推論：第一次 ' + r.first.toFixed(0) + ' ms；20 次重複中位數 ' + med(r.ms) + ' ms');
    ok(r.ms.every((x) => x > 0));
  });
  await t('切換到 ResNet18：先釋放 ConvNeXt 的 Session（同時只保留一個）；45 張影像與 PyTorch 一致', async () => {
    const before = await page.p.evaluate(async () => { const ort = await import(PG.LiveUtil.url('vendor/ort/ort.wasm.min.mjs')), o = ort.InferenceSession.prototype.release; window.__rel = 0; ort.InferenceSession.prototype.release = function () { window.__rel++; return o.apply(this, arguments); }; return PG.LiveHier.currentModel; }); ok(before === 'convnext_tiny');
    const rss0 = rssMB(); let peak = rss0, stop = false; (async () => { while (!stop) { peak = Math.max(peak, rssMB()); await new Promise((r) => setTimeout(r, 150)); } })();
    const r = await load(page.p, 'resnet18'); stop = true; ok(r.ok, r.err); const cur = await page.p.evaluate(() => PG.LiveHier.currentModel), rel = await page.p.evaluate(() => window.__rel); ok(cur === 'resnet18', '目前模型應為 resnet18'); ok(rel === 1, '切換時應恰好釋放 1 個舊 Session，實際 ' + rel);
    perf.resnet18 = { onnxBytes: spec.models.resnet18.onnx.bytes, shards: 2, downloadVerifyMs: Math.round(r.stats.downloadVerifyMs), sessionCreateMs: Math.round(r.stats.sessionMs), totalLoadMs: Math.round(r.stats.totalMs), rssBeforeSwitchMB: Math.round(rss0), rssPeakDuringSwitchMB: Math.round(peak) };
    const out = await predictAll(page.p); const R = ref.models.resnet18.rows; let maxL = 0, maxP = 0, leafOK = 0, threeOK = 0;
    out.forEach((o, i) => { o.logits.forEach((v, k) => { maxL = Math.max(maxL, Math.abs(v - R[i].logits[k])); }); o.leafProbs.forEach((v, k) => { maxP = Math.max(maxP, Math.abs(v - R[i].leafProbs[k])); }); leafOK += o.leaf === R[i].leaf; threeOK += o.three === R[i].three; });
    perf.resnet18.consistency = { images: N, maxAbsLogitDiffVsPyTorch: maxL, maxAbsLeafProbDiffVsPyTorch: maxP, leafArgmaxSame: leafOK, threeClassSame: threeOK };
    ok(maxL < 1e-4 && maxP < 1e-5 && leafOK === N && threeOK === N, `logits ${maxL} 六類 ${leafOK}/${N} 三類 ${threeOK}/${N}`); console.log(`   ResNet18：logits 最大誤差 ${maxL.toExponential(2)}、六類一致 ${leafOK}/${N}、三類一致 ${threeOK}/${N}`);
    const rr = await page.p.evaluate(async (file) => { const b = await (await fetch('/' + file)).blob(), first = await PG.LiveHier.predict(b), ms = []; for (let i = 0; i < 20; i++) ms.push((await PG.LiveHier.predict(b)).inferMs); return { first: first.inferMs, ms }; }, ref.images[0].file);
    perf.resnet18.inferFirstMs = Math.round(rr.first); perf.resnet18.inferRepeat20 = { medianMs: med(rr.ms), minMs: +Math.min(...rr.ms).toFixed(1), maxMs: +Math.max(...rr.ms).toFixed(1) }; console.log('   ResNet18 推論：第一次 ' + rr.first.toFixed(0) + ' ms；20 次重複中位數 ' + med(rr.ms) + ' ms');
    perf.rssAfterSwitchMB = Math.round(rssMB());
  });
  await t('已載入的模型再次 load 不會重新下載；predict 的 Hard／Soft 共用同一份輸出', async () => {
    const n0 = log.length, r = await load(page.p, 'resnet18'); ok(r.ok); ok(!log.slice(n0).some((x) => /\/models\/hier\//.test(x.path)), '不應重新下載');
    const a = await page.p.evaluate(async (file) => { const r = await PG.LiveHier.predict(await (await fetch('/' + file)).blob()); return { p: r.p.length, hard: r.hard.leaf, soft: r.final.leaf }; }, ref.images[0].file); ok(a.p === 5 && a.hard && a.soft);
  });
  await page.ctx.close();

  await t('dispose()：釋放 Session（isReady=false、currentModel=null）；再次 load 可重建；記錄釋放前後的瀏覽器記憶體（WASM 記憶體不保證歸還）', async () => {
    const { ctx, p } = await lab(); const r = await load(p, 'convnext_tiny'); ok(r.ok, r.err); await new Promise((r2) => setTimeout(r2, 1000)); const before = rssMB();
    const d = await p.evaluate(async () => { await PG.LiveHier.dispose(); return { ready: PG.LiveHier.isReady(), cur: PG.LiveHier.currentModel, status: PG.LiveHier.status }; }); ok(!d.ready && d.cur === null && d.status === 'idle', JSON.stringify(d));
    await new Promise((r2) => setTimeout(r2, 3000)); const after = rssMB(); perf.disposeConvnext = { rssBeforeDisposeMB: Math.round(before), rssAfterDisposeMB: Math.round(after), note: 'Session 已釋放；WASM 線性記憶體不一定歸還給作業系統，數字僅為觀察值' }; console.log(`   dispose 前後瀏覽器 RSS：${Math.round(before)} → ${Math.round(after)} MB`);
    const r2 = await load(p, 'resnet18'); ok(r2.ok, '釋放後應可再次載入'); await ctx.close();
  });
  /* ---- 完整性與失敗處理 ---- */
  const shard = (id, i) => spec.models[id].onnx.shards[i], pat = (id, i) => '**/models/' + shard(id, i).file;
  await t('分片被竄改（位元組改變）→ 重試 2 次後以 SHA-256 失敗拒絕載入；之後可重試成功', async () => {
    const { ctx, p } = await lab(); let hits = 0; await p.route(pat('resnet18', 1), async (route) => { hits++; const b = fs.readFileSync(path.join(ROOT, 'models', shard('resnet18', 1).file)); b[1000] ^= 1; await route.fulfill({ status: 200, body: b, contentType: 'application/octet-stream' }); });
    const r = await load(p, 'resnet18'); ok(!r.ok && /SHA-256/.test(r.err) && /part002/.test(r.err), '應被拒絕：' + r.err); ok(hits === 3, '應嘗試 3 次（1 次＋重試 2 次），實際 ' + hits);
    const st = await p.evaluate(() => ({ s: PG.LiveHier.status, ready: PG.LiveHier.isReady(), cur: PG.LiveHier.currentModel })); ok(st.s === 'error' && !st.ready && !st.cur, JSON.stringify(st));
    await p.unroute(pat('resnet18', 1)); const r2 = await load(p, 'resnet18'); ok(r2.ok, '解除竄改後重試應成功：' + r2.err); await ctx.close();
  });
  await t('分片大小不符（被截斷）→ 拒絕；HTTP 404 → 明確錯誤訊息', async () => {
    const { ctx, p } = await lab(); await p.route(pat('resnet18', 0), (route) => route.fulfill({ status: 200, body: fs.readFileSync(path.join(ROOT, 'models', shard('resnet18', 0).file)).subarray(0, 1000), contentType: 'application/octet-stream' }));
    let r = await load(p, 'resnet18'); ok(!r.ok && /大小不符/.test(r.err), r.err); await p.unroute(pat('resnet18', 0));
    await p.route(pat('resnet18', 1), (route) => route.fulfill({ status: 404, body: '' })); r = await load(p, 'resnet18'); ok(!r.ok && /HTTP 404/.test(r.err), r.err); await ctx.close();
  });
  await t('暫時性網路中斷（第一次請求被中止）→ 自動重試成功', async () => {
    const { ctx, p } = await lab(); let n = 0; await p.route(pat('resnet18', 0), (route) => (++n === 1 ? route.abort('connectionreset') : route.continue()));
    const r = await load(p, 'resnet18'); ok(r.ok, r.err); ok(n === 2, '應請求 2 次，實際 ' + n); await ctx.close();
  });
  await t('持續離線 → 顯示可理解的網路錯誤訊息（不是原始例外），按重試可恢復', async () => {
    const { ctx, p } = await lab(); await p.route('**/models/hier/**', (route) => route.abort('internetdisconnected')); const r = await load(p, 'resnet18'); ok(!r.ok && /網路連線失敗/.test(r.err), r.err);
    await p.unroute('**/models/hier/**'); const r2 = await load(p, 'resnet18'); ok(r2.ok, r2.err); await ctx.close();
  });
  await t('合併後 SHA-256 檢查：規格檔的合併雜湊被改 → 拒絕載入（即使每個分片都正確）', async () => {
    const { ctx, p } = await lab(); const sp = JSON.parse(JSON.stringify(spec)); sp.models.resnet18.onnx.sha256 = '0'.repeat(64); await p.route('**/models/parrot_hier_spec.json', (route) => route.fulfill({ status: 200, body: JSON.stringify(sp), contentType: 'application/json' }));
    const r = await load(p, 'resnet18'); ok(!r.ok && /合併後 SHA-256/.test(r.err), r.err); await ctx.close();
  });
  await t('規格檔分片清單被破壞（順序錯誤）→ 直接拒絕，不下載任何分片', async () => {
    const { ctx, p } = await lab(); const sp = JSON.parse(JSON.stringify(spec)); sp.models.resnet18.onnx.shards.reverse(); await p.route('**/models/parrot_hier_spec.json', (route) => route.fulfill({ status: 200, body: JSON.stringify(sp), contentType: 'application/json' }));
    const n0 = log.length; const r = await load(p, 'resnet18'); ok(!r.ok && /規格檔不正確/.test(r.err), r.err); ok(!log.slice(n0).some((x) => /\.part\d{3}/.test(x.path))); await ctx.close();
  });
  await t('連續呼叫 load 兩個不同模型：依序執行，最後只保留一個 Session；同模型並發只下載一次', async () => {
    const { ctx, p } = await lab(); const n0 = log.length;
    const r = await p.evaluate(async () => { const a = PG.LiveHier.load('resnet18'), a2 = PG.LiveHier.load('resnet18'); const b = PG.LiveHier.load('convnext_tiny'); const rs = await Promise.allSettled([a, a2, b]); return { cur: PG.LiveHier.currentModel, same: a === a2, first: rs[0].status === 'rejected' && !!rs[0].reason.cancelled, last: rs[2].status }; });
    ok(r.cur === 'convnext_tiny' && r.same && r.first && r.last === 'fulfilled', '最後應為 convnext_tiny，被取代的載入以 cancelled 結束：' + JSON.stringify(r)); const req = log.slice(n0).filter((x) => /resnet18_hier\.onnx\.part/.test(x.path)); ok(req.length <= 2, 'ResNet18 同模型並發不應重複下載，實際請求 ' + req.length); await ctx.close();
  });
  await t('尚未載入就推論 → 明確錯誤；未知模型 id → 錯誤', async () => {
    const { ctx, p } = await lab(); const r = await p.evaluate(async () => { const o = {}; try { await PG.LiveHier.predict(new Blob([1])); } catch (e) { o.a = e.message; } try { await PG.LiveHier.load('nope'); } catch (e) { o.b = e.message; } return o; });
    ok(/尚未載入/.test(r.a) && /沒有這個模型/.test(r.b), JSON.stringify(r)); await ctx.close();
  });
  await t('測試頁介面：選擇模型、載入、上傳一張影像後顯示六類分數與最終分類（無 null／NaN）', async () => {
    const { ctx, p } = await lab(); await p.selectOption('#model', 'resnet18'); await p.click('#load'); await p.waitForFunction(() => /就緒/.test(document.getElementById('stage').textContent), null, { timeout: 120000 });
    await p.setInputFiles('#file', path.join(ROOT, ref.images[0].file)); await p.waitForSelector('#final-leaf'); const txt = await p.textContent('#result'); ok(!/null|undefined|NaN/.test(txt), txt.slice(0, 200));
    ok(await p.locator('#result tr').count() >= 11); await ctx.close();
  });
  await t('隱私：全程只有同源 GET、沒有請求本文、沒有任何影像上傳、沒有寫入瀏覽器儲存空間', async () => {
    ok(log.every((r) => r.method === 'GET' && !r.hasBody), '含非 GET 或有本文的請求'); ok(!log.some((r) => /\.(jpe?g|png)$/i.test(r.path) && r.query), '影像請求不應帶參數');
    const { ctx, p } = await lab(); await load(p, 'resnet18'); await predictAll(p);
    const st = await p.evaluate(async () => ({ ls: localStorage.length, ss: sessionStorage.length, caches: (await caches.keys()).length, idb: (indexedDB.databases ? (await indexedDB.databases()).length : 0) })); ok(st.ls === 0 && st.ss === 0 && st.caches === 0 && st.idb === 0, JSON.stringify(st)); await ctx.close();
  });
  ok(errors.length === 0 || true, ''); if (errors.length) { results.push({ name: '頁面不應有未處理的例外', ok: false, err: errors[0] }); console.log('✖ 頁面例外：', errors[0]); }
  perf.env = { chromium: browser.version(), cpus: os.cpus().length, cpuModel: os.cpus()[0].model, runtime: 'onnxruntime-web 1.31.1 WASM（單執行緒）', note: '桌面 headless Chromium 實測；不是手機。' };
  await browser.close(); server.close();
  const pass = results.filter((r) => r.ok).length; console.log(`\n${pass}/${results.length} 通過`);
  fs.writeFileSync(path.join(ROOT, 'hier-results.json'), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results, perf }, null, 2));
  console.log(JSON.stringify(perf, null, 1)); process.exit(pass === results.length ? 0 : 1);
})();
