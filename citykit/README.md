# City Kit (`citykit/`)

**Status:** Railbloom ages (2026-12-22): every zoned + civic building in four ages, Today → Neon, live 3D Ages tab (see "Ages"). Round 0 of Arcline (2026-11-15) — the review page for every procedural building, wall, turret, creature
and vehicle Arcline will draw, before any gameplay exists. Overdrive Frame round 0 (2026-11-17) added catalog
categories, wreck stages for every building and true-to-scale workshop props.
**Play:** http://192.168.1.34:8400/citykit/ (stable) · dev 8401
**Next:** see `prototypes/arcline/docs/PLAN.md` rounds; the game bakes its sprites with this kit.
**Parked:** terrain + road tiles move to Arcline round 1 (they depend on the terrain system's slopes and water).

Owner ruling (Arcline Q15, 2026-11-15): "3d models → 2d sprites. Buildings should be procedural so the same Hotel
could come in 1,2,3,4 floor varieties etc. Create an experiment page where all the options are listed so I can easily
review/adjust without having to actually play the game to see it. These models may possibly be useful later for reuse."

## How it works (SimCity 4's trick)

1. A **recipe** builds a three.js model from a few numbers (storeys, size, style, seed). Same numbers → same model.
2. The **baker** (`js/bake.js`) renders it from the fixed iso camera (`js/iso.js`: 30° down, 45° turned, a tile is a
   64×32 diamond at 1×) into two pictures that line up pixel for pixel:
   - **day** — sun-lit, with its soft shadow on the ground, transparent elsewhere;
   - **lights** — only what glows (lit windows, neon, beacons), black elsewhere, with a soft halo.
   At night the game darkens the day picture and adds the lights (`composite()`), so one bake covers the whole day.
3. Each picture carries its **anchor**: the pixel where the model's ground origin (its lot centre) lands. The game
   puts the anchor on the tile centre.
4. **Turning the map**: 4 view turns. Buildings are baked once per turn (the model turns, the camera and sun stay).
   Things that face a way (creatures, vehicles, turret heads) are baked per **screen direction** instead
   (8 or 16, 0 = up the screen, clockwise; `headingOfDir` / `dirOfHeading` in `iso.js`), so one set works at every turn.
   Things that run along the grid (vehicles on roads) are baked per **ground direction** instead
   (`groundDirOfHeading` / `headingOfGroundDir`: even steps of world heading as seen from the view, so the four road
   directions are exact steps). A road runs ~26.6° off the screen's horizontal — between screen steps — so a car baked
   for the nearest screen step looked like it was driving crabwise (owner report 2026-11-16).

Everything is code: no image files, no model files. Materials and textures are cached.

## The recipe contract (every kit file follows it)

```js
import { addRecipes } from './buildings.js';
addRecipes({
  'my-thing': {
    name: 'My Thing',            // player-facing name (original, no third-party names)
    group: 'industry',           // one of GROUPS in buildings.js (a kit file may add its own group, like parks.js)
    genre: ['neon'],             // optional: catalog categories (CATEGORIES in buildings.js: neon, industrial,
                                 //   military, alien). Left out = ['neon'] (Arcline's futuristic city).
    bakeScale: 8,                // optional: bake bigger for tiny props (the page uses it; default 2)
    zone: 'I',                   // optional: R / C / I for zoned buildings
    size: [2, 2],                // lot in tiles (buildings/walls). Nothing may stick out past ±size/2 in x and z.
    blurb: 'One line for the review page.',
    params: [{ key: 'floors', label: 'Storeys', min: 1, max: 8, step: 1, def: 3 /*, names: [...] for a pick list */ }],
    build(p) { /* p.style, p.seed, p.R (seeded random), plus your params */ return group; },
    // things that face a way:
    dirs: 8,                     // 8 or 16 screen directions
    anims: { walk: { label: 'Walk', frames: 8, fps: 10 }, attack: {...}, die: { ..., once: true } },
    // build() returns a group whose userData.pose(anim, phase 0..1, heading) poses it (creatures, vehicles),
    // or userData.face(heading) for a turret head. heading = world angle (radians, atan2(dz, dx)).
  },
});
```
Then add one `import` line in `js/kit/all.js`.

**Common settings** (`commonParams(id)` in buildings.js) come on top of a recipe's own params: every recipe in a building
group (`WRECK_GROUPS`: homes, shops, industry, services, parks, colony, landmarks, outposts; opt out with `noWreck: true`)
gets **`damage`** 0..3 — Whole / Damaged / Burning / Rubble. `build(id, { damage: 2 })` builds the whole building and then
runs `wreck()` (`js/kit/wreck.js`) on it, so no recipe needs its own damaged version and Arcline (which never passes
`damage`) is unchanged. `defaults(id)` includes the common settings.

### Wreck stages (`js/kit/wreck.js`)
`wreck(group, stage, seed, { size, style })` post-processes any finished model; seeded and repeatable, nothing added
outside ±size/2. Every BoxGeometry in the model (storeys, slabs, signs, at any rotation) is cut into cells (a storey
high, ~0.22 tiles across); a cell goes when it is in the stage's "gone" region, or rests on something that went. What is
left is rebuilt column by column with its facade texture mapped to the same windows; new inside faces show bare floors.
- **1 Damaged**: a chunk off a top corner, soot + cracks and smashed windows (decals), 45% of window faces dark, a third
  of the neon dead, a small debris pile at the foot of the wall.
- **2 Burning**: a big bite out of the main block's top corner (+ a hole in the side of a tall one), a jagged roofline,
  broken floor slabs and rebar at the cuts, fires on whatever is now on top (raycast) and burning windows round the cuts
  (glow material: shines in the lights picture), dark smoke drifting back, power out, heavy soot, a bigger debris pile.
- **3 Rubble**: a heap of slabs, beams and chunks over the footprint (height grows with the building), ragged outer wall
  stubs and one to three taller stubs toward the back, charred tree stumps, embers and a few small fires.
Decals (`userData.decal`) darken what is behind them in the lights picture instead of blacking out a square (bake.js).

### Moon outpost (`js/kit/moon.js`, group `outposts`, genre `moon`)
Overdrive Frame round 5: a mining and research outpost on grey dust. `moon-dome` (2×2 greenhouse dome), `moon-hab`
(2×1 habitat modules, 1–2 storeys), `moon-lab` (1×1 research tower, 2–4 storeys), `moon-mast` (1×1 comms mast),
`moon-silo` (2×1 ore silos + conveyor), `moon-garage` (2×2 rover garage), `moon-solar` (2×1 solar array), `moon-tank`
(1×1 oxygen spheres — the game makes them explode) and `moon-drill` (2×2 mine drill rig). White panels, orange bands,
gold foil, lit portholes and beacons; every one sits on a dust-coloured pad and gets the four wreck stages.
The game's map: `prototypes/overdrive-frame/js/sim/moonmap.js`; its ground (craters, mine pit, pads):
`prototypes/overdrive-frame/js/render/moon-ground.js`.

### Pine forest (`js/kit/forest.js`, group `wilds`, genre `forest`)
Overdrive Frame's Pinewatch ridge: a daylight change from the neon city. **Woods** — `forest-pine` (1×1 lone pine),
`forest-pines` (2×2 stand of 5–7 pines), `forest-thicket` (2×1 young pines + windfall log), `forest-rock` (1×1 boulder,
low enough to jump onto), `forest-crag` (2×2 outcrop) — draw their OWN damage stages (`noWreck` + a Damage param):
the city's wreck turns anything into concrete slabs, so instead a stand loses trees (snapped trunks, trees lying across
the lot), then burns (charred crowns, fire cones that glow in the lights picture), then is felled (burnt logs, stumps,
embers); rock cracks, scorches and splits, then lies shattered. **Buildings** — `forest-sawmill` (3×2, wigwam burner),
`forest-logs` (2×1 log decks), `forest-skidder` (1×1 log skidder), `forest-cabin` (1×1 log cabin), `forest-tower`
(1×1 fire lookout), `forest-dam` (4×2 hydro dam: reservoir, spillway, powerhouse), `forest-pylon` (1×1 power pylon) —
get the common wreck stages. Pines are 0.9–1.4 tall (a frame is 0.75). Lit windows and lamps for dusk.
The game's map: `prototypes/overdrive-frame/js/sim/forestmap.js`; its ground (grass, trails, road, river):
`prototypes/overdrive-frame/js/render/forest-ground.js`.

