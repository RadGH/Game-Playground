# House Kit — modular houses, villages and bridges for any game

**Status:** prototype, in the game — Oathwild's towns AND bridges are drawn by this kit; round 2 (2026-11-28) made it a
kit any game can use: one entry point (`js/housekit.js`), a JSON description + a seed → a village, its collision boxes
and its numbers. Six styles, four village cultures, hipped roofs, gablets, bargeboards, lintels, bridges.
**Play:** http://192.168.1.34:8401/housekit/ (dev) · stable: http://192.168.1.34:8400/housekit/ once published.
**Next:** owner review of round 2 on the page (Village + Bridge tabs); Codex paintings from "Paintings wanted" below
(net, rope, brick, dirt lane); use the landmark bases for Larkford's inn / tower / smithy / chapel if the owner likes them.
**Parked:** see "Parked / not done" at the bottom.

## The rule: changes land in the kit (owner 2026-11-29)

Unless a request names something very specific to one game, every building / town / street change is made HERE as a reusable piece, with its data, a documented call and a spot on the review page. Games only pass data (a culture, a house record, a village description). Signage, fences, gates, sheds, hay stores, wells, lamps, market stalls, bridges and landmarks are all kit pieces. The one allowed exception: decoration special to a region that doesn't belong to its town's style (a cursed shrine, ruins, a battlefield); that can live in the game. If a game needs a variant, add a knob to the kit instead of forking.

## Use it in another game

Any page that has three.js in its import map (`"three"` and `"three/addons/"`, like every playground page) can build a
whole village with one call. Same description + same seed = the same place on every machine.

```js
import { createHouseKit } from '../../housekit/js/housekit.js';          // path from your game's folder

const hk = await createHouseKit({ quality: 'medium' });                   // 'low' on phones: half the decorations, 1024 px atlas
const town = hk.build({
  seed: 7, culture: 'fishing-hamlet',                                     // timber-village | stone-town | fishing-hamlet | market-town
  streets: [{ from: [-30, 0], to: [30, 0], width: 5 }],                   // houses down both sides, yards, props, lamps, the lane
  houses:  [{ at: [0, 24], facing: Math.PI, cells: [3, 2], storeys: 2, style: 'stonetimber', shop: true, trade: 'baker' }],
  props:   [{ kind: 'well', at: [8, 9] }],
  bridges: [{ a: [32, 0], b: [46, 0], y: 0.6, kind: 'stone', base: -2.5 }],
}, { groundAt: (x, z) => myTerrain.heightAt(x, z), chunk: 48 });          // both optional (flat ground, one mesh)

scene.add(town.group);                 // one mesh per chunk, ONE material (the painted atlas) for everything
for (const b of town.boxes) addCollider(b);   // { kind, id?, at:[x,z], w, d, yaw, y0, y1 } — w across, d along, turned by yaw
town.stats;                            // { houses, parts, triangles, drawCalls, boxes }
town.smoke;                            // chimney tops [[x,y,z]] for your smoke
town.bridges;                          // [{ deck: [[x,y,z]…], width, length }] — the walked deck line
town.dispose();                        // frees the geometry
```

Shortcuts: `hk.house(spec)`, `hk.street(spec)`, `hk.bridge(spec)`; `hk.names()` lists every culture, style, roof, prop,
trade and landmark name. **No three.js (a server, a bot, a test):** `describeLayout(desc, styles, { groundAt })` from
`js/layout.js` gives the same houses, parts and boxes as plain data — so the server's colliders are exactly what the
browser draws (lessons rule 22). `insideBox(box, x, z)` is a quick point test.

