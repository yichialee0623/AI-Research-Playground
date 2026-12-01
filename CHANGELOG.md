# 版本紀錄

## V3.0 — Live AI Inference（2026 年 12 月）
**新增：真實 AI 推論。** Part 2「① 二元分類」上傳鸚鵡照片後，會在**使用者的瀏覽器內**以 ONNX Runtime Web 執行真實的 Himmel／Mochi ResNet18 模型，顯示兩類機率與預測。
- **隱私**：影像只在記憶體中處理，不上傳、不儲存（沒有任何儲存空間寫入、沒有 Base64 或縮圖）。自動測試會檢查所有網路請求與所有儲存空間；repository、離線 ZIP、README、截圖與測試中沒有任何私人照片。
- **延遲載入**：模型（44.7 MB）與推論引擎（14.8 MB WASM）只在使用者按下「執行真實推論」後才下載；Part 1 與其他教學功能完全不會下載它們（首次載入並瀏覽所有分頁約 244 KB）。下載有進度條與階段提示，失敗時顯示白話訊息並可重試；下載後驗證 SHA-256，之後由 Service Worker 快取（離線可用）。
- **與訓練逐位元一致的前處理**：縮放演算法依 Pillow 13 原始碼實作（含縮放順序規則），JPEG EXIF 方向依訓練時的 PIL 行為處理；與 PIL＋torchvision 的 Resize／CenterCrop／ToTensor／Normalize 逐階段 SHA-256 全等（208 種尺寸＋18 組任意縮放）。
- **類別對應集中管理**於 `models/parrot_spec.json`：Index 0＝Himmel、1＝Mochi。規格檔保留完整歷程（初版暫定 → 研究者回報個人電腦 ImageFolder `class_to_idx = {'1a_Himmel': 0, '1b_Mochi': 1}`、248 張 → 20 張照片功能驗證支持）。
- **額外照片功能驗證**：20 張有人工標記的照片（Himmel 10、Mochi 10）：瀏覽器與 PyTorch 前處理張量逐位元相同、Logits 最大誤差約 3.3e-6、預測類別 20/20 一致且與標記相符。**這不是原始獨立測試集的正式準確率。**數值見 `docs/EXTRA_PHOTO_VALIDATION.md`；照片本身不在 repository。
- **誠實揭露**：封閉集合二分類（任何輸入只會輸出 Himmel 或 Mochi）；沒有原始獨立測試集的準確率；EXIF 還原與非 sRGB 色彩尚無真實照片驗證（驗證用照片無 EXIF 旋轉、皆為 sRGB）；手機實機效能未量測。
- 真實推論與教學模擬以標籤、區塊與說明明確區分；多類別、YOLO、階層式仍為教學模擬。
- 工程：版本標示（頁尾）、離線 ZIP 改為本機產物（`bash scripts/make-offline-zip.sh`，不納入 Git）、隱私與憑證的自動掃描。

## V2.2 — 手機 UI 修正
實體手機回報的頁首／導覽溢出與裁切修正；手機版頁首精簡、Part 並排、緊湊導覽、研究成果 2×2；字體放大自適應；新增版面檢查（8 種寬度 × 淺色／深色 × 字體 100–200%）。

## V2.1 — 正式研究內容校正
依成果報告書：研究成果已確認；階層式 ConvNeXt-Tiny 正式架構、三個 Head 任務與條件機率、風險層級；正式模型比較表（獨立測試集、McNemar）；移除「暫定／待確認」；YOLO 定位為物件偵測教學示範。

## V2.0 — Part 1 重新規劃
二元分類（含 ROC／AUROC）、多類別分類（3×3／4×4、Macro／Micro／Weighted、合併為二元）、研究成果；觀念挑戰 Quiz；簡潔模式。

## V1.0
AI Metrics Lab（混淆矩陣、七種指標、Accuracy 陷阱）、AI Model Playground（四種模型教學模擬、階層式分類路徑機率互動）；GitHub Pages 部署與 QR Code。
