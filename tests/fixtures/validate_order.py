"""獨立驗證：Pillow 13 的雙線性縮放順序是否符合 Resample.c 的規則
   horizontal_first = !((in_h-out_h) > 0 && (in_h-out_h) > (in_w-out_w)*2)
作法：對隨機尺寸／隨機目標尺寸，以雜訊探針影像分別計算「先水平」「先垂直」，看 Image.resize 實際與哪一個一致。
用法：python validate_order.py [案例數]   （需要 Pillow、numpy）"""
import random, sys
import numpy as np
from PIL import Image
import PIL
N = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
rule = lambda w, h, nw, nh: not ((h - nh) > 0 and (h - nh) > (w - nw) * 2)
random.seed(2026); stats = {'match': 0, 'mismatch': 0, 'ambiguous(兩種順序結果相同)': 0}; bad = []
def one(w, h, nw, nh):
    rs = np.random.RandomState((w * 7919 + h * 104729 + nw * 31 + nh) & 0x7fffffff)
    img = Image.fromarray(rs.randint(0, 256, (h, w, 3), dtype=np.uint8), 'RGB')
    full = np.asarray(img.resize((nw, nh), Image.BILINEAR))
    hv = np.array_equal(full, np.asarray(img.resize((nw, h), Image.BILINEAR).resize((nw, nh), Image.BILINEAR)))
    vh = np.array_equal(full, np.asarray(img.resize((w, nh), Image.BILINEAR).resize((nw, nh), Image.BILINEAR)))
    return hv, vh
cases = []
for _ in range(N):
    kind = random.random()
    if kind < 0.35:   # Resize(256) 幾何：短邊縮到 256
        w, h = random.randint(120, 1500), random.randint(120, 1500); s = min(w, h); nl = int(256 * max(w, h) / s); nw, nh = (256, nl) if w <= h else (nl, 256)
    elif kind < 0.7:  # 任意目標（縮小／放大／混合）
        w, h = random.randint(40, 1400), random.randint(40, 1400); nw, nh = random.randint(20, 1600), random.randint(20, 1600)
    else:             # 極端長寬比
        w, h = random.randint(60, 300), random.randint(600, 1800); nw, nh = random.randint(30, 400), random.randint(30, 700)
        if random.random() < .5: w, h, nw, nh = h, w, nh, nw
    if nw == w or nh == h: continue   # 只有一個方向要縮放時沒有「順序」問題
    cases.append((w, h, nw, nh))
for (w, h, nw, nh) in cases:
    hv, vh = one(w, h, nw, nh)
    if hv and vh: stats['ambiguous(兩種順序結果相同)'] += 1; continue
    actual_h_first = hv
    if actual_h_first == rule(w, h, nw, nh): stats['match'] += 1
    else: stats['mismatch'] += 1; bad.append((w, h, nw, nh, 'actual:' + ('HV' if hv else 'VH')))
print('Pillow', PIL.__version__, '案例', len(cases), stats); print('不符合的案例:', bad[:10])
sys.exit(1 if stats['mismatch'] else 0)
