/**
 * 入口：装配状态机、视图与交互上下文
 * 上下文 ctx 是"内容层（data/scenes.js）"与"引擎层"之间的唯一接口，
 * 剧本只调用 ctx 的方法，不直接触碰 DOM。
 */
import { createStore, createInitialState } from './core/state.js';
import { loadState, saveSoon, flushSave, clearSave } from './core/save.js';
import { applyDevJump } from './core/devJump.js';
import * as audio from './core/audio.js';
import { initViewportFit } from './core/viewport.js';
import { preloadStorage } from './core/platform-storage.js';
import { armLandscapeOnBridgeReady, lockLandscape, requestRewardAd } from './core/iqiyi.js';
import { initScene, renderScene, flashHotspots } from './ui/sceneView.js';
import { initPanel, renderPanel } from './ui/panel.js';
import { initModal, openDoc, openShot, openClue, openInspect, openSlangQuiz, openLock, openAlchemy, openTable, closeModal, isModalOpen } from './ui/modal.js';
import { initAstrolabe, openAstrolabe } from './ui/astrolabe.js';
import { openItemPicker as showItemPicker } from './ui/itemPicker.js';
import { QUEST } from './data/quests.js';
import { initToast, toast } from './ui/toast.js';
import { initPrologue } from './ui/prologue.js';
import { initEpilogue, playEpilogue } from './ui/epilogue.js';
import { initTitle, showTitle } from './ui/title.js';
import { initFlashback } from './ui/flashback.js';
import { initSupport } from './ui/support.js';
import { resumeAfterAstrolabe } from './ui/tentScene.js';
import { initArchive, openArchive, closeArchive, isArchiveOpen } from './ui/archive.js';
import { ENDINGS, ENDING_ORDER } from './data/endings.js';
import {
  unlockEnding as metaUnlockEnding, unlockAchievement as metaUnlockAchievement,
  hasEnding, hasAchievement, clearMeta, firstEndingDone, markSeen
} from './core/meta.js';
import { initAchievementToast, showAchievementToast } from './ui/achievementToast.js';
import {
  initParley, parley, advance as parleyAdvance, hideParley,
  showPortrait, hidePortrait, isParleyActive
} from './ui/parley.js';
import { clueView } from './data/clues.js';
import { itemName } from './data/items.js';
import { SLANG_COPY, slangConfirmed } from './data/slang.js';
import { docOf } from './data/docs.js';
import { PROLOGUE_LINES } from './data/prologue.js';
import { MONOLOGUES } from './data/monologues.js';
import { FLAG } from './core/flags.js';

// JSSDK 若晚于页面初始化挂载，等它就绪后补一次横屏调用；原有触发点全部保留
armLandscapeOnBridgeReady();

// 先读完 Native Storage 再装配整页，下面仍保持原有同步读取逻辑
await preloadStorage();
audio.syncStorageFlags();

// 爱奇艺包一进来就固定横屏；无 Bridge / 调用失败都不影响后续逻辑
lockLandscape();

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const refs = {
  stage: $('stage'),
  scene: $('scene'), bg: $('scene-bg'), hotspots: $('hotspots'),
  edgeLeft: $('edge-left'), edgeRight: $('edge-right'),
  held: $('held'), heldIcon: $('held-icon'), heldName: $('held-name'),
  panel: $('panel'), grid: $('grid'), hint: $('panel-hint'), itemInfo: $('item-info'),
  tabs: [...document.querySelectorAll('.tab')],
  slots: [...document.querySelectorAll('.slot')],
  btnClear: $('btn-clear'), btnCombine: $('btn-combine'),
  modal: $('modal'), mask: $('modal-mask'), modalPanel: $('modal-panel'),
  quest: $('quest'), questList: $('quest-list'), questHead: $('quest-head'),
  toastWrap: $('toast-wrap'), saved: $('saved'), subtitle: $('subtitle'),
  blackout: $('blackout'), blackoutText: $('blackout-text'),
  badend: $('badend'), badendLines: $('badend-lines'), badendTitle: $('badend-title'),
  badendBack: $('badend-back'), badendGallery: $('badend-gallery'),
  prologue: $('prologue'), prologueLines: $('prologue-lines'), prologueSkip: $('prologue-skip'),
  openingVeil: $('opening-veil'),
  wound: $('wound'),
  flashback: $('flashback'), flashStage: $('flash-stage'), flashLine: $('flash-line'),
  flashHint: $('flash-hint'), flashSkip: $('flash-skip'),
  dock: $('dock'), btnLook: $('btn-look'),
  btnSfx: $('btn-sfx'), btnBgm: $('btn-bgm'), btnMenu: $('btn-menu'),
  topArchive: $('top-archive'), trophyWrap: $('trophy-wrap'),
  menu: $('menu'), menuSfx: $('menu-sfx'), menuBgm: $('menu-bgm'),
  menuRestart: $('menu-restart')
};

// 手机浏览器有右侧栏/桌面式工具栏时，把整页缩放到真正的可视区域
initViewportFit();
// 合法构建才显示赞赏码 / QQ 交流群；平台包 data-support=off 时直接跳过
initSupport();

/* ---------- 状态 ---------- */
const params = new URLSearchParams(location.search);
if (params.get('resetmeta') === '1') clearMeta();
if (params.get('reset') === '1') clearSave();
const saved = loadState();
// ?dev=alchemy：跳过前置剧情，直接把炼金台摆到面前
const jumped = applyDevJump(params.get('dev'));
// 清档重开用 hash 传递“跳过标题页”：只改片段，不碰平台播放页的签名查询串
const hashAutostart = location.hash === '#autostart';
// ?autostart=1 仍兼容手动链接；hash 是游戏自己重开用的
const autostart = params.get('autostart') === '1' || hashAutostart;

// 老玩家没有 seen 记录：通关过就说明开场两段都看过，补上标记，
// 免得更新后第一次重开又把「跳过」藏起来。
if (firstEndingDone()) {
  markSeen('flashback');
  markSeen('prologue');
}
const store = createStore(jumped || saved || createInitialState());
const isNewGame = !saved && !jumped;
/** 开场独白期间不放 BGM；独白完全退场后才起 */
let introOpen = isNewGame;
/** 标题页期间也不放 BGM；点开始/继续后才交给场景 */
let titleOpen = !jumped;

