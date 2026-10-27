# -*- coding: utf-8 -*-
"""最小测试脚手架：本地静态服务 + Playwright + 存档种子。

不依赖 pytest：`python tests/run_all.py` 即可。CI 里用 Playwright 自带的
Chromium；本地默认也可以用系统 Chrome（CHALICE_CHANNEL=chrome）。
"""
import functools
import http.server
import json
import os
import socket
import sys
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAVE_KEY = "chalice.ch1.save.v1"
META_KEY = "chalice.ch1.meta.v1"


def _free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


PORT = int(os.environ.get("CHALICE_TEST_PORT") or _free_port())
BASE = f"http://127.0.0.1:{PORT}/"


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(_Quiet, directory=ROOT)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    # 等端口可用
    for _ in range(50):
        try:
            with socket.create_connection(("127.0.0.1", PORT), 0.1):
                break
        except OSError:
            time.sleep(0.05)
    return httpd


def launch(p):
    channel = os.environ.get("CHALICE_CHANNEL", "").strip()
    if channel:
        try:
            return p.chromium.launch(channel=channel, headless=True)
        except Exception:
            pass
    return p.chromium.launch(headless=True)


def make_state(scene="inner", items=None, clues=None, flags=None, **kw):
    st = {
        "version": 1,
        "scene": scene,
        "items": list(items or []),
        "clues": list(clues or []),
        "read": [],
        "seenClues": [],
        "keywords": [],
        "slangGuesses": {},
        "slangConfirmed": False,
        "selected": None,
        "slots": [None, None],
        "flags": dict(flags or {}),
        "quests": [],
        "solved": {},
        "ui": {"panelOpen": False, "tab": "items"},
    }
    st.update(kw)
    return st


def make_meta(achievements=None, first_ending=False, seen=None):
    return {
        "endings": {},
        "achievements": dict(achievements or {}),
        "firstEnding": bool(first_ending),
        "seen": dict(seen or {}),
    }


def _init(page, st, meta):
    if st is not None:
        page.add_init_script(
            "localStorage.setItem(%s, %s)" % (json.dumps(SAVE_KEY), json.dumps(json.dumps(st)))
        )
    if meta is not None:
        page.add_init_script(
            "localStorage.setItem(%s, %s)" % (json.dumps(META_KEY), json.dumps(json.dumps(meta)))
        )


def open_page(browser, st=None, meta=None, qs="", viewport=(1600, 900), touch=False, mobile=False, init_script=None):
    """开一个独立 context；返回 (context, page, errors)。"""
    ctx = browser.new_context(
        viewport={"width": viewport[0], "height": viewport[1]},
        has_touch=touch,
        is_mobile=mobile,
    )
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
    page.on(
        "console",
        # 资源 404 由下面的 response 监听兜底；这里只留真正的 JS/控制台错误，
        # 避免偶发的 "Failed to load resource"（无 URL）把测试带崩。
        lambda m: errs.append(f"console: {m.text}")
        if m.type == "error"
        and "favicon" not in m.text
        and not m.text.startswith("Failed to load resource")
        else None,
    )
    page.on(
        "response",
        lambda r: errs.append(f"HTTP {r.status}: {r.url}")
        if r.status >= 400 and "favicon" not in r.url
        else None,
    )
    _init(page, st, meta)
    if init_script:
        page.add_init_script(init_script)
    page.goto(BASE + qs, wait_until="load")
    page.wait_for_timeout(800)
    return ctx, page, errs


def enter(page, timeout=1500):
    """标题页 → 继续/开始。种子档一般会直接显示“继续”。"""
    if page.locator("#title").is_visible():
        if page.locator("#title-continue").is_visible():
            page.click("#title-continue")
        else:
            page.click("#title-start")
        page.wait_for_timeout(timeout)
        # 标题淡出是 680ms，整机负载高时可能更晚；等它真正 hidden，
        # 否则后续点抽屉会被还盖在上面的标题层吞掉。
        try:
            page.wait_for_selector("#title", state="hidden", timeout=5000)
        except Exception:
            pass


def saved(page):
    raw = page.evaluate("localStorage.getItem(%s)" % json.dumps(SAVE_KEY))
    return json.loads(raw) if raw else {}


def meta(page):
    raw = page.evaluate("localStorage.getItem(%s)" % json.dumps(META_KEY))
    return json.loads(raw) if raw else {}


def wait_for(page, selector, timeout=6000, poll=100):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if page.locator(selector).count():
            return True
        page.wait_for_timeout(poll)
    return False


def open_panel(page, tab="items"):
    page.click(f'.dock__btn[data-open="{tab}"]')
    page.wait_for_function("() => document.querySelector('#panel')?.dataset.open === 'true'", timeout=5000)
    page.wait_for_timeout(250)


def close_panel(page):
    page.click("#panel-close")
    page.wait_for_timeout(300)


def select_item(page, text):
    page.wait_for_selector(f'.card:has-text("{text}")', timeout=5000)
    page.evaluate(
        "t => { const c=[...document.querySelectorAll('.card')].find(x=>x.textContent.includes(t)); if(c)c.click(); }",
        text,
    )
    page.wait_for_timeout(350)


def use_item(page, text, action="食用"):
    select_item(page, text)
    page.evaluate(
        "a => document.querySelector(`[data-use=\"${a}\"]`)?.click()", action
    )
    page.wait_for_timeout(500)


def close_sheet(page):
    page.click(".sheet__close")
    page.wait_for_timeout(450)


def assert_clean(errs):
    bad = [e for e in errs if "favicon" not in e]
    assert not bad, "运行时报错:\n" + "\n".join(bad[-6:])


def wait_until(page, fn, timeout=8000, poll=150):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if fn():
            return True
        page.wait_for_timeout(poll)
    return False
