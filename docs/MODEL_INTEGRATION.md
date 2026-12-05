# 真實模型整合說明（Live Inference Mode）

目前網站為 **Simulation Mode｜互動教學模擬**：不載入正式研究模型權重，也不執行即時影像推論；所有互動輸出皆為預設教學數值或人工標註範例。本研究的正式模型（階層式 ConvNeXt-Tiny）已完成訓練，其成果請見 Part 1 的 Our Research。
UI 只透過 `PG.Inference.predict(modelId, input)`（`js/inference.js`）取得結果，所以接入真實模型只需實作 `LiveAdapter`，不用改動介面。

## 介面約定
| modelId | 輸入 | `data` 回傳格式 |
|---|---|---|
| `binary` | `{type:'preset'\|'upload', ...}` | `{labels:['Himmel','Mochi'], probs:[p,p]}` |
| `multi`  | 同上 | `{labels:['Himmel','Mochi','Others'], probs:[...]}` |
| `yolo`   | 同上 | `{detections:[{cls, conf, box:[x,y,w,h]}]}`（座標換算到 400×300） |
| `hier`   | 同上 | `{p1, p2, p3}`（三個分類頭的條件機率，最終四類由 `Metrics.pathProbs` 合成） |

結果需帶 `source:'live'`，UI 會據此把「教學模擬」標籤改為「真實推論」（待實作：`modelSection` 目前固定顯示教學模擬徽章，接入時請依 `res.source` 切換）。

## 預計流程
1. 取得**有權使用**的模型與照片（不要把權重或醫療影像提交到公開 repo；`.gitignore` 已擋 `.pt/.pth/.h5/.keras/.onnx`，`scripts/build.mjs` 也會在 dist 發現這些檔案時中止）。
2. 優先轉 **ONNX**（PyTorch：`torch.onnx.export`；Keras：`tf2onnx`），搭配 **onnxruntime-web**（WASM／WebGL／WebGPU）在瀏覽器推論。
3. 逐項確認並寫入 `js/data/config.js` 或新的 `js/data/modelspec.js`：
   - 輸入尺寸、RGB／BGR 順序、Normalization（mean/std 或 /255）
   - 類別索引順序、輸出格式（logits／機率）、Softmax／Sigmoid
   - YOLO：輸出張量格式、信心門檻、**NMS** 後處理、座標還原（letterbox）
4. **一致性驗證**：用 10–20 張固定影像，比對「原始框架推論」與「ONNX Runtime Web」輸出（機率差 < 1e-3、框 IoU > 0.95）。
5. **手機效能**：量測載入時間、單張延遲、記憶體；模型建議 < 30 MB（可量化 INT8）。
6. 若手機瀏覽器不堪負荷，替代方案（皆不需付費伺服器）：
   - **預先計算展示模式**：離線跑完所有展示影像，把結果存成 JSON 靜態檔（最穩、最適合展場）。
   - **現場 Python 推論後端**：展位的筆電跑 FastAPI，展示平板／手機在同一區網連線（不對外公開）。
7. 在 UI 加入「Live Inference Mode」切換（`PG.Inference.setMode('live')`，`LiveAdapter.available = true` 後才會啟用）。

## 授權與隱私
- 模型權重、研究室資料、醫療影像未經授權不得公開。
- 使用者上傳影像只在瀏覽器內處理，不送往任何伺服器。


---
## V2.3 已實作：Himmel／Mochi ResNet18（瀏覽器端 ONNX）
- 檔案：`models/parrot_resnet18.onnx`（44.7 MB）、`models/parrot_spec.json`（類別順序、前處理、SHA-256、限制）、`vendor/ort/`（onnxruntime-web 1.31.1 WASM）、`js/lib/preprocess.js`、`js/live.js`。
- 介面：`PG.Inference.predict('binary', {type:'upload', file})` 自動走 Live；其他模型與預設影像走教學模擬。
- 類別順序只讀 `parrot_spec.json` 的 `classes`；`classMapping.status` 目前為 `verified`（已依研究者在個人 Windows 電腦上的 ImageFolder class_to_idx 核實）；若改為 `unverified`，介面會顯示「類別對應暫定」提示。
- 前處理逐位元等價於訓練時的 PIL＋torchvision（原始碼規則、EXIF 還原、驗證方式見 TEST_REPORT）。
- Service Worker：模型與 WASM 不預先快取，首次使用後以 `live-assets-v1` 快取（改版不清除）。
- 隱私：影像不外傳、不儲存；由 `tests/live.cjs` 與 `tests/unit.v23.test.cjs` 自動檢查。

