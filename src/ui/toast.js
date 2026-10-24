/** 轻提示：主场景底部的系统消息 */
let wrap = null;
let current = null;

export function initToast(el) { wrap = el; }

export function toast(text, kind = 'info', duration = 2600) {
  if (!wrap) return;
  // 同时只显示一条，避免叠字
  if (current) current.remove();
  const node = document.createElement('div');
  node.className = 'toast';
  node.dataset.kind = kind;
  node.textContent = text;
  wrap.appendChild(node);
  current = node;
  setTimeout(() => {
    node.classList.add('is-out');
    setTimeout(() => node.remove(), 320);
    if (current === node) current = null;
  }, duration);
}
