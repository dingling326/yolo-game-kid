// engines.js：三種玩法。九個遊戲都是「題庫 + 其中一種玩法」。
//
//   quiz   選擇題：看（或聽）題目，從幾個答案裡選一個
//   match  翻翻樂：翻兩張牌，配成一對
//   order  排排看：把打亂的字母或語詞，一個一個點回正確的順序
//
// 每種玩法都是 engine(host, cfg, api)：
//   host  放畫面的元素
//   cfg   這一局的題目（games/*.js 的 build() 做出來的）
//   api   { progress(做了幾題, 共幾題, 文字), later(fn, 毫秒), finish(結果) }
//         結果：{ correct, total, mistakes: [{q, a, explain}], stars?, summary?, learned? }
(() => {
'use strict';
const Kid = window.Kid;
const { el } = Kid;

const speaker = (say) => el('button', { class: 'speaker', onclick: say, title: '再聽一次' }, '🔊', el('small', { text: '再聽一次' }));
const nextButton = (isLast, go) => el('button', { class: 'btn next', text: isLast ? '看成績 ➜' : '下一題 ➜', onclick: go });

// ================================================================ 選擇題
// 一題：{ label, emoji, prompt, big, compare: [左, 右], audio, lang, reveal, choices, answer, explain, review }
Kid.engines.quiz = (host, cfg, api) => {
  const qs = cfg.questions;
  const mistakes = [];
  let i = 0;
  let correct = 0;

  function show() {
    const q = qs[i];
    let locked = false;
    let moved = false;
    const go = () => { if (!moved) { moved = true; next(); } };     // 按鈕和自動換題只會算一次
    const body = !!Kid.body?.active();        // 體感開著：答案變成攝影機畫面上的大泡泡，用手去碰
    api.progress(i, qs.length);

    const card = el('div', { class: 'q-card' });
    if (q.label) card.append(el('div', { class: 'q-label', text: q.label }));
    const reveal = q.reveal ? el('div', { class: 'q-reveal', text: q.reveal, hidden: true }) : null;
    if (q.audio) {
      const say = () => Kid.speak(q.audio, q.lang || 'en-US', 0.8, true);
      const row = el('div', { class: 'q-audio' }, speaker(say));
      if (reveal) row.append(el('button', { class: 'link', text: '聽不到？看文字', onclick: () => { reveal.hidden = false; } }));
      card.append(row);
      if (!window.speechSynthesis && reveal) reveal.hidden = false;      // 這個瀏覽器不能唸：直接給文字
      api.later(say, 400);
    }
    if (q.compare) {
      card.append(el('div', { class: 'q-compare' },
        el('div', { class: 'cmp-box', text: q.compare[0] }),
        el('div', { class: 'cmp-sign', text: '？' }),
        el('div', { class: 'cmp-box', text: q.compare[1] })));
    }
    if (q.emoji) card.append(el('div', { class: 'q-emoji', text: q.emoji }));
    if (q.prompt) card.append(el('div', { class: 'q-prompt' + (q.big ? ' big' : ''), text: q.prompt }));
    if (reveal) card.append(reveal);

    const feedback = el('div', { class: 'feedback' });
    const longest = Math.max(...q.choices.map((c) => c.length));
    const layout = q.choices.length === 3 ? ' three' : longest > 7 ? ' long' : '';
    const touch = body ? Kid.body.choices(q.choices, (c) => choose(c)) : null;
    const buttons = touch ? touch.buttons : q.choices.map((c) => el('button', { class: 'choice', text: c, onclick: () => choose(c) }));

    function choose(c) {
      if (locked) return;
      locked = true;
      const ok = c === q.answer;
      for (const b of buttons) {
        b.disabled = true;
        if (b.textContent === q.answer) b.classList.add('right');
        else if (b.textContent === c) b.classList.add('wrong');
      }
      if (reveal) reveal.hidden = false;
      const cmp = card.querySelector('.cmp-sign');
      if (cmp) cmp.textContent = q.answer;
      if (ok) {
        correct += 1;
        Kid.sound.play('right');
        feedback.className = 'feedback good';
        feedback.append(el('b', { text: '答對了！🎉' }), q.explain ? el('span', { text: q.explain }) : '');
        api.later(go, q.explain ? 2000 : 1000);
      } else {
        Kid.sound.play('wrong');
        mistakes.push({ q: q.review || q.prompt, a: q.answer, explain: q.explain });
        feedback.className = 'feedback bad';
        feedback.append(el('b', { text: `正確答案是「${q.answer}」` }), q.explain ? el('span', { text: q.explain }) : '',
          nextButton(i === qs.length - 1, go));
        if (body) api.later(go, 5000);          // 用身體玩的時候不用走過來按，看 5 秒自己換下一題
      }
    }

    host.className = 'play' + (body ? ' compact' : '');
    if (touch) {
      touch.overlay.append(feedback);
      host.replaceChildren(card, touch.node);
    } else host.replaceChildren(card, el('div', { class: 'choices' + layout }, ...buttons), feedback);
  }

  function next() {
    i += 1;
    if (i < qs.length) show();
    else api.finish({ correct, total: qs.length, mistakes });
  }
  show();
};

// ================================================================ 翻翻樂
// cfg：{ pairs: [{ a, b, note, say }], sides: ['國字', '注音'], lang }
// say：翻開 a 那張時唸出來（lang 是語言，預設英文）
Kid.engines.match = (host, cfg, api) => {
  const pairs = cfg.pairs;
  const cards = Kid.shuffle(pairs.flatMap((p, k) => [
    { k, side: 'a', text: p.a, say: p.say },
    { k, side: 'b', text: p.b },
  ]));
  let open = [];
  let matched = 0;
  let tries = 0;
  let misses = 0;
  let busy = false;

  const note = el('div', { class: 'match-note', text: `翻開兩張牌，把「${cfg.sides[0]}」和「${cfg.sides[1]}」配成一對` });
  const grid = el('div', { class: 'match-grid' + (cards.length > 12 ? ' many' : '') });
  const size = (text) => (text.length <= 2 ? ' s1' : text.length <= 4 ? ' s2' : text.length <= 7 ? ' s3' : ' s4');

  for (const card of cards) {
    card.node = el('button', { class: `flip side-${card.side}`, onclick: () => flip(card) },
      el('span', { class: 'back', text: '？' }),
      el('span', { class: 'face' + size(card.text), text: card.text }));
    grid.append(card.node);
  }

  function flip(card) {
    if (busy || card.open || card.done) return;
    card.open = true;
    card.node.classList.add('open');
    Kid.sound.play('flip');
    if (card.say) Kid.speak(card.say, cfg.lang || 'en-US');
    open.push(card);
    if (open.length < 2) return;

    tries += 1;
    const [x, y] = open;
    open = [];
    if (x.k === y.k) {
      for (const c of [x, y]) { c.done = true; c.node.classList.add('done'); c.node.disabled = true; }
      matched += 1;
      Kid.sound.play('right');
      note.className = 'match-note good';
      note.textContent = '✅ ' + (pairs[x.k].note || `${pairs[x.k].a} ↔ ${pairs[x.k].b}`);
      api.progress(matched, pairs.length, `配對 ${matched} / ${pairs.length}`);
      if (matched === pairs.length) {
        api.later(() => api.finish({
          correct: pairs.length, total: pairs.length, mistakes: [],
          stars: misses <= pairs.length ? 3 : misses <= pairs.length * 2 ? 2 : 1,
          summary: `全部配對成功！一共翻了 ${tries} 次`,
          learned: pairs.map((p) => p.note || `${p.a} ↔ ${p.b}`),
        }), 1500);
      }
    } else {
      misses += 1;
      busy = true;
      api.later(() => {
        for (const c of [x, y]) { c.open = false; c.node.classList.remove('open'); }
        busy = false;
      }, 1100);
    }
  }

  api.progress(0, pairs.length, `配對 0 / ${pairs.length}`);
  host.className = 'play';
  host.replaceChildren(note, grid);
};

// ================================================================ 排排看
// 一題：{ label, emoji, hint, answer: [...], alts: [[...]], extras: [...], letters, say, audio, note, review }
//   answer  正確的順序（字母或語詞）；alts 是其他也算對的順序
//   extras  多出來的干擾字母（用不到的）
//   letters true＝拼英文單字（格子比較小、字母比較大）
Kid.engines.order = (host, cfg, api) => {
  const qs = cfg.questions;
  const mistakes = [];
  let i = 0;
  let correct = 0;

  function mix(list) {
    let out = Kid.shuffle(list);
    for (let n = 0; n < 8 && list.length > 1 && out.join('|') === list.join('|'); n++) out = Kid.shuffle(list);
    return out;
  }

  function show() {
    const q = qs[i];
    const tokens = mix([...q.answer, ...(q.extras || [])]).map((t) => ({ t }));
    const answerText = q.answer.join('');
    let picked = [];
    let tries = 0;
    let frozen = false;        // 檢查答案、等下一題的時候先不能點
    api.progress(i, qs.length);

    const card = el('div', { class: 'q-card' });
    if (q.label) card.append(el('div', { class: 'q-label', text: q.label }));
    const say = q.say ? () => Kid.speak(q.say, 'en-US', 0.8, true) : null;
    if (q.emoji) card.append(el('div', { class: 'q-emoji', text: q.emoji }));
    if (q.hint) card.append(el('div', { class: 'q-prompt', text: q.hint }));
    if (say && q.audio) { card.append(el('div', { class: 'q-audio' }, speaker(say))); api.later(say, 400); }

    const line = el('div', { class: 'answer-line' + (q.letters ? ' letters' : '') });
    const bank = el('div', { class: 'bank' + (q.letters ? ' letters' : '') });
    const feedback = el('div', { class: 'feedback' });

    function draw(state = '') {
      line.className = 'answer-line' + (q.letters ? ' letters' : '') + (state ? ' ' + state : '');
      line.replaceChildren(...q.answer.map((_, k) => (picked[k]
        ? el('button', { class: 'tok', text: picked[k].t, disabled: frozen, onclick: () => unpick(k) })
        : el('span', { class: 'slot' }))));
      bank.replaceChildren(...tokens.map((tk) => el('button', {
        class: 'tok' + (picked.includes(tk) ? ' used' : ''), text: tk.t, disabled: frozen, onclick: () => pick(tk),
      })));
    }

    function pick(tk) {
      if (frozen || picked.includes(tk) || picked.length >= q.answer.length) return;
      picked.push(tk);
      Kid.sound.play('pick');
      draw();
      if (picked.length === q.answer.length) check();
    }

    function unpick(k) {
      if (frozen) return;
      picked.splice(k, 1);
      draw();
    }

    function check() {
      const got = picked.map((p) => p.t).join('');
      const ok = [q.answer, ...(q.alts || [])].some((a) => a.join('') === got);
      frozen = true;
      if (ok) {
        if (tries === 0) correct += 1;
        Kid.sound.play('right');
        if (say) say();
        draw('right');
        feedback.className = 'feedback good';
        feedback.replaceChildren(el('b', { text: '答對了！🎉' }), q.note ? el('span', { text: q.note }) : '');
        api.later(next, q.note ? 2200 : 1400);
        return;
      }
      tries += 1;
      Kid.sound.play('wrong');
      if (tries === 1) mistakes.push({ q: q.review || q.hint || '排出正確的順序', a: answerText, explain: q.note });
      if (tries >= 2) {                                   // 第二次還是錯：直接給答案看
        picked = q.answer.map((t) => ({ t }));
        draw('reveal');
        if (say) say();
        feedback.className = 'feedback bad';
        feedback.replaceChildren(el('b', { text: '正確答案在上面，念一遍吧！' }), q.note ? el('span', { text: q.note }) : '',
          nextButton(i === qs.length - 1, next));
        return;
      }
      draw('shake');
      feedback.className = 'feedback bad';
      feedback.replaceChildren(el('b', { text: '差一點！前面排對的幫你留著，再試一次' }));
      api.later(() => {
        let keep = 0;                                     // 前面排對的留著，當作提示
        while (keep < picked.length && picked[keep].t === q.answer[keep]) keep += 1;
        picked = picked.slice(0, keep);
        frozen = false;
        draw();
      }, 1000);
    }

    draw();
    host.className = 'play';
    host.replaceChildren(card, line, bank, feedback);
  }

  function next() {
    i += 1;
    if (i < qs.length) show();
    else api.finish({ correct, total: qs.length, mistakes });
  }
  show();
};
})();
