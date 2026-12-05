/* ============================================================
 * 集中設定檔：研究數據、階層式架構文字、情境、模型比較
 * 之後要依正式研究修正，只需要改這個檔案。
 * ============================================================ */
var G = typeof window !== 'undefined' ? window : globalThis;
G.PG = G.PG || {};
var PG = G.PG;

/* ---------- 正式研究成果（資料來源：115 年 11 月 22 日領航專題成果報告書） ---------- */
PG.RESEARCH = {
  confirmed: true,
  title: '口腔病灶 AI 影像辨識：正式測試集成果',
  source: '資料來源：115 年 11 月 22 日領航專題成果報告書，獨立測試集正式評估結果。',
  items: [
    { label: '測試集', en: 'Test set', value: '168', unit: '張影像' },
    { label: '整體準確率', en: 'Accuracy', value: '82.7', unit: '%' },
    { label: '宏平均 AUROC', en: 'Macro AUROC', value: '0.948', unit: '' },
    { label: '高風險 Recall', en: 'High-risk Recall', value: '91.6', unit: '%', detail: '87/95' }
  ],
  highlight: '在 168 張獨立測試影像中，125 張異常影像皆未被模型判定為正常（0/125）。',
  // 五折交叉驗證是與獨立測試集不同的實驗，必須分開呈現
  cv: { title: '五折交叉驗證（與獨立測試集是不同的實驗）', label: '宏平均 AUROC', en: 'Macro AUROC, 5-fold CV', value: '0.943 ± 0.018',
    note: '這是五折交叉驗證的結果，與上方獨立測試集的 0.948 是兩項不同的實驗，請勿混用或互相比較。' },
  notes: [
    '本頁僅呈現成果報告書中的彙總指標，不顯示混淆矩陣、原始預測分數或醫療影像，也不自行推算未提供的數據。',
    '本研究成果為研究用途，不構成醫療診斷或治療建議。'
  ]
};

/* ---------- 正式模型比較（獨立測試集）：與本研究模型比較的雙尾 McNemar 檢定 ---------- */
PG.RESEARCH_COMPARE = {
  title: '正式研究模型比較（獨立測試集）',
  source: '資料來源：研究團隊提供的正式模型比較結果（獨立測試集）。',
  pNote: 'p-value 為各模型與本研究模型比較的雙尾 McNemar 檢定。',
  models: [
    { name: 'Hierarchical ConvNeXt-Tiny (Optuna)', ours: true, acc: 82.7, recall: 79.4, auc: 0.948, p: '—', sig: false },
    { name: 'Flat ConvNeXt-Tiny (Default)', acc: 78.0, recall: 58.8, auc: 0.929, p: '0.185', sig: false },
    { name: 'ResNet18', acc: 69.6, recall: 70.6, auc: 0.916, p: '<0.001', sig: true },
    { name: 'MobileNetV3-Large', acc: 76.8, recall: 50.0, auc: 0.932, p: '0.110', sig: false },
    { name: 'EfficientNet-B3', acc: 75.0, recall: 76.5, auc: 0.896, p: '0.053', sig: false },
    { name: 'DenseNet121', acc: 78.6, recall: 73.5, auc: 0.931, p: '0.265', sig: false },
    { name: 'DenseNet161', acc: 82.1, recall: 76.5, auc: 0.950, p: '1.000', sig: false }
  ],
  points: [
    '本研究模型（階層式 ConvNeXt-Tiny）的 Accuracy 在表中最高（82.7%）。',
    'DenseNet161 的 AUROC 為 0.950，略高於本研究模型的 0.948；兩者的 McNemar 檢定 p = 1.000，差異不顯著。',
    '只有 ResNet18 與本研究模型的差異達統計顯著（p < 0.001）。',
    '因此不能宣稱階層式模型在所有指標都勝過其他模型。',
    'Oral Cancer Recall 是口腔癌單一類別的 Recall，與 Part 1 的「高風險 Recall 91.6%」是不同的指標。',
    'YOLO：物件偵測教學示範。YOLO 不在上表的正式模型比較之中，本網站也不提供任何 YOLO 測試數據。'
  ]
};

/* ---------- 階層式分類：本研究正式架構（oral）與鸚鵡教學類比（parrot） ----------
 * 正式架構依據成果報告書：ImageNet 預訓練 ConvNeXt-Tiny 共享 Backbone（768 維特徵）＋三個平行的局部二元分類 Head（S1、S2、S3）
 * ＋Path Probability Integration。p1／p2／p3 在介面上的數值是「教學模擬」，不是正式模型的推論結果。 */
