/* ============================================================
 * 集中設定檔：研究數據、階層式架構文字、情境、模型比較
 * 之後要依正式研究修正，只需要改這個檔案。
 * ============================================================ */
var G = typeof window !== 'undefined' ? window : globalThis;
G.PG = G.PG || {};
var PG = G.PG;

/* ---------- 真實研究成果（正式公開前由研究者確認） ---------- */
PG.RESEARCH = {
  confirmed: false, // 研究者確認後改為 true，網站上的「待確認」標記會自動消失
  title: '口腔病灶 AI 影像辨識：正式測試集成果',
  items: [
    { label: '測試集', en: 'Test set', value: '168', unit: '張影像' },
    { label: '整體準確率', en: 'Accuracy', value: '82.7', unit: '%' },
    { label: '宏平均 AUROC', en: 'Macro AUROC', value: '0.948', unit: '' },
    { label: '高風險 Recall', en: 'High-risk Recall', value: '91.6', unit: '%' }
  ],
  notes: [
    '以上為研究團隊提供的正式測試集成果，公開前仍須由研究者確認。',
    '本網站不顯示正式研究的混淆矩陣、原始預測分數或影像，因為這些資料尚未提供，也不會自行推算或捏造。',
    '本研究成果為研究用途，不構成醫療診斷或治療建議。'
  ]
};

/* ---------- 階層式分類：教學範例與口腔病灶研究對照 ---------- */
PG.HIERARCHY = {
  parrot: {
    label: '鸚鵡教學範例',
    provisional: false,
    backbone: { name: '共享特徵擷取主幹', sub: 'Shared Backbone（教學示意）' },
    input: '輸入影像',
    heads: [
      { id: 'p1', title: 'Head 1', question: '是否為鳥類？', yes: '鳥類', no: '非鳥類', sliderLabel: 'p1：影像為鳥類的機率' },
      { id: 'p2', title: 'Head 2', question: '鳥類中，是自家鸚鵡嗎？', yes: '自家鸚鵡', no: '其他鳥類', sliderLabel: 'p2：在鳥類條件下，為自家鸚鵡的機率' },
      { id: 'p3', title: 'Head 3', question: '自家鸚鵡中，是 Mochi 嗎？', yes: 'Mochi', no: 'Himmel', sliderLabel: 'p3：在自家鸚鵡條件下，為 Mochi 的機率' }
    ],
    classes: [
      { key: 'nonBird', name: '非鳥類', formula: '1 − p1', color: '#64748b' },
      { key: 'otherBird', name: '其他鳥類', formula: 'p1 × (1 − p2)', color: '#16a34a' },
      { key: 'himmel', name: 'Himmel', formula: 'p1 × p2 × (1 − p3)', color: '#2f7de1' },
      { key: 'mochi', name: 'Mochi', formula: 'p1 × p2 × p3', color: '#d99a0b' }
    ],
    note: '此為鸚鵡教學範例，用來說明階層式分類的概念，並非已訓練完成的模型。'
  },
  oral: {
    label: '口腔病灶研究（暫定對照）',
    provisional: true,
    backbone: { name: 'ConvNeXt-Tiny', sub: '共享特徵擷取主幹（研究概念示意）' },
    input: '口腔影像',
    heads: [
      { id: 'p1', title: 'Head 1', question: '是否為異常？', yes: '異常', no: '正常', sliderLabel: 'p1：影像為異常的機率' },
      { id: 'p2', title: 'Head 2', question: '異常中，是高風險嗎？', yes: '高風險', no: '良性', sliderLabel: 'p2：在異常條件下，為高風險的機率' },
      { id: 'p3', title: 'Head 3', question: '高風險中，是口腔癌嗎？', yes: '口腔癌', no: 'OPMD', sliderLabel: 'p3：在高風險條件下，為口腔癌的機率' }
    ],
    classes: [
      { key: 'nonBird', name: '正常', formula: '1 − p1', color: '#64748b' },
      { key: 'otherBird', name: '良性', formula: 'p1 × (1 − p2)', color: '#16a34a' },
      { key: 'himmel', name: 'OPMD', formula: 'p1 × p2 × (1 − p3)', color: '#2f7de1' },
      { key: 'mochi', name: '口腔癌', formula: 'p1 × p2 × p3', color: '#c2410c' }
    ],
    note: '暫定教學對照：類別名稱、分類頭設定與公式是否完全符合正式研究的實作細節，待研究者確認。此為概念示意，不是診斷工具，也不代表任何模型的實際效能。'
  }
};

