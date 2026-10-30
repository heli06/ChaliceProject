/**
 * 星盘（重做版）：全屏的一件黄铜仪器
 *
 * 时间：1420 年五月初（儒略历）凌晨三点，夜课（Matins）的时辰。
 * 那一刻 Mizar 在西北约 45°，正在落下；太阳在地平线下 11°，天边刚泛白。
 *
 * 玩家做的三步，都是仪器上真实存在的动作：
 *   1. 照准：拖动照准仪，让它的延长线压住 Mizar，夹紧读数。
 *      读数来自 limb 上的游标，不是"判定角差"。
 *   2. 翻面：正面是北纬 49.7° 的立体投影盘面（比尔森），上面有高度圈、方位线和星网。
 *   3. 对网读时：转星网，让 Mizar 的指针压住刚读出那道高度圈；再拨规则尺到太阳记号，
 *      时环才给出时辰。高度读歪了，最后就落在别的钟点，由剧情点出来，不弹"错误"。
 *
 * 时环：0 点在下、6 点左、12 点上、18 点右（顺时针），指针指到哪就是几点。
 * 右上角留了「跳过」：万一有 bug 或玩不动，直接记下 timeRead，不卡关。
 */
import { hasAchievement } from '../core/meta.js';
import { startPuzzleSkip } from './puzzleSkip.js';
import { FLAG } from '../core/flags.js';

let ctx = null;
let root = null;
let solvedCb = null;
let replayMode = false;
let raf = 0;
let timers = [];

const at = (ms, fn) => { const id = setTimeout(fn, ms); timers.push(id); return id; };
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------------- 天文常数 ---------------- */
/**
 * 时间定在 1420 年五月初（儒略历），凌晨三点——夜课（Matins）的时辰。
 * 那一刻：Mizar 在西北约 45°，正在往下走；太阳在地平线下约 11°，天边刚泛白。
 */
const LAT = 49.7;                       // 比尔森
const ALT_TARGET = 45;                  // 天上的 Mizar，高度角 45°
const HOUR_TARGET = 3;                  // 读到的时辰：03:00
const STAR = { name: 'Mizar', ra: 13.40, dec: 54.93 };
const SUN = { ra: 3.54, dec: 18.0 };    // 五月初，太阳在金牛/白羊之间

/** Mizar 在高度 45° 时的时角（西侧，取正：正在落下） */
const H_CORRECT = (() => {
  const c = (Math.sin(ALT_TARGET * D2R) - Math.sin(LAT * D2R) * Math.sin(STAR.dec * D2R))
    / (Math.cos(LAT * D2R) * Math.cos(STAR.dec * D2R));
  return Math.acos(clamp(c, -1, 1)) * R2D;
})();
const H_START = H_CORRECT + 26;   // 开局星还压在下面（约 33°），要往上转
const H_MIN = H_CORRECT - 28;
const H_MAX = H_CORRECT + 28;
/** 太阳相对 Mizar 的时角差（度） */
const SUN_DH = (STAR.ra - SUN.ra) * 15;
/** 时环的零点：0 点在下、6 点左、12 点上、18 点右；ψ = 270 - 15h */
const hourAngle = (h) => 270 - h * 15;
/** 时角 H 对应的太阳方位角（规则尺要压的地方） */
const sunPsi = (H) => 90 - (H + SUN_DH);

/** 某赤纬、时角处的高度角 */
function altOf(dec, H) {
  const s = Math.sin(LAT * D2R) * Math.sin(dec * D2R)
    + Math.cos(LAT * D2R) * Math.cos(dec * D2R) * Math.cos(H * D2R);
  return Math.asin(clamp(s, -1, 1)) * R2D;
}

/* ---------------- 盘面投影 ---------------- */
const CX = 500;
const CY = 500;
const R_PLATE = 344;
const RAW_EDGE = Math.tan((90 + 23.4) / 2 * D2R);   // 南回归线落在盘缘

