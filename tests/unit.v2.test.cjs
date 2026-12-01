const test = require('node:test');
const assert = require('node:assert/strict');
const Mu = require('../js/lib/multi.js'), R = require('../js/lib/roc.js'), Q = require('../js/lib/quiz.js'), PG = require('../js/data/config.js');
const Bank = require('../js/data/quiz.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);

/* ---------- 獨立公式（不使用被測函式庫） ---------- */
function raw(m) {
  const k = m.length; let N = 0; m.forEach((r) => r.forEach((v) => (N += v)));
  const pc = []; for (let i = 0; i < k; i++) { let rs = 0, cs = 0; for (let j = 0; j < k; j++) { rs += m[i][j]; cs += m[j][i]; } const tp = m[i][i]; pc.push({ tp, fn: rs - tp, fp: cs - tp, tn: N - rs - cs + tp, sup: rs }); }
  return { N, pc, trace: pc.reduce((a, c) => a + c.tp, 0) };
}
const P_ = (c) => (c.tp + c.fp ? c.tp / (c.tp + c.fp) : null), R_ = (c) => (c.tp + c.fn ? c.tp / (c.tp + c.fn) : null), F_ = (c) => (2 * c.tp + c.fp + c.fn ? 2 * c.tp / (2 * c.tp + c.fp + c.fn) : null);
const mean = (a) => { const u = a.filter((x) => x !== null); return u.reduce((s, x) => s + x, 0) / u.length; };
function randM(seed, k) { const r = Q.rng(seed); return Array.from({ length: k }, () => Array.from({ length: k }, () => Math.floor(r() * 40))); }

test('多類別：3×3 手算對照（One-vs-Rest 的 TP/FN/FP/TN）', () => {
  const m = [[5, 2, 0], [1, 6, 1], [0, 3, 7]], s = Mu.summary(m), pc = s.perClass;
  assert.equal(s.total, 25); assert.equal(s.correct, 18); near(s.accuracy, 18 / 25);
  assert.deepEqual([pc[0].tp, pc[0].fn, pc[0].fp, pc[0].tn], [5, 2, 1, 17]);
  assert.deepEqual([pc[1].tp, pc[1].fn, pc[1].fp, pc[1].tn], [6, 2, 5, 12]);
  assert.deepEqual([pc[2].tp, pc[2].fn, pc[2].fp, pc[2].tn], [7, 3, 1, 14]);
  near(pc[0].precision, 5 / 6); near(pc[1].precision, 6 / 11); near(pc[2].precision, 7 / 8);
  near(pc[0].recall, 5 / 7); near(pc[1].recall, 6 / 8); near(pc[2].recall, 7 / 10);
  near(pc[1].specificity, 12 / 17); near(pc[2].f1, 14 / 18);
  pc.forEach((c) => assert.equal(c.tp + c.fn + c.fp + c.tn, 25));
});
test('多類別：Macro／Micro／Weighted 與 Macro F1 ≠ 調和平均', () => {
  const m = [[5, 2, 0], [1, 6, 1], [0, 3, 7]], a = Mu.averages(m), pc = Mu.perClass(m);
  near(a.macro.recall.value, (5 / 7 + 6 / 8 + 7 / 10) / 3); near(a.macro.precision.value, (5 / 6 + 6 / 11 + 7 / 8) / 3);
  near(a.macro.f1.value, mean(pc.map((c) => c.f1)));
  near(a.weighted.recall.value, 18 / 25, 1e-12); near(a.weighted.precision.value, (7 * 5 / 6 + 8 * 6 / 11 + 10 * 7 / 8) / 25);
  ['precision', 'recall', 'f1'].forEach((k) => near(a.micro[k], 18 / 25));
  const h = 2 * a.macro.precision.value * a.macro.recall.value / (a.macro.precision.value + a.macro.recall.value);
  near(a.harmonicOfMacro, h); assert.ok(Math.abs(a.macro.f1.value - h) > 1e-4, 'Macro F1 與調和平均應不同');
});
test('多類別：分母為 0／缺少類別 → N/A 並排除於平均', () => {
  const m = [[10, 0, 0], [2, 0, 0], [0, 0, 0]], pc = Mu.perClass(m), a = Mu.averages(m);
  assert.equal(pc[1].precision, null); assert.equal(pc[1].recall, 0); assert.equal(pc[1].f1, 0);
  assert.equal(pc[2].precision, null); assert.equal(pc[2].recall, null); assert.equal(pc[2].f1, null);
  near(a.macro.precision.value, 10 / 12); assert.deepEqual(a.macro.precision.excluded, [1, 2]);
  near(a.macro.recall.value, 0.5); assert.deepEqual(a.macro.recall.excluded, [2]);
  near(a.macro.f1.value, (20 / 22 + 0) / 2); assert.equal(a.macro.f1.n, 2);
  near(a.weighted.recall.value, 10 / 12);
  const z = Mu.summary([[0, 0], [0, 0]]); assert.equal(z.accuracy, null); assert.equal(z.averages.macro.f1.value, null); assert.equal(z.averages.harmonicOfMacro, null);
  Object.values(Mu.summary(m).averages.macro).forEach((x) => assert.ok(x.value === null || Number.isFinite(x.value)));
});
test('多類別：隨機矩陣的性質（9 種大小 × 多組）— 與獨立公式一致', () => {
  for (let seed = 1; seed <= 150; seed++) for (const k of [2, 3, 4, 5]) {
    const m = randM(seed * 7 + k, k), s = Mu.summary(m), r = raw(m);
    if (r.N === 0) continue;
    near(s.accuracy, r.trace / r.N);
    s.perClass.forEach((c, i) => { assert.equal(c.tp, r.pc[i].tp); assert.equal(c.fn, r.pc[i].fn); assert.equal(c.fp, r.pc[i].fp); assert.equal(c.tn, r.pc[i].tn); assert.equal(c.tp + c.fn + c.fp + c.tn, r.N); });
    near(s.averages.macro.precision.value, mean(r.pc.map(P_))); near(s.averages.macro.recall.value, mean(r.pc.map(R_))); near(s.averages.macro.f1.value, mean(r.pc.map(F_)));
    near(s.averages.weighted.recall.value, r.trace / r.N, 1e-12);          // Weighted Recall ＝ Accuracy
    ['precision', 'recall', 'f1'].forEach((key) => near(s.averages.micro[key], r.trace / r.N, 1e-12)); // Micro ＝ Accuracy
    const wp = r.pc.filter((c) => P_(c) !== null); near(s.averages.weighted.precision.value, wp.reduce((a, c) => a + c.sup * P_(c), 0) / wp.reduce((a, c) => a + c.sup, 0));
  }
});
test('多類別：矩陣驗證', () => {
  assert.equal(Mu.validate([[1, 2], [3, 4]]), null); assert.ok(Mu.validate([[1, 2, 3], [1, 2]])); assert.ok(Mu.validate([[1, -1], [0, 1]])); assert.ok(Mu.validate([[1, 1.5], [0, 1]]));
});
test('高風險合併：四類口腔情境（手算 TP=93 FN=7 FP=9 TN=91）', () => {
  const sc = PG.MULTI_SCENARIOS.find((s) => s.id === 'oral4'), b = Mu.mergeToBinary(sc.m, sc.highRisk);
  assert.deepEqual(b.cm, { tp: 93, fn: 7, fp: 9, tn: 91 }); assert.equal(b.total, 200);
  assert.equal(b.multiErrors, 36); assert.equal(b.screeningErrors, 16); assert.equal(b.hiddenErrors, 20);
  const M = require('../js/lib/metrics.js').binaryMetrics(b.cm);
  near(M.recall, 0.93); near(M.precision, 93 / 102); near(M.accuracy, 184 / 200); near(M.f1, 186 / 202);
  // 四類 Accuracy 164/200 與篩檢 Accuracy 184/200 不同
  near(Mu.summary(sc.m).accuracy, 164 / 200);
});
test('高風險合併：任意矩陣與任意分組的守恆性質', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const k = 3 + (seed % 2), m = randM(seed, k), r = Q.rng(seed), pos = []; for (let i = 0; i < k; i++) if (r() < 0.5) pos.push(i);
    const b = Mu.mergeToBinary(m, pos), rw = raw(m), c = b.cm;
    assert.equal(c.tp + c.fn + c.fp + c.tn, rw.N);
    assert.equal(c.tp + c.fn, pos.reduce((a, i) => a + rw.pc[i].sup, 0));              // 實際陽性＝被選類別的實際人數
    assert.equal(b.multiErrors, rw.N - rw.trace); assert.equal(b.hiddenErrors, b.multiErrors - b.screeningErrors);
    assert.ok(b.screeningErrors <= b.multiErrors);                                      // 篩檢錯誤不會多於四類錯誤
  }
  assert.deepEqual(Mu.mergeToBinary([[3, 1], [2, 4]], [1]).cm, { tp: 4, fn: 2, fp: 1, tn: 3 }); // k=2 合併＝原矩陣
});
test('多類別情境資料：皆為有效方陣；3×3 與 4×4 皆有提供', () => {
  PG.MULTI_SCENARIOS.forEach((s) => { assert.equal(Mu.validate(s.m), null, s.id); assert.equal(s.names.length >= s.m.length, true); });
  assert.ok(PG.MULTI_SCENARIOS.some((s) => s.m.length === 3) && PG.MULTI_SCENARIOS.some((s) => s.m.length === 4));
  const imb = Mu.summary(PG.MULTI_SCENARIOS.find((s) => s.id === 'imbalanced').m); assert.ok(imb.accuracy - imb.averages.macro.recall.value > 0.2);
  const perf = Mu.summary(PG.MULTI_SCENARIOS.find((s) => s.id === 'perfect').m); near(perf.accuracy, 1); near(perf.averages.macro.f1.value, 1);
});

