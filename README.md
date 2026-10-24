# 以圣杯之名：残夜 — 第一章

原生 HTML / CSS / JavaScript（ES Modules），无构建、无第三方运行时依赖。
当前进度：**阶段 0（地基）+ 阶段 1（内帐 / 外帐主场景与光点）**。

## 运行

```powershell
python -m http.server 5199 --bind 0.0.0.0     # 或 npm start
# 电脑打开 http://localhost:5199/
# 手机（同一 Wi-Fi）打开 http://<电脑局域网IP>:5199/
```

> ES Modules 不能直接用 `file://` 打开，必须经由本地静态服务器。

## 目录

```
index.html                 三层骨架：主场景 / 底部抽屉 / 模态层
src/
  main.js                  装配：状态机 + 上下文 ctx + 视图事件绑定
  core/state.js            单一状态机（reducer / store / 存档结构）
  core/save.js             localStorage 自动存档（防抖 + 版本校验）
  core/audio.js            音频总线（池化播放、循环底噪、音效 / 音乐独立开关）
  data/scenes.js           场景与光点（坐标 + 点击逻辑，改这里不改引擎）
  data/docs.js             文档正文（[[关键词]] 与 ~~删除线~~ 标记）
  data/items.js            道具表 + 内联 SVG 图标
  data/clues.js            线索表
  ui/sceneView.js          底图切换、光点渲染、观察四周
  ui/panel.js              道具/线索网格 + 双槽位工作台
  ui/modal.js              羊皮纸阅读器 / 特写图 / 线索详情
  ui/toast.js              轻提示
  styles/                  tokens / base / scene / panel / modal / responsive
assets/
  bg/                      五张 1920×1080 场景图（已去水印）
  portrait/                1000×1500 立绘（正式版取 v1；v2a/v2b 为抠图对比，不参与游戏）
  puzzle/                  圣杯旗特写（拼豆密码锁线索）
  audio/                   22 个 CC0 / 自制音频（含 1 首 BGM、3 条尾声候选圣咏）+ CREDITS.md
tools/
  prepare_assets.py        素材管线：裁水印、统一规格、去白底、裁旗帜
  fetch_audio.ps1          下载 CC0 音频并统一转码为 MP3
  gen_sfx.py               合成点燃 / 白光过曝 / 石板嗡鸣
  smoke_test.py            端到端冒烟测试（Playwright + 系统 Chrome）
  _qc/                     测试截图产出（可随时删除）
```

## 开发辅助

- `?reset=1` 清空存档重新开始
- `?edit=1` 标定模式：点击画面任意位置，控制台打印该点的百分比坐标，用于给新场景摆光点

## 重新生成素材

```powershell
python tools/prepare_assets.py                    # 图片：裁水印 / 统一尺寸 / 去白底
powershell -ExecutionPolicy Bypass -File tools/fetch_audio.ps1
python tools/gen_sfx.py
python tools/smoke_test.py                        # 需要先起本地服务器
```

## 已完成

- 16:9 舞台 + 竖屏提示，PC 宽屏与手机横屏共用一套布局（cqw 相对单位 + 小屏字号下限）
- 新游戏开场独白（点击任意处 / 跳过 / 回车提前结束），清档重开后会再次播放
- 内帐全流程：铜镜 → 药汤 → 床边包裹 → 读日记（关键词「老酒囊」入档）→ 借油灯的火点蜡烛 → 掀帘去外帐
- 外帐部分流程：点灯前只留烛台一个光点，点灯后圣杯旗特写、文件堆与橡木箱的交互才出现
- 桌上文件堆：翻出杰特日记、公开信、条款草稿、惩戒令、通缉令，全部进线索栏可反复阅读
- 杰特日记按日期分页，翻到最后一页会掉出夹着的「铁匠铺的便条」（新线索 + 关键词「拐杖」）
- 工作台配方：奇怪的零件一 + 零件二 → 星盘（消耗两个零件）
- 道具 / 线索双 Tab 抽屉、两槽位工作台、选中道具对场景使用（无效则自动取消）
- 选中道具时右侧常驻显示名称与说明（手机端没有 hover 也能读）
- 可阅读道具（如卡娅的日记）右上角有常驻「翻阅」角标：点角标反复阅读，点卡片本体则是选中；手机端角标最小 30px 并带扩边热区
- 阅读器分页：日记 / 账本按日期一天一页（同一天再长也在页内滚动），便条等单页文书缩成内容高度的小纸
- 底部「上一页 / 下一页」+ 页码，支持左右方向键翻页
- 自动存档、任务目标卡（4.5 秒自动收起）、观察四周爆闪、音效 / 音乐独立开关与系统菜单

## 下一步（阶段 2）

布热涅克包裹特写与掉落、黑话对照表（9 个词条的 ABC 选择题）、炼金套装合成、拼豆保险箱。
