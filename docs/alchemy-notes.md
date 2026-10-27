# 简易炼金台 · 开发笔记

> 记录截至 2026-10-25 的进度、结构、踩过的坑与回归脚本。上下文断了就先读这一页。

## 1. 现状

三步小游戏已跑通，桌面 1600×900 与手机横屏 844×390 都能完整走完：

1. **研磨**：材料罐拖进陶碗（或点罐 → 点碗）→ 石杵捣 8 下。
2. **控温**：碗拖到火盆上（只架稳、不点火）→ 按住左侧皮风箱鼓风 → 火吹亮 → 温度压进反应区累计 3 秒。
3. **捕雾**：拖收集罩去罩上升的白雾，雾凝成液滴顺软管流进收集瓶，收满 3 滴结算。

结算：发 `acid`（一小滴强水）、toast 提示、关窗。右上角有兜底「跳过」；累计 3 次错误配比 / 超温或开台 90 秒后才淡入，点了直接结算。

## 2. 跑起来

```powershell
cd e:/ChaliceProject
python -m http.server 5199            # 或用任意静态服务器
# 浏览器打开 http://127.0.0.1:5199/?dev=alchemy 直接跳到炼金台所在场景
```

`?dev=alchemy` 会跳到场景并打开道具详情，再点「使用」进炼金台（自动化里直接
`document.querySelector('[data-use="alchemy"]').click()`）。

## 3. 文件地图

| 文件 | 职责 |
| --- | --- |
| `src/ui/alchemy.js` | 全部玩法逻辑：状态机、拖拽、火候、白雾、音效、结算 |
| `src/ui/alchemyArt.js` | 内联 SVG 器物：罐、碗、石杵、火盆、收集罩、皮风箱、备用软管 |
| `src/ui/alchemyFx.js` | canvas 粒子层：火焰、火星、碗口光晕、白雾 |
| `src/styles/modal.css` | 炼金台全部样式（约 460–1100 行区间） |
| `src/styles/responsive.css` | 小屏兜底：px 下限、热区、窄屏留白 |
| `src/core/audio.js` | 音效总线：一次性音效、频道清理、底噪、BGM |
| `src/ui/modal.js` | 面板外壳、`closeModal({ silent })` |
| `src/main.js` | `ctx`（给面板用的服务集合）、场景环境音 `audioLoop()` |
| `tools/alchemy_e2e.py` | 炼金台回归脚本（自带静态服务器） |

## 4. 内部状态与不变量

`createLive()` 返回的 `u` 是唯一状态源：

```js
step 1|2|3        onFire（碗已架稳）  lit（火已吹亮）  blow 0..1（风量）
heat 0..100       holdMs（反应区累计） cooling（超温惩罚中）
inBowl {salt, vitriol}   grind 0..8   needReset（比例验不过）
picked  'salt'|'vitriol'|'bowl'|null
mists[]（每团：x/y/vx/vy/age/life/trapped/tx/ty/el）
caught 0..3       busy（罩里或管里有雾）  flow {active, t}
hood {x,y}        tween（罩子回弹）  drag（当前拖拽）
```

常量（`alchemy.js` 顶部）：

```js
NEED   = { salt: 3, vitriol: 1 }   // 真配方，UI 不显示
STOCK  = { salt: 5, vitriol: 5 }   // 每罐备料
GRIND_MAX = 8   HOLD_TARGET = 3000ms   HEAT_GOOD = [38, 90]   HEAT_OVER = 92
HOOD_SNAP = 30（吸附半径，实际判定 +14）  FLOW_MS = 900（一滴走完软管）
BLOW_LIGHT = 0.42（风量过这里点燃）  BLOW_UP = 0.0058  BLOW_DOWN = 0.0034
```

温度模型（有物理感，捏太狠会冲过头）：

```js
u.heat += (u.blow * 0.055 - (0.016 + u.heat * 0.00022)) * dt;
```

`blow` 按住时逼近 1、松手回落，所以玩家必须**一下一下捏**，不能一直摁着。
火焰高度由 `--fan`（= `blow`）连续驱动，不再是“明/灭”两态。

配方校验在**捣满 8 下**那一刻，不在倒料时：

