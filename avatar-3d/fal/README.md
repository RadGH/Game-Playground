# fal.ai characters — a paid picture-to-3D test

**Status:** test 2 done 2026-11-22: **complete goblin enemies** (Enemies tab) — warrior (Rodin AND Tripo, to compare), rogue and shaman (Tripo), each one model with clothes made in, a meaner face, its own separate weapon, every free clip incl. get hit / fall down. US$8.20 spent of the US$10 cap. Test 1 (same day): A man, a woman and a goblin made with fal.ai, rigged and moved onto the free animation skeleton. Four armour sets (cloth, leather, mail, plate; 5 pieces each) fitted to every body and swappable piece by piece. Seven weapons held in the hand. US$5.20 spent of a US$10 cap.
**Play:** `avatar-3d/fal/index.html` on the dev server (8401) or stable (8400): Dressing room, Makers (the same man from three services), Costs.
**Next:** owner picks the maker for enemies (Tripo looked best on the man and on the goblins); then a dragon test is proposed (Tripo quadruped rig + added wing bones + spring-bone tail; clips by hand). Test-1 next steps: If kept: goblin-shaped head gear and clothes (one more $0.30 sheet each); cut each item's texture down to its own part of the sheet (files are ~0.5 MB because each carries the whole sheet's texture); finger bones (rig with `include_fingers`) so hands close on grips.
**Parked:** game adoption (nothing uses these yet); more armour sets; capes; the remaining Chibi 2.6 catalog.

## What this tests

The owner wants WoW-style characters: very low poly, rich hand-painted textures, and above all **armour and weapons
that can be swapped**. Meshy alone came out too realistic, and per-model prices add up. This folder checks whether
the fal.ai model marketplace can make that look cheaply, end to end:
redrawn reference picture → 3D model → rig → free animation clips → fitted, swappable armour → review page.

## Endpoints and prices (checked on each model's fal page, 2026-11-22)

| Job | fal endpoint | Price | Used for |
|---|---|---|---|
| Picture → 3D | `fal-ai/hyper3d/rodin/v2` | $0.40 per model (`4K Quad`, A-pose flag, up to 5 views) | **all three bodies** (picked) |
| Picture → 3D | `tripo3d/p1/image-to-3d` | $0.50 textured ($0.40 without), `face_limit` 48–20000 | man, comparison only |
| Picture → 3D | `fal-ai/hunyuan3d-v3/image-to-3d` | $0.45 LowPoly + $0.15 multi-view | man, comparison only |
| Picture → 3D | `fal-ai/trellis-2` | $0.25 (512) / $0.30 (1024) / $0.35 (1536) | **all armour and weapons**, 4 items per picture |
| Picture → 3D | `fal-ai/meshy/v6/image-to-3d` | $0.80 | not used (price; Meshy look) |
| Rig | `fal-ai/meshy/rigging` | $0.20 ($0.32 with one animation) | **all three bodies**, `skeleton_template: ue5_mannequin` |
| Rig | `fal-ai/tripo3d/rig` | $0.30 | not used |

Every paid call is in `data/spend.json` (endpoint, inputs, price, request id, files, seconds); the page's Costs tab reads it.

| Paid job | Endpoint | Price |
|---|---|---|
| male-rodin / female-rodin / goblin-rodin | rodin v2 | 3 × $0.40 |
| male-tripo | tripo P1 | $0.50 |
| male-hunyuan | hunyuan3d v3 | $0.60 |
| male-rig / female-rig / goblin-rig | meshy rigging | 3 × $0.20 |
| test-trellis-plate4 (4 plate pieces, kept) | trellis-2 512 | $0.25 |
| test-trellis-platechest (one piece alone, test only) | trellis-2 512 | $0.25 |
| sheet-cloth, sheet-mix1/2/3, sheet-weapons1/2 | trellis-2 1024 | 6 × $0.30 |
| **Total** | | **$5.20** |

## Results

