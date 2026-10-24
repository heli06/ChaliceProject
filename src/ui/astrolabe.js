/**
 * 星盘小游戏（阶段七）
 *
 * 两步都靠"看"，不靠数字：
 *   1. 背面测角：拖动照准仪，让它的延长线压住北斗勺柄中间的「开阳」。点「读取高度角」。
 *      偏了就说视线没对上；两次都没对上，才提示别对着勺口。
 *   2. 正面定位：把星标拖到刚才读出的那道高度圈上。三十、四十五、六十三道圈挨得很近，
 *      差一点时间指针就歪到别的时辰；确认对了，指针停在 23:00。
 *
 * 判定用「度」，界面上不显示度——只在第三步把时间亮出来。
 * 错三次给「查看刻度」，把当前度数摊在明面上，免得在触屏上跟两像素较劲。
 */
let ctx = null;
let panelEl = null;
let modalEl = null;
let closeModal = null;

/** 背面：量角器圆心在左下，弧朝右上 */
const P = { x: 150, y: 322 };
const ARC_R = 262;
/** 正面：盘面圆心 */
const C = { x: 320, y: 178 };
const RINGS = [
  { deg: 30, r: 80 },
  { deg: 45, r: 110 },
  { deg: 60, r: 140 }
];
const MEASURED = 45;
const TOL_ANGLE = 2.5;      // 第一步：对星星（手机上 1° 只有一像素多，别卡太死）
const TOL_RING = 1.8;       // 第二步：对圈
const NEAR_RING = 0.45;     // 星标贴近某道圈时那道圈会亮，给触屏一个准头
const WRONG_HELP_AFTER = 3;

export function initAstrolabe(deps) {
  ctx = deps.ctx;
  panelEl = deps.panelEl;
  modalEl = deps.modalEl;
  closeModal = deps.closeModal;
}

/* ---------------- 几何 ---------------- */
const rad = (deg) => (deg * Math.PI) / 180;
const polar = (cx, cy, r, deg) => ({
  x: cx + r * Math.cos(rad(deg)),
  y: cy - r * Math.sin(rad(deg))
});
const fix = (n) => n.toFixed(1);
/** 星标半径 → 高度角：30°/45°/60° 分别落在 80 / 110 / 140 上 */
const radiusToDeg = (r) => 0.5 * r - 10;
const degToRadius = (d) => (d + 10) / 0.5;
/** 把客户端坐标换到 SVG 的 viewBox 坐标 */
function toView(svg, e) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

/* ---------------- 星图 ---------------- */
/** 北斗：勺口四颗在右上，勺柄三颗往左下，开阳正好在 45° 的射线上 */
const DIPPER = [
  { n: '天枢', x: 400, y: 100, r: 3.0 },
  { n: '天璇', x: 420, y: 132, r: 2.9 },
  { n: '天玑', x: 390, y: 158, r: 2.9 },
  { n: '天权', x: 372, y: 128, r: 2.5 },
  { n: '玉衡', x: 345, y: 130, r: 3.1 },
  { n: '开阳', x: 323, y: 147, r: 3.8 },
  { n: '摇光', x: 297, y: 166, r: 3.0 }
];
const DIPPER_LINE = '400,100 420,132 390,158 372,128 400,100 345,130 323,147 297,166';

function starsMarkup() {
  const others = DIPPER.map(s => `
    <circle class="astro__star" cx="${s.x}" cy="${s.y}" r="${s.r}"></circle>
    <circle class="astro__halo" cx="${s.x}" cy="${s.y}" r="${s.r * 3.4}"></circle>`).join('');
  // 开阳旁边那颗小伴星（辅）：别让它抢了视线
  return `
    <polyline class="astro__link" points="${DIPPER_LINE}"></polyline>
    ${others}
    <circle class="astro__star astro__star--key" cx="323" cy="147" r="3.8"></circle>
    <circle class="astro__halo" cx="323" cy="147" r="15"></circle>
    <circle class="astro__star astro__star--tiny" cx="330" cy="140" r="1.4"></circle>`;
}

