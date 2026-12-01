/* Part 1 › 多類別分類：3×3／4×4 混淆矩陣、逐類別 One-vs-Rest、Macro／Micro／Weighted、合併為二元 */
(function () {
  var el = PG.ui.el, pct = function (x) { return Metrics.fmtPct(x, 1); };
  var KEY_NAMES = { precision: 'Precision 精確率', recall: 'Recall 召回率', specificity: 'Specificity 特異度', f1: 'F1-score' };
  var KEY_SHORT = { precision: 'Precision', recall: 'Recall', specificity: 'Specificity', f1: 'F1' };
  var mc; // 共用狀態：多類別矩陣與「高風險」分組（多類別與合併面板共用）

  function loadScenario(id) {
    var s = PG.MULTI_SCENARIOS.filter(function (x) { return x.id === id; })[0] || PG.MULTI_SCENARIOS[0];
    mc = { id: s.id, custom: !!s.custom, desc: s.desc, names: s.names.slice(), m: s.m.map(function (r) { return r.slice(); }), high: s.names.map(function (_, i) { return s.highRisk.indexOf(i) >= 0; }) };
  }
  function reset() { loadScenario('oral4'); }
  reset();

  function matches(s) { return s.m.length === mc.m.length && s.m.every(function (r, i) { return r.every(function (v, j) { return v === mc.m[i][j]; }); }); }
  function nm(i) { return mc.names[i] || ('類別 ' + (i + 1)); }
  function fmt(n) { return n.toLocaleString('en-US'); }

  /* ---------- 可編輯的 k×k 矩陣（手機 4×4 可操作） ---------- */
  function matrixEditor(onChange, opts) {
    opts = opts || {};
    var k = mc.m.length, err = el('div', { class: 'field-error', 'aria-live': 'polite' }), rowNames = [], cells = [];
    var grid = el('div', { class: 'mx', style: '--k:' + k, role: 'group', 'aria-label': k + '×' + k + ' 混淆矩陣：列為實際類別、欄為預測類別' });
    grid.append(el('div', { class: 'mx-corner' }, el('span', {}, '實際 ↓'), el('span', {}, '預測 →')));
    for (var j = 0; j < k; j++) (function (j) {
      var ni = el('input', { type: 'text', class: 'mx-name', value: mc.names[j], maxlength: '12', 'aria-label': '第 ' + (j + 1) + ' 類的名稱（可修改）' });
      ni.addEventListener('input', function () { mc.names[j] = ni.value.trim() || ('類別 ' + (j + 1)); rowNames[j].textContent = nm(j); onChange('names'); });
      grid.append(ni);
    })(j);
    for (var i = 0; i < k; i++) {
      var rn = el('div', { class: 'mx-rowname' }, nm(i)); rowNames.push(rn); grid.append(rn); cells[i] = [];
      for (var jj = 0; jj < k; jj++) (function (i, j) {
        var inp = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', class: 'num mx-cell', value: mc.m[i][j], 'aria-label': '實際為' + nm(i) + '、預測為' + nm(j) + '的人數' });
        inp.addEventListener('input', function () {
          var r = Metrics.parseCount(inp.value);
          if (!r.ok) { inp.setAttribute('aria-invalid', 'true'); err.textContent = r.error; return; }
          inp.removeAttribute('aria-invalid'); err.textContent = ''; mc.m[i][j] = r.value; onChange('values');
        });
        inp.addEventListener('blur', function () { if (inp.getAttribute('aria-invalid')) { inp.value = mc.m[i][j]; inp.removeAttribute('aria-invalid'); err.textContent = '輸入無效，已還原為上一個有效值 ' + mc.m[i][j]; } });
        cells[i][j] = inp; grid.append(inp);
      })(i, jj);
    }
    function restyle() {
      for (var i = 0; i < k; i++) for (var j = 0; j < k; j++) cells[i][j].className = 'num mx-cell ' + (opts.cellClass ? opts.cellClass(i, j) : (i === j ? 'diag' : ''));
    }
    restyle();
    return { el: el('div', {}, el('div', { class: 'mx-scroll' }, grid), err), restyle: restyle };
  }

  function scenarioChips(onPick) {
    var box = el('div', { class: 'chips', role: 'group', 'aria-label': '多類別預設情境' });
    PG.MULTI_SCENARIOS.forEach(function (s) {
      box.append(el('button', { type: 'button', class: 'chip', 'aria-pressed': mc.id === s.id, onclick: function () { loadScenario(s.id); onPick(); } }, s.name));
    });
    return box;
  }

  /* ---------- 結果：整體、逐類別、三種平均 ---------- */
  function perClassTable(sm) {
    var head = ['類別', '實際人數', 'TP', 'FN', 'FP', 'TN', 'Precision', 'Recall', 'Specificity', 'F1'];
    var t = el('table', { class: 'ctable' }, el('caption', { class: 'sr-only' }, '各類別 One-vs-Rest 統計與指標'),
      el('thead', {}, el('tr', {}, head.map(function (h) { return el('th', { scope: 'col' }, h); }))));
    var tb = el('tbody', {});
    sm.perClass.forEach(function (c, i) {
      var cell = function (v) { return v === null ? el('td', { class: 'na', title: '分母為 0，無法計算' }, 'N/A') : el('td', {}, pct(v)); };
      tb.append(el('tr', {}, el('th', { scope: 'row' }, nm(i)), el('td', {}, fmt(c.support)), el('td', { class: 'c-tp' }, fmt(c.tp)), el('td', { class: 'c-fn' }, fmt(c.fn)), el('td', { class: 'c-fp' }, fmt(c.fp)), el('td', { class: 'c-tn' }, fmt(c.tn)),
        cell(c.precision), cell(c.recall), cell(c.specificity), cell(c.f1)));
    });
    t.append(tb); return el('div', { class: 'table-scroll' }, t);
  }

  function excludedNote(list, key) {
    if (!list.length) return '';
    var why = { precision: '從未被預測', recall: '實際人數為 0', specificity: '沒有其他類別的人', f1: '實際人數為 0 且從未被預測' }[key];
    return '（排除 ' + list.map(nm).join('、') + '：' + why + '，' + KEY_SHORT[key] + ' 無定義）';
  }

  function avgCard(kind, sm) {
    var A = sm.averages, pc = sm.perClass, k = pc.length, titles = { macro: 'Macro 宏平均', micro: 'Micro 微平均', weighted: 'Weighted 加權平均' };
    var plain = {
      macro: '每個類別「一人一票」：先算出各類別自己的指標，再直接取算術平均。少數類別表現差，會明顯拉低 Macro。',
      micro: '把所有類別的 TP、FP、FN 先加總成一大池，再算一次指標。人數多的類別影響較大。單標籤多類別分類中，Micro Precision、Recall、F1 都等於 Overall Accuracy。',
      weighted: '像 Macro，但依各類別「實際人數」加權：人數越多的類別，影響越大。Weighted Recall 恆等於 Overall Accuracy。'
    }[kind];
    var tbl = el('table', { class: 'ctable avg' }, el('tbody', {}, Metrics_keys().map(function (key) {
      var v = kind === 'micro' ? A.micro[key] : A[kind][key].value;
      return el('tr', {}, el('th', { scope: 'row' }, KEY_NAMES[key]), el('td', { class: v === null ? 'na' : 'big' }, pct(v)));
    })));
    var lines = Metrics_keys().map(function (key) {
      var f, sub;
      if (kind === 'macro') {
        var used = pc.filter(function (c) { return c[key] !== null; });
        f = 'Macro ' + KEY_SHORT[key] + ' = (' + KEY_SHORT[key] + '₁ + … + ' + KEY_SHORT[key] + 'ₖ) / k';
        sub = used.length ? '(' + used.map(function (c) { return pct(c[key]); }).join(' + ') + ') / ' + used.length + ' = ' + pct(A.macro[key].value) + ' ' + excludedNote(A.macro[key].excluded, key) : '沒有任何類別有定義 → N/A';
      } else if (kind === 'weighted') {
        var u = pc.filter(function (c) { return c[key] !== null; }), w = A.weighted[key].weightTotal;
        f = 'Weighted ' + KEY_SHORT[key] + ' = Σ(實際人數ᵢ × ' + KEY_SHORT[key] + 'ᵢ) / Σ實際人數ᵢ';
        sub = w > 0 ? '(' + u.map(function (c) { return c.support + '×' + pct(c[key]); }).join(' + ') + ') / ' + w + ' = ' + pct(A.weighted[key].value) + ' ' + excludedNote(A.weighted[key].excluded, key) : '總權重為 0 → N/A';
      } else {
        var p = A.micro.pooled, form = { precision: ['ΣTP / (ΣTP + ΣFP)', p.tp + ' / (' + p.tp + ' + ' + p.fp + ')'], recall: ['ΣTP / (ΣTP + ΣFN)', p.tp + ' / (' + p.tp + ' + ' + p.fn + ')'], specificity: ['ΣTN / (ΣTN + ΣFP)', p.tn + ' / (' + p.tn + ' + ' + p.fp + ')'], f1: ['2ΣTP / (2ΣTP + ΣFP + ΣFN)', '2×' + p.tp + ' / (2×' + p.tp + ' + ' + p.fp + ' + ' + p.fn + ')'] }[key];
        f = 'Micro ' + KEY_SHORT[key] + ' = ' + form[0]; sub = form[1] + ' = ' + pct(A.micro[key]);
      }
      return el('div', { class: 'fl' }, el('b', {}, KEY_SHORT[key]), el('code', {}, f), el('code', {}, '代入　' + sub));
    });
    return el('article', { class: 'card avg-card ' + kind, 'aria-label': titles[kind] }, el('h4', {}, titles[kind]), tbl,
      PG.ui.details('公式、代入過程與白話解釋', lines, el('p', {}, plain)));
  }
  function Metrics_keys() { return ['precision', 'recall', 'specificity', 'f1']; }

  function renderResults(host) {
    host.innerHTML = '';
    var err = Mu_validate(); if (err) { host.append(el('div', { class: 'callout bad', role: 'alert' }, err)); return; }
    var sm = Multi.summary(mc.m), k = mc.m.length;
    if (sm.total === 0) { host.append(el('div', { class: 'callout warn' }, '目前所有格子都是 0，沒有資料可計算，所有指標顯示 N/A。')); }
    host.append(
      el('section', { class: 'card', 'aria-label': 'Overall Accuracy' },
        el('div', { class: 'acc-row' }, el('div', {}, el('div', { class: 'muted' }, 'Overall Accuracy 整體準確率'), el('div', { class: 'big-acc', id: 'mc-acc' }, pct(sm.accuracy))),
          el('div', { class: 'muted' }, '全部 ' + fmt(sm.total) + ' 人，分對 ' + fmt(sm.correct) + ' 人（對角線總和），分錯 ' + fmt(sm.total - sm.correct) + ' 人。')),
        PG.ui.details('公式與代入過程', el('code', {}, '公式　Overall Accuracy = 對角線總和 / 全部人數'), el('code', {}, '代入　' + sm.correct + ' / ' + sm.total + (sm.accuracy === null ? ' → 分母為 0（N/A）' : ' = ' + Metrics.fmtPct(sm.accuracy, 2))),
          el('p', {}, '對角線＝「實際類別與預測類別相同」的人。它只回答「整體分對多少」，不會告訴您哪個類別被忽略。'))),
      el('section', { class: 'card', 'aria-label': '各類別 One-vs-Rest 統計' }, el('h3', {}, '各類別 One-vs-Rest 統計與指標'),
        el('p', { class: 'muted' }, '算某一類時，把它當「陽性」、其餘類別合併當「陰性」。'), perClassTable(sm)),
      el('section', { 'aria-label': '三種平均方式' }, el('h3', {}, 'Macro／Micro／Weighted 平均'), el('div', { class: 'avg-grid' }, ['macro', 'micro', 'weighted'].map(function (kd) { return avgCard(kd, sm); }))));
    var mf = sm.averages.macro.f1.value, hm = sm.averages.harmonicOfMacro;
    host.append(el('div', { class: 'callout keep', role: 'note' }, el('b', {}, 'Macro F1 ≠ Macro Precision 與 Macro Recall 的調和平均。'),
      ' Macro F1＝各類別 F1 的算術平均 = ', el('b', {}, pct(mf)), '；若把 Macro Precision（' + pct(sm.averages.macro.precision.value) + '）與 Macro Recall（' + pct(sm.averages.macro.recall.value) + '）再取調和平均，會得到 ', el('b', {}, pct(hm)), '。兩者通常不同，不可混為一談。'));
    host.append(el('section', { class: 'card', 'aria-label': '計算規則' }, PG.ui.details('分母為 0、缺少類別時的計算規則', el('ul', { class: 'plain' }, PG.MULTI_RULES.map(function (r) { return el('li', {}, el('b', {}, r[0] + '：'), r[1]); })))));
  }
  function Mu_validate() { return Multi.validate(mc.m); }

  /* ---------- 多類別主面板 ---------- */
  function buildMulti() {
    var results = el('div', { class: 'stack' }), editorHost = el('div', {}), descP = el('p', { class: 'muted' }), sizeBox = el('div', {});
    function refresh() { renderResults(results); }
    function mountEditor() { var ed = matrixEditor(function () { refresh(); }); editorHost.innerHTML = ''; editorHost.append(ed.el); }
    function rebuildAll() { descP.textContent = mc.desc; mountEditor(); drawSize(); chips.replaceWith((chips = scenarioChips(rebuildAll))); refresh(); }
    var chips = scenarioChips(rebuildAll);
    function drawSize() {
      sizeBox.innerHTML = '';
      if (!mc.custom) return;
      sizeBox.append(el('div', { class: 'seg', role: 'group', 'aria-label': '矩陣大小' }, [3, 4].map(function (n) {
        return el('button', { type: 'button', 'aria-pressed': mc.m.length === n, onclick: function () { resize(n); } }, n + '×' + n);
      })));
    }
    function resize(n) {
      var old = mc.m.length; if (n === old) return;
      mc.m = Array.from({ length: n }, function (_, i) { return Array.from({ length: n }, function (_, j) { return (i < old && j < old) ? mc.m[i][j] : (i === j ? 10 : 0); }); });
      while (mc.names.length < n) mc.names.push('類別 ' + String.fromCharCode(65 + mc.names.length));
      mc.names = mc.names.slice(0, Math.max(n, 3)); mc.high = Array.from({ length: n }, function (_, i) { return !!mc.high[i]; });
      rebuildAll();
    }
    var root = el('div', { class: 'stack' },
      el('div', { class: 'intro' }, el('b', {}, '怎麼玩？'), el('ol', {}, el('li', {}, '選一個預設情境，或選「自訂」改類別名稱與數值。'), el('li', {}, '列＝實際類別，欄＝模型預測的類別；對角線是分對的人。'), el('li', {}, '往下看每一類的指標，以及 Macro、Micro、Weighted 三種平均有什麼不同。'))),
      el('section', { class: 'card', 'aria-labelledby': 'h-mx' }, el('h3', { id: 'h-mx' }, '多類別混淆矩陣', ' ', PG.ui.simBadge()), chips, descP, sizeBox, editorHost),
      results);
    descP.textContent = mc.desc; mountEditor(); drawSize(); refresh();
    return root;
  }

  /* ---------- 合併為二元：高風險篩檢 ---------- */
  function buildMerge() {
    var out = el('div', { class: 'stack' }), editorHost = el('div', {}), groupBox = el('div', {}), ed, chips;
    function blockClass(i, j) { var a = mc.high[i], p = mc.high[j]; return 'blk-' + (a && p ? 'tp' : a && !p ? 'fn' : !a && p ? 'fp' : 'tn'); }
    function mountEditor() { ed = matrixEditor(function () { render(); }, { cellClass: blockClass }); editorHost.innerHTML = ''; editorHost.append(ed.el); }
    function drawGroups() {
      groupBox.innerHTML = '';
      groupBox.append(el('fieldset', { class: 'groups-fs' }, el('legend', {}, '哪些類別要合併為「高風險」？'),
        mc.m.map(function (_, i) {
          var cb = el('input', { type: 'checkbox', id: 'hr-' + i, checked: !!mc.high[i] });
          cb.addEventListener('change', function () { mc.high[i] = cb.checked; ed.restyle(); render(); });
          return el('label', { class: 'hr-label', for: 'hr-' + i }, cb, ' ', nm(i), el('span', { class: 'muted' }, mc.high[i] ? '' : ''));
        })));
    }
    function render() {
      out.innerHTML = '';
      var err = Mu_validate(); if (err) { out.append(el('div', { class: 'callout bad', role: 'alert' }, err)); return; }
      var pos = mc.m.map(function (_, i) { return i; }).filter(function (i) { return mc.high[i]; }), negN = mc.m.length - pos.length;
      if (pos.length === 0 || negN === 0) { out.append(el('div', { class: 'callout warn', role: 'alert' }, '請至少勾選 1 個「高風險」類別，並保留至少 1 個「非高風險」類別，才能合併為二元分類。')); return; }
      var b = Multi.mergeToBinary(mc.m, pos), c = b.cm, bm = Metrics.binaryMetrics(c), sm = Multi.summary(mc.m);
      var names = function (idx) { return idx.map(nm).join('、'); };
      var neg = mc.m.map(function (_, i) { return i; }).filter(function (i) { return !mc.high[i]; });
      var mini = el('div', { class: 'mini-cm', role: 'group', 'aria-label': '合併後 2×2 混淆矩陣' }, [['tp', 'TP 高風險被抓到'], ['fn', 'FN 高風險被漏判'], ['fp', 'FP 非高風險被誤報'], ['tn', 'TN 非高風險被排除']].map(function (x) {
        return el('div', { class: 'cell ' + x[0] }, el('div', { class: 'tag' }, x[1]), el('div', { class: 'n' }, fmt(c[x[0]])));
      }));
      var cards = [['recall', 'Recall 召回率（高風險）'], ['precision', 'Precision 精確率（高風險）'], ['accuracy', 'Accuracy 準確率（篩檢）'], ['f1', 'F1-score（高風險）']].map(function (x) {
        var cd = Metrics.metricCards(c).filter(function (y) { return y.key === x[0]; })[0];
        return el('article', { class: 'metric', 'aria-label': x[1] }, el('div', { class: 'zh' }, x[1]), el('div', { class: 'val' + (cd.na ? ' na' : ''), id: 'mg-' + x[0] }, cd.display),
          PG.ui.details('公式與代入', el('code', {}, '公式　' + cd.formula), el('code', {}, '代入　' + cd.substitution)));
      });
      out.append(
        el('section', { class: 'card', 'aria-label': '合併結果' }, el('h3', {}, '合併後的 2×2 混淆矩陣', ' ', PG.ui.simBadge()),
          el('p', { class: 'muted' }, '高風險群：', el('b', {}, names(pos)), '　非高風險群：', el('b', {}, names(neg))), mini),
        el('section', { 'aria-label': '合併後指標' }, el('div', { class: 'metrics' }, cards)),
        el('section', { class: 'card', 'aria-label': '四類錯誤與篩檢錯誤' }, el('h3', {}, '四類分類錯誤 ≠ 高風險篩檢錯誤'),
          el('div', { class: 'kv' }, el('span', {}, '四類 Overall Accuracy'), el('b', { id: 'mg-acc4' }, pct(sm.accuracy)), el('span', {}, '合併後篩檢 Accuracy'), el('b', { id: 'mg-acc2' }, pct(bm.accuracy)),
            el('span', {}, '四類分類錯誤人數'), el('b', { id: 'mg-err4' }, fmt(b.multiErrors) + ' 人'), el('span', {}, '其中錯在同一群內（篩檢上仍正確）'), el('b', { id: 'mg-hidden' }, fmt(b.hiddenErrors) + ' 人'),
            el('span', {}, '真正的篩檢錯誤（FN + FP）'), el('b', { id: 'mg-err2' }, fmt(b.screeningErrors) + ' 人')),
          el('div', { class: 'callout keep' }, '四類分類共錯 ' + fmt(b.multiErrors) + ' 人，但其中 ' + fmt(b.hiddenErrors) + ' 人是在同一群內互相判錯（例如「口腔癌」判成「OPMD」，兩者都屬高風險），對「是否需要轉介複檢」的篩檢決策沒有影響。真正影響篩檢的是跨群的錯誤：漏判 FN = ' + fmt(c.fn) + ' 人、誤報 FP = ' + fmt(c.fp) + ' 人。所以評估高風險篩檢時，應該合併後另外計算 Recall，而不是只看四類 Accuracy。'),
          el('p', { class: 'muted' }, '（四類錯誤 ' + b.multiErrors + ' ＝ 同群內 ' + b.withinGroupErrors + ' ＋ 跨群 ' + b.crossGroupErrors + '；跨群＝FN＋FP＝' + b.screeningErrors + '。）')));
    }
    var chipsHost = el('div', {});
    function drawChips() { chipsHost.innerHTML = ''; chipsHost.append(scenarioChips(function () { mountEditor(); drawGroups(); render(); drawChips(); })); }
    var root = el('div', { class: 'stack' },
      el('div', { class: 'intro' }, el('b', {}, '怎麼玩？'), el('ol', {}, el('li', {}, '預設把「OPMD」與「口腔癌」合併為高風險，「正常」與「良性」合併為非高風險。'), el('li', {}, '勾選或取消類別，或直接修改矩陣數值。'), el('li', {}, '矩陣的顏色對應合併後 2×2 的 TP／FN／FP／TN；下方即時重算。'))),
      el('section', { class: 'card', 'aria-labelledby': 'h-mg' }, el('h3', { id: 'h-mg' }, '將多類別合併為二元分類（高風險篩檢）', ' ', PG.ui.simBadge()), chipsHost, groupBox,
        el('div', { class: 'legend-row' }, el('span', { class: 'lg lg-tp' }, '高風險→高風險 (TP)'), el('span', { class: 'lg lg-fn' }, '高風險→非高風險 (FN)'), el('span', { class: 'lg lg-fp' }, '非高風險→高風險 (FP)'), el('span', { class: 'lg lg-tn' }, '非高風險→非高風險 (TN)')), editorHost),
      out);
    mountEditor(); drawGroups(); drawChips(); render();
    return root;
  }

  PG.t1multi = { buildMulti: buildMulti, buildMerge: buildMerge, reset: reset };
})();
