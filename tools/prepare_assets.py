# -*- coding: utf-8 -*-
"""
素材预处理管线（开发期工具，不参与运行时）
1. 裁掉右下角 "豆包AI生成" 水印（裁底边，再按目标比例左右微裁，绝不做拉伸变形）
2. 统一规格：场景/过场 -> 1920x1080 (16:9)；立绘 -> 1000x1500 (2:3)
3. 立绘去白底：从四周泛洪，只保留与边界连通的近白区域 -> 生成带 alpha 的 PNG，并做去白边处理
4. 从外帐底图裁出"圣杯旗帜"特写，作为拼豆密码锁的图案提示
用法：python tools/prepare_assets.py
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
SRC_DIR = os.path.join(ROOT, "raw", "images")   # 原始素材（含豆包水印）

# ---------------- 配置 ----------------
BG_TARGET = (1920, 1080)      # 场景/过场底图统一规格
PT_TARGET = (1000, 1500)      # 立绘统一规格
CROP_BOTTOM_BG = 86           # 底图裁掉的底边像素（水印所在带）
CROP_BOTTOM_PT = 92           # 立绘裁掉的底边像素

# 源文件 -> (输出相对路径, 类型)
# 立绘正式版 = v1（作者选定）；v2a / v2b 只是 tools/matte_variants.py 的抠图对比产物，不参与游戏
JOBS = [
    ("内帐1.jpg",           "bg/inner-tent.jpg",      "bg"),
    ("外帐1.jpg",           "bg/outer-tent.jpg",      "bg"),
    ("圣餐礼.jpg",          "bg/communion.jpg",       "bg"),
    ("杰特凝视特写.jpg",     "bg/jet-gaze.jpg",        "bg"),
    ("石板飘浮镜头.jpg",     "bg/tablet.jpg",          "bg"),
    ("卡娅纯白半身立绘.jpg", "portrait/v1/kaya.png",   "alpha"),
    ("杰特纯白半身立绘.jpg", "portrait/v1/jet.png",    "alpha"),
    ("卡娅镜中倒影.jpg",     "portrait/mirror.jpg",    "pt"),  # 暗场特写，按立绘规格裁切（不抠图）
]


def crop_watermark(im: Image.Image, bottom: int) -> Image.Image:
    """裁掉底边水印带，返回裁后图像"""
    w, h = im.size
    return im.crop((0, 0, w, h - bottom))


def fit_aspect(im: Image.Image, target_ratio: float) -> Image.Image:
    """居中裁切到目标宽高比（只裁不拉伸）"""
    w, h = im.size
    ratio = w / h
    if ratio > target_ratio:                      # 太宽 -> 裁左右
        new_w = int(round(h * target_ratio))
        left = (w - new_w) // 2
        return im.crop((left, 0, left + new_w, h))
    new_h = int(round(w / target_ratio))          # 太高 -> 裁上下（从底部裁，保留人物头部空间）
    return im.crop((0, 0, w, new_h))


def remove_white_bg(im: Image.Image, near_white=220, chroma_max=18, notch_reach=14) -> Image.Image:
    """
    去白底（三档判定，避免头发尖之间的白色缝隙残留成"白边"）：
      1) 与图像边界连通的近白区域 -> 必然是背景
      2) 被人物轮廓包围、但距背景 <= notch_reach 像素的近白小洞（发丝缝、腋下缝隙）-> 也算背景
      3) 其余封闭的近白区域（眼白、白色绷带、衣料高光）-> 保留
    边缘再做"按白度估 alpha"的羽化 + unpremultiply 去白边。
    """
    rgb = np.asarray(im.convert("RGB")).astype(np.float32)
    lum = rgb.max(axis=2)
    chroma = rgb.max(axis=2) - rgb.min(axis=2)

    candidate = (lum >= near_white) & (chroma <= chroma_max)

    labels, count = ndimage.label(candidate)
    if count == 0:
        return im

    border_labels = set(labels[0, :]) | set(labels[-1, :]) | set(labels[:, 0]) | set(labels[:, -1])
    border_labels.discard(0)
    bg = np.isin(labels, list(border_labels)) if border_labels else np.zeros_like(candidate)

    # 距离变换：每个像素到"已知背景"的最短距离，用于判断封闭白洞是否贴着轮廓
    if bg.any():
        dist = ndimage.distance_transform_edt(~bg)
        hole_ids = np.unique(labels[~bg])
        for lid in hole_ids:
            if lid == 0:
                continue
            comp = labels == lid
            if dist[comp].min() <= notch_reach:      # 贴着轮廓的白洞 -> 背景
                bg |= comp

    # 被轮廓完全包住的大片纯白（手臂与躯干之间的腋下空隙）也要判为背景：
    # 判据是"面积大 + 亮度高 + 高度均匀"，眼白/白绷带/衣料高光都有明暗过渡，不会被误伤
    rest_labels, rest_count = ndimage.label(candidate & ~bg)
    for lid in range(1, rest_count + 1):
        comp = rest_labels == lid
        area = int(comp.sum())
        if area < 300:
            continue
        vals = lum[comp]
        if vals.mean() >= 228 and vals.std() <= 9.5:
            bg |= comp

    # ---- 生成 alpha ----
    alpha = np.ones(lum.shape, dtype=np.float32)
    alpha[bg] = 0.0

    # 轮廓外 3px 的"未知环"：越白越透明，用白度线性估计，吃掉残留的浅灰描边
    ring = ndimage.binary_dilation(bg, iterations=3) & ~bg
    whiteness = np.clip((242.0 - lum) / 46.0, 0.0, 1.0)
    alpha[ring] = whiteness[ring]

    alpha = ndimage.gaussian_filter(alpha, sigma=0.9)
    alpha = np.clip((alpha - 0.05) / 0.95, 0.0, 1.0)

    # 去白边：对半透明边缘像素反解 "前景 = (观测值 - 白色*(1-a)) / a"
    a = alpha[..., None]
    safe = np.maximum(a, 0.05)
    unpremul = (rgb - 255.0 * (1.0 - a)) / safe
    edge = (alpha > 0.02) & (alpha < 0.98)
    rgb_out = np.where(edge[..., None], np.clip(unpremul, 0, 255), rgb)

    # ---- 纯白清除（收尾）----
    # 插画里几乎不会有"三通道都 >= 243"的纯白（高光也带冷暖偏色），
    # 而 AI 生图的背景是标准白，所以剩下的纯白点一定是没抠净的背景，直接抹成透明。
    pure_white = rgb_out.min(axis=2) >= 243
    if pure_white.any():
        mask = alpha.copy()
        mask[pure_white] = 0.0
        mask = ndimage.gaussian_filter(mask, sigma=0.7)      # 边缘留 1px 过渡，避免硬锯齿
        alpha = np.minimum(alpha, mask)

    out = np.dstack([rgb_out, alpha * 255.0]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def crop_chalice_banner(src_path: str, out_path: str):
    """从外帐底图里定位红色圣杯旗帜并裁成特写（作为拼豆密码锁的图案依据）"""
    im = Image.open(src_path).convert("RGB")
    arr = np.asarray(im).astype(int)
    h, w, _ = arr.shape
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    # 只在左上角区域里找暗红色旗帜（避开长凳上的血迹与红布），阈值按实际采样放宽
    mask = (r > 45) & (r - g > 12) & (r - b > 12)
    mask[int(h * 0.55):, :] = False
    mask[:, int(w * 0.32):] = False
    mask = ndimage.binary_opening(mask, iterations=3)
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        print("  [跳过] 未定位到旗帜")
        return
    # 用分位数收缩边界，避免零星噪点把裁剪框撑大
    x0, x1 = np.percentile(xs, 1), np.percentile(xs, 99)
    y0, y1 = np.percentile(ys, 1), np.percentile(ys, 99)
    x0, x1, y0, y1 = int(x0), int(x1), int(y0), int(y1)
    pad_x, pad_y = int((x1 - x0) * 0.12), int((y1 - y0) * 0.10)
    box = (max(0, x0 - pad_x), max(0, y0 - pad_y), min(w, x1 + pad_x), min(h, y1 + pad_y))
    banner = im.crop(box)
    bw, bh = banner.size
    scale = 620 / bw
    banner = banner.resize((620, int(round(bh * scale))), Image.LANCZOS)
    # 去掉边缘带进来的帐篷顶与床铺，只留旗面
    w2, h2 = banner.size
    banner = banner.crop((int(w2 * 0.01), int(h2 * 0.035), int(w2 * 0.99), int(h2 * 0.94)))
    banner.save(out_path, quality=90)
    print(f"  圣杯旗帜特写 {box} -> {banner.size}")


def main():
    os.makedirs(os.path.join(ASSETS, "bg"), exist_ok=True)
    os.makedirs(os.path.join(ASSETS, "portrait", "v1"), exist_ok=True)
    os.makedirs(os.path.join(ASSETS, "puzzle"), exist_ok=True)

    for src_name, rel_out, kind in JOBS:
        src = os.path.join(SRC_DIR, src_name)
        dst = os.path.join(ASSETS, rel_out).replace("\\", "/")
        if not os.path.exists(src):
            print(f"[缺失] {src_name}")
            continue
        im = Image.open(src).convert("RGB")
        bottom = CROP_BOTTOM_BG if kind == "bg" else CROP_BOTTOM_PT
        im = crop_watermark(im, bottom)

        if kind == "bg":
            im = fit_aspect(im, 16 / 9)
            im = im.resize(BG_TARGET, Image.LANCZOS)
            im.save(dst, quality=90, subsampling=1, optimize=True)
            print(f"[背景] {src_name} -> {rel_out} {im.size}")
        elif kind == "pt":
            im = fit_aspect(im, 2 / 3)
            im = im.resize(PT_TARGET, Image.LANCZOS)
            im.save(dst, quality=90, subsampling=1, optimize=True)
            print(f"[特写] {src_name} -> {rel_out} {im.size}")
        else:
            im = fit_aspect(im, 2 / 3)
            im = im.resize(PT_TARGET, Image.LANCZOS)
            im = remove_white_bg(im)
            im.save(dst, optimize=True)
            # 同时导出 WebP（体积约为 PNG 的 1/8），运行时优先用 WebP，PNG 作为回退
            im.save(dst.replace(".png", ".webp"), "WEBP", quality=86, method=6)
            cov = np.asarray(im)[..., 3]
            print(f"[立绘] {src_name} -> {rel_out} {im.size} 不透明像素占比 {100*(cov>128).mean():.1f}%")

    crop_chalice_banner(os.path.join(SRC_DIR, "外帐1.jpg"), os.path.join(ASSETS, "puzzle", "chalice-banner.jpg"))


if __name__ == "__main__":
    main()
