/**
 * 星盘相关的任务文案。
 * 同一时刻只留一条，避免“尝试拼装”和“拼装星盘”同时挂在任务栏。
 */
export const QUEST = Object.freeze({
  tryParts: {
    id: 'q-try-parts',
    text: '尝试拼装零件一和零件二。'
  },
  parts: {
    id: 'q-parts',
    text: '拼装星盘：去布热涅克的包裹找两件零件，在工作台拼起来。'
  },
  partsBoth: {
    id: 'q-parts',
    text: '拼装星盘：在工作台把零件一和零件二拼起来。'
  },
  time: {
    id: 'q-time',
    text: '用星盘看看时辰。'
  }
});
