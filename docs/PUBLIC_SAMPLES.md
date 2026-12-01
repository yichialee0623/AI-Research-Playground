# 公開範例照片：提供與上架流程

Part 2「① 二元分類」的真實推論模式可以點選公開範例照片，由真實的 ResNet18 ONNX 模型在瀏覽器內推論。清單在 `assets/samples/manifest.json`，目前**沒有任何照片**。

## 規則
- 只有**研究者另外提供並授權公開**的照片才能放進來。**禁止**使用先前的 20 張私人測試照片（整理腳本會拒絕私人測試照片資料夾）。
- 公開照片必須移除 EXIF、GPS、XMP、ICC 與註解等所有中繼資料：用 `scripts/prepare-sample.py` 處理；`npm run build` 與單元測試會再檢查，只要有任何中繼資料或未列在清單的檔案，建置就失敗。
- 照片中不應有人臉、住家地址、車牌等可識別資訊（這部分需要人工確認，程式無法判斷）。

## 七種類別（顯示順序）
| 類別代碼 | 顯示名稱 | 用途 |
|---|---|---|
| `himmel` | Himmel | 目標個體 |
| `mochi` | Mochi | 目標個體 |
| `both` | Himmel 與 Mochi 同框 | 分類模型一次只輸出一個答案 |
| `unknown-budgie` | 陌生虎皮鸚鵡 | 展示封閉集合限制 |
| `other-bird` | 其他鳥類 | 展示封閉集合限制 |
| `empty-cage` | 空鳥籠 | 展示封閉集合限制 |
| `non-bird` | 非鳥類物品 | 展示封閉集合限制 |

「人工標記」是類別名稱，與模型預測分開顯示；網站不會修改模型輸出。

## 上架步驟
1. `python3 scripts/prepare-sample.py <原始照片> <類別代碼> <編號>`（編號為小寫英數與連字號，例如 `himmel-01`）。會產生 `assets/samples/<編號>.jpg`（長邊 1024）與 `<編號>-thumb.jpg`（縮圖），並印出要貼進清單的項目。
2. 編輯 `assets/samples/manifest.json`：`authorized` 改為 `true`，把項目加進 `samples`，填寫 `alt`（簡短圖片說明）與 `authorization`（授權說明與日期）。
3. `npm run build`（檢查中繼資料、尺寸、檔案大小與未列出的檔案），再執行測試。

範例：
```json
{ "id": "himmel-01", "category": "himmel", "file": "himmel-01.jpg", "thumb": "himmel-01-thumb.jpg", "alt": "Himmel 站在橫桿上", "authorization": "研究者本人拍攝並授權公開（2026-12-01）" }
```

## 第三方照片（例如 Wikimedia Commons）
- 授權只接受 CC0、CC BY、CC BY-SA、公有領域；不接受 NC／ND。逐張在檔案頁核對作者與授權。
- 清單項目必須附 `credit`：`title`、`author`、`source`（https 檔案頁）、`license`（例如 `CC BY-SA 4.0`）、`licenseUrl`、`changes`（修改紀錄）、`originalSha1`（原始檔 SHA-1）、`retrieved`（取得日期）。
- 處理後執行 `node scripts/make-credits.cjs` 更新 `IMAGE_CREDITS.md`（單元測試會檢查同步）。
- 下載時請遵守來源網站的流量限制與使用規範；被回 HTTP 429 時不要用其他方式規避。
