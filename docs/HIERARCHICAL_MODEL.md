# 模型④ 階層式分類——Phase 1：模型匯出與推論引擎

狀態：**開發中（feature/hierarchical-classification-v1），尚未有前端分頁、尚未部署。** 本文件只記錄「已實測」的事項。

## 決策（使用者已確認）
- 兩個模型都保留：**ConvNeXt-Tiny＝預設**；ResNet18＝輕量替代與對照。
- 五個分類頭平行推論（一次 CNN 前向，輸出 5 個 logits，順序固定 S1 Bird、S2 Parrot、S3 Budgerigar、S4 Own Budgerigar、S5 Himmel），各自 Sigmoid（不是 Softmax）。
- **正式分類＝六類路徑機率 Argmax**，三類由六類映射（後四類＝Others）。不採用「先合併三類分數再 Argmax」。
- FP32 無損；不量化、不重新訓練、不使用測試集調整任何決策。

## 檔案
| 檔案 | 用途 |
|---|---|
| `scripts/hier/export_hier_onnx.py` | 還原權重（驗證 SHA-256）→ `weights_only=True`、`strict=True` 載入 → 匯出 FP32 ONNX（opset 17）→ 與 PyTorch／Python ORT 比對。模型架構以 AST 取自訓練程式，不下載 ImageNet 權重 |
| `scripts/hier/make-hier-manifest.mjs` | 把 ONNX 無損切成 ≤25 MiB 分片，產生 `models/parrot_hier_spec.json` |
| `models/parrot_hier_spec.json` | 唯一規格來源：版本、backbone、分片順序／大小／SHA-256、合併後大小／SHA-256、輸入輸出、前處理、決策規則 |
| `models/hier/{convnext_tiny,resnet18}/*.part00N` | 公開的 FP32 ONNX 分片（原始 `.pt` 權重與分割檔不在 repository） |
| `js/lib/hier.js` | 純函式：Sigmoid、六類路徑機率、Argmax、三類映射、Hard／Soft、各階段條件式／累積分數、分片合併與檢查 |
| `js/live-hier.js` | 瀏覽器推論引擎 `PG.LiveHier`（延遲載入、分片下載與驗證、單一 Session、釋放、重試） |
| `hier-lab.html` | 開發用測試頁（不在網站導覽、**不會被建置到 dist**） |
| `tests/unit.hier.test.cjs`、`tests/hier.cjs`、`tests/fixtures/{make_fixtures_hier.py,hier_ref.json}` | 單元測試、真實瀏覽器推論測試、PyTorch 參考資料 |
| `js/live.js`（僅新增 `PG.LiveUtil` 匯出）、`sw.js`、`scripts/build.mjs`、`scripts/make-offline-zip.sh` | 共用既有解碼／SHA-256；分片走執行期快取、不預先快取；建置驗證分片；離線 ZIP 暫不含分片 |

## 無損分片方案
ONNX Runtime Web 的 `InferenceSession.create()` 直接接受 `Uint8Array`，因此**不需要 ONNX external data**：
1. 逐片下載，每片直接寫入同一個預先配置的 `Uint8Array`（沒有各片的副本）；每片驗證 SHA-256，失敗最多重試 2 次，已驗證的片不重下載。
2. 全部到齊後驗證「合併後 SHA-256」（與規格檔不符就拒絕載入），再建立 Session，之後不再持有位元組。
3. 同一時間只保留一個 Session；切換模型會先 `session.release()`。同一模型並發 `load()` 只下載一次。

ConvNeXt-Tiny：111,393,703 B → 5 片（4×26,214,400＋6,536,103）；ResNet18：44,709,223 B → 2 片（26,214,400＋18,494,823）。所有分片 ≤ 25 MiB。分片只是位元組切割，數值與原 ONNX 完全相同（合併後 SHA-256 與匯出檔一致）。

## 驗證結果（實測）
- ONNX checker 通過；輸入 `[batch,3,224,224]`、輸出 `logits [batch,5]`；圖中沒有 Softmax。
- PyTorch vs Python ORT（200 組隨機輸入）：ConvNeXt logits 最大誤差 8.3e-7（平均 1.3e-7）、ResNet18 1.3e-6（平均 3.1e-7）；六類與三類預測 200/200 一致。
- **瀏覽器 ONNX Runtime Web vs PyTorch，45 張影像**（21 張網站已授權的公開範例照片＋24 張程序化合成影像，含 EXIF 方向 1–8）：前處理張量與 PyTorch **逐位元相同 45/45**；logits 最大誤差 3.1e-6；六類機率最大誤差 < 4e-7；六類預測與三類預測 45/45 一致（兩個模型都是）。
- **驗證影像範圍**：只有上述 45 張。原本的 50 張測試照片與 6 張 Challenge Test 不在手上，**沒有**做這 56 張的真實測試驗證，也不宣稱研究成績在網站上被重現。

