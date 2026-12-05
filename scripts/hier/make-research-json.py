"""把兩個階層式模型的原始 PyTorch 研究結果（metrics.json／stage_metrics.csv／model_selection.json）整理成可公開的精簡摘要 models/parrot_hier_research.json。
只收「彙總指標」；不含逐張預測、manifest、檔案路徑或任何私人資料。用法：python make-research-json.py <研究結果資料夾（含 resnet18/、convnext_tiny/）>"""
import csv, json, os, sys
R = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../models/parrot_hier_research.json')
def head(m): return {k: m[k] for k in ('n', 'correct', 'accuracy', 'balanced_accuracy', 'macro_precision', 'macro_recall', 'macro_f1', 'macro_auroc')}
out = {'source': '原始 PyTorch 研究結果（研究者以訓練程式在本機評估）；不是在瀏覽器上重新評估', 'testN': 50, 'challengeN': 6,
       'selection': json.load(open(os.path.join(R, 'model_selection.json'), encoding='utf-8-sig')), 'models': {}}
for name in ('resnet18', 'convnext_tiny'):
    m = json.load(open(os.path.join(R, name, 'metrics.json'), encoding='utf-8-sig'))
    rows = list(csv.DictReader(open(os.path.join(R, name, 'stage_metrics.csv'), encoding='utf-8-sig')))
    st = {sp: [{'stage': r['stage'], 'n': int(r['n']), 'correct': int(r['correct']), 'accuracy': float(r['accuracy']), 'balancedAccuracy': float(r['balanced_accuracy']), 'macroF1': float(r['macro_f1']), 'auroc': float(r['macro_auroc']),
                'negativeRecall': float(r['negative_recall']), 'positiveRecall': float(r['positive_recall'])} for r in rows if r['split'] == sp] for sp in ('val', 'test')}
    out['models'][name] = {'bestEpoch': m['best_epoch'], 'validation': {'threeClass': head(m['validation']['three_class']), 'sixClass': head(m['validation']['six_class'])},
        'test': {'threeClass': head(m['test']['three_class']), 'sixClass': head(m['test']['six_class']), 'sixClassConfusion': m['test']['six_class']['confusion_matrix'], 'threeClassAggregateArgmaxAccuracy': m['test']['three_class_aggregate_argmax_accuracy']},
        'challenge': {'n': m['challenge']['n'], 'correct3Class': m['challenge']['correct_3class'], 'correct6Class': m['challenge']['correct_6class']}, 'stages': st}
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print('ok', os.path.getsize(OUT))
