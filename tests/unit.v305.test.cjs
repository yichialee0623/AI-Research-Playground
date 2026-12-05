// 模型②（Himmel／Mochi／Others 三分類）：前處理（letterbox）逐位元對齊 PIL、EXIF 套用、規格與效能數字一致性、模型①未被改動
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
const P = require('../js/lib/preprocess.js'), ROOT = path.join(__dirname, '..'), FX = path.join(__dirname, 'fixtures');
const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')), sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const spec3 = rd('models/parrot3_spec.json'), spec2 = rd('models/parrot_spec.json'), ref = JSON.parse(fs.readFileSync(path.join(FX, 'preprocess3_ref.json'), 'utf8')), exifRef = JSON.parse(fs.readFileSync(path.join(FX, 'exif_ref.json'), 'utf8'));

/* 與 tests/fixtures/make_fixtures_3class.py 相同的程序化影像（純整數運算；沒有任何真實照片） */
function synth(w, h, kind, seed) {
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r, g, b;
    if (kind === 0) { r = (x * 7 + y * 3 + seed * 11 + ((x * y) >> 4)) & 255; g = (x * 2 + y * 5 + seed * 29 + ((x ^ y) << 1)) & 255; b = (((x * y) >> 3) ^ (seed * 53 + x + y)) & 255; }
    else { r = Math.floor(x * 255 / Math.max(1, w - 1)); g = Math.floor(y * 255 / Math.max(1, h - 1)); b = 128 + ((Math.floor(x / 50) + Math.floor(y / 40)) % 2) * 100; const s = Math.floor(Math.min(w, h) / 3); if ((x - Math.floor(w / 2)) ** 2 + (y - Math.floor(h / 2)) ** 2 < s * s) r = 255 - r; }
    const o = (y * w + x) * 3; out[o] = r; out[o + 1] = g; out[o + 2] = b;
  }
  return out;
}
const f32sha = (t) => sha(Buffer.from(t.buffer, t.byteOffset, t.byteLength)), pp = spec3.preprocess;

