#!/usr/bin/env bash
# Tabard: build props (model + 4 clay views + head checks) and their paint-over sheets, one Blender run each (locked).
#   tools/build-props.sh <id…>          CLAY=1 also writes a grey stand-in model (look before painting)
set -uo pipefail
T="$(cd "$(dirname "$0")/.." && pwd)"
command -v cygpath >/dev/null 2>&1 && T="$(cygpath -m "$T")"
. "$T/tools/env.sh"
for p in "$@"; do
  "$B" -b --python "$T/tools/blender/tb_prop.py" -- build "$p" 2>&1 | grep -E "^(RES|POKE|EYES|FIT)|Error|Traceback|line [0-9]+" || true
  "$PY" "$T/tools/sheet.py" "prop_$p" | tail -1
  [ -z "${CLAY:-}" ] || "$B" -b --python "$T/tools/blender/tb_prop.py" -- clay "$p" 2>&1 | grep -E "^RES|Error" || true
done
