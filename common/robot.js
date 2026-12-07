// robot.js：熊熊的「機器人功能」：幫小朋友開遊戲、做動作（點頭、揮手、鞠躬、搖頭、換表情），可以接真的機器人。
// 這裡沒有自己的畫面：說話、視窗都是熊熊（chat.js）的；這裡負責「聽懂要開哪個遊戲」和「叫機器人動」。
//
//   · 「熊熊，開答案接球」「我想玩低年級的數字連連看」「熊熊，數學」→ 熊熊幫你打開（沒說年級會問）
//   · 「熊熊，鞠躬／揮手／點頭／搖頭」「熊熊，回首頁」「熊熊，你選一個」
//   · 熊熊視窗裡的「🎮 選遊戲」：點年級就開
//
// 機器人在哪裡動：
//   · 用 F5 打開的網頁（http://127.0.0.1:8800）：經過辨識服務的 POST /api/robot。
//     config.json 的 robot.mode 是 mock（預設）＝熊熊在網頁上動；platform＝真的機器人（經過平台 Gateway），
//     熊熊說的話也改由機器人說
//   · 點兩下打開的 index.html：只有網頁上的熊熊會動（為了安全，別的網頁不能叫真的機器人）
// 機器人能做的動作寫在 robot_actions.json，不在清單裡的伺服器會拒絕。
// 小朋友叫遊戲常常只說一半，或被聽成別的字：加在 ALIASES。
(() => {
'use strict';
const Kid = window.Kid;
const { el } = Kid;
const API = `http://${Kid.pose.host}`;
const ASK_MS = 15000;          // 問了問題之後，等小朋友回答多久

// 遊戲的簡稱（完整名稱一定認得）。同一個簡稱不要給兩個遊戲
const ALIASES = {
  'zh-whack': ['打地鼠', '生字'],
  'zh-sides': ['語詞選邊'],
  'zh-line': ['造句', '排排隊'],
  'en-cards': ['圖卡配對', '單字圖卡', '圖卡'],
  'en-listen': ['聽音辨字', '聽音'],
  'en-simon': ['simon', '西蒙說', '賽門說', '西門說', '賽蒙說'],
  'math-catch': ['答案接球'],
  'math-sides': ['左右選邊'],
  'math-connect': ['連連看', '數字連'],
  'pe-gym': ['體操', '跟著做'],
  'pe-yoga': ['瑜珈', '瑜伽', '定格'],
};
const SUBJECT_WORDS = {
  chinese: ['國語', '中文', '語文'],
  english: ['英文', '英語'],
  math: ['數學', '算數', '算術'],
  pe: ['體育', '運動'],
};
// [說法, 第幾個等級]：一般是低／中／高年級，體育是輕度／中度／高強度
const LEVEL_WORDS = [
  ['高強度', 2], ['強度高', 2], ['低年級', 0], ['中年級', 1], ['高年級', 2],
  ['一年級', 0], ['二年級', 0], ['三年級', 1], ['四年級', 1], ['五年級', 2], ['六年級', 2],
  ['1年級', 0], ['2年級', 0], ['3年級', 1], ['4年級', 1], ['5年級', 2], ['6年級', 2],
  ['輕度', 0], ['中度', 1], ['輕鬆', 0], ['簡單', 0], ['普通', 1], ['困難', 2], ['最難', 2],
  ['低', 0], ['中', 1], ['高', 2], ['輕', 0],
];
const WANT = ['玩', '開', '打開', '開啟', '進入', '我要', '我想', '換成', '來個'];          // 沒叫熊熊的時候，要有這些字才算「要開遊戲」
const NOT = ['不想', '不要', '不玩', '不喜歡', '討厭', '沒有', '昨天', '上課'];   // 這些是在聊天，不是要開遊戲
// 熊熊在網頁上怎麼動
const ANIM = { 'gesture.nod': 'nod', 'flow.agree': 'nod', 'gesture.wave': 'wave', 'gesture.shake': 'shake',
  'flow.bow': 'bow', 'flow.thanks': 'bow' };
const BADGE = { default: '', happy: '😊', proud: '😎', expecting: '🤩' };

const st = { viaServer: false, mode: 'local', label: '', host: null, badgeTimer: 0, animTimer: 0 };
const norm = (s) => Kid.voice.norm(s);
const has = (t, words) => words.some((w) => t.includes(norm(w)));

// ---------------------------------------------------------------- 聽懂小朋友要什麼
/** 句子裡提到哪個遊戲（說法最長的優先）。matched：認出來的那幾個字 */
function findGame(t) {
  let best = null, matched = '';
  for (const g of Kid.games) {
    for (const n of [g.title, ...(ALIASES[g.id] || [])].map(norm)) {
      if (n && t.includes(n) && n.length > matched.length) { best = g; matched = n; }
    }
  }
  return best && { game: best, matched };
}
function findSubject(t) {
  for (const s of Kid.SUBJECTS) {
    const w = (SUBJECT_WORDS[s.id] || [s.name]).map(norm).find((x) => t.includes(x));
    if (w) return { subject: s, matched: w };
  }
  return null;
}
/** 第幾個等級（0／1／2），沒說是 -1。單一個字（「低」「中」「高」）只有整句很短的時候才算 */
function findLevel(t) {
  for (const [w, i] of LEVEL_WORDS) {
    if (w.length === 1 ? t.length <= 3 && t.includes(w) : t.includes(norm(w))) return i;
  }
  return -1;
}

// ---------------------------------------------------------------- 叫機器人動
async function send(action, opts = {}) {
  if (!st.viaServer) return { ok: false, mode: 'local' };
  try {
    const res = await fetch(`${API}/api/robot`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...opts }),
    });
    const out = await res.json();
    // 「太頻繁」是保護真機的冷卻時間，網頁上的熊熊照樣會動，不用告訴小朋友
    if (!out.ok && !/太頻繁/.test(out.error || '')) st.host?.note?.(`機器人沒有照做：${out.error}`);
    return { ok: !!out.ok, mode: out.robot_mode || st.mode };
  } catch (e) {
    return { ok: false, mode: 'local' };
  }
}

