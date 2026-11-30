#!/bin/bash
# 選用：以本機伺服器開啟（可測試離線 Service Worker／PWA 安裝）。需要 Node.js 或 Python 3。
cd "$(dirname "$0")"
if command -v node >/dev/null; then (sleep 1; open "http://localhost:8080/" 2>/dev/null || xdg-open "http://localhost:8080/") & node scripts/serve.mjs dist 8080
else cd dist && (sleep 1; open "http://localhost:8080/") & python3 -m http.server 8080; fi
