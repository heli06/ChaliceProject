# 阶段七 / 尾声 · 开发笔记

> 以 `raw/story/解谜路径` 的阶段七（189–239 行）与 `raw/story/星盘小游戏` 为准。
> 阶段六「整理情报」已整体删除：出门不再答题，改由杰特的三问三答检查玩家读到了什么。

## 1. 这一段到底做了什么

| 段落 | 触发 | 产出 |
| --- | --- | --- |
| 阶段七 · 第一幕 | 外帐右侧「走出营帐」（无前置） | 杰特进帐 → 三问三答（按探索情况分支）→ 星盘（没有星盘就回外帐找零件） |
| 自由探索 | 星盘收起、杰特交代完圣餐礼并离开 | 留在外帐补验金 / 拿信 / 开箱；右侧出口变成「出去参加圣餐礼」 |
| 阶段七 · 第二幕 | 点出口；缺和谈信 / 求援信 / 验金时先二次确认 | 黑屏 → 营门外：人群、木桩上的尸体、老神父举杯 |
| 尾声 | 第二幕四句旁白点完自动起 | 白光 → 石板 → 黑屏代码 → 手机桌面 → 杰特特写 → 章末卡 |

## 2. 文件地图

| 文件 | 职责 |
| --- | --- |
| `src/ui/tentScene.js` | 第一幕对白树（`NODES`）、星盘可用性检查、杰特离开后的自由探索 |
| `src/ui/parley.js` | 对话框 + 立绘 + 逐字；`opts.choices` 浮出选项，键盘 1–3 |
| `src/data/scenes.js` → `outer.edge.right` | 出口：第一幕 / 续演 / 缺星盘提示 / 自由探索二选一确认 |
| `src/data/items.js` | 星盘 `use`、黑话对照表（道具，动态说明） |
| `src/data/clues.js` | `slangTableClue()`：对照表正文（道具上的「查看」） |
| `src/ui/modal.js` | 阅读器 / 线索详情 / `openTable()`；不再有清点 |
| `src/ui/panel.js` | 线索只读、只有道具能选中与进槽 |
| `src/ui/astrolabe.js` | 全屏星盘；`replay: true` 时只玩，不写 `timeRead` |
| `src/ui/lock.js` | 拼豆保险箱；开过仍可重玩，靠场景层不重复发奖励 |
| `src/main.js` | `badEnd`（停风）、`useItem`、`confirm`、配方表与不完整对照表拦截 |
| `src/core/save.js` | 旧档迁移：`slang-table` 从线索搬到道具，清掉非法的选中 / 槽位 |
| `src/styles/overlay.css` | `.parley__choice`、`.badend`、`.blackout` |
| `src/styles/modal.css` | `.confirm__*`；清点 / 排序样式已删 |
| `tools/ending_e2e.py` | 阶段七 / 尾声回归（-c gate / astro / badend / commune / end） |

## 3. 主线开关（flags）与出口逻辑

```
goldVerified      验金最后一步置位；只决定金币问是「两个选项」还是「不知道」
timeRead          星盘完成；第一幕的完成条件
astrolabeAsked    杰特说出「看看星盘……包裹里有一个」
awaitingAstrolabe 缺星盘，回外帐找零件；从出口续演最后三句
jettLeft          杰特交代完圣餐礼、离开营帐；进入自由探索
communionStarted  第二幕旁白播完；刷新后自动重放尾声
chantOn           尾声「圣咏从石板中炸响」那一句起；phase=dark 时撤掉
curtain           章末卡：收掉一切音乐
```

出口逻辑（`scenes.js`）：

```
内帐：只检查 candleLit；日记、包裹都不再拦门
外帐：
!timeRead && awaitingAstrolabe && 有星盘  → playTentBriefing(from 'final')
!timeRead && awaitingAstrolabe && 没星盘  → toast「星盘还没拼出来」
!timeRead                                 → playTentBriefing()（第一幕）
timeRead && !jettLeft                     → 什么都不做（对白还没完）
timeRead && jettLeft                      → 缺和谈信/求援信/验金？confirm : leave()
leave → blackout('你掀开帘子，走进营门外的夜色……', after: go('outside'))
```

## 4. 第一幕：三问三答

对白树在 `tentScene.js` 的 `NODES`，节点是 `{ lines, choices?, next?, done? }`，`lines` / `choices` 可以是拿 `ctx` 的函数。

