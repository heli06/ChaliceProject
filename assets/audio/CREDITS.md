# 音频素材来源与授权

本目录下所有音频均为 **CC0（公共领域贡献）** 或本项目自行合成，可商用、可修改、无需署名。
下表仍保留来源信息，便于日后追溯与替换。

## 一、外部采样（CC0）

| 文件 | 用途 | 原始素材 | 作者 | 来源 | 授权 |
|---|---|---|---|---|---|
| `bgm-explore.mp3` | 旧主场景 BGM（100 秒循环段，保留作试听对照） | Medieval: Exploration | Yubatake | https://opengameart.org/content/medieval-exploration | CC0 |
| `candidates/bgm-cathedral.mp3` | 候选 BGM（当前默认，2:17） | Cathedral in the forest (ambient loop) | congusbongus | https://opengameart.org/content/cathedral-in-the-forest-ambient-loop | CC0 |
| `candidates/bgm-shadows.mp3` | 候选 BGM（2:33） | When the Shadows Gather | Tsorthan Grove | https://opengameart.org/node/193977 | CC0 |
| `candidates/bgm-forest.mp3` | 候选 BGM（1:22） | Forest Whisper Theme | Cleyton Kauffman | https://opengameart.org/content/forest-whisper-theme | CC0 |
| `chant.mp3` | 尾声「神迹」圣咏（格里高利圣咏，46 秒）**当前使用** | Gregorian Chant | see page | https://opengameart.org/content/chant | CC0 / Public Domain |
| `chant-hymn.mp3` | 备选：管弦乐颂歌上扬段（46 秒，"欢乐颂"气质） | Original Hymn（orchestral build） | see page | https://opengameart.org/content/original-hymn | CC0 |
| `chant-dark.mp3` | 备选：更阴森的吟唱（暂未使用） | Creepy Incoherent Chanting | OwlishMedia | https://opengameart.org/content/creepy-incoherent-chanting | CC0 |
| `doc-open.mp3` | 打开羊皮纸 / 展开地图 | Opening and Closing a Map Sounds | Spring Spring | https://opengameart.org/content/opening-and-closing-a-map-sounds | CC0 |
| `doc-close.mp3` | 合上文书 | 同上 | Spring Spring | 同上 | CC0 |
| `page-turn.mp3` | 翻页 / 关键词收录 | Various Paper Sound Effects (`paper_sound_-_2`) | Luckius | https://opengameart.org/content/various-paper-sound-effects | CC0 |
| `paper-crush.mp3` | 信纸被火烤 / 揉搓 | Various Paper Sound Effects (`paper_crushed_-_1`) | Luckius | 同上 | CC0 |
| `fire-loop.mp3` | 烛焰环境底噪（循环） | Fire Crackling (`fire-1_0`) | AntumDeluge | https://opengameart.org/content/fire-crackling | CC0 |
| `grind.mp3` | 石杵研磨（第一下） | Scrapes (`scrape-1`) | AntumDeluge | https://opengameart.org/content/scrapes | CC0 |
| `grind-2.mp3` | 石杵研磨（交替） | Scrapes (`scrape-3`) | AntumDeluge | 同上 | CC0 |
| `steam.mp3` | 酸雾冷凝 / 白烟升腾 | Steam release sounds | bart | https://opengameart.org/content/steam-release-sounds | CC0 |
| `ui-click.mp3` | 光点 / 按钮点击 | Interface Sounds (`click_002`) | Kenney | https://kenney.nl/assets/interface-sounds | CC0 |
| `ui-hover.mp3` | 悬停 / 轻触反馈 | Interface Sounds (`click_001`) | Kenney | 同上 | CC0 |
| `pick-up.mp3` | 拾取道具 | Interface Sounds (`drop_002`) | Kenney | 同上 | CC0 |
| `combine-ok.mp3` | 合成成功 / 解锁 | Interface Sounds (`confirmation_001`) | Kenney | 同上 | CC0 |
| `denied.mp3` | 无效交互 | Interface Sounds (`error_004`) | Kenney | 同上 | CC0 |
| `lock-rod.mp3` | 铁棍插入拼豆格 | Interface Sounds (`drop_003`) | Kenney | 同上 | CC0 |
| `lock-open.mp3` | 保险箱「咔哒」开启 | Interface Sounds (`close_004`) | Kenney | 同上 | CC0 |

## 二、本项目合成（`tools/gen_sfx.py` 生成，无第三方版权）

