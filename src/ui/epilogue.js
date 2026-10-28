/**
 * 尾声：残夜神迹（raw/story/解谜路径 206-239 行）
 *
 * 段落全部由"点击推进"驱动，只有三处是定时：白屏 1.5s、手机闪 0.5s、死寂 2.5s。
 *
 *   stage → 营门外那句"没有任何预兆……然后——"
 *   white → 纯白 1.5s
 *   tablet→ tablet.jpg 全屏 + 圣咏起（chant.mp3）
 *   screen→ 白屏区域里打 SYSTEM BOOTING
 *   phone → 白屏区域里闪一下手机桌面 0.5s
 *   dark  → 石板熄灭，圣咏收住；全黑
 *   gaze  → jet-gaze.jpg 全屏
 *   end   → 死寂 → 章末卡
 *
 * 代码/手机都裁在 tablet.jpg 的白色屏幕四边形里（见 overlay.css 的 clip-path），
 * 不是浮在画面中央。
 */
import { FLAG } from '../core/flags.js';

let ctx = null;
let timers = [];
let bootTimer = null;

export function initEpilogue(context) {
  ctx = context;
}

const at = (ms, fn) => { timers.push(setTimeout(fn, ms)); };

function clearTimers() {
  timers.forEach(clearTimeout);
  timers = [];
  clearInterval(bootTimer);
  bootTimer = null;
}

