# -*- coding: utf-8 -*-
"""
阶段六 / 阶段七 / 尾声 端到端回归。自带静态服务器。

用法：
    python tools/ending_e2e.py             # 全部（约 90 秒）
    python tools/ending_e2e.py -c muster   # 清点：答错停原题 → 10 题 → 时间线 → 第一幕开演
    python tools/ending_e2e.py -c astro    # 第一幕 → 星盘 → 23:00 → 自动切第二幕
    python tools/ending_e2e.py -c commune  # 营门外过场 → 自动起尾声
    python tools/ending_e2e.py -c end      # 尾声：白光 → 章末卡 → 重看 / 刷新续播
    python tools/ending_e2e.py --shots     # 顺带存图到 tools/_qc/

观测点：
    #modal[data-open]                 面板开合
    .sheet__title                     当前面板
    .muster__count                    第 N / 10 题
    .quiz__opt / .quiz__tip           清点选项与提示
    .order__card                      时间线卡片
    .muster__done                     已答完（面板应收起）
    .astro[data-step]                 星盘阶段：sight / align / rule / done
    #astro-readout                     读数（高度角 → 时辰）
    .epilogue[data-phase]             尾声阶段
    .epilogue__end                    章末卡
    #scene[data-scene]                当前场景
"""
import argparse
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QC = os.path.join(ROOT, "tools", "_qc")
os.makedirs(QC, exist_ok=True)
shots_on = False
ERRORS = []
base_url = ""

# 10 道选择题的正确答案下标（照 raw/story/解谜路径）
RIGHT = [1, 1, 2, 0, 3, 1, 0, 2, 1, 1]

# 事件时间线的正确顺序
TIMELINE = [
    "卡娅的村镇遭遇屠戮",
    "杰特收养卡娅",
    "布热涅克收了圣杯派的劣质金币",
    "卡娅改进了炮架",
    "布热涅克的炼金套装到货了",
    "卡娅为杰特打造保险箱",
    "车队撤离比尔森",
    "苏多梅日战役打响",
    "你穿越了",
]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def serve():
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
    if not shots_on:
        return
    page.screenshot(path=os.path.join(QC, f"ending-{name}.png"))
    print(f"  [shot] ending-{name}.png")


def boot(page, dev="gate"):
    page.goto(f"{base_url}/?dev={dev}", wait_until="load")
    page.wait_for_timeout(500)


def flag(page, key):
    # 跳关本身不写存档；答错也不产生 dispatch，所以这里必须容忍 null
    return page.evaluate("""
      (() => {
        const raw = localStorage.getItem('chalice.ch1.save.v1');
        const s = raw ? JSON.parse(raw) : null;
        return (s && s.flags && s.flags[%r]) || false;
      })()
    """ % key)


def scene(page):
    return page.evaluate("document.querySelector('#scene').dataset.scene")


def run_gate(page):
    print("[0] 验金 → goldVerified → 出口")
    boot(page, "alchemy")
    page.wait_for_timeout(600)

    def card(text):
        return page.locator(".card", has_text=text).first

    # 金币 + 试金石 → 带划痕的试金石
    card("一袋金币").click()
    page.click('.slot[data-slot="0"]')
    page.wait_for_timeout(250)
    card("试金石").click()
    page.click('.slot[data-slot="1"]')
    page.wait_for_timeout(250)
    page.click("#btn-combine")
    page.wait_for_timeout(600)
    assert card("带划痕的试金石").count() == 1, "没留下划痕"

    # 炼金（跳过）拿强水
    card("完整的炼金套装").click()
    page.wait_for_timeout(250)
    page.evaluate("document.querySelector('[data-use=\"alchemy\"]').click()")
    page.wait_for_timeout(800)
    page.click(".alchemy__skip")
    page.wait_for_timeout(900)
    assert card("一小滴强水").count() == 1, "跳过炼金没发强水"

    # 条痕 + 强水 → 劣金现形
    card("带划痕的试金石").click()
    page.click('.slot[data-slot="0"]')
    page.wait_for_timeout(250)
    card("一小滴强水").click()
    page.click('.slot[data-slot="1"]')
    page.wait_for_timeout(250)
    page.click("#btn-combine")
    page.wait_for_timeout(700)
    assert flag(page, "goldVerified"), "验金完成没置 goldVerified"
    print("    验金通过，出口前置就位")


