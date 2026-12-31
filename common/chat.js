// chat.js：會說話的夥伴「熊熊」（從 yolo-game-kit 的「小寶」改成陪小朋友的版本）。
//
//   · 辨識服務有開的話，網頁一打開熊熊就出現在右下角、開始聽（瀏覽器規定要先點過畫面，點任何地方就開始）
//   · 小朋友說的話先比對指令（「數學」「回首頁」「再玩一次」…）；不是指令，就是在跟熊熊聊天
//   · 熊熊也是機器人（robot.js）：「熊熊，開氣球射飛鏢」「我想玩低年級的連連看」就幫你開遊戲，
//     會點頭、揮手、鞠躬；接上真的機器人（config.json 的 robot.mode: platform）時，熊熊說的話由機器人說
//     叫熊熊也可以叫「機器人」
//   · 熊熊一律稱呼使用者「小朋友」；玩遊戲答題的時候只給提示，不直接說答案
//   · 「熊熊安靜一下」就不回話；說「熊熊」再叫醒他。右上角的「🐻 熊熊」按鈕可以整個關掉（麥克風也會關）
//   · 只有在首頁，小朋友一陣子沒說話時熊熊才會主動問一句（玩遊戲時不打擾）
//   · 小朋友提到身體不舒服、被欺負、很害怕：畫面最上面出現「請老師或家長注意」
//
// 想換名字：改下面的 NAME、WAKE（叫他的時候可能被聽成的字）、FACE 就好。
// 伺服器：server/ 的 POST /api/chat（"audience": "kid"）。聲音在這台電腦辨識，對話不會存檔。
(() => {
'use strict';
const Kid = window.Kid;
const { el } = Kid;
const API = `http://${Kid.pose.host}`;

const NAME = '熊熊';
const WAKE = ['熊熊', '小熊', '熊熊熊熊', '雄雄', '熊'];
const CALL = ['熊熊', '小熊', '雄雄', '機器人', '機械人', '雞器人'];   // 一句話用這些開頭＝在叫熊熊做事（「熊熊，開氣球射飛鏢」）
const FACE = '🐻';
const USER = '小朋友';         // 怎麼稱呼使用者

const SILENCE_MS = 60000;      // 在首頁這麼久沒說話，熊熊就問一句
const MAX_NUDGES = 2;          // 每次回到首頁最多主動問幾次
const MAX_LOG = 12;
const TOPICS = ['最喜歡的動物', '今天在學校好玩的事', '最喜歡吃的東西', '喜歡的卡通或故事', '長大以後想做什麼', '最喜歡的遊戲',
  '最好的朋友', '假日想去哪裡玩', '最喜歡的科目', '如果有一種超能力', '想養什麼寵物', '喜歡的運動'];

const st = {
  on: false, hasVoice: false, busy: false, history: [], log: [], pending: [], lastReply: '', muted: false, greeted: false,
  lastActivity: 0, nudges: 0, speakUntil: 0, lastTopic: null, ui: null, wired: false,
};

// ---------------------------------------------------------------- 現在在哪一頁（告訴熊熊）
const route = () => location.hash.replace(/^#\/?/, '').split('/');
const atHome = () => !['s', 'g'].includes(route()[0]);
function pageText() {
  const [kind, a, b] = route();
  if (kind === 's') {
    const s = Kid.SUBJECTS.find((x) => x.id === a);
    if (s) return `${s.name}的遊戲選單，還沒開始玩`;
  }
  if (kind === 'g') {
    const g = Kid.games.find((x) => x.id === a);
    const s = g && Kid.SUBJECTS.find((x) => x.id === g.subject);
    const lv = g && Kid.levelsOf(g.subject).find((l) => l.id === b);
    if (g && s) return `正在玩${s.name}遊戲「${g.title}」${lv ? lv.name : ''}（${g.levels[b]?.about || g.desc}）`;
  }
  return '首頁，可以選國語、英文、數學、體育';
}

// ---------------------------------------------------------------- 畫面
function buildUi() {
  const status = el('span', { class: 'buddy-status', text: NAME });
  const toggle = el('span', { class: 'buddy-toggle', text: '展開' });
  const badge = el('i', { class: 'buddy-badge' });                 // 表情（機器人功能）
  const head = el('button', { class: 'buddy-head', type: 'button', 'aria-expanded': 'false' },
    el('span', { class: 'buddy-face' }, el('span', { class: 'buddy-emoji', text: FACE }), badge,
      el('i', { class: 'buddy-hand', text: '👋' })), status, toggle);
  const say = el('div', { class: 'buddy-say' });
  // 熊熊說的話可以收起來（記在這台電腦）；收起來時有新的話，按鈕會亮一個小點
  const sayToggle = el('button', { class: 'buddy-say-toggle', type: 'button', onclick: () => foldSay(!panel.classList.contains('say-folded')) });
  const sayBox = el('div', { class: 'buddy-saybox' }, say, sayToggle);
  const log = el('div', { class: 'buddy-log' });
  const muteBtn = el('button', { type: 'button', text: `${NAME}安靜`, onclick: () => setMuted(!st.muted, true) });
  const text = el('input', { type: 'text', maxlength: '200', placeholder: '也可以用打字的', 'aria-label': `打字跟${NAME}說話` });
  const send = () => {
    const t = text.value.trim();
    if (!t) return;
    text.value = '';
    if (st.muted) setMuted(false);
    if (!Kid.voice.handle(t)) ask(t);          // 打「數學」「回首頁」也可以
  };
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  const error = el('p', { class: 'buddy-error', hidden: true });
  const robotNote = el('p', { class: 'buddy-note' });
  const body = el('div', { class: 'buddy-body' },
    log,
    el('div', { class: 'buddy-actions' },
      el('button', { type: 'button', text: '換個話題', onclick: () => changeTopic() }),
      el('button', { type: 'button', text: '再說一次', onclick: () => { if (st.lastReply) speak(st.lastReply); } }),
      muteBtn),
    el('div', { class: 'buddy-type' }, text, el('button', { type: 'button', text: '送出', onclick: send })),
    error,
    el('p', { class: 'buddy-note', text: `說「${NAME}，開氣球射飛鏢」${NAME}就幫你打開遊戲。說「${NAME}安靜一下」${NAME}就不回話，說「${NAME}」再叫醒他。聲音在這台電腦辨識，對話不會存檔。` }),
    robotNote,
    el('button', { class: 'buddy-clear', type: 'button', text: '清除這次的對話',
      onclick: () => { st.history = []; st.log = []; st.lastReply = ''; renderLog(); greet(); } }));
  const panel = el('section', { class: 'buddy-panel', 'aria-label': NAME, hidden: true },
    head, sayBox, body);      // 選遊戲用說的（或打字）：「熊熊，開氣球射飛鏢」
  const expand = (open) => {
    panel.classList.toggle('expanded', open);
    head.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '收起' : '展開';
    if (open) renderLog();
  };
  head.onclick = () => expand(!panel.classList.contains('expanded'));
  function foldSay(folded) {
    panel.classList.toggle('say-folded', folded);
    sayToggle.setAttribute('aria-expanded', String(!folded));
    sayToggle.textContent = folded ? `💬 看${NAME}說的話` : '︿ 收起';
    if (!folded) sayToggle.classList.remove('new');
    Kid.store.set('buddySayFolded', folded);
  }
  foldSay(Kid.store.get('buddySayFolded', false));

  const alertText = el('span');
  const alert = el('div', { class: 'buddy-alert', hidden: true },
    el('div', {}, el('b', { text: '請老師或家長注意' }), alertText),
    el('button', { type: 'button', text: '知道了', onclick: () => { alert.hidden = true; } }));

  document.body.append(panel, alert);
  return { panel, alert, alertText, status, say, sayToggle, log, muteBtn, error, badge, robotNote,
    // 熊熊開遊戲時把視窗收起來，畫面才看得到；但小朋友是用打字的（游標在輸入框），就留著讓他接著打年級
    closeMenu: () => { if (!panel.contains(document.activeElement)) expand(false); } };
}

function setMode(mode, status) {
  st.ui.panel.dataset.mode = mode;          // listening／hearing／thinking／speaking／muted：熊熊的臉跟著變
  if (status !== undefined) st.ui.status.textContent = status;
}
function idleStatus() {
  if (st.muted) return `${NAME}安靜中（說「${NAME}」叫我）`;
  return st.hasVoice ? `${NAME}在聽，想說什麼都可以` : `${NAME}（點這裡展開，用打字的）`;
}
const idle = () => setMode(st.muted ? 'muted' : 'listening', idleStatus());

function addLog(kind, text) {
  st.log.push({ kind, text });
  st.log = st.log.slice(-MAX_LOG);
  renderLog();
}
function renderLog() {
  st.ui.log.replaceChildren(...st.log.map((m) => el('div', { class: `buddy-msg ${m.kind}`, text: m.text })));
  st.ui.log.scrollTop = st.ui.log.scrollHeight;
}

function showError(text) {
  st.ui.error.textContent = text;
  st.ui.error.hidden = !text;
}

function setMuted(on, announce = false) {
  st.muted = on;
  st.ui.muteBtn.textContent = on ? `叫醒${NAME}` : `${NAME}安靜`;
  idle();
  if (announce) speak(on ? `好，我先安靜，要聊天再叫我「${NAME}」喔。` : `我在這裡！${USER}想說什麼都可以跟我說。`);
}

// ---------------------------------------------------------------- 說話（用瀏覽器內建的語音；關掉右上角的聲音就只顯示文字）
function speak(text) {
  st.ui.say.textContent = text;
  if (st.ui.panel.classList.contains('say-folded')) st.ui.sayToggle.classList.add('new');      // 收起來了：提醒有新的話
  st.speakUntil = performance.now() + 1500;
  setMode('speaking', NAME);
  Kid.robot.say(text, /[一-鿿]/.test(text) ? 'zh-TW' : 'en-US');     // 接著真的機器人就由機器人說
}

/** 熊熊（機器人功能）自己說的話：顯示、記進對話紀錄、唸出來 */
function sayLine(text) {
  if (!st.on) return;
  if (st.muted) setMuted(false);
  st.history.push({ role: 'assistant', content: text });
  st.history = st.history.slice(-30);
  st.lastReply = text;
  st.lastActivity = performance.now();
  addLog('bot', text);
  speak(text);
}

// ---------------------------------------------------------------- 問辨識服務（本機模型或 Claude）
async function ask(text, { hidden = false, logged = false } = {}) {
  text = text.trim();
  if (!text || !st.on) return;
  if (st.busy) { if (!hidden) { st.pending.push(text); addLog('user', text); } return; }
  st.busy = true;
  if (!hidden) st.nudges = 0;
  if (!hidden && !logged) addLog('user', text);
  st.history.push({ role: 'user', content: text });
  st.history = st.history.slice(-30);
  st.lastActivity = performance.now();
  setMode('thinking', `${NAME}想一想…`);
  let out;
  try {
    const res = await fetch(`${API}/api/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: st.history, page: pageText(), audience: 'kid', bot: NAME }),
    });
    out = await res.json();
  } catch (e) {
    out = { ok: false, error: '連不到辨識服務（按 F5 啟動了嗎？）' };
  }
  st.busy = false;
  if (!st.on) return;                         // 等回答的時候已經關掉了
  if (!out.ok) {
    st.history.pop();                         // 沒得到回答：從紀錄拿掉，下次重新送
    showError(`聊天出問題：${out.error}`);
    addLog('note', `（${NAME}沒有回答）`);
    speak('我現在有點問題，請老師或爸爸媽媽幫我看一下。');
    return;
  }
  showError('');
  st.history.push({ role: 'assistant', content: out.reply });
  st.lastReply = out.reply;
  addLog('bot', out.reply);
  speak(out.reply);
  if (out.alert) {
    st.ui.alertText.textContent = out.alert_reason || `${USER}剛剛說的話可能需要關心一下`;
    st.ui.alert.hidden = false;
  }
  if (st.pending.length) {                    // 等回答時又說了話：接著送（已經顯示過了）
    const more = st.pending.join('，');
    st.pending = [];
    setTimeout(() => ask(more, { logged: true }), 300);
  }
}

// ---------------------------------------------------------------- 打招呼、換話題
function greet() {
  st.greeted = true;
  const hello = `${USER}你好！我是${NAME}。想玩什麼遊戲跟我說，我幫你打開；想聊天也可以喔。`;
  st.history.push({ role: 'assistant', content: hello });
  st.lastReply = hello;
  addLog('bot', hello);
  Kid.robot.gesture('gesture.wave', 'happy');
  speak(hello);
}

function changeTopic() {
  if (st.muted) setMuted(false);
  const choices = TOPICS.filter((t) => t !== st.lastTopic);
  st.lastTopic = Kid.pick(choices);
  addLog('note', `（換個話題：${st.lastTopic}）`);
  ask(`（${USER}想換個話題。請改聊「${st.lastTopic}」，用一個簡單、有趣的問題開始。）`, { hidden: true });
}

/** 不是指令的話：要開遊戲（「我想玩低年級的連連看」）就幫忙開，不然就跟熊熊聊天（太短的雜音不算；熊熊安靜的時候不回話） */
function onUnhandled(text) {
  if (!st.on || st.muted) return false;
  if (text.replace(/[\s，。！？、,.!?]/g, '').length < 2) return false;
  if (Kid.robot.understand(text)) { addLog('user', text); return true; }
  ask(text);
  return true;
}

/** 「熊熊，……」：叫熊熊做事。開遊戲、做動作就做；其他的話照平常聊天 */
const QUIET = ['安靜一下', '安靜', '先不要說話', '閉嘴'];
function onCalled(rest, raw) {
  if (!st.on) return false;
  const t = Kid.voice.norm(rest);
  if (QUIET.some((w) => t === Kid.voice.norm(w))) { if (!st.muted) setMuted(true, true); return true; }
  if (!t) {                                   // 只叫了名字
    addLog('user', raw);
    if (st.muted) { setMuted(false, true); return true; }
    Kid.robot.gesture('gesture.wave', 'expecting');
    sayLine(`我在！${USER}想玩什麼遊戲，還是想聊天？`);
    Kid.voice.expect((x) => Kid.robot.understand(x, { wake: true }), 15000);
    return true;
  }
  if (st.muted) setMuted(false);
  if (Kid.robot.understand(t, { wake: true })) { addLog('user', raw); return true; }
  return false;                               // 交給下面的指令和聊天（用整句話）
}

// ---------------------------------------------------------------- 指令（整句話差不多就是這個詞才算）
/** 換頁之後再說一句（換頁會把正在唸的聲音停掉，所以等一下再說） */
function go(hash, line) {
  if (!st.on) return false;
  location.hash = hash;
  addLog('note', `（${line}）`);
  setTimeout(() => { if (st.on && !st.muted) speak(line); }, 350);
  return true;
}

function wire() {
  if (st.wired) return;
  st.wired = true;
  const voice = Kid.voice;
  voice.words([NAME, USER, ...Kid.SUBJECTS.map((s) => s.name), ...Kid.games.map((g) => g.title), '低年級', '中年級', '高年級']);
  voice.wake(CALL, onCalled);
  voice.fallback(onUnhandled);
  voice.onMode((mode, detail) => {
    if (!st.on) return;
    if (mode === 'error') { showError(`語音出問題：${detail}`); return; }
    if (mode === 'off' && detail) { setMode('muted', detail); return; }     // 等小朋友點一下畫面
    const now = st.ui.panel.dataset.mode;
    if (now === 'thinking' && st.busy) return;                              // 熊熊正在想：不要蓋掉
    if (now === 'speaking') return;
    if (mode === 'hearing') setMode('hearing', '我在聽你說…');
    else if (mode === 'thinking') setMode('hearing', '聽懂中…');
    else if (mode === 'listening') idle();
  });

  voice.command(['換個話題', '換話題', '聊別的', '聊點別的'], () => { if (!st.on) return false; changeTopic(); });
  voice.command([`${NAME}安靜一下`, `${NAME}安靜`, '安靜一下', '先不要說話'], () => { if (!st.on || st.muted) return false; setMuted(true, true); });
  voice.command([...WAKE, '我想聊天', '聊天'], () => { if (!st.on || !st.muted) return false; setMuted(false, true); });
  voice.command(['再說一次', '再講一次', '再說一遍', '再講一遍', '沒聽清楚', '聽不清楚'],
    () => { if (!st.on || !st.lastReply) return false; speak(st.lastReply); });
  voice.command(['回首頁', '回到首頁', '首頁', '回大廳'], () => go('#/', '好，回到首頁囉！'));
  voice.command(['再玩一次', '再玩', '再來一次'], () => {
    const btn = st.on && [...document.querySelectorAll('#app button')].find((b) => b.textContent.includes('再玩一次'));
    if (!btn) return false;
    btn.click();
  });
  // 只說科目或遊戲的名字：科目→選單；遊戲→問年級（機器人功能，robot.js）
  for (const s of Kid.SUBJECTS) {
    voice.command([s.name, `玩${s.name}`, `我要玩${s.name}`, `我想玩${s.name}`],
      () => (st.on ? Kid.robot.openSubject(s.id) : false));
  }
  for (const g of Kid.games) {
    voice.command([g.title, `玩${g.title}`, `我要玩${g.title}`, `我想玩${g.title}`, `開${g.title}`],
      () => (st.on ? Kid.robot.open(g.id) : false));
  }

  window.addEventListener('hashchange', () => { st.nudges = 0; st.lastActivity = performance.now(); });

  // 說完回到「在聽」；在首頁沒人說話時問一句
  setInterval(() => {
    if (!st.on) return;
    const now = performance.now();
    const mode = st.ui.panel.dataset.mode;
    if (mode === 'speaking' && now > st.speakUntil && !window.speechSynthesis?.speaking) {
      idle();
      st.lastActivity = now;
    }
    if (atHome() && !st.muted && !st.busy && voice.listening && mode === 'listening'
        && now - st.lastActivity > SILENCE_MS && st.nudges < MAX_NUDGES) {
      st.nudges += 1;
      ask(`（${USER}一陣子沒有說話。請問一個很簡單、有趣的問題，或是邀請他選一科來玩。）`, { hidden: true });
    }
  }, 500);
}

// ---------------------------------------------------------------- 開、關
async function serviceStatus() {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 2500);
  try {
    return await (await fetch(`${API}/api/status`, { signal: ctl.signal })).json();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

let starting = false;
/** manual：小朋友自己按按鈕（連不到要說明）；網頁一打開自動試的時候連不到就安靜地算了 */
async function start(manual = false) {
  if (st.on || starting) return;
  starting = true;
  const status = await serviceStatus();
  starting = false;
  if (!status || !status.chat) {
    if (manual) {
      Kid.toast(status ? `辨識服務沒有開聊天功能（config.json 的 chat），${NAME}沒辦法說話。`
        : `連不到辨識服務（${Kid.pose.host}）。請先按 F5 啟動辨識服務，再按一次「${NAME}」。`, 8000);
    }
    return;
  }
  st.ui = st.ui || buildUi();
  Kid.robot.attach({ say: sayLine, note: showError, closeMenu: st.ui.closeMenu, panel: st.ui.panel, badge: st.ui.badge });
  st.ui.robotNote.textContent = Kid.robot.setup(status);
  wire();
  st.on = true;
  st.hasVoice = !!status.asr;
  st.lastActivity = performance.now();
  st.nudges = 0;
  Kid.store.set('buddy', true);
  st.ui.panel.hidden = false;
  showError(status.asr ? '' : '辨識服務沒有開語音辨識（config.json 的 asr），只能用打字的。');
  setMuted(st.muted);
  renderLog();
  Kid.chat.onChange?.(true);
  if (!status.asr) { if (!st.greeted) greet(); return; }
  const why = await Kid.voice.start();
  if (why) { st.hasVoice = false; showError(`${why}，只能用打字的。`); idle(); }
  // 麥克風真的開始收音之後（點過畫面），第一次就打招呼
  Kid.voice.onStarted(() => { st.lastActivity = performance.now(); if (st.on && !st.greeted && !st.muted) greet(); });
  if (why && !st.greeted) greet();
}

function stop() {
  if (!st.on) return;
  st.on = false;
  st.pending = [];
  Kid.voice.stop();
  Kid.hush();
  st.ui.panel.hidden = true;
  Kid.store.set('buddy', false);
  Kid.chat.onChange?.(false);
}

Kid.chat = {
  name: NAME,
  face: FACE,
  onChange: null,
  get on() { return st.on; },
  start,
  stop,
  toggle() { if (st.on) stop(); else start(true); },
  /** 網頁一打開：上次沒有關掉、辨識服務也開著，就自己出現 */
  async autoStart() {
    if (!Kid.store.get('buddy', true)) return;
    await start(false);
    // 辨識服務剛好在忙、第一次沒回應：過幾秒再試一次
    if (!st.on) setTimeout(() => { if (!st.on && Kid.store.get('buddy', true)) start(false); }, 4000);
  },
};
})();
