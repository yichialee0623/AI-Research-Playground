# AI Research Playground｜人工智慧互動實驗室

**版本：V3.1.1 — Live AI Inference**（版本紀錄見 [CHANGELOG.md](CHANGELOG.md)）。Part 2「① 二元分類」與「② 多類別分類（三分類）」皆為**真實模型推論**（ResNet18 ONNX，在瀏覽器內執行）；① 預設為真實推論：上傳照片後在您的瀏覽器內以真實 ResNet18（ONNX）推論，影像不上傳、不儲存；也可切換為「教學模擬」。標題列標籤會依內容顯示「真實模型推論／教學模擬／正式研究成果」。公開範例照片（點選即推論）由 `assets/samples/manifest.json` 提供，目前為空；未經研究者授權不放任何照片，上架流程見 [docs/PUBLIC_SAMPLES.md](docs/PUBLIC_SAMPLES.md)。

2026/12/02 工業工程與工程管理學系專題展 — 口腔病灶 AI 影像辨識研究的互動教學網站。
純前端（HTML／CSS／JavaScript，**零相依套件、無需建置工具即可執行**），不需要資料庫、登入或任何付費服務。

- **Part 1　AI Metrics Lab**（V2 重新規劃為三大區域）
  - **二元分類**：2×2 混淆矩陣與七種指標、受檢者分布視覺化、Accuracy 陷阱（模型 A vs B 與 6 種情境）、**ROC 曲線與 AUROC**（Threshold 滑桿、操作點、預測分數分布）、**觀念挑戰 Quiz**。
  - **多類別分類**：可互動 3×3／4×4 混淆矩陣（6 種預設情境、可自訂類別名稱與數值）、Overall Accuracy、各類別 One-vs-Rest 的 TP／FN／FP／TN 與 Precision／Recall／Specificity／F1、Macro／Micro／Weighted 平均（含公式、代入、白話解釋）、**合併為二元（高風險篩檢）**、**觀念挑戰 Quiz**。
  - **我們的研究成果**：獨立測試集正式成果（168 張、Accuracy 82.7%、Macro AUROC 0.948、高風險 Recall 91.6%），資料來源為 115 年 11 月 22 日領航專題成果報告書；五折交叉驗證（Macro AUROC 0.943 ± 0.018）是另一項實驗，獨立呈現。
- **Part 2　AI Model Playground**：以 Himmel 與 Mochi 示範二元分類、多類別分類、YOLO 物件偵測與**階層式分類（真實推論：ConvNeXt-Tiny／ResNet18 五個分類頭、六類路徑機率、Hard／Soft 比較、研究成果；下方保留概念模擬）**。④ 的模型約 106 MiB／43 MiB，只在按下執行時才下載；**輕量離線 ZIP 不含階層式模型**，離線且尚未下載時 ④ 無法推論（見 `docs/HIERARCHICAL_MODEL.md`），以及四種模型綜合比較。

> 目前為 **Simulation Mode｜教學模擬**：沒有載入任何模型，所有模型輸出皆為預設教學數值或人工標註範例，並在畫面上明確標示。
> 本網站為教學用途，**不是醫療診斷工具**。

## V2 新功能與操作
- **簡潔模式**（頁首 ☰ 按鈕）：收合公式、隱藏操作說明、放大數字，適合專題展現場；完整模式的公式可個別展開／收合。選擇會記在瀏覽器（只存這個偏好）。
- **網址**：`#/metrics/confusion`、`/trap`、`/roc`、`/multi`、`/merge`、`/research`、`/quiz-binary`、`/quiz-multi`（舊網址 confusion／trap／research 仍有效）。
- **觀念挑戰 Quiz**：每個區域各 20 題（初階 10、進階 10），每次隨機抽 5 題；計算題的數字每次重新產生，答案一律由程式計算；作答前不顯示答案；批改後顯示解析；可錯題複習與重新挑戰。不需登入、不收集任何個資或作答紀錄。
- **新增題目**：編輯 `js/data/quiz.js`，在 `BINARY` 或 `MULTI` 陣列加一筆 `{ id, area, level, tag, gen(r) }`；`gen` 回傳題目與由程式計算的答案，並附 `verify` 資料。執行 `node --test tests/unit.v2.test.cjs` 會自動用獨立公式驗算每一題。
- **多類別計算規則**（顯示於網頁，定義於 `js/lib/multi.js`）：分母為 0 → N/A；Macro／Weighted 只納入有定義的類別並標出被排除者；Macro F1 是各類別 F1 的平均，不是 Macro P 與 Macro R 的調和平均。

