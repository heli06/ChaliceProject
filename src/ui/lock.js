/**
 * 拼豆保险箱（包铁皮的橡木箱）
 *
 * 玩法不变：用染色的铁棍在箱盖的绒面托盘里拼出晨曦派旗上的圣杯。
 * 这一版只做表现与手感：
 *   - 箱盖是橡木 + 铁包边，托盘下沉、每格是个圆坑，珠子有高光圈和投影；
 *   - 钉死的珠子多一圈黄铜压环和铆钉，一眼看出拔不动；
 *   - 点一下放、再点一下拔，不用拖；悬停先给一颗半透明的预演珠；
 *   - 支持键盘（方向键移格、1/2/3 选色、空格放/拔、退格拔）、Ctrl+Z 撤销；
 *   - 失败时只让放错的珠子轻轻抬一下，不整盘抖；
 *   - 成功时珠子从中间往外一闪，锁扣翻开。
 *
 * 判定与数据都在 data/lock.js，这里不改规则。
 */
import {
  LOCK_COLS, LOCK_ROWS, LOCK_TARGET, LOCK_COLORS,
  LOCK_LEFT, LOCK_IS_GIVEN, LOCK_REVEAL_AFTER
} from '../data/lock.js';
import { hasAchievement } from '../core/meta.js';
import { lockLandscape, requestRewardAd } from '../core/iqiyi.js';
import { startPuzzleSkip } from './puzzleSkip.js';
import { toast } from './toast.js';

let ctx = null;
let panelEl = null;
let modalEl = null;
let closeModal = () => {};

/** 当前打开的这一盘（全局 Ctrl+Z 用） */
let active = null;

export function initLock(deps) {
  ctx = deps.ctx;
  panelEl = deps.panelEl;
  modalEl = deps.modalEl;
  closeModal = deps.closeModal;

  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || String(e.key).toLowerCase() !== 'z') return;
    if (!modalEl || modalEl.dataset.open !== 'true' || panelEl.dataset.kind !== 'lock') return;
    e.preventDefault();
    active?.undo();
  });
}

