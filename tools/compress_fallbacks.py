# -*- coding: utf-8 -*-
"""压缩实际部署的 JPG / PNG fallback。

WebP 仍是首选的运行图；这里只把老浏览器才会用到的 fallback 压小，
不改变原图尺寸和 WebP。jet.png 保留 alpha，用调色板量化。
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BG = ROOT / "assets" / "bg"
PORTRAIT = ROOT / "assets" / "portrait"
PUZZLE = ROOT / "assets" / "puzzle"

JPG_TARGETS = [
    *sorted(BG.glob("*.jpg")),
    PORTRAIT / "mirror.jpg",
    *sorted(PUZZLE.glob("*.jpg")),
]
PNG_TARGETS = [PORTRAIT / "v1" / "jet.png"]


def kb(path: Path) -> int:
    return path.stat().st_size // 1024


def shrink_jpg(path: Path) -> None:
    before = kb(path)
    with Image.open(path) as im:
        im = im.convert("RGB")
        im.save(path, "JPEG", quality=80, optimize=True, progressive=True)
    print(f"{path.relative_to(ROOT)}  JPG {before}KB -> {kb(path)}KB")


def shrink_png(path: Path) -> None:
    before = kb(path)
    with Image.open(path) as im:
        rgba = im.convert("RGBA")
        # 先 192 色；还太大再降到 128 色
        for colors in (192, 128):
            q = rgba.quantize(colors=colors, method=Image.FASTOCTREE, dither=Image.FLOYDSTEINBERG)
            q.save(path, "PNG", optimize=True)
            if kb(path) <= 320:
                break
    print(f"{path.relative_to(ROOT)}  PNG {before}KB -> {kb(path)}KB")


def main() -> None:
    for path in JPG_TARGETS:
        if not path.exists():
            print(f"[skip] {path.relative_to(ROOT)}")
            continue
        shrink_jpg(path)
    for path in PNG_TARGETS:
        if not path.exists():
            print(f"[skip] {path.relative_to(ROOT)}")
            continue
        shrink_png(path)


if __name__ == "__main__":
    main()
