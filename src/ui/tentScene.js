/**
 * 阶段七 · 第一幕：外帐的指令（raw/story/解谜路径 191-199 行）
 *
 *   清点答完 → 杰特掀帘走入（BGM 在这里淡出，之后只剩风声）→ 问身体
 *   → 让你用星盘看时辰 → 星盘 → 「大概是夜课的时候」
 *   → 交代圣餐礼、让你在帐里等 → 掀帘出去 → 第二幕（营门外）
 *
 * 全程用 parley：底部对话框 + 立绘 + 逐字 + 点击推进。
 */

export function playTentBriefing(ctx) {
  if (ctx.flag('timeRead')) return;

  ctx.clearSay();
  ctx.beginCutscene();
  ctx.startWind();
  ctx.setFlag('jettEntered');        // audioLoop 看到它就把 BGM 淡掉
  ctx.quest('q-time', '用星盘看看，现在什么时辰了。');

  ctx.portrait('jet');
  ctx.parley([
    { text: '帘子被掀开，杰特走了进来。' },
    { who: '杰特', text: '醒了？身体还好吗？' },
    { who: '你', text: '还好。' },
    { who: '杰特', text: '帮我用星盘看看，现在什么时辰了。' },
    { text: '他把星盘塞进你手里，指了指帐外的天。' },
    { who: '杰特', text: '找大熊座那把勺子，盯住柄中间那颗——Mizar。看它离地平线多高，把刻度对上。' }
  ], {
    onDone() {
      ctx.portrait(null);           // 星盘整屏，立绘先收
      ctx.openAstrolabe({ onSolved: () => backToJett(ctx) });
    }
  });
}

/** 星盘收起之后：杰特交代圣餐礼，出门 */
function backToJett(ctx) {
  ctx.quest('q-communion', '到营门外去：圣餐礼要开始了。');
  ctx.portrait('jet');

  ctx.parley([
    { who: '杰特', text: '夜课。呵，白石城的老爷们现在大概正做着美梦。我们要抓紧进城。' },
    { text: '他抓起桌上的图纸，转头看你。' },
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
