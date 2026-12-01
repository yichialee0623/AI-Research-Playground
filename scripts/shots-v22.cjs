// 手機版截圖：node scripts/shots-v22.cjs <before|after>
const { chromium } = require('playwright'), path = require('path');
const label = process.argv[2] || 'after', ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'docs/screenshots/v22/');
const base = 'file://' + path.join(ROOT, 'dist/index.html');
(async () => {
  const b = await chromium.launch();
  for (const [w, scale, theme] of [[360, 1, 'light'], [360, 1.25, 'light'], [320, 1, 'light'], [390, 1, 'dark'], [412, 1.5, 'light']]) {
    const c = await b.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await c.newPage(); await p.addInitScript((t) => { try { localStorage.setItem('pg-theme', t); } catch (e) {} }, theme);
    for (const [route, name] of [['metrics/confusion', 'confusion'], ['metrics/research', 'research']]) {
      await p.goto(base + '#/' + route); await p.reload(); await p.waitForTimeout(250);
      if (scale !== 1) await p.addStyleTag({ content: 'html{font-size:' + 16 * scale + 'px !important}' });
      await p.waitForTimeout(100);
      await p.screenshot({ path: OUT + `${label}-${w}px-x${scale}-${theme}-${name}.png` });
    }
    await c.close();
  }
  await b.close();
})();
