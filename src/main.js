/**
 * 入口：装配状态机、视图与交互上下文
 * 上下文 ctx 是"内容层（data/scenes.js）"与"引擎层"之间的唯一接口，
 * 剧本只调用 ctx 的方法，不直接触碰 DOM。
 */
import { createStore, createInitialState } from './core/state.js';
import { loadState, saveSoon, clearSave } from './core/save.js';
import { applyDevJump } from './core/devJump.js';
import * as audio from './core/audio.js';
import { initScene, renderScene, flashHotspots } from './ui/sceneView.js';
import { initPanel, renderPanel } from './ui/panel.js';
import { initModal, openDoc, openShot, openClue, openInspect, openSlangQuiz, openLock, openAlchemy, closeModal, isModalOpen } from './ui/modal.js';
import { initToast, toast } from './ui/toast.js';
import { initPrologue } from './ui/prologue.js';
import { clueView } from './data/clues.js';
import { SLANG_COPY } from './data/slang.js';
import { docOf } from './data/docs.js';
import { PROLOGUE_LINES } from './data/prologue.js';

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const refs = {
  scene: $('scene'), bg: $('scene-bg'), hotspots: $('hotspots'),
  edgeLeft: $('edge-left'), edgeRight: $('edge-right'),
  held: $('held'), heldIcon: $('held-icon'), heldName: $('held-name'),
  panel: $('panel'), grid: $('grid'), hint: $('panel-hint'), itemInfo: $('item-info'),
  tabs: [...document.querySelectorAll('.tab')],
  slots: [...document.querySelectorAll('.slot')],
  btnClear: $('btn-clear'), btnCombine: $('btn-combine'),
  modal: $('modal'), mask: $('modal-mask'), modalPanel: $('modal-panel'),
  quest: $('quest'), questList: $('quest-list'), questHead: $('quest-head'),
  toastWrap: $('toast-wrap'), saved: $('saved'),
  prologue: $('prologue'), prologueLines: $('prologue-lines'), prologueSkip: $('prologue-skip'),
  dock: $('dock'), btnLook: $('btn-look'),
  btnSfx: $('btn-sfx'), btnBgm: $('btn-bgm'), btnMenu: $('btn-menu'),
  menu: $('menu'), menuSfx: $('menu-sfx'), menuBgm: $('menu-bgm'), menuRestart: $('menu-restart')
};

/* ---------- 状态 ---------- */
const params = new URLSearchParams(location.search);
if (params.get('reset') === '1') clearSave();
const saved = loadState();
// ?dev=alchemy：跳过前置剧情，直接把炼金台摆到面前
const jumped = applyDevJump(params.get('dev'));
const store = createStore(jumped || saved || createInitialState());
const isNewGame = !saved && !jumped;

/* ---------- 交互上下文 ---------- */
let savedTimer = null;
const ctx = {
  get state() { return store.get(); },
  dispatch: (a) => store.dispatch(a),
  play: audio.play,
  cutSfx: audio.cutSfx,
  loop: audio.loop,
  stopLoop: audio.stopLoop,
  muteScene: audio.setSceneMuted,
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
  giveItems: (ids) => ids.forEach(id => store.dispatch({ type: 'ADD_ITEM', id })),
  removeItem: (id) => store.dispatch({ type: 'REMOVE_ITEM', id }),
  addClues: (ids) => ids.forEach(id => store.dispatch({ type: 'ADD_CLUE', id })),

  openDoc: (id) => openDoc(id),
  openShot: (src, cap) => openShot(src, cap),
  openClue: (id) => openClue(id),
  openSlangQuiz: (word) => openSlangQuiz(word),
  openInspect: (config) => openInspect(config),
  openLock: (config) => openLock(config),
  openAlchemy: (config) => openAlchemy(config),

  /** 把一件东西直接放进工作台的空槽位（线索详情里的「放入工作台」） */
  toSlot(id) {
    const s = store.get();
    const index = s.slots[0] ? (s.slots[1] ? 0 : 1) : 0;
    store.dispatch({ type: 'SET_SLOT', index, id });
    store.dispatch({ type: 'UI_PANEL', open: true });
    audio.play('lock-rod', { volume: 0.5 });
    toast(`已放进工作台槽位 ${index === 0 ? 'A' : 'B'}。`, 'info', 2600);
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
    audio.play('doc-open', { volume: 0.45 });
    if (sceneId === 'outer') {
      this.quest('q-search', '探索营帐。');
    }
  },

  /** 读完之后：收入线索、推进剧情 */
  afterRead(id) {
    const s = store.get();
    store.dispatch({ type: 'READ_DOC', id });
    const doc = docOf(id);
    if (doc && doc.clue && !s.clues.includes(doc.clue)) {
      store.dispatch({ type: 'ADD_CLUE', id: doc.clue });
      toast(`已收入线索：${clueView(doc.clue, store.get()).name}`);
      audio.play('combine-ok', { volume: 0.35 });
    }
    if (id === 'kaya-diary' && !s.flags.diaryRead) {
      this.setFlag('diaryRead');
      this.done('q-diary');
      this.quest('q-candle', '点一根蜡烛，准备去外面看看。');
    }
  },

  /** 关键词收录（黑话）：先只记下说法，去线索栏猜它指什么 */
  collectKeyword(word) {
    store.dispatch({ type: 'ADD_KEYWORD', word });
    store.dispatch({ type: 'ADD_CLUE', id: 'kw:' + word });
    audio.play('page-turn');
    toast(SLANG_COPY.collected(word), 'info', 3200);
  },

  /** 组合：查配方表（阶段二接入，目前只有兜底反馈） */
  combine(a, b) {
    const ok = tryRecipe(a, b);
    if (!ok) {
      toast('这两样东西凑不到一起。', 'warn');
      audio.play('denied', { volume: 0.6 });
    }
  },

  /** 场景环境音：只留 BGM。烛火声不做常驻底噪，捏风箱时才响 */
  audioLoop(state) {
    audio.stopLoop();
    // 尾声（营门外）以后换成圣咏，这里先把分支留好
    audio.bgm(state.scene === 'outside' ? 'chant' : 'bgm-explore', { volume: 0.14 });
  }
};

