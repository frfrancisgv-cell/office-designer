#!/usr/bin/env bash
# Build what englishPsalter's hook could not copy (build-cache/psalter-to-build.txt),
# with a Claude session, and release it once it passes. Started by psalter-hook.sh
# through office-designer-psalter-build.service, when there is something on the list.
#
# The session works in a worktree of its own, on a copy of englishPsalter at one
# commit; it can neither commit nor release. This script checks what it leaves:
# only allowed files changed, the list empty, types, lint, every test, a sample
# PDF, a build of the site. A list is given two tries, then left for a person (`npm run psalter:todo`)
# until it changes; the failure is also written where infinity's sweep reads it.
#
# His main Claude account first; the backup only when that one is spent.
#   --check   check the changes now in the worktree, and stop there
# Log: build-cache/psalter-build.log.
set -uo pipefail
od="$(cd "$(dirname "$0")/.." && pwd)"
psalter="${ENGLISH_PSALTER_DIR:-$HOME/englishPsalter}"
cache="$od/build-cache"; work="$cache/psalter-build-worktree"; at="$cache/psalter-at"
waiting="$cache/psalter-to-build.txt"; todo="$cache/psalter-build.list"; tried="$cache/psalter-build.tried"; ready=refs/psalter-build/ready
known='is offered its common'
say() { echo "$(date '+%F %T') $*"; }
[ -s "$waiting" ] || exit 0
exec 7>"$cache/psalter-build.lock"; flock -n 7 || exit 0
[ "${1:-}" = "--check" ] || exec >>"$cache/psalter-build.log" 2>&1
list="$(sha256sum < "$waiting" | cut -c1-16)"

changed() { git -C "$work" add -A -- . ':!node_modules' ':!liturgia-horarum' 2>/dev/null; git -C "$work" diff --cached --name-status --no-renames; }
check() { # prints what is wrong
  cd "$work" || return 1
  local files bad out shared
  files="$(changed)"
  [ -n "$files" ] || { echo "nothing was changed"; return 1; }
  shared="$(cat "$at/scripts/office-designer-shared.txt" "$od/scripts/psalter-shared.txt" | grep -vE '^\s*(#|$)')"
  bad="$(cut -f2 <<<"$files" | { grep -E '^(scripts/|package|\.|next|tsconfig|ecosystem|data/|lypsautierant)' | grep -vx 'scripts/psalter-shared.txt'; cut -f2 <<<"$files" | grep -xF "$shared"; })"
  [ -z "$bad" ] || { echo "these files may not be changed: $(echo $bad)"; return 1; }
  bad="$(grep -E '^D' <<<"$files" | cut -f2 | grep '\.test\.ts$')"; [ -z "$bad" ] || { echo "a test was removed: $bad"; return 1; }
  out="$({ ENGLISH_PSALTER_DIR="$at" ./scripts/sync-from-psalter.sh --check | grep -E '^(changed there|gone)'; ENGLISH_PSALTER_DIR="$at" node scripts/psalter-settings.mjs | grep -v '^every setting'; } || true)"
  [ -z "$out" ] || { echo "still on the list: $out"; return 1; }
  local t; t="$(mktemp -d)"
  (npx tsc --noEmit >"$t/types" 2>&1 || echo x >"$t/bad.types") &
  (cut -f1,2 <<<"$files" | grep -v '^D' | cut -f2 | grep -E '\.tsx?$' | xargs -r npx eslint --quiet >"$t/lint" 2>&1 || echo x >"$t/bad.lint") &
  (npm run -s test:unit >"$t/tests" 2>&1
   n="$(grep -oE '^# pass [0-9]+' "$t/tests" | grep -oE '[0-9]+')"; [ "${n:-0}" -ge "$(cat "$cache/psalter-build.passing" 2>/dev/null || echo 1)" ] && ! grep -E '^[[:space:]]*not ok' "$t/tests" | grep -qvF "$known" || echo x >"$t/bad.tests") &
  (npm run -s pdf:sample >"$t/pdf" 2>&1 && npm run -s pdf:sample -- '{"paperSize":"A5","runningHeader":true,"twoSide":true}' >"$t/pdf" 2>&1 || echo x >"$t/bad.pdf") &
  wait
  if ls "$t"/bad.* >/dev/null 2>&1; then
    [ ! -e "$t/bad.types" ] || { echo "types:"; head -20 "$t/types"; }
    [ ! -e "$t/bad.lint" ] || { echo "lint:"; head -20 "$t/lint"; }
    [ ! -e "$t/bad.pdf" ] || { echo "the PDF (npm run -s pdf:sample):"; tail -20 "$t/pdf"; }
    [ ! -e "$t/bad.tests" ] || { echo "tests:"; grep -E '^[[:space:]]*not ok|^# (pass|fail)' "$t/tests" | grep -vF "$known" | head -20; }
    rm -rf "$t"; return 1
  fi
  rm -rf "$t"
}
if [ "${1:-}" = "--check" ]; then check && echo passes; exit; fi

