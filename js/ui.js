/* 共用 UI 小工具 */
window.PG = window.PG || {};
(function () {
  function el(tag, props) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, '');
      else n.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) append(n, arguments[i]);
    return n;
  }
  function append(n, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { append(n, x); });
    else n.append(c.nodeType ? c : document.createTextNode(c));
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /** 可鍵盤操作的 Tabs（左右鍵、Home、End）。items: [{id,label,sub?}] */
  function tabs(items, opts) {
    var bar = el('div', { class: opts.class || 'sub-tabs', role: 'tablist', 'aria-label': opts.label });
    var btns = {};
    items.forEach(function (it) {
      // 手機版可使用較短的 mLabel／mSub（桌面顯示完整文字）
      var dual = function (a, m) { return m === undefined ? a : [el('span', { class: 't-d' }, a), el('span', { class: 't-m' }, m)]; };
      var b = el('button', { type: 'button', role: 'tab', id: opts.prefix + '-tab-' + it.id, 'aria-selected': 'false', tabindex: '-1', 'aria-controls': opts.panelId },
        it.sub ? [el('b', {}, dual(it.label, it.mLabel)), el('span', {}, dual(it.sub, it.mSub))] : dual(it.label, it.mLabel));
      b.addEventListener('click', function () { select(it.id, true); });
      b.addEventListener('keydown', function (e) {
        var i = items.findIndex(function (x) { return x.id === it.id; }), j = -1;
        if (e.key === 'ArrowRight') j = (i + 1) % items.length;
        else if (e.key === 'ArrowLeft') j = (i - 1 + items.length) % items.length;
        else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = items.length - 1;
        if (j >= 0) { e.preventDefault(); select(items[j].id, true); btns[items[j].id].focus(); }
      });
      btns[it.id] = b; bar.append(b);
    });
    function select(id, notify) {
      if (!btns[id]) id = items[0].id;
      items.forEach(function (it) { var on = it.id === id; btns[it.id].setAttribute('aria-selected', on); btns[it.id].tabIndex = on ? 0 : -1; });
      if (notify) opts.onSelect(id);
      return id;
    }
    return { el: bar, select: select };
  }

  function toast(msg) {
    var old = document.querySelector('.toast'); if (old) old.remove();
    var t = el('div', { class: 'toast', role: 'status' }, msg); document.body.append(t);
    setTimeout(function () { t.remove(); }, 2600);
  }

  /** 可展開／收合的詳細內容（簡潔模式下預設收合） */
  function details(label) {
    var d = el('details', { class: 'formula' }); if (!PG.concise) d.open = true;
    d.append(el('summary', {}, label));
    for (var i = 1; i < arguments.length; i++) append(d, arguments[i]);
    return d;
  }

  /** 手機版：把「怎麼玩？」說明收合成可展開的區塊，讓互動區更靠近畫面上方 */
  function compactIntros(root) {
    if (!window.matchMedia || !matchMedia('(max-width: 640px)').matches) return;
    root.querySelectorAll('div.intro').forEach(function (d) {
      var det = el('details', { class: 'intro' }), sum = el('summary', {}, '怎麼玩？（點開看步驟）');
      det.append(sum); Array.prototype.slice.call(d.childNodes, 1).forEach(function (n) { det.append(n); }); d.replaceWith(det);
    });
  }

  function pct(x, d) { return Metrics.fmtPct(x, d); }
  function simBadge() { return el('span', { class: 'badge sim', title: PG.TEXT.simNote }, '◇ ', PG.TEXT.simBadge); }

  /** 標題列狀態標籤：依目前畫面的內容性質切換（真實模型推論／教學模擬／正式研究成果） */
  var MODES = {
    live: { en: 'Live Inference｜', zh: '真實模型推論', title: '真實模型推論：Himmel／Mochi ResNet18 模型在您的瀏覽器內執行，影像不會上傳或儲存' },
    sim: { en: 'Simulation Mode｜', zh: '教學模擬', title: '互動教學模擬模式：本區的數值是預先設定的示範資料，不是模型推論結果' },
    research: { en: 'Research Results｜', zh: '正式研究成果', title: '正式研究成果：本區的數據來自本研究的正式成果報告' }
  };
  function setMode(m) {
    var p = document.getElementById('modePill'), d = MODES[m]; if (!p || !d) return;
    p.setAttribute('data-mode', m); p.title = d.title;
    document.getElementById('modeEn').textContent = d.en; document.getElementById('modeZh').textContent = d.zh;
  }

  /** 安全的 append：略過 null／undefined／false，並展開陣列。
   * 原生 Element.append(null) 會把 null 轉成「null」文字顯示在畫面上，所以含有條件式（x ? el : null）的子節點一律用這個。 */
  function add(parent) { for (var i = 1; i < arguments.length; i++) append(parent, arguments[i]); return parent; }

  PG.ui = { add: add, setMode: setMode, compactIntros: compactIntros, details: details, el: el, esc: esc, tabs: tabs, toast: toast, pct: pct, simBadge: simBadge };
})();