/** 第一步：黄铜量角器 + 照准仪 + 夜空 */
function step1Markup() {
  const ticks = [];
  for (let a = 0; a <= 90; a += 5) {
    const long = a % 15 === 0;
    const p1 = polar(P.x, P.y, ARC_R, a);
    const p2 = polar(P.x, P.y, ARC_R - (long ? 20 : 10), a);
    ticks.push(`<line class="astro__tick${long ? ' is-long' : ''}" x1="${fix(p1.x)}" y1="${fix(p1.y)}" x2="${fix(p2.x)}" y2="${fix(p2.y)}"></line>`);
  }
  const labels = [0, 30, 60, 90].map((a) => {
    const p = polar(P.x, P.y, ARC_R - 40, a);
    return `<text class="astro__label" x="${fix(p.x)}" y="${fix(p.y + 4)}">${a}</text>`;
  }).join('');
  const arc = `M ${P.x + ARC_R} ${P.y} A ${ARC_R} ${ARC_R} 0 0 0 ${P.x} ${P.y - ARC_R}`;

  return `
    <defs>
      <radialGradient id="astro-brass" cx="35%" cy="75%" r="80%">
        <stop offset="0" stop-color="#e3c483"></stop>
        <stop offset="55%" stop-color="#b08a44"></stop>
        <stop offset="100%" stop-color="#5d4520"></stop>
      </radialGradient>
    </defs>
    ${starsMarkup()}
    <path class="astro__limb" d="${arc}"></path>
    <path class="astro__arc" d="${arc}"></path>
    ${ticks.join('')}
    ${labels}
    <circle class="astro__hub" cx="${P.x}" cy="${P.y}" r="9"></circle>
    <g id="astro-alidade" class="astro__alidade" transform="rotate(-30 ${P.x} ${P.y})">
      <line class="astro__rule-line" x1="${P.x}" y1="${P.y}" x2="${P.x + 306}" y2="${P.y}"></line>
      <circle class="astro__tip-dot" cx="${P.x + 306}" cy="${P.y}" r="4"></circle>
    </g>`;
}

/** 第二步：盘面同心圆 + 可转的星盘网 + 外圈时辰指针 */
function step2Markup() {
  // 三道圈的刻度统一压在左侧水平线上：三行一字排开，不会互相压住，也不挡时辰刻度
  const rings = RINGS.map((ring) => `
    <circle class="astro__ring${ring.deg === 45 ? ' is-target' : ''}" data-ring="${ring.deg}"
      cx="${C.x}" cy="${C.y}" r="${ring.r}"></circle>
    <line class="astro__ring-tick" x1="${C.x - ring.r - 3}" y1="${C.y}" x2="${C.x - ring.r - 11}" y2="${C.y}"></line>
    <text class="astro__ring-label" x="${C.x - ring.r - 14}" y="${C.y + 4}">${ring.deg}</text>`).join('');

  const hours = [];
  for (let h = 0; h < 24; h += 1) {
    const long = h % 6 === 0;
    const p1 = polar(C.x, C.y, 148, 90 - h * 15);
    const p2 = polar(C.x, C.y, 148 - (long ? 12 : 6), 90 - h * 15);
    hours.push(`<line class="astro__hour-tick${long ? ' is-long' : ''}" x1="${fix(p1.x)}" y1="${fix(p1.y)}" x2="${fix(p2.x)}" y2="${fix(p2.y)}"></line>`);
  }
  // 只标 0 与 12：左右两侧留给高度圈的刻度
  const hourLabels = [0, 12].map((h) => {
    const p = polar(C.x, C.y, 166, 90 - h * 15);
    return `<text class="astro__hour-label" x="${fix(p.x)}" y="${fix(p.y + 4)}">${h}</text>`;
  }).join('');

  return `
    <defs>
      <radialGradient id="astro-plate" cx="50%" cy="45%" r="60%">
        <stop offset="0" stop-color="#1b2433"></stop>
        <stop offset="100%" stop-color="#0a0d13"></stop>
      </radialGradient>
    </defs>
    <circle class="astro__dial" cx="${C.x}" cy="${C.y}" r="150"></circle>
    <circle class="astro__rim" cx="${C.x}" cy="${C.y}" r="150"></circle>
    ${hours.join('')}
    ${hourLabels}
    ${rings}
    <g id="astro-arm" class="astro__arm">
      <line x1="${C.x}" y1="${C.y}" x2="${C.x}" y2="${C.y - 110}"></line>
    </g>
    <circle class="astro__hub" cx="${C.x}" cy="${C.y}" r="7"></circle>
    <g id="astro-reaching" class="astro__rete">
      <circle class="astro__rete-ring" cx="${C.x}" cy="${C.y}" r="150"></circle>
    </g>
    <g id="astro-star" class="astro__star-head" data-grab="1">
      <circle class="astro__star-glow" r="20"></circle>
      <circle class="astro__star-body" r="5"></circle>
      <line class="astro__star-cross" x1="-10" y1="0" x2="10" y2="0"></line>
      <line class="astro__star-cross" x1="0" y1="-10" x2="0" y2="10"></line>
    </g>
    <g id="astro-hour" class="astro__hour-hand" transform="rotate(0 ${C.x} ${C.y})">
      <line x1="${C.x}" y1="${C.y}" x2="${C.x}" y2="${C.y - 122}"></line>
      <circle cx="${C.x}" cy="${C.y - 122}" r="3.4"></circle>
    </g>`;
}

