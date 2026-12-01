<!-- 本文件只含數值結果與匿名編號；不含任何照片、檔名、縮圖或可還原影像的資料。照片僅供私人測試，存放在 Git repository 之外。 -->
> **性質**：這是研究者提供的 20 張有人工標記照片的「**額外照片功能驗證**」，用來證明瀏覽器端 ONNX 推論與原始 PyTorch 模型一致。**它不是原始獨立測試集的 Accuracy，網站與報告都不得如此稱呼或引用。**
> 驗證工具（`extra_photo_validation_*.py／.cjs`）與照片都在 repository 之外的私人資料夾；照片未加入 Git、公開網站、測試夾具、截圖或離線 ZIP。

# 額外照片功能驗證（20 張有人工標記的照片；匿名編號；僅數值）

> 這是**額外照片功能驗證**，不是原始獨立測試集的 Accuracy。照片僅供私人測試，不在 Git／網站／ZIP／截圖中。

環境：PyTorch 2.15.0+cu132、Python onnxruntime 1.32.0、Pillow 13.0.0；瀏覽器：Chromium 158.0.8127.36 + onnxruntime-web 1.31.1（WASM 單執行緒）。

## 1. 逐階段一致性（瀏覽器 vs PyTorch/PIL，20 張）
- 解碼後 RGB 像素（EXIF/ICC 處理後）SHA-256 相同：**20/20**
- Resize(256) 結果相同：**20/20**
- CenterCrop(224) 結果相同：**20/20**
- 輸入張量（float32，Normalize 後）SHA-256 相同：**20/20**；張量最大絕對差 **0.000e+00**（不同元素數合計 0）

## 2. 數值最大誤差（20 張中的最大值）
| 比較 | Logits 最大絕對誤差 | Softmax 機率最大絕對誤差 |
|---|---|---|
| Python ONNX Runtime vs PyTorch | 2.861e-06 | 1.356e-07 |
| 瀏覽器 ONNX Runtime Web vs PyTorch | 3.338e-06 | 1.356e-07 |
| 瀏覽器 vs Python ONNX Runtime | 2.146e-06 | 1.023e-07 |

- 三種推論的最終預測類別完全一致：**20/20**

## 3. 與人工標記的分類結果（額外照片功能驗證）
### PyTorch
- 混淆矩陣（列＝實際 ['Himmel', 'Mochi']，欄＝預測 ['Himmel', 'Mochi']）：`[[10, 0], [0, 10]]`
- 準確率（此 20 張）：100.0%（20/20）
- Himmel：Precision 100.0%、Recall 100.0%、F1 100.0%
- Mochi：Precision 100.0%、Recall 100.0%、F1 100.0%
- Macro F1：100.0%

### Python ONNX Runtime
- 混淆矩陣（列＝實際 ['Himmel', 'Mochi']，欄＝預測 ['Himmel', 'Mochi']）：`[[10, 0], [0, 10]]`
- 準確率（此 20 張）：100.0%（20/20）
- Himmel：Precision 100.0%、Recall 100.0%、F1 100.0%
- Mochi：Precision 100.0%、Recall 100.0%、F1 100.0%
- Macro F1：100.0%

### 瀏覽器 ONNX Runtime Web
- 混淆矩陣（列＝實際 ['Himmel', 'Mochi']，欄＝預測 ['Himmel', 'Mochi']）：`[[10, 0], [0, 10]]`
- 準確率（此 20 張）：100.0%（20/20）
- Himmel：Precision 100.0%、Recall 100.0%、F1 100.0%
- Mochi：Precision 100.0%、Recall 100.0%、F1 100.0%
- Macro F1：100.0%

- Himmel（瀏覽器）平均預測信心 98.42%（最小 91.08%）
- Mochi（瀏覽器）平均預測信心 99.78%（最小 99.05%）

## 4. 耗時（本 VM 桌面級 CPU；每張取 5 次中位數，再對 20 張統計；**不代表手機**）
| 項目 | 平均 | 中位 | P95 | 最小 | 最大 |
|---|---|---|---|---|---|
| Python 前處理（解碼＋eval_tf） | 24.4 ms | 23.4 ms | 29.4 ms | 20.0 ms | 38.5 ms |
| PyTorch 推論 | 16.6 ms | 15.6 ms | 19.8 ms | 12.9 ms | 21.0 ms |
| Python ONNX Runtime 推論 | 8.3 ms | 7.8 ms | 12.0 ms | 6.2 ms | 12.4 ms |
| 瀏覽器 前處理（解碼＋EXIF＋PIL 等價縮放） | 80.3 ms | 74.3 ms | 106.8 ms | 66.1 ms | 122.9 ms |
| 瀏覽器 ONNX Runtime Web 推論 | 167.2 ms | 146.5 ms | 325.7 ms | 138.2 ms | 331.0 ms |
| 瀏覽器 合計 | 252.2 ms | 228.1 ms | 401.9 ms | 204.5 ms | 422.2 ms |
- 瀏覽器首次載入模型（下載＋SHA-256＋初始化，本機伺服器）：643 ms

