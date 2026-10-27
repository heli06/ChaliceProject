/**
 * 阶段七 · 第一幕：外帐的指令
 *
 *   出帐 → 杰特掀帘进来（BGM 淡出，只剩风）→ 问身体
 *   → 布热涅克、金币、下一步行动三问（按玩家探索到的内容分支）
 *   → 看星盘（没有星盘就回外帐找零件拼）
 *   → 夜课 → 杰特离开 → 留在外帐自由探索 → 自己出去参加圣餐礼
 *
 * 第三问选「向惩戒军投诚」进坏结局「附身的异端」，「回到过去」回第三问。
 *
 * 对白用 parley；选项浮在框上方，鼠标点或键盘 1-3。
 */
import { FLAG } from '../core/flags.js';
import { QUEST } from '../data/quests.js';

const BOTH_LETTERS = (ctx) => {
  const clues = ctx.state.clues;
  return clues.includes('peace-letter') && clues.includes('rescue-letter');
};

const NODES = {
  /* 进帐 → 第一问 */
  intro: {
    lines: [
      { text: '帘子被掀开，杰特走了进来。' },
      { who: '杰特', text: '醒了？身体还好吗？' },
      { who: '你', text: '还好。' },
      { text: '杰特扫视了一圈营帐。' },
      {
        who: '杰特',
        text: '看来我们的小机灵鬼卡娅精力充沛，醒来就闲不住，把我的营帐给翻了个底朝天。'
      },
      { who: '杰特', text: '那么，有什么想和我说的？' },
      { who: '卡娅', text: '布热涅克大叔……' }
    ],
    choices: [
      { text: '他是去白石城出差了吗？', next: 'q1a' },
      { text: '他当逃兵了？', next: 'q1b' },
      { text: '他牺牲了？', next: 'q1c' }
    ]
  },

  q1a: {
    lines: [
      { who: '杰特', text: '……' },
      { who: '杰特', text: '我倒真希望他是去出差了，省得我还要进城去见那些老爷。' }
    ],
    wrong: true,
    next: 'coin'
  },
  q1b: {
    lines: [
      { who: '杰特', text: '……' },
      { who: '杰特', text: '呵，要是让他听到，不得从棺材里爬出来狠狠踢你的屁股。' }
    ],
    wrong: true,
    next: 'coin'
  },
  q1c: {
    lines: [
      { who: '杰特', text: '……' },
      { who: '杰特', text: '对，死了。被长矛捅穿了脖子，一瞬间的事，没受什么罪。' }
    ],
    next: 'coin'
  },

  /* 遗产与金币 → 第二问（没开箱子 / 没验金 / 验过金，三种走法） */
  coin: {
    lines: (ctx) => {
      if (!ctx.flag(FLAG.safeOpen)) {
        return [
          { who: '杰特', text: '他的东西等会儿你帮忙收拾下。有用的就留下来吧。' },
          { who: '杰特', text: '看来你没开我的箱子……但其实也没什么不能给你看的。自己开锁看看吧，对了解当前形势有好处。' }
        ];
      }
      return [
        { who: '杰特', text: '他的东西等会儿你帮忙收拾下。有用的就留下来吧。' },
        { who: '杰特', text: '连我的保险箱都开了。那袋金币呢？' },
        { who: '卡娅', text: '那袋金币是……' }
      ];
    },
    choices: (ctx) => {
      if (!ctx.flag(FLAG.safeOpen)) return null;
      if (!ctx.flag(FLAG.goldVerified)) {
        return [{ text: '不知道是真的假的。', next: 'q2unknown' }];
      }
      return [
        { text: '真的。', next: 'q2a' },
        { text: '假的。', next: 'q2b' }
      ];
    },
    // 没开箱 = 这轮问不到金币，不算全对
    wrong: (ctx) => !ctx.flag(FLAG.safeOpen),
    next: 'plan'
  },

  q2a: {
    lines: [
      { who: '杰特', text: '哼。我宁可相信教皇拉的屎是香的，也不相信圣杯派给我的金币是真的。' }
    ],
    wrong: true,
    next: 'plan'
  },
  q2b: {
    lines: [
      { who: '杰特', text: '废话。那帮吸血鬼，什么时候肯把真金子发到我们手里？' },
      { who: '卡娅', text: '那你还把它锁保险箱里？' },
      { who: '杰特', text: '因为总能找到蠢货以为它是真的。' },
      { text: '杰特随手捡了一枚金币，扔了过来。' },
      { who: '杰特', text: '它归你了，等我们进白石城，你自己想办法把它花掉。' }
    ],
    next: 'plan'
  },
  q2unknown: {
    lines: [
      { who: '杰特', text: '不知道就去验一下。布热涅克的炼金道具也归你了，去研究研究。' }
    ],
    wrong: true,
    next: 'plan'
  },

  /* 下一步行动 → 第三问（两封信都在才放开 A/B） */
  plan: {
    lines: [
      { who: '卡娅', text: '关于接下来的行动……' }
    ],
    choices: (ctx) => {
      if (!BOTH_LETTERS(ctx)) {
        return [{ text: '我还不知道下一步行动是什么。', next: 'q3unknown' }];
      }
      return [
        { text: '圣杯派的老爷们已控制全城，进城太危险了。', next: 'q3a' },
        { text: '得赶紧进城控制局势，不给圣杯派投降的机会。', next: 'q3b' },
        { text: '不如向惩戒军投诚吧，真理之主会宽恕我们的。', next: 'q3c' }
      ];
    }
  },

  q3a: {
    lines: [
      { who: '杰特', text: '你想在烂泥地里过一辈子吗？而且你也太小看我们城里的弟兄了。' },
      { who: '杰特', text: '我告诉你，要是去晚了，真让圣杯派献了城，那我们就真危险了。' }
    ],
    wrong: true,
    next: 'final'
  },
  q3b: {
    lines: [
      { who: '杰特', text: '看来小丫头也能看得懂当前局势了。' },
      { who: '杰特', text: '不错，我们要尽快进城。军队需要补给和修整，我们也需要坚墙来面对皇帝的惩戒军。' }
    ],
    next: 'final'
  },
  q3unknown: {
    lines: [
      { who: '杰特', text: '我还以为你翻完了文件就什么都知道了。果然还只是个小兔崽子。' }
    ],
    wrong: true,
    next: 'final'
  },

  /* 选错：坏结局 */
  q3c: {
    lines: [
      { text: '杰特的动作猛地僵住。独眼死死盯着你，像在看一个怪物。营帐里安静得可怕。' },
      { who: '杰特', text: '……你说什么？' },
      { text: '你这才意识到自己刚才说了什么，刚想解释。' },
      { text: '杰特拔出一半的剑，咬牙切齿。' },
      { who: '杰特', text: '向惩戒军投诚？宽恕？布热涅克被他们杀了，你的故乡也被他们烧成灰，你现在跟我说要向他们下跪？' },
      { text: '他彻底拔出剑，剑尖指着你。' },
      { who: '杰特', text: '你不是卡娅。那个拿把破锤子去砸重骑兵的丫头，就算死，也绝不会说出这种软骨头的话。' },
      { who: '杰特', text: '既然你被魔鬼附身了，老子就亲手送你一程。' }
    ],
    wrong: true,
    done(ctx) {
      ctx.badEnd({
        onReturn: () => playTentBriefing(ctx, { from: 'plan' })
      });
    }
  },

  /* 收束：看星盘；没有星盘就回外帐 */
  final: {
    lines: [
      { text: '杰特抬头看了一眼夜空。' },
      { who: '杰特', text: '现在差不多要开始行动了。' },
      {
        who: '杰特',
        text: '我得知道确切的时间。我这只独眼是越来越不中用了。丫头，帮我个忙，看看星盘，确认现在的时辰。我记得布热涅克的包裹里有一个。'
      }
    ],
    done(ctx) {
      ctx.setFlag(FLAG.astrolabeAsked);
      // 杰特刚提到「布热涅克的包裹」，账本/包裹从此改口
      ctx.setFlag(FLAG.knowsBrenk);
      if (ctx.flag(FLAG.jettPerfect)) ctx.unlockAchievement('jett');
      ctx.portrait(null);

      // 杰特这边一开口，早期“尝试拼装”的提示就让位给正式的拼装/读盘任务
      ctx.done(QUEST.tryParts.id);

      if (!ctx.has('astrolabe')) {
        // 不补台词：上一句已经点明包裹里有；回外帐自己找零件拼
        ctx.setFlag(FLAG.awaitingAstrolabe);
        const both = ctx.has('part-1') && ctx.has('part-2');
        const q = both ? QUEST.partsBoth : QUEST.parts;
        ctx.quest(q.id, q.text);
        ctx.endCutscene();
        return;
      }

      ctx.setFlag(FLAG.awaitingAstrolabe, false);
      ctx.done(QUEST.parts.id);
      ctx.quest(QUEST.time.id, QUEST.time.text);
      ctx.openAstrolabe({ onSolved: () => backToJett(ctx) });
    }
  }
};

