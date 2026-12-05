// 視覺版面檢查（不只檢查橫向捲動）：node tests/visual.cjs
// 寬度 320/360/375/390/412/430/768/桌面 × 淺色/深色 × 系統字體 100/125/150/200%（手機寬度）
// 字體放大以「html 字級 × 倍率」模擬（網站以 rem 為單位，近似 Android Chrome 的字體縮放）。
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');

// V3.2：④ 的「原有概念模擬」預設折疊；舊測試要操作它，所以每個 context 都在其出現時自動展開（只影響測試）
const __openSim = () => new MutationObserver(() => { const d = document.getElementById('hier-sim'); if (d && !d.dataset.t) { d.dataset.t = '1'; d.open = true; } }).observe(document, { childList: true, subtree: true });
const __wrap = (b) => { const o = b.newContext.bind(b); b.newContext = async (...a) => { const c = await o(...a); await c.addInitScript(__openSim); return c; }; return b; };
const ROOT = path.join(__dirname, '..'), base = 'file://' + (process.env.VISUAL_DIST ? path.join(process.env.VISUAL_DIST, 'index.html') : path.join(ROOT, 'dist/index.html'));
const WIDTHS = [320, 360, 375, 390, 412, 430, 768, 1280], SCALES = [1, 1.25, 1.5, 2];
const ROUTES = ['metrics/confusion', 'metrics/research', 'metrics/multi', 'model/binary', 'model/binary+sim', 'model/multi', 'model/multi+sim', 'model/hier', 'model/hier+oral', 'model/hier+sim', 'model/compare'];
const fails = []; let checks = 0;

/* 在頁面內執行：回傳所有版面問題 */
function inspect(isPhone) {
  const out = [], vw = document.documentElement.clientWidth, vh = innerHeight;
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const name = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/)[0] : '')) + '「' + (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 18) + '」';
  // 1. 頁面橫向溢出
  if (document.documentElement.scrollWidth - vw > 1) out.push('頁面橫向溢出 ' + (document.documentElement.scrollWidth - vw) + 'px');
  // 2. 文字是否超出按鈕／標籤／卡片容器
  const sel = 'button, [role=tab], .btn, .chip, .badge, .mode-pill, .stat, .stat *, .lg, .qtag, summary, h1, h2, h3, h4, .brand small';
  document.querySelectorAll(sel).forEach((e) => {
    if (!vis(e) || e.closest('.picker, .sub-tabs, .table-scroll, .mx-scroll, svg')) return;
    const r = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e);
    for (const cr of g.getClientRects()) {
      if (cr.width === 0 || cr.height === 0) continue;
      if (cr.left < r.left - 1.5 || cr.right > r.right + 1.5 || cr.top < r.top - 1.5 || cr.bottom > r.bottom + 1.5) { out.push('文字超出容器 ' + name(e)); break; }
    }
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push('內容寬度溢出 ' + name(e));
  });
  // 3. 被裁切的 overflow 容器（排除刻意的捲動區）
  document.querySelectorAll('body *').forEach((e) => {
    if (!vis(e) || e.classList.contains('sr-only') || e.closest('.picker, .sub-tabs, .table-scroll, .mx-scroll, svg, .imgbox, .dots, .upload-btn')) return;
    const cs = getComputedStyle(e); if (!/(hidden|clip)/.test(cs.overflowX + cs.overflowY)) return;
    if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) out.push('overflow 裁切 ' + name(e));
  });
  // 4. 主分頁、區域導覽：標題與副標題不重疊、不超出按鈕
  document.querySelectorAll('.main-tabs [role=tab], .region-nav [role=tab]').forEach((t) => {
    const kids = [...t.children].filter(vis), tr = t.getBoundingClientRect();
    kids.forEach((k) => { const r = k.getBoundingClientRect(); if (r.bottom > tr.bottom + 1 || r.right > tr.right + 1 || r.left < tr.left - 1 || r.top < tr.top - 1) out.push('分頁子元素超出按鈕 ' + name(t)); });
    for (let i = 1; i < kids.length; i++) if (kids[i].getBoundingClientRect().top < kids[i - 1].getBoundingClientRect().bottom - 1) out.push('分頁標題與副標題重疊 ' + name(t));
  });
  const h1 = document.querySelector('.brand h1'), sm = document.querySelector('.brand small');
  if (h1 && sm && vis(h1) && vis(sm) && sm.getBoundingClientRect().top < h1.getBoundingClientRect().bottom - 1) out.push('站名與副標重疊');
  // 5. 工具列：不落單（每列按鈕數相同）
  const tb = [...document.querySelectorAll('.tool-btns .btn')].filter(vis);
  if (tb.length === 4) {
    const rows = {}; tb.forEach((b) => { const k = Math.round(b.getBoundingClientRect().top / 4); rows[k] = (rows[k] || 0) + 1; });
    const c = Object.values(rows); if (new Set(c).size > 1) out.push('工具列有落單按鈕：每列 ' + c.join('/'));
    if (isPhone && c.length > 2) out.push('工具列超過 2 列');
    tb.forEach((b) => { const r = b.getBoundingClientRect(); if (r.height < 40 || r.width < 40) out.push('工具列按鈕觸控區過小 ' + Math.round(r.width) + '×' + Math.round(r.height)); });
  }
  // 6. 主分頁並排（手機）；觸控區
  if (isPhone) {
    const tabs = [...document.querySelectorAll('.main-tabs [role=tab]')]; if (tabs.length === 2 && vw > 300) { /* 極窄＋大字時允許直排 */ }
    document.querySelectorAll('button, [role=tab], .chip').forEach((b) => { if (!vis(b) || b.closest('.picker, .dots, svg')) return; const r = b.getBoundingClientRect(); if (r.height < 38 || r.width < 30) out.push('觸控區過小 ' + name(b) + ' ' + Math.round(r.width) + '×' + Math.round(r.height)); });
  }
  // 7. 研究成果數字完整
  document.querySelectorAll('.stat .num-big').forEach((n) => { const s = n.closest('.stat').getBoundingClientRect(), r = n.getBoundingClientRect(); if (r.right > s.right + 1 || n.scrollWidth > n.clientWidth + 1) out.push('數字被裁切 ' + name(n)); });
  return out;
}
function metrics() {
  const hd = document.querySelector('.site-header').getBoundingClientRect(), vh = innerHeight;
  const first = document.querySelector('.cell input.num, .mx input.mx-cell, #sl-p1, #thr');
  return { headerBottom: hd.bottom, headerRatio: hd.height / vh, sticky: getComputedStyle(document.querySelector('.site-header')).position, firstInputTop: first ? first.getBoundingClientRect().top + scrollY : null, vh };
}

