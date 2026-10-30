# -*- coding: utf-8 -*-
"""核心流程回归：标题/独白、内帐、外帐、星盘、黑话表、小屏纸页。"""
import time

from harness import (
    assert_clean, close_panel, close_sheet, enter, make_meta, make_state,
    meta, open_page, open_panel, saved, select_item,
)


def test_title_and_prologue_first_run(browser):
    ctx, page, errs = open_page(browser, qs="?reset=1&resetmeta=1")
    try:
        assert page.locator("#title").is_visible(), "标题页没有出现"
        page.click("#title-start")
        page.wait_for_timeout(900)
        assert page.locator("#flashback").is_visible(), "点开始后没有进入闪回"
        page.keyboard.press("Escape")
        page.wait_for_timeout(1600)
        assert page.locator("#prologue").is_visible(), "闪回结束后没有进入独白"
        assert page.locator("#prologue-skip").is_hidden(), "首次游玩不该显示独白跳过"
        assert page.locator("#prologue-lines p").count() == 5, "独白行数不对"
        # 让它自然播完（约 8.3s），确认能进内帐
        page.wait_for_timeout(9000)
        assert saved(page).get("scene") == "inner", "独白结束后没有进入内帐"
        assert page.locator(".scene[data-scene='inner']").count() == 1, "内帐场景没有渲染"
        assert_clean(errs)
    finally:
        ctx.close()


STORAGE_BLOCKED = """
  Storage.prototype.getItem = function(){ throw new DOMException('storage blocked', 'SecurityError'); };
  Storage.prototype.setItem = function(){ throw new DOMException('storage blocked', 'SecurityError'); };
"""


def test_storage_blocked_boot(browser):
    # 平台 iframe / 隐私模式禁用 localStorage 时，至少标题页要能起来
    ctx, page, errs = open_page(browser, qs="?reset=1&resetmeta=1", init_script=STORAGE_BLOCKED)
    try:
        page.wait_for_selector("#title", state="visible", timeout=5000)
        assert page.locator("#title-start").is_visible(), "存储被禁时标题页没有渲染"
        assert_clean(errs)
    finally:
        ctx.close()


def test_restart_preserves_signed_query(browser):
    # 平台播放页的查询串带签名：重开只能改 hash，不能把查询串冲掉
    st = make_state(scene="outer", flags={"outerLit": True})
    ctx, page, errs = open_page(browser, st=st, qs="?auth_key=demo&signature=demo")
    try:
        enter(page)
        page.click("#btn-menu")
        page.wait_for_timeout(250)
        page.click("#menu-restart")
        page.wait_for_timeout(150)
        page.click("#menu-restart")
        page.wait_for_timeout(2200)
        assert "auth_key=demo" in page.url and "signature=demo" in page.url, page.url
        assert "#autostart" not in page.url, page.url
        assert page.locator("#title").is_hidden(), "重开后没有直接进入开场"
        assert_clean(errs)
    finally:
        ctx.close()


def test_chant_solo(browser):
    # 圣咏期间只留 ending 通道；UI/hum 被挡，退出后 UI 音效恢复
    ctx, page, errs = open_page(browser, qs="?dev=ending", init_script="window.__CHALICE_TEST__ = true")
    try:
        deadline = time.time() + 10
        st = None
        while time.time() < deadline:
            st = page.evaluate("() => window.__audioDebug?.state() || null")
            if st and st.get("solo"):
                break
            page.mouse.click(800, 450)
            page.wait_for_timeout(400)
        assert st and st.get("solo") == "ending", f"圣咏独占层没有生效: {st}"
        assert any(x["channel"] == "ending" and not x["paused"] for x in st["live"]), f"圣咏没有在播: {st}"

        page.evaluate("() => window.__audioDebug.playSfx('ui-click')")
        page.evaluate("() => window.__audioDebug.playSfx('hum')")
        page.wait_for_timeout(300)
        st2 = page.evaluate("() => window.__audioDebug.state()")
        assert all(x["channel"] == "ending" for x in st2["live"]), f"独占期间混进了别的音效: {st2}"
        assert any(x["channel"] == "ending" and not x["paused"] for x in st2["live"]), f"圣咏被音效打断: {st2}"

        page.click(".epilogue__skip")
        page.wait_for_timeout(600)
        st3 = page.evaluate("() => window.__audioDebug.state()")
        assert not st3.get("solo"), f"退出尾声后独占层没有清掉: {st3}"
        page.evaluate("() => window.__audioDebug.playSfx('hum')")
        page.wait_for_timeout(120)
        st4 = page.evaluate("() => window.__audioDebug.state()")
        assert any(x["channel"] == "" for x in st4["live"]), f"退出独占后普通音效没有恢复: {st4}"
        assert_clean(errs)
    finally:
        ctx.close()


def _rect(page, selector):
    return page.evaluate(
        """(sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) };
        }""",
        selector,
    )


