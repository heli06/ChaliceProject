# -*- coding: utf-8 -*-
"""
合成第一章需要的几个"物理采样不好找"的音效（全部用 numpy 现场算，再交给 ffmpeg 转 mp3）。
输出：assets/audio/{fire-ignite, whiteout, hum, wind, wind-2, wind-3, bead-set}.mp3
用法：python tools/gen_sfx.py            # 全部重做
      python tools/gen_sfx.py wind wind-2 # 只重做指定的几个
"""
import os
import sys
import subprocess
import numpy as np
import imageio_ffmpeg

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "audio")


def lowpass(x, cutoff):
    """一阶低通（用递推实现，够用且不用 scipy）"""
    a = np.exp(-2.0 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def lowpass_fast(x, cutoff):
    """频域低通，速度远快于一阶递推，音色略硬但听不出差别"""
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(len(x), 1.0 / SR)
    spec *= 1.0 / (1.0 + (freqs / cutoff) ** 2)
    return np.fft.irfft(spec, n=len(x))


def highpass_fast(x, cutoff):
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(len(x), 1.0 / SR)
    spec *= (freqs / cutoff) ** 2 / (1.0 + (freqs / cutoff) ** 2)
    return np.fft.irfft(spec, n=len(x))


def normalize(x, peak=0.9):
    m = np.max(np.abs(x)) or 1.0
    return x / m * peak


def fade(x, fin=0.01, fout=0.05):
    n = len(x)
    a = int(fin * SR)
    b = int(fout * SR)
    if a:
        x[:a] *= np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def fire_ignite(dur=1.3):
    """点燃：一口气的"呼" + 几声细碎爆响"""
    n = int(dur * SR)
    rng = np.random.default_rng(7)
    noise = rng.standard_normal(n)

    # 主体：先高频再迅速闷下去的气流
    body = lowpass_fast(noise, 1800)
    env = np.exp(-3.2 * np.linspace(0, 1, n)) * (1 - np.exp(-np.linspace(0, 1, n) * 40))
    body = body * env * 0.8

    # 爆响：指数衰减的短脉冲，随机分布在前 0.7s
    crackle = np.zeros(n)
    for _ in range(14):
        pos = int(rng.uniform(0.01, 0.7) * SR)
        ln = int(rng.uniform(0.004, 0.02) * SR)
        if pos + ln >= n:
            continue
        seg = rng.standard_normal(ln) * np.exp(-np.linspace(0, 6, ln))
        crackle[pos:pos + ln] += seg * rng.uniform(0.25, 0.9)

    x = body + highpass_fast(crackle, 900) * 0.6
    return fade(normalize(x, 0.85), 0.005, 0.25)


def whiteout(dur=5.0):
    """白光过曝：缓慢上升的噪声洪流 + 逐渐失谐的高频泛音"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(11)
    noise = rng.standard_normal(n)

    rise = (t / dur) ** 2.6                       # 后段猛然涌起
    band = lowpass_fast(noise, 900)
    band = band * (0.35 + 0.65 * rise)
    air = highpass_fast(noise, 4000) * rise * 0.5

    # 泛音层：三路正弦轻微失谐，模拟"非人间的和声"
    tone = np.zeros(n)
    for f, det in [(196.0, 0.0), (294.0, 1.7), (392.0, -2.3), (588.0, 3.1)]:
        tone += np.sin(2 * np.pi * (f + det) * t + rng.uniform(0, 6))
    tone /= 4
    tone *= (0.15 + 0.85 * rise) * (1 + 0.15 * np.sin(2 * np.pi * 5.5 * t))

    x = band * 0.7 + air * 0.5 + tone * 0.55
    # 结尾留一点余响，避免"啪"地截断
    tail = np.exp(-np.maximum(0, t - (dur - 0.9)) * 3.0)
    x *= np.minimum(1.0, tail + 0.25)
    return fade(normalize(x, 0.92), 0.02, 0.5)


def hum(dur=3.2):
    """石板的空灵嗡鸣：低频双音 + 极轻的金属泛音"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    x = (np.sin(2 * np.pi * 62 * t) * 0.55 +
         np.sin(2 * np.pi * 93.5 * t) * 0.3 +
         np.sin(2 * np.pi * 186 * t) * 0.12)
    x *= 0.6 + 0.4 * np.sin(2 * np.pi * 6.5 * t)      # 缓慢呼吸
    x += np.random.default_rng(3).standard_normal(n) * 0.02
    x = lowpass_fast(x, 3000)
    x *= np.minimum(1.0, np.minimum(t / 0.4, (dur - t) / 0.9))
    return fade(normalize(x, 0.8), 0.05, 0.4)


