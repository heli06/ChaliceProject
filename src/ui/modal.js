/** 模态层：羊皮纸阅读器 / 特写图 / 线索详情 */
import { docOf, docTitle } from '../data/docs.js';
import { clueView, SLANG_TABLE_ID } from '../data/clues.js';
import { SLANG_ORDER, SLANG_COPY, slangEntry, slangSolved, slangSolvedList } from '../data/slang.js';
import { LOCK_COLS, LOCK_TARGET, LOCK_COLORS, LOCK_LEFT, LOCK_IS_GIVEN, LOCK_REVEAL_AFTER } from '../data/lock.js';
import { iconOf } from '../data/items.js';

let modal, mask, panelEl, ctx;
let currentDoc = null;
let pageState = null;   // { body, pager, pages, index }
let alchemyTimer = null;  // 炼金火候条的计时器，关窗时要停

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
  clearInterval(alchemyTimer);
  alchemyTimer = null;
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

  panelEl.querySelector('.sheet__close').addEventListener('click', closeModal);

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
  } else if (b.t === 'ghost') {
    // 密信一的夹层：贴在上一段后面，像从字缝里挤出来的一行
    // 没显形时只占位（visibility: hidden），纸上留一条空白
    p.className = b.hidden ? 'ghost is-hidden' : 'ghost';
    p.innerHTML = rich(b.v);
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
export function openInspect({ title, hint = '', tip = '', items = [], onPick }) {
  ctx.play('doc-open', { volume: 0.5 });
  panelEl.dataset.kind = 'inspect';
  panelEl.innerHTML = `
    <div class="sheet" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      ${title ? `<h2 class="sheet__title">${title}</h2>` : ''}
      <div class="sheet__rule"></div>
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
      <p class="inspect__note" hidden></p>
    </div>`;

  panelEl.querySelector('.sheet__close').addEventListener('click', closeModal);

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
      return;
    }
    if (kept === false) return;
    if (note) note.hidden = true;
    row.classList.add('is-taken');
    const label = row.querySelector('.inspect__state');
    if (label) label.textContent = '已收下';
  });

  modal.dataset.open = 'true';
}

/* ---------------- 拼豆锁（包铁皮的橡木箱） ---------------- */
/**
 * 用染色的铁棍在方格上拼出晨曦派旗上的圣杯：红底、金杯、黑座子。
 * tries / onFail 由场景层负责存档，失败次数决定提示与"查看答案"什么时候出现。
 */
