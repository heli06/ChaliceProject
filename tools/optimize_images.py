# -*- coding: utf-8 -*-
"""把实际用到的 JPG/PNG 资源另存为 WebP，原文件保留作 fallback。

只在本地跑；Netlify / Vercel 构建时直接复制已经生成的 .webp 和原图。
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TARGETS = [
    *sorted((ROOT / "assets" / "bg").glob("*.jpg")),
    ROOT / "assets" / "portrait" / "mirror.jpg",
    *sorted((ROOT / "assets" / "puzzle").glob("*.jpg")),
]


def convert(path: Path) -> None:
    out = path.with_suffix(".webp")
    with Image.open(path) as im:
        im = im.convert("RGB")
        im.save(out, "WEBP", quality=82, method=6)
    print(f"{path.relative_to(ROOT)} -> {out.relative_to(ROOT)}  "
          f"{path.stat().st_size // 1024}KB -> {out.stat().st_size // 1024}KB")


def main() -> None:
    for path in TARGETS:
        if not path.exists():
            print(f"[skip] {path.relative_to(ROOT)}")
            continue
        convert(path)


if __name__ == "__main__":
    main()
