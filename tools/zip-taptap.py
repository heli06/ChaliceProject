"""把 dist-taptap/ 打成 7z，入口文件在包根（适合 H5 转 APK 的壳）。"""
from pathlib import Path
import py7zr

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "dist-taptap"
OUT = ROOT / "chalice-taptap.7z"

if not (SRC / "index.html").is_file():
    raise SystemExit("请先运行 node tools/build.mjs --audio=legal --support=off --ad=off --out=dist-taptap")

with py7zr.SevenZipFile(OUT, "w") as zf:
    for file in sorted(SRC.rglob("*")):
        if not file.is_file() or file.name == "_headers":
            continue
        zf.write(file, file.relative_to(SRC).as_posix())

print(f"{OUT.name}: {OUT.stat().st_size / 1024 / 1024:.2f} MB")
