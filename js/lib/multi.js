/* 多類別混淆矩陣核心函式庫（純函式，無 DOM 依賴）
 * 矩陣約定：m[i][j] = 「實際為第 i 類、被預測為第 j 類」的人數（列＝實際，欄＝預測），與二元混淆矩陣一致。
 *
 * 計算規則（網站與測驗都遵守）：
 *  1. 分母為 0 → 該指標為 null（顯示 N/A），不當成 0。
 *  2. Macro／Weighted 平均只納入「該指標有定義」的類別；沒有定義的類別不納入，並回報被排除的類別。
 *     - Precision 無定義：該類從未被預測（TP+FP = 0）
 *     - Recall 無定義：該類實際人數為 0（TP+FN = 0）
 *     - Specificity 無定義：該類以外沒有人（TN+FP = 0）
 *     - F1 無定義：該類既沒有實際樣本、也從未被預測（2TP+FP+FN = 0）
 *  3. Weighted 的權重＝各類實際人數（support）；平均時只對有定義的類別重新正規化權重。
 *  4. Macro F1 ＝ 各類別 F1 的算術平均，不是「Macro Precision 與 Macro Recall 的調和平均」。
 *  5. Micro 平均先把所有類別的 TP／FP／FN／TN 加總再計算；單標籤多類別分類中 Micro Precision＝Micro Recall＝Micro F1＝Accuracy。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Multi = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_CELL = 1000000;
  var KEYS = ['precision', 'recall', 'specificity', 'f1'];

  function ratio(n, d) { return d === 0 ? null : n / d; }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }

  function isSquare(m) { return Array.isArray(m) && m.length >= 2 && m.every(function (r) { return Array.isArray(r) && r.length === m.length; }); }

  /** 逐類別 One-vs-Rest 統計 */
  function perClass(m) {
    var k = m.length, total = sum(m.map(sum));
    return m.map(function (row, i) {
      var tp = m[i][i], fn = sum(row) - tp, fp = sum(m.map(function (r) { return r[i]; })) - tp, tn = total - tp - fn - fp;
      return {
        index: i, tp: tp, fn: fn, fp: fp, tn: tn, support: tp + fn, predicted: tp + fp,
        precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn), specificity: ratio(tn, tn + fp), f1: ratio(2 * tp, 2 * tp + fp + fn)
      };
    });
  }

  /** 平均：macro / weighted（排除無定義類別）與 micro（先加總） */
  function averages(m) {
    var pc = perClass(m), out = { macro: {}, weighted: {}, micro: {} };
    var tp = sum(pc.map(function (c) { return c.tp; })), fp = sum(pc.map(function (c) { return c.fp; })),
      fn = sum(pc.map(function (c) { return c.fn; })), tn = sum(pc.map(function (c) { return c.tn; }));
    KEYS.forEach(function (key) {
      var used = pc.filter(function (c) { return c[key] !== null; });
      var excluded = pc.filter(function (c) { return c[key] === null; }).map(function (c) { return c.index; });
      var wsum = sum(used.map(function (c) { return c.support; }));
      out.macro[key] = used.length ? { value: sum(used.map(function (c) { return c[key]; })) / used.length, n: used.length, excluded: excluded } : { value: null, n: 0, excluded: excluded };
      out.weighted[key] = wsum > 0 ? { value: sum(used.map(function (c) { return c.support * c[key]; })) / wsum, weightTotal: wsum, excluded: excluded } : { value: null, weightTotal: 0, excluded: excluded };
    });
    out.micro = { precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn), specificity: ratio(tn, tn + fp), f1: ratio(2 * tp, 2 * tp + fp + fn), pooled: { tp: tp, fp: fp, fn: fn, tn: tn } };
    // 對照：Macro Precision 與 Macro Recall 的調和平均（不等於 Macro F1）
    var mp = out.macro.precision.value, mr = out.macro.recall.value;
    out.harmonicOfMacro = (mp === null || mr === null || mp + mr === 0) ? null : 2 * mp * mr / (mp + mr);
    return out;
  }

  function summary(m) {
    var total = sum(m.map(sum)), trace = sum(m.map(function (r, i) { return r[i]; }));
    return { total: total, correct: trace, accuracy: ratio(trace, total), perClass: perClass(m), averages: averages(m) };
  }

  /**
   * 將多類別合併為二元：positives 為被視為「陽性（高風險）」的類別索引。
   * 回傳合併後 2×2（tp,fn,fp,tn）與「四類錯誤 vs 篩檢錯誤」的差異。
   */
  function mergeToBinary(m, positives) {
    var pos = {}; positives.forEach(function (i) { pos[i] = true; });
    var c = { tp: 0, fn: 0, fp: 0, tn: 0 }, withinGroupErrors = 0, crossGroupErrors = 0;
    for (var i = 0; i < m.length; i++) for (var j = 0; j < m.length; j++) {
      var n = m[i][j], ai = !!pos[i], pj = !!pos[j];
      if (ai && pj) c.tp += n; else if (ai && !pj) c.fn += n; else if (!ai && pj) c.fp += n; else c.tn += n;
      if (i !== j) { if (ai === pj) withinGroupErrors += n; else crossGroupErrors += n; }
    }
    var total = c.tp + c.fn + c.fp + c.tn;
    return { cm: c, total: total, multiErrors: withinGroupErrors + crossGroupErrors, screeningErrors: c.fn + c.fp, hiddenErrors: withinGroupErrors, withinGroupErrors: withinGroupErrors, crossGroupErrors: crossGroupErrors };
  }

  /** 驗證矩陣（非負整數）；回傳 null 代表有效 */
  function validate(m) {
    if (!isSquare(m)) return '矩陣必須是 3×3 或 4×4 的方陣';
    for (var i = 0; i < m.length; i++) for (var j = 0; j < m.length; j++) {
      var v = m[i][j]; if (!Number.isInteger(v) || v < 0 || v > MAX_CELL) return '所有格子都必須是 0 以上的整數';
    }
    return null;
  }

  return { KEYS: KEYS, MAX_CELL: MAX_CELL, perClass: perClass, averages: averages, summary: summary, mergeToBinary: mergeToBinary, validate: validate, isSquare: isSquare };
});
