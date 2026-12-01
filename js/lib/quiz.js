/* 測驗引擎（純函式，可在 Node 測試）。
 * 題庫（js/data/quiz.js）的每一題是 { id, area, level, tag, gen(r) }；gen 每次執行都會用亂數重新產生題目數據，
 * 並由程式計算正確答案。引擎負責：抽題、洗牌選項、解析作答、批改（含四捨五入誤差）。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QuizEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function ri(r, a, b) { return a + Math.floor(r() * (b - a + 1)); } // 含 a、b 的隨機整數
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  function shuffle(r, arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /** 由一題的定義產生一個「題目實例」。 */
  function instantiate(def, r) {
    var q = def.gen(r);
    var inst = Object.assign({ id: def.id, area: def.area, level: def.level, tag: def.tag }, q);
    if (inst.kind === 'mcq') {
      if (!inst.fixedOrder) {
        var order = shuffle(r, inst.choices.map(function (_, i) { return i; }));
        inst.choices = order.map(function (i) { return q.choices[i]; });
        inst.answerIndex = order.indexOf(q.answerIndex);
      }
    } else if (inst.kind === 'num') {
      if (inst.unit === 'count') inst.decimals = 0;
    }
    return inst;
  }

  /** 從題庫抽 count 題（同一種子 → 同一組題；每次挑戰用不同種子 → 題目與數值都重新產生） */
  function build(bank, opts) {
    var r = rng(opts.seed);
    var pool = bank.filter(function (d) { return d.area === opts.area && d.level === opts.level; });
    var chosen = shuffle(r, pool).slice(0, opts.count || 5);
    return chosen.map(function (d) { return instantiate(d, r); });
  }

  /** 解析數值作答：percent 題輸入百分比（可帶 %）；decimal 題輸入小數；count 題輸入整數 */
  function parseNumber(inst, raw) {
    var s = String(raw == null ? '' : raw).trim().replace(/％/g, '%');
    if (s === '') return { ok: false, error: '請先輸入答案' };
    if (inst.unit === 'percent') s = s.replace(/%$/, '').trim();
    if (inst.unit === 'count') { if (!/^\d+$/.test(s)) return { ok: false, error: '請輸入非負整數（人數）' }; return { ok: true, value: Number(s) }; }
    if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return { ok: false, error: '請輸入數字' + (inst.unit === 'percent' ? '（百分比，例如 94.9）' : '（小數，例如 0.052）') };
    return { ok: true, value: Number(s) };
  }

  /** 容許誤差：題目要求四捨五入到第 d 位，所以只要與精確值相差不超過 0.5 × 10^-d 即視為正確 */
  function tolerance(inst) { return 0.5 * Math.pow(10, -(inst.decimals || 0)) + 1e-9; }

  /** 批改。resp：mcq 為選項索引；num 為使用者輸入字串。 */
  function grade(inst, resp) {
    if (inst.kind === 'mcq') return { correct: resp === inst.answerIndex, answered: resp };
    var p = parseNumber(inst, resp);
    if (!p.ok) return { correct: false, invalid: true, error: p.error };
    var ok = inst.unit === 'count' ? p.value === inst.answer : Math.abs(p.value - inst.answer) <= tolerance(inst);
    var out = { correct: ok, value: p.value };
    if (!ok && inst.unit === 'percent' && Math.abs(p.value * 100 - inst.answer) <= tolerance(inst) * 100) out.hint = '您輸入的看起來是小數；這題要求輸入百分比（例如 94.9，而不是 0.949）。';
    if (!ok && inst.unit === 'decimal' && Math.abs(p.value / 100 - inst.answer) <= tolerance(inst)) out.hint = '您輸入的看起來是百分比；這題要求輸入小數（例如 0.052，而不是 5.2）。';
    return out;
  }

  function formatAnswer(inst) {
    if (inst.kind === 'mcq') return inst.choices[inst.answerIndex];
    if (inst.unit === 'percent') return inst.answer.toFixed(inst.decimals) + '%';
    if (inst.unit === 'decimal') return inst.answer.toFixed(inst.decimals);
    return inst.answer + ' 人';
  }
  function unitHint(inst) {
    if (inst.unit === 'percent') return '請輸入百分比，四捨五入到小數點後 ' + inst.decimals + ' 位（例如 94.9）';
    if (inst.unit === 'decimal') return '請輸入小數，四捨五入到小數點後 ' + inst.decimals + ' 位（例如 0.052）';
    return '請輸入整數（人數）';
  }

  return { rng: rng, ri: ri, pick: pick, shuffle: shuffle, instantiate: instantiate, build: build, parseNumber: parseNumber, tolerance: tolerance, grade: grade, formatAnswer: formatAnswer, unitHint: unitHint };
});
