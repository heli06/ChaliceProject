/**
 * 开场闪回：纯黑 + 逐行文字 + 按住推车 + 点锤子。
 * 时间轴是相对进度，不用像素；文字和位移都在 flashback.css 里用 --fx-u 换算。
 */
import * as audio from '../core/audio.js';
import { FLASHBACK } from '../data/flashback.js';
import { hasSeen, markSeen } from '../core/meta.js';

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
const preloaded = new Map();
let battleTimer = 0;
let battleActive = false;
let battleShotsEnabled = true;
let battleShotScale = 1;
let battleGapMin = 320;
let battleGapMax = 1040;
let lastCartBeat = 0;

const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

export function initFlashback(refs, { preloadAudio = true } = {}) {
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
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', '开场闪回');
  root.tabIndex = -1;

  // 有存档直接继续时跳过闪回预热，把带宽让给当前场景
  if (preloadAudio) preload();
  return { play, stop: finish, isActive: () => active };
}

/* ---------------- 音频 ---------------- */
const PRELOAD_LOOPS = [
  'wind-3', '战场人群脚步', '战场人群呼喊', '战马马鞍响动',
  '马蹄涉水奔跑', '木车吱呀', 'flash-breath'
];
const PRELOAD_SHOTS = [
  '大炮开火', '马喷鼻息', '战马嘶鸣',
  '箭矢破空', '箭矢远射', '弓弦弹开',
  '战场刀剑碰撞', '战场阔剑撞铁', '战场重拳', '战场重锤木', '战场湿击',
  '木车拖拽', '木车震动', 'flash-mud', 'flash-crack', 'flash-armor',
  'flash-tinnitus', 'flash-heart', 'blade-draw', 'blade-stab'
];

/** 在标题页先拉一遍闪回音频，避免第一次推车/砸头时声音迟到 */
export function preload() {
  PRELOAD_LOOPS.forEach((name) => {
    if (preloaded.has(name)) return;
    const a = new Audio(BASE + name + '.mp3');
    a.preload = 'auto';
    a.load?.();
    preloaded.set(name, a);
  });
  PRELOAD_SHOTS.forEach((name) => audio.preload(name));
  // fetch 预热不受移动端 Audio.preload 策略影响；只拉首幕会用到的文件
  audio.prefetch([
    ...PRELOAD_LOOPS,
    ...PRELOAD_SHOTS,
    'ui-click', 'doc-open', 'doc-close', 'page-turn', 'paper-crush',
    'pick-up', 'denied', 'combine-ok', 'fire-ignite', 'lock-open', 'lock-rod',
    'wind-2'
  ]);
}

function loop(name, volume) {
  if (!audio.isSfxOn() || loops.has(name)) return;
  const cached = preloaded.get(name);
  const a = cached ? cached.cloneNode() : new Audio(BASE + name + '.mp3');
  a.loop = true;
  a.volume = 0;
  loops.set(name, a);

  const start = () => {
    if (!loops.has(name)) return;
    a.play().then(() => {
      const target = Math.max(0, Math.min(1, volume));
      const steps = 7;
      let i = 0;
      a._fadeTimer = setInterval(() => {
        i += 1;
        a.volume = target * (i / steps);
        if (i >= steps) {
          clearInterval(a._fadeTimer);
          a._fadeTimer = null;
          a.volume = target;
        }
      }, 55);
    }).catch((err) => {
      if (err?.name !== 'AbortError') {
        console.warn(`[audio] loop blocked: ${name}`, err?.name || err);
        audio.onNextGesture(start);
      }
    });
  };

  start();
}

function setLoopVolume(name, volume) {
  const a = loops.get(name);
  if (a) a.volume = Math.max(0, Math.min(1, volume));
}

function sfx(name, opts = {}) {
  audio.play(name, { channel: 'flash', ...opts });
}

function startHooves() {
  loop('马蹄涉水奔跑', 0.055);
}

function setHoofVolume(volume) {
  setLoopVolume('马蹄涉水奔跑', volume);
}

function stopHooves() {
  stopLoop('马蹄涉水奔跑');
}

