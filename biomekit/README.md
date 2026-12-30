# Biome Kit — biomes as data: trees, ground, rocks and props

**Status:** **T5 (2026-12-15, tools overhaul):** "Came from" in display words. H12 (2026-12-12, for Farhaul): **resource nodes** — 11 new prop kinds in a new group "Resource nodes" (iron outcrops and stone quarry faces by purity, oil seeps, a spring, Lumite clusters), section "Resource nodes (H12)". Before: prototype, round 2 (2026-11-30): 46 biomes (18 from the Tree Kit — its elder grove is fantasy — 14 merged
**Food rows added 2026-12-16 (Wyrmroad R5):** `apple` (a red apple with its stem and a leaf) and `ham` (a glazed ham on the bone on a board) in `data/food-look.json` — Wyrmroad's road food (bread = `honey_bread`, pie = `apple_pie`); `tests/food.test.mjs` green (81 rows).
from our other generators, 14 new fantasy), 62 prop kinds (28 rocks, 13 plants and fungi, 13 ruins and remains, 8
ground patches), a pure planner, a drawing half, and the region door for the world generator. Round 2 (lead's quality
list): a dense grass field per biome, chiselled chunky rocks, smooth painted mushrooms with gills, crystals with a
glow gradient, a gallery in a real grid with one label at a time. **Weather (2026-12-01):** nine kinds (clear, cloudy, rain,
storm, fog, snow, heatwave, drought, windy) as data, smooth changes, one conditions object that drives the Tree Kit's wind
and weather and this kit's ground, rocks and grass together, and a seeded day-by-day forecast per biome and season with
farm rules (section "Weather"). No game uses it yet; Biome Styles shows it (Weather card).
**Rocks and rivers (K8, 2026-12-04):** every biome has a rock family (10 families, 7 painted stones: grey granite, desert
sandstone, volcanic basalt, black glass, dark slate, weathered limestone, frost-split granite) — the generic shapes
(pebbles, stone, boulder, mossy boulder, slab, outcrop, cluster, split boulder) plus the family's own; painted moss lies on
the tops of rocks in the damp biomes; Oathwild's scattered rocks are these now. Seven river STYLES (bank ground, water
colours for the coming water kit, bank plants and stones, shallows) on the Biome Styles page (River card). Sections
"Rocks" and "Rivers".
**Water scenes (2026-12-08):** the Water Kit's lakes, ponds, seas, rivers and puddles in any biome — on this page
(Biomes → **Water** card) and on Biome Styles (**Water** card, every style): `planWaterScene` / `buildWaterScene`,
section "Water scenes". `?water=lake&wview=shore`.
**Play:** http://localhost:8401/biomekit/ (dev; on a phone http://192.168.1.111:8401/biomekit/) — views Biomes ·
Rocks & props · Rock sets · Region. Rivers: http://localhost:8401/biome-styles/?river=auto (River card).
**Next:** the owner looks at the views and says which biomes, rocks and river styles look right; the shared Water Kit
(K9, `waterkit/`) now draws the water surface from the same style; the Net Kit's rivers take `planRiverBank` for their banks; then the
World Forge / World Build hookup (below). The
farming game: take `forecast` / `weatherAt` / `farmDay` as they are (pure, server-safe) and draw its own 2D weather
from `sceneTargets`.
**Parked:** see "Parked / not done" at the bottom.

Owner, 2026-11-30: *"I would like to create a new Biome Kit with different biomes, random objects that you might find in
that biome besides trees/foliage (rocks especially). We should incorporate biomes we built trees for, and fantasy biomes,
and biomes we already built into other generators. The biome kit would eventually combine with the world generation kit
so that when you generate a map with various biomes, we can plot cities and roads, then add decorations. Please work on
these, trying to get good detailed models avoiding common issues we have been trying to fix. The more biomes and content
supported the better."* And: *"We should continue updating our old systems rather than reinventing them all the time."*
Medieval fantasy for now; Oathwild later becomes more open-world (separate smaller maps).


**Ground cover push points (2026-12-28, Far Wilds F1):** besides the player, up to 8 more bodies part the grass: `cover.setPushes([[x, z, radius, strength], …])` (strength 1 parts it like the player, up to ~2.8 presses it nearly flat; an empty list = none, the old look). Uniforms only (`uGcPushes`, `GC_PUSHES` in `js/groundcover.js`): nothing rebuilds. Far Wilds feeds it the awake monsters near the hero so they show in tall grass (Realm Kit: `view.detail.cover.setPushes`).
## What it is built on (nothing copied)

| Part | From | How |
|---|---|---|
| Trees, bushes, ferns, fallen trees, stumps, logs, leaf piles, the wind, snow on trees | `treekit/` | imported: its `planBiome` plants every biome (a Tree Kit biome id, or our own mix in its format lent to its planner for one call); `makeForest` / `makeLeafPiles` draw them |
| 12 rocks, 3 cliff pieces, 7 ruins and markers, 8 ground patches, the mesh builder, rock noise, lathe / tube / disc | `highdef-3d/js/kit/rocks.js` | imported as they are; its lower level is now exported (§11 of that file, additive only) and the 27 new kinds here are built with it |
| Painted surfaces (grass, forest floor, dirt, sand, snow, ash, mud, gravel, rock, cliff, cobble) | `highdef-3d/js/kit/textures.js` | imported: the ground blends eight of them; rocks wear the rock picture from three sides at once (no stretching) |
| Biome names, colours, climate rules | `worldgen/` (World Forge), `worldbuild/` (World Build), Oathwild's scatter, `universe/` (Star Forge planets), Thousandvale's zones (World Forge keys) | merged into one id per biome (`sources` on each row); `aliases` map every one of their names to ours |

Kenney's CC0 rocks (`assets/kenney/survival`, `fantasy-town`) were looked at and not used: flat-coloured low-poly lumps
(lessons rule 77). Nothing new from outside is used, so `shared/credits.json` is unchanged.

## Use it

One file is the door: **`js/kit.js`**. The planning half (`js/plan.js`) is pure — it runs in node (a server, a world
generator, a test); the drawing half (`js/build.js`) needs three.js and an import map with `three`.

```js
import { planBiome, buildBiome, pickBiome, planRegion } from '../../biomekit/js/kit.js';
import { createWind } from '../../treekit/js/kit.js';

const wind = createWind({ strength: 0.3 });                     // the ONE wind: trees, grass, reeds and flowers lean in it
const groundAt = (x, z) => myTerrain.height(x, z);              // anything: the kit sits everything on it
const plan = planBiome('temperate_deciduous', { size: 140, seed: 4, groundAt, avoid: (x, z) => onRoad(x, z) });
const group = await buildBiome(plan, { quality: 'medium', wind, groundAt, ground: false });   // ground: false = you draw yours
scene.add(group);
// every frame: wind.update(dt)  ·  plan.colliders → your physics (circles at body height, measured from the models)
```

