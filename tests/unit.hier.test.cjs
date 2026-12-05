// 模型④（階層式分類）純函式與分片規格測試：node --test tests/unit.hier.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const H = require('../js/lib/hier.js'), ROOT = path.join(__dirname, '..');
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/parrot_hier_spec.json'), 'utf8')), ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/hier_ref.json'), 'utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), close = (a, b, e = 1e-12) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), sum = (v) => v.reduce((a, b) => a + b, 0);

test('五個 Sigmoid：數值穩定、範圍 0–1、對稱', () => {
  const p = H.sigmoids([0, 2, -2, 800, -800]); close(p[0], 0.5); close(p[1] + p[2], 1); assert.equal(p[3], 1); assert.equal(p[4], 0); assert.ok(p.every((x) => Number.isFinite(x)));
  assert.throws(() => H.sigmoids([0, 0, 0, 0]), /5 個/); assert.throws(() => H.sigmoids([0, 0, 0, 0, NaN]), /有效數字/);
});
test('六類公式（逐項與規格一致）與順序', () => {
  const p = [0.9, 0.8, 0.7, 0.6, 0.3], [a, b, c, d, e] = p, L = H.leafProbs(p);
  assert.deepEqual(H.LEAVES, ['Himmel', 'Mochi', 'Other_Budgerigar', 'Other_Parrot', 'Other_Bird', 'Non_Bird']);
  assert.deepEqual(H.STAGES, ['S1_Bird', 'S2_Parrot', 'S3_Budgerigar', 'S4_Own_Budgerigar', 'S5_Himmel']);
  [a * b * c * d * e, a * b * c * d * (1 - e), a * b * c * (1 - d), a * b * (1 - c), a * (1 - b), 1 - a].forEach((v, i) => close(L[i], v));
});
test('六類分數總和恆為 1（隨機 2000 組＋邊界）', () => {
  let s = 12345; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 2000; i++) { const p = [rnd(), rnd(), rnd(), rnd(), rnd()]; close(sum(H.leafProbs(p)), 1, 1e-12); }
  for (const p of [[0, 0, 0, 0, 0], [1, 1, 1, 1, 1], [0.5, 0.5, 0.5, 0.5, 0.5], [1, 0, 1, 0, 1], [0, 1, 0, 1, 0]]) close(sum(H.leafProbs(p)), 1);
});
test('全 0、全 1、全 0.5 的邊界案例', () => {
  assert.deepEqual(H.leafProbs([0, 0, 0, 0, 0]), [0, 0, 0, 0, 0, 1]); assert.equal(H.soft([0, 0, 0, 0, 0]).leaf, 'Non_Bird'); assert.equal(H.soft([0, 0, 0, 0, 0]).three, 'Others');
  assert.deepEqual(H.leafProbs([1, 1, 1, 1, 1]), [1, 0, 0, 0, 0, 0]); assert.equal(H.soft([1, 1, 1, 1, 1]).three, 'Himmel');
  const h = H.leafProbs([0.5, 0.5, 0.5, 0.5, 0.5]); [1 / 32, 1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2].forEach((v, i) => close(h[i], v));
  assert.equal(H.soft([0.5, 0.5, 0.5, 0.5, 0.5]).leaf, 'Non_Bird');   // Soft：Non_Bird = 0.5 最大
  assert.equal(H.hard([0.5, 0.5, 0.5, 0.5, 0.5]).leaf, 'Himmel');     // Hard：p ≥ 0.5 視為通過 → 與 Soft 不同
  assert.equal(H.hard([0.4999, 1, 1, 1, 1]).leaf, 'Non_Bird'); assert.equal(H.hard([1, 1, 1, 1, 0.4999]).leaf, 'Mochi');
});
test('Argmax 同分取前面的類別；三類映射（後四類皆為 Others）', () => {
  assert.equal(H.argmax([0.2, 0.4, 0.4]), 1); assert.equal(H.argmax([5]), 0);
  assert.deepEqual(H.THREE_MAP, [0, 1, 2, 2, 2, 2]);
  const pick = (leaf) => { const p = [[1, 1, 1, 1, 1], [1, 1, 1, 1, 0], [1, 1, 1, 0, 1], [1, 1, 0, 1, 1], [1, 0, 1, 1, 1], [0, 1, 1, 1, 1]][H.LEAVES.indexOf(leaf)]; return H.soft(p); };
  H.LEAVES.forEach((n, i) => { const s = pick(n); assert.equal(s.leaf, n); assert.equal(s.three, ['Himmel', 'Mochi', 'Others', 'Others', 'Others', 'Others'][i]); });
});
test('三類合併分布總和為 1；正式分類不是「合併後 Argmax」（已知會不同的例子）', () => {
  // Himmel 0.3、Mochi 0.2、其餘四類各約 0.125：六類 Argmax＝Himmel；合併後 Others＝0.5 最大
  const L = [0.3, 0.2, 0.125, 0.125, 0.125, 0.125]; close(sum(H.threeDist(L)), 1); assert.equal(H.argmax(H.threeDist(L)), 2); assert.equal(H.argmax(L), 0);
  // 用 logits 反推一組 p 使六類落在這種情況：p1=1, p2=1, p3 與 p4 讓 Himmel 領先但 Others 合計較大
  const r = H.analyze([20, 20, 0.5, 0.5, 0]); // p3≈0.62,p4≈0.62,p5=0.5 → Himmel≈0.19,Mochi≈0.19,OB≈0.23 …
  assert.equal(r.final.three, H.THREE[H.THREE_MAP[r.final.leafIndex]]); assert.equal(typeof r.aggregatedDiffers, 'boolean');
  const d = H.analyze([20, 20, 0.2, 0.5, 0.3]); assert.equal(d.final.leafIndex, H.argmax(d.leafProbs)); // 正式決策永遠是六類 Argmax
});
test('Hard 與 Soft 共用同一份五維輸出；Hard 只看 5 個分數、不需要重算 CNN', () => {
  const r = H.analyze([3, 2, 1, 0.5, -1]); assert.equal(r.p.length, 5); assert.equal(r.hard.leafIndex, H.hard(r.p).leafIndex); assert.equal(typeof r.hardAgreesWithSoft, 'boolean');
  // 一致性：Hard 通過所有階段時（全部 ≥0.5）與 Soft 在多數情況相同；不同時 hardAgreesWithSoft=false
  let diff = 0; for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) { const p = [a / 10, b / 10, 0.9, 0.8, 0.7]; if (H.hard(p).leafIndex !== H.soft(p).leafIndex) diff++; } assert.ok(diff > 0, '應存在 Hard 與 Soft 不同的情況');
});
test('各階段條件式分數與累積分數', () => {
  const s = H.stageScores([0.9, 0.8, 0.5, 0.5, 0.25]); assert.equal(s.length, 5); assert.equal(s[0].stage, 'S1_Bird'); close(s[1].conditional, 0.8); close(s[1].reach, 0.72); close(s[4].reach, 0.9 * 0.8 * 0.5 * 0.5 * 0.25);
  const L = H.leafProbs([0.9, 0.8, 0.5, 0.5, 0.25]); close(s[4].reach, L[0]);   // 累積到 S5 ＝ Himmel 的路徑機率
});
test('不合法輸入一律丟錯，不回傳假結果', () => {
  assert.throws(() => H.leafProbs([0, 0, 0, 0])); assert.throws(() => H.leafProbs([0, 0, 0, 0, 1.2])); assert.throws(() => H.leafProbs([0, 0, 0, 0, -0.1])); assert.throws(() => H.leafProbs([0, 0, 0, 0, NaN])); assert.throws(() => H.hard(null));
});
test('與 PyTorch 一致：用 45 張影像、兩個模型的 logits 重算，六類路徑機率與最終預測完全相同', () => {
  for (const name of ['convnext_tiny', 'resnet18']) ref.models[name].rows.forEach((r, i) => {
    const a = H.analyze(r.logits); r.leafProbs.forEach((v, k) => close(a.leafProbs[k], v, 1e-6)); assert.equal(a.final.leaf, r.leaf, `${name} #${i}`); assert.equal(a.final.three, r.three);
    assert.equal(a.aggregatedThreeIndex, r.aggregatedThreeIndex);
  });
  assert.equal(ref.images.length, 45);
});
test('模型規格：順序、分片≤25 MiB、大小與 SHA-256 與實際檔案一致；合併後等於原始 ONNX', () => {
  assert.equal(spec.defaultModel, 'convnext_tiny'); assert.deepEqual(spec.stages, H.STAGES); assert.deepEqual(spec.leaves, H.LEAVES); assert.deepEqual(spec.threeClass.map, H.THREE_MAP); assert.equal(spec.decision.rule, 'leaf-argmax');
  assert.deepEqual(spec.preprocess.padColor, [124, 116, 104]); assert.equal(spec.preprocess.mode, 'letterbox');
  for (const [id, m] of Object.entries(spec.models)) {
    assert.deepEqual(H.checkShardPlan(m.onnx), [], id); const chunks = m.onnx.shards.map((s) => { const b = fs.readFileSync(path.join(ROOT, 'models', s.file)); assert.equal(b.length, s.bytes); assert.equal(sha(b), s.sha256, s.file); assert.ok(b.length <= 25 * 1024 * 1024); return b; });
    const merged = H.mergeShards(chunks, m.onnx.bytes); assert.equal(sha(merged), m.onnx.sha256, id + ' 合併後 SHA-256');
  }
  assert.equal(spec.models.convnext_tiny.onnx.shardCount, 5); assert.equal(spec.models.resnet18.onnx.shardCount, 2);
});
test('分片錯誤會被拒絕：缺片、順序錯、大小不符、檔名順序不符', () => {
  const m = spec.models.resnet18.onnx, a = new Uint8Array(3), b = new Uint8Array(4);
  assert.throws(() => H.mergeShards([a, b], 8), /不符/); assert.throws(() => H.mergeShards([a], 7), /不符/); assert.equal(H.mergeShards([a, b], 7).length, 7);
  const bad = JSON.parse(JSON.stringify(m)); bad.shards.reverse(); assert.ok(H.checkShardPlan(bad).length > 0);
  const bad2 = JSON.parse(JSON.stringify(m)); bad2.shards.pop(); assert.ok(H.checkShardPlan(bad2).length > 0);
  const bad3 = JSON.parse(JSON.stringify(m)); bad3.shards[0].bytes += 1; assert.ok(H.checkShardPlan(bad3).length > 0);
});
test('合併順序真的會影響結果（交換兩片後 SHA-256 不同）', () => {
  const m = spec.models.resnet18.onnx, c = m.shards.map((s) => fs.readFileSync(path.join(ROOT, 'models', s.file)));
  assert.notEqual(sha(Buffer.concat([c[1], c[0]])), m.sha256);
});
test('隱私：規格檔與分片不含個人路徑或私人資訊', () => {
  const t = JSON.stringify(spec); assert.ok(!/[A-Z]:\\|\/home\/|Users\\|@/i.test(t) && !new RegExp(['iel' + 'ab', 'yichi' + 'a'].join('|'), 'i').test(t), '規格檔不得含路徑／帳號');
});
test('Service Worker：模型④分片走「執行期快取」、不被預先快取；規格檔仍是網路優先', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), m = sw.match(/const isLiveAsset = (.*);\n/); assert.ok(m, '找不到 isLiveAsset'); const isLive = eval(m[1]);
  for (const mm of Object.values(spec.models)) for (const s of mm.onnx.shards) assert.equal(isLive(new URL('https://x.github.io/AI-Research-Playground/models/' + s.file)), true, s.file);
  assert.equal(isLive(new URL('https://x/models/parrot_hier_spec.json')), false); assert.equal(isLive(new URL('https://x/models/hier/convnext_tiny/evil.onnx')), false);
  const build = fs.readFileSync(path.join(ROOT, 'scripts/build.mjs'), 'utf8'); assert.match(build, /!\/\^models\\\/hier\\\//, '建置的預先快取清單必須排除 models/hier/');
  if (fs.existsSync(path.join(ROOT, 'dist/sw.js'))) assert.ok(!/models\/hier\//.test(fs.readFileSync(path.join(ROOT, 'dist/sw.js'), 'utf8').split('self.addEventListener')[0]), 'dist 的預先快取清單不得含分片');
});
test('首頁不會下載模型④：index.html 只載入腳本；既有腳本不直接引用規格檔或分片（只有 js/live-hier.js 會在使用者按下執行後才讀取）', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); assert.ok(!/models\/hier|parrot_hier|\.part\d/.test(html), 'index.html 不應預先載入模型④檔案'); assert.ok(!/hier-lab/.test(html));
  for (const f of ['js/live.js', 'js/tab2.js', 'js/inference.js', 'js/app.js', 'js/tab2-hier.js']) assert.ok(!/parrot_hier_spec|models\/hier\//.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), f + ' 不應直接引用模型④規格檔或分片');
  assert.ok(!fs.readFileSync(path.join(ROOT, 'scripts/build.mjs'), 'utf8').includes("'hier-lab.html'"), 'hier-lab.html 不得被建置');
});
test('研究摘要 models/parrot_hier_research.json：數值與研究成果一致、不含路徑或逐張資料', () => {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/parrot_hier_research.json'), 'utf8')), R = d.models.resnet18, C = d.models.convnext_tiny;
  assert.equal(d.testN, 50); assert.equal(d.challengeN, 6); assert.equal(d.selection.selected_backbone_by_validation, 'convnext_tiny');
  assert.equal(R.test.threeClass.correct, 45); assert.equal(C.test.threeClass.correct, 48); assert.equal(R.test.sixClass.correct, 45); assert.equal(C.test.sixClass.correct, 44);
  close(R.test.threeClass.accuracy, 0.9, 1e-9); close(C.test.threeClass.accuracy, 0.96, 1e-9); close(R.test.sixClass.accuracy, 0.9, 1e-9); close(C.test.sixClass.accuracy, 0.88, 1e-9);
  close(R.test.threeClass.macro_auroc, 0.9804, 5e-5); close(C.test.threeClass.macro_auroc, 0.9933, 5e-5); close(R.test.sixClass.macro_auroc, 0.9786, 5e-5); close(C.test.sixClass.macro_auroc, 0.9799, 5e-5);
  close(R.test.threeClass.macro_f1, 0.9078, 5e-5); close(C.test.threeClass.macro_f1, 0.9585, 5e-5); close(R.test.sixClass.macro_f1, 0.9009, 5e-5); close(C.test.sixClass.macro_f1, 0.8437, 5e-5);
  assert.deepEqual([R.challenge.correct3Class, R.challenge.correct6Class, C.challenge.correct3Class, C.challenge.correct6Class], [5, 4, 6, 5]);
  assert.equal(C.stages.test[0].negativeRecall, 0); for (const m of [R, C]) assert.equal(m.stages.test.length, 5);
  assert.ok(!/[A-Z]:\\|\/home\/|\.csv|manifest|Users/i.test(JSON.stringify(d)));
});
test('公開檔案稽核（Git 追蹤檔與 dist）：無權重、私人資料、Windows／本機路徑、金鑰；大小符合限制', () => {
  const { execFileSync } = require('node:child_process'); const o = execFileSync('node', [path.join(ROOT, 'scripts/audit-public.mjs')]).toString(); assert.match(o, /稽核通過/);
});
