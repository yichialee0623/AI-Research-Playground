/* Tab 2：AI Model Playground｜AI 模型比較實驗室 */
(function () {
  var el = PG.ui.el, esc = PG.ui.esc, pct = PG.ui.pct;
  var st; // 分頁狀態（重設時重建）
  function freshState() { return { img: 'himmel', uploadUrl: null, uploadName: '', hierMode: 'parrot', p: { p1: 0.95, p2: 0.90, p3: 0.20 } }; }
  var tok = 0;

  function curImage() { return PG.IMAGES.filter(function (x) { return x.id === st.img; })[0]; }
  function curInput() { return st.img === 'upload' ? { type: 'upload', url: st.uploadUrl } : { type: 'preset', id: st.img }; }
  function sceneInner(im) { return im.photo ? '<image href="' + esc(im.photo) + '" width="400" height="300" preserveAspectRatio="xMidYMid slice"/>' : im.scene; }
  function fmt1(x) { return (x * 100).toFixed(1) + '%'; }

  /* 影像顯示（含可選的 SVG 疊圖，例如 YOLO 邊界框） */
  function imageView(overlay) {
    var box = el('div', { class: 'imgbox' });
    if (st.img === 'upload') {
      box.append(el('img', { src: st.uploadUrl, alt: '使用者上傳的影像：' + st.uploadName }), el('span', { class: 'badge ph ph-tag' }, '使用者上傳（僅本機預覽）'));
    } else {
      var im = curImage();
      box.innerHTML = '<svg viewBox="0 0 400 300" role="img" aria-label="' + esc(im.name) + (im.placeholder ? '（示意圖）' : '') + '">' + sceneInner(im) + (overlay || '') + '</svg>';
      if (im.placeholder) box.append(el('span', { class: 'badge ph ph-tag' }, '示意圖・非真實照片'));
    }
    return box;
  }

  function bars(labels, probs, colors) {
    var top = probs.indexOf(Math.max.apply(null, probs));
    return el('div', { class: 'bars', role: 'list', 'aria-label': '各類別預測機率' }, labels.map(function (l, i) {
      return el('div', { class: 'prog', role: 'listitem' }, el('span', {}, l + (i === top ? ' ★' : '')),
        el('div', { class: 'track' }, el('div', { class: 'fill', style: 'width:' + (probs[i] * 100) + '%;' + (colors ? 'background:' + colors[i] : '') })), el('b', {}, fmt1(probs[i])));
    }));
  }
  function flow(blocks) {
    var d = el('div', { class: 'flow', role: 'img', 'aria-label': '模型架構示意：' + blocks.map(function (b) { return b[0]; }).join(' → ') });
    blocks.forEach(function (b, i) {
      if (i) d.append(el('span', { class: 'arr', 'aria-hidden': 'true' }, '→'));
      d.append(el('div', { class: 'blk' + (b[2] ? ' hl' : '') }, el('b', {}, b[0]), b[1]));
    });
    return d;
  }
  function uploadNotice() { return el('div', { class: 'callout warn', role: 'status' }, el('b', {}, '無法執行真實辨識。'), PG.TEXT.uploadNote); }

  /* 通用模型區塊：左側影像、右側架構與結果 */
  function modelSection(o) {
    var imgHolder = el('div', {}), outHolder = el('div', { 'aria-live': 'polite' });
    var mine = ++tok;
    var node = el('div', { class: 'stack' },
      el('div', { class: 'card' }, el('h3', {}, o.title, ' ', PG.ui.simBadge()), el('p', {}, o.intro)),
      el('div', { class: 'grid-2' },
        el('section', { class: 'card', 'aria-label': '輸入影像' }, el('h4', {}, '輸入影像'), imgHolder, st.img !== 'upload' && curImage().note ? el('p', { class: 'muted', style: 'margin-top:8px' }, curImage().note) : null),
        el('section', { class: 'card', 'aria-label': '架構與結果' }, el('h4', {}, '模型架構示意'), flow(o.arch), el('h4', { style: 'margin-top:12px' }, '預測結果'), outHolder)),
      o.extra ? o.extra() : null);
    imgHolder.append(imageView());
    outHolder.append(el('p', { class: 'muted' }, '計算中…'));
    PG.Inference.predict(o.id, curInput()).then(function (res) {
      if (mine !== tok) return;
      outHolder.innerHTML = '';
      if (!res.supported) { outHolder.append(uploadNotice()); return; }
      if (o.overlay) { imgHolder.innerHTML = ''; imgHolder.append(imageView(o.overlay(res.data))); }
      outHolder.append(o.result(res.data, curImage()), el('p', { class: 'muted', style: 'font-size:.85rem' }, '◇ ', res.note));
    }, function (err) { outHolder.innerHTML = ''; outHolder.append(el('div', { class: 'callout bad' }, err.message)); });
    return node;
  }

  /* ---------- 模型一：二元分類 ---------- */
  function buildBinary() {
    return modelSection({
      id: 'binary', title: '模型一：二元分類 Binary Classification',
      intro: '輸出只有兩個選項：Himmel 或 Mochi。這是「封閉集合」分類：不管看到什麼，都必須在兩者中選一個。',
      arch: [['輸入影像', '調整尺寸'], ['CNN 特徵擷取', '卷積層'], ['全連接層', '2 個輸出'], ['Softmax', '機率總和 = 1'], ['Himmel／Mochi', '取最大者', true]],
      result: function (d, im) {
        var top = d.probs.indexOf(Math.max.apply(null, d.probs));
        var n = el('div', {}, bars(d.labels, d.probs, ['#2f7de1', '#d99a0b']),
          el('div', { class: 'final' }, '最終預測：', el('b', {}, d.labels[top]), '（信心 ' + fmt1(d.probs[top]) + '）'));
        if (!im.target) n.append(el('div', { class: 'callout bad' }, el('b', {}, '注意！'), im.note, '但模型沒有「都不是」可以選，仍然必須在 Himmel 與 Mochi 之間挑一個，而且信心可能不低。'));
        if (im.multiBird) n.append(el('div', { class: 'callout warn' }, '畫面中有兩隻鸚鵡，但分類模型一次只輸出一個整張影像的答案。'));
        n.append(el('div', { class: 'callout' }, el('b', {}, '教學重點：'), '高預測信心不等於模型一定正確。沒有拒絕機制的封閉集合分類器，遇到沒看過的東西也會硬選。'));
        return n;
      }
    });
  }

  /* ---------- 模型二：多類別分類 ---------- */
  function buildMulti() {
    return modelSection({
      id: 'multi', title: '模型二：多類別分類 Multi-class Classification',
      intro: '輸出三個選項：Himmel、Mochi、Others。多了 Others，模型才有機會說「都不是」。',
      arch: [['輸入影像', '調整尺寸'], ['CNN 特徵擷取', '卷積層'], ['全連接層', '3 個輸出'], ['Softmax', '機率總和 = 1'], ['Himmel／Mochi／Others', '取最大者', true]],
      result: function (d, im) {
        var top = d.probs.indexOf(Math.max.apply(null, d.probs));
        var n = el('div', {}, bars(d.labels, d.probs, ['#2f7de1', '#d99a0b', '#64748b']),
          el('div', { class: 'final' }, '最終分類：', el('b', {}, d.labels[top]), '（' + fmt1(d.probs[top]) + '）'));
        if (!im.target && d.labels[top] !== 'Others') n.append(el('div', { class: 'callout bad' }, el('b', {}, 'Others 也會失手：'), im.note, '（教學模擬）假設訓練資料裡沒有類似的影像，模型就可能把它當成目標之一。'));
        else if (!im.target && d.labels[top] === 'Others') n.append(el('div', { class: 'callout' }, im.note, '加入 Others 後，模型有機會把這類影像歸為「都不是」。'));
        n.append(el('div', { class: 'callout' }, el('b', {}, '教學重點：'), '加入 Others 類別後，模型有機會辨識非目標影像，但仍受訓練資料與泛化能力限制，不代表能正確處理所有未知影像。'));
        return n;
      }
    });
  }

  /* ---------- 模型三：YOLO ---------- */
  var YCOL = { Himmel: '#2f7de1', Mochi: '#d99a0b' };
  function buildYolo() {
    return modelSection({
      id: 'yolo', title: '模型三：YOLO 物件偵測 Object Detection',
      intro: '分類回答「這張圖是什麼」；物件偵測回答「圖裡有什麼、在哪裡、有幾個」。',
      arch: [['輸入影像', '調整尺寸'], ['Backbone', '特徵擷取'], ['Neck', '多尺度融合'], ['Detection Head', '框＋類別＋信心'], ['NMS', '去除重複框', true]],
      overlay: function (d) {
        return d.detections.map(function (x) {
          var b = x.box, c = YCOL[x.cls], ly = b[1] < 22 ? b[1] + 2 : b[1] - 22, t = x.cls + ' ' + x.conf.toFixed(2);
          return '<rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="' + b[3] + '" fill="none" stroke="' + c + '" stroke-width="3.5" rx="4"/>' +
            '<rect x="' + b[0] + '" y="' + ly + '" width="' + (t.length * 8.2 + 12) + '" height="20" fill="' + c + '" rx="3"/><text x="' + (b[0] + 6) + '" y="' + (ly + 14.5) + '" font-size="13" font-weight="700" fill="#fff" style="fill:#fff">' + t + '</text>';
        }).join('');
      },
      result: function (d, im) {
        var n = el('div', {}, el('div', { class: 'final' }, '偵測到 ', el('b', {}, d.detections.length + ' 個物件')));
        if (d.detections.length) n.append(el('ul', { class: 'plain' }, d.detections.map(function (x) { return el('li', {}, el('span', { class: 'bar-swatch', style: 'background:' + YCOL[x.cls] }), x.cls + '，Confidence Score ' + x.conf.toFixed(2) + '，Bounding Box [x=' + Math.round(x.box[0]) + ', y=' + Math.round(x.box[1]) + ', w=' + Math.round(x.box[2]) + ', h=' + Math.round(x.box[3]) + ']'); })));
        else n.append(el('p', {}, '這張影像在人工標註範例中沒有畫框（沒有 Himmel 或 Mochi）。真實的偵測模型仍可能誤框或漏框。'));
        n.append(el('div', { class: 'callout warn' }, el('b', {}, '人工標註示範：'), '以上邊界框是人工預先標註的教學範例，不是真實 YOLO 推論結果。尚未訓練 Himmel／Mochi 身分辨識的 YOLO 模型。'));
        n.append(el('div', { class: 'callout' }, el('b', {}, '分類 vs. 偵測：'), '影像分類通常輸出整張照片的類別；物件偵測能同時定位多個物件，所以同時有兩隻鸚鵡時可以分別標出 Himmel 與 Mochi。'));
        return n;
      }
    });
  }

  /* ---------- 模型四：階層式分類 ---------- */
  var HC = { head1Yes: '#0b8a8a', head2Yes: '#7c3aed' };
  var CX = [85, 240, 395], OUTX = [20, 132, 244, 356];
  function T(x, y, s, txt, o) { o = o || {}; return '<text x="' + x + '" y="' + y + '" font-size="' + s + '" text-anchor="' + (o.anchor || 'middle') + '"' + (o.bold ? ' font-weight="800"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + (o.id ? ' id="' + o.id + '"' : '') + '>' + esc(txt) + '</text>'; }

  function hierSvg(cfg) {
    var s = '<svg class="arch" viewBox="0 0 480 790" role="img" aria-labelledby="archT archD"><title id="archT">階層式分類架構圖</title><desc id="archD">輸入影像通過一個共享特徵擷取主幹，三個局部分類頭共用同一組特徵，再經路徑機率整合得到四個最終類別機率。</desc>';
    // 輸入
    s += '<rect class="box" x="140" y="8" width="200" height="52" rx="12"/>' + T(240, 40, 17, cfg.input, { bold: true });
    s += '<line class="flowline" x1="240" y1="60" x2="240" y2="92" stroke="var(--ink-2)" stroke-width="3"/>';
    // 主幹
    s += '<rect class="bb" x="20" y="92" width="440" height="118" rx="16"/>' + T(240, 122, 18, cfg.backbone.name, { bold: true }) + T(240, 144, 13, cfg.backbone.sub, { cls: 't2' });
    for (var i = 0; i < 5; i++) s += '<rect x="' + (40 + i * 84) + '" y="156" width="70" height="26" rx="6" fill="var(--primary)" opacity="' + (0.25 + i * 0.15) + '"/>';
    s += T(240, 200, 12, '只計算一次：三個分類頭共用同一組特徵（不是三個獨立模型）', { cls: 't2' });
    // 主幹→分類頭 + 分類頭
    cfg.heads.forEach(function (h, k) {
      var hx = CX[k], cp = k === 0 ? [HC.head1Yes, '#64748b'] : k === 1 ? [HC.head2Yes, '#16a34a'] : [cfg.classes[3].color, cfg.classes[2].color];
      h._c = cp;
      s += '<line class="flowline" x1="' + hx + '" y1="210" x2="' + hx + '" y2="250" stroke="var(--primary)" stroke-width="3"/><polygon points="' + (hx - 5) + ',246 ' + (hx + 5) + ',246 ' + hx + ',254" fill="var(--primary)"/>';
      s += '<rect class="box" x="' + (hx - 70) + '" y="252" width="140" height="140" rx="12"/>' + T(hx, 274, 15, h.title, { bold: true });
      var q = h.question.split('，');
      s += q.length > 1 ? T(hx, 294, 12.5, q[0] + '，') + T(hx, 310, 12.5, q[1]) : T(hx, 302, 12.5, q[0]);
      s += T(hx, 338, 21, h.id + ' = 0%', { bold: true, id: 'hv' + k });
      s += '<rect x="' + (hx - 58) + '" y="346" width="116" height="10" rx="5" fill="' + cp[1] + '"/><rect id="hb' + k + '" class="outbar" x="' + (hx - 58) + '" y="346" width="0" height="10" rx="5" fill="' + cp[0] + '"/>';
      s += '<text x="' + (hx - 60) + '" y="372" font-size="11.5"><tspan fill="' + cp[0] + '">■</tspan> ' + esc(h.yes) + ' <tspan id="hy' + k + '"></tspan></text>';
      s += '<text x="' + (hx - 60) + '" y="387" font-size="11.5"><tspan fill="' + cp[1] + '">■</tspan> ' + esc(h.no) + ' <tspan id="hn' + k + '"></tspan></text>';
      s += '<line class="flowline" x1="' + hx + '" y1="392" x2="' + hx + '" y2="430" stroke="var(--ink-2)" stroke-width="3"/>';
    });
    // 整合
    s += '<rect class="bb" x="20" y="430" width="440" height="86" rx="14" style="stroke:var(--accent)"/>' + T(240, 456, 17, '路徑機率整合', { bold: true }) + T(240, 475, 12, 'Path Probability Integration', { cls: 't2' }) + T(240, 499, 12.5, '最終機率 ＝ 沿著路徑，把各階段的條件機率相乘');
    // 輸出
    cfg.classes.forEach(function (c, k) {
      var x = OUTX[k], cx = x + 52;
      s += '<line id="ol' + k + '" class="flowline" x1="' + cx + '" y1="516" x2="' + cx + '" y2="558" stroke="' + c.color + '" stroke-width="4"/>';
      s += '<rect id="ob' + k + '" class="box" x="' + x + '" y="558" width="104" height="134" rx="12"/>' + T(cx, 583, 15, c.name, { bold: true }) + T(cx, 602, 10.5, c.formula, { cls: 't2' });
      s += T(cx, 636, 22, '0%', { bold: true, id: 'ov' + k });
      s += '<rect x="' + (x + 10) + '" y="648" width="84" height="10" rx="5" fill="var(--surface-2)" stroke="var(--line)"/><rect id="of' + k + '" class="outbar" x="' + (x + 10) + '" y="648" width="0" height="10" rx="5" fill="' + c.color + '"/>';
      s += T(cx, 682, 12, '★ 機率最高', { bold: true, id: 'ot' + k });
    });
    s += T(240, 726, 19, '', { bold: true, id: 'final' }) + T(240, 752, 12, '圖上的線條粗細與顏色會隨您調整的機率即時改變', { cls: 't2' });
    return s + '</svg>';
  }

  function updateHier(host, cfg) {
    var p = st.p, probs = Metrics.pathProbs(p.p1, p.p2, p.p3), top = Metrics.topClass(probs);
    var set = function (id, t) { var n = host.querySelector('#' + id); if (n) n.textContent = t; };
    var ph = [p.p1, p.p2, p.p3];
    ph.forEach(function (v, k) {
      set('hv' + k, cfg.heads[k].id + ' = ' + Math.round(v * 100) + '%');
      host.querySelector('#hb' + k).setAttribute('width', 116 * v);
      set('hy' + k, fmt1(v)); set('hn' + k, fmt1(1 - v));
    });
    Metrics.PATH_KEYS.forEach(function (key, k) {
      var v = probs[key], isTop = key === top;
      set('ov' + k, fmt1(v));
      host.querySelector('#of' + k).setAttribute('width', 84 * v);
      var ln = host.querySelector('#ol' + k); ln.setAttribute('stroke-width', 2 + v * 20); ln.style.opacity = 0.25 + v * 0.75;
      var b = host.querySelector('#ob' + k); b.style.stroke = isTop ? cfg.classes[k].color : ''; b.style.strokeWidth = isTop ? 4 : '';
      host.querySelector('#ot' + k).style.opacity = isTop ? 1 : 0;
    });
    set('final', '最終預測：' + cfg.classes[Metrics.PATH_KEYS.indexOf(top)].name + '（' + fmt1(probs[top]) + '）');
    return probs;
  }

  function buildHier() {
    var cfg = PG.HIERARCHY[st.hierMode], inputs = {}, outs = {};
    var svgHost = el('div', { html: hierSvg(cfg) });
    var calc = el('div', { class: 'calc-lines', 'aria-live': 'polite' }), finalBox = el('div', { 'aria-live': 'polite' });

    var sliders = cfg.heads.map(function (h) {
      var o = el('output', { for: 'sl-' + h.id }, '');
      var inp = el('input', { type: 'range', min: 0, max: 100, step: 1, id: 'sl-' + h.id, value: Math.round(st.p[h.id] * 100), 'aria-label': h.sliderLabel });
      inp.addEventListener('input', function () { st.p[h.id] = Number(inp.value) / 100; refresh(); });
      inputs[h.id] = inp; outs[h.id] = o;
      return el('div', { class: 'slider-row' }, el('label', { for: 'sl-' + h.id }, h.sliderLabel, o), inp);
    });

    function refresh() {
      var probs = updateHier(svgHost, cfg), p = st.p, top = Metrics.topClass(probs);
      cfg.heads.forEach(function (h) { outs[h.id].textContent = Math.round(p[h.id] * 100) + '%'; inputs[h.id].value = Math.round(p[h.id] * 100); });
      calc.innerHTML = '';
      cfg.classes.forEach(function (c, k) {
        var sub = c.formula.replace(/p(\d)/g, function (_, d) { return p['p' + d].toFixed(2); });
        calc.append(el('div', { style: 'border-color:' + c.color }, c.name + ' = ' + c.formula + ' = ' + sub + ' = ' + fmt1(probs[Metrics.PATH_KEYS[k]])));
      });
      var sum = Metrics.PATH_KEYS.reduce(function (a, k) { return a + probs[k]; }, 0);
      calc.append(el('div', { style: 'border-color:var(--ink-2)' }, '四類合計 = ' + (sum * 100).toFixed(1) + '%'));
      finalBox.innerHTML = '';
      finalBox.append(el('div', { class: 'final' }, '機率最高的類別：', el('b', {}, cfg.classes[Metrics.PATH_KEYS.indexOf(top)].name), '（' + fmt1(probs[top]) + '）'));
    }

    var loadBtn = el('button', { type: 'button', class: 'btn sm', onclick: function () {
      PG.Inference.predict('hier', curInput()).then(function (r) {
        if (!r.supported) { PG.ui.toast('上傳影像無法載入教學數值'); return; }
        st.p = { p1: r.data.p1, p2: r.data.p2, p3: r.data.p3 }; refresh(); PG.ui.toast('已載入「' + curImage().name + '」的教學模擬數值');
      });
    } }, '載入目前影像的教學數值');
    var resetBtn = el('button', { type: 'button', class: 'btn sm', onclick: function () { st.p = { p1: 0.95, p2: 0.90, p3: 0.20 }; refresh(); } }, '回到預設 95／90／20');

    var seg = el('div', { class: 'seg', role: 'group', 'aria-label': '切換範例' });
    ['parrot', 'oral'].forEach(function (m) {
      seg.append(el('button', { type: 'button', 'aria-pressed': st.hierMode === m, onclick: function () { st.hierMode = m; rerenderPanel(); } }, m === 'parrot' ? '🦜 鸚鵡教學範例' : '🦷 切換至口腔病灶研究'));
    });

    var M = PG.HIER_MOTIVATION;
    var root = el('div', { class: 'stack' },
      el('div', { class: 'card' },
        el('h3', {}, '模型四：階層式分類 Hierarchical Classification（Our Approach）', ' ', PG.ui.simBadge(), cfg.provisional ? [' ', el('span', { class: 'badge pending' }, '暫定對照・待研究者確認')] : null),
        el('p', {}, '不是一次回答「四選一」，而是拆成三個簡單問題：是不是鳥？是不是自家鸚鵡？是 Himmel 還是 Mochi？三個問題共用同一個特徵擷取主幹，最後把條件機率沿著路徑相乘，得到四類機率。'),
        seg, el('p', { class: 'muted', style: 'margin-top:10px' }, cfg.note)),
      el('div', { class: 'hier-grid' },
        el('section', { class: 'card', 'aria-label': '動態架構圖' }, el('h4', {}, '動態架構圖'), svgHost,
          el('div', { class: 'callout warn' }, el('b', {}, '注意：'), '這不是三個 CNN 依序執行。影像只通過共享主幹一次，三個分類頭是主幹上並列的「局部分類頭」。')),
        el('div', { class: 'stack' },
          el('section', { class: 'card', 'aria-label': '路徑機率計算器' }, el('h4', {}, '路徑機率計算器'), el('p', { class: 'muted' }, '拖曳滑桿，觀察左側架構圖同步變化。'), sliders, el('div', { class: 'chips' }, loadBtn, resetBtn), finalBox),
          el('section', { class: 'card', 'aria-label': '計算過程' }, el('h4', {}, '計算過程'), calc))),
      el('section', { class: 'card', 'aria-label': '研究動機' },
        el('h3', {}, '為什麼研究採用階層式分類？', M.provisional ? [' ', el('span', { class: 'badge pending' }, '暫定說明・待確認')] : null),
        el('ul', { class: 'plain' }, M.items.map(function (it) { return el('li', {}, el('b', {}, it[0] + '：'), it[1]); })), el('div', { class: 'callout warn' }, M.caution)),
      st.hierMode === 'oral' ? el('div', { class: 'callout warn' }, '本教學模型並未完成訓練，也不證明其準確率優於其他模型；真實研究成果請見「AI 評估指標實驗室 → 研究成果」。此處的類別對照為暫定，待研究者確認。') : null);
    refresh();
    return root;
  }

  /* ---------- 四種模型綜合比較 ---------- */
  function yn(c) { var m = { yes: ['yes', '是'], no: ['no', '否'], partial: ['partial', '部分'] }[c.v]; return [el('span', { class: 'yn ' + m[0] }, m[1]), c.t]; }
  function buildCompare() {
    var C = PG.MODEL_COMPARE;
    return el('div', { class: 'stack' },
      el('div', { class: 'callout warn' }, C.disclaimer),
      el('div', { class: 'compare' }, C.models.map(function (m) {
        var dl = el('dl', {});
        C.rows.forEach(function (r) {
          var v = m[r[0]]; dl.append(el('dt', {}, r[1]), el('dd', {}, typeof v === 'string' ? v : yn(v)));
        });
        return el('article', { class: 'model-card', 'aria-label': m.name + ' ' + m.en },
          el('h3', {}, m.name + '：' + m.sub), el('div', { class: 'muted', style: 'margin:-6px 0 6px' }, m.en), dl);
      })));
  }

  /* ---------- 組裝 ---------- */
  var SUBS = [{ id: 'binary', label: '① 二元分類' }, { id: 'multi', label: '② 多類別分類' }, { id: 'yolo', label: '③ YOLO 偵測' }, { id: 'hier', label: '④ 階層式分類 ★' }, { id: 'compare', label: '綜合比較' }];
  var BUILD = { binary: buildBinary, multi: buildMulti, yolo: buildYolo, hier: buildHier, compare: buildCompare };
  var panel, tabsApi, curSub, onSubCb, pickerBtns = {}, noteBox;

  function showPanel(id) { curSub = id; panel.innerHTML = ''; panel.setAttribute('aria-labelledby', 't2-tab-' + id); panel.append(BUILD[id]()); }
  function rerenderPanel() { showPanel(curSub); }
  function selectImage(id) {
    st.img = id; Object.keys(pickerBtns).forEach(function (k) { pickerBtns[k].setAttribute('aria-pressed', k === id); });
    noteBox.innerHTML = ''; if (id === 'upload') noteBox.append(uploadNotice());
    rerenderPanel();
  }

  function buildPicker() {
    var row = el('div', { class: 'picker', role: 'group', 'aria-label': '選擇輸入影像' });
    PG.IMAGES.forEach(function (im) {
      var t = el('button', { type: 'button', class: 'thumb', 'aria-pressed': im.id === st.img, 'aria-label': im.name, onclick: function () { selectImage(im.id); } });
      t.innerHTML = '<svg viewBox="0 0 400 300" aria-hidden="true">' + sceneInner(im) + '</svg>'; t.append(im.short);
      pickerBtns[im.id] = t; row.append(t);
    });
    var file = el('input', { type: 'file', accept: 'image/*', 'aria-label': '上傳自己的影像（僅在本機預覽）' });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      if (!/^image\//.test(f.type)) { PG.ui.toast('請選擇圖片檔'); return; }
      if (st.uploadUrl) URL.revokeObjectURL(st.uploadUrl);
      st.uploadUrl = URL.createObjectURL(f); st.uploadName = f.name;
      if (!pickerBtns.upload) { var b = el('button', { type: 'button', class: 'thumb', 'aria-pressed': 'false', onclick: function () { selectImage('upload'); } }); pickerBtns.upload = b; row.insertBefore(b, row.lastChild); }
      pickerBtns.upload.innerHTML = '<img alt="" src="' + st.uploadUrl + '">'; pickerBtns.upload.append('我的影像');
      selectImage('upload');
    });
    var up = el('label', { class: 'btn upload-btn' }, '⬆ 上傳影像', file);
    row.append(el('div', { style: 'flex:none;display:flex;align-items:center;padding:0 8px' }, up));
    return row;
  }

  PG.tab2 = {
    mount: function (root, sub, onSub) {
      if (st && st.uploadUrl) URL.revokeObjectURL(st.uploadUrl);
      st = freshState(); pickerBtns = {}; onSubCb = onSub; root.innerHTML = '';
      panel = el('div', { class: 'panel', role: 'tabpanel', id: 't2-panel' });
      noteBox = el('div', { 'aria-live': 'polite' });
      tabsApi = PG.ui.tabs(SUBS, { prefix: 't2', panelId: 't2-panel', label: 'AI 模型比較實驗室子分頁', onSelect: function (id) { showPanel(id); onSub(id); } });
      root.append(el('h2', {}, 'AI Model Playground｜AI 模型比較實驗室'),
        el('p', { class: 'muted' }, '同一張影像，四種模型架構會怎麼看？主角是我飼養的兩隻虎皮鸚鵡：Himmel 與 Mochi。'),
        el('div', { class: 'callout warn' }, el('b', {}, '目前為教學模擬模式：'), '影像為可替換的示意圖（非真實照片），所有模型輸出都是預先設定的教學數值，不是真實推論；尚未訓練或載入任何模型。'),
        el('section', { class: 'card', 'aria-label': '共用影像選擇區' }, el('h3', {}, '1. 選一張影像，四種模型共用'), buildPicker(), noteBox),
        tabsApi.el, panel);
      var id = tabsApi.select(sub, false); showPanel(id); return id;
    }
  };
})();