| Model | Triangles | File |
|---|---|---|
| Man / woman / goblin (body, rigged, 1 painted 2048 texture) | 7,746 / 7,846 / 7,640 | 460 / 465 / 413 KB |
| Armour pieces (20) | 1,370 – 5,778 (most 2,500 – 4,000) | 230 – 940 KB each, per body |
| Weapons + shield (7) | 1,998 – 4,857 | 330 – 490 KB |
| A fully dressed character with sword and shield | ~20,000 – 23,000 | 9 – 10 draw calls |
| Clips (9 from the CC0 Universal Animation Library) | — | 1.4 MB, shared |

Per-item cost: a 4-item picture is $0.30, so a piece is $0.06 – $0.10. A full set of five pieces costs about $0.38.

## Test 2: complete enemies (owner 2026-11-22)

Owner: Tripo looked best in Makers (Rodin: blurry eyes, flat hair, six fingers, boot-like feet); the armour attachments
"clearly don't work"; make goblin warrior, rogue and mage as complete models; the first goblin was too friendly.

| Step | Tool | Cost per goblin |
|---|---|---|
| Turnaround drawing with clothes, mean face (`fromNote` in refs.json replaces "keep the likeness") | `refdraw.mjs gob-*`, Codex | free |
| Picture → 3D | Tripo P1 (front view only) / Rodin v2 (3 views) | $0.50 / $0.40 |
| Turn to face front (Tripo returns it facing +X) | `tools/blender/face_front.py <in> <out> -90` | free |
| Rig | Meshy rigging, `ue5_mannequin`, height 1 m | $0.20 |
| Onto the free skeleton + clips | `to_ual.py`, `anims.py` (now also `Hit_Chest`) | free |
| Weapon (4 per Trellis-2 picture) | `sheet.py`, `split_sheet.py --flip`, `props.py -- <ids>`, `sockets.py` | ~$0.08 |
| **Enemy with weapon** | | **$0.77 – 0.85** |

Notes: Trellis returned the goblin weapon sheet mirrored (`--flip`; check by rendering, sizes alone fooled me once).
The Tripo rogue's hood has a thin stray strand along its rim (a Tripo glitch). Enemy bodies are `enemy: true` in
`data/gear.json` with their `weapon` / `offhand`; the Dressing room lists only the non-enemy bodies.

## How it works (all scripts are in `tools/`; Blender runs headless at `~/opt/blender/blender`)

1. **Redraw the references** (`tools/refdraw.mjs <id>`, Codex, free). The owner's three ChatGPT sheets had titles,
   close-ups, fists and several poses, which image-to-3D cannot use. Each was redrawn as a clean front / left / back
   turnaround in an A-pose with open, empty hands on light grey (`ref/<id>.png`, originals kept as
   `ref/*-original.jpg`), the goblin with only a loincloth so armour can go over it. `tools/crop.py` cuts the views.
   The 27 gear pictures (one item each, same style) are drawn the same way from `data/refs.json`.
2. **Paid jobs** (`tools/fal-job.mjs <endpoint> <name> --price <US$> --input <json>`): uploads `@local` files to fal
   storage, submits to the queue **once** (the request id is saved first, so a rerun resumes instead of paying again),
   polls, downloads every output file into `models/<name>/`, logs the row in `data/spend.json` (`tools/spend-repair.mjs`
   puts back a row if ever lost). The key is read from `FALAI_API_KEY` (or `~/claude/secrets/.env`) and never printed.
3. **Several items per paid picture** (`tools/sheet.py`): four redrawn items on one grey picture → one Trellis-2 job
   → `tools/blender/split_sheet.py` cuts the result into one model per item by the empty gaps between them (it
   handles a row the service laid out front-to-back; `--flip` when it came out mirrored).
4. **Bodies onto the free skeleton** (`tools/blender/to_ual.py`): Meshy rigs with UE-style bone names; the script
   turns the arms and legs into the library's T-pose, bakes it, copies the 65-bone UAL skeleton and slides each bone
   onto the matching joint *without turning it*, so every clip's rotations mean the same thing on this body. It also
   splits the body into regions (face, scalp, torso, upper arms, forearms, hands, hips, thighs, shins, feet).
   `tools/blender/anims.py` writes the 9 clips the page uses.
