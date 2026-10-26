# -*- coding: utf-8 -*-
"""
手机端关键路径回归：竖屏标题/闪回、横屏独白/内帐/黑话、按住推车。

用法：
    python tools/mobile_e2e.py
    python tools/mobile_e2e.py --shots
"""
import argparse
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QC = os.path.join(ROOT, "tools", "_qc")
os.makedirs(QC, exist_ok=True)
SHOTS = False
ERRORS = []
BASE = ""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    os.chdir(ROOT)
    for port in (5361, 5362, 5363, 5364):
        try:
            srv = ThreadingHTTPServer(("127.0.0.1", port), Quiet)
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            return port
        except OSError:
            continue
    raise RuntimeError("找不到可用端口")


def shot(page, name):
    if not SHOTS:
        return
    page.screenshot(path=os.path.join(QC, f"mobile-{name}.png"))
    print(f"  [shot] mobile-{name}.png")


def new_page(browser, width, height):
    page = browser.new_page(
        viewport={"width": width, "height": height},
        device_scale_factor=2,
        is_mobile=True,
        has_touch=True,
    )
    page.on("pageerror", lambda e: ERRORS.append(f"pageerror: {e}"))
    page.on("console", lambda m: ERRORS.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.on("response", lambda r: ERRORS.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None)
    return page


def state(page):
    import json
    raw = page.evaluate("localStorage.getItem('chalice.ch1.save.v1')")
    return json.loads(raw) if raw else {}


def run_portrait(browser):
    print("[mobile] 竖屏拦截开始 → 横屏闪回 / 新独白")
    page = new_page(browser, 390, 844)
    page.goto(f"{BASE}/?reset=1&resetmeta=1", wait_until="load")
    page.wait_for_timeout(900)
    assert page.locator("#title").is_visible(), "竖屏标题页没出现"
    assert page.locator(".title__portrait-tip").is_visible(), "竖屏标题页没显示横屏提示"
    assert "以圣杯之名" in page.locator(".title__name").inner_text()
    shot(page, "portrait-title")

    page.click("#title-start")
    page.wait_for_timeout(500)
    # 竖屏点开始只弹横屏提示，停在标题页，不进闪回 / 独白
    assert page.locator("#title").is_visible(), "竖屏点开始后标题页消失了"
    assert page.locator(".rotate-hint").is_visible(), "竖屏点开始后没有横屏提示"
    assert not page.locator("#flashback").is_visible(), "竖屏点开始不应该进闪回"
    assert not page.locator("#prologue").is_visible(), "竖屏点开始不应该进独白"
    shot(page, "portrait-blocked")

    # 横过来后自动继续
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_timeout(1400)
    assert page.locator("#title").is_hidden(), "横屏后标题页没有退场"
    assert page.locator("#flashback").is_visible(), "横屏后没有继续进闪回"
    assert page.locator("#flash-line").inner_text().strip(), "闪回文字没开始"
    shot(page, "landscape-flash")

    page.click("#flash-skip")
    page.wait_for_timeout(1800)
    assert page.locator("#prologue").is_visible(), "闪回后没进独白"
    assert page.locator("#prologue-lines p").count() == 5, "新独白不是 5 行"
    shot(page, "landscape-prologue-after-rotate")
    page.close()


def run_landscape(browser):
    print("[mobile] 横屏独白 / 内帐 / 黑话气泡")
    page = new_page(browser, 844, 390)
    page.goto(f"{BASE}/?reset=1&skipflash=1&resetmeta=1", wait_until="load")
    page.wait_for_timeout(900)
    assert page.locator("#title").is_visible(), "横屏标题页没出现"
    page.click("#title-start")
    page.wait_for_timeout(1000)
    assert page.locator("#prologue").is_visible(), "横屏没进独白"
    assert page.locator("#prologue-lines p").count() == 5
    font = page.locator("#prologue-lines p").first.evaluate("e => parseFloat(getComputedStyle(e).fontSize)")
    assert font >= 21, f"独白字号太小：{font}"
    dock_font = page.locator(".dock__btn").first.evaluate("e => parseFloat(getComputedStyle(e).fontSize)")
    assert dock_font <= 13, f"全局按钮字号被误改：{dock_font}"
    shot(page, "landscape-prologue")
    page.click("#prologue-skip")
    page.wait_for_timeout(1800)
    assert page.locator("#scene").get_attribute("data-scene") == "inner"
    assert page.locator("#wound").evaluate("e => e.classList.contains('is-on')"), "内帐红边没出现"
    shot(page, "landscape-inner")

    page.click('.hotspot[data-id="soup"]')
    page.wait_for_timeout(700)
    assert page.locator("#wound").evaluate("e => !e.classList.contains('is-on')"), "喝药后红边没退"
    assert state(page)["flags"].get("soupDrunk")

    page.click('.hotspot[data-id="parcel"]')
    page.wait_for_timeout(800)
    page.click('#dock button[data-open="items"]')
    page.wait_for_timeout(500)
    page.click('.tab[data-tab="clues"]')
    page.wait_for_timeout(300)
    # 手机上卡片角标被隐藏，但点击线索卡片本身就会直接打开
    page.locator(".card", has_text="日记").first.click()
    page.wait_for_timeout(600)
    kw = page.locator("button.kw", has_text="老酒囊")
    for _ in range(15):
        if kw.count():
            break
        nxt = page.locator('.sheet__nav[data-dir="next"]')
        if nxt.is_disabled():
            break
        nxt.click()
        page.wait_for_timeout(300)
    kw.first.click()
    page.wait_for_timeout(350)
    assert page.locator(".slang-pop").is_visible(), "手机上没有弹出黑话三选一"
    assert page.locator(".slang-pop__opt").count() == 3, "黑话选项不是 3 个"
    page.locator(".slang-pop__opt", has_text="晨曦派兄弟").click()
    page.wait_for_timeout(600)
    s = state(page)
    assert s.get("slangGuesses", {}).get("老酒囊") == "晨曦派兄弟"
    assert not s.get("slangConfirmed")
    assert "is-solved" not in (kw.first.get_attribute("class") or "")
    assert "kw:老酒囊" not in s.get("clues", [])
    shot(page, "landscape-slang")
    page.close()


def run_hold(browser):
    print("[mobile] 按住推车：空白不触发，文字触发")
    page = new_page(browser, 844, 390)
    page.goto(f"{BASE}/?reset=1&resetmeta=1", wait_until="load")
    page.wait_for_timeout(800)
    page.click("#title-start")
    page.wait_for_timeout(11000)
    page.wait_for_function(
        "() => { const h = document.querySelector('#flash-hint');"
        " return h && h.textContent.includes('按住这行字'); }",
        timeout=6000,
    )
    # 推车行由左右两半叠成，inner_text 会出现两次，只校验包含
    assert "车得推回去" in page.locator("#flash-line").inner_text()
    assert "按住这行字" in page.locator("#flash-hint").inner_text()

    def progress():
        return page.locator("#flash-line").evaluate("e => parseFloat(e.style.getPropertyValue('--p') || '0')")

    page.mouse.move(40, 120)
    page.mouse.down()
    page.wait_for_timeout(800)
    page.mouse.up()
    page.wait_for_timeout(150)
    assert progress() <= 0.02, f"按空白也推动了：{progress()}"

    box = page.locator(".flash__half").first.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.wait_for_timeout(1200)
    held = progress()
    page.mouse.up()
    assert held > 0.15, f"按文字没有推动：{held}"
    shot(page, "landscape-push")
    page.close()


def main():
    global SHOTS, BASE
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots", action="store_true")
    args = ap.parse_args()
    SHOTS = args.shots

    port = serve()
    BASE = f"http://127.0.0.1:{port}"
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        run_portrait(browser)
        run_landscape(browser)
        run_hold(browser)
        browser.close()

    if ERRORS:
        print("\n".join(ERRORS))
        raise SystemExit("手机端回归发现控制台/网络错误")
    print("手机端关键路径：全部通过，无控制台报错。")


if __name__ == "__main__":
    main()
