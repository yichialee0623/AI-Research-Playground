// 公開檔案稽核：node scripts/audit-public.mjs [離線ZIP …]
// 檢查 Git 追蹤檔、dist（production build）與（可選）離線 ZIP：不得含 PyTorch 權重、私人照片、manifest／逐張預測 CSV、Windows 絕對路徑、使用者名稱／信箱、金鑰，
// 並確認檔案大小符合部署限制、模型④分片 ≤25 MiB 且與規格檔一致、hier-lab.html 不在正式網站。
import { execSync, execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const root = new URL('..', import.meta.url).pathname, problems = [], notes = [];
const FORBID_EXT = /\.(pt|pth|ckpt|safetensors|h5|keras|pem|key|env)$/i;
const FORBID_NAME = /(predictions?|_manifest|data_audit|training_history|stage_metrics)\.(csv|json)$|(^|\/)private\/|photos_private|\.part\d{3}$(?<!models\/hier\/[^/]+\/[^/]+\.part\d{3})/i;
const PERSONAL = new RegExp(['iel' + 'ab', 'yichi' + 'a', 'D:\\\\\\\\2026', '\\\\bUsers\\\\\\\\'].join('|'), 'i');
const WINPATH = /\b[A-Z]:\\[A-Za-z0-9_ .&-]+\\/;
const HOMEPATH = /\/home\/(user|[a-z]+)\//;
const SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|api[_-]?key\s*[:=]\s*['"][A-Za-z0-9]{16,}/;
const TEXT = /\.(md|json|js|cjs|mjs|html|css|yml|yaml|sh|bat|command|py|webmanifest|txt|svg)$/i;
const SELF = /^(scripts\/audit-public\.mjs|tests\/unit\.(v23|hier)\.test\.cjs)$/;   // 規則本身含有樣式字串
const MAX_FILE = 50 * 1024 * 1024, SHARD_MAX = 25 * 1024 * 1024;

function scanName(name, where) {
  if (FORBID_EXT.test(name)) problems.push(`${where}：不得公開的副檔名 ${name}`);
  if (FORBID_NAME.test(name)) problems.push(`${where}：不得公開的研究／私人資料檔 ${name}`);
}
function scanText(name, buf, where) {
  if (!TEXT.test(name) || SELF.test(name) || buf.length > 5e6) return;
  const t = buf.toString('utf8').replace(/yichialee0623[.\/a-z]*\/AI-Research-Playground/g, '');   // 公開網站網址（QR Code 指向的位置）是刻意公開的
  if (PERSONAL.test(t)) problems.push(`${where}：${name} 含使用者名稱／信箱／本機路徑`);
  if (WINPATH.test(t) && !/^docs\/(HIERARCHICAL|CHANGELOG)/.test(name)) problems.push(`${where}：${name} 含 Windows 絕對路徑`);
  if (HOMEPATH.test(t)) problems.push(`${where}：${name} 含本機絕對路徑 /home/…`);
  if (SECRET.test(t)) problems.push(`${where}：${name} 疑似含金鑰`);
}

// 1. Git 追蹤檔
const tracked = execSync('git ls-files -z', { cwd: root }).toString().split('\0').filter(Boolean);
for (const f of tracked) {
  if (!existsSync(join(root, f))) continue;
  scanName(f, 'Git'); const sz = statSync(join(root, f)).size; if (sz > MAX_FILE) problems.push(`Git：${f} 太大（${(sz / 1048576).toFixed(1)} MiB，上限 50 MiB）`);
  if (/^models\/hier\/.*\.part\d{3}$/.test(f) && sz > SHARD_MAX) problems.push(`Git：分片 ${f} 超過 25 MiB`);
  scanText(f, readFileSync(join(root, f)), 'Git');
}
notes.push(`Git 追蹤 ${tracked.length} 個檔案`);

// 2. dist
if (existsSync(join(root, 'dist'))) {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const files = walk(join(root, 'dist')).map((f) => relative(join(root, 'dist'), f));
  for (const f of files) { scanName(f, 'dist'); scanText(f, readFileSync(join(root, 'dist', f)), 'dist'); }
  if (files.includes('hier-lab.html')) problems.push('dist：hier-lab.html（開發用測試頁）不得進入正式網站');
  notes.push(`dist ${files.length} 個檔案`);
}

// 3. 離線 ZIP
for (const z of process.argv.slice(2)) {
  const names = execFileSync('unzip', ['-Z1', z]).toString().split('\n').filter(Boolean), tmp = mkdtempSync(join(tmpdir(), 'audit-'));
  try {
    execFileSync('unzip', ['-q', '-o', z, '-d', tmp]);
    for (const n of names) { if (n.endsWith('/')) continue; scanName(n, 'ZIP ' + z.split('/').pop()); scanText(n, readFileSync(join(tmp, n)), 'ZIP ' + z.split('/').pop()); if (/hier-lab\.html$/.test(n)) problems.push(`ZIP：${n} 不得出現`); }
    const spec = JSON.parse(readFileSync(join(tmp, 'dist/models/parrot_hier_spec.json'), 'utf8')), have = names.filter((n) => /dist\/models\/hier\/.*\.part\d{3}$/.test(n));
    const total = Object.values(spec.models).reduce((a, m) => a + m.onnx.shardCount, 0);
    if (have.length !== 0 && have.length !== total) problems.push(`ZIP ${z}：分片數量 ${have.length} 不是 0 或 ${total}`);
    for (const m of Object.values(spec.models)) for (const s of m.onnx.shards) if (have.length) { const b = readFileSync(join(tmp, 'dist/models', s.file)); if (b.length !== s.bytes || createHash('sha256').update(b).digest('hex') !== s.sha256) problems.push(`ZIP：${s.file} 與規格檔不符`); }
    notes.push(`ZIP ${z.split('/').pop()}：${names.length} 項，${(statSync(z).size / 1048576).toFixed(1)} MiB，階層分片 ${have.length}/${total}`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
notes.forEach((n) => console.log('・' + n));
if (problems.length) { console.error('✖ 稽核發現問題：\n  - ' + problems.join('\n  - ')); process.exit(1); }
console.log('✔ 公開檔案稽核通過');