/** 赤纬 → 盘面半径（做了 0.38 次幂的放大：北天区不放大就挤在盘心一小团） */
function radiusOf(dec) {
  const raw = Math.tan((90 - dec) / 2 * D2R) / RAW_EDGE;
  return R_PLATE * Math.pow(Math.max(0, raw), 0.38);
}
/** 赤纬 + 时角 → 盘面坐标（子午线朝上，东在左） */
function platePoint(dec, H) {
  const a = (90 - H) * D2R;
  const r = radiusOf(dec);
  return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a), r };
}
function polar(a, r, cx = CX, cy = CY) {
  return { x: cx + r * Math.cos(a * D2R), y: cy - r * Math.sin(a * D2R) };
}
/** 地平坐标 → 赤道坐标 */
function altAzToDecH(h, A) {
  const sinDec = Math.sin(h * D2R) * Math.sin(LAT * D2R)
    + Math.cos(h * D2R) * Math.cos(LAT * D2R) * Math.cos(A * D2R);
  const dec = Math.asin(clamp(sinDec, -1, 1)) * R2D;
  const H = Math.atan2(
    -Math.cos(h * D2R) * Math.sin(A * D2R),
    Math.sin(h * D2R) * Math.cos(LAT * D2R) - Math.cos(h * D2R) * Math.sin(LAT * D2R) * Math.cos(A * D2R)
  ) * R2D;
  return { dec, H };
}
/** 等高圈（almucantar）路径 */
function almuPath(alt, step = 4) {
  const pts = [];
  for (let A = 0; A < 360; A += step) {
    const { dec, H } = altAzToDecH(alt, A);
    const p = platePoint(dec, H);
    if (!isFinite(p.x) || !isFinite(p.y)) continue;
    pts.push(`${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}
/** 方位线路径 */
function azimuthPath(A) {
  const pts = [];
  for (let h = 0; h <= 90; h += 3) {
    const { dec, H } = altAzToDecH(h, A);
    const p = platePoint(dec, H);
    if (!isFinite(p.x) || !isFinite(p.y)) continue;
    pts.push(`${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  }
  return `M${pts.join('L')}`;
}

/* ---------------- 星表 ---------------- */
/** 大熊座的勺子：西方命名（1420 年的星盘上刻的也是这类拉丁/俗名） */
const DIPPER = [
  ['Dubhe', 11.062, 61.75, 1.8],
  ['Merak', 11.031, 56.38, 2.4],
  ['Phecda', 11.897, 53.69, 2.4],
  ['Megrez', 12.257, 57.03, 3.3],
  ['Alioth', 12.900, 55.96, 1.8],
  ['Mizar', 13.398, 54.93, 2.2],
  ['Alkaid', 13.792, 49.31, 1.9]
];
/** 星网上的星：以 Mizar 为锚，按时角差摆位 */
function reteStar(ra, dec, H) {
  return platePoint(dec, H + (STAR.ra - ra) * 15);
}
/** 黄道：一整年的太阳位置 */
function eclipticPath(H) {
  const pts = [];
  for (let lam = 0; lam < 360; lam += 4) {
    const dec = Math.asin(Math.sin(23.44 * D2R) * Math.sin(lam * D2R)) * R2D;
    let ra = Math.atan2(Math.cos(23.44 * D2R) * Math.sin(lam * D2R), Math.cos(lam * D2R)) * R2D / 15;
    if (ra < 0) ra += 24;
    const p = reteStar(ra, dec, H);
    if (!isFinite(p.x) || !isFinite(p.y)) continue;
    pts.push(`${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}
/** 故事那一夜的太阳记号（黄道上的一点） */
function sunPoint(H) {
  return reteStar(SUN.ra, SUN.dec, H);
}

/* ---------------- 文案 ---------------- */
const GOAL = {
  sight: '举起星盘，让照准仪的延长线压住 Mizar——大熊座勺柄中间那颗。',
  readBack: '读到了。把盘翻过来，正面才有能读时辰的星网。',
  align: '转星网，让 Mizar 的指针压住刚才读出那道高度圈。',
  rule: '星网咬住了。把规则尺拨到太阳记号上，时环才读得出时辰。',
  result: ''
};

/* ---------------- 状态 ---------------- */
let S = null;
let skipGate = null;

function freshState() {
  return {
    step: 'sight',
    alt: 34,               // 照准仪在仪器内的角度
    reading: null,         // 夹紧时读到的数
    H: H_START,            // 星网时角
    rule: sunPsi(H_START) + 52,   // 规则尺方位角（开局偏在太阳记号一侧）
    ruleOn: false,
    locked: false,
    drag: null,
    fails: 0,
    done: false,
    lastTick: 0,
    hintTimer: 0
  };
}

/* ---------------- 小工具 ---------------- */
function fmtDMS(v) {
  let d = Math.floor(v + 1e-6);
  let m = Math.round((v - d) * 60);
  if (m >= 60) { d += 1; m -= 60; }
  return `${d}°${String(m).padStart(2, '0')}′`;
}
function hourFromPsi(psi) {
  let h = (270 - psi) / 15;
  return ((h % 24) + 24) % 24;
}
function fmtHour(h) {
  h = ((h % 24) + 24) % 24;
  let hh = Math.floor(h);
  let mm = Math.round((h - hh) * 60);
  if (mm >= 60) { hh = (hh + 1) % 24; mm = 0; }
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- 夜空 ---------------- */
const SKY_W = 1600;
const SKY_H = 900;
const EYE = { x: 800, y: 545 };                 // 视点：也是星盘圆心
const STAR_POS = { x: 1132, y: 213 };           // Mizar：从视点看正好 45°（西北）
const SKY_K = 8.4;                              // 星空每度多少像素

function skyMarkup() {
  const rng = mulberry32(7);
  const dust = [];
  for (let i = 0; i < 150; i += 1) {
    const x = rng() * SKY_W;
    const y = rng() * 560;
    const r = 0.4 + rng() * 1.5;
    dust.push(`<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}" opacity="${(0.12 + rng() * 0.55).toFixed(2)}"></circle>`);
  }

  const dipper = DIPPER.map(([name, ra, dec, mag]) => {
    const dx = (ra - STAR.ra) * 15 * Math.cos(STAR.dec * D2R) * SKY_K;
    const dy = -(dec - STAR.dec) * SKY_K;
    return { name, x: STAR_POS.x + dx, y: STAR_POS.y + dy, r: 1.4 + (2.6 - mag) * 0.9, mag };
  });
  // 斗身四颗 + 斗柄三颗，照星图连线
  const links = [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]];
  const lines = links.map(([a, b]) =>
    `<line x1="${dipper[a].x.toFixed(0)}" y1="${dipper[a].y.toFixed(0)}" x2="${dipper[b].x.toFixed(0)}" y2="${dipper[b].y.toFixed(0)}"></line>`).join('');
  const stars = dipper.map((s) => `
    <circle class="sky-star" cx="${s.x.toFixed(0)}" cy="${s.y.toFixed(0)}" r="${s.r.toFixed(1)}"></circle>
    <circle class="sky-halo" cx="${s.x.toFixed(0)}" cy="${s.y.toFixed(0)}" r="${(s.r * 5).toFixed(1)}"></circle>`).join('');

  return `
    <defs>
      <linearGradient id="astro-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#05070d"></stop>
        <stop offset="52%" stop-color="#0b1220"></stop>
        <stop offset="78%" stop-color="#1a1a1f"></stop>
        <stop offset="100%" stop-color="#0a0a0b"></stop>
      </linearGradient>
      <radialGradient id="astro-glow" cx="50%" cy="72%" r="62%">
        <stop offset="0" stop-color="rgba(240,178,74,.20)"></stop>
        <stop offset="55%" stop-color="rgba(160,96,32,.07)"></stop>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"></stop>
      </radialGradient>
      <radialGradient id="astro-vig" cx="50%" cy="46%" r="72%">
        <stop offset="55%" stop-color="rgba(0,0,0,0)"></stop>
        <stop offset="100%" stop-color="rgba(0,0,0,.78)"></stop>
      </radialGradient>
      <!-- 天快亮了：东边（画面左下）压着一层极淡的曙色 -->
      <radialGradient id="astro-dawn" cx="12%" cy="96%" r="46%">
        <stop offset="0" stop-color="rgba(150,178,210,.26)"></stop>
        <stop offset="45%" stop-color="rgba(110,140,180,.10)"></stop>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"></stop>
      </radialGradient>
    </defs>
    <rect width="${SKY_W}" height="${SKY_H}" fill="url(#astro-sky)"></rect>
    <g fill="#cfe6f2">${dust.join('')}</g>
    <rect width="${SKY_W}" height="${SKY_H}" fill="url(#astro-dawn)"></rect>
    <g class="sky-dipper">
      ${lines}
      ${stars}
      <circle class="sky-ring" cx="${STAR_POS.x}" cy="${STAR_POS.y}" r="21"></circle>
      <circle class="sky-core" cx="${STAR_POS.x}" cy="${STAR_POS.y}" r="3.6"></circle>
      <text class="sky-name" x="1060" y="122">URSA MAJOR</text>
    </g>
    <rect width="${SKY_W}" height="${SKY_H}" fill="url(#astro-glow)"></rect>
    <g class="sky-ground">
      <path d="M0 ${EYE.y} L${SKY_W} ${EYE.y} L${SKY_W} ${SKY_H} L0 ${SKY_H} Z"></path>
      <path d="M0 ${EYE.y} L90 ${EYE.y - 26} L150 ${EYE.y - 8} L260 ${EYE.y - 34} L360 ${EYE.y} Z" opacity=".9"></path>
      <path d="M1240 ${EYE.y} L1330 ${EYE.y - 30} L1430 ${EYE.y - 8} L1540 ${EYE.y - 40} L1600 ${EYE.y} Z" opacity=".9"></path>
    </g>
    <rect width="${SKY_W}" height="${SKY_H}" fill="url(#astro-vig)"></rect>`;
}

/* ---------------- 背面：照准 ---------------- */
function backSvg() {
  const ticks = [];
  for (let a = 0; a < 360; a += 1) {
    const long = a % 10 === 0;
    const mid = a % 5 === 0;
    const p1 = polar(a, 400);
    const p2 = polar(a, 400 - (long ? 30 : mid ? 18 : 10));
    ticks.push(`<line class="limb-tick${long ? ' is-long' : mid ? ' is-mid' : ''}" x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}"></line>`);
  }
  const nums = [];
  for (let a = 0; a < 360; a += 10) {
    const p = polar(a, 358);
    nums.push(`<text class="limb-num" x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" transform="rotate(${90 - a} ${p.x.toFixed(1)} ${p.y.toFixed(1)})">${a}</text>`);
  }
  const grid = [];
  for (let i = 1; i < 8; i += 1) {
    const x = 250 + i * 24;
    const y = 620 + i * 24;
    grid.push(`<line x1="${x}" y1="620" x2="${x}" y2="812"></line>`);
    grid.push(`<line x1="250" y1="${y}" x2="442" y2="${y}"></line>`);
  }
  return `
  <svg class="astro__face" viewBox="0 0 1000 1000" role="img" aria-label="星盘背面：外圈刻度与照准仪">
    <defs>
      <linearGradient id="brass-limb" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f3ddae"></stop>
        <stop offset="26%" stop-color="#c9a35f"></stop>
        <stop offset="58%" stop-color="#8a6830"></stop>
        <stop offset="82%" stop-color="#d8b877"></stop>
        <stop offset="100%" stop-color="#6a4d20"></stop>
      </linearGradient>
      <radialGradient id="brass-body" cx="34%" cy="26%" r="82%">
        <stop offset="0" stop-color="#8a6a35"></stop>
        <stop offset="38%" stop-color="#5d4622"></stop>
        <stop offset="72%" stop-color="#312512"></stop>
        <stop offset="100%" stop-color="#171009"></stop>
      </radialGradient>
      <linearGradient id="brass-sheen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="rgba(255,240,200,.20)"></stop>
        <stop offset="45%" stop-color="rgba(255,240,200,0)"></stop>
        <stop offset="100%" stop-color="rgba(0,0,0,.25)"></stop>
      </linearGradient>
      <linearGradient id="brass-bar" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f6e2b4"></stop>
        <stop offset="35%" stop-color="#c69d59"></stop>
        <stop offset="70%" stop-color="#8b672c"></stop>
        <stop offset="100%" stop-color="#4a3413"></stop>
      </linearGradient>
      <filter id="brass-shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#000" flood-opacity=".55"></feDropShadow>
      </filter>
    </defs>

    <g class="astro__throne">
      <rect x="470" y="46" width="60" height="34" rx="8" fill="url(#brass-bar)"></rect>
      <circle cx="500" cy="36" r="22" fill="none" stroke="url(#brass-bar)" stroke-width="11"></circle>
    </g>

    <circle cx="500" cy="500" r="404" fill="url(#brass-body)" stroke="url(#brass-limb)" stroke-width="16"></circle>
    <circle cx="500" cy="500" r="404" fill="url(#brass-sheen)" opacity=".7"></circle>
    <circle cx="500" cy="500" r="396" fill="none" stroke="#120d07" stroke-width="2" opacity=".8"></circle>
    <circle cx="500" cy="500" r="374" fill="url(#brass-body)" stroke="#3a2c18" stroke-width="2"></circle>
    <circle cx="500" cy="500" r="374" fill="url(#brass-sheen)" opacity=".55"></circle>
    <g class="astro__engrave" opacity=".32">
      <circle cx="500" cy="500" r="344"></circle>
      <circle cx="500" cy="500" r="262"></circle>
      <circle cx="500" cy="500" r="182"></circle>
    </g>

    <g class="limb-ticks">${ticks.join('')}</g>
    <g class="limb-nums">${nums.join('')}</g>

    <g class="astro__shadow-square" opacity=".6">${grid.join('')}
      <rect x="250" y="620" width="192" height="192" fill="none"></rect>
      <line x1="250" y1="812" x2="442" y2="620"></line>
    </g>

    <g class="astro__engrave" opacity=".6">
      <circle cx="500" cy="500" r="300" fill="none" stroke-dasharray="2 7"></circle>
      <text x="500" y="790" text-anchor="middle" class="astro__motto">HORIZON · PILSEN</text>
    </g>

    <g id="alidade" class="alidade" filter="url(#brass-shadow)">
      <rect x="196" y="489" width="608" height="22" rx="8" fill="url(#brass-bar)"></rect>
      <rect x="196" y="489" width="608" height="3" fill="#f8e8c2" opacity=".55"></rect>
      <g class="vane">
        <rect x="742" y="446" width="9" height="60" rx="2"></rect>
        <rect x="742" y="466" width="9" height="7" fill="#0d0a06"></rect>
      </g>
      <g class="vane">
        <rect x="249" y="446" width="9" height="60" rx="2"></rect>
        <rect x="249" y="466" width="9" height="7" fill="#0d0a06"></rect>
      </g>
      <path class="alidade__point" d="M804 478 L846 500 L804 522 Z"></path>
      <circle cx="500" cy="500" r="27" fill="url(#brass-bar)" stroke="#3a2c18" stroke-width="3"></circle>
      <circle cx="500" cy="500" r="8" fill="#140f08"></circle>
      <g class="vernier">
        ${Array.from({ length: 11 }, (_, i) => `<line x1="${716 + i * 8}" y1="513" x2="${716 + i * 8}" y2="${i % 5 === 0 ? 528 : 521}"></line>`).join('')}
        <text x="758" y="548" text-anchor="middle">10′</text>
      </g>
    </g>

    <circle cx="500" cy="500" r="418" fill="none" stroke="rgba(0,0,0,.5)" stroke-width="30"></circle>
  </svg>`;
}

/* ---------------- 正面：星网与读时 ---------------- */
function frontSvg(reading, H) {
  const almu = [];
  for (let h = 2; h < 90; h += 5) {
    if (h === 45) continue;
    almu.push(`<path class="almu" d="${almuPath(h)}"></path>`);
  }
  // 高度圈的数字刻在北边那条子午线上：南边几道圈挤在盘心，读不出来
  const almuLabels = [];
  for (let h = 10; h <= 80; h += 10) {
    const { dec, H: hh } = altAzToDecH(h, 0);
    const p = platePoint(dec, hh);
    if (p.r > 330) continue;
    almuLabels.push(`<text class="almu-num" x="${p.x.toFixed(1)}" y="${(p.y + 5).toFixed(1)}" text-anchor="middle">${h}</text>`);
  }
  const azis = [];
  for (let A = 0; A < 360; A += 30) azis.push(`<path class="azi" d="${azimuthPath(A)}"></path>`);
  const horizon = `<path class="horizon" d="${almuPath(0)}"></path>`;

  // 24 小时盘：0 在下、6 在左、12 在上、18 在右，每格 1 小时、每 3 小时刻数字
  const hourTicks = [];
  const hourNums = [];
  for (let hh = 0; hh < 24; hh += 1) {
    const a = hourAngle(hh);
    const p1 = polar(a, 400);
    const p2 = polar(a, hh % 3 === 0 ? 374 : 386);
    hourTicks.push(`<line class="hour-tick${hh % 3 === 0 ? ' is-long' : ''}" x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}"></line>`);
    if (hh % 3 === 0) {
      const p = polar(a, 356);
      hourNums.push(`<text class="hour-num" x="${p.x.toFixed(1)}" y="${(p.y + 7).toFixed(1)}">${hh}</text>`);
    }
  }

  const retePts = DIPPER.map(([name, ra, dec, mag]) => ({ name, mag, p: reteStar(ra, dec, H_START) }))
    .filter((it) => isFinite(it.p.x));
  const reteLinks = [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]]
    .map(([a, b]) => retePts[a] && retePts[b]
      ? `<line class="rete-link" x1="${retePts[a].p.x.toFixed(1)}" y1="${retePts[a].p.y.toFixed(1)}" x2="${retePts[b].p.x.toFixed(1)}" y2="${retePts[b].p.y.toFixed(1)}"></line>`
      : '').join('');

  const rete = [];
  retePts.forEach(({ name, mag, p }) => {
    const a = Math.atan2(CY - p.y, p.x - CX) * R2D;
    const tip = polar(a, p.r + (name === 'Mizar' ? 64 : 50));
    // Mizar 的名字摆在刀刃侧面，别跟本来就同方位的太阳记号撞在一起
    const lp = polar(a, p.r + 26);
    const lx = lp.x + Math.cos((a + 90) * D2R) * 16;
    const ly = lp.y - Math.sin((a + 90) * D2R) * 16;
    rete.push(`
      <g class="rete-star${name === 'Mizar' ? ' is-key' : ''}">
        <line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}"></line>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(2.6 - mag * 0.25).toFixed(1)}"></circle>
        ${name === 'Mizar' ? `<text x="${lx.toFixed(1)}" y="${(ly + 5).toFixed(1)}" text-anchor="middle">Mizar</text>` : ''}
      </g>`);
  });
  const sun = sunPoint(H_START);

  return `
  <svg class="astro__face" viewBox="0 0 1000 1000" role="img" aria-label="星盘正面：高度圈、星网与规则尺">
    <defs>
      <linearGradient id="brass-limb2" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f3ddae"></stop>
        <stop offset="26%" stop-color="#c9a35f"></stop>
        <stop offset="58%" stop-color="#8a6830"></stop>
        <stop offset="82%" stop-color="#d8b877"></stop>
        <stop offset="100%" stop-color="#6a4d20"></stop>
      </linearGradient>
      <radialGradient id="plate" cx="48%" cy="42%" r="62%">
        <stop offset="0" stop-color="#22303f"></stop>
        <stop offset="62%" stop-color="#111a24"></stop>
        <stop offset="100%" stop-color="#070a0e"></stop>
      </radialGradient>
      <linearGradient id="rete-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f7e7bd"></stop>
        <stop offset="50%" stop-color="#cba55f"></stop>
        <stop offset="100%" stop-color="#7c5a26"></stop>
      </linearGradient>
      <filter id="rete-shadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#000" flood-opacity=".6"></feDropShadow>
      </filter>
      <clipPath id="plate-clip"><circle cx="500" cy="500" r="344"></circle></clipPath>
    </defs>

    <circle cx="500" cy="500" r="404" fill="#140f09" stroke="url(#brass-limb2)" stroke-width="18"></circle>
    <circle cx="500" cy="500" r="344" fill="url(#plate)" stroke="#3a2c18" stroke-width="3"></circle>
    <g class="limb-ticks">${hourTicks.join('')}</g>
    <g class="hour-nums">${hourNums.join('')}</g>

    <g clip-path="url(#plate-clip)">
      <g class="plategrid">
        ${azis.join('')}
        ${almu.join('')}
        ${horizon}
      </g>
      <g class="almu-labels">${almuLabels.join('')}</g>
      <path class="cursor-ring" d="${almuPath(clamp(reading, 2, 88))}"></path>
    </g>

    <g id="rete" class="rete" filter="url(#rete-shadow)">
      <circle cx="500" cy="500" r="336" class="rete-ring"></circle>
      <path class="ecliptic" d="${eclipticPath(H_START)}"></path>
      ${reteLinks}
      ${rete.join('')}
      <g class="sun-mark" transform="translate(${sun.x.toFixed(1)} ${sun.y.toFixed(1)})">
        <circle r="16" class="sun-circle"></circle>
        <g class="sun-rays">${Array.from({ length: 8 }, (_, i) => {
          const a = i * 45;
          const p1 = { x: Math.cos(a * D2R) * 21, y: Math.sin(a * D2R) * 21 };
          const p2 = { x: Math.cos(a * D2R) * 33, y: Math.sin(a * D2R) * 33 };
          return `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}"></line>`;
        }).join('')}</g>
      </g>
    </g>

    <g id="rule" class="rule">
      <rect x="512" y="492" width="308" height="16" rx="6" fill="url(#rete-gold)"></rect>
      <rect x="512" y="492" width="308" height="3" fill="#fff6dd" opacity=".4"></rect>
      <path class="rule__tip" d="M820 490 L840 500 L820 510 Z" fill="url(#rete-gold)"></path>
      <line class="rule__sight" x1="512" y1="500" x2="830" y2="500"></line>
      <circle cx="500" cy="500" r="22" class="rule-hub"></circle>
    </g>
    <circle cx="500" cy="500" r="7" fill="#f0d9a3"></circle>
  </svg>`;
}

/* ---------------- 放大镜 ---------------- */
function scopeMarkup(mode) {
  if (mode === 'sight') {
    return wrapScope(`
      <defs>
        <linearGradient id="scope-brass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#e8cf9a"></stop>
          <stop offset="55%" stop-color="#a5813f"></stop>
          <stop offset="100%" stop-color="#4d3717"></stop>
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill="#070a0e"></rect>
      <circle cx="100" cy="100" r="86" fill="#080b10"></circle>
      <line x1="18" y1="100" x2="182" y2="100" stroke="rgba(207,230,242,.22)" stroke-width="1"></line>
      <line x1="100" y1="18" x2="100" y2="182" stroke="rgba(207,230,242,.14)" stroke-width="1"></line>
      <circle cx="100" cy="100" r="26" fill="none" stroke="rgba(207,230,242,.12)" stroke-width="1"></circle>
      <circle id="scope-star" class="scope-star" cx="100" cy="100" r="6"></circle>
      <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(16,12,8,.8)" stroke-width="14"></circle>
      <circle cx="100" cy="100" r="86" fill="none" stroke="rgba(240,178,74,.32)" stroke-width="1.6"></circle>`);
  }
  if (mode === 'scale') {
    return wrapScope(`
      <rect width="200" height="200" fill="#0b0a07"></rect>
      <g class="scope-ruler">
        ${Array.from({ length: 21 }, (_, i) => `<line x1="${20 + i * 8}" y1="${i % 5 === 0 ? 96 : 108}" x2="${20 + i * 8}" y2="126"></line>`).join('')}
      </g>
      <line id="scope-index" x1="100" y1="70" x2="100" y2="132" class="scope-index"></line>
      <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(200,163,90,.35)" stroke-width="10"></circle>`);
  }
  return wrapScope(`
    <rect width="200" height="200" fill="#0b0f14"></rect>
    <path d="M8 100 Q100 66 192 100" class="scope-arc"></path>
    <g class="scope-arc-ticks">
      ${Array.from({ length: 9 }, (_, i) => `<line x1="${40 + i * 15}" y1="88" x2="${40 + i * 15}" y2="96"></line>`).join('')}
    </g>
    <line x1="100" y1="20" x2="100" y2="180" stroke="rgba(207,230,242,.14)" stroke-width="1"></line>
    <circle id="scope-star" class="scope-star" cx="100" cy="100" r="7"></circle>
    <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(200,163,90,.35)" stroke-width="10"></circle>`);
}

