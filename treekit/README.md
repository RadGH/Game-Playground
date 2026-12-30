# Tree Kit — Oathwild's trees, built from parts, in one wind

**Status:** **T5 (2026-12-15, tools overhaul):** the Live channel shows only on this PC. prototype, in the game and ready for other games. Round 3 (2026-11-30, owner, with a picture of a painted fantasy forest:
*"this is how trees should look … Fantasy"*): 57 species (fruit trees, bushes, giants, biome trees), every species its own
painted leaf, forked fantasy crowns, pointed conifers, states (sapling … ancient, bare, dead, stump, fallen, log), seasons and
snow, falling leaves and leaf piles, 17 real-world biomes, and a Matrix view of all of it. **Round 4 (2026-11-30): softer
shadows on the crowns** — a crown now shades like one soft ball (bright sunny side and top, darker underneath), no dark
blotches on sunlit tops, shaded leaves stay green (below). **Round 5 (2026-11-30): no more long flat wedges at the foot
of big trees, and the ONE weather** — better rain and storms for the Forest view's Storm now button and for Oathwild:
rain that gusts with the wind, splashes, mist, wet ground, puddles with reflections, drips, wet trees (below).
**2026-12-01: the Biome Kit drives it** — `biomekit/js/weather-scene.js` sets this wind, snow, wetness and the new dry
leaves (`wind.setDry`, drought / heatwave) from one Biome Kit weather state; three new kinds named here too: `windy`,
`heatwave`, `drought` (biomekit README "Weather").
**T1 (2026-12-10): no black, brighter** — every leaf, needle, frond and bark picture goes through one colour pass
(darks are deep hued colours, the whole picture lifted, colour padded into the transparent leaf edges); see "Colours (T1)".
**V2 felling (2026-12-10): trees you can chop down and knock down** — a world-edits list every tree source filters
through (gone at every distance, a matching stump left), chopping by trunk size and wood with the notch choosing the
fall, a vehicle break threshold that grows with the trunk cubed, the hinge fall with leaves and chips, and what lies there;
used by Realm Kit (walk up and chop, drive into trees) and Drive Kit; see "Felling".
**S7 (2026-12-11): perches, krummholz, sheets** — birds perch ON the leaves (`crownPerches`, measured from each built
crown: the tufts reach 5–15 % above a tree's height, so the old 98.5 %-of-height rule sat birds inside them; Realm Kit uses
it), a new species **Krummholz** (the wind-bent tree-line fir; planted at the alpine tree line), conifer tiers now ride on
a leaning trunk, wet ground cover in the Biome Kit (deeper, richer, weighed-down blades with drops), and contact sheets
of all 59 species near + far, desktop + phone (`shots/s7/`); see "S7".
**Play:** http://localhost:8401/treekit/ (dev; on a phone http://192.168.1.111:8401/treekit/) — views One tree · Species ·
Forest in the wind · **Matrix** · **Biomes** · **Felling** (`?mode=fell`). The example of using it in a game: http://localhost:8401/treekit/example.html ·
with the live channel: `node treekit/tools/live.mjs`, then http://localhost:8670/treekit/.
**Next:** the owner looks at the S7 species sheets (`shots/s7/sheet-desktop.jpg`, `sheet-phone.jpg`) and says which trees look right; round 5's storm (Forest in the wind → Storm now, the Rain slider and Rain quality) and the
ancient oaks' feet, round 4's crowns in the game and round 3 (Matrix and Biomes views); says which new trees Oathwild
should plant (orchards by the farms? an elder grove?). The Biome Kit now draws the same weather (Biome Styles' Weather card).
**Parked:** see "Parked / not done" at the bottom.

Owner, 2026-11-26: *"Can our tree physics bend in the wind. Can we have a modular tree system as another experiment so
we can edit and refine trees it would be cool if you could access it realtime and change what we see instead of checking
in later."* (Oathwild `docs/BRAINSTORM-2026-11-26-world.md` rows 4c / 4d / 4e.)

## Use it in another game

One file is the door: **`js/kit.js`**. A game needs an import map with `three` (the playground's `vendor/three`) and
the playground folder beside it (the kit reads `highdef-3d`'s bark and leaf pictures); nothing in the kit imports a game.

```js
import { makeTree, makeForest, createWind, speciesList } from '../../treekit/js/kit.js';   // path from your game

const wind = createWind({ strength: 0.3, gust: 0.5 });            // the ONE wind; every tree bends in it on the GPU
// one tree: species id + seed + height in metres + quality → a THREE.Group standing on its origin
const oak = await makeTree('oak', { seed: 4, height: 21, quality: 'medium', wind });
oak.position.set(10, groundY, -5); scene.add(oak);
// many trees: instanced (one draw per species and look), each tree its own shade of green
const wood = await makeForest([
  { id: 'oak', x: 0, z: 0, h: 21, rot: 1.2 },
  { id: 'spruce', x: 14, z: 6, h: 27 },
  { id: 'autumn_maple', x: -9, z: 12, h: 17 },
], { quality: 'low', wind });                                       // 'high' | 'medium' | 'low' — phones: 'low'
scene.add(wood.group);                                              // wood.stats → { trees, meshes, triangles }
// every frame:
wind.update(dt);
// weather: wind.setFromWeather({ kind: 'storm' }) · a still wind: pass wind: null
```

| Call | What you get |
|---|---|
| `speciesList()` | `[{ id, label, form, height }]` — every tree in `data/species.json` |
| `makeTree(id, { seed, height, quality, wind, shadows, tint, species })` | one tree as plain meshes; `userData` = `{ height, radius, trunkRadius, triangles, dispose() }`. Same seed → same tree. `tint` [r,g,b] shades its leaves |
| `makeTreeLOD(id, { …, distances })` | the same tree at High / Medium / Low in a `THREE.LOD` (default switch at 60 m and 150 m). Same seed at every level, so the outline does not jump |
| `makeForest(list, { quality, wind, shadows, cell, vary, looks })` | `list` = `[{ id, x, z, y?, rot?, h? }]`, instanced. `cell` = block size in metres (0 = one block; a big world uses blocks so each culls on its own), `vary` 0..1 = colour difference between trees (free: per-instance colour), `looks` = seeds per species (default 2, Low 1). → `{ group, stats, dispose() }` |
| `QUALITY` | `high` (detail 0, lit), `medium` (detail 1, lit), `low` (detail 2, cheaper lighting, one look per species) |
| `makeTree(id, { …, state, season })` | round 3: `state` one of `STATES` (sapling, young, mature, ancient, bare, dead, stump, stump_broken, fallen, log); `season` spring / summer / autumn / winter. A stump, log or fallen tree scales by its GROWN tree's height, so `height: 21` gives the stump of a 21 m oak |
| `makeForest(list, { season })` | each list item may carry `state` and `season` (`h` defaults to the species height × `stateHeight(state)`) |
| `makeForest(list, { season: 'winter', bareWinter: true })` | opt-in (2026-12-25, Cairnhollow): deciduous trees that keep a few dead leaves in winter (oak, beech) drop them all, so with `wind.setSnow(v, { now: true })` the snow lies white on the up-facing side of bare limbs and twigs, and evergreens stay green under white-topped needles. Off by default: Oathwild and other users look the same |
| `wind.setSnow(0..1, { now })` | snow on every upward face of every tree (leaves and limbs) — a number, no rebuild; `setFromWeather({ kind: 'snow' })` or `{ snow }` settles it over ~40 s and melts it slower |
| `createFallingLeaves({ wind, sources, count, season })` | leaves tumbling down from crowns and drifting downwind — ONE draw call, all on the graphics card; `treeSource(x, z, groundY, tree)` makes a source; `fall.setSources(list)` as the camera moves |
| `makeLeafPile({ … })` / `makeLeafPiles(list, { season, quality, wind })` | leaf piles (a mound) and leaf litter (`flat: true`, a carpet round a tree's foot), instanced, wearing the trees' snow |
| `planBiome(id, { size, seed, season })` / `biomeList()` | a square planted like a real biome → `{ trees, shrubs, deadwood, piles, season, snow, groundColor }` for `makeForest` + `makeLeafPiles` |
| `configureTufts({ cell })` | before the first tree: the leaf picture's cell size (256 default; 128 on phones uses a quarter of the memory) |
| `configureTufts({ worker: true })` | (Realm Kit lag report #319, opt-in) a new leaf kind is painted, graded and padded in a worker (`js/tuft-worker.js`, OffscreenCanvas, same painters) instead of a 50-160 ms stop; `tuftAtlas().pending` counts kinds still being painted — wait for 0 before baking a picture of a tree |
| `treeTint(x, z, vary)` | the shade `makeForest` gives a tree at x, z — for a game that instances by itself (Oathwild does) |
| `preloadTrees(quality, wind)` | loads the pictures before the first tree (optional) |
| `createWind`, `WIND_PRESETS`, `WEATHER_WIND`, `applyTreeWind`, `WIND_GLSL` | the ONE wind (below) — grass and rain can lean with it |
| `buildStoryTree`, `tuftAtlas`, `treeMaterials`, `storyPlan`, `groupTrees`, `SPECIES`, `gameKinds` | the lower level, for a game that groups its trees its own way |
| `createTreeEdits`, `createFelling`, `createFallFx`, `treeId`, `leafColours`, `treeHp`, `breakEnergy` | (V2) felling: the world-edits list, the chop / vehicle rules, the fall drawn — section "Felling" below |
| `createForestLod({ near, band, sizeCull, farMax })` | (P3 2026-12-06) near / far / unseen trees for a game's OWN instanced forest — section "Forest LOD" below |
| `makeLeafPiles(…).update(cameraPosition, far)` | (P3) the leaf-by-leaf litter pieces (64 m, one draw each) only within `far` metres |

The running example is `example.html` (`js/example.js`, only `kit.js`): three trees, a 200-tree wood round a glade,
High / Medium / Low buttons with the draw calls and triangles. **A new tree for your game** = a new row in
`data/species.json` (copy the nearest one, or change knobs on the page and Save); a game's own sizes/colliders go in a
block like `"oathwild"` (read with `gameKinds('<game>')`, measured by `tools/measure.mjs`).

## Felling (V2, 2026-12-10)

Owner, 2026-12-10: *"I think we should make trees destructible and chop-downable for different games. Cars with enough
mass and acceleration should knock down trees. In game player or npcs might chop down trees, falling, shedding leaves,
and leaving a similar stump. If modifying terrain or something ideally they hide LOD too and not disappear when you get
close."* and *"Tree felling and stuff should be made part of the tree kit."* Research: `docs/vehicle-physics-research.md`
§4. Three files, all through `js/kit.js`; Realm Kit and Drive Kit use them (their READMEs); Larkfield (on hold) can move
its `forest-view.js` memory onto the edits list later.

| File | What it is |
|---|---|
| `js/edits.js` (pure) | **The world-edits list**: what happened to the generated trees. A record per tree, keyed by a **stable id = species + position to 10 cm** (`treeId(x, z, species)` → `'oak@12345_-678'`), matched within 0.5 m and the same species (a small planting change still finds it; a different tree that grows by the old stump is not taken for it). `{ state: 'stump' \| 'stump_broken' \| 'gone', fall (radians, atan2(dx, dz)), lie: 'felled' \| 'log' \| 'none', cause, h, t }`. Every tree source a game has (near meshes, far pictures, colliders, shadows) asks it first, so a felled tree is gone at every distance and never stands up again. `toJSON()` is compact (`[id, state, fall, lie, h, cause, t]` per tree) and round-trips byte for byte — a save, the realm cache, a server message (`merge`). |
| `js/fell.js` (pure) | **The rules**: hit points by trunk thickness and wood (`data/wood.json`: hardness per species), the notch, the vehicle break threshold, the leaf colours, and the hinge fall (`θ'' = 3g/2L·sin θ`, where it touches the ground, bounce and settle). A game's server can run it. |
| `js/fall-fx.js` (three.js) | **The fall drawn**: the tree's OWN meshes and materials (so no new shader program; triangles below the stump cut dropped), tipping on a hinge at the cut onto the game's ground function, bouncing and settling; leaves shaken loose while it falls and a burst where it lands, in the species' leaf colours (one instanced draw for every leaf; each lives until it has fluttered down and lain a few seconds); wood chips at each hit (one draw); a shake for the hit tree; then the crown thins away and the game swaps in what lies there — or, with `lie: 'none'`, the trunk sinks out of sight. |
| `js/fell-view.js` | The page's **Felling** view (below). |
| `data/wood.json` | `hardness` per species (oak 1.3, beech 1.2, birch 0.85, pine 0.65, willow 0.55, baobab 0.35 …), `breakK` (J to snap a 1 m trunk at hardness 1), `hpPerD2`, `maxHp`, where the trunk is measured. |
| `buildStoryTree(id, { state: 'felled' })` | A new state: the trunk cut off its stump lying along +x from the cut, limbs broken off short, a cut face at the foot (no torn-up roots). `t.cut` on a living tree = `{ cut, broken }`, the stump's cut heights in its own units; `t.lie` on a lying piece = the way it was built lying. |

```js
import { createTreeEdits, createFelling, createFallFx, leafColours, treeId } from '<playground>/treekit/js/kit.js';
const edits = createTreeEdits(savedJson);                 // the save; edits.on(ev => …) when it changes (ev.tiles(128))
const felling = createFelling({
  edits, lie: 'felled',                                   // or { chop: 'log', vehicle: 'felled' }; saplings and bushes leave nothing lying
  find: id => myTrees.get(id) ?? null,                    // { id, species, x, y, z, h, state? } — what stands there
  onHit: ({ tree, from, creak }) => { fx.chips({ at, toward }); fx.shake(a => tilt(tree, a)); },
  onFell: ({ tree, rec, fallDir, push }) => fx.fall({ id: rec.id, parts, scale, x, y, z, turn, cut: t.cut.cut, h, fallDir, push, lie: rec.lie, leaves: leafColours(tree.species), onSettle: showLyingPiece }),
});
felling.chop(treeId(x, z, 'oak'), { power: 1, from: [px, pz] });   // → { hp, max, felled, fallDir, hits }
felling.impact(id, { mass: 1250, speed: 9, dir: [dx, dz] });     // → { broken, fallDir, energyLeft, energy, needed }
const fx = createFallFx({ THREE, scene, groundAt: (x, z) => h, quality });   fx.update(dt) every frame; await fx.warm(renderer, camera)
```

**Chopping.** Hit points = `hpPerD2 × d² × hardness` (d = trunk diameter; one ordinary swing = power 1; at least 1, at most
80): a sapling goes in 1, a 19 m birch in 7, a 25 m pine ~5, a 20 m oak ~24. The hits that take the first half of the hit
points cut the **notch** on the side they come from; the rest is the **back cut**. Back cut from the far side (more than
90° round) → the tree falls toward the notch (you choose its direction, as in real felling). Every hit from one side →
no back cut, it falls away from you (game-friendly: a player who just keeps swinging is never under it). A small steady
lean per tree (±7°) keeps felled trees off exact lines. `onHit` gets `creak` once, at 80 %, with a bigger shake. Chop
progress saves too (`felling.toJSON()` / `load`).

**Vehicles.** A trunk snaps when the vehicle's `½·m·v²` (v toward the trunk) is more than `breakK × hardness × d³`
(`breakK` 1.2 MJ): bending strength grows with the trunk's diameter cubed, so a sapling snaps at ~12 km/h, a young pine
(14 m) at ~30 km/h, a grown pine (25 m) at ~70 km/h and a grown birch at ~80 km/h, but a 20 m oak never at jeep speeds
(it needs ~1.9 MJ: the jeep would need 200 km/h).
Breaking costs that energy; `energyLeft` carries the vehicle on (Drive Kit turns it into the new speed). Vehicles leave a
splintered `stump_broken` and the trunk lying where it fell, along the vehicle's path; bushes are flattened to nothing.

**The fall.** A 20 m tree takes ~5.5 s from a nudge (slow then fast), a 6 m one ~3 s; a car's hit starts it swinging
(~2 s). It lands where the trunk first touches the ground along its line (an uphill slope stops it early), bounces a
fifth back once or twice and settles; the crown thins away over 1.4 s; the lying piece takes its place along the fall
from the stump's edge. One fall at a time per `maxFalls` (default 3; the oldest jumps to its end).

**The Felling view** (`?mode=fell&tree=oak&size=grown`): any species at Sapling / Young / Grown / Ancient (Realm Kit's
sizes), Swing from Front / Back / Left / Right, Leaves behind Trunk + limbs / Log / Nothing, **Chop** (one swing, the
person steps to that side), **Fell it** (the notch from the side picked, the back cut from the far side: it falls toward the picked
side), **Plant again**; the hit-point bar and facts (trunk across, hardness, swings left, what is left there,
leaves in the air, the fall's cost a frame). **Car impact**: Vehicle Kit's jeep from 34 m at a chosen speed (5–110 km/h)
and weight (600–6,000 kg) into the trunk — snapped (and the speed after) or stopped dead, with the energy needed vs
the jeep's. `window.__tk.fell` drives it for tests.

**Numbers (this PC, RTX 3080 Ti).** Review page, desktop and phone-sized: frames through a whole fall 16.7 ms median /
16.7 p95 / 16.8–33 worst (one frame at most); starting a fall 0.3–0.5 ms; the effects ~0.1–0.2 ms a frame (≤ 560 leaves,
96 chips). In Realm Kit: see its README "Felling".

**Not done:** canopy paint (the ground's painted forest past ~2 km) does not change for one tree — a game that clears a
whole stand writes a cleared-area mask (research §4); a fully physical fall (a Jolt body on a hinge that can land on cars
and other trees); a falling tree hurting what it lands on (the game can read `fx.along(f, s)` for the trunk's line);
stumps and logs that can themselves be cleared (Larkfield's stump rule) — a game calls `edits.set({ …, state: 'gone',
lie: 'none' })`.

## Forest LOD (P3 2026-12-06, Oathwild Medium on a GTX 1070)

`js/forest-lod.js`. A game that instances its trees per block, species and look (Oathwild's `render/trees.js`) used to
draw EVERY tree of a block whenever any part of the block was on screen or in the sun's shadow box — at full detail, in
the shadow map too. `createForestLod()` sorts the trees every few frames (after a 2 m move, a 3° turn or 0.5 s):

| Sort | What happens |
|---|---|
| near | in view (a frustum ~15° wider than the camera's, so a quick turn shows no gap) within `near` m (± `band`, so a tree on the line does not flip): the detailed meshes, which keep their shadow |
| caster | out of view but in the sun's shadow box AND its shadow on the ground (foot → where its top's shadow lands, along the light) reaches the view: the near meshes too (`options.shadowInView`) |
| far | in view past `near`: the far meshes — the same tree one detail level lower (same plan and seed, so the outline holds), no shadow (the box ends long before) |
| unseen | the rest, and anything past `sizeCull` × its height (a 3 m bush to 90 m at 30; a 25 m oak to the view's end) or `farMax` |

```js
import { createForestLod } from '../../treekit/js/kit.js';
const lod = createForestLod({ near: 55, band: 6, sizeCull: 30 });
lod.add({ items: [{ x, cy, z, r, h, matrix, color }], near: [bark, leaf, tuft], far: [bark2, leaf2, tuft2] });  // per block
// every frame (it decides itself when to sort; only changed blocks are uploaded):
lod.update({ camera, shadowCamera: sun.shadow.camera, shadowBox: sun.shadow.camera.right, far: camera.far, dt });
// lod.stats → { near, far, gone, changed, sorts, ms } · lod.options (live: near, band, sizeCull, farMax, off, shadowInView)
```

Meshes need room for every item; the far ones should start empty (`count = 0`) and share the near ones' materials, so no
new shader is built mid-game. `options.off = true` draws every tree near (the pre-P3 look, for side-by-side pictures).
Blocks can be big (Oathwild: 1 km on every tier): a block wholly out of view and out of the shadow box is skipped without
a per-tree test, and fewer blocks are fewer draw calls (~2.5 µs of GPU time each on this PC's timer). Test:
`tests/forest-lod.test.mjs` (the band, near / far / unseen, a caster whose shadow falls into view and one whose does not,
sizeCull, sorting only after a move). Oathwild's numbers: its README "Lighter forests".

## One copy, three users

The tree builder used to live inside Oathwild (`js/client/render/story-trees.js` + `story-trees-data.js` + `tufts.js`,
itself copied from Thousandvale). It now lives here; Oathwild imports it by path, like housekit and proctown:

| File | What it does |
|---|---|
| `data/species.json` | **The data.** Every tree as parts: `size`, `trunk`, `roots`, `branches`, `crown`, `leaves`, `bark`, `wind`; the detail levels (`detail`); and Oathwild's tree kinds (`oathwild.trees` / `.understory`: which tree, how tall in metres, and the MEASURED trunk and crown). |
| `js/species.js` | Pure. Loads the file (fetch in a browser, the file system in node), the knob list (`KNOBS`: path, label, range, step), `getKnob` / `setKnob` (clamped, rounded), `rowOf(species)` = the flat row the builder reads, `gameKinds('oathwild')`, `formatSpecies` (one line per part, so a saved change is a one-line diff). |
| `js/build.js` | three.js. A tree is PLANNED from its seed (trunk path, roots, limbs, round leaf clumps), then drawn at a detail level: `buildStoryTree(id, { seed, lod, tufts, species })` → `{ bark, foliage, tufts, height, radius, plan, sway, tris }`. |
| `js/tufts.js` | The fluffy leaf tufts (camera-facing quads per clump, painted big-leaf / needle pictures, the see-through fade near the camera, backlit leaves; round 4: shadow looked up toward the sun, soft leaf shadow + fill `softLeafShadow`, canopy-wide normals). |
| `js/materials.js` | `treeMaterials({ cheap, wind })` → bark, leaf cards, tufts and their shadow materials, all bending in `wind`. `mats.barkFor(t.barkPicture)` = the ONE shared bark material of a picture (made on first use). |
| `js/wind.js` | **The ONE wind** (below). |
| `data/leaves.json`, `js/leafpaint.js` | (round 3) **every leaf picture, painted at load** — nothing downloaded, nothing to license. Tuft kinds (oak lobes, beech, birch teeth, maple stars, willow blades, poplar hearts, apple / pear / cherry / orange / lemon / plum / olive with their fruit, pink and white blossom, four autumn sets, pine / spruce / fir / cedar / juniper needles, a conifer spire, rose, lilac, hydrangea, gorse, elderflower, holly, boxwood, heather, rhododendron, acacia, bamboo, dry scrub, berries, 3D fruit) and card kinds (palm frond, fern frond, fan-palm leaf, dead frond, willow curtain, single leaves, glow spots) |
| `js/cards.js` | (round 3) the card picture: fronds, fan leaves, willow curtains, single leaves (before: highdef-3d's coconut frond for every palm and fern) |
| `js/states.js` | (round 3, pure) `STATES`, `SEASONS`, `stateSpecies` (how a sapling / ancient tree is reshaped), `seasonLeaves` (which picture, colour and how many leaves a season leaves; evergreens keep theirs), `stateHeight` |
| `js/effects.js` | (round 3) falling leaves and leaf piles |
| `js/biome.js`, `data/biomes.json`, `docs/research-biomes.md` | (round 3) 17 biomes from real ones (sources in the research file): species mix, ages, giants, density, grouping (random, clumps, orchard grid, even desert spacing, even-aged taiga patches), bushes, fallen trees, stumps, leaf piles, ground colour |
| `js/measure.js` | Measures a game's tree kinds from the drawn tree: trunk radius 1 m above the ground, canopy radius. |
| `js/kit.js` | **The door for every game** (above): `makeTree`, `makeTreeLOD`, `makeForest`, `QUALITY`, `speciesList`, the wind. Oathwild's `render/trees.js` and `render/wind.js` import through it. |
| `js/plant.js` | `plantTrees(list, { lod, wind, cell, vary })` — many trees, instanced (the page's gallery and forest, `makeForest`); `groupTrees`, `treeTint`. |
| `example.html`, `js/example.js`, `css/example.css` | The example of a game using `kit.js`. |
| `tools/perf.mjs` | Triangles per tree at each quality and the draw calls of a 200-tree wood (README "Numbers"). |
| `js/page.js`, `js/live-client.js`, `index.html`, `css/treekit.css` | The page. |
| `tools/live.mjs` | The live channel (port 8670). |
| `tools/tree-edit.mjs` | The command line. |
| `tools/measure.mjs` | Re-measure the game sizes after a hand edit (`--check` only checks). |

Oathwild's side: `js/client/render/story-trees.js`, `story-trees-data.js` and `tufts.js` only forward here (old imports
keep working); `render/trees.js` instances the trees with `treeMaterials`; `js/world/scatter.js` takes `TREE_SPECIES` /
`UNDERSTORY_SPECIES` from `gameKinds('oathwild')` — **so the server's colliders come from the same file the browser
draws from** (lessons rule 22). `render/wind.js` is the game's one wind.

When the builder moved, every tree the game draws came out byte-for-byte the same (all 20 species × 3 detail levels ×
2 seeds with tufts — the geometry was hashed before and after). The only change the game sees is the trunk and crown
sizes, now MEASURED instead of hand-typed (they were within about 10 %): oak-a trunk 0.95 → 0.89 m, willow 0.95 → 0.84,
pines 0.6 → 0.65, giant spruce 1.3 → 1.13, the dead tree's crown 1.5 → 4.24 m (its bare limbs reach that far); 5 of
1841 scattered trees moved or went. One look change: a pine's trunk used to poke up bare above its flat top tiers — needle
tufts now run up the rest of it.

## The parts (every knob)

`node treekit/tools/tree-edit.mjs knobs oak` prints them with the tree's values. A knob only shows for a tree it
means something to (a pine has no hanging strands; a palm's fronds have their own picture, so no tuft knobs).

| Part | Knobs |
|---|---|
| Size | `size.height` (own units — the game scales a tree to its kind's metres), `size.age` (0.3 young and slender … 1.6 old and stocky; 1 = as designed) |
| Trunk | `radius` at the ground, `topRadius`, `crownStart` (share of the height), `flare` (root flare), `flutes` (bark ridges), `twist` (ridge turns), `lean`, `bend` (S-bend) |
| Roots | `count` (0 = none), `reach` / `thickness` / `rise` (× the trunk radius) — buttresses that leave the trunk and dive into the ground; their own random numbers, so adding roots moves nothing else |
| Branches | `count`, `from` / `to` (where they leave the trunk), `rise` (arch), `thickness` / `tip` (× the trunk) |
| Crown | `radius`, `clumps`, `clumpSize`, `squash` (height / width), `spread` (0 a ball … 1 a broad dome: a lower ring of clumps further out, each with its own limb you see under the crown), `tiers` (conifers), `strands` + `strandLength` (willow), `fronds` + `frondLength` (palm, tree fern) |
| Fork | `branches.forks` (round 3): the trunk splits into this many thick limbs, each ending in its own leaf mass with smaller masses beside it — the fantasy-oak crown with limbs showing between the masses; with forks the old `branches.count` / `to` are hidden |
| Palm / fern | `crown.spears` (young fronds standing up — no flat lid), `crown.deadFronds` (a fan palm's dead skirt), `trunk.stubs` (a tree fern's old frond bases), `leaves.frond` (feather / fern / fan picture) |
| Bush / bamboo | form `bush`: `crown.stems` from the ground into a dome as tall as `size.height`; form `bamboo`: `crown.culms` segmented canes with leaf sprays up the top half |
| Fruit | `fruit.count`, `fruit.size` — fruit you see in 3D (camera-facing pictures hanging on the lower outer side of the clumps), on top of the fruit painted in the leaf picture; gone in spring (blossom: `leaves.blossom`) and winter |
| Seasons | a `seasons` block per species (not a knob): `{ "autumn": { "picture": "autumn_red", "leafiness": 0.85 }, "winter": { "picture": "autumn_brown", "leafiness": 0.06, "bare": true } }`; defaults by leaf family; `evergreen` true/false overrides the form's default |
| Leaves | `picture` (any tuft kind in data/leaves.json; was broadleaf / needle / autumn / blossom tufts — autumn and blossom are painted in their own colours, because a multiplier on green leaves only gives olive), `tint` (three colour multipliers), `vary` (0..1: how different each clump's shade is — lighter, darker, warmer, cooler), `tuftSize` (big leaves: rule 74), `tuftCount` |
| Bark | `picture` (pine / oak / birch / dead — highdef-3d's painted bark surfaces), `tint` (on that picture), `bands` (birch rings) |
| Wind | `stiffness` (0 whippy … 1 heavy: a full gale bends the top 12 % … 1.5 % of the height), `sway` (sways per second: ancient oak 0.28, birch 1.0), `flutter` (leaves) |

Forms: `round` (broadleaf of leaf clumps), `tall` (birch, beech: clumps stacked up the trunk), `weep` (willow curtain),
`tiers` (fir, spruce), `crown` (pine), `snag` (dead), `palm`, `fern`.

## The page

Three views, one scroller on a phone (the glade on top, the parts below), no browser popups or title tooltips:

- **One tree** — pick a species and the game kind to draw it at (oak-a 21 m, oak-b 24 m, …, or its own size), the
  detail level (Near/High · Middle/Medium · Far/Low, exactly the game's three), the seed. Every knob of every part,
  grouped and folded. Facts: drawn height and how many people tall, crown reach, triangles, each game kind's collider.
  **Save for the game** writes `data/species.json` (and re-measures the colliders); **Back to saved** throws the
  edits away. **Notes for Claude**: write a note, *Pin on the tree* and tap the spot — it sits on the tree as a label;
  *Add without a pin* for a general one. Done notes turn green; Claude's replies show under them.
- **Species** — every game kind (or every species) at its game height, side by side, a 1.8 m person beside each (the
  game's own textured body, `avatar-3d/fal/models/final/male.glb`), names and "×N a person" under them.
- **Forest in the wind** — a patch of 100-200 trees (Mixed wood, Oak wood, Pine wood, Birch grove) on a meadow of grass
  tufts, three people in a clearing. Weather (Clear, Cloudy, Rain, Storm, Fog, Snow: the sky, rain streaks that lean
  with the wind, lightning in a storm), named winds (Calm … Storm), sliders for strength, direction, gusts, gust wave
  spacing and speed, and **Storm now**.

The corner shows triangles, draw calls and the frame rate (plus trees, wind and the push where you look in the forest).
Address options: `?mode=one|gallery|forest`, `?tree=<id>`, `?wind=calm|breeze|windy|gale|storm`, `?live=0`.
Tests reach `window.__tk` (`ready`, `state`, `stats()`, `set(path, v)`, `mode(m)`, `wind`).

## Live with Claude (4e)

```
node treekit/tools/live.mjs                       # the channel: http://<LAN IP>:8670/treekit/ (port 8670, plain http)
node treekit/tools/tree-edit.mjs list             # every tree, its shape, the game kinds using it
node treekit/tools/tree-edit.mjs knobs oak        # every knob with oak's values and ranges
node treekit/tools/tree-edit.mjs get oak trunk    # a part (or one knob: get oak trunk.radius)
node treekit/tools/tree-edit.mjs set oak trunk.radius 1.3
node treekit/tools/tree-edit.mjs set oak leaves.tint 0.9 1.2 0.5
node treekit/tools/tree-edit.mjs save             # writes species.json; prints the re-measured colliders
node treekit/tools/tree-edit.mjs revert [oak]
node treekit/tools/tree-edit.mjs status           # on/off, unsaved trees, the last change and who made it, notes
node treekit/tools/tree-edit.mjs notes [--all]    # the owner's notes; done 3 [reply…] · reply 3 … · reopen 3 · note oak …
```

How it works: the server keeps ONE working copy of the species. The page listens on `GET /events` (Server-Sent Events:
one long HTTP answer the server keeps writing lines into — no WebSocket package needed) and sends small POSTs
(`/api/set`, `/api/save`, `/api/revert`, `/api/notes`, `/api/note`). A change from the command line reaches the page in
well under a second (the test measures it), the page redraws that tree, marks the knob "changed by Claude" in purple and
shows a "Claude changed Oak · trunk.radius → 1.3 · 12 s ago" strip over the view. The page's own slider drags go to the
server as the owner's, so `status` shows them to Claude. Unsaved changes survive a server restart
(`data/live-draft.json`, not committed); notes live in `data/notes.json` (committed — they are the review). The server
also serves the playground's files, so the 8670 address is the page with the channel built in; the 8401 page finds the
channel too. An https page cannot reach a plain-http channel, so on https the page says to use the 8670 address. When
the channel is off the page still works on its own copy and says why Save and notes are off; the command line then
reads and writes `species.json` directly (and says so).

## The ONE wind (4c)

`js/wind.js` — the idea is Farhold's `js/wind.js` (everything that moves in the wind asks one object), rebuilt for
shaders. The wind is two uniforms (`uWind` = direction x/z, strength, gustiness; `uWindWave` = gust wave spacing, wave
speed, clock), and every bend is worked out in the vertex shader — **nothing per tree on the processor, and changing
the wind never rebuilds a shader** (rule 29: only numbers change; the game shot counts the shader programs before and
after a storm).

- **Gusts roll across the land:** wave fronts every `waveLength` m (70) moving downwind at `waveSpeed` (11 m/s), their
  line wobbling — you see a gust come through the far wood, then yours. `wind.pushAt(x, z)` is the same sum as the shader.
- **Trunks bend from the base:** the offset grows with (height share)², downwind, by the species' gale bend × the push
  at its root, and sways about that lean at the species' own speed (heavy oaks slowly, birches quickly). The top swings
  on an arc (it drops a little), it does not stretch.
- **Branches swing, leaves flutter:** by each vertex's own weight (`aWind.x`: trunk 0 … leaf tip 1), faster than the trunk.
- **Grass and crops lean the same way** by the same push (`owGrassLean`). Rain asks `wind.rainVelocity()`.
- Each built tree carries `aSway` = (its height, gale bend, sway speed, flutter) on every vertex, so one material serves
  every species.

```js
import { createWind, applyTreeWind, WIND_GLSL } from '…/treekit/js/wind.js';
const wind = createWind({ seed, strength: 0.3, gust: 0.45 });
wind.update(dt);                                   // once a frame
wind.setFromWeather({ kind: 'storm' });            // or { key, wind: 0..1.5, angle, gust } — safe every frame
wind.hold({ strength: 1.35 }); wind.hold(null);    // pin it (sliders, tests); the weather cannot move it meanwhile
wind.storm(true); wind.storm(false);               // a storm now / back
wind.dirX, wind.dirZ, wind.strength, wind.gust     // as drawn (Farhold's names: Farhold's rain code reads it as is)
wind.rainVelocity(30)                              // { x, y, z } m/s
applyTreeWind(material, wind)                      // a tree material bends (needs aWind + aSway: js/build.js writes both)
// any other shader: Object.assign(shader.uniforms, wind.uniforms); paste WIND_GLSL after #include <common>;
// then owWindPush(xz) (0 calm … ~1 gale … more in a storm gust) or owGrassLean(xz, k) (an x/z offset for a blade tip)
```

**Dry leaves** (2026-12-01): `uTreeSnow.z` (`wind.setDry(0..1)`) turns green leaves straw-yellow and brown in a
drought or heatwave; only green colours change, so bark stays as it is; snow covers it. Same uniform, no new shader.

**Wet trees** (round 5): `uTreeSnow.y` is the wetness — the ONE weather (`js/weather-fx.js`) writes it each frame (or
`wind.setWet(v)`); bark and leaves darken a little and get shinier (lower roughness) while wet, drying with the ground.
No new uniform, no new shader.

Kinds the weather may name: `clear` 0.22, `cloudy` 0.38, `fog` 0.08, `rain` 0.6, `snow` 0.45, `storm` 1.35, and since
2026-12-01 `windy` 0.95, `heatwave` 0.1, `drought` 0.3 (the Biome Kit's `data/weather.json` holds the same numbers — its test checks they agree) (strength;
gusts 0.15-0.95). In Oathwild: `js/client/render/wind.js` exports the game's one `wind` (world.js updates it; trees,
tufts, grass and crop sheaves read it; `window.__owWind` for tests; `?wind=storm` holds a named wind), and the weather
view should be handed it (`createWeatherView(view, { wind })` or `weatherView.setWind(wind)`) — it then calls
`setFromWeather` and its rain leans with it.

## Colours (T1, 2026-12-10)

Owner, a painter: *"I personally feel like our trees are too dark. Not just dark, but they literally use black in the
textures which as an artist and painter myself is a no-go. Black is bad. Dark colors should still be colors... I also
think brighter trees will simply look prettier."*

- **One repeatable pass** (`js/grade.js`, pure, Node-tested) instead of retouching each painter: a **value floor** (no
  texel's brightest channel under 0.24 for leaves, 0.2 bark, 0.22 birch, 0.2 dead wood), a **lift** (darks raised most,
  lights barely), and **shadows that take a hue**: the darker a texel, the more it turns toward the profile's shadow hue
  and the more colour it keeps (leaves → blue-green, bark → warm brown / plum, birch lenticels → plum grey, dead wood →
  cool violet brown). Lights keep their own hue, so species still differ (birch pale, autumn red, blossom pink).
  Profiles: `GRADES` in `js/grade.js`; change a number there, every tree follows.
- **Alpha bleed fixed:** `padPixels` copies colour outward 8 px into the transparent texels around each leaf (inside its
  own atlas cell), so mipmaps and filtering average a leaf's edge with leaf colour, not black. A canvas stores colour
  premultiplied (anything in a fully transparent texel is lost), so `js/graded.js` keeps the painting on its canvas and
  draws a graded straight-alpha **DataTexture** (flipY, sRGB, mipmapped — a drop-in for the old CanvasTexture).
- **Where:** the tuft atlas (`js/tufts.js`) and card atlas (`js/cards.js`) re-grade each kind's cells as they are
  painted; `js/materials.js` grades copies of highdef-3d's bark pictures (per bark kind) and leaf atlas (highdef-3d's own
  page keeps its originals).
- **Measured in the page** (`node treekit/tests/t1-shots.mjs`; before = the published build, `--base http://localhost:8400
  --tag before`): darkest texel tuft 0.11 → 0.239, cards 0.0 → 0.239; transparent texels touching a leaf that are black:
  tufts 3,711 → 0, cards 5,852 → 266 (leaves touching their cell's edge). Pictures: `test-results/treekit/t1/`.
- **Who sees it:** every game on Tree Kit — Oathwild, Deepmark (Oathwild's trees), the Biome Kit pages and Biome Styles,
  Planet Kit, Realm Kit (its far pictures are baked from these trees at load, so they follow), Splat Town, Fauna Kit
  views, Dungeon Kit outdoors, Fellhost — and **Larkfield** (on hold, its code not touched): its trees through the
  pixel-art pass are brighter and their darkest tones coloured instead of black.

## Tests

- `node --test treekit/tests/` (also in the playground's `npm run test:unit`):
  - `felling.test.mjs` — (V2) ids stable (any tile, any order, float32 positions); edits match within 0.5 m and the same
    species only; edits filter every source (a packed tile planted again in another order stays cut; a game's own list
    gets its stump and lying piece); save → load → save the same bytes, merge; the felled piece lies along +x and the
    stump top meets the living tree's cut; hit points ∝ d² and hardness, break energy ∝ d³ (sapling snaps, young pine
    at 50 km/h not 15, a grown oak never); the notch rule both ways, a creak, chop progress saved; the hinge fall
    (time, rest angle flat / uphill, one hit then settled), leaf colours by season.
  - `cut-faces.test.mjs` — also: a felled trunk's cut foot meets the bark all round.
- `node treekit/tests/fell-shots.mjs` — (V2) the Felling view desktop + phone: a grown oak felled (strip), the jeep
  snapping a sapling (strip) and stopped by a grown oak, frame times, errors → `test-results/treekit/fell/`; copies in
  `shots/fell/`.
  - `grade.test.mjs` — (T1) no texel under the floor for every profile (a whole colour cube, black included); leaf darks
    stay green to blue-green with colour, lights lifted only a little, a red leaf stays red; bark darks warm / plum, birch
    paper pale; transparent texels padded with the leaf colour and never across a cell edge.
  - `species.test.mjs` — every knob of every species changes the built tree (rule 32: an odd value, a different
    geometry); the knob list is complete; setKnob clamps and refuses; the same seed grows the same tree; roots move
    nothing else; the file stays in its tidy form; **colliders = drawn trunks** (the saved sizes are the measured ones,
    within 8 % for every look and detail level, and the mesh's own bark ring 1 m up is at the collider radius);
    Oathwild's scatter reads this file; trees are big with big leaves (rule 74); wind numbers on every vertex.
  - `roots.test.mjs` — (round 5) no stretched or flat triangle at the foot of any tree: every species × state × 3 seeds ×
    3 detail levels, nothing at ground level past the roots, the fluted foot or the crown.
  - `weather.test.mjs` — (round 5) the ONE weather's numbers: wetness, puddles, quality tiers, kinds, lightning, and one copy
    (the page, Oathwild and Farhold all draw it from `js/weather-fx.js`).
  - `wind.test.mjs` — the weather hook, hold, storm and back, gusts rolling 10 m downwind in a second at 10 m/s, the
    uniforms, the material hook keeps what was there and shares the uniform objects.
  - `live.test.mjs` — through the REAL server (rule 35): a knob set from the command line reaches a listening page in
    under a second marked as Claude's; the owner's change shows in `status`; save writes the file and re-measures the
    collider; a pinned note shows in `notes`, `done` turns it done for the page; bad requests get readable reasons.
- `node treekit/tests/t1-shots.mjs [--base …] [--tag before|after]` — (T1) Species + oak / pine / birch on desktop and phone,
  and the painted atlases measured (darkest texel, black at leaf edges) → `test-results/treekit/t1/`.
- `node treekit/tests/look-shots.mjs [--tag …] [--trees oak,pine] [--lods 0,1,2] [--gallery 1] [--atlas 1]` — close-ups of
  each tree (the view only) at each detail level into `shots/` — the before / after pictures of a look change; `--atlas`
  saves the painted tuft picture.
- `node treekit/tests/example-shots.mjs` — the example page (only `kit.js`) on desktop at High / Medium / Low and on a
  phone at Low: zero console errors, draw calls and triangles counted by the browser, nothing wider than the screen.
- `node treekit/tests/page-shots.mjs [--live 0]` — every view on desktop and a 360×640 phone, zero console errors, nothing wider
  than the screen, no `title=` (pictures in `test-results/treekit/`).
- `node treekit/tests/game-shots.mjs [--base …] [--tag …]` — Oathwild in the game: hero beside an oak, a giant, a birch,
  a wood from further off; the same wood calm and in a storm; the shader count before and after the storm.
  - `shadows.test.mjs` — (round 4) the soft leaf shadow and fill go into three.js's own lights chunk (and only the leaves'),
    crown normals face up on top and down underneath, the sun-lookup distance stays in range.
- `node treekit/tests/storm-shots.mjs [tag] [low,medium,high] [desktop,phone] [--uncapped]` — (round 5) the Forest view in a
  soaked storm at each rain quality on the graphics card, frame rates before / during → `test-results/treekit/storm-*.png`.
- `node treekit/tests/shadow-shots.mjs [--tag after] [--trees oak,maple] [--lod 0]` — (round 4) on the real graphics card: oak,
  maple, beech, apple, pine, spruce, willow under a high and a low side sun, the forest view and the example page →
  `shots/round4-<tag>-*.png`. `game-shots.mjs --gpu 1` uses the graphics card too.
  - `forest-lod.test.mjs` — (P3) the near / far / unseen sort (above).
- Oathwild's own tree tests still run on this data (`tests/world/trees.test.mjs`, `tufts.test.mjs`, `textured.test.mjs`).

Run browser checks under `flock /tmp/oathwild-browser.lock` on the VM (one browser at a time).

## Numbers (2026-11-28, `node treekit/tools/perf.mjs`)

**Round 3 (2026-11-30):** High / Medium / Low triangles — oak 1,288 / 488 / 219, ancient oak 2,280 / 838 / 375, spruce 2,170 /
768 / 573, apple 1,432 / 584 / 261, elder oak 2,782 / 1,024 / 473, bushes 360-500 at High. The 200-tree mixed wood below:
High 266k, Medium 107k, Low 56k triangles, the same 30 / 30 / 14 draw calls (Medium and Low stay inside the round-1 budget —
`tests/kit.test.mjs`). Run `node treekit/tools/perf.mjs` for every species.

Triangles per tree (each drawn as bark + tufts; a game instances them, so one draw covers every copy in a block):

| Tree | High | Medium | Low | before round 2 (High / Medium / Low) |
|---|---|---|---|---|
| Oak | 968 | 420 | 141 | 604 / 302 / 131 |
| Ancient oak | 1438 | 626 | 191 | 908 / 460 / 179 |
| Birch | 1144 | 618 | 351 | 1034 / 604 / 363 |
| Pine | 1194 | 482 | 179 | 1886 / 850 / 419 |
| Spruce | 2094 | 734 | 539 | 1990 / 870 / 515 |
| Autumn maple · Gnarled oak · Blossom · Poplar · Cedar | 1072 · 1492 · 1030 · 964 · 1362 | 464 · 656 · 444 · 418 · 550 | 153 · 259 · 145 · 135 · 201 | new |

A 200-tree mixed wood (oak, birch, pine, spruce, beech, autumn maple, a few ancient oaks), one block:

| Quality | Draw calls | with shadows | Triangles | before round 2 (same wood, oak for the maple) |
|---|---|---|---|---|
| High | 30 | 60 | 241,000 | 26 draws, 231,000 |
| Medium | 30 | 60 | 103,000 | 26 draws, 111,000 |
| Low | 14 | 28 | 50,000 | 12 draws, 59,000 |

Draw calls = species × looks × parts (bark, tufts; willow / palm / fern add leaf cards) — the extra 4 / 2 are the
maple, a seventh species in the wood. In 64 m blocks the same wood is 248 / 248 / 162 draws (each block culls on its
own: a big world wants blocks, a glade one block). **Medium and Low cost the same or less than before** (fewer, 6-12 %
bigger tufts per clump on those levels pay for the new spreading skirts); High, the desktop level, got the extra
leaves. The wind adds no draw calls, no triangles and no processor work per tree; per-tree colour is free (per-instance
colour, no extra draw).

**Own bark per species (2026-11-29), measured before / after in one browser session (old files served for "before"):**
the page's forest view (96 trees) 114 draw calls / 435,254 triangles on desktop and 86 / 242,130 on a phone — the same
before and after; no new shader program (Oathwild in its densest wood: 148 / 70 programs both times); 2-3 more
textures (the oak, birch and dead bark pictures, 256 px each). Frame times under the VM's software graphics moved
within their own noise (page forest 1.1 → 1.3 s a frame desktop, 0.53 → 0.70 s phone, 5-12 frames each, other jobs
sharing the machine); a real graphics card binds one more texture per bark draw, nothing else.

## S7 (2026-12-11)

| | |
|---|---|
| **Perches** | `js/perch.js` `crownPerches(tree, { count })` → points in the tree's own units on top of the leaves: each tuft's top (centre + 0.6 × its size), the highest per 1.4 m patch, crests first (higher than every neighbouring patch), filled from the highest patches for a narrow crown (birch, poplar), never under another tuft (no tuft centre within 0.6 m higher), 2 m apart; a leafless tree perches on its trunk top. Realm Kit `trees.perchesNear(x, z, r)` turns and scales them per tree; its wildlife perches crows / owls / parrots / songbirds there. Test `tests/perch.test.mjs`. Before / after: `realmkit/shots/s7/perched-before.jpg`, `perched-after.jpg` (a crow was a head among the leaves; now it stands on the crown). |
| **Krummholz** | `species.json` `krummholz`: a stunted (4.2 m) fir with a strong lean (0.42) and a short bend, four tiers from the ground, stiff in the wind. Planted at the Tree Kit `alpine_treeline` (16 %; fir / spruce / pine / larch / snags a little fewer). The tiers of every conifer now follow the trunk's lean (`tufts.js tierClumps`): a leaning tree keeps its crown on its trunk (upright conifers move by a few centimetres). Biome Kit trunks re-measured (`trunks.json`, `trunk-ages.json`; walnut's missing ages added too). |
| **Contact sheets** | `node treekit/tests/s7-sheets.mjs` → `shots/s7/sheet-desktop.jpg`, `sheet-phone.jpg`: every species, near (Medium, a person for scale) and far (Low detail from ~5 tree-heights). |

## Parked / not done

- S7: cactus / Joshua tree and reeds / cattails still have no species — each needs a new build form (geometry, knob
  coverage in `species.test`, far-card bake in Realm Kit / Planet Kit), more than a polish round; deserts and marshes
  keep their dry scrub and bamboo stand-ins. Krummholz trees lean in random directions (a real tree line leans away from
  the wind: a game could turn them by its wind).

- Round 3: reeds / cattails, cactus / Joshua tree and a krummholz (wind-bent tree-line) form from the biome research have no
  species yet (biomes use bamboo, dry scrub and stunted firs instead); cypress knees and lily pads are not ground details yet.
- The page's orbit camera cannot look UP from under a crown (it keeps the camera above its target); walk under one in the
  Biomes view or in a game.

- **Codex-painted leaf / bark textures**: not needed — the game's own textures are reused (the brief allowed it).
- **Thousandvale** still has its own older copy (`prototypes/thousandvale/js/client/tree-style.js`; the game is on hold).
- The leaf-card fallback (no tufts) is kept for older callers but nothing in Oathwild draws it.

## Round 3 (2026-11-30)

Owner: *"update our Tree Kit to have more realistic tree models, more variations, different states (sapling, fallen, stump,
etc), effects like falling leaves and leaf piles. Also many trees use the same leaf texture … Many trees also have a flat tip
(Spruce, fir, fan palm). … more variety of shrubberies, some bushes with flowers. Tree fern look terrible … Tree leaves wave in
the wind but their trunks do not … research about biomes IRL … a large matrix of results … this is how trees should look …
Fantasy. Varying sizes from small saplings to massive trees … fruit trees especially apple … blossom tree and poplar … look
like made of jello … Spruce … 17k triangles … why so dense"*; then *"there is a gap near the top"* (spruce, fir) and
*"seasonal colors and snow variants with fewer leaves (except evergreens)"*.

- **Why a tree is not 17,000 triangles.** It never was: the spruce is 2,094 at High (now 2,170). The page's corner counted the
  whole scene — the tree, the same tree again for its shadow, the 1.8 m person (about 15,700 on its own) and the ground. The
  corner now shows **This tree** and **Whole scene** separately. A tree is a tube (≈200 triangles), a few limbs (≈40 each)
  and leaf tufts at 2 triangles each, turned to face the camera on the graphics card. Every species is about 2,000 or less at
  High except the giants (ancient oak 2,280, kapok 2,344, redwood 2,712, elder oak ~2,800) — one landmark in a wood.
- **Own leaves:** data/leaves.json + js/leafpaint.js paint 40 tuft kinds and 4 card kinds. The atlas holds only the kinds a
  page uses (a tuft stores which cell it shows; the shader turns that into the atlas position, so the atlas grows without
  touching a built tree) — Oathwild's woods use about ten.
- **Fantasy crowns:** `branches.forks` — oaks, maples, fruit trees, olive, acacia, baobab, kapok, mangrove, elder oak split
  into visible limbs carrying separate leaf masses with gaps between them (the reference picture), roots on old trees. The
  small side masses get fewer tufts at Medium and none at Low, so phones pay what they did.
- **Pointed conifers, no gap:** the trunk ends inside a painted spire on the tip, with overlapping puffs that shrink up the
  leader (tests: "no bare pole above a conifer"). Fan palm: fan leaves, young spears standing up, a dead-frond skirt. Tree
  fern: a dark fibrous fluted trunk with a root mat and old frond stubs near the crown, a shuttlecock of fern fronds, fiddleheads.
- **Wind:** the whole tree sways from its foot (trunk, limbs and crown as one; a slower swing across the wind; a faint
  breathing in still air). Leaves no longer SLIDE in different directions (the jelly look) — each tuft turns a little in
  place; blossom tree and poplar are stiffer and slower.
- **States and seasons:** js/states.js; bare crowns grow twigs from the same plan (a winter oak is a net of branches, keeping a
  few brown leaves); stumps with growth rings, broken stumps with splinters, fallen trees with bare roots torn up at the foot (no earth disc since 2026-12-09), logs.
  Spring = fresh greens and blossom on fruit trees, autumn = each family's own colours (oak copper, birch gold, maple red),
  winter = bare except evergreens. Snow is a shader number (no rebuild).
- **New species (32):** maple, aspen, larch (golden in autumn, bare in winter), redwood, elder oak (fantasy giant), acacia,
  baobab, swamp cypress (knees), Italian cypress, mangrove (stilt roots), kapok (buttresses); apple, pear, cherry, plum,
  peach, orange, lemon, olive; rose bush, lilac, hydrangea, gorse, elderflower, holly, boxwood, heather, rhododendron, juniper
  bush, berry bush, fern clump, bamboo.
- **Effects, biomes, page:** falling leaves, leaf piles and litter; 17 biomes from docs/research-biomes.md; the page's
  Matrix (every group × ages / states / seasons, snow column) and Biomes (from the ground or a city-builder view) views.
- **Free models:** looked at; none used. Everything is generated and painted here, so it bends in the one wind, has three
  detail levels and carries no licence question. (The CC0 nature packs — Quaternius, Kenney — are flat-shaded low-poly, the
  opposite of the painted look asked for.)
- **Oathwild:** gets all of it by path; colliders re-measured (oak-a trunk 0.89 → 0.80 m, oak-b 1.03 → 0.92, ancient oak
  3.4 → 3.08 m); snow from the weather settles on its trees; leaves drift down from the trees near the player (Medium 160,
  High 260, off on Low; one draw call).

## Round 4: shadows (2026-11-30)

Owner: *"for our trees the shadows are a bit too strong and I'm not sure why. There are too many shadows even at the tops
of the trees sometimes and that's not realistic … The shadows seem to be flat images rather than boxes of flat planes that
form spheres like in the [reference] screenshot."*

**Why it happened (two causes, one made worse by a third).**
1. *A tuft looked up its shadow at one point — its middle.* A leaf tuft is a picture turned to face the camera; three.js
   works out "am I in shadow?" from the tuft's centre, before the corners are spread out. So each tuft was either fully lit
   or fully dark: a flat dark picture in a lit crown. That is the "flat images" look.
2. *Each tuft stood in its own shadow.* For the shadow, the same tuft is drawn as a picture facing the SUN, right through
   that same centre, and the tufts of the outer layer overlap it. The lookup point sat exactly on (or just behind) its own
   shadow picture and its neighbours', so tufts on the sunny top shadowed themselves at random — the dark blotches on the
   tops. In Oathwild it was worse: its sun has a smaller "normal bias" (0.05 against the kit page's 0.6, the small push
   off a surface that hides this), so more tops went dark there.
3. *Shade went nearly black.* A shadowed tuft got no sun at all, on top of the darkening already painted into the crown
   (inside and underneath darker) — near-black holes between leaf masses.

Not the cause: the shadow the tree throws on the ground was already made of sun-facing tufts (three.js draws the shadow
pass from the sun's camera, and the tuft shader turns each tuft to whatever camera draws it), so it is round leaf masses
with holes, not flat squares. That part is unchanged.

**What changed** (all in the kit; Oathwild gets it by path, no game file changed):
- `js/tufts.js` `SUN_LOOKUP`: a tuft looks for its shadow about one tuft-size **toward the sun** (`TUFT_SUN_REACH` 1.1).
  It is in shadow only when leaves clearly further out stand between it and the sun: the sunny side of every clump is lit,
  the far side and the inside are not. The sun's direction is read from the shadow matrix itself — no new setting.
- `softLeafShadow` (tufts and the leaf / frond / willow cards in `js/materials.js`): a leaf in shadow keeps 45 % of
  the sun (`LEAF_SHADOW` 0.55) and every leaf gets a little scattered sunlight (`LEAF_FILL` 0.22, more on the sunny side),
  so shade is a darker green, never black. Ground, bark and everything else keep full-strength shadows.
- Crown normals: each tuft's light direction now leans half out of the WHOLE canopy as well as out of its clump
  (`CANOPY_BEND` 0.5), so the crown lights as one soft volume (top and sunny side bright, underside darker) instead of a
  pile of separately lit balls; deep tufts are a little less dark (0.74 → 0.8).
- The wind still bends the shadows (the shadow materials did not change); the page has `__tk.sunAt([x, y, z])` for tests.

**Cost:** nothing you can count — the same draw calls, triangles and shader programs (Oathwild: 147 programs before and
after, calm and storm); a few more sums per tuft corner and per leaf pixel.

**Pictures** (`shots/round4-before-*` / `round4-after-*`, real graphics card): oak, maple, beech, apple, pine, spruce,
willow under a high sun and a low side sun, the forest, the example page, and Oathwild (`round4-*-game-oak-near`,
`-giant-near`, `-wood-edge`, `-wood-far`). Before: black patches across the sunlit tops and between masses; after: the
tops are lit, shade falls on the far side and underneath, crowns read as rounded masses; in the game the wood is a lit
green instead of a near-black ceiling.

## Round 3b (2026-11-30, owner on his phone)

- *"Willow has some grids of tiny leaves"*: with tufts, a willow's curtain is chains of tall leaf tufts hanging from the
  crown's rim (`strandClumps`), not flat strand cards (which read as ladders side-on).
- *"Baobab trunk is not connected to the top evenly"*: forks now leave from the trunk's SIDE at the very top (t 0.9-1),
  at least 62 % as thick as the trunk can share; the baobab is a proper bottle (top radius 1.3 → 0.85).
- *"Gnarled oak … sapling has a few branches with extreme angles"*: every fork and side limb rises at least ~30°;
  saplings have no low skirt limbs.
- Oathwild got the new trees as game kinds (Oathwild README "Trees and foliage"): a `small` flag marks fruit, blossom,
  yew and yard trees (the exception to the 18 m rule), `gameKinds()` passes it on.

## Round 5: the roots bug and the ONE weather (2026-11-30)

Owner, on an iPhone in the Biome Kit's Elder grove: *"This big tree has a very large outstretching triangle in the roots
at the bottom."* And: *"for the tree kit storm now button I'd like to see a better quality reflection system for better
rain effects and better weather, which would be great to get into the existing tools. can we also add water drops to
the ground. windy mist, anything else we can use to make rain look better"*. Rule: improve the existing systems, one copy.

**The roots bug** (`js/build.js` `buryFoot`, `RIDGE_MAX`). A trunk starts 0.4 under the ground, where the root flare
and the flutes are widest. On the ancient age (flutes ×1.5, flare ×1.25) that buried ring became a 4-pointed star 5
trunk-widths across, only half a metre below the first ring above the grass and twisted against it — so the faces
between them lay almost flat and stuck out past the roots as long thin dark wedges (worst on a slope, where the ground
falls away from the tree: the Biome Kit plants on hills). Fix at the source: the last buried ring moves up to where the
old surface met the ground (same width and flutes, so what shows above the grass is unchanged), the rings below copy
it and the deepest drops a trunk-width further (a straight plug that stays hidden on a slope); the bark picture keeps
its place (`arc0`); root tips now dive a fifth of their reach under the ground instead of a flat 0.3 m; flutes are
capped at ±60 % (`RIDGE_MAX`; no grown tree went past it). Stumps get the same foot. Grown trees look the same.
`tests/roots.test.mjs` builds every species × state × 3 seeds × 3 detail levels and checks the bark at
ground level: nothing past the roots (or the fluted foot), no long flat triangle on the ground, nothing past the crown.
The old code fails it 631 times; it passes now. (Small trees and bushes whose whole flare was under the ground never
showed it — the knob test now skips `trunk.flare` for them.)

**The ONE weather.** Where weather lived before: Oathwild drew Farhold's GPU rain (`prototypes/farhold/js/rain.js`,
by path: streaks, splash rings, far sheets, snow, blown leaves) plus its own sky, lightning bolt and flat mirror-disc
puddles (`render/weather.js`); the Tree Kit page drew 2,200 line segments moved on the processor and a hemisphere-light
flicker; the Biome Kit, highdef-3d and World Forge draw no rain (World Forge only decides the weather). Farhold's rain
was the best base, so it moved here and grew:

- `js/weather.js` — the pure side (node-tested): `weatherNumbers(kind, { rain })`, `easeWetness` (soaks in over ~30 s of
  hard rain, a drizzle soaks less, dries over ~3 min), `puddleMask` (+ the same sum in GLSL: puddles fill flat, low
  spots first as it soaks), `WEATHER_QUALITY` / `qualityTier`, `createLightning` with `flashAt` (the sky's double
  flicker) and `bumpAt` (the land lit a moment later, longer).
- `js/weather-fx.js` — the drawing, `createWeather(scene, { quality, wind, heightAt, waterAt, renderer, sun })`: rain
  in a near and a far box leaning with the ONE wind, where the wind's own gust waves pass the rain thickens, brightens
  and leans harder (you see gusts sheet across); splash rings (wider in puddles and on water) and splash crowns; far
  sheets, a nearer rain curtain blowing downwind and swelling in gusts, low ground mist and wind-blown spray in heavy
  rain; drips under wet crowns (still falling after the rain); wet trees (`uTreeSnow.y`); a sheet draped over the ground
  ahead of the camera that darkens it as it soaks (multiplies whatever ground is there), makes it shine, and fills
  puddles rippled by rain rings. Farhold's `createPrecipitation(scene, gfx)` API is kept (Farhold's `rain.js` is now a
  door to this file).
- Quality: **Low** (phones) 2,600 streaks, wet glossy ground and dark puddles with the sun's glint, no splashes,
  veils, mist or reflections; **Medium** + far rain, splashes and crowns, curtains, mist, spray, the sky and clouds in the
  puddles (dark near the horizon where the woods are); **High** more of each and a real mirror: the scene drawn upside
  down at half size at puddle level (oblique clip like three.js's Reflector, a short far plane, shadows not redrawn),
  rippled and softly blurred, the sky where it shows nothing. Everything is made at start and drawn once hidden (High's
  mirror too), so no shader is built when a storm arrives (Oathwild's weather check: 0).
- The page: the weather chips set the kind and its rain; the **Rain** slider (0-100 %) and **Rain quality** (Low /
  Medium / High; phones start on Low; `?rainq=`) under Storm now; the storm darkens the sky, flashes (sky first, the
  land a moment later), and the haze closes in with the rain; the readout shows Rain and Wet ground.
- Oathwild imports it through `kit.js` (`render/weather.js`): its graphics setting maps straight onto the tiers, its own
  sky, bolt, thunder and gloom stay; its Look already darkens the ground in the rain, so the weather's darkening is off
  there; High draws its mirror every other frame (a town is busy).
- Cost (RTX 3080 Ti, frame rate uncapped): Tree Kit forest, desktop — clear about 1.5 ms a frame, storm Medium about
  +0.9 ms, High about +1.4 ms, Low no measurable cost; phone-sized view (390×844 ×2) Low +0.7, High +1.4. Oathwild by
  Larkford in a storm: Low +0.6 ms, Medium +1.3 ms, High +3.5 ms (+9 ms before the mirror went to every other frame).
- Checks: `tests/weather.test.mjs` (wetness, puddles, tiers, kinds, lightning, rain lean, one copy),
  `tests/storm-shots.mjs` (the storm at each quality on desktop and phone, frame rates, the weather's numbers).
- Not done: a lightning bolt drawn in the Tree Kit page's sky (Oathwild's bolt stays in Oathwild); rain on roofs and
  rocks (splashes land on the ground height only); the Biome Kit does not draw the weather yet (it can: `createWeather`
  with its `heightAt`).

## History

- **2026-12-29 (Far Wilds R1, #352 + #367)** — a falling tree is cut cleanly and closed with wood rings (it was an open tube: a hole at the cut); `tests/fall-cut.test.mjs`. Snow on leaves can follow the ground's own whitening curve (`snowMatch`, opt-in).

- **2026-12-27 Lighting round** — on the shared lighting (`shared/lighting.js`): AgX look instead of ACES, the sun shadow's bias from its texel size (`frameSun`, k 3 for leaf cards; was a fixed 0.6 m), **Ambient shade** (GTAO; on when Picture quality is High on a desktop) and **Low mist** in ☰. Frame time 0.4 → 0.5 ms (one tree, desktop). Pictures: `shots/lighting/` (day, fog).
- **2026-12-15** — Tools overhaul T5: the Live channel (pill, Save for the game, Notes for Claude) only on this PC (`liveWanted()`: localhost / the live port / `?live=1`); public visits never see it or log a refused connection (`tests/live-wanted.test.mjs`).
- **2026-12-15** — Tools overhaul T3: the page is on the shared 3D stage (`shared/tool-stage.js`: sky dome, soft environment light, `PCFShadowMap` per lessons rule 95, Reset view, stats pill, Picture quality + Full screen in ☰); the 1.8 m person is a Tabard traveller (baked still, instanced: one draw per material however many stand).
- **2026-12-10** — V2 felling (Realm Kit / Drive Kit helper): `js/edits.js`, `js/fell.js`, `js/fall-fx.js`,
  `data/wood.json`, the `felled` state, the Felling view; 8 + 1 tests; Realm Kit and Drive Kit wired.
- **2026-12-10** — T1 (Realm Kit helper): the colour pass (no black, lifted, hued darks), colour padded into leaf edges,
  graded DataTextures for tufts, cards, bark and the leaf atlas.

- **2026-11-26** — round 1: Oathwild's trees moved here as parts (world-tools 4c / 4d / 4e): the builder, tufts,
  materials, the ONE wind, the review page and the live channel.
- **2026-11-28** — round 2 (owner: *"improve results of the tree kit. I would like to use these for other games too"*).
  Looked at every tree first (`shots/before-*`): oaks were balls on a bare pole, the spruce's top half a bare pole
  with dots, pines and cedars "bubble wrap" (round starburst needle tufts), every crown one flat green, the ancient
  oak's foot a three-pointed star. Changes: spreading skirts with visible limbs (`crown.spread`: oak 0.6, ancient
  oak 0.7); each clump its own shade (`leaves.vary`) and the tufts deep in a clump darker; every tree in a wood its
  own shade (`treeTint`, per-instance colour — Oathwild too); a new needle picture (level boughs with a needle fringe,
  kept level instead of spun); spruce / fir tiers as full cones with a floor on clump size and the trunk ending in the
  top tier; pines as cloud pads, trunk ending inside the top pad; softer bark ridges on few-sided trunks; softer
  birch bands; fuller birches; painted autumn and blossom tufts; five new trees (autumn maple, gnarled oak with roots,
  blossom tree, poplar, cedar); the one-tree view now draws leaves at the size the game does (a scaled plain mesh
  used to shrink its tufts). `js/kit.js` (the door for any game), `example.html`, `tools/perf.mjs`, look- and
  example-shots. Oathwild's colliders re-measured (birch crown 4.7 → 5.2 m, pines' trunks 0.65 → 0.73 / 0.67 m).
- **2026-11-29** — own bark per species (owner decided): `bark.picture` (pine / oak / birch / dead) picks one of
  highdef-3d's painted bark surfaces; birches (and the poplar) wear the birch bark — white with dark marks — oaks,
  willows, maples and shrubs the furrowed oak bark, dead trees the silvered dead wood, pines / firs / spruces / cedars /
  palms / ferns keep pine. One shared material per picture (`mats.barkFor`, made on first use, the same shader program
  and the ONE wind), so a forest's draw calls did not change (each species × look was already its own bark draw); the
  cost is three more 256 px textures. Oak tints were rescaled so each tree keeps its approved average colour on the new
  grain; birch and dead use their picture's own colour. Pictures: `shots/before-bark-*` / `after-bark-*`.
- **2026-11-30** — round 4: softer crown shadows (above).

## Cut faces close (2026-11-30)

Owner: *"Recurring problem with stumps is their top cut doesn't match the bark so it is see through"* … *"Actually the
problem also exists on the sideways logs."* The cut face was a regular polygon at 0.98 × the radius, while the bark rim
it sits on is fluted, twisted and (broken ends) jagged — open slivers between the two let the ground show through.
Now `cutFace(…, { edge })` takes the bark tube's own end ring: the face's rim IS the bark's rim and every growth ring
shrinks that outline inward, wound to face out whichever way the tube runs (stumps, both log ends, the broken end of a
fallen tree). `tests/cut-faces.test.mjs` welds every species' log (all detail levels) and stump (two seeds) and fails
on any open edge at the bark wall near the cut — it fails 2/2 on the old code.

## C2 for Far Wilds (2026-12-28)

New species: `stone_tree` (a pale petrified trunk), `blight_oak` (violet leaves, glowing fungus spots), `blight_snag`, `gloom_willow` (pale lavender), `blight_shrub`; new leaf pictures `blight` and `gloom`. Tests 75/75.
