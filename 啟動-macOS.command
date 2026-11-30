#!/bin/bash
# 雙擊即可用預設瀏覽器開啟離線版。若無法執行：在終端機輸入 chmod +x 啟動-macOS.command
cd "$(dirname "$0")" && open dist/index.html
