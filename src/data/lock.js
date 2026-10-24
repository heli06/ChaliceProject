/**
 * 拼豆保险箱：箱盖上是一片 7×9 的方格，要用染色的铁棍拼出晨曦派旗上的圣杯。
 * 图案就是营门口那面旗：红的底、金的杯、铁砧似的黑座子。
 *
 * 数据约定：
 *   TARGET 用单字母表示颜色，行优先；GIVEN 里的格子出厂就钉死，玩家动不了。
 */
export const LOCK_COLS = 7;
export const LOCK_ROWS = 9;

export const LOCK_COLORS = {
  R: { name: '红', swatch: '#dd422f', note: '底色' },
  G: { name: '黄', swatch: '#f4d738', note: '杯身' },
  K: { name: '黑', swatch: '#000000', note: '座子' }
};

/* 图案照美术给的参考图逐格取色，一行 7 格，共 9 行 */
export const LOCK_TARGET = [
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

/** 已经嵌在箱盖上的铁棍：玩家不用动，也动不了 */
export const LOCK_GIVEN = [0, 6, 9, 14, 25, 31, 38, 45, 51, 56, 62];

/** 每个颜色还剩几根（总数 = 图案里该颜色的格数 - 已嵌的） */
export const LOCK_LEFT = LOCK_TARGET.reduce((acc, key, i) => {
  if (LOCK_GIVEN.includes(i)) return acc;
  acc[key] = (acc[key] || 0) + 1;
  return acc;
}, {});

export const LOCK_IS_GIVEN = (i) => LOCK_GIVEN.includes(i);

/** 三次以内不给答案；第三次失手后开放"查看正确答案" */
export const LOCK_REVEAL_AFTER = 3;
