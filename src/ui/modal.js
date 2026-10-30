/** 模态层：羊皮纸阅读器 / 特写图 / 线索详情 */
import { docOf, docTitle } from '../data/docs.js';
import { clueView, slangTableClue, slangSourceLabel, SLANG_TABLE_ID } from '../data/clues.js';
import {
  SLANG_ORDER, SLANG_COPY, slangEntry, slangSolved, slangGuess,
  slangAllFilled, slangEncountered, slangConfirmed, slangWrongList
} from '../data/slang.js';
import { iconOf } from '../data/items.js';
import { initAlchemy, stopAlchemy } from './alchemy.js';
import { initLock } from './lock.js';
import { sheetShell } from './sheet.js';
import { FLAG } from '../core/flags.js';
// 炼金台在自己的模块里接管面板，这里只把入口转出去
export { openAlchemy } from './alchemy.js';
export { openLock } from './lock.js';

let modal, mask, panelEl, ctx;
let currentDoc = null;
let pageState = null;   // { body, pager, pages, index }
let inspectOnClose = null;   // 翻检容器（包裹）合上后的收尾回调

export function initModal(r, context) {
  modal = r.modal;
  mask = r.mask;
  panelEl = r.panel;
  ctx = context;

  initAlchemy({ ctx: context, panelEl, modalEl: modal, closeModal });
  initLock({ ctx: context, panelEl, modalEl: modal, closeModal });
  mask.addEventListener('click', () => closeModal());

  // 任何模态层打开时收起右上角档案入口，避免压在纸页上
  const syncModalLayer = () => {
    document.body.classList.toggle('is-modal-open', modal.dataset.open === 'true');
  };
  new MutationObserver(syncModalLayer).observe(modal, { attributes: true, attributeFilter: ['data-open'] });
  syncModalLayer();

  // 阅读器支持左右方向键翻页
  window.addEventListener('keydown', (e) => {
    if (!isModalOpen() || panelEl.dataset.kind !== 'reader' || !pageState) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); turnPage(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); turnPage(-1); }
  });
}

export const isModalOpen = () => modal.dataset.open === 'true';

export function closeModal(opts) {
  closeSlangPop();
  if (!isModalOpen()) return;
  const silent = !!(opts && opts.silent === true);
  modal.dataset.open = 'false';
  pageState = null;
  stopAlchemy();
  if (!silent) ctx.play('doc-close', { volume: 0.5 });
  const docId = currentDoc;
  currentDoc = null;
  if (docId) ctx.afterRead(docId);
  // 包裹这类容器：等纸页收回去再说话，别和关闭动画抢
  const onInspectClose = inspectOnClose;
  inspectOnClose = null;
  if (onInspectClose) setTimeout(onInspectClose, 220);
  setTimeout(() => { if (!isModalOpen()) panelEl.innerHTML = ''; }, 360);
}

