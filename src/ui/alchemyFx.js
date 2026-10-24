/**
 * 炼金台的粒子层（一层 canvas，盖在器物之上、收集罩之下）
 * 只负责"看起来像"的部分：白雾、火星、火光。
 * 交互、命中与状态仍在 alchemy.js 的 DOM 上，这里只读不写。
 *
 * 用法：createFx(canvas) -> { resize(w,h), draw(dt, view), destroy() }
 * view = { mists, fire:{x,y}, bowl:{x,y}, blow:0~1, lit:bool, hot:bool }
 * 坐标是舞台（stage）内的 CSS 像素，和 alchemy.js 里 posIn() 的结果一致。
 */

const TAU = Math.PI * 2;

/** 系统开了"减少动态效果"就少撒粒子、不飞火星 */
const CALM = typeof matchMedia === 'function'
  && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 预渲染一张软圆，避免每帧 createRadialGradient */
function softSprite(size, inner, mid) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const r = size / 2;
  const grd = g.createRadialGradient(r, r, 0, r, r, r);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.42, mid);
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return c;
}

export function createFx(canvas) {
  const g = canvas.getContext('2d');
  if (!g) return { resize() {}, draw() {}, destroy() {} };

  let w = 1;
  let h = 1;
  let puff = null;
  let dead = false;
  const sparks = [];

  function resize(width, height) {
    if (!width || !height) return;
    w = width;
    h = height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!puff) puff = softSprite(64, 'rgba(255,255,255,.96)', 'rgba(236,246,240,.5)');
  }

  /* ---------------- 白雾 ---------------- */
  function drawMist(m) {
    const fade = m.trapped ? Math.max(0, 1 - m.trapped / 520) : Math.max(0, 1 - m.age / m.life);
    if (fade <= 0.02) return;

    const grow = m.trapped ? 0.95 : 0.86 + (m.age / m.life) * 0.6;
    const r = 24 * grow;
    const a = Math.min(1, fade * 1.2) * 0.34;
    const pull = m.trapped ? 0.42 : 1;

    // 九团大小不一的软块散开叠在一起：边缘碎、中心实，才像雾而不像气泡
    const bits = CALM ? 4 : 9;
    for (let i = 0; i < bits; i += 1) {
      const ang = m.phase * 0.5 + (i / bits) * TAU + (i % 2) * 0.42;
      const dist = (5 + (i % 4) * 5.5) * pull;
      const x = m.x + Math.cos(ang) * dist;
      const y = m.y + Math.sin(ang * 1.21) * dist * 1.15;
      const rr = r * (0.34 + ((i * 29) % 13) / 30);
      g.globalAlpha = a * (0.5 + ((i * 53) % 11) / 16);
      g.drawImage(puff, x - rr, y - rr * 1.12, rr * 2, rr * 2.24);
    }

    // 横向铺开的雾丝，去掉"一团圆球"的感觉
    const wide = r * (1.35 + Math.sin(m.phase) * 0.16);
    g.globalAlpha = a * 0.5;
    g.drawImage(puff, m.x - wide, m.y + r * 0.3, wide * 2, r * 1.05);
  }

  /* ---------------- 火光与火星 ---------------- */
  function drawFire(view) {
    const fire = view.fire;
    if (!fire) return;

    const power = view.lit ? 0.3 + view.blow * 0.7 : view.blow * 0.16;
    if (power > 0.03) {
      const r = 80 * (0.62 + power);
      const grd = g.createRadialGradient(fire.x, fire.y, 0, fire.x, fire.y, r);
      grd.addColorStop(0, `rgba(255,176,92,${0.34 * power})`);
      grd.addColorStop(0.45, `rgba(238,132,56,${0.15 * power})`);
      grd.addColorStop(1, 'rgba(214,104,42,0)');
      g.globalAlpha = 1;
      g.fillStyle = grd;
      g.beginPath();
      g.arc(fire.x, fire.y, r, 0, TAU);
      g.fill();
    }

    // 火星：只有真正点着以后才飞
    if (!view.lit || power < 0.12 || CALM) {
      sparks.length = 0;
      return;
    }

    if (Math.random() < 0.25 + view.blow * 0.55) {
      sparks.push({
        x: fire.x + (Math.random() - 0.5) * 18,
        y: fire.y - 4,
        vx: (Math.random() - 0.5) * 20,
        vy: -34 - Math.random() * 46 - view.blow * 40,
        life: 620 + Math.random() * 760,
        age: 0,
        size: 0.9 + Math.random() * 1.3
      });
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.age += 16;
      if (s.age >= s.life || s.y < -10) {
        sparks.splice(i, 1);
        continue;
      }
      s.vy += 0.02 * 16;               // 一点点重力，飞到顶就慢下来
      s.x += (s.vx + Math.sin(s.age * 0.006) * 6) * 0.016;
      s.y += s.vy * 0.016;
      const k = 1 - s.age / s.life;
      g.globalAlpha = k * 0.85;
      g.fillStyle = 'rgba(255,196,116,1)';
      g.beginPath();
      g.arc(s.x, s.y, s.size * (0.5 + k * 0.7), 0, TAU);
      g.fill();
    }
  }

  /** 碗被火烤着时，碗口一层薄薄的暖光 */
  function drawBowlGlow(view) {
    if (!view.hot || !view.bowl) return;
    const b = view.bowl;
    const r = 62;
    const grd = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
    grd.addColorStop(0, 'rgba(255,196,128,.16)');
    grd.addColorStop(1, 'rgba(255,170,90,0)');
    g.globalAlpha = 1;
    g.fillStyle = grd;
    g.beginPath();
    g.arc(b.x, b.y, r, 0, TAU);
    g.fill();
  }

  function draw(dt, view) {
    if (dead) return;
    g.clearRect(0, 0, w, h);

    // 火光与火星是"发光"，用加色叠加
    g.globalCompositeOperation = 'lighter';
    drawFire(view);
    drawBowlGlow(view);

    // 白雾是"实体"，正常混合才压得住米黄的台面（加色只会越叠越亮、看不出形）
    g.globalCompositeOperation = 'source-over';
    if (view.mists) view.mists.forEach(drawMist);

    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  function destroy() {
    dead = true;
    sparks.length = 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
  }

  return { resize, draw, destroy };
}