- **第一问（布热涅克）**：出差 / 逃兵 / 牺牲，三条各回一句，汇合。
- **第二问（金币）**：
  - `!safeOpen` → 杰特：「看来你没开我的箱子……但其实也没什么不能给你看的。看看吧，对了解当前形势有好处。」→ 直接下一问；
  - `safeOpen && !goldVerified` → 一个选项「不知道是真的假的。」→ 杰特：「不知道就去验一下。布热涅克的炼金道具也归你了，去研究研究。」（只是许可，不发道具）；
  - `safeOpen && goldVerified` → 「真的 / 假的」两个选项，走原来的两段回答。
- **第三问（下一步）**：
  - `peace-letter` 与 `rescue-letter` **都在** → A / B / C 三个选项；
  - 缺任意一封 → 只剩「我还不知道下一步行动是什么。」→ 杰特：「我还以为你翻完了文件就什么都知道了。果然还只是个小兔崽子。」
  - 选 C → 坏结局「附身的异端」；「回到过去」回到第三问，不重看前两问。
- 玩家名牌在杰特说出「小机灵鬼卡娅」后从「你」变成「卡娅」；第一次出现「卡娅」台词时顺手把 `kayaNameRevealed` 置位，日记标题也跟着改。
- 最后一句：「……我记得布热涅克的包裹里有一个。」
  - `has('astrolabe')` → 收起立绘，直接开星盘；
  - 没有 → 不补台词，`endCutscene()`、置 `awaitingAstrolabe`、目标改成「星盘的零件在布热涅克的包裹里：找齐两件，在工作台拼起来」。

## 5. 自由探索与出门确认

星盘收起后，杰特说完「夜课……圣餐礼……我让人来喊你」：

1. `setFlag('jettLeft')`、收立绘、`endCutscene()`，玩家留在外帐；
2. 目标与 toast：「还有些时间：可以自由探索，或者出去参加圣餐礼。」；
3. 右侧出口文案变成「出去参加圣餐礼」（`scenes.js` 的 `label` 是函数，`sceneView` 支持）；
4. 点出口时检查 `peace-letter` / `rescue-letter` / `goldVerified`：
   - 都齐 → 直接黑屏出门；
   - 有缺 → `ctx.confirm('还没有完成对该区域的探索，是否外出？')`，确认后才走；
5. 黑屏文案是「你掀开帘子，走进营门外的夜色……」，不再是「睡过去」。

保险箱开过仍可再点（`scenes.js` 的 safe 热点不再拦 `safeOpen`），成功时如果已经开过就只收面板、不重复发信/金币/任务。

## 6. 第二幕与尾声

`ctx.go('outside')` → `ctx.enterCommune()`：四句旁白用 `parley`，点完 `setFlag('communionStarted')` 并 `playEpilogue()`。
停在营门外刷新时，`main.js` 会重演这一段。

尾声的 phase 序列（`epilogue.js`）：

```
stage   石板浮起前的一句旁白
white   白光 1.5s
tablet  石板全屏；旁白两句（第二句 onShow 时 chantOn=true）
screen  白屏里敲 SYSTEM BOOTING
phone   手机桌面 0.5s
dark    石板熄灭、chantOn=false；旁白三句
gaze    杰特特写；旁白三句
black   全黑 2.5s，BGM 戛然而止
end     章末卡「以圣杯之名」；重看 / 重新开始
```

## 7. 星盘：一块真在手上的铜盘

`ui/astrolabe.js` 是全屏覆盖层（z 190），三步都是仪器上真有的动作：

1. **照准（背面）**：拖照准仪，让延长线压住 **Mizar**（大熊座 ζ，天上固定 alt=45°），点「夹紧读数」。
2. **翻面**：正面是北纬 49.7°（比尔森）的立体投影盘面，半径做了 `0.38` 次幂放大。
3. **对网读时**：转星网让 Mizar 落到读数那道高度圈，锁定后把规则尺拨到太阳记号上，时环给出时辰。

**时间设定**：1420 年五月初（儒略历）凌晨三点，夜课（Matins）。那一刻 Mizar 在西北 45°、正在落下，
太阳在地平线下约 11°。正确读数是 **03:00**。星表用西方命名（Dubhe / Merak / Phecda / Megrez / Alioth / Mizar / Alkaid），铭文 `HORIZON · PILSEN`。
时环：0 点在下、6 点左、12 点上、18 点右，`ψ = 270 - 15h`，刻度和读数共用同一套映射。