## V3.1 已實作：模型②——Himmel／Mochi／Others ResNet18 三分類（瀏覽器端 ONNX）
**決策**：沿用模型①的技術方案（ONNX Runtime Web、WASM 單執行緒、延遲載入、SHA-256 驗證、Service Worker 執行期快取）。`js/live.js` 以 `create(specPath)` 建立各自獨立的實例：`PG.Live`＝模型①（`models/parrot_spec.json`）、`PG.Live3`＝模型②（`models/parrot3_spec.json`）；`js/inference.js` 的 `LiveAdapter` 依 `modelId` 導向對應實例（`binary`→`PG.Live`、`multi`→`PG.Live3`）。YOLO、階層式仍為教學模擬。

**權重與轉換**（權重與轉換腳本在 repository 之外）：研究者提供的 `parrot_resnet18_3class_best.pt` 由兩個分割檔依序以二進位合併（44,786,699 bytes，SHA-256 `5a8e1372…`），以 `torch.load(weights_only=True)`＋`load_state_dict(strict=True)` 載入 ResNet18（fc = Linear(512, 3)）驗證（122 個張量、形狀全部一致）。轉成 ONNX：opset 17、輸入 `input`（batch×3×224×224）、輸出 `logits`（batch×3）、FP32；44,702,710 bytes，SHA-256 `3281e13a…`。PyTorch vs ONNX Runtime：300 組隨機輸入 logits 最大誤差 1.43e-06、Softmax 最大誤差 3.6e-07、預測 300/300 一致；批次 8 誤差 9.5e-07。

**前處理（以訓練程式為準，與模型①不同）**：`read_image`＝`ImageOps.exif_transpose` → `convert("RGB")`；`Letterbox`＝`ImageOps.contain(im, (224, 224), BILINEAR)` → 貼在以 `round(mean×255)＝(124,116,104)` 填滿的 224×224 畫布中央（偏移 `(224−w)//2`、`(224−h)//2`）；之後 `ToTensor` → `Normalize(ImageNet)`；推論時 Softmax。**沒有 CenterCrop、沒有 Resize(256)**。規格檔以 `preprocess.mode = "letterbox"`、`exifOrientation = "apply"` 表示，`js/live.js` 依規格選擇流程。
- 縮放沿用 `Preprocess.resizePIL`（逐位元對齊 Pillow）；新增 `containSize`（Pillow `ImageOps.contain` 的尺寸計算與 banker's rounding）、`letterbox`、`applyExifOrientation`（PIL `exif_transpose` 的 8 種轉置）。
- EXIF：瀏覽器解碼時通常已套用方向（`browserAppliesExif` 探針），直接使用；若瀏覽器沒套用才自行轉置。二分類相反（訓練時不套用 EXIF，需還原成儲存方向）。
- 長寬比超過約 448:1：PIL 的 contain 會得到 0 像素，貼上為空操作，訓練程式會得到「整張都是補邊色」的張量。網站不複製這個行為，改為顯示「影像的長寬比過於極端」。

**驗證**（`node tests/live.cjs`、`node --test tests/unit.v305.test.cjs`）：參考資料由 `tests/fixtures/make_fixtures_3class.py` 以 AST 擷取並**執行訓練程式本身的** `read_image`／`Letterbox`／`transforms_for` 產生（不是重新實作）。344 種尺寸的逐階段 SHA-256（contain 尺寸、縮放、補邊畫布、ToTensor、Normalize）全等；17 張合成影像（含 EXIF 方向 1–8）瀏覽器輸入張量雜湊與 PyTorch 逐位元相同，機率最大差 6.9e-07；21 張公開範例照片最大差 7.6e-07。
