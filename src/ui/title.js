/**
 * 标题起始页：在开场独白之前。
 * 只负责标题页的显示 / 按钮 / 设置 / 重开确认；
 * 开始、继续、档案的业务回调由 main.js 传进来。
 */
import * as audio from '../core/audio.js';

let root = null;
let handlers = {};
let els = null;
let firstEnding = false;
let pendingStart = null;   // 竖屏点开始后，等用户横过来再执行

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
}

function hide(cb) {
  if (!root) { cb?.(); return; }
  // 先启动下面的闪回/游戏，再让标题淡出；避免标题淡完露出内帐
  root.classList.remove('is-on');
  cb?.();
  setTimeout(() => {
    root.hidden = true;
  }, 680);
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
    if (!window.matchMedia('(orientation: portrait)').matches) {
      fn();
      return;
    }
    pendingStart = fn;
    document.body.classList.add('is-title-blocked');
  };

  const orientation = window.matchMedia('(orientation: portrait)');
  const onOrientation = () => {
    if (!orientation.matches && pendingStart) {
      document.body.classList.remove('is-title-blocked');
      const fn = pendingStart;
      pendingStart = null;
      fn();
    }
  };
  if (orientation.addEventListener) orientation.addEventListener('change', onOrientation);
  else orientation.addListener(onOrientation);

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
    handlers.onNew?.();
    els.start.hidden = false;
    els.continue.hidden = true;
    els.newGame.hidden = true;
    els.archive.hidden = !firstEnding;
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

  return { show: showTitle, hide: () => hide(), isOpen: () => !!root && !root.hidden };
}

export function showTitle({ hasSave = false, firstEnding: hasFirstEnding = false } = {}) {
  if (!root) return;
  firstEnding = !!hasFirstEnding;
  els.start.hidden = hasSave;
  els.continue.hidden = !hasSave;
  els.newGame.hidden = !hasSave;
  els.archive.hidden = !firstEnding;
  els.confirm.hidden = true;
  els.settingsPanel.hidden = true;
  syncAudio();
  root.hidden = false;
  void root.offsetWidth;
  root.classList.add('is-on');
  (hasSave ? els.continue : els.start).focus({ preventScroll: true });
}
