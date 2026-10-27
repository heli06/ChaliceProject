/**
 * 简易炼金台
 * 三步都是"手上拿着东西去做一件事"，不再是点按钮：
 *   1. 研磨：把硝石、绿矾从陶罐倒进碗里（拖动，或点罐再点碗），拿石杵捣八下
 *   2. 控温：把碗端到火盆上（拖动，或点碗再点火盆），按住皮风箱鼓风：先把余烬吹成明火，
 *      再把温度顶进反应区。捏一下风就鼓一下，松手风停、温度回落。
 *   3. 捕雾：拖起挂着软管的收集罩，罩住从碗口飘起的白雾；雾在罩里聚一下，
 *      顺着管子流进收集瓶。罩住即锁定，松手弹回铜钩。
 * 软管每帧重算三次贝塞尔：向上接到罩顶，中间靠重力下垂，罩子走得比管子快，
 * 看上去就是管子被拖着走。瓶后另有一盘备用软管，拉远时收紧。
 * 白雾、火星与火光由 alchemyFx.js 画在一层 canvas 上，DOM 只留命中盒。
 */
import { ART } from './alchemyArt.js';
import { createFx } from './alchemyFx.js';
import { hasAchievement } from '../core/meta.js';

let ctx = null;
let panelEl = null;
let modalEl = null;
let closeModal = null;

let raf = null;
let mistTimer = null;
let coolTimer = null;
let live = null;
let fx = null;

const CH = 'alchemy';          // 音效频道：关窗时按频道清尾巴，不误伤别处

export function initAlchemy(deps) {
  ctx = deps.ctx;
  panelEl = deps.panelEl;
  modalEl = deps.modalEl;
  closeModal = deps.closeModal;
}

/** 关窗时把火候循环、白雾、粒子层与各种监听一起停掉 */
export function stopAlchemy({ restoreScene = true } = {}) {
  cancelAnimationFrame(raf);
  clearInterval(mistTimer);
  clearTimeout(coolTimer);
  raf = null;
  mistTimer = null;
  coolTimer = null;
  fx?.destroy();
  fx = null;
  // 长音效（蒸汽、研磨）不跟着窗口一起留着响
  ctx?.cutSfx?.(CH, { fade: 110 });
  if (live) {
    clearTimeout(live.skipTimer);
    live.unbind?.();
    live = null;
  }
  if (restoreScene) unmuteScene();
}

/* 炼金台是全屏的，进来先把场景的烛火底噪收掉，出去再放回来 */
let sceneMuted = false;
function muteScene() {
  if (sceneMuted) return;
  sceneMuted = true;
  ctx.muteScene?.(true);
  ctx.stopLoop?.();
}
function unmuteScene() {
  if (!sceneMuted) return;
  sceneMuted = false;
  const st = ctx.state;
  // 让收瓶那一声音先落地，底噪晚一点再淡入，听感上就是"走出炼金房"
  setTimeout(() => {
    if (sceneMuted) return;    // 期间又打开了炼金台，别把底噪抢回来
    ctx.muteScene?.(false);
    ctx.audioLoop?.(st);
  }, 700);
}

/* ---------------- 常量 ---------------- */
/** 手稿上的配方：硝石三份、绿矾一份。玩家看不到这行，得自己对。 */
const NEED = { salt: 3, vitriol: 1 };
/** 每只罐子里备五份，倒多了可以倒掉重来 */
const STOCK = { salt: 5, vitriol: 5 };
const GRIND_MAX = 8;
const HOLD_TARGET = 3000;      // 反应区累计三秒
const HEAT_GOOD = [38, 90];    // 最佳反应区
const HEAT_OVER = 92;          // 超温出毒烟
const HOOD_SNAP = 30;          // 罩口对白雾的吸附半径（px）
const FLOW_MS = 900;           // 一滴液体走完软管
const BLOW_LIGHT = 0.42;       // 风量到这个程度，余烬被吹成明火
const BLOW_UP = 0.0058;        // 捏下时风量逼近 1 的速度
const BLOW_DOWN = 0.0034;      // 松手后风量回落的速度

const GOALS = {
  1: '把硝石、绿矾罐拖进陶碗（或点罐再点碗）；配好后点击石杵研磨。',
  2: '把碗拖到火盆上（或点碗再点火盆），按住皮风箱鼓风，把温度顶进黄橙色区间。',
  3: '白烟起来了。按住收集罩，把它拖到白雾上；罩住后松手。'
};

