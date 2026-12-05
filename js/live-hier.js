/* 模型④ 階層式分類的瀏覽器推論引擎（PG.LiveHier）：ResNet18／ConvNeXt-Tiny（FP32 ONNX），完全在使用者的瀏覽器內執行。
 *
 * 與模型①②的差異：
 *   - 模型檔以 ≤25 MiB 分片公開（models/hier/…），由 models/parrot_hier_spec.json 列出順序、大小與 SHA-256。
 *     載入流程：逐片下載並驗證 SHA-256 → 依序寫入「同一個」預先配置的 Uint8Array（不保留各分片的副本）→ 驗證合併後 SHA-256 → 建立 Session → 釋放位元組。
 *   - 一次只保留一個 Session：切換模型會先釋放舊的（session.release()），避免兩個大型模型同時佔用記憶體。
 *   - 不在首頁自動下載；只有呼叫 load(modelId) 才會下載。
 *   - 影像前處理與模型②完全相同（PG.LiveUtil.decode＋Preprocess.preprocessLetterbox），輸出 5 個 logits，各自 Sigmoid 後交給 HierLib。
 * 隱私保證同 live.js：影像只在記憶體中處理；沒有任何帶影像的網路請求；不寫入任何儲存空間（Service Worker 只快取公開的模型分片與 onnxruntime-web）。
 */