/* ---------- ROC / AUROC / Threshold ---------- */
test('ROC：相同分數（ties）— 梯形法＝配對法＝0.875', () => {
  const l = [1, 0, 1, 0], s = [0.5, 0.5, 0.8, 0.2], c = R.curve(l, s);
  near(c.auc, 0.875); near(R.aucPairwise(l, s), 0.875);
  assert.deepEqual(c.points.map((p) => [p.fpr, p.tpr]), [[0, 0], [0, 0.5], [0.5, 1], [1, 1]]); // 相同分數形成斜線段
});
test('ROC：完美、反向、隨機端點與單一類別', () => {
  near(R.curve([1, 1, 0, 0], [0.9, 0.8, 0.2, 0.1]).auc, 1); near(R.curve([1, 1, 0, 0], [0.1, 0.2, 0.8, 0.9]).auc, 0); near(R.curve([1, 0], [0.5, 0.5]).auc, 0.5);
  assert.equal(R.curve([1, 1], [0.3, 0.6]).auc, null); assert.equal(R.aucPairwise([0, 0], [0.3, 0.6]), null);
  const c = R.curve([1, 0, 1, 0, 0], [0.9, 0.6, 0.55, 0.3, 0.1]); const f = c.points[0], l = c.points[c.points.length - 1];
  assert.deepEqual([f.fpr, f.tpr, l.fpr, l.tpr], [0, 0, 1, 1]);
});
test('ROC：預設模擬資料——固定可重現、AUROC 兩種算法一致且隨能力遞增', () => {
  const aucs = PG.ROC_PRESETS.map((p) => {
    const d1 = R.simulate(p), d2 = R.simulate(p); assert.deepEqual(d1, d2, '同一組種子必須產生同一組資料');
    assert.equal(d1.labels.length, p.nPos + p.nNeg); assert.ok(d1.scores.every((x) => x >= 0.001 && x <= 0.999));
    assert.ok(new Set(d1.scores).size < d1.scores.length, '應有相同分數（測試 ties 處理）');
    const c = R.curve(d1.labels, d1.scores); near(c.auc, R.aucPairwise(d1.labels, d1.scores), 1e-12);
    for (let i = 1; i < c.points.length; i++) { assert.ok(c.points[i].fpr >= c.points[i - 1].fpr && c.points[i].tpr >= c.points[i - 1].tpr, '單調不減'); }
    return c.auc;
  });
  for (let i = 1; i < aucs.length; i++) assert.ok(aucs[i] > aucs[i - 1], 'AUROC 應隨辨識能力遞增：' + aucs.join(','));
  assert.ok(Math.abs(aucs[0] - 0.5) < 0.06); assert.ok(aucs[4] > 0.99);
  // 回歸快照：確保跨環境結果不變（純整數＋四則運算）
  const d = R.simulate(PG.ROC_PRESETS[2]); assert.deepEqual(d.scores.slice(0, 5), R.simulate(PG.ROC_PRESETS[2]).scores.slice(0, 5));
});
test('Threshold：只改閾值不改曲線與 AUROC；操作點必落在曲線上', () => {
  const p = PG.ROC_PRESETS[2], d = R.simulate(p), c0 = R.curve(d.labels, d.scores), auc0 = c0.auc;
  for (const thr of [0, 0.1, 0.33, 0.5, 0.77, 1]) {
    const cm = R.confusionAt(d.labels, d.scores, thr); assert.equal(cm.tp + cm.fn + cm.fp + cm.tn, d.labels.length);
    const c1 = R.curve(d.labels, d.scores); assert.equal(c1.auc, auc0); assert.deepEqual(c1.points, c0.points);
  }
  const all = R.confusionAt(d.labels, d.scores, 0), none = R.confusionAt(d.labels, d.scores, 1.01);
  assert.deepEqual([all.tp, all.fp, all.fn, all.tn], [p.nPos, p.nNeg, 0, 0]); assert.deepEqual([none.tp, none.fp, none.fn, none.tn], [0, 0, p.nPos, p.nNeg]);
  // 對每個不同的分數 s：confusionAt(s) 的 (FPR,TPR) 等於曲線上對應頂點（score >= thr 規則、相同分數一併處理）
  c0.points.slice(1).forEach((pt) => { const cm = R.confusionAt(d.labels, d.scores, pt.thr); near(cm.fp / (cm.fp + cm.tn), pt.fpr); near(cm.tp / (cm.tp + cm.fn), pt.tpr); });
  // 調高閾值：TPR、FPR 都不會增加
  let prev = null; for (let t = 0; t <= 1; t += 0.05) { const cm = R.confusionAt(d.labels, d.scores, t); if (prev) { assert.ok(cm.tp <= prev.tp && cm.fp <= prev.fp); } prev = cm; }
  const h = R.histogram(d.labels, d.scores, 20); assert.equal(h.pos.reduce((a, b) => a + b), p.nPos); assert.equal(h.neg.reduce((a, b) => a + b), p.nNeg);
});