/* ---------------- 壳 ---------------- */
function shell() {
  return `
    <div class="sheet" data-single="true" data-kind="alchemy">
      <button class="sheet__close" aria-label="关闭">×</button>
      <h2 class="sheet__title">简易炼金台</h2>
      <div class="sheet__rule"></div>
      <div class="alchemy">
        <button class="alchemy__skip" type="button" data-act="skip" aria-hidden="true" title="跳过这台小游戏">跳过</button>
        <ol class="alchemy__steps">
          <li data-step="1">研磨</li>
          <li data-step="2">控温</li>
          <li data-step="3">捕雾</li>
        </ol>
        <p class="alchemy__goal"></p>

        <div class="alchemy__stage">
          <svg class="alchemy__hose" aria-hidden="true">
            <path class="hose__outer"></path>
            <path class="hose__inner"></path>
            <circle class="hose__drop" r="6"></circle>
          </svg>

          <div class="alchemy__bench">
            <div class="alchemy__col alchemy__col--mats">
              <button class="alchemy__jar" data-mat="salt" data-drag="jar" aria-label="硝石罐">
                ${ART.jar}
                <b class="alchemy__jar-name">硝石</b>
                <span class="alchemy__jar-count">${STOCK.salt} 份</span>
              </button>
              <button class="alchemy__jar" data-mat="vitriol" data-drag="jar" aria-label="绿矾罐">
                ${ART.jar}
                <b class="alchemy__jar-name">绿矾</b>
                <span class="alchemy__jar-count">${STOCK.vitriol} 份</span>
              </button>
            </div>

            <div class="alchemy__col alchemy__col--center">
              <div class="alchemy__bowl-slot">
                <button class="alchemy__bowl" data-drag="bowl" aria-label="陶碗">
                  ${ART.bowl}
                  <span class="alchemy__dots"></span>
                </button>
                <button class="alchemy__pestle" data-act="grind" aria-label="用石杵研磨" hidden>
                  ${ART.pestle}
                </button>
              </div>
              <div class="alchemy__fire-slot">
                <button class="alchemy__bellows" data-act="blow" aria-label="按住皮风箱鼓风">
                  ${ART.bellows}
                  <span class="alchemy__bellows-hint">鼓风</span>
                </button>
                <button class="alchemy__fire" data-drop="fire" aria-label="火盆" data-embers="1">
                  ${ART.fire}
                </button>
              </div>
            </div>

            <div class="alchemy__col alchemy__col--right">
              <div class="alchemy__gauges">
                <div class="alchemy__thermo" hidden aria-hidden="true">
                  <i class="alchemy__thermo-good"></i>
                  <i class="alchemy__thermo-mercury"></i>
                  <i class="alchemy__thermo-bulb"></i>
                </div>
                <div class="alchemy__hold" hidden aria-hidden="true"><i></i></div>
              </div>

              <div class="alchemy__bottle" data-drop="bottle">
                <span class="alchemy__coil">${ART.coil}</span>
                <i class="alchemy__hook"></i>
                <i class="alchemy__bottle-mouth"></i>
                <i class="alchemy__bottle-body">
                  <i class="alchemy__bottle-liquid"></i>
                  <i class="alchemy__bottle-ticks"></i>
                </i>
                <b class="alchemy__bottle-name">收集瓶</b>
              </div>
            </div>
          </div>

          <canvas class="alchemy__fx" aria-hidden="true"></canvas>
          <div class="alchemy__mist"></div>

          <button class="alchemy__hood" aria-label="收集罩">
            ${ART.hood}
          </button>
        </div>

        <p class="alchemy__tip" hidden></p>
      </div>
    </div>`;
}

/* ---------------- 打开 ---------------- */
export function openAlchemy() {
  stopAlchemy({ restoreScene: false });
  muteScene();
  ctx.play('doc-open', { volume: 0.5 });
  panelEl.dataset.kind = 'alchemy';
  panelEl.innerHTML = shell();
  modalEl.dataset.open = 'true';

  const u = createLive();
  live = u;
  bindLive(u);
  mount(u);
}

/* ---------------- 状态 ---------------- */
function createLive() {
  const q = (s) => panelEl.querySelector(s);
  return {
    el: {
      stage: q('.alchemy__stage'),
      goal: q('.alchemy__goal'),
      tip: q('.alchemy__tip'),
      steps: [...panelEl.querySelectorAll('.alchemy__steps li')],
      jars: [...panelEl.querySelectorAll('[data-mat]')],
      bowl: q('.alchemy__bowl'),
      dots: q('.alchemy__dots'),
      pestle: q('.alchemy__pestle'),
      bellows: q('.alchemy__bellows'),
      fire: q('.alchemy__fire'),
      fx: q('.alchemy__fx'),
      thermo: q('.alchemy__thermo'),
      hold: q('.alchemy__hold'),
      bottle: q('.alchemy__bottle'),
      mouth: q('.alchemy__bottle-mouth'),
      coil: q('.alchemy__coil'),
      liquid: q('.alchemy__bottle-liquid'),
      mist: q('.alchemy__mist'),
      hood: q('.alchemy__hood'),
      skip: q('.alchemy__skip'),
      hoseOuter: q('.hose__outer'),
      hoseInner: q('.hose__inner'),
      drop: q('.hose__drop')
    },

    step: 1,
    inBowl: { salt: 0, vitriol: 0 },
    picked: null,
    grind: 0,
    needReset: false,       // 比例验不过，提示可以点碗倒掉
    fails: 0,               // 错误配比 / 超温次数；3 次后放兜底跳过
    skipShown: false,
    skipTimer: null,
    heat: 14,
    holdMs: 0,
    blowing: false,     // 手指/指针按在风箱上
    blow: 0,            // 风量 0~1，捏下升起、松手回落
    lit: false,         // 火盆是否已经吹成明火
    cooling: false,
    onFire: false,
    lowWarned: false,

    caught: 0,          // 已经流进瓶里的滴数
    busy: false,        // 罩里或管里有雾，暂时不能再罩
    mists: [],          // { el, x, y, vx, vy, age, life, trapped, tx, ty }
    flow: { active: false, t: 0 },

    hood: { x: 0, y: 0, w: 0, h: 0 },
    home: { x: 0, y: 0 },
    hoseEnd: { x: 0, y: 0 },
    tween: null,
    drag: null,
    suppressClick: 0,
    lastTs: 0,

    geo: {
      stageW: 0, stageH: 0,
      bowlMouth: { x: 0, y: 0 },
      mouth: { x: 0, y: 0 },
      hook: { x: 0, y: 0 },
      fire: { x: 0, y: 0 }
    },

    unbind: null
  };
}