function wrapScope(inner) {
  return `<svg class="astro__scope-svg" viewBox="0 0 200 200" aria-hidden="true">${inner}</svg>`;
}

/* ---------------- 生命周期 ---------------- */
export function initAstrolabe(context) {
  ctx = context;
}

export function openAstrolabe({ onSolved, replay = false } = {}) {
  if (root) return;
  solvedCb = onSolved;
  replayMode = replay;
  S = freshState();

  const stage = document.getElementById('stage');
  root = document.createElement('div');
  root.className = 'astro';
  root.dataset.step = 'sight';
  root.innerHTML = `
    <svg class="astro__sky" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      ${skyMarkup()}
    </svg>
    <svg class="astro__sightline" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <line id="sightline" x1="${EYE.x}" y1="${EYE.y}" x2="${EYE.x}" y2="${EYE.y}"></line>
    </svg>
    <div class="astro__rig">
      <div class="astro__disc" data-face="back">${backSvg()}</div>
    </div>
    <div class="astro__scope" data-mode="sight" aria-hidden="true">${scopeMarkup('sight')}</div>
    <p class="astro__kicker">外帐 · 夜课</p>
    <button class="astro__skip${replayMode ? ' is-replay' : ''}" type="button" data-act="skip" ${replayMode ? '' : 'aria-hidden="true"'}>${replayMode ? '收起' : '跳过'} ›</button>
    <div class="astro__hud">
      <p class="astro__goal" id="astro-goal"></p>
      <p class="astro__readout" id="astro-readout" aria-live="polite" hidden></p>
      <p class="astro__hint" id="astro-hint" hidden></p>
      <div class="astro__actions" id="astro-actions"></div>
    </div>`;
  stage.appendChild(root);
  ctx.prefetchAudio?.(['brass-tick', 'brass-lock', 'brass-ring', 'hum', 'whiteout', 'ui-click']);

  paintAlidade();
  setStep('sight');
  bindEvents();
  raf = requestAnimationFrame(loop);
  ctx.play('brass-ring', { volume: 0.35 });
  armHint();
  if (!replayMode) {
    // 玩过一遍（成就为凭）直接给退路；第一次 60 秒后才可跳过
    skipGate?.();
    skipGate = startPuzzleSkip({
      button: root.querySelector('.astro__skip'),
      immediate: hasAchievement('astrolabe'),
      onSkip: () => close({ solved: true, skipped: S.step !== 'done' })
    });
  }
}

