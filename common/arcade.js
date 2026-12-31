// arcade.js：國英數的「動手」玩法。有攝影機就用手玩（跟首頁一樣只看手掌）；沒有攝影機，用滑鼠或手指點也可以。
//
//   catch    接球（英文的聽音辨字接球）：題目在上面，答案泡泡從天而降，用手去接（打）正確的那一顆
//   sides    左右選邊站：畫面分左右兩邊，身體移到答案的那一邊，站 1 秒就是選它（這個看身體，不看手）
//   connect  數字連連看：畫面上散著數字泡泡，照順序（或照規律）一個一個用手碰
//   whack    打地鼠：畫面上有很多字卡，聽聲音（或看提示），用手打正確的字
//   line     排隊：✊ 握拳抓住語詞，移到上面的格子 🖐️ 張開手放下，排成一句話（游標在手掌中心）
//
// 選邊站以外只用手部辨識的食指尖（跟首頁的 🖐️ 游標一樣），不看身體；辨識服務沒開手部辨識時，才退回用舉起來的手腕。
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

/** 有沒有用手部辨識（辨識服務的 hello 有 hands 模組） */
const handMode = () => !!Kid.pose.info?.modules?.hands;

/** 手的位置：只看手部辨識的食指尖，跟首頁的游標一樣。舞台座標 0～1，已經照鏡子翻過來。
 *  手部辨識沒開：退回用舉起來的手腕（slack 同 raisedPoints） */
function handPoints(people, hands, slack) {
  if (!handMode()) return raisedPoints(people, [], slack);
  return hands.filter((h) => h.kp?.[8]).map((h) => Kid.body.toStage(1 - h.kp[8][0], h.kp[8][1]));
}

/** 畫手：用手玩的遊戲不畫骨架，只在食指尖放一個跟首頁一樣的 🖐️ 游標（浮在按鈕上面，才不會被泡泡、字卡蓋住）。
 *  手部辨識沒開：照舊畫骨架 */
