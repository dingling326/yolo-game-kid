// 數學的三個遊戲。題目是用亂數出的，所以每次玩都不一樣。
(() => {
'use strict';
const Kid = window.Kid;
const { rand, shuffle, pick, sample } = Kid;

/** 出 n 題不重複的題目：makers 是一堆「出一題」的函式，每次隨機挑一個 */
function round(n, makers) {
  const seen = new Set();
  const out = [];
  for (let guard = 0; out.length < n && guard < 500; guard++) {
    const q = pick(makers)();
    const key = q.review || q.prompt;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(q);
  }
  return { questions: out };
}

/** 四個選項：正確答案＋三個「看起來很像」的錯答案（wrongs 優先用，不夠再用答案附近的數字補） */
function options(answer, wrongs = [], offsets = [1, 2, 3, 10]) {
  const nearby = shuffle(offsets.flatMap((o) => [answer + o, answer - o]));
  const picked = [];
  for (const w of [...wrongs, ...nearby]) {
    if (w !== answer && w >= 0 && !picked.includes(w)) picked.push(w);
    if (picked.length === 3) break;
  }
  return shuffle([answer, ...picked]);
}
const mc = (prompt, answer, wrongs, explain) => ({
  label: '算算看，答案是多少？', prompt: `${prompt} = ？`, big: true, review: `${prompt} = ？`,
  answer: String(answer), choices: options(answer, wrongs).map(String), explain,
});

// ================================================================ 1. 算術快手（選擇題）
const CALC = {
  low: [
    () => { const a = rand(1, 10), b = rand(1, 10); return mc(`${a} + ${b}`, a + b, [a + b + 1, a + b - 1]); },
    () => { const a = rand(6, 20), b = rand(1, a - 1); return mc(`${a} − ${b}`, a - b, [a - b + 1, a - b - 1]); },
  ],
  mid: [
    () => { const a = rand(2, 9), b = rand(2, 9); return mc(`${a} × ${b}`, a * b, [a * (b + 1), (a - 1) * b, a + b]); },
    () => { const a = rand(2, 9), b = rand(2, 9); return mc(`${a * b} ÷ ${a}`, b, [b + 1, b - 1]); },
    () => { const a = rand(120, 480), b = rand(120, 480); return mc(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 100]); },
    () => { const a = rand(400, 990), b = rand(110, 390); return mc(`${a} − ${b}`, a - b, [a - b + 10, a - b - 10, a - b + 100]); },
    () => { const a = rand(11, 19), b = rand(2, 6); return mc(`${a} × ${b}`, a * b, [a * b + b, a * b - b, a * b + 10]); },
  ],
  high: [
    () => { const a = rand(2, 9), b = rand(2, 9), c = rand(2, 9);
      return mc(`${a} + ${b} × ${c}`, a + b * c, [(a + b) * c], `先乘除、後加減：${b} × ${c} = ${b * c}，再加 ${a}`); },
    () => { const a = rand(2, 9), b = rand(2, 9), c = rand(2, 9);
      return mc(`(${a} + ${b}) × ${c}`, (a + b) * c, [a + b * c], `有括號先算括號：${a} + ${b} = ${a + b}，再乘 ${c}`); },
    () => { const a = rand(3, 9), b = rand(3, 9), c = rand(2, 8);
      return mc(`${a} × ${b} − ${c}`, a * b - c, [a * (b - c)],`先乘除、後加減：${a} × ${b} = ${a * b}，再減 ${c}`); },
    () => { const a = rand(11, 59), b = rand(11, 59);               // 一位小數的加法，用「十分之幾」算才不會有誤差
      return dec(`${a / 10} + ${b / 10}`, a + b, '小數點對齊再相加'); },
    () => { const a = rand(40, 99), b = rand(11, 39);
      return dec(`${a / 10} − ${b / 10}`, a - b, '小數點對齊再相減'); },
    () => { const a = rand(2, 9), b = rand(2, 9);
      return dec(`0.${a} × ${b}`, a * b, `${a} × ${b} = ${a * b}，再把小數點放回去`); },
    () => { const d = pick([5, 7, 11, 13]); const a = rand(1, d - 2), b = rand(1, d - 1 - a);
      return frac(`${a}/${d} + ${b}/${d}`, a + b, d, [`${a + b}/${d * 2}`, `${a + b + 1}/${d}`, `${Math.abs(a - b) || a + b + 2}/${d}`], '分母一樣：分母不變，分子相加'); },
    () => { const d = pick([5, 7, 11, 13]); const a = rand(2, d - 1), b = rand(1, a - 1);
      return frac(`${a}/${d} − ${b}/${d}`, a - b, d, [`${a + b}/${d}`, `${a - b + 1}/${d}`, `${a - b}/${d * 2}`], '分母一樣：分母不變，分子相減'); },
  ],
};
function dec(prompt, tenths, explain) {                  // tenths：答案的十倍（整數）
  const q = mc(prompt, tenths, [tenths * 10, tenths + 10, tenths - 10], explain);
  const show = (t) => String(Number(t) / 10);
  return { ...q, answer: show(q.answer), choices: q.choices.map(show) };
}
function frac(prompt, n, d, wrongs, explain) {
  const answer = `${n}/${d}`;
  return { label: '算算看，答案是多少？', prompt: `${prompt} = ？`, big: true, review: `${prompt} = ？`,
    answer, choices: shuffle([answer, ...[...new Set(wrongs)].filter((w) => w !== answer).slice(0, 3)]), explain };
}

Kid.addGame({
  id: 'math-calc', subject: 'math', engine: 'quiz', icon: '⚡',
  title: '算術快手', desc: '看算式、選答案。每次的題目都不一樣，越算越快！',
  levels: {
    low: { about: '20 以內的加減', build: () => round(10, CALC.low) },
    mid: { about: '乘除、三位數加減', build: () => round(10, CALC.mid) },
    high: { about: '四則混合、小數、分數', build: () => round(10, CALC.high) },
  },
});

// ================================================================ 2. 比大小（選擇題：＞ ＝ ＜）
const SIGNS = ['＞', '＝', '＜'];
const sign = (l, r) => (l > r ? '＞' : l < r ? '＜' : '＝');
const cmp = (left, right, answer, explain) => ({
  label: '左邊和右邊，哪個大？選一個符號放進圓圈', compare: [String(left), String(right)],
  review: `${left} ○ ${right}`, choices: SIGNS, answer, explain,
});
const near = (n, spread) => Math.max(0, n + pick([-spread, -1, 0, 0, 1, spread]));
// 單位換算：[左, 右, 答案, 說明]
const UNITS = [
  ['1 公尺', '100 公分', '＝', '1 公尺 = 100 公分'], ['1 公里', '999 公尺', '＞', '1 公里 = 1000 公尺'],
  ['1 公斤', '1000 公克', '＝', '1 公斤 = 1000 公克'], ['2 小時', '100 分鐘', '＞', '2 小時 = 120 分鐘'],
  ['1 分鐘', '100 秒', '＜', '1 分鐘 = 60 秒'], ['3 公尺', '250 公分', '＞', '3 公尺 = 300 公分'],
  ['500 公克', '1 公斤', '＜', '1 公斤 = 1000 公克'], ['1 公升', '1000 毫升', '＝', '1 公升 = 1000 毫升'],
  ['半小時', '30 分鐘', '＝', '1 小時 = 60 分鐘，一半是 30 分鐘'], ['1 天', '20 小時', '＞', '1 天 = 24 小時'],
  ['90 公分', '1 公尺', '＜', '1 公尺 = 100 公分'], ['2 公斤', '1500 公克', '＞', '2 公斤 = 2000 公克'],
];
// 小數、分數、百分率：[左, 右, 答案, 說明]
const MIXED = [
  ['0.5', '1/2', '＝', '1/2 = 1 ÷ 2 = 0.5'], ['0.75', '3/4', '＝', '3/4 = 3 ÷ 4 = 0.75'],
  ['0.3', '1/3', '＜', '1/3 = 0.333…，比 0.3 大一點'], ['0.25', '1/4', '＝', '1/4 = 1 ÷ 4 = 0.25'],
  ['0.6', '2/3', '＜', '2/3 = 0.666…'], ['0.2', '1/5', '＝', '1/5 = 1 ÷ 5 = 0.2'],
  ['0.7', '3/5', '＞', '3/5 = 0.6'], ['0.9', '4/5', '＞', '4/5 = 0.8'],
  ['50%', '0.5', '＝', '50% = 50 ÷ 100 = 0.5'], ['25%', '0.3', '＜', '25% = 0.25'],
  ['80%', '3/4', '＞', '3/4 = 75%'], ['1.5', '3/2', '＝', '3/2 = 3 ÷ 2 = 1.5'],
];
const COMPARE = {
  low: [
    () => { const a = rand(1, 99), b = near(a, 10); return cmp(a, b, sign(a, b), a === b ? '兩邊一樣大' : '先比十位，十位一樣再比個位'); },
    () => { const a = rand(1, 9), b = rand(1, 9), n = near(a + b, 2);
      return cmp(`${a} + ${b}`, n, sign(a + b, n), `${a} + ${b} = ${a + b}`); },
    () => { const a = rand(8, 18), b = rand(1, 7), n = near(a - b, 2);
      return cmp(n, `${a} − ${b}`, sign(n, a - b), `${a} − ${b} = ${a - b}`); },
  ],
  mid: [
    () => { const a = rand(2, 9), b = rand(2, 9), n = near(a * b, 3);
      return cmp(`${a} × ${b}`, n, sign(a * b, n), `${a} × ${b} = ${a * b}`); },
    () => { const a = rand(2, 9), b = rand(2, 9), c = rand(2, 9), d = rand(2, 9);
      return cmp(`${a} × ${b}`, `${c} × ${d}`, sign(a * b, c * d), `${a} × ${b} = ${a * b}，${c} × ${d} = ${c * d}`); },
    () => { const a = rand(1000, 9999), b = near(a, pick([10, 100, 1000]));
      return cmp(a, b, sign(a, b), '從最大的位數（千位）開始，一位一位比'); },
    () => cmp(...pick(UNITS)),
    () => cmp(...pick(UNITS)),
  ],
  high: [
    () => { const b = rand(2, 9), d = rand(2, 9), a = rand(1, b - 1), c = rand(1, d - 1);
      return cmp(`${a}/${b}`, `${c}/${d}`, sign(a * d, c * b),
        b === d ? '分母一樣，分子大的比較大' : `通分：${a}/${b} = ${a * d}/${b * d}，${c}/${d} = ${c * b}/${b * d}`); },
    () => { const a = rand(11, 99), b = rand(1, 9);
      return cmp(a / 100, b / 10, sign(a, b * 10), `${b / 10} = ${(b / 10).toFixed(2)}，再一位一位比`); },
    () => cmp(...pick(MIXED)),
    () => cmp(...pick(MIXED)),
  ],
};

Kid.addGame({
  id: 'math-compare', subject: 'math', engine: 'quiz', icon: '⚖️',
  title: '比大小', desc: '左邊大？右邊大？還是一樣大？選出 ＞、＝、＜。',
  levels: {
    low: { about: '100 以內的數', build: () => round(10, COMPARE.low) },
    mid: { about: '乘法、四位數、單位', build: () => round(10, COMPARE.mid) },
    high: { about: '分數、小數、百分率', build: () => round(10, COMPARE.high) },
  },
});

// ================================================================ 3. 數字接龍（選擇題：找規律）
/** terms：一串數字；hide：要蓋住第幾個；rule：規律的說明 */
function seq(terms, hide, rule, offsets) {
  const answer = terms[hide];
  const prompt = terms.map((t, k) => (k === hide ? '？' : t)).join('、');
  return { label: '找出規律，「？」是多少？', prompt, big: true, review: prompt,
    answer: String(answer), choices: options(answer, [], offsets).map(String), explain: `規律：${rule}` };
}
const arithmetic = (start, step, n) => Array.from({ length: n }, (_, k) => start + step * k);
const PATTERN = {
  low: [
    () => { const step = pick([1, 2, 5, 10]); return seq(arithmetic(rand(1, 10) * (step > 2 ? step : 1), step, 5), 4, `每次多 ${step}`, [1, 2, step, step + 1]); },
    () => { const step = pick([1, 2]); return seq(arithmetic(rand(12, 20), -step, 5), 4, `每次少 ${step}`, [1, 2, 3]); },
    () => { const step = pick([2, 5, 10]); return seq(arithmetic(step, step, 5), rand(1, 3), `每次多 ${step}`, [1, 2, step]); },
  ],
  mid: [
    () => { const step = rand(3, 9); return seq(arithmetic(rand(1, 20), step, 6), pick([2, 3, 5]), `每次多 ${step}`, [1, 2, step, 10]); },
    () => { const step = rand(3, 9); return seq(arithmetic(rand(60, 99), -step, 6), pick([3, 5]), `每次少 ${step}`, [1, 2, step, 10]); },
    () => { const a = rand(1, 5); return seq(Array.from({ length: 6 }, (_, k) => a * 2 ** k), 5, '每次變成 2 倍', [a, 2, a * 8, 10]); },
    () => { const m = rand(6, 9); return seq(arithmetic(m, m, 6), pick([3, 4, 5]), `${m} 的乘法表（每次多 ${m}）`, [1, 2, m, 10]); },
  ],
  high: [
    () => { const a = rand(1, 3); return seq(Array.from({ length: 5 }, (_, k) => a * 3 ** k), 4, '每次變成 3 倍', [a * 9, 3, a * 27, 10]); },
    () => { const s = rand(1, 3); return seq(Array.from({ length: 6 }, (_, k) => (k + s) ** 2), 5, `平方數：${s}×${s}、${s + 1}×${s + 1}、${s + 2}×${s + 2}…`, [1, 2, 4, 10]); },
    () => { const t = [rand(1, 5)]; for (let k = 1; k < 6; k++) t.push(t[k - 1] + k); return seq(t, 5, '每次多加一點：+1、+2、+3、+4、+5', [1, 2, 3, 5]); },
    () => { const t = [rand(1, 3), rand(1, 4)]; for (let k = 2; k < 7; k++) t.push(t[k - 1] + t[k - 2]); return seq(t, 6, '前面兩個數相加，就是下一個數', [1, 2, 3, 5]); },
    () => { const a = pick([64, 96, 128, 160]); return seq(Array.from({ length: 5 }, (_, k) => a / 2 ** k), 4, '每次變成一半', [1, 2, 4, a / 8]); },
    () => { const p = rand(2, 4), q = rand(5, 9); const t = [rand(1, 9)]; for (let k = 1; k < 7; k++) t.push(t[k - 1] + (k % 2 ? p : q));
      return seq(t, 6, `輪流 +${p}、+${q}`, [1, p, q, q - p]); },
  ],
};

Kid.addGame({
  id: 'math-pattern', subject: 'math', engine: 'quiz', icon: '🧩',
  title: '數字接龍', desc: '數字排隊有規律！看出規律，找出不見的那個數字。',
  levels: {
    low: { about: '每次多幾、少幾', build: () => round(10, PATTERN.low) },
    mid: { about: '等差、倍數', build: () => round(10, PATTERN.mid) },
    high: { about: '平方、倍數、輪流加', build: () => round(10, PATTERN.high) },
  },
});
})();
