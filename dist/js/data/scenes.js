/* 預設影像（皆為可替換的 SVG 示意圖，不是真實照片）與其教學模擬輸出。
 * 取得有權使用的真實照片後：把照片放進 assets/photos/，並在 PG.IMAGES 的項目加上 photo: 'assets/photos/xxx.jpg'
 * （UI 會優先顯示 photo，並自動拿掉「示意圖」標示請一併更新 placeholder: false）。 */
window.PG = window.PG || {};

(function () {
  function parrot(cx, cy, s, body, belly, opts) {
    opts = opts || {};
    var wing = opts.wing || 'rgba(0,0,0,.18)';
    return '<g transform="translate(' + cx + ' ' + cy + ') scale(' + s + ')">' +
      '<polygon points="-14,40 14,40 8,112 -8,112" fill="' + (opts.tail || body) + '"/>' +
      '<ellipse cx="0" cy="0" rx="40" ry="58" fill="' + body + '"/>' +
      '<ellipse cx="2" cy="14" rx="24" ry="38" fill="' + belly + '"/>' +
      '<ellipse cx="-22" cy="6" rx="14" ry="36" fill="' + wing + '" transform="rotate(8 -22 6)"/>' +
      '<circle cx="0" cy="-64" r="30" fill="' + (opts.head || body) + '"/>' +
      '<circle cx="-11" cy="-70" r="5.5" fill="#fff"/><circle cx="-11" cy="-70" r="2.8" fill="#111"/>' +
      '<polygon points="8,-70 30,-60 8,-52" fill="#f0a030"/>' +
      '<rect x="-52" y="102" width="104" height="7" rx="3.5" fill="#8a6b4a"/>' +
      '<path d="M-12 -86 q10 -10 22 -4" stroke="rgba(0,0,0,.25)" stroke-width="2" fill="none"/></g>';
  }
  function bg(c1, c2) {
    return '<defs><linearGradient id="bg' + c1.slice(1) + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs>' +
      '<rect width="400" height="300" fill="url(#bg' + c1.slice(1) + ')"/>';
  }
  var ROOM = bg('#eaf3fb', '#d6e4f0');
  var HIMMEL = ['#4a9be0', '#cfe8fb'], MOCHI = ['#f3dc7a', '#fff6cc'], STRANGER = ['#62bd45', '#e3f5c8'];

  var scenes = {
    himmel: ROOM + parrot(200, 150, 1, HIMMEL[0], HIMMEL[1], { head: '#e8f4ff' }),
    mochi: ROOM + parrot(200, 150, 1, MOCHI[0], MOCHI[1], { head: '#fff3b8' }),
    both: ROOM + parrot(120, 160, .82, HIMMEL[0], HIMMEL[1], { head: '#e8f4ff' }) + parrot(285, 160, .82, MOCHI[0], MOCHI[1], { head: '#fff3b8' }),
    stranger: ROOM + parrot(200, 150, 1, STRANGER[0], STRANGER[1], { head: '#f3f8c0', wing: 'rgba(20,60,0,.28)' }),
    otherbird: bg('#e8f1e4', '#cfe0c6') +
      '<g transform="translate(200 175)"><ellipse rx="52" ry="40" fill="#8b6a4f"/><ellipse cx="6" cy="10" rx="34" ry="24" fill="#d9c3a3"/>' +
      '<circle cx="-44" cy="-22" r="22" fill="#7a5a40"/><circle cx="-50" cy="-26" r="4" fill="#111"/><polygon points="-64,-22 -86,-17 -64,-12" fill="#3a3a3a"/>' +
      '<polygon points="46,-8 86,12 46,22" fill="#6b4c36"/><rect x="-60" y="38" width="120" height="7" rx="3.5" fill="#8a6b4a"/></g>',
    cat: bg('#f7ece0', '#ead8c4') +
      '<g transform="translate(200 175)"><ellipse cy="40" rx="78" ry="58" fill="#b9b3ad"/><circle cy="-30" r="52" fill="#c6c0ba"/>' +
      '<polygon points="-48,-52 -34,-100 -8,-66" fill="#c6c0ba"/><polygon points="48,-52 34,-100 8,-66" fill="#c6c0ba"/>' +
      '<polygon points="-40,-60 -33,-86 -18,-68" fill="#e8b4b4"/><polygon points="40,-60 33,-86 18,-68" fill="#e8b4b4"/>' +
      '<ellipse cx="-20" cy="-34" rx="7" ry="9" fill="#2d5a3a"/><ellipse cx="20" cy="-34" rx="7" ry="9" fill="#2d5a3a"/>' +
      '<polygon points="-5,-16 5,-16 0,-8" fill="#d77"/><path d="M-70 -16h38M-70 -6l36 6M70 -16h-38M70 -6l-36 6" stroke="#666" stroke-width="2"/></g>',
    cage: bg('#eef2f6', '#dde4ec') +
      '<rect x="95" y="40" width="210" height="210" rx="18" fill="none" stroke="#7b8794" stroke-width="5"/>' +
      [115, 140, 165, 190, 215, 240, 265, 285].map(function (x) { return '<line x1="' + x + '" y1="42" x2="' + x + '" y2="248" stroke="#9aa5b1" stroke-width="3"/>'; }).join('') +
      '<rect x="110" y="170" width="180" height="7" rx="3.5" fill="#8a6b4a"/><path d="M200 40 v-24" stroke="#7b8794" stroke-width="5"/>',
    blurry: bg('#e6edf3', '#d3dde7') +
      '<defs><filter id="blr"><feGaussianBlur stdDeviation="7"/></filter></defs>' +
      '<g filter="url(#blr)">' + parrot(205, 150, 1, '#8aa7bd', '#d8e3ec', {}) + '</g>' +
      '<g opacity=".92"><ellipse cx="150" cy="140" rx="85" ry="52" fill="#4c7a4a" transform="rotate(-18 150 140)"/><ellipse cx="130" cy="205" rx="60" ry="30" fill="#3f6b3d" transform="rotate(12 130 205)"/></g>'
  };

  function pb(cx, cy, s) { return [cx - 46 * s, cy - 96 * s, 92 * s, 214 * s]; } // parrot bounding box [x,y,w,h]

  /* 教學模擬輸出：所有數值皆為人為設定，用來示範模型「可能」出現的行為 */
  PG.IMAGES = [
    { id: 'himmel', name: 'Himmel 單獨', short: 'Himmel', target: true,
      sim: { binary: [0.93, 0.07], multi: [0.90, 0.06, 0.04], hier: [0.98, 0.95, 0.08], hier5: [0.99, 0.98, 0.97, 0.96, 0.95],
        yolo: [{ cls: 'Himmel', conf: 0.94, box: pb(200, 150, 1) }] } },
    { id: 'mochi', name: 'Mochi 單獨', short: 'Mochi', target: true,
      sim: { binary: [0.06, 0.94], multi: [0.05, 0.91, 0.04], hier: [0.98, 0.95, 0.92], hier5: [0.99, 0.98, 0.97, 0.96, 0.06],
        yolo: [{ cls: 'Mochi', conf: 0.93, box: pb(200, 150, 1) }] } },
    { id: 'both', name: 'Himmel 與 Mochi 同框', short: '同框', target: true, multiBird: true,
      sim: { binary: [0.55, 0.45], multi: [0.46, 0.41, 0.13], hier: [0.97, 0.93, 0.50], hier5: [0.98, 0.96, 0.93, 0.90, 0.52],
        yolo: [{ cls: 'Himmel', conf: 0.91, box: pb(120, 160, .82) }, { cls: 'Mochi', conf: 0.89, box: pb(285, 160, .82) }] } },
    { id: 'stranger', name: '陌生虎皮鸚鵡', short: '陌生鸚鵡', target: false,
      note: '這是別隻鸚鵡，不是 Himmel 或 Mochi。',
      sim: { binary: [0.71, 0.29], multi: [0.52, 0.21, 0.27], hier: [0.96, 0.25, 0.50], hier5: [0.97, 0.95, 0.93, 0.12, 0.50], yolo: [] } },
    { id: 'otherbird', name: '其他種類的鳥', short: '其他鳥類', target: false,
      note: '這是另一種鳥，不是虎皮鸚鵡。',
      sim: { binary: [0.62, 0.38], multi: [0.10, 0.07, 0.83], hier: [0.97, 0.06, 0.50], hier5: [0.96, 0.08, 0.50, 0.50, 0.50], yolo: [] } },
    { id: 'cat', name: '貓咪（非鳥類）', short: '貓咪', target: false,
      note: '這是貓咪，不是鳥。',
      sim: { binary: [0.81, 0.19], multi: [0.08, 0.05, 0.87], hier: [0.03, 0.50, 0.50], hier5: [0.03, 0.50, 0.50, 0.50, 0.50], yolo: [] } },
    { id: 'cage', name: '空鳥籠', short: '空鳥籠', target: false,
      note: '畫面中沒有任何鳥。',
      sim: { binary: [0.52, 0.48], multi: [0.30, 0.25, 0.45], hier: [0.08, 0.50, 0.50], hier5: [0.08, 0.50, 0.50, 0.50, 0.50], yolo: [] } },
    { id: 'blurry', name: '模糊或遮擋', short: '模糊遮擋', target: false,
      note: '影像模糊且被樹葉遮住，連人也難以判斷。',
      sim: { binary: [0.58, 0.42], multi: [0.34, 0.27, 0.39], hier: [0.60, 0.50, 0.50], hier5: [0.60, 0.55, 0.50, 0.45, 0.50], yolo: [] } }
  ].map(function (im) { im.scene = scenes[im.id]; im.placeholder = true; return im; });
})();