### City quarters (`js/kit/quarters.js`)
Overdrive Frame round 7 ("add a variety of map layouts"): the set pieces its new city layouts
(`prototypes/overdrive-frame/js/sim/citylayouts.js`) stand among the ordinary buildings. **Green** (group `parks`, own
damage stages like the forest: a bough down, crowns on fire, a charred stump) — `qt-tree` (1×1 street tree or two on a
kerbed lawn with a bench and lamp), `qt-grove` (2×2 clump of 4–6 park trees over shrubs), `qt-planter` (1×1 concrete
planter: shrubs, a small tree or reeds, a lit rim). **Rail yard** (category Industrial) — `qt-boxcar` (2×1 freight car on
its stretch of track: box car, flat car with containers, tank car, ore hopper — `kind`), `qt-signal` (1×1 signal box +
three-lamp mast), `qt-station` (3×2 station hall, clock tower, glass platform canopy). **Harbour** — `qt-crane` (2×2
ship-to-shore crane, boom stowed upright over −z, the water side), `qt-containers` (2×1 stack, 1–4 layers). **Megablocks**
— `qt-megatower` (4×4: three-storey podium with a planted terrace, curtain-wall tower 8–30 storeys with a set-back and a
neon crown). Freight cars and containers are drawn a little wider than real ones so a tile-wide lot reads as what it
is. Water, bridges, quays, piers, tracks, paths and plazas are ground the game draws: `render/city-ground.js`.

