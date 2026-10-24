# 阶段六 / 阶段七 / 尾声 · 开发笔记

> 以 `raw/story/解谜路径` 为准（阶段六 107–187 行、阶段七 189–239 行）与 `raw/story/星盘小游戏`。
> 剧情文案照原文抄，不自行加题、不改触发顺序。

## 1. 这一段到底做了什么

| 段落 | 触发 | 产出 |
| --- | --- | --- |
| 阶段六 · 信息总结 | 外帐右侧「走出营帐」，且 `goldVerified` 已置位 | 模态框「整理情报」：10 道选择题 + 1 道 9 卡时间线排序 |
| 阶段七 · 第一幕 | 清点全对、面板自动收起 | 杰特掀帘进帐 → 让你用星盘看时辰 → 星盘 → 交代圣餐礼 → 出帐 |
| 阶段七 · 第二幕 | 杰特出帐 1.8 秒后自动切场景 | 营门外：人群、木桩上的尸体、老神父举杯，纯过场 |
| 尾声 | 第二幕旁白播完自动起 | 白光过曝 → 黑屏代码 → 手机桌面闪一下 → 杰特特写 → 章末卡 |

原文的出口判定：任务目标没走完 → 「前面的区域，以后再来探索吧」；走完 → 「出去看看？」。

## 2. 文件地图

| 文件 | 职责 |
| --- | --- |
| `src/data/muster.js` | `QUIZ`（10 题）、`TIMELINE`（9 张，数组顺序即正确顺序）、`MUSTER_COPY` |
| `src/ui/modal.js` → `openMuster()` | 清点面板：选题判定、排序题、进度存档、答完自动收起 |
| `src/ui/tentScene.js` | 第一幕：杰特进帐对白 → 星盘 → 交代谢幕 → 切第二幕 |
| `src/data/scenes.js` → `outer.edge.right` | 出口判定：验金 → 清点 → 第一幕 → 营门外 |
| `src/ui/astrolabe.js` | 星盘：测角（照准仪）→ 对刻度（星标半径）→ 23:00 |
| `src/main.js` → `ctx.enterCommune()` | 第二幕过场：四句旁白 → 自动 `playEpilogue()` |
| `src/ui/epilogue.js` | 尾声覆盖物：时间轴、白光、黑屏代码、手机桌面、章末卡 |
| `src/core/devJump.js` | `gate` / `tent` / `outside` / `ending` 四个跳关档 |
| `src/styles/modal.css` | `.muster__*` / `.quiz__*` / `.order__*` / `.astro__*` |
| `src/styles/overlay.css` | `.subtitle`、`.epilogue__*` |
| `src/styles/responsive.css` | 小屏字号下限、星盘高度 |
| `tools/ending_e2e.py` | 阶段六 / 七 / 尾声回归（自带服务器） |

## 3. 主线的开关（flags）

```
goldVerified   验金最后一步（带划痕的试金石 + 强水）置位；出口的第一个前置
musterStep     已答对的选择题数（0..10）；10 = 该答排序题了
musterDone     选择题 + 排序全对；出口的第二个前置
timeRead       星盘读出 23:00；第一幕的第二个前置
jettLeft       杰特交代完圣餐礼、掀帘出去
communionStarted  第二幕的旁白播完、神迹发动；刷新后自动重放尾声
chantOn        尾声「圣咏从石板中炸响」那一句起圣咏；石板熄灭（phase=dark）时撤掉（audioLoop 看它）
curtain        章末卡：收掉一切音乐；重看尾声前先撤掉
```

出口逻辑（`scenes.js`）：

```
!goldVerified           → toast「前面的区域，以后再来探索吧」
!musterDone             → openMuster({ onSolved: playTentBriefing })
musterDone && !timeRead → playTentBriefing（在第一幕里刷新时的补演）
否则                     → go('outside')
```

## 4. 阶段六：清点的规则（照原文）

- **10 道选择题**，每题四选一（最后一题两选一）。答对才进下一题；**答错只提示「不对，再想想」，停在原题**。
- **1 道时间线排序题**：9 张卡打乱，点一张再点另一张即交换位置；「确认顺序」判定，错了提示「顺序不对」，排列保留、可继续调。
- 关掉模态框保留已答对的进度：`flags.musterStep`。下次进来从没答对的那题开始（排序题不存档，重进重排）。
- 全对 → `musterDone`，1 秒后面板自动收起，接第一幕。

