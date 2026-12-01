/* Tab 1：AI Metrics Lab｜AI 評估指標實驗室 */
(function () {
  var el = PG.ui.el, pct = PG.ui.pct;
  var CELLS = [
    { k: 'tp', ico: '✔', title: 'TP 真正例', sub: '實際高風險・預測高風險（正確抓到）' },
    { k: 'fn', ico: '✖', title: 'FN 假負例（漏判）', sub: '實際高風險・預測低風險' },
    { k: 'fp', ico: '!', title: 'FP 假正例（誤報）', sub: '實際低風險・預測高風險' },
    { k: 'tn', ico: '✔', title: 'TN 真負例', sub: '實際低風險・預測低風險（正確排除）' }
  ];
  var GLYPH = { tp: '✓', fn: '✕', fp: '!', tn: '' };
  var DEFAULT_CM = { tp: 9, fn: 1, fp: 50, tn: 940 };
  var PRESETS = [
    { name: '模型 B（經典情境）', v: { tp: 9, fn: 1, fp: 50, tn: 940 } },
    { name: '模型 A：全部判正常', v: { tp: 0, fn: 10, fp: 0, tn: 990 } },
    { name: '完美模型', v: { tp: 10, fn: 0, fp: 0, tn: 990 } },
    { name: '全部判高風險', v: { tp: 10, fn: 0, fp: 990, tn: 0 } },
    { name: '隨機猜測', v: { tp: 250, fn: 250, fp: 250, tn: 250 } }
  ];
  function same(a, b) { return ['tp', 'fn', 'fp', 'tn'].every(function (k) { return a[k] === b[k]; }); }
  function fmt(n) { return n.toLocaleString('en-US'); }

  /* ================= 4.1 + 4.2 混淆矩陣計算器 ================= */
  function buildConfusion() {
    var st = Object.assign({}, DEFAULT_CM);
    var inputs = {}, sliders = {}, errs = {};

    var grid = el('div', { class: 'cm', role: 'group', 'aria-label': '二元混淆矩陣：橫軸為模型預測，縱軸為實際標籤' },
      el('div', { class: 'corner' }, '縱軸：實際\n橫軸：預測'),
      el('div', { class: 'axis' }, '預測：高風險', el('small', {}, 'Predicted Positive')),
      el('div', { class: 'axis' }, '預測：低風險', el('small', {}, 'Predicted Negative')),
      el('div', { class: 'axis' }, '實際：高風險', el('small', {}, 'Actual Positive')),
      cell(CELLS[0]), cell(CELLS[1]),
      el('div', { class: 'axis' }, '實際：低風險', el('small', {}, 'Actual Negative')),
      cell(CELLS[2]), cell(CELLS[3]));
    grid.querySelector('.corner').style.whiteSpace = 'pre-line';

    function cell(c) {
      var inp = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', class: 'num', 'aria-label': c.title + ' 人數（非負整數）', 'aria-describedby': 'err-' + c.k, value: st[c.k] });
      var sl = el('input', { type: 'range', min: 0, max: 1000, step: 1, value: st[c.k], 'aria-label': c.title + ' 滑桿' });
      var er = el('div', { class: 'field-error', id: 'err-' + c.k, 'aria-live': 'polite' });
      inputs[c.k] = inp; sliders[c.k] = sl; errs[c.k] = er;
      inp.addEventListener('input', function () {
        var r = Metrics.parseCount(inp.value);
        if (!r.ok) { inp.setAttribute('aria-invalid', 'true'); er.textContent = r.error; return; }
        inp.removeAttribute('aria-invalid'); er.textContent = ''; st[c.k] = r.value; sync(c.k); update();
      });
      inp.addEventListener('blur', function () {
        if (inp.getAttribute('aria-invalid') === 'true') {
          inp.value = st[c.k]; inp.removeAttribute('aria-invalid');
          er.textContent = '輸入無效，已還原為上一個有效值 ' + st[c.k];
        }
      });
      sl.addEventListener('input', function () {
        st[c.k] = Number(sl.value); inp.value = st[c.k]; inp.removeAttribute('aria-invalid'); er.textContent = ''; update();
      });
      return el('div', { class: 'cell ' + c.k },
        el('div', { class: 'tag' }, el('span', { class: 'ico', 'aria-hidden': 'true' }, c.ico), c.title),
        el('div', { class: 'tag-sub' }, c.sub), inp, sl, er);
    }
    function sync(k) { sliders[k].max = Math.max(1000, st[k]); sliders[k].value = st[k]; }

    var chipBox = el('div', { class: 'chips', role: 'group', 'aria-label': '預設情境' });
    var chipBtns = PRESETS.map(function (p) {
      var b = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: function () { Object.assign(st, p.v); CELLS.forEach(function (c) { inputs[c.k].value = st[c.k]; inputs[c.k].removeAttribute('aria-invalid'); errs[c.k].textContent = ''; sync(c.k); }); update(); } }, p.name);
      chipBox.append(b); return b;
    });

    var summary = el('p', { class: 'muted', 'aria-live': 'polite' });
    var warn = el('div', { 'aria-live': 'polite' });
    var metricsBox = el('div', { class: 'metrics', 'aria-live': 'off' });
    var vizBox = el('div', {});

    function update() {
      var m = Metrics.binaryMetrics(st), pos = st.tp + st.fn, neg = st.fp + st.tn;
      chipBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', same(st, PRESETS[i].v)); });
      summary.textContent = '共 ' + fmt(m.total) + ' 位受檢者：實際高風險 ' + fmt(pos) + ' 人、實際低風險 ' + fmt(neg) + ' 人。';
      warn.innerHTML = '';
      if (m.accuracy !== null && m.recall !== null && m.accuracy >= 0.9 && m.recall < 0.5)
        warn.append(el('div', { class: 'callout bad', role: 'alert' }, el('b', {}, 'Accuracy 陷阱！'), ' Accuracy 看起來高達 ' + pct(m.accuracy) + '，但只找到 ' + pct(m.recall) + ' 的高風險者（漏判 ' + fmt(st.fn) + ' 人）。'));
      else if (m.total === 0)
        warn.append(el('div', { class: 'callout warn' }, '目前所有人數皆為 0，沒有資料可計算，所有指標顯示 N/A。'));
      metricsBox.innerHTML = '';
      Metrics.metricCards(st).forEach(function (c) {
        metricsBox.append(el('article', { class: 'metric', 'aria-label': c.zh + ' ' + c.en },
          el('div', { class: 'zh' }, c.zh), el('div', { class: 'en' }, c.en),
          el('div', { class: 'val' + (c.na ? ' na' : ''), 'aria-label': c.zh + '：' + c.display }, c.display),
          PG.ui.details('公式與代入過程', el('code', {}, '公式　' + c.formula), el('code', {}, '代入　' + c.substitution)),
          c.na ? el('p', { class: 'na-note' }, '分母為 0，這個指標在目前數值下沒有意義，所以顯示 N/A。') : null,
          el('p', {}, c.explain)));
      });
      renderViz();
    }

    function renderViz() {
      var order = ['tp', 'fn', 'fp', 'tn'], counts = order.map(function (k) { return st[k]; });
      var total = counts.reduce(function (a, b) { return a + b; }, 0);
      var a = Metrics.allocateCells(counts, 400);
      vizBox.innerHTML = '';
      if (total === 0) { vizBox.append(el('p', { class: 'muted' }, '目前沒有受檢者可顯示，請在左側輸入人數。')); return; }
      vizBox.append(el('div', { class: 'scale-note' }, a.scaled ? '比例化顯示：每個方格約代表 ' + fmt(a.perCell) + ' 人（總共 ' + fmt(total) + ' 人）。人數不為 0 的類別至少顯示 1 格。' : '每個方格代表 1 位受檢者（共 ' + fmt(total) + ' 人）。'));
      var info = { tp: ['✔ 正確辨識（TP）', '實際高風險，被正確抓出'], fn: ['✖ 漏判（FN）', '實際高風險，卻被判成低風險'], fp: ['! 誤報（FP）', '實際低風險，卻被判成高風險'], tn: ['✔ 正確排除（TN）', '實際低風險，被正確排除'] };
      var groups = el('div', { class: 'groups', role: 'list' });
      order.forEach(function (k, i) {
        var dots = el('div', { class: 'dots', 'aria-hidden': 'true' });
        for (var j = 0; j < a.cells[i]; j++) dots.append(el('span', { class: 'dot ' + k }, GLYPH[k]));
        groups.append(el('div', { class: 'group', role: 'listitem' },
          el('h4', { class: '' }, info[k][0], '：', el('span', { class: 'cnt' }, fmt(st[k]) + ' 人'), el('span', { class: 'muted', style: 'font-weight:500' }, ' ' + info[k][1])), dots));
      });
      vizBox.append(groups);
    }

    var root = el('div', { class: 'stack' },
      el('div', { class: 'intro' }, el('b', {}, '怎麼玩？'), el('ol', {}, el('li', {}, '修改下方四格人數（輸入數字或拖曳滑桿）。'), el('li', {}, '看右側小方格如何變化：誰被抓到、誰被漏掉、誰被誤報。'), el('li', {}, '往下看每個指標怎麼算出來，以及它在說什麼。'))),
      el('div', { class: 'grid-2' },
        el('section', { class: 'card', 'aria-labelledby': 'h-cm' },
          el('h3', { id: 'h-cm' }, '二元混淆矩陣', ' ', PG.ui.simBadge()),
          el('p', { class: 'muted' }, '情境：AI 輔助口腔篩檢，「高風險」為 Positive。'),
          chipBox, grid, summary),
        el('section', { class: 'card', 'aria-labelledby': 'h-viz' }, el('h3', { id: 'h-viz' }, '受檢者分布視覺化'), vizBox)),
      warn,
      el('section', { 'aria-labelledby': 'h-m' }, el('h3', { id: 'h-m' }, '七個評估指標'), metricsBox));
    update();
    return root;
  }

  /* ================= 4.3 Accuracy 陷阱 ================= */
  function prosCons(c) {
    var m = Metrics.binaryMetrics(c), pos = c.tp + c.fn, pros = [], cons = [];
    if (m.accuracy !== null && m.accuracy >= 0.95) pros.push('Accuracy 很高（' + pct(m.accuracy) + '），整體看起來「判對很多」');
    if (m.recall !== null && m.recall >= 0.8) pros.push('Recall 高：' + pos + ' 位高風險者中找到 ' + c.tp + ' 位');
    if (pos > 0 && c.fn === 0) pros.push('沒有任何漏判（FN = 0）');
    if (c.fp === 0) pros.push('沒有任何誤報（FP = 0）');
    if (m.precision !== null && m.precision >= 0.8 && c.fp > 0) pros.push('Precision 高（' + pct(m.precision) + '），警示多半可信');
    if (pos > 0 && m.recall < 0.5) cons.push('漏掉 ' + c.fn + ' 位高風險者（Recall 只有 ' + pct(m.recall) + '）');
    else if (c.fn > 0) cons.push('仍有 ' + c.fn + ' 位高風險者被漏判');
    if (c.fp > 0 && m.precision !== null && m.precision < 0.5) cons.push('多數警示是誤報：' + c.fp + ' 位低風險者被誤報（Precision ' + pct(m.precision) + '）');
    else if (c.fp > 0) cons.push('產生 ' + c.fp + ' 位誤報，需要額外複檢');
    if (!pros.length) pros.push('沒有特別突出的優點');
    if (!cons.length) cons.push('沒有明顯缺點（仍請多看幾個指標）');
    return { pros: pros, cons: cons };
  }
  function cmp(a, b, name) {
    if (a === null || b === null) return name + '：無法比較（N/A）';
    return name + '：A ' + pct(a) + '、B ' + pct(b) + '（' + (a === b ? '相同' : a > b ? 'A 較高' : 'B 較高') + '）';
  }

  function buildTrap() {
    var st = { id: 'trap', pick: null, a: null, b: null };
    var scn = function () { return PG.SCENARIOS.filter(function (s) { return s.id === st.id; })[0]; };
    function load(id) { st.id = id; st.pick = null; var s = scn(); st.a = Object.assign({}, s.a); st.b = Object.assign({}, s.b); }
    load('trap');

    var chipBox = el('div', { class: 'chips', role: 'group', 'aria-label': '預設情境' });
    var chipBtns = PG.SCENARIOS.map(function (s) {
      var b = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: function () { load(s.id); render(); } }, s.name);
      chipBox.append(b); return b;
    });
    var head = el('div', {}), duel = el('div', { class: 'duel' }), analysis = el('div', { 'aria-live': 'polite' });
    var customRefs = null;

    function revealed() { return st.pick !== null || scn().custom; }

    function card(key) {
      var c = st[key], label = key.toUpperCase(), rev = revealed();
      var m = Binary(c);
      var node = el('article', { class: 'model-card' + (st.pick === key ? ' picked' : ''), 'aria-label': '模型 ' + label },
        el('h3', {}, '模型 ' + label, st.pick === key ? el('span', { class: 'badge real' }, '您的選擇') : null),
        el('div', { 'data-acc': key }));
      var zone = el('div', { 'data-zone': key });
      node.append(zone);
      if (!rev) {
        node.append(el('button', { type: 'button', class: 'btn primary', style: 'width:100%;justify-content:center;margin-top:12px', onclick: function () { st.pick = key; render(); } }, '我選模型 ' + label));
      }
      return node;
    }
    function Binary(c) { return Metrics.binaryMetrics(c); }

    function fillCard(key) {
      var c = st[key], m = Metrics.binaryMetrics(c), rev = revealed(), s = scn();
      var acc = duel.querySelector('[data-acc="' + key + '"]'), zone = duel.querySelector('[data-zone="' + key + '"]');
      acc.innerHTML = ''; acc.append(el('div', { class: 'muted' }, 'Accuracy 準確率'), el('div', { class: 'big-acc' }, pct(m.accuracy)));
      if (!rev) { zone.innerHTML = ''; zone.append(el('p', { class: 'muted' }, '模型只告訴你 Accuracy。它到底是怎麼「判對」的？選完才揭曉。')); return; }
      if (s.custom) { renderCustomMetrics(key, zone); return; }
      zone.innerHTML = '';
      zone.append(miniCm(c), kvs(m), prosConsBlock(c));
    }
    function miniCm(c, editKey) {
      var wrap = el('div', { class: 'mini-cm', role: 'group', 'aria-label': '混淆矩陣' });
      [['tp', 'TP 正確抓到'], ['fn', 'FN 漏判'], ['fp', 'FP 誤報'], ['tn', 'TN 正確排除']].forEach(function (x) {
        var body;
        if (editKey) {
          var inp = el('input', { type: 'text', inputmode: 'numeric', class: 'num', value: c[x[0]], 'aria-label': '模型 ' + editKey.toUpperCase() + ' ' + x[1] });
          var er = el('div', { class: 'field-error' });
          inp.addEventListener('input', function () {
            var r = Metrics.parseCount(inp.value);
            if (!r.ok) { inp.setAttribute('aria-invalid', 'true'); er.textContent = r.error; return; }
            inp.removeAttribute('aria-invalid'); er.textContent = ''; st[editKey][x[0]] = r.value; renderCustomResults();
          });
          inp.addEventListener('blur', function () { if (inp.getAttribute('aria-invalid')) { inp.value = st[editKey][x[0]]; inp.removeAttribute('aria-invalid'); er.textContent = '已還原為上一個有效值'; } });
          body = [inp, er];
        } else body = el('div', { class: 'n' }, fmt(c[x[0]]));
        wrap.append(el('div', { class: 'cell ' + x[0] }, el('div', { class: 'tag' }, x[1]), body));
      });
      return wrap;
    }
    function kvs(m) {
      var d = el('div', { class: 'kv' });
      [['Accuracy 準確率', m.accuracy], ['Recall 召回率', m.recall], ['Precision 精確率', m.precision], ['Specificity 特異度', m.specificity], ['F1-score', m.f1]].forEach(function (r) {
        d.append(el('span', {}, r[0]), el('b', {}, pct(r[1])));
      });
      return d;
    }
    function prosConsBlock(c) {
      var pc = prosCons(c);
      return el('div', {}, el('h4', {}, '優點'), el('ul', { class: 'plain pros' }, pc.pros.map(function (t) { return el('li', {}, t); })),
        el('h4', {}, '缺點'), el('ul', { class: 'plain cons' }, pc.cons.map(function (t) { return el('li', {}, t); })));
    }
    function renderCustomMetrics(key, zone) {
      zone.innerHTML = '';
      var holder = el('div', { 'data-metrics': key });
      zone.append(miniCm(st[key], key), holder);
      fillCustomMetrics(key);
    }
    function fillCustomMetrics(key) {
      var holder = duel.querySelector('[data-metrics="' + key + '"]'); if (!holder) return;
      holder.innerHTML = ''; holder.append(kvs(Metrics.binaryMetrics(st[key])), prosConsBlock(st[key]));
      var acc = duel.querySelector('[data-acc="' + key + '"]');
      acc.innerHTML = ''; acc.append(el('div', { class: 'muted' }, 'Accuracy 準確率'), el('div', { class: 'big-acc' }, pct(Metrics.binaryMetrics(st[key]).accuracy)));
    }
    function renderCustomResults() { fillCustomMetrics('a'); fillCustomMetrics('b'); renderAnalysis(); }

    function renderAnalysis() {
      analysis.innerHTML = '';
      if (!revealed()) return;
      var s = scn(), ma = Metrics.binaryMetrics(st.a), mb = Metrics.binaryMetrics(st.b);
      var lines = [cmp(ma.accuracy, mb.accuracy, 'Accuracy'), cmp(ma.recall, mb.recall, 'Recall'), cmp(ma.precision, mb.precision, 'Precision'), '誤報人數（FP）：A ' + fmt(st.a.fp) + ' 人、B ' + fmt(st.b.fp) + ' 人', '漏判人數（FN）：A ' + fmt(st.a.fn) + ' 人、B ' + fmt(st.b.fn) + ' 人'];
      analysis.append(el('section', { class: 'card', 'aria-labelledby': 'h-rev' },
        el('h3', { id: 'h-rev' }, '揭曉：Accuracy 不是唯一標準'),
        el('ul', { class: 'plain' }, lines.map(function (t) { return el('li', {}, t); })),
        el('div', { class: 'callout' }, s.lesson),
        s.id === 'trap' ? el('div', { class: 'callout warn' }, el('b', {}, '重要提醒：'), '高 Recall 不代表「越高越好、不用管誤報」。誤報會帶來複檢成本與受檢者焦慮。醫療篩檢通常優先避免漏判，並用後續檢查處理誤報，這是醫師、病人與醫療資源之間的取捨。') : null,
        st.pick ? el('button', { type: 'button', class: 'btn', onclick: function () { st.pick = null; render(); } }, '↺ 重新選擇') : null));
    }

    function render() {
      var s = scn();
      chipBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', PG.SCENARIOS[i].id === st.id); });
      head.innerHTML = '';
      head.append(el('div', { class: 'card' },
        el('h3', {}, '情境：', s.name, ' ', PG.ui.simBadge()), el('p', {}, s.people, '。'),
        s.custom ? el('p', { class: 'muted' }, '自訂模式：直接修改兩個模型的人數。') : el('p', { class: 'final' }, el('b', {}, '如果你是醫師，你會選擇哪一個模型作為輔助篩檢工具？'), ' 先看 Accuracy，再選一個。')));
      duel.innerHTML = '';
      duel.append(card('a'), card('b'));
      ['a', 'b'].forEach(fillCard);
      renderAnalysis();
    }
    var root = el('div', { class: 'stack' },
      el('div', { class: 'intro' }, el('b', {}, '怎麼玩？'), el('ol', {}, el('li', {}, '先看兩個模型的 Accuracy，憑直覺選一個。'), el('li', {}, '按下選擇後，揭曉完整混淆矩陣與各項指標。'), el('li', {}, '切換不同情境，看看 Accuracy 什麼時候會誤導你。'))),
      chipBox, head, duel, analysis);
    render();
    return root;
  }

  /* ================= 4.6 研究成果 ================= */
  function buildResearch() {
    var R = PG.RESEARCH;
    return el('div', { class: 'stack' },
      el('section', { class: 'card real-zone', 'aria-labelledby': 'h-res' },
        el('h3', { id: 'h-res' }, R.title.split('：').map(function (t, i) { return el('span', { class: 'nw' }, t + (i === 0 ? '：' : '')); }), ' ', el('span', { class: 'badge real' }, '● 真實研究數據')),
        el('p', { class: 'muted', id: 'res-source' }, R.source),
        el('div', { class: 'stats' }, R.items.map(function (it) {
          return el('div', { class: 'stat' }, el('div', { class: 'lbl' }, it.label), el('div', { class: 'num-big' }, it.value, el('small', {}, it.unit ? ' ' + it.unit : '')), el('div', { class: 'en' }, it.en + (it.detail ? '（' + it.detail + '）' : '')));
        })),
        el('div', { class: 'callout keep' }, R.highlight),
        el('ul', { class: 'plain' }, R.notes.map(function (n) { return el('li', {}, n); }))),
      el('section', { class: 'card real-zone', 'aria-labelledby': 'h-cv' },
        el('h3', { id: 'h-cv' }, R.cv.title, ' ', el('span', { class: 'badge real' }, '● 真實研究數據')),
        el('div', { class: 'stats', style: 'grid-template-columns:minmax(0,1fr)' }, el('div', { class: 'stat' }, el('div', { class: 'lbl' }, R.cv.label), el('div', { class: 'num-big', id: 'cv-val' }, R.cv.value), el('div', { class: 'en' }, R.cv.en))),
        el('p', { class: 'muted', style: 'margin-top:10px' }, R.cv.note)),
      el('section', { class: 'card', 'aria-labelledby': 'h-legend' },
        el('h3', { id: 'h-legend' }, '如何分辨「真實研究」與「教學模擬」？'),
        el('p', {}, el('span', { class: 'badge real' }, '● 真實研究數據'), ' 實線外框、深藍色：來自本研究的正式成果報告。'),
        el('p', {}, el('span', { class: 'badge sim' }, '◇ 教學模擬'), ' 虛線外框、紫色：為了教學而預先設定或隨手輸入的數字，不是正式研究模型的推論結果。本網站其他頁面的計算器、ROC 示範、示範影像與滑桿皆屬此類。')));
  }

  /* ================= 組裝：三大區域（二元／多類別／我們的研究成果） ================= */
  var REGIONS = [
    { id: 'binary', label: '二元分類', sub: 'Binary Classification', mLabel: '二元分類', mSub: '', quiz: '二元分類', secs: [{ id: 'confusion', label: '混淆矩陣與指標' }, { id: 'trap', label: 'Accuracy 陷阱：A vs B' }, { id: 'roc', label: 'ROC 與 AUROC' }] },
    { id: 'multi', label: '多類別分類', sub: 'Multi-class Classification', mLabel: '多類別', mSub: '', quiz: '多類別分類', secs: [{ id: 'multi', label: '混淆矩陣與指標' }, { id: 'merge', label: '合併為二元（高風險篩檢）' }] },
    { id: 'research', label: '我們的研究成果', sub: 'Our Research', mLabel: '研究成果', mSub: '', secs: [{ id: 'research', label: '研究成果' }] }
  ];
  var BUILDERS = {
    confusion: buildConfusion, trap: buildTrap, research: buildResearch,
    roc: function () { return PG.t1roc.build(); }, multi: function () { return PG.t1multi.buildMulti(); }, merge: function () { return PG.t1multi.buildMerge(); }
  };
  var ALIAS = { binary: 'confusion', multiclass: 'multi', 'our-research': 'research', 'quiz-binary': 'confusion', 'quiz-multi': 'multi' };

  /** 網址的第二段 → { 區域, 區段, 是否要跳到 Quiz }；舊網址 confusion／trap／research 仍有效 */
  function resolve(sub) {
    var quiz = /^quiz-/.test(sub || ''), id = ALIAS[sub] || sub, region = null;
    REGIONS.forEach(function (r) { if (r.secs.some(function (x) { return x.id === id; })) region = r; });
    if (!region) { region = REGIONS[0]; id = 'confusion'; quiz = false; }
    if (quiz) region = REGIONS.filter(function (r) { return r.id === (sub === 'quiz-multi' ? 'multi' : 'binary'); })[0];
    return { region: region, sec: id, quiz: quiz };
  }

  PG.tab1 = {
    mount: function (root, sub, onSub) {
      root.innerHTML = ''; PG.t1multi.reset();
      var loc = resolve(sub), cur = { region: loc.region, sec: loc.sec }, quizCache = {};
      var secHost = el('div', {}), panel = el('div', { class: 'panel', role: 'tabpanel', id: 't1-panel' }), quizHost = el('div', {}), navHost = el('div', {});

      var regionTabs = PG.ui.tabs(REGIONS.map(function (r) { return { id: r.id, label: r.label, sub: r.sub, mLabel: r.mLabel, mSub: r.mSub }; }),
        { class: 'region-nav', prefix: 't1r', panelId: 't1-panel', label: 'Part 1 分區：二元分類、多類別分類、我們的研究成果', onSelect: function (id) { var r = REGIONS.filter(function (x) { return x.id === id; })[0]; showRegion(r, r.secs[0].id); onSub(cur.sec); } });

      function showSec(id) { cur.sec = id; panel.innerHTML = ''; panel.setAttribute('aria-labelledby', 't1-tab-' + id); panel.append(BUILDERS[id]()); PG.ui.compactIntros(panel); }
      function showRegion(r, secId) {
        cur.region = r; regionTabs.select(r.id, false); PG.ui.setMode(r.id === 'research' ? 'research' : 'sim');
        secHost.innerHTML = '';
        if (r.secs.length > 1) {
          var t = PG.ui.tabs(r.secs, { prefix: 't1', panelId: 't1-panel', label: r.label + '的內容', onSelect: function (id) { showSec(id); onSub(id); } });
          secHost.append(t.el); if (r.quiz) secHost.append(el('button', { type: 'button', class: 'btn sm quiz-jump', onclick: jumpQuiz }, '🎯 跳到觀念挑戰 Quiz ↓')); t.select(secId, false);
        }
        showSec(secId);
        quizHost.innerHTML = '';
        if (r.quiz) { quizCache[r.id] = quizCache[r.id] || PG.quizUI.build(r.id === 'binary' ? 'binary' : 'multi', r.quiz); quizHost.append(quizCache[r.id]); }
        navHost.innerHTML = ''; navHost.append(nextNav(r));
      }
      function jumpQuiz() { var q = quizHost.firstChild; if (q && q.scrollIntoView) q.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      function nextNav(r) {
        var i = REGIONS.indexOf(r), prev = REGIONS[i - 1], next = REGIONS[i + 1], go = function (x) { return function () { showRegion(x, x.secs[0].id); onSub(cur.sec); window.scrollTo(0, 0); }; };
        return el('nav', { class: 'card next-nav', 'aria-label': '前往其他區域' }, el('span', { class: 'muted' }, '下一步'),
          prev ? el('button', { type: 'button', class: 'btn', onclick: go(prev) }, '← ' + prev.label) : null, next ? el('button', { type: 'button', class: 'btn primary', onclick: go(next) }, next.label + ' →') : null);
      }

      root.append(el('h2', {}, el('span', { class: 't-d' }, 'AI Metrics Lab｜AI 評估指標實驗室'), el('span', { class: 't-m' }, 'AI 評估指標實驗室')), el('p', { class: 'muted lead' }, '輸入數字、拖曳滑桿，親眼看看 AI 評估指標在說什麼。'), regionTabs.el, secHost, panel, quizHost, navHost);
      showRegion(loc.region, loc.sec);
      if (loc.quiz) setTimeout(jumpQuiz, 60);
      return cur.sec;
    }
  };
})();