## 5. 這批照片的特性（彙總）
- 格式：JPEG
- EXIF 方向標記：{1: 20}（**全部為 1，沒有旋轉標記，因此未驗證 EXIF 還原**）
- ICC 描述檔：{'sRGB': 20}（**全部為 sRGB，因此未驗證非 sRGB 的色彩處理**）
- 瀏覽器網路請求：25 個，非同源／非 GET／有請求本文：0 個

## 6. 逐張結果（匿名編號）
| 編號 | 標記 | PyTorch | ORT(Py) | 瀏覽器 | Himmel 機率 PyTorch | Himmel 機率 瀏覽器 | 張量全等 | Logits 誤差 瀏覽器–PyTorch | 機率誤差 瀏覽器–PyTorch |
|---|---|---|---|---|---|---|---|---|---|
| Himmel-01 | Himmel | Himmel | Himmel | Himmel | 0.999923 | 0.999923 | 是 | 2.38e-06 | 1.10e-10 |
| Himmel-02 | Himmel | Himmel | Himmel | Himmel | 0.997464 | 0.997464 | 是 | 9.54e-07 | 6.03e-10 |
| Himmel-03 | Himmel | Himmel | Himmel | Himmel | 0.998920 | 0.998920 | 是 | 7.15e-07 | 1.54e-09 |
| Himmel-04 | Himmel | Himmel | Himmel | Himmel | 0.910763 | 0.910763 | 是 | 1.07e-06 | 1.36e-07 |
| Himmel-05 | Himmel | Himmel | Himmel | Himmel | 0.998899 | 0.998899 | 是 | 1.19e-06 | 2.36e-09 |
| Himmel-06 | Himmel | Himmel | Himmel | Himmel | 0.997637 | 0.997637 | 是 | 4.77e-07 | 1.69e-09 |
| Himmel-07 | Himmel | Himmel | Himmel | Himmel | 0.967137 | 0.967137 | 是 | 2.98e-06 | 1.17e-07 |
| Himmel-08 | Himmel | Himmel | Himmel | Himmel | 0.981554 | 0.981554 | 是 | 1.67e-06 | 5.18e-08 |
| Himmel-09 | Himmel | Himmel | Himmel | Himmel | 0.998302 | 0.998302 | 是 | 1.43e-06 | 0.00e+00 |
| Himmel-10 | Himmel | Himmel | Himmel | Himmel | 0.991403 | 0.991403 | 是 | 7.15e-07 | 1.02e-08 |
| Mochi-01 | Mochi | Mochi | Mochi | Mochi | 0.007226 | 0.007226 | 是 | 2.62e-06 | 3.42e-08 |
| Mochi-02 | Mochi | Mochi | Mochi | Mochi | 0.002918 | 0.002918 | 是 | 9.54e-07 | 4.86e-09 |
| Mochi-03 | Mochi | Mochi | Mochi | Mochi | 0.001107 | 0.001107 | 是 | 1.67e-06 | 1.32e-09 |
| Mochi-04 | Mochi | Mochi | Mochi | Mochi | 0.009513 | 0.009513 | 是 | 2.15e-06 | 2.92e-08 |
| Mochi-05 | Mochi | Mochi | Mochi | Mochi | 0.000584 | 0.000584 | 是 | 2.86e-06 | 2.78e-09 |
| Mochi-06 | Mochi | Mochi | Mochi | Mochi | 0.000049 | 0.000049 | 是 | 2.86e-06 | 1.86e-10 |
| Mochi-07 | Mochi | Mochi | Mochi | Mochi | 0.000383 | 0.000383 | 是 | 1.67e-06 | 4.57e-10 |
| Mochi-08 | Mochi | Mochi | Mochi | Mochi | 0.000075 | 0.000075 | 是 | 3.34e-06 | 2.86e-10 |
| Mochi-09 | Mochi | Mochi | Mochi | Mochi | 0.000416 | 0.000416 | 是 | 1.43e-06 | 9.90e-10 |
| Mochi-10 | Mochi | Mochi | Mochi | Mochi | 0.000163 | 0.000163 | 是 | 4.77e-07 | 7.77e-11 |
