#!/usr/bin/env bash
# Builds the presentation as a folder that runs without internet (backup if GitHub Pages is down), zipped:
#   dist-offline/Frugio-Praesentation-offline.zip
#     praesentation/          the site as built for GitHub Pages, without the web app
#     Start (Mac).command, Start (Windows).bat, start-linux.sh, LIESMICH.txt   (scripts/offline/)
# Usage: OUT=dist-offline bash scripts/build-offline.sh
set -euo pipefail
OUT="${OUT:-dist-offline}"
NAME=Frugio-Praesentation-offline
rm -rf "$OUT"
mkdir -p "$OUT/$NAME"
SKIP_APP=1 OUT="$OUT/$NAME/praesentation" bash scripts/build-pages.sh > /dev/null
rm -f "$OUT/$NAME/praesentation/.nojekyll"
cp scripts/offline/* "$OUT/$NAME/"
chmod +x "$OUT/$NAME/Start (Mac).command" "$OUT/$NAME/start-linux.sh"
(cd "$OUT" && zip -qr -X "$NAME.zip" "$NAME")
echo "Built $OUT/$NAME.zip ($(du -h "$OUT/$NAME.zip" | cut -f1))"
