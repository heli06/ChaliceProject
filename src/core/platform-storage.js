/**
 * 爱奇艺 Native Storage 适配：17.9.2+ 以 Storage.get / Storage.set 为主存储。
 * 启动前 await preloadStorage() 把数据读进缓存，业务侧仍按原有同步方式读取。
 * 无 Bridge / 低版本 / 调用抛错或回调 error 时降级 localStorage。
 */
const KEYS = [
  'chalice.ch1.save.v1',
  'chalice.ch1.meta.v1',
  'chalice.sfx',
  'chalice.bgm'
];

const cache = new Map();
const BRIDGE_TIMEOUT = 1000;

function hasBridge() {
  return typeof window !== 'undefined'
    && typeof window.iqiyi === 'object'
    && typeof window.iqiyi.nativeCallback === 'function';
}

function localGet(key) {
  try { return window.localStorage.getItem(key) || ''; } catch { return ''; }
}

function localSet(key, value) {
  try { window.localStorage.setItem(key, value); } catch { /* noop */ }
}

function localRemove(key) {
  try { window.localStorage.removeItem(key); } catch { /* noop */ }
}

function nativeGet(key) {
  return new Promise((resolve) => {
    if (!hasBridge()) {
      resolve(localGet(key));
      return;
    }
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(localGet(key)), BRIDGE_TIMEOUT);
    try {
      window.iqiyi.nativeCallback('Storage', 'get', { key }, (data, error) => {
        if (error) { finish(localGet(key)); return; }
        // 成功但值为空：兼容升级前写在 localStorage 里的旧档
        finish(data && data.value ? data.value : localGet(key));
      });
    } catch {
      finish(localGet(key));
    }
  });
}

function nativeSet(key, value) {
  return new Promise((resolve) => {
    if (!hasBridge()) {
      localSet(key, value);
      resolve();
      return;
    }
    let settled = false;
    const finish = (fallback) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (fallback) localSet(key, value);
      resolve();
    };
    const timer = setTimeout(() => finish(true), BRIDGE_TIMEOUT);
    try {
      window.iqiyi.nativeCallback('Storage', 'set', { key, value }, (data, error) => {
        finish(!!error);
      });
    } catch {
      finish(true);
    }
  });
}

/** 启动前一次性读完业务键；必须 await 完再进游戏逻辑 */
export async function preloadStorage() {
  const entries = await Promise.all(KEYS.map(async (key) => [key, await nativeGet(key)]));
  for (const [key, value] of entries) cache.set(key, value);
}

/** 同步读缓存；未预加载的键临时走 localStorage */
export function storageGet(key) {
  if (!cache.has(key)) cache.set(key, localGet(key));
  return cache.get(key) || '';
}

/** 缓存立即生效，落盘走异步 Bridge；失败则写 localStorage */
export function storageSet(key, value) {
  cache.set(key, value);
  void nativeSet(key, value);
}

/** Native Storage 没有 remove：写空串代表删除，并清掉本地旧值 */
export function storageRemove(key) {
  cache.set(key, '');
  localRemove(key);
  void nativeSet(key, '');
}
