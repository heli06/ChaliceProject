/** 右上角成就提示：和底部叙事 / 获得提示分开，不抢同一条通道。 */
import { ACHIEVEMENTS } from '../data/achievements.js';

let wrap = null;
const queue = [];
let showing = false;

export function initAchievementToast(el) {
  wrap = el;
}

export function showAchievementToast(id) {
  const achievement = ACHIEVEMENTS[id];
  if (!wrap || !achievement) return;
  queue.push({ id, name: achievement.name });
  if (!showing) next();
}

function next() {
  const item = queue.shift();
  if (!item) {
    showing = false;
    return;
  }
  showing = true;

  const el = document.createElement('div');
  el.className = 'trophy';

  const mark = document.createElement('span');
  mark.className = 'trophy__mark';
  mark.textContent = '✦';

  const body = document.createElement('span');
  body.className = 'trophy__body';
  const label = document.createElement('small');
  label.textContent = '成就解锁';
  const name = document.createElement('b');
  name.textContent = item.name;
  body.append(label, name);
  el.append(mark, body);
  wrap.appendChild(el);

  requestAnimationFrame(() => el.classList.add('is-on'));
  setTimeout(() => {
    el.classList.remove('is-on');
    setTimeout(() => {
      el.remove();
      next();
    }, 280);
  }, 3600);
}
