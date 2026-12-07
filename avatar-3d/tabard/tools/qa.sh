#!/usr/bin/env bash
# Tabard QA — run after ANY model change (body, swap-in piece, prop, fit, bake). Every check, one report:
#   1. mesh health  (tools/blender/tb_qa.py)       body closed, no holes / inside-out / loose bits
#   2. proportions  (tools/blender/tb_measure.py)  against data/proportions.json (owner's reference sheets)
#   3. poke-through (tests/qa-poke.mjs)            body through robe / cuffs while animating (needs dev server 8401)
#   4. turntables   (tests/qa-shots.mjs)           9-angle contact sheets per body x outfit x idle/walk -> shots/qa/
#   6. animation    (tests/qa-anim.mjs)            every clip + the game's clip chains: pops, T-pose leaks (weights
#                                                  under 1), anything moving while a held clip lies still
#   7. hair (tests/qa-hair.mjs)                    every style x body, front/side/back -> shots/qa/hair_<body>.png;
#                                                  hair through any 'under' head item (both bodies) -> report key hairHats;
#                                                  swinging hair + capes stay sane (frame rates, hitch, teleport) -> hairPhysics
#  14. beards + hair extras (tests/qa-beard.mjs, O15) every beard with volume + every hair extra under every head item,
#                                                  both bodies, idle / talk / attack / run: 0 mm through the item; a closed
#                                                  face cover shows no beard -> report key beards
#  15. combos (tests/qa-combos.mjs, O18)          pieces worn TOGETHER, both bodies, idle / walk / run / attack / cast / sit:
#                                                  capes x long hair x extras x quivers / back weapons x head items (open +
#                                                  closed) x beards x scarf x shoulder pieces: crossings (mm), flicker, capes off
#                                                  the back, stretch; per class within data/qa/combo-ceilings.json -> key combos
#   9. capes (tests/qa-cape-cloth.mjs)           cape cloth v2: points inside the body in run / turn / stop / attacks /
#                                                  gale, old vs new cloth, both grids -> report key capes
#   8. shoulder guards (tests/qa-pauldron-gap.mjs) every pad's inner edge on the shoulder, pads not sunk in the body
#                                                  (idle / run / attack, both bodies) -> report key pauldrons
#  10. held items (tests/qa-grip.mjs, tests/qa-held-poke.mjs) every held item's handle through the closed fist (both bodies,
#                                                  idle + attack, ≤ 1.2 cm -> report key grip); lanterns + tomes clear of the body
#                                                  (report key heldPoke)
#  13. belts on the waistline (tests/qa-waist.mjs) every set with a belt, both bodies: the painted waistline (shirt -> trousers)
#                                                  under the belt's top or within 2 cm over it (O11) -> report key waist
#  11. mesh faults (tests/qa-mesh.mjs)           faces on top of each other, slivers, broken edges in every prop: any prop
#                                                  with a fault fails (data/relayout.json optOut skipped) -> meshClean
#  12. rebuild (tests/qa-rebuild.mjs)            the strap props built again from data (no bake) are as clean -> rebuildClean
#   5. item close-ups (tests/qa-props.mjs)         every helm/hat/pauldron/cape/shield/weapon (fal ones too), 4 angles,
#                                                  one sheet per slot per body -> shots/qa/props_<slot>_<body>.png
# Writes data/qa/report.json with each model file's hash; tests/data.test.js fails when the report is missing, has a
# failure, or was made for different model files (so a rebuild without a QA run is caught).
# Head props: tb_prop.py build also prints POKE (head points through the helm, both bodies) -> build/prop_<id>_poke.json.
# Then LOOK at shots/qa/*.png (and build/qa_poke_*.png for any poke failure) — the numbers can't judge looks.
set -uo pipefail
T="$(cd "$(dirname "$0")/.." && pwd)"; P="$(cd "$T/../.." && pwd)"
command -v cygpath >/dev/null 2>&1 && T="$(cygpath -m "$T")"
. "$T/tools/env.sh"   # $B = Blender, $PY = Python (Linux VM or Windows PC)
BODIES="${BODIES:-male female}"
for b in $BODIES; do
  "$B" -b --python "$T/tools/blender/tb_qa.py" -- "$b" 2>&1 | grep "^QACHECK"
  "$B" -b --python "$T/tools/blender/tb_measure.py" -- "$b" 2>&1 | grep "^MEASURE"