def test_viewport_fit(browser):
    # 模拟手机浏览器：布局 1600×900，但真正可视只有 894×503，且顶部偏移 104
    st = make_state(
        scene="outer",
        clues=["kaya-diary"],
        flags={"outerLit": True},
        quests=[{"id": "q-test", "text": "确认任务栏在可视区域内。", "done": False}],
    )
    ctx, page, errs = open_page(browser, st=st, init_script="window.__CHALICE_TEST__ = true")
    try:
        page.evaluate(
            "() => window.__setViewportForTest({ width: 894, height: 503, offsetTop: 104, offsetLeft: 0, scale: 1 })"
        )
        page.wait_for_timeout(150)
        transform = page.evaluate("() => document.body.style.transform")
        assert transform and "scale(" in transform, f"没有应用可视视口缩放: {transform}"

        title = _rect(page, "#title")
        assert title and title["l"] >= -1 and title["t"] >= 103 and title["r"] <= 895 and title["b"] <= 608, f"标题页没有贴合可视区域: {title}"

        enter(page)
        stage = _rect(page, "#stage")
        quest = _rect(page, "#quest")
        assert stage and stage["t"] >= 103 and stage["r"] <= 895 and stage["b"] <= 608, f"舞台没有贴合可视区域: {stage}"
        assert quest and quest["t"] >= stage["t"] and quest["b"] <= stage["b"], f"任务目标被裁掉了: {quest}"

        page.click('.dock__btn[data-open="clues"]')
        page.wait_for_timeout(350)
        page.evaluate("() => document.querySelector('.card')?.click()")
        page.wait_for_selector(".sheet", timeout=5000)
        page.wait_for_timeout(300)
        close = _rect(page, ".sheet__close")
        assert close and close["t"] >= 103 and close["r"] <= 895 and close["b"] <= 608, f"模态框关闭按钮被裁掉了: {close}"
        assert_clean(errs)
    finally:
        ctx.close()

    # 普通桌面 / 常见手机横屏：visualViewport 与布局视口一致，不能加 transform
    for w, h in [(1600, 900), (844, 390), (540, 233)]:
        ctx, page, errs = open_page(browser, st=make_state(scene="outer", flags={"outerLit": True}), viewport=(w, h))
        try:
            assert page.evaluate("() => document.body.style.transform") == "", f"{w}x{h} 被错误缩放"
            stage = _rect(page, "#stage")
            expected = min(w, h * 16 / 9)
            assert stage and abs((stage["r"] - stage["l"]) - expected) <= 2, f"{w}x{h} 舞台宽度变了: {stage}"
            if (w, h) == (1600, 900):
                assert stage["l"] == 0 and stage["t"] == 0, f"正常桌面舞台位置变了: {stage}"
            assert_clean(errs)
        finally:
            ctx.close()


def test_scene_item_picker(browser):
    # 纯道具场景不再要求先开背包：点油灯直接弹道具选择器，选错不关，选对自动接住新形态
    st = make_state(scene="inner", items=["candle", "cheese", "tablet"])
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        page.click('.hotspot[data-id="lamp"]')
        page.wait_for_selector(".item-picker", timeout=5000)
        assert "请选择要互动的道具" in page.locator(".item-picker__hint").inner_text()
        page.click('.item-picker__item[data-id="cheese"]')
        page.wait_for_timeout(200)
        assert page.locator(".item-picker").is_visible(), "选错道具后选择器不应关闭"
        assert "没有用" in page.locator(".item-picker__message").inner_text()
        page.click('.item-picker__item[data-id="candle"]')
        page.wait_for_timeout(500)
        assert page.locator(".item-picker").count() == 0, "选对道具后选择器没有关闭"
        assert "燃烧的蜡烛" in page.locator(".held__name").inner_text(), "形态变化后没有自动手持"
        # 点场景空白处不应清空手持；只有手持条的 × 才能取消
        page.mouse.click(80, 500)
        page.wait_for_timeout(200)
        assert page.locator("#held").is_visible(), "点击场景空白处不应取消选中"
        page.click("#held-cancel")
        page.wait_for_timeout(200)
        assert page.locator("#held").is_hidden(), "手持条 × 没有取消选中"
        assert_clean(errs)
    finally:
        ctx.close()


def test_modal_hides_archive(browser):
    st = make_state(scene="inner", clues=["iou"])
    meta = make_meta(first_ending=True)
    ctx, page, errs = open_page(browser, st=st, meta=meta)
    try:
        enter(page)
        page.wait_for_timeout(300)
        assert page.locator("#top-archive").is_visible(), "首通后档案入口没有出现"
        open_panel(page)
        page.click('.tab[data-tab="clues"]')
        page.wait_for_timeout(250)
        page.click(".card")
        page.wait_for_selector(".sheet", timeout=5000)
        assert not page.locator("#top-archive").is_visible(), "模态框打开时档案入口没有隐藏"
        close_sheet(page)
        page.wait_for_timeout(300)
        assert page.locator("#top-archive").is_visible(), "模态框关闭后档案入口没有恢复"
        assert_clean(errs)
    finally:
        ctx.close()