def bead_set(dur=0.11, f0=2360):
    """一颗珠子落进木盘：极短的噪声头 + 两三个不正谐分音，靠播放速率分音高"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(311)

    # 落座的那一下：宽带噪声，衰减极快
    click = rng.standard_normal(n) * np.exp(-t * 150) * 0.5

    # 珠子自身的"叮"：三个不成整数比的分音
    tone = (np.sin(2 * np.pi * f0 * t) * 0.6
            + np.sin(2 * np.pi * f0 * 1.51 * t) * 0.3
            + np.sin(2 * np.pi * f0 * 2.34 * t) * 0.16) * np.exp(-t * 46)

    x = click + tone
    return fade(normalize(x, 0.55), 0.001, 0.02)


def alarm(dur=2.8):
    """手机闹钟：两音交替的短促蜂鸣，响 2.8 秒后由结局层掐断"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    x = np.zeros(n)
    period = 0.5
    for start in np.arange(0, dur, period):
        i0 = int(start * SR)
        i1 = min(n, int((start + 0.34) * SR))
        if i1 <= i0:
            continue
        tt = np.arange(i1 - i0) / SR
        tone = np.where((tt % 0.34) < 0.17,
                        np.sin(2 * np.pi * 880 * tt),
                        np.sin(2 * np.pi * 1175 * tt))
        env = np.minimum(1, tt / 0.008) * np.minimum(1, np.maximum(0, (0.34 - tt) / 0.02))
        x[i0:i1] += tone * env * 0.55
    x *= 1 + 0.05 * np.sin(2 * np.pi * 8 * t)
    return fade(normalize(x, 0.7), 0.004, 0.02)


def blade_draw(dur=0.6):
    """拔剑：由闷到亮的金属摩擦 + 两三个高频余振"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(913)
    noise = rng.standard_normal(n)

    # 摩擦：暗噪声渐弱、亮噪声渐强，听着像剑从鞘里滑出来
    dark = lowpass_fast(noise, 1100) * np.linspace(1.0, 0.25, n)
    bright = highpass_fast(noise, 1700) * np.linspace(0.2, 1.0, n)
    scrape = (dark + bright) * np.minimum(1, t / 0.04) * np.exp(-t * 2.6)

    # 金属余振：两个不正谐的高频，衰减比摩擦快
    ring = (np.sin(2 * np.pi * 3150 * t) * 0.22
            + np.sin(2 * np.pi * 5070 * t) * 0.12) * np.exp(-t * 7)

    return fade(normalize((scrape + ring) * 0.8, 0.7), 0.004, 0.14)


def blade_stab(dur=0.5):
    """闷响：低频冲击 + 一记被压住的破空声"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(77)

    thud = (np.sin(2 * np.pi * 62 * t) * 0.85
            + np.sin(2 * np.pi * 93 * t) * 0.35) * np.exp(-t * 13)
    burst = lowpass_fast(rng.standard_normal(n), 900) * np.exp(-t * 42) * 0.9

    return fade(normalize(thud + burst, 0.85), 0.002, 0.14)


