// arcade.js：三種「動手動身體」的玩法（數學用）。有攝影機就用身體玩；沒有攝影機，用滑鼠或手指點也可以。
//
//   catch    答案接球：題目在上面，答案泡泡從天而降，舉手去接（打）正確的那一顆
//   sides    左右選邊站：畫面分左右兩邊，身體移到答案的那一邊，站 1 秒就是選它
//   connect  數字連連看：畫面上散著數字泡泡，照順序（或照規律）一個一個用手碰
//   whack    打地鼠：畫面上有很多字卡，聽聲音（或看提示），用手打正確的字
//   line     排隊：用手抓住語詞（碰 0.3 秒就黏在手上），拖到上面的格子放下，排成一句話
//
// 手要「舉起來」（比屁股高）才算，垂在身體旁邊的手不會亂碰到。
// 攝影機舞台、開始畫面是 body.js 的 Kid.body.game()。
(() => {
'use strict';
const Kid = window.Kid;
const { el } = Kid;

const TOUCH_MS = 300;      // 手要停在泡泡上多久才算碰到（手揮過去不算）
const FLOOR = 0.78;        // 接球：泡泡掉到這裡就不見了（0 是最上面、1 是最下面）
const STAND_MS = 1000;     // 選邊站：站在那一邊多久算選好
const LEFT = 0.38, RIGHT = 0.62;      // 選邊站：身體中心的 x 小於 LEFT 是左邊、大於 RIGHT 是右邊

/** 舉起來的手：每個人的手腕（比屁股高才算）、手部辨識的食指尖。舞台座標 0～1，已經照鏡子翻過來 */
function raisedPoints(people, hands, slack = 0.03) {
  const pts = [];
  let line = people.length ? 0 : 1;
  for (const person of people) {
    const kp = person.kp;
    const hips = [kp[11], kp[12]].filter((k) => k && k[2] >= 0.3).map((k) => k[1]);
    const hipY = hips.length ? Math.min(...hips) : 1;
    line = Math.max(line, hipY);
    for (const i of [9, 10]) {
      const p = kp[i];
      if (p && p[2] >= 0.3 && p[1] < hipY - slack) pts.push(Kid.body.toStage(1 - p[0], p[1]));
    }
  }
  for (const hand of hands) {
    const p = hand.kp?.[8];
    if (p && p[1] < line - slack) pts.push(Kid.body.toStage(1 - p[0], p[1]));
  }
  return pts;
}

/** 泡泡：圓形的按鈕，中心在 (x, y)。用滑鼠點也可以 */
function makeBall(text, x, y, onTap, wide = false) {      // wide：長條形，放英文單字
  const t = String(text);
  const size = wide ? (t.length <= 5 ? 'word' : t.length <= 7 ? 'word w2' : 'word w3')
    : t.length <= 2 ? 's1' : t.length <= 3 ? 's2' : t.length <= 5 ? 's3' : 's4';
  const ball = { text: t, x, y, gone: false, node: null };
  ball.node = el('button', { class: `ball ${size}`, type: 'button', text: t, onclick: () => onTap(ball) });
  place(ball);
  return ball;
}
function place(ball) {
  ball.node.style.left = `${ball.x * 100}%`;
  ball.node.style.top = `${ball.y * 100}%`;
}

/** 哪一顆泡泡被手碰到（用舞台的像素算，泡泡才會是圓的）。reach：泡泡的半徑放大一點比較好碰 */
function touched(balls, pts, stage, reach = 1.1) {
  const box = stage.node.getBoundingClientRect();
  return balls.find((b) => {
    if (b.gone || b.node.disabled) return false;
    const rx = (b.node.offsetWidth / 2) * reach, ry = (b.node.offsetHeight / 2) * reach;      // 圓形或長條形都可以
    return pts.some((p) => Math.hypot(((p.x - b.x) * box.width) / rx, ((p.y - b.y) * box.height) / ry) < 1);
  }) || null;
}

/** 停留計時：同一顆泡泡被碰著超過 TOUCH_MS 就回傳它（之後手要先離開才能再碰同一顆） */
function dwell() {
  let target = null, since = 0, fired = null;
  return (hit, now) => {
    if (hit !== target) {
      target?.node.style.removeProperty('--p');
      target = hit;
      since = now;
      if (hit !== fired) fired = null;
    }
    if (!target || target === fired) return null;
    const p = Math.min(1, (now - since) / TOUCH_MS);
    target.node.style.setProperty('--p', p);
    if (p < 1) return null;
    fired = target;
    target.node.style.removeProperty('--p');
    return target;
  };
}

/** 每一題都一樣的說明（都沒寫就用 fallback）：開局介紹時放在畫面中間，遊戲開始後上面就不再顯示。每題不一樣就回傳 '' */
function sharedLabel(list, fallback = '') {
  const labels = new Set(list.map((q) => q.label || fallback));
  return labels.size === 1 ? [...labels][0] : '';
}

/** 上面的題目列、下面的訊息。list／fallback：見 sharedLabel() */
function hud(list = [], fallback = '') {
  const intro = sharedLabel(list, fallback);
  const label = el('div', { class: 'arc-label', hidden: !!intro });
  const prompt = el('div', { class: 'arc-prompt' });
  const top = el('div', { class: 'arc-top' }, label, prompt);
  const msg = el('div', { class: 'arc-msg', hidden: true });
  return {
    top, msg, label, prompt, intro,
    say(kind, title, detail) {
      msg.className = `arc-msg ${kind}`;
      msg.replaceChildren(el('b', { text: title }), detail ? el('span', { text: detail }) : '');
      msg.hidden = false;
    },
  };
}

const NEAR = '站在鏡頭前面，上半身看得到就可以；旁邊的椅子、書包先移開。';

// ================================================================ 答案接球
// cfg：{ title, tip, fall: 泡泡掉一個畫面高要幾秒, wide: 泡泡是長條形（英文單字）,
//        questions: [{ label, prompt, say: 唸出來的字, lang, answer, choices, explain, review }] }
Kid.engines.catch = (host, cfg, api) => {
  const qs = cfg.questions;
  const mistakes = [];
  const ui = hud(qs, '舉手接住正確的答案！');
  const field = el('div', { class: 'arc-field' });
  const hold = dwell();
  let i = -1, q = null, balls = [], correct = 0, state = 'idle', pauseUntil = 0, ended = false, saidAt = 0;
  const say = () => { if (q?.say && !ended) { saidAt = performance.now(); Kid.speak(q.say, q.lang || 'en-US', 0.8, true); } };
  const again = el('button', { class: 'arc-speak', type: 'button', text: '🔊', title: '再聽一次', onclick: say });
  ui.top.append(again);

  function next() {
    i += 1;
    if (i >= qs.length) { ended = true; api.finish({ correct, total: qs.length, mistakes }); return; }
    q = qs[i];
    api.progress(i, qs.length);
    ui.label.textContent = q.label || '舉手接住正確的答案！';
    ui.prompt.textContent = q.prompt;
    ui.msg.hidden = true;
    again.hidden = !q.say;
    const cols = Kid.shuffle([0.2, 0.4, 0.6, 0.8]);
    // 一顆一顆錯開掉下來：第 k 顆從畫面上方更高的地方出發
    balls = q.choices.map((c, k) => makeBall(c, cols[k % cols.length], -0.12 - k * 0.2, (b) => hit(b), cfg.wide));
    field.replaceChildren(...balls.map((b) => b.node));
    state = 'fall';
    saidAt = performance.now();
    api.later(say, 350);
  }

  function settle(ok, picked) {
    state = 'pause';
    for (const b of balls) {
      b.node.disabled = true;
      if (b.text === q.answer) b.node.classList.add('right');
      else if (b === picked) b.node.classList.add('wrong');
      else b.node.classList.add('fade');
    }
    if (ok) {
      correct += 1;
      Kid.sound.play('right');
      ui.say('good', '接到了！答對了 🎉', q.explain);
    } else {
      Kid.sound.play('wrong');
      mistakes.push({ q: q.review || q.prompt, a: q.answer, explain: q.explain });
      ui.say('bad', `${picked ? '不是這一顆' : '沒接到'}！正確答案是「${q.answer}」`, q.explain);
    }
    pauseUntil = performance.now() + (ok ? (q.explain ? 2200 : 1300) : 3500);
  }
  function hit(ball) {
    if (state !== 'fall' || ball.gone) return;
    settle(ball.text === q.answer, ball);
  }

  Kid.body.game(host, {
    title: cfg.title, tip: cfg.tip || NEAR, optional: true, extra: 'arcade', intro: ui.intro,
    start(stage) { stage.overlay.append(field, ui.top, ui.msg); next(); },
    frame({ now, dt, people, hands, view, stage }) {
      stage.people(people, view);
      if (ended) return;
      if (state === 'pause') { if (now >= pauseUntil) next(); return; }
      if (state !== 'fall') return;
      if (q.say && now - saidAt > 5000) say();          // 用聽的題目：每 5 秒再唸一次
      for (const b of balls) {
        if (b.gone) continue;
        b.y += dt / 1000 / cfg.fall;
        place(b);
        if (b.y > FLOOR) {
          b.gone = true;
          b.node.remove();
          if (b.text === q.answer) { settle(false, null); return; }
        }
      }
      const got = hold(touched(balls.filter((b) => b.y > 0.02), raisedPoints(people, hands), stage), now);
      if (got) hit(got);
    },
  });
};

// ================================================================ 左右選邊站
// cfg：{ title, tip, timeout: 一題最多幾秒, questions: [{ label, prompt, left, right, answer: 'left'｜'right', explain, review }] }
Kid.engines.sides = (host, cfg, api) => {
  const qs = cfg.questions;
  const mistakes = [];
  const ui = hud(qs);
  const panel = (side) => el('button', { class: `side ${side}`, type: 'button', onclick: () => choose(side) }, el('span'));
  const sides = { left: panel('left'), right: panel('right') };
  const middle = el('div', { class: 'side-mid', text: '⬅ 站過去選 ➡' });
  let i = -1, q = null, correct = 0, state = 'idle', pauseUntil = 0, ended = false, zone = 'mid', held = 0, t0 = 0;

  const size = (t) => (t.length <= 3 ? 's1' : t.length <= 6 ? 's2' : t.length <= 10 ? 's3' : 's4');
  function next() {
    i += 1;
    if (i >= qs.length) { ended = true; api.finish({ correct, total: qs.length, mistakes }); return; }
    q = qs[i];
    api.progress(i, qs.length);
    ui.label.textContent = q.label || '';
    ui.prompt.textContent = q.prompt;
    ui.prompt.classList.toggle('long', q.prompt.length > 9);
    ui.prompt.classList.toggle('plain-han', !!q.plain);      // 看注音就知道答案的題目：不加注音
    ui.msg.hidden = true;
    for (const side of ['left', 'right']) {
      const node = sides[side];
      node.className = `side ${side} ${size(String(q[side]))}${q.plain ? ' plain-han' : ''}`;
      node.disabled = false;
      node.style.removeProperty('--p');
      node.firstChild.textContent = q[side];
    }
    held = 0;
    state = 'wait';           // 要先站回中間，才不會站在原地就把下一題也選了
  }

  function choose(side) {     // side 是 null：時間到
    if (ended || state === 'pause' || state === 'idle') return;
    state = 'pause';
    const ok = side === q.answer;
    for (const s of ['left', 'right']) {
      sides[s].disabled = true;
      sides[s].style.removeProperty('--p');
      if (s === q.answer) sides[s].classList.add('correct');
      else if (s === side) sides[s].classList.add('wrong');
    }
    if (ok) {
      correct += 1;
      Kid.sound.play('right');
      ui.say('good', '答對了！🎉', q.explain);
    } else {
      Kid.sound.play('wrong');
      mistakes.push({ q: q.review || q.prompt, a: String(q[q.answer]), explain: q.explain });
      ui.say('bad', `${side ? '' : '時間到！'}正確答案是「${q[q.answer]}」`, q.explain);
    }
    pauseUntil = performance.now() + (ok ? (q.explain ? 2400 : 1400) : 3800);
  }

  /** 主角的身體中心在哪一邊（看不到人是 null） */
  function where(people) {
    if (!people[0]) return null;
    const j = Kid.body.joints(people[0]);
    const xs = [j.ls, j.rs, j.lh, j.rh].filter(Boolean).map((p) => p.x);
    const x = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : j.nose?.x;
    if (x === undefined) return null;
    return x < LEFT ? 'left' : x > RIGHT ? 'right' : 'mid';
  }

  Kid.body.game(host, {
    title: cfg.title, tip: cfg.tip || '站在鏡頭正前方的中間，退後一點，左右兩邊都留一步的空間。', optional: true, extra: 'arcade', intro: ui.intro,
    start(stage) { stage.overlay.append(sides.left, sides.right, middle, ui.top, ui.msg); next(); },
    frame({ now, dt, people, view, stage }) {
      stage.people(people, view, []);
      if (ended) return;
      if (state === 'pause') { if (now >= pauseUntil) next(); return; }
      const camera = Kid.pose.connected;
      const at = where(people);
      if (state === 'wait') {
        if (!camera || at === 'mid') { state = 'ask'; t0 = now; zone = 'mid'; held = 0; }
        middle.textContent = !camera ? '🖱️ 點左邊或右邊' : at === null ? '看不到你，站到鏡頭前面' : '先站回中間';
        return;
      }
      if (state !== 'ask') return;
      middle.textContent = !camera ? '🖱️ 點左邊或右邊' : at === null ? '看不到你，站到鏡頭前面' : '⬅ 站過去選 ➡';
      if (at !== zone) {
        if (zone !== 'mid') sides[zone].style.removeProperty('--p');
        zone = at || 'mid';
        held = 0;
      }
      if (zone !== 'mid') {
        held += dt;
        sides[zone].style.setProperty('--p', Math.min(1, held / STAND_MS));
        if (held >= STAND_MS) { choose(zone); return; }
      }
      if (now - t0 > (cfg.timeout || 20) * 1000) choose(null);
    },
  });
};

// ================================================================ 數字連連看
// cfg：{ title, tip, timeout: 一關最多幾秒, boards: [{ label, seq: [照順序要碰的數字], extras: [多出來的干擾數字], rule }] }
const COLS = [0.14, 0.32, 0.5, 0.68, 0.86];
const ROWS = [0.26, 0.4, 0.54];
Kid.engines.connect = (host, cfg, api) => {
  const boards = cfg.boards;
  const ui = hud(cfg.boards);
  const field = el('div', { class: 'arc-field small' });
  const hold = dwell();
  const log = [];
  let i = -1, board = null, balls = [], at = 0, misses = 0, streak = 0, cleared = 0, state = 'idle', pauseUntil = 0, ended = false, t0 = 0;

  const chain = () => [...board.seq.slice(0, at), at < board.seq.length ? '？' : '✔'].join(' → ');
  function next() {
    i += 1;
    if (i >= boards.length) {
      ended = true;
      api.finish({ correct: cleared, total: boards.length, mistakes: [],
        stars: cleared < boards.length || misses > boards.length * 3 ? (cleared ? 2 : 1) : misses <= boards.length ? 3 : 2,
        summary: `連完 ${cleared} / ${boards.length} 關，碰錯 ${misses} 次`,
        learned: log, learnedTitle: '📝 這一局連過的數字' });
      return;
    }
    board = boards[i];
    at = 0; streak = 0;
    api.progress(i, boards.length, `第 ${i + 1} / ${boards.length} 關`);
    ui.label.textContent = board.label;
    ui.prompt.textContent = chain();
    ui.msg.hidden = true;
    const cells = Kid.sample(COLS.flatMap((x) => ROWS.map((y) => [x, y])), board.seq.length + (board.extras || []).length);
    const numbers = [...board.seq, ...(board.extras || [])];
    balls = numbers.map((n, k) => makeBall(n, cells[k][0] + (Math.random() - 0.5) * 0.04, cells[k][1], (b) => tap(b)));
    balls.forEach((b, k) => { b.order = k < board.seq.length ? k : -1; });
    balls[0].node.classList.add('hint');          // 第一個幫忙標出來
    field.replaceChildren(...Kid.shuffle(balls).map((b) => b.node));
    state = 'play';
    t0 = performance.now();
  }

  function done(ok) {
    state = 'pause';
    for (const b of balls) b.node.disabled = true;
    const text = `${board.seq.join(' → ')}${board.rule ? `（${board.rule}）` : ''}`;
    log.push(`${ok ? '✅' : '⏭️'} ${text}`);
    if (ok) {
      cleared += 1;
      Kid.sound.play('win');
      ui.say('good', '全部連起來了！🎉', board.rule ? `規律：${board.rule}` : '');
    } else {
      for (const b of balls) if (b.order >= at) b.node.classList.add('hint');
      ui.say('bad', '時間到！順序是這樣：', text);
    }
    pauseUntil = performance.now() + (ok ? 2200 : 4500);
  }

  function tap(ball) {
    if (state !== 'play' || ball.node.disabled) return;
    if (ball.order === at) {
      ball.node.classList.remove('hint', 'shake');
      ball.node.classList.add('right');
      ball.node.disabled = true;
      at += 1; streak = 0;
      Kid.sound.play('pick');
      ui.prompt.textContent = chain();
      ui.msg.hidden = true;
      if (at >= board.seq.length) done(true);
      return;
    }
    misses += 1; streak += 1;
    Kid.sound.play('wrong');
    ball.node.classList.remove('shake');
    void ball.node.offsetWidth;                   // 讓搖一搖的動畫可以重播
    ball.node.classList.add('shake');
    ui.say('bad', `不是 ${ball.text}，再找找看`, board.rule ? `規律：${board.rule}` : '照順序一個一個來');
    if (streak >= 2) balls.find((b) => b.order === at)?.node.classList.add('hint');      // 連錯兩次：把下一個標出來
  }

  Kid.body.game(host, {
    title: cfg.title, tip: cfg.tip || NEAR, optional: true, extra: 'arcade', intro: ui.intro,
    start(stage) { stage.overlay.append(field, ui.top, ui.msg); next(); },
    frame({ now, people, hands, view, stage }) {
      // 已經連到的泡泡，用線連起來
      if (!ended && board && at > 1) {
        const ctx = stage.ctx;
        ctx.lineWidth = 8 * devicePixelRatio;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(31, 157, 99, .9)';
        ctx.beginPath();
        balls.filter((b) => b.order >= 0 && b.order < at).sort((a, b) => a.order - b.order)
          .forEach((b, k) => ctx[k ? 'lineTo' : 'moveTo'](b.x * view.w, b.y * view.h));
        ctx.stroke();
      }
      stage.people(people, view);
      if (ended) return;
      if (state === 'pause') { if (now >= pauseUntil) next(); return; }
      if (state !== 'play') return;
      const got = hold(touched(balls, raisedPoints(people, hands, 0), stage), now);
      if (got) tap(got);
      if (now - t0 > (cfg.timeout || 75) * 1000) done(false);
    },
  });
};

// ================================================================ 打地鼠
// cfg：{ title, tip, timeout: 一題最多幾秒,
//        wide: 字卡是長條形（英文單字，最多 6 張）,
//        questions: [{ label, prompt, emoji: 題目是圖案, say: 一開始唸出來的字, lang, after: 答完之後唸的字,
//                      cards: [字卡], answers: [要打的字（可以不只一個）], explain, review }] }
/** 字卡排成一道拱門圍在頭頂（半個橢圓），卡片之間盡量分開、不會上下疊在一起。
 *  用舞台的像素、量卡片真的大小來排；幾種排法（照左右平均分、照弧長平均分，拱門兩腳高低不同）都算算看，
 *  挑卡片之間空隙最大的那一種。空隙不夠就把字卡縮小一點再排。算好之後存回 0～1 的座標 */
function archLayout(balls, field, top) {
  field.classList.remove('small');
  let best = archBest(balls, field, top);
  if (best.gap < 8) {
    field.classList.add('small');
    const small = archBest(balls, field, top);
    if (small.gap > best.gap) best = small;
    else field.classList.remove('small');
  }
  balls.forEach((ball, k) => { ball.x = best.pos[k].x; ball.y = best.pos[k].y; place(ball); });
}
function archBest(balls, field, top) {
  const box = field.getBoundingClientRect();
  const W = box.width || 1600, H = box.height || 900;
  const size = balls.map((b) => ({ w: b.node.offsetWidth || 0.1 * W, h: b.node.offsetHeight || 0.18 * H }));
  const n = balls.length;
  const maxH = Math.max(...size.map((s) => s.h));
  const topBox = top?.getBoundingClientRect();
  const roof = (topBox && topBox.height ? topBox.bottom - box.top : 0.2 * H) + 12 + maxH / 2;      // 最上面那張卡不能碰到題目
  const left = size[0].w / 2 + 0.015 * W, right = W - size[n - 1].w / 2 - 0.015 * W;
  const cx = (left + right) / 2, half = (right - left) / 2;
  const cy = Math.min(0.68 * H, 0.84 * H - maxH / 2);                    // 拱門的腳，下面留給答對答錯的訊息
  const b = Math.max(0.15 * H, cy - roof);
  /** 兩張卡之間的空隙（左右或上下有一邊分開就算分開）；最小的那個就是這個排法的分數 */
  const gapOf = (pos) => {
    let g = Infinity;
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) {
      const dx = Math.abs(pos[i].x - pos[j].x) - (size[i].w + size[j].w) / 2;
      const dy = Math.abs(pos[i].y - pos[j].y) - (size[i].h + size[j].h) / 2;
      g = Math.min(g, Math.max(dx, dy));
    }
    return g;
  };
  let best = { gap: -Infinity, pos: null };
  for (const deg of [40, 30, 20, 10, 0]) {           // 拱門兩腳的角度：越小腳越低、越像半圓
    const t0 = (deg * Math.PI) / 180;
    const a = half / Math.cos(t0);
    const yAt = (x) => cy - b * Math.sqrt(Math.max(0, 1 - ((x - cx) / a) ** 2));
    // 一、照左右平均分
    const byX = balls.map((_, k) => { const x = n === 1 ? cx : left + ((right - left) * k) / (n - 1); return { x, y: yAt(x) }; });
    // 二、照弧長平均分
    const pts = [];
    let len = 0;
    for (let k = 0; k <= 200; k += 1) {
      const t = Math.PI - t0 - ((Math.PI - 2 * t0) * k) / 200;
      const p = { x: cx + a * Math.cos(t), y: cy - b * Math.sin(t) };
      if (pts.length) len += Math.hypot(p.x - pts[pts.length - 1].x, p.y - pts[pts.length - 1].y);
      pts.push({ ...p, s: len });
    }
    const at = (s) => pts.find((p) => p.s >= s - 1e-6) || pts[pts.length - 1];
    const byArc = balls.map((_, k) => at(n === 1 ? len / 2 : (len * k) / (n - 1)));
    for (const pos of [byX, byArc]) {
      const gap = gapOf(pos);
      if (gap > best.gap + 0.5) best = { gap, pos };
    }
  }
  return { gap: best.gap, pos: best.pos.map((p) => ({ x: p.x / W, y: p.y / H })) };
}

Kid.engines.whack = (host, cfg, api) => {
  const qs = cfg.questions;
  const mistakes = [];
  const ui = hud(qs);
  const field = el('div', { class: 'arc-field' });
  const hold = dwell();
  let i = -1, q = null, balls = [], left = 0, wrongs = 0, correct = 0, state = 'idle', pauseUntil = 0, ended = false, t0 = 0;
  const say = () => { if (q?.say && !ended) Kid.speak(q.say, q.lang || 'zh-TW', 0.8, true); };
  const again = el('button', { class: 'arc-speak', type: 'button', text: '🔊', title: '再聽一次', onclick: say });
  ui.top.append(again);

  function next() {
    i += 1;
    if (i >= qs.length) { ended = true; api.finish({ correct, total: qs.length, mistakes }); return; }
    q = qs[i];
    left = q.answers.length; wrongs = 0;
    api.progress(i, qs.length);
    ui.label.textContent = q.label;
    ui.prompt.textContent = q.prompt;
    ui.prompt.classList.toggle('emoji', !!q.emoji);
    ui.prompt.classList.toggle('plain-han', !!q.plain);      // 看注音就知道答案的題目：字卡不加注音
    field.classList.toggle('plain-han', !!q.plain);
    ui.msg.hidden = true;
    again.hidden = !q.say;
    balls = q.cards.map((c) => makeBall(c, 0.5, 0.5, (b) => tap(b), cfg.wide));
    for (const b of balls) b.node.classList.add('mole');
    field.replaceChildren(...balls.map((b) => b.node));
    archLayout(balls, field, ui.top);
    state = 'play';
    t0 = performance.now();
    api.later(say, 350);
  }

  function settle(ok) {
    state = 'pause';
    for (const b of balls) {
      b.node.disabled = true;
      b.node.classList.remove('hint');
      if (q.answers.includes(b.text)) b.node.classList.add('right');
      else if (!b.node.classList.contains('shake')) b.node.classList.add('fade');
    }
    if (ok) {
      if (!wrongs) correct += 1;
      Kid.sound.play('right');
      ui.say('good', '打到了！🎉', q.explain);
    } else {
      if (!wrongs) mistakes.push({ q: q.review || q.prompt, a: q.answers.join('、'), explain: q.explain });
      Kid.sound.play('wrong');
      ui.say('bad', `時間到！答案是「${q.answers.join('、')}」`, q.explain);
    }
    if (q.after) api.later(() => Kid.speak(q.after, q.lang || 'en-US', 0.8), 500);      // 答完唸一次，順便學發音
    pauseUntil = performance.now() + (ok ? (q.explain ? 2600 : 1400) : 4000);
  }

  function tap(ball) {
    if (state !== 'play' || ball.node.disabled) return;
    if (q.answers.includes(ball.text)) {
      ball.node.classList.remove('hint');
      ball.node.classList.add('right');
      ball.node.disabled = true;
      left -= 1;
      if (left <= 0) { settle(true); return; }
      Kid.sound.play('pick');
      ui.say('good', `對了！還有 ${left} 個`);
      return;
    }
    wrongs += 1;
    if (wrongs === 1) mistakes.push({ q: q.review || q.prompt, a: q.answers.join('、'), explain: q.explain });
    Kid.sound.play('wrong');
    ball.node.disabled = true;
    ball.node.classList.add('shake');
    ui.say('bad', `不是「${ball.text}」，再找找看`);
    if (wrongs >= 2) for (const b of balls) if (q.answers.includes(b.text) && !b.node.disabled) b.node.classList.add('hint');
  }

  Kid.body.game(host, {
    title: cfg.title, tip: cfg.tip || NEAR, optional: true, extra: 'arcade', intro: ui.intro,
    start(stage) { stage.overlay.append(field, ui.top, ui.msg); next(); },
    frame({ now, people, hands, view, stage }) {
      stage.people(people, view);
      if (ended) return;
      if (state === 'pause') { if (now >= pauseUntil) next(); return; }
      if (state !== 'play') return;
      const got = hold(touched(balls, raisedPoints(people, hands, 0), stage), now);
      if (got) tap(got);
      if (state === 'play' && now - t0 > (cfg.timeout || 25) * 1000) settle(false);
    },
  });
};

// ================================================================ 排隊（把語詞拖到正確的順序）
// cfg：{ title, tip, timeout: 一題最多幾秒, questions: [{ label, answer: [語詞…], alts: [[這樣排也算對]…], note: 整句話 }] }
// 用手：碰語詞 0.3 秒就黏在手上，帶到上面的格子停 0.4 秒就放下；手放下來（看不到手）語詞會回到原位。
// 用滑鼠／手指：直接拖；或點一下就放進第一個空格，再點一下拿回來。
const DROP_MS = 400;
Kid.engines.line = (host, cfg, api) => {
  const qs = cfg.questions;
  const mistakes = [];
  const ui = hud(qs);
  const field = el('div', { class: 'arc-field' });
  const grab = dwell();
  let stageNode = null;
  let i = -1, q = null, toks = [], slots = [], slotPos = [], slotNodes = [], tries = 0, correct = 0;
  let state = 'idle', pauseUntil = 0, ended = false, t0 = 0;
  let held = null, heldAt = null, lost = 0, hover = -1, hoverSince = 0, drag = null;

  /** n 個東西排成一排（超過 5 個排兩排），ys 是每一排的高度 */
  function spots(n, ys) {
    const out = [];
    const counts = n <= 5 ? [n] : [Math.ceil(n / 2), Math.floor(n / 2)];
    counts.forEach((m, r) => {
      const step = Math.min(0.2, 0.94 / m);
      for (let k = 0; k < m; k++) out.push({ x: 0.5 + (k - (m - 1) / 2) * step, y: ys[r], w: step });
    });
    return out;
  }
  const put = (t) => { t.node.style.left = `${t.x * 100}%`; t.node.style.top = `${t.y * 100}%`; };
  const slotAt = (x, y) => slotPos.findIndex((s) => Math.abs(x - s.x) < s.w / 2 && Math.abs(y - s.y) < 0.075);
  function clearHover() {
    if (hover >= 0) slotNodes[hover]?.style.removeProperty('--p');
    hover = -1;
  }
  function lift(t, byHand) {
    if (t.slot !== null) { slots[t.slot] = null; t.slot = null; }
    t.node.classList.remove('placed', 'shake');
    t.node.classList.add('held');
    t.node.classList.toggle('hand', !!byHand);
  }
  function home(t) {
    if (t.slot !== null) { slots[t.slot] = null; t.slot = null; }
    t.x = t.home.x; t.y = t.home.y;
    t.node.classList.remove('held', 'hand', 'placed');
    put(t);
  }
  function seat(t, k) {
    if (t.slot !== null) slots[t.slot] = null;
    slots[k] = t; t.slot = k;
    t.x = slotPos[k].x; t.y = slotPos[k].y;
    t.node.classList.remove('held', 'hand', 'shake');
    t.node.classList.add('placed');
    put(t);
  }
  function place(t, k) {
    const old = slots[k];
    if (old && old !== t) home(old);
    seat(t, k);
    Kid.sound.play('pick');
    if (slots.every(Boolean)) check();
  }

  function freeze(cls) {
    state = 'pause';
    held = null; drag = null;
    clearHover();
    for (const t of toks) { t.node.disabled = true; t.node.classList.remove('held', 'hand'); if (cls) t.node.classList.add(cls); }
  }
  function reveal(title) {
    for (const t of toks) home(t);
    const free = [...toks];
    q.answer.forEach((text, k) => seat(free.splice(free.findIndex((t) => t.text === text), 1)[0], k));
    freeze('reveal');
    ui.say('bad', title, q.note);
    Kid.speak(q.note, 'zh-TW', 0.9);
    pauseUntil = performance.now() + 5000;
  }
  function check() {
    const got = slots.map((t) => t.text);
    const answers = [q.answer, ...(q.alts || [])];
    if (answers.some((a) => a.join('|') === got.join('|'))) {
      if (tries === 0) correct += 1;
      freeze('right');
      Kid.sound.play('right');
      ui.say('good', '排對了！🎉', q.note);
      Kid.speak(q.note, 'zh-TW', 0.9);
      pauseUntil = performance.now() + 3200;
      return;
    }
    tries += 1;
    Kid.sound.play('wrong');
    if (tries === 1) mistakes.push({ q: `排成通順的句子：${Kid.shuffle(q.answer).join('／')}`, a: q.note });
    if (tries >= 2) { reveal('正確的順序在上面，念一遍吧！'); return; }
    // 跟最接近的那個答案比：排對的留著，排錯的退回去
    const score = (a) => a.filter((text, k) => text === got[k]).length;
    const best = answers.reduce((a, b) => (score(b) > score(a) ? b : a));
    for (const t of [...slots]) {
      if (t.text !== best[t.slot]) { t.node.classList.add('shake'); home(t); }
    }
    ui.say('bad', '差一點！排對的幫你留著，再試一次');
  }

  function makeTok(text, spot) {
    const t = { text, home: spot, x: spot.x, y: spot.y, slot: null, node: null };
    const size = text.length <= 2 ? 's1' : text.length <= 3 ? 's2' : text.length <= 4 ? 's3' : 's4';
    const node = t.node = el('button', { class: `tok-card ${size}`, type: 'button', text });
    node.style.width = `${spot.w * 92}%`;
    put(t);
    node.addEventListener('pointerdown', (e) => {
      if (state !== 'play' || held === t) return;
      drag = { t, x0: e.clientX, y0: e.clientY, moved: false };
      try { node.setPointerCapture(e.pointerId); } catch (err) { /* 沒關係 */ }
    });
    node.addEventListener('pointermove', (e) => {
      if (!drag || drag.t !== t || state !== 'play') return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return;
      if (!drag.moved) { drag.moved = true; lift(t, false); }
      const box = stageNode.getBoundingClientRect();
      t.x = (e.clientX - box.left) / box.width;
      t.y = (e.clientY - box.top) / box.height;
      put(t);
    });
    const drop = (cancel) => {
      if (!drag || drag.t !== t) return;
      const d = drag;
      drag = null;
      if (state !== 'play') return;
      if (cancel) { home(t); return; }
      if (!d.moved) {                               // 沒有拖，只是點一下：放進第一個空格／拿回來
        if (t.slot !== null) home(t);
        else { const k = slots.findIndex((s) => !s); if (k >= 0) place(t, k); }
        return;
      }
      const k = slotAt(t.x, t.y);
      if (k >= 0) place(t, k); else home(t);
    };
    node.addEventListener('pointerup', () => drop(false));
    node.addEventListener('pointercancel', () => drop(true));
    return t;
  }

  function next() {
    i += 1;
    if (i >= qs.length) { ended = true; api.finish({ correct, total: qs.length, mistakes }); return; }
    q = qs[i];
    tries = 0; held = null; drag = null; hover = -1;
    api.progress(i, qs.length);
    ui.label.textContent = q.label || '';
    ui.prompt.textContent = '把語詞排成一句話';
    ui.msg.hidden = true;
    const n = q.answer.length;
    slotPos = spots(n, n <= 5 ? [0.34] : [0.3, 0.45]);
    slots = slotPos.map(() => null);
    slotNodes = slotPos.map((s) => {
      const node = el('div', { class: 'slot-box' });
      node.style.left = `${s.x * 100}%`;
      node.style.top = `${s.y * 100}%`;
      node.style.width = `${s.w * 92}%`;
      return node;
    });
    let order = Kid.shuffle(q.answer);
    for (let k = 0; k < 8 && n > 1 && order.join('|') === q.answer.join('|'); k++) order = Kid.shuffle(q.answer);
    const homes = spots(n, n <= 5 ? [0.66] : [0.63, 0.78]);
    toks = order.map((text, k) => makeTok(text, homes[k]));
    field.replaceChildren(...slotNodes, ...toks.map((t) => t.node));
    state = 'play';
    t0 = performance.now();
  }

  /** 哪一個語詞被手碰到 */
  function under(pts, stage) {
    const box = stage.node.getBoundingClientRect();
    return toks.find((t) => {
      const r = t.node.getBoundingClientRect();
      return pts.some((p) => {
        const x = box.left + p.x * box.width, y = box.top + p.y * box.height;
        return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      });
    }) || null;
  }

  Kid.body.game(host, {
    title: cfg.title, tip: cfg.tip || NEAR + '碰一下語詞它就會黏在手上，帶到上面的格子放下。', optional: true, extra: 'arcade', intro: ui.intro,
    start(stage) { stageNode = stage.node; stage.overlay.append(field, ui.top, ui.msg); next(); },
    frame({ now, dt, people, hands, view, stage }) {
      stage.people(people, view);
      if (ended) return;
      if (state === 'pause') { if (now >= pauseUntil) next(); return; }
      if (state !== 'play') return;
      if (now - t0 > (cfg.timeout || 120) * 1000) {
        if (!tries) mistakes.push({ q: `排成通順的句子：${Kid.shuffle(q.answer).join('／')}`, a: q.note });
        tries = 2;
        reveal('時間到！正確的順序在上面');
        return;
      }
      if (drag) return;                             // 正在用滑鼠拖
      const pts = raisedPoints(people, hands, -1);  // 這個遊戲下面也有東西要拿，手不用舉過屁股
      if (!held) {
        const t = grab(under(pts, stage), now);
        if (t) { held = t; heldAt = { x: t.x, y: t.y }; lost = 0; lift(t, true); Kid.sound.play('flip'); }
        return;
      }
      // 抓著的語詞跟著「離它最近的那隻手」走
      let best = null, bestD = 0.32;
      for (const p of pts) {
        const d = Math.hypot((p.x - heldAt.x) * Kid.pose.aspect, p.y - heldAt.y);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (!best) {
        lost += dt;
        if (lost > 800) { const t = held; held = null; clearHover(); home(t); }
        return;
      }
      lost = 0;
      heldAt = best;
      held.x = Math.max(0.06, Math.min(0.94, best.x));
      held.y = Math.max(0.12, Math.min(0.9, best.y));
      put(held);
      const k = slotAt(held.x, held.y);
      if (k !== hover) { clearHover(); hover = k; hoverSince = now; }
      if (k >= 0) {
        const p = Math.min(1, (now - hoverSince) / DROP_MS);
        slotNodes[k].style.setProperty('--p', p);
        if (p >= 1) { const t = held; held = null; clearHover(); place(t, k); }
      }
    },
  });
};
})();
