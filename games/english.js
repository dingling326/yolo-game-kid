// 英文的三個遊戲。要加單字：在下面的清單多寫幾行就可以，不用改程式。
(() => {
'use strict';
const Kid = window.Kid;
const { sample, shuffle, pick } = Kid;

// 圖案單字：[英文, 圖案, 中文]
const WORDS = [
  ['apple', '🍎', '蘋果'], ['dog', '🐶', '狗'], ['cat', '🐱', '貓'], ['fish', '🐟', '魚'], ['bird', '🐦', '鳥'],
  ['book', '📖', '書'], ['sun', '☀️', '太陽'], ['moon', '🌙', '月亮'], ['star', '⭐', '星星'], ['tree', '🌳', '樹'],
  ['car', '🚗', '汽車'], ['bus', '🚌', '公車'], ['milk', '🥛', '牛奶'], ['egg', '🥚', '蛋'], ['cake', '🍰', '蛋糕'],
  ['ball', '⚽', '球'], ['hat', '🎩', '帽子'], ['shoe', '👟', '鞋子'], ['rain', '🌧️', '雨'], ['pig', '🐷', '豬'],
  ['banana', '🍌', '香蕉'], ['flower', '🌸', '花'], ['house', '🏠', '房子'], ['clock', '⏰', '時鐘'], ['bear', '🐻', '熊'],
];
// 高年級單字：[英文, 中文]
const VOCAB = [
  ['beautiful', '美麗的'], ['breakfast', '早餐'], ['library', '圖書館'], ['weather', '天氣'], ['favorite', '最喜歡的'],
  ['hospital', '醫院'], ['vegetable', '蔬菜'], ['Wednesday', '星期三'], ['mountain', '山'], ['science', '自然科學'],
  ['different', '不一樣的'], ['important', '重要的'], ['yesterday', '昨天'], ['tomorrow', '明天'], ['kitchen', '廚房'],
  ['hungry', '肚子餓的'], ['umbrella', '雨傘'], ['birthday', '生日'],
];

// ================================================================ 1. 單字翻翻樂（翻翻樂）
// 低年級只用大小寫長得不一樣的字母（C 和 c 這種翻開來分不出來）
const LETTERS = ['A', 'B', 'D', 'E', 'F', 'G', 'H', 'J', 'M', 'N', 'Q', 'R', 'T', 'Y'];

Kid.addGame({
  id: 'en-match', subject: 'english', engine: 'match', icon: '🃏',
  title: '單字翻翻樂', desc: '翻開兩張牌配成一對。翻到英文的時候，仔細聽它怎麼念！',
  levels: {
    low: { about: '大寫和小寫字母', build: () => ({
      sides: ['大寫', '小寫'],
      pairs: sample(LETTERS, 6).map((L) => ({ a: L, b: L.toLowerCase(), say: L, note: `大寫 ${L} 的小寫是 ${L.toLowerCase()}` })),
    }) },
    mid: { about: '單字和圖案', build: () => ({
      sides: ['單字', '圖案'],
      pairs: sample(WORDS, 8).map(([w, emoji, zh]) => ({ a: w, b: emoji, say: w, note: `${w} ${emoji} ${zh}` })),
    }) },
    high: { about: '單字和中文意思', build: () => ({
      sides: ['英文', '中文'],
      pairs: sample(VOCAB, 8).map(([w, zh]) => ({ a: w, b: zh, say: w, note: `${w}：${zh}` })),
    }) },
  },
});

// ================================================================ 2. 聽聽看（選擇題，用聽的）
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const NUMBERS = [['one', 1], ['two', 2], ['three', 3], ['four', 4], ['five', 5], ['six', 6], ['seven', 7], ['eight', 8], ['nine', 9], ['ten', 10]];
const COLORS = [['red', '🔴', '紅色'], ['blue', '🔵', '藍色'], ['green', '🟢', '綠色'], ['yellow', '🟡', '黃色'],
  ['purple', '🟣', '紫色'], ['orange', '🟠', '橘色'], ['black', '⚫', '黑色'], ['white', '⚪', '白色'], ['brown', '🟤', '咖啡色']];
// 高年級：[英文句子, 正確的中文, 其他三個選項]
const SENTENCES = [
  ["I get up at seven o'clock.", '我七點起床。', ['我七點睡覺。', '我六點起床。', '我七點吃早餐。']],
  ['She is reading a book in the library.', '她正在圖書館看書。', ['她正在教室看書。', '她正在圖書館睡覺。', '她正在書店買書。']],
  ['It is rainy today.', '今天是雨天。', ['今天是晴天。', '昨天是雨天。', '今天很冷。']],
  ['My father is a doctor.', '我的爸爸是醫生。', ['我的爸爸是老師。', '我的媽媽是醫生。', '我的哥哥是醫生。']],
  ['I like to play basketball after school.', '我喜歡放學後打籃球。', ['我喜歡放學後踢足球。', '我喜歡上學前打籃球。', '我不喜歡打籃球。']],
  ['There are three apples on the table.', '桌上有三顆蘋果。', ['桌上有兩顆蘋果。', '椅子上有三顆蘋果。', '桌上有三根香蕉。']],
  ['He goes to school by bus.', '他搭公車上學。', ['他走路上學。', '他騎腳踏車上學。', '她搭公車上班。']],
  ['What time is it?', '現在幾點？', ['今天星期幾？', '這個多少錢？', '你幾歲？']],
  ['How much is this T-shirt?', '這件 T 恤多少錢？', ['這件 T 恤是誰的？', '這件 T 恤是什麼顏色？', '你有幾件 T 恤？']],
  ['We have English class on Monday.', '我們星期一有英文課。', ['我們星期二有英文課。', '我們星期一有數學課。', '我們星期一沒有上課。']],
  ['My sister can swim very well.', '我的姐姐很會游泳。', ['我的姐姐很會跳舞。', '我的姐姐不會游泳。', '我的哥哥很會游泳。']],
  ['Please open the window.', '請打開窗戶。', ['請關上窗戶。', '請打開門。', '請不要開窗戶。']],
  ['I want some milk and bread.', '我想要一些牛奶和麵包。', ['我想要一些果汁和麵包。', '我想要一些牛奶和蛋糕。', '我不想喝牛奶。']],
];

function listenLow() {
  const letters = sample(ALPHABET, 4).map((L) => ({
    label: '聽聽看，是哪一個字母？', audio: L, reveal: `${L} ${L.toLowerCase()}`, review: `🔊 字母 ${L}`,
    answer: `${L} ${L.toLowerCase()}`,
    choices: shuffle([L, ...sample(ALPHABET.filter((x) => x !== L), 3)]).map((x) => `${x} ${x.toLowerCase()}`),
  }));
  const numbers = sample(NUMBERS, 3).map(([word, n]) => ({
    label: '聽聽看，是哪一個數字？', audio: word, reveal: `${word} = ${n}`, review: `🔊 ${word}`,
    answer: String(n), choices: shuffle([n, ...sample(NUMBERS.filter((x) => x[1] !== n), 3).map((x) => x[1])]).map(String),
  }));
  const colors = sample(COLORS, 3).map(([word, dot, zh]) => ({
    label: '聽聽看，是哪一個顏色？', audio: word, reveal: `${word}（${zh}）`, review: `🔊 ${word}（${zh}）`,
    answer: dot, choices: shuffle([dot, ...sample(COLORS.filter((x) => x[0] !== word), 3).map((x) => x[1])]),
  }));
  return shuffle([...letters, ...numbers, ...colors]);
}

Kid.addGame({
  id: 'en-listen', subject: 'english', engine: 'quiz', icon: '🎧',
  title: '聽聽看', desc: '電腦念英文給你聽，選出你聽到的。可以按喇叭再聽一次！',
  levels: {
    low: { about: '字母、數字、顏色', build: () => ({ questions: listenLow() }) },
    mid: { about: '聽單字選圖案', build: () => ({
      questions: sample(WORDS, 10).map(([w, emoji, zh]) => ({
        label: '聽聽看，是哪一個？', audio: w, reveal: `${w}（${zh}）`, review: `🔊 ${w}（${zh}）`,
        answer: emoji, choices: shuffle([emoji, ...sample(WORDS.filter((x) => x[0] !== w), 3).map((x) => x[1])]),
      })),
    }) },
    high: { about: '聽句子選意思', build: () => ({
      questions: sample(SENTENCES, 8).map(([en, zh, others]) => ({
        label: '聽聽看，這句話是什麼意思？', audio: en, reveal: en, review: `🔊 ${en}`,
        answer: zh, choices: shuffle([zh, ...others]),
      })),
    }) },
  },
});

// ================================================================ 3. 拼字小高手（排排看）
// [英文, 圖案, 中文]
const SPELL = {
  low: [['cat', '🐱', '貓'], ['dog', '🐶', '狗'], ['pig', '🐷', '豬'], ['sun', '☀️', '太陽'], ['bus', '🚌', '公車'],
    ['hat', '🎩', '帽子'], ['egg', '🥚', '蛋'], ['pen', '🖊️', '筆'], ['bed', '🛏️', '床'], ['cup', '☕', '杯子'],
    ['box', '📦', '箱子'], ['fox', '🦊', '狐狸'], ['ant', '🐜', '螞蟻'], ['bee', '🐝', '蜜蜂'], ['car', '🚗', '汽車']],
  mid: [['fish', '🐟', '魚'], ['bird', '🐦', '鳥'], ['book', '📖', '書'], ['cake', '🍰', '蛋糕'], ['milk', '🥛', '牛奶'],
    ['tree', '🌳', '樹'], ['star', '⭐', '星星'], ['moon', '🌙', '月亮'], ['apple', '🍎', '蘋果'], ['water', '💧', '水'],
    ['tiger', '🐯', '老虎'], ['happy', '😀', '開心的'], ['chair', '🪑', '椅子'], ['house', '🏠', '房子'], ['bread', '🍞', '麵包']],
  high: [['banana', '🍌', '香蕉'], ['orange', '🍊', '柳橙'], ['monkey', '🐵', '猴子'], ['rabbit', '🐰', '兔子'], ['school', '🏫', '學校'],
    ['teacher', '👩‍🏫', '老師'], ['pencil', '✏️', '鉛筆'], ['guitar', '🎸', '吉他'], ['flower', '🌸', '花'], ['family', '👨‍👩‍👧', '家人'],
    ['doctor', '🧑‍⚕️', '醫生'], ['elephant', '🐘', '大象'], ['birthday', '🎂', '生日'], ['chicken', '🐔', '雞'], ['bicycle', '🚲', '腳踏車']],
};
const spellRound = (level, extra) => ({
  questions: sample(SPELL[level], 6).map(([w, emoji, zh]) => {
    const letters = w.split('');
    const others = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((c) => !letters.includes(c));
    return {
      label: extra ? '點字母拼出這個單字（有幾個字母是多的喔）' : '點字母拼出這個單字',
      emoji, hint: zh, letters: true, answer: letters, extras: sample(others, extra),
      say: w, audio: true, review: `${emoji} ${zh}`, note: `${w}：${zh}`,
    };
  }),
});

Kid.addGame({
  id: 'en-spell', subject: 'english', engine: 'order', icon: '🐝',
  title: '拼字小高手', desc: '看圖、聽發音，把字母一個一個點上去，拼出正確的單字。',
  levels: {
    low: { about: '3 個字母的單字', build: () => spellRound('low', 0) },
    mid: { about: '4～5 個字母', build: () => spellRound('mid', 0) },
    high: { about: '長單字＋干擾字母', build: () => spellRound('high', 2) },
  },
});
})();
