#!/bin/bash
# 完整模式（macOS）：以本機伺服器（http://localhost:8080/）開啟，可顯示公開範例照片並執行真實模型推論，不需要網路。
# 需要 Node.js（優先使用）或 Python 3。要停止時，關閉這個終端機視窗或按 Ctrl+C。
# 若無法執行：在終端機輸入 chmod +x 啟動-本機伺服器.command
cd "$(dirname "$0")"
if command -v node >/dev/null; then (sleep 1; open "http://localhost:8080/" 2>/dev/null || xdg-open "http://localhost:8080/") & node scripts/serve.mjs dist 8080
else (sleep 1; open "http://localhost:8080/" 2>/dev/null || xdg-open "http://localhost:8080/") & python3 scripts/serve.py dist 8080; fi
