# Tabard: find Blender and a Python with numpy + Pillow + scipy, on Linux or Windows (Git Bash). Sourced by
# tools/rebuild-body.sh and tools/qa.sh; sets $B (blender) and $PY (python).
#   BLENDER=/path/to/blender   overrides the search (needs Blender 5.2: the build/*.blend files are 5.2 files)
#   PYTHON=/path/to/python     overrides the Python search
# Search order: $BLENDER, ~/opt/blender/blender (the old Linux VM), D:/blender/blender-5.2*/blender.exe (this Windows PC,
# installed 2026-12-01), the newest "C:/Program Files/Blender Foundation/Blender 5.*", then `blender` on PATH.
# Python: $PYTHON, python3/python on PATH if it imports the three, else Blender's own Python (on the Windows PC Pillow
# and scipy were pip-installed into it — see README "Rebuild").
_tb_pick_blender() {
  [ -n "${BLENDER:-}" ] && { echo "$BLENDER"; return; }
  [ -x ~/opt/blender/blender ] && { echo ~/opt/blender/blender; return; }
  local c
  c="$(ls -d /d/blender/blender-5.*/blender.exe /c/Program\ Files/Blender\ Foundation/Blender\ 5.*/blender.exe 2>/dev/null | sort -rV | head -1)"
  [ -n "$c" ] && { echo "$c"; return; }
  command -v blender 2>/dev/null && return
  echo "tabard: no Blender 5.x found (set BLENDER=...)" >&2; return 1
}
TB_BLENDER_EXE="$(_tb_pick_blender)" || exit 1
# One heavy job at a time on the PC (owner 2026-12-01, two lockups): every Blender run waits for the machine-wide lock
# (tools/browser-guard.cjs — the same one headless browsers take) and uses at most 4 of the 8 CPU threads.
# "$B" still works everywhere: it names this function. TB_BLENDER_THREADS=0 = all threads.
_TB_GUARD="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../tools" && pwd)/browser-guard.cjs"
command -v cygpath >/dev/null 2>&1 && _TB_GUARD="$(cygpath -m "$_TB_GUARD")"
tb_blender() {
  if command -v node >/dev/null 2>&1 && [ -f "$_TB_GUARD" ]; then
    node "$_TB_GUARD" run -- "$TB_BLENDER_EXE" -t "${TB_BLENDER_THREADS:-4}" "$@"
  else
    "$TB_BLENDER_EXE" -t "${TB_BLENDER_THREADS:-4}" "$@"
  fi
}
B=tb_blender
_tb_py_ok() { "$1" -c "import numpy, PIL, scipy" >/dev/null 2>&1; }
if [ -n "${PYTHON:-}" ]; then PY="$PYTHON"
else
  PY=""
  for c in python3 python; do
    if command -v "$c" >/dev/null 2>&1 && _tb_py_ok "$c"; then PY="$c"; break; fi
  done
  if [ -z "$PY" ]; then
    c="$(ls -d "$(dirname "$TB_BLENDER_EXE")"/5.*/python/bin/python* 2>/dev/null | grep -E 'python(3(\.[0-9]+)?)?(\.exe)?$' | head -1)"
    [ -n "$c" ] && _tb_py_ok "$c" && PY="$c"
  fi
  [ -n "$PY" ] || { echo "tabard: no Python with numpy + Pillow + scipy (set PYTHON=...)" >&2; exit 1; }
fi

# Windows: Python reads files as cp1252 by default; the data files are UTF-8
export PYTHONUTF8=1
