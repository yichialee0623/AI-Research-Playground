/* 評估指標核心函式庫（純函式，無 DOM 依賴；瀏覽器與 Node 皆可使用） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Metrics = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_COUNT = 1000000;

  /** 分母為 0 時回傳 null（UI 顯示 N/A） */
  function ratio(n, d) { return d === 0 ? null : n / d; }

  /** 解析使用者輸入的人數：必須為非負整數 */
  function parseCount(raw, max) {
    max = max || MAX_COUNT;
    var s = String(raw == null ? '' : raw).trim();
    if (s === '') return { ok: false, error: '請輸入數字（不可空白）' };
    if (!/^\d+$/.test(s)) return { ok: false, error: '只能輸入非負整數（0、1、2…），不可有小數點、負號或文字' };
    var v = Number(s);
    if (v > max) return { ok: false, error: '數字過大，請輸入 ' + max.toLocaleString('en-US') + ' 以下的整數' };
    return { ok: true, value: v };
  }

  function binaryMetrics(c) {
    var tp = c.tp, fn = c.fn, fp = c.fp, tn = c.tn;
    return {
      total: tp + fn + fp + tn,
      accuracy: ratio(tp + tn, tp + tn + fp + fn),
      recall: ratio(tp, tp + fn),
      precision: ratio(tp, tp + fp),
      specificity: ratio(tn, tn + fp),
      f1: ratio(2 * tp, 2 * tp + fp + fn),
      fpr: ratio(fp, fp + tn),
      fnr: ratio(fn, fn + tp)
    };
  }

  function fmtPct(x, digits) {
    if (x === null || x === undefined || Number.isNaN(x)) return 'N/A';
    return (x * 100).toFixed(digits === undefined ? 1 : digits) + '%';
  }

  /** 七個指標的說明資料：名稱、公式、代入過程、結果、白話解釋 */
  var DEFS = [
    { key: 'accuracy', zh: '準確率', en: 'Accuracy', formula: '(TP + TN) / (TP + TN + FP + FN)',
      parts: function (c) { return { n: [c.tp, c.tn], d: [c.tp, c.tn, c.fp, c.fn], nl: '(' + [c.tp, c.tn].join(' + ') + ')', dl: '(' + [c.tp, c.tn, c.fp, c.fn].join(' + ') + ')' }; },
      explain: '所有受檢者之中，模型「判對」的比例。注意：當高風險者很少時，只要全部猜「正常」就能拿到很高的 Accuracy。' },
    { key: 'recall', zh: '召回率', en: 'Recall（Sensitivity／TPR）', formula: 'TP / (TP + FN)',
      parts: function (c) { return { n: [c.tp], d: [c.tp, c.fn], nl: String(c.tp), dl: '(' + [c.tp, c.fn].join(' + ') + ')' }; },
      explain: '真正高風險的人之中，模型成功抓出幾成。越高代表漏掉的人越少，是醫療篩檢最重視的指標之一。' },
    { key: 'precision', zh: '精確率', en: 'Precision（PPV）', formula: 'TP / (TP + FP)',
      parts: function (c) { return { n: [c.tp], d: [c.tp, c.fp], nl: String(c.tp), dl: '(' + [c.tp, c.fp].join(' + ') + ')' }; },
      explain: '模型喊「高風險」的人之中，真的是高風險的比例。越高代表誤報越少、需要複檢的人越少。' },
    { key: 'specificity', zh: '特異度', en: 'Specificity（TNR）', formula: 'TN / (TN + FP)',
      parts: function (c) { return { n: [c.tn], d: [c.tn, c.fp], nl: String(c.tn), dl: '(' + [c.tn, c.fp].join(' + ') + ')' }; },
      explain: '真正低風險的人之中，模型正確排除的比例。越高代表越少健康的人被誤嚇一跳。' },
    { key: 'f1', zh: 'F1 分數', en: 'F1-score', formula: '2TP / (2TP + FP + FN)',
      parts: function (c) { return { n: [2 * c.tp], d: [2 * c.tp, c.fp, c.fn], nl: '2 × ' + c.tp, dl: '(2 × ' + c.tp + ' + ' + c.fp + ' + ' + c.fn + ')' }; },
      explain: 'Precision 與 Recall 的調和平均。兩者都高，F1 才會高；只要有一個很低，F1 就會被拉低。' },
    { key: 'fpr', zh: '偽陽性率（誤報率）', en: 'False Positive Rate', formula: 'FP / (FP + TN)',
      parts: function (c) { return { n: [c.fp], d: [c.fp, c.tn], nl: String(c.fp), dl: '(' + [c.fp, c.tn].join(' + ') + ')' }; },
      explain: '低風險的人之中，被誤判成高風險的比例，等於 1 − Specificity。ROC 曲線的橫軸就是它。' },
    { key: 'fnr', zh: '偽陰性率（漏判率）', en: 'False Negative Rate', formula: 'FN / (FN + TP)',
      parts: function (c) { return { n: [c.fn], d: [c.fn, c.tp], nl: String(c.fn), dl: '(' + [c.fn, c.tp].join(' + ') + ')' }; },
      explain: '高風險的人之中，被漏掉的比例，等於 1 − Recall。篩檢情境通常希望它越低越好。' }
  ];

  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }

  /** 回傳每個指標的完整說明卡資料 */
  function metricCards(c) {
    var m = binaryMetrics(c);
    return DEFS.map(function (def) {
      var p = def.parts(c);
      var num = sum(p.n), den = sum(p.d);
      var value = m[def.key];
      var sub = p.nl + ' / ' + p.dl + ' = ' + num + ' / ' + den +
        (value === null ? ' → 分母為 0，無法計算（N/A）' : ' = ' + fmtPct(value, 2));
      return { key: def.key, zh: def.zh, en: def.en, formula: def.formula, substitution: sub, value: value, display: fmtPct(value, 1), explain: def.explain, na: value === null };
    });
  }

  /**
   * 將 N 個人依類別分配到最多 maxCells 個方格（比例化視覺呈現）。
   * 每個方格代表 perCell 人；非 0 類別至少保留 1 格，確保少數類別（如漏判）不會消失。
   */
  function allocateCells(counts, maxCells) {
    var total = sum(counts);
    var perCell = Math.max(1, Math.ceil(total / maxCells));
    var cells = counts.map(function (n) { return n === 0 ? 0 : Math.max(1, Math.round(n / perCell)); });
    return { perCell: perCell, cells: cells, scaled: perCell > 1 };
  }

  /** 階層式路徑機率：回傳四類最終機率，總和恆為 1 */
  function pathProbs(p1, p2, p3) {
    return {
      nonBird: 1 - p1,
      otherBird: p1 * (1 - p2),
      himmel: p1 * p2 * (1 - p3),
      mochi: p1 * p2 * p3
    };
  }
  var PATH_KEYS = ['nonBird', 'otherBird', 'himmel', 'mochi'];
  function topClass(probs) {
    var best = PATH_KEYS[0];
    PATH_KEYS.forEach(function (k) { if (probs[k] > probs[best]) best = k; });
    return best;
  }

  return { MAX_COUNT: MAX_COUNT, ratio: ratio, parseCount: parseCount, binaryMetrics: binaryMetrics, fmtPct: fmtPct,
    metricCards: metricCards, allocateCells: allocateCells, pathProbs: pathProbs, PATH_KEYS: PATH_KEYS, topClass: topClass };
});
