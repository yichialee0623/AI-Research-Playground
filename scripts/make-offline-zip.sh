#!/bin/bash
# 產生離線備份 ZIP（本機產物，不納入 Git）。
#   bash scripts/make-offline-zip.sh          輕量版 Lite Offline Edition  → release/AI_Research_Playground_offline.zip
#   bash scripts/make-offline-zip.sh --full   完整版 Full Offline Edition  → release/AI_Research_Playground_offline_full.zip
# 輕量版不含模型④（階層式）的 7 個 ONNX 分片（約 149 MiB）；未曾在線上下載過時，離線無法執行模型④的真實推論。
# 完整版包含兩個階層模型的全部分片，用本機伺服器啟動後即可離線執行（不需另外下載模型）。
set -e
cd "$(dirname "$0")/.." && node scripts/build.mjs && mkdir -p release
FILES="dist README.md CHANGELOG.md TODO.md TEST_REPORT.md IMAGE_CREDITS.md docs/MODEL_INTEGRATION.md docs/EXTRA_PHOTO_VALIDATION.md docs/HIERARCHICAL_MODEL.md assets/qr 啟動-Windows.bat 啟動-macOS.command 啟動-本機伺服器.command 啟動-本機伺服器-Windows.bat scripts/serve.mjs scripts/serve.py"
if [ "$1" = "--full" ]; then
  OUT=release/AI_Research_Playground_offline_full.zip; rm -f "$OUT"; zip -qr "$OUT" $FILES
else
  OUT=release/AI_Research_Playground_offline.zip; rm -f "$OUT"; zip -qr "$OUT" $FILES -x 'dist/models/hier/*'
fi
echo "→ $OUT ($(du -h "$OUT" | cut -f1))"
