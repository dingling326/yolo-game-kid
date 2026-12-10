// 體育的兩個遊戲：全部用身體玩（要攝影機和辨識服務 server/）。
// 不分年級，分「運動強度」：輕度、中度、高強度（都是小學生做得來的份量）。
// 動作的清單和判斷寫在 common/body.js 的 MOVES；這裡只決定「做哪些動作、做幾下、維持幾秒」。
(() => {
'use strict';
const Kid = window.Kid;
const SAFE = '先把旁邊的椅子、書包移開，站在鏡頭前面。';
const FULL = SAFE + '退後一點，讓頭到腳都看得到。';

// ================================================================ 1. 體操跟著做
// 輕度是「舉手挑戰」：聽口令擺出動作，示範是熊熊的圖（games/img/gym/）。中度、高強度是一組一組做幾下
const WARMUP = ['leftUp', 'rightUp', 'bothUp', 'tee', 'head', 'bendL', 'bendR'];
function commands(n) {
  const out = [];
  while (out.length < n) {
    const move = Kid.pick(WARMUP);
    if (move !== out[out.length - 1]?.move) out.push({ move, hold: 0.6, img: `games/img/gym/${move}.png` });
  }
  return out;
}

Kid.addGame({
  id: 'pe-gym', subject: 'pe', engine: 'moves', icon: '🤸',
  title: '體操跟著做', desc: '看畫面上的小人，跟著做一樣的動作。做到了就會換下一個！',
  levels: {
    easy: { about: '舉手挑戰：聽口令擺動作', build: () => ({
      title: '舉手挑戰・輕度', tip: SAFE + '看到什麼口令就做什麼動作，上半身看得到就可以。',
      timeout: 15, rest: 900, steps: commands(10) }) },
    medium: { about: '伸展、側彎、蹲下、抬腿', build: () => ({
      title: '活力體操・中度', tip: FULL + '一共 5 種動作，每種做幾下。',
      timeout: 35, demo: false, steps: [      // 中度、高強度不放示範圖，只寫動作名稱
        { move: 'raise', reps: 8 }, { move: 'sway', reps: 8 }, { move: 'toes', reps: 6 },
        { move: 'squats', reps: 6 }, { move: 'march', reps: 12 },
      ] }) },
    hard: { about: '開合跳、深蹲、高抬腿', build: () => ({
      title: '體能挑戰・高強度', tip: FULL + '會喘喔！中間累了可以慢慢做，不舒服就停下來休息。',
      timeout: 45, rest: 3000, demo: false, steps: [
        { move: 'jacks', reps: 10 }, { move: 'squats', reps: 10 }, { move: 'march', reps: 20 },
        { move: 'reach', reps: 8 }, { move: 'jacks', reps: 12 },
      ] }) },
  },
});

// ================================================================ 2. 瑜珈定格
// hold：姿勢要維持幾秒（姿勢跑掉，進度會慢慢退回去）
// img：熊熊的示範圖（games/img/yoga/）；月亮式只有一張（往右彎），左邊用 flip 左右翻過來
const YOGA = 'games/img/yoga/';
const pose = (move, hold, extra = {}) => ({ move, hold, img: `${YOGA}${extra.pic || move}.png`, ...extra });
Kid.addGame({
  id: 'pe-yoga', subject: 'pe', engine: 'moves', icon: '🧘',
  title: '瑜珈定格', desc: '擺出瑜珈姿勢，像雕像一樣定住不動。慢慢呼吸，看你能不能撐到最後！',
  levels: {
    easy: { about: '站著伸展，每個 5 秒', build: () => ({
      title: '伸展瑜珈・輕度', tip: FULL + '慢慢來，每個姿勢維持 5 秒。',
      timeout: 25, steps: [
        pose('mountain', 5), pose('tee', 5, { name: '飛機式' }),
        pose('bendL', 4, { name: '月亮式（左）', pic: 'bend', flip: true }), pose('bendR', 4, { name: '月亮式（右）', pic: 'bend' }),
        pose('star', 5),
      ] }) },
    medium: { about: '平衡和腿力，每個 6～8 秒', build: () => ({
      title: '平衡瑜珈・中度', tip: FULL + '有單腳站的姿勢，站不穩可以放下來再試。',
      timeout: 30, steps: [
        pose('star', 8), pose('warrior', 8), pose('tree', 6),
        pose('triangle', 6), pose('chair', 6),
      ] }) },
    hard: { about: '蹲低撐住，每個 8～10 秒', build: () => ({
      title: '力量瑜珈・高強度', tip: FULL + '腿會痠喔！撐不住就站起來休息一下再繼續。',
      timeout: 35, rest: 2500, steps: [
        pose('chair', 10), pose('tree', 10), pose('warrior', 10),
        pose('goddess', 10), pose('triangle', 8), pose('mountain', 8),
      ] }) },
  },
});
})();
