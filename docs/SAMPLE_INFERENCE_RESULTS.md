# 公開範例照片：逐張真實推論結果

- 推論方式：網站實際使用的 ResNet18 ONNX（onnxruntime-web，Chromium），與 PyTorch 原始權重逐張比對：**最大差異 0.047 個百分點（畫面四捨五入到 0.1%），21 張預測類別全部一致**。
- 這是**單張結果，不是準確率**。這些照片有 **部分與先前的私人驗證影像內容重疊，不可當作新的獨立測試集**；模型沒有原始獨立測試集的準確率數據。
- 「人工標記」是照片內容；「模型預測」是模型只能在 Himmel 與 Mochi 之間二選一的結果。非 Himmel／Mochi 的照片會被硬分到其中一類，這正是展示用途（封閉集合限制）。網站沒有修改任何機率。

| 照片 | 人工標記 | Himmel | Mochi | 模型預測 | 說明 |
|---|---|---:|---:|---|---|
| himmel-01 | Himmel | > 99.9% | < 0.1% | Himmel | Himmel 在藍色鳥籠內 |
| himmel-02 | Himmel | 99.9% | 0.1% | Himmel | Himmel 站在飼料盒邊緣 |
| himmel-03 | Himmel | 97.3% | 2.7% | Himmel | Himmel 正面近照 |
| himmel-04 | Himmel | 99.7% | 0.3% | Himmel | Himmel 側面，白色及藍色羽毛 |
| himmel-05 | Himmel | 99.9% | 0.1% | Himmel | Himmel 低頭的近照 |
| mochi-01 | Mochi | 0.7% | 99.3% | Mochi | Mochi 在藍色鳥籠內 |
| mochi-02 | Mochi | 0.1% | 99.9% | Mochi | Mochi 站在藍色鳥籠上 |
| mochi-03 | Mochi | 0.4% | 99.6% | Mochi | Mochi 攀在藍色籠網上 |
| mochi-04 | Mochi | < 0.1% | > 99.9% | Mochi | Mochi 側面全身 |
| mochi-05 | Mochi | < 0.1% | > 99.9% | Mochi | Mochi 正面近照 |
| both-01 | Himmel 與 Mochi 同框 | 12.0% | 88.0% | Mochi | Himmel 與 Mochi 同框，兩隻都在畫面內 |
| both-02 | Himmel 與 Mochi 同框 | 99.7% | 0.3% | Himmel | Himmel 與 Mochi 同框，Mochi 在左側部分入鏡 |
| other-bird-01 | 其他鳥類 | 92.7% | 7.3% | Himmel | 兩隻鴿子，非 Himmel 或 Mochi |
| other-bird-02 | 其他鳥類 | 91.6% | 8.4% | Himmel | 灰色紅尾鸚鵡背面，非虎皮鸚鵡 |
| empty-cage-01 | 空鳥籠 | 99.7% | 0.3% | Himmel | 空鳥籠，內有棲木與玩具 |
| non-bird-01 | 非鳥類物品 | 97.8% | 2.2% | Himmel | 貓咪，非鳥類動物 |
| non-bird-02 | 非鳥類物品 | 88.4% | 11.6% | Himmel | 月亮，非鳥類物品 |
| non-bird-03 | 非鳥類物品 | 96.7% | 3.3% | Himmel | 岩石，非鳥類物品 |
| non-bird-04 | 非鳥類物品 | 3.8% | 96.2% | Mochi | 積木鳥及鳥類公仔，非真實鳥類 |
| non-bird-05 | 非鳥類物品 | < 0.1% | > 99.9% | Mochi | 黃色羊毛氈鳥，仿生物品，不是真鳥 |
| non-bird-06 | 非鳥類物品 | 99.9% | 0.1% | Himmel | 白色羊毛氈鳥，仿生物品，不是真鳥 |

重新產生：`npm run build && node scripts/sample-results.cjs`（瀏覽器結果），再以 `python3 scripts/make-sample-results.py <PyTorch 結果>` 合併 PyTorch 比對並產生本檔。