/** 熊熊在網頁上的動作：手勢用動畫，表情在臉旁邊冒一個小圖 */
function animate(action, name) {
  const h = st.host;
  if (!h?.panel) return;
  if (action === 'expression') {
    h.badge.textContent = BADGE[name] ?? '';
    clearTimeout(st.badgeTimer);
    st.badgeTimer = setTimeout(() => { h.badge.textContent = ''; }, 6000);
    return;
  }
  h.panel.dataset.act = '';
  void h.panel.offsetWidth;                   // 重新播放同一個動畫
  h.panel.dataset.act = action === 'nod' ? 'nod' : ANIM[name] || 'nod';
  clearTimeout(st.animTimer);
  st.animTimer = setTimeout(() => { h.panel.dataset.act = ''; }, 1600);
}

/** 做手勢＋換表情（網頁上的熊熊一定會動；用 F5 打開的網頁也會叫機器人） */
function gesture(skill, expression) {
  if (expression) { animate('expression', expression); send('expression', { name: expression }); }
  if (skill) {
    const action = skill === 'gesture.nod' ? 'nod' : 'skill';
    animate(action, skill);
    send(action, { name: skill });
  }
}

/** 熊熊說話：接著真的機器人就讓機器人說；模擬的（或機器人沒照做）就用電腦的聲音唸 */
async function say(text, lang = 'zh-TW') {
  if (st.viaServer && st.mode === 'platform') {
    const out = await send('say', { text });
    if (out.ok && out.mode === 'platform') return;
  } else if (st.viaServer) {
    send('say', { text });                    // 模擬機器人：伺服器記一筆，網頁照樣自己唸
  }
  Kid.speak(text, lang, 1);
}

/** 熊熊回話：手勢、表情、說一句（說話交給熊熊，才會出現在對話紀錄） */
function reply(text, skill = 'gesture.nod', expression = 'happy') {
  gesture(skill, expression);
  st.host?.say(text);
}

/** 等熊熊說完（最多 5 秒）再換頁，話才不會被切掉 */
function afterSpeech(fn) {
  const start = performance.now();
  const tick = () => {
    const speaking = (() => { try { return !!window.speechSynthesis?.speaking; } catch (e) { return false; } })();
    const t = performance.now() - start;
    if (t < 400 || (speaking && t < 5000)) setTimeout(tick, 150);
    else fn();
  };
  setTimeout(tick, 150);
}

// ---------------------------------------------------------------- 開遊戲
const levelChoices = (subjectId) => Kid.levelsOf(subjectId).map((l) => l.name).join('、').replace(/、([^、]+)$/, '還是$1');

function openGame(g, i) {
  const lv = Kid.levelsOf(g.subject)[i];
  if (!lv) return askLevel(g);
  Kid.voice.expect(null);
  st.host?.closeMenu?.();
  reply(`好的！我幫你打開「${g.title}」${lv.name}，加油！`, 'gesture.wave', 'happy');
  afterSpeech(() => { location.hash = `#/g/${g.id}/${lv.id}`; });
  return true;
}

function askLevel(g) {
  st.host?.closeMenu?.();
  location.hash = `#/s/${g.subject}`;
  setTimeout(() => { highlight(g); reply(`好！「${g.title}」要玩${levelChoices(g.subject)}？`, 'gesture.nod', 'expecting'); }, 300);
  Kid.voice.expect((t) => {
    const i = findLevel(t);
    if (i >= 0) return openGame(g, i);
    return understand(t, { wake: true });     // 改說別的遊戲也可以；不是的話交給熊熊聊天
  }, ASK_MS);
  return true;
}

