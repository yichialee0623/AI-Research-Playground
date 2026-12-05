# 模型②（三分類）在公開範例照片上的逐張真實推論結果

- 推論方式：Himmel／Mochi／Others ResNet18（PyTorch 原始權重，執行訓練程式實際的前處理：EXIF 轉正 → RGB → 等比例縮放＋補邊 → Normalize）。網站以 ONNX Runtime Web 在瀏覽器內推論，測試逐張與本表比對（機率差 < 1e-5）。
- 這是**單張結果，不是準確率**。這些照片有一部分與先前的私人驗證影像內容相同，不可當作新的獨立測試集；模型的正式測試成績是 50 張測試集的 94.00% Accuracy（見網站「模型效能、資料集與限制」）。
- 「人工標記」是照片內容；「模型預測」是模型在 Himmel／Mochi／Others 三個選項中取分數最高者。Others 是用特定的「其他」影像訓練的類別，不是「所有沒看過的東西」。
- 「同框」照片裡有兩隻鳥，單標籤模型只能給一個答案，結果不可靠；網站沒有修改任何機率。
- 「> 99.9%」「< 0.1%」表示非常接近但不等於 100%／0%；Softmax 分數是模型在三個選項之間的相對分數，不是絕對確定。

| 照片 | 人工標記 | Himmel | Mochi | Others | 模型預測 | 說明 |
|---|---|---:|---:|---:|---|---|
| himmel-01 | Himmel | 44.0% | 9.7% | 46.4% | Others | Himmel 在藍色鳥籠內 |
| himmel-02 | Himmel | 71.8% | 22.8% | 5.4% | Himmel | Himmel 站在飼料盒邊緣 |
| himmel-03 | Himmel | 58.1% | 8.9% | 33.0% | Himmel | Himmel 正面近照 |
| himmel-04 | Himmel | 87.2% | 1.3% | 11.5% | Himmel | Himmel 側面，白色及藍色羽毛 |
| himmel-05 | Himmel | 97.5% | 1.8% | 0.7% | Himmel | Himmel 低頭的近照 |
| mochi-01 | Mochi | 54.5% | 12.9% | 32.6% | Himmel | Mochi 在藍色鳥籠內 |
| mochi-02 | Mochi | 1.3% | 94.8% | 3.8% | Mochi | Mochi 站在藍色鳥籠上 |
| mochi-03 | Mochi | 23.2% | 58.8% | 17.9% | Mochi | Mochi 攀在藍色籠網上 |
| mochi-04 | Mochi | 0.7% | 88.2% | 11.1% | Mochi | Mochi 側面全身 |
| mochi-05 | Mochi | 1.9% | 88.8% | 9.2% | Mochi | Mochi 正面近照 |
| both-01 | Himmel 與 Mochi 同框 | 13.6% | 82.8% | 3.5% | Mochi | Himmel 與 Mochi 同框，兩隻都在畫面內 |
| both-02 | Himmel 與 Mochi 同框 | 14.4% | 25.0% | 60.6% | Others | Himmel 與 Mochi 同框，Mochi 在左側部分入鏡 |
| other-bird-01 | 其他鳥類 | 20.8% | 12.5% | 66.8% | Others | 兩隻鴿子，非 Himmel 或 Mochi |
| other-bird-02 | 其他鳥類 | 17.6% | 39.8% | 42.6% | Others | 灰色紅尾鸚鵡背面，非虎皮鸚鵡 |
| empty-cage-01 | 空鳥籠 | 6.3% | 10.2% | 83.5% | Others | 空鳥籠，內有棲木與玩具 |
| non-bird-01 | 非鳥類物品 | 9.4% | 10.1% | 80.5% | Others | 貓咪，非鳥類動物 |
| non-bird-02 | 非鳥類物品 | 12.1% | 14.8% | 73.1% | Others | 月亮，非鳥類物品 |
| non-bird-03 | 非鳥類物品 | 4.4% | 13.7% | 81.8% | Others | 岩石，非鳥類物品 |
| non-bird-04 | 非鳥類物品 | 5.3% | 4.0% | 90.7% | Others | 積木鳥及鳥類公仔，非真實鳥類 |
| non-bird-05 | 非鳥類物品 | 3.3% | 54.3% | 42.5% | Mochi | 黃色羊毛氈鳥，仿生物品，不是真鳥 |
| non-bird-06 | 非鳥類物品 | 55.1% | 6.7% | 38.2% | Himmel | 白色羊毛氈鳥，仿生物品，不是真鳥 |
