# -*- coding: utf-8 -*-
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
os.chdir(ROOT)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    for port in (5199, 5231, 5232):
        try:
            srv = ThreadingHTTPServer(("127.0.0.1", port), Quiet)
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            return port
        except OSError:
            continue
    raise RuntimeError("no port")


def main():
    port = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1600, "height": 900})
        page.on("pageerror", lambda e: print("PAGEERROR", e))
        page.goto(f"http://127.0.0.1:{port}/?dev=alchemy", wait_until="load")
        page.wait_for_timeout(700)
        page.click('[data-use="alchemy"]')
        page.wait_for_timeout(500)

        info = page.evaluate(
            """() => {
              const s = document.querySelector('.alchemy__stage').getBoundingClientRect();
              const p = document.querySelector('.hose__outer');
              const b = p.getBBox();
              const hood = document.querySelector('.alchemy__hood');
              const hr = hood.getBoundingClientRect();
              const br = document.querySelector('.alchemy__bowl').getBoundingClientRect();
              const m = document.querySelector('.alchemy__bottle-mouth').getBoundingClientRect();
              return {
                stage: [s.x, s.y, s.width, s.height],
                d: p.getAttribute('d'),
                bbox: [b.x, b.y, b.width, b.height],
                stroke: getComputedStyle(p).stroke,
                hoodT: hood.style.transform,
                hood: [hr.x, hr.y, hr.width, hr.height],
                bowl: [br.x, br.y, br.width, br.height],
                mouth: [m.x, m.y, m.width, m.height]
              };
            }"""
        )
        for k, v in info.items():
            print(k, v)

        browser.close()


main()
