/**
 * 阶段七 · 第一幕：外帐的指令（raw/story/解谜路径 191-199 行）
 *
 *   清点答完 → 杰特掀帘走入（BGM 在这里淡出，之后只剩风声）→ 问身体
 *   → 布热涅克、金币、下一步行动三问三答（带分支）
 *   → 让你用星盘看时辰 → 星盘 → 「大概是夜课的时候」
 *   → 交代圣餐礼、让你在帐里等 → 掀帘出去 → 第二幕（营门外）
 *
 * 第三问选「向惩戒军投诚」会进坏结局「附身的异端」，
 * 「回到过去」回到第三问，不重看前两轮。
 *
 * 全程用 parley：底部对话框 + 立绘 + 逐字 + 点击推进；选项浮在框上方。
 */

const NODES = {
  /* 进帐 → 第一问 */
  intro: {
    lines: [
      { text: '帘子被掀开，杰特走了进来。' },
      { who: '杰特', text: '醒了？身体还好吗？' },
      { who: '你', text: '还好。' },
      { text: '杰特扫视了一圈营帐。' },
      { who: '杰特', text: '看来我们的小机灵鬼卡娅精力充沛，醒来就闲不住，把我的营帐给翻了个底朝天。' },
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
    next: 'coin'
  },
  q1b: {
    lines: [
      { who: '杰特', text: '……' },
      { who: '杰特', text: '呵，要是让他听到，不得从棺材里爬出来狠狠踢你的屁股。' }
    ],
    next: 'coin'
  },
  q1c: {
    lines: [
      { who: '杰特', text: '……' },
      { who: '杰特', text: '对，死了。被长矛捅穿了脖子，一瞬间的事，没受什么罪。' }
    ],
    next: 'coin'
  },

  /* 遗产与金币 → 第二问 */
  coin: {
    lines: [
      { who: '杰特', text: '他的东西等会儿你帮忙收拾下。有用的就留下来吧。' },
      { who: '杰特', text: '连我的保险箱都开了。那袋金币呢？' },
      { who: '卡娅', text: '那袋金币是……' }
    ],
    choices: [
      { text: '真的。', next: 'q2a' },
      { text: '假的。', next: 'q2b' }
    ]
  },

  q2a: {
    lines: [
      { who: '杰特', text: '哼。我宁可相信教皇拉的屎是香的，也不相信圣杯派给我的金币是真的。' }
    ],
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

  /* 下一步行动 → 第三问 */
  plan: {
    lines: [
      { who: '卡娅', text: '关于接下来的行动……' }
    ],
    choices: [
      { text: '圣杯派的老爷们已控制全城，进城太危险了。', next: 'q3a' },
      { text: '得赶紧进城控制局势，不给圣杯派投降的机会。', next: 'q3b' },
      { text: '不如向惩戒军投诚吧，真理之主会宽恕我们的。', next: 'q3c' }
    ]
  },

  q3a: {
    lines: [
      { who: '杰特', text: '你想在烂泥地里过一辈子吗？而且你也太小看我们城里的弟兄了。' },
      { who: '杰特', text: '我告诉你，要是去晚了，真让圣杯派献了城，那我们就真危险了。' }
    ],
    next: 'final'
  },
  q3b: {
    lines: [
      { who: '杰特', text: '看来小丫头也能看得懂当前局势了。' },
      { who: '杰特', text: '不错，我们要尽快进城。军队需要补给和修整，我们也需要坚墙来面对皇帝的惩戒军。' }
    ],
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
    done(ctx) {
      ctx.badEnd({
        text: '你低估了一个父亲的底线，也低估了一个老兵的信仰。',
        title: '【结局：附身的异端】',
        onReturn: () => playTentBriefing(ctx, { from: 'plan' })
      });
    }
  },

  /* 收束：看星盘 */
  final: {
    lines: [
      { text: '杰特抬头看了一眼夜空。' },
      { who: '杰特', text: '现在差不多要开始行动了。' },
      { who: '杰特', text: '我得知道确切的时间。我这只独眼是越来越不中用了。丫头，帮我个忙，看看星盘，确认现在的时辰。我记得布热涅克的包裹里有一个。' }
    ],
    done(ctx) {
      ctx.portrait(null);           // 星盘整屏，立绘先收
      ctx.openAstrolabe({ onSolved: () => backToJett(ctx) });
    }
  }
};

export function playTentBriefing(ctx, { from = 'intro' } = {}) {
  if (ctx.flag('timeRead')) return;

  if (from === 'intro') {
    ctx.clearSay();
    ctx.beginCutscene();
    ctx.startWind();
    ctx.setFlag('jettEntered');        // audioLoop 看到它就把 BGM 淡掉
    ctx.quest('q-time', '用星盘看看，现在什么时辰了。');
    ctx.portrait('jet');
  } else {
    // 从坏结局回来：立绘被黑场收过，重新挂上
    ctx.portrait('jet');
  }
  playNode(ctx, from);
}

function playNode(ctx, id) {
  const node = NODES[id];
  if (!node) return;

  ctx.parley(node.lines, {
    choices: node.choices,
    onDone(picked) {
      if (node.choices) {
        const opt = node.choices[picked];
        if (opt && opt.next) playNode(ctx, opt.next);
        return;
      }
      if (node.next) { playNode(ctx, node.next); return; }
      node.done?.(ctx);
    }
  });
}

/** 星盘收起之后：杰特交代圣餐礼，出门 */
function backToJett(ctx) {
  ctx.quest('q-communion', '到营门外去：圣餐礼要开始了。');
  ctx.portrait('jet');

  ctx.parley([
    { who: '杰特', text: '夜课。呵，白石城的老爷们现在大概正做着美梦。我们要抓紧进城。' },
    { text: '他随手收拢了散乱的文件，转头看你。' },
    { who: '杰特', text: '真理之主多给我们留了些时间。出发前还来得及办一场圣餐礼。你身体还没好透，先在这里歇着。等准备好了，我让人来喊你。' }
  ], {
    onDone() {
      ctx.setFlag('jettLeft');
      ctx.portrait(null);
      ctx.play('page-turn');
      // 第二幕：先黑场睡过去，再淡到营门外（换场藏在全黑的那一段里）
      ctx.blackout('你听杰特的话选择休息。过了一段时间……', {
        after: () => ctx.go('outside')
      });
    }
  });
}
