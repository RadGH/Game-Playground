# Planet Kit — one seamless planet, from your feet to orbit

**Status:** experiment, M1 built (2026-12-04): a 600 km planet and its 200 km moon you can view from 2 m up to
30,000 km with no loading screen after the first, no pops and no cracks — cube-sphere ground in morphing patches,
seeded continents, seas and mountains, ground colours from the Biome Kit's own biome choice, air with blue days and
orange sunsets, two cloud layers, stars, the sun and the moon. Plan for all of it (flight, orbits, kits at ground level,
walking, multiplayer): [PLAN.md](PLAN.md).
**Play:** http://localhost:8401/planetkit/ on this PC (phone on the LAN: http://192.168.1.111:8401/planetkit/).
**Next:** M2 — a ship with arcade flight in the air and real orbits above it, the moon on its orbit, flying there and
landing (PLAN.md §3). Waiting on the owner's answers in PLAN.md §5 first (mainly: frame times on a real phone).
**Parked:** everything after M1 (PLAN.md §3, M2–M6). Not a game yet: no ☰ menu, What's new or accounts on purpose.

Owner, 2026-12-04: *"set up an experiment … a truly seamless transition from ground, atmosphere, low orbit, space. Like
No Man's Sky and Kerbal Space Program. No current plan for a game using this system, but it's something I want to nail
down properly."* His answers are in `agent/planetkit-checklist.md`; the plan follows them.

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
| `js/page.js` | the review page + `window.planetEye` (state, view, settle, measure, popScan, crackScan) |
| `js/tiers.js` | quality tiers |
| `data/bodies.json` | planet and moon: radius, seed, relief, air, clouds, orbit |
| `tools/sweep.mjs` | the altitude sweep (screenshots, frame times, cracks, pops) |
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
- Pictures: `test-results/planetkit/sweep-desktop-strip.png`, `sweep-phone-strip.png` and one per height.

What it does not do yet (honest list): the ground at walking height is plain (smooth biome colour + a noise picture —
Biome Kit planting, Water Kit sea and rivers arrive in M3); the night side is near black (no moonlight fill yet);
from orbit the land reads paler than the biome colours (the air's haze over tan land); the sea has no waves; on Medium
the desktop frame at 2 m (10.4 ms) is over this plan's 8 ms target — still 60 fps here, but it is the first thing to
trim (fewer triangles near the ground or a cheaper ground haze).

## Credits

3D simplex noise in the cloud shader: Ian McEwan, Ashima Arts and Stefan Gustavson, webgl-noise (MIT licence). The
CPU noise (`js/noise.js`) is our own version of Stefan Gustavson's public-domain simplex noise. Everything else is ours.
