/**
 * 炼金台器物图：全部内联 SVG，viewBox 固定，尺寸交给 CSS。
 * 只用 class 上色，方便由 data-* 与 CSS 变量驱动状态（余料、加热、液面等）。
 */
export const ART = {
  /* 粗陶材料罐：木塞、鼓腹、罐口一小堆晶体 */
  jar: `
    <svg class="art art--jar" viewBox="0 0 64 86" aria-hidden="true">
      <defs>
        <linearGradient id="alch-jar" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#5f5342"/>
          <stop offset=".3" stop-color="#a9946f"/>
          <stop offset=".62" stop-color="#8b7a5b"/>
          <stop offset="1" stop-color="#554a3a"/>
        </linearGradient>
      </defs>
      <path class="jar__cork" d="M22 6h20l2 12H20z"/>
      <path class="jar__body" d="M12 20h40l-4 49a12 12 0 0 1-12 10H28a12 12 0 0 1-12-10z" fill="url(#alch-jar)"/>
      <path class="jar__shine" d="M18 27c-1 14-2 27-1 39"/>
      <path class="jar__band" d="M13 60h38"/>
      <ellipse class="jar__mouth" cx="32" cy="20" rx="20" ry="5.6"/>
      <ellipse class="jar__hole" cx="32" cy="21" rx="16" ry="3.6"/>
      <g class="jar__load">
        <circle cx="26" cy="21" r="2.4"/>
        <circle cx="32" cy="20" r="2.9"/>
        <circle cx="38" cy="21" r="2.3"/>
        <circle cx="29" cy="18.4" r="2"/>
        <circle cx="35" cy="18.2" r="2.1"/>
        <circle cx="32" cy="16.4" r="1.8"/>
      </g>
    </svg>`,

  /* 厚壁粗陶碗：外壁、碗口、内壁与釉光 */
  bowl: `
    <svg class="art art--bowl" viewBox="0 0 128 78" aria-hidden="true">
      <defs>
        <linearGradient id="alch-bowl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ab987b"/>
          <stop offset=".5" stop-color="#8b7757"/>
          <stop offset="1" stop-color="#5c4e37"/>
        </linearGradient>
        <radialGradient id="alch-bowl-in" cx=".5" cy=".2" r=".9">
          <stop offset="0" stop-color="#4d402c"/>
          <stop offset="1" stop-color="#6d5c41"/>
        </radialGradient>
      </defs>
      <path class="bowl__body" d="M10 18h108c-1 30-24 52-54 52S11 48 10 18z" fill="url(#alch-bowl)"/>
      <ellipse class="bowl__inner" cx="64" cy="19" rx="46" ry="6.6" fill="url(#alch-bowl-in)"/>
      <ellipse class="bowl__mouth" cx="64" cy="18" rx="54" ry="9"/>
      <path class="bowl__glaze" d="M26 30c3 15 14 26 28 31"/>
      <path class="bowl__shadow" d="M22 47c8 14 23 21 42 21s34-7 42-21"/>
    </svg>`,

  /* 石杵：木柄束铜箍，杵头略粗 */
  pestle: `
    <svg class="art art--pestle" viewBox="0 0 44 104" aria-hidden="true">
      <path class="pestle__handle" d="M17 6h10l2 56H15z"/>
      <path class="pestle__band" d="M15 16h14M15.6 24h12.8"/>
      <path class="pestle__head" d="M13 62h18a11 11 0 0 1 0 22H13a11 11 0 0 1 0-22z"/>
      <path class="pestle__shine" d="M20 10c0 16-1 30-1 46"/>
    </svg>`,

  /* 皮囊风箱：左端铰链，两块木板向右张开，中间一张鼓起的皮，右端铜嘴朝向火盆 */
  bellows: `
    <svg class="art art--bellows" viewBox="0 0 124 84" aria-hidden="true">
      <defs>
        <linearGradient id="alch-bel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#c9a87c"/>
          <stop offset=".5" stop-color="#ab8759"/>
          <stop offset="1" stop-color="#8a6941"/>
        </linearGradient>
      </defs>
      <g class="bel__body">
        <path class="bel__leather" d="M16 43c0-14 16-26 36-26s36 12 36 26-16 26-36 26S16 57 16 43z"/>
        <path class="bel__stitch" d="M22 30C30 22 40 19 52 19s22 3 30 11M22 56c8 8 18 11 30 11s22-3 30-11"/>
        <path class="bel__crease" d="M34 21c-3 14-3 30 0 44"/>
        <path class="bel__crease" d="M52 18c-3 16-3 34 0 50"/>
        <path class="bel__crease" d="M70 21c-3 14-3 30 0 44"/>
        <path class="bel__board" d="M4 28 92 20 92 27 4 35Z"/>
        <path class="bel__board" d="M4 51 92 59 92 66 4 58Z"/>
        <path class="bel__grain" d="M14 32 84 25M14 55 84 62"/>
      </g>
      <rect class="bel__hinge" x="0" y="27" width="10" height="34" rx="4"/>
      <path class="bel__nozzle" d="M88 40 104 43 104 49 88 50Z"/>
      <rect class="bel__nozzle-ring" x="102" y="42" width="6" height="8" rx="2"/>
    </svg>`,

  /* 三足铁火盆：盆沿、炭块与火苗（火苗高度由 is-lit 状态控制） */
  fire: `
    <svg class="art art--fire" viewBox="0 0 132 106" aria-hidden="true">
      <path class="fire__pan" d="M14 54h104l-11 30a14 14 0 0 1-13 8H38a14 14 0 0 1-13-8z"/>
      <ellipse class="fire__rim" cx="66" cy="54" rx="52" ry="8.6"/>
      <g class="fire__coals">
        <ellipse cx="46" cy="56" rx="9" ry="4.4"/>
        <ellipse cx="64" cy="59" rx="11" ry="5"/>
        <ellipse cx="82" cy="56" rx="8.6" ry="4.2"/>
        <ellipse cx="56" cy="51" rx="6" ry="3"/>
        <ellipse cx="74" cy="51" rx="5.6" ry="2.8"/>
      </g>
      <g class="fire__flames">
        <path class="fire__flame fire__flame--a" d="M66 16c9 13 16 20 16 30a16 16 0 0 1-32 0c0-10 7-17 16-30z"/>
        <path class="fire__flame fire__flame--b" d="M47 34c5 9 9 14 9 20a9 9 0 0 1-18 0c0-6 4-11 9-20z"/>
        <path class="fire__flame fire__flame--c" d="M85 32c5 9 9 14 9 20a9 9 0 0 1-18 0c0-6 4-11 9-20z"/>
      </g>
      <path class="fire__legs" d="M42 92l-4 10M66 94v8M90 92l4 10"/>
    </svg>`,

  /* 收集罩：铜箍玻璃钟罩，顶部铜钮是抓手，侧面小口接软管 */
  hood: `
    <svg class="art art--hood" viewBox="0 0 104 114" aria-hidden="true">
      <defs>
        <linearGradient id="alch-hood" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="rgba(232,242,238,.5)"/>
          <stop offset=".24" stop-color="rgba(255,255,255,.12)"/>
          <stop offset=".68" stop-color="rgba(198,218,210,.24)"/>
          <stop offset="1" stop-color="rgba(106,132,124,.42)"/>
        </linearGradient>
      </defs>
      <path class="hood__glass" d="M22 96V62c0-23 13-40 30-40s30 17 30 40v34z" fill="url(#alch-hood)"/>
      <path class="hood__shine" d="M33 94V62c0-13 5-26 12-34"/>
      <rect class="hood__band" x="16" y="96" width="72" height="9" rx="4"/>
      <rect class="hood__port" x="46" y="10" width="12" height="16" rx="3"/>
      <rect class="hood__knob" x="37" y="1" width="30" height="8" rx="4"/>
    </svg>`,

  /* 瓶后的备用软管：三圈盘起来，拉远时收紧 */
  coil: `
    <svg class="art art--coil" viewBox="0 0 76 76" aria-hidden="true">
      <g class="coil__rings">
        <ellipse cx="38" cy="52" rx="25" ry="8.4"/>
        <ellipse cx="38" cy="45" rx="25" ry="8.4"/>
        <ellipse cx="38" cy="38" rx="25" ry="8.4"/>
      </g>
    </svg>`
};
