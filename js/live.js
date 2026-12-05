/* 真實模型推論（Live Inference）：Himmel / Mochi ResNet18（ONNX），完全在使用者的瀏覽器內執行。
 * 兩個模型共用同一套載入與推論流程：PG.Live＝模型①二元分類（models/parrot_spec.json）、PG.Live3＝模型②三分類（models/parrot3_spec.json）。
 * 前處理與 EXIF 處理由各自規格檔決定：二分類 Resize(256)＋CenterCrop(224)、不套用 EXIF；三分類等比例縮放＋補邊（letterbox）、套用 EXIF（皆與各自的訓練程式一致）。
 *
 * 隱私保證（也由 tests/e2e.cjs 自動檢查）：
 *   - 影像只在記憶體中解碼、前處理、推論；不會傳送到任何伺服器（沒有任何帶影像的網路請求）。
 *   - 不寫入 localStorage／sessionStorage／IndexedDB／Cache Storage；不保存 Base64、縮圖或任何可還原影像的資料。
 *   - 唯一被快取的是「公開的模型檔與 onnxruntime-web 檔」（由 Service Worker 快取，離線可用），與使用者影像無關。
 * 類別順序只來自 models/parrot_spec.json 的 classes（0=Himmel、1=Mochi，已依原始訓練資料的 ImageFolder class_to_idx 核實：{'1a_Himmel': 0, '1b_Mochi': 1}）。
 */
