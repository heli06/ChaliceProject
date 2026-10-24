/** 模态层：羊皮纸阅读器 / 特写图 / 线索详情 */
import { docOf, docTitle } from '../data/docs.js';
import { clueOf, clueIcon } from '../data/clues.js';

let modal, mask, panelEl, ctx;
let currentDoc = null;
let pageState = null;   // { body, pager, pages, index }

export function initModal(r, context) {
  modal = r.modal;
  mask = r.mask;
  panelEl = r.panel;
  ctx = context;

  mask.addEventListener('click', closeModal);

  // 阅读器支持左右方向键翻页
  window.addEventListener('keydown', (e) => {
    if (!isModalOpen() || panelEl.dataset.kind !== 'reader' || !pageState) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); turnPage(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); turnPage(-1); }
  });
}

export const isModalOpen = () => modal.dataset.open === 'true';

export function closeModal() {
  if (!isModalOpen()) return;
  modal.dataset.open = 'false';
  pageState = null;
  ctx.play('doc-close', { volume: 0.5 });
  const docId = currentDoc;
  currentDoc = null;
  if (docId) ctx.afterRead(docId);
  setTimeout(() => { if (!isModalOpen()) panelEl.innerHTML = ''; }, 360);
}

/* ---------------- 阅读器 ---------------- */
export function openDoc(id) {
  const doc = docOf(id);
  if (!doc) return;
  currentDoc = id;
  ctx.play('doc-open');
  panelEl.dataset.kind = 'reader';
  // 有些文书没有标题（例如床边的便条），此时只留装饰线
  const title = docTitle(id, ctx.state);
  panelEl.innerHTML = `
    <div class="sheet">
      <button class="sheet__close" aria-label="关闭">×</button>
      ${title ? `<h2 class="sheet__title">${title}</h2>` : ''}
      <div class="sheet__rule"></div>
      <div class="sheet__body"></div>
      <div class="sheet__pager">
        <button class="sheet__nav" data-dir="prev">‹ 上一页</button>
        <span class="sheet__count"></span>
        <button class="sheet__nav" data-dir="next">下一页 ›</button>
      </div>
    </div>`;

  const sheet = panelEl.querySelector('.sheet');
  const body = panelEl.querySelector('.sheet__body');
  const pager = panelEl.querySelector('.sheet__pager');
  pageState = { body, pager, pages: [[]], index: 0 };

  panelEl.querySelector('.sheet__close').addEventListener('click', closeModal);

  // 先打开模态，拿到真实版心高度再分页
  modal.dataset.open = 'true';
  const pages = paginate(doc.blocks, body);
  pageState.pages = pages;

  // 只有一页的文书不显示翻页条，纸张也缩到内容高度，不留一大截空白
  pager.hidden = pages.length <= 1;
  if (pages.length <= 1) sheet.dataset.single = 'true';
  if (pages.length > 1) {
    pager.querySelector('[data-dir="prev"]').addEventListener('click', () => turnPage(-1));
    pager.querySelector('[data-dir="next"]').addEventListener('click', () => turnPage(1));
  }

  drawPage(0, null);
}

/**
 * 分页规则：
 *  - 带日期的日记 / 账本：一天一页，同一天再长也塞在同一页里，页面内部滚动
 *  - 没有日期的便条 / 信件：按高度切，短文书就缩成一张小纸
 */
function paginate(blocks, body) {
  const hasDates = blocks.some(b => b.t === 'date');
  if (hasDates) {
    const groups = groupByDate(blocks);
    return groups.length ? groups : [[]];
  }

  const limit = body.clientHeight || 1;
  return splitByHeight(blocks, body, limit);
}

/** 以日期为界把段落分组；日期之前的零散内容归到第一组 */
function groupByDate(blocks) {
  const groups = [];
  let cur = [];
  blocks.forEach((b) => {
    if (b.t === 'date' && cur.length) {
      groups.push(cur);
      cur = [];
    }
    cur.push(b);
  });
  if (cur.length) groups.push(cur);
  return groups;
}

/**
 * 按实际排版高度切页：把段落临时排进正文容器，量到哪算到哪。
 * 字体、纸张高度怎么变，每页都能刚好填满，不会碎成一堆半页。
 */
function splitByHeight(blocks, body, limit) {
  body.innerHTML = '';
  const nodes = blocks.map(b => {
    const node = blockNode(b);
    body.appendChild(node);
    return { b, node };
  });

  const pages = [];
  let cur = [];
  let pageTop = 0;

  nodes.forEach(({ b, node }) => {
    const top = node.offsetTop;
    const bottom = top + node.offsetHeight;
    if (cur.length && bottom - pageTop > limit) {
      pages.push(cur);
      cur = [];
      pageTop = top;
    }
    // 分隔线不落在续页页首，孤零零一条没有意义
    if (b.t === 'rule' && !cur.length) return;
    cur.push(b);
  });
  if (cur.length) pages.push(cur);

  body.innerHTML = '';
  return pages.length ? pages : [[]];
}

