/**
 * 开发用跳关
 *
 * 地址上带 ?dev=alchemy，直接把这一局换成"前置都做完、只剩炼金"的状态：
 *   - 内帐与外帐的探索、点灯、包裹、文件堆、拼豆保险箱全部算作已完成
 *   - 保险箱里的两封密信已经解开（和谈信、求援信在线索栏），九条黑话全部对上
 *   - 道具栏里备好完整的炼金套装，并预先选中，点「使用」就能开炉
 *   - 唯一没做的谜题是验金币：金币与试金石都在，强水得靠炼金现做
 *
 * 只在加载时替换内存里的 state，不主动写存档；之后的正常操作照旧自动保存。
 */
import { createInitialState } from './state.js';
import { SLANG_ORDER, slangId } from '../data/slang.js';

/** 剧情里读过的文书：全部 */
const READ = [
  'note-jet', 'kaya-diary', 'jet-diary',
  'open-letter', 'white-terms', 'punitive-order', 'wanted',
  'iou', 'ledger', 'alchemy-manuscript',
  'cipher-1', 'cipher-2', 'rescue-letter', 'smith-note'
];

/**
 * 线索栏条目，按玩家在剧情里遇到的先后排。
 * 黑话条目（kw:xxx）不在这里：全猜对之后它们已经撤下，只剩对照表。
 */
const CLUES = [
  'kaya-diary', 'note',
  'jet-diary', 'open-letter', 'white-terms', 'punitive-order', 'wanted',
  'iou', 'ledger', 'alchemy-manuscript', 'smith-note',
  'peace-letter', 'rescue-letter', 'slang-table'
];

/**
 * 道具栏：路上拿到的都还在，被配方吃掉的不再出现。
 *   bowl + alchemy-kit-partial → alchemy-kit
 *   part-1 + part-2 → astrolabe
 *   candle → lit-candle → 点烛台时用掉
 * 金币与试金石留着，验金那一步尚未做。
 */
const ITEMS = [
  'cheese', 'tablet',
  'cipher-1', 'cipher-2', 'gold-coin', 'touchstone',
  'astrolabe', 'alchemy-kit'
];

/** 剧情开关：凡是靠探索点亮 / 靠一次性事件置位的，全部置位 */
const FLAGS = {
  soupDrunk: true,        // 药汤喝了
  parcelTaken: true,      // 床边包裹翻了
  candleLit: true,        // 内帐点灯
  diaryRead: true,        // 日记翻过
  mirrorSeen: true,       // 铜镜看过
  outerLit: true,         // 外帐烛台点上
  papersTaken: true,      // 文件堆收过
  safeOpen: true,         // 保险箱打开
  cipher1Revealed: true,  // 密信一的夹层已显形
  cipher1Fresh: false,    // 不再播"刚燎过"的浮现动画
  cipher1Hint: true,      // 焦痕提示已经说过
  cipher2Hint: true,      // 黑话提示已经说过
  smithNoteFound: true    // 杰特日记里的便条已捡
};

function alchemyReady() {
  const keywords = [...SLANG_ORDER];
  const base = createInitialState();

  return {
    ...base,
    scene: 'outer',
    items: [...ITEMS],
    clues: [...CLUES],
    read: [...READ],
    seenClues: [...CLUES],
    keywords,
    solved: Object.fromEntries(keywords.map(w => [slangId(w), true])),
    // 预先选中套装：打开道具栏就能直接点「使用」
    selected: 'alchemy-kit',
    flags: { ...base.flags, ...FLAGS },
    quests: [
      {
        id: 'q-decrypt',
        text: '这袋金币还得验一验：先用试金石划一道，再拿强水洗。',
        done: false
      }
    ],
    ui: { ...base.ui, panelOpen: true, tab: 'items' }
  };
}

/** 外帐的保险箱还锁着：用来单独调拼豆那一块 */
function lockReady() {
  const s = alchemyReady();
  return {
    ...s,
    selected: null,
    flags: { ...s.flags, safeOpen: false },
    ui: { ...s.ui, panelOpen: false },
    quests: [{ id: 'q-safe', text: '把箱盖上那幅图拼出来。', done: false }]
  };
}

/** 验金也做完了：只剩门口的清点。用于测阶段六 / 阶段七 */
function gateReady() {
  const s = alchemyReady();
  return {
    ...s,
    selected: null,
    items: s.items.filter(i => i !== 'gold-coin'),
    flags: { ...s.flags, goldVerified: true, musterStep: 0 },
    quests: [{ id: 'q-out', text: '出去看看？', done: false }],
    ui: { ...s.ui, panelOpen: false }
  };
}

/** 清点也答完了：第一幕还没演，点外帐出口补演（杰特进帐） */
function tentReady() {
  const s = gateReady();
  return {
    ...s,
    items: s.items.filter(i => i !== 'touchstone-marked' && i !== 'touchstone'),
    flags: { ...s.flags, musterStep: 10, musterDone: true, jettEntered: true },
    quests: [{ id: 'q-time', text: '用星盘看看，现在什么时辰了。', done: false }]
  };
}

/** 星盘也读过了：落在营门外，第二幕过场自动开演 */
function outsideReady() {
  const s = tentReady();
  return {
    ...s,
    scene: 'outside',
    flags: { ...s.flags, timeRead: true, jettLeft: true },
    quests: [{ id: 'q-communion', text: '到营门外去：圣餐礼要开始了。', done: false }]
  };
}

/** 圣餐礼已经开始：直接进尾声 */
function endingReady() {
  const s = outsideReady();
  return {
    ...s,
    flags: { ...s.flags, communionStarted: true }
  };
}

/**
 * 读取 ?dev= 的值并返回要替换的 state；没有参数或值不认识时返回 null。
 *   alchemy / 1  → 只剩验金
 *   lock         → 外帐，保险箱还锁着（单独调拼豆用）
 *   gate         → 验金已完成，站在外帐门口等清点
 *   tent         → 清点已过，点出口补演第一幕
 *   outside      → 星盘也读完了，落在营门外（过场自动演到尾声）
 *   ending       → 圣餐礼已开始，直接看尾声
 */
export function applyDevJump(raw) {
  const mode = String(raw || '').trim().toLowerCase();
  if (!mode) return null;
  if (mode === '1' || mode === 'alchemy') return alchemyReady();
  if (mode === 'lock') return lockReady();
  if (mode === 'gate') return gateReady();
  if (mode === 'tent') return tentReady();
  if (mode === 'outside') return outsideReady();
  if (mode === 'ending') return endingReady();
  console.warn(`[dev] 未知的跳关参数：${raw}（可用：alchemy / lock / gate / tent / outside / ending）`);
  return null;
}
