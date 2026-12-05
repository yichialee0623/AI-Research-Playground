// 端對端測試：node tests/e2e.cjs  （需要 Playwright + Chromium；先 npm run build）
const { chromium } = require('playwright');

// V3.2：④ 的「原有概念模擬」預設折疊；舊測試要操作它，所以每個 context 都在其出現時自動展開（只影響測試）
const __openSim = () => new MutationObserver(() => { const d = document.getElementById('hier-sim'); if (d && !d.dataset.t) { d.dataset.t = '1'; d.open = true; } }).observe(document, { childList: true, subtree: true });
const __wrap = (b) => { const o = b.newContext.bind(b); b.newContext = async (...a) => { const c = await o(...a); await c.addInitScript(__openSim); return c; }; return b; };
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist'), SHOT = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(SHOT, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; try { const b = fs.readFileSync(path.join(DIST, p)); r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });

const FXD = path.join(ROOT, 'tests/fixtures');
// V3.0.3：以程序化合成影像模擬「已授權的公開範例照片」清單（assets/samples 實際仍為空；不使用任何真實照片）
const SAMPLE_ITEMS = [['himmel-1', 'himmel', 'himmel'], ['himmel-2', 'himmel', 'mochi'], ['mochi-1', 'mochi', 'mochi'], ['both-1', 'both', 'both'], ['unknown-1', 'unknown-budgie', 'unknown_budgie'], ['bird-1', 'other-bird', 'other_bird'], ['cage-1', 'empty-cage', 'empty_cage'], ['object-1', 'non-bird', 'non_bird']];
const SAMPLE_MAN = { version: 1, authorized: true, samples: SAMPLE_ITEMS.map(([id, category, fx]) => ({ id, category, file: id + '.jpg', thumb: id + '-thumb.jpg', alt: '合成範例 ' + id, authorization: '測試用合成影像', _fx: fx, ...(id === 'unknown-1' ? { credit: { title: 'Synthetic test image.jpg', author: '測試作者', source: 'https://commons.wikimedia.org/wiki/File:Synthetic_test_image.jpg', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', changes: '縮小至長邊 1024 px、移除中繼資料', originalSha1: 'a'.repeat(40) } } : {}) })) };
async function routeSamples(pg, log) {
  await pg.route('**/assets/samples/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(SAMPLE_MAN) }));
  await pg.route('**/assets/samples/*.jpg', (r) => { const f = r.request().url().split('/').pop(), id = f.replace(/(-thumb)?\.jpg$/, ''), it = SAMPLE_MAN.samples.find((x) => x.id === id); if (log) log.push(f); r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(path.join(FXD, 'synth_cat_' + it._fx + (/-thumb/.test(f) ? '_thumb' : '') + '.jpg')) }); });
}
const results = []; let page;
async function t(name, fn) { try { await fn(); results.push({ name, ok: true }); console.log('✔', name); } catch (e) { results.push({ name, ok: false, err: String(e.message).split('\n')[0] }); console.log('✖', name, '→', String(e.message).split('\n')[0]); } }
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || ''} 期望 ${JSON.stringify(b)}，實際 ${JSON.stringify(a)}`); };
const ok = (c, m) => { if (!c) throw new Error(m); };
const val = (key) => page.locator('.metric', { hasText: key }).locator('.val').first().innerText();
const setCell = async (k, v) => { await page.locator(`.cell.${k} input.num`).first().fill(String(v)); };
const overflow = async () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://localhost:${server.address().port}/index.html`;
  const browser = __wrap(await chromium.launch());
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
  await t('研究成果：真實數據與模擬區分；已確認，不再有待確認標示', async () => {
    await page.click('#t1r-tab-research'); const txt = await page.locator('.real-zone').first().innerText();
    for (const s of ['168', '82.7', '0.948', '91.6', '真實研究數據']) ok(txt.includes(s), s);
    ok(!txt.includes('待研究者確認') && !txt.includes('待確認'), '不應有待確認');
  });
  await page.screenshot({ path: path.join(SHOT, '04-research.png'), fullPage: true });

  await t('分頁切換 Tab1 ↔ Tab2，網址 hash 更新並可重新整理還原', async () => {
    await page.click('#main-tab-model'); await page.waitForSelector('#live-binary'); ok(page.url().includes('#/model/binary'), page.url());
    await page.click('#t2-tab-hier'); await page.reload(); await page.waitForSelector('#live-hier'); ok(page.url().includes('#/model/hier'), '重新整理後仍在階層式分類');
    await page.click('#main-tab-metrics'); await page.waitForSelector('.metric');
  });
  await t('階層式：預設顯示本研究正式模型；p1/p2/p3 = 95/90/20 → 5.0 / 9.5 / 68.4 / 17.1，最高為 OPMD', async () => {
    await page.click('#main-tab-model'); await page.click('#t2-tab-hier'); await page.click('#hier-mode-oral'); const html = await page.locator('svg.arch').innerHTML();
    const g = (id) => page.locator('svg.arch #' + id).textContent();
    eq(await g('ov0'), '5.0%'); eq(await g('ov1'), '9.5%'); eq(await g('ov2'), '68.4%'); eq(await g('ov3'), '17.1%'); ok((await g('final')).includes('OPMD（68.4%）') && (await g('final')).includes('中高風險'), '最終預測 ' + await g('final'));
    for (const k of ['ConvNeXt-Tiny', 'ImageNet', '768', 'Head 1（S1）', 'Head 2（S2）', 'Head 3（S3）', '正常 vs 異常', '良性 vs 高風險', 'OPMD vs 口腔癌', '訓練：全部影像', '訓練：僅異常影像', '訓練：僅高風險影像', '條件機率（異常中）', '條件機率（高風險中）', 'Path Probability Integration', '低風險', '中低風險', '中高風險', '高風險']) ok(html.includes(k), 'SVG 缺少 ' + k);
    ok((await page.locator('.calc-lines').innerText()).includes('四類合計 = 100.0%'), '合計');
    const head = await page.locator('h3').first().innerText(); ok((await page.locator('.stack').first().innerText()).includes('本研究正式模型：階層式 ConvNeXt-Tiny') && (await page.locator('.stack').first().innerText()).includes('Our Approach — Hierarchical ConvNeXt-Tiny'), '標題');
    ok(await page.locator('.badge.real', { hasText: '正式研究架構' }).count() >= 1 && await page.locator('.badge.sim').count() >= 1, '藍色正式／紫色模擬標籤');
  });
  await t('階層式：Head 任務表、條件式說明、互動區標題與模擬聲明', async () => {
    const tb = (await page.locator('#head-table').innerText()).replace(/\s+/g, ' ');
    for (const k of ['S1 正常 vs 異常 p1 = 異常機率 全部影像', 'S2 良性 vs 高風險 p2 = 高風險機率（條件：異常） 僅異常影像', 'S3 OPMD vs 口腔癌 p3 = 口腔癌機率（條件：高風險） 僅高風險影像']) ok(tb.includes(k), '任務表缺少 ' + k + ' / ' + tb);
    const body = await page.locator('.panel').innerText();
    for (const k of ['條件式機率', '路徑機率互動模擬', '調整三個分類 Head 的示範輸出機率，觀察四類最終機率如何變化。', 'p1：影像為異常的示範機率', 'p2：在異常條件下，為高風險的示範機率', 'p3：在高風險條件下，為口腔癌的示範機率', '以下為使用者設定的教學模擬結果，非正式研究模型的實際推論。', '不是三個 CNN 依序執行', '三個 Head 平行接收', '訓練資料範圍不同']) ok(body.includes(k), '缺少：' + k);
  });
  await t('階層式：拖曳滑桿，架構圖與總和同步（含邊界 0%／100%）', async () => {
    const g = (id) => page.locator('svg.arch #' + id).textContent();
    await page.locator('#sl-p3').fill('100'); eq(await g('ov2'), '0.0%'); eq(await g('ov3'), '85.5%'); ok((await g('final')).includes('口腔癌'), 'top=口腔癌');
    await page.locator('#sl-p1').fill('0'); eq(await g('ov0'), '100.0%'); ok((await g('final')).includes('正常'), 'top=正常');
    for (const [a, b, c] of [[0, 0, 0], [100, 100, 100], [37, 61, 83]]) { await page.locator('#sl-p1').fill(String(a)); await page.locator('#sl-p2').fill(String(b)); await page.locator('#sl-p3').fill(String(c)); const s = [0, 1, 2, 3].reduce(async (acc, i) => (await acc) + parseFloat(await g('ov' + i)), Promise.resolve(0)); ok(Math.abs((await s) - 100) < 0.25, `合計 ${await s}`); }
    const w = await page.locator('svg.arch #ol2').getAttribute('stroke-width'); ok(Number(w) > 0, 'stroke-width');
  });
  await t('階層式：可切換為鸚鵡教學類比並切回；不再有「暫定／待確認」標籤', async () => {
    await page.click('#hier-mode-sim'); const s1 = await page.locator('svg.arch').innerHTML();
    for (const k of ['Himmel', 'Mochi', 'Non-Bird', 'Other Bird', 'Other Parrot', 'Other Budgerigar', '訓練：僅鳥類影像']) ok(s1.includes(k), '教學模擬缺少 ' + k); ok((await page.locator('.panel').innerText()).includes('五階段、六類別'), '教學模擬標題');
    ok((await page.locator('.panel').innerText()).includes('不是真實模型'), '教學模擬聲明'); eq(await page.locator('.badge.pending').count(), 0);
    await page.screenshot({ path: path.join(SHOT, '08-hier-parrot.png'), fullPage: true });
    await page.click('#hier-mode-oral'); ok((await page.locator('svg.arch').innerHTML()).includes('ConvNeXt-Tiny'), '切回正式模型');
    eq(await page.locator('.badge.pending').count(), 0); await page.screenshot({ path: path.join(SHOT, '08-hier-oral.png'), fullPage: true });
  });
  await t('階層式：載入影像教學數值與回到預設', async () => {
    await page.click('#t2-tab-hier'); await page.click('#hier-mode-oral'); eq(await page.locator('button', { hasText: '載入目前影像的教學數值' }).count(), 0, '正式模型模式不提供載入鸚鵡數值'); await page.click('#hier-mode-sim'); await page.locator('button', { hasText: '載入目前影像的教學數值' }).click();
    eq(await page.locator('#sl-p1').inputValue(), '99'); await page.locator('button', { hasText: '回到預設' }).click(); eq(await page.locator('#sl-p1').inputValue(), '95'); await page.click('#hier-mode-oral');
  });
  await t('模型一（教學模擬）：封閉集合警示；模型二：單標籤與封閉集合限制在推論前就已揭露', async () => {
    await page.click('#t2-tab-binary'); await page.click('#bin-mode-sim'); await page.locator('.thumb', { hasText: '貓咪' }).click(); await page.waitForSelector('.final');
    let txt = await page.locator('.stack').first().innerText(); ok(txt.includes('仍然必須在 Himmel 與 Mochi'), '封閉集合說明'); ok(txt.includes('高預測信心不等於'), '信心說明');
    await page.click('#t2-tab-multi'); await page.waitForSelector('#live-multi'); await page.waitForSelector('#m3-limits');
    eq(await page.locator('.prog, .final').count(), 0, '模型二：沒有影像時不得顯示任何機率或預測');
    ok((await page.locator('#live-howto-extra').innerText()).includes('單標籤') && (await page.locator('#live-howto-extra').innerText()).includes('兩隻鳥同時入鏡'), '兩隻鳥同框的提醒（上傳說明處）');
    const lim = await page.locator('#m3-limits').innerText(); for (const k of ['單標籤分類', '封閉集合', 'Others 是用', 'Softmax 分數', '不是正確機率', '不代表絕對確定']) ok(lim.includes(k), '模型二限制缺少：' + k);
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
    await page.click('#t2-tab-binary'); await page.click('#bin-mode-live'); await page.waitForSelector('#live-binary'); eq(await page.locator('.prog').count(), 0, '二元分類上傳後在使用者同意前不應有機率'); ok((await page.locator('.panel').innerText()).includes('不會上傳到任何伺服器'), '隱私說明'); ok(!(await page.locator('.panel').innerText()).includes('教學模擬結果'), '不得標示為教學模擬結果');
    await page.click('#t2-tab-multi'); await page.waitForSelector('#live-multi'); eq(await page.locator('.prog').count(), 0, '模型二：上傳後在使用者同意前不應有機率'); ok(await page.locator('#live-input img[alt^="使用者上傳"]').count() === 1, '模型二沿用已上傳的影像預覽'); ok(await page.locator('#live-run').isEnabled(), '模型二可執行'); eq(await page.getAttribute('#modePill', 'data-mode'), 'live');
    for (const sub of ['yolo']) { await page.click('#t2-tab-' + sub); await page.waitForSelector('.callout.warn'); const txt = await page.locator('.stack').first().innerText(); ok(txt.includes('無法執行真實辨識'), sub); eq(await page.locator('.prog').count(), 0, sub + ' 不應有機率長條'); }
    ok(await page.locator('.imgbox img').count() >= 1, '預覽');
    await page.locator('.thumb', { hasText: 'Himmel' }).first().click();
  });
  await t('V3.0.1 二元分類預設為真實模型推論：未選影像前顯示模型資訊、說明與按鈕，沒有任何預測機率，也不下載模型', async () => {
    const reqs = []; const onReq = (r) => reqs.push(r.url()); page.on('request', onReq);
    await page.goto(base + '#/model/binary'); await page.reload(); await page.waitForSelector('#live-binary'); await page.waitForSelector('#live-extra'); await page.waitForTimeout(400); page.off('request', onReq);
    eq(await page.getAttribute('#bin-mode-live', 'aria-pressed'), 'true', '預設為真實模型推論'); eq(await page.getAttribute('#bin-mode-sim', 'aria-pressed'), 'false');
    ok((await page.locator('#bin-mode').innerText()).includes('Live Inference') && (await page.locator('#bin-mode').innerText()).includes('Simulation'), '兩個選項');
    eq(await page.getAttribute('#modePill', 'data-mode'), 'live'); const pill = await page.locator('#modePill').innerText(); ok(pill.includes('Live Inference｜真實模型推論'), pill);
    eq(await page.locator('.prog, .bars, #live-final, .final').count(), 0, '沒有影像時不得顯示任何機率');
    const txt = await page.locator('#live-binary').innerText();
    for (const k of ['ResNet18', 'Himmel', 'Mochi', '20/20 張辨識正確', '不是原始獨立測試集的正式準確率', '封閉集合', '尚未選擇影像', '上傳鸚鵡照片', '不會上傳或儲存', '載入模型', '執行真實推論', '公開範例照片']) ok(txt.includes(k), '缺少：' + k);
    ok(await page.locator('#live-file').count() === 1 && await page.locator('#live-load').isEnabled(), '上傳與載入按鈕'); ok(await page.locator('#live-run').isDisabled(), '沒有影像時不能執行');
    ok(!(await page.locator('[aria-label="共用影像選擇區"]').isVisible()), '真實推論模式不顯示 SVG 示範影像選擇區');
    ok(!reqs.some((u) => /\.onnx|vendor\/ort|\.wasm/.test(u)), '進入頁面不得下載模型或推論引擎：' + reqs.filter((u) => /onnx|ort|wasm/.test(u)));
    ok(!(await page.locator('.panel').innerText()).includes('教學模擬結果'));
    await page.screenshot({ path: path.join(SHOT, '17-binary-live-default.png'), fullPage: true });
  });
  await t('V3.0.1 兩種模式可切換：教學模擬保留（預設機率明確標示非推論）；切回真實推論後仍沒有機率', async () => {
    await page.click('#bin-mode-sim'); await page.waitForSelector('.final');
    eq(await page.getAttribute('#modePill', 'data-mode'), 'sim'); ok((await page.locator('#modePill').innerText()).includes('Simulation Mode｜教學模擬'));
    ok((await page.locator('#bin-sim-banner').innerText()).includes('預先設定的示範資料，不是模型對這張影像的推論結果'), '模擬說明'); ok(await page.locator('[aria-label="共用影像選擇區"]').isVisible(), '模擬模式顯示示範影像'); ok(await page.locator('.prog').count() === 2, '兩個預設機率');
    ok(!(await page.locator('.panel').innerText()).includes('真實推論（ResNet18'), '模擬不得被描述為真實推論');
    await page.screenshot({ path: path.join(SHOT, '18-binary-sim.png'), fullPage: true });
    await page.click('#bin-mode-live'); await page.waitForSelector('#live-binary'); eq(await page.locator('.prog, .final').count(), 0, '切回真實推論：沒有機率'); eq(await page.getAttribute('#modePill', 'data-mode'), 'live');
    await page.click('#bin-mode-sim'); await page.waitForSelector('.final');
    await page.click('#t2-tab-multi'); eq(await page.getAttribute('#modePill', 'data-mode'), 'live', '模型二是真實推論'); await page.click('#t2-tab-yolo'); eq(await page.getAttribute('#modePill', 'data-mode'), 'sim'); await page.click('#t2-tab-binary'); await page.click('#bin-mode-live');
  });
  await t('V3.0.1 標題列狀態標籤隨內容切換：正式研究成果／教學模擬／真實模型推論', async () => {
    const mode = async () => [await page.getAttribute('#modePill', 'data-mode'), await page.locator('#modePill').innerText()];
    await page.goto(base + '#/metrics/research'); await page.reload(); await page.waitForSelector('.real-zone'); let [m, t] = await mode(); eq(m, 'research'); ok(t.includes('Research Results｜正式研究成果'), t);
    await page.goto(base + '#/metrics/confusion'); await page.reload(); await page.waitForSelector('.metric'); [m, t] = await mode(); eq(m, 'sim'); ok(t.includes('Simulation Mode｜教學模擬'), t);
    await page.click('#t1r-tab-research'); await page.waitForSelector('.real-zone'); eq((await mode())[0], 'research', '分區切換即時更新'); await page.click('#t1r-tab-binary'); await page.waitForSelector('.metric'); eq((await mode())[0], 'sim');
    await page.click('#main-tab-model'); await page.waitForSelector('#live-binary'); eq((await mode())[0], 'live', 'Part 2 預設'); await page.click('#main-tab-metrics'); await page.waitForSelector('.metric'); eq((await mode())[0], 'sim', '離開 Part 2 後更新');
    for (const sub of ['multi', 'yolo', 'hier', 'compare']) { await page.goto(base + '#/model/' + sub); await page.reload(); await page.waitForSelector('.panel'); eq((await mode())[0], sub === 'multi' || sub === 'hier' ? 'live' : 'sim', sub); }
    const r = await page.evaluate(() => { const p = document.getElementById('modePill'); return { sim: PG.ui.setMode('x'), m: p.dataset.mode }; }); eq(r.m, 'sim', '未知模式不改變');
    await page.setViewportSize({ width: 360, height: 800 }); await page.goto(base + '#/model/binary'); await page.reload(); await page.waitForSelector('#live-binary'); const mt = await page.locator('#modePill').innerText(); ok(mt.includes('真實模型推論') && !mt.includes('Live Inference'), '手機版只顯示中文：' + mt);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '手機版無水平捲動'); await page.setViewportSize({ width: 1280, height: 900 });
  });
  await t('V3.0.1 教學模擬模式下上傳的影像：不產生機率，並引導改用真實推論', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await page.goto(base + '#/model/binary'); await page.reload(); await page.waitForSelector('#live-binary'); await page.click('#bin-mode-sim'); await page.waitForSelector('.final');
    await page.locator('.upload-btn input').setInputFiles({ name: 'u.png', mimeType: 'image/png', buffer: png }); await page.waitForSelector('#bin-sim-upload'); eq(await page.locator('.prog, .final').count(), 0, '不得產生假機率');
    ok((await page.locator('#bin-sim-upload').innerText()).includes('教學模擬不會辨識上傳的影像'), '說明'); await page.click('#bin-to-live'); await page.waitForSelector('#live-binary img[alt^="使用者上傳"]'); ok(await page.locator('#live-run').isEnabled(), '已選影像後可執行'); eq(await page.locator('.prog, .final').count(), 0);
    await page.goto(base + '#/model/binary'); await page.reload(); await page.waitForSelector('#live-binary'); await page.locator('#live-file').setInputFiles({ name: 'u2.png', mimeType: 'image/png', buffer: png }); await page.waitForSelector('#live-binary img[alt^="使用者上傳"]');
    ok(await page.locator('#live-run').isEnabled() && (await page.locator('#live-binary').innerText()).includes('更換照片'), '真實推論面板內上傳');
  });
  await t('V3.0.1 公開範例照片：未授權或格式不符的清單一律不顯示', async () => {
    const cx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }), page = await cx.newPage(); // 無 Service Worker，page.route 才能攔截
    const man = (o) => (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    for (const [name, m] of [['未授權', { version: 1, authorized: false, samples: [{ id: 'a', label: 'A', file: 'a.png', authorization: 'x' }] }], ['缺授權說明', { version: 1, authorized: true, samples: [{ id: 'a', label: 'A', file: 'a.png' }] }], ['路徑穿越', { version: 1, authorized: true, samples: [{ id: 'a', file: '../x.png', authorization: 'x' }] }]]) {
      await page.route('**/assets/samples/manifest.json', man(m)); await page.goto(base + '#/model/binary'); await page.reload(); await page.waitForSelector('#live-binary'); await page.waitForTimeout(300);
      eq(await page.locator('[data-sample]').count(), 0, name); ok(await page.locator('#live-samples-none').count() === 1, name + '：預留說明'); await page.unroute('**/assets/samples/manifest.json');
    }
    await page.goto(base + '#/model/binary'); await page.reload(); await page.waitForSelector('#live-binary'); await page.waitForSelector('[data-sample]'); eq(await page.locator('[data-sample]').count(), 21, '實際清單'); eq(await page.locator('#live-samples-none').count(), 0); await cx.close();
  });
  await t('V3.0.2 回歸：所有頁面與狀態不得出現 null／undefined／NaN／[object]（文字節點與屬性；原生 append(null) 會顯示「null」）', async () => {
    const junk = () => page.evaluate(() => {
      const bad = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) if (/\b(null|undefined)\b|NaN|\[object|Infinity/.test(n.nodeValue) && !(n.parentElement && n.parentElement.closest('script,style,noscript'))) bad.push('文字：' + n.nodeValue.trim().slice(0, 60));
      document.querySelectorAll('*').forEach((e) => { for (const a of e.attributes) if (/^(null|undefined|NaN)$/.test(a.value) || /\[object/.test(a.value)) bad.push('屬性：' + e.tagName + '.' + a.name + '=' + a.value); });
      return bad;
    });
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    for (const r of ['metrics/confusion', 'metrics/trap', 'metrics/roc', 'metrics/multi', 'metrics/merge', 'metrics/research', 'metrics/quiz-binary', 'model/binary', 'model/multi', 'model/yolo', 'model/hier', 'model/compare']) {
      await page.goto(base + '#/' + r); await page.reload(); await page.waitForTimeout(250); const b = await junk(); ok(b.length === 0, r + '：' + JSON.stringify(b));
    }
    await page.goto(base + '#/model/binary'); await page.reload(); await page.waitForSelector('#live-binary');
    await page.locator('#live-file').setInputFiles({ name: 'u.png', mimeType: 'image/png', buffer: png }); await page.waitForSelector('#live-binary img[alt^="使用者上傳"]'); let b = await junk(); ok(b.length === 0, '已選影像：' + JSON.stringify(b));
    await page.click('#bin-mode-sim'); await page.waitForSelector('.final'); b = await junk(); ok(b.length === 0, '教學模擬（曾上傳）：' + JSON.stringify(b));
    await page.locator('.upload-btn input:visible').setInputFiles({ name: 'u2.png', mimeType: 'image/png', buffer: png }); await page.waitForSelector('#bin-sim-upload'); b = await junk(); ok(b.length === 0, '教學模擬＋共用區上傳：' + JSON.stringify(b));
    for (const sub of ['multi', 'yolo', 'hier']) { await page.click('#t2-tab-' + sub); await page.waitForTimeout(100); b = await junk(); ok(b.length === 0, sub + '＋上傳：' + JSON.stringify(b)); }
    await page.click('#hier-mode-sim'); b = await junk(); ok(b.length === 0, '階層式鸚鵡類比：' + JSON.stringify(b));
    // 檢查器本身有效：注入原生 append(null) 必須被抓到
    await page.evaluate(() => { document.querySelector('main').append(null, undefined); }); b = await junk(); ok(b.length >= 2, '檢查器必須能抓到原生 append(null)：' + JSON.stringify(b));
  });
  await t('V3.0.3 公開範例照片：依七種類別分組的縮圖、點選後只顯示該照片；模型未載入時提供「載入模型」與「執行」按鈕且不自動下載', async () => {
    const ctx0 = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }), page = await ctx0.newPage(); // 新的 context（無 Service Worker），page.route 才能攔截到範例請求
    const reqs = [], files = []; const onReq = (r) => reqs.push(r.url()); page.on('request', onReq); await routeSamples(page, files);
    await page.goto(base + '#/model/binary'); await page.reload(); await page.waitForSelector('.sthumb'); await page.waitForTimeout(300);
    ok(await page.locator('.sgroups').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length) >= 3, '桌面版類別分欄排列（不是七列各佔一整行）'); eq(await page.locator('.sthumb').count(), 8); eq((await page.locator('.sgroup').evaluateAll((g) => g.map((x) => x.dataset.cat))).join(), 'himmel,mochi,both,unknown-budgie,other-bird,empty-cage,non-bird');
    const heads = await page.locator('.sgroup h5').allInnerTexts(); for (const k of ['Himmel', 'Mochi', 'Himmel 與 Mochi 同框', '陌生虎皮鸚鵡', '其他鳥類', '空鳥籠', '非鳥類物品']) ok(heads.some((h) => h.includes(k)), '缺少類別 ' + k);
    eq(await page.locator('.sgroup .badge', { hasText: '不是 Himmel／Mochi' }).count(), 4, '四個非目標類別有標示');
    ok(files.every((f) => /-thumb\.jpg$|manifest/.test(f)), '選擇前只載入縮圖：' + files); ok(!(await page.locator('#live-samples-none').count()), '已有範例時不顯示預留說明');
    ok(!reqs.some((u) => /\.onnx|vendor\/ort|\.wasm/.test(u)), '進入頁面不下載模型');
    await page.locator('[data-sample="cage-1"]').click(); await page.waitForSelector('#live-input img[alt^="公開範例照片"]');
    eq(await page.getAttribute('[data-sample="cage-1"]', 'aria-pressed'), 'true'); eq(await page.locator('.sthumb[aria-pressed="true"]').count(), 1);
    ok(files.includes('cage-1.jpg'), '點選後才載入完整照片'); ok((await page.locator('#live-input .imgbox').innerText()).includes('公開範例照片'), '標示為公開範例');
    eq(await page.locator('#live-credit').count(), 0, '研究者提供的照片沒有第三方授權列');
    ok(await page.locator('#live-credits').count() === 1 && (await page.locator('#live-credits').innerText()).includes('1 張'), '圖片來源與授權資訊（第三方 1 張）'); eq(await page.locator('#live-credits li').count(), 1);
    await page.locator('[data-sample="unknown-1"]').click(); await page.waitForSelector('#live-credit');
    const cr = await page.locator('#live-credit').innerText(); for (const k of ['Synthetic test image.jpg', '測試作者', 'CC BY-SA 4.0', '來源頁', '修改']) ok(cr.includes(k), '授權列缺少 ' + k);
    ok(await page.locator('#live-credit a').evaluateAll((as) => as.length === 2 && as.every((a) => a.target === '_blank' && /noopener/.test(a.rel) && /^https:/.test(a.href))), '授權連結：https、新分頁、noopener'); await page.locator('[data-sample="cage-1"]').click(); await page.waitForSelector('[data-sample="cage-1"][aria-pressed="true"]'); eq(await page.locator('#live-credit').count(), 0, '換成沒有 credit 的照片後不顯示');
    ok(await page.locator('#live-load').isEnabled() && await page.locator('#live-run').isEnabled(), '載入與執行按鈕可按'); eq(await page.locator('#live-final, .prog').count(), 0, '模型未載入：不自動推論、沒有機率');
    ok(!reqs.some((u) => /\.onnx|vendor\/ort|\.wasm/.test(u)), '點選照片不會自動下載模型：' + reqs.filter((u) => /onnx|ort|wasm/.test(u))); page.off('request', onReq);
    await page.keyboard.press('Tab'); await page.locator('[data-sample="mochi-1"]').focus(); await page.keyboard.press('Enter'); await page.waitForSelector('[data-sample="mochi-1"][aria-pressed="true"]'); eq(await page.locator('.sthumb[aria-pressed="true"]').count(), 1, '鍵盤可選取、切換');
    await page.locator('#live-file').setInputFiles(path.join(FXD, 'synth_square.png')); await page.waitForSelector('#live-input img[alt^="使用者上傳"]'); eq(await page.locator('.sthumb[aria-pressed="true"]').count(), 0, '自行上傳後不再選取範例'); ok(await page.locator('#live-file').count() === 1, '保留自行上傳');
    await page.screenshot({ path: path.join(SHOT, '30-samples-desktop.png'), fullPage: true }); await ctx0.close();
  });
  await t('V3.0.4 實際公開範例清單：21 張研究者提供的照片依類別分組（5／5／2／2／1／6），只載入縮圖，沒有任何第三方授權列', async () => {
    const ctx0 = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }), pg = await ctx0.newPage(), reqs = []; pg.on('request', (r) => reqs.push(r.url()));
    await pg.goto(base + '#/model/binary'); await pg.waitForSelector('.sthumb'); await pg.waitForTimeout(500); eq(await pg.locator('.sthumb').count(), 21);
    eq((await pg.locator('.sgroup').evaluateAll((g) => g.map((x) => x.dataset.cat + ':' + x.querySelectorAll('.sthumb').length))).join(), 'himmel:5,mochi:5,both:2,other-bird:2,empty-cage:1,non-bird:6');
    const imgs = reqs.filter((u) => /assets\/samples\/.*\.jpg/.test(u)); ok(imgs.length === 21 && imgs.every((u) => /-thumb\.jpg$/.test(u)), '只載入 21 張縮圖：' + imgs.length);
    ok(!reqs.some((u) => /\.onnx|vendor\/ort|\.wasm/.test(u)), '不下載模型'); eq(await pg.locator('#live-credits').count(), 0, '目前沒有第三方照片'); eq(await pg.locator('#live-samples-none').count(), 0);
    ok(await pg.locator('.sthumb img').evaluateAll((a) => a.every((i) => i.complete && i.naturalWidth > 0)), '縮圖都能顯示'); await pg.screenshot({ path: path.join(SHOT, '34-samples-real.png'), fullPage: true }); await ctx0.close();
  });
  await t('V3.0.3 手機版：範例縮圖緊湊排列（每列 ≥ 4 張）、點得到、無橫向捲動', async () => {
    for (const w of [320, 360, 390]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block' }), p = await ctx.newPage(); await routeSamples(p);
      await p.goto(base + '#/model/binary'); await p.waitForSelector('.sthumb'); await p.waitForTimeout(250);
      const g = await p.evaluate(() => { const r = [...document.querySelectorAll('.sthumb')].map((b) => b.getBoundingClientRect()); const tops = [...new Set(r.map((x) => Math.round(x.top)))]; return { minW: Math.min(...r.map((x) => x.width)), minH: Math.min(...r.map((x) => x.height)), cols: document.querySelector('.sgrid') ? getComputedStyle(document.querySelector('.sgrid')).gridTemplateColumns.split(' ').length : 0, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, rows: tops.length }; });
      ok(g.cols >= 4, w + 'px 每列 ' + g.cols + ' 張'); ok(g.minW >= 44 && g.minH >= 44, w + 'px 縮圖太小 ' + g.minW + '×' + g.minH); ok(g.over <= 1, w + 'px 橫向溢出 ' + g.over);
      await p.locator('[data-sample="both-1"]').tap(); await p.waitForSelector('#live-input img[alt^="公開範例照片"]'); ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1), w + 'px 選取後溢出');
      const vis = await p.locator('#live-input').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }); ok(vis, w + 'px 選取後應看得到所選照片');
      if (w === 390) await p.screenshot({ path: path.join(SHOT, '31-samples-phone.png'), fullPage: true });
      await ctx.close();
    }
  });
  await t('V3.0.5 模型②（三分類）頁面：真實推論介面、效能與資料集資訊（以研究者提供的數字逐項核對）、已知失敗案例、限制；沒有任何模擬機率；進入頁面不下載模型', async () => {
    const reqs = []; const onReq = (r) => reqs.push(r.url()); page.on('request', onReq);
    await page.goto(base + '#/model/multi'); await page.reload(); await page.waitForSelector('#live-multi'); await page.waitForSelector('#m3-perf'); await page.waitForTimeout(400); page.off('request', onReq);
    eq(await page.getAttribute('#modePill', 'data-mode'), 'live'); ok((await page.locator('#modePill').innerText()).includes('Live Inference｜真實模型推論'));
    const head = await page.locator('.panel').innerText(); for (const k of ['模型二：多類別分類', '真實模型推論', 'Himmel、Mochi、Others', '等比例縮放', '套用照片的 EXIF 方向', '不裁切', '上傳鸚鵡照片', '載入模型', '執行真實推論', '尚未選擇影像']) ok(head.includes(k), '缺少：' + k);
    eq(await page.locator('.prog, .final, #live-final').count(), 0, '沒有影像時不得顯示任何分數'); ok(await page.locator('#live-run').isDisabled(), '沒有影像時不能執行'); ok(!(await page.locator('[aria-label="共用影像選擇區"]').isVisible()), '不顯示 SVG 示範影像選擇區');
    ok(!reqs.some((u) => /\.onnx|vendor\/ort|\.wasm/.test(u)), '進入頁面不得下載模型或推論引擎：' + reqs.filter((u) => /onnx|ort|wasm/.test(u))); ok(reqs.some((u) => /parrot3_spec\.json/.test(u)), '只讀取三分類規格檔（不是模型）');
    // 效能（研究者提供的數字）
    const perf = await page.locator('#m3-metrics').innerText(); for (const [k, v] of [['Accuracy', '94.00%'], ['Macro Precision', '93.44%'], ['Macro Recall', '95.14%'], ['Macro F1-score', '94.20%'], ['Macro AUROC', '0.9761'], ['挑戰測試集', '5 / 6']]) ok(new RegExp(k + '[\\s\\S]*?' + v.replace(/[.%]/g, '\\$&')).test(perf), `效能 ${k} 應為 ${v}：${perf.replace(/\s+/g, ' ')}`);
    const cmRows = await page.locator('#m3-cm tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim()).join(','))); eq(cmRows.join('|'), 'Himmel,15,0,1|Mochi,0,10,0|Others,1,1,22', '混淆矩陣');
    const pcr = await page.locator('#m3-perclass tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim()).join(','))); eq(pcr.join('|'), 'Himmel,93.75%,93.75%,93.75%,16|Mochi,90.91%,100.00%,95.24%,10|Others,95.65%,91.67%,93.62%,24', '各類別成績');
    // 資料集
    const ds = await page.locator('#m3-dataset').innerText(); for (const k of ['338 張', 'Himmel 109', 'Mochi 69', 'Others 160', 'Training 238', 'Validation 50', 'Testing 50', '6 張挑戰測試集', '群組式切分']) ok(ds.includes(k), '資料集缺少：' + k);
    // 已知失敗案例與限制
    const kf = await page.locator('#m3-known-failure').innerText(); ok(kf.includes('掉落的鸚鵡羽毛') && kf.includes('Himmel') && kf.includes('72.26%') && kf.includes('沒有為它修改模型') && kf.includes('硬編碼') === false, '已知失敗案例：' + kf);
    ok((await page.locator('#m3-compare-note').innerText()).includes('不是公平對照'), '二分類與三分類不是公平對照'); { const all = head; for (const m of all.matchAll(/一定正確|絕對確定|完全確定/g)) ok(/不/.test(all.slice(Math.max(0, m.index - 6), m.index)), '「' + m[0] + '」必須是否定句：' + all.slice(Math.max(0, m.index - 20), m.index + 8)); }
    const txt = await page.locator('.panel').innerText(); ok(!txt.includes('教學模擬結果') && !txt.includes('預先設定'), '模型二不得出現模擬資料用語'); await page.screenshot({ path: path.join(SHOT, '35-multi-3class.png'), fullPage: true });
    // 二分類與三分類各自載入：進到二分類不會要求三分類的模型，反之亦然
    await page.click('#t2-tab-binary'); await page.waitForSelector('#live-binary'); ok((await page.locator('#live-binary').innerText()).includes('二分類'), '二分類功能不受影響');
  });
  await t('V3.1.1 模型②的效能表、各類別表與混淆矩陣：手機寬度 320–430px 都不需要左右捲動，所有欄位完整可見', async () => {
    for (const w of [320, 340, 360, 375, 390, 412, 430]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block' }), p = await ctx.newPage();
      await p.goto(base + '#/model/multi'); await p.waitForSelector('#m3-perf'); await p.waitForTimeout(250);
      const r = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, tables: ['m3-metrics', 'm3-perclass', 'm3-cm'].map((id) => { const t = document.getElementById(id), sc = t.closest('.table-scroll'); return { id, need: sc.scrollWidth - sc.clientWidth, cols: t.rows[0].cells.length, shown: [...t.rows[0].cells].every((c) => c.getBoundingClientRect().right <= innerWidth + 1) }; }) }));
      ok(r.over <= 1, w + 'px 頁面橫向溢出 ' + r.over); for (const t of r.tables) { ok(t.need <= 1, `${w}px 的 ${t.id} 需要左右捲動（多出 ${t.need}px），最右邊的欄位會被切掉`); ok(t.shown, `${w}px 的 ${t.id} 有欄位超出畫面`); }
      if (w === 360) { await p.locator('#m3-perf').scrollIntoViewIfNeeded(); await p.locator('#m3-perf').screenshot({ path: path.join(SHOT, '38-multi-tables-phone.png') }); } await ctx.close();
    }
  });
  await t('綜合比較：四個模型卡、所有比較項目、免責說明', async () => {
    await page.click('#t2-tab-compare'); eq(await page.locator('.compare .model-card').count(), 4); const txt = await page.locator('.compare').innerText();
    for (const k of ['是否支援非目標類別', '是否能定位物件', '是否具備階層式分類結構', '所需標註資料', '適合的應用情境']) ok(txt.includes(k), k);
    ok((await page.locator('.sim-zone').first().innerText()).includes('不是實驗結果'), '教學比較免責');
    const cols = await page.locator('.compare').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length); eq(cols, 2, '桌面 2×2');
    await page.screenshot({ path: path.join(SHOT, '07-compare.png'), fullPage: true });
  });
  await t('模擬／真實推論明確區分：只有二元與三分類的上傳影像走真實推論；YOLO、階層式一律教學模擬', async () => {
    ok((await page.locator('#modePill').innerText()).includes('教學模擬'), 'pill');
    const r = await page.evaluate(async () => ({ set: PG.Inference.setMode('live'), mode: PG.Inference.mode, b: PG.Inference.hasLive('binary'), m: PG.Inference.hasLive('multi'), y: PG.Inference.hasLive('yolo'), h: PG.Inference.hasLive('hier'),
      err: await PG.Inference.adapters.live.predict('yolo', { type: 'upload', file: new Blob([]) }).catch((e) => e.message), sim: (await PG.Inference.predict('yolo', { type: 'upload', url: 'x' })).supported, engines: [PG.Inference.adapters.live.engine('binary') === PG.Live, PG.Inference.adapters.live.engine('multi') === PG.Live3, PG.Live !== PG.Live3] }));
    eq(r.set, false); eq(r.mode, 'simulation'); eq(r.b, true); eq(r.m, true, '三分類走真實推論'); eq(r.y || r.h, false); eq(r.engines.join(), 'true,true,true', '二元與三分類使用各自的模型實例'); ok(r.err.includes('沒有真實推論'), r.err); eq(r.sim, false, '其他模型的上傳影像不得產生機率');
  });
  await t('深色模式切換', async () => {
    await page.click('#btnTheme'); eq(await page.evaluate(() => document.documentElement.dataset.theme), 'dark'); await page.click('#t2-tab-hier'); await page.click('#hier-mode-oral'); await page.screenshot({ path: path.join(SHOT, '09-dark-hier.png'), fullPage: true });
    await page.click('#btnTheme'); eq(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
  });
  await t('全螢幕模式（進入／離開）', async () => {
    await page.click('#btnFs'); await page.waitForTimeout(300); const on = await page.evaluate(() => !!document.fullscreenElement);
    if (!on) throw new Error('headless Chromium 未進入全螢幕');
    eq(await page.getAttribute('#btnFs', 'aria-pressed'), 'true'); await page.click('#btnFs'); await page.waitForTimeout(300); eq(await page.evaluate(() => !!document.fullscreenElement), false);
  });
  await t('一鍵重設：Tab1 與 Tab2', async () => {
    await page.click('#main-tab-metrics'); await page.click('#t1-tab-confusion'); await setCell('tp', 77); await page.click('#btnReset'); eq(await page.locator('.cell.tp input.num').inputValue(), '9'); eq(await val('Recall'), '90.0%');
    await page.click('#main-tab-model'); await page.click('#t2-tab-hier'); await page.click('#hier-mode-oral'); await page.locator('#sl-p2').fill('10'); await page.click('#btnReset'); await page.click('#t2-tab-hier'); await page.click('#hier-mode-oral'); eq(await page.locator('#sl-p2').inputValue(), '90');
  });
  await t('鍵盤操作：分頁以方向鍵切換；上傳按鈕可聚焦', async () => {
    await page.focus('#t2-tab-binary'); await page.keyboard.press('ArrowRight'); eq(await page.getAttribute('#t2-tab-multi', 'aria-selected'), 'true');
    ok(await page.locator('[aria-invalid]').count() === 0, 'sanity');
  });


  /* =================== V2 新增測試 =================== */
  await page.goto(base); await page.waitForSelector('.metric');
  const num = (t) => parseFloat(String(t).replace('%', ''));
  const cellAt = async (i, j) => { const k = await page.locator('.mx').evaluate((e) => Number(getComputedStyle(e).getPropertyValue('--k'))); return page.locator('.mx .mx-cell').nth(i * k + j); };
  const txt = (sel) => page.locator(sel).first().innerText();

  await t('相容：舊網址 /metrics/confusion、/trap、/research 仍可開啟', async () => {
    for (const [r, sel] of [['confusion', '.metric'], ['trap', '.duel'], ['research', '.real-zone']]) { await page.goto(base + '#/metrics/' + r); await page.reload(); await page.waitForSelector(sel, { timeout: 5000 }); }
    ok((await page.locator('#t1r-tab-research').getAttribute('aria-selected')) === 'true', '研究成果區域被選取');
    await page.goto(base + '#/metrics/confusion'); await page.reload(); eq(await page.getAttribute('#t1r-tab-binary', 'aria-selected'), 'true'); await page.waitForSelector('.metric');
  });
  await t('導覽：三大區域切換、下一步按鈕、跳到 Quiz', async () => {
    await page.click('#t1r-tab-multi'); await page.waitForSelector('.mx'); ok(page.url().includes('#/metrics/multi'), page.url());
    ok(await page.locator('#quiz-multi').count() === 1 && await page.locator('#quiz-binary').count() === 0, 'Quiz 在區域最下方');
    await page.locator('.next-nav button', { hasText: '我們的研究成果' }).click(); await page.waitForSelector('.real-zone'); eq(await page.locator('#quiz-binary, #quiz-multi').count(), 0, '研究成果區沒有 Quiz');
    await page.click('#t1r-tab-binary'); await page.waitForSelector('.metric'); await page.locator('.quiz-jump').click(); await page.waitForTimeout(500); ok(await page.locator('#quiz-binary').isVisible(), 'quiz 可見');
  });

  await t('多類別：預設四類口腔情境，Overall Accuracy 82.0%、逐類別表、三種平均', async () => {
    await page.goto(base + '#/metrics/multi'); await page.reload(); await page.waitForSelector('.mx');
    eq(await txt('#mc-acc'), '82.0%'); eq(await page.locator('.ctable').first().locator('tbody tr').count(), 4);
    const row = (await page.locator('.ctable').first().locator('tbody tr').nth(2).innerText()).replace(/\s+/g, ' '); ok(/OPMD 50 36 14 12 138 75\.0% 72\.0% 92\.0% 73\.5%/.test(row), row);
    for (const k of ['Macro 宏平均', 'Micro 微平均', 'Weighted 加權平均']) ok((await page.locator('.avg-grid').innerText()).includes(k), k);
    const txtAll = await page.locator('.panel').innerText(); ok(txtAll.includes('Macro F1 ≠ Macro Precision 與 Macro Recall 的調和平均') && txtAll.includes('81.9%') && txtAll.includes('分母為 0、缺少類別時的計算規則'), 'Macro F1 說明');
    ok((await page.locator('.avg-card.micro').innerText()).includes('82.0%'), 'Micro = Accuracy');
    ok((await page.locator('.avg-card.weighted').innerText()).includes('82.0%'), 'Weighted Recall = Accuracy');
    ok(await page.locator('details.formula[open]').count() >= 4, '公式預設展開');
  });
  await t('多類別：修改數值即時重算；非法輸入被拒絕且還原', async () => {
    const c = await cellAt(0, 0); await c.fill('50'); eq(await txt('#mc-acc'), '82.4%'); // 對角線 50+38+36+44=168，總人數 204
  });
  await t('多類別：非法輸入（負數／小數／文字）', async () => {
    const c = await cellAt(1, 1); const before = await txt('#mc-acc');
    for (const bad of ['-1', '2.5', 'abc', '']) { await c.fill(bad); eq(await c.getAttribute('aria-invalid'), 'true', bad); eq(await txt('#mc-acc'), before, '不應重算'); }
    await c.fill('abc'); await c.blur(); eq(await c.inputValue(), '38'); await c.fill('38'); eq(await c.getAttribute('aria-invalid'), null);
  });
  await t('多類別：缺少類別／分母為 0 → N/A 且不納入平均', async () => {
    await page.locator('.chip', { hasText: '自訂類別與數值' }).click(); await page.waitForSelector('.mx');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) await (await cellAt(i, j)).fill(i === 3 || j === 3 ? '0' : (i === j ? '10' : '0'));
    const body = await page.locator('.ctable').first().innerText(); ok(/口腔癌[\s\S]*N\/A/.test(body) || body.includes('N/A'), 'N/A 顯示');
    const macro = await page.locator('.avg-card.macro').innerText(); ok(macro.includes('排除') && macro.includes('100.0%'), 'Macro 排除未定義類別：' + macro.slice(0, 200));
    ok(!(await page.locator('.panel').innerText()).match(/NaN|Infinity|undefined/), '不得出現 NaN');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) await (await cellAt(i, j)).fill('0'); ok((await page.locator('.callout.warn').first().innerText()).includes('沒有資料可計算'), '全 0 提示'); eq(await txt('#mc-acc'), 'N/A');
  });
  await t('多類別：預設情境（Himmel/Mochi/Others、平衡、不平衡、完美）與 3×3／4×4', async () => {
    await page.locator('.chip', { hasText: 'Himmel／Mochi／Others' }).click(); eq(await page.locator('.mx .mx-cell').count(), 9); eq(await txt('#mc-acc'), '84.7%');
    await page.locator('.chip', { hasText: '類別平衡' }).click(); eq(await txt('#mc-acc'), '88.7%');
    await page.locator('.chip', { hasText: '類別不平衡' }).click(); const acc = num(await txt('#mc-acc')); const mr = num((await page.locator('.avg-card.macro tr', { hasText: 'Recall' }).first().innerText()).split('\t').pop()); ok(acc - mr > 20, `不平衡：Accuracy ${acc} vs Macro Recall ${mr}`);
    await page.locator('.chip', { hasText: '完美分類' }).click(); eq(await txt('#mc-acc'), '100.0%'); eq(await page.locator('.mx .mx-cell').count(), 16);
    await page.locator('.chip', { hasText: '自訂類別與數值' }).click(); await page.locator('.seg button', { hasText: '3×3' }).click(); eq(await page.locator('.mx .mx-cell').count(), 9);
    await page.locator('.seg button', { hasText: '4×4' }).click(); eq(await page.locator('.mx .mx-cell').count(), 16);
    await page.locator('.mx-name').first().fill('我的類別'); ok((await page.locator('.mx-rowname').first().innerText()) === '我的類別', '名稱同步');
    ok((await page.locator('.ctable').first().innerText()).includes('我的類別'), '表格使用自訂名稱');
  });

  await t('合併為二元：預設高風險＝OPMD＋口腔癌，TP 93／FN 7／FP 9／TN 91，Recall 93.0%', async () => {
    await page.goto(base + '#/metrics/merge'); await page.reload(); await page.waitForSelector('.hr-label');
    eq(await txt('#mg-recall'), '93.0%'); eq(await txt('#mg-precision'), '91.2%'); eq(await txt('#mg-accuracy'), '92.0%'); eq(await txt('#mg-f1'), '92.1%');
    const mini = (await page.locator('.mini-cm').innerText()).replace(/\s+/g, ' '); ok(mini.includes('93') && mini.includes('91') && /FN 高風險被漏判 7/.test(mini) && /FP 非高風險被誤報 9/.test(mini), mini);
    eq(await txt('#mg-acc4'), '82.0%'); eq(await txt('#mg-acc2'), '92.0%'); eq(await txt('#mg-err4'), '36 人'); eq(await txt('#mg-hidden'), '20 人'); eq(await txt('#mg-err2'), '16 人');
    ok((await page.locator('.panel').innerText()).includes('四類分類錯誤 ≠ 高風險篩檢錯誤'), '說明');
  });
  await t('合併為二元：自選高風險群即時重算；至少需 1 高風險＋1 非高風險', async () => {
    await page.locator('label', { hasText: '良性' }).click(); // 良性也納入高風險
    const r = num(await txt('#mg-recall')); ok(r !== 93, '納入良性後 Recall 應改變：' + r);
    await page.locator('label', { hasText: '正常' }).click(); ok((await page.locator('.callout.warn').first().innerText()).includes('至少勾選 1 個'), '全部高風險時提示');
    await page.locator('label', { hasText: '正常' }).click(); await page.locator('label', { hasText: '良性' }).click(); eq(await txt('#mg-recall'), '93.0%');
    await page.locator('label', { hasText: '口腔癌' }).click(); await page.locator('label', { hasText: 'OPMD' }).click(); ok((await page.locator('.callout.warn').first().innerText()).includes('至少勾選 1 個'), '全部非高風險時提示');
    await page.locator('label', { hasText: 'OPMD' }).click(); await page.locator('label', { hasText: '口腔癌' }).click(); eq(await txt('#mg-recall'), '93.0%');
    const c = await cellAt(2, 0); await c.fill('0'); ok(num(await txt('#mg-recall')) > 93, '修改矩陣後重算（高風險→非高風險的漏判減少，Recall 上升）');
  });

  await t('ROC：預設曲線 AUROC、Threshold 拖曳只移動操作點（AUROC 與曲線不變）', async () => {
    await page.goto(base + '#/metrics/roc'); await page.reload(); await page.waitForSelector('#roc-pt');
    const auc = await txt('#auc-val'), curveD = await page.locator('svg path[stroke="var(--primary)"]').first().getAttribute('d'), cx0 = await page.getAttribute('#roc-pt', 'cx');
    ok(/^0\.\d{3}$/.test(auc), auc); ok((await page.locator('#roc-auc').textContent()).includes(auc), 'AUROC 顯示一致');
    const tp0 = num(await txt('#roc-tp')), fn0 = num(await txt('#roc-fn')), fp0 = num(await txt('#roc-fp')), tn0 = num(await txt('#roc-tn')); eq(tp0 + fn0, 60); eq(fp0 + tn0, 140);
    await page.locator('#thr').fill('0.2'); const tp1 = num(await txt('#roc-tp')), fp1 = num(await txt('#roc-fp')); ok(tp1 >= tp0 && fp1 >= fp0, '調低閾值 TP、FP 不減'); ok((await page.getAttribute('#roc-pt', 'cx')) !== cx0, '操作點移動');
    eq(await txt('#auc-val'), auc); eq(await page.locator('svg path[stroke="var(--primary)"]').first().getAttribute('d'), curveD, '曲線不變'); eq(await txt('#thr-out'), '0.20');
    await page.locator('#thr').fill('0'); eq(await txt('#roc-tpr'), '100.0%'); eq(await txt('#roc-fpr'), '100.0%'); eq(await txt('#roc-tp'), '60');
    await page.locator('#thr').fill('1'); eq(await txt('#roc-tpr'), '0.0%'); eq(await txt('#roc-fpr'), '0.0%'); eq(await txt('#roc-pre'), 'N/A', '無預測陽性 → Precision N/A');
    ok((await page.locator('.panel').innerText()).includes('教學模擬') && (await page.locator('.panel').innerText()).includes('無法從單一混淆矩陣推算'), '標示與說明');
  });
  await t('ROC：五組辨識能力預設，AUROC 遞增（隨機≈0.5、近乎完美≈1）；分布圖存在', async () => {
    const aucs = []; for (const n of ['隨機猜測', '辨識能力弱', '辨識能力中等', '辨識能力強', '近乎完美']) { await page.locator('.chip', { hasText: n }).click(); aucs.push(num(await txt('#auc-val'))); }
    for (let i = 1; i < aucs.length; i++) ok(aucs[i] > aucs[i - 1], aucs.join(','));
    ok(Math.abs(aucs[0] - 0.5) < 0.06 && aucs[4] > 0.99, aucs.join(',')); ok(await page.locator('#ds-line').count() === 1, '分數分布圖'); ok(await page.locator('#thr').getAttribute('aria-valuetext') !== null, 'aria');
    await page.locator('.chip', { hasText: '隨機猜測' }).click(); const a1 = await txt('#auc-val'); await page.reload(); await page.waitForSelector('#roc-pt'); await page.locator('.chip', { hasText: '隨機猜測' }).click(); eq(await txt('#auc-val'), a1, '可重現');
  });

  /* ---- Quiz ---- */
  const QS = (area) => page.evaluate((a) => { const s = document.querySelector('#quiz-' + a).__quiz; return { i: s.i, n: s.qs.length, q: JSON.parse(JSON.stringify(s.qs[s.i] || {})) }; }, area);
  async function answer(area, correct) {
    const { q, i } = await QS(area), sec = page.locator('#quiz-' + area);
    if (q.kind === 'num') { const v = correct ? (q.unit === 'count' ? String(q.answer) : q.answer.toFixed(q.decimals)) : (q.unit === 'count' ? String(q.answer + 7) : String(Math.round(q.answer) + 17)); await sec.locator('.qinput').fill(v); }
    else { const idx = correct ? q.answerIndex : (q.answerIndex + 1) % q.choices.length; await sec.locator(`label.opt[for="q${area}${i}-${idx}"]`).click(); }
    await sec.locator('.quiz-submit').click(); await sec.locator('.quiz-feedback.right, .quiz-feedback.wrong').waitFor();
    return q;
  }
  for (const area of ['binary', 'multi']) {
    await t(`Quiz（${area}）：難度、隨機 5 題、作答前不顯示答案與解析`, async () => {
      await page.goto(base + '#/metrics/' + (area === 'binary' ? 'confusion' : 'multi')); await page.reload(); const sec = page.locator('#quiz-' + area); await sec.waitFor();
      eq(await sec.locator('[data-level]').count(), 2); await sec.locator('[data-level="advanced"]').click(); await sec.locator('.quiz-start').click();
      const s = await QS(area); eq(s.n, 5); eq(s.q.level, 'advanced'); ok(await sec.locator('.quiz-feedback.right, .quiz-feedback.wrong').count() === 0, '未作答不應有批改'); eq(await sec.locator('.explain-box').count(), 0, '作答前不可顯示解析');
      const html = await sec.innerHTML(); ok(!html.includes(s.q.explain.slice(0, 20)), '解析文字不應在 DOM'); ok((await sec.innerText()).includes('第 1／5 題'), '進度');
      eq(await sec.locator('.quiz-submit').isDisabled(), true, '未作答不能送出');
    });
    await t(`Quiz（${area}）：初階全答對 → 5/5、立即批改、解析、無錯題複習`, async () => {
      const sec = page.locator('#quiz-' + area);
      await page.goto(base + '#/metrics/' + (area === 'binary' ? 'confusion' : 'multi')); await page.reload(); await sec.locator('.quiz-start').click(); eq((await QS(area)).q.level, 'basic');
      for (let k = 0; k < 5; k++) { const q = await answer(area, true); const fb = await sec.locator('.quiz-feedback').innerText(); ok(fb.includes('答對了') && fb.includes('解析') && !/null|undefined/.test(fb), '第 ' + (k + 1) + ' 題 ' + fb.slice(0, 40)); ok((await sec.locator('.qprogress').innerText()).includes('答對 ' + (k + 1)), '進度更新'); await sec.locator('.quiz-next').click(); }
      eq(await txt(`#quiz-${area} #quiz-score`), '5 / 5'); eq(await sec.locator('.quiz-review').count(), 0);
    });
    await t(`Quiz（${area}）：全答錯 → 0/5、錯題複習含答案與解析、重新挑戰會重新產生題目`, async () => {
      const sec = page.locator('#quiz-' + area); const before = await page.evaluate((a) => JSON.stringify(document.querySelector('#quiz-' + a).__quiz.qs.map((q) => q.stem)), area);
      await sec.locator('.quiz-retry').click(); const first = await QS(area); const stems0 = await page.evaluate((a) => JSON.stringify(document.querySelector('#quiz-' + a).__quiz.qs.map((q) => q.stem)), area); ok(stems0 !== before, '重新挑戰應產生不同題目／數值');
      for (let k = 0; k < 5; k++) { await answer(area, false); const fb = await sec.locator('.quiz-feedback').innerText(); ok(fb.includes('答錯了') && fb.includes('正確答案') && fb.includes('解析') && !/null|undefined/.test(fb), fb.slice(0, 60)); await sec.locator('.quiz-next').click(); }
      eq(await txt(`#quiz-${area} #quiz-score`), '0 / 5'); await sec.locator('.quiz-review').click(); eq(await sec.locator('.qcard.review').count(), 5); ok((await sec.locator('.qcard.review').first().innerText()).includes('解析'), '複習含解析');
      await page.screenshot({ path: path.join(SHOT, `16-quiz-${area}-review.png`), fullPage: true });
    });
  }
  await t('Quiz：數值題單位提示、空白／非法輸入不送出、四捨五入誤差與百分比小數提示', async () => {
    await page.goto(base + '#/metrics/confusion'); await page.reload(); const sec = page.locator('#quiz-binary'); await sec.locator('.quiz-start').click();
    let q = (await QS('binary')).q;
    // 直接以頁面內引擎產生一題百分比題來測 UI：重抽直到第一題是數值題
    for (let n = 0; n < 40; n++) { q = (await QS('binary')).q; if (q.kind === 'num' && q.unit === 'percent') break; await page.goto(base + '#/metrics/confusion'); await page.reload(); await sec.locator('.quiz-start').click(); }
    ok(q.kind === 'num' && q.unit === 'percent', '取得百分比題'); ok((await sec.innerText()).includes('請輸入百分比'), '單位提示');
    await sec.locator('.qinput').fill('abc'); eq(await sec.locator('.quiz-submit').isDisabled(), false); await sec.locator('.quiz-submit').click(); ok((await sec.locator('.field-error').innerText()).includes('請輸入數字'), '非法輸入訊息'); eq(await sec.locator('.quiz-feedback.right, .quiz-feedback.wrong').count(), 0, '非法輸入不算作答');
    const asDecimal = (q.answer / 100).toFixed(3); await sec.locator('.qinput').fill(asDecimal); await sec.locator('.quiz-submit').click(); await sec.locator('.quiz-feedback.wrong').waitFor(); ok((await sec.locator('.quiz-feedback').innerText()).includes('要求輸入百分比'), '百分比／小數提醒');
  });
  await t('Quiz：從 /metrics/quiz-multi 開啟會顯示多類別區域並捲到 Quiz', async () => {
    await page.goto(base + '#/metrics/quiz-multi'); await page.reload(); await page.waitForSelector('#quiz-multi'); await page.waitForFunction(() => { const t = document.querySelector('#quiz-multi').getBoundingClientRect().top; return t < 500 && t > -50; }, null, { timeout: 5000 }).catch(() => {});
    const top = await page.locator('#quiz-multi').evaluate((e) => e.getBoundingClientRect().top); ok(top < 500 && top > -50, 'Quiz 位置 ' + top); eq(await page.getAttribute('#t1r-tab-multi', 'aria-selected'), 'true');
  });

  await t('各頁面不得出現 null／undefined／NaN／[object 文字', async () => {
    for (const r of ['metrics/confusion', 'metrics/trap', 'metrics/roc', 'metrics/multi', 'metrics/merge', 'metrics/research', 'model/binary', 'model/hier', 'model/compare']) { await page.goto(base + '#/' + r); await page.reload(); await page.waitForTimeout(200); const tx = await page.locator('main').innerText(); const m = tx.match(/\b(null|undefined|NaN|Infinity)\b|\[object/); ok(!m, r + ' 出現 ' + (m && m[0])); }
  });

  /* =================== V2.1：正式研究內容校正 =================== */
  await t('研究成果頁：已確認、資料來源、四項成果；不得出現「待研究者確認」', async () => {
    await page.goto(base + '#/metrics/research'); await page.reload(); await page.waitForSelector('.real-zone');
    eq(await txt('#res-source'), '資料來源：115 年 11 月 22 日領航專題成果報告書，獨立測試集正式評估結果。');
    const body = await page.locator('.panel').innerText(); for (const k of ['168', '82.7', '0.948', '91.6', '87/95', '在 168 張獨立測試影像中，125 張異常影像皆未被模型判定為正常（0/125）。']) ok(body.includes(k), k);
    ok(!body.includes('待研究者確認') && !body.includes('待確認') && !body.includes('公開前仍須'), '不應再有待確認'); eq(await page.locator('.badge.pending').count(), 0);
    eq(await txt('#cv-val'), '0.943 ± 0.018'); const cv = await page.locator('#h-cv').locator('xpath=ancestor::section').innerText(); ok(cv.includes('不同的實驗') && !cv.includes('0.948 ±'), '五折交叉驗證獨立呈現');
    const main = await page.locator('#h-res').locator('xpath=ancestor::section').innerText(); ok(!main.includes('0.943'), '獨立測試集區塊不含交叉驗證數字');
    ok(!body.includes('混淆矩陣：') , '不得顯示未提供的混淆矩陣');
  });
  await t('Part 2 頂部說明：預設真實推論、其餘為教學示範（不再說「尚未訓練任何模型」）', async () => {
    await page.goto(base + '#/model/binary'); await page.reload(); await page.waitForSelector('#live-binary'); const n = await page.locator('#part2-notice').innerText();
    const flat = n.replace(/\s+/g, ''); for (const k of ['「①二元分類」與「②多類別分類」預設為真實模型推論', 'Himmel／MochiResNet18模型（ONNX）', '影像不會上傳或儲存', '都是預先設定的教學示範資料，不是模型推論結果', '「④階層式分類」預設為鸚鵡真實推論（ConvNeXt-Tiny或ResNet18，按下執行才會下載）', '正式研究成果請見Part1的OurResearch']) ok(flat.includes(k), '缺少：' + k);
    ok(!flat.includes('目前為互動教學模擬模式'), '舊文字（預設即模擬）已移除');
  });
  await t('綜合比較：正式研究模型比較表（7 個模型、數據一致、★ 最高值、顯著性、聲明）與教學比較分開', async () => {
    await page.goto(base + '#/model/compare'); await page.reload(); await page.waitForSelector('#formal-compare');
    const rows = (await page.locator('#formal-compare tbody tr').allInnerTexts()).map((r) => r.replace(/\s+/g, ' ').trim()); eq(rows.length, 7);
    const exp = [['Hierarchical ConvNeXt-Tiny (Optuna)', '82.7% ★', '79.4% ★', '0.948', '—'], ['Flat ConvNeXt-Tiny (Default)', '78.0%', '58.8%', '0.929', '0.185'], ['ResNet18', '69.6%', '70.6%', '0.916', '<0.001'], ['MobileNetV3-Large', '76.8%', '50.0%', '0.932', '0.110'], ['EfficientNet-B3', '75.0%', '76.5%', '0.896', '0.053'], ['DenseNet121', '78.6%', '73.5%', '0.931', '0.265'], ['DenseNet161', '82.1%', '76.5%', '0.950 ★', '1.000']];
    exp.forEach((r, i) => r.forEach((c) => ok(rows[i].includes(c), `第 ${i + 1} 列缺少「${c}」：${rows[i]}`)));
    for (const r of rows) { const pcell = r.split(' ').filter((x) => x !== '（顯著）').pop(); ok(!/★/.test(pcell), 'p-value 不得標 ★：' + r); }
    eq((await page.locator('#formal-compare tbody td[data-label^="p-value"]').allInnerTexts()).filter((x) => x.includes('★')).length, 0, 'p-value 欄無 ★'); eq(await page.locator('#formal-compare tbody td.best').count(), 3, '三項效能指標各一個最佳值');
    ok((await page.locator('#formal-compare').innerText()).includes('p-value 不標註最高值'), '星號說明');
    ok(rows[2].includes('顯著') && !rows.filter((_, i) => i !== 2).some((r) => r.includes('顯著')), '只有 ResNet18 顯著');
    const box = await page.locator('#formal-compare').innerText(); for (const k of ['雙尾 McNemar', 'DenseNet161 的 AUROC 為 0.950，略高於本研究模型的 0.948', 'p = 1.000', '只有 ResNet18', '不能宣稱階層式模型在所有指標都勝過其他模型', 'YOLO：物件偵測教學示範', '正式研究數據']) ok(box.includes(k), '缺少 ' + k);
    ok(!/YOLO[^。]*(\d+\.\d+%)/.test(box), '不得有 YOLO 數據'); ok(await page.locator('#formal-compare.real-zone').count() === 1 && await page.locator('.sim-zone').count() >= 1, '真實與教學區塊分開');
    await page.screenshot({ path: path.join(SHOT, '07-compare.png'), fullPage: true });
  });
  await t('YOLO 頁：定位為「物件偵測教學示範」，保留人工標註說明，不宣稱訓練與否', async () => {
    await page.goto(base + '#/model/yolo'); await page.reload(); await page.waitForSelector('.imgbox'); const tx = await page.locator('.panel').innerText();
    ok(tx.includes('YOLO：物件偵測教學示範'), '標題'); ok(tx.includes('人工標註示範') && tx.includes('不是真實 YOLO 推論結果'), '人工標註說明'); for (const w of ['前期探索', '曾經訓練', '從未訓練', '尚未訓練', '未曾訓練']) ok(!tx.includes(w), '不應出現「' + w + '」');
    await page.goto(base + '#/model/compare'); await page.reload(); const cx = await page.locator('main').innerText(); for (const w of ['前期探索', '曾經訓練', '從未訓練', '尚未訓練']) ok(!cx.includes(w), '比較頁不應出現「' + w + '」');
  });
  await t('各頁面不得出現「待研究者確認／暫定／待確認／尚未訓練」', async () => {
    const routes = ['metrics/confusion', 'metrics/trap', 'metrics/roc', 'metrics/multi', 'metrics/merge', 'metrics/research', 'model/binary', 'model/multi', 'model/yolo', 'model/hier', 'model/compare'];
    for (const r of routes) { await page.goto(base + '#/' + r); await page.reload(); await page.waitForTimeout(150); const tx = await page.locator('body').innerText(); for (const w of ['待研究者確認', '暫定', '待確認', '尚未訓練', '並非已訓練', '尚未載入任何模型']) ok(!tx.includes(w), r + ' 仍出現「' + w + '」'); }
    await page.goto(base + '#/model/hier'); await page.reload(); await page.click('#hier-mode-sim'); const tx = await page.locator('body').innerText(); for (const w of ['待研究者確認', '暫定', '待確認', '尚未訓練']) ok(!tx.includes(w), '鸚鵡類比出現「' + w + '」');
  });
  await t('階層式：研究動機五點（確定敘述）與不誇大聲明', async () => {
    await page.goto(base + '#/model/hier'); await page.reload(); await page.click('#hier-mode-oral'); const sec = page.locator('section[aria-label="研究動機"]'); const tx = await sec.innerText();
    for (const k of ['符合病灶風險層級', '共享特徵擷取主幹', '保留階段機率', '同時提供分類與風險資訊', '已完成實際研究驗證', '獨立測試集', '扁平式 ConvNeXt-Tiny']) ok(tx.includes(k), k);
    eq(await sec.locator('ol li').count(), 5); ok(tx.includes('不代表階層式分類在所有情況下都優於其他模型'), '不誇大'); ok(!/一定比|一定優於/.test(tx), '不得宣稱一定較準');
  });

  await t('簡潔模式：收合公式、隱藏說明、放大數字；可還原並於重新整理後保留', async () => {
    await page.goto(base + '#/metrics/confusion'); await page.reload(); await page.waitForSelector('.metric');
    ok(await page.locator('details.formula[open]').count() === 7, '完整模式公式展開'); await page.click('#btnConcise'); ok(await page.evaluate(() => document.body.classList.contains('concise')), 'concise class');
    eq(await page.locator('details.formula[open]').count(), 0, '公式收合'); eq(await page.locator('.intro').first().isVisible(), false, '操作說明隱藏'); eq(await page.getAttribute('#btnConcise', 'aria-pressed'), 'true');
    const fs = await page.locator('.metric .val').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize)); ok(fs >= 40, '數字放大 ' + fs);
    await page.locator('.metric details.formula summary').first().click(); eq(await page.locator('details.formula[open]').count(), 1, '可手動展開單一公式');
    await page.reload(); await page.waitForSelector('.metric'); ok(await page.evaluate(() => document.body.classList.contains('concise')), '重新整理後仍為簡潔模式');
    await page.screenshot({ path: path.join(SHOT, '17-concise.png'), fullPage: true });
    await page.click('#btnConcise'); ok(await page.locator('details.formula[open]').count() === 7, '還原完整模式'); eq(await page.locator('.intro').first().isVisible(), true);
  });
  await t('一鍵重設：多類別矩陣與測驗回到預設', async () => {
    await page.goto(base + '#/metrics/multi'); await page.reload(); await page.waitForSelector('.mx'); await (await cellAt(0, 0)).fill('1'); ok((await txt('#mc-acc')) !== '82.0%');
    await page.click('#btnReset'); await page.waitForSelector('.mx'); eq(await txt('#mc-acc'), '82.0%'); eq(await page.locator('#quiz-multi .quiz-start').count(), 1);
  });
  await t('Service Worker：快取清單涵蓋所有新檔案；快取版本＝內容雜湊（內容改變才更新，推送後仍成立）', async () => {
    const sw = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8'); const assets = JSON.parse(sw.match(/const ASSETS = (\[[\s\S]*?\]);/)[1]);
    for (const f of ['js/lib/multi.js', 'js/lib/roc.js', 'js/lib/quiz.js', 'js/data/quiz.js', 'js/tab1-multi.js', 'js/tab1-roc.js', 'js/quiz-ui.js']) ok(assets.includes('./' + f), '缺少 ' + f);
    assets.filter((a) => a !== './').forEach((a) => ok(fs.existsSync(path.join(DIST, a)), '清單中的檔案不存在 ' + a));
    const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8'); [...html.matchAll(/src="(js\/[^"]+)"/g)].forEach((m) => ok(assets.includes('./' + m[1]), 'index.html 的 ' + m[1] + ' 不在快取清單'));
    const build = sw.match(/const BUILD = '(\w+)'/)[1]; ok(/^[0-9a-f]{10}$/.test(build), build);
    // 快取版本是 dist 內容的雜湊（與 scripts/build.mjs 相同的算法）：任何檔案改變，版本必定改變
    const files = []; (function walk(d) { for (const n of fs.readdirSync(d)) { const q = path.join(d, n); if (fs.statSync(q).isDirectory()) walk(q); else { const rel = path.relative(DIST, q).split(path.sep).join('/'); if (rel !== 'sw.js') files.push(rel); } } })(DIST);
    const h = require('node:crypto').createHash('sha256'); for (const f of files.sort()) h.update(f).update(fs.readFileSync(path.join(DIST, f)));
    eq(build, h.digest('hex').slice(0, 10), '快取版本必須等於 dist 內容雜湊（內容改變時版本才會更新）');
    // 與已部署版本（origin/main）比較：內容不同 → 版本必須不同；內容相同（例如推送之後）→ 版本必須相同
    const git = (a) => require('node:child_process').execSync('git ' + a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    let old = null; try { old = git('show origin/main:dist/sw.js').match(/const BUILD = '(\w+)'/)[1]; } catch (e) { /* 沒有遠端紀錄則略過這一段 */ }
    if (old) {
      let changed; try { git('diff --quiet origin/main -- dist models vendor'); changed = git('ls-files --others --exclude-standard -- dist').trim() !== ''; } catch (e) { changed = true; }
      if (changed) ok(old !== build, '內容已改變，但快取版本與已部署版本相同：' + old); else eq(build, old, '內容與已部署版本相同時，快取版本也應相同');
    }
  });

  // 截圖（桌面）
  await page.click('#btnReset'); await page.click('#main-tab-metrics'); await page.screenshot({ path: path.join(SHOT, '01-metrics-desktop.png'), fullPage: true });
  await page.click('#t1-tab-trap'); await page.locator('button', { hasText: '我選模型 A' }).click(); await page.screenshot({ path: path.join(SHOT, '02-trap-reveal.png'), fullPage: true });
  await page.click('#main-tab-model'); await page.click('#t2-tab-hier'); await page.click('#hier-mode-oral'); await page.screenshot({ path: path.join(SHOT, '05-hier-desktop.png'), fullPage: true });

  for (const [r, n] of [['roc', '12-binary-roc'], ['multi', '13-multi'], ['merge', '14-merge']]) { await page.goto(base + '#/metrics/' + r); await page.reload(); await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOT, n + '.png'), fullPage: true }); }

  // 手機與平板
  for (const [name, w, h] of [['phone', 375, 800], ['tablet', 768, 1024]]) {
    const c2 = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: name === 'phone' }); const p2 = await c2.newPage(); const e2 = []; p2.on('pageerror', (e) => e2.push(e.message));
    await p2.goto(base);
    await t(`${name}（${w}px）：各分頁無橫向捲動、無錯誤`, async () => {
      const routes = ['#/metrics/confusion', '#/metrics/trap', '#/metrics/research', '#/metrics/roc', '#/metrics/multi', '#/metrics/merge', '#/metrics/quiz-binary', '#/metrics/quiz-multi', '#/model/binary', '#/model/multi', '#/model/yolo', '#/model/hier', '#/model/compare'];
      for (const r of routes) { await p2.goto(base + r); await p2.waitForTimeout(150); const o = await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ok(o <= 1, `${r} 橫向溢出 ${o}px`); }
      eq(e2.length, 0, e2.join(';'));
    });
    await t(`${name}：觸控操作滑桿與按鈕尺寸 ≥ 40px`, async () => {
      await p2.goto(base + '#/metrics/confusion'); const sm = await p2.evaluate(() => [...document.querySelectorAll('button, .chip, .btn, [role=tab]')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 38).map((b) => b.textContent.trim().slice(0, 12)));
      eq(sm.length, 0, '過小按鈕: ' + sm.join(','));
    });
    await t(`${name}：4×4 混淆矩陣可輸入、不橫向溢出、輸入框 ≥ 44px；Quiz 可完成作答`, async () => {
      await p2.goto(base + '#/metrics/multi'); await p2.reload(); await p2.waitForSelector('.mx'); const k = 4;
      const sz = await p2.evaluate(() => { const c = document.querySelector('.mx .mx-cell').getBoundingClientRect(); return [c.width, c.height, document.documentElement.scrollWidth - document.documentElement.clientWidth]; });
      ok(sz[0] >= 44 && sz[1] >= 44, '格子太小 ' + sz); ok(sz[2] <= 1, '橫向溢出 ' + sz[2]);
      const last = p2.locator('.mx .mx-cell').nth(k * k - 1); await last.scrollIntoViewIfNeeded(); await last.tap(); await last.fill('99'); eq(await last.inputValue(), '99'); ok((await p2.locator('#mc-acc').innerText()) !== '82.0%', '手機上輸入後重算');
      await p2.screenshot({ path: path.join(SHOT, `13-${name}-multi4x4.png`), fullPage: true });
      await p2.goto(base + '#/metrics/merge'); await p2.reload(); await p2.waitForSelector('.hr-label'); ok((await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1, '合併頁溢出');
      await p2.goto(base + '#/metrics/quiz-binary'); await p2.reload(); await p2.locator('#quiz-binary .quiz-start').tap(); await p2.waitForSelector('#quiz-binary .qcard'); ok((await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1, '測驗頁溢出');
      const q = await p2.evaluate(() => JSON.parse(JSON.stringify(document.querySelector('#quiz-binary').__quiz.qs[0]))); if (q.kind === 'num') await p2.locator('#quiz-binary .qinput').fill(q.unit === 'count' ? String(q.answer) : q.answer.toFixed(q.decimals)); else await p2.locator('#quiz-binary label.opt').nth(q.answerIndex).tap();
      await p2.locator('#quiz-binary .quiz-submit').tap(); await p2.locator('#quiz-binary .quiz-feedback.right').waitFor(); await p2.screenshot({ path: path.join(SHOT, `15-${name}-quiz.png`), fullPage: true });
    });
    await t(`${name}：ROC 頁滑桿可觸控操作`, async () => {
      await p2.goto(base + '#/metrics/roc'); await p2.reload(); await p2.waitForSelector('#roc-pt'); await p2.locator('#thr').fill('0.3'); eq(await p2.locator('#thr-out').innerText(), '0.30'); await p2.screenshot({ path: path.join(SHOT, `12-${name}-roc.png`), fullPage: true });
    });
    await p2.goto(base + '#/metrics/confusion'); await p2.waitForSelector('.metric'); await p2.screenshot({ path: path.join(SHOT, `10-${name}-metrics.png`), fullPage: true });
    await p2.goto(base + '#/model/hier'); await p2.waitForSelector('#hier-mode'); await p2.click('#hier-mode-oral'); await p2.waitForSelector('svg.arch'); await p2.screenshot({ path: path.join(SHOT, `11-${name}-hier.png`), fullPage: true });
    if (name === 'phone') { await p2.goto(base + '#/model/compare'); await p2.waitForSelector('.compare'); const cols = await p2.locator('.compare').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length); await t('手機：綜合比較垂直排列', async () => eq(cols, 1)); }
    await c2.close();
  }

  // 離線：Service Worker（http）與 file://
  await t('離線展示：Service Worker 快取後，斷網重新整理仍可操作', async () => {
    const c3 = await browser.newContext(); const p3 = await c3.newPage(); await p3.goto(base); await p3.waitForSelector('.metric');
    await p3.evaluate(() => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('SW 註冊逾時')), 10000))])); await p3.reload(); await p3.waitForTimeout(500);
    ok(await p3.evaluate(() => !!navigator.serviceWorker.controller), 'SW 未接管'); await c3.setOffline(true); await p3.reload(); await p3.waitForSelector('.metric');
    await p3.locator('.cell.tp input.num').fill('20'); eq(await p3.locator('.metric', { hasText: 'Recall' }).locator('.val').first().innerText(), '95.2%'); await p3.goto(base + '#/model/hier'); await p3.waitForSelector('#live-hier'); await p3.goto(base + '#/metrics/multi'); await p3.reload(); await p3.waitForSelector('.mx'); await p3.goto(base + '#/metrics/roc'); await p3.reload(); await p3.waitForSelector('#roc-pt'); await c3.close();
  });
  await t('本機備份：直接以 file:// 開啟 dist/index.html 可運作', async () => {
    const c4 = await browser.newContext(); const p4 = await c4.newPage(); const e4 = []; p4.on('pageerror', (e) => e4.push(e.message));
    await p4.goto('file://' + path.join(DIST, 'index.html')); await p4.waitForSelector('.metric'); eq(await p4.locator('.metric', { hasText: 'Recall' }).locator('.val').first().innerText(), '90.0%'); await p4.click('#main-tab-model'); await p4.waitForSelector('#live-binary'); await p4.waitForSelector('#live-samples-none'); { const tx = await p4.locator('#live-samples-none').innerText(); ok(tx.includes('localhost') && tx.includes('啟動-本機伺服器') && !tx.includes('目前尚未提供'), 'file:// 範例區說明：' + tx); } eq(e4.length, 0, e4.join()); await c4.close();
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
