#!/usr/bin/env bash
# Dungeon Kit K4: build the painted pieces (models/props.glb) in Blender — takes the machine-wide heavy-job lock
# (tools/browser-guard.cjs) and 4 CPU threads, like every Blender run on this PC (avatar-3d/tabard/tools/env.sh).
#   dungeonkit/tools/build-props.sh [<id>…]       then: node dungeonkit/tests/qa-props.mjs
set -e
cd "$(dirname "$0")/../.."
source avatar-3d/tabard/tools/env.sh
LOG=$(tb_blender -b --factory-startup -P dungeonkit/tools/blender/dk_props.py -- "$@" 2>&1)
echo "$LOG" | grep -q DK_PROPS && echo "$LOG" | grep DK_PROPS || { echo "$LOG" | tail -25; exit 1; }
