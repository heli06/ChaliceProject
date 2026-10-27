/**
 * 线索定义
 * 线索与道具分栏存放：线索只读，不能选中、进工作台或点场景；
 * 能拿起来组合的只有道具（黑话对照表已改成道具）。
 * 约定：黑话关键词的 id 统一为 `kw:词条`，正文与答案在 data/slang.js，
 * 这里只负责"线索长什么样"：没猜对时只记下说法，猜对后写进对照表。
 */
import {
  SLANG_ORDER, SLANG_COPY, slangEntry, slangGuess, slangFilledList,
  slangEncountered, slangConfirmed, slangSolved
} from './slang.js';

/** 黑话对照表的 id（现在是道具，不是线索；旧档迁移也认这个 id） */
export const SLANG_TABLE_ID = 'slang-table';

/** 杰特提到「布热涅克的包裹」之前，营里没人知道那包东西是谁的 */
export const brenkName = (state, what) =>
  (state?.flags?.knowsBrenk ? `布热涅克的${what}` : `不知何人的${what}`);

const svg = (inner) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const CLUE_ICONS = {
  note: svg('<path d="M6 4h9l3 3v13H6Z"/><path d="M14.5 4v3.5H18"/><path d="M8.5 11h7M8.5 14h7M8.5 17h4"/>'),
  word: svg('<path d="M4 6.5h7v11H4z"/><path d="M13 6.5h7v11h-7z"/><path d="M6.2 10h2.6M6.2 13h2.6M15.2 10h2.6M15.2 13h2.6"/>'),
  cipher: svg('<circle cx="12" cy="12" r="8"/><path d="M9 10.5c0-2 5.6-2 5.6.6 0 2-2.6 1.4-2.6 3.4"/><path d="M12 17.2h.01"/>'),
  map: svg('<path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5L4 20Z"/><path d="M9 4v13.5M15 6.5V20"/>')
};

export const CLUES = {
  'note': {
    name: '床边的便条',
    // 与初次阅读的正文完全一致，不做二次概括
    desc: '如果你醒来，把药汤喝了。我去城里和圣杯派的老爷们聊聊天，最晚第二天回来。<br>——杰特',
    icon: 'note'
  },
  /* 可以翻阅的文书类线索：doc 指向 docs.js 里的正文 */
  'jet-diary': {
    name: '杰特的日记',
    desc: '一本翻得起了毛边的册子，字迹潦草，几处被划掉了。',
    icon: 'note',
    doc: 'jet-diary'
  },

  /* 外帐文件堆里翻出来的文书 */
  'open-letter': {
    name: '致白石城的公开信',
    desc: '杰特写给白石城市民的信，字里行间都是鼓动。',
    icon: 'note',
    doc: 'open-letter'
  },
  'white-terms': {
    name: '晨曦派教义（草稿）',
    desc: '列了四条，文绉绉的不太好读。',
    icon: 'note',
    doc: 'white-terms'
  },
  'punitive-order': {
    name: '惩戒令',
    desc: '帝国皇帝的惩戒令，措辞像一把刀。',
    icon: 'note',
    doc: 'punitive-order'
  },
  'wanted': {
    name: '帝国通缉令',
    desc: '杰特的通缉令，赏格标得很高。',
    icon: 'note',
    doc: 'wanted'
  },
  'smith-note': {
    name: '铁匠铺的便条',
    desc: '铁匠铺写给杰特的回条，提到给卢卡斯队长打了新拐杖。',
    icon: 'note',
    doc: 'smith-note'
  },

  /* 日记本体也在线索里留一份：黑话撤走后，原文随时能翻回来 */
  'kaya-diary': {
    name: (state) => (state?.flags?.kayaNameRevealed ? '卡娅的日记' : '？？的日记'),
    desc: '牛皮包边的草纸本子，字迹一笔一划，写得很用力。封皮上没有名字。',
    icon: 'note',
    doc: 'kaya-diary'
  },

  /* 布热涅克包裹里的东西 */
  'iou': {
    name: '一张欠条',
    desc: '不知何人，欠杰特三枚银币。落款按着红手印。',
    icon: 'note',
    doc: 'iou'
  },
  'ledger': {
    name: (state) => brenkName(state, '账本'),
    desc: '一本物资流水账，字里行间全是行话。',
    icon: 'note',
    doc: 'ledger'
  },
  'alchemy-manuscript': {
    name: '炼金术手稿',
    desc: '一叠写满配方的散页，边角被药水烧出小洞。',
    icon: 'note',
    doc: 'alchemy-manuscript'
  },

  /* 密信解开之后的第二层（阶段四） */
  'peace-letter': {
    name: '和谈信',
    desc: '密信一被火一燎，字缝里浮出另一层字：白石城的圣杯派在跟帝国谈条件。',
    icon: 'cipher',
    // 隐文就在密信一里，点开直接翻到那封信
    doc: 'cipher-1'
  },
  'rescue-letter': {
    name: '求援信',
    desc: '密信二对着黑话对照表逐词换过，原来是一封求援信，落款是科林。',
    icon: 'cipher',
    doc: 'rescue-letter'
  }
};

