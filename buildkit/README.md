# Build Kit — snap-together base pieces

**Status** — H2 (2026-12-11, for Farhaul — `docs/haulroad.md` §7.1, `agent/haulroad-checklist.md` H2): built. 18 pieces
on a 4 m grid (3 m storeys) in three looks — **timber, stone, alloy** — on one atlas made by code; the ghost with its
cost and the reason when refused; the support rule; bases saved as compact rows; instanced drawing (one draw per piece
kind × look); colliders the walker stands on and Drive Kit drives on; a far outline; a review page with a free-build
sandbox on a flat pad and on a Realm Kit hillside (phone first, keys + mouse, touch, controller, ☰ menu with Report a
bug). 17 node tests (Tabard's mesh rules 0 faults on all 57 piece looks and the 7 placed things; a jeep up the ramp in Jolt).

**Play** — `http://localhost:8401/buildkit/` on this PC (LAN `http://192.168.1.111:8401/buildkit/`; a controller needs
https: `https://192.168.1.111:8441/buildkit/`). `?scene=hill` builds on a Realm Kit hillside (8 km realm, seed 4242,
`&seed=` another). ☰ → **Build a 2,000-piece test base**.

**Next** — Farhaul H3 (the builder tool in the game, beds, crafting, costs from the bag); H4 (Realm Kit's edit layer:
a foundation flattens the ground under it as a pad and clears the grass, trees and rocks there — today the ground stays
as it is, the foundation reaches down to it, and Biome Kit grass shows through a low foundation's top on the hillside);
gates that open and close; wall lights; a sloped valley roof (inner corner).

**Parked** — free (off-grid) placement of pieces (machines are free-placed in the game, not pieces); collapse physics
(nothing ever falls: a piece that would break the rule can't be placed or taken down); more looks per tier.

## The pieces

| Piece | Slot | Size | Notes |
|---|---|---|---|
| Foundation 0.5 / 1.5 / 3 m | square | 4 × 4, its top on the storey's floor | reaches down to the ground (up to 2 / 3 / 4.5 m below its top); the first one sets the base's grid, turn (15° steps) and floor level |
| Floor | square | 4 × 4 × 0.2 | on walls or beside other floors |
| Wall, half wall, window wall, doorway, wide door | edge | 4 wide × 2.8 (half 1.5) | the wide door's opening is 3.2 × 2.5 m: vehicles drive through |
| Ramp | room above a square | 4 × 12, up one storey | **slope 0.25** (≤ 0.27: Drive Kit climbs it); three squares long, keeps the storey above them clear |
| Stairs | room above a square | 4 × 4, up one storey | twelve 25 cm steps (on foot); keeps a stairwell open above |
| Flat roof, sloped roof, roof corner | square | 4 × 4 | sloped: rises 2 m with a 20 cm eave; the corner is a hip (two falls meeting on the diagonal) |
| Pillar | corner | 0.5 × 0.5 × 2.8 | |
| Fence, gate | edge | 4 m | the gate stands open (walk and drive through) |
| Light post | corner | 2.9 m | a lamp (timber, stone) or a light bar (alloy) that glows |

Where walls (or fences) meet at a corner the kit draws a **joint post** there by itself, so two pieces' faces never
lie on one another (no flicker); a pillar or light post at that corner takes its place. Costs per piece and look are in
`data/pieces.json` (design doc §7.1: foundation 8 planks / 6 stone blocks + 2 stone / 4 steel plate, wall 4 / 4 / 2,
floor and roof 4 / 4 / 2; the rest scaled from those). Goods ids are Farhaul's (`plank`, `stone_block`, `steel_plate`…).

**Looks.** Timber: planks with grain and butt joints, beams, a log crib under the foundations, wooden shingles. Stone:
ashlar blocks, fieldstone plinths and foundations, flagstone floors, slate roofs. Alloy (near-future, sleek): brushed
panels with seams and bolts, gunmetal trim, a cyan light strip along walls, floors, ramps and pillars, ribbed sheet roofs,
concrete under the foundations. The atlas: `tools/atlas.py` (Blender's bundled Python: numpy + Pillow) → `art/atlas.webp`
(4 × 4 cells of 512 px, each a seamless 448 px tile with 32 px wrapped gutters) + `art/atlas.json`; every tile periodic
by construction, painted bevels, no texel under ~36 % of its tile's mean (no black). Glass and light cells.

## The rules (`js/base.js`)

- **Grid.** 4 m squares, 3 m storeys, a base turned in 15° steps. A square's piece fills the square's floor layer
  (foundations, floors, roofs) or the room above it (ramps, stairs); an edge piece fills an edge (the east edge of (i, j)
  IS the west edge of (i + 1, j): one slot); a corner piece a corner. `base.snap(point, piece, turn)` → the row a world
  point aims at.
- **Ground.** A foundation's top is its storey's floor; refused when the ground under it rises above that ("build a
  storey higher"), when it would have to reach down further than it can ("use Foundation 3 m"), on water, or (on the
  hillside, a page rule) where a tree or rock stands. Floors and roofs are refused where the ground is in the way.
- **Support.** Every piece must reach a foundation — or a piece standing on the ground by itself (fence, gate, pillar,
  light post, the foot of a ramp or stairs) — within **4 squares sideways** through pieces that touch (any number of
  storeys up). Steps are the sideways distance in squares between the pieces' middles (a wall is half a square from its
  floor). A piece that would break it can't be placed (`Too far from a foundation (5 squares; 4 at most)`) or taken
  down (`It holds up 3 pieces: take those down first`). Nothing ever falls.
- **Cost.** `check(row, { have })`: `Needs 16 Planks (you have 10)`. Taking down refunds 100 % within 60 s of placing,
  75 % after.
- **Rows.** `base.toJSON()` → `{ v: 1, at, yaw, rows: [[i, j, k, face, piece, tier], …] }`, piece and tier as small
  numbers (`PIECE_CODES`, `TIER_CODES`: append-only). A 2,000-piece base is 31 kB of JSON. `load(rows)` trusts a save
  (no rules) and skips rows it can't read.

```js
import { createBase, loadPieces, fromJSON } from '<playground>/buildkit/js/base.js';
const P = await loadPieces();
const base = createBase({ at: [x, y, z], yaw, pieces: P, ground: { heightAt, waterAt }, blocked: (row, ctx) => reason | null });
base.check(row, { have: id => count })  // { ok, reason, cost, steps }
base.add(row) · base.remove(row) · base.removeCheck(row) · base.snap(point, piece, turn)
base.instances()                        // what to draw: { 'kind|tier': [{ x, y, z, yaw, sy }] }
base.surfaceAt(x, z, feetY, up) · base.push(x, z, feetY, r, h, up)   // the walker
base.driveStatics(x, z, r)              // Drive Kit: [{ key, kind: 'box', at, half, quat }]
```

## Placed things (`js/fixtures.js`, H3 for Farhaul)

Things that stand freely rather than on the grid: **workbench, crate, bed, sawmill, charcoal kiln, smelter, town board**,
in the pieces' look (code shapes on the same atlas: timber tops, brushed panels, gunmetal trim, concrete plinths, cyan
light strips, a warm glow where a fire burns). `fixtureShape(kind)` → `{ mesh, colliders, box }` (every part a box
collider); `FIXTURES` lists each with its size (w along x, d along z, h; front toward −z, standing on y = 0). Drawing:
`createFixtureView({ THREE, scene, look }).set([{ kind, at, yaw }])` (one InstancedMesh per kind, the pieces'
material), `ghost.showFixture(kind, at, yaw, ok)`, `look.geometry(kind, 'fixture')`. Where they may stand (on the
ground or a floor, clear of walls) is the game's rule (Farhaul's sim). Tabard's mesh rules: 0 faults on all 8.
**H8 (2026-12-12, Farhaul):** `vehicle_pad` — a 5.2 × 9.2 m concrete slab 0.1 m high (a 7.4 m truck fits), edge and end
bands, a dashed lane line, tie-down rails, corner lights; low enough to walk and drive over (Farhaul levels the ground
under it with a Realm Kit pad and keeps its colliders out of Drive Kit's statics).
**H10 (2026-12-12, Farhaul):** `stone_works` — a block saw on a concrete plinth (a gantry with a big blade over a sled of
stone, cut blocks stacked beside it), 2.8 × 1.8 m, 2.3 m high; mesh rules 0 faults.

## Drawing (`js/draw.js`)

`createBuildLook({ THREE, renderer })` loads the atlas and makes the one material (Lambert, the atlas cell per part with
its own repeat, `textureGrad` so the wrapped tiles keep their mip level, painted shading in the vertex colour, glow cells
lit by themselves; a foundation body's texture stretches with it). `createBaseView({ THREE, scene, look, base, far })`:
one `InstancedMesh` per piece kind × look per base (`sync()` after a change), and the **far outline** — every piece as
its own coloured block in ONE mesh, shown instead past `far` metres (170 desktop, 110 phone). `createGhost` draws the
piece see-through, green or red.

## Colliders = drawn

`js/shapes.js` builds every piece from closed parts (boxes, polygons extruded — window openings are holes — and the hip
roof's faces). Every drawn box is a collider by itself; the pieces list their slopes (ramp deck and kerbs, stair sides,
roofs) and the roof corner's hip. The test samples every collider's inside (it must be inside something drawn: no
invisible walls) and every drawn corner (it must be within 5 cm of a collider: nothing drawn you can walk through).
The walker uses them through Realm Kit's new **`solids`** hook (`createControls({ solids })`, `view.addSolids(s)`: what
it stands on — floors, foundations, stairs, the ramp, roofs — and what stops it). Drive Kit gets the listed ones as Jolt
statics (`driveStatics`; trims are walker-only; the ramp as a tilted box whose top is the ramp), added and removed with
Drive Kit's new `removeStatic`.

## The review page

`index.html` + `js/page.js` + `css/buildkit.css`. The picker (six groups, their pieces, the three looks, Turn), the card
(the piece, its cost, "Fits" or the reason), the crosshair (the ghost goes where it points; aiming at a piece builds
next to it, or a storey up on a wall), a Tabard traveller (1.8 m) on Realm Kit's walker. Goods: free building, or a
stock to spend (☰). The base is kept on this device per scene.

| | Keys + mouse | Controller | Touch |
|---|---|---|---|
| Place | click · F | RT | **Place** |
| Take down | right click · X | LT | **Take down** |
| Turn the piece | R | X | **Turn** / the picker |
| Piece | Q / E | LB / RB | the picker |
| Group | 1–6 · Z / C | d-pad up / down | the picker |
| Look (material) | T | Y | the picker |
| Walk / look / jump | W A S D (Shift slowly), drag, wheel zooms, Space | sticks, A | stick, drag, **Jump** |
| Menu | Esc | Start | ☰ |

## Numbers (this PC, RTX 3080 Ti)

- 2,000-piece test base (57 two-storey houses in all three looks, fences, gates, lights; built through the rules in
  ~55 ms): 42 draws for the base, 313 k triangles, 9,689 colliders (14 a piece on average, in an 8 m hash).
- **Frame work** (a frame drawn and finished on the GPU, back to back; the screen itself stays at 60 Hz): desktop
  1366 × 860 near 2.2 ms (p95 2.7), far 2.0 ms; **phone tier** (390 × 664, Low, CPU slowed 4×) near 8.9 ms (p95
  11.5), far 7.3 ms. Far away the base is one outline draw.
- Page ready: flat pad 1.5 s (desktop and phone); hillside 21.5 s desktop / 17.3 s phone (the realm's own first visit).
- `check()` is incremental (the new piece's contacts only): 0.1 ms on the 2,000-piece base; taking a piece down
  recomputes the whole support graph: 39 ms.

## Tests and tools

- `node --test buildkit/tests/*.test.mjs` — 17: the base turns in 15° steps and edges have one slot; snap on turned
  bases; support (4 squares allowed, the 5th refused with its reason; removal refused while holding pieces); ground
  support; the ground rules (water, ground over the floor, which foundation reaches); costs and refunds; rows round-trip
  (rows, drawing and colliders identical, codes fixed, a bad row skipped); **colliders = drawn** on every piece × look;
  **the ramp's slope ≤ 0.27** (collider and drawn faces) and a walk up it; the walker on foundations, walls and stairs;
  foundation bodies and joint posts; Drive Kit statics (the ramp's tilted box top = the ramp); every piece in every
  look; **Tabard's mesh rules: 0 faults** (`tests/qa-pieces.mjs`, also runnable by itself); `drive.test.mjs`: a jeep
  drives up the ramp onto a deck of 3 m foundations (Jolt), a wall stops it and once removed it passes.
- `node buildkit/tools/h2-shots.mjs [--only pieces,base,ghost,walk,page,hill]` — the browser look (heavy-job lock):
  `shots/h2/piece-<id>.jpg` (each piece in the three looks beside the traveller), `base2000-{near,far,far-lens}-
  {desktop,phone}.jpg`, `ghost-{green,red}-{desktop,phone}.jpg`, `walk-ramp-top.jpg`, `page-{pad,menu,report}-
  {desktop,phone}.jpg`, `hill-{desktop,phone}.jpg`, `report.json` (checks, numbers, console errors: 0).
- `tools/atlas.py` — the atlas.

## Files

| File | What it does |
|---|---|
| `data/pieces.json` | pieces, slots, sizes, costs per look, groups, goods names, grid numbers |
| `js/geom.js` | closed shapes from code: boxes (turnable), extruded polygons with holes, faces; UVs in metres; needle-free triangulation |
| `js/shapes.js` | every piece × look: parts and colliders; `KINDS`, `CELLS` |
| `js/base.js` | the grid, the rules, rows, instances, colliders, walker queries, Drive Kit statics |
| `js/draw.js` | atlas material, instanced base view + far outline, ghost |
| `js/fixtures.js` | placed things (workbench, crate, bed, sawmill, kiln, smelter, town board, vehicle pad) |
| `js/sample.js` | the 2,000-piece test base |
| `js/page.js`, `index.html`, `css/buildkit.css` | the review page |
| `tools/atlas.py`, `art/atlas.*` | the atlas |
| `tools/h2-shots.mjs` | browser look + numbers |
| `tests/*.test.mjs`, `tests/qa-pieces.mjs` | tests |

## Known

- On the hillside, Biome Kit grass and small plants show through a low foundation's top (and trees are refused rather
  than cleared): the ground under a base is changed in H4 (Realm Kit's edit layer).
- The far outline uses each piece's bounding block: a sloped roof reads as a box from far away.
- Joint posts take the look of the first wall that reaches the corner.

## History

- **2026-12-12 (Claude)** — the lag recorder (`shared/lagmeter.js`) around the page's frame and ☰ → **Send a lag report** (UI Kit `openLagReport`) beside Report a bug; waiting reports now go by themselves (UI Kit reporter).
- **H3 hook (2026-12-12, Claude helper for Farhaul)** — placed things (`js/fixtures.js`), `createFixtureView`,
  `ghost.showFixture`; the mesh rules and a size / collider test cover them (17 node tests).
- **H2 (2026-12-11, Claude helper)** — the kit, the review page, Realm Kit `solids` hook, Drive Kit `removeStatic`.
