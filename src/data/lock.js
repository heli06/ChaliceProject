/**
 * 拼豆保险箱：箱盖上是一片方格，要用染色的铁棍拼出晨曦派旗上的圣杯。
 * 图案就是营门口那面旗：红的底、金的杯、铁砧似的黑座子。
 *
 * 原图是竖版（7 列 × 9 行，和挂着的旗一样）。箱盖是横的，整幅图顺时针转 90°，
 * 变成 9 列 × 7 行——横屏手机上高度不再是瓶颈，格子能大一圈。
 * 转置只在数据层做，渲染与点击逻辑不用改。
 *
 * 数据约定：
 *   TARGET 用单字母表示颜色，行优先；GIVEN 里的格子出厂就钉死，玩家动不了。
 */
const RAW_COLS = 7;
const RAW_ROWS = 9;

/* 图案照美术给的参考图逐格取色，一行 7 格，共 9 行（竖版原图） */
const RAW_TARGET = [
  'R', 'R', 'R', 'R', 'R', 'R', 'R',
  'R', 'R', 'G', 'G', 'G', 'R', 'R',
  'R', 'R', 'G', 'G', 'G', 'R', 'R',
  'R', 'R', 'G', 'G', 'G', 'R', 'R',
  'R', 'R', 'R', 'G', 'R', 'R', 'R',
  'R', 'R', 'G', 'G', 'G', 'R', 'R',
  'R', 'K', 'K', 'K', 'K', 'K', 'R',
  'R', 'R', 'K', 'K', 'K', 'R', 'R',
  'R', 'K', 'K', 'K', 'K', 'K', 'R'
];

/** 已经嵌在箱盖上的铁棍（按竖版坐标） */
const RAW_GIVEN = [0, 6, 9, 14, 25, 31, 38, 45, 51, 56, 62, 10, 15, 24, 33, 47];

export const LOCK_COLS = RAW_ROWS;   // 转置后 9 列
export const LOCK_ROWS = RAW_COLS;   // 转置后 7 行

/** 竖版下标 → 顺时针转 90° 后的下标 */
const rotateIndex = (i) => {
  const y = Math.floor(i / RAW_COLS);
  const x = i % RAW_COLS;
  return x * LOCK_COLS + (RAW_ROWS - 1 - y);
};

/** 顺时针转 90° 的图案：新图第 y 行第 x 列 = 原图第 (RAW_ROWS-1-x) 行第 y 列 */
export const LOCK_TARGET = Array.from({ length: LOCK_COLS * LOCK_ROWS }, (_, i) => {
  const y = Math.floor(i / LOCK_COLS);
  const x = i % LOCK_COLS;
  return RAW_TARGET[(RAW_ROWS - 1 - x) * RAW_COLS + y];
});

/**
 * 左右两列一律钉死：这两列本来就是底色与座子的外沿，
 * 先钉住方向，玩家就不用猜图案是正着摆还是转过来摆。
 */
const EDGE_COLS = (() => {
  const out = [];
  for (let y = 0; y < LOCK_ROWS; y += 1) {
    out.push(y * LOCK_COLS);                    // 左列
    out.push(y * LOCK_COLS + LOCK_COLS - 1);    // 右列
  }
  return out;
})();

export const LOCK_GIVEN = [...new Set([...RAW_GIVEN.map(rotateIndex), ...EDGE_COLS])];

export const LOCK_COLORS = {
  R: { name: '红', swatch: '#dd422f', note: '底色' },
  G: { name: '黄', swatch: '#f4d738', note: '杯身' },
  K: { name: '黑', swatch: '#000000', note: '座子' }
};

/** 每个颜色还剩几根（总数 = 图案里该颜色的格数 - 已嵌的） */
export const LOCK_LEFT = LOCK_TARGET.reduce((acc, key, i) => {
  if (LOCK_GIVEN.includes(i)) return acc;
  acc[key] = (acc[key] || 0) + 1;
  return acc;
}, {});

export const LOCK_IS_GIVEN = (i) => LOCK_GIVEN.includes(i);

/** 三次以内不给答案；第三次失手后开放"查看正确答案" */
export const LOCK_REVEAL_AFTER = 3;
