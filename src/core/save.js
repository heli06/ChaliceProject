/** 自动存档：Native Storage 适配 + 防抖 + 版本校验 */
import { SAVE_KEY, SAVE_VERSION, createInitialState } from './state.js';
import { SLANG, SLANG_ORDER, slangId } from '../data/slang.js';
import { storageGet, storageSet, storageRemove } from './platform-storage.js';

let timer = null;
/** 防抖窗口里还没落盘的那一次（关闭页面时补写） */
let pending = null;

/**
 * 存档迁移约定：
 *  - 新增 flag 不需要升版本：loadState 会和 createInitialState 合并，缺字段自动补。
 *  - 改名 / 删除 flag 或道具 id 时，先像下面的 LEGACY_* 一样把旧值搬过来，
 *    再升 SAVE_VERSION；只升版本、不写迁移，旧档会被当成损坏直接重开。
 *  - 迁移只做“旧 → 新”，不要反向写回旧 key。
 */

/**
 * 旧存档里被当成道具收下的东西：
 *  - flail / beads 现在只作为包里的旧物查看，不再入库
 *  - diary 现在只留在线索栏，道具栏不再保留一份
 */
const LEGACY_ITEMS = ['flail', 'beads', 'diary'];

/** 投降信并进密信一之后改了 id：旧档的线索、槽位、选中一起搬过去 */
const LEGACY_CLUES = { surrender: 'peace-letter' };

/** 黑话词条改过名：旧档里的说法、线索、解密记录一起搬到新词条上 */
const LEGACY_SLANG = { '粮仓': '管粮仓的', '拐杖': '铁拐' };

export function loadState() {
  try {
    const raw = storageGet(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== SAVE_VERSION) return null;
    // 与初始状态合并，避免旧存档缺字段
    const state = { ...createInitialState(), ...data, ui: { ...createInitialState().ui, ...(data.ui || {}) } };
    const stale = (state.items || []).filter(id => LEGACY_ITEMS.includes(id));
    if (stale.length) {
      state.items = state.items.filter(id => !stale.includes(id));
      state.slots = (state.slots || []).map(id => (stale.includes(id) ? null : id));
      if (stale.includes(state.selected)) state.selected = null;
      // 旧档里日记在道具栏：搬去线索栏，别让玩家丢掉这本本子
      if (stale.includes('diary') && !state.clues.includes('kaya-diary')) {
        state.clues = [...state.clues, 'kaya-diary'];
      }
    }

    // 投降信 -> 和谈信：线索、槽位、选中一起换；旧的投降信文档已删除
    const needClueRename = (state.clues || []).some(id => LEGACY_CLUES[id])
      || (state.slots || []).some(id => LEGACY_CLUES[id])
      || !!LEGACY_CLUES[state.selected];
    if (needClueRename) {
      state.clues = [...new Set(state.clues.map(id => LEGACY_CLUES[id] || id))];
      state.slots = (state.slots || []).map(id => LEGACY_CLUES[id] || id);
      if (LEGACY_CLUES[state.selected]) state.selected = LEGACY_CLUES[state.selected];
      state.read = (state.read || []).filter(id => id !== 'surrender');
    }

    // 黑话对照表：线索 → 道具（旧档迁移）
    if ((state.clues || []).includes('slang-table')) {
      state.clues = state.clues.filter(id => id !== 'slang-table');
      if (!state.items.includes('slang-table')) state.items = [...state.items, 'slang-table'];
    }

    // 旧档的 solved 是“猜对了”；新档先有 slangGuesses，整表通读后才算确认
    if (!state.slangGuesses || typeof state.slangGuesses !== 'object') state.slangGuesses = {};
    const oldSolved = SLANG_ORDER.filter(w => state.solved?.[slangId(w)]);
    oldSolved.forEach((w) => {
      if (!state.slangGuesses[w]) state.slangGuesses[w] = SLANG[w].answer;
    });
    if (oldSolved.length === SLANG_ORDER.length) state.slangConfirmed = true;
    // 旧档的 kw solved 不再直接代表“已确认”，交给 slangConfirmed 统一控制
    state.solved = Object.fromEntries(
      Object.entries(state.solved || {}).filter(([key]) => !String(key).startsWith('kw:'))
    );
    if (oldSolved.length && !state.items.includes('slang-table')) {
      state.items = [...state.items, 'slang-table'];
    }
    // 线索不再能选中 / 进槽位：清掉旧档里不合法的状态
    if (state.selected && !state.items.includes(state.selected)) state.selected = null;
    state.slots = (state.slots || []).map(id => (id && state.items.includes(id) ? id : null));

    // 黑话改名：关键词、线索 id、解密记录三处一起换，顺带去重
    const renamed = (v) => {
      const key = String(v);
      if (key.startsWith('kw:') && LEGACY_SLANG[key.slice(3)]) return 'kw:' + LEGACY_SLANG[key.slice(3)];
      return key;
    };
    const hasOld = state.keywords.some(w => LEGACY_SLANG[w])
      || state.clues.some(c => String(c).startsWith('kw:') && LEGACY_SLANG[String(c).slice(3)]);
    if (hasOld) {
      state.keywords = [...new Set(state.keywords.map(w => LEGACY_SLANG[w] || w))];
      state.clues = [...new Set(state.clues.map(renamed))];
      state.solved = Object.fromEntries(Object.entries(state.solved).map(([k, v]) => [renamed(k), v]));
    }
    return state;
  } catch {
    return null;
  }
}

function writePending() {
  clearTimeout(timer);
  timer = null;
  const job = pending;
  pending = null;
  if (!job) return;
  try {
    storageSet(SAVE_KEY, JSON.stringify(job.state));
    job.onSaved && job.onSaved();
  } catch { /* 存储满或隐私模式，静默失败 */ }
}

/** 防抖写入，任何动作后调用即可 */
export function saveSoon(state, onSaved) {
  pending = { state, onSaved };
  clearTimeout(timer);
  timer = setTimeout(writePending, 220);
}

/**
 * 立刻落盘：关闭页面 / 切到后台时，把防抖窗口里的最后一步补上。
 * 由 main.js 挂在 pagehide 与 visibilitychange 上。
 */
export function flushSave() {
  if (pending) writePending();
}

export function clearSave() {
  // 连同待写的一起丢掉，免得清档后又被一个迟到的防抖写回来
  clearTimeout(timer);
  timer = null;
  pending = null;
  storageRemove(SAVE_KEY);
}
