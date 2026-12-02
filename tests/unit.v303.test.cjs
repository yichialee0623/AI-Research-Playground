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
  const before = fs.readdirSync(path.join(ROOT, 'assets/samples')).sort(); assert.ok(before.includes('manifest.json'));
  const SM = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/samples/manifest.json'), 'utf8')); assert.deepEqual(before, ['manifest.json', ...SM.samples.flatMap((x) => [x.file, x.thumb])].sort(), '測試不得在 assets/samples 留下任何檔案，也不得有未列入清單的檔案');
});

// 公開範例素材（研究者提供的 21 張＋未來的第三方授權照片）
test('公開範例素材：清單合法、逐張有授權說明、影像不含任何中繼資料、尺寸與大小符合限制；第三方照片必須附完整 credit 且授權為 CC0／CC BY／CC BY-SA／公有領域', () => {
  const dir = path.join(ROOT, 'assets/samples'), m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')), n = S.normalize(m);
  assert.deepEqual(n.problems, [], n.problems.join('\n')); assert.equal(m.authorized, true); assert.ok(n.items.length >= 21, '素材包 21 張：' + n.items.length);
  for (const it of n.items) {
    assert.ok(it.authorization.length > 5, it.id);
    if (it.credit) { assert.ok(S.LICENSE_RE.test(it.credit.license), it.id + ' 授權：' + it.credit.license); assert.ok(!/NC|ND/.test(it.credit.license)); assert.ok(/^[0-9a-f]{40}$/.test(it.credit.originalSha1 || ''), it.id + ' 缺少原始檔 SHA-1'); assert.ok(/移除|中繼資料/.test(it.credit.changes) && /縮小|1024/.test(it.credit.changes), it.id + ' 修改紀錄'); }
    for (const [f, max] of [[it.file, S.MAX_BYTES], [it.thumb, S.MAX_THUMB_BYTES]]) { const b = fs.readFileSync(path.join(dir, f)); assert.deepEqual(S.jpegMetadata(b), [], f + ' 含中繼資料'); const z = S.jpegSize(b); assert.ok(z && Math.max(z.w, z.h) <= S.MAX_EDGE, f); assert.ok(b.length <= max, f + ' 太大'); }
  }
  assert.deepEqual(fs.readdirSync(dir).sort(), ['manifest.json', ...m.samples.flatMap((x) => [x.file, x.thumb])].sort(), '不得有未列入清單的檔案');
  const count = (c) => n.items.filter((i) => i.category === c).length; assert.deepEqual(['himmel', 'mochi', 'both', 'other-bird', 'empty-cage', 'non-bird'].map(count), [5, 5, 2, 2, 1, 6]);
});
test('公開範例素材：不是 Himmel／Mochi 的類別一律標為 outside；第三方的陌生虎皮鸚鵡必須有 credit；模型輸出類別不變（沒有第三個類別）', () => {
  const n = S.normalize(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/samples/manifest.json'), 'utf8')));
  for (const i of n.items) { if (['unknown-budgie', 'other-bird', 'empty-cage', 'non-bird'].includes(i.category)) assert.equal(i.kind, 'outside', i.id); if (i.category === 'unknown-budgie') { assert.ok(i.credit, i.id + '：第三方照片須附 credit'); assert.ok(i.note.includes('沒有「陌生鸚鵡」這個類別')); } }
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/parrot_spec.json'), 'utf8')); assert.deepEqual(spec.classes, ['Himmel', 'Mochi'], '模型輸出類別不得變動');
});
test('IMAGE_CREDITS.md 與清單同步（scripts/make-credits.cjs 產生），列出每張照片與第三方作者、授權連結、來源', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/samples/manifest.json'), 'utf8')), md = fs.readFileSync(path.join(ROOT, 'IMAGE_CREDITS.md'), 'utf8');
  assert.equal(md, require('../scripts/make-credits.cjs').render(m), 'IMAGE_CREDITS.md 與清單不同步，請執行 node scripts/make-credits.cjs');
  for (const s of m.samples) { assert.ok(md.includes(s.id)); if (s.credit) assert.ok(md.includes(s.credit.author) && md.includes(s.credit.licenseUrl) && md.includes(s.credit.source), s.id); }
});

