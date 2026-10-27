/**
 * 生成可静态部署的 dist/：
 * - 只带运行时会请求到的文件
 * - 不带走 tools/、raw/、docs/、v2 立绘、未使用音频和 BGM 候选
 * - 同时写 Netlify Drop 能读的 _headers
 */
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

/** 本次构建对应的提交短哈希：Vercel / Netlify / GitHub Actions / 本地 git */
function buildSha() {
  const env = process.env.VERCEL_GIT_COMMIT_SHA
    || process.env.COMMIT_REF
    || process.env.GITHUB_SHA
    || '';
  if (env) return env.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'local';
  }
}

/** 构建时间（北京时间，MM-DD HH:mm） */
function buildStamp() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    hourCycle: 'h23',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).formatToParts(new Date());
  const get = (type) => parts.find(x => x.type === type)?.value || '00';
  return `${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

/** 标题页右下角：提交短哈希 + 构建时间，每次 push 都会变 */
async function injectBuildLabel() {
  const file = path.join(DIST, 'index.html');
  const html = await readFile(file, 'utf8');
  const label = `${buildSha()} · ${buildStamp()}`;
  const next = html.replace(/(<p class="title__ver" data-build>)[^<]*(<\/p>)/, `$1${label}$2`);
  if (next === html) {
    console.warn('[build] 没找到 title__ver 占位，版本号没有注入');
    return;
  }
  await writeFile(file, next);
  console.log(`build label: ${label}`);
}

const AUDIO_KEEP = [
  'alarm', 'bead-set', 'blade-draw', 'blade-stab',
  'brass-lock', 'brass-ring', 'brass-tick',
  'chant', 'combine-ok', 'denied', 'doc-close', 'doc-open',
  'fire-ignite', 'fire-loop', 'grind', 'grind-2', 'hum',
  'lock-open', 'lock-rod', 'page-turn', 'paper-crush', 'pick-up',
  'steam', 'ui-click', 'ui-hover', 'whiteout',
  'wind', 'wind-2', 'wind-3',
  'flash-mud', 'flash-breath', 'flash-crack', 'flash-armor', 'flash-tinnitus', 'flash-heart',
  '战场刀剑碰撞', '战场阔剑撞铁', '战场重拳', '战场重锤木', '战场湿击',
  '战场人群脚步', '战场人群呼喊', '战马马鞍响动', '战马嘶鸣',
  '马蹄涉水奔跑', '大炮开火', '马喷鼻息',
  '箭矢破空', '箭矢远射', '弓弦弹开',
  '木车吱呀', '木车拖拽', '木车震动'
];

async function copyTree(src, dest) {
  const info = await stat(src);
  if (info.isDirectory()) {
    await mkdir(dest, { recursive: true });
    for (const name of await readdir(src)) {
      await copyTree(path.join(src, name), path.join(dest, name));
    }
    return;
  }
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(src, dest);
}

async function copy(rel) {
  const src = path.join(ROOT, rel);
  if (!existsSync(src)) {
    console.warn(`[skip] ${rel}`);
    return;
  }
  await copyTree(src, path.join(DIST, rel));
}

async function main() {
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  await copy('index.html');
  await injectBuildLabel();
  await copy('src');

  // 运行时会用到的图片：WebP 优先，JPG/PNG 作为 fallback
  await copy('assets/bg');
  await copy('assets/portrait/v1/jet.webp');
  await copy('assets/portrait/v1/jet.png');
  await copy('assets/portrait/mirror.webp');
  await copy('assets/portrait/mirror.jpg');
  await copy('assets/puzzle');
  // 标题字体子集 + OFL 许可
  await copy('assets/fonts');

  // 音频：只带实际用到的 SFX + 圣咏 + 选定的 BGM
  await mkdir(path.join(DIST, 'assets/audio'), { recursive: true });
  for (const name of AUDIO_KEEP) {
    await copyFile(
      path.join(ROOT, 'assets/audio', `${name}.mp3`),
      path.join(DIST, 'assets/audio', `${name}.mp3`)
    );
  }
  await mkdir(path.join(DIST, 'assets/audio/candidates'), { recursive: true });
  await copyFile(
    path.join(ROOT, 'assets/audio/candidates/bgm-凄笑的大提琴.mp3'),
    path.join(DIST, 'assets/audio/candidates/bgm-凄笑的大提琴.mp3')
  );
  await copy('assets/audio/CREDITS.md');

  // Netlify Drop 直接拖 dist/ 时也能拿到缓存头；Git 部署由 netlify.toml 管。
  // 资源文件名没有内容 hash，不能长缓存：否则换了图 / 音频，老玩家一周内还看旧文件。
  await writeFile(
    path.join(DIST, '_headers'),
    '/*\n  Cache-Control: no-cache\n'
  );

  console.log('dist/ ready');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
