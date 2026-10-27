/** 底部抽屉：道具 / 线索网格 + 两槽位工作台 */
import { itemOf, itemDesc, iconOf, itemName } from '../data/items.js';
import { clueView, clueIcon } from '../data/clues.js';

let refs, ctx;

export function initPanel(r, context) {
  refs = r;
  ctx = context;

  refs.tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      ctx.dispatch({ type: 'UI_TAB', tab: tab.dataset.tab });
      ctx.play('ui-hover', { volume: 0.35 });
    });
  });

  refs.slots.forEach((slot, i) => {
    slot.addEventListener('click', () => {
      const filled = ctx.state.slots[i];
      if (filled) {                       // 已有物品 → 退回网格
        ctx.dispatch({ type: 'SET_SLOT', index: i, id: filled });
        ctx.play('pick-up', { volume: 0.5 });
        return;
      }
      const sel = ctx.state.selected;
      if (!sel) { ctx.hint('先在左边点一件东西，再点槽位放进去。', 'warn'); return; }
      if (!ctx.state.items.includes(sel)) {
        ctx.hint('线索不能放进工作台，只有道具能参与组合。', 'warn');
        return;
      }
      ctx.dispatch({ type: 'SET_SLOT', index: i, id: sel });
      ctx.play('lock-rod', { volume: 0.5 });
    });
  });

  // 说明区里的「翻阅 / 查看」按钮（手机端的主要阅读入口）
  refs.info.addEventListener('click', (e) => {
    const docBtn = e.target.closest('[data-doc]');
    if (docBtn) { ctx.openDoc(docBtn.dataset.doc); return; }
    const clueBtn = e.target.closest('[data-clue]');
    if (clueBtn) { ctx.openClue(clueBtn.dataset.clue); return; }
    const useBtn = e.target.closest('[data-use]');
    if (useBtn) ctx.useItem(useBtn.dataset.use);
    const tableBtn = e.target.closest('[data-table]');
    if (tableBtn) ctx.openTable();
  });

  refs.btnClear.addEventListener('click', () => {
    ctx.dispatch({ type: 'CLEAR_SLOTS' });
    ctx.play('ui-hover', { volume: 0.4 });
  });

  refs.btnCombine.addEventListener('click', () => {
    const [a, b] = ctx.state.slots;
    if (!a || !b) return;
    ctx.combine(a, b);
  });
}

