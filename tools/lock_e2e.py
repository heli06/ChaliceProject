# -*- coding: utf-8 -*-
"""
拼豆保险箱回归：?dev=lock 直接站在外帐，点箱子进去。

用法：
    python tools/lock_e2e.py            # 跑一遍，截图存到 tools/_qc/
    python tools/lock_e2e.py --no-shots # 不存图

覆盖：
    1. 箱子与料盘渲染（63 格 / 3 色）
    2. 选色 → 点格子放珠、再点拔珠，数量跟着回
    3. 键盘：方向键移格、数字选色、空格放、Ctrl+Z 撤销
    4. 连错三次 → 出现「查看正确答案」→ 揭示 → 确认 → 锁开、面板收起
"""
import argparse
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QC = os.path.join(ROOT, "tools", "_qc")
os.makedirs(QC, exist_ok=True)
shots = True
ERRORS = []


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def shot(page, name):
    if not shots:
        return
    page.screenshot(path=os.path.join(QC, f"lock-{name}.png"))
    print(f"  [shot] lock-{name}.png")


def count(page, sel):
    return page.locator(sel).count()


def main():
    global shots
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-shots", action="store_true")
    ap.add_argument("--mobile", action="store_true", help="用手机横屏 844×390 跑主线")
    args = ap.parse_args()
    shots = not args.no_shots

    os.chdir(ROOT)
    srv = ThreadingHTTPServer(("127.0.0.1", 5350), Quiet)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:5350/"

    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True)
        page = b.new_page(
            viewport={"width": 844, "height": 390} if args.mobile else {"width": 1600, "height": 900}
        )
        page.on("pageerror", lambda e: ERRORS.append(str(e)))
        page.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)

        print("[1] 打开箱子")
        page.goto(f"{url}?dev=lock&reset=1", wait_until="load")
        page.wait_for_timeout(500)
        page.click('.hotspot[data-id="safe"]')
        page.wait_for_selector(".lock", timeout=5000)
        page.wait_for_timeout(400)
        assert count(page, ".lock__cell") == 63, "格子数不对"
        assert count(page, ".lock__rod") == 3, "料盘色数不对"
        shot(page, "01-open")

        # 右上角的 × 收得起来，再点箱子能重开
        page.click(".sheet__close")
        page.wait_for_timeout(300)
        assert page.locator("#modal").get_attribute("data-open") == "false", "× 收不起面板"
        page.click('.hotspot[data-id="safe"]')
        page.wait_for_selector(".lock", timeout=3000)
        page.wait_for_timeout(300)

        print("[2] 选色 → 放珠 → 拔珠")
        def rod_left(color):
            return int(page.locator(f'.lock__rod[data-color="{color}"] b').inner_text())

        before = rod_left("R")
        page.click('.lock__rod[data-color="R"]')
        page.click('.lock__cell[data-i="1"]')
        page.wait_for_timeout(120)
        assert page.locator('.lock__cell[data-i="1"]').evaluate("el => el.classList.contains('is-filled')")
        assert rod_left("R") == before - 1, "放珠后数量没减"
        page.click('.lock__cell[data-i="1"]')
        page.wait_for_timeout(120)
        assert rod_left("R") == before, "拔珠后数量没回"
        shot(page, "02-place")

        print("[3] 键盘 + 撤销")
        page.click('.lock__cell[data-i="4"]')
        page.keyboard.press("ArrowRight")
        page.keyboard.press("1")
        page.keyboard.press("Space")
        page.wait_for_timeout(120)
        assert page.locator('.lock__cell[data-i="5"]').evaluate("el => el.classList.contains('is-filled')"), "空格没放上"
        page.keyboard.press("Control+z")
        page.wait_for_timeout(150)
        assert not page.locator('.lock__cell[data-i="5"]').evaluate("el => el.classList.contains('is-filled')"), "Ctrl+Z 没撤销"

        print("[4] 填满 → 连错三次 → 揭示 → 开箱")
        counts = page.evaluate(
            "() => [...document.querySelectorAll('.lock__rod')].map(e => ({c: e.dataset.color, n: Number(e.querySelector('b').textContent)}))")
        free = page.evaluate(
            "() => [...document.querySelectorAll('.lock__cell:not(.is-given)')].map(e => Number(e.dataset.i))")
        filled = page.evaluate(
            "() => [...document.querySelectorAll('.lock__cell.is-filled:not(.is-given)')].map(e => Number(e.dataset.i))")
        queue = [i for i in free if i not in filled]
        for item in counts:
            if item["n"] <= 0:
                continue
            page.click(f'.lock__rod[data-color="{item["c"]}"]')
            for _ in range(item["n"]):
                page.click(f'.lock__cell[data-i="{queue.pop(0)}"]')
                page.wait_for_timeout(8)
        assert count(page, ".lock__cell.is-filled") == 63, "没填满"

        for _ in range(3):
            page.click('[data-act="confirm"]')
            page.wait_for_timeout(700)
        assert page.locator('[data-act="reveal"]').is_visible(), "错三次后没有揭示按钮"
        shot(page, "03-fail")

        page.click('[data-act="reveal"]')
        page.wait_for_timeout(400)
        shot(page, "04-reveal")
        page.click('[data-act="confirm"]')
        page.wait_for_timeout(1300)
        # 不再展示箱内：锁舌弹开、面板自动收起，由 toast 交代拿到了什么
        assert page.locator("#modal").get_attribute("data-open") == "false", "开箱后面板没收起"
        # 舞台不能被焦点滚走：那时整张纸页会跟着上移
        assert page.evaluate("document.querySelector('#stage').scrollTop") == 0, "舞台被滚动了"
        shot(page, "05-closed")
        page.wait_for_timeout(400)
        saved = page.evaluate("JSON.parse(localStorage.getItem('chalice.ch1.save.v1')||'{}')")
        assert saved.get("flags", {}).get("safeOpen"), "safeOpen 没置位"
        for it in ("cipher-1", "cipher-2", "gold-coin"):
            assert it in saved.get("items", []), f"{it} 没进背包"
        meta = page.evaluate("JSON.parse(localStorage.getItem('chalice.ch1.meta.v1')||'{}')")
        assert meta.get("achievements", {}).get("lock"), "保险箱成就没解锁"

        # 开过的箱子还能再玩；重开不重复发东西
        page.click('.hotspot[data-id="safe"]')
        page.wait_for_selector(".lock", timeout=3000)
        assert page.locator(".lock").count() == 1, "开过的箱子不能重玩"
        page.click(".sheet__close")
        page.wait_for_timeout(300)

        print("[5] 小屏")
        pg2 = b.new_page(viewport={"width": 844, "height": 390})
        pg2.goto(f"{url}?dev=lock&reset=1", wait_until="load")
        pg2.wait_for_timeout(500)
        pg2.click('.hotspot[data-id="safe"]')
        pg2.wait_for_selector(".lock", timeout=5000)
        pg2.wait_for_timeout(400)
        shot(pg2, "06-small")
        assert pg2.evaluate("Math.round(document.querySelector('.sheet').getBoundingClientRect().height)") <= 390 * 0.84 + 1, "矮屏纸页超出"

        print("errors:", ERRORS)
        assert not ERRORS, "有控制台报错"
        b.close()
    print("\n拼豆保险箱：全部通过")


if __name__ == "__main__":
    main()
