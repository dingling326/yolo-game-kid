// 數學的三個遊戲：都是「動手」的玩法（common/arcade.js、dart.js）。有攝影機時射飛鏢、連連看只看手掌，選邊站看身體；沒有攝影機就用滑鼠點。
// 題目是用亂數出的，所以每次玩都不一樣。
(() => {
'use strict';
const Kid = window.Kid;
const { rand, shuffle, pick } = Kid;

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
  return out;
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

// ================================================================ 1. 氣球射飛鏢（common/dart.js）
// 一題：{ prompt, answer, choices: 四顆氣球, explain, review }
const calc = (prompt, answer, wrongs, explain, offsets) => ({
  prompt: `${prompt} = ？`, review: `${prompt} = ？`,
  answer: String(answer), choices: options(answer, wrongs, offsets).map(String), explain,
});
function dec(prompt, tenths, explain) {                  // tenths：答案的十倍（整數），這樣算才不會有小數誤差
  const q = calc(prompt, tenths, [tenths * 10, tenths + 10, tenths - 10], explain);
  const show = (t) => String(Number(t) / 10);
  return { ...q, answer: show(q.answer), choices: q.choices.map(show) };
}
function frac(prompt, n, d, wrongs, explain) {
  const answer = `${n}/${d}`;
  return { prompt: `${prompt} = ？`, review: `${prompt} = ？`,
    answer, choices: shuffle([answer, ...[...new Set(wrongs)].filter((w) => w !== answer).slice(0, 3)]), explain };
}
// 分數 ↔ 小數：[分數, 小數]
const SAME = [['1/2', '0.5'], ['1/4', '0.25'], ['3/4', '0.75'], ['1/5', '0.2'], ['2/5', '0.4'], ['3/5', '0.6'], ['4/5', '0.8'], ['1/10', '0.1'], ['3/10', '0.3'], ['7/10', '0.7']];
function convert() {
  const [f, d] = pick(SAME);
  const back = Math.random() < 0.5;                      // 一半的題目反過來問
  const [from, to, k] = back ? [d, f, 0] : [f, d, 1];
  const wrongs = shuffle(SAME.filter((s) => s[k] !== to).map((s) => s[k])).slice(0, 3);
  return { prompt: `${from} = ？`, review: `${from} = ？（換成${back ? '分數' : '小數'}）`, answer: to, choices: shuffle([to, ...wrongs]),
    explain: `${f} = ${f.replace('/', ' ÷ ')} = ${d}` };
}
const CATCH = {
  low: [
    () => { const a = rand(1, 9), b = rand(1, 10 - a); return calc(`${a} + ${b}`, a + b, [a + b + 1, a + b - 1], '', [1, 2, 3]); },
    () => { const a = rand(2, 10), b = rand(1, a); return calc(`${a} − ${b}`, a - b, [a - b + 1, a - b - 1], '', [1, 2, 3]); },
  ],
  mid: [
    () => { const a = rand(2, 9), b = rand(2, 9); return calc(`${a} × ${b}`, a * b, [a * (b + 1), (a - 1) * b, a + b]); },
    () => { const a = rand(2, 9), b = rand(2, 9); return calc(`${a} × ${b}`, a * b, [a * (b - 1), (a + 1) * b, a * b + 10]); },
    () => { const a = rand(11, 19), b = rand(2, 5); return calc(`${a} × ${b}`, a * b, [a * b + b, a * b - b, a * b + 10], `${a} × ${b} = 10 × ${b} + ${a - 10} × ${b}`); },
  ],
  high: [
    () => { const a = rand(11, 59), b = rand(11, 59); return dec(`${a / 10} + ${b / 10}`, a + b, '小數點對齊再相加'); },
    () => { const a = rand(40, 99), b = rand(11, 39); return dec(`${a / 10} − ${b / 10}`, a - b, '小數點對齊再相減'); },
    () => { const a = rand(2, 9), b = rand(2, 9); return dec(`0.${a} × ${b}`, a * b, `${a} × ${b} = ${a * b}，再把小數點放回去`); },
    () => { const d = pick([5, 7, 9, 11]); const a = rand(1, d - 2), b = rand(1, d - 1 - a);
      return frac(`${a}/${d} + ${b}/${d}`, a + b, d, [`${a + b}/${d * 2}`, `${a + b + 1}/${d}`, `${Math.abs(a - b) || a + b + 2}/${d}`], '分母一樣：分母不變，分子相加'); },
    () => { const d = pick([5, 7, 9, 11]); const a = rand(2, d - 1), b = rand(1, a - 1);
      return frac(`${a}/${d} − ${b}/${d}`, a - b, d, [`${a + b}/${d}`, `${a - b + 1}/${d}`, `${a - b}/${d * 2}`], '分母一樣：分母不變，分子相減'); },
    convert,
    convert,
  ],
};

Kid.addGame({
  id: 'math-catch', subject: 'math', engine: 'dart', icon: '🎯',
  title: '氣球射飛鏢', desc: '把手舉高，手就變成飛鏢！對準正確答案的氣球，往下一揮射出去。',
  levels: {
    low: { about: '10 以內的加減', build: () => ({ title: '氣球射飛鏢・低年級', time: 25, questions: round(8, CATCH.low) }) },
    mid: { about: '乘法', build: () => ({ title: '氣球射飛鏢・中年級', time: 25, questions: round(8, CATCH.mid) }) },
    high: { about: '分數與小數', build: () => ({ title: '氣球射飛鏢・高年級', time: 30, questions: round(8, CATCH.high) }) },
  },
});

// ================================================================ 2. 左右選邊站（sides）
// 一題：{ label, prompt, left, right, answer: 'left'｜'right', explain, review }
const YES = '⭕ 對', NO = '❌ 錯';
/** 哪一邊比較大：l、r 是畫面上的字，lv、rv 是它們的值（不能一樣大） */
const bigger = (l, r, lv, rv, explain) => ({
  label: '比大小', prompt: '哪一邊比較大？', left: String(l), right: String(r), answer: lv > rv ? 'left' : 'right',
  explain, review: `${l} 和 ${r}，哪一個大？`,
});
/** 這句話對不對：對站左邊、錯站右邊 */
const truth = (text, ok, explain) => ({
  label: '判斷對錯', prompt: text, left: YES, right: NO, answer: ok ? 'left' : 'right', explain, review: `${text}　對還是錯？`,
});
/** 單數站左邊、雙數站右邊。shown 是畫面上的字（數字或算式），n 是它的值 */
const oddEven = (shown, n) => ({
  label: '單數還是雙數', prompt: `${shown} 是單數還是雙數？`, left: '單數', right: '雙數', answer: n % 2 ? 'left' : 'right',
  explain: `${shown === String(n) ? '' : `${shown} = ${n}，`}個位數是 ${n % 10}，是${n % 2 ? '單' : '雙'}數（個位是 1、3、5、7、9 是單數）`,
  review: `${shown} 是單數還是雙數？`,
});
const other = (n, spreads) => { const o = n + pick(spreads) * pick([1, -1]); return o > 0 ? o : n + 1; };

// 單位：[左, 右, 哪邊大（＝是一樣大）, 說明]
const UNITS = [
  ['1 公尺', '100 公分', '＝', '1 公尺 = 100 公分'], ['1 公里', '999 公尺', '＞', '1 公里 = 1000 公尺'],
  ['1 公斤', '1000 公克', '＝', '1 公斤 = 1000 公克'], ['2 小時', '100 分鐘', '＞', '2 小時 = 120 分鐘'],
  ['1 分鐘', '100 秒', '＜', '1 分鐘 = 60 秒'], ['3 公尺', '250 公分', '＞', '3 公尺 = 300 公分'],
  ['500 公克', '1 公斤', '＜', '1 公斤 = 1000 公克'], ['1 公升', '1000 毫升', '＝', '1 公升 = 1000 毫升'],
  ['半小時', '30 分鐘', '＝', '1 小時 = 60 分鐘，一半是 30 分鐘'], ['1 天', '20 小時', '＞', '1 天 = 24 小時'],
  ['90 公分', '1 公尺', '＜', '1 公尺 = 100 公分'], ['2 公斤', '1500 公克', '＞', '2 公斤 = 2000 公克'],
];
// 小數、分數、百分率：[左, 右, 哪邊大, 說明]
const MIXED = [
  ['0.5', '1/2', '＝', '1/2 = 1 ÷ 2 = 0.5'], ['0.75', '3/4', '＝', '3/4 = 3 ÷ 4 = 0.75'],
  ['0.3', '1/3', '＜', '1/3 = 0.333…，比 0.3 大一點'], ['0.25', '1/4', '＝', '1/4 = 1 ÷ 4 = 0.25'],
  ['0.6', '2/3', '＜', '2/3 = 0.666…'], ['0.2', '1/5', '＝', '1/5 = 1 ÷ 5 = 0.2'],
  ['0.7', '3/5', '＞', '3/5 = 0.6'], ['0.9', '4/5', '＞', '4/5 = 0.8'],
  ['50%', '0.5', '＝', '50% = 50 ÷ 100 = 0.5'], ['25%', '0.3', '＜', '25% = 0.25'],
  ['80%', '3/4', '＞', '3/4 = 75%'], ['1.5', '3/2', '＝', '3/2 = 3 ÷ 2 = 1.5'],
];
/** 上面兩張表的一列：不一樣大就問「哪邊大」，一樣大就問「相等，對不對」 */
function fromTable(table) {
  const [l, r, s, explain] = pick(table);
  if (s === '＝') return truth(`${l} = ${r}`, true, explain);
  return Math.random() < 0.7 ? bigger(l, r, s === '＞' ? 1 : 0, s === '＞' ? 0 : 1, explain) : truth(`${l} = ${r}`, false, explain);
}

const SIDES = {
  low: [
    () => { const a = rand(1, 99), b = other(a, [1, 2, 9, 10, 11]); return bigger(a, b, a, b, '先比十位，十位一樣再比個位'); },
    () => { const a = rand(1, 9), b = rand(1, 9), n = other(a + b, [1, 2]);
      const flip = Math.random() < 0.5;
      return flip ? bigger(n, `${a} + ${b}`, n, a + b, `${a} + ${b} = ${a + b}`) : bigger(`${a} + ${b}`, n, a + b, n, `${a} + ${b} = ${a + b}`); },
    () => { const n = rand(1, 20); return oddEven(String(n), n); },
    () => { const n = rand(11, 99); return oddEven(String(n), n); },
    () => { const a = rand(1, 9), b = rand(1, 9), ok = Math.random() < 0.5, n = ok ? a + b : other(a + b, [1, 2]);
      return truth(`${a} + ${b} = ${n}`, ok, `${a} + ${b} = ${a + b}`); },
  ],
  mid: [
    () => { const a = rand(2, 9), b = rand(2, 9), ok = Math.random() < 0.5, n = ok ? a * b : pick([a * (b + 1), (a + 1) * b, a * b + 1, a * b - 1]);
      return truth(`${a} × ${b} = ${n}`, ok, `${a} × ${b} = ${a * b}`); },
    () => { const a = rand(2, 9), b = rand(2, 9); let c = rand(2, 9), d = rand(2, 9);
      if (a * b === c * d) { c = a; d = b === 9 ? 8 : b + 1; }
      return bigger(`${a} × ${b}`, `${c} × ${d}`, a * b, c * d, `${a} × ${b} = ${a * b}，${c} × ${d} = ${c * d}`); },
    () => { const a = rand(2, 9), b = rand(2, 9); return oddEven(`${a} × ${b}`, a * b); },
    () => { const a = rand(11, 49), b = rand(11, 49); return oddEven(`${a} + ${b}`, a + b); },
    () => { const a = rand(1000, 9999), b = other(a, [1, 10, 100, 1000]); return bigger(a, b, a, b, '從最大的位數（千位）開始，一位一位比'); },
    () => fromTable(UNITS),
    () => fromTable(UNITS),
  ],
  high: [
    () => { const b = rand(2, 9), d = rand(2, 9), a = rand(1, b - 1); let c = rand(1, d - 1);
      if (a * d === c * b) c = c > 1 ? c - 1 : c + 1;
      return bigger(`${a}/${b}`, `${c}/${d}`, a * d, c * b,
        b === d ? '分母一樣，分子大的比較大' : `通分：${a}/${b} = ${a * d}/${b * d}，${c}/${d} = ${c * b}/${b * d}`); },
    () => { const a = rand(11, 99); let b = rand(1, 9);
      if (a === b * 10) b = b === 9 ? 8 : b + 1;
      return bigger(a / 100, b / 10, a, b * 10, `${b / 10} = ${(b / 10).toFixed(2)}，再一位一位比`); },
    () => { const a = rand(1, 8), b = rand(1, 9 - a), ok = Math.random() < 0.5;
      return truth(`0.${a} + 0.${b} = ${ok ? (a + b) / 10 : (a + b) / 100}`, ok, `0.${a} + 0.${b} = ${(a + b) / 10}（小數點要對齊）`); },
    () => { const m = pick([3, 4, 6, 9]), k = rand(4, 15), ok = Math.random() < 0.5, n = m * k + (ok ? 0 : pick([1, 2]));
      return { label: '倍數', prompt: `${n} 是 ${m} 的倍數嗎？`, left: '⭕ 是', right: '❌ 不是', answer: ok ? 'left' : 'right',
        explain: ok ? `${m} × ${k} = ${n}` : `${m} × ${k} = ${m * k}，${n} 除以 ${m} 會有餘數`, review: `${n} 是 ${m} 的倍數嗎？` }; },
    () => fromTable(MIXED),
    () => fromTable(MIXED),
  ],
};

Kid.addGame({
  id: 'math-sides', subject: 'math', engine: 'sides', icon: '↔️',
  title: '左右選邊站', desc: '畫面分成左右兩邊。看完題目，身體往左或往右移動，站到答案的那一邊！',
  levels: {
    low: { about: '比大小、單雙數', build: () => ({ title: '左右選邊站・低年級', questions: round(10, SIDES.low) }) },
    mid: { about: '乘法對錯、比大小、單位', build: () => ({ title: '左右選邊站・中年級', questions: round(10, SIDES.mid) }) },
    high: { about: '分數、小數、倍數', build: () => ({ title: '左右選邊站・高年級', questions: round(10, SIDES.high) }) },
  },
});

// ================================================================ 3. 數字連連看（connect）
// 一關：{ label, seq: 照順序要碰的數字, extras: 多出來的干擾數字, rule }
const steps = (start, step, n) => Array.from({ length: n }, (_, k) => start + step * k);
/** 兩個「很像但不在規律裡」的數字 */
function decoys(seq) {
  const out = [];
  for (const n of shuffle(seq.flatMap((t) => [t + 1, t - 1, t + 2]))) {
    if (n > 0 && !seq.includes(n) && !out.includes(n)) out.push(n);
    if (out.length === 2) break;
  }
  return out;
}
const count = (start, n) => ({ label: `從 ${start} 開始，照順序一個一個碰`, seq: steps(start, 1, n), rule: '每次多 1' });
const add = (start, step, n, hard) => { const seq = steps(start, step, n);
  return { label: `從 ${start} 開始，每次加 ${step}`, seq, extras: hard ? decoys(seq) : [], rule: `每次加 ${step}` }; };
const sub = (start, step, n, hard) => { const seq = steps(start, -step, n);
  return { label: `從 ${start} 開始，每次減 ${step}`, seq, extras: hard ? decoys(seq) : [], rule: `每次減 ${step}` }; };
function double(start, n) {
  const seq = Array.from({ length: n }, (_, k) => start * 2 ** k);
  return { label: `從 ${start} 開始，每次變成 2 倍`, seq, extras: decoys(seq), rule: '每次變成 2 倍' };
}

Kid.addGame({
  id: 'math-connect', subject: 'math', engine: 'connect', icon: '🔗',
  title: '數字連連看', desc: '畫面上散著數字泡泡。照順序（或照規律）用手一個一個碰，把它們連起來！',
  levels: {
    low: { about: '1→2→3 照順序', build: () => ({ title: '數字連連看・低年級',
      boards: [count(1, 6), count(1, 8), count(rand(3, 12), 8)] }) },
    mid: { about: '每次加 3 這種規律', build: () => ({ title: '數字連連看・中年級',
      boards: [add(rand(1, 9), 3, 6), add(rand(1, 9), pick([2, 4, 5]), 7), sub(rand(30, 40), pick([2, 3]), 7)] }) },
    high: { about: '加、減、倍數，還有干擾的數字', build: () => ({ title: '數字連連看・高年級',
      boards: [add(rand(2, 9), pick([6, 7, 8, 9]), 7, true), double(rand(1, 3), 6), sub(rand(80, 99), pick([6, 7, 8, 9]), 7, true)] }) },
  },
});
})();