function blockNode(b) {
  const p = document.createElement('p');
  if (b.t === 'date') {
    p.className = 'date';
    p.textContent = b.v;
  } else if (b.t === 'rule') {
    p.className = 'rule';
    p.textContent = '· · ·';
  } else {
    p.innerHTML = rich(b.v);
  }
  return p;
}

function drawPage(index, dir) {
  if (!pageState) return;
  const { pages, body } = pageState;
  const i = Math.max(0, Math.min(pages.length - 1, index));
  pageState.index = i;

  body.innerHTML = '';
  pages[i].forEach(b => body.appendChild(blockNode(b)));
  bindKeywords(body);
  body.scrollTop = 0;

  const prev = pageState.pager.querySelector('[data-dir="prev"]');
  const next = pageState.pager.querySelector('[data-dir="next"]');
  if (prev) prev.disabled = i === 0;
  if (next) next.disabled = i === pages.length - 1;
  const count = pageState.pager.querySelector('.sheet__count');
  if (count) count.textContent = `${i + 1} / ${pages.length}`;

  // 换页的瞬间做一个很轻的推入，像纸被翻过去
  body.classList.remove('is-turn-next', 'is-turn-prev');
  if (dir) {
    void body.offsetWidth;
    body.classList.add(dir > 0 ? 'is-turn-next' : 'is-turn-prev');
  }

  // 翻到最后一页时触发文档自己的收尾（例如日记里夹着的便条）
  const doc = currentDoc ? docOf(currentDoc) : null;
  if (doc && doc.onLastPage && i === pages.length - 1) doc.onLastPage(ctx);
}

function turnPage(dir) {
  if (!pageState) return;
  const target = pageState.index + dir;
  if (target < 0 || target >= pageState.pages.length) return;
  ctx.play('page-turn', { volume: 0.5 });
  drawPage(target, dir);
}

/* ---------------- 特写图 ---------------- */
export function openShot(src, caption = '') {
  ctx.play('doc-open', { volume: 0.5 });
  panelEl.dataset.kind = 'shot';
  panelEl.innerHTML = `
    <div class="shot">
      <button class="shot__close" aria-label="关闭">×</button>
      <img class="shot__img" src="${src}" alt="${caption}">
      ${caption ? `<p class="shot__cap">${caption}</p>` : ''}
    </div>`;
  panelEl.querySelector('.shot__close').addEventListener('click', closeModal);
  modal.dataset.open = 'true';
}

/* ---------------- 线索详情 ---------------- */
export function openClue(id) {
  const clue = clueOf(id);
  ctx.play('doc-open', { volume: 0.45 });
  panelEl.dataset.kind = 'reader';
  panelEl.innerHTML = `
    <div class="sheet" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">${clue.name}</h2>
      <div class="sheet__rule"></div>
      <div class="sheet__body">
        <p style="text-align:center;color:#6b5231;letter-spacing:.18em">线索</p>
        <p>${clue.desc || '（尚未写下更多内容）'}</p>
      </div>
    </div>`;
  panelEl.querySelector('.sheet__close').addEventListener('click', closeModal);
  modal.dataset.open = 'true';
}

/* ---------------- 富文本 ---------------- */
const esc = (s) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function rich(text) {
  return esc(text)
    .replace(/\[\[(.+?)\]\]/g, (_, w) => `<button class="kw" data-kw="${w}">${w}</button>`)
    .replace(/~~(.+?)~~/g, '<s>$1</s>');
}

function bindKeywords(root) {
  root.querySelectorAll('.kw').forEach(btn => {
    const word = btn.dataset.kw;
    if (ctx.state.keywords.includes(word)) btn.classList.add('is-taken');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btn.classList.contains('is-taken')) {
        ctx.toast('这条已经记下了。');
        return;
      }
      btn.classList.add('is-taken');
      flyToDock(btn, word);
      ctx.collectKeyword(word);
    });
  });
}

/** 关键词飞入线索栏 */
function flyToDock(btn, word) {
  const r = btn.getBoundingClientRect();
  const target = document.querySelector('[data-open="clues"]').getBoundingClientRect();
  const fly = document.createElement('div');
  fly.className = 'kw-fly';
  fly.textContent = word;
  fly.style.left = r.left + 'px';
  fly.style.top = r.top + 'px';
  document.body.appendChild(fly);
  requestAnimationFrame(() => {
    fly.style.left = target.left + target.width / 2 - 20 + 'px';
    fly.style.top = target.top + 10 + 'px';
    fly.style.opacity = '0';
    fly.style.transform = 'scale(.6)';
  });
  setTimeout(() => fly.remove(), 700);
}
