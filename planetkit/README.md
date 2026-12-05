# Planet Kit — one seamless planet, from your feet to orbit

**Status:** experiment, M3 built (2026-12-04): Tellmor and its moon Ossel, seamless from 2 m to orbit (M1), a painted
skyship that flies to Ossel and lands (M2), and now the kits at ground level: rivers that run downhill to the sea in carved
channels, roads between towns, House Kit towns (real houses near, painted blocks further out, night lights from orbit),
Biome Kit forests, rocks and props (Tree Kit trees) round you with the same trees as painted crowns further out, Fauna Kit
birds and small animals; the ship floats and bobs on the sea and takes off from it. The launch pad stands by a riverside
town in the rainforest. Plan for all of it: [PLAN.md](PLAN.md).
**Play:** http://localhost:8401/planetkit/ on this PC (phone on the LAN: http://192.168.1.111:8401/planetkit/).
**Next:** M4 — step out of the ship as a Tabard character and walk (PLAN.md §3).
**Parked:** M4–M6 (PLAN.md §3); in M3 not done: Net Kit's own bridges / road grading (simple decks for now), the Water Kit
sea (not committed yet: `js/sea.js` hook), Schedule Kit townsfolk (README "M3 results"). Not a game yet: no ☰ menu,
What's new or accounts on purpose.

Owner, 2026-12-04: *"set up an experiment … a truly seamless transition from ground, atmosphere, low orbit, space. Like
No Man's Sky and Kerbal Space Program. No current plan for a game using this system, but it's something I want to nail
down properly."* His answers are in `agent/planetkit-checklist.md`; the plan follows them.

## Names

The planet is **Tellmor** and its moon is **Ossel** (owner 2026-12-04: original names; in `data/bodies.json`).

## What M2 adds (the ship)

- **One flight model from the ground to the moon** (`js/sim/ship.js`, pure and repeatable — same start and controls,
  the same flight to the last digit; no Math.sin / cos / exp in it, `js/sim/dmath.js` instead):
  - in thick air it flies like an arcade plane: the air swings the ship's path towards its nose, the wings hold it up
    once it is fast (above ~90 m/s), drag caps its speed;
  - the air thins with height (8 km scale height) and is gone by 70 km, so those helpers fade out by ~25 km and what is
    left is gravity and thrust — **real orbits** (leapfrog steps: an orbit holds within 0.1 % for 10 laps);
  - **the moon's pull takes over** inside its sphere of influence (~2,430 km round Ossel): the ship's position and speed
    are re-expressed relative to Ossel, with no jump (tested), and back again on the way out;
  - the moon goes round Tellmor on a real circular orbit (12,000 km, ~38.6 hours) in the equator plane;
  - **take-off and landing**: four lift thrusters push the ship straight up (14 m/s², more than Tellmor's 9.81), the ship
    stands on the ground until the engines lift it, touches down softly under ~3.5 m/s (harder counts as a hard landing),
    and levels itself on the ground. Tellmor's sea counts as solid for now (it floats; the Water Kit sea will plug into
    `js/sea.js`).
- **The autopilot** (`js/sim/autopilot.js`) uses only the player's controls: lift off → climb east, tipping over with
  height → coast to the top → round out a 100 km orbit → wait for Ossel to line up (~111° ahead) → one burn for the
  ~7-hour crossing → adjust the pass to 30–80 km → brake into orbit at the closest point → burn off the orbit → fall,
  braking on the main engine, then settle on the lift thrusters.
- **Time speed-up**: 1×, 4×, 25×, 100×, 1,000× — fast only while coasting above the air (4× in the air or when
  falling, 1× while the engines push).
- **Controls:**
  - keyboard: W / S nose down / up, A / D roll, Q / E turn, Shift / Ctrl engine up / down, Z / X full / off,
    Space / C lift up / down, T steady (hold this heading), comma / period time;
  - touch: the stick steers, an Engine slider, a Lift button (hold), Steady;
  - drag looks round the ship; the wheel or a pinch zooms from 9 m to 25,000 km.
- **The instruments**: speed, climb rate, the orbit's high and low points (or "leaving" on an escape path), engine,
  time speed-up, and what the autopilot is doing in plain words. The predicted path is drawn as a line once you are
  above 20 km.
- **The day**: the sun moves on its own, a whole day in 30 real minutes (whatever the time speed-up); the Time of day
  slider still sets it, and "The sun moves" can be switched off for testing.
