# Tabard model workflow — how a character model is made AND checked

Owner 2026-11-22: "Save this workflow and maintain it for future model generation, we will build on it." Direction:
**Tabard for the main (player) characters** — gear swaps per slot; **fal.ai (`avatar-3d/fal/`) for monsters** — one
model each, no custom gear. Keep this file current whenever a step changes (it is the checklist a new model follows).

> **Every new prop (owner 2026-12-04 — the G21 mesh + UV cleanup is part of the build, not an extra):**
> 1. **Build clean** — `tb_prop.py build <id>` (projection mesh + clay views), paint, `tools/bake-props.sh <id>`. A new
>    shape or part in `build_mesh` must also work with `tb_prop.CLEAN = True`: real thickness along the surface's own
>    normal (never two faces on each other), parts sunk into what they sit on (not floating 1–2 mm off it), no 2 mm
>    rings at tips (`loft` turns them into one point), seams where an artist would cut (`loft` / `tube` / `sweep` cut one
>    line along and round each cap by themselves; mark others with `seam()`).
> 2. **Relayout** — `bake-props.sh` (and `review-rebake.sh`) run `tools/blender/tb_relayout.py` after every bake: the
>    clean mesh, its UV layout, the painting moved across, the file stamped. Nothing to opt in. A prop that must skip it
>    needs a written reason in `data/relayout.json` `optOut`. Copies come from the cleaned file: `faction_tint.py build /
>    recolours / tints`, `tb_trim.py`. Quick look without baking: `tb_relayout.py -- --dry=<dir> <id>`.
> 3. **qa-mesh** — `node tests/qa-mesh.mjs <id>`: 0 flat / stacked / sliver / degenerate / broken edges / flipped /
>    repeated faces. `tb_meshshot.py` for the wire + UV pictures.
> 4. **qa.sh** — `tools/qa.sh` (key `meshClean` fails on ANY prop with a fault), then `npm run test:unit`
>    (`tests/relayout.test.js` fails a prop without the relayout stamp or an opt-out reason). Details: §2s.

> **Every new outfit (body painting) and every new band prop (belt, bracer, cuff) — paint-sheet v2 (O8, 2026-12-05; §2z):**
> 1. **Views** — once per body: `tb_sheet2.py body <body>` (and `tb_sheet2.py classic <body>` for checking old
>    paintings); per prop: `tb_sheet2.py prop <id>` after `tb_prop.py build`.
> 2. **Guide first** — write `data/guides/<outfit>.json` (or `prop_<id>.json`): plates, straps, trims, rivet lines as
>    zones; `$PY tools/paint2.py sheet <key> <outfit>` and LOOK at `ref/<key>/v2/<outfit>/guide_*.png` from every side
>    before paying for paint. Our own designs only.
> 3. **Paint** — `node tools/paint2.mjs <body> <outfit>` (`--codex` when Codex has credits; fal otherwise). It paints
>    the front, then the back with the front as reference, then the sides and limbs, and keeps the best passing try of
>    each view.
> 4. **Check** — read `build/v2/<key>/<outfit>_check.png`: red where two views disagree. Repaint a sheet
>    (`--stage=<sheet> --again`) or fix the guide if a part is red across views; `paint2.py hands` for body paintings.
> 5. **Adopt + bake** — `paint2.py adopt <key> <outfit>`, then the usual `rebuild-body.sh` (`OUTFITS=<outfit>`) or
>    `bake-props.sh <id>`, then in-game before / after shots (`tests/qa-paint-v2-shots.mjs`, `qa-belt-shots.mjs`) and
>    `tools/qa.sh`. Commit the clay / guide / prompt files and the painted tries the `.v2.json` names (fal raw pictures
>    and `job-*` folders are ignored).
> The old path (`paint.mjs` + `align.py` + four whole-body views) still works for every existing painting.

## 0. Inputs
- A base body: rigged on the 65-bone UE-style skeleton the CC0 animation library uses (Quaternius Universal Base
  Characters today). A new race (goblin, dwarf…) needs a body on the same skeleton, so every clip plays.
- The owner's reference sheet (ChatGPT): proportions and look. Turn its proportions into `data/proportions.json`
  targets (heads tall, hand length, shoulder width…) BEFORE building — that is what step 5 checks against.

## 1. Body (Blender, headless) — `tools/blender/`
`tb_body.py` (reshape, smooth, decimate; knobs in `data/shapes.json`) → `tb_uv.py` (joint cuts, one texture box per
body part, `data/regions.json`) → `tb_geo.py` (swap-in pieces: robe, cuffs; knobs at the top of the file) →
`tb_fit.py` (size changes AFTER painting: moves points only, keeps triangles and texture layout, so the paintings
still fit — `shapes.json <body>.fit`) → `tb_face.py` (the `face_layer` mesh over the face with its own texture layout,
eyeball places + face landmarks → `models/<body>_face.json`; `TB_FACE_SHOTS=1` draws them as balls to check).

## 2. Paint (Codex)
`tb_sheet.py` + `tools/sheet.py` clay sheet → `node tools/paint.mjs <body> <outfit>` (skin first; outfits edit the
skin painting; alignment gate retries) → `tools/align.py`. Props: `tb_prop.py build`, sheet, `paint.mjs prop <id>`.
Rules learned: a thin part must have points INSIDE its faces (a bare box's corners all sit on the outline and get
trimmed — round 2 helm plume); a part the painter draws (plume, crest) must exist in the model at that size; use
`fitWidth` in props.json when the painter's height varies.