window.PG = window.PG || {};
(function () {
  var U = PG.LiveUtil, SPEC_PATH = 'models/parrot_hier_spec.json', RETRIES = 2;
  var S = { spec: null, specP: null, ort: null, ortP: null, id: null, session: null, status: 'idle', loading: null, loadingId: null, error: null, stats: {}, queue: Promise.resolve(), busy: 0, idle: [] };

  function loadSpec() {
    if (!S.specP) S.specP = fetch(U.url(SPEC_PATH)).then(function (r) { if (!r.ok) throw new Error('找不到模型規格檔'); return r.json(); }).then(function (sp) {
      for (var id in sp.models) { var pr = HierLib.checkShardPlan(sp.models[id].onnx); if (pr.length) throw new Error('模型規格檔不正確（' + id + '）：' + pr.join('；')); }
      S.spec = sp; return sp;
    }, function (e) { S.specP = null; throw e; });
    return S.specP;
  }
  function loadOrt() {
    if (!S.ortP) S.ortP = import(U.url('vendor/ort/ort.wasm.min.mjs')).then(function (ort) { ort.env.wasm.wasmPaths = U.url('vendor/ort/'); ort.env.wasm.numThreads = 1; S.ort = ort; return ort; }, function (e) { S.ortP = null; throw e; });
    return S.ortP;
  }

  /** 下載一個分片，直接寫入 target 的 [offset, offset+bytes)（沒有中間複製）。大小不符就丟錯。 */
  function cancelErr() { var e = new Error('下載已取消（改為載入其他模型）'); e.cancelled = true; return e; }
  function fetchInto(shard, target, offset, onBytes, tk) {
    return fetch(U.url('models/' + shard.file)).then(function (res) {
      if (!res.ok) throw new Error('模型分片下載失敗（HTTP ' + res.status + '）：' + shard.file);
      if (!res.body || !res.body.getReader) return res.arrayBuffer().then(function (b) { if (b.byteLength !== shard.bytes) throw new Error('模型分片大小不符：' + shard.file); target.set(new Uint8Array(b), offset); onBytes(shard.bytes); });
      var reader = res.body.getReader(), got = 0;
      return (function pump() {
        return reader.read().then(function (r) {
          if (tk && tk.cancelled) { reader.cancel(); throw cancelErr(); }
          if (r.done) { if (got !== shard.bytes) throw new Error('模型分片大小不符：' + shard.file + '（' + got + ' ≠ ' + shard.bytes + '）'); return; }
          if (got + r.value.length > shard.bytes) { reader.cancel(); throw new Error('模型分片大小不符：' + shard.file); }
          target.set(r.value, offset + got); got += r.value.length; onBytes(r.value.length); return pump();
        });
      })();
    });
  }
  var isNet = function (e) { return e && (e.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed|network/i.test(String(e.message))); };

  /** 下載並驗證所有分片，回傳合併後的 Uint8Array。每片最多重試 RETRIES 次（網路錯誤、HTTP 錯誤或 SHA-256 不符）；已驗證的分片不會重下載。 */
  function fetchModel(m, onProgress, onStage, tk) {
    var shards = m.onnx.shards, merged = new Uint8Array(m.onnx.bytes), done = 0, offs = [], o = 0;
    shards.forEach(function (s) { offs.push(o); o += s.bytes; });
    var chain = Promise.resolve();
    shards.forEach(function (s, i) {
      chain = chain.then(function () {
        var attempt = 0, base = done;
        function once() {
          if (tk && tk.cancelled) throw cancelErr();
          done = base; var view = merged.subarray(offs[i], offs[i] + s.bytes);
          if (onStage) onStage('download', { shard: i + 1, shards: shards.length });
          return fetchInto(s, merged, offs[i], function (n) { done += n; if (onProgress && !(tk && tk.cancelled)) onProgress(done / m.onnx.bytes, done); }, tk)
            .then(function () { return U.sha256Hex(view); })
            .then(function (h) { if (h !== s.sha256) throw new Error('模型分片完整性檢查（SHA-256）失敗：' + s.file); })
            .catch(function (e) { if (e && e.cancelled) throw e; if (++attempt > RETRIES) throw e; return once(); });
        }
        return once().then(function () { done = base + s.bytes; if (onProgress) onProgress(done / m.onnx.bytes, done); });
      });
    });
    return chain.then(function () {
      if (tk && tk.cancelled) throw cancelErr();
      if (onStage) onStage('verify');
      return U.sha256Hex(merged).then(function (h) { if (h !== m.onnx.sha256) throw new Error('模型完整性檢查（合併後 SHA-256）失敗，已拒絕載入。'); return merged; });
    });
  }

  function release() {
    var s = S.session; S.session = null; S.id = null; if (S.status === 'ready') S.status = 'idle';
    return s && s.release ? Promise.resolve(s.release()).catch(function () {}) : Promise.resolve();
  }

  /** 載入指定模型（'convnext_tiny'｜'resnet18'；省略＝預設）。同一時間只會有一個 Session：載入不同模型前先釋放目前的。 */
  function load(modelId, onProgress, onStage) {
    var sp = U.support(); if (!sp.ok) return Promise.reject(new Error(sp.reason));
    if (modelId && S.id === modelId && S.session) return Promise.resolve(api);
    if (S.loading && S.loadingId === modelId) return S.loading;
    var tk = { cancelled: false };
    if (S.cancel && S.loadingId !== modelId) S.cancel.cancelled = true;   // 改選其他模型：中止尚未完成的下載（已完成的 Session 仍會在下一次載入前釋放）
    S.cancel = tk;
    var run = S.queue.then(function () {
      if (tk.cancelled) throw cancelErr();
      return loadSpec().then(function (spec) {
        var id = modelId || spec.defaultModel, m = spec.models[id]; if (!m) throw new Error('沒有這個模型：' + id);
        if (S.id === id && S.session) return api;
        var t0 = performance.now(); S.status = 'loading'; S.error = null; S.stats = { model: id };
        return release().then(function () { return loadOrt(); }).then(function (ort) {
          return fetchModel(m, onProgress, onStage, tk).then(function (bytes) {
            if (tk.cancelled) throw cancelErr();
            var t1 = performance.now(); S.stats.downloadVerifyMs = t1 - t0; if (onStage) onStage('init');
            return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] })  .then(function (sess) {
              if (tk.cancelled) { try { sess.release(); } catch (e) { /* 已取消的載入：立刻釋放剛建立的 Session */ } throw cancelErr(); }
              S.stats.sessionMs = performance.now() - t1; S.session = sess; S.id = id; S.status = 'ready'; S.stats.totalMs = performance.now() - t0; return api; });
          });
        });
      });
    });
    S.queue = run.catch(function () {});
    S.loadingId = modelId; S.loading = run.then(function (r) { S.loading = null; return r; }, function (e) {
      S.loading = null; if (e && e.cancelled) { if (S.cancel === tk && S.status === 'loading' && !S.session) S.status = 'idle'; throw e; }
      S.status = 'error';
      S.error = isNet(e) ? new Error('網路連線失敗，無法下載推論引擎或模型。請確認網路連線後按「重試」。') : e; throw S.error;
    });
    return S.loading;
  }

  /** 推論（Blob/File）。需先 load。回傳 HierLib.analyze 的結果＋影像資訊與耗時。 */
  function predict(blob, opts) {
    if (!S.session) return Promise.reject(new Error('模型尚未載入'));
    var spec = S.spec, pp = spec.preprocess, t0 = performance.now(), session = S.session, id = S.id;
    S.busy++; function done() { if (--S.busy === 0) { var w = S.idle; S.idle = []; w.forEach(function (f) { f(); }); } }
    return predictInner(blob, opts, spec, pp, t0, session, id).then(function (r) { done(); return r; }, function (e) { done(); throw e; });
  }
  function predictInner(blob, opts, spec, pp, t0, session, id) {
    return U.decode(blob, 'apply').then(function (img) {
      var rgb = Preprocess.rgbaToRgb(img.rgba, img.w, img.h), pre = Preprocess.preprocessLetterbox(rgb, img.w, img.h, pp), tPre = performance.now();
      if (!pre) throw new Error('影像的長寬比過於極端（超過約 448：1，例如很細長的全景圖），無法處理。請改用一般比例的照片。');
      var feeds = {}; feeds[spec.onnx.input] = new S.ort.Tensor('float32', pre.tensor, [1, 3, pp.size, pp.size]);
      return session.run(feeds).then(function (out) {
        var res = HierLib.analyze(Array.prototype.slice.call(out[spec.onnx.output].data));
        res.model = id; res.size = { w: img.w, h: img.h }; res.exifOrientation = img.exifOrientation; res.preprocessMs = tPre - t0; res.inferMs = performance.now() - tPre;
        if (opts && opts.debug) res.debug = { tensor: pre.tensor };
        return res;
      });
    });
  }

  /** 離開第四分頁時呼叫：取消尚未完成的下載、等進行中的推論結束後再釋放 Session（不會在推論途中釋放）。
   *  只釋放 JS 端的 Session；onnxruntime-web 的 WASM 線性記憶體不保證歸還給作業系統（見 docs/HIERARCHICAL_MODEL.md）。公開模型的快取（Service Worker）不受影響。 */
  function dispose() {
    if (S.cancel) S.cancel.cancelled = true;
    var chain = S.queue.then(function () { return S.busy ? new Promise(function (r) { S.idle.push(r); }) : null; }).then(function () { return release(); });
    S.queue = chain.catch(function () {}); S.status = S.session ? S.status : 'idle';
    return chain;
  }

  var api = {
    dispose: dispose,
    /** 目前載入中的模型 id（沒有則 null） */
    get loadingModel() { return S.loading ? S.loadingId : null; },
    support: U.support, loadSpec: loadSpec, load: load, predict: predict, release: release,
    get status() { return S.status; }, get error() { return S.error; }, get currentModel() { return S.id; }, get spec() { return S.spec; }, get stats() { return S.stats; },
    isReady: function () { return !!S.session; },
  };
  PG.LiveHier = api;
})();