/* 当前默认是「凄笑的大提琴」（暂定）；临时试听只在 ?dev 下生效，正式包只带这一首 */
const BGM_DEFAULT = 'bgm-凄笑的大提琴';
const BGM_CHOICES = {
  cathedral: 'bgm-cathedral',
  shadows: 'bgm-shadows',
  forest: 'bgm-forest',
  explore: 'bgm-explore',
  cello: BGM_DEFAULT,
  night: 'bgm-入夜后的野外丛林'
};
const bgmPick = params.get('dev')
  ? (BGM_CHOICES[String(params.get('bgm') || 'cello').toLowerCase()] || BGM_DEFAULT)
  : BGM_DEFAULT;

// 预取只覆盖实际会用的音频；备选 BGM 不在正式流程里，不提前占带宽
const SCENE_AUDIO = {
  inner: [
    'ui-click', 'fire-ignite', 'fire-loop', 'paper-crush', 'page-turn',
    'doc-open', 'doc-close', 'pick-up', 'denied'
  ],
  outer: [
    'lock-rod', 'lock-open', 'bead-set', 'brass-tick', 'brass-lock',
    'brass-ring', 'fire-ignite', 'page-turn', 'paper-crush',
    'doc-open', 'pick-up', 'denied'
  ],
  outside: ['chant', 'wind', 'wind-2', 'wind-3', 'whiteout', 'hum']
};

const REST_AUDIO = [
  'ui-hover', 'combine-ok', 'grind', 'grind-2', 'steam',
  'blade-draw', 'blade-stab', 'alarm', 'whiteout', 'hum',
  'flash-mud', 'flash-breath', 'flash-crack', 'flash-armor',
  'flash-tinnitus', 'flash-heart',
  '战场刀剑碰撞', '战场阔剑撞铁', '战场重拳', '战场重锤木', '战场湿击',
  '战场人群脚步', '战场人群呼喊', '战马马鞍响动', '战马嘶鸣',
  '马蹄涉水奔跑', '大炮开火', '马喷鼻息',
  '箭矢破空', '箭矢远射', '弓弦弹开',
  '木车吱呀', '木车拖拽', '木车震动'
];

// 默认 BGM 在标题页就预取；标题页只放风声，不播放 BGM
audio.prefetch([bgmPick]);

/* ---------- 交互上下文 ---------- */
let savedTimer = null;
let sayTimer = null;
let sayChain = 0;
let windTimer = null;
let badEndReturn = null;
let endingHadWind = false;
let endingTypeTimer = null;
let endingSkip = null;
let endingSoundTimer = null;
/** 字幕收回去；内容一并清掉，免得下次打开前闪一下旧字 */
function hideSubtitle() {
  refs.subtitle.hidden = true;
  refs.subtitle.textContent = '';
}

