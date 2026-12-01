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