export function openLock({ tries = 0, onFail, onSolved } = {}) {
  ctx.play('doc-open', { volume: 0.5 });
  panelEl.dataset.kind = 'lock';

  const cells = LOCK_TARGET.map((key, i) => (LOCK_IS_GIVEN(i) ? key : null));
  const left = { ...LOCK_LEFT };
  let fails = tries;
  let selected = null;

  panelEl.innerHTML = `
    <div class="sheet" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">包铁皮的橡木箱</h2>
      <div class="sheet__rule"></div>
      <div class="lock">
        <div class="lock__grid" style="--cols:${LOCK_COLS}"></div>
        <div class="lock__side">
          <p class="inspect__hint">箱盖凹槽里插着几根染色的铁棍。选一根填进格子，拼成正确的图案。</p>
          <div class="lock__rods"></div>
          <p class="lock__tip" hidden></p>
          <div class="lock__actions">
            <button class="btn btn--primary" data-act="confirm">确认完成</button>
            <button class="btn" data-act="reset">重新摆</button>
            <button class="btn" data-act="reveal" hidden>查看正确答案</button>
          </div>
        </div>
      </div>
    </div>`;

  panelEl.querySelector('.sheet__close').addEventListener('click', closeModal);

  const grid = panelEl.querySelector('.lock__grid');
  const rods = panelEl.querySelector('.lock__rods');
  const tip = panelEl.querySelector('.lock__tip');
  const revealBtn = panelEl.querySelector('[data-act="reveal"]');

  function paint() {
    grid.innerHTML = cells.map((key, i) => {
      const given = LOCK_IS_GIVEN(i);
      const color = key ? LOCK_COLORS[key] : null;
      return `<button class="lock__cell${key ? ' is-filled' : ''}${given ? ' is-given' : ''}"
        data-i="${i}"${color ? ` style="--c:${color.swatch}"` : ''}></button>`;
    }).join('');
    rods.innerHTML = Object.entries(LOCK_COLORS).map(([key, c]) => `
      <button class="lock__rod${selected === key ? ' is-active' : ''}" data-color="${key}" style="--c:${c.swatch}">
        <i></i><span>${c.name}</span><b>${left[key] || 0}</b>
      </button>`).join('');
  }

  function say(text) {
    tip.hidden = false;
    tip.textContent = text;
  }

  function clearPlayerCells() {
    cells.forEach((key, i) => {
      if (LOCK_IS_GIVEN(i)) return;
      if (key) left[key] = (left[key] || 0) + 1;
      cells[i] = null;
    });
  }

  rods.addEventListener('click', (e) => {
    const btn = e.target.closest('.lock__rod');
    if (!btn) return;
    selected = btn.dataset.color;
    ctx.play('lock-rod', { volume: 0.45 });
    paint();
  });

  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('.lock__cell');
    if (!btn) return;
    const i = Number(btn.dataset.i);

    if (LOCK_IS_GIVEN(i)) {
      btn.classList.add('is-stuck');
      setTimeout(() => btn.classList.remove('is-stuck'), 320);
      say('这一格是钉死的，抽不出来。');
      return;
    }
    if (cells[i]) {
      left[cells[i]] = (left[cells[i]] || 0) + 1;
      cells[i] = null;
      ctx.play('pick-up', { volume: 0.4 });
      paint();
      return;
    }
    if (!selected) { say('先在右边挑一根铁棍，再往格子里插。'); return; }
    if (!left[selected]) { say(`${LOCK_COLORS[selected].name}色的铁棍用完了，抽一根回来再换。`); return; }
    left[selected] -= 1;
    cells[i] = selected;
    ctx.play('lock-rod', { volume: 0.5 });
    paint();
  });

  panelEl.querySelector('[data-act="confirm"]').addEventListener('click', () => {
    if (cells.some(key => !key)) { say('还有格子空着，箱盖合不上。'); return; }
    const right = cells.every((key, i) => key === LOCK_TARGET[i]);
    if (!right) {
      fails += 1;
      onFail?.(fails);
      ctx.play('denied');
      // 摆错不清空：已经插好的铁棍留在原处，只抖一下提示，玩家自己改
      grid.classList.remove('is-wrong');
      void grid.offsetWidth;
      grid.classList.add('is-wrong');
      if (fails === 1) say('铁棍卡住了，箱盖纹丝不动——图案不对。已插好的铁棍还在，改几根再试。');
      else if (fails === 2) say('又卡住了。正确的图案，和营帐里悬挂的旗帜是同一个东西。');
      else say('还是不对。要不直接照着旗子摆？');
      if (fails >= LOCK_REVEAL_AFTER) revealBtn.hidden = false;
      return;
    }
    ctx.play('combine-ok');
    grid.querySelectorAll('.lock__cell').forEach(el => el.classList.add('is-open'));
    setTimeout(() => {
      closeModal();
      onSolved?.();
    }, 520);
  });

  panelEl.querySelector('[data-act="reset"]').addEventListener('click', () => {
    if (cells.every((key, i) => LOCK_IS_GIVEN(i) || !key)) {
      say('方格本来就是空的，铁棍都还在凹槽里。');
      return;
    }
    clearPlayerCells();
    paint();
    ctx.play('pick-up', { volume: 0.5 });
    say('插好的铁棍都抽回凹槽了，方格重新空出来。');
  });

  revealBtn.addEventListener('click', () => {
    clearPlayerCells();
    LOCK_TARGET.forEach((key, i) => { cells[i] = key; });
    Object.keys(left).forEach(k => { left[k] = 0; });
    revealBtn.hidden = true;
    ctx.play('page-turn');
    say('照着旗上的样子摆好了。');
    paint();
  });

  paint();
  modal.dataset.open = 'true';
}

/* ---------------- 炼金（完整的炼金套装） ---------------- */
/**
 * 照手稿走三步：硝石与绿矾三比一 → 文火缓蒸 → 冷水镇住收集瓶。
 * 错了只提示、不清进度，随时能重来；成了给一小滴强水。
 */
