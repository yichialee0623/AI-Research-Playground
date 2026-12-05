#!/bin/bash
# 產生離線備份 ZIP（本機產物，不納入 Git）：bash scripts/make-offline-zip.sh
cd "$(dirname "$0")/.." && node scripts/build.mjs && mkdir -p release && rm -f release/AI_Research_Playground_offline.zip && zip -qr release/AI_Research_Playground_offline.zip dist README.md CHANGELOG.md TODO.md TEST_REPORT.md IMAGE_CREDITS.md docs/MODEL_INTEGRATION.md docs/EXTRA_PHOTO_VALIDATION.md assets/qr 啟動-Windows.bat 啟動-macOS.command 啟動-本機伺服器.command 啟動-本機伺服器-Windows.bat scripts/serve.mjs scripts/serve.py -x 'dist/models/hier/*' && echo "→ release/AI_Research_Playground_offline.zip"