export function playEpilogue({ onRestart } = {}) {
  if (!ctx) return;
  ctx.audioSoloEnd();
  clearTimers();
  document.querySelector('.epilogue')?.remove();
  ctx.beginCutscene();
  ctx.startWind();
  ctx.hideParley();
  ctx.portrait(null);
  ctx.setFlag(FLAG.chantOn, false);
  ctx.setFlag(FLAG.curtain, false);

  const stage = document.getElementById('stage');
  const root = document.createElement('div');
  root.className = 'epilogue';
  root.dataset.phase = 'stage';
  root.innerHTML = `
    <div class="epilogue__black"></div>
    <div class="epilogue__frame">
      <img class="epilogue__tablet" src="assets/bg/tablet.webp" alt=""
           onerror="this.onerror=null;this.src='assets/bg/tablet.jpg'">
      <div class="epilogue__screen">
        <div class="epilogue__screen-box">
          <p class="epilogue__boot"><span></span><i class="epilogue__caret"></i></p>
          <div class="epilogue__phone">
            <div class="epilogue__phone-bar"><span>03:00</span><span>满格 · 无信号</span></div>
            <div class="epilogue__phone-apps">
              <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
            </div>
          </div>
        </div>
      </div>
    </div>
    <img class="epilogue__gaze" src="assets/bg/jet-gaze.webp" alt=""
         onerror="this.onerror=null;this.src='assets/bg/jet-gaze.jpg'">
    <div class="epilogue__white"></div>
    <button class="epilogue__skip" type="button">跳过 ›</button>
    <div class="epilogue__end" hidden>
      <p class="epilogue__title">以圣杯之名</p>
      <p class="epilogue__sub">序章 · 残夜　完</p>
      <div class="epilogue__acts">
        <button class="btn" data-act="replay" type="button">重看尾声</button>
        <button class="btn" data-act="archive" type="button">档案</button>
        <button class="btn btn--primary" data-act="restart" type="button">重新开始</button>
      </div>
      <button class="epilogue__support support-entry" type="button" data-support-open>支持作者 · 联系交流</button>
    </div>`;
  stage.appendChild(root);

  const bootEl = root.querySelector('.epilogue__boot span');
  const endEl = root.querySelector('.epilogue__end');
  const skipBtn = root.querySelector('.epilogue__skip');
  const phase = (name) => { root.dataset.phase = name; };

  /* ---------------- 段落 ---------------- */
  function start() {
    // 还站在营门外，第一句说石板浮起来
    ctx.parley([
      { text: '没有任何预兆，你包裹里的神秘黑色石板突然自行飘浮到你面前，然后——' }
    ], { onDone: white });
  }

  function white() {
    phase('white');
    at(1500, showTablet);
  }

  function showTablet() {
    phase('tablet');
    // 圣咏走尾声专用音效通道：石板图切入的同一帧就起播，不等待点击。
    // 独占层会挡掉 UI 音效 / hum，并阻止 BGM 恢复，避免平台抢音频通道。
    ctx.audioSolo('ending');
    ctx.setFlag(FLAG.chantOn);
    ctx.play('chant', { volume: 0.5, channel: 'ending' });
    ctx.parley([
      { text: '这个石板中央的方形区域，正发出耀眼的强光，吸引了在场所有人的视线。' },
      { text: '一段宏大、圣洁、完全不属于这个世界的圣咏合唱，从石板中炸响。' },
      { text: '前排的士兵们先是呆呆地望着你，接着有人发出惊呼，还有人丢掉手里的长戟，双膝重重地砸向地面，或是双手合十抵住额头，泣不成声。' },
      { text: '就连老神父也任由手中木杯掉在地上，不停在胸前画着十字。' },
      { text: '对于他们而言，这无异于神迹。' },
      { text: '而你接着望着屏幕，看到石板中间似乎亮起了什么字眼——' }
    ], { onDone: showBoot });
  }

  function showBoot() {
    phase('screen');
    // 白屏是竖的，一行放不下：固定两行
    const text = 'SYSTEM\nBOOTING';
    let i = 0;
    bootEl.textContent = '';
    clearInterval(bootTimer);
    bootTimer = setInterval(() => {
      i += 1;
      bootEl.textContent = text.slice(0, i);
      if (i >= text.length) {
        clearInterval(bootTimer);
        bootTimer = null;
        at(900, showPhone);
      }
    }, 110);
  }

  function showPhone() {
    phase('phone');
    at(500, goDark);
  }

  function goDark() {
    phase('dark');
    ctx.cutSfx('ending', { fade: 900 });
    ctx.audioSoloEnd();
    ctx.setFlag(FLAG.chantOn, false);   // 石板熄灭，圣咏跟着收住，不再一直唱
    ctx.parley([
      { text: '很眼熟的画面瞬间熄灭，眼前这块石板重新变得冰冷漆黑。' },
      { text: '神父似乎重新站了起来，声音颤抖得变了调，指着你大喊：神迹……是神迹！圣女！这是真理之主赐下的圣女！' },
      { text: '人群中爆发出一片呼声，很多士兵选择向你跪拜。' },
      { text: '在一片嘈杂中，你下意识地转头看向杰特——' }
    ], { onDone: showGaze });
  }

  function showGaze() {
    phase('gaze');
    ctx.parley([
      { text: '他左手死死攥着剑柄，将剑尖深深插进泥土里撑着身体。' },
      { text: '他没有跪，那只独眼死死地盯着你，以及你面前那块已经黯淡下去的石板。' },
      { text: '他的眼神里没有宗教的狂热，只有极度的震惊、警惕，甚至是一丝看怪物般的审视。' }
    ], { onDone: blackout });
  }

  function blackout() {
    phase('black');
    ctx.audioSoloEnd();
    ctx.setFlag(FLAG.chantOn, false);
    ctx.cutBgm();                 // 戛然而止
    at(2500, showEnd);
  }

  function showEnd() {
    clearTimers();
    ctx.hideParley();
    phase('end');
    endEl.hidden = false;
    skipBtn.hidden = true;
    ctx.setFlag(FLAG.curtain);
    ctx.audioSoloEnd();
    if (ctx.flag(FLAG.chantOn)) ctx.setFlag(FLAG.chantOn, false);
    ctx.cutBgm();
    ctx.cutSfx('ending', { fade: 200 });
    ctx.stopWind();
    ctx.unlockEnding('chalice');     // 主线结局进图鉴；首次通关也在这里解锁档案
    window.removeEventListener('keydown', onKey);
  }

  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    showEnd();
  });

  endEl.querySelector('[data-act="replay"]').addEventListener('click', (e) => {
    e.stopPropagation();
    ctx.audioSoloEnd();
    if (ctx.flag(FLAG.chantOn)) ctx.setFlag(FLAG.chantOn, false);
    if (ctx.flag(FLAG.curtain)) ctx.setFlag(FLAG.curtain, false);
    playEpilogue({ onRestart });
  });
  endEl.querySelector('[data-act="archive"]').addEventListener('click', (e) => {
    e.stopPropagation();
    ctx.openArchive('endings');
  });
  endEl.querySelector('[data-act="restart"]').addEventListener('click', (e) => {
    e.stopPropagation();
    onRestart?.();
  });

  // Esc 等同于「跳过」
  const onKey = (e) => {
    if (e.key === 'Escape') showEnd();
  };
  window.addEventListener('keydown', onKey);

  start();
}
