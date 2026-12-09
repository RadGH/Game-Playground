#!/usr/bin/env bash
# O20 (2026-12-08): score a cheap-model painting's kept tries (ref/<body>/<outfit>.rejected-N.png and the current one) by
# align.py --fit-box and adopt the best one whose worst view leaves at most MAX % of the clay outline unpainted (default 12;
# paint.mjs --fal gates at 8; the bake fills the rest from the other views). Look at the picture before baking.
#   tools/fal_accept.sh <body> <outfit>
set -uo pipefail
T="$(cd "$(dirname "$0")/.." && pwd)"; command -v cygpath >/dev/null 2>&1 && T="$(cygpath -m "$T")"
. "$T/tools/env.sh"
body=$1; o=$2; MAX=${MAX:-12}; best=""; bestv=999
cur="$T/ref/$body/$o.png"; keep="$T/build/fal_accept_${body}_${o}.png"; [ -f "$cur" ] && cp "$cur" "$keep"
for f in "$T/ref/$body/$o".rejected-*.png "$keep"; do
  [ -f "$f" ] || continue
  cp "$f" "$cur"; "$PY" "$T/tools/align.py" "$body" "$o" --fit-box >/dev/null 2>&1
  v=$("$PY" -c "import json,sys;r=json.load(open(sys.argv[1]));print(max(x['bgkey_pct'] for x in r.values()))" "$T/build/${body}_${o}_align.json")
  "$PY" "$T/tools/fal_views.py" "$body" "$o" >/dev/null || { echo "$(basename "$f"): a view not repainted"; continue; }
  echo "$(basename "$f"): worst view $v % unpainted"
  if "$PY" -c "import sys;sys.exit(0 if float(sys.argv[1])<float(sys.argv[2]) else 1)" "$v" "$bestv"; then best=$f; bestv=$v; fi
done
if [ -n "$best" ] && "$PY" -c "import sys;sys.exit(0 if float(sys.argv[1])<=float(sys.argv[2]) else 1)" "$bestv" "$MAX"; then
  cp "$best" "$cur"; "$PY" "$T/tools/align.py" "$body" "$o" --fit-box >/dev/null
  echo "painted by fal-ai/nano-banana/edit: align.py fits it box to box (O20)" > "$T/ref/$body/$o.fitbox"
  echo "ACCEPT $body $o $(basename "$best") ($bestv %)"
else
  [ -f "$keep" ] && cp "$keep" "$cur" || rm -f "$cur"
  echo "NONE $body $o (best $bestv %)"
fi
rm -f "$keep"