```js
STAR       = Mizar (RA 13.40h, Dec +54.93°)
SUN        = RA 3.54h, Dec +18°
H_CORRECT  = +77.1
H_START    = H_CORRECT + 26
可达范围    = H_CORRECT ± 28
锁定条件    = |alt(Mizar) - 读数| ≤ 0.55°
成功条件    = |时辰 - 03:00| ≤ 3 分钟
```

- 键盘：←/→ 1°（Shift 0.05°），Enter = 当前步骤主按钮。
- 判定容差：时环读数与 03:00 的偏差在 **±15 分钟**内都算通过；超过 15 分钟才提示早了 / 晚了。
- 右上角「跳过」→ 记 `timeRead` 并收起；这是剧情读时的兜底。
- **道具栏里的星盘**：只在 `timeRead` 之后才能点「使用」；`openAstrolabe({ replay: true })` 重玩，
  不写 `timeRead`、不触发杰特的对白，右上角显示「收起」，读完或跳过都只关面板。
- 曾经做过「挂坠摆动 + 按住稳住」，手机上要两指，已整个拿掉。

## 8. 踩过的坑

- 黑话对照表从线索改成道具：旧档要把 `clues` 里的 `slang-table` 搬到 `items`，同时清掉指向线索的 `selected` / 槽位（`save.js`）。
- 线索只读后，`SELECT` / `SET_SLOT` 在 reducer 层也加了「必须是道具」的守卫，避免旧存档或脚本把线索塞进槽位。
- 只删了清点面板的入口还不够：`muster.js`、`openMuster`、`.muster__*` / `.order__*`、`-c muster`、题库常量都要一起清；`.quiz__*` 仍是黑话假说编辑共用样式，不能删。
- 星盘不在背包时不能补一句「去包裹里找」：上一句「我记得布热涅克的包裹里有一个」已经是提示；只给任务目标，不抢台词。
- 坏结局出现时要 `stopWind()`，否则黑屏里风还在吹；「回到过去」重开时再 `startWind()`。
- 自由探索的出口文案要按 `jettLeft` 切换，`sceneView` 的 `label` 现在支持函数。
- 保险箱重玩成功时必须在场景层的 `onSolved` 里先判 `safeOpen`，否则会重复发密信和金币。

## 9. 回归

```powershell
python tools/ending_e2e.py                 # 全部
python tools/ending_e2e.py -c gate        # 金币 + 试金石 + 强水 → goldVerified
python tools/ending_e2e.py -c jett        # 第一幕三问全对 → 杰特成就
python tools/ending_e2e.py -c astro       # 第一幕 → 星盘 → 03:00 → 自由探索 → 第二幕
python tools/ending_e2e.py -c badend      # 第三问投诚 → 坏结局 → 回到第三问
python tools/ending_e2e.py -c commune     # 营门外过场 → 自动起尾声
python tools/ending_e2e.py -c end         # 白光 → 黑屏 → 桌面 → 特写 → 章末卡
python tools/ending_e2e.py --shots
```

开发跳关：

```
?dev=gate      验金已完成，站在外帐门口 → 点出口进第一幕
?dev=tent      第一幕未演，星盘未读 → 点出口补演
?dev=outside   星盘已完成，落在营门外 → 自动过场到尾声
?dev=ending    圣餐礼已开始 → 直接看尾声
?resetmeta=1   清空结局 / 成就收集（?reset=1 不清）
```

## 10. 已知取舍

- 出口做二次确认，但缺内容确认后会进「残夜一梦」，不会硬拦；离开后不能回来。
- 星盘重玩是沙盒：不写 flag、不重复结算；保险箱重玩也不给第二份奖励。
- 第二幕没有可点的光点：原文是过场，加交互会打断节奏。

## 11. 彩蛋结局 / 档案 / 成就（2026-10）