/** 风声有三个合成版本，每阵随机挑一个，别再像同一段复读 */
const WIND_SFX = ['wind', 'wind-2', 'wind-3'];
function playWind() {
  audio.play(WIND_SFX[Math.floor(Math.random() * WIND_SFX.length)], {
    volume: 0.07 + Math.random() * 0.08,
    rate: 0.94 + Math.random() * 0.12,
    channel: 'wind'
  });
}
const ctx = {
  get state() { return store.get(); },
  dispatch: (a) => store.dispatch(a),
  play: audio.play,
  cutSfx: audio.cutSfx,
  loop: audio.loop,
  stopLoop: audio.stopLoop,
  muteScene: audio.setSceneMuted,
  audioSolo: audio.enterSolo,
  audioSoloEnd: audio.exitSolo,
  toast,

  /** 有新东西进栏时，让对应的常驻按钮闪一下，提示去哪儿看 */
  pulseDock(tab) {
    const btn = refs.dock.querySelector(`[data-open="${tab}"]`);
    if (!btn) return;
    btn.classList.remove('is-new');
    void btn.offsetWidth;
    btn.classList.add('is-new');
    setTimeout(() => btn.classList.remove('is-new'), 1900);
  },

  hint: (text, kind = '') => {
    refs.hint.textContent = text;
    refs.hint.dataset.kind = kind;
    refs.hint.dataset.locked = '1';          // 锁住通用提示，直到下一次操作
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { delete refs.hint.dataset.locked; renderPanel(store.get()); }, 2600);
  },

  has: (id) => store.get().items.includes(id),
  flag: (k) => !!store.get().flags[k],
  setFlag: (k, v = true) => store.dispatch({ type: 'FLAG', key: k, value: v }),

  /**
   * 一次交互的统一获得提示：叙事放前面，新道具 / 新线索放同一张 toast 的第二行。
   * toast 同时只显示一条，分开弹会互相覆盖。
   */
  acquire({ items = [], clues = [], note = '', kind = 'info', announce = true } = {}) {
    const before = store.get();
    const newItems = items.filter(id => !before.items.includes(id));
    const newClues = clues.filter(id => !before.clues.includes(id));
    newItems.forEach(id => store.dispatch({ type: 'ADD_ITEM', id }));
    newClues.forEach(id => store.dispatch({ type: 'ADD_CLUE', id }));

    // 叙事已经说清“拿到了什么”时，别再用“获得道具 / 线索”复述一遍
    if (!announce) {
      if (note) toast(note, kind, 4200);
      return;
    }

    const parts = [];
    if (newItems.length) parts.push(`获得道具：${newItems.map(id => itemName(id, store.get())).join('、')}`);
    if (newClues.length) parts.push(`获得线索：${newClues.map(id => clueView(id, store.get()).name).join('、')}`);

    if (!parts.length) {
      if (note) toast(note, kind, 4200);
      return;
    }
    const text = note ? `${note}\n${parts.join('；')}` : parts.join('；');
    toast(text, kind, note ? 5200 : 3400);
  },
  giveItems: (ids, opts) => ctx.acquire({ items: ids, ...(opts || {}) }),
  removeItem: (id) => store.dispatch({ type: 'REMOVE_ITEM', id }),
  addClues: (ids, opts) => ctx.acquire({ clues: ids, ...(opts || {}) }),

  openDoc: (id) => openDoc(id),
  openShot: (src, cap) => openShot(src, cap),
  openClue: (id) => openClue(id),
  openSlangQuiz: (word) => openSlangQuiz(word),
  openInspect: (config) => openInspect(config),
  openLock: (config) => openLock(config),
  openAlchemy: (config) => openAlchemy(config),
  openTable: () => openTable(),
  openAstrolabe: (config) => openAstrolabe(config),

  /** 从场景物件直接打开道具选择器；具体能不能用由 onItem 决定 */
  openItemPicker(hotspot) {
    const state = store.get();
    if (!state.items.length) {
      toast('没有可用道具。', 'warn', 2200);
      return;
    }
    const label = typeof hotspot.label === 'function' ? hotspot.label(state) : hotspot.label;
    showItemPicker({
      target: label,
      state,
      items: state.items,
      onPick: (id) => {
        const result = hotspot.onItem?.(ctx, id);
        if (result === true) return true;
        if (typeof result === 'string') return { ok: false, message: result };
        return false;
      }
    });
  },
  holdItem: (id) => store.dispatch({ type: 'SELECT', id }),
  clearSelected: () => store.dispatch({ type: 'CLEAR_SELECT' }),

  /** 道具上的「使用」：炼金台 / 星盘重玩 / 彩蛋动作 */
  useItem(kind) {
    if (kind === 'alchemy') { openAlchemy(); return; }
    if (kind === 'astrolabe') {
      const s = store.get();
      // 杰特已经要看星盘、当时手里却没有：拼好之后可以直接从道具栏读，
      // 读完接上夜课，不用再回去点一次出口。
      if (!s.flags.timeRead && s.flags.awaitingAstrolabe) {
        this.startWind();
        openAstrolabe({
          onSolved: () => {
            this.beginCutscene();
            resumeAfterAstrolabe(this);
          }
        });
        return;
      }
      if (!s.flags.timeRead) {
        toast('现在还用不上。', 'warn', 2400);
        audio.play('denied', { volume: 0.5 });
        return;
      }
      openAstrolabe({ replay: true });
      return;
    }
    if (kind === 'cheese') {
      // 一周目只让尝一口，吃过按钮就收起来；通关过一次之后才允许连吃三次
      if (!firstEndingDone()) {
        if (store.get().flags.cheeseEaten) return;
        this.setFlag(FLAG.cheeseEaten);
        audio.play('paper-crush', { volume: 0.35 });
        toast('虽然硬得像石头，但饥饿感还是让你啃下了一层皮。不过和它剩下的体积相比，微不足道。', 'info', 4800);
        this.done('q-cheese');
        // 吃完后如果还有没看过的日记，给一条临时目标；查看日记或直接点蜡烛都会清掉
        if (!store.get().read.includes('kaya-diary')) {
          this.quest('q-check-clue', '看看新获得的线索。');
        }
        // 如果还没点蜡烛，吃干酪后接上原来的点烛目标
        if (!store.get().flags.candleLit) {
          this.quest('q-candle', '点击油灯，点燃蜡烛，出去看看。');
        }
        return;
      }
      const n = (Number(store.get().flags.cheeseCount) || 0) + 1;
      if (n < 3) {
        store.dispatch({ type: 'FLAG', key: FLAG.cheeseCount, value: n });
        audio.play('paper-crush', { volume: 0.35 });
        toast(n === 1
          ? '虽然硬得像石头，但饥饿感还是让你啃下了一层皮。不过和它剩下的体积相比，微不足道。'
          : '你和这块中世纪的干酪较上了劲。你的牙齿又硬生生刮下了一些碎屑。', 'info', 4800);
        if (n === 1) {
          this.done('q-cheese');
          if (!store.get().read.includes('kaya-diary')) {
            this.quest('q-check-clue', '看看新获得的线索。');
          }
          if (!store.get().flags.candleLit) {
            this.quest('q-candle', '点击油灯，点燃蜡烛，出去看看。');
          }
        }
        return;
      }
      store.dispatch({ type: 'FLAG', key: FLAG.cheeseCount, value: 0 });
      this.ending({ id: 'cheese' });
      return;
    }
    if (kind === 'acid') {
      this.confirm('这似乎是很危险的物质，确定要这样做吗？', {
        title: '品尝强水？',
        yes: '尝一口',
        no: '算了',
        onYes: () => this.ending({ id: 'acid' })
      });
    }
  },

  /** 收藏：结局写入独立 meta；7 个全齐后给「平行时空」 */
  unlockEnding(id) {
    metaUnlockEnding(id);
    if (ENDING_ORDER.every(hasEnding)) this.unlockAchievement('all-endings');
    this.refreshMetaUI();
  },
  unlockAchievement(id) {
    const isNew = !hasAchievement(id);
    metaUnlockAchievement(id);
    if (isNew) showAchievementToast(id);
    this.refreshMetaUI();
  },
  refreshMetaUI() {
    refs.topArchive.hidden = !firstEndingDone();
  },

  /** 石板：强水 / 烛火 / 试金石各试一次，三条都记上就给成就 */
  tabletProbe(which) {
    store.dispatch({ type: 'FLAG', key: `tablet${which}`, value: true });
    const f = store.get().flags;
    if (f.tabletAcid && f.tabletCandle && f.tabletStone) this.unlockAchievement('tablet');
  },

  openArchive: (tab) => openArchive(tab),
  closeArchive: () => closeArchive(),
  isArchiveOpen: () => isArchiveOpen(),

  /** 通用结局层：黑屏 + 逐行文字 + 标题 + 回到过去 +（首次通关后）结局图鉴 */
  ending({ id, onReturn, closeUi = true } = {}) {
    const data = ENDINGS[id];
    if (!data) return;

    hideParley();
    hidePortrait(true);
    endingHadWind = !!windTimer;
    this.stopWind();
    clearTimeout(endingSoundTimer);
    audio.cutSfx('ending', { fade: 200 });

    if (closeUi) {
      closeModal({ silent: true });
      store.dispatch({ type: 'UI_PANEL', open: false });
      store.dispatch({ type: 'CLEAR_SELECT' });
    }

    this.unlockEnding(id);
    refs.badendTitle.textContent = '';
    refs.badendBack.textContent = '回到过去';
    refs.badendBack.hidden = true;
    refs.badendGallery.hidden = true;
    badEndReturn = onReturn || null;

    const texts = [];
    if (data.lead) texts.push(data.lead);
    if (data.lines) texts.push(...data.lines);
    else if (data.text) texts.push(data.text);
    // 先放空段落，让打字机自己填；不能预填，否则会先整段出现再重打
    refs.badendLines.innerHTML = texts.map(() => '<p class="badend__line"></p>').join('');
    const ps = [...refs.badendLines.querySelectorAll('.badend__line')];

    const showActions = () => {
      refs.badendBack.hidden = false;
      refs.badendGallery.hidden = !firstEndingDone();
    };

    clearTimeout(endingTypeTimer);
    let li = 0;
    let ci = 0;
    let ti = 0;
    const typeTitle = () => {
      if (ti < data.title.length) {
        ti += 1;
        refs.badendTitle.textContent = data.title.slice(0, ti);
        endingTypeTimer = setTimeout(typeTitle, 26);
      } else {
        endingTypeTimer = null;
        showActions();
      }
    };
    const tick = () => {
      if (li >= ps.length) {
        endingTypeTimer = setTimeout(typeTitle, 320);
        return;
      }
      const p = ps[li];
      const full = texts[li];
      if (ci < full.length) {
        ci += 1;
        p.textContent = full.slice(0, ci);
        endingTypeTimer = setTimeout(tick, 24);
      } else {
        li += 1;
        ci = 0;
        endingTypeTimer = setTimeout(tick, 260);
      }
    };
    endingSkip = () => {
      clearTimeout(endingTypeTimer);
      endingTypeTimer = null;
      ps.forEach((p, i) => { p.textContent = texts[i]; });
      refs.badendTitle.textContent = data.title;
      showActions();
    };
    tick();

    refs.badend.hidden = false;
    void refs.badend.offsetWidth;
    refs.badend.classList.add('is-on');

    if (data.sound === 'blade') {
      audio.play('blade-draw', { volume: 0.55 });
      setTimeout(() => audio.play('blade-stab', { volume: 0.6 }), 420);
    } else if (data.sound === 'alarm') {
      audio.play('alarm', { channel: 'ending', volume: 0.5 });
      endingSoundTimer = setTimeout(() => audio.cutSfx('ending', { fade: 220 }), 2600);
    }
  },

  /** 旧调用保留：附身结局走通用结局层，回到第三问 */
  badEnd({ onReturn } = {}) {
    this.ending({ id: 'devoured', onReturn, closeUi: false });
  },

  /** 二选一确认（离开营帐前检查未探索内容） */
  confirm(text, { title = '离开营帐？', yes = '出去', no = '再等等', onYes, onNo } = {}) {
    audio.play('doc-open', { volume: 0.45 });
    refs.modalPanel.dataset.kind = 'confirm';
    refs.modalPanel.innerHTML = `
      <div class="sheet" data-single="true">
        <button class="sheet__close" aria-label="关闭">×</button>
        <h2 class="sheet__title">${title}</h2>
        <div class="sheet__rule"></div>
        <div class="sheet__body">
          <p class="confirm__text">${text}</p>
          <div class="confirm__actions">
            <button class="btn" type="button" data-act="no">${no}</button>
            <button class="btn btn--primary" type="button" data-act="yes">${yes}</button>
          </div>
        </div>
      </div>`;
    refs.modalPanel.querySelector('.sheet__close').addEventListener('click', () => closeModal());
    refs.modalPanel.querySelector('[data-act="no"]').addEventListener('click', () => {
      closeModal();
      onNo?.();
    });
    refs.modalPanel.querySelector('[data-act="yes"]').addEventListener('click', () => {
      closeModal({ silent: true });
      onYes?.();
    });
    refs.modal.dataset.open = 'true';
  },

  quest(id, text) {
    if (!text) return;
    const s = store.get();
    if (s.quests.some(q => q.id === id && !q.done)) return;
    store.dispatch({ type: 'QUEST_ADD', id, text });
    flashQuest();
  },
  done: (id) => store.dispatch({ type: 'QUEST_DONE', id }),

  go(sceneId) {
    store.dispatch({ type: 'SCENE', id: sceneId });
    this.prefetchScene(sceneId);
    audio.play('doc-open', { volume: 0.45 });
    if (sceneId === 'outer') {
      this.quest('q-search', '探索营帐。');
    }
    if (sceneId === 'outside') this.enterCommune();
  },

  /** 第二幕：营门外的圣餐礼。过场，点击推进到石板浮起 */
  enterCommune() {
    if (this.flag(FLAG.communionStarted)) return;
    this.beginCutscene();
    this.startWind();
    this.done('q-communion');
    this.parley([
      { text: '圣餐礼后你们就要出发了。所以你简单收拾了下行李，背着小包裹出了营帐。' },
      { text: '说不上为什么，你带上了那块不知道有什么用的石板。' },
      { text: '夜风刺骨，火把摇曳。你走入人群。' },
      { text: '泥泞的空地上，几百名衣着朴素的晨曦派士兵举着火把，围成半圆。' },
      { text: '营地边缘的木门上，悬着一具在风中摇晃的尸体——昨晚被杰特绞死的帝国探子。肃杀的血腥味还没散去。' },
      { text: '老神父走到人群前方。杰特站在最前排，背影笔挺。你站到他身侧。' },
      { text: '老神父高举象征着圣杯的木杯，说着些什么。沉闷的宗教仪式让你有些昏昏欲睡……' },
    ], {
      onDone: () => {
        if (store.get().scene !== 'outside' || store.get().flags.communionStarted) return;
        this.setFlag(FLAG.communionStarted);
        this.playEpilogue();
      }
    });
  },

  /* ---------- 字幕 / 对白 ---------- */
  /** 单句字幕：milliseconds 后自己收回去 */
  say(text, ms = 3600) {
    clearTimeout(sayTimer);
    const el = refs.subtitle;
    el.innerHTML = text;
    el.hidden = false;
    // 重播入场动画（连续两句时才有"换了一句"的感觉）
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    sayTimer = setTimeout(hideSubtitle, ms);
  },

  /** 连播：每句按自己的时长停住，播完回调；新的连播会打断旧的 */
  saySeq(lines, onDone) {
    const token = ++sayChain;
    let i = 0;
    const step = () => {
      if (token !== sayChain) return;
      if (i >= lines.length) { onDone?.(); return; }
      const line = lines[i++];
      const ms = line.ms ?? 3600;
      this.say(line.text ?? line, ms);
      setTimeout(step, ms + (line.gap ?? 240));
    };
    step();
  },

  clearSay() {
    sayChain++;
    clearTimeout(sayTimer);
    hideSubtitle();
  },

  /* ---------- 过场：对话框 / 立绘 / 点击推进 ---------- */
  parley: (lines, opts) => parley(lines, opts),
  advance: () => parleyAdvance(),
  isParleyActive: () => isParleyActive(),
  portrait: (name) => (name ? showPortrait(name) : hidePortrait()),
  hideParley: () => hideParley(),

  /** 进入过场：收掉背包 / 目标 / 出口，之后只认"点一下翻页" */
  beginCutscene() {
    document.body.classList.add('is-cutscene');
    refs.stage.dataset.cutscene = 'true';
    store.dispatch({ type: 'UI_PANEL', open: false });
  },
  endCutscene() {
    document.body.classList.remove('is-cutscene', 'is-monologue');
    delete refs.stage.dataset.cutscene;
  },

  /** 营帐外的风：一阵一阵地来，间隔随机，不是常驻底噪 */
  startWind() {
    if (windTimer) return;
    const again = () => {
      windTimer = setTimeout(() => {
        playWind();
        again();
      }, 6000 + Math.random() * 9000);
    };
    windTimer = setTimeout(() => {
      playWind();
      again();
    }, 900);
  },
  stopWind() {
    clearTimeout(windTimer);
    windTimer = null;
    audio.cutSfx('wind', { fade: 900 });
  },

  /**
   * 幕间黑场：黑下去 → 一行说明停留一会儿 → 换场 → 淡回画面。
   * 换场发生在黑得最实的时候，玩家看不到场景硬切。
   */
  blackout(text, { hold = 1900, fade = 900, after } = {}) {
    const box = refs.blackout;
    refs.blackoutText.textContent = text || '';
    box.hidden = false;
    void box.offsetWidth;              // 让 hidden 撤掉这一帧先生效，过渡才会跑
    box.classList.add('is-on');
    setTimeout(() => {
      after?.();                        // 换场：此时整屏还是黑的
      setTimeout(() => {
        box.classList.remove('is-on');  // 淡出，露出新场景
        setTimeout(() => {
          box.hidden = true;
          refs.blackoutText.textContent = '';
        }, fade);
      }, hold);
    }, fade);
  },

  bgm: audio.bgm,
  cutBgm: audio.cutBgm,

  /* ---------- 尾声 ---------- */
  playEpilogue() {
    this.clearSay();
    playEpilogue({
      // 只刷新当前页，保留平台播放页的签名查询串；回到标题页
      onRestart: () => { clearSave(); location.reload(); }
    });
  },

  /** 读完之后：收入线索、推进剧情 */
  afterRead(id) {
    const s = store.get();
    store.dispatch({ type: 'READ_DOC', id });
    const doc = docOf(id);
    if (doc && doc.clue) {
      this.acquire({ clues: [doc.clue] });
      // 刚读完的东西进线索栏，不该再打"新"点
      store.dispatch({ type: 'CLUE_SEEN', id: doc.clue });
    }
    if (id === 'kaya-diary' && !s.flags.diaryRead) {
      this.setFlag(FLAG.diaryRead);
    }
    if (id === 'kaya-diary') {
      this.done('q-check-clue');
    }
    // 内心独白：合上纸页之后才浮上来的那几句
    if (id === 'note-jet') setTimeout(() => this.monologue('note-jet'), 300);
    else if (id === 'kaya-diary' && s.flags.kayaDiaryEnd) setTimeout(() => this.monologue('kaya-diary'), 300);
  },

  /** 内心独白：用对白框说几句带括号的心里话，一辈子只响一次 */
  monologue(id) {
    const lines = MONOLOGUES[id];
    if (!lines || !lines.length) return;
    const flag = `mono-${id}`;
    const before = store.get();
    if (before.flags[flag]) return;
    // 独白会收起面板；记住独白前是否开着、停在哪个标签，结束后原样还回去
    const restorePanel = before.ui.panelOpen;
    const restoreTab = before.ui.tab;
    this.beginCutscene();
    // 独白期间放行提示条（CSS 只放开这个类），刚收进线索的提示不能吞掉
    document.body.classList.add('is-monologue');
    this.parley(lines.map((text) => ({ text })), {
      onDone: () => {
        document.body.classList.remove('is-monologue');
        this.setFlag(flag);   // 播完才记：中途退出还能再来一次
        this.endCutscene();
        if (restorePanel) {
          store.dispatch({ type: 'UI_TAB', tab: restoreTab });
          store.dispatch({ type: 'UI_PANEL', open: true });
        }
      }
    });
  },

  /** 关键词收录（黑话）：先只记下说法，去线索栏猜它指什么 */
  collectKeyword(word) {
    store.dispatch({ type: 'ADD_KEYWORD', word });
    audio.play('page-turn');
    this.acquire({
      clues: ['kw:' + word],
      note: SLANG_COPY.collected(word)
    });
  },

  /** 组合：查配方表（阶段二接入，目前只有兜底反馈） */
  combine(a, b) {
    const ok = tryRecipe(a, b);
    if (!ok) {
      toast('这两样东西凑不到一起。', 'warn');
      audio.play('denied', { volume: 0.6 });
    }
  },

  /**
   * 场景环境音：只留 BGM。烛火声不做常驻底噪，捏风箱时才响。
   * 尾声两段由 flags 接管：chantOn 起圣咏、curtain 收成静场（章末卡）。
   */
  /** 场景切换时只预取当前场景的小包，不在首屏一次拉全量 */
  prefetchScene(sceneId) {
    audio.prefetch(SCENE_AUDIO[sceneId] || []);
  },
  prefetchAudio(names) {
    audio.prefetch(names);
  },

  audioLoop(state) {
    audio.stopLoop();
    // 章末卡：一切声音收掉（圣咏是"戛然而止"，这里也硬停）
    if (state.flags.curtain) { audio.cutBgm(); return; }
    // 尾声圣咏走 ending 音效通道，在玩家点击时起播；这里不再占 BGM
    if (state.flags.chantOn) { audio.bgm(null); return; }
    // 杰特一进帐，BGM 就淡出退了；后面只剩风、石板和圣咏（本章不再恢复）
    if (state.flags.jettEntered) { audio.bgm(null); return; }
    // 标题页 / 开场独白期间先安静，等真正进入游戏再起
    if (titleOpen || introOpen) { audio.bgm(null); return; }
    audio.bgm(bgmPick, { volume: 0.11, fade: 2200 });
  }
};
// 尾声 / 档案要读 flags、放音效，装配时把上下文递进去
initEpilogue(ctx);
initArchive(ctx);