function close({ solved = false, skipped = false } = {}) {
  if (!root) return;
  const el = root;
  root = null;
  cancelAnimationFrame(raf);
  raf = 0;
  clearTimers();
  clearTimeout(S.hintTimer);
  skipGate?.();
  skipGate = null;
  window.removeEventListener('keydown', onKey);
  el.classList.add('is-out');
  setTimeout(() => el.remove(), 480);
  if (solved) {
    if (!replayMode) {
      ctx.setFlag(FLAG.timeRead);
      ctx.done('q-time');
      if (!skipped) ctx.unlockAchievement('astrolabe');
    }
    solvedCb?.();
  }
  replayMode = false;
}

/* ---------------- 渲染 ---------------- */
function paintAlidade() {
  const g = root?.querySelector('#alidade');
  if (g) g.setAttribute('transform', `rotate(${-S.alt} ${CX} ${CY})`);
}
function paintRete() {
  const g = root?.querySelector('#rete');
  if (g) g.setAttribute('transform', `rotate(${S.H - H_START} ${CX} ${CY})`);
}
function paintRule() {
  const g = root?.querySelector('#rule');
  if (g) g.setAttribute('transform', `rotate(${-S.rule} ${CX} ${CY})`);
}
function paintDisc() {
  if (!root) return;
  if (S.step === 'sight' || S.step === 'readBack') paintAlidade();
  else { paintRete(); paintRule(); }
}

