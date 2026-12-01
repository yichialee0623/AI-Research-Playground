# 待完成事項

## 需要您提供／授權（阻塞項目）
- [x] GitHub 已連線並部署（Actions 執行成功）。
- [x] QR Code（PNG／SVG）已產生並以解碼器驗證。
- [ ] **用實體手機掃描 QR Code、開啟公開網址，確認可正常使用**（我的環境無法連到 github.io）。
- [x] repo 已改名為 `AI-Research-Playground`，QR Code 已用新網址重產。
- [x] 研究成果數據與階層式架構已依 115 年 11 月 22 日領航專題成果報告書確認（V2.1）。
- [ ] **階層式分類細節確認**：`PG.HIERARCHY`（類別名稱、分類頭、公式）與 `PG.HIER_MOTIVATION`（研究動機）是否符合正式研究。
- [ ] **Himmel／Mochi 真實照片**（有權使用者）：放入 `assets/photos/`，並在 `js/data/scenes.js` 對應項目加 `photo` 欄位、把 `placeholder` 設為 `false`。
- [ ] 既有鸚鵡分類模型（二元、三類）、階層式鸚鵡模型、YOLO 模型與訓練程式（P2）。

## V2 已完成
- [x] 二元：ROC／AUROC／Threshold、預測分數分布、Quiz（20 題）
- [x] 多類別：3×3／4×4 矩陣、One-vs-Rest、Macro／Micro／Weighted、合併為二元（高風險篩檢）、Quiz（20 題）
- [x] 簡潔模式、公式展開／收合、區域導覽、舊網址相容
- [x] 單元測試 25 項、E2E 61 項、Service Worker 快取版本更新、離線 ZIP

## 待辦（V2 之後）
- [ ] **請研究者審閱**：測驗題的醫療情境文字與解析、多類別／合併情境的口腔病灶教學說法（`js/data/quiz.js`、`js/data/config.js`）。
- [ ] **實體手機再次實測 V2.2**（Samsung／Chrome）：頁首、導覽、研究成果、4×4 矩陣、測驗、字體放大；並在現場網路先開過一次以啟用離線快取。
- [ ] 確認手機版截圖後，推送 V2.1＋V2.2（目前公開網站仍是 V2.0）。
- [ ] 模型架構動畫強化（Part 2）

## P2（待素材）
- [ ] 真實照片、真實模型、ONNX Runtime Web 推論（見 docs/MODEL_INTEGRATION.md）
- [ ] `modelSection` 依 `res.source` 切換「教學模擬／真實推論」徽章

## 已知限制
- iPhone Safari 不支援網頁全螢幕 API（會顯示提示，可加入主畫面使用）。
- 「示意圖」為手繪 SVG，不代表真實鸚鵡外觀。
