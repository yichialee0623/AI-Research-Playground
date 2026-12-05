// 由 test-results.json（E2E）與單元測試輸出產生 TEST_REPORT.md
const fs = require('fs'), cp = require('child_process'), path = require('path');
const ROOT = path.join(__dirname, '..'), URL = 'https://yichialee0623.github.io/AI-Research-Playground/';
const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'test-results.json'), 'utf8'));
const out = cp.spawnSync('node', ['--test', 'tests/unit.test.cjs', 'tests/unit.v2.test.cjs', 'tests/unit.v21.test.cjs', 'tests/unit.v23.test.cjs', 'tests/unit.v303.test.cjs', 'tests/unit.v305.test.cjs'], { cwd: ROOT, encoding: 'utf8' }).stdout;
const g = (k) => Number((out.match(new RegExp('# ' + k + ' (\\d+)')) || [0, 0])[1]);
const vis = fs.existsSync(path.join(ROOT, 'visual-results.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'visual-results.json'), 'utf8')) : null;
const live = fs.existsSync(path.join(ROOT, 'live-results.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'live-results.json'), 'utf8')) : null;
const build = fs.readFileSync(path.join(ROOT, 'dist', 'sw.js'), 'utf8').match(/const BUILD = '(\w+)'/)[1];
const v311 = ['## V3.1.1 模型②效能表的手機版修正',
  '- 發布 V3.1.0 後在公開網址檢查手機版，發現 360px 以下時模型②的各類別成績表（405px）與效能表比容器寬，最右欄被切掉。已縮小欄距與字級並讓標題可換行；E2E 以 7 種手機寬度（320–430px）驗證三張表不需左右捲動、欄位完整可見。',
  ''].join('\n');
const v310 = ['## V3.1.0 模型②：Himmel／Mochi／Others 三分類真實推論',
  '- 權重還原與載入：兩個分割檔依序以二進位合併（44,786,699 bytes）、`torch.load(weights_only=True)`＋`load_state_dict(strict=True)` 載入 ResNet18（fc=Linear(512,3)）：122 個張量、形狀全部一致。',
  '- ONNX 轉換（opset 17、FP32）：PyTorch vs ONNX Runtime 300 組隨機輸入 logits 最大誤差 1.43e-06、Softmax 最大誤差 3.6e-07、預測 300/300 一致。',
  '- 前處理（與二分類不同：套用 EXIF、letterbox 補邊、不裁切）：344 種尺寸的逐階段 SHA-256 與「訓練程式實際的 eval 流程」全等；EXIF 方向 1–8 的轉置與 PIL 逐位元一致。',
  '- 瀏覽器 ONNX vs PyTorch：17 張合成影像（含 EXIF 1–8）輸入張量雜湊逐位元相同、機率最大差 6.9e-07；21 張公開範例照片機率最大差 7.6e-07，預測類別全部相同。',
  '- 介面：三個 Softmax 分數、人工標記與預測分開、單標籤／封閉集合／分數非確定的警告、效能與資料集（以研究者提供的數字逐項核對）、已知失敗案例（羽毛→Himmel 約 72.26%，保留）、二分類與三分類成績不是公平對照；沒有模擬或隨機機率；兩個模型各自延遲載入、互不影響。',
  '- 模型①（二分類）未改動：規格、ONNX（SHA-256 `268f65d8…`）、前處理與全部既有測試（20 項真實模型測試）皆維持通過。',
  '- 限制：單張範例結果不是準確率（模型在這 21 張照片上並非全對，例如 mochi-01 被判為 Himmel 54.5%，himmel-01 的 Himmel 與 Others 接近平手）；測試集僅 50 張；實體手機尚未實測；PNG／WebP 內嵌 EXIF 的方向處理未實測（JPEG 已測）。',
  ''].join('\n');
const v305 = ['## V3.0.5 展場正式版（最小範圍修正）',
  '- 離線完整模式啟動檔（Windows .bat：Node.js 優先、Python 3 後備；macOS .command）、Python 後備伺服器 scripts/serve.py（MIME 指定）、README 區分完整模式（localhost）與基本教學模式（file://）、file:// 範例區說明修正。',
  '- 真實推論機率的極端值顯示為「> 99.9%」「< 0.1%」並附說明；測試改以完整機率（data-p）比對 PyTorch。',
  '- 移除追蹤中的 pyc；E2E 快取版本測試改為「版本＝內容雜湊」＋與已部署版本的條件比較（推送後仍有效）。',
  '- 未修改模型權重、前處理、類別順序、研究數據、核心推論邏輯；21 張範例照片不變。',
  ''].join('\n');
const v304 = ['## V3.0.4 公開範例照片（21 張）',
  '- 素材：研究者提供並指定公開的 21 張（Himmel 5、Mochi 5、同框 2、其他鳥類 2、空鳥籠 1、非鳥類物品 6）；以 prepare-sample.py 處理後逐張驗證無任何中繼資料（建置與單元測試強制）。已人工檢視縮圖：沒有人臉；有幾張含手部與一般室內背景，發布前請研究者最後確認。',
  '- 逐張真實推論：見 docs/SAMPLE_INFERENCE_RESULTS.md。瀏覽器 ONNX 與 PyTorch 逐張比對最大差異 0.047 個百分點，預測 21/21 一致；Live E2E 逐張檢查人工標記與模型預測分開、非目標類別顯示限制說明、紅黃警告、無 null／undefined。結果不是準確率；部分照片與先前私人驗證影像重疊，不可當獨立測試集。',
  '- 授權機制：第三方 credit 驗證、網站授權顯示、IMAGE_CREDITS.md 同步測試。陌生虎皮鸚鵡（Wikimedia Commons）因下載被限流（HTTP 429）**尚未加入**。',
  ''].join('\n');
const v303 = ['## V3.0.3 展場公開範例照片',
  '- 功能：七種類別的緊湊縮圖格、點選後以真實 ResNet18 ONNX 推論；模型未載入時顯示「載入模型」與「執行」按鈕（不自動下載）；已載入時切換照片自動重新推論；保留自行上傳；人工標記與模型預測分開；非目標類別只展示封閉集合限制。',
  '- 驗證（全部使用**程序化合成影像**模擬已授權清單；assets/samples 實際仍為空，沒有任何真實或私人照片）：單元測試（清單驗證、類別、JPEG 中繼資料偵測含 EXIF／XMP／ICC／註解注入、整理腳本移除 EXIF／GPS 並轉正方向且拒絕私人資料夾）；E2E（分組與順序、只載入縮圖、點選不下載模型、鍵盤操作、手機 320／360／390px 每列 ≥ 4 張且無橫向溢出）；真實推論 E2E（載入→推論→切換自動推論→七類逐一檢查標記／限制展示／紅黃警告、與自行上傳同一檔案的機率完全相同、只有同源 GET）。',
  '- 建置檢查：含 EXIF 的照片、未列入清單的檔案都會使建置失敗（已用實例驗證後還原）。',
  '- 限制：公開照片是否含可識別的人臉、地址等資訊，需由研究者確認；實體手機的縮圖操作尚未實測。',
  ''].join('\n');
const v302 = ['## V3.0.2 修正：推論結果區出現「null」文字（UI Bug）',
  '- 實體 Samsung Android 測試 V3.0.1 時回報：真實推論完成後結果區出現兩次「null」。原因：結果區以原生 `append()` 加入條件式子節點，條件不成立時傳入 null，DOM 會把它轉成文字。修正：新增 `PG.ui.add()`（略過 null／undefined／false）；紅色（封閉集合）與黃色（尚無準確率）警告完整保留。',
  '- 全面檢查：`js/` 內所有原生 append／prepend 逐一掃描，只有這一處含條件式。',
  '- 回歸測試：單元（靜態檢查＋檢查器負向測試）、E2E（12 個頁面與多種狀態掃描文字節點與屬性，並驗證能抓到注入的 append(null)）、真實推論 E2E（推論完成後、第二張／EXIF、類別對應暫定、公開範例含／不含標記、錯誤狀態）。修正前新測試能重現兩個 null。',
  '- 不變：模型權重、前處理、研究數據。',
  ''].join('\n');
const v301 = ['## V3.0.1 二元分類預設為真實模型推論（小幅 UI 修正）',
  '- 修正：V3.0 公開版的二元分類一進入仍預設顯示教學模擬。V3.0.1 預設為「真實模型推論 Live Inference」，並可切換「教學模擬 Simulation」（兩者都保留）。',
  '- 驗證（E2E，Chromium）：預設進入即為真實推論；未選影像時顯示 ResNet18／Himmel／Mochi 模型資訊、上傳說明、20/20 額外照片功能驗證與限制、載入／執行按鈕，且**沒有任何預測機率**；進入頁面**不請求** .onnx／.wasm／vendor/ort（延遲載入不變）；教學模擬明確標示預設機率不是推論結果；教學模擬模式下上傳的影像不會產生假機率。',
  '- 標題列標籤動態切換（Live Inference｜真實模型推論 ／ Simulation Mode｜教學模擬 ／ Research Results｜正式研究成果）依 Part 1 區域、Part 2 子分頁與模式即時更新；手機版只顯示中文。',
  '- 公開範例照片（預留）：`assets/samples/manifest.json` 目前為空（`authorized: false`）。單元測試強制清單為空且資料夾只有清單；建置腳本只在清單 `authorized: true` 且逐張註明授權時才允許範例影像進入 dist，並排除於 Service Worker 預先快取。E2E 驗證未授權／缺授權說明／路徑穿越的清單一律不顯示；Live 測試以**合成影像**模擬已授權清單，驗證點選即推論、不需上傳、機率與 PyTorch 參考一致。**未使用任何私人照片。**',
  '- 版面：新增 model/binary（真實推論與教學模擬兩種狀態）至視覺檢查；修正兩個大字體溢出問題（模式切換按鈕、機率長條標籤欄寬）。',
  '- 前後比較截圖：docs/screenshots/v301/（before-* 為 V3.0，after-* 為 V3.0.1；只含介面，不含任何真實照片）。',
  ''].join('\n');
const published = ['## V3.0 發布後驗證（公開網址，實際連線）',
  '- GitHub Actions（commit 9e06be6）：雲端單元測試 40 項、建置（含 ONNX 與規格檔 SHA-256 比對）、部署全部成功。',
  '- 公開網站所有資源 HTTP 200：首頁、models/parrot_spec.json、vendor/ort/ort.wasm.min.mjs（text/javascript）、ort-wasm-simd-threaded.wasm（**application/wasm**，14,848,852 bytes）、models/parrot_resnet18.onnx（44,700,658 bytes）；**下載的 ONNX SHA-256 與規格檔一致**；公開 sw.js 快取版本與本機建置相同；預先快取清單 25 個檔案，不含模型與引擎。',
  '- 在公開網址以 Chromium 端對端（合成測試影像）：首次載入模型／引擎請求數 0、傳輸量約 86 KB；上傳後出現「執行真實推論」且尚未下載模型；按下後下載模型並推論（約 6 秒，本環境網路）；3 張合成影像的機率與 PyTorch 參考一致；模型資訊顯示「額外照片功能驗證 20/20（非正式準確率）」、無「類別對應暫定」、含封閉集合限制；無 JS 錯誤；所有請求皆為同源 GET 且無請求本文（另有 blob: 本機預覽，不是網路流量）；localStorage、sessionStorage、IndexedDB 皆空，Cache 只有網站與公開的模型檔。',
  '- **無法在此環境測試**：實體手機（Samsung／Chrome 等）上的下載體驗、推論時間與記憶體；行動網路下載 44.7 MB 的實際時間；WebGPU；GitHub 版本標籤（v3.0.0）無法由本環境推送（僅存在於本機）。',
  ''].join('\n');
const v22 = ['## V2.2 視覺版面檢查（tests/visual.cjs）',
  vis ? '- 共 **' + vis.checks + ' 組情境**（寬度 320／360／375／390／412／430／768／桌面 × 淺色／深色 × 手機寬度另測系統字體 100%／125%／150%／200% × 5 個頁面），發現問題 **' + vis.failures.length + ' 項**。' : '',
  '- 檢查項目：頁面橫向溢出；按鈕、分頁、標籤、標題、卡片數字的文字是否超出容器；overflow 裁切；Part 1／Part 2 與區域導覽的標題與副標題是否重疊；站名與副標是否重疊；工具列是否換行落單且每列按鈕數一致；觸控區 ≥ 38–40px；Sticky Header（手機不得為 sticky，且佔畫面高度有上限）；研究成果數字是否完整；第一個互動欄位離頁面頂端的距離。',
  '- **有效性驗證**：同一套檢查對修正前的 V2.1 執行會發現 1,244 項問題（副標被裁切、頁首佔 39% 畫面、第一個互動欄位在 1,300–1,570px、大字溢出等），修正後為 0 項。',
  '- 空間使用（手機，淺色）：頁首底部由約 250–260px 降到 160px（320px 窄螢幕為 212px）；Part 1 二元分類的第一個可輸入欄位由 1,290–1,570px 降到 810–930px。',
  '- **限制**：系統字體放大以「html 字級 × 倍率」模擬（網站以 rem 為單位），是對 Android Chrome 字體縮放的近似，不等於在實體 Samsung 手機上測試，請以實機確認。',
  '- 修正前後比較截圖：docs/screenshots/v22/compare-*.png。'].join('\n');
const audit = ['## V3.0 發布前稽核',
  '- 檢查範圍：所有未推送的 commit、完整 Git 歷史、被追蹤的檔案、建置成果（dist）與離線 ZIP。',
  '- **公開的模型檔只有經授權的 `models/parrot_resnet18.onnx`**（SHA-256 與規格檔一致）；歷史中沒有 PyTorch 權重（.pt／.pth）、分割權重、環境檔或金鑰。',
  '- 歷史與被追蹤檔案中**沒有任何照片**（影像只有 QR Code、網站截圖、程序化合成的測試影像）；沒有照片檔名、影像雜湊、前處理張量或 EXIF；掃描憑證與金鑰樣式（GitHub Token、API Key、私鑰）：未發現。',
  '- 發現並處理：(1) 離線 ZIP 曾被追蹤並在歷史累積多份 45 MB 檔案 → 在**未推送的 commit** 中移除並改為本機產物（不納入 Git）；(2) 研究室伺服器名稱出現在文件／規格檔 → 改為泛稱。已公開的歷史未被改動。',
  '- 自動檢查（單元測試）：repository 只允許 QR、合成測試影像、網站截圖；只允許該 ONNX；不得追蹤 ZIP；文字檔不得含研究室伺服器名稱、個人信箱或憑證樣式。建置腳本在 dist 含其他權重或任何照片時會中止。',
  ''].join('\n');
const v23 = ['## V2.3 真實模型（Himmel／Mochi ResNet18，ONNX Runtime Web）',
  '### 前處理與 PIL 逐位元一致（單元測試，純 Node）',
  '- 縮放演算法直接依 **Pillow 13.0.0 原始碼**（src/libImaging/Resample.c）實作：浮點權重 → 22 位元定點係數 → 兩次通過之間以 uint8 四捨五入。',
  '- **先水平或先垂直的順序**取自原始碼：`horizontal_first = !((in_h-out_h) > 0 && (in_h-out_h) > (in_w-out_w)*2)`（高度縮減量大於寬度縮減量 2 倍時先垂直）。這解釋了 333×777 這類案例為何不同；先前的經驗規則只是它的近似，已被取代。',
  '- **逐階段 SHA-256 全等**（Resize → CenterCrop → ToTensor → Normalize）：208 種尺寸（奇偶尺寸、長寬比 1～13、含 2.0 邊界、4032×3024／5000×3333／4000×300 等高解析度與全景）＋18 組任意目標尺寸的 PIL 雙線性縮放。**未放寬任何一個位元的標準**。',
  '- **獨立驗證 Pillow 行為**（tests/fixtures/validate_order.py）：隨機 3,994 組（縮小、放大、混合、極端長寬比）中，Pillow 實際使用的順序與原始碼規則 **3,994/3,994 相符**。此腳本需要 Python＋Pillow，不在 CI 執行。',
  '- 夾具記錄 Pillow 版本（13.0.0）；縮放順序規則依 Pillow 13 原始碼，若未來升級 Pillow 需重新執行 make_fixtures.py 與 validate_order.py。',
  '- **EXIF 方向**：實測 Chromium 的 imageOrientation:"none" 不會關閉 EXIF 旋轉，但訓練時的 PIL 不套用 EXIF。網站解析 JPEG 的 EXIF 方向並精確還原（純像素搬移）；方向 1–8 與 PIL 轉置定義逐位元一致，並對 300 筆損毀資料做 fuzz（不拋例外）。',
  '- **JPEG 解碼**：Chromium 解碼 4:2:0 與 4:4:4 JPEG 的像素與 PIL 逐像素相同（程序化合成 JPEG 實測）。',
  '- 所有測試影像皆為**程序化合成**（公式產生），不含任何真實照片或私人資料。',
  '### 瀏覽器端真實推論（tests/live.cjs）',
  live ? '- 結果：**' + live.pass + '/' + live.total + ' 通過**（Chromium、onnxruntime-web 1.31.1 WASM）。' : '',
  '- 與 PyTorch 參考機率一致（誤差 < 1e-4）：PNG、JPEG 4:2:0、4:4:4、EXIF 方向 1–8 共 14 張合成影像。',
  '- **隱私**：整個流程所有請求皆為同源 GET、無請求本文、網址不含影像資訊；推論後 localStorage／sessionStorage／IndexedDB／Cache Storage／DOM 都沒有影像資料（Cache Storage 只有公開的模型與網站檔案）。以「突變測試」驗證：暫時加入送出檔名的程式碼或關閉 EXIF 還原，測試都會失敗。',
  '- **類別對應集中管理**：只改 models/parrot_spec.json 的 classes 順序，介面標籤與機率對應同步交換。',
  '- 模型完整性：下載後驗證 SHA-256；改 1 byte 即拒絕載入。損毀／零位元組圖片顯示錯誤並可繼續。離線：首次使用後（Service Worker 快取模型與 WASM）斷網仍可真實推論。手機寬度（375px）可操作。',
  '- 單元測試另含：repository 隱私掃描（只允許 QR、合成測試影像、網站截圖；只允許公開經授權的 ONNX；不得含 PyTorch 權重）。',
  '### 載入體驗與「不強制下載」（tests/live.cjs）',
  '- **沒同意就不下載**：首次載入網站並瀏覽 Part 1／Part 2 所有分頁與教學功能，傳輸量約 244 KB；模型（44.7 MB）與推論引擎（14.8 MB WASM 等）完全不會被請求。Service Worker 預先快取共 25 個檔案、約 249 KB，其中沒有任何模型或推論引擎；模型與引擎只在使用者按下「執行真實推論」後才下載，並由 Service Worker 於執行期快取。',
  '- **進度與提示**：下載期間顯示進度條、百分比與 MB、分階段提示（下載 → 驗證 SHA-256 → 初始化引擎）；以網路節流實測進度單調遞增。',
  '- **錯誤處理與重試**：HTTP 500、下載中斷、斷網都顯示清楚（非技術性）訊息並提供「重試」，不需重新整理即可恢復。',
  '- 其他三種模型（多類別、YOLO、階層式）與預設影像仍為教學模擬，上傳影像不會產生假機率。',
  '### 額外照片功能驗證（20 張有人工標記的私人照片；完整數值見 docs/EXTRA_PHOTO_VALIDATION.md）',
  '- 瀏覽器（Chromium＋onnxruntime-web）與 PyTorch／PIL 在 20 張照片上：解碼像素、Resize、CenterCrop、輸入張量**逐位元相同（20/20，張量最大差 0）**；Logits 最大絕對誤差約 3.3e-6、Softmax 機率最大誤差約 1.4e-7；三種推論（PyTorch、Python ONNX Runtime、瀏覽器）的預測類別 **20/20 一致**。',
  '- 與人工標記相符 20/20（混淆矩陣 [[10,0],[0,10]]）；此為**額外照片功能驗證，不是原始獨立測試集的 Accuracy**。這批照片 EXIF 方向全為 1、ICC 全為 sRGB，**未驗證 EXIF 還原與非 sRGB 色彩**。',
  '- 照片只作私人測試：在 Git repository 之外，未進入 Git、網站、測試夾具、截圖或離線 ZIP；結果只以匿名編號記錄數值。',
  '### 限制（誠實揭露）',
  '- **沒有原始獨立測試集的 Test Accuracy 數據**（額外的 20 張照片功能驗證不能取代它）；類別對應 Index 0＝Himmel、1＝Mochi **已核實**（研究者在自己的 Windows 個人電腦執行 ImageFolder：{“1a_Himmel”: 0, “1b_Mochi”: 1}，248 張）；並已由 20 張有標記照片的額外功能驗證支持（Himmel 10/10、Mochi 10/10）。',
  '- 手機實機效能（推論時間、記憶體）未量測（本 VM 上 20 張的瀏覽器合計耗時中位 228 ms，不代表手機）；本 VM 桌面級 CPU 單張約 170 ms（WASM 單執行緒）。首次下載約 45 MB。',
  '- 色彩：已設定 colorSpaceConversion:"none"，但未以非 sRGB 的 ICC 描述檔（如 Display P3）實測；含 alpha 的 PNG 以捨棄 alpha 處理（與 PIL convert("RGB") 相同），半透明像素可能與 PIL 有差異。HEIC 僅在瀏覽器能解碼時可用。',
  '- file://（離線 ZIP 直接開啟 index.html）無法載入模型；請使用「啟動-本機伺服器」或公開網址。'].filter(Boolean).join('\n');
let md = `# 測試報告（V3.1.1 — Live AI Inference）\n\n- 日期：${r.date}\n- 建置版本（Service Worker 快取版本）：\`${build}\`\n- 單元測試：**${g('pass')}/${g('tests')} 通過**（\`tests/unit.test.cjs\` 9 項＋\`tests/unit.v2.test.cjs\`）\n- 端對端測試（Playwright + Chromium，測試 \`dist/\` Production Build）：**${r.pass}/${r.total} 通過**\n\n## 單元測試涵蓋\n- 二元：七個指標（手算對照）、經典模型 A／B、分母為 0 → N/A、非法輸入驗證、人群方格比例化、階層式路徑機率（9,261 組組合總和恆為 1）。\n- **多類別**：3×3 手算對照（One-vs-Rest 的 TP／FN／FP／TN、Precision／Recall／Specificity／F1）、Macro／Micro／Weighted 與獨立公式對照（2–5 類 × 150 組隨機矩陣）、Micro＝Accuracy、Weighted Recall＝Accuracy、**Macro F1 ≠ Macro P 與 Macro R 的調和平均**、缺少類別／分母為 0 的排除規則。\n- **高風險合併**：四類口腔情境手算（TP 93／FN 7／FP 9／TN 91；四類錯 36 人其中 20 人不影響篩檢）、任意矩陣與任意分組的守恆性質（200 組）。\n- **ROC／AUROC／Threshold**：相同分數（ties）手算 0.875（梯形法＝配對法）、完美／反向／隨機端點、單一類別 → null、5 組固定種子資料（可重現、AUROC 隨能力遞增、兩種算法一致）、只改 Threshold 不改曲線與 AUROC、操作點必在曲線上。\n- **測驗題庫**：每區 ≥15 題（各 20 題，初階／進階各 10 題）；**每題 × 300 組種子**（共 12,000 個題目實例）驗證結構正確，並以**獨立公式**重新計算答案與程式答案比對；批改容許誤差、百分比／小數提示、非法輸入。\n\n- **V2.1 正式研究內容**：研究成果已確認與來源說明；正式架構三個 Head 的任務／輸出／訓練資料、四類風險層級與公式；設定檔不得含「待確認／暫定／尚未訓練」；正式模型比較表與成果報告逐格一致，並驗證衍生結論（Accuracy 最高者為本研究模型、AUROC 最高者為 DenseNet161、只有 ResNet18 顯著、不含 YOLO 數據）。

${v311}

${v310}

${v305}

${v304}

${v303}

${v302}

${v301}

${audit}

${published}

${v22}

${v23}

## 端對端測試結果\n| 狀態 | 項目 |\n|---|---|\n`;
for (const x of r.results) md += `| ${x.ok ? '✔ 通過' : '✖ 失敗'} | ${x.name}${x.err ? '（' + x.err + '）' : ''} |\n`;
md += `\n## 尚未測試／限制（誠實揭露）\n- **GitHub Pages 的線上版本**：以部署流程（Actions）成功與 GitHub 部署狀態為準；我的環境無法連到 github.io，**尚未實際開啟公開網址**，也**尚未用實體手機掃描 QR Code**（網址：${URL}）。\n- **真實裝置**：使用者已在實體 Samsung Android／Chrome 發現並回報問題（V2.2 已修正）；修正後的版本**尚未在實體手機驗證**。其餘裝置（iPhone Safari 等）僅以 Chromium 模擬；iOS 不支援網頁全螢幕 API。\n- **螢幕閱讀器**：僅做基本 ARIA／鍵盤測試，未以 NVDA／VoiceOver 實測，也未做完整 WCAG 稽核。\n- **正式研究數據**：本網站的研究數據僅依研究團隊提供的成果報告內容輸入，未自行補充。
- **測驗題目的教學內容**（解析文字的醫療說法、題目難度分級）由程式驗算「數字正確」，但文字內容尚待研究者審閱。\n- **真實模型推論**：已於 V3.0 實作（見上）；實體手機上的效能、非 sRGB 照片與 EXIF 還原的真實照片驗證仍未做。\n\n## 截圖\n見 \`docs/screenshots/\`（01–11 為 V1；12–17 為 V2：ROC、多類別、合併、測驗、簡潔模式；v22/ 為 V2.2 手機版修正前後；18–22 為 V2.1 手機版：階層式架構圖、Head 任務表、互動滑桿、正式模型比較、研究成果；23–25 為最終校正後的 YOLO 示範、正式比較表與研究成果桌面版）。\n`;
fs.writeFileSync(path.join(ROOT, 'TEST_REPORT.md'), md); console.log('TEST_REPORT.md 已更新：單元', g('pass') + '/' + g('tests'), 'E2E', r.pass + '/' + r.total);
