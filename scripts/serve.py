#!/usr/bin/env python3
"""零相依的本機靜態伺服器（Python 3 後備；沒有 Node.js 時由啟動檔使用）。
用法：python3 scripts/serve.py [dist] [port]　→　開啟 http://localhost:8080/
明確指定 .mjs／.wasm 等 MIME 類型，不依賴作業系統（例如 Windows 登錄檔）的設定；
.mjs 若被當成其他類型，瀏覽器會拒絕載入推論引擎，真實推論就無法執行。只監聽本機（127.0.0.1）。"""
import functools
import http.server
import os
import sys

ROOT = os.path.abspath(os.path.join(os.getcwd(), sys.argv[1] if len(sys.argv) > 1 else 'dist'))
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8080
TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream',
}


class Handler(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path):
        return TYPES.get(os.path.splitext(path)[1].lower()) or super().guess_type(path)

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    print('Serving http://localhost:%d/  (press Ctrl+C to stop)' % PORT, flush=True)  # 只輸出 ASCII，避免 Windows 主控台編碼問題
    http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