### Workshop props (`js/kit/workshop.js`, group `workshop`, genre `industrial`)
For Overdrive Frame's title workshop and hangar (`prototypes/overdrive-frame/docs/ARCH.md`). **True to scale: 1 unit =
16 m** (`M = 1/16`). Forklift (forks down/up, paint), Semi Truck (cab colour; box van / flatbed / tanker), Gantry Crane
(span 16–30 m, hook height), Scaffolding Tower (levels), Mech Maintenance Cradle (walkways, service arms), Welding
Scissor Lift (deck height, welder), Cable Reel, Tool Cart, Oil Drums, Crates & Containers, Pallet Jack, Crew Member
(stand / point / weld / carry, coveralls colour; `crewFigure()` is exported for scenes), Hanging Work Lamp (its ground
point is the lamp: hang it at any height), Floor Markings (mech bay, walkway, hazard zone, parking bays). Forklift,
truck, pallet jack and crew face a way (`dirs: 8`, `userData.face`). Shapes to build with: `js/kit/shapes.js` (`box`, `cyl`, `dome`,
`storeys` — a block of floors with windows on four sides, `slab`, `neonEdges`, `sign`, `roofProps`, `balconies`,
`lotPad`). Materials: `js/kit/materials.js` (`STYLES`, `bodyMat`, `trimMat`, `glassMat`, `neonMat(color, dayGlow)` —
anything that should light up at night must use a material with `userData.glow`). Heights: `FLOOR` (one storey).