## V2.2：手機版 UI 修正
- 頁首精簡：手機版站名縮短為「AI 互動實驗室」（英文名為副標）、「教學模擬」縮短標籤、四個工具鈕等寬單列（極窄或字體放大時自動變 2×2，不落單）、Part 1／Part 2 並排、手機頁首不再 sticky。
- 區域導覽（二元／多類別／研究成果）手機版為緊湊三欄；「怎麼玩？」說明在手機版收合；研究成果數字卡片手機版為 2×2（高風險 Recall 附 87/95），極窄或字體放大時自動改單欄。
- 以 container query（rem 單位）依字體大小自動改排，支援 Android 系統字體放大。
- `node tests/visual.cjs`：8 種寬度 × 淺色／深色 × 字體 100–200% 的版面檢查（文字超出容器、標題重疊、工具列落單、頁首佔比…）。

## V2.3：真實模型推論（Himmel／Mochi ResNet18，ONNX，瀏覽器內執行）
- Part 2「① 二元分類」：上傳自己的鸚鵡照片 → 在**您的瀏覽器內**以 ONNX Runtime Web 執行真實 ResNet18 推論 → 顯示 Himmel／Mochi 機率與預測。其他模型仍為教學模擬。
- **隱私**：影像只在記憶體中處理，不上傳、不儲存（沒有 localStorage／IndexedDB／Cache 寫入，沒有 Base64 或縮圖）；repository、離線 ZIP、README、截圖與測試中**沒有任何私人照片**（測試影像皆由公式程序化合成）。建置腳本與單元測試會擋下任何照片或未授權的權重。
- **公開的只有轉換後的 ONNX 模型**（`models/parrot_resnet18.onnx` 二分類、`models/parrot_resnet18_3class.onnx` 三分類，皆已獲研究者同意）；PyTorch 原始權重與訓練照片不在 repository。
- **類別對應集中在 `models/parrot_spec.json` 的 `classes`**（Index 0＝Himmel、1＝Mochi，**已核實**：研究者在自己的 Windows 個人電腦上、於原始訓練程式所在資料夾執行 torchvision `ImageFolder`，`class_to_idx = {'1a_Himmel': 0, '1b_Mochi': 1}`，共 248 張）。若未來模型重新訓練，只需更新該檔案。
- 前處理與訓練時的 PIL＋torchvision `eval_tf` **逐位元一致**（`js/lib/preprocess.js`，依 Pillow 原始碼實作，含縮放順序規則與 EXIF 處理）；請勿改用 Canvas 縮放，否則預測可能翻轉。
- 首次使用需下載約 45 MB 模型（使用者按下「執行真實推論」後才下載，之後由 Service Worker 快取，離線可用）。
- **額外照片功能驗證**（20 張有標記照片，僅數值，見 `docs/EXTRA_PHOTO_VALIDATION.md`）：瀏覽器端與 PyTorch 前處理張量逐位元相同、預測類別 20/20 一致。這**不是**原始獨立測試集的 Accuracy；照片不在 repository、網站或 ZIP 中。
- 限制：封閉集合二分類（任何輸入都只會輸出 Himmel 或 Mochi）、**沒有獨立測試集準確率數據**、不是三分類。需透過網址（http／https，包含本機伺服器 `http://localhost`）開啟；直接開啟 `index.html`（file://）只有基本教學模式，無法載入模型與範例照片（見「本機使用（離線）」）。
- 測試：`node --test tests/unit.v23.test.cjs`（前處理逐位元比對、EXIF、隱私掃描）、`node tests/live.cjs`（瀏覽器端真實推論、隱私、離線、完整性）。重新產生夾具需要 Python：`python tests/fixtures/make_fixtures.py <含 infer_parrot.py 的資料夾>`。

