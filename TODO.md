# 待完成事項

## 需要您提供／授權（阻塞項目）
- [x] GitHub 已連線並部署（Actions 執行成功）。
- [x] QR Code（PNG／SVG）已產生並以解碼器驗證。
- [ ] **用實體手機掃描 QR Code、開啟公開網址，確認可正常使用**（我的環境無法連到 github.io）。
- [ ] 建議將 repo 改名為 `AI-Research-Playground`（目前名稱開頭有 `-`），改名後需重產 QR Code。
- [ ] **研究數據確認**：`js/data/config.js` 的 `PG.RESEARCH`（168 張、82.7%、0.948、91.6%）請確認後把 `confirmed` 改為 `true`。
- [ ] **階層式分類細節確認**：`PG.HIERARCHY`（類別名稱、分類頭、公式）與 `PG.HIER_MOTIVATION`（研究動機）是否符合正式研究。
- [ ] **Himmel／Mochi 真實照片**（有權使用者）：放入 `assets/photos/`，並在 `js/data/scenes.js` 對應項目加 `photo` 欄位、把 `placeholder` 設為 `false`。
- [ ] 既有鸚鵡分類模型（二元、三類）、階層式鸚鵡模型、YOLO 模型與訓練程式（P2）。

## P1（尚未開發）
- [ ] 4.4 ROC Curve 與 AUROC（固定模擬資料、拖曳 Threshold、tied scores 與端點處理）
- [ ] 4.5 多類別混淆矩陣（3×3、4×4、Macro／Weighted）
- [ ] 模型架構動畫強化
- [ ] 公開網站實際部署、QR Code
- [ ] 離線備份壓縮檔（zip）

## P2（待素材）
- [ ] 真實照片、真實模型、ONNX Runtime Web 推論（見 docs/MODEL_INTEGRATION.md）
- [ ] `modelSection` 依 `res.source` 切換「教學模擬／真實推論」徽章

## 已知限制
- iPhone Safari 不支援網頁全螢幕 API（會顯示提示，可加入主畫面使用）。
- 「示意圖」為手繪 SVG，不代表真實鸚鵡外觀。
