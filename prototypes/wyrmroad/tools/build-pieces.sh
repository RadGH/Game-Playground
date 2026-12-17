#!/usr/bin/env bash
# Wyrmroad R6b: build the street's painted pieces (models/street-pieces.glb: Ossmara's dorsal plates, the bells) in Blender
# on the Dungeon Kit's atlas — takes the machine-wide heavy-job lock and 4 CPU threads (avatar-3d/tabard/tools/env.sh).
#   prototypes/wyrmroad/tools/build-pieces.sh        then: node prototypes/wyrmroad/tests/qa-pieces.mjs
set -e
cd "$(dirname "$0")/../../.."
source avatar-3d/tabard/tools/env.sh
LOG=$(tb_blender -b --factory-startup -P prototypes/wyrmroad/tools/blender/wr_pieces.py 2>&1)
echo "$LOG" | grep -q WR_PIECES && echo "$LOG" | grep WR_PIECES || { echo "$LOG" | tail -25; exit 1; }