export function openAlchemy({ onDone } = {}) {
  ctx.play('doc-open', { volume: 0.5 });
  panelEl.dataset.kind = 'alchemy';
  panelEl.innerHTML = `
    <div class="sheet" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">炼金套装</h2>
      <div class="sheet__rule"></div>
      <div class="alchemy">
        <ol class="alchemy__steps">
          <li data-step="1">配比</li>
          <li data-step="2">文火</li>
          <li data-step="3">镇瓶</li>
        </ol>
        <div class="alchemy__stage"></div>
        <p class="alchemy__tip" hidden></p>
      </div>
    </div>`;

  panelEl.querySelector('.sheet__close').addEventListener('click', closeModal);

  const stage = panelEl.querySelector('.alchemy__stage');
  const tip = panelEl.querySelector('.alchemy__tip');
  const steps = [...panelEl.querySelectorAll('.alchemy__steps li')];

  let step = 1;
  let salt = 0;        // 硝石（要三份）
  let vitriol = 0;     // 绿矾（要一份）
  let cold = false;    // 收集瓶是否镇住
  let heat = 0;
  let heatDir = 1;

  function say(text) {
    tip.hidden = false;
    tip.textContent = text;
  }
  function markStep() {
    steps.forEach((li) => {
      const n = Number(li.dataset.step);
      li.dataset.state = n < step ? 'done' : n === step ? 'now' : '';
    });
  }
  function stopHeat() {
    clearInterval(alchemyTimer);
    alchemyTimer = null;
  }

  /* 第一步：三份硝石、一份绿矾 */
  function renderMix() {
    markStep();
    stage.innerHTML = `
      <p class="alchemy__hint">手稿：硝石与绿矾，各研细，按三比一混匀。</p>
      <div class="alchemy__row">
        <button class="alchemy__mat" data-mat="salt"><b>硝石</b><span>${salt} 份</span></button>
        <button class="alchemy__mat" data-mat="vitriol"><b>绿矾</b><span>${vitriol} 份</span></button>
      </div>
      <div class="alchemy__row">
        <button class="btn" data-act="clear">倒回</button>
        <button class="btn btn--primary" data-act="grind">研匀</button>
      </div>`;
  }

  /* 第二步：火候指针来回跑，稳在文火区间才收 */
  function renderHeat() {
    markStep();
    stage.innerHTML = `
      <p class="alchemy__hint">手稿：置陶甑中，以文火缓蒸。火太旺要焦，太小气又出不来。</p>
      <div class="alchemy__meter" data-heat="0">
        <i class="alchemy__zone"></i>
        <b class="alchemy__needle"></b>
      </div>
      <div class="alchemy__row">
        <button class="btn btn--primary" data-act="hold">稳住火</button>
      </div>`;
    const meter = stage.querySelector('.alchemy__meter');
    heat = 0;
    heatDir = 1;
    stopHeat();
    alchemyTimer = setInterval(() => {
      heat += heatDir * 2.4;
      if (heat >= 100) { heat = 100; heatDir = -1; }
      if (heat <= 0) { heat = 0; heatDir = 1; }
      meter.dataset.heat = heat;
      meter.style.setProperty('--heat', heat);
    }, 40);
  }

  /* 第三步：先镇瓶，再接气 */
  function renderCold() {
    markStep();
    stage.innerHTML = `
      <p class="alchemy__hint">手稿：接收瓶须先以冷水镇住，否则气散尽。</p>
      <div class="alchemy__row">
        <button class="alchemy__mat${cold ? ' is-done' : ''}" data-act="cold">
          <b>${cold ? '收集瓶已镇住' : '冷水镇瓶'}</b>
          <span>${cold ? '瓶壁冰凉，可以接气了' : '浸过冷水的粗布'}</span>
        </button>
      </div>
      <div class="alchemy__row">
        <button class="btn btn--primary" data-act="collect">收火取液</button>
      </div>`;
  }

  stage.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act], [data-mat]');
    if (!btn) return;

    if (btn.dataset.mat) {
      const isSalt = btn.dataset.mat === 'salt';
      if ((isSalt ? salt : vitriol) >= 6) { say('罐子装不下了，先倒回一点。'); return; }
      if (isSalt) salt += 1; else vitriol += 1;
      tip.hidden = true;
      ctx.play('grind', { volume: 0.4 });
      renderMix();
      return;
    }

    switch (btn.dataset.act) {
      case 'clear':
        salt = 0;
        vitriol = 0;
        tip.hidden = true;
        ctx.play('paper-crush', { volume: 0.4 });
        renderMix();
        break;
      case 'grind':
        if (!salt && !vitriol) { say('罐子还是空的。'); return; }
        if (salt === 3 && vitriol === 1) {
          ctx.play('grind-2', { volume: 0.55 });
          tip.hidden = true;
          step = 2;
          renderHeat();
        } else {
          ctx.play('denied', { volume: 0.5 });
          say('手稿上写的是三比一，再对一遍份数。');
        }
        break;
      case 'hold':
        if (heat >= 30 && heat <= 60) {
          stopHeat();
          ctx.play('steam', { volume: 0.5 });
          tip.hidden = true;
          step = 3;
          renderCold();
        } else {
          ctx.play('denied', { volume: 0.5 });
          say(heat > 60 ? '火太旺，甑底滋滋作响，药液要焦了。' : '火太小，气迟迟不冒，再等等。');
        }
        break;
      case 'cold':
        if (cold) return;
        cold = true;
        ctx.play('steam', { volume: 0.4 });
        tip.hidden = true;
        renderCold();
        break;
      case 'collect':
        if (!cold) {
          ctx.play('denied', { volume: 0.5 });
          say('瓶身还是温的，气一冒就散了。先把瓶镇住。');
          return;
        }
        stopHeat();
        ctx.giveItems(['acid']);
        ctx.play('combine-ok');
        ctx.toast('收集瓶底积下一小滴强水。手稿说：滴金成痕，滴石起沫。', 'info', 4600);
        onDone?.();
        closeModal();
        break;
    }
  });

  renderMix();
  modal.dataset.open = 'true';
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
  panelEl.querySelector('.sheet__close').addEventListener('click', closeModal);
  const retryBtn = panelEl.querySelector('[data-quiz]');
  if (retryBtn) retryBtn.addEventListener('click', () => openSlangQuiz(clue.word));
  modal.dataset.open = 'true';
}