PG.HIERARCHY = {
  oral: {
    label: '🦷 本研究正式模型',
    formal: true,
    title: '本研究正式模型：階層式 ConvNeXt-Tiny',
    en: 'Our Approach — Hierarchical ConvNeXt-Tiny',
    backbone: { name: 'ConvNeXt-Tiny（ImageNet 預訓練）', sub: 'Shared Backbone・768 維影像特徵' },
    input: '輸入影像 Input Image',
    heads: [
      { id: 'p1', code: 'S1', title: 'Head 1（S1）', task: '正常 vs 異常', yes: '異常', no: '正常', output: 'p1 = 異常機率', train: '全部影像', trainShort: '訓練：全部影像', cond: '無條件機率', sliderLabel: 'p1：影像為異常的示範機率' },
      { id: 'p2', code: 'S2', title: 'Head 2（S2）', task: '良性 vs 高風險', yes: '高風險', no: '良性', output: 'p2 = 高風險機率（條件：異常）', train: '僅異常影像', trainShort: '訓練：僅異常影像', cond: '條件機率（異常中）', sliderLabel: 'p2：在異常條件下，為高風險的示範機率' },
      { id: 'p3', code: 'S3', title: 'Head 3（S3）', task: 'OPMD vs 口腔癌', yes: '口腔癌', no: 'OPMD', output: 'p3 = 口腔癌機率（條件：高風險）', train: '僅高風險影像', trainShort: '訓練：僅高風險影像', cond: '條件機率（高風險中）', sliderLabel: 'p3：在高風險條件下，為口腔癌的示範機率' }
    ],
    classes: [
      { key: 'nonBird', name: '正常', en: 'Normal', risk: '低風險', formula: '1 − p1', color: '#64748b' },
      { key: 'otherBird', name: '良性', en: 'Benign', risk: '中低風險', formula: 'p1 × (1 − p2)', color: '#16a34a' },
      { key: 'himmel', name: 'OPMD', en: 'OPMD', risk: '中高風險', formula: 'p1 × p2 × (1 − p3)', color: '#2f7de1' },
      { key: 'mochi', name: '口腔癌', en: 'Oral Cancer', risk: '高風險', formula: 'p1 × p2 × p3', color: '#c2410c' }
    ],
    intro: '本研究的正式模型是階層式 ConvNeXt-Tiny：以一個 ImageNet 預訓練的 ConvNeXt-Tiny 作為共享 Backbone，萃取 768 維影像特徵；三個平行的局部二元分類 Head（S1、S2、S3）共用這組特徵，分別處理「正常 vs 異常」、「良性 vs 高風險」、「OPMD vs 口腔癌」；最後以 Path Probability Integration 整合成四類機率，取機率最大者作為分類結果，並對應低、中低、中高、高四級風險。',
    keyFacts: [
      '三個 Head 平行接收同一個共享 Backbone 輸出的特徵（不是三個獨立 CNN，也不是三個不同的 ConvNeXt 模型）。',
      '三個 Head 的訓練資料範圍不同：S1 使用全部影像、S2 只使用異常影像、S3 只使用高風險影像。',
      'S2 與 S3 的機率具有條件式意義：p2 是「在異常條件下」為高風險的機率，p3 是「在高風險條件下」為口腔癌的機率，都不是對所有影像的無條件機率。',
      '最後以路徑機率整合成四類輸出，四類機率相加為 100%；各階段保留機率資訊，不是每一階段都直接以 0.5 門檻硬性分類。'
    ],
    note: '架構依據本研究的正式模型。滑桿的機率數值為教學模擬，不是正式研究模型的實際推論；本頁不是診斷工具。'
  },
  parrot: {
    label: '🦜 鸚鵡階層式教學模擬',
    formal: false,
    title: '教學模擬：五階段、六類別的鸚鵡階層式分類',
    en: 'Teaching simulation of the 5-stage, 6-leaf parrot hierarchy',
    backbone: { name: '共享 Backbone', sub: 'Shared Backbone（教學模擬，不是真實模型）' },
    input: '輸入影像 Input Image',
    /* 正類定義與真實模型 ④ 完全一致：S1 Bird、S2 Parrot、S3 Budgerigar、S4 Own Budgerigar、S5 Himmel（p5 是 Himmel，不是 Mochi） */
    heads: [
      { id: 'p1', code: 'S1', title: 'S1', task: 'Bird vs Non-Bird', yes: 'Bird', no: 'Non-Bird', trainShort: '全部影像', cond: '無條件機率', sliderLabel: 'p1：影像為鳥類（Bird）的示範機率' },
      { id: 'p2', code: 'S2', title: 'S2', task: 'Parrot vs Other Bird', yes: 'Parrot', no: 'Other Bird', trainShort: '僅鳥類影像', cond: '條件：是鳥類', sliderLabel: 'p2：在鳥類條件下，為鸚鵡（Parrot）的示範機率' },
      { id: 'p3', code: 'S3', title: 'S3', task: 'Budgerigar vs Other Parrot', yes: 'Budgerigar', no: 'Other Parrot', trainShort: '僅鸚鵡影像', cond: '條件：是鸚鵡', sliderLabel: 'p3：在鸚鵡條件下，為虎皮鸚鵡（Budgerigar）的示範機率' },
      { id: 'p4', code: 'S4', title: 'S4', task: 'Own vs Other Budgerigar', yes: 'Own Budgerigar', no: 'Other Budgerigar', trainShort: '僅虎皮鸚鵡影像', cond: '條件：是虎皮鸚鵡', sliderLabel: 'p4：在虎皮鸚鵡條件下，為自家鸚鵡（Own Budgerigar）的示範機率' },
      { id: 'p5', code: 'S5', title: 'S5', task: 'Himmel vs Mochi', yes: 'Himmel', no: 'Mochi', trainShort: '僅自家鸚鵡影像', cond: '條件：是自家鸚鵡', sliderLabel: 'p5：在自家鸚鵡條件下，為 Himmel（不是 Mochi）的示範機率' }
    ],
    /* 依路徑由淺到深排列；在 HierLib.LEAVES 中的索引為 5 − 位置 */
    classes: [
      { key: 'Non_Bird', name: 'Non-Bird', en: '非鳥類', formula: '1 − p1', color: '#64748b' },
      { key: 'Other_Bird', name: 'Other Bird', en: '其他鳥類', formula: 'p1 × (1 − p2)', color: '#16a34a' },
      { key: 'Other_Parrot', name: 'Other Parrot', en: '其他鸚鵡', formula: 'p1 × p2 × (1 − p3)', color: '#0e7490' },
      { key: 'Other_Budgerigar', name: 'Other Budgerigar', en: '其他虎皮鸚鵡', formula: 'p1×p2×p3×(1 − p4)', color: '#7c3aed' },
      { key: 'Mochi', name: 'Mochi', en: 'Mochi', formula: 'p1×p2×p3×p4×(1 − p5)', color: '#d99a0b' },
      { key: 'Himmel', name: 'Himmel', en: 'Himmel', formula: 'p1 × p2 × p3 × p4 × p5', color: '#2f7de1' }
    ],
    intro: '與目前的真實鸚鵡模型相同的架構：一個共享 Backbone 同時接五個平行的二元分類頭——是鳥嗎？是鸚鵡嗎？是虎皮鸚鵡嗎？是自家的嗎？是 Himmel 嗎？再把五個條件機率沿路徑相乘，得到六個最終類別，取最大者為最終預測，並對應回 Himmel／Mochi／Others 三類。',
    keyFacts: [],
    note: '這是預先設定的教學模擬：所有數值都是教學用示意數據，不是真實模型對影像的推論，也不會下載或執行任何模型。想看真實模型，請切換到「鸚鵡真實模型」。'
  }
};