window.PG = window.PG || {};
(function () {
  var MAX_PIXELS = 40e6; // 約 40 百萬像素；超過時提示縮小，避免手機記憶體不足

  function url(p) { return new URL(p, document.baseURI).href; }

  /** 這個環境能不能執行？（file:// 無法載入 ES module 與模型） */
  function support() {
    if (!/^https?:$/.test(location.protocol)) return { ok: false, reason: '需要透過網址（http／https）開啟網站，直接開啟 index.html 檔案無法載入模型。請使用「啟動-本機伺服器」或公開網址。' };
    if (typeof WebAssembly !== 'object') return { ok: false, reason: '這個瀏覽器不支援 WebAssembly。' };
    if (typeof createImageBitmap !== 'function') return { ok: false, reason: '這個瀏覽器不支援 createImageBitmap。' };
    if (!(window.crypto && crypto.subtle)) return { ok: false, reason: '需要安全連線（https）才能驗證模型完整性。' };
    return { ok: true };
  }

  function sha256Hex(buf) {
    return crypto.subtle.digest('SHA-256', buf).then(function (d) { return Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); });
  }

  /** 下載（含進度）。回傳 Uint8Array。 */
  function download(u, expectedBytes, onProgress) {
    return fetch(u).then(function (res) {
      if (!res.ok) throw new Error('模型下載失敗（HTTP ' + res.status + '）');
      var total = Number(res.headers.get('content-length')) || expectedBytes, reader = res.body && res.body.getReader && res.body.getReader();
      if (!reader) return res.arrayBuffer().then(function (b) { if (onProgress) onProgress(1); return new Uint8Array(b); });
      var chunks = [], got = 0;
      return (function pump() {
        return reader.read().then(function (r) {
          if (r.done) { var out = new Uint8Array(got), o = 0; chunks.forEach(function (c) { out.set(c, o); o += c.length; }); return out; }
          chunks.push(r.value); got += r.value.length; if (onProgress && total) onProgress(Math.min(1, got / total)); return pump();
        });
      })();
    });
  }

  /* 瀏覽器是否在解碼時自動套用 EXIF 旋轉？（Chromium 的 imageOrientation:'none' 實測不會關閉它）
   * 用一張 16×8 的程序化合成 JPEG（EXIF 方向 6）偵測：若解碼成 8×16 代表已被套用。探針不含任何照片。 */
  var PROBE_B64 = "/9j/4AAQSkZJRgABAQAAAQABAAD/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAYAAAAAAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAIABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDiPCH7HmTHmy44z8te0+DP2PXKJvsArZ6BffiiivkM64szbX95/X3nwXhlxvnd6b9t/X3n/9k=";
  var appliesExifP = null;
  function browserAppliesExif() {
    if (!appliesExifP) {
      var bin = atob(PROBE_B64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      appliesExifP = createImageBitmap(new Blob([u], { type: 'image/jpeg' })).then(function (b) { var r = b.width === 8 && b.height === 16; b.close(); return r; }, function () { return false; });
    }
    return appliesExifP;
  }

  /** 在記憶體中解碼影像為 RGBA（不做色彩管理轉換）。EXIF 方向依 policy 處理，目的都是與各自訓練時的 PIL 讀取一致：
   *   'ignore'（二分類）：還原成「檔案內儲存的原始方向」（訓練時不套用 EXIF）。
   *   'apply' （三分類）：使用「顯示方向」（訓練時 ImageOps.exif_transpose）；瀏覽器已套用就直接用，沒套用才自行轉置。 */
  function decode(blob, policy) {
    return Promise.all([blob.arrayBuffer(), browserAppliesExif()]).then(function (v) {
      var orientation = Preprocess.jpegOrientation(new Uint8Array(v[0])), applied = v[1];
      return createImageBitmap(blob, { colorSpaceConversion: 'none' }).catch(function () { return createImageBitmap(blob); }).then(function (bmp) {
        var w = bmp.width, h = bmp.height;
        if (w * h > MAX_PIXELS) { bmp.close(); throw new Error('影像太大（' + w + '×' + h + '），請使用 4000 萬像素以下的影像。'); }
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
        var d = g.getImageData(0, 0, w, h).data; bmp.close(); cv.width = 0; cv.height = 0; // 釋放像素記憶體
        var apply = policy === 'apply', r = apply ? (!applied && orientation > 1 ? Preprocess.applyExifOrientation(d, w, h, orientation) : { data: d, w: w, h: h })
          : (applied && orientation > 1 ? Preprocess.undoExifOrientation(d, w, h, orientation) : { data: d, w: w, h: h });
        return { rgba: r.data, w: r.w, h: r.h, exifOrientation: orientation, exifUndone: !apply && applied && orientation > 1, exifApplied: apply && orientation > 1 };
      });
    });
  }

  /** 建立一個模型的載入與推論實例（各自的規格檔、各自的 ONNX Session；onnxruntime-web 引擎共用同一個模組）。 */
  function create(specPath) {
    var S = { status: 'idle', spec: null, session: null, ort: null, promise: null, error: null };

  /** 載入規格、onnxruntime-web 與模型（只執行一次；之後直接回傳同一個 Promise） */
  function load(onProgress, onStage) {
    var stage = function (n) { if (onStage) try { onStage(n); } catch (e) { /* UI 提示失敗不影響載入 */ } };
    if (S.promise) return S.promise;
    var sp = support(); if (!sp.ok) return Promise.reject(new Error(sp.reason));
    S.status = 'loading';
    S.promise = fetch(url(specPath)).then(function (r) { if (!r.ok) throw new Error('找不到模型規格檔'); return r.json(); }).then(function (spec) {
      S.spec = spec;
      return import(url('vendor/ort/ort.wasm.min.mjs')).then(function (ort) {
        ort.env.wasm.wasmPaths = url('vendor/ort/'); ort.env.wasm.numThreads = 1; S.ort = ort; stage('download');
        return download(url('models/' + spec.onnx.file), spec.onnx.bytes, onProgress);
      }).then(function (bytes) {
        if (bytes.length !== spec.onnx.bytes) throw new Error('模型檔案大小不符，已拒絕載入。');
        stage('verify');
        return sha256Hex(bytes).then(function (h) {
          if (h !== spec.onnx.sha256) throw new Error('模型完整性檢查（SHA-256）失敗，已拒絕載入。');
          stage('init');
          return S.ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
        });
      });
    }).then(function (sess) { S.session = sess; S.status = 'ready'; return S; }, function (e) {
      // 網路類錯誤改成使用者看得懂的訊息；本程式自己丟出的錯誤（HTTP 狀態、大小、SHA-256）原樣保留
      var net = e && (e.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed|dynamically imported|network/i.test(String(e.message)));
      var err = net ? new Error('網路連線失敗，無法下載推論引擎或模型。請確認網路連線後按「重試」。') : e;
      S.status = 'error'; S.error = err; S.promise = null; throw err;
    });
    return S.promise;
  }

  /** 推論（Blob/File）。回傳 { labels, probs, predictedIndex, predicted, confidence, ms, ... }
   *  opts.debug（僅供驗證測試使用，網站介面不會傳）：額外回傳各階段雜湊與輸入張量，用來與 PyTorch 逐階段比對。 */
  function predict(blob, opts) {
    if (S.status !== 'ready') return Promise.reject(new Error('模型尚未載入'));
    var spec = S.spec, t0 = performance.now(), debug = opts && opts.debug;
    var letterbox = spec.preprocess.mode === 'letterbox', side = letterbox ? spec.preprocess.size : spec.preprocess.centerCrop;
    return decode(blob, spec.preprocess.exifOrientation === 'apply' ? 'apply' : 'ignore').then(function (img) {
      var rgb = Preprocess.rgbaToRgb(img.rgba, img.w, img.h), pre = letterbox ? Preprocess.preprocessLetterbox(rgb, img.w, img.h, spec.preprocess) : Preprocess.preprocessRGB(rgb, img.w, img.h, spec.preprocess), tPre = performance.now();
      if (!pre) throw new Error('影像的長寬比過於極端（超過約 448：1，例如很細長的全景圖），無法處理。請改用一般比例的照片。');
      var input = new S.ort.Tensor('float32', pre.tensor, [1, 3, side, side]), feeds = {}; feeds[spec.onnx.input] = input;
      return S.session.run(feeds).then(function (out) {
        var logits = Array.prototype.slice.call(out[spec.onnx.output].data), probs = Preprocess.softmax(logits), k = probs.indexOf(Math.max.apply(null, probs));
        var res = { labels: spec.classes.slice(), probs: probs, logits: logits, predictedIndex: k, predicted: spec.classes[k], confidence: probs[k],
          size: { w: img.w, h: img.h }, exifOrientation: img.exifOrientation, exifUndone: img.exifUndone, exifApplied: img.exifApplied, preprocessMode: letterbox ? 'letterbox' : 'centerCrop', preprocessMs: tPre - t0, inferMs: performance.now() - tPre, classMappingStatus: (spec.classMapping || {}).status };
        if (!debug) return res;
        var hx = function (u8) { return sha256Hex(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)); };
        return Promise.all([hx(rgb), hx(pre.resized.data), hx(pre.crop), hx(new Uint8Array(pre.tensor.buffer))]).then(function (h) {
          res.debug = { rgbSha: h[0], resizedSha: h[1], cropSha: h[2], tensorSha: h[3], tensor: pre.tensor, resized: { w: pre.resized.w, h: pre.resized.h } }; return res;
        });
      });
    });
  }

    return {
      support: support, load: load, predict: predict,
      get status() { return S.status; }, get spec() { return S.spec; }, get error() { return S.error; },
      isReady: function () { return S.status === 'ready'; },
      /** 規格檔（類別順序、前處理、限制）；不需下載模型 */
      loadSpec: function () { return S.spec ? Promise.resolve(S.spec) : fetch(url(specPath)).then(function (r) { if (!r.ok) throw new Error('找不到模型規格檔'); return r.json(); }).then(function (sp) { S.spec = sp; return sp; }); }
    };
  }

  // 供其他推論引擎（模型④ js/live-hier.js）共用同一份已測試的環境檢查、SHA-256 與影像解碼；不改變模型①②的行為
  PG.LiveUtil = { url: url, support: support, sha256Hex: sha256Hex, decode: decode };
  PG.Live = create('models/parrot_spec.json');     // 模型①：Himmel／Mochi 二分類
  PG.Live3 = create('models/parrot3_spec.json');   // 模型②：Himmel／Mochi／Others 三分類
})();