function loop() {
  if (!root) return;

  // 照准仪的延长线：贴着盘沿往外指，对上星的时候最明显
  const line = root.querySelector('#sightline');
  const a = S.alt * D2R;
  line.setAttribute('x2', (EYE.x + Math.cos(a) * 1200).toFixed(0));
  line.setAttribute('y2', (EYE.y - Math.sin(a) * 1200).toFixed(0));
  const near = Math.abs(S.alt - ALT_TARGET);
  line.style.opacity = (S.step === 'sight' && (S.drag || near < 12)) ? String(clamp(0.62 - near * 0.03, 0.15, 0.62)) : '0';

  updateScope();
  raf = requestAnimationFrame(loop);
}

function updateScope() {
  if (!root) return;
  const star = root.querySelector('#scope-star');
  const mode = root.querySelector('.astro__scope').dataset.mode;
  if (mode === 'sight') {
    if (!star) return;
    const err = S.alt - ALT_TARGET;                 // 正 = 抬高了
    const y = clamp(100 + err * 46, 6, 194);
    star.setAttribute('cy', y.toFixed(1));
    // 星星跑到镜筒边缘时压暗但不消失：告诉玩家该往哪边转
    star.style.opacity = Math.abs(err) > 4.5 ? '0.42' : '1';
    star.classList.toggle('is-locked', Math.abs(err) < 0.12);
  } else if (mode === 'ring') {
    if (!star) return;
    const gap = altOf(STAR.dec, S.H) - S.reading;
    const y = clamp(100 + gap * 60, 6, 194);
    star.setAttribute('cy', y.toFixed(1));
    star.style.opacity = Math.abs(gap) > 1.4 ? '0' : '1';
    star.classList.toggle('is-locked', Math.abs(gap) < 0.18);
  }
}