function showSkip(u) {
  if (!u || u.skipShown) return;
  u.skipShown = true;
  u.el.skip.classList.add('is-ready');
  u.el.skip.removeAttribute('aria-hidden');
}

function fail(u) {
  if (!u) return;
  u.fails += 1;
  if (u.fails >= 3) showSkip(u);
}

function mount(u) {
  setStep(u, 1);
  paintJars(u);
  paintDots(u);
  paintHeat(u);
  paintFill(u);
  measure(u);
  // 玩过一遍（成就为凭）就直接给退路；第一次仍然 90 秒后兜底
  clearTimeout(u.skipTimer);
  if (hasAchievement('alchemy')) showSkip(u);
  else u.skipTimer = setTimeout(() => showSkip(u), 90000);
  fx = createFx(u.el.fx);
  fx.resize(u.geo.stageW, u.geo.stageH);
  paintBlow(u);
  u.hood.x = u.geo.hook.x;
  u.hood.y = u.geo.hook.y;
  u.hoseEnd.x = u.hood.x + u.hood.w / 2;
  u.hoseEnd.y = u.hood.y + 16;
  paintHood(u);
  updateHose(u, 16);
  raf = requestAnimationFrame((ts) => loop(u, ts));
}

/* ---------------- 几何 ---------------- */
function posIn(el, ancestor) {
  let x = 0;
  let y = 0;
  let n = el;
  while (n && n !== ancestor) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent;
  }
  return { x, y };
}

function measure(u) {
  const stage = u.el.stage;
  u.geo.stageW = stage.offsetWidth;
  u.geo.stageH = stage.offsetHeight;

  const bowl = u.el.bowl;
  const bp = posIn(bowl, stage);
  u.geo.bowlMouth = {
    x: bp.x + bowl.offsetWidth / 2,
    y: bp.y + bowl.offsetHeight * 0.26
  };

  const mouth = u.el.mouth;
  const mp = posIn(mouth, stage);
  u.geo.mouth = { x: mp.x + mouth.offsetWidth / 2, y: mp.y + mouth.offsetHeight - 1 };

  u.hood.w = u.el.hood.offsetWidth;
  u.hood.h = u.el.hood.offsetHeight;

  // 铜钩在瓶肩左侧，罩子挂在钩上：罩口略低于瓶口，像刚摘下来搁在瓶边
  const fire = u.el.fire;
  const fp = posIn(fire, stage);
  // 火盆盆口中心：火焰、火星与火光都从这一点长出来
  u.geo.fire = { x: fp.x + fire.offsetWidth / 2, y: fp.y + fire.offsetHeight * 0.48 };

  const bot = posIn(u.el.bottle, stage);
  u.geo.hook = {
    x: Math.max(4, bot.x - u.hood.w - 4),
    y: Math.max(4, bot.y - 12)
  };

  if (fx) fx.resize(u.geo.stageW, u.geo.stageH);
}

/* ---------------- 文案 ---------------- */
function say(u, text) {
  u.el.tip.hidden = false;
  u.el.tip.textContent = text;
}
function hush(u) {
  u.el.tip.hidden = true;
  u.el.tip.textContent = '';
}

function setStep(u, n) {
  u.step = n;
  u.el.goal.textContent = GOALS[n];
  u.el.steps.forEach((li) => {
    const k = Number(li.dataset.step);
    li.dataset.state = k < n ? 'done' : k === n ? 'now' : '';
  });
  u.picked = null;
  paintJars(u);
  if (n >= 2) {
    u.el.pestle.hidden = true;
    u.el.thermo.hidden = false;
    u.el.hold.hidden = false;
  }
  if (n === 3) {
    u.el.thermo.hidden = true;
    u.el.hold.hidden = true;
  }
}

/* ---------------- 绘制 ---------------- */
function paintJars(u) {
  u.el.jars.forEach((el) => {
    const key = el.dataset.mat;
    const left = STOCK[key] - u.inBowl[key];
    el.dataset.left = String(left);
    el.dataset.picked = u.picked === key ? '1' : '0';
    el.querySelector('.alchemy__jar-count').textContent = left ? `${left} 份` : '已倒空';
  });
}

