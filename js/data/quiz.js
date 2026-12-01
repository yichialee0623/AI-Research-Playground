/* ============================================================
 * 觀念挑戰 Quiz 題庫（集中存放，要新增題目只需在這裡加一筆）
 *
 * 每題：{ id, area:'binary'|'multi', level:'basic'|'advanced', tag, gen(r) }
 *   gen(r) 每次都用亂數 r 重新產生題目數據，並「由程式計算」正確答案。
 *   回傳（mcq）{ kind:'mcq', stem, choices[], answerIndex, explain, fixedOrder? }
 *   回傳（num） { kind:'num', stem, unit:'percent'|'decimal'|'count', decimals, answer, explain }
 *   選填：matrix { rowLabels, colLabels, values, highlight:[r,c] }（判讀用的表格）
 *   verify：記錄計算所依據的原始數據，單元測試會用獨立公式重新驗算。
 * 所有題目數據皆為教學模擬，不是真實研究結果。
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../lib/metrics.js'), require('../lib/multi.js'), require('../lib/quiz.js'));
  else root.QuizBank = factory(root.Metrics, root.Multi, root.QuizEngine);
})(typeof self !== 'undefined' ? self : this, function (M, Mu, Q) {
  'use strict';
  var ri = Q.ri, pick = Q.pick;
  var P = function (x) { return (x * 100).toFixed(1) + '%'; };
  var SIM = '（教學模擬資料）';
  var BIN_ROWS = ['實際：高風險', '實際：低風險'], BIN_COLS = ['預測：高風險', '預測：低風險'];

  /* ---------- 二元：共用產生器 ---------- */
  function genCm(r) {
    var pos = ri(r, 20, 60), neg = ri(r, 60, 200), tp = ri(r, Math.ceil(pos * 0.5), pos - 3), fp = ri(r, 3, Math.floor(neg * 0.4));
    return { tp: tp, fn: pos - tp, fp: fp, tn: neg - fp };
  }
  function cmMatrix(c, hl) { return { rowLabels: BIN_ROWS, colLabels: BIN_COLS, values: [[c.tp, c.fn], [c.fp, c.tn]], highlight: hl }; }
  function cmText(c) { return 'TP = ' + c.tp + '、FN = ' + c.fn + '、FP = ' + c.fp + '、TN = ' + c.tn; }
  function card(c, key) { return M.metricCards(c).filter(function (x) { return x.key === key; })[0]; }

  function metricDef(id, level, key, label, decimals) {
    return { id: id, area: 'binary', level: level, tag: '指標計算題', gen: function (r) {
      var c = genCm(r), m = M.binaryMetrics(c)[key];
      return { kind: 'num', stem: '下表是某 AI 篩檢模型的測試結果' + SIM + '。請計算「' + label + '」。', matrix: cmMatrix(c), unit: 'percent', decimals: decimals || 1, answer: m * 100,
        explain: label + ' = ' + card(c, key).formula + '。代入：' + card(c, key).substitution + '。', verify: { type: 'binary', key: key, cm: c } };
    } };
  }

  var BINARY = [
    /* ===== 初階 ===== */
    metricDef('b-acc', 'basic', 'accuracy', '準確率 Accuracy'),
    metricDef('b-rec', 'basic', 'recall', '召回率 Recall'),
    metricDef('b-pre', 'basic', 'precision', '精確率 Precision'),
    metricDef('b-f1', 'basic', 'f1', 'F1 分數'),
    { id: 'b-cell', area: 'binary', level: 'basic', tag: '混淆矩陣判讀題', gen: function (r) {
      var c = genCm(r), pos = ri(r, 0, 3), rc = [[0, 0], [0, 1], [1, 0], [1, 1]][pos];
      return { kind: 'mcq', fixedOrder: true, stem: '表中被標示（橘色框）的格子代表哪一種結果？', matrix: cmMatrix(c, rc),
        choices: ['TP 真正例：高風險者被正確抓到', 'FN 假負例：高風險者被漏判', 'FP 假正例：低風險者被誤報', 'TN 真負例：低風險者被正確排除'], answerIndex: pos,
        explain: '列是「實際」、欄是「預測」。第 ' + (rc[0] + 1) + ' 列（' + BIN_ROWS[rc[0]] + '）與第 ' + (rc[1] + 1) + ' 欄（' + BIN_COLS[rc[1]] + '）交會的格子，就是「' + ['TP', 'FN', 'FP', 'TN'][pos] + '」。', verify: { type: 'cell', pos: pos } };
    } },
    { id: 'b-flag', area: 'binary', level: 'basic', tag: '混淆矩陣判讀題', gen: function (r) {
      var c = genCm(r);
      return { kind: 'num', stem: '依下表，模型一共把多少人判為「高風險」（預測為陽性）？', matrix: cmMatrix(c), unit: 'count', answer: c.tp + c.fp,
        explain: '被判為高風險的人＝預測為高風險的整欄＝TP + FP = ' + c.tp + ' + ' + c.fp + ' = ' + (c.tp + c.fp) + ' 人。', verify: { type: 'flagged', cm: c } };
    } },
    { id: 'b-denom', area: 'binary', level: 'basic', tag: '單選題', gen: function () {
      return { kind: 'mcq', stem: 'Recall（召回率）的分母是哪一個？', choices: ['TP + FN（所有實際高風險的人）', 'TP + FP（所有被判為高風險的人）', 'TN + FP（所有實際低風險的人）', 'TP + TN + FP + FN（所有人）'], answerIndex: 0,
        explain: 'Recall 問的是「真正高風險的人裡，抓到幾成」，所以分母是實際高風險者 TP + FN。TP + FP 是 Precision 的分母。' };
    } },
    { id: 'b-screen', area: 'binary', level: 'basic', tag: '醫療篩檢情境題', gen: function () {
      return { kind: 'mcq', stem: '某 AI 輔助工具用於口腔癌「初步篩檢」，目標是盡量不要漏掉高風險者，疑似者會再由醫師複檢。哪一個指標最需要優先關注？', choices: ['Recall（召回率）', 'Specificity（特異度）', 'Accuracy（準確率）', '模型大小'], answerIndex: 0,
        explain: '初篩最怕漏判（FN），Recall 衡量的正是「高風險者被抓到的比例」。當然也不能完全不管誤報，否則複檢量會過大，所以要搭配 Precision 或 Specificity 一起看。' };
    } },
    { id: 'b-allnormal', area: 'binary', level: 'basic', tag: '指標計算題', gen: function (r) {
      var N = pick(r, [1000, 2000, 5000]), np = ri(r, 5, 30), acc = (N - np) / N;
      return { kind: 'num', stem: '一個模型對所有人都回答「正常」。受檢者共 ' + N + ' 人，其中只有 ' + np + ' 人是高風險' + SIM + '。這個模型的 Accuracy 是多少？', unit: 'percent', decimals: 1, answer: acc * 100,
        explain: '全部判正常：TP = 0、FN = ' + np + '、FP = 0、TN = ' + (N - np) + '。Accuracy = ' + (N - np) + ' / ' + N + ' = ' + P(acc) + '，但 Recall = 0 / ' + np + ' = 0%，一個高風險者也沒找到。這就是 Accuracy 陷阱。', verify: { type: 'allNormal', N: N, np: np } };
    } },
    { id: 'b-fprspec', area: 'binary', level: 'basic', tag: '單選題', gen: function () {
      return { kind: 'mcq', stem: 'Specificity（特異度）與 False Positive Rate（誤報率）的關係是？', choices: ['兩者相加等於 1（100%）', '兩者相等', '兩者相乘等於 1', '兩者沒有關係'], answerIndex: 0,
        explain: 'Specificity = TN/(TN+FP)，FPR = FP/(FP+TN)，分母相同、分子 TN 與 FP 加起來就是分母，所以 Specificity + FPR = 1。同理 Recall + FNR = 1。' };
    } },

    /* ===== 進階 ===== */
    { id: 'a-compare', area: 'binary', level: 'advanced', tag: '醫療篩檢情境題', gen: function (r) {
      var A, B, ra, rb, n = 0;
      do { A = genCm(r); B = genCm(r); ra = M.binaryMetrics(A).recall; rb = M.binaryMetrics(B).recall; n++; } while (Math.abs(ra - rb) < 0.03 && n < 50);
      return { kind: 'mcq', fixedOrder: true, stem: '兩個篩檢模型的測試結果' + SIM + '：\n模型 A：' + cmText(A) + '\n模型 B：' + cmText(B) + '\n若篩檢目標是「盡量不漏掉高風險者」，應該優先選哪一個？', choices: ['模型 A', '模型 B'], answerIndex: ra > rb ? 0 : 1,
        explain: '以 Recall 比較：模型 A = ' + P(ra) + '，模型 B = ' + P(rb) + '。Recall 較高者漏判較少，所以選「模型 ' + (ra > rb ? 'A' : 'B') + '」。（仍應同時檢視誤報 FP：A 為 ' + A.fp + ' 人、B 為 ' + B.fp + ' 人。）', verify: { type: 'compareRecall', A: A, B: B } };
    } },
    { id: 'a-fpr', area: 'binary', level: 'advanced', tag: '指標計算題', gen: function (r) {
      var c = genCm(r), v = M.binaryMetrics(c).fpr;
      return { kind: 'num', stem: '下表是某模型的測試結果' + SIM + '。請計算誤報率 False Positive Rate（以小數表示，不是百分比）。', matrix: cmMatrix(c), unit: 'decimal', decimals: 3, answer: v,
        explain: 'FPR = FP / (FP + TN)。代入：' + card(c, 'fpr').substitution + '。', verify: { type: 'binary', key: 'fpr', cm: c, scale: 1 } };
    } },
    metricDef('a-spec', 'advanced', 'specificity', '特異度 Specificity'),
    { id: 'a-tp', area: 'binary', level: 'advanced', tag: '指標計算題', gen: function (r) {
      var np = pick(r, [20, 40, 60, 80, 100]), rec = pick(r, [60, 70, 80, 90, 95]), tp = np * rec / 100;
      return { kind: 'num', stem: '某資料集有 ' + np + ' 位實際高風險者' + SIM + '。已知模型的 Recall 為 ' + rec + '%，請問 TP（被正確抓到的高風險者）有幾人？', unit: 'count', answer: Math.round(tp),
        explain: 'Recall = TP / (TP + FN) = TP / ' + np + ' = ' + rec + '%，所以 TP = ' + np + ' × ' + rec + '% = ' + Math.round(tp) + ' 人，漏判 FN = ' + (np - Math.round(tp)) + ' 人。', verify: { type: 'tp', np: np, rec: rec } };
    } },
    { id: 'a-baserate', area: 'binary', level: 'advanced', tag: '醫療篩檢情境題', gen: function (r) {
      var prev = pick(r, [1, 2, 5]), rec = pick(r, [80, 90, 95]), spec = pick(r, [90, 95, 98]), N = 10000;
      var pos = N * prev / 100, tp = pos * rec / 100, neg = N - pos, fp = neg * (100 - spec) / 100, v = tp / (tp + fp);
      return { kind: 'num', stem: '某疾病在受檢族群中的盛行率為 ' + prev + '%（共 ' + N + ' 人）' + SIM + '。模型的 Recall 為 ' + rec + '%、Specificity 為 ' + spec + '%。被模型判為高風險的人中，真正高風險的比例（Precision）是多少？', unit: 'percent', decimals: 1, answer: v * 100,
        explain: '實際高風險 ' + pos + ' 人 → TP = ' + pos + '×' + rec + '% = ' + tp + '；低風險 ' + neg + ' 人 → FP = ' + neg + '×(1−' + spec + '%) = ' + fp.toFixed(1) + '。Precision = ' + tp + ' / (' + tp + ' + ' + fp.toFixed(1) + ') = ' + P(v) + '。盛行率低時，即使 Recall 與 Specificity 都不錯，Precision 仍可能偏低。', verify: { type: 'baserate', prev: prev, rec: rec, spec: spec, N: N } };
    } },
    { id: 'a-thresh', area: 'binary', level: 'advanced', tag: '單選題', gen: function () {
      return { kind: 'mcq', stem: '把分類 Threshold（閾值）調「高」，模型更不容易喊高風險。通常會發生什麼事？', choices: ['Recall 下降、誤報率（FPR）下降', 'Recall 上升、誤報率上升', 'Recall 上升、誤報率下降', 'Recall 與誤報率都不變'], answerIndex: 0,
        explain: '閾值變高，判為陽性的人變少：被抓到的高風險者減少（Recall↓），被誤報的低風險者也減少（FPR↓）。這就是 ROC 曲線上「沿著曲線移動」的意思。' };
    } },
    { id: 'a-auc', area: 'binary', level: 'advanced', tag: '單選題', gen: function () {
      return { kind: 'mcq', stem: '只拖曳 Threshold 滑桿、不更換模型與資料，ROC 曲線與 AUROC 會如何？', choices: ['曲線與 AUROC 都不變，只有曲線上的操作點移動', 'AUROC 會跟著改變', '曲線會整條平移', '曲線會變成階梯'], answerIndex: 0,
        explain: 'ROC 曲線由「所有可能的閾值」一次畫出，AUROC 是整條曲線下的面積，與您目前選哪個閾值無關。閾值只決定「目前在曲線上的哪一點」。AUROC 也不能由單一混淆矩陣推算。' };
    } },
    { id: 'a-aucmean', area: 'binary', level: 'advanced', tag: '單選題', gen: function () {
      return { kind: 'mcq', stem: '模型的 AUROC = 0.90，最貼切的白話解釋是？', choices: ['隨機抽一位高風險者與一位低風險者，模型給高風險者較高分的機率約為 90%', '模型的 Accuracy 是 90%', '90% 的高風險者會被抓到（Recall = 90%）', '模型有 10% 的機率完全出錯'], answerIndex: 0,
        explain: 'AUROC 衡量「排序能力」：隨機配對一位陽性與一位陰性，陽性分數較高的機率（相同分數算 0.5）。它不是 Accuracy，也不是特定閾值下的 Recall。AUROC = 0.5 等於隨機猜測，1.0 為完美排序。' };
    } },
    { id: 'a-shift', area: 'binary', level: 'advanced', tag: '指標計算題', gen: function (r) {
      var c = genCm(r), k = ri(r, 1, Math.min(4, c.fn)), m = ri(r, 2, 12), nc = { tp: c.tp + k, fn: c.fn - k, fp: c.fp + m, tn: c.tn - m }, v = M.binaryMetrics(nc).recall;
      return { kind: 'num', stem: '原本模型的結果：' + cmText(c) + SIM + '。調低 Threshold 後，有 ' + k + ' 位原本漏判的高風險者被抓到（FN→TP），同時有 ' + m + ' 位低風險者變成誤報（TN→FP）。調整後的 Recall 是多少？', unit: 'percent', decimals: 1, answer: v * 100,
        explain: '調整後 TP = ' + nc.tp + '、FN = ' + nc.fn + '、FP = ' + nc.fp + '、TN = ' + nc.tn + '。Recall = ' + nc.tp + ' / (' + nc.tp + ' + ' + nc.fn + ') = ' + P(v) + '（原本 ' + P(M.binaryMetrics(c).recall) + '）。代價是誤報從 ' + c.fp + ' 增加到 ' + nc.fp + ' 人。', verify: { type: 'shift', cm: c, k: k, m: m } };
    } },
    { id: 'a-accwhy', area: 'binary', level: 'advanced', tag: '醫療篩檢情境題', gen: function () {
      return { kind: 'mcq', stem: '一個模型 Accuracy 高達 99%，但團隊仍不建議用於癌症篩檢。最可能的原因是？', choices: ['高風險者極少，模型可能幾乎全判「正常」，Recall 很低', 'Accuracy 一定是錯的', '99% 代表模型過度擬合', '因為 Precision 一定是 0'], answerIndex: 0,
        explain: '當高風險者只佔 1% 時，全部判「正常」就能得到 99% Accuracy。所以必須同時看 Recall、Precision 與混淆矩陣，了解模型錯在哪裡。' };
    } }
  ];

  /* ---------- 多類別：共用產生器 ---------- */
  var NAMESETS = [['Himmel', 'Mochi', 'Others'], ['類別 A', '類別 B', '類別 C'], ['良性', 'OPMD', '口腔癌']];
  var ORAL = ['正常', '良性', 'OPMD', '口腔癌'];
  function randMatrix(r, k, rowTotals, accs) {
    var m = [];
    for (var i = 0; i < k; i++) {
      var n = rowTotals ? rowTotals[i] : ri(r, 20, 60), acc = accs ? accs[i] : 0.6 + r() * 0.3, correct = Math.round(n * acc), row = new Array(k).fill(0);
      row[i] = correct;
      for (var e = 0; e < n - correct; e++) { var j; do { j = ri(r, 0, k - 1); } while (j === i); row[j]++; }
      m.push(row);
    }
    return m;
  }
  function mxMatrix(m, names) { return { rowLabels: names.map(function (n) { return '實際：' + n; }), colLabels: names.map(function (n) { return '預測：' + n; }), values: m }; }
  function mstem(t) { return t + SIM; }

  function multiMetricDef(id, level, tag, what, label, unit, fn, explainFn) {
    return { id: id, area: 'multi', level: level, tag: tag, gen: function (r) {
      var names = pick(r, NAMESETS), m = randMatrix(r, 3), cls = ri(r, 0, 2), s = Mu.summary(m), pc = s.perClass[cls], v = fn(s, cls);
      return { kind: 'num', stem: mstem('下表是三類分類模型的混淆矩陣（列＝實際、欄＝預測）。' + label.replace('{c}', names[cls])), matrix: mxMatrix(m, names), unit: unit, decimals: unit === 'count' ? 0 : 1,
        answer: unit === 'percent' ? v * 100 : v, explain: explainFn(s, cls, names, pc), verify: { type: 'multi', what: what, m: m, cls: cls } };
    } };
  }

  var MULTI = [
    /* ===== 初階 ===== */
    { id: 'm-acc', area: 'multi', level: 'basic', tag: '指標計算題', gen: function (r) {
      var names = pick(r, NAMESETS), m = randMatrix(r, 3), s = Mu.summary(m);
      return { kind: 'num', stem: mstem('下表是三類分類模型的混淆矩陣（列＝實際、欄＝預測）。請計算整體準確率 Overall Accuracy。'), matrix: mxMatrix(m, names), unit: 'percent', decimals: 1, answer: s.accuracy * 100,
        explain: 'Overall Accuracy = 對角線總和 ÷ 全部人數 = ' + s.correct + ' / ' + s.total + ' = ' + P(s.accuracy) + '。對角線就是「實際與預測相同」的人。', verify: { type: 'multi', what: 'accuracy', m: m } };
    } },
    multiMetricDef('m-tp', 'basic', '混淆矩陣判讀題', 'tp', '請問「{c}」這個類別的 TP（One-vs-Rest）是多少人？', 'count',
      function (s, c) { return s.perClass[c].tp; }, function (s, c, n) { return '類別「' + n[c] + '」的 TP 就是對角線上第 ' + (c + 1) + ' 格：實際是它、也被預測成它，共 ' + s.perClass[c].tp + ' 人。'; }),
    multiMetricDef('m-support', 'basic', '混淆矩陣判讀題', 'support', '請問實際屬於「{c}」的人（support）共有多少人？', 'count',
      function (s, c) { return s.perClass[c].support; }, function (s, c, n) { return '實際人數＝該類別那一整列的總和 = TP + FN = ' + s.perClass[c].tp + ' + ' + s.perClass[c].fn + ' = ' + s.perClass[c].support + ' 人。'; }),
    multiMetricDef('m-rec', 'basic', '指標計算題', 'recall', '請計算「{c}」的 Recall（One-vs-Rest，把它當陽性、其餘合併為陰性）。', 'percent',
      function (s, c) { return s.perClass[c].recall; }, function (s, c, n, p) { return 'Recall = TP / (TP + FN) = ' + p.tp + ' / ' + (p.tp + p.fn) + ' = ' + P(p.recall) + '（TP + FN 就是該類別整列的總和）。'; }),
    multiMetricDef('m-pre', 'basic', '指標計算題', 'precision', '請計算「{c}」的 Precision（One-vs-Rest）。', 'percent',
      function (s, c) { return s.perClass[c].precision; }, function (s, c, n, p) { return 'Precision = TP / (TP + FP) = ' + p.tp + ' / ' + (p.tp + p.fp) + ' = ' + P(p.precision) + '（TP + FP 就是被預測成該類別的整欄總和）。'; }),
    multiMetricDef('m-fp', 'basic', '混淆矩陣判讀題', 'fp', '請問「{c}」的 FP（One-vs-Rest）有多少人？', 'count',
      function (s, c) { return s.perClass[c].fp; }, function (s, c, n, p) { return 'FP＝被預測成該類別、但實際是別類的人＝該類別那一整欄，扣掉對角線 TP：' + (p.tp + p.fp) + ' − ' + p.tp + ' = ' + p.fp + ' 人。'; }),
    { id: 'm-diag', area: 'multi', level: 'basic', tag: '單選題', gen: function () {
      return { kind: 'mcq', stem: '多類別混淆矩陣中，「對角線」上的數字代表什麼？', choices: ['實際類別與預測類別相同（分類正確）的人數', '所有分類錯誤的人數', '各類別的 Precision', '各類別的實際人數'], answerIndex: 0,
        explain: '列＝實際、欄＝預測，對角線 (i, i) 就是「實際是 i、也預測成 i」。對角線總和除以全部人數，就是 Overall Accuracy。' };
    } },
    { id: 'm-macro', area: 'multi', level: 'basic', tag: '單選題', gen: function () {
      return { kind: 'mcq', stem: 'Macro Average（宏平均）是怎麼算的？', choices: ['先算每個類別自己的指標，再取算術平均，每個類別權重相同', '依各類別人數加權平均', '先把所有類別的 TP、FP 加總再算', '只取表現最好的類別'], answerIndex: 0,
        explain: 'Macro＝各類別平等看待（即使某類只有很少人）；依人數加權的是 Weighted；先加總再算的是 Micro。' };
    } },
    { id: 'm-oral', area: 'multi', level: 'basic', tag: '醫療篩檢情境題', gen: function () {
      return { kind: 'mcq', stem: '四類口腔病灶分類中，一位「口腔癌」患者被模型判成「OPMD」。從四類分類來看與從「高風險篩檢」來看，這個錯誤分別算什麼？', choices: ['四類分類算錯誤；高風險篩檢仍算正確（TP）', '兩者都算錯誤', '兩者都算正確', '四類分類算正確；高風險篩檢算錯誤'], answerIndex: 0,
        explain: 'OPMD 與口腔癌都屬於「高風險」群。四類分類中預測類別不符，算錯誤；但合併成「高風險／非高風險」後，這位患者仍被判為高風險，所以篩檢上是 TP。因此「四類分類錯誤」不一定等於「篩檢錯誤」。' };
    } },
    { id: 'm-lowrec', area: 'multi', level: 'basic', tag: '混淆矩陣判讀題', gen: function (r) {
      var names = pick(r, NAMESETS), m, pcs, mins, n = 0;
      do { m = randMatrix(r, 3); pcs = Mu.perClass(m).map(function (c) { return c.recall; }); var mn = Math.min.apply(null, pcs); mins = pcs.filter(function (x) { return Math.abs(x - mn) < 0.02; }).length; n++; } while (mins > 1 && n < 100);
      var low = pcs.indexOf(Math.min.apply(null, pcs));
      return { kind: 'mcq', fixedOrder: true, stem: mstem('依下表，哪一個類別的 Recall 最低？'), matrix: mxMatrix(m, names), choices: names, answerIndex: low,
        explain: '各類別 Recall：' + names.map(function (nm, i) { return nm + ' ' + P(pcs[i]); }).join('、') + '。最低的是「' + names[low] + '」。', verify: { type: 'argminRecall', m: m } };
    } },

    /* ===== 進階 ===== */
    multiAvg('m-macrorec', 'macro', 'recall', 'Macro Recall'),
    multiAvg('m-macropre', 'macro', 'precision', 'Macro Precision'),
    multiAvg('m-macrof1', 'macro', 'f1', 'Macro F1-score（各類別 F1 的算術平均，不是 Macro Precision 與 Macro Recall 的調和平均）'),
    multiAvg('m-wpre', 'weighted', 'precision', 'Weighted Precision（以各類別實際人數加權）'),
    { id: 'm-micro', area: 'multi', level: 'advanced', tag: '單選題', gen: function () {
      return { kind: 'mcq', stem: '在「每位受檢者只屬於一個類別」的多類別分類中，Micro F1 與 Overall Accuracy 的關係是？', choices: ['兩者相等', 'Micro F1 一定較高', 'Micro F1 一定較低', '沒有固定關係'], answerIndex: 0,
        explain: 'Micro 先把所有類別的 TP、FP、FN 加總：總 TP＝對角線總和，總 FP＝總 FN＝全部錯誤人數。因此 Micro Precision＝Micro Recall＝Micro F1＝TP總和／全部人數＝Accuracy。' };
    } },
    { id: 'm-merge', area: 'multi', level: 'advanced', tag: '醫療篩檢情境題', gen: function (r) {
      var m = randMatrix(r, 4), b = Mu.mergeToBinary(m, [2, 3]), v = M.binaryMetrics(b.cm).recall;
      return { kind: 'num', stem: mstem('下表是四類口腔病灶分類的混淆矩陣。若把「OPMD」與「口腔癌」合併為「高風險」，「正常」與「良性」合併為「非高風險」，高風險的 Recall 是多少？'), matrix: mxMatrix(m, ORAL), unit: 'percent', decimals: 1, answer: v * 100,
        explain: '合併後：TP = ' + b.cm.tp + '、FN = ' + b.cm.fn + '、FP = ' + b.cm.fp + '、TN = ' + b.cm.tn + '。高風險 Recall = ' + b.cm.tp + ' / (' + b.cm.tp + ' + ' + b.cm.fn + ') = ' + P(v) + '。注意：OPMD 與口腔癌互相判錯，在合併後仍算 TP。', verify: { type: 'multi', what: 'mergedRecall', m: m, positives: [2, 3] } };
    } },
    { id: 'm-hidden', area: 'multi', level: 'advanced', tag: '混淆矩陣判讀題', gen: function (r) {
      var m = randMatrix(r, 4), b = Mu.mergeToBinary(m, [2, 3]);
      return { kind: 'num', stem: mstem('同樣把四類矩陣合併為「高風險（OPMD、口腔癌）」與「非高風險（正常、良性）」。四類分類總共錯了 ' + b.multiErrors + ' 人，其中有多少人的錯誤在「高風險篩檢」中不算錯誤？'), matrix: mxMatrix(m, ORAL), unit: 'count', answer: b.hiddenErrors,
        explain: '「不算錯誤」＝錯在同一群內：高風險群內 OPMD↔口腔癌互判，或非高風險群內 正常↔良性互判。這些人的篩檢結果仍是對的，共 ' + b.hiddenErrors + ' 人。篩檢真正的錯誤是 FN + FP = ' + b.cm.fn + ' + ' + b.cm.fp + ' = ' + b.screeningErrors + ' 人（' + b.multiErrors + ' − ' + b.hiddenErrors + '）。', verify: { type: 'multi', what: 'hidden', m: m, positives: [2, 3] } };
    } },
    { id: 'm-imb', area: 'multi', level: 'advanced', tag: '醫療篩檢情境題', gen: function () {
      return { kind: 'mcq', stem: '資料中某些類別（例如口腔癌）人數很少。若團隊想知道「模型對每個類別是否都有照顧到」，哪個指標比整體 Accuracy 更適合？', choices: ['Macro Recall（每個類別等權重）', 'Overall Accuracy', 'Micro Precision', '總人數'], answerIndex: 0,
        explain: 'Overall Accuracy 被人數多的類別主導；少數類別即使幾乎全錯，Accuracy 也可能很高。Macro Recall 讓每個類別權重相同，少數類別表現差會直接拉低它。' };
    } },
    { id: 'm-undef', area: 'multi', level: 'advanced', tag: '單選題', gen: function () {
      return { kind: 'mcq', stem: '若某類別在資料中「實際人數為 0」，它的 Recall（TP ÷ (TP + FN)）應如何處理？（本網站的規則）', choices: ['顯示 N/A，且不納入 Macro 平均', '當成 0 納入 Macro 平均', '當成 100% 納入 Macro 平均', '直接報錯並停止計算'], answerIndex: 0,
        explain: '分母為 0 代表這個指標沒有定義，不能當成 0 或 100%。本網站的規則是：顯示 N/A，並且在 Macro／Weighted 平均中排除該類別（網站會標出被排除的類別）。不同軟體的預設規則可能不同，報告時要說明。' };
    } },
    { id: 'm-accvsmacro', area: 'multi', level: 'advanced', tag: '混淆矩陣判讀題', gen: function (r) {
      var names = pick(r, NAMESETS), m, s, d, n = 0;
      do { m = randMatrix(r, 3, [ri(r, 150, 250), ri(r, 15, 30), ri(r, 10, 20)], [0.9 + r() * 0.08, 0.35 + r() * 0.3, 0.3 + r() * 0.3]); s = Mu.summary(m); d = s.accuracy - s.averages.macro.recall.value; n++; } while (Math.abs(d) < 0.05 && n < 100);
      var acc = s.accuracy, mr = s.averages.macro.recall.value;
      return { kind: 'mcq', fixedOrder: true, stem: mstem('依下表，Overall Accuracy 與 Macro Recall 哪一個比較高？'), matrix: mxMatrix(m, names), choices: ['Overall Accuracy 較高', 'Macro Recall 較高', '兩者相等'], answerIndex: acc > mr ? 0 : 1,
        explain: 'Overall Accuracy = ' + P(acc) + '，Macro Recall = ' + P(mr) + '。人數多的類別表現好時會拉高 Accuracy；Macro Recall 平等看待每個類別，少數類別表現差就會被反映出來。', verify: { type: 'accVsMacro', m: m } };
    } }
  ];

  function multiAvg(id, kind, key, label) {
    return { id: id, area: 'multi', level: 'advanced', tag: '指標計算題', gen: function (r) {
      var names = pick(r, NAMESETS), m = randMatrix(r, 3), s = Mu.summary(m), pcs = s.perClass, avg = s.averages[kind][key].value, parts = pcs.map(function (c) { return c[key]; });
      var ex = kind === 'macro' ? label.split('（')[0] + ' = (' + parts.map(P).join(' + ') + ') / 3 = ' + P(avg) + '。'
        : '依實際人數加權：' + pcs.map(function (c) { return c.support + '×' + P(c[key]); }).join(' + ') + ' 再除以 ' + s.total + ' = ' + P(avg) + '。';
      if (key === 'f1') { var h = s.averages.harmonicOfMacro; ex += '（對照：Macro Precision 與 Macro Recall 的調和平均是 ' + P(h) + '，與 Macro F1 不同。）'; }
      return { kind: 'num', stem: mstem('下表是三類分類模型的混淆矩陣（列＝實際、欄＝預測）。請計算 ' + label + '。'), matrix: mxMatrix(m, names), unit: 'percent', decimals: 1, answer: avg * 100,
        explain: '先算各類別 ' + key + '（One-vs-Rest）：' + names.map(function (n, i) { return n + ' ' + P(parts[i]); }).join('、') + '。' + ex, verify: { type: 'multi', what: kind + '.' + key, m: m } };
    } };
  }

  var BANK = BINARY.concat(MULTI);
  return { BANK: BANK, BINARY: BINARY, MULTI: MULTI, LEVELS: { basic: '初階', advanced: '進階' } };
});
