"""階層式模型④：還原權重 → 匯出 FP32 ONNX → 驗證（可重現）。
只在非公開資料夾讀寫權重；公開 repo 只收轉換後的 ONNX 分片。不重新訓練、不量化。

用法（需 torch / torchvision / onnx / onnxruntime）：
  python scripts/hier/export_hier_onnx.py --src /home/user/parrot_model_import_hier --out /home/user/parrot_model_import_hier/onnx_export
模型架構直接用訓練程式 parrot_classifier_hierarchical_v1.py 的 HierarchicalCNN（以 AST 抽出，不執行其訓練主程式、不下載 ImageNet 權重）。
"""
import argparse, ast, glob, hashlib, json, os, sys, time
sys.dont_write_bytecode = True
import numpy as np, torch, torch.nn as nn
from torchvision import models
import onnx, onnxruntime as ort

EXPECT = {  # 先前整理階段已確認的合併後大小與 SHA-256
    'convnext_tiny': dict(bytes=111354627, sha256='3a044ba98035f560bf4f3605d964e618f45d0f3ff9d439314481497ce7fd1b79'),
    'resnet18': dict(bytes=44794171, sha256='357888c81b04ce22098db2860cf797d46558f4424ac444e2cfe77bb7794f11ba'),
}
OPSET = 17  # 與模型①②一致

def sha256(b): return hashlib.sha256(b).hexdigest()

def load_source(path):
    src = open(path, encoding='utf-8').read(); tree = ast.parse(src)
    keep = [n for n in tree.body if (isinstance(n, ast.ClassDef) and n.name == 'HierarchicalCNN')
            or (isinstance(n, ast.FunctionDef) and n.name == 'leaf_probs')
            or (isinstance(n, ast.Assign) and any(getattr(t, 'id', '') in ('LEAVES', 'STAGES') for t in n.targets))]
    ns = dict(nn=nn, models=models, torch=torch)
    exec(compile(ast.Module(body=keep, type_ignores=[]), path, 'exec'), ns)
    return ns

def merge(src_dir, name):
    parts = sorted(glob.glob(os.path.join(src_dir, f'parrot_{name}_hierarchical_best.pt.part*')))
    blob = b''.join(open(p, 'rb').read() for p in parts)
    e = EXPECT[name]
    assert len(blob) == e['bytes'], (name, len(blob)); assert sha256(blob) == e['sha256'], name
    return blob, len(parts)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--src', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--models', default='convnext_tiny,resnet18'); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    ns = load_source(os.path.join(a.src, 'source', 'parrot_classifier_hierarchical_v1.py'))
    STAGES, LEAVES = ns['STAGES'], ns['LEAVES']; assert STAGES == ['S1_Bird', 'S2_Parrot', 'S3_Budgerigar', 'S4_Own_Budgerigar', 'S5_Himmel']
    report = {}
    for name in a.models.split(','):
        blob, nparts = merge(a.src, name)
        wpath = os.path.join(a.out, f'_tmp_{name}.pt'); open(wpath, 'wb').write(blob)
        st = torch.load(wpath, map_location='cpu', weights_only=True)
        model = ns['HierarchicalCNN'](name, pretrained=False)   # 不下載 ImageNet 權重
        model.load_state_dict(st, strict=True); model.eval(); os.remove(wpath)
        path = os.path.join(a.out, f'parrot_{name}_hier.onnx')
        torch.onnx.export(model, torch.randn(1, 3, 224, 224), path, input_names=['input'], output_names=['logits'],
                          dynamic_axes={'input': {0: 'batch'}, 'logits': {0: 'batch'}}, opset_version=OPSET, dynamo=False)
        m = onnx.load(path); onnx.checker.check_model(m)
        ish = [d.dim_param or d.dim_value for d in m.graph.input[0].type.tensor_type.shape.dim]
        osh = [d.dim_param or d.dim_value for d in m.graph.output[0].type.tensor_type.shape.dim]
        assert ish[1:] == [3, 224, 224] and osh[1:] == [5], (ish, osh)
        assert not any(n.op_type == 'Softmax' for n in m.graph.node)   # 沒有 Softmax；Sigmoid 在後處理
        sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
        rng = np.random.RandomState(0); N = 200; wl = 0.0; sl = []; agree = 0; agree3 = 0
        for i in range(N):
            x = torch.from_numpy((rng.randn(1, 3, 224, 224) * (1 + (i % 3))).astype(np.float32))
            with torch.no_grad(): t = model(x).numpy()
            o = sess.run(None, {'input': x.numpy()})[0]
            d = np.abs(t - o); wl = max(wl, float(d.max())); sl.append(float(d.mean()))
            pt = ns['leaf_probs'](torch.sigmoid(torch.from_numpy(t))).numpy(); po = ns['leaf_probs'](torch.sigmoid(torch.from_numpy(o))).numpy()
            agree += int(pt.argmax() == po.argmax()); agree3 += int(min(pt.argmax(), 2) == min(po.argmax(), 2))
        # 批次 4 與每個頭獨立性（輸出順序）
        xb = torch.randn(4, 3, 224, 224)
        with torch.no_grad(): tb = model(xb).numpy()
        ob = sess.run(None, {'input': xb.numpy()})[0]
        raw = open(path, 'rb').read()
        report[name] = dict(onnx=os.path.basename(path), bytes=len(raw), sha256=sha256(raw), opset=OPSET, stages=STAGES, leaves=LEAVES,
            input_shape=ish, output_shape=osh, parts_merged=nparts, n_random=N, max_abs_logit_err=wl, mean_abs_logit_err=float(np.mean(sl)),
            max_abs_logit_err_batch4=float(np.abs(tb - ob).max()), leaf_argmax_agree=f'{agree}/{N}', three_class_agree=f'{agree3}/{N}')
        print(name, json.dumps(report[name], ensure_ascii=False)); del model, sess
    json.dump(report, open(os.path.join(a.out, 'export_report.json'), 'w'), indent=2, ensure_ascii=False)

if __name__ == '__main__': main()
