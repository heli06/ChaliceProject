/**
 * 开场：黑底上逐行浮出的独白。
 * 新游戏（或清档重开）时播放一次。
 * 全部文字出现前，点击 / 回车 / 空格 / Esc 都不生效，避免手快跳过还没读的内容；
 * 右上角「跳过」是明确操作，随时可用。
 */

import { hasSeen, markSeen } from '../core/meta.js';

let root, linesEl, skipBtn;
let done = null;
let ready = false;      // 所有文字是否已经展示完
let timers = [];

/* 节奏：第一行出现前 / 行与行之间 / 最后一行停住多久才允许"继续" / 之后自动退场 */
const LEAD = 650;
const STEP = 1150;
const READY_HOLD = 1100;
const AUTO_HOLD = 1900;

export function initPrologue(r) {
  root = r.root;
  linesEl = r.lines;
  skipBtn = r.skip;

  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    close(true);
  });
  root.addEventListener('click', () => close(false));
  window.addEventListener('keydown', (e) => {
    if (done && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) close(false);
  });

  return { play };

  /**
   * 退场：淡出 1.1s 后隐藏并回调
   * @param {boolean} force 跳过按钮 / 自动结束用，忽略"是否展示完"
   */
  function close(force) {
    if (!done) return;
    if (!force && !ready) return;
    markSeen('prologue');   // 看过一次，下次开新档才给跳过
    const cb = done;
    done = null;
    ready = false;
    timers.forEach(clearTimeout);
    timers = [];
    root.classList.remove('is-ready');
    root.classList.add('is-out');
    setTimeout(() => {
      root.hidden = true;
      root.classList.remove('is-out');
      cb();
    }, 1100);
  }

  /**
   * @param {string[]} copy 逐行出现的独白（空字符串代表分段停顿）
   * @param {() => void} onDone 退场结束后的回调
   */
  function play(copy, onDone) {
    timers.forEach(clearTimeout);
    timers = [];
    done = onDone || (() => {});
    ready = false;
    root.classList.remove('is-ready');

    root.classList.remove('is-out');
    root.hidden = false;
    // 第一次游玩不给跳过；看过一次之后才放出右上角按钮
    skipBtn.hidden = !hasSeen('prologue');
    linesEl.innerHTML = '';

    copy.forEach((text, i) => {
      const p = document.createElement('p');
      if (text) {
        p.textContent = text;
      } else {
        // 空行只用来分段/停顿，不占文字高度
        p.className = 'is-gap';
        p.setAttribute('aria-hidden', 'true');
      }
      linesEl.appendChild(p);
      timers.push(setTimeout(() => p.classList.add('show'), LEAD + i * STEP));
    });

    // 最后一行淡入完成，才放出"点击任意处继续"
    const last = copy.reduce((acc, t, i) => (t ? i : acc), 0);
    timers.push(setTimeout(() => {
      ready = true;
      root.classList.add('is-ready');
    }, LEAD + last * STEP + READY_HOLD));

    // 全部出现后再停一会儿，自动退场
    timers.push(setTimeout(() => close(true), LEAD + copy.length * STEP + AUTO_HOLD));
  }
}