export function renderPanel(state) {
  const open = state.ui.panelOpen;
  refs.panel.dataset.open = open ? 'true' : 'false';

  refs.tabs.forEach(t => { t.dataset.active = t.dataset.tab === state.ui.tab ? 'true' : 'false'; });

  // ---- 网格 ----
  const tab = state.ui.tab;
  // 黑话已经改成文书内就地三选一，不再生成/展示 kw: 线索卡
  const ids = tab === 'items'
    ? state.items
    : state.clues.filter(id => !String(id).startsWith('kw:'));
  refs.grid.innerHTML = '';
  if (!ids.length) {
    const empty = document.createElement('div');
    empty.className = 'grid__empty';
    empty.textContent = tab === 'items' ? '还没有拿到任何东西' : '还没有记下任何线索';
    refs.grid.appendChild(empty);
  }
  ids.forEach(id => {
    const meta = tab === 'items' ? itemOf(id) : clueView(id, state);
    const label = tab === 'items' ? itemName(id, state) : meta.name;
    const card = document.createElement('button');
    card.className = 'card';
    if (state.selected === id) card.classList.add('is-held');
    // 黑话：卡片上明写"黑话"，没猜出来的再标"待猜"
    if (tab === 'clues' && meta.slang) {
      card.classList.add('is-slang');
      if (!meta.solved) card.classList.add('is-unsolved');
    }
    // 未读：文书类看 read[]，其余线索看点开过没有
    if (tab === 'clues') {
      const unread = meta.doc
        ? !state.read.includes(meta.doc)
        : !(state.seenClues || []).includes(id);
      if (unread) card.classList.add('is-unread');
    }
    card.innerHTML = `${tab === 'items' ? iconOf(meta.icon) : clueIcon(meta.icon)}<span class="card__name">${label}</span>`;
    const cardDesc = tab === 'items' ? itemDesc(id, state) : meta.desc;
    card.title = String(cardDesc || label).replace(/<[^>]+>/g, ' ');

    // 右上角常驻角标：道具是"翻阅"，线索是"查看"。卡片本体只负责"选中"，两种操作互不干扰
    const canOpen = tab === 'items' ? !!meta.doc : !meta.slang;
    if (canOpen) {
      const isDoc = !!meta.doc;
      const badge = document.createElement('span');
      badge.className = 'card__read';
      badge.setAttribute('role', 'button');
      badge.setAttribute('aria-label', `${isDoc ? '翻阅' : '查看'}${label}`);
      badge.title = `${isDoc ? '翻阅' : '查看'}${label}`;
      badge.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 5.5h6.5a2 2 0 0 1 2 2V19a1.6 1.6 0 0 0-1.6-1.6H4Z"/><path d="M20 5.5h-6.5a2 2 0 0 0-2 2V19a1.6 1.6 0 0 1 1.6-1.6H20Z"/></svg>';
      const unread = isDoc ? !state.read.includes(meta.doc) : !(state.seenClues || []).includes(id);
      if (unread) badge.classList.add('is-unread');
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isDoc) {
          ctx.openDoc(meta.doc);
        } else {
          ctx.openClue(id);
          ctx.play('page-turn', { volume: 0.4 });
        }
      });
      card.appendChild(badge);
    }

    card.addEventListener('click', () => {
      if (tab === 'clues') {
        // 线索只读：点开就是查看，不参与选中 / 槽位 / 场景交互
        if (meta.slang && !meta.solved) ctx.openSlangQuiz(meta.word);
        else ctx.openClue(id);
        ctx.play('ui-hover', { volume: 0.5 });
        return;
      }
      // 只有道具能选中、放进工作台或拿去点场景
      ctx.dispatch({ type: 'SELECT', id });
      ctx.play('ui-hover', { volume: 0.5 });
    });
    refs.grid.appendChild(card);
  });

  // ---- 选中物的说明（手机端没有 hover，说明必须常驻可见）----
  const selId = state.selected && (state.items.includes(state.selected) || state.clues.includes(state.selected))
    ? state.selected
    : null;
  const selIsItem = !!selId && state.items.includes(selId);
  if (selId && selIsItem) {
    const meta = itemOf(selId);
    const readBtn = meta.doc ? `<button class="item-info__read" data-doc="${meta.doc}">${meta.readLabel || '翻阅'}</button>` : '';
    const tableBtn = meta.table ? '<button class="item-info__read" data-table="1">查看</button>' : '';
    // useWhen：有些道具的动作只用一次（例如一周目的干酪），过后不再给按钮
    const canUse = !meta.useWhen || meta.useWhen(state);
    const useBtn = meta.use && canUse ? `<button class="item-info__read" data-use="${meta.use}">${meta.useLabel || '使用'}</button>` : '';
    refs.info.hidden = false;
    refs.info.innerHTML = `
      <b>${itemName(selId, state)}${readBtn}${tableBtn}${useBtn}</b>
      <p>${itemDesc(selId, state) || '（没有更多记录）'}</p>
    `;
  } else {
    refs.info.hidden = true;
    refs.info.innerHTML = '';
  }

  // ---- 槽位 ----
  refs.slots.forEach((slot, i) => {
    const id = state.slots[i];
    if (!id) {
      slot.className = 'slot';
      slot.innerHTML = `<span>槽位 ${i === 0 ? 'A' : 'B'}</span>`;
      return;
    }
    const meta = itemOf(id);
    slot.className = 'slot is-filled';
    slot.innerHTML = iconOf(meta.icon);
    slot.title = itemName(id, state);
  });

  // ---- 按钮与提示 ----
  const filled = state.slots.filter(Boolean).length;
  refs.btnCombine.disabled = filled < 2;

  // 有可翻阅但还没读过的文书时，主动提示右上角角标
  const hasUnreadDoc = tab === 'items' && ids.some(id => {
    const meta = itemOf(id);
    return meta.doc && !state.read.includes(meta.doc);
  });

  // 线索栏：还没点开过的条目（左上角有小点）
  const unreadClues = tab === 'clues' ? ids.filter((id) => {
    const meta = clueView(id, state);
    return meta.doc ? !state.read.includes(meta.doc) : !(state.seenClues || []).includes(id);
  }).length : 0;

  if (!refs.hint.dataset.locked) {
    if (filled === 2) {
      refs.hint.textContent = '两样东西都放好了，试试能不能凑到一起。';
    } else if (selId) {
      refs.hint.textContent = `已选中「${itemName(selId, state)}」。可放入槽位，或关闭面板对场景使用。`;
    } else if (hasUnreadDoc) {
      refs.hint.textContent = '右上角带书签的道具可以翻阅；点选道具也能查看说明。';
    } else if (unreadClues) {
      refs.hint.textContent = `还有 ${unreadClues} 条线索没看过（左上角亮着小点）。线索只读，不能放进工作台。`;
    } else {
      refs.hint.textContent = '点选道具放入槽位；线索点开阅读，不参与组合。';
    }
    refs.hint.dataset.kind = '';
  }

  // 选中道具时说明区已经把信息说完了，底部提示让位（小屏空间很紧）
  refs.hint.hidden = !!selId && !refs.hint.dataset.locked;
}
