#!/usr/bin/env python3
"""把研究者授權公開的照片整理成可放進 assets/samples/ 的檔案：移除 EXIF／GPS／ICC／XMP／註解等所有中繼資料，並縮小尺寸。

用法：
    python3 scripts/prepare-sample.py <原始照片> <類別> <編號> [--long-edge 1024]
類別：himmel、mochi、both、unknown-budgie、other-bird、empty-cage、non-bird
輸出：assets/samples/<編號>.jpg（縮圖：<編號>-thumb.jpg），並印出要貼進 manifest.json 的項目（授權說明請由研究者填寫）。

處理：
  1. 依 EXIF 方向把影像「實際轉正」（之後不再需要 EXIF）；
  2. 有 ICC 描述檔時先轉成 sRGB；
  3. 重新編碼成 JPEG（品質 85），只保留像素：不寫入 EXIF／GPS／XMP／ICC／註解；
  4. 重新讀回輸出檔，確認沒有任何 APPn／COM 區段，否則刪除輸出並失敗。
不會修改原始照片；不會上傳任何東西。需要 Pillow（pip install pillow）。
"""
import argparse, io, json, os, sys
from PIL import Image, ImageCms, ImageOps

CATS = ['himmel', 'mochi', 'both', 'unknown-budgie', 'other-bird', 'empty-cage', 'non-bird']
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'samples')


def segments(data):
    """回傳 JPEG 內所有中繼資料區段名稱（空＝乾淨）。"""
    if data[:2] != b'\xff\xd8':
        return ['不是 JPEG']
    i, out = 2, []
    while i + 3 < len(data):
        if data[i] != 0xFF:
            return out + ['區段結構異常']
        m = data[i + 1]
        if m == 0xFF:
            i += 1
            continue
        if m in (0xDA, 0xD9):
            break
        ln = (data[i + 2] << 8) | data[i + 3]
        if 0xE1 <= m <= 0xEF or m == 0xFE:
            out.append('APP%d' % (m - 0xE0) if m != 0xFE else 'COM')
        i += 2 + ln
    return out


def clean_jpeg(img, long_edge, quality=85):
    img = ImageOps.exif_transpose(img)           # 把 EXIF 方向實際套用到像素
    icc = img.info.get('icc_profile')
    if icc:
        try:
            src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            img = ImageCms.profileToProfile(img.convert('RGB'), src, ImageCms.createProfile('sRGB'), outputMode='RGB')
        except Exception:
            img = img.convert('RGB')
    img = img.convert('RGB')
    w, h = img.size
    if max(w, h) > long_edge:
        s = long_edge / max(w, h)
        img = img.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    # 以「只含像素」的新影像輸出，確保不帶任何 info
    fresh = Image.new('RGB', img.size); fresh.paste(img)
    buf = io.BytesIO(); fresh.save(buf, 'JPEG', quality=quality, optimize=True, progressive=False, exif=b'', icc_profile=None)
    return buf.getvalue(), fresh


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src'); ap.add_argument('category', choices=CATS); ap.add_argument('id')
    ap.add_argument('--long-edge', type=int, default=1024)
    a = ap.parse_args()
    if 'private_test_images' in os.path.abspath(a.src).replace('\\', '/'):
        sys.exit('拒絕：這是私人測試照片資料夾。私人測試照片不得公開。')
    if not a.id.replace('-', '').isalnum() or a.id != a.id.lower():
        sys.exit('編號只能是小寫英數與連字號')
    img = Image.open(a.src); img.load()
    data, fresh = clean_jpeg(img, a.long_edge)
    thumb = fresh.copy(); thumb.thumbnail((240, 240), Image.LANCZOS)
    tb = io.BytesIO(); thumb.save(tb, 'JPEG', quality=80, optimize=True, exif=b'')
    for name, blob in ((a.id + '.jpg', data), (a.id + '-thumb.jpg', tb.getvalue())):
        left = segments(blob)
        if left:
            sys.exit('輸出仍含中繼資料：%s %s' % (name, left))
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, a.id + '.jpg'), 'wb').write(data); open(os.path.join(OUT, a.id + '-thumb.jpg'), 'wb').write(tb.getvalue())
    print('✔ assets/samples/%s.jpg（%d×%d，%.0f KB）與縮圖 %s-thumb.jpg（%.0f KB）；已確認沒有 EXIF／GPS／ICC／XMP／註解。' % (a.id, fresh.size[0], fresh.size[1], len(data) / 1024, a.id, len(tb.getvalue()) / 1024))
    print('請把下列項目加進 assets/samples/manifest.json 的 samples（並把 authorized 設為 true、填寫 authorization）：')
    print(json.dumps({'id': a.id, 'category': a.category, 'file': a.id + '.jpg', 'thumb': a.id + '-thumb.jpg', 'alt': '（請填寫簡短的圖片說明）', 'authorization': '（請填寫：研究者授權公開，日期）'}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
