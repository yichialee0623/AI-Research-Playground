/* ============================================================
 * 模型介接層（Inference Adapter）
 * UI 只透過 PG.Inference.predict() 取得結果，不直接讀取模擬資料。
 * 之後接真實模型，只需要實作 LiveAdapter，不用改 UI。詳見 docs/MODEL_INTEGRATION.md
 *
 * 介面：predict(modelId, input) -> Promise<Result>
 *   modelId : 'binary' | 'multi' | 'yolo' | 'hier'
 *   input   : { type: 'preset', id } | { type: 'upload', url }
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

  /* 預留：Live Inference Mode。收到模型後在這裡實作（建議 ONNX Runtime Web）。 */
  var LiveAdapter = {
    id: 'live',
    available: false,
    predict: function () {
      return Promise.reject(new Error('Live Inference Mode 尚未啟用：尚未載入任何經授權的模型。'));
    }
  };

  PG.Inference = {
    mode: 'simulation',
    adapters: { simulation: SimulationAdapter, live: LiveAdapter },
    setMode: function (m) {
      if (m === 'live' && !LiveAdapter.available) return false;
      this.mode = m; return true;
    },
    predict: function (modelId, input) { return this.adapters[this.mode].predict(modelId, input); }
  };
})();
