// 逐張範例照片的真實推論結果（在 Chromium 以網站實際的 ONNX Runtime Web 推論）→ docs/SAMPLE_INFERENCE_RESULTS.json
// 用法：node scripts/sample-results.cjs（需先 npm run build）。只記錄機率，不修改任何結果。
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), man = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/samples/manifest.json'), 'utf8'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; try { r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(path.join(DIST, p))); } catch { r.writeHead(404); r.end(); } });
(async () => {
  await new Promise((r) => srv.listen(0, r)); const b = await chromium.launch(), p = await (await b.newContext({ serviceWorkers: 'block' })).newPage(); const out = [];
  await p.goto(`http://localhost:${srv.address().port}/index.html#/model/binary`); await p.waitForSelector('.sthumb');
  for (let i = 0; i < man.samples.length; i++) {
    const s = man.samples[i]; await p.click(`[data-sample="${s.id}"]`);
    if (i === 0) { await p.waitForSelector('#live-run:not([disabled])'); await p.click('#live-run'); }
    await p.waitForFunction((id) => document.querySelector(`[data-sample="${id}"]`).getAttribute('aria-pressed') === 'true' && document.querySelector('#live-final') && document.querySelector('#live-truth'), s.id, { timeout: 120000 }); await p.waitForTimeout(150);
    const pr = (await p.locator('#live-out .prog b').evaluateAll((bs) => bs.map((b) => +(+b.dataset.p * 100).toFixed(1)))), pred = (await p.locator('#live-final b').innerText()).trim();
    out.push({ id: s.id, category: s.category, label: s.alt, himmel: pr[0], mochi: pr[1], predicted: pred });
  }
  fs.writeFileSync(path.join(ROOT, 'docs/SAMPLE_INFERENCE_RESULTS.json'), JSON.stringify(out, null, 1)); console.table(out.map((o) => ({ ...o, label: o.label.slice(0, 18) }))); await b.close(); srv.close();
})();
