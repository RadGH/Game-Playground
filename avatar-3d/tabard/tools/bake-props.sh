#!/usr/bin/env bash
# Tabard: bake painted props (aligned paintings from tools/paint.mjs) into models/props/<id>.glb, one locked Blender
# run each, then their places on both bodies (sockets).   tools/bake-props.sh <id…>
set -uo pipefail
T="$(cd "$(dirname "$0")/.." && pwd)"
command -v cygpath >/dev/null 2>&1 && T="$(cygpath -m "$T")"
. "$T/tools/env.sh"
for p in "$@"; do
  "$B" -b --python "$T/tools/blender/tb_prop.py" -- bake "$p" 2>&1 | grep -E "^RES|seen|Error|Traceback" || true
  # G21 (default for every prop since 2026-12-04): the clean mesh + artist-friendly UVs, the painting moved onto them.
  # tb_relayout.py itself skips a prop that data/relayout.json optOut names (with its reason)
  "$B" -b --python "$T/tools/blender/tb_relayout.py" -- "$p" 2>&1 | grep -E "^RES|Error|Traceback" || true
done
"$B" -b --python "$T/tools/blender/tb_prop.py" -- sockets 2>&1 | grep -E "^RES sockets|Error" | cut -c1-60 || true
# raised studs / ridges that hide under a banner (tools/banner_hide.py JOBS): split again after a fresh bake
for p in "$@"; do grep -q "\"$p\":" "$T/tools/banner_hide.py" && "$PY" "$T/tools/banner_hide.py" "$p"; done
true
