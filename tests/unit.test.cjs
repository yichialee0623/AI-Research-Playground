const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/lib/metrics.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);

test('模型 A（經典陷阱）：Accuracy 99%、Recall 0%', () => {
  const m = M.binaryMetrics({ tp: 0, fn: 10, fp: 0, tn: 990 });
  near(m.accuracy, 0.99); near(m.recall, 0); assert.equal(m.precision, null); near(m.specificity, 1); assert.equal(m.f1, 0);
});
test('模型 B：Accuracy 94.9%、Recall 90%', () => {
  const m = M.binaryMetrics({ tp: 9, fn: 1, fp: 50, tn: 940 });
  near(m.accuracy, 0.949); near(m.recall, 0.9); near(m.precision, 9 / 59); near(m.specificity, 940 / 990);
  near(m.f1, 18 / 69); near(m.fpr, 50 / 990); near(m.fnr, 0.1); near(m.fpr + m.specificity, 1); near(m.fnr + m.recall, 1);
});
test('七個公式（隨機數值與手算對照）', () => {
  const c = { tp: 37, fn: 13, fp: 21, tn: 129 }, m = M.binaryMetrics(c);
  near(m.accuracy, 166 / 200); near(m.recall, 37 / 50); near(m.precision, 37 / 58); near(m.specificity, 129 / 150);
  near(m.f1, 74 / 108); near(m.fpr, 21 / 150); near(m.fnr, 13 / 50);
});
test('分母為 0 一律回傳 null（顯示 N/A），不得為 NaN／Infinity', () => {
  const all0 = M.binaryMetrics({ tp: 0, fn: 0, fp: 0, tn: 0 });
  Object.entries(all0).filter(([k]) => k !== 'total').forEach(([, v]) => assert.equal(v, null));
  const noPos = M.binaryMetrics({ tp: 0, fn: 0, fp: 5, tn: 95 });
  assert.equal(noPos.recall, null); assert.equal(noPos.fnr, null); near(noPos.accuracy, 0.95);
  const noNeg = M.binaryMetrics({ tp: 5, fn: 5, fp: 0, tn: 0 });
  assert.equal(noNeg.specificity, null); assert.equal(noNeg.fpr, null);
  [all0, noPos, noNeg].forEach((m) => Object.values(m).forEach((v) => assert.ok(v === null || Number.isFinite(v))));
  assert.equal(M.fmtPct(null), 'N/A'); assert.equal(M.fmtPct(undefined), 'N/A'); assert.equal(M.fmtPct(NaN), 'N/A');
});
test('指標說明卡：代入過程與 N/A 說明', () => {
  const cards = M.metricCards({ tp: 9, fn: 1, fp: 50, tn: 940 });
  assert.equal(cards.length, 7);
  const acc = cards.find((c) => c.key === 'accuracy');
  assert.match(acc.substitution, /\(9 \+ 940\) \/ \(9 \+ 940 \+ 50 \+ 1\) = 949 \/ 1000 = 94\.90%/); assert.equal(acc.display, '94.9%');
  cards.forEach((c) => { assert.ok(c.zh && c.en && c.formula && c.explain); });
  const na = M.metricCards({ tp: 0, fn: 0, fp: 0, tn: 0 });
  na.forEach((c) => { assert.equal(c.display, 'N/A'); assert.match(c.substitution, /N\/A/); });
});
test('輸入驗證：只接受非負整數', () => {
  assert.deepEqual(M.parseCount('12'), { ok: true, value: 12 }); assert.equal(M.parseCount(' 0 ').value, 0); assert.equal(M.parseCount('007').value, 7);
  ['', '  ', '-1', '1.5', '1e3', 'abc', '١٢', '12abc', '+5', '1,000', null, undefined, '9999999999'].forEach((bad) => {
    const r = M.parseCount(bad); assert.equal(r.ok, false, JSON.stringify(bad)); assert.ok(r.error);
  });
  assert.equal(M.parseCount('1000000').ok, true); assert.equal(M.parseCount('1000001').ok, false);
});
test('人群方格比例化：總格數受限、少數類別不消失', () => {
  const a = M.allocateCells([0, 10, 0, 990], 400);
  assert.equal(a.perCell, 3); assert.ok(a.scaled); assert.ok(a.cells[1] >= 1); assert.equal(a.cells[0], 0);
  assert.ok(a.cells.reduce((x, y) => x + y) <= 400 + 4);
  const b = M.allocateCells([9, 1, 50, 940], 1000); assert.equal(b.perCell, 1); assert.deepEqual(b.cells, [9, 1, 50, 940]); assert.equal(b.scaled, false);
  assert.deepEqual(M.allocateCells([0, 0, 0, 0], 400).cells, [0, 0, 0, 0]);
});
test('階層式路徑機率：預設值與總和', () => {
  const p = M.pathProbs(0.95, 0.9, 0.2);
  near(p.nonBird, 0.05); near(p.otherBird, 0.095); near(p.himmel, 0.684); near(p.mochi, 0.171);
  assert.equal(M.topClass(p), 'himmel');
  assert.deepEqual(['nonBird', 'otherBird', 'himmel', 'mochi'].map((k) => (p[k] * 100).toFixed(1)), ['5.0', '9.5', '68.4', '17.1']);
});
test('階層式路徑機率：任意 p1,p2,p3（含邊界）總和恆為 1', () => {
  for (let a = 0; a <= 100; a += 5) for (let b = 0; b <= 100; b += 5) for (let c = 0; c <= 100; c += 5) {
    const p = M.pathProbs(a / 100, b / 100, c / 100), s = p.nonBird + p.otherBird + p.himmel + p.mochi;
    near(s, 1, 1e-12); Object.values(p).forEach((v) => assert.ok(v >= -1e-12 && v <= 1 + 1e-12));
  }
});
