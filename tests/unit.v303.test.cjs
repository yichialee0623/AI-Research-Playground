// V3.0.3 公開範例照片：清單驗證、類別、JPEG 中繼資料檢查、整理腳本（全部使用程序化合成影像，沒有任何真實照片）
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const S = require('../js/lib/samples.js'), FX = path.join(__dirname, 'fixtures'), ROOT = path.join(__dirname, '..');
const ok = (o) => ({ id: 'a-1', category: 'himmel', file: 'a-1.jpg', authorization: '測試', ...o });
const man = (samples, authorized = true) => ({ version: 1, authorized, samples });

test('類別：七種、順序固定，包含封閉集合限制展示用的四類', () => {
  assert.deepEqual(S.CATEGORIES.map((c) => c.id), ['himmel', 'mochi', 'both', 'unknown-budgie', 'other-bird', 'empty-cage', 'non-bird']);
  assert.deepEqual(S.CATEGORIES.filter((c) => c.kind === 'outside').map((c) => c.id), ['unknown-budgie', 'other-bird', 'empty-cage', 'non-bird']);
  assert.equal(S.CATEGORIES.find((c) => c.id === 'both').kind, 'multi');
});
test('清單驗證：合法項目通過；人工標記預設為類別名稱；缺授權、未授權、壞檔名、壞類別、重複 id、truth 與類別不一致都被拒絕', () => {
  const g = S.normalize(man([ok({}), ok({ id: 'e-1', category: 'empty-cage', file: 'e-1.jpg', thumb: 'e-1-t.jpg', alt: '空鳥籠' })]));
  assert.equal(g.ok, true); assert.equal(g.items.length, 2); assert.equal(g.items[0].truth, 'Himmel'); assert.equal(g.items[0].thumb, 'a-1.jpg'); assert.equal(g.items[1].kind, 'outside'); assert.equal(g.items[1].truth, '空鳥籠'); assert.equal(g.items[1].alt, '空鳥籠');
  const bad = [[ok({ authorization: '' }), '授權'], [ok({ authorization: undefined }), '授權'], [ok({ file: '../x.jpg' }), 'file'], [ok({ file: 'a b.jpg' }), 'file'], [ok({ file: 'a.exe' }), 'file'], [ok({ thumb: '../t.jpg' }), 'thumb'], [ok({ id: 'A_1' }), 'id'], [ok({ id: undefined }), 'id'], [ok({ category: 'dog' }), 'category'], [ok({ truth: 'Mochi' }), 'truth'], [null, '物件']];
  for (const [s, k] of bad) { const r = S.normalize(man([s])); assert.equal(r.items.length, 0, JSON.stringify(s)); assert.ok(r.problems.join('').includes(k), k + ' / ' + r.problems); }
  assert.ok(S.normalize(man([ok({}), ok({ file: 'b.jpg' })])).problems.join('').includes('重複'));
  assert.equal(S.normalize(man([ok({})], false)).ok, false, '未授權的清單即使有項目也不合格');
  assert.equal(S.normalize(man([ok({ category: undefined })])).items[0].label, 'a-1', '無類別也無 label：以 id 當名稱');
  assert.equal(S.normalize(man([], false)).ok, true, '空清單合格'); assert.equal(S.normalize(null).ok, false); assert.equal(S.normalize({ samples: 'x' }).ok, false);
  assert.equal(S.normalize(man([ok({ category: undefined, truth: '自訂', label: '自訂照片' })])).items[0].kind, 'target', '無類別：視為一般範例');
});
test('分組：依類別固定順序；未分類最後；空類別不顯示', () => {
  const items = S.normalize(man([ok({ id: 'n1', category: 'non-bird', file: 'n1.jpg' }), ok({ id: 'h1' }), ok({ id: 'x1', category: undefined, label: '其他', truth: '其他', file: 'x1.jpg' }), ok({ id: 'h2', file: 'h2.jpg' }), ok({ id: 'b1', category: 'both', file: 'b1.jpg' })])).items;
  const g = S.group(items); assert.deepEqual(g.map((x) => x.id), ['himmel', 'both', 'non-bird', 'misc']); assert.deepEqual(g[0].items.map((i) => i.id), ['h1', 'h2']);
});
test('JPEG 中繼資料檢查：EXIF（含方向）、XMP、GPS、ICC、註解都會被抓到；乾淨的合成影像通過', () => {
  for (const f of ['exif_o2.jpg', 'exif_o6.jpg', 'exif_o8.jpg', 'synth_exif6.jpg']) assert.ok(S.jpegMetadata(fs.readFileSync(path.join(FX, f))).length > 0, f + ' 應被視為含中繼資料');
  for (const f of ['synth_noexif_420.jpg', 'synth_444.jpg', ...fs.readdirSync(FX).filter((x) => /^synth_cat_.*\.jpg$/.test(x))]) assert.deepEqual(S.jpegMetadata(fs.readFileSync(path.join(FX, f))), [], f);
  const seg = (m, payload) => Buffer.from([0xFF, m, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload]);
  const base = fs.readFileSync(path.join(FX, 'synth_noexif_420.jpg'));
  const inject = (m, payload) => Buffer.concat([base.subarray(0, 2), seg(m, payload), base.subarray(2)]);
  assert.ok(S.jpegMetadata(inject(0xE1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>'))).join().includes('APP1'), 'XMP');
  assert.ok(S.jpegMetadata(inject(0xE2, Buffer.from('ICC_PROFILE\0\1\1'))).join().includes('APP2'), 'ICC');
  assert.ok(S.jpegMetadata(inject(0xFE, Buffer.from('GPS 25.0,121.5'))).join().includes('COM'), '註解');
  assert.deepEqual(S.jpegMetadata(inject(0xE0, Buffer.from('JFIF\0\1\1\0\0\1\0\1\0\0'))), [], 'JFIF（APP0）允許');
  assert.deepEqual(S.jpegMetadata(Buffer.from('not a jpeg')), ['不是 JPEG']); assert.deepEqual(S.jpegMetadata(new Uint8Array(0)), ['不是 JPEG']);
  assert.deepEqual(S.jpegSize(fs.readFileSync(path.join(FX, 'synth_cat_himmel.jpg'))), { w: 320, h: 240 });
});
test('整理腳本 prepare-sample.py：移除 EXIF／GPS、實際轉正方向、縮小尺寸；拒絕私人測試照片資料夾（使用合成影像與暫存資料夾）', () => {
  const py = cp.spawnSync('python3', ['-c', 'import PIL'], { encoding: 'utf8' }); if (py.status !== 0) return; // 無 Pillow 時略過
  const code = `
import sys, importlib.util, io, os, tempfile, subprocess
from PIL import Image
spec = importlib.util.spec_from_file_location('ps', ${JSON.stringify(path.join(ROOT, 'scripts/prepare-sample.py'))}); ps = importlib.util.module_from_spec(spec); spec.loader.exec_module(ps)
src = ${JSON.stringify(path.join(FX, 'exif_o6.jpg'))}
assert ps.segments(open(src, 'rb').read()), '輸入應含 EXIF'
img = Image.open(src); w, h = img.size
data, fresh = ps.clean_jpeg(img, 1024)
assert ps.segments(data) == [], ps.segments(data)
assert fresh.size == (h, w), ('方向 6 應被實際轉正（寬高對調）', fresh.size)
big = Image.new('RGB', (4000, 3000), (10, 20, 30)); d2, f2 = ps.clean_jpeg(big, 1024); assert max(f2.size) == 1024 and ps.segments(d2) == []
d = tempfile.mkdtemp(); os.makedirs(d + '/private_test_images'); p = d + '/private_test_images/x.jpg'; open(p, 'wb').write(open(src, 'rb').read())
r = subprocess.run([sys.executable, ${JSON.stringify(path.join(ROOT, 'scripts/prepare-sample.py'))}, p, 'himmel', 'x1'], capture_output=True, text=True)
assert r.returncode != 0 and '私人' in (r.stderr + r.stdout), r
r = subprocess.run([sys.executable, ${JSON.stringify(path.join(ROOT, 'scripts/prepare-sample.py'))}, src, 'dog', 'x1'], capture_output=True, text=True); assert r.returncode != 0
print('ok')`;
  const r = cp.spawnSync('python3', ['-c', code], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.deepEqual(fs.readdirSync(path.join(ROOT, 'assets/samples')), ['manifest.json'], '測試不得在 assets/samples 留下任何檔案');
});
