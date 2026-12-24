#!/usr/bin/env bash
# Push main to GitHub after a release (psalter-hook.sh, psalter-build.sh), or by hand.
#
# The repository is public and belongs to frfrancisgv-cell, which is not gh's
# active account here: its token is handed to this one push only. Nothing goes out
# if a waiting commit touches a settings file, a key or the breviary's texts.
# A push that fails leaves the release alone; the next one takes its commits along.
# The failure is written where infinity's sweep reads it.
set -uo pipefail
cd "$(dirname "$0")/.."
failed() {
  echo "$(date '+%F %T') FAILED push to GitHub: $1"
  echo "$(date '+%F %T') office-designer: FAILED push to GitHub: $1 (scripts/push.sh)" >> "$HOME/.pm2/logs/office-designer-psalter.log"
  exit 1
}
waiting="$(git rev-list --count origin/main..main)" || failed "origin/main is not known here"
[ "$waiting" != 0 ] || { echo "GitHub is in step"; exit 0; }
files="$(git log -m --name-only --format= origin/main..main)" || failed "the waiting commits could not be read"
private="$(grep -E '(^|/)\.env|\.env$|(^|/)liturgia-horarum(/|$)|\.(pem|key)$|(^|/)credentials[^/]*\.json$' <<<"$files" | sort -u)"
[ -z "$private" ] || failed "not for a public repository: $(echo $private)"
GH_TOKEN="$(gh auth token --user frfrancisgv-cell 2>/dev/null)" && [ -n "$GH_TOKEN" ] || failed "gh is not signed in as frfrancisgv-cell"
export GH_TOKEN GIT_TERMINAL_PROMPT=0
out="$(timeout 120 git -c credential.helper= -c credential.helper='!f() { echo username=frfrancisgv-cell; echo "password=$GH_TOKEN"; }; f' push -q origin main 2>&1)" \
  || failed "$(tail -c 300 <<<"$out" | tr '\n' ' ')"
echo "pushed $waiting commits to GitHub"
