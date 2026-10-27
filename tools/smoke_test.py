# -*- coding: utf-8 -*-
"""
第一章 阶段一 冒烟测试：用系统 Chrome 跑一遍"醒来 → 喝药 → 翻包裹 → 读日记 → 点蜡烛 → 去外帐 → 点烛台"。
用法：先 `python -m http.server 5199 --bind 0.0.0.0`，再 `python tools/smoke_test.py`
产出截图在 tools/_qc/
"""
import json
import os
import sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QC = os.path.join(ROOT, "tools", "_qc")
os.makedirs(QC, exist_ok=True)
BASE = os.environ.get("CHALICE_URL", "http://localhost:5199/")
URL = BASE + "?reset=1&skipflash=1"

errors = []


def state(page):
    raw = page.evaluate("localStorage.getItem('chalice.ch1.save.v1')")
    return json.loads(raw) if raw else {}


def shot(page, name):
    page.screenshot(path=os.path.join(QC, name))
    print(f"  [shot] {name}")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1600, "height": 900})
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.on("response", lambda r: errors.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None)

        # 用 load 而不是 networkidle：BGM 较大，networkidle 会把首屏拖到十几秒，
        # 那时开场独白早已播完，截不到也点不到。
        page.goto(URL, wait_until="load")
        # 新游戏先停在标题页，再进开场独白
        page.wait_for_timeout(900)
        shot(page, "00-title.png")
        if page.locator("#title").is_visible():
            page.click("#title-start")
            page.wait_for_timeout(1200)
        shot(page, "00-prologue.png")
        if page.locator("#prologue").is_visible():
            # 首次游玩故意不给跳过按钮：等独白自然退场
            if page.locator("#prologue-skip").is_visible():
                page.click("#prologue-skip")
            else:
                page.wait_for_timeout(9000)
            page.wait_for_timeout(1400)
        shot(page, "01-inner.png")

        # 1. 喝药汤
        page.click('.hotspot[data-id="soup"]')
        page.wait_for_timeout(600)
        s = state(page)
        print("喝药后 items:", s.get("items"))
        assert "bowl" in s.get("items", []), "药汤没有产出陶碗"
        assert s["flags"].get("soupDrunk"), "soupDrunk 未置位"

        # 2. 床尾包裹
        page.click('.hotspot[data-id="parcel"]')
        page.wait_for_timeout(800)
        s = state(page)
        print("包裹后 items:", s.get("items"))
        assert {"candle", "cheese", "tablet"} <= set(s["items"]), "包裹掉落不全"
        assert "kaya-diary" in s.get("clues", []), "日记没有进线索栏"
        shot(page, "02-parcel.png")

        # 3. 打开背包 → 切到线索 → 读日记 → 点关键词
        page.click('#dock button[data-open="items"]')
        page.wait_for_timeout(600)
        shot(page, "03-panel.png")
        # 日记只在线索栏：线索只读，右上角角标（或卡片本体）进阅读器
        page.click('.tab[data-tab="clues"]')
        page.wait_for_timeout(400)
        diary = page.locator(".card", has_text="日记").first
        diary.locator(".card__read").click()
        page.wait_for_timeout(700)
        shot(page, "04-diary.png")
        # 日记已分页，关键词在后面几页：逐页翻找
        kw = page.locator("button.kw", has_text="老酒囊")
        for _ in range(15):
            if kw.count():
                break
            next_btn = page.locator('.sheet__nav[data-dir="next"]')
            if next_btn.is_disabled():
                break
            next_btn.click()
            page.wait_for_timeout(420)
        kw.first.click()
        page.wait_for_timeout(350)
        assert page.locator(".slang-pop").is_visible(), "文书内没有弹出黑话三选一"
        page.locator(".slang-pop__opt", has_text="晨曦派兄弟").click()
        page.wait_for_timeout(550)
        s = state(page)
        print("黑话假说:", s.get("slangGuesses"), "确认:", s.get("slangConfirmed"), "线索:", s.get("clues"))
        assert s.get("slangGuesses", {}).get("老酒囊") == "晨曦派兄弟", "老酒囊没有记下假说"
        assert not s.get("slangConfirmed"), "单条选择不应该直接确认整张表"
        assert "slang-table" in s.get("items", []), "对照表没有进道具栏"
        assert "kw:老酒囊" not in s.get("clues", []), "新流程不应再生成 kw: 线索卡"
        shot(page, "05-keyword.png")
        page.click(".sheet__close")
        page.wait_for_timeout(500)
        s = state(page)
        assert s["flags"].get("diaryRead"), "diaryRead 未置位"

        # 3.5 反复阅读：读完再点同一张卡的角标，仍应能打开
        diary.locator(".card__read").click()
        page.wait_for_timeout(600)
        assert page.locator(".sheet").count() == 1, "日记无法重复阅读"
        page.click(".sheet__close")
        page.wait_for_timeout(400)

        # 4. 回到道具栏，选中蜡烛 → 关面板 → 点油灯
        page.click('.tab[data-tab="items"]')
        page.wait_for_timeout(300)
        page.locator(".card", has_text="蜡烛").first.click()
        page.wait_for_timeout(400)
        page.click("#panel-close")
        page.wait_for_timeout(600)
        shot(page, "06-held.png")
        page.click('.hotspot[data-id="lamp"]')
        page.wait_for_timeout(1200)
        s = state(page)
        print("点灯后 items:", s.get("items"), "flags:", {k: v for k, v in s["flags"].items() if v})
        assert s["flags"].get("candleLit"), "蜡烛没有点燃"
        assert "lit-candle" in s["items"], "没有获得燃烧的蜡烛"
        shot(page, "07-lit.png")

        # 5. 去外帐
        page.click("#edge-right")
        page.wait_for_timeout(1000)
        s = state(page)
        assert s["scene"] == "outer", f"场景未切换：{s['scene']}"
        shot(page, "08-outer.png")

        # 6. 外帐点烛台
        page.click('#dock button[data-open="items"]')
        page.wait_for_timeout(600)
        page.locator(".card", has_text="燃烧的蜡烛").first.click()
        page.wait_for_timeout(300)
        page.click("#panel-close")
        page.wait_for_timeout(500)
        page.click('.hotspot[data-id="candlestick"]')
        page.wait_for_timeout(1300)
        s = state(page)
        assert s["flags"].get("outerLit"), "烛台没有点亮"
        shot(page, "09-outer-lit.png")

        # 7. 圣杯旗特写
        page.click('.hotspot[data-id="banner"]')
        page.wait_for_timeout(800)
        shot(page, "10-banner.png")

        browser.close()

    if errors:
        print("\n!! 运行时报错:")
        for e in errors:
            print("   ", e)
        sys.exit(1)
    print("\n全部通过，无控制台报错。")


if __name__ == "__main__":
    main()
