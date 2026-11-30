/**
 * 小游戏跳过兜底：
 * - 首次游玩显示「60秒后可跳过」，每秒更新；
 * - 到 0 才可点击「跳过」；
 * - 已通关（调用方传 immediate）直接显示「跳过」；
 * - 爱奇艺包倒计时期间按钮改为「看广告跳过」，看完广告立即放行；
 * - 跳过由各小游戏决定，通常不授予成就。
 */
import { IS_IQIYI, lockLandscape, requestRewardAd } from '../core/iqiyi.js';
import { toast } from './toast.js';

export function startPuzzleSkip({ button, seconds = 60, immediate = false, onSkip } = {}) {
  if (!button) return () => {};

  let ready = false;
  let timer = 0;
  let deadline = 0;
  let lastShown = -1;
  let cleaned = false;
  let adBusy = false;
  const adMode = IS_IQIYI && !immediate;

  button.classList.add('puzzle-skip-btn');
  button.hidden = false;
  button.removeAttribute('aria-hidden');

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(timer);
    timer = 0;
    button.removeEventListener('click', click);
  };

  const showReady = () => {
    if (ready || cleaned) return;
    ready = true;
    clearInterval(timer);
    timer = 0;
    button.disabled = false;
    button.textContent = '跳过';
    button.classList.remove('is-counting', 'is-ad');
    button.classList.add('is-ready');
    button.setAttribute('aria-label', '跳过小游戏');
  };

  const update = () => {
    if (cleaned || adBusy) return;
    if (!button.isConnected) {
      cleanup();
      return;
    }
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (left <= 0) {
      showReady();
      return;
    }
    if (left === lastShown) return;
    lastShown = left;
    button.textContent = adMode ? `看广告跳过 · ${left}s` : `${left}秒后可跳过`;
    button.classList.add('is-counting');
  };

  const click = async () => {
    if (cleaned) return;
    if (ready) {
      cleanup();
      onSkip?.();
      return;
    }
    if (!adMode || adBusy) return;

    adBusy = true;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = '广告播放中…';
    const ad = await requestRewardAd();
    if (cleaned) return;
    adBusy = false;
    button.disabled = false;
    button.textContent = label;
    if (!ad.ok) {
      if (ad.code !== 'busy') toast(ad.text, 'info');
      return;
    }
    lockLandscape();
    cleanup();
    onSkip?.();
  };

  button.addEventListener('click', click);

  if (immediate) {
    showReady();
    return cleanup;
  }

  button.classList.add('is-counting');
  if (adMode) {
    button.disabled = false;
    button.classList.add('is-ad');
    button.textContent = '看广告跳过';
    button.setAttribute('aria-label', '看广告跳过小游戏');
  } else {
    button.disabled = true;
    button.textContent = `${seconds}秒后可跳过`;
  }
  deadline = Date.now() + seconds * 1000;
  lastShown = seconds;
  timer = setInterval(update, 250);
  return cleanup;
}