/* 為什麼本研究採用階層式分類（依成果報告書整理） */
PG.HIER_MOTIVATION = {
  items: [
    ['符合病灶風險層級', '正常、良性、OPMD、口腔癌具有不同的風險層級，因此將四類分類拆成三個局部二元分類任務。'],
    ['共享特徵擷取主幹', '三個分類 Head 共用 ConvNeXt-Tiny Backbone，避免重複建立三個獨立影像特徵擷取模型。'],
    ['保留階段機率', '使用 Path Probability Integration 整合各階段機率，而非每一階段直接採用固定門檻進行硬性分類。'],
    ['同時提供分類與風險資訊', '最終輸出四類病灶機率，並對應低、中低、中高與高四級風險。'],
    ['已完成實際研究驗證', '本研究使用獨立測試集進行評估，並與扁平式 ConvNeXt-Tiny 及其他 CNN 架構比較。']
  ],
  caution: '以上是本研究選擇此架構的理由，不代表階層式分類在所有情況下都優於其他模型。實際比較結果請見「綜合比較」：例如 DenseNet161 的 AUROC（0.950）略高於本研究模型（0.948）。'
};

/* ---------- Accuracy 陷阱：預設情境 ---------- */
PG.SCENARIOS = [
  { id: 'trap', name: '經典陷阱', people: '1,000 人，其中 10 人高風險',
    a: { tp: 0, fn: 10, fp: 0, tn: 990 }, b: { tp: 9, fn: 1, fp: 50, tn: 940 },
    lesson: '模型 A 只是把每個人都判成「正常」，Accuracy 高達 99%，卻一個高風險者都沒找到（Recall 0%）。模型 B 的 Accuracy 較低，但抓到 9 位高風險者，代價是 50 位誤報需要複檢。篩檢工具通常更在意「不要漏掉」，但也要評估誤報造成的複檢成本，這是取捨，不是只有一個標準答案。' },
  { id: 'perfect', name: '完美模型', people: '1,000 人，其中 100 人高風險',
    a: { tp: 100, fn: 0, fp: 0, tn: 900 }, b: { tp: 80, fn: 20, fp: 45, tn: 855 },
    lesson: '完美模型的 FN 與 FP 都是 0，所有指標都是 100%。真實世界幾乎不存在完美模型，所以我們才需要用不同指標了解模型「錯在哪裡」。' },
  { id: 'balanced', name: '類別平衡', people: '1,000 人，高風險與低風險各 500 人',
    a: { tp: 450, fn: 50, fp: 60, tn: 440 }, b: { tp: 400, fn: 100, fp: 20, tn: 480 },
    lesson: '當兩類人數相當時，Accuracy 比較有參考價值，但兩個模型的錯誤型態仍然不同：A 漏判較少，B 誤報較少。要選哪一個，取決於漏判與誤報哪一種代價更高。' },
  { id: 'imbalanced', name: '類別嚴重不平衡', people: '10,000 人，其中 20 人高風險',
    a: { tp: 0, fn: 20, fp: 0, tn: 9980 }, b: { tp: 16, fn: 4, fp: 300, tn: 9680 },
    lesson: '高風險者只佔 0.2%，「全部判正常」的模型 Accuracy 高達 99.8%。類別越不平衡，Accuracy 越容易讓人誤判模型的價值。模型 B 的 Precision 很低，表示多數警示是誤報，實務上需要二階段複檢流程搭配。' },
  { id: 'highprec', name: '高 Precision、低 Recall', people: '1,000 人，其中 100 人高風險',
    a: { tp: 30, fn: 70, fp: 3, tn: 897 }, b: { tp: 70, fn: 30, fp: 30, tn: 870 },
    lesson: '模型 A 很少誤報（Precision 約 91%），但只找到 30% 的高風險者。它「喊了就很準，但喊得太少」，不適合單獨作為篩檢工具。' },
  { id: 'highrec', name: '高 Recall、低 Precision', people: '1,000 人，其中 100 人高風險',
    a: { tp: 95, fn: 5, fp: 300, tn: 600 }, b: { tp: 70, fn: 30, fp: 30, tn: 870 },
    lesson: '模型 A 幾乎不漏判（Recall 95%），但每 4 個警示就有約 3 個是誤報。若複檢成本低，這可能可以接受；若複檢昂貴或造成焦慮，就需要權衡。極端例子：把所有人都判高風險，Recall 會是 100%，但毫無用處。' },
  { id: 'custom', name: '自訂情境', people: '自行輸入兩個模型的混淆矩陣', custom: true,
    a: { tp: 0, fn: 10, fp: 0, tn: 990 }, b: { tp: 9, fn: 1, fp: 50, tn: 940 },
    lesson: '修改任何一格，觀察 Accuracy、Recall、Precision 之間如何此消彼長。' }
];

