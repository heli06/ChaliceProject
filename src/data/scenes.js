/**
 * 场景与光点
 * 坐标 x/y 为相对底图的百分比（0~100），底图与舞台同为 16:9，因此可直接落位。
 * 每个光点：{ id, x, y, label, tone, when, onClick(ctx) }
 *   when   —— 返回 false 时光点不渲染（默认渲染）
 *   onClick—— 拿到上下文 ctx（见 main.js），做判定与演出
 */
import { clueOf, brenkName } from './clues.js';
import { playTentBriefing, resumeAfterAstrolabe } from '../ui/tentScene.js';
import { FLAG } from '../core/flags.js';
import { QUEST } from './quests.js';

/* 外帐包裹里的八件东西；全部点过一遍之后，光点转白 */
const PARCEL_IDS = ['flail', 'beads', 'iou', 'alchemy-kit-partial', 'ledger', 'part-1', 'part-2', 'touchstone'];
const parcelSeen = (s, id) => !!s.flags[`parcelSeen-${id}`]
  || s.items.includes(id)
  || s.clues.includes(id)
  || ((id === 'part-1' || id === 'part-2') && s.items.includes('astrolabe'))
  || (id === 'touchstone' && s.items.includes('touchstone-marked'));
const parcelAllSeen = (s) => PARCEL_IDS.every(id => parcelSeen(s, id));