| Field | What |
|---|---|
| `seed`, `culture`, `quality` | the whole description; a house or street can override `culture` / `seed` |
| `streets[]` | `from`, `to`, `width` (5), `sides` ('both' / 'left' / 'right'), `yards` / `props` / `lamps` (false to leave out) |
| `houses[]` | `at`, `facing` (door looks along −sin, −cos), `cells` [wide, deep] in 3 m cells, `storeys`, `style`, `roof` (0-3) or `roofKind`, `plaster` (0-3), `seed`, `shop`, `trade`, `jetty`, `chimney`, `door` (cell), `kind` (inn / tower / smithy / chapel), `yard` (metres of back yard) |
| `props[]` | `kind` (any of `hk.names().props`), `at`, `facing` |
| `fences[]` | `a`, `b`, `kind` (wood / hedge / stone) |
| `bridges[]` | `a`, `b`, `y` or `ya` / `yb` (deck height at each end), `kind` (wood / stone), `width`, `arch` (hump), `base` (water or ground under it), `spans` (stone arches), `rails` (false = a jetty / bare deck) |

**Outside the playground:** copy `housekit/` (js, data, textures) and `assets/kenney/fantasy-town/` + `assets/kenney/survival/`
(CC0; the kit finds them at `../assets/kenney/` from `housekit/`), and give the page an import map for three.js r16x.
Your own styles or a second atlas: `createHouseKit({ styles, atlas })` with your own copies of `data/styles.json` /
`data/atlas.json`.

Owner, 2026-11-26: *"Can the modular building system be created and synced to an experiment page so that we can review
and extend it there? It's a good start but could use more decorations and textures."* Textures: *"Codex painted in a
world of warcraft type of style. Big wood regions, borders, panels."*

## One copy, two users

The house builder used to live inside Oathwild (`render/town-draw.js`). It now lives here, in two steps:

| Step | File | What it does |
|---|---|---|
| Describe | `js/describe.js` | Pure (no DOM, no three.js). A house record — the same one Oathwild's planner `js/world/town.js` makes — plus `data/styles.json` → a flat list of **parts**: Kenney wall pieces, boxes, triangles, cylinders, quads, each with a place in the house's own frame, a **look** (which painted texture) and a **tint**. Also fences, yard/street props, terrace walls. |
| Build | `js/build.js` | three.js. Parts → painted triangles in one growable list → one `BufferGeometry` → one mesh, ONE material for everything. |

Oathwild's `render/town-draw.js` is now a thin walk over the town plan that calls `houseInput()` → `describeHouse()` →
`kit.addParts()` per house and merges each 48 m chunk into one mesh. The review page calls the very same functions.
`tests/same-house.test.mjs` walks every Larkford house through the game's path (the live planner) and the page's path
(the snapshot file the page opens, `data/larkford.json`) at all three qualities and compares every part; it also fails
if `town-draw.js` or `js/page.js` grows its own copy of the kit. Like Farhold importing proctown's planner, there is no
second copy to drift.

```js
import { loadHouseKit } from '.../housekit/js/build.js';
import { describeHouse, houseInput } from '.../housekit/js/describe.js';
const kit = await loadHouseKit({ quality });                    // styles + atlas + Kenney pieces, once
const sink = kit.sink();
const { house, ctx } = houseInput(planHouse, { yards: plan.yards, heightAt: T.heightAt, quality });
const d = describeHouse(house, kit.S, ctx);                     // d.parts, d.look (what was rolled), d.smoke (chimney tops)
kit.addParts(sink, d.parts, { at: house.at, facing: house.facing, y0: house.floorY });
scene.add(new THREE.Mesh(sink.geometry(), kit.material));
```

A **house record**: `{ at:[x,z], w, d, facing, cells:[wide,deep], storeys, floorY, baseY, style, roof (0-3), plaster (0-3),
door:{cell, at}, shop, jetty, chimney, seed }` + optional `trade`, `kind` (inn / tower / smithy / chapel), `roofKind`,
`ridge`, `pitch`. Front = local −z; one kit cell = 3 m wide and one storey tall.

## Styles as data (`data/styles.json`)

Every knob has a reader: `tests/describe.test.mjs` moves each one to an odd value and checks the houses change (rule 32)
— it found and removed six dead knobs while this was built.