/** 碗里的碎晶：份数越多点越多，研磨后颗粒变细 */
function paintDots(u) {
  const total = u.inBowl.salt + u.inBowl.vitriol;
  const dots = u.el.dots;
  dots.innerHTML = '';
  if (!total) {
    u.el.bowl.dataset.empty = '1';
    return;
  }
  u.el.bowl.dataset.empty = '0';
  const green = u.inBowl.vitriol / total;
  const count = total * 8;
  for (let i = 0; i < count; i += 1) {
    const d = document.createElement('i');
    d.style.left = `${10 + Math.random() * 80}%`;
    d.style.top = `${20 + Math.random() * 40}%`;
    d.style.background = Math.random() < Math.max(0.2, green) ? '#7f9a6b' : '#ded3b8';
    d.style.opacity = String(0.55 + Math.random() * 0.45);
    d.style.setProperty('--r', `${Math.random() * 90}deg`);
    dots.appendChild(d);
  }
}

function paintHeat(u) {
  u.el.thermo.style.setProperty('--heat', u.heat.toFixed(1));
  u.el.hold.style.setProperty('--hold', Math.min(100, (u.holdMs / HOLD_TARGET) * 100).toFixed(1));
  // 碗口跟着温度变色：进反应区发琥珀光，超温发红
  const hot = u.onFire && u.lit;
  const good = hot && !u.cooling && u.heat >= HEAT_GOOD[0] && u.heat <= HEAT_GOOD[1];
  const state = u.cooling ? 'over' : good ? 'good' : hot ? 'low' : '';
  if (u.el.bowl.dataset.heat !== state) u.el.bowl.dataset.heat = state;
}

/** 皮囊的挤压程度、火焰强度都跟着当前风量走 */
function paintBlow(u) {
  u.el.bellows.style.setProperty('--squeeze', u.blow.toFixed(3));
  u.el.fire.style.setProperty('--fan', (u.lit ? Math.max(0.22, u.blow) : u.blow * 0.3).toFixed(3));
  const on = u.blowing ? '1' : '0';
  if (u.el.bellows.dataset.on !== on) u.el.bellows.dataset.on = on;
  const ready = u.onFire && !u.lit ? '1' : '0';
  if (u.el.bellows.dataset.ready !== ready) u.el.bellows.dataset.ready = ready;
  const embers = u.lit ? '0' : '1';
  if (u.el.fire.dataset.embers !== embers) u.el.fire.dataset.embers = embers;
}

function paintFill(u) {
  u.el.bottle.style.setProperty('--fill', String(u.caught / 3));
  u.el.bottle.dataset.filled = u.caught > 0 ? '1' : '0';
}

function paintHood(u) {
  u.el.hood.style.transform = `translate3d(${u.hood.x}px, ${u.hood.y}px, 0)`;
}

function hoodMouth(u) {
  return { x: u.hood.x + u.hood.w / 2, y: u.hood.y + u.hood.h - 12 };
}

/* ---------------- 软管 ---------------- */
function updateHose(u, dt) {
  const end = { x: u.hood.x + u.hood.w / 2, y: u.hood.y + 16 };

  // 管端滞后于罩子：罩子先动，管子被带着走
  const k = Math.min(1, dt * 0.016);
  u.hoseEnd.x += (end.x - u.hoseEnd.x) * k;
  u.hoseEnd.y += (end.y - u.hoseEnd.y) * k;

  const m = u.geo.mouth;
  const dx = u.hoseEnd.x - m.x;
  const dy = u.hoseEnd.y - m.y;
  const dist = Math.hypot(dx, dy) || 1;
  // 越近越松垂，越远越绷直
  const sag = Math.max(6, 62 - dist * 0.2);

  const c1x = m.x + dx * 0.2;
  const c1y = m.y + sag;
  const c2x = u.hoseEnd.x - dx * 0.16;
  const c2y = u.hoseEnd.y + sag * 0.72;

  const d = `M${m.x.toFixed(1)} ${m.y.toFixed(1)} C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${u.hoseEnd.x.toFixed(1)} ${u.hoseEnd.y.toFixed(1)}`;
  u.el.hoseOuter.setAttribute('d', d);
  u.el.hoseInner.setAttribute('d', d);

  // 拉远了，瓶后的备用盘管收紧
  u.el.coil.dataset.tight = dist > 170 ? '1' : '0';

  // 管内液滴：从罩端流向瓶口
  if (u.flow.active) {
    const len = u.el.hoseInner.getTotalLength();
    const at = u.el.hoseInner.getPointAtLength(len * (1 - u.flow.t));
    u.el.drop.setAttribute('cx', at.x.toFixed(1));
    u.el.drop.setAttribute('cy', at.y.toFixed(1));
    u.el.drop.dataset.on = '1';
  } else {
    u.el.drop.dataset.on = '0';
  }
}

/* ---------------- 火候与雾 ---------------- */
function toSteam(u) {
  u.onFire = false;
  u.blowing = false;
  u.blow = 0;
  u.lit = false;
  u.heat = 60;
  u.el.bowl.dataset.onFire = '0';
  delete u.el.bowl.dataset.heat;
  u.el.bowl.classList.remove('is-hot');
  u.el.fire.classList.remove('is-lit');
  paintBlow(u);
  ctx.play('steam', { volume: 0.5, channel: CH });
  say(u, '大量白烟升腾而起。拿收集罩去接。');
  setStep(u, 3);
  startMist(u);
}

