/**
 * 支持与联系：只在合法构建（data-support="on"）里启用。
 * 平台构建不显示入口、不复制赞赏码、不加载赞赏码图片。
 */

const QQ_GROUP = '1109840140';

export function initSupport() {
  if (document.documentElement.dataset.support !== 'on') return;

  const modal = document.getElementById('support-modal');
  const panel = modal?.querySelector('.support__panel');
  const body = modal?.querySelector('.support__body');
  const qr = document.getElementById('support-qr');
  const copyBtn = document.getElementById('support-copy');
  const status = document.getElementById('support-status');
  const closeBtn = modal?.querySelector('.support__close');
  if (!modal || !panel || !body || !qr || !copyBtn || !status) return;

  let statusTimer = 0;

  function updateScrollHint() {
    if (modal.hidden) {
      panel.classList.remove('is-scrollable');
      return;
    }
    panel.classList.toggle('is-scrollable', body.scrollHeight > body.clientHeight + 1);
  }

  function setStatus(text) {
    status.textContent = text;
    clearTimeout(statusTimer);
    if (text) statusTimer = setTimeout(() => { status.textContent = ''; }, 2600);
  }

  function open() {
    if (!qr.getAttribute('src')) {
      const src = qr.dataset.src;
      if (src) qr.src = new URL(src, location.href).href;
    }
    modal.hidden = false;
    document.body.classList.add('support-open');
    setStatus('');
    body.scrollTop = 0;
    requestAnimationFrame(updateScrollHint);
    closeBtn?.focus({ preventScroll: true });
  }

  function close() {
    modal.hidden = true;
    document.body.classList.remove('support-open');
    panel.classList.remove('is-scrollable');
    setStatus('');
  }

  async function copyGroup() {
    try {
      await navigator.clipboard.writeText(QQ_GROUP);
      setStatus('已复制群号');
      return;
    } catch {
      // iframe / 非安全上下文里 Clipboard API 可能被拒；退回选中复制
    }

    try {
      const ta = document.createElement('textarea');
      ta.value = QQ_GROUP;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      setStatus(ok ? '已复制群号' : '复制失败，请手动长按群号');
    } catch {
      setStatus('复制失败，请手动长按群号');
    }
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-support-open]')) {
      event.preventDefault();
      open();
      return;
    }
    if (event.target.closest('[data-support-close]')) {
      close();
    }
  });

  copyBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    copyGroup();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modal.hidden) close();
  });

  qr.addEventListener('load', updateScrollHint);
  qr.addEventListener('error', () => {
    qr.hidden = true;
    setStatus('赞赏码加载失败');
    updateScrollHint();
  });
  window.addEventListener('resize', updateScrollHint);
  window.visualViewport?.addEventListener('resize', updateScrollHint);
}
