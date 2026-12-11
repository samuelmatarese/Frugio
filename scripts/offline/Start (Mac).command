#!/bin/bash
# Starts the Frugio presentation from this folder, without internet (backup if GitHub Pages is down).
# The page loads modules and data files, which a browser only allows from a file when told so: Chrome or Edge get a
# separate profile with that permission. Without either, a small local web server (python3) serves the folder.
cd "$(dirname "$0")/praesentation" || exit 1
DIR="$(pwd)"
for app in "Google Chrome" "Microsoft Edge" "Chromium" "Brave Browser"; do
  for root in /Applications "$HOME/Applications"; do
    if [ -d "$root/$app.app" ]; then
      open -na "$root/$app.app" --args --allow-file-access-from-files --user-data-dir="${TMPDIR:-/tmp}/frugio-praesentation" \
        --no-first-run --no-default-browser-check --new-window "file://$DIR/index.html"
      exit 0
    fi
  done
done
# no Chrome or Edge: a local web server (python3 needs the Xcode command line tools on a Mac)
if xcode-select -p > /dev/null 2>&1 && command -v python3 > /dev/null; then
  PORT=8765
  python3 -m http.server "$PORT" --bind 127.0.0.1 > /dev/null 2>&1 &
  SERVER=$!
  sleep 1
  open "http://127.0.0.1:$PORT/"
  echo "Die Präsentation läuft unter http://127.0.0.1:$PORT/ (am besten in Chrome, Edge oder Safari)."
  echo "Dieses Fenster offen lassen, solange präsentiert wird. Beenden mit Ctrl+C."
  trap 'kill $SERVER' EXIT
  wait $SERVER
else
  echo "Weder Chrome noch Edge noch Python gefunden. Bitte Google Chrome installieren und nochmals starten."
  read -r -p "Enter zum Schliessen"
fi
