/** 主场景视图：底图切换、光点渲染、边缘切换按钮 */
import { sceneOf } from '../data/scenes.js';
import { itemOf, iconOf } from '../data/items.js';
import { clueView, clueIcon } from '../data/clues.js';

let bg, hotspotsEl, sceneEl, edgeL, edgeR, held, heldIcon, heldName, ctx;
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
  ctx = context;
}

/** 渲染整个场景（幂等，可反复调用） */
export function renderScene(state) {
  const scene = sceneOf(state.scene);

  // 场景切换：先淡出再换图
  if (curScene !== state.scene) {
    const first = curScene === null;
    curScene = state.scene;
    if (first) {
      bg.src = scene.bg;
    } else {
      sceneEl.classList.add('is-fading');
      setTimeout(() => {
        bg.src = scene.bg;
        sceneEl.classList.remove('is-fading');
      }, 260);
    }
  }

  // 场景标记 + 灯光状态
  sceneEl.dataset.scene = state.scene;
  sceneEl.classList.toggle('is-lit', !!scene.lit(state));
  ctx.audioLoop(state);

  renderHotspots(state, scene);
  renderEdges(state, scene);
  renderHeld(state);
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
    node.dataset.tone = h.tone || 'prop';
    node.querySelector('.hotspot__label').textContent = h.label;
    node.setAttribute('aria-label', h.label);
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
    btn.querySelector('span').textContent = cfg.label;
    btn.onclick = () => cfg.onClick(ctx);
  };
  bind(edgeL, scene.edge && scene.edge.left, 'left');
  bind(edgeR, scene.edge && scene.edge.right, 'right');
}

function renderHeld(state) {
  if (!state.selected) { held.hidden = true; return; }
  held.hidden = false;
  // 选中的可能是道具，也可能是能放进槽位的线索
  if (state.items.includes(state.selected)) {
    const it = itemOf(state.selected);
    heldIcon.innerHTML = iconOf(it.icon);
    heldName.textContent = it.name;
  } else {
    const clue = clueView(state.selected, state);
    heldIcon.innerHTML = clueIcon(clue.icon);
    heldName.textContent = clue.name;
  }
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