- 通过 → `setStep(u, 2)`；
- 不通过 → `grind` 退回 7、`needReset = true`、提示“份量不对”，点陶碗可倒空重配（罐子份数回满）。

## 5. 音频架构（改过两轮，别改回去）

`audio.js` 把一次性音效登记在 `live: Map<node, channel>`：

```js
play(name, { volume, rate, channel })   // 播一次，ended/error 自动出队
cutSfx(channel, { fade })               // channel=null 全掐；先淡出再 pause
loop(name, { volume })                  // 常驻底噪，带 460ms 淡入
setSceneMuted(v)                        // 面板接管场景音：loop() 直接 return
toggleSfx()                             // 关音效时 cutSfx(null, {fade:0})
```

炼金台收尾顺序（`finish()`）：

```js
ctx.cutSfx(null, { fade: 100 });   // 先把这一局全掐掉
stopAlchemy();                     // 停 rAF、粒子、定时器，恢复场景音（700ms 后）
ctx.giveItems(['acid']);
ctx.play('combine-ok', { volume: 0.65 });
closeModal({ silent: true });      // 不播 doc-close，避免和完成音叠
```

要点：

- **炼金的所有音效都要带 `channel: CH`**（`CH = 'alchemy'`），否则 `cutSfx` 清不到。
- 场景烛火声**不再**作为常驻底噪（`main.js` 的 `audioLoop()` 只留 BGM）。曾经的 `fire-loop` 循环是“结束后还在响”的元凶，`fire-loop` 现在只在捏风箱时响一次。
- 只 `stopLoop()` 不够：`giveItems` 之类的 `dispatch` 会触发场景重渲染，`audioLoop()` 又会把底噪拉起来。必须有 `setSceneMuted` 这层开关。

## 6. 回归脚本

```powershell
python tools/alchemy_e2e.py              # 全部用例（约 40 秒）
python tools/alchemy_e2e.py -c main      # 3:1 → 研磨 → 架碗 → 风箱 → 控温 → 三滴 → 收瓶
python tools/alchemy_e2e.py -c recipe    # 5+5 错配被拦 → 点碗倒空 → 3:1 通过
python tools/alchemy_e2e.py -c skip      # 跳过按钮
python tools/alchemy_e2e.py -c close     # × / Esc / 遮罩三条关闭路径
python tools/alchemy_e2e.py --shots      # 顺带存图到 tools/_qc/alchemy-*.png
```

脚本自带静态服务器（5199 → 5241 → 5242 → 5243 回退），不需要先起 `http.server`；
`--autoplay-policy=no-user-gesture-required` 保证 headless 下音效真的会播；
注入 `HTMLMediaElement.prototype.play` 钩子，用来断言“收瓶后没有研磨/蒸汽残留”。

观测点全部走页面可读状态，不碰模块内部变量：

```
[data-mat].data-left                    罐里剩几份
.alchemy__dots i                        碗里点数（份数 × 8）
.alchemy__steps li[data-state=now]      当前步骤文案
.alchemy__fire.is-lit                   火是否点着
.alchemy__thermo 的 --heat              温度
.alchemy__bottle 的 --fill              液面 0 / .33 / .67 / 1
.alchemy__hood[data-trapped]            罩子逮到雾
#modal[data-open]                       面板开合
```

## 7. 踩过的坑

**canvas / 视觉**

- 白雾一开始用 `globalCompositeOperation = 'lighter'`，在米黄台面上几乎看不见——底色已经很亮，加色等于没效果。白雾要用 `source-over`，火光/火星才用 `lighter`。
- 雾要“九团大小不一的软块 + 横向雾丝”，单一大圆只会像个气泡；中心亮、边缘碎才像雾。
- `devicePixelRatio` 必须封顶 2，否则高分屏上粒子层会掉帧。
- `prefers-reduced-motion` 下减半粒子、不飞火星。

**音频**

- `new Audio()` 创建的元素**没有插入 DOM**，不记引用就永远停不下来；`ended` 事件里要出队。
- `cutSfx` 只淡出音量再 pause，直接 pause 会在长音效尾巴上“啪”一声。
- 同名音效既做底噪又做一次性动作音（`fire-loop`）会互相干扰，排查时看 `loop` 标志。

