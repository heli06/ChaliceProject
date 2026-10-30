/**
 * 场景内道具选择器：从场景光点直接打开，不经过背包。
 * 只负责展示与选择；具体能不能用由场景物件的 onItem 决定。
 */
import { itemOf, itemName, iconOf } from '../data/items.js';

let root = null;

export function closeItemPicker() {
  if (!root) return;
  root.remove();
  root = null;
}

export function openItemPicker({ target, items, state, onPick } = {}) {
  closeItemPicker();
  if (!items?.length) return;

  const label = target || '目标';
  root = document.createElement('div');
  root.className = 'item-picker';
  root.innerHTML = `
    <div class="item-picker__mask"></div>
    <section class="item-picker__panel" role="dialog" aria-modal="true" aria-labelledby="item-picker-title">
      <button class="item-picker__close" type="button" aria-label="关闭">×</button>
      <p class="item-picker__kicker">使用道具</p>
      <h2 class="item-picker__title" id="item-picker-title">对「${escapeHtml(label)}」使用道具</h2>
      <p class="item-picker__hint">请选择要互动的道具</p>
      <div class="item-picker__grid"></div>
      <p class="item-picker__message" aria-live="polite"></p>
    </section>`;

  const stage = document.getElementById('stage') || document.body;
  stage.appendChild(root);

  const grid = root.querySelector('.item-picker__grid');
  const message = root.querySelector('.item-picker__message');
  const closeBtn = root.querySelector('.item-picker__close');
  const mask = root.querySelector('.item-picker__mask');

  const close = () => closeItemPicker();
  const onKey = (event) => {
    if (event.key === 'Escape') close();
  };

  closeBtn.addEventListener('click', close);
  mask.addEventListener('click', close);
  window.addEventListener('keydown', onKey);

  const attempt = (id) => {
    let result;
    try {
      result = onPick?.(id);
    } catch {
      result = false;
    }
    if (result === true || result?.ok === true) {
      close();
      return;
    }
    const reason = typeof result === 'string'
      ? result
      : (result?.message || `这个东西对「${label}」没有用。`);
    message.textContent = reason;
  };

  items.forEach((id) => {
    const meta = itemOf(id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item-picker__item';
    btn.dataset.id = id;
    btn.innerHTML = `${iconOf(meta.icon)}<span>${escapeHtml(itemName(id, state))}</span>`;
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      attempt(id);
    });
    grid.appendChild(btn);
  });

  // 点完关闭/成功移除时清理键盘监听
  const observer = new MutationObserver(() => {
    if (!root || !root.isConnected) {
      window.removeEventListener('keydown', onKey);
      observer.disconnect();
    }
  });
  observer.observe(stage, { childList: true });

  closeBtn.focus({ preventScroll: true });
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