def test_diary_quest_and_panel_restore(browser):
    # 吃干酪后出现“看看新获得的线索”；看日记时把该临时任务清掉；独白结束后恢复原面板标签
    st = make_state(
        scene="inner",
        items=["cheese", "candle", "tablet"],
        clues=["kaya-diary"],
        flags={"kayaDiaryEnd": True},
    )
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        open_panel(page)
        page.click('.card:has-text("半块干酪")')
        page.wait_for_timeout(200)
        page.click('[data-use="cheese"]')
        page.wait_for_timeout(500)
        quest_text = page.locator("#quest-list").inner_text()
        assert "看看新获得的线索" in quest_text, f"吃干酪后没有临时线索任务: {quest_text}"

        page.click('.tab[data-tab="clues"]')
        page.wait_for_timeout(300)
        page.click('.card:has-text("日记")')
        page.wait_for_selector(".sheet", timeout=5000)
        close_sheet(page)
        page.wait_for_timeout(900)
        assert page.locator(".parley").is_visible(), "看完日记后没有出现内心独白"
        qs = saved(page).get("quests", [])
        clue_q = next((q for q in qs if q["id"] == "q-check-clue"), None)
        assert clue_q and clue_q["done"], "查看日记后临时任务没有清掉"

        for _ in range(10):
            if not page.locator(".parley").is_visible():
                break
            page.keyboard.press("Space")
            page.wait_for_timeout(320)
        page.wait_for_timeout(300)
        assert page.locator("#panel").get_attribute("data-open") == "true", "独白结束后没有恢复面板"
        assert saved(page).get("ui", {}).get("tab") == "clues", "独白结束后没有恢复原标签"
        assert_clean(errs)
    finally:
        ctx.close()


def test_cheese_clue_quest_clears_on_candle(browser):
    st = make_state(scene="inner", items=["cheese", "candle", "tablet"], clues=["kaya-diary"])
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        open_panel(page)
        page.click('.card:has-text("半块干酪")')
        page.wait_for_timeout(200)
        page.click('[data-use="cheese"]')
        page.wait_for_timeout(500)
        close_panel(page)
        page.click("#held-cancel")
        page.click('.hotspot[data-id="lamp"]')
        page.wait_for_selector(".item-picker", timeout=5000)
        page.click('.item-picker__item[data-id="candle"]')
        page.wait_for_timeout(600)
        qs = saved(page).get("quests", [])
        clue_q = next((q for q in qs if q["id"] == "q-check-clue"), None)
        assert clue_q and clue_q["done"], "直接点蜡烛后临时任务没有清掉"
        assert_clean(errs)
    finally:
        ctx.close()


def test_scene_switch_keeps_held_item(browser):
    # 内帐 -> 外帐：手持的燃烧蜡烛不能被场景切换清掉，否则点完油灯又要重开背包
    st = make_state(
        scene="inner",
        items=["lit-candle", "cheese"],
        flags={"candleLit": True},
        selected="lit-candle",
    )
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        assert "燃烧的蜡烛" in page.locator(".held__name").inner_text()
        page.click('.scene__edge[data-side="right"]')
        page.wait_for_function("() => document.querySelector('.scene')?.dataset.scene === 'outer'", timeout=5000)
        page.wait_for_timeout(300)
        assert page.locator("#held").is_visible(), "切到外帐后手持道具消失了"
        assert "燃烧的蜡烛" in page.locator(".held__name").inner_text()
        assert saved(page).get("selected") == "lit-candle", "场景切换把 selected 清掉了"
        assert_clean(errs)
    finally:
        ctx.close()


def test_puzzle_skip_countdown(browser):
    # 保险箱：开箱/使用道具两个入口；拼豆首次 60 秒后跳过，跳过不发成就但正常开箱
    st = make_state(scene="outer", items=["flail", "cheese"], flags={"outerLit": True})
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        page.click('.hotspot[data-id="safe"]')
        page.wait_for_selector(".confirm__actions", timeout=5000)
        acts = page.locator(".confirm__actions").inner_text()
        assert "开箱" in acts and "使用道具" in acts
        page.click('.confirm__actions [data-act="no"]')
        page.wait_for_selector(".item-picker", timeout=5000)
        page.click('.item-picker__item[data-id="cheese"]')
        page.wait_for_timeout(200)
        assert page.locator(".item-picker").is_visible(), "保险箱选错道具后选择器不应关闭"
        page.click(".item-picker__close")
        page.wait_for_timeout(250)

        page.click('.hotspot[data-id="safe"]')
        page.wait_for_selector(".confirm__actions", timeout=5000)
        page.click('.confirm__actions [data-act="yes"]')
        page.wait_for_selector(".sheet--lock", timeout=5000)
        skip = page.locator('.sheet--lock [data-act="skip"]')
        assert "60秒后可跳过" in skip.inner_text()
        assert skip.is_disabled()
        page.evaluate("() => { const real = Date.now; Date.now = () => real() + 61000; }")
        page.wait_for_timeout(700)
        assert skip.inner_text().strip() == "跳过"
        assert not skip.is_disabled()
        skip.click()
        page.wait_for_timeout(1600)
        assert page.locator(".sheet--lock").count() == 0
        assert saved(page).get("flags", {}).get("safeOpen") is True
        assert "cipher-1" in saved(page).get("items", [])
        assert not meta(page).get("achievements", {}).get("lock"), "跳过拼豆不应发成就"
        assert_clean(errs)
    finally:
        ctx.close()


