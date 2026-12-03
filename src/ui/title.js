/**
 * 标题起始页：在开场独白之前。
 * 只负责标题页的显示 / 按钮 / 设置 / 重开确认；
 * 开始、继续、档案的业务回调由 main.js 传进来。
 */
import * as audio from '../core/audio.js';
import { IS_IQIYI } from '../core/iqiyi.js';

let root = null;
let handlers = {};
let els = null;
let firstEnding = false;
let pendingStart = null;   // 竖屏点开始后，等用户横过来再执行
let blockedTimer = null;   // 等横屏时的轻量轮询：有些 WebView 不派发 orientation change

/** 爱奇艺包固定横屏：跳过方向判断，普通包仍用视口宽高直接判 */
const isPortrait = () => (IS_IQIYI ? false : window.innerHeight > window.innerWidth);
/** 只有触屏才拦：电脑上窄高窗口不该被“请横置手机”挡住 */
const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

function clearBlocked() {
  pendingStart = null;
  clearInterval(blockedTimer);
  blockedTimer = null;
  document.body.classList.remove('is-title-blocked');
}

function tryStartPending() {
  if (!pendingStart || isPortrait()) return;
  const fn = pendingStart;
  clearBlocked();
  fn();
}

function syncAudio() {
  if (!els) return;
  const sfx = audio.isSfxOn();
  const bgm = audio.isBgmOn();
  const row = (btn, on) => {
    const b = btn?.querySelector('b');
    if (!btn || !b) return;
    btn.dataset.on = on ? '1' : '0';
    b.textContent = on ? '开' : '关';
    btn.setAttribute('aria-pressed', String(on));
  };
  row(els.sfx, sfx);
  row(els.bgm, bgm);
  // 标题页唯一的声音：风声，跟着「音效」开关走
  if (root && !root.hidden) {
    if (sfx) audio.ambience('wind-2', { volume: 0.055 });
    else audio.stopAmbience({ fade: 400 });
  }
}

function hide(cb) {
  if (!root) { cb?.(); return; }
  clearBlocked();
  audio.stopAmbience({ fade: 1400 });
  // 先启动下面的闪回/游戏，再让标题淡出；避免标题淡完露出内帐
  root.classList.remove('is-on');
  cb?.();
  setTimeout(() => {
    root.hidden = true;
  }, 680);
}

/** 鼠标视差：暖光跟着指针轻轻走；触屏和「减弱动效」下不启用 */
function initParallax() {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fine || reduce || !root) return;

  const X = 28;          // 光的横向行程（px）
  const Y = 16;          // 纵向行程
  let raf = 0;
  let tx = 0, ty = 0;    // 目标（-1 ~ 1）
  let cx = 0, cy = 0;    // 当前（插值后）

  const paint = () => {
    root.style.setProperty('--lx', `${(cx * X).toFixed(2)}px`);
    root.style.setProperty('--ly', `${(cy * Y).toFixed(2)}px`);
  };

  const step = () => {
    cx += (tx - cx) * 0.08;
    cy += (ty - cy) * 0.08;
    paint();
    if (Math.abs(tx - cx) > 0.0015 || Math.abs(ty - cy) > 0.0015) {
      raf = requestAnimationFrame(step);
    } else {
      cx = tx;
      cy = ty;
      paint();
      raf = 0;
    }
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(step); };

  root.addEventListener('pointermove', (e) => {
    if (root.hidden) return;
    const r = root.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width - .5) * 2;
    ty = ((e.clientY - r.top) / r.height - .5) * 2;
    kick();
  }, { passive: true });
  root.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
}

export function initTitle(r, callbacks = {}) {
  root = r.root;
  handlers = callbacks;
  els = {
    start: r.start,
    continue: r.continue,
    newGame: r.newGame,
    archive: r.archive,
    settings: r.settings,
    settingsPanel: r.settingsPanel,
    settingsClose: r.settingsClose,
    sfx: r.sfx,
    bgm: r.bgm,
    confirm: r.confirm,
    confirmYes: r.confirmYes,
    confirmNo: r.confirmNo
  };

  // 标题页是竖屏可读的，但游戏本体只支持横屏：
  // 竖屏点开始/继续时先停在标题页，提示横屏；横过来后自动继续。
  const startWhenLandscape = (fn) => {
    if (!isTouch() || !isPortrait()) {
      fn();
      return;
    }
    pendingStart = fn;
    document.body.classList.add('is-title-blocked');
    // 400ms 轮询兜底：部分 WebView 横过来后既不派发 matchMedia change，
    // 也不派发 orientationchange，只在另一个旋转方向上“碰巧”恢复。
    clearInterval(blockedTimer);
    blockedTimer = setInterval(tryStartPending, 400);
  };

  const onOrientation = () => tryStartPending();
  const orientation = window.matchMedia('(orientation: portrait)');
  if (orientation.addEventListener) orientation.addEventListener('change', onOrientation);
  else orientation.addListener(onOrientation);
  window.addEventListener('resize', onOrientation);
  window.addEventListener('orientationchange', onOrientation);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) onOrientation();
  });

  els.start.addEventListener('click', () => startWhenLandscape(() => hide(() => handlers.onStart?.())));
  els.continue.addEventListener('click', () => startWhenLandscape(() => hide(() => handlers.onContinue?.())));
  els.archive.addEventListener('click', () => handlers.onArchive?.());
  els.newGame.addEventListener('click', () => {
    els.confirm.hidden = false;
    els.settingsPanel.hidden = true;
  });
  els.confirmNo.addEventListener('click', () => { els.confirm.hidden = true; });
  els.confirmYes.addEventListener('click', () => {
    els.confirm.hidden = true;
    // 确认后直接进新游戏；竖屏时先等玩家把手机横过来
    startWhenLandscape(() => handlers.onNew?.());
  });

  // 回车 / 空格 = 开始（设置或确认层开着、焦点在按钮上时不抢键盘）
  window.addEventListener('keydown', (e) => {
    if (!root || root.hidden) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (!els.settingsPanel.hidden || !els.confirm.hidden) return;
    const t = e.target;
    if (t instanceof Element && t.closest('button, a, input, select, textarea')) return;
    const btn = els.continue.hidden ? els.start : els.continue;
    if (btn.hidden) return;
    e.preventDefault();
    btn.click();
  });

  els.settings.addEventListener('click', () => {
    els.settingsPanel.hidden = !els.settingsPanel.hidden;
    els.confirm.hidden = true;
    syncAudio();
  });
  els.settingsClose.addEventListener('click', () => { els.settingsPanel.hidden = true; });
  els.sfx.addEventListener('click', () => {
    audio.toggleSfx();
    audio.play('ui-click', { volume: 0.5 });
    syncAudio();
  });
  els.bgm.addEventListener('click', () => {
    audio.toggleBgm();
    audio.play('ui-click', { volume: 0.5 });
    syncAudio();
  });

  initParallax();

  return { show: showTitle, hide: () => hide(), isOpen: () => !!root && !root.hidden };
}

export function showTitle({ hasSave = false, firstEnding: hasFirstEnding = false } = {}) {
  if (!root) return;
  clearBlocked();
  firstEnding = !!hasFirstEnding;
  els.start.hidden = hasSave;
  els.continue.hidden = !hasSave;
  els.newGame.hidden = !hasSave;
  els.archive.hidden = !firstEnding;
  els.confirm.hidden = true;
  els.settingsPanel.hidden = true;
  root.hidden = false;
  syncAudio();
  void root.offsetWidth;
  root.classList.add('is-on');
  (hasSave ? els.continue : els.start).focus({ preventScroll: true });
}