- **Launch site**: near the equator (so the moon's orbit plane is reachable without a plane change), on land near a
  coast; the page opens there, in the ship.
- **The ship model**: see "Ship model" below.

## What M3 adds (the kits at ground level)

- **The planet pass** (`js/planetpass.js`, ~0.75 s once per seed, pure — the page and every worker run it and get
  the same answer): water flows downhill on a ~10 km grid over the whole sphere (priority flood from the sea, flow
  accumulation), giving ~150 rivers (~14,000 km) that wind (a smooth meander pinned at each grid point), get wider
  downstream (30–160 m) and never climb; ~120 towns on flat land by rivers or the coast (market town, farming village,
  frontier outpost, farmstead — House Kit presets), moved off any channel; ~100 roads joining near towns over land.
- **Carved and tinted into the one ground** (`js/planetgen.js`): river channels and their valleys cut into the
  heights (bed below the water, banks just above it, the valley widening with the land's height), towns' ground eased
  halfway level; rivers, roads and towns tinted into the ground colour by how much of a vertex they cover — a river is
  a ribbon near you, a line from 20 km, a faint thread from orbit; a town is a slightly-larger-than-life mark by day
  (owner: "a slight daytime exaggeration"). Both still morph exactly into their parents (tested), so no pops.
- **The near ground** (`js/near.js`, `js/nearplan.js`, `js/frame.js`): ~230 m chunks planned in the workers by the
  **Biome Kit's `planRegion`** with the planet's own biome map, in a flat local frame (x east, y up, z south) laid on
  the sphere so every kit works unchanged; Tree Kit trees, painted rocks, props and leaf piles drawn by `buildBiome`
  within ~210 m (full detail within ~100 m, the kit's light models beyond; Low: 150 m, light models), the **same trees** as cheap painted crowns
  out to ~1 km, then the biome colour. New chunks fade in (dithered) over the crowns that stood for them.
  Kept off rivers, roads, towns, the sea and the launch pad. **Fauna Kit** birds and small animals per chunk.
- **Rivers and roads near you** (`js/lines.js`): water ribbons at the carved water level (a painted water shader with
  ripples and sun glints until the Water Kit sea lands), packed-earth road ribbons pressed on the ground, simple plank
  decks where a road crosses a river.
- **Towns** (`js/towns.js`): see "Towns" below.
- **Look:** the land from orbit keeps its colour (richer biome colours, lighter haze from high up); the night side has
  a cool moonlight fill and a faint night sky instead of black.
- **Water:** the ship splashes down, floats and bobs on a gentle swell, and takes off from the water (`js/sim/env.js`).

## M3 results (2026-12-04)

**Unit tests:** 51 in `node --test planetkit/tests/`, all passing — new: the planet pass (same everywhere; rivers never
climb and end at the sea or a bigger river; the bed lies below the water; towns on land, clear of rivers; roads on
land), patches with rivers and towns still morph exactly into their parents (positions and colours), the local frame
stands things on the drawn ground to 0.1 mm, near planting is repeatable and keeps off rivers / roads / towns / the pad,
the ship floats, bobs and takes off from the sea, the grounded camera always sees the patch under it; and the towns
(8: plans repeat, houses inside the town and off roads / rivers, lights on house walls, blocks = footprints).

**"Land near a town" sweep** (`node planetkit/tools/landing.mjs`, from orbit straight down onto the home town — a
riverside market town in the rainforest; desktop Medium / phone-sized Low, ms average with the GPU waited on):

| Height | 400 km | 60 km | 12 km | 3 km | 900 m | 250 m | 60 m |
|---|---|---|---|---|---|---|---|
| Desktop | 3.0 | 3.4 | 4.0 | 7.7 | 9.8 | 12.5 (p95 19.6) | 8.5 (p95 13.2) |
| Phone-sized | 3.7 | 3.9 | 3.9 | 4.3 | 4.3 | 6.8 (p95 11.4) | 8.2 (p95 12.5) |

0 errors, **0 crack pixels** over the town (3 km, 400 m, 80 m), **0 pop spikes** on the descent from 120 km to 60 m
(worst step 1.23× / 1.58× its neighbours). Pictures: `test-results/planetkit/landing-desktop-strip.png`,
`landing-phone-strip.png`.

**Altitude sweep** (M1 checks): 0 errors, 0 cracks, 0 pop spikes on both. Desktop 2 m 13.6 ms (p95 21.8), 200 m 13.4
(p95 28.0), 5 km 6.7, 50 km 5.7, 300 km 4.1, 2,000 km 3.9; phone-sized 9.3 (p95 15.2), 6.2, 3.6, 3.3, 2.8, 3.0.
**Scripted flight** (pad → orbit → Ossel): both landed on Ossel, 0 errors.
**After a last trim of the near ring** (Medium 210 m / full detail 100 m / density 0.5; Low 150 m / 0.35): the pad in the
rainforest 12.0 ms desktop (p95 22.1), 9.2 phone-sized (p95 14.8); 60 m over the town 13.5 desktop (p95 26.5), 8.6
phone-sized (p95 12.9). Night views: `test-results/planetkit/final-desktop-night600m.png`, `final-desktop-night400km.png`.

**Honest list:**
- **Frame cost near the ground in the rainforest is over budget on desktop** (12–14 ms average, p95 up to ~26 ms):
  the densest biome, thousands of Tree Kit trees, shrubs and props in ~650 draws on top of the ~9 ms the ground, sky
  and clouds already cost at 2 m. Phone-sized Low is 8–9 ms there. Next: merge the Biome Kit's per-chunk props into
  fewer draws, instance trees across chunks, and the half-resolution sky / clouds from M6.
- **"Pale grey land" was a bug, now fixed:** the ground shader measured "up" from the camera instead of the planet's
  centre, so most of the ground read as steep rock, pale under the haze. With that fixed, plus richer biome colours
  and a lighter haze from high up, the land keeps its colours from orbit.
- **The night side:** a cool moonlight fill on the ground and clouds and a faint night sky inside the air — dark, not
  black; towns' lights show from orbit.
- **Seams that are fades, not swaps:** near chunks fade in over the crowns that stood for them; crowns fade out with
  distance (so from above ~1 km the forest is its ground colour); the town's blocks fade into the real houses.
- **Not done in M3** (PLAN.md §3 M3 "Not done"): Net Kit regions with pinned ends and its House Kit bridges (simple
  plank decks instead), the Water Kit sea / lakes / rivers (not committed: `js/sea.js` hook; our own water ribbon and
  sea shading meanwhile), a castle, Schedule / Crowd Kit townsfolk, the Biome Kit's painted ground near the camera.
- **The first view takes ~18 s** behind the cover (the pad is in a dense forest; trees and the town are built and their
  shaders prepared before the page shows).

## Towns (`js/towns.js`)

Every pass town is one House Kit settlement plan (its preset at its seed, turned in 5° steps and shifted up to 16 m
until no house stands on a pass road or river — 114 of 120 clear completely; the rest leave one or two lots as open
yards), drawn the same way at every distance:
- **Near** (2.5 km desktop, 1.8 km Low): the real House Kit town on the drawn ground, in 32 m pieces on the kit's one
  painted material, planned in its own worker and added ~2.5 ms a frame; its windows light up on the kit's own schedule.
- **Mid** (to 25 km, 14 km on Low): one wall box and one roof prism per house, sitting just inside the real walls, in
  each house's measured wall and roof colours — two draws per town; a half-second dithered fade swaps them for the
  real town, so it does not pop.
- **Orbit**: the ground's town mark by day (a little larger than life), and **night lights** for every town in one
  draw (1–4 per house on its walls, each with its house's own lights-on and bedtime, plus a soft glow per town), fading
  in as the sun sets there and out near the camera where the real windows take over.
- `createTowns({ THREE, scene, gen, quality, finestSpacing })` → `update(cam, sunDir, now)`, `warm(...)`, `stats`,
  `nearestTown(cam)`, `plan(town)`; the pure half (`planTown`, `townLights`, `townImpostors`, …) runs in node / a server.
- Not done: castles (the presets have no room for a keep yet), stand-ins for walls and market stalls (houses only),
  Schedule Kit townsfolk (not cheap enough yet).
- Look: `node planetkit/tools/towns.mjs` → `test-results/planetkit/towns-*.png` (near, mid, swap, night from 2 / 8 km
  and orbit, desktop + Low).

## M2 results (2026-12-04)

**Unit tests:** 35 in `node --test planetkit/tests/` (M1's 19 + 10 flight + 6 ship model), all passing. The flight tests:
deterministic maths; the moon's orbit; a circular orbit holds within 0.1 % for 10 laps round Tellmor and round Ossel;
crossing into Ossel's sphere keeps the same place and speed (no jump) and back out again; the air thins away by 70 km
and above it energy is kept exactly; arcade flight in thick air (the path follows the nose, wings hold it level);
take-off and soft landing on both bodies; **the whole trip ground → 100 km orbit → Ossel landing** on the autopilot;
**back down from orbit to Tellmor**; same controls → the same flight, bit for bit.

**Scripted flight in the browser** (`node planetkit/tools/flight.mjs`): desktop and phone-sized both flew launch pad →
orbit → Ossel and landed (touchdown 0.02 m/s), **0 errors**, 6.8 minutes each with time sped up. Frame cost per stage,
ms average / p95 (GPU waited on; phone-sized = 390 × 844 on Low on this PC's GPU):

| Stage | Desktop, Medium | Phone-sized, Low |
|---|---|---|
| On the pad (ground, ship close) | 9.3 / 11.4 | 6.0 / 7.6 |
| Climbing: 85 m · 1.5 km · 12 km · 45 km | 7.8 · 6.3 · 5.5 · 4.9 | 5.4 · 4.1 · 3.5 · 3.2 |
| 100 km orbit, waiting for Ossel | 6.0 / 8.3 | 4.0 / 5.3 |
| Crossing; near Ossel | 4.3–4.8; 2.8–2.9 | 3.2–3.3; 2.4 |
| Braking into orbit, coming down | 4.4–4.7 | 3.1–3.2 |
| Landed on Ossel | 10.1 / 12.3 | 7.3 / 9.0 |

Pictures: `test-results/planetkit/flight-desktop-strip.png`, `flight-phone-strip.png` (17 stages each) and one per stage.

**The altitude sweep again** (M1 checks, with the ship and the M2 changes): 0 errors, 0 crack pixels at every view on
both, 0 pop spikes (the pop scan now hides the clouds: flying through a cloud layer is a real change of picture, and the
scan judges the ground). Desktop Medium: 2 m **9.1 ms** (was 10.4), 200 m 6.7, 5 km 5.8, 50 km 5.1, 300 km 3.5, 2,000 km
3.6. Phone-sized Low: 5.7, 3.8, 3.2, 3.0, 2.5, 2.8 ms.

**The 2 m trim:** measured, not guessed — fewer ground triangles (K 1.8 → 1.6, one-level-coarser variants) changed the
2 m frame by only ~0.5 ms; the big costs are per-pixel: the cloud shells over the sky half of the screen (~2 ms) and the
sky pass. Done: Medium and Low draw one cloud shell (High keeps two), clear sky in the cloud shader stops after the first
noise, the moon's finest level matches the planet's spacing. Result 10.4 → 9.1 ms: **still over the 8 ms target**. Next
step if wanted (M6): clouds and sky at half resolution.

Known: the first view now opens on the ground in the ship, so it takes ~16 s to build behind the cover (was ~4 s from
orbit); landed on Ossel is the most expensive view (10 ms desktop) because its close horizon is all fine ground.

## Ship model

The player's skyship is a stout two-seat craft that takes off straight up: 12.97 m long, 8.36 m wingspan, 5.19 m tall,
8,375 triangles, one hand-painted 1024 texture (half size on Low). It has stubby wings, a big rear engine bell, four
downward lift pods (two under the wings, one at the nose, one at the tail), a glass canopy, a hatch on the left and four
legs with round feet. It is built in code (Blender, the Vehicle Kit's shape helpers, clean meshes, a Tabard-style UV
layout) and painted by Codex over a five-view clay sheet, then projected back onto the model — the Vehicle Kit's route.
No fal.ai money was spent.

- **Use it:** `const { group, sockets, size, tris } = await loadShip({ quality })` from `js/shipmodel.js`. Origin on the
  ground between the feet, nose along +z, +x = the pilot's left, metres. `group.userData.setFlame(main, lift)` (0…1) shows
  the rear plume and the four lift plumes. Sockets: `engines`, `lifts`, `feet`, `cockpit` (pilot's eyes), `hatch` (on
  the ground by the left hatch), `bounds`. `js/shipview.js` places it each frame and lights it (sun + sky fill).
- **Files:** `models/ship.json` + `ship.bin` + `ship.png` (+ `ship-low.png`); the clay sheet, the painting and its
  prompt in `ref/ship/`.
- **Rebuild** (from `D:playgroundplayground`; Blender goes through the machine-wide lock):
  1. `node tools/browser-guard.cjs run -- <blender> -b -t 4 --python planetkit/tools/ship/ship_build.py` — shape + UVs;
  2. `python planetkit/tools/ship/ship_views.py` — the five-view clay sheet;
  3. `node planetkit/tools/ship/paint.mjs --again` — Codex paints it (free), with the alignment check
     (`fal-paint.mjs` is the paid fallback: FLUX Kontext, US$0.04, logged as `planetkit-ship`, capped at US$1);
  4. `python planetkit/tools/ship/ship_bake.py ship --size 1024` — the painting onto the model;
  5. `python planetkit/tools/ship/ship_pack.py` — the model files.
  Blender's own Python for the `python` steps; the shape helpers come unchanged from `vehiclekit/tools/blender/vk_lib.py`.
- **Check:** `node --test planetkit/tests/ship.test.mjs`; pictures: `node planetkit/tools/ship/shot.mjs` →
  `test-results/planetkit/ship-*.png`.
- Known: the feet's middle sits 0.6 m towards the tail of the origin; the belly is seen by no paint view, so it carries
  its material's average colour (plainer than the sides); the wing lift plumes reach the ground while landed.

## What M1 does

- **One world, one camera, nothing swapped.** The ground at 2 m and the blue ball from 2,000 km are the same patches
  of the same generator at different detail. Every change of detail is a morph over distance; a split or merge of
  patches changes nothing on screen (tested).
- **Precision:** world positions are full-precision numbers (metres from the planet's centre); the three.js camera
  never moves from 0,0,0 and everything is drawn relative to it, so the ground is steady at 2 m and at 12,000 km.
  One logarithmic depth buffer covers 0.1 m to the moon.
- **The ground:** six cube faces, each a quadtree of 32 × 32 patches built in workers (2 on phones, 3–4 on desktops).
  Patches split by distance, neighbours stay within one level, a patch splits only once all four children are built
  (no holes while streaming), patches behind the horizon are skipped. Each vertex carries its own shape, normal,
  colour and true height *and* its parent's, and slides between them; edges next to coarser patches lock to the
  coarser shape, and a short skirt hangs under every edge.
- **The generator** (`js/planetgen.js`, pure, seeded, no trig — the same numbers in node, a worker and every browser):
  warped continents (~40 % land), ridged mountain belts (peaks ~6–7 km), hills, fine bumps down to 0.75 m; a climate
  per spot (latitude, height, moisture, magic, aura, coast, volcanic) handed to the **Biome Kit's `pickBiome`** — the
  planet's biome map *is* the Biome Kit choosing (36+ of its 46 biomes appear, fantasy ones in patches). Far colours
  are each biome's ground colour. Sea drawn at sea level with the true depth kept, so coasts are sharp at any distance.
- **The moon:** the same patch system with its own generator — dark plains, bright highlands, craters at nine sizes.
- **The air** (`js/atmosphere.js`, `js/shaders.js`): single scattering (air, haze, a little ozone) with a sun-light
  table worked out once, a soft fill for bounced light; the sky as one full-screen pass, the haze on the ground worked
  out per vertex (cheap on phones). Painterly numbers in `data/bodies.json`.
- **Clouds:** two thin shells (2.6 km and 4.2 km), shapes from noise per pixel, lit and hazed by the same air, fading
  when you fly through a layer.
- **Space:** a fixed star sphere with a galaxy band, the sun as a disc reddened by the air, the moon behind the air.
- **Near-ground detail:** a tiling noise picture mixed into the ground within 400 m (Biome Kit planting comes in M3).
- **The camera:** heading/pitch over the local horizon, speed follows height. WASD move, Q / E down / up, Shift faster,
  drag or arrows to look, wheel for height; on a phone: drag to look, the stick to move, pinch or the slider for height.
  Buttons: Descend to the ground (45 s from wherever you are to 2 m), Climb to orbit, Look at the moon, New landing spot.
  Sliders: height (2 m … 30,000 km, log scale), time of day, cloud cover.
- **Tiers** (`js/tiers.js`): Low (phones) / Medium / High — how early patches split, the finest level (0.9 / 0.45 /
  0.22 m between points), workers, pixel ratio, air steps, cloud layers of noise, stars. Phones start on Low; the
  choice is remembered per device.
- **Shader warm-up:** the first view is built behind a cover and every shader warmed (`shared/shader-warm.js`) before
  the page shows; after that there is never another loading screen.

## Files

| File | What it does |
|---|---|
| `js/sphere.js` | the cube-sphere: faces, (face, u, v) → direction, the inverse, patch rectangles and sizes |
| `js/noise.js` | seeded 3D simplex noise with integer hashing only (same numbers everywhere) |
| `js/planetgen.js` | the planet: `heights(dir, spacing)`, `heightAt`, `climate`, `biomeAt`, `colorAt` |
| `js/moongen.js` | the moon: same door, craters + plains |
| `js/chunk.js` | one patch as plain arrays: positions, parent positions (morph), normals, colours, true heights, edge flags, skirts |
| `js/lod.js` | which patches to draw: split rule, morph bands, horizon cull, neighbour masks, build requests |
| `js/worker.js`, `js/pool.js` | building patches off the main thread |
| `js/terrain.js` | one body's patches on the GPU, placed relative to the camera each frame; the shared ground material |
| `js/atmosphere.js` | the sun-light table and the shared air uniforms |
| `js/shaders.js` | GLSL: air, ground, sky, clouds (3D noise: Ashima / McEwan, MIT), stars |
| `js/sky.js` | the sky pass, stars, cloud shells |
| `js/camera.js` | the free-flight camera (full precision) |
| `js/spot.js` | a good starting spot (land near a coast and mountains), seeded |
| `js/page.js` | the review page + `window.planetEye` (state, view, settle, measure, popScan, crackScan, ship, draw, tune) |
| `js/sim/system.js` | the two bodies as physics: gravity, the moon's orbit at any time, its sphere of influence |
| `js/sim/ship.js` | the flight model (pure, repeatable): arcade air → real orbits, ground contact, landing, sphere switches |
| `js/sim/orbit.js` | orbit maths: elements, high / low points, time to them, the path for drawing |
| `js/sim/autopilot.js` | the autopilot (orbit, moon trip, landing) and `flyProgramme` for tests |
| `js/sim/dmath.js` | sin, cos, exp in plain arithmetic (the same last digit in every browser and on a server) |
| `js/flight.js` | the ship on the page: controls, time speed-up, chase camera, instrument numbers |
| `js/shipmodel.js`, `js/shipview.js` | the painted ship model and its placing / lighting / flames |
| `js/sea.js` | the hook for the Water Kit's sea (not wired: the Water Kit is not committed yet) |
| `js/planetpass.js` | the planet pass: drainage → rivers, towns, roads; fast lookups (`riverNear`, `roadNear`, `townNear`) |
| `js/frame.js` | a flat local frame on the sphere (x east, y up, z south) with the drawn ground, biome, water, where not to plant |
| `js/nearplan.js`, `js/near.js` | near chunks: Biome Kit planning in the workers; Tree Kit trees, rocks, props, grass, Fauna Kit animals; far crowns |
| `js/lines.js` | river water ribbons and road ribbons near the camera |
| `js/towns.js` | towns: House Kit near, painted blocks mid, night lights from orbit (also runs as its own worker) |
| `js/sim/env.js` | the world as the flight sim sees it: ground, sea swell, rivers |
| `js/tiers.js` | quality tiers |
| `data/bodies.json` | planet and moon: radius, seed, relief, air, clouds, orbit |
| `tools/sweep.mjs` | the altitude sweep (screenshots, frame times, cracks, pops) |
| `tools/flight.mjs` | the scripted flight in a browser: pad → orbit → moon landing, a picture per stage, frame times |
| `tools/landing.mjs` | the "land near a town" sweep: orbit → the home town, pictures, frame times, cracks, pops |
| `tools/towns.mjs` | pictures of one town at every distance, day and night |
| `tools/ship/` | the ship's Blender build, clay sheet, painting, bake and pack |
| `tools/probe.mjs` | one quick look at given heights |
| `tools/survey.mjs` | land share, height spread, biome shares, generator speed |

## Using it from code

```js
import { BODIES } from '../../planetkit/js/data.js';
import { makePlanetGen } from '../../planetkit/js/planetgen.js';
const gen = makePlanetGen(BODIES.planet);
gen.heightAt([0, 0, 1]);                 // metres above sea level, straight out along +z, full detail
gen.biomeAt(0, 0.5, 0.866);              // a Biome Kit id (null under the sea)
```

The page itself: `window.planetEye.view({ alt: 5000, pitch: -0.2, hour: 18 })`, `await planetEye.settle()`,
`await planetEye.measure(3)` → frame cost with the GPU waited on, `await planetEye.crackScan()`,
`await planetEye.popScan({ from: 400000, to: 3 })`.

## Tests

- `node --test planetkit/tests/` — generator (determinism + fingerprint, parent heights, detail by spacing, land share,
  the biome map is `pickBiome`, colours from the biome table, cube-face seams to the bit), patches (a fully morphed child
  lies exactly on its parent — planet and moon, coarse and fine; no gap next to a coarser neighbour, also across a
  cube-face seam; skirts deep enough), choosing (finest under the camera, neighbours within one level and marked,
  every child vertex fully morphed at the split distance, nothing behind the horizon, split only when built, patch
  budgets per tier).
- `node planetkit/tools/sweep.mjs` — the browser sweep (takes the machine-wide browser lock): desktop 1280 × 720 and
  phone-sized 390 × 844 (Low): screenshots at 2 m, 200 m, 5 km, 50 km, 300 km, 2,000 km and a strip of all six
  (`test-results/planetkit/sweep-<device>-strip.png`), frame cost per height, the crack detector at six views, the pop
  detector over a descent from 400 km to 3 m, zero errors.

## M1 results (2026-12-04, `node planetkit/tools/sweep.mjs`)

Frame cost = one frame with the GPU waited on (`planetEye.measure`, 3 s each), on this PC (RTX 3080 Ti). "Phone-sized" is a
390 × 844 page at 3× on the Low tier **on this PC's GPU — not a real phone** (PLAN.md §5 question 1).

| Height | Desktop 1280 × 720, Medium: ms (p95) · triangles · draws | Phone-sized, Low: ms (p95) · triangles · draws |
|---|---|---|
| 2 m | 10.4 (12.7) · 992 k · 370 | 6.2 (7.9) · 534 k · 203 |
| 200 m | 8.2 (9.9) · 473 k · 167 | 4.5 (6.0) · 232 k · 85 |
| 5 km | 7.4 (8.3) · 260 k · 84 | 3.7 (4.5) · 96 k · 32 |
| 50 km | 6.0 (6.6) · 201 k · 61 | 3.3 (3.9) · 81 k · 26 |
| 300 km | 3.8 (4.1) · 135 k · 35 | 2.6 (3.0) · 60 k · 18 |
| 2,000 km | 4.5 (4.8) · 158 k · 44 | 3.2 (3.4) · 66 k · 20 |

- Cracks: **0** magenta pixels at six test views on both (2 m, 200 m, 5 km, 50 km, 300 km looking down, 1.5 km across).
- Pops: descent 400 km → 3 m in 160 (desktop) / 110 (phone) steps: **0 spikes**; the worst step changed the picture
  1.17× (desktop) / 1.44× (phone) as much as its neighbours (a pop would be several times).
- Errors: **0** on both. First view ready behind the cover in ~4 s.
- **First real-device result (owner, 2026-12-04, his iPhone, Low tier): "very smooth on iPhone at all levels."** There is
  headroom for M2/M3 content on phones; keep measuring each milestone on the phone.
- Pictures: `test-results/planetkit/sweep-desktop-strip.png`, `sweep-phone-strip.png` and one per height.

What it does not do yet (honest list): the ground at walking height is plain (smooth biome colour + a noise picture —
Biome Kit planting, Water Kit sea and rivers arrive in M3); the night side is near black (no moonlight fill yet);
from orbit the land reads paler than the biome colours (the air's haze over tan land); the sea has no waves; on Medium
the desktop frame at 2 m (10.4 ms) is over this plan's 8 ms target — still 60 fps here, but it is the first thing to
trim (fewer triangles near the ground or a cheaper ground haze).

## Credits

3D simplex noise in the cloud shader: Ian McEwan, Ashima Arts and Stefan Gustavson, webgl-noise (MIT licence). The
CPU noise (`js/noise.js`) is our own version of Stefan Gustavson's public-domain simplex noise. Everything else is ours.
