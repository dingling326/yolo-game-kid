// body.js：肢體遊戲——攝影機舞台、看懂動作、兩種用身體玩的玩法。
//
//   moves  跟著做：一個一個動作照著做。「維持幾秒」（瑜珈）或「做幾下」（體操）
//   Kid.body.choices()  選擇題的體感版：答案變成畫面上的大泡泡，手伸過去碰 0.7 秒就是選它
//
// 關節資料來自這個專案的辨識服務 server/（motion.js 負責連線）。
// 這裡的座標都已經「照鏡子」翻過來了：x 是螢幕上的左到右（0～1），y 是上到下（0～1）。
// left／right 是小朋友「自己的」左右；因為像照鏡子，他的左手也在螢幕的左邊。
(() => {
'use strict';
const Kid = window.Kid;
const { el } = Kid;

const K = { nose: 0, ls: 5, rs: 6, le: 7, re: 8, lw: 9, rw: 10, lh: 11, rh: 12, lk: 13, rk: 14, la: 15, ra: 16 };
const BONES = [[5, 7], [7, 9], [6, 8], [8, 10], [5, 6], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16]];
const between = (v, a, b) => v !== null && v >= a && v <= b;

// ================================================================ 看懂動作
/** 一個人的關節 → { nose: {x, y}, lw: {x, y}, ... }，看不清楚的是 null */
function joints(person) {
  const out = {};
  for (const [name, i] of Object.entries(K)) {
    const p = person.kp[i];
    out[name] = p && p[2] >= 0.3 ? { x: 1 - p[0], y: p[1] } : null;
  }
  return out;
}
const mid = (a, b) => (a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a || b);
/** 兩點的距離（單位：畫面高度）。畫面不是正方形，x 要先乘上寬高比 */
const dist = (a, b) => (a && b ? Math.hypot((a.x - b.x) * Kid.pose.aspect, a.y - b.y) : null);

/**
 * 把關節換算成「跟身材、遠近無關」的數字，動作的判斷都用這些：
 *   liftL／liftR  手臂抬多高（度）：垂下 0、平舉 90、舉到頭頂 180
 *   upL／upR      手腕比肩膀高      overL／overR  手腕比鼻子高      lowL／lowR  手腕比屁股低
 *   feet          兩腳張多開（幾個肩膀寬）：站好約 0.6、打開 1.5 以上
 *   thigh         大腿有多直（膝蓋到屁股的高度 ÷ 上半身長度）：站直約 0.8、蹲下會變小
 *   footDiff      兩腳的高度差（抬一隻腳會變大）
 *   lean          上半身往哪邊歪：負的是往他自己的左邊、正的是右邊
 * 看不到需要的關節時是 null（判斷就不會過）。看不到人或上半身回傳 null。
 */
// 跳：腳踝（看不到腳就用肩膀）比「平常的高度」高多少。平常的高度會慢慢跟著調整，所以走近、走遠沒關係
let jumpBase = null, jumpKind = '', jumpAt = 0;
function jumpLift(ref, kind, torso) {
  if (!ref) return null;
  const now = performance.now();
  if (jumpBase === null || kind !== jumpKind || now - jumpAt > 3000) { jumpBase = ref.y; jumpKind = kind; }
  const lift = (jumpBase - ref.y) / torso;
  jumpBase += (ref.y - jumpBase) * Math.min(1, (now - jumpAt) / 2000);
  jumpAt = now;
  return lift;
}

function measure(person) {
  const j = joints(person);
  const sh = mid(j.ls, j.rs);
  const hip = mid(j.lh, j.rh);
  const sw = dist(j.ls, j.rs);
  const torso = dist(sh, hip) || (sw ? sw * 1.4 : null);       // 太靠近鏡頭看不到屁股：用肩寬估
  if (!torso) return null;
  const A = Kid.pose.aspect;
  const lift = (s, hand) => {
    if (!s || !hand) return null;
    const dx = (hand.x - s.x) * A;
    const dy = hand.y - s.y;
    const len = Math.hypot(dx, dy);
    return len ? (Math.acos(Math.max(-1, Math.min(1, dy / len))) * 180) / Math.PI : null;
  };
  const thighOf = (h, k) => (h && k ? (k.y - h.y) / torso : null);
  const thighL = thighOf(j.lh, j.lk);
  const thighR = thighOf(j.rh, j.rk);
  const thighs = [thighL, thighR].filter((v) => v !== null);
  const near = (a, b, r) => { const d = dist(a, b); return d !== null && d < r * torso; };
  const kneeY = Math.min(...[j.lk, j.rk].filter(Boolean).map((k) => k.y));       // 沒有膝蓋是 Infinity
  return {
    j, torso,
    liftL: lift(j.ls, j.lw || j.le), liftR: lift(j.rs, j.rw || j.re),
    upL: !!(j.lw && j.ls && j.lw.y < j.ls.y - 0.15 * torso), upR: !!(j.rw && j.rs && j.rw.y < j.rs.y - 0.15 * torso),
    overL: !!(j.lw && j.nose && j.lw.y < j.nose.y), overR: !!(j.rw && j.nose && j.rw.y < j.nose.y),
    lowL: !!(j.lw && hip && j.lw.y > hip.y), lowR: !!(j.rw && hip && j.rw.y > hip.y),
    headL: near(j.lw, j.nose, 0.55), headR: near(j.rw, j.nose, 0.55),
    clap: near(j.lw, j.rw, 0.38),
    jump: j.la && j.ra ? jumpLift(mid(j.la, j.ra), 'feet', torso) : jumpLift(sh, 'shoulders', torso),
    kneesTouched: !!(j.lw && j.rw && j.lw.y > kneeY - 0.3 * torso && j.rw.y > kneeY - 0.3 * torso),
    feet: j.la && j.ra && sw ? (Math.abs(j.la.x - j.ra.x) * A) / sw : null,
    thigh: thighs.length ? thighs.reduce((a, b) => a + b, 0) / thighs.length : null,
    thighL, thighR,
    footDiff: j.la && j.ra ? Math.abs(j.la.y - j.ra.y) / torso : null,
    lean: sh && hip && (j.lh || j.rh) ? ((sh.x - hip.x) * A) / torso : null,
  };
}

// 每個判斷：m 是 measure() 的結果，回傳 true／false
const T = {
  leftUp: (m) => m.upL && !m.upR,
  rightUp: (m) => m.upR && !m.upL,
  bothUp: (m) => m.upL && m.upR,
  armsDown: (m) => between(m.liftL, 0, 45) && between(m.liftR, 0, 45),
  tee: (m) => between(m.liftL, 60, 120) && between(m.liftR, 60, 120),
  head: (m) => m.headL && m.headR,
  bendL: (m) => m.upL && m.upR && m.lean !== null && m.lean < -0.18,
  bendR: (m) => m.upL && m.upR && m.lean !== null && m.lean > 0.18,
  leanL: (m) => m.lean !== null && m.lean < -0.18,
  leanR: (m) => m.lean !== null && m.lean > 0.18,
  mountain: (m) => m.overL && m.overR && between(m.liftL, 150, 180) && between(m.liftR, 150, 180),
  star: (m) => between(m.liftL, 95, 165) && between(m.liftR, 95, 165) && m.feet > 1.4,
  warrior: (m) => T.tee(m) && m.feet > 1.8,
  tree: (m) => m.overL && m.overR && m.footDiff > 0.22,
  chair: (m) => m.upL && m.upR && m.thigh !== null && m.thigh < 0.66,
  triangle: (m) => m.feet > 1.4 && ((m.overL && m.lowR) || (m.overR && m.lowL)),
  goddess: (m) => m.feet > 1.5 && m.upL && m.upR && m.thigh !== null && m.thigh < 0.66,
  squat: (m) => m.thigh !== null && m.thigh < 0.5,
  stand: (m) => m.thigh !== null && m.thigh > 0.68,
  kneeL: (m) => m.thighL !== null && m.thighL < 0.45 && (m.thighR === null || m.thighR > 0.6),
  kneeR: (m) => m.thighR !== null && m.thighR < 0.45 && (m.thighL === null || m.thighL > 0.6),
  jackOpen: (m) => m.upL && m.upR && m.feet > 1.3,
  jackClose: (m) => T.armsDown(m) && m.feet !== null && m.feet < 1.1,
  knees: (m) => m.kneesTouched,
  clap: (m) => m.clap && !m.headL && !m.headR,
  jumpUp: (m) => m.jump !== null && m.jump > 0.1,
  jumpDown: (m) => m.jump !== null && m.jump < 0.04,
  oneLeg: (m) => m.footDiff !== null && m.footDiff > 0.22,
};

// ================================================================ 動作清單
// 「維持」的動作有 test；「做幾下」的動作有 a、b 兩個階段（a 做到算一下，回到 b 才能再算；each: true 是兩邊都算）
// fig：示範小人的姿勢（la／ra 左右手、ll／rl 左右腳、drop 蹲多低、lean 往哪邊歪）。legs: true 表示腳也要入鏡
const MOVES = {
  leftUp: { name: '舉左手', fig: { la: 'up' }, test: T.leftUp, tip: '只舉左手，舉高高' },
  rightUp: { name: '舉右手', fig: { ra: 'up' }, test: T.rightUp, tip: '只舉右手，舉高高' },
  bothUp: { name: '雙手舉高', fig: { la: 'up', ra: 'up' }, test: T.bothUp, tip: '兩隻手都舉過肩膀' },
  tee: { name: '雙手平舉', fig: { la: 'tee', ra: 'tee' }, test: T.tee, tip: '兩手往旁邊伸直，像飛機' },
  head: { name: '雙手摸頭', fig: { la: 'head', ra: 'head' }, test: T.head, tip: '兩隻手放在頭上' },
  bendL: { name: '向左彎', fig: { la: 'up', ra: 'up', lean: -11 }, test: T.bendL, tip: '雙手舉高，身體往左邊彎' },
  bendR: { name: '向右彎', fig: { la: 'up', ra: 'up', lean: 11 }, test: T.bendR, tip: '雙手舉高，身體往右邊彎' },
  mountain: { name: '山式', fig: { la: 'up', ra: 'up' }, test: T.mountain, tip: '站直，雙手往天空伸到最高' },
  star: { name: '星星式', fig: { la: 'diag', ra: 'diag', ll: 'wide', rl: 'wide' }, test: T.star, tip: '手腳都張開，變成一顆大星星', legs: true },
  warrior: { name: '戰士式', fig: { la: 'tee', ra: 'tee', ll: 'wide', rl: 'wide' }, test: T.warrior, tip: '腳張得很開，雙手平舉', legs: true },
  tree: { name: '樹式', fig: { la: 'up', ra: 'up', ll: 'tree' }, test: T.tree, tip: '一隻腳抬起來，雙手舉過頭，站穩', legs: true },
  chair: { name: '椅子式', fig: { la: 'up', ra: 'up', ll: 'squat', rl: 'squat', drop: 9 }, test: T.chair, tip: '雙手舉高，像坐在空氣椅子上', legs: true },
  triangle: { name: '三角式', fig: { la: 'up', ra: 'low', ll: 'wide', rl: 'wide', lean: 6 }, test: T.triangle, tip: '腳打開，一手摸天空、一手往下', legs: true },
  goddess: { name: '相撲式', fig: { la: 'up', ra: 'up', ll: 'wide', rl: 'wide', drop: 9 }, test: T.goddess, tip: '腳打開蹲低，雙手舉高', legs: true },

  raise: { name: '舉手放下', fig: { la: 'up', ra: 'up' }, a: T.bothUp, b: T.armsDown, tip: '雙手舉高，再放下來' },
  sway: { name: '左右側彎', fig: { la: 'up', ra: 'up', lean: -11 }, a: T.leanL, b: T.leanR, each: true, tip: '身體往左彎、再往右彎' },
  toes: { name: '摸膝蓋再舉高', fig: { la: 'knee', ra: 'knee', drop: 5 }, a: T.knees, b: T.bothUp, tip: '彎腰摸膝蓋，再站直把手舉高', legs: true },
  squats: { name: '蹲下起立', fig: { la: 'fwd', ra: 'fwd', ll: 'squat', rl: 'squat', drop: 12 }, a: T.squat, b: T.stand, tip: '屁股往後坐、蹲低，再站起來', legs: true },
  march: { name: '高抬腿', fig: { ll: 'kneeup', la: 'fwd' }, a: T.kneeL, b: T.kneeR, each: true, tip: '左腳、右腳輪流抬高，膝蓋抬到肚子', legs: true },
  jacks: { name: '開合跳', fig: { la: 'diag', ra: 'diag', ll: 'wide', rl: 'wide' }, a: T.jackOpen, b: T.jackClose, tip: '跳起來手腳打開，再跳回來合起來', legs: true },
  // Simon Says 用的
  clap: { name: '拍手', fig: { la: 'clap', ra: 'clap' }, test: T.clap, tip: '兩隻手在胸前合起來' },
  kneesHold: { name: '摸膝蓋', fig: { la: 'knee', ra: 'knee', drop: 5 }, test: T.knees, tip: '彎腰，兩隻手摸膝蓋', legs: true },
  squatHold: { name: '蹲下', fig: { la: 'fwd', ra: 'fwd', ll: 'squat', rl: 'squat', drop: 12 }, test: T.squat, tip: '屁股往後坐，蹲低', legs: true },
  leanL: { name: '身體往左彎', fig: { lean: -11 }, test: T.leanL, tip: '上半身往左邊彎' },
  leanR: { name: '身體往右彎', fig: { lean: 11 }, test: T.leanR, tip: '上半身往右邊彎' },
  oneLeg: { name: '單腳站', fig: { ll: 'tree' }, test: T.oneLeg, tip: '抬起一隻腳，站穩', legs: true },
  jump: { name: '跳', fig: { la: 'diag', ra: 'diag', drop: -7 }, a: T.jumpUp, b: T.jumpDown, tip: '原地跳起來！' },
  reach: { name: '蹲下再伸高', fig: { la: 'up', ra: 'up' }, a: T.squat, b: T.bothUp, tip: '蹲低，站起來把手伸到最高', legs: true },
};

// ================================================================ 動作名稱：一行放完，不換行
/** 寫上動作名稱，並算出它大約多寬（以字的大小為單位），CSS 用來把字縮小到放得下：
 *  --w：沒有注音（國字、全形符號 1 個字寬，英文數字約半個）；--wz：有注音（國字多出注音，約 1.5 個字寬） */
function setName(node, text) {
  let w = 0, wz = 0;
  for (const ch of String(text)) {
    const han = /[\u3400-\u9fff\uf900-\ufaff]/.test(ch), wide = han || /[\u3000-\u303f\uff00-\uffef]/.test(ch);
    w += wide ? 1 : 0.55;
    wz += han ? 1.5 : wide ? 1 : 0.55;
  }
  node.textContent = text;
  node.style.setProperty('--w', w.toFixed(2));
  node.style.setProperty('--wz', wz.toFixed(2));
}

// ================================================================ 示範小人
const ARM = { down: [36, 50, 35, 66], up: [36, 17, 38, 2], tee: [25, 34, 9, 34], diag: [27, 23, 14, 11],
  head: [26, 27, 43, 13], clap: [32, 50, 49, 42], fwd: [31, 46, 22, 40], knee: [39, 54, 41, 80], low: [33, 50, 27, 64] };
const LEG = { stand: [45, 90, 45, 110], wide: [36, 90, 27, 110], squat: [33, 86, 38, 110], tree: [31, 84, 45, 91], kneeup: [39, 80, 41, 98] };
function figure(spec = {}) {
  const drop = spec.drop || 0;
  const lean = spec.lean || 0;
  const arm = (key, right) => {
    const a = ARM[key || 'down'];
    const fx = (x) => (right ? 100 - x : x) + lean;
    return [[fx(a[0]), a[1] + drop], [fx(a[2]), a[3] + drop]];
  };
  const leg = (key, right) => {
    const a = LEG[key || 'stand'];
    const fx = (x) => (right ? 100 - x : x);
    return [[fx(a[0]), a[1]], [fx(a[2]), a[3]]];
  };
  const sL = [40 + lean, 34 + drop], sR = [60 + lean, 34 + drop], hL = [45, 70 + drop], hR = [55, 70 + drop];
  const [eL, wL] = arm(spec.la), [eR, wR] = arm(spec.ra, true);
  const [kL, aL] = leg(spec.ll), [kR, aR] = leg(spec.rl, true);
  const path = (pts) => 'M' + pts.map((p) => p.join(' ')).join('L');
  const d = [path([wL, eL, sL, sR, eR, wR]), path([sL, hL, hR, sR]), path([aL, kL, hL]), path([aR, kR, hR])].join('');
  const box = el('div', { class: 'figure' });
  box.innerHTML = `<svg viewBox="0 0 100 116" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${50 + lean}" cy="${17 + drop}" r="10" fill="currentColor"/></svg>`;
  return box;
}

// ================================================================ 攝影機舞台
// 舞台的比例可能跟攝影機不一樣（遊戲畫面佔滿頁首下面的空間）：攝影機畫面「裁切填滿」（object-fit: cover，置中）。
// 辨識出來的座標是攝影機畫面的 0～1，要放到舞台上（畫骨架、碰東西）先用 toStage() 換算。
const fit = { sx: 1, sy: 1 };
/** 攝影機畫面的座標（0～1，已經照鏡子翻過）→ 舞台上的座標（0～1；被裁掉的地方會小於 0 或大於 1） */
const toStage = (x, y) => ({ x: (x - 0.5) * fit.sx + 0.5, y: (y - 0.5) * fit.sy + 0.5 });
/** 攝影機畫面（像照鏡子）＋上面一層畫布（骨架）＋再上面一層放按鈕和文字（overlay） */
function createStage(extra = '', optional = false) {      // optional：沒有攝影機也能玩（用滑鼠點），不擋住畫面
  const img = el('img', { alt: '' });
  const canvas = el('canvas');
  const overlay = el('div', { class: 'stage-ui' });
  const needText = el('p');
  const need = el('div', { class: 'stage-need', hidden: true },
    el('h2', { text: '📷 這個遊戲要用攝影機' }), needText,
    el('button', { class: 'btn', text: '🔄 重新連線', onclick: () => Kid.pose.start() }));
  const node = el('div', { class: `stage live ${extra}` }, img, canvas, overlay, need);
  const ctx = canvas.getContext('2d');
  let video = false;

  return {
    node, overlay, ctx,
    /** 每一格都叫一次：調整畫布大小、清空、處理「沒連上」的提示。回傳畫布的寬高（像素） */
    sync() {
      const ok = Kid.pose.connected;
      need.hidden = ok || optional;
      if (!ok && !optional) {
        needText.textContent = Kid.pose.failed || !Kid.pose.on
          ? `連不到辨識服務（${Kid.pose.host}）。請先按 F5 啟動辨識服務，再按「重新連線」。`
          : '正在連線到辨識服務…';
      }
      const wantVideo = ok && Kid.pose.info?.show_video !== false;
      if (wantVideo && !video) img.src = `http://${Kid.pose.host}/video.mjpg`;
      if (!wantVideo && video) img.removeAttribute('src');
      video = wantVideo;
      const w = Math.round(canvas.clientWidth * devicePixelRatio);
      const h = Math.round(canvas.clientHeight * devicePixelRatio);
      if (w && h) {                              // 舞台比攝影機寬：上下裁掉；比較窄：左右裁掉
        const s = w / h, a = Kid.pose.aspect || 4 / 3;
        fit.sx = s > a ? 1 : a / s;
        fit.sy = s > a ? s / a : 1;
      }
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      return { w, h };
    },
    /** 畫骨架。hot：要畫成黃色大圓點的關節編號（預設兩個手腕） */
    people(people, { w, h }, hot = [9, 10]) {
      const u = devicePixelRatio;
      ctx.lineCap = 'round';
      for (const person of people) {
        const kp = person.kp.map((k) => { const p = toStage(1 - k[0], k[1]); return [p.x, p.y, k[2]]; });      // 換成舞台座標（鏡子翻過）
        ctx.lineWidth = 5 * u;
        ctx.strokeStyle = 'rgba(255, 255, 255, .75)';
        for (const [a, b] of BONES) {
          if (kp[a][2] < 0.3 || kp[b][2] < 0.3) continue;
          ctx.beginPath();
          ctx.moveTo(kp[a][0] * w, kp[a][1] * h);
          ctx.lineTo(kp[b][0] * w, kp[b][1] * h);
          ctx.stroke();
        }
        for (const i of hot) {
          if (kp[i][2] < 0.3) continue;
          ctx.beginPath();
          ctx.arc(kp[i][0] * w, kp[i][1] * h, 15 * u, 0, Math.PI * 2);
          ctx.fillStyle = '#ffd54a';
          ctx.fill();
          ctx.lineWidth = 3 * u;
          ctx.strokeStyle = '#fff';
          ctx.stroke();
        }
      }
    },
    destroy() { node.classList.remove('live'); img.removeAttribute('src'); },
  };
}

/** 可以拿來「碰東西」的點：每個人的手腕（feet: true 再加腳踝），還有手部辨識的食指尖。座標 0～1 */
function touchPoints(people, hands, feet = false) {
  const pts = [];
  for (const person of people) {
    for (const i of feet ? [9, 10, 15, 16] : [9, 10]) {
      const p = person.kp[i];
      if (p && p[2] >= 0.3) pts.push(toStage(1 - p[0], p[1]));
    }
  }
  for (const hand of hands) if (hand.kp?.[8]) pts.push(toStage(1 - hand.kp[8][0], hand.kp[8][1]));
  return pts;
}

const INTRO_MS = 5000;      // 遊戲介紹在畫面中間停幾秒
const GATE_PRESS_MS = 1000; // 開始畫面：手停在「馬上開始」上多久算按下

/** 開始畫面用來按按鈕的點：有手部辨識就用食指尖（跟首頁一樣），沒有就用舉起來的手腕（比屁股高）。舞台座標 0～1 */
function pressPoints(people, hands) {
  const tips = hands.filter((h) => h.kp?.[8]).map((h) => toStage(1 - h.kp[8][0], h.kp[8][1]));
  if (tips.length) return tips;
  const pts = [];
  for (const person of people) {
    const kp = person.kp;
    const hips = [kp[11], kp[12]].filter((k) => k && k[2] >= 0.3).map((k) => k[1]);
    const hipY = hips.length ? Math.min(...hips) : 1;
    for (const i of [9, 10]) if (kp[i] && kp[i][2] >= 0.3 && kp[i][1] < hipY - 0.05) pts.push(toStage(1 - kp[i][0], kp[i][1]));
  }
  return pts;
}
const COUNT_FROM = 3;       // 介紹完倒數 3、2、1 才開始

/**
 * 肢體遊戲共用的外殼：舞台、開始前的畫面（介紹 5 秒 → 倒數 3 秒，也可以按「馬上開始」跳到倒數）、每一格的迴圈。
 *   intro                     這個遊戲怎麼玩（大字，放在介紹的中間；遊戲開始後上面就不再顯示）
 *   start(stage, now)         開始的那一刻
 *   frame({ now, dt, m, people, hands, view, stage })   開始之後每一格；m 是主角的 measure()（看不到人是 null）
 *   idle(stage, people, hands, view)   開始前每一格要畫什麼（預設畫骨架；用手玩的遊戲只畫手）
 *   handsOnly                 true：這個遊戲只看手，請辨識服務不要認全身骨架（手會順很多）；people 會是空的。沒有手部辨識時不理它
 * 換頁（舞台不在畫面上了）就自己停下來。
 */
function bodyGame(host, { title, tip, intro = '', start, frame, idle = null, optional = false, extra = '', handsOnly = false }) {
  const stage = createStage(extra, optional);
  const gateBar = el('i');
  const skip = el('button', { class: 'btn', text: '▶ 馬上開始', onclick: () => countdown(performance.now()) });
  const gate = el('div', { class: 'gate' },
    el('h2', { text: title }),
    intro ? el('p', { class: 'gate-intro', text: intro }) : null,
    el('p', { text: tip }),
    el('div', { class: 'bar' }, gateBar),
    skip);
  const count = el('div', { class: 'gate-count' });
  stage.overlay.append(gate);
  if (intro) Kid.speak(intro, 'zh-TW', 1);
  host.className = 'play';
  host.replaceChildren(stage.node);
  // optional 的遊戲：連過一次連不上就不再試（用滑鼠玩），不會每次進來都跳「連不到」
  if (!Kid.pose.on && !(optional && Kid.pose.failed)) Kid.pose.start();

  let playing = false;
  let last = performance.now();
  const shownAt = last;
  let countAt = 0;           // 開始倒數的時間（0＝還在看介紹）
  let shown = 0;             // 倒數現在顯示的數字
  let pressSince = 0;        // 手停在「馬上開始」上，從什麼時候開始
  /** 首頁的游標在遊戲畫面會收起來，所以「馬上開始」要自己看手：停 1 秒就按下（按鈕慢慢填滿顏色） */
  function pressSkip(people, hands, now) {
    const box = stage.node.getBoundingClientRect(), r = skip.getBoundingClientRect();
    const on = pressPoints(people, hands).some((p) => {
      const x = box.left + p.x * box.width, y = box.top + p.y * box.height;
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });
    if (!on) { pressSince = 0; skip.style.removeProperty('--p'); return; }
    pressSince ||= now;
    const p = Math.min(1, (now - pressSince) / GATE_PRESS_MS);
    skip.style.setProperty('--p', p);
    if (p >= 1) skip.click();
  }
  function countdown(now) {
    if (countAt) return;
    countAt = now;
    gate.remove();
    stage.overlay.append(count);
  }
  function go(now) {
    if (playing) return;
    playing = true;
    count.remove();
    start(stage, now);
  }
  function loop(now) {
    if (!stage.node.isConnected) { stage.destroy(); Kid.pose.need({}); return; }
    Kid.pose.need({ pose: !(handsOnly && Kid.pose.info?.modules?.hands) });
    const dt = Math.min(250, now - last);
    last = now;
    const view = stage.sync();
    const msg = Kid.pose.frame();
    const fresh = msg && now - msg.at < 800;
    const people = fresh ? msg.people || [] : [];
    const hands = fresh ? msg.hands || [] : [];
    const m = people[0] ? measure(people[0]) : null;
    if (playing) frame({ now, dt, m, people, hands, view, stage });
    else {
      if (idle) idle(stage, people, hands, view);
      else stage.people(people, view);
      if (!countAt) {
        pressSkip(people, hands, now);
        gateBar.style.width = `${Math.min(100, ((now - shownAt) / INTRO_MS) * 100)}%`;
        if (now - shownAt >= INTRO_MS) countdown(now);
      } else {
        const left = COUNT_FROM - Math.floor((now - countAt) / 1000);
        if (left <= 0) go(now);
        else if (left !== shown) {
          shown = left;
          count.textContent = String(left);
          count.style.animation = 'none';
          void count.offsetWidth;          // 重新播放放大的動畫
          count.style.animation = '';
          Kid.sound.play('pick');
        }
      }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

// ================================================================ 玩法：跟著做（體操、瑜珈）
// cfg：{ title, tip, timeout 每個動作最多幾秒, steps: [{ move, hold: 秒 } 或 { move, reps: 幾下 }, 可加 name 換顯示的名字] }
Kid.engines.moves = (host, cfg, api) => {
  const steps = cfg.steps;
  const log = [];
  let i = -1, step = null, mv = null, label = '';
  let prog = 0, count = 0, phase = 'a', t0 = 0, score = 0, restUntil = 0, ended = false;

  const figBox = el('div', { class: 'move-fig' });
  const nameEl = el('div', { class: 'move-name' });
  const card = el('div', { class: 'move-card' }, figBox, nameEl);
  const big = el('div', { class: 'move-count' });
  const bar = el('i');
  const tipEl = el('div', { class: 'move-tip' });
  const hud = el('div', { class: 'move-hud' }, big, el('div', { class: 'bar' }, bar), tipEl);
  const banner = el('div', { class: 'stage-banner', hidden: true });
  api.progress(0, steps.length, '準備');

  function next(now) {
    i += 1;
    if (i >= steps.length) {
      ended = true;
      const full = log.filter((t) => t.startsWith('✅')).length;
      const ratio = score / steps.length;
      api.finish({ correct: full, total: steps.length, mistakes: [],
        stars: ratio >= 0.85 ? 3 : ratio >= 0.5 ? 2 : 1,
        summary: `完成 ${full} / ${steps.length} 個動作，身體動一動最棒了！`,
        learned: log, learnedTitle: '💪 今天做了這些運動' });
      return;
    }
    step = steps[i];
    mv = MOVES[step.move];
    label = step.name || mv.name;
    prog = 0; count = 0; phase = 'a'; t0 = now;
    // 有圖（瑜珈的熊熊）就放圖，沒有就畫示範小人；flip：左右相反（同一張圖給左邊、右邊用）
    // cfg.demo === false：不放示範（只寫動作名稱）
    figBox.replaceChildren(cfg.demo === false ? '' : step.img
      ? el('img', { class: `move-pic${step.flip ? ' flip' : ''}`, src: step.img, alt: label })
      : figure(mv.fig));
    figBox.hidden = cfg.demo === false;
    setName(nameEl, label);
    api.progress(i, steps.length, `動作 ${i + 1} / ${steps.length}`);
    Kid.speak(label, 'zh-TW', 1);
  }

  function complete(ratio, now) {
    score += ratio;
    const amount = step.reps ? ` ${count} 下` : step.hold >= 2 ? ` ${step.hold} 秒` : '';
    log.push(`${ratio >= 1 ? '✅' : '⏭️'} ${label}${ratio >= 1 ? amount : '（下次再挑戰）'}`);
    Kid.sound.play(ratio >= 1 ? 'right' : 'pick');
    banner.textContent = ratio >= 1 ? Kid.pick(['太棒了！', '好厲害！', '做得好！', '讚！']) : '換下一個！';
    banner.hidden = false;
    restUntil = now + (cfg.rest || 1400);
  }

  bodyGame(host, {
    title: cfg.title, tip: cfg.tip,
    start(stage, now) { stage.overlay.append(card, hud, banner); next(now); },
    frame({ now, dt, m, people, view, stage }) {
      stage.people(people, view);
      if (ended) return;
      if (restUntil) {
        if (now < restUntil) return;
        restUntil = 0;
        banner.hidden = true;
        next(now);
        return;
      }
      let ratio = 0;
      let ok = false;
      if (step.reps) {
        if (m) {
          if (phase === 'a' && mv.a(m)) { phase = 'b'; count += 1; Kid.sound.play('pick'); }
          else if (phase === 'b' && mv.b(m)) { phase = 'a'; if (mv.each) { count += 1; Kid.sound.play('pick'); } }
        }
        ratio = count / step.reps;
        big.textContent = `${Math.min(count, step.reps)} / ${step.reps}`;
      } else {
        ok = !!(m && mv.test(m));
        prog = Math.max(0, prog + (ok ? dt : -dt * 0.5));         // 姿勢跑掉會慢慢退回去，不會一下歸零
        ratio = prog / (step.hold * 1000);
        big.textContent = step.hold >= 2 ? `${Math.max(0, Math.ceil(step.hold - prog / 1000))} 秒` : '';
      }
      bar.style.width = `${Math.min(1, ratio) * 100}%`;
      hud.classList.toggle('ok', ok);
      tipEl.textContent = !m ? '看不到你，站到鏡頭前面'
        : mv.legs && (!m.j.la || !m.j.ra) ? '退後一點，讓腳也入鏡'
        : ok ? '很好，維持住！' : mv.tip;
      if (ratio >= 1) complete(1, now);
      else if (now - t0 > (step.timeout || cfg.timeout || 25) * 1000) complete(Math.min(1, ratio), now);
    },
  });
};

// ================================================================ 玩法：Simon Says（聽英文指令做動作）
// cfg：{ title, tip, timeout: 每個指令最多幾秒, hintAfter: 幾秒後才給示範小人（0 是一開始就給）,
//        steps: [{ say: 'Touch your head', zh: '摸頭', move: 動作（MOVES 的名字）, simon: false 表示這一句「沒有說 Simon says」不能做 }] }
// simon 是 true／false 的時候會照「Simon says」的規則玩；沒寫就是單純聽指令做動作。
const SIMON_HOLD = 500;      // 動作要維持多久才算
const SIMON_TRAP = 4500;     // 沒有說 Simon says 的指令：撐這麼久不動就過關
Kid.engines.simon = (host, cfg, api) => {
  const steps = cfg.steps;
  const log = [];
  let i = -1, step = null, mv = null, trap = false, line = '';
  let prog = 0, phase = 'a', count = 0, t0 = 0, saidAt = 0, score = 0, restUntil = 0, ended = false, hinted = false;

  const label = el('div', { class: 'arc-label' });
  const prompt = el('div', { class: 'arc-prompt' });
  const top = el('div', { class: 'arc-top simon' }, label, prompt);
  Kid.oneLine(prompt, 0.7);                                // 題目一排顯示（右邊留給示範小人）
  const figBox = el('div', { class: 'move-fig' });
  const nameEl = el('div', { class: 'move-name' });
  const card = el('div', { class: 'move-card', hidden: true }, figBox, nameEl);
  const bar = el('i');
  const tipEl = el('div', { class: 'move-tip' });
  const hud = el('div', { class: 'move-hud' }, el('div', { class: 'bar' }, bar), tipEl);
  const banner = el('div', { class: 'stage-banner', hidden: true });
  api.progress(0, steps.length, 'Ready?');

  const speak = () => { saidAt = performance.now(); Kid.speak(line, 'en-US', 0.8, true); };
  /** 示範圖：有熊熊的圖（step.img）就放圖，圖還沒做或載不到就畫示範小人 */
  function demo() {
    if (!step.img) return figure(mv.fig);
    const fig = mv.fig;
    const pic = el('img', { class: `move-pic${step.flip ? ' flip' : ''}`, src: step.img, alt: step.zh });
    pic.onerror = () => pic.replaceWith(figure(fig));
    return pic;
  }
  function hint() {
    hinted = true;
    figBox.replaceChildren(demo());
    setName(nameEl, step.zh);
    card.hidden = false;
  }

  function next(now) {
    i += 1;
    if (i >= steps.length) {
      ended = true;
      const good = log.filter((t) => t.startsWith('✅')).length;
      const ratio = score / steps.length;
      api.finish({ correct: good, total: steps.length, mistakes: [],
        stars: ratio >= 0.85 ? 3 : ratio >= 0.5 ? 2 : 1,
        summary: `做對 ${good} / ${steps.length} 個指令，Good job！`,
        learned: log, learnedTitle: '🗣️ 今天聽到的英文指令' });
      return;
    }
    step = steps[i];
    mv = MOVES[step.move];
    trap = step.simon === false;
    line = step.simon === true ? `Simon says, ${step.say.charAt(0).toLowerCase()}${step.say.slice(1)}` : step.say;
    prog = 0; phase = 'a'; count = 0; t0 = now; hinted = false;
    card.hidden = true;
    label.textContent = step.simon === undefined ? '聽指令，做動作！' : '有說「Simon says」才可以做喔！';
    prompt.textContent = step.simon === true ? `Simon says: ${step.say}` : step.say;
    api.progress(i, steps.length, `${i + 1} / ${steps.length}`);
    if (!cfg.hintAfter && !trap) hint();
    speak();
  }

  function complete(kind, now) {      // kind：'done' 做對、'safe' 沒被騙、'fooled' 被騙了、'late' 時間到
    const good = kind === 'done' || kind === 'safe';
    score += good ? 1 : 0;
    const text = `${step.say}（${step.zh}）`;
    log.push(kind === 'done' ? `✅ ${text}` : kind === 'safe' ? `✅ ${text}　沒有說 Simon says，沒被騙！`
      : kind === 'fooled' ? `❌ ${text}　沒有說 Simon says，不能做` : `⏭️ ${text}`);
    Kid.sound.play(good ? 'right' : kind === 'fooled' ? 'wrong' : 'pick');
    banner.textContent = kind === 'done' ? Kid.pick(['Good job! 👍', 'Great! 🎉', 'Well done! ⭐', 'Yes! 😀'])
      : kind === 'safe' ? 'Nice! 沒被騙 😎' : kind === 'fooled' ? "Simon didn't say! 😜" : `${step.say} = ${step.zh}`;
    banner.classList.toggle('bad', !good);
    banner.hidden = false;
    if (!hinted && !trap) hint();                 // 做完（或沒做出來）都給看一次示範和中文
    else if (trap) { setName(nameEl, step.zh); figBox.replaceChildren(demo()); card.hidden = false; }
    restUntil = now + (good ? 1600 : 3200);
  }

  bodyGame(host, {
    title: cfg.title, tip: cfg.tip,
    start(stage, now) { stage.overlay.append(top, card, hud, banner); next(now); },
    frame({ now, dt, m, people, view, stage }) {
      stage.people(people, view);
      if (ended) return;
      if (restUntil) {
        if (now < restUntil) return;
        restUntil = 0;
        banner.hidden = true;
        next(now);
        return;
      }
      // 做到了沒有：維持的動作要撐 0.5 秒；「跳」這種要跳起來再落地一次
      let did = false;
      if (mv.test) {
        const ok = !!(m && mv.test(m));
        prog = Math.max(0, prog + (ok ? dt : -dt));
        did = prog >= SIMON_HOLD;
        if (!trap) bar.style.width = `${Math.min(1, prog / SIMON_HOLD) * 100}%`;
      } else if (m) {
        if (phase === 'a' && mv.a(m)) { phase = 'b'; count += 1; }
        else if (phase === 'b' && mv.b(m)) phase = 'a';
        did = count >= 1;
      }
      const waited = now - t0;
      if (trap) {
        bar.style.width = `${Math.min(1, waited / SIMON_TRAP) * 100}%`;
        tipEl.textContent = '🤫 …';
        if (did) complete('fooled', now);
        else if (waited > SIMON_TRAP) complete('safe', now);
        return;
      }
      if (!hinted && cfg.hintAfter && waited > cfg.hintAfter * 1000) hint();
      tipEl.textContent = !m ? '看不到你，站到鏡頭前面'
        : mv.legs && (!m.j.la || !m.j.ra) ? '退後一點，讓腳也入鏡'
        : hinted ? mv.tip : '👂 Listen!';
      if (did) complete('done', now);
      else if (waited > (cfg.timeout || 14) * 1000) complete('late', now);
      else if (now - saidAt > 6000) speak();        // 每 6 秒再說一次
    },
  });
};

// ================================================================ 選擇題的體感版：手伸過去碰答案
const SPOTS = { 3: ['p-l', 'p-t', 'p-r'], 4: ['p-tl', 'p-tr', 'p-bl', 'p-br'] };
const TOUCH_MS = 700;      // 手要停在答案上多久

Kid.body = {
  figure, measure, tests: T, moves: MOVES,
  /** 給別的玩法用（arcade.js）：肢體遊戲的外殼、一個人的關節座標 */
  game: bodyGame, joints,
  /** 攝影機畫面的座標 → 舞台座標（舞台被裁切填滿的時候要換算） */
  toStage,
  /** 現在可不可以用身體作答（體感開著、而且連上了） */
  active: () => Kid.pose.connected,
  /**
   * 做一個舞台，把選項變成上面的大按鈕。手（手腕或食指尖）停在按鈕上 0.7 秒就等於按下去。
   * 回傳 { node, buttons, overlay }；按鈕就是一般的 <button>，用滑鼠點也可以。
   */
  choices(choices, onPick) {
    const stage = createStage('answers');
    const size = (t) => (t.length <= 2 ? ' s1' : t.length <= 5 ? ' s2' : t.length <= 9 ? ' s3' : ' s4');
    const spots = SPOTS[choices.length] || SPOTS[4];
    const buttons = choices.map((c, k) => el('button', { class: `choice bubble ${spots[k]}${size(c)}`, text: c, onclick: () => onPick(c) }));
    stage.overlay.append(...buttons);
    let target = null;
    let since = 0;
    function loop(now) {
      if (!stage.node.isConnected) { stage.destroy(); return; }
      const view = stage.sync();
      const msg = Kid.pose.frame();
      const fresh = msg && now - msg.at < 800;
      const people = fresh ? msg.people || [] : [];
      stage.people(people, view);
      const box = stage.node.getBoundingClientRect();
      const pts = touchPoints(people, fresh ? msg.hands || [] : []).map((p) => [box.left + p.x * box.width, box.top + p.y * box.height]);
      const hit = buttons.find((b) => {
        if (b.disabled) return false;
        const r = b.getBoundingClientRect();
        return pts.some(([x, y]) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
      }) || null;
      if (hit !== target) {
        target?.style.removeProperty('--p');
        target = hit;
        since = now;
      }
      if (target) {
        const p = Math.min(1, (now - since) / TOUCH_MS);
        target.style.setProperty('--p', p);
        if (p >= 1) { const b = target; target = null; b.style.removeProperty('--p'); b.click(); }
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    return { node: stage.node, buttons, overlay: stage.overlay };
  },
};
})();