export function playTentBriefing(ctx, { from = 'intro' } = {}) {
  if (ctx.flag(FLAG.timeRead)) return;

  ctx.startWind();
  if (from === 'intro') {
    ctx.clearSay();
    ctx.beginCutscene();
    // 三问只要重新开演，就一律回到最开始：对错记录一并清掉。
    // 中途刷新不保留进度，所以刷新后不存在"答错过就永远拿不到成就"的情况。
    ctx.setFlag(FLAG.jettPerfect, true);
    ctx.setFlag(FLAG.jettEntered);        // audioLoop 看到它就把 BGM 淡掉
    ctx.portrait('jet');
  } else {
    // 从「缺星盘」或坏结局回来：立绘被收过，重新挂上
    ctx.beginCutscene();
    ctx.portrait('jet');
  }
  playNode(ctx, from);
}

function playNode(ctx, id) {
  const node = NODES[id];
  if (!node) return;

  const wrong = typeof node.wrong === 'function' ? node.wrong(ctx) : node.wrong;
  if (wrong) ctx.setFlag(FLAG.jettPerfect, false);

  const rawLines = typeof node.lines === 'function' ? node.lines(ctx) : node.lines;
  // 玩家名字从「你」变成「卡娅」的那一句起，顺手把日记标题也解锁
  const lines = rawLines.map((line) => (
    line.who === '卡娅' && !line.onShow
      ? { ...line, onShow: () => ctx.setFlag(FLAG.kayaNameRevealed) }
      : line
  ));
  const choices = typeof node.choices === 'function' ? node.choices(ctx) : node.choices;

  ctx.parley(lines, {
    choices,
    onDone(picked) {
      if (choices) {
        const opt = choices[picked];
        if (opt && opt.next) playNode(ctx, opt.next);
        return;
      }
      if (node.next) { playNode(ctx, node.next); return; }
      node.done?.(ctx);
    }
  });
}

