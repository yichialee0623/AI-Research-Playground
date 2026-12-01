const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
const P = require('../js/lib/preprocess.js');
const spec = JSON.parse(fs.readFileSync(path.join(__dirname, '../models/parrot_spec.json'), 'utf8'));
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/preprocess_ref.json'), 'utf8'));
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/* 與 tests/fixtures/make_fixtures.py 相同的程序化影像（純整數運算；沒有任何真實照片） */
function synth(w, h, kind, seed) {
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r, g, b;
    if (kind === 0) { r = (x * 7 + y * 3 + seed * 11 + ((x * y) >> 4)) & 255; g = (x * 2 + y * 5 + seed * 29 + ((x ^ y) << 1)) & 255; b = (((x * y) >> 3) ^ (seed * 53 + x + y)) & 255; }
    else {
      r = Math.floor(x * 255 / Math.max(1, w - 1)); g = Math.floor(y * 255 / Math.max(1, h - 1)); b = 128 + ((Math.floor(x / 50) + Math.floor(y / 40)) % 2) * 100;
      const s = Math.floor(Math.min(w, h) / 3); if ((x - Math.floor(w / 2)) ** 2 + (y - Math.floor(h / 2)) ** 2 < s * s) r = 255 - r;
    }
    const o = (y * w + x) * 3; out[o] = r; out[o + 1] = g; out[o + 2] = b;
  }
  return out;
}

