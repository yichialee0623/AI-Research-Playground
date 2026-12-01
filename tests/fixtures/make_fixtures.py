"""產生前處理與推論的參考資料（需要 torch、torchvision、Pillow；不屬於網站執行環境）。
所有影像皆由公式「程序化產生」（無真實照片、無私人資料），同一個公式也在 tests/unit.v23.test.cjs 以 JavaScript 實作。
每個案例記錄「各階段」的 SHA-256：Resize、CenterCrop、ToTensor（÷255）、Normalize，供 JS 逐階段逐位元比對。
用法：python make_fixtures.py <parrot_import_dir>   （該目錄需有 infer_parrot.py 與 parrot_resnet18_best.pt）
"""
import hashlib, json, os, sys
import numpy as np
from PIL import Image
from torchvision import transforms
imp = sys.argv[1]; sys.path.insert(0, imp)
import torch, torchvision, infer_parrot as ip
OUT = os.path.dirname(os.path.abspath(__file__))

def synth(w, h, kind, seed):
    y, x = np.mgrid[0:h, 0:w].astype(np.int32)     # int32：與 JavaScript 的 32 位元整數運算一致（x*y 最大約 1.7e7）
    if kind == 0:   # 雜訊狀（高頻，強烈測試抗鋸齒與四捨五入）
        r = (x * 7 + y * 3 + seed * 11 + ((x * y) >> 4)) & 255
        g = (x * 2 + y * 5 + seed * 29 + ((x ^ y) << 1)) & 255
        b = (((x * y) >> 3) ^ (seed * 53 + x + y)) & 255
    else:           # 平滑漸層＋銳利方格＋橢圓
        r = x * 255 // max(1, w - 1); g = y * 255 // max(1, h - 1); b = 128 + ((x // 50 + y // 40) % 2) * 100
        m = ((x - w // 2).astype(np.int64) ** 2 + (y - h // 2).astype(np.int64) ** 2) < (min(w, h) // 3) ** 2
        r = np.where(m, 255 - r, r)
    return np.stack([r, g, b], axis=-1).astype(np.uint8)

sha = lambda a: hashlib.sha256(a).hexdigest()

# ---- 案例清單：奇偶尺寸格點 × 各種長寬比（直式／橫式）× 高解析度 ----
L = [255, 256, 257, 300, 333, 400, 512, 513, 640, 777, 1000]                         # 奇偶、剛好 256、略大於 256
CASES = [(w, h) for w in L for h in L]
for r in [1.0, 1.2, 1.5, 1.9, 1.99, 2.0, 2.01, 2.1, 2.5, 3.0, 4.0, 5.0, 6.0]:        # 長寬比（含 2.0 邊界）
    for s in (260, 301, 480):
        long = int(s * r); CASES += [(s, long), (long, s)]
CASES += [(4032, 3024), (3024, 4032), (3000, 2000), (2000, 3000), (1920, 1080), (1080, 1920), (4000, 300), (300, 4000), (5000, 3333), (2560, 1440), (1600, 1200), (1200, 1600)]  # 高解析度、全景
seen = set(); CASES = [c for c in CASES if not (c in seen or seen.add(c))]

rs, cr = transforms.Resize(256), transforms.CenterCrop(224)
to_t, norm = transforms.ToTensor(), transforms.Normalize(ip.MEAN, ip.STD)
cases = []
for i, (w, h) in enumerate(CASES):
    kind, seed = i % 2, 1 + (i * 7) % 61
    img = Image.fromarray(synth(w, h, kind, seed), 'RGB').convert('RGB')
    resized = rs(img); crop = cr(resized); unit = to_t(crop); t = norm(unit)
    assert unit.dtype == torch.float32 and t.dtype == torch.float32
    cases.append({'w': w, 'h': h, 'kind': kind, 'seed': seed, 'resized': [resized.width, resized.height], 'resizedSha': sha(np.asarray(resized).tobytes()),
                  'cropSha': sha(np.asarray(crop).tobytes()), 'unitSha': sha(unit.numpy().tobytes()), 'tensorSha': sha(t.numpy().tobytes())})

# ---- 任意目標尺寸的 PIL 雙線性縮放（不經 torchvision；涵蓋水平放大＋垂直縮小等混合情形）----
RESIZES = []
for (w, h, nw, nh) in [(1000, 400, 500, 100), (400, 1000, 100, 500), (640, 480, 321, 123), (333, 777, 256, 597), (777, 333, 597, 256), (900, 300, 300, 299), (300, 900, 299, 300),
                       (500, 500, 250, 125), (500, 500, 125, 250), (200, 700, 300, 350), (700, 200, 350, 300), (321, 654, 401, 99), (97, 83, 301, 197), (1024, 768, 1023, 767), (1000, 1000, 1, 1), (500, 1000, 400, 100), (800, 600, 700, 90), (640, 1200, 639, 300)]:
    img = Image.fromarray(synth(w, h, len(RESIZES) % 2, 3 + len(RESIZES)), 'RGB')
    RESIZES.append({'w': w, 'h': h, 'nw': nw, 'nh': nh, 'kind': (len(RESIZES)) % 2, 'seed': 3 + len(RESIZES), 'sha': sha(np.asarray(img.resize((nw, nh), Image.BILINEAR)).tobytes())})

# 與 eval_tf 完整串接一致（infer_parrot.preprocess）
img = Image.fromarray(synth(640, 480, 1, 10), 'RGB'); assert torch.equal(ip.preprocess(img)[0], norm(to_t(cr(rs(img)))))
json.dump({'torch': torch.__version__, 'torchvision': torchvision.__version__, 'pillow': __import__('PIL').__version__, 'cases': cases, 'resizeCases': RESIZES},
          open(os.path.join(OUT, 'preprocess_ref.json'), 'w'), separators=(',', ':'))

# e2e 用的程序化 PNG 與 PyTorch 參考機率（只是流程與一致性驗證，不代表辨識能力）
m = ip.load_model(ip.DEFAULT_WEIGHTS, torch.device('cpu')); refs = {}
for name, (w, h, kind, seed) in {'synth_landscape.png': (640, 480, 1, 21), 'synth_portrait.png': (480, 640, 1, 22), 'synth_square.png': (500, 500, 1, 23)}.items():
    img = Image.fromarray(synth(w, h, kind, seed), 'RGB'); img.save(os.path.join(OUT, name))
    r = ip.predict_tensor(m, ip.preprocess(img), torch.device('cpu')); refs[name] = {'probabilities': r['probabilities'], 'logits': r['logits'], 'predicted': r['predicted_class']}
# JPEG（含 EXIF 方向標記）：使用者照片幾乎都是 JPEG；PIL 讀取時不套用 EXIF（與訓練一致），並記錄 PIL 解碼後的 RGB 雜湊
import io
def jpeg(name, w, h, kind, seed, exif_orientation=None, subsampling=2, quality=90):
    img = Image.fromarray(synth(w, h, kind, seed), 'RGB'); ex = Image.Exif()
    if exif_orientation: ex[0x0112] = exif_orientation
    path = os.path.join(OUT, name); img.save(path, 'JPEG', quality=quality, subsampling=subsampling, exif=ex.tobytes() if exif_orientation else b'')
    back = Image.open(path); back.load(); rgb = back.convert('RGB')     # 不做 exif_transpose
    r = ip.predict_tensor(m, ip.preprocess(Image.open(path)), torch.device('cpu'))
    refs[name] = {'probabilities': r['probabilities'], 'logits': r['logits'], 'predicted': r['predicted_class'], 'decodedRgbSha': sha(np.asarray(rgb).tobytes()), 'size': [rgb.width, rgb.height], 'exifOrientation': exif_orientation}
jpeg('synth_exif6.jpg', 640, 480, 1, 31, exif_orientation=6)                 # 橫式像素＋「需旋轉 90°」標記（手機直拍常見）
jpeg('synth_noexif_420.jpg', 640, 480, 1, 32)                                 # 4:2:0（相機常見）
jpeg('synth_444.jpg', 480, 640, 1, 33, subsampling=0, quality=95)            # 4:4:4
# ---- EXIF 方向 1–8：純像素搬移的夾具（PIL 的 exif_transpose 定義）與瀏覽器 e2e 用 JPEG ----
import base64
PIL_T = {2: Image.Transpose.FLIP_LEFT_RIGHT, 3: Image.Transpose.ROTATE_180, 4: Image.Transpose.FLIP_TOP_BOTTOM, 5: Image.Transpose.TRANSPOSE, 6: Image.Transpose.ROTATE_270, 7: Image.Transpose.TRANSVERSE, 8: Image.Transpose.ROTATE_90}
raw = Image.fromarray(synth(13, 9, 0, 5), 'RGB'); exif_pure = []
for o in range(1, 9):
    disp = raw if o == 1 else raw.transpose(PIL_T[o])
    exif_pure.append({'orientation': o, 'dispW': disp.width, 'dispH': disp.height, 'dispB64': base64.b64encode(np.asarray(disp).tobytes()).decode(), 'rawSha': sha(np.asarray(raw).tobytes()), 'rawW': 13, 'rawH': 9})
exif_jpegs = []
for o in range(1, 9):
    name = 'exif_o%d.jpg' % o; jpeg(name, 96, 64, 1, 40 + o, exif_orientation=o if o > 1 else None)
    exif_jpegs.append({'name': name, 'orientation': o})
probe = io.BytesIO(); pe = Image.Exif(); pe[0x0112] = 6; Image.fromarray(synth(16, 8, 1, 7), 'RGB').save(probe, 'JPEG', quality=90, exif=pe.tobytes())   # 瀏覽器 EXIF 偵測探針（16×8，標記 6；若被套用則解碼為 8×16）
json.dump({'exifPure': exif_pure, 'exifJpegs': exif_jpegs, 'probeB64': base64.b64encode(probe.getvalue()).decode()}, open(os.path.join(OUT, 'exif_ref.json'), 'w'), separators=(',', ':'))
json.dump({'classes': ip.CLASS_NAMES, 'images': refs}, open(os.path.join(OUT, 'parrot_ref.json'), 'w'), indent=1, ensure_ascii=False)
print('ok', len(cases), 'preprocess cases;', len(RESIZES), 'resize cases;', list(refs))
