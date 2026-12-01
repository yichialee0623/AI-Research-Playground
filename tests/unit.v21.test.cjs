const test = require('node:test');
const assert = require('node:assert/strict');
const PG = require('../js/data/config.js'), M = require('../js/lib/metrics.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);

test('研究成果：已確認、來源說明、四項正式數據與補充事實', () => {
  const R = PG.RESEARCH;
  assert.equal(R.confirmed, true);
  assert.equal(R.source, '資料來源：115 年 11 月 22 日領航專題成果報告書，獨立測試集正式評估結果。');
  assert.deepEqual(R.items.map((i) => [i.value, i.unit]), [['168', '張影像'], ['82.7', '%'], ['0.948', ''], ['91.6', '%']]);
  assert.equal(R.highlight, '在 168 張獨立測試影像中，125 張異常影像皆未被模型判定為正常（0/125）。');
  assert.equal(R.cv.value, '0.943 ± 0.018'); assert.match(R.cv.note, /不同的實驗/); assert.match(R.cv.title, /不同的實驗/);
});
test('設定檔不得再含「待確認／暫定／尚未訓練」等字樣', () => {
  const txt = JSON.stringify(PG);
  ['待確認', '暫定', '待研究者', '尚未訓練', '並非已訓練', '未完成訓練', '公開前仍須'].forEach((w) => assert.ok(!txt.includes(w), '仍含「' + w + '」'));
});
test('正式架構：Backbone、三個 Head 的任務／輸出／訓練資料與四類風險層級', () => {
  const o = PG.HIERARCHY.oral;
  assert.equal(o.formal, true); assert.equal(o.title, '本研究正式模型：階層式 ConvNeXt-Tiny'); assert.equal(o.en, 'Our Approach — Hierarchical ConvNeXt-Tiny');
  assert.match(o.backbone.name, /ConvNeXt-Tiny/); assert.match(o.backbone.name, /ImageNet/); assert.match(o.backbone.sub, /768/);
  assert.deepEqual(o.heads.map((h) => [h.code, h.task, h.output, h.train]), [
    ['S1', '正常 vs 異常', 'p1 = 異常機率', '全部影像'],
    ['S2', '良性 vs 高風險', 'p2 = 高風險機率（條件：異常）', '僅異常影像'],
    ['S3', 'OPMD vs 口腔癌', 'p3 = 口腔癌機率（條件：高風險）', '僅高風險影像']]);
  assert.deepEqual(o.classes.map((c) => [c.en, c.risk, c.formula]), [
    ['Normal', '低風險', '1 − p1'], ['Benign', '中低風險', 'p1 × (1 − p2)'], ['OPMD', '中高風險', 'p1 × p2 × (1 − p3)'], ['Oral Cancer', '高風險', 'p1 × p2 × p3']]);
  assert.deepEqual(o.heads.map((h) => h.sliderLabel), ['p1：影像為異常的示範機率', 'p2：在異常條件下，為高風險的示範機率', 'p3：在高風險條件下，為口腔癌的示範機率']);
  assert.equal(PG.HIERARCHY.parrot.formal, false);
});
test('路徑機率：預設 95／90／20 → 5.0／9.5／68.4／17.1，最高為 OPMD；任意輸入總和 100%', () => {
  const o = PG.HIERARCHY.oral, p = M.pathProbs(0.95, 0.9, 0.2);
  assert.deepEqual(M.PATH_KEYS.map((k) => (p[k] * 100).toFixed(1)), ['5.0', '9.5', '68.4', '17.1']);
  assert.equal(o.classes[M.PATH_KEYS.indexOf(M.topClass(p))].name, 'OPMD');
  for (let a = 0; a <= 100; a += 10) for (let b = 0; b <= 100; b += 10) for (let c = 0; c <= 100; c += 10) { const q = M.pathProbs(a / 100, b / 100, c / 100); near(M.PATH_KEYS.reduce((s, k) => s + q[k], 0), 1, 1e-12); }
});
test('研究動機：五點、不得宣稱一定較準確', () => {
  const m = PG.HIER_MOTIVATION; assert.equal(m.items.length, 5);
  assert.deepEqual(m.items.map((i) => i[0]), ['符合病灶風險層級', '共享特徵擷取主幹', '保留階段機率', '同時提供分類與風險資訊', '已完成實際研究驗證']);
  assert.ok(!/一定比|一定優於|全面優於/.test(JSON.stringify(m)));
});
test('正式模型比較：數據與成果報告表格一致；不得過度宣稱；不含 YOLO', () => {
  const C = PG.RESEARCH_COMPARE, spec = [
    ['Hierarchical ConvNeXt-Tiny (Optuna)', 82.7, 79.4, 0.948, '—'], ['Flat ConvNeXt-Tiny (Default)', 78.0, 58.8, 0.929, '0.185'], ['ResNet18', 69.6, 70.6, 0.916, '<0.001'],
    ['MobileNetV3-Large', 76.8, 50.0, 0.932, '0.110'], ['EfficientNet-B3', 75.0, 76.5, 0.896, '0.053'], ['DenseNet121', 78.6, 73.5, 0.931, '0.265'], ['DenseNet161', 82.1, 76.5, 0.950, '1.000']];
  assert.deepEqual(C.models.map((m) => [m.name, m.acc, m.recall, m.auc, m.p]), spec);
  const ours = C.models.find((m) => m.ours); assert.equal(ours.name, spec[0][0]); assert.equal(C.models.filter((m) => m.ours).length, 1);
  assert.equal(C.models.reduce((b, m) => (m.acc > b.acc ? m : b)).name, ours.name, 'Accuracy 最高者為本研究模型');
  const bestAuc = C.models.reduce((b, m) => (m.auc > b.auc ? m : b)); assert.equal(bestAuc.name, 'DenseNet161'); assert.ok(bestAuc.auc > ours.auc, 'DenseNet161 的 AUROC 略高於本研究模型');
  assert.equal(C.models.find((m) => m.name === 'DenseNet161').p, '1.000');
  const sig = C.models.filter((m) => m.p !== '—' && parseFloat(m.p.replace('<', '')) < 0.05).map((m) => m.name); assert.deepEqual(sig, ['ResNet18']); assert.deepEqual(C.models.filter((m) => m.sig).map((m) => m.name), sig);
  assert.match(C.pNote, /雙尾 McNemar/); assert.ok(C.points.some((t) => /不能宣稱.*所有指標都勝過/.test(t)));
  assert.ok(!C.models.some((m) => /yolo/i.test(m.name)), '不得有 YOLO 數據'); assert.ok(C.points.some((t) => /YOLO：物件偵測教學示範/.test(t)));
  assert.ok(!/前期探索|曾經訓練|曾訓練|從未訓練|未曾訓練|尚未訓練/.test(JSON.stringify(PG)), 'YOLO 不得宣稱訓練與否');
});
