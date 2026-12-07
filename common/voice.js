// voice.js：用說的。麥克風一直聽，小朋友說完一句話，就送到辨識服務 server/ 變成文字
// （POST /api/asr，用 Whisper，在這台電腦上跑，聲音不會傳到網路上）。
//
//   Kid.voice.start() / stop()          開始聽／不聽了（chat.js 的夥伴開關會呼叫，遊戲不用管）
//   Kid.voice.command(['提示'], fn)     加一個指令：整句話差不多就是這個詞才算（「我開始學游泳」不會按到「開始」）
//   Kid.voice.wake(['機器人'], fn)      一句話用這個詞「開頭」，整句交給 fn(後面的話, 原句)，比指令還先比對（robot.js 用）
//   Kid.voice.expect(fn, 15000)         剛問了問題：接下來 15 秒內的下一句話先給 fn（fn 回傳 false 就照平常處理）
//   Kid.voice.fallback(fn)              不是指令的話交給 fn（chat.js：跟夥伴聊天）
//   Kid.voice.words(['蘋果', '香蕉'])   告訴辨識「可能會聽到這些詞」，會準很多
//
// 電腦自己在唸（Kid.speak）或發出音效的時候不聽，才不會聽到自己的聲音。
(() => {
'use strict';
const Kid = window.Kid;
const API = `http://${Kid.pose.host}`;

const SAMPLE_RATE = 16000;
const START_FRAMES = 2;          // 連續幾格（每格約 85 毫秒）比雜音大聲，才算開始說話
const END_SILENCE_MS = 800;      // 安靜多久算說完一句
const MAX_MS = 8000;             // 一句最長 8 秒
const MIN_MS = 300;              // 短於 0.3 秒不算（咳嗽、碰到桌子）
const PREROLL_MS = 300;          // 往前多留一點，第一個字才不會被切掉
const AFTER_SPEAK_MS = 600;      // 電腦唸完之後等一下才開始聽

const norm = (s) => (s || '').toLowerCase().replace(/[\s，。！？、,.!?「」"'：:；;~～-]/g, '');

const state = {
  on: false,
  mode: 'off',         // off／listening（聽）／hearing（有人在說）／thinking（辨識中）／error
  extraWords: [],
  wakes: [],
  expect: null,        // { fn, until }：剛問了問題，下一句先給 fn
  commands: [],
  fallback: null,
  onMode: null,
};
let quietUntil = 0;    // 這個時間之前不聽（電腦在唸、在發音效）

function setMode(mode, detail = '') {
  state.mode = mode;
  state.onMode?.(mode, detail);
}

// 音效（答對的叮咚、過關的音樂）也會被麥克風聽到：響的時候先不聽
const play = Kid.sound.play;
Kid.sound.play = (name) => {
  if (Kid.sound.on) quietUntil = Math.max(quietUntil, performance.now() + 900);
  play(name);
};
const talking = () => { try { return !!window.speechSynthesis?.speaking; } catch (e) { return false; } };

// ---------------------------------------------------------------- 錄音＋判斷有沒有人在說話
let ctx = null;
let stream = null;
let proc = null;

async function startMic() {
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const src = ctx.createMediaStreamSource(stream);
  proc = ctx.createScriptProcessor(4096, 1, 1);
  const frameMs = (4096 / ctx.sampleRate) * 1000;
  const preFrames = Math.ceil(PREROLL_MS / frameMs);
  let noise = 0.005;           // 背景雜音的音量（會自己慢慢調整）
  let loud = 0;
  let speaking = false;
  let silentMs = 0;
  let chunks = [];
  let needQuietMs = 0;         // 剛恢復聽：要先安靜一下才開始收，避免只收到半句話
  const pre = [];

  proc.onaudioprocess = (e) => {
    const data = new Float32Array(e.inputBuffer.getChannelData(0));
    const now = performance.now();
    if (talking()) quietUntil = Math.max(quietUntil, now + AFTER_SPEAK_MS);
    if (!state.on || state.mode === 'thinking' || now < quietUntil) {
      if (speaking) setMode('listening');
      speaking = false; chunks = []; loud = 0;
      needQuietMs = 300;
      return;
    }
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / data.length);
    const threshold = Math.max(noise * 3, 0.012);

    if (needQuietMs > 0) {
      needQuietMs = rms < threshold ? needQuietMs - frameMs : 300;
      return;
    }
    if (!speaking) {
      pre.push(data);
      if (pre.length > preFrames) pre.shift();
      if (rms > threshold) {
        if (++loud >= START_FRAMES) {
          speaking = true; silentMs = 0; chunks = [...pre]; setMode('hearing');
        }
      } else {
        loud = 0;
        noise = 0.95 * noise + 0.05 * rms;    // 沒人說話時，學習背景雜音有多大
      }
      return;
    }
    chunks.push(data);
    silentMs = rms > threshold * 0.7 ? 0 : silentMs + frameMs;
    const totalMs = chunks.length * frameMs;
    if (silentMs >= END_SILENCE_MS || totalMs >= MAX_MS) {
      speaking = false; loud = 0;
      const speechMs = totalMs - silentMs;
      const audio = chunks; chunks = [];
      if (speechMs >= MIN_MS) recognise(audio, ctx.sampleRate);
      else setMode('listening');
    }
  };
  src.connect(proc);
  proc.connect(ctx.destination);              // ScriptProcessor 要接到輸出才會跑（輸出是靜音）
}

function stopMic() {
  try { proc?.disconnect(); } catch (e) { /* 沒關係 */ }
  stream?.getTracks().forEach((t) => t.stop());
  try { ctx?.close(); } catch (e) { /* 沒關係 */ }
  proc = stream = ctx = null;
}

// ---------------------------------------------------------------- 送去辨識
function toWav(chunks, rate) {
  const len = chunks.reduce((n, c) => n + c.length, 0);
  const all = new Float32Array(len);
  let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  const ratio = rate / SAMPLE_RATE;            // 降到 16 kHz：每 ratio 個取平均
  const n = Math.floor(len / ratio);
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio), b = Math.min(len, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += all[j];
    const v = Math.max(-1, Math.min(1, s / Math.max(1, b - a)));
    pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  const buf = new ArrayBuffer(44 + pcm.byteLength);
  const dv = new DataView(buf);
  const str = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + pcm.byteLength, true); str(8, 'WAVE');
  str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, SAMPLE_RATE, true); dv.setUint32(28, SAMPLE_RATE * 2, true);
  dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, pcm.byteLength, true);
  new Int16Array(buf, 44).set(pcm);
  return new Blob([buf], { type: 'audio/wav' });
}

