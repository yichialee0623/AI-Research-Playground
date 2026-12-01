# 圖片來源與授權（IMAGE_CREDITS）

本檔由 `assets/samples/manifest.json` 自動產生（`node scripts/make-credits.cjs`），網站的「圖片來源與授權資訊」顯示同一份資料。

## 總則
- **研究者提供的照片**由研究者本人指定並授權供本站公開示範。**第三方照片**（例如來自 Wikimedia Commons）只接受 **CC0、CC BY、CC BY-SA、公有領域**，不接受 NC（非商業）或 ND（禁止改作）授權，並須逐張附上作者、來源、授權連結與修改紀錄（清單的 credit 欄位）。
- **修改紀錄**：每張照片都經 `scripts/prepare-sample.py` 處理——依 EXIF 方向轉正、縮小至長邊 1024 px、移除 EXIF／GPS／XMP／ICC／註解等所有中繼資料、重新編碼為 JPEG（品質 85）；另產生 240 px 縮圖。本站未再裁切、調色或合成；有額外裁切的照片（empty-cage-01 裁掉下緣地板；non-bird-05、non-bird-06 由研究者在提供前裁切）逐張註明於下方「修改紀錄」；未做生成式修圖。原始私人照片從未被修改，網站只使用處理後的展示用副本。
- **第三方照片的授權條件**：CC BY-SA 的照片，處理後的版本沿用與原圖相同的 CC BY-SA 授權（ShareAlike）；CC BY 需標示作者與授權；CC0 不需標示，仍列出來源。目前沒有第三方照片（陌生虎皮鸚鵡的 Wikimedia Commons 照片尚待下載與加入）。
- 授權只涵蓋照片本身；本網站的程式碼與模型不因此改變授權條件。
- 「其他鳥類、空鳥籠、非鳥類物品」（以及未來的陌生虎皮鸚鵡）用來展示封閉集合分類的限制：它們**不是 Himmel 或 Mochi**，模型只有 Himmel 與 Mochi 兩個輸出，推論結果是模型真實的輸出，網站沒有修改。
- 部分照片與先前的私人驗證影像內容重疊，**不可當作新的獨立測試集**；範例照片的單張結果也不代表模型準確率。

## 清單（共 21 張：第三方授權照片 0 張、研究者提供 21 張）

### Himmel

- **himmel-01**（`assets/samples/himmel-01.jpg`）：Himmel 在藍色鳥籠內
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **himmel-02**（`assets/samples/himmel-02.jpg`）：Himmel 站在飼料盒邊緣
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **himmel-03**（`assets/samples/himmel-03.jpg`）：Himmel 正面近照
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **himmel-04**（`assets/samples/himmel-04.jpg`）：Himmel 側面，白色及藍色羽毛
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **himmel-05**（`assets/samples/himmel-05.jpg`）：Himmel 低頭的近照
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）

### Mochi

- **mochi-01**（`assets/samples/mochi-01.jpg`）：Mochi 在藍色鳥籠內
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **mochi-02**（`assets/samples/mochi-02.jpg`）：Mochi 站在藍色鳥籠上
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **mochi-03**（`assets/samples/mochi-03.jpg`）：Mochi 攀在藍色籠網上
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **mochi-04**（`assets/samples/mochi-04.jpg`）：Mochi 側面全身
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **mochi-05**（`assets/samples/mochi-05.jpg`）：Mochi 正面近照
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）

### Himmel 與 Mochi 同框

- **both-01**（`assets/samples/both-01.jpg`）：Himmel 與 Mochi 同框，兩隻都在畫面內
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **both-02**（`assets/samples/both-02.jpg`）：Himmel 與 Mochi 同框，Mochi 在左側部分入鏡
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）

### 其他鳥類

- **other-bird-01**（`assets/samples/other-bird-01.jpg`）：兩隻鴿子，非 Himmel 或 Mochi
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **other-bird-02**（`assets/samples/other-bird-02.jpg`）：灰色紅尾鸚鵡背面，非虎皮鸚鵡
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）

### 空鳥籠

- **empty-cage-01**（`assets/samples/empty-cage-01.jpg`）：空鳥籠，內有棲木與玩具
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：研究者提供的圖檔（577×1024）由本站依研究者指示裁切下緣的地板（577×950，保留完整鳥籠主體）後，經 prepare-sample.py 重新編碼並移除所有中繼資料；原始私人照片未被修改。

### 非鳥類物品

- **non-bird-01**（`assets/samples/non-bird-01.jpg`）：貓咪，非鳥類動物
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **non-bird-02**（`assets/samples/non-bird-02.jpg`）：月亮，非鳥類物品
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **non-bird-03**（`assets/samples/non-bird-03.jpg`）：岩石，非鳥類物品
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **non-bird-04**（`assets/samples/non-bird-04.jpg`）：積木鳥及鳥類公仔，非真實鳥類
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：經 `scripts/prepare-sample.py` 處理（轉正、長邊縮至 1024 px、移除所有中繼資料、重新編碼為 JPEG）
- **non-bird-05**（`assets/samples/non-bird-05.jpg`）：黃色羊毛氈鳥，仿生物品，不是真鳥
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：研究者提供前已裁切（避開罐身及背景文字）；本站經 prepare-sample.py 重新編碼並移除所有中繼資料，未再裁切。
- **non-bird-06**（`assets/samples/non-bird-06.jpg`）：白色羊毛氈鳥，仿生物品，不是真鳥
  - 來源：研究者另外提供並指定供本站公開示範（非第三方授權）
  - 授權說明：研究者另外提供並指定供本站公開示範（公開範例素材包，2026-12-01）；已移除 EXIF／GPS／ICC／XMP／註解。
  - 修改紀錄：研究者提供前已裁切（避開罐身及背景文字）；本站經 prepare-sample.py 重新編碼並移除所有中繼資料，未再裁切。
