/* Tab 2：AI Model Playground｜AI 模型比較實驗室 */
(function () {
  var el = PG.ui.el, esc = PG.ui.esc, pct = PG.ui.pct;
  var st; // 分頁狀態（重設時重建）
  function freshState() { return { binMode: 'live', live: null, autorun: false, img: 'himmel', uploadUrl: null, uploadFile: null, uploadName: '', hierMode: 'oral', hierView: 'parrot', multiMode: 'live', p5: [0.95, 0.90, 0.85, 0.80, 0.70], p: { p1: 0.95, p2: 0.90, p3: 0.20 } }; }
  var tok = 0;

  function curImage() { return PG.IMAGES.filter(function (x) { return x.id === st.img; })[0]; }
  function curInput() { return st.img === 'upload' ? { type: 'upload', url: st.uploadUrl, file: st.uploadFile } : { type: 'preset', id: st.img }; }
  function sceneInner(im) { return im.photo ? '<image href="' + esc(im.photo) + '" width="400" height="300" preserveAspectRatio="xMidYMid slice"/>' : im.scene; }
  function fmt1(x) { return (x * 100).toFixed(1) + '%'; }
  /** 真實推論的機率：四捨五入會變成 100.0%／0.0% 的極端值改顯示「> 99.9%」「< 0.1%」，避免被讀成「模型完全確定」 */
  function fmtLive(x) { return x >= 0.9995 ? '> 99.9%' : x < 0.0005 ? '< 0.1%' : fmt1(x); }
  function isExtreme(x) { return x >= 0.9995 || x < 0.0005; }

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

  function bars(labels, probs, colors, fmt) {
    var top = probs.indexOf(Math.max.apply(null, probs));
    return el('div', { class: 'bars', role: 'list', 'aria-label': '各類別預測機率' }, labels.map(function (l, i) {
      return el('div', { class: 'prog', role: 'listitem' }, el('span', {}, l + (i === top ? ' ★' : '')),
        el('div', { class: 'track' }, el('div', { class: 'fill', style: 'width:' + (probs[i] * 100) + '%;' + (colors ? 'background:' + colors[i] : '') })), el('b', { 'data-p': String(probs[i]) }, (fmt || fmt1)(probs[i])));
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
      o.noHead ? null : el('div', { class: 'card' }, el('h3', {}, o.title, ' ', PG.ui.simBadge()), el('p', {}, o.intro)),
      o.banner || null,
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

  /* ---------- 模型一：二元分類（預設＝真實模型推論；可切換為教學模擬） ---------- */
  var SAMPLES_URL = 'assets/samples/manifest.json', samplesCache = null;
  /** 讀取並驗證公開範例照片清單（結果快取；只接受 authorized、逐張註明授權且格式合法的項目） */
  function loadSamples() {
    if (samplesCache) return Promise.resolve(samplesCache);
    return fetch(SAMPLES_URL, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
      var n = m && m.authorized === true ? Samples.normalize(m) : { items: [] };
      return (samplesCache = { items: n.items });
    }, function () { return { items: [] }; });
  }

  function setBinMode(m) { st.binMode = m; rerenderPanel(); }
  function binLive() { return st.binMode === 'live' && PG.Inference.hasLive('binary'); }

  function buildBinary() {
    var live = binLive();
    function opt(id, mode, zh, en) { return el('button', { type: 'button', id: id, 'aria-pressed': String(st.binMode === mode), onclick: function () { if (st.binMode !== mode) setBinMode(mode); } }, zh + ' ', el('small', {}, en)); }
    return el('div', { class: 'stack' },
      el('div', { class: 'card' },
        el('h3', {}, '模型一：二元分類 Binary Classification', ' ', live ? el('span', { class: 'badge live' }, '● 真實模型推論') : PG.ui.simBadge()),
        el('div', { class: 'seg', role: 'group', 'aria-label': '二元分類的運作模式', id: 'bin-mode' }, opt('bin-mode-live', 'live', '真實模型推論', 'Live Inference'), opt('bin-mode-sim', 'sim', '教學模擬', 'Simulation')),
        el('p', { style: 'margin-top:10px' }, live
          ? '輸出只有兩個選項：Himmel 或 Mochi。照片由真實的 ResNet18 模型（ONNX）辨識，推論完全在您的瀏覽器內執行：影像不會上傳到任何伺服器，也不會被儲存。'
          : '輸出只有兩個選項：Himmel 或 Mochi。這是「封閉集合」分類：不管看到什麼，都必須在兩者中選一個。此模式使用示範影像與預先設定的數值，不是模型推論。')),
      live ? buildBinaryLive() : buildBinarySim());
  }

  function buildBinarySim() {
    if (st.img === 'upload') {
      return el('div', { class: 'card', id: 'bin-sim-upload' }, el('div', { class: 'callout warn', role: 'status' }, el('b', {}, '教學模擬不會辨識上傳的影像。'), '教學模擬只使用示範影像與預先設定的機率，不會產生假的辨識結果。要辨識您上傳的照片，請改用「真實模型推論」。'),
        el('button', { type: 'button', class: 'btn primary', id: 'bin-to-live', style: 'margin-top:10px', onclick: function () { setBinMode('live'); } }, '改用真實模型推論'));
    }
    return modelSection({
      id: 'binary', noHead: true,
      banner: el('div', { class: 'callout', id: 'bin-sim-banner' }, el('b', {}, '教學模擬：'), '下方機率是預先設定的示範資料，不是模型對這張影像的推論結果。想看真實推論，請切換到「真實模型推論」。'),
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

  /* ---------- 模型一：真實推論（ResNet18 ONNX，在使用者瀏覽器內執行；未選影像前不顯示任何機率） ---------- */
  var LIVE_COLORS = { Himmel: '#2f7de1', Mochi: '#d99a0b' };
  var LIVE_FLOW = [['輸入影像', '瀏覽器內解碼'], ['前處理', 'Resize 256 → CenterCrop 224 → Normalize'], ['ResNet18', 'ImageNet 預訓練後微調'], ['Softmax', '2 個機率，總和 = 1'], ['Himmel／Mochi', '取最大者', true]];

  /** 圖片來源與授權（作者、授權連結、來源頁、修改紀錄）。外部連結只在使用者點擊時才開啟，頁面本身不會連線到外部網站。 */
  function link(href, text) { return el('a', { href: href, target: '_blank', rel: 'noopener noreferrer' }, text); }
  function creditLine(c, withChanges) {
    return [c.title + '｜作者：' + c.author + '｜授權：', link(c.licenseUrl, c.license), '｜', link(c.source, '來源頁'), withChanges ? '｜修改：' + c.changes : null];
  }
  function onFile(f, row) { // 只保留記憶體中的檔案參照；不讀成 Base64、不存縮圖、不寫入任何儲存空間
    if (!f) return false;
    if (!/^image\//.test(f.type)) { PG.ui.toast('請選擇圖片檔'); return false; }
    if (st.uploadUrl) URL.revokeObjectURL(st.uploadUrl);
    st.uploadUrl = URL.createObjectURL(f); st.uploadFile = f; st.uploadName = f.name;
    st.live = { kind: 'upload', url: st.uploadUrl, file: f, name: f.name };
    if (row) {
      if (!pickerBtns.upload) { var b = el('button', { type: 'button', class: 'thumb', 'aria-pressed': 'false', onclick: function () { selectImage('upload'); } }); pickerBtns.upload = b; row.insertBefore(b, row.lastChild); }
      pickerBtns.upload.innerHTML = '<img alt="" src="' + st.uploadUrl + '">'; pickerBtns.upload.append('我的影像');
    }
    return true;
  }
  function liveFileInput(id) {
    var inp = el('input', { type: 'file', accept: 'image/*', id: id, 'aria-label': '上傳鸚鵡照片（僅在本機處理）' });
    inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (f && onFile(f, pickerRow)) { st.autorun = false; rerenderPanel(); } });
    return inp;
  }

  /* ---------- 兩個真實推論模型共用同一個面板（buildLive）；差異都放在設定裡 ---------- */
  function pct2(x) { return (x * 100).toFixed(2) + '%'; }
  function infoLi(label, text) { return el('li', {}, el('b', {}, label), text); }
  var LIVE_CFG = {
    binary: {
      id: 'binary', nodeId: 'live-binary', live: function () { return PG.Live; }, classes: ['Himmel', 'Mochi'], colors: LIVE_COLORS, modelBytes: 44700658,
      modelTitle: '模型：Himmel／Mochi 二分類', infoTitle: '模型資訊與限制', flow: LIVE_FLOW, howtoExtra: null,
      finalText: function (d) { return ['模型最終預測：', el('b', {}, d.predicted), '（信心 ' + fmtLive(d.confidence) + '）']; },
      exifText: function (d) { return d.exifOrientation > 1 ? '・EXIF 方向 ' + d.exifOrientation + ' 已依訓練時的讀取方式處理（不旋轉）' : ''; },
      closedDemo: function (cur) { return [cur.note, cur.cat === 'outside' ? '模型沒有「都不是」可以選，仍然在 Himmel 與 Mochi 之間挑了一個。' : '']; },
      callouts: function () {
        return [el('div', { class: 'callout bad' }, el('b', {}, '封閉集合二分類：'), '這個模型只認得 Himmel 與 Mochi。如果照片是其他鸚鵡、其他動物或空鳥籠，它仍然只會在兩者中選一個，而且信心可能很高。信心高不等於一定正確。'),
          el('div', { class: 'callout warn' }, el('b', {}, '尚無準確率數據：'), '目前沒有此模型在原始獨立測試集上的準確率，這個結果不代表模型的辨識準確度。（下方「模型資訊與限制」中的 20 張照片功能驗證不是正式準確率。）')];
      },
      specInfo: function (sp) {
        return el('ul', { class: 'plain' },
          el('li', {}, '模型：' + sp.architecture), el('li', {}, '前處理：Resize(' + sp.preprocess.resizeShortSide + ') → CenterCrop(' + sp.preprocess.centerCrop + ') → ToTensor → Normalize（與訓練時相同；縮放演算法與 PIL 逐位元一致）'),
          el('li', {}, '類別順序：' + sp.classes.map(function (c, i) { return 'Index ' + i + '＝' + c; }).join('、') + (sp.classMapping.status === 'verified' ? '（已依原始訓練資料的 class_to_idx 核實）' : '（暫定，尚待原始訓練資料核實）')),
          sp.extraValidation ? el('li', { id: 'live-extra' }, el('b', {}, sp.extraValidation.name + '：'), sp.extraValidation.correct + '/' + sp.extraValidation.photos + ' 張辨識正確（Himmel ' + sp.extraValidation.himmel.photos + ' 張、Mochi ' + sp.extraValidation.mochi.photos + ' 張）。', el('b', {}, '這不是原始獨立測試集的正式準確率。')) : null,
          sp.limitations.map(function (t) { return el('li', {}, t); }));
      },
      specFail: '無法載入模型規格說明；模型為 Himmel／Mochi 封閉集合二分類 ResNet18。'
    },
    multi: {
      id: 'multi', nodeId: 'live-multi', live: function () { return PG.Live3; }, classes: ['Himmel', 'Mochi', 'Others'], colors: { Himmel: '#2f7de1', Mochi: '#d99a0b', Others: '#64748b' }, modelBytes: 44702710,
      modelTitle: '模型：Himmel／Mochi／Others 三分類', infoTitle: '模型效能、資料集與限制', howtoExtra: ['單標籤模型：', '一張照片只會得到一個答案。兩隻鳥同時入鏡（例如 Himmel 與 Mochi 同框）時，模型無法同時辨識兩隻，結果不可靠。'],
      flow: [['輸入影像', '瀏覽器內解碼、套用 EXIF 方向'], ['前處理', '等比例縮放 → 補邊成 224×224 → Normalize'], ['ResNet18', 'ImageNet 預訓練後微調'], ['Softmax', '3 個分數，總和 = 1'], ['Himmel／Mochi／Others', '取最大者', true]],
      finalText: function (d) { return ['模型最終預測：', el('b', {}, d.predicted), '（分數 ' + fmtLive(d.confidence) + '）']; },
      exifText: function (d) { return d.exifOrientation > 1 ? '・EXIF 方向 ' + d.exifOrientation + ' 已套用（與訓練時的 exif_transpose 相同）' : ''; },
      closedDemo: function (cur) {
        return cur.cat === 'multi' ? [cur.note] : ['這張照片的人工標記是「' + cur.truth + '」（不是 Himmel 或 Mochi）。三分類模型有 Others 可選，但 Others 只涵蓋訓練資料裡的「其他」，不是所有沒看過的東西，結果仍可能出錯。'];
      },
      callouts: function () {
        return [el('div', { class: 'callout warn', id: 'live-singlelabel' }, el('b', {}, '單標籤模型：'), '一張照片只會得到一個答案。如果照片裡有兩隻鳥同時入鏡（例如 Himmel 與 Mochi 同框），模型無法同時辨識兩隻，結果不可靠。'),
          el('div', { class: 'callout bad', id: 'live-closedset' }, el('b', {}, '封閉集合三分類：'), '只有 Himmel、Mochi、Others 三個輸出。Others 是用特定的「其他」影像訓練出來的類別，不是「所有沒看過的東西」；沒看過的影像仍可能被分到錯的類別，分數也可能很高。'),
          el('div', { class: 'callout warn', id: 'live-notcertain' }, el('b', {}, '分數不是確定的答案：'), 'Softmax 分數是模型在這三個選項之間的相對分數，不是絕對確定的機率，分數高也不等於一定正確。單張結果不代表模型準確率；整體成績見下方「模型效能、資料集與限制」。')];
      },
      specInfo: function (sp) {
        var m = sp.metrics, t = m.test, d = sp.dataset, cm = t.confusionMatrix, names = sp.classes, pc = t.perClass;
        function table(head, rows, id, cap) { return el('div', { class: 'table-scroll' }, el('table', { class: 'ctable m3', id: id }, el('caption', { class: 'sr-only' }, cap), el('thead', {}, el('tr', {}, head.map(function (h) { return el('th', { scope: 'col' }, h); }))), el('tbody', {}, rows))); }
        return el('div', { class: 'stack', style: 'gap:14px' },
          el('ul', { class: 'plain' }, infoLi('模型：', sp.architecture), infoLi('前處理：', '等比例縮放到 224×224 內（ImageOps.contain，雙線性）→ 以 ImageNet 平均色補邊並置中 → ToTensor → Normalize；先套用 EXIF 方向（與訓練程式的 eval 相同；縮放演算法與 PIL 逐位元一致）。與二分類不同，不裁切。'),
            infoLi('類別順序：', names.map(function (c, i) { return 'Index ' + i + '＝' + c; }).join('、') + (sp.classMapping.status === 'verified' ? '（依訓練程式的 class_to_idx）' : '（暫定）'))),
          el('section', { id: 'm3-perf', 'aria-label': '模型效能' }, el('h5', { style: 'margin:0 0 6px' }, '模型效能　', el('span', { class: 'badge real' }, '● 測試集 ' + t.n + ' 張的實測成績')),
            table(['指標', '數值'], [['Accuracy', pct2(t.accuracy)], ['Macro Precision', pct2(t.macroPrecision)], ['Macro Recall', pct2(t.macroRecall)], ['Macro F1-score', pct2(t.macroF1)], ['Macro AUROC（One-vs-Rest）', t.macroAuroc.toFixed(4)], ['挑戰測試集（質性參考）', m.challenge.correct + ' / ' + m.challenge.n]].map(function (r) { return el('tr', {}, el('th', { scope: 'row' }, r[0]), el('td', { 'data-label': r[0] }, r[1])); }), 'm3-metrics', '三分類模型的整體測試成績'),
            el('p', { class: 'muted', style: 'font-size:.85rem' }, '驗證集 Accuracy ' + pct2(m.validation.accuracy) + '（用來挑選最佳 epoch，成績偏樂觀）。' + m.challenge.note),
            table(['類別', 'Precision', 'Recall', 'F1-score', '張數'], names.map(function (c) { return el('tr', {}, el('th', { scope: 'row' }, c), el('td', { 'data-label': 'Precision' }, pct2(pc[c].precision)), el('td', { 'data-label': 'Recall' }, pct2(pc[c].recall)), el('td', { 'data-label': 'F1-score' }, pct2(pc[c].f1)), el('td', { 'data-label': '張數' }, String(pc[c].support))); }), 'm3-perclass', '各類別的測試成績'),
            table(['實際 ＼ 預測'].concat(names), cm.map(function (row, i) { return el('tr', {}, el('th', { scope: 'row' }, names[i]), row.map(function (v, j) { return el('td', { 'data-label': '預測 ' + names[j], class: i === j ? 'best' : '' }, String(v)); })); }), 'm3-cm', '測試集的混淆矩陣（列為實際類別、欄為預測類別）'),
            el('p', { class: 'muted', style: 'font-size:.85rem' }, 'Others 的四種來源在測試集的答對數：' + Object.keys(t.othersSubsets).map(function (k) { return k + ' ' + t.othersSubsets[k].correct + '/' + t.othersSubsets[k].n; }).join('、') + '。')),
          el('section', { id: 'm3-dataset', 'aria-label': '資料集' }, el('h5', { style: 'margin:0 0 6px' }, '資料集'),
            el('ul', { class: 'plain' }, infoLi('正式資料集：', d.total + ' 張（Himmel ' + d.classes.Himmel + '、Mochi ' + d.classes.Mochi + '、Others ' + d.classes.Others + '；Others 含' + Object.keys(d.others).map(function (k) { return k + ' ' + d.others[k]; }).join('、') + '）'),
              infoLi('切分：', 'Training ' + d.splits.train.n + '、Validation ' + d.splits.validation.n + '、Testing ' + d.splits.test.n + '（Testing：Himmel ' + d.splits.test.Himmel + '、Mochi ' + d.splits.test.Mochi + '、Others ' + d.splits.test.Others + '）；另有 ' + d.challenge + ' 張挑戰測試集。'),
              infoLi('切分方式：', d.splitPolicy + '。'), infoLi('資料來源：', d.note))),
          el('div', { class: 'callout warn', id: 'm3-known-failure' }, el('b', {}, sp.knownFailure.title + '：'), sp.knownFailure.description, ' ', sp.knownFailure.note),
          el('section', { id: 'm3-limits', 'aria-label': '模型限制' }, el('h5', { style: 'margin:0 0 6px' }, '限制'), el('ul', { class: 'plain' }, sp.limitations.map(function (x) { return el('li', {}, x); })),
            el('p', { class: 'muted', id: 'm3-compare-note', style: 'font-size:.88rem' }, el('b', {}, '與二分類的比較：'), sp.comparisonNote)));
      },
      specFail: '無法載入模型規格說明；模型為 Himmel／Mochi／Others 封閉集合三分類 ResNet18。'
    }
  };

  function buildLive(cfg) {
    var mine = ++tok, cur = st.live && st.live.file ? st.live : null, Lv = cfg.live();
    var imgHolder = el('div', {}), ctl = el('div', { class: 'btn-row', id: 'live-ctl' }), out = el('div', { 'aria-live': 'polite', id: 'live-out' }), samplesBox = el('div', { id: 'live-samples' }), specBox = el('div', { id: 'live-model-info' });
    function stale() { return mine !== tok; }

    // 左側：輸入影像（上傳或公開範例）
    if (cur) {
      var box = el('div', { class: 'imgbox' }, el('img', { src: cur.url, alt: (cur.kind === 'sample' ? '公開範例照片：' : '使用者上傳的影像：') + cur.name }), el('span', { class: 'badge ph ph-tag' }, cur.kind === 'sample' ? '公開範例照片' : '使用者上傳（僅本機預覽）'));
      imgHolder.append(box);
      if (cur.kind === 'sample' && cur.credit) imgHolder.append(el('p', { class: 'muted credit-line', id: 'live-credit' }, '照片：', creditLine(cur.credit, true)));
    } else imgHolder.append(el('div', { class: 'imgbox empty-img', id: 'live-empty' }, el('p', {}, el('b', {}, '尚未選擇影像'), el('br'), '請上傳一張照片，或選擇下方的公開範例照片。')));
    var upBtn = el('label', { class: 'btn upload-btn' + (cur ? '' : ' primary') }, cur ? '⬆ 更換照片' : '⬆ 上傳鸚鵡照片', liveFileInput('live-file'));

    // 公開範例照片：只顯示研究者授權公開的照片（assets/samples/manifest.json，由 PG Samples 驗證）；沒有授權的照片一律不顯示
    function drawGallery(items) {
      samplesBox.innerHTML = '';
      if (!items || !items.length) { samplesBox.append(el('p', { class: 'muted', id: 'live-samples-none', style: 'font-size:.88rem' }, location.protocol === 'file:' ? '公開範例照片與真實模型推論需要以本機伺服器（http://localhost）或公開網址開啟；目前是直接開啟檔案（file://）的基本教學模式，無法讀取範例照片。請改用「啟動-本機伺服器」或公開網址。' : '公開範例照片：目前尚未提供。（研究者指定並授權公開的照片後，點選即可直接推論，不需上傳。）')); return; }
      samplesBox.append(el('p', { class: 'muted', style: 'font-size:.88rem;margin:0 0 6px' }, '點選一張範例照片，再由真實的 ResNet18 模型辨識（不需上傳）。其中「陌生鸚鵡、其他鳥類、空鳥籠、非鳥類」是用來展示封閉集合分類的限制。'));
      var wrap = el('div', { class: 'sgroups' }); samplesBox.append(wrap);
      Samples.group(items).forEach(function (g) {
        wrap.append(el('div', { class: 'sgroup', 'data-cat': g.id },
          el('h5', {}, g.label, g.kind === 'outside' ? el('span', { class: 'badge ph' }, '不是 Himmel／Mochi') : null),
          el('div', { class: 'sgrid', role: 'group', 'aria-label': g.label + ' 範例照片' }, g.items.map(function (it) {
            var on = !!cur && cur.kind === 'sample' && cur.id === it.id;
            return el('button', { type: 'button', class: 'sthumb', 'data-sample': it.id, 'aria-pressed': String(on), 'aria-label': g.label + '：' + it.alt, title: it.alt, onclick: function () { pickSample(it); } },
              el('img', { alt: '', src: 'assets/samples/' + it.thumb, loading: 'lazy', decoding: 'async' }));
          }))));
      });
      var cr = items.filter(function (it) { return it.credit; });
      if (cr.length) samplesBox.append(el('details', { class: 'credits', id: 'live-credits' }, el('summary', {}, '圖片來源與授權資訊（' + cr.length + ' 張）'),
        el('p', { class: 'muted', style: 'font-size:.85rem' }, '範例照片來自 Wikimedia Commons，依各自的創用 CC 授權使用。本站已把照片縮小並移除 EXIF／GPS 等中繼資料；CC BY-SA 的照片，修改後的版本沿用相同授權。完整清單見 repository 的 IMAGE_CREDITS.md。'),
        el('ul', { class: 'plain', style: 'font-size:.85rem' }, cr.map(function (it) { return el('li', { 'data-credit': it.id }, it.alt + '：', creditLine(it.credit, true)); }))));
    }
    if (samplesCache) drawGallery(samplesCache.items); else samplesBox.append(el('p', { class: 'muted', id: 'live-samples-loading', style: 'font-size:.88rem' }, '載入範例照片清單…'));
    loadSamples().then(function (c) { if (!stale() && !samplesBox.querySelector('.sgroup, #live-samples-none')) drawGallery(c.items); });
    function pickSample(it) {
      var url = 'assets/samples/' + it.file;
      fetch(url).then(function (r) { if (!r.ok) throw new Error('找不到範例照片'); return r.blob(); }).then(function (b) {
        if (stale()) return;
        var y = window.scrollY; // 切換照片：重畫面板，但保持捲動位置；模型已載入時會自動重新推論，未載入時顯示「載入模型／執行」按鈕
        st.live = { kind: 'sample', id: it.id, url: url, file: b, name: it.alt, truth: it.truth, cat: it.kind, note: it.note, credit: it.credit }; st.autorun = false; rerenderPanel(); window.scrollTo(0, y);
        var box = document.getElementById('live-input'); if (box && box.getBoundingClientRect().top > innerHeight * 0.7) box.scrollIntoView({ block: 'start' });
        var again = document.querySelector('[data-sample="' + it.id + '"]'); if (again) again.focus({ preventScroll: true }); // 重畫面板後把鍵盤焦點放回所選縮圖
      }, function (e) { if (!stale()) fail(e); });
    }

    // 右側：模型資訊（未選影像前就顯示）、架構、按鈕、結果
    function chips() { return el('div', { class: 'chips', style: 'margin:6px 0 10px' }, el('span', { class: 'chip' }, 'ResNet18'), cfg.classes.map(function (c) { return el('span', { class: 'chip', style: 'color:' + cfg.colors[c] }, c); })); }
    var node = el('div', { class: 'stack', id: cfg.nodeId },
      el('section', { class: 'card', 'aria-label': '公開範例照片' }, el('h4', {}, '公開範例照片'), samplesBox),
      el('div', { class: 'grid-2' },
        el('section', { class: 'card', id: 'live-input', 'aria-label': '輸入影像' }, el('h4', {}, '輸入影像'), imgHolder, el('div', { style: 'margin-top:10px' }, upBtn),
          el('ul', { class: 'plain', id: 'live-howto', style: 'font-size:.9rem;margin-top:10px' },
            el('li', {}, '支援瀏覽器能開啟的 JPG／PNG／WebP 等影像；若無法開啟（例如部分 HEIC），請先轉成 JPG 或 PNG。'),
            el('li', {}, '建議鸚鵡清楚、佔畫面主要部分。照片只在您的瀏覽器內處理，不會上傳或儲存。'), cfg.howtoExtra ? el('li', { id: 'live-howto-extra' }, el('b', {}, cfg.howtoExtra[0]), cfg.howtoExtra[1]) : null)),
        el('section', { class: 'card', 'aria-label': '模型與推論' }, el('h4', {}, cfg.modelTitle), chips(), flow(cfg.flow), ctl, el('h4', { style: 'margin-top:12px' }, '預測結果'), out)),
      el('section', { class: 'card', 'aria-label': cfg.infoTitle }, el('h4', {}, cfg.infoTitle), specBox));

    function fail(e) { if (stale()) return; out.innerHTML = ''; out.append(el('div', { class: 'callout bad', role: 'alert' }, el('b', {}, '無法執行推論：'), e.message || String(e), ' ', el('button', { type: 'button', class: 'btn sm', id: 'live-retry', onclick: retry }, '重試'))); renderCtl(); }
    function render(r) {
      if (stale()) return; var d = r.data; out.innerHTML = '';
      PG.ui.add(out, bars(d.labels, d.probs, d.labels.map(function (l) { return cfg.colors[l] || '#64748b'; }), fmtLive), // 含條件式（可能為 null）的子節點：必須用 PG.ui.add，原生 append(null) 會顯示「null」文字
        el('div', { class: 'final', id: 'live-final' }, cfg.finalText(d)),
        d.probs.some(isExtreme) ? el('p', { class: 'muted', id: 'live-extreme-note', style: 'font-size:.85rem' }, '「> 99.9%」「< 0.1%」表示機率非常接近 100% 或 0%，不代表模型完全確定；分數高也不等於一定正確。') : null,
        cur && cur.kind === 'sample' && cur.truth ? el('div', { class: 'truth-box', id: 'live-truth' }, el('span', { class: 'badge ph' }, '人工標記'), ' ', el('b', {}, cur.truth), el('p', { class: 'muted', style: 'margin:4px 0 0;font-size:.85rem' }, '人工標記是研究者提供的照片內容，與上方「模型預測」是兩件事；單張結果不代表模型準確率。')) : null,
        cur && cur.kind === 'sample' && (cur.cat === 'outside' || cur.cat === 'multi') ? el('div', { class: 'callout', id: 'live-closed-demo' }, el('b', {}, '封閉集合限制展示：'), cfg.closedDemo(cur), '上方是模型真實的輸出，本網站沒有做任何修改。') : null,
        el('p', { class: 'muted', style: 'font-size:.85rem' }, '● 真實推論（ResNet18 ONNX，您的瀏覽器）・影像 ' + d.size.w + '×' + d.size.h + cfg.exifText(d) + '・前處理 ' + Math.round(d.preprocessMs) + ' ms・推論 ' + Math.round(d.inferMs) + ' ms'),
        cfg.callouts(d),
        d.classMappingStatus !== 'verified' ? el('div', { class: 'callout warn', id: 'live-mapping' }, el('b', {}, '類別對應暫定：'), cfg.classes.map(function (c, k) { return 'Index ' + k + '＝' + c; }).join('、') + ' 與模型輸出索引的對應尚待原始訓練資料核實。') : null);
      renderCtl();
    }
    function retry() { if (Lv.isReady()) { out.innerHTML = ''; out.append(el('p', { class: 'muted' }, '推論中…')); infer(); } else run(); }
    function infer() { return PG.Inference.predict(cfg.id, { type: 'upload', url: cur.url, file: cur.file }).then(render, fail); }

    function renderCtl() {
      ctl.innerHTML = '';
      var sp = Lv.support(), ready = Lv.isReady();
      if (ready) ctl.append(el('span', { class: 'badge live', id: 'live-ready' }, '✓ 模型已載入'));
      else ctl.append(el('button', { type: 'button', class: 'btn', id: 'live-load', disabled: !sp.ok, onclick: run }, '⬇ 載入模型（約 45 MB）'));
      ctl.append(el('button', { type: 'button', class: 'btn primary', id: 'live-run', disabled: !sp.ok || !cur, onclick: run }, '▶ 執行真實推論'));
    }
    function hint() {
      out.innerHTML = '';
      var sp = Lv.support();
      if (!sp.ok) { out.append(el('div', { class: 'callout warn' }, el('b', {}, '目前無法執行真實推論：'), sp.reason)); return; }
      if (!cur) { out.append(el('p', { class: 'muted', id: 'live-hint' }, '請先上傳照片或選擇公開範例照片。選好影像之前，這裡不會顯示任何預測機率。')); return; }
      if (Lv.isReady()) { out.append(el('p', { class: 'muted' }, '推論中…')); infer(); return; }
      out.append(el('p', { class: 'muted', id: 'live-hint' }, '按「▶ 執行真實推論」會先下載模型（約 45 MB，之後會快取，離線也能使用）再辨識。使用行動網路請留意流量。'));
    }
    function run() {
      var MB = (Lv.spec ? Lv.spec.onnx.bytes : cfg.modelBytes) / 1e6;
      var bar = el('div', { class: 'track', role: 'progressbar', 'aria-label': '模型下載進度', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, el('div', { class: 'fill', id: 'live-bar', style: 'width:0%' }));
      var msg = el('p', { id: 'live-stage', role: 'status' }, '正在準備推論引擎…'), pct = el('p', { class: 'muted', id: 'live-pct' }, '0%（0.0 / ' + MB.toFixed(1) + ' MB）');
      if (!Lv.isReady()) { out.innerHTML = ''; out.append(msg, bar, pct); }
      var names = { download: '下載模型中…（首次需要，之後會快取）', verify: '驗證模型完整性（SHA-256）…', init: '初始化推論引擎…' };
      Lv.load(function (f) { var b = out.querySelector('#live-bar'); if (b) { b.style.width = Math.round(f * 100) + '%'; bar.setAttribute('aria-valuenow', Math.round(f * 100)); pct.textContent = Math.round(f * 100) + '%（' + (f * MB).toFixed(1) + ' / ' + MB.toFixed(1) + ' MB）'; } },
        function (name) { if (!stale()) msg.textContent = names[name] || ''; }).then(function () {
        if (stale()) return; renderCtl();
        if (cur) { out.innerHTML = ''; out.append(el('p', { class: 'muted' }, '推論中…')); return infer(); }
        hint(); out.prepend(el('p', { id: 'live-loaded-note' }, '模型已載入，可以離線重複使用。'));
      }, fail);
    }

    Lv.loadSpec().then(function (sp) {
      if (stale()) return;
      specBox.innerHTML = '';
      specBox.append(cfg.specInfo(sp));
    }, function () { if (!stale()) { specBox.innerHTML = ''; specBox.append(el('p', { class: 'muted' }, cfg.specFail)); } });
    specBox.append(el('p', { class: 'muted' }, '載入模型說明中…'));

    renderCtl();
    if (st.autorun && cur) { st.autorun = false; run(); } else hint();
    return node;
  }


  function buildBinaryLive() { return buildLive(LIVE_CFG.binary); }

  /* ---------- 模型二：多類別分類（真實推論：Himmel／Mochi／Others ResNet18，ONNX；沒有模擬機率） ---------- */
  function modeSeg(label, cur, items, onpick, idp) {
    return el('div', { class: 'seg', role: 'group', 'aria-label': label, id: idp + '-mode' }, items.map(function (o) {
      return el('button', { type: 'button', id: idp + '-mode-' + o[0], 'aria-pressed': String(cur === o[0]), onclick: function () { if (cur !== o[0]) onpick(o[0]); } }, o[1] + ' ', el('small', {}, o[2]));
    }));
  }
  function multiLive() { return st.multiMode === 'live' && PG.Inference.hasLive('multi'); }
  function setMultiMode(m) { st.multiMode = m; rerenderPanel(); }
  function buildMulti() {
    var live = multiLive();
    return el('div', { class: 'stack' },
      el('div', { class: 'card' }, el('h3', {}, '模型二：多類別分類 Multi-class Classification', ' ', live ? el('span', { class: 'badge live' }, '● 真實模型推論') : PG.ui.simBadge()),
        modeSeg('多類別分類的運作模式', st.multiMode, [['live', '真實模型推論', 'Live Inference'], ['sim', '教學模擬', 'Simulation']], setMultiMode, 'multi'),
        el('p', { style: 'margin-top:10px' }, live ? '輸出三個選項：Himmel、Mochi、Others。照片由真實的 ResNet18 三分類模型（ONNX）辨識，推論完全在您的瀏覽器內執行：影像不會上傳到任何伺服器，也不會被儲存。三分類的前處理與二分類不同：會套用照片的 EXIF 方向，並把整張照片等比例縮放、補邊後送入模型，不裁切。' : '輸出三個選項：Himmel、Mochi、Others。多了 Others，模型才有機會說「都不是」。此模式使用共用示範影像與預先設定的三類示意分數，不是模型推論，也不會下載或執行真實模型。')),
      live ? buildLive(LIVE_CFG.multi) : buildMultiSim());
  }
  function buildMultiSim() {
    if (st.img === 'upload') {
      return el('div', { class: 'card', id: 'multi-sim-upload' }, el('div', { class: 'callout warn', role: 'status' }, el('b', {}, '教學模擬不會辨識上傳的影像。'), '教學模擬只使用示範影像與預先設定的分數，不會產生假的辨識結果。要辨識您上傳的照片，請改用「真實模型推論」。'),
        el('button', { type: 'button', class: 'btn primary', id: 'multi-to-live', style: 'margin-top:10px', onclick: function () { setMultiMode('live'); } }, '改用真實模型推論'));
    }
    return modelSection({
      id: 'multi', noHead: true,
      banner: el('div', { class: 'callout', id: 'multi-sim-banner' }, el('b', {}, '教學模擬：'), '下方分數是預先設定的示範資料，不是模型對這張影像的推論結果。想看真實 ResNet18 三分類模型的辨識，請切換到「真實模型推論」。'),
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
      id: 'yolo', title: 'YOLO：物件偵測教學示範',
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
        n.append(el('div', { class: 'callout warn' }, el('b', {}, '人工標註示範：'), '以上邊界框是人工預先標註的教學範例，不是真實 YOLO 推論結果。'));
        n.append(el('div', { class: 'callout' }, el('b', {}, '分類 vs. 偵測：'), '影像分類通常輸出整張照片的類別；物件偵測能同時定位多個物件，所以同時有兩隻鸚鵡時可以分別標出 Himmel 與 Mochi。'));
        return n;
      }
    });
  }

  /* ---------- 模型四：階層式分類 ---------- */
  var HC = { head1Yes: '#0b8a8a', head2Yes: '#7c3aed' };
  var CX = [85, 240, 395], OUTX = [20, 132, 244, 356];
  function T(x, y, s, txt, o) { o = o || {}; return '<text x="' + x + '" y="' + y + '" font-size="' + s + '" text-anchor="' + (o.anchor || 'middle') + '"' + (o.bold ? ' font-weight="800"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + (o.id ? ' id="' + o.id + '"' : '') + (o.fill ? ' style="fill:' + o.fill + '"' : '') + '>' + esc(txt) + '</text>'; }

  function hierSvg(cfg) {
    var s = '<svg class="arch" viewBox="0 0 480 842" role="img" aria-labelledby="archT archD"><title id="archT">' + esc(cfg.title) + '架構圖</title><desc id="archD">輸入影像通過一個共享 Backbone，三個平行的局部二元分類 Head 共用同一組特徵（各自的訓練資料範圍不同，Head 2 與 Head 3 為條件機率），再經路徑機率整合得到四個最終類別機率。</desc>';
    // 輸入
    s += '<rect class="box" x="130" y="8" width="220" height="52" rx="12"/>' + T(240, 40, 17, cfg.input, { bold: true });
    s += '<line class="flowline" x1="240" y1="60" x2="240" y2="92" stroke="var(--ink-2)" stroke-width="3"/>';
    // 共享 Backbone
    s += '<rect class="bb" x="20" y="92" width="440" height="128" rx="16"/>' + T(240, 120, 18, cfg.backbone.name, { bold: true }) + T(240, 142, 13.5, cfg.backbone.sub, { cls: 't2' });
    for (var i = 0; i < 5; i++) s += '<rect x="' + (40 + i * 84) + '" y="154" width="70" height="26" rx="6" fill="var(--primary)" opacity="' + (0.25 + i * 0.15) + '"/>';
    s += T(240, 204, 12, '只計算一次：三個 Head 共用同一組特徵（不是三個獨立模型）', { cls: 't2' });
    // 三個平行 Head
    cfg.heads.forEach(function (h, k) {
      var hx = CX[k], cp = k === 0 ? [HC.head1Yes, '#64748b'] : k === 1 ? [HC.head2Yes, '#16a34a'] : [cfg.classes[3].color, cfg.classes[2].color];
      s += '<line class="flowline" x1="' + hx + '" y1="220" x2="' + hx + '" y2="256" stroke="var(--primary)" stroke-width="3"/><polygon points="' + (hx - 5) + ',252 ' + (hx + 5) + ',252 ' + hx + ',260" fill="var(--primary)"/>';
      s += '<rect class="box" x="' + (hx - 70) + '" y="258" width="140" height="172" rx="12"/>' + T(hx, 280, 15, h.title, { bold: true }) + T(hx, 300, 13, h.task, { bold: true });
      s += T(hx, 318, 11, h.trainShort, { cls: 't2' }) + T(hx, 335, 11, h.cond, { fill: 'var(--accent)', bold: true });
      s += T(hx, 368, 21, h.id + ' = 0%', { bold: true, id: 'hv' + k });
      s += '<rect x="' + (hx - 58) + '" y="376" width="116" height="10" rx="5" fill="' + cp[1] + '"/><rect id="hb' + k + '" class="outbar" x="' + (hx - 58) + '" y="376" width="0" height="10" rx="5" fill="' + cp[0] + '"/>';
      s += '<text x="' + (hx - 60) + '" y="403" font-size="11.5"><tspan fill="' + cp[0] + '">■</tspan> ' + esc(h.yes) + ' <tspan id="hy' + k + '"></tspan></text>';
      s += '<text x="' + (hx - 60) + '" y="419" font-size="11.5"><tspan fill="' + cp[1] + '">■</tspan> ' + esc(h.no) + ' <tspan id="hn' + k + '"></tspan></text>';
      s += '<line class="flowline" x1="' + hx + '" y1="430" x2="' + hx + '" y2="468" stroke="var(--ink-2)" stroke-width="3"/>';
    });
    // 路徑機率整合
    s += '<rect class="bb" x="20" y="468" width="440" height="88" rx="14" style="stroke:var(--accent)"/>' + T(240, 494, 17, '路徑機率整合', { bold: true }) + T(240, 513, 12, 'Path Probability Integration', { cls: 't2' }) + T(240, 538, 12.5, '沿著路徑把各 Head 的機率相乘；四類機率相加 = 100%');
    // 四類輸出（含風險層級）
    cfg.classes.forEach(function (c, k) {
      var x = OUTX[k], cx = x + 52;
      s += '<line id="ol' + k + '" class="flowline" x1="' + cx + '" y1="556" x2="' + cx + '" y2="598" stroke="' + c.color + '" stroke-width="4"/>';
      s += '<rect id="ob' + k + '" class="box" x="' + x + '" y="598" width="104" height="168" rx="12"/>' + T(cx, 623, 15, c.name, { bold: true }) + T(cx, 639, 11, c.en, { cls: 't2' }) + T(cx, 655, 10.5, c.formula, { cls: 't2' });
      if (c.risk) s += T(cx, 674, 11.5, c.risk, { bold: true, fill: c.color });
      s += T(cx, 706, 22, '0%', { bold: true, id: 'ov' + k });
      s += '<rect x="' + (x + 10) + '" y="716" width="84" height="10" rx="5" fill="var(--surface-2)" stroke="var(--line)"/><rect id="of' + k + '" class="outbar" x="' + (x + 10) + '" y="716" width="0" height="10" rx="5" fill="' + c.color + '"/>';
      s += T(cx, 750, 12, '★ 機率最高', { bold: true, id: 'ot' + k });
    });
    s += T(240, 800, 19, '', { bold: true, id: 'final' }) + T(240, 826, 12, '圖上的線條粗細與顏色會隨您調整的示範機率即時改變', { cls: 't2' });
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
    var tc = cfg.classes[Metrics.PATH_KEYS.indexOf(top)];
    set('final', '最終預測：' + tc.name + '（' + fmt1(probs[top]) + '）' + (tc.risk ? '・' + tc.risk : ''));
    return probs;
  }

  function buildHierSim(modeKey) {
    var cfg = PG.HIERARCHY[modeKey], inputs = {}, outs = {}, formal = !!cfg.formal;
    var svgHost = el('div', { html: hierSvg(cfg) });
    var calc = el('div', { class: 'calc-lines', 'aria-live': 'polite' }), finalBox = el('div', { 'aria-live': 'polite' }), hsBox = el('div', { id: 'oral-hardsoft', 'aria-live': 'polite' });

    var sliders = cfg.heads.map(function (h) {
      var o = el('output', { for: 'sl-' + h.id }, '');
      var inp = el('input', { type: 'range', min: 0, max: 100, step: 1, id: 'sl-' + h.id, value: Math.round(st.p[h.id] * 100), 'aria-label': h.sliderLabel });
      inp.addEventListener('input', function () { st.p[h.id] = Number(inp.value) / 100; refresh(); });
      inputs[h.id] = inp; outs[h.id] = o;
      return el('div', { class: 'slider-row' }, el('label', { for: 'sl-' + h.id }, h.sliderLabel, o), inp);
    });

    function refresh() {
      var probs = updateHier(svgHost, cfg), p = st.p, top = Metrics.topClass(probs), tc = cfg.classes[Metrics.PATH_KEYS.indexOf(top)];
      cfg.heads.forEach(function (h) { outs[h.id].textContent = Math.round(p[h.id] * 100) + '%'; inputs[h.id].value = Math.round(p[h.id] * 100); });
      calc.innerHTML = '';
      cfg.classes.forEach(function (c, k) {
        var sub = c.formula.replace(/p(\d)/g, function (_, d) { return p['p' + d].toFixed(2); });
        calc.append(el('div', { style: 'border-color:' + c.color }, c.name + (c.en !== c.name ? ' ' + c.en : '') + ' = ' + c.formula + ' = ' + sub + ' = ' + fmt1(probs[Metrics.PATH_KEYS[k]])));
      });
      var sum = Metrics.PATH_KEYS.reduce(function (a, k) { return a + probs[k]; }, 0);
      calc.append(el('div', { style: 'border-color:var(--ink-2)' }, '四類合計 = ' + (sum * 100).toFixed(1) + '%'));
      if (formal) {
        var names = cfg.classes.map(function (c) { return c.name; }), hi = p.p1 < 0.5 ? 0 : p.p2 < 0.5 ? 1 : p.p3 < 0.5 ? 2 : 3, si = Metrics.PATH_KEYS.indexOf(top);
        hsBox.innerHTML = '';
        hsBox.append(el('p', { style: 'margin:0 0 6px' }, el('b', {}, 'Hard Hierarchical（固定 0.5 門檻）：'), 'p1 ' + (p.p1 >= 0.5 ? '≥' : '<') + ' 0.5' + (hi > 0 ? '，p2 ' + (p.p2 >= 0.5 ? '≥' : '<') + ' 0.5' : '') + (hi > 1 ? '，p3 ' + (p.p3 >= 0.5 ? '≥' : '<') + ' 0.5' : '') + ' → ', el('b', {}, names[hi])),
          el('p', { style: 'margin:0 0 6px' }, el('b', {}, 'Soft Hierarchical（四類路徑機率 Argmax，正式決策）：'), el('b', {}, names[si])),
          el('div', { class: 'callout ' + (hi === si ? '' : 'warn'), id: 'oral-hs-note' }, hi === si ? '兩種方式在這組示範機率下結果相同。' : '兩種方式結果不同：Hard 在每一關只看是否過 0.5，Soft 則把整條路徑的機率相乘後再比較。這是教學比較，不是模型輸出。'));
      }
      finalBox.innerHTML = '';
      finalBox.append(el('div', { class: 'final' }, '機率最高的類別：', el('b', {}, tc.name + (tc.en !== tc.name ? ' ' + tc.en : '')), '（' + fmt1(probs[top]) + '）', tc.risk ? ['・', el('b', {}, tc.risk)] : null));
    }

    var resetBtn = el('button', { type: 'button', class: 'btn sm', onclick: function () { st.p = { p1: 0.95, p2: 0.90, p3: 0.20 }; refresh(); } }, '回到預設 95／90／20');
    var chips = el('div', { class: 'chips' });
    if (!formal) chips.append(el('button', { type: 'button', class: 'btn sm', onclick: function () {
      PG.Inference.predict('hier', curInput()).then(function (r) {
        if (!r.supported) { PG.ui.toast('上傳影像無法載入教學數值'); return; }
        st.p = { p1: r.data.p1, p2: r.data.p2, p3: r.data.p3 }; refresh(); PG.ui.toast('已載入「' + curImage().name + '」的教學模擬數值');
      });
    } }, '載入目前影像的教學數值'));
    chips.append(resetBtn);

    var headTable = !formal ? null : el('section', { class: 'card real-zone', 'aria-label': '三個分類 Head 的任務' },
      el('h3', {}, '三個分類 Head 的任務', ' ', el('span', { class: 'badge real' }, '● 正式研究架構')),
      el('div', { class: 'table-scroll' }, el('table', { class: 'ctable txt', id: 'head-table' }, el('caption', { class: 'sr-only' }, '三個分類 Head 的任務、輸出機率與訓練資料'),
        el('thead', {}, el('tr', {}, ['Head', '分類任務', '輸出機率', '訓練資料'].map(function (h) { return el('th', { scope: 'col' }, h); }))),
        el('tbody', {}, cfg.heads.map(function (h) { return el('tr', {}, el('th', { scope: 'row' }, h.code), el('td', {}, h.task), el('td', {}, h.output), el('td', {}, h.train)); })))),
      el('div', { class: 'callout keep' }, el('b', {}, '條件式機率：'), 'p2 不是「所有影像中高風險的機率」，而是「已知為異常時，高風險的機率」；p3 也不是「所有影像中口腔癌的機率」，而是「已知為高風險時，口腔癌的機率」。所以最終類別機率要沿路徑相乘。'));

    var M = PG.HIER_MOTIVATION;
    var root = el('div', { class: 'stack' },
      el('div', { class: 'card' },
        el('h3', {}, cfg.title, ' ', formal ? el('span', { class: 'badge real' }, '● 正式研究架構') : null, ' ', PG.ui.simBadge()),
        el('div', { class: 'muted', style: 'margin:-4px 0 8px' }, cfg.en, formal ? '　｜　紫色虛線標籤：互動機率為教學模擬' : ''),
        el('p', {}, cfg.intro), cfg.keyFacts.length ? el('ul', { class: 'plain' }, cfg.keyFacts.map(function (t) { return el('li', {}, t); })) : null,
        el('p', { class: 'muted', style: 'margin-top:10px' }, cfg.note)),
      headTable,
      el('div', { class: 'hier-grid' },
        el('section', { class: 'card', 'aria-label': '動態架構圖' }, el('h4', {}, '動態架構圖'), svgHost,
          el('div', { class: 'callout warn' }, el('b', {}, '注意：'), '這不是三個 CNN 依序執行。影像只通過共享 Backbone 一次，三個 Head 是 Backbone 上並列的局部二元分類 Head。')),
        el('div', { class: 'stack' },
          el('section', { class: 'card sim-zone', 'aria-label': '路徑機率互動模擬' }, el('h4', {}, '路徑機率互動模擬 ', PG.ui.simBadge()),
            el('p', { class: 'muted' }, '調整三個分類 Head 的示範輸出機率，觀察四類最終機率如何變化。'), sliders, chips, finalBox,
            el('div', { class: 'callout', role: 'note' }, '以下為使用者設定的教學模擬結果，非正式研究模型的實際推論。')),
          el('section', { class: 'card', 'aria-label': '計算過程' }, el('h4', {}, '計算過程（教學模擬）'), calc),
          formal ? el('section', { class: 'card', 'aria-label': 'Hard 與 Soft 比較' }, el('h4', {}, 'Hard ／ Soft 階層式比較（教學）'), hsBox) : null)),
      el('section', { class: 'card', 'aria-label': '研究動機' },
        el('h3', {}, '為什麼採用階層式分類？'),
        el('ol', { class: 'plain' }, M.items.map(function (it) { return el('li', {}, el('b', {}, it[0] + '：'), it[1]); })), el('div', { class: 'callout' }, M.caution)));
    refresh();
    return root;
  }

  /* ---------- ④ 教學模擬：五階段、六類別（與真實鸚鵡模型同架構；機率公式一律使用 HierLib，不另寫一套） ---------- */
  var P5_DEFAULT = [0.95, 0.90, 0.85, 0.80, 0.70];
  var H5X = [105, 260, 415], H5X2 = [182, 338], H5LX = [105, 260, 415];
  function hierSvg5(cfg) {
    var s = '<svg class="arch" id="arch5" viewBox="0 0 520 1220" role="img" aria-labelledby="archT archD"><title id="archT">五階段六類別階層式分類架構圖（教學模擬）</title><desc id="archD">輸入影像通過一個共享 Backbone，五個平行的二元分類頭（S1 到 S5）共用同一組特徵，再以路徑機率整合成六個最終類別並取最大者。</desc>';
    function arrow(x, y, dir) { return dir === 'r' ? '<polygon points="' + (x - 6) + ',' + (y - 5) + ' ' + (x - 6) + ',' + (y + 5) + ' ' + x + ',' + y + '" fill="var(--primary)"/>' : dir === 'l' ? '<polygon points="' + (x + 6) + ',' + (y - 5) + ' ' + (x + 6) + ',' + (y + 5) + ' ' + x + ',' + y + '" fill="var(--primary)"/>' : '<polygon points="' + (x - 5) + ',' + (y - 8) + ' ' + (x + 5) + ',' + (y - 8) + ' ' + x + ',' + y + '" fill="var(--primary)"/>'; }
    s += '<rect class="box" x="150" y="8" width="220" height="52" rx="12"/>' + T(260, 40, 17, cfg.input, { bold: true }) + '<line class="flowline" x1="260" y1="60" x2="260" y2="92" stroke="var(--ink-2)" stroke-width="3"/>';
    s += '<rect class="bb" x="20" y="92" width="480" height="128" rx="16"/>' + T(260, 120, 18, cfg.backbone.name, { bold: true }) + T(260, 142, 13, cfg.backbone.sub, { cls: 't2' });
    for (var i = 0; i < 5; i++) s += '<rect x="' + (40 + i * 92) + '" y="154" width="76" height="26" rx="6" fill="var(--primary)" opacity="' + (0.25 + i * 0.15) + '"/>';
    s += T(260, 204, 12, '只計算一次：五個 Head 平行共用同一組特徵（不是五個 CNN 依序執行）', { cls: 't2' });
    function head(h, k, cx, y0) {
      var tp = h.task.split(' vs '), t = '<rect class="box" x="' + (cx - 70) + '" y="' + y0 + '" width="140" height="172" rx="12"/>' + T(cx, y0 + 22, 15, h.code, { bold: true }) + T(cx, y0 + 40, 12, tp[0], { bold: true }) + T(cx, y0 + 55, 12, 'vs ' + tp[1], { bold: true });
      t += T(cx, y0 + 72, 11.5, '訓練：' + h.trainShort, { cls: 't2' }) + T(cx, y0 + 88, 11.5, h.cond, { fill: 'var(--accent)', bold: true });
      t += T(cx, y0 + 117, 21, h.id + ' = 0%', { bold: true, id: 'hv' + k });
      t += '<rect x="' + (cx - 58) + '" y="' + (y0 + 125) + '" width="116" height="10" rx="5" fill="#64748b"/><rect id="hb' + k + '" class="outbar" x="' + (cx - 58) + '" y="' + (y0 + 125) + '" width="0" height="10" rx="5" fill="var(--primary)"/>';
      t += '<text x="' + (cx - 62) + '" y="' + (y0 + 152) + '" font-size="11.5"><tspan fill="var(--primary)">■</tspan> ' + esc(h.yes) + ' <tspan id="hy' + k + '"></tspan></text>';
      t += '<text x="' + (cx - 62) + '" y="' + (y0 + 167) + '" font-size="11.5"><tspan fill="#64748b">■</tspan> ' + esc(h.no) + ' <tspan id="hn' + k + '"></tspan></text>';
      return t;
    }
    [0, 1, 2].forEach(function (k) { var cx = H5X[k]; s += '<line class="flowline" x1="' + cx + '" y1="220" x2="' + cx + '" y2="250" stroke="var(--primary)" stroke-width="3"/>' + arrow(cx, 258, 'd') + head(cfg.heads[k], k, cx, 258); });
    s += '<path class="flowline" d="M20 186 H10 V556 H106" fill="none" stroke="var(--primary)" stroke-width="3"/>' + arrow(112, 556, 'r') + '<path class="flowline" d="M500 186 H510 V556 H414" fill="none" stroke="var(--primary)" stroke-width="3"/>' + arrow(408, 556, 'l');
    [3, 4].forEach(function (k) { s += head(cfg.heads[k], k, H5X2[k - 3], 470); });
    s += '<path d="M105 430 V448 H415 V430 M260 430 V690 M182 642 V662 H338 V642" fill="none" stroke="var(--ink-2)" stroke-width="3"/>' + arrow(260, 690, 'd');
    s += '<rect class="bb" x="20" y="690" width="480" height="88" rx="14" style="stroke:var(--accent)"/>' + T(260, 716, 17, '路徑機率整合', { bold: true }) + T(260, 735, 12, 'Path Probability Integration', { cls: 't2' }) + T(260, 760, 12.5, '沿路徑把五個 Head 的條件機率相乘：六類機率總和 = 100%', { cls: 't2' });
    var pos = [[H5LX[0], 818], [H5LX[1], 818], [H5LX[2], 818], [H5LX[0], 990], [H5LX[1], 990], [H5LX[2], 990]];
    var lines = ['M105 778 V818', 'M260 778 V818', 'M415 778 V818', 'M24 770 V1040 H33', 'M182 778 V1040 H188', 'M502 770 V1040 H487'];
    cfg.classes.forEach(function (c, k) {
      var cx = pos[k][0], y0 = pos[k][1], x = cx - 72;
      s += '<path id="ol' + k + '" class="flowline" d="' + lines[k] + '" fill="none" stroke="' + c.color + '" stroke-width="4"/>';
      s += '<rect id="ob' + k + '" class="box" x="' + x + '" y="' + y0 + '" width="144" height="150" rx="12"/>' + T(cx, y0 + 25, 14, c.name, { bold: true }) + T(cx, y0 + 41, 11, c.en, { cls: 't2' }) + T(cx, y0 + 57, 10, c.formula, { cls: 't2' });
      s += T(cx, y0 + 96, 22, '0%', { bold: true, id: 'ov' + k });
      s += '<rect x="' + (x + 12) + '" y="' + (y0 + 106) + '" width="120" height="10" rx="5" fill="var(--surface-2)" stroke="var(--line)"/><rect id="of' + k + '" class="outbar" x="' + (x + 12) + '" y="' + (y0 + 106) + '" width="0" height="10" rx="5" fill="' + c.color + '"/>';
      s += T(cx, y0 + 138, 12, '★ 機率最高', { bold: true, id: 'ot' + k });
    });
    s += T(260, 1182, 19, '', { bold: true, id: 'final' }) + T(260, 1206, 12, '線條粗細與顏色會隨您調整的示範機率即時改變', { cls: 't2' });
    return s + '</svg>';
  }

  /** 由五個示範機率算六類：一律使用 HierLib（leafProbs／argmax／hard）；顯示順序為路徑順序（索引 = 5 − LEAVES 索引） */
  function sim5Calc(p) {
    var leaf = HierLib.leafProbs(p), top = HierLib.argmax(leaf), hard = HierLib.hard(p, HierLib.HARD_THRESHOLD);
    return { leaf: leaf, path: [5, 4, 3, 2, 1, 0].map(function (i) { return leaf[i]; }), topPath: 5 - top, top: top, hard: hard, soft: HierLib.soft(p) };
  }
  function updateHier5(host, cfg, p) {
    var c = sim5Calc(p), set = function (id, t) { var n = host.querySelector('#' + id); if (n) n.textContent = t; };
    p.forEach(function (v, k) { set('hv' + k, cfg.heads[k].id + ' = ' + Math.round(v * 100) + '%'); host.querySelector('#hb' + k).setAttribute('width', 116 * v); set('hy' + k, fmt1(v)); set('hn' + k, fmt1(1 - v)); });
    c.path.forEach(function (v, k) {
      set('ov' + k, fmt1(v)); host.querySelector('#of' + k).setAttribute('width', 120 * v);
      var ln = host.querySelector('#ol' + k); ln.setAttribute('stroke-width', 2 + v * 18); ln.style.opacity = 0.25 + v * 0.75;
      var b = host.querySelector('#ob' + k), isTop = k === c.topPath; b.style.stroke = isTop ? cfg.classes[k].color : ''; b.style.strokeWidth = isTop ? 4 : ''; host.querySelector('#ot' + k).style.opacity = isTop ? 1 : 0;
    });
    set('final', '最終預測：' + cfg.classes[c.topPath].name + '（' + fmt1(c.path[c.topPath]) + '）');
    return c;
  }
  function buildHierSim5() {
    var cfg = PG.HIERARCHY.parrot, inputs = {}, outs = {};
    var svgHost = el('div', { html: hierSvg5(cfg) }), calc = el('div', { class: 'calc-lines', id: 'sim5-calc', 'aria-live': 'polite' }), finalBox = el('div', { 'aria-live': 'polite', id: 'sim5-final' }), hsBox = el('div', { id: 'sim5-hardsoft', 'aria-live': 'polite' });
    var sliders = cfg.heads.map(function (h, k) {
      var o = el('output', { for: 'sl-' + h.id }, '');
      var inp = el('input', { type: 'range', min: 0, max: 100, step: 1, id: 'sl-' + h.id, value: Math.round(st.p5[k] * 100), 'aria-label': h.sliderLabel });
      inp.addEventListener('input', function () { st.p5[k] = Number(inp.value) / 100; refresh(); });
      inputs[h.id] = inp; outs[h.id] = o;
      return el('div', { class: 'slider-row' }, el('label', { for: 'sl-' + h.id }, h.sliderLabel, o), inp);
    });
    function refresh() {
      var p = st.p5, c = updateHier5(svgHost, cfg, p), tc = cfg.classes[c.topPath];
      cfg.heads.forEach(function (h, k) { outs[h.id].textContent = Math.round(p[k] * 100) + '%'; inputs[h.id].value = Math.round(p[k] * 100); });
      calc.innerHTML = '';
      cfg.classes.forEach(function (cl, k) {
        var sub = cl.formula.replace(/p(\d)/g, function (_, d) { return p[+d - 1].toFixed(2); });
        calc.append(el('div', { style: 'border-color:' + cl.color }, cl.name + ' = ' + cl.formula + ' = ' + sub + ' = ' + fmt1(c.path[k])));
      });
      calc.append(el('div', { style: 'border-color:var(--ink-2)' }, '六類合計 = ' + (c.leaf.reduce(function (a, b) { return a + b; }, 0) * 100).toFixed(1) + '%'));
      finalBox.innerHTML = '';
      finalBox.append(el('div', { class: 'final' }, '機率最高的類別（六類 Argmax）：', el('b', {}, tc.name), '（' + fmt1(c.path[c.topPath]) + '）'), el('p', { class: 'muted', style: 'margin:6px 0 0' }, '對應三類：', el('b', {}, c.soft.three)));
      var hardIdx = 5 - c.hard.leafIndex, passes = p.map(function (v, k) { return 'p' + (k + 1) + (v >= 0.5 ? ' ≥ ' : ' < ') + '0.5'; });
      hsBox.innerHTML = '';
      hsBox.append(el('p', { style: 'margin:0 0 6px' }, el('b', {}, 'Hard Hierarchical（固定 0.5 門檻）：'), passes.slice(0, Math.min(5, c.hard.leafIndex === 5 ? 1 : c.hard.leafIndex === 4 ? 2 : c.hard.leafIndex === 3 ? 3 : c.hard.leafIndex === 2 ? 4 : 5)).join('，') + ' → ', el('b', {}, cfg.classes[hardIdx].name)),
        el('p', { style: 'margin:0 0 6px' }, el('b', {}, 'Soft Hierarchical（六類路徑機率 Argmax，正式決策）：'), el('b', {}, tc.name)),
        el('div', { class: 'callout ' + (hardIdx === c.topPath ? '' : 'warn'), id: 'sim5-hs-note' }, hardIdx === c.topPath ? '兩種方式在這組示範機率下結果相同。' : '兩種方式結果不同：Hard 在每一關只看是否過 0.5，Soft 則把整條路徑的機率相乘後再比較。這是教學比較，不是模型輸出。'));
    }
    var chips = el('div', { class: 'chips' },
      el('button', { type: 'button', class: 'btn sm', id: 'sim5-load', onclick: function () {
        var im = curImage(); if (!im || !im.sim || !im.sim.hier5) { PG.ui.toast('上傳影像無法載入教學數值'); return; }
        st.p5 = im.sim.hier5.slice(); refresh(); PG.ui.toast('已載入「' + im.name + '」的教學模擬數值（預先設定，不是模型推論）');
      } }, '載入目前影像的教學數值'),
      el('button', { type: 'button', class: 'btn sm', id: 'sim5-reset', onclick: function () { st.p5 = P5_DEFAULT.slice(); refresh(); } }, '回到預設 95／90／85／80／70'));
    var im0 = curImage();
    var root = el('div', { class: 'stack' },
      el('div', { class: 'card' }, el('h3', {}, cfg.title, ' ', PG.ui.simBadge()), el('div', { class: 'muted', style: 'margin:-4px 0 8px' }, cfg.en), el('p', {}, cfg.intro),
        el('div', { class: 'callout', id: 'sim5-defs' }, el('b', {}, '五個 Head 的正類：'), 'S1 Bird、S2 Parrot、S3 Budgerigar、S4 Own Budgerigar、S5 Himmel（p5 是 Himmel 的機率，不是 Mochi）。'), el('p', { class: 'muted', style: 'margin-top:10px' }, cfg.note)),
      el('div', { class: 'hier-grid' },
        el('section', { class: 'card', 'aria-label': '動態架構圖' }, el('h4', {}, '動態架構圖'), svgHost,
          el('div', { class: 'callout warn' }, el('b', {}, '注意：'), '這不是五個 CNN 依序執行。影像只通過共享 Backbone 一次，五個 Head 是 Backbone 上並列的二元分類頭。')),
        el('div', { class: 'stack' },
          el('section', { class: 'card sim-zone', 'aria-label': '路徑機率互動模擬' }, el('h4', {}, '路徑機率互動模擬 ', PG.ui.simBadge()),
            el('p', { class: 'muted' }, '調整五個分類頭的示範輸出機率，觀察六類最終機率如何變化；也可載入目前影像的預設教學數值。'), sliders, chips, finalBox,
            el('div', { class: 'callout', role: 'note' }, '以下為使用者設定或預先設定的教學模擬結果，非真實模型的實際推論。'),
            im0 && st.img !== 'upload' && im0.multiBird ? el('div', { class: 'callout warn' }, el('b', {}, '同框限制：'), '分類模型一次只輸出整張影像的一個答案，兩隻鳥同框時結果不可靠。') : null,
            im0 && st.img !== 'upload' && im0.id === 'blurry' ? el('div', { class: 'callout warn' }, el('b', {}, '模糊或遮擋：'), '影像品質不佳時，各階段分數都可能不可靠。') : null),
          el('section', { class: 'card', 'aria-label': '計算過程' }, el('h4', {}, '計算過程（教學模擬）'), calc),
          el('section', { class: 'card', 'aria-label': 'Hard 與 Soft 比較' }, el('h4', {}, 'Hard ／ Soft 階層式比較（教學）'), hsBox))));
    refresh();
    return root;
  }

  /* 模型④：真實推論面板（js/tab2-hier.js）＋ 原有的教學模擬（口腔病灶三階段類比，預先設定的示範資料） */
  var hierEnv = { st: function () { return st; }, newTok: function () { return ++tok; }, isCurrent: function (t) { return t === tok; }, creditLine: creditLine, liveFileInput: liveFileInput, loadSamples: loadSamples,
    samplesCache: function () { return samplesCache; }, rerender: function () { rerenderPanel(); }, flow: flow };
  function hierLive() { return st.hierView === 'parrot'; }
  function setHierView(v) { if (st.hierView === 'parrot' && v !== 'parrot') leaveHier(); st.hierView = v; rerenderPanel(); }
  function buildHier() {
    var v = st.hierView, bar = el('div', { class: 'card' },
      el('h3', {}, '模型四：階層式分類 Hierarchical Classification', ' ', v === 'parrot' ? el('span', { class: 'badge live' }, '● 鸚鵡真實模型推論') : v === 'oral' ? el('span', { class: 'badge ph' }, '研究架構展示・非醫療推論') : PG.ui.simBadge()),
      modeSeg('階層式分類的展示模式', v, [['parrot', '鸚鵡真實模型', 'Parrot Live Inference'], ['oral', '口腔癌研究展示', 'Oral Cancer Research'], ['sim', '教學模擬', 'Simulation']], setHierView, 'hier'));
    if (v === 'parrot') return el('div', { class: 'stack' }, PG.tab2Hier.build(hierEnv, bar));
    if (v === 'oral') return el('div', { class: 'stack' }, bar,
      el('div', { class: 'callout bad', id: 'oral-disclaimer', role: 'note' }, el('b', {}, '重要聲明：'), '本區為口腔癌研究架構及條件機率教學展示，並非真實醫療影像推論，不提供醫療診斷。網站不含任何醫療影像、病患資料或醫療模型權重，下方滑桿的數值是您自行設定的示範機率。'),
      buildHierSim('oral'), formalCompare());
    return el('div', { class: 'stack' }, bar,
      el('div', { class: 'callout', id: 'hier-sim-banner' }, el('b', {}, '教學模擬：'), '以下是預先設定的示範資料與互動滑桿（五階段、六類別，與真實鸚鵡模型同架構），不是模型推論，也不會下載或執行任何真實模型。'),
      buildHierSim5());
  }

  /* ---------- 四種模型綜合比較 ---------- */
  function yn(c) { var m = { yes: ['yes', '是'], no: ['no', '否'], partial: ['partial', '部分'] }[c.v]; return [el('span', { class: 'yn ' + m[0] }, m[1]), c.t]; }
  function formalCompare() {
    var C = PG.RESEARCH_COMPARE, best = function (k) { return Math.max.apply(null, C.models.map(function (m) { return m[k]; })); };
    var cols = [['acc', 'Accuracy', function (v) { return v.toFixed(1) + '%'; }], ['recall', 'Oral Cancer Recall', function (v) { return v.toFixed(1) + '%'; }], ['auc', 'AUROC', function (v) { return v.toFixed(3); }]];
    var head = el('tr', {}, el('th', { scope: 'col' }, '模型'), cols.map(function (c) { return el('th', { scope: 'col' }, c[1]); }), el('th', { scope: 'col' }, 'p-value（vs 本研究）'));
    var body = C.models.map(function (m) {
      return el('tr', { class: m.ours ? 'ours' : '' }, el('th', { scope: 'row' }, m.name, m.ours ? [' ', el('span', { class: 'badge real' }, '本研究')] : null),
        cols.map(function (c) { var top = m[c[0]] === best(c[0]); return el('td', { class: top ? 'best' : '', 'data-label': c[1] }, c[2](m[c[0]]), top ? ' ★' : ''); }),
        el('td', { class: m.sig ? 'sig' : '', 'data-label': 'p-value（vs 本研究）' }, m.p, m.sig ? ' （顯著）' : ''));
    });
    return el('section', { class: 'card real-zone', 'aria-labelledby': 'h-fc', id: 'formal-compare' },
      el('h3', { id: 'h-fc' }, C.title, ' ', el('span', { class: 'badge real' }, '● 正式研究數據')),
      el('p', { class: 'muted' }, C.source), el('div', { class: 'table-scroll' }, el('table', { class: 'ctable fc' }, el('caption', { class: 'sr-only' }, C.title), el('thead', {}, head), el('tbody', {}, body))),
      el('p', { class: 'muted', style: 'font-size:.88rem' }, '★ 僅標註 Accuracy、Oral Cancer Recall、AUROC 三項效能指標的最高值；p-value 不標註最高值。', C.pNote),
      el('ul', { class: 'plain' }, C.points.map(function (t) { return el('li', {}, t); })));
  }
  function buildCompare() {
    var C = PG.MODEL_COMPARE;
    return el('div', { class: 'stack' }, formalCompare(),
      el('div', { class: 'card sim-zone' }, el('h3', {}, '四種方法的教學比較', ' ', PG.ui.simBadge(), ' ', el('span', { class: 'badge ph' }, '概念比較，非實驗結果')), el('p', {}, C.disclaimer)),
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
  var SUBS = [{ id: 'binary', label: '① 二元分類' }, { id: 'multi', label: '② 多類別分類' }, { id: 'yolo', label: '③ YOLO 偵測示範' }, { id: 'hier', label: '④ 階層式分類 ★' }, { id: 'compare', label: '綜合比較' }];
  var BUILD = { binary: buildBinary, multi: buildMulti, yolo: buildYolo, hier: buildHier, compare: buildCompare };
  var panel, tabsApi, curSub, onSubCb, pickerBtns = {}, noteBox, pickerCard, pickerRow;

  /** 離開第四分頁（切換子分頁、切換 Part、重設）：使舊的非同步結果失效，並取消下載／安全釋放階層式模型的 Session */
  function leaveHier() { if (st && st.hl) { st.hl.req++; st.hl.phase = 'idle'; } tok++; if (PG.LiveHier) PG.LiveHier.dispose().catch(function () {}); }
  function showPanel(id) { if (curSub === 'hier' && id !== 'hier') leaveHier(); curSub = id; panel.innerHTML = ''; panel.setAttribute('aria-labelledby', 't2-tab-' + id); panel.append(BUILD[id]()); PG.ui.compactIntros(panel); syncChrome(); }
  function syncChrome() { var live = (curSub === 'binary' && binLive()) || (curSub === 'multi' && multiLive()) || (curSub === 'hier' && st.hierView !== 'sim'); var oral = curSub === 'hier' && st.hierView === 'oral'; if (pickerCard) pickerCard.hidden = live || oral; PG.ui.setMode(live && !oral ? 'live' : 'sim'); }
  function rerenderPanel() { showPanel(curSub); }
  function selectImage(id) {
    st.img = id; Object.keys(pickerBtns).forEach(function (k) { pickerBtns[k].setAttribute('aria-pressed', k === id); });
    noteBox.innerHTML = ''; if (id === 'upload') noteBox.append(el('div', { class: 'callout', role: 'status' }, el('b', {}, '您的影像只在瀏覽器內處理，不會上傳或儲存。'), '「① 二元分類」（切換到「真實模型推論」）與「② 多類別分類」可以對它執行真實推論（Himmel／Mochi ResNet18）；「④ 階層式分類」也可以對它執行真實推論（需先選擇並下載 Backbone）；YOLO 為教學模擬，無法對上傳影像推論。'));
    rerenderPanel();
  }

  function buildPicker() {
    var row = pickerRow = el('div', { class: 'picker', role: 'group', 'aria-label': '選擇輸入影像' });
    PG.IMAGES.forEach(function (im) {
      var t = el('button', { type: 'button', class: 'thumb', 'aria-pressed': im.id === st.img, 'aria-label': im.name, onclick: function () { selectImage(im.id); } });
      t.innerHTML = '<svg viewBox="0 0 400 300" aria-hidden="true">' + sceneInner(im) + '</svg>'; t.append(im.short);
      pickerBtns[im.id] = t; row.append(t);
    });
    var file = el('input', { type: 'file', accept: 'image/*', 'aria-label': '上傳自己的影像（僅在本機預覽）' });
    file.addEventListener('change', function () { var f = file.files && file.files[0]; if (f && onFile(f, row)) selectImage('upload'); });
    var up = el('label', { class: 'btn upload-btn' }, '⬆ 上傳影像', file);
    row.append(el('div', { style: 'flex:none;display:flex;align-items:center;padding:0 8px' }, up));
    return row;
  }

  PG.tab2 = {
    leave: function () { if (curSub === 'hier') { leaveHier(); curSub = null; } },
    mount: function (root, sub, onSub) {
      if (curSub === 'hier') leaveHier();
      if (st && st.uploadUrl) URL.revokeObjectURL(st.uploadUrl);
      st = freshState(); pickerBtns = {}; onSubCb = onSub; root.innerHTML = '';
      panel = el('div', { class: 'panel', role: 'tabpanel', id: 't2-panel' });
      noteBox = el('div', { 'aria-live': 'polite' });
      tabsApi = PG.ui.tabs(SUBS, { prefix: 't2', panelId: 't2-panel', label: 'AI 模型比較實驗室子分頁', onSelect: function (id) { showPanel(id); onSub(id); } });
      root.append(el('h2', {}, el('span', { class: 't-d' }, 'AI Model Playground｜AI 模型比較實驗室'), el('span', { class: 't-m' }, 'AI 模型比較實驗室')),
        el('p', { class: 'muted lead' }, '同一張影像，四種模型架構會怎麼看？主角是我飼養的兩隻虎皮鸚鵡：Himmel 與 Mochi。'),
        el('div', { class: 'callout', id: 'part2-notice' }, el('b', {}, '兩種內容，請分辨：'), '「① 二元分類」與「② 多類別分類」預設為真實模型推論：以 Himmel／Mochi ResNet18 模型（ONNX）辨識您上傳的照片或公開範例照片，推論在您的瀏覽器內執行，影像不會上傳或儲存。「④ 階層式分類」預設為鸚鵡真實推論（ConvNeXt-Tiny 或 ResNet18，按下執行才會下載）。其餘內容（「教學模擬」模式、YOLO、「口腔癌研究展示」的互動機率）都是預先設定的教學示範資料，不是模型推論結果（口腔癌研究展示的滑桿數值由您自行設定，不是醫療影像推論）。正式研究成果請見 Part 1 的 Our Research。'),
        (pickerCard = el('section', { class: 'card', 'aria-label': '共用影像選擇區' }, el('h3', {}, '1. 選一張影像，四種模型共用'), buildPicker(), noteBox)),
        tabsApi.el, panel);
      var id = tabsApi.select(sub, false); showPanel(id); return id;
    }
  };
})();