**交互 / 命中**

- 拖拽结束后 `u.suppressClick = Date.now() + 320`，320ms 内的点击会被吞。自动化里每次拖拽后要等 ≥420ms 再点杵。
- `.alchemy__pestle` 的按钮盒要比图形略大才好点，但**不能大太多**，否则点在碗口附近会被杵抢走。做法：按钮盒贴紧图形（`svg { width: 100% }`），再用 `::after` 均匀外扩。
- 触屏上 `:hover` 会“粘住”，`translateY(-.3cqh)` 让视觉与命中错位——hover 位移要包进 `@media (hover: hover)`。
- 手机上石杵点不到的真凶是**收集罩压在上面**：窄屏时罩子宽 `max(4.6cqw, 40px)`，才让开。
- 排查“点不到”用 `document.elementFromPoint(x, y)` 打印 `tagName.className.closest('[data-act]')`，一眼看出被谁挡住。

**CSS / DOM**

- `dataset.onFire` 生成的属性名是 `data-on-fire`（驼峰转连字符），不是 `data-onfire`。
- 炼金台是自渲染面板，`.sheet__close` 的监听**必须自己绑**（`openDoc` / `openInspect` 等都各绑各的，漏了按钮就是摆设）。
- `addEventListener('click', closeModal)` 会把 `MouseEvent` 当参数传进 `closeModal(opts)`；一律写 `() => closeModal()`。
- `responsive.css` 必须最后加载，否则 px 下限会被 `modal.css` 覆盖。

**自动化环境**

- 手机竖屏会弹出 `#rotate-hint` 遮住一切点击，移动端用例一律用横屏 `844×390`。
- `page.evaluate("...click()")` 可以点不可见按钮（打开炼金台靠它），但真实点击路径仍要用 `page.click` / `page.mouse`。

## 8. 已知问题 / 下一步

- **窄屏「收集瓶」三个字会折成两行**：瓶子本身只有 `5.4cqw` 宽，`white-space: nowrap` 没压住（父级更窄）。
- **皮囊风箱的外观还偏“木夹板”**，在 ~100px 尺寸下细节糊在一起，可以再画大一点或换 3/4 视角。
- **雾的视觉由 canvas 画，命中盒仍是 3.6cqw 的透明按钮**，两者边界不完全一致；如果要精修，可让命中盒跟着雾的半径走。
- **跳过按钮会直接发 `acid`**，属于兜底，正式发布前要考虑是否去掉或只在 dev 下显示。
- **温度手感需要真人试**：`BLOW_UP` / `BLOW_DOWN` 与那条散热公式目前是按“点两下、停一下”的节奏调的。
- 想让场景有火焰氛围又不吵，可以改成“每隔 6–12 秒随机一声火星噼啪”，别用循环底噪。

## 9. 参数速查（想调手感改这些）

| 参数 | 位置 | 作用 |
| --- | --- | --- |
| `NEED` / `STOCK` | `alchemy.js` 顶部 | 配方与备料 |
| `HOLD_TARGET` | 同上 | 反应区需要累计多久 |
| `BLOW_UP` / `BLOW_DOWN` | 同上 | 风量涨落速度 |
| `BLOW_LIGHT` | 同上 | 多大风量把余烬吹成明火 |
| `温度公式` | `loop()` | `blow*0.055 - (0.016 + heat*0.00022)` |
| `HOOD_SNAP` | 顶部 | 罩口吸附半径 |
| `FLOW_MS` | 顶部 | 一滴液体走完软管的时间 |
| `--fan` / `--squeeze` | `modal.css` | 火焰高度 / 风箱压扁程度 |

## 10. 工作台改版（木台 + 铜盘表）

