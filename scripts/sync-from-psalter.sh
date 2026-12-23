#!/usr/bin/env bash
# Bring the shared files up to what ~/englishPsalter has committed. It only reads
# that repository. Run it, run the tests, then commit and `npm run release`.
#   --check   say what differs and copy nothing (exit 1 if anything does)
#
# englishPsalter's own hook copies a shared module once, in the commit that changed
# it; one it had to take back is not tried again (the new Glory Be of 21 December
# 2026 stayed out of here that way). This compares every file, whenever it changed.
set -euo pipefail
cd "$(dirname "$0")/.."
psalter="${ENGLISH_PSALTER_DIR:-$HOME/englishPsalter}"
at="$(git -C "$psalter" rev-parse --short HEAD)"
theirs() { git -C "$psalter" show "HEAD:$1"; }
stale=0
while read -r file; do
  if ! git -C "$psalter" cat-file -e "HEAD:$file" 2>/dev/null; then echo "gone from englishPsalter: $file"; stale=1; continue; fi
  theirs "$file" | cmp -s - "$file" && continue
  stale=1
  if [ "${1:-}" = "--check" ]; then echo "differs: $file"; continue; fi
  mkdir -p "$(dirname "$file")"; theirs "$file" > "$file"; echo "copied: $file"
done < <({ theirs scripts/office-designer-shared.txt; cat scripts/psalter-shared.txt; } | grep -vE '^\s*(#|$)' | sort -u)
# These functions live inside larger files there, and are kept by hand here.
body() { awk -v f="function $1(" 'index($0, f) && !p {p=1; sub(/^export /, "")} p {print} p && /^}/ {exit}'; }
by_hand() { # function, their file, ours
  if ! diff -q <(theirs "$2" | body "$1") <(body "$1" < "$3") >/dev/null; then
    stale=1; echo "changed there, to carry over by hand: $1 ($2 -> $3)"
  fi
}
by_hand buildGabcFile lib/latex/book-renderer.ts lib/latex/gabc-file.ts
by_hand philipThomasLineHtml lib/psalter-book/enrich.ts lib/psalm-tones/philip-thomas/point-text.ts
by_hand philipThomasToneFromMode lib/psalter-book/enrich.ts lib/psalm-tones/philip-thomas/point-text.ts
by_hand pointEnglishPhilipThomas lib/psalter-book/enrich.ts lib/psalm-tones/philip-thomas/point-text.ts
[ $stale = 0 ] && echo "in step with englishPsalter $at" || echo "compared with englishPsalter $at"
[ "${1:-}" != "--check" ] || exit $stale
