/* ROC / AUROC 核心函式庫（純函式）
 * ROC 與 AUROC 一律由「完整的預測分數＋真實標籤」計算，不會、也不能從單一混淆矩陣推算。
 * 預測規則：score >= threshold → 預測為陽性（高風險）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ROC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** 固定種子的偽隨機數（mulberry32，純整數運算，所有瀏覽器結果相同） */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** 近似標準常態：12 個均勻亂數相加減 6（只用四則運算，跨平台一致） */
  function normal(r) { var s = 0; for (var i = 0; i < 12; i++) s += r(); return s - 6; }

  /**
   * 產生可重現的教學模擬資料。
   * sep = 陽性相對於陰性的分數平均差；分數會被截在 [0.001, 0.999] 並四捨五入到 3 位（因此會出現相同分數）。
   */
  function simulate(opts) {
    var r = rng(opts.seed), labels = [], scores = [];
    function make(label, n) {
      for (var i = 0; i < n; i++) {
        var s = opts.base + (label ? opts.sep : 0) + opts.sd * normal(r);
        s = Math.min(0.999, Math.max(0.001, s));
        labels.push(label); scores.push(Math.round(s * 1000) / 1000);
      }
    }
    make(0, opts.nNeg); make(1, opts.nPos);
    return { labels: labels, scores: scores };
  }

  /** 閾值下的混淆矩陣 */
  function confusionAt(labels, scores, thr) {
    var c = { tp: 0, fn: 0, fp: 0, tn: 0 };
    for (var i = 0; i < labels.length; i++) {
      var pred = scores[i] >= thr;
      if (labels[i] === 1) { if (pred) c.tp++; else c.fn++; } else { if (pred) c.fp++; else c.tn++; }
    }
    return c;
  }

  /**
   * ROC 曲線頂點：由高分到低分掃過每一個「不同的分數」，相同分數的樣本一起處理（因此產生斜線段，不是階梯）。
   * 起點 (0,0)，終點 (1,1)。
   */
  function curve(labels, scores) {
    var P = 0, N = 0;
    labels.forEach(function (l) { if (l === 1) P++; else N++; });
    var order = labels.map(function (_, i) { return i; }).sort(function (a, b) { return scores[b] - scores[a]; });
    var pts = [{ fpr: 0, tpr: 0, thr: Infinity }];
    if (P === 0 || N === 0) return { points: pts, P: P, N: N, auc: null };
    var tp = 0, fp = 0, i = 0;
    while (i < order.length) {
      var s = scores[order[i]];
      while (i < order.length && scores[order[i]] === s) { if (labels[order[i]] === 1) tp++; else fp++; i++; }
      pts.push({ fpr: fp / N, tpr: tp / P, thr: s });
    }
    return { points: pts, P: P, N: N, auc: trapezoid(pts) };
  }

  function trapezoid(pts) {
    var a = 0;
    for (var i = 1; i < pts.length; i++) a += (pts[i].fpr - pts[i - 1].fpr) * (pts[i].tpr + pts[i - 1].tpr) / 2;
    return a;
  }

  /** 另一種等價算法（Mann–Whitney U）：陽性分數 > 陰性分數的機率，相同分數算 0.5。用來交叉驗證。 */
  function aucPairwise(labels, scores) {
    var pos = [], neg = [];
    labels.forEach(function (l, i) { (l === 1 ? pos : neg).push(scores[i]); });
    if (!pos.length || !neg.length) return null;
    var w = 0;
    pos.forEach(function (p) { neg.forEach(function (n) { w += p > n ? 1 : p === n ? 0.5 : 0; }); });
    return w / (pos.length * neg.length);
  }

  /** 直方圖：把分數分到 bins 個等寬區間，回傳陽性／陰性各區間人數 */
  function histogram(labels, scores, bins) {
    var pos = new Array(bins).fill(0), neg = new Array(bins).fill(0);
    labels.forEach(function (l, i) { var b = Math.min(bins - 1, Math.floor(scores[i] * bins)); (l === 1 ? pos : neg)[b]++; });
    return { pos: pos, neg: neg };
  }

  return { rng: rng, simulate: simulate, confusionAt: confusionAt, curve: curve, trapezoid: trapezoid, aucPairwise: aucPairwise, histogram: histogram };
});
