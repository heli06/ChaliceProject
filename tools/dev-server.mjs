/**
 * 开发服务器：
 * - 默认读合法音频 assets/audio-legal（源码里的 /assets/audio 会映射过去）
 * - 默认注入 data-support="on"，开发时直接看到赞赏码/QQ 弹窗
 * - 监听 index.html / src / assets，改动后浏览器自动刷新
 *
 * 生产构建仍走 tools/build.mjs；这里不做打包。
 */
import http from 'node:http';
import { createReadStream, existsSync, statSync, watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = (() => {
  const i = process.argv.indexOf('--port');
  const v = i >= 0 ? process.argv[i + 1] : null;
  return Number(v) || 5199;
})();
const HOST = '0.0.0.0';
const LEGAL_AUDIO = path.join(ROOT, 'assets', 'audio-legal');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8'
};

const clients = new Set();
let version = 0;
let reloadTimer = 0;

function notifyReload() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    version++;
    for (const res of clients) {
      try { res.write(`data: ${version}\n\n`); } catch { /* client closed */ }
    }
  }, 120);
}

function watchPath(p) {
  if (!existsSync(p)) return;
  try {
    watch(p, { recursive: true }, notifyReload);
  } catch {
    try { watch(p, notifyReload); } catch { /* 忽略单个平台不支持 */ }
  }
}

const RELOAD_SCRIPT = `<script data-dev-reload>
(() => {
  try {
    const es = new EventSource('/__dev_events');
    es.onmessage = (event) => {
      if (event.data !== 'init') location.reload();
    };
  } catch { /* old browser: 手动刷新 */ }
})();
</script>`;

function send404(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end('Not found');
}

async function serveIndex(file, res) {
  let html = await readFile(file, 'utf8');
  // 开发默认合法包：源码里的 data-support=off 在 dev 响应里临时改成 on
  html = html.replace(/data-support="(?:on|off)"/, 'data-support="on"');
  if (!html.includes('data-dev-reload')) {
    html = html.includes('</body>')
      ? html.replace('</body>', `${RELOAD_SCRIPT}\n</body>`)
      : html + RELOAD_SCRIPT;
  }
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
  });
  res.end(html);
}

function serveFile(file, res) {
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
  });
  createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/__dev_events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    res.write('retry: 500\n\n');
    res.write('data: init\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method not allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    send404(res);
    return;
  }

  let file;
  if (pathname === '/') {
    file = path.join(ROOT, 'index.html');
  } else if (pathname.startsWith('/assets/audio/')) {
    // 开发默认合法音频：/assets/audio/... 映射到 assets/audio-legal/...
    const rel = pathname.slice('/assets/audio/'.length);
    file = path.join(LEGAL_AUDIO, rel);
    if (!file.startsWith(LEGAL_AUDIO + path.sep)) return send404(res);
  } else {
    file = path.join(ROOT, pathname.replace(/^\/+/, ''));
    if (!file.startsWith(ROOT + path.sep)) return send404(res);
  }

  try {
    const info = statSync(file);
    if (info.isDirectory()) {
      file = path.join(file, 'index.html');
      if (!existsSync(file)) return send404(res);
    }
    if (!existsSync(file)) return send404(res);
    if (path.basename(file) === 'index.html') {
      await serveIndex(file, res);
    } else {
      serveFile(file, res);
    }
  } catch {
    send404(res);
  }
});

watchPath(path.join(ROOT, 'index.html'));
watchPath(path.join(ROOT, 'src'));
watchPath(path.join(ROOT, 'assets'));

server.listen(PORT, HOST, () => {
  console.log(`dev server: http://127.0.0.1:${PORT}/`);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) {
        console.log(`LAN:        http://${item.address}:${PORT}/`);
      }
    }
  }
  console.log('audio:      assets/audio-legal (legal profile)');
  console.log('support:    data-support=on (dev only)');
  console.log('reload:     watch index.html / src / assets');
});
