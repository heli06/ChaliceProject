# -*- coding: utf-8 -*-
"""
炼金台端到端回归。自带静态服务器，不依赖外部先起 http.server。

用法：
    python tools/alchemy_e2e.py              # 跑全部用例
    python tools/alchemy_e2e.py -c main      # 只跑主线
    python tools/alchemy_e2e.py -c recipe    # 只跑配方校验 / 倒空重来
    python tools/alchemy_e2e.py -c skip      # 只跑跳过按钮
    python tools/alchemy_e2e.py -c close     # 只跑 × / Esc / 遮罩
    python tools/alchemy_e2e.py --shots      # 顺带存截图到 tools/_qc/

观测点全部走页面可读状态（data-*、CSS 变量、面板文本），不碰模块内部变量：
    [data-mat].data-left    罐里剩几份
    .alchemy__dots i        碗里的碎晶点数（份数 × 8）
    .alchemy__steps li[data-state=now]   当前步骤文案
    .alchemy__fire.is-lit   火是否点着
    .alchemy__thermo 的 --heat           当前温度
    .alchemy__bottle 的 --fill           瓶内液面（0 / 0.33 / 0.67 / 1）
    .alchemy__hood[data-trapped]         罩子是否逮到雾
    #modal[data-open]        面板开合

注意两处时序坑：
    1. 拖拽结束后 320ms 内的点击会被 onUp 里的 suppressClick 吞掉，
       所以每次 drag() 之后统一等 420ms，再点石杵。
    2. 捕雾时罩子要"追"雾（雾一直在飘），单次对准容易差出 44px 的吸附半径。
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
MOBILE = False
ERRORS = []


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    """单线程的静态服务器，端口被占就换下一个。"""
    os.chdir(ROOT)
    for port in (5199, 5241, 5242, 5243):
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
    page.screenshot(path=os.path.join(QC, f"alchemy-{name}.png"))
    print(f"  [shot] alchemy-{name}.png")


class Game:
    """一台炼金台的常用动作，省得每个用例重写拖拽。"""

    def __init__(self, page):
        self.page = page

    def open(self):
        page = self.page
        page.goto(f"{BASE_URL}/?dev=alchemy", wait_until="load")
        page.wait_for_timeout(500)
        page.evaluate("document.querySelector('[data-use=\"alchemy\"]').click()")
        page.wait_for_timeout(700)
        assert page.evaluate("document.querySelector('.modal').dataset.open") == "true", "炼金台没打开"

    def center(self, sel):
        b = self.page.locator(sel).bounding_box()
        return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2

    def drag(self, src, dst, steps=12):
        x0, y0 = self.center(src)
        x1, y1 = self.center(dst)
        self.page.mouse.move(x0, y0)
        self.page.mouse.down()
        self.page.mouse.move(x1, y1, steps=steps)
        self.page.wait_for_timeout(60)
        self.page.mouse.up()
        self.page.wait_for_timeout(420)      # 让 suppressClick 过期

    def pour(self, mat, times):
        for _ in range(times):
            self.drag(f'[data-mat="{mat}"]', ".alchemy__bowl")

    def grind(self, times=10):
        for _ in range(times):
            if self.step() != "研磨":
                break
            self.page.click(".alchemy__pestle")
            self.page.wait_for_timeout(190)
        self.page.wait_for_timeout(250)

    def mount_bowl(self):
        self.drag(".alchemy__bowl", ".alchemy__fire")
        self.page.wait_for_timeout(200)

    def blow_until_steam(self, limit=220):
        """按住皮风箱把温度顶进反应区，直到出现白烟。"""
        page = self.page
        bx, by = self.center(".alchemy__bellows")
        page.mouse.move(bx, by)
        down = False
        for _ in range(limit):
            heat = page.evaluate(
                "parseFloat(document.querySelector('.alchemy__thermo').style.getPropertyValue('--heat')) || 0")
            if heat > 80 and down:
                page.mouse.up()
                down = False
            elif heat < 68 and not down:
                page.mouse.down()
                down = True
            page.wait_for_timeout(70)
            if self.step() == "捕雾":
                break
        if down:
            page.mouse.up()
        page.wait_for_timeout(900)

    def catch_mist(self, tries=6):
        """拖收集罩追雾：罩口 = 罩顶 + 罩高 - 12，每帧按雾的位置重算落点。"""
        page = self.page
        for attempt in range(tries):
            if not page.locator(".alchemy__hood").count():
                return True                     # 面板已关（三滴收齐）
            hb = page.locator(".alchemy__hood").bounding_box()
            mx = hb["x"] + hb["width"] / 2
            my = hb["y"] + hb["height"] / 2
            page.mouse.move(mx, my)
            page.mouse.down()
            for _ in range(8):
                box = page.evaluate(
                    """() => {
                      const ps = [...document.querySelectorAll('.alchemy__puff:not([data-trapped="1"])')];
                      if (!ps.length) return null;
                      ps.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
                      const r = ps[0].getBoundingClientRect();
                      const h = document.querySelector('.alchemy__hood').getBoundingClientRect();
                      return { px: r.x + r.width / 2, py: r.y + r.height / 2,
                               hx: h.x, hy: h.y, hw: h.width, hh: h.height };
                    }""")
                if not box:
                    page.wait_for_timeout(400)
                    continue
                mx += (box["px"] - box["hw"] / 2) - box["hx"]
                my += (box["py"] - box["hh"] + 12) - box["hy"]
                page.mouse.move(mx, my, steps=4)
                page.wait_for_timeout(90)
                if page.evaluate("() => document.querySelector('.alchemy__hood')?.dataset.trapped") == "1":
                    break
            page.wait_for_timeout(180)
            page.mouse.up()
            page.wait_for_timeout(1600)
            if page.evaluate("document.querySelector('.modal').dataset.open") != "true":
                return True
        return False

    def step(self):
        return self.page.locator(".alchemy__steps li[data-state=now]").inner_text()

    def tip(self):
        return self.page.locator(".alchemy__tip").inner_text()

    def fill(self):
        return self.page.evaluate(
            "document.querySelector('.alchemy__bottle')"
            " ? (parseFloat(document.querySelector('.alchemy__bottle').style.getPropertyValue('--fill')) || 0)"
            " : 1")

    def modal_open(self):
        return self.page.evaluate("document.querySelector('.modal').dataset.open")

    def playing(self):
        return self.page.evaluate(
            """() => window.__audioLog
                 .filter(r => !r.node.paused && r.node.currentTime > 0)
                 .map(r => r.src + ' vol=' + r.node.volume.toFixed(2))""")


# ---------------- 用例 ----------------

def case_main(g):
    """3:1 配料 → 研磨 → 架碗 → 风箱点火 → 控温 → 捕雾三滴 → 收瓶。"""
    g.open()
    g.pour("salt", 3)
    g.pour("vitriol", 1)
    print("  dots:", g.page.locator(".alchemy__dots i").count())
    g.grind()
    print("  step:", g.step())
    assert g.step() == "控温", f"研磨没推进，当前 {g.step()}"

    g.mount_bowl()
    assert g.page.evaluate(
        "document.querySelector('.alchemy__fire').classList.contains('is-lit')") is False, "没鼓风就点着了"
    shot(g.page, "main-dark")

    g.blow_until_steam()
    assert g.step() == "捕雾", f"控温没到捕雾，当前 {g.step()}"
    shot(g.page, "main-mist")

    assert g.catch_mist(), "三滴没收齐"
    g.page.wait_for_timeout(600)
    assert g.modal_open() == "false", "收瓶后面板没关"
    assert "强水" in g.page.locator("#panel").inner_text(), "收瓶后没拿到强水"
    left = g.playing()
    print("  收瓶后仍在播:", left)
    assert not any("grind" in s or "steam" in s for s in left), f"炼金音效没收干净: {left}"
    meta = g.page.evaluate("JSON.parse(localStorage.getItem('chalice.ch1.meta.v1')||'{}')")
    assert meta.get("achievements", {}).get("alchemy"), "炼金成就没解锁"
    print("  PASS main")


def case_recipe(g):
    """比例错了要拦下来，点碗能倒掉重来。"""
    g.open()
    g.pour("salt", 5)
    g.pour("vitriol", 5)
    g.grind()
    print("  wrong ratio -> step:", g.step(), "| tip:", g.tip())
    assert g.step() == "研磨", "比例不对却进了下一关"
    assert "份量" in g.tip(), f"没提示份量不对: {g.tip()}"

    g.page.click(".alchemy__bowl")
    g.page.wait_for_timeout(400)
    assert g.page.locator(".alchemy__dots i").count() == 0, "碗没倒空"
    assert g.page.get_attribute('[data-mat="salt"]', "data-left") == "5", "罐子份数没回到 5"

    g.pour("salt", 3)
    g.pour("vitriol", 1)
    g.grind()
    assert g.step() == "控温", f"补料后没通过，当前 {g.step()}"
    print("  PASS recipe")


def case_skip(g):
    """连续 3 次错误配比后，兜底跳过才淡入，并且能直接结算。"""
    g.open()
    for i in range(3):
        g.pour("salt", 5)
        g.grind()
        assert "份量不对" in g.tip(), f"第 {i + 1} 次错误配比没被拦下：{g.tip()}"
        g.page.locator(".alchemy__bowl").click()
        g.page.wait_for_timeout(250)
    assert g.page.locator(".alchemy__skip").evaluate("e => e.classList.contains('is-ready')"), "3 次失败后跳过没出现"
    g.page.click(".alchemy__skip")
    g.page.wait_for_timeout(900)
    assert g.modal_open() == "false", "跳过后面板没关"
    assert "强水" in g.page.locator("#panel").inner_text(), "跳过后没发强水"
    print("  PASS skip")


def case_close(g):
    """× / Esc / 点遮罩 三条关闭路径，关完不能留研磨声。

    手机横屏下炼金纸页几乎铺满舞台，遮罩点不一定可点；
    手机只验 × / Esc，遮罩路径留给桌面。
    """
    checks = [
        ("x", lambda: g.page.click(".sheet__close")),
        ("esc", lambda: g.page.keyboard.press("Escape")),
    ]
    if not MOBILE:
        checks.append(("mask", lambda: g.page.mouse.click(60, 450)))
    for name, do in checks:
        g.open()
        g.pour("salt", 1)
        g.page.click(".alchemy__pestle")
        g.page.wait_for_timeout(120)
        do()
        g.page.wait_for_timeout(800)
        assert g.modal_open() == "false", f"{name} 没关掉面板"
        left = g.playing()
        assert not any("grind" in s for s in left), f"{name} 关闭后研磨声还在: {left}"
        print(f"  close({name}) ok, playing={left}")
    print("  PASS close")


CASES = {"main": case_main, "recipe": case_recipe, "skip": case_skip, "close": case_close}


def main():
    global BASE_URL, SHOTS, MOBILE
    ap = argparse.ArgumentParser()
    ap.add_argument("-c", "--case", default="all", choices=["all", *CASES])
    ap.add_argument("--shots", action="store_true", help="顺带把关键截图存到 tools/_qc/")
    ap.add_argument("--mobile", action="store_true", help="用手机横屏 844×390 跑")
    args = ap.parse_args()
    SHOTS = args.shots
    MOBILE = args.mobile
    BASE_URL = f"http://127.0.0.1:{serve()}"

    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="chrome",
            headless=True,
            args=["--autoplay-policy=no-user-gesture-required"],
        )
        page = browser.new_page(
            viewport={"width": 844, "height": 390} if args.mobile else {"width": 1600, "height": 900}
        )
        # 记一笔谁在被播放，收尾时用来看有没有残留
        page.add_init_script("""
          window.__audioLog = [];
          const P = HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play = function (...a) {
            window.__audioLog.push({ node: this, src: (this.src || '').split('/').pop() });
            return P.apply(this, a);
          };
        """)
        page.on("pageerror", lambda e: ERRORS.append(f"pageerror: {e}"))
        page.on("console", lambda m: ERRORS.append(f"console.error: {m.text}") if m.type == "error" else None)

        g = Game(page)
        todo = list(CASES) if args.case == "all" else [args.case]
        for name in todo:
            print(f"[case] {name}")
            CASES[name](g)
        browser.close()

    assert not ERRORS, "页面报错：\n  " + "\n  ".join(ERRORS)
    print("全部通过" if len(todo) > 1 else f"{todo[0]} 通过")


main()
