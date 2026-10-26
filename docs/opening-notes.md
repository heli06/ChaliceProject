# 标题页 / 开场闪回 / 新独白 / 内帐红边 · 开发笔记

> 记录截至 2026-10-26 的开场链路、移动端适配、预载与回归口径。

## 1. 现在的开场顺序

```text
标题页（横屏 / 竖屏）
  → 点「开始」/「继续」
  → 开场黑幕
  → 开场闪回（40s，可跳过）
  → 新开场独白（5 行）
  → 黑幕揭开，内帐出现
      · 边缘血红，直到喝药汤
      · 独白结束、内帐露出后才起 BGM
```

- 新游戏：标题页「开始」→ 闪回 → 独白 → 内帐。
- 读档：标题页「继续」→ 当前场景；不走闪回 / 独白。
- `?dev=*` 跳过标题页和整个开场，直接进跳关状态。
- `?skipflash=1` 只跳 40 秒闪回，保留新独白，回归 / 调试用。

## 2. 关键文件

| 文件 | 职责 |
| --- | --- |
| `src/ui/title.js` | 标题页按钮、设置、新游戏确认、显示状态 |
| `src/styles/title.css` | 标题页横竖屏布局、背景、标题、设置 / 确认层 |
| `src/ui/flashback.js` | 闪回状态机：打字、推车进度、打滑、锤子、黑屏、跳过 |
| `src/data/flashback.js` | 闪回文案与提示 |
| `src/styles/flashback.css` | 闪回、开场黑幕、内帐红边 |
| `src/ui/prologue.js` | 新独白逐行浮出、点击 / 跳过 |
| `src/data/prologue.js` | 新独白 5 行 |
| `src/styles/overlay.css` | 独白层样式；独白已移到舞台外，固定全屏 |
| `src/ui/sceneView.js` | `soupDrunk` 控制内帐红边 |
| `src/main.js` | `titleOpen` / `introOpen`、开场黑幕、BGM 预载、闪回 → 独白衔接 |
| `tools/mobile_e2e.py` | 竖屏 / 横屏关键路径回归 |

## 3. 标题页

- 每次启动都显示；有存档时主按钮是「继续」，另有「新游戏 / 档案 / 设置」。
- 标题页期间 `titleOpen = true`，`audioLoop()` 直接静音；点开始 / 继续后才交给场景。
- 竖屏显示完整标题和「建议横屏游玩」；点「开始 / 继续」时如果仍是竖屏，只把全局横屏提示抬到标题页上方并停在标题页，不进入闪回 / 独白；横过来后自动继续。`is-title-blocked` 只用于这次提示。
- 标题页设置与游戏内音效 / 音乐共用 `audio` 状态。
- 新游戏确认后清档并刷新，回到标题页。

## 4. 闪回时间轴

| 段落 | 行为 |
| --- | --- |
| 第一幕 · 泥 | 四行打字机，45ms/字；前三行停 1.2–1.4s 后淡出；第四行下沉、模糊、淡出 |
| 第二幕 · 推 | 按住文字 3.0s 满进度，从底边升到屏幕正中；66% 打滑、−18%；松手 30%/s 回落 |
| 第三幕 · 盾 | 红底的盾；「你见过这面盾」；展示时间 4.5s |
| 第四幕 · 锤 | 点「锤子」；砸中后「锤子砸碎了盾后面的脑袋。」；然后「你还没来得及喘口气，背后一凉。」；锐器入肉；黑屏 |
| 第五幕 · 黑 | 5.8kHz 耳鸣 + 三行黑屏独白 |
| 第六幕 · 醒 | 耳鸣滑落 + 三下 60Hz 心跳，硬切新独白 |

