// 把 export_hier_onnx.py 產生的 FP32 ONNX 無損切成 ≤25 MiB 分片，並產生 models/parrot_hier_spec.json（模型④的唯一規格來源）。
// 用法：node scripts/hier/make-hier-manifest.mjs <onnx_export 資料夾>
// 分片只是把原始位元組依序切開（不轉換、不壓縮、不量化）；瀏覽器依序合併後與「合併後 SHA-256」比對，數值與原 ONNX 完全相同。
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const root = new URL('../..', import.meta.url).pathname;
const src = process.argv[2]; if (!src) { console.error('用法：node make-hier-manifest.mjs <onnx_export>'); process.exit(1); }
const rep = JSON.parse(readFileSync(join(src, 'export_report.json'), 'utf8'));
const SHARD = 25 * 1024 * 1024;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const WEIGHTS = { // 先前整理階段已驗證的 PyTorch 原始權重（不在 repository，只記錄雜湊供追溯）
  convnext_tiny: { bytes: 111354627, sha256: '3a044ba98035f560bf4f3605d964e618f45d0f3ff9d439314481497ce7fd1b79', parts: 5 },
  resnet18: { bytes: 44794171, sha256: '357888c81b04ce22098db2860cf797d46558f4424ac444e2cfe77bb7794f11ba', parts: 2 },
};
const META = {
  convnext_tiny: { label: 'ConvNeXt-Tiny（預設）', role: 'default', backbone: 'torchvision ConvNeXt-Tiny（ImageNet 預訓練後微調），特徵維度 768，5 個獨立 Linear(768,1) 分類頭' },
  resnet18: { label: 'ResNet18（輕量替代／對照）', role: 'lightweight', backbone: 'torchvision ResNet18（ImageNet 預訓練後微調），特徵維度 512，5 個獨立 Linear(512,1) 分類頭' },
};
rmSync(join(root, 'models/hier'), { recursive: true, force: true });
const models = {};
for (const name of ['convnext_tiny', 'resnet18']) {
  const r = rep[name], buf = readFileSync(join(src, r.onnx));
  if (sha(buf) !== r.sha256 || buf.length !== r.bytes) throw new Error(name + ' ONNX 與匯出報告不符');
  const dir = join(root, 'models/hier', name); mkdirSync(dir, { recursive: true });
  const shards = [];
  for (let i = 0, o = 0; o < buf.length; i++, o += SHARD) {
    const part = buf.subarray(o, Math.min(buf.length, o + SHARD)), file = `${r.onnx}.part${String(i + 1).padStart(3, '0')}`;
    writeFileSync(join(dir, file), part); shards.push({ file: `hier/${name}/${file}`, bytes: part.length, sha256: sha(part) });
  }
  models[name] = { ...META[name], sourceWeights: { ...WEIGHTS[name], note: 'PyTorch 原始權重（分割檔合併）不在本 repository；僅公開轉換後的 ONNX 分片。' },
    onnx: { file: r.onnx, bytes: r.bytes, sha256: r.sha256, opset: r.opset, shardMaxBytes: SHARD, shardCount: shards.length, shards },
    verification: { pytorchVsOnnxRuntime: { randomInputs: r.n_random, maxAbsLogitError: r.max_abs_logit_err, meanAbsLogitError: r.mean_abs_logit_err, maxAbsLogitErrorBatch4: r.max_abs_logit_err_batch4, leafArgmaxAgree: r.leaf_argmax_agree, threeClassAgree: r.three_class_agree } } };
}
const base = JSON.parse(readFileSync(join(root, 'models/parrot3_spec.json'), 'utf8'));
const spec = {
  id: 'parrot_hierarchical', version: 'hier-v1', name: '階層式分類（Himmel／Mochi／Others，六類路徑機率）',
  defaultModel: 'convnext_tiny',
  stages: ['S1_Bird', 'S2_Parrot', 'S3_Budgerigar', 'S4_Own_Budgerigar', 'S5_Himmel'],
  stageLabels: ['是鳥', '是鸚鵡', '是虎皮鸚鵡', '是自家虎皮鸚鵡', '是 Himmel'],
  leaves: ['Himmel', 'Mochi', 'Other_Budgerigar', 'Other_Parrot', 'Other_Bird', 'Non_Bird'],
  threeClass: { labels: ['Himmel', 'Mochi', 'Others'], map: [0, 1, 2, 2, 2, 2] },
  decision: { rule: 'leaf-argmax', note: '正式分類＝六個葉節點路徑機率取 Argmax，再把後四類映射成 Others。不使用「先合併成三類分數再 Argmax」。' },
  onnx: { input: 'input', inputShape: ['batch', 3, 224, 224], output: 'logits', outputShape: ['batch', 5], activation: 'sigmoid（每個輸出各自套用，不是 Softmax）', runtime: 'onnxruntime-web 1.31.1（WASM）' },
  preprocess: base.preprocess, models,
};
writeFileSync(join(root, 'models/parrot_hier_spec.json'), JSON.stringify(spec, null, 2) + '\n');
for (const [n, m] of Object.entries(models)) console.log(n, m.onnx.bytes, 'bytes →', m.onnx.shardCount, '分片，最大', Math.max(...m.onnx.shards.map((s) => s.bytes)));
