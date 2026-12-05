/* 應用程式外殼：主分頁、主題、全螢幕、重設、網址 hash 路由 */
(function () {
  var el = PG.ui.el;
  var TABS = [
    { id: 'metrics', label: 'Part 1　AI Metrics Lab', sub: 'AI 評估指標實驗室', mLabel: 'Part 1', mSub: '評估指標', mod: 'tab1', def: 'confusion' },
    { id: 'model', label: 'Part 2　AI Model Playground', sub: 'AI 模型比較實驗室', mLabel: 'Part 2', mSub: '模型比較', mod: 'tab2', def: 'binary' }
  ];
  var app = document.getElementById('app'), cur = TABS[0], curSub = null;

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  function parseHash() {
    var m = (location.hash || '').replace(/^#\/?/, '').split('/');
    var t = TABS.filter(function (x) { return x.id === m[0]; })[0] || TABS[0];
    return { tab: t, sub: m[1] || t.def };
  }
  function setHash(tab, sub) { try { history.replaceState(null, '', '#/' + tab.id + '/' + sub); } catch (e) { /* file:// 某些瀏覽器不允許 */ } }

  var mainTabs = PG.ui.tabs(TABS.map(function (t) { return { id: t.id, label: t.label, sub: t.sub, mLabel: t.mLabel, mSub: t.mSub }; }),
    { class: 'main-tabs', label: '主要分頁', prefix: 'main', panelId: 'app', onSelect: function (id) { go(id, null); } });
  var bar = document.getElementById('mainTabs'); bar.replaceWith(mainTabs.el); mainTabs.el.id = 'mainTabs';

  function go(tabId, sub) {
    if (cur && cur.mod === 'tab2' && tabId !== 'model' && PG.tab2.leave) PG.tab2.leave();   // 離開 Part 2：釋放階層式模型的 Session
    cur = TABS.filter(function (x) { return x.id === tabId; })[0] || TABS[0];
    mainTabs.select(cur.id, false);
    curSub = PG[cur.mod].mount(app, sub || cur.def, function (s) { curSub = s; setHash(cur, s); });
    setHash(cur, curSub);
  }

  function setLbl(btn, long, short) { btn.querySelector('.lbl').textContent = long; btn.querySelector('.lbl-s').textContent = short; }

  /* 簡潔模式：收合公式、隱藏說明、放大數字（適合專題展現場） */
  var btnConcise = document.getElementById('btnConcise');
  function applyConcise(on) {
    PG.concise = on; document.body.classList.toggle('concise', on); btnConcise.setAttribute('aria-pressed', on);
    setLbl(btnConcise, on ? '完整模式' : '簡潔模式', on ? '完整' : '簡潔');
    document.querySelectorAll('details.formula').forEach(function (d) { d.open = !on; });
  }
  applyConcise(store('pg-concise') === '1');
  btnConcise.addEventListener('click', function () { var on = !PG.concise; applyConcise(on); store('pg-concise', on ? '1' : '0'); });

  /* 主題 */
  var btnTheme = document.getElementById('btnTheme');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    btnTheme.setAttribute('aria-pressed', t === 'dark');
    setLbl(btnTheme, t === 'dark' ? '淺色模式' : '深色模式', t === 'dark' ? '淺色' : '深色');
    var mc = document.querySelector('meta[name="theme-color"]'); if (mc) mc.content = t === 'dark' ? '#0b1220' : '#2f55d4';
  }
  var saved = store('pg-theme');
  applyTheme(saved || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  btnTheme.addEventListener('click', function () {
    var t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; applyTheme(t); store('pg-theme', t);
  });

  /* 全螢幕展示模式 */
  var btnFs = document.getElementById('btnFs');
  function fsOn() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function syncFs() { btnFs.setAttribute('aria-pressed', fsOn()); setLbl(btnFs, fsOn() ? '離開全螢幕' : '全螢幕', fsOn() ? '離開' : '全螢幕'); document.body.classList.toggle('presentation', fsOn()); }
  btnFs.addEventListener('click', function () {
    var d = document.documentElement;
    try {
      if (fsOn()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else if (d.requestFullscreen) d.requestFullscreen().catch(function () { PG.ui.toast('此瀏覽器不允許全螢幕，請改用瀏覽器選單的全螢幕功能'); });
      else if (d.webkitRequestFullscreen) d.webkitRequestFullscreen();
      else PG.ui.toast('此裝置的瀏覽器不支援全螢幕（iPhone 可將網頁加入主畫面使用）');
    } catch (e) { PG.ui.toast('無法進入全螢幕'); }
  });
  document.addEventListener('fullscreenchange', syncFs); document.addEventListener('webkitfullscreenchange', syncFs);

  /* 一鍵重設（目前分頁） */
  document.getElementById('btnReset').addEventListener('click', function () {
    go(cur.id, curSub || cur.def); PG.ui.toast('已將「' + cur.sub + '」還原為預設值');
  });

  window.addEventListener('hashchange', function () { var h = parseHash(); if (h.tab.id !== cur.id || h.sub !== curSub) go(h.tab.id, h.sub); });

  /* Service Worker：支援離線（僅 http/https） */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* 離線功能為加分項，失敗不影響使用 */ }); });
  }

  var h = parseHash(); go(h.tab.id, h.sub);
})();
