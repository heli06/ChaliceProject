/**
 * 阶段六：信息总结（raw/story/解谜路径 阶段六）
 *
 * 10 道选择题 + 1 道事件时间线排序题。原文规则：
 *   - 答对一题才能进下一题；答错只提示错误，停在原题
 *   - 关掉模态框保留已答对的进度，下次从答错的那题直接开始
 *
 * 题目、选项、顺序全部照原文，不改写、不加提示依据。
 */

export const MUSTER_COPY = {
  title: '整理情报',
  intro: '出去之前，先整理一下当前情报吧。',
  tag: '清点',
  wrong: '不对，再想想。',
  right: '对上了。',
  orderTitle: '事件时间线',
  orderAsk: '把这几张卡片按事情发生的先后排好。',
  orderTip: '点一张卡片，再点另一张，两张就换个位置。',
  orderWrong: '顺序不对。',
  orderRight: '时间线对上了。',
  orderBtn: '确认顺序',
  done: '情报都整理清楚了。'
};

/** 10 道选择题：{ id, ask, options: [{ label, right? }] } */
export const QUIZ = [
  {
    id: 'name',
    ask: '你在这个时代的名字是？',
    options: [
      { label: '莉娜' },
      { label: '卡娅', right: true },
      { label: '杰特' },
      { label: '布热涅克' }
    ]
  },
  {
    id: 'faction',
    ask: '你所在的武装派系叫什么？',
    options: [
      { label: '圣杯派' },
      { label: '晨曦派', right: true },
      { label: '惩戒军' },
      { label: '帝国军' }
    ]
  },
  {
    id: 'wound',
    ask: '卡娅是如何受伤的？',
    options: [
      { label: '营帐遭遇刺客暗杀' },
      { label: '战车翻车被压住' },
      { label: '被敌方骑兵杀伤', right: true },
      { label: '被己方火炮震伤' }
    ]
  },
  {
    id: 'battle',
    ask: '苏多梅日战役中，杰特是靠什么打赢了战争？',
    options: [
      { label: '车阵战术', right: true },
      { label: '坚固的城墙' },
      { label: '兵力优势' },
      { label: '敌军内讧' }
    ]
  },
  {
    id: 'brennek',
    ask: '布热涅克的东西为什么会在杰特的营帐里？',
    options: [
      { label: '他当了逃兵' },
      { label: '他被派去白石城出差' },
      { label: '给杰特抵债' },
      { label: '他在苏多梅日战役中阵亡了', right: true }
    ]
  },
  {
    id: 'valen',
    ask: '瓦伦派包括哪两大分支？',
    options: [
      { label: '铁冠帝国与惩戒军' },
      { label: '晨曦派与圣杯派', right: true },
      { label: '晨星派与真理派' },
      { label: '白石城与比尔森' }
    ]
  },
  {
    id: 'god',
    ask: '这个世界的至高神明被称为什么？',
    options: [
      { label: '真理之主', right: true },
      { label: '上帝' },
      { label: '圣光' },
      { label: '晨曦大帝' }
    ]
  },
  {
    id: 'creed',
    ask: '瓦伦派与帝国最核心的教义争端是什么？',
    options: [
      { label: '是否允许平民识字' },
      { label: '是否废除农奴制' },
      { label: '平信徒是否有权在圣餐礼中领受圣杯', right: true },
      { label: '是否允许用民族语言布道' }
    ]
  },
  {
    id: 'city',
    ask: '白石城里当前的局势是？',
    options: [
      { label: '圣杯派正在大摆宴席，准备迎接惩戒军' },
      { label: '圣杯派摇摆不定，有投降倾向，晨曦派亟需援助', right: true },
      { label: '晨曦派已经完全控制了白石城，准备主动出击' },
      { label: '城里的贵族已经和惩戒军打起来了' }
    ]
  },
  {
    id: 'gold',
    ask: '杰特保险箱里的金币是真是假？',
    options: [
      { label: '真' },
      { label: '假', right: true }
    ]
  }
];

/** 事件时间线：数组顺序就是正确顺序（9 张） */
export const TIMELINE = [
  '卡娅的村镇遭遇屠戮',
  '杰特收养卡娅',
  '布热涅克收了圣杯派的劣质金币',
  '卡娅改进了炮架',
  '布热涅克的炼金套装到货了',
  '卡娅为杰特打造保险箱',
  '车队撤离比尔森',
  '苏多梅日战役打响',
  '你穿越了'
];