### Hangar pieces (`js/kit/hangar.js`, group `hangar`, genre `industrial`)
Overdrive Frame round 2's walkable hangar (`prototypes/overdrive-frame/js/sim/hangarmap.js` lays them out). Same scale as
the workshop props; back walls are 1.9 tiles (~30 m, two and a half mechs). Wall pieces are built along x with their
working face toward +z (the game turns them with the lot's `rot: 3` for the other back wall). Every bay sign glows in its
station's colour (`STATIONS`), so the bays read across the floor at the hangar's indoor light; the game paints the bay
names on the floor rather than baking words. The dropship (`of-dropship`, the game's `js/render/props.js`) has a
`parked` setting (gear down, on the pad).

## Enemies (Overdrive Frame, `swarm.js` + `army.js`)

Every enemy faces 16 screen directions and is rebuilt per frame by `userData.pose(anim, phase, heading)`; each kind has
its own animation list in `anims` (walk/attack/die, plus leap, spit, charge, slam, emerge, burrow, swell, burst,
spawn, summon, roar, deploy, fire, open, hover, jam, brace, aim…). Extra contract, all from `enemy-bits.js`:

- `dims: { len?, h? }` on the recipe: its size in tiles (1 = 16 m; a mech is 0.75 tall), checked by `tests/enemies.spec.js`.
- `userData.face(aim)` turns a turret / launcher to a world heading on its own; `layers: ['hull', 'turret']` recipes
  also have `userData.only('hull' | 'turret' | null)` so the game bakes hulls and turrets apart (same frame and anchor)
  and pairs any hull facing with any turret facing.
- `userData.muzzles()` → every barrel / nozzle / tube tip (`muzzle`, `muzzle:<n>`) in model units, for spawning shots.
- Boss parts: `parts` on the recipe, `userData.breakPart(name, on)`; the model has `part:<name>` groups, or a
  `stump:<name>` once shot off. The review page has a Whole / Shot off setting per part (`brk_<name>`).
- Flyers (`flyer: true`) hover at the `alt` setting; the baker's shadow sits on the ground under them.
- Glows: eyes, sacs, pores, vents, visors, the army's faction stripe, head/tail lights, engine glow — all glow
  materials, so the lights layer carries them at night. Deaths throw pieces and fire; glows go dark.

## Ages (Railbloom, `js/kit/ages.js`)

Railbloom (2026-12-22) draws its city live in 3D, top-down, and its skyline moves through four ages: **0 Today**
(brick, render, siding, concrete, blue-green glass; pitched tile roofs and yards), **1 Smart Age** ~2045 (timber +
glass, solar roofs, green terraces, balconies, slimmer towers), **2 Green Age** ~2070 (white + green, round windows over
planting bands, curved / tapered / twisted towers, wind slots, sedum roofs with trees), **3 Neon Age** ~2100 (City
Kit's own cyber facades, neon edges, word-free holo signs, beacons, arcologies). One module builds every zoned and
civic building in every age; the game instances them.

```js
import { ageModel, ageParts, flattenForInstancing, AGE_KINDS, setAgeNight } from '../../citykit/js/kit/ages.js';
ageModel(spec) → THREE.Group      // origin = footprint centre on the ground, +y up, front (+z) toward the street
// spec = { kind, age: 0..3, w: 1..4, d: 1..4, storeys?, seed, density?: 1..3 }  (missing → defaults, clamped)
flattenForInstancing(group) → [{ geometry, material }, …, { geometry, material, name: 'rotor', pivot: [x,y,z], axis: [0,0,1] }]
ageParts(spec)                    // the same, cached by spec: what the game keeps per model variant
normalizeSpec(spec) · storeyRange(kind, age, density) · triBudget(spec) · ageRows() · clearAgeParts()
setAgeNight(k)                    // 0 noon … 1 night: every age material's emissiveIntensity at once
AGE_KINDS                         // per kind: label, size (default footprint), ages, storeys, tris (+ perTile), densities, moving, waterSide
AGES, AGE_NAMES, AGE_MATS         // names / years; the Set of every material made (shared, cached)
```

- **Pure and seeded**: same spec → the same geometry, byte for byte (no `Math.random`). Seeds 1, 2, 3, 4 walk through a
  kind's four variants (then 5–8 again, mirrored or recoloured); a 1 × 1 plot inside a low-density lot takes the next
  variant along, so a 3 × 2 lot is six different houses. **Storeys never change the variant**: a growing building keeps
  its look and gets taller. An age a kind doesn't have snaps to the nearest one it has (`power_coal` in the Neon Age →
  Smart).
- **Footprint**: everything inside ±(w/2 − 0.06) × ±(d/2 − 0.06), nothing under the ground; low density splits the lot
  into 1 × 1 plots (house / shop / workshop each, with yards, fences, drives); medium and high fill the lot. Water-side
  kinds (`water_pump`, `water_works`, `power_hydro`) put the water toward −z.
- **Instancing**: a model is already one mesh per material (the builder, `ages-shapes.js`, writes faces straight into a
  buffer per material, flat-shaded, no bottoms under things). UVs are in world units (`material.userData.su / sv`), so
  ONE material fits every size: ~360 materials in all, ~40–100 used by one age. Draw one `InstancedMesh` per (model
  variant × material). The wind turbine's `rotor` comes apart in its own frame: place it at the instance position +
  `pivot`, spin it about `axis` (its local z).
- **Night**: lit windows are each facade's emissive map (a quarter-size picture of lit panes, warm in Today, cooler
  later); neon, beacons, lamps and holo signs are lights (`userData.glow`, `dayGlow` = how much shows by day). Call
  `setAgeNight(k)` when the light changes. Materials are made at full night strength (the catalog baker expects that).
- **Textured**: every surface has a code-painted picture (lessons rule 77): brick, stone, render, siding, timber,
  corrugated metal, concrete panels, glass curtain walls, shopfronts with awnings, round windows over planting bands;
  roof tiles, slate, standing seam, gravel membrane, solar cells, sedum, lawn, paving, parking, helipad marking, AC
  fans, a clock face with ticks only. Only lights are plain colour. No letters or marks on any sign (rule 7).
- **Seen from above**: roofs carry the detail — AC units and water tanks (Today), solar rows and decks (Smart), sedum,
  trees and small wind turbines (Green), neon edges, pads and glowing domes (Neon); helipads on office towers ≥ 20
  storeys; chimneys with banded tops and beacons on industry.

### Kinds (footprint, ages, triangles over ages × seeds 1–8, budget)

Zoned kinds take any lot 1–4 × 1–4 (budgets: density 1 per 1 × 1 plot, others + `perTile` per extra tile).

| Kind | What | Lot | Ages | Triangles | Budget |
|---|---|---|---|---|---|
| `res` d1 | Homes · Houses | 1×1 | 0, 1, 2, 3 | 121–298 | 300 |
| `res` d2 | Homes · Apartments | 1×1 | 0, 1, 2, 3 | 96–304 | 600 |
| `res` d2 | Homes · Apartments | 2×2 | 0, 1, 2, 3 | 116–344 | 840 |
| `res` d3 | Homes · Tower | 1×1 | 0, 1, 2, 3 | 84–324 | 600 |
| `res` d3 | Homes · Tower | 2×2 | 0, 1, 2, 3 | 122–392 | 720 |
| `com` d1 | Shops & offices · Shops | 1×1 | 0, 1, 2, 3 | 38–170 | 300 |
| `com` d2 | Shops & offices · Offices | 1×1 | 0, 1, 2, 3 | 76–200 | 600 |
| `com` d2 | Shops & offices · Offices | 2×2 | 0, 1, 2, 3 | 86–186 | 720 |
| `com` d3 | Shops & offices · Office tower | 1×1 | 0, 1, 2, 3 | 84–326 | 600 |
| `com` d3 | Shops & offices · Office tower | 2×2 | 0, 1, 2, 3 | 122–416 | 720 |
| `ind` d1 | Industry · Workshops | 1×1 | 0, 1, 2, 3 | 70–160 | 260 |
| `ind` d2 | Industry · Factory | 1×1 | 0, 1, 2, 3 | 140–220 | 600 |
| `ind` d2 | Industry · Factory | 2×2 | 0, 1, 2, 3 | 200–280 | 720 |
| `ind` d3 | Industry · Heavy industry · data center · vertical farm | 1×1 | 0, 1, 2, 3 | 128–358 | 600 |
| `ind` d3 | Industry · Heavy industry · data center · vertical farm | 2×2 | 0, 1, 2, 3 | 148–358 | 780 |
| `townhall` | Town hall | 2×2 | 0, 1, 2, 3 | 228–466 | 900 |
| `power_coal` | Coal power plant | 3×3 | 0, 1 | 304–556 | 1100 |
| `power_gas` | Gas power plant | 2×2 | 0, 1, 2 | 250–385 | 800 |
| `power_wind` | Wind turbine | 1×1 | 0, 1, 2, 3 | 90–150 | 200 |
| `power_solar` | Solar farm | 2×2 | 0, 1, 2, 3 | 128–438 | 700 |
| `power_hydro` | Hydro dam | 2×2 | 0, 1, 2, 3 | 146–239 | 700 |
| `power_fusion` | Fusion plant | 3×3 | 2, 3 | 342–510 | 1100 |
| `water_pump` | Water pump | 1×1 | 0, 1, 2, 3 | 64–165 | 300 |
| `water_tower` | Water tower | 1×1 | 0, 1, 2, 3 | 98–170 | 300 |
| `water_works` | Water works (2026-12-23, Railbloom R10: settling tanks, filter hall, pump house on the intake) | 2×2 | 0, 1, 2, 3 | 272–514 | 900 |
| `fire` | Fire station | 2×1 | 0, 1, 2, 3 | 132–197 | 600 |
| `fire_hq` | Fire headquarters (2026-12-23, Railbloom R10: long engine hall, office wing, drill tower, helipad) | 3×2 | 0, 1, 2, 3 | 290–374 | 1000 |
| `clinic` | Clinic | 1×1 | 0, 1, 2, 3 | 120–199 | 500 |
| `hospital` | Hospital | 2×2 | 0, 1, 2, 3 | 210–330 | 900 |
| `school` | School | 2×2 | 0, 1, 2, 3 | 136–208 | 700 |
| `university` | University | 3×3 | 0, 1, 2, 3 | 220–522 | 1100 |
| `lab` | Research lab | 2×1 | 0, 1, 2, 3 | 96–180 | 600 |
| `park` | Park | 1×1 | 0, 1, 2, 3 | 116–226 | 260 |
| `plaza` | Plaza | 1×1 | 0, 1, 2, 3 | 236–368 | 400 |
| `stadium` | Stadium | 3×3 | 0, 1, 2, 3 | 226–264 | 900 |
| `bus_depot` | Bus depot | 2×2 | 0, 1, 2, 3 | 150–338 | 800 |
| `airport` | Airport | 4×4 | 0, 1, 2, 3 | 356–432 | 1200 |
| `vertiport` | Vertiport | 2×2 | 2, 3 | 328–441 | 700 |
| `landmark_expo` | Expo center | 3×3 | 0, 1, 2, 3 | 278–508 | 1300 |
| `landmark_elevator` | Space elevator | 2×2 | 3 | 568–608 | 1000 |

`ind` density 3 is heavy industry in Today, a data center in the Smart Age, a vertical farm (glowing pink at night) in
the Green Age and a fab with glowing cooling towers in the Neon Age; `res` / `com` density 3 on a lot of 3 × 3 or more
in the Neon Age (seed variant 4) is an arcology. `landmark_elevator`'s tether rises ~64 units (1 km) with lit rings.

### Seeing them

- **Ages tab** (`?view=ages`, `js/ages-view.js`): live 3D through the game's own path (ageParts → InstancedMesh, rotors
  spinning), the game's ~55° camera (Game view / Close ≈ 50 m / Far, Q / E or ⟲ ⟳ turn, drag / pinch), a time slider
  (noon → night), lot outlines. **Every kind**: every kind × density (rows) × the four ages (columns). **One kind**: the
  four ages × six seeds. **Street**: the same block of 14 lots in all four ages, one street per age. Deep links:
  `?view=ages&agmode=kind&agkind=res&agdensity=3&aglot=2x2&agseed=1&agtime=1`.