test('三分類前處理（逐階段、逐位元）：contain 尺寸、貼上位置、縮放、補邊畫布、ToTensor、Normalize 與「訓練程式實際的 eval 流程」完全一致（300+ 種尺寸）', () => {
  assert.ok(ref.cases.length >= 300, '案例數 ' + ref.cases.length); assert.match(ref.pillow, /^13\./, '夾具由 Pillow 13 產生'); assert.deepEqual(ref.pad, pp.padColor);
  let up = 0, down = 0, tall = 0, wide = 0, odd = 0;
  for (const c of ref.cases) {
    const id = `${c.w}x${c.h}`, rgb = synth(c.w, c.h, c.kind, c.seed), sz = P.containSize(c.w, c.h, pp.size);
    assert.deepEqual([sz.w, sz.h], c.contain, id + ' contain 尺寸（Pillow ImageOps.contain）');
    const lb = P.letterbox(rgb, c.w, c.h, pp.size, pp.padColor); assert.ok(lb, id);
    assert.deepEqual([lb.offset.x, lb.offset.y], c.offset, id + ' 貼上位置');
    assert.equal(sha(Buffer.from(lb.resized.data)), c.resizedSha, id + ' ① 縮放應與 PIL 逐位元一致');
    assert.equal(sha(Buffer.from(lb.canvas)), c.canvasSha, id + ' ② 補邊畫布');
    const unit = P.toUnitTensor(lb.canvas, pp.size); assert.equal(f32sha(unit), c.unitSha, id + ' ③ ToTensor');
    const t = P.normalize(unit, pp.size, pp.mean, pp.std); assert.equal(f32sha(t), c.tensorSha, id + ' ④ Normalize（輸入張量）');
    assert.equal(f32sha(P.preprocessLetterbox(rgb, c.w, c.h, pp).tensor), c.tensorSha, id + ' 串接版 preprocessLetterbox');
    if (Math.max(c.w, c.h) < pp.size) up++; else if (Math.min(c.w, c.h) > pp.size) down++; if (c.h > c.w) tall++; if (c.w > c.h) wide++; if (c.w % 2 && c.h % 2) odd++;
  }
  assert.ok(up >= 20 && down >= 50 && tall >= 100 && wide >= 100 && odd >= 20, `應涵蓋放大(${up})、縮小(${down})、直式(${tall})、橫式(${wide})、奇數尺寸(${odd})`);
  const ratios = ref.cases.map((c) => Math.max(c.w, c.h) / Math.min(c.w, c.h)); assert.ok(Math.max(...ratios) >= 300 && ratios.some((r) => r === 1), '含接近 448:1 的極端長寬比與正方形');
});
test('三分類前處理：與二分類不同——不做 Resize(256)＋CenterCrop，而是整張等比例縮放後補邊；補邊色為 ImageNet 平均色', () => {
  assert.equal(pp.mode, 'letterbox'); assert.equal(pp.exifOrientation, 'apply'); assert.ok(!('centerCrop' in pp) && !('resizeShortSide' in pp), '三分類規格不得沿用二分類的 CenterCrop／Resize(256)');
  assert.deepEqual(pp.padColor, pp.mean.map((m) => Math.round(m * 255)), '補邊色＝round(mean×255)'); assert.deepEqual(pp.padColor, [124, 116, 104]);
  assert.equal(spec2.preprocess.exifOrientation, 'ignore'); assert.ok(spec2.preprocess.centerCrop === 224 && spec2.preprocess.resizeShortSide === 256 && !spec2.preprocess.mode, '二分類規格不變');
  const rgb = synth(500, 250, 1, 5), a = P.preprocessLetterbox(rgb, 500, 250, pp), b = P.preprocessRGB(rgb, 500, 250, spec2.preprocess);
  assert.notEqual(f32sha(a.tensor), f32sha(b.tensor), '兩種前處理對同一張影像必須得到不同張量'); assert.equal(a.offset.y, 56); assert.equal(a.resized.h, 112);
  // 補邊區域確實是平均色、影像區域在中央
  assert.deepEqual([...a.crop.subarray(0, 3)], [124, 116, 104]); assert.notDeepEqual([...a.crop.subarray((60 * 224 + 100) * 3, (60 * 224 + 100) * 3 + 3)], [124, 116, 104]);
});
test('三分類前處理：長寬比超過 448:1 的影像（PIL 的 contain 得到 0 像素）回傳 null，由介面提示，而不是產生整張補邊色的假輸入', () => {
  for (const d of ref.degenerate) { assert.ok(Math.min(...d.contain) === 0 && d.allPad, `${d.w}x${d.h} 在 PIL 為退化案例`); assert.equal(P.letterbox(new Uint8Array(d.w * d.h * 3), d.w, d.h, pp.size, pp.padColor), null, `${d.w}x${d.h}`); assert.equal(P.preprocessLetterbox(new Uint8Array(d.w * d.h * 3), d.w, d.h, pp), null); }
  assert.ok(P.letterbox(new Uint8Array(447 * 3), 447, 1, pp.size, pp.padColor), '447:1 仍可處理（contain 高度 = 1）'); assert.deepEqual(P.containSize(447, 1, 224), { w: 224, h: 1 });
});
test('EXIF：applyExifOrientation 把「儲存方向」精確轉成「顯示方向」（方向 1–8，PIL exif_transpose 的轉置定義）；與 undoExifOrientation 互為反函式', () => {
  assert.equal(exifRef.exifPure.length, 8);
  for (const c of exifRef.exifPure) {
    const disp = Uint8ClampedArray.from(Buffer.from(c.dispB64, 'base64')), rawRgb = synth(c.rawW, c.rawH, 0, 5), toRgba = (rgb, w, h) => { const o = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { o[i * 4] = rgb[i * 3]; o[i * 4 + 1] = rgb[i * 3 + 1]; o[i * 4 + 2] = rgb[i * 3 + 2]; o[i * 4 + 3] = 255; } return o; };
    assert.equal(sha(Buffer.from(rawRgb)), c.rawSha, '原始影像公式與夾具一致');
    const out = P.applyExifOrientation(toRgba(rawRgb, c.rawW, c.rawH), c.rawW, c.rawH, c.orientation); assert.deepEqual([out.w, out.h], [c.dispW, c.dispH], '方向 ' + c.orientation + ' 尺寸');
    assert.deepEqual(Buffer.from(P.rgbaToRgb(out.data, out.w, out.h)), Buffer.from(disp), '方向 ' + c.orientation + ' 像素必須與 PIL exif_transpose 逐位元一致');
    const back = P.undoExifOrientation(out.data, out.w, out.h, c.orientation); assert.deepEqual([back.w, back.h], [c.rawW, c.rawH]); assert.deepEqual(Buffer.from(back.data), Buffer.from(toRgba(rawRgb, c.rawW, c.rawH)), '還原後等於原始影像');
  }
  for (const o of [0, 1, 9, -1, undefined]) { const a = new Uint8ClampedArray(4 * 6); assert.equal(P.applyExifOrientation(a, 3, 2, o).data, a, '無效或方向 1：原樣回傳'); }
});
test('三分類規格：ONNX 檔案與 SHA-256 一致、輸入輸出名稱、類別順序、類別對應', () => {
  const f = path.join(ROOT, 'models', spec3.onnx.file), b = fs.readFileSync(f);
  assert.equal(b.length, spec3.onnx.bytes); assert.equal(sha(b), spec3.onnx.sha256); assert.equal(spec3.onnx.input, 'input'); assert.equal(spec3.onnx.output, 'logits'); assert.equal(spec3.onnx.opset, 17);
  assert.deepEqual(spec3.classes, ['Himmel', 'Mochi', 'Others']); assert.deepEqual(spec3.classMapping.class_to_idx, { Himmel: 0, Mochi: 1, Others: 2 }); assert.equal(spec3.classMapping.status, 'verified');
  assert.deepEqual(pp.mean, [0.485, 0.456, 0.406]); assert.deepEqual(pp.std, [0.229, 0.224, 0.225]); assert.equal(pp.size, 224);
  assert.match(spec3.sourceWeights.sha256, /^[0-9a-f]{64}$/); assert.ok(!fs.existsSync(path.join(ROOT, 'models', spec3.sourceWeights.file)), 'PyTorch 原始權重不得放在網站資料夾');
});
test('三分類效能與資料集數字：與研究者提供的數字一致，且混淆矩陣、各類別指標、Macro 平均、資料集張數彼此一致', () => {
  const t = spec3.metrics.test, cm = t.confusionMatrix, names = spec3.classes, total = cm.flat().reduce((a, b) => a + b, 0);
  // 研究者提供的數字（獨立寫在這裡）
  assert.equal(t.n, 50); assert.equal(t.accuracy, 0.94); assert.equal(+(t.macroPrecision * 100).toFixed(2), 93.44); assert.equal(+(t.macroRecall * 100).toFixed(2), 95.14); assert.equal(+(t.macroF1 * 100).toFixed(2), 94.20); assert.equal(t.macroAuroc, 0.9761494469582704);
  assert.deepEqual(spec3.metrics.challenge, { n: 6, correct: 5, note: spec3.metrics.challenge.note }); assert.equal(spec3.metrics.validation.accuracy, 0.92); assert.deepEqual(cm, [[15, 0, 1], [0, 10, 0], [1, 1, 22]]);
  // 內部一致性：由混淆矩陣重新計算
  assert.equal(total, 50); assert.equal((cm[0][0] + cm[1][1] + cm[2][2]) / total, t.accuracy);
  let sp = 0, sr = 0, sf = 0;
  names.forEach((c, i) => { const tp = cm[i][i], row = cm[i].reduce((a, b) => a + b, 0), col = cm.reduce((a, r) => a + r[i], 0), p = tp / col, r = tp / row, f = 2 * p * r / (p + r);
    assert.equal(t.perClass[c].support, row, c + ' 張數'); assert.ok(Math.abs(t.perClass[c].precision - p) < 1e-4 && Math.abs(t.perClass[c].recall - r) < 1e-4 && Math.abs(t.perClass[c].f1 - f) < 1e-4, c + ' 指標應等於由混淆矩陣算出的值'); sp += p; sr += r; sf += f; });
  assert.ok(Math.abs(t.macroPrecision - sp / 3) < 1e-9 && Math.abs(t.macroRecall - sr / 3) < 1e-9 && Math.abs(t.macroF1 - sf / 3) < 1e-9, 'Macro 平均');
  const d = spec3.dataset; assert.equal(d.total, 338); assert.deepEqual(d.classes, { Himmel: 109, Mochi: 69, Others: 160 }); assert.equal(Object.values(d.classes).reduce((a, b) => a + b, 0), 338);
  assert.equal(Object.values(d.others).reduce((a, b) => a + b, 0), 160); const S = d.splits; assert.equal(S.train.n + S.validation.n + S.test.n, 338); assert.equal(d.challenge, 6);
  for (const c of names) assert.equal(S.train[c] + S.validation[c] + S.test[c], d.classes[c], c + ' 切分加總'); assert.equal(S.test.Himmel + S.test.Mochi + S.test.Others, 50);
  assert.equal(Object.values(t.othersSubsets).reduce((a, s) => a + s.n, 0), 24, 'Others 四種來源的測試張數合計'); assert.equal(Object.values(t.othersSubsets).reduce((a, s) => a + s.correct, 0), 22, '與混淆矩陣 Others 答對數相同');
  assert.match(spec3.knownFailure.description, /掉落的鸚鵡羽毛.*Himmel.*72\.26%/); assert.match(spec3.knownFailure.note, /沒有為它修改模型|不.*寫死|針對特定圖片/); assert.match(spec3.comparisonNote, /不是公平對照/);
});
test('模型①（二分類）未被改動：規格、ONNX 位元組與 SHA-256、類別順序、前處理參數維持原樣', () => {
  const b = fs.readFileSync(path.join(ROOT, 'models', spec2.onnx.file));
  assert.equal(spec2.onnx.file, 'parrot_resnet18.onnx'); assert.equal(sha(b), '268f65d80cbb85a02f77cdbd373b3c41cc5d7d5dd985f4732d5ddee57409cd17'); assert.equal(b.length, 44700658);
  assert.deepEqual(spec2.classes, ['Himmel', 'Mochi']); assert.deepEqual(spec2.preprocess.mean, [0.485, 0.456, 0.406]); assert.equal(spec2.classMapping.status, 'verified'); assert.equal(spec2.extraValidation.correct, 20);
});
test('程式碼檢查：EXIF 與前處理方式由規格檔決定；兩個模型各有自己的實例與規格檔；建置只允許規格列出的 ONNX', () => {
  const live = fs.readFileSync(path.join(ROOT, 'js/live.js'), 'utf8'), build = fs.readFileSync(path.join(ROOT, 'scripts/build.mjs'), 'utf8'), inf = fs.readFileSync(path.join(ROOT, 'js/inference.js'), 'utf8');
  assert.ok(/PG\.Live = create\('models\/parrot_spec\.json'\)/.test(live) && /PG\.Live3 = create\('models\/parrot3_spec\.json'\)/.test(live));
  assert.ok(/spec\.preprocess\.mode === 'letterbox'/.test(live) && /spec\.preprocess\.exifOrientation === 'apply'/.test(live), '前處理與 EXIF 政策來自規格檔，不是寫死在模型名稱上');
  assert.ok(/parrot3_spec\.json/.test(build) && /ALLOWED_MODELS/.test(build) && /modelMismatch/.test(build), '建置需驗證兩個 ONNX 的 SHA-256');
  assert.ok(/models: \['binary', 'multi'\]/.test(inf) && /modelId === 'multi' \? PG\.Live3 : PG\.Live/.test(inf), '推論介面把 multi 導向三分類模型');
  assert.ok(!/Math\.random/.test(fs.readFileSync(path.join(ROOT, 'js/tab2.js'), 'utf8')) && !/Math\.random/.test(live), '不得有隨機生成的預測');
});
