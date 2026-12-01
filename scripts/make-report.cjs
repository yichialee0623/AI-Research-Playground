// 由 test-results.json（E2E）與單元測試輸出產生 TEST_REPORT.md
const fs = require('fs'), cp = require('child_process'), path = require('path');
const ROOT = path.join(__dirname, '..'), URL = 'https://yichialee0623.github.io/AI-Research-Playground/';
const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'test-results.json'), 'utf8'));
const out = cp.spawnSync('node', ['--test', 'tests/unit.test.cjs', 'tests/unit.v2.test.cjs', 'tests/unit.v21.test.cjs'], { cwd: ROOT, encoding: 'utf8' }).stdout;
const g = (k) => Number((out.match(new RegExp('# ' + k + ' (\\d+)')) || [0, 0])[1]);
const build = fs.readFileSync(path.join(ROOT, 'dist', 'sw.js'), 'utf8').match(/const BUILD = '(\w+)'/)[1];
let md = `# 測試報告（V2.1）\n\n- 日期：${r.date}\n- 建置版本（Service Worker 快取版本）：\`${build}\`\n- 單元測試：**${g('pass')}/${g('tests')} 通過**（\`tests/unit.test.cjs\` 9 項＋\`tests/unit.v2.test.cjs\`）\n- 端對端測試（Playwright + Chromium，測試 \`dist/\` Production Build）：**${r.pass}/${r.total} 通過**\n\n## 單元測試涵蓋\n- 二元：七個指標（手算對照）、經典模型 A／B、分母為 0 → N/A、非法輸入驗證、人群方格比例化、階層式路徑機率（9,261 組組合總和恆為 1）。\n- **多類別**：3×3 手算對照（One-vs-Rest 的 TP／FN／FP／TN、Precision／Recall／Specificity／F1）、Macro／Micro／Weighted 與獨立公式對照（2–5 類 × 150 組隨機矩陣）、Micro＝Accuracy、Weighted Recall＝Accuracy、**Macro F1 ≠ Macro P 與 Macro R 的調和平均**、缺少類別／分母為 0 的排除規則。\n- **高風險合併**：四類口腔情境手算（TP 93／FN 7／FP 9／TN 91；四類錯 36 人其中 20 人不影響篩檢）、任意矩陣與任意分組的守恆性質（200 組）。\n- **ROC／AUROC／Threshold**：相同分數（ties）手算 0.875（梯形法＝配對法）、完美／反向／隨機端點、單一類別 → null、5 組固定種子資料（可重現、AUROC 隨能力遞增、兩種算法一致）、只改 Threshold 不改曲線與 AUROC、操作點必在曲線上。\n- **測驗題庫**：每區 ≥15 題（各 20 題，初階／進階各 10 題）；**每題 × 300 組種子**（共 12,000 個題目實例）驗證結構正確，並以**獨立公式**重新計算答案與程式答案比對；批改容許誤差、百分比／小數提示、非法輸入。\n\n- **V2.1 正式研究內容**：研究成果已確認與來源說明；正式架構三個 Head 的任務／輸出／訓練資料、四類風險層級與公式；設定檔不得含「待確認／暫定／尚未訓練」；正式模型比較表與成果報告逐格一致，並驗證衍生結論（Accuracy 最高者為本研究模型、AUROC 最高者為 DenseNet161、只有 ResNet18 顯著、不含 YOLO 數據）。

## 端對端測試結果\n| 狀態 | 項目 |\n|---|---|\n`;
for (const x of r.results) md += `| ${x.ok ? '✔ 通過' : '✖ 失敗'} | ${x.name}${x.err ? '（' + x.err + '）' : ''} |\n`;
md += `\n## 尚未測試／限制（誠實揭露）\n- **GitHub Pages 的線上版本**：以部署流程（Actions）成功與 GitHub 部署狀態為準；我的環境無法連到 github.io，**尚未實際開啟公開網址**，也**尚未用實體手機掃描 QR Code**（網址：${URL}）。\n- **真實裝置**（iPhone Safari、Android Chrome）：僅以 Chromium 模擬 375px／768px 與觸控；iOS 不支援網頁全螢幕 API。\n- **螢幕閱讀器**：僅做基本 ARIA／鍵盤測試，未以 NVDA／VoiceOver 實測，也未做完整 WCAG 稽核。\n- **正式研究數據**：本網站的研究數據僅依研究團隊提供的成果報告內容輸入，未自行補充。
- **測驗題目的教學內容**（解析文字的醫療說法、題目難度分級）由程式驗算「數字正確」，但文字內容尚待研究者審閱。\n- **真實模型推論**：尚無模型，Live Inference Mode 僅預留介面。\n\n## 截圖\n見 \`docs/screenshots/\`（01–11 為 V1；12–17 為 V2：ROC、多類別、合併、測驗、簡潔模式；18–22 為 V2.1 手機版：階層式架構圖、Head 任務表、互動滑桿、正式模型比較、研究成果；23–25 為最終校正後的 YOLO 示範、正式比較表與研究成果桌面版）。\n`;
fs.writeFileSync(path.join(ROOT, 'TEST_REPORT.md'), md); console.log('TEST_REPORT.md 已更新：單元', g('pass') + '/' + g('tests'), 'E2E', r.pass + '/' + r.total);