- **families** — the Kenney Fantasy Town wall pieces per storey (picked by seed) and which palette square of a piece is
  which **role**: `wall` (the panel), `frame` (the beams round it), `door`, `quoin` (stone dressings), `trim`
  (anything standing out of the wall: shutters, sills).
- **styles** — Half-timbered, Stone, Plastered, Wooden cabin: the look of each role, wall colours (a plan house's
  `plaster` 0-3 picks one), door and shutter paints, base course, its roof kinds (a plan house's `roof` 0-3), and the
  chance of every decoration.
- **roofs** — clay tiles, slate, wood shingles, thatch: thickness, eaves, overhang, pitch range, ridge (roll / board /
  thick thatch roll), finials.
- **decoSizes**, **jetty**, **trades** (the sign each shop shows), **signCells** (which emblem sits where on the atlas),
  **quality** (Low halves decorations and swaps fancy windows, High adds more side windows and flowers),
  **kitCells** (palette square → look for props), **props**, **fences**, **landmarks** (inn, watch tower, smithy with an
  open forge front, chapel with a bell cote and a rose window).
- **looks** — atlas texture per look and how it is laid on: `wrap` (repeats both ways, in metres), `band` (one beam
  across the face: its painted borders run along the beam's edges, the grain along its length — posts too), `fit`
  (a whole picture, the shop signs). Read by `js/build.js`.

## Round 2 (2026-11-28): reusable kit, more variety

Owner, 2026-11-28: *"Continue improving the building kit … I would like to use these for other games too."*

- **Public entry point** `js/housekit.js` (above) over a new pure planner `js/layout.js`: streets laid out the way a
  town does it (terraces, alleys, fenced yards with the culture's clutter, props in the alleys, lamps, the lane as ONE
  piece following the ground), a house record from a short spec, collision boxes for houses, fences, solid props and
  bridge rails/posts. Nothing in `housekit/js` imports a game (`tests/layout.test.mjs` checks).
- **Two new styles:** *Stone & timber* (stone ground floor with lintels, half-timbered plaster storeys above — the
  `upper` knob: a style can build its upper storeys in another style) and *Fisher's cottage* (painted boards in sea
  colours, thatch, nets drying on a blank side wall, crossed oars).
- **Four cultures** (`cultures` in styles.json) a game picks for a village: *Timber village* (thatch, hedges, hay
  stacks, hen coops), *Stone town* (slate, hipped roofs, stone walls, lamps, planters), *Fishing hamlet* (fisher
  cottages, a boardwalk lane, net racks, fish racks, boats on trestles, lobster pots, rope), *Market town* (shops, stalls,
  jetties, balconies, gablets). A culture weights the styles and roofs, recolours walls and shutters, makes decorations
  commoner or rarer, and picks the fences, yard and street props, the lane and the lamps. A single house can take a
  culture too (`culture` on a house; the page's "Culture" row).
- **Roofs:** hipped roofs (four slabs down to the eaves, rolls over the hips; a square house gets a pyramid), gablets
  (a little gable standing on the front eave over the door, with an attic window), chunky **bargeboards** along every
  gable edge (WoW-style borders), weather vanes on ridge ends.
- **Walls:** stone **lintels** with a keystone over plain windows on stone / plaster storeys, clay **door pots** with
  flowers at street level, fishing nets and oars on blank side walls.
- **New props:** well (with winch, bucket and a little roof), haystack, net rack, fish rack, upturned boat on trestles,
  lobster pots, rope coil, stone planter, signpost.
- **Bridges** (`describeBridge`, README Next of round 1): wooden (one planked deck piece on stringers, trestle bents with
  braces down to the water, post-and-rail railing) and stone (one arched body with 1-4 arches cut out, parapets with a
  cap, newel posts with lanterns). Deck, parapets and rails each follow the hump as ONE piece, so there are no joints to
  flicker. **Oathwild's bridges** now use this atlas too: `render/bridge-draw.js` hands its unchanged bridge plans to the
  kit's builder (`bridgeParts()`), one mesh and the town's one material per bridge instead of four canvas-painted
  materials (the walked deck is the same plan, so nothing about walking changed).
- **Fix:** Kenney's plain wood wall (and its shutter / cross pieces) paints its panel with the palette's DOOR square, so
  wooden cabins showed big dark door-plank walls; `families.pieceCells` now paints that square as wall for those pieces.
- **Builder:** a `prism` shape (any outline stood up: hip slabs, arched bridge bodies, curved rails, lanes); `top` /
  `down` looks by which way a face points; flat faces now lay their boards along the part's own turn (a house at 30°
  keeps its porch planks square to it).

## Decorations (1d)

Window boxes with flowers · shutters in the house's own paint · hanging shop signs on iron arms showing the trade
(anvil, bottle, loaf, bed, bow, sword, boot, mug) · recessed porches with posts (inside the footprint, so the house's
collider still matches) · balconies with brackets and railings · dormer windows in long front roofs · jettied upper
floors with a bressumer beam and corbels · corner beams (timber; stone quoins on stone houses) and floor beams · gable
tie beam, king post and braces on timber gables · ivy climbing stone walls on the cell seams (never over a window) ·
lanterns on brackets by the door · rain barrels with down pipes and gutters, woodpiles under a lean-to (only where the
house has a back yard) · chimney stacks with caps and clay pots · ridge rolls / boards, iron finials · door frames, door
canopies on brackets, door steps · a stone base course round the walls · thatch as a roof kind · leaded glass in every
window · landmark bases. Yards: wood fences, hedges, low stone walls, gardens, washing lines, hen coops, woodpiles,
barrels, crates, carts, stalls, benches, the fountain, street lamps. Every one is laid on the painted atlas (rule 77).

**Nothing stands in the street:** below 2 m, nothing but steps, the base course, door frames and window boxes reaches more
than 0.45 m past a house front (`tests/describe.test.mjs`); porches are cut INTO the house; signs, lanterns, balconies
and jetties hang above head height. The server's colliders (town.js `boxes`) are unchanged.

## Textures (1e)

`tools/textures.json` lists 17 textures. **Codex paints every one** (art only — Codex writes no code here):

```
node housekit/tools/codex-textures.mjs [id…] [--again]      # → ref/<id>/painted.png (kept in git as painted.webp) (+ prompt, log); at most ~3 batches at once
python3 housekit/tools/build-atlas.py                       # → textures/atlas.webp (2048), atlas-1024.webp, data/atlas.json
```

`build-atlas.py` crops each painting square, makes it repeat without a seam (a half-offset blend only where its own
edges don't already meet), evens out plaster and cloth so a tint reads as one colour, and wraps a 32 px gutter of its own
pixels round each square so mipmaps never bleed. `paintwood` is made from the planks painting (greyed, lightened) so
shutters and window boxes take their own paint colour. A texture Codex has not painted yet gets a flat stand-in and is
listed as MISSING (never shipped as art).

| Square | Painted | Square | Painted |
|---|---|---|---|
| plaster | Codex | thatch | Codex |
| timber (beam band) | Codex | cobbles | Codex |
| planks | Codex | door planks | Codex |
| stone blocks | Codex | leaded window | Codex |
| field stone | Codex | ivy | Codex |
| shingles | Codex | flowers | Codex |
| slate | Codex | shop signs (8 emblems) | Codex |
| clay tiles | Codex | iron, cloth | Codex |

**One material, one draw call a chunk.** The atlas squares can't repeat on their own with normal texture coordinates,
so `atlasMaterial()` adds a few lines to three's Lambert shader: each vertex carries its square (`tile` attribute) and
the fragment wraps the coordinates inside that square, picking the mip level from the unwrapped coordinates (no seams).
Texture coordinates are laid in metres from the house's floor line, so plaster and stone courses run on across
neighbouring pieces. Per-house colour = texture × vertex tint; the lowest 1.6 m of a house is painted a touch darker.

## The review page (1c)

- **One house** — Building (house / inn / tower / smithy / chapel), or any of Larkford's 43 houses straight from the
  game; style, wall colour, roof kind, wide / deep / storeys, slope of the ground, seed, shop trade, jetty, chimney.
  "This house rolled" lists every decoration and each chip switches it on or off.
- **Gallery** — every style with three seeds, plus the landmarks; step the seeds.
- **Street** — a short street on a hill strung the way a town does it (terraces with alleys, fenced yards with clutter
  behind, shop barrels, lamps along cobbles).
- **Village** — a street built through the public entry point (`createHouseKit().build()`) from a description shown
  under it (copyable JSON): pick a culture, step the seed; houses, yards, props, lamps, the lane and a bridge over a brook.
- **Bridge** — wooden or arched stone; length, width, hump, arches, rails / parapets on or off.
- **Pieces** — every wall piece of every style and every decoration and prop, one by one, labelled (labels are drawn over
  the 3D view; no browser tooltips).
- Quality Low / Medium / High, draw calls and triangles on screen and in the panel. Phone: 3D view on top, the panel below,
  the page is the one scroller (360 × 640 checked by `tests/shots.mjs`).

## Cost (1f)

Measured with `prototypes/oathwild/tests/ui/town-shots.mjs` (Larkford + Thornwatch, all 76 planned houses, their
yards, props and terrace walls; the town's own meshes only — trees, ground and people are not in these numbers):

| | Draw calls | Triangles | Materials | Texture memory |
|---|---|---|---|---|
| Before (Kenney palette, 2026-11-25 town round) | 41 (2 per 48 m chunk: town kit + clutter kit) | 217,430 | 2 | two 512² palettes |
| After, Medium | **23** (1 per chunk) | 264,968 (+22%: decorations, glass, roof undersides) | 1 | one 2048² atlas (~21 MB on the GPU with mips) |
| After, Low (phones on Low) | **23** | 205,822 (−5% on before) | 1 | the 1024² atlas (~5 MB) |

Draw calls nearly halve because every surface — walls, roofs, decorations, yard clutter, fences, lamps — is on one
material. The extra triangles are mostly window glass, roof undersides and the decorations; Low rolls half as many
decorations and uses the small atlas. On the page, every mode shows its own draw calls and triangles live.

### Round 2 cost (2026-11-28, `tests/cost.mjs`)

Houses only (no ground, trees, people), averaged over seeds 1-3 of a 72 m street; every place is ONE draw call (one mesh,
the one atlas material) — or one per chunk when the game asks for chunks.

| | Low | Medium | High |
|---|---|---|---|
| Larkford's 43 houses, round 1 → round 2 | 92,700 → 94,576 (+2%) | 136,566 → 140,816 (+3%) | 143,850 → 148,676 (+3%) |
| Timber village (~14 houses) | 35k (2,460 a house) | 48k (3,353) | 50k (3,504) |
| Stone town (~12 houses, 2-3 storeys) | 43k (3,668) | 61k (5,257) | 65k (5,555) |
| Fishing hamlet (~15 houses) | 37k (2,494) | 48k (3,243) | 50k (3,396) |
| Market town (~15 houses, 2-3 storeys) | 55k (3,587) | 76k (4,927) | 79k (5,170) |
| Bridge, 18 m | wood 1,856 · stone 860 triangles, 1 draw call each (same at every quality) | | |

Oathwild's bridges: 4 materials and up to 4 meshes a bridge before (canvas-painted wood / stone / paving + the Kenney
palette) → 1 mesh with the town's one material (the three bridges: 9 meshes → 3, the same 6,592 triangles; `tests/ui/bridge-shots.mjs`). Bridge stone is tinted a touch cooler than house stone.

## Files

| Path | What |
|---|---|
| `js/housekit.js` | **the public entry point**: createHouseKit → build / house / street / bridge / names |
| `js/layout.js` | pure: describeLayout, planStreet, houseRecord, houseBox, insideBox, toWorld |
| `js/describe.js` | pure: houseLook, describeHouse, describeFence, describeProp (+ propKinds), describeBridge, describeTerraceWall, houseFromKnobs, houseInput, familyCells |
| `js/build.js` | three.js: loadHouseKit, atlasMaterial, kitPiece, the triangle sink, houseMesh |
| `js/kenney-palette.js` | the old repainted Kenney palette + loader, kept for Oathwild's bridge posts |
| `js/page.js`, `index.html`, `housekit.css` | the review page |
| `data/styles.json` | every knob |
| `data/atlas.json`, `textures/atlas*.webp` | written by `tools/build-atlas.py` |
| `data/larkford.json` | Larkford's houses as the game hands them to the kit (`tools/snap-town.mjs`) |
| `tools/` | `textures.json` + `codex-textures.mjs` (Codex), `build-atlas.py`, `snap-town.mjs` |
| `ref/<id>/` | Codex's paintings, prompts and logs |
| `tests/` | `describe.test.mjs`, `same-house.test.mjs`, `layout.test.mjs` (node), `shots.mjs` (page pictures, desktop + phone), `coplanar.mjs` (no two faces in one plane) |
| `shots/` | before / after pictures of the page for each round |

Tests: `node --test housekit/tests/*.test.mjs` · pictures: `flock /tmp/oathwild-browser.lock node housekit/tests/shots.mjs`
· faces in one plane: `flock /tmp/oathwild-browser.lock node housekit/tests/coplanar.mjs larkford` (and `arena_court`, `kit`)
· the game: `prototypes/oathwild/tests/ui/town-shots.mjs`.

Credits: Kenney Fantasy Town Kit and Survival Kit (CC0, already in `shared/credits.json`). The textures are Codex's.

## Paintings wanted (Codex, later — art only)

The new pieces use the existing atlas squares; these would lift them further (add to `tools/textures.json`, then
`tools/codex-textures.mjs` + `tools/build-atlas.py`):

- **net** — knotted fishing net, diamond mesh of tan cord on transparent-looking dark gaps, a cork float row; WoW style, big
  readable knots (nets on walls and racks use tinted `cloth` cords today).
- **rope** — a coil seen from above and coiled rope along a band (rope coils use `cloth`).
- **brick** — warm red brick courses with pale mortar and a few darker headers, for a brick-town culture.
- **dirt lane** — packed earth with wheel ruts, pebbles and grass at the edges (lanes are cobbles or planks today).
- **painted boards** — horizontal clapboard (shiplap) with strong shadow lines under each board; the fisher cottages use
  the greyed planks (`paintwood`) and would read better as clapboard.

## Parked / not done

- **Landmark bases are on the page, not yet in the game.** Larkford's inn, smithy, tower and chapel are still the
  hand-placed art models from `data/placements.json` (they have their own colliders and NPC spots). The kit's inn /
  tower / smithy / chapel are ready (`kind` on a house record); swapping them in is the owner's call after he has seen
  them on the page.
- `js/kenney-palette.js` is no longer used by anything that draws (bridges moved to the atlas 2026-11-28); kept because
  `town-draw.js` still re-exports it — remove both once nothing imports them.
- The page's **Street** tab is still the round-1 hand-strung street (it shows what Oathwild's planner does); the
  **Village** tab is the kit's own planner. Oathwild's towns keep their own planner (`js/world/town.js`) and pass each
  house to the kit — they do not use cultures (the owner can ask for one).
- Kenney's wall pieces stay the base shapes (windows, doors, frames). If the owner wants chunkier WoW-style shapes
  (thicker beams, bigger overhangs) the next step is our own wall pieces from data, replacing the `families` lists.
