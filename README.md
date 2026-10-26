# 以圣杯之名：残夜 — 第一章

原生 HTML / CSS / JavaScript（ES Modules），无构建、无第三方运行时依赖。
当前进度：**第一章全流程可通关（阶段 0～7：内帐 / 外帐、拼豆保险箱、密信解密、炼金与验金、星盘读时、营门外尾声；含 7 个结局与结局 / 成就档案）**。

## 运行

```powershell
python tools/serve.py          # 或 npm start；默认 0.0.0.0:5199
# 电脑打开 http://localhost:5199/
# 手机（同一 Wi-Fi）打开 http://<电脑局域网IP>:5199/
```

> ES Modules 不能直接用 `file://` 打开，必须经由本地静态服务器。
> 不要再用 `python -m http.server`：它允许浏览器缓存 ES 模块，改完 js 后普通刷新会拿到旧文件。
> `tools/serve.py` 会给所有响应加 `Cache-Control: no-store`，并强制 `.js` 的 MIME 类型；
> 换端口用 `python tools/serve.py --port 8000`。

## 目录

```
index.html                 三层骨架：主场景 / 底部抽屉 / 模态层
src/
  main.js                  装配：状态机 + 上下文 ctx + 视图事件绑定
  core/state.js            单一状态机（reducer / store / 存档结构）
  core/save.js             localStorage 自动存档（防抖 + 版本校验）
  core/meta.js             跨周目收集存档：结局图鉴 / 成就（不受 ?reset=1 影响）
  core/audio.js            音频总线（池化播放、循环底噪、音效 / 音乐独立开关）
  data/scenes.js           场景与光点（坐标 + 点击逻辑，改这里不改引擎）
  data/docs.js             文档正文（[[关键词]] 与 ~~删除线~~ 标记）
  data/items.js            道具表 + 内联 SVG 图标
  data/clues.js            线索表（含黑话 / 对照表的动态呈现）
  data/slang.js            黑话词表：9 个说法、三选一答案、猜对后的说明
  data/endings.js          7 个结局的标题 / 文本 / 解锁提示
  data/achievements.js     12 个成就（结局 + 三个小游戏 + 杰特全对 + 石板）
  data/flashback.js        开场闪回文案：泥 / 推车 / 盾 / 锤子 / 黑屏三行
  data/prologue.js         新开场独白 5 行
  ui/sceneView.js          底图切换、光点渲染、观察四周
  ui/panel.js              道具/线索网格 + 双槽位工作台（线索只读，只有道具能进槽）
  ui/modal.js              羊皮纸阅读器 / 特写图 / 线索详情 / 对照表 / 离开确认
  ui/lock.js               拼豆保险箱：箱盖托盘、选色放珠、错珠提示
  ui/tentScene.js          第一幕：杰特进帐、三问三答、星盘、自由探索
  ui/astrolabe.js          星盘：全屏铜盘，照准测高 → 转星网 → 拨规则尺读时
  ui/title.js              标题起始页：横竖屏、开始/继续/新游戏/档案/设置
  ui/flashback.js          开场闪回：40 秒文字/按住推车/点锤子/跳过
  ui/prologue.js           新开场独白：黑底逐行浮出 / 点击继续 / 跳过
  ui/epilogue.js           尾声覆盖物：白光、黑屏代码、特写、章末卡
  ui/archive.js            档案：结局图鉴 / 成就，锁定条目可查解锁方式
  ui/toast.js              轻提示
  styles/                  tokens / base / scene / panel / modal / overlay / astrolabe / archive / title / flashback / responsive
assets/
  bg/                      五张 1920×1080 场景图（WebP 优先 + JPG fallback）
  portrait/                1000×1500 立绘（正式版只取 v1/jet.webp + jet.png fallback；kaya 与 v2a/v2b 不参与）
  puzzle/                  圣杯旗特写（WebP + JPG fallback）
  audio/                   42 个主音频（32 个基础音效 + 10 个闪回音效；含旧 BGM、3 条尾声候选圣咏、3 阵随机风、3 个铜件音、1 个拼豆声、拔剑与闷响、手机闹钟）+ 3 首候选 BGM（candidates/，试听用）+ CREDITS.md
tools/
  prepare_assets.py        素材管线：裁水印、统一规格、去白底、裁旗帜
  optimize_images.py       把背景 / 铜镜 / 拼图另存为 WebP，原 JPG 保留作 fallback
  compress_fallbacks.py    压缩 JPG / jet.png fallback，保留原尺寸与 alpha
  compress_bgm.py          把正式 BGM 重新编码为 80 kbps 立体声
  build.mjs                生成 dist/：只复制运行时会请求到的文件 + _headers
  fetch_audio.ps1          下载 CC0 音频并统一转码为 MP3
  gen_sfx.py               合成点燃 / 白光过曝 / 石板嗡鸣 / 三阵风声 / 铜件 / 拼豆落座 / 拔剑与闷响 / 手机闹钟
  fetch_bgm_candidates.py  下载 / 转码 / 归一三首 CC0 BGM 候选到 assets/audio/candidates
  smoke_test.py            桌面端到端冒烟（Playwright + 系统 Chrome）
  serve.py                 开发服务器：no-store + 正确的 js MIME，避免改了模块还拿旧文件
  alchemy_e2e.py           炼金台回归（自带服务器，支持 -c main/recipe/skip/close）
  lock_e2e.py              拼豆保险箱回归：放/拔珠、键盘撤销、错三次揭示、开箱
  ending_e2e.py            阶段七 / 尾声回归（-c gate/jett/astro/badend/commune/end）
  mobile_e2e.py            手机竖屏 / 横屏关键路径：标题、闪回、独白、红边、黑话、推车
  _qc/                     测试截图产出（可随时删除）
docs/
  alchemy-notes.md         炼金台开发笔记：结构、状态、音频、踩坑、回归脚本
  ending-notes.md          第一幕 / 星盘 / 尾声 / 结局档案笔记：分支、flags、判定参数、踩坑
  opening-notes.md         标题页 / 开场闪回 / 新独白 / 红边 / 预载 / 手机适配笔记
```

