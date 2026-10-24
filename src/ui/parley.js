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
 */

const CHAR_MS = 32;

const PORTRAITS = {
  jet: 'assets/portrait/v1/jet.png'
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

export function initParley(stage) {
  if (root) return;

  root = document.createElement('div');
  root.className = 'parley';
  root.hidden = true;
  root.innerHTML = `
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
  picEl = picWrap.querySelector('img');
}

export const isParleyActive = () => active;

/** 播一段对白；播完调用 onDone */
export function parley(list, { portrait, onDone: cb } = {}) {
  if (!root) return;
  clearInterval(typeTimer);
  typeTimer = null;

  lines = list.slice();
  cursor = 0;
  onDone = cb || null;
  active = true;
  root.hidden = false;
  root.style.animation = 'none';
  void root.offsetWidth;
  root.style.animation = '';

  if (portrait !== undefined) {
    if (portrait) showPortrait(portrait);
    else hidePortrait();
  }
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
    }
  }, CHAR_MS);
}

/** 点击/按键：先补全，再翻页 */
export function advance() {
  if (!active) return;
  if (typeTimer) {
    clearInterval(typeTimer);
    typeTimer = null;
    textEl.textContent = fullText;
    moreEl.hidden = false;
    return;
  }
  next();
}

function finish() {
  active = false;
  root.hidden = true;
  moreEl.hidden = true;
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
  if (root) root.hidden = true;
}

/* ---------------- 立绘 ---------------- */
export function showPortrait(name) {
  const src = PORTRAITS[name];
  if (!src || !picWrap) return;
  if (picWrap.dataset.who !== name) {
    picEl.src = src;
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