def wind(dur=6.4, seed=23, body_cut=420, gust_period=0.17, gust2_period=0.43, leaf_period=0.37):
    """一阵风：低频气流打底，阵风包络忽强忽弱，高频带一点枯草沙沙。

    换个 seed / 时长 / 滤波截止与阵风周期，就是另一阵听起来不一样的风。
    """
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(n)

    body = lowpass_fast(noise, body_cut) * 2.2
    # 两段不同周期的阵风叠在一起，听起来不像循环
    gust = 0.3 + 0.7 * (0.5 + 0.5 * np.sin(2 * np.pi * gust_period * t + 1.1)) ** 2
    gust *= 0.55 + 0.45 * (0.5 + 0.5 * np.sin(2 * np.pi * gust2_period * t + 2.7))
    leaf = highpass_fast(noise, 2400) * 0.16 * (0.3 + 0.7 * np.sin(2 * np.pi * leaf_period * t + 0.4) ** 2)

    x = (body + leaf) * gust
    x *= np.minimum(1.0, np.minimum(t / 0.9, (dur - t) / 1.3))
    return fade(normalize(x, 0.72), 0.03, 0.55)


def _metal_partials(t, partials, decay):
    """一组不正谐的金属分音，指数衰减"""
    x = np.zeros(len(t))
    for i, (f, a) in enumerate(partials):
        x += a * np.sin(2 * np.pi * f * t + i * 1.37) * np.exp(-t * decay * (1 + i * 0.18))
    return x


def brass_tick(dur=0.13):
    """刻度上的一声轻响：极短的高频脉冲，尾音带一点铜味"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(19)

    click = rng.standard_normal(n) * np.exp(-t * 110)
    click = highpass_fast(click, 2400) * 0.9
    ring = _metal_partials(t, [(2380, .5), (3410, .28), (4870, .14)], 30) * 0.16
    return fade(normalize(click + ring, 0.5), 0.002, 0.03)


def brass_lock(dur=0.42):
    """卡榫咬合：两下脆响，随后一声闷实的落座"""
    n = int(dur * SR)

    def put(buf, t0, seg):
        i = int(t0 * SR)
        m = min(len(seg), len(buf) - i)
        if m > 0:
            buf[i:i + m] += seg[:m]

    x = np.zeros(n)
    rng = np.random.default_rng(23)
    for t0, amp in ((0.0, 1.0), (0.062, 0.55)):
        ln = int(0.09 * SR)
        tt = np.linspace(0, 0.09, ln)
        click = rng.standard_normal(ln) * np.exp(-tt * 90)
        click = highpass_fast(click, 1900) * amp
        ring = _metal_partials(tt, [(2150, .5), (3180, .3), (4520, .16)], 45) * 0.22 * amp
        put(x, t0, click + ring)
    # 落座的低频闷响
    tt = np.linspace(0, dur, n)
    x += np.sin(2 * np.pi * 128 * tt) * np.exp(-np.maximum(0, tt - 0.03) * 22) * 0.32
    return fade(normalize(x, 0.78), 0.002, 0.16)


def brass_ring(dur=1.7):
    """铜环被拨动：几个不正谐分音慢慢化开"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(29)
    x = _metal_partials(t, [(1180, .5), (1770, .28), (2490, .2), (3310, .12), (4380, .07)], 2.6)
    attack = np.minimum(1.0, t / 0.012) * np.exp(-t * 0.35)
    x = x * attack
    x += highpass_fast(rng.standard_normal(n), 3000) * np.exp(-t * 90) * 0.15
    return fade(normalize(x, 0.55), 0.002, 0.9)


def _distant_voice(t, f, amp, seed):
    """远处的喊声：只做共振峰气团，不成词。"""
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(len(t))
    band = lowpass_fast(highpass_fast(noise, f * 0.7), f * 2.3)
    env = np.minimum(1.0, t / 0.25) * np.exp(-np.maximum(0, t - 0.45) * 1.4)
    return band * env * amp