题库、选项、正确项全在 `data/muster.js`；时间线数组顺序就是答案，题干页显示「清点 · 第 N / 10 题」。
排序题在矮屏上会滚动（`.sheet__body` 已有 `overflow-y:auto`），卡片字号带 `max(..., 13px)` 下限。

## 5. 阶段七 · 第一幕（外帐）

`tentScene.js` 用 `ctx.saySeq` 串五句，播完自动 `ctx.openAstrolabe()`：

```
帘子被掀开，杰特走了进来。
杰特　醒了？身体还好吗？
你　　还好。
杰特　帮我用星盘看看，现在什么时辰了。
（把星盘塞进你手里）找北斗七星，盯住勺子中间那颗。看它离地平线多高，把刻度对上。
```

星盘「收起」之后播三句（你读数那句在星盘结果框里，别重复）：

```
杰特　晨祷。呵，白石城的老爷们现在大概正做着美梦。我们要抓紧进城。
（抓起图纸）
杰特　出发前，我们要办一场圣餐礼……等准备好了，我让人来喊你。
```

然后 `setFlag('jettLeft')`，1.8 秒后 `ctx.go('outside')` —— 原文第二幕是直接场景切换，不需要玩家再点门口。

## 6. 第二幕（营门外）

`ctx.go('outside')` → `ctx.enterCommune()`：场景里**没有光点**，四句旁白按 `saySeq` 播完（约 21 秒），
`setFlag('communionStarted')` 并 `ctx.playEpilogue()`。

```
夜风刺骨，火把摇曳。你走入人群。
泥泞的空地上，几百名衣衫褴褛的晨曦派士兵举着火把，围成半圆。
营地边缘的木门上，悬着一具在风中摇晃的尸体——昨晚被杰特绞死的帝国探子。
老神父走到人群前方。杰特站在最前排，背影笔挺。你站到他身侧。
```

停在第二幕时刷新：`main.js` 启动时按 `scene === 'outside' && !communionStarted` 重演这一段。

## 7. 星盘的两个判定

```js
TOL_ANGLE = 2.5   // 第一步：照准仪与开阳的夹角误差（原文 ±3° 内算没对准）
TOL_RING  = 1.8   // 第二步：星标离 45° 圈的误差（原文 ±1°，触屏放宽）
NEAR_RING = 0.45  // 星标进这个范围，那道圈会亮（只提示，不吸附）
```

- 第一步：`P = (150, 322)`，弧半径 262；开阳固定落在 45° 射线上（`323,147`）。键盘 ←/→ 调 1°、Shift 调 0.2°，面板上有 `‹ ›` 微调按钮。
- 第二步：盘心 `C = (320, 178)`，30/45/60 三道圈半径 80 / 110 / 140，**半径 1 单位 ≈ 0.5°**（`deg = 0.5r - 10`）。
- 读数：误差在 `TOL_RING` 内 → 时辰指针 345°（23:00）；偏内 / 偏外 → 2:00 / 8:00 加杰特的暴躁提示。
- 错三次才给「查看刻度」（把当前度数写出来）。

## 8. 尾声的时间轴

`playEpilogue()` 用 `at(ms, fn)` 排一条 27 秒的线，定时器记在 `timers`，跳过 / 重看先 `clearTimers()`：

```
0.6s   老神父举起木杯 → 祝圣词
6.0s   石板发烫：hum + phase=glow
8.4s   白光：whiteout + phase=flash + setFlag('chantOn')
10.0s  phase=boot：黑屏、SYSTEM BOOTING 打字机
13.4s  phase=boot-phone：手机桌面亮一下
14.4s  phase=dark
15.8s  phase=gaze：杰特特写 + 神父喊「圣女」
27.0s  章末卡：setFlag('curtain')
```

画面切换全靠 `.epilogue[data-phase=...]` 上的 CSS。`跳过` 与 `Esc` 都直接跳章末卡；章末卡给「重看尾声」「重新开始」。
音乐走 `main.js` 的 `audioLoop(state)`：`curtain` 停 BGM，`chantOn` 起 chant，否则按场景。

