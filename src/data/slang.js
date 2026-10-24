/**
 * 营里的黑话（9 个词条）
 * 玩家在文书里点中 [[词]] 时只记下"有这么个说法"，还不知道它指什么；
 * 点开线索会弹出三选一，猜对之后才写进黑话对照表。
 * answer 必须与 options 里的某一项一字不差。
 */
export const SLANG = {
  木炭: {
    answer: '粮草补给',
    options: ['取暖烧的炭', '粮草补给', '一笔现钱'],
    desc: '黑话，指粮草补给。账本上那句"本应入库的木炭十车，被城里的鞋匠半道截了"，说的是补给被城里那帮人扣下了。'
  },
  鞋匠: {
    answer: '圣杯派贵族',
    options: ['圣杯派贵族', '城里的手艺人', '惩戒军的探子'],
    desc: '黑话，指圣杯派的贵族。营里管他们叫鞋匠——只肯在城里修修补补，不肯上阵。'
  },
  长毛猪: {
    answer: '惩戒军',
    options: ['城外的野猪', '惩戒军', '溃散的逃兵'],
    desc: '黑话，指帝国的惩戒军。马蹄、长枪，在烂泥里看着像一群长毛的猪。'
  },
  闹耗子: {
    answer: '局势危急、孤立无援',
    options: ['粮仓进了耗子', '有人在偷东西', '局势危急、孤立无援'],
    desc: '黑话。粮食被耗子啃光也挺绝望的，在这里被引申为局势危急、孤立无援的意思。'
  },
  犁头: {
    answer: '战车',
    options: ['铁匠铺的农具', '战车', '炮架上的零件'],
    desc: '黑话，指战车。车队就是他们的犁，把一切敌人翻进坟墓里。'
  },
  赶集日: {
    answer: '十天',
    options: ['一天', '一个月', '十天'],
    desc: '黑话。根据账本上的炼金相关的条目来推算，一个赶集日就是十天。'
  },
  老酒囊: {
    answer: '晨曦派兄弟',
    options: ['晨曦派兄弟', '喝醉的老兵', '随军的酒贩'],
    desc: '黑话。布热涅克拿它自称：皮糙肉厚、装满劣酒，随时准备扔在战场上喂野狗的穷兵——也就是这帮晨曦派的兄弟。'
  },
  铁拐: {
    answer: '守南门的卢卡斯',
    options: ['铁匠铺打的木拐', '一种刑具', '守南门的卢卡斯'],
    desc: '黑话，指守南门的卢卡斯队长。腿伤犯了，离不开那根包铁的拐——说的是人，不是那根木头。'
  },
  管粮仓的: {
    answer: '科林',
    options: ['科林', '城里的粮库', '杰特的绰号'],
    desc: '黑话。营里说"管粮仓的"，指的就是科林——城里的存粮攥在他手里，杰特正指望用它来供应军队补给。'
  }
};

/** 对照表的书写顺序：按玩家在文书里遇到它们的先后排 */
export const SLANG_ORDER = ['老酒囊', '赶集日', '木炭', '鞋匠', '犁头', '长毛猪', '闹耗子', '铁拐', '管粮仓的'];

/**
 * 黑话相关的界面文案都收在这里：改措辞只改这一块。
 * 每个词条自己的解释在上面 SLANG[词].desc 里。
 */
export const SLANG_COPY = {
  tagUnsolved: '黑话 · 待解',
  tagSolved: '黑话 · 已解开',
  tagTable: '黑话 · 对照表',
  ask: '猜一猜，在某些特殊语境下，它指的是什么？',
  wrong: '不对。再想想————',
  unsolved: '这是营里的黑话。说法已经记下了，但还不清楚它在这儿指什么——点一下，试着猜猜看。',
  retryBtn: '猜一猜它指什么',
  tableIncomplete: '不完整的黑话对照表',
  tableComplete: '完整的黑话对照表',
  tablePending: '还没对上',
  tableAll: '词条都齐了。营里的话，现在难不住你。',
  tableProgress: (done, total) => `${done} / ${total} 条已对上。`,
  tableLeft: (left) => `还有 ${left} 条没对上。`,
  right: (word, answer) => `猜对了：「${word}」指的是${answer}。`,
  allRight: '九条黑话全对上了——对照表齐了。',
  collected: (word) => `记下了「${word}」。去线索栏猜猜它指什么。`
};

export const slangEntry = (word) => SLANG[word] || null;
export const isSlangWord = (word) => Object.prototype.hasOwnProperty.call(SLANG, word);
export const slangId = (word) => `kw:${word}`;

/** 是否已经猜对（存档里 solved 记在 kw:词 上） */
export const slangSolved = (state, word) => !!state?.solved?.[slangId(word)];
export const slangSolvedList = (state) => SLANG_ORDER.filter(w => slangSolved(state, w));
export const slangAllSolved = (state) => slangSolvedList(state).length === SLANG_ORDER.length;