5. **Armour fitting** (`tools/blender/fit.py <body> [items]`): each piece is lined up with a landmark (collar at the
   neck, waistband at the hips with the hem stretched to the ankle, soles on the floor with one size for the pair,
   gloves along the hand, mirrored for the left; hats on the head), then the smallest size and the best turn (±50°,
   the pictures were three-quarter views) are searched at which the body part sits inside the piece's outer shell.
   Weights are copied from the nearest body surface; the piece is exported with the fitting pose as its own bind
   pose. Body parts the piece really covers are recorded per body (`data/fits/`) and hidden while worn.
   Preview pictures: `shots/fits-<body>.png`.
6. **Weapons** (`tools/blender/props.py`, `tools/blender/sockets.py`): long axis up, origin at the grip (shield:
   middle of its back), real lengths; grip sockets on each body's hand / forearm bone (Tabard's method), scaled to
   body height.
7. **Catalog** (`tools/build-catalog.mjs` → `data/catalog.json`): triangles and sizes read from the GLBs, costs from
   `spend.json`, a picture's price shared between the items cut from it.
8. **Page** (`index.html`, `js/fal.js`, `js/page.js`): `createFalCharacter(body)` → `play(clip)`, `equip(slot, id)`.
   A worn piece's bones are swapped for the body's bones by name, so the body's animation drives it.
   `window.__fal = { ready, errors, character, stats() }`. Screenshots: `node avatar-3d/fal/tools/shots.mjs name=query …`.
   Data checks: `node --test avatar-3d/fal/tests/data.test.js`.

## Honest notes

- **Look:** Rodin's bodies are close to the redrawn pictures and read as stylized, painted game characters (big
  hands and feet, painted shading baked into one texture), not photoreal. They are not WoW-low: ~7.7k triangles at
  the lowest useful Rodin setting (`4K Quad`). The armour and weapons (Trellis-2) look clearly hand-painted and chunky,
  close to the Codex pictures; texture detail is soft (each item gets about a quarter of a 1024 texture).
- **Comparison (same picture, man):** Rodin $0.40, 7,746 triangles, clean A-pose, closest to the picture — picked.
  Hunyuan3D LowPoly $0.60, 12,144 triangles, 4096 texture, also good. Tripo P1 $0.50, 8,016 triangles, but arms down
  at the sides and the model turned sideways — worst for rigging.
- **Rigging worked:** Meshy rigging on fal ($0.20) with the `ue5_mannequin` template gives the same bone names as
  the free library; after `to_ual.py` every library clip plays on all three bodies (idle, walk, run, weapon ready,
  swing, cast, punch, dance, fall). No fingers were rigged (cheaper, and the rig fails more often with them), so
  hands stay open around a grip.
- **Swappable armour worked on the two humans:** each piece is its own skinned mesh that follows the body's skeleton
  and hides what it covers; pieces mix freely (plate helm + leather chest + cloth legs …). Weak spots: robe and mail
  skirts are weighted to the thighs, so they split between the legs when walking (WoW used separate skirt meshes);
  sleeves are rigid in the drawn A-pose angle, so arms can poke out of wide sleeves; some gloves sit a little
  crooked; plate legs are bulky.
- **Goblin:** body, rig and clips are good. The armour was drawn for humans: on the goblin chest pieces reach the
  floor and the helms are huge. Goblin gear needs goblin-shaped pictures (one $0.30 sheet per four pieces).
- **Not the WoW texture-paint approach:** this test uses separate meshes for every piece (one draw call each); the
  painted-on-body approach is what the free Tabard trial (`avatar-3d/tabard/`) explores.

## Files

`ref/` owner originals (`*-original.jpg`) + Codex redraws (`<id>.webp` in the repo; the PNGs, view cut-outs and sheets are rebuilt locally) + prompts · `models/<job>/` raw fal downloads (FBX, PBR duplicates and
Meshy's own walk/run files are git-ignored) · `models/final/` bodies, `anims.glb`, `gear/<item>-<body>.glb`,
`props/<item>.glb` · `data/` refs.json (subjects), gear.json (how each item was made + fit settings), spend.json,
jobs/ (request ids), fits/, sockets.json, catalog.json (generated) · `shots/` previews and page screenshots.
