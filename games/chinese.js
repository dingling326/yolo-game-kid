// 國語的三個遊戲：都是「動手」的玩法（common/arcade.js）。有攝影機時打地鼠、排排隊只看手掌，選邊站看身體；沒有攝影機就用滑鼠點、拖。
// 要加題目：照著下面的格式多寫幾行就可以，不用改程式。
(() => {
'use strict';
const Kid = window.Kid;
const { sample, shuffle, pick } = Kid;
const coin = () => Math.random() < 0.5;

// ================================================================ 題庫
// 國字和注音
const ZHUYIN = [
  ['山', 'ㄕㄢ'], ['水', 'ㄕㄨㄟˇ'], ['火', 'ㄏㄨㄛˇ'], ['月', 'ㄩㄝˋ'], ['日', 'ㄖˋ'],
  ['花', 'ㄏㄨㄚ'], ['鳥', 'ㄋㄧㄠˇ'], ['魚', 'ㄩˊ'], ['馬', 'ㄇㄚˇ'], ['牛', 'ㄋㄧㄡˊ'],
  ['羊', 'ㄧㄤˊ'], ['樹', 'ㄕㄨˋ'], ['雨', 'ㄩˇ'], ['風', 'ㄈㄥ'], ['雲', 'ㄩㄣˊ'],
  ['手', 'ㄕㄡˇ'], ['口', 'ㄎㄡˇ'], ['耳', 'ㄦˇ'], ['目', 'ㄇㄨˋ'], ['田', 'ㄊㄧㄢˊ'],
  ['天', 'ㄊㄧㄢ'], ['地', 'ㄉㄧˋ'], ['人', 'ㄖㄣˊ'], ['大', 'ㄉㄚˋ'], ['小', 'ㄒㄧㄠˇ'],
  ['草', 'ㄘㄠˇ'], ['門', 'ㄇㄣˊ'], ['車', 'ㄔㄜ'], ['狗', 'ㄍㄡˇ'], ['貓', 'ㄇㄠ'],
  ['星', 'ㄒㄧㄥ'], ['石', 'ㄕˊ'], ['土', 'ㄊㄨˇ'], ['米', 'ㄇㄧˇ'], ['刀', 'ㄉㄠ'],
];
// 部首：[部首的樣子, 名稱, 這個部首的字]
const RADICALS = [
  ['氵', '水部', '河海洗湖流池'], ['木', '木部', '林樹校桌椅橋'], ['扌', '手部', '打拍推拉抱找'],
  ['口', '口部', '吃喝唱叫吹哭'], ['艹', '艸部（草字頭）', '花草茶菜葉苗'], ['亻', '人部', '你他們作住休'],
  ['言', '言部', '說話讀語請謝'], ['忄', '心部', '快情怕忙慢懂'], ['日', '日部', '明晚時早星晴'],
  ['女', '女部', '媽姐妹好姑奶'], ['足', '足部', '跑跳路踢跟'], ['金', '金部', '錢鐵針鐘銀鍋'],
  ['火', '火部', '燒燈熱煮烤炒'], ['辶', '辵部（走之旁）', '這道遠近送進'], ['目', '目部', '眼睛看睡眠'],
  ['糸', '糸部', '紅綠線紙細給'], ['雨', '雨部', '雪雲電雷霧露'], ['竹', '竹部', '筆筷箱籃算答'],
  ['土', '土部', '地城場塊坡堆'], ['犭', '犬部', '狗貓猴獅狼狐'],
];
// 長得很像的字：每一組是 [字, 語詞]。題目是「語詞缺一個字」，要從這一組裡打出正確的字
const LOOKALIKE = [
  [['晴', '晴天'], ['睛', '眼睛'], ['清', '清水'], ['請', '請客'], ['情', '心情'], ['精', '精神']],
  [['輕', '輕鬆'], ['經', '已經'], ['徑', '小徑'], ['頸', '長頸鹿'], ['勁', '幹勁']],
  [['跑', '跑步'], ['泡', '泡茶'], ['抱', '擁抱'], ['飽', '吃飽'], ['砲', '大砲'], ['袍', '長袍']],
  [['辯', '辯論'], ['辨', '分辨'], ['辮', '辮子'], ['瓣', '花瓣']],
  [['燥', '乾燥'], ['躁', '急躁'], ['操', '體操'], ['澡', '洗澡'], ['噪', '噪音']],
  [['喝', '喝水'], ['渴', '口渴'], ['歇', '歇息'], ['竭', '竭盡'], ['揭', '揭開']],
  [['倍', '加倍'], ['陪', '陪伴'], ['賠', '賠償'], ['培', '培養'], ['部', '部分']],
  [['嘲', '嘲笑'], ['潮', '潮水'], ['朝', '朝代'], ['廟', '廟宇']],
  [['避', '躲避'], ['壁', '牆壁'], ['僻', '偏僻'], ['臂', '手臂']],
  [['楓', '楓葉'], ['瘋', '瘋狂'], ['諷', '諷刺'], ['颱', '颱風']],
];
// 意思相反的語詞
const OPPOSITES = [
  ['高興', '難過'], ['安靜', '吵鬧'], ['勤勞', '懶惰'], ['勇敢', '膽小'], ['成功', '失敗'],
  ['開始', '結束'], ['喜歡', '討厭'], ['乾淨', '骯髒'], ['增加', '減少'], ['困難', '容易'],
  ['寒冷', '炎熱'], ['進步', '退步'], ['熱鬧', '冷清'], ['仔細', '粗心'], ['危險', '安全'],
  ['光明', '黑暗'],
];
// 意思相近的語詞
const SYNONYMS = [
  ['高興', '快樂'], ['安靜', '寧靜'], ['勤勞', '勤奮'], ['勇敢', '英勇'], ['喜歡', '喜愛'],
  ['乾淨', '清潔'], ['困難', '艱難'], ['寒冷', '冰冷'], ['仔細', '細心'], ['光明', '明亮'],
  ['容易', '簡單'], ['美麗', '漂亮'], ['立刻', '馬上'], ['忽然', '突然'], ['幫助', '協助'],
  ['著急', '焦急'], ['特別', '特殊'], ['常常', '時常'],
];
// 成語和意思
const IDIOMS = [
  ['一石二鳥', '做一件事，得到兩種好處'],
  ['畫蛇添足', '多此一舉，反而把事情弄壞'],
  ['守株待兔', '不努力，只想靠運氣'],
  ['井底之蛙', '見識很少的人'],
  ['對牛彈琴', '對不懂的人講道理，白費力氣'],
  ['亡羊補牢', '出錯之後趕快補救，還不算晚'],
  ['半途而廢', '事情做到一半就放棄'],
  ['自相矛盾', '自己說的話前後不一致'],
  ['掩耳盜鈴', '自己騙自己'],
  ['杯弓蛇影', '疑神疑鬼，自己嚇自己'],
  ['胸有成竹', '做事之前已經很有把握'],
  ['刻舟求劍', '不懂得跟著情況改變做法'],
  ['狐假虎威', '靠別人的勢力嚇唬人'],
  ['畫龍點睛', '在最重要的地方加一筆，讓整體更生動'],
  ['愚公移山', '有毅力，再難的事也做得到'],
  ['熟能生巧', '練習多了，就能做得又快又好'],
  ['雪中送炭', '在別人有困難的時候幫助他'],
  ['鍥而不捨', '堅持到底，不放棄'],
  ['一目十行', '看書的速度很快'],
  ['持之以恆', '長久地堅持下去'],
];

// ================================================================ 1. 注音／生字打地鼠（whack）
// 一題：{ label, prompt, say: 唸出來的字, cards: 字卡, answers: 要打的字, explain, review }
function whackZhuyin() {                                   // 低年級：聽聲音、看注音，打正確的字
  return sample(ZHUYIN, 8).map(([word, zhuyin]) => ({
    label: '聽聲音、看注音，打正確的字', prompt: zhuyin, say: word, answers: [word], plain: true,
    cards: shuffle([word, ...sample(ZHUYIN.filter((z) => z[0] !== word), 5).map((z) => z[0])]),
    explain: `${word} 念作 ${zhuyin}`, review: `${zhuyin} 是哪一個字？`,
  }));
}
function whackRadical() {                                  // 中年級：看部首，把這個部首的兩個字都打掉
  return sample(RADICALS, 8).map(([shape, name, words]) => {
    const answers = sample([...words], 2);
    const others = sample(RADICALS.filter((r) => r[1] !== name), 6).map((r) => pick([...r[2]]));
    return {
      label: '把這個部首的字都打掉（有 2 個）', prompt: `${shape}　${name}`, say: `${name.slice(0, 2)}的字`, answers,
      cards: shuffle([...answers, ...others]),
      explain: `${answers.join('、')} 都是${name}`, review: `哪些字是${name}（${shape}）？`,
    };
  });
}
function whackLookalike() {                                // 高年級：長得很像的字，打出語詞裡缺的那一個
  return sample(LOOKALIKE, 8).map((group) => {
    const [word, phrase] = pick(group);
    return {
      label: '長得好像！打出（　）裡正確的字', prompt: phrase.replace(word, '（　）'), say: phrase, answers: [word], plain: true,
      cards: shuffle(group.map((g) => g[0])),
      explain: group.map(([w, p]) => `${p}的${w}`).slice(0, 4).join('、'), review: `${phrase.replace(word, '（　）')} 要填哪一個字？`,
    };
  });
}

Kid.addGame({
  id: 'zh-whack', subject: 'chinese', engine: 'whack', icon: '🔨',
  title: '生字打地鼠', desc: '畫面上冒出好多字卡！聽聲音、看注音或部首，用手打正確的字。',
  levels: {
    low: { about: '聽注音找國字', build: () => ({ title: '生字打地鼠・低年級', questions: whackZhuyin() }) },
    mid: { about: '看部首找字', build: () => ({ title: '生字打地鼠・中年級', questions: whackRadical() }) },
    high: { about: '長得很像的字', build: () => ({ title: '生字打地鼠・高年級', questions: whackLookalike() }) },
  },
});

// ================================================================ 2. 語詞選邊站（sides）
// 一題：{ label, prompt, left, right, answer: 'left'｜'right', explain, review }
/** 二選一：right 是對的答案、wrong 是錯的，隨機放左邊或右邊 */
function either(label, prompt, right, wrong, explain) {
  const leftIsRight = coin();
  return { label, prompt, left: leftIsRight ? right : wrong, right: leftIsRight ? wrong : right,
    answer: leftIsRight ? 'left' : 'right', explain, review: prompt };
}
const lookup = (table, word) => { const row = table.find((r) => r.includes(word)); return row ? row.find((w) => w !== word) : null; };
const otherWord = (avoid) => pick([...OPPOSITES, ...SYNONYMS].flat().filter((w) => !avoid.includes(w)));

function sidesZhuyin() {                                   // 低年級：字配注音、注音配字
  return sample(ZHUYIN, 10).map(([word, zhuyin]) => {
    const [w2, z2] = pick(ZHUYIN.filter((z) => z[0] !== word));
    const q = coin()
      ? either('字和注音', `「${word}」怎麼念？`, zhuyin, z2, `${word} 念作 ${zhuyin}`)
      : either('字和注音', `${zhuyin} 是哪一個字？`, word, w2, `${word} 念作 ${zhuyin}`);
    return { ...q, plain: true };                          // 字旁邊有注音就不用想了
  });
}
function sidesWords() {                                    // 中年級：相近詞、相反詞
  const out = [];
  for (const [a, b] of sample(OPPOSITES, 4)) {             // 找相反詞：錯的那個放「相近詞」最容易搞混
    const wrong = lookup(SYNONYMS, a) || otherWord([a, b]);
    out.push(either('找相反詞', `「${a}」的相反詞是？`, b, wrong, `「${a}」的相反是「${b}」`));
  }
  for (const [a, b] of sample(SYNONYMS, 4)) {              // 找相近詞：錯的那個放「相反詞」
    const wrong = lookup(OPPOSITES, a) || otherWord([a, b]);
    out.push(either('找相近詞', `和「${a}」意思差不多的是？`, b, wrong, `「${a}」和「${b}」意思相近`));
  }
  for (let k = 0; k < 2; k++) {                            // 這兩個語詞是相近還是相反：相近固定在左邊
    const near = coin();
    const [a, b] = pick(near ? SYNONYMS : OPPOSITES);
    out.push({ label: '相近還是相反', prompt: `「${a}」和「${b}」`, left: '意思相近', right: '意思相反', answer: near ? 'left' : 'right',
      explain: `「${a}」和「${b}」意思${near ? '相近' : '相反'}`, review: `「${a}」和「${b}」的意思相近還是相反？` });
  }
  return shuffle(out);
}
function sidesIdioms() {                                   // 高年級：成語配意思、意思配成語
  return sample(IDIOMS, 10).map(([idiom, mean]) => {
    const [i2, m2] = pick(IDIOMS.filter((x) => x[0] !== idiom));
    return coin()
      ? either('成語的意思', `「${idiom}」是什麼意思？`, mean, m2, `${idiom}：${mean}`)
      : either('這是哪一個成語', mean, idiom, i2, `${idiom}：${mean}`);
  });
}

Kid.addGame({
  id: 'zh-sides', subject: 'chinese', engine: 'sides', icon: '↔️',
  title: '語詞選邊站', desc: '畫面分成左右兩邊。找出一樣的、意思相近或相反的語詞，身體站到答案的那一邊！',
  levels: {
    low: { about: '字配注音', build: () => ({ title: '語詞選邊站・低年級', questions: sidesZhuyin() }) },
    mid: { about: '相近詞、相反詞', build: () => ({ title: '語詞選邊站・中年級', questions: sidesWords() }) },
    high: { about: '成語配意思', build: () => ({ title: '語詞選邊站・高年級', timeout: 30, questions: sidesIdioms() }) },
  },
});

// ================================================================ 3. 造句排排隊（line）
// 用 | 把句子切成語詞（標點也可以自己一格），每個語詞最多三個字。第一句是標準答案，後面的是「這樣排也算對」
const SENTENCES = {
  low: [                                                   // 2～3 個語詞
    ['我|愛|媽媽', '媽媽|愛|我'], ['小鳥|飛走了'], ['花|開了'], ['我|去|上學'], ['太陽|出來了'], ['弟弟|在|睡覺'],
    ['我|喜歡|畫畫'], ['小狗|跑得|很快'], ['媽媽|在|煮飯'], ['天空|很|藍'], ['我們|是|好朋友'],
    ['爸爸|去|上班'], ['妹妹|愛|唱歌'], ['下雨|了'], ['老師|在|上課'], ['小貓|喝|牛奶'],
  ],
  mid: [                                                   // 4～6 個語詞
    ['我|喜歡|吃|蘋果'], ['小狗|在|草地上|跑步'], ['媽媽|買了|一本|書'], ['今天|天氣|很|好'],
    ['小鳥|在|樹上|唱歌'], ['老師|教|我們|寫字', '我們|教|老師|寫字'],
    ['放學後|我|和同學|一起|打籃球', '我|放學後|和同學|一起|打籃球'],
    ['圖書館|裡|有|很多|有趣的|書'],
    ['妹妹|把|玩具|收拾得|很|整齊'],
    ['我|每天|都|七點|起床', '每天|我|都|七點|起床'],
    ['這本書|被|哥哥|借走|了'],
    ['小明|一邊|吃飯|一邊|看電視', '小明|一邊|看電視|一邊|吃飯'],
    ['只要|努力|練習|就|會|進步'],
  ],
  high: [                                                  // 有連接詞和標點（每個語詞最多三個字）
    ['雖然|天氣冷|，|但是|他還是|去晨跑|。'],
    ['如果|明天|不下雨|，|我們|就|去爬山|。', '明天|如果|不下雨|，|我們|就|去爬山|。'],
    ['他|不但|成績好|，|而且|愛幫忙|。'],
    ['因為|下大雨|，|所以|比賽|延期了|。'],
    ['只要|努力|練習|，|就|一定會|進步|。'],
    ['即使|遇到|困難|，|我們|也|不放棄|。', '我們|即使|遇到|困難|，|也|不放棄|。'],
    ['與其|抱怨|別人|，|不如|改變|自己|。'],
    ['為了|保護|地球|，|我們|要|省電|。', '我們|為了|保護|地球|，|要|省電|。'],
    ['只有|不斷|努力|，|才能|實現|夢想|。'],
    ['弟弟|一邊|吃飯|，|一邊|看電視|。', '弟弟|一邊|看電視|，|一邊|吃飯|。'],
    ['老師|一走進|教室|，|同學們|就|安靜了|。'],
    ['無論|颳風|下雨|，|他|都|很準時|。'],
  ],
};
const LINE_LABEL = {
  low: '把語詞拖到格子裡，排成一句話',
  mid: '把語詞拖到格子裡，排成通順的句子',
  high: '連接詞和標點也要排對喔',
};
const lineRound = (level, n) => sample(SENTENCES[level], n).map(([main, ...alts]) => ({
  label: LINE_LABEL[level], answer: main.split('|'), alts: alts.map((a) => a.split('|')),
  note: main.replace(/\|/g, '') + (/[。！？]$/.test(main) ? '' : '。'),
}));

Kid.addGame({
  id: 'zh-line', subject: 'chinese', engine: 'line', icon: '🚂',
  title: '造句排排隊', desc: '語詞亂掉了！用手抓住語詞，拖到正確的位置，排成一句通順的話。',
  levels: {
    low: { about: '2～3 個語詞', build: () => ({ title: '造句排排隊・低年級', questions: lineRound('low', 6) }) },
    mid: { about: '4～6 個語詞', build: () => ({ title: '造句排排隊・中年級', questions: lineRound('mid', 6) }) },
    high: { about: '加上連接詞和標點', build: () => ({ title: '造句排排隊・高年級', questions: lineRound('high', 5) }) },
  },
});
})();
