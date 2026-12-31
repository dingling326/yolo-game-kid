"""把白底的原圖去背、裁切、縮成遊戲用的圖示，放進「我的圖案」資料夾。

（已經是透明背景的圖不用跑這個，直接放進「我的圖案」就好。）

用法（在專案資料夾執行）：
    .venv\\Scripts\\python.exe tools\\make_icons.py            處理 icons_raw/ 裡新的或改過的圖
    .venv\\Scripts\\python.exe tools\\make_icons.py --force    全部重做
    .venv\\Scripts\\python.exe tools\\make_icons.py --ai       改用 AI 去背（要先 pip install rembg，第一次會下載約 170MB 模型）

資料夾：
    icons_raw/蘋果.jpg     ← 原圖（jpg、png、webp 都可以；放子資料夾也行，例如 icons_raw/english/apple.png）
    我的圖案/蘋果.png       ← 做好的 256×256 透明 PNG，遊戲重新整理就會用

檔名要用「我的圖案/圖案清單.html」查到的名字（中文、英文或代碼）。

去背方式（預設）：從圖片四邊把白色背景「倒掉」，遇到外框就停，
所以白色的羊、蛋、牛奶不會被挖空（前提是物件有外框，PROMPTS.md 的風格有要求）。
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'icons_raw'
OUT = ROOT / '我的圖案'
NAMES_JS = ROOT / 'assets' / 'emoji' / 'names.js'
SIZE = 256          # 輸出邊長
PAD = 0.06          # 四邊留白（佔邊長的比例）
EXTS = {'.png', '.jpg', '.jpeg', '.webp'}


# ---------------------------------------------------------------- 檔名對不對
def known_names() -> set[str]:
    """names.js 裡所有可以用的檔名（中文、英文、代碼）"""
    text = NAMES_JS.read_text(encoding='utf-8')
    out = set()
    for code, names in re.findall(r"\['([0-9a-f-]+)',\s*'([^']*)'\]", text):
        out.add(code)
        out.update(names.split())
    out.update((ROOT / 'assets' / 'emoji' / 'list.js').read_text(encoding='utf-8').split("'")[1].split())
    return out


# ---------------------------------------------------------------- 去背
def read_image(path: Path) -> np.ndarray:
    """讀成 BGRA（cv2.imread 不吃中文路徑，所以用 imdecode）"""
    img = cv2.imdecode(np.fromfile(str(path), dtype=np.uint8), cv2.IMREAD_UNCHANGED)
    if img is None:
        raise ValueError('讀不到圖')
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGRA)
    elif img.shape[2] == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
    return img


def cut_white(img: np.ndarray, tol: int = 18) -> np.ndarray:
    """把和四邊相連的白色背景變透明，邊緣做柔化、去掉白邊"""
    bgr = img[:, :, :3]
    h, w = bgr.shape[:2]
    if img[:, :, 3].min() < 250:                 # 原本就是透明背景：不用再去
        return img

    # 1. 從四邊每一個接近白色的點開始填色，找出「背景」
    near_white = (bgr.min(axis=2) >= 255 - tol * 2).astype(np.uint8)
    n, labels = cv2.connectedComponents(near_white, connectivity=4)
    edge_labels = set(np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]])))
    edge_labels.discard(0)
    bg = np.isin(labels, list(edge_labels))

    # 2. 背景旁邊 2px 的一圈做半透明：越白越透明，並把混進去的白色扣掉
    band = cv2.dilate(bg.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & ~bg
    light = bgr.min(axis=2).astype(np.float32)
    alpha = np.ones((h, w), np.float32)
    alpha[bg] = 0
    lo = 255 - tol * 6
    alpha[band] = np.clip((255 - light[band]) / (255 - lo), 0, 1)

    out = img.copy().astype(np.float32)
    a = alpha[..., None]
    safe = np.maximum(a, 1e-3)
    out[:, :, :3] = np.where(a > 0, np.clip((out[:, :, :3] - (1 - a) * 255) / safe, 0, 255), 0)
    out[:, :, 3] = alpha * 255
    return out.astype(np.uint8)


def cut_ai(img: np.ndarray) -> np.ndarray:
    try:
        from rembg import remove
    except ImportError:
        sys.exit('要用 --ai 請先安裝：.venv\\Scripts\\python.exe -m pip install rembg')
    rgba = cv2.cvtColor(img, cv2.COLOR_BGRA2RGBA)
    res = remove(rgba)
    return cv2.cvtColor(np.asarray(res), cv2.COLOR_RGBA2BGRA)


def fit_square(img: np.ndarray) -> np.ndarray:
    """裁掉透明的空白，置中放進正方形，縮成 SIZE×SIZE"""
    ys, xs = np.where(img[:, :, 3] > 8)
    if len(xs) == 0:
        raise ValueError('去背後整張都空了（背景可能不是白色，試試 --ai）')
    crop = img[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = crop.shape[:2]
    side = int(max(h, w) / (1 - PAD * 2))
    canvas = np.zeros((side, side, 4), np.uint8)
    y0, x0 = (side - h) // 2, (side - w) // 2
    canvas[y0:y0 + h, x0:x0 + w] = crop
    # 先乘上透明度再縮小，邊緣才不會出現黑邊
    f = canvas.astype(np.float32)
    f[:, :, :3] *= f[:, :, 3:] / 255
    small = cv2.resize(f, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
    a = small[:, :, 3:]
    small[:, :, :3] = np.where(a > 0, small[:, :, :3] * 255 / np.maximum(a, 1e-3), 0)
    return np.clip(small, 0, 255).astype(np.uint8)


def save_png(img: np.ndarray, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    ok, buf = cv2.imencode('.png', img, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    if not ok:
        raise ValueError('存不了 PNG')
    buf.tofile(str(path))


# ---------------------------------------------------------------- 主程式
def main() -> int:
    ap = argparse.ArgumentParser(description='白底原圖 → 去背 → 256px 透明 PNG → 我的圖案/')
    ap.add_argument('--force', action='store_true', help='已經做過的也重做')
    ap.add_argument('--ai', action='store_true', help='用 rembg AI 去背（物件沒有外框、背景不是純白時用）')
    args = ap.parse_args()

    RAW.mkdir(exist_ok=True)
    OUT.mkdir(exist_ok=True)
    names = known_names()
    done, skipped, problems = 0, 0, []
    for src in sorted(p for p in RAW.rglob('*') if p.is_file() and p.suffix.lower() in EXTS):
        stem = src.stem
        dst = OUT / f'{stem}.png'
        label = src.relative_to(RAW).as_posix()
        if stem not in names:
            problems.append(f'{label}：「{stem}」不是清單裡的檔名（到 我的圖案/圖案清單.html 查）')
            continue
        if dst.exists() and not args.force and dst.stat().st_mtime >= src.stat().st_mtime:
            skipped += 1
            continue
        try:
            img = read_image(src)
            img = cut_ai(img) if args.ai else cut_white(img)
            save_png(fit_square(img), dst)
            done += 1
            print(f'  ✓ {label} → 我的圖案/{dst.name}')
        except Exception as err:            # 一張壞掉不影響其他張
            problems.append(f'{label}：{err}')

    print(f'新做 {done} 張，略過 {skipped} 張（沒有改過）。')
    for p in problems:
        print('  ✗', p)
    if done:
        print('打開 我的圖案/圖案清單.html 檢查（綠框就是換好的），再重新整理遊戲。')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())