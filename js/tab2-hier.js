/* ④ 階層式分類（Part 2）：真實推論面板（ConvNeXt-Tiny／ResNet18，ONNX，瀏覽器內執行）。由 tab2.js 的 buildHier 呼叫。
 * 資料流：PG.LiveHier.predict → HierLib.analyze（五個 Sigmoid 分數 → 六類路徑機率）→ 本檔只負責呈現。
 * Hard／Soft 切換、展開公式只用已儲存的同一份五維輸出重新繪製：不重新下載、不重新執行 CNN（tests/hier-ui.cjs 以 predict 呼叫次數驗證）。
 * 影像隱私同 live.js：只在記憶體處理，不上傳、不儲存。 */
window.PG = window.PG || {};
(function () {
  var el = PG.ui.el, LH = function () { return PG.LiveHier; };
  var MODELS = {
    convnext_tiny: { name: 'ConvNeXt-Tiny', zh: '預設・主要研究模型', dim: 768, bytes: 111393703, shards: 5 },
    resnet18: { name: 'ResNet18', zh: '輕量模型・研究對照組', dim: 512, bytes: 44709223, shards: 2 }
  };
  var MIB = function (b) { return b / 1048576; };
  var LEAF_ZH = ['Himmel', 'Mochi', 'Other Budgerigar 其他虎皮鸚鵡', 'Other Parrot 其他鸚鵡', 'Other Bird 其他鳥類', 'Non-Bird 非鳥類'];
  var LEAF_COL = ['#2f7de1', '#d99a0b', '#0b8a8a', '#7c3aed', '#c2410c', '#64748b'];
  var THREE_COL = { Himmel: '#2f7de1', Mochi: '#d99a0b', Others: '#64748b' };
  var STAGE = [
    { q: 'Is it a bird?', zh: '是鳥嗎？', pos: 'Bird 鳥', neg: 'Non-Bird 非鳥', cond: '回答所有影像：這是一隻鳥嗎？' },
    { q: 'Is it a parrot?', zh: '是鸚鵡嗎？', pos: 'Parrot 鸚鵡', neg: 'Other Bird 其他鳥', cond: '條件式：假設已經是鳥，它是鸚鵡嗎？' },
    { q: 'Is it a budgerigar?', zh: '是虎皮鸚鵡嗎？', pos: 'Budgerigar 虎皮鸚鵡', neg: 'Other Parrot 其他鸚鵡', cond: '條件式：假設已經是鸚鵡，它是虎皮鸚鵡嗎？' },
    { q: 'Is it one of our budgerigars?', zh: '是我們飼養的虎皮鸚鵡嗎？', pos: 'Own Budgerigar 自家虎皮鸚鵡', neg: 'Other Budgerigar 其他虎皮鸚鵡', cond: '條件式：假設已經是虎皮鸚鵡，它是自家飼養的嗎？' },
    { q: 'Himmel or Mochi?', zh: 'Himmel 還是 Mochi？', pos: 'Himmel', neg: 'Mochi', cond: '條件式：假設已經是自家虎皮鸚鵡，是 Himmel（不是 Mochi）嗎？' }
  ];
  var FORMULA = ['p1 × p2 × p3 × p4 × p5', 'p1 × p2 × p3 × p4 × (1 − p5)', 'p1 × p2 × p3 × (1 − p4)', 'p1 × p2 × (1 − p3)', 'p1 × (1 − p2)', '1 − p1'];

  function f1(x) { return (x * 100).toFixed(1) + '%'; }
  /** 避免把非零分數顯示成確定的 0% 或 100%（同模型①②的規則） */
  function fmt(x) { return x >= 0.9995 ? '> 99.9%' : x < 0.0005 ? '< 0.1%' : f1(x); }
  function n3(x) { return x.toFixed(3); }
  function bar(label, p, color, strong) {
    return el('div', { class: 'prog' + (strong ? ' strong' : ''), role: 'listitem' }, el('span', {}, label), el('div', { class: 'track' }, el('div', { class: 'fill', style: 'width:' + (p * 100) + '%;background:' + color })), el('b', { 'data-p': String(p) }, fmt(p)));
  }

  var researchP = null;
  function loadResearch() {
    if (!researchP) researchP = fetch(PG.LiveUtil.url('models/parrot_hier_research.json')).then(function (r) { if (!r.ok) throw new Error('x'); return r.json(); }, function (e) { researchP = null; throw e; });
    return researchP;
  }

  /** env：由 tab2.js 提供的共用函式 */
  function build(env, head) {
    var st = env.st(); var H = st.hl = st.hl || { model: 'convnext_tiny', method: 'soft', result: null, resultImg: null, req: 0, phase: 'idle' };
    if (H.phase === 'loading' || H.phase === 'infer' || H.phase === 'error') H.phase = 'idle';   // 面板重建後，舊的非同步回呼已失效
    var mine = env.newTok(), cur = st.live && st.live.file ? st.live : null;
    function stale() { return !env.isCurrent(mine); }
    var el_ = { ctl: el('div', { id: 'hl-ctl' }), out: el('div', { id: 'hl-out', 'aria-live': 'polite' }), models: el('div', { id: 'hl-models' }), imgHolder: el('div', {}), samples: el('div', { id: 'live-samples' }) };

    /* ---------- 輸入影像 ---------- */
    if (cur) {
      el_.imgHolder.append(el('div', { class: 'imgbox' }, el('img', { src: cur.url, alt: (cur.kind === 'sample' ? '公開範例照片：' : '使用者上傳的影像：') + cur.name }), el('span', { class: 'badge ph ph-tag' }, cur.kind === 'sample' ? '公開範例照片' : '使用者上傳（僅本機預覽）')));
      if (cur.kind === 'sample' && cur.credit) el_.imgHolder.append(el('p', { class: 'muted credit-line' }, '照片：', env.creditLine(cur.credit, true)));
    } else el_.imgHolder.append(el('div', { class: 'imgbox empty-img', id: 'live-empty' }, el('p', {}, el('b', {}, '尚未選擇影像'), el('br'), '請上傳一張照片，或選擇下方的公開範例照片。')));
    var upBtn = el('label', { class: 'btn upload-btn' + (cur ? '' : ' primary') }, cur ? '⬆ 更換照片' : '⬆ 上傳鸚鵡照片', env.liveFileInput('live-file'));

    function drawGallery(items) {
      el_.samples.innerHTML = '';
      if (!items || !items.length) { el_.samples.append(el('p', { class: 'muted', id: 'live-samples-none' }, location.protocol === 'file:' ? '公開範例照片與真實模型推論需要以本機伺服器（http://localhost）或公開網址開啟。' : '公開範例照片：目前尚未提供。')); return; }
      el_.samples.append(el('p', { class: 'muted', style: 'font-size:.88rem;margin:0 0 6px' }, '點選一張範例照片，再由真實的階層式模型辨識（不需上傳）。「陌生鸚鵡、其他鳥類、空鳥籠、非鳥類」用來觀察五個分類頭如何逐層回答。'));
      var wrap = el('div', { class: 'sgroups' }); el_.samples.append(wrap);
      Samples.group(items).forEach(function (g) {
        wrap.append(el('div', { class: 'sgroup', 'data-cat': g.id }, el('h5', {}, g.label, g.kind === 'outside' ? el('span', { class: 'badge ph' }, '不是 Himmel／Mochi') : null),
          el('div', { class: 'sgrid', role: 'group', 'aria-label': g.label + ' 範例照片' }, g.items.map(function (it) {
            var on = !!cur && cur.kind === 'sample' && cur.id === it.id;
            return el('button', { type: 'button', class: 'sthumb', 'data-sample': it.id, 'aria-pressed': String(on), 'aria-label': g.label + '：' + it.alt, title: it.alt, onclick: function () { pickSample(it); } }, el('img', { alt: '', src: 'assets/samples/' + it.thumb, loading: 'lazy', decoding: 'async' }));
          }))));
      });
      var cr = items.filter(function (it) { return it.credit; });
      if (cr.length) el_.samples.append(el('details', { class: 'credits', id: 'live-credits' }, el('summary', {}, '圖片來源與授權資訊（' + cr.length + ' 張）'), el('ul', { class: 'plain', style: 'font-size:.85rem' }, cr.map(function (it) { return el('li', {}, it.alt + '：', env.creditLine(it.credit, true)); }))));
    }
    var sc = env.samplesCache(); if (sc) drawGallery(sc.items); else el_.samples.append(el('p', { class: 'muted' }, '載入範例照片清單…'));
    env.loadSamples().then(function (c) { if (!stale() && !el_.samples.querySelector('.sgroup, #live-samples-none')) drawGallery(c.items); });
    function pickSample(it) {
      var url = 'assets/samples/' + it.file;
      fetch(url).then(function (r) { if (!r.ok) throw new Error('找不到範例照片'); return r.blob(); }).then(function (b) {
        if (stale()) return; var y = window.scrollY;
        st.live = { kind: 'sample', id: it.id, url: url, file: b, name: it.alt, truth: it.truth, cat: it.kind, note: it.note, credit: it.credit }; st.autorun = false; env.rerender(); window.scrollTo(0, y);
        var again = document.querySelector('[data-sample="' + it.id + '"]'); if (again) again.focus({ preventScroll: true });
      }, function (e) { if (!stale()) PG.ui.toast(e.message); });
    }

    /* ---------- 模型選擇與載入 ---------- */
    function cardFor(id) {
      var m = MODELS[id], on = H.model === id, loaded = LH().currentModel === id && LH().isReady();
      return el('button', { type: 'button', class: 'mcard', id: 'hl-model-' + id, 'aria-pressed': String(on), onclick: function () { selectModel(id); } },
        el('b', {}, m.name, id === 'convnext_tiny' ? el('span', { class: 'badge real' }, '預設') : el('span', { class: 'badge ph' }, '輕量')), el('span', {}, m.zh),
        el('small', {}, '約 ' + Math.round(MIB(m.bytes)) + ' MiB・特徵 ' + m.dim + ' 維' + (loaded ? '・✓ 已載入' : '')));
    }
    function renderModels() {
      el_.models.innerHTML = '';
      el_.models.append(el('div', { class: 'mcards', role: 'group', 'aria-label': '選擇 Backbone' }, cardFor('convnext_tiny'), cardFor('resnet18')));
    }
    function selectModel(id) {
      if (H.model === id) return;
      H.model = id; H.req++; H.result = null; H.phase = 'idle'; H.error = null; renderModels(); renderCtl(); renderOut();
    }
    function renderCtl() {
      var Lv = LH(), sp = Lv.support(), id = H.model, m = MODELS[id], ready = Lv.isReady() && Lv.currentModel === id; el_.ctl.innerHTML = '';
      if (!sp.ok) { el_.ctl.append(el('div', { class: 'callout warn' }, el('b', {}, '目前無法執行真實推論：'), sp.reason)); return; }
      el_.ctl.append(el('div', { class: 'btn-row' },
        ready ? el('span', { class: 'badge live', id: 'hl-ready' }, '✓ ' + m.name + ' 已載入') : null,
        el('button', { type: 'button', class: 'btn primary', id: 'hl-run', disabled: !cur || H.phase === 'loading' || H.phase === 'infer', onclick: run }, '▶ 執行真實推論（' + m.name + '）')));
      if (!ready && id === 'convnext_tiny') el_.ctl.append(el('div', { class: 'callout warn', id: 'hl-bigwarn' }, 'ConvNeXt-Tiny 模型較大，低記憶體裝置建議使用 ResNet18。',
        el('button', { type: 'button', class: 'btn sm', id: 'hl-use-resnet', style: 'margin-left:8px', onclick: function () { selectModel('resnet18'); } }, '改用 ResNet18（約 43 MiB）')));
    }

    /* ---------- 執行：下載→驗證→初始化→推論；每一步都檢查請求序號與模型，避免舊結果污染 ---------- */
    function run() {
      var id = H.model, req = ++H.req, m = MODELS[id], Lv = LH(); H.error = null; H.result = null;
      function ok() { return req === H.req && !stale(); }
      if (Lv.isReady() && Lv.currentModel === id) { H.phase = 'infer'; renderCtl(); out('推論中…'); return infer(req); }
      H.phase = 'loading'; renderCtl();
      var msg = el('p', { id: 'hl-stage', role: 'status' }, '正在準備推論引擎…'), pct = el('p', { class: 'muted', id: 'hl-pct' }, '0%（0.0 / ' + MIB(m.bytes).toFixed(1) + ' MiB）');
      var bar_ = el('div', { class: 'track', role: 'progressbar', 'aria-label': '模型下載進度', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, el('div', { class: 'fill', id: 'hl-bar', style: 'width:0%' }));
      el_.out.innerHTML = ''; el_.out.append(el('h4', {}, '載入 ' + m.name), msg, bar_, pct);
      var names = { download: '下載模型分片中…（首次需要，之後會快取）', verify: '驗證模型完整性（SHA-256）…', init: '初始化推論引擎（Session）…' };
      Lv.load(id, function (f) { if (!ok()) return; var p = Math.round(f * 100); bar_.firstChild.style.width = p + '%'; bar_.setAttribute('aria-valuenow', p); pct.textContent = p + '%（' + (f * MIB(m.bytes)).toFixed(1) + ' / ' + MIB(m.bytes).toFixed(1) + ' MiB）'; },
        function (s, i) { if (ok()) msg.textContent = (names[s] || '') + (s === 'download' && i ? '（分片 ' + i.shard + '／' + i.shards + '）' : ''); })
        .then(function () { if (!ok()) { renderModels(); return; } renderModels(); H.phase = 'infer'; renderCtl(); out('推論中…'); return infer(req); }, function (e) { if (e && e.cancelled) return; if (ok()) fail(e, id); });
    }
    function infer(req) {
      var id = H.model; var img = cur;
      return LH().predict(img.file).then(function (r) {
        if (req !== H.req || stale() || r.model !== H.model) return; H.result = r; H.resultImg = img.url; H.phase = 'done'; renderCtl(); renderOut();
      }, function (e) { if (req === H.req && !stale()) fail(e, id); });
    }
    function out(t) { el_.out.innerHTML = ''; el_.out.append(el('p', { class: 'muted' }, t)); }
    function fail(e, id) {
      H.phase = 'error'; H.error = e; renderModels(); renderCtl(); el_.out.innerHTML = '';
      el_.out.append(el('div', { class: 'callout bad', role: 'alert', id: 'hl-error' }, el('b', {}, MODELS[id].name + ' 無法完成：'), e.message || String(e),
        el('div', { class: 'btn-row', style: 'margin-top:8px' }, el('button', { type: 'button', class: 'btn sm', id: 'hl-retry', onclick: function () { LH().release().then(run); } }, '重新嘗試 ' + MODELS[id].name),
          id === 'convnext_tiny' ? el('button', { type: 'button', class: 'btn sm primary', id: 'hl-fallback', onclick: function () { selectModel('resnet18'); run(); } }, '改用 ResNet18（較小，約 43 MiB）') : null),
        /HTTP 404|網路連線失敗/.test(e.message || '') ? el('p', { class: 'muted', id: 'hl-offline-hint', style: 'font-size:.85rem;margin:6px 0 0' }, '無法取得模型檔案。若您使用的是「輕量離線版」，它不含階層式模型，需要連上網路下載，或改用「完整離線版」。') : null,
        el('p', { class: 'muted', style: 'font-size:.85rem;margin:6px 0 0' }, '不會自動切換模型：下方結果只會標示實際使用的模型。若瀏覽器因記憶體不足直接關閉分頁，網頁無法偵測或處理，請改用 ResNet18。')));
    }

    /* ---------- 結果 ---------- */
    function renderOut() {
      el_.out.innerHTML = '';
      var r = H.result && cur && H.resultImg === cur.url && H.result.model === H.model ? H.result : null;
      if (!r) {
        var Lv = LH(), ready = Lv.isReady() && Lv.currentModel === H.model;
        el_.out.append(el('p', { class: 'muted', id: 'hl-hint' }, !cur ? '請先上傳照片或選擇公開範例照片。選好影像之前，這裡不會顯示任何分數。' : ready ? '模型已載入，按「執行真實推論」。' : '按「▶ 執行真實推論」會先下載「' + MODELS[H.model].name + '」（約 ' + Math.round(MIB(MODELS[H.model].bytes)) + ' MiB，之後會快取）再辨識。使用行動網路請留意流量。'));
        return;
      }
      el_.out.append(resultView(r));
    }
    function methodSeg() {
      function b(m, zh, en) { return el('button', { type: 'button', id: 'hl-m-' + m, 'aria-pressed': String(H.method === m), onclick: function () { if (H.method !== m) { H.method = m; renderOut(); } } }, zh + ' ', el('small', {}, en)); }
      return el('div', { class: 'seg', role: 'group', 'aria-label': '決策方法', id: 'hl-method' }, b('soft', 'Soft（預設）', 'Soft Hierarchical'), b('hard', 'Hard（教學比較）', 'Hard, threshold 0.5'));
    }
    function resultView(r) {
      var soft = r.final, hard = r.hard, differ = hard.leafIndex !== soft.leafIndex, isHard = H.method === 'hard', M = MODELS[r.model];
      var shown = isHard ? { leaf: hard.leaf, three: hard.three, idx: hard.leafIndex } : { leaf: soft.leaf, three: soft.three, idx: soft.leafIndex };
      var root = el('div', { class: 'stack', id: 'hl-result', 'data-model': r.model, 'data-method': H.method, 'data-leaf': soft.leaf, 'data-three': soft.three, 'data-hard-leaf': hard.leaf });
      root.append(el('div', { class: 'row-between' }, el('span', { class: 'badge live' }, '● 真實推論・' + M.name), methodSeg()));
      root.append(el('div', { class: 'final', id: 'hl-final' }, isHard ? 'Hard 決策（教學比較，固定門檻 0.5）：' : '正式最終預測（六類路徑機率 Argmax）：', el('b', {}, shown.leaf.replace(/_/g, ' ')), '　→ 三類：', el('b', {}, shown.three),
        isHard ? null : ['（路徑分數 ', el('b', { 'data-p': String(soft.confidence) }, fmt(soft.confidence)), '）']));
      if (isHard && differ) root.append(el('div', { class: 'callout warn', id: 'hl-differ' }, el('b', {}, '教學重點：Hard 與 Soft 的答案不同。'), 'Soft（正式）判為 ' + soft.leaf.replace(/_/g, ' ') + '，Hard 判為 ' + hard.leaf.replace(/_/g, ' ') + '。Hard 一遇到某階段分數低於 0.5 就停止，後面的階段與其他路徑的分數都被忽略；Soft 則把每條路徑的各階段分數相乘後比較整體分數，所以單一階段略低於門檻時仍可能選出另一條路徑。本站的正式答案是 Soft。'));
      else if (isHard) root.append(el('div', { class: 'callout', id: 'hl-same' }, '這張影像 Hard 與 Soft 的最終六類答案相同。'));
      else if (differ) root.append(el('div', { class: 'callout warn', id: 'hl-differ-note' }, '提示：若改用「Hard（教學比較）」，答案會是 ' + hard.leaf.replace(/_/g, ' ') + '；正式答案仍以六類路徑機率 Argmax 為準。'));
      if (isHard) root.append(hardPath(r));
      root.append(stagesView(r), leavesView(r), formulaView(r), threeView(r));
      root.append(el('p', { class: 'muted', style: 'font-size:.85rem' }, '● 真實推論（' + M.name + ' ONNX，您的瀏覽器）・影像 ' + r.size.w + '×' + r.size.h + (r.exifOrientation > 1 ? '・EXIF 方向 ' + r.exifOrientation + ' 已套用' : '') + '・前處理 ' + Math.round(r.preprocessMs) + ' ms・推論 ' + Math.round(r.inferMs) + ' ms（五個分類頭同一次前向運算）'));
      if (cur && cur.kind === 'sample' && cur.truth) root.append(el('div', { class: 'truth-box', id: 'live-truth' }, el('span', { class: 'badge ph' }, '人工標記'), ' ', el('b', {}, cur.truth), el('p', { class: 'muted', style: 'margin:4px 0 0;font-size:.85rem' }, '人工標記是研究者提供的照片內容，與模型預測是兩件事；單張結果不代表模型準確率。')));
      root.append(el('div', { class: 'callout warn', id: 'hl-notcal' }, el('b', {}, '模型分數，不是校準後的機率：'), '以上是「模型估計機率／模型分數」，沒有做過機率校準；分數高不等於一定正確。五個分類頭並非各自獨立的模型，它們共用同一個 Backbone。'));
      return root;
    }
    function stagesView(r) {
      var sec = el('section', { class: 'card inner', id: 'hl-stages', 'aria-label': '五個分類頭的輸出' }, el('h4', {}, '五個分類頭的輸出（S1–S5）'),
        el('p', { class: 'muted', style: 'font-size:.88rem;margin-top:0' }, '五個分類頭共享同一個 Backbone，在同一次運算中「平行」算出；模型不會因為前一階段的結果而停止運算，所以即使 S1 認為不是鳥，S2–S5 仍然有分數（那是「假設是鳥」時的條件式分數）。'));
      r.p.forEach(function (p, i) {
        var s = STAGE[i], posWin = p >= 0.5;
        sec.append(el('div', { class: 'stage', 'data-stage': 'S' + (i + 1) }, el('h5', {}, 'S' + (i + 1) + '　' + s.q + '　', el('span', { class: 'muted' }, s.zh)), el('div', { class: 'bars', role: 'list', 'aria-label': 'S' + (i + 1) + ' 分數' }, bar(s.pos, p, posWin ? '#0b8a8a' : '#94a3b8', posWin), bar(s.neg, 1 - p, !posWin ? '#c2410c' : '#94a3b8', !posWin)), el('p', { class: 'muted', style: 'font-size:.85rem;margin:2px 0 8px' }, s.cond)));
      });
      return sec;
    }
    function hardPath(r) {
      var sec = el('section', { class: 'card inner', id: 'hl-hardpath', 'aria-label': 'Hard 決策路徑' }, el('h4', {}, 'Hard 決策路徑（固定門檻 0.5）'), el('ol', { class: 'plain hardlist' }));
      var stopped = -1, ol = sec.lastChild;
      r.p.forEach(function (p, i) {
        var s = STAGE[i], used = stopped < 0, pass = p >= 0.5, last = i === 4;
        if (used) { if (!pass) stopped = i; }
        var txt = used ? 'p' + (i + 1) + ' = ' + n3(p) + (last ? (pass ? ' ≥ 0.5 → Himmel' : ' < 0.5 → Mochi') : (pass ? ' ≥ 0.5 → 通過，進入下一階段' : ' < 0.5 → 停止；判為 ' + ['Non Bird', 'Other Bird', 'Other Parrot', 'Other Budgerigar'][i])) : 'p' + (i + 1) + ' = ' + n3(p) + '（Hard 已停止，不採用；模型仍然算出了這個分數）';
        ol.append(el('li', { 'data-state': used ? (pass ? 'pass' : 'stop') : 'skipped', class: used ? '' : 'dim' }, el('b', {}, 'S' + (i + 1) + ' ' + s.zh + ' '), txt));
      });
      sec.append(el('p', { class: 'muted', style: 'font-size:.85rem' }, 'Hard 只是「決策規則」：Backbone 與五個分類頭仍然全部運算完畢，Hard 並沒有節省運算。切換 Hard／Soft 不會重新執行模型。'));
      return sec;
    }
    function leavesView(r) {
      var sec = el('section', { class: 'card inner', id: 'hl-leaves', 'aria-label': '六類路徑機率' }, el('h4', {}, '六類最終路徑機率（模型估計）'),
        el('div', { class: 'bars', role: 'list' }, r.leafProbs.map(function (p, i) { return bar(LEAF_ZH[i] + (i === r.final.leafIndex ? ' ★' : ''), p, LEAF_COL[i], i === r.final.leafIndex); })),
        el('p', { class: 'muted', style: 'font-size:.85rem' }, '六類分數總和 = ' + r.leafProbs.reduce(function (a, b) { return a + b; }, 0).toFixed(4) + '。★ ＝ 正式最終預測（六類 Argmax）。三類映射：Himmel→Himmel、Mochi→Mochi、其餘四類→Others。'));
      return sec;
    }
    function formulaView(r) {
      var p = r.p;
      var lines = r.leafProbs.map(function (v, i) {
        var f = FORMULA[i].replace(/p(\d)/g, function (_, d) { return n3(p[d - 1]); }).replace(/\(1 − ([\d.]+)\)/g, function (_, x) { return '(' + n3(1 - Number(x)) + ')'; }).replace(/^1 − ([\d.]+)$/, function (_, x) { return n3(1 - Number(x)); });
        return el('div', { class: 'calc-line', style: 'border-color:' + LEAF_COL[i] }, el('b', {}, LEAF_ZH[i].split(' ')[0] + (LEAF_ZH[i].indexOf(' ') > 0 ? ' ' + LEAF_ZH[i].split(' ')[1] : '') + ' = '), FORMULA[i], ' = ', f, ' = ', el('b', {}, fmt(v)));
      });
      return el('details', { class: 'card inner', id: 'hl-formula' }, el('summary', {}, '展開：路徑機率的計算過程（代入這次的 p1–p5）'),
        el('p', { class: 'muted', style: 'font-size:.88rem' }, 'p1–p5 是五個分類頭各自 Sigmoid 後的正類分數：' + p.map(function (x, i) { return 'p' + (i + 1) + ' = ' + n3(x); }).join('，') + '。'), el('div', { class: 'calc-lines' }, lines));
    }
    function threeView(r) {
      var d = r.threeDist, agg = r.aggregatedThreeIndex, official = r.final.threeIndex;
      return el('details', { class: 'card inner', id: 'hl-three' }, el('summary', {}, '進階：三類合併分布（僅供對照，不是正式答案）'),
        el('div', { class: 'bars', role: 'list' }, d.map(function (v, i) { return bar(r.threeLabels[i] + (i === agg ? '（合併後最高）' : '') + (i === official ? ' ★' : ''), v, THREE_COL[r.threeLabels[i]], i === official); })),
        el('p', { class: 'muted', style: 'font-size:.88rem' }, 'Others 是後四類路徑機率的加總。', r.aggregatedDiffers ? el('b', {}, '這張影像「合併後最高分的類別」（' + r.threeLabels[agg] + '）與正式答案（' + r.threeLabels[official] + '）不同：') : '這張影像兩者相同。', ' 正式答案是先選出六類中最高的那一類，再映射成三類；合併四個 Others 子類之後，Others 的總分可能超過 Himmel 或 Mochi 的單一路徑分數，但那四個子類各自都比不上最高的那一條。研究成績（三類 Accuracy）也是用六類 Argmax 再映射的方式計算。'));
    }
    function renderAll() { renderModels(); renderCtl(); renderOut(); }

    /* ---------- 模型結構與研究成果 ---------- */
    function archView() {
      var m = MODELS[H.model];
      return el('details', { class: 'card fold', id: 'hl-arch' }, el('summary', {}, '模型架構與訓練方法：一個 Backbone，五個平行的二元分類頭'), env.flow([['Input Image', '輸入影像（letterbox 224×224）'], ['Shared Backbone', 'ResNet18（512 維）或 ConvNeXt-Tiny（768 維）'], ['Five Parallel Binary Heads', '5 × Linear(特徵, 1) → Sigmoid'], ['Six Leaf Path Probabilities', '沿路徑相乘'], ['Final Argmax', '六類取最大者', true]]),
        el('ul', { class: 'plain', style: 'margin-top:10px' },
          el('li', {}, el('b', {}, 'Shared Backbone 共享主幹：'), '影像只通過一次 CNN；五個分類頭共用同一組特徵。ResNet18 特徵 512 維、ConvNeXt-Tiny 768 維。'),
          el('li', {}, el('b', {}, 'Conditional Classification 條件式分類：'), '每個分類頭只回答自己那一層的問題（例如 S3 只在「已經是鸚鵡」的前提下區分虎皮鸚鵡）。'),
          el('li', {}, el('b', {}, 'Masked Multi-task Learning 遮罩式多任務學習：'), '訓練時，每張影像只計算它「實際會走到」的那幾個分類頭的損失（例如非鳥類只訓練 S1）。'),
          el('li', {}, el('b', {}, 'Soft Hierarchical Classification 軟式階層分類：'), '不在每一層用門檻硬切，而是把各階段分數沿路徑相乘，得到六個葉節點的分數，再取最大者。'),
          el('li', {}, el('b', {}, 'Error Propagation 錯誤傳遞：'), '路徑相乘時，上層分數偏低會拉低它底下所有路徑的分數；Hard 決策更會在上層判錯時直接走錯路，因此本站預設使用 Soft。')),
        el('p', { class: 'muted', style: 'font-size:.85rem' }, '這個架構延伸自口腔病灶分類專題的三階段軟式階層分類方法；本站不含任何醫療資料或醫療模型。'));
    }
    var resBox = el('div', { id: 'hl-research' }, el('p', { class: 'muted' }, '載入研究成果…'));
    function table(head, rows, id, cap, cls) { return el('div', { class: 'table-scroll' }, el('table', { class: 'ctable m3' + (cls ? ' ' + cls : ''), id: id }, el('caption', { class: 'sr-only' }, cap), el('thead', {}, el('tr', {}, head.map(function (h) { return el('th', { scope: 'col' }, h); }))), el('tbody', {}, rows))); }
    function drawResearch(d) {
      var R = d.models.resnet18, C = d.models.convnext_tiny, p2 = function (x) { return (x * 100).toFixed(1) + '%'; };
      function row(lab, a, b, fa, hl) { var x = fa(a), y = fa(b); return el('tr', {}, el('th', { scope: 'row' }, lab), el('td', { 'data-label': 'ResNet18' }, x), el('td', { 'data-label': 'ConvNeXt-Tiny' }, y)); }
      var T3 = function (m) { return m.test.threeClass; }, T6 = function (m) { return m.test.sixClass; };
      var main = [row('三類 Test Accuracy', R, C, function (m) { return p2(T3(m).accuracy) + '（' + T3(m).correct + '/' + T3(m).n + '）'; }), row('三類 Macro F1', R, C, function (m) { return T3(m).macro_f1.toFixed(4); }), row('三類 Macro AUROC', R, C, function (m) { return T3(m).macro_auroc.toFixed(4); }),
        row('六類 Test Accuracy', R, C, function (m) { return p2(T6(m).accuracy) + '（' + T6(m).correct + '/' + T6(m).n + '）'; }), row('六類 Macro F1', R, C, function (m) { return T6(m).macro_f1.toFixed(4); }), row('六類 Macro AUROC', R, C, function (m) { return T6(m).macro_auroc.toFixed(4); }),
        row('挑戰測試集（6 張）三類答對', R, C, function (m) { return m.challenge.correct3Class + '/' + m.challenge.n; }), row('挑戰測試集（6 張）六類答對', R, C, function (m) { return m.challenge.correct6Class + '/' + m.challenge.n; })];
      function stageTable(m, id, name) { return table(['階段（張數）', 'Acc.', 'Bal. Acc.', 'F1', 'AUROC', '負類 Recall'], m.stages.test.map(function (s, i) { return el('tr', {}, el('th', { scope: 'row' }, 'S' + (i + 1) + '（' + s.n + '）'), [p2(s.accuracy), p2(s.balancedAccuracy), s.macroF1.toFixed(3), s.auroc.toFixed(3), p2(s.negativeRecall)].map(function (v, k) { return el('td', { 'data-label': ['Accuracy', 'Balanced Accuracy', 'Macro F1', 'AUROC', '負類 Recall'][k] }, v); })); }), id, name + ' 各階段分類頭的測試集成績', 'st6'); }
      resBox.innerHTML = '';
      resBox.append(el('p', { class: 'muted' }, el('span', { class: 'badge real' }, '● 原始 PyTorch 研究結果'), ' 以下數字是研究者以訓練程式在本機評估的結果（正式測試集 ' + d.testN + ' 張、挑戰測試集 ' + d.challengeN + ' 張），不是在瀏覽器上重新評估；本站沒有這 56 張照片，也沒有在網頁上重現這些成績。'),
        table(['指標', 'ResNet18', 'ConvNeXt-Tiny'], main, 'hl-metrics', '兩種 Backbone 的主要研究成果'),
        el('ul', { class: 'plain' },
          el('li', {}, el('b', {}, '三類與六類的差異：'), '六類是 Himmel、Mochi、Other Budgerigar、Other Parrot、Other Bird、Non-Bird 的分類；三類是把後四類映射成 Others 之後的成績。三類只要 Others 內部分錯仍算對，所以通常較高。'),
          el('li', {}, el('b', {}, '為什麼預設是 ConvNeXt-Tiny：'), '依規則「驗證集三類 Macro F1 最高者」選出（0.9423 對 0.9394，差距很小），沒有使用測試集或挑戰測試集挑選。'),
          el('li', {}, el('b', {}, '並非全面領先：'), '六類辨識上 ConvNeXt-Tiny（88%、Macro F1 0.8437）反而不如 ResNet18（90%、0.9009）；三類與挑戰測試集 ConvNeXt-Tiny 較佳。測試集只有 50 張，差 1–2 張就會改變百分比，不宜過度解讀。'),
          el('li', {}, el('b', {}, '與模型②比較：'), '尚未確認模型②是否使用完全相同的資料切分（manifest），因此本站不把它當成已完整驗證的公平對照實驗。')),
        el('details', { class: 'card inner', id: 'hl-stage-metrics' }, el('summary', {}, '各分類頭（S1–S5）的測試集成績'), el('p', { class: 'muted', style: 'font-size:.88rem' }, '欄位：Acc.＝Accuracy、Bal. Acc.＝Balanced Accuracy、F1＝Macro F1、負類 Recall＝負類（例如 S1 的非鳥類）被正確判為負類的比例。每個階段只用「真正會走到該階段」的影像評估（S1 全部 50 張、S2 只含鳥類、S3 只含鸚鵡…），所以張數遞減；每個階段的正負類張數並不平衡。'),
          el('h5', {}, 'ConvNeXt-Tiny'), stageTable(C, 'hl-stage-convnext', 'ConvNeXt-Tiny'), el('h5', {}, 'ResNet18'), stageTable(R, 'hl-stage-resnet', 'ResNet18'),
          el('div', { class: 'callout warn' }, el('b', {}, 'S1 的非鳥類 Recall 偏低：'), 'ConvNeXt-Tiny 的 S1 在測試集 6 張非鳥類中一張都沒有判為「非鳥」（0%），ResNet18 為 1/6。但最終分類是沿路徑相乘的軟式結果，非鳥類影像仍可能因為後面階段分數很低，而在六類中被辨識為非鳥類。因此不能說每個分類頭都有很高的辨識能力。')));
    }
    loadResearch().then(function (d) { if (!stale()) drawResearch(d); }, function () { if (!stale()) { resBox.innerHTML = ''; resBox.append(el('p', { class: 'muted' }, '無法載入研究成果摘要。')); } });

    function headCard() {
      var c = head || el('div', { class: 'card' }, el('h3', {}, '模型四：階層式分類 Hierarchical Classification', ' ', el('span', { class: 'badge live' }, '● 真實模型推論')));
      c.append(el('p', {}, '一張照片、一次 CNN 運算，同時回答五個由粗到細的問題：是鳥嗎？是鸚鵡嗎？是虎皮鸚鵡嗎？是我們飼養的嗎？是 Himmel 還是 Mochi？再把五個分數沿路徑相乘，得到六個最終類別的分數。推論完全在您的瀏覽器內執行：影像不會上傳，也不會被儲存。'),
        el('div', { class: 'callout', id: 'hl-offline' }, el('b', {}, '離線使用：'), '階層式模型（ConvNeXt-Tiny 約 106 MiB、ResNet18 約 43 MiB）不會在進入網站時下載，只在您按下執行時才下載並快取。輕量離線 ZIP 不包含階層式模型；離線且尚未下載模型時，這一頁無法執行真實推論。'));
      return c;
    }
    var node = el('div', { class: 'stack', id: 'live-hier' },
      headCard(),
      el('section', { class: 'card', 'aria-label': '選擇 Backbone' }, el('h4', {}, '選擇 Backbone'), el_.models),
      el('section', { class: 'card', 'aria-label': '公開範例照片' }, el('h4', {}, '公開範例照片'), el_.samples),
      el('div', { class: 'grid-2' },
        el('section', { class: 'card', id: 'live-input', 'aria-label': '輸入影像' }, el('h4', {}, '輸入影像'), el_.imgHolder, el('div', { style: 'margin-top:10px' }, upBtn),
          el('p', { class: 'muted', style: 'font-size:.85rem' }, '支援瀏覽器能開啟的 JPG／PNG／WebP 等影像。單標籤模型：一張照片只會得到一個答案，兩隻鳥同框時結果不可靠。')),
        el('section', { class: 'card', 'aria-label': '推論與結果' }, el('h4', {}, '推論'), el_.ctl, el('h4', { style: 'margin-top:12px' }, '預測結果'), el_.out)),
      archView(),
      el('details', { class: 'card fold', id: 'hl-research-card' }, el('summary', {}, '研究成果與模型比較（原始 PyTorch 評估）'), resBox));
    renderAll();
    var valid = H.result && H.resultImg === cur.url && H.result.model === H.model;
    if (cur && LH().isReady() && LH().currentModel === H.model && !valid) { H.phase = 'infer'; var rq = ++H.req; renderCtl(); out('推論中…'); infer(rq); }
    return node;
  }
  PG.tab2Hier = { build: build, MODELS: MODELS };
})();