- 闪回不显示 BGM，只有音效；右上角「跳过」随时可点。
- 所有位移用 `--fx-u: min(1svh, 1.7778vw)` 和进度百分比换算，不写像素。
- 文字按住目标只有 `.flash__half`；空白不接管长按。
- 移动端拦截 `contextmenu / selectstart / dragstart`，并设置 `-webkit-touch-callout: none`、`touch-action: none`、`overscroll-behavior: none`；避免红米浏览器「手动标记广告」等长按菜单。
- 锐器第二下复用 `blade-draw` + `blade-stab`。
- 近身战场改用 `战场人群脚步` / `战场人群呼喊` / `战马马鞍响动` 循环底，叠加 `战场刀剑碰撞` / `战场阔剑撞铁` / `战场重拳` / `战场重锤木` / `战场湿击` 随机点；`战场野蛮吼叫` 已移除；`战马嘶鸣` 在开场。
- 推车改用 `木车吱呀` 循环 + `木车拖拽` 随进度触发 + `木车震动` 在 66%；推车时战场随机点暂停、底噪压到 45%；推车完成后 `木车吱呀`、`flash-breath` 和拖拽残响全部收掉，战场回到 70% 底噪并恢复 60% 随机撞击，直到锤子。
- 砸头改为 `战场重拳` 主体 + `战场重锤木` 重量 + `战场湿击` 血肉 + 一点 `战场阔剑撞铁` 盾边 + `flash-crack` 细节；点击前停掉战场 / 木车 / 呼吸；不再使用 `flash-hammer`。
- 雨声已移除，闪回场景不下雨。
- 醒来心跳沿用 `flash-heart`，音量提高到 0.98 / 0.90 / 0.80。

## 5. 独白与黑幕

- 独白层在 `#stage` 外，`position: fixed; z-index: 250`，高于竖屏「请横置手机」。
- 标题 → 闪回 → 独白期间，`#opening-veil` 盖住内帐；独白退场后才揭开。
- 独白结束回调里：
  1. `introOpen = false`；
  2. 隐藏开场黑幕；
  3. 预热 `jet.webp` 与 `chant`；
  4. `ctx.audioLoop()` 起 BGM；
  5. 挂 `q-wake`。
- 独白字号只作用于 `.prologue__lines p`，不影响 `.dock__btn` / `.btn` / `.tab` / `.menu__row`。

## 6. 内帐红边

- `renderScene()` 根据 `state.scene === 'inner' && !state.flags.soupDrunk` 给 `#wound` 加 `.is-on`。
- 整页固定层，`z-index: 2`；场景图之上、可互动光点（z:5）之下；`pointer-events: none`。
- 喝药汤置 `soupDrunk` 后 1.6s 淡出。
- 减少动态时取消呼吸动画。

## 7. 音频预载与 BGM

- 点「开始」：`audio.preload(bgmPick)`，BGM 在闪回 / 独白期间下载。
- 进内帐：`audio.preload('chant')` + `new Image().src = 'assets/portrait/v1/jet.webp'`。
- 正式 BGM `bgm-cathedral.mp3` 为 80 kbps；SFX 仍 96 kbps。
- `?bgm=shadows|forest|explore` 只在 `?dev` 下生效；正式入口固定 `bgm-cathedral`。

## 8. 回归口径

```powershell
$env:CHALICE_URL='http://127.0.0.1:8000/'
python tools/smoke_test.py
python tools/ending_e2e.py -c all
python tools/alchemy_e2e.py
python tools/lock_e2e.py
python tools/mobile_e2e.py --shots
python tools/alchemy_e2e.py --mobile
python tools/ending_e2e.py -c all --mobile
python tools/lock_e2e.py --mobile --no-shots
```

- 桌面冒烟用 `?reset=1&skipflash=1`。
- 手机：390×844 竖屏测标题 / 闪回 / 独白；844×390 横屏测独白字号、红边、药汤消退、黑话气泡、按住推车。
- `mobile_e2e.py` 还会检查 `.dock__btn` 没有被误放大、空白长按不推进、文字长按才推进。
- 串行跑，别并行。

## 9. 已知取舍

- 游戏主体仍只支持横屏；竖屏只保证标题 / 闪回 / 独白可读，进入内帐后出现「请横置手机」。
- 闪回按住使用 3.0s 满进度、50svh 行程；如果觉得太快，调 `HOLD_SECONDS`，不要改像素。
- 开场不提供长按空白推进；只认文字，避免移动端系统长按菜单。
