"""模型④（階層式）PyTorch 參考資料：對「網站已授權的 21 張公開範例照片」與程序化合成影像，用訓練程式實際的 eval 流程算出
五個 logits、六類路徑機率與最終預測，供 tests/hier.cjs 與瀏覽器中的 ONNX Runtime Web 結果比對。需要 torch、torchvision、onnxruntime（不屬於網站執行環境）。
流程完全取自訓練程式（以 AST 擷取，不是重新實作）：ImageOps.exif_transpose → RGB → Letterbox(224)（contain BILINEAR＋(124,116,104) 補邊）→ ToTensor → Normalize。
用法：python make_fixtures_hier.py <hier 匯入資料夾> <onnx_export 資料夾>
"""
import ast, glob, hashlib, json, os, sys
sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageOps
import torch, torch.nn as nn
from torchvision import models, transforms
import onnxruntime as ort
imp, onx = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
src = open(os.path.join(imp, 'source/parrot_classifier_hierarchical_v1.py'), encoding='utf-8').read(); tree = ast.parse(src); want = []
for n in tree.body:
    if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id in ('LEAVES', 'STAGES', 'MEAN', 'STD') for t in n.targets): want.append(n)
    elif isinstance(n, ast.FunctionDef) and n.name in ('transform', 'leaf_probs'): want.append(n)
    elif isinstance(n, ast.ClassDef) and n.name in ('Letterbox', 'HierarchicalCNN'): want.append(n)
ns = dict(Image=Image, ImageOps=ImageOps, transforms=transforms, nn=nn, models=models, torch=torch)
exec('\n'.join(ast.get_source_segment(src, n) for n in want), ns)
LEAVES, STAGES, tf = ns['LEAVES'], ns['STAGES'], ns['transform'](False)
THREE = [0, 1, 2, 2, 2, 2]
sha = lambda b: hashlib.sha256(b).hexdigest()

def merged_weights(name):
    parts = sorted(glob.glob(os.path.join(imp, f'parrot_{name}_hierarchical_best.pt.part*'))); p = os.path.join(onx, f'_tmp_{name}.pt')
    open(p, 'wb').write(b''.join(open(x, 'rb').read() for x in parts)); st = torch.load(p, map_location='cpu', weights_only=True); os.remove(p); return st

# ---- 影像清單：21 張公開範例照片＋程序化合成影像（含 EXIF 方向 1–8） ----
imgs = []
sm = json.load(open(os.path.join(ROOT, 'assets/samples/manifest.json'), encoding='utf-8'))
for s in sm['samples']: imgs.append(('sample:' + s['id'], os.path.join(ROOT, 'assets/samples', s['file'])))
for f in sorted(glob.glob(os.path.join(HERE, 'synth_*.jpg')) + glob.glob(os.path.join(HERE, 'synth_*.png')) + glob.glob(os.path.join(HERE, 'exif_o*.jpg'))):
    if f.endswith('_thumb.jpg'): continue
    imgs.append(('fixture:' + os.path.basename(f), f))
X, meta = [], []
for key, path in imgs:
    with Image.open(path) as im:
        try: x = tf(ImageOps.exif_transpose(im).convert('RGB'))
        except Exception as e: print('略過', key, e); continue
    X.append(x); meta.append({'key': key, 'file': os.path.relpath(path, ROOT), 'fileSha': sha(open(path, 'rb').read()), 'tensorSha': sha(x.numpy().tobytes())})
X = torch.stack(X); print(len(X), '張影像')
out = {'images': meta, 'models': {}}
for name in ('convnext_tiny', 'resnet18'):
    m = ns['HierarchicalCNN'](name, pretrained=False); m.load_state_dict(merged_weights(name), strict=True); m.eval()
    sess = ort.InferenceSession(os.path.join(onx, f'parrot_{name}_hier.onnx'), providers=['CPUExecutionProvider'])
    with torch.no_grad(): lg = torch.cat([m(X[i:i + 1]) for i in range(len(X))]).numpy()      # 一張一張算，與瀏覽器相同（batch=1）
    lo = np.concatenate([sess.run(None, {'input': X[i:i + 1].numpy()})[0] for i in range(len(X))])
    p = torch.sigmoid(torch.from_numpy(lg)); leaf = ns['leaf_probs'](p).numpy(); k = leaf.argmax(1)
    rows = []
    for i in range(len(X)):
        agg = np.array([leaf[i][0], leaf[i][1], leaf[i][2:].sum()]).argmax()
        rows.append({'logits': [float(v) for v in lg[i]], 'ortLogits': [float(v) for v in lo[i]], 'leafProbs': [float(v) for v in leaf[i]], 'leafIndex': int(k[i]), 'leaf': LEAVES[k[i]], 'three': ['Himmel', 'Mochi', 'Others'][THREE[k[i]]], 'aggregatedThreeIndex': int(agg)})
    out['models'][name] = {'rows': rows, 'maxAbsLogitDiffPyTorchVsOrt': float(np.abs(lg - lo).max()), 'leafArgmaxAgreePyTorchOrt': int((lo.shape[0] == len(X)) and sum(int(ns['leaf_probs'](torch.sigmoid(torch.from_numpy(lo[i:i+1]))).numpy().argmax() == k[i]) for i in range(len(X))))}
    print(name, 'PyTorch vs ORT 最大 logit 差', out['models'][name]['maxAbsLogitDiffPyTorchVsOrt'], '六類一致', out['models'][name]['leafArgmaxAgreePyTorchOrt'], '/', len(X)); del m, sess
out['stages'] = STAGES; out['leaves'] = LEAVES
json.dump(out, open(os.path.join(HERE, 'hier_ref.json'), 'w'), indent=1)
