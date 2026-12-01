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
      var b = el('button', { type: 'button', role: 'tab', id: opts.prefix + '-tab-' + it.id, 'aria-selected': 'false', tabindex: '-1', 'aria-controls': opts.panelId },
        it.sub ? [el('b', {}, it.label), el('span', {}, it.sub)] : it.label);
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

  function pct(x, d) { return Metrics.fmtPct(x, d); }
  function simBadge() { return el('span', { class: 'badge sim', title: PG.TEXT.simNote }, '◇ ', PG.TEXT.simBadge); }

  PG.ui = { details: details, el: el, esc: esc, tabs: tabs, toast: toast, pct: pct, simBadge: simBadge };
})();