function spawnMist(u) {
  if (u.step !== 3 || u.mists.length >= 4) return;
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'alchemy__puff';
  el.setAttribute('aria-label', '白雾');
  u.el.mist.appendChild(el);

  const base = u.geo.bowlMouth;
  u.mists.push({
    el,
    x: base.x + (Math.random() * 34 - 17),
    y: base.y - 2,
    vx: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 10),
    vy: -(14 + Math.random() * 8),
    age: 0,
    life: 4200 + Math.random() * 900,
    trapped: 0,
    phase: Math.random() * Math.PI * 2
  });
}

function startMist(u) {
  clearInterval(mistTimer);
  spawnMist(u);
  mistTimer = setInterval(() => spawnMist(u), 500);
}

function updateMists(u, dt) {
  if (!u.mists.length) return;
  const t = dt / 1000;

  u.mists = u.mists.filter((m) => {
    m.age += dt;

    if (m.trapped) {
      // 被罩住：锁在罩口，聚一下再收进罩里（罩子弹回也不带走它）
      m.trapped += dt;
      m.x += (m.tx - m.x) * Math.min(1, dt * 0.014);
      m.y += (m.ty - m.y) * Math.min(1, dt * 0.014);
      if (m.trapped < 480) {
        m.el.dataset.trapped = '1';
        m.el.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) translate(-50%, -50%)`;
        return true;
      }
      m.el.remove();
      return false;
    }

    // 自然上飘：越飘越淡，飘完就散
    m.phase += t * 2.2;
    m.x += (m.vx + Math.sin(m.phase) * 10) * t;
    m.y += m.vy * t;
    m.el.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) translate(-50%, -50%)`;

    if (m.age >= m.life || m.y < 10) {
      m.el.remove();
      return false;
    }
    return true;
  });
}

/** 罩口碰到白雾：锁定并开始吸附 */
function tryCatch(u) {
  if (u.busy || u.step !== 3) return;
  // 罩子挂在钩上时不会自己抓雾，得先把它拿起来
  if (u.el.hood.dataset.grabbed !== '1') return;
  const mouth = hoodMouth(u);
  for (const m of u.mists) {
    if (m.trapped) continue;
    if (Math.hypot(m.x - mouth.x, m.y - mouth.y) > HOOD_SNAP + 14) continue;
    m.trapped = 1;
    m.tx = mouth.x;
    m.ty = mouth.y - 6;
    u.busy = true;
    u.el.hood.dataset.trapped = '1';
    ctx.play('steam', { volume: 0.35, channel: CH });
    say(u, '罩住了。等它凝下来。');
    clearTimeout(u.flowTimer);
    u.flowTimer = setTimeout(() => {
      u.el.hood.dataset.trapped = '0';
      startFlow(u);
    }, 520);
    return;
  }
}

function startFlow(u) {
  u.flow.active = true;
  u.flow.t = 0;
  ctx.play('page-turn', { volume: 0.3, channel: CH });
}

function updateFlow(u, dt) {
  if (!u.flow.active) return;
  u.flow.t += dt / FLOW_MS;
  if (u.flow.t < 1) return;

  u.flow.active = false;
  u.flow.t = 0;
  u.busy = false;
  u.caught += 1;
  paintFill(u);
  u.el.drop.dataset.on = '0';
  ctx.play('steam', { volume: 0.4, channel: CH });

  if (u.caught >= 3) {
    say(u, '三滴都收齐了。');
    clearTimeout(u.finishTimer);
    u.finishTimer = setTimeout(() => finish(u), 420);
  } else {
    say(u, `收到一滴。（${u.caught} / 3）`);
  }
}

/* ---------------- 主循环 ---------------- */
function loop(u, ts) {
  if (live !== u) return;
  const dt = u.lastTs ? Math.min(48, ts - u.lastTs) : 16;
  u.lastTs = ts;

  // 风量：捏下去迅速涨，松手慢慢泄
  const goal = u.blowing ? 1 : 0;
  u.blow += (goal - u.blow) * Math.min(1, dt * (u.blowing ? BLOW_UP : BLOW_DOWN));
  if (u.blow < 0.003) u.blow = 0;
  paintBlow(u);

  // 余烬被吹亮才算点着火
  if (u.onFire && !u.lit && u.blow > BLOW_LIGHT) lightFire(u);

  if (u.step === 2) {
    if (u.onFire && u.lit && !u.cooling) {
      // 风送热、盆散热：温度越高散得越快，捏太狠就会冲过头
      u.heat += (u.blow * 0.055 - (0.016 + u.heat * 0.00022)) * dt;
      u.heat = Math.max(0, Math.min(100, u.heat));

      if (u.heat >= HEAT_OVER) {
        u.cooling = true;
        u.holdMs *= 0.8;
        u.heat = 55;
        u.el.bowl.classList.remove('is-hot');
        fail(u);
        ctx.play('steam', { volume: 0.55, channel: CH });
        say(u, '糟了，温度太高，冒出了刺鼻的毒烟！进度退了一截。');
        clearTimeout(coolTimer);
        coolTimer = setTimeout(() => { u.cooling = false; }, 1100);
      } else if (u.heat >= HEAT_GOOD[0] && u.heat <= HEAT_GOOD[1]) {
        u.holdMs = Math.min(HOLD_TARGET, u.holdMs + dt);
        u.lowWarned = false;
        if (u.holdMs >= HOLD_TARGET) toSteam(u);
      } else if (u.heat < HEAT_GOOD[0] && !u.lowWarned) {
        u.lowWarned = true;
        say(u, '反应慢下来了。再捏两下风箱。');
      }
    }
    paintHeat(u);
  }

  updateMists(u, dt);
  tryCatch(u);
  updateFlow(u, dt);
  updateTween(u, dt);
  updateHose(u, dt);
  fx?.draw(dt, {
    mists: u.mists,
    fire: u.geo.fire,
    bowl: u.geo.bowlMouth,
    blow: u.blow,
    lit: u.lit,
    hot: u.onFire && u.lit
  });

  raf = requestAnimationFrame((next) => loop(u, next));
}

function updateTween(u, dt) {
  if (!u.tween) return;
  u.tween.t += dt;
  const k = Math.min(1, u.tween.t / u.tween.dur);
  const e = 1 - Math.pow(1 - k, 3);
  u.hood.x = u.tween.from.x + (u.tween.to.x - u.tween.from.x) * e;
  u.hood.y = u.tween.from.y + (u.tween.to.y - u.tween.from.y) * e;
  paintHood(u);
  if (k >= 1) {
    const done = u.tween.onDone;
    u.tween = null;
    if (done) done();
  }
}

function tweenHood(u, to, dur, onDone) {
  u.tween = {
    from: { x: u.hood.x, y: u.hood.y },
    to,
    t: 0,
    dur,
    onDone
  };
}

/* ---------------- 动作 ---------------- */
/** 份量对不对，只有手稿知道：三份硝石配一份绿矾 */
function recipeOk(u) {
  return u.inBowl.salt === NEED.salt && u.inBowl.vitriol === NEED.vitriol;
}

function pourMat(u, key) {
  if (u.step !== 1) {
    say(u, '料已经配好了。');
    return;
  }
  if (u.inBowl[key] >= STOCK[key]) {
    say(u, '罐子已经见底了。');
    return;
  }
  u.inBowl[key] += 1;
  u.picked = null;
  ctx.play('paper-crush', { volume: 0.35, channel: CH });
  paintJars(u);
  paintDots(u);
  allowGrind(u);

  const jar = u.el.jars.find((el) => el.dataset.mat === key);
  if (jar) {
    jar.classList.remove('is-pouring');
    void jar.offsetWidth;
    jar.classList.add('is-pouring');
  }
  u.el.bowl.classList.remove('is-shake');
  void u.el.bowl.offsetWidth;
  u.el.bowl.classList.add('is-shake');

  if (u.inBowl.salt + u.inBowl.vitriol === 1) {
    say(u, '料进碗了。拿石杵捣细——份量得按手稿自己掂量。');
  } else {
    say(u, '又添了一份。');
  }
}

function allowGrind(u) {
  // 有料就能捣；比例对不对，捣完才验
  u.el.pestle.hidden = !(u.inBowl.salt + u.inBowl.vitriol);
}

function grindOnce(u) {
  if (u.step !== 1) return;
  if (!(u.inBowl.salt + u.inBowl.vitriol)) {
    say(u, '先把料倒进碗里。');
    return;
  }
  if (u.grind >= GRIND_MAX) return;

  u.grind += 1;
  ctx.play('grind', { volume: 0.45, channel: CH });
  u.el.pestle.classList.remove('is-pound');
  void u.el.pestle.offsetWidth;
  u.el.pestle.classList.add('is-pound');
  u.el.bowl.classList.remove('is-shake');
  void u.el.bowl.offsetWidth;
  u.el.bowl.classList.add('is-shake');
  u.el.bowl.style.setProperty('--grind', String(u.grind / GRIND_MAX));

  if (u.grind <= 2) say(u, '粗大的结晶体被你砸碎……');
  else if (u.grind <= 5) say(u, '粉末开始混合……');
  else if (u.grind < GRIND_MAX) say(u, '再碾几下就够细了。');
  else if (recipeOk(u)) {
    say(u, '研磨得足够细了。现在把碗端到火盆上。');
    ctx.play('grind-2', { volume: 0.45, channel: CH });
    setStep(u, 2);
  } else {
    // 比例不对：这一碗留着也是白搭，让玩家自己决定加料还是倒掉
    u.grind = GRIND_MAX - 1;
    u.needReset = true;
    fail(u);
    ctx.play('denied', { volume: 0.5, channel: CH });
    say(u, '这一碗的份量不对，烧不出东西。要么再添料，要么点陶碗把料倒掉重配。');
  }
}

/** 点碗把料倒掉，罐子里的份数回到初始 */
function resetBowl(u) {
  u.inBowl.salt = 0;
  u.inBowl.vitriol = 0;
  u.grind = 0;
  u.needReset = false;
  u.el.bowl.style.setProperty('--grind', '0');
  u.el.pestle.hidden = true;
  paintJars(u);
  paintDots(u);
  ctx.play('paper-crush', { volume: 0.25, channel: CH });
  say(u, '碗倒空了。重新配料。');
}

/** 碗架上火盆：只架稳，火还暗着，得靠风箱吹亮 */
function mountBowl(u) {
  if (u.step !== 2) {
    say(u, u.step === 1 ? '先把料配好、捣细。' : '这一步用不上火盆了。');
    return;
  }
  if (u.onFire) return;
  u.onFire = true;
  u.picked = null;
  paintJars(u);
  u.el.bowl.dataset.picked = '0';
  u.el.bowl.dataset.onFire = '1';
  paintBlow(u);
  ctx.play('pick-up', { volume: 0.35, channel: CH });
  say(u, '碗架稳了。盆里只剩暗火——按住皮风箱，把火吹起来。');
}

/** 风把余烬吹成明火 */
function lightFire(u) {
  if (u.lit) return;
  u.lit = true;
  u.el.fire.classList.add('is-lit');
  u.el.bowl.classList.add('is-hot');
  paintBlow(u);
  ctx.play('fire-ignite', { volume: 0.55, channel: CH });
  say(u, '火苗窜起来了。捏风箱的节奏别停，把温度顶进黄橙色区间。');
}

function finish(u, { skipped = false } = {}) {
  if (!live) return;
  // 先把这一局正在响的全掐掉（含没打频道的短音），收瓶音再单独播一次
  ctx.cutSfx?.(null, { fade: 100 });
  stopAlchemy();
  ctx.acquire({
    items: ['acid'],
    note: '收集瓶底积下一小滴强水。手稿说：滴铁成痕，滴石起沫。',
    announce: false
  });
  if (!skipped) ctx.unlockAchievement('alchemy');
  ctx.play('combine-ok', { volume: 0.65 });
  closeModal({ silent: true });
}

/* ---------------- 指针 ---------------- */
function bindLive(u) {
  const stage = u.el.stage;

  const onDown = (e) => {
    const hood = e.target.closest('.alchemy__hood');
    const jar = e.target.closest('[data-drag="jar"]');
    const bowl = e.target.closest('[data-drag="bowl"]');
    const bellows = e.target.closest('.alchemy__bellows');

    // 皮风箱：按住就一直鼓风，松手风停
    if (bellows) {
      e.preventDefault();
      u.blowing = true;
      paintBlow(u);
      // 只在风刚起来时出声，连点不会叠一屋子风声
      if (u.blow < 0.15) ctx.play('fire-loop', { volume: 0.2, channel: CH });
      return;
    }

    if (hood && u.step === 3) {
      startDrag(u, e, 'hood', hood);
      return;
    }
    if (jar) {
      startDrag(u, e, 'jar', jar);
      return;
    }
    if (bowl && u.step === 2 && !u.onFire) {
      startDrag(u, e, 'bowl', bowl);
    }
  };

  const onMove = (e) => {
    const d = u.drag;
    if (!d || e.pointerId !== d.pid) return;

    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    d.el.classList.add('is-dragging');

    if (d.kind === 'hood') {
      moveHood(u, d.x0, d.y0, dx, dy);
      tryCatch(u);
      return;
    }
    d.el.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${Math.max(-26, Math.min(26, dx * 0.08))}deg)`;
  };

  const onUp = (e) => {
    if (u.blowing) {
      u.blowing = false;
      paintBlow(u);
    }
    const d = u.drag;
    if (!d) return;
    if (e && e.pointerId !== d.pid) return;
    u.drag = null;
    delete u.el.stage.dataset.drag;
    d.el.classList.remove('is-dragging');

    if (!d.moved) {
      // 只是点了一下罩子：也算放下，回到钩上
      if (d.kind === 'hood') returnHome(u);
      return;
    }

    // 拖过就别再当成点击
    u.suppressClick = Date.now() + 320;

    if (d.kind === 'jar') {
      d.el.style.transform = '';
      if (hit(u, u.el.bowl, e, 16)) pourMat(u, d.el.dataset.mat);
      else say(u, '料得倒进陶碗里。');
      return;
    }
    if (d.kind === 'bowl') {
      d.el.style.transform = '';
      if (hit(u, u.el.fire, e, 44)) mountBowl(u);
      else say(u, '把碗端到火盆上。');
      return;
    }
    if (d.kind === 'hood') {
      returnHome(u);
    }
  };

  const onClick = (e) => {
    if (Date.now() < u.suppressClick) return;

    const puff = e.target.closest('.alchemy__puff');
    if (puff) {
      const m = u.mists.find((x) => x.el === puff);
      if (m && !m.trapped && !u.busy) flyToMist(u, m);
      return;
    }

    const pestle = e.target.closest('[data-act="grind"]');
    if (pestle) {
      grindOnce(u);
      return;
    }

    const jar = e.target.closest('[data-mat]');
    if (jar) {
      const key = jar.dataset.mat;
      if (u.step !== 1) { say(u, '料已经配好了。'); return; }
      if (u.inBowl[key] >= STOCK[key]) {
        say(u, '罐子已经见底了。');
        return;
      }
      u.picked = u.picked === key ? null : key;
      paintJars(u);
      ctx.play('ui-hover', { volume: 0.3, channel: CH });
      if (u.picked) say(u, '罐子拿起来了。再点一下陶碗，把料倒进去。');
      return;
    }

    const bowl = e.target.closest('[data-drag="bowl"]');
    if (bowl) {
      if (u.step === 1) {
        if (u.picked) { pourMat(u, u.picked); return; }
        if (u.needReset) { resetBowl(u); return; }
        say(u, '先拿一只材料罐，再点碗倒料。');
        return;
      }
      if (u.step === 2) {
        if (u.onFire) { say(u, '碗已经在火上了，按住皮风箱鼓风。'); return; }
        u.picked = u.picked === 'bowl' ? null : 'bowl';
        u.el.bowl.dataset.picked = u.picked ? '1' : '0';
        if (u.picked) say(u, '碗端起来了。再点一下火盆。');
        return;
      }
      return;
    }

    const fire = e.target.closest('[data-drop="fire"]');
    if (fire) {
      if (u.step !== 2) {
        say(u, u.step === 1 ? '先把料配好、捣细。' : '这一步用不上火盆了。');
        return;
      }
      if (u.onFire) {
        say(u, '按住皮风箱鼓风，温度停在黄橙色区间才算稳。');
        return;
      }
      if (u.picked !== 'bowl') { say(u, '先把陶碗端起来。'); return; }
      mountBowl(u);
      return;
    }

    const bottle = e.target.closest('[data-drop="bottle"]');
    if (bottle) {
      say(u, u.caught ? `瓶底有 ${u.caught} 滴液体。` : '瓶底还是干的。');
    }
  };

  // 键盘：空格/回车按住风箱同样算鼓风，键盘玩家也能控温
  const isBlowKey = (e) => e.key === ' ' || e.key === 'Enter';
  const onKeyDown = (e) => {
    if (!isBlowKey(e) || !e.target.closest('.alchemy__bellows')) return;
    e.preventDefault();
    if (u.blowing) return;
    u.blowing = true;
    paintBlow(u);
    if (u.blow < 0.15) ctx.play('fire-loop', { volume: 0.2, channel: CH });
  };
  const onKeyUp = (e) => {
    if (!isBlowKey(e) || !u.blowing) return;
    u.blowing = false;
    paintBlow(u);
  };

  const onResize = () => {
    measure(u);
    updateHose(u, 16);
  };

  // 跳过与关闭按钮在舞台外，单独挂
  const skipBtn = panelEl.querySelector('[data-act="skip"]');
  const onSkip = () => finish(u, { skipped: true });
  skipBtn?.addEventListener('click', onSkip);

  const closeBtn = panelEl.querySelector('.sheet__close');
  const onClose = () => closeModal();
  closeBtn?.addEventListener('click', onClose);

  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('click', onClick);
  stage.addEventListener('keydown', onKeyDown);
  stage.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('resize', onResize);

  u.unbind = () => {
    stage.removeEventListener('pointerdown', onDown);
    stage.removeEventListener('click', onClick);
    stage.removeEventListener('keydown', onKeyDown);
    stage.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('resize', onResize);
    skipBtn?.removeEventListener('click', onSkip);
    closeBtn?.removeEventListener('click', onClose);
    clearTimeout(u.flowTimer);
    clearTimeout(u.finishTimer);
  };
}

function startDrag(u, e, kind, el) {
  u.tween = null;               // 抓住就打断回弹
  // 拖起来时高亮该放的地方（CSS 只认 jar / bowl 两种）
  u.el.stage.dataset.drag = kind;
  u.drag = {
    kind,
    el,
    pid: e.pointerId,
    x0: e.clientX,
    y0: e.clientY,
    moved: false,
    home: { x: u.hood.x, y: u.hood.y }
  };
  if (kind === 'hood') {
    e.preventDefault();
    u.el.hood.dataset.grabbed = '1';
    u.el.hood.classList.add('is-grabbed');
  }
}

function moveHood(u, x0, y0, dx, dy) {
  const maxX = Math.max(0, u.geo.stageW - u.hood.w);
  const maxY = Math.max(0, u.geo.stageH - u.hood.h);
  u.hood.x = Math.max(0, Math.min(maxX, u.drag.home.x + dx));
  u.hood.y = Math.max(0, Math.min(maxY, u.drag.home.y + dy));
  paintHood(u);
}

function returnHome(u) {
  u.el.hood.dataset.grabbed = '0';
  u.el.hood.classList.remove('is-grabbed');
  tweenHood(u, u.geo.hook, 340);
}

/** 点白雾：罩子自己飞过去罩住，作为拖拽之外的兜底 */
function flyToMist(u, m) {
  const maxX = Math.max(0, u.geo.stageW - u.hood.w);
  const maxY = Math.max(0, u.geo.stageH - u.hood.h);
  const to = {
    x: Math.max(0, Math.min(maxX, m.x - u.hood.w / 2)),
    y: Math.max(0, Math.min(maxY, m.y - u.hood.h + 26))
  };
  u.el.hood.dataset.grabbed = '1';
  u.el.hood.classList.add('is-grabbed');
  tweenHood(u, to, 300, () => {
    tryCatch(u);
    returnHome(u);
  });
}

function hit(u, el, e, pad) {
  if (!e) return false;
  const r = el.getBoundingClientRect();
  return (
    e.clientX >= r.left - pad && e.clientX <= r.right + pad
    && e.clientY >= r.top - pad && e.clientY <= r.bottom + pad
  );
}
