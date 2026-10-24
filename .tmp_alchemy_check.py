# -*- coding: utf-8 -*-
"""临时：验证炼金台三步交互（点选兜底路径）。"""
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
QC = os.path.join(ROOT, "tools", "_qc")
os.makedirs(QC, exist_ok=True)
os.chdir(ROOT)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    for port in (5199, 5221, 5222):
        try:
            srv = ThreadingHTTPServer(("127.0.0.1", port), Quiet)
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            return port
        except OSError:
            continue
    raise RuntimeError("no free port")


ERRORS = []


def main():
    port = serve()
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1600, "height": 900})
        page.on("pageerror", lambda e: ERRORS.append(f"pageerror: {e}"))
        page.on("console", lambda m: ERRORS.append(f"console: {m.text}") if m.type == "error" else None)

        page.goto(f"http://127.0.0.1:{port}/?dev=alchemy", wait_until="load")
        page.wait_for_timeout(800)
        page.click('[data-use="alchemy"]')
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(QC, "alchemy-1.png"))

        # 第一步：三份硝石、一份绿矾
        for _ in range(3):
            page.click('[data-mat="salt"]')
            page.click('.alchemy__bowl')
            page.wait_for_timeout(120)
        page.click('[data-mat="vitriol"]')
        page.click('.alchemy__bowl')
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(QC, "alchemy-2.png"))

        # 石杵八下
        for _ in range(8):
            page.click('.alchemy__pestle')
            page.wait_for_timeout(80)
        page.wait_for_timeout(300)
        print("after grind step:", page.locator('.alchemy__steps li[data-state="now"]').inner_text())

        # 第二步：碗上火盆
        page.click('.alchemy__bowl')
        page.click('.alchemy__fire')
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(QC, "alchemy-3.png"))

        # 控温：在 52~72 之间反复鼓风
        box = page.locator('.alchemy__fire').bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        down = False
        for _ in range(70):
            heat = page.evaluate(
                "parseFloat(document.querySelector('.alchemy__thermo').style.getPropertyValue('--heat')) || 0"
            )
            if heat > 72 and down:
                page.mouse.up()
                down = False
            elif heat < 52 and not down:
                page.mouse.down()
                down = True
            page.wait_for_timeout(110)
            if page.locator('.alchemy__steps li[data-state="now"]').inner_text() == "捕雾":
                break
        if down:
            page.mouse.up()
        page.wait_for_timeout(500)
        print("after heat step:", page.locator('.alchemy__steps li[data-state="now"]').inner_text())
        page.screenshot(path=os.path.join(QC, "alchemy-4.png"))

        # 第三步：点白雾，罩子自己飞过去。
        # 雾每帧都在动，Playwright 的 click 判定"不稳定"，这里直接给坐标。
        def fill():
            return page.evaluate(
                """() => {
                  const b = document.querySelector('.alchemy__bottle');
                  return b ? (parseFloat(b.style.getPropertyValue('--fill')) || 0) : 1;
                }"""
            )

        for i in range(3):
            for _ in range(14):
                if fill() > i / 3 + 0.01:
                    break
                n = page.locator(".alchemy__puff").count()
                tip = page.locator(".alchemy__tip").inner_text() if page.locator(".alchemy__tip").count() else ""
                print(f"    puffs={n} tip={tip.encode('unicode_escape').decode()}")
                # 点最靠下的那团（刚冒出来、还在可视区里）
                page.evaluate(
                    """() => {
                      const ps = [...document.querySelectorAll('.alchemy__puff')];
                      ps.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
                      ps[0]?.click();
                    }"""
                )
                page.wait_for_timeout(1000)
            page.wait_for_timeout(1400)
            print(f"  catch {i + 1} fill={fill():.2f}")
        page.wait_for_timeout(1200)

        print("modal open:", page.evaluate("document.getElementById('modal').dataset.open"))
        page.wait_for_timeout(600)
        saved = page.evaluate("localStorage.getItem('chalice.ch1.save.v1')")
        items = (json.loads(saved) or {}).get("items", []) if saved else []
        print("items:", items)
        print("errors:", ERRORS[:6] if ERRORS else "none")
        page.screenshot(path=os.path.join(QC, "alchemy-5.png"))
        browser.close()


main()
