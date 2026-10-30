/**
 * 过场对话：底部对话框 + 立绘 + 逐字 + 点击推进
 *
 * 只给"杰特进帐之后"的段落用（第一幕、第二幕、尾声）。前半章的字幕仍走
 * main.js 的 say / saySeq，两者互不干扰。
 *
 * 规则：
 *   - 每句先逐字打出来；打到一半点一下 → 立刻补全，再点 → 下一句
 *   - 名字为空的行当旁白（灰一点的正文，不显示名牌）
 *   - 立绘跟着行切换：line.portrait = 'jet' 显示，null 收起
 *   - line.onShow：这一句露头时触发一次，用来卡音效 / 抬旗帜
 *   - opts.choices：最后一句打完字后，在框上方浮出几个选项；点/按 1-3 选择，
 *     选完调用 onDone(index)，由调用方接下一段。选项期间点击不再翻页。
 */

const CHAR_MS = 32;

const PORTRAITS = {
  jet: {
    src: 'assets/portrait/v1/jet.webp',
    fallback: 'assets/portrait/v1/jet.png'
  }
};

let root = null;
let boxEl = null;
let whoEl = null;
let textEl = null;
let moreEl = null;
let picWrap = null;
let picEl = null;

let lines = [];
let cursor = 0;
let fullText = '';
let typeTimer = null;
let onDone = null;
let active = false;

let choicesEl = null;
let choiceButtons = [];
let choiceOptions = null;
let choicePicked = false;

export function initParley(stage) {
  if (root) return;

  root = document.createElement('div');
  root.className = 'parley';
  root.hidden = true;
  root.innerHTML = `
    <div class="parley__choices" hidden></div>
    <p class="parley__who" hidden></p>
    <p class="parley__text"></p>
    <span class="parley__more" hidden>▾</span>`;
  stage.appendChild(root);

  picWrap = document.createElement('div');
  picWrap.className = 'portrait';
  picWrap.hidden = true;
  picWrap.innerHTML = '<img alt="">';
  stage.appendChild(picWrap);

  boxEl = root;
  whoEl = root.querySelector('.parley__who');
  textEl = root.querySelector('.parley__text');
  moreEl = root.querySelector('.parley__more');
  choicesEl = root.querySelector('.parley__choices');
  picEl = picWrap.querySelector('img');

  // 选项的键盘快捷键：1 / 2 / 3
  window.addEventListener('keydown', (e) => {
    if (!active || !choiceOptions || choicesEl.hidden) return;
    const n = Number(e.key);
    if (!n || n < 1 || n > choiceButtons.length) return;
    e.preventDefault();
    pick(n - 1);
  });

  window.addEventListener('resize', reserveHeight);
  document.fonts?.ready?.then(reserveHeight).catch(() => {});
}

/** 按这一整段对话里最长的一行预留框高，避免逐字到第二行时突然跳高 */
function reserveHeight() {
  if (!root || root.hidden || !boxEl || !textEl || !lines.length) {
    if (boxEl) boxEl.style.minHeight = '';
    return;
  }

  const prev = textEl.textContent;
  boxEl.style.minHeight = '';
  let max = 0;
  for (const line of lines) {
    textEl.textContent = typeof line === 'string' ? line : (line?.text || '');
    max = Math.max(max, boxEl.getBoundingClientRect().height);
  }
  textEl.textContent = prev;
  if (max > 0) boxEl.style.minHeight = `${Math.ceil(max)}px`;
}

export const isParleyActive = () => active;

/** 播一段对白；播完调用 onDone。opts.choices 时，最后一句后浮出选项 */
export function parley(list, { portrait, onDone: cb, choices } = {}) {
  if (!root) return;
  clearInterval(typeTimer);
  typeTimer = null;

  const wasOpen = !root.hidden;
  hideChoices();
  choiceOptions = choices || null;
  choicePicked = false;

  lines = list.slice();
  cursor = 0;
  onDone = cb || null;
  active = true;
  root.hidden = false;
  // 同一段对话里接下一节时不要重新淡入，免得每问一次闪一下
  if (!wasOpen) {
    root.style.animation = 'none';
    void root.offsetWidth;
    root.style.animation = '';
  }

  if (portrait !== undefined) {
    if (portrait) showPortrait(portrait);
    else hidePortrait();
  }
  reserveHeight();
  next();
}