/* ---------------- HUD ---------------- */
function setStep(step) {
  S.step = step;
  root.dataset.step = step;
  root.querySelector('#astro-goal').textContent = GOAL[step] || '';
  root.querySelector('#astro-hint').hidden = true;
  const readout = root.querySelector('#astro-readout');
  const actions = root.querySelector('#astro-actions');

  readout.hidden = true;
  actions.innerHTML = '';

  if (step === 'sight') {
    root.querySelector('.astro__scope').hidden = false;
    setScope('sight');
    actions.innerHTML = `
      <button class="astro__nudge" type="button" data-nudge="-1" aria-label="降低照准仪">‹</button>
      <button class="btn btn--primary astro__act" type="button" data-act="clamp">夹紧读数</button>
      <button class="astro__nudge" type="button" data-nudge="1" aria-label="抬高照准仪">›</button>`;
  } else if (step === 'readBack') {
    setScope('scale');
    readout.hidden = false;
    readout.innerHTML = `<span>高度角</span><b>${fmtDMS(S.reading)}</b>`;
    actions.innerHTML = `<button class="btn btn--primary astro__act" type="button" data-act="flip">翻到正面</button>`;
  } else if (step === 'align') {
    setScope('ring');
    actions.innerHTML = `
      <button class="astro__nudge" type="button" data-nudge="-1" aria-label="逆时针微调">‹</button>
      <button class="btn btn--primary astro__act" type="button" data-act="lock">锁定星网</button>
      <button class="astro__nudge" type="button" data-nudge="1" aria-label="顺时针微调">›</button>`;
  } else if (step === 'rule') {
    setScope('ring');
    actions.innerHTML = `
      <button class="astro__nudge" type="button" data-nudge="-1" aria-label="微调规则尺">‹</button>
      <button class="btn btn--primary astro__act" type="button" data-act="read">读时辰</button>
      <button class="astro__nudge" type="button" data-nudge="1" aria-label="微调规则尺">›</button>`;
  } else if (step === 'result') {
    actions.innerHTML = `<button class="btn astro__act" type="button" data-act="retry">重新照准</button>`;
  }
  armHint();
}