/* ---------- 四種模型綜合比較 ---------- */
PG.MODEL_COMPARE = {
  disclaimer: '下方是「四種方法解決問題的方式」的概念比較（教學用途），不是實驗結果，不能據此宣稱哪一種方法全面優於其他方法。本研究實際進行的模型實驗比較請見上方「正式研究模型比較」。',
  rows: [
    ['input', '模型輸入'], ['output', '模型輸出'], ['others', '是否支援非目標類別'], ['locate', '是否能定位物件'],
    ['multi', '是否支援同時辨識多個物件'], ['hier', '是否具備階層式分類結構'], ['label', '所需標註資料'],
    ['pros', '優勢'], ['cons', '限制'], ['use', '適合的應用情境']
  ],
  models: [
    { id: 'binary', name: '模型一', en: 'Binary Classification', sub: '二元分類',
      input: '整張影像', output: '2 個類別機率（Himmel／Mochi）',
      others: { v: 'no', t: '不支援。封閉集合，一定要在 Himmel 與 Mochi 中二選一。' },
      locate: { v: 'no', t: '不能，只給整張影像一個結果。' }, multi: { v: 'no', t: '不能，一張圖一個標籤。' },
      hier: { v: 'no', t: '沒有。' }, label: '影像層級標籤（2 類）',
      pros: '最簡單、標註成本低、容易訓練與解釋。', cons: '遇到貓咪或陌生鳥也會硬選一個，且可能信心很高。',
      use: '輸入保證只會是兩個目標之一的受控環境。' },
    { id: 'multi', name: '模型二', en: 'Multi-class Classification', sub: '多類別分類',
      input: '整張影像', output: '3 個類別機率（Himmel／Mochi／Others）',
      others: { v: 'partial', t: '部分支援。有 Others 類別，但仍受訓練資料涵蓋範圍限制。' },
      locate: { v: 'no', t: '不能。' }, multi: { v: 'no', t: '不能，仍是整張影像單一結果。' },
      hier: { v: 'no', t: '沒有，三類在同一層。' }, label: '影像層級標籤（3 類），需收集具代表性的 Others 影像',
      pros: '能表達「都不是」，比二元分類更貼近真實情境。', cons: 'Others 太雜，訓練資料很難涵蓋所有未知影像。',
      use: '輸入可能含少量非目標影像的情境。' },
    { id: 'yolo', name: '模型三', en: 'YOLO Object Detection', sub: '物件偵測（教學示範）',
      input: '整張影像', output: '多組：邊界框座標＋類別＋信心分數',
      others: { v: 'partial', t: '部分支援。沒有目標就不畫框，但仍可能誤框。' },
      locate: { v: 'yes', t: '可以，輸出 Bounding Box。' }, multi: { v: 'yes', t: '可以，同一張圖可偵測多個物件。' },
      hier: { v: 'no', t: '標準 YOLO 沒有。' }, label: '物件框＋類別標註（成本最高）',
      pros: '能知道「在哪裡」與「有幾個」，適合多物件場景。', cons: '標註昂貴；需要 NMS 等後處理；小物件與遮擋仍具挑戰。',
      use: '需要定位、計數，或同一張圖有多個目標。' },
    { id: 'hier', name: '模型四', en: 'Hierarchical Classification', sub: '階層式分類（Our Approach）',
      input: '整張影像', output: '3 個分類頭的條件機率 → 路徑機率整合 → 4 個類別機率',
      others: { v: 'yes', t: '有：第一個 Head 先判斷是否為目標，再逐層細分；效果仍取決於資料。' },
      locate: { v: 'no', t: '不能，仍是影像層級分類。' }, multi: { v: 'no', t: '不能，仍是整張影像單一結果。' },
      hier: { v: 'yes', t: '有：共享主幹＋多個局部分類頭。' }, label: '影像層級標籤，且標籤需能組成階層關係',
      pros: '診斷思路清楚、可看出哪一階段不確定、機率有明確合成方式。', cons: '需要設計合理的階層；上層判錯會影響下層路徑。',
      use: '類別本身有自然層級關係，例如病灶分級。' }
  ]
};

