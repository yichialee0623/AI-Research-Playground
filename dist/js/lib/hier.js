/* 階層式分類（模型④）的純函式：Sigmoid、六類路徑機率、Argmax、三類映射、Hard／Soft 決策、各階段條件式分數、分片合併。
 * 無 DOM、無網路；可在 Node 直接測試（tests/unit.hier.test.cjs）。公式與訓練程式 parrot_classifier_hierarchical_v1.py 的 leaf_probs 完全相同。
 *
 *   五個階段（模型輸出順序固定）：p1 Bird → p2 Parrot → p3 Budgerigar → p4 Own Budgerigar → p5 Himmel。每個輸出各自套用 Sigmoid（不是 Softmax）。
 *   六類（順序固定）：Himmel、Mochi、Other_Budgerigar、Other_Parrot、Other_Bird、Non_Bird
 *     Himmel = p1·p2·p3·p4·p5          Mochi = p1·p2·p3·p4·(1−p5)       Other_Budgerigar = p1·p2·p3·(1−p4)
 *     Other_Parrot = p1·p2·(1−p3)       Other_Bird = p1·(1−p2)           Non_Bird = 1−p1
 *   正式分類（Soft）：六類路徑機率取 Argmax（同分取較前面的類別）→ 最終六類 → 映射成三類（後四類都是 Others）。
 *   Hard（固定門檻 0.5、僅供對照）：p_k ≥ 0.5 才往下一層；與 Soft 共用同一份五維輸出，不需重新執行 CNN。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.HierLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var STAGES = ['S1_Bird', 'S2_Parrot', 'S3_Budgerigar', 'S4_Own_Budgerigar', 'S5_Himmel'];
  var LEAVES = ['Himmel', 'Mochi', 'Other_Budgerigar', 'Other_Parrot', 'Other_Bird', 'Non_Bird'];
  var THREE = ['Himmel', 'Mochi', 'Others'];
  var THREE_MAP = [0, 1, 2, 2, 2, 2];
  var HARD_THRESHOLD = 0.5;

  function sigmoid(x) { return x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)); } // 數值穩定（大負值不會溢位）
  /** 五個 logits → 五個 Sigmoid 分數 */
  function sigmoids(logits) {
    if (!logits || logits.length !== 5) throw new Error('需要 5 個 logits（S1–S5），實際 ' + (logits && logits.length));
    return Array.prototype.map.call(logits, function (x) { if (typeof x !== 'number' || isNaN(x)) throw new Error('logit 不是有效數字：' + x); return sigmoid(x); });
  }
  function checkP(p) {
    if (!p || p.length !== 5) throw new Error('需要 5 個階段分數（p1–p5）');
    for (var i = 0; i < 5; i++) if (typeof p[i] !== 'number' || isNaN(p[i]) || p[i] < 0 || p[i] > 1) throw new Error('階段分數必須在 0–1：p' + (i + 1) + '=' + p[i]);
  }
  /** 五個階段分數 → 六類路徑機率（順序同 LEAVES；總和恆為 1） */
  function leafProbs(p) {
    checkP(p); var a = p[0], b = p[1], c = p[2], d = p[3], e = p[4];
    return [a * b * c * d * e, a * b * c * d * (1 - e), a * b * c * (1 - d), a * b * (1 - c), a * (1 - b), 1 - a];
  }
  /** 第一個最大值的索引（同分取前面的；與 torch／numpy argmax 的同分行為一致） */
  function argmax(v) { var k = 0; for (var i = 1; i < v.length; i++) if (v[i] > v[k]) k = i; return k; }
  /** 六類 → 三類分布（Others = 後四類的路徑機率總和）。僅供顯示；不是正式分類依據。 */
  function threeDist(leaf) { return [leaf[0], leaf[1], leaf[2] + leaf[3] + leaf[4] + leaf[5]]; }
  /** 各階段條件式分數：conditional[k]＝已通過前面各階段時，通過第 k 階段的機率（＝p_k）；reach[k]＝到達並通過第 k 階段的累積機率。 */
  function stageScores(p) {
    checkP(p); var reach = [], r = 1;
    for (var i = 0; i < 5; i++) { r *= p[i]; reach.push(r); }
    return STAGES.map(function (name, i) { return { stage: name, conditional: p[i], reach: reach[i] }; });
  }
  /** Soft（正式）：六類路徑機率 Argmax → 三類映射 */
  function soft(p) {
    var leaf = leafProbs(p), k = argmax(leaf);
    return { leafProbs: leaf, leafIndex: k, leaf: LEAVES[k], leafConfidence: leaf[k], threeIndex: THREE_MAP[k], three: THREE[THREE_MAP[k]] };
  }
  /** Hard（固定 0.5 門檻，僅供對照）：由上而下，第一個 p_k < 0.5 的階段決定被拒絕的類別。 */
  function hard(p, threshold) {
    checkP(p); var t = threshold == null ? HARD_THRESHOLD : threshold, k;
    if (p[0] < t) k = 5; else if (p[1] < t) k = 4; else if (p[2] < t) k = 3; else if (p[3] < t) k = 2; else k = p[4] >= t ? 0 : 1;
    return { leafIndex: k, leaf: LEAVES[k], threeIndex: THREE_MAP[k], three: THREE[THREE_MAP[k]] };
  }
  /** 一次算出全部（logits → 分數 → 六類 → 正式／Hard／三類分布／各階段）。 */
  function analyze(logits) {
    var p = sigmoids(logits), s = soft(p), h = hard(p), aggK = argmax(threeDist(s.leafProbs));
    return { logits: Array.prototype.slice.call(logits), p: p, stages: stageScores(p), leafProbs: s.leafProbs, leafLabels: LEAVES.slice(),
      final: { leafIndex: s.leafIndex, leaf: s.leaf, confidence: s.leafConfidence, threeIndex: s.threeIndex, three: s.three },
      threeDist: threeDist(s.leafProbs), threeLabels: THREE.slice(), hard: h, hardAgreesWithSoft: h.leafIndex === s.leafIndex,
      aggregatedThreeIndex: aggK, // 僅供對照：「先合併三類再 Argmax」。正式分類不使用它；兩者不同時以 final（六類 Argmax）為準。
      aggregatedDiffers: aggK !== s.threeIndex };
  }

  /* ---- 模型分片 ---- */
  /** 依序把分片放進單一 Uint8Array（不改變任何位元組）。大小不符或數量不符直接丟錯。 */
  function mergeShards(chunks, totalBytes) {
    var sum = 0; for (var i = 0; i < chunks.length; i++) sum += chunks[i].length;
    if (sum !== totalBytes) throw new Error('分片總大小不符（' + sum + ' ≠ ' + totalBytes + '）');
    var out = new Uint8Array(totalBytes), o = 0; for (var j = 0; j < chunks.length; j++) { out.set(chunks[j], o); o += chunks[j].length; } return out;
  }
  /** 檢查分片規格（供載入前與測試使用）：順序、大小上限、總和一致。回傳問題清單（空＝正常）。 */
  function checkShardPlan(onnx) {
    var pr = [], sum = 0; if (!onnx || !onnx.shards || !onnx.shards.length) return ['沒有分片清單'];
    onnx.shards.forEach(function (s, i) {
      sum += s.bytes; if (s.bytes <= 0) pr.push('分片 ' + (i + 1) + ' 大小無效'); if (s.bytes > onnx.shardMaxBytes) pr.push('分片 ' + (i + 1) + ' 超過上限');
      if (!/^[0-9a-f]{64}$/.test(s.sha256)) pr.push('分片 ' + (i + 1) + ' SHA-256 格式錯誤'); if (!new RegExp('\\.part' + ('00' + (i + 1)).slice(-3) + '$').test(s.file)) pr.push('分片順序與檔名不符：' + s.file);
    });
    if (sum !== onnx.bytes) pr.push('分片大小總和 ' + sum + ' ≠ 模型大小 ' + onnx.bytes); if (onnx.shardCount !== onnx.shards.length) pr.push('shardCount 與清單不符');
    if (!/^[0-9a-f]{64}$/.test(onnx.sha256)) pr.push('合併後 SHA-256 格式錯誤');
    return pr;
  }
  return { STAGES: STAGES, LEAVES: LEAVES, THREE: THREE, THREE_MAP: THREE_MAP, HARD_THRESHOLD: HARD_THRESHOLD, sigmoid: sigmoid, sigmoids: sigmoids, leafProbs: leafProbs, argmax: argmax,
    threeDist: threeDist, stageScores: stageScores, soft: soft, hard: hard, analyze: analyze, mergeShards: mergeShards, checkShardPlan: checkShardPlan };
});