- 结局层统一走 `ctx.ending(id)`：数据在 `data/endings.js`；黑屏、逐行打字机、标题、单按钮「回到过去」、（首次通关后）结局图鉴链接。旧 `badEnd` 只是 `devoured` 的包装。
- 五个彩蛋：干酪三次（`cheeseCount`）、连枷自尽（外帐包裹拿取）、强水品尝、密信二凑烛火三次（`burnCount`，只有密信二）、残夜一梦（出口缺内容）。前四个返回后回原场景；烧信会删掉密信二，`burnCount` 归零；残夜一梦回外帐自由探索。
- 出口：现在**一律**二次确认；内容齐全 → 营门外，缺内容 → 残夜一梦。旧的「缺内容提示后仍出门」已改掉。
- 石板：道具详情「查看」；强水（工作台，消耗强水）/ 试金石（工作台，不改变石头）/ 烛台（选中石板点烛台）三种试探；三条都记上 → 成就。
- 档案：`ui/archive.js` + `styles/archive.css`，z 320；两个 Tab（结局图鉴 / 成就）；常驻提示「点击未解锁条目，可查看解锁方式」。锁定条目点击先在档案内确认「是否查看解锁方式？」再显示 hint；不能用全局 `#modal`（z 80，会被档案盖住）。
- 首次任意结局（包括主结局）→ `meta.firstEnding`；结局页小链接、片尾卡「档案」、右上角「档案」。右上档案在过场（包括真结局 / 章末卡）隐藏。
- 结局图鉴：`ENDING_ORDER` 把 `chalice` 放第一；未解锁时也保留金边 +「真结局」名字，其余结局仍显示「？？？」。
- meta 独立 key `chalice.ch1.meta.v1`；`?reset=1` 不清；`?resetmeta=1` 清；「重新开始」不清。
- 成就 6：拼豆 / 炼金（跳过不算）/ 星盘（读完后点跳过算，没读就跳过不算）/ 杰特三问全对（牺牲 / 假的 / 赶紧进城，选错一次不算）/ 石板三试探 + 全 7 结局「平行时空」；结局本身不再是独立成就。
- 炼金第一步不再显示三比一：台角配方卡已删，只提示「手稿里写了配比」，答案在炼金手稿正文。
- 回归：`-c jett`；`ending_e2e` / `lock_e2e` / `alchemy_e2e` 里加了 meta 成就断言。
- 坑：`ctx.flag()` 返回布尔，不能拿来读 `burnCount`（要用 `ctx.state.flags.burnCount`）；`badEnd` 曾残留旧实现把新方法覆盖；档案 z 必须高于尾声 / 坏结局；强水在石板上消耗，品尝不消耗。

## 12. 第二轮细化（2026-10）

