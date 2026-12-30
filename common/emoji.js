// emoji.js：把畫面上的 emoji 換成圖檔，讓每台電腦（Windows、Mac、平板）看起來都一樣。
//
// 找圖的順序：
//   1. assets/icons/map.js 裡手動指定的圖
//   2. 「我的圖案」資料夾裡的圖：檔名用中文或英文名字（清單在 assets/emoji/names.js），
//      例如 我的圖案/蘋果.png。放進去、重新整理就會換上，不用改程式。
//   3. assets/emoji/ 裡的 Twemoji 圖（清單在 assets/emoji/list.js，用 tools/fetch_emoji.py 產生）
//   4. 都沒有就維持原本的 emoji 文字
//
// 做法：emoji 文字留在原處（只是看不見），圖用背景畫上去。
// 所以程式裡用 textContent 比對答案（例如 b.textContent === q.answer）完全不受影響。
// 畫面有新東西時會自動換，其他檔案都不用改。
(() => {
'use strict';
const ZWJ = '\u200d';
const MY = '我的圖案/';
const EXTS = ['png', 'webp', 'svg'];
const RE = /\p{RI}\p{RI}|[#*0-9]\uFE0F\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{EMod})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{EMod})?)*/gu;
// ▶ ✔ ↔ 這類符號預設是「文字」，後面沒加 FE0F 就照舊當文字（除非「我的圖案」裡有它的圖）
const COLORFUL = /^\p{Emoji_Presentation}|[\uFE0F\u200D\u20E3]|\p{EMod}|\p{RI}/u;
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'TITLE', 'NOSCRIPT']);

/** 跟 tools/fetch_emoji.py 同一套檔名規則 */
const codeOf = (e) => [...(e.includes(ZWJ) ? e : e.replace(/\uFE0F/g, ''))].map((c) => c.codePointAt(0).toString(16)).join('-');

const twemoji = new Set((window.KID_EMOJI || '').split(' ').filter(Boolean));
const custom = new Map(Object.entries(window.KID_ICONS || {}).map(([e, file]) => [codeOf(e), `assets/icons/${file}`]));
const NAMES = Object.fromEntries((window.KID_EMOJI_NAMES || []).filter(([c]) => c !== '#'));

// ---------------------------------------------------------------- 「我的圖案」資料夾
// 網頁不能列出資料夾裡有什麼，所以畫面上出現某個 emoji 時，才依序試它的每個檔名。
// mine：code → 找到的路徑；或 null 表示試過都沒有；undefined 表示還沒試
const mine = new Map();
const tryLoad = (src) => new Promise((ok) => {
  const img = new Image();
  img.onload = () => ok(true);
  img.onerror = () => ok(false);
  img.src = encodeURI(src);
});
const lookMine = async (code) => {
  if (mine.has(code)) return;
  mine.set(code, null);
  const names = [...(NAMES[code] || '').split(' ').filter(Boolean), code];
  for (const name of names) {
    for (const ext of EXTS) {
      const src = MY + name + '.' + ext;
      if (await tryLoad(src)) {
        mine.set(code, src);
        // 已經畫上 Twemoji 的換成自己的圖；原本是文字的（▶ 這類）整頁重掃一次
        document.querySelectorAll(`.emo[data-c="${code}"]`).forEach(setPic);
        fixTree(document.body);
        return;
      }
    }
  }
};

/** 這個 emoji 現在要用哪張圖；沒有圖就回傳 null */
const srcOf = (e) => {
  const code = codeOf(e);
  if (custom.has(code)) return custom.get(code);
  if (mine.get(code)) return mine.get(code);
  if (!mine.has(code)) lookMine(code);
  if (COLORFUL.test(e) && twemoji.has(code)) return `assets/emoji/${code}.svg`;
  return null;
};

const setPic = (box) => {
  const src = srcOf(box.dataset.e);
  box.style.backgroundImage = `url("${encodeURI(src)}")`;
  box.classList.toggle('emo-own', !src.startsWith('assets/emoji/'));
};

const wrap = (e) => {
  const box = document.createElement('span');
  box.className = 'emo';
  box.dataset.c = codeOf(e);
  box.dataset.e = e;
  const t = document.createElement('span');
  t.className = 'emo-t';
  t.textContent = e;
  box.append(t);
  setPic(box);
  return box;
};

const fixText = (node) => {
  const text = node.nodeValue;
  if (!text || text.length > 5000) return;
  const parent = node.parentNode;
  if (!parent || parent.nodeType !== 1 || SKIP.has(parent.nodeName) || parent.closest('.emo, [contenteditable], svg, .no-emo')) return;
  RE.lastIndex = 0;
  let m, last = 0, frag = null;
  while ((m = RE.exec(text))) {
    if (!srcOf(m[0])) continue;
    frag = frag || document.createDocumentFragment();
    if (m.index > last) frag.append(text.slice(last, m.index));
    frag.append(wrap(m[0]));
    last = m.index + m[0].length;
  }
  if (!frag) return;
  if (last < text.length) frag.append(text.slice(last));
  parent.replaceChild(frag, node);
};

const fixTree = (root) => {
  if (root.nodeType === 3) return fixText(root);
  if (root.nodeType !== 1 || SKIP.has(root.nodeName) || root.classList?.contains('emo')) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) list.push(n);
  list.forEach(fixText);
};

const Kid = (window.Kid = window.Kid || {});
/** 手動換某一塊（一般不用叫，畫面變動會自動換）；codeOf 給「圖案清單.html」用 */
Kid.emoji = { fix: fixTree, srcOf, codeOf };

// 先試讀一張圖：讀不到（例如舊版伺服器沒有提供圖檔）就整個不換，維持原本的 emoji 文字，免得圖示變空白
tryLoad(`assets/emoji/${twemoji.values().next().value || '2b50'}.svg`).then((ok) => {
  if (!ok) { console.warn('emoji.js：讀不到 assets/emoji/ 的圖，維持原本的 emoji'); return; }
  fixTree(document.body);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') fixText(r.target);
      else r.addedNodes.forEach(fixTree);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
});
})();
