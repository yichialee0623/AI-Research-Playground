// Production build：無相依套件。把網站複製到 dist/，並產生 Service Worker 預快取清單。
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const dist = join(root, 'dist');
const INCLUDE = ['index.html', 'manifest.webmanifest', 'css', 'js', 'assets', 'models', 'vendor'];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const f of INCLUDE) cpSync(join(root, f), join(dist, f), { recursive: true });

const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    statSync(p).isDirectory() ? walk(p) : files.push(relative(dist, p).split(sep).join('/'));
  }
})(dist);

const hash = createHash('sha256');
for (const f of files.sort()) hash.update(f).update(readFileSync(join(dist, f)));
const build = hash.digest('hex').slice(0, 10);

// 模型與推論引擎（vendor/ort）完全不預先快取：使用者按下「執行真實推論」才下載，由 Service Worker 於執行期快取
const assets = ['./', ...files.filter((f) => !/\.(onnx|wasm)$/.test(f) && !/^vendor\//.test(f) && !/^models\/hier\//.test(f) && !/^assets\/samples\/(?!manifest\.json$)/.test(f)).map((f) => './' + f)];
const sw = readFileSync(join(root, 'sw.js'), 'utf8').replaceAll('__BUILD__', build).replaceAll('__ASSETS__', JSON.stringify(assets, null, 2));
writeFileSync(join(dist, 'sw.js'), sw);

// 安全與隱私檢查：dist 不得含未授權的模型權重、機密檔案或任何影像照片
import { createHash as _h } from 'node:crypto';
// 公開的模型只有「規格檔列出、且 SHA-256 與規格檔一致」的 ONNX（模型①二分類、模型②三分類）；其他任何權重一律使建置失敗
const SPECS = ['models/parrot_spec.json', 'models/parrot3_spec.json'].map((f) => JSON.parse(readFileSync(join(dist, f), 'utf8')));
const ALLOWED_MODELS = new Map(SPECS.map((sp) => ['models/' + sp.onnx.file, sp.onnx.sha256]));
const badModel = files.filter((f) => /\.(pt|pth|h5|keras|onnx|ckpt|safetensors|env|pem|key)$/i.test(f) && !ALLOWED_MODELS.has(f));
const modelMismatch = [...ALLOWED_MODELS].filter(([f, sha]) => !files.includes(f) || _h('sha256').update(readFileSync(join(dist, f))).digest('hex') !== sha).map(([f]) => f);
// 模型④（階層式）的分片：models/hier/ 底下只允許規格檔 parrot_hier_spec.json 列出的分片，且每片與合併後的 SHA-256 都必須相符
const hierSpec = JSON.parse(readFileSync(join(dist, 'models/parrot_hier_spec.json'), 'utf8')), hierOK = new Set(), hierProblems = [];
for (const [id, m] of Object.entries(hierSpec.models)) {
  const h = _h('sha256'); let n = 0;
  for (const sh of m.onnx.shards) {
    const rel = 'models/' + sh.file; hierOK.add(rel);
    if (!files.includes(rel)) { hierProblems.push(id + ' 缺少分片 ' + rel); continue; }
    const b = readFileSync(join(dist, rel)); h.update(b); n += b.length;
    if (b.length !== sh.bytes || _h('sha256').update(b).digest('hex') !== sh.sha256) hierProblems.push(rel + ' 與規格檔的大小或 SHA-256 不符');
    if (b.length > 25 * 1024 * 1024) hierProblems.push(rel + ' 超過 25 MiB');
  }
  if (n !== m.onnx.bytes || h.digest('hex') !== m.onnx.sha256) hierProblems.push(id + ' 合併後的大小或 SHA-256 與規格檔不符');
}
for (const f of files.filter((x) => /^models\/hier\//.test(x))) if (!hierOK.has(f)) hierProblems.push(f + ' 沒有列在 parrot_hier_spec.json（未授權的檔案不得進入網站）');
if (hierProblems.length) { console.error('✖ 模型④分片檢查失敗：\n  - ' + hierProblems.join('\n  - ')); process.exit(1); }
// 影像白名單：只允許網站圖示與 QR Code；任何照片（jpg/png/heic…）都會使建置失敗
// 例外：assets/samples/ 的公開範例照片——只有清單 authorized === true、逐張註明授權、且影像不含任何中繼資料時才允許（目前清單為空＝沒有任何照片）
import { createRequire as _req } from 'node:module';
const Samples = _req(import.meta.url)(join(root, 'js/lib/samples.js'));
const sm = JSON.parse(readFileSync(join(dist, 'assets/samples/manifest.json'), 'utf8'));
const sNorm = Samples.normalize(sm), sampleProblems = [...sNorm.problems];
const sampleOK = new Set();
for (const it of sNorm.items) {
  for (const [kind, f] of [['照片', it.file], ['縮圖', it.thumb]]) {
    const rel = 'assets/samples/' + f; sampleOK.add(rel);
    if (!files.includes(rel)) { sampleProblems.push(it.id + ' 的' + kind + '不存在：' + rel); continue; }
    if (!/\.jpe?g$/i.test(f)) { sampleProblems.push(rel + '：建置只接受 JPEG（以便檢查中繼資料）'); continue; }
    const bytes = readFileSync(join(dist, rel)), meta = Samples.jpegMetadata(bytes), sz = Samples.jpegSize(bytes);
    if (meta.length) sampleProblems.push(rel + ' 含中繼資料（隱私）：' + meta.join('、') + '。請用 scripts/prepare-sample.py 處理');
    if (!sz || Math.max(sz.w, sz.h) > Samples.MAX_EDGE) sampleProblems.push(rel + ' 尺寸過大或無法讀取（上限 ' + Samples.MAX_EDGE + 'px）');
    if (bytes.length > (kind === '縮圖' ? Samples.MAX_THUMB_BYTES : Samples.MAX_BYTES)) sampleProblems.push(rel + ' 檔案過大：' + bytes.length + ' bytes');
  }
}
for (const f of files.filter((x) => /^assets\/samples\//.test(x) && x !== 'assets/samples/manifest.json')) if (!sampleOK.has(f)) sampleProblems.push(f + ' 沒有列在清單中（未授權的檔案不得進入網站）');
if (sampleProblems.length) { console.error('✖ 公開範例照片檢查失敗：\n  - ' + sampleProblems.join('\n  - ')); process.exit(1); }
const badImg = files.filter((f) => /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i.test(f) && !/^assets\/qr\//.test(f) && !sampleOK.has(f));
if (badModel.length || badImg.length || modelMismatch.length) {
  if (badModel.length) console.error('✖ 發現不應公開的檔案：', badModel);
  if (badImg.length) console.error('✖ 發現不允許的影像檔（隱私保護：網站不得包含任何照片）：', badImg);
  if (modelMismatch.length) console.error('✖ ONNX 不存在或與規格檔的 SHA-256 不一致：', modelMismatch);
  process.exit(1);
}
console.log(`✔ build ${build}：${files.length + 1} 個檔案 → dist/（預先快取 ${assets.length} 個；兩個 ONNX 與模型④ ${hierOK.size} 個分片的 SHA-256 皆已驗證）`);