- **获得提示**：`ctx.acquire({ items, clues, note })` 统一处理；一次交互只弹一张 toast，叙事 + 第二行「获得道具 / 线索」；只对新获得弹。`giveItems` / `addClues` 现在都转到 `acquire`；`afterRead` 的「已收入线索」、第一张黑话对照表也走这里。
- **结局页**：以前是先把所有 `<p>` 预填再逐字重打；现在空段落逐行打，打完后标题也逐字打，最后才 `showActions()` 放出「回到过去」和「结局图鉴」。`endingSkip` 会补全段落 + 标题 + 按钮；按钮尺寸和间距加大。`run_badend` 里先点空白补全再断言标题。
- **圣咏**：`showTablet()` 一进入就 `setFlag('chantOn')`，`hum` 压到 0.15；第二句不再挂 `onShow`。
- **目标**：`q-outer` 进外帐即完成；删 `q-diary` / `q-out`；`q-candle` 拿包裹时挂出、点灯完成；`q-time` 与 `q-parts` 合并成一条「用星盘看看时辰；没有星盘就先找两件零件」；`devJump` 不再覆盖 `quests`。`q-decrypt` 文案软化成「先看看箱子里的两封信和那袋金币」。
- **开演前确认**：杰特还没来时点「走出营帐」，缺和谈信 / 求援信 / 验金会先问「你还没完全了解当前情况，确定要出去吗？」；三项齐全直接进第一幕。杰特走后的出口仍用「还没有完成……是否外出？」。
- **跳过兜底**：炼金 / 星盘正常跳过隐藏；炼金累计 3 次错误配比或超温、星盘读错 3 次，或开台 90 秒后，按钮淡入。星盘重玩仍是「收起」。兜底点击照常给强水 / `timeRead`，但 `skipped` 不写入对应成就。`alchemy_e2e -c skip` 和 `ending_e2e -c gate` 已改成先制造 3 次失败。
- **拼豆**：固定珠从 21 颗增加到 26 颗（再加 5 颗图案内的珠子）；`LOCK_GIVEN`；`lock_e2e` 仍过。
- **星盘微调**：sight / align / rule 三步都有 `‹ ›`；sight 每次 0.25°，align 0.25°，rule 0.5°；键盘 ←/→ 仍可用。
- **炼金拖拽**：目标文案改成「拖罐子 / 拖石杵 / 按住风箱 / 拖收集罩」；点击仍是等价备用操作。
- **黑话**：`docs.js` 的 `cipher-2` 加 `collect: ['铁拐', '管粮仓的']`；`bindKeywords` 对不在白名单里的词加 `.is-elsewhere`，点击提示「这些词应该在其他地方也见过……」。账本里保留木炭 / 鞋匠 / 赶集日 / 犁头 / 闹耗子，长毛猪在杰特的日记，老酒囊在卡娅日记。未确认的词是普通可点词；整表通读后才变金色划线 + `✓`。**坑**：`?dev=alchemy` 预置了全部黑话与已确认状态，用 dev 状态看不出 `.is-elsewhere` 和假说流程；要测新流程得换正常档或手动把 `slangConfirmed` 设 false。
- **行级切页**：`splitByHeight` 重写为逐页测量；段落放不下时用 DOM Range 二分找最大前缀，切成 `{ html }` 续页块，加 `.is-cont`；不切断 `.kw` / `<s>`。日期类日记 / 账本仍是一天一页。
- **字体**：拼豆四键 `min-height: 38/44px`、字号下限 14px；出门确认 `.confirm__text` 15px；`.panel__close` 居中。
- **标点**：尾声「画着十字，」→「。」、「神迹」→「。」、「冰冷漆黑」→「。」。
- **说明**：以圣杯之名的 hint 改成完整条件；杰特成就补第二问「先开箱、验金后才有真假」、第三问「两封密信都有才有 A/B/C」。
- 回归：`ending_e2e -c all`、`alchemy_e2e`、`lock_e2e`、`smoke_test` 全过；`ending_e2e` 的 `run_badend` 先点空白补全再断言，`run_gate` 先制造 3 次炼金失败。并行的冒烟/回归会互相抢 CPU/端口，测试要串行跑。

## 13. 第三轮：标题页 / 闪回 / 独白 / 红边 / 预载（2026-10-26）

- **标题页**：每次启动显示；有存档「继续」，无存档「开始」；`titleOpen` 期间 `audioLoop` 静音。`?dev` 跳过标题页。
- **开场闪回**：40 秒，标题页之后、独白之前；按住文字 3.0s 满进度、从底边升到屏幕正中，66% 打滑；「锤子」砸中后新增两句「锤子砸碎了盾后面的脑袋。」「你还没来得及喘口气，背后一凉。」；第二下复用 `blade-draw` + `blade-stab`。右上角跳过。详见 [opening-notes.md](opening-notes.md)。
- **开场黑幕**：`#opening-veil` 从标题到独白结束盖住内帐，避免先露一帧。
- **新独白**：5 行完全替换旧独白；独白层移出 `#stage`，固定全屏、z 250，竖屏也能读；字幕期间才出现横屏提示。
- **内帐红边**：`#wound` 整页固定层，z 2，在光点（z 5）之下；`soupDrunk` 后淡出。
- **求援信转译**：已删除 `ctx.maybeAutoRescue()` 和三个自动调用；不再在黑话齐全 + 密信二时自动获得求援信。密信二阅读器通过 `docs.js` 的 `actions` 提供「根据黑话对照表转译」和「打开对照表」：未填满 toast「黑话对照表不完整，无法转译」，填满但未通读 toast「黑话对照表还没通读，无法转译」，通读通过才 `acquire` 求援信并直接 `openDoc('rescue-letter')`。旧工作台「密信二 + 对照表」配方只认通读通过的表。
- **对照表出处**：剩余 1–3 条未填时，未填行显示出处。卡娅的日记用 `clueView('kaya-diary', state).name`（未解锁显示「？？的日记」）；账本显示「布热涅克的账本」；密信二未获得时显示「你尚未获得该线索」，获得后显示「出处：密信二」。
- **保险箱重开**：`openLock({ completed: safeOpen })`；已开箱再点直接显示完整图案，锁扣打开，隐藏料盘 / 确认 / 撤销 / 查看答案，只留「重置」，提示「你已经开过箱子了。想再玩一遍，可以重置。」。重置恢复空盘和正常操作，奖励不重复。
- **右上档案 / 成就通道**：档案从 `☰` 菜单搬到右上角，首次结局后出现；`☰` 只留音效 / 音乐 / 重新开始。普通成就走独立 trophy 队列，3.6 秒/条，和底部叙事 toast 分开；结局成就不弹 trophy。7 个结局全齐后给「平行时空」，旧存档全齐时启动静默补发。
- **结局图鉴 / 档案提示**：`ENDING_ORDER` 把真结局放第一；未解锁时也保留金边 +「真结局」名字。档案页常驻「点击未解锁条目，可查看解锁方式」。
- **获取提示静默**：`acquire` 支持 `announce:false`；包裹、开箱、文件堆、欠条 / 账本、炼金套装、零件 / 试金石、炼金收瓶不再追加通用「获得道具 / 线索」行。
- **干酪教学**：拿包裹后临时任务 `q-cheese`「吃一口干酪。道具背包 → 半块干酪 → 食用。别多吃。」；第一次食用后完成并接 `q-candle`，若先点蜡烛则 `q-cheese` 直接清掉，不留僵尸任务。
- **尾声圣咏**：`showTablet` 不再走 BGM，改用 `ending` 音效通道；石板图切入的同一帧起播（不等待点击），BGM 关闭也能响。`goDark` / `showEnd` 用 `ctx.cutSfx('ending')` 收住。
- **预载**：点开始预热 BGM；进内帐预热 `jet.webp` 与 `chant`；正式 BGM 80 kbps。
- **测试脚本修正**：
  - `run_commune` 的「夜风刺骨」现在是第三句，先点过前两句再断言；
  - `run_end` 刷新后先标题页「继续」，再等 `communionStarted` 续播；
  - 新增 `tools/mobile_e2e.py`：竖屏标题 / 闪回 / 独白，横屏独白字号 / 红边 / 黑话 / 推车；
  - 手机线索卡片角标隐藏，但点卡片本体直接打开，测试按这条走；
  - `ending_e2e --mobile` 用 844×390 跑全量；推进对白改成点 `.parley__text`，不再用写死的 800,200。
