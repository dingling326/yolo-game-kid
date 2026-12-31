// core.js：所有遊戲共用的小工具（亂數、做元素、存檔、音效、唸出聲音）。
// 全部掛在 window.Kid 底下，其他檔案直接用 Kid.xxx。
(() => {
'use strict';
const Kid = (window.Kid = {});

Kid.SUBJECTS = [
  { id: 'chinese', name: '國語', icon: '📖', tag: '認字・語詞・造句' },
  { id: 'english', name: '英文', icon: '🔤', tag: '字母・單字・聽力' },
  { id: 'math', name: '數學', icon: '🔢', tag: '計算・比大小・找規律' },
  // 體育不分年級，分運動強度（levels 寫在科目上，就會取代下面的低中高年級）
  { id: 'pe', name: '體育', icon: '🤸', tag: '體操・瑜珈', body: true, pickText: '選一個遊戲，再選運動強度',
    levels: [
      { id: 'easy', name: '輕度', sub: '暖身、伸展', icon: '🚶' },
      { id: 'medium', name: '中度', sub: '動起來', icon: '🏃' },
      { id: 'hard', name: '高強度', sub: '會流汗', icon: '🔥' },
    ] },
];
Kid.LEVELS = [
  { id: 'low', name: '低年級', sub: '一、二年級', icon: '🌱' },
  { id: 'mid', name: '中年級', sub: '三、四年級', icon: '🌿' },
  { id: 'high', name: '高年級', sub: '五、六年級', icon: '🌳' },
];

/** 這一科的三個等級：一般是低中高年級，體育是運動強度 */
Kid.levelsOf = (subjectId) => Kid.SUBJECTS.find((s) => s.id === subjectId)?.levels || Kid.LEVELS;

// 遊戲清單：games/*.js 用 Kid.addGame({...}) 加進來
Kid.games = [];
Kid.addGame = (game) => Kid.games.push(game);
// 遊戲引擎（玩法）：engines.js 會放 quiz、match、order
Kid.engines = {};

// ---------------------------------------------------------------- 亂數
/** a～b 之間的整數（包含 a 和 b） */
Kid.rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
/** 洗牌：回傳新的陣列，原本的不變 */
Kid.shuffle = (list) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
/** 隨機挑 n 個 */
Kid.sample = (list, n) => Kid.shuffle(list).slice(0, n);
Kid.pick = (list) => list[Math.floor(Math.random() * list.length)];

// ---------------------------------------------------------------- 做元素
/**
 * el('button', { class: 'choice', text: '蘋果', onclick: fn }, 子元素...)
 * 文字一律用 textContent 放進去，題庫裡有 < > 也不會壞。
 */
Kid.el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};

/** 考讀音的題目（plain）：只有「」裡被考的字不加注音，題目其他的字照常有注音。回傳可以放進 append() 的東西 */
Kid.quotePlain = (text) => String(text).split(/(「[^」]*」)/).filter(Boolean)
  .map((part) => (part.startsWith('「') ? Kid.el('span', { class: 'plain-han', text: part }) : part));

// ---------------------------------------------------------------- 存檔（存在這台電腦的瀏覽器裡）
const PREFIX = 'kid-park.';
Kid.store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* 存不了就算了 */ }
  },
};

/** 每個遊戲、每個年級拿過最多幾顆星：{ 'zh-match': { low: 3, mid: 1 } } */
Kid.progress = {
  all: () => Kid.store.get('stars', {}),
  get: (gameId, level) => Kid.progress.all()[gameId]?.[level] || 0,
  save(gameId, level, stars) {
    const all = Kid.progress.all();
    all[gameId] = all[gameId] || {};
    const better = stars > (all[gameId][level] || 0);
    if (better) { all[gameId][level] = stars; Kid.store.set('stars', all); }
    return better;
  },
  total: () => Kid.games.reduce((sum, g) => sum + Object.values(Kid.progress.all()[g.id] || {}).reduce((a, b) => a + b, 0), 0),
};

// ---------------------------------------------------------------- 音效（用程式發出嗶聲，不用音檔）
const TUNES = {
  pick: [[440, 0, 0.05]],
  flip: [[520, 0, 0.06]],
  right: [[660, 0, 0.12], [880, 0.1, 0.2]],
  wrong: [[196, 0, 0.28, 'triangle']],
  hit: [[170, 0, 0.06, 'square'], [110, 0.03, 0.09, 'triangle']],      // 槌子敲下去
  throw: [[700, 0, 0.07, 'triangle'], [460, 0.05, 0.1, 'triangle']],      // 飛鏢射出去
  pop: [[900, 0, 0.03, 'square'], [240, 0.02, 0.09, 'square']],           // 氣球破掉
  win: [[523, 0, 0.15], [659, 0.13, 0.15], [784, 0.26, 0.15], [1047, 0.39, 0.35]],
};
let audio = null;
Kid.sound = {
  on: Kid.store.get('sound', true),
  toggle() { Kid.sound.on = !Kid.sound.on; Kid.store.set('sound', Kid.sound.on); return Kid.sound.on; },
  play(name) {
    if (!Kid.sound.on || !TUNES[name]) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      for (const [freq, start, dur, type = 'sine'] of TUNES[name]) {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        const t = audio.currentTime + start;
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain).connect(audio.destination);
        osc.start(t);
        osc.stop(t + dur);
      }
    } catch (e) { /* 沒有喇叭也能玩 */ }
  },
};

// ---------------------------------------------------------------- 唸出聲音（瀏覽器內建的語音）
/**
 * Kid.speak('apple')            唸英文
 * Kid.speak('山', 'zh-TW')      唸中文
 * force = true：就算關了音效也要唸（聽力題沒有聲音就不能玩）
 * 回傳 false 表示這個瀏覽器不能唸。
 */
Kid.speak = (text, lang = 'en-US', rate = 0.85, force = false) => {
  if (!window.speechSynthesis || (!Kid.sound.on && !force)) return false;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const want = lang.toLowerCase();
    const voices = speechSynthesis.getVoices().map((v) => [v, v.lang.replace('_', '-').toLowerCase()]);
    const voice = (voices.find(([, l]) => l === want) || voices.find(([, l]) => l.startsWith(want.slice(0, 2))))?.[0];
    if (voice) u.voice = voice;
    u.lang = lang;
    u.rate = rate;
    speechSynthesis.speak(u);
    return true;
  } catch (e) {
    return false;
  }
};
/** 讓題目永遠排成一排：太長就把字縮小到剛好放得下，不換行。字改了（包括加上注音）或視窗大小改了，會自己重算。
 *  room：題目框最寬可以佔畫面的幾成（題目框的外面一層是舞台） */
Kid.oneLine = (node, room = 0.94) => {
  const fit = () => {
    const stage = node.parentElement?.parentElement;
    if (!node.isConnected || !stage) return;
    node.style.fontSize = '';
    const max = stage.clientWidth * room - 60;              // 扣掉題目框左右的留白
    const w = node.scrollWidth;
    if (max > 0 && w > max) node.style.fontSize = `${(parseFloat(getComputedStyle(node).fontSize) * max) / w}px`;
  };
  new MutationObserver(fit).observe(node, { childList: true, characterData: true, subtree: true });
  addEventListener('resize', fit);
  return fit;
};
Kid.hush = () => { try { window.speechSynthesis?.cancel(); } catch (e) { /* 沒關係 */ } };
// 有些瀏覽器要先問一次，語音清單才會準備好
try { window.speechSynthesis?.getVoices(); } catch (e) { /* 沒關係 */ }
})();
