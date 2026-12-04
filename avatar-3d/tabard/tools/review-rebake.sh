#!/usr/bin/env bash
# Tabard art review: project a returned PAINT SHEET back onto its model — the usual bake, one piece at a time.
# Called by tools/review-import.mjs after it has written the artist's sheet into ref/ (as PNG).
#
#   tools/review-rebake.sh prop <prop id> [<trimmed copy id>,…|-] [align flags…]
#       ref/prop_<id>/paint.png → tools/align.py → tb_prop.py bake <id> (models/props/<id>.glb) → tb_relayout.py <id> when
#       data/relayout.json lists it (clean mesh + UVs, G21) → tb_trim.py for the
#       copies made from it (props.json trimOf, e.g. wpn_gsword_highland_2h) → banner_hide.py
#       (as tools/bake-props.sh, with the align step paint.mjs runs first)
#   tools/review-rebake.sh body <male|female> <outfit>
#       ref/<body>/<outfit>.png → tools/align.py → tb_bake.py <body> <outfit> → head_clean.py → robe_paint.py →
#       seam_clean.py (as tools/rebuild-body.sh) → models/<body>/<outfit>.webp (q88, as tools/publish.py, THIS outfit
#       only: the other atlases in build/ may be stale)
# Needs the build/ files of that piece (build/prop_<id>.blend + _views.json + _mask.png; build/<body>_*.blend,
# _views.json, _mask.png, _facemap.json, _skin_bake.png, _clay_shade.png): the importer copies missing ones from the
# main checkout first. Every Blender run takes the machine-wide lock (tools/env.sh). Prints RES lines.
set -uo pipefail
T="$(cd "$(dirname "$0")/.." && pwd)"
command -v cygpath >/dev/null 2>&1 && T="$(cygpath -m "$T")"
BL="$T/tools/blender"
. "$T/tools/env.sh"
what="${1:-}"; shift || true
case "$what" in
  prop)
    id="$1"; trims="${2:--}"; shift 2 || shift $#
    "$PY" "$T/tools/align.py" "prop_$id" paint "$@" | grep -E "^WARN" || true
    "$B" -b --python "$BL/tb_prop.py" -- bake "$id" 2>&1 | grep -E "^RES|Error|Traceback" || true
    # G21: a prop in data/relayout.json: the clean mesh + artist-friendly UVs, the new painting moved onto them
    if grep -q "\"$id\":" "$T/data/relayout.json" 2>/dev/null; then
      "$B" -b --python "$BL/tb_relayout.py" -- "$id" 2>&1 | grep -E "^RES|Error|Traceback" || true
    fi
    if [ "$trims" != "-" ]; then
      "$B" -b --python "$BL/tb_trim.py" -- ${trims//,/ } 2>&1 | grep -E "^RES|Error|Traceback" || true
    fi
    # no tb_prop.py sockets: a rebake changes the picture, not the mesh, so every place on the bodies stays the same
    for p in "$id" ${trims//,/ }; do [ "$p" != "-" ] && grep -q "\"$p\":" "$T/tools/banner_hide.py" && "$PY" "$T/tools/banner_hide.py" "$p"; done
    echo "RES rebaked prop $id"
    ;;
  body)
    body="$1"; outfit="$2"
    "$PY" "$T/tools/align.py" "$body" "$outfit" | grep -E "^WARN" || true
    "$B" -b --python "$BL/tb_bake.py" -- "$body" "$outfit" 2>&1 | grep -E "^RES .*seen|Error|Traceback" || true
    "$PY" "$T/tools/head_clean.py" "$body" | grep -E "Error|Traceback" || true
    rm -f "$T/build/${body}_${outfit}_robe_raw.png"   # fresh bake: robe_paint keeps a new untouched copy
    "$PY" "$T/tools/robe_paint.py" "$body" | grep -E "Error|Traceback" || true
    "$PY" "$T/tools/seam_clean.py" "$body" | grep -E "Error|Traceback" || true
    "$PY" - "$T" "$body" "$outfit" <<'EOF'
import os, sys
from PIL import Image
T, body, outfit = sys.argv[1:4]
src = os.path.join(T, "build", f"{body}_{outfit}_atlas.png"); out = os.path.join(T, "models", body, outfit + ".webp")
Image.open(src).convert("RGB").save(out, "WEBP", quality=88, method=6)
print("RES published", f"models/{body}/{outfit}.webp", os.path.getsize(out) // 1024, "KB")
EOF
    echo "RES rebaked body $body $outfit"
    ;;
  *) echo "usage: review-rebake.sh prop <id> [trims|-] [align flags…] | body <male|female> <outfit>" >&2; exit 2 ;;
esac
