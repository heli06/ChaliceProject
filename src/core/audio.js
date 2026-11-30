/**
 * 音效总线（HTMLAudioElement 池化）
 * 音频来自 assets/audio（Lumimaker 免费音效 / CC0 / 自制，见 CREDITS.md）。
 * 首次用户交互后解锁播放，符合移动端自动播放策略。
 */
import { storageGet, storageSet } from './platform-storage.js';

const BASE = 'assets/audio/';

// 语义名 → 文件名
const SRC = {
  'ui-click':   'ui-click.mp3',
  'ui-hover':   'ui-hover.mp3',
  'pick-up':    'pick-up.mp3',
  'combine-ok': 'combine-ok.mp3',
  'denied':     'denied.mp3',
  'doc-open':   'doc-open.mp3',
  'doc-close':  'doc-close.mp3',
  'page-turn':  'page-turn.mp3',
  'paper-crush':'paper-crush.mp3',
  'lock-rod':   'lock-rod.mp3',
  'lock-open':  'lock-open.mp3',
  'fire-ignite':'fire-ignite.mp3',
  'grind':      'grind.mp3',
  'grind-2':    'grind-2.mp3',
  'steam':      'steam.mp3',
  'fire-loop':  'fire-loop.mp3',
  'chant':      'chant.mp3',
  'chant-dark': 'chant-dark.mp3',
  'whiteout':   'whiteout.mp3',
  'hum':        'hum.mp3',
  'wind':       'wind.mp3',
  'wind-2':     'wind-2.mp3',
  'wind-3':     'wind-3.mp3',
  'brass-tick': 'brass-tick.mp3',
  'brass-lock': 'brass-lock.mp3',
  'brass-ring': 'brass-ring.mp3',
  'bead-set':   'bead-set.mp3',
  'blade-draw': 'blade-draw.mp3',
  'blade-stab': 'blade-stab.mp3',
  'alarm':      'alarm.mp3',
  // 开场闪回：保留的合成音 + Lumimaker 免费音效（见 CREDITS.md）
  'flash-mud': 'flash-mud.mp3',
  'flash-breath': 'flash-breath.mp3',
  'flash-crack': 'flash-crack.mp3',
  'flash-armor': 'flash-armor.mp3',
  'flash-tinnitus': 'flash-tinnitus.mp3',
  'flash-heart': 'flash-heart.mp3',
  '战场刀剑碰撞': '战场刀剑碰撞.mp3',
  '战场阔剑撞铁': '战场阔剑撞铁.mp3',
  '战场重拳': '战场重拳.mp3',
  '战场重锤木': '战场重锤木.mp3',
  '战场湿击': '战场湿击.mp3',
  '战场人群脚步': '战场人群脚步.mp3',
  '战场人群呼喊': '战场人群呼喊.mp3',
  '战马马鞍响动': '战马马鞍响动.mp3',
  '战马嘶鸣': '战马嘶鸣.mp3',
  '马蹄涉水奔跑': '马蹄涉水奔跑.mp3',
  '大炮开火': '大炮开火.mp3',
  '马喷鼻息': '马喷鼻息.mp3',
  '箭矢破空': '箭矢破空.mp3',
  '箭矢远射': '箭矢远射.mp3',
  '弓弦弹开': '弓弦弹开.mp3',
  '木车吱呀': '木车吱呀.mp3',
  '木车拖拽': '木车拖拽.mp3',
  '木车震动': '木车震动.mp3',
  'bgm-explore':'bgm-explore.mp3',
  // 试听候选：当前默认是「凄笑的大提琴」，其余留着备选
  'bgm-cathedral': 'candidates/bgm-cathedral.mp3',
  'bgm-shadows':   'candidates/bgm-shadows.mp3',
  'bgm-forest':    'candidates/bgm-forest.mp3',
  'bgm-凄笑的大提琴': 'candidates/bgm-凄笑的大提琴.mp3',
  'bgm-入夜后的野外丛林': 'candidates/bgm-入夜后的野外丛林.mp3'
};

const cache = new Map();   // name -> Audio（循环用）
const SFX_KEY = 'chalice.sfx';
const BGM_KEY = 'chalice.bgm';
const readOn = (key) => {
  // 存储被禁用时默认开，别让音频模块把整页带崩
  try { return storageGet(key) !== '0'; } catch { return true; }
};