## 开发辅助

- `?reset=1` 清空存档重新开始（结局图鉴 / 成就的收集记录不清）
- `?skipflash=1` 跳过 40 秒开场闪回，直接进新开场独白（回归 / 调试用；正式流程不传）
- `?resetmeta=1` 清空结局图鉴与成就（调试 / 回归用）
- `?dev=lock&bgm=shadows|forest|explore` 只在 dev 下试听 BGM；不带 `?dev` 时固定 `bgm-cathedral`
- 正式发布包只带 `bgm-cathedral`；`shadows` / `forest` / `explore` 留在仓库和本地试听，部署后这些 `?bgm` 值没有文件
- `?edit=1` 标定模式：点击画面任意位置，控制台打印该点的百分比坐标，用于给新场景摆光点
- `?dev=alchemy` 跳关：前置剧情与其余谜题都算完成（密信、黑话、保险箱），道具栏里放好完整的炼金套装并已选中，点「使用」直接开炉；验金币那一步保留，强水要现做。注意第一次操作后这份状态会写进存档，要还原请用 `?reset=1`；所有 `?dev` 跳关都会跳过标题页

- `?dev=lock` 只调保险箱：外帐已点灯、箱子还锁着，点箱子直接进去
- `?dev=gate` 验金已完成，站在外帐门口：点右侧出口直接进第一幕
- `?dev=tent` 第一幕还没演：点右侧出口补演（杰特掀帘进帐）
- `?dev=outside` 星盘已完成，落在营门外：过场自动演到圣餐礼
- `?dev=ending` 圣餐礼已开始：直接看尾声

## 构建与部署

```powershell
npm run build              # 生成 dist/；无依赖，Node 16+ 即可
npm run optimize:images    # 重新生成背景 / 铜镜 / 拼图的 WebP
npm run compress:fallbacks # 压缩 JPG / jet.png fallback
npm run compress:bgm       # 正式 BGM 重新编码为 80 kbps
```

`dist/` 只包含运行时会请求的文件：`index.html`、`src/`、背景/铜镜/拼图（WebP + JPG）、`v1/jet.webp + png`、实际用到的音频、`bgm-cathedral` 和 `_headers`。`tools/`、`raw/`、`docs/`、`v2a/v2b`、`kaya`、未使用的圣咏/旧 BGM/另外两首候选都不会进包。

- **Netlify**：仓库根目录的 `netlify.toml` 已配置 `npm run build` → `dist`；也可以 `npx netlify-cli deploy --prod --dir=dist`，或把 `dist/` 拖到 Netlify Drop。
- **Vercel**：仓库根目录的 `vercel.json` 已配置 `npm run build` → `dist`；也可以 `npx vercel --prod`。
- 缓存：`assets/*` 一周 + `stale-while-revalidate`；`index.html` / `src/*` 没有 hash，保持 `no-cache`。
- 图片：`assets/bg/*.webp`、`mirror.webp`、`chalice-banner.webp` 优先，压缩后的 JPG 作为 `<img onerror>` fallback；`jet.webp` 优先，压缩后的 `jet.png` fallback。
- 音频：正式 BGM 为 80 kbps；点「开始」预热 BGM，进内帐预热 `jet.webp` 和圣咏。
- `dist/` 约 5.3MB（含压缩后的 fallback）；首屏实际只下载当前 WebP，不会再下 JPG/PNG。

