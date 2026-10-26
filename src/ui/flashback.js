/**
 * 开场闪回：纯黑 + 逐行文字 + 按住推车 + 点锤子。
 * 时间轴是相对进度，不用像素；文字和位移都在 flashback.css 里用 --fx-u 换算。
 */
import * as audio from '../core/audio.js';
import { FLASHBACK } from '../data/flashback.js';

const HOLD_SECONDS = 3.0;      // 从底边完全顶出所需的按住时长
const RELEASE_PER_SEC = 0.30;  // 松手后每秒回落
const CRACK_AT = 0.66;
const BASE = 'assets/audio/';

let root, stage, line, hint, skip;
let onDone = null;
let active = false;
let phase = '';
let timers = [];
let raf = 0;
let last = 0;
let progress = 0;
let holding = false;
let cracked = false;
let taps = 0;
let downAt = 0;
let loops = new Map();
let battleTimer = 0;
let battleActive = false;
let battleShotsEnabled = true;
let battleShotScale = 1;
let lastCartBeat = 0;

const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

export function initFlashback(refs) {
  root = refs.root;
  stage = refs.stage;
  line = refs.line;
  hint = refs.hint;
  skip = refs.skip;

  skip.addEventListener('click', (e) => { e.stopPropagation(); finish(); });
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onUp);
  root.addEventListener('pointerleave', onUp);
  // 红米自带浏览器的长按会弹「手动标记广告」：把选择/拖拽/上下文菜单都拦掉
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  root.addEventListener('selectstart', (e) => e.preventDefault());
  root.addEventListener('dragstart', (e) => e.preventDefault());
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);

  return { play, stop: finish, isActive: () => active };
}

/* ---------------- 音频 ---------------- */
function loop(name, volume) {
  if (!audio.isSfxOn() || loops.has(name)) return;
  const a = new Audio(BASE + name + '.mp3');
  a.loop = true;
  a.volume = volume;
  loops.set(name, a);
  a.play().catch(() => {});
}

function setLoopVolume(name, volume) {
  const a = loops.get(name);
  if (a) a.volume = Math.max(0, Math.min(1, volume));
}

function sfx(name, opts = {}) {
  audio.play(name, { channel: 'flash', ...opts });
}

/* 近身战场：脚步 / 人群 / 马具做底，刀剑、重击、吼叫随机叠点 */
const BATTLE_BASE_LOOPS = [
  ['战场人群脚步', 0.12],
  ['战场人群呼喊', 0.04],
  ['战马马鞍响动', 0.05]
];
const BATTLE_SHOTS = [
  { name: '战场刀剑碰撞', volume: 0.32, weight: 4 },
  { name: '战场阔剑撞铁', volume: 0.28, weight: 3 },
  { name: '战场重拳', volume: 0.20, weight: 2 },
  { name: '战场重锤木', volume: 0.18, weight: 1 },
  { name: '战场湿击', volume: 0.16, weight: 1 }
];

function pickBattleShot() {
  const total = BATTLE_SHOTS.reduce((sum, shot) => sum + shot.weight, 0);
  let r = Math.random() * total;
  for (const shot of BATTLE_SHOTS) {
    r -= shot.weight;
    if (r <= 0) return shot;
  }
  return BATTLE_SHOTS[0];
}

function setBattleLevel(scale) {
  BATTLE_BASE_LOOPS.forEach(([name, volume]) => setLoopVolume(name, volume * scale));
}

function startBattle() {
  battleActive = true;
  battleShotsEnabled = true;
  battleShotScale = 1;
  BATTLE_BASE_LOOPS.forEach(([name, volume]) => loop(name, volume));
  sfx('战马嘶鸣', { volume: 0.22 });
  const tick = () => {
    if (!battleActive || !active) return;
    if (battleShotsEnabled) {
      const shot = pickBattleShot();
      sfx(shot.name, { volume: shot.volume * battleShotScale });
    }
    battleTimer = setTimeout(tick, 320 + Math.random() * 720);
  };
  tick();
}

function stopLoop(name) {
  const a = loops.get(name);
  if (!a) return;
  a.volume = 0;
  setTimeout(() => {
    a.pause();
    a.currentTime = 0;
    loops.delete(name);
  }, 160);
}