done
(cd "$P" && node avatar-3d/tabard/tests/qa-poke.mjs "${BODIES// /,}") ; POKE=$?
for b in $BODIES; do (cd "$P" && node avatar-3d/tabard/tests/qa-anim.mjs "$b" --json "avatar-3d/tabard/build/qa_anim_$b.json" | tail -3); done
[ -n "${NO_SHOTS:-}" ] || (cd "$P" && node avatar-3d/tabard/tests/qa-shots.mjs avatar-3d/tabard/shots/qa "${BODIES// /,}" >/dev/null && echo "turntables -> shots/qa/")
# hair: every style x both bodies front/side/back -> shots/qa/hair_<body>.png, and hair under every 'under' head item
(cd "$P" && node avatar-3d/tabard/tests/qa-hair.mjs avatar-3d/tabard/shots/qa "${BODIES// /,}" "${NO_SHOTS:+hats,physics}${NO_SHOTS:-sheet,hats,physics}" | grep -E "^hair|ERRORS")
# O15: beards + hair extras through head items (the same model under another name is checked once)
(cd "$P" && rm -f avatar-3d/tabard/build/qa_beard.json && node avatar-3d/tabard/tests/qa-beard.mjs "${BODIES// /,}" idle,talk,attack,run | grep -E "^beards|ERRORS")
# O18: pieces worn together (~12 min: 160 mixed combos + the rigid neighbours in full, per body)
(cd "$P" && rm -f avatar-3d/tabard/build/qa_combos.json && node avatar-3d/tabard/tests/qa-combos.mjs | grep -E "^combos|ERRORS")
(cd "$P" && PAULDRON_JSON=avatar-3d/tabard/build/qa_pauldron.json node avatar-3d/tabard/tests/qa-pauldron-gap.mjs | tail -1)
# O11: belts on the painted waistline (both bodies, every set with a belt; js/waist-seat.js seats included)
(cd "$P" && rm -f avatar-3d/tabard/build/qa_waist.json && WAIST_JSON=avatar-3d/tabard/build/qa_waist.json node avatar-3d/tabard/tests/qa-waist.mjs | tail -1)
# capes (F4 cloth v2): cape points inside the body through the new run, a turn, a stop, spin / two-hand / bow attacks and a gale
(cd "$P" && node avatar-3d/tabard/tests/qa-cape-cloth.mjs numbers | grep -E "^capes|ERRORS")
(cd "$P" && GRIP_JSON=avatar-3d/tabard/build/qa_grip.json node avatar-3d/tabard/tests/qa-grip.mjs all | tail -1)
(cd "$P" && HELD_JSON=avatar-3d/tabard/build/qa_held_poke.json node avatar-3d/tabard/tests/qa-held-poke.mjs | tail -1)
# mesh faults (G21): every prop's .glb -> build/qa_mesh.json; EVERY prop must have none (data/relayout.json optOut ones are
# skipped) since the 2026-12-04 rollout
(cd "$T" && rm -f build/qa_mesh.json && node tests/qa-mesh.mjs --json build/qa_mesh.json | grep -E "^meshClean")
# a REBUILD of the strap props (boot cuffs, bracers) must be as clean as the committed files (P3d) -> rebuildClean
(cd "$T" && rm -f build/qa_rebuild.json && REBUILD_JSON=build/qa_rebuild.json node tests/qa-rebuild.mjs | grep -E "^rebuildClean")
[ -n "${NO_SHOTS:-}" ] || (cd "$P" && node avatar-3d/tabard/tests/qa-props.mjs avatar-3d/tabard/shots/qa "${BODIES// /,}" | tail -1 && echo "item close-ups -> shots/qa/props_*.png")
"$PY" - "$T" <<'PY'
import json, os, sys, hashlib, glob
T = sys.argv[1]; B = os.path.join(T, "build")
h = lambda p: hashlib.sha1(open(p, "rb").read()).hexdigest()[:12]
models = sorted(glob.glob(os.path.join(T, "models", "*.glb")) + glob.glob(os.path.join(T, "models", "props", "*.glb")) + glob.glob(os.path.join(T, "models", "*", "*.webp")))
rep = {"_doc": "Written by tools/qa.sh. tests/data.test.js checks every entry passed and the hashes match the model files.",
       "models": {os.path.relpath(p, T): h(p) for p in models if "_asis" not in p}, "mesh": {}, "proportions": {}, "poke": []}