/* ---------------- 黑话：线索侧呈现 ---------------- */

function slangClue(word, state) {
  const solved = slangSolved(state, word);
  const guess = slangGuess(state, word);
  const entry = slangEntry(word);
  return {
    name: `黑话「${word}」`,
    desc: solved
      ? (entry?.desc || '（这条还没写下解释）')
      : guess
        ? `你先记下的解释是「${guess}」。还没有通读对照表。`
        : SLANG_COPY.unsolved,
    icon: 'word',
    slang: true,
    word,
    solved
  };
}

export function slangSourceLabel(word, state) {
  const source = slangEntry(word)?.source;
  if (!source) return '';
  // 密信二还没拿到时，不提前报“密信二”这个出处
  if (source === 'cipher-2') {
    return state?.items?.includes('cipher-2')
      ? '出处：密信二'
      : '你尚未获得该线索';
  }
  // 卡娅的日记要跟着线索名走：没解锁时是“？？的日记”
  return `出处：${clueView(source, state).name}`;
}

export function slangTableClue(state) {
  const filled = slangFilledList(state);
  const total = SLANG_ORDER.length;
  const complete = slangConfirmed(state);
  const left = total - filled.length;
  const showSources = left > 0 && left <= 3;
  const rows = SLANG_ORDER.map(w => {
    const guess = slangGuess(state, w);
    const seen = slangEncountered(state, w);
    if (guess) {
      return `<b>${w}</b> —— ${guess} · ${complete ? SLANG_COPY.tableConfirmed : SLANG_COPY.tableRecorded}`;
    }
    const source = showSources ? slangSourceLabel(w, state) : '';
    return `<b>${seen ? w : '？'}</b> —— ${SLANG_COPY.tablePending}${source ? ` · ${source}` : ''}`;
  });
  const tail = complete ? SLANG_COPY.tableAll : SLANG_COPY.tableLeft(left);
  return {
    name: complete ? SLANG_COPY.tableComplete : SLANG_COPY.tableIncomplete,
    desc: `${SLANG_COPY.tableProgress(filled.length, total)}<br>${rows.join('<br>')}<br>${tail}`,
    icon: 'word',
    table: true,
    complete
  };
}

/**
 * 线索视图：静态条目直接用，黑话与对照表按存档现算。
 * name / desc 也可以写成 (state) => string，用于随剧情改口的标题。
 * state 传 null 时按"未解密"处理（例如场景里的提示气泡）。
 */
export function clueView(id, state) {
  if (id === SLANG_TABLE_ID) return slangTableClue(state);
  const key = String(id);
  if (key.startsWith('kw:')) return slangClue(key.slice(3), state);
  const c = CLUES[key];
  if (c) {
    return {
      ...c,
      name: typeof c.name === 'function' ? c.name(state) : c.name,
      desc: typeof c.desc === 'function' ? c.desc(state) : c.desc
    };
  }
  const plain = key.replace(/^cipher:/, '');
  return { name: plain, desc: '', icon: 'note' };
}

export const clueOf = (id) => clueView(id, null);
export const clueIcon = (key) => CLUE_ICONS[key] || CLUE_ICONS.note;