/** 配方表：a + b -> out，consume 里的道具会被消耗 */
const RECIPES = [
  {
    a: 'part-1', b: 'part-2',
    consume: ['part-1', 'part-2'],
    out: ['astrolabe'],
    msg: '两个零件咔嗒一声咬合，拼成了一台星盘。'
  },
  /* 阶段四：密信二 + 黑话对照表 → 求援信（对照表现在是道具） */
  {
    a: 'cipher-2', b: 'slang-table',
    clues: ['rescue-letter'],
    msg: '照着黑话对照表逐词换过去，这封信露出了真面目。你的线索多了一封求援信。'
  },
  /* 阶段五：缺的那只"能加热的容器"就是陶碗 */
  {
    a: 'alchemy-kit-partial', b: 'bowl',
    consume: ['alchemy-kit-partial', 'bowl'],
    out: ['alchemy-kit'],
    msg: '陶碗扣上火盆，石杵、收集瓶各归其位——凑成了一套完整的炼金家伙。'
  },
  /* 试金石划金币：石面留下一道条痕 */
  {
    a: 'gold-coin', b: 'touchstone',
    consume: ['touchstone'],
    out: ['touchstone-marked'],
    msg: '金币在试金石上划出一道暗金色的条痕，颜色有点发灰。'
  },
  /* 强水洗条痕：劣金现形，出口的前置条件之一 */
  {
    a: 'touchstone-marked', b: 'acid',
    consume: ['acid'],
    done: 'q-decrypt',
    flag: FLAG.goldVerified,
    msg: '强水淋上去，划痕冒了个泡就没了，石头本身却一点没动。这袋金币是劣货，甚至不是金币。'
  }
];
function tryRecipe(a, b) {
  // 石板彩蛋：强水会消耗；试金石只留划痕，不改变石头的状态
  const tabletAcid = (a === 'tablet' && b === 'acid') || (a === 'acid' && b === 'tablet');
  if (tabletAcid) {
    ctx.removeItem('acid');
    ctx.tabletProbe('Acid');
    audio.play('combine-ok', { volume: 0.4 });
    toast('强水滴在石板上，很快消失无迹。这块石板似乎一点变化也没有。', 'info', 4800);
    store.dispatch({ type: 'CLEAR_SLOTS' });
    return true;
  }
  const tabletStone = (a === 'tablet' && (b === 'touchstone' || b === 'touchstone-marked'))
    || (b === 'tablet' && (a === 'touchstone' || a === 'touchstone-marked'));
  if (tabletStone) {
    ctx.tabletProbe('Stone');
    audio.play('combine-ok', { volume: 0.4 });
    toast('你拿石板和试金石碰了下。试金石上留下长长的划痕，石板安然无恙。', 'info', 4800);
    store.dispatch({ type: 'CLEAR_SLOTS' });
    return true;
  }

  // 对照表不完整时不能硬译：先提示，不消耗任何东西
  const tablePair = (a === 'cipher-2' && b === 'slang-table')
    || (a === 'slang-table' && b === 'cipher-2');
  if (tablePair && !slangConfirmed(store.get())) {
    toast('黑话对照表还没通读，暂时译不动。', 'warn', 3800);
    audio.play('denied', { volume: 0.6 });
    return true;
  }
  const hit = RECIPES.find(r => (r.a === a && r.b === b) || (r.a === b && r.b === a));
  if (!hit) return false;
  (hit.consume || []).forEach(id => ctx.removeItem(id));
  ctx.acquire({ items: hit.out || [], clues: hit.clues || [], note: hit.msg || '成了。' });
  // 拼出星盘：早期的“尝试拼装”和杰特的“拼装星盘”都结束；
  // 如果杰特已经在等，直接接上“用星盘看看时辰”
  if ((hit.out || []).includes('astrolabe')) {
    ctx.done(QUEST.tryParts.id);
    ctx.done(QUEST.parts.id);
    if (ctx.flag(FLAG.awaitingAstrolabe)) ctx.quest(QUEST.time.id, QUEST.time.text);
  }
  if (hit.done) ctx.done(hit.done);
  if (hit.flag) ctx.setFlag(hit.flag);
  store.dispatch({ type: 'CLEAR_SLOTS' });
  audio.play('combine-ok');
  return true;
}

