#!/usr/bin/env bash
# Tabard: bake painted props (aligned paintings from tools/paint.mjs) into models/props/<id>.glb, one locked Blender
# run each, then their places on both bodies (sockets).   tools/bake-props.sh <id…>
set -uo pipefail
T="$(cd "$(dirname "$0")/.." && pwd)"
command -v cygpath >/dev/null 2>&1 && T="$(cygpath -m "$T")"
. "$T/tools/env.sh"
for p in "$@"; do
  "$B" -b --python "$T/tools/blender/tb_prop.py" -- bake "$p" 2>&1 | grep -E "^RES|seen|Error|Traceback" || true
done
"$B" -b --python "$T/tools/blender/tb_prop.py" -- sockets 2>&1 | grep -E "^RES sockets|Error" | cut -c1-60 || true
