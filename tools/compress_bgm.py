# -*- coding: utf-8 -*-
"""把正式 BGM 压到 80 kbps 立体声；候选曲不动。"""
import os
import subprocess
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "audio" / "candidates" / "bgm-cathedral.mp3"
TMP = SRC.with_name("bgm-cathedral.80k.tmp.mp3")


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"missing {SRC}")
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    before = SRC.stat().st_size // 1024
    subprocess.run([
        ff, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(SRC),
        "-ac", "2", "-ar", "44100", "-b:a", "80k",
        "-map_metadata", "-1", str(TMP)
    ], check=True)
    os.replace(TMP, SRC)
    print(f"bgm-cathedral.mp3 {before}KB -> {SRC.stat().st_size // 1024}KB @ 80kbps")


if __name__ == "__main__":
    main()