/* ---------- 網站文字：教學模擬標示 ---------- */
PG.TEXT = {
  simBadge: '教學模擬',
  simNote: '此為預先設定的教學數值，不是正式研究模型的推論結果。',
  uploadNote: '您上傳的影像僅在瀏覽器內預覽，不會上傳到任何伺服器，也不會被儲存。這個模型目前為教學模擬，沒有對上傳影像執行真實辨識，也不會產生假的機率。只有「① 二元分類」與「② 多類別分類」（Himmel／Mochi ResNet18）會在您的瀏覽器內對上傳影像執行真實推論。',
};

/* ============================================================
 * V2：多類別混淆矩陣情境（皆為教學模擬資料；列＝實際，欄＝預測）
 * ============================================================ */
PG.MULTI_SCENARIOS = [
  { id: 'oral4', name: '四類口腔病灶（模擬）', desc: '正常、良性、OPMD、口腔癌。示範四類錯誤與高風險篩檢錯誤的差異。',
    names: ['正常', '良性', 'OPMD', '口腔癌'], highRisk: [2, 3],
    m: [[46, 3, 1, 0], [4, 38, 6, 2], [1, 5, 36, 8], [0, 1, 5, 44]] },
  { id: 'parrot3', name: 'Himmel／Mochi／Others', desc: '三類鸚鵡分類（模擬）。',
    names: ['Himmel', 'Mochi', 'Others'], highRisk: [0, 1],
    m: [[42, 5, 3], [4, 40, 6], [2, 3, 45]] },
  { id: 'balanced', name: '類別平衡', desc: '三個類別人數相同，Accuracy、Macro 與 Weighted 幾乎一致。',
    names: ['類別 A', '類別 B', '類別 C'], highRisk: [2],
    m: [[45, 3, 2], [4, 44, 2], [3, 3, 44]] },
  { id: 'imbalanced', name: '類別不平衡', desc: '多數類別 200 人、少數類別只有 20 與 10 人：Accuracy 看似不錯，Macro Recall 卻很低。',
    names: ['多數類', '少數類 1', '少數類 2'], highRisk: [1, 2],
    m: [[194, 4, 2], [8, 9, 3], [5, 2, 3]] },
  { id: 'perfect', name: '完美分類', desc: '所有人都分對：每個指標都是 100%。',
    names: ['正常', '良性', 'OPMD', '口腔癌'], highRisk: [2, 3],
    m: [[40, 0, 0, 0], [0, 40, 0, 0], [0, 0, 40, 0], [0, 0, 0, 40]] },
  { id: 'custom', name: '自訂類別與數值', desc: '自行修改類別名稱、數值，也可切換 3×3 或 4×4。', custom: true,
    names: ['類別 A', '類別 B', '類別 C', '類別 D'], highRisk: [2, 3],
    m: [[30, 5, 3, 2], [4, 28, 5, 3], [2, 6, 27, 5], [1, 2, 4, 33]] }
];

