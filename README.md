# AI Research Playground｜人工智慧互動實驗室

2026/12/02 工業工程與工程管理學系專題展 — 口腔病灶 AI 影像辨識研究的互動教學網站。
純前端（HTML／CSS／JavaScript，**零相依套件、無需建置工具即可執行**），不需要資料庫、登入或任何付費服務。

- **Tab 1　AI Metrics Lab**：二元混淆矩陣計算器、受檢者分布視覺化、Accuracy 陷阱（模型 A vs B 與 6 種情境）、研究成果展示。
- **Tab 2　AI Model Playground**：以 Himmel 與 Mochi 示範二元分類、多類別分類、YOLO 物件偵測與**階層式分類（動態架構圖＋路徑機率計算器＋口腔病灶研究對照）**，以及四種模型綜合比較。

> 目前為 **Simulation Mode｜教學模擬**：沒有載入任何模型，所有模型輸出皆為預設教學數值或人工標註範例，並在畫面上明確標示。
> 本網站為教學用途，**不是醫療診斷工具**。

## 本機使用（離線）
| 平台 | 方式 |
|---|---|
| Windows | 雙擊 `啟動-Windows.bat` |
| macOS | 雙擊 `啟動-macOS.command`（若被擋：終端機執行 `chmod +x 啟動-macOS.command`） |
| 任何系統 | 直接用瀏覽器開啟 `dist/index.html`（`file://` 即可運作，不需要網路或伺服器） |
| 需要 PWA／Service Worker 時 | `node scripts/serve.mjs dist 8080`，開啟 http://localhost:8080/（或雙擊 `啟動-本機伺服器.command`） |

## 開發與建置
```bash
node scripts/build.mjs      # 產生 dist/（含 Service Worker 預快取清單）
node scripts/serve.mjs . 8080   # 直接伺服原始碼
node --test tests/unit.test.cjs # 單元測試
node tests/e2e.cjs              # 端對端測試（需 Playwright + Chromium，先 build）
```
## 專案結構
```
index.html            入口
css/style.css         視覺系統（淺色／深色）
js/lib/metrics.js     指標核心數學（純函式，可在 Node 測試）
js/data/config.js     ★ 集中設定：研究數據、階層式類別／公式／動機、情境、模型比較
js/data/scenes.js     8 張示意圖（SVG）與教學模擬輸出、人工標註框
js/inference.js       模型介接層（Simulation／Live adapter）
js/tab1.js, tab2.js   兩個分頁；js/app.js 外殼、主題、全螢幕、重設、hash 路由
sw.js                 Service Worker（離線）
dist/                 Production build（可直接部署或離線使用）
docs/                 MODEL_INTEGRATION.md、screenshots/
TEST_REPORT.md        測試報告；TODO.md 待完成事項
```
## 需要研究者確認／修改的地方（皆集中在 `js/data/config.js`）
- `PG.RESEARCH`：168 張、82.7%、0.948、91.6%；確認後 `confirmed: true`。
- `PG.HIERARCHY`：階層式分類的類別名稱、分類頭、公式、ConvNeXt-Tiny 說明（目前標示為「暫定」）。
- `PG.HIER_MOTIVATION`：階層式分類的研究動機。

## 公開網址與 QR Code
- 網址：<https://yichialee0623.github.io/-AI-Research-Playground/>
- QR Code：`assets/qr/qrcode.png`、`assets/qr/qrcode.svg`（內容已用解碼器驗證等於上述網址）

## 部署到 GitHub Pages
1. 建立 repository 並推送 `main`（`.github/workflows/pages.yml` 已備妥，會執行單元測試、建置並部署 `dist/`）。
2. Repository → Settings → Pages → Source 選 **GitHub Actions**。
3. 網址為 `https://<帳號>.github.io/<repo>/`。所有資源皆為相對路徑，子路徑部署已測試。
4. 取得網址後再產生 QR Code。

## 隱私與安全
- 所有計算在瀏覽器完成；上傳的影像只做本機預覽，不送往任何伺服器。
- repo 內沒有 API Key、帳密、模型權重或醫療影像；`.gitignore` 擋下常見權重格式，`build.mjs` 偵測到時會中止。
- 未取得授權的模型、照片與研究室資料不得加入本 repo。