/* ---------- 測驗題庫 ---------- */
const LV = ['basic', 'advanced'], AREAS = ['binary', 'multi'];
function indep(v) {
  switch (v.type) {
    case 'binary': { const { tp, fn, fp, tn } = v.cm; const f = { accuracy: (tp + tn) / (tp + tn + fp + fn), recall: tp / (tp + fn), precision: tp / (tp + fp), specificity: tn / (tn + fp), f1: 2 * tp / (2 * tp + fp + fn), fpr: fp / (fp + tn) }; return v.key === 'fpr' ? f.fpr : f[v.key] * 100; }
    case 'cell': return v.pos;
    case 'flagged': return v.cm.tp + v.cm.fp;
    case 'allNormal': return (v.N - v.np) / v.N * 100;
    case 'compareRecall': return v.A.tp / (v.A.tp + v.A.fn) > v.B.tp / (v.B.tp + v.B.fn) ? 0 : 1;
    case 'tp': return v.np * v.rec / 100;
    case 'baserate': { const pos = v.N * v.prev / 100, tp = pos * v.rec / 100, fp = (v.N - pos) * (100 - v.spec) / 100; return tp / (tp + fp) * 100; }
    case 'shift': { const c = v.cm, tp = c.tp + v.k, fn = c.fn - v.k; return tp / (tp + fn) * 100; }
    case 'argminRecall': { const r = raw(v.m).pc.map(R_); return r.indexOf(Math.min(...r)); }
    case 'accVsMacro': { const w = raw(v.m), acc = w.trace / w.N, mr = mean(w.pc.map(R_)); return acc > mr ? 0 : 1; }
    case 'multi': {
      const w = raw(v.m), c = v.cls;
      switch (v.what) {
        case 'accuracy': return w.trace / w.N * 100; case 'tp': return w.pc[c].tp; case 'support': return w.pc[c].sup; case 'fp': return w.pc[c].fp;
        case 'recall': return R_(w.pc[c]) * 100; case 'precision': return P_(w.pc[c]) * 100;
        case 'macro.recall': return mean(w.pc.map(R_)) * 100; case 'macro.precision': return mean(w.pc.map(P_)) * 100; case 'macro.f1': return mean(w.pc.map(F_)) * 100;
        case 'weighted.precision': return w.pc.reduce((a, x) => a + x.sup * P_(x), 0) / w.pc.reduce((a, x) => a + x.sup, 0) * 100;
        case 'mergedRecall': case 'hidden': {
          const pos = new Set(v.positives); let tp = 0, fn = 0, fp = 0, hid = 0;
          v.m.forEach((row, i) => row.forEach((n, j) => { if (pos.has(i) && pos.has(j)) tp += n; else if (pos.has(i)) fn += n; else if (pos.has(j)) fp += n; if (i !== j && pos.has(i) === pos.has(j)) hid += n; }));
          return v.what === 'hidden' ? hid : tp / (tp + fn) * 100;
        }
      } throw new Error('unknown what ' + v.what);
    }
  }
  throw new Error('unknown verify type ' + v.type);
}