(async () => {
  const b = __wrap(await chromium.launch());
  for (const w of WIDTHS) {
    const phone = w <= 430, h = phone ? 780 : (w === 768 ? 1024 : 900);
    for (const theme of ['light', 'dark']) {
      const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone });
      const p = await c.newPage(); await p.addInitScript((t) => { try { localStorage.setItem('pg-theme', t); } catch (e) {} }, theme);
      for (const route of ROUTES) {
        await p.goto(base + '#/' + route.replace(/\+(sim|oral)$/, '')); await p.reload(); if (route.endsWith('+sim') || route.endsWith('+oral')) await p.click(route.startsWith('model/binary') ? '#bin-mode-sim' : route.startsWith('model/multi') ? '#multi-mode-sim' : route.endsWith('+oral') ? '#hier-mode-oral' : '#hier-mode-sim'); await p.waitForTimeout(120);
        for (const sc of (phone ? SCALES : [1])) {
          await p.evaluate((s) => { let st = document.getElementById('scale-style'); if (!st) { st = document.createElement('style'); st.id = 'scale-style'; document.head.append(st); } st.textContent = s === 1 ? '' : 'html{font-size:' + 16 * s + 'px !important}'; }, sc);
          await p.waitForTimeout(40);
          const issues = await p.evaluate(inspect, phone), m = await p.evaluate(metrics); checks++;
          const tag = `${w}px/${theme}/x${sc}/${route}`;
          issues.forEach((i) => fails.push(tag + ' ' + i));
          if (phone && m.sticky === 'sticky') fails.push(tag + ' 手機頁首仍為 sticky');
          const maxRatio = sc === 1 ? 0.36 : sc <= 1.25 ? 0.5 : 0.72; // 頁首佔畫面高度上限
          if (phone && m.headerRatio > maxRatio) fails.push(`${tag} 頁首佔據 ${(m.headerRatio * 100).toFixed(0)}% 畫面高度（上限 ${maxRatio * 100}%）`);
          if (phone && sc === 1 && route === 'metrics/confusion' && m.firstInputTop > m.vh * 1.35) fails.push(`${tag} 第一個可操作欄位在 ${Math.round(m.firstInputTop)}px（> 1.35 個畫面高度）`);
          if (phone && sc === 1 && route === 'metrics/confusion' && !global.__rep) { global.__rep = {}; }
          if (phone && sc === 1 && route === 'metrics/confusion') (global.__rep = global.__rep || {})[w + theme] = { header: Math.round(m.headerBottom), firstInput: Math.round(m.firstInputTop) };
        }
      }
      await c.close();
    }
  }
  await b.close();
  if (!process.env.VISUAL_DIST) fs.writeFileSync(path.join(ROOT, 'visual-results.json'), JSON.stringify({ checks, failures: fails, space: global.__rep }, null, 1));
  console.log('頁首底部／第一個互動欄位位置（px，淺色/深色 × 手機寬度）：', JSON.stringify(global.__rep));
  console.log(`視覺檢查 ${checks} 組情境，問題 ${fails.length} 項`); const by = {}; fails.forEach((f) => { const k = f.replace(/^\S+\s/, '').replace(/「.*?」/, '「…」'); (by[k] = by[k] || []).push(f.split(' ')[0]); }); Object.entries(by).slice(0, 40).forEach(([k, v]) => console.log(' ✖', k, '×' + v.length, '例：' + v.slice(0, 3).join(' , ')));
  process.exit(fails.length ? 1 : 0);
})();
