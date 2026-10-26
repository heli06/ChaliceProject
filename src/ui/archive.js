/**
 * 档案：结局图鉴 + 成就。
 * 首次任意结局后解锁；从片尾卡 / 结局页 / 二周目的系统菜单进入。
 * 锁定条目点击先问「是否查看解锁方式？」，确认后在档案里显示具体条件。
 */
import { ENDINGS, ENDING_ORDER } from '../data/endings.js';
import { ACHIEVEMENTS, ACHIEVEMENT_ORDER } from '../data/achievements.js';
import { loadMeta } from '../core/meta.js';

let ctx = null;
let root = null;
let grid = null;
let detail = null;
let detailTitle = null;
let detailBody = null;
let confirm = null;
let confirmText = null;
let activeTab = 'endings';
let pendingHint = '';

export function initArchive(context) {
  ctx = context;
}

export function isArchiveOpen() {
  return !!root && !root.hidden;
}

function ensure() {
  if (root) return;
  root = document.createElement('div');
  root.className = 'archive';
  root.hidden = true;
  root.innerHTML = `
    <div class="archive__head">
      <p class="archive__kicker">档案</p>
      <div class="archive__tabs">
        <button type="button" data-tab="endings">结局图鉴</button>
        <button type="button" data-tab="achievements">成就</button>
      </div>
      <button class="archive__close" type="button" aria-label="关闭">×</button>
    </div>
    <p class="archive__note">点击未解锁条目，可查看解锁方式</p>
    <div class="archive__body">
      <div class="archive__grid"></div>
      <div class="archive__detail" hidden>
        <button class="archive__back" type="button">‹ 返回档案</button>
        <h2 class="archive__detail-title"></h2>
        <div class="archive__detail-body"></div>
      </div>
    </div>
    <div class="archive__confirm" hidden>
      <div class="archive__confirm-box">
        <p class="archive__confirm-text"></p>
        <div class="archive__confirm-acts">
          <button class="btn" type="button" data-act="no">算了</button>
          <button class="btn btn--primary" type="button" data-act="yes">查看</button>
        </div>
      </div>
    </div>`;
  document.getElementById('stage').appendChild(root);

  grid = root.querySelector('.archive__grid');
  detail = root.querySelector('.archive__detail');
  detailTitle = root.querySelector('.archive__detail-title');
  detailBody = root.querySelector('.archive__detail-body');
  confirm = root.querySelector('.archive__confirm');
  confirmText = root.querySelector('.archive__confirm-text');

  root.querySelector('.archive__close').addEventListener('click', () => closeArchive());
  root.querySelectorAll('.archive__tabs [data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (activeTab === btn.dataset.tab) return;
      activeTab = btn.dataset.tab;
      detail.hidden = true;
      render();
      ctx.play('page-turn', { volume: 0.4 });
    });
  });
  root.querySelector('.archive__back').addEventListener('click', () => {
    detail.hidden = true;
    render();
    ctx.play('page-turn', { volume: 0.4 });
  });

  grid.addEventListener('click', (e) => {
    const card = e.target.closest('.archive__card');
    if (!card) return;
    const id = card.dataset.id;
    if (activeTab === 'endings') {
      const item = ENDINGS[id];
      if (!item) return;
      if (loadMeta().endings[id]) showEnding(id);
      else askHint(item.hint);
    } else {
      const item = ACHIEVEMENTS[id];
      if (!item) return;
      if (loadMeta().achievements[id]) showAchievement(id);
      else askHint(item.hint);
    }
  });

  confirm.querySelector('[data-act="no"]').addEventListener('click', hideConfirm);
  confirm.querySelector('[data-act="yes"]').addEventListener('click', () => {
    const hint = pendingHint;
    hideConfirm();
    showDetail('解锁方式', hint || '暂未记录。');
  });
}

function hideConfirm() {
  confirm.hidden = true;
  pendingHint = '';
}

function askHint(hint) {
  pendingHint = hint || '暂未记录。';
  confirmText.textContent = '是否查看解锁方式？';
  confirm.hidden = false;
  ctx.play('doc-open', { volume: 0.4 });
}

function showDetail(title, html) {
  detailTitle.textContent = title;
  detailBody.innerHTML = html;
  detail.hidden = false;
  ctx.play('page-turn', { volume: 0.4 });
}

function showEnding(id) {
  const item = ENDINGS[id];
  const parts = [];
  if (item.lead) parts.push(`<p>${item.lead}</p>`);
  if (item.lines) item.lines.forEach((line) => parts.push(`<p>${line}</p>`));
  else if (item.text) parts.push(`<p>${item.text}</p>`);
  parts.push(`<p class="archive__hint">解锁方式：${item.hint}</p>`);
  showDetail(item.title, parts.join(''));
}

function showAchievement(id) {
  const item = ACHIEVEMENTS[id];
  showDetail(
    item.name,
    `<p>${item.desc}</p><p class="archive__hint">解锁方式：${item.hint}</p>`
  );
}

function render() {
  const meta = loadMeta();
  root.querySelectorAll('.archive__tabs [data-tab]').forEach((btn) => {
    btn.dataset.active = btn.dataset.tab === activeTab ? 'true' : 'false';
  });

  const rows = activeTab === 'endings'
    ? ENDING_ORDER.map((id) => {
      const item = ENDINGS[id];
      const isTrue = id === 'chalice';
      return {
        id,
        ok: !!meta.endings[id],
        tag: isTrue ? '真结局' : '结局',
        // 真结局即使没解锁也把名字露出来，让玩家知道哪个框是主线终点
        name: isTrue && !meta.endings[id] ? '真结局' : item.title,
        sub: meta.endings[id] ? '已解锁' : '未解锁',
        isTrue
      };
    })
    : ACHIEVEMENT_ORDER.map((id) => {
      const item = ACHIEVEMENTS[id];
      return {
        id,
        ok: !!meta.achievements[id],
        tag: '成就',
        name: item.name,
        sub: meta.achievements[id] ? '已解锁' : '未解锁',
        isTrue: false
      };
    });

  grid.innerHTML = rows.map((row) => `
    <button class="archive__card${row.ok ? '' : ' is-locked'}${row.isTrue ? ' is-true' : ''}" type="button" data-id="${row.id}">
      <span class="archive__tag">${row.tag}</span>
      <b>${row.ok ? row.name : (row.isTrue ? row.name : '？？？')}</b>
      <small>${row.sub}</small>
      ${row.ok ? '' : '<span class="archive__lock" aria-hidden="true">锁</span>'}
    </button>`).join('');
}

export function openArchive(tab = 'endings') {
  ensure();
  activeTab = tab === 'achievements' ? 'achievements' : 'endings';
  detail.hidden = true;
  hideConfirm();
  render();
  root.hidden = false;
  ctx.play('doc-open', { volume: 0.5 });
}

export function closeArchive() {
  if (!root || root.hidden) return;
  root.hidden = true;
  detail.hidden = true;
  hideConfirm();
  ctx.play('doc-close', { volume: 0.45 });
}
