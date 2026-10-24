/**
 * 场景与光点
 * 坐标 x/y 为相对底图的百分比（0~100），底图与舞台同为 16:9，因此可直接落位。
 * 每个光点：{ id, x, y, label, tone, when, onClick(ctx) }
 *   when   —— 返回 false 时光点不渲染（默认渲染）
 *   onClick—— 拿到上下文 ctx（见 main.js），做判定与演出
 */
import { clueOf } from './clues.js';

export const SCENES = {
  /* ================= 内帐 ================= */
  inner: {
    name: '内帐',
    bg: 'assets/bg/inner-tent.jpg',
    lit: (s) => !!s.flags.candleLit,
    edge: {
      right: {
        label: '掀开帘子去外帐',
        onClick(ctx) {
          if (!ctx.flag('candleLit')) {
            ctx.toast('先点燃蜡烛吧。先点击蜡烛选中，再点击油灯即可。', 'warn');
            ctx.play('denied');
            return;
          }
          if (!ctx.flag('diaryRead') || !ctx.flag('parcelTaken')) {
            ctx.toast('先探索一下这个房间吧。', 'warn');
            ctx.play('denied');
            return;
          }
          ctx.done('q-diary');
          ctx.done('q-candle');
          ctx.go('outer');
        }
      }
    },
    hotspots: [
      {
        id: 'mirror', x: 21.9, y: 58.1, label: '铜镜', tone: 'clue',
        onClick(ctx) {
          ctx.play('page-turn');
          ctx.openShot('assets/portrait/mirror.jpg', '铜镜里是一张陌生的脸');
          if (!ctx.flag('mirrorSeen')) {
            ctx.setFlag('mirrorSeen');
            ctx.toast('镜子里是个瘦削的姑娘，眼白发灰。这不是我的脸。');
          }
        }
      },
      {
        id: 'note', x: 27.8, y: 65.8, label: '纸条', tone: 'clue',
        onClick(ctx) {
          ctx.openDoc('note-jet');
        }
      },
      {
        id: 'soup', x: 34.4, y: 61.5, label: '药汤',
        when: (s) => !s.flags.soupDrunk,
        onClick(ctx) {
          if (ctx.flag('soupDrunk')) {
            ctx.toast('碗已经见底了。');
            return;
          }
          ctx.play('pick-up');
          ctx.setFlag('soupDrunk');
          ctx.giveItems(['bowl']);
          ctx.done('q-wake');
          ctx.quest('q-parcel', '身上有劲了。看看床边那个包裹。');
          ctx.toast('药汤又苦又涩，一股铁锈味。喉咙烧得发烫，可四肢总算能动了。', 'info', 3400);
        }
      },
      {
        id: 'parcel', x: 52.4, y: 69.7, label: '床边的包裹',
        when: (s) => !s.flags.parcelTaken,
        onClick(ctx) {
          if (!ctx.flag('soupDrunk')) {
            ctx.toast('浑身像散了架，够不到床边那个包裹。', 'warn');
            ctx.play('denied');
            return;
          }
          if (ctx.flag('parcelTaken')) {
            ctx.toast('包裹已经翻空了。');
            return;
          }
          ctx.play('paper-crush');
          ctx.setFlag('parcelTaken');
          ctx.giveItems(['candle', 'cheese', 'tablet', 'diary']);
          ctx.done('q-parcel');
          ctx.quest('q-diary', '看看新获得的道具吧。');
          ctx.toast('包裹里有一截蜡烛、半块干酪、一块冰凉的黑色石板，还有一本牛皮包边的草纸本子。', 'info', 4200);
        }
      },
      {
        id: 'lamp', x: 30.3, y: 55.6, label: '油灯',
        when: (s) => !s.flags.candleLit,
        onClick(ctx) {
          if (ctx.flag('candleLit')) {
            ctx.toast('灯芯烧得正稳，帐子里亮堂多了。');
            return;
          }
          if (!ctx.has('candle')) {
            ctx.toast('油灯还亮着，火苗压得很低，在铜罩里轻轻发抖。可惜手里没有能凑过去引火的东西。', 'warn', 3600);
            ctx.play('denied');
            return;
          }
          if (ctx.state.selected !== 'candle') {
            ctx.toast('凑近油灯，借它的火点蜡烛：先点蜡烛选中，再点油灯。', 'warn');
            ctx.play('denied');
            return;
          }
          ctx.play('fire-ignite');
          ctx.removeItem('candle');
          ctx.giveItems(['lit-candle']);
          ctx.setFlag('candleLit');
          ctx.done('q-candle');
          ctx.quest('q-outer', '掀开帘子，去外帐看看。');
          ctx.toast('你把烛芯凑进油灯的火里，等蜡油化开，火苗才立住。帐子里的暗处一点点退开了。', 'info', 3600);
        }
      }
    ]
  },

  /* ================= 外帐 ================= */
  outer: {
    name: '外帐',
    bg: 'assets/bg/outer-tent.jpg',
    lit: (s) => !!s.flags.outerLit,
    edge: {
      left: { label: '回到内帐', onClick(ctx) { ctx.go('inner'); } },
      right: {
        label: '走出营帐',
        onClick(ctx) {
          ctx.toast('前面的区域，以后再来探索吧。', 'warn');
          ctx.play('denied');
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
          ctx.openShot('assets/puzzle/chalice-banner.jpg', '红的底，金的杯，铁砧似的黑座子');
        }
      },
      {
        id: 'candlestick', x: 53.2, y: 52.6, label: '烛台',
        onClick(ctx) {
          if (ctx.flag('outerLit')) {
            ctx.toast('烛火把整张地图照得发亮。');
            return;
          }
          if (ctx.state.selected !== 'lit-candle') {
            ctx.toast(ctx.has('lit-candle')
              ? '先点击「燃烧的蜡烛」选中，再点烛台。'
              : '烛台上只剩一滩凝固的蜡油。需要一根点燃的蜡烛。', 'warn');
            ctx.play('denied');
            return;
          }
          ctx.play('fire-ignite');
          ctx.removeItem('lit-candle');
          ctx.setFlag('outerLit');
          ctx.done('q-search');
          ctx.toast('蜡烛稳稳立在烛台上。外帐亮了起来。', 'info', 3000);
        }
      },
      {
        id: 'papers', x: 45.8, y: 64.1, label: '乱糟糟的文件',
        when: (s) => !!s.flags.outerLit && !s.flags.papersTaken,
        onClick(ctx) {
          if (!ctx.flag('outerLit')) {
            ctx.toast('光线太暗，桌上的字看不清。得先弄个亮。', 'warn');
            ctx.play('denied');
            return;
          }
          ctx.play('paper-crush');
          ctx.setFlag('papersTaken');
          const ids = ['jet-diary', 'open-letter', 'white-terms', 'punitive-order', 'wanted'];
          ctx.addClues(ids);
          ctx.pulseDock('clues');
          ctx.toast(`已收入线索：${ids.map(id => clueOf(id).name).join('、')}`, 'info', 4600);
        }
      },
      {
        id: 'bench-parcel', x: 43.5, y: 85.5, label: '长凳上的包裹',
        when: (s) => !!s.flags.outerLit,
        onClick(ctx) {
          ctx.toast('（下一阶段开放）布热涅克的东西，绳结打得很死。', 'info');
        }
      },
      {
        id: 'safe', x: 86.1, y: 53.4, label: '包铁皮的橡木箱',
        when: (s) => !!s.flags.outerLit,
        onClick(ctx) {
          ctx.toast('箱子有半人高，四角包着铁皮。锁孔周围插着几根染色的铁棍……（阶段四开放）', 'info', 3800);
        }
      }
    ]
  }
};

export const sceneOf = (id) => SCENES[id] || SCENES.inner;