| 文件 | 用途 | 合成方式 |
|---|---|---|
| `fire-ignite.mp3` | 蜡烛被点燃 | 带包络的带通噪声 + 随机爆响脉冲 |
| `whiteout.mp3` | 尾声全屏白光过曝 | 上升噪声洪流 + 四路失谐正弦泛音 |
| `hum.mp3` | 黑石板嗡鸣 | 62Hz/93.5Hz 双音 + 呼吸式调幅 + 极轻噪声 |
| `wind.mp3` / `wind-2.mp3` / `wind-3.mp3` | 营帐外的风（随机取一阵） | 低频气流 + 双段阵风包络 + 枯草沙沙，三种时长与滤波参数各不同 |
| `brass-tick.mp3` | 星盘刻度挪动 | 极短高频噪声脉冲 + 三个不正谐分音 |
| `brass-lock.mp3` | 照准仪夹紧 / 星网咬合 | 两声脆响 + 低频落座 |
| `brass-ring.mp3` | 举起星盘 / 读数 | 五个不正谐分音的长余振 |
| `bead-set.mp3` | 拼豆落进箱盖 | 极短噪声头 + 三个不正谐分音，按颜色改播放速率 |
| `blade-draw.mp3` | 坏结局：拔剑 | 由闷到亮的金属摩擦 + 两个高频余振 |
| `blade-stab.mp3` | 坏结局：利刃入肉（闷响） | 62/93Hz 低频冲击 + 一记被压住的破空声 |
| `alarm.mp3` | 「残夜一梦」手机闹钟 | 880/1175Hz 两音交替短鸣，响 2.8 秒 |
| `flash-crowd.mp3` | 闪回：远处人群喊声 | 低频噪声 + 三个无词共振峰，缓慢起伏 |
| `flash-mud.mp3` | 闪回：脸砸进泥里 | 72Hz 闷响 + 低通泥浆摩擦 |
| `flash-rain.mp3` | 闪回：雨（循环） | 1.2–6.2kHz 带通噪声 + 慢速阵雨包络 |
| `flash-breath.mp3` | 闪回：她自己的呼吸 | 380–2.2kHz 气流噪声 + 三次呼吸包络 |
| `flash-wood.mp3` | 闪回：木头受力（循环） | 82/124Hz 低频吱呀 + 高频木屑摩擦，随进度升调 |
| `flash-crack.mp3` | 闪回：66% 木头炸裂 | 1.4kHz 干裂噪声 + 58Hz 低频冲击 |
| `flash-armor.mp3` | 闪回：铁甲摩擦 | 1.8kHz 摩擦 + 三个金属分音 + 88Hz 落座 |
| `flash-hammer.mp3` | 闪回：锤子闷响 | 62Hz 冲击 + 320Hz 闷噪声 |
| `flash-tinnitus.mp3` | 闪回：5.8kHz 耳鸣 | 5800/5812Hz 双正弦，6 秒缓慢收尾 |
| `flash-heart.mp3` | 闪回：三下心跳 | 60Hz 三下，间隔 0.9 秒，逐下减弱 |

## 三、编码规格

- 音效：单声道 / 44100Hz / 96kbps MP3
- BGM：立体声 / 44100Hz，正式 `bgm-cathedral` 为 80kbps MP3；长音频只截取需要的一段并加淡入淡出（截取参数见 `tools/fetch_audio.ps1` 的 `$trims`）
- 候选 BGM：44.1kHz 立体声 96kbps MP3，响度归一到约 -20 LUFS，方便 A/B 对比；正式包只带 80kbps 的 `bgm-cathedral`
- 主目录约 3.5MB（42 个 MP3，含 10 个闪回音效）；`candidates/` 三首约 4.1MB（`bgm-cathedral` 为 80kbps）

## 四、重新获取

```powershell
powershell -ExecutionPolicy Bypass -File tools/fetch_audio.ps1   # 下载 + 截取 + 转码
python tools/gen_sfx.py                                          # 重新合成全部合成音效
python tools/gen_sfx.py wind wind-2 wind-3                       # 只重做风声
python tools/gen_sfx.py brass-tick brass-lock brass-ring         # 只重做铜件音
python tools/gen_sfx.py bead-set                                # 只重做拼豆落座声
python tools/gen_sfx.py blade-draw blade-stab                   # 只重做拔剑与闷响
python tools/gen_sfx.py alarm                                   # 只重做手机闹钟
python tools/fetch_bgm_candidates.py                            # 重新下载三首 BGM 候选并试听转码
```