session() { # prompt; the answer goes to psalter-build.answer.json
  local account code
  for account in "$HOME/.claude-acct2" "$HOME/.claude"; do
    [ -f "$account/.credentials.json" ] || continue
    say "a Claude session, on ${account##*/}"
    (cd "$work" && env -i HOME="$HOME" USER="${USER:-}" LANG="${LANG:-C.UTF-8}" PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin" TERM=dumb \
      CLAUDE_CONFIG_DIR="$account" ENGLISH_PSALTER_DIR="$at" timeout 45m claude -p --model opus --output-format json --no-session-persistence \
      --setting-sources project --strict-mcp-config --permission-mode acceptEdits --add-dir "$at" \
      --allowedTools 'Bash(npm run -s test:unit*)' 'Bash(npm run -s psalter:settings*)' 'Bash(npm run -s pdf:sample*)' 'Bash(npx tsc --noEmit*)' 'Bash(npx eslint *)' \
        'Bash(git diff*)' 'Bash(git status*)' 'Bash(git log*)' 'Bash(git show*)' "Bash(git -C $at log*)" "Bash(git -C $at show*)" "Bash(git -C $at diff*)" \
        'Bash(grep *)' 'Bash(ls *)' \
      --disallowedTools 'Read(**/.env*)' 'Read(~/.claude*/**)' 'Read(~/.ssh/**)' 'Read(~/.cloudflared/**)' WebFetch WebSearch \
      <<<"$1" 7>&- >"$cache/psalter-build.answer.json" 2>"$cache/psalter-build.err")
    code=$?
    [ $code != 0 ] || return 0
    if grep -qiE "usage limit|session limit|weekly limit|hit your .*limit|reached your .*limit|out of (extra )?usage" "$cache/psalter-build.answer.json" "$cache/psalter-build.err"; then say "${account##*/} is spent"; continue; fi
    say "the session ended with $code: $(head -c 300 "$cache/psalter-build.err")"; return 1
  done
  return 2
}
answer() { node -e 'try{console.log(String(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).result||"").slice(0,1500))}catch{}' "$cache/psalter-build.answer.json"; }
clean_up() { cd "$od"; rm -rf "$at"; git worktree remove --force "$work" 2>/dev/null; git worktree prune; }
give_up() {
  say "FAILED: $1"
  echo "$(date '+%F %T') office-designer: FAILED to build what is new in englishPsalter: $(head -c 200 "$todo" | tr '\n' ' ') (see ~/office-designer/build-cache/psalter-build.log)" >> "$HOME/.pm2/logs/office-designer-psalter.log"
}

prepare() {
  clean_up
  git -C "$od" worktree add -q --detach "$work" main || return 1
  ln -s "$od/node_modules" "$work/node_modules"; [ ! -e "$od/liturgia-horarum" ] || ln -s "$od/liturgia-horarum" "$work/liturgia-horarum"
  git clone -q --shared --no-checkout "$psalter" "$at" && git -C "$at" config core.hooksPath /dev/null || return 1
  git -C "$at" checkout -q HEAD -- app components lib scripts || return 1
  # What is on the list at the commit just copied, not at the one the hook saw.
  { ENGLISH_PSALTER_DIR="$at" "$work/scripts/sync-from-psalter.sh" --check | grep -E '^(changed there|gone)'; (cd "$work" && ENGLISH_PSALTER_DIR="$at" node scripts/psalter-settings.mjs) | grep -v '^every setting'; } > "$todo" || true
  (cd "$work" && npm run -s test:unit 2>&1 | grep -oE '^# pass [0-9]+' | grep -oE '[0-9]+') > "$cache/psalter-build.passing"
  [ -s "$cache/psalter-build.passing" ] # the test known to fail makes the line above fail too
}

build() {
  local n wrong='' prompt code
  prepare || { give_up "the worktree could not be made"; return 1; }
  [ -s "$todo" ] || { say "nothing is left to build"; : > "$waiting"; return 1; }
  for n in 1 2; do
    prompt="$(sed "s#psalter-at#$at#g; s#\./$at#$at#g" "$od/scripts/psalter-build.md"; printf '\nThe list:\n%s\n' "$(cat "$todo")"; [ -z "$wrong" ] || printf '\nAn earlier try is already in this folder. Its check found this, to be put right:\n%s\n' "$wrong")"
    session "$prompt"; code=$?
    if [ $code = 2 ]; then say "both Claude accounts are spent: tried again at the next commit there"; return 1; fi
    if wrong="$(check)"; then
      git -C "$work" -c core.hooksPath=/dev/null commit -qF - <<<"From englishPsalter $(git -C "$at" rev-parse --short HEAD), built here: $(sed -E 's/^(new setting|changed) in englishPsalter: ([A-Za-z]+).*/\2/; s/^ .*//' "$todo" | grep . | paste -sd, | cut -c1-150)

$(answer)

Co-Authored-By: Claude <noreply@anthropic.com>" || { give_up "could not commit"; return 1; }
      git -C "$od" update-ref "$ready" "$(git -C "$work" rev-parse HEAD)"; say "built: $(answer)"; return 0
    fi
    say "try $n did not pass: $wrong"
  done
  echo "$list" > "$tried"; give_up "two tries did not pass"; return 1
}

publish() { # under the hook's locks, so that nothing else moves main or releases meanwhile
  exec 8>"$cache/psalter-hook.lock"; flock 8
  if [ -d "$psalter/build-cache" ]; then exec 9<>"$psalter/build-cache/office-designer-hook.lock"; flock 9; fi
  cd "$od" || return 1
  if [ "$(git rev-parse --abbrev-ref HEAD)" != main ] || [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    say "built, but someone is working in $od: released at the next commit in englishPsalter"; return 0
  fi
  local before live; before="$(git rev-parse main)"; live="$(readlink .next-releases/live)"
  if ! git merge -q --ff-only "$ready" 2>/dev/null; then
    git -c core.hooksPath=/dev/null cherry-pick "$ready" >/dev/null 2>&1 || { git cherry-pick --abort; git update-ref -d "$ready"; say "main has moved and it no longer fits: built again at the next commit"; return 1; }
    local out; out="$(npm run -s test:unit 2>&1)"
    if ! grep -qE '^# pass [1-9]' <<<"$out" || grep -E '^[[:space:]]*not ok' <<<"$out" | grep -qvF "$known"; then
      git reset -q --keep "$before"; git update-ref -d "$ready"; echo "$list" > "$tried"; give_up "it does not pass on the main that is there now"; return 1; fi
  fi
  git update-ref -d "$ready"
  if ./scripts/release.sh | tail -1; [ "${PIPESTATUS[0]}" = 0 ] && for _ in 1 2 3 4 5 6 7 8 9 10; do sleep 2; curl -sf -m 5 -o /dev/null http://127.0.0.1:4001/ && break; done && curl -sf -m 10 -o /dev/null http://127.0.0.1:4001/; then
    : > "$waiting"; rm -f "$tried"; say "ok, released"; return 0
  fi
  git reset -q --keep "$before"
  if [ "$(readlink .next-releases/live)" != "$live" ]; then ln -sfn "$live" .next-releases/live; pm2 restart office-designer >/dev/null; fi
  echo "$list" > "$tried"; give_up "the release did not come up; the one before it is back"; return 1
}

if ! git -C "$od" rev-parse -q --verify "$ready" >/dev/null; then
  [ "$(cat "$tried" 2>/dev/null)" != "$list" ] || exit 0
  cp "$waiting" "$todo" # the hook writes the list anew at each commit there
  say "to be built: $(cat "$todo")"
  build || { clean_up; exit 1; }
fi
clean_up
[ "${PSALTER_BUILD_PUBLISH:-}" != no ] || { say "not published: $ready"; exit 0; }
publish; done=$?
exec 8>&- 9>&-
# Whatever was committed there meanwhile found the hook's lock taken.
systemctl --user start --no-block office-designer-psalter.service 2>/dev/null
exit $done
