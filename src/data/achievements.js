/**
 * 成就档案。结局本身也是成就，另外五条来自小游戏 / 对话 / 石板。
 */
import { ENDINGS, ENDING_ORDER } from './endings.js';

const endingAchievements = Object.fromEntries(ENDING_ORDER.map((id) => [
  `end:${id}`,
  {
    name: `结局 · ${ENDINGS[id].title.replace(/^【结局：|】$/g, '')}`,
    desc: ENDINGS[id].text || (ENDINGS[id].lines || []).join(' '),
    hint: ENDINGS[id].hint,
    kind: 'ending',
    ending: id
  }
]));

export const ACHIEVEMENTS = {
  ...endingAchievements,

  lock: {
    name: '铁匣的钥匙',
    desc: '拼出箱盖上的圣杯旗。',
    hint: '完成保险箱的拼豆图案（用「查看正确答案」也算）。',
    kind: 'puzzle'
  },
  alchemy: {
    name: '第一次炼金',
    desc: '完整炼出一小滴强水。',
    hint: '在炼金台完成倒料、研磨、控温和收雾，不点「跳过」。',
    kind: 'puzzle'
  },
  astrolabe: {
    name: '自己的时辰',
    desc: '用星盘读出 03:00。',
    hint: '自己完成星盘三步，不点「跳过」。',
    kind: 'puzzle'
  },
  jett: {
    name: '杰特的考校',
    desc: '在杰特的三问里全选最合适的回答。',
    hint: '第一问选「牺牲」。第二问要先打开保险箱；只有验过金币（试金石划痕 + 强水洗掉）才会出现「真的 / 假的」两个选项，选「假的」。两封密信都拿到，第三问才会出现「圣杯派…… / 赶紧进城 / 投诚」三个选项，选「赶紧进城」。中途选错一次就不算。',
    kind: 'dialogue'
  },
  tablet: {
    name: '石头的沉默',
    desc: '用强水、烛火、试金石各试一次黑石板。',
    hint: '把石板和强水、试金石各交互一次，再选中石板点外帐烛台。',
    kind: 'easter'
  }
};

export const ACHIEVEMENT_ORDER = [
  ...ENDING_ORDER.map((id) => `end:${id}`),
  'lock',
  'alchemy',
  'astrolabe',
  'jett',
  'tablet'
];

export const achievementOf = (id) => ACHIEVEMENTS[id] || null;
