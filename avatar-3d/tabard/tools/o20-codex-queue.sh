#!/usr/bin/env bash
# O20 civilian clothing tiers — the paintings the cheap fal image model could not make (it left a side view unpainted, drew a
# different outfit in the side views, or redrew the figure at another size), queued for Codex when its image limit resets
# (Dec 10). Run in Git Bash from anywhere:  bash avatar-3d/tabard/tools/o20-codex-queue.sh [paint|bake|all]
# Each painting: `node tools/paint.mjs <body> <outfit>` (Codex, ~1-2.5 min, two at a time) — it removes a .fitbox marker
# so the painting is aligned the normal way. Then the bake (Blender, takes the heavy-job lock), the colours, the wip flags.
# LOOK at every ref/<body>/<outfit>.png before baking (all four figures dressed, the same outfit from every side).
set -uo pipefail
T="$(cd "$(dirname "$0")/.." && pwd)"; cd "$T"
# body paintings still missing (outfit: bodies)
MISSING_MALE="civ_finecoat civ_embroidered civ_shift civ_wooldress civ_finegown civ_velvetgown civ_silkgown"
MISSING_FEMALE="civ_velvetcoat civ_staterobe civ_shift civ_wooldress civ_finegown civ_velvetgown civ_silkgown"
# props still missing a painting (old four-view route; belts use paint-sheet v2: paint2.mjs prop <id> --codex)
# the four neck pieces: the cheap model re-laid their wide, short sheet out as two big views (old route) and redrew the thin
# chains on the zoomed v2 sheets; Codex paints the old four-view sheet (ref/prop_<id>/base.png, rebuilt 2026-12-08)
PROPS_OLD="${PROPS_OLD:-neck_civ_kerchief neck_civ_chain neck_civ_jewel neck_civ_fur}"
PROPS_V2="${PROPS_V2:-}"
what=${1:-all}
if [ "$what" = paint ] || [ "$what" = all ]; then
  pair() { node tools/paint.mjs "$1" "$2" --again > "build/o20_codex_$1_$2.log" 2>&1; echo "$1 $2: $(tail -1 "build/o20_codex_$1_$2.log")"; }
  set -- $MISSING_MALE; for o in "$@"; do pair male "$o" & [ $(jobs -r | wc -l) -ge 2 ] && wait -n; done; wait
  set -- $MISSING_FEMALE; for o in "$@"; do pair female "$o" & [ $(jobs -r | wc -l) -ge 2 ] && wait -n; done; wait
  for p in $PROPS_OLD; do node tools/paint.mjs prop "$p" --again | tail -1; done
  for p in $PROPS_V2; do node tools/paint2.mjs prop "$p" --codex && . tools/env.sh && "$PY" tools/paint2.py adopt "prop_$p" paint; done
fi
if [ "$what" = bake ] || [ "$what" = all ]; then
  . tools/env.sh
  ALL=$(echo $MISSING_MALE $MISSING_FEMALE | tr ' ' '\n' | sort -u | tr '\n' ' ')
  bash tools/bake-outfits.sh $ALL
  [ -n "$PROPS_OLD$PROPS_V2" ] && bash tools/bake-props.sh $PROPS_OLD $PROPS_V2 && node tests/qa-mesh.mjs $PROPS_OLD $PROPS_V2
  "$PY" tools/trades_dye.py outfits $ALL
  node tools/civil-wardrobe.mjs            # clears wip from every outfit whose two paintings now exist
  node tests/tiers-shots.mjs                # shots/clothing-tiers/ again; then tools/qa.sh and npm run test:unit
fi
