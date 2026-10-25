# -*- coding: utf-8 -*-
"""下载并转码三首 CC0 BGM 候选，输出到 assets/audio/candidates/。

只用于试听，不自动替换正式 BGM。转成 44.1kHz 立体声 96kbps MP3，
并做 -20 LUFS 左右的响度归一，保证三首 A/B 时音量接近。
"""
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "audio" / "candidates"
TMP = Path(tempfile.gettempdir()) / "chalice_bgm_candidates"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

SOURCES = {
    "cathedral": "https://opengameart.org/sites/default/files/forest_2_0.ogg",
    "shadows": "https://opengameart.org/sites/default/files/when_the_shadows_gather_0.ogg",
}
FOREST_URL = "https://opengameart.org/sites/default/files/forest_whisper_theme.zip"


def download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["curl.exe", "-L", "-A", "Mozilla/5.0", "-o", str(dest), url],
        check=True,
    )
    if not dest.exists() or dest.stat().st_size < 2000:
        raise RuntimeError(f"下载失败或文件过小：{url}")


def duration(path: Path) -> str:
    p = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path)],
                       capture_output=True, text=True, errors="replace")
    m = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", p.stderr)
    if not m:
        return "?"
    h, mnt, sec = m.groups()
    return f"{int(h) * 60 + int(mnt)}:{int(float(sec)):02d}"


def transcode(src: Path, name: str) -> Path:
    out = OUT / f"bgm-{name}.mp3"
    subprocess.run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(src),
        "-af", "loudnorm=I=-20:TP=-3:LRA=7",
        "-ac", "2", "-ar", "44100", "-b:a", "96k",
        "-map_metadata", "-1", str(out),
    ], check=True)
    print(f"[ok] {out.relative_to(ROOT)}  {out.stat().st_size // 1024} KB  {duration(out)}")
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    TMP.mkdir(parents=True, exist_ok=True)

    for name, url in SOURCES.items():
        src = TMP / f"{name}{Path(url).suffix}"
        download(url, src)
        transcode(src, name)

    # Forest Whisper Theme 是 zip，里面有 wav + ogg；取 ogg 更省带宽
    zpath = TMP / "forest_whisper_theme.zip"
    download(FOREST_URL, zpath)
    with zipfile.ZipFile(zpath) as z:
        z.extractall(TMP / "forest_whisper")
    oggs = list((TMP / "forest_whisper").rglob("*.ogg"))
    if not oggs:
        wavs = list((TMP / "forest_whisper").rglob("*.wav"))
        if not wavs:
            raise RuntimeError("Forest Whisper 压缩包里没有音频")
        src = wavs[0]
    else:
        src = oggs[0]
    transcode(src, "forest")
    print("完成：三首候选在 assets/audio/candidates/")


if __name__ == "__main__":
    sys.exit(main())