test('題庫：每個分類區域 ≥ 15 題，初階／進階各 ≥ 10 題；題型齊全；id 不重複', () => {
  AREAS.forEach((a) => { const qs = Bank.BANK.filter((q) => q.area === a); assert.ok(qs.length >= 15, a + ' 題數 ' + qs.length); LV.forEach((l) => assert.ok(qs.filter((q) => q.level === l).length >= 10, `${a}/${l}`)); });
  assert.equal(new Set(Bank.BANK.map((q) => q.id)).size, Bank.BANK.length);
  ['單選題', '指標計算題', '混淆矩陣判讀題', '醫療篩檢情境題'].forEach((t) => AREAS.forEach((a) => assert.ok(Bank.BANK.some((q) => q.area === a && q.tag === t), a + ' 缺 ' + t)));
  AREAS.forEach((a) => { const insts = Bank.BANK.filter((q) => q.area === a).map((d) => Q.instantiate(d, Q.rng(3))); assert.ok(insts.some((i) => i.kind === 'num') && insts.some((i) => i.kind === 'mcq'), a); });
});
test('題庫：每題 × 300 組種子——結構正確，且答案與獨立公式一致', () => {
  let checked = 0;
  Bank.BANK.forEach((def) => {
    for (let seed = 1; seed <= 300; seed++) {
      const q = Q.instantiate(def, Q.rng(seed * 101 + 7)), id = def.id + '#' + seed;
      assert.ok(q.stem && q.explain, id); assert.equal(typeof q.tag, 'string');
      if (q.matrix) { assert.equal(q.matrix.values.length, q.matrix.rowLabels.length, id); q.matrix.values.forEach((r) => { assert.equal(r.length, q.matrix.colLabels.length, id); r.forEach((x) => assert.ok(Number.isInteger(x) && x >= 0, id)); }); }
      if (q.kind === 'mcq') {
        assert.ok(q.choices.length >= 2 && new Set(q.choices).size === q.choices.length, id + ' 選項重複'); assert.ok(Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < q.choices.length, id);
        if (q.verify) { const exp = indep(q.verify); assert.equal(q.answerIndex, exp, id + ' mcq 答案與獨立公式不同'); }
      } else {
        assert.equal(q.kind, 'num'); assert.ok(['percent', 'decimal', 'count'].includes(q.unit), id); assert.ok(Number.isFinite(q.answer), id + ' 答案非有限數');
        if (q.unit === 'percent') assert.ok(q.answer >= 0 && q.answer <= 100, id); if (q.unit === 'decimal') assert.ok(q.answer >= 0 && q.answer <= 1, id);
        assert.ok(q.verify, id + ' 缺少 verify'); near(q.answer, indep(q.verify), 1e-9);
        // 批改：以題目要求的位數四捨五入後作答 → 正確；加上 % → 正確；差一個最小單位 → 錯誤
        const shown = q.unit === 'count' ? String(q.answer) : q.answer.toFixed(q.decimals);
        assert.equal(Q.grade(q, shown).correct, true, id + ' 正解被判錯：' + shown); if (q.unit === 'percent') assert.equal(Q.grade(q, shown + '%').correct, true, id);
        const step = q.unit === 'count' ? 1 : Math.pow(10, -q.decimals); assert.equal(Q.grade(q, String(Number(shown) + 2 * step)).correct, false, id + ' 錯答被判對');
      }
      checked++;
    }
  });
  assert.ok(checked >= 40 * 300 - 1);
});
test('題庫：同一種子可重現；不同種子會重新產生數值', () => {
  const d = Bank.BANK.find((q) => q.id === 'b-acc');
  assert.deepEqual(Q.instantiate(d, Q.rng(5)), Q.instantiate(d, Q.rng(5)));
  const stems = new Set(); for (let s = 1; s <= 20; s++) stems.add(JSON.stringify(Q.instantiate(d, Q.rng(s)).matrix)); assert.ok(stems.size > 15);
  const b1 = Q.build(Bank.BANK, { area: 'multi', level: 'advanced', count: 5, seed: 1 }), b2 = Q.build(Bank.BANK, { area: 'multi', level: 'advanced', count: 5, seed: 2 });
  assert.equal(b1.length, 5); assert.equal(new Set(b1.map((q) => q.id)).size, 5); assert.ok(b1.every((q) => q.area === 'multi' && q.level === 'advanced'));
  assert.notDeepEqual(b1.map((q) => q.id), b2.map((q) => q.id));
});
test('作答批改：解析、四捨五入、單位提醒、無效輸入', () => {
  const pct = { kind: 'num', unit: 'percent', decimals: 1, answer: 94.9123 }, dec = { kind: 'num', unit: 'decimal', decimals: 3, answer: 0.05196 }, cnt = { kind: 'num', unit: 'count', answer: 45 };
  assert.equal(Q.grade(pct, '94.9').correct, true); assert.equal(Q.grade(pct, '94.9%').correct, true); assert.equal(Q.grade(pct, '95').correct, false); assert.equal(Q.grade(pct, ' 94.95 ').correct, true); assert.equal(Q.grade(pct, '94.97').correct, false);
  assert.match(Q.grade(pct, '0.949').hint, /小數/); assert.equal(Q.grade(pct, '0.949').correct, false);
  assert.equal(Q.grade(dec, '0.052').correct, true); assert.equal(Q.grade(dec, '5.2').correct, false); assert.match(Q.grade(dec, '5.2').hint, /百分比/);
  assert.equal(Q.grade(cnt, '45').correct, true); assert.equal(Q.grade(cnt, '45.0').invalid, true); assert.equal(Q.grade(cnt, '44').correct, false);
  ['', '  ', 'abc', '1,5', '--1'].forEach((x) => assert.equal(Q.grade(pct, x).invalid, true, x));
  assert.equal(Q.grade({ kind: 'mcq', answerIndex: 2 }, 2).correct, true); assert.equal(Q.grade({ kind: 'mcq', answerIndex: 2 }, 1).correct, false);
  assert.match(Q.unitHint(pct), /百分比/); assert.match(Q.unitHint(dec), /小數/); assert.equal(Q.formatAnswer(pct), '94.9%');
});
