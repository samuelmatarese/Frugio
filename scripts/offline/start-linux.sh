#!/bin/bash
# Starts the Frugio presentation from this folder, without internet (see "Start (Mac).command").
cd "$(dirname "$0")/praesentation" || exit 1
DIR="$(pwd)"
for b in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge brave-browser; do
  if command -v "$b" > /dev/null; then
    exec "$b" --allow-file-access-from-files --user-data-dir="/tmp/frugio-praesentation" --no-first-run --new-window "file://$DIR/index.html"
  fi
done
PORT=8765
echo "Kein Chrome gefunden. Die Präsentation läuft unter http://127.0.0.1:$PORT/ (Beenden mit Ctrl+C)."
(sleep 1; xdg-open "http://127.0.0.1:$PORT/" > /dev/null 2>&1) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
