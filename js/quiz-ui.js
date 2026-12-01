/* 觀念挑戰 Quiz 介面：初階／進階、每次隨機 5 題、立即批改與解析、進度、得分、錯題複習、重新挑戰。
 * 不需登入、不收集姓名或個資、不儲存任何作答紀錄（狀態只存在目前頁面的記憶體）。 */
(function () {
  var el = PG.ui.el, COUNT = 5;
  var LEVELS = [['basic', '初階', '觀念與基本計算'], ['advanced', '進階', '綜合判讀與情境']];

  function qMatrix(mx) {
    var t = el('table', { class: 'qmatrix' }, el('caption', { class: 'sr-only' }, '混淆矩陣（列為實際、欄為預測）'),
      el('thead', {}, el('tr', {}, el('th', {}, ''), mx.colLabels.map(function (c) { return el('th', { scope: 'col' }, c); }))));
    var tb = el('tbody', {});
    mx.values.forEach(function (row, i) {
      tb.append(el('tr', {}, el('th', { scope: 'row' }, mx.rowLabels[i]), row.map(function (v, j) {
        var hl = mx.highlight && mx.highlight[0] === i && mx.highlight[1] === j;
        return el('td', { class: (i === j ? 'diag ' : '') + (hl ? 'hl' : '') }, hl ? el('span', {}, '■ 標示格（' + v + '）') : String(v));
      })));
    });
    t.append(tb); return el('div', { class: 'table-scroll' }, t);
  }

  function build(area, title) {
    var S = { phase: 'setup', level: 'basic', qs: [], i: 0, results: [] };
    var host = el('section', { class: 'card quiz', id: 'quiz-' + area, 'aria-labelledby': 'quiz-h-' + area });
    host.__quiz = S; // 供自動化測試讀取目前題目狀態（不影響使用者畫面）

    function head() { return el('div', { class: 'quiz-head' }, el('h3', { id: 'quiz-h-' + area }, '🎯 觀念挑戰 Quiz'), el('span', { class: 'badge sim' }, '◇ 題目數據皆為教學模擬')); }

    function setup() {
      host.innerHTML = ''; S.phase = 'setup';
      host.append(head(), el('p', {}, title + '：每次從題庫隨機抽出 ' + COUNT + ' 題，作答後立即批改並附完整解析。計算題的數字每次都會重新產生。'),
        el('div', { class: 'seg', role: 'radiogroup', 'aria-label': '選擇難度' }, LEVELS.map(function (l) {
          return el('button', { type: 'button', role: 'radio', 'aria-checked': S.level === l[0], 'aria-pressed': S.level === l[0], 'data-level': l[0], onclick: function () { S.level = l[0]; setup(); } }, l[1] + '　', el('small', {}, l[2]));
        })),
        el('p', { class: 'muted', style: 'margin-top:10px' }, '題型：單選題、數值填答題、混淆矩陣判讀題、指標計算題、醫療篩檢情境題。不需要登入，也不會記錄您的姓名或作答。'),
        el('button', { type: 'button', class: 'btn primary quiz-start', onclick: start }, '開始挑戰（' + COUNT + ' 題）'));
    }

    function start() {
      var seed = Math.floor(Math.random() * 2147483647);
      S.qs = QuizEngine.build(QuizBank.BANK, { area: area, level: S.level, count: COUNT, seed: seed }); S.i = 0; S.results = []; ask();
    }

    function progress() {
      var done = S.results.length, bar = el('div', { class: 'qprog' }, S.qs.map(function (_, k) {
        var r = S.results[k]; return el('span', { class: 'qdot' + (r ? (r.correct ? ' ok' : ' bad') : (k === S.i ? ' cur' : '')), title: '第 ' + (k + 1) + ' 題' + (r ? (r.correct ? '：答對' : '：答錯') : '') }, r ? (r.correct ? '✓' : '✕') : String(k + 1));
      }));
      return el('div', { class: 'qprogress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': S.qs.length, 'aria-valuenow': done, 'aria-label': '答題進度' },
        el('span', { class: 'qcount' }, '第 ' + (S.i + 1) + '／' + S.qs.length + ' 題'), bar,
        el('span', { class: 'muted' }, '已答 ' + done + ' 題，答對 ' + S.results.filter(function (r) { return r.correct; }).length + ' 題'));
    }

    function ask() {
      host.innerHTML = ''; S.phase = 'asking';
      var q = S.qs[S.i], submitted = false, resp = null, uid = 'q' + area + S.i;
      var submit = el('button', { type: 'button', class: 'btn primary quiz-submit', disabled: true }, '送出答案');
      var fb = el('div', { class: 'quiz-feedback', tabindex: '-1', 'aria-live': 'polite' }), err = el('div', { class: 'field-error', 'aria-live': 'polite' }), inputEl, optEls = [];
      var body = el('div', { class: 'qbody' });

      if (q.kind === 'num') {
        inputEl = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', class: 'num qinput', id: uid, 'aria-describedby': uid + '-hint' });
        inputEl.addEventListener('input', function () { submit.disabled = inputEl.value.trim() === ''; err.textContent = ''; inputEl.removeAttribute('aria-invalid'); });
        inputEl.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !submit.disabled) { e.preventDefault(); doSubmit(); } });
        body.append(el('label', { for: uid, class: 'qlabel' }, '您的答案'), el('div', { class: 'qinput-row' }, inputEl, el('span', { class: 'qunit' }, q.unit === 'percent' ? '%' : q.unit === 'count' ? '人' : '（小數）')),
          el('div', { class: 'muted', id: uid + '-hint' }, '⚠ ' + QuizEngine.unitHint(q)), err);
      } else {
        var fs = el('fieldset', { class: 'qopts' }, el('legend', { class: 'sr-only' }, '請選擇一個答案'));
        q.choices.forEach(function (c, k) {
          var r = el('input', { type: 'radio', name: uid, id: uid + '-' + k, value: k });
          r.addEventListener('change', function () { resp = k; submit.disabled = false; });
          var lab = el('label', { class: 'opt', for: uid + '-' + k }, r, el('span', { class: 'opt-text' }, c), el('span', { class: 'opt-mark' })); optEls.push(lab); fs.append(lab);
        });
        body.append(fs);
      }

      function doSubmit() {
        if (submitted) return;
        var g = QuizEngine.grade(q, q.kind === 'num' ? inputEl.value : resp);
        if (g.invalid) { err.textContent = g.error; inputEl.setAttribute('aria-invalid', 'true'); inputEl.focus(); return; }
        submitted = true; submit.remove();
        var yours = q.kind === 'num' ? inputEl.value.trim() : q.choices[resp];
        S.results.push({ q: q, correct: g.correct, yours: yours });
        if (q.kind === 'num') inputEl.disabled = true; else optEls.forEach(function (l, k) {
          l.querySelector('input').disabled = true; l.classList.toggle('right', k === q.answerIndex); l.classList.toggle('wrong', k === resp && k !== q.answerIndex);
          l.querySelector('.opt-mark').textContent = k === q.answerIndex ? '✔ 正確答案' : (k === resp ? '✖ 您的選擇' : '');
        });
        var last = S.i === S.qs.length - 1;
        fb.className = 'quiz-feedback ' + (g.correct ? 'right' : 'wrong');
        [el('h4', {}, g.correct ? '✔ 答對了！' : '✖ 答錯了'), el('p', {}, el('b', {}, '正確答案：'), QuizEngine.formatAnswer(q)), g.correct ? null : el('p', {}, el('b', {}, '您的答案：'), yours),
          g.hint ? el('p', { class: 'callout warn' }, g.hint) : null, el('div', { class: 'explain-box' }, el('b', {}, '解析　'), el('span', { style: 'white-space:pre-line' }, q.explain)),
          el('button', { type: 'button', class: 'btn primary quiz-next', onclick: function () { if (last) finish(); else { S.i++; ask(); } } }, last ? '查看結果' : '下一題 →')].filter(Boolean).forEach(function (n) { fb.append(n); });
        host.querySelector('.qprogress').replaceWith(progress()); fb.focus();
      }
      submit.addEventListener('click', doSubmit);

      host.append(head(), progress(),
        el('div', { class: 'qcard' }, el('div', { class: 'qtags' }, el('span', { class: 'qtag' }, q.tag), el('span', { class: 'qtag lv' }, q.level === 'basic' ? '初階' : '進階'), q.kind === 'num' ? el('span', { class: 'qtag' }, '數值題') : el('span', { class: 'qtag' }, '單選')),
          el('p', { class: 'qstem', style: 'white-space:pre-line' }, q.stem), q.matrix ? qMatrix(q.matrix) : null, body, el('div', { class: 'qactions' }, submit), fb));
      var first = host.querySelector('.qinput, .qopts input'); if (first && S.i === 0) { /* 不自動聚焦，避免手機鍵盤彈出遮住題目 */ }
    }

    function finish() {
      host.innerHTML = ''; S.phase = 'result';
      var ok = S.results.filter(function (r) { return r.correct; }).length, wrong = S.results.filter(function (r) { return !r.correct; });
      var msg = ok === S.results.length ? '全部答對！觀念非常紮實。' : ok >= 3 ? '不錯！再看看錯題的解析，就更穩了。' : '沒關係，先看錯題複習，再重新挑戰。';
      host.append(head(), el('div', { class: 'qscore', role: 'status' }, el('div', { class: 'score-big', id: 'quiz-score' }, ok + ' / ' + S.results.length), el('div', {}, msg, ' ', el('span', { class: 'muted' }, '（' + (S.level === 'basic' ? '初階' : '進階') + '）'))),
        el('ol', { class: 'qsummary' }, S.results.map(function (r) { return el('li', { class: r.correct ? 'ok' : 'bad' }, (r.correct ? '✔ ' : '✖ ') + r.q.tag + '：' + r.q.stem.split('\n')[0].slice(0, 46) + (r.q.stem.length > 46 ? '…' : '')); })),
        el('div', { class: 'qactions' },
          wrong.length ? el('button', { type: 'button', class: 'btn quiz-review', onclick: review }, '📖 錯題複習（' + wrong.length + '）') : null,
          el('button', { type: 'button', class: 'btn primary quiz-retry', onclick: start }, '🔄 重新挑戰（重新抽題與數值）'),
          el('button', { type: 'button', class: 'btn', onclick: setup }, '更換難度')));
    }

    function review() {
      host.innerHTML = ''; S.phase = 'review';
      var wrong = S.results.filter(function (r) { return !r.correct; });
      host.append(head(), el('h4', {}, '錯題複習（' + wrong.length + ' 題）'), ...wrong.map(function (r) {
        return el('div', { class: 'qcard review' }, el('div', { class: 'qtags' }, el('span', { class: 'qtag' }, r.q.tag)), el('p', { class: 'qstem', style: 'white-space:pre-line' }, r.q.stem), r.q.matrix ? qMatrix(r.q.matrix) : null,
          el('p', {}, el('b', {}, '您的答案：'), r.yours), el('p', {}, el('b', {}, '正確答案：'), QuizEngine.formatAnswer(r.q)), el('div', { class: 'explain-box' }, el('b', {}, '解析　'), el('span', { style: 'white-space:pre-line' }, r.q.explain)));
      }), el('div', { class: 'qactions' }, el('button', { type: 'button', class: 'btn', onclick: finish }, '← 回到成績'), el('button', { type: 'button', class: 'btn primary quiz-retry', onclick: start }, '🔄 重新挑戰')));
    }

    setup();
    return host;
  }

  PG.quizUI = { build: build };
})();