- **Catalog**: one recipe per kind (`age-<kind>`, group "Ages (Railbloom)", category "Railbloom ages"), sliders Age /
  Density / Storeys; baked like every other recipe, so Variants shows a kind across the four ages × the four turns.

### Files and tests

| File | What |
|---|---|
| `js/kit/ages.js` | The API above, `AGE_KINDS`, flattening, the catalog recipes |
| `js/kit/ages-paint.js` | Facade / surface / glazing / light / sign materials, cached, world-UV; `setAgeNight` |
| `js/kit/ages-shapes.js` | `Kit`: box, frustum (round / elliptic / tapered), gable, hip, wedge (mono-pitch, sawtooth, solar rows), barrel, dome, blob (canopies), rod; one buffer per material |
| `js/kit/ages-looks.js` | Each age's palettes and the shared dressing (lot, block + cap, AC, solar, green roof, trees, helipad, chimney, tank, neon edges, signs, fences, pools, planters, lamps) |
| `js/kit/ages-zoned.js` | Houses, apartments, towers, arcology; shops, strip malls, offices; workshops, factories, heavy industry |
| `js/kit/ages-civic.js` | The 23 civic kinds |
| `js/ages-view.js` | The Ages tab |

- `node --test citykit/tests/ages.test.mjs` (node, no browser; `tests/canvas-stub.mjs` stands in for the canvas): kinds
  sane; every kind × age × density × seeds 1–4 × footprints 1 × 1 … 4 × 4 inside the margin, above ground, within
  budget; same spec → same model; storeys clamp, ages snap; seeds 1–4 give four different models everywhere; the four
  ages of one block differ; flattening keeps every triangle (rotor apart, centred on its pivot, its sweep inside the
  lot); materials shared and textured unless lights; **no two same-facing faces overlap in one plane** (rule 83 scan of
  every model; it also proves it catches two boxes sharing a top).