| Call | What you get |
|---|---|
| `biomeList()` / `getBiome(id)` | `[{ id, label, kind, family, about }]` / the full row of `data/biomes.json` |
| `propKinds()` | `[{ id, label, group, solid, fantasy, material }]` — every rock and prop |
| `fromAlias(source, name)` | our biome id for another generator's name: `worldgen`, `worldbuild`, `worldbuildThemes`, `oathwild`, `universe`; `oathwildDecor` maps Oathwild's scatter ids to prop kinds |
| `planBiome(id, { size, seed, groundAt, avoid, keep, density, center, season })` | plain data: `trees`, `shrubs`, `deadwood`, `piles` (Tree Kit items with `y`), `rocks`, `props` (`{ kind, x, y, z, rot, size, scale, look, normal, tone, b, solid }`), `colliders` (`{ x, z, r, h, kind }`), `ground`, `snow`, `mood`, `counts`. Same arguments → same plan |
| `pickBiome({ temperature, moisture, elevation, fantasy, magic, aura, coast, river, volcanic })` | the biome id for a spot (0..1; elevation 0 = the shore, 1 = the highest peak, World Forge's scale; aura −1 good … 1 evil). Fantasy biomes only when `fantasy > 0` and their magic / aura is in range; beach, mangrove, coral shore only with `coast`; riverbank with `river`; ashlands with `volcanic`. `rankBiomes(spot)` lists every score |
| `planRegion({ biomeAt, bounds, seed, groundAt, avoid, density, blend })` | one plan for a whole map: `biomeAt(x, z)` → biome id; each biome present is planted over the region and keeps only its own ground (borders dithered `blend` metres, so they mix); `avoid` keeps roads, towns, rivers clear; one shared collision map. Adds `biomes: [{ id, label, share }]` |
| `groundBlend(biomeAt, x, z, blend)` | the ground's colour and surface weights at a spot, averaged across a border (for a game's own terrain shader) |
| `buildBiome(plan, { quality, wind, groundAt, ground, biomeAt })` | `THREE.Group` (trees per season, leaf piles, instanced props, the painted ground); `userData = { stats, dispose() }` |
| `makeProp(kind, { look, size, quality, tone, snow, moss })` | one prop as a mesh standing on its origin |
| `buildProps(items, { quality, wind })` | the props alone, instanced: one draw per kind × look |
| `makeGround({ size, center, groundAt, biome \| biomeAt })` | the painted, blended ground alone |
| `makeGrass({ size, center, groundAt, biome \| biomeAt, avoid, quality })` | (round 2) a dense grass field — highdef-3d's grass (one instanced mesh, blades nailed to the ground, thick round the camera, thinner further out; High 70 m, Medium 50 m, Low 30 m and a third of the blades) grown from each biome's `grass` (density, how dry, blade height), blended at borders, none where `avoid` says. `buildBiome` adds it with the ground (`grass: false` to leave it out). Every frame: `grass.update(camera.position)` (`group.userData.grass`) and `tickGrass(wind, seconds)` — it leans in the Tree Kit's ONE wind |
| `grassOf(id)` / `grassAt(biomeAt, x, z, blend)` | (round 2, pure) the grass numbers for a game's own grass shader |
| `propGeometry(kind, { look, lod })` / `measureModel(geometry, ref)` | the lower level (the measure tool and the tests) |

**Quality:** `high` / `medium` / `low` pick the detail level of every model (same seed, same outline, fewer faces).
Low also halves the small things nothing collides with (grass, flowers, pebbles, ground patches) — never a solid one
(lessons rule 22b). **Materials:** seven shared ones (rock, glowing rock, ice, prop, glowing prop, plant, soft). A rock's colour
is its `tone` × the painted rock picture × the shading baked in the model; snow and moss settle on the tops of rocks per
biome (`ground.snow`, `ground.moss`) in the shader — no extra models.

## Rules it keeps (docs/lessons-from-games.md)

- **Nothing floats** (rules 22 / 25): an upright thing sits at the lowest ground under its whole footprint (sampled
  about every 1.5 m round it, 12 points at least) and 4 cm lower; a slab, a bed of stones or a ground patch is laid on a
  plane along the slope and lowered until it is nowhere above the ground. Every model's base is sunk below its origin.
  `tests/plan.test.mjs` checks every rock and prop of every biome on hilly ground at 49 points round its footprint.
- **Colliders = drawn** (rule 22): `tools/measure.mjs` builds every look of every kind at all three detail levels and
  fits circles to what is drawn below body height — one circle for a round thing, a chain along a long one (a wall, a
  fallen column, a stone log), separate circles for separate pieces (an arch keeps its way through). Saved in
  `data/props.json` (`looks`); `tests/props.test.mjs` re-measures and fails if anything drawn is outside them or they
  reach far past it. Tree trunks: `data/trunks.json`, measured by the Tree Kit's own `measureTree`.
- **Nothing stands in anything:** solid props keep a ring clear of each other and of tree trunks; `avoid` keeps roads
  and towns clear (tested along a winding road and a town square; the Region view counts what is on them: 0).
- **Textured** (rule 77), **big things big** (giant mushrooms 4-13 m, great crystals 3-10 m, rock needles 6-16 m, a 1.8 m
  person beside them on the page), **no code names** on screen, **no browser tooltips**, **one wind**, **no wash-out**
  (fog only far away; the region map has none).

## Biomes

| Biome | Id | From | What you see |
|---|---|---|---|
| Broadleaf wood | `temperate_deciduous` | Tree Kit | Oak and beech with hollies and ferns beneath, mossy boulders and fallen trunks. |
| Mixed wood | `temperate_mixed` | Tree Kit | Broadleaf and conifer together; cones and roots on the floor, grey boulders. |
| Boreal forest | `boreal_taiga` | Tree Kit | Dark spruce and pine, lichen-crusted boulders left by old ice, cones underfoot. |
| Temperate rainforest | `temperate_rainforest` | Tree Kit | Giant conifers dripping with moss, ferns to the knee, every rock furred green. |
| Mediterranean scrub | `mediterranean` | Tree Kit | Olive, cedar and cypress on pale stony ground, sun-bleached limestone. |
| Savanna | `savanna` | Tree Kit | Tall gold grass, flat-topped acacias, granite boulders sunning themselves. |
| Tropical rainforest | `tropical_rainforest` | Tree Kit | Buttress giants, palms and tree ferns; wet dark rock and bright fungus. |
| Tropical dry forest | `tropical_dry` | Tree Kit | Trees that drop their leaves in the dry season, red earth and termite-pale stones. |
| Desert scrub | `desert_xeric` | Tree Kit | Scattered juniper and thorn on hard sand; cacti, sandstone and bleached bones. |
| Swamp | `swamp_wetland` | Tree Kit | Cypress and willow standing in black mud, reeds and pools, moss on every stone. |
| Mangrove coast | `mangrove_coast` | Tree Kit | Mangroves on their roots in the tidal mud, shells and dark shore rocks. |
| Alpine tree line | `alpine_treeline` | Tree Kit | The last stunted pines and larches before bare rock: scree, slabs and cushion grass. |
| Riverbank | `riparian` | Tree Kit | Willow and poplar along the water: river stones, reeds and wildflowers. |
| Orchard | `orchard` | Tree Kit | Fruit trees in rows on mown grass; a few field stones piled at the edges. |
| Citrus grove | `citrus_grove` | Tree Kit | Orange and lemon trees on warm red earth. |
| Olive grove | `olive_grove` | Tree Kit | Old twisted olives on stony terraces, pale rock showing through. |
| Autumn wood | `autumn_deciduous` | Tree Kit | The broadleaf wood in red and gold, leaf piles round every root. |
| Elder grove | `elder_grove` | Tree Kit (fantasy) | Elder oaks taller than towers over a soft green floor, standing stones and carved rocks among the roots. |
| Meadow | `meadow` | Other generators | Open grass and wildflowers, a lone oak or birch, field stones and the odd boulder. |
| Rolling hills | `hills` | Other generators | Wild grass over rolling ground, rock breaking through on the crests, copses of birch and pine. |
| Shrubland | `shrubland` | Other generators | Low thorny scrub on hard ground, dry grass, broken stone. |
| Heather moor | `moor` | Other generators | Purple heather, peat and cotton grass, grey granite tors and cairns on the tops. |
| Tundra | `tundra` | Other generators | Frozen ground under low moss and lichen, frost-split boulders, a few dwarf birches. |
| Glacier and ice field | `glacier` | Other generators | Snow over blue ice, ice chunks and spikes pushed up by the moving glacier, dark rock showing through. |
| Sand desert | `sand_desert` | Other generators | Rippled dunes, wind-carved sandstone, the white bones of what did not make it. |
| Red rock badlands | `badlands` | Other generators | Banded red pillars and arches, scree fans, cracked dust and dead wood. |
| Fen and marsh | `fen` | Other generators | Open water meadows of reed and sedge, black pools, half-sunk logs and stones. |
| Beach | `beach` | Other generators | Pale sand and shingle, tide-worn rocks with weed, shells and driftwood. |
| Sea cliffs | `sea_cliffs` | Other generators | Wind-cut grass on the cliff tops, outcrops and fallen blocks, gulls' stones. |
| Mountain rock | `mountain_rock` | Other generators | Bare rock: outcrops, needles, slabs and long fans of scree. |
| Snow peaks | `snow_peaks` | Other generators | Snow over broken rock, wind-scoured slabs, drifts against every boulder. |
| Volcanic ashlands | `volcanic_ashlands` | Other generators | Black ash and cinder, basalt columns, lava rock still glowing in its cracks, burnt dead trees. |
| Fey glade | `fey_glade` | Fantasy | A bright clearing in blossom and silver birch, mushroom rings, glowcaps and flowers everywhere, standing stones in a ring. |
| Mushroom forest | `mushroom_forest` | Fantasy | Giant mushrooms taller than houses, glowing caps beneath, damp mossy rocks and very few trees. |
| Crystal fields | `crystal_fields` | Fantasy | Pale stony ground split by great glowing crystals, clusters of smaller ones, nothing much growing. |
| Haunted marsh | `haunted_marsh` | Fantasy | Dead trees in black water, grey reeds, gravestones sinking into the mud and bones in the shallows. |
| Ash plain | `ash_plain` | Fantasy | A grey plain of cold ash where a great fire once burned: charred stumps, bones and dark glass. |
| Blighted wood | `blighted_wood` | Fantasy | A wood gone wrong: bare black trees, thorn brambles choking the floor, sickly glowing fungus. |
| Gloom hills | `gloom_hills` | Fantasy | Grey-violet hills under a low sky: leaning standing stones, cairns of the dead, cracked rock. |
| High sky meadow | `sky_meadow` | Fantasy | A wind-combed meadow high above the clouds: pale grass, white and blue flowers, rune-carved stones, crystal flecks. |
| Desert of ruins | `ruin_desert` | Fantasy | Dunes over a lost city: broken columns and walls, fallen archways, great skulls and sandstone. |
| Coral shore | `tide_shore` | Fantasy | Warm white sand where the sea has left its coral heads, shells, tide-worn rock and pools. |
| Autumn spirit wood | `spirit_wood` | Fantasy | A wood stuck forever in autumn: red maples and gold birch, glowing plants among the leaf piles, carved stones. |
| Bone fields | `bone_fields` | Fantasy | Dry grass over the bones of enormous beasts: ribcages like halls, skulls the size of carts, cairns for the fallen. |
| Stone forest | `petrified_forest` | Fantasy | A forest that turned to stone: grey trunks lying where they fell, stone stumps, pale gravel and crystal seams. |
| Frostwood | `frostwood` | Fantasy | Snow-loaded spruce and dead pines locked in ice, blue ice spikes and frosted crystal among the trunks. |