test('公開範例素材：empty-cage-01 為裁切過的展示用副本（577×950），修改紀錄逐張註明；裁切不影響其他照片', () => {
  const dir = path.join(ROOT, 'assets/samples'), n = S.normalize(JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))), by = Object.fromEntries(n.items.map((i) => [i.id, i]));
  assert.deepEqual(S.jpegSize(fs.readFileSync(path.join(dir, 'empty-cage-01.jpg'))), { w: 577, h: 950 });
  for (const id of ['empty-cage-01', 'non-bird-05', 'non-bird-06']) assert.ok(by[id].processing && /裁切/.test(by[id].processing) && /中繼資料/.test(by[id].processing), id + ' 需有裁切的修改紀錄');
  assert.ok(/原始私人照片未被修改/.test(by['empty-cage-01'].processing)); assert.equal(by['himmel-01'].processing, null);
  assert.deepEqual(S.jpegSize(fs.readFileSync(path.join(dir, 'himmel-01.jpg'))), { w: 577, h: 1024 });
});

// 離線 ZIP：本機伺服器（scripts/serve.mjs，供「啟動-本機伺服器」使用）必須以正確的 MIME 提供 onnxruntime-web 的 .mjs／.wasm，否則真實推論在離線版無法載入引擎
test('離線版本機伺服器 scripts/serve.mjs：.mjs 為 JavaScript、.wasm 為 application/wasm、.jpg 為 image/jpeg；離線 ZIP 包含 IMAGE_CREDITS.md', async () => {
  const cp2 = require('node:child_process'), port = 20000 + Math.floor(Math.random() * 20000);
  const srv = cp2.spawn(process.execPath, ['scripts/serve.mjs', '.', String(port)], { cwd: ROOT, stdio: 'ignore' });
  try {
    let ok = false; for (let i = 0; i < 50 && !ok; i++) { try { ok = (await fetch(`http://localhost:${port}/index.html`)).ok; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } } assert.ok(ok, '伺服器未啟動');
    const ct = async (p) => { const r = await fetch(`http://localhost:${port}${p}`); assert.equal(r.status, 200, p); return r.headers.get('content-type'); };
    assert.match(await ct('/vendor/ort/ort.wasm.min.mjs'), /^text\/javascript/); assert.equal(await ct('/vendor/ort/ort-wasm-simd-threaded.wasm'), 'application/wasm');
    assert.equal(await ct('/assets/samples/himmel-01.jpg'), 'image/jpeg'); assert.match(await ct('/models/parrot_spec.json'), /^application\/json/);
  } finally { srv.kill(); }
  assert.ok(/IMAGE_CREDITS\.md/.test(fs.readFileSync(path.join(ROOT, 'scripts/make-offline-zip.sh'), 'utf8')), '離線 ZIP 必須附 IMAGE_CREDITS.md');
});

