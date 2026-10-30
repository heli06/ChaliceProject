# -*- coding: utf-8 -*-
"""跑全部回归：python tests/run_all.py [--filter 关键字]"""
import argparse
import os
import sys
import time
import traceback

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from playwright.sync_api import sync_playwright

import test_flows
from harness import launch, serve

TESTS = [
    ("title_prologue", test_flows.test_title_and_prologue_first_run),
    ("storage_blocked", test_flows.test_storage_blocked_boot),
    ("restart_query", test_flows.test_restart_preserves_signed_query),
    ("audio_resume", test_flows.test_audio_resume_after_sfx),
    ("chant_solo", test_flows.test_chant_solo),
    ("viewport_fit", test_flows.test_viewport_fit),
    ("scene_item_picker", test_flows.test_scene_item_picker),
    ("modal_hides_archive", test_flows.test_modal_hides_archive),
    ("diary_quest_and_panel_restore", test_flows.test_diary_quest_and_panel_restore),
    ("cheese_clue_quest_clears_on_candle", test_flows.test_cheese_clue_quest_clears_on_candle),
    ("scene_switch_keeps_held_item", test_flows.test_scene_switch_keeps_held_item),
    ("puzzle_skip_countdown", test_flows.test_puzzle_skip_countdown),
    ("parley_stable_height", test_flows.test_parley_stable_height),
    ("inner_core", test_flows.test_inner_core),
    ("outer_light_lock_table", test_flows.test_outer_light_lock_and_table),
    ("astrolabe_resume", test_flows.test_astrolabe_resume_after_craft),
    ("astrolabe_quests", test_flows.test_astrolabe_quests),
    ("bad_endings_burn", test_flows.test_bad_endings_and_burn_return),
    ("night_lesson_refresh", test_flows.test_night_lesson_refresh),
    ("archive", test_flows.test_archive_after_first_ending),
    ("slang_sheets", test_flows.test_slang_sheets_layout),
    ("alchemy_skip", test_flows.test_alchemy_skip_with_achievement),
    ("compact_lock_table", test_flows.test_compact_lock_and_table),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--filter", default="", help="只跑名字包含该关键字的用例")
    args = ap.parse_args()

    httpd = serve()
    print(f"server: http://127.0.0.1:{httpd.server_port}/", flush=True)
    failed = 0
    passed = 0
    try:
        with sync_playwright() as p:
            try:
                browser = launch(p)
            except Exception as e:
                print("无法启动浏览器：", e)
                print("本地可设 CHALICE_CHANNEL=chrome；CI 需要 playwright install chromium")
                return 2
            for name, fn in TESTS:
                if args.filter and args.filter not in name:
                    continue
                t0 = time.time()
                print(f"RUN  {name}", flush=True)
                try:
                    fn(browser)
                    passed += 1
                    print(f"PASS {name}  ({time.time() - t0:.1f}s)", flush=True)
                except Exception:
                    failed += 1
                    print(f"FAIL {name}", flush=True)
                    traceback.print_exc(limit=4)
            browser.close()
    finally:
        httpd.shutdown()
    print(f"\n==== {passed} passed, {failed} failed ====")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