/* ---------------- 黑话：三选一 ---------------- */
/**
 * 没解开的黑话：弹出两到三个选项让玩家猜。
 * 猜错只提示，停在原题；猜对写进对照表，并把这一条换成解密后的说明。
 */
export function openSlangQuiz(word) {
  const entry = slangEntry(word);
  if (!entry) return;
  if (slangSolved(ctx.state, word)) { openClue(`kw:${word}`); return; }

  ctx.play('doc-open', { volume: 0.45 });
  ctx.dispatch({ type: 'CLUE_SEEN', id: `kw:${word}` });
  panelEl.dataset.kind = 'reader';
  panelEl.innerHTML = `
    <div class="sheet" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">黑话「${word}」</h2>
      <div class="sheet__rule"></div>
      <div class="sheet__body">
        <p class="sheet__tag">营里的说法</p>
        <p class="quiz__ask">${SLANG_COPY.ask}</p>
        <div class="quiz__opts">
          ${entry.options.map((o, i) => `
            <button class="quiz__opt" data-opt="${i}">
              <b>${'ABCD'[i]}</b><span>${o}</span>
            </button>`).join('')}
        </div>
        <p class="quiz__tip" hidden></p>
      </div>
    </div>`;

  panelEl.querySelector('.sheet__close').addEventListener('click', closeModal);

  const tip = panelEl.querySelector('.quiz__tip');
  panelEl.querySelectorAll('.quiz__opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const picked = entry.options[Number(btn.dataset.opt)];
      if (picked !== entry.answer) {
        btn.classList.remove('is-wrong');
        void btn.offsetWidth;
        btn.classList.add('is-wrong');
        ctx.play('denied', { volume: 0.55 });
        tip.hidden = false;
        tip.textContent = SLANG_COPY.wrong;
        return;
      }
      solveSlang(word, btn);
    });
  });

  modal.dataset.open = 'true';
}

function solveSlang(word, btn) {
  const entry = slangEntry(word);
  btn.classList.add('is-right');
  btn.disabled = true;
  ctx.play('combine-ok', { volume: 0.55 });

  const firstSolve = !ctx.state.clues.includes(SLANG_TABLE_ID);
  ctx.dispatch({ type: 'SOLVE', id: `kw:${word}` });
  if (firstSolve) ctx.dispatch({ type: 'ADD_CLUE', id: SLANG_TABLE_ID });
  // 已经写进对照表，就没必要再在线索栏占一格
  ctx.dispatch({ type: 'REMOVE_CLUE', id: `kw:${word}` });
  ctx.pulseDock('clues');

  const all = slangSolvedList(ctx.state).length === SLANG_ORDER.length;

  // 先把"猜对了"这一下留在屏幕上，再翻成解密后的词条
  setTimeout(() => {
    if (!isModalOpen()) return;
    openClue(`kw:${word}`);
    ctx.toast(all ? SLANG_COPY.allRight : SLANG_COPY.right(word, entry.answer), 'info', 3800);
  }, 460);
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
        ctx.toast(ctx.state.solved[`kw:${word}`] ? '这条已经解开了，去黑话对照表看。' : '这条已经记下了。');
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