- 最终回归：`smoke_test`、`ending_e2e -c all`、`alchemy_e2e`、`lock_e2e`、`mobile_e2e`，以及 `alchemy_e2e --mobile`、`ending_e2e -c all --mobile`、`lock_e2e --mobile` 全过；串行执行。

## 14. 黑话对照表：先假说，整表通读（2026-10-27）

- **状态**：`state.slangGuesses` 存每条假说；`state.slangConfirmed` 是整表通读结果。单条只显示「未填 / 已记下」，不显示对错；九条填满后整表为「待译读」，通读通过后全部变「已确认」。
- **未遇到不剧透**：`slangEncountered` 认 `slangGuesses` 或 `seenClues['kw:词']`；没在原文点过的词在对照表显示「？」，点击只 toast「还没在文书里遇到过这个词」，不会打开编辑框暴露词名。遇到但未选解释时词名可见、状态仍为「未填」。
- **不再即时判定**：点词选解释后只记入对照表，不显示正确/错误；第一次记录时把 `slang-table` 收进道具栏，避免猜错后没地方改。
- **编辑入口**：`openTable()` 的每一行可点击，进入 `openSlangQuiz(word, { returnToTable: true })`；编辑框内嵌 `SLANG[word].source` 和 `context`。原文里的词也仍可点，作为快捷编辑入口；主入口是对照表。
- **通读**：九条填满后「通读对照表」；失败只给错误数量，第二次附出处文档，第三次提示回原文，不标具体错词。通过后 dispatch `CONFIRM_SLANG`，并给所有 `kw:` 写 solved（供正文释义和旧逻辑）。
- **密信二**：未填满 / 未通读给出不同 toast；阅读器增加「打开对照表」；工作台旧配方也改为只认 `slangConfirmed`。
- **旧档迁移**：旧的 `solved[kw:]` 先转成 `slangGuesses`；九条齐了才设 `slangConfirmed=true`，然后清掉 `kw:` solved，避免半套旧档误显示为已确认。`?dev` 状态直接预置正确答案和确认状态。
- **验证**：`tmp_slang_flow`（假说→待译读→改词→通读→已确认）、`tmp_slang_cipher2`（未通读 / 已确认的密信二）、桌面冒烟、手机关键路径通过；控制台零报错。
