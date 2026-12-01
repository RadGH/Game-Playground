#!/usr/bin/env bash
# A plain (no saddle, no harness) version of a fal.ai animal from its saddled one's OWN drawing, so the two swap 1:1:
#   1. FLUX Kontext edits the saddled reference picture (US$0.04)      → avatar-3d/fal/ref/<id>-plain-front.png
#   2. Tripo P1 makes the model from it (US$0.50)                      → avatar-3d/fal/models/<id>-plain-tripo/
#   3. free Blender steps: turn to front, 4,000 triangles, turn so the head is at the front, our four-leg rig
#                                                                       → avatar-3d/fal/models/final/<id>-plain.glb
#   faunakit/tools/plain-variant.sh camel           (done 2026-11-30, US$0.54)
#   faunakit/tools/plain-variant.sh riding-horse    (ready; needs US$0.54 on the fal account)
# The key is read from D:/playground/secrets/.env (FALAI_API_KEY) at run time and never printed. FAL_CAP (default: the
# spend so far + 0.60) stops it before it could go further. LOOK at shots/check/<id>-plain-rig.png: the head must be
# on the left (front = -Y in Blender); if not, run again with TURN=-90.
set -euo pipefail
id="$1"
HERE="$(cd "$(dirname "$0")/../.." && pwd)"; F="$HERE/avatar-3d/fal"; T="$HERE/faunakit/tools/blender"
BL="${BLENDER:-/c/Program Files/Blender Foundation/Blender 2.93/blender.exe}"
TURN="${TURN:-90}"
declare -A PROMPT=(
  [camel]="Remove the woven saddle blanket, all the tassels, the rope halter and the bridle from the camel, so it is a plain natural wild camel with nothing on it. Keep everything else exactly the same: the same camel, the same pose and three-quarter view, the same proportions, legs, head and tail, the same sandy fur colours and hand-painted game-art style, the same plain light-grey background. Where the blanket was, show the bare one-humped back with the same shaggy darker fur on top of the hump."
  [riding-horse]="Remove the saddle, the saddle blanket, the stirrups and their straps, the girth, the bridle and the reins from the horse, so it is a plain natural wild horse with nothing on it. Keep everything else exactly the same: the same horse, the same pose and three-quarter view, the same proportions, legs, head, mane and tail, the same glossy chestnut coat with its white socks and white blaze, the same hand-painted game-art style, the same plain light-grey background. Where the saddle was, show the bare back and barrel with the same chestnut coat."
)
[ -n "${PROMPT[$id]:-}" ] || { echo "no edit prompt for $id"; exit 2; }
cd "$F"
export FALAI_API_KEY="$(grep -E '^\s*(export\s+)?FALAI_API_KEY\s*=' /d/playground/secrets/.env | head -1 | sed -E "s/^[^=]*=\s*['\"]?([^'\" ]+).*/\1/")"
CAP="${FAL_CAP:-$(node -e "console.log((require('./data/spend.json').total + 0.6).toFixed(2))")}"
input=$(node -e "console.log(JSON.stringify({ image_url: '@ref/$id.png', prompt: process.argv[1], output_format: 'png' }))" "${PROMPT[$id]}")
FAL_CAP=$CAP node tools/fal-job.mjs fal-ai/flux-pro/kontext "$id-plain-edit" --price 0.04 --tag faunakit-plain --input "$input" --note "$id-plain: the saddled reference with the tack removed (FLUX Kontext edit)"
cp models/$id-plain-edit/images.0-*.png "ref/$id-plain-front.png"
FAL_CAP=$CAP node tools/fal-job.mjs tripo3d/p1/image-to-3d "$id-plain-tripo" --price 0.50 --tag faunakit-plain --input "{\"image_url\":\"@ref/$id-plain-front.png\",\"face_limit\":4000,\"texture\":true}" --note "$id-plain: Tripo P1 textured, face_limit 4000 (plain, from the edited reference)"
mkdir -p models/upright shots/check
"$BL" -b -Y -P "$T/run_compat.py" -- "$F/tools/blender/face_front.py" "$F/models/$id-plain-tripo/model_mesh-model.glb" "$F/models/upright/$id-plain-tripo-hi.glb" -90 | grep FRONT
"$BL" -b -Y -P "$T/run_compat.py" -- "$F/tools/blender/lowpoly.py" "$F/models/upright/$id-plain-tripo-hi.glb" "$F/models/upright/$id-plain-tripo.glb" 4000 | grep LOWPOLY
"$BL" -b -Y -P "$T/turnz.py" -- "$F/models/upright/$id-plain-tripo.glb" "$F/models/upright/$id-plain-turned.glb" "$TURN" | grep TURNED
"$BL" -b -Y -P "$T/run_compat.py" -- "$F/tools/blender/quad_rig.py" "$F/models/upright/$id-plain-turned.glb" "$F/models/final/$id-plain.glb" --straighten --shot "$F/shots/check/$id-plain-rig.png" | grep QUADRIG
echo "MADE models/final/$id-plain.glb — look at shots/check/$id-plain-rig.png, then: node --test faunakit/tests/rigs.test.mjs (after adding a rigs.json row)"