for b in ("male", "female"):
    q = os.path.join(B, f"qa_{b}.json"); m = os.path.join(B, f"measure_{b}.json")
    if os.path.exists(q): rep["mesh"][b] = {k: v["ok"] for k, v in json.load(open(q)).items()}
    if os.path.exists(m): rep["proportions"][b] = json.load(open(m))
rep["anim"] = {}
for b in ("male", "female"):
    a = os.path.join(B, f"qa_anim_{b}.json")
    if os.path.exists(a): rep["anim"][b] = json.load(open(a)).get("ok", False)
hh = os.path.join(B, "qa_hair_hats.json")
if os.path.exists(hh): rep["hairHats"] = json.load(open(hh)).get("ok", False)
cb = os.path.join(B, "qa_combos.json")
if os.path.exists(cb): rep["combos"] = json.load(open(cb)).get("ok", False)
bd = os.path.join(B, "qa_beard.json")
if os.path.exists(bd): rep["beards"] = json.load(open(bd)).get("ok", False)
hp = os.path.join(B, "qa_hair_physics.json")
if os.path.exists(hp): rep["hairPhysics"] = json.load(open(hp)).get("ok", False)
cc = os.path.join(B, "qa_capes.json")
if os.path.exists(cc): rep["capes"] = json.load(open(cc)).get("ok", False)
mc = os.path.join(B, "qa_mesh.json")
if os.path.exists(mc): rep["meshClean"] = json.load(open(mc)).get("clean", {}).get("ok", False)
rb = os.path.join(B, "qa_rebuild.json")
if os.path.exists(rb): rep["rebuildClean"] = json.load(open(rb)).get("ok", False)
for key, fn in (("grip", "qa_grip.json"), ("heldPoke", "qa_held_poke.json")):
    f_ = os.path.join(B, fn)
    if os.path.exists(f_): rep[key] = json.load(open(f_)).get("ok", False)
qw = os.path.join(B, "qa_waist.json")
if os.path.exists(qw): rep["waist"] = json.load(open(qw)).get("ok", False)
pp = os.path.join(B, "qa_pauldron.json")
if os.path.exists(pp): rep["pauldrons"] = json.load(open(pp)).get("ok", False)
pk = os.path.join(B, "qa_poke.json")
if os.path.exists(pk): rep["poke"] = [{k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()} for r in json.load(open(pk))]
os.makedirs(os.path.join(T, "data", "qa"), exist_ok=True)
json.dump(rep, open(os.path.join(T, "data", "qa", "report.json"), "w"), indent=1)
bad = [f"mesh {b}/{k}" for b, d in rep["mesh"].items() for k, ok in d.items() if not ok] + \
      [f"proportion {b}/{k}" for b, d in rep["proportions"].items() for k, v in d.items() if not v["ok"]] + \
      [f"poke {r['body']}/{r['piece']}/{r['clip']}" for r in rep["poke"] if not r["ok"]] + \
      [f"animation {b}" for b, ok in rep["anim"].items() if not ok] + \
      (["hair through headwear (build/qa_hair_hats.json)"] if rep.get("hairHats") is False else []) + \
      (["hair/cloth physics (build/qa_hair_physics.json)"] if rep.get("hairPhysics") is False else []) + \
      (["beard / hair extra through headwear (build/qa_beard.json)"] if rep.get("beards") is False else []) + \
      (["pieces worn together over their ceilings (build/qa_combos.json)"] if rep.get("combos") is False else []) + \
      (["shoulder guards (build/qa_pauldron.json)"] if rep.get("pauldrons") is False else []) + \
      (["belts off the painted waistline (build/qa_waist.json)"] if rep.get("waist") is False else []) + \
      (["capes (build/qa_capes.json)"] if rep.get("capes") is False else []) + \
      (["held items: handle off the fist (build/qa_grip.json)"] if rep.get("grip") is False else []) + \
      (["held items in the body (build/qa_held_poke.json)"] if rep.get("heldPoke") is False else []) +       (["mesh faults on a cleaned prop (build/qa_mesh.json clean)"] if rep.get("meshClean") is False else []) + \
      (["a rebuilt strap prop has mesh faults (build/qa_rebuild.json)"] if rep.get("rebuildClean") is False else [])
print("QA report: data/qa/report.json —", "ALL PASS" if not bad else "FAILURES: " + ", ".join(bad))
PY