/* 近身战场：脚步 / 人群 / 马具做底，刀剑、重击、吼叫随机叠点 */
const BATTLE_BASE_LOOPS = [
  ['战场人群脚步', 0.12],
  ['战场人群呼喊', 0.04],
  ['战马马鞍响动', 0.05]
];
const BATTLE_SHOTS = [
  { name: '战场刀剑碰撞', volume: 0.30, weight: 4 },
  { name: '战场阔剑撞铁', volume: 0.26, weight: 3 },
  // 箭矢权重约为上一版的一半；刀剑、炮火、马和车阵更常出现
  { name: '箭矢破空', volume: 0.20, weight: 2 },
  { name: '箭矢远射', volume: 0.15, weight: 1.5 },
  { name: '弓弦弹开', volume: 0.12, weight: 1 },
  // 背景里偶发的老式炮声；最后会单独触发更响的一发
  { name: '大炮开火', volume: 0.09, weight: 2 },
  { name: '战马嘶鸣', volume: 0.09, weight: 2 },
  { name: '木车拖拽', volume: 0.10, weight: 2 }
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
  battleGapMin = 320;
  battleGapMax = 1040;
  BATTLE_BASE_LOOPS.forEach(([name, volume]) => loop(name, volume));
  sfx('战马嘶鸣', { volume: 0.22 });
  const tick = () => {
    if (!battleActive || !active) return;
    if (battleShotsEnabled) {
      const shot = pickBattleShot();
      sfx(shot.name, {
        volume: shot.volume * battleShotScale,
        // 同一批短样本重复时轻微变调，避免“采样循环”感
        rate: 0.94 + Math.random() * 0.12
      });
    }
    battleTimer = setTimeout(tick, battleGapMin + Math.random() * (battleGapMax - battleGapMin));
  };
  tick();
}