def test_parley_stable_height(browser):
    # 杰特/圣餐礼共用 parley：逐字出第二行时框高不能跳
    ctx, page, errs = open_page(browser, qs="?dev=ending", viewport=(540, 233))
    try:
        page.wait_for_selector(".parley", state="visible", timeout=8000)
        page.wait_for_timeout(150)
        h0 = page.evaluate("() => document.querySelector('.parley')?.getBoundingClientRect().height || 0")
        page.wait_for_timeout(1200)
        h1 = page.evaluate("() => document.querySelector('.parley')?.getBoundingClientRect().height || 0")
        assert h0 > 0 and abs(h0 - h1) <= 2, f"对话框高度跳动: {h0} -> {h1}"
        assert_clean(errs)
    finally:
        ctx.close()


def test_audio_resume_after_sfx(browser):
    # 模拟平台把 BGM 暂停：音效后应恢复同一首；关掉音乐后不该被音效拉回来
    st = make_state(scene="inner")
    ctx, page, errs = open_page(browser, st=st, init_script="window.__CHALICE_TEST__ = true")
    try:
        enter(page)
        page.wait_for_function("() => window.__audioDebug && window.__audioDebug.state().name", timeout=6000)
        if page.evaluate("() => window.__audioDebug.state().paused"):
            page.click("#btn-menu")
            page.wait_for_timeout(350)
            page.click("#btn-menu")
            page.wait_for_timeout(200)
        before = page.evaluate("() => window.__audioDebug.state()")
        assert not before["paused"], f"BGM 没有先播起来: {before}"

        page.evaluate("() => window.__audioDebug.pauseBgm()")
        page.evaluate("() => window.__audioDebug.playSfx('ui-click')")
        page.wait_for_timeout(500)
        after = page.evaluate("() => window.__audioDebug.state()")
        assert after["paused"] is False, f"音效后 BGM 没有恢复: {after}"
        assert after["t"] >= before["t"] - 0.05, f"BGM 被重置而不是续播: {before} -> {after}"

        page.click("#btn-bgm")
        page.wait_for_timeout(250)
        page.evaluate("() => window.__audioDebug.pauseBgm()")
        page.evaluate("() => window.__audioDebug.playSfx('ui-click')")
        page.wait_for_timeout(350)
        off = page.evaluate("() => window.__audioDebug.state()")
        assert off["on"] is False, f"音乐开关没有关掉: {off}"
        assert off["node"] is False or off["paused"] is True, f"关掉音乐后又被音效拉起来了: {off}"
        assert_clean(errs)
    finally:
        ctx.close()


def test_inner_core(browser):
    st = make_state(scene="inner")
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        # 药汤
        page.click('.hotspot[data-id="soup"]')
        page.wait_for_timeout(500)
        s = saved(page)
        assert "bowl" in s["items"], "药汤没有给出陶碗"
        assert s["flags"].get("soupDrunk"), "soupDrunk 未置位"
        # 床边包裹
        page.click('.hotspot[data-id="parcel"]')
        page.wait_for_timeout(500)
        s = saved(page)
        assert {"candle", "cheese", "tablet"} <= set(s["items"]), "包裹掉落不全"
        assert "kaya-diary" in s["clues"], "日记没有进线索栏"
        # 干酪一周目只能吃一次
        open_panel(page)
        select_item(page, "半块干酪")
        page.evaluate("() => document.querySelector('[data-use=\"cheese\"]')?.click()")
        page.wait_for_timeout(500)
        s = saved(page)
        assert s["flags"].get("cheeseEaten"), "干酪没有记录一周目已吃"
        # 取消选中再选回来，按钮应该已经消失
        select_item(page, "半块干酪")
        assert page.locator('[data-use="cheese"]').count() == 0, "一周目干酪仍可再次食用"
        close_panel(page)
        # 便条：读完 → 线索 + 独白 + 光点消失
        page.click('.hotspot[data-id="note"]')
        page.wait_for_timeout(500)
        close_sheet(page)
        page.wait_for_timeout(800)
        s = saved(page)
        assert "note" in s["clues"], "便条没有进线索栏"
        assert page.locator(".hotspot[data-id='note']").count() == 0, "读完便条后光点还在"
        assert page.locator(".parley").is_visible(), "便条独白没有出现"
        for _ in range(8):
            if not page.locator(".parley").is_visible():
                break
            page.keyboard.press("Space")
            page.wait_for_timeout(350)
        assert saved(page)["flags"].get("mono-note-jet"), "便条独白标记没有写入"
        assert "is-monologue" not in (page.get_attribute("body", "class") or ""), "独白结束后类没清掉"
        assert_clean(errs)
    finally:
        ctx.close()


