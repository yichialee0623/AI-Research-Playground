/* 影像前處理（純函式，與訓練程式的 eval_tf 逐位元等價）
 *   Image.convert("RGB") → Resize(256)（PIL 雙線性，含縮小時的抗鋸齒）→ CenterCrop(224) → ToTensor → Normalize(ImageNet)
 *
 * 為什麼不用 Canvas 縮放：瀏覽器的 drawImage 縮放演算法與 PIL 不同，會改變輸入張量，實測可讓預測類別翻轉。
 * 這裡依 Pillow 的 Resample.c 實作：浮點權重 → 22 位元定點係數 → 先水平、再垂直，兩次通過之間以 uint8 四捨五入。
 * 驗證：tests/unit.v23.test.cjs 以 Python（PIL + torchvision）產生的參考雜湊比對，縮放結果與張量皆逐位元一致。
 *
 * 隱私：本檔案只處理傳入的像素陣列，不讀寫任何儲存空間、不連網。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Preprocess = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PRECISION_BITS = 32 - 8 - 2; // 與 Pillow 相同（22）

  /** Python 的 round()：四捨五入到最近的整數，剛好 .5 時取偶數（banker's rounding） */
  function pyRound(x) {
    var f = Math.floor(x), d = x - f;
    if (d < 0.5) return f; if (d > 0.5) return f + 1;
    return f % 2 === 0 ? f : f + 1;
  }

  /** torchvision Resize(short)：短邊縮放到 short，長邊 int(short * long / short_side) */
  function resizedSize(w, h, shortSide) {
    var s = Math.min(w, h), l = Math.max(w, h), nl = Math.floor(shortSide * l / s);
    return w <= h ? { w: shortSide, h: nl } : { w: nl, h: shortSide };
  }

  function bilinear(x) { x = Math.abs(x); return x < 1 ? 1 - x : 0; }

  /** Pillow precompute_coeffs（box 為整張影像）＋ normalize_coeffs_8bpc */
  function coeffs(inSize, outSize) {
    var scale = inSize / outSize, filterscale = scale < 1 ? 1 : scale, support = 1 * filterscale, ksize = Math.ceil(support) * 2 + 1, ss = 1 / filterscale;
    var bounds = new Int32Array(outSize * 2), kk = new Int32Array(outSize * ksize), tmp = new Float64Array(ksize);
    for (var xx = 0; xx < outSize; xx++) {
      var center = (xx + 0.5) * scale, ww = 0;
      var xmin = Math.trunc(center - support + 0.5); if (xmin < 0) xmin = 0;
      var xmax = Math.trunc(center + support + 0.5); if (xmax > inSize) xmax = inSize;
      xmax -= xmin;
      for (var x = 0; x < xmax; x++) { var w = bilinear((x + xmin - center + 0.5) * ss); tmp[x] = w; ww += w; }
      for (x = 0; x < xmax; x++) { if (ww !== 0) tmp[x] /= ww; var v = tmp[x]; kk[xx * ksize + x] = Math.trunc(v * (1 << PRECISION_BITS) + (v < 0 ? -0.5 : 0.5)); }
      bounds[xx * 2] = xmin; bounds[xx * 2 + 1] = xmax;
    }
    return { bounds: bounds, kk: kk, ksize: ksize };
  }

  function clip8(v) { v = Math.floor(v / (1 << PRECISION_BITS)); return v < 0 ? 0 : v > 255 ? 255 : v; } // v >> 22（v ≥ 0）

  /**
   * 縮放順序。這是 Pillow 13.0.0 src/libImaging/Resample.c（ImagingResampleInner）的原始規則，逐字對應：
   *   horizontal_first = !((in_h - out_h) > 0 && (in_h - out_h) > (in_w - out_w) * 2)
   * 即「高度的縮減量大於寬度縮減量的 2 倍」時先做垂直方向，否則先做水平方向。兩種順序因中間 uint8 四捨五入而結果不同。
   */
  function horizontalFirst(w, h, nw, nh) { return !((h - nh) > 0 && (h - nh) > (w - nw) * 2); }

  function passH(cur, cw, ch, nw) {
    var C = 3, cf = coeffs(cw, nw), out = new Uint8Array(nw * ch * C), half = 1 << (PRECISION_BITS - 1);
    for (var y = 0; y < ch; y++) for (var xx = 0; xx < nw; xx++) {
      var xmin = cf.bounds[xx * 2], n = cf.bounds[xx * 2 + 1], base = xx * cf.ksize, s0 = half, s1 = half, s2 = half;
      for (var x = 0; x < n; x++) { var k = cf.kk[base + x], p = (y * cw + xmin + x) * C; s0 += cur[p] * k; s1 += cur[p + 1] * k; s2 += cur[p + 2] * k; }
      var o = (y * nw + xx) * C; out[o] = clip8(s0); out[o + 1] = clip8(s1); out[o + 2] = clip8(s2);
    }
    return out;
  }
  function passV(cur, cw, ch, nh) {
    var C = 3, cv = coeffs(ch, nh), out = new Uint8Array(cw * nh * C), half = 1 << (PRECISION_BITS - 1);
    for (var yy = 0; yy < nh; yy++) {
      var ymin = cv.bounds[yy * 2], m = cv.bounds[yy * 2 + 1], b2 = yy * cv.ksize;
      for (var xi = 0; xi < cw; xi++) {
        var t0 = half, t1 = half, t2 = half;
        for (var j = 0; j < m; j++) { var kv = cv.kk[b2 + j], q = ((ymin + j) * cw + xi) * C; t0 += cur[q] * kv; t1 += cur[q + 1] * kv; t2 += cur[q + 2] * kv; }
        var oo = (yy * cw + xi) * C; out[oo] = clip8(t0); out[oo + 1] = clip8(t1); out[oo + 2] = clip8(t2);
      }
    }
    return out;
  }

  /** 對 interleaved 3 通道 uint8 影像做 Pillow 相同的雙線性縮放（含 Pillow 的 pass 順序） */
  function resizePIL(src, w, h, nw, nh) {
    if (nw === w && nh === h) return src.slice();
    var cur = src;
    if (horizontalFirst(w, h, nw, nh)) { if (nw !== w) cur = passH(cur, w, h, nw); if (nh !== h) cur = passV(cur, nw, h, nh); }
    else { if (nh !== h) cur = passV(cur, w, h, nh); if (nw !== w) cur = passH(cur, w, nh, nw); }
    return cur;
  }

  /** CenterCrop（torchvision：int(round((h - size) / 2.0))） */
  function centerCrop(src, w, h, size) {
    var top = pyRound((h - size) / 2), left = pyRound((w - size) / 2), C = 3, out = new Uint8Array(size * size * C);
    for (var y = 0; y < size; y++) out.set(src.subarray(((top + y) * w + left) * C, ((top + y) * w + left + size) * C), y * size * C);
    return out;
  }

  /** ToTensor：HWC uint8 → CHW float32（÷255） */
  function toUnitTensor(rgb, size) {
    var f = Math.fround, plane = size * size, t = new Float32Array(3 * plane);
    for (var c = 0; c < 3; c++) for (var i = 0; i < plane; i++) t[c * plane + i] = f(rgb[i * 3 + c] / 255);
    return t;
  }
  /** Normalize：(x − mean) / std，運算順序與 torch 相同（每一步都取 float32） */
  function normalize(t, size, mean, std) {
    var f = Math.fround, plane = size * size, out = new Float32Array(t.length);
    for (var c = 0; c < 3; c++) { var m = f(mean[c]), s = f(std[c]); for (var i = 0; i < plane; i++) out[c * plane + i] = f(f(t[c * plane + i] - m) / s); }
    return out;
  }
  function toTensor(rgb, size, mean, std) { return normalize(toUnitTensor(rgb, size), size, mean, std); }

  /** RGBA（Canvas getImageData）→ RGB；與 PIL convert("RGB") 相同，直接捨棄 alpha */
  function rgbaToRgb(rgba, w, h) {
    var out = new Uint8Array(w * h * 3);
    for (var i = 0, j = 0; i < w * h * 4; i += 4, j += 3) { out[j] = rgba[i]; out[j + 1] = rgba[i + 1]; out[j + 2] = rgba[i + 2]; }
    return out;
  }

  /** 完整前處理。spec 為 models/parrot_spec.json 的 preprocess 區塊。回傳 { tensor, resized, steps } */
  function preprocessRGB(rgb, w, h, spec) {
    var sz = resizedSize(w, h, spec.resizeShortSide), resized = resizePIL(rgb, w, h, sz.w, sz.h), crop = centerCrop(resized, sz.w, sz.h, spec.centerCrop);
    return { tensor: toTensor(crop, spec.centerCrop, spec.mean, spec.std), resized: { w: sz.w, h: sz.h, data: resized }, crop: crop };
  }

  /* ---------- 三分類（模型②）：等比例縮放＋補邊（訓練程式的 Letterbox），與二分類的 Resize(256)＋CenterCrop(224) 不同 ----------
   *   read_image：ImageOps.exif_transpose → convert("RGB")
   *   Letterbox ：ImageOps.contain(image, (224, 224), BILINEAR) → 貼在 224×224、以 ImageNet 平均色（124,116,104）填滿的畫布正中央
   *   之後 ToTensor → Normalize（與二分類相同）。縮放沿用上面逐位元對齊 Pillow 的 resizePIL。 */

  /** Pillow ImageOps.contain(image, (size, size)) 的輸出尺寸（與 Pillow 13 原始碼相同的運算順序，round 為 banker's rounding） */
  function containSize(w, h, size) {
    var nw = size, nh = size, im = w / h;                       // 目標為正方形：dest_ratio = 1
    if (im !== 1) {
      if (im > 1) { var th = pyRound(h / w * size); if (th !== size) nh = th; }
      else { var tw = pyRound(w / h * size); if (tw !== size) nw = tw; }
    }
    return { w: nw, h: nh };
  }

  /** Letterbox：回傳 { canvas, resized:{w,h,data}, offset:{x,y} }。
   *  長寬比超過約 448:1 時 Pillow 的 contain 會得到 0 像素的邊，貼上變成空操作（訓練程式會得到「整張都是補邊色」的畫面，沒有意義）；
   *  這種影像本網站不處理，回傳 null，由介面提示使用者。 */
  function letterbox(rgb, w, h, size, pad) {
    var sz = containSize(w, h, size); if (sz.w < 1 || sz.h < 1) return null;
    var resized = resizePIL(rgb, w, h, sz.w, sz.h), C = 3, canvas = new Uint8Array(size * size * C);
    for (var i = 0; i < size * size; i++) { canvas[i * C] = pad[0]; canvas[i * C + 1] = pad[1]; canvas[i * C + 2] = pad[2]; }
    var ox = Math.floor((size - sz.w) / 2), oy = Math.floor((size - sz.h) / 2);
    for (var y = 0; y < sz.h; y++) canvas.set(resized.subarray(y * sz.w * C, (y + 1) * sz.w * C), ((oy + y) * size + ox) * C);
    return { canvas: canvas, resized: { w: sz.w, h: sz.h, data: resized }, offset: { x: ox, y: oy } };
  }

  /** 三分類的完整前處理。pp 為 models/parrot3_spec.json 的 preprocess 區塊。長寬比過於極端時回傳 null。 */
  function preprocessLetterbox(rgb, w, h, pp) {
    var lb = letterbox(rgb, w, h, pp.size, pp.padColor); if (!lb) return null;
    return { tensor: toTensor(lb.canvas, pp.size, pp.mean, pp.std), resized: lb.resized, crop: lb.canvas, offset: lb.offset };
  }

  /** 套用 EXIF 方向（PIL ImageOps.exif_transpose 的轉置定義）：輸入為檔案內儲存方向的 RGBA（w×h），回傳顯示方向的 RGBA 與新尺寸。
   *  只在瀏覽器沒有自動套用 EXIF 時才需要（極少數舊瀏覽器）；現代瀏覽器解碼時已經套用。 */
  function applyExifOrientation(rgba, w, h, o) {
    if (!(o >= 2 && o <= 8)) return { data: rgba, w: w, h: h };
    var swap = o >= 5, W = swap ? h : w, H = swap ? w : h, out = new Uint8ClampedArray(W * H * 4);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var sx, sy;
      switch (o) {
        case 2: sx = w - 1 - x; sy = y; break;               // FLIP_LEFT_RIGHT
        case 3: sx = w - 1 - x; sy = h - 1 - y; break;       // ROTATE_180
        case 4: sx = x; sy = h - 1 - y; break;               // FLIP_TOP_BOTTOM
        case 5: sx = y; sy = x; break;                       // TRANSPOSE
        case 6: sx = y; sy = h - 1 - x; break;               // ROTATE_270
        case 7: sx = w - 1 - y; sy = h - 1 - x; break;       // TRANSVERSE
        default: sx = w - 1 - y; sy = x; break;              // 8：ROTATE_90
      }
      var si = (sy * w + sx) * 4, di = (y * W + x) * 4; out[di] = rgba[si]; out[di + 1] = rgba[si + 1]; out[di + 2] = rgba[si + 2]; out[di + 3] = rgba[si + 3];
    }
    return { data: out, w: W, h: H };
  }

  /* ---------- EXIF 方向：訓練時的 PIL 不套用 EXIF，因此推論也必須使用「檔案內儲存的原始像素方向」 ---------- */

  /** 讀取 JPEG 的 EXIF 方向（1–8）；不是 JPEG、沒有 EXIF 或資料不合法時回傳 1。只做邊界檢查過的讀取，不會拋出例外。 */
  function jpegOrientation(b) {
    try {
      if (!b || b.length < 12 || b[0] !== 0xFF || b[1] !== 0xD8) return 1;
      var i = 2;
      while (i + 4 <= b.length) {
        if (b[i] !== 0xFF) { i++; continue; }
        var m = b[i + 1];
        if (m === 0xFF) { i++; continue; }
        if (m === 0xD8 || (m >= 0xD0 && m <= 0xD7) || m === 0x01) { i += 2; continue; }
        if (m === 0xDA || m === 0xD9) break;
        var len = (b[i + 2] << 8) | b[i + 3], end = Math.min(b.length, i + 2 + len);
        if (m === 0xE1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66 && b[i + 8] === 0 && b[i + 9] === 0) return readTiffOrientation(b, i + 10, end);
        i += 2 + len;
      }
    } catch (e) { /* 損毀的檔案：視為沒有方向資訊 */ }
    return 1;
  }
  function readTiffOrientation(b, t, end) {
    var le = b[t] === 0x49 && b[t + 1] === 0x49, be = b[t] === 0x4D && b[t + 1] === 0x4D; if (!le && !be) return 1;
    var u16 = function (o) { return o + 2 > end ? -1 : (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]); };
    var u32 = function (o) { return o + 4 > end ? -1 : (le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0); };
    if (u16(t + 2) !== 0x002A) return 1;
    var ifd = t + u32(t + 4), n = u16(ifd); if (n < 0 || n > 512) return 1;
    for (var k = 0; k < n; k++) {
      var e = ifd + 2 + k * 12;
      if (u16(e) === 0x0112 && u16(e + 2) === 3) { var v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
    }
    return 1;
  }

  /**
   * 瀏覽器若在解碼時已套用 EXIF 旋轉，這裡把它「精確還原」成檔案內儲存的原始方向（純像素搬移，無損）。
   * o 為 EXIF 方向 1–8；輸入為顯示方向的 RGBA（w×h），回傳原始方向的 RGBA 與新尺寸。
   */
  function undoExifOrientation(rgba, w, h, o) {
    if (!(o >= 2 && o <= 8)) return { data: rgba, w: w, h: h };
    var swap = o >= 5, W = swap ? h : w, H = swap ? w : h, out = new Uint8ClampedArray(W * H * 4);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var sx, sy;
      switch (o) {
        case 2: sx = w - 1 - x; sy = y; break;
        case 3: sx = w - 1 - x; sy = h - 1 - y; break;
        case 4: sx = x; sy = h - 1 - y; break;
        case 5: sx = y; sy = x; break;
        case 6: sx = w - 1 - y; sy = x; break;
        case 7: sx = w - 1 - y; sy = h - 1 - x; break;
        default: sx = y; sy = h - 1 - x; break; // 8
      }
      var si = (sy * w + sx) * 4, di = (y * W + x) * 4; out[di] = rgba[si]; out[di + 1] = rgba[si + 1]; out[di + 2] = rgba[si + 2]; out[di + 3] = rgba[si + 3];
    }
    return { data: out, w: W, h: H };
  }

  function softmax(logits) {
    var m = Math.max.apply(null, logits), e = logits.map(function (v) { return Math.exp(v - m); }), s = e.reduce(function (a, b) { return a + b; }, 0);
    return e.map(function (v) { return v / s; });
  }

  return { containSize: containSize, letterbox: letterbox, preprocessLetterbox: preprocessLetterbox, applyExifOrientation: applyExifOrientation, jpegOrientation: jpegOrientation, undoExifOrientation: undoExifOrientation, horizontalFirst: horizontalFirst, toUnitTensor: toUnitTensor, normalize: normalize, pyRound: pyRound, resizedSize: resizedSize, resizePIL: resizePIL, centerCrop: centerCrop, toTensor: toTensor, rgbaToRgb: rgbaToRgb, preprocessRGB: preprocessRGB, softmax: softmax };
});