function openSubject(s) {
  st.host?.closeMenu?.();
  location.hash = `#/s/${s.id}`;
  setTimeout(() => reply(`好，我們來玩${s.name}！想玩哪一個遊戲？跟我說遊戲的名字就可以。`, 'gesture.nod', 'expecting'), 300);
  Kid.voice.expect((t) => {
    const f = findGame(t);
    if (!f) return false;
    const i = findLevel(t.replace(f.matched, ''));
    return i >= 0 ? openGame(f.game, i) : askLevel(f.game);
  }, ASK_MS);
  return true;
}

/** 科目頁：把熊熊選的遊戲框起來，捲到看得到的地方 */
function highlight(g) {
  document.querySelectorAll('.game-card.buddy-pick').forEach((c) => c.classList.remove('buddy-pick'));
  const card = [...document.querySelectorAll('.game-card')].find((c) => c.querySelector('h2')?.textContent === g.title);
  if (!card) return;
  card.classList.add('buddy-pick');
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/**
 * 聽懂了就做、回傳 true；不是開遊戲或動作的話回傳 false（交給熊熊聊天）。
 * wake：有叫熊熊（「熊熊，……」）。沒叫的時候，要有「玩、開」這種字（或整句話差不多就是遊戲、科目的名字），
 * 而且不是「不想玩」才算
 */
function understand(t, { wake = false } = {}) {
  t = norm(t);
  if (has(t, NOT)) return false;
  const short = (m) => t.length <= m.length + 1;          // 「連連看」「連連看！」：整句就是名字（「生字好難」不算）
  const f = findGame(t);
  if (f && (wake || has(t, WANT) || short(f.matched))) {
    const i = findLevel(t.replace(f.matched, ''));
    return i >= 0 ? openGame(f.game, i) : askLevel(f.game);
  }
  const s = !f && findSubject(t);
  if (s && (wake ? t.length <= s.matched.length + 6 : has(t, WANT) || short(s.matched))) return openSubject(s.subject);
  if (!wake) return false;
  if (has(t, ['回首頁', '回到首頁', '回大廳'])) {
    st.host?.closeMenu?.();
    location.hash = '#/';
    setTimeout(() => reply('好，回到首頁囉！', 'gesture.nod', 'happy'), 300);
    return true;
  }
  if (has(t, ['你選一個', '幫我選', '隨便選', '你決定', '隨便一個'])) return askLevel(Kid.pick(Kid.games));
  if (has(t, ['鞠躬'])) { reply('鞠躬！', 'flow.bow', 'default'); return true; }
  if (has(t, ['揮手', '揮揮手'])) { reply('揮揮手！', 'gesture.wave', 'happy'); return true; }
  if (has(t, ['搖頭'])) { reply('搖搖頭！', 'gesture.shake', 'default'); return true; }
  if (has(t, ['點頭'])) { reply('點點頭！', 'gesture.nod', 'default'); return true; }
  return false;
}

// ---------------------------------------------------------------- 熊熊視窗裡的「選遊戲」清單
function menu() {
  return el('div', { class: 'buddy-games' }, ...Kid.SUBJECTS.flatMap((s) => [
    el('h3', { text: `${s.icon} ${s.name}` }),
    ...Kid.games.filter((g) => g.subject === s.id).map((g) => el('div', { class: 'buddy-game', 'data-subject': s.id },
      el('span', { class: 'buddy-game-name', text: `${g.icon} ${g.title}` }),
      el('span', { class: 'buddy-levels' }, ...Kid.levelsOf(s.id).map((l, i) =>
        el('button', { type: 'button', text: l.name, title: g.levels[l.id]?.about || '', onclick: () => openGame(g, i) }))))),
  ]));
}

// ---------------------------------------------------------------- 給熊熊用的
Kid.robot = {
  /** host：熊熊給的 { say(text), note(text), closeMenu(), panel, badge } */
  attach(host) { st.host = host; },
  /** status：辨識服務的 /api/status。只有從辨識服務打開的網頁（同一個網址）才能叫伺服器的機器人 */
  setup(status) {
    st.viaServer = !!status?.robot && location.protocol.startsWith('http') && location.host === Kid.pose.host;
    st.mode = st.viaServer ? status.robot_mode : 'local';
    st.label = st.viaServer ? status.robot : '';
    return st.mode === 'platform' ? `熊熊接著真的機器人：${st.label}`
      : st.viaServer ? '熊熊是模擬機器人（config.json 的 robot.mode 改成 platform 就能接真的機器人）'
        : '熊熊只在這個網頁上動（要接真的機器人，請按 F5 用 http://127.0.0.1:8800 打開）';
  },
  understand,
  say,
  gesture,
  menu,
  /** 請熊熊開某個遊戲（gameId，等級 0／1／2；沒給等級就問） */
  open(gameId, level = -1) {
    const g = Kid.games.find((x) => x.id === gameId);
    if (!g) return false;
    return level >= 0 ? openGame(g, level) : askLevel(g);
  },
  openSubject(subjectId) {
    const s = Kid.SUBJECTS.find((x) => x.id === subjectId);
    return s ? openSubject(s) : false;
  },
  get mode() { return st.mode; },
};
})();
