/**
 * 浏览器“布局视口”和“可视视口”不一致时的兜底。
 *
 * 手机浏览器开侧栏 / 桌面模式 / 顶部工具栏时：
 *   innerWidth/innerHeight 可能是 1080×607，
 *   真正能看到的 visualViewport 却只有 894×503（还带 offsetTop）。
 * 此时 16:9 舞台的顶部和右侧会被浏览器 UI 盖住，任务目标、档案、关闭按钮
 * 正好在顶部。这里把整个 body 等比缩放并平移到可视区域内，所有 fixed 层
 * （标题、独白、闪回、弹窗）会一起跟着走。
 *
 * 普通桌面 / 满屏手机 visualViewport 与布局视口一致，不会加 transform。
 */

const THRESHOLD = 2;
let raf = 0;
let testViewport = null;

function layoutSize() {
  const root = document.documentElement;
  return {
    w: root.clientWidth || window.innerWidth,
    h: root.clientHeight || window.innerHeight
  };
}

function currentViewport() {
  return testViewport || window.visualViewport || null;
}

function clearFit() {
  document.body.style.transform = '';
  document.body.style.transformOrigin = '';
}

function applyFit() {
  const body = document.body;
  const vv = currentViewport();
  if (!body || !vv) {
    clearFit();
    return;
  }

  const { w: lw, h: lh } = layoutSize();
  if (!lw || !lh) return;

  // 只在“右侧工具栏 / 顶部工具栏偏移”这类明显不一致时接管；
  // 普通手机仅地址栏高度变化时仍走现有 100dvh。
  const mismatch = vv.width < lw - THRESHOLD
    || vv.offsetLeft > THRESHOLD
    || vv.offsetTop > THRESHOLD;
  if (!mismatch) {
    clearFit();
    return;
  }

  const scale = Math.min(vv.width / lw, vv.height / lh, 1);
  if (scale >= 0.999) {
    clearFit();
    return;
  }

  const sw = lw * scale;
  const sh = lh * scale;
  const x = vv.offsetLeft + (vv.width - sw) / 2;
  const y = vv.offsetTop + (vv.height - sh) / 2;

  body.style.transformOrigin = 'top left';
  body.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
}

function schedule() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    applyFit();
  });
}

export function initViewportFit() {
  applyFit();

  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
  }
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);

  // 仅测试用：直接注入一组可视视口尺寸，验证固定层是否跟着 body 一起变换。
  if (window.__CHALICE_TEST__) {
    window.__setViewportForTest = (v) => {
      testViewport = v;
      applyFit();
    };
    window.__resetViewportForTest = () => {
      testViewport = null;
      applyFit();
    };
  }
}