def flash_crowd(dur=6.0):
    """远处人群的喊声：低频噪声 + 几个没有词的共振峰"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(1201)
    base = lowpass_fast(rng.standard_normal(n), 380) * 0.35
    x = base
    for f, amp, seed in ((210, .2, 3), (290, .16, 7), (390, .1, 11)):
        x += _distant_voice(t, f, amp, seed)
    x *= .55 + .25 * np.sin(2 * np.pi * .09 * t)
    return fade(normalize(x, .55), .4, .6)


def flash_mud(dur=1.4):
    """脸砸进泥里的闷响 + 泥浆挤出来的黏声"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(1301)
    thud = np.sin(2 * np.pi * 72 * t) * np.exp(-t * 18) * .8
    squelch = lowpass_fast(highpass_fast(rng.standard_normal(n), 180), 900)
    squelch *= np.minimum(1, t / .03) * np.exp(-t * 3.8) * .55
    return fade(normalize(thud + squelch, .8), .003, .2)


def flash_rain(dur=8.0):
    """雨：一层持续的高频噪声，带缓慢的阵雨起伏；循环用"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(1401)
    noise = rng.standard_normal(n)
    rain = lowpass_fast(highpass_fast(noise, 1200), 6200)
    rain *= .55 + .12 * np.sin(2 * np.pi * .13 * t) + .08 * np.sin(2 * np.pi * .31 * t + 1.3)
    return fade(normalize(rain, .5), .1, .2)


def flash_breath(dur=3.0):
    """她自己的呼吸：两三次很近的气流"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(1501)
    noise = lowpass_fast(highpass_fast(rng.standard_normal(n), 380), 2200)
    env = np.zeros(n)
    for t0, amp in ((.15, .55), (1.2, .42), (2.25, .5)):
        i = int(t0 * SR)
        m = min(int(.55 * SR), n - i)
        if m > 0:
            env[i:i + m] += np.sin(np.linspace(0, np.pi, m)) ** 2 * amp
    return fade(normalize(noise * env, .42), .05, .25)


def flash_wood(dur=4.0):
    """木头受力的吱呀：低频摩擦 + 随机微调；循环用"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(1601)
    wobble = .5 + .5 * np.sin(2 * np.pi * .55 * t + .7)
    creak = np.sin(2 * np.pi * (82 + 18 * wobble) * t) * .45
    creak += np.sin(2 * np.pi * (124 + 24 * wobble) * t) * .18
    grit = lowpass_fast(highpass_fast(rng.standard_normal(n), 260), 1300) * .22
    x = (creak + grit) * (.55 + .25 * np.sin(2 * np.pi * .23 * t))
    return fade(normalize(x, .5), .2, .3)


def flash_crack(dur=.5):
    """木头在 66% 时炸裂：短、干、低频多"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(1701)
    snap = highpass_fast(rng.standard_normal(n), 1400) * np.exp(-t * 45) * .8
    body = lowpass_fast(rng.standard_normal(n), 500) * np.exp(-t * 16) * .5
    low = np.sin(2 * np.pi * 58 * t) * np.exp(-t * 20) * .6
    return fade(normalize(snap + body + low, .85), .002, .08)


def flash_armor(dur=1.2):
    """铁甲摩擦 + 一声沉沉的碰撞"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(1801)
    scrape = highpass_fast(rng.standard_normal(n), 1800) * np.exp(-t * 4.5) * .3
    clank = _metal_partials(t, [(1550, .5), (2380, .3), (3600, .16)], 4.2) * .3
    thump = np.sin(2 * np.pi * 88 * t) * np.exp(-np.maximum(0, t - .08) * 18) * .35
    return fade(normalize(scrape + clank + thump, .7), .004, .25)


def flash_hammer(dur=.5):
    """锤子落地的闷响：60Hz 冲击，不要清脆"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    rng = np.random.default_rng(1901)
    low = np.sin(2 * np.pi * 62 * t) * np.exp(-t * 14) * .9
    body = lowpass_fast(rng.standard_normal(n), 320) * np.exp(-t * 22) * .45
    return fade(normalize(low + body, .9), .002, .12)