export const SCENES = {
  /* ================= 内帐 ================= */
  inner: {
    name: '内帐',
    bg: 'assets/bg/inner-tent.webp',
    bgFallback: 'assets/bg/inner-tent.jpg',
    lit: (s) => !!s.flags.candleLit,
    edge: {
      right: {
        label: '掀开帘子去外帐',
        onClick(ctx) {
          if (!ctx.flag(FLAG.candleLit)) {
            ctx.toast('外面很暗，先点燃蜡烛吧。点击油灯，点燃蜡烛。', 'warn');
            ctx.play('denied');
            return;
          }
          ctx.done('q-outer');
          ctx.done('q-check-clue');
          ctx.go('outer');
        }
      }
    },
    hotspots: [
      {
        id: 'mirror', x: 21.9, y: 58.1, label: '铜镜', tone: 'clue',
        onClick(ctx) {
          ctx.play('page-turn');
          ctx.openShot('assets/portrait/mirror.webp', '铜镜里是一张陌生的脸');
          if (!ctx.flag(FLAG.mirrorSeen)) {
            ctx.setFlag(FLAG.mirrorSeen);
            ctx.toast('镜子里是个瘦削的姑娘，眼白发灰。这不是我的脸。');
          }
        }
      },
      {
        id: 'note', x: 27.8, y: 65.8, label: '纸条', tone: 'clue',
        // 便条收进线索栏后，床边就不用再留一个光点了
        when: (s) => !s.clues.includes('note'),
        onClick(ctx) {
          ctx.openDoc('note-jet');
        }
      },
      {
        id: 'soup', x: 34.4, y: 61.5, label: '药汤',
        when: (s) => !s.flags.soupDrunk,
        onClick(ctx) {
          if (ctx.flag(FLAG.soupDrunk)) {
            ctx.toast('碗已经见底了。');
            return;
          }
          ctx.play('pick-up');
          ctx.setFlag(FLAG.soupDrunk);
          ctx.giveItems(['bowl'], {
            note: '药汤又苦又涩，一股铁锈味。喉咙烧得发烫，可四肢总算能动了。'
          });
          ctx.done('q-wake');
          ctx.quest('q-parcel', '身上有劲了。看看床边那个包裹。');
        }
      },
      {
        id: 'parcel', x: 52.4, y: 69.7, label: '床边的包裹',
        when: (s) => !s.flags.parcelTaken,
        onClick(ctx) {
          if (!ctx.flag(FLAG.soupDrunk)) {
            ctx.toast('浑身像散了架，够不到床边那个包裹。', 'warn');
            ctx.play('denied');
            return;
          }
          if (ctx.flag(FLAG.parcelTaken)) {
            ctx.toast('包裹已经翻空了。');
            return;
          }
          ctx.play('paper-crush');
          ctx.setFlag(FLAG.parcelTaken);
          /* 本子只做线索：同一件东西不在道具栏占两份 */
          ctx.acquire({
            items: ['candle', 'cheese', 'tablet'],
            clues: ['kaya-diary'],
            note: '包裹里有一截蜡烛、半块干酪、一块冰凉的黑色石板，还有一本牛皮包边的草纸本子。',
            announce: false
          });
          ctx.done('q-parcel');
          ctx.quest('q-cheese', '吃一口干酪。道具背包 → 半块干酪 → 食用。别多吃。');
          ctx.pulseDock('items');
        }
      },
      {
        id: 'lamp', x: 30.3, y: 55.6, label: '油灯',
        when: (s) => !s.flags.candleLit,
        onItem(ctx, id) {
          if (id !== 'candle') return false;
          if (ctx.flag(FLAG.candleLit)) return '油灯已经点着了。';
          if (!ctx.has('candle')) return '手里没有能凑过去引火的东西。';
          ctx.play('fire-ignite');
          ctx.removeItem('candle');
          ctx.giveItems(['lit-candle'], {
            note: '你把烛芯凑进油灯的火里，等蜡油化开，火苗才立住。帐子里的暗处一点点退开了。'
          });
          ctx.setFlag(FLAG.candleLit);
          ctx.done('q-cheese');   // 玩家选择先点蜡烛：清掉干酪教学，避免留下僵尸任务
          ctx.done('q-candle');
          ctx.done('q-check-clue'); // 直接点蜡烛出去，就不再催着看日记
          ctx.quest('q-outer', '掀开帘子，去外帐看看。');
          ctx.holdItem('lit-candle');
          return true;
        },
        onClick(ctx) {
          if (ctx.flag(FLAG.candleLit)) {
            ctx.toast('灯芯烧得正稳，帐子里亮堂多了。');
            return;
          }
          if (ctx.state.selected) {
            const result = this.onItem(ctx, ctx.state.selected);
            if (result === true) return;
            ctx.toast(typeof result === 'string' ? result : '这个东西对油灯没有用。', 'warn');
            ctx.play('denied');
            return;
          }
          ctx.openItemPicker(this);
        }
      }
    ]
  },

  /* ================= 外帐 ================= */
  outer: {
    name: '外帐',
    bg: 'assets/bg/outer-tent.webp',
    bgFallback: 'assets/bg/outer-tent.jpg',
    lit: (s) => !!s.flags.outerLit,
    edge: {
      left: { label: '回到内帐', onClick(ctx) { ctx.go('inner'); } },
      right: {
        // 杰特走后才叫"出去参加圣餐礼"
        label: (s) => (s.flags.jettLeft ? '出去参加圣餐礼' : '走出营帐'),
        onClick(ctx) {
          const missing = [];
          if (!ctx.state.clues.includes('peace-letter')) missing.push('和谈信');
          if (!ctx.state.clues.includes('rescue-letter')) missing.push('求援信');
          if (!ctx.flag(FLAG.goldVerified)) missing.push('验金');

          // 星盘还没拼出来：放回外帐找零件，拼好后从这里续上
          if (!ctx.flag(FLAG.timeRead)) {
            if (ctx.flag(FLAG.awaitingAstrolabe)) {
              if (ctx.has('astrolabe')) playTentBriefing(ctx, { from: 'final' });
              else ctx.toast('星盘还没拼出来。零件在布热涅克的包裹里。', 'warn', 3400);
              return;
            }
            const enter = () => playTentBriefing(ctx);
            if (missing.length) {
              ctx.confirm('你还没完全了解当前情况，确定要出去吗？', {
                title: '离开营帐？',
                yes: '出去',
                no: '再等等',
                onYes: enter
              });
            } else {
              enter();
            }
            return;
          }

          // 星盘读完、夜课还没说完就退出（比如刷新）：把杰特补回来，别让出口变成死键
          if (!ctx.flag(FLAG.jettLeft)) {
            ctx.beginCutscene();
            resumeAfterAstrolabe(ctx);
            return;
          }

          const leave = () => ctx.blackout('你掀开帘子，走进营门外的夜色……', {
            after: () => ctx.go('outside')
          });
          const dream = () => ctx.ending({ id: 'dream' });

          // 参加圣餐礼一律先确认；缺内容时确认后不是出门，而是「残夜一梦」
          ctx.confirm(
            missing.length ? '还没有完成对该区域的探索，是否外出？' : '现在去参加圣餐礼？',
            {
              title: '参加圣餐礼？',
              yes: '出去',
              no: '再等等',
              onYes: missing.length ? dream : leave
            }
          );
        }
      }
    },
    hotspots: [
      {
        id: 'banner', x: 18.5, y: 33.7, label: '圣杯旗', tone: 'clue',
        // 外帐点灯前几乎全黑，只留烛台一个可交互点
        when: (s) => !!s.flags.outerLit,
        onClick(ctx) {
          ctx.play('page-turn');
          ctx.openShot('assets/puzzle/chalice-banner.webp', '红的底，金的杯，铁砧似的黑座子');
        }
      },
      {
        id: 'candlestick', x: 53.2, y: 52.6, label: '烛台',
        // 密信一已经显形，烛台的事就算办完了，光点转白
        tone: (s) => (s.flags.cipher1Revealed || s.clues.includes('peace-letter') ? 'done' : 'prop'),
        onItem(ctx, id) {
          /* 选中带焦痕的信凑近烛火：火一燎，字缝里的字才浮出来 */
          if (id === 'cipher-1') {
            if (!ctx.flag(FLAG.outerLit)) return '蜡烛还没点上，凑过去也看不清。';
            const revealed = ctx.flag(FLAG.cipher1Revealed) || ctx.state.clues.includes('peace-letter');
            if (revealed) return '缝里的字已经显出来了，翻出密信一就能看到。';
            ctx.play('fire-ignite');
            ctx.setFlag(FLAG.cipher1Revealed);
            ctx.setFlag(FLAG.cipher1Fresh);
            ctx.addClues(['peace-letter'], {
              note: '火光贴着纸面一晃，字缝里浮出成行的字。'
            });
            ctx.pulseDock('clues');
            ctx.clearSelected();
            ctx.openDoc('cipher-1');
            return true;
          }
          /* 石板：凑近烛火烤很久，依然冰凉 */
          if (id === 'tablet') {
            if (!ctx.flag(FLAG.outerLit)) return '蜡烛还没点上，凑过去也烤不着。';
            ctx.play('fire-ignite', { volume: 0.5 });
            ctx.tabletProbe('Candle');
            ctx.toast('你烤了许久，但这块石板依然冰冰凉凉，仿佛它能吸收无穷的热量。', 'info', 4800);
            ctx.clearSelected();
            return true;
          }
          /* 密信二：烧文件彩蛋，第 3 次连信一起烧掉 */
          if (id === 'cipher-2') {
            if (!ctx.flag(FLAG.outerLit)) return '蜡烛还没点上，凑过去也烧不着。';
            const n = (Number(ctx.state.flags.burnCount) || 0) + 1;
            if (n < 3) {
              ctx.setFlag(FLAG.burnCount, n);
              ctx.play('fire-ignite', { volume: 0.45 });
              ctx.toast(n === 1
                ? '虽然有些文件是这么解密的，但这份不是。'
                : '真的不建议你这么做。', 'warn', 3800);
              ctx.clearSelected();
              return true;
            }
            ctx.setFlag(FLAG.burnCount, 0);
            ctx.removeItem('cipher-2');
            ctx.clearSelected();
            ctx.ending({
              id: 'burn',
              onReturn: () => {
                ctx.setFlag(FLAG.burnCount, 0);
                // 「回到过去」要把信一起带回来：没有密信二就做不出求援信，真结局会被锁死
                ctx.acquire({
                  items: ['cipher-2'],
                  note: '回到过去：那封带焦痕的信还压在桌上。',
                  announce: false
                });
              }
            });
            return true;
          }
          if (id === 'lit-candle') {
            if (ctx.flag(FLAG.outerLit)) return '烛火已经照亮了整个营帐。';
            ctx.play('fire-ignite');
            ctx.removeItem('lit-candle');
            ctx.setFlag(FLAG.outerLit);
            ctx.done('q-search');
            ctx.clearSelected();
            ctx.toast('蜡烛稳稳立在烛台上。外帐亮了起来。', 'info', 3000);
            return true;
          }
          return false;
        },
        onClick(ctx) {
          if (ctx.state.selected) {
            const result = this.onItem(ctx, ctx.state.selected);
            if (result === true) return;
            ctx.toast(typeof result === 'string' ? result : '这个东西对烛台没有用。', 'warn');
            ctx.play('denied');
            return;
          }
          ctx.openItemPicker(this);
        }
      },
      {
        id: 'papers', x: 45.8, y: 64.1, label: '乱糟糟的文件',
        when: (s) => !!s.flags.outerLit && !s.flags.papersTaken,
        onClick(ctx) {
          if (!ctx.flag(FLAG.outerLit)) {
            ctx.toast('光线太暗，桌上的字看不清。得先弄个亮。', 'warn');
            ctx.play('denied');
            return;
          }
          ctx.play('paper-crush');
          ctx.setFlag(FLAG.papersTaken);
          const ids = ['jet-diary', 'open-letter', 'white-terms', 'punitive-order', 'wanted'];
          ctx.addClues(ids, { announce: false });
          ctx.pulseDock('clues');
          ctx.toast(`已收入线索：${ids.map(id => clueOf(id).name).join('、')}`, 'info', 4600);
        }
      },
      {
        id: 'bench-parcel', x: 43.5, y: 85.5,
        label: (s) => brenkName(s, '包裹'),
        // 包里的东西全点过一遍，光点转白
        tone: (s) => (parcelAllSeen(s) ? 'done' : 'prop'),
        when: (s) => !!s.flags.outerLit,
        onClick(ctx) {
          if (!ctx.flag(FLAG.outerLit)) {
            ctx.toast('光线太暗，看不清包裹里的东西。', 'warn');
            ctx.play('denied');
            return;
          }
          const has = (id) => ctx.has(id) || ctx.state.clues.includes(id);
          let beadsSeen = false;
          ctx.openInspect({
            title: brenkName(ctx.state, '包裹'),
            hint: '一个鼓鼓囊囊的皮口袋，绳结打得很死。包裹上有血迹，像是从里面渗透出来的。',
            tip: '拿起来的会收进道具栏，能读的收进线索。',
            items: [
              // 连枷收进道具栏后就从包裹里消失，不再显示「已收下」
              ...(has('flail') ? [] : [{ id: 'flail', label: '断掉的连枷', icon: 'flail', removeOnTake: true }]),
              { id: 'beads', label: '木念珠', icon: 'beads', taken: has('beads') },
              { id: 'iou', label: '一张折起来的欠条', icon: 'note', taken: has('iou') },
              // 拼成完整工具箱之后，包裹里那只就算收过了，别再让它变成可点的空壳
              { id: 'alchemy-kit-partial', label: '炼金工具箱', icon: 'kit', taken: has('alchemy-kit-partial') || has('alchemy-kit') },
              { id: 'ledger', label: brenkName(ctx.state, '账本'), icon: 'note', taken: has('ledger') },
              { id: 'part-1', label: '奇怪的零件一', icon: 'parts', taken: has('part-1') || ctx.has('astrolabe') },
              { id: 'part-2', label: '奇怪的零件二', icon: 'astrolabe', taken: has('part-2') || ctx.has('astrolabe') },
              { id: 'touchstone', label: '试金石', icon: 'touchstone', taken: ctx.has('touchstone') || ctx.has('touchstone-marked') }
            ],
            // 看过木念珠、合上包裹之后，那段回忆才浮上来
            onClose() {
              if (beadsSeen) ctx.monologue('beads');
            },
            onPick(it) {
              // 记下"点过这件东西"，八件齐了光点转白
              ctx.setFlag(`parcelSeen-${it.id}`);
              if (it.id === 'beads') beadsSeen = true;
              switch (it.id) {
                /* 连枷 / 木念珠只做查看：包里的旧物，看完留在原处（文案直接铺在框里，不弹 toast） */
                case 'flail':
                  ctx.giveItems(['flail']);
                  ctx.play('paper-crush', { volume: 0.5 });
                  return '木柄劈裂，铁刺和断链上结满了黑褐色的干血痂，一股血腥与生铁锈味。';
                case 'beads':
                  ctx.play('paper-crush', { volume: 0.5 });
                  return '原本的木色已被黑红的干血彻底覆盖，珠子表面结着粗糙的血壳。';
                case 'iou':
                  ctx.addClues(['iou'], { note: '欠条收进线索了。', announce: false });
                  ctx.pulseDock('clues');
                  break;
                case 'alchemy-kit-partial':
                  // 兜底：就算行状态没刷新，也不该凭空再发一只没用的半套
                  if (ctx.has('alchemy-kit')) {
                    ctx.toast('这套工具箱已经拼完整了，包裹里只剩个空壳。', 'info', 3000);
                    break;
                  }
                  ctx.acquire({
                    items: ['alchemy-kit-partial'],
                    note: '套装收进道具栏。石杵、药瓶、收集瓶，一件件归了位。',
                    announce: false
                  });
                  break;
                case 'ledger':
                  ctx.addClues(['ledger'], { note: '账本收进线索了。里头的字得慢慢看。', announce: false });
                  ctx.pulseDock('clues');
                  break;
                case 'part-1':
                case 'part-2':
                  ctx.giveItems([it.id], {
                    note: ctx.has('part-1') && ctx.has('part-2') && !ctx.has('astrolabe')
                      ? '两个零件都齐了——也许能拼在一起？'
                      : '零件收进道具栏了。两个奇怪的零件……或许能拼在一起？',
                    announce: false
                  });
                  // 两个零件都到手、还没拼：
                  //  - 杰特还没开口 → 早期的“试试拼起来”
                  //  - 杰特已经在等 → 把他的“去包裹找”改成“在工作台拼起来”
                  if (ctx.has('part-1') && ctx.has('part-2') && !ctx.has('astrolabe')) {
                    if (ctx.flag(FLAG.awaitingAstrolabe)) {
                      ctx.done(QUEST.parts.id);
                      ctx.quest(QUEST.partsBoth.id, QUEST.partsBoth.text);
                    } else {
                      ctx.quest(QUEST.tryParts.id, QUEST.tryParts.text);
                    }
                  }
                  break;
                case 'touchstone':
                  ctx.giveItems(['touchstone'], {
                    note: '试金石收进道具栏了。一块黑色细石，边角磨得很圆。',
                    announce: false
                  });
                  break;
              }
            }
          });
        }
      },
      {
        id: 'safe', x: 86.1, y: 53.4, label: '包铁皮的橡木箱',
        when: (s) => !!s.flags.outerLit,
        itemMode: 'choice',
        // 开过之后光点转白
        tone: (s) => (s.flags.safeOpen ? 'done' : 'prop'),
        onItem(ctx, id) {
          // 拿着断连枷去砸箱子：不是拼豆，是一记把自己送走的蛮力
          if (id !== 'flail') return false;
          ctx.confirm('你的身体现在还很虚弱，确定要这样做吗？', {
            title: '用连枷砸开箱子？',
            yes: '砸',
            no: '算了',
            onYes: () => ctx.ending({ id: 'flail' })
          });
          return true;
        },
        onClick(ctx) {
          const held = ctx.state.selected;
          const openBox = () => {
            // 开过也能再玩：只是不再重复发东西
            ctx.play('page-turn');
            ctx.openLock({
              completed: ctx.flag(FLAG.safeOpen),
              tries: ctx.state.flags.safeTries || 0,
              onFail(tries) { ctx.setFlag(FLAG.safeTries, tries); },
              onSolved({ skipped = false } = {}) {
                if (ctx.flag(FLAG.safeOpen)) return;
                ctx.setFlag(FLAG.safeOpen);
                ctx.acquire({
                  items: ['cipher-1', 'cipher-2', 'gold-coin'],
                  note: '「咔哒」一声，箱盖弹开了。里面是两封信，和一袋金币。',
                  announce: false
                });
                if (!skipped) ctx.unlockAchievement('lock');
                ctx.quest('q-decrypt', '解读两封密信，并验证金币真伪');
              }
            });
          };
          const useItem = () => {
            if (held) {
              const result = this.onItem(ctx, held);
              if (result === true) return;
              ctx.toast(typeof result === 'string' ? result : '这个东西对箱子没有用。', 'warn');
              ctx.play('denied');
              return;
            }
            ctx.openItemPicker(this);
          };
          ctx.confirm('你想直接开箱，还是先使用一件道具？', {
            title: '包铁皮的橡木箱',
            yes: '开箱',
            no: '使用道具',
            onYes: openBox,
            onNo: useItem
          });
        }
      }
    ]
  },

  /* ================= 营门外（第二幕：过场） ================= */
  outside: {
    name: '营门外',
    bg: 'assets/bg/communion.webp',
    bgFallback: 'assets/bg/communion.jpg',
    lit: () => true,
    // 第二幕是纯过场：进场景自动演到圣餐礼，没有可点的光点，也没有回头路
    hotspots: []
  }
};

export const sceneOf = (id) => SCENES[id] || SCENES.inner;