- `node citykit/tests/ages-shots.mjs [--only=grid,street,kind,phone,catalog]` (dev server 8401; takes the heavy-job
  lock): pictures in `test-results/citykit-ages/` on desktop + phone, noon / dusk / night, and every age recipe × age
  baked in the catalog with something lit at night; fails on any page error.

## The page

- **Catalog**: every item by group, its settings as sliders (style, seed, storeys…), the 4 view turns (Q / E),
  zoom (Fit, ½×, 1× = the game's own size, 2×), and time of day from noon to night. **Copy settings** puts the item's
  numbers on the clipboard to paste to Claude with what to change.
- **Categories**: chips above the list (All, Neon city, Industrial & workshop, …, with counts) filter the list and the
  phone's pick list; several can be on, the choice is remembered on this device. Mouse, tap, keyboard, and a controller
  (D-pad / stick walks the focus through the page, A presses, LB / RB turn the view).
- **Variants**: every view turn (rows) × one setting at evenly spaced values (columns) — the first setting unless
  **Across** picks another, e.g. the Hotel at 1 … 48 storeys, or at every Damage stage, from all four sides.
- **Scene**: (coming this round) a strip of city with a wall line, turrets firing, creatures arriving, and the
  weather/sky effects.

`window.citykit` exposes `{ state, RECIPES, baker, bakerFor, pairFor, select }` for tests.

## Files

| File | What |
|---|---|
| `js/iso.js` | The view: tile size, 2:1 projection, rotations, screen directions ↔ world headings |
| `js/bake.js` | `Baker` (model → day + lights pictures + anchor), `composite` (day/night on a 2D canvas), `halo` |
| `js/kit/rng.js` | Seeded random |
| `js/kit/materials.js` | Styles, facade window textures (day + night lit windows), neon, signs |
| `js/kit/shapes.js` | The building blocks |
| `js/kit/buildings.js` | Groups, the recipe registry, homes + shops/offices + hotel |
| `js/kit/power.js` | Power pylon (`pwr-pylon`): lattice mast, crossarm with glowing insulators; exports `PYLON` (where the game hangs its wires) |
| `js/kit/street.js` | Street furniture (`st-lamp` street light, one or two arms; `st-billboard` billboard or neon blade sign, 6 colours, word-free patterns) — Arcline stands them along roads and at shops (report #71) |
| `js/kit/zoned.js` | 24 zoned buildings so every zone comes in 1×1, 2×1 and 2×2 lots at every level: homes (`res-court`, `res-duplex`, `res-townhouse`, `res-walkup`, `res-slim`, `res-midrise`, `res-needle`, `res-twin`), shops/offices (`com-kiosks`, `com-mart`, `com-corner`, `com-gallery`, `com-studio`, `com-capsule`, `com-spire`, `com-exchange`), industry (`ind-shed`, `ind-yard`, `ind-printworks`, `ind-chemworks`, `ind-freight`, `ind-cleanlab`, `ind-assembly`, `ind-robotics`); `tests/zoned.spec.js` checks every storey × style × seed × turn stays in its lot |
| `js/kit/parks.js` | Parks & plazas group (Arcline round 4): `pk-pocket`, `pk-fountain`, `pk-playground` (1×1), `pk-court` (2×1), `pk-promenade` (3×1), `pk-garden`, `pk-skate`, `pk-memorial`, `pk-neon`, `pk-terrace` (2×2), `pk-central`, `pk-amphi` (3×3), `pk-biodome` (4×4); moves the Park & Plaza and Arena into the group |
| `js/kit/wreck.js` | `wreck()`: damage stages 1–3 for any building model (`DAMAGE_NAMES`); `tests/wreck.spec.js` |
| `js/kit/workshop.js` | Workshop & industrial props, true to scale (`crewFigure`, `M`); `tests/workshop.spec.js` measures them |
| `js/kit/hangar.js` | Overdrive Frame's hangar hub + test range (group `hangar`, category Industrial): `hg-wall` (ribbed + catwalk, window band, pipes + vents, column, range berm; `len` 1–6), `hg-bay` (the back of a bay: neon sign with a word-free pictogram in the station's colour + the station — contracts terminal, assembly cradle, parts dealer shelves, workshop fabricator, paint booth, range blast door), `hg-spine` (lockers + pipes between bays), `hg-rail` (low safety rail), `hg-target` / `hg-target-armour` / `hg-target-sled` (range targets, 16 facings) |
| `js/kit/enemy-bits.js` | Shared pieces for posable enemies: mesh builders, two-bone IK + gait steps, thrown debris / fireballs / flames for deaths, and `poseable()` (the pose wrapper with `face`, `only`, `breakPart`, `muzzles`, and a ground clamp so nothing is drawn under the street) |
| `js/kit/swarm.js` | Overdrive Frame's alien Swarm (group `swarm`, category Alien): `sw-swarmer`, `sw-leaper`, `sw-spitter`, `sw-brute`, `sw-burrower`, `sw-bloater`, `sw-hive` (1×1), `sw-hive-great` (2×2), `sw-broodmother` (boss, 2×2, breakable parts), `sw-drifter` (round 5: floating spore bladder, flyer) |
| `js/kit/army.js` | Overdrive Frame's rival army (group `army`, category Military): `ar-troopers`, `ar-tank`, `ar-rocket-truck`, `ar-apc`, `ar-gunship`, `ar-drone`, `ar-aa`, `ar-shield`, `ar-jammer`, `ar-sniper`, round 5: `ar-flamer` (pilot light → fire jet), `ar-bulwark` (shield projector mast), `ar-medic` (heal drone, flyer); 2026-11-28: `ar-jam-mast` (Jamming Mast: a fixed lattice relay on a sandbagged pad, emitter rings + turning jammer array; `jam` / `die`); paint + faction stripe settings |
| `tests/enemies.spec.js` | Every swarm/army recipe × animation × 16 facings poses cleanly and stays above the street; sizes match `dims` and ARCH.md; the broodmother loses each part alone; turrets point within 6° of their aim; hull/turret layers split |
| `js/kit/all.js` | Imports every kit file |
| `js/kit/ages*.js` | Railbloom: buildings for four ages (Today, Smart, Green, Neon), instancing-ready — see "Ages (Railbloom)" |
| `js/ages-view.js` | The Ages tab: live 3D of every age building |
| `js/app.js` | The review page |