const marks = new WeakMap();      // 每個舞台自己的 🖐️（幾隻手就幾個）
function drawHands(stage, people, hands, view) {
  if (!handMode()) stage.people(people, view);
  drawMarks(stage, handMode() ? handPoints(people, hands) : []);
}
/** 在這些位置（舞台座標）放 🖐️，多的收起來 */
function drawMarks(stage, pts) {
  const pool = marks.get(stage) || [];
  marks.set(stage, pool);
  while (pool.length < pts.length) {
    const mark = el('div', { class: 'hand-mark' }, el('span', { text: '🖐️' }));
    stage.overlay.append(mark);
    pool.push(mark);
  }
  pool.forEach((mark, k) => {
    mark.hidden = k >= pts.length;
    if (!mark.hidden) { mark.style.left = `${pts[k].x * 100}%`; mark.style.top = `${pts[k].y * 100}%`; }
  });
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
  Kid.oneLine(prompt);                                     // 題目一排顯示，太長就自動縮小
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

const NEAR = '坐或站在鏡頭前面，把手舉到鏡頭看得到的地方；用食指去碰。';

Kid.arcade = { hud, handMode, drawHands, drawMarks };      // 給 dart.js（氣球射飛鏢）用

// ================================================================ 接球
// cfg：{ title, tip, fall: 泡泡掉一個畫面高要幾秒, wide: 泡泡是長條形（英文單字）,
//        questions: [{ label, prompt, say: 唸出來的字, lang, answer, choices, explain, review }] }
Kid.engines.catch = (host, cfg, api) => {
  const qs = cfg.questions;
  const mistakes = [];
  const ui = hud(qs, '用手接住正確的答案！');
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
    ui.label.textContent = q.label || '用手接住正確的答案！';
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
    title: cfg.title, tip: cfg.tip || NEAR, optional: true, extra: 'arcade', intro: ui.intro, idle: drawHands,
    start(stage) { stage.overlay.append(field, ui.top, ui.msg); next(); },
    frame({ now, dt, people, hands, view, stage }) {
      drawHands(stage, people, hands, view);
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
      const got = hold(touched(balls.filter((b) => b.y > 0.02), handPoints(people, hands), stage), now);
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
    ui.prompt.replaceChildren(...(q.plain ? Kid.quotePlain(q.prompt) : [q.prompt]));      // 考讀音：只有「」裡的字不加注音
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
/** 照順序連起來會變成的簡單圖形。path：像 SVG 的路徑（0～1，y 往下；L 直線、Q／C 曲線，Z 接回起點），照連的順序畫；
 *  w：寬是高的幾倍；keep：不能拉寬；flip：可以左右翻過來。每個角都放一顆泡泡，數字比角多的時候，平均放在線上 */
const SHAPES = [
  // 直線的
  { name: '三角形', emoji: '🔺', w: 1.45, path: 'M .5 0 L 1 1 L 0 1 Z' },
  { name: '正方形', emoji: '🟩', w: 1, keep: true, path: 'M 0 0 L 1 0 L 1 1 L 0 1 Z' },
  { name: '長方形', w: 2, path: 'M 0 0 L 1 0 L 1 1 L 0 1 Z' },
  { name: '菱形', emoji: '🔷', w: 1.5, path: 'M .5 0 L 1 .5 L .5 1 L 0 .5 Z' },
  { name: '梯形', w: 1.8, path: 'M .25 0 L .75 0 L 1 1 L 0 1 Z' },
  { name: '六邊形', w: 1.7, path: 'M .25 0 L .75 0 L 1 .5 L .75 1 L .25 1 L 0 .5 Z' },
  { name: '房子', emoji: '🏠', w: 1.4, path: 'M 0 1 L 0 .45 L .5 0 L 1 .45 L 1 1 Z' },
  { name: '鑽石', emoji: '💎', w: 1.7, path: 'M .25 0 L .75 0 L 1 .38 L .5 1 L 0 .38 Z' },
  { name: '帆船', emoji: '⛵', w: 1.6, flip: true, path: 'M .2 1 L 0 .6 L .45 .6 L .45 0 L 1 .6 L .8 1 Z' },
  { name: '皇冠', emoji: '👑', w: 1.6, path: 'M 0 1 L 0 .1 L .27 .55 L .5 0 L .73 .55 L 1 .1 L 1 1 Z' },
  { name: '高山', emoji: '⛰️', w: 2.6, flip: true, path: 'M 0 1 L .25 .15 L .45 .7 L .7 0 L 1 1' },
  // 彎彎的
  { name: '圓形', emoji: '⭕', w: 1, keep: true, path: 'M .5 0 C .78 0 1 .22 1 .5 C 1 .78 .78 1 .5 1 C .22 1 0 .78 0 .5 C 0 .22 .22 0 .5 0 Z' },
  { name: '愛心', emoji: '❤️', w: 1.2, path: 'M .5 1 C .2 .78 0 .55 0 .3 C 0 .02 .38 -.04 .5 .25 C .62 -.04 1 .02 1 .3 C 1 .55 .8 .78 .5 1 Z' },
  { name: '月亮', emoji: '🌙', w: 1.1, flip: true, path: 'M .8 0 C -.27 0 -.27 1 .8 1 C .4 .78 .4 .22 .8 0 Z' },
  { name: '雲朵', emoji: '☁️', w: 1.8, path: 'M .1 1 L .9 1 C 1.08 1 1.08 .55 .8 .55 C .8 .1 .3 .05 .3 .45 C .02 .4 -.08 1 .1 1 Z' },
  { name: '波浪', emoji: '🌊', w: 2.6, flip: true, path: 'M 0 .5 Q .125 -.1 .25 .5 Q .375 1.1 .5 .5 Q .625 -.1 .75 .5 Q .875 1.1 1 .5' },
  { name: '葉子', emoji: '🍃', w: 1.6, flip: true, path: 'M 0 1 C .1 .2 .6 0 1 0 C .9 .8 .4 1 0 1 Z' },
  { name: '水滴', emoji: '💧', w: 1.05, path: 'M .5 0 C .7 .3 1 .5 1 .72 C 1 .9 .78 1 .5 1 C .22 1 0 .9 0 .72 C 0 .5 .3 .3 .5 0 Z' },
  { name: '冰淇淋', emoji: '🍦', w: 1, path: 'M .5 1 L .12 .45 C .05 -.12 .95 -.12 .88 .45 Z' },
  { name: '蘑菇', emoji: '🍄', w: 1.4, path: 'M 0 .55 C 0 -.15 1 -.15 1 .55 L .68 .55 L .68 1 L .32 1 L .32 .55 Z' },
  { name: '大樹', emoji: '🌳', w: 1.5, path: 'M .3 1 L .3 .6 C -.12 .7 -.08 0 .5 0 C 1.08 0 1.12 .7 .7 .6 L .7 1 Z' },
  { name: '小魚', emoji: '🐟', w: 1.8, flip: true, path: 'M 0 .5 C .3 -.15 .7 -.05 1 .85 L 1 .15 C .7 1.05 .3 1.15 0 .5 Z' },
  { name: '彩虹', emoji: '🌈', w: 2, path: 'M 0 1 C 0 -.33 1 -.33 1 1 L .72 1 C .72 .3 .28 .3 .28 1 Z' },
  { name: '鈴鐺', emoji: '🔔', w: 1.1, path: 'M .1 .85 C .25 .7 .1 0 .5 0 C .9 0 .75 .7 .9 .85 Z' },
];

/** 把 'M x y L x y Q cx cy x y C c1x c1y c2x c2y x y Z' 拆成一段一段（每段：[起點, 控制點…, 終點]） */
function parsePath(str) {
  const t = str.trim().split(/[\s,]+/);
  const segs = [];
  let i = 0, at = null, start = null, closed = false;
  const pairs = (k) => Array.from({ length: k }, () => [+t[i++], +t[i++]]);
  while (i < t.length) {
    const cmd = t[i++];
    if (cmd === 'M') at = start = pairs(1)[0];
    else if (cmd === 'L' || cmd === 'Q' || cmd === 'C') {
      const p = pairs({ L: 1, Q: 2, C: 3 }[cmd]);
      segs.push([at, ...p]);
      at = p[p.length - 1];
    } else if (cmd === 'Z') {
      closed = true;
      if (Math.hypot(at[0] - start[0], at[1] - start[1]) > 1e-6) segs.push([at, start]);
    }
  }
  return { segs, closed };
}
/** 貝茲曲線（直線也可以）在 t 的位置 */
function bez(ctrl, t) {
  let p = ctrl;
  while (p.length > 1) p = p.slice(1).map((b, k) => [p[k][0] + (b[0] - p[k][0]) * t, p[k][1] + (b[1] - p[k][1]) * t]);
  return p[0];
}
const polyLen = (poly) => poly.reduce((sum, p, k) => (k ? sum + Math.hypot(p[0] - poly[k - 1][0], p[1] - poly[k - 1][1]) : 0), 0);
/** 把一條折線照長度切成 parts 段一樣長的 */
function cut(poly, parts) {
  const acc = [0];
  for (let k = 1; k < poly.length; k++) acc.push(acc[k - 1] + Math.hypot(poly[k][0] - poly[k - 1][0], poly[k][1] - poly[k - 1][1]));
  const L = acc[acc.length - 1];
  const at = (s) => {
    let k = 1;
    while (k < poly.length - 1 && acc[k] < s) k++;
    const t = (s - acc[k - 1]) / (acc[k] - acc[k - 1] || 1);
    return [poly[k - 1][0] + (poly[k][0] - poly[k - 1][0]) * t, poly[k - 1][1] + (poly[k][1] - poly[k - 1][1]) * t];
  };
  return Array.from({ length: parts }, (_, j) => {
    const a = (L * j) / parts, b = (L * (j + 1)) / parts;
    return [at(a), ...poly.filter((_, k) => acc[k] > a && acc[k] < b), at(b)];
  });
}
/** 點 p 到線段 ab 的距離 */
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const polyDist = (p, poly) => Math.min(...poly.slice(1).map((b, k) => segDist(p, poly[k], b)));
const corners = (s) => { s.parsed ||= parsePath(s.path); return s.parsed.segs.length + (s.parsed.closed ? 0 : 1); };

/** 把一個圖形放進方框 area（像素），照順序放 n 顆泡泡：角一定放，多的泡泡照長度平均分在各段線上（直線、曲線都一樣）。
 *  回傳 pts：泡泡的位置；pieces：第 k 顆連到下一顆的那段線；gap：泡泡之間最近多遠；line：泡泡離別段線最近多遠 */
function shapeTry(s, n, area) {
  const { x0, x1, y0, y1, room, random = Math.random } = area;
  const { segs, closed } = s.parsed ||= parsePath(s.path);
  const scale = Math.min(((x1 - x0) * room) / s.w, y1 - y0);
  const sh = scale, sw = Math.min((x1 - x0) * room, s.w * scale * (s.keep ? 1.2 : 2.2));      // 橫向拉寬，佔滿大半個畫面（圓形、正方形只能拉一點點）
  const left = x0 + (0.3 + random() * 0.4) * (x1 - x0 - sw), up = y0 + (y1 - y0 - sh) / 2;      // 大概在中間
  const flip = s.flip && random() < 0.5;
  let list = segs.map((seg) => seg.map(([x, y]) => [left + (flip ? 1 - x : x) * sw, up + y * sh]));
  if (closed) { const k = Math.floor(random() * list.length); list = [...list.slice(k), ...list.slice(0, k)]; }      // 從哪個角開始都可以
  if (random() < 0.5) list = list.reverse().map((seg) => seg.slice().reverse());                                         // 反過來連也可以
  const lines = list.map((seg) => (seg.length === 2 ? seg : Array.from({ length: 33 }, (_, j) => bez(seg, j / 32))));
  const len = lines.map(polyLen);
  const add = len.map(() => 0);
  for (let more = n - corners(s); more > 0; more--) {      // 每次給「目前切出來最長的那一段」多一顆泡泡
    let best = 0;
    for (let k = 1; k < lines.length; k++) if (len[k] / (add[k] + 1) > len[best] / (add[best] + 1)) best = k;
    add[best] += 1;
  }
  const pieces = lines.flatMap((poly, k) => cut(poly, add[k] + 1));
  const pts = pieces.map((p) => p[0]);
  if (!closed) pts.push(pieces[pieces.length - 1].at(-1));
  let gap = Infinity, line = Infinity;
  for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++)
    gap = Math.min(gap, Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]));
  pts.forEach((p, a) => pieces.forEach((piece, k) => {
    if (k === a || (closed ? (k + 1) % pieces.length : k + 1) === a) return;      // 自己連出去、連進來的線不算
    line = Math.min(line, polyDist(p, piece));
  }));
  return { shape: s, pts, pieces, gap, line };
}

