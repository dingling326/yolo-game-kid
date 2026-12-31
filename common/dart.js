// dart.js：氣球射飛鏢（數學）。答案寫在 3D 場景的氣球上，把手舉起來，🖐️ 就變成飛鏢；瞄準氣球，手往下一揮就射出去。
//
//   · 瞄準：食指尖指到的氣球會被「鎖定」（黃色圈圈）。揮手的時候手會離開氣球，所以飛鏢是射向鎖定的那一顆
//   · 射出：對準氣球停一下之後，手（或只有手腕、手指）往下輕輕一揮就射出去。慢慢移動是在瞄準，不會射
//   · 沒對準氣球就揮：飛鏢留在手上，不會浪費（滑鼠點空的地方是射空，不算答錯）
//   · 手部辨識沒開：退回用舉起來的手腕。沒有攝影機：滑鼠移動瞄準、點一下射出
//
// 3D 是自己用透視公式算的（不用外掛程式庫，點兩下 index.html 也能玩）：
// 眼睛在原點往 +z 看，x 往右、y 往下；畫面高度＝1，所以 螢幕位置 = 中心 + (x, y) / z × 畫面高度。
(() => {
'use strict';
const Kid = window.Kid;
const { el } = Kid;
const { hud, handMode, drawHands, drawMarks } = Kid.arcade;

// ---------------------------------------------------------------- 手感（想調就改這裡）
const FLICK_MS = 420;         // 揮手：在這麼短的時間裡…
const FLICK_PALM = 0.32;      // …往下移動超過手掌長度的幾倍，就算揮（改小＝更輕就射，改大＝比較不會誤射）
const FLICK_MIN = 0.03, FLICK_MAX = 0.075;     // 上面那個距離的下限、上限（攝影機畫面高度的幾倍）
const RUSH = 2;               // 還沒停穩就揮：要揮幾倍大才算（手剛移到氣球上，不會馬上誤射）
const STEADY = 0.18;          // 手的速度小於這個就是「停穩了」（每秒幾個畫面高）
const SLANT = 1.3;            // 往旁邊移動超過往下的幾倍，是在換氣球，不是揮
const RAISE_MS = 80;          // 手舉起來多久才拿到飛鏢
const RELOAD_MS = 450;        // 射完至少隔多久才有下一支
const LOCK_KEEP_MS = 900;     // 手離開氣球之後，鎖定還保留多久（揮手前常會先往上抬一下）
const AIM_REACH = 1.6;        // 瞄準的範圍是氣球的幾倍大
const FLY_MS = 430;           // 飛鏢飛多久
// 跟手的順暢度（One Euro 濾波：手不動時壓住抖動，手動得快就緊跟著）
const SMOOTH = 1.8;           // 手不動時的平滑：改小＝更穩，改大＝更跟手
const FOLLOW = 16;            // 手動的時候跟多快：改大＝更跟手
const LEAD_MS = 60;           // 兩張辨識結果中間，照手的速度往前推算，最多推這麼久
const DRAW_MS = 25;           // 畫面補間的時間
const SPEED_MS = 90;          // 手的速度用這麼久以前的位置來算（只比前一張的話，小小的抖動會變成很快）
const MAX_PIXELS = 1600;      // 畫布最寬幾個像素（高解析度螢幕不用畫到那麼細，省時間）

const HELD_Z = 1.5;           // 拿在手上的飛鏢離眼睛多遠
const HELD_DOWN = 0.27;       // 飛鏢拿在瞄準點下面多遠（才不會蓋住氣球上的數字）
const DART_SIZE = 0.3;
const INK = '#4b3427';        // 卡通粗框的顏色（跟網頁的框一樣）
const GROUND = 1.6;           // 地面的高度
// 氣球停的位置：[畫面 x, 畫面 y, 離眼睛多遠]
const SPOTS = [[0.15, 0.39, 5.2], [0.37, 0.57, 5.0], [0.62, 0.56, 5.1], [0.86, 0.38, 5.0]];
const COLORS = [[40, 155, 68], [229, 62, 58], [42, 130, 222], [138, 62, 194]];
const TIP = '坐或站在鏡頭前面，把手舉高就會拿到飛鏢。對準氣球，手腕往下輕輕一揮就射出去！（滑鼠：點氣球）';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((c) => c / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rgb = (c, k = 1, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v * k, 0, 255))).join(',')},${a})`;

// ---------------------------------------------------------------- 飛鏢的 3D 模型：尖端朝 +z，全長 2
const DART = (() => {
  const SIDES = 8;
  const rings = [[1, 0.004], [0.55, 0.04], [0.52, 0.09], [-0.12, 0.13], [-0.18, 0.065], [-0.9, 0.05]];      // [z, 半徑]
  const colors = [[214, 220, 228], [240, 180, 40], [240, 180, 40], [150, 72, 40], [150, 72, 40]];
  const faces = [];
  const at = ([z, r], k) => { const a = (k / SIDES) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z]; };
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let k = 0; k < SIDES; k++) {
      faces.push({ color: colors[i], pts: [at(rings[i], k), at(rings[i], k + 1), at(rings[i + 1], k + 1), at(rings[i + 1], k)] });
    }
  }
  for (let k = 0; k < 4; k++) {                 // 四片尾翼
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
    faces.push({ fin: true, color: k % 2 ? [255, 194, 48] : [232, 67, 62],
      pts: [[0.05, -0.45], [0.4, -0.6], [0.46, -1.0], [0.05, -0.88]].map(([r, z]) => [c * r, s * r, z]) });
  }
  return faces;
})();

// ---------------------------------------------------------------- 手：認出「舉起來」和「往下揮」
/** 這一張辨識結果裡的手。x、y：瞄準的位置（舞台座標）；mx、my：算揮手用的位置（攝影機座標，畫面高度＝1） */
function readHands(people, hands) {
  const spot = (p) => Kid.body.toStage(1 - p[0], p[1]);
  if (handMode()) {
    const aspect = Kid.pose.aspect || 4 / 3;
    return hands.filter((h) => h.kp?.length >= 21).map((h) => {
      const [wrist, knuckle, tip] = [h.kp[0], h.kp[9], h.kp[8]];
      return { ...spot(tip), side: h.side,
        mx: ((tip[0] + knuckle[0]) / 2) * aspect,
        my: tip[1] * 0.7 + knuckle[1] * 0.3,     // 指尖為主：整隻手、只有手腕、只有手指往下都算
        palm: Math.hypot((knuckle[0] - wrist[0]) * aspect, knuckle[1] - wrist[1]),
        raised: Math.min(tip[1], knuckle[1]) < wrist[1] + 0.03 && tip[1] < 0.9 };
    });
  }
  const out = [];
  for (const { kp } of people) {
    const hips = [kp[11], kp[12]].filter((k) => k && k[2] >= 0.3).map((k) => k[1]);
    const hipY = hips.length ? Math.min(...hips) : 1;
    for (const i of [9, 10]) {
      const p = kp[i];
      if (p && p[2] >= 0.3) out.push({ ...spot(p), side: i === 9 ? 'left' : 'right', mx: p[0] * (Kid.pose.aspect || 4 / 3), my: p[1], palm: 0.15, raised: p[1] < hipY - 0.05 });
    }
  }
  return out;
}

/** 平滑一隻手的位置，順便算出速度（每秒移動幾個畫面） */
function smooth(t, f, sec) {
  const mix = (hz) => 1 - Math.exp(-2 * Math.PI * hz * sec);
  const k = mix(4);
  t.vx += ((f.x - t.rawX) / sec - t.vx) * k;
  t.vy += ((f.y - t.rawY) / sec - t.vy) * k;
  const a = mix(SMOOTH + FOLLOW * Math.hypot(t.vx, t.vy));
  t.x += (f.x - t.x) * a;
  t.y += (f.y - t.y) * a;
}

/** 記住每一隻手。update() 每收到一張新的辨識結果叫一次。
 *  aimAt(x, y)：這個位置瞄準哪一顆氣球（沒有是 null）；onFlick(手)：這隻手揮下去了 */
function handTracker(aimAt, onFlick) {
  let tracks = [];
  /** 最近 FLICK_MS 裡往下移動了多少（停穩之後才開始算）。往旁邊移動比較多的是在換氣球，不算 */
  const drop = (t, now) => {
    const recent = t.log.filter((s) => now - s.at <= FLICK_MS && s.at >= t.steadyAt);
    if (!recent.length) return 0;
    const top = recent.reduce((a, b) => (b.my < a.my ? b : a));
    const down = t.my - top.my;
    return Math.abs(t.mx - top.mx) > down * SLANT ? 0 : down;
  };
  const need = (t) => clamp(t.palm * FLICK_PALM, FLICK_MIN, FLICK_MAX) * (t.steadyAt ? 1 : RUSH);
  const setLock = (t, b) => { if (t.lock !== b) t.steadyAt = 0; t.lock = b; };
  const fire = (t, now) => { t.armed = false; t.firedAt = now; t.raisedAt = 0; t.log = []; onFlick(t); setLock(t, null); };

  return {
    get list() { return tracks; },
    clearLocks() { for (const t of tracks) setLock(t, null); },
    update(found, now) {
      // 跟上一張的手配對：近的先配，左右手不一樣的扣分
      const pairs = found.flatMap((f) => tracks.map((t) => ({ f, t,
        d: Math.hypot(f.x - t.rawX, f.y - t.rawY) + (f.side !== t.side ? 0.15 : 0) }))).filter((p) => p.d < 0.55).sort((a, b) => a.d - b.d);
      const mine = new Map(), used = new Set();
      for (const { f, t } of pairs) if (!mine.has(f) && !used.has(t)) { mine.set(f, t); used.add(t); }

      for (const f of found) {
        let t = mine.get(f);
        if (!t) {
          t = { x: f.x, y: f.y, rawX: f.x, rawY: f.y, vx: 0, vy: 0, past: [], drawX: f.x, drawY: f.y, mx: f.mx, my: f.my, at: now, palm: f.palm, log: [], armed: false, raisedAt: 0, firedAt: -1e9, lock: null, lockAt: 0, steadyAt: 0 };
          tracks.push(t);
          used.add(t);
        }
        const sec = (now - t.at) / 1000;
        if (sec > 0) smooth(t, f, sec);
        // 每秒移動幾個畫面高，往下是正的
        while (t.past.length > 1 && now - t.past[1].at >= SPEED_MS) t.past.shift();
        const speed = t.past.length ? (f.my - t.past[0].my) / Math.max(SPEED_MS / 1000, (now - t.past[0].at) / 1000) : 0;
        t.past.push({ my: f.my, at: now });
        t.side = f.side; t.rawX = f.x; t.rawY = f.y; t.mx = f.mx; t.my = f.my; t.at = now;
        t.palm += (f.palm - t.palm) * 0.3;

        if (t.armed) {
          if (t.lock && drop(t, now) >= need(t)) { fire(t, now); continue; }
          if (Math.abs(speed) < 0.35) {          // 手很快的時候不換目標（那是在揮手，不是在瞄準）
            const hit = aimAt(t.x, t.y);
            if (hit) { setLock(t, hit); t.lockAt = now; }
            if (hit && !t.steadyAt && Math.abs(speed) < STEADY) t.steadyAt = now;      // 對準、停穩了：輕輕一揮就射
          }
          if (t.lock && now - t.lockAt > LOCK_KEEP_MS) setLock(t, null);
          if (!f.raised && Math.abs(speed) < 0.2) { t.armed = false; t.raisedAt = 0; setLock(t, null); }      // 慢慢把手放下：收起飛鏢
        } else if (f.raised && speed < 0.35 && now - t.firedAt > RELOAD_MS) {
          t.raisedAt ||= now;
          if (now - t.raisedAt >= RAISE_MS) { t.armed = true; t.log = []; }
        } else t.raisedAt = 0;
        t.log.push({ mx: f.mx, my: f.my, at: now });
        if (t.log.length > 40) t.log.shift();
      }
      // 揮得太快，畫面糊掉或手跑出鏡頭：不見之前已經往下揮了一半，也算（只漏掉一張不算不見）
      for (const t of tracks) if (!used.has(t) && t.armed && t.lock && now - t.at >= 80 && now - t.at < 500 && drop(t, t.at) >= need(t) * 0.5) fire(t, now);
      tracks = tracks.filter((t) => used.has(t) || now - t.at < 500);
    },
  };
}

// ================================================================ 氣球射飛鏢
// cfg：{ title, tip, time: 一題最多幾秒, questions: [{ label, prompt, answer, choices: 最多四個, explain, review }] }
Kid.engines.dart = (host, cfg, api) => {
  const qs = cfg.questions;
  const limit = (cfg.time || 25) * 1000;
  const mistakes = [];
  const ui = hud(qs, '把手舉高拿飛鏢，對準正確的氣球，手往下輕輕一揮！');
  ui.label.hidden = false;
  const hint = el('div', { class: 'dart-hint' });
  const setHint = (text) => { if (hint.dataset.t !== text) { hint.dataset.t = text; hint.textContent = text; } };
  const timeBar = el('i');
  ui.top.append(el('div', { class: 'bar dart-time' }, timeBar));
  const canvas = el('canvas', { class: 'dart-field' });
  const g = canvas.getContext('2d');
  let W = 1, H = 1, u = 1;       // 畫布的寬高（像素）、線條粗細的單位
  let i = -1, q = null, balloons = [], bits = [], flight = null, state = 'idle';
  let font = 'sans-serif';
  let correct = 0, t0 = 0, pauseUntil = 0, ended = false, seenAt = 0, clock = 0;
  const mouse = { x: 0.5, y: 0.5, drawX: 0.5, drawY: 0.5, at: -1e9, lock: null };

  // ---- 透視
  const project = (p) => ({ x: W / 2 + (p[0] / p[2]) * H, y: H / 2 + (p[1] / p[2]) * H, k: H / p[2] });
  const world = (sx, sy, z) => [((sx - 0.5) * W / H) * z, (sy - 0.5) * z, z];
  const lookAt = (b) => project(b.pos);

  /** 畫面上這個位置瞄準哪一顆氣球 */
  function aimAt(x, y) {
    if (state !== 'play') return null;
    let best = null, bestD = AIM_REACH;
    for (const b of balloons) {
      const p = lookAt(b), d = Math.hypot(x * W - p.x, y * H - p.y) / (b.r * p.k);
      if (d < bestD) { best = b; bestD = d; }
    }
    return best;
  }
  const tracker = handTracker(aimAt, (t) => shoot(t));

  // ---- 出題、射出、對答案
  function next(now) {
    i += 1;
    if (i >= qs.length) { ended = true; api.finish({ correct, total: qs.length, mistakes }); return; }
    q = qs[i];
    api.progress(i, qs.length);
    ui.label.textContent = q.label || '射破正確答案的氣球！';
    ui.prompt.textContent = q.prompt;
    ui.msg.hidden = true;
    const spots = Kid.shuffle(SPOTS), colors = Kid.shuffle(COLORS);
    balloons = q.choices.map((text, k) => ({ text: String(text), spot: spots[k], color: colors[k], born: now + k * 130,
      phase: Math.random() * 6, pos: [0, 9, 5], r: 0.6, mark: '' }));
    tracker.clearLocks();
    mouse.lock = null;
    font = getComputedStyle(canvas).fontFamily;
    t0 = now;
    state = 'play';
  }

  function shoot(from) {
    if (state !== 'play' || flight) return;
    const target = from.lock && balloons.includes(from.lock) ? from.lock : null;
    flight = { target, t: 0, from: world(from.drawX, from.drawY + HELD_DOWN, HELD_Z), to: target ? null : world(from.x, clamp(from.y, 0.1, 0.6), 9) };
    Kid.sound.play('throw');
  }

  function land() {
    const b = flight.target;
    flight = null;
    if (state !== 'play') return;
    if (!b) { ui.say('arc-hint', '射空了！', '先對準氣球，看到黃色圈圈再點'); api.later(() => { if (state === 'play') ui.msg.hidden = true; }, 1500); return; }
    pop(b);
    settle(b.text === String(q.answer), b);
  }

  function pop(b) {
    Kid.sound.play('pop');
    balloons = balloons.filter((o) => o !== b);
    for (let k = 0; k < 26; k++) {                // 破掉的碎片往四面八方飛
      const a = Math.random() * Math.PI * 2, up = Math.random() * 2 - 1, s = Math.sqrt(1 - up * up), v = 1.5 + Math.random() * 2.5;
      const d = [Math.cos(a) * s, up, Math.sin(a) * s];
      bits.push({ p: b.pos.map((c, n) => c + d[n] * b.r * 0.7), v: d.map((c) => c * v), color: b.color, size: 0.05 + Math.random() * 0.09, spin: Math.random() * 6, life: 1 });
    }
  }

  function settle(ok, picked) {
    state = 'pause';
    for (const b of balloons) b.mark = b.text === String(q.answer) ? 'right' : 'fade';
    if (ok) {
      correct += 1;
      api.later(() => Kid.sound.play('right'), 120);
      ui.say('good', '射中了！答對了 🎉', q.explain);
    } else {
      api.later(() => Kid.sound.play('wrong'), 120);
      mistakes.push({ q: q.review || q.prompt, a: q.answer, explain: q.explain });
      ui.say('bad', `${picked ? `不是「${picked.text}」` : '時間到'}！正確答案是「${q.answer}」`, q.explain);
    }
    pauseUntil = performance.now() + (ok ? (q.explain ? 2400 : 1500) : 3500);
  }

  // ---- 畫圖
  function drawScene() {
    g.clearRect(0, 0, W, H);                      // 攝影機畫面直接看得到，只鋪一層半透明的木地板
    const far = H / 2 + (GROUND / 12) * H;
    if (!Kid.pose.connected || Kid.pose.info?.show_video === false) {      // 沒有攝影機畫面：畫一面牆
      const wall = g.createLinearGradient(0, 0, 0, far);
      wall.addColorStop(0, '#bfe6ff');
      wall.addColorStop(1, '#fff3d6');
      g.fillStyle = wall;
      g.fillRect(0, 0, W, H);
    }
    g.fillStyle = 'rgba(122, 82, 44, .5)';
    g.fillRect(0, far, W, H - far);
    for (let k = -8; k < 8; k++) {                // 一條一條的木板，往遠處集中
      if (k % 2) continue;
      const pts = [[k, 12], [k + 1, 12], [k + 1, 2.4], [k, 2.4]].map(([x, z]) => project([x * 1.5, GROUND, z]));
      g.fillStyle = 'rgba(214, 160, 96, .22)';
      g.beginPath();
      for (const p of pts) g.lineTo(p.x, p.y);
      g.fill();
    }
    g.fillStyle = 'rgba(75, 52, 39, .55)';
    g.fillRect(0, far - 1.5 * u, W, 3 * u);
  }

  function moveBalloon(b, now) {
    const age = (now - b.born) / 1000, rise = 1 - Math.pow(1 - clamp(age / 1.1, 0, 1), 3);      // 從地面升上來
    const [sx, sy, sz] = b.spot, w = clock / 1000 + b.phase;
    const z = sz + Math.sin(w * 0.7) * 0.35;      // 前後飄：會變大變小
    b.r = 0.54 * Math.min(1, W / H / 1.3);
    b.pos = world(sx + Math.sin(w * 0.9) * 0.012, sy + (1 - rise) * 0.9 + Math.sin(w * 1.3) * 0.012, z);
  }

  function drawShadow(b) {
    const p = project([b.pos[0], GROUND, b.pos[2]]);
    g.fillStyle = 'rgba(45, 30, 20, .4)';
    g.beginPath();
    g.ellipse(p.x, p.y, b.r * p.k * 0.8, b.r * p.k * 0.2, 0, 0, Math.PI * 2);
    g.fill();
  }

  /** 水滴形的氣球（半徑 r，中心在原點，最下面在 1.3r） */
  function balloonPath(r) {
    g.beginPath();
    g.moveTo(0, 1.3 * r);
    g.bezierCurveTo(-0.38 * r, 1.12 * r, -r, 0.5 * r, -r, -0.08 * r);
    g.bezierCurveTo(-r, -0.68 * r, -0.58 * r, -r, 0, -r);
    g.bezierCurveTo(0.58 * r, -r, r, -0.68 * r, r, -0.08 * r);
    g.bezierCurveTo(r, 0.5 * r, 0.38 * r, 1.12 * r, 0, 1.3 * r);
    g.closePath();
  }
  function drawBalloon(b, locked) {
    const p = lookAt(b), r = b.r * p.k, line = r * 0.065;
    g.save();
    g.translate(p.x, p.y);
    g.lineJoin = g.lineCap = 'round';
    if (b.mark === 'fade') g.globalAlpha = 0.35;
    const sway = Math.sin(clock / 500 + b.phase) * r * 0.2;      // 線
    g.strokeStyle = '#fff';
    g.lineWidth = r * 0.035;
    g.beginPath();
    g.moveTo(0, r * 1.45);
    g.bezierCurveTo(r * 0.12 + sway, r * 1.8, r * 0.1 - sway, r * 2.05, -r * 0.15 + sway, r * 2.35);
    g.stroke();
    g.strokeStyle = INK;
    g.lineWidth = line;
    g.fillStyle = rgb(b.color, 0.7);                             // 打結的地方
    g.beginPath();
    g.moveTo(0, r * 1.26); g.lineTo(-r * 0.16, r * 1.48); g.lineTo(r * 0.16, r * 1.48);
    g.closePath();
    g.fill();
    g.stroke();
    const shade = g.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.05, 0, 0, r * 1.35);
    shade.addColorStop(0, rgb(b.color.map((c) => c + (255 - c) * 0.6)));
    shade.addColorStop(0.45, rgb(b.color));
    shade.addColorStop(1, rgb(b.color, 0.68));
    g.fillStyle = shade;
    balloonPath(r);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255, 255, 255, .8)';                     // 反光
    g.beginPath();
    g.ellipse(-r * 0.47, -r * 0.42, r * 0.25, r * 0.14, -0.6, 0, Math.PI * 2);
    g.fill();
    g.font = `900 100px ${font}`;
    const size = Math.min(r * 1.2, (r * 1.45 * 100) / g.measureText(b.text).width);
    g.font = `900 ${size}px ${font}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = size * 0.2;
    g.strokeText(b.text, 0, size * 0.1);
    g.fillStyle = '#fff';
    g.fillText(b.text, 0, size * 0.1);
    if (locked || b.mark === 'right') {                          // 鎖定：四段弧線慢慢轉；正確答案：綠色一圈
      const right = b.mark === 'right', turn = clock / 1400;
      for (const [color, width] of [[INK, 0.105], [right ? '#2fd07f' : '#ffd23f', 0.06]]) {
        g.strokeStyle = color;
        g.lineWidth = r * width;
        for (let k = 0; k < 4; k++) {
          const a = turn + (k * Math.PI) / 2;
          g.beginPath();
          g.arc(0, r * 0.12, r * 1.42, a, a + (right ? Math.PI / 2 : 1.05));
          g.stroke();
        }
      }
    }
    g.restore();
  }

  /** 畫飛鏢：中心在 pos、尖端朝 dir、繞自己轉 roll */
  function drawDart(pos, dir, roll, scale) {
    const f = unit(dir), side = unit(cross([0, 1, 0], f)), up = cross(f, side);
    const c = Math.cos(roll), s = Math.sin(roll);
    const turn = ([x, y, z]) => {
      const a = (x * c - y * s) * scale, b = (x * s + y * c) * scale, d = z * scale;
      return [0, 1, 2].map((n) => pos[n] + side[n] * a + up[n] * b + f[n] * d);
    };
    const light = unit([-0.4, -0.8, -0.5]);
    const trace = (pts) => {
      g.beginPath();
      for (const p of pts) { const o = project(p); g.lineTo(o.x, o.y); }
      g.closePath();
    };
    const line = (scale / pos[2]) * H * 0.03;
    const faces = DART.map((face) => {
      const pts = face.pts.map(turn);
      const n = unit(cross(pts[2].map((v, k) => v - pts[0][k]), pts[3].map((v, k) => v - pts[1][k])));
      const lit = Math.abs(n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
      return { pts, fin: face.fin, z: pts.reduce((sum, p) => sum + p[2], 0) / pts.length, tint: rgb(face.color, face.fin ? 1 : 0.68 + 0.45 * lit) };
    }).sort((a, b) => b.z - a.z);                                // 遠的先畫
    g.save();
    g.lineJoin = 'round';
    g.strokeStyle = INK;                                         // 先描一圈粗框，再把每一面塗上去
    g.lineWidth = line * 2;
    for (const face of faces) { trace(face.pts); g.stroke(); }
    for (const face of faces) {
      trace(face.pts);
      g.fillStyle = face.tint;
      g.strokeStyle = face.fin ? INK : face.tint;
      g.lineWidth = face.fin ? line * 1.3 : u;
      g.fill();
      g.stroke();
    }
    g.restore();
  }

  /** 拿在手上的飛鏢＋準心 */
  function drawHeld(h) {
    const pos = world(h.drawX, h.drawY + HELD_DOWN, HELD_Z);
    const goal = h.lock ? h.lock.pos : world(h.drawX, h.drawY, 5);
    const d = unit(goal.map((v, k) => v - pos[k]));
    drawDart(pos, [d[0], d[1] - 1.1, d[2]], 0.2, DART_SIZE);      // 尖端往上翹一點，才看得出是飛鏢
    if (h.lock) return;
    const x = h.drawX * W, y = h.drawY * H, r = 16 * u;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + dx * r * 0.6, y + dy * r * 0.6); g.lineTo(x + dx * r * 1.6, y + dy * r * 1.6); }
    for (const [color, width] of [[INK, 8], ['#ffd23f', 4]]) { g.strokeStyle = color; g.lineWidth = width * u; g.stroke(); }
  }

  const pathAt = (fl, s) => {
    const to = fl.target ? fl.target.pos : fl.to;
    return fl.from.map((v, k) => v + (to[k] - v) * s - (k === 1 ? Math.sin(Math.PI * s) * 0.45 : 0));      // 往前飛，中間高一點
  };
  function drawFlight(dt) {
    flight.t = Math.min(1, flight.t + dt / FLY_MS);
    const s = flight.t, pos = pathAt(flight, s), ahead = pathAt(flight, s + 0.02);
    drawDart(pos, ahead.map((v, k) => v - pos[k]), s * 14, DART_SIZE * (1 + s * 0.6));
    if (s >= 1) land();
  }

  function drawBits(dt) {
    const sec = dt / 1000;
    bits = bits.filter((b) => (b.life -= sec * 1.1) > 0);
    for (const b of bits) {
      b.v[1] += 6 * sec;
      b.p = b.p.map((c, k) => c + b.v[k] * sec);
      if (b.p[2] < 1) continue;
      const o = project(b.p), s = b.size * o.k;
      g.save();
      g.translate(o.x, o.y);
      g.rotate(b.spin + b.life * 9);
      g.fillStyle = rgb(b.color, 1, Math.min(1, b.life * 2));
      g.beginPath();
      g.moveTo(-s, -s * 0.5); g.lineTo(s, -s * 0.2); g.lineTo(-s * 0.2, s);
      g.fill();
      g.restore();
    }
  }

  // ---- 滑鼠、手指：移動瞄準，點一下射出
  function point(e) {
    const box = canvas.getBoundingClientRect();
    mouse.x = mouse.drawX = (e.clientX - box.left) / box.width;
    mouse.y = mouse.drawY = (e.clientY - box.top) / box.height;
    mouse.at = performance.now();
  }
  canvas.addEventListener('pointermove', point);
  canvas.addEventListener('pointerdown', (e) => { point(e); mouse.lock = aimAt(mouse.x, mouse.y); shoot(mouse); });

  Kid.body.game(host, {
    title: cfg.title, tip: cfg.tip || TIP, optional: true, extra: 'arcade', intro: ui.intro, idle: drawHands, handsOnly: true,
    start(stage, now) { stage.overlay.append(canvas, ui.top, hint, ui.msg); next(now); },
    frame({ now, dt, people, hands, view, stage }) {
      if (ended) { drawMarks(stage, []); return; }
      const fit = Math.min(1, MAX_PIXELS / (view.w || 1));
      W = Math.round(view.w * fit) || 1; H = Math.round(view.h * fit) || 1; u = devicePixelRatio * fit;
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
      clock += dt;
      if (state === 'pause' && now >= pauseUntil && !flight) { next(now); if (ended) return; }
      for (const b of balloons) moveBalloon(b, now);

      const msg = Kid.pose.frame();
      if (msg && msg.at !== seenAt) { seenAt = msg.at; tracker.update(readHands(people, hands), msg.at); }
      else if (!msg || now - msg.at > 800) tracker.update([], now);
      const ease = 1 - Math.exp(-dt / DRAW_MS);                  // 螢幕每秒 60 格，比辨識快：中間照手的速度推算、補順
      for (const t of tracker.list) {
        const lead = Math.min(LEAD_MS, Math.max(0, now - t.at)) / 1000;
        t.drawX += (t.x + t.vx * lead - t.drawX) * ease;
        t.drawY += (t.y + t.vy * lead - t.drawY) * ease;
      }

      const armed = tracker.list.filter((t) => t.armed);
      const useMouse = !armed.length && (!Kid.pose.connected || now - mouse.at < 2500);
      mouse.lock = useMouse ? aimAt(mouse.x, mouse.y) : null;
      const held = state === 'play' && !flight ? (useMouse ? [mouse] : armed) : [];

      drawScene();
      const sorted = [...balloons].sort((a, b) => b.pos[2] - a.pos[2]);      // 遠的先畫
      sorted.forEach(drawShadow);
      for (const b of sorted) drawBalloon(b, held.some((h) => h.lock === b) || flight?.target === b);
      drawBits(dt);
      held.forEach(drawHeld);
      if (flight) drawFlight(dt);
      drawMarks(stage, tracker.list.filter((t) => !held.includes(t)).map((t) => ({ x: t.drawX, y: t.drawY })));      // 手沒舉起來：還是 🖐️

      hint.hidden = state !== 'play' || !ui.msg.hidden;
      setHint(useMouse ? '🎯 點一下射出飛鏢' : !armed.length ? '🖐️ 把手舉高拿飛鏢'
        : armed.some((t) => t.lock) ? '🎯 手往下一揮，射出飛鏢！' : '🎯 對準一顆氣球');

      if (state === 'play') {
        const left = 1 - (now - t0) / limit;
        timeBar.style.width = `${Math.max(0, left) * 100}%`;
        if (left <= 0 && !flight) settle(false, null);
      }
    },
  });
};
})();
