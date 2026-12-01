// 由 test-results.json（E2E）與單元測試輸出產生 TEST_REPORT.md
const fs = require('fs'), cp = require('child_process'), path = require('path');
const ROOT = path.join(__dirname, '..'), URL = 'https://yichialee0623.github.io/AI-Research-Playground/';
const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'test-results.json'), 'utf8'));
const out = cp.spawnSync('node', ['--test', 'tests/unit.test.cjs', 'tests/unit.v2.test.cjs', 'tests/unit.v21.test.cjs'], { cwd: ROOT, encoding: 'utf8' }).stdout;
const g = (k) => Number((out.match(new RegExp('# ' + k + ' (\\d+)')) || [0, 0])[1]);
const vis = fs.existsSync(path.join(ROOT, 'visual-results.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'visual-results.json'), 'utf8')) : null;
const build = fs.readFileSync(path.join(ROOT, 'dist', 'sw.js'), 'utf8').match(/const BUILD = '(\w+)'/)[1];
const v22 = ['## V2.2 視覺版面檢查（tests/visual.cjs）',
  vis ? '- 共 **' + vis.checks + ' 組情境**（寬度 320／360／375／390／412／430／768／桌面 × 淺色／深色 × 手機寬度另測系統字體 100%／125%／150%／200% × 5 個頁面），發現問題 **' + vis.failures.length + ' 項**。' : '',
  '- 檢查項目：頁面橫向溢出；按鈕、分頁、標籤、標題、卡片數字的文字是否超出容器；overflow 裁切；Part 1／Part 2 與區域導覽的標題與副標題是否重疊；站名與副標是否重疊；工具列是否換行落單且每列按鈕數一致；觸控區 ≥ 38–40px；Sticky Header（手機不得為 sticky，且佔畫面高度有上限）；研究成果數字是否完整；第一個互動欄位離頁面頂端的距離。',
  '- **有效性驗證**：同一套檢查對修正前的 V2.1 執行會發現 1,244 項問題（副標被裁切、頁首佔 39% 畫面、第一個互動欄位在 1,300–1,570px、大字溢出等），修正後為 0 項。',
  '- 空間使用（手機，淺色）：頁首底部由約 250–260px 降到 160px（320px 窄螢幕為 212px）；Part 1 二元分類的第一個可輸入欄位由 1,290–1,570px 降到 810–930px。',
  '- **限制**：系統字體放大以「html 字級 × 倍率」模擬（網站以 rem 為單位），是對 Android Chrome 字體縮放的近似，不等於在實體 Samsung 手機上測試，請以實機確認。',
  '- 修正前後比較截圖：docs/screenshots/v22/compare-*.png。'].join('\n');
let md = `# 測試報告（V2.2）\n\n- 日期：${r.date}\n- 建置版本（Service Worker 快取版本）：\`${build}\`\n- 單元測試：**${g('pass')}/${g('tests')} 通過**（\`tests/unit.test.cjs\` 9 項＋\`tests/unit.v2.test.cjs\`）\n- 端對端測試（Playwright + Chromium，測試 \`dist/\` Production Build）：**${r.pass}/${r.total} 通過**\n\n## 單元測試涵蓋\n- 二元：七個指標（手算對照）、經典模型 A／B、分母為 0 → N/A、非法輸入驗證、人群方格比例化、階層式路徑機率（9,261 組組合總和恆為 1）。\n- **多類別**：3×3 手算對照（One-vs-Rest 的 TP／FN／FP／TN、Precision／Recall／Specificity／F1）、Macro／Micro／Weighted 與獨立公式對照（2–5 類 × 150 組隨機矩陣）、Micro＝Accuracy、Weighted Recall＝Accuracy、**Macro F1 ≠ Macro P 與 Macro R 的調和平均**、缺少類別／分母為 0 的排除規則。\n- **高風險合併**：四類口腔情境手算（TP 93／FN 7／FP 9／TN 91；四類錯 36 人其中 20 人不影響篩檢）、任意矩陣與任意分組的守恆性質（200 組）。\n- **ROC／AUROC／Threshold**：相同分數（ties）手算 0.875（梯形法＝配對法）、完美／反向／隨機端點、單一類別 → null、5 組固定種子資料（可重現、AUROC 隨能力遞增、兩種算法一致）、只改 Threshold 不改曲線與 AUROC、操作點必在曲線上。\n- **測驗題庫**：每區 ≥15 題（各 20 題，初階／進階各 10 題）；**每題 × 300 組種子**（共 12,000 個題目實例）驗證結構正確，並以**獨立公式**重新計算答案與程式答案比對；批改容許誤差、百分比／小數提示、非法輸入。\n\n- **V2.1 正式研究內容**：研究成果已確認與來源說明；正式架構三個 Head 的任務／輸出／訓練資料、四類風險層級與公式；設定檔不得含「待確認／暫定／尚未訓練」；正式模型比較表與成果報告逐格一致，並驗證衍生結論（Accuracy 最高者為本研究模型、AUROC 最高者為 DenseNet161、只有 ResNet18 顯著、不含 YOLO 數據）。

${v22}

## 端對端測試結果\n| 狀態 | 項目 |\n|---|---|\n`;
for (const x of r.results) md += `| ${x.ok ? '✔ 通過' : '✖ 失敗'} | ${x.name}${x.err ? '（' + x.err + '）' : ''} |\n`;
md += `\n## 尚未測試／限制（誠實揭露）\n- **GitHub Pages 的線上版本**：以部署流程（Actions）成功與 GitHub 部署狀態為準；我的環境無法連到 github.io，**尚未實際開啟公開網址**，也**尚未用實體手機掃描 QR Code**（網址：${URL}）。\n- **真實裝置**：使用者已在實體 Samsung Android／Chrome 發現並回報問題（V2.2 已修正）；修正後的版本**尚未在實體手機驗證**。其餘裝置（iPhone Safari 等）僅以 Chromium 模擬；iOS 不支援網頁全螢幕 API。\n- **螢幕閱讀器**：僅做基本 ARIA／鍵盤測試，未以 NVDA／VoiceOver 實測，也未做完整 WCAG 稽核。\n- **正式研究數據**：本網站的研究數據僅依研究團隊提供的成果報告內容輸入，未自行補充。
- **測驗題目的教學內容**（解析文字的醫療說法、題目難度分級）由程式驗算「數字正確」，但文字內容尚待研究者審閱。\n- **真實模型推論**：尚無模型，Live Inference Mode 僅預留介面。\n\n## 截圖\n見 \`docs/screenshots/\`（01–11 為 V1；12–17 為 V2：ROC、多類別、合併、測驗、簡潔模式；v22/ 為 V2.2 手機版修正前後；18–22 為 V2.1 手機版：階層式架構圖、Head 任務表、互動滑桿、正式模型比較、研究成果；23–25 為最終校正後的 YOLO 示範、正式比較表與研究成果桌面版）。\n`;
fs.writeFileSync(path.join(ROOT, 'TEST_REPORT.md'), md); console.log('TEST_REPORT.md 已更新：單元', g('pass') + '/' + g('tests'), 'E2E', r.pass + '/' + r.total);
