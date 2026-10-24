/** 自动存档：localStorage + 防抖 + 版本校验 */
import { SAVE_KEY, SAVE_VERSION, createInitialState } from './state.js';

let timer = null;

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== SAVE_VERSION) return null;
    // 与初始状态合并，避免旧存档缺字段
    return { ...createInitialState(), ...data, ui: { ...createInitialState().ui, ...(data.ui || {}) } };
  } catch {
    return null;
  }
}

/** 防抖写入，任何动作后调用即可 */
export function saveSoon(state, onSaved) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      onSaved && onSaved();
    } catch { /* 存储满或隐私模式，静默失败 */ }
  }, 220);
}

export function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* noop */ }
}