## 模型②：Himmel／Mochi／Others 三分類（V3.1）
- **真實推論**：ResNet18（ImageNet 預訓練後微調，fc = Linear(512, 3)）轉成 ONNX，與模型①共用同一套載入流程（延遲載入、進度條、SHA-256 驗證、錯誤重試、Service Worker 快取），但各自載入、互不影響；上傳影像或公開範例照片都在瀏覽器內推論，不上傳、不儲存。規格（類別順序、前處理、效能、資料集、限制）集中在 `models/parrot3_spec.json`。
- **前處理與二分類不同**（依訓練程式 `parrot_classifier_3class_v1_1.py` 的 eval）：套用 EXIF 方向 → RGB → **等比例縮放到 224×224 內（`ImageOps.contain`，雙線性）→ 以 ImageNet 平均色（124,116,104）補邊並置中** → ToTensor → Normalize；**不裁切**。二分類則是 Resize(256)＋CenterCrop(224)、不套用 EXIF。瀏覽器實作與 PIL 逐位元對齊（344 種尺寸的逐階段雜湊全等；長寬比超過約 448:1 時 PIL 的 contain 會得到 0 像素，網站改為提示而不處理）。
- **轉換驗證**：PyTorch → ONNX（opset 17、FP32，不量化）logits 最大誤差 1.43e-06（300 組隨機輸入）；瀏覽器 ONNX 與 PyTorch（執行訓練程式實際的前處理）在 17 張合成影像（含 EXIF 方向 1–8）與 21 張公開範例照片上的最大機率差 < 1e-6，輸入張量逐位元相同。
- **模型效能**（測試集 50 張，研究者提供）：Accuracy 94.00%、Macro Precision 93.44%、Macro Recall 95.14%、Macro F1 94.20%、Macro AUROC 0.9761；挑戰測試集 5/6。資料集 338 張（Himmel 109、Mochi 69、Others 160）；Training 238／Validation 50／Testing 50。
- **已知限制**：單標籤（兩隻鳥同框時結果不可靠）；封閉集合（Others 是用特定「其他」影像訓練的類別，不是所有沒看過的東西）；Softmax 分數不是絕對確定；測試集小（Mochi 僅 10 張）且來自同一居家環境；**掉落的鸚鵡羽毛被誤判為 Himmel（約 72.26%）是已知失敗案例**，網站沒有為它修改模型或針對特定圖片寫死答案。**二分類與三分類的測試成績不是公平對照**（資料切分不同）。
- 21 張公開範例照片的逐張結果：[`docs/SAMPLE_INFERENCE_RESULTS_3CLASS.md`](docs/SAMPLE_INFERENCE_RESULTS_3CLASS.md)（單張結果，不是準確率）。

## 模式切換（V3.2.1；④ 教學模擬於 V3.2.2 更新為五階段、六類別）
- **① 二元分類、② 多類別分類**：「真實模型推論」（預設）與「教學模擬」。教學模擬使用共用示意圖片與預先設定的分數，不是模型推論，也不會下載或執行任何模型。
- **④ 階層式分類**：「鸚鵡真實模型」（預設）、「口腔癌研究展示」、「教學模擬」。口腔癌研究展示只是研究架構與條件機率（p1、p2、p3 → 四類路徑機率）的教學展示，**並非真實醫療影像推論，不提供醫療診斷**；網站不含醫療影像、病患資料或醫療模型權重。離開鸚鵡真實模型會釋放 Session 並取消未完成的下載（保留快取）；其他兩種模式不會下載鸚鵡模型。
- 測試：`node tests/modes.cjs`。

