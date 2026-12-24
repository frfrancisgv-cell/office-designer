#!/usr/bin/env bash
# What englishPsalter commits, office-designer has a few minutes later.
#
# systemd (scripts/systemd/office-designer-psalter.path) starts this when that
# repository's HEAD moves. Nothing in englishPsalter is changed. The shared files
# are brought over in a worktree of their own, tested there, and only then
# committed to main, released and pushed to GitHub (scripts/push.sh), so the folder the site is built from never holds
# a copy that has not passed. If all of them together fail, each is tried by
# itself; what still fails is tried again at the next commit.
#
# What cannot be copied, a new setting or a function kept by hand here, is listed
# in build-cache/psalter-to-build.txt (`npm run psalter:todo`) and built by a Claude
# session: scripts/psalter-build.sh.
#
# By hand: scripts/psalter-hook.sh. Log: build-cache/psalter-hook.log.
set -uo pipefail
od="$(cd "$(dirname "$0")/.." && pwd)"
psalter="${ENGLISH_PSALTER_DIR:-$HOME/englishPsalter}"
work="$od/build-cache/psalter-worktree"
mkdir -p "$od/build-cache"
exec >>"$od/build-cache/psalter-hook.log" 2>&1
say() { echo "$(date '+%F %T') $*"; }

exec 8>"$od/build-cache/psalter-hook.lock"
flock -n 8 || exit 0                 # one is running, and looks at HEAD again before it ends
# englishPsalter's own hook releases this app too: it goes first, and the two never overlap.
sleep "${PSALTER_HOOK_WAIT:-10}"
if [ -d "$psalter/build-cache" ]; then exec 9<>"$psalter/build-cache/office-designer-hook.lock"; flock 9; fi

passes() {
  local out failures
  out="$(npm run -s test:unit 2>&1)"
  grep -qE '^# pass [1-9]' <<<"$out" || { echo "the tests did not run: $(tail -3 <<<"$out")"; return 1; }
  failures="$(grep -E '^[[:space:]]*not ok' <<<"$out" || true)"
  if [ -n "$failures" ]; then echo "$failures"; return 1; fi
  npx tsc --noEmit | head -5; return "${PIPESTATUS[0]}"
}
in_step() {
  local head subject main copied file kept=()
  head="$(git -C "$psalter" rev-parse --short HEAD)"
  subject="$(git -C "$psalter" log -1 --format=%s | cut -c1-120)"
  main="$(git -C "$od" rev-parse main)"
  if [ ! -e "$work/.git" ]; then git -C "$od" worktree prune; git -C "$od" worktree add -q --detach "$work" "$main" || return 1; fi
  cd "$work" || return 1
  git reset -q --hard && git clean -fdq && git checkout -q --detach "$main" || return 1
  for link in node_modules liturgia-horarum .env.local; do [ ! -e "$od/$link" ] || ln -sfn "$od/$link" "$link"; done
  ./scripts/sync-from-psalter.sh | grep -vE '^(copied|compared|in step)' || true
  { ./scripts/sync-from-psalter.sh --check | grep -E '^(changed there|gone)'; node scripts/psalter-settings.mjs | grep -v '^every setting'; } > "$od/build-cache/psalter-to-build.txt" || true
  [ ! -s "$od/build-cache/psalter-to-build.txt" ] || { say "$head: to be built here:"; cat "$od/build-cache/psalter-to-build.txt"; }
  copied="$( { git diff --name-only; git ls-files --others --exclude-standard; } | grep -vE '^(node_modules|liturgia-horarum|\.env\.local)$' || true)"
  if [ -z "$copied" ]; then say "$head: nothing to bring over"; return 0; fi
  git add -- $copied
  if passes; then kept=($copied); else
    say "$head: these do not pass together, each tried alone: $(echo $copied)"
    local new; new="$(mktemp -d)"
    for file in $copied; do mkdir -p "$new/$(dirname "$file")"; cp "$file" "$new/$file"; done
    git reset -q --hard
    for file in $copied; do
      mkdir -p "$(dirname "$file")"; cp "$new/$file" "$file"; git add -- "$file"
      if passes >/dev/null; then kept+=("$file"); git commit -qm wip; else say "$head: FAILED, left as it was: $file"; git reset -q --hard; fi
    done
    rm -rf "$new"; git reset -q --soft "$main"
  fi
  [ ${#kept[@]} -gt 0 ] || return 1
  git commit -qm "From englishPsalter $head: $subject" || return 1
  if [ "$(git -C "$od" rev-parse --abbrev-ref HEAD)" != main ] || [ -n "$(git -C "$od" status --porcelain --untracked-files=no)" ]; then
    say "$head: someone is working in $od; brought over at the next commit, or run scripts/psalter-hook.sh"; return 0
  fi
  git -C "$od" merge -q --ff-only "$(git rev-parse HEAD)" || return 1
  (cd "$od" && ./scripts/release.sh | tail -1) || { say "$head: FAILED release (committed)"; return 1; }
  say "$head: ok, released with ${kept[*]}"
  "$od/scripts/push.sh" || true
}
for _ in 1 2 3 4 5; do
  seen="$(git -C "$psalter" rev-parse HEAD)"
  in_step || say "FAILED at $(git -C "$psalter" rev-parse --short HEAD)"
  [ "$(git -C "$psalter" rev-parse HEAD)" != "$seen" ] || break
done
[ ! -s "$od/build-cache/psalter-to-build.txt" ] || [ -n "${PSALTER_HOOK_NO_BUILD:-}" ] || systemctl --user start --no-block office-designer-psalter-build.service