function next() {
  if (cursor >= lines.length) {
    finish();
    return;
  }
  const line = lines[cursor];
  cursor += 1;

  if (line.portrait === null) hidePortrait();
  else if (line.portrait) showPortrait(line.portrait);

  const who = line.who || '';
  whoEl.textContent = who;
  whoEl.hidden = !who;
  root.classList.toggle('is-narr', !who);

  // 这一句出现时要做的事（例如圣咏要卡在"从石板中炸响"这一句起）
  if (line.onShow) line.onShow();

  fullText = line.text || '';
  textEl.textContent = '';
  moreEl.hidden = true;

  let i = 0;
  clearInterval(typeTimer);
  typeTimer = setInterval(() => {
    i += 1;
    textEl.textContent = fullText.slice(0, i);
    if (i >= fullText.length) {
      clearInterval(typeTimer);
      typeTimer = null;
      moreEl.hidden = false;
      maybeShowChoices();
    }
  }, CHAR_MS);
}

/** 点击/按键：先补全，再翻页；选项浮出时不响应翻页 */
export function advance() {
  if (!active) return;
  if (choicesEl && !choicesEl.hidden) return;
  if (typeTimer) {
    clearInterval(typeTimer);
    typeTimer = null;
    textEl.textContent = fullText;
    moreEl.hidden = false;
    maybeShowChoices();
    return;
  }
  next();
}

/* ---------------- 选项 ---------------- */
function maybeShowChoices() {
  if (!choiceOptions || choicePicked) return;
  if (cursor < lines.length) return;        // 还没到最后一句
  choicesEl.innerHTML = '';
  choiceButtons = choiceOptions.map((opt, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'parley__choice';
    b.innerHTML = `<b>${i + 1}</b><span>${opt.text}</span>`;
    b.addEventListener('click', (e) => { e.stopPropagation(); pick(i); });
    choicesEl.appendChild(b);
    return b;
  });
  choicesEl.hidden = false;
  moreEl.hidden = true;
}

function hideChoices() {
  if (!choicesEl) return;
  choicesEl.hidden = true;
  choicesEl.innerHTML = '';
  choiceButtons = [];
}

function pick(i) {
  if (!choiceOptions || choicePicked) return;
  choicePicked = true;
  const cb = onDone;
  onDone = null;
  active = false;
  hideChoices();
  moreEl.hidden = true;
  if (cb) cb(i);
}

function finish() {
  active = false;
  root.hidden = true;
  if (boxEl) boxEl.style.minHeight = '';
  moreEl.hidden = true;
  hideChoices();
  choiceOptions = null;
  const cb = onDone;
  onDone = null;
  if (cb) cb();
}

/** 强制收起（章末卡、切场景） */
export function hideParley() {
  active = false;
  clearInterval(typeTimer);
  typeTimer = null;
  onDone = null;
  choiceOptions = null;
  choicePicked = false;
  hideChoices();
  if (boxEl) boxEl.style.minHeight = '';
  if (root) root.hidden = true;
}

/* ---------------- 立绘 ---------------- */
export function showPortrait(name) {
  const art = PORTRAITS[name];
  if (!art || !picWrap) return;
  if (picWrap.dataset.who !== name) {
    picEl.onerror = () => {
      if (!art.fallback) return;
      picEl.onerror = null;
      picEl.src = art.fallback;
    };
    picEl.src = art.src;
    picWrap.dataset.who = name;
  }
  picWrap.hidden = false;
  requestAnimationFrame(() => picWrap.classList.add('is-in'));
}

export function hidePortrait(immediate = false) {
  if (!picWrap) return;
  picWrap.classList.remove('is-in');
  // 星盘这种整屏面板要立刻盖上来，不能等淡出
  if (immediate) picWrap.hidden = true;
}
