/**
 * 剧情 flag 常量表。
 *
 * 约定：
 *  - 新增 flag 先在这里登记；读写时用 FLAG.xxx，不要再写裸字符串。
 *  - 已经发布的 flag 不要改名 / 删除。确实要改，先在 save.js 的迁移注释里
 *    记下旧名 → 新名，旧存档读入时把 key 搬过去，再升级存档版本。
 *  - `mono-*`、`parcelSeen-*` 是按内容动态生成的，不在这里登记；
 *    段落类的一次性标记继续用前缀 + id。
 */
export const FLAG = Object.freeze({
  astrolabeAsked: 'astrolabeAsked',
  awaitingAstrolabe: 'awaitingAstrolabe',
  burnCount: 'burnCount',
  candleLit: 'candleLit',
  chantOn: 'chantOn',
  cheeseCount: 'cheeseCount',
  cheeseEaten: 'cheeseEaten',
  cipher1Fresh: 'cipher1Fresh',
  cipher1Hint: 'cipher1Hint',
  cipher1Revealed: 'cipher1Revealed',
  cipher2Hint: 'cipher2Hint',
  communionStarted: 'communionStarted',
  curtain: 'curtain',
  diaryRead: 'diaryRead',
  goldVerified: 'goldVerified',
  jettEntered: 'jettEntered',
  jettLeft: 'jettLeft',
  jettPerfect: 'jettPerfect',
  kayaDiaryEnd: 'kayaDiaryEnd',
  kayaNameRevealed: 'kayaNameRevealed',
  knowsBrenk: 'knowsBrenk',
  ledgerEnd: 'ledgerEnd',
  mirrorSeen: 'mirrorSeen',
  outerLit: 'outerLit',
  papersTaken: 'papersTaken',
  parcelTaken: 'parcelTaken',
  safeOpen: 'safeOpen',
  safeTries: 'safeTries',
  slangReadTries: 'slangReadTries',
  smithNoteFound: 'smithNoteFound',
  soupDrunk: 'soupDrunk',
  tabletAcid: 'tabletAcid',
  tabletCandle: 'tabletCandle',
  tabletStone: 'tabletStone',
  timeRead: 'timeRead'
});