## 本機使用（離線）
**兩種離線版本**（皆為本機產生、不納入 Git；實測輕量版約 85 MiB、完整版約 223 MiB（階層分片原始約 149 MiB，ZIP 壓縮後約 138 MiB））：

| 版本 | 產生指令 | 包含階層式模型④？ | 離線可執行④真實推論？ |
|---|---|---|---|
| **Lite Offline Edition（輕量版）** | `bash scripts/make-offline-zip.sh` | 否 | 只有「先前在同一瀏覽器線上下載並快取過」的模型才可離線使用；沒有快取就無法推論，頁面會顯示錯誤 |
| **Full Offline Edition（完整版）** | `bash scripts/make-offline-zip.sh --full` | 是（ConvNeXt-Tiny 5 片＋ResNet18 2 片） | 可以：用下方「本機伺服器」啟動後，不需要網路，也不需另外下載模型 |

模型①②在兩種版本都已內含。

離線 ZIP 有兩種開啟方式，功能不同：

| 模式 | 可以使用 | 不能使用 |
|---|---|---|
| **完整模式**（本機伺服器 `http://localhost:8080/`） | 全部功能：Part 1 教學、公開範例照片、**真實模型推論**（模型已包含在 ZIP 中，不需要網路） | — |
| **基本教學模式**（直接開啟檔案 `file://`） | Part 1 評估指標教學、Part 2 教學模擬 | 公開範例照片、真實模型推論（瀏覽器不允許 `file://` 讀取模型與照片清單） |

**完整模式（展場建議）**：需要 Node.js（優先）或 Python 3。

| 平台 | 方式 |
|---|---|
| Windows | 雙擊 `啟動-本機伺服器-Windows.bat`（自動開啟瀏覽器；要停止時關閉黑色視窗） |
| macOS | 雙擊 `啟動-本機伺服器.command`（若被擋：終端機執行 `chmod +x 啟動-本機伺服器.command`，或按右鍵 →「打開」） |
| 手動（任何系統） | 在 ZIP 解壓縮後的資料夾執行 `node scripts/serve.mjs dist 8080` 或 `python3 scripts/serve.py dist 8080`（Windows 可用 `py -3`），再開啟 http://localhost:8080/ |

- 8080 埠若被占用，手動指令可改用其他埠號，例如 `node scripts/serve.mjs dist 8090`。
- 第一次按「載入模型」或「執行真實推論」時，從本機讀取約 45 MB 的模型；之後由 Service Worker 快取。即使本機伺服器停止，已開啟過的頁面與模型仍可使用。

**基本教學模式**：Windows 雙擊 `啟動-Windows.bat`；macOS 雙擊 `啟動-macOS.command`；或直接用瀏覽器開啟 `dist/index.html`。不需要安裝任何東西，但沒有範例照片與真實推論。