let unlocked = false;
let unlocking = false;
let sfxOn = readOn(SFX_KEY);   // 音效 / 环境音
let bgmOn = readOn(BGM_KEY);   // 背景音乐

function el(name) {
  if (!cache.has(name)) {
    const a = new Audio(BASE + SRC[name]);
    a.preload = 'auto';
    cache.set(name, a);
  }
  return cache.get(name);
}

/** 预热一个音频文件：只下载/解码，不播放，不占用 BGM / 循环槽 */
export function preload(name) {
  if (!SRC[name]) return;
  const a = el(name);
  a.preload = 'auto';
  try { a.load(); } catch { /* 老浏览器忽略即可 */ }
}

/* ---------------- 首幕关键音频：fetch 预热，绕过移动端 preload 限制 ---------------- */
const prefetched = new Set();
const prefetchQueue = [];
let prefetching = 0;
const PREFETCH_CONCURRENCY = 4;

/** 在标题页/空闲时预取关键音频；全部走浏览器 HTTP 缓存，不阻塞开始 */
export function prefetch(names = []) {
  for (const name of names) {
    if (!SRC[name] || prefetched.has(name)) continue;
    prefetched.add(name);
    prefetchQueue.push(name);
  }
  pumpPrefetch();
}

function pumpPrefetch() {
  while (prefetching < PREFETCH_CONCURRENCY && prefetchQueue.length) {
    const name = prefetchQueue.shift();
    prefetching += 1;
    fetch(BASE + SRC[name], { cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .catch((err) => {
        prefetched.delete(name);
        console.warn(`[audio] prefetch failed: ${name}`, err?.message || err);
      })
      .finally(() => {
        prefetching -= 1;
        pumpPrefetch();
      });
  }
}

/** 首次点击时调用，解锁移动端音频；失败不标记已解锁，下一次手势重试 */
export function unlockAudio() {
  if (unlocked || unlocking) return;
  unlocking = true;
  // 播放一个静音片段完成解锁
  const a = el('ui-click');
  const v = a.volume;
  a.volume = 0;
  a.play()
    .then(() => {
      unlocked = true;
      a.pause();
      a.currentTime = 0;
      a.volume = v;
      kickPending();
      flushGestureCallbacks();
    })
    .catch((err) => {
      a.volume = v;
      console.warn('[audio] unlock failed', err?.name || err);
      armGesture();
    })
    .finally(() => {
      unlocking = false;
    });
  resumeBgm();
}

/* ---------------- 自动播放被拦截：等第一次用户手势再拉起来 ---------------- */
const pendingPlay = new Map();   // node -> 'bgm' | 'loop'
const gestureCallbacks = new Set(); // 循环音效等需要在手势后重试的回调
let gestureArmed = false;

function kickPending() {
  [...pendingPlay].forEach(([node, kind]) => {
    pendingPlay.delete(node);
    if (kind === 'bgm' ? !bgmOn : !sfxOn) return;
    if (!node.paused) return;
    node.play().catch(() => { pendingPlay.set(node, kind); armGesture(); });
  });
  if (pendingPlay.size) armGesture();
}

function flushGestureCallbacks() {
  const callbacks = [...gestureCallbacks];
  gestureCallbacks.clear();
  callbacks.forEach((fn) => {
    try { fn(); } catch (err) { console.warn('[audio] gesture retry failed', err); }
  });
}

/** 给循环音效一个“下一次用户手势再试一次”的机会 */
export function onNextGesture(fn) {
  if (typeof fn !== 'function') return;
  gestureCallbacks.add(fn);
  armGesture();
}

function armGesture() {
  if (gestureArmed) return;
  gestureArmed = true;
  const events = ['pointerdown', 'keydown', 'touchstart'];
  const handler = () => {
    gestureArmed = false;
    events.forEach(ev => document.removeEventListener(ev, handler, true));
    if (!unlocked) {
      // 解锁本身失败时，这次手势先重新解锁；成功后统一跑回调 / 补 BGM
      unlockAudio();
      return;
    }
    kickPending();
    flushGestureCallbacks();
  };
  events.forEach(ev => document.addEventListener(ev, handler, true));
}

/** 循环类音频（BGM / 底噪）被拦截时记下来，用户一碰屏幕就补播 */
function safePlay(node, kind) {
  const p = node.play();
  if (p && typeof p.catch === 'function') {
    p.catch(() => { pendingPlay.set(node, kind); armGesture(); });
  }
}

/* ---------------- 一次性音效 ---------------- */
/** 正在播的一次性音效：node -> channel，播完自动移除，供 cutSfx 定点清理 */
const live = new Map();

/** 圣咏等过场只留给一个通道：期间其他音效/BGM 恢复一律让路 */
let soloChannel = null;

export function enterSolo(channel) {
  soloChannel = channel || null;
  if (!soloChannel) return;
  // 停掉正在播的其他一次性音效，以及场景底噪 / 标题环境音；BGM 交由 bgm() 守卫
  [...live].forEach(([node, ch]) => {
    if (ch === soloChannel) return;
    live.delete(node);
    try { node.pause(); node.currentTime = 0; } catch { /* noop */ }
  });
  stopLoop();
  stopAmbience({ fade: 0 });
}

export function exitSolo() {
  soloChannel = null;
}

export function play(name, { volume = 0.7, rate = 1, channel = '' } = {}) {
  if (!sfxOn || !SRC[name]) return;
  // 独占通道之外的声音直接不放
  if (soloChannel && channel !== soloChannel) return;
  const node = el(name).cloneNode();
  node.volume = Math.max(0, Math.min(1, volume));
  node.playbackRate = rate;
  live.set(node, channel);
  const drop = () => live.delete(node);
  node.addEventListener('ended', drop);
  node.addEventListener('error', () => {
    drop();
    console.warn(`[audio] load failed: ${name}`, node.error?.code || '');
  });
  node.play().catch((err) => {
    drop();
    if (err?.name !== 'AbortError') {
      console.warn(`[audio] play failed: ${name}`, err?.name || err);
    }
  });
  // 同一个手势里先把被音效抢走的 BGM 拉回来；异步暂停再由 pause 监听兜底
  resumeBgm();
}

/**
 * 掐掉正在播的一次性音效。channel 省略/传 null 表示全掐。
 * 淡出比直接 pause 干净，不会在长音效尾巴上“啪”一声。
 */
export function cutSfx(channel, { fade = 140 } = {}) {
  const targets = [];
  live.forEach((ch, node) => {
    if (channel == null || ch === channel) targets.push(node);
  });
  targets.forEach((node) => live.delete(node));
  if (!targets.length) return;

  const stop = (node) => { node.pause(); node.currentTime = 0; };
  if (fade <= 0) {
    targets.forEach(stop);
    return;
  }

  const from = targets.map((node) => node.volume);
  const steps = 5;
  let i = 0;
  const timer = setInterval(() => {
    i += 1;
    const k = 1 - i / steps;
    targets.forEach((node, j) => { node.volume = Math.max(0, from[j] * k); });
    if (i >= steps) { clearInterval(timer); targets.forEach(stop); }
  }, Math.max(16, fade / steps));
}

/** 循环底噪（烛火等），同一时刻只保留一路 */
let loopNode = null;
let loopName = null;
let loopWant = null;       // 记住"本该在播"的底噪，开关重新打开后可恢复

let loopRamp = null;
/** 面板接管时压住场景底噪：渲染再勤也拉不起来 */
let sceneMuted = false;

export function setSceneMuted(v) {
  sceneMuted = !!v;
  if (sceneMuted) killLoop();
}

function killLoop() {
  clearInterval(loopRamp);
  loopRamp = null;
  if (loopNode) {
    pendingPlay.delete(loopNode);
    loopNode.pause();
    loopNode = null;
    loopName = null;
  }
}

/** 底噪淡入：从别的界面回到场景时，别让烛火声突然闯进来 */
function fadeLoop(node, target, dur = 460) {
  clearInterval(loopRamp);
  const steps = Math.max(1, Math.round(dur / 50));
  let i = 0;
  node.volume = 0;
  loopRamp = setInterval(() => {
    i += 1;
    node.volume = Math.min(target, target * (i / steps));
    if (i >= steps) { clearInterval(loopRamp); loopRamp = null; node.volume = target; }
  }, 50);
}

export function loop(name, { volume = 0.28 } = {}) {
  if (soloChannel) return;
  loopWant = { name, volume };
  if (sceneMuted) return;
  if (loopName === name && loopNode && !loopNode.paused) return;
  killLoop();
  if (!sfxOn || !SRC[name]) return;
  const node = el(name).cloneNode();
  node.loop = true;
  node.volume = 0;
  safePlay(node, 'loop');
  resumeBgm();
  loopNode = node;
  loopName = name;
  fadeLoop(node, volume);
}
export function stopLoop() {
  loopWant = null;
  killLoop();
}

/* ---------------- 标题页环境音：独立通道 ---------------- */
/**
 * 不占用 loop() 的单槽（场景每次 audioLoop 都会 stopLoop），也不占 BGM。
 * 标题页只有这一路声音：风。
 */
let ambienceNode = null;
let ambienceName = null;
let ambienceRamp = null;

export function ambience(name, { volume = 0.06, fade = 2400 } = {}) {
  if (soloChannel || !SRC[name]) return;
  if (ambienceName === name && ambienceNode && !ambienceNode.paused) return;
  stopAmbience({ fade: 0 });
  if (!sfxOn) return;
  const node = el(name).cloneNode();
  node.loop = true;
  node.volume = 0;
  safePlay(node, 'ambience');
  resumeBgm();
  ambienceNode = node;
  ambienceName = name;

  clearInterval(ambienceRamp);
  const steps = Math.max(1, Math.round(fade / 60));
  let i = 0;
  ambienceRamp = setInterval(() => {
    i += 1;
    node.volume = Math.min(volume, volume * (i / steps));
    if (i >= steps) { clearInterval(ambienceRamp); ambienceRamp = null; node.volume = volume; }
  }, 60);
}

export function stopAmbience({ fade = 1200 } = {}) {
  clearInterval(ambienceRamp);
  ambienceRamp = null;
  const node = ambienceNode;
  ambienceNode = null;
  ambienceName = null;
  if (!node) return;
  pendingPlay.delete(node);
  if (fade <= 0) {
    node.pause();
    node.currentTime = 0;
    return;
  }
  const from = node.volume;
  const steps = Math.max(1, Math.round(fade / 60));
  let i = 0;
  const timer = setInterval(() => {
    i += 1;
    node.volume = Math.max(0, from * (1 - i / steps));
    if (i >= steps) {
      clearInterval(timer);
      node.pause();
      node.currentTime = 0;
    }
  }, 60);
}

/* ---------------- 背景音乐 ---------------- */
let bgmNode = null;
let bgmName = null;
let bgmRamp = null;
let bgmResumeTimer = null;
let bgmResumeAt = 0;

/** BGM 被音效 / 平台抢占暂停后，从原位置拉回来；用户关掉音乐或已切歌时不动 */
export function resumeBgm() {
  if (soloChannel) return;
  if (!bgmOn || !bgmName || !bgmNode || !bgmNode.paused) return;
  safePlay(bgmNode, 'bgm');
}

/** 监听 BGM 的 pause：平台常在新音效开始时把旧媒体暂停，稍后再试一次 */
function watchBgm(node) {
  if (node.__bgmWatched) return;
  node.__bgmWatched = true;
  node.addEventListener('pause', () => {
    if (!bgmOn || !bgmName || bgmNode !== node) return;
    clearTimeout(bgmResumeTimer);
    bgmResumeTimer = setTimeout(() => {
      if (!bgmOn || !bgmName || bgmNode !== node || !node.paused) return;
      if (Date.now() - bgmResumeAt < 500) return;
      bgmResumeAt = Date.now();
      resumeBgm();
    }, 90);
  });
}

/** 音量渐变（用定时器改 volume，简单但足够顺滑） */
function rampTo(node, target, duration, onDone) {
  clearInterval(bgmRamp);
  const from = node.volume;
  const steps = Math.max(1, Math.round(duration / 60));
  let i = 0;
  bgmRamp = setInterval(() => {
    i += 1;
    const k = Math.min(1, i / steps);
    node.volume = Math.max(0, Math.min(1, from + (target - from) * k));
    if (k >= 1) { clearInterval(bgmRamp); onDone && onDone(); }
  }, 60);
}

/**
 * 切换 BGM（带淡入淡出）。传 null 表示停止。
 * 同一首重复调用不会重播，可放心在每次渲染时调用。
 */
export function bgm(name, { volume = 0.16, fade = 1800 } = {}) {
  // 圣咏独占期间不切 BGM、也不让 audioLoop 把它停掉或恢复；当前曲目保持原状
  if (soloChannel) return;
  if (bgmName === name) {
    // 同名不代表还在播：平台可能刚被音效抢了音频会话
    if (name && bgmOn && bgmNode && bgmNode.paused) resumeBgm();
    return;
  }
  bgmName = name;
  bgmResumeAt = 0;
  clearTimeout(bgmResumeTimer);

  // 旧曲淡出
  if (bgmNode) {
    const old = bgmNode;
    bgmNode = null;
    pendingPlay.delete(old);
    clearInterval(bgmRamp);
    rampTo(old, 0, 700, () => old.pause());
  }
  if (!name || !bgmOn || !SRC[name]) return;

  const node = el(name).cloneNode();
  node.loop = true;
  node.volume = 0;
  bgmNode = node;
  watchBgm(node);
  // 刷新后没有用户手势，浏览器会拒绝播放：记下来，首次点击时补上
  safePlay(node, 'bgm');
  rampTo(node, volume, fade);
}

export function stopBgm() { bgm(null); }

/** 立刻掐断 BGM（不淡出）：尾声「圣咏戛然而止」用这个 */
export function cutBgm() {
  clearInterval(bgmRamp);
  bgmName = null;
  if (bgmNode) {
    pendingPlay.delete(bgmNode);
    bgmNode.pause();
    bgmNode.currentTime = 0;
    bgmNode = null;
  }
}

export function isSfxOn() { return sfxOn; }
export function isBgmOn() { return bgmOn; }

/** 存储预加载完成后重新读取开关，避免启动时的值来自降级存储 */
export function syncStorageFlags() {
  sfxOn = readOn(SFX_KEY);
  bgmOn = readOn(BGM_KEY);
}

/** 音效开关：关掉时同时停掉底噪，重新打开会接着放 */
export function toggleSfx() {
  sfxOn = !sfxOn;
  // 存储被禁只影响“记住开关”，不影响本次操作
  storageSet(SFX_KEY, sfxOn ? '1' : '0');
  if (!sfxOn) cutSfx(null, { fade: 0 });
  const want = loopWant;
  killLoop();
  if (sfxOn && want) loop(want.name, { volume: want.volume });
  return sfxOn;
}

/** 音乐开关：关掉时暂停当前曲目，重新打开会淡入恢复 */
export function toggleBgm() {
  bgmOn = !bgmOn;
  storageSet(BGM_KEY, bgmOn ? '1' : '0');
  if (!bgmOn) {
    if (bgmNode) {
      clearInterval(bgmRamp);
      pendingPlay.delete(bgmNode);
      bgmNode.pause();
      bgmNode = null;
    }
  } else if (bgmName) {
    const want = bgmName;
    bgmName = null;          // 骗过 bgm() 的幂等判断，重新拉起
    bgm(want);
  }
  return bgmOn;
}

/* 平台/音效抢占后，用户再次点击或回到页面时把 BGM 拉回来。
   click 用冒泡，让“关音乐”按钮先改 bgmOn，再轮到恢复检查。 */
document.addEventListener('click', resumeBgm);
window.addEventListener('focus', resumeBgm);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) resumeBgm();
});

/* 仅测试页注入：模拟平台暂停 BGM / 触发音效，生产环境不暴露 */
if (typeof window !== 'undefined' && window.__CHALICE_TEST__) {
  window.__audioDebug = {
    state: () => ({
      on: bgmOn,
      name: bgmName,
      node: !!bgmNode,
      paused: !bgmNode || bgmNode.paused,
      t: bgmNode?.currentTime || 0,
      solo: soloChannel,
      live: [...live].map(([node, channel]) => ({ channel, paused: !!node.paused }))
    }),
    pauseBgm: () => { if (bgmNode) bgmNode.pause(); },
    playSfx: (name = 'ui-click') => play(name)
  };
}