export function openLock({ tries = 0, completed = false, onFail, onSolved } = {}) {
  ctx.play('doc-open', { volume: 0.5 });
  ctx.prefetchAudio?.(['lock-rod', 'lock-open', 'bead-set', 'brass-tick', 'brass-lock', 'denied', 'ui-click']);
  panelEl.dataset.kind = 'lock';
  active = null;

  const colors = Object.entries(LOCK_COLORS);
  const HINT_PLAY = '下方选择铁棍的颜色，把它们都填进格子，拼成正确的图案。';
  const HINT_DONE = '你已经开过箱子了。想再玩一遍，可以重置。';
  // 之前解开过（成就作凭据）：这一周目直接给一个开箱入口，不用再拼一遍
  const canSkip = !completed && hasAchievement('lock');
  const hasTimedSkip = !completed && !canSkip;
  let skipGate = null;
  const state = {
    cells: completed ? [...LOCK_TARGET] : LOCK_TARGET.map((key, i) => (LOCK_IS_GIVEN(i) ? key : null)),
    fails: tries,
    selected: null,
    undo: [],
    focus: 0,
    done: !!completed
  };

  panelEl.innerHTML = `
    <div class="sheet sheet--lock${hasAchievement('lock') ? ' sheet--lock-seen' : ''}" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">包铁皮的橡木箱</h2>
      <div class="sheet__rule"></div>
      <div class="sheet__body">
      <div class="lock">
        <div class="lock__lid">
          <div class="lock__grid" style="--cols:${LOCK_COLS}" role="grid" aria-label="箱盖上的拼豆方格"></div>
          <span class="lock__hasp" aria-hidden="true"></span>
        </div>
        <div class="lock__side">
          <p class="inspect__hint">${completed ? HINT_DONE : HINT_PLAY}</p>
          <div class="lock__rods"${completed ? ' hidden' : ''}></div>
          <p class="lock__tip" hidden></p>
          <div class="lock__actions">
            <button class="btn btn--primary" data-act="confirm"${completed ? ' hidden' : ''}>确认完成</button>
            <button class="btn" data-act="undo"${completed ? ' hidden' : ''}>撤销一步</button>
            <button class="btn" data-act="reset">${completed ? '重置' : '重新摆'}</button>
            <button class="btn" data-act="open"${canSkip ? '' : ' hidden'}>直接开箱</button>
            ${hasTimedSkip ? '<button class="btn puzzle-skip-btn" data-act="skip" type="button" disabled>60秒后可跳过</button>' : ''}
            <button class="btn" data-act="reveal" hidden>查看正确答案</button>
          </div>
        </div>
      </div>
      </div>
    </div>`;

  panelEl.querySelector('.sheet__close').addEventListener('click', () => {
    skipGate?.();
    skipGate = null;
    closeModal();
  });

  const lockEl = panelEl.querySelector('.lock');
  const grid = panelEl.querySelector('.lock__grid');
  const rodsEl = panelEl.querySelector('.lock__rods');
  const tip = panelEl.querySelector('.lock__tip');
  const hint = panelEl.querySelector('.inspect__hint');
  const confirmBtn = panelEl.querySelector('[data-act="confirm"]');
  const undoBtn = panelEl.querySelector('[data-act="undo"]');
  const resetBtn = panelEl.querySelector('[data-act="reset"]');
  const revealBtn = panelEl.querySelector('[data-act="reveal"]');
  const cellEls = [];
  if (completed) lockEl.classList.add('is-solved');

  /** 三种珠子落座的音高：红低、黄亮、黑闷 */
  const BEAD_RATE = { R: 1.0, G: 1.14, K: 0.82 };

  /* ---------- 渲染 ---------- */
  for (let i = 0; i < LOCK_COLS * LOCK_ROWS; i += 1) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lock__cell';
    b.dataset.i = String(i);
    b.tabIndex = -1;
    b.innerHTML = '<i class="lock__bead"></i>';
    b.addEventListener('click', () => onCell(i));
    grid.appendChild(b);
    cellEls[i] = b;
  }

  function syncCell(i) {
    const el = cellEls[i];
    const key = state.cells[i];
    const given = LOCK_IS_GIVEN(i);
    el.classList.toggle('is-filled', !!key);
    el.classList.toggle('is-given', given);
    if (key) el.firstElementChild.style.setProperty('--c', LOCK_COLORS[key].swatch);
    const row = Math.floor(i / LOCK_COLS) + 1;
    const col = (i % LOCK_COLS) + 1;
    el.setAttribute('aria-label', `第 ${row} 行第 ${col} 列：${key ? `${LOCK_COLORS[key].name}珠` : '空格'}${given ? '，钉死' : ''}`);
  }

  function syncAll() {
    cellEls.forEach((_, i) => syncCell(i));
    syncRods();
  }

  /** 每种颜色还剩几根：总数（已排除钉死的）减去玩家插上的 */
  function remaining() {
    const used = {};
    state.cells.forEach((key, i) => {
      if (!key || LOCK_IS_GIVEN(i)) return;
      used[key] = (used[key] || 0) + 1;
    });
    const out = {};
    Object.keys(LOCK_LEFT).forEach((k) => {
      out[k] = Math.max(0, LOCK_LEFT[k] - (used[k] || 0));
    });
    return out;
  }

  function syncRods() {
    const left = remaining();
    rodsEl.innerHTML = colors.map(([key, c]) => {
      const n = left[key] || 0;
      const cls = [
        'lock__rod',
        state.selected === key ? 'is-active' : '',
        n ? '' : 'is-empty'
      ].filter(Boolean).join(' ');
      return `<button class="${cls}" type="button" data-color="${key}">
        <i style="--c:${c.swatch}"></i><span>${c.name}</span><b>${n}</b>
      </button>`;
    }).join('');
    if (state.selected) {
      grid.dataset.sel = '1';
      grid.style.setProperty('--sel', LOCK_COLORS[state.selected].swatch);
    } else {
      delete grid.dataset.sel;
      grid.style.removeProperty('--sel');
    }
  }

  function say(text, kind = '') {
    tip.hidden = !text;
    tip.textContent = text || '';
    tip.dataset.kind = kind;
  }

  /* ---------- 放 / 拔 ---------- */
  function setFocus(i, focus = false) {
    if (i < 0 || i >= cellEls.length) return;
    state.focus = i;
    cellEls.forEach((c, n) => { c.tabIndex = n === i ? 0 : -1; });
    if (focus) cellEls[i].focus({ preventScroll: true });
  }

  function pushUndo(i, before, after) {
    state.undo.push({ i, before, after });
    if (state.undo.length > 120) state.undo.shift();
  }

  function onCell(i) {
    if (state.done) return;
    setFocus(i);
    const el = cellEls[i];

    if (LOCK_IS_GIVEN(i)) {
      el.classList.remove('is-stuck');
      void el.offsetWidth;
      el.classList.add('is-stuck');
      setTimeout(() => el.classList.remove('is-stuck'), 340);
      say('这一格是钉死的，抽不出来。');
      return;
    }
    if (state.cells[i]) {
      pushUndo(i, state.cells[i], null);
      state.cells[i] = null;
      syncCell(i);
      syncRods();
      ctx.play('pick-up', { volume: 0.32, rate: 1.15 });
      return;
    }
    if (!state.selected) { say('先在右边挑一根铁棍，再往格子里插。'); return; }
    const left = remaining();
    if (!left[state.selected]) {
      say(`${LOCK_COLORS[state.selected].name}色的铁棍用完了，抽一根回来再换。`);
      return;
    }
    pushUndo(i, null, state.selected);
    state.cells[i] = state.selected;
    syncCell(i);
    syncRods();
    ctx.play('bead-set', {
      volume: 0.42,
      rate: (BEAD_RATE[state.selected] || 1) * (0.98 + Math.random() * 0.05)
    });
    if (!remaining()[state.selected]) say(`${LOCK_COLORS[state.selected].name}色见底了。`);
  }

  function doUndo() {
    if (state.done) return;
    const step = state.undo.pop();
    if (!step) { say('没有可撤回的操作。'); return; }
    state.cells[step.i] = step.before;
    syncCell(step.i);
    syncRods();
    setFocus(step.i);
    ctx.play('pick-up', { volume: 0.28, rate: 0.9 });
  }

  function clearPlayerCells() {
    state.cells = LOCK_TARGET.map((key, i) => (LOCK_IS_GIVEN(i) ? key : null));
    state.undo = [];
    syncAll();
  }

  /** 锁舌弹开：成功动画 → 收起面板 → 通知场景发东西 */
  function solveNow() {
    if (state.done) return;
    state.done = true;
    skipGate?.();
    skipGate = null;
    lockEl.classList.add('is-solved');
    cellEls.forEach((el, i) => {
      if (!state.cells[i]) return;
      const row = Math.floor(i / LOCK_COLS);
      const col = i % LOCK_COLS;
      el.style.setProperty('--d', String(Math.abs(col - 4) + Math.abs(row - 3)));
      el.classList.add('is-open');
    });
    // 不再展示箱内：锁舌弹开、珠子亮一遍，收起面板，
    // 由场景层用一句 toast 交代「里面是什么、收进了哪里」
    ctx.play('lock-open', { volume: 0.6 });
    say('锁舌弹开了。', 'ok');
    setTimeout(() => {
      closeModal();
      onSolved?.();
    }, 900);
  }

  /* ---------- 事件 ---------- */
  rodsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.lock__rod');
    if (!btn) return;
    if (btn.classList.contains('is-empty')) { say('这一色已经用完了。'); return; }
    state.selected = btn.dataset.color;
    ctx.play('lock-rod', { volume: 0.4, rate: 1.16 });
    syncRods();
  });

  grid.addEventListener('keydown', (e) => {
    const cols = LOCK_COLS;
    const cur = state.focus;
    let next = cur;
    if (e.key === 'ArrowLeft') next = cur - 1;
    else if (e.key === 'ArrowRight') next = cur + 1;
    else if (e.key === 'ArrowUp') next = cur - cols;
    else if (e.key === 'ArrowDown') next = cur + cols;
    else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onCell(cur);
      return;
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      if (!state.cells[cur]) return;
      pushUndo(cur, state.cells[cur], null);
      state.cells[cur] = null;
      syncCell(cur);
      syncRods();
      ctx.play('pick-up', { volume: 0.3 });
      return;
    } else if (e.key >= '1' && e.key <= String(colors.length)) {
      e.preventDefault();
      const picked = colors[Number(e.key) - 1];
      if (picked) {
        state.selected = picked[0];
        ctx.play('lock-rod', { volume: 0.4, rate: 1.16 });
        syncRods();
      }
      return;
    } else {
      return;
    }
    e.preventDefault();
    if (next < 0 || next >= cellEls.length) return;
    setFocus(next, true);
  });

  panelEl.querySelector('[data-act="undo"]').addEventListener('click', doUndo);

  function skipNow() {
    if (state.done) return;
    state.done = true;
    skipGate?.();
    skipGate = null;
    ctx.play('lock-open', { volume: 0.6 });
    say('你跳过了拼豆，直接撬开了箱子。', 'ok');
    setTimeout(() => {
      closeModal();
      onSolved?.({ skipped: true });
    }, 700);
  }

  const skipBtn = panelEl.querySelector('[data-act="skip"]');
  if (skipBtn) {
    skipGate = startPuzzleSkip({
      button: skipBtn,
      onSkip: skipNow
    });
  }

  // 玩过一遍的玩家：看完广告直接把正确图案摆上，走同一套开箱流程
  panelEl.querySelector('[data-act="open"]')?.addEventListener('click', async (e) => {
    if (state.done) return;
    const btn = e.currentTarget;
    if (btn.disabled) return;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = '广告播放中…';
    const ad = await requestRewardAd();
    if (!btn.isConnected) return;
    btn.disabled = false;
    btn.textContent = label;
    if (!ad.ok) { toast(ad.text, 'info'); return; }
    lockLandscape();
    state.cells = [...LOCK_TARGET];
    state.undo = [];
    syncAll();
    solveNow();
  });

  panelEl.querySelector('[data-act="confirm"]').addEventListener('click', () => {
    if (state.done) return;
    if (state.cells.some((key) => !key)) { say('还有格子空着，请填满图案。'); return; }
    const wrong = [];
    state.cells.forEach((key, i) => { if (key !== LOCK_TARGET[i]) wrong.push(i); });
    if (!wrong.length) {
      solveNow();
      return;
    }

    state.fails += 1;
    onFail?.(state.fails);
    ctx.play('denied');
    // 只让放错的珠子轻轻抬一下：告诉玩家哪几颗没坐实，但不透露该换什么色
    wrong.forEach((i, n) => {
      const el = cellEls[i];
      el.style.setProperty('--d', String(n));
      el.classList.remove('is-wrong');
      void el.offsetWidth;
      el.classList.add('is-wrong');
      setTimeout(() => el.classList.remove('is-wrong'), 900);
    });
    if (state.fails === 1) say('铁棍卡住了，箱盖纹丝不动——图案不对。已插好的珠子还在，改几颗再试。', 'warn');
    else if (state.fails === 2) say('又卡住了。正确的图案，和营帐里悬挂的旗帜是同一个东西。', 'warn');
    else say('还是不对。要不直接照着旗子摆？', 'warn');
    if (state.fails >= LOCK_REVEAL_AFTER) revealBtn.hidden = false;
  });

  resetBtn.addEventListener('click', () => {
    // 已开箱的满图案：点重置后恢复到可玩空盘，奖励不会再发
    if (state.done) {
      state.done = false;
      state.fails = 0;
      state.selected = null;
      lockEl.classList.remove('is-solved');
      clearPlayerCells();
      hint.textContent = HINT_PLAY;
      rodsEl.hidden = false;
      confirmBtn.hidden = false;
      undoBtn.hidden = false;
      revealBtn.hidden = true;
      resetBtn.textContent = '重新摆';
      ctx.play('pick-up', { volume: 0.5, rate: 0.98 });
      say('方格重新空出来，可以再摆一遍。');
      return;
    }
    if (state.cells.every((key, i) => LOCK_IS_GIVEN(i) || !key)) {
      say('方格本来就是空的，铁棍都还在凹槽里。');
      return;
    }
    clearPlayerCells();
    ctx.play('pick-up', { volume: 0.5, rate: 0.98 });
    say('插好的珠子都抽回凹槽了，方格重新空出来。');
  });

  revealBtn.addEventListener('click', () => {
    clearPlayerCells();
    LOCK_TARGET.forEach((key, i) => { state.cells[i] = key; });
    state.undo = [];
    revealBtn.hidden = true;
    ctx.play('page-turn');
    say('照着旗上的样子摆好了。');
    syncAll();
  });

  /* 打开时把键盘焦点放在第一个能动的格子上 */
  const firstFree = state.cells.findIndex((_, i) => !LOCK_IS_GIVEN(i));
  setFocus(firstFree >= 0 ? firstFree : 0);

  syncAll();
  active = { undo: doUndo };
  modalEl.dataset.open = 'true';
}