function stopBattle() {
  battleActive = false;
  battleShotsEnabled = false;
  clearTimeout(battleTimer);
  battleTimer = 0;
  BATTLE_BASE_LOOPS.forEach(([name]) => stopLoop(name));
}

function stopAudio() {
  stopBattle();
  loops.forEach((a) => { a.pause(); a.currentTime = 0; });
  loops.clear();
  audio.cutSfx('flash', { fade: 260 });
}

/* ---------------- 文字 ---------------- */
function clearLine(cls = '') {
  line.className = `flash__line ${cls}`.trim();
  line.innerHTML = '';
  line.style.removeProperty('--p');
  stage.style.removeProperty('--shake');
}

function typeLine(text, cls, done) {
  clearLine(cls);
  let i = 0;
  const step = () => {
    if (!active) return;
    i += 1;
    line.textContent = text.slice(0, i);
    if (i < text.length) timerStep();
    else done && done();
  };
  const timerStep = () => { later(step, 45); };
  step();
}

function showLine(html, cls, done, hold = 0) {
  clearLine(cls);
  line.innerHTML = html;
  requestAnimationFrame(() => line.classList.add('is-in'));
  if (done) later(done, hold);
}

function fadeLine() {
  line.classList.add('is-out');
}

/* ---------------- 状态机 ---------------- */
export function play(cb) {
  cleanup();
  onDone = cb || (() => {});
  active = true;
  root.hidden = false;
  void root.offsetWidth;
  root.classList.add('is-on');
  loop('wind-3', 0.08);
  startBattle();
  sfx('blade-draw', { volume: 0.55 });
  startMud();
}

function startMud() {
  phase = 'mud';
  hint.hidden = true;
  const run = (index) => {
    if (!active) return;
    if (index >= FLASHBACK.mud.length) { startPush(); return; }
    const text = FLASHBACK.mud[index];
    const isLast = index === FLASHBACK.mud.length - 1;
    typeLine(text, 'flash__line--mud', () => {
      sfx('flash-mud', { volume: 0.45 });
      if (isLast) {
        later(() => {
          line.classList.add('is-sinking');
          later(startPush, 1250);
        }, 260);
        return;
      }
      later(() => {
        fadeLine();
        later(() => run(index + 1), 520);
      }, index === 2 ? 1400 : 1200);
    });
  };
  later(() => run(0), 200);
}

function startPush() {
  phase = 'push';
  progress = 0;
  holding = false;
  cracked = false;
  taps = 0;
  lastCartBeat = 0;
  clearTimers();
  clearLine('flash__line--push');
  line.innerHTML = `
    <span class="flash__half flash__half--l">${FLASHBACK.push}</span>
    <span class="flash__half flash__half--r">${FLASHBACK.push}</span>`;
  // 只让文字本身成为按住目标，空白区域不接管长按
  line.querySelectorAll('.flash__half').forEach((half) => {
    half.addEventListener('pointerdown', onDown);
  });
  applyPush();
  stage.style.setProperty('--shake', '0px');
  hint.hidden = true;

  // 推车成为前景：战场底噪压低，随机刀剑/吼叫全部停掉
  setBattleLevel(0.45);
  battleShotsEnabled = false;
  loop('木车吱呀', 0.28);
  loop('flash-breath', 0.05);
  sfx('木车拖拽', { volume: 0.28 });

  later(() => {
    if (phase === 'push') {
      hint.hidden = false;
      hint.textContent = FLASHBACK.hintHold;
    }
  }, 1500);

  last = performance.now();
  raf = requestAnimationFrame(tick);
}

function tick(now) {
  if (!active || phase !== 'push') return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (holding) progress = Math.min(1, progress + dt / HOLD_SECONDS);
  else progress = Math.max(0, progress - dt * RELEASE_PER_SEC);

  if (holding) {
    const beat = Math.floor(progress * 4);
    if (beat > lastCartBeat) {
      lastCartBeat = beat;
      sfx('木车拖拽', { volume: 0.28 + progress * 0.10 });
    }
  }
  if (progress >= CRACK_AT && !cracked) crack();
  applyPush();

  if (progress >= 1) { completePush(); return; }
  raf = requestAnimationFrame(tick);
}

function applyPush() {
  line.style.setProperty('--p', progress.toFixed(3));
  stage.style.setProperty('--shake', `${(progress * 3).toFixed(2)}px`);
  setLoopVolume('木车吱呀', 0.27 + progress * 0.06);
}

