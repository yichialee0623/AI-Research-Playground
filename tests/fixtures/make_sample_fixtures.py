#!/usr/bin/env python3
"""產生「公開範例照片」功能測試用的 7 組合成影像（程序化圖樣，不是照片，沒有任何 EXIF）。
輸出：synth_cat_<類別>.jpg（320×240）與 synth_cat_<類別>_thumb.jpg（96×72）。"""
import os
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
CATS = ['himmel', 'mochi', 'both', 'unknown_budgie', 'other_bird', 'empty_cage', 'non_bird']
for k, c in enumerate(CATS):
    im = Image.new('RGB', (320, 240)); px = im.load()
    for y in range(240):
        for x in range(320):
            px[x, y] = ((x * (k + 2) + y * 3) % 256, (y * (k + 1) * 2 + x) % 256, (x * y // (k + 3) + 40 * k) % 256)
    d = ImageDraw.Draw(im); d.ellipse((60 + 15 * k, 50, 160 + 15 * k, 190), fill=(250 - 30 * k, 200, 30 + 35 * k)); d.rectangle((200, 60 + 10 * k, 290, 120 + 10 * k), outline=(255, 255, 255), width=4)
    im.save(os.path.join(HERE, 'synth_cat_%s.jpg' % c), 'JPEG', quality=80, exif=b'')
    t = im.copy(); t.thumbnail((96, 96)); t.save(os.path.join(HERE, 'synth_cat_%s_thumb.jpg' % c), 'JPEG', quality=75, exif=b'')
print('ok')