/* ---------- 任务目标 ---------- */
function renderQuest(state) {
  refs.questList.innerHTML = '';
  // 已完成的目标不再占位置，只留当前还在追的
  const active = state.quests.filter(q => !q.done);
  active.forEach(q => {
    const li = document.createElement('li');
    li.textContent = q.text;
    refs.questList.appendChild(li);
  });
  refs.quest.hidden = active.length === 0;
  // 当前目标常驻展开，不再自动收起；点标题仍可手动折起来
  if (active.length) refs.quest.dataset.open = 'true';
}
function flashQuest() {
  refs.quest.classList.remove('is-new');
  void refs.quest.offsetWidth;
  refs.quest.classList.add('is-new');
  refs.quest.dataset.open = 'true';
}
refs.questHead.addEventListener('click', () => {
  refs.quest.dataset.open = refs.quest.dataset.open === 'true' ? 'false' : 'true';
});

/* ---------- 视图装配 ---------- */
initToast(refs.toastWrap);
initAchievementToast(refs.trophyWrap);
initScene(refs, ctx);
initPanel({ panel: refs.panel, grid: refs.grid, tabs: refs.tabs, slots: refs.slots, btnClear: refs.btnClear, btnCombine: refs.btnCombine, hint: refs.hint, info: refs.itemInfo }, ctx);
initModal({ modal: refs.modal, mask: refs.mask, panel: refs.modalPanel }, ctx);
initAstrolabe(ctx);