def flash_tinnitus(dur=6.0):
    """5.8kHz 耳鸣：只留一根很细的高频，音量交给播放层"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    tone = np.sin(2 * np.pi * 5800 * t) * .5
    tone += np.sin(2 * np.pi * 5812 * t) * .2
    env = np.minimum(1, t / .35) * np.minimum(1, (dur - t) / 1.8)
    return fade(normalize(tone * env, .25), .02, .4)


def flash_heart(dur=2.8):
    """三下 60Hz 心跳，一下比一下轻"""
    n = int(dur * SR)
    t = np.linspace(0, dur, n)
    x = np.zeros(n)
    for t0, amp in ((.0, .9), (.9, .7), (1.8, .55)):
        i = int(t0 * SR)
        m = min(int(.55 * SR), n - i)
        if m > 0:
            tt = np.linspace(0, .55, m)
            beat = np.sin(2 * np.pi * 60 * tt) * np.exp(-tt * 6.5) * amp
            x[i:i + m] += beat
    return fade(normalize(x, .75), .01, .2)


def write_wav(path, x):
    pcm = np.clip(x, -1, 1)
    pcm = (pcm * 32767).astype("<i2")
    import wave
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(pcm.tobytes())


def main(only=None):
    os.makedirs(OUT, exist_ok=True)
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    jobs = {
        "fire-ignite": fire_ignite(),
        "whiteout": whiteout(),
        "hum": hum(),
        # 三阵不同的风：音色、阵风节奏、时长都错开，随机播放时不像复读
        "wind": wind(),
        "wind-2": wind(dur=7.6, seed=41, body_cut=340,
                       gust_period=0.13, gust2_period=0.31, leaf_period=0.29),
        "wind-3": wind(dur=5.6, seed=67, body_cut=520,
                       gust_period=0.23, gust2_period=0.53, leaf_period=0.47),
        # 星盘：刻度轻响 / 卡榫咬合 / 铜环余振
        "brass-tick": brass_tick(),
        "brass-lock": brass_lock(),
        "brass-ring": brass_ring(),
        # 拼豆落座：三色靠播放速率分音高
        "bead-set": bead_set(),
        # 坏结局：拔剑与一记闷响
        "blade-draw": blade_draw(),
        "blade-stab": blade_stab(),
        # 残夜一梦：手机闹钟
        "alarm": alarm(),
        # 开场闪回：雨 / 人群 / 泥 / 呼吸 / 木头 / 炸裂 / 铁甲 / 锤子 / 耳鸣 / 心跳
        "flash-crowd": flash_crowd(),
        "flash-mud": flash_mud(),
        "flash-rain": flash_rain(),
        "flash-breath": flash_breath(),
        "flash-wood": flash_wood(),
        "flash-crack": flash_crack(),
        "flash-armor": flash_armor(),
        "flash-hammer": flash_hammer(),
        "flash-tinnitus": flash_tinnitus(),
        "flash-heart": flash_heart(),
    }
    for name, data in jobs.items():
        if only and name not in only:
            continue
        wav = os.path.join(OUT, f"_{name}.wav")
        write_wav(wav, data)
        mp3 = os.path.join(OUT, f"{name}.mp3")
        subprocess.run([ff, "-y", "-hide_banner", "-loglevel", "error", "-i", wav,
                        "-ac", "1", "-ar", "44100", "-b:a", "96k", "-map_metadata", "-1", mp3],
                       check=True)
        os.remove(wav)
        print(f"[ok] {name}  {os.path.getsize(mp3) // 1024} KB")


if __name__ == "__main__":
    main(sys.argv[1:])
