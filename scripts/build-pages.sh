#!/usr/bin/env bash
# Builds the GitHub Pages site:
#   /<repo>/       the presentation (showcase/)
#   /<repo>/app/   the app's web version with the mock backend and mock AI (no keys, data stays in the browser)
# Usage: REPO_NAME=Frugio OUT=dist-pages bash scripts/build-pages.sh
#        SKIP_APP=1 builds only the presentation (for scripts/showcase-pdf.cjs)
set -euo pipefail
REPO_NAME="${REPO_NAME:-Frugio}"
OUT="${OUT:-dist-pages}"
rm -rf "$OUT"
mkdir -p "$OUT"

# 1) the app, exported for the browser under /<repo>/app
if [ -z "${SKIP_APP:-}" ]; then
  EXPO_BASE_URL="/$REPO_NAME/app" EXPO_PUBLIC_BACKEND=mock EXPO_PUBLIC_AI=mock \
    npx expo export --platform web --output-dir "$OUT/app"
  # deep links (e.g. /<repo>/app/capture/review) load the single-page app
  cp "$OUT/app/index.html" "$OUT/404.html"
fi

# 2) the presentation. showcase/index.html has no document skeleton (it is also published as a claude.ai
#    artifact, which adds one), so wrap it here.
{
  printf '<!doctype html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n'
  printf '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n'
  cat showcase/index.html
  printf '\n</body>\n</html>\n'
} > "$OUT/index.html"
cp showcase/app.js showcase/world.js showcase/mirror.js showcase/bake.js showcase/notes.html "$OUT/"
cp -r showcase/img "$OUT/img"
cp -r showcase/vendor "$OUT/vendor"   # three.js and fonts: no external servers needed during the talk

# 3) a visit right after a deploy must not break: see scripts/pages-failsafe.cjs
node scripts/pages-failsafe.cjs "$OUT" "${GITHUB_SHA:-$(git rev-parse HEAD 2>/dev/null || date +%s)}"

# GitHub Pages: serve files as they are (no Jekyll processing)
touch "$OUT/.nojekyll"
echo "Built $OUT: presentation at /, app at /app/"
