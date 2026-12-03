/**
 * 生成可静态部署的 dist/：
 * - 只带运行时会请求到的文件
 * - 不带走 tools/、raw/、docs/、v2 立绘、未使用音频和 BGM 候选
 * - 同时写 Netlify Drop 能读的 _headers
 */
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const hit = args.find(a => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
// 默认合法包；只有显式 --audio=platform 才走幻光平台库
const AUDIO_PROFILE = argOf('audio', 'legal');
if (!['platform', 'legal'].includes(AUDIO_PROFILE)) {
  throw new Error(`--audio 只能是 platform 或 legal，收到：${AUDIO_PROFILE}`);
}
const DIST = path.resolve(ROOT, argOf('out', 'dist'));
const AUDIO_DIR = AUDIO_PROFILE === 'legal' ? 'assets/audio-legal' : 'assets/audio';
// TapTap 等分发渠道：去赞赏码/QQ；--ad=iqiyi 才带爱奇艺横屏 + 激励广告
const SUPPORT = argOf('support', AUDIO_PROFILE === 'legal' ? 'on' : 'off');
const AD = argOf('ad', 'off');
if (!['on', 'off'].includes(SUPPORT) || !['on', 'off', 'iqiyi'].includes(AD)) {
  throw new Error('--support 只能是 on 或 off；--ad 只能是 on / off / iqiyi');
}
const IQIYI = AD === 'iqiyi';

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

/** 合法包才启用赞赏码 / QQ；平台包写回 off，避免误显示 */
async function injectSupportFlag() {
  const file = path.join(DIST, 'index.html');
  const html = await readFile(file, 'utf8');
  const on = SUPPORT === 'on';
  let next = html;
  if (!on) {
    // 平台包连赞赏码/QQ 的隐藏 DOM 都不保留，避免源码里残留联系方式
    next = next.replace(/<!-- support:start -->[\s\S]*?<!-- support:end -->\n?/, '');
  }
  next = next.replace(/data-support="(?:on|off)"/, `data-support="${on ? 'on' : 'off'}"`);
  if (next === html) {
    if (on) console.warn('[build] 没找到 data-support 占位，支持入口状态没有注入');
    else console.log('support profile: off');
    return;
  }
  await writeFile(file, next);
  console.log(`support profile: ${on ? 'on' : 'off'}`);
}

/** 爱奇艺包入口：head 同步加载 JSSDK；同时去掉对不随包分发的 CREDITS.md 的说明 */
async function injectIqiyiSdk() {
  const file = path.join(DIST, 'index.html');
  const html = await readFile(file, 'utf8');
  const sdk = '<script type="text/javascript" src="https://static-d.iqiyi.com/webplatform/jssdk/iqiyi.js"></script>';
  const charset = '<meta charset="UTF-8">';
  const next = html
    .replace(charset, `${charset}\n  ${sdk}`)
    .replace(/[ \t]*<p class="title__credits">[^<]*<\/p>\r?\n?/, '');
  if (next === html) throw new Error('[build] 没找到 charset 占位，无法注入爱奇艺 JSSDK');
  await writeFile(file, next);
  console.log('iqiyi html: jssdk injected, credits note removed');
}

/** 爱奇艺包兜底：即使平台方向回调失效，也隐藏竖屏提示并按横屏布局渲染 */
async function injectIqiyiLandscapeCss() {
  const file = path.join(DIST, 'src/styles/base.css');
  const css = await readFile(file, 'utf8');
  const extra = '\n/* 爱奇艺包：固定横屏布局，禁用竖屏提示 */\n'
    + '.rotate-hint, body.is-title-blocked .rotate-hint, .title__portrait-tip { display: none !important; }\n';
  await writeFile(file, css + extra);
  console.log('iqiyi landscape css: injected');
}

// 平台规范：上传包文本不能出现「游戏」「¥」。只改构建产物，源码不动。
const IQIYI_TEXT_EXT = new Set(['.html', '.js', '.css', '.json', '.txt', '.md']);
const IQIYI_WORDS = [
  // 竖屏媒体查询永不命中：爱奇艺包不按实际方向切换布局
  ['@media (orientation: portrait)', '@media (orientation: portrait) and (min-width: 99999px)'],
  ['小游戏', '谜题'],
  ['新游戏', '新篇章'],
  ['游戏设置', '本作设置'],
  ['游戏标题', '本作标题'],
  ['游戏本体', '正篇'],
  ['进入游戏', '进入正篇'],
  ['闪回/游戏', '闪回/正篇'],
  ['游戏', '本作'],
  ['¥', '元']
];

async function sanitizeIqiyiText(dir = DIST) {
  let changed = 0;
  for (const name of await readdir(dir)) {
    const file = path.join(dir, name);
    if ((await stat(file)).isDirectory()) {
      changed += await sanitizeIqiyiText(file);
      continue;
    }
    if (!IQIYI_TEXT_EXT.has(path.extname(name).toLowerCase())) continue;
    const src = await readFile(file, 'utf8');
    let next = src;
    for (const [from, to] of IQIYI_WORDS) next = next.split(from).join(to);
    if (next !== src) {
      await writeFile(file, next);
      changed += 1;
    }
  }
  return changed;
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

// legal 包必须真的替换掉这些平台库逻辑文件；哈希相同直接拒绝构建
const LEGAL_REPLACED = [
  'candidates/bgm-凄笑的大提琴.mp3',
  'candidates/bgm-入夜后的野外丛林.mp3',
  '弓弦弹开.mp3', '战场人群呼喊.mp3', '战场人群脚步.mp3',
  '战马嘶鸣.mp3', '马喷鼻息.mp3', '马蹄涉水奔跑.mp3', '战马马鞍响动.mp3',
  '大炮开火.mp3', '战场刀剑碰撞.mp3', '战场阔剑撞铁.mp3',
  '战场重拳.mp3', '战场重锤木.mp3', '战场湿击.mp3',
  '木车吱呀.mp3', '木车拖拽.mp3', '木车震动.mp3'
];

async function sameFile(a, b) {
  const [x, y] = await Promise.all([readFile(a), readFile(b)]);
  const h = (buf) => createHash('sha256').update(buf).digest('hex');
  return h(x) === h(y);
}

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
  await injectSupportFlag();
  if (IQIYI) await injectIqiyiSdk();
  await copy('src');
  if (IQIYI) {
    await injectIqiyiLandscapeCss();
    const files = await sanitizeIqiyiText();
    console.log(`iqiyi text sanitized: ${files} files`);
  }

  // 非爱奇艺渠道：把适配模块替换成直接放行 / 空实现的 stub，调用点无需改动
  if (!IQIYI) {
    await writeFile(
      path.join(DIST, 'src/core/iqiyi.js'),
      '/** 非爱奇艺分发版：无横屏锁定、无激励广告，直接放行 */\n'
      + 'export const IS_IQIYI = false;\n'
      + 'export function lockLandscape() {}\n'
      + 'export function armLandscapeOnBridgeReady() {}\n'
      + 'export function requestRewardAd() {\n'
      + '  return Promise.resolve({ ok: true, code: "no-ad", message: "", text: "" });\n'
      + '}\n'
    );
    await writeFile(
      path.join(DIST, 'src/core/platform-storage.js'),
      '/** 非爱奇艺分发版：直接走 localStorage */\n'
      + 'export async function preloadStorage() {}\n'
      + 'export function storageGet(key) {\n'
      + '  try { return window.localStorage.getItem(key) || ""; } catch { return ""; }\n'
      + '}\n'
      + 'export function storageSet(key, value) {\n'
      + '  try { window.localStorage.setItem(key, value); } catch {}\n'
      + '}\n'
      + 'export function storageRemove(key) {\n'
      + '  try { window.localStorage.removeItem(key); } catch {}\n'
      + '}\n'
    );
    console.log(`ad profile: ${AD} (stub)`);
  } else {
    console.log('ad profile: iqiyi (bridge)');
  }

  // 运行时会用到的图片：WebP 优先，JPG/PNG 作为 fallback
  await copy('assets/bg');
  await copy('assets/portrait/v1/jet.webp');
  await copy('assets/portrait/v1/jet.png');
  await copy('assets/portrait/mirror.webp');
  await copy('assets/portrait/mirror.jpg');
  await copy('assets/puzzle');
  // 标题字体子集 + OFL 许可
  await copy('assets/fonts');

  if (SUPPORT === 'on') {
    const qr = path.join(ROOT, 'assets/others/赞赏码.jpg');
    if (!existsSync(qr)) throw new Error('合法包缺少 assets/others/赞赏码.jpg');
    await copy('assets/others/赞赏码.jpg');
  }

  console.log(`audio profile: ${AUDIO_PROFILE} (${AUDIO_DIR})`);

  // 音频：只带实际用到的 SFX + 圣咏 + 选定的 BGM
  await mkdir(path.join(DIST, 'assets/audio'), { recursive: true });
  for (const name of AUDIO_KEEP) {
    const src = path.join(ROOT, AUDIO_DIR, `${name}.mp3`);
    if (!existsSync(src)) throw new Error(`音频缺失：${AUDIO_DIR}/${name}.mp3`);
    await copyFile(src, path.join(DIST, 'assets/audio', `${name}.mp3`));
  }
  await mkdir(path.join(DIST, 'assets/audio/candidates'), { recursive: true });
  const bgmSrc = path.join(ROOT, AUDIO_DIR, 'candidates/bgm-凄笑的大提琴.mp3');
  if (!existsSync(bgmSrc)) throw new Error(`BGM 缺失：${AUDIO_DIR}/candidates/bgm-凄笑的大提琴.mp3`);
  await copyFile(bgmSrc, path.join(DIST, 'assets/audio/candidates/bgm-凄笑的大提琴.mp3'));
  // 爱奇艺上传包不接受 .md，平台包不带许可说明文件
  const creditsSrc = path.join(ROOT, AUDIO_DIR, 'CREDITS.md');
  if (!IQIYI && existsSync(creditsSrc)) {
    await copyFile(creditsSrc, path.join(DIST, 'assets/audio/CREDITS.md'));
  }

  if (AUDIO_PROFILE === 'legal') {
    for (const rel of LEGAL_REPLACED) {
      const platform = path.join(ROOT, 'assets/audio', rel);
      const legal = path.join(ROOT, AUDIO_DIR, rel);
      if (!existsSync(platform) || !existsSync(legal)) {
        throw new Error(`legal 替换文件缺失：${rel}`);
      }
      if (await sameFile(platform, legal)) {
        throw new Error(`legal 包仍是平台库原文件：${rel}`);
      }
    }
    console.log(`legal replacements verified: ${LEGAL_REPLACED.length}`);
  }

  // Netlify Drop 直接拖 dist/ 时也能拿到缓存头；Git 部署由 netlify.toml 管。
  // 资源文件名没有内容 hash，不能长缓存：否则换了图 / 音频，老玩家一周内还看旧文件。
  await writeFile(
    path.join(DIST, '_headers'),
    '/*\n  Cache-Control: no-cache\n'
  );

  // 与 netlify.toml / vercel.json 保持一致：Drop 部署不带仓库配置，靠 dist 内的 _redirects 兜底
  await writeFile(
    path.join(DIST, '_redirects'),
    '/*  https://qiandao.com/game-spu?id=1073472086095168447  302!\n'
  );

  console.log(`${path.relative(ROOT, DIST)}/ ready`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