/* ---------------- 打开 ---------------- */
export function openAstrolabe({ onSolved } = {}) {
  ctx.play('doc-open', { volume: 0.5 });
  panelEl.dataset.kind = 'astrolabe';

  const u = {
    step: 1,
    angle: 28,          // 照准仪当前角度
    star: { r: 92, a: 118 },  // 星标：半径与方位角（只用于显示）
    hour: 0,            // 时辰指针角度
    fails1: 0,
    fails2: 0,
    drag: null,
    done: false
  };

  panelEl.innerHTML = `
    <div class="sheet" data-single="true">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">星盘</h2>
      <div class="sheet__rule"></div>
      <div class="astro">
        <ol class="astro__steps">
          <li data-step="1">测角</li>
          <li data-step="2">对刻度</li>
        </ol>
        <p class="astro__goal"></p>
        <div class="astro__stage">
          <svg class="astro__svg" viewBox="0 0 640 360" tabindex="0" role="application"
            aria-label="星盘操作区：拖动指针"></svg>
        </div>
        <p class="astro__tip" hidden></p>
        <div class="astro__actions">
          <button class="astro__nudge" data-act="fine-left" aria-label="向左微调">‹</button>
          <button class="btn btn--primary" data-act="read">读取高度角</button>
          <button class="astro__nudge" data-act="fine-right" aria-label="向右微调">›</button>
          <button class="btn" data-act="help" hidden>查看刻度</button>
        </div>
      </div>
    </div>`;

  const svg = panelEl.querySelector('.astro__svg');
  const goal = panelEl.querySelector('.astro__goal');
  const tip = panelEl.querySelector('.astro__tip');
  const btnRead = panelEl.querySelector('[data-act="read"]');
  const btnHelp = panelEl.querySelector('[data-act="help"]');
  const steps = [...panelEl.querySelectorAll('.astro__steps li')];

  panelEl.querySelector('.sheet__close').addEventListener('click', () => closeModal());

  /* ---------- 文案 ---------- */
  function say(text, kind = '') {
    tip.hidden = !text;
    tip.textContent = text || '';
    tip.dataset.kind = kind;
  }
  function setStep(n) {
    u.step = n;
    steps.forEach((li) => {
      const k = Number(li.dataset.step);
      li.dataset.state = k < n ? 'done' : k === n ? 'now' : '';
    });
    btnRead.textContent = n === 1 ? '读取高度角' : '确认对齐';
    btnHelp.hidden = true;
  }

  /* ---------- 绘制 ---------- */
  function paintAlidade() {
    const g = svg.querySelector('#astro-alidade');
    if (g) g.setAttribute('transform', `rotate(${-u.angle} ${P.x} ${P.y})`);
  }
  function starPoint() {
    return polar(C.x, C.y, u.star.r, u.star.a);
  }
  function paintStar() {
    const g = svg.querySelector('#astro-star');
    if (!g) return;
    const p = starPoint();
    g.setAttribute('transform', `translate(${fix(p.x)} ${fix(p.y)})`);
    const arm = svg.querySelector('#astro-arm line');
    if (arm) {
      arm.setAttribute('x2', fix(p.x));
      arm.setAttribute('y2', fix(p.y));
    }
    // 靠近某道圈时那道圈亮一下：不是吸附，只是让"对准了"看得见
    const deg = radiusToDeg(u.star.r);
    svg.querySelectorAll('.astro__ring').forEach((ring) => {
      ring.classList.toggle('is-near', Math.abs(deg - Number(ring.dataset.ring)) < NEAR_RING);
    });
  }
  function paintHour() {
    const g = svg.querySelector('#astro-hour');
    if (g) g.setAttribute('transform', `rotate(${u.hour} ${C.x} ${C.y})`);
  }

  /* ---------- 第一步 ---------- */
  function mountStep1() {
    setStep(1);
    goal.textContent = '拖动照准仪，让它的延长线压住北斗勺柄中间那颗星——开阳。';
    svg.innerHTML = step1Markup();
    paintAlidade();
    say('');
  }

  function angleAt(e) {
    const p = toView(svg, e);
    const dx = p.x - P.x;
    const dy = P.y - p.y;
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    return Math.max(0, Math.min(90, deg));
  }

  function readAngle() {
    if (u.step !== 1) return;
    if (Math.abs(u.angle - MEASURED) <= TOL_ANGLE) {
      ctx.play('combine-ok', { volume: 0.5 });
      say(`对准了。高度角：${MEASURED}°。`, 'ok');
      setStep(2);
      setTimeout(mountStep2, 620);
      return;
    }
    u.fails1 += 1;
    ctx.play('denied', { volume: 0.5 });
    svg.classList.remove('is-shake');
    void svg.getBoundingClientRect();
    svg.classList.add('is-shake');
    if (u.fails1 >= 2) {
      say('视线偏了，没对准星星。勺子中间那颗才是开阳，别对着勺口那四颗。', 'warn');
    } else {
      say('视线偏了，没对准星星。', 'warn');
    }
  }

  /* ---------- 第二步 ---------- */
  function mountStep2() {
    if (!panelEl.contains(svg)) return;
    setStep(2);
    goal.textContent = `星标要压住 ${MEASURED}° 那道圈。三道圈挨得很近，差一点，时间就歪到别的时辰。`;
    svg.innerHTML = step2Markup();
    u.star.a = 118;
    u.star.r = 92;
    paintStar();
    paintHour();
    say('');
  }

  function starTo(e) {
    const p = toView(svg, e);
    const dx = p.x - C.x;
    const dy = C.y - p.y;
    const dist = Math.hypot(dx, dy);
    u.star.r = Math.max(66, Math.min(146, dist));
    u.star.a = (Math.atan2(dy, dx) * 180) / Math.PI;
  }

  function confirmRing() {
    if (u.step !== 2) return;
    const deg = radiusToDeg(u.star.r);
    if (Math.abs(deg - MEASURED) <= TOL_RING) {
      u.done = true;
      btnRead.disabled = true;
      btnHelp.hidden = true;
      // 指针转到 23:00
      u.hour = 345;
      paintHour();
      ctx.play('lock-open', { volume: 0.55 });
      svg.querySelector('[data-ring="45"]')?.classList.add('is-hit');
      say('', '');
      finish();
      return;
    }
    u.fails2 += 1;
    ctx.play('denied', { volume: 0.5 });
    svg.classList.remove('is-shake');
    void svg.getBoundingClientRect();
    svg.classList.add('is-shake');
    // 偏内 → 星高得离谱，时间还早；偏外 → 星压得低，天快亮了
    const high = deg > MEASURED;
    u.hour = high ? 30 : 120;    // 2:00 / 8:00
    paintHour();
    if (u.fails2 === 1) {
      say(`指针歪到了 ${high ? '2:00' : '8:00'}。天边连个亮光都没有，这个时辰不对，再挪。`, 'warn');
    } else if (u.fails2 === 2) {
      say('放屁，还是不对。你看错圈了——认准中间那道。', 'warn');
    } else {
      say('别跟两像素较劲了，把刻度摊开看。', 'warn');
      btnHelp.hidden = false;
    }
  }

  function showHelp() {
    if (u.step !== 2) return;
    const deg = radiusToDeg(u.star.r);
    ctx.play('page-turn', { volume: 0.5 });
    say(`星标现在压在 ${deg.toFixed(1)}°。${MEASURED}° 那道圈在它${deg > MEASURED ? '外' : '里'}侧，差 ${Math.abs(deg - MEASURED).toFixed(1)}°。`, 'info');
    btnHelp.hidden = true;
  }

  /* ---------- 结算 ---------- */
  function finish() {
    ctx.setFlag('timeRead');
    ctx.play('hum', { volume: 0.35 });
    const astro = panelEl.querySelector('.astro');
    astro.classList.add('is-done');
    const box = document.createElement('div');
    box.className = 'astro__result';
    box.innerHTML = `
      <p class="astro__time">子时三刻 · 23:00</p>
      <p class="astro__line">你：快到晨祷的时辰了。</p>
      <button class="btn btn--primary" data-act="close">收起星盘</button>`;
    astro.appendChild(box);
    box.querySelector('[data-act="close"]').addEventListener('click', () => {
      closeModal({ silent: true });
      setTimeout(() => onSolved?.(), 200);
    });
    goal.textContent = '';
    btnRead.hidden = true;
  }

  /* ---------- 指针 ---------- */
  svg.addEventListener('pointerdown', (e) => {
    if (u.step !== 1 && u.step !== 2) return;
    if (u.done) return;
    svg.focus?.({ preventScroll: true });
    svg.setPointerCapture?.(e.pointerId);
    u.drag = { id: e.pointerId, mode: u.step === 1 ? 'angle' : 'star' };
    if (u.step === 1) {
      u.angle = angleAt(e);
      paintAlidade();
    } else {
      // 点盘面任意处，星标就挪到那儿（触屏上比抓 5 像素的小星容易）
      starTo(e);
      paintStar();
    }
    e.preventDefault();
  });

  svg.addEventListener('pointermove', (e) => {
    if (!u.drag || e.pointerId !== u.drag.id) return;
    if (u.step === 1) {
      u.angle = angleAt(e);
      paintAlidade();
    } else if (u.step === 2) {
      starTo(e);
      paintStar();
    }
  });

  const endDrag = (e) => {
    if (!u.drag) return;
    if (e && e.pointerId !== u.drag.id) return;
    u.drag = null;
  };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  // 键盘也能微调：方向键 1°，按住 Shift 0.2°
  svg.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.2 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (u.step === 1) { u.angle = Math.max(0, u.angle - step); paintAlidade(); }
      else if (u.step === 2) { u.star.r = Math.max(66, u.star.r - step * 2); paintStar(); }
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (u.step === 1) { u.angle = Math.min(90, u.angle + step); paintAlidade(); }
      else if (u.step === 2) { u.star.r = Math.min(146, u.star.r + step * 2); paintStar(); }
    }
  });

  btnRead.addEventListener('click', () => {
    if (u.done) return;
    if (u.step === 1) readAngle();
    else confirmRing();
  });
  btnHelp.addEventListener('click', showHelp);

  /**
   * 微调按钮：触屏上用手指对准一度太难，留一对小箭头按度走。
   * 第一步转照准仪，第二步挪星标的半径（2 单位 = 1°）。
   */
  const fine = (dir) => {
    if (u.done) return;
    if (u.step === 1) {
      u.angle = Math.max(0, Math.min(90, u.angle + dir));
      paintAlidade();
    } else if (u.step === 2) {
      u.star.r = Math.max(66, Math.min(146, u.star.r + dir * 2));
      paintStar();
    }
    ctx.play('ui-hover', { volume: 0.3 });
  };
  panelEl.querySelector('[data-act="fine-left"]').addEventListener('click', () => fine(-1));
  panelEl.querySelector('[data-act="fine-right"]').addEventListener('click', () => fine(1));

  mountStep1();
  modalEl.dataset.open = 'true';
}
