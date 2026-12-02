#!/bin/bash
# 基本教學模式（file://）：雙擊即可用預設瀏覽器開啟。若無法執行：在終端機輸入 chmod +x 啟動-macOS.command
# 這個模式不會顯示公開範例照片，也不能執行真實模型推論；需要時請改用「啟動-本機伺服器.command」。
cd "$(dirname "$0")" && open dist/index.html
