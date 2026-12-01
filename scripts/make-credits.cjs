// 由 assets/samples/manifest.json 產生 IMAGE_CREDITS.md（清單是唯一的資料來源；單元測試確認兩者同步）
// 用法：node scripts/make-credits.cjs
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), S = require('../js/lib/samples.js');

function render(manifest) {
  const n = S.normalize(manifest), g = S.group(n.items), withCredit = n.items.filter((i) => i.credit);
  let md = `# 圖片來源與授權（IMAGE_CREDITS）

本檔由 \`assets/samples/manifest.json\` 自動產生（\`node scripts/make-credits.cjs\`），網站的「圖片來源與授權資訊」顯示同一份資料。

## 總則
- **研究者提供的照片**由研究者本人指定並授權供本站公開示範。**第三方照片**（例如來自 Wikimedia Commons）只接受 **CC0、CC BY、CC BY-SA、公有領域**，不接受 NC（非商業）或 ND（禁止改作）授權，並須逐張附上作者、來源、授權連結與修改紀錄（清單的 credit 欄位）。
- **修改紀錄**：每張照片都經 \`scripts/prepare-sample.py\` 處理——依 EXIF 方向轉正、縮小至長邊 1024 px、移除 EXIF／GPS／XMP／ICC／註解等所有中繼資料、重新編碼為 JPEG（品質 85）；另產生 240 px 縮圖。本站未再裁切、調色或合成；有額外裁切的照片（empty-cage-01 裁掉下緣地板；non-bird-05、non-bird-06 由研究者在提供前裁切）逐張註明於下方「修改紀錄」；未做生成式修圖。原始私人照片從未被修改，網站只使用處理後的展示用副本。
- **第三方照片的授權條件**：CC BY-SA 的照片，處理後的版本沿用與原圖相同的 CC BY-SA 授權（ShareAlike）；CC BY 需標示作者與授權；CC0 不需標示，仍列出來源。目前沒有第三方照片（陌生虎皮鸚鵡的 Wikimedia Commons 照片尚待下載與加入）。
- 授權只涵蓋照片本身；本網站的程式碼與模型不因此改變授權條件。
- 「其他鳥類、空鳥籠、非鳥類物品」（以及未來的陌生虎皮鸚鵡）用來展示封閉集合分類的限制：它們**不是 Himmel 或 Mochi**，模型只有 Himmel 與 Mochi 兩個輸出，推論結果是模型真實的輸出，網站沒有修改。
- 部分照片與先前的私人驗證影像內容重疊，**不可當作新的獨立測試集**；範例照片的單張結果也不代表模型準確率。

## 清單（共 ${n.items.length} 張：第三方授權照片 ${withCredit.length} 張、研究者提供 ${n.items.length - withCredit.length} 張）
`;
  for (const grp of g) {
    md += `\n### ${grp.label}\n\n`;
    for (const it of grp.items) {
      const c = it.credit;
      if (!c) { md += `- **${it.id}**（\`assets/samples/${it.file}\`）：${it.alt}\n  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）\n  - 授權說明：${it.authorization}\n  - 修改紀錄：${it.processing || '經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）'}\n`; continue; }
      md += `- **${it.id}**（\`assets/samples/${it.file}\`）：${it.alt}\n  - 原始檔案：[${c.title}](${c.source})\n  - 作者：${c.author}\n  - 授權：[${c.license}](${c.licenseUrl})\n  - 修改紀錄：${c.changes}\n  - 原始檔 SHA-1：\`${c.originalSha1 || '—'}\`；取得日期：${c.retrieved || '—'}\n`;
    }
  }
  return md;
}
module.exports = { render };
if (require.main === module) { fs.writeFileSync(path.join(ROOT, 'IMAGE_CREDITS.md'), render(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/samples/manifest.json'), 'utf8')))); console.log('IMAGE_CREDITS.md 已更新'); }