## 9. 踩过的坑

- `refs` 里没有 `subtitle`，`ctx.say` 一跑就 `undefined.innerHTML`。已加 `subtitle: $('subtitle')`。
- 白光层退场和出场共用一个 transition：退场 1.7s 会把黑屏拖成一片灰。基础态 `.55s`，`.epilogue[data-phase="flash"]` 里覆盖成 `1.7s`（过渡时长取**变化后**那条规则）。
- 手机桌面和 `SYSTEM BOOTING` 都在正中央，两层叠字读不清；`boot-phone` 时段把代码层 `opacity: 0`。
- `SYSTEM BOOTING` 看着歪，不是居中没算对：tablet.jpg 里的白屏本身有约 3.8° 倾角，定位盒（`.epilogue__screen-box`）必须跟着转，否则字是正的、屏幕是斜的。
- 手机桌面缩成一条窄黑条，是 `responsive.css` 里遗留的 `.epilogue__phone { width: max(14cqw, 92px); }` 覆盖了 `inset: 0`；小屏兜底只该改字号，不该改尺寸。
- 输入光标的行内宽度会把居中的整行挤偏半格，`.epilogue__caret` 用负 `margin-right` 把宽度还回去。
- 画框别用 `width: max(100%, 177.78vh)` 去「cover」舞台：舞台本来就是 16:9，画框一旦比舞台宽，`object-fit: cover` 会把 tablet.jpg 再缩放并裁掉上下，`clip-path` 和白屏的百分比坐标就跟图上的白屏错位——非 16:9 的窗口（如 1440×900）会看到白屏边上露一圈白、手机桌面也被挤小。画框直接 `inset: 0` 跟舞台等大。
- 排序题 9 张卡放在 78cqh 的纸页里会溢出：题头说明在排序页收起、卡片压到 ~30px，正文自己滚。
- cqw 字号在 844 宽的横向手机屏上只有 8px，卡片文字会挤在一起：所有排序卡片字号都带 `max(..., 13px)` 下限。
- 星盘 SVG 用 `max-height` 卡高度时宽度会按 16:9 缩进去，小屏盘面偏小；靠 `TOL_*` 放宽 + 微调按钮 + 近圈高亮补手感。
- `?dev=` 的跳关不写存档，测试读 `flags` 前要容忍 `localStorage` 为 null；需要落盘就先做一次会 `setFlag` 的操作。
- 尾声的相册顺序在自动化里要按 `data-phase` 等，不能算秒——截图要时间，累加会错过 0.5 秒的手机桌面。
- 第一幕的字幕断言别找第一句：`saySeq` 播完第一句就清了，等第二句更稳。

## 10. 回归

```powershell
python tools/ending_e2e.py                 # 全部（约 90 秒，含两段长对白）
python tools/ending_e2e.py -c gate        # 金币 + 试金石 + 强水 → goldVerified
python tools/ending_e2e.py -c muster      # 答错停在原题 → 10 题 → 排序 → 第一幕开演
python tools/ending_e2e.py -c astro       # 第一幕对白 → 星盘 → 23:00 → 自动切第二幕
python tools/ending_e2e.py -c commune     # 营门外过场 → 自动起尾声
python tools/ending_e2e.py -c end         # 白光 → 黑屏 → 桌面 → 特写 → 章末卡
python tools/ending_e2e.py --shots        # 存图到 tools/_qc/ending-*.png
```

老流程另有两支：`python tools/smoke_test.py`（阶段一 / 二）、`python tools/alchemy_e2e.py`（炼金台）。

开发用跳关：

```
?dev=gate      验金已完成，站在外帐门口 → 点出口做清点
?dev=tent      清点已过、星盘未读 → 点出口补演第一幕
?dev=outside   清点与星盘都完成，落在营门外 → 自动过场到尾声
?dev=ending    圣餐礼已开始 → 直接看尾声
```

## 11. 已知取舍

- 星盘的第二步实装成「拖星标改半径」，原文是「旋转星盘网」；盘面观感一致，判定口径不变。
- 排序题是点两张交换，不是拖拽（触屏与自动化都更稳）。
- 第二幕没有可点的光点：原文是过场，加了交互会打断节奏。
