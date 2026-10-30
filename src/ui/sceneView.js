/** 主场景视图：底图切换、光点渲染、边缘切换按钮 */
import { sceneOf } from '../data/scenes.js';
import { itemOf, itemName, iconOf } from '../data/items.js';

let bg, hotspotsEl, sceneEl, edgeL, edgeR, held, heldIcon, heldName, woundEl, ctx;
let curScene = null;

export function initScene(refs, context) {
  bg = refs.bg;
  sceneEl = refs.scene;
  hotspotsEl = refs.hotspots;
  edgeL = refs.edgeLeft;
  edgeR = refs.edgeRight;
  held = refs.held;
  heldIcon = refs.heldIcon;
  heldName = refs.heldName;
  woundEl = refs.wound;
  ctx = context;
}

/** 渲染整个场景（幂等，可反复调用） */
export function renderScene(state) {
  const scene = sceneOf(state.scene);

  // 场景切换：先淡出再换图；WebP 加载失败时退回原 JPG
  if (curScene !== state.scene) {
    const first = curScene === null;
    curScene = state.scene;
    if (first) {
      setBg(scene);
    } else {
      sceneEl.classList.add('is-fading');
      setTimeout(() => {
        setBg(scene);
        sceneEl.classList.remove('is-fading');
      }, 260);
    }
  }

  // 场景标记 + 灯光状态
  sceneEl.dataset.scene = state.scene;
  sceneEl.classList.toggle('is-lit', !!scene.lit(state));
  // 内帐醒来后的伤口红边：喝药汤（soupDrunk）后淡出
  if (woundEl) {
    woundEl.classList.toggle('is-on', state.scene === 'inner' && !state.flags.soupDrunk);
  }
  ctx.audioLoop(state);

  renderHotspots(state, scene);
  renderEdges(state, scene);
  renderHeld(state);
}

function setBg(scene) {
  bg.onerror = () => {
    if (!scene.bgFallback) return;
    bg.onerror = null;
    bg.src = scene.bgFallback;
  };
  bg.src = scene.bg;
}

function renderHotspots(state, scene) {
  const list = scene.hotspots.filter(h => (h.when ? h.when(state) : true));
  // 用 id 复用节点，避免重排打断呼吸动画
  const existing = new Map([...hotspotsEl.children].map(n => [n.dataset.id, n]));
  list.forEach(h => {
    let node = existing.get(h.id);
    if (!node) {
      node = document.createElement('button');
      node.className = 'hotspot';
      node.dataset.id = h.id;
      node.innerHTML = '<span class="hotspot__dot"></span><span class="hotspot__label"></span>';
      node.addEventListener('click', (e) => {
        e.stopPropagation();
        // 纯道具物件：没拿东西时直接从场景打开道具选择器，不再要求先开背包
        if (!ctx.state.selected && h.itemMode !== 'choice' && typeof h.onItem === 'function') {
          ctx.openItemPicker(h);
          return;
        }
        const before = ctx.state.selected;
        h.onClick(ctx);
        // 选中的道具若没被消耗、也没被用出去，就自动取消选中（无效交互）
        if (before && ctx.state.selected === before) ctx.dispatch({ type: 'CLEAR_SELECT' });
      });
      hotspotsEl.appendChild(node);
    }
    existing.delete(h.id);
    node.style.left = h.x + '%';
    node.style.top = h.y + '%';
    // 名字 / 色调都可能随剧情改口（例如包裹在知道失主前叫「不知何人的包裹」）
    const label = typeof h.label === 'function' ? h.label(state) : h.label;
    const tone = typeof h.tone === 'function' ? h.tone(state) : h.tone;
    node.dataset.tone = tone || 'prop';
    node.querySelector('.hotspot__label').textContent = label;
    node.setAttribute('aria-label', label);
  });
  // 移除本场景不再需要的节点
  existing.forEach(n => n.remove());
}

function renderEdges(state, scene) {
  const bind = (btn, cfg, side) => {
    // when 让出口能随剧情收起来（例如圣餐礼开始后就回不去营帐了）
    if (!cfg || (cfg.when && !cfg.when(state))) { btn.hidden = true; return; }
    btn.hidden = false;
    btn.dataset.side = side;
    btn.querySelector('span').textContent = typeof cfg.label === 'function' ? cfg.label(state) : cfg.label;
    btn.onclick = () => cfg.onClick(ctx);
  };
  bind(edgeL, scene.edge && scene.edge.left, 'left');
  bind(edgeR, scene.edge && scene.edge.right, 'right');
}

function renderHeld(state) {
  // 只有道具会被"拿在手里"；线索只读
  if (!state.selected || !state.items.includes(state.selected)) { held.hidden = true; return; }
  const it = itemOf(state.selected);
  held.hidden = false;
  heldIcon.innerHTML = iconOf(it.icon);
  heldName.textContent = itemName(state.selected, state);
}

/** 观察四周：让所有未触发光点爆闪 */
export function flashHotspots() {
  [...hotspotsEl.children].forEach((n, i) => {
    setTimeout(() => {
      n.classList.remove('is-flash');
      void n.offsetWidth;
      n.classList.add('is-flash');
      setTimeout(() => n.classList.remove('is-flash'), 2600);
    }, i * 60);
  });
}