def run_muster(page):
    print("[1] 出口 → 清点（10 题 + 时间线）")
    boot(page, "gate")
    assert scene(page) == "outer", scene(page)
    page.click("#edge-right")
    page.wait_for_timeout(500)
    assert page.locator(".sheet__title").inner_text() == "整理情报", "清点面板没打开"
    shot(page, "01-muster")

    # 第一题答错：只提示错误，停在原题
    page.locator(".quiz__opt").nth(0).click()
    page.wait_for_timeout(300)
    assert "不对" in page.locator(".quiz__tip").inner_text(), "答错没提示"
    assert "第 1 / 10 题" in page.locator(".muster__count").inner_text(), "答错不该换题"
    assert not flag(page, "musterStep"), "答错不该推进"
    shot(page, "02-muster-wrong")

    # 10 题依次答对
    for i, ans in enumerate(RIGHT):
        page.locator(".quiz__opt").nth(ans).click()
        page.wait_for_timeout(700)
        if i == 0:
            assert "第 2 / 10 题" in page.locator(".muster__count").inner_text(), "答对没进下一题"
    page.wait_for_timeout(400)
    assert page.locator(".order__list").is_visible(), "10 题答完没进排序题"
    assert flag(page, "musterStep") == 10, "musterStep 没记住"
    shot(page, "03-order")

    texts = page.eval_on_selector_all(".order__card span", "els => els.map(e => e.textContent)")
    assert sorted(texts) == sorted(TIMELINE), "排序题的卡片不对"

    # 先故意排错：挑一对交换后不等于正确答案的
    wrong_pair = None
    for i, j in [(0, 1), (0, 2), (0, 8), (3, 7)]:
        trial = texts[:]
        trial[i], trial[j] = trial[j], trial[i]
        if trial != TIMELINE:
            wrong_pair = (i, j)
            break
    assert wrong_pair is not None, "找不到可用的错误排列"
    i, j = wrong_pair
    page.locator(".order__card").nth(i).click()
    page.locator(".order__card").nth(j).click()
    page.click(".muster__check")
    page.wait_for_timeout(300)
    assert "顺序不对" in page.locator(".order__foot .quiz__tip").inner_text(), "排错没提示"
    assert not flag(page, "musterDone"), "排错不该完成"

    # 逐位归位：把目标卡片换到第 i 位
    for i in range(len(TIMELINE)):
        texts = page.eval_on_selector_all(".order__card span", "els => els.map(e => e.textContent)")
        if texts[i] == TIMELINE[i]:
            continue
        j = texts.index(TIMELINE[i])
        page.locator(".order__card").nth(i).click()
        page.locator(".order__card").nth(j).click()
        page.wait_for_timeout(120)
    shot(page, "04-order-done")
    page.click(".muster__check")
    page.wait_for_timeout(1600)
    assert flag(page, "musterDone"), "排序对了没置 musterDone"
    assert page.locator("#modal").get_attribute("data-open") == "false", "答完面板没收起"

    # 第一幕：杰特掀帘进来（现在走 parley，不再是字幕）
    page.wait_for_function(
        "(() => { const t = document.querySelector('.parley__text');"
        " return t && t.textContent.includes('帘子'); })()",
        timeout=8000,
    )
    shot(page, "05-tent-briefing")
    assert not flag(page, "timeRead"), "第一幕不该已经读完星盘"
    print("    清点通过：10 题 + 时间线 → 第一幕开演")