/** 每次状态变化后局部刷新 */
function renderAll(state) {
  renderScene(state);
  renderPanel(state);
  renderQuest(state);
  refs.saved.classList.remove('show');
}

store.subscribe((state) => {
  renderAll(state);
  saveSoon(state, () => {
    refs.saved.classList.add('show');
    setTimeout(() => refs.saved.classList.remove('show'), 900);
  });
});

// 关页面 / 切后台：把防抖窗口里还没写的那一步补上
window.addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSave();
});

/* ---------- 常驻栏 ---------- */
refs.dock.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  audio.unlockAudio();
  const open = btn.dataset.open;
  if (open) {
    const s = store.get();
    const isOpen = s.ui.panelOpen && s.ui.tab === open;
    store.dispatch({ type: 'UI_TAB', tab: open });
    store.dispatch({ type: 'UI_PANEL', open: !isOpen });
    audio.play('ui-click', { volume: 0.5 });
    return;
  }
  if (btn === refs.btnLook) {
    flashHotspots();
    audio.play('ui-click', { volume: 0.4 });
  }
  if (btn === refs.btnSfx) {
    const on = audio.toggleSfx();
    syncAudioUI();
    if (on) audio.play('ui-click', { volume: 0.5 });
    toast(on ? '音效已开启' : '音效已关闭', 'info', 1400);
    return;
  }
  if (btn === refs.btnBgm) {
    const on = audio.toggleBgm();
    syncAudioUI();
    toast(on ? '音乐已开启' : '音乐已关闭', 'info', 1400);
    return;
  }
  if (btn === refs.btnMenu) {
    audio.play('ui-click', { volume: 0.5 });
    setMenuOpen(refs.menu.hidden);
  }
});