## 重新生成素材

```powershell
python tools/prepare_assets.py                    # 图片：裁水印 / 统一尺寸 / 去白底
python tools/optimize_images.py                   # 生成 WebP，保留 JPG fallback
python tools/compress_fallbacks.py                # 压缩 JPG / jet.png fallback
python tools/compress_bgm.py                      # 正式 BGM 重新编码为 80 kbps
powershell -ExecutionPolicy Bypass -File tools/fetch_audio.ps1
python tools/gen_sfx.py
```

## 测试

桌面全量：

```powershell
$env:CHALICE_URL='http://127.0.0.1:8000/'
python tools/smoke_test.py                        # 需要先起本地服务器；开场用 ?skipflash=1
python tools/ending_e2e.py -c all                 # 自带服务器
python tools/alchemy_e2e.py                       # 自带服务器
python tools/lock_e2e.py                          # 自带服务器
```

手机关键路径与手机横屏全量：

```powershell
python tools/mobile_e2e.py --shots                # 自带服务器；390×844 竖屏 + 844×390 横屏
python tools/alchemy_e2e.py --mobile              # 手机横屏炼金全量
python tools/ending_e2e.py -c all --mobile        # 手机横屏第一幕/星盘/坏结局/尾声
python tools/lock_e2e.py --mobile --no-shots      # 手机横屏拼豆全量
```

回归脚本的当前口径：

- `smoke_test.py` 用 `?reset=1&skipflash=1`，避免每次等 40 秒闪回。
- `ending_e2e.py` 的 `run_commune` 现在要等待第三句「夜风刺骨」；`run_end` 刷新后先点标题页「继续」再等尾声。
- `mobile_e2e.py` 竖屏验证标题/闪回/独白；横屏验证独白字号、内帐红边、药汤消退、黑话气泡和「按住文字」；卡片角标在小屏隐藏，但点线索卡片本身直接打开。
- `alchemy_e2e.py --mobile` 和 `lock_e2e.py --mobile` 用 844×390 跑完整玩法；手机炼金的遮罩关闭不测（纸页几乎铺满舞台），× / Esc 仍测。
- `ending_e2e.py --mobile` 用 844×390 跑第一幕/星盘/坏结局/尾声；手机推进对白点 `.parley__text`，避免点到选项。
- 串行跑，不要并行；并行会抢 CPU / 端口。

## 已完成