function vocabulary() {
  const words = new Set(state.extraWords);
  for (const w of state.wakes) words.add(w.words[0]);
  for (const c of state.commands) for (const p of c.phrases.slice(0, 2)) words.add(p);
  return [...words].join('、').slice(0, 280);
}

async function recognise(chunks, rate) {
  setMode('thinking');
  const again = () => setTimeout(() => { if (state.on && state.mode === 'error') setMode('listening'); }, 3000);
  try {
    const res = await fetch(`${API}/api/asr?prompt=${encodeURIComponent(vocabulary())}`, {
      method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: toWav(chunks, rate),
    });
    const out = await res.json();
    if (!state.on) { setMode('off'); return; }      // 辨識的時候已經關掉了
    if (!out.ok) { setMode('error', out.error); again(); return; }
    setMode('listening');
    if (out.text) handle(out.text);
  } catch (e) {
    if (!state.on) return;
    setMode('error', '連不到辨識服務');
    again();
  }
}

/** 先看是不是在叫誰（「機器人，開答案接球」），再比對指令（整句話差不多就是指令才算），都不是就交給 fallback */
function handle(text) {
  const t = norm(text);
  for (const w of state.wakes) {
    // 叫的詞要在句子最前面（前面最多多一個字，例如「嗨機器人」「小機器人」）
    const word = w.words.map(norm).find((x) => { const i = t.indexOf(x); return i >= 0 && i <= 1; });
    if (word) { state.expect = null; if (w.run(t.slice(t.indexOf(word) + word.length), text) !== false) return true; }
  }
  const e = state.expect;
  state.expect = null;
  if (e && performance.now() < e.until && e.fn(t, text) !== false) return true;
  const hit = (p) => t.length <= norm(p).length + 2 && t.includes(norm(p));
  for (const c of state.commands) {
    if (c.phrases.some(hit) && c.run(text) !== false) return true;
  }
  return state.fallback ? !!state.fallback(text) : false;
}

// ---------------------------------------------------------------- 給別的檔案用的
let started = false;
const startedFns = [];
function fireStarted() {
  if (started) return;
  started = true;
  for (const fn of startedFns.splice(0)) { try { fn(); } catch (e) { /* 沒關係 */ } }
}

Kid.voice = {
  /** 開始聽。回傳錯誤訊息（文字），成功回傳空字串 */
  async start() {
    if (state.on) return '';
    state.on = true;
    setMode('listening');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no mic api');
      if (!ctx) await startMic();
      else await ctx.resume();
    } catch (e) {
      state.on = false;
      stopMic();
      const why = e.name === 'NotAllowedError' ? '瀏覽器沒有允許使用麥克風' : '找不到麥克風';
      setMode('error', why);
      return why;
    }
    if (!state.on) { stopMic(); return ''; }          // 等麥克風的時候已經關掉了
    if (ctx.state === 'running') { fireStarted(); return ''; }
    // 瀏覽器規定：點過畫面之前不能開聲音。等第一次點畫面（任何地方）再開
    setMode('off', '點一下畫面任何地方，就會開始聽');
    const go = () => ctx?.resume().then(() => { if (state.on) { setMode('listening'); fireStarted(); } });
    window.addEventListener('pointerdown', go, { once: true, capture: true });
    window.addEventListener('keydown', go, { once: true, capture: true });
    return '';
  },
  stop() {
    state.on = false;
    stopMic();
    setMode('off');
  },
  /** 麥克風真的開始收音的時候呼叫 fn（已經開始了就馬上呼叫） */
  onStarted(fn) { if (started) fn(); else startedFns.push(fn); },
  /** 狀態變了就呼叫 fn(mode, 說明) */
  onMode(fn) { state.onMode = fn; },
  words(list) { state.extraWords = [...list]; },
  command(phrases, run) { state.commands.push({ phrases, run }); },
  wake(words, run) { state.wakes.push({ words, run }); },
  expect(fn, ms = 15000) { state.expect = fn ? { fn, until: performance.now() + ms } : null; },
  /** 把文字變成好比對的樣子（去掉空白、標點、轉小寫） */
  norm,
  fallback(fn) { state.fallback = fn; },
  /** 把一句文字當成「聽到的話」處理（打字的時候用） */
  handle,
  get listening() { return state.on; },
  get mode() { return state.mode; },
};
})();
