# Tabard model workflow — how a character model is made AND checked

Owner 2026-11-22: "Save this workflow and maintain it for future model generation, we will build on it." Direction:
**Tabard for the main (player) characters** — gear swaps per slot; **fal.ai (`avatar-3d/fal/`) for monsters** — one
model each, no custom gear. Keep this file current whenever a step changes (it is the checklist a new model follows).

## 0. Inputs
- A base body: rigged on the 65-bone UE-style skeleton the CC0 animation library uses (Quaternius Universal Base
  Characters today). A new race (goblin, dwarf…) needs a body on the same skeleton, so every clip plays.
- The owner's reference sheet (ChatGPT): proportions and look. Turn its proportions into `data/proportions.json`
  targets (heads tall, hand length, shoulder width…) BEFORE building — that is what step 5 checks against.

## 1. Body (Blender, headless) — `tools/blender/`
`tb_body.py` (reshape, smooth, decimate; knobs in `data/shapes.json`) → `tb_uv.py` (joint cuts, one texture box per
body part, `data/regions.json`) → `tb_geo.py` (swap-in pieces: robe, cuffs; knobs at the top of the file) →
`tb_fit.py` (size changes AFTER painting: moves points only, keeps triangles and texture layout, so the paintings
still fit — `shapes.json <body>.fit`).

## 2. Paint (Codex)
`tb_sheet.py` + `tools/sheet.py` clay sheet → `node tools/paint.mjs <body> <outfit>` (skin first; outfits edit the
skin painting; alignment gate retries) → `tools/align.py`. Props: `tb_prop.py build`, sheet, `paint.mjs prop <id>`.
Rules learned: a thin part must have points INSIDE its faces (a bare box's corners all sit on the outline and get
trimmed — round 2 helm plume); a part the painter draws (plume, crest) must exist in the model at that size; use
`fitWidth` in props.json when the painter's height varies.

## 3. Bake + export
`tools/rebuild-body.sh <body…>` = swap-in pieces → fit → align + bake every painted outfit → export → prop places →
publish textures (≈1 min for both bodies; `SKIP_BAKE=1` for a mesh-only try). Props: `tb_prop.py bake <id>`, then
`tb_prop.py sockets`. The bake treats the pre-fit hands as blockers (the painter drew them bigger).

## 4. QA — `tools/qa.sh` (≈6 min, dev server 8401 must be up). NEVER skip; `npm run test:unit` fails without it.
| Check | Tool | Catches |
|---|---|---|
| Mesh health | `tb_qa.py` | holes, inside-out faces, loose bits, stray objects |
| Proportions | `tb_measure.py` vs `data/proportions.json` | oversized hands, wrong head count, shoulders |
| Poke-through | `tests/qa-poke.mjs` | body through robe/cuffs in every clip; saves `build/qa_poke_*.png` at the worst moment, poking points in red |
| Turntables | `tests/qa-shots.mjs` | 9 angles × idle/walk per body × outfit → `shots/qa/` |
Then **look at every `shots/qa/*.png`**: numbers can't judge paint smears, props by the face, a cape sticking out.
Write each finding into the round's checklist, fix, rebuild, re-run. Send the owner before/after pictures.

## 5. What Claude can and cannot judge alone
- Alone, with a check: holes, see-through, poke-through, paint on the wrong part, props floating or inside the body,
  proportions against a written target.
- With a hint: whether proportions/posture *look* right — needs the owner's reference turned into numbers.
- Only the owner: taste ("too muscular", "WoW enough"). That is what the page's feedback button is for.

## Known limits (round 2, 2026-11-22)
- One-piece robe: a running heel kick / deep lunge still shows the ankle through the back (ceilings in qa-poke.mjs).
  Fix if wanted: a split skirt (front + back flaps).
- Pale streaks on leg sides and the woman's robe picking up the trouser seams: from the round-1 paintings; needs a
  repaint (robe as its own painting).
- Woman's shoulder joints are narrower than the reference (1.21 vs ~1.35 head-heights); widening means moving the
  skeleton — owner to decide.
