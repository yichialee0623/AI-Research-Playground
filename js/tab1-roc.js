/* Part 1 › 二元分類 › ROC Curve 與 AUROC：由完整模擬分數與真實標籤計算；拖曳 Threshold 只移動操作點 */
(function () {
  var el = PG.ui.el, pct = function (x) { return Metrics.fmtPct(x, 1); };
  var X0 = 52, W = 280, Y0 = 300, H = 280, BINS = 20;
  function fx(f) { return (X0 + f * W).toFixed(1); } function fy(t) { return (Y0 - t * H).toFixed(1); }
  var CELLS = [['tp', 'TP 高風險被抓到'], ['fn', 'FN 高風險被漏判'], ['fp', 'FP 低風險被誤報'], ['tn', 'TN 低風險被排除']];

  function build() {
    var st = { preset: PG.ROC_PRESETS[2].id, thr: 0.5 }, data, curve, hist;

    function load() {
      var p = PG.ROC_PRESETS.filter(function (x) { return x.id === st.preset; })[0];
      data = ROC.simulate(p); curve = ROC.curve(data.labels, data.scores); hist = ROC.histogram(data.labels, data.scores, BINS);
      // 交叉驗證（兩種算法必須一致）
      var pair = ROC.aucPairwise(data.labels, data.scores); if (Math.abs(pair - curve.auc) > 1e-9) throw new Error('AUROC 兩種算法不一致');
    }
    load();

    var rocBox = el('div', {}), distBox = el('div', {}), live = el('div', { 'aria-live': 'polite' }), aucBox = el('div', {}), descP = el('p', { class: 'muted' });
    var thrOut = el('output', { for: 'thr', id: 'thr-out' }, '0.50'), thr = el('input', { type: 'range', id: 'thr', min: 0, max: 1, step: 0.01, value: st.thr, 'aria-label': '分類閾值 Threshold（分數大於等於此值就預測為高風險）' });

    function drawStatic() {
      var P = PG.ROC_PRESETS.filter(function (x) { return x.id === st.preset; })[0]; descP.textContent = P.desc + '（正樣本 ' + P.nPos + ' 位高風險、負樣本 ' + P.nNeg + ' 位低風險，固定種子，可重現）';
      // ROC 曲線
      var path = curve.points.map(function (p, i) { return (i ? 'L' : 'M') + fx(p.fpr) + ' ' + fy(p.tpr); }).join(' ');
      var area = path + ' L' + fx(1) + ' ' + fy(0) + ' L' + fx(0) + ' ' + fy(0) + ' Z';
      var grid = ''; [0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
        grid += '<line x1="' + fx(v) + '" y1="' + fy(0) + '" x2="' + fx(v) + '" y2="' + fy(1) + '" stroke="var(--line)"/><line x1="' + fx(0) + '" y1="' + fy(v) + '" x2="' + fx(1) + '" y2="' + fy(v) + '" stroke="var(--line)"/>' +
          '<text x="' + fx(v) + '" y="' + (Y0 + 16) + '" text-anchor="middle" font-size="11" class="t2">' + v + '</text><text x="' + (X0 - 8) + '" y="' + (Number(fy(v)) + 4) + '" text-anchor="end" font-size="11" class="t2">' + v + '</text>';
      });
      rocBox.innerHTML = '<svg class="arch" viewBox="0 0 360 350" role="img" aria-labelledby="rocT rocD"><title id="rocT">ROC 曲線</title><desc id="rocD">橫軸為偽陽性率 FPR，縱軸為真陽性率 TPR（Recall）。曲線下面積為 AUROC。圓點為目前 Threshold 的操作點。</desc>' + grid +
        '<path d="' + area + '" fill="var(--primary)" opacity=".14"/><line x1="' + fx(0) + '" y1="' + fy(0) + '" x2="' + fx(1) + '" y2="' + fy(1) + '" stroke="var(--ink-2)" stroke-dasharray="5 5"/>' +
        '<path d="' + path + '" fill="none" stroke="var(--primary)" stroke-width="3.5" stroke-linejoin="round"/>' +
        '<line id="roc-h" stroke="var(--fp)" stroke-dasharray="3 3"/><line id="roc-v" stroke="var(--fp)" stroke-dasharray="3 3"/>' +
        '<circle id="roc-halo" r="13" fill="var(--fp)" opacity=".25"/><circle id="roc-pt" r="6.5" fill="var(--fp)" stroke="var(--surface)" stroke-width="2"/>' +
        '<text x="' + fx(0.5) + '" y="' + (Y0 + 36) + '" text-anchor="middle" font-size="12.5" font-weight="700">FPR 誤報率（1 − Specificity）</text>' +
        '<text transform="translate(14 ' + fy(0.5) + ') rotate(-90)" text-anchor="middle" font-size="12.5" font-weight="700">TPR 召回率 Recall</text>' +
        '<text x="' + fx(0.97) + '" y="' + fy(0.06) + '" text-anchor="end" font-size="11.5" class="t2">虛線＝隨機猜測</text>' +
        '<text id="roc-auc" x="' + fx(0.97) + '" y="' + fy(0.2) + '" text-anchor="end" font-size="16" font-weight="800">AUROC = ' + curve.auc.toFixed(3) + '</text></svg>';
      // 分數分布（上：高風險者；下：低風險者）
      var max = Math.max.apply(null, hist.pos.concat(hist.neg)), bw = W / BINS, mid = 165, bars = '';
      for (var b = 0; b < BINS; b++) {
        var hp = hist.pos[b] / max * 130, hn = hist.neg[b] / max * 130;
        bars += '<rect x="' + (X0 + b * bw + 1) + '" y="' + (mid - hp) + '" width="' + (bw - 2) + '" height="' + hp + '" fill="var(--fn)" opacity=".85"/><rect x="' + (X0 + b * bw + 1) + '" y="' + mid + '" width="' + (bw - 2) + '" height="' + hn + '" fill="var(--tn)" opacity=".85"/>';
      }
      var ticks = [0, 0.25, 0.5, 0.75, 1].map(function (v) { return '<text x="' + fx(v) + '" y="330" text-anchor="middle" font-size="11" class="t2">' + v + '</text>'; }).join('');
      distBox.innerHTML = '<svg class="arch" viewBox="0 0 360 350" role="img" aria-labelledby="dsT dsD"><title id="dsT">預測分數分布</title><desc id="dsD">上方長條為實際高風險者的分數分布，下方長條為實際低風險者的分數分布；垂直線為 Threshold。</desc>' +
        '<rect id="ds-shade" y="20" height="290" fill="var(--fp)" opacity=".1"/>' + bars + '<line x1="' + X0 + '" y1="' + mid + '" x2="' + (X0 + W) + '" y2="' + mid + '" stroke="var(--ink-2)"/>' +
        '<line id="ds-line" y1="14" y2="316" stroke="var(--fp)" stroke-width="3"/>' + ticks +
        '<text x="' + (X0 + 2) + '" y="34" font-size="12" font-weight="700" style="fill:var(--fn)">▲ 實際高風險者的分數</text><text x="' + (X0 + 2) + '" y="306" font-size="12" font-weight="700" style="fill:var(--tn)">▼ 實際低風險者的分數</text>' +
        '<text x="' + fx(0.5) + '" y="346" text-anchor="middle" font-size="12.5" font-weight="700">模型預測分數（越高越像高風險）</text><text id="ds-lab" y="14" font-size="11.5" font-weight="700" text-anchor="middle">Threshold</text></svg>';
      aucBox.innerHTML = '';
      aucBox.append(el('div', { class: 'auc-row' }, el('div', {}, el('div', { class: 'muted' }, 'AUROC（曲線下面積）'), el('div', { class: 'big-acc', id: 'auc-val' }, curve.auc.toFixed(3))),
        el('p', { class: 'muted' }, '拖曳 Threshold 時，AUROC 與曲線都不會變，只有曲線上的圓點在移動。')),
        PG.ui.details('AUROC 怎麼算？', el('p', {}, 'ROC 曲線由「完整的預測分數＋真實標籤」畫出：把分數從高到低掃過每一個不同的分數當作 Threshold，每個 Threshold 得到一組 (FPR, TPR)，連成曲線；相同分數的人會一起處理，因此會出現斜線段。AUROC＝曲線下面積（梯形法）。'),
          el('code', {}, '梯形法 = ' + curve.auc.toFixed(4) + '　　配對比較法 = ' + ROC.aucPairwise(data.labels, data.scores).toFixed(4) + '（兩種算法一致）'),
          el('p', {}, '白話：隨機抽一位高風險者與一位低風險者，模型給高風險者較高分的機率（相同分數算 0.5）。0.5＝隨機猜測，1.0＝完美排序。'),
          el('p', { class: 'muted' }, 'AUROC 無法從單一混淆矩陣推算，因為混淆矩陣只對應曲線上的某一點。')));
    }

    function update() {
      var t = st.thr, cm = ROC.confusionAt(data.labels, data.scores, t), m = Metrics.binaryMetrics(cm);
      thrOut.textContent = t.toFixed(2);
      var tpr = m.recall === null ? 0 : m.recall, fpr = m.fpr === null ? 0 : m.fpr;
      var pt = rocBox.querySelector('#roc-pt'), halo = rocBox.querySelector('#roc-halo'), h = rocBox.querySelector('#roc-h'), v = rocBox.querySelector('#roc-v');
      pt.setAttribute('cx', fx(fpr)); pt.setAttribute('cy', fy(tpr)); halo.setAttribute('cx', fx(fpr)); halo.setAttribute('cy', fy(tpr));
      h.setAttribute('x1', fx(0)); h.setAttribute('x2', fx(fpr)); h.setAttribute('y1', fy(tpr)); h.setAttribute('y2', fy(tpr));
      v.setAttribute('x1', fx(fpr)); v.setAttribute('x2', fx(fpr)); v.setAttribute('y1', fy(0)); v.setAttribute('y2', fy(tpr));
      var x = Number(fx(t)), line = distBox.querySelector('#ds-line'), shade = distBox.querySelector('#ds-shade'), lab = distBox.querySelector('#ds-lab');
      line.setAttribute('x1', x); line.setAttribute('x2', x); shade.setAttribute('x', x); shade.setAttribute('width', X0 + W - x); lab.setAttribute('x', Math.min(Math.max(x, 80), 300)); lab.textContent = 'Threshold ' + t.toFixed(2);
      live.innerHTML = '';
      live.append(el('div', { class: 'mini-cm', role: 'group', 'aria-label': '目前 Threshold 的混淆矩陣' }, CELLS.map(function (c) { return el('div', { class: 'cell ' + c[0] }, el('div', { class: 'tag' }, c[1]), el('div', { class: 'n', id: 'roc-' + c[0] }, String(cm[c[0]]))); })),
        el('div', { class: 'kv' }, el('span', {}, 'Recall／TPR 召回率'), el('b', { id: 'roc-tpr' }, pct(m.recall)), el('span', {}, 'FPR 誤報率'), el('b', { id: 'roc-fpr' }, pct(m.fpr)),
          el('span', {}, 'Accuracy 準確率'), el('b', { id: 'roc-acc' }, pct(m.accuracy)), el('span', {}, 'Precision 精確率'), el('b', { id: 'roc-pre' }, pct(m.precision)),
          el('span', {}, 'ROC 上的操作點 (FPR, TPR)'), el('b', {}, '(' + fpr.toFixed(3) + ', ' + tpr.toFixed(3) + ')')),
        el('p', { class: 'muted', style: 'font-size:.88rem' }, '規則：分數 ≥ ' + t.toFixed(2) + ' → 預測為高風險。'));
      thr.setAttribute('aria-valuetext', 'Threshold ' + t.toFixed(2) + '，Recall ' + pct(m.recall) + '，誤報率 ' + pct(m.fpr));
    }
    thr.addEventListener('input', function () { st.thr = Number(thr.value); update(); });

    var chipBox = el('div', { class: 'chips', role: 'group', 'aria-label': '模擬資料的辨識能力' });
    PG.ROC_PRESETS.forEach(function (p) {
      var b = el('button', { type: 'button', class: 'chip', 'aria-pressed': p.id === st.preset, onclick: function () { st.preset = p.id; load(); drawStatic(); update(); chipBox.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); } }, p.name);
      chipBox.append(b);
    });

    var root = el('div', { class: 'stack' },
      el('div', { class: 'intro' }, el('b', {}, '怎麼玩？'), el('ol', {}, el('li', {}, '選一組模擬資料（辨識能力由弱到強）。'), el('li', {}, '拖曳 Threshold 滑桿，看圓點在 ROC 曲線上移動，以及混淆矩陣怎麼變。'), el('li', {}, '注意：曲線與 AUROC 不會變，因為它們由所有可能的 Threshold 一次決定。'))),
      el('section', { class: 'card sim-zone', 'aria-labelledby': 'h-roc' }, el('h3', { id: 'h-roc' }, 'ROC 曲線與 AUROC 互動教學', ' ', PG.ui.simBadge()), chipBox, descP,
        el('div', { class: 'slider-row' }, el('label', { for: 'thr' }, 'Threshold 分類閾值', thrOut), thr)),
      el('div', { class: 'grid-2' }, el('section', { class: 'card', 'aria-label': 'ROC 曲線' }, el('h4', {}, 'ROC 曲線'), rocBox), el('section', { class: 'card', 'aria-label': '預測分數分布' }, el('h4', {}, '預測分數分布'), distBox)),
      el('div', { class: 'grid-2' }, el('section', { class: 'card', 'aria-label': '目前 Threshold 的結果' }, el('h4', {}, '目前 Threshold 的結果'), live), el('section', { class: 'card', 'aria-label': 'AUROC' }, aucBox)),
      el('div', { class: 'callout warn' }, '所有分數與標籤皆為教學模擬（固定亂數種子產生，每次開啟都相同），不是任何真實模型的預測結果。'));
    drawStatic(); update();
    return root;
  }

  PG.t1roc = { build: build };
})();
