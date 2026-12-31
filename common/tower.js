// tower.js：闖關塔。四選一的選擇題，答對一題往上爬一層，爬到塔頂就過關。
//
//   ❤️ 愛心   答錯扣一顆；愛心用完，這一局就停在那一層（成績照答對的題數算）
//   🔥 連勝   連續答對 3 題，補回一顆愛心（不會超過一開始的數量）
//   ✂️ 刪去法 按一下拿掉兩個錯的答案，一局能用幾次看 cfg.cuts
//
// cfg：{ hearts: 幾顆愛心, cuts: 刪去法幾次, questions: [...] }
// 一題：{ kind: 題型, passage: 短文（可以沒有）, prompt, choices, answer, explain, plain }
//   plain：考讀音的題目，畫面不加注音（不然一看就知道答案）
(() => {
'use strict';
const Kid = window.Kid;
const { el } = Kid;
const STREAK = 3;

Kid.engines.tower = (host, cfg, api) => {
  const qs = cfg.questions;
  const maxHearts = cfg.hearts || 3;
  const mistakes = [];
  const floors = [];          // 每一層的結果：'good'｜'bad'
  let hearts = maxHearts;
  let cuts = cfg.cuts ?? 1;
  let streak = 0;
  let correct = 0;
  let i = 0;

  // ---------------------------------------------------------------- 左邊的塔
  function drawTower() {
    const rows = [el('div', { class: 't-floor roof' + (i >= qs.length ? ' here' : '') }, el('span', { text: '🏆' }), el('small', { text: '塔頂' }))];
    for (let k = qs.length - 1; k >= 0; k--) {
      const state = floors[k] || (k === i ? 'here' : '');
      rows.push(el('div', { class: `t-floor ${state}` },
        el('span', { class: 't-no', text: `${k + 1}F` }),
        el('span', { class: 't-mark', text: state === 'good' ? '⭐' : state === 'bad' ? '💧' : state === 'here' ? '🧗' : '' })));
    }
    return el('aside', { class: 't-tower', 'aria-label': `闖關塔，現在在第 ${Math.min(i + 1, qs.length)} 層` }, ...rows);
  }

  function drawStatus() {
    return el('div', { class: 't-status' },
      el('span', { class: 't-hearts', title: '答錯會扣一顆愛心', text: '❤️'.repeat(hearts) + '🤍'.repeat(maxHearts - hearts) }),
      el('span', { class: 't-streak' + (streak ? ' on' : ''), title: `連續答對 ${STREAK} 題補一顆愛心`,
        text: streak ? `🔥 連對 ${streak}` : `🔥 連對 ${STREAK} 題補愛心` }));
  }

  // ---------------------------------------------------------------- 一層（一題）
  function show() {
    const q = qs[i];
    let locked = false;
    let moved = false;
    const go = () => { if (!moved) { moved = true; next(); } };
    const body = !!Kid.body?.active();
    api.progress(i, qs.length, `第 ${i + 1} 層 / 共 ${qs.length} 層`);

    const card = el('div', { class: 'q-card t-card' + (q.plain ? ' plain-han' : '') });
    card.append(el('div', { class: 'q-label', text: `第 ${i + 1} 層・${q.kind}` }));
    if (q.passage) card.append(el('div', { class: 't-passage', text: q.passage }));
    card.append(el('div', { class: 'q-prompt t-prompt', text: q.prompt }));

    const feedback = el('div', { class: 'feedback' });
    const longest = Math.max(...q.choices.map((c) => c.length));
    const touch = body ? Kid.body.choices(q.choices, (c) => choose(c)) : null;
    const buttons = touch ? touch.buttons : q.choices.map((c) => el('button', { class: 'choice', text: c, onclick: () => choose(c) }));

    const cutBtn = el('button', { class: 'btn ghost t-cut', type: 'button', disabled: cuts <= 0,
      title: '拿掉兩個錯的答案', text: `✂️ 刪去法（剩 ${cuts} 次）`, onclick: cut });
    const tools = el('div', { class: 't-tools' }, drawStatus(), cutBtn,
      el('span', { class: 't-tip', text: '👨‍👩‍👧 可以和旁邊的人一起想喔' }));

    function cut() {
      if (locked || cuts <= 0) return;
      cuts -= 1;
      Kid.sound.play('pick');
      const wrong = Kid.sample(buttons.filter((b) => b.textContent !== q.answer), 2);
      for (const b of wrong) { b.disabled = true; b.classList.add('gone'); }
      cutBtn.disabled = true;
      cutBtn.textContent = `✂️ 刪去法（剩 ${cuts} 次）`;
    }

    function choose(c) {
      if (locked) return;
      locked = true;
      cutBtn.disabled = true;
      const ok = c === q.answer;
      for (const b of buttons) {
        b.disabled = true;
        if (b.textContent === q.answer) b.classList.add('right');
        else if (b.textContent === c) b.classList.add('wrong');
      }
      floors[i] = ok ? 'good' : 'bad';
      let bonus = '';
      if (ok) {
        correct += 1;
        streak += 1;
        if (streak % STREAK === 0 && hearts < maxHearts) { hearts += 1; bonus = `🔥 連對 ${streak} 題，補回一顆愛心！`; }
        Kid.sound.play('right');
        feedback.className = 'feedback good';
        feedback.append(el('b', { text: '答對了！往上爬一層 🎉' }), bonus ? el('span', { text: bonus }) : '',
          q.explain ? el('span', { text: q.explain }) : '');
        api.later(go, q.explain ? 2600 : 1400);
      } else {
        streak = 0;
        hearts -= 1;
        Kid.sound.play('wrong');
        mistakes.push({ q: (q.passage ? `${q.passage}　` : '') + q.prompt, a: q.answer, explain: q.explain });
        feedback.className = 'feedback bad';
        const out = hearts <= 0;
        feedback.append(el('b', { text: `正確答案是「${q.answer}」` }), q.explain ? el('span', { text: q.explain }) : '',
          out ? el('span', { text: '💔 愛心用完了，休息一下再挑戰！' }) : '',
          el('button', { class: 'btn next', text: out || i === qs.length - 1 ? '看成績 ➜' : '下一層 ➜', onclick: go }));
        if (body) api.later(go, 6000);
      }
      tower.replaceWith(tower = drawTower());
      tools.firstChild.replaceWith(drawStatus());
    }

    const main = el('div', { class: 't-main' }, card, tools);
    if (touch) {
      touch.overlay.append(feedback);
      main.append(touch.node);
    } else {
      main.append(el('div', { class: 'choices' + (longest > 7 ? ' long' : '') + (q.plain ? ' plain-han' : '') }, ...buttons), feedback);
    }
    let tower = drawTower();
    host.className = 'play tower' + (body ? ' compact' : '');
    host.replaceChildren(tower, main);
  }

  function next() {
    i += 1;
    if (i < qs.length && hearts > 0) show();
    else finish();
  }

  function finish() {
    const top = floors.length === qs.length && hearts > 0;
    const ratio = correct / qs.length;
    api.finish({
      correct, total: qs.length, mistakes,
      stars: ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : 1,
      summary: top
        ? `🏆 登上塔頂！答對 ${correct} / ${qs.length} 題`
        : `爬到第 ${floors.length} 層，答對 ${correct} 題。下次一定能登頂！`,
    });
  }

  show();
};
})();
