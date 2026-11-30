// Production build：無相依套件。把網站複製到 dist/，並產生 Service Worker 預快取清單。
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const dist = join(root, 'dist');
const INCLUDE = ['index.html', 'manifest.webmanifest', 'css', 'js', 'assets'];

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

const assets = ['./', ...files.map((f) => './' + f)];
const sw = readFileSync(join(root, 'sw.js'), 'utf8').replaceAll('__BUILD__', build).replaceAll('__ASSETS__', JSON.stringify(assets, null, 2));
writeFileSync(join(dist, 'sw.js'), sw);

// 安全檢查：dist 不得含模型權重或疑似機密檔案
const bad = files.filter((f) => /\.(pt|pth|h5|keras|onnx|ckpt|safetensors|env|pem|key)$/i.test(f));
if (bad.length) { console.error('✖ 發現不應公開的檔案：', bad); process.exit(1); }
console.log(`✔ build ${build}：${files.length + 1} 個檔案 → dist/`);
