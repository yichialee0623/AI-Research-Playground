#!/usr/bin/env python3
"""把「瀏覽器真實推論」（node scripts/sample-results.cjs 產生的 docs/SAMPLE_INFERENCE_RESULTS.json）與 PyTorch 原始權重的逐張結果合併，
並產生 docs/SAMPLE_INFERENCE_RESULTS.md。用法：python3 scripts/make-sample-results.py <PyTorch 結果 JSON（infer_parrot.py --json）>
PyTorch 結果來自 infer_parrot.py（在權重所在的機器；權重不在 repository）。"""
import json, os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pt = {os.path.basename(r['image'])[:-4]: r for r in json.load(open(sys.argv[1]))}
br = json.load(open(os.path.join(root, 'docs/SAMPLE_INFERENCE_RESULTS.json')))
man = json.load(open(os.path.join(root, 'assets/samples/manifest.json'))); alt = {s['id']: s['alt'] for s in man['samples']}
names = {'himmel': 'Himmel', 'mochi': 'Mochi', 'both': 'Himmel 與 Mochi 同框', 'other-bird': '其他鳥類', 'empty-cage': '空鳥籠', 'non-bird': '非鳥類物品'}
fmt = lambda v: '> 99.9%' if v >= 99.95 else '< 0.1%' if v < 0.05 else '%.1f%%' % v  # 與網站相同：極端值不寫成 100.0%／0.0%
mx = 0; diff = 0
for b in br:
    p = pt[b['id']]['probabilities']; mx = max(mx, abs(p['Himmel'] * 100 - b['himmel'])); diff += pt[b['id']]['predicted_class'] != b['predicted']
    b['pytorch_himmel'] = round(p['Himmel'] * 100, 3); b['pytorch_pred'] = pt[b['id']]['predicted_class']
json.dump(br, open(os.path.join(root, 'docs/SAMPLE_INFERENCE_RESULTS.json'), 'w'), ensure_ascii=False, indent=1)
md = f"""# 公開範例照片：逐張真實推論結果

- 推論方式：網站實際使用的 ResNet18 ONNX（onnxruntime-web，Chromium），與 PyTorch 原始權重逐張比對：**最大差異 {mx:.3f} 個百分點（畫面四捨五入到 0.1%），{len(br)} 張預測類別{'全部一致' if diff == 0 else '有 %d 張不同' % diff}**。
- 這是**單張結果，不是準確率**。這些照片有 **部分與先前的私人驗證影像內容重疊，不可當作新的獨立測試集**；模型沒有原始獨立測試集的準確率數據。
- 「人工標記」是照片內容；「模型預測」是模型只能在 Himmel 與 Mochi 之間二選一的結果。非 Himmel／Mochi 的照片會被硬分到其中一類，這正是展示用途（封閉集合限制）。網站沒有修改任何機率。

| 照片 | 人工標記 | Himmel | Mochi | 模型預測 | 說明 |
|---|---|---:|---:|---|---|
"""
for x in br:
    md += "| %s | %s | %s | %s | %s | %s |\n" % (x['id'], names[x['category']], fmt(x['himmel']), fmt(x['mochi']), x['predicted'], alt[x['id']])
md += "\n重新產生：`npm run build && node scripts/sample-results.cjs`（瀏覽器結果），再以 `python3 scripts/make-sample-results.py <PyTorch 結果>` 合併 PyTorch 比對並產生本檔。\n"
open(os.path.join(root, 'docs/SAMPLE_INFERENCE_RESULTS.md'), 'w', encoding='utf-8').write(md)
print('最大差異(百分點)', round(mx, 3), '預測不同', diff)
