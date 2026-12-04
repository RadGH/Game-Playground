#!/usr/bin/env bash
# Tabard: bake just these outfit paintings on both bodies (align, bake, the clean head box copied in, publish only their
# atlases) — the quick path for new outfits; tools/rebuild-body.sh re-bakes every outfit.
#   tools/bake-outfits.sh <outfit…>        (farm wardrobe 2026-12-03)
set -euo pipefail
T="$(cd "$(dirname "$0")/.." && pwd)"
command -v cygpath >/dev/null 2>&1 && T="$(cygpath -m "$T")"
. "$T/tools/env.sh"
for body in male female; do
  for o in "$@"; do
    [ -f "$T/ref/$body/$o.png" ] || { echo "no painting ref/$body/$o.png"; continue; }
    "$PY" "$T/tools/align.py" "$body" "$o" | grep -E "^WARN" || true
    "$B" -b --python "$T/tools/blender/tb_bake.py" -- "$body" "$o" 2>&1 | grep -E "^RES .*seen|Error" || true
  done
  "$PY" "$T/tools/head_clean.py" "$body" >/dev/null
  "$PY" "$T/tools/robe_paint.py" "$body"
  "$PY" "$T/tools/shin_fill.py" "$body" "$@"   # inner shins between the legs: no boot colour up the trousers
  for o in "$@"; do
    [ -f "$T/build/${body}_${o}_atlas.png" ] || continue
    "$PY" -c "from PIL import Image; Image.open('$T/build/${body}_${o}_atlas.png').convert('RGB').save('$T/models/$body/$o.webp', 'WEBP', quality=88, method=6)"
    echo "models/$body/$o.webp"
  done
done
