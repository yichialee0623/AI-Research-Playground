"""三分類（模型②）前處理與推論的參考資料（需要 torch、torchvision、Pillow；不屬於網站執行環境）。
參考結果直接執行「訓練程式」中的 read_image／Letterbox／transforms_for（以 AST 擷取原始碼，不是重新實作），
再接上原始 PyTorch 權重，因此就是訓練時 eval 的實際流程：EXIF 轉正 → RGB → 等比例縮放（contain）＋平均色補邊 → ToTensor → Normalize。
影像皆由公式「程序化產生」（無真實照片、無私人資料），同一個公式在 tests/unit.v23.test.cjs 以 JavaScript 實作。
用法：python make_fixtures_3class.py <三分類資料夾>   （需有 parrot_classifier_3class_v1_1.py 與 parrot_resnet18_3class_best.pt）
"""
import ast, hashlib, json, os, sys
sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageOps
import torch, torch.nn as nn, torchvision
from torchvision import models, transforms
imp = sys.argv[1]; OUT = os.path.dirname(os.path.abspath(__file__))

# ---- 從訓練程式擷取實際使用的前處理程式碼 ----
src = open(os.path.join(imp, 'parrot_classifier_3class_v1_1.py'), encoding='utf-8').read(); tree = ast.parse(src); want = []
for n in tree.body:
    if isinstance(n, ast.Assign) and any(isinstance(t, (ast.Name, ast.Tuple)) and ast.unparse(t).strip('()') in ('SEED, SIZE, BATCH', 'NAMES', 'MEAN, STD') for t in n.targets): want.append(n)
    elif isinstance(n, ast.FunctionDef) and n.name in ('read_image', 'transforms_for'): want.append(n)
    elif isinstance(n, ast.ClassDef) and n.name == 'Letterbox': want.append(n)
assert len(want) == 6, [ast.unparse(w)[:30] for w in want]
ns = {'Image': Image, 'ImageOps': ImageOps, 'transforms': transforms}
exec('\n'.join(ast.get_source_segment(src, n) for n in want), ns)
SIZE, MEAN, STD, NAMES = ns['SIZE'], ns['MEAN'], ns['STD'], ns['NAMES']; PAD = tuple(round(x * 255) for x in MEAN)
assert (SIZE, NAMES) == (224, ['Himmel', 'Mochi', 'Others']) and PAD == (124, 116, 104)
tf_eval, read_image = ns['transforms_for'](False), ns['read_image']; letterbox = ns['Letterbox']()
to_t, norm = transforms.ToTensor(), transforms.Normalize(MEAN, STD)

