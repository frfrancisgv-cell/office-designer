#!/usr/bin/env bash
# Build a release and put it live.
#
# The server runs the release that `.next-releases/live` points to (pm2 sets
# OFFICE_NEXT_DIST_DIR to it, here and on the fallback machine), so a build
# never disturbs the running server and the last three releases stay for
# rollback: point `live` at an older one and restart.
set -euo pipefail
cd "$(dirname "$0")/.."
name="$(date +%Y%m%d-%H%M%S)"
OFFICE_NEXT_DIST_DIR=".next-releases/$name" npx next build
# Next adds each build directory's types to these two files; they are not ours to keep.
git checkout -- next-env.d.ts tsconfig.json 2>/dev/null || true
ln -sfn "$name" .next-releases/live
ls -1d .next-releases/2* | sort | head -n -3 | xargs -r rm -rf
if pm2 describe office-designer >/dev/null 2>&1 && [ "${1:-}" != "--no-restart" ]; then
  pm2 restart office-designer >/dev/null
  echo "office-designer restarted on release $name"
else
  echo "release $name built"
fi