/** 拼好星盘后从道具栏直接读时：读完接上夜课（跳过重复的那段问话） */
export function resumeAfterAstrolabe(ctx) {
  ctx.setFlag(FLAG.awaitingAstrolabe, false);
  backToJett(ctx);
}

/** 星盘收起之后：杰特交代圣餐礼，离开；玩家留在外帐自由探索 */
function backToJett(ctx) {
  // 星盘已经读完：拼装/读盘任务到此结束，只留圣餐礼的自由探索目标
  ctx.done(QUEST.time.id);
  ctx.done(QUEST.parts.id);
  ctx.quest('q-communion', '还有些时间：可以自由探索，或者出去参加圣餐礼。');
  ctx.portrait('jet');

  ctx.parley([
    { who: '杰特', text: '夜课。呵，白石城的老爷们现在大概正做着美梦。我们要抓紧进城。' },
    { text: '他抓起桌上的图纸，转头看你。' },
    { who: '杰特', text: '真理之主多给我们留了些时间。出发前还来得及办一场圣餐礼。你身体还没好透，先在这里歇着。等准备好了，我让人来喊你。' }
  ], {
    onDone() {
      ctx.setFlag(FLAG.jettLeft);
      ctx.portrait(null);
      ctx.play('page-turn');
      ctx.endCutscene();
      ctx.quest('q-communion', '还有些时间：可以自由探索，或者出去参加圣餐礼。');
      ctx.toast('还有些时间：可以自由探索，或者出去参加圣餐礼。', 'info', 4600);
    }
  });
}
