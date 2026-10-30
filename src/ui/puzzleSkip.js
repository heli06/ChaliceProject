/**
 * 小游戏跳过兜底：
 * - 首次游玩显示「60秒后可跳过」，每秒更新；
 * - 到 0 才可点击「跳过」；
 * - 已通关（调用方传 immediate）直接显示「跳过」；
 * - 跳过由各小游戏决定，通常不授予成就。
 */
export function startPuzzleSkip({ button, seconds = 60, immediate = false, onSkip } = {}) {
  if (!button) return () => {};

  let ready = false;
  let timer = 0;
  let deadline = 0;
  let lastShown = -1;
  let cleaned = false;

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
    button.classList.remove('is-counting');
    button.classList.add('is-ready');
    button.setAttribute('aria-label', '跳过小游戏');
  };

  const update = () => {
    if (cleaned) return;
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
    button.textContent = `${left}秒后可跳过`;
    button.classList.add('is-counting');
  };

  const click = () => {
    if (!ready || cleaned) return;
    cleanup();
    onSkip?.();
  };

  button.addEventListener('click', click);

  if (immediate) {
    showReady();
    return cleanup;
  }

  button.disabled = true;
  button.classList.add('is-counting');
  button.textContent = `${seconds}秒后可跳过`;
  deadline = Date.now() + seconds * 1000;
  lastShown = seconds;
  timer = setInterval(update, 250);
  return cleanup;
}
