# -*- coding: utf-8 -*-
"""
立绘抠图对比版（v2a / v2b）——按"纯白即背景"的思路重做，直接读取原始立绘，
不复用 v1 的任何产物，方便并排对比。

v2a：min(R,G,B) >= 250 才抹掉（最保守，尽量不碰高光）
v2b：min(R,G,B) >= 243 才抹掉（更彻底，头发缝里的白点也能清干净）

流程：粗去背（四边泛洪）-> 纯白清除（全图）-> alpha 羽化 -> unpremultiply 去白边
用法：python tools/matte_variants.py

注意：v2a / v2b 只用于并排对比，游戏正式立绘是 v1（assets/portrait/v1）。
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "raw", "images")
OUT_ROOT = os.path.join(ROOT, "assets", "portrait")
QC = os.path.join(ROOT, "tools", "_qc")

PT_TARGET = (1000, 1500)
CROP_BOTTOM = 92

JOBS = [("卡娅纯白半身立绘.jpg", "kaya"), ("杰特纯白半身立绘.jpg", "jet")]
VARIANTS = {"v2a": 250, "v2b": 243}


def crop_and_fit(im):
    w, h = im.size
    im = im.crop((0, 0, w, h - CROP_BOTTOM))
    w, h = im.size
    target_ratio = 2 / 3
    if w / h > target_ratio:
        nw = int(round(h * target_ratio))
        left = (w - nw) // 2
        im = im.crop((left, 0, left + nw, h))
    else:
        im = im.crop((0, 0, w, int(round(w / target_ratio))))
    return im.resize(PT_TARGET, Image.LANCZOS)


def matte(im, white_threshold=250, flood_threshold=236):
    rgb = np.asarray(im.convert("RGB")).astype(np.float32)
    lum = rgb.max(axis=2)
    minc = rgb.min(axis=2)

    # 1) 粗去背：与画布四边连通的近白区域
    cand = minc >= flood_threshold
    labels, n = ndimage.label(cand)
    if n:
        edge_ids = set(labels[0, :]) | set(labels[-1, :]) | set(labels[:, 0]) | set(labels[:, -1])
        edge_ids.discard(0)
        bg = np.isin(labels, list(edge_ids))
    else:
        bg = np.zeros_like(cand)

    # 2) 纯白清除：任何三通道都 >= 阈值的像素都算背景（含被轮廓包死的缝隙）
    bg |= minc >= white_threshold

    alpha = np.where(bg, 0.0, 1.0).astype(np.float32)

    # 3) 羽化 + 拉对比，边缘不要糊
    alpha = ndimage.gaussian_filter(alpha, sigma=0.9)
    alpha = np.clip((alpha - 0.06) / 0.94, 0.0, 1.0)

    # 4) 去白边：反解 "前景 = (观测值 - 白*(1-a)) / a"
    a = alpha[..., None]
    unp = (rgb - 255.0 * (1.0 - a)) / np.maximum(a, 0.05)
    edge = (alpha > 0.02) & (alpha < 0.98)
    rgb_out = np.where(edge[..., None], np.clip(unp, 0, 255), rgb)

    return Image.fromarray(np.dstack([rgb_out, alpha * 255]).astype(np.uint8), "RGBA"), (alpha * 255).astype(np.uint8)


def compare_sheet(paths):
    """把 v1 / v2a / v2b × 两张立绘拼成一张暗底对比图"""
    cols, rows = 3, len(JOBS)
    tile_w, tile_h = 320, 480
    gap = 10
    sheet = Image.new("RGB", (cols * (tile_w + gap) + gap, rows * (tile_h + gap) + gap), (16, 14, 12))
    for r, (_, name) in enumerate(JOBS):
        for c, variant in enumerate(["v1", "v2a", "v2b"]):
            f = os.path.join(OUT_ROOT, variant, name + ".png")
            if not os.path.exists(f):
                continue
            fg = Image.open(f).convert("RGBA").resize((tile_w, tile_h), Image.LANCZOS)
            bg = Image.new("RGB", (tile_w, tile_h), (58, 44, 30))   # 模拟烛光下的暖暗底
            bg.paste(fg, (0, 0), fg)
            sheet.paste(bg, (gap + c * (tile_w + gap), gap + r * (tile_h + gap)))
    out = os.path.join(QC, "matte-compare.jpg")
    sheet.save(out, quality=94)
    print("对比图 ->", out)


def main():
    os.makedirs(QC, exist_ok=True)
    for variant, th in VARIANTS.items():
        outdir = os.path.join(OUT_ROOT, variant)
        os.makedirs(outdir, exist_ok=True)
        for src_name, slug in JOBS:
            im = crop_and_fit(Image.open(os.path.join(SRC_DIR, src_name)).convert("RGB"))
            out, alpha = matte(im, white_threshold=th)
            out.save(os.path.join(outdir, slug + ".png"), optimize=True)
            out.save(os.path.join(outdir, slug + ".webp"), "WEBP", quality=86, method=6)
            keep = (alpha >= 128).mean() * 100
            print(f"[{variant}] {slug} 阈值{th} 不透明 {keep:.1f}%")
    compare_sheet(None)


if __name__ == "__main__":
    main()
