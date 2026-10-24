/**
 * 线索定义
 * 线索与道具分栏存放，但同样可以放进工作台槽位参与交互。
 * 约定：黑话关键词的 id 统一为 `kw:词条`，后续 9 个词会自动汇入黑话对照表。
 */
const svg = (inner) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const CLUE_ICONS = {
  note: svg('<path d="M6 4h9l3 3v13H6Z"/><path d="M14.5 4v3.5H18"/><path d="M8.5 11h7M8.5 14h7M8.5 17h4"/>'),
  word: svg('<path d="M4 6.5h7v11H4z"/><path d="M13 6.5h7v11h-7z"/><path d="M6.2 10h2.6M6.2 13h2.6M15.2 10h2.6M15.2 13h2.6"/>'),
  cipher: svg('<circle cx="12" cy="12" r="8"/><path d="M9 10.5c0-2 5.6-2 5.6.6 0 2-2.6 1.4-2.6 3.4"/><path d="M12 17.2h.01"/>'),
  map: svg('<path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5L4 20Z"/><path d="M9 4v13.5M15 6.5V20"/>')
};

export const CLUES = {
  'note': {
    name: '床边的便条',
    // 与初次阅读的正文完全一致，不做二次概括
    desc: '如果你醒来，把药汤喝了。我去城里和圣杯派的老爷们聊聊天，最晚第二天回来。<br>——杰特',
    icon: 'note'
  },
  /* 可以翻阅的文书类线索：doc 指向 docs.js 里的正文 */
  'jet-diary': {
    name: '杰特的日记',
    desc: '一本翻得起了毛边的册子，字迹潦草，几处被划掉了。',
    icon: 'note',
    doc: 'jet-diary'
  },

  'kw:老酒囊': {
    name: '黑话「老酒囊」',
    desc: '布热捏克用来自称的词。听起来是骂人的话，可他说这话时笑得挺得意。',
    icon: 'word'
  }
};

export const clueOf = (id) => {
  if (CLUES[id]) return CLUES[id];
  const plain = String(id).replace(/^kw:/, '').replace(/^cipher:/, '');
  return { name: plain, desc: '', icon: id.startsWith('kw:') ? 'word' : 'note' };
};
export const clueIcon = (key) => CLUE_ICONS[key] || CLUE_ICONS.note;
