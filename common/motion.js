// motion.js：連到辨識服務 server/（攝影機 + YOLO 關節 + 手部），給兩個地方用：
//
//   1. 體感游標：舉起手當滑鼠，停在按鈕上 1 秒就是「按下」（選單、翻翻樂、排排看用這個）
//   2. 肢體遊戲（body.js）：體操、瑜珈、用手碰答案——直接讀關節的位置
//
// 先按 F5 啟動辨識服務（http://127.0.0.1:8800，會自己打開遊戲網頁），再按右上角的「🖐️ 體感」。
// 服務在別台電腦或別的連接埠：網址後面加 ?pose=192.168.1.20:8800
(() => {
'use strict';
const Kid = window.Kid;
const HOST = new URLSearchParams(location.search).get('pose') || '127.0.0.1:8800';
const DWELL = 1100;        // 停多久算按下（毫秒）
const COOLDOWN = 500;      // 按完之後休息一下，不會連按
// 攝影機畫面的這個範圍 → 整個網頁（小朋友不用把手伸到畫面最邊邊）
const ZONE = { x0: 0.15, x1: 0.85, y0: 0.08, y1: 0.68 };

let ws = null;
let need = { pose: true, hands: true };      // 這一頁現在要哪些辨識
let sentNeed = '';
let opened = false;        // 這一次有沒有連上過
let latest = null;         // 最新的一張辨識結果
let cursor = null;
let preview = null;
let pos = null;            // 游標現在的位置（螢幕像素）
let lastSeen = 0;
let target = null;         // 游標現在停在哪個按鈕上
let since = 0;
let fired = null;          // 剛剛按過的按鈕：要先移開才能再按
let lastClick = 0;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

const pose = (Kid.pose = {
  host: HOST,
  on: false,               // 使用者有沒有打開體感
  connected: false,        // 現在有沒有連上辨識服務
  failed: false,           // 上一次連線失敗（服務沒開）
  info: null,              // 服務的資訊（有沒有影像、是不是示範模式）
  aspect: 4 / 3,           // 攝影機畫面的寬÷高
  onChange: null,
  /** 最新的辨識結果 { people, hands, at }；at 是收到的時間（performance.now） */
  frame: () => latest,
  start,
  stop,
  /** 告訴辨識服務現在要哪些辨識，不要的就不做（全身骨架最慢，只看手的遊戲關掉它會順很多）。每一格都叫也沒關係，有變才會送 */
  need(next) { need = { pose: true, hands: true, ...next }; sendNeed(); },
  toggle() { if (pose.on) stop(); else start(); },
});
Kid.motion = pose;         // 舊名字，app.js 的按鈕用

function sendNeed() {
  if (ws?.readyState !== WebSocket.OPEN) return;
  const text = JSON.stringify({ type: 'need', ...(document.hidden ? { pose: false, hands: false } : need) });      // 縮到背景的分頁都不要
  if (text === sentNeed) return;
  sentNeed = text;
  ws.send(text);
}
document.addEventListener('visibilitychange', sendNeed);

/** 從辨識結果找出「手指的地方」：有看到手就用食指尖，沒有就用舉得比較高的手腕。回傳攝影機座標 [x, y] 或 null */
function pointer(msg) {
  const hand = msg.hands?.[0];
  if (hand?.kp?.[8]) return hand.kp[8];
  const person = msg.people?.[0];
  if (!person) return null;
  const kp = person.kp;
  const hips = [kp[11], kp[12]].filter((k) => k && k[2] >= 0.3).map((k) => k[1]);
  const hipY = hips.length ? Math.min(...hips) : 1;
  // 手要舉起來（比屁股高）才算，垂在身體旁邊的手不會亂按
  const wrists = [kp[9], kp[10]].filter((k) => k && k[2] >= 0.3 && k[1] < hipY - 0.05);
  if (!wrists.length) return null;
  return wrists.sort((a, b) => a[1] - b[1])[0];
}

function setTarget(node) {
  if (target === node) return;
  target?.classList.remove('motion-hover');
  target = node;
  target?.classList.add('motion-hover');
  since = performance.now();
  if (node !== fired) fired = null;
}

function hideCursor() {
  if (!cursor) return;
  cursor.hidden = true;
  pos = null;
  setTarget(null);
}

function moveCursor(msg) {
  const now = performance.now();
  // 肢體遊戲進行中（畫面上有攝影機舞台）：游標先收起來，才不會一邊運動一邊亂按
  const staged = !!document.querySelector('.stage.live');
  preview.classList.toggle('tucked', staged);
  const p = staged ? null : pointer(msg);
  if (!p) {
    if (staged || now - lastSeen > 600) hideCursor();
    return;
  }
  lastSeen = now;
  // 畫面像照鏡子：攝影機的左邊是螢幕的右邊，所以 x 要反過來
  const tx = clamp01((1 - p[0] - ZONE.x0) / (ZONE.x1 - ZONE.x0)) * innerWidth;
  const ty = clamp01((p[1] - ZONE.y0) / (ZONE.y1 - ZONE.y0)) * innerHeight;
  pos = pos ? [pos[0] + (tx - pos[0]) * 0.35, pos[1] + (ty - pos[1]) * 0.35] : [tx, ty];   // 平滑一點，不會抖
  cursor.hidden = false;
  cursor.style.transform = `translate(${pos[0]}px, ${pos[1]}px)`;

  const under = document.elementFromPoint(pos[0], pos[1])?.closest('button, a[href]');
  setTarget(under && !under.disabled ? under : null);
  let progress = 0;
  if (target && target !== fired && now - lastClick > COOLDOWN) {
    progress = Math.min(1, (now - since) / DWELL);
    if (progress >= 1) {
      fired = target;
      lastClick = now;
      progress = 0;
      target.click();
    }
  }
  cursor.style.setProperty('--p', progress);
}

function connect() {
  ws = new WebSocket(`ws://${HOST}/ws`);
  ws.onopen = () => {
    opened = true;
    pose.connected = true;
    pose.failed = false;
    sentNeed = '';
    sendNeed();
    if (!document.querySelector('.stage.live')) Kid.toast('體感模式開始！舉起手移動黃色圓圈，停在按鈕上 1 秒就是「按下」。');
  };
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'pose') {
      msg.at = performance.now();
      if (msg.w && msg.h) pose.aspect = msg.w / msg.h;
      latest = msg;
      moveCursor(msg);
    } else if (msg.type === 'hello') {
      pose.info = msg;
      if (msg.show_video !== false) preview.querySelector('img').src = `http://${HOST}/video.mjpg`;
      preview.hidden = msg.show_video === false;
      if (msg.source_kind === 'demo') Kid.toast('辨識服務現在是「示範模式」（沒有攝影機），畫面上是假的骨架。', 7000);
    }
  };
  ws.onclose = () => {
    pose.connected = false;
    latest = null;
    if (!pose.on) return;
    if (!opened) {
      pose.failed = true;
      Kid.toast(`連不到辨識服務（${HOST}）。請先按 F5 啟動辨識服務，再按一次「體感」。`, 8000);
      stop();
    } else {
      hideCursor();
      setTimeout(() => { if (pose.on) connect(); }, 1500);      // 斷線就自己重連
    }
  };
}

function start() {
  if (pose.on) return;
  pose.on = true;
  pose.failed = false;
  opened = false;
  if (!cursor) {
    cursor = Kid.el('div', { class: 'motion-cursor', hidden: true }, Kid.el('span', { text: '🖐️' }));
    preview = Kid.el('div', { class: 'motion-preview', hidden: true }, Kid.el('img', { alt: '攝影機畫面' }));
    preview.querySelector('img').onerror = () => { preview.hidden = true; };
    document.body.append(preview, cursor);
  }
  connect();
  pose.onChange?.(true);
}

function stop() {
  pose.on = false;
  pose.connected = false;
  latest = null;
  if (ws) { ws.onclose = null; ws.close(); ws = null; }
  if (cursor) {
    hideCursor();
    preview.hidden = true;
    preview.querySelector('img').removeAttribute('src');     // 不再抓攝影機畫面
  }
  pose.onChange?.(false);
}
})();