def run_astro(page):
    print("[2] 第一幕 → 星盘")
    boot(page, "tent")
    page.wait_for_timeout(400)
    page.click("#edge-right")
    # 杰特进帐后的三问三答：遇到选项一律选第一条，点到最后自动开星盘
    for _ in range(200):
        if page.locator(".astro[data-step]").count():
            break
        if page.locator(".parley__choices:not([hidden]) .parley__choice").count():
            page.locator(".parley__choices:not([hidden]) .parley__choice").first.click()
        else:
            page.mouse.click(800, 200)
        page.wait_for_timeout(180)
    page.wait_for_selector(".astro[data-step='sight']", timeout=8000)
    page.wait_for_timeout(500)
    shot(page, "04-astro-1")

    # 第一步：起始 34°，按 11 下到 45°，夹紧读数
    for _ in range(11):
        page.keyboard.press("ArrowRight")
    page.click('[data-act="clamp"]')
    page.wait_for_timeout(500)
    assert "45°00′" in page.locator("#astro-readout").inner_text(), page.locator("#astro-readout").inner_text()
    shot(page, "05-astro-2")

    # 翻面 → 星网从 26° 外转回正确时角（1° 一下，按 26 下）
    page.click('[data-act="flip"]')
    page.wait_for_timeout(900)
    assert page.locator(".astro").get_attribute("data-step") == "align"
    for _ in range(26):
        page.keyboard.press("ArrowLeft")
    page.click('[data-act="lock"]')
    page.wait_for_timeout(500)
    assert page.locator(".astro").get_attribute("data-step") == "rule", "星网没咬住"

    # 规则尺拨 52° 到太阳记号上，读时
    for _ in range(52):
        page.keyboard.press("ArrowLeft")
    page.click('[data-act="read"]')
    page.wait_for_timeout(600)
    assert page.locator(".astro").get_attribute("data-step") == "done", page.locator("#astro-goal").inner_text()
    assert "03:00" in page.locator("#astro-readout").inner_text(), page.locator("#astro-readout").inner_text()
    shot(page, "06-astro-done")
    assert flag(page, "timeRead"), "timeRead 未置位"

    page.locator('[data-act="close"]').click()
    page.wait_for_timeout(700)
    assert page.locator(".parley__text").is_visible(), "收起星盘后没接上杰特的对白"
    assert "夜课" in page.locator(".parley__text").inner_text(), page.locator(".parley__text").inner_text()
    # 杰特交代完圣餐礼就出帐，场景自动切到营门外（第二幕）
    for _ in range(10):
        page.mouse.click(800, 430)
        page.wait_for_timeout(300)
    page.wait_for_function("document.querySelector('#scene').dataset.scene === 'outside'", timeout=30000)
    shot(page, "07-outside")
    print("    星盘通过：读数 03:00（夜课）→ 第二幕")


def run_end(page):
    print("[3] 尾声")

    def phase_now():
        return page.evaluate("document.querySelector('.epilogue')?.dataset.phase")

    def wait_phase(name, timeout=15000):
        # 按阶段等，不按秒数算：截图本身也要花时间，累加起来会错过 0.6s 的手机桌面
        page.wait_for_function(
            f"document.querySelector('.epilogue')?.dataset.phase === '{name}'",
            timeout=timeout,
        )

    def click_until(name, tries=14):
        for _ in range(tries):
            if phase_now() == name:
                return
            page.mouse.click(800, 200)
            page.wait_for_timeout(260)
        assert phase_now() == name, f"没走到 {name}（当前 {phase_now()}）"

    boot(page, "ending")
    # 圣餐礼已开始：过场不再重播，直接起尾声
    page.wait_for_selector(".epilogue", timeout=8000)
    page.wait_for_timeout(300)
    assert page.locator(".epilogue").count() == 1, "尾声没起来"
    assert phase_now() == "stage", f"尾声起手不对：{phase_now()}"
    shot(page, "07-epilogue-line")

    # 石板浮起 → 白光 → 黑屏代码 → 手机桌面闪一下 → 杰特特写
    click_until("white")
    shot(page, "08-epilogue-white")
    wait_phase("tablet", timeout=6000)
    click_until("screen")
    page.wait_for_timeout(900)          # 等打字机敲出几个字再拍
    assert page.locator(".epilogue__boot span").inner_text().startswith("SYSTEM"), "黑屏代码没敲出来"
    shot(page, "09-epilogue-boot")
    wait_phase("phone", timeout=6000)
    page.wait_for_timeout(250)          # 等它从透明闪到全亮再拍
    shot(page, "10-epilogue-phone")
    wait_phase("dark", timeout=6000)
    click_until("gaze")
    page.wait_for_timeout(1400)         # 特写是 1.8s 淡入，等它亮起来
    shot(page, "11-epilogue-gaze")

    page.click(".epilogue__skip")
    page.wait_for_timeout(700)
    assert page.locator(".epilogue__end").is_visible(), "章末卡没出现"
    assert "以圣杯之名" in page.locator(".epilogue__title").inner_text()
    shot(page, "12-end-card")

    # 重看：上一次的时间轴要清干净，从第一句重新开始
    page.click('[data-act="replay"]')
    page.wait_for_timeout(1200)
    assert phase_now() == "stage", f"重看没有回到开头：{phase_now()}"
    assert page.locator(".epilogue__end").is_hidden(), "重看后章末卡还挂着"

    # 尾声进行到一半刷新：靠存档里的 communionStarted 自动续播，别把人晾在空营门外
    page.goto(f"{base_url}/", wait_until="load")
    page.wait_for_selector(".epilogue", timeout=8000)
    page.wait_for_timeout(300)
    assert phase_now() == "stage", f"刷新后没有续播尾声：{phase_now()}"
    print("    尾声通过（含重看 / 刷新续播）")


