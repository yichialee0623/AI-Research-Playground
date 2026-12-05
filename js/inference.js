/* ============================================================
 * 模型介接層（Inference Adapter）
 * UI 只透過 PG.Inference.predict() 取得結果，不直接讀取模擬資料。
 * 之後接真實模型，只需要實作 LiveAdapter，不用改 UI。詳見 docs/MODEL_INTEGRATION.md
 *
 * 介面：predict(modelId, input) -> Promise<Result>
 *   modelId : 'binary' | 'multi' | 'yolo' | 'hier'
 *   input   : { type: 'preset', id } | { type: 'upload', url, file }
 *   Result  : { source:'simulation'|'live', supported:boolean, reason?, data?, note? }
 *     binary/multi: data = { labels:[...], probs:[...] }
 *     yolo        : data = { detections:[{cls,conf,box:[x,y,w,h]}] }   （box 為 400×300 座標）
 *     hier        : data = { p1, p2, p3 }
 * ============================================================ */
window.PG = window.PG || {};
(function () {
  var LABELS = { binary: ['Himmel', 'Mochi'], multi: ['Himmel', 'Mochi', 'Others'] };

  var SimulationAdapter = {
    id: 'simulation',
    predict: function (modelId, input) {
      if (input.type !== 'preset') {
        // 絕不對任意上傳影像產生假機率
        return Promise.resolve({ source: 'simulation', supported: false, reason: 'upload', note: PG.TEXT.uploadNote });
      }
      var im = PG.IMAGES.filter(function (x) { return x.id === input.id; })[0];
      var s = im.sim, data;
      if (modelId === 'binary' || modelId === 'multi') data = { labels: LABELS[modelId], probs: s[modelId] };
      else if (modelId === 'yolo') data = { detections: s.yolo };
      else data = { p1: s.hier[0], p2: s.hier[1], p3: s.hier[2] };
      return Promise.resolve({ source: 'simulation', supported: true, data: data, note: PG.TEXT.simNote });
    }
  };

  /* Live Inference：'binary'（Himmel／Mochi 二分類）與 'multi'（Himmel／Mochi／Others 三分類），皆為 ResNet18 ONNX（ONNX Runtime Web），
   * 在使用者瀏覽器內執行。上傳的影像只在記憶體處理，不傳送、不儲存。YOLO、階層式仍為教學模擬。 */
  var LiveAdapter = {
    id: 'live',
    available: true,
    models: ['binary', 'multi'],
    engine: function (modelId) { return modelId === 'multi' ? PG.Live3 : PG.Live; },
    predict: function (modelId, input) {
      if (this.models.indexOf(modelId) < 0 || input.type !== 'upload' || !input.file) return Promise.reject(new Error('此模型沒有真實推論。'));
      return this.engine(modelId).predict(input.file).then(function (r) { return { source: 'live', supported: true, data: r }; });
    }
  };

  PG.Inference = {
    mode: 'simulation',
    adapters: { simulation: SimulationAdapter, live: LiveAdapter },
    setMode: function (m) {
      if (m === 'live') return false; // Live 是「依模型與輸入自動選擇」，不是全域模式
      this.mode = m; return true;
    },
    /** 上傳影像 + 有真實模型 → Live；其餘 → 教學模擬 */
    hasLive: function (modelId) { return LiveAdapter.models.indexOf(modelId) >= 0; },
    predict: function (modelId, input) {
      if (input.type === 'upload' && this.hasLive(modelId)) return LiveAdapter.predict(modelId, input);
      return this.adapters[this.mode].predict(modelId, input);
    }
  };
})();
