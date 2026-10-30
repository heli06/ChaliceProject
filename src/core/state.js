/**
 * 全局状态机（单一数据源）
 * 设计原则：
 *  - state 是纯数据，可 JSON 序列化 → 存档就是 JSON.stringify
 *  - 所有变更走 dispatch(action)，reducer 是纯函数
 *  - 视图只订阅，不直接改 state
 */

export const SAVE_KEY = 'chalice.ch1.save.v1';
export const SAVE_VERSION = 1;

/** 新游戏初始状态 */
export function createInitialState() {
  return {
    version: SAVE_VERSION,
    scene: 'inner',        // inner | outer | outside
    items: [],             // ['candle', 'bowl', ...]
    clues: [],             // ['note-jet', ...]
    read: [],              // 已读文档 id
    seenClues: [],         // 已经点开过的线索 id（不打"新"点）
    keywords: [],          // 已收录关键词（黑话表用）
    slangGuesses: {},      // 黑话：玩家记下的解释（未验证）
    slangConfirmed: false, // 黑话：整张对照表是否已通读通过
    selected: null,        // 当前选中的道具 id
    slots: [null, null],   // 工作台两槽
    flags: {},             // 剧情开关：soupDrunk / candleLit / outerLit ...
    quests: [],            // [{ id, text, done }]
    solved: {},            // 谜题完成标记
    ui: { panelOpen: false, tab: 'items' }
  };
}

const addUnique = (arr, v) => (arr.includes(v) ? arr : [...arr, v]);

/** 纯函数 reducer：返回新 state（引用不变则视为无变更） */
function reducer(state, action) {
  switch (action.type) {
    case 'ADD_ITEM': {
      const items = addUnique(state.items, action.id);
      return items === state.items ? state : { ...state, items };
    }
    case 'REMOVE_ITEM':
      return state.items.includes(action.id)
        ? { ...state, items: state.items.filter(i => i !== action.id),
            slots: state.slots.map(s => (s === action.id ? null : s)),
            selected: state.selected === action.id ? null : state.selected }
        : state;

    case 'ADD_CLUE':
      return state.clues.includes(action.id) ? state : { ...state, clues: [...state.clues, action.id] };

    /* 猜对的黑话从线索栏撤下，内容已经在对照表里了 */
    case 'REMOVE_CLUE':
      return state.clues.includes(action.id)
        ? { ...state, clues: state.clues.filter(c => c !== action.id) }
        : state;

    case 'CLUE_SEEN':
      return state.seenClues.includes(action.id)
        ? state
        : { ...state, seenClues: [...state.seenClues, action.id] };

    case 'ADD_KEYWORD':
      return state.keywords.includes(action.word) ? state : { ...state, keywords: [...state.keywords, action.word] };

    /* 黑话先记假说；不在这里判对错 */
    case 'SET_SLANG_GUESS': {
      if (state.slangConfirmed) return state;
      if (state.slangGuesses?.[action.word] === action.guess) return state;
      return {
        ...state,
        slangGuesses: { ...(state.slangGuesses || {}), [action.word]: action.guess }
      };
    }

    /* 整表通读通过后，所有词一起确认；solved 保留给旧逻辑/正文释义 */
    case 'CONFIRM_SLANG': {
      if (state.slangConfirmed) return state;
      const solved = { ...(state.solved || {}) };
      (action.words || []).forEach((word) => { solved[`kw:${word}`] = true; });
      return { ...state, slangConfirmed: true, solved };
    }

    case 'READ_DOC':
      return state.read.includes(action.id) ? state : { ...state, read: [...state.read, action.id] };

    case 'SELECT':
      // 只有道具能被拿起来；线索只读
      if (!state.items.includes(action.id)) return state;
      return { ...state, selected: state.selected === action.id ? null : action.id };

    case 'CLEAR_SELECT':
      return state.selected ? { ...state, selected: null } : state;

    case 'SET_SLOT': {
      // 工作台只收道具；线索哪怕被旧存档带进来也不让坐
      if (!state.items.includes(action.id)) return state;
      const slots = [...state.slots];
      // 同一件物品不允许占两个槽位
      const other = action.index === 0 ? 1 : 0;
      if (slots[other] === action.id) slots[other] = null;
      slots[action.index] = slots[action.index] === action.id ? null : action.id;
      return { ...state, slots };
    }
    case 'CLEAR_SLOTS':
      return state.slots[0] || state.slots[1] ? { ...state, slots: [null, null] } : state;

    case 'FLAG':
      return { ...state, flags: { ...state.flags, [action.key]: action.value ?? true } };

    case 'SCENE': {
      if (state.scene === action.id) return state;
      // 场景切换不放下手里的道具；只有道具已不在背包时才清空
      const selected = state.selected && state.items.includes(state.selected) ? state.selected : null;
      return { ...state, scene: action.id, selected, slots: [null, null], ui: { ...state.ui, panelOpen: false } };
    }

    case 'QUEST_ADD': {
      if (state.quests.some(q => q.id === action.id)) return state;
      return { ...state, quests: [...state.quests, { id: action.id, text: action.text, done: false }] };
    }
    case 'QUEST_DONE':
      return { ...state, quests: state.quests.map(q => (q.id === action.id ? { ...q, done: true } : q)) };
    case 'QUEST_CLEAR_DONE':
      return { ...state, quests: state.quests.filter(q => !q.done) };

    case 'SOLVE':
      return state.solved[action.id] ? state : { ...state, solved: { ...state.solved, [action.id]: true } };

    case 'UI_PANEL':
      return { ...state, ui: { ...state.ui, panelOpen: action.open } };
    case 'UI_TAB':
      return { ...state, ui: { ...state.ui, tab: action.tab } };

    case 'RESET':
      return createInitialState();

    default:
      return state;
  }
}

/** 极简 store（发布订阅） */
export function createStore(initial) {
  let state = initial;
  const listeners = new Set();
  return {
    get: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    dispatch(action) {
      const next = reducer(state, action);
      if (next === state) return state;
      state = next;
      listeners.forEach(fn => fn(state, action));
      return state;
    }
  };
}