/* 階層式分類的研究動機（暫定說明，待研究者確認） */
PG.HIER_MOTIVATION = {
  provisional: true,
  items: [
    ['疾病本身有層級關係', '先分「正常／異常」，再分「良性／高風險」，最後才細分病灶種類。階層式架構把這個診斷思路直接放進模型。'],
    ['每個分類頭的問題更單純', '每個局部分類頭只回答一個二選一問題，比一次區分所有類別更容易學習與檢視。'],
    ['共用特徵，不重複計算', '影像只通過共享主幹一次，三個分類頭共用同一組特徵，而不是三個獨立模型依序執行。'],
    ['機率有清楚的合成方式', '最終類別機率由路徑機率相乘得到，四類機率加總恆為 100%。'],
    ['比較容易追查不確定性', '可以看是哪一個階段不確定（例如分不出良性或高風險），而不只看到一個最終標籤。']
  ],
  caution: '以上是研究動機的概念說明，不代表階層式分類一定優於其他架構；是否更好需要公平的對照實驗才能回答。'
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
  disclaimer: '本區比較的是「四種方法解決問題的方式」。因為沒有在相同資料與條件下做公平的對照實驗，不能據此宣稱哪一種模型全面優於其他模型。',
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
    { id: 'yolo', name: '模型三', en: 'YOLO Object Detection', sub: '物件偵測',
      input: '整張影像', output: '多組：邊界框座標＋類別＋信心分數',
      others: { v: 'partial', t: '部分支援。沒有目標就不畫框，但仍可能誤框。' },
      locate: { v: 'yes', t: '可以，輸出 Bounding Box。' }, multi: { v: 'yes', t: '可以，同一張圖可偵測多個物件。' },
      hier: { v: 'no', t: '標準 YOLO 沒有。' }, label: '物件框＋類別標註（成本最高）',
      pros: '能知道「在哪裡」與「有幾個」，適合多物件場景。', cons: '標註昂貴；需要 NMS 等後處理；小物件與遮擋仍具挑戰。',
      use: '需要定位、計數，或同一張圖有多個目標。' },
    { id: 'hier', name: '模型四', en: 'Hierarchical Classification', sub: '階層式分類（Our Approach）',
      input: '整張影像', output: '3 個分類頭的條件機率 → 路徑機率整合 → 4 個類別機率',
      others: { v: 'yes', t: '架構上有明確階段區分「非鳥類」與「其他鳥類」，效果仍取決於資料。' },
      locate: { v: 'no', t: '不能，仍是影像層級分類。' }, multi: { v: 'no', t: '不能，仍是整張影像單一結果。' },
      hier: { v: 'yes', t: '有：共享主幹＋多個局部分類頭。' }, label: '影像層級標籤，且標籤需能組成階層關係',
      pros: '診斷思路清楚、可看出哪一階段不確定、機率有明確合成方式。', cons: '需要設計合理的階層；上層判錯會影響下層路徑；效能需另外驗證。',
      use: '類別本身有自然層級關係，例如病灶分級。' }
  ]
};

/* ---------- 網站文字：教學模擬標示 ---------- */
PG.TEXT = {
  simBadge: '教學模擬',
  simNote: '此為預先設定的教學數值，不是真實模型推論結果。',
  uploadNote: '您上傳的影像僅在瀏覽器內預覽，不會上傳到任何伺服器。目前為「教學模擬模式」，沒有載入真實模型，因此無法對這張影像執行真實辨識，也不會產生假的機率。'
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