// V3.0.5 展場離線啟動：Windows／macOS 完整模式啟動檔、Python 後備伺服器、ZIP 內容、Git 不追蹤 pyc
test('離線啟動：Windows 完整模式 .bat（CRLF、Node 優先、Python 3 後備）、macOS .command、基本教學模式說明；ZIP 包含所有啟動檔與伺服器', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const bat = rd('啟動-本機伺服器-Windows.bat');
  assert.ok(/\r\n/.test(bat) && !/[^\r]\n/.test(bat), 'Windows .bat 必須是 CRLF 換行');
  const iNode = bat.indexOf('node scripts\\serve.mjs dist 8080'), iPy = bat.indexOf('scripts\\serve.py dist 8080');
  assert.ok(iNode > 0 && iPy > iNode, 'Node.js 優先，其次 Python 3'); assert.ok(bat.includes('py -3') && bat.includes('python --version'), 'Python 3 後備（py 啟動器或 python）');
  assert.ok(bat.includes('cd /d "%~dp0"') && bat.includes('http://localhost:8080/') && bat.includes('pause'), '切換到 ZIP 資料夾、開啟本機網址、失敗時保留視窗');
  // 括號區塊內不可出現半形括號（會提早結束 if 區塊）
  for (const block of bat.split(/if %errorlevel%==0 \(/).slice(1)) { const body = block.slice(0, block.indexOf('\r\n)')); assert.ok(!/[()]/.test(body.replace(/"[^"]*"/g, '')), '.bat 的 if 區塊內有半形括號：' + body.slice(0, 60)); }
  const cmd = rd('啟動-本機伺服器.command'); assert.ok(cmd.startsWith('#!/bin/bash') && cmd.includes('node scripts/serve.mjs dist 8080') && cmd.includes('python3 scripts/serve.py dist 8080'), 'macOS 完整模式：Node 優先、Python 3 後備（使用指定 MIME 的 serve.py）');
  for (const f of ['啟動-本機伺服器.command', '啟動-macOS.command']) assert.ok(fs.statSync(path.join(ROOT, f)).mode & 0o111, f + ' 需可執行');
  assert.ok(rd('啟動-Windows.bat').includes('基本教學模式') && rd('啟動-macOS.command').includes('基本教學模式'), 'file:// 啟動檔需標示為基本教學模式');
  const zipList = rd('scripts/make-offline-zip.sh'); for (const f of ['啟動-本機伺服器-Windows.bat', '啟動-本機伺服器.command', '啟動-Windows.bat', '啟動-macOS.command', 'scripts/serve.mjs', 'scripts/serve.py', 'IMAGE_CREDITS.md']) assert.ok(zipList.includes(f), '離線 ZIP 缺少 ' + f);
  const readme = rd('README.md'); for (const k of ['完整模式', '基本教學模式', '啟動-本機伺服器-Windows.bat', '啟動-本機伺服器.command', 'scripts/serve.py', 'file://']) assert.ok(readme.includes(k), 'README 缺少離線說明：' + k);
  assert.ok(!/file:\/\/` 即可運作/.test(readme), 'README 不得再宣稱 file:// 即可完整運作');
});
test('Python 後備伺服器 scripts/serve.py：.mjs／.wasm／.jpg／.json 的 MIME 正確，只監聽本機', async () => {
  const py = cp.spawnSync('python3', ['--version']); if (py.status !== 0) return; // 沒有 Python 時略過
  const port = 20000 + Math.floor(Math.random() * 20000), srv = cp.spawn('python3', ['scripts/serve.py', '.', String(port)], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  try {
    let ok = false; for (let i = 0; i < 60 && !ok; i++) { try { ok = (await fetch(`http://127.0.0.1:${port}/index.html`)).ok; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } } assert.ok(ok, 'serve.py 未啟動');
    const ct = async (p) => { const r = await fetch(`http://127.0.0.1:${port}${p}`); assert.equal(r.status, 200, p); return r.headers.get('content-type'); };
    assert.match(await ct('/vendor/ort/ort.wasm.min.mjs'), /^text\/javascript/); assert.equal(await ct('/vendor/ort/ort-wasm-simd-threaded.wasm'), 'application/wasm');
    assert.equal(await ct('/assets/samples/himmel-01.jpg'), 'image/jpeg'); assert.equal(await ct('/models/parrot_spec.json'), 'application/json');
  } finally { srv.kill(); }
  assert.ok(fs.readFileSync(path.join(ROOT, 'scripts/serve.py'), 'utf8').includes("('127.0.0.1', PORT)"), '只監聽本機');
});
test('Git：不追蹤 Python 位元組碼（pyc／__pycache__），且 .gitignore 已排除', () => {
  let files; try { files = cp.execSync('git ls-files', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n'); } catch (e) { return; }
  assert.deepEqual(files.filter((f) => /__pycache__|\.pyc$/.test(f)), [], '不得追蹤 pyc');
  const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8'); assert.ok(/^__pycache__\/$/m.test(gi) && /^\*\.pyc$/m.test(gi), '.gitignore 需排除 __pycache__ 與 *.pyc');
});