const f32sha = (t) => sha(Buffer.from(t.buffer, t.byteOffset, t.byteLength));
test('前處理（逐階段、逐位元）：Resize → CenterCrop → ToTensor → Normalize 與 PIL＋torchvision 完全一致（200+ 種尺寸：奇偶、各長寬比、高解析度）', () => {
  assert.ok(ref.cases.length >= 200, '案例數 ' + ref.cases.length); assert.match(ref.pillow, /^13\./, '夾具由 Pillow 13 產生（順序規則依 Pillow 13 原始碼）');
  const sizes = new Set(); let vf = 0;
  for (const c of ref.cases) {
    const id = `${c.w}x${c.h}`, rgb = synth(c.w, c.h, c.kind, c.seed), sz = P.resizedSize(c.w, c.h, spec.preprocess.resizeShortSide);
    assert.deepEqual([sz.w, sz.h], c.resized, id + ' 縮放後尺寸');
    if (!P.horizontalFirst(c.w, c.h, sz.w, sz.h)) vf++;
    const resized = P.resizePIL(rgb, c.w, c.h, sz.w, sz.h);                                                        // ① Resize
    assert.equal(sha(Buffer.from(resized)), c.resizedSha, id + ' ① Resize 應與 PIL 逐位元一致');
    const crop = P.centerCrop(resized, sz.w, sz.h, spec.preprocess.centerCrop);                                    // ② CenterCrop
    assert.equal(sha(Buffer.from(crop)), c.cropSha, id + ' ② CenterCrop');
    const unit = P.toUnitTensor(crop, spec.preprocess.centerCrop);                                                 // ③ ToTensor
    assert.equal(f32sha(unit), c.unitSha, id + ' ③ ToTensor');
    const t = P.normalize(unit, spec.preprocess.centerCrop, spec.preprocess.mean, spec.preprocess.std);          // ④ Normalize
    assert.equal(f32sha(t), c.tensorSha, id + ' ④ Normalize（輸入張量）');
    assert.equal(f32sha(P.preprocessRGB(rgb, c.w, c.h, spec.preprocess).tensor), c.tensorSha, id + ' 串接版 preprocessRGB 與分段結果相同');
    sizes.add(c.w + 'x' + c.h);
  }
  assert.ok(vf >= 20, '應涵蓋「先垂直」的案例：' + vf);
  assert.ok(ref.cases.some((c) => c.w * c.h >= 12e6), '含 12 百萬像素以上的高解析度'); assert.ok(ref.cases.some((c) => c.w % 2 && c.h % 2) && ref.cases.some((c) => !(c.w % 2) && !(c.h % 2)), '含奇偶尺寸');
  const ratios = ref.cases.map((c) => Math.max(c.w, c.h) / Math.min(c.w, c.h)); assert.ok(Math.max(...ratios) >= 13 && ratios.some((r) => r === 2) && ratios.some((r) => r > 1.98 && r < 2), '含各種長寬比與 2.0 邊界');
});
test('縮放：任意目標尺寸（不經 torchvision）與 PIL 的雙線性 resize 逐位元一致', () => {
  for (const c of ref.resizeCases) { const out = P.resizePIL(synth(c.w, c.h, c.kind, c.seed), c.w, c.h, c.nw, c.nh); assert.equal(sha(Buffer.from(out)), c.sha, `${c.w}x${c.h}→${c.nw}x${c.nh}`); }
});
test('前處理：尺寸計算、banker\'s rounding 與裁切位置', () => {
  assert.deepEqual(P.resizedSize(600, 400, 256), { w: 384, h: 256 }); assert.deepEqual(P.resizedSize(400, 600, 256), { w: 256, h: 384 });
  assert.deepEqual(P.resizedSize(500, 500, 256), { w: 256, h: 256 }); assert.deepEqual(P.resizedSize(123, 77, 256), { w: 408, h: 256 });
  assert.deepEqual(P.resizedSize(333, 777, 256), { w: 256, h: 597 });
  assert.deepEqual([0.5, 1.5, 2.5, 3.5, -0.5, 2.4, 2.6].map(P.pyRound), [0, 2, 2, 4, 0, 2, 3]);
  // Pillow 13 Resample.c：horizontal_first = !((in_h-out_h) > 0 && (in_h-out_h) > (in_w-out_w)*2)
  assert.equal(P.horizontalFirst(300, 600, 256, 512), true, '剛好 2 倍（88 對 88）仍先水平'); assert.equal(P.horizontalFirst(300, 601, 256, 512), false, '89 > 88 → 先垂直');
  assert.equal(P.horizontalFirst(333, 777, 256, 597), false); assert.equal(P.horizontalFirst(200, 700, 256, 896), true, '高度放大 → 先水平');
  assert.equal(P.horizontalFirst(700, 300, 358, 256), true); assert.equal(P.horizontalFirst(500, 700, 256, 358), true);
  assert.equal(P.horizontalFirst(500, 1000, 400, 100), false, '非 Resize(256) 的一般縮放也適用同一條規則'); assert.equal(P.horizontalFirst(1000, 400, 500, 100), true);
  assert.equal(P.pyRound(16), 16); assert.equal(P.pyRound(33.5), 34);
});
test('前處理：RGBA → RGB 直接捨棄 alpha（與 PIL convert("RGB") 相同）；softmax 總和為 1', () => {
  assert.deepEqual([...P.rgbaToRgb(new Uint8Array([1, 2, 3, 0, 4, 5, 6, 255]), 2, 1)], [1, 2, 3, 4, 5, 6]);
  const p = P.softmax([0.3, -1.2]); assert.ok(Math.abs(p[0] + p[1] - 1) < 1e-12); assert.ok(p[0] > p[1]);
});
test('規格檔：類別對應已依 ImageFolder class_to_idx 核實；ONNX 檔案與 SHA-256 一致', () => {
  const cm = spec.classMapping; assert.equal(cm.status, 'verified'); assert.deepEqual(cm.class_to_idx, { '1a_Himmel': 0, '1b_Mochi': 1 }); assert.equal(cm.totalImages, 248);
  // 依訓練程式的規則（資料夾排序 → 索引；split('_', 1)[-1] 去前綴）重新推導，必須與 classes 完全一致
  const derived = Object.entries(cm.class_to_idx).sort((a, b) => a[1] - b[1]).map(([k]) => k.split('_').slice(1).join('_') || k); assert.deepEqual(derived, spec.classes);
  assert.deepEqual(Object.keys(cm.class_to_idx), [...Object.keys(cm.class_to_idx)].sort(), 'ImageFolder 以資料夾名稱排序'); assert.match(cm.verifiedBy, /Windows 個人電腦/);
  assert.deepEqual(spec.classes, ['Himmel', 'Mochi']); assert.deepEqual(cm.history.map((h) => h.status), ['unverified', 'verified', 'supported'], '保留類別對應的完整歷程');
  const ev = spec.extraValidation; assert.deepEqual([ev.photos, ev.correct, ev.himmel.photos, ev.mochi.photos], [20, 20, 10, 10]); assert.equal(ev.isTestAccuracy, false); assert.match(ev.note, /不是原始獨立測試集的正式準確率/);
  const f = path.join(__dirname, '../models', spec.onnx.file); const buf = fs.readFileSync(f);
  assert.equal(buf.length, spec.onnx.bytes); assert.equal(sha(buf), spec.onnx.sha256);
  assert.equal(spec.preprocess.resizeShortSide, 256); assert.equal(spec.preprocess.centerCrop, 224); assert.deepEqual(spec.preprocess.mean, [0.485, 0.456, 0.406]); assert.deepEqual(spec.preprocess.std, [0.229, 0.224, 0.225]);
  assert.equal(spec.preprocess.exifOrientation, 'ignore');
});
test('類別名稱只存在於規格檔（網站程式碼不得硬編碼 Himmel/Mochi 索引對應）', () => {
  for (const f of ['js/live.js']) { const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); assert.ok(!/\[\s*['"]Himmel['"]\s*,\s*['"]Mochi['"]\s*\]/.test(s), f + ' 不應硬編碼類別陣列'); assert.ok(/spec\.classes/.test(s), f + ' 應讀取 spec.classes'); }
});

const exifRef = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/exif_ref.json'), 'utf8'));
test('EXIF 方向：還原函式把「顯示方向」精確還原為「儲存方向」（方向 1–8，PIL 轉置定義為準）', () => {
  for (const c of exifRef.exifPure) {
    const rgb = Buffer.from(c.dispB64, 'base64'), rgba = new Uint8ClampedArray(c.dispW * c.dispH * 4);
    for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) { rgba[j] = rgb[i]; rgba[j + 1] = rgb[i + 1]; rgba[j + 2] = rgb[i + 2]; rgba[j + 3] = 255; }
    const r = P.undoExifOrientation(rgba, c.dispW, c.dispH, c.orientation);
    assert.deepEqual([r.w, r.h], [c.rawW, c.rawH], '方向 ' + c.orientation + ' 還原後尺寸');
    assert.equal(sha(Buffer.from(P.rgbaToRgb(r.data, r.w, r.h))), c.rawSha, '方向 ' + c.orientation + ' 還原後像素應與原始方向逐位元一致');
  }
});
test('EXIF 方向：讀取 JPEG 標記（含無 EXIF、非 JPEG、損毀與截斷檔案）', () => {
  for (const f of exifRef.exifJpegs) assert.equal(P.jpegOrientation(fs.readFileSync(path.join(__dirname, 'fixtures', f.name))), f.orientation, f.name);
  assert.equal(P.jpegOrientation(fs.readFileSync(path.join(__dirname, 'fixtures/synth_noexif_420.jpg'))), 1); assert.equal(P.jpegOrientation(fs.readFileSync(path.join(__dirname, 'fixtures/synth_landscape.png'))), 1);
  const good = fs.readFileSync(path.join(__dirname, 'fixtures/exif_o6.jpg'));
  assert.equal(P.jpegOrientation(good.subarray(0, 30)), 1, '截斷'); assert.equal(P.jpegOrientation(new Uint8Array(0)), 1); assert.equal(P.jpegOrientation(null), 1);
  const rnd = (() => { let a = 12345; return () => (a = (a * 1103515245 + 12345) & 0x7fffffff) & 255; })();
  for (let t = 0; t < 300; t++) { const b = Uint8Array.from(good); for (let k = 0; k < 6; k++) b[Math.floor(rnd() * 3.9 * b.length / 4 % 200)] = rnd(); const o = P.jpegOrientation(b); assert.ok(o >= 1 && o <= 8, '損毀資料不得拋出例外或回傳不合法值'); }
  assert.deepEqual(P.undoExifOrientation(new Uint8ClampedArray(8), 2, 1, 1).w, 2);
});

test('V3.0.1 公開範例照片：預留功能，清單目前為空，且沒有未授權的範例影像', () => {
  const dir = path.join(__dirname, '../assets/samples'), sm = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  assert.equal(sm.version, 1); assert.equal(sm.authorized, false); assert.deepEqual(sm.samples, [], '研究者尚未指定公開照片：清單必須為空');
  assert.deepEqual(fs.readdirSync(dir), ['manifest.json'], 'assets/samples/ 只能有清單；不得放入私人照片');
});

// 比對樣式以拼接方式組成，避免測試程式本身把名稱寫進公開 repository
const FORBIDDEN = new RegExp([['IE', ' Lab'].join(''), ['Server', ' 3'].join(''), ['ie', 'lab'].join('')].join('|'), 'i');
const SECRETS = new RegExp('ghp_[A-Za-z0-9]{20,}|github' + '_pat_|BEGIN (RSA |OPENSSH )?PRIVATE' + ' KEY');
test('隱私：repository 與建置輸出只含允許的影像（QR、程序化合成測試影像、網站截圖）；沒有任何照片或私人檔案', () => {
  const { execSync } = require('node:child_process'); let files;
  try { files = execSync('git ls-files', { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter(Boolean); } catch (e) { return; } // 無 git 時略過
  const img = /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i, allowed = [/^assets\/qr\//, /^dist\/assets\/qr\//, /^tests\/fixtures\/(synth_[a-z0-9_]+|exif_o[1-8])\.(png|jpg)$/, /^docs\/screenshots\//];
  const sm = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/samples/manifest.json'), 'utf8'));
  const authorized = new Set(sm.authorized === true ? sm.samples.filter((x) => x.authorization).map((x) => 'assets/samples/' + x.file) : []); // 只有逐張註明授權的公開範例照片可例外
  const bad = files.filter((f) => img.test(f) && !allowed.some((re) => re.test(f)) && !authorized.has(f)); assert.deepEqual(bad, [], '不允許的影像檔');
  assert.ok(!files.some((f) => /\.(pt|pth|h5|keras|ckpt|safetensors)$/i.test(f) || /parrot_resnet18_best/.test(f)), '不得提交 PyTorch 原始權重');
  assert.deepEqual(files.filter((f) => /\.onnx$/i.test(f)), ['models/parrot_resnet18.onnx'], '只允許公開經授權的 ONNX'); assert.deepEqual(files.filter((f) => /\.zip$/i.test(f)), [], '離線 ZIP 是本機產物，不納入 Git');
  const textFiles = files.filter((f) => /\.(md|json|js|cjs|mjs|html|css|yml|sh|bat|command|py|webmanifest)$/.test(f) && !/^(dist\/|vendor\/)/.test(f));
  for (const f of textFiles) { const t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); assert.ok(!FORBIDDEN.test(t), f + ' 含研究室伺服器名稱或個人信箱'); assert.ok(!SECRETS.test(t), f + ' 疑似含憑證'); }
  // 合成影像必須由公式產生：確認測試夾具中沒有大型（可能是照片的）檔案
  for (const f of files.filter((x) => /^tests\/fixtures\/.*\.(png|jpg)$/.test(x))) assert.ok(fs.statSync(path.join(__dirname, '..', f)).size < 100 * 1024, f + ' 太大，疑似真實照片');
});

// V3.0.2：原生 Element.append／prepend 會把 null／undefined 轉成文字「null」顯示在畫面上。
// 規則：js/ 內（ui.js 的安全包裝除外）直接呼叫 .append(／.prepend( 時，最外層參數不得含 null、undefined、三元運算子、&&、||；
// 有條件式的子節點請改用 PG.ui.add(parent, …) 或 el(…)（兩者都會略過 null／undefined／false）。
function topLevelArgs(body) { let depth = 0, top = '', q = null; for (let k = 0; k < body.length; k++) { const c = body[k]; if (q) { if (c === '\\') { k++; continue; } if (c === q) q = null; continue; } if (c === "'" || c === '"') { q = c; continue; } if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth--; else if (depth === 0) top += c; } return top; }
function nativeAppendCalls(src) { const out = [], re = /\.(append|prepend)\(/g; let m; while ((m = re.exec(src))) { let i = m.index + m[0].length, d = 1, q = null; for (; i < src.length && d; i++) { const c = src[i]; if (q) { if (c === '\\') i++; else if (c === q) q = null; } else if (c === "'" || c === '"') q = c; else if (c === '(') d++; else if (c === ')') d--; } out.push({ line: src.slice(0, m.index).split('\n').length, args: topLevelArgs(src.slice(m.index + m[0].length, i - 1)) }); } return out; }
test('V3.0.2 防止 append(null) 顯示「null」：原生 append／prepend 的最外層參數不得含條件式或 null', () => {
  const dir = path.join(__dirname, '../js'); let scanned = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js') && x !== 'ui.js')) {
    for (const c of nativeAppendCalls(fs.readFileSync(path.join(dir, f), 'utf8'))) { scanned++; assert.ok(!/\bnull\b|\bundefined\b|\?|&&|\|\|/.test(c.args), `js/${f}:${c.line} 的 append 含可能為 null 的參數，請改用 PG.ui.add 或 el()：${c.args.trim().slice(0, 80)}`); }
  }
  assert.ok(scanned > 50, '掃描到的 append 呼叫數過少，檢查器可能失效：' + scanned);
  // 檢查器本身的有效性（負向測試）：舊的錯誤寫法必須被抓到
  const bad = "out.append(bars(d), cur && cur.truth ? el('p', {}, 'x') : null, el('div'));";
  assert.ok(nativeAppendCalls(bad).some((c) => /\?|&&|\bnull\b/.test(c.args)), '檢查器未能抓到 append(…? el : null)');
  assert.ok(!nativeAppendCalls("out.append(PG.ui.add(a), el('p', {}, x ? 1 : null));").some((c) => /\?|&&|\bnull\b/.test(c.args)), '巢狀 el(...) 內的條件式不應誤報');
});
