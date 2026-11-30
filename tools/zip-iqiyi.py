"""把 dist-iqiyi/ 打成 zip，入口文件在包根（爱奇艺 H5 上传包）。"""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "dist-iqiyi"
OUT = ROOT / "chalice-iqiyi.zip"

if not (SRC / "index.html").is_file():
    raise SystemExit("请先运行 node tools/build.mjs --audio=legal --support=off --ad=iqiyi --out=dist-iqiyi")

with ZipFile(OUT, "w", ZIP_DEFLATED) as zf:
    for file in sorted(SRC.rglob("*")):
        if not file.is_file() or file.name == "_headers" or file.suffix.lower() == ".md":
            continue
        zf.write(file, file.relative_to(SRC).as_posix())

print(f"{OUT.name}: {OUT.stat().st_size / 1024 / 1024:.2f} MB")
