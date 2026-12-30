"""把遊戲裡用到的 emoji 換成統一的 Twemoji 圖檔（每台電腦看起來都一樣）。

用法（在專案資料夾執行）：
    .venv\\Scripts\\python.exe tools\\fetch_emoji.py

會做的事：
1. 掃描 index.html、common/、games/ 裡所有的 emoji
2. 缺少的圖檔從 Twemoji 下載到 assets/emoji/（已經有的不會重抓）
3. 重新產生 assets/emoji/list.js（網頁靠它知道哪些 emoji 有圖可換）

題庫新增了 emoji 之後，再跑一次就好。Twemoji 沒有的符號（例如 ★ ☰ ⛶）會跳過，照舊用文字顯示。
"""
from __future__ import annotations

import sys
import urllib.error
import urllib.request
from pathlib import Path

VERSION = '17.0.3'
URL = f'https://cdn.jsdelivr.net/gh/jdecked/twemoji@{VERSION}/assets/svg/{{}}.svg'

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'emoji'
SOURCES = [ROOT / 'index.html', *sorted((ROOT / 'common').glob('*.js')), *sorted((ROOT / 'games').glob('*.js'))]

ZWJ, VS16, KEYCAP = '\u200d', '\ufe0f', '\u20e3'


def is_pict(c: str) -> bool:
    o = ord(c)
    return (0x1F000 <= o <= 0x1FAFF or 0x2190 <= o <= 0x2BFF or o in (0xA9, 0xAE, 0x203C, 0x2049, 0x2122, 0x2139, 0x3030, 0x303D, 0x3297, 0x3299))


def is_mod(c: str) -> bool:
    return 0x1F3FB <= ord(c) <= 0x1F3FF


def is_ri(c: str) -> bool:
    return 0x1F1E6 <= ord(c) <= 0x1F1FF


def find_emoji(text: str) -> set[str]:
    """把文字裡的 emoji（含 ❤️、👨‍👩‍👧、🇹🇼、1️⃣ 這類組合）一個一個找出來"""
    found, i, n = set(), 0, len(text)
    while i < n:
        c = text[i]
        if c in '#*0123456789' and text[i + 1:i + 3] == VS16 + KEYCAP:
            found.add(text[i:i + 3]); i += 3; continue
        if is_ri(c) and i + 1 < n and is_ri(text[i + 1]):
            found.add(text[i:i + 2]); i += 2; continue
        if not is_pict(c) or is_mod(c):
            i += 1; continue
        j = i + 1
        while j < n:
            if text[j] == VS16 or is_mod(text[j]):
                j += 1
            elif text[j] == ZWJ and j + 1 < n and is_pict(text[j + 1]):
                j += 2
            else:
                break
        found.add(text[i:j]); i = j
    return found


def code_of(emoji: str) -> str:
    """Twemoji 的檔名規則：沒有 ZWJ 的話拿掉 FE0F，再把每個字的 16 進位用 - 接起來"""
    if ZWJ not in emoji:
        emoji = emoji.replace(VS16, '')
    return '-'.join(f'{ord(c):x}' for c in emoji)


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    wanted: dict[str, str] = {}
    for path in SOURCES:
        for e in find_emoji(path.read_text(encoding='utf-8')):
            wanted.setdefault(code_of(e), e)

    got, skipped = 0, []
    for code, e in sorted(wanted.items()):
        target = OUT / f'{code}.svg'
        if target.exists():
            continue
        try:
            with urllib.request.urlopen(URL.format(code), timeout=20) as r:
                target.write_bytes(r.read())
            got += 1
        except urllib.error.HTTPError as err:
            if err.code != 404:
                raise
            skipped.append(e)

    have = sorted(p.stem for p in OUT.glob('*.svg'))
    (OUT / 'list.js').write_text(
        '// 由 tools/fetch_emoji.py 自動產生，不要手動改。網頁靠這份清單知道哪些 emoji 有圖。\n'
        f"window.KID_EMOJI = '{' '.join(have)}';\n",
        encoding='utf-8')

    print(f'用到 {len(wanted)} 種 emoji，新下載 {got} 張，資料夾裡共有 {len(have)} 張圖。')
    if skipped:
        print('Twemoji 沒有、維持文字顯示：', ' '.join(skipped))
    return 0


if __name__ == '__main__':
    sys.exit(main())