def run_commune(page):
    print("[2.5] 营门外过场 → 自动起尾声")
    boot(page, "outside")
    page.wait_for_timeout(1500)
    assert scene(page) == "outside", scene(page)
    page.wait_for_function(
        "(() => { const t = document.querySelector('.parley__text');"
        " return t && t.textContent.includes('夜风刺骨'); })()",
        timeout=8000,
    )
    shot(page, "06-commune")
    # 四句旁白要点过去，最后一句播完自动发动神迹
    for _ in range(14):
        if page.locator(".epilogue").count():
            break
        page.mouse.click(800, 200)
        page.wait_for_timeout(320)
    page.wait_for_selector(".epilogue", timeout=45000)
    print("    过场自动接上尾声")


def run_badend(page):
    print("[3] 第三问选投诚 → 坏结局 → 回到过去")
    boot(page, "tent")
    page.wait_for_timeout(400)
    page.click("#edge-right")

    picks = [0, 0, 2]          # 出差 / 真的 / 投诚
    for _ in range(240):
        if page.locator(".badend.is-on").count():
            break
        sel = ".parley__choices:not([hidden]) .parley__choice"
        if page.locator(sel).count():
            page.locator(sel).nth(picks.pop(0) if picks else 0).click()
        else:
            page.mouse.click(800, 200)
        page.wait_for_timeout(170)

    assert page.locator(".badend.is-on").is_visible(), "没进坏结局"
    assert "附身的异端" in page.locator("#badend-title").inner_text(), page.locator("#badend-title").inner_text()
    page.wait_for_timeout(900)          # 等黑场淡完再截
    shot(page, "08-badend")

    page.click("#badend-back")
    page.wait_for_selector(".parley__choice", timeout=6000)
    page.wait_for_timeout(500)
    assert page.locator("#badend").is_hidden(), "黑屏没收起"
    # 回到第三问：三个选项重新出现
    opts = page.locator(".parley__choices:not([hidden]) .parley__choice")
    assert opts.count() == 3, f"没有回到第三问（{opts.count()} 个选项）"
    shot(page, "09-badend-return")
    print("    坏结局与「回到过去」：通过")


CASES = {
    "gate": run_gate,
    "muster": run_muster,
    "astro": run_astro,
    "badend": run_badend,
    "commune": run_commune,
    "end": run_end,
}


def main():
    global base_url, shots_on
    ap = argparse.ArgumentParser()
    ap.add_argument("-c", "--case", default="all", choices=["all", *CASES])
    ap.add_argument("--shots", action="store_true")
    args = ap.parse_args()
    shots_on = args.shots
    base_url = f"http://127.0.0.1:{serve()}"

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1600, "height": 900})
        page.on("pageerror", lambda e: ERRORS.append(f"pageerror: {e}"))
        page.on("console", lambda m: ERRORS.append(f"console.error: {m.text}") if m.type == "error" else None)
        page.on("response", lambda r: ERRORS.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None)

        picked = CASES.values() if args.case == "all" else [CASES[args.case]]
        for fn in picked:
            fn(page)
        browser.close()

    if ERRORS:
        print("\n!! 运行时报错:")
        for e in ERRORS:
            print("   ", e)
        raise SystemExit(1)
    print("\n全部通过，无控制台报错。")


if __name__ == "__main__":
    main()