/** 幫一關挑一個圖形，算出每顆泡泡的位置（0～1）。n：照順序的數字有幾個，extra：干擾的數字有幾個。
 *  用舞台的像素算，圖形才不會被壓扁；泡泡之間太擠、或泡泡壓到別的線的圖形就換一個 */
function shapeLayout(field, top, n, extra) {
  const box = field.getBoundingClientRect();
  const W = box.width || 1600, H = box.height || 900;
  const d = 0.135 * H;                                     // 泡泡的直徑（.arc-field.small .ball）
  const topBox = top?.getBoundingClientRect();
  const y0 = Math.max(0.2 * H, (topBox && topBox.height ? topBox.bottom - box.top : 0.14 * H) + 8 + d / 2);      // 不能碰到題目
  const y1 = Math.max(y0 + 2 * d, 0.72 * H);               // 再低，手就要放下來了
  const x0 = 0.07 * W, x1 = 0.93 * W;
  const area = { x0, x1, y0, y1, room: extra ? 0.9 : 1 };       // 有干擾的數字：旁邊留一點位置
  const fit = (t) => Math.min(t.gap / (d * 1.2), t.line / (d * 0.75));
  const tries = Kid.shuffle(SHAPES.filter((s) => corners(s) <= n)).map((s) => shapeTry(s, n, area));
  const pick = tries.find((t) => fit(t) >= 1) || tries.sort((a, b) => fit(b) - fit(a))[0];
  // 干擾的數字：放在圖形旁邊（或圖形裡面的空位），不會壓到泡泡和線，但也不會跑太遠
  const all = pick.pts.slice();
  for (let e = 0; e < extra; e++) {
    const spots = [];
    for (let gx = 0; gx <= 24; gx++) for (let gy = 0; gy <= 8; gy++) {
      const p = [x0 + ((x1 - x0) * gx) / 24, y0 + ((y1 - y0) * gy) / 8];
      const near = Math.min(...all.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
      const line = Math.min(...pick.pieces.map((piece) => polyDist(p, piece)));
      if (near >= d * 1.3 && line >= d * 0.85) spots.push({ p, near });
    }
    spots.sort((a, b) => a.near - b.near);
    const close = spots.filter((t) => t.near <= (spots[0]?.near ?? 0) + d * 0.6);      // 最靠近圖形的那幾個位置，隨便挑一個
    all.push((close.length ? Kid.pick(close) : spots[0])?.p || [x0 + Math.random() * (x1 - x0), y0]);
  }
  const norm = ([x, y]) => [x / W, y / H];
  return { shape: pick.shape, pos: all.map(norm), pieces: pick.pieces.map((piece) => piece.map(norm)) };
}

Kid.engines.connect = (host, cfg, api) => {
  const boards = cfg.boards;
  const ui = hud(cfg.boards);
  const field = el('div', { class: 'arc-field small' });
  const hold = dwell();
  const log = [];
  let i = -1, board = null, shape = null, pieces = [], balls = [], at = 0, misses = 0, streak = 0, cleared = 0, state = 'idle', pauseUntil = 0, ended = false, t0 = 0;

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
    const numbers = [...board.seq, ...(board.extras || [])];
    const layout = shapeLayout(field, ui.top, board.seq.length, numbers.length - board.seq.length);      // 照順序連起來是一個圖形
    shape = layout.shape;
    pieces = layout.pieces;
    balls = numbers.map((n, k) => makeBall(n, layout.pos[k][0], layout.pos[k][1], (b) => tap(b)));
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
      ui.say('good', `連出一個${shape.name}${shape.emoji ? ` ${shape.emoji}` : ''}！`, board.rule ? `規律：${board.rule}` : '全部連起來了！🎉');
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
    title: cfg.title, tip: cfg.tip || NEAR, optional: true, extra: 'arcade', intro: ui.intro, idle: drawHands,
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
        const drawn = at >= board.seq.length && shape?.parsed.closed ? pieces.length : at - 1;      // 全部連完：圖形接回起點
        pieces.slice(0, drawn).forEach((piece, k) => piece.forEach(([x, y], j) => ctx[k || j ? 'lineTo' : 'moveTo'](x * view.w, y * view.h)));
        ctx.stroke();
      }
      drawHands(stage, people, hands, view);
      if (ended) return;
      if (state === 'pause') { if (now >= pauseUntil) next(); return; }
      if (state !== 'play') return;
      const got = hold(touched(balls, handPoints(people, hands, 0), stage), now);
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

// 槌子：手靠近字卡就出現在字卡旁邊，手停在字卡上會越舉越高，時間到就敲下去。
// 畫法（viewBox 0～100）：握把橫放，尾巴在 (92, 60)，是轉動的中心；槌頭直立在左邊，往下敲的那一面在 (22, 82)。
// 轉 0 度是「敲到了」（握把水平），轉正的角度是把槌頭往上舉（槌頭一直在同一顆字卡的上方）。
const MALLET_SVG = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <line x1="92" y1="60" x2="34" y2="60" stroke="#6b3f1d" stroke-width="12" stroke-linecap="round"/>
  <line x1="92" y1="60" x2="34" y2="60" stroke="#c88a4a" stroke-width="7" stroke-linecap="round"/>
  <rect x="9" y="38" width="26" height="44" rx="7" fill="#c94a27" stroke="#6b2a14" stroke-width="3"/>
  <rect x="9" y="38" width="26" height="9" rx="5" fill="#f2c38a" stroke="#6b2a14" stroke-width="3"/>
  <rect x="9" y="73" width="26" height="9" rx="5" fill="#f2c38a" stroke="#6b2a14" stroke-width="3"/>
  <rect x="13" y="50" width="5" height="20" rx="2.5" fill="#fff" opacity=".35"/></svg>`;
const MALLET_UP = 30;         // 手靠近時舉起來的角度
const MALLET_WIND = 25;       // 手停在字卡上：再往後舉多少（越久越高）
const STRIKE_MS = 380;        // 敲一下的動畫多長
const SHARDS = 8;             // 答對的字卡碎成幾塊

// 指指看（cfg.point）：不用槌子，手指停在字卡上就是選它；選的字卡跳一下（答對變綠、選錯變紅）。

Kid.engines.whack = (host, cfg, api) => {
  const qs = cfg.questions;
  const mistakes = [];
  const ui = hud(qs);
  const field = el('div', { class: 'arc-field' });
  const mallet = el('div', { class: 'mallet', hidden: true });
  mallet.innerHTML = MALLET_SVG;
  const hold = dwell();
  let i = -1, q = null, balls = [], left = 0, wrongs = 0, correct = 0, state = 'idle', pauseUntil = 0, ended = false, t0 = 0;
  let strikeUntil = 0;

  /** 把槌子放到這顆字卡旁邊、轉到 angle 度（0 是敲到） */
  function aimAt(ball, angle) {
    const fr = field.getBoundingClientRect(), r = ball.node.getBoundingClientRect();
    const S = Math.max(r.height, Math.min(r.width, r.height * 1.6)) * 1.5;
    mallet.style.width = mallet.style.height = `${S}px`;
    // 敲的那一面 (22%, 82%) 對準字卡中間偏上
    mallet.style.left = `${r.left - fr.left + r.width / 2 - 0.22 * S}px`;
    mallet.style.top = `${r.top - fr.top + r.height * 0.32 - 0.82 * S}px`;
    setAngle(angle, S);
    mallet.hidden = false;
  }
  /** 轉槌子：握把繞著尾巴轉，同時往左挪一點，讓槌頭一直在這顆字卡的正上方 */
  function setAngle(angle, S = mallet.offsetWidth) {
    mallet.style.setProperty('--a', `${angle}deg`);
    mallet.style.setProperty('--tx', `${-0.7 * S * (1 - Math.cos((angle * Math.PI) / 180))}px`);
  }
  /** 敲下去（手或滑鼠都會） */
  function swing(ball) {
    aimAt(ball, MALLET_UP);
    void mallet.offsetWidth;                         // 先舉起來，再敲下去，動畫才看得到
    mallet.classList.add('strike');
    setAngle(0);
    strikeUntil = performance.now() + STRIKE_MS;
    Kid.sound.play('hit');
    const fr = field.getBoundingClientRect(), r = ball.node.getBoundingClientRect();
    const pow = el('div', { class: 'whack-pow' });
    pow.style.left = `${r.left - fr.left + r.width / 2}px`;
    pow.style.top = `${r.top - fr.top + r.height * 0.32}px`;
    pow.style.width = pow.style.height = `${r.height * 0.9}px`;
    api.later(() => { field.append(pow); api.later(() => pow.remove(), 450); }, 80);
  }
  /** 答對：變綠色、裂開，再碎成好幾塊飛出去 */
  function smash(ball) {
    const node = ball.node;
    node.classList.add('crack');
    api.later(() => {
      if (!node.isConnected) return;
      const w = node.offsetWidth, h = node.offsetHeight;
      const cls = [...node.classList].filter((c) => !['mole', 'hint', 'crack', 'shake'].includes(c)).join(' ');
      const turn = Math.random() * Math.PI * 2;
      for (let k = 0; k < SHARDS; k++) {
        const a1 = turn + (k / SHARDS) * Math.PI * 2, a2 = turn + ((k + 1) / SHARDS) * Math.PI * 2, am = (a1 + a2) / 2;
        const pt = (a) => `${50 + 75 * Math.cos(a)}% ${50 + 75 * Math.sin(a)}%`;
        const piece = el('div', { class: `${cls} shard`, 'aria-hidden': 'true' });
        piece.innerHTML = node.innerHTML;
        piece.style.left = node.style.left;
        piece.style.top = node.style.top;
        piece.style.width = `${w}px`;
        piece.style.height = `${h}px`;
        piece.style.clipPath = `polygon(50% 50%, ${pt(a1)}, ${pt(am)}, ${pt(a2)})`;
        const fly = (0.7 + Math.random() * 0.5) * h;
        piece.style.setProperty('--dx', `${Math.cos(am) * fly}px`);
        piece.style.setProperty('--dy', `${Math.sin(am) * fly + h * 0.35}px`);      // 碎片往外飛，也往下掉一點
        piece.style.setProperty('--rot', `${(Math.random() - 0.5) * 240}deg`);
        field.append(piece);
        api.later(() => piece.remove(), 900);
      }
      node.classList.add('smashed');
    }, 170);
  }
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
    ui.prompt.replaceChildren(...(q.plain ? Kid.quotePlain(q.prompt) : [q.prompt]));      // 考讀音：只有「」裡的字不加注音
    ui.prompt.classList.toggle('emoji', !!q.emoji);
    field.classList.toggle('plain-han', !!q.plain);          // 看注音就知道答案：字卡不加注音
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
      ui.say('good', cfg.point ? '答對了！🎉' : '打到了！🎉', q.explain);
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
    const ok = q.answers.includes(ball.text);
    if (!cfg.point) swing(ball);                             // 打地鼠：槌子敲下去；指指看不用槌子
    if (ok) {
      ball.node.classList.remove('hint');
      ball.node.classList.add('right');
      ball.node.disabled = true;
      if (cfg.point) ball.node.classList.add('picked');      // 指指看：答對的字卡跳一下
      else smash(ball);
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
    ball.node.classList.add('shake', 'wrong');
    ui.say('bad', `不是「${ball.text}」，再找找看`);
    if (wrongs >= 2) for (const b of balls) if (q.answers.includes(b.text) && !b.node.disabled) b.node.classList.add('hint');
  }

  Kid.body.game(host, {
    title: cfg.title, tip: cfg.tip || NEAR, optional: true, extra: 'arcade', intro: ui.intro, idle: drawHands,
    start(stage) { stage.overlay.append(field, ui.top, ui.msg, ...(cfg.point ? [] : [mallet])); next(); },
    frame({ now, people, hands, view, stage }) {
      drawHands(stage, people, hands, view);
      const striking = now < strikeUntil;
      if (!striking) mallet.classList.remove('strike');
      if (ended || state !== 'play') {
        if (!striking) mallet.hidden = true;
        if (!ended && state === 'pause' && now >= pauseUntil) next();
        return;
      }
      const pts = handPoints(people, hands, 0);
      const hit = touched(balls, pts, stage);
      const got = hold(hit, now);
      // 槌子：手靠近哪一顆就出現在哪一顆旁邊；停在上面越久舉越高（跟字卡變黃的進度一樣）
      if (!cfg.point && !striking && !got) {
        const near = hit || touched(balls, pts, stage, 1.8);
        if (near) aimAt(near, MALLET_UP + MALLET_WIND * (hit ? parseFloat(hit.node.style.getPropertyValue('--p')) || 0 : 0));
        else mallet.hidden = true;
      }
      if (got) tap(got);
      if (state === 'play' && now - t0 > (cfg.timeout || 25) * 1000) settle(false);
    },
  });
};

// ================================================================ 排隊（把語詞拖到正確的順序）
// cfg：{ title, tip, timeout: 一題最多幾秒, questions: [{ label, answer: [語詞…], alts: [[這樣排也算對]…], note: 整句話 }] }
// 版面：答案格在上面排成一整排（像一句話），打亂的語詞分在左右兩欄（左手拿左邊、右手拿右邊，中間留給人站）。
// 用手（手部辨識）：游標在手掌中心；🖐️ 張開手移到語詞上，✊ 握拳就抓起來，移到格子上張開手就放下。
// 沒開手部辨識：退回用舉起來的手腕，碰語詞 0.3 秒抓起來、在格子上停 0.4 秒放下。
// 用滑鼠／手指：直接拖；或點一下就放進第一個空格。
// 每放一格馬上判斷：對的變綠色、鎖住（拿不走、也不會被換掉）；錯的變紅色，0.6 秒後飛回原位。
// 計分：這一題有放錯過就不算「一次就對」；同一題錯 3 次，下一個該放的語詞會閃爍提示；時間到才公布答案。
const DROP_MS = 400;          // 沒有手部辨識：在格子上停多久放下
const BOUNCE_MS = 600;        // 放錯的語詞停在格子上多久再飛回去
const FIST_MS = 150;          // 握拳要維持多久才算「抓」
const OPEN_MS = 200;          // 張開要維持多久才算「放」（偶爾認錯一兩格畫面不會掉）
const JITTER = 0.03;          // 手在這個範圍裡晃不算有動（沒在用的手也會微微晃）
const MATCH_DIST = 0.3;       // 這一格的手離上一格的手多遠以內，算同一隻手
const GRAB_WINDOW = 450;      // 握拳之後這麼久之內碰到語詞都算抓到（先握拳再移過去也可以）
const HINT_AFTER = 3;         // 同一題錯幾次開始提示

/** 手掌：手部辨識每隻手的手掌中心（手腕＋四根指根的平均），加上平滑、握拳／張開的判斷。
 *  回傳每一格的手 [{ id, x, y, closed, closedAt, fist, travel }]，x、y 是舞台座標 0～1；travel：最近動了多少 */
function palmTracker() {
  let tracks = [], nextId = 1;
  return (hands, now) => {
    const seen = new Set(), found = [];
    for (const h of hands) {
      const kp = h.kp;
      if (!kp || kp.length < 21) continue;
      const ids = [0, 5, 9, 13, 17];
      const cx = ids.reduce((s, i) => s + kp[i][0], 0) / ids.length;
      const cy = ids.reduce((s, i) => s + kp[i][1], 0) / ids.length;
      const p = Kid.body.toStage(1 - cx, cy);
      const four = (h.fingers || []).slice(1);                     // 食指～小指
      found.push({ p, side: h.side, fist: four.length === 4 && four.every((f) => !f), open: four.filter(Boolean).length >= 3 });
    }
    // 跟上一格的手配對（同一隻手才會平滑、記得有沒有握拳）：
    // 兩隻手都在的時候，不是一隻一隻挑最近的（會配反），而是所有配法裡先配距離最近的那一對；左右手不一樣的扣分
    const aspect = Kid.pose.aspect || 4 / 3;
    const pairs = [];
    found.forEach((f, fi) => tracks.forEach((t) => {
      const d = Math.hypot((t.x - f.p.x) * aspect, t.y - f.p.y) + (t.side && f.side && t.side !== f.side ? 0.08 : 0);
      if (d < MATCH_DIST) pairs.push({ f, fi, t, d });
    }));
    pairs.sort((a, b) => a.d - b.d);
    const match = new Map();
    for (const pr of pairs) if (!match.has(pr.fi) && !seen.has(pr.t)) { match.set(pr.fi, pr.t); seen.add(pr.t); }
    found.forEach((f, fi) => {
      const { p, fist, open } = f;
      let tr = match.get(fi);
      if (!tr) {
        tr = { id: nextId++, x: p.x, y: p.y, closed: false, closedAt: 0, fistT: 0, openT: 0, at: now, travel: 0 };
        tracks.push(tr);
      }
      tr.side = f.side;
      tr.fist = fist;
      const dt = Math.min(200, now - tr.at);
      // 平滑：手動得快就跟得快，手幾乎不動就壓住抖動
      const move = Math.hypot(p.x - tr.x, p.y - tr.y);
      const a = Math.min(0.85, 0.3 + move * 6);
      tr.x += (p.x - tr.x) * a;
      tr.y += (p.y - tr.y) * a;
      // 最近動了多少（2 秒前的慢慢忘掉）：兩隻手都在的時候，用來分哪一隻是正在玩的手。
      // 手離上次記下的位置超過 JITTER 才算動了一次（再從新的位置算起）：慢慢移也會累積，原地小小的晃不算
      tr.travel *= Math.exp(-dt / 2000);
      if (tr.rx === undefined) { tr.rx = p.x; tr.ry = p.y; }
      const moved = Math.hypot((p.x - tr.rx) * aspect, p.y - tr.ry);
      if (moved > JITTER) { tr.travel += moved; tr.rx = p.x; tr.ry = p.y; }
      if (fist) { tr.openT = 0; tr.fistT += dt; if (!tr.closed && tr.fistT >= FIST_MS) { tr.closed = true; tr.closedAt = now; } }
      else if (open) { tr.fistT = 0; tr.openT += dt; if (tr.closed && tr.openT >= OPEN_MS) tr.closed = false; }
      tr.at = now;
      seen.add(tr);
    });
    tracks = tracks.filter((t) => seen.has(t) || now - t.at < 500);      // 短暫看不到手（握拳的時候常常這樣）：先留著
    return tracks.filter((t) => t.at === now);
  };
}

/** 在手掌的位置畫 🖐️／✊ */
const palmMarks = new WeakMap();
function drawPalms(stage, palms) {
  const pool = palmMarks.get(stage) || [];
  palmMarks.set(stage, pool);
  while (pool.length < palms.length) {
    const span = el('span', { text: '🖐️' });
    const mark = el('div', { class: 'hand-mark palm' }, span);
    stage.overlay.append(mark);
    pool.push(mark);
  }
  pool.forEach((mark, k) => {
    const h = palms[k];
    mark.hidden = !h;
    if (!h) return;
    mark.style.left = `${h.x * 100}%`;
    mark.style.top = `${h.y * 100}%`;
    mark.classList.toggle('fist', h.closed);
    mark.firstChild.textContent = h.closed ? '✊' : '🖐️';
  });
}

Kid.engines.line = (host, cfg, api) => {
  const qs = cfg.questions;
  const mistakes = [];
  const ui = hud(qs);
  const field = el('div', { class: 'arc-field' });
  const hint = el('div', { class: 'arc-msg arc-hint', hidden: true },
    el('b', { text: '✊ 握拳＝抓　🖐️ 張開＝放' }));
  const grab = dwell();
  const track = palmTracker();
  let stageNode = null;
  let i = -1, q = null, toks = [], slots = [], slotPos = [], slotNodes = [], tries = 0, correct = 0;
  let state = 'idle', pauseUntil = 0, ended = false, t0 = 0;
  let held = null, heldBy = 0, heldAt = null, lost = 0, hover = -1, hoverSince = 0, drag = null, aim = null;

  /** 答案格：上面排成一整排 */
  function slotSpots(n) {
    const step = Math.min(0.2, 0.94 / n);
    return Array.from({ length: n }, (_, k) => ({ x: 0.5 + (k - (n - 1) / 2) * step, y: 0.27, w: step }));
  }
  /** 語詞：分在左右兩欄（左邊多放一個） */
  function homeSpots(n) {
    const left = Math.ceil(n / 2), right = n - left;
    const col = (m, x) => {
      const step = m > 1 ? Math.min(0.135, 0.42 / (m - 1)) : 0;
      return Array.from({ length: m }, (_, k) => ({ x, y: 0.45 + k * step, w: 0.19 }));
    };
    return [...col(left, 0.13), ...col(right, 0.87)];
  }
  const put = (t) => { t.node.style.left = `${t.x * 100}%`; t.node.style.top = `${t.y * 100}%`; };
  const fit = (t, w) => { t.node.style.width = `${w * 92}%`; };      // 在格子裡用格子的寬度，回到兩邊用原本的寬度
  const slotAt = (x, y) => slotPos.findIndex((s) => Math.abs(x - s.x) < s.w / 2 && Math.abs(y - s.y) < 0.075);
  const free = (k) => k >= 0 && !slots[k] && !slotNodes[k].classList.contains('bad');
  const answers = () => [q.answer, ...(q.alts || [])];
  /** 跟已經鎖住的格子對得起來的答案（有兩種排法都算對的題目，要一起看） */
  const possible = () => answers().filter((a) => slots.every((t, k) => !t || a[k] === t.text));

  function clearHover() {
    if (hover >= 0) { slotNodes[hover]?.style.removeProperty('--p'); slotNodes[hover]?.classList.remove('hot'); }
    hover = -1;
  }
  function setHover(k, now) {
    if (k === hover) return;
    clearHover();
    if (!free(k)) return;
    hover = k;
    hoverSince = now;
    slotNodes[k].classList.add('hot');
  }
  function setAim(t) {
    if (aim === t) return;
    aim?.node.classList.remove('aim');
    aim = t;
    aim?.node.classList.add('aim');
  }
  function lift(t, byHand) {
    setAim(null);
    t.node.classList.remove('shake', 'hint');
    t.node.classList.add('held');
    t.node.classList.toggle('hand', !!byHand);
  }
  function home(t) {
    if (t.slot !== null) { slots[t.slot] = null; t.slot = null; }
    t.x = t.home.x; t.y = t.home.y;
    fit(t, t.home.w);
    t.node.classList.remove('held', 'hand', 'placed', 'right', 'wrong');
    put(t);
  }
  function seat(t, k) {
    if (t.slot !== null) slots[t.slot] = null;
    slots[k] = t; t.slot = k;
    t.x = slotPos[k].x; t.y = slotPos[k].y;
    fit(t, slotPos[k].w);
    t.node.classList.remove('held', 'hand', 'shake', 'hint');
    t.node.classList.add('placed');
    put(t);
  }
  /** 放進第 k 格：對的鎖住變綠色，錯的變紅色再飛回去 */
  function place(t, k) {
    clearHover();
    if (!free(k)) { home(t); return; }               // 格子有人了：回原位，不算錯
    if (possible().some((a) => a[k] === t.text)) {
      seat(t, k);
      t.node.classList.add('right');
      slotNodes[k].classList.add('ok');
      ui.msg.hidden = true;
      if (slots.every(Boolean)) { done(); return; }
      Kid.sound.play('pick');
      showHint();
      return;
    }
    // 放錯：先停在格子上（紅色），一下子再飛回原位
    tries += 1;
    if (tries === 1) mistakes.push({ q: `排成通順的句子：${Kid.shuffle(q.answer).join('／')}`, a: q.note });
    Kid.sound.play('wrong');
    t.busy = true;
    t.x = slotPos[k].x; t.y = slotPos[k].y;
    fit(t, slotPos[k].w);
    t.node.classList.remove('held', 'hand');
    t.node.classList.add('wrong');
    put(t);
    slotNodes[k].classList.add('bad');
    ui.say('bad', '不是這一格喔，再想想！');
    const asked = q;
    setTimeout(() => {
      slotNodes[k]?.classList.remove('bad');
      if (q !== asked || state !== 'play') return;
      t.busy = false;
      if (!ui.msg.classList.contains('good')) ui.msg.hidden = true;
      t.node.classList.add('shake');
      home(t);
      showHint();
    }, BOUNCE_MS);
  }
  /** 錯了 3 次以上：最左邊的空格該放的語詞閃爍 */
  function showHint() {
    for (const t of toks) t.node.classList.remove('hint');
    if (tries < HINT_AFTER || state !== 'play') return;
    const k = slots.findIndex((s) => !s);
    const a = possible()[0];
    if (k < 0 || !a) return;
    const t = toks.find((x) => x.slot === null && !x.busy && x.text === a[k]);
    t?.node.classList.add('hint');
  }

  function freeze(cls) {
    state = 'pause';
    held = null; drag = null;
    clearHover();
    setAim(null);
    for (const t of toks) { t.node.disabled = true; t.node.classList.remove('held', 'hand', 'hint', 'wrong'); if (cls) t.node.classList.add(cls); }
  }
  function done() {
    if (tries === 0) correct += 1;
    freeze('right');
    Kid.sound.play('right');
    ui.say('good', tries === 0 ? '排對了！🎉' : '完成了！👍', q.note);
    Kid.speak(q.note, 'zh-TW', 0.9);
    pauseUntil = performance.now() + 3200;
  }
  function reveal(title) {
    const a = possible()[0] || q.answer;
    for (const t of toks) { t.busy = false; home(t); }
    for (const n of slotNodes) n.classList.remove('ok', 'bad', 'hot');
    const rest = [...toks];
    a.forEach((text, k) => seat(rest.splice(rest.findIndex((t) => t.text === text), 1)[0], k));
    freeze('reveal');
    ui.say('bad', title, a.join(''));
    Kid.speak(q.note, 'zh-TW', 0.9);
    pauseUntil = performance.now() + 5000;
  }

  const movable = (t) => state === 'play' && t.slot === null && !t.busy;
  function makeTok(text, spot) {
    const t = { text, home: spot, x: spot.x, y: spot.y, slot: null, busy: false, node: null };
    const size = text.length <= 2 ? 's1' : text.length <= 3 ? 's2' : text.length <= 4 ? 's3' : 's4';
    const node = t.node = el('button', { class: `tok-card ${size}`, type: 'button', text });
    node.style.width = `${spot.w * 92}%`;
    put(t);
    node.addEventListener('pointerdown', (e) => {
      if (!movable(t) || held === t) return;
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
      setHover(slotAt(t.x, t.y), performance.now());
    });
    const drop = (cancel) => {
      if (!drag || drag.t !== t) return;
      const d = drag;
      drag = null;
      clearHover();
      if (state !== 'play') return;
      if (cancel) { home(t); return; }
      if (!d.moved) {                               // 沒有拖，只是點一下：放進第一個空格
        const k = slots.findIndex((s, j) => !s && free(j));
        if (k >= 0) place(t, k);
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
    tries = 0; held = null; drag = null; hover = -1; aim = null;
    api.progress(i, qs.length);
    ui.label.textContent = q.label || '';
    ui.prompt.textContent = '把語詞排成一句話';
    ui.msg.hidden = true;
    const n = q.answer.length;
    slotPos = slotSpots(n);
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
    const homes = homeSpots(n);
    toks = order.map((text, k) => makeTok(text, homes[k]));
    field.replaceChildren(...slotNodes, ...toks.map((t) => t.node));
    state = 'play';
    t0 = performance.now();
  }

  /** 哪一個還沒放的語詞在這些點下面（舞台座標） */
  function under(pts, stage) {
    const box = stage.node.getBoundingClientRect();
    return toks.find((t) => {
      if (!movable(t) || t === held) return false;
      const r = t.node.getBoundingClientRect();
      return pts.some((p) => {
        const x = box.left + p.x * box.width, y = box.top + p.y * box.height;
        return x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6;
      });
    }) || null;
  }
  function follow(p) {
    held.x = Math.max(0.06, Math.min(0.94, p.x));
    held.y = Math.max(0.12, Math.min(0.92, p.y));
    put(held);
  }

  /** 用手掌玩（有手部辨識）：握拳抓、張開放 */
  function palmFrame(palms, now, dt, stage) {
    // 兩隻手都在：只有最近動得最多的那隻（正在玩的手）可以抓，兩隻都沒動就先不抓。沒在用的手常常半握著放在字卡旁邊，
    // 一下認成握拳、一下認成張開，不擋掉的話會一直把字卡抓走，正在玩的手就抓不到了
    const active = (h) => palms.length < 2 || (h.travel > 0 && palms.every((p) => p === h || h.travel >= p.travel));
    const grabbing = (h) => h.closed && now - h.closedAt < GRAB_WINDOW && active(h);
    const take = (t, h) => {
      held = t; heldBy = h.id; lost = 0;
      lift(t, true);
      Kid.sound.play('flip');
      follow(h);
    };
    if (!held) {
      clearHover();
      let target = null;
      for (const h of palms) {
        const t = under([h], stage);
        if (!t) continue;
        if (grabbing(h)) { take(t, h); return; }
        if (!h.closed && active(h)) target = t;     // 張開的手停在語詞上：亮起來，告訴他可以握拳了
      }
      setAim(target);
      return;
    }
    // 拿著語詞的不是正在玩的手：正在玩的手一握拳，就交給它（握在這張上面就接手，握在別張上面就換那張）
    for (const p of palms) {
      if (p.id === heldBy || !grabbing(p)) continue;
      const aspect = Kid.pose.aspect || 4 / 3;
      if (Math.hypot((p.x - held.x) * aspect, p.y - held.y) < 0.12) { heldBy = p.id; lost = 0; break; }
      const t = under([p], stage);
      if (t) { const old = held; held = null; clearHover(); home(old); take(t, p); return; }
    }
    let h = palms.find((p) => p.id === heldBy);
    if (!h) {
      // 抓著的手被認成另一隻（或一下子沒認到又出現）：交給語詞旁邊最近、沒有張開的手，當作它還握著，接著拖
      const aspect = Kid.pose.aspect || 4 / 3;
      let best = 0.25;
      for (const p of palms) {
        const d = Math.hypot((p.x - held.x) * aspect, p.y - held.y);
        if (d < best && (p.closed || p.fist)) { best = d; h = p; }
      }
      if (h) { heldBy = h.id; h.closed = true; h.openT = 0; }
    }
    if (!h) {                                       // 手不見了：等一下，還是不見就放回去
      lost += dt;
      if (lost > 1200) { const t = held; held = null; clearHover(); home(t); }
      return;
    }
    lost = 0;
    follow(h);
    const k = slotAt(held.x, held.y);
    setHover(k, now);
    if (!h.closed) {                                // 張開手：放下
      const t = held;
      held = null;
      if (k >= 0) place(t, k); else { clearHover(); home(t); }
    }
  }

  /** 沒有手部辨識（只有手腕）：碰一下抓起來、在格子上停一下放下 */
  function wristFrame(pts, now, dt, stage) {
    if (!held) {
      const t = grab(under(pts, stage), now);
      if (t) { held = t; heldAt = { x: t.x, y: t.y }; lost = 0; lift(t, true); Kid.sound.play('flip'); }
      return;
    }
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
    follow(best);
    const k = slotAt(held.x, held.y);
    setHover(k, now);
    if (hover >= 0) {
      const p = Math.min(1, (now - hoverSince) / DROP_MS);
      slotNodes[hover].style.setProperty('--p', p);
      if (p >= 1) { const t = held, kk = hover; held = null; clearHover(); place(t, kk); }
    }
  }

  function idle(stage, people, hands, view) {
    if (handMode()) drawPalms(stage, track(hands, performance.now()));
    else drawHands(stage, people, hands, view);
  }

  Kid.body.game(host, {
    title: cfg.title,
    tip: cfg.tip || '坐或站在鏡頭前面，把手舉到鏡頭看得到的地方。🖐️ 張開手移到語詞上，✊ 握拳抓起來，移到上面的格子再張開手放下。',
    optional: true, extra: 'arcade', intro: ui.intro, idle,
    start(stage) { stageNode = stage.node; stage.overlay.append(field, ui.top, ui.msg, hint); next(); },
    frame({ now, dt, people, hands, view, stage }) {
      const palms = handMode() ? track(hands, now) : null;
      if (palms) drawPalms(stage, palms); else drawHands(stage, people, hands, view);
      hint.hidden = !palms || !ui.msg.hidden || state !== 'play';
      if (ended) return;
      if (state === 'pause') { if (now >= pauseUntil) next(); return; }
      if (state !== 'play') return;
      if (now - t0 > (cfg.timeout || 120) * 1000) {
        if (!tries) mistakes.push({ q: `排成通順的句子：${Kid.shuffle(q.answer).join('／')}`, a: q.note });
        tries = HINT_AFTER;
        reveal('時間到！正確的順序在上面，念一遍吧！');
        return;
      }
      if (drag) return;                             // 正在用滑鼠拖
      if (palms) palmFrame(palms, now, dt, stage);
      else wristFrame(handPoints(people, hands, -1), now, dt, stage);   // 這個遊戲下面也有東西要拿，手不用舉過屁股
    },
  });
};
})();