/* ---------------- 阅读器 ---------------- */
export function openDoc(id) {
  const doc = docOf(id);
  if (!doc) return;
  inspectOnClose = null;
  currentDoc = id;
  ctx.play('doc-open');
  panelEl.dataset.kind = 'reader';
  // 有些文书没有标题（例如床边的便条），此时只留装饰线
  const title = docTitle(id, ctx.state);
  // 文书自带的动作（燎一下、对着对照表译读……）
  const acts = doc.actions ? doc.actions(ctx.state) : [];

  panelEl.innerHTML = `
    <div class="sheet">
      <button class="sheet__close" aria-label="关闭">×</button>
      ${title ? `<h2 class="sheet__title">${title}</h2>` : ''}
      <div class="sheet__rule"></div>
      <div class="sheet__body"></div>
      ${acts.length ? `<div class="sheet__acts">
        ${acts.map(a => `<button class="btn" data-act="${a.id}">${a.label}</button>`).join('')}
      </div>` : ''}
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

  panelEl.querySelector('.sheet__close').addEventListener('click', () => closeModal());

  panelEl.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!doc.act?.(ctx, btn.dataset.act)) return;
      closeModal();
    });
  });

  // 先打开模态，拿到真实版心高度再分页
  modal.dataset.open = 'true';
  // 正文可以随剧情变（密信一的夹层只在燎过之后才出现）
  const blocks = typeof doc.blocks === 'function' ? doc.blocks(ctx.state) : doc.blocks;
  const pages = paginate(blocks, body);
  pageState.pages = pages;

  // 只有一页的文书不显示翻页条，纸张也缩到内容高度，不留一大截空白
  pager.hidden = pages.length <= 1;
  if (pages.length <= 1) sheet.dataset.single = 'true';
  if (pages.length > 1) {
    pager.querySelector('[data-dir="prev"]').addEventListener('click', () => turnPage(-1));
    pager.querySelector('[data-dir="next"]').addEventListener('click', () => turnPage(1));
  }

  drawPage(0, null);
  // 刚被火燎过的这一次：夹层一行一行浮出来，只播一遍
  if (doc.revealFlag && ctx.flag(doc.revealFlag)) {
    ctx.setFlag(doc.revealFlag, false);
    const sheet = panelEl.querySelector('.sheet');
    sheet.dataset.revealing = '1';
    setTimeout(() => { delete sheet.dataset.revealing; }, 3600);
  }
  // 首次翻开的额外提示（信纸焦痕、通篇黑话之类），文书自己判断要不要说
  doc.onOpen?.(ctx);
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
  const pages = [];
  let remaining = blocks.slice();

  while (remaining.length) {
    body.innerHTML = '';
    const page = [];
    let pageTop = 0;
    let consumed = 0;
    let suffix = null;

    for (let i = 0; i < remaining.length; i += 1) {
      const b = remaining[i];
      // 分隔线不落在续页页首，孤零零一条没有意义
      if (b.t === 'rule' && !page.length) { consumed = i + 1; continue; }

      const node = blockNode(b);
      body.appendChild(node);
      if (!page.length) pageTop = node.offsetTop;

      if (body.scrollHeight > limit) {
        body.removeChild(node);
        if (b.t === 'p') {
          const parts = splitParagraph(b, body, limit, pageTop);
          if (parts) {
            page.push(parts[0]);
            suffix = parts[1];
            consumed = i + 1;
          } else if (!page.length) {
            page.push(b);
            consumed = i + 1;
          } else {
            consumed = i;
          }
        } else if (!page.length) {
          // 单块就超出纸页（极长的规则 / 日期），保留整块让纸页自己滚
          page.push(b);
          consumed = i + 1;
        } else {
          consumed = i;
        }
        break;
      }

      page.push(b);
      consumed = i + 1;
    }

    if (suffix) remaining = [suffix, ...remaining.slice(consumed)];
    else remaining = remaining.slice(consumed);

    if (!page.length) {
      // 防止空页死循环：至少把剩下第一块放上去
      const first = remaining[0] || blocks[0];
      if (first) page.push(first);
      remaining = remaining.slice(1);
    }
    pages.push(page);
  }

  body.innerHTML = '';
  return pages.length ? pages : [[]];
}

/** 把超出一页的段落按行切：前缀留在本页，后缀作为续页段落 */
function splitParagraph(b, body, limit, pageTop) {
  const node = blockNode(b);
  body.appendChild(node);
  const avail = limit - (node.offsetTop - pageTop);
  if (avail <= 0) {
    body.removeChild(node);
    return null;
  }

  const total = node.textContent.length;
  if (total < 2) {
    body.removeChild(node);
    return null;
  }

  const fullHtml = node.innerHTML;
  let best = 0;
  let lo = 1;
  let hi = total;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const [pre] = cutHtml(node, mid);
    node.innerHTML = pre;
    if (node.offsetHeight <= avail) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  node.innerHTML = fullHtml;

  if (!best) {
    body.removeChild(node);
    return null;
  }

  // 不把黑话 / 删除线从中间劈开：切点落在这些行内元素里时整体推到下一页
  let cut = best;
  const point = textPoint(node, cut);
  if (point) {
    const el = point.node.parentElement?.closest('.kw, s');
    if (el) {
      const r = document.createRange();
      r.setStart(node, 0);
      r.setEndBefore(el);
      const before = r.toString().length;
      if (before > 0 && before < cut) cut = before;
    }
  }

  if (cut <= 0) {
    body.removeChild(node);
    return null;
  }

  const [pre, suf] = cutHtml(node, cut);
  body.removeChild(node);
  return [
    { ...b, html: pre, cont: !!b.cont },
    { ...b, html: suf, cont: true }
  ];
}

function textPoint(node, count) {
  let left = count;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode;
    if (left <= t.length) return { node: t, offset: left };
    left -= t.length;
  }
  return null;
}

function cutHtml(node, count) {
  const point = textPoint(node, count);
  if (!point) return [node.innerHTML, ''];
  const r = document.createRange();
  r.setStart(node, 0);
  r.setEnd(point.node, point.offset);
  const pre = fragmentHtml(r.cloneContents());
  const r2 = document.createRange();
  r2.setStart(point.node, point.offset);
  r2.setEnd(node, node.childNodes.length);
  const suf = fragmentHtml(r2.cloneContents());
  return [pre, suf];
}

function fragmentHtml(frag) {
  const d = document.createElement('div');
  d.appendChild(frag);
  return d.innerHTML;
}

function blockNode(b) {
  const p = document.createElement('p');
  if (b.t === 'date') {
    p.className = 'date';
    p.textContent = b.v;
  } else if (b.t === 'rule') {
    p.className = 'rule';
    p.textContent = '· · ·';
  } else if (b.t === 'ghost') {
    // 密信一的夹层：贴在上一段后面，像从字缝里挤出来的一行
    // 没显形时只占位（visibility: hidden），纸上留一条空白
    p.className = b.hidden ? 'ghost is-hidden' : 'ghost';
    p.innerHTML = rich(b.v);
  } else {
    p.innerHTML = b.html !== undefined ? b.html : rich(b.v);
    if (b.cont) p.classList.add('is-cont');
  }
  return p;
}

function drawPage(index, dir) {
  closeSlangPop();
  if (!pageState) return;
  const { pages, body } = pageState;
  const i = Math.max(0, Math.min(pages.length - 1, index));
  pageState.index = i;

  body.innerHTML = '';
  let ghost = 0;
  pages[i].forEach((b) => {
    const node = blockNode(b);
    // 夹层按先后顺序错开浮现
    if (b.t === 'ghost') node.style.setProperty('--i', String(ghost++));
    body.appendChild(node);
  });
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

/* ---------------- 翻检物件（包裹、抽屉这类没有特写图的容器） ---------------- */
export function openInspect({ title, hint = '', tip = '', items = [], onPick, onClose }) {
  closeSlangPop();
  inspectOnClose = onClose || null;
  ctx.play('doc-open', { volume: 0.5 });
  panelEl.dataset.kind = 'inspect';
  panelEl.innerHTML = sheetShell({
    title,
    dataSingle: true,
    className: 'sheet--inspect',
    body: `
      ${hint ? `<p class="inspect__hint">${hint}</p>` : ''}
      ${tip ? `<p class="inspect__tip">${tip}</p>` : ''}
      <ul class="inspect__list">
        ${items.map(it => `
          <li class="inspect__row${it.taken ? ' is-taken' : ''}" data-id="${it.id}">
            <span class="inspect__icon">${iconOf(it.icon)}</span>
            <span class="inspect__name">${it.label}</span>
            <span class="inspect__state">${it.taken ? '已收下' : '查看'}</span>
          </li>`).join('')}
      </ul>
      <p class="inspect__note" hidden></p>`
  });

  panelEl.querySelector('.sheet__close').addEventListener('click', () => closeModal());

  const note = panelEl.querySelector('.inspect__note');
  const list = panelEl.querySelector('.inspect__list');
  list.addEventListener('click', (e) => {
    const row = e.target.closest('.inspect__row');
    if (!row || row.classList.contains('is-taken')) return;
    const it = items.find(x => x.id === row.dataset.id);
    if (!it) return;
    // onPick 返回 false：只是看看，留在原处；返回字符串：把文案铺在纸页下方
    const kept = onPick?.(it);
    ctx.play('ui-click', { volume: 0.5 });
    if (typeof kept === 'string') {
      note.hidden = false;
      note.textContent = kept;
      if (it.removeOnTake && ctx.has(it.id)) row.remove();
      return;
    }
    if (kept === false) return;
    if (note) note.hidden = true;
    if (it.removeOnTake && ctx.has(it.id)) { row.remove(); return; }
    row.classList.add('is-taken');
    const label = row.querySelector('.inspect__state');
    if (label) label.textContent = '已收下';
  });

  modal.dataset.open = 'true';
}

/* ---------------- 拼豆锁（包铁皮的橡木箱） ---------------- */
/* ---------------- 特写图 ---------------- */
export function openShot(src, caption = '') {
  closeSlangPop();
  inspectOnClose = null;
  ctx.play('doc-open', { volume: 0.5 });
  const fallback = /\.webp$/i.test(src) ? src.replace(/\.webp$/i, '.jpg') : '';
  panelEl.dataset.kind = 'shot';
  panelEl.innerHTML = `
    <div class="shot">
      <button class="shot__close" aria-label="关闭">×</button>
      <img class="shot__img" src="${src}" alt="${caption}">
      ${caption ? `<p class="shot__cap">${caption}</p>` : ''}
    </div>`;
  const img = panelEl.querySelector('.shot__img');
  if (fallback) {
    img.addEventListener('error', () => {
      img.onerror = null;
      img.src = fallback;
    }, { once: true });
  }
  panelEl.querySelector('.shot__close').addEventListener('click', () => closeModal());
  modal.dataset.open = 'true';
}

/* ---------------- 线索详情 ---------------- */
export function openClue(id) {
  closeSlangPop();
  inspectOnClose = null;
  const clue = clueView(id, ctx.state);
  // 有正文的线索直接翻原文，不拿简介顶替
  if (clue.doc) { openDoc(clue.doc); return; }
  ctx.play('doc-open', { volume: 0.45 });
  ctx.dispatch({ type: 'CLUE_SEEN', id });
  panelEl.dataset.kind = 'reader';
  const tag = clue.table
    ? SLANG_COPY.tagTable
    : clue.slang
      ? (clue.solved ? SLANG_COPY.tagSolved : SLANG_COPY.tagUnsolved)
      : '线索';
  const retry = clue.slang && !clue.solved
    ? `<button class="quiz__open" data-quiz="1">${SLANG_COPY.retryBtn}</button>`
    : '';
  panelEl.innerHTML = `
    <div class="sheet" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">${clue.name}</h2>
      <div class="sheet__rule"></div>
      <div class="sheet__body">
        <p class="sheet__tag">${tag}</p>
        <p>${clue.desc || '（尚未写下更多内容）'}</p>
        ${retry}
      </div>
    </div>`;
  panelEl.querySelector('.sheet__close').addEventListener('click', () => closeModal());
  const retryBtn = panelEl.querySelector('[data-quiz]');
  if (retryBtn) retryBtn.addEventListener('click', () => openSlangQuiz(clue.word));
  modal.dataset.open = 'true';
}

/* ---------------- 黑话对照表（道具上的「查看」） ---------------- */
export function openTable() {
  closeSlangPop();
  inspectOnClose = null;
  const table = slangTableClue(ctx.state);
  const confirmed = slangConfirmed(ctx.state);
  const filled = slangAllFilled(ctx.state) ? SLANG_ORDER.length : SLANG_ORDER.filter(w => slangGuess(ctx.state, w)).length;
  const all = filled === SLANG_ORDER.length;
  const remaining = SLANG_ORDER.length - filled;
  const status = confirmed ? SLANG_COPY.tableConfirmed : all ? '待译读' : `未完成 ${filled} / ${SLANG_ORDER.length}`;
  const rows = SLANG_ORDER.map((word) => {
    const guess = slangGuess(ctx.state, word);
    const seen = slangEncountered(ctx.state, word);
    const source = !guess && remaining <= 3 ? slangSourceLabel(word, ctx.state) : '';
    // 没在原文里点过、也没记下解释的词，连词名都不能露出来
    const unknown = !seen;
    const attrs = unknown ? 'data-locked="1"' : `data-slang="${word}"`;
    return `<button class="slang-table__row${guess ? ' is-filled' : ''}${unknown ? ' is-unknown' : ''}" type="button" ${attrs}${confirmed ? ' disabled' : ''}>
      <b>${unknown ? '？' : word}</b>
      <span>${guess || `${SLANG_COPY.tablePending}${source ? ` · ${source}` : ''}`}</span>
      <em>${confirmed ? SLANG_COPY.tableConfirmed : guess ? SLANG_COPY.tableRecorded : ''}</em>
    </button>`;
  }).join('');

  ctx.play('doc-open', { volume: 0.45 });
  panelEl.dataset.kind = 'reader';
  panelEl.innerHTML = `
    <div class="sheet sheet--slang-table" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">${table.name}</h2>
      <div class="sheet__rule"></div>
      <div class="sheet__body">
        <p class="sheet__tag">${SLANG_COPY.tagTable}</p>
        <div class="slang-table">${rows}</div>
        ${confirmed
          ? `<p class="slang-table__hint">${SLANG_COPY.tableAll}</p>
             <div class="sheet__acts">
               <p class="slang-table__status">${status}</p>
               ${ctx.state.read?.includes('cipher-2')
                 ? `<button class="btn" type="button" data-act="cipher2">打开密信二</button>`
                 : ''}
             </div>`
          : `<p class="slang-table__hint">点击词条，可以更改先前对词条含义的判断。</p>
             <div class="sheet__acts">
               <p class="slang-table__status">${status}</p>
               <button class="btn btn--primary" type="button" data-act="read"${all ? '' : ' disabled'}>
                 ${all ? SLANG_COPY.tableRead : SLANG_COPY.tableNeedFill(remaining)}
               </button>
             </div>`}
      </div>
    </div>`;
  panelEl.querySelector('.sheet__close').addEventListener('click', () => closeModal());

  panelEl.querySelectorAll('[data-slang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirmed) return;
      openSlangQuiz(btn.dataset.slang, { returnToTable: true });
    });
  });
  panelEl.querySelectorAll('[data-locked]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirmed) return;
      ctx.toast(SLANG_COPY.tableLocked, 'info', 2600);
    });
  });

  // 已通读、而且确实读过密信二：给一个回去看信的入口（合成求援信还要用它）
  panelEl.querySelector('[data-act="cipher2"]')?.addEventListener('click', () => openDoc('cipher-2'));

  const readBtn = panelEl.querySelector('[data-act="read"]');
  readBtn?.addEventListener('click', () => {
    if (!all) {
      ctx.toast(SLANG_COPY.tableNeedFill(remaining), 'warn', 2800);
      return;
    }
    const wrong = slangWrongList(ctx.state);
    if (!wrong.length) {
      ctx.dispatch({ type: 'CONFIRM_SLANG', words: SLANG_ORDER });
      ctx.play('combine-ok', { volume: 0.55 });
      ctx.toast(SLANG_COPY.tableReadOk, 'info', 4200);
      openTable();
      return;
    }
    const tries = (Number(ctx.state.flags.slangReadTries) || 0) + 1;
    ctx.setFlag(FLAG.slangReadTries, tries);
    let msg = SLANG_COPY.tableReadFail(wrong.length);
    if (tries >= 2) {
      const where = [...new Set(wrong
        .map(w => slangSourceLabel(w, ctx.state))
        .filter(Boolean)
        .map(s => s.replace(/^出处：/, '')))];
      if (where.length) msg += ` 问题可能在：${where.join('、')}。`;
    }
    if (tries >= 3) msg += ' 回到原文的句子里再读一遍。';
    ctx.toast(msg, 'warn', 5600);
    ctx.play('denied', { volume: 0.5 });
  });

  modal.dataset.open = 'true';
}

/* ---------------- 黑话：记下假说 ---------------- */
/**
 * 不即时判对错：玩家先选一个解释；整张表填完后到对照表里通读。
 * 从对照表点进来时，选完自动回到对照表。
 */
export function openSlangQuiz(word, { returnToTable = false } = {}) {
  closeSlangPop();
  const entry = slangEntry(word);
  if (!entry) return;
  if (slangConfirmed(ctx.state)) { openClue(`kw:${word}`); return; }

  const guess = slangGuess(ctx.state, word);
  const source = slangSourceLabel(word, ctx.state);
  ctx.play('doc-open', { volume: 0.45 });
  ctx.dispatch({ type: 'CLUE_SEEN', id: `kw:${word}` });
  panelEl.dataset.kind = 'reader';
  panelEl.innerHTML = `
    <div class="sheet sheet--slang-quiz" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">黑话「${word}」</h2>
      <div class="sheet__rule"></div>
      <div class="sheet__body">
        <p class="sheet__tag">${SLANG_COPY.tagRecorded}</p>
        <p class="slang-editor__source">${source || '出处：暂未记录'}</p>
        ${entry.context ? `<p class="slang-editor__context">${entry.context}</p>` : ''}
        <p class="quiz__ask">${SLANG_COPY.ask}</p>
        <div class="quiz__opts">
          ${entry.options.map((o, i) => `
            <button class="quiz__opt${guess === o ? ' is-picked' : ''}" data-opt="${i}" aria-pressed="${guess === o}">
              <b>${'ABCD'[i]}</b><span>${o}</span>
            </button>`).join('')}
        </div>
        <p class="quiz__tip"${guess ? '' : ' hidden'}>${guess ? `已记下：${guess}` : ''}</p>
      </div>
    </div>`;

  panelEl.querySelector('.sheet__close').addEventListener('click', () => closeModal());

  const tip = panelEl.querySelector('.quiz__tip');
  panelEl.querySelectorAll('.quiz__opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const picked = entry.options[Number(btn.dataset.opt)];
      recordSlangGuess(word, picked);
      panelEl.querySelectorAll('.quiz__opt').forEach((b) => {
        b.classList.toggle('is-picked', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      tip.hidden = false;
      tip.textContent = SLANG_COPY.recorded;
      if (returnToTable) {
        setTimeout(() => { if (isModalOpen()) openTable(); }, 320);
      } else {
        setTimeout(() => { if (isModalOpen()) closeModal(); }, 1400);
      }
    });
  });

  modal.dataset.open = 'true';
}

/** 记假说；第一次记录时把对照表收进道具栏，保证之后有地方改 */
function recordSlangGuess(word, guess) {
  ctx.dispatch({ type: 'SET_SLANG_GUESS', word, guess });
  if (!ctx.state.items.includes(SLANG_TABLE_ID)) {
    ctx.acquire({
      items: [SLANG_TABLE_ID],
      note: '你把第一个说法记进了对照表。',
      announce: false
    });
    ctx.pulseDock('items');
  }
  ctx.play('page-turn', { volume: 0.4 });
}

/* ---------------- 富文本 ---------------- */
const esc = (s) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function rich(text) {
  return esc(text)
    .replace(/\[\[(.+?)\]\]/g, (_, w) => `<button class="kw" data-kw="${w}">${w}</button>`)
    .replace(/~~(.+?)~~/g, '<s>$1</s>');
}

function bindKeywords(root) {
  const doc = currentDoc ? docOf(currentDoc) : null;
  const allowed = doc?.collect ? new Set(doc.collect) : null;

  root.querySelectorAll('.kw').forEach(btn => {
    const word = btn.dataset.kw;
    const solved = slangSolved(ctx.state, word);
    if (solved) {
      btn.classList.add('is-solved');
      addGloss(btn, word);
    }

    // 这封文书只允许部分词进对照表：其余词点一下只提示去别处找
    if (!solved && allowed && !allowed.has(word)) {
      btn.classList.add('is-elsewhere');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        ctx.toast('这些词应该在其他地方也见过……', 'info', 3800);
      });
      return;
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openSlangPop(word, btn);
    });
  });
}

let slangPop = null;
let slangPopCleanup = null;

function cssEscape(value) {
  return window.CSS?.escape ? CSS.escape(value) : String(value).replace(/"/g, '\\"');
}

function addGloss(btn, word) {
  if (btn.nextElementSibling?.classList.contains('kw__gloss')) return;
  const entry = slangEntry(word);
  if (!entry) return;
  const gloss = document.createElement('span');
  gloss.className = 'kw__gloss';
  gloss.textContent = `（${entry.answer}）`;
  btn.after(gloss);
}

function markSolvedWords(word) {
  if (!panelEl) return;
  panelEl.querySelectorAll(`.kw[data-kw="${cssEscape(word)}"]`).forEach((btn) => {
    btn.classList.add('is-solved');
    addGloss(btn, word);
  });
}

function closeSlangPop() {
  if (slangPopCleanup) {
    slangPopCleanup();
    slangPopCleanup = null;
  }
  if (slangPop) {
    slangPop.remove();
    slangPop = null;
  }
}

function placeSlangPop(pop, wordEl) {
  const gap = 10;
  const edge = 12;
  const r = wordEl.getBoundingClientRect();
  const pw = pop.offsetWidth;
  const ph = pop.offsetHeight;
  let left = r.left + r.width / 2 - pw / 2;
  left = Math.max(edge, Math.min(window.innerWidth - pw - edge, left));
  let top = r.top - ph - gap;
  if (top < edge) top = r.bottom + gap;
  if (top + ph > window.innerHeight - edge) {
    top = Math.max(edge, window.innerHeight - ph - edge);
  }
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function openSlangPop(word, wordEl) {
  const entry = slangEntry(word);
  if (!entry) return;
  if (slangPop?.dataset.word === word) {
    closeSlangPop();
    return;
  }
  closeSlangPop();

  const confirmed = slangConfirmed(ctx.state);
  const guess = slangGuess(ctx.state, word);
  const pop = document.createElement('div');
  pop.className = 'slang-pop';
  pop.dataset.word = word;
  pop.innerHTML = `
    <div class="slang-pop__head">
      <span class="slang-pop__word">「${word}」</span>
      <button class="slang-pop__close" type="button" aria-label="关闭">×</button>
    </div>
    ${confirmed
      ? `<p class="slang-pop__answer">${entry.answer}</p><p class="slang-pop__desc">${entry.desc}</p>`
      : `<p class="slang-pop__ask">${SLANG_COPY.ask}</p>
         <div class="slang-pop__opts">
           ${entry.options.map((o, i) => `
             <button class="slang-pop__opt${guess === o ? ' is-picked' : ''}" type="button" data-opt="${i}" aria-pressed="${guess === o}">
               <b>${'ABC'[i]}</b><span>${o}</span>
             </button>`).join('')}
         </div>
         <p class="slang-pop__tip"${guess ? '' : ' hidden'}>${guess ? `已记下：${guess}` : ''}</p>`}
  `;
  document.body.appendChild(pop);
  slangPop = pop;
  placeSlangPop(pop, wordEl);

  const closeBtn = pop.querySelector('.slang-pop__close');
  closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closeSlangPop(); });
  pop.addEventListener('pointerdown', (e) => e.stopPropagation());

  if (confirmed) {
    const onDoc = (e) => {
      if (!pop.contains(e.target) && e.target !== wordEl) closeSlangPop();
    };
    document.addEventListener('pointerdown', onDoc, true);
    slangPopCleanup = () => document.removeEventListener('pointerdown', onDoc, true);
    return;
  }

  const tip = pop.querySelector('.slang-pop__tip');
  pop.querySelectorAll('.slang-pop__opt').forEach((opt) => {
    opt.addEventListener('click', () => {
      const picked = entry.options[Number(opt.dataset.opt)];
      recordSlangGuess(word, picked);
      pop.querySelectorAll('.slang-pop__opt').forEach((b) => {
        b.classList.toggle('is-picked', b === opt);
        b.setAttribute('aria-pressed', String(b === opt));
      });
      tip.hidden = false;
      tip.textContent = `已记下：${picked}`;
      ctx.play('page-turn', { volume: 0.35 });
      setTimeout(() => closeSlangPop(), 1800);
    });
  });

  const onDoc = (e) => {
    if (!pop.contains(e.target) && e.target !== wordEl) closeSlangPop();
  };
  // 点词时浏览器可能为聚焦/滚动文书触发一次 scroll；
  // 给刚打开的气泡 240ms 宽限，避免它在手机上刚出现就被关掉。
  const openedAt = performance.now();
  const onScroll = () => {
    if (performance.now() - openedAt > 240) closeSlangPop();
  };
  const onResize = () => closeSlangPop();
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSlangPop();
      return;
    }
    const n = Number(e.key);
    if (n >= 1 && n <= entry.options.length) {
      e.preventDefault();
      e.stopPropagation();
      pop.querySelector(`.slang-pop__opt[data-opt="${n - 1}"]`)?.click();
    }
  };
  document.addEventListener('pointerdown', onDoc, true);
  pageState?.body?.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKey, true);
  slangPopCleanup = () => {
    document.removeEventListener('pointerdown', onDoc, true);
    pageState?.body?.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKey, true);
  };
}