/* 多類別計算規則（顯示於網站） */
PG.MULTI_RULES = [
  ['One-vs-Rest', '算某一類時，把它當成「陽性」，其餘所有類別合併成「陰性」，就能得到這一類自己的 TP、FN、FP、TN。'],
  ['分母為 0', '若某個指標的分母為 0（例如某類別從未被預測，Precision 的分母 TP＋FP 為 0），該指標顯示 N/A，不會當成 0。'],
  ['缺少類別', '某類別實際人數為 0 時，它的 Recall 是 N/A。Macro 與 Weighted 平均只納入「有定義」的類別，被排除的類別會在平均旁邊標出。'],
  ['Weighted 的權重', '權重＝各類別的實際人數（support）；若有類別被排除，剩下類別的權重會重新正規化。'],
  ['Macro F1 ≠ 調和平均', 'Macro F1 是「各類別 F1 的算術平均」，不是「Macro Precision 與 Macro Recall 的調和平均」。兩者通常不同，網站會同時列出讓您比較。'],
  ['Micro 平均', 'Micro 先把所有類別的 TP、FP、FN 加總再算。單標籤多類別分類中，Micro Precision＝Micro Recall＝Micro F1＝Accuracy。']
];

/* ============================================================
 * V2：ROC 教學模擬資料（固定種子，可重現；分數與標籤由 ROC.simulate 產生）
 * ============================================================ */
PG.ROC_PRESETS = [
  { id: 'random', name: '隨機猜測', desc: '陽性與陰性的分數分布幾乎重疊，AUROC 約 0.5。', seed: 14, nPos: 60, nNeg: 140, base: 0.5, sep: 0.0, sd: 0.18 },
  { id: 'weak', name: '辨識能力弱', desc: '兩群分數有一些差距，但重疊很多。', seed: 11, nPos: 60, nNeg: 140, base: 0.42, sep: 0.12, sd: 0.17 },
  { id: 'medium', name: '辨識能力中等', desc: '兩群大致分開，仍有明顯重疊區。', seed: 23, nPos: 60, nNeg: 140, base: 0.38, sep: 0.24, sd: 0.15 },
  { id: 'strong', name: '辨識能力強', desc: '兩群分得很開，只有少數重疊。', seed: 31, nPos: 60, nNeg: 140, base: 0.30, sep: 0.40, sd: 0.12 },
  { id: 'near', name: '近乎完美', desc: '幾乎沒有重疊，AUROC 接近 1。', seed: 47, nPos: 60, nNeg: 140, base: 0.22, sep: 0.56, sd: 0.08 }
];

if (typeof module === 'object' && module.exports) module.exports = PG;