/** 配方表：a + b -> out，consume 里的道具会被消耗 */
const RECIPES = [
  {
    a: 'part-1', b: 'part-2',
    consume: ['part-1', 'part-2'],
    out: ['astrolabe'],
    done: 'q-parts',
    msg: '两个零件咔嗒一声咬合，拼成了一台星盘。'
  },
  /* 阶段四：密信二 + 黑话对照表 → 求援信（线索也能放进槽位） */
  {
    a: 'cipher-2', b: 'slang-table',
    clues: ['rescue-letter'],
    msg: '照着黑话对照表逐词换过去，这封信露出了真面目。'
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
  /* 强水洗条痕：劣金现形 */
  {
    a: 'touchstone-marked', b: 'acid',
    consume: ['acid'],
    done: 'q-decrypt',
    msg: '强水淋上去，划痕冒了个泡就没了，石头本身却一点没动。这袋金币是劣货，甚至不是金币。'
  }
];
function tryRecipe(a, b) {
  const hit = RECIPES.find(r => (r.a === a && r.b === b) || (r.a === b && r.b === a));
  if (!hit) return false;
  (hit.consume || []).forEach(id => ctx.removeItem(id));
  (hit.out || []).forEach(id => store.dispatch({ type: 'ADD_ITEM', id }));
  (hit.clues || []).forEach(id => store.dispatch({ type: 'ADD_CLUE', id }));
  if (hit.done) ctx.done(hit.done);
  store.dispatch({ type: 'CLEAR_SLOTS' });
  audio.play('combine-ok');
  toast(hit.msg || '成了。');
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
initScene(refs, ctx);
initPanel({ panel: refs.panel, grid: refs.grid, tabs: refs.tabs, slots: refs.slots, btnClear: refs.btnClear, btnCombine: refs.btnCombine, hint: refs.hint, info: refs.itemInfo }, ctx);
initModal({ modal: refs.modal, mask: refs.mask, panel: refs.modalPanel }, ctx);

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
document.addEventListener('pointerdown', (e) => {
  if (refs.menu.hidden) return;
  if (e.target.closest('#menu, #btn-menu')) return;
  setMenuOpen(false);
});

/* 重新开始：两次点击确认，避免误清存档 */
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
  clearSave();
  location.replace(location.pathname);
});

// 抽屉收起
$('panel-close').addEventListener('click', () => store.dispatch({ type: 'UI_PANEL', open: false }));
// 取消选中
$('held-cancel').addEventListener('click', () => { store.dispatch({ type: 'CLEAR_SELECT' }); audio.play('ui-hover', { volume: 0.4 }); });
// 点击主场景空白处取消选中
refs.scene.addEventListener('click', (e) => {
  if (e.target.closest('.hotspot, .scene__edge, .dock, .panel, .held, .quest')) return;
  if (store.get().selected) store.dispatch({ type: 'CLEAR_SELECT' });
});

/* ---------- 键盘 ---------- */
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (isModalOpen()) closeModal();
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

syncAudioUI();
renderAll(store.get());
if (isNewGame) {
  prologue.play(PROLOGUE_LINES, () => {
    ctx.quest('q-wake', '身上没有一点力气……先想办法恢复吧');
  });
}
if (jumped) {
  toast('跳关：前置都已完成，只剩验金币。道具栏里备好了完整的炼金套装，点「使用」开炉。', 'info', 6400);
}
