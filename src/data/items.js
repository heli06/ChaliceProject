/**
 * 道具定义
 * icon 全部为内联 SVG（24×24，stroke=currentColor），零图片资源。
 */
import { SLANG_ORDER, SLANG_COPY, slangFilledList, slangConfirmed } from './slang.js';
import { firstEndingDone } from '../core/meta.js';

const svg = (inner) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const ICONS = {
  candle: svg('<path d="M12 3c1.6 1.8 2.4 3 2.4 4.1A2.4 2.4 0 0 1 12 9.5a2.4 2.4 0 0 1-2.4-2.4C9.6 6 10.4 4.8 12 3Z"/><rect x="9" y="10" width="6" height="9"/><path d="M7.5 19h9"/>'),
  'lit-candle': svg('<path d="M12 2.6c2 2.2 3 3.7 3 5a3 3 0 0 1-6 0c0-1.3 1-2.8 3-5Z" fill="currentColor" opacity=".85"/><rect x="9" y="10" width="6" height="9"/><path d="M7.5 19h9"/><path d="M15.6 11.5l1.2-1.2M8.4 11.5 7.2 10.3"/>'),
  bowl: svg('<path d="M4 12h16a8 8 0 0 1-16 0Z"/><path d="M8.5 8.5c0-1 .8-1.4.8-2.2"/><path d="M12 8c0-1.2.9-1.6.9-2.6"/>'),
  cheese: svg('<path d="M3 17.5 16 7.5l5 2.4v7.6H3Z"/><circle cx="9" cy="14.6" r=".9"/><circle cx="14" cy="13" r=".7"/><circle cx="17.5" cy="15.4" r=".6"/>'),
  tablet: svg('<rect x="7" y="3" width="10" height="18" rx="1.6"/><path d="M9.4 7.2h5.2M9.4 10.6h5.2M9.4 14h3.4" opacity=".55"/><path d="M4 8.5 2.6 7M4 15.5 2.4 17M20 8.5 21.4 7M20 15.5l1.6 1.5"/>'),
  parts: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 3.6v2.2M12 18.2v2.2M20.4 12h-2.2M5.8 12H3.6M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6"/>'),
  note: svg('<path d="M6 4h9l3 3v13H6Z"/><path d="M14.5 4v3.5H18"/><path d="M8.5 11h7M8.5 14h7M8.5 17h4"/>'),
  word: svg('<path d="M4 6.5h7v11H4z"/><path d="M13 6.5h7v11h-7z"/><path d="M6.2 10h2.6M6.2 13h2.6M15.2 10h2.6M15.2 13h2.6"/>'),
  astrolabe: svg('<circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="4.6"/><path d="M12 3.6v16.8M3.6 12h16.8"/><path d="M6.4 6.4 17.6 17.6M17.6 6.4 6.4 17.6" opacity=".45"/>'),
  kit: svg('<path d="M9 4h6v3H9z"/><path d="M6 7h12l1 13H5L6 7Z"/><path d="M9.5 12h5"/><path d="M12 12v5.5"/>'),
  touchstone: svg('<path d="M3.5 16.5 5 9l7-2 6 2.5 2 7Z"/><path d="M9 12.5l7-1.6" stroke-width="2" opacity=".8"/>'),
  coin: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.6"/><path d="M12 9.6v4.8M10.6 11h2.8"/>'),
  acid: svg('<path d="M12 3c3.4 4.2 5 6.6 5 9a5 5 0 0 1-10 0c0-2.4 1.6-4.8 5-9Z"/><path d="M9.6 13.4a2.6 2.6 0 0 0 2.6 2.6" opacity=".6"/>'),
  cloth: svg('<path d="M4 9h16v6H4z"/><path d="M4 11.2c3 1.4 6-1.2 8 .2s5-1.4 8 0"/><path d="M6 9V7.4M18 15v1.6"/>'),
  flail: svg('<path d="M3.4 20.6 10.6 13.4"/><path d="M9.6 12.4 12.8 9.2"/><circle cx="15.4" cy="7" r="2.4"/><path d="M13.2 4.8 11 2.6"/><path d="M17.6 9.2 19.8 11.4"/>'),
  beads: svg('<circle cx="12" cy="4.8" r="1.5"/><circle cx="17.2" cy="7.8" r="1.5"/><circle cx="17.8" cy="13.4" r="1.5"/><circle cx="13" cy="17.4" r="1.5"/><circle cx="7.4" cy="15.6" r="1.5"/><circle cx="5" cy="10.2" r="1.5"/><path d="M8.4 4.8h2M15.2 8l1.4.8M16.2 13.4l-1 1M14.8 18.2l-1.2 1M8.4 16.8l-1.2-1M6.4 9.4 6.2 8.2"/>')
};

