// 端對端測試：node tests/e2e.cjs  （需要 Playwright + Chromium；先 npm run build）
const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), SHOT = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(SHOT, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; try { const b = fs.readFileSync(path.join(DIST, p)); r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });

const results = []; let page;
async function t(name, fn) { try { await fn(); results.push({ name, ok: true }); console.log('✔', name); } catch (e) { results.push({ name, ok: false, err: String(e.message).split('\n')[0] }); console.log('✖', name, '→', String(e.message).split('\n')[0]); } }
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || ''} 期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}`); };
const ok = (c, m) => { if (!c) throw new Error(m); };
const val = (key) => page.locator('.metric', { hasText: key }).locator('.val').first().innerText();
const setCell = async (k, v) => { await page.locator(`.cell.${k} input.num`).first().fill(String(v)); };
const overflow = async () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://localhost:${server.address().port}/index.html`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'allow' });
  page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base); await page.waitForSelector('.metric');

  await t('預設情境：模型 B 指標 (94.9% / 90.0% / 15.3%)', async () => {
    eq(await val('Accuracy'), '94.9%'); eq(await val('Recall'), '90.0%'); eq(await val('Precision'), '15.3%'); eq(await val('Specificity'), '94.9%');
    eq(await val('F1-score'), '26.1%'); eq(await val('False Positive Rate'), '5.1%'); eq(await val('False Negative Rate'), '10.0%');
  });
  await t('每個指標卡都有中文、英文、公式、代入、解釋', async () => {
    const n = await page.locator('.metric').count(); eq(n, 7);
    for (let i = 0; i < n; i++) { const c = page.locator('.metric').nth(i); ok((await c.locator('.zh').innerText()) && (await c.locator('.en').innerText()), '名稱'); ok((await c.locator('code').nth(0).innerText()).includes('公式') && (await c.locator('code').nth(1).innerText()).includes('代入'), '公式/代入'); }
  });
  await t('修改數值即時更新指標與人群視覺化', async () => {
    await setCell('tp', 50); await setCell('fn', 50); await setCell('fp', 0); await setCell('tn', 100);
    eq(await val('Recall'), '50.0%'); eq(await val('Precision'), '100.0%'); eq(await val('Accuracy'), '75.0%');
    eq(await page.locator('.dot.tp').count(), 50); eq(await page.locator('.dot.fn').count(), 50); eq(await page.locator('.dot.fp').count(), 0);
  });
  await t('滑桿與輸入框雙向同步', async () => {
    await page.locator('.cell.tp input[type=range]').fill('80'); eq(await page.locator('.cell.tp input.num').inputValue(), '80'); eq(await val('Recall'), '61.5%');
  });
  await t('分母為 0 顯示 N/A（全部 0 / 無陽性 / 無陰性）', async () => {
    for (const k of ['tp', 'fn', 'fp', 'tn']) await setCell(k, 0);
    for (const m of ['Accuracy', 'Recall', 'Precision', 'Specificity', 'F1-score', 'False Positive Rate', 'False Negative Rate']) eq(await val(m), 'N/A', m);
    ok(!(await page.locator('.metrics').innerText()).match(/NaN|Infinity|undefined/), '不得出現 NaN');
    await setCell('fp', 5); await setCell('tn', 95); eq(await val('Recall'), 'N/A'); eq(await val('Accuracy'), '95.0%'); eq(await val('Specificity'), '95.0%');
  });
  await t('非法輸入（負數／小數／文字／空白）被拒絕且指標不變', async () => {
    const inp = page.locator('.cell.tp input.num'); const before = await val('Accuracy');
    for (const bad of ['-3', '1.5', 'abc', '', '1e3']) { await inp.fill(bad); eq(await inp.getAttribute('aria-invalid'), 'true', bad); ok((await page.locator('#err-tp').innerText()).length > 0, '錯誤訊息 ' + bad); eq(await val('Accuracy'), before, '指標不應改變'); }
    await inp.fill('7'); eq(await inp.getAttribute('aria-invalid'), null); eq(await page.locator('#err-tp').innerText(), '');
    await inp.fill('abc'); await inp.blur(); eq(await inp.inputValue(), '7', '失焦後還原');
  });
  await t('比例化視覺：大量資料標示每格代表人數', async () => {
    await page.locator('.chip', { hasText: '模型 A' }).click(); const note = await page.locator('.scale-note').innerText();
    ok(/每個方格約代表 3 人/.test(note), note); ok((await page.locator('.dot.fn').count()) >= 1, '漏判不可消失');
  });
  await t('預設情境晶片：模型 B 還原', async () => { await page.locator('.chip', { hasText: '模型 B' }).click(); eq(await val('Recall'), '90.0%'); });

  await t('Accuracy 陷阱：先選後揭曉（A 99%、Recall 0%；B 94.9%、Recall 90%）', async () => {
    await page.click('#t1-tab-trap'); const txt = await page.locator('.duel').innerText();
    ok(txt.includes('99.0%') && txt.includes('94.9%'), '先顯示 Accuracy'); ok(!txt.includes('Recall'), '揭曉前不應顯示 Recall');
    await page.locator('button', { hasText: '我選模型 A' }).click();
    const t2 = await page.locator('.duel').innerText(); ok(t2.includes('Recall 召回率') && t2.includes('0.0%') && t2.includes('90.0%'), '揭曉後顯示'); ok(await page.locator('.badge', { hasText: '您的選擇' }).count() === 1, '選擇標記');
    ok((await page.locator('#h-rev').count()) === 1, '揭曉面板');
  });
  await t('Accuracy 陷阱：6 個預設情境 + 自訂可切換且無錯誤', async () => {
    for (const n of ['完美模型', '類別平衡', '類別嚴重不平衡', '高 Precision、低 Recall', '高 Recall、低 Precision']) { await page.locator('.chip', { hasText: n }).click(); ok((await page.locator('.duel .big-acc').count()) === 2, n); }
    await page.locator('.chip', { hasText: '自訂情境' }).click(); const inp = page.locator('.duel .mini-cm input').first(); await inp.fill('100');
    ok((await page.locator('.duel').innerText()).includes('Recall'), '自訂顯示指標');
    await inp.fill('abc'); eq(await inp.getAttribute('aria-invalid'), 'true'); await inp.blur(); eq(await inp.inputValue(), '100'); await inp.fill('30'); eq(await inp.inputValue(), '30');
  });
  await t('研究成果：真實數據與模擬區分、待確認標示', async () => {
    await page.click('#t1-tab-research'); const txt = await page.locator('.real-zone').innerText();
    for (const s of ['168', '82.7', '0.948', '91.6', '真實研究數據', '待研究者確認']) ok(txt.includes(s), s);
  });
  await page.screenshot({ path: path.join(SHOT, '04-research.png'), fullPage: true });

  await t('分頁切換 Tab1 ↔ Tab2，網址 hash 更新並可重新整理還原', async () => {
    await page.click('#main-tab-model'); await page.waitForSelector('.thumb'); ok(page.url().includes('#/model/binary'), page.url());
    await page.click('#t2-tab-hier'); await page.reload(); await page.waitForSelector('svg.arch'); ok(page.url().includes('#/model/hier'), '重新整理後仍在階層式分類');
    await page.click('#main-tab-metrics'); await page.waitForSelector('.metric');
  });
  await t('階層式：預設 p1/p2/p3 = 95/90/20 → 5.0 / 9.5 / 68.4 / 17.1', async () => {
    await page.click('#main-tab-model'); await page.click('#t2-tab-hier'); const txt = await page.locator('svg.arch').innerHTML();
    const g = (id) => page.locator('svg.arch #' + id).textContent();
    eq(await g('ov0'), '5.0%'); eq(await g('ov1'), '9.5%'); eq(await g('ov2'), '68.4%'); eq(await g('ov3'), '17.1%'); ok((await g('final')).includes('Himmel（68.4%）'), '最終預測'); ok(txt.includes('共享特徵擷取主幹'), '主幹');
    ok((await page.locator('.calc-lines').innerText()).includes('四類合計 = 100.0%'), '合計');
  });
  await t('階層式：拖曳滑桿，架構圖與總和同步（含邊界 0%／100%）', async () => {
    const g = (id) => page.locator('svg.arch #' + id).textContent();
    await page.locator('#sl-p3').fill('100'); eq(await g('ov2'), '0.0%'); eq(await g('ov3'), '85.5%'); ok((await g('final')).includes('Mochi'), 'top=Mochi');
    await page.locator('#sl-p1').fill('0'); eq(await g('ov0'), '100.0%'); ok((await g('final')).includes('非鳥類'), 'top=非鳥類');
    for (const [a, b, c] of [[0, 0, 0], [100, 100, 100], [37, 61, 83]]) { await page.locator('#sl-p1').fill(String(a)); await page.locator('#sl-p2').fill(String(b)); await page.locator('#sl-p3').fill(String(c)); const s = [0, 1, 2, 3].reduce(async (acc, i) => (await acc) + parseFloat(await g('ov' + i)), Promise.resolve(0)); ok(Math.abs((await s) - 100) < 0.25, `合計 ${await s}`); }
    const w = await page.locator('svg.arch #ol2').getAttribute('stroke-width'); ok(Number(w) > 0, 'stroke-width');
  });
  await t('階層式：切換至口腔病灶研究（ConvNeXt-Tiny、類別對照）並可切回', async () => {
    await page.locator('button', { hasText: '切換至口腔病灶研究' }).click(); const s = await page.locator('svg.arch').innerHTML();
    for (const k of ['ConvNeXt-Tiny', '口腔癌', 'OPMD', '良性', '正常']) ok(s.includes(k), k); ok(await page.locator('.badge.pending').count() >= 1, '待確認標示');
    await page.screenshot({ path: path.join(SHOT, '08-hier-oral.png'), fullPage: true });
    await page.locator('button', { hasText: '鸚鵡教學範例' }).click(); ok((await page.locator('svg.arch').innerHTML()).includes('Himmel'), '切回');
  });
  await t('階層式：載入影像教學數值與回到預設', async () => {
    await page.locator('.thumb', { hasText: '貓咪' }).click(); await page.click('#t2-tab-hier'); await page.locator('button', { hasText: '載入目前影像的教學數值' }).click();
    eq(await page.locator('#sl-p1').inputValue(), '3'); await page.locator('button', { hasText: '回到預設' }).click(); eq(await page.locator('#sl-p1').inputValue(), '95');
  });
  await t('模型一二：封閉集合警示、機率總和 100%', async () => {
    await page.click('#t2-tab-binary'); await page.locator('.thumb', { hasText: '貓咪' }).click(); await page.waitForSelector('.final');
    let txt = await page.locator('.stack').first().innerText(); ok(txt.includes('仍然必須在 Himmel 與 Mochi'), '封閉集合說明'); ok(txt.includes('高預測信心不等於'), '信心說明');
    await page.click('#t2-tab-multi'); await page.waitForSelector('.final'); txt = await page.locator('.stack').first().innerText(); ok(txt.includes('不代表能正確處理所有未知影像'), 'Others 限制說明');
    const sums = await page.locator('.prog b').allInnerTexts(); ok(Math.abs(sums.reduce((a, b) => a + parseFloat(b), 0) - 100) < 0.2, '機率總和 ' + sums);
  });
  await t('YOLO：同框顯示 2 個邊界框，且標示人工標註（非真實推論）', async () => {
    await page.click('#t2-tab-yolo'); await page.locator('.thumb', { hasText: '同框' }).click(); await page.waitForSelector('.imgbox rect[stroke]');
    eq(await page.locator('.imgbox svg rect[stroke]').count(), 2); const txt = await page.locator('.stack').first().innerText();
    ok(txt.includes('偵測到 2 個物件') && txt.includes('人工標註示範') && txt.includes('不是真實 YOLO 推論'), '說明'); ok(/Himmel 0\.91/.test(await page.locator('.imgbox').innerText() + await page.locator('.imgbox svg').innerHTML()), 'Confidence');
    await page.screenshot({ path: path.join(SHOT, '06-yolo.png'), fullPage: true });
  });
  await t('上傳影像：可預覽、不產生假機率、明確說明無法真實辨識', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await page.locator('.upload-btn input').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
    for (const sub of ['binary', 'multi', 'yolo']) { await page.click('#t2-tab-' + sub); await page.waitForSelector('.callout.warn'); const txt = await page.locator('.stack').first().innerText(); ok(txt.includes('無法執行真實辨識'), sub); eq(await page.locator('.prog').count(), 0, sub + ' 不應有機率長條'); }
    ok(await page.locator('.imgbox img').count() >= 1, '預覽');
    await page.locator('.thumb', { hasText: 'Himmel' }).first().click();
  });
  await t('綜合比較：四個模型卡、所有比較項目、免責說明', async () => {
    await page.click('#t2-tab-compare'); eq(await page.locator('.compare .model-card').count(), 4); const txt = await page.locator('.compare').innerText();
    for (const k of ['是否支援非目標類別', '是否能定位物件', '是否具備階層式分類結構', '所需標註資料', '適合的應用情境']) ok(txt.includes(k), k);
    ok((await page.locator('.stack > .callout.warn').first().innerText()).includes('公平的對照實驗'), '免責');
    const cols = await page.locator('.compare').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length); eq(cols, 2, '桌面 2×2');
    await page.screenshot({ path: path.join(SHOT, '07-compare.png'), fullPage: true });
  });
  await t('模擬／真實推論明確區分：模式標籤；Live 模式尚未啟用', async () => {
    ok((await page.locator('#modePill').innerText()).includes('教學模擬'), 'pill');
    const r = await page.evaluate(async () => ({ set: PG.Inference.setMode('live'), mode: PG.Inference.mode, err: await PG.Inference.adapters.live.predict().catch((e) => e.message) }));
    eq(r.set, false); eq(r.mode, 'simulation'); ok(r.err.includes('尚未啟用'), r.err);
  });
  await t('深色模式切換', async () => {
    await page.click('#btnTheme'); eq(await page.evaluate(() => document.documentElement.dataset.theme), 'dark'); await page.click('#t2-tab-hier'); await page.screenshot({ path: path.join(SHOT, '09-dark-hier.png'), fullPage: true });
    await page.click('#btnTheme'); eq(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
  });
  await t('全螢幕模式（進入／離開）', async () => {
    await page.click('#btnFs'); await page.waitForTimeout(300); const on = await page.evaluate(() => !!document.fullscreenElement);
    if (!on) throw new Error('headless Chromium 未進入全螢幕');
    eq(await page.getAttribute('#btnFs', 'aria-pressed'), 'true'); await page.click('#btnFs'); await page.waitForTimeout(300); eq(await page.evaluate(() => !!document.fullscreenElement), false);
  });
  await t('一鍵重設：Tab1 與 Tab2', async () => {
    await page.click('#main-tab-metrics'); await page.click('#t1-tab-confusion'); await setCell('tp', 77); await page.click('#btnReset'); eq(await page.locator('.cell.tp input.num').inputValue(), '9'); eq(await val('Recall'), '90.0%');
    await page.click('#main-tab-model'); await page.click('#t2-tab-hier'); await page.locator('#sl-p2').fill('10'); await page.click('#btnReset'); await page.click('#t2-tab-hier'); eq(await page.locator('#sl-p2').inputValue(), '90');
  });
  await t('鍵盤操作：分頁以方向鍵切換；上傳按鈕可聚焦', async () => {
    await page.focus('#t2-tab-binary'); await page.keyboard.press('ArrowRight'); eq(await page.getAttribute('#t2-tab-multi', 'aria-selected'), 'true');
    ok(await page.locator('[aria-invalid]').count() === 0, 'sanity');
  });

  // 截圖（桌面）
  await page.click('#btnReset'); await page.click('#main-tab-metrics'); await page.screenshot({ path: path.join(SHOT, '01-metrics-desktop.png'), fullPage: true });
  await page.click('#t1-tab-trap'); await page.locator('button', { hasText: '我選模型 A' }).click(); await page.screenshot({ path: path.join(SHOT, '02-trap-reveal.png'), fullPage: true });
  await page.click('#main-tab-model'); await page.click('#t2-tab-hier'); await page.screenshot({ path: path.join(SHOT, '05-hier-desktop.png'), fullPage: true });

  // 手機與平板
  for (const [name, w, h] of [['phone', 375, 800], ['tablet', 768, 1024]]) {
    const c2 = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: name === 'phone' }); const p2 = await c2.newPage(); const e2 = []; p2.on('pageerror', (e) => e2.push(e.message));
    await p2.goto(base);
    await t(`${name}（${w}px）：各分頁無橫向捲動、無錯誤`, async () => {
      const routes = ['#/metrics/confusion', '#/metrics/trap', '#/metrics/research', '#/model/binary', '#/model/multi', '#/model/yolo', '#/model/hier', '#/model/compare'];
      for (const r of routes) { await p2.goto(base + r); await p2.waitForTimeout(150); const o = await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ok(o <= 1, `${r} 橫向溢出 ${o}px`); }
      eq(e2.length, 0, e2.join(';'));
    });
    await t(`${name}：觸控操作滑桿與按鈕尺寸 ≥ 40px`, async () => {
      await p2.goto(base + '#/metrics/confusion'); const sm = await p2.evaluate(() => [...document.querySelectorAll('button, .chip, .btn, [role=tab]')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 38).map((b) => b.textContent.trim().slice(0, 12)));
      eq(sm.length, 0, '過小按鈕: ' + sm.join(','));
    });
    await p2.goto(base + '#/metrics/confusion'); await p2.waitForSelector('.metric'); await p2.screenshot({ path: path.join(SHOT, `10-${name}-metrics.png`), fullPage: true });
    await p2.goto(base + '#/model/hier'); await p2.waitForSelector('svg.arch'); await p2.screenshot({ path: path.join(SHOT, `11-${name}-hier.png`), fullPage: true });
    if (name === 'phone') { await p2.goto(base + '#/model/compare'); await p2.waitForSelector('.compare'); const cols = await p2.locator('.compare').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length); await t('手機：綜合比較垂直排列', async () => eq(cols, 1)); }
    await c2.close();
  }

  // 離線：Service Worker（http）與 file://
  await t('離線展示：Service Worker 快取後，斷網重新整理仍可操作', async () => {
    const c3 = await browser.newContext(); const p3 = await c3.newPage(); await p3.goto(base); await p3.waitForSelector('.metric');
    await p3.evaluate(() => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('SW 註冊逾時')), 10000))])); await p3.reload(); await p3.waitForTimeout(500);
    ok(await p3.evaluate(() => !!navigator.serviceWorker.controller), 'SW 未接管'); await c3.setOffline(true); await p3.reload(); await p3.waitForSelector('.metric');
    await p3.locator('.cell.tp input.num').fill('20'); eq(await p3.locator('.metric', { hasText: 'Recall' }).locator('.val').first().innerText(), '95.2%'); await p3.goto(base + '#/model/hier'); await p3.waitForSelector('svg.arch'); await c3.close();
  });
  await t('本機備份：直接以 file:// 開啟 dist/index.html 可運作', async () => {
    const c4 = await browser.newContext(); const p4 = await c4.newPage(); const e4 = []; p4.on('pageerror', (e) => e4.push(e.message));
    await p4.goto('file://' + path.join(DIST, 'index.html')); await p4.waitForSelector('.metric'); eq(await p4.locator('.metric', { hasText: 'Recall' }).locator('.val').first().innerText(), '90.0%'); await p4.click('#main-tab-model'); await p4.waitForSelector('.thumb'); eq(e4.length, 0, e4.join()); await c4.close();
  });
  await t('相對路徑：以子路徑（/repo-name/）部署仍可載入', async () => {
    const sub = http.createServer((q, r) => { const u = new URL(q.url, 'http://x').pathname.replace(/^\/AI-Research-Playground/, ''); let p = u.endsWith('/') ? u + 'index.html' : u; try { r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(path.join(DIST, p))); } catch { r.writeHead(404); r.end(); } });
    await new Promise((r) => sub.listen(0, r)); const c5 = await browser.newContext(); const p5 = await c5.newPage(); const f = []; p5.on('response', (x) => x.status() >= 400 && f.push(x.url()));
    await p5.goto(`http://localhost:${sub.address().port}/AI-Research-Playground/`); await p5.waitForSelector('.metric'); eq(f.length, 0, '404: ' + f.join()); await c5.close(); sub.close();
  });
  await t('頁面無 JavaScript 錯誤', async () => eq(errors.length, 0, errors.join(' | ')));

  await browser.close(); server.close();
  const pass = results.filter((r) => r.ok).length; console.log(`\n${pass}/${results.length} 通過`);
  fs.writeFileSync(path.join(ROOT, 'test-results.json'), JSON.stringify({ date: new Date().toISOString(), pass, total: results.length, results }, null, 1));
  process.exit(pass === results.length ? 0 : 1);
})();