## 開發與建置
```bash
node scripts/build.mjs      # 產生 dist/（含 Service Worker 預快取清單）
node scripts/serve.mjs . 8080   # 直接伺服原始碼
node --test tests/unit.test.cjs tests/unit.v2.test.cjs # 單元測試
node scripts/make-report.cjs    # 由測試結果更新 TEST_REPORT.md
node tests/e2e.cjs              # 端對端測試（需 Playwright + Chromium，先 build）
node tests/visual.cjs           # 手機／平板／桌面視覺版面檢查
```
## 專案結構
```
index.html            入口
css/style.css         視覺系統（淺色／深色）
js/lib/metrics.js     二元指標核心數學（純函式，可在 Node 測試）
js/lib/multi.js       多類別 One-vs-Rest、Macro／Micro／Weighted、合併為二元
js/lib/roc.js         ROC／AUROC／Threshold／固定種子模擬資料
js/lib/quiz.js        測驗引擎（抽題、批改、四捨五入容許誤差）
js/data/quiz.js       ★ 測驗題庫（集中存放）
js/data/config.js     ★ 集中設定：研究數據、階層式類別／公式／動機、情境、模型比較
js/data/scenes.js     8 張示意圖（SVG）與教學模擬輸出、人工標註框
js/inference.js       模型介接層（Simulation／Live adapter）
js/tab1.js, tab1-multi.js, tab1-roc.js, quiz-ui.js, tab2.js   兩個 Part 的介面；js/app.js 外殼、主題、簡潔模式、全螢幕、重設、hash 路由
sw.js                 Service Worker（離線）
dist/                 Production build（可直接部署或離線使用）
docs/                 MODEL_INTEGRATION.md、screenshots/
TEST_REPORT.md        測試報告；TODO.md 待完成事項
```
## 正式研究內容 vs. 教學模擬（V2.1）
- **正式研究（實線藍色標籤「正式研究數據／正式研究架構」）**：Part 1 的 Our Research、Part 2 的階層式 ConvNeXt-Tiny 架構與 Head 任務表、正式模型比較表。
- **教學模擬（紫色虛線標籤「教學模擬」）**：所有滑桿、示範影像、模型輸出、ROC 與多類別的練習數據。本網站**不載入正式研究模型權重，也不執行即時影像推論**。
- 階層式 ConvNeXt-Tiny：ImageNet 預訓練 Backbone（768 維特徵）＋三個平行 Head（S1 正常 vs 異常、S2 良性 vs 高風險〔條件：異常〕、S3 OPMD vs 口腔癌〔條件：高風險〕）＋Path Probability Integration → Normal／Benign／OPMD／Oral Cancer（低／中低／中高／高風險）。

## 資料集中存放的位置（`js/data/config.js`）
- `PG.RESEARCH`：獨立測試集正式成果與五折交叉驗證（已依成果報告書確認，`confirmed: true`）。
- `PG.RESEARCH_COMPARE`：正式模型比較表（獨立測試集，雙尾 McNemar 檢定）。**不得自行新增或修改數據。**
- `PG.HIERARCHY`：`oral` ＝ 本研究正式架構（階層式 ConvNeXt-Tiny、三個 Head 的任務／輸出／訓練資料、四類風險層級）；`parrot` ＝ 鸚鵡教學類比。
- `PG.HIER_MOTIVATION`：為什麼採用階層式分類（五點）。

## 公開網址與 QR Code
- 網址：<https://yichialee0623.github.io/AI-Research-Playground/>
- QR Code：`assets/qr/qrcode.png`、`assets/qr/qrcode.svg`（內容已用解碼器驗證等於上述網址）

## 部署到 GitHub Pages
1. 建立 repository 並推送 `main`（`.github/workflows/pages.yml` 已備妥，會執行單元測試、建置並部署 `dist/`）。
2. Repository → Settings → Pages → Source 選 **GitHub Actions**。
3. 網址為 `https://<帳號>.github.io/<repo>/`。所有資源皆為相對路徑，子路徑部署已測試。
4. 取得網址後再產生 QR Code。

## 隱私與安全
- 所有計算在瀏覽器完成；上傳的影像只做本機預覽，不送往任何伺服器。
- repo 內沒有 API Key、帳密、PyTorch 權重、醫療影像或任何照片；`.gitignore` 擋下常見權重格式（僅放行經授權的 `models/parrot_resnet18.onnx` 與 `models/parrot_resnet18_3class.onnx`），`build.mjs` 偵測到其他權重、SHA-256 與規格檔不符，或任何未授權照片時會中止。
- 未取得授權的模型、照片與研究室資料不得加入本 repo。
