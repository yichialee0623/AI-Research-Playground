// 合成「修正前 | 修正後」比較圖：node scripts/compare-v22.cjs
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const D = path.join(__dirname, '../docs/screenshots/v22/');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
  for (const [k, title] of [['360px-x1-light-confusion', '360px・Part 1 二元分類'], ['360px-x1.25-light-confusion', '360px・系統字體 125%'], ['320px-x1-light-confusion', '320px・極窄螢幕'], ['360px-x1-light-research', '360px・研究成果'], ['390px-x1-dark-research', '390px・深色模式研究成果'], ['412px-x1.5-light-confusion', '412px・系統字體 150%']]) {
    const img = (l) => 'data:image/png;base64,' + fs.readFileSync(D + `${l}-${k}.png`).toString('base64');
    await p.setContent(`<body style="margin:0;background:#fff;font-family:sans-serif"><div style="display:flex;gap:24px;padding:16px;justify-content:center;align-items:flex-start">
      <figure style="margin:0;text-align:center"><div style="font-weight:700;color:#b91c1c;margin-bottom:6px">修正前（V2.1）</div><img src="${img('before')}" style="width:380px;border:1px solid #ccc"></figure>
      <figure style="margin:0;text-align:center"><div style="font-weight:700;color:#15803d;margin-bottom:6px">修正後（V2.2）</div><img src="${img('after')}" style="width:380px;border:1px solid #ccc"></figure></div>
      <div style="text-align:center;font-weight:700;padding-bottom:10px">${title}</div></body>`);
    await p.waitForTimeout(150); await p.screenshot({ path: D + `compare-${k}.png`, fullPage: true });
  }
  await b.close();
})();