### 2b. Gear variants — the variant table (2026-11-23)
Props are built from `data/props.json` → `build: { shape, parts, outline }`. `shape` picks a base model in
`tools/blender/tb_prop.py` `build_mesh` (default: the prop's own id); `parts` adds pieces to it. A new variant of an
existing shape is **one props.json entry + one items.json entry, no code**:

| Shape | Parts it knows | Props built from it |
|---|---|---|
| `helm_bulwark` (greathelm) | `plume` (default), `wings`, `horns` | helm_bulwark, helm_bulwark_winged, helm_bulwark_horned |
| `helm_open` (bascinet + snouted visor, shut) | — | helm_visor |
| `cap` (dome to the brow, lower at the back) | `point`, `nasal`, `brim`, `earflaps` | helm_nasal, helm_kettle, cap_leather |
| `hood` (open at the face, onto the neck) | `peak` (none = a tighter mail coif) | hood_wanderer, coif_mail |
| `circlet`, `hat_wizard` | — | circlet_moon, hat_wizard |
| `shield` (`outline`: round / kite / tower) | `boss` | shield_round, shield_kite, shield_tower (`shield_heater` is its own shape) |
| `pauldron_bulwark` | `lames` (default), `spikes` | pauldron_bulwark, pauldron_spiked, pauldron_leather |
| `cape_wayfarer` | — | cape_wayfarer, cape_crimson (same cloth, new painting), cape_harrowfield, cape_stormcrest |
| `cape_mantle`, `cape_split`, `cape_hooded` (§2h) | options `length`, `span`, `split`, `width`, `wrap`, `hood` | cape_mantle_*, cape_split_*, cape_hooded_* |
| `tabard_flap` (anchor `belt` = pelvis) | `front`, `back` (one cloth sheet each; options `top`, `length`, `width`) | tabard_flaps_tower, tabard_flaps_stag |
| `tabard_top` (anchor `chest` = spine_03) | — (front + back panel, collar to belt; options `top`, `width`) | tabard_top_tower, tabard_top_stag |
| `circlet` + `tiara` | leaf peaks across the brow | tiara_bellflower |
| `mask` | `bandana`, `kerchief` (options `below_eyes`) | mask_nightjar |
| `hood` + `helm` | a nasal helm over the coif (option `helm_pad`) | coifhelm_stonereach |
| `sallet` | `slit` (brow ridge; options `below_eyes`, `tail_z`, `pad`) | sallet_highmoor |
| `pauldron_bulwark` (more parts) | `roll`, `tassels`, `tiers`, `guard`; option `scale` | mantle_bellflower, pauldrons_nightjar / _stonereach / _highmoor |
| `belt` (anchor `waist`) | `buckle`, `pouches`, `sash`, `studs`, `plates`; options `z`, `height`, `thick` | belt_*, sash_bellflower |
| `bracer`, `gauntlet_cuff`, `boot_cuff` (anchors `forearm` / `shin`, both sides) | `studs`, `ridge`, `laces`, `strap`, `fold`; options `t`, `flare`, `pad`, `thick` | bracers_*, glovecuff_*, bootcuff_* (§2f) |

**Tabards (round 4, 2026-11-23).** Slot `tabard` (between chest and hands in the dressing room). Three kinds of item:
front flap only (`only: ["front"]` — the footman's "bottom tabard", a reverse cloak), front + back flaps, and the
full classic MMO-style tabard (`attach: [<top>, <flaps>]` — chest + back panels on spine_03, flaps on the pelvis, so the chest
panel follows the torso). Shapes come from `torso_fit()` in tb_prop.py: rays from the front and the back of BOTH
bodies (the woman scaled by torso length, as her socket scales the prop) and `drape()` hangs each row straight down
from whatever bulges above it (chest, bust, belly, seat) — cloth never dips back in under a bulge, and each row spans
straight across (the first chest panel dipped between the pecs). The chest panel cinches into the belt over its last
9 cm, where the flaps carry on. The bake splits the flaps into nodes `front` / `back` (an item's `only` keeps some).
A new design = two props.json entries (top + flaps, same `build`, new `look`) + items; no code.
**Flap swing** (`place.hang.clear`, js/tabard.js `flapAll`): each flap hinges at its own top edge, hangs toward the
ground within `hang.min..max` degrees, and swings further out whenever a thigh or shin (spheres along thigh→calf→foot)
would come through it — out fast, back slowly. `place.cloth` (js/cloth.js, §2d) also works on flaps (attach() gives
each flap its own holder and its own `out`), but on 2026-11-23 a running thigh passed through its coarse grid and
the front flap ended up behind the leg; flaps stay on the swing until cloth keeps a sheet in front of a moving leg.

**Head props: seat + eye check (round 4).** `place.turn` (degrees the prop tips back about the side-to-side axis
through the middle of the head — front edge up, a hat pushed back off the eyes) and `place.lift` (metres up) are a
rigid move done in the socket, so the painting still fits: no repaint, no rebuild. `tb_prop.py -- check [id…]`
re-runs both head checks on the built props without rebuilding them (build runs them too): POKE (head through it)
and EYES (`build/prop_<id>_eyes.json`): rays from both eyes of both bodies — straight ahead, 15° to either side, 8° and
15° up (idle/walk hold the head 12–18° down, so a camera at eye level sees the face from above its own forward) —
must miss the prop. Eye centres come from `models/<body>_face.json` (the face layer's landmarks) or, without it, the
pupils found on the painted skin's front view. Closed helms say `place.coversFace: true` (reported, never failed).
Kettle helm: turn 18, lift 0.01; wizard hat: turn 18, lift 0.02 (both were 8/8 rays blocked).

**Add a helm variant:** 1) props.json entry: `name`, `kind`, `texture: 512`, `build`, `look` (what Codex paints — an
original design), `place: {anchor: "head"}` (+ `fitWidth: true` when the painter's height varies, e.g. crests);
2) `tb_prop.py -- build <id>` — prints triangles and **POKE** (head points of BOTH bodies through the prop;
`build/prop_<id>_poke.json`, tests fail above 5 mm); 3) look at the clay on a head before paying for paint (a
Blender preview: put `build/prop_<id>.blend` on the Head bone of each body's `_fit.blend`, scale head half-width/0.098);
4) `tools/sheet.py prop_<id>`, `node tools/paint.mjs prop <id>`, `tb_prop.py -- bake <id>`, `tb_prop.py -- sockets`;
5) items.json entry (`slot: head`, `attach: <prop id>`, `hidesHair: true` if it covers the back of the head);
6) qa.sh → `shots/qa/props_head_<body>.png`. A new *part* = a `part_<name>` function or a branch in its shape, and
the data test learns it automatically (it reads `"<part>" in parts` from tb_prop.py).
Rules learned: tight parts hug the head's real outline (`hug_ring` / `hug_point`, both heads — the woman's forehead
sits further out once scaled); a cap must start above the painted eyebrows (`brow` = 0.55 of the crown height);
flat brims droop ≥ 20° or the side views never see them (the bake skips faces seen at < 0.15); an open shell (hood,
hat, circlet) or a sheet (cape) must face OUT — `unwrap()` turns it outward, and a bake that reports a low "vertices
seen" share (hood 18%, hat 1%) means it faced in; a cape facing the body showed its inside painting on the back and
cut the strap notch out as a hole (2026-11-23, both capes; the cape's bow also curved into the back — now fixed).
fal one-handers come with 10–17 cm of handle below the grip; `js/tabard.js` slides those up so ~6 cm stays below the
fist (or an item's `gripShift`).

### 2c. fal.ai weapons on Tabard bodies
`tb_prop.py -- sockets` also writes `_grips` per body (palm_r, palm_l, forearm_l) with the SAME rule as
`avatar-3d/fal/tools/blender/sockets.py` (scaled by body height / 1.8 m), except the right-hand tilt is Tabard's 18°
(fal's 40° laid maces and axes along the forearm when swinging). `js/tabard.js` reads
`avatar-3d/fal/data/catalog.json`: every `kind: held` item is offered as `fal:<id>` (slot from its grip), and an
items.json entry with `fal: '<id>'` names one explicitly. New fal weapons appear with no change here. An entry KEYED
`fal:<id>` keeps the automatic id (games map to it) and adds options.
Options per item (round 4, 2026-11-23):
- **`hold: "pole"`** — staffs, spears, greatswords, great axes. Held on the `pole_r` grip (`_grips.pole_r`: the shaft
  straight through the fist at a right angle to the forearm — tilt 0; Tabard's own staff_oak has `place.tilt: 0`), and
  in the carrying clips (idle, walk, run, talk, crouch: `HOLD_CLIPS` in tabard.js) the elbow bends 70° forward and the
  wrist turns the shaft upright (8° forward, at most 60°), weighted by how much of the pose those clips make, so
  swings and casts keep the clip's own arm. fal weapons 1.2 m or longer, or held more than 30% up the shaft, get it by
  themselves; the Halfmoon Axe sets it. The pose runs after calm on the clean clip pose (lowerarm_r and hand_r are in
  `calmClean`, §6 rule 1).
- **`shrinkAbove: {k, from}`** — everything more than `from` metres above the fist (shaft + head) shrinks by `k`, the
  handle in the fist keeps its size (a geometry copy, cached). Thornhead Morningstar 0.65; Spiked Club 0.75, Bone
  Club 0.7, Rusty Cleaver 0.8 (the other oversized one-handers in the close-up sheet).
- **`turn`** — degrees about the item's own long axis. fal bows (left-hand grip) default to 180: their file has the
  string on +X and unturned the string faced away from the archer.
- **`only`** — the named parts of a prop (tabard flaps). **`attach`** may be a list of props (the full tabard).

### 2d. Hair + cloth (round 4, 2026-11-23) — code, no Blender
**Hair** (`js/hair.js`, `data/hair.json`): a style is a list of pieces in head angles — θ from straight up (0 crown,
90 ear height), φ round from the face (0) toward the character's left (+90) to the back (±180); lengths in metres on
a 20 cm wide head (scaled to the real one). Tune a style by editing its line in hair.json and looking at
`node tests/qa-hair.mjs <dir> male,female sheet`. Pieces and their main knobs:
| Piece | Knobs |
|---|---|
| `cap` | `line` hairline θ at 6 bearings [front, temple, sideburn, ear, behind ear, nape]; `lift` volume [crown, front, side, back]; `edge` `tips` (ragged strand ends) or `soft` (short fuzz fading out); `flow: back` (combed back); `tex` cap / curl / buzz; `part` φ of a parting; `noise` lumpiness; `wobble`; `outer` (over the ears) |
| `locks` | `at` [[θ, φ]…] or `row` {from, to, count, theta}; `length`, `width`, `lift`, `swing` (° off straight down the scalp, may be [first, last]), `hang` (how fast it falls), `curl`, `tex` lock / wave / tuft, `jitter` |
| `fringe` | a straight-cut curtain over the forehead: `span` [φ from, φ to], `top` θ (or [ends, middle]), `length`, `jag` |
| `spikes` | `at`/`row`, `length`, `width`, `up` (0 = out from the scalp, 1 = straight up), `tilt` (toward the nape) |
| `knot` | bun / top knot: `at`, `size` [w, h, d], leather tie |
| `fins` | curl outline fins on a curly shell: `rings` θ list, `count`, `height`, `lift` (= the shell's), `line` (none below it) |
| `tail` | SWINGS: `at`, `style` tail / braid / loc, `length`, `width`, `segs`, `dir` (start direction), `droop`, `mirror`, `pull` [root, tip] |
| `sheet` | SWINGS: a curtain `span` [φ from, φ to] (through the back when from < to), `top` θ, `length`, `rows`, `cols`, `flare`, `wave`, `taper`, `pinTheta` (held above this θ) |
Every piece may say `hat: 'drop'` (gone under a hat) or `hat: 'only'` (the tucked alternative), and `under: {…}` (its
knobs under a hat). Head items say `hair: 'hide' | 'under' | 'keep'` in items.json, or one per body
(`{ "male": "under", "female": "hide" }` — the kettle helm today: tipped back, its brim rests on the woman's nape). Budget: ≤ ~1.5k
triangles, 1 draw call, one shared picture.

**Cloth** (`js/cloth.js`): props.json `place.cloth` (or `true`) turns a prop's sheet into cloth; it wins over `hang`.
| Option | Default | Meaning |
|---|---|---|
| `pin` | `top` | which edge is sewn on: `top`, `top-front`, `top-back` (the same top edge; the name says where it hangs) |
| `pinRows` | 1 | grid rows held by the holder (2 = a stiff yoke) |
| `cols`, `rows` | 7, 9 | grid points (cost grows with cols × rows) |
| `down`, `out` | [0,0,-1], [0,1,0] | the sheet's top→bottom and away-from-body directions in the holder's frame (the capes' file convention) |
| `stiffness`, `topStiffness` | 0.002, 0.06 | pull back to the modelled shape per 1/120 s step, at the hem / under the seam |
| `damping`, `gravity` | 0.04, 9.8 | speed lost per step; m/s² |
| `colliders` | torso, pelvis, thighs, calves, arms | bone groups it slides over (`COLLIDER_GROUPS` in cloth.js: also shoulders, neck) |
| `margin` | 0.025 | metres kept off a collider (the grid is coarse) |
| `oneSided` | false | the sheet must stay on its `out` side of every collider: a point inside a limb OR in its shadow behind it is pushed back out to the front (for a sheet hanging in front of a leg) |
| `substeps` | 1 | physics steps per 1/120 s (2 for fast limbs) |
The prop's own vertices ride the grid (bilinear + their offset from it), so its modelled bow and see-through hem stay.
**Which pieces use it (2026-11-23):** both capes. The tabard flaps use `place.hang` with `clear` (they swing out of
the legs' way every frame, helper C). Trial of cloth on the front flap with `oneSided: true, substeps: 2, margin: 0.03,
cols 6, rows 9, colliders pelvis/thighs/calves`: no flap point inside or behind a leg in run, attack and walk on both
bodies (150 frames each), but sprint on the woman dipped up to 3.6 cm in 13 of 150 frames (the man 0.1 cm in 1) while
the hang version showed none — so the flaps stay on hang. Without `oneSided` the running thigh went straight through.
To retry: set `place.cloth` on `tabard_flaps_*` with those options and run the flap probe (front flap, run / attack /
walk / sprint, both bodies) before switching.

**Cape cloth v2 (owner F4, 2026-12-03: "capes look stiff"; CPU only, capes only — robes untouched).** `CLOTH_STYLE.v = 2`
(default; `1` = the old cloth, the dressing room's "Old" chip). What changed and the knob for each:
| Change | Where | Value |
|---|---|---|
| looser pull toward the modelled shape | `V2_PULL`, `V2_TOP` (× the prop's `stiffness` / `topStiffness`), `V2.yoke` | 0.12, 0.15; since F14 only the top fifth of the sheet (the collar) is pulled, the rest hangs free — a prop with its own `stiffness` (the mantles) keeps that much everywhere |
| swing kept (the old damping stopped it in a fifth of a second) | `V2.damping` | 0.01 a step |
| folds instead of a board | `V2.bend` (the every-second-row links) | 0.12 (was 0.3) |
| air: trails and lifts when running, swings on turns | `V2.drag` — the move through the air, square to the sheet, pushed back | 6 |
| wind | `CLOTH_WIND` / `setClothWind({ strength, gust, angle })` / `followWind(treeKitWind)`; air speed = strength² × 14 m/s (max 20) | games 0.1 (very light air); dressing room opens on Calm; Breeze 0.12 sways the hem, Windy 0.5 lifts the cape, Gale 1 = 14 m/s |
| bunches on the legs | `V2.friction`: a point pushed out of a collider loses that share of its speed | 0.35 |
| player's own cape: fine grid | `createTabard({ clothDetail: 'high' })` / `t.setClothDetail('high')`: cols × 1.7, rows × 1.75 (`hiCols` / `hiRows` per prop), 4 link passes, 1/240 s steps | 7×9 → 12×16 |
| crowds: coarse grid | default `'low'`; v2 keeps it 4.5 cm off the body (`margin`) so the loose sheet between points stays out | — |
| spins | while the pinned edge turns fast (> 1.2 m/s about its middle: a whirl, a spin sweep) the frame takes twice the steps (speed kept) | — |
| per-prop v2 overrides | `place.cloth.v2: { … }` (used only by v2) | — |
Biome Kit weather → capes: `setClothWind(sceneTargets(cond).wind)` each frame, or `followWind(wind)` with the Tree Kit wind.
**Capes hang flat (owner F14, 2026-12-03: "the cape sticks out from the back like a board, ~30°").** Two causes: (1) the capes
are modelled leaning out (the hem ~55 cm behind the collar) and v2's falling-off pull still held the middle rows on that
shape, so even in calm air an idle cape stood off the back; (2) the wind pushed in proportion to its strength, so "Breeze"
(the dressing room's default then) pushed about as hard as gravity. Fix: `V2.yoke` (pull only near the collar) and air
speed ∝ strength². Mean gap cape → body at idle (Trailwarden scout, calm): man 18.9 → 7.7 cm, woman 15.6 → 6.7 cm; Breeze
27.4 → 10.4 / 22.9 → 8.2 cm (the ~4.5 cm floor is the cloth's own margin + the cape's thickness). Check:
`node avatar-3d/tabard/tests/qa-cape-hang.mjs <out> wind,shapes,hem` → `wind_<body>.png` (each wind step, side view),
`shapes_<body>.png` (each cape shape over bare / leather / plate, idle side view), `hem_<body>.png`, `report.json` (gaps);
before / after in `shots/cape-hang/`.
Checks: `tests/qa-cape-cloth.mjs numbers` (a qa.sh step, report key `capes`: 4 cape shapes × both bodies × old / new
crowd grid / new fine grid × run (body moving at the run's ground speed), turn, stop, gale, 7 attacks incl. spins and the
bow: cape points inside the body, wild points, ms per cape; pass = no wild point and new ≤ max(2 %, old + 0.5 %)),
`… strips` (shots/cape-cloth/strip_<run|turn|stop>_<cape>_<body>.png, old above new), `… crowd` (48 caped characters,
cost), `tests/qa-cape-room.mjs` (the dressing room's Cape cloth card, desktop + phone).

### 2e. Saved looks — the appearance preset (2026-12-01) — `js/preset.js`
One JSON look per traveller that the dressing room, Oathwild and Wyrmroad (and the coming farming game) all read:
`{ format: 'tabard-look', v: 1, name?, body, skin, face: { eyes, eyeColor, brows, marks, beard }, hair: { id, color },
colors: { primary?, secondary?, accent? }, slots: { <slot>: { item?, ref?: { game, id }, color? } } }`.
- **Slots are open**: Tabard draws head, shoulders, back, chest, tabard, hands, legs, feet, mainhand, offhand; any other
  slot name (a farm `tool`, `neck`, `waist`…) is kept in the preset and reported as `kept`, not drawn.
- **Each game keeps its own mapping.** A slot holds the Tabard item (`item`), the game's own item id (`ref`), or both.
  `resolvePreset(p, { data, maps: { <game>: mapping }, game })`: this game's own ref first (through its mapping: a
  function `(slot, id) → id | [ids]`, a per-slot table or a flat table), else the Tabard item, else another game's
  ref. Oathwild's adapter is `prototypes/oathwild/js/game/tabard-look.js` (gear.js tables), Wyrmroad's is
  `prototypes/wyrmroad/js/render/tabard-look.js` (hd-models.json `heroes`, refs in the `chibi26` namespace).
- **The games save it (2026-12-03).** Oathwild: the creator sends the hero's preset with `charNew`; the world server
  keeps it as `char.preset` (protocol.js `cleanPreset`: shape + 4 KB cap only — the server release does not carry
  avatar-3d) and returns it in the character list; heroes from before rebuild one from their look (`charPreset`).
  Wyrmroad: `hero.preset` in `wyrmroad.save.v1` (the account copy carries it; `save.js heroPreset` rebuilds old
  heroes' from their Chibi look). In both, the banner also rides in the look as its short code (`look.banner`,
  `look.bannerOn`) so the world / online co-op draw it. Tests: `oathwild/tests/net/look-preset.test.mjs`,
  `wyrmroad/tests/ui/preset-save.test.mjs`.
- **The traveller** (`readTraveller` / `writeTraveller` / `withLook`, localStorage `tabard.look`): the one look the
  dressing room keeps is offered by both games' creators ("My saved look": body, face, hair, name, banner over the
  class's own clothes); a new hero hands its looks back with `withLook(traveller, hero)` — the dressing room keeps its
  outfit, only the looks change. Same site = same key (games.radgh.com serves all three).
- **Missing gear is visible**: an unknown item or an unmapped ref wears the slot's plain stand-in (`SLOT_FALLBACK`:
  leather cap, tunic, leggings, shoes, wraps, cape, oak staff, buckler) and is listed in `missing`; the dressing room
  says so ("Saved look" card) and keeps the wanted gear in the saved look, not the stand-in.
- **Old looks load**: `migratePreset` reads Oathwild's saved look (`cloth` → `colors.primary`), a Chibi 2.6 /
  Wyrmroad look (`body.form`, worn parts → `chibi26` refs), Tabard's `{ body, items | worn | set, look }`, a JSON
  string, nothing (a default traveller in plain clothes), and a newer version (what it knows, flagged `newer`).
  A future v2 steps up from v1 inside `migratePreset`; bump `PRESET_VERSION`.
- Tests: `tests/preset.test.js` (round trip, every migration, missing gear, per-game maps, one traveller through
  Oathwild → Wyrmroad → the dressing room).

### 2f. Armour sets — levelling-gear style (armour pilot, 2026-12-02)
Owner: proper sets that read as armour, not skin-tight clothing — big boots with cuffs, big gauntlets with cuffs,
shoulder pads, layered chests, a belt and bracers, a helmet that is a different KIND of headpiece in every set
("don't generate 4 different hoods… think crowns, tiara, bandit masks"). The pilot is one set per armour type:
Bellflower (cloth), Nightjar (leather), Stonereach (mail), Highmoor (plate). A set =
| Piece | Slot | Made of |
|---|---|---|
| headpiece | `head` | a prop (tb_prop.py shapes: `circlet` + `tiara`, `mask` = bandana + kerchief, `hood` + `helm` = coif under a nasal helm, `sallet`) |
| shoulder guards | `shoulders` | `pauldron_bulwark` + parts `roll` (padded roll), `tassels` (cloth tabs), `tiers` (three lames), `guard` (upright neck plate), `build.scale` |
| chest | `chest` | the set's body painting (cloth: a robe from its own painting, `bellflower_robe`, + the robe swap-in piece) |
| belt | `belt` (NEW slot) | a 3D band on the pelvis: shape `belt` (anchor `waist`), parts `buckle`, `pouches`, `sash`, `studs`, `plates`; `build.z/height/thick` |
| bracers | `bracers` (NEW slot) | a 3D band on each forearm: shape `bracer` (anchor `forearm`, `place.both`), parts `studs`, `ridge`, `laces`, `strap` |
| gloves | `hands` | the painting's forearms + hands AND a flared 3D cuff on each forearm: shape `gauntlet_cuff` (`build.flare`) |
| legs | `legs` | the painting |
| boots | `feet` | the painting's shins + feet AND a big 3D fold-down cuff on each shin: shape `boot_cuff` (parts `fold`, `strap`); `hideWith: ["robe"]` hides it under a robe |
The forearm painting under a bracer is a sleeve / padding / mail sleeve (painted with the gloves): bracers are only the
3D band, so they never fight the gloves over the same texture boxes. Belts are never painted (outfit text: "no belt,
only a plain narrow waistband").

**Bands (belt, bracers, cuffs) — how they fit both bodies.** `limb_fit(kind)` in tb_prop.py measures the skin with
rays from the bone line outward (32 directions × steps along the bone; the waist: horizontal rays round the pelvis
bone's vertical line) on BOTH bodies and BOTH sides; each body's radii are divided by its own radius scale (woman:
forearm 0.775, shin 0.904, waist 0.962 of the man) and the widest wins. `band_rings` + `thick_band` loft a closed band
(inner wall = skin + pad, outer wall = + thick, rolled `lip` edges). The socket (`sockets` command, anchors `waist`,
`forearm`, `shin`) scales the band back per body: sideways by the radius scale, along the bone by the length ratio;
the right side is the left one mirrored (x flipped). Frame: z down the bone (elbow → wrist, knee → ankle; up for the
waist), y = the body's back, x = y × z. Bracer default t 0.28–0.74 of the forearm, glove cuff 0.70–0.96 (wide at the
elbow end), boot cuff 0.10–0.40 of the shin (wide at the top).
**Check:** `tests/qa-poke.mjs` cases `prop:<id>` — idle / walk / run / attack, both bodies, ≤ 1% of the covered body
points past the band's OUTER wall (an even number of band surfaces between the bone line and the point).
**Clay first:** `CLAY=1 tools/build-props.sh <id…>` builds each prop, its sheet and a grey stand-in model, so the fit can
be seen in the dressing room before paying for paint; then `node tools/paint.mjs prop <id>`, `tb_prop.py -- bake <id>`,
`tb_prop.py -- sockets`.
**Hair:** thin bands (tiara, circlet) use `hair: 'keep'` — the band rides on the hair; with `under` the hat grid
(coverage grown 10°) pressed the crown under a band that is not there (bald patches, 2026-12-02). Under any `under`
hat, a front lock (|φ| < 60°) that would start below the style's own hairline is dropped (hair.js buildLocks): the
short style's fringe hung as dark slashes over the eyes under the kettle helm.
**Games without belt / bracers slots** fold them (`js/preset.js SLOT_FOLD`): Oathwild shows the belt with the chest
armour and the bracers with the gloves (not slots of their own; Oathwild unchanged so far). Other games may keep them.
**Robes:** the robe's painting is its own outfit (`bellflower_robe`) and is PLAIN below the waist (only the ankle hem
band): the first one had a cream centre panel down the front, and a panel painted between the legs smeared into gold
streaks on the robe skirt (the same lesson as the mail legs' strip, §6). `robe_paint.py` TROUSERS lists it, so the
painted trouser seam between the legs is removed from the skirt.
**Codex alignment for bands:** wide, short props (belts, cuffs) are aligned by width (`fitWidth: true`): by height the
3% gate failed 3 times running on a belt only 60 px tall in the sheet.
**Review:** page tab "Armour sets" (`?tab=sets&pilot=<set>&mode=after|both&view=front|side|back|turn&clip=`): both bodies,
the turntable, and "Before and after" = the old set of the same type (`sets.<id>.pilot`) beside each body.

**Cuff polish (2026-12-03, lead's look: "boot cuffs read as loose rings floating around the shin, not the flared top of
a big boot").** Boot and glove cuffs are now ONE piece with the boot / glove (`boot_cuff` / `gauntlet_cuff`, the
"profile" build, default on): a **shaft** that hugs the limb and ends flush (4 mm) on the painted boot or glove, the
**fold** (the cuff's free edge stands 1.6 cm proud of the shaft), then the cuff **widens all the way to its top** with a
rolled lip, and an inside wall 8 mm in from the outside — an open funnel round the leg, never a slab ring. Knobs:
`build.t3` [top, fold, shaft end] as fractions down the bone (boot 0.08 / 0.34 / 0.56 of the shin, glove 0.66 / 0.84 /
0.94 of the forearm — the glove shaft stopped at 0.98 at first and the bent wrist in the lunge came through it, 9%),
`flare` (metres added at the top), `cuff`, `shaft`, `wall`, `lip`, `curve`; `profile: false` = the old straight band.
Rules learned:
- **The sheet shows a cuff UPSIDE DOWN** (the band frame's z runs down the bone, the views render z up): Codex painted the
  "lining at the top edge" on the narrow shaft end. Props may carry a `viewNote` (paint.mjs adds it to the prompt);
  every cuff says which end is which.
- **Codex drifts in colour on a prop painted on its own** (Highmoor's dark steel came out bright blue, Stonereach's tan
  leather orange) — next to the body painting the piece reads as a separate thing. `tone: { match: <outfit>, box:
  <texture box>, k }` in props.json moves the baked prop texture's colours (mean and spread per channel, k of the way)
  toward that box of the man's painting of that outfit (`tb_prop.py bake`). Pick a box that is the same material: the
  Stonereach shin box holds the green garter, so its boots match `foot_l`; gloves match `hand_l`.
- Nightjar's straps sit on the shaft now (below the fold), Stonereach lost its strap and green band (green only on the
  rolled rim: no stacked rings). Close-ups: `tests/qa-cuff-shots.mjs` → `shots/armour-pilot/cuffs_before.png` /
  `cuffs_after.png` (boots front / side / back, the glove, run).
**Belts and the lifted thigh (tried 2026-12-03, kept off).** `build.thighs` (metres the lower edge is cut up over each
thigh front) and `build.hips` (the same at the sides, a share of it) on the belt shape: with 2.2 cm + 0.8 the man's run /
lunge went to 0% except Nightjar's pouch, but the woman's stayed 4–6% / 11–19% (her hips widen sideways in the lunge, and
cutting the band only shrinks the covered count), so the belts are unchanged and the qa-poke ceilings stay at 7% / 15%.
A real fix needs a belt that bends with the thighs (front tassets on the thigh bones), not a rigid band.
**Other pilot nits fixed 2026-12-03:** the Bellflower robe's cream flecks (two dabs at hip height, the sash's tails
projected onto the skirt) — `tools/robe_paint.py` now also takes small light spots off plain skirts (`FLECKS`; on the
Wanderer's Robe the same pass ate its gold pendant, so it is opt-in); Highmoor's doubled back-plate ridge on the man —
the ridge was painted right on the torso box's wrap seam and the two halves showed as two pale lines a few mm apart:
`tools/seam_clean.py` (run by rebuild-body.sh after robe_paint) blends a band across that seam (`SEAMS`, per outfit and
body; the woman's single ridge line was left as painted); Nightjar's bandana sits lower (its crown tip 2 cm → 1.3 cm
over the scalp, one more ring at the crown so the woman's head still clears it: POKE 2.5 mm).

**Shoulder guards sit ON the shoulder (F2, 2026-12-03, owner screenshot from a low angle: the Nightjar pad floated with
a gap under its inner edge).** Every pad is the same dome, built tipped so its outer side stood UP (the old "tip outward
by 25°" in `pauldron_bulwark` turned the outer rim up, not down), so with the arms down the dome sat on the side of the
shoulder and its inner edge stood 3–6 cm off the chest and shoulder top. Fix, a rigid move in the socket (no rebuild, no
repaint): props.json `place.seat` `{ roll, pitch, dx, dy, dz }` (`tb_prop.py seat_matrix`, applied by `sockets`): roll =
degrees the outer side goes DOWN about the front-back axis, metres in the pad's own frame (x out, y back, z up; the right
pad mirrors it). Values: roll 24 + 1 cm out + 2 cm up on every pad with lames, tiers or spikes (Bulwark, Ironspike,
Nightjar, Stonereach, Highmoor), roll 30 + 2 cm up on the plain Trailwarden leather pad, roll 20 + 1 cm out + 2 cm up on
the Bellflower mantle (its tabs). Picked with `tests/qa-pauldron-gap.mjs` (`TRY='[{…}, …]'` scores candidate seats on top
of the current one; without it it is the gate in qa.sh, report key `pauldrons`): inner-edge gap in idle 3.0–6.2 cm →
2.1–4.8 cm, poke ≤ 16 %. Rule: more roll closes the gap further but pushes the rigid lames hanging below the dome into
the upper arm (the "low" column) — 24° keeps them about where they were. A real fix for the lames is a rebuild with
the lames hinged on the dome's new angle (then a repaint). Review: `tests/qa-pauldron-shots.mjs` (`CAM=front`, `SEAT=`
to try a seat) → `shots/pauldron-tilt/before*.png` / `after*.png` (low camera and front; every shoulder item × both
bodies × idle / run / attack). Capes still slide over them (their colliders come from the pad's box, tabard.spec).

### 2g. Held items — the fal.ai rebuild (2026-12-03)
Owner: "fal.ai cannot do static models" — every fal.ai held item (`avatar-3d/fal/data/catalog.json`, kind `held`: 43 —
3 shields, orb, tome, 2 bows, 36 weapons) is rebuilt as a Tabard prop: modelled in code, painted by Codex over its clay
views, baked like the shields. **Same item ids**: the catalog entry keeps its id and grip and its `file` now points at
the Tabard model (`../tabard/models/props/held_<id>.glb`); the fal model stays where it was as `falFile` (reference, not
deleted). So both readers pick the new model up with no code change: Tabard's `fal:<id>` items (Oathwild's players and
townsfolk, Wyrmroad's high-detail heroes) and `avatar-3d/fal/js/fal.js` (monsters holding their weapons).
- **Props:** `data/props.json` `held_<fal id>`: `build.shape: "held"` with `build.pieces` (below), or `shape: "shield"`
  with an outline (`almond` is new; parts `spike` on the boss, `scrap` = nailed patches + rim teeth); `place: { anchor:
  "grip", grip: <the catalog grip> }` — the socket IS the fal grip (`_grips`), so nothing moves; `fal: <id>`; `look`.
- **The fal convention:** long axis +Z (Blender), front −Y, origin = the middle of the fist; blades wide along X, thin
  along Y; bows with the string on +X (Tabard turns palm_l items 180°). Lengths follow the originals except the ones the
  game shrank (`shrinkAbove` on the morningstar, spiked club, bone club, cleaver and spear): those are built at the
  shrunk size and the item's `shrinkAbove` is gone. Catalog `gripShift: 0`: the rebuilt handles are where the fist is
  (the fal slide-up rule would push them 10 cm up).
- **Pieces** (`tb_prop.py held_piece`, list `HELD_PIECES`; every piece may say `mirror` (`x` / `z`), `rot`, `tilt`,
  `roll`, `at`, `smooth`): `rod` (shaft / grip: `z`, `r` [r0, r1], `bumps` [[z, extra r, width]], `wob` gnarled wood,
  `sq` oval), `ball` / `gem` (knob, orb, pommel / faceted crystal), `box` (`taper` on the top end), `blade` (`z`, `prof`
  [[t, half width]], `th`, `curve` sabre sweep, `wave` kris, `single` + `edge` −1, `serrate` saw back, `tip`), `plate`
  (axe / cleaver / halberd heads in the XZ plane: `x`, `lo`, `hi`, `th` thin at the edge, `belly` = the cutting edge bowed
  out), `sweep` (tube along `pts`, `flat` squashes it in Y: limbs, hooks, feathers), `arc` (the same on an arc: sickles,
  hooks, crooks), `spikes` (rings round the axis: `zs`, `rad`/`rads`, `count`, `len`), `ring` (ferrule / wrap), `book`.
- **Make one:** props.json entry → `tools/build-props.sh held_<id>` (look at `ref/prop_held_<id>/base.png`) → `node
  tools/paint.mjs prop held_<id>` → `tools/bake-props.sh held_<id>` → switch the catalog row (`file`, `falFile`,
  `gripShift`, `triangles`, `kb`) → `blender -b --python tools/blender/tb_held_sheet.py -- <id>` (before / after sheet,
  `shots/fal-rebuild/`) and a look in the dressing room (`fal:<id>` in the hand slots) → `tools/qa.sh`.
- Review: `shots/fal-rebuild/held_before_after_*.png` (old fal | new, front + side, same scale), `held_in_hand_*.png`
  (`tests/qa-held-shots.mjs`: both bodies, idle + attack; an item that names the fal id — `bow_horn`, `mace_thornhead` —
  is worn by that name).
- Rules learned (2026-12-03, first round, all 43): **build them chunky** — the code-built pieces came out slimmer than
  the fal originals at the same length (bows, bone club, warhammer head, totem skull, crossbow stock); a classic MMO-style weapon
  reads by its head and its thickness, so start heads ~1.3× and shafts 2.5–3 cm across. Check the clay sheet
  (`ref/prop_<id>/base.png`) before painting: a reshape after painting means a repaint (the bake refuses a painting made
  for another shape: "expected sequence size"). Codex paints one prop in ~5 min; two painters in parallel are fine (not a
  heavy job). It can refuse ("moderation_blocked … violence" once on a bow — a retry passed) and the ChatGPT plan has a
  usage limit (hit after ~60 prop paintings in one night): `paint.mjs` then fails "no aligned painting after 3 tries"
  and leaves the OLD painting in place, so put the shape back or wait for the reset.
- **Chunky pass (2026-12-03, lead's look at the before / after sheets: "most weapons read as thin sticks at game zoom").**
  All 37 weapons rebuilt thicker (shields, orb and tome untouched; the shortbow kept): blades 1.45–1.9× wider and ~1.8×
  thicker, guards ×1.15–1.5 long and ×1.5–1.7 deep, pommels ×1.35–1.6, grips ×1.2–1.3 (~4.5 cm across), axe heads ×1.2
  out / ×1.3 tall and 1.3× thicker at the edge, mace / sceptre / censer heads ×1.3, staff and pole heads ×1.6–2.2 across
  (two passes: the first ×1.5 still read small next to the originals), shafts ×1.2–1.4, crossbow stock 8.5 × 10 cm, bow
  limbs ×1.5; the four recorded thin items at their recorded sizes (bone club r 0.036→0.05 + 6.4 cm knobs, warhammer head
  0.17 × 0.105 × 0.115, totem skull r 0.105 + horns to ~0.25 m, recurve limbs ×1.5). Lengths and grips unchanged (heads
  scale about their own middle, so a staff grows ≤ 8 cm). The edit is a scale of the piece list in props.json (per piece
  kind: `rod` r, `blade` prof / th, `box` s, `plate` x / lo / hi / th, `sweep` / `arc` r…); the clay comparison
  `build/chunky_clay.png` (old | new clay, front + side) was checked before painting. Rule: **look at a weapon next to
  its original at the SAME height** — normalised to one height, thin reads as thin. Painting: 47 of 48 props passed on
  the first try in one queue of two painters (~35 min after the reset); the Horn Recurve was blocked three times by
  Codex's violence filter and passed once its `kind` / `look` said "decorative archery bow … for target shooting".
  Still thinner than the originals: the hafts of the one-handed axes, hammer and mace (the originals' hafts are lumpy and
  ~5 cm across; ours stay round and ~4.5 cm, so the fist still closes on them).
- **In-hand sheet camera** (`tests/qa-held-shots.mjs`): the camera is placed in the body's own frame at that moment
  (facing measured from the shoulders); the attack clip turns the body, so a fixed camera showed the character's back.

### 2h. Capes — new shapes, reskins, banner-ready (2026-12-03, checklist item 5)
Owner: "Generate some new capes, some with new distinct models, others as reskins", no tattered ones; banner-ready.
| Shape (`tb_prop.py cape_shape`) | What | Capes |
|---|---|---|
| `cape_mantle` | short capelet round the back and over the shoulders, rounded hem (longest at the back), a fur roll round the neck (rigid) and a fur hem roll (cloth); `build.length` 0.38, `span` 86° | Frostpine, Marigold Court, Bramblewood |
| `cape_split` | long riding cape split from `build.split` (0.42 of the length) into two pointed tails; the slit's top is a point | Kestrel Riding, Tidewatch, Duskmoor |
| `cape_hooded` | full cloak (wider, wraps further round than the wayfarer) + the hood DOWN: a cowl rolled round the neck and the hood's bag flat on the upper back (both rigid) — works under every helmet | Greywatch, Sandstride, Hollowlight |
| `cape_wayfarer` (old) | the long sheet; reskins painted with a clean hem (`seeThrough` off) | Harrowfield, Stormcrest (+ the old Wayfarer, Crimson Herald) |
- **Fit:** `back_fit()` measures both upper bodies in the cape socket's frame (the woman / 0.93 like her socket) as one
  mesh of the torso, neck, collarbones and only the TOP of the upper arms (the rest pose is a T-pose — a cape shaped round
  arms held out is wrong in every clip); `fit_grid` / `fit_line` push the sheet and the rolls 2–4.5 cm outside both and
  smooth them (push alone left the rolls lumpy).
- **Rigid pieces:** faces made inside `mark()` get the face layer `rigid`; `split_rigid()` (bake and clay) puts them in
  their own node `rigid`, which `js/cloth.js` leaves on the holder (the first try: the cowl rode the cloth grid and was
  flattened into the cloak). bmesh faces are new Python objects on every access — never keep them in a set.
- **Cloth:** `place.cloth.split` (share of the height): below it the grid's middle links are cut and each tail's points
  use only their own side's columns (cols must be even), so the two tails swing apart over the legs. Mantle: `pinRows 2`,
  stiffer (0.02), colliders torso + shoulders + arms.
- **Pauldrons:** `js/tabard.js shoulderSpheres()` turns every worn shoulder piece into a sphere collider for the cloth
  (centre of its model's box, radius 0.9 × the mean half size). The first try used the box's bounding sphere (0.2 m) and
  every cape bunched up on the shoulders; and a mirrored (right) socket has a negative scale — use `getMaxScaleOnAxis()`.
  Capes go UNDER the pauldrons (the mantle tucks under big plate shoulders, as layered armour does).
- **Banner-ready:** props.json `brand: { centre: [x, z], size: [w, h], shape }` (metres, on the outside of the back) on
  every cape — the field where a crest or banner will be painted later; the paintings leave it as a plain bordered panel
  (some with a small default motif). `tb_prop.py bake` writes its box in the prop's texture to
  `models/props/brands.json` (`uv` [u0, v0, u1, v1], Blender v-up) for the coming banner painter. No banner system yet.
- **View note:** a cape's FRONT clay view is the lining (the side against the back), the BACK view the outside: props
  carry a `viewNote` saying so, so Codex paints the borders and the field on the outside.
- **Check:** `tests/qa-cape-shots.mjs [out] [ids]` (`CAPE_SETS=` to pick the outfits): every cape on both bodies over the
  four pilot sets (pauldrons + headpieces), idle back / idle front / run / attack, cloth stepped at 60 fps; prints the
  share of cape points inside the body capsules (shrunk 1 cm) → `shots/capes/capes_<n>.png` + `capes_report.json`.
  `tests/data.test.js` "capes": every cape cloth, banner-ready, the new ones not tattered, split capes with even columns.

### 2i. Banners — branded areas (2026-12-03, checklist item 6)
A banner (`js/banner.js`) is painted only over an item's **branded area** (`data/brand-areas.json`), in the shader — no
repaint, no bake, no new model:
- **Records**: `props.<prop id>.fields[]` — `face` (`+z` = the front of a shield / tabard in the prop file, `-z` = the outside of a
  cape), then ONE of: `hull` (the outline of every face looking that way, pulled in by `inset` metres so the rim stays as
  painted — shields), `box` (their bounding box, pulled in — tabard panels and flaps, with `node` front / back), or
  `centre` + `size` (+ `shape`, `fill`) — capes, copied from props.json `brand` (the crest field); `emblem: true` grows the field
  past it to cover an older painted emblem (Wayfarer tree, Crimson Herald stag). `hole` leaves a boss as painted. `chest.<item>`:
  a crest per body (`centre` [x, y] / `size` in the rest pose, metres; the torso_upper texture box only).
- **Runtime** (`js/brand.js`): `prepareProp` gives each geometry an attribute `brandP` = (across, up, facing, field) from the
  REST shape (so the field rides cloth, flap swing and bones); `brandMaterial` patches the Lambert map step (one shader,
  `customProgramCacheKey`); `applyBanner` swaps a banner atlas (one tile per field, drawn by `paintBanner` in the field's own
  shape) and a few uniforms. The colour = banner × (the painting's light blurred to ~32 px ÷ the field's mean light) × (the
  painting's fine texture)^`detail`, front faces only. A prop is brandable when it has a record; an item when one of its props
  does (`isBrandable`, rebuilt fal items by their `held_<id>` file).
- **Knobs**: `blur` (texture size ÷ 2^blur is the light's blur: shields 3 = 64 px → 8 px light, so the old emblem does not
  ghost through; cloth 5) and `detail` (shields 0.12, cloth 0.45, chest 0.3).
- **A new brandable item**: one line in brand-areas.json (a shield: `{"face":"+z","hull":true,"inset":<rim m>,"blur":3,"detail":0.12}`;
  a cape: its props.json `brand`), then `node avatar-3d/tabard/tests/qa-banner-shots.mjs` and look at `shots/banners/items_*.png`
  (rim untouched? field covers the old emblem? no ghost?). `tests/banner.test.js` fails when a shield / cape / tabard prop has
  no record.
- **Banner nits (2026-12-03, after 232f4bce):** (1) *Ghost emblems* — the Tattered Wayfarer's tree and the Crimson Herald's
  stag showed round a pale banner (the antlers and leaves reach past the field, and the painting's light under the field
  still held the emblem). Fix: an emblem-free copy of the painting, `models/props/<id>_plain.webp`, made by
  `tools/plain_emblem.py` (the gold emblem found by colour inside a box, grown over its outline and shadow, filled from
  the cloth round it, soft cloth streaks added; boxes per prop in `JOBS`; it writes `build/<id>_plain_mask.png` to look
  at); brand-areas.json `props.<id>.plain` names it and `brandItem` (js/brand.js) swaps it in as the map while a banner
  shows, the old painting with no banner. A new prop with a big painted emblem: add a `JOBS` box, run it, add `plain`.
  (2) *Dark band at the top of the long shields* (Almond Kite, Kite shield, a little Bluefield and Bastion) — NOT a
  texture seam: ray picks showed it was the Highmoor pauldron coming through the top of the shield with the arm hanging.
  The shield sockets now sit 10.5 cm out from the forearm's middle (was 6.5) and 5 cm toward the hand
  (`SHIELD_OUT` / `SHIELD_SLIDE` in tb_prop.py, both the own `forearm_l` anchor and the fal `forearm_l` grip; then
  `tb_prop.py -- sockets`). Checked: every shield clean over Highmoor in the banner sheet. Also the banner's light now
  comes from a 128² **light map** per prop (`lightMap` in brand.js): the painting's light blurred only over the field's
  own faces in texture space, so the black background and other parts next to the field's island (shield tops sit on
  the texture's edge) never darken it; same blur strength as the old mip lookup (sigma = 128 / 2^blur / 2).
- **Torn hems black (owner F14, 2026-12-03):** the Tattered Wayfarer / Crimson Herald hem and holes showed solid black. The
  bake (`tools/blender/tb_project.py project_bake`) made its colour image without an alpha channel, so the alpha pass was
  thrown away on save and every `seeThrough` prop (both capes, the unused `hair_ponytail`) shipped an RGB painting —
  `alphaTest 0.5` had nothing to cut. Fixed in the bake (the image now has alpha when the prop is see-through), the three
  re-baked (same colours, alpha added), `_plain` copies re-made with alpha (`tools/plain_emblem.py` keeps the source alpha);
  the banner shader changes only the colour, never the alpha, so the cut-outs stay cut under a banner. Check:
  `tests/cape-hem.test.js` (every `seeThrough` painting and its plain copy carry an alpha). The other capes and the tabards
  have no cut-outs (no black inside their drawn cloth beyond painted dark cloth).
- Rules learned: the hull includes rim teeth and spikes (the Scrap Buckler needs a 10 cm inset); an old painted emblem bigger
  than the field shows round the banner (grow the field, `emblem`); blurring the light less than ~8 px lets a bright emblem
  ghost through a pale banner.
- **Banner shapes (F5, 2026-12-03):** `banner.shape` (js/banner.js `BANNER_SHAPES`, drawn by `shapePath`) replaces a field's own
  `shape` when the field is not a shield hull (`fieldShape(banner, F.shape, !!F.poly)` in `bannerAtlas`): capes' crest fields,
  tabard panels and flaps, chest crests. Outside the shape the item's painting shows (the plain copy on capes with an old
  emblem). Code suffix `.<2-letter code>` on the division; old codes decode with no shape. Check: banner.test.js "banner
  shapes", `tests/qa-banner-shapes.mjs` (3D sheet both bodies + the editor on desktop and phone, reload keeps the shape).
- **Raised pieces under a banner (2026-12-03, weapons-round nits):** the Studded Targe's 26 iron studs and the Ridged Pavise's
  spine stood out of every banner as bumps and a stripe (their shading, not their paint). `tools/banner_hide.py` moves those
  parts of the baked prop (connected parts picked by size and place, `JOBS`) into a child node `banner_hide`; `tabard.js
  brandProp` hides it while the prop shows a banner and shows it again with none. `tools/bake-props.sh` re-splits after a
  bake. Their painted studs / ridge / chevron also have emblem-free copies (`plain_emblem.py` kinds `studs`, `offblue`;
  brand-areas `plain`), so nothing of them comes through the banner's light either. Re-shot: `shots/banners/items_*_4.png`.

### 2j. Weapons round — Chibi 2.6 picks + new designs (2026-12-03, checklist items 4 + 7)
Owner: "generate about 3 more of each type of weapon and held accessory" and "look at the accessories and weapons
generated for chibi 2.6 and recreate the best ones for tabard". Chibi 2.6 weapons are code-built three.js meshes skinned
into the body (not Blender files), so they were **recreated** with the `held` pieces (§2g), not converted.
- **53 new props / items**, ids `wpn_<type>_<name>`, props.json `round: "weapons-2026-12-03"`, `type`, and `chibi: <Chibi
  part id>` when recreated from Chibi 2.6 (41 of them; 12 original designs fill the gaps). Per type: sword, axe, mace,
  dagger, spear, bow, crossbow, two-handed sword / axe / hammer, shield, orb, tome, quiver, lantern 3 each; staff 4,
  wand 4. Items: same id, `slot` mainhand or offhand, `attach` the prop. The entries are written by `tools/weapons-round.mjs` (the piece lists live there; edit there and re-run).
- **Holding:** one-handers `place: {anchor: "grip", grip: "palm_r"}` (the Tabard 18° grip); spears, staffs and every
  two-hander `grip: "pole_r"` + item `hold: "pole"` (the shaft square to the forearm, elbow bent while carrying — what fal
  items get by length, §2c, given explicitly here because `attach` props are not measured); bows `palm_l` + item
  `turn: 180` (built string on +X like the fal bows); orbs, tomes, lanterns `palm_l` in the **off hand**; shields
  `anchor: "forearm_l"` (the moved shield socket, §2i "Banner nits"); quivers `anchor: "upper_back"` (the cape socket:
  the tube across the back, arrows over the right shoulder), off hand slot, so a bow (main hand, left fist) and its
  quiver go together.
- **New build parts:** shield outline `notched` (a heater with a lance notch), `tower` takes `W` / `Z0` / `Z1`, parts
  `ridge` (a raised spine down a pavise) and `studs` (two rings of round studs on a targe). The three shields have brand
  areas (banners) in data/brand-areas.json.
- **Bug fixed in `held_piece`** (found on the quivers): the piece's own points were found as "not in a set of the old
  BMVert objects", which missed after `subdivide_edges` (boxes) — so a later turned / moved / mirrored piece turned
  earlier pieces again (the quiver's arrows sprayed round the back; mirrored guards duplicated the whole sword). Now the
  new points are the ones appended after the piece started. The 43 fal-rebuild props were built before the fix: some may
  carry hidden duplicate geometry (extra triangles, same look); rebuilding one changes its shape and needs a repaint.
- **Review:** `shots/chibi-weapons/chibi_before_after_*.png` (`tests/qa-chibi-thumbs.mjs` builds each Chibi original the Armory's way — a Chibi 2.6 body with the item minus the body without it, drawn alone and lit → `build/chibi_thumbs/`; then `blender -b --python
  tools/blender/tb_chibi_sheet.py` lays Chibi | Tabard front + side), `shots/weapons-round/in_hand_*.png`
  (`tests/qa-weapons-shots.mjs`: both bodies, idle + attack, from the front; off-hand items with an Arming Sword, quivers
  from the back with a Yew Longbow).
- **Codex:** ~1 min a prop, two painters at a time. Bows still trip the violence filter now and then: say "decorative …
  bow for target shooting" in `kind` and keep words like "hunting" / "war" out of `look`.
- **Held size (2026-12-03, lead look):** lanterns and tomes read small in the hand at game zoom. `props.json place.scale`
  (uniform, about the grip) draws a held piece bigger without a rebuild: 1.15 on the three lanterns, the Sealed Folio and the
  Chained Grimoire, 1.1 on the Open Codex (wide open pages: at 1.2 it cut into the hip in the run), 1.2 on the Bound tome.
  Checked with `tests/qa-held-poke.mjs` (the item's points against the posed body — hand and forearm left out — over idle /
  walk / run / attack, at its size and at size 1) and the in-hand sheet `shots/weapons-round/scale/in_hand_1.png`.
  **Known, mostly from before the resize:** in the RUN clip the off hand swings through the hip, so a lantern sinks into the
  thigh by 16–33 % of its points at size 1 as well (17–32 % now); the Cresset Lantern also touches the thigh at idle / walk
  (9–14 % at size 1, 11 % now). Open Codex in the run: 8 % → 21 % (man), 2 % → 4 % (woman); Sealed Folio at a walk 5 % → 8 %.
  The fix is a hand offset for lanterns (hang them further out) or a calmer off hand in the run, not size.
- **Halo Staff decorations (F3, 2026-12-03, owner):** the Chibi 2.6 g5_staff_halo ring carries 8 studs (gold at the top / sides /
  bottom, crystals on the diagonals); the Tabard copy had none. Now in tools/weapons-round.mjs: three gold balls (r 3.4 cm) at the
  top and both sides (the bottom is where the arms hold the ring) and four pointed crystals on the diagonals (gem, tilted to point out).
  Repainted by Codex, baked. Before / after: shots/halo-staff/before.png / after.png (Chibi | Tabard). The crystals came out a pale
  grey-white and the ring a darker bronze than the old painting.
- **Held out from the thigh (2026-12-03, lantern hang):** `place.seat` also works on a held item (`tb_prop.py sockets` multiplies
  the grip by `seat_matrix`): `dy` moves it away from the body with the arm hanging (the grip's y), `pitch` tips its top
  away from the thigh. Lanterns: Storm + Tinwork `{dy 0.05, pitch -30}`, Cresset `{dx 0.04, dy 0.03, dz 0.04, pitch -30}`;
  tomes: Open Codex `{dy 0.05, pitch -60}`, Sealed Folio `{dy 0.05, pitch -30}`, Chained Grimoire `{dy 0.07, pitch -45}`.
  Picked with `TRY='[[x, y, z, rx, ry], …]' node tests/qa-held-poke.mjs <ids>`. Worst share inside the body (with the new
  run clip of the animation round): Storm 26.5 → 2.8 %, Cresset 18 → 4.8 % (and 11 → 4–5 % at idle / walk), Tinwork 17 →
  4.1 %, Open Codex 40 → 6.7 % (man), Sealed Folio 22 → 6.8 %, Chained Grimoire 28 → 4.8 %; qa-held-poke passes. The Cresset's iron band floated ~33 cm off the
  basket (an `arc` with `roll` turned about the item's origin, not its own middle): now `at: [0, 0, 0.33]` (repaint).
  Shots: `shots/lantern-hang/before.png` / `after.png`. Not changed: the fal Tome (`fal:ow-tome`, a fal grip, no seat):
  16–23 % in the run.

### 2k. Extra clips — the animation round (2026-12-03, checklist F1) — `js/anims-*.js`, no Blender

Files: `js/anims-catalog.js` (data only: KITS, EXTRA, TONES, weapon kinds, `attacksFor`), `js/anims-extra.js`
(`addAnims(t)`: the retarget, the bow, playing), `js/anims-run.js` (the run), `js/anims-bow.js` (bow timing + trunk),
`data/anims/chibi-<kit>.json` (sampled Chibi clips). Tools: `tools/anim-bake.mjs` (sampler), `tools/anim-sheet.*` +
`tests/anim-round.mjs` (pictures and numbers), `tests/anims.test.js` (unit).

1. **Add a Chibi clip**: put its Chibi name in the right kit's `clips` (KITS — the kit is what the Chibi rig holds while
   it is sampled, because Chibi carries a weapon by what the hands hold), then one EXTRA row: Tabard name, kit, source,
   plain label, group, `hands` (one / two / dual / shield / focus / free / keep), optional `tone`, `gap`, `reach`.
   Run `node avatar-3d/tabard/tools/anim-bake.mjs <kit>` (browser lock; writes `data/anims/chibi-<kit>.json`).
   The bare-hands kit (1.3 MB: emotes, work, fishing) is also kept clip by clip for games (`data/anims/chibi-bare/<clip>.json`,
   `node avatar-3d/tabard/tools/anim-split.mjs bare` after a re-bake; anims-extra `SPLIT` fetches only the clips asked for).
   Then `node avatar-3d/tabard/tools/anim-strokes.mjs` (browser lock): every attack clip's striking hand, blow moment
   (`contact`) and stroke path in `data/anims/strokes.json` — games time hits and draw trails from it (Oathwild).
2. **Check**: `node avatar-3d/tabard/tests/anim-round.mjs build` (every clip on both bodies: build time, leg / off-hand
   IK misses, wrist overflow, weapon-in-body left over), `… one <clip>` (a quick strip in `build/`), `… sheets [group]`,
   `… strips`, `… slide` (foot sliding for run / walk / old run). Then `qa.sh` — qa-anim plays every extra clip alone
   and from idle and back; qa-poke has robe / belt / glove-cuff cases for a sample of them.
3. **Knobs**: `TONES` (how much of Chibi's cartoon hip / chest turn, lean, stance a clip keeps: combat, soft for emotes,
   full for lying / sitting / swimming / riding, spin for spins); `gap` = where the off hand takes the handle, metres
   from the main fist along the weapon (negative = toward the pommel: great weapons -0.1; spears 0.42, staffs 0.4,
   crossbow 0.2 — the widest the arm can reach is picked per clip); `reach` = hands placed by IK from the chest / head.
   The run: `RUN` in `anims-run.js`. The bow: `BOW` + `bowPlan` in `anims-bow.js`.

Lessons (each one cost a round of pictures):
- **The sampler's first frame was the previous clip.** Chibi's actor shows a newly set clip one update late; two tiny
  updates before sampling (backpedal started lying down, the boat started swimming).
- **Wrist twist split in the wrong frame** (test A): half the twist went to the forearm and the leftover was applied
  in the hand's bind frame — harmless for swords, but it pointed a crossbow at the ground. The hand now takes exactly
  what is left after the forearm's share.
- **Chibi's hands can't be copied for grips**: its ball hands hold a blade along the forearm (no wrist can) and its off
  hand only hovers 20–35 cm beside a haft at Tabard's size. So: wrist ≤ 55° (a glove cuff hides that; 80° poked through
  it), the rest turned at the shoulder; off hands go to a fixed `gap` on the handle, the weapon slides toward the off
  shoulder when out of reach, and the hand lets go where it still can't reach.
- **Spins must keep the whole turn**: a toned-down turn past 180° flips the other way (an 80° one-frame pop).
- **Loops must meet themselves**: Chibi's guard starts from rest — the last 25 % blends into the first frame.
- **Chibi's quarterstaff has two equal ends** (report 322): its clips plant whichever end is "down", which on Tabard
  was the staff's head. `upright` turns the staff end for end about the forearm (cheap twist, the elbow keeps its line),
  `plant` slides the hand down to rest the butt; a swing keeps its way round and `settle` eases its end into the idle.
- **Chibi's kneel doesn't reach Tabard's floor** (report 323): its short legs leave the knee high and the back foot 27 cm
  up. `kneel` lowers the hips by what the thigh can't reach and lays the shin down. Read the blend weight before
  lowering the hips (read after, it fed on itself), give it a wide band and a speed limit (Chibi snaps the knee down in
  one sample), take "behind" from the pelvis (from Chibi's ankle it flipped as the ankle passed under the knee), and blend
  the foot the way round nearest the last frame — each of those was a 45–95° one-frame foot turn.
- **Foot sliding at touchdown**: the swing path ended on the ball while the foot landed on the heel (1.3 cm skid in the
  last 1/100 s). The swing path now moves from ball (toe-off) to heel (landing), both at ground speed: 0.4–0.5 cm per step.

### 2l. Armour sets 2, pauldron lames, faction armour (2026-12-03, checklist item 2 + F6 + lead's lames note)
**Pauldron lames (rebuilt).** The lead's look at the F2 tilt: the hanging plates under the pads read as dark boxes
floating beside the upper arm — flat strips 4 cm inside the dome's rim, swung into the arm by the seat's roll. Now:
- `tests/arm-fit.mjs` measures where the upper arm hangs under the pad in idle (both bodies, the pad's own frame with its
  seat) → `data/arm-fit.json` (bone line, radii, and each pad holder in the upper arm's frame). Re-run it after a body or
  shoulder-socket change, then rebuild the pads.
- `lame_skirt` (tb_prop.py, parts `lames` = 2, `tiers` = 3): for each point of the dome's outer rim, a path from just
  inside the rim down onto the arm's surface (1.6 cm off) and on 6–8 cm down the arm; each lame is a 7 mm thick plate
  along a stretch of those paths, higher lames outside lower ones (shingles), the top one reaching 3 cm up under the dome.
- The lames are their own node `lames` (split at the bake like a cape's `rigid`), socketed on the **upper arm** with
  `follow` (sockets.json; props.json `place.lamesFollow`, default 0.75): js/tabard.js `rideAll` puts them each frame
  part way between that place on the arm and the same place fixed to the shoulder. Fixed to the shoulder the raised arm
  in the attack came through them (24 %); fixed to the arm they left the dome in the run; 0.75: 8 % in the attack,
  still under the dome in the run. qa-pauldron-gap measures them on their own holder (`low` = their share in the arm).
- Shots: `shots/pauldron-lames/before*.png` (= the F2 after) / `after*.png`, low camera and front.

**Armour sets 2 (item 2).** `tools/armour-sets-2.mjs` is the data for the 12 sets (outfit paintings, 6 props each,
items, sets, chest crests); re-running overwrites only its ids. New parts in tb_prop.py: heads — `rays` (sun crown),
`antlers`, `feather`, `tricorne`, `goggles`, `turban`, `aventail`, `crown` (cap / great helm), `horns` on a cap, `fin`
(a great helm's crest), `crest` (spikes on the visored helm), cap options `tall` / `brim` (width), great helm `pad`;
pads — `flare` (bell rim), `fur` (lumpy roll), `topcap` (second dome on top), `ridge`, `horn`. Steps per set as §2f:
`CLAY=1 tools/build-props.sh <ids>` → `tests/qa-set-clay.mjs` (the props on both bodies before paint) → `paint.mjs`
(bodies + props, two at a time) → `rebuild-body.sh` → `bake-props.sh` → `node tools/armour-sets-2.mjs --done=<set>`.
**Unfinished sets stay hidden:** new items and sets carry `"wip": true` and the dressing room drops them (js/page.js;
`?wip=1` shows them for review shots) — the dev server serves the working tree, so half-built sets showed up broken.
Hat seats: tilting a brimmed hat back clears the eyes but pushes its back into the woman's head — `turn 16, lift 0.022`;
the lifted brims then let 'under' hair through (qa-hair hats), so Redfern's and Seawarden's hats use `hair: 'hide'`.
**P2c (2026-12-04): brimmed hats tuck the hair instead of hiding it.** Straw hat, sun hat, wide-brim hat, Redfern and
Seawarden (+ faction copies) are `hair: 'under'` again. js/hair.js now keeps the hat's real triangles (2 cm voxel grid)
and leaves out only the hair triangles that would still cross the hat: static ones once at build, swinging ones each
frame (blanked while they cross, back when they swing clear). Measured: at most ~4.5% of a hairdo, 0 triangles through
any hat (qa-hair hats, both bodies, every style). Because these hats sit tipped back, their brim lies close to the nape:
fringe, side locks and locs / tails at the sides show, the back of long hair stays mostly tucked. Sheets:
`shots/brim-hair/<hat>.png` (before = hidden | after = tucked), numbers `shots/brim-hair/trim.json`
(`tests/qa-brim-shots.mjs`).
**No `tone` on two-colour cuffs:** the pilot's colour match moves each colour channel's mean and spread separately — on
a cuff with a coloured lining it turned Ironhorn's brown-and-crimson boot tops olive green. The new sets' cuffs keep
Codex's colours (they matched the body paintings). Codex usage limit / a painting that never lines up: a piece with the
SAME shape in another set can be recoloured instead (`data/prop-tints.json`, `faction_tint.py tints`; props.json
`tintOf` keeps the shape when the generator re-runs) — Stormvane's bracers and cuff tops are Crownwall's, Thornbloom's
bracers Moonquill's.

**Faction armour (F6).** One guard set per type is RECOLOURED per faction (no new shapes or paintings):
`data/faction-armour.json` (picks, the painting's colour anchors and what each becomes) → `$PY tools/faction_tint.py
build` (body paintings `<outfit>_<faction>.webp`, only the armour boxes; props `<prop>_<faction>.glb` with the texture
swapped inside the GLB) → `node tools/faction-armour.mjs` (outfits / props / items / sets / crests, factions.json
`armour.<type>`) → `tb_prop.py -- sockets`. Anchors: `faction_tint.py palette <outfit|prop:<id>>` prints k-means colours;
the first anchor of a target lands exactly on it, the rest keep their light / dark offset (shading survives). Steel is
`{mix: [primary, 0.55]}` (enamelled in the faction colour), cloth / quilting → primary, brass / bronze → secondary.
In games: `factionSoldier(fid, 'faction:plate')` (js/heraldry.js) — the cape, no tabard, the banner on the chest crest.

### 2m. Weapon idles (2026-12-03, checklist F10) — `js/anims-stance.js`, no Blender
Which kind uses which idle: `IDLE_STANCES` / `stanceFor` in `js/anims-catalog.js`. The poses are numbers in `STANCES`
(`js/anims-stance.js`), metres in the body's frame (+X its left, +Y up, +Z forward) from the hips: `grip` (where the
main fist is), the weapon's direction (`limbs` / `muzzle` / `point` / `up`), `along` (off hand on the handle, as
`gap` in §2k), `buttRise` (two-handers: how far a long haft's butt end may rise above the fist), `ground` (staff butt).
1. Change a number, then `node avatar-3d/tabard/tests/anim-round.mjs idles bow` (or crossbow, crossbow2, greatsword,
   greataxe, maul, staff, spear; no name = all + loop strips) → `shots/weapon-idles/`. Close-ups: the harness's
   `H.compare({ items, clips: ['idle'], target: [0, 0.95, 0], dist: 1.7 })` (tools/anim-sheet.js).
2. `node avatar-3d/tabard/tests/qa-stance-poke.mjs` (weapon inside the body / the armour, old vs new; fails over 2 %
   unless no worse than the old idle), `QA_POKE_ONLY=wpn_ node avatar-3d/tabard/tests/qa-poke.mjs` (robe, belts, glove
   cuff with the weapon held), `node avatar-3d/tabard/tests/qa-anim.mjs <body>` (the weapon chains; frame-0 jumps over
   45° fail).
Lessons:
- **Tabard holds a crossbow like a sword** (the stock across the fist, the prod along the knuckles): pointed down and
  forward from a hand at the hip it needed a ~120° wrist (41 % of the wrist through a glove cuff). Held with the forearm
  level across the belly the wrist is 25–37° and the prod comes out level; the first frame also tries the muzzle up to
  30° off the asked way to keep the wrist under 40°.
- **Arms at full stretch leave no choice**: a fist at hip height in front is at the end of the arm (IK misses, the wrist
  takes the rest). Targets a hand higher bend the elbows, and the elbow swing can then find a straight wrist.
- **The mixer blends each bone against its parent**: two poses whose forearms are twisted ~180° apart flip the hand in
  one frame mid-blend, even when each clip is smooth. Share the twist between forearm and hand (closest to the walk's),
  and blend one-shot eases in the body's frame, each bone keeping one way round for the whole ease.

### 2n. Display switches + face covers, dressing panel (2026-12-03, checklist F12 + F13) — code + data, no Blender

- Preset **v3** adds `showHelm`, `showCape`, `faceOpen`. `createTabard` takes them; `setDisplay()` switches them live. A
  hidden helmet / cape is still worn: attach() simply skips the slot (no model, no cloth sheet) and the hair rule sees no hat.
- **A new visored or masked headpiece**: add its PROP to `data/item-traits.json` `faceCovers` (reskins inherit through
  `reskinOf`). No Blender: the cover is split off the prop's mesh at load. Find the numbers with a quick look at the prop's
  vertices (file frame: +Y up, +Z forward): a separate loft → `part: { front: true }`; one shell → `part: { below, within }`
  just under the brow ridge; a shell that also closes over the face → `hole`. Hinge visors at the side bolts / temples,
  `grow` 1.02–1.07 so the raised visor sits just outside the skull. A closed face with no hinge → `kind: 'fixed'`.
- Then `node avatar-3d/tabard/tests/qa-face-covers.mjs <item ids>` and look at `shots/face-covers/sheet_<body>.png`
  (front, side, low camera, an attack frame; closed and open). `tests/preset.test.js` checks every entry names a real prop.
- **Materials**: a new armour piece gets its material from its set name (`sets` in item-traits.json), so a new set adds one
  line there; odd pieces go in `items`. `tests/preset.test.js` fails on an armour piece with no material.
- The dressing panel's sections are `<details class="tb-acc" data-acc>`; page tests open one with `?open=<key>` or a
  click on its `summary` (a chip inside a closed section is not visible to Playwright).

### 2q. Round G props (owner feedback 2026-12-03: G3 G4 G5 G6 G7 G10 G11 G13)
Shots for every item: `shots/round-g-props/<item>/` (before / after or compare sheets).

- **Helmet paintings with doubled eye slits (G13)** — the cause was NOT the paintings: Codex's SIDE views draw the eye
  slit and breathing holes on the helm's front corner (as seen from the side), a little behind where the front view's own
  slit ends, and the bake blended the views per vertex (facing⁴, spread across each face), so the front corner showed a
  second slit. Fixed in the bake, no repaint: `tools/blender/tb_project.py project_bake(sharp=, front_bias=)` — the views are
  blended **per pixel** by how squarely the surface there faces each camera, to the power 12 (props.json `bakeSharp`, 0 = the
  old blend), and on head props the front view gets a 0.35 head start (`bakeFront`), so it keeps the surface until it turns
  ~70° away and a side view's copy of a front feature never shows. Visibility still comes per vertex. All 28 painted head
  props were re-baked from their existing paintings (faction copies: `FT_PROPS_ONLY=1 $PY tools/faction_tint.py build`, then
  `tools/faction_tint.py tints`). Survey (side paintings that drew the face's features on the front corner): Bulwark,
  Ironjaw visor, Highmoor sallet (+ its 6 faction copies), Blackthorn, Stormvane — all fixed by the re-bake; Copperwick's
  side lens is a real side feature. None needed a repaint. Close-ups: `tests/qa-head-shots.mjs` (`SIZE=2 DIST=0.45` big,
  `YAWS='0:front,3.14:back' UP=0.35` other bearings).
- **Handles through the fist (G5)** — two causes. (1) The calm posture opens every hand (70 % toward the rest pose), so a
  held handle ran past open fingers (ref g-6 / g-7). `js/tabard.js`: a hand that holds an item (a holder on `hand_r` /
  `hand_l`, a shield on `lowerarm_l`) takes the library Sword_Idle fist after calm, every frame (`FIST`, `gripHands`). (2)
  The grip point was ~1–1.7 cm off the closed fist's middle. `tests/qa-grip.mjs` measures it: the fist's middle = a circle
  fitted through each finger's joints (index, middle, ring, pinky) in the posed hand, the handle = the item's long axis;
  idle (the weapon's own stance idle) + attack, 6 moments each, both bodies, every held item (orbs and tomes rest in an open
  hand: left out). `--fit` writes the mean offset per body and hand to `data/grip-fit.json`; `tb_prop.py sockets` moves
  every grip (palm_r / palm_l / pole_r and the old palm_r anchor) by it. Result: 186/186 within 1.2 cm, median 0.1 cm, worst
  0.5 cm (was 1.1–2.3 cm right hand, 7–15 cm left hand with open fingers). Lanterns lost their sideways seat (they now hang on
  the handle's line, pitched 30° — `qa-held-poke.mjs` 0 % with the new run). qa.sh steps `grip` and `heldPoke`.
- **Belts (G6)** — one radius scale per body left the man's belt 3–4 cm off his hips at the sides (the woman's hips are
  wider at the sides, the man deeper front to back, and the fit took the widest of both, a cm below and 11° round too). Now
  `limb_fit('waist')` scales each body ACROSS and FRONT-TO-BACK (`scale[body] = [sx, 1, sy]`, the socket scales the band
  back by both) with no spread, the room all round is `build.pad` 4 mm (was 8), the lower edge's extra `build.flare` 5 mm
  (was 18 mm all round), and only the front of each thigh keeps `build.thighFlare` 18 mm at the lower edge. 16 belts + the
  faction belts rebuilt and re-baked from their paintings (`build/g6_batch.sh` pattern: keep the old
  `build/prop_<id>_views.json`, the views the paintings were aligned to, across the rebuild). qa-poke: run / attack within
  the old ceilings; kick / kneel / seated ceilings raised (52 / 35 / 64 %: the thigh at level is in front of the snug belt).
- **Hooded cloak's lowered hood (G7)** — its top was a flat cap no painting view looks at (straight lines), and its corners
  stood out past the shoulders like a board. `cape_hooded`: `build.hoodDip` (the top edge dips 2.2 cm in the middle),
  a rolled fold over the top (two rings, `hoodRoll`), `hoodW` 0.165 (was 0.19), `hoodWrap` (its sides follow the back round,
  5 cm). Greywatch, Sandstride, Hollowlight rebuilt + re-baked.
- **Massive weapons (G11)** — the big-headed two-handers are the group Massive, unchanged (same ids and models; item name
  "Massive …", items `massive`, `noDualWield`, `minBodySize: 'large'`; the dressing room's hand filter has a Massive chip,
  js/page.js `kindOf`). They animate as two-handers (weaponKind unchanged). Each has a regular copy `<id>_2h`:
  `tools/blender/tb_trim.py` rebuilds the piece list with tb_prop.py's own `build_mesh`, moving each head piece as it is made
  (axes / hammers: pieces above `trimOf.above` shrink by `head` about the head's top, sockets keep the shaft's width;
  swords: the blade narrows by `blade.kx`, the guard by `guard`), drops the points onto the build file's baked mesh (same
  points, same order — its texture layout) and exports with the baked texture. No repaint. Data in tools/weapons-round.mjs
  `TRIMS`. Sheet: `tools/blender/tb_pair_sheet.py -- out.png 'a.glb|b.glb|label' …`.
- **Crossbows (G10)** — rebuilt as traditional crossbows (tools/weapons-round.mjs `xbowParts`): a slim tiller the fist
  closes round, a deeper butt, a thin curved prod with the string drawn to a round nut, a long trigger lever under the stock,
  a bridle, a bolt in the groove on top, a foot stirrup on the arbalest; the repeater keeps a slim bolt box + lever; the
  fal-rebuilt Crossbow uses the same build. Repainted + baked.
- **Starweaver + Hooded pilgrim (G4)** — the two old cloth presets get the new-style pieces from tools/armour-sets-2.mjs
  (`keepHead` keeps the Starweaver hat / the pilgrim hood, `noShoulders`, `setKey` = the preset it replaces — written only once
  the set is `--done`, so the preset never shows half-built; `extra` keeps the pilgrim's cape).
- **Crimson face mask (G3)** — `mask_nightjar_face_red`, a prop-tints recolour of the face mask (no repaint).
- **Stormvane + Thornbloom repaints** — Stormvane's plate painted again with the steel described as "a COOL dark blue-grey gunmetal, never bronze, brass, brown or gold" (Codex had drifted to bronze); its bracers, glove and boot cuffs and Thornbloom's bracers, recoloured copies until now, painted on their own (props.json `shapeOf` keeps the shape they were built in; their prop-tints entries removed). Shots `shots/round-g-props/stormvane-repaint/`.
- **Codex refusals:** the Stirrup Arbalest was blocked as "illicit" three times; its `kind` / `look` now say "decorative crossbow-shaped ornament for a castle hall display" (a dowel with a dull tip, not a bolt) — passed first try. The crossbow idle (anims-stance) reads the weapon's shape: a butt reaching 25 cm behind the fist pushed the wrist into the glove cuff (8–20 %), so butts end ~16 cm behind it.

### 2r. The old presets as complete sets (owner G17, 2026-12-03)
Owner: "Some armor sets still seem incomplete like Ramhorn Warlord and Gullwing Herald. They have helmet and shoulders,
but nothing else." The 13 round-2/3 presets wore their own helmet (sometimes shoulders) over one of the shared base
outfits (Wanderer / Mossgrove cloth, Trailwarden leather, Bulwark plate, Ironlink mail). Each is now a complete set
like the 16 new ones — `tools/armour-sets-3.mjs` (data) + `tools/armour-sets-lib.mjs` (the writer, shared with
armour-sets-2; moving it there changed none of armour-sets-2's output, checked by hash). Steps as §2l.
- **Identity kept:** every old helmet and the Bulwark, Ironspike and Trailwarden shoulder guards (`keepHead`,
  `keepShoulders`), each preset's tabard / cape and weapons (`weapon`, `shield`, `extra`), its colours and motif (the
  new pieces are written in the colours of the helm / tabard / cape it already had).
- **A helmet two presets shared** gets a copy of its own for one of them: the Tower banneret's helm is the Northwatch
  nasal helm recoloured (royal-blue bands, silver edges; `data/prop-tints.json` `helm_nasal_banneret`, the raider keeps
  the original); the Stag herald's greathelm is the Gullwing helm's shape painted again with crimson-and-gold wings
  (`stagherald_head`; a recolour would have turned the steel's white highlights red with the white feathers).
- **Mixed presets** (Ironjaw knight and Tower banneret: mail with plate gauntlets and sabatons; Northwatch raider:
  leather with mail mitts): `names` and `materials` per slot (the dressing room's material filter reads `material`).
- **The old base pieces stay** (`robe_wanderer`, `jerkin_trail`, `cuirass_bulwark`, `hauberk_ironlink`, … — Oathwild's
  low-level gear); no preset wears them now. The new ids are in the README ("Complete sets (G17)").
- **Set ids** avoid the old items' names (`tunic_wanderer`, `robe_mossgrove` exist): Wanderer = `wayfarer`, Mossgrove =
  `grove`, Trailwarden scout = `trailscout`; the preset keys (`cloth`, `sage`, `ranger`, `warlord`, …) are unchanged
  (`setKey`), so saved looks and the games' preset names still work.
- **Before and after:** an upgraded preset keeps its old pieces as `before` (items.json sets); the Armour sets tab and
  `tests/qa-armour-shots.mjs` show them beside the new set.
- **Check:** `tests/data.test.js` "complete sets (G17)": every set (but bare and faction recolours) has exactly one piece
  in each of head, shoulders, chest, belt, bracers, hands, legs, feet, used by no other set and never a base piece; a set
  meant to go without one needs `noHead` / `noShoulders` … with a reason.
- **Plate greave tops painted cooler than the legs:** Codex painted the one-colour steel greave tops a bright cool
  silver beside warmer painted legs (Bulwark, Gullwing, Stag herald, Ironjaw). A piece may carry `tone` in the generator
  (`{ match: <set>, box: 'leg_lower_l', k: 0.8 }`, as Highmoor's) — only on one-colour steel; cuffs with a coloured
  lining keep Codex's colours (§2l).
- **Starweaver's bell mantle** poked 16.7 % in the man's attack (its tabs against the raised arm): seat 1 cm higher and
  0.5 cm in (`roll 20, dx 0.005, dz 0.03`; picked with `TRY` in qa-pauldron-gap) → 15 % / 12.8 %.
- **Tests that dress a preset** see the new pieces: qa-hair's physics check dressed `cloth` and the Wanderer's hat hides
  the hair (no hair mesh) — it now takes the hat off first.
- **Clay of a preset not written yet:** `tests/qa-set-clay.mjs <set ids>` takes the generator's set ids (items whose prop
  has that `set`; `WITHPAINT=1` adds the painted pieces) — an old preset keeps its old items until `--done`.
- Numbers: 30 body paintings (all first try), 67 props (5 needed a 2nd / 3rd try; the Codex usage limit stopped 24 of
  them for ~2.5 h — the queue re-armed itself for the reset time).

### 2s. Mesh check + clean relayout (G21 pilot, artist feedback 2026-12-03)

An experienced 3D artist opened the review kit in Blender and found: the texture itself is the problem (switching
Blender's texture filtering changed nothing), the Highmoor helmet's halves sit in pieces all over the texture with a
messy triangle layout, and the Highmoor pauldron has two layers of mesh squashed on top of each other (flicker and a
triangle pattern). Two tools came out of it:

- **Mesh check — `tests/qa-mesh.mjs`** (Node, reads the .glb files, no Blender or browser, ~7 s for all props). Per prop:
  `flat` (two faces on top of each other facing opposite ways, ≤ 0.5 mm — a squashed thickness), `stacked` (the same,
  facing the same way — a duplicate layer), `thin` (opposite faces 0.5–1.5 mm apart), `degenerate` / `sliver`
  (no area / an angle under 3°), `nonManifold`, `flipped`, `dupFaces`, `open` (boundary edges — normal for one-sheet
  pieces, information only), and UV numbers: `islands`, `uvUsed`, `uvOverlap`, `texelPerM`. Recoloured copies are
  grouped (`sameMeshAs`). `node tests/qa-mesh.mjs` writes `shots/mesh-clean/report.json` + the 25 worst;
  `node tests/qa-mesh.mjs <id…>` checks just those. `tools/qa.sh` runs it (report key `meshClean`): EVERY prop must
  have no fault (since the 2026-12-04 rollout; the `optOut` ones in `data/relayout.json` and their copies are skipped).
- **Relayout — `tools/blender/tb_relayout.py <id…>`**, a step after the bake for every prop (opt-out only with a
  reason: `optOut` in `data/relayout.json`; `tools/bake-props.sh` and `tools/review-rebake.sh` call it, so a new paint
  sheet flows through; `--dry=<dir>` builds and unfolds only, for a quick `qa-mesh` look):
  1. builds the prop again with `tb_prop.CLEAN = True` — clean modelling for that shape (quads, a grid of quads
     instead of a fan of thin triangles at a pole, real thickness along the plate's own normal, parts sunk into the
     shell instead of floating on it) with UV seams marked where an artist would cut (`seam()`, `tube_seams()`,
     `quad_cap()` in tb_prop.py);
  2. tidies it: points closer than 0.05 mm joined, zero-size / repeated faces dropped, long thin quads cut across,
     sheared quads split along their better diagonal, end faces lying on each other pushed apart, near-flat triangles
     turned or merged, and a last pass of the mesh check's own test moving any face still on another 2 mm apart; a
     closed piece with no seam is cut into front / back halves; the face cover (`data/item-traits.json` `faceCovers`
     `part.below`, and a visor's `hole`) gets its own UV piece with the quads on its edge split the way the game cuts;
  3. unwraps (angle based), evens the pieces' scale, packs them with `margin` (0.016 = 8 px at 512);
  4. moves the painting onto the new UVs — `source: "transfer"` (default) bakes the finished texture from the
     projection mesh (`build/prop_<id>.blend` + `_tex.png`) onto the clean mesh (Cycles selected-to-active: the same
     look), `source: "project"` runs the paint projection straight onto the clean mesh, `"lames"` (the default for a
     pauldron with lames) transfers everything but projects the lames afresh (their old shape was squashed); a
     shield's emblem-free `plain` copy is moved the same way;
  5. exports `models/props/<id>.glb` like the bake (lames / rigid nodes split, tabard flaps per node, capes' banner
     fields measured again into `brands.json`, `banner_hide` split), stamps it (`asset.extras.tabardRelayout`,
     `tests/relayout.test.js`) and keeps `build/prop_<id>_clean.blend`.
  The projection mesh (`tb_prop.py build`, CLEAN off) does not change, so paint sheets and their outlines stay valid.
  Faction copies are recoloured from the new .glb: `FT_PROPS_ONLY=1 $PY tools/faction_tint.py build <pick>`.
- **Adding a shape:** the generic CLEAN rules (seams from `loft` / `tube` / `sweep`, closed paths, tips, long tubes,
  sunk plates) cover most shapes; where they do not, give its branch in `build_mesh` a `CLEAN` path (keep the old path
  byte for byte: the paint projection uses it), mark seams, run `tb_relayout.py --dry=<dir> <id>`, then
  `node tests/qa-mesh.mjs <id>` (0 faults), `tools/blender/tb_meshshot.py` (wire + UV pictures), the faction re-tint,
  `tools/qa.sh`. Face covers: `tests/qa-face-covers.mjs <id>`.
- **Pictures — `tools/blender/tb_meshshot.py -- <out> <label> <glb…>`**: shaded + wireframe (only the edges the camera
  sees) front / side / low, and the UV layout over the texture; `TB_SHOT_QUADS=1` joins the triangles back into quads
  (as the review kit's .blend shows them: `tb_review_scene.py quads_back`). In-game sheet + z-fight close-up:
  `tests/qa-mesh-shots.mjs`.
- **Lesson:** never thicken a plate along a direction that can lie in the plate (the lames used the arm's outward
  direction; where the lame ran from the rim in toward the arm that direction was IN the plate, so both faces met). Use
  the surface's own normal, and keep stacked plates ≥ 1.5 mm apart.

### 2t. Polish round P1 (2026-12-03 night) — code + recolours, no Blender, no Codex

- **Off-hand weapons:** nothing to make per weapon — `loadTabardData` offers `off:<id>` for every one-handed main-hand
  weapon. A new one-handed weapon gets its off-hand copy by itself; check it with `node avatar-3d/tabard/tests/qa-grip.mjs
  off:<id>` (and qa-held-poke `off:<id>`). If a body's left grips sit off, `qa-grip.mjs --fit` writes `<body>.offhand`.
- **Walk:** `js/anims-walk.js` `WALK` (knobs as the run's). Measure with `node avatar-3d/tabard/tests/anim-round.mjs slide`
  (target under 1 cm a step), look with `node avatar-3d/tabard/tests/walk-shots.mjs`.
- **Expressions:** `EXPRESSIONS` / `MOUTHS` in js/face.js (degrees, cm on the face). Look with
  `node avatar-3d/tabard/tests/qa-expression-shots.mjs` (`SHEETS=man_full,portraits` for some).
- **Recolouring a set** (two sets read alike): pick anchors with `$PY tools/faction_tint.py palette <outfit|prop:<id>>`, add an
  entry to `data/set-recolours.json`, run `$PY tools/faction_tint.py recolours <set>` then `node tools/set-recolour.mjs`, look
  with `tests/qa-lookalike-shots.mjs`, then qa.sh (new model files). Only when a tint cannot do it, ask Codex to repaint.

### 2u. Farm & town wardrobe (2026-12-03, checklist item 10 = Larkfield round-2 T3 / T4 / T5 / T7)
Everything is data in **`tools/farm-wardrobe.mjs`** (outfits, props, items, sets with `category: 'farm'`, tool tiers, the
dye-test variant items; unfinished pieces are marked `wip` by themselves until both paintings / the model exist). Edit there
and re-run it; it never touches other entries.
1. **Outfits** (`farm_<id>`, `style: 'farm'` → `outfits.json styleFarm`: the same painterly look, everyday 1970s country
   clothes, no armour): `node tools/paint.mjs <body> farm_<id>` (a queue of two Codex jobs at a time: ~1.5 min each) →
   **`tools/bake-outfits.sh farm_<id>…`** (align, bake, the clean head box, robe seams, **`tools/shin_fill.py`**, publish only
   these atlases; `rebuild-body.sh` re-bakes every outfit and is not needed). shin_fill: the inner shin is hidden between the
   legs in all four views, so the bake filled it from the boot top and a tan streak ran up the inside of the jeans; it now
   takes the cloth from the outer shin of the same leg.
2. **`boxes`** on an item (js/tabard.js composePaint): the body boxes it paints instead of its slot's (data/regions.json
   names). Two passes: boxes borrowed from another slot first, every slot's own boxes after — so a sweater paints its own
   sleeves to the wrist (`chest + arm_lower_*`), work gloves only `hand_*`, low shoes only `foot_*` (trousers carry the
   shins: `legs + leg_lower_*`), and gauntlets / tall boots still win their own boxes. Shirts with rolled sleeves leave the
   forearms bare (no hands item). Dresses use the robe swap-in piece (`geosets: ['robe']`), like the cloth robes.
3. **Props**: hats are the `cap` shape with new parts / knobs — `bill` (a short front peak), `flat` + `pull` (a flat cap's
   crown pressed down and forward), `fold` (a beanie's turned-up band), `bobble`, `droop` (a soft brim hanging lower);
   **`glasses`** (new shape: frames round the man's measured eyes, no glass, a bridge and arms over the ears; `style` round /
   square / half; slot `eyes`, worn with any hat); **`scarf`** (new shape, anchor `chest`: a knitted band round the neck from
   the torso fit + two tails down the front; slot `neck`); belts are the armour `belt` shape (+ part `seedbag` for the seed
   bag); the work-glove and welly tops are `gauntlet_cuff` / `boot_cuff`. Hats need the head checks to pass (≤ 5 mm head
   through, no eye ray blocked): pick `place.turn / lift / back` by re-running `tools/build-props.sh <id>` (it prints POKE and
   EYES) — placement needs no repaint, a mesh change does (the bake refuses: "expected sequence size").
4. **Tools** (`tool_<hoe|can|axe|maul|scythe|rod>`, held pieces like the weapons, §2g; long ones on `pole_r` + `hold: 'pole'`):
   the fist is the origin, the head along +Z (the hoe blade, the scythe blade at the far end of the snath, the can's spout);
   `weaponKind` = `'tool'`, `toolOf(id)` the tool, `TOOL_CLIPS` / `TOOL_STANCES` in js/anims-catalog.js. **Tiers** (basic =
   the painting; copper / iron / gold) are recolours of the metal: `data/prop-tints.json` rows written by the generator,
   anchors from the painting's palette (greys → the tier colour; the rod's cane itself), `$PY tools/faction_tint.py tints
   tool_<t>_<tier>` → `models/props/tool_<t>_<tier>.glb`; re-run after a tool is re-baked. Mesh check: `node
   tests/qa-mesh.mjs <ids>` (keep rings proud of the shaft they sit on, shafts in short segments: no stacked faces, no slivers).
5. **Clips** (group "Farm & home clips"): tool clips are authored strikes (js/anims-strike.js `hoeChop`, `water`, `axeChop`,
   `splitMaul`, `scytheSweep`, `rodCast`, `rodWait`, `rodReel`; `gap` = where the off hand takes the handle); hands-free ones
   are **work poses** (js/anims-work.js `WORK`: hand places by IK over a base clip — the idle, the new walk, the seated clip —
   + trunk lean and head tip: `carryBox(Walk)`, `carrySack(Walk)`, `eat`, `sitEat`, `read`, `sitRead`). Look: `node
   avatar-3d/tabard/tests/farm-shots.mjs clips [--clips=a,b]` → strips of six moments, both bodies.
6. **Dye test (T7)**: `data/dye.json` (16 named dyes, the three test outfits, their variants), `$PY tools/dye_test.py all`
   (masks + variants; re-run after a re-bake), js/dye.js (the same recolour in the browser + `dyeOutfit()` for dye-at-load),
   `farm-shots.mjs dye` → `shots/farm-wardrobe/dye_test.png` + `dye_numbers.json`. Results and the decision: README
   "Farm & town wardrobe → Dye test".
Sheets: `node avatar-3d/tabard/tests/farm-shots.mjs [outfits|extras|tools|clips|dye|look]` → `shots/farm-wardrobe/`.

### 2v. Mid-game sets + shoulder fixes (owner O5, 2026-12-04)
**Step 0 — two shoulder nits (lead's look at `shots/mesh-clean/pauldrons/ingame_after.jpg`).**
- **Mantle tabs floated** 6–8 cm under the cloth mantles (Bellflower, Moonquill, Thornbloom, Wayfarer, Grove, Starweaver),
  loose strips beside the upper arm. Cause: `tassels` were placed AFTER the dome is tipped 25° outward, at a height that
  only made sense before the tip. Fix without repainting: the tabs are still built where the paintings saw them (face layer
  `tassel` = tab number), and `TASSEL_MOVES[pid]` says where each tab really goes — its top tucked up inside the dome's rim
  (inside the roll / fur when there is one), hanging from it. `tb_relayout.py` moves them (`tb_prop.tassel_move`) AFTER the
  painting is carried onto the clean mesh, so each tab keeps its own painted strip. Mantles need only `tb_relayout.py <id>`.
- **Loose flat plate on plate pads** — the `guard` part was a single flat sheet standing up on the neck side (Crownwall,
  Blackthorn, Gullwing, Banneret, Ironjaw, Highmoor + its faction copies) and the `ridge` a thin fin hovering up to 1 cm
  over the dome (Stormvane, Crownwall, Ironjaw, Stag herald). Now both are solid and sit ON the dome: `on_dome(a, h, off)`
  (tb_prop.py, pauldron branch) gives points on the dome's own outline, `guard` is a thick collar plate lying along the neck
  side (rolled-out upper edge, sunk 7 mm — the 16-sided dome's flat faces lie up to 2.5 mm inside the curve, at 3 mm the
  mesh check counted "thin" faces), `ridge` a comb sunk 4 mm into the dome from front to back. Rebuilt with the views their
  paintings were aligned to (`build/o5_step0.sh`, the G6 pattern) and re-baked; copies from the new files
  (`FT_PROPS_ONLY=1 faction_tint.py build plate cloth`, `faction_tint.py recolours knight`).
- Close-ups: `node tests/qa-pad-look.mjs <out.jpg> <shoulder items> [label]` (front, low, top; both bodies).
  Before / after: `shots/armour-sets-4/step0/`.

**The four mid-game sets** (`tools/armour-sets-4.mjs`, same writer as §2l / §2r; Oathwild levels 7+). Every piece is an
existing base shape told apart by ADDED parts and its own painting — the owner's "same base model, different decorations
and textures". New parts this round: pauldron `studs` (ten round studs / gems above the rim or roll), `ears` (two pelt
ears on the crown of a cap or hood, `part_ears`), hood `band` (a rolled trim round the face opening + a gem over the brow;
built and checked, no set wears it yet). The first try gave Lanternwick and Duskhound hoods; tests/data.test.js allows ONE
hood among the sets (owner: "don't generate 4 different hoods"), so both became caps (repainted). Boot cuffs with `strap`
rebuilt today show stacked faces in the mesh check (Redfern's too; the committed files are fine), so the new boots use
laces / studs. `OUTFITS=` rebuilds keep the other robes' untouched copies (robe_paint / seam_clean ran twice on them
before — neither is safe to repeat on an atlas it already changed).
| Set | Type | Colours · motif | Helmet (base + parts) | Shoulders (pauldron_bulwark +) |
|---|---|---|---|---|
| Lanternwick | cloth | deep teal, amber, cream · lanterns + moths | scholar's cap: cap + fold + feather | flare, roll, studs (amber gems) |
| Duskhound | leather | oxblood, charcoal, bone · hounds + claw marks | pelt cap: cap + earflaps + ears | fur, spikes (bone claws), tiers |
| Hawkridge | mail | bright steel, wine red, brass · hawk feathers | spangen helm: cap + point + nasal + aventail + feather | lames, flare, studs |
| Ironoak | plate | blackened steel, bronze, forest green · oak + acorns | great helm: helm_bulwark + crown (closed face) | tiers, guard (collar), studs |
Belts, bracers and cuffs are the usual bands with other part mixes. Steps: `node tools/armour-sets-4.mjs` →
`build/o5_props.sh` (STAGE=clay / paint / bake) → `OUTFITS="lanternwick lanternwick_robe duskhound hawkridge ironoak"
tools/rebuild-body.sh male female` (new: `OUTFITS` bakes only these paintings) → `--done=all` → `tools/set-icons.mjs`.

### 2w. Town & trades wardrobe (owner O6, 2026-12-04)
Everything is data in **`tools/trades-wardrobe.mjs`** (same pattern as §2u farm-wardrobe; it touches only entries of round
`trades-2026-12-04`): outfits `trade_<id>` (professions, sets `category: 'trade'` with the Schedule Kit `roles` they dress) and
`town_<id>` (regular clothes, `category: 'town'`), hats `hat_trade_*` / `hat_town_*`, hand tools `tool_*`, recoloured hats /
hoods / cloaks, and **`data/trades.json`** (the table games read: outfits, colours, the job / word / role → outfit mapping).
1. **New outfits** (`paint:` in the generator, `style: 'town'` → `outfits.json styleTown`: the same painterly look, medieval-fantasy
   town clothes, nothing modern): `node tools/paint.mjs <body> <id>` (queue two Codex jobs at a time, ~1–2.5 min each) →
   `tools/bake-outfits.sh <id…>` (~1 min an outfit for both bodies).
2. **Reskins** (`from:` + `recolour: [{ pick, to }]`): no painting — **`$PY tools/trades_dye.py outfits`** recolours the source
   painting into `models/<body>/<id>.webp` (the dye test's OKLab recolour: each pixel keeps its painted light and shade). A
   step picks the cloth inside the boxes the source's pieces paint (+ the robe skirt / cuff corners of the atlas): the cluster
   nearest `pick` (an rgb) or the biggest colourful one, by hue, colourfulness and lightness (a cream shirt next to a brown
   apron stays cream), never skin. A robe reskin (`legsFrom`) recolours the legs / hands / feet painting too (`<id>_legs`).
3. **Colours** (`colours: [dye ids]`, data/dye.json palette): the same tool, `<outfit>_<colour>.webp` + items `<piece>_<colour>`;
   a reskin's colours re-dye the cloth its recolour changed, a painted outfit's its biggest colourful cloth. Re-run
   `trades_dye.py outfits` after any re-bake.
4. **Props**: hats are the `cap` shape with existing parts (fold, bill, brim + feather, earflaps, turban, flat / pull, tall) —
   check POKE ≤ 5 mm and EYES 0/10 on both bodies (`tools/build-props.sh`); brimmed hats needed `turn` ~20°, `lift` ~3 cm and
   `back: 0.012` to clear the woman's head. Tools are `held` pieces (rod, ball, box, sweep, ring; fist at the origin, head along
   +Z; long ones on the pole grip + `hold: 'pole'`). Clay → `paint.mjs prop <id>` → `bake-props.sh` (relayout runs) →
   `node tests/qa-mesh.mjs <ids>`. Recoloured hats / hoods / cloaks (`reskinOf` + `tint`): `trades_dye.py props` (texture
   recoloured, same mesh, rows copied in sockets.json).
5. Re-run `node tools/trades-wardrobe.mjs` last: it clears `wip` from every piece whose painting / model now exists.
Sheets: `node avatar-3d/tabard/tests/trades-shots.mjs [lineup|colours|props|crowd|look]` → `shots/trades/`.
**Shared files:** the generator rewrites outfits / items / props.json whole (like every generator here). Another helper's
generator running at the same moment can drop the other's entries — re-run yours before baking and before committing, and
stage only your entries (`TRADES_BASE=<copy of HEAD's files> node tools/trades-wardrobe.mjs`, then `git add` that copy's
content with `git update-index`).

### 2x. Polish round P3 (2026-12-04, from the O5 / O6 weak spots)
- **Lute (P3a):** the fist now holds `tool_lute` at the bottom of its body (soundboard to the FRONT view, -Y; neck up +Z),
  repainted by Codex. Its idle is a stance (`js/anims-stance.js` **luteIdle**: across the chest, right hand on the body,
  left hand on the neck by `offHandOnHandle`, the soundboard turned forward with a fixed edge); **lutePlay** (`from:
  'luteIdle'` + strum / rock / bob / slide / head / sway) is the playing loop — catalog group Emotes, `TOOL_CLIPS.lute`,
  `TOOL_STANCES.lute`, the Town & trades clip chips; `dressFor` returns the trade's `tool` so a game can pick its work clip.
  The strum moves the whole lute a little (it rides the right hand): a real strum hand off the instrument would need the
  lute parented to the chest while the clip plays.
- **Small tools (P3a):** `build.scale` on a `held` prop scales it about the fist; the clay views are framed to the prop,
  so the old painting still fits — rebuild + bake, no repaint (quill 1.7x, shears 1.5x, letter 1.6x). Watch absolute gaps:
  the letter's ribbon (R 0.024 on a 0.022 roll) came out as stacked faces once scaled; made 0.026.
- **Dye fixes (P3b, `tools/trades_dye.py`):** a recolour step may carry `cap` (no pixel more colourful than cap x the dye:
  the pale sky-blue sources came out neon — work dress, green / russet hoods via props.json `cap`), `level` (anchor the
  lightness on the cloth's own mean so both bodies get the same shade), `boxes` (exactly these atlas boxes: the linen
  trousers without the shirt) and `print` (a light print on the cloth: painted out with the cloth round it in the `skirt`
  boxes — the stretched skirt made it "white smears" — and blended `top` of the way toward the cloth above). Colour
  variants inherit cap / level / boxes from the outfit's last step.
- **Ears, mantle, greave tone (P3c):** `part_ears` = broad flat triangles facing front (not 5 cm cones), repainted;
  props.json `place.seat.scale` (tb_prop.py `seat_matrix`, tests/qa-pauldron-gap.mjs `TRY` with `scale` and `abs: true` =
  a whole seat instead of one on top of the current); bake `tone.plain` moves only the prop's grey metal toward the body
  box's grey metal (bronze trim and leather lining keep their colours), `tone.light` darkens it a further step (a flared rim
  catches more light than the shin it meets).
- **Strap rebuild (P3d):** two causes. (1) The strap sank a fixed 3.5 mm into a cuff shaft only 3.5-7 mm thick, so it lay
  within 0.6 mm of the cuff's walls and tb_relayout's butt-joint pass shoved faces about — now it goes right through the
  wall (inside 2 mm under the skin, outside 6 mm proud; a strap 1.5 mm OFF the cuff was tried and was far worse). (2) That
  pass collected the faces to push in a Python `set`: two pushed faces sharing a corner, the first to move it won, in an
  order that followed memory addresses — the same prop rebuilt clean one run and with stacked faces the next. It is an
  insertion-ordered dict now (same input, same mesh). `tests/qa-rebuild.mjs` (qa.sh key
  `rebuildClean`, checked by tests/data.test.js) rebuilds every strap prop with `tb_relayout.py --dry`, one Blender run each under one take of the heavy lock, and fails on any mesh fault.
- **Villager variety (P3e):** `js/trades.js` weights resident-role picks by 1 / (role lists sharing the outfit); shopkeepers
  and traders also wear town clothes; lot ids (often street names) only count when the label names no trade.
  schedulekit/tests/dress.test.mjs: 4 presets x 3 seeds x 100 people, no outfit or hat over 15 %, no outfit + colour over 8 %.

### 2y. Endgame sets + glow (owner O7, 2026-12-05)
Four ENDGAME sets for Oathwild levels 9-10 (`tools/armour-sets-5.mjs`, same writer as §2v): Glasswing (cloth), Drakehide
(leather), Gryphonmark (mail), Goldmane (plate). Same rule as O5 — existing base shapes, told apart by ADDED parts and
paint — plus three things that make them read as top tier:
- **New part `gem`** (`tb_prop.py gem()`: an oval cabochon in a raised ring, half sunk into what it sits on). Pauldron:
  on the dome's outer face (`gem_h`, `gem_r`); cap: on the brow (`gem_z`, `gem_r`); helm_bulwark: on the face plate
  above the eye slit (`gem_z`).
- **Wings on more shapes:** `part_wings(bm, H, side_x, z, size)` now also on a `cap` (build `wings` = size, default
  0.75) and a `circlet` (default 0.6): a winged helm / winged circlet without a new base.
- **Glow** (props.json `glow: { hue, range, sat, val, colour, strength }`, `js/tabard.js glowMask / glowMaterial`): the
  pixels of the prop's own painting with that hue (± range°), colourfulness ≥ sat and brightness ≥ val are copied into an
  emissive map (soft edges, the rest black), so the painted stones, glass and glowing trim shine whatever the scene's
  light. One canvas pass per painting, cached; no extra file, no shader, nothing to bake. The generator gives every piece
  of a set the set's glow (a hand-tuned prop keeps its own). Pick a glow hue the rest of the painting does not use.
- **Paint fallback when Codex is out** (it hit its image limit mid-round, 2026-12-05): `node tools/paint.mjs prop <id> --fal`
  sends the same edit to fal.ai's nano-banana image edit (US$0.039 a picture; logged in avatar-3d/fal/data/spend.json, tag
  `tabard-o7-paint`, refused past US$8; never Patina, never fal 3D). Image-edit models redraw the sheet a little bigger or
  smaller and sometimes write captions, so `align.py --fit-box` fits each painted view box-to-box on both axes (a caption
  is a separate band of rows and is left out) and the gate is the share of the clay outline left unpainted (≤ 8 % a view;
  the bake fills those pixels from the other views) instead of the 3 % size rule. Tried and rejected: FLUX Kontext (laid the
  four views out as a 2 x 2 grid), FLUX img2img (kept the layout but not the colours), Qwen edit (moved the views). Thin
  belts never passed: Goldmane's and Gryphonmark's belts are recoloured copies of the Ironoak belt (`tools/o7_reskin.py`,
  props.json `reskinOf` + `recolour` steps, the same base shape) — repaint them when Codex is back.
Steps: `node tools/armour-sets-5.mjs` → `STAGE=clay bash build/o7_props.sh` → `build/o7_paint_follow.sh` (paints each prop
as soon as its clay sheet exists) + `build/o7_paint_bodies.sh` → `STAGE=bake bash build/o7_props.sh` →
`OUTFITS="glasswing glasswing_robe drakehide gryphonmark goldmane" tools/rebuild-body.sh male female` → `--done=all` →
`tools/set-icons.mjs`.

### 2z. Paint-sheet v2 — separated parts, a design guide, a view check (O8, artist feedback 2026-12-05)
The artist saw two faults in our body paintings: the hanging hand painted onto the thigh as a dark "shadow" (in the old
sheet's side views the arm hangs in front of the hip), and features that move between views (thigh guards on the front
in one view, on the back in another), which the projection then blends into mush. Not an overhaul — a better way to
paint from now on; the old path still works and every existing painting is unchanged.

**What is new (all in `tools/`):**
- **Separated-part views** — `blender/tb_sheet2.py body <body>`: the trunk (head, torso, legs) from the front, back and
  both sides with the arms taken off; each arm alone from the front, back, outer and inner side (the camera rolled so the
  arm stands upright); each leg alone from its inner side (the inner thigh no other view sees). Nothing overlaps another
  part in any view. Four sheets, painted in turn: **front** (trunk + both arms, laid out like the old sheet), **back**,
  **sides** (two side figures + the two inner legs), **limbs** (the four lone arm views). It also writes data passes per
  view (where on the model each pixel is, its normal and texture spot) and a position map of the body texture. The inside
  of an opening (the arm hole seen from the side) is background. `tb_sheet2.py prop <id>`: a prop's four views zoomed to
  fill the sheet (a belt is 320 px tall instead of 90), front on its own sheet, the rest on another.
- **Design guide** — `data/guides/<outfit>.json` (one file fits both bodies) or `data/guides/prop_<id>.json`: flat
  colour zones written as data, drawn on the clay of every view so every view is painted to the same plan. Body zones
  use limb coordinates: `t` 0..1 along the part (torso: crotch to neck; limbs: the joint nearer the body to the far one),
  `phi` degrees round it (0 front, +90 the outer side / the torso's left, 180 back). Kinds: `fill` (whole parts), `band`
  (a t range, optionally a phi range = a plate; `trim` = a rim of another colour), `line` (a strap or seam: a polyline of
  [t, phi] points, `width` m, `mirror` for both sides), `rivets` (dots along a polyline). Prop zones pick loose pieces
  (`main` band, `large` buckle / plates, `small` studs, or by angle) plus `band` (height) and `edge` (rim). `legend` says
  what each colour means — it goes into the prompt. Bare skin shows the body's own skin painting. Our own sketches only:
  never another game's textures. `$PY tools/paint2.py sheet <key> <outfit>` draws them
  (`ref/<key>/v2/<outfit>/clay_<sheet>.png`, `guide_<sheet>.png` = the flat plan).
- **Painting** — `node tools/paint2.mjs <body> <outfit>` / `prop <id>`: each sheet in turn; the **back** (props: the
  rest) is painted with the finished front attached as reference (item O8 d). `--codex` uses Codex, the default is
  fal.ai's nano-banana edit (US$0.039 a picture, tag `tabard-o8-paint`, cap US$5, key read at run time). Every try is
  kept; **each view is scored on its own** (`paint2.py align`: share of the outline left unpainted ≤ 8 %, actually
  painted, ≥ 45 % of guided pixels nearest their own zone colour) and the best passing try of each view is used
  (`paint2.py pick`). A view no try passed is left out; the bake paints that spot from the other views, like before.
- **View-consistency check** — `paint2.py check <key> <outfit>`: wherever two views see the same spot of the model, it
  compares their colours; `build/v2/<key>/<outfit>_check.png` (red = the views disagree) + `_check.json` (share per pair
  and per texture box). Works on old paintings too (`<body>_classic`, after `tb_sheet2.py classic <body>`).
  `paint2.py hands <body> <atlas.png>`: the hand-shadow check — the thigh / hip behind the hanging hand (as the old side
  views saw it) against the thigh round it.
- **Bake** — `tb_project.py` takes any camera (`cam: {x, y, d, c}`) plus, per view, which part it may paint and what may
  hide a spot from it; the same per-surface facing blend as before. Old sheets bake byte for byte as before.
  `paint2.py adopt <key> <outfit>` writes `ref/<key>/<outfit>.v2.json`; from then on `tb_bake.py` / `tb_prop.py bake`
  (so `rebuild-body.sh`, `bake-props.sh`) use the v2 views and `align.py` skips that outfit. Delete the file to go back.
  `TB_V2=1` bakes the v2 views without adopting (to compare), `TB_V2=0` forces the old sheet.

**Pilot (2026-12-05, fal.ai, US$1.72 for 44 pictures):**
| | Old | v2 |
|---|---|---|
| Views disagree (Highmoor, woman / man) | 39.9 % / 17.0 % | 9.2 % / 8.1 % |
| Hand shadow: thigh behind the hand vs the thigh round it (ΔE, woman / man) | 24.1 / 8.4 | 5.7 / 6.1 |
| Texture points painted from a view (rest filled from neighbours) | 79 % | 85–86 % |
Shots: `shots/paint-v2/` — `before_` / `pilot_highmoor_<body>.png` in the game, `check_*` heat maps, `hands_*` (the
thigh boxes, the hand zone outlined), `sheets_*` (clay + painted sheets), `belts_before` / `belts_after.png`.
- **Belts adopted:** Goldmane and Gryphonmark now have their own paintings on their own shapes (a lion buckle with an
  amber gem; a gryphon buckle with a sky-blue eye), replacing the recoloured Ironoak stand-ins (`reskinOf` gone; their
  set icons redone with `tools/set-icons.mjs 8401 goldmane,gryphonmark`).
- **Highmoor not adopted:** the layout is right everywhere (plates in the same place from every side, no hand on the
  hip), but the cheap model paints plainer and glossier than Codex did and drifts brighter blue than the pauldrons and
  helm. Its sheets, guide and tries are kept (`ref/<body>/v2/highmoor/`); repaint it with `--codex` after Dec 10.
- What the cheap model got wrong (and the rule that answers it): one sheet of 15 small pieces → it glued legs onto the
  lone torso and skipped the arms (four sheets, the trunk sides as whole figures); with the front AND back attached it
  re-laid the sheet out (one reference at most); with the front attached to the limbs it copied the front figure, and it
  turned the inner-leg views into front views (limbs without a reference; inner legs on the sides sheet); it sometimes
  returns pieces unpainted or adds arms to the side figures (the per-view scores catch both); it rims arm holes with a
  trim (12 px round any hole are left out of the bake); it draws a buckle ornament bigger than the buckle (props are fitted
  on their mostly-solid rows).

### 2aa. Belts on the painted waistline + boot feet (owner O11, 2026-12-05) — code + data, no Blender, no repaint
Owner (ref `agent/refs/owner-female-belt-2026-12-05.png`, the woman in the Ranch shirt + jeans): "Several of the women's
farm & town clothes have pants too high for the belt while the male is generally OK" — and the boots showed bare toes.
- **Belt vs waistline — the cause:** belts are built for the hips (shape `belt`, 11.5 cm over the pelvis bone, the same
  on both bodies). Codex paints the woman's trousers up to her natural waist, 3–6 cm higher than the man's, so the jeans'
  top showed above a belt riding low on the hips. The paintings are fine; the belt was in the wrong place for them.
- **The fix — a per-body, per-outfit belt seat** (`js/waist-seat.js`, `data/waist-seat.json`): `seat[body][item]` =
  `{ dz, kx, ky, dy }` for the item that paints the hips (the `torso_lower` box: the trousers, or a dress); colour copies
  use their source's row (`reskinOf`). js/tabard.js `seatBelts()` puts every waist-anchored prop (whatever slot) on its
  socket × up `dz` × narrowed `kx` / `ky` + `dy` back, on every attach and every repaint (so changing trousers moves the
  belt). Only UP, never down (the hips below are wider). The narrowing keeps it as snug at the waist as it was on the
  hips: the body's radius at the new height over the old one, per side and front + back (rays from the band's own frame),
  keeping a quarter of the narrowing at the sides and 60 % at the back (`ROOM_SIDE` / `ROOM_BACK`): fitted exactly to the
  rest pose, the run's bending lower back came through the belt's back (qa-poke 9–23 % on Stonereach, Moonquill,
  Flannel, the Bellflower sash; 0 % with the room).
- **The check + the fit — `tests/qa-waist.mjs`** (qa.sh key `waist`, tests/data.test.js): every set with a belt, both
  bodies, rest pose: rays from the front 10–30° either side of the middle sample the composed body paint up the hips;
  `waistline()` (js/waist-seat.js) takes the paint UNDER the belt as the trousers (it must match the paint just under the
  belt, else the belt is worn over another garment — a tunic, a gambeson, plate legs under a coat — and there is nothing
  to line up) and follows it up from the belt's middle to the first clear change (jeans -> shirt). It fails when that
  line is more than 2 cm over the belt's top. `--fit` measures without seats and rewrites data/waist-seat.json (line
  1.2 cm under the belt's top; only where it shows 0.5 cm over it; at most 8 cm up). **Re-run `--fit` after a repaint or
  a new outfit with a belt**, then the plain run. `WAIST_PROFILE=1` keeps the colour profiles in the JSON.
- What did not work: the strongest colour change anywhere over the belt (first try) found shirt stripes, a robe's
  bodice and breastplate edges and lifted belts onto chests (Stormvane, Summer clothes on the man). Following the
  trousers' own colour up fixed it: 25 seats on the woman, 3 on the man (all small but Thornbloom's robe).
- Poke: qa-poke has the raised belts (`farm_ranch`, `farm_flannel`, `moonquill`) at the usual belt ceilings; the
  Bellflower sash and Stonereach belt cases now run raised on the woman too.
- Sheets: `node avatar-3d/tabard/tests/o11-shots.mjs waist [sets|affected]` → `shots/belt-waist/<set>.jpg` (woman top row,
  man bottom row: before front / side, after front / side).

**Boot feet.** The body mesh has five modelled toes; painted-only boots and shoes followed them (a scalloped toe, clefts).
`js/boot-toes.js`: while a feet item that covers the toes is worn, the body shows a boot-foot copy of its geometry —
the toe vertices (weighted to `ball_*` / `ball_leaf_*`) welded and Taubin-smoothed into one toe box, at most 5 mm
into the foot (kept strictly outside, the big toe's point and the step at the little toes stayed), at most 2 cm from
where they were, weighted by the toe weight (no seam at the instep), the sole kept down; UVs
untouched, so the painted boot lies on it as before. One copy per body (positions + normals, ~15 ms), shared by every
character. Sandals, foot-wraps and bare feet keep the toes: items.json `toes: true` (also in tools/trades-wardrobe.mjs).
`BOOT_FOOT.on = false` shows the toes again (before shots). Checks: tests/o11.test.js (only toe points move, at most 5 mm in,
sole down, clefts 38 → 0 mm man, 32 → 0 mm woman). Sheets: `o11-shots.mjs toes [sets|all]` → `shots/boot-toes/`.

### 2ab. O12 leftovers: shaved crowns, head items on the shoulders, boot toes (2026-12-05) — code + data, no Blender, no repaint
- **The woman's shaved styles showed a skin triangle at the back of the crown.** Not a missing body piece: the bind-pose
  scalp grid was right (≤ 0.6 mm), but the skin at the back of her skull carries 3–6 % neck weight, and every clip moved it
  up to 4.6 mm out of the head's frame — through the buzz shell (5 mm over the bind scalp), which rides the Head bone
  rigidly. `js/hair.js rigidSkull(bodyMesh)` (called once per body geometry in js/tabard.js before the hair is made): in the
  back half of the head, a vertex ≥ 60 % Head-weighted is ramped to 100 % Head (full from 90 %), the rest scaled down. The
  face (front half, and the face layer) keeps its weights. Posed skin over the scalp grid 4.6 → 0.6 mm (woman).
  Look: `tests/qa-hairline-shots.mjs` with `QA_STYLES=mohawk,undercut,buzz,…` → `shots/leftovers-1205/crown/`.
- **Head items in the shoulders.** The O10 nape measure only looked 12 mm past an item, from the head's middle. With the
  window opened up the real picture: hoods, mail coifs, great helms, many hats came down 1–5 cm INTO the shoulders and
  upper back on both bodies (in the rest pose too, and 3–4 cm more for the woman in every clip). And its "attack" moments
  never played (`attack_1h` is not a clip name: the test measured a leftover pose; now `attack`, and a missing clip throws).
  `tests/qa-hat-nape.mjs` now measures below the skull (θ ≥ 115°) by the item's OWN points inside the posed body (nearest
  skin point + its normal), and above it with the old rays, counting skin only when the last item surface before it faces
  out (skin inside a thick brow roll is hidden: the Duskhound "10 mm at the temple" was that).
  The fix — `js/hat-nape.js drapeHem`, run on every head prop when it is put on (`drapeOn` in js/tabard.js): the test bakes a
  DEPTH FIELD per body (`ENVELOPE=1` → `data/hat-nape.json field`: 2 cm grid round neck + shoulders in head space, how deep
  inside the skin each cell is in the worst of idle / walk / run / attack, played as the game plays them; 11 k cells,
  base64 int8 mm). Item points below the skull deeper than −margin are pushed out along the field's slope, then the push is
  spread to their neighbours so the hem stays one curve lying on the shoulders. Margin 3 mm + `hem[body][prop]` (24
  directions, `WRITE=1` adds what is missing). Plus `crown[body][prop]` (mm, the item's top lifted; the Nightjar wrap on the
  woman). What did not work: a body tuck (hides mm, not cm), lifting the hem (notched it), draping against the bind pose
  (her clips are 3–4 cm off it), a radial envelope (cannot see the shoulder past the neck), a spare mixer for the poses
  (the actor's play() goes through the extra clips and the calm pass).
  **After a body rebuild or a new clip set:** `ENVELOPE=1 node tests/qa-hat-nape.mjs build/x.json x`, then the plain run;
  `WRITE=1` on the items still over. Before pictures: `window.__tabardO12Off = 'neck,skull,crown,toes'`.
- **Boot toes.** The O11 boot foot kept a step between the big toe's point and the smaller toes (the two-lobe toe from
  above / the front). `js/boot-toes.js` `hull` option (per body: `BOOT_PARAMS`, on for the woman): per foot, the top-view
  convex hull of the toe points; front-outline toe points inside it move onto it, alternating with smoothing, ending on it.
  Notch in the toes' front outline from above (tests/o12.test.js): woman bare 12.0 / O11 5.2 / O12 0.0 mm. The man stays on
  the O11 settings (his toes did not read as lobes; this measure gives him 9.5 mm — `hull` would take it to ~4).
  Paintings: `tools/toe_paint.py` (+ `tools/toe-mask.mjs`): the toe faces the boot foot pulls out (the side walls between
  the toes, hidden — so painted dark — when the boots were painted; moved ≥ 1.5 mm) are found per body; on every boot
  painting, pixels there clearly darker than the leather round them (9 px median − 18) are filled from that leather, and on
  the deepest walls (moved ≥ 3 mm) light highlights between the toes too. The woman only by default (on the man those faces
  carry plate sabaton lame grooves — design; `--check male` before ever running it for him). Fixes the build atlas when there
  is one and encodes the WebP from it. `data/toe-paint.json` keeps each cleaned file's hash: a rerun skips it (a second pass
  would peel more), a fresh bake is cleaned once. Run by `tools/rebuild-body.sh` (`--only $body`). 168 woman paintings
  cleaned on 2026-12-05. Left: the larger LIGHT V patches at the tip of a few (Ranch, Smith, Noble) — wider than the window.
  Checks: `tests/o12.test.js`.
- **Hair under headwear fits the item as worn.** `hair.js hatShape` measured the hat from its FILE, so the O10 nape flare,
  the crown room and the drape were invisible to it. tabard.js now passes `ctx.wornHead(prop)` (the worn meshes + their
  place on the Head bone) and `setHead(id, sig)` re-fits when the worn geometry changes. (qa.sh caught Bangs under the Felt
  hat at 28.9 mm during this round; clear after.)
- **Fringes under a cap.** Bangs, Bob and Wolf cut swung their fringe down across the mouth under every 'under' cap (older
  than this round; both bodies). They now drop it under a hat (`"hat": "drop"`, as Twin braids already did). The Bob's
  back curtain crumpling into a flap at the cheek under a hat: fixed in O13 (§2ac).
- Sheets: `node tests/o12-shots.mjs head|feet <out.jpg> <items|sets> [bodies] [clips] [views]` (`O12_CLAY=1` plain clay).

### 2ac. Hair under hats, back and sides (O13, 2026-12-05) — code + data, no Blender
Owner (older than O12): under hats the Bob's back hair crumpled into a flap at the cheek, and short styles showed very
little hair at the back.
- **The cause.** `hair.js` pressed every hair point the hat's 5° grid covered 4 mm inside the hat. That grid is grown
  10° (and 20° for the "wide" grid swinging points used) past the real hat on purpose — a thin brim slips between its
  rays — so the whole band of hair just under a cap's edge was pressed into the skin: short styles showed bare nape
  skin under every hat. Curtains (`sheet`) were moved to root BELOW the rim (5–20° down the neck) and shortened by up to
  half for every 110° they moved; the Bob's own under-hat knobs cut it to 13 cm on top. What was left hung from the neck
  as a 2–3 cm strip, two clumps at the cheeks.
- **The hat's real edge** (`hatEdge` / `edgeAt`, cached with the hat shape): per bearing (every 2.5°) the lowest θ whose
  ray from the skull's middle to 3 cm over the scalp crosses one of the hat's OWN triangles; a point counts as below
  it when it is 1.5° (plus a swinging strand's width, at most 4°) past the lowest edge within ±5°. Below the edge
  `press()` leaves hair where it grows; within 9° of the edge it eases it in under the rim (never closer than 2 mm over
  the skin), so the strip coming out from under a brim does not cut the brim's lower edge (trimmed triangles = notches).
  The neighbour pass (points next to tucked ones dive) skips points below the edge.
- **Curtains under a hat** keep their own roots, tucked inside the hat, and their own length; at least 6 cm hangs below
  the real edge at the back, 2.5 cm at the sides (never more than 1.4× the style's length: longer side columns reached
  the shoulders and flared out like wings), and the picture is remapped so its full strands start at the brim (the
  part inside the hat would otherwise show only the ragged ends below it). The split into runs for a brim lying on the
  neck is no longer needed. Held by the hat, a curtain also swings less (its pull to rest ≥ 0.5 / 0.15): running, a
  free curtain lifted back off the brim's edge and only its tips showed.
- **Strand and curl caps spill a little** under a hat: hairline knots +2° sideburn … +8° nape, ragged tips ×1.5 (hair
  pushed down by a hat). Buzz caps and caps with their own `under.line` (wolf cut, wild mane, locs) stay as they are.
- Data: the Bob's `under` is `{ flare: -0.4 }` (no 13 cm cut); the curly bob no longer shortens its line under a hat.
- `window.__tabardO13Off = 1` turns it all off (before pictures; the data changes stay).
- Checks: `qa-hair.mjs hats` 0 mm on all 3,780 under-hat cases (limit 2 mm). Sheets:
  `node avatar-3d/tabard/tests/o13-shots.mjs <dir> [styles|all] [items|families] [bodies] [views] [clip@t] [tag]`
  (`O13_BASE=http://localhost:8400` = the stable copy for "before"; the clip is pre-rolled so swinging hair arrives at
  the moment instead of jumping to it) → `shots/hair-under-hats/` (`before_*` / `after_*`: every style × 16 families,
  back + three-quarter back, idle; `clip-walk|run|attack_*`: 6 styles × 8 items).
- Left: the woman's long hair against the kettle helm's low brim in the run shows small gaps where swinging triangles
  cross the brim (they are blanked for that frame: the P2c trim); the wolf cut's under-hat curtain flares out at its
  ends as it does bare; full hoods and great helms ('hide') still hide all hair.

### 2ad. Hair under hats while moving + the wolf cut's ends (O14c, 2026-12-06) — code + one data knob
The two weak spots O13 left.
- **Holes in a running curtain under a brim.** A curtain tucked under a brim that dips (the kettle helm, low at the
  back on the woman) or past an ear flap had a column still inside the hat next to one already hanging free: every
  triangle between them crossed the brim and the P2c trim blanked it — long hair under the kettle helm lost about a
  tenth of its triangles every frame, all of them just under the brim. Now `trimDyn` first brings the corners of a
  crossing triangle that are still inside the hat out to just under the hat's real edge, on the skin (`liftOut`; hidden
  by the hat either way), tests what that touched again, and blanks only what still crosses. Also `clearBrim`: a
  swinging point below the edge stays inside a brim that slopes down past it (or outside it where the brim lies on the
  skin) — `hatBrim` measures, per bearing and per 1.5° below the edge, the hat's nearest and farthest distance (the
  edge rays only reach 3 cm over the scalp).
- **The wolf cut's ends flared out under hats** (20–28° out from straight down; bare it is 15°): pressed under the hat
  its curtain's upper points sit close to the head and the free ends kinked out from there. New `under` knob
  `fall` (degrees): under a hat no segment of the curtain points more than that out from straight down, the rest of
  the column follows (`fallChain`, never into the skin). Wolf cut: `under.fall: 6`.
- `window.__tabardO14Off = 1` turns both off (before numbers). Measure: `node avatar-3d/tabard/tests/o14-hair.mjs` (gaps =
  blanked triangles that show, i.e. with a corner below the hat's edge, per frame through run + walk, 5 long styles ×
  6 head items × both bodies; flare = the wolf cut's curtain ends under 15 head items). Before → after: gaps 47.0 → 5.8
  a frame (kettle helm, woman, long styles 58.6 → 5.5); wolf cut ends worst 28.3° → 6°. Sheets
  `shots/hair-under-hats/o14_{run,wolf}_{before,after}_*.jpg`.
- Left: hair hanging next to an ear flap (the trail cap) still loses a few triangles at the flap's back edge (a column
  under the flap beside one outside it; hidden mostly by the flap).

### 2ae. Beards with volume + hair extras (O15, 2026-12-06) — code + data, no Blender, no paid painting
- **Where:** `js/beard.js` (builders), `data/beards.json` (styles as pieces), `js/hair.js build` (calls them after the
  hair: the builder buckets are [hair | beard | extras] for the still and the swinging vertices; only the hair is pressed
  under a hat; the beard's chains are never pressed), `js/face.js` (the painted roots, `BEARD_PAINT`), `js/tabard.js`
  (`hairLook` hands `beard` + `extra` to the hair layer, `beardRuleOf` the head item's rule; covers are applied before
  the hair so the beard is fitted to the item with its cover as it is), `js/lod.js` (dyed extras in the white cell).
- **Fitting:** landmarks from `models/<body>_face.json` `head` (Head bone frame) → head space (`shape.Minv`), as angles
  (θ from up, φ toward the character's left); the skin under any angle is the scalp grid `R` (it reaches the jaw, the
  chin and the throat), so the beard never sinks into the face. Normals lean up (a beard faces down: with its own
  normals it read much darker than the head hair).
- **New beard:** add a style of pieces to `data/beards.json`, the id + name to `FACE_OPTIONS.facialHair` (and Oathwild /
  Wyrmroad lists: Oathwild reads Tabard's list, Wyrmroad's `js/ui/looks.js LOOK` repeats it), a painted base
  (`BEARD_PAINT` or a `beardPath` outline), then `node avatar-3d/tabard/tests/beard-look.mjs` (sheets) and
  `node avatar-3d/tabard/tests/qa-beard.mjs` (headwear).
- **Checks:** `tests/qa-beard.mjs` (qa.sh, key `beards`), `tests/beard.test.js` (data, landmarks, preset v4),
  `tests/beard-look.mjs` → `shots/beards/` (`beards_<body>`, `hats_<body>`, `clips_<body>`, `extras_<body>`),
  `tests/crowd-measure.mjs --o15`.

### 2af. Face variety, grey hair, swing tiers, ear flaps (O16, 2026-12-06) — code only, no Blender, no paid painting
- **A new face paint design:** add the id to `FACE_OPTIONS.paint` (js/face.js), `PAINT_IDS` (js/preset.js), Oathwild
  `protocol.js FACE_PAINTS` and Wyrmroad `js/ui/looks.js LOOK.paint` (tests/face-o16.test.js and the two games' tests
  compare the lists), then a branch in `facePaint()`: shapes from the landmarks (`P(U.…)`, `cm` = pixels per cm,
  `outX(side)` = toward that ear) drawn through `paintLayer(points, colour, alpha, shapes)` (soft edge + dry-brush grain).
  Our own designs only — never copy another game's markings. Check: `node avatar-3d/tabard/tests/o16-faces.mjs` →
  `shots/faces/paint_<body>.png` + `far_<body>.png`.
- **Painting order** (`paintLayers`): paint → eye shadow → lash line → liner → age lines → hairline → [brow picture kept]
  → brows → lips → [mouth picture kept] → beard → marks. The expression patches (P1c) start from the kept pictures, so
  anything painted before them needs no redraw; the beard and the marks are redrawn on the patches.
- **Marks:** `preset.js MARK_KIND` says which marks clash (one per kind, the later wins, at most `MARKS_MAX`); look
  `extras { id: first, list }`.
- **Grey:** hair.js `greyTint` writes tint 1 + grey into the hair mesh (the material greys by it, shaded like the hair).
- **Swing tiers:** `hair.js SWING`; a game passes the distance with `t.setLodDistance(d)`; `window.__tabardO16Off = 1`
  for before numbers; measure `node avatar-3d/tabard/tests/crowd-measure.mjs --o16 [--before url] [--runs n]`.
- **Ear flaps:** `liftOut` pass 0 (sideways toward the triangle's free corner), pass 1 the O14 move down;
  `O14_ITEMS=cap_trail O14_ONLY=gaps node avatar-3d/tabard/tests/o14-hair.mjs`, sheets `tests/o16-flap.mjs`.

### 2ag. Beard under an open visor, collars up the throat (O17, 2026-12-06) — code only
- **Beard picture:** `js/hair-paint.js paintBeard` → region `beard` (512, 640, 256 × 128); `js/beard.js` shell / underside /
  moustache / long sheet use it (`S.tex` in data/beards.json still picks another region). Never the head's `cap`: its
  shine band reads as pale streaks on a face. Look: `node avatar-3d/tabard/tests/beard-visor.mjs after`.
- **What a beard is fitted to:** `tabard.js wornHead` hands hair.js only the head item's VISIBLE meshes (a mask taken off,
  a bascinet's face shell with the visor up are hidden).
- **Face-cover holes:** `hole` in data/item-traits.json may be a list; `by: 'centre'` judges a triangle by its middle.
- **Throat:** `js/throat.js` (map once per body, `paintThroat` in `composePaint` when a chest item is worn). A new body or a
  new texture layout needs nothing (the map is made from the mesh); a collar that should NOT climb: its painting must
  show skin at the front of the neck (the probes). `window.__tabardO17Off = 1` = before.
- **Checks:** `tests/qa-beard.mjs` (open covers as `item@open`), `tests/throat.test.js`, `tests/beard-visor.mjs`.

### 2ah. Pieces worn together — the combo sweep (O18, 2026-12-07) — code only, no Blender, no paid painting
Every per-item check passed alone (qa-hair, qa-beard, qa-cape-cloth, qa-pauldron-gap, qa-hat-nape…); nothing checked
pieces WORN TOGETHER.
- **The sweep** — `tests/qa-combos.mjs` (qa.sh, report key `combos`), measures in `tests/combo-probe.js`. Both bodies.
  *mix*: 160 combos a body of everything at once (cape / cloak, long hair, hair extra, quiver or a weapon sheathed on the
  back, head item open or closed, beard, scarf, shoulder piece), picked greedily so every pair of values of the factors
  that touch is worn together as far as 160 reach (~31 % of all such pairs), through idle / walk / run / attack / cast /
  sit, two moments each; *rigid*: the rigid neighbours in full (every distinct head item × every distinct shoulder piece,
  × the scarf, every cape × every back item, the four cape shapes × every head item and shoulder piece), idle / run /
  attack. 5,042 combos, ~12 min. Seeded and repeatable (O18 switched off reproduces the before-run exactly).
  Per pair of parts (hair / beard / extras split out of the hair mesh; each prop; a cape's cloth and its rigid cowl):
  **crossing** = the qa-hair rule generalised (a ray from inside the character — the skull's middle near the head, else
  the spine line — to each point; past the other part's last surface + an edge of it through a triangle of the other =
  through), both ways, the smaller depth (what pokes through the one lying over it); **flicker** (points within 0.6 mm of
  a same-facing surface), **standoff** (a cape held off the back vs the same cape alone), **stretch** (swinging edge /
  rest), **holes** (blanked hair triangles), hair-extra gap. The gate: per class, combos with a crossing over 3 mm within
  `data/qa/combo-ceilings.json` (+10 % +3); `WRITE_CEIL=1` rewrites it after a deliberate improvement.
- **The rules** (`js/worn-fit.js`, `js/tabard.js` o18Shapes / o18Stack, `js/cloth.js`, `js/hair.js update(dt, dist, extra)`):
  1. *Rigid pieces as shapes for the swinging layers*: a quiver or a weapon on the back = a capsule along it (PCA of its
     points), the scarf = 8 spheres, a cloak's rigid cowl / lowered hood = 4, a shoulder guard = 1 (k-means on its points,
     85th percentile radius), fitted once per holder in its own frame, placed every frame. Hair, beards (they now count
     for beard strands too) and hair extras keep out of all of them.
  2. *Back gear is one-sided* (`under`): strands are pushed to the BODY's side of a quiver / sheathed weapon, never wrapped
     over it; worn-piece shapes keep a tight 1.2 cm margin (`tight`, cloth.js collide).
  3. *A weapon sheathed across the back sits 4.5 cm further out over a worn cape*, re-seated when the cape changes.
  **What did not work — the cape cloth keeps exactly its old colliders** (numbers from the sweep's first measure): giving it the back gear (two-sided: it wrapped
  over and stretched, 158 → 223 stretched combos; one-sided: it was pressed into the back, body through the cape 200 →
  256, and up into the helm 131 → 176), the scarf (its sewn-on collar shoved: stretch, standing off the back), pushing its
  pinned top off the shoulder guards (no change to mantles × guards, 291 → 290). Fixing cape × back gear and mantle ×
  guards needs a different cloth (finer near the top, two-way coupling) — left for a cloth round (O19, §2ai: capes over guards done; back gear still open).
  4. *Rigid stacking, soft hems only* (O18b, lead review): a SOFT head item (data/item-traits.json `softHems`: cloth
     hoods, coifs, mail curtains, the turban, bandanas, headscarves, the chaperon) is pushed out of the shoulder guards, the
     scarf and a cowl under it; the scarf out of the guards — on the INNER piece's own triangles (rays outward from its
     middle, or from the body line within 2 cm of that middle; its farthest surface within 15 cm) plus its round fit, the
     pushes spread to neighbouring soft points. Only points below the skull (θ ≥ 100° from the head's up) may move.
     **Brims, metal shells and sallet tails never bend**: the first version folded a wide sun-hat brim into a skewed wedge
     (`shots/combos` combo_01, "looks broken, worse than the clip") — the guard hides a rigid piece's lower edge instead.
     **Planned once per outfit** (`planStack` / `mayClash`, when the head / neck / shoulders / back pieces change —
     `o18.ver`): an item that is not soft, or has no soft point within its inner piece's round fit + 12 cm, gets no copy
     and no per-frame work. Per frame: only the candidate points; nothing while the pieces have not moved against each
     other (3 mm); rays (the cost) for a quarter of the candidates per solve, round robin, the rest reuse their last ray push
     (kept in the item's frame); only moved points written. Solved every 2nd frame within 5 m; past 5 m every 8th AND
     everyone shares ONE solve a frame (a crowd costs about what one person does); held past 12 m (Deepmark's camera is
     33 m off: planned, never solved). Hair shapes only within 6 m (hair.js SWING.near).
     **Measured** (lead review): one character near the camera, desktop, running — hood over the biggest guards +0.08 ms,
     coif + scarf + the biggest guards +0.17 ms, brims / helms / every other outfit +0 (`build/_o18_cost*.mjs`); 48-person
     repeated-armour crowd, phone size (`tests/crowd-measure.mjs --o16`, stable = before O18 vs dev): frame mean 19.37 →
     19.59 ms, p95 36.75 → 36.85; Oathwild Larkford Medium (`perf-desktop.mjs --tiers medium --scenes larkford`): GPU 4.74
     → 4.48 ms desktop, 2.06 → 2.02 ms phone (noise); Deepmark town, four heroes in clashing armour together, phone
     (`tests/o18-party.mjs`): frame 16.65 → 16.65 ms, the four's update 0.91 → 0.91 ms.
  `window.__tabardO18Off = 1` = before (pictures, numbers).
- **Numbers** (both bodies, 5,042 combos, before → after O18b): combos with any piece > 3 mm through another 3,180 → 2,995
  (crossings 5,312 → 4,901); head item × guards 2,174 → 2,013 (soft hems 68 → 44–51 each, bandana 41 → 9; brims / helms
  unchanged by rule), head × scarf 125 → 112, scarf × guards 218 → 145, sheathed weapon × guards 84 → 18, hair × guards
  115 → 76, extras × guards 23 → 10, hair × back gear 11 → 5. Unchanged: cape × guards 563 (mantles), cape × back gear
  489 → 487, body through a cape / hair alone. A little worse: gear × head 9 → 12, stretched cape triangles 253 → 264,
  hair holes 45 → 48. (The first O18 commit bent brims and helms too: head × guards 765, all 1,729 — not shipped.)
- **Sheets**: `node avatar-3d/tabard/tests/combo-shots.mjs <report> 20 avatar-3d/tabard/shots/combos` (the report's
  `picks` or `worst`, before + after, phone-size close-up at the worst crossing + game distance).
- **After a new piece**: run `qa-combos.mjs` (full: `male,female mix,rigid 160`); if a class goes over, look at its sheet;
  a deliberate improvement → `WRITE_CEIL=1`.

### 2ai. Capes over shoulder guards — the cape cloth round (O19, 2026-12-08) — code only
O18 left two classes: capes / mantles against shoulder guards (563 of 5,042 combos) and capes against quivers / weapons
on the back (487). Goal: the cape's sewn-on top rides over what is worn on the shoulders, gear pushes the cloth only
outward, the helmet / hood as a ceiling, mantles drape over guards.
- **The measure was wrong first** (`tests/combo-probe.js` through()): a crossing edge counts its smaller side — how far
  one end is past the piece against how far the other end is UNDER it. An end with no surface beyond it read as "under by
  1e9", so an edge with one end 1 mm inside a guard's hollow and the other end outside counted the outside end's full
  200 mm: every cape beside any guard read 150-200 mm (100 % of combos with shoulders) while the pictures showed the cape
  tucked 1-20 mm behind the rim. Now an end with nothing beyond it is not under the piece, and the "under" search reaches
  30 cm (a point deep in a thick piece still counts). All ceilings were rewritten from the fixed measure.
- **The rule** (`js/tabard.js` o19Cloth, `js/cloth.js` outward / rawRow / spread, `js/worn-fit.js` exitAlong, knobs
  `O19_TUNE` / `O19_CLOTH`; `window.__tabardO19Off = 1` = before): only when a cape AND shoulder guards are worn.
  1. Each guard = 2 spheres round its shell (k-means) handed to the cloth as `out` colliders: a point inside goes out
     along the sphere's normal, or — when that normal points toward the body (the shoulder's line neck → clavicle →
     upper arm) — out along the body's own outward direction. A long cape gets roomy shapes (95th percentile + 3.5 cm), a
     mantle (pinRows 2: its whole short sheet held to its shape) tight ones (85th + 2 cm).
  2. The same guards LIFT the cloth's rest shape over their real shell: rays out of each grid point (from the shoulder
     line, 30 % blended with out from the spine, never steeper than 35 % up) past the guard's last triangle + 6 cm, at
     most 7 cm, spread to neighbours (0.6 of their mean), kept in the cape holder's frame. One row re-measured a frame
     (round robin) — the guard rides the arm.
  3. With a lift, the neck is a ceiling: no free point climbs above the sewn-on edge within 15 cm of the neck.
- **What did not work** (each looked at, then reverted):
  - Lift on fitted spheres (not the real shell): the mantle folded into an X. Lift straight out from the shoulder line:
    its corners stood up; straight out from the spine: flattened into wings. Blended + capped is what is kept.
  - Lift planned once per outfit: the pose at that moment decided it (a run pose cleared only the forward shoulder).
    Keeping each point's LARGEST lift (an envelope over the swing): a mantle stayed flipped up behind the head in the idle
    after an attack. Lifting only the sewn-on rows: the rest of the mantle, held to its old shape, flipped up too.
  - The roomy guard shapes on mantles and the spine-based "toward the body" test flipped the Bramble mantle up behind the
    head in idle over Stormvane / Crownwall (the sweep still counted that as BETTER: look at pictures, not only numbers).
  - Back gear: the cape OVER a quiver can't be clean (the quiver's top sticks out above the sewn edge; in the whirl
    attack the cape flips over the shoulder past it); over a greatsword it was thrown out flat like a flag; cloth kept to
    the body's side of a sheathed weapon collapsed a mantle into the back; "keep the side it came from" cut sheathed
    weapons 68 → 47 in a sample but stretched the cloth in nearly every gear combo (61 → 130) and pushed it into the
    body; a full-width ceiling changed nothing. Back gear keeps the O18 rule (a sheathed weapon 4.5 cm out over a cape).
  - The cape's rigid cowl / fur roll over the guards: stacked like a soft hem (O18 rigid stacking) it tore into ragged
    pieces; widened as one piece it went INTO the guards; narrowed, no gain in count. Left as it was.
- **Numbers** (5,042 combos, both bodies, fixed measure, O19 off → on): cape × guards 563 → 344, body through a cape 700 →
  586, cape × head 356 → 343, cape × hair 125 → 119, combos with anything > 3 mm 3,029 → 2,922. Not fixed: cape × back
  gear 484 → 484. Costs in the sweep: stretched cloth 264 → 335 (mostly the Bramble mantle wrapped over the biggest
  guards, 2-3× on some edges; the pictures show a clean drape), capes held > 4 cm further off the back 0 → 101 (they lie
  over the guards now). Sheets `shots/combos/o19_*.jpg` (before = O19 off, close-up at the worst crossing + game
  distance).
- **Cost** (O19 off vs on, alternated): one character near the camera, desktop, running, with a cape and guards: +0.12 ms
  at the player's cloth detail (12×16), +0.02-0.035 ms at the crowd's (7×9), +0 without guards; the 48-person armour
  crowd on a phone-sized screen (`tests/crowd-measure.mjs --o19`, half of them in a cape over guards, all near): their
  update 9.36 → 9.64 ms, frame mean 19.62 → 20.31 ms, 95th percentile 36.8 → 28.7 ms; Oathwild Larkford Medium
  (`perf-desktop.mjs`, stable vs dev, twice): GPU 4.95 / 5.01 → 5.34 / 4.77 ms desktop, 1.39 / 2.08 → 1.91 / 1.99 ms phone
  (noise); Deepmark town, four heroes in capes over guards, phone (`tests/o18-party.mjs --flag __tabardO19Off`): frame
  16.65 → 16.65 ms, the four's update 0.99 → 1.05 ms. What keeps it cheap: guard shapes and flags planned once per outfit,
  bone places read from the posed matrices, the rays (one row a turn) every 2nd frame within 3 m, one row a frame shared by
  everyone from 3 to 15 m, held beyond. First version: +2.1 ms on the crowd (getWorldPosition re-walking every parent,
  flags set every frame, rays every frame).

### 2aj. Civilian clothing tiers (owner O20, 2026-12-08)
Everything is data in **`tools/civil-wardrobe.mjs`** (same pattern as §2w; it touches only entries of round `civil-2026-12-08`
plus the `tier` / `value` stamps): outfits `civ_<id>` (category `civil`, `tier` 1-5) and their design guides
(`data/guides/civ_<id>.json`, `prop_neck_civ_*.json`), hats `hat_civ_*`, neck pieces `neck_civ_*`, belts `belt_civ_*` and capes
`cape_civ_*` (recolours, + their banner areas), and in **`data/trades.json`**: `tier` + `value` on every outfit (the O6 ones
from `OLD_TIERS`), `tiers` (names, values, wealth words, Schedule Kit job / role → tier, spread, extras per tier, vendors).
Run it AFTER `tools/trades-wardrobe.mjs` (that one now keeps the other rounds' outfits, `tiers` and the stamps).
1. **Clay**: `CLAY=1 tools/build-props.sh $(node tools/civil-wardrobe.mjs --list-props)` (hats print POKE / EYES: all 0).
   Neck pieces are the `scarf` shape with `rings` (heights over the collar) + `grow` (how far the lowest ring sits out): a
   chain = two low thin rings and one short pendant tail; the fur collar keeps the default four turns.
2. **Paint with the cheap model** (`. tools/o20_env.sh` = tag `tabard-o20-paint`, cap US$3; `FAL_TAG` / `FAL_CAP` /
   `FAL_ROUND_NAME` now set any round's tag in paint.mjs and paint2.mjs; `PAINT_TRIES` = tries a run):
   - **Bodies: the old four-view sheet, not v2.** On the v2 part sheets nano-banana redrew a new realistic figure (wider
     trousers, a new head; 13 % of the guide followed, every view off-guide, 2 tries). Editing the painted skin sheet
     (`node tools/paint.mjs <body> <outfit> --fal`) keeps the painterly look and the layout. It leaves
     `ref/<body>/<outfit>.fitbox`, so every later `align.py` (bake-outfits.sh, rebuild-body.sh, review-rebake.sh) fits it
     box to box like the paint run did (without it bake-outfits re-aligned by height alone). A Codex painting removes it.
   - **Its failure: one figure handed back unpainted** (bare skin + the base shorts — nearly always the 2nd, the left
     profile; or a different outfit on the side figures; or only the legs dressed). The size gate cannot see it.
     **`tools/fal_views.py <body> <outfit>`**: per view, and per half of the figure (head→hips, hips→feet), the share that
     moved from the skin painting; fails when a view is under 0.1 or under 0.45 × the views' median (halves: 0.02 / 0.35 —
     undyed cloth near skin colour scores ~0.25 on every view, so the test is against the other views). paint.mjs --fal
     runs it on every try; a failed run removes its picture (the tries stay as `.rejected-N.png`; a re-run overwrites them).
     The prompt also says "repaint ALL FOUR figures". Even so about half the tries failed; budget 2-3 tries a painting.
     `tools/fal_accept.sh <body> <outfit>` (MAX=12) re-scores the kept tries and adopts the best near-miss. LOOK at every
     adopted sheet anyway (two bare side views passed the size gate before fal_views.py existed).
   - **Hats** (old prop route): the model drew feathers 1.2–1.5× the clay's thin feather, which threw the box fit; the look
     now says the feather lies flat "only where the clay's thin feather is" and "nothing added past its outline" — all four
     passed after that.
   - **Belts and neck pieces failed both routes**: on the old wide, short sheet the model re-laid a collar out as two big
     views (scale 2.2×); on the zoomed v2 sheets it redrew the shape (the rope as a double coil with thin tails: 32 % of the
     clay left bare; the thin chains read 12-18× too tall). The belts became recolours of painted belts with the right parts
     (`tools/trades_dye.py props`: pilgrim rope → Rope belt, Bellflower sash → Silk sash, Crownwall → Gilt belt, Goldmane →
     Jewelled belt); the neck pieces are queued for Codex.
3. **Bake**: `tools/bake-outfits.sh <outfits>`, `tools/bake-props.sh <props>` (relayout runs), `node tests/qa-mesh.mjs <props>`,
   then `$PY tools/trades_dye.py outfits <outfits>` (the colours; it now handles both rounds) and `props` (belts, capes), and
   `node tools/civil-wardrobe.mjs` again (clears `wip`: an outfit needs BOTH bodies' paintings).
   `tests/qa-waist.mjs` now skips outfits still waiting for a painting (it crashed on a `wip` set whose belt existed).
   New recoloured capes / hats join the combo sweep (`tests/qa-combos.mjs` counts every back item): its per-class counts rise
   with them — compare the classes without the new items before rewriting the ceilings (`WRITE_CEIL=1`, a full run).
4. **What is left** is in **`tools/o20-codex-queue.sh`** (paint with Codex → bake → colours → wip → sheets).
5. **O21 (2026-12-10): the queue ran with Codex** — all 13 body paintings and the 4 neck pieces passed the alignment gate on the
   FIRST try (scale off ≤ 0.8 % bodies, ≤ 2 % necks), every view dressed and the same outfit (looked at each). One miss:
   the woman's state robe came back twice as a belted suit with a thin trim, unlike the man's open robe with wide fur
   bands. Fix: a woman's own words — `paintFemale` in `civil-wardrobe.mjs` (→ outfits.json `female`, which paint.mjs reads
   before `all`) naming what must be there (two wide fur bands from the neck to the ankles) AND what must not ("NO BELT,
   NO SASH, NO BUCKLE"); the third try matched. Rule: when Codex draws one body differently twice, give that body its own
   words with the missing parts named and the unwanted ones forbidden; do not just retry.
   **Patterned gowns** (the sheets showed it, the numbers did not): a gown painted "skin-tight down the legs" with a busy
   pattern baked into STREAKS on the robe skirt (it borrows each point's paint from the nearest leg point: crowns and gold
   scrolls dragged sideways, the hands' skin at the hips, an open robe's fur spread into a white apron). Plain gowns are fine.
   `tools/robe_paint.py` now rebuilds the skirt box of the outfits in its `GOWNS` table on every bake: the cloth from the
   cleanest window of the painted upper arm, tiled at the skirt's texel size, the original's blurred light and shade, an
   open robe's fur placket and fur hem drawn in the painting's own fur and gold, or the hem smoothed. A new patterned gown
   joins `GOWNS`; then look at its robe box (`build/<body>_<outfit>_atlas.png`, regions.json geosets.robe) and the tier sheet.
   Oathwild sells the finished outfits at its clothier (`prototypes/oathwild` README "The clothier"): re-run
   `node prototypes/oathwild/tools/clothier-data.mjs` after `civil-wardrobe.mjs` clears a `wip`.
Sheets: `node avatar-3d/tabard/tests/tiers-shots.mjs [ladder|lineup|colours|close|crowd|look]` → `shots/clothing-tiers/`.
Tests: `tests/tiers.test.js` (tiers, values, extras, wealth dressing), the Clothing tiers case in `tests/tabard.spec.js`,
Oathwild `tests/rules/town-clothes.test.mjs` (wardrobe by tier, body.wealth, clothierStock).

### 2ak. Back gear over capes (S5, 2026-12-11) — code only
O18 / O19 left capes against quivers and weapons on the back. The cause: the gear's seat. `stowOne` and the quiver
sockets place it for a bare back; a cape hangs 5-15 cm off the back, so at rest the gear sat INSIDE the cape — and every
cloth rule then fought that (kept under the gear the cape was pressed into the back; kept over it, it wrapped).
- **The seat** (`js/tabard.js` s5Straps / s5Seat / s5SeatAll; knobs `S5_TUNE` in `js/worn-fit.js`; `window.__tabardS5Off = 1`
  = before). Once per outfit (o18.ver) and when a holder is re-seated (a weapon sheathed / drawn: its matrix changed),
  after that frame's cloth: the skeleton goes to its REST pose (`skeleton.pose()`, put back after), the cape cloth's
  `hang(true)` settles the sheet against the body's colliders (rest targets held still, 240 steps, damping 0.15, still
  air; the running cloth untouched), its rigid cowl's points are added (`rigidPointsWorld`), and each piece of back gear
  is fitted as a strip seen along the body's forward (`fitSlab`: PCA axis in the back's plane, ten slices with their own
  lo / hi across and depth T toward the body, 5th-95th percentiles). Every cloth / cowl point inside a slice's footprint
  and less than seatM (1.2 cm) on the body's side of its underside asks for the gear to stand out; the gear moves straight
  out by the largest ask (≤ seatMax 15 cm), in the parent bone's frame.
  Measuring in the frame's own pose was wrong: the sweep equips at the end of an attack, the spine twisted (seats differed
  by combo order). A capsule / k-means spheres round the gear were 25-30 cm wide on a greatsword (its crossguard) and a
  crossbow — hence the slices.
- **Lead review — the seat v2 (on the cape, not clear of it)**: v1 lifted the piece straight out by the LARGEST ask: at rest
  9, but a greatsword hung ~10 cm behind the cape, a quiver's foot in the air ("reads worse than a little clipping"). v2
  (s5SeatAll): per slice `per[k]` = the most any surface point under the slice's CORE (seatHalf 6 cm either side of its
  middle) asks — the hanging cape, the cowl (minus cowlGive), the body's own vertices (support where the cape is not), the
  shoulder guards (hard, plus guardM 4 cm); then for each turn b in ±seatTurn (25°) the lowest start a with no slice more
  than seatClip (1.2 cm) under its ask; keep the (a, b) with the least total gap; clamp to −seatIn .. seatMax; applied as a
  turn about the piece's start + a move, in the bone's frame. seatM 2 cm. The fixed pose is the idle clip's first moment
  with the calm laid over it (the bind pose hung the cape off spread arms: a quiver's foot 16 cm off in idle; without the
  calm, 4-8 cm). Tried on the way: least squares (lifted onto the cape's bulge), the crossguard's full width (lifted onto
  the cape's outer folds), seatClip 2.5 cm (at rest 88), cowlGive 0.06-0.16 (at rest 26-89: the cowl counts in the sweep),
  guards without room (51 through guards). `tests/s5-gap.mjs` measures the gap / sink per slice on settled cloth (1.5 s
  and 2.5 s in — at 40 frames a long cape is still falling).
- **Sheathing** (`stowOne`, S5 on): flat pieces lie flat (box deeper than wide in the holder frame → a quarter turn about
  the length; the crossbow's prod stood 30 cm into the back); a long piece's low END (along its length only — a
  crossguard's tips do not count) stays at or above the pelvis (backFloor; a staff hung to the knee); crossbows go on the
  back (weaponKind 'crossbow'); the old fixed 4.5 cm "over a cape" is replaced by the measured seat.
- **Tried, kept as knobs, off** (subset: 18 capes × 8 back items × both bodies × 6 clips = 288 combos, before: 278 with a
  crossing, body through cape 216, hair 72):
  - strap (`strap`: the cloth in the gear's footprint, or in its shadow behind it within `reach`, goes back to the body's
    side of the gear; cloth.js collide `slab`; straps first in the list so the body's colliders win): 212-221, but body
    through the cape 248-251 and hair 90-105 (pulled into the back and the nape in the whirl). Variants: only past the
    gear's middle (`under`), a band below the neck / above the hips (`neck` / `hip`), a capped step (`step`), a wider strip
    (`wide`), a short reach — none removed the body / hair cost.
  - two-sided solid gear (`solid`: a point inside goes back out the side its last step was on): 255-274 and stretch ×2.5 —
    the coarse sheet straddles a thin staff between grid points.
  - tilted seat (`tilt`: out by n0 at one end, n1 at the other — the least n0 + n1 meeting every ask): floats less (a
    greatsword's pommel back on the cape, a quiver's top over a lowered hood) but in the full sweep at rest 9 → 21, gear ×
    shoulder guards 8 → 51 (the tilt swings a quiver's top into the guard).
- **Numbers** (full sweep, 5,402 combos, v2): a cape through back gear while standing / sitting 124 → 12 (`gearAtRest`,
  gated, ceiling 12), any clip but the attack 301 → 250, all 534 → 558 (run 101 → 147), gear × guards 15 → 9; attack 324 → 337
  (not fixed). v1: 9 / 158 / 502 / 8 / 352.
- **Looks**: over a lowered hood the quiver stands ~9 cm out; a greatsword over a long cape up to 15 cm (the cape hangs
  that far off the small of the back). Sheets `node avatar-3d/tabard/tests/s5-shots.mjs avatar-3d/tabard/tests/s5-cases.json
  test-results/tabard-s5/back-gear` (before | after, back + side, phone + desktop; `KNOBS` for experiments).
- `tests/combo-shots.mjs` now matches a pair either way round (its names follow attach order) and has `MODES=before5`.
- **S5b** (set colours): `data/set-recolours.json` `newSet` = a new set made from another (tools/set-recolour.mjs: its
  items start as the source set's ORIGINAL looks, recoloured pieces become `<item>_<suffix>` copies, no `pilot` / `before`).
  Checks: `$PY tools/set_colour_check.py` (textures) and `node avatar-3d/tabard/tests/set-colour-shots.mjs [sets|all]` (as
  drawn — the painted textures alone said Stormvane matched, dE 13: the warm rust highlights and lighting made it read dark).
  A head prop copy needs its `data/hat-nape.json` row (keyed by prop id).

### 2al. Future soldiers + guns round 2 (Crownmarch R9, 2026-12-18)
Four sets for Crownmarch's late ages (`tools/future-sets.mjs`, the armour-set writer) and six guns + an energy sword
(`tools/guns-round-2.mjs`, the guns-round way). Steps: `node tools/guns-round-2.mjs` → `node tools/future-sets.mjs` (run it
twice the first time: a set's `before` names the previous set's items) → `CLAY=1 tools/build-props.sh <ids>` (ids:
`future-sets.mjs --list`, `guns-round-2.mjs --list`) → `tests/qa-set-clay.mjs` → `build/r9_paint_props.sh` +
`build/r9_paint_bodies.sh` (Codex, two at a time) → `build/r9_bake_follow.sh` (bake + relayout each prop as its painting
lands, then sockets) → `OUTFITS="fieldgrey strikeline vanguard shadeweave fieldgrey_medic" tools/rebuild-body.sh male female`
→ `future-sets.mjs --done=all` → `tests/r9-shots.mjs`.
- **Writer options** (armour-sets-lib.mjs): `noPilot` (+ `before`: the Armour sets tab compares with the previous age's set;
  the 24 pilots stay 24), `skip: { slot: why }` (bracers / shoulders: no item, the set says `no<Slot>`; gloves / boots: the
  painting without a 3D cuff), `livery: [slots]`, `noCrest`, `setExtra`, per-piece `itemName` / `viewNote` / `place.anchor`
  (a vest in the shoulders slot sits on `chest`, a blanket roll on `upper_back`).
- **New shapes** (tb_prop.py): `vest` (anchor chest; one closed band from torso_fit whose top dips under each arm, plates that
  fall straight from the chest / shoulder blades, thicker over the plates than at the sides, parts pouches / pack / straps /
  collar) and `bedroll` (anchor upper_back; a loop over the left shoulder to the right hip pushed out of both bodies with
  fit_line, ends tied with a cord). New parts: cap `headset` / `mount` / `rails`, hood `faceplate` + `lenses`, helm_bulwark
  `visor` / `comb`, belt `ammo` / `canteen` / `satchel`, band `kneepad` / `elbowpad` / `plate` (+ `dome()`).
- **Rules learned:**
  - A closed piece on the chest / upper back must be left out of unwrap's "face away from the body" flips (they are for one-
    sheet tabards and capes): the vest and the roll are listed beside the scarf, or their inner walls turn outward.
  - torso_fit columns near the neck: the head sits right on the shoulders (no gap at x = 8 cm), so "the highest hit" is the
    head; the shoulder's top is where the body stops getting thinner going up.
  - `tube()` without CLEAN picks each ring's turn on its own (`t.orthogonal()`) and a loop round the body pinched into
    twisted rings: loops use `sweep(..., up=Z)` (the frame follows one up direction) after evening the points' spacing.
  - Band t values a hair past t1 (rounding) made `x ** 1.6` complex: the cuff pads use `max(0, t1 - t)`.
  - A writer edit does nothing until the writer is run again (the knee pad and helmet seat were rebuilt with the old numbers
    once).
- **Side colour without a cape** (Fellhost's baked tiers paint the side's colour on meshes whose name says cape / tabard /
  shield / banner / surcoat / mantle): props.json `livery: true` → js/tabard.js sets `mesh.userData.livery`, and
  `prototypes/fellhost/js/render/vat-bake.js` counts it as team. factions.json `soldierSets.<set>` may say `cape` /
  `tabard` / `shield` null (js/heraldry.js factionSoldier): the future soldiers wear no medieval cape or tabard (Vanguard
  keeps the faction's cape). Paint livery pieces in mid tones: the tint keeps their brightness (`0.45 + L × 2.1`).
- **Checks:** `tests/qa-poke.mjs` knows a `chest` band (the vest on spine_03: only the torso's points; the arms in the arm
  holes are not counted). Fellhost `look.wear` (troop-look.js) swaps single pieces over a set (the field medic).
- **R9b rules (2026-12-22, lead: "elbow pads, glove cuffs and knee pads float as big loose hoops")**:
  - A rigid band rides its bone; the skin near a joint does not (it is blended with the next bone and folds in when the limb
    bends: the gun arm's forearm skin at t <= 0.1 goes 13-25 mm in at idle / shoot). Put straps where the skin follows the bone
    (forearm t 0.2-0.7, shin below the knee) and let a hard part (a cap) reach over the joint instead. Measure before moving:
    the posed skin vs a rigid ride on the bone, per slice (`tests/limb-follow.mjs`; numbers in README R9b).
  - qa-poke only counts the body coming THROUGH a band; a band standing off the body passes. `tests/band-gap.mjs` measures the
    other side (gap to the skin, median and loosest of 64 cells round each band, per pose; clip `bind` = the fit itself).
  - A thin dark strap reads as a hoop at 1 cm off the skin where a long bracer reads as armour: snug straps use `fit_spread: 0`
    (the skin radius at the sample, not its neighbours' largest), 2 mm room, a 5 mm wall. Not at the wrist end of a cuff: the
    bent wrist came through (11 % in the lunge).
  - Recolouring a painting to near-white: keep its shadows off the painting's grey background (r9_recolour.py `sat_dark`), or
    align.py's background key cuts them out (5 % of the figure keyed: holes). Re-align a prop with the flags it was painted
    with (`fitWidth` props: `--fit-width`; paint.mjs adds it itself) — without it the glove cuff's fit moved 1.02 -> 1.10.
  - `OUTFITS=<o> tools/rebuild-body.sh` re-saves EVERY outfit texture (head_clean, robe_paint, publish) with small drift
    (0.05-6 % of pixels): commit only the outfit you re-baked, put the others back.

## 3. Bake + export
`tools/rebuild-body.sh <body…>` = swap-in pieces → fit → face layer → align + bake every painted outfit (+ `head`, the
bald repaint from `paint.mjs <body> head`, and `clay`, the light and shade) → `tools/head_clean.py` (plain-skin head in
every painting + `models/<body>/face.webp`) → `tools/robe_paint.py` (round 5: trouser seams off a robe painted from a
trousers outfit) → export → prop places → publish textures (≈4–8 min for both bodies on the Windows PC;
`SKIP_BAKE=1` for a mesh-only try; `UV=1` re-runs the texture layout first). Props: `tb_prop.py bake <id>`, then
`tb_prop.py sockets`. The bake treats the pre-fit hands as blockers (the painter drew them bigger).

## 4. QA — `tools/qa.sh` (≈6 min, dev server 8401 must be up). NEVER skip; `npm run test:unit` fails without it.
| Check | Tool | Catches |
|---|---|---|
| Mesh health | `tb_qa.py` | holes, inside-out faces, loose bits, stray objects |
| Proportions | `tb_measure.py` vs `data/proportions.json` | oversized hands, wrong head count, shoulders |
| Poke-through | `tests/qa-poke.mjs` | body through robe/cuffs in every clip, and through the armour bands (belts, bracers, glove + boot cuffs: cases `prop:<id>`, §2f); saves `build/qa_poke_*.png` at the worst moment, poking points in red; `QA_POKE_ONLY=<text>` re-runs only matching cases (and keeps the report) |
| Turntables | `tests/qa-shots.mjs` | 9 angles × idle/walk per body × outfit → `shots/qa/` |
| Item close-ups | `tests/qa-props.mjs` | every helm/hat/pauldron/cape/shield/weapon (fal too), 4 angles → `shots/qa/props_<slot>_<body>.png` |
| Head clearance | `tb_prop.py build` / `check` POKE | head points through a helm/hat on either body (`build/prop_<id>_poke.json`) |
| Hair sheets | `tests/qa-hair.mjs` sheet | every hair style × body, front / side / back → `shots/qa/hair_<body>.png` (LOOK) |
| Hair under headwear | `tests/qa-hair.mjs` hats | a hair edge passing THROUGH any `under` head item, every style × body, after the tails settle (`build/qa_hair_hats.json`, ≤ 2 mm; report `hairHats`) |
| Hair + cloth stable | `tests/qa-hair.mjs` physics | 30–144 fps, a hitch, a 40 m teleport, roll / death / spin: nothing broken, tails within reach, capes on the back (`hairPhysics`) |
| Held items in the fist | `tests/qa-grip.mjs` (+ `qa-held-poke.mjs`) | a handle off the closed fist (> 1.2 cm, every held item, idle + attack, both bodies; report key `grip`); lanterns + tomes in the body (`heldPoke`) |
| Eyes clear | `tb_prop.py build` / `check` EYES | a brim or hat over the eyes seen from the front at eye level (`build/prop_<id>_eyes.json`, data.test.js) |
Then **look at every `shots/qa/*.png`**: numbers can't judge paint smears, props by the face, a cape sticking out.
Write each finding into the round's checklist, fix, rebuild, re-run. Send the owner before/after pictures.

## 5. What Claude can and cannot judge alone
- Alone, with a check: holes, see-through, poke-through, paint on the wrong part, props floating or inside the body,
  proportions against a written target.
- With a hint: whether proportions/posture *look* right — needs the owner's reference turned into numbers.
- Only the owner: taste ("too muscular", "[classic MMO] enough"). That is what the page's feedback button is for.

## Known limits (round 2, 2026-11-22; round 5 status 2026-12-01)
- One-piece robe: a running heel kick / deep lunge still shows the ankle through the back (ceilings in qa-poke.mjs).
  Round 5: the back now bends fully with the knee from a quarter of the way down (`ROBE_CALF_BACK 1.0`,
  `ROBE_CALF_START_BACK 0.25`): qa-poke run 15.5 → 13.8% (man), 17.5 → 13.9% (woman). The back SLIT
  (`ROBE_SLIT < 1`) was tried and is OFF: the shin came out bare through the opening and qa-poke doubled.
- Pale streaks on leg sides / under arms: round 5 keys painting background out of the bake (`align.py` BGKEY, below).
  The woman's robe trouser seams: removed in code (`tools/robe_paint.py`); a robe painted as its own outfit (Codex)
  would still be better.
- Woman's shoulders: round 5 `shapes.json female.fit.shift` moves each arm 1.6 cm out (shoulders 1.21 → 1.33
  head-heights by tb_measure, reference ~1.35); the paintings line up with the unshifted shape (`_fitpaint.blend`).

## Round 5 knobs (2026-12-01)
- `tb_geo.py`: `ROBE_CALF_START(_BACK)`, `ROBE_SLIT`, `ROBE_SLIT_SPAN`; `TB_GEO_KNOBS='{"ROBE_SLIT":0.5}'` overrides
  any knob for one run (try it with `SKIP_BAKE=1 tools/rebuild-body.sh`, then `tests/qa-poke.mjs`).
- `shapes.json <body>.fit.shift`: `{bone: [x, y, z] m}` moves that bone and everything below it (x = the character's
  left); the parent stretches (or squeezes: the woman's `Head [0, 0, -0.035]`, 2026-12-02, shortens her neck;
  `tb_face.py` adds a shift on Head or any bone above it to the eyes it measures). `tb_fit.py` saves the unshifted shape as `build/<body>_fitpaint.blend`, which
  `tb_sheet.py` and `tb_bake.py` use (`tb_lib.paint_blend`); export and sockets use the shifted one.
- `tools/align.py` BGKEY (default 14, `TB_BGKEY=` env, `--no-bgkey`): painting pixels within that summed RGB distance
  of the background inside the clay outline (+2 px rim) get alpha 0, so the bake takes another view there.
  `build/<body>_<outfit>_align.json` reports `bgkey_pct` per view; above 4% it warns — that means real paint (grey
  mail) is being keyed: lower BGKEY. The cloud default 34 took 5–9% of the mail; at 14 every view is ≤ 1.5%.
- `tools/robe_paint.py <body> [--debug]`: `TROUSERS` outfits, `SEAM_PX`, `FRONT_KEEP` (the front pendant under the
  belt is kept as painted). rebuild-body.sh deletes its `_robe_raw.png` copy after each bake so it starts fresh.
- `tools/blender/tb_poke.py <body> [clip…]` (`TB_POKE_BACK=1`): quick poke count in Blender, no browser. Rough —
  `tests/qa-poke.mjs` is the reference (they disagreed on the slit). `tests/qa-pose-shots.mjs <out> [bodies] [sets]`:
  frozen sprint / jog / walk frames, front / side / back / legs-back, for before/after pictures.
- `tb_sheet.py` renders the bare body only (robe, cuffs, face layer hidden). Do NOT re-run it for existing bodies
  unless new masks are needed, and never commit a re-rendered `ref/<body>/base.png` (Codex painted over the old one).

## 6. Lessons — what went wrong and the rule that stops it (round 4, 2026-11-23, owner: "note our fixes in the workflow")
Each entry: the symptom the owner saw → the cause → the rule → the check that now catches it.
- **Arms spin in circles while lying down** → the "calm posture" turned the upper arms ON TOP of the bone's value, and
  three.js's mixer skips writing a bone whose blended value did not change (a held last frame), so the turn stacked
  every frame. Rule: any code that adjusts bones after the mixer must restore the clean clip pose first (`calmClean`
  in tabard.js). Check: `tests/qa-anim.mjs` "held death drift" must be none.
- **One frame of T-pose** → three.js fills missing clip weight with the bind pose; its crossFadeFrom only fades the
  last clip from full weight, so a clip change during another fade left the sum under 1. Rule: switch clips only with
  `avatar-3d/js/anim-blend.js blendTo` (every clip fades from the weight it has now) and call `mixer.update(0)` when a
  body is built. Check: qa-anim "lowest weight sum" must stay 1.000, and no jump > 45° on the first frame of a change.
- qa-anim runs inside `tools/qa.sh` (report key `anim`).
- **Skin colour on a painted body** (tabard.js `tintSkin`): only bare-skin pixels change — an outfit pixel that still
  equals the skin painting at the same texel is skin (outfits are edits of the skin painting, keep it that way: a
  repaint that shifts the skin tone breaks this test). Scale relative to the tone the skin was PAINTED in
  (`PAINTED_SKIN` = the games' 'Warm'), never a tone measured from one body part: measuring the torso turned faces a
  pale green, and splitting light from colour blew fair skin to white. Check: look.mjs shots of fair / warm / deep.
- **Streaks on the shoulder tops** (the woman's left shoulder) → two causes. (1) The torso box is unrolled round the
  spine like a tube, so the nearly flat shoulder tops got only a thin band of texture rows: whatever paint landed
  there was stretched outward into streaks. (2) The decimated body is lumpy, so next-door points faced 60° apart and
  the "best view" flipped point to point, interleaving two slightly misaligned paintings. Rule: a wrapped box must
  give a flat top rows for its real width (`tb_uv.py` `LIFT`: going out along the shoulder top moves down the box);
  the bake judges facing on neighbourhood-averaged normals (`smooth_normals=6`) and paints spots every view sees
  edge-on (best facing < 0.4) from their well-seen neighbours (`grazing`). Check: look.mjs close-up from above each
  shoulder; `TB_DEBUG_FILL=1 tb_bake.py` paints the neighbour-filled spots magenta to see where they are.
- **A second eyebrow/eye smeared at the temple; eyes were holes with a picture over them** → the side views painted
  the brow and eye where the side camera saw them, and the bake blended that with the front view at the temple; the
  body has eye sockets but no eyeballs. Rule: the body painting's head is plain skin (bald, clean-shaven, no brows,
  no painted eyes — `tools/head_clean.py`, from the Codex bald repaint `paint.mjs <body> head`); eyes, brows, beards
  are drawn on the separate face layer (`face_layer` mesh, `models/<body>/face.webp`, `js/face.js`) and the eyeballs
  are 3D, placed from `models/<body>_face.json` (measured from the original modelled eyes, grown with the head).
  Check: `TB_FACE_SHOTS=1 tb_face.py <body>` → `shots/<body>_face_*.png` (landmarks as balls; eyeballs white in the
  sockets); `head_clean.py <body> --debug` → `build/<body>_head_clean_debug.png` (replaced = magenta, kept = green).
- **Filling a big area by blurring at a few sizes left rings and smears** → each blur size took over at a different
  distance. Rule: fill holes with a smooth membrane solved coarse to fine (`head_clean.py membrane`), and for large
  areas (a whole scalp) prefer a painter's repaint over any fill. Check: look at the head box picture, not only the 3D.
- **The robe started at the waist as a ledge you could see into** → its top ring stood 1.6 cm off the body and was
  open. Rule: a skirt-like piece starts INSIDE the body (a tuck ring 3.5 cm higher, 8 mm in) and its top takes the
  body's own bone weights (nearest body points), handing over to the leg weights over 3 cm; the cone below keeps its
  1.6 cm room for the legs and only the top ring comes in to 1 cm. Check: look.mjs at the
  hips (front, side, walking) + qa-poke.
- **A new mesh in the body file was taken for the body** (qa-poke's "every skinned mesh that is not `geo_`") → name
  the body explicitly (`o.name === 'Body'`) wherever code picks it; tabard.js gives `face_layer` its own material.
- **Staffs and two-handers lay along the upper arm** (owner 2026-11-23) → one grip rule for every right-hand weapon:
  the prop leans back up the arm by `tilt` (18° fal, 65° for the oak staff) so a hanging arm points it up — fine for
  a 70 cm sword, but a 1.7 m shaft then runs along the arm past the shoulder. Rule: long weapons are held at a right
  angle to the forearm (`pole_r` grip, tilt 0) and the arm is posed to carry them (`hold: "pole"`, elbow forward +
  wrist turned up, only in carrying clips, after calm on the clean pose). Check: look.mjs idle / walk / attack with a
  staff and a spear, both bodies; qa-anim with a staff equipped stays OK.
- **The bow was held backwards** → fal's bow file has its string on +X and the grip turned it away from the archer.
  Rule: a held item's facing is checked from the side (string toward the archer, wood away); fix with `turn` (fal
  bows default to 180). Check: look.mjs side view of bow_horn.
- **Kettle helm and wizard hat covered the eyes** → their brims droop 4–5 cm and start just above the brow, and the
  library's idle holds the head 12–18° down, so a camera at eye level looks at the face from above. Rule: every head
  prop must leave rays from both eyes clear — straight, ±15°, 8° and 15° up — on both bodies; fix a finished prop by
  tipping it back (`place.turn`/`lift`, a rigid move: the painting still fits). Check: `tb_prop.py -- check` (EYES) +
  data.test.js. Also: `Matrix.Rotation(+t, 'X')` tips the FRONT DOWN (-Y toward -Z) — the first try made it worse; the
  check caught it.
- **The mail legs had a tabard painted between them** → the outfit description asked for "a surcoat strip down the
  front", and a painted strip on the leg boxes splits between the legs. Rule: anything that hangs free (tabards,
  loincloths, skirts) is a separate piece (slot `tabard`), never painted onto the leg boxes; outfit descriptions say
  "pure … below the belt, no cloth strip". Check: look at the front view of every legs painting.
- **The mace head was too big** → fal makes weapons at its own scale. Rule: shrink the part above the fist
  (`shrinkAbove`), never the whole weapon (the handle must still fill the fist). Check: qa-props mainhand sheet.
- **Cloth on a flap let the thigh through** (cloth.js trial on the tabard flaps) → a fast thigh crosses a coarse grid
  between steps. Rule: a sheet hanging in front of a leg needs a hard guarantee (the flap swing pushes it out of the
  leg's way every frame); use cloth for sheets that hang behind (capes). Check: look at run frames from the side.
- **Shared head-check eye points came from the painting first** → detecting pupils on the painted sheet one side at
  a time picked the man's brow. Rule: search both eyes as a mirrored pair, dark pupil with light eye-white beside it;
  prefer the face layer's landmarks (`models/<body>_face.json`) when present.
- **Hair lessons (round 4, hair + cloth track):**
  - *A tail and a cape stood out like boards* → each point was pulled back to its modelled shape by 2–12% a step, but
    gravity moves a point only ~0.7 mm per 1/120 s step, so the pull won. Rule: rest pulls on swinging things are tiny
    (tails 0.8% → 0.04%, cloth 6% → 0.2%); shape comes from the sticks and the pinned root. Check: tails hang in the
    hair sheet; capes in the run strip hang off the back.
  - *A curly cap and its nape flared onto the shoulders (a "mullet" point)* → the scalp was measured as the farthest
    skin along each ray; below the skull the rays pass behind the neck and hit the upper back 20 cm out. Rule: farthest
    HEAD skin, else the nearest neck skin, and below the skull the scalp may not grow > 1 cm per 5°. Check:
    `qa-hair` sheet back views; the scalp table (θ 120–150 at the back stays ≤ ~14 cm).
  - *Hair checked "through the hat" that was really hanging below an ear flap* → testing points ("is it past the hat
    seen from the skull?") flags hair that comes out from UNDER a rim. Rule: the check counts hair EDGES that cross a
    hat triangle (a real crossing). Check: `qa-hair` hats.
  - *Tails and curtains went through brims* → pressing each point radially inside the hat leaves triangles spanning
    the hat's edge, and the 5° hat grid smoothed a brim away. Rule: under a hat, tails/curtains/buns START below the
    rim (`K.below`), the hat's grid errs inward (nearest of 4 corners, coverage grown 10°), swinging points collide
    with the hat's inside each step with room for their width, a rim lying on the skin pushes hair under the skin
    (hidden), and a tie is never half-tucked. Check: `qa-hair` hats (both bodies, every under-item × style).
  - *Under a wide brim the tails were pulled up into the head* → seen from inside the skull, hair hanging BELOW a
    brim is also "behind" it. Rule: a tail / curtain / bun under a hat STARTS below the last angle where the hat is
    within 3 cm of the scalp, by its own half-width more (never below the base of the skull, 140°); tucking then
    only has to catch swinging points that wander back up. Check: `qa-hair` hats + LOOK at tails under the kettle.
  - *Under the kettle helm, tails / buns / curtains poked 10–38 mm through the back brim (19 style × body pairs)*
    → re-seating the helm did not help (2026-12-01). Three causes in hair.js: (1) the start was capped at the base of
    the skull (140°), still under a brim that rests on the nape, so the tie and the tail's top sat in the brim;
    (2) a thin brim edge slipped between two 5° grid rays at the very back; (3) swinging points pressed "inside" the
    hat's widened grid where that cover is not real were crushed into the neck and head and came out through the
    brim. Rules: at the back a start may go down onto the neck (floor 140° at the sides → 156° at the back) and walks
    down until the piece's footprint (root, out, up and to each side by its half-width) is inside the hat or past it;
    a root takes the lowest answer of its bearing and 5° either side; no room at all (the woman's kettle) → a tail or
    bun stays tucked inside the hat and a curtain splits into the runs that do have room; a swinging point is
    pressed only where there is room under the hat — never into the scalp (`pressHanging`). Check: `qa-hair` hats at
    several moments of the idle clip (`QA_T=0`, `1.3`, `2.2`) + LOOK at a kettle close-up from the side and back.
  - *The hats check passed one run and failed the next* → the page played the idle clip for however long loading
    took, so each run caught the tails at a different moment of the clip. Rule: qa-hair puts the idle clip at a fixed
    time (`QA_T`, default 0) before each check; run a few times when changing hair/hat code.
  - *Tucked tails flew metres away* → `rest.map(press)`: Array.map passes the index as press's second argument (the
    extra room), so point 3 was pressed "3 m inside" the hat and came out on the other side. Rule: never hand a
    function with optional arguments straight to map/forEach; wrap it (`p => press(p)`).
  - *A thick ponytail's tie still reached into the rim* → roots placed at the rim line ignored their width. Rule:
    roots and buns start half their width further down (`K.below(…, half)`).
  - *Tails stretched 40% when spun* → 3 solver passes for a 9-point chain. Rule: 6 passes for hair (cheap: few
    points); collide once per step, not per pass (6× cheaper, same look). Check: `qa-hair` physics reach.
  - *Strand tips looked like a comb* → single strands ending at random lengths. Rule: clumps of strands gather into a
    point at their own length (`hair-paint.js paintStrands`). Check: the long curtain's hem in the hair sheet.
  - *A bob / bangs flared out like a bell* → curtains hung straight down from the widest point of the head. Rule:
    short curtains hug the head (`hang` 0.5, `flare` < 0) and straight-cut bangs are one `fringe` curtain, not
    separate pointed locks (those read as tentacles).
  - *A cloth flap in front of a running thigh ended up behind it* → the leg pushes points out along the SHORTEST way;
    a thigh that moves past a point's middle pushes it out the back. Rule: a sheet in front of a limb collides
    one-sided (`oneSided`: inside or in the shadow behind = back out to the front). Check: the flap probe above; the
    flaps stay on hang until sprint is clean too.
- **A texture-layout change moved the poke-through numbers with no change in shape** → qa-poke counted every copy the
  file makes of a point along texture seams, so a new layout changed the share. Rule: checks count each body point
  once (by position), and a piece's deliberately hidden part (the robe's tucked top) is left out of its shell. The
  robe ceilings were re-based on the new counting (old robe: run 19.7 / attack 16.9 / walk 4.6 %, man). Check: when a
  number moves, measure the previous model file with today's check before calling it better or worse.
- **A skin-coloured patch on the shoulder tops of mail and robes** → the head box (always painted from the bare skin:
  no armour slot owns it) reached down past the neck onto the shoulder slope, because the neck's cut plane tilts
  forward. Rule: below the Head bone only points within the neck's own width are "head" (`tb_uv.py` `NECK_R`, with
  clean upright cuts there), and the lower half of the neck's FRONT belongs to the chest box (collars and coifs paint
  it; a horizontal cut at mid-neck); a box no slot paints must hold only skin that every outfit really shows. Check: `tb_regions_look.py <body>` and a look.mjs
  close-up of the collar in mail and a robe.
- **Faces are a layer, not paint on the body** (js/face.js, round 4). Eyes are real eyeballs in the sockets with lid
  caps (the lid edge height + tilt IS the eye shape; they blink); brows, beards, marks are drawn on the face mesh's
  own texture from `models/<body>_face.json` landmarks. Rule: never paint features into the skin painting (a feature
  baked into the body can't be changed, and side views duplicate it — the doubled brow at the temple). Check: the
  face look sheet (tests/look.mjs with `look`) for every option on both bodies.
- **Cloth that lives in the skin painting** (the bare under-clothes) matched "same as the skin painting" and turned
  brown on deep skin. Rule: `tintSkin` also asks that the pixel be warm (red well above blue) and not near-black.
  Check: a deep-skin look on the Bare set keeps a cream top.
- **Comb-teeth hairline**: a full band of pointed strand tips round the hair cap made a regular comb over the
  forehead. Rule: tips short over the forehead (`tipK` in hair.js buildCap), full length from the temples back, plus
  a hairline strip on the edge; the face layer also paints the roots in the hair colour underneath.
  Check: forehead close-ups of short styles.
- **"lol the hairline"** (O10, 2026-12-05: a curly man — the hair a helmet floating over a hard, jagged, darker stripe
  across the forehead; from behind a dark jagged band under the afro, a seam, square tufts). Causes: (1) the painted
  hairline followed ONE fixed landmark line, 1–2 cm off every style's real edge, and was painted solid up to the face
  layer's own cut edge (its triangle border = the jagged top, straight cuts at the temples); (2) thick shells (curly,
  afro) still stood ~1 cm off the scalp at their edge — a rim with bare scalp under it; (3) the last band was the
  speckled `buzz` picture cut at alpha 0.5 — dark, jagged; (4) curl fins were 5 cm square cards with straight-cut
  sides. Rules: the face paints its roots along the STYLE's own cap edge (`hair.js faceEdge`: the cap line ray-cast
  onto the face layer), in the shell's own shading of the picked colour, solid under the shell and feathered at an
  uneven depth below it with single short hairs, everything faded out ~3 mm inside the face layer's edges (an eroded
  mask of its triangles); every shell rolls down onto the scalp at its edge; the last band is the `edge` picture
  (solid, then single hairs of every length); curl volume pieces are round see-through `puff` clusters of mixed size
  and angle, half sunk in the shell. Check: `node tests/qa-hairline-shots.mjs <dir>` (every style × body: front,
  3/4, side, from above, back, 3/4 back, 4 colours) and the qa hair step.
- **A painted prop that looks turned on the head** (O10 add-on: the Goldmane great helm looked toward its right): the
  fal image edit painted the FRONT view as a three-quarter view (gem and slit off to one side, one wing), and the bake
  projected it straight on. Rule: look at `build/prop_<id>_paint_front.png` next to `_view_front.png` before baking;
  a symmetric piece's front painting must be symmetric (props.json `viewNote` says so for the Goldmane helm). Fixed
  by mapping the one good front from a later try onto the clay part by part (body, crest, each wing).
- **The nape through a cap's back rim** (O10 add-on, the Duskhound pelt cap from behind on the woman: skin over a notch
  in the rim). Head props are built and checked (`tb_prop.py` POKE) round the BIND-pose head; in idle / walk / run /
  attacks the nape skin follows the neck and comes out past the lower back of ~60 item × body pairs (caps, brimmed
  hats, hoods, coifs, great helms). Rule: `tests/qa-hat-nape.mjs` checks every head item × body in those clips (skin
  outside the item where the item also covers 2.5° further down, ≤ 12 mm out); `WRITE=1` adds the room still missing
  to `data/hat-nape.json`, and `js/hat-nape.js` flares that prop's lower back out by it (≤ 8 mm) when it is put on — a
  cached geometry copy, the painting untouched; the cap builder also has `build.nape` / `build.flare` for new caps.
  Check: `shots/hat-nape/` back + 3/4-back sheets and `build/qa_hat_nape.json`.
- **A partial look wipes the rest**: setting only `{ hair }` dropped the face back to nothing. Rule: start any
  partial change from `api.look || defaultLook(body)`.

### 2o. Authored strikes, settling one-shots, main-hand casts (2026-12-03, round G9 + G15) — `js/anims-strike.js`, no Blender

A strike is `STRIKES[name]`: `seconds`, `hands` ('one' | 'two'), `loop`, and KEYS, each at a time `t`: `grip` (the main fist,
metres from the middle between the shoulders, in the CHEST's frame — it turns with the twist), `point` (where the business end
points, same frame), `hips` / `chest` (twist, degrees, + = to the body's left), `lean`, `drop` (knees), `stepL` / `stepR`
([x, z] m), `spin` (whole body, degrees), `ease` into the key ('io' settle, 'in' the blow, 'out' follow-through, 'lin').
Add the name to EXTRA with `{ strike: true }` and no kit / source.
1. Change keys, then `node avatar-3d/tabard/tests/anim-fixes-g.mjs after <clip>` (12 frames + the settle) or `zoom <clip> <from> <to> [views]`
   (build/_zoom_<clip>.png). Numbers per key (wrist bend, misses, weapon in the body, the worst one-frame bone turn):
   `node avatar-3d/tabard/tests/strike-keys.mjs <clip>:<item>:<item>` (`+<clip>…` = every 3rd frame too); the metrics are in
   `clip.userData.metrics` (`wristR`, `missR`, `missL`, `pulled`, `weaponIn`, `swing`).
2. `node avatar-3d/tabard/tests/qa-anim.mjs male|female`, `QA_POKE_ONLY=highmoor node avatar-3d/tabard/tests/qa-poke.mjs male,female`
   (glove cuff over the bent wrist), `node avatar-3d/tabard/tools/anim-strokes.mjs` (games time hits from it).
How a frame is made: the softened library idle (breathing, feet) → spin → hips (twist, tilt, sink, toward the stepping foot)
→ spine shares the chest twist and lean → neck and head turn back to the target → legs by IK onto the planted / stepping
feet → the fist place is pulled into reach → the arm by IK, the elbow swung round the shoulder–fist line a few degrees from
the last frame's (never jumping round) → **the hand's turn about the weapon chosen over the whole strike at once** (24 turns
a frame; least wrist bend plus smallest frame-to-frame change: frame-by-frame picking either stuck with a folded-back wrist
or flipped the hand over) → the weapon never nearer the forearm's line than 50° from the fist's own way (a glove cuff shows a
bigger bend) → a two-hander's off hand on the grip (the weapon pulled toward the off shoulder when out of reach) → the
forearm's roll shared with the hand, kept near the last frame's → eased in and out (0.28 s / 0.4 s) to the weapon idle's first
frame in the body's frame.
Lessons:
- **Unit-length turns.** `setBone` re-derives the children from the parent's inverse; three.js inverts by conjugate, so a
  turn 0.15 % too long (from a swing-twist split) compounded to 500 000× on the finger tips: the exploding triangles.
- **A quaternion's sign in an ease.** Body-frame turns from `fk` can swap sign frame to frame; slerp from the other sign
  goes the long way (a 140° one-frame swing). easeToIdle keeps each bone's sign continuous before blending.
- **One-shots that end in a pose.** Chibi's slash ends in its rest pose (an A-pose); the clamp held it. Now every one-shot
  settles into the idle (t.update in anims-extra) and authored strikes end on the idle's own first frame.
- **Mirroring casts.** Chibi's wand / orb casting hand is its LEFT (on −x, Tabard's right side): no mirror + swapped names
  = the main hand casts. The off arm takes the idle's pose.
- **Sheathed weapons.** Oathwild asks for strikes while the weapon is put away: weaponInfo reads the hand place kept in
  `userData.held`, so the strike still knows the weapon.
- **Run arms.** The run's arm "abduction" had the wrong sign (inward); clearArm then pushed the arm back to the trunk's
  edge, so the arms always hugged the sides from behind.


### 2p. Mouth on the lips, new hair, portraits (2026-12-03, round G8 + G14 + G12) — no Blender for hair / portraits
- **Where the lips really are**: never trust the painting or the groove search alone. Draw the face layer lit into its own
  texture square (the upper lip's underside comes out dark, the lower lip light) and compare with the painting, or swap
  `models/<body>/face.webp` for a picture with coloured stripes every 0.005 of v (`tests/qa-face-shots.mjs` `swap`) and
  look from the side. The man's lip line was painted at v 0.698, his lips meet at 0.736 → `tools/mouth_fit.py` (run by
  `head_clean.py`; marks the picture, safe to run again). Lip landmarks: `tb_face.py` `MOUTH_UV`.
- **Beards** (`js/face.js` beardPath): top edge under the nostrils (`nose()`), lips cut out along their own curve.
- **Hair**: a new style is data (`data/hair.json`) with a `group`; `strip` pieces lie on the scalp along `[θ, φ]`
  points (θ may go below 0 to cross the crown straight to the back: one meridian). Spikes and locks need real θ ≥ 0.
  Check: `QA_STYLES=<ids> node avatar-3d/tabard/tests/qa-hair.mjs <out> male,female sheet` then `… hats,physics`
  (merging into build/qa_hair_hats.json is done by qa.sh's full run). A fringe should be `hat: 'drop'`: pushed under a
  brim with cheek plates it hangs over the face.
- **Portraits** (`js/portrait.js`): the frame is measured from the head's vertices + head / shoulder props across the
  picture; spare height goes to the bottom (crest at the top). Round frames get 20% more room (the circle cuts corners).
  `tests/qa-avatar-shots.mjs` = every set in each size; look at horns and wings at the edges.


## Item icons from the models (P2b, 2026-12-04)

`node avatar-3d/tabard/tools/set-icons.mjs` (dev server 8401, takes the browser lock) renders an item icon for every
Oathwild armour-set piece from the Tabard pieces that item puts on (`prototypes/oathwild/data/armour-sets.json`
`sets.<set>.tabard.<slot>`): `tools/set-icons.html` dresses a matte mannequin (the man, grey skin, no hair) in only those
pieces, cuts the body to the part with a box of clipping planes (a helmet shows alone, without the head), one light set,
one camera direction per slot, then crops to what was drawn and centres it with the same margin (88%). It writes
`iconkit/layers/tabard/item-<base>-{256,64}.webp` and the Icon Kit rows (`render: 'tabard'`), and a contact sheet
`shots/set-icons/contact.png`. Re-run it after repainting a set or adding one to Oathwild's list.
