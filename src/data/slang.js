/**
 * 营里的黑话（9 个词条）
 * 玩家在文书里点中词时先记下一个假说；不即时判对错。
 * 九条填满后，在对照表里整表通读；通过后才算确认。
 * answer 必须与 options 里的某一项一字不差。
 */
export const SLANG = {
  木炭: {
    answer: '粮草补给',
    options: ['取暖烧的炭', '粮草补给', '一笔现钱'],
    desc: '黑话，指粮草补给。账本上那句"本应入库的木炭十车，被城里的鞋匠半道截了"，说的是补给被城里那帮人扣下了。',
    context: '“本应入库的木炭十车，被城里的鞋匠半道截了。”',
    source: 'ledger'
  },
  鞋匠: {
    answer: '圣杯派贵族',
    options: ['圣杯派贵族', '城里的手艺人', '惩戒军的探子'],
    desc: '黑话，指圣杯派的贵族。营里管他们叫鞋匠——只肯在城里修修补补，不肯上阵。',
    context: '“本应入库的木炭十车，被城里的鞋匠半道截了。”',
    source: 'ledger'
  },
  长毛猪: {
    answer: '惩戒军',
    options: ['圣杯派贵族军队', '惩戒军', '流窜的土匪'],
    desc: '黑话，指帝国的惩戒军。马蹄、长枪，在烂泥里看着像一群长毛的猪。',
    context: '“偏偏皇帝的长毛猪也来屠村抢粮。”',
    source: 'jet-diary'
  },
  闹耗子: {
    answer: '局势危急、孤立无援',
    options: ['粮仓进了耗子', '有人在偷东西', '局势危急、孤立无援'],
    desc: '黑话。粮食被耗子啃光也挺绝望的，在这里被引申为局势危急、孤立无援的意思。',
    context: '“那就真闹耗子了。”',
    source: 'ledger'
  },
  犁头: {
    answer: '战车',
    options: ['铁匠铺的农具', '战车', '长柄武器'],
    desc: '黑话，指战车。车队就是他们的犁，把一切敌人翻进坟墓里。',
    context: '“卡娅那丫头修犁头的想法真不错。”',
    source: 'ledger'
  },
  赶集日: {
    answer: '十天',
    options: ['七天', '十二天', '十天'],
    desc: '黑话。根据账本上的炼金相关的条目来推算，一个赶集日就是十天。',
    context: '“真的按照两个赶集日如约交货了。”',
    source: 'ledger'
  },
  老酒囊: {
    answer: '晨曦派兄弟',
    options: ['瓦伦派兄弟', '晨曦派兄弟', '圣杯派兄弟'],
    desc: '黑话。布热涅克拿它自称：皮糙肉厚、装满劣酒，但愿意为了瓦伦派的理想去玩命的穷兵——也就是这帮晨曦派的兄弟。',
    context: '“我问大叔，什么是老酒囊。”',
    source: 'kaya-diary'
  },
  铁拐: {
    answer: '卢卡斯',
    options: ['韦尔登', '布热涅克', '卢卡斯'],
    desc: '黑话，指守南门的卢卡斯队长。腿伤犯了，离不开那根包铁的拐。',
    context: '“铁拐昨天拄着棍子去转了一圈。”',
    source: 'cipher-2'
  },
  管粮仓的: {
    answer: '科林',
    options: ['杰特', '杰特的表哥', '科林'],
    desc: '黑话。营里说"管粮仓的"，指的就是科林——城里的存粮攥在他手里，杰特正指望用它来供应军队补给。',
    context: '“——管粮仓的”',
    source: 'cipher-2'
  }
};

/** 对照表的书写顺序：按玩家在文书里遇到它们的先后排 */
export const SLANG_ORDER = ['老酒囊', '赶集日', '木炭', '鞋匠', '犁头', '长毛猪', '闹耗子', '铁拐', '管粮仓的'];

/**
 * 黑话相关的界面文案都收在这里：改措辞只改这一块。
 * 每个词条自己的解释在上面 SLANG[词].desc 里。
 */
export const SLANG_COPY = {
  tagUnsolved: '黑话 · 未填',
  tagRecorded: '黑话 · 已记下',
  tagSolved: '黑话 · 已确认',
  tagTable: '黑话 · 对照表',
  ask: '请判断这个词语的含义。不用怕选错，可以在【道具-黑话对照表】重新判断',
  wrong: '不对，再想想。真相也许在这里，也许在别处。',
  unsolved: '这是营里的黑话。点一下，先记下你的判断。',
  retryBtn: '改一改它指什么',
  tableIncomplete: '不完整的黑话对照表',
  tableComplete: '完整的黑话对照表',
  tablePending: '未填',
  tableLocked: '还没在文书里遇到过这个词。',
  tableRecorded: '已记下',
  tableConfirmed: '已确认',
  tableAll: '九条黑话都确认了。营里的话，现在难不住你。',
  tableProgress: (filled, total) => `${filled} / ${total} 条已填。`,
  tableLeft: (left) => `还差 ${left} 条。`,
  tableRead: '通读对照表',
  tableNeedFill: (left) => `还差 ${left} 条才能通读。`,
  tableReadFail: (n) => `还有 ${n} 处读不通。`,
  tableReadOk: '读通了。对照表已确认。',
  recorded: '已记下。之后可以在对照表里修改。',
  right: (word, answer) => `记下了：「${word}」指的是${answer}。`,
  allRight: '九条黑话全对上了——对照表齐了。',
  collected: (word) => `记下了「${word}」。在文书里再点它一次就能改。`
};

export const slangEntry = (word) => SLANG[word] || null;
export const isSlangWord = (word) => Object.prototype.hasOwnProperty.call(SLANG, word);
export const slangId = (word) => `kw:${word}`;

/** 玩家先记下的解释；不等于正确答案 */
export const slangGuess = (state, word) => state?.slangGuesses?.[word] || null;
export const slangFilled = (state, word) => !!slangGuess(state, word);
/** 在原文里点过词，或已经记下解释；用于对照表是否允许露出词名 */
export const slangEncountered = (state, word) =>
  !!slangGuess(state, word) || !!(state?.seenClues || []).includes(slangId(word));
export const slangFilledList = (state) => SLANG_ORDER.filter(w => slangFilled(state, w));
export const slangAllFilled = (state) => slangFilledList(state).length === SLANG_ORDER.length;

/** 整张表是否已经通读通过 */
export const slangConfirmed = (state) => !!state?.slangConfirmed;

/** 用来给整表通读计数，不对外逐条显示 */
export const slangWrongList = (state) => SLANG_ORDER.filter(w => {
  const guess = slangGuess(state, w);
  return guess && guess !== slangEntry(w)?.answer;
});

/** 旧存档兼容：solved 仍表示“已确认” */
export const slangSolved = (state, word) => slangConfirmed(state) || !!state?.solved?.[slangId(word)];
export const slangSolvedList = (state) => SLANG_ORDER.filter(w => slangSolved(state, w));
export const slangAllSolved = (state) => slangSolvedList(state).length === SLANG_ORDER.length;