function crack() {
  cracked = true;
  progress = Math.max(0, progress - 0.18);
  line.classList.add('is-cracked');
  // 车轴 / 木板突然受力；不再用持续升调的木头嗡鸣
  sfx('木车震动', { volume: 0.55 });
  sfx('flash-crack', { volume: 0.62 });
  later(() => line.classList.remove('is-cracked'), 120);
}

function completePush() {
  phase = 'done';
  holding = false;
  progress = 1;
  applyPush();
  stage.style.setProperty('--shake', '0px');
  hint.hidden = true;
  // 推车结束：木车、拖拽残响和推车呼吸都收掉，战场重新回到耳边
  stopLoop('木车吱呀');
  stopLoop('flash-breath');
  audio.cutSfx('flash', { fade: 160 });
  setBattleLevel(0.7);
  battleShotsEnabled = true;
  battleShotScale = 0.6;
  later(() => {
    clearLine('flash__line--center');
    line.textContent = '车身动了一下。';
    requestAnimationFrame(() => line.classList.add('is-in'));
    later(() => {
      line.classList.add('is-out');
      later(() => {
        root.classList.add('is-black');
        later(startShield, 450);
      }, 300);
    }, 1500);
  }, 300);
}

function startShield() {
  phase = 'shield';
  root.classList.remove('is-black');
  clearTimers();
  const text = FLASHBACK.shield;
  const red = FLASHBACK.shieldRed;
  const html = text.replace(
    red,
    `<span class="flash__red">${red}</span>`
  );
  line.className = 'flash__line flash__line--shield';
  line.innerHTML = html;
  line.style.setProperty('--fade', '1');
  requestAnimationFrame(() => line.classList.add('is-in'));
  sfx('flash-armor', { volume: 0.55 });

  later(() => {
    line.classList.add('is-out');
    later(() => {
      clearLine('flash__line--seen');
      line.textContent = FLASHBACK.seen;
      requestAnimationFrame(() => line.classList.add('is-in'));
      later(() => {
        line.classList.add('is-out');
        later(() => {
          root.classList.add('is-black');
          later(startHammer, 450);
        }, 700);
      }, 1600);
    }, 600);
  }, 4500);
}

function startHammer() {
  phase = 'hammer';
  root.classList.remove('is-black');
  clearTimers();
  clearLine('flash__line--hammer');
  line.innerHTML = FLASHBACK.hammer.replace(
    FLASHBACK.hammerWord,
    `<button class="flash__word" type="button" aria-label="点它">${FLASHBACK.hammerWord}</button>`
  );
  requestAnimationFrame(() => line.classList.add('is-in'));

  const word = line.querySelector('.flash__word');
  let used = false;
  const slam = () => {
    if (used || phase !== 'hammer' || !active) return;
    used = true;
    word.classList.add('is-slam');
    // 钝器砸头：先停掉战场和推车，再让锤击独占前景
    stopBattle();
    stopLoop('木车吱呀');
    stopLoop('flash-breath');
    audio.cutSfx('flash', { fade: 90 });
    sfx('战场重拳', { volume: 1.0 });
    sfx('战场重锤木', { volume: 0.62 });
    sfx('战场湿击', { volume: 0.55 });
    sfx('战场阔剑撞铁', { volume: 0.12 });
    sfx('flash-crack', { volume: 0.26 });
    setTimeout(() => {
      root.classList.add('is-black');
      later(startAftermath, 220);
    }, 90);
  };
  word.addEventListener('click', (e) => { e.stopPropagation(); slam(); });

  later(() => {
    if (used || phase !== 'hammer') return;
    word.classList.add('is-breathing');
    later(() => {
      if (used || phase !== 'hammer') return;
      hint.hidden = false;
      hint.textContent = FLASHBACK.hintHammer;
    }, 2500);
    later(() => {
      if (!used && phase === 'hammer') {
        root.classList.add('is-black');
        stopAudio();
        later(startBlack, 300);
      }
    }, 12000);
  }, 1500);
}

