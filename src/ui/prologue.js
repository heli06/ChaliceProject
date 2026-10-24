/**
 * 开场：黑底上逐行浮出的独白。
 * 新游戏（或清档重开）时播放一次，点击任意处 / 跳过按钮 / 回车 可提前结束。
 */

let root, linesEl, skipBtn;
let done = null;
let timers = [];

export function initPrologue(r) {
  root = r.root;
  linesEl = r.lines;
  skipBtn = r.skip;

  skipBtn.addEventListener('click', close);
  root.addEventListener('click', close);
  window.addEventListener('keydown', (e) => {
    if (done && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) close();
  });

  return { play };

  /** 退场：淡出 1.1s 后隐藏并回调 */
  function close() {
    if (!done) return;
    const cb = done;
    done = null;
    timers.forEach(clearTimeout);
    timers = [];
    root.classList.add('is-out');
    setTimeout(() => {
      root.hidden = true;
      root.classList.remove('is-out');
      cb();
    }, 1100);
  }

  /**
   * @param {string[]} copy 逐行出现的独白
   * @param {() => void} onDone 退场结束后的回调
   */
  function play(copy, onDone) {
    timers.forEach(clearTimeout);
    timers = [];
    done = onDone || (() => {});

    root.classList.remove('is-out');
    root.hidden = false;
    linesEl.innerHTML = '';

    copy.forEach((text, i) => {
      const p = document.createElement('p');
      p.textContent = text;
      linesEl.appendChild(p);
      timers.push(setTimeout(() => p.classList.add('show'), 500 + i * 900));
    });

    // 全部出现后再停一会儿，不急着把画面抽走
    timers.push(setTimeout(close, 500 + copy.length * 900 + 1700));
  }
}