function setScope(mode) {
  const s = root.querySelector('.astro__scope');
  s.dataset.mode = mode;
  s.innerHTML = scopeMarkup(mode);
}

function say(text, kind = '') {
  const h = root?.querySelector('#astro-hint');
  if (!h) return;
  h.hidden = !text;
  h.textContent = text || '';
  h.dataset.kind = kind;
}

/** 提示阶梯：只在原地不动时冒一句，不打断 */
function armHint() {
  clearTimeout(S.hintTimer);
  const step = S.step;
  S.hintTimer = setTimeout(() => {
    if (!root || S.step !== step) return;
    if (step === 'sight') say('拖盘面转照准仪，让延长线压住 Mizar。');
    else if (step === 'align') say('星网是活的：转它的时候，Mizar 会跟着走。');
    else if (step === 'rule') say('规则尺要压住太阳记号，时环上的数才算数。');
  }, step === 'sight' ? 16000 : 14000);
}

/* ---------------- 交互 ---------------- */
function discCenter() {
  const r = root.querySelector('.astro__disc').getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
/** 屏幕坐标 → 盘面角度（向上为 0，顺时针为正，和高低角同一套） */
function upAngle(e) {
  const c = discCenter();
  return Math.atan2(-(e.clientY - c.y), e.clientX - c.x) * R2D;
}
/** 屏幕坐标 → 盘面方位（SVG 顺时针为正） */
function turnAngle(e) {
  const c = discCenter();
  return Math.atan2(e.clientY - c.y, e.clientX - c.x) * R2D;
}

function bindEvents() {
  const disc = root.querySelector('.astro__disc');

  disc.addEventListener('pointerdown', (e) => {
    if (S.step !== 'sight' && S.step !== 'align' && S.step !== 'rule') return;
    disc.setPointerCapture?.(e.pointerId);
    e.preventDefault();
    if (S.step === 'sight') {
      // 按下不立刻跳角度：手指点一下盘面不该让照准仪飞过去，拖起来才跟着走
      S.drag = { mode: 'alt', id: e.pointerId };
    } else if (S.step === 'align') {
      S.drag = { mode: 'rete', id: e.pointerId, a: turnAngle(e), H: S.H };
    } else {
      S.drag = { mode: 'rule', id: e.pointerId, a: turnAngle(e), rule: S.rule };
      S.ruleOn = false;
    }
  });

  disc.addEventListener('pointermove', (e) => {
    if (!S.drag || e.pointerId !== S.drag.id) return;
    if (S.drag.mode === 'alt') {
      const before = S.alt;
      S.alt = clamp(upAngle(e), 0, 90);
      paintAlidade();
      if (Math.abs(S.alt - before) > 0) tickSound();
    } else if (S.drag.mode === 'rete') {
      const d = turnAngle(e) - S.drag.a;
      S.H = clamp(S.drag.H + d, H_MIN, H_MAX);
      paintRete();
      snapSound();
    } else if (S.drag.mode === 'rule') {
      let a = S.drag.rule - (turnAngle(e) - S.drag.a);
      S.rule = a;
      const sunA = sunPsi(S.H);
      S.ruleOn = Math.abs(((S.rule - sunA + 540) % 360) - 180) < 1.4;
      if (S.ruleOn) S.rule = sunA;
      paintRule();
      snapSound();
    }
  });

  const endDrag = (e) => {
    if (!S.drag) return;
    if (e && e.pointerId !== S.drag.id) return;
    S.drag = null;
  };
  disc.addEventListener('pointerup', endDrag);
  disc.addEventListener('pointercancel', endDrag);

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.act === 'skip') {
      // 首次游玩由统一倒计时按钮接管；回放模式仍可直接收起
      if (replayMode) close({ solved: true });
      return;
    }
    if (btn.dataset.act === 'clamp') doClamp();
    else if (btn.dataset.act === 'flip') doFlip();
    else if (btn.dataset.act === 'lock') doLock();
    else if (btn.dataset.act === 'read') doRead();
    else if (btn.dataset.act === 'close') close({ solved: true });
    else if (btn.dataset.act === 'retry') doRetry();
    else if (btn.dataset.nudge) nudge(Number(btn.dataset.nudge));
  });

  window.addEventListener('keydown', onKey);
}

function onKey(e) {
  if (!root) return;
  if (e.key === 'Enter') {
    if (S.step === 'sight') doClamp();
    else if (S.step === 'readBack') doFlip();
    else if (S.step === 'align') doLock();
    else if (S.step === 'rule') doRead();
    else if (S.step === 'result') doRetry();
    e.preventDefault();
    return;
  }
  const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1
    : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
  if (!dir) return;
  e.preventDefault();
  const step = e.shiftKey ? 0.05 : 1;
  if (S.step === 'sight') {
    S.alt = clamp(S.alt + dir * step, 0, 90);
    paintAlidade();
  } else if (S.step === 'align') {
    S.H = clamp(S.H + dir * step, H_MIN, H_MAX);
    paintRete();
  } else if (S.step === 'rule') {
    S.rule += dir * step;
    const sunA = sunPsi(S.H);
    S.ruleOn = Math.abs(((S.rule - sunA + 540) % 360) - 180) < 1.4;
    if (S.ruleOn) S.rule = sunA;
    paintRule();
  }
  tickSound();
}

function nudge(dir) {
  if (S.step === 'sight') {
    S.alt = clamp(S.alt + dir * 0.25, 0, 90);
    paintAlidade();
    tickSound();
  } else if (S.step === 'align') {
    S.H = clamp(S.H + dir * 0.25, H_MIN, H_MAX);
    paintRete();
  } else if (S.step === 'rule') {
    S.rule += dir * 0.5;
    const sunA = sunPsi(S.H);
    if (Math.abs(((S.rule - sunA + 540) % 360) - 180) < 1.4) {
      S.rule = sunA;
      S.ruleOn = true;
    }
    paintRule();
  }
  tickSound();
}