def synth(w, h, kind, seed):          # 與 make_fixtures.py 相同
    y, x = np.mgrid[0:h, 0:w].astype(np.int32)
    if kind == 0:
        r = (x * 7 + y * 3 + seed * 11 + ((x * y) >> 4)) & 255; g = (x * 2 + y * 5 + seed * 29 + ((x ^ y) << 1)) & 255; b = (((x * y) >> 3) ^ (seed * 53 + x + y)) & 255
    else:
        r = x * 255 // max(1, w - 1); g = y * 255 // max(1, h - 1); b = 128 + ((x // 50 + y // 40) % 2) * 100
        m = ((x - w // 2).astype(np.int64) ** 2 + (y - h // 2).astype(np.int64) ** 2) < (min(w, h) // 3) ** 2
        r = np.where(m, 255 - r, r)
    return np.stack([r, g, b], axis=-1).astype(np.uint8)
sha = lambda a: hashlib.sha256(a).hexdigest()

# ---- ① 逐階段、逐位元的前處理案例（奇偶尺寸、各長寬比、放大、高解析度） ----
L = [1, 2, 7, 50, 100, 223, 224, 225, 255, 300, 333, 448, 449, 513, 777, 1000]
CASES = [(w, h) for w in L for h in L if max(w, h) / min(w, h) < 440]
for r in [1.0, 1.2, 1.5, 1.9, 2.0, 2.1, 3.0, 5.0, 10.0, 50.0, 200.0, 400.0]:
    for s in (3, 61, 224, 301, 480):
        long = int(s * r); CASES += [(s, long), (long, s)] if long < 6000 else []
CASES += [(4032, 3024), (3024, 4032), (3000, 2000), (2000, 3000), (1920, 1080), (1080, 1920), (5000, 3333), (2560, 1440), (577, 1024), (1024, 577), (576, 1024), (768, 1024), (580, 890), (800, 575)]
seen = set(); CASES = [c for c in CASES if not (c in seen or seen.add(c)) and max(c) / min(c) < 440]
cases = []
for i, (w, h) in enumerate(CASES):
    kind, seed = i % 2, 1 + (i * 7) % 61
    img = Image.fromarray(synth(w, h, kind, seed), 'RGB')
    contained = ImageOps.contain(img, (SIZE, SIZE), method=Image.Resampling.BILINEAR); canvas = letterbox(img)
    unit = to_t(canvas); t = norm(unit); assert torch.equal(t, tf_eval(img))     # 串接結果與訓練程式的 eval transform 完全相同
    cases.append({'w': w, 'h': h, 'kind': kind, 'seed': seed, 'contain': [contained.width, contained.height], 'offset': [(SIZE - contained.width) // 2, (SIZE - contained.height) // 2],
                  'resizedSha': sha(np.asarray(contained).tobytes()), 'canvasSha': sha(np.asarray(canvas).tobytes()), 'unitSha': sha(unit.numpy().tobytes()), 'tensorSha': sha(t.numpy().tobytes())})
# 退化案例：長寬比超過 448:1 時 contain 的高（或寬）會變成 0，PIL 的貼上是空操作 → 訓練程式會得到「全部補邊色」的張量。網站不複製這個行為，改為拒絕並提示。
degenerate = []
for (w, h) in [(4000, 1), (1, 4000), (1000, 2), (2000, 3), (449, 1), (1, 449)]:
    img = Image.fromarray(np.zeros((h, w, 3), np.uint8), 'RGB'); c = ImageOps.contain(img, (SIZE, SIZE), method=Image.Resampling.BILINEAR)
    cv = np.asarray(letterbox(img)); degenerate.append({'w': w, 'h': h, 'contain': [c.width, c.height], 'allPad': bool((cv == np.array(PAD, np.uint8)).all())})
    assert min(c.size) == 0 and degenerate[-1]['allPad']

# ---- ② 完整流程（檔案 → 模型）：以訓練程式的 read_image 讀檔，含 EXIF 轉正；對象是 tests/fixtures 內的程序化影像 ----
m = models.resnet18(weights=None); m.fc = nn.Linear(512, 3); m.load_state_dict(torch.load(os.path.join(imp, 'parrot_resnet18_3class_best.pt'), map_location='cpu', weights_only=True), strict=True); m.eval()
def run(path):
    img = read_image({'path': path}); x = tf_eval(img).unsqueeze(0)
    with torch.no_grad(): lg = m(x)[0]
    p = torch.softmax(lg, 0)
    return {'size': [img.width, img.height], 'tensorSha': sha(x.numpy().tobytes()), 'logits': [float(v) for v in lg], 'probabilities': {NAMES[i]: float(p[i]) for i in range(3)}, 'predicted': NAMES[int(p.argmax())]}
for name, (w, h, kind, seed) in {'synth_wide.png': (900, 300, 1, 41), 'synth_tall.png': (300, 900, 1, 42), 'synth_tiny.png': (60, 40, 1, 43)}.items():
    Image.fromarray(synth(w, h, kind, seed), 'RGB').save(os.path.join(OUT, name))
files = ['synth_landscape.png', 'synth_portrait.png', 'synth_square.png', 'synth_wide.png', 'synth_tall.png', 'synth_tiny.png', 'synth_exif6.jpg', 'synth_noexif_420.jpg', 'synth_444.jpg'] + ['exif_o%d.jpg' % o for o in range(1, 9)]
refs = {f: run(os.path.join(OUT, f)) for f in files}
for o in range(2, 9): assert refs['exif_o%d.jpg' % o]['size'] in ([96, 64], [64, 96]), refs['exif_o%d.jpg' % o]['size']
json.dump({'torch': torch.__version__, 'torchvision': torchvision.__version__, 'pillow': __import__('PIL').__version__, 'classes': NAMES, 'pad': list(PAD), 'cases': cases, 'degenerate': degenerate},
          open(os.path.join(OUT, 'preprocess3_ref.json'), 'w'), separators=(',', ':'))
json.dump({'classes': NAMES, 'images': refs}, open(os.path.join(OUT, 'parrot3_ref.json'), 'w'), indent=1, ensure_ascii=False)
print('ok', len(cases), 'preprocess cases;', len(degenerate), 'degenerate;', len(refs), 'model refs')
for f in ('synth_landscape.png', 'synth_wide.png', 'synth_tall.png', 'synth_tiny.png', 'exif_o6.jpg'): print(' ', f, refs[f]['size'], refs[f]['predicted'], [round(v, 4) for v in refs[f]['probabilities'].values()])