Each row in `data/biomes.json`: the Tree Kit planting, the ground (surface, second surface, colour, snow, moss), rocks and
props (kind, per hectare, size, group size and spread, a tone), climate ranges (temperature, moisture, elevation, and
magic / aura for fantasy), `relief` (how hilly), `mood` (sky and light) and `sources`. Orchards, groves and the autumn
wood are `pick: false` (placed by hand or by season, never chosen by climate).

## Props (data/props.json)

- **Rocks and stone:** pebbles, stone, boulder, mossy boulder, split boulder, rock shard, flat slab, standing stone, rock
  cluster, cairn, rock with ore seams, crystal cluster (highdef-3d's); basalt columns, lava rock with glowing cracks, ice
  chunk, ice spikes, great crystal, river stones, scree, banded sandstone, rock pillar (hoodoo), black glass shards, shore
  rock with its tide line and barnacles, rock outcrop, rock needle, stone arch, stone log, coral (new).
- **Plants and fungi** (trees, bushes, ferns, heather are the Tree Kit's): mushrooms, giant mushroom (with a skirt and
  warts), giant glowing mushroom, glowcaps, wildflowers, grass, dry grass, reeds and cattails, tall cactus, barrel cactus,
  paddle cactus, glow plant, thorn bramble.
- **Ruins and remains:** great beast's skull, giant ribcage, fallen column, gravestone (new); broken pillar, ruined wall,
  ruined archway, dolmen, carved stone, way stone, skull totem, scattered bones (highdef-3d's); sea shells (new).
- **On the ground** (highdef-3d's): lichen, fallen cones, mushroom ring, surface roots, puddle, snow drift, sand ripples,
  ash and embers.

A new kind: a builder in `js/props/rocks.js` / `plants.js` / `remains.js` (or a highdef-3d one by name), a row in
`data/props.json`, then `node biomekit/tools/measure.mjs`. A builder must give every detail level the same outline
(same random draws; Low drops faces and small details, never a piece you can bump into) — the tests check it.

## Resource nodes (H12, 2026-12-12)

Asked for by Farhaul (docs/haulroad.md §7.4: nodes are modelled, mined by hand or built upon; purity readable at a
glance). Built in code like every kit rock (`js/props/nodes.js`, chiselled `chunkyRock` + the kit's crystal), each purity
its own kind through `builder` + `opts` in `data/props.json` (group `nodes`, `node: true`), measured by
`tools/measure.mjs` like the rest (colliders = drawn). Sized for a person (a 1.8 m settler beside them):

| Kind | Builder | Width · height | Look |
|---|---|---|---|
| `iron_node_impure` / `iron_node` / `iron_node_pure` | `ore_node` | 4.2 · ~1.2 / 6 · ~2.2 / 8.5 · ~3 m | weathered grey stone with rust-red veins (wider and brighter by purity), ore lumps at the foot (2 / 4 / 7); impure small and cracked, pure two big leaning blocks |
| `stone_node` / `stone_node_pure` | `quarry_node` | 6.5 · ~2.6 / 9 · ~3.9 m | a pale quarry face: cut benches (ledges), strata, squared blocks stacked at its foot (4 / 6) |
| `oil_seep_impure` / `oil_seep` / `oil_seep_pure` | `seep_node` (`fluid: oil`) | 4 / 5.5 / 7.5 m · 0.7 m | a dark violet pool (never black) with a sheen, in a low mound of stained earth (it shows over grass), stained stones round the rim, tar domes; `POOL_Y` (0.45 m) = the pool's surface, where a game draws its bubble |
| `spring` | `seep_node` (`fluid: water`) | 4.5 · 1.4 m | clear blue water over pale sand, pale stones and reeds round it |
| `lumite_cluster` / `lumite_cluster_pure` | `lumite_node` (`glowrock`) | 4.5 · ~4.6 / 7 · ~7.8 m | tall mint-teal crystals from a violet-grey base, dark-rooted and bright to the tips (the tips over 1: the glowing material lights them — Dungeon Kit's glow paint idea in daylight), shards round the foot |

Review: **Rocks & props → Resource nodes** (`?mode=gallery&group=nodes`, `&focus=iron_node_pure`). Pictures
`shots/h12/` (`node biomekit/tests/shots.mjs --dir h12 --jobs "gallery-nodes~mode=gallery&group=nodes;…"`), 0 console
errors desktop + phone. Tests: every kind in `tests/props.test.mjs` (builds at every level and seed, grows out of the ground,
not mostly buried, colliders = drawn) — 61/61. `crystal` is exported from `js/props/rocks.js` (the nodes share it);
`POOL_Y` from `js/kit.js`.

## How it plugs into world generation (next)

1. **World Forge / Star Forge** already classify every cell (`worldgen/js/biomes.js classify`): `fromAlias('worldgen',
   key)` turns a cell into our biome, or `pickBiome({ temperature, moisture, elevation, magic, aura, coast, volcanic })`
   reads the same fields directly (a finer pick: 46 biomes instead of 22).
2. **World Build** stages 3 → 6 (regions, places, roads, detail) give `biomeAt` (its region themes:
   `fromAlias('worldbuildThemes', theme)`) and the roads and towns, whose footprints become `avoid(x, z)`.
3. Stream it: call `planRegion` per map tile (`bounds` = the tile, a seed per tile) — same seed, same tile, so a server
   and every client agree; `colliders` go to the server's physics, `buildBiome(…, { ground: false })` to the client over
   the game's own terrain (`groundAt` = the terrain's height function, `groundBlend` for its colours).
4. Oathwild: its scatter decor ids map to our kinds (`aliases.oathwildDecor`) — swapping its flat-colour rocks
   (`kit-props.js`, grandfathered under rule 77) for these is a drop-in once the owner says so.

## Rocks (K8, 2026-12-04)

Owner: *"we need rocks! we should have generic rocks and biome-specific rocks, and some biomes should also have
moss-covered rocks."* All of it is data in **`data/rocks.json`** plus one field per biome.

- **Painted stones** (`stones`): grey granite, desert sandstone, volcanic basalt, black glass (obsidian), dark swamp
  slate, weathered coastal limestone, frost-split granite. Each is a seamless painted picture in `textures/<id>.webp`
  (512 px), worn from three sides at once (no stretching), with a few near-white `tones` for seeded colour variation.
  The picture carries the colour AND brightness (basalt is dark, limestone pale); the model's own painted shading (lit
  tops, dark feet, facets) sits under it. Every stone uses ONE shader program with the plain rock (only its picture
  differs), so a new stone costs no compile.
- **Moss** is a painted moss picture laid from above on the faces that look up: a little moss (0.2) only on the flattest
  tops, full moss (1) well down the sides, its clumps breaking the edge. Snow settles the same way (the shader's
  existing snow). Per rock: `moss` / `snow` 0..1 (per instance — no extra draw call).
- **Families** (`sets`): field rocks (granite), mossy woodland rocks, river stones, desert sandstone (+ pillars, arches,
  needles), sun-bleached limestone, coastal rocks (tide-line shore rocks), snow-capped granite (+ scree, ice), mountain rock
  and scree (+ needles, shards), volcanic basalt and obsidian (+ basalt columns, glowing lava rock, black glass), swamp
  slate. Each maps the **generic shapes** — `pebbles, stone, boulder, mossy, slab, outcrop, cluster, split` — to its own
  prop kinds (a desert boulder is a sandstone rock, a coastal one a shore rock, a swamp one a mossy boulder).
- **Per biome** (`data/biomes.json`): `rockSet` (its family), optional `rockTint` (a colour over the stone: the violet
  gloom hills, the pale sky meadow) and `rockMoss`; `rocks` = how many of each kind per hectare (every biome has at least
  three kinds, at least one generic). The planner gives each rock its `stone`, `moss`, `snow` and a seeded `tone`.
- **Moss coverage:** forest family biomes (broadleaf, mixed, autumn, elder, fey, spirit, mushroom wood) 0.6-1; temperate
  rainforest 1; tropical rainforest 0.9 on slate; swamp / fen 0.7, haunted marsh 0.55; riverbank 0.5; moor / taiga 0.45-0.5;
  dry, snowy and volcanic biomes 0. A mossy boulder is mossy (≥ 0.9) wherever it is.

```js
import { rockFor, rockSetOf, planBiome, buildProps, loadKitTextures } from '<playground>/biomekit/js/kit.js';
rockFor('sand_desert', 'boulder', { x, z })   // → { kind: 'sandstone_rock', stone: 'sandstone', moss: 0, snow: 0, tone }
await loadKitTextures();                       // the painted pictures (before a shader warm-up); placeholders until then
buildProps([{ kind, x, y, z, rot, scale, look, tone, stone, moss, snow }], { quality });   // one draw per kind × look × stone
```

**Phone budget:** rocks stay instanced (one draw per kind × look × stone in a block), three looks per kind at three
detail levels (a game uses fewer looks on Low), moss and snow per instance, one shader program for every stone. The
painted pictures are 10 × 512 px webp (about 240 KB in all).

**Where the pictures come from (follow-up 2026-12-04):** hand-painted by a cheap fal.ai picture model — FLUX.1 [dev]
(US$0.025 a picture), never Patina, never a 3D model — via `tools/fal-textures.mjs` (prompts and per-texture `level` in
`tools/textures.json`; the key is read at run time, never printed; every call logged in `avatar-3d/fal/data/spend.json`,
tag `biomekit-k8-paint`, capped at US$5). FLUX does not paint tileable pictures, so: two or more seeds per surface, the
best one picked (`--pick <id> <variant>`), then `tools/seam-prep.py` rolls it by half (its old edges meet in a cross in
the middle, its new edges already wrap) and `fal-textures.mjs --tile` has FLUX inpainting (US$0.035) repaint only that
cross — so it repeats with no seam and no ghosted double image. `tools/paint-textures.py` then brings each picture to its
`level` (the brightness K8 tuned it to: basalt dark, limestone pale), calms it where FLUX's detail was too busy at rock
size (`contrast` / `blur`: its crack networks read as cobbles, its moss cushions as spots) and shrinks it to 512 px with
wrapped borders; the stones also repeat every 4-4.5 m now (was 2.5-3), so their plates read as rock, not paving. 12
pictures: the 7 stones (black glass now has its own, `stone_obsidian`), moss, and the bank / bed pictures mud, pebbles,
gravel and `bank_sand` (the desert wash's bank). about 440 KB of webp in all. Raw sources in `ref/<id>/` (not committed);
contact sheet `shots/textures/contact.png` (`tools/texture-sheet.py`; before = the old code-painted ones). The code painter in `paint-textures.py`
is still the fallback for an id with no `ref/` picture. Cost: 60 calls, US$1.66 (44 FLUX dev pictures, 16 seam repaints).
Moss took three prompts: FLUX keeps framing moss with stones or painting big round cushions; the kept one is even, small
cushions, calmed.

**Rock shapes:** the chiselled rocks (`js/props/chunky.js`) keep their big planes and hard edges, but the small noisy
facets between them are smoothed (`softenNormals` in `js/props/index.js`: a corner shares the normals of faces within 38°
of its own — "auto smooth"). Same vertices and triangles at every level, so the phone budget does not change; `soften` in
props.json overrides the angle per kind (0 = flat). Crystals, ice, lava rock and scree stay faceted.

Review: **Rock sets** view (`?mode=rocks&set=<family>`), pictures in `shots/rocks/`.

**Oathwild** (`prototypes/oathwild/js/client/render/scatter-rocks.js`): the scatter still places every rock and keeps its
collider; each decor id is a generic shape, region + ground pick a Biome Kit biome (`ROCK_BIOME`: vale woods → broadleaf
wood, wilds woods → mixed wood, marsh → fen, shore → beach, crags → mountain rock, Ashfield → moor / autumn wood /
haunted marsh), `rockFor` does the rest; sized so the drawn outline at body height is the server's collider, sat on the
lowest ground under it, shaders compiled (`renderer.compileAsync`) before the rocks join the world. `?oldrocks=1` shows
the old flat-colour rocks (before / after). Pictures + frame times: `tests/ui/rock-look.mjs` → `shots/rocks/oathwild-*`.
Measured 2026-12-04 (1,587 rocks in 24 blocks, 309 draws on High / 120 on a phone, warm-up 0.5-0.6 s while loading):
median frame desktop 22.3 ms before → 22.0 ms after; phone-sized 16.9 → 16.9 ms (60 fps); 0 shaders built after the world
showed.

## Rivers (K8, 2026-12-04)

Owner: *"Can we also get river styles in the biome kit? Rivers might warrant some other colours, ground texture,
decorations."* **`data/rivers.json`** + **`js/rivers.js`** (pure) + **`js/river-draw.js`** (a preview drawer).

| Style | Water | Bank | Decorations | Shallows |
|---|---|---|---|---|
| Clear mountain stream | clear green-blue, fast, foamy | pebbles (gravel) | river stones and mossy boulders in the water, pebbles, ferns, driftwood | riffles, stepping stones |
| Woodland brook | tea-brown, slow | mud (forest floor) | mossy boulders, ferns, driftwood, reeds, a few lilies | stepping stones |
| Muddy lowland river | brown, murky, slow | wet mud | reeds and cattails in the shallows, lily pads in slack water, driftwood, grass | a ford |
| Swamp channel | brown-green, still, duckweed | black mud | lily pads everywhere, cattails, reeds, mossy boulders, sunk driftwood | a ford |
| Glacial meltwater | milky ice blue, fast, foamy | grey gravel | boulders and river stones, ice blocks, scree | riffles, stepping stones |
| Desert wash | thin green-blue on a wide pale bed | sand | stones, pebbles, bleached driftwood, dry grass | a ford |
| Jungle river | warm green | red-brown mud | lily pads, reeds, ferns, mossy boulders, driftwood | a ford |

Every biome names its style (`biomes`; anything else → muddy lowland). **The water surface is not drawn here** — K9's
water kit reads `riverWater(style)`: `shallow` / `deep` colours (sRGB hex and linear RGB), `murk`, `milk` (glacial rock
flour), `foam`, `flow` (m/s), `ripple`, `scum`. The bank: `texture` (painted: mud, pebbles, gravel, sand), `surface` (the
nearest ground surface for a game's own terrain shader), `color`, `width`, `wet`. New props: **lily pads** (float on the
water), **cattails**, **driftwood**; ferns are the Tree Kit's.

```js
import { carveRiver, planRiverBank, riverWater, riverStyleOf, buildRiverPreview } from '<playground>/biomekit/js/kit.js';
const R = carveRiver(groundAt, path, { width: 9 });          // a small map's river cut in: groundAt, waterAt, near()
const bank = planRiverBank({ biome: 'meadow', path, width: 9, seed, groundAt: R.groundAt, waterAt: R.waterAt });
// bank.items → buildProps; bank.shrubs → the Tree Kit's makeForest; bank.colliders → physics; bank.water → the water drawer
```

Zones across the river: `water` (slack water by the bank, floating), `shallows` (standing in shallow water), `edge` (the
water line ±1 m), `bank` (up to the bank's width). Rocks wear the biome's painted stone. `buildRiverPreview` draws the
bank + bed ribbon (painted, wet and dark at the water line, fading into the land), the decorations and the water, drawn by
the Water Kit (`waterkit/`, K9 2026-12-04: the flat stand-in is gone — flowing ripples, white water round the stones in
the shallows, rain rings; `view.water` answers `waterAt` / `inWater`). Biome Styles' **River** card (`?river=auto|<style>`) shows each one;
with a river the page gets a **River** view (above the water, looking down and along it). Pictures in `shots/rivers/`
(`tests/river-shots.mjs`: River view + overlook on desktop, River view on a phone, every style).

## Water scenes (2026-12-08)

Owner: *"The biome kit and styles pages don't have the new water scenes. Where are those? I want to review them."* The
Water Kit's water was only on `waterkit/` (its own valley); here it drops into any biome, in the style that biome's water
wears (Water Kit `styleFor(kind, biome)`; rivers: this kit's river table), cut into the land with its shore ground and
dressing, the biome's trees and rocks kept off it.

| Scene | What is built | Shore ground / dressing |
|---|---|---|
| River | the river preview (section "Rivers"): carved, bank ribbon, the river style's plants and stones, white water round them | the river style's |
| Pond | a still pond in a hollow (r 9 m, ~1.5 m deep) filled to just under its lowest rim, a low lip round it | the biome's river style (reeds, lily pads, cattails, stones…) |
| Lake | a broad lake (r 26 m, ~4.5 m deep) in a basin in front of the walk-in view | the biome's river style |
| Sea shore | the sea beyond a wavy coast, a 16 m sandy beach sloping into it, the seabed dropping away; the swell rolls in and breaks white | `SEA_SHORE`: sand, driftwood, shells, sand ripples, beach grass, stones in the shallows |
| Rain puddles | a dirt track across the place, nine dips along it holding 8 cm of rain water (the puddle style: a mirror of the sky) | `DIRT_TRACK`: mud fringe, gravel track, stones, pebbles (the dips are ~3 m across and soft so the biome's 1.6-2.4 m ground grid follows them; the puddles read as dark wet patches, sky-bright at a low angle and ringed in rain) |

```js
import { planWaterScene, buildWaterScene, WATER_SCENES } from '<playground>/biomekit/js/kit.js';
const P = planWaterScene('lake', { biome, groundAt, seed });     // pure: P.groundAt (land with the water cut in), P.avoid,
                                                                 // P.bodies (Water Kit bodies), P.views.shore / .over, P.style
const plan = planBiome(biome, { size: 140, seed, groundAt: P.groundAt, avoid: P.avoid });
const group = await buildBiome(plan, { quality, wind, groundAt: P.groundAt, avoid: P.avoid });
const water = await buildWaterScene(P, { quality, wind, seed }); group.add(water.group);
// every frame: water.update(seconds, { rain, wind, sky });  water.water = the Water Kit view (setLook, splash, float…)
```

Cameras per scene: **Shore** (standing on the edge at eye height, looking across) and **Over the water** (above it,
looking down and along). A river's Over the water is the old River view. The shore dressing is `planRiverBank` run along
a line half a "river" inside the shore, on its land side only, so reeds stand in the shallows, lily pads float, rocks sit
on the bank. The shore ground is one ribbon (`js/water-draw.js`) with the bank material the river banks use: wet and
dark at the water line, the bed under the water, a ragged fade into the biome's ground.
**Biome Kit page:** Biomes → **Water** (None · River · Pond · Lake · Sea shore · Rain puddles), Camera: Shore / Over the
water; two people stand on the shore for scale; links to the Water Kit page (same kind and style) and to Biome Styles.
`?mode=biome&biome=<id>&water=<scene>&wview=shore|over`. **Pictures:** `shots/water/` (`node biomekit/tests/water-shots.mjs`:
every scene in four biome + style pairs on desktop, Shore + Over the water; one pair on a phone; each on this page) and
`node biomekit/tests/webkit-load.mjs` (iPhone WebKit: Biome Styles lake, Biome Kit sea, House Kit All bridges, Net Kit kinds).

## Ground cover (K11, 2026-12-05)

Owner (a screenshot of another game, for STYLE only — nothing of it is copied, traced or reused; every card here is our
own painting from a written description): *"The grass is so detailed, not just plain grass but various plants. And the
render distance on the grass is wonderful. In our games it's much too short; it looks like you are running in a circle
of grass only."*

**What grows.** 20 hand-painted plants (`data/groundcover.json` `species`), one atlas
(`textures/groundcover.webp`, 4 × 5 cells of 512 px; `groundcover-half.webp` for Low): short, tall, wispy, seed-head
and dry grass; white, yellow (buttercup), purple (lavender / bellflower), red (poppy), blue (cornflower) and pink
(foxglove) wildflowers; fern; reeds and cattails; heather; desert scrub; frosted grass; clover; cotton grass; marsh
sedge; broad-leaved weeds. Each has a height range, a `reach` (how far out it is still drawn: tall stalks furthest) and
how loose it is in the wind. 17 plant `mixes` (meadow, wild grass, lush, woodland, conifer, wet, dry, scrubland,
desert, moor, alpine, tundra, snow, fey, sky, gloom, default) and every one of the 46 biomes names its mix, tone and
thickness (`biomes`). Cards: `tools/paint-groundcover.mjs` (FLUX [dev] on fal.ai, US$0.025 a picture, two
variants each, logged under `biomekit-k11-groundcover`; total US$1.10) → `--pick` → `tools/groundcover-atlas.py`
(cut from the flat key colour, the painter's dirt mound removed, edges un-blended, colours bled under the clear parts so
small mip levels don't fringe) → the atlas + `data/groundcover-atlas.json` (rect, aspect, average colour, coverage).

**How far, without a circle.** Three layers round the camera (`tiers`), all placed on the graphics card (a slot
lattice that snaps a whole square at a time; a plant's spot, species, height and turn are hashed from its own square,
so walking moves you past the plants):

| Quality | near (every plant) | mid (mid + tall plants) | far (tall plants, big clumps) | slots |
|---|---|---|---|---|
| High | 28 m, every 0.30 m | 80 m, every 0.72 m | 150 m, every 1.6 m | ~96,000 |
| Medium | 24 m, every 0.36 m | 64 m, every 0.80 m | 115 m, every 1.7 m | ~50,000 |
| Low (phones) | 19 m, every 0.50 m | 50 m, every 0.85 m | 85 m, every 1.7 m | ~24,000 |

- each layer fades by **shrinking its plants into the ground** over its outer 75–85 % (no see-through pop, and no line
  where a layer ends), and the layers overlap; plants grow toward their layer's edge (near ×1.35, mid ×1.7, far ×2.2:
  bigger clumps far away) so the view stays covered; `scale` shortens every plant (Oathwild 0.8: loot stays visible);
- the **ground under the cover is painted** in the same plants' average colour with a clump pattern
  (`GC_GROUND_GLSL` → `gcGroundPaint`, more so with distance; the clump detail fades where a pixel covers more than a
  metre, so it never shimmers) — where the last far plant is gone, the ground already reads as grass;
- **colour patches in world space** (`gcPatch`: straw-yellow, fresh green, deep green, light / dark), the same
  function on the plants and the ground; plants also gather in drifts;
- the **ONE wind** (Tree Kit `owGrassLean`), plants bend away from the player (`update(cam, camera, player)`), snow
  buries them and drought straw-yellows them (the wind's `uTreeSnow`); thin stalks keep their shape far away (alpha is
  lifted with the mip level); both faces of a card are lit the same. S7 (2026-12-11): wet (the wind's wetness) turns the
  cover deeper and richer (more colour, never grey), 10 % lower, with drops of water catching the light near the camera.

**Cost.** 8 wedges (one draw each); wedges outside the view are skipped (`update(cam, camera)`), so ~3–4 draws are
drawn; 6 triangles a slot; one atlas; no shadows cast (received on Medium / High); `cover.warm(renderer, camera, scene)`
builds the shader before it shows. Frame times: section "K11 numbers" below.

**The ring check.** `coverageProfile` / `ringCheck` (`js/groundcover-plan.js`) work out, at every metre from the
camera, the card area standing per m² and the share of the view's ground band it hides; a ring is a sudden **drop**.
`tests/groundcover.test.mjs` requires every mix × quality to fall by no more than 4.5 % of its peak in any metre seen from
head height (3 m) and 5.5 % from a rise (9 m, where more ground shows between the plants), and to still have cover at
60 % (40 % from the rise) of the far radius — and checks that the OLD one-circle grass fails the same rule (that is the
ring the owner saw). `tests/groundcover-proof.mjs` does the same on the screen: everything hidden but the plants, each
screen row mapped to the ground distance it looks at, the share of the row that is plant.

```js
import { buildBiome, makeCover, createGroundCover, siteFromGround, coverRows, GC_GROUND_GLSL } from '<playground>/biomekit/js/kit.js';
const group = await buildBiome(plan, { quality, wind, groundAt });   // grows the cover by default (cover: false = old field)
// every frame: group.userData.grass.update(camera.position, camera)   (+ tickGrass(wind, t) as before)
// a game's own ground: createGroundCover({ quality, foliage, wind, rows: coverRows([...mixes]), site: { glsl, uniforms } })
//   where site.glsl defines gcHeight(xz) and gcSite(xz, rnd, out dens, out dry) → row — Oathwild's render/grass.js
```

**Quieter cover, and clearing it later (2026-12-17, Crownmarch):** makeCover({ flowers, seedHeads }) keeps that share (0..1) of each biome's wildflowers and pale seed heads (seed grass, cotton grass) — the other grasses fill the gap, so the ground stays as full; a strategy camera reads units and buildings better over quieter grass (Crownmarch: flowers 0.2, seedHeads 0.25). The answer's clear(x0, z0, x1, z1) stops anything growing in a rectangle laid down after the cover was made (a road, a building lot) — one write into the site's mask, no rebuild.

**Adopted:** Biome Kit page and Biome Styles (`?cover=0` = the old blade field for before / after), Planet Kit's near
chunks (one tier lighter than the chunk: up to four chunks round the camera each grow their own part; a chunk further
than the cover reaches draws none), Oathwild (`render/grass.js` on its splat maps and height grid, its ground painted
under the plants; `?oldgrass=1` = the old tuft circle).

**K11 numbers** (2026-12-05, this PC's RTX 3080 Ti, shared with other helpers; `tests/groundcover-proof.mjs` →
`shots/groundcover/` + `proof.json`; Oathwild: `prototypes/oathwild/tests/ui/grass-look.mjs` → its `shots/groundcover/`).
Time to draw one frame, the graphics card waited for (old blade field / tuft circle → ground cover):

| Where | High | Medium | Low | Phone-sized Low |
|---|---|---|---|---|
| Biome Kit page, meadow from the ground | 6.9 → 5.8 ms | 5.5 → 5.4 | 4.6 → 4.5 | 4.2 → 4.3 |
| Oathwild open meadow at the game camera (world pass) | 10.4 → 11.0 | — | — | 8.1 → 8.5 |
| Oathwild forest edge / wide view | 9.2 → 9.9 / 11.3 → 11.2 | — | — | 5.4 → 5.9 / 8.7 → 8.3 |
| Planet Kit on foot (desktop Medium, into town) | — | 11.5 → 12.8 | — | no cover on Low (as before) |

Draws: +2 to +3 (3–4 of the 8 wedges in view). The ring check on the screen (plants only, from a 9 m rise, fall over
6 m spans as a share of the peak): old field Medium 9.2 %/m (gone by 48 m), Low 12.9 % (gone by 28 m); ground cover
Medium 4.8 % (thins at 66 m), Low 5.1 % (thins at 46 m) — and the ground under it is painted, so nothing ends in a line.
Not measured: a physical phone (the phone-sized page runs on this PC's card) — measure on an iPhone before trusting Low.

**Larkfield (on hold — not touched).** Its steps when it is picked up again: (1) in its 3D ground view, replace its grass
with `createGroundCover` and a site from its own height grid and field mask (`gcSite` returns 0 on tilled soil, paths,
yards and buildings; rows = `coverRows(['meadow', 'lush', 'wet'])` for pasture, garden edges and the pond); (2) call
`gcGroundPaint` in its ground shader with the row colours (`coverColor`) so the valley reads as grass to the hills;
(3) its pixel-art look: draw the cover at Low (half atlas) into the same low-resolution target as the rest, Crisp on;
(4) the weather drives it already through the Tree Kit wind's `uTreeSnow` (snow buries, drought yellows); (5) mowing or
grazing = a mask texture multiplied into `dens`.

## Weather (2026-12-01)

For the coming top-down pixel-art farming game (weather and forecasts) and any 3D scene the kits draw. Two halves:

- **`js/weather.js` — pure** (node, a game server, tests). Numbers in **`data/weather.json`**.
- **`js/weather-scene.js` — three.js**: `createSceneWeather` reads ONE conditions object each frame and drives every part
  of a 3D scene from it.

Why here: weather is per biome and season, and the Biome Kit already knows each biome's climate (`climate` ranges in
`biomes.json`). The Tree Kit keeps its ONE wind (`js/wind.js`) and ONE weather drawing (`js/weather-fx.js`: rain,
splashes, puddles, snowfall) — this kit drives them, it does not copy them. The Tree Kit names the same nine kinds with
the same wind numbers (a test checks they agree).

| Kind | What a player sees | Scene | Farm |
|---|---|---|---|
| Clear | sun, light breeze | full light, sharp shadows | soil dries a little |
| Cloudy | grey sky | light ×0.72, soft shadows, grey sky | — |
| Rain | steady rain | rain leaning with the wind, wet dark ground, puddles, wet trees | **waters every field** (≥ 4 mm) |
| Storm | heavy rain, gusts, lightning | wind 1.35 gusting, light ×0.38, fog closes in, lightning flashes | waters; 15 % chance tall crops are flattened |
| Fog | morning fog, lifts by 11:00 | fog near, far land gone | grows a little slower |
| Snow | snow falls and settles (≤ 2 °C) | white on ground, rocks and tree tops, grass buried | nothing grows; frost |
| Heatwave | scorching, haze | warm gold light, heat haze in the fog, ground parches | soil dries fast — water twice |
| Drought | days without rain (only after ≥ 4 dry days) | yellowed grass and leaves, browned ground, dust blowing | crops wilt unless watered |
| Windy | strong wind, broken cloud | trees and grass bend hard, leaves or dust blow | dries the soil a little |

**The live state** — `createWeatherState({ kind, seconds, rates, baseTempC })`: `.set('storm', { seconds: 8 })` starts a
smooth change from wherever the sky is now (mid-change too — no snap back); `.update(dt)` → conditions. The sky numbers
blend (eased); lightning only once the storm has arrived. The ground changes slowly on its own: **wet** soaks in from the
rain and dries over minutes (the Tree Kit's `easeWetness`), **snowCover** settles in steady snow at ≤ 2 °C and melts
above it (faster in heat), **dryness** builds in a drought or heatwave and heals with rain, **puddles** follow the wetness.
`rates` sets those times in seconds of the scene's clock (a game passes its own, e.g. game minutes).

**One conditions object → every part** — `sceneTargets(conditions)` says what each part does: the wind (strength,
gusts), the trees (`uTreeSnow`: snow, wet, and new `z` = dry leaves), the ground / rocks / props (`BK_WEATHER`: wet,
snow, dry — one uniform shared by every kit material, numbers only, no shader rebuilt), the grass (colours, and how much
shows above the snow), the light (sun and sky-light multipliers on the clear day, fog near / far, how grey the fog goes,
warm or cool sun, shadow strength), the sky (clouds, gloom, sun glow, haze) and the falling things (rain, snow, mist,
dust, lightning). Trees, ground and grass read the SAME wet / snow / dry number, so they always agree.

```js
import { createSceneWeather } from '<playground>/biomekit/js/kit.js';
const wx = createSceneWeather(scene, { wind, sun, hemi, heightAt: groundAt, quality: 'medium' });   // 'low' on phones
wx.setGroup(biomeGroup);          // the built biome: its grass follows the weather
wx.captureBase();                 // after your clear-day light and fog are set (again after a mood change)
wx.set('storm');                  // smooth; wx.set('clear', { seconds: 0 }) = now
// every frame, after the camera moved, before drawing:
const { cond, targets, sky } = wx.update(dt, { camera, viewHeight });   // sky: for your own sky dome
```

**The forecast** — `forecast({ biome, seed, days, startDay, startSeason })` → a year of days, each `{ day, season, kind,
tempC, lowC, highC, rainMm, snowMm, forecast: { kind, sure, right } }`. How it decides:

- each day's chance of each kind = its base × the season's weight (`seasons`) × wet- or dry-liking against the biome's
  moisture × its temperature window against the day's normal temperature (a smooth year from the biome's
  `climate.temperature`, warmest mid-summer) — so a taiga winter snows, the tropics never do, deserts get heatwaves and
  droughts, wet places rain more;
- weather lasts: each kind's `persist` is the chance tomorrow is the same (droughts and heatwaves last, storms pass);
- droughts only start after `needs.dryDays` (4) days without rain;
- **the forecast is usually right**: `forecast.accuracy` per lead day (84 % a day ahead … 55 % a week out). When wrong it
  names a look-alike from the kind's `confusedWith` (rain → cloudy or storm). `sure` is how sure the forecaster
  sounds (a little surer when right, but not a giveaway). `outlook(year, today, 7)` = the week-ahead almanac.
- **Same seed → same weather for the same day number**, whatever `startDay` a call asks for (the chain of days always
  starts at the same place). Neighbouring biomes with the same seed draw the same dice, so their weather lines up.

`weatherAt(year, day + hour / 24)` → `{ from, to, mix }`: a day follows its own `hours` (fog lifts at 11:00, a storm
day is cloudy, then storms from noon, then rains in the evening) and the evening (21:00-03:00) blends into tomorrow.

**Farm rules** — `farmDay(day, { soil, watered })` and `runFarm(year, { soil, wateredOn })`: soil moisture 0..1 carried
day to day (rain adds mm ÷ 20, each day dries it by 0.08 + the kind's parch × 0.22), **rain ≥ 4 mm waters every field**
(snow does not), crops wilt below 0.2 unless watered (growth × 0.4), growth by kind (snow 0, drought 0.5, heatwave 0.7…)
and slower below 4 °C, frost when the night drops below 0 °C, storm / wind damage chances. Each day also gets plain player
notes ("The rain watered the crops.", "A scorching day: water twice…"). All the numbers are in `data/weather.json farm`.

**Pixel art:** Biome Styles' Pixel Art look shows it (Weather card): the flat camera's rain, splashes and puddles are
centred on what it looks at, and drops are at least one picture pixel wide and five long, so rain reads at 340 × 254. A 2D
farming game would draw its own rain sprites and tint from the same `sceneTargets` numbers.

## Files

| File | What it does |
|---|---|
| `data/biomes.json` | the catalogue (46 biomes) and the aliases; `tools/format-biomes.mjs` keeps one field per line |
| `data/props.json` | every prop kind; `looks` measured by `tools/measure.mjs` |
| `data/trunks.json` | every Tree Kit species' drawn trunk radius as a share of its height (measured) |
| `js/kit.js` | the door |
| `js/plan.js` | pure planning: biomes, sitting things on the ground, colliders, pickBiome, planRegion, groundBlend |
| `js/build.js` | three.js: materials, instanced props, the blended ground, buildBiome |
| `js/data.js` | loads the data (fetch in a browser, the file system in node) |
| `js/props/nodes.js` | (H12) resource nodes: iron, stone, oil seep / spring, Lumite — section "Resource nodes (H12)" |
| `js/props/*.js` | the models: `hd.js` (highdef-3d's kit), `rocks.js`, `plants.js`, `remains.js`, `util.js`, `index.js` (one call for every kind + the collider measure) |
| `js/page.js`, `index.html`, `css/biomekit.css` | the review page (`?mode=biome\|gallery\|region`, `&biome=…`, `&group=…`, `&focus=<kind>`, `&lod=0\|1\|2`, `&cam=ground\|above`, `&cover=bare\|moss\|snow`, `&fantasy=0\|1`) |
| `data/weather.json`, `js/weather.js` | weather kinds, seasons, forecast accuracy, farm rules; the pure weather (section "Weather") |
| `js/weather-scene.js` | three.js: `createSceneWeather` — one conditions object drives trees, ground, grass, rocks, light, fog, rain and snow |
| `data/rocks.json`, `textures/`, `tools/paint-textures.py` | painted stones, rock families, the generic shapes; the painted pictures and their painter (section "Rocks") |
| `data/rivers.json`, `js/rivers.js`, `js/river-draw.js`, `js/props/river.js` | river styles, the bank planner + carveRiver, the preview drawer, lily pads / cattails / driftwood (section "Rivers") |
| `js/water-scenes.js`, `js/water-draw.js` | water scenes: the pure planner (river, pond, lake, sea shore, puddles; cameras) and the drawer (section "Water scenes") |
| `tools/fal-textures.mjs`, `tools/seam-prep.py`, `tools/codex-textures.mjs`, `tools/textures.json` | hand-painted pictures from a fal.ai picture model (seams repainted) or Codex |
| `tests/plan.test.mjs`, `tests/props.test.mjs`, `tests/weather.test.mjs`, `tests/rocks.test.mjs` | node tests (`node --test biomekit/tests/*.test.mjs`) |
| `tests/river-shots.mjs` | river style pictures on Biome Styles → `shots/rivers/` |
| `tests/shots.mjs` | screenshots desktop + phone → `shots/` (not committed); `--jobs "name~query;…"` for any view |
| `data/groundcover.json`, `data/groundcover-atlas.json`, `textures/groundcover*.webp` | (K11) ground-cover plants, mixes per biome, distance tiers; the painted atlas and its rects |
| `js/groundcover-plan.js`, `js/groundcover.js` | (K11) the pure half (mixes, tiers, species tables, coverage model + ring check) and the drawing half (createGroundCover, siteFromGround, the ground paint GLSL) |
| `tools/paint-groundcover.mjs`, `tools/groundcover-atlas.py` | (K11) paint the plant cards (fal FLUX, under US$6), cut and pack the atlas |
| `tests/groundcover.test.mjs`, `tests/groundcover-proof.mjs` | (K11) data + budgets + the ring check (node); pictures, frame times and the on-screen ring check → `shots/groundcover/` |

## Round 2 (2026-11-30, the lead's quality list)

1. **Dense ground cover:** every biome has a `grass` row (density, dry, blade height); `makeGrass` grows highdef-3d's grass
   field from it (highdef-3d's `createGrass` gained three optional settings — a ready mask, scene fog, how dry blades may
   turn — its own world is unchanged). Flower patches come in drifts of 5-12; open biomes got many more pebbles and
   stones; a `landmark: true` entry (bone fields' ribcages and skulls, ruin desert's columns and walls, haunted marsh's
   graves, badlands' rock pillars and arch) plants its groups near the middle of the square, where you meet them.
   Biomes where nothing grows (ice, ash, sand) get no field at all. Hilly biomes' ground view looks over the next rise.
2. **Rounded living things:** a kind can ask for smooth shading (`smooth` in props.json) and a seventh material, `soft`
   (a soft painted grain instead of rock cracks; glowing parts light up). Giant mushrooms rebuilt: a curved, bulbous stem
   with a skirt, a 32-segment cap shaded dark rim → light crown with streaks, raised warts sitting on the cap, 44 gill
   fins under it (glowing ones: the underside, gills and warts glow). Cacti: smooth, more ribs, darker at the foot.
   Crystals (cluster and great crystal): a chunky base and six-sided crystals cloudy at the root, clear in the body, bright
   (glowing) at the tip, alternate faces a shade apart. Stone log: twice the segments, grooves of old bark round it.
3. **Gallery:** kinds sorted into size bands (small in front, big behind), each band a grid of equal cells; one label at a
   time (under the mouse, tapped, or picked); the side list is buttons that frame the camera on that kind; the camera
   frames the whole group on open. `?focus=<kind>` opens on one.
4. **Chunky rocks** (`js/props/chunky.js`): highdef-3d's rock core, then chiselled by 8-12 big planes (broad flat faces,
   hard edges) and low ledges; each facet its own shade, painted light (lit tops, dark overhangs), a darker foot, crack
   lines, moss by the face's normal, lichen in patches. Used for stone, boulder, mossy / split boulder, slab, standing
   stone, rock cluster, outcrop (tilted chiselled beds), arch (two legs and a span of chiselled blocks), shore rock,
   sandstone, and the crystals' bases. highdef-3d's pebbles, shards, cairns, ore rocks are still its own.

Before / after pictures of each fix: `shots/before-r2/` (round 1) and `shots/` (now) — not committed.

## Parked / not done

- **Grass blades on dry, almost bare ground** read as thin dark sticks (badlands, desert); those biomes now grow very
  little grass. A per-biome blade colour in highdef-3d's grass (it has one tip / base colour per field) would fix it.
- **The gallery overview is small on a phone** (all 28 rocks in one view); pick one in the list to see it close.
- **Fallen trees and logs have no collider yet**: the Tree Kit picks the direction a fallen trunk lies in inside its
  builder, so the planner only keeps rocks off it (a keep-out circle). Suggestion for the Tree Kit: return that direction
  (or the trunk's two ends) from its plan so a chain of circles can follow it.
- **Our own tree mixes are lent to the Tree Kit's planner** (`plan.js treesFor`: a row added to its biome table and
  removed right after the one call). Cleaner: the Tree Kit's `planBiome` could accept a mix object (a Tree Kit change).
- **Floating sky islands** (the sky meadow is on the ground for now); lakes and tide pools placed BY a biome plan (the
  Water Kit draws them — `styleFor('lake', biome)` — but no biome plan places one yet).
- Weather per biome is in (2026-12-01); **ash fall** (volcanic) and a **heat shimmer** distortion
  (heatwave is warm light + haze only) are not.
- **Fantasy leaf colours** (blighted purple leaves, frost-blue needles): the Tree Kit's `makeForest(species)` override
  could do it; not wired.
- **Big-world streaming**: blocks per tile (like `makeForest`'s `cell`) and draw distances — with the world generator round.


## History

- **2026-12-29 (Far Wilds R1, #367)** — grass and shrubs can whiten on the ground's own snow curve (`snowMatch`, opt-in; `groundcover.js`).

- **2026-12-28 (Far Wilds C3)** — ground cover `setNear(cam, hero)`: a third-person camera's own ground — plants between the camera and `to` m from it shorter (× `scale`) and fewer (`keep` share), plants round a body low out to `r` (growing back over 2.2 × r); `null` = off (the default look, unchanged). Uniforms only. Far Wilds also passes the hero into `setPushes` (trampled flat).
- **2026-12-27 Lighting round** — on the shared lighting (`shared/lighting.js`): AgX look instead of ACES, the sun shadow's bias from its texel size (`frameSun`, k 3), **Ambient shade** (GTAO; on when Picture quality is High on a desktop) and **Low mist** in ☰. Frame time 2.4 → 3.0–4.1 ms over two runs (desktop, ambient shade on; this page's numbers swing with the grass growing in); at phone size 2.3 ms with the mist on or off (no cost). Pictures: `shots/lighting/`.
- **Tools overhaul T5 (2026-12-15)** — "Came from" in display words (`js/names.js` `sourceLine`: Tree Kit labels, plain words for code ids, developer notes dropped; `tests/names.test.mjs` checks all 46).
## C2 for Far Wilds (2026-12-28)

`salt_crust` (ground): the polygon ridges of a drying salt pan over the pan's own ground (measured; 77 kinds). Ground cover: `volcanic_ashlands` and `ash_plain` thinner (dens 0.25 / 0.3).