def test_outer_light_lock_and_table(browser):
    st = make_state(
        scene="outer",
        items=["lit-candle", "slang-table"],
        flags={"candleLit": True},
        selected="lit-candle",
        slangGuesses={},
    )
    meta = make_meta(achievements={"lock": True}, seen={"flashback": True, "prologue": True})
    ctx, page, errs = open_page(browser, st=st, meta=meta)
    try:
        enter(page)
        assert saved(page)["scene"] == "outer"
        assert not saved(page)["flags"].get("outerLit"), "种子档 outerLit 不该是亮的"
        page.click('.hotspot[data-id="candlestick"]')
        page.wait_for_timeout(900)
        s = saved(page)
        assert s["flags"].get("outerLit"), "点烛台后 outerLit 没有置位"
        assert "lit-candle" not in s["items"], "点烛台后蜡烛没有被消耗"
        # 拼豆：先选「开箱」，再用成就直接开箱
        page.click('.hotspot[data-id="safe"]')
        page.wait_for_selector(".confirm__actions", timeout=5000)
        page.click('.confirm__actions [data-act="yes"]')
        page.wait_for_selector(".sheet--lock", timeout=5000)
        assert page.locator('[data-act="open"]').is_visible(), "有成就却没有直接开箱入口"
        page.click('[data-act="open"]')
        page.wait_for_timeout(1400)
        s = saved(page)
        assert s["flags"].get("safeOpen"), "直接开箱没有置 safeOpen"
        assert {"cipher-1", "cipher-2", "gold-coin"} <= set(s["items"]), "箱子掉落不全"
        # 黑话对照表
        open_panel(page)
        page.evaluate(
            "() => { const c=[...document.querySelectorAll('.card')].find(x=>x.textContent.includes('黑话对照表')); if(c)c.click(); }"
        )
        page.wait_for_timeout(300)
        page.evaluate("() => document.querySelector('[data-table=\"1\"]')?.click()")
        page.wait_for_timeout(500)
        assert page.locator(".slang-table__row").count() == 9, "黑话表不是 9 行"
        close_sheet(page)
        assert_clean(errs)
    finally:
        ctx.close()


def test_astrolabe_resume_after_craft(browser):
    st = make_state(
        scene="outer",
        items=["astrolabe"],
        flags={"outerLit": True, "awaitingAstrolabe": True, "jettEntered": True},
        quests=[
            {"id": "q-time", "text": "用星盘看看时辰。", "done": False},
            {"id": "q-parts", "text": "拼装星盘：去布热涅克的包裹找两件零件，在工作台拼起来。", "done": False},
        ],
    )
    meta = make_meta(achievements={"astrolabe": True}, seen={"flashback": True, "prologue": True})
    ctx, page, errs = open_page(browser, st=st, meta=meta)
    try:
        enter(page)
        open_panel(page)
        select_item(page, "星盘")
        page.wait_for_selector('[data-use="astrolabe"]', timeout=4000)
        page.click('[data-use="astrolabe"]')
        page.locator(".astro").wait_for(state="visible", timeout=5000)
        assert page.locator(".astro__skip").count() == 1, "星盘跳过按钮不存在"
        page.evaluate("() => document.querySelector('.astro__skip')?.click()")
        page.wait_for_timeout(1000)
        s = saved(page)
        assert s["flags"].get("timeRead"), "跳过星盘后 timeRead 没有置位"
        # 夜课对白：一路空格到 jettLeft
        deadline = time.time() + 18
        while time.time() < deadline:
            s = saved(page)
            if s["flags"].get("jettLeft"):
                break
            page.keyboard.press("Space")
            page.wait_for_timeout(400)
        s = saved(page)
        assert s["flags"].get("jettLeft"), "夜课没有走完，jettLeft 未置位"
        assert "is-cutscene" not in (page.get_attribute("body", "class") or ""), "过场类没有清掉"
        assert all(q["done"] for q in s["quests"] if q["id"] in ("q-time", "q-parts")), "读完星盘后任务没有收掉"
        assert_clean(errs)
    finally:
        ctx.close()