/* ---------- 音频开关：按钮与菜单的双向同步 ---------- */
function syncAudioUI() {
  const sfx = audio.isSfxOn();
  const music = audio.isBgmOn();
  [[refs.btnSfx, sfx], [refs.btnBgm, music]].forEach(([btn, on]) => {
    btn.dataset.on = on ? '1' : '0';
    btn.setAttribute('aria-pressed', String(on));
  });
  const row = (el, on) => {
    const b = el.querySelector('b');
    b.dataset.on = on ? '1' : '0';
    b.textContent = on ? '开' : '关';
  };
  row(refs.menuSfx, sfx);
  row(refs.menuBgm, music);
}

/* ---------- 系统菜单 ---------- */
function setMenuOpen(open) {
  refs.menu.hidden = !open;
  refs.btnMenu.setAttribute('aria-expanded', String(open));
}
refs.menu.addEventListener('click', (e) => {
  const row = e.target.closest('button');
  if (!row) return;
  if (row === refs.menuSfx) {
    audio.toggleSfx();
    syncAudioUI();
    audio.play('ui-click', { volume: 0.5 });
  } else if (row === refs.menuBgm) {
    audio.toggleBgm();
    syncAudioUI();
    audio.play('ui-click', { volume: 0.5 });
  }
});
refs.topArchive.addEventListener('click', () => {
  audio.play('ui-click', { volume: 0.5 });
  openArchive('endings');
});
document.addEventListener('pointerdown', (e) => {
  if (refs.menu.hidden) return;
  if (e.target.closest('#menu, #btn-menu')) return;
  setMenuOpen(false);
});

/* 重新开始：两次点击确认，避免误清存档 */
/** 清档重开：刷新整页拿一份干净状态，但跳过标题页直接进开场 */
function restartGame() {
  clearSave();
  // 只动 hash：保留平台播放页的查询串和签名，hash 不参与服务端校验
  try {
    history.replaceState(null, '', '#autostart');
  } catch {
    location.hash = 'autostart';
  }
  location.reload();
}
let restartArmed = false;
let restartTimer = null;
function disarmRestart() {
  restartArmed = false;
  clearTimeout(restartTimer);
  refs.menuRestart.classList.remove('is-confirm');
  refs.menuRestart.querySelector('span').textContent = '重新开始';
}
refs.menuRestart.addEventListener('click', () => {
  if (!restartArmed) {
    restartArmed = true;
    refs.menuRestart.classList.add('is-confirm');
    refs.menuRestart.querySelector('span').textContent = '再点一次，清空存档';
    restartTimer = setTimeout(disarmRestart, 3200);
    return;
  }
  restartGame();
});

// 抽屉收起
$('panel-close').addEventListener('click', () => store.dispatch({ type: 'UI_PANEL', open: false }));
// 取消选中：只通过手持条上的 × 主动取消；点场景空白处不再清空
$('held-cancel').addEventListener('click', () => { store.dispatch({ type: 'CLEAR_SELECT' }); audio.play('ui-hover', { volume: 0.4 }); });

/* 结局层的「回到过去」：看完广告，再清掉打字机 / 铃声，把控制权交回场景 */
refs.badendBack.addEventListener('click', async () => {
  if (refs.badend.hidden || refs.badendBack.disabled) return;
  const btn = refs.badendBack;
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = '广告播放中…';
  const ad = await requestRewardAd();
  btn.disabled = false;
  btn.textContent = label;
  if (!ad.ok) { toast(ad.text, 'info'); return; }
  lockLandscape();

  clearTimeout(endingTypeTimer);
  clearTimeout(endingSoundTimer);
  endingSkip = null;
  audio.cutSfx('ending', { fade: 200 });
  refs.badend.classList.remove('is-on');
  setTimeout(() => { refs.badend.hidden = true; }, 560);
  const back = badEndReturn;
  const hadWind = endingHadWind;
  badEndReturn = null;
  endingHadWind = false;
  if (back) setTimeout(back, 480);
  if (hadWind) setTimeout(() => ctx.startWind(), 560);
});

/* 首次通关后，结局页可以翻图鉴；点空白处补完打字机 */
refs.badendGallery.addEventListener('click', () => ctx.openArchive('endings'));
refs.badend.addEventListener('click', (e) => {
  if (e.target.closest('button')) return;
  if (endingSkip) endingSkip();
});

/* ---------- 键盘 ---------- */
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (isArchiveOpen()) closeArchive();
    else if (isModalOpen()) closeModal();
    else if (!refs.menu.hidden) setMenuOpen(false);
    else if (store.get().ui.panelOpen) store.dispatch({ type: 'UI_PANEL', open: false });
  }
});

/* ---------- 首次解锁音频 ---------- */
window.addEventListener('pointerdown', () => {
  audio.unlockAudio();
  // 浏览器在用户手势前会拒绝播放，解锁后补一次，让 BGM 真正响起来
  // 炼金台会自己收掉烛火底噪，别在这里又拉起来
  setTimeout(() => {
    const inAlchemy = refs.modal.dataset.open === 'true'
      && refs.modalPanel.dataset.kind === 'alchemy';
    if (!inAlchemy) ctx.audioLoop(store.get());
  }, 120);
}, { once: true });

/* ---------- 开发者辅助 ---------- */
if (params.get('edit') === '1') {
  refs.scene.addEventListener('click', (e) => {
    const r = refs.scene.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width * 100).toFixed(1);
    const y = ((e.clientY - r.top) / r.height * 100).toFixed(1);
    console.log(`{ x: ${x}, y: ${y} }`);
    toast(`x: ${x}  y: ${y}`, 'info', 4000);
  });
}

/* ---------- 启动 ---------- */
const prologue = initPrologue({ root: refs.prologue, lines: refs.prologueLines, skip: refs.prologueSkip });

initParley(refs.stage);

// 过场推进：点画面任意处 / 空格 / 回车
refs.stage.addEventListener('pointerup', (e) => {
  if (!isParleyActive()) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  parleyAdvance();
});
window.addEventListener('keydown', (e) => {
  if (!isParleyActive()) return;
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    parleyAdvance();
  }
});

syncAudioUI();
renderAll(store.get());
ctx.prefetchScene(store.get().scene);
// 旧档直接续玩时，提前给夜课/尾声补上圣咏
if (saved && (saved.flags?.timeRead || saved.flags?.jettEntered || saved.flags?.communionStarted)) {
  audio.prefetch(['chant']);
}
// 旧存档如果 7 个结局已经齐了，静默补上「平行时空」
if (ENDING_ORDER.every(hasEnding) && !hasAchievement('all-endings')) {
  metaUnlockAchievement('all-endings');
}
ctx.refreshMetaUI();