function startAftermath() {
  phase = 'aftermath';
  clearTimers();
  hint.hidden = true;
  root.classList.add('is-black');
  clearLine('flash__line--black');

  // 你砸中了拿盾的人
  line.textContent = '锤子砸碎了盾后面的脑袋。';
  requestAnimationFrame(() => line.classList.add('is-in'));
  later(() => {
    line.classList.add('is-out');
    later(() => {
      // 半拍“成了”，然后背后那个没注意的人
      clearLine('flash__line--black');
      line.textContent = '你还没来得及喘口气，背后一凉。';
      requestAnimationFrame(() => line.classList.add('is-in'));
      later(() => {
        // 第二下：锐器破空 + 入肉（复用拔剑/闷响）
        sfx('blade-draw', { volume: 0.35 });
        later(() => sfx('blade-stab', { volume: 0.8 }), 180);
        later(() => {
          stage.style.setProperty('--shake', '3px');
          setTimeout(() => stage.style.removeProperty('--shake'), 120);
          line.classList.add('is-out');
          later(() => {
            root.classList.add('is-black');
            later(startBlack, 650);
          }, 500);
        }, 420);
      }, 900);
    }, 500);
  }, 1500);
}

function startBlack() {
  phase = 'black';
  root.classList.remove('is-black');
  clearTimers();
  stopAudio();
  hint.hidden = true;
  clearLine('flash__line--black');
  line.innerHTML = '';
  sfx('flash-tinnitus', { volume: 0.16 });
  let i = 0;
  const next = () => {
    if (!active) return;
    if (i >= FLASHBACK.black.length) { later(startWake, 1200); return; }
    clearLine('flash__line--black');
    line.textContent = FLASHBACK.black[i];
    i += 1;
    requestAnimationFrame(() => line.classList.add('is-in'));
    later(() => {
      line.classList.add('is-out');
      later(next, 1800);
    }, 1800);
  };
  next();
}

function startWake() {
  phase = 'wake';
  clearTimers();
  sfx('flash-heart', { volume: 0.98 });
  later(() => sfx('flash-heart', { volume: 0.90 }), 900);
  later(() => sfx('flash-heart', { volume: 0.80 }), 1800);
  later(() => finish(), 2600);
}

/* ---------------- 输入 ---------------- */
function onDown(e) {
  if (!active || phase !== 'push') return;
  const fromKeyboard = e.target === document.body;
  if (!fromKeyboard && !e.target.closest('.flash__half')) return;
  e.preventDefault();
  holding = true;
  downAt = performance.now();
  hint.hidden = true;
}

function onUp() {
  if (!active || phase !== 'push') return;
  holding = false;
  const quick = performance.now() - downAt < 220;
  if (quick) {
    taps += 1;
    if (taps >= 2) {
      hint.hidden = false;
      hint.textContent = FLASHBACK.hintHold2;
    }
  }
}

function onKey(e) {
  if (!active) return;
  if (e.key === 'Escape') { e.preventDefault(); finish(); return; }
  if ((e.key === ' ' || e.key === 'Enter') && phase === 'push') {
    e.preventDefault();
    onDown({ target: document.body, preventDefault() {} });
  }
  if ((e.key === ' ' || e.key === 'Enter') && phase === 'hammer') {
    const word = line.querySelector('.flash__word');
    if (word) { e.preventDefault(); word.click(); }
  }
}

function onKeyUp(e) {
  if (!active || phase !== 'push') return;
  if (e.key === ' ' || e.key === 'Enter') holding = false;
}

function cleanup() {
  active = false;
  clearTimers();
  cancelAnimationFrame(raf);
  raf = 0;
  holding = false;
  stopAudio();
  if (root) {
    root.classList.remove('is-on', 'is-black');
    root.hidden = true;
  }
  if (stage) {
    stage.style.removeProperty('--shake');
    line.classList.remove('is-in', 'is-out', 'is-sinking', 'is-cracked');
    line.style.removeProperty('--p');
  }
}

function finish() {
  if (!active) return;
  const cb = onDone;
  // 先停在黑帧上，让独白在下面显示出来，再收掉闪回，避免内帐露一帧
  active = false;
  clearTimers();
  cancelAnimationFrame(raf);
  raf = 0;
  holding = false;
  stopAudio();
  onDone = null;
  cb && cb();
  setTimeout(() => {
    if (root) {
      root.classList.remove('is-on', 'is-black');
      root.hidden = true;
    }
    if (stage) {
      stage.style.removeProperty('--shake');
      line.classList.remove('is-in', 'is-out', 'is-sinking', 'is-cracked');
      line.style.removeProperty('--p');
    }
  }, 140);
}
