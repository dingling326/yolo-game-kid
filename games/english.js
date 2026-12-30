// 英文的三個遊戲：圖卡配對、接球用手玩（只看手掌），Simon Says 用身體做動作。要加單字：在下面的清單多寫幾行就可以，不用改程式。
// 發音用瀏覽器內建的語音（Web Speech API），不用上網。
(() => {
'use strict';
const Kid = window.Kid;
const { sample, shuffle, pick } = Kid;

// ================================================================ 單字：[英文, 圖案, 中文]
const COLORS = [['red', '🔴', '紅色'], ['blue', '🔵', '藍色'], ['green', '🟢', '綠色'], ['yellow', '🟡', '黃色'],
  ['purple', '🟣', '紫色'], ['orange', '🟠', '橘色'], ['black', '⚫', '黑色'], ['white', '⚪', '白色'], ['brown', '🟤', '咖啡色']];
const ANIMALS = [['dog', '🐶', '狗'], ['cat', '🐱', '貓'], ['pig', '🐷', '豬'], ['fish', '🐟', '魚'], ['bird', '🐦', '鳥'],
  ['bear', '🐻', '熊'], ['rabbit', '🐰', '兔子'], ['monkey', '🐵', '猴子'], ['tiger', '🐯', '老虎'], ['lion', '🦁', '獅子'],
  ['duck', '🦆', '鴨子'], ['cow', '🐮', '牛'], ['horse', '🐴', '馬'], ['sheep', '🐑', '綿羊'], ['frog', '🐸', '青蛙'], ['elephant', '🐘', '大象']];
const THINGS = [['apple', '🍎', '蘋果'], ['banana', '🍌', '香蕉'], ['milk', '🥛', '牛奶'], ['egg', '🥚', '蛋'], ['cake', '🍰', '蛋糕'],
  ['bread', '🍞', '麵包'], ['book', '📖', '書'], ['pencil', '✏️', '鉛筆'], ['chair', '🪑', '椅子'], ['clock', '⏰', '時鐘'],
  ['car', '🚗', '汽車'], ['bus', '🚌', '公車'], ['bicycle', '🚲', '腳踏車'], ['house', '🏠', '房子'], ['school', '🏫', '學校'],
  ['sun', '☀️', '太陽'], ['moon', '🌙', '月亮'], ['star', '⭐', '星星'], ['tree', '🌳', '樹'], ['flower', '🌸', '花'],
  ['ball', '⚽', '球'], ['shoe', '👟', '鞋子'], ['umbrella', '☂️', '雨傘'], ['guitar', '🎸', '吉他']];
const VERBS = [['run', '🏃', '跑步'], ['swim', '🏊', '游泳'], ['read', '📖', '閱讀'], ['sleep', '😴', '睡覺'], ['eat', '🍽️', '吃'],
  ['drink', '🥤', '喝'], ['sing', '🎤', '唱歌'], ['dance', '💃', '跳舞'], ['write', '✍️', '寫字'], ['cook', '🍳', '煮飯'],
  ['draw', '🎨', '畫畫'], ['walk', '🚶', '走路'], ['cry', '😭', '哭'], ['laugh', '😂', '大笑'], ['wash', '🧼', '洗']];
const ADJECTIVES = [['happy', '😀', '開心的'], ['sad', '😢', '難過的'], ['angry', '😠', '生氣的'], ['hot', '🥵', '熱的'], ['cold', '🥶', '冷的'],
  ['big', '🐘', '大的'], ['small', '🐜', '小的'], ['fast', '🚀', '快的'], ['slow', '🐢', '慢的'], ['tall', '🦒', '高的'],
  ['sleepy', '🥱', '想睡的'], ['hungry', '🤤', '肚子餓的'], ['strong', '💪', '強壯的'], ['beautiful', '🌹', '美麗的'], ['sick', '🤒', '生病的']];

// ================================================================ 1. 單字圖卡配對（whack）
// 看圖案，用手指向（碰）正確的單字。錯的選項從同一類裡面挑；答完會唸一次這個字
function cardRound(groups, n, cards, withZh) {
  const each = Math.ceil(n / groups.length);
  return shuffle(groups.flatMap(([kind, list]) => sample(list, each).map(([w, emoji, zh]) => ({
    label: `這是什麼${kind}？指向正確的單字`, prompt: withZh ? `${emoji} ${zh}` : emoji, emoji: true, answers: [w],
    cards: shuffle([w, ...sample(list.filter((x) => x[0] !== w), cards - 1).map((x) => x[0])]),
    after: w, lang: 'en-US', explain: `${emoji} ${w}：${zh}`, review: `${emoji} ${zh} 的英文是？`,
  })))).slice(0, n);
}

Kid.addGame({
  id: 'en-cards', subject: 'english', engine: 'whack', icon: '🖼️',
  title: '單字圖卡配對', desc: '看到圖片，用手指向正確的英文單字。答對了仔細聽它怎麼念！',
  levels: {
    // point: true → 不用槌子敲，選了答案後出現一隻手指著它
    low: { about: '顏色、動物', build: () => ({ title: '單字圖卡配對・低年級', wide: true, point: true,
      questions: cardRound([['顏色', COLORS], ['動物', ANIMALS]], 8, 4) }) },
    mid: { about: '食物、東西、動物', build: () => ({ title: '單字圖卡配對・中年級', wide: true, point: true,
      questions: cardRound([['東西', THINGS], ['動物', ANIMALS]], 8, 6) }) },
    high: { about: '動詞、形容詞', build: () => ({ title: '單字圖卡配對・高年級', wide: true, point: true,
      questions: cardRound([['動作', VERBS], ['樣子', ADJECTIVES]], 8, 6, true) }) },
  },
});

// ================================================================ 2. 聽音辨字接球（catch）
// 電腦唸一個單字，四顆泡泡掉下來，只有一顆拼對。[英文, 圖案, 中文]
const SPELL = {
  low: [['cat', '🐱', '貓'], ['dog', '🐶', '狗'], ['pig', '🐷', '豬'], ['sun', '☀️', '太陽'], ['bus', '🚌', '公車'],
    ['hat', '🎩', '帽子'], ['egg', '🥚', '蛋'], ['pen', '🖊️', '筆'], ['bed', '🛏️', '床'], ['cup', '☕', '杯子'],
    ['box', '📦', '箱子'], ['fox', '🦊', '狐狸'], ['ant', '🐜', '螞蟻'], ['red', '🔴', '紅色'], ['car', '🚗', '汽車']],
  mid: [['fish', '🐟', '魚'], ['bird', '🐦', '鳥'], ['book', '📖', '書'], ['cake', '🍰', '蛋糕'], ['milk', '🥛', '牛奶'],
    ['tree', '🌳', '樹'], ['star', '⭐', '星星'], ['moon', '🌙', '月亮'], ['apple', '🍎', '蘋果'], ['water', '💧', '水'],
    ['tiger', '🐯', '老虎'], ['happy', '😀', '開心的'], ['chair', '🪑', '椅子'], ['house', '🏠', '房子'], ['bread', '🍞', '麵包']],
  high: [['banana', '🍌', '香蕉'], ['orange', '🍊', '柳橙'], ['monkey', '🐵', '猴子'], ['rabbit', '🐰', '兔子'], ['school', '🏫', '學校'],
    ['teacher', '👩‍🏫', '老師'], ['pencil', '✏️', '鉛筆'], ['guitar', '🎸', '吉他'], ['flower', '🌸', '花'], ['family', '👨‍👩‍👧', '家人'],
    ['doctor', '🧑‍⚕️', '醫生'], ['elephant', '🐘', '大象'], ['birthday', '🎂', '生日'], ['chicken', '🐔', '雞'], ['bicycle', '🚲', '腳踏車']],
};
const VOWELS = 'aeiou';
const MIXUP = { b: 'd', d: 'b', p: 'q', q: 'p', m: 'n', n: 'm', c: 'k', k: 'c', f: 'v', v: 'f', s: 'z', g: 'j', t: 'd' };
/** 三個「拼錯」的寫法：兩個字母對調、換一個母音、少一個字母、多一個字母、換成長得像的字母 */
function misspell(word) {
  const out = new Set();
  const w = word.split('');
  for (let k = 0; k < w.length - 1; k++) {
    if (w[k] !== w[k + 1]) out.add([...w.slice(0, k), w[k + 1], w[k], ...w.slice(k + 2)].join(''));
  }
  w.forEach((c, k) => {
    if (VOWELS.includes(c)) for (const v of VOWELS) if (v !== c) out.add([...w.slice(0, k), v, ...w.slice(k + 1)].join(''));
    if (MIXUP[c]) out.add([...w.slice(0, k), MIXUP[c], ...w.slice(k + 1)].join(''));
    if (w.length > 3 && k > 0) out.add([...w.slice(0, k), ...w.slice(k + 1)].join(''));
    if (k > 0 && c !== w[k - 1] && c !== w[k + 1]) out.add([...w.slice(0, k), c, ...w.slice(k)].join(''));
  });
  out.delete(word);
  out.delete({ sun: 'son' }[word]);          // 念起來一模一樣的真單字不能當錯的答案
  return sample([...out], 3);
}
const listenRound = (level, showPicture) => sample(SPELL[level], 8).map(([w, emoji, zh]) => ({
  label: '聽聽看！接住「拼對」的那一顆', prompt: showPicture ? `🔊 ${emoji}` : '🔊 ？', say: w, lang: 'en-US',
  answer: w, choices: shuffle([w, ...misspell(w)]), explain: `${emoji} ${w}：${zh}`, review: `🔊 ${zh}（${emoji}）怎麼拼？`,
}));

Kid.addGame({
  id: 'en-listen', subject: 'english', engine: 'catch', icon: '🎧',
  title: '聽音辨字接球', desc: '電腦念一個單字，泡泡從天上掉下來。用手接住拼對的那一顆！',
  levels: {
    low: { about: '3 個字母，有圖片提示', build: () => ({ title: '聽音辨字接球・低年級', wide: true, fall: 12, questions: listenRound('low', true) }) },
    mid: { about: '4～5 個字母，有圖片提示', build: () => ({ title: '聽音辨字接球・中年級', wide: true, fall: 12, questions: listenRound('mid', true) }) },
    high: { about: '長單字，只能用聽的', build: () => ({ title: '聽音辨字接球・高年級', wide: true, fall: 13, questions: listenRound('high', false) }) },
  },
});

// ================================================================ 3. Simon Says 動作指令（simon）
// [英文指令, 中文, 動作（common/body.js 的 MOVES）, 示範圖]
// 示範圖用體育、瑜珈的熊熊圖。clap、jump、knees、squat 還沒有圖：把同樣畫風的圖存成這個檔名放進 games/img/gym/
// 就會自動換上；還沒有圖的時候畫示範小人。
const GYM = 'games/img/gym/', YOGA = 'games/img/yoga/';
const COMMANDS = {
  handsUp: ['Hands up', '雙手舉高', 'bothUp', GYM + 'bothUp.png'],
  clap: ['Clap your hands', '拍手（兩手合起來）', 'clap', GYM + 'clap.png'],
  head: ['Touch your head', '摸頭', 'head', GYM + 'head.png'],
  jump: ['Jump', '跳', 'jump', GYM + 'jump.png'],
  arms: ['Arms out', '雙手平舉', 'tee', GYM + 'tee.png'],
  left: ['Raise your left hand', '舉左手', 'leftUp', GYM + 'leftUp.png'],
  right: ['Raise your right hand', '舉右手', 'rightUp', GYM + 'rightUp.png'],
  knees: ['Touch your knees', '摸膝蓋', 'kneesHold', GYM + 'knees.png'],
  squat: ['Squat down', '蹲下', 'squatHold', GYM + 'squat.png'],
  leanL: ['Lean to the left', '身體往左彎', 'leanL', GYM + 'bendL.png'],
  leanR: ['Lean to the right', '身體往右彎', 'leanR', GYM + 'bendR.png'],
  oneLeg: ['Stand on one leg', '單腳站', 'oneLeg', YOGA + 'tree.png'],
  star: ['Be a star', '變成一顆星星（手腳張開）', 'star', YOGA + 'star.png'],
};
/** 出 n 個指令（不會連續兩個一樣）。traps：其中幾個「沒有說 Simon says」，undefined 表示不玩這個規則 */
function simonSteps(keys, n, traps) {
  const out = [];
  while (out.length < n) {
    const key = pick(keys);
    if (key !== out[out.length - 1]?.key) out.push({ key });
  }
  // 第一個指令不當陷阱
  const trapAt = traps === undefined ? [] : sample(out.map((_, k) => k).slice(1), traps);
  return out.map(({ key }, k) => {
    const [say, zh, move, img] = COMMANDS[key];
    return { say, zh, move, img, simon: traps === undefined ? undefined : !trapAt.includes(k) };
  });
}
const SIMON_TIP = '先把旁邊的椅子、書包移開，站在鏡頭前面。';

Kid.addGame({
  id: 'en-simon', subject: 'english', engine: 'simon', icon: '🕺',
  title: 'Simon Says', desc: '聽英文指令做動作：jump、clap、touch your head…要用攝影機，全身動起來！',
  levels: {
    low: { about: '5 種指令，有示範小人', build: () => ({
      title: 'Simon Says・低年級', tip: SIMON_TIP + '聽到英文指令就做動作，畫面上有小人示範。', hintAfter: 0, timeout: 14,
      steps: simonSteps(['handsUp', 'clap', 'head', 'jump', 'arms'], 8) }) },
    mid: { about: '10 種指令，先自己聽', build: () => ({
      title: 'Simon Says・中年級', tip: SIMON_TIP + '退後一點讓腳也入鏡。先自己聽聽看，4 秒後才有小人示範。', hintAfter: 4, timeout: 14,
      steps: simonSteps(['handsUp', 'clap', 'head', 'jump', 'arms', 'left', 'right', 'knees', 'squat', 'leanL', 'leanR'], 10) }) },
    high: { about: '有說 Simon says 才能做', build: () => ({
      title: 'Simon Says・高年級', tip: SIMON_TIP + '退後一點讓腳也入鏡。有說「Simon says」才可以做，沒說就不要動！', hintAfter: 6, timeout: 14,
      steps: simonSteps(['handsUp', 'clap', 'head', 'jump', 'arms', 'left', 'right', 'knees', 'squat', 'leanL', 'leanR', 'oneLeg', 'star'], 12, 4) }) },
  },
});
})();
