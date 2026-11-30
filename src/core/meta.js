/**
 * 跨周目的收集存档：结局图鉴 / 成就。
 * 和 chalice.ch1.save.v1 分开存，所以 ?reset=1 / 重新开始不会清掉收集。
 */
import { storageGet, storageSet, storageRemove } from './platform-storage.js';

export const META_KEY = 'chalice.ch1.meta.v1';

const empty = () => ({ endings: {}, achievements: {}, firstEnding: false, seen: {} });

export function loadMeta() {
  try {
    const raw = storageGet(META_KEY);
    if (!raw) return empty();
    const data = JSON.parse(raw);
    return {
      endings: (data && data.endings) || {},
      achievements: (data && data.achievements) || {},
      firstEnding: !!(data && data.firstEnding),
      seen: (data && data.seen) || {}
    };
  } catch {
    return empty();
  }
}

export function saveMeta(meta) {
  try {
    storageSet(META_KEY, JSON.stringify(meta));
  } catch { /* 隐私模式 / 存储满：静默失败 */ }
}

export function clearMeta() {
  storageRemove(META_KEY);
}

export function unlockEnding(id) {
  const meta = loadMeta();
  meta.endings[id] = true;
  meta.firstEnding = true;
  saveMeta(meta);
  return meta;
}

export function unlockAchievement(id) {
  const meta = loadMeta();
  meta.achievements[id] = true;
  saveMeta(meta);
  return meta;
}

export const hasEnding = (id) => !!loadMeta().endings[id];
export const hasAchievement = (id) => !!loadMeta().achievements[id];
export const firstEndingDone = () => !!loadMeta().firstEnding;

/**
 * 演出是否看过一次（跨周目）。第一次游玩时用来藏掉「跳过」，
 * 之后再开新档才把跳过按钮放出来。
 */
export const hasSeen = (key) => !!loadMeta().seen[key];

export function markSeen(key) {
  const meta = loadMeta();
  if (meta.seen[key]) return;
  meta.seen = { ...meta.seen, [key]: true };
  saveMeta(meta);
}
