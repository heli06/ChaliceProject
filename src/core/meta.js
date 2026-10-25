/**
 * 跨周目的收集存档：结局图鉴 / 成就。
 * 和 chalice.ch1.save.v1 分开存，所以 ?reset=1 / 重新开始不会清掉收集。
 */
export const META_KEY = 'chalice.ch1.meta.v1';

const empty = () => ({ endings: {}, achievements: {}, firstEnding: false });

export function loadMeta() {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return empty();
    const data = JSON.parse(raw);
    return {
      endings: (data && data.endings) || {},
      achievements: (data && data.achievements) || {},
      firstEnding: !!(data && data.firstEnding)
    };
  } catch {
    return empty();
  }
}

export function saveMeta(meta) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch { /* 隐私模式 / 存储满：静默失败 */ }
}

export function clearMeta() {
  try { localStorage.removeItem(META_KEY); } catch { /* noop */ }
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