## 效能（桌面 headless Chromium 158、4 vCPU Xeon 2.1 GHz、onnxruntime-web 1.31.1 WASM 單執行緒、本機回送網路；**不是手機**）
| | ConvNeXt-Tiny | ResNet18 |
|---|---|---|
| ONNX（FP32） | 111,393,703 B（106.2 MiB），5 片 | 44,709,223 B（42.6 MiB），2 片 |
| 下載＋逐片／合併驗證（本機網路，不代表真實網路） | 約 1.0 s | 約 0.4 s |
| 建立 Session | 約 0.8–1.0 s（偶爾 3 s 以上） | 約 0.04–0.06 s |
| 單張推論（模型本體，不含前處理）第一次／20 次中位數 | 約 510–670 ms／約 470–485 ms | 約 180–190 ms／約 160–175 ms |
| 瀏覽器記憶體（所有 Chromium 行程 RSS；載入前約 0.4 GB；數字為多次執行的範圍，每次略有不同） | 載入後約 0.9 GB、載入期間尖峰約 1.0 GB | 切換後約 0.8 GB |
RSS 為粗略值（整個瀏覽器、含基底），WASM 線性記憶體不會歸還，所以切換後不會回到基底。`enableCpuMemArena:false`、`graphOptimizationLevel:'basic'` 試過，沒有明顯降低，因此維持預設。

## 已知限制與風險
- **手機未實測。** ConvNeXt 載入後約增加 0.4–0.5 GB 記憶體，低階手機（尤其 iOS Safari）可能被系統終止分頁；建議 Phase 2 UI 預設仍可選 ResNet18，並在載入失敗時提示改用輕量模型。
- ConvNeXt 單張推論約 0.5 s（桌面）；手機會更慢。
- 公開模型分片合計約 151 MB（clone 與 Pages 部署量增加）；離線 ZIP 暫時排除分片，Phase 2 決定是否納入。
- Hard 分類（固定 0.5 門檻）僅供對照；與 Soft 在邊界案例會不同（例如五個分數都剛好 0.5：Soft＝Non_Bird、Hard＝Himmel）。
- 先前整理階段回報的研究疑慮（各階段頭拒絕能力弱、ResNet18 可能未收斂、與模型②是否同一份切分未確認）仍然有效，教學頁面不應過度解讀。

## 重現
```
python scripts/hier/export_hier_onnx.py --src <hier 匯入資料夾> --out <onnx_export>
node scripts/hier/make-hier-manifest.mjs <onnx_export>
python tests/fixtures/make_fixtures_hier.py <hier 匯入資料夾> <onnx_export>
node --test tests/unit.hier.test.cjs && node tests/hier.cjs
```

## Phase 2：前端整合（④ 階層式分類分頁）
- 檔案：`js/tab2-hier.js`（面板）、`js/tab2.js`（掛載；原有概念模擬保留在面板下方）、`models/parrot_hier_research.json`（由 `scripts/hier/make-research-json.py` 從原始研究結果整理的精簡摘要，無路徑／逐張資料）、`tests/hier-ui.cjs`。
- 行為：預設 ConvNeXt-Tiny；大型模型提示與「改用 ResNet18」；按下執行才下載；五個分類頭恆完整顯示；正式答案＝六類路徑機率 Argmax；Hard 只重繪、不重新推論。
- 競態：每次執行有請求序號，結果必須同時符合序號與模型 id 才顯示；`PG.LiveHier.load()` 在改選其他模型時取消進行中的下載。
- 測試：`node tests/hier-ui.cjs`（19 項，含 320／360／375／412px viewport 模擬——**不是手機真機**）。
- 研究成果表中，挑戰測試集的兩列是「三類答對／六類答對」（ResNet18 5/6、4/6；ConvNeXt-Tiny 6/6、5/6），不是 Others／Non-Bird 的分項成績。
- 限制：輕量離線 ZIP 不含階層式模型；離線且尚未下載時 ④ 無法推論。離開 ④ 分頁不會釋放 Session（記憶體仍被佔用，直到切換模型或重新整理）。