- 标题起始页：在开场独白之前，横屏 / 竖屏都展示《以圣杯之名：残夜》；有存档时主按钮是「继续」，另有「新游戏 / 档案 / 设置」；标题页期间不放 BGM
- 开场闪回：标题页之后、开场独白之前，40 秒纯黑文字 + 自制音效；按住推车（3.0 秒满进度，从底边升到屏幕正中，66% 打滑）、点「锤子」、跳过按钮；所有位移按 `--fx-u` 相对缩放，不写像素
- 新开场独白：5 行，完全替换旧独白；标题 → 闪回 → 独白期间有开场黑幕，避免内帐先露一帧；内帐醒来后整页边缘有渐变血红，喝药汤（`soupDrunk`）后淡出
- 黑话就地三选一：在文书里点中未解的词，旁边直接弹三个选项；选对后原词保留、金色划线 + 词后释义，对照表后台 +1，不再生成 9 张 `黑话「词」` 线索卡
- 16:9 舞台 + 竖屏提示，PC 宽屏与手机横屏共用一套布局（cqw 相对单位 + 小屏字号下限）
- 新游戏开场独白（点击任意处 / 跳过 / 回车提前结束），清档重开后会再次播放；独白期间不放 BGM，内帐真正露出来后才淡入
- BGM：默认 `Cathedral in the Forest`（CC0，pads + 钟声，80 kbps）；点「开始」预热，进内帐预热圣咏和 `jet.webp`；杰特进帐后本章永久静音，只留风、对白和圣咏。`?bgm=shadows|forest|explore` 只在 `?dev` 下可用
- 手机适配：竖屏可看标题 / 闪回 / 独白；独白已移到舞台外，不会被「请横置手机」盖住。闪回只认文字按住，空白不触发；黑话气泡避开滚动误关
- 发布包：`dist/` 约 5.3MB；背景 / 铜镜 / 拼图 / 立绘优先 WebP，JPG/PNG fallback 已压缩；`jet.png` 从 1.27MB 压到 260KB，正式 BGM 从 1.6MB 降到 1.34MB
- 内帐全流程：铜镜 → 药汤 → 床边包裹 → 读日记（关键词「老酒囊」入档）→ 借油灯的火点蜡烛 → 掀帘去外帐
- 外帐部分流程：点灯前只留烛台一个光点，点灯后圣杯旗特写、文件堆与橡木箱的交互才出现
- 桌上文件堆：翻出杰特日记、公开信、条款草稿、惩戒令、通缉令，全部进线索栏可反复阅读
- 杰特日记按日期分页，翻到最后一页会掉出夹着的「铁匠铺的便条」（新线索 + 关键词「拐杖」）
- 工作台配方：奇怪的零件一 + 零件二 → 星盘（消耗两个零件）
- 道具 / 线索双 Tab 抽屉、两槽位工作台、选中道具对场景使用（无效则自动取消）
- 选中道具时右侧常驻显示名称与说明（手机端没有 hover 也能读）
- 可阅读文书走线索栏：卡片本体点开即读（卡娅的日记只做线索，道具栏不再重复一份）；道具侧的「翻阅」角标能力保留给以后的可读道具
- 阅读器分页：日记 / 账本按日期一天一页（同一天再长也在页内滚动），便条等单页文书缩成内容高度的小纸
- 底部「上一页 / 下一页」+ 页码，支持左右方向键翻页
- 自动存档、任务目标卡（4.5 秒自动收起）、观察四周爆闪、音效 / 音乐独立开关与系统菜单
- 布热涅克包裹：连枷可以拿走（「带血的断连枷」，道具栏里可查看 / 自尽），木念珠只可查看；欠条 / 账本 / 炼金工具箱 / 零件进栏
- 账本正文照抄 raw 原文（删除线用 `~~`），黑话用 `[[ ]]` 标出
- 黑话线索：卡片标「黑话 / 待猜」，点开是三选一；猜对后换成解密说明、从线索栏撤下，并记入黑话对照表（不完整 → 完整）
- 黑话分布：老酒囊在卡娅日记，赶集日 / 木炭 / 鞋匠 / 犁头 / 长毛猪 / 闹耗子在账本，铁拐 / 管粮仓的在密信二（保险箱接上后才拿得到）
- 线索栏未读点：左上角亮点表示还没点开过，读过的文书与看过的线索都会消点；卡娅的日记在线索栏另有一份可随时翻
- 拼豆保险箱（阶段三）：9×7 方格 + 三色铁棍（图案照美术参考图逐格取色后整体转 90°，和横放的箱盖一致；左右两列 + 图案内 5 颗预先钉死，共 26 颗固定），照圣杯旗拼图案。箱盖做成橡木 + 铁箍 + 铆钉，格子是下沉的绒面托盘、珠子有高光和投影，钉死的珠子压着黄铜环；选色后点格子放珠、再点拔珠，悬停先给一颗半透明预演珠；方向键移格、1/2/3 选色、空格放/拔、Ctrl+Z 撤销。摆错只让放错的珠子轻抬一下、不清空，「重新摆」可整盘抽回，错三次开放「查看正确答案」。拼对后锁舌弹开、面板自动收起，只用一句提示交代「里面是什么、收进了哪里」；开箱得密信一、密信二、一袋金币。开过的箱子仍可重玩，不重复发东西
- 密信解密（阶段四）：密信一没燎过时，藏字的位置只是空行；选中它凑到烛火上燎一下，夹层当场显形（自动翻开密信一，字逐行填进那些空行），线索栏记一封【和谈信】；密信二 + 黑话对照表在工作台合成【求援信】
- 工作台只有**道具**能选中、放进槽位或点场景；线索只读（点开即看），黑话对照表已经从线索改成道具
- 黑话：密信二只允许「铁拐」「管粮仓的」进对照表，其余词点一下提示「这些词应该在其他地方也见过……」；木炭 / 鞋匠 / 赶集日 / 犁头 / 长毛猪 / 闹耗子在账本，老酒囊在卡娅日记。可收录词是金色点线 + `✦`，不可收录是灰色虚线 + `…`，已收录变 `✓`
- 获得提示：一次交互统一只弹一张 toast，叙事后面另起一行「获得道具：… / 获得线索：…」；只对新获得弹。第一次拿到黑话对照表也和「猜对了」合并
- 炼金（阶段五）：不完整套装 + 陶碗 → 完整套装；点「使用」进炼金台，台面是一块深色木工台。三步：把罐子拖进陶碗（或点罐再点碗），按手稿里的比例倒料（比例在「炼金术手稿」正文里，台面不再提示）、拖动石杵捣细（比例不对会被拦下）→ 把碗拖到火盆上，按住皮风箱鼓风，看铜盘表的指针把温度压在黄区并累计「持温」→ 按住收集罩拖到白雾上，雾顺软管凝进瓶，得「一小滴强水」；试金石划金币留下条痕，再用强水洗掉条痕，判定这袋金币是劣金，「验证金币」目标完成。正常流程的「跳过」隐藏，累计 3 次错误配比 / 超温或开台 90 秒后才淡入，跳过不解锁炼金成就。详见 [docs/alchemy-notes.md](docs/alchemy-notes.md)
- 外帐的指令（阶段七 · 第一幕）：点「走出营帐」直接进第一幕；如果还没拿到和谈信 / 求援信 / 验金，先问「你还没完全了解当前情况，确定要出去吗？」。杰特掀帘进来问你身体；接着是三问三答——布热涅克的死、那袋金币的真假、接下来怎么走，选项浮在对话框上方（鼠标点或键盘 1/2/3）。金币问按「开没开箱 / 验没验金」分岔，行动问按「和谈信 / 求援信」是否都拿到分岔；第三问选「向惩戒军投诚」会进坏结局「附身的异端」：黑屏、冷白判词、「回到过去」回到第三问。答完他让你看星盘确认时辰；没有星盘就回外帐找零件拼，拼好后再从出口续上。星盘收起后他交代圣餐礼并离开，玩家留在外帐自由探索（补验金 / 拿信 / 开箱都行），点右出口出去；出口仍先二次确认，内容齐全才去圣餐礼，缺内容确认后触发「残夜一梦」。星盘、保险箱都可以重复玩
- 彩蛋与收集（阶段七 · 自由探索）：干酪吃三次、连枷自尽、强水品尝、密信二凑烛火三次、黑石板查看 / 强水 / 烛火 / 试金石试探；7 个结局（含主线）、12 个成就。首次任意结局后在结局页 / 片尾卡 / 二周目 `☰` 菜单打开「档案」；锁定条目点开会问「是否查看解锁方式」，确认后给出具体条件。结局 / 成就写在独立 meta 里，`?reset=1` 不会清掉
- 结局页：黑屏后逐行打字，打完后标题也逐字打出，最后才淡入「回到过去」和「结局图鉴」；点空白处可补全。按钮已加大、拉开间距
- 目标清理：`q-outer` 进外帐即完成；删掉 `q-diary` 和 `q-out`；`q-candle` 拿包裹时挂出、点灯完成；`q-time` 与 `q-parts` 合并成一条；`devJump` 不再额外塞目标
- 星盘读时（阶段七）：全屏铜盘。背面拖照准仪压住大熊座的 Mizar，读出高度角（45°）；翻面转星网让 Mizar 落到读数那道高度圈，再把规则尺拨到太阳记号上，时环读出 03:00（夜课）。星表用西方命名，sight / align / rule 三步都有 `‹ ›` 微调按钮（PC / 手机），键盘 ←/→ 也可微调；正常流程的「跳过」隐藏，读错 3 次或开台 90 秒后才淡入。读完后重玩时右上角是「收起」
- 营门外的圣餐礼（阶段七 · 第二幕）：玩家自己从外帐出口出去（出口先二次确认；内容不全时确认后不是营门外，而是「残夜一梦」），黑屏后切到营门外；人群、木桩上的帝国探子、举杯的老神父依次以旁白交代，点完即发动神迹
- 尾声：字幕 → 石板发烫 → 白光过曝 + 圣咏（`tablet.jpg` 一出现就起，`hum` 压低）→ 你眼里的黑屏代码与一闪而过的手机桌面 → 杰特在强光里盯着你的特写 → 「以圣杯之名 / 第一卷 · 残夜 完」章末卡，可重看、翻档案或重开。详见 [docs/ending-notes.md](docs/ending-notes.md)
- 文件阅读器：没有日期的长信 / 便条按行切页，页底放不下的段落会断开续到下一页，不再整段推走留大片空白；黑话、删除线、夹层不会被从中间劈开。手机上的拼豆按钮和出门确认字号也加了最小值

## 下一步

第一章流程完整。后续方向：第二章剧本与场景、尾声之后的存档去向。