/* ---------- 标题页 / 开场闪回 ---------- */
const flashback = initFlashback({
  root: $('flashback'),
  stage: $('flash-stage'),
  line: $('flash-line'),
  hint: $('flash-hint'),
  skip: $('flash-skip')
}, { preloadAudio: !saved });

const hideOpeningVeil = (instant = false) => {
  const veil = refs.openingVeil;
  if (!veil) return;
  veil.classList.add('is-off');
  if (instant) veil.hidden = true;
  else setTimeout(() => { veil.hidden = true; }, 720);
};

// 新游戏走标题 → 闪回 → 独白，期间用黑幕盖住内帐；读档/跳关直接揭开
if (jumped || saved) hideOpeningVeil(true);

let restPrefetchScheduled = false;
function scheduleRestPrefetch() {
  if (restPrefetchScheduled) return;
  restPrefetchScheduled = true;
  const conn = navigator.connection;
  if (conn?.saveData || /(^|-)2g/.test(conn?.effectiveType || '')) return;
  const run = () => audio.prefetch(REST_AUDIO);
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 12000 });
  else setTimeout(run, 8000);
}

const playPrologue = () => {
  prologue.play(PROLOGUE_LINES, () => {
    introOpen = false;
    hideOpeningVeil();            // 独白退场后才揭开内帐
    // 内帐露出时预热第一幕立绘和后面的圣咏，别等峰值才下载
    const jet = new Image();
    jet.src = 'assets/portrait/v1/jet.webp';
    audio.prefetch(['chant']);
    ctx.audioLoop(store.get());   // 内帐露出后再起 BGM
    ctx.quest('q-wake', '身上没有一点力气……先想办法恢复吧');
  });
};

const startGame = () => {
  titleOpen = false;
  introOpen = true;
  // BGM 在标题页已开始 fetch；这里保留兜底，并预取内帐
  audio.prefetch([bgmPick]);
  ctx.prefetchScene(store.get().scene);
  scheduleRestPrefetch();
  // 回归/调试用：跳过 40 秒闪回，直接进新独白
  if (params.get('skipflash') === '1') playPrologue();
  else flashback.play(playPrologue);
};

/** 旧档 / 刷新后：按星盘进度补齐或收掉相关任务 */
function syncAstrolabeQuests() {
  const s = store.get();
  const items = s.items || [];
  const both = items.includes('part-1') && items.includes('part-2');
  if (s.flags.timeRead) {
    ctx.done(QUEST.time.id);
    ctx.done(QUEST.parts.id);
    ctx.done(QUEST.tryParts.id);
    return;
  }
  if (s.flags.awaitingAstrolabe) {
    ctx.done(QUEST.tryParts.id);
    ctx.done(QUEST.time.id);
    if (items.includes('astrolabe')) {
      ctx.done(QUEST.parts.id);
      ctx.quest(QUEST.time.id, QUEST.time.text);
    } else {
      const q = both ? QUEST.partsBoth : QUEST.parts;
      ctx.quest(q.id, q.text);
    }
    return;
  }
  // 还没到杰特问星盘：清掉旧版本可能留下的正式任务，只保留早期尝试
  ctx.done(QUEST.time.id);
  ctx.done(QUEST.parts.id);
  if (both && !items.includes('astrolabe')) {
    ctx.quest(QUEST.tryParts.id, QUEST.tryParts.text);
  }
}

const continueGame = () => {
  titleOpen = false;
  audio.prefetch([bgmPick]);
  ctx.prefetchScene(store.get().scene);
  scheduleRestPrefetch();
  ctx.audioLoop(store.get());
  const s = store.get();
  syncAstrolabeQuests();
  if (s.flags.communionStarted) {
    setTimeout(() => ctx.playEpilogue(), 300);
  } else if (s.scene === 'outside' && !s.flags.communionStarted) {
    setTimeout(() => ctx.enterCommune(), 300);
  } else if (s.flags.timeRead && !s.flags.jettLeft) {
    // 星盘读完、夜课没说完就退出：回来时把杰特补上，否则 jettLeft 永远置不上，出口变死键
    setTimeout(() => {
      ctx.beginCutscene();
      resumeAfterAstrolabe(ctx);
    }, 320);
  }
};

initTitle({
  root: $('title'),
  start: $('title-start'),
  continue: $('title-continue'),
  newGame: $('title-new'),
  archive: $('title-archive'),
  settings: $('title-settings'),
  settingsPanel: $('title-settings-panel'),
  settingsClose: $('title-settings-close'),
  sfx: $('title-sfx'),
  bgm: $('title-bgm'),
  confirm: $('title-confirm'),
  confirmYes: $('title-confirm-yes'),
  confirmNo: $('title-confirm-no')
}, {
  onStart: () => { lockLandscape(); startGame(); },
  onContinue: () => { lockLandscape(); continueGame(); },
  onNew: () => { lockLandscape(); restartGame(); },
  onArchive: () => openArchive('endings')
});

// 跳关（?dev=）优先，不经过标题页
if (!jumped) {
  if (autostart) {
    if (params.get('autostart') === '1') {
      // 手动链接的 ?autostart=1：清掉参数，免得刷新时又跳过一次标题页
      params.delete('autostart');
      const qs = params.toString();
      history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : ''));
    } else {
      // 游戏自己重开：只清 hash，原样保留平台播放页的查询串（含签名）
      history.replaceState(null, '', location.pathname + location.search);
    }
    if (saved) continueGame();
    else startGame();
  } else {
    showTitle({ hasSave: !!saved, firstEnding: firstEndingDone() });
  }
}

// 只有跳关（无标题页）才在这里接着播放尾声 / 重演营门外
if (jumped) {
  scheduleRestPrefetch();
  if (store.get().flags.communionStarted) {
    setTimeout(() => ctx.playEpilogue(), 700);
  } else if (store.get().scene === 'outside' && !store.get().flags.communionStarted) {
    setTimeout(() => ctx.enterCommune(), 600);
  }
}
if (jumped) {
  const mode = String(params.get('dev') || '').toLowerCase();
  const tips = {
    lock: '跳关：外帐已点灯，保险箱还锁着。点右边那口箱子直接进去。',
    gate: '跳关：验金已过，站在外帐门口。点右侧「走出营帐」直接进第一幕。',
    tent: '跳关：站在外帐门口。点右侧「走出营帐」补演第一幕（杰特进帐）。',
    outside: '跳关：星盘已完成，落在营门外。过场会自动演到圣餐礼。',
    ending: '跳关：圣餐礼已开始，直接看尾声。'
  };
  toast(tips[mode] || '跳关：前置都已完成，只剩验金币。道具栏里备好了完整的炼金套装，点「使用」开炉。', 'info', 6400);
}
