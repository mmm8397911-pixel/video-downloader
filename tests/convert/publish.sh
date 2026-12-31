#!/bin/bash
# The only way to publish docs/: every check passes, or nothing is pushed.
# usage: tests/convert/publish.sh [--check]     (--check = run the checks only)
set -u; cd "$(dirname "$0")/../.."; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; C=tests/convert
if [ "${1:-}" != --check ]; then
  [ -z "$(git status --porcelain docs tests)" ] || { echo "STOP: commit docs/ and tests/ first, so what is tested is what is published"; exit 1; }
  # 14-digit national ids, or Egyptian mobiles, must never enter this public repository
  if git diff origin/main..HEAD -- . ':!docs/*/lib' | grep -E '^\+' | grep -qE '(^|[^0-9])([23][0-9]{13}|01[0125][0-9]{8})([^0-9]|$)'; then echo "STOP: something that looks like a national id or a mobile number is in the change"; exit 1; fi
fi
S=${SEED:-$((RANDOM + 100))}
node $C/check.js --self || { echo "STOP: the checker itself is broken"; exit 1; }
python3 -I $C/papers.py "$T/a" 11 && python3 -I $C/papers.py "$T/b" $S || { echo "STOP: could not build the papers"; exit 1; }
echo "fresh papers seed $S"; bad=0
node $C/send.test.js "$T/a" >"$T/send" 2>&1 & p1=$!; node $C/dash.test.js "$T/a" >"$T/dash" 2>&1 & p2=$!; node $C/paste.test.js "$T/a" >"$T/paste" 2>&1 & p3=$!
wait $p1 || bad=1; wait $p2 || bad=1; wait $p3 || bad=1; node $C/look.test.js "$T/a" >"$T/look" 2>&1 || bad=1
for i in 1 2 3; do node $C/check.js "$T/a" $i/3 >"$T/a$i" 2>&1 & q[$i]=$!; done; for i in 1 2 3; do wait ${q[$i]} || bad=1; done
# fresh paper that nobody tuned for: numbers change on every run
node $C/check.js "$T/b" 1/2 scan >"$T/b1" 2>&1 & p1=$!; node $C/check.js "$T/b" 2/2 scan >"$T/b2" 2>&1 & p2=$!
wait $p1 || bad=1; wait $p2 || bad=1
grep -hA5 "^FAIL" "$T"/{send,dash,paste,look,a1,a2,a3,b1,b2}; tail -qn1 "$T"/{send,dash,paste,look,a1,a2,a3,b1,b2}
[ $bad = 0 ] || { echo "NOT PUBLISHED"; exit 1; }
[ "${1:-}" = --check ] && { echo "ALL CHECKS PASS"; exit 0; }
for i in 1 2 3 4; do git pull -q --rebase origin main && git push -q origin main && { echo "PUBLISHED $(git rev-parse --short HEAD)"; exit 0; }; sleep $((i * 3)); done; echo "push failed"; exit 1