function stopLoop(name) {
  const a = loops.get(name);
  if (!a) return;
  if (a._fadeTimer) clearInterval(a._fadeTimer);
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
  loops.forEach((a) => {
    if (a._fadeTimer) clearInterval(a._fadeTimer);
    a.pause();
    a.currentTime = 0;
  });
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
  // 第一次游玩不给跳过：这段是教学兼开场，得先完整经历一遍
  skip.hidden = !hasSeen('flashback');
  root.hidden = false;
  void root.offsetWidth;
  root.classList.add('is-on');
  root.classList.remove('is-charge', 'is-fire', 'is-smoke', 'is-danger');
  root.focus({ preventScroll: true });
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
    // 第三句“马蹄声……”开始进入蹄声，推车时它还会继续增强
    if (index === 2) startHooves();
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
    <span class="flash__half flash__half--r">${FLASHBACK.push}</span>
    <span class="flash__prog" aria-hidden="true"><i></i></span>`;
  // 只让文字本身成为按住目标，空白区域不接管长按
  line.querySelectorAll('.flash__half').forEach((half) => {
    half.addEventListener('pointerdown', onDown);
  });
  applyPush();
  stage.style.setProperty('--shake', '0px');
  hint.hidden = true;

  // 推车成为前景：战场底噪压低，随机枪炮/刀剑全部停掉；蹄声继续逼近
  setBattleLevel(0.45);
  battleShotsEnabled = false;
  setHoofVolume(0.12);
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
  // 推车过程不持续震屏；屏幕稳定，只有 66% 裂开和推满撞住时短震
  setLoopVolume('木车吱呀', 0.27 + progress * 0.06);
}

function crack() {
  cracked = true;
  progress = Math.max(0, progress - 0.18);
  line.classList.add('is-cracked', 'is-shake');
  // 车轴 / 木板突然受力；不再用持续升调的木头嗡鸣
  sfx('木车震动', { volume: 0.55 });
  sfx('flash-crack', { volume: 0.62 });
  later(() => line.classList.remove('is-cracked'), 120);
  later(() => line.classList.remove('is-shake'), 260);
}

function completePush() {
  phase = 'done';
  holding = false;
  progress = 1;
  applyPush();
  stage.style.setProperty('--shake', '0px');
  hint.hidden = true;
  // 推车结束：木车和推车呼吸收掉，留下撞上车阵的闷响；战场和蹄声继续
  stopLoop('木车吱呀');
  stopLoop('flash-breath');
  audio.cutSfx('flash', { fade: 120 });
  sfx('木车震动', { volume: 0.62 });
  sfx('战场重锤木', { volume: 0.38 });
  sfx('flash-crack', { volume: 0.5 });
  stage.style.setProperty('--shake', '4px');
  setTimeout(() => stage.style.removeProperty('--shake'), 140);
  setBattleLevel(0.6);
  battleShotsEnabled = true;
  battleShotScale = 0.45;
  battleGapMin = 800;
  battleGapMax = 1600;
  setHoofVolume(0.24);
  later(() => {
    clearLine('flash__line--center');
    line.textContent = FLASHBACK.pushDone;
    requestAnimationFrame(() => line.classList.add('is-in'));
    later(() => {
      line.classList.add('is-out');
      later(startCharge, 420);
    }, 1200);
  }, 180);
}

function startCharge() {
  phase = 'charge';
  clearTimers();
  hint.hidden = true;
  root.classList.add('is-charge');
  setHoofVolume(0.32);
  later(() => setHoofVolume(0.38), 900);
  clearLine('flash__line--charge');
  line.textContent = FLASHBACK.charge;
  requestAnimationFrame(() => line.classList.add('is-in'));
  later(startVolley, 2400);
}

function startVolley() {
  phase = 'volley';
  clearTimers();
  hint.hidden = true;
  stopHooves();
  battleShotsEnabled = false;
  setBattleLevel(0.12);
  audio.cutSfx('flash', { fade: 70 });
  line.classList.add('is-out');
  root.classList.add('is-fire', 'is-smoke');
  // 老式炮 / 手炮：低频推力 + 爆裂，不是现代步枪
  sfx('大炮开火', { volume: 0.88, rate: 0.94 });
  later(() => sfx('大炮开火', { volume: 0.36, rate: 1.02 }), 130);
  stage.style.setProperty('--shake', '5px');
  setTimeout(() => stage.style.removeProperty('--shake'), 150);
  later(() => root.classList.remove('is-fire'), 520);
  later(() => root.classList.remove('is-smoke'), 2300);
  later(startHorseDown, 820);
}

function startHorseDown() {
  phase = 'horse';
  clearTimers();
  hint.hidden = true;
  stopHooves();
  root.classList.add('is-danger');
  clearLine('flash__line--horse');
  line.textContent = FLASHBACK.horseDown;
  requestAnimationFrame(() => line.classList.add('is-in'));
  // 战马中弹：短促马嘶 + 鼻息 + 湿重倒地，不做人声式长嚎
  sfx('战马嘶鸣', { volume: 0.48, rate: 0.7 });
  sfx('马喷鼻息', { volume: 0.4, rate: 0.82 });
  later(() => sfx('战场湿击', { volume: 0.65 }), 120);
  later(() => sfx('战场重锤木', { volume: 0.35 }), 240);
  stage.style.setProperty('--shake', '3px');
  setTimeout(() => stage.style.removeProperty('--shake'), 130);
  later(startShield, 1600);
}

function startShield() {
  phase = 'shield';
  root.classList.remove('is-black', 'is-charge', 'is-fire', 'is-smoke');
  clearTimers();
  // 战场还在旁边打：保留低音量随机刀剑/箭矢/炮火，但让盾牌站前景
  audio.cutSfx('flash', { fade: 320 });
  setBattleLevel(0.3);
  battleShotsEnabled = true;
  battleShotScale = 0.4;
  battleGapMin = 1200;
  battleGapMax = 2600;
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
        }, 600);
      }, 1300);
    }, 550);
  }, 3400);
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
    line.classList.add('is-shake');
    later(() => line.classList.remove('is-shake'), 240);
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
    }, 1500);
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
  root.classList.remove('is-black', 'is-charge', 'is-fire', 'is-smoke', 'is-danger');
  clearTimers();
  stopAudio();
  hint.hidden = true;
  clearLine('flash__line--black');
  line.innerHTML = '';
  sfx('flash-tinnitus', { volume: 0.16 });
  let i = 0;
  const next = () => {
    if (!active) return;
    if (i >= FLASHBACK.black.length) { later(startWake, 1000); return; }
    clearLine('flash__line--black');
    line.textContent = FLASHBACK.black[i];
    i += 1;
    requestAnimationFrame(() => line.classList.add('is-in'));
    later(() => {
      line.classList.add('is-out');
      later(next, 1500);
    }, 1500);
  };
  next();
}

function startWake() {
  phase = 'wake';
  clearTimers();
  // “然后一切归于空无”之后先真正安静：掐掉耳鸣，留一小段空白
  audio.cutSfx('flash', { fade: 220 });
  // flash-heart 文件本身已经包含三下心跳，只播一次；重复播放会变成九下
  later(() => sfx('flash-heart', { volume: 1.0 }), 700);
  later(() => finish(), 3800);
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
  if (root) root.classList.remove('is-charge', 'is-fire', 'is-smoke', 'is-danger');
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
    line.classList.remove('is-in', 'is-out', 'is-sinking', 'is-cracked', 'is-shake');
    line.style.removeProperty('--p');
  }
}

function finish() {
  if (!active) return;
  markSeen('flashback');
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
      root.classList.remove('is-on', 'is-black', 'is-charge', 'is-fire', 'is-smoke', 'is-danger');
      root.hidden = true;
    }
    if (stage) {
      stage.style.removeProperty('--shake');
      line.classList.remove('is-in', 'is-out', 'is-sinking', 'is-cracked', 'is-shake');
      line.style.removeProperty('--p');
    }
  }, 140);
}