let lastTickAt = 0;
function tickSound() {
  const now = performance.now();
  if (now - lastTickAt < 45) return;
  lastTickAt = now;
  ctx.play('brass-tick', { volume: 0.16, rate: 0.96 + Math.random() * 0.08 });
}
let lastSnapAt = 0;
function snapSound() {
  const now = performance.now();
  if (now - lastSnapAt < 70) return;
  lastSnapAt = now;
  ctx.play('brass-tick', { volume: 0.1, rate: 0.82 });
}

/* ---------------- 流程 ---------------- */
function doClamp() {
  if (S.step !== 'sight') return;
  // 照门里压根没星的时候别让人夹：读出来也够不到盘面上那道圈，会卡死
  if (Math.abs(S.alt - ALT_TARGET) > 12) {
    ctx.play('denied', { volume: 0.25 });
    say('照门里空着。先把 Mizar 对进照门，再夹。', 'warn');
    return;
  }
  S.reading = Math.round(S.alt * 10) / 10;
  ctx.play('brass-lock', { volume: 0.6 });
  setStep('readBack');
  const err = S.reading - ALT_TARGET;
  if (Math.abs(err) <= 0.35) {
    say(`咔。${fmtDMS(S.reading)}——正好压住 Mizar。`, 'ok');
  } else if (err < 0) {
    say(`咔。${fmtDMS(S.reading)}。照准仪压低了，星在照门上面。`, 'warn');
  } else {
    say(`咔。${fmtDMS(S.reading)}。抬高了，星在照门下面。`, 'warn');
  }
}

function doFlip() {
  if (S.step !== 'readBack') return;
  const disc = root.querySelector('.astro__disc');
  const face = disc.querySelector('.astro__face');
  ctx.play('page-turn', { volume: 0.45 });
  face.classList.add('is-out');
  at(250, () => {
    if (!root) return;
    disc.innerHTML = frontSvg(S.reading, S.H);
    paintRete();
    paintRule();
    const f = disc.querySelector('.astro__face');
    f.classList.add('is-in');
    S.H = clamp(S.H, H_MIN, H_MAX);
    root.dataset.face = 'front';
    setStep('align');
    ctx.play('brass-ring', { volume: 0.4 });
  });
}

function doLock() {
  if (S.step !== 'align') return;
  const gap = altOf(STAR.dec, S.H) - S.reading;
  if (Math.abs(gap) > 0.55) {
    ctx.play('denied', { volume: 0.25 });
    say(gap > 0 ? '星还在圈外头，再往里转。' : '星压过头了，往外退一点。', 'warn');
    return;
  }
  S.locked = true;
  ctx.play('brass-lock', { volume: 0.6 });
  const sunA = sunPsi(S.H);
  S.rule = sunA + 52;
  paintRule();
  setStep('rule');
  say('星网咬住了。现在拨规则尺，压到太阳记号上。', 'ok');
}

function doRead() {
  if (S.step !== 'rule') return;
  const sunA = sunPsi(S.H);
  const onSun = Math.abs(((S.rule - sunA + 540) % 360) - 180) < 1.4;
  if (!onSun) {
    ctx.play('denied', { volume: 0.25 });
    say('规则尺还没压到太阳记号上。', 'warn');
    return;
  }
  S.ruleOn = true;
  const hour = hourFromPsi(sunA);
  const diffMin = Math.round((hour - HOUR_TARGET) * 60);
  ctx.play('brass-lock', { volume: 0.55 });
  // 仪器读分的本事就到这里：±15 分钟内都算压对，再细就是刁难人
  if (Math.abs(diffMin) <= 15) {
    finish(hour);
    return;
  }
  // 读歪了：剧情纠正，不弹"错误"
  S.fails += 1;
  root.dataset.step = 'result';
  S.step = 'result';
  const late = diffMin > 0;
  const readout = root.querySelector('#astro-readout');
  readout.hidden = false;
  readout.innerHTML = `<span>高度角 ${fmtDMS(S.reading)}</span><b>${fmtHour(hour)}</b>`;
  root.querySelector('#astro-goal').textContent =
    `${late ? '晚了' : '早了'} ${Math.abs(diffMin)} 分钟。`
    + `${late ? '你眼睛长哪去了。' : '你还不如我这个独眼呢'}`
    + '……再照一次。';
  root.querySelector('#astro-actions').innerHTML =
    `<button class="btn btn--primary astro__act" type="button" data-act="retry">重新照准</button>`;
  ctx.play('denied', { volume: 0.3 });
  say(S.fails >= 2 ? '把照门里那颗星看准，别跟游标上的数较劲。' : '', S.fails >= 2 ? 'warn' : '');
}

function doRetry() {
  if (!root) return;
  const disc = root.querySelector('.astro__disc');
  const face = disc.querySelector('.astro__face');
  face.classList.add('is-out');
  at(240, () => {
    if (!root) return;
    disc.innerHTML = backSvg();
    const f = disc.querySelector('.astro__face');
    f.classList.add('is-in');
    root.dataset.face = 'back';
    S.locked = false;
    S.ruleOn = false;
    S.H = H_START;
    setStep('sight');
    paintAlidade();
  });
}

function finish(hour) {
  S.done = true;
  say('');
  if (!replayMode) {
    ctx.setFlag(FLAG.timeRead);
    ctx.done('q-time');
  }
  const readout = root.querySelector('#astro-readout');
  readout.hidden = false;
  readout.innerHTML = `<span>高度角 ${fmtDMS(S.reading)}</span><b>${fmtHour(hour)}</b>`;
  root.querySelector('#astro-goal').textContent = '大概是夜课的时候。';
  root.querySelector('#astro-actions').innerHTML =
    `<button class="btn btn--primary astro__act" type="button" data-act="close">收起星盘</button>`;
  root.dataset.step = 'done';
  S.step = 'done';
  root.querySelector('.astro__scope').hidden = true;
  skipGate?.();
  skipGate = null;
  const skipBtn = root.querySelector('.astro__skip');
  if (skipBtn) skipBtn.hidden = true;
  ctx.play('brass-ring', { volume: 0.55 });
  ctx.play('hum', { volume: 0.22 });
  clearTimers();
}
