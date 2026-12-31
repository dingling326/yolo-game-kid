// app.js：畫面（首頁 → 科目 → 遊戲 → 成績）和換頁。
// 網址的 # 後面決定現在在哪一頁：
//   #/                    首頁（選科目）
//   #/s/math              數學的三個遊戲
//   #/g/math-catch/low    玩「氣球射飛鏢」低年級
//   #/t                   測驗：選國語、英文、數學
//   #/t/math              測驗：選低、中、高年級
//   #/t/math/low          考數學低年級：那一科的三個遊戲各抽幾題，連著考完再一起算成績
(() => {
'use strict';
const Kid = window.Kid;
const { el } = Kid;
const app = document.getElementById('app');
const crumb = document.getElementById('crumb');
let session = 0;          // 每換一頁就加一：上一頁還在倒數的計時器就不會亂動新的畫面

const subjectOf = (id) => Kid.SUBJECTS.find((s) => s.id === id);
const starText = (n, max = 3) => '★'.repeat(n) + '☆'.repeat(max - n);

function frame(subjectId, crumbs, ...children) {
  session += 1;
  Kid.hush();
  document.body.dataset.subject = subjectId || '';
  crumb.replaceChildren(...crumbs.flatMap((c, i) => [
    i ? el('span', { class: 'sep', text: '›' }) : null,
    c.href ? el('a', { href: c.href, text: c.text }) : el('span', { text: c.text }),
  ]).filter(Boolean));
  document.getElementById('stars-total').textContent = `⭐ ${Kid.progress.total()}`;
  app.replaceChildren(...children);
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- 首頁
function home() {
  const max = Kid.games.length * 9;
  frame('', [{ text: '國英數遊樂園' }],
    el('section', { class: 'hero' },
      el('h1', { text: '今天想玩哪一科？' }),
      el('p', { text: `國英數各有 ${Kid.games.filter((g) => g.subject === "chinese").length} 個遊戲，分低、中、高年級；體育用身體玩，分運動強度。已經拿到 ${Kid.progress.total()} / ${max} 顆星星！` })),
    el('div', { class: 'subjects' }, ...Kid.SUBJECTS.map((s) => {
      const games = Kid.games.filter((g) => g.subject === s.id);
      const stars = games.reduce((sum, g) => sum + Kid.levelsOf(s.id).reduce((a, l) => a + Kid.progress.get(g.id, l.id), 0), 0);
      return el('a', { class: 'subject-card', href: `#/s/${s.id}`, 'data-subject': s.id },
        el('div', { class: 'icon', text: s.icon }),
        el('h2', { text: s.name }),
        el('p', { text: s.tag }),
        el('div', { class: 'mini', text: games.map((g) => g.icon).join(' ') }),
        el('div', { class: 'got', text: `⭐ ${stars} / ${games.length * 9}` }));
    })),
    el('a', { class: 'test-banner', href: '#/t', 'data-subject': 'test' },
      el('div', { class: 'icon', text: '📝' }),
      el('div', { class: 'text' }, el('h2', { text: '測驗' }), el('p', { text: '國語、英文、數學：三個遊戲一起考，看看學會了多少' })),
      el('div', { class: 'got', text: `⭐ ${testStars()} / ${TEST_SUBJECTS().length * 9}` })));
}

// ---------------------------------------------------------------- 測驗：選科目 → 選年級 → 那一科的三個遊戲各抽幾題，連著考
const TEST_TAKE = { questions: 4, boards: 2, steps: 4 };     // 每個遊戲抽幾題（題目、連連看的關、Simon Says 的指令）
const TEST_SUBJECTS = () => Kid.SUBJECTS.filter((s) => !s.body);
const testId = (subjectId) => `test-${subjectId}`;
const testStars = (subjectId) => (subjectId ? [subjectId] : TEST_SUBJECTS().map((s) => s.id))
  .reduce((sum, id) => sum + Kid.LEVELS.reduce((a, l) => a + Kid.progress.get(testId(id), l.id), 0), 0);
const testCrumbs = (s, level) => [{ text: '首頁', href: '#/' }, { text: '📝 測驗', href: '#/t' },
  ...(s ? [level ? { text: `${s.icon} ${s.name}`, href: `#/t/${s.id}` } : { text: `${s.icon} ${s.name}` }] : []),
  ...(level ? [{ text: level.name }] : [])];

function testHome() {
  frame('test', testCrumbs(),
    el('section', { class: 'hero small' }, el('h1', { text: '📝 測驗' }), el('p', { text: '選一科，再選年級。那一科的三個遊戲各考幾題，考完一起看成績！' })),
    el('div', { class: 'subjects three' }, ...TEST_SUBJECTS().map((s) => el('a', { class: 'subject-card', href: `#/t/${s.id}`, 'data-subject': s.id },
      el('div', { class: 'icon', text: s.icon }),
      el('h2', { text: s.name }),
      el('div', { class: 'got', text: `⭐ ${testStars(s.id)} / 9` })))));
}

function testLevels(subjectId) {
  const s = TEST_SUBJECTS().find((x) => x.id === subjectId);
  if (!s) return testHome();
  frame(s.id, testCrumbs(s),
    el('section', { class: 'hero small' }, el('h1', { text: `📝 ${s.icon} ${s.name}測驗` }), el('p', { text: '選你的年級，三個遊戲會一關一關考下去' })),
    el('div', { class: 'subjects three' }, ...Kid.LEVELS.map((l) => el('a', { class: 'subject-card', href: `#/t/${s.id}/${l.id}`, 'data-subject': s.id },
      el('div', { class: 'icon', text: l.icon }),
      el('h2', { text: l.name }),
      el('div', { class: 'got', text: starText(Kid.progress.get(testId(s.id), l.id)) })))));
}

/** 一個遊戲這一局的題目抽幾題就好 */
function trimForTest(cfg) {
  for (const [key, n] of Object.entries(TEST_TAKE)) if (Array.isArray(cfg[key])) cfg[key] = cfg[key].slice(0, n);
  return cfg;
}
const countOf = (cfg) => (cfg.questions || cfg.boards || cfg.steps || []).length;

function runTest(subjectId, levelId) {
  const s = TEST_SUBJECTS().find((x) => x.id === subjectId);
  const level = Kid.LEVELS.find((l) => l.id === levelId);
  if (!s || !level) return testHome();
  const parts = Kid.games.filter((g) => g.subject === s.id && g.levels[levelId])
    .map((g) => ({ g, cfg: trimForTest(g.levels[levelId].build()) }));
  const grand = parts.reduce((sum, p) => sum + countOf(p.cfg), 0);

  const bar = el('i');
  const count = el('span', { class: 'count' });
  const chip = el('span', { class: 'chip' });
  const host = el('div', { class: 'play' });
  frame(s.id, testCrumbs(s, level),
    el('div', { class: 'play-head' }, navBtn, chip, el('div', { class: 'progress' }, bar), count, fullBtn),
    host);

  const mine = session;
  const results = [];
  let part = -1, offset = 0;

  function nextPart() {
    part += 1;
    if (part >= parts.length) { showTestResult(s, level, results); return; }
    const { g, cfg } = parts[part];
    const here = part;
    const alive = () => mine === session && here === part;      // 換到下一關，上一關剩下的計時器就不會亂動
    chip.textContent = `第 ${part + 1} / ${parts.length} 關・${g.icon} ${g.title}`;
    Kid.engines[g.engine](host, cfg, {
      progress(done, total) {
        if (!alive()) return;
        bar.style.width = `${((offset + done) / grand) * 100}%`;
        count.textContent = `第 ${Math.min(offset + done + 1, grand)} / ${grand} 題`;
      },
      later(fn, ms) { setTimeout(() => { if (alive()) fn(); }, ms); },
      finish(r) {
        if (!alive()) return;
        results.push({ g, r });
        offset += countOf(cfg);
        bar.style.width = `${(offset / grand) * 100}%`;
        between(r);
      },
    });
  }

  /** 兩關中間：這一關考得怎樣、下一關是什麼。按「下一關」或等 6 秒 */
  function between(r) {
    const after = parts[part + 1];
    if (!after) { nextPart(); return; }
    Kid.sound.play('win');
    const here = part;
    const go = () => { if (mine === session && here === part) nextPart(); };
    host.className = 'play';
    host.replaceChildren(el('section', { class: 'test-between' },
      el('div', { class: 'icon', text: '✅' }),
      el('h1', { text: `第 ${part + 1} 關完成！` }),
      el('p', { text: `${parts[part].g.icon} ${parts[part].g.title}：答對 ${r.correct} / ${r.total}` }),
      el('p', { class: 'next-up', text: `下一關：${after.g.icon} ${after.g.title}` }),
      el('button', { class: 'btn', text: '下一關 ➜', onclick: go })));
    setTimeout(go, 6000);
  }

  nextPart();
}

function showTestResult(s, level, results) {
  const correct = results.reduce((sum, x) => sum + x.r.correct, 0);
  const total = results.reduce((sum, x) => sum + x.r.total, 0);
  const ratio = total ? correct / total : 0;
  const stars = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : 1;
  const best = Kid.progress.save(testId(s.id), level.id, stars);
  const cheer = ['', '完成測驗了！再練習一下會更好', '很不錯！差一點就三顆星', '太厲害了！這個年級難不倒你'][stars];
  const mistakes = results.flatMap(({ g, r }) => (r.mistakes || []).map((m) => ({ ...m, q: `${g.icon} ${m.q}` })));
  Kid.sound.play('win');
  frame(s.id, testCrumbs(s, level),
    el('section', { class: 'result' },
      el('div', { class: 'big-stars', text: starText(stars) }),
      el('h1', { text: cheer }),
      el('p', { text: `${s.name}${level.name}測驗・答對 ${correct} / ${total} 題` }),
      best ? el('p', { class: 'best', text: '🏅 新紀錄！' }) : null,
      el('ul', { class: 'test-parts' }, ...results.map(({ g, r }) => el('li', {},
        el('span', { text: `${g.icon} ${g.title}` }), el('b', { text: `${r.correct} / ${r.total}` })))),
      el('div', { class: 'actions' },
        el('button', { class: 'btn', text: '🔁 再考一次', onclick: () => runTest(s.id, level.id) }),
        el('a', { class: 'btn alt', href: `#/t/${s.id}`, text: '換個年級' }),
        el('a', { class: 'btn ghost', href: '#/t', text: '換一科' })),
      ...(mistakes.length ? [el('h3', { text: '📝 複習一下：這幾題再看一次' }),
        el('ul', { class: 'review' }, ...mistakes.map((m) => el('li', {},
          el('div', { class: 'rq', text: m.q }),
          el('div', { class: 'ra', text: `答案：${m.a}` }),
          m.explain ? el('div', { class: 're', text: m.explain }) : null)))] : [])));
}

// ---------------------------------------------------------------- 科目：三個遊戲，各有三個年級
function subject(id) {
  const s = subjectOf(id);
  if (!s) return home();
  frame(s.id, [{ text: '首頁', href: '#/' }, { text: `${s.icon} ${s.name}` }],
    el('section', { class: 'hero small' }, el('h1', { text: `${s.icon} ${s.name}` }), el('p', { text: s.pickText || '選一個遊戲，再選你的年級' }),
      s.body ? el('p', { class: 'body-note', text: '📷 體育遊戲要用攝影機：先按 F5 啟動辨識服務（或執行「啟動遊戲.bat」）。' }) : null),
    el('div', { class: 'game-list' }, ...Kid.games.filter((g) => g.subject === s.id).map((g) =>
      el('article', { class: 'game-card' },
        el('div', { class: 'icon', text: g.icon }),
        el('h2', { text: g.title }),
        el('p', { text: g.desc }),
        el('div', { class: 'levels' }, ...Kid.levelsOf(s.id).map((l) =>
          el('a', { class: 'level', href: `#/g/${g.id}/${l.id}`, title: g.levels[l.id].about },
            el('b', { text: `${l.icon} ${l.name}` }),
            el('small', { text: g.levels[l.id].about }),
            el('span', { class: 'stars', text: starText(Kid.progress.get(g.id, l.id)) }))))))));
}

// ---------------------------------------------------------------- 玩
function play(gameId, levelId) {
  const g = Kid.games.find((x) => x.id === gameId);
  const level = g && Kid.levelsOf(g.subject).find((l) => l.id === levelId);
  if (!g || !level || !g.levels[levelId]) return home();
  const s = subjectOf(g.subject);

  const bar = el('i');
  const count = el('span', { class: 'count' });
  const host = el('div', { class: 'play' });
  // 遊戲畫面佔滿頁首下面的空間（style.css）；最左邊的按鈕可以把頁首收起來，只留進度條和遊戲畫面
  frame(s.id, [{ text: '首頁', href: '#/' }, { text: `${s.icon} ${s.name}`, href: `#/s/${s.id}` }, { text: g.title }],
    el('div', { class: 'play-head' },
      navBtn,
      el('span', { class: 'chip', text: `${level.icon} ${level.name}` }),
      el('div', { class: 'progress' }, bar),
      count,
      fullBtn),
    host);

  const mine = session;
  const alive = () => mine === session;
  Kid.engines[g.engine](host, g.levels[levelId].build(), {
    progress(done, total, text) {
      if (!alive()) return;
      bar.style.width = `${(done / total) * 100}%`;
      count.textContent = text || `第 ${Math.min(done + 1, total)} / ${total} 題`;
    },
    later(fn, ms) { setTimeout(() => { if (alive()) fn(); }, ms); },
    finish(result) { if (alive()) showResult(g, level, result); },
  });
}

// ---------------------------------------------------------------- 成績
function showResult(g, level, r) {
  const s = subjectOf(g.subject);
  const ratio = r.total ? r.correct / r.total : 0;
  const stars = r.stars || (ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : 1);
  const best = Kid.progress.save(g.id, level.id, stars);
  const levels = Kid.levelsOf(g.subject);
  const next = levels[levels.indexOf(level) + 1];
  const cheer = ['', '完成了！再練習一次會更厲害', '很不錯！差一點就三顆星', '太厲害了！全部難不倒你'][stars];
  Kid.sound.play('win');

  const review = [];
  if (r.mistakes?.length) {
    review.push(el('h3', { text: '📝 複習一下：這幾題再看一次' }),
      el('ul', { class: 'review' }, ...r.mistakes.map((m) => el('li', {},
        el('div', { class: 'rq', text: m.q }),
        el('div', { class: 'ra', text: `答案：${m.a}` }),
        m.explain ? el('div', { class: 're', text: m.explain }) : null))));
  } else if (r.learned?.length) {
    review.push(el('h3', { text: r.learnedTitle || '📝 這一局學到的' }),
      el('ul', { class: 'review learned' }, ...r.learned.map((t) => el('li', { text: t }))));
  }

  frame(s.id, [{ text: '首頁', href: '#/' }, { text: `${s.icon} ${s.name}`, href: `#/s/${s.id}` }, { text: g.title }],
    el('section', { class: 'result' },
      el('div', { class: 'big-stars', text: starText(stars) }),
      el('h1', { text: cheer }),
      el('p', { text: r.summary || `${level.name}・答對 ${r.correct} / ${r.total} 題` }),
      best ? el('p', { class: 'best', text: '🏅 新紀錄！' }) : null,
      el('div', { class: 'actions' },
        el('button', { class: 'btn', text: '🔁 再玩一次', onclick: () => play(g.id, level.id) }),
        next && stars >= 2 ? el('a', { class: 'btn alt', href: `#/g/${g.id}/${next.id}`, text: `⬆️ 挑戰${next.name}` }) : null,
        el('a', { class: 'btn ghost', href: `#/s/${s.id}`, text: '換個遊戲' })),
      ...review));
}

// ---------------------------------------------------------------- 玩遊戲時收起頁首（記在這台電腦；只有遊戲頁會收，選單頁一定看得到）
const navBtn = el('button', { class: 'icon-btn nav-btn', type: 'button', onclick: () => { Kid.store.set('navHidden', !Kid.store.get('navHidden', false)); drawNav(); } });
function drawNav() {
  const hidden = Kid.store.get('navHidden', false);
  document.body.classList.toggle('nav-hidden', hidden);
  navBtn.textContent = hidden ? '☰' : '︿';
  navBtn.title = hidden ? '打開上面的選單（首頁、設定）' : '收起上面的選單，遊戲畫面更大';
  navBtn.setAttribute('aria-pressed', String(hidden));
}
drawNav();

// ---------------------------------------------------------------- 全螢幕：自己按才切換（遊戲那一列的 ⛶、設定裡的「全螢幕」），Esc 也可以離開
const canFull = !!document.fullscreenEnabled;
const isFull = () => !!document.fullscreenElement;
function toggleFull() {
  if (isFull()) document.exitFullscreen().catch(() => {});
  else if (canFull) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => Kid.toast('這個瀏覽器不能切換全螢幕，可以按 F11'));
}
const fullBtn = el('button', { class: 'icon-btn full-btn', type: 'button', onclick: toggleFull });
function drawFull() {
  fullBtn.textContent = isFull() ? '🗗' : '⛶';
  fullBtn.title = isFull() ? '離開全螢幕（Esc）' : '全螢幕';
  fullBtn.hidden = !canFull;
}
drawFull();

// ---------------------------------------------------------------- 換頁
function route() {
  const [kind, a, b] = location.hash.replace(/^#\/?/, '').split('/');
  if (kind === 's') subject(a);
  else if (kind === 'g') play(a, b);
  else if (kind === 't') { if (b) runTest(a, b); else if (a) testLevels(a); else testHome(); }
  else home();
}
window.addEventListener('hashchange', route);

// ---------------------------------------------------------------- 右上角的按鈕、提示訊息
const toast = document.getElementById('toast');
let toastTimer = 0;
Kid.toast = (text, ms = 5000) => {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
};

// ---------------------------------------------------------------- 設定（右上 ⚙️）：注音、聲音、熊熊、體感
const settingsBtn = document.getElementById('btn-settings');
const settingsMenu = document.getElementById('settings-menu');
const openSettings = (open) => {
  settingsMenu.hidden = !open;
  settingsBtn.setAttribute('aria-expanded', String(open));
  settingsBtn.classList.toggle('active', open);
};
settingsBtn.onclick = (e) => { e.stopPropagation(); openSettings(settingsMenu.hidden); };
document.addEventListener('click', (e) => { if (!settingsMenu.hidden && !e.target.closest('.settings')) openSettings(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !settingsMenu.hidden) { openSettings(false); settingsBtn.focus(); } });
window.addEventListener('hashchange', () => openSettings(false));

/** 一個開關：按了就 flip()，畫面照 on() 顯示「開／關」 */
function setting(id, on, flip) {
  const row = document.getElementById(id);
  const draw = () => {
    const v = !!on();
    row.classList.toggle('on', v);
    row.setAttribute('aria-checked', String(v));
    row.querySelector('.switch').textContent = v ? '開' : '關';
  };
  row.onclick = () => { flip(); draw(); };
  draw();
  return draw;
}

// 注音：預設打開，記在這台電腦（看注音就知道答案的題目會自己拿掉，見 .plain-han）
const zhuyinOn = () => Kid.store.get('zhuyin', true);
const applyZhuyin = () => document.body.classList.toggle('zhuyin', zhuyinOn());
applyZhuyin();
setting('set-zhuyin', zhuyinOn, () => { Kid.store.set('zhuyin', !zhuyinOn()); applyZhuyin(); });

// 注音字型沒有收的字（部首的寫法）：網頁上一出現，就自己在旁邊補上直排的注音，樣子跟字型的注音一樣。
// 讀音照教育部《重編國語辭典》。之後字型缺了別的字，加在這裡就好
const EXTRA_ZHUYIN = { 亻: 'ㄖㄣˊ', 忄: 'ㄒㄧㄣ', 扌: 'ㄕㄡˇ', 氵: 'ㄕㄨㄟˇ', 犭: 'ㄑㄩㄢˇ', 艹: 'ㄘㄠˇ', 辶: 'ㄔㄨㄛˋ' };
const EXTRA_RE = new RegExp(`[${Object.keys(EXTRA_ZHUYIN).join('')}]`);
/** 直排的注音；二、三、四聲的符號放在右邊（跟字型的注音一樣） */
function zhuyinMark(sound) {
  const tone = /[ˊˇˋ]$/.test(sound) ? sound.slice(-1) : '';
  return Kid.el('span', { class: 'zy-mark', 'aria-hidden': 'true' },
    Kid.el('span', { class: 'zy-col', text: tone ? sound.slice(0, -1) : sound }), tone ? Kid.el('span', { class: 'zy-tone', text: tone }) : null);
}
function addExtraZhuyin(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found = [];
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    if (EXTRA_RE.test(t.data) && !t.parentElement?.closest('.zy, script, style, title, input, textarea')) found.push(t);
  }
  for (const t of found) {
    const parts = t.data.split(new RegExp(`(${EXTRA_RE.source})`));
    t.replaceWith(...parts.filter(Boolean).map((part) => (EXTRA_ZHUYIN[part]
      ? Kid.el('span', { class: 'zy' }, part, zhuyinMark(EXTRA_ZHUYIN[part]))
      : part)));
  }
}
addExtraZhuyin(document.body);
new MutationObserver((records) => {
  for (const r of records) {
    if (r.type === 'characterData') { if (r.target.parentElement) addExtraZhuyin(r.target.parentElement); }
    else for (const n of r.addedNodes) if (n.nodeType === 1 || n.nodeType === 3) addExtraZhuyin(n.nodeType === 1 ? n : n.parentElement || n);
  }
}).observe(document.body, { childList: true, characterData: true, subtree: true });

setting('set-sound', () => Kid.sound.on, () => { if (!Kid.sound.toggle()) Kid.hush(); });

const chatRow = document.getElementById('set-chat');
chatRow.querySelector('.set-icon').textContent = Kid.chat.face;
chatRow.querySelector('b').textContent = Kid.chat.name;
let chatOn = false;
const drawChat = setting('set-chat', () => chatOn, () => Kid.chat.toggle());
Kid.chat.onChange = (on) => { chatOn = on; drawChat(); };

const drawFullRow = setting('set-full', isFull, toggleFull);
document.getElementById('set-full').hidden = !canFull;
document.addEventListener('fullscreenchange', () => { drawFull(); drawFullRow(); });

let motionOn = false;
const drawMotion = setting('set-motion', () => motionOn, () => Kid.motion.toggle());
Kid.motion.onChange = (on) => { motionOn = on; drawMotion(); };

route();
Kid.chat.autoStart();      // 辨識服務有開的話，夥伴跟著網頁一起出現（也會幫忙開遊戲、接機器人）
})();