/** 道具表：name 名称，desc 简述，icon 图标 key */
export const ITEMS = {
  candle:      { name: '蜡烛', desc: '半截粗蜡烛，蜡身还带着包裹里的干酪味。可以引火。', icon: 'candle' },
  'lit-candle':{ name: '燃烧的蜡烛', desc: '火苗缩得很小，但还能撑一会儿。', icon: 'lit-candle' },
  bowl:        { name: '陶碗', desc: '盛过药汤的粗陶碗，看起来应该能耐受高温。', icon: 'bowl' },
  cheese:      {
    name: '半块干酪',
    desc: '硬得能当砖头使，但确实是吃的。',
    icon: 'cheese',
    use: 'cheese',
    useLabel: '食用',
    // 一周目只让尝一口，吃过就收起来；通关过一次之后才允许连吃三次
    useWhen: (state) => firstEndingDone() || !state.flags.cheeseEaten
  },
  tablet:      {
    name: '神秘黑石板',
    desc: '比巴掌略大的黑色石板，手感冰凉。',
    icon: 'tablet',
    doc: 'tablet',
    readLabel: '查看'
  },
  /* 卡娅的日记只在线索栏里，道具栏不再保留一份（见 data/clues.js） */

  /* 保险箱里的两封信：纸面平淡，得靠蜡烛或黑话对照表才读得出第二层 */
  'cipher-1': { name: '密信一', desc: '写给韦尔登男爵的信，通篇在谈羊毛、葡萄酒和雨季。信纸边缘有些焦痕，还有些奇怪味道。', icon: 'note', doc: 'cipher-1' },
  'cipher-2': { name: '密信二', desc: '保险箱里翻出来的信，通篇是营里的黑话。', icon: 'note', doc: 'cipher-2' },
  /* 黑话对照表：从前是线索，现在当道具用——它能和密信二拼在一起 */
  'slang-table': {
    name: (state) => (slangConfirmed(state)
      ? SLANG_COPY.tableComplete
      : SLANG_COPY.tableIncomplete),
    desc: (state) => {
      const filled = slangFilledList(state).length;
      return slangConfirmed(state)
        ? `${filled} / ${SLANG_ORDER.length} 条已确认。点「查看」翻整张表。`
        : `${filled} / ${SLANG_ORDER.length} 条已填。点「查看」校对。`;
    },
    icon: 'word',
    table: true
  },
  'part-1':    { name: '奇怪的零件一', desc: '带刻度的黄铜环，边缘有几处卡口。', icon: 'parts' },
  'part-2':    { name: '奇怪的零件二', desc: '带指针的黄铜盘，似乎能和什么卡在一起。', icon: 'astrolabe' },
  astrolabe:   { name: '星盘', desc: '两件零件拼合而成。背面的照准仪还能转动。', icon: 'astrolabe', use: 'astrolabe' },
  'alchemy-kit': { name: '完整的炼金套装', desc: '陶碗、石杵、火盆与收集瓶，像模像样。照着那叠手稿能配出东西来。', icon: 'kit', use: 'alchemy' },
  touchstone:  { name: '试金石', desc: '黑色的细密石条，用来验金。', icon: 'touchstone' },
  'touchstone-marked': { name: '带划痕的试金石', desc: '石面上一道暗金色的条痕，颜色有点发灰。', icon: 'touchstone' },
  'gold-coin': { name: '一袋金币？', desc: '一小袋金币，掂着沉手。', icon: 'coin' },
  acid:        { name: '一小滴强水', desc: '收集瓶底的一小滴透明液体，凑近有刺鼻的酸味。', icon: 'acid', use: 'acid', useLabel: '品尝' },
  'wet-cloth': { name: '湿布', desc: '浸过冷水的粗布，拧得出水。', icon: 'cloth' },
  'part-tools':{ name: '修犁头的工具', desc: '一整套铁匠家伙，沉手。', icon: 'parts' },
  flail:       {
    name: '带血的断连枷',
    desc: '木柄劈裂，铁刺和断链上结满了黑褐色的干血痂，一股血腥与生铁锈味。',
    icon: 'flail'
  },
  beads:       { name: '木念珠', desc: '一串磨得发亮的木珠，缺了两颗。绳结打得很外行。', icon: 'beads' },
  'alchemy-kit-partial': { name: '不完整的炼金套装', desc: '炼金药剂、石杵，还有一只裂了口的收集瓶。缺一个能加热的容器。', icon: 'kit' }
};

export const itemOf = (id) => ITEMS[id] || { name: id, desc: '', icon: 'parts' };
export const iconOf = (key) => ICONS[key] || ICONS.parts;

/** 道具说明也允许随存档变化（黑话对照表的进度） */
export function itemDesc(id, state) {
  const meta = itemOf(id);
  return typeof meta.desc === 'function' ? meta.desc(state) : (meta.desc || '');
}

/**
 * 显示名：留给以后需要随剧情改口的道具。
 * 卡娅的日记不在道具栏，它的「？？的日记」标题由线索侧处理（见 data/clues.js）。
 */
export function itemName(id, state) {
  const meta = itemOf(id);
  return typeof meta.name === 'function' ? meta.name(state) : meta.name;
}
