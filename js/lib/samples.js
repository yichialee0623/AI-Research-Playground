/* 公開範例照片：清單驗證與影像中繼資料檢查（純函式；瀏覽器、建置腳本與單元測試共用）。
 * 清單位置：assets/samples/manifest.json。只有研究者明確授權公開的照片才會被接受。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Samples = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** 類別（顯示順序）。kind：target＝目標個體；multi＝兩隻同框；outside＝不是 Himmel／Mochi（用於展示封閉集合分類的限制） */
  var CATEGORIES = [
    { id: 'himmel', label: 'Himmel', kind: 'target', note: '' },
    { id: 'mochi', label: 'Mochi', kind: 'target', note: '' },
    { id: 'both', label: 'Himmel 與 Mochi 同框', kind: 'multi', note: '畫面中同時有 Himmel 與 Mochi，但分類模型一次只輸出一個整張影像的答案。' },
    { id: 'unknown-budgie', label: '陌生虎皮鸚鵡', kind: 'outside', note: '這隻不是 Himmel 也不是 Mochi，而且模型只有 Himmel 與 Mochi 兩個輸出，沒有「陌生鸚鵡」這個類別。' },
    { id: 'other-bird', label: '其他鳥類', kind: 'outside', note: '這不是虎皮鸚鵡。' },
    { id: 'empty-cage', label: '空鳥籠', kind: 'outside', note: '畫面中沒有鳥。' },
    { id: 'non-bird', label: '非鳥類物品', kind: 'outside', note: '這不是真正的鳥（可能是動物、物品或仿鳥玩偶）。' }
  ];
  var BY_ID = {}; CATEGORIES.forEach(function (c) { BY_ID[c.id] = c; });
  /** 允許的授權：CC0、CC BY（任何版本）、CC BY-SA（任何版本）、公有領域。其餘（含 NC／ND）一律不接受。 */
  var LICENSE_RE = /^(CC0( 1\.0)?|CC BY \d\.\d|CC BY-SA \d\.\d|Public domain)$/;
  function str(x) { return typeof x === 'string' && x.trim() ? x.trim() : null; }
  function https(x) { return typeof x === 'string' && /^https:\/\/[\w.-]+\/\S*$/.test(x); }
  /** 圖片來源與授權資訊（credit）：作者、來源頁、授權與連結、修改紀錄 */
  function creditOf(c, bad) {
    if (c == null) return null;
    if (typeof c !== 'object') { bad.push('credit 不是物件'); return null; }
    var o = { title: str(c.title), author: str(c.author), source: c.source, license: str(c.license), licenseUrl: c.licenseUrl, changes: str(c.changes), originalSha1: str(c.originalSha1), retrieved: str(c.retrieved) };
    if (!o.title) bad.push('credit.title 缺少'); if (!o.author) bad.push('credit.author 缺少'); if (!o.changes) bad.push('credit.changes（修改紀錄）缺少');
    if (!https(o.source)) bad.push('credit.source 必須是 https 連結'); if (!https(o.licenseUrl)) bad.push('credit.licenseUrl 必須是 https 連結');
    if (!o.license || !LICENSE_RE.test(o.license)) bad.push('credit.license 只接受 CC0、CC BY、CC BY-SA、Public domain：' + c.license);
    return o;
  }
  var MAX_BYTES = 600 * 1024, MAX_EDGE = 1600, MAX_THUMB_BYTES = 60 * 1024;

  /** 驗證並整理清單；回傳 { ok, items, problems }。不合格的項目一律丟棄（瀏覽器端）／回報（建置端）。 */
  function normalize(m) {
    var problems = [], items = [], seen = {};
    if (!m || typeof m !== 'object') return { ok: false, items: [], problems: ['清單不是物件'] };
    if (!Array.isArray(m.samples)) return { ok: false, items: [], problems: ['samples 不是陣列'] };
    if (m.samples.length && m.authorized !== true) problems.push('列出了照片，但 authorized 不是 true');
    m.samples.forEach(function (s, i) {
      var tag = '第 ' + (i + 1) + ' 項' + (s && s.id ? '（' + s.id + '）' : ''), bad = [];
      if (!s || typeof s !== 'object') { problems.push(tag + '不是物件'); return; }
      if (typeof s.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(s.id)) bad.push('id 必須是小寫英數與連字號');
      else if (seen[s.id]) bad.push('id 重複'); else seen[s.id] = 1;
      if (typeof s.file !== 'string' || !/^[\w-]+\.(jpe?g|png|webp)$/i.test(s.file)) bad.push('file 檔名不合法');
      if (s.thumb != null && (typeof s.thumb !== 'string' || !/^[\w-]+\.(jpe?g|png|webp)$/i.test(s.thumb))) bad.push('thumb 檔名不合法');
      if (typeof s.authorization !== 'string' || !s.authorization.trim()) bad.push('缺少授權說明（authorization）');
      var cat = s.category == null ? null : BY_ID[s.category];
      if (s.category != null && !cat) bad.push('category 不在允許的類別內');
      var label = typeof s.label === 'string' && s.label.trim() ? s.label.trim() : (cat ? cat.label : (typeof s.id === 'string' ? s.id : null));
      var truth = typeof s.truth === 'string' && s.truth.trim() ? s.truth.trim() : (cat ? cat.label : null);
      if (cat && s.truth != null && s.truth !== cat.label) bad.push('truth 必須與類別名稱「' + cat.label + '」一致');
      var credit = creditOf(s.credit, bad);
      if (!label) bad.push('缺少 label');
      if (bad.length) { problems.push(tag + '：' + bad.join('；')); return; }
      items.push({ id: s.id, file: s.file, thumb: s.thumb || s.file, label: label, truth: truth, category: cat ? cat.id : null, kind: cat ? cat.kind : 'target', note: cat ? cat.note : '', alt: typeof s.alt === 'string' && s.alt.trim() ? s.alt.trim() : label, authorization: s.authorization.trim(), processing: str(s.processing), credit: credit });
    });
    return { ok: problems.length === 0, items: items, problems: problems };
  }

  /** 依類別順序分組（未分類者放最後） */
  function group(items) {
    var out = CATEGORIES.map(function (c) { return { id: c.id, label: c.label, kind: c.kind, items: [] }; }), rest = [];
    items.forEach(function (it) { var g = out.filter(function (x) { return x.id === it.category; })[0]; (g ? g.items : rest).push(it); });
    if (rest.length) out.push({ id: 'misc', label: '其他範例', kind: 'target', items: rest });
    return out.filter(function (g) { return g.items.length; });
  }

  /** 檢查 JPEG 是否帶有任何中繼資料區段：APP1–APP15（EXIF／XMP／GPS／ICC…）與 COM 註解。只允許 APP0（JFIF）。回傳問題列表（空＝乾淨）。 */
  function jpegMetadata(bytes) {
    var b = bytes, n = b.length, out = [];
    if (n < 4 || b[0] !== 0xFF || b[1] !== 0xD8) return ['不是 JPEG'];
    var i = 2;
    while (i + 3 < n) {
      if (b[i] !== 0xFF) return out.concat(['區段結構異常']);
      var m = b[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0xDA || m === 0xD9) break; // 影像資料開始
      var len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xE1 && m <= 0xEF) out.push('APP' + (m - 0xE0) + '（' + (m === 0xE1 ? 'EXIF／XMP／GPS' : m === 0xE2 ? 'ICC 色彩描述檔' : '應用程式中繼資料') + '）');
      else if (m === 0xFE) out.push('COM 註解');
      i += 2 + len;
    }
    return out;
  }

  /** 讀取 JPEG 尺寸（SOF） */
  function jpegSize(b) {
    var i = 2;
    while (i + 8 < b.length) {
      if (b[i] !== 0xFF) return null;
      var m = b[i + 1]; if (m === 0xFF) { i++; continue; }
      var len = (b[i + 2] << 8) | b[i + 3];
      if ((m >= 0xC0 && m <= 0xC3) || (m >= 0xC5 && m <= 0xC7) || (m >= 0xC9 && m <= 0xCB) || (m >= 0xCD && m <= 0xCF)) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      if (m === 0xDA) return null;
      i += 2 + len;
    }
    return null;
  }

  return { LICENSE_RE: LICENSE_RE, CATEGORIES: CATEGORIES, normalize: normalize, group: group, jpegMetadata: jpegMetadata, jpegSize: jpegSize, MAX_BYTES: MAX_BYTES, MAX_EDGE: MAX_EDGE, MAX_THUMB_BYTES: MAX_THUMB_BYTES };
});
