#!/usr/bin/env python3
"""模型②（三分類）在 21 張公開範例照片上的 PyTorch 參考結果（執行訓練程式實際的 read_image＋eval transform，含 EXIF 轉正與 letterbox），
產生 docs/SAMPLE_INFERENCE_RESULTS_3CLASS.json（完整精度，供瀏覽器端測試逐張比對）與 .md。
用法：python3 scripts/make-sample-results-3class.py <三分類資料夾>（需 parrot_classifier_3class_v1_1.py 與 parrot_resnet18_3class_best.pt；權重不在 repository）
只使用 assets/samples 的公開範例照片；這些結果是單張結果，不是準確率。"""
import ast, json, os, sys
sys.dont_write_bytecode = True
import torch, torch.nn as nn
from PIL import Image, ImageOps
from torchvision import models, transforms
imp = sys.argv[1]; root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(imp, 'parrot_classifier_3class_v1_1.py'), encoding='utf-8').read(); want = []
for n in ast.parse(src).body:
    if isinstance(n, ast.Assign) and any(ast.unparse(t).strip('()') in ('SEED, SIZE, BATCH', 'NAMES', 'MEAN, STD') for t in n.targets): want.append(n)
    elif isinstance(n, ast.FunctionDef) and n.name in ('read_image', 'transforms_for'): want.append(n)
    elif isinstance(n, ast.ClassDef) and n.name == 'Letterbox': want.append(n)
assert len(want) == 6
ns = {'Image': Image, 'ImageOps': ImageOps, 'transforms': transforms}; exec('\n'.join(ast.get_source_segment(src, n) for n in want), ns)
NAMES, tf, read_image = ns['NAMES'], ns['transforms_for'](False), ns['read_image']
m = models.resnet18(weights=None); m.fc = nn.Linear(512, 3); m.load_state_dict(torch.load(os.path.join(imp, 'parrot_resnet18_3class_best.pt'), map_location='cpu', weights_only=True), strict=True); m.eval()
man = json.load(open(os.path.join(root, 'assets/samples/manifest.json'))); cats = {c['id']: c['label'] for c in json.load(open(os.path.join(root, 'assets/samples/manifest.json')))['samples'][:0]} or {}
LABEL = {'himmel': 'Himmel', 'mochi': 'Mochi', 'both': 'Himmel 與 Mochi 同框', 'unknown-budgie': '陌生虎皮鸚鵡', 'other-bird': '其他鳥類', 'empty-cage': '空鳥籠', 'non-bird': '非鳥類物品'}
out = []
for s in man['samples']:
    x = tf(read_image({'path': os.path.join(root, 'assets/samples', s['file'])})).unsqueeze(0)
    with torch.no_grad(): p = torch.softmax(m(x)[0], 0)
    out.append({'id': s['id'], 'category': s['category'], 'truth': LABEL[s['category']], 'alt': s['alt'], 'probs': [float(v) for v in p], 'predicted': NAMES[int(p.argmax())]})
json.dump({'model': 'parrot_resnet18_3class', 'classes': NAMES, 'torch': torch.__version__, 'samples': out}, open(os.path.join(root, 'docs/SAMPLE_INFERENCE_RESULTS_3CLASS.json'), 'w'), ensure_ascii=False, indent=1)
fmt = lambda v: '> 99.9%' if v >= 0.9995 else '< 0.1%' if v < 0.0005 else '%.1f%%' % (v * 100)   # 與網站相同：極端值不寫成 100.0%／0.0%
md = """# 模型②（三分類）在公開範例照片上的逐張真實推論結果

- 推論方式：Himmel／Mochi／Others ResNet18（PyTorch 原始權重，執行訓練程式實際的前處理：EXIF 轉正 → RGB → 等比例縮放＋補邊 → Normalize）。網站以 ONNX Runtime Web 在瀏覽器內推論，測試逐張與本表比對（機率差 < 1e-5）。
- 這是**單張結果，不是準確率**。這些照片有一部分與先前的私人驗證影像內容相同，不可當作新的獨立測試集；模型的正式測試成績是 50 張測試集的 94.00% Accuracy（見網站「模型效能、資料集與限制」）。
- 「人工標記」是照片內容；「模型預測」是模型在 Himmel／Mochi／Others 三個選項中取分數最高者。Others 是用特定的「其他」影像訓練的類別，不是「所有沒看過的東西」。
- 「同框」照片裡有兩隻鳥，單標籤模型只能給一個答案，結果不可靠；網站沒有修改任何機率。
- 「> 99.9%」「< 0.1%」表示非常接近但不等於 100%／0%；Softmax 分數是模型在三個選項之間的相對分數，不是絕對確定。

| 照片 | 人工標記 | Himmel | Mochi | Others | 模型預測 | 說明 |
|---|---|---:|---:|---:|---|---|
"""
for r in out: md += '| %s | %s | %s | %s | %s | %s | %s |\n' % (r['id'], r['truth'], fmt(r['probs'][0]), fmt(r['probs'][1]), fmt(r['probs'][2]), r['predicted'], r['alt'])
open(os.path.join(root, 'docs/SAMPLE_INFERENCE_RESULTS_3CLASS.md'), 'w', encoding='utf-8').write(md)
print('ok', len(out)); [print(' ', r['id'].ljust(15), r['truth'].ljust(12), [round(v, 3) for v in r['probs']], r['predicted']) for r in out]