- **木台**：`.alchemy__stage` 自己就是一块深色木纹台面（顶光 + 内阴影），`.alchemy__bench` 用 `inset` 让出舞台的 padding。改其中一边的 padding 必须同步改另一边，否则器物会压到台沿或露到纸页上。
- **铜盘表**：`.alchemy__thermo` 是一个圆盘，`conic-gradient(from 225deg, …)` 画分区（0–38 暗、38–90 黄、92–100 红），指针 `rotate(calc(-135deg + var(--heat) * 2.7deg))`；表心黄铜轴用 `::after`。`--heat` 仍然写在 `.alchemy__thermo` 上，回归脚本照旧读它。
- **持温条**：从原来的竖条改成温度盘下方的横条，`--hold` 驱动 `width`；下面有「持温」小字。
- **碗口的温度反馈**：`paintHeat()` 往 `.alchemy__bowl` 写 `data-heat = low | good | over`，CSS 在碗口叠一层琥珀/红色辉光；超温时 `u.cooling` 为真，能撑满 1.1s 再退回。
- **拖拽高亮**：`startDrag()` 写 `stage.dataset.drag = 'jar' | 'bowl' | 'hood'`，松手时删掉；CSS 只对 jar / bowl 两种做高亮（碗 / 火盆）。
- **配方不上桌（2026-10 改）**：台角的 `.alchemy__recipe` 已移除，第一步只提示「手稿里写了配比」。三比一只能从「炼金术手稿」正文里读到；炼金台不再替玩家把答案摆在桌上。
- **雾与软管**：白雾画在 canvas 上（`alchemyFx.js`，半径 37×grow、透明度 0.5），软管加粗到 9.5 / 5.4，液滴半径 6；雾的命中盒仍是 `.alchemy__puff` 的透明按钮（4.4cqw），和视觉半径不完全一致，点雾兜底的判定略宽。
- **矮屏**：`@media (max-height: 640px)` 把纸页撑到 84cqh，并把器物按 cqw 缩小。**坑**：cqw 跟宽度、cqh 跟高度走，844×390 这种比例下碗 + 火盆按桌面尺寸会顶出舞台，必须单独缩；改尺寸后要用 `844×390` 复验。

## 11. 兜底跳过与拖拽提示（2026-10 改）

- **跳过不再常驻**：`.alchemy__skip` 默认 `opacity: 0; pointer-events: none`，不占交互；只有在 `u.fails >= 3` 或开台 90 秒后才加 `.is-ready` 淡入。`fails` 在错误配比（`grindOnce` 的 `recipeOk` 失败）和超温（`heat >= HEAT_OVER`）时累加；单纯「先放料」提示不算。
- **跳过仍然发强水**：`finish(u, { skipped: true })`；`skipped` 不写 `alchemy` 成就。重开一局会重置 `fails` / `skipShown` / `skipTimer`。
- **获得提示合并**：收瓶不再单独 toast；`ctx.acquire({ items: ['acid'], note: '收集瓶底……' })` 把叙事和「获得道具：一小滴强水」放进同一张 toast（toast 同时只显示一条）。
- **拖拽提示**：`GOALS` 改成拖拽优先——「把罐子拖进陶碗（或点罐再点碗）」「把碗拖到火盆上」「按住收集罩拖到白雾上」；点击仍是等价备用操作。
- **回归**：`alchemy_e2e -c skip` 先做 3 次错误配比，等 `.is-ready` 再点；`ending_e2e -c gate` 同样先制造 3 次失败。`alchemy_e2e -c main/recipe/close` 不变。
- **坑**：跳过的 `opacity: 0` 不会让 Playwright 的 `is_visible()` 变 false，测试要读 `.is-ready` / `aria-hidden`，不要只读可见性。

## 12. 开场 / 构建联动（2026-10-26）

- `?dev=alchemy` 会跳过标题页、开场闪回和新独白，所以炼金回归不等待开场；这是有意的调试行为。
- 正式 BGM 改为 `bgm-cathedral` 80 kbps；点「开始」预热 BGM，进内帐预热圣咏和 `jet.webp`。炼金回归里的 `bgm-cathedral.mp3 vol=0.11` 仍然是正常断言。
- `dist/` 现在约 6.7MB；背景 / 立绘 / 拼图优先 WebP，fallback 已压缩；炼金台资源不受影响；新增的闪回音效来自 Lumimaker 免费音效库与 SFXMint CC0 弓箭。
- 最终回归：`alchemy_e2e` 的 main / recipe / skip / close 全过；`alchemy_e2e --mobile` 在 844×390 也全过（手机只测 × / Esc 关闭，遮罩路径留给桌面）；`ending_e2e -c gate` 也通过。
