# -*- coding: utf-8 -*-
"""
开发用静态服务器：禁用缓存 + 强制 JS MIME。

为什么不用 `python -m http.server`：
  它默认允许浏览器按 Last-Modified 启发式缓存，改完 ES 模块后普通刷新
  仍可能拿到旧文件（典型症状：modal.js 已经是新的，clues.js 还是旧的，
  于是报 "does not provide an export named ..."）。

用法：
    python tools/serve.py                 # 0.0.0.0:5199（和 npm start 一致）
    python tools/serve.py --port 8000
    python tools/serve.py --host 127.0.0.1 --port 8000
"""
import argparse
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(SimpleHTTPRequestHandler):
    # Windows 注册表有时把 .js 映射成 text/plain，ES Module 会直接拒绝加载
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript; charset=utf-8',
        '.mjs': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.html': 'text/html; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.svg': 'image/svg+xml',
        '.mp3': 'audio/mpeg',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.webp': 'image/webp',
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def send_head(self):
        # 连 304 都不要发：浏览器带着 If-Modified-Since 来也永远给新文件
        for key in ('If-Modified-Since', 'If-None-Match'):
            if key in self.headers:
                del self.headers[key]
        return super().send_head()

    def log_message(self, fmt, *args):
        # 正常请求不刷屏，4xx / 5xx 才打一行
        if len(args) >= 2 and str(args[1])[:1] in ('4', '5'):
            super().log_message(fmt, *args)


class Server(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    parser = argparse.ArgumentParser(description='开发服务器（no-store，改完模块普通刷新即可）')
    parser.add_argument('--host', default='0.0.0.0', help='监听地址，默认 0.0.0.0（手机可访问）')
    parser.add_argument('--port', type=int, default=5199, help='端口，默认 5199')
    args = parser.parse_args()

    os.chdir(ROOT)
    try:
        httpd = Server((args.host, args.port), Handler)
    except OSError as e:
        print(f'端口 {args.port} 起不来：{e}')
        print(f'换一个端口试试：python tools/serve.py --port {args.port + 1}')
        raise SystemExit(1)

    print(f'开发服务器：http://127.0.0.1:{args.port}/')
    print('（Cache-Control: no-store；改完 JS/CSS 普通刷新即可）')
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\n已停止')
    finally:
        httpd.server_close()


if __name__ == '__main__':
    main()