def _wait_badend(page, timeout=15000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if page.locator("#badend-back").is_visible():
            page.wait_for_timeout(100)
            return
        page.wait_for_timeout(200)
    raise AssertionError("结局页的「回到过去」一直没出现")


def test_astrolabe_quests(browser):
    # 1. 两个零件到手 → 早期“尝试拼装”任务出现（只有一个零件时不出现）
    ctx, page, errs = open_page(
        browser, st=make_state(scene="outer", flags={"outerLit": True})
    )
    try:
        enter(page)
        page.click('.hotspot[data-id="bench-parcel"]')
        page.wait_for_timeout(600)
        page.click('.inspect__row[data-id="part-1"]')
        page.wait_for_timeout(400)
        assert "尝试拼装" not in page.locator("#quest-list").inner_text(), "只拿到一个零件就出了拼装任务"
        page.click('.inspect__row[data-id="part-2"]')
        page.wait_for_timeout(400)
        assert "尝试拼装零件一和零件二" in page.locator("#quest-list").inner_text(), "两个零件到手后没有拼装任务"
        close_sheet(page)
        assert_clean(errs)
    finally:
        ctx.close()

    # 2. 杰特开口 → 早期任务让位；拼好后变成“用星盘看看时辰”
    st = make_state(
        scene="outer",
        items=["part-1", "part-2"],
        flags={"outerLit": True, "jettEntered": True, "awaitingAstrolabe": True},
        quests=[{"id": "q-try-parts", "text": "尝试拼装零件一和零件二。", "done": False}],
    )
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        qtext = page.locator("#quest-list").inner_text()
        assert "拼装星盘" in qtext, f"杰特开口后没有拼装星盘任务: {qtext}"
        assert "尝试拼装" not in qtext, f"早期任务没有被挤掉: {qtext}"
        open_panel(page)
        select_item(page, "奇怪的零件一")
        page.click('.slot[data-slot="0"]')
        page.wait_for_timeout(250)
        select_item(page, "奇怪的零件二")
        page.click('.slot[data-slot="1"]')
        page.wait_for_timeout(250)
        page.click("#btn-combine")
        page.wait_for_timeout(700)
        s = saved(page)
        assert "astrolabe" in s["items"], "零件没有合成星盘"
        qtext = page.locator("#quest-list").inner_text()
        assert "用星盘看看时辰" in qtext, f"拼好后没有切换到读星盘任务: {qtext}"
        assert "拼装星盘" not in qtext, f"拼好后拼装任务没有收掉: {qtext}"
        assert_clean(errs)
    finally:
        ctx.close()

    # 3. 旧档已经读过星盘：继续游戏时清掉遗留任务
    st = make_state(
        scene="outer",
        flags={"outerLit": True, "timeRead": True, "jettLeft": True},
        quests=[
            {"id": "q-time", "text": "用星盘看看时辰。", "done": False},
            {"id": "q-parts", "text": "拼装星盘：去布热涅克的包裹找两件零件，在工作台拼起来。", "done": False},
            {"id": "q-try-parts", "text": "尝试拼装零件一和零件二。", "done": False},
        ],
    )
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        assert page.locator("#quest").is_hidden(), "读过星盘的旧档还挂着星盘任务"
        qs = saved(page)["quests"]
        assert all(q["done"] for q in qs if q["id"] in ("q-time", "q-parts", "q-try-parts"))
        assert_clean(errs)
    finally:
        ctx.close()


def test_bad_endings_and_burn_return(browser):
    # 连枷砸箱（连枷要从包裹里拿：旧档迁移会把直接种进 items 的 flail 洗掉）
    ctx, page, errs = open_page(
        browser,
        st=make_state(scene="outer", flags={"outerLit": True}),
    )
    try:
        enter(page)
        page.click('.hotspot[data-id="bench-parcel"]')
        page.wait_for_timeout(600)
        page.click('.inspect__row[data-id="flail"]')
        page.wait_for_timeout(400)
        close_sheet(page)
        open_panel(page)
        select_item(page, "连枷")
        close_panel(page)
        page.click('.hotspot[data-id="safe"]')
        page.wait_for_selector(".confirm__actions", timeout=5000)
        # 先选「使用道具」，再确认连枷砸箱
        page.click('.confirm__actions [data-act="no"]')
        page.wait_for_selector(".confirm__actions", timeout=5000)
        assert page.locator('[data-act="yes"]').is_visible(), "连枷砸箱没有二次确认"
        page.click('[data-act="yes"]')
        _wait_badend(page)
        assert "蛮力" in page.locator("#badend-title").inner_text(), "连枷结局标题不对"
        page.click("#badend-back")
        page.wait_for_timeout(800)
        assert page.locator("#badend").is_hidden(), "连枷结局退出失败"
        assert_clean(errs)
    finally:
        ctx.close()

    # 强水
    ctx, page, errs = open_page(browser, st=make_state(scene="outer", items=["acid"], flags={"outerLit": True}))
    try:
        enter(page)
        open_panel(page)
        page.evaluate(
            "() => { const c=[...document.querySelectorAll('.card')].find(x=>x.textContent.includes('强水')); if(c)c.click(); }"
        )
        page.wait_for_timeout(300)
        page.evaluate("() => document.querySelector('[data-use=\"acid\"]')?.click()")
        page.wait_for_timeout(500)
        assert page.locator('[data-act="yes"]').is_visible(), "强水没有二次确认"
        page.click('[data-act="yes"]')
        _wait_badend(page)
        assert "强水" in page.locator("#badend-title").inner_text(), "强水结局标题不对"
        page.click("#badend-back")
        page.wait_for_timeout(600)
        assert_clean(errs)
    finally:
        ctx.close()

    # 烧信第三次 → 回档补信（前两次会 CLEAR_SELECT，直接种到第 2 次）
    st = make_state(
        scene="outer",
        items=["cipher-2"],
        selected="cipher-2",
        flags={"outerLit": True, "candleLit": True, "burnCount": 2},
    )
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        page.click('.hotspot[data-id="candlestick"]')
        page.wait_for_timeout(500)
        _wait_badend(page)
        assert "玩火" in page.locator("#badend-title").inner_text(), "烧信结局标题不对"
        page.click("#badend-back")
        page.wait_for_timeout(900)
        assert "cipher-2" in saved(page)["items"], "回到过去后密信二没有补回来"
        assert_clean(errs)
    finally:
        ctx.close()


def test_night_lesson_refresh(browser):
    st = make_state(
        scene="outer",
        flags={"outerLit": True, "timeRead": True, "jettEntered": True, "jettLeft": False},
    )
    ctx, page, errs = open_page(browser, st=st)
    try:
        enter(page)
        page.wait_for_timeout(1000)
        assert page.locator(".parley").is_visible(), "夜课窗口刷新后没有补播对白"
        deadline = time.time() + 18
        while time.time() < deadline:
            if saved(page)["flags"].get("jettLeft"):
                break
            page.keyboard.press("Space")
            page.wait_for_timeout(400)
        assert saved(page)["flags"].get("jettLeft"), "补播后夜课没有走完"
        assert "is-cutscene" not in (page.get_attribute("body", "class") or ""), "补播后过场类没有清掉"
        assert_clean(errs)
    finally:
        ctx.close()


def test_archive_after_first_ending(browser):
    meta = make_meta(first_ending=True)
    meta["endings"] = {"flail": True}
    ctx, page, errs = open_page(browser, meta=meta)
    try:
        assert page.locator("#title-archive").is_visible(), "首通后标题页没有档案入口"
        page.click("#title-archive")
        page.wait_for_timeout(700)
        assert page.locator(".archive__grid").is_visible(), "档案没有打开"
        assert page.locator(".archive__card").count() >= 6, "档案卡片数量不对"
        page.click(".archive__close")
        page.wait_for_timeout(500)
        assert_clean(errs)
    finally:
        ctx.close()


def test_slang_sheets_layout(browser):
    st = make_state(
        scene="outer",
        items=["slang-table"],
        clues=["kaya-diary"],
        read=["kaya-diary"],
        seenClues=["kaya-diary", "kw:老酒囊"],
        keywords=["老酒囊"],
        flags={"outerLit": True},
        selected="slang-table",
    )
    for w, h in [(1600, 900), (844, 390), (540, 233)]:
        ctx, page, errs = open_page(browser, st=st, viewport=(w, h))
        try:
            enter(page)
            open_panel(page)
            page.wait_for_selector('[data-table="1"]', timeout=4000)
            page.evaluate("() => document.querySelector('[data-table=\"1\"]')?.click()")
            page.wait_for_selector(".sheet--slang-table", timeout=4000)
            page.wait_for_timeout(250)
            info = page.evaluate(
                """() => {
                  const s = document.querySelector('.slang-table__status');
                  const a = document.querySelector('.sheet__acts');
                  const sh = document.querySelector('.sheet').getBoundingClientRect();
                  return { inActs: !!(s && a && a.contains(s)),
                           rows: document.querySelectorAll('.slang-table__row').length,
                           sheetBottom: Math.round(sh.bottom) };
                }"""
            )
            assert info["inActs"], f"{w}x{h} 状态没有移到底部动作条"
            assert info["rows"] == 9, f"{w}x{h} 对照表行数不对"
            page.evaluate("() => { const b=document.querySelector('.sheet__body'); if(b) b.scrollTop=b.scrollHeight; }")
            page.wait_for_timeout(200)
            footer = page.evaluate(
                """() => {
                  const s = document.querySelector('.slang-table__status').getBoundingClientRect();
                  const a = document.querySelector('.sheet__acts').getBoundingClientRect();
                  const sh = document.querySelector('.sheet').getBoundingClientRect();
                  return { status: {t:Math.round(s.top), b:Math.round(s.bottom)},
                           acts: {t:Math.round(a.top), b:Math.round(a.bottom)},
                           sheetBottom: Math.round(sh.bottom), vh: innerHeight };
                }"""
            )
            assert footer["acts"]["b"] <= footer["sheetBottom"] + 1, f"{w}x{h} 底部动作条超出纸页"
            assert footer["status"]["b"] <= footer["vh"] + 1, f"{w}x{h} 状态不可见"

            page.evaluate("() => document.querySelector('[data-slang=\"老酒囊\"]')?.click()")
            page.wait_for_selector(".sheet--slang-quiz", timeout=4000)
            page.wait_for_timeout(250)
            quiz = page.evaluate(
                """() => {
                  const sh = document.querySelector('.sheet--slang-quiz')?.getBoundingClientRect();
                  const body = document.querySelector('.sheet--slang-quiz .sheet__body');
                  return { open: !!sh, overflow: body && getComputedStyle(body).overflowY,
                           scroll: body && [body.scrollHeight, body.clientHeight],
                           sheetBottom: sh && Math.round(sh.bottom) };
                }"""
            )
            assert quiz["open"], f"{w}x{h} 黑话问答没有打开"
            assert quiz["overflow"] == "auto", f"{w}x{h} 黑话问答正文不可滚"
            page.evaluate("() => { const b=document.querySelector('.sheet--slang-quiz .sheet__body'); b.scrollTop=b.scrollHeight; }")
            page.wait_for_timeout(200)
            last = page.evaluate(
                """() => {
                  const l = document.querySelector('.sheet--slang-quiz [data-opt="2"]').getBoundingClientRect();
                  const sh = document.querySelector('.sheet--slang-quiz').getBoundingClientRect();
                  return { bottom: Math.round(l.bottom), sheetBottom: Math.round(sh.bottom), vh: innerHeight };
                }"""
            )
            assert last["bottom"] <= last["sheetBottom"] + 1, f"{w}x{h} 最后一个选项仍被纸页裁掉"
            assert last["bottom"] <= last["vh"] + 1, f"{w}x{h} 最后一个选项在屏幕外"
            assert_clean(errs)
        finally:
            ctx.close()


def test_alchemy_skip_with_achievement(browser):
    # 玩过（有成就）→ 一进炉就有跳过；跳过拿强水，但不重复给成就
    meta = make_meta(achievements={"alchemy": True}, seen={"flashback": True, "prologue": True})
    ctx, page, errs = open_page(browser, meta=meta, qs="?dev=alchemy")
    try:
        # dev 关已经把完整套装预选中了，直接点信息栏的「使用」
        page.wait_for_selector('[data-use="alchemy"]', timeout=4000)
        page.click('[data-use="alchemy"]')
        page.locator(".alchemy").wait_for(state="visible", timeout=5000)
        assert page.locator(".alchemy__skip.is-ready").is_visible(), "有成就却没有立刻显示跳过"
        page.click('[data-act="skip"]')
        page.wait_for_timeout(1000)
        s = saved(page)
        assert "acid" in s["items"], "跳过炼金没有给强水"
        assert not page.locator(".alchemy").is_visible(), "跳过炼金后台面没有关"
        assert_clean(errs)
    finally:
        ctx.close()

    # 第一次玩：跳过不立即可点，先显示 60 秒倒计时
    ctx, page, errs = open_page(browser, qs="?dev=alchemy")
    try:
        page.wait_for_selector('[data-use="alchemy"]', timeout=4000)
        page.click('[data-use="alchemy"]')
        page.locator(".alchemy").wait_for(state="visible", timeout=5000)
        assert page.locator(".alchemy__skip.is-ready").count() == 0, "第一次玩不该立刻显示跳过"
        assert_clean(errs)
    finally:
        ctx.close()


def test_compact_lock_and_table(browser):
    st = make_state(scene="outer", items=["slang-table"], flags={"outerLit": True})
    meta = make_meta(achievements={"lock": True}, seen={"flashback": True, "prologue": True})
    ctx, page, errs = open_page(browser, st=st, meta=meta, viewport=(640, 280), touch=True, mobile=True)
    try:
        enter(page)
        page.click('.hotspot[data-id="safe"]')
        page.wait_for_selector(".confirm__actions", timeout=5000)
        page.click('.confirm__actions [data-act="yes"]')
        page.wait_for_selector(".sheet--lock", timeout=5000)
        page.wait_for_timeout(700)
        lock = page.evaluate(
            """() => {
              const l = document.querySelector('.lock');
              const b = document.querySelector('.sheet__body');
              const s = document.querySelector('.sheet').getBoundingClientRect();
              return { dir: getComputedStyle(l).flexDirection, overflow: getComputedStyle(b).overflowY,
                       ch: b.clientHeight, sh: b.scrollHeight, grid: document.querySelector('.lock__grid').getBoundingClientRect().height,
                       sheetBottom: Math.round(s.bottom) };
            }"""
        )
        assert lock["dir"] == "column", f"小屏拼豆没有纵向排布: {lock}"
        assert lock["overflow"] == "auto", f"小屏拼豆正文层不可滚: {lock}"
        assert lock["grid"] > 50, f"小屏拼豆盘面被压没了: {lock}"
        close_sheet(page)
        open_panel(page)
        page.evaluate(
            "() => { const c=[...document.querySelectorAll('.card')].find(x=>x.textContent.includes('黑话对照表')); if(c)c.click(); }"
        )
        page.wait_for_timeout(300)
        page.evaluate("() => document.querySelector('[data-table=\"1\"]')?.click()")
        page.wait_for_timeout(500)
        table = page.evaluate(
            """() => {
              const t = document.querySelector('.slang-table');
              const b = document.querySelector('.sheet__body');
              return { h: Math.round(t.getBoundingClientRect().height),
                       scrollH: b.scrollHeight, clientH: b.clientHeight,
                       overflow: getComputedStyle(b).overflowY };
            }"""
        )
        assert table["h"] > 20, f"小屏黑话表没有高度: {table}"
        assert table["overflow"] == "auto" and table["scrollH"] >= table["clientH"], f"小屏黑话表不可滚: {table}"
        # 翻检包裹：正文层 + 列表仍可滚，关闭按钮在纸页内
        close_sheet(page)
        close_panel(page)
        # 选中状态还会留一层 held 浮层，直接触发光点，绕开命中遮挡
        page.evaluate("() => document.querySelector('.hotspot[data-id=\"bench-parcel\"]')?.click()")
        page.wait_for_timeout(600)
        inspect = page.evaluate(
            """() => {
              const l = document.querySelector('.inspect__list');
              const s = document.querySelector('.sheet').getBoundingClientRect();
              const c = document.querySelector('.sheet__close').getBoundingClientRect();
              return { sh: l.scrollHeight, ch: l.clientHeight, overflow: getComputedStyle(l).overflowY,
                       closeIn: c.top >= s.top && c.bottom <= s.bottom,
                       sheetBottom: Math.round(s.bottom) };
            }"""
        )
        assert inspect["overflow"] == "auto" and inspect["sh"] > inspect["ch"], f"小屏包裹列表不可滚: {inspect}"
        assert inspect["closeIn"], f"小屏包裹关闭按钮不在纸页内: {inspect}"
        close_sheet(page)
        assert_clean(errs)
    finally:
        ctx.close()
