// V3.0.1 截圖：node scripts/shots-v301.cjs <before|after>（只使用合成測試影像；不含任何真實照片）
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const label = process.argv[2] || 'after', ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'docs/screenshots/v301/'), FX = path.join(ROOT, 'tests/fixtures/');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; try { const b = fs.readFileSync(path.join(DIST, p)); r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
(async () => {
  await new Promise((r) => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}/index.html`, b = await chromium.launch();
  for (const [name, vp, mobile] of [['desktop', { width: 1280, height: 900 }, false], ['phone', { width: 390, height: 800 }, true]]) {
    const ctx = await b.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1, serviceWorkers: 'block' }), p = await ctx.newPage();
    await p.goto(base + '#/model/binary'); await p.waitForSelector('.panel .card'); await p.waitForTimeout(600);
    await p.screenshot({ path: OUT + `${label}-${name}-binary-default.png`, fullPage: true });
    if (label === 'after') { await p.click('#bin-mode-sim'); await p.waitForSelector('.final'); await p.waitForTimeout(200); await p.screenshot({ path: OUT + `after-${name}-binary-sim.png`, fullPage: true }); }
    await p.goto(base + '#/metrics/research'); await p.reload(); await p.waitForSelector('.real-zone'); await p.screenshot({ path: OUT + `${label}-${name}-header-research.png`, clip: { x: 0, y: 0, width: vp.width, height: Math.min(vp.height, 330) } });
    await ctx.close();
  }
  await b.close(); srv.close();
})();
