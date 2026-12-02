# Larkfield: brainstorm on tech and UI (how it's built, and every screen)

Written 2026-12-01 by the tech + UI brainstorm helper. Inputs: `docs/BRIEF.md`, `agent/farm-game-questions.md` (the
owner's answers win), `docs/game-standards.md`, `docs/lessons-from-games.md` (Parts 1, 3 and 4), the genre sheet
`docs/genres/chipsets/farming-life-sim.md`, `playground/CLAUDE.md`, and the code (read-only): biome-styles,
splat-town, biomekit, treekit, housekit, netkit, worldbuild, crowdkit, faunakit, citykit, avatar-3d/tabard, shared/,
the Oathwild, Wyrmroad, Tumblefair and Oddhaven servers, Roverlands vehicles and farming, and `docs/rgs.md`.

How to read it: each decision lists 2-4 options with trade-offs, then **Pick** with a reason, then the full spec.
Numbers that set the feel go into `data/tuning.json` (game-standards §12.3), so every number here is a starting value
the owner can tune. Systems design (crops, prices, friendships, skills) belongs to the systems brainstorm. This file
covers how those systems are **built, synced, drawn and shown**. Where I needed a systems number to size something
(a day's length, a tile size), I say so and treat it as data.

The other brainstorms (systems, people + models) may disagree with this one. The lead merges all three into `PLAN.md`.

---

## 0. Ten decisions at a glance

| # | Decision | Pick |
|---|---|---|
| 1 | Camera | Orthographic 3/4 top-down, **fixed** (no turning), facing north, 50° down. Three zoom steps plus one for driving. |
| 2 | Pixel look | Biome Styles **Pixel Art** pass (4 light bands, Vale 32 palette + reserved light colours, 4×4 dither tied to the world, 1-cell outline) with Splat Town's **whole-cell camera plus sliding by the leftover fraction**. About 12 pixel cells per metre at normal zoom on every device. |
| 3 | World | One **baked valley**, 2.56 × 2.56 km (10 × 10 tiles of 256 m). Built offline by worldbuild + netkit + housekit + biomekit + treekit and committed as data. Server and clients load the same files. Small seeded variations per farm. |
| 4 | Interiors | **Cut away in place** (roof and front walls sink, Oddhaven style), with no separate scene and no loading. |
| 5 | Farm grid | **1 m tiles** on whole world metres. The farm area is levelled flat at bake time. |
| 6 | Vehicles | A **plain arcade car model in pure JS** (no Rapier) that the server and the Worker can run. **Point-and-go** steering (the car drives where the stick points). Rules mean you can never hurt anyone. |
| 7 | Multiplayer | **Oathwild's server skeleton** (hub / world / store / rgs / ops / droplet deploy) running a pure `js/sim`. **Solo runs the same sim in a Worker** (Oddhaven's town-link idea). Moving a solo farm online uploads it to the server. |
| 8 | HUD | Clock + weather pill, ☰, held-item chip, one big context button, touch stick. Money shows only when it changes. Nothing else. |
| 9 | UI tech | Crisp HTML over the canvas. Readable font, pixel-art 9-slice frames at whole-number scale. Live 3D portraits drawn by the main renderer into a hole in the dialog box. |
| 10 | Messages | One toast at a time, at most three waiting, and only for things you can act on now. Everything else goes to the journal and the end-of-day summary. Signs in the world come first (mailbox flag, ripe sparkle, radio). |

---

## 1. Rendering

### 1.1 Camera angle and projection

| Option | For | Against |
|---|---|---|
| A. Classic isometric (yaw 45°, pitch 30°), as in Splat Town | Owner liked Splat Town's play style; looks "game-like" | The farm grid runs diagonally on screen, so tool-on-tile aiming is harder by thumb. W = screen north needs a rotated input. Diagonal rows of crops alias badly in pixels. |
| B. **Facing north, pitch 50°, orthographic** | Farm rows, fences and roads line up with screen pixels (clean pixel art, no stair-step rows). W = up is natural. Faces and fronts of buildings are readable. | Shows only fronts (south faces) of buildings, so backs need care (doors on south sides or cutaway). |
| C. Straight down (90°) | Simplest picking | Tabard characters turn into hats and shoulders. Loses the 3D reason for using the kits. |
| D. Perspective at 50° | Depth feel | Pixels crawl when panning. No steady pixels (biome-styles uses ortho for exactly this reason). |

**Pick B.** Orthographic, yaw 0 (camera looks north, so screen-up = world −z), pitch 50° down from horizontal. The
answer to question 3 was "3/4 top-down ~55°, Splat Town camera, fixed angle", and the owner said "You nailed it".
50° rather than 55° shows a bit more of people's faces at the same height. It is a tuning knob (`cam.pitch`, 45-60).
**The camera never turns.** Turning redraws every pixel and breaks the steady look. Walls between the camera and the
player are handled by the cutaway (§2.6).

Zoom steps (short side of the screen, in world metres, measured on the ground plane across the screen):

| Step | Short side | Used for |
|---|---|---|
| Near | 14 m | close work, interiors, festivals |
| **Normal** | **18 m** | default on foot |
| Far | 26 m | looking around (pinch / wheel / RS) |
| Drive | 30-34 m | entered automatically in a vehicle (eases with speed) |

Portrait phone (390 × 780 CSS px): 18 m across, about 36 m up the screen (≈ 47 m of ground north-south at 50°).
Landscape phone: 18 m up the screen, ~39 m across. Desktop 1400 × 820: 18 m up the screen, ~31 m across. So **every
device sees the same amount around the hero on its short side** (Splat Town's "1.2 × across" rule keeps a tall phone
from seeing less sideways). Zoom changes ease over 0.35 s (`1 - exp(-k·dt)`). Mid-zoom the pixels re-rasterise
(acceptable for a third of a second). There is no free continuous zoom, for that reason.

**Look-ahead:** the camera's aim point leads the hero by up to 2.5 m in the direction they're walking, and the vehicle
by up to 9 m along its velocity (more road ahead when driving). Both ease with `1 - exp(-k·dt)`, k = 4.

### 1.2 Pixel size per device

| Option | For | Against |
|---|---|---|
| A. Fixed 3 CSS px per cell (biome-styles default) | Simple | A phone sees chunkier art than a desktop. On a 4K screen a person is tiny or huge, depending. |
| B. **Fixed world density: ~12 cells per metre at Normal zoom** | Same look on every device. A crop is always ~12 cells wide and a person ~20 cells tall. | The pixel size is a non-whole CSS size on some phones (fine: we size the canvas in device pixels). |
| C. Let the player pick | Flexible | Most never touch it, so it still needs a default. |

**Pick B with a setting.** `cellsShort = 216` cells along the screen's short side at Normal zoom.
`pix = max(2, round(shortSideDevicePx / cellsShort))` in **device pixels**, so the canvas is an exact multiple and every
cell is the same size. Splat Town's rule: the canvas is `lowW · pix` wide and may hang a few pixels past the edge.

- iPhone portrait (1170 device px wide): pix 5, low picture 234 × 507 cells (+2 margin).
- Android 1080p portrait: pix 5, 216 × 480.
- Desktop 1400 × 820 at dpr 1: pix 4, 350 × 205. At dpr 2: pix 8.
- Settings → Graphics → **Pixel size: Chunky (180) · Normal (216) · Fine (270)**. This changes `cellsShort` only.

A person (1.8 m, seen at 50°) is about 20 cells tall at Normal, and a crop tile about 12 × 9 cells. That is the same
scale as a classic 16-pixel-tile farm game with 2× detail, and enough for a Tabard face to read as a face.

Tabard bodies always use their **512² textures** in the world. 1024² is wasted when a head is 6 cells wide, and
dropping it saves phone memory. Portraits use 1024² (§5.13).

### 1.3 Steady pixels while moving (the Splat Town jitter lesson)

Lessons H3 (Splat Town, 2026-11-30): moving the camera only by whole cells made the world jump 1, 1, 2, 1, 2 cells at a
run. The fix and the rule: **move everything, then the camera; never snap the camera without sliding the result by the
remainder; damp with `1 - exp(-k·dt)`; test the screen-space step.**

Larkfield's frame, in this order, every frame:

1. **Input** is read (keys, pad, touch) into one state.
2. **Simulation steps** run for whatever the clock owes:
   - your own hero or vehicle is predicted at the sim rate (1/30 s);
   - snapshots from the server or Worker are taken in.
3. **Drawn positions** are made for everything:
   - your own hero or vehicle is blended between its last two predicted steps (`alpha = acc / DT`, Voidwright
     `smooth.js` snapPrev / blendIn / blendOut), with server corrections faded out by `exp(-dt·14)` (Rogueloot
     `smoothMe`);
   - other players, animals and townsfolk are drawn on the server clock, 100 ms behind (Tumblefair `interp.js`).
     Townsfolk on schedules come from the pure schedule function at the drawn time (§4.4).
4. **Camera target** = your hero's or vehicle's drawn position + look-ahead, damped. This always reads the *drawn*
   position (lessons rule 51), never the raw sim.
5. **Snap and slide:**
   - The screen axes in the world are `R = (1, 0, 0)`, `U = cross(VIEW, R)`, and the cell size is
     `cell = viewShort / cellsShort`.
   - `er = target·R / cell`, `eu = target·U / cell`, `sr = round(er)`, `su = round(eu)`.
   - The ortho camera stands at `R·sr·cell + U·su·cell + VIEW·(target·VIEW)`, with its frustum **one cell wider on each
     side**.
   - The low picture is `(lowW + 2) × (lowH + 2)`.
6. **Render the low picture**, then the screen pass samples `uv' = (1 + uv·low + sub) / (low + 2)` with
   `sub = (er − sr, eu − su)`. Splat Town's blit, copied. Picking (tap a tile or person) maps through the same slide.
7. **The dither is tied to the world, not the screen.** The Bayer index is `cell + (sr, su)` (the camera's whole-cell
   offset), so the dither pattern stays stuck to the ground as you walk. Biome Styles indexes by screen cell, so on a
   moving camera its dither swims one cell per step. Same for any screen-space noise.
8. **HTML overlays** (name tags, the tile marker hint, speech bubbles) are placed from the *drawn* positions projected
   through the same slide, rounded to whole CSS pixels, and decluttered (Tumblefair `declutter.js`).

Things that are still allowed to shimmer: a moving thing's own pixels as it slides past still ones (that's pixel
art), and the re-rasterising during a zoom step.

**Test (day one):** `tests/smooth.test.mjs` is pure. It feeds the camera chain uneven frame times (30 / 60 / 144 Hz and
jittery ones) at walk, run and drive speeds and asserts that a still world point's on-screen position changes by a near-constant
step (≤ 1 screen px from frame to frame). `tests/ui/smooth-browser.mjs` reads `window.larkfield.cam` every frame while
walking with the real W key (Voidwright `smooth-check.mjs`). It's one heavy browser job, run through `browser-guard`.

### 1.4 The pixel pass itself

Start from `biome-styles/js/styles/pixel.js` + `post.js` + `patch.js` + `maths.js`. The README says "a kept style moves
into a shared module". **Larkfield is the first game to keep it**, so the lead moves `patch.js`, `post.js`, `maths.js`
and `styles/pixel.js` into `biome-styles/js/shared-style/` (or `shared/pixel-style/`) behind a small door, and Biome
Styles imports it back. No copy in the game (lessons rule 45).

What the pass does, in order:

- **Scene:** linear light into a half-float target at low resolution, with depth.
- **Band patch:** 4 light bands (`uBands`), shade tint, lit tint. These are uniforms, so day and night only change
  numbers.
- **Clean-up:** NaN / infinite clamp, cap at 6 (lessons rule 87). Glowing lamps and moon glints are the
  brightest things we draw.
- **Grade:** palette match in OKLab with ordered dither (Soft = 0.6), then the 1-cell outline from depth (ink weight
  per kind: grass 0, leaves 0.4, ground 0.55, props / people 1).
- **Palette:** Vale 32 by day. **Night uses the same 32 entries shifted** (§1.5), and **four reserved light colours**
  that are never remapped: lamp amber `#ffbe6e`, window warm `#ffd890`, moon silver `#dfe8ff`, lightning white.
  Without them, a lamp in a dark street lands on the nearest dull ochre and the night loses its sparkle.
  Settings → Graphics → Colours: Palette (default) · Full colour (the dithered 32-level mode).
- **Materials tagged by kind:** biome-styles asks the kits for `material.userData.kind` ('leaf' | 'bark' | 'rock' |
  'ground' | 'grass' | 'water' | 'glass' | 'lamp'). Larkfield needs that tag (biome-styles guesses from names today),
  so it goes into the kits as part of building this game.

UI text never goes through the filter. Every word, number and icon is HTML (§5.0).

### 1.5 Day and night lighting

The day clock comes from the sim (§4). Copy Thousandvale's `js/client/daynight.js` (pure: `nightness`, `sunDirection`,
`skyAt`, `timeName`, `clockText`, `carriedLight`) as `js/sim/sky.js`, so the server and tests can ask "is it dark?".
Shape it for a valley:

- **Sun arc:** rises in the east (+x) at 6:00, peaks south at 13:00 at an elevation set by the season (spring 55°,
  summer 68°, autumn 45°, winter 30°), sets west at 20:00 (summer 21:00, winter 18:00). Shadows sweep visibly across
  the farm through the day, so the light alone tells you the time.
- **Moon arc:** opposite side of the sky, with phases from the calendar (8 phases over a season). Full moon nights are
  brighter. The arc is tuned to cross the reflected view direction (below) for a few hours most nights.
- **Light colour table** (`data/sky.json`, keyed by hour, eased): dawn rose-gold, morning pale yellow, noon white,
  golden hour amber, dusk violet-pink, blue hour, night blue-black with silver moonlight, plus weather multipliers from
  `sceneTargets(cond).light / sky`.
- **Night palette:** the 32 palette colours slide toward a moonlit set (cooler, darker, lower saturation). Each entry
  has a hand-picked night twin in `data/palettes.json`; between them we lerp the *uniform values* (no shader rebuild,
  rule 29). So the art still looks like pixel art at night instead of the day palette mapping everything to its three
  darkest colours.
- **One shadow light**, the sun by day and the moon by night (cross-fade around dusk and dawn at intensity zero, then
  swap direction). The light object is never added, removed or hidden (rule 29). The shadow box follows the snapped
  camera in whole shadow texels so shadows don't crawl either.

**Lamps and windows at night:**
- **Street lamps:** copy Oathwild `render/lamps.js`. One `Points` draw for every lamp's glass, one instanced additive
  disc draw for every pool of light, and 0 / 2 / 3 real point lights (Low / Med / High) that jump to the nearest lamps.
  The lights are made once and never added or removed. At low resolution the pools become stepped rings: that is the
  pixel look, and it's good.
- **Windows:** the House Kit has no night windows today. Add one thing to the kit: an **emissive mask channel in the
  atlas** (window panes = 1) and a shared uniform `uHkNight` (0..1) on its one Lambert material. Each house gets a
  random "lights on" schedule as a per-vertex attribute (seeded, baked into the chunk mesh): a value for when it goes on
  and when it goes off. One material for all houses, no draws added. Windows of buildings the player owns light up when
  someone is inside.
- **Car headlights:** two additive cone decals on the ground (instanced, one draw for all cars) + the lamp glass in the
  reserved amber. They turn on automatically at dusk and in rain or fog.
- **Carried light:** a lantern / flashlight item (era: battery torch) uses the same pooled-light trick, one light
  reserved for "you", never toggled, intensity only.

**Moonlight reflected on water in a top-down, pixel-art view.** The owner asked for it. The sky is never in view from
above, so the water is where the sky "is". How:

| Option | For | Against |
|---|---|---|
| A. Planar reflection render (second camera, mirrored) | True reflections of trees and the moon | A second scene draw, too expensive on phones. In ortho the mirrored camera sees mostly ground. |
| B. **Analytic sky in the water shader**: reflect the view ray off the rippled normal and evaluate the sky function (gradient + stars + moon disc + glow) along it | One pass, no extra draw. Sky colour and the moon appear on every pond. Cheap. | No reflected trees or houses. |
| C. A painted glitter sprite | Easy | Fake-looking, doesn't move with the moon |

**Pick B, plus shoreline darkening.** The water material (start from Oathwild `water-look.js`: Fresnel sky, depth
foam, ripples) gets `skyAt(dir)` as GLSL (the same function the sky table uses, so dusk on the water matches dusk
light on the land).

- With the camera fixed at 50°, still water reflects the sky at 50° elevation to the north. The ripple normals spread
  that into a band. When the moon is near that part of the sky, a **broken path of bright 1-cell glints** forms on every
  lake, river and puddle and drifts as the moon moves.
- The glints are brighter than 1, so they survive the palette as moon silver (reserved colour). The ripple noise is tied
  to the world, so glints don't swim with the camera.
- Stars reflect as rare single cells on calm water.
- By day the same code gives sky blue water, golden hour copper and grey storm water.
- A faint dark "reflection" of the bank (a depth-based edge darkening within 1-2 m of shore) sells the mirror without a
  second render.
- Night fishing on a full-moon lake should look special. This is how.

### 1.6 Weather visuals: the interface we expect

Helper I is building `biomekit/js/weather.js` (pure, exists, WIP) and `biomekit/js/weather-scene.js` (three.js, not
written yet). What exists:
- `createWeatherState({ kind, seconds, rates, wet, snowCover, dryness })` with `.set`, `.update(dt)` and `.conditions`;
- `sceneTargets(cond)` → `{ wind, trees{wet,snow,dry}, ground, grass, light, sky, precip, debris }`;
- `forecast({ climate, seed, days, startDay, startSeason })`, `outlook`, `weatherAt(year, t)` and
  `farmDay(rec, { soil, watered })`;
- Tree Kit `createWeather(scene, {...})` for rain, splashes and lightning, and `wind.setFromWeather / setSnow / setWet /
  setDry`.

**Larkfield uses it like this (please build to this shape):**

```js
// SERVER / WORKER (pure): the farm owns one forecast year per season, from the farm seed.
const year = forecast({ climate: 'temperate', seed: farm.seed, days: seasonDays * 4, startSeason: 'spring' });
const today = year[day]; const w = createWeatherState({ kind: today.kind });   // eases between kinds within the day
weatherAt(year, t)                        // → kind at this hour (a storm can roll in at 15:00)
farmDay(rec, { soil, watered })           // at day end, per field → growth / frost / wilting notes (sim owns it)
// wire: { kind, next, t0, t1, wet, snowCover, dryness } — a few numbers, sent when they change

// CLIENT:
const ws = createWeatherScene({
  scene, renderer, wind, quality,                       // Low on phones
  heightAt, waterAt,                                     // from the baked terrain (§2)
  view: 'ortho-top',                                     // NEW: tells it the camera never sees the horizon
  cellMetres: () => cell,                                // NEW: pixel cell size → streak width ≥ 1 cell
  area: () => ({ x0, z0, x1, z1 }),                      // NEW: only fill what the camera sees (+ margin)
});
ws.update(dt, { conditions, wet, snowCover, dryness, camera, flash });   // every frame, numbers only
ws.uniforms   // { uWet, uSnow, uDry, uFlash } — one shared set, added to ground / House Kit / Tabard materials
```

What the pixel filter needs from it (the three "NEW" items above, written as asks for helper I / the lead):
1. **`view: 'ortho-top'`:** no sky dome and no horizon fog. Instead, fog is a *ground-level drifting layer*: world-tied
   noise, thicker in low ground and over water, mixed in before quantising. Distance fog means nothing in ortho.
2. **Streak size in cells:** rain streaks at least 1 cell wide and 3-6 cells long, slanted by the wind. Snowflakes are
   1-cell points (2 cells near the camera layer). Splash rings are 1-2 cells on ground and water. Anything thinner than
   a cell vanishes in the low picture (biome-styles' weather row must check "rain visible at low res").
3. **Fill only the view box:** precipitation spawns in the ortho camera's world box + 4 m, moving with it (an
   oblique top-down camera sees ground, not sky, so the volume is a slab over the ground, not a cylinder round the
   camera).
4. **Lightning:** a uniform flash that lifts exposure for 2 frames and briefly swaps to the full-brightness palette.
   Settings → Accessibility → "Calm lightning" caps it. A strike on a tree is a **sim event** (the server picks the
   tree, the tree turns into `stump_broken` / `fallen`, there's firewood to collect).
5. **Heatwave:** warm palette shift + parched ground (`dryness`) + a slow 1-cell heat shimmer *only over roads and
   tarmac* in the full-size screen pass (it moves pixels, so keep it small).
6. **Drought:** `trees.dry`, `grass` tint, cracked ground decals on dry fields (Larkfield draws those, from farm state).
7. **Wet:** puddles (`puddleMask`, world-tied), darker soil, shiny roads. Watered farm tiles use the *same* dark-soil
   look, so rain visibly waters the field (the genre's "field shows work").
8. **Snow:** `snowCover` on ground, roofs and trees (`uTreeSnow.x`). Crops under snow in winter are only the
   winter-hardy ones (systems decide).
9. **Cloud shadows:** Oathwild `atmos.js` cloud shadows (world-tied, drifting with the wind). In top-down they're the
   best "it's a cloudy day" signal.

The radio / TV forecast reads `outlook(year, today, 3)` with `forecast.sure` (so "60% chance of rain" is honest, and
"usually right", answer 8, comes from `forecast.right`).

### 1.7 Performance budget (mid phone)

The fixed top-down view is a gift: a portrait phone sees ~18 × 47 m of ground. Almost nothing is far away.

| Budget (phone, Low) | Target | Ceiling |
|---|---|---|
| Draw calls (incl. shadow pass) | 90 | 140 |
| Triangles in view (incl. shadow) | 180k | 300k |
| Low picture | ~235 × 510 cells | — |
| Full bodies (Tabard) | 10 | 14 (Oathwild `budget()` nearest first) |
| JS per frame | 5 ms | 8 ms |
| GPU memory | 250 MB | 350 MB |
| Shader programs compiled after load | 0 | 0 (warm at load, lessons rule 29) |

Desktop Medium may double draws and triangles. High adds real lamp lights, splashes and the puddle mirror.

How we stay in budget:
- **Render chunks of 64 m** (4 per worldbuild tile). Per chunk:
  - one ground mesh (2 m grid, skirts) with the farm tiles drawn as a texture splat (§2.5);
  - one merged House Kit mesh (its 48 m merge becomes 64 m to match our grid);
  - one merged fences / roads / props mesh.
- **Instancing:** trees go through Tree Kit `makeForest` per 64 m block (one draw per species × look × part); Biome Kit
  props one draw per kind × look; crops one instanced draw per crop × stage across all loaded chunks; animals one per
  kind; birds one per flock.
- **Streaming:** keep chunks in a 5 × 5 ring (320 m) around the camera, build at most one chunk per frame (5 ms
  average, 40 ms worst on desktop per worldbuild: spread the worst case over frames), and prefetch along a vehicle's
  velocity (at 18 m/s you cross a chunk in 3.5 s).
- **Shadows:** only from things within the camera box + 12 m (the shadow box). Trees cast with tuft-shaped depth
  material (Tree Kit already).
- **No distance LODs needed for houses** (nothing is far in this camera). Trees use `quality: 'low'` on phones.
- **Every quality setting thins only what nothing collides with** (lessons rule 22b): grass, flowers, birds, small
  critters, splashes.

### 1.8 What the filter does to UI text

Nothing, because UI isn't drawn in WebGL. Rules:
- every word is HTML at device resolution, above the canvas;
- world labels are HTML placed on whole CSS pixels;
- icons are SVG or pixel-art PNGs drawn at whole-number scale with `image-rendering: pixelated`;
- **no text inside textures** (shop signs in the world are pictograms; their names are on the map and in a small HTML
  label when you stand near the door).

---

## 2. World

### 2.1 Size

| Option | Size | For | Against |
|---|---|---|---|
| A. Small (1.2 × 1.2 km, worldbuild `valley-small`) | builds in 4 s | Easy to fill | Not "LARGE". Vehicles have nowhere to go. |
| B. **Medium-large: 2.56 × 2.56 km** (10 × 10 tiles of 256 m) | ~6.5 km² | Big enough that driving matters (crossing takes ~2.5 min by car, ~11 min on foot at 4 m/s). Small enough to fill densely and test. ~12.5 MB of tiles. | Needs streaming (we have it) |
| C. 4 × 4 km (Oathwild sample) | 16 km² | Huge | 40 s builds, 37 MB of tiles. Empty stretches. Townsfolk spread thin. |

**Pick B.** Walking speed 4 m/s (run, the default), 2.2 m/s (walk). Car 18 m/s top, truck 15, tractor 9, jeep 17
(off-road grip). A day is about 15 real minutes (answer 6 default). Driving from the farm to the far coast market
(~2 km) takes ~2 real minutes. Worth it for a better price, and it doesn't eat the day.

### 2.2 Regions (proposal; the systems brainstorm names and fills them)

```
 N  ┌──────────────────────────────────────────────────────────────┐
    │  HIGH WOODS (forestry, giants 35-50 m)    │   RIDGE + LOOKOUT │
    │   ~ old logging road (locked: Bridge)     │   (locked: Road)  │
    │──────────────── river (from NE hills) ────┼──────────╮        │
    │  ORCHARD HILLS (W)     │  THE FARM        │  LAKE    │ HILL   │
    │  (locked: Road         │  ~260 × 220 m    │  (fish,  │ PASTURE│
    │   project; fruit,      │  + farmhouse     │  boats,  │(animals│
    │   honey, buyers)       │  + yard + barn   │  cabin)  │ buyers)│
    │────────────────────────┼─ county road ────┼──────────┴────────│
    │  MEADOWS + MILL (river)│  THE VILLAGE     │  RAIL STOP (locked:│
    │  (forage, mill buyer)  │  square, shops,  │  Rail project) →   │
    │                        │  market hall,    │  "city buyers"     │
    │                        │  town hall, clinic│ by freight        │
    │──────────── highway to the coast ─────────┴───────────────────│
    │  COAST: harbour hamlet, fish market, cannery (locked: Bridge  │
    │  over the estuary), beach forage, sea fishing, lighthouse     │
 S  └──────────────────────────────────────────────────────────────┘
```

- Farm: ~260 × 220 m (≈ 57,000 tiles). Starting state: a 40 × 30 m cleared field, the rest scrub, saplings, big trees,
  stumps, field stones and weeds to clear over the seasons. The systems brainstorm decides farm-clearing rules (no
  mining: stones are *hauled*, not mined).
- Village: ~400 m south-east of the farm gate on the county road, built with House Kit `planSettlement` presets
  **farming-village** and **market-town** (helper H is building those right now) — not the Oathwild walled town.
- Locked areas sit behind real obstacles drawn in the world: a broken bridge, a washed-out road, a fenced rail yard.
  Each is a town project (§5.16). Unlocking changes the **baked world data's state layer** (§2.3), never the bake.

### 2.3 Generated or authored?

| Option | For | Against |
|---|---|---|
| A. Generated per save seed | Every farm is different | Townsfolk homes, schedules, dialogue places and festival spots move around. Untestable at writing time. Server and client must regenerate (10-40 s). |
| B. One hand-authored map | Full control | Weeks of placement by hand. No kits reused. |
| C. **One baked valley from the kit pipeline with a pinned brief, plus small seeded variations per farm** | Kits do the heavy lifting. Places are stable, so people, festivals and quests can name them. Tests run against the real map. Server and clients load files instead of generating. | Every farm shares the valley (that's the genre: the town is the town) |

**Pick C.** Pipeline, all pure, run by `tools/bake-world.mjs` (Node, one heavy job, never during browser tests):

1. **worldbuild** `runPipeline(brief, { seed })` with `data/world/brief.json`:
   - 2.56 km bounds and a **pinned map** (worldbuild `pin.js`) of the region layout above;
   - themes `farmland` / `oldwood` / `coast`;
   - the river from the NE, the lake, the estuary;
   - places: the farm, the village, the mill, the harbour, the rail stop, the lookout.
   - It produces terrain heights (2 m), water, biomes (4 m), regions, places and fields.
2. **netkit** `planNetwork({ terrain: terrainFrom(...), towns, rivers })` for the road layer, with **tiers mapped to the
   era** (§2.4) and crossings from House Kit bridge kinds (the broken bridge is a crossing whose `spec` has a `broken`
   state that is closed until its project is done).
3. **housekit** `planSettlement` (farming-village, market-town, farmstead presets) + `planFarm` for the neighbour
   farms. **The player's farm buildings are not baked**: they're farm state (§2.5), drawn by the same kit at run time.
4. **biomekit** `planRegion({ biomeAt, bounds, seed, avoid })`, one call per tile, seeded by tile. It gives trees,
   shrubs, rocks, props and `colliders`, avoiding roads, plots, the farm's field area and every House Kit footprint
   (lessons rules 24-25). Trees through Tree Kit species with sizes per lessons rule 74.
5. **Bake out:**
   - `data/world/map.json` (places, regions, roads, crossings, lights, spawn points, shop doors, NPC anchor spots);
   - `data/world/tiles/*.wbt` (worldbuild `writeTile`: heights, water, biome, region);
   - `data/world/scatter/*.json` per tile (trees, props, colliders);
   - `data/world/towns.json` (House Kit descriptions);
   - `data/world/hash.json` (one hash per file, for cache-busting pictures, lessons rule 29).
   Committed to git, so the server never runs the kits.
6. **Missing piece to build:** `worldFromTiles` (the tile reader that the worldbuild report says doesn't exist yet).
   Larkfield's `js/world/terrain.js` reads the tiles into the same query interface as worldbuild's `bakedTerrain`:
   `heightAt`, `waterAt`, `biomeAt`, `roadAt`, `regionAt`, `walkable`.

**Per-farm variation** (seeded by the farm seed, applied on top of the bake, never moving a building or path):
- which scrub, stones and stumps cover the farm at the start;
- forage spawns;
- the weather year;
- fish shadows;
- birds' favourite perches;
- which side of the farmhouse the pet's bed is on.

**State layer** (saved per farm, sent on join, small): cleared / felled trees by id, regrowth timers, opened projects
(bridge fixed → its crossing's `open: true`, the road's barrier removed, colliders updated), placed farm buildings,
fences and paths the player built.

### 2.4 Roads for cars and trucks

netkit's tiers are medieval-era cobbles. Larkfield needs the same network with modern surfaces (an addition to
netkit, not a game-side copy — "town pieces go in the kits"):

| netkit tier | Larkfield road | Width | Max grade | Surface | Who |
|---|---|---|---|---|---|
| highway | county highway | 7 m | 7% | tarmac, painted centre line | cars, trucks, bus, delivery truck |
| road | village road / lane | 5 m | 10% | tarmac in the village, gravel outside | all vehicles |
| track | farm track | 3.5 m | 14% | dirt with grass centre strip | jeep, tractor, truck at low speed |
| path | footpath | 2 m | 22% | worn grass / boardwalk | people only (vehicles may cross, slowly) |

- The village keeps a cobbled market square and lanes (medieval styles may stay, answer 1).
- Driveways: every House Kit plot with a garage or yard gets a 3 m spur.
- Parking: marked bays (decals) by shops, the market hall and the rail yard. Buyers' docks (a loading bay with a
  painted box) are where you sell from a truck.
- Bridges: netkit crossings. The drawn deck is the driven deck (lessons rule 22: one height list, and the test walks
  and drives every bridge both ways along three lines).
- Off-road: any vehicle can leave the road. Grip and top speed fall by surface (grass 0.8, mud 0.55 for cars, 0.9 for
  the jeep / tractor, sand 0.6). Fields are driveable; crops are not crushed (the tractor works them, other vehicles are
  slowed to walking speed over planted tiles and leave them untouched — never punish a mistake you didn't see).

### 2.5 Farm plot grid

| Option | For | Against |
|---|---|---|
| A. 0.5 m tiles | Fine detail | 4× the state, and tiny targets on a phone |
| B. **1 m tiles** | 12 × 9 cells on screen: a good thumb target with the tile marker. Maps 1:1 to whole metres. Tractor implements cover 3 tiles. | Big crops (pumpkin, corn) look crowded in one tile: they may draw over neighbours (looks only) |
| C. 2 m tiles (the terrain grid) | Matches the ground mesh | Too coarse for a garden, 24 cells per tile |

**Pick B.**
- **Farm origin** `(fx0, fz0)` = the farm rectangle's north-west corner, on whole metres. Tile `(i, j)` covers world
  `[fx0 + i, fx0 + i + 1) × [fz0 + j, fz0 + j + 1)`. The tile under a point is `floor(x - fx0), floor(z - fz0)`.
- **Ground under the farm is levelled at bake time** in terraces (a few large flat steps with low stone walls between
  them where the land falls; lessons rule 76c keeps relief elsewhere), so every tile is flat and the tile marker never
  floats.
- **Tile state** is typed arrays of `W × H` (`Uint8` soil kind, tilled, watered today, fertiliser; `Uint16` crop id;
  `Uint8` stage, days in stage, quality seed; `Uint8` debris kind), plus sparse maps for sprinklers, scarecrows, paths
  and placed objects. The save is RLE + base64 (a fresh farm is mostly zeros: ~3 KB).
- **Drawing soil:** a `W × H` data texture (one texel per tile: tilled / wet / fertilised / snow) sampled by the
  farm's ground shader with a tile-edge mask, so tilled soil has crisp tile borders in pixels. When a tile changes,
  one texel changes, with no mesh rebuild.
- **Drawing crops:** per crop × stage, one instanced mesh (the systems / models brainstorm makes the models; each is a
  small textured low-poly plant, rule 77). Ripe crops get a 1-cell sparkle twice a second (an instanced point draw):
  "a ripe crop looks ripe".
- **Tile marker** (genre "tool-on-tile"): a 1-cell outline of the tile the held tool will hit, drawn in the 3D scene
  (crisp in the pixel pass), white when valid, red with a cross when not. On a phone the target is the tile in front of
  the hero in the stick's last direction. When you hold the action button the hero walks the row and works each tile.

### 2.6 Interiors

| Option | For | Against |
|---|---|---|
| A. Separate small scenes behind a fade (classic) | Cheap, any size inside | Co-op: friends vanish into a loading screen; doors need a scene switch; townsfolk schedules indoors need a second world; breaks "one world" saves |
| B. **Cutaway in place** (Oddhaven): roof and the walls facing the camera sink in the vertex shader, the interior is drawn from a plan | One world: friends see you inside, NPCs walk in and out on their schedules, no load. Works with our fixed camera (the south wall + roof are the only ones in the way). | Interiors are limited to the building's footprint. Needs an interior plan per building type. |
| C. Peek-through (roof only fades) | Simple | Walls hide the floor at 50° |

**Pick B.**
- Copy Oddhaven `js/sim/interior.js` `planInterior({ id, kind, w, d, floors, doorX })` (pure, seeded) and
  `js/client/interior-view.js` (one merged mesh per open floor; wall cut to knee height in the shader; rooms unlit by
  the sun, lit by their switch and the time of day as a uniform) into `js/world/interior.js` and
  `js/client/render/interior.js`, adapted to House Kit footprints.
- The House Kit gets a `doors` list per building (it has door positions) and `cutTag` per building in the chunk mesh,
  so `setCut(tag)` sinks that building's roof and south wall (the vertex shader matches the tag; nothing is rebuilt).
- Cut when *any local player* is inside. Remote players inside a building you're not in: you see the roof, and their
  name tag shows over it with a small "inside" glyph.
- Big interiors (market hall, town hall, general store, the clinic, the barn, the coop) are just bigger plans. Multi-floor:
  only the farmhouse upgrade and the inn have a second floor (stairs swap the cut floor).
- Interiors are **furnished from data** (`data/interiors/*.json`: shop counters, shelves, beds, TV, radio, stove,
  dresser, shipping desk). Interactive things are spots with a verb (the context button names it: "Watch TV", "Cook",
  "Sleep", "Change clothes").

### 2.7 Collision and the walk grid

One pure module `js/world/walk.js`, imported by the sim (server and Worker) and by the client's prediction. Same rules
everywhere (lessons rule 22):
- **Ground:** `heightAt` (bilinear on the 2 m grid). The farm is flat. Steps up to 0.6 m are walkable (a kerb, a
  porch). Steeper is a wall.
- **Water:** shallow water (< 0.5 m) is wadeable at half speed with splash sounds. Deeper water is a wall on foot
  (no swimming in v1; a rowing boat on the lake is a vehicle).
- **Circles:** trees (trunk radius by age, Tree Kit `trunkHit`), rocks and props (Biome Kit `colliders`), animals and
  people (crowd radius 0.35 m).
- **Boxes:** House Kit `boxes`, interior walls with door gaps, fences (thin boxes, gaps at gates), parked vehicles
  (oriented boxes).
- **Spatial hash** of 8 m cells over static colliders, built once per tile at load. Dynamic bodies go through
  `shared/crowd.js` `resolveOverlaps` (heroes `fixed: true`, never pushed by NPCs, lessons rule 93).
- Pathing for NPCs: a coarse 2 m grid A* inside a region + the road graph between regions (Oddhaven `rails` / lanes
  idea). Precomputed at bake: `data/world/nav/*.bin` per tile.

---

## 3. Vehicles

### 3.1 Physics model

| Option | For | Against |
|---|---|---|
| A. Roverlands' Rapier vehicles, owner-simulated | 23 vehicles exist, tractors with seed drill / bowser / produce trailer, hitching, a real farm loop | Rapier is 4.3 MB of WebAssembly (~1 MB gzipped) and heavy on a phone. The owner's browser decides where the car is, so the server can't keep "never hurt anyone" honest. Jumps and flips don't belong in a cosy farm game. |
| B. **A small arcade model in pure JS**, shared by the sim and the client's prediction | Tiny. Runs on the server and in the Worker. Deterministic. "Can't hurt anyone" is a rule, not a hope. Exactly the feel we want (no flips, no crashes). | We write ~400 lines. Trailers are a simple follower model. |
| C. Cars on rails | Trivial | Not driving |

**Pick B, borrowing Roverlands' ideas and data, not its engine.** `js/sim/vehicle.js`:
- **Body:** a 2D bicycle model (wheelbase, max steer, steer rate `st.rate` 3/s, the same speed falloff as Roverlands
  `speedFalloff(0.6)`) on the heightfield.
- **Height and tilt:** pitch and roll come from four wheel-contact heights (looks only: a gentle lean on slopes; it
  never tips).
- **Speed and grip:** acceleration, braking and top speed per vehicle and per surface grip (§2.4). A grip circle gives a
  small, safe slide on gravel. There's no handbrake drift: it's a farm.
- **Fixed step:** 1/30 s in the sim. The client predicts its own vehicle at the same step and draws between steps.

### 3.2 Steering for few buttons

| Option | For | Against |
|---|---|---|
| A. Classic (gas, brake, left, right) | Familiar on keyboard / pad | Phone needs 3-4 buttons (owner: very few buttons); relative steering in top-down confuses people when the car faces down the screen |
| B. **Point-and-go**: the stick (or WASD) says *where* to drive; the car turns toward it and goes; pulling the opposite way from slow → reverse | One stick, zero extra buttons. Matches "W = screen north" (game-standards §1). Oddhaven's top-down drive already works this way. | Fine three-point turns are a little vaguer (fixed by reverse-on-opposite and slow speeds near walls) |
| C. Tap-to-drive (tap a spot on the map) | Even simpler | Feels like a taxi, not driving |

**Pick B as the default on every device, with A as an option.** Details:
- **Stick length = throttle:** half push cruises at 50%, full push goes flat out.
- **Turning:** the car turns toward the stick direction at its steer rate. Within 100° it drives forward. Beyond 100°
  of the car's heading, from under 3 m/s, it reverses (and the reversing lights show).
- **Release = gentle brake to a stop** (no rolling away). **Action button while driving = context:** "Get out" when
  stopped, "Hitch" near a trailer, "Lower / Raise" with an implement, "Horn" otherwise. Holding it at speed = brake.
- **Keyboard:**
  - WASD / arrows = point-and-go (8 directions, eased);
  - Space or E = the action (Get out, Hitch, Lower / Raise);
  - Settings → Controls → Driving: **Point and go** (default) · **Classic** (W gas, S brake / reverse, A / D steer).
- **Controller:** left stick point-and-go. RT / LT are throttle / brake in Classic. A = action, B = horn.
- Driving assistance in point-and-go: steering eases into lanes when you're within 1 m of a road edge at speed (a gentle
  pull to the road's centre line, tunable, off in Classic).

### 3.3 Getting in and out; passengers in co-op

- Walk to a vehicle and the context button says **Get in**. You take the driver seat if it's free, otherwise the
  nearest free seat.
- Seats come from data (`data/vehicles.json`, same fields as Roverlands' seat list):
  - pickup: 2;
  - jeep: 4;
  - box truck: 2 + cargo;
  - tractor: 1 + 1 buddy step;
  - bus (town project): NPC-driven, a ride by ticket.
- **Co-op passengers:** another player presses Get in and becomes a passenger. The driver drives; passengers' stick does
  nothing but their action button can **Change seat** (to driver when it's free) or **Get out**, which only works when
  the vehicle is slow (< 2 m/s). A passenger's camera follows the vehicle. Passengers can open menus freely.
- **Bodies:** Tabard `Driving_Loop` (driver) and `Sitting_Idle_Loop` (passengers), both already in `anims.glb` though not
  yet named in `CLIPS`. They get hips pinned to the seat and hands on the wheel with Roverlands' rider fit. Open
  vehicles (jeep, pickup bed seats, tractor) show riders. Closed ones show the roof (camera from above).
- **Get out:** to the nearest free standing spot on the driver's side, else the other side, else behind. Never into a
  wall or water.

### 3.4 Towing, trailers and attachments

- **Trailers** (a one-axle follower):
  - the hitch point follows the tow ball and the trailer's yaw turns toward it (the classic single-axle trailer
    formula);
  - jack-knife is capped at 80° (it slows the vehicle instead);
  - reversing with a trailer is assisted (the trailer steers to point where the stick points behind you, the opposite
    of a real trailer — friendlier).
  - Hitch: reverse within 1.5 m of a tongue and the context button says **Hitch** (Roverlands' T hitch). Unhitch: same
    button when stopped.
- **Tractor implements**, mounted at the back (from Roverlands' farm loop: seed drill, water bowser, produce trailer,
  mower; plus tiller and harvester head). Each works a **3-tile strip** behind the tractor while lowered. The context
  button is **Lower / Raise**. The sim applies the implement to each tile its strip crosses that step (the same
  function a hand tool calls, once per tile). One code path for crop rules, whoever does the work (Oddhaven's "same
  steps for sim and player").
- **Carrying crates:**
  - Crates are sim things with contents (an item stack + quality). You pick one up with the context button (carried
    over the head with Tabard `Push_Loop` / carry pose, speed × 0.8).
  - Walk to a truck bed or trailer and press **Load**. Beds have slot grids (pickup 6, box truck 16, flatbed trailer
    12, produce trailer = bulk).
  - **Load all** appears when you park beside the farm's packing shed, which holds full crates.
  - Selling from a truck: park at a buyer's dock and the context button says **Sell load** (opens that buyer's shop on
    the Sell tab with the load listed first, §5.11).

### 3.5 Smooth drawing between sim steps

Lessons rules 28 / 51, H3:
- **Own vehicle:** predicted at 1/30, drawn blended between steps, corrections faded `exp(-dt·14)`.
- **Others:** interpolated 100 ms behind on the server clock.
- **Camera:** follows the drawn pose (§1.3). Wheels spin from drawn speed. Steering wheel and body roll come from drawn
  values.
- **Trailers:** drawn from the drawn hitch so they never lag their tractor.
- **Measured** with the smooth test at drive speed (18 m/s ≈ 1.6 cells a frame at 60 Hz: exactly the speed that jittered
  in Splat Town).

### 3.6 Parking

- A vehicle stays exactly where you leave it (saved in farm state with position, yaw and trailer).
- **Garage → Bring it home** (§5.20) puts it back on its farm bay at the next morning (no fuel, answer 10), or at once
  if nobody is looking at either spot.
- If a vehicle is left on a road for a night, it's moved to the nearest verge (nobody gets blocked).
- Townsfolk vehicles (delivery van, bus, the vet's truck) park in their own bays.

### 3.7 People and animals: never hurt, they step aside

Rules in the sim, not in the client:
1. **Bubble ahead:** each step, the vehicle checks a box from its front bumper out to its stopping distance
   (`v² / 2·brake + 1 m`), as wide as the vehicle + 0.6 m.
2. **People and animals in the bubble get a step-aside move:** crowd `avoidVelocity` toward the nearer side of the road
   (pets and townsfolk do a little hop-step animation), at least 1.2 m clear.
3. **The vehicle slows so it can always stop short.** Its speed is capped by `sqrt(2·brake·(gap − 0.5))` toward any body
   in the bubble. **Contact never happens.** If it would (a player walks straight into a stopped car), the car is
   `fixed` and the walker slides round it (`resolveOverlaps`).
4. A friendly **horn** plays automatically once per person when the car had to slow sharply (no penalty, no message).
5. **Other vehicles:** soft bump (both slow, a "thunk", no damage). Walls, trees, fences: stop with a bump sound.
6. **Herd animals on a road:** the herd moves off together (crowd `herd`), and cows are slow about it on purpose.

Test it as rules: `tests/sim/vehicle.test.mjs` drives every vehicle at full speed at a person, a pet, a cow herd and
another car from 12 angles and asserts **zero contacts** and no stop longer than 4 s.

---

## 4. Multiplayer (1-4 co-op) and saves

### 4.1 Which server to copy

| Server | Strengths | Gaps for Larkfield |
|---|---|---|
| **Oathwild** (`server/main.mjs` 177, `hub.js` 320, `world.js` 1000, `store.js` 37, `rgs.mjs` 27; ops/, droplet `update_oathwild`) | Persistent worlds with an owner, 4-letter codes without look-alike letters, JSON on disk with tmp + rename, account keys via ticket redeem, 90 s seat keep, save on SIGTERM, interest-limited snapshots, droplet deploy with health check and rollback | No solo / offline mode. No host passing. Admin feed only, no actions. |
| Wyrmroad (`room.js` 373, `js/net/snap.js` deltas, `mirror.js`, `createLocalSession`) | Solo in the browser through the same session shape; delta snapshots; host passing; bots for away players | Rooms in memory only; no world save |
| Oddhaven (`server/hub.mjs`, `js/sim/room.js`, `town-link.js`: one interface for a Worker or a socket) | The sim runs in a Worker for solo and on the server for rooms, byte-identical saves moving between them | Not on the droplet yet; LAN only |
| Tumblefair | The reference for feedback, insights and admin | Party rooms, not worlds |

**Pick: Oathwild's server skeleton + Oddhaven's "one link, Worker or socket" + Wyrmroad's delta snapshots and host
passing.** Reasons: a farm is a persistent world with an owner, like an Oathwild world. Solo must work offline (answer 17
"solo works"), and Oddhaven proved the same pure sim in a Worker and on a server, with saves moving between them.
Wyrmroad's `snap.js` is the smallest delta format we have.

### 4.2 What runs where

```
 js/sim/        PURE (no DOM, no three, no clock, seeded rng, now passed in)
   farm.js crops.js clock.js weather-day.js economy.js shop.js people.js schedule.js gifts.js
   animals.js pets.js vehicle.js trailer.js items.js skills.js projects.js mail.js festivals.js
   world.js  ← the "farm world": owns all of the above, step(dt, inputs) → events + snapshot data
 js/world/      PURE map queries: terrain.js (tiles), walk.js, interior.js, nav.js, places.js
 js/net/        protocol.js (validator + rates), snap.js (deltas), link.js (Worker | socket, one interface)
 server/        main.mjs hub.js store.js rgs.mjs admin.js static.js — sockets, disk, accounts (Oathwild's skeleton)
 js/client/     everything drawn and clicked; never decides an outcome
 js/worker/     sim-worker.js — runs js/sim/world.js for solo; same messages as the server
```

**The server / Worker owns:** the clock and calendar, weather, every farm tile and crop, money, inventories, shops and
prices, townsfolk (friendship, gifts, schedules, where they are), animals and pets, vehicles (§3), projects, mail and
festivals.

**The client owns:**
- predicting your own hero and vehicle;
- drawing;
- birds, butterflies, leaves, grass sway and other decoration that nothing collides with;
- sounds;
- the UI.

**Townsfolk positions cost no bandwidth.** Every person follows a pure `scheduleAt(person, dayIndex, minute, weather,
projects)` → `{ place, spot, activity }` with a pure path along the nav graph (Oathwild `villagerAt` idea). Every
client computes the same positions from the shared clock. The server sends only **interruptions**: "Mara stops to talk
to player 2", "the vet is called to your barn", "festival starts". The server checks reachability ("can I talk to her
now?") against the same function.

**Animals:** ≤ 60 per farm, stepped on the server at 10 Hz with `shared/crowd.js` (`herd`, `steerMoves`, colliders) and
sent in snapshots near players.

### 4.3 Protocol

- JSON text frames, permessage-deflate (Oathwild). Validator per message with field types, lengths and allowed values
  (Oathwild `parseFrame` + `MSGS`, Oddhaven `protocol.js` "anything not listed is dropped"). Per-type rate buckets
  (`in` 30/s, `act` 12/s, `ui` 8/s, `chat` 2/s).
- **Up (client → sim):**
  - `hello {token, name, ticket?}` — join (`farm {code}`, `host {farm}`, `watch {code}` for spectators);
  - `in {seq, mx, mz, act, held}` — moving and the action button at the sim rate;
  - `use {tile|thing|person, verb, item?}` — a context action;
  - `ui {op, ...}` — shop buy / sell / undo, gift, ship, donate, wear, adopt, rename, sell animal, perk pick, sleep;
  - `drive {seat, ...}` — enter, exit, hitch, implement;
  - `say {text}`;
  - `ping`.
- **Down (sim → client):**
  - `welcome {you, code, farm summary, clock, weather, stateLayer}`;
  - `s {t, ack, d}` — 20 Hz delta snapshot within 60 m of each player: players, vehicles, animals, pets, crates,
    interrupted townsfolk;
  - `tiles {patch}` — changed farm tiles as runs;
  - `ev {...}` — events: harvested, sold, gift reaction, mail arrived, level up, strike, festival;
  - `day {summary}` — the end-of-day summary data, per player;
  - `ui {...}` — shop views, quotes, results;
  - `err {why, msg}` — plain-language refusal, written on the button or row (rule 10);
  - `room {players, host, perms, public}`.
- **Sizes:** a busy snapshot ≈ 1-2 KB before deflate. Tile patches are small (one row of tilling = one run). The
  day-end tile update for a 57k-tile farm is sent as RLE of changed stages, ~2-10 KB.

### 4.4 Time in co-op

- One clock per farm. A day runs from 06:00 to 02:00 (systems: ~15 real min). In solo the clock **stops in menus,
  dialogs and shops** (genre "nothing lost"). In co-op it stops only while **everyone** present is in a menu or dialog.
- **Sleep:** a player in bed is "ready" (their screen shows the farm from above with others' names and "waiting for
  …"). The day ends when all are in bed, or at 02:00 (passing out: small cost, systems). Anyone may call a **"Go to bed
  everyone?"** vote from the bed (60 s, majority). Then all get their summary.
- Festivals: the clock pauses for the festival scene. Everyone present is gathered (if they agree).

### 4.5 Rooms, invite, QR

- A co-op farm has a 4-letter code (no I / O / look-alikes, Oathwild `CODE_ALPHABET`).
- Invite from ☰ → **Invite friends** (§5.24):
  - invite link `https://larkfield.games.radgh.com/?farm=ABCD`;
  - QR (`qrSvg` from `shared/rgs-signin.js`) with **Big QR**;
  - copy link;
  - **Public / Invite only** with a "Find a farm" list (Public shows the farm name, day / season and players).
- **Spectate** ("Just visit"): a seat-less watcher that walks around as a ghost camera and can't change anything
  (game-standards §1 TV / big screen).
- Seats: 4 players. A phone that sleeps keeps its seat for 5 min (Wyrmroad lobby value: a farm is a lobby-like
  pace). The same token gets the same seat and character back.

### 4.6 Host leaving

- The **owner** owns the farm (the save). The **host** is whoever has the options in this session (permissions, kick,
  public / private). At first that's the owner.
- If the host leaves, the next player (longest here) becomes host (game-standards §2). The farm keeps running while
  anyone is in it.
- Owner's setting (Invite screen): **"Friends can play when I'm away"** (default **on** for friends who've joined
  before, off for new codes). When the last person leaves, the farm saves and closes after 2 min (Oathwild
  `EMPTY_WORLD_MS`).
- Kick (stays out for this session) and vote-kick (majority of the others).
- **Permissions per guest** (host sets): spend shared money over a limit (default 2,000), sell animals, fell trees on
  the farm (default yes), move buildings (no), adopt pets (no). Refusals come back as `err` with the reason written on
  the button ("Ask Ana: big buys need the host").

### 4.7 Saves

| Farm kind | Where it lives | Writes | Account |
|---|---|---|---|
| **Solo farm** | The browser (IndexedDB, through a small wrapper; localStorage keeps only the index) + `shared/rgs-cloudsave.js` to the account | At bed (the day's end, genre "bed-ends-day") + every 2 min of play as a checkpoint (resume mid-day after a crash) | Optional |
| **Co-op farm** | Server disk `/var/lib/larkfield/farms/<CODE>.json` (Oathwild `store.js`: write .tmp, rename), hourly tar backup | At day end, every 60 s of world time, when a player leaves, on SIGTERM | The owner's account (`acct:<id>`) or the device key (`dev:<id>`) |

- **Moving between them:**
  - "Invite friends" on a solo farm **uploads** it (`farm.export()` → server `host {farm}`); the server answers with a
    code and the farm becomes a co-op farm.
  - "Bring my farm home" downloads it back and closes the room.
  - The save format is identical both ways (Oddhaven: "Save moved Worker → room → Worker: byte-identical"). A test
    proves it.
- **Each player's own character** (look, name, skills, personal inventory, friendships if the systems brainstorm makes
  them personal) is saved **on the farm** under the player's key. A guest's character on a friend's farm is separate
  from their own farm's character (simplest; the systems brainstorm may choose to share looks only).
- **Conflict kit** (game-standards §3, all six parts, for solo farms):
  1. `describe(values)` → `{ playedAt: farm.savedAt (written by the game at bed / checkpoint), lines: [farm name,
     "Summer 12, year 2", money, farm level, play time, players] }`.
  2. Unknown time → "not recorded on this device", never Newer.
  3. The side not chosen is kept; "Bring these saves back" row on the **My farms** screen (`cloud.restoreBackup()`).
  4. An open tab checks `cloud.peek()` on waking after a minute hidden and every 5 min. If newer exists: pause, stop
     autosave, ask "Load the newer copy / Keep playing this tab".
  5. In-game `chooseCopy` (no browser popups).
  6. Tests: `tests/save-summary.test.mjs` + a stale-tab browser test (copy `arcline/tests/stale-tab.spec.js`).
- Versioned save with migrations (`save.v`). Fixtures of real old saves are kept, never regenerated (Oddhaven
  `fixtures/save-v8.json.gz`). Round-trip test of every field (lessons rule 36).

### 4.8 Solo offline mode

- **Pick:** the same `js/sim/world.js` in a **module Worker** (`js/worker/sim-worker.js`), talking the same protocol over
  `postMessage`. `js/net/link.js` hides which one is used.
- So solo works with no network and no server, and keeps the main thread free for drawing (the Worker steps the sim at
  20 Hz, animals at 10).
- Day-end growth for 57k tiles takes a few ms in a Worker.

### 4.9 Deploy on games.radgh.com

Following `docs/rgs.md` "Deploy map" and Oathwild's setup:
- **Type `server`:** its own subdomain `larkfield.games.radgh.com`. games.json entry
  `{ "type": "playground", "server": { "unit": "larkfield", "port": 8680, "ws": "/ws/larkfield" } }`.
- **Ports** (check `tools/README-servers.md` before taking them): stable 8680 / https 8682, dev 8681 / 8683. `ops/`
  has `start.sh`, `install.sh` and `larkfield[-dev].service` (linked, **not enabled**, game-servers.sh to start;
  reaper after 24 h).
- **Droplet:**
  - `rads-game-server/server/rgs` gets `update_larkfield()`, a copy of `update_oathwild()` with an **ALLOW list of only
    `prototypes/larkfield` + `shared`**. The server imports only `js/sim`, `js/world`, `js/net`, baked `data/` and
    `shared/crowd.js`, never the kits (they ran at bake time).
  - `tools/server-imports.mjs` checks it before every go-live.
  - Unit runs as its own user on 127.0.0.1:8680 with `--saves /var/lib/larkfield`, plus `/etc/larkfield/env`
    (`RGS_ADMIN_SECRET`, `RGS_API`).
- **Reports and admin:**
  - Report a bug posts to `/api/report/larkfield`, so add `larkfield` to `REPORT_GAMES` in `api/src/reports.js` (go-live
    refuses otherwise, lessons rule 66).
  - The server's `/internal/admin/feed` + `/action` (copy Wyrmroad `admin.js`, which has actions) goes into `FEEDS`
    in `api/src/admin.js`.
- **Steps:** `tools/go-live.sh larkfield` (playground snapshot + pages), then `tools/deploy.sh update playground` FIRST,
  then `tools/deploy.sh update larkfield` (rgs.md: updating a server game alone rebuilds the old snapshot).
- **Server cost on the 1 vCPU / 2 GB droplet:**
  - an idle farm with 1-4 players is ~1-3% CPU (20 Hz movement, 10 Hz animals, NPC schedules are free);
  - day end ~10 ms;
  - each loaded farm holds ~5-15 MB (tile arrays, animals, mail);
  - a cap of 40 open farms (`MAX_OPEN_FARMS`) with a polite "busy" refusal;
  - farms nobody is in are closed after 2 min.

---

## 5. Every screen and menu

### 5.0 Rules for every screen (from game-standards and the lessons, applied here)

- **One screen, one job** (rule 13): title, my farms, creator, naming and loading are separate screens.
- **HTML over the canvas.**
  - One scroller per screen. On phones the page is the scroller (rule 11).
  - The main button is pinned (`position: sticky; bottom: 0`) and reachable on a 390×664 phone.
- **Windows** come from one kit: copy Oathwild `js/client/ui/kit.js`:
  - `openWin`;
  - `keepView` / `restoreView` for every scroller, sideways ones included (rule 12);
  - `.ow-full` at ≥ 90% of the screen (rule 85).
  Rename the classes to `lf-` and use one class name per screen (`css-class-twice` lint). Windows re-render only when
  their signature changes (rule 12b).
- **Dialogs:** `shared/dialog.js` (`ask`, `tell`, `askText`). No browser popups (rule 8). A dialog ignores clicks for
  its first 350 ms and buttons act on release (rule 86).
- **Tooltips:** `shared/tooltip.js` only (rule 9). On a phone, a selected item shows its FULL card inline (rule 10),
  drawn by the one card function (`js/client/ui/card.js itemCardHtml`, copied from Oathwild `tip.js`).
- **Numbers** go through `shared/format.js` and **ids** through `js/client/ui/names.js` (rules 1-2). The currency word
  is the systems brainstorm's call; here it's written as "coins" with one coin glyph (◉).
- **Controller in every menu:**
  - `tumblefair/js/client/padnav.js` (`createPadNav`): the d-pad or stick moves a highlight to the nearest control, A
    presses, B backs out, LB / RB switch tabs.
  - Focus lands on the first useful item (never Close) and is found again after a redraw (rule 27).
  - Thousandvale `input/hints.js`: every button shows the key or pad glyph of the last device used, and no keyboard
    letters on phones (rule 18).
  - The mouse pointer hides on keys or pad (Wyrmroad `cursor.js`, rule 71).
- **Look:** a warm "country almanac" theme.
  - Colours: cream paper panels `#f3ead6`, ink text `#2f2618`, soft green accent `#5d8a4a`, wood-brown frames.
  - **Pixel-art 9-slice frames** (drawn at 16 px, shown at whole-number scale with `image-rendering: pixelated`) around
    readable text.
  - Text: a clean rounded sans (vendored, OFL, listed in Credits) at ≥ 14 px for body text and 12 px minimum (the strict
    walk fails under 12).
  - One icon style: pixel-art icons drawn from the item models (rule 20; Icon Kit review page for coverage). No emoji,
    except the currency mark and the title if wanted (rule 17).
- **Every screen opens instantly and pauses the solo clock** (genre "nothing lost").
- **Every screen goes into `tests/walk.mjs`** (`strict: true`) as it's built.

Notation in the sketches: `[Button]`, `‹ value ›` stepper rows, `(•)` toggles, `▤` list rows, `☰` menu.

### 5.1 Title screen

Purpose: start, continue or join a farm. Behind it is the real world at dawn: the camera drifts slowly along the farm
lane, with the pixel pass at Normal zoom and birds. It's the game's own renderer, already warming shaders and the
first chunks.

```
PORTRAIT                          LANDSCAPE
┌──────────────────────┐          ┌──────────────────────────────────────────┐
│ (acct pill)       ☰  │          │ (acct pill)                           ☰  │
│                      │          │                                          │
│      LARKFIELD       │          │   LARKFIELD            [ Continue      ] │
│   (live world pan)   │          │   (live world)          Thornbury Farm   │
│                      │          │                         Summer 12, yr 2  │
│ [ Continue         ] │          │                        [ My farms      ] │
│  Thornbury · Sum 12  │          │                        [ New farm      ] │
│ [ My farms         ] │          │                        [ Join a friend ] │
│ [ New farm         ] │          │                                          │
│ [ Join a friend    ] │          │  What's new•  Settings  Credits          │
│ What's new• Settings │          └──────────────────────────────────────────┘
│ Credits              │
└──────────────────────┘
```

Controls:
- **Continue:** the last farm played (hidden when there's none).
- **My farms** (§5.2) and **New farm** (§5.3).
- **Join a friend:** code box, a "Find a farm" public list and a "Just visit" spectate toggle. `?farm=ABCD` skips
  straight in.
- Small row: What's new (unread dot), Settings, Credits.
- Account pill top-left (`shared/rgs-signin.js accountButton`, with QR sign-in).
- ☰ has the same items plus Report a bug.

Controller focus starts on Continue (or New farm). Copy Thousandvale `ui/title-front.js` (loading state first) and the
Oathwild title layout.

### 5.2 My farms

One card per farm:
- a picture: the farm's last morning, a small pixel snapshot taken at bed by the game's own render, saved as a
  320×180 webp;
- the name and the `describe()` lines (season and day, money, farm level, play time, players);
- badges: **On this device / In your account / Co-op (code)**;
- buttons: Play, Invite (makes it co-op), More (rename, download a copy, delete with a typed-name confirm via
  `askText`).

At the bottom, "Bring these saves back" restores cloud backups. Conflict cards show side by side when `chooseCopy`
fires. Copy Voidwright "Load a save" and the Arcline save summary.

### 5.3 New farm: Your look (Tabard creator)

One job: how you look. The layout comes from Oddhaven `creator.js` (the body stands in the top half and turns under a
finger, rows below, every row `‹ value ›`, no scroller over the canvas) and Tumblefair `editor.js` (the character stays
visible in landscape, with the panel at the side).

```
PORTRAIT                               LANDSCAPE
┌─────────────────────────┐            ┌───────────────────────────────────────────┐
│ ← Back    Your look   ☰ │            │ ← Back           Your look             ☰  │
│                         │            │ ┌──────────────┐  Body  Face  Hair  Clothes│
│   (3D Tabard, full      │            │ │              │  ‹ Body: Build B       ›  │
│    resolution, turns    │            │ │  3D body,    │  ‹ Skin            ●  ›  │
│    under finger; idle,  │            │ │  turns       │  ‹ Eyes: Round     ›     │
│    wave, walk loop)     │            │ │              │  ‹ Eye colour  ●   ›     │
│  [Close up] [Whole]     │            │ └──────────────┘  ‹ Brows: Soft    ›     │
│ Body Face Hair Clothes  │            │  [Random]  [Close up]                     │
│ ‹ Body: Build B      ›  │            │                         [ Next: Names ] │
│ ‹ Skin            ● ›   │            └───────────────────────────────────────────┘
│ ‹ Eyes: Round       ›   │
│ ‹ Eye colour  ●     ›   │
│ [Random]                │
│ [ Next: Names        ]  │ (sticky)
└─────────────────────────┘
```

Tabs (at most 6 rows each, so nothing scrolls on a phone):
- **Body:** body A / B, height, build.
- **Face:** skin, eye shape, eye colour, brows, marks, facial hair (Tabard `FACE_OPTIONS`).
- **Hair:** 25 styles, colour.
- **Clothes:** shirt, trousers / overalls / skirt, boots, hat, and a colour per item from the curated dye list (§5.19).

Tapping a value opens the full list as a grid of small live-rendered thumbnails (baked once each, cached). Random
changes the whole look; a long-press on a row randomises just that row. The look is saved as helper G's Tabard
appearance preset JSON (versioned).

Controller: up / down rows, left / right values, LB / RB tabs, Y random, X close-up, A next. Sign-in never happens
inside this flow (rule 13).

### 5.4 New farm: Names (and farm choice)

A separate screen:
- your name;
- the farm name, with a Suggest button (namegen with a farm-names table);
- if the systems brainstorm offers farm layouts, a choice of 2-3, shown as painted map crops of the same farm area
  (e.g. "Orchard corner", "Riverside", "Open field");
- a co-op toggle "Open to friends" (default off; it can be changed later);
- the main button "Start farming" (sticky).

Choosing a pet is NOT here; you adopt one in the game (§5.18).

### 5.5 Loading

A full-screen paper panel over the world as it fades in:
- the farm name;
- a progress bar with plain stages ("The valley", "Your farm", "Neighbours", "Sounds") driven by real promises: tiles,
  chunk meshes for the 3×3 around the door, Tabard bodies nearby, sounds;
- the pixel world showing through as it arrives.

No tips (rule 6). Shaders are warmed during loading (rule 29): every material compiles with the real lights present,
using `renderer.compileAsync`. The first view is your hero waking in bed (interior cut), so loading ends on something
to do.

### 5.6 The play HUD (minimal; owner: "essential features only")

**Always on screen:**
1. The **clock pill**: day, time and a weather glyph (e.g. `Tue 14 · 9:40 ☁`). Tap it for Journal → Today.
2. **☰**, which owns its corner.
3. The **held-item chip**: the icon and count of what's in your hand.
4. The **context button**, on touch devices only. Its label IS the action ("Water", "Talk", "Get in", "Harvest 3",
   "Plant Turnip", "Ship"). When the target can't be used it is greyed with the reason ("Bag full").
5. The touch **stick**: it appears where the thumb lands on the left half, with no drawn base until touched.

**On screen only when it matters:**
- **Money** slides out under the clock for 3 s when it changes (+120 / −40), then hides. It's always visible in the
  Backpack and shops.
- **Energy** (if the systems brainstorm keeps a gentle stamina): a thin bar beside the item chip, shown only below 35% or
  while it's changing. Full means hidden.
- **One toast** (§6), under the clock.
- **Vehicle mode:** the item chip swaps for the vehicle's implement chip (e.g. "Seeder: up"). Nothing else appears: no
  speedometer, because the world shows speed.
- **Co-op:**
  - a small connection dot inside the ☰ button (details in the menu, game-standards §7);
  - friends' name tags over their heads (decluttered);
  - edge arrows to off-screen friends, only while you hold the map key or long-press the clock.
- **Festival or timed event:** its timer replaces the weather glyph inside the clock pill.

```
PORTRAIT (390×780)                    LANDSCAPE (844×390)
┌──────────────────────┐              ┌──────────────────────────────────────────────┐
│[Tue 14 · 9:40 ☁]  ☰ │              │[Tue 14 · 9:40 ☁]                          ☰ │
│ +120 ◉              │              │ +120 ◉     (toast here)                       │
│   (toast here)       │              │                                              │
│                      │              │                 world                        │
│        world         │              │                                              │
│                      │              │                                              │
│                      │              │   (stick)                        ┌───┐       │
│                      │              │                           [▣ 12] │ACT│       │
│ (stick)       ┌────┐ │              │                                  └───┘       │
│        [▣ 12] │ACT │ │              └──────────────────────────────────────────────┘
│               └────┘ │
└──────────────────────┘
```

**Desktop:**
- No stick and no context button: E / Space and the mouse do it. The action name appears as a small label by the tile
  marker instead ("E Water").
- The item chip grows into a **hotbar of 10** for 2 s when you change slot (1-0, wheel, Q / R), then shrinks back to
  the chip.
- No minimap (owner: clutter). The painted map is one key away, and the world itself shows where things are (shop signs
  lit when open, the mailbox flag).

**Layering** (rule 15), bottom to top:
1. canvas;
2. touch layer (pointer events only on empty world);
3. HUD container (`pointer-events: none`, its buttons `auto`);
4. windows;
5. dialogs;
6. toasts.

A phone test asks `elementFromPoint` at every HUD button's centre and taps it with a real CDP touch (Oathwild
`phone-slots.mjs`).

### 5.7 Touch controls and bindings

**Touch:**
- **Stick** on the left half (floating).
- **One context button**, bottom-right: big (72 px) and labelled.
- **Item chip** left of it: tap → tool strip; swipe left / right on it for previous / next tool.
- **Tap the world** to walk there and act on that tile, person or thing with the held item, if that's valid. The hero
  paths round obstacles (Splat Town's tap-to-walk).
- **Hold the context button** to repeat along the row: the hero steps to the next tile in the facing direction and works
  it, until you let go or the row ends.
- Two-finger pinch = zoom step.
- Long-press the clock to show friends' arrows and a peek at the 3-day outlook.
- A left-handed setting mirrors the stick and button.
- iOS: clear stuck pointers on `pointerdown` BEFORE the stick takes the finger (rule 30). Call `stopPageZoom()`.

**Keyboard.** One binding table (rule 34), copying the shape of Thousandvale `input/bindings.js`, rebindable in
Settings:

| Key | Does |
|---|---|
| WASD / arrows | move (W = screen north); point-and-go in a vehicle |
| Shift (hold) | walk slowly (running is the default) |
| E or Space | the context action (hold = repeat along the row; in a vehicle: get out / hitch / lower) |
| Mouse left | act on the tile or person under the cursor (walks there first) |
| Mouse right | inspect (the item or person card) |
| 1-0, wheel, Q / R | choose a hotbar slot / previous / next tool |
| Tab or I | Backpack |
| J | Journal |
| M | Map |
| P | People |
| K | Skills |
| Esc | close the top window; with none open, ☰ |
| Z / X | zoom in / out one step |
| Enter | chat (co-op) |
| F9 / ` | performance panel (Thousandvale `perf-panel.js`) / tuning panel |

**Controller (standard mapping):**

| Button | In play | In menus |
|---|---|---|
| LS | move / drive | move the highlight |
| A | context action (hold = repeat) | press |
| B | cancel / back (in a vehicle: horn) | back |
| X | Backpack | secondary action (e.g. "Sell all of kind") |
| Y | Map | details / compare |
| LB / RB | previous / next tool | switch tabs |
| LT / RT | zoom (Classic driving: brake / gas) | quantity − / + (shop) |
| d-pad | up: Journal, down: People, left / right: tool | move the highlight |
| Start | ☰ | — |
| Back / View | Journal | — |
| RS click | recentre | — |

### 5.8 ☰ menu

A full-screen sheet on phones (`.lf-full`), a framed side panel on desktop. Big rows, each with a glyph, a name and
one line of live state:

```
☰
 ▤ Backpack            18 / 24 slots
 ▤ Journal             2 new letters
 ▤ Map
 ▤ People              met 14
 ▤ Skills              a perk to choose
 ▤ Animals             9 animals, 1 pet
 ▤ Town projects       Bridge 62 %
 ▤ Garage              3 vehicles
 ▤ Invite friends      Co-op: on (ABCD)
 ▤ Settings
 ▤ What's new •
 ▤ Report a bug
 ▤ Credits
 ▤ Save and quit       (solo: saves the checkpoint; co-op: leaves the farm)
```

- The Wardrobe isn't in the list: it's the dresser at home, a real place. You can still see your outfit from
  People → You.
- Controller focus starts on Backpack.
- Each live state line comes from the same function as its screen (rule 4).

### 5.9 Backpack (inventory) and hotbar

Purpose: what you carry, and which 10 things are on the hotbar.

```
PORTRAIT                                LANDSCAPE / DESKTOP
┌──────────────────────────┐            ┌────────────────────────────────────────────────┐
│ ← Backpack    ◉ 1,240  ☰ │            │ ← Backpack                    ◉ 1,240       ☰ │
│ [All][Tools][Seeds][Crops│            │ [All][Tools][Seeds][Crops][Fish][Food][Goods]  │
│  ][Fish][Food][Goods]    │            │ ┌────────────────────────┐ ┌─────────────────┐ │
│ Hotbar: ▣▣▣▣▣▣▣▣▣▣       │            │ │ Hotbar ▣▣▣▣▣▣▣▣▣▣      │ │ Turnip ★★       │ │
│ ┌──┬──┬──┬──┬──┬──┐      │            │ │ ▣ ▣ ▣ ▣ ▣ ▣ ▣ ▣         │ │ Crop · Spring   │ │
│ │▣ │▣ │▣ │▣ │▣ │▣ │      │            │ │ ▣ ▣ ▣ ▣ ▣ ▣ ▣ ▣         │ │ Sells 42 (bin)  │ │
│ ├──┼──┼──┼──┼──┼──┤      │            │ │ ▣ ▣ ▣ ▣ ▣ ▣ ▣ ▣         │ │ Market today 55 │ │
│ │▣ │▣ │▣ │  │  │  │      │            │ └────────────────────────┘ │ Loved by: Mara  │ │
│ └──┴──┴──┴──┴──┴──┘      │            │ Sort: Kind ▾   [Tidy up]   │ [To hotbar][Eat]│ │
│ Turnip ★★ ×12            │            │                            │ [Drop]          │ │
│ Sells 42 · market 55     │            │                            └─────────────────┘ │
│ [To hotbar] [Eat] [Drop] │            └────────────────────────────────────────────────┘
└──────────────────────────┘
```

**The grid:**
- 24 slots to start (bag upgrades are a systems decision), with tabs by kind.
- Sort by kind, value, newest or name; **Tidy up** stacks and sorts.
- Move or swap by dragging (mouse / touch) or A-then-A (pad).

**The card** (shown inline when an item is selected, rule 10):
- name, quality stars, kind and season;
- what it does, with numbers ("Restores 30 energy");
- what it sells for at the bin, and the best known market price today;
- who loves it (only people you've learned about);
- recipes that use it.

**Card actions:**
- To hotbar (opens a slot picker).
- Eat / Use.
- Drop (confirm first for valuables).
- Gifting is done in person: the backpack opens in gift mode from the dialog box (§5.13).

**Chests:** opening a farm chest shows the backpack and the chest side by side, with transfer arrows and "Move all of
this kind".

Copy Thousandvale `bag.js` + `ui/inv-core.js` + `item-cell.js` and Oathwild `win-bag.js`; the card from Oathwild
`tip.js`.

**Tool strip (from the item chip):** a horizontal strip of the 10 hotbar slots pops up above the chip (portrait) or
beside it (landscape). Tap one and it closes. Pad: LB / RB cycle without opening anything.

### 5.10 Journal

Tabs: **Today · Letters · Requests · Collection · Calendar · Log**. Unread counts show on the tabs. The clock pill gets
no badge (owner: clutter); the mailbox flag in the world is the signal for letters.

- **Today:**
  - the day so far: shipped, earned, gifts given, friendship changes, skill progress;
  - the 3-day outlook card (the same one as the TV and radio);
  - "Tomorrow" notes already known: crops that will ripen, birthdays, festivals.
- **Letters:**
  - a list with the sender's portrait thumbnail, subject, date and an attachment icon;
  - the reading view on paper with the sender's 3D portrait;
  - attachments (items, recipes, money) are taken with "Take";
  - letters arrive in the mailbox in the world (Oddhaven `mail.js`).
- **Requests:**
  - townsfolk requests and town board jobs: who, what (item × quantity, with what you have), reward, days left;
  - "Track": one tracked request gets a small arrow on the map only, never on the HUD.
- **Collection:**
  - shipped crops, fish, forage, cooked dishes and artefacts in a grid of pixel icons, unknown ones as silhouettes;
  - tap one for a card: when it was first found, best quality, and where and when it can be found.
- **Calendar:**
  - the season as a grid of days, with birthdays (portrait thumbnails), festivals, market days and project deadlines;
  - the forecast for the next 3 days on today;
  - tap a day for details.
- **Log:**
  - every routine message, newest first, filterable by Farm, Money, People, Animals and Town;
  - it's the home of everything that didn't earn a toast (§6).

### 5.11 End-of-day summary

After bed (or passing out), the screen fades to the farm from above at night, then shows the summary sheet: one
scroller with a sticky Continue (genre "bed-ends-day" and "harvest-pop").

```
┌──────────────────────────────────┐
│  Spring 14 is done               │
│  Shipped                         │
│   Turnip ★★ ×24  ........ 1,008  │  ← lines count up one by one, soft coin clicks
│   Eggs ×6        ........   180  │
│   Firewood ×10   ........   150  │
│   Total          ........ 1,338  │
│  Market sales today        +420  │
│  Skills  Farming  ▓▓▓▓▓░  +86    │
│          Forestry ▓▓░░░  +20     │
│  People  Mara ♥ +1 (loved the…)  │
│  Tomorrow                        │
│   ☀ Sunny 21°  (TV says 80 %)    │
│   12 cauliflowers ripen          │
│   Ivo's birthday                 │
│  [ Choose a perk (Farming 4) ]   │  ← only when a level was reached; opens the §5.15 pick
│  [ Continue ]                    │  (sticky)
└──────────────────────────────────┘
```

- Tap anywhere to finish the count-up. A, Space or Continue moves on.
- The save happens BEFORE this sheet shows, so quitting here is safe. There's never a save toast.
- Co-op: each player sees their own lines plus the shared money. Continue shows "Waiting for Ana…" with "Ready" marks
  until everyone is through.
- Count-up pacing: take the idea from `shared/rewards.js`.

### 5.12 Painted world map (zoom, pan)

Copy Oathwild `ui/map-paint.js` (parchment, watercolour biome washes, ink rivers, peaks, double-ink roads, little ink
trees, hatched fog and wax seals on locked areas) and re-theme it for the countryside:
- paper, with washes for fields, meadow, forest, lake and coast;
- tarmac roads as a grey double line, the rail line hatched, buildings as little roofs;
- the farm with your tilled fields painted from farm state;
- locked areas under hatched fog with the **town project's** seal (tap → the project card).

It's painted once per day at day start, and again when a project opens.

```
┌──────────────────────────────────────┐
│ ← Map                       [−][+] ☰ │
│ ┌──────────────────────────────────┐ │
│ │  (painted map, drag to pan,      │ │
│ │   pinch/wheel to zoom 1×-4×,     │ │
│ │   pins: you ▲, friends ●,        │ │
│ │   vehicles ⛟, shops (lit when    │ │
│ │   open), people you track, the   │ │
│ │   tracked request, buyers)       │ │
│ └──────────────────────────────────┘ │
│ Filters: (•)Shops (•)Buyers ( )People│
│ [Selected: Mill: buys grain, open    │
│  8-17, today: wheat 31 (+3)]  [Track]│
└──────────────────────────────────────┘
```

- **Pins and the drawing share ONE scaled box** (lessons rule 69: Wyrmroad `map.js fit()` — ResizeObserver,
  `min(fw/W, fh/H)`, centred).
- **Controller:** LS moves a cursor that snaps to pins, RS pans, LT / RT zoom, A selects, Y recentres on you.
- **Details panel:**
  - place name and what it is;
  - opening hours now;
  - what it buys (for buyers), with today's price trend;
  - which people you know are usually there now;
  - Track.
- No fast travel: driving is the travel. The systems brainstorm may add a bus or rail ride as a project unlock.
- Test: the pin centre against the drawn node at 3 window sizes.

### 5.13 Dialog box with a 3D gesturing portrait

```
PORTRAIT                                   LANDSCAPE
                                           ┌────────────────────────────────────────────┐
  (world, the speaker turned to you)       │ (world)                                    │
┌──────────────────────────────┐           │ ┌────────┐ Mara · Baker          ♥♥♥♡♡   │
│┌────────┐ Mara · Baker ♥♥♥♡♡ │           │ │ 3D     │ "You're up early! The ovens │
││ 3D     │                     │           │ │portrait│  have been on since four."  │
││portrait│ "You're up early!   │           │ └────────┘ [Ask about the festival]    │
│└────────┘  The ovens have…"   │           │            [Give a gift]  [Goodbye]    │
│ [Ask about the festival]      │           └────────────────────────────────────────────┘
│ [Give a gift]  [Goodbye]      │
└──────────────────────────────┘
```

**Layout:** a bottom sheet. In portrait it takes the lower 40%; in landscape the lower third, with the portrait on the
left. The speaker in the world turns to you and plays a talk idle (Oathwild `app.talkingTo`).

**The portrait is the real Tabard model, live:**
- Head and shoulders, in a small three.js scene: key light, rim light, a soft background in the person's colour.
- It's drawn **by the main renderer into the canvas region under a transparent hole in the dialog box**
  (`setViewport` / `setScissor` from the hole's `getBoundingClientRect` every frame). No second WebGL context and no GPU
  readback (lessons H3: never read pixels back).
- It goes through the same pixel pass and palette at a finer cell (≈ 3 device px per cell, about 100 cells tall), so it
  matches the world but shows the face clearly.
- The speaker alone gets the 1024² body texture.

**Gestures:**
- Each line's tag picks one: `talk`, `wave`, `laugh`, `shrug`, `nod`, `shake`, `point`, `think`, `sad`, `cheer`,
  `thanks`.
- Tabard has `talk` (Idle_Talking_Loop) and little else, so gestures are **procedural upper-body moves layered on the
  talk loop**, like Oathwild `render/moves.js`: head nod and shake, shoulder shrug, one arm raised to wave or point, hand
  to chin.
- Face: blinks (the Tabard face has lids), eyebrows raised or frowning, and the mouth opening and closing to the text's
  syllable rhythm.
- No voice (owner: no voice synthesis). A soft per-person "murmur" click per word is optional and OFF by default
  (Settings).

**Text and choices:**
- Typewriter at 45 characters a second (Settings: slow / normal / instant). Tap or A finishes the line; again goes to
  the next.
- Choices are big buttons, at most 4, with focus on the first.
- **Give a gift** opens the backpack filtered to giftable items, marked "loves" or "likes" only where already learned.
  The reaction plays as the next line with a matching gesture.
- A friendship change shows as the hearts filling in the header (no toast).

**Copy:** Oathwild `win-talk.js` (structure, button kinds); Wyrmroad `render/view.js renderPortrait` / `portraitRig()`
(how to frame a portrait from the real model); Oddhaven `portraits.js` (cache).

**Thumbnails elsewhere** (People grid, letters, calendar): each is baked once per look into a small offscreen render
target and copied to an ImageBitmap during loading, in spare frames (one per frame, ≤ 40 people). That is the only
readback, once per person, with `willReadFrequently` on the canvas's first context (lessons H3).

### 5.14 People (friendship) screen

```
PORTRAIT                                 LANDSCAPE
┌──────────────────────────┐             ┌───────────────────────────────────────────┐
│ ← People   [Met][All]   ☰│             │ ← People     Sort: Hearts ▾   [Met|All]   │
│ Sort: Hearts ▾  Search ⌕ │             │ ┌──────────────────┐ ┌──────────────────┐ │
│ ▤ (img) Mara · Baker     │             │ │ ▤ Mara ♥♥♥♡♡     │ │ (3D live)  Mara  │ │
│        ♥♥♥♡♡  gift 1/2   │             │ │ ▤ Ivo  ♥♥♡♡♡  ◆  │ │ Baker · Lives at │ │
│ ▤ (img) Ivo · Mechanic ◆ │             │ │ ▤ Tess ♥♡♡♡♡     │ │ the bakery       │ │
│ ▤ (img) Tess · Fisher    │             │ │ ...              │ │ Birthday Sp 22   │ │
│ ...                      │             │ └──────────────────┘ │ Loves: Honey,... │ │
└──────────────────────────┘             │                      │ Gifts this week  │ │
 (tap → details page, full)              │                      │  1 / 2           │ │
                                         │                      │ Now: at the      │ │
                                         │                      │  bakery (till 17)│ │
                                         │                      │ [Show on map]    │ │
                                         └──────────────────────┴──────────────────┘ │
```

(◆ = birthday within 3 days.)

**List rows:**
- portrait thumbnail, name, role;
- hearts: 0-10 shown as 5 hearts with halves, plus the number "6 / 10" (rule 3);
- gifts given this week;
- a birthday marker when it's within 3 days.

**Details:**
- a live 3D portrait (gesturing idle);
- relationship words (Stranger → Neighbour → Friend → Close friend → Best friend; systems names them);
- birthday;
- **likes discovered**: loved, liked and disliked items as icons, unknown ones as "?";
- the last gift and its reaction;
- what they've told you (a short memory list, Lingo-style);
- household;
- **where they are now** (from the schedule function), with Show on map;
- friendship perks unlocked (e.g. recipes, discounts), with numbers.

"All" lists unmet people as silhouettes with a hint of where they live. Pad: list on the left, details on the right; Y
toggles the sort. A "You" row at the top shows your own look and stats (outfit preview, read-only).

### 5.15 Skills screen

At the top, the **Farm level** card: the level, a bar to the next with the number ("2,340 / 3,000 farm points"), and
"Next unlocks: …" with the exact list.

Below are six skill rows: Farming, Forestry, Ranching, Fishing, Driving & Mechanics, Cooking (answer 18).

```
Farming      Lv 4  ▓▓▓▓▓▓░░░  620 / 900
  Lv1 ● Lv2 ● Lv3 ● Lv4 ◌ choose  Lv5 ○ ...
       [Tiller+]  [Quality]   ← chosen perk icons in a row; open circle = choose now
```

- Each level shows the perk you chose: an icon and one line with its number ("Watering can covers 3 tiles", "+25% sell
  price for 3★ crops").
- A level with a choice waiting pulses gently and opens the **perk pick**:
  - 2-3 cards side by side (stacked in portrait), each with the exact effect and number and its own "Choose" button;
  - then a confirm dialog ("You can change this later at the library for 1,000", if the systems brainstorm allows
    changing perks).
- Rules 78-79, adapted: big numbers (≥ 20% or a concrete thing), plain names, one rank per icon.
- Copy Farhold `perkView()` / `skillcard.js` (deltas like "143% → 162%") and the Oathwild `win-talents.js` layout, as a
  row per skill (not a tree).

### 5.16 Town projects board

A physical board in the town hall; ☰ also opens it to look. Money can be given from anywhere. Goods go in at the board,
or by leaving a crate at the hall.

```
┌───────────────────────────────────────┐
│ ← Town projects               ◉ 1,240 │
│ [Open][Done][Locked]                  │
│ ┌───────────────────────────────────┐ │
│ │ (3D pixel render of the bridge,   │ │
│ │  built vs broken, from House Kit) │ │
│ │ Estuary Bridge             62 %   │ │
│ │ ▓▓▓▓▓▓▓░░░░                       │ │
│ │ Coins     6,200 / 10,000  [Give…] │ │
│ │ Timber      40 / 60 ✔ you have 12 │ │
│ │ Stone       10 / 30               │ │
│ │ Opens: the coast road, harbour    │ │
│ │  market, cannery buyer, 2 people  │ │
│ │ Builders start the day after it's │ │
│ │  funded; open in 3 days.          │ │
│ │ [Show on map]                     │ │
│ └───────────────────────────────────┘ │
└───────────────────────────────────────┘
```

**Each card:**
- a picture, rendered once from the kit piece in its built state;
- name and progress;
- each requirement with have / need and "you have N";
- Give… (a quantity stepper with "all I have");
- what it unlocks: areas, shops, buyers, people, features (the exact list);
- how long it takes to build once funded (the builders are visible on site, with House Kit scaffolding);
- Show on map.

**Tabs:**
- **Open:** projects you can give to now.
- **Done:** what changed.
- **Locked:** projects that need another one first ("after the Bridge").

In co-op, contributions show who gave what.

### 5.17 Animals screen

Tabs by building (Coop, Barn, Stable, Pasture), plus Pets.

**Each row:**
- a 3D thumbnail, name (rename) and kind;
- age;
- mood / friendship (hearts + words);
- today: fed ✔ / petted ✔ / brushed —;
- produce today and tomorrow;
- value if sold.

**Detail:** a live 3D model on a turntable (Fauna Kit gait idle) with the same facts and numbers. Actions:
- **Rename**;
- **Move to…** (a building picker showing space left);
- **Sell** (dialog with the price and "this can't be undone");
- **Let out / Bring in** (the building's door schedule).

**Building card:** capacity N / M, heater and feeder upgrades (systems), hay stored.

The list / detail layout is the same as People (§5.14): one pattern for both.

### 5.18 Pet adoption browser (the shelter)

A place in town (the shelter / vet) with a counter. Opening it shows:

```
┌────────────────────────────────────────────┐
│ ← Adopt a pet                            ☰ │
│ [Dogs][Cats][All]  Size ▾  Coat ▾  Mood ▾  │
│ ┌────────────────────────────────────────┐ │
│ │      (3D pet, live, playing its idle,  │ │
│ │       wag, sit; turns under a finger)  │ │
│ └────────────────────────────────────────┘ │
│  ‹  Biscuit · young dog · medium · calm  › │
│  Likes: fetch, naps in the sun             │
│  Good with: hens ✔  sheep ✔                │
│  [Name it…]                 [ Adopt ]      │
│  ● ● ● ○ ○ ○ ○ ○ (8 of 24 here today)      │
└────────────────────────────────────────────┘
```

- Browse with ‹ › (or swipe), with filters for species, size, coat colour and personality, and a row of dots for
  position.
- Each pet is a CC0 model (dog and cat breeds) with a coat tint and a personality, shown live. The systems brainstorm
  decides how personalities behave (follows you, guards hens, digs up forage).
- Adopt → name it (`askText`) → the pet walks out with you and goes home to its bed (crowd `createFormation` with mode
  `front`, lessons rule 93).
- The shelter restocks weekly (seeded). The pet limit per farm is a systems decision.
- **Risk:** there is no CC0 dog or cat model in the repo (Fauna Kit: `today: "fal"`, `cc0: []`). See §10.

### 5.19 Wardrobe / dresser with dye

At the dresser in the farmhouse (a real place; the verb is "Change clothes"). Same layout as the creator (§5.3), with
tabs **Wear · Dye · Outfits**.

**Wear:**
- slot rows `‹ item ›` for head, shirt / chest, overalls / legs, hands, feet and back, plus "nothing";
- only items you own;
- each item shows its light effect with a number ("Rain coat: −20% energy use in rain", answer 19).

**Dye.** The owner asked "will it work well?" Yes, if dye recolours painted regions rather than tinting the whole thing:
- Tabard paints clothes onto the body texture by region (`regions.json`), so a dyeable item can carry a **dye mask**:
  which pixels of its paint are the "main colour" and which are "trim".
- Dye replaces those hues and keeps their shading (OKLab: keep L, swap a / b).
- A curated palette of 16 dyes, all of which sit well inside Vale 32, so the pixel version in the world looks like the
  preview. Each dye is an item (made from flowers and forage; systems).
- Only items with a mask show Dye rows; the others say "This can't be dyed" on the row.
- The preview has a toggle: **In the world** (the same pixel pass and palette at play zoom, so you see what the field
  will show) or **Close up**.

**Outfits:** save up to 6 named outfits and wear one with a single tap.

Copy Oddhaven `creator.js` (layout), Tumblefair `editor.js` (instant preview), and Tabard `equip` / `wearSet`; save with
helper G's appearance preset.

### 5.20 Vehicle garage

At the farm garage (☰ → Garage to look). A list of owned vehicles, each with:
- a 3D turntable, with an "In the world" toggle for the pixel pass;
- name (rename), kind, seats, cargo slots, top speed, attachments fitted;
- where it is now ("Parked at the mill"), with **Bring it home** (tomorrow morning, or at once if nobody can see either
  spot) and **Show on map**;
- **Paint**: curated colours, by swapping swatches on the painted atlas (§10);
- **Attachments** (tractor): the list of owned implements, with **Fit** (it appears hitched at the garage) or **Leave in
  the shed**.

The dealer sells vehicles through the shop UI.

### 5.21 Shop UI: detailed, many tools (owner: "not MVP")

**One shop shell for every seller**, driven by data (`data/shops.json`: what they sell and buy, prices, hours, deals).
Sellers: general store, seed shop, market stalls, the mill, the harbour fish market, the vehicle dealer, the animal barn,
the furniture shop, the shelter.

Copy:
- Thousandvale `ui/shop.js` (Buy / Sell / Buy back, greyed rows with the reason);
- Emberveil `loot.js` "quote → apply": the preview is exactly the result, because the sim's `shop.quote()` computes
  every number shown (rule 64);
- Oathwild `win-shop.js` + `tip.js` cards.

```
PORTRAIT (full screen)                         LANDSCAPE / DESKTOP
┌────────────────────────────────┐             ┌──────────────────────────────────────────────────────────┐
│ ← Bramble Seeds  ◉ 1,240     ☰ │             │ ← Bramble Seeds       Open till 17:00         ◉ 1,240  ☰ │
│ ┌───────┐ "Peas are cheap     │             │ ┌──────┐ "Peas are cheap today: the rain did them good."  │
│ │3D shop│  today."            │             │ │ 3D   │                                                   │
│ │keeper │                     │             │ └──────┘ [Buy][Sell][Buy back][Orders]                     │
│ └───────┘                     │             │ ┌───────────────────────────────┐ ┌──────────────────────┐ │
│ [Buy][Sell][Buy back][Orders] │             │ │Deals today: Peas −25 % ★      │ │ Turnip seeds         │ │
│ ★ Deals: Peas −25 %           │             │ │Filter: (•)In season ( )Fits   │ │ Spring · 6 days      │ │
│ Filter ▾  Sort: Profit/day ▾  │             │ │ before season end ( )Regrows  │ │ Regrows: no          │ │
│ ▤ Turnip seeds   20  ▸        │             │ │Sort: Profit/day ▾  Search ⌕   │ │ Sells 42 (bin) ★1    │ │
│   6 d · +3.7/day/tile         │             │ │▤ Turnip    20  6d  +3.7/d ☐cmp│ │ Profit/day/tile +3.7 │ │
│ ▤ Peas ★ 30→22  ▸             │             │ │▤ Peas ★ 30→22 9d +4.1/d ☐cmp  │ │ Fits in season: ✔    │ │
│   9 d · regrows · +4.1        │             │ │▤ Cauliflower 80 12d +5.0 ☐cmp │ │  (14 days left)      │ │
│ ▤ Cauliflower    80           │             │ │...                            │ │ Price, 14 days: ▁▂▂▃ │ │
│ ── selected: Turnip seeds ──  │             │ └───────────────────────────────┘ │ Loved by: Ivo, Mara  │ │
│ (full card inline, see right) │             │ Basket: Turnip ×20, Peas ×10     │ Qty ‹ 20 › [×10][Max]│ │
│ Qty [−] 20 [+] [×10][Max]     │             │ Total 620 → you'll have 620       │ [Add to basket]      │ │
│ [Add to basket]               │             │ [Compare (2)]  [ Buy basket ]     └──────────────────────┘ │
│ Basket 2 · 620 → left 620     │ (sticky)    └──────────────────────────────────────────────────────────┘
│ [Compare 2]   [ Buy basket ]  │
└────────────────────────────────┘
```

**The four tabs:**

1. **Buy:** the stock list.
   - Each row: icon, name, price (deals show the old price struck through → the new one, ★), and key facts by kind:
     - seeds: days to grow, regrows, profit per day per tile;
     - tools: what it improves;
     - animals: produce per day;
     - vehicles: seats, cargo, speed.
   - Greyed rows say why, on the row (rule 10): "Needs farm level 3", "Coop full: 8 / 8", "Not enough coins: need 80".
2. **Sell:** your backpack. At a buyer's dock the vehicle's load comes first; at a stall, the crates you carried.
   - Each row shows **this buyer's price today**, the shipping-bin price, and the best price known elsewhere today ("Bin
     42 · here 55 · Mill 61"), with quality stars and the count.
   - **Sell 1 / Sell N (stepper) / Sell all of this kind:** one button per row ("All 24 for 1,320").
   - **Sell all crops / all fish:** a whole-category button with a summary dialog.
   - **"Keep 1 of each"** toggle: protects the last of each kind, and anything starred as a favourite in the bag.
   - A **"Loved by"** line warns when you're about to sell something a friend's birthday wants this week.
3. **Buy back:** everything sold here this visit, at the price you got. It's cleared when you leave the shop.
   - **Undo last sale:** a one-tap "Undo" chip on the top row right after any sale, for 10 s, full refund.
4. **Orders** (special orders):
   - items not in stock that can be ordered for delivery to your mailbox in N days (out-of-season seeds for the
     greenhouse, rare tools);
   - the townsfolk requests this keeper posts.

**Shared tools on Buy and Sell:**
- **Quantity steppers:**
  - − / + (hold to repeat, speeding up from 1 to steps of 5), ×10;
  - Max = the most you can afford, have or carry. The button says which limit it hit: "Max 20 (bag space)".
- **Basket:**
  - add several lines, then see the total and the coins left after;
  - one "Buy basket": fewer taps, one confirm;
  - bag space is checked before buying ("Needs 3 free slots — you have 2" on the button).
- **Sort:** price, name, profit per day (seeds), days to grow, newest, in season first.
- **Filter chips:**
  - In season now;
  - Fits before season end: computed from today's date + days to grow. A seed that can't ripen in time is greyed with
    the reason "Ripens on Summer 2: after the season";
  - Regrows; Can afford;
  - Kind: seeds, saplings, fertiliser, tools, food, décor.
- **Search box:** desktop and phone keyboards; on a pad, the on-screen keyboard from Thousandvale `osk.js`.
- **Compare:**
  - tick up to 3 rows (☐cmp, or Y on a pad) for a side-by-side table;
  - columns: cost, days, regrows every N days, yield, sell price at the bin and market (by quality), **profit per tile
    per day** and **for the rest of this season** (from the calendar), watering needs, seasons, loved by;
  - best value per row in green, worst in red (rule 5 colours).
- **Price history:**
  - a 14-day sparkline per item on the details card, as a small inline SVG with min / max / today labelled (numbers on
    it, rule 3);
  - a trend arrow on the rows (▲ ▼);
  - market prices change daily (answer 9, from the sim); the bin price stays steady.
- **Daily deals:** a ribbon of 1-3 deals (seeded per day) at the top of Buy. The radio's morning market report reads
  them too.
- **Seed info** (the full card):
  - seasons as 4 season chips;
  - days to first harvest, regrow days, yield per harvest;
  - quality chances by fertiliser, sell prices by quality, profit per day per tile;
  - "Fits this season: ✔ / ✘ (why)";
  - sprinkler or trellis needs;
  - a little 3D render of the ripe plant (from the crop model).
- **"Who loves this":** icons of people you know who love or like it (learned only).
- **The shopkeeper:**
  - a small live 3D portrait at the top (same technique as §5.13);
  - a line that reacts: a greeting by friendship, a comment on what you sell, the deal of the day;
  - friendship discounts shown as a line ("Friends' price −5% (Mara ♥6)").
- **Opening hours** in the header ("Open till 17:00"). Thirty minutes before closing the header turns amber. At closing
  the keeper says goodbye, and a sale in progress still completes.
- **Receipts:** every completed purchase and sale writes a Log line (§5.10), with no toast.

**Controller:**
- LB / RB tabs; the d-pad moves through the list on the left;
- A selects or adds; X = "Sell all of kind" or "Add to basket"; Y = compare tick;
- LT / RT = quantity − / + (hold repeats); Start = buy basket.

**Tests:**
- `shop.quote()` against the result for every action (drawn == done, rule 64);
- undo restores coins and items exactly;
- Max respects the limit it names.

### 5.22 Settings

Tabs, one scroller. Values are kept per device (`shared/store.js`, in try/catch, rule 43).
- **Sound:** Master, Effects, Ambience, Music and Radio (the in-world radio / TV) sliders; "Talk sounds" (off).
- **Graphics:**
  - Quality (Low / Medium / High; Auto picks by device);
  - Pixel size (Chunky / Normal / Fine); Colours (Palette / Full); Outline (on / off); Dither (Off / Soft / Strong);
  - Shadows (on / off); Weather effects (Full / Light); Frame cap (30 / 60).
  - The panel is a side sheet with the world visible, so each change shows live behind it.
- **Controls:**
  - Driving (Point and go / Classic); Hold to repeat (on); Tap the world to walk (on); Left-handed (off);
  - Stick size; Vibration (pad); "Show button hints" (on);
  - rebind keys and pad (the Thousandvale bindings UI).
- **Camera:** default zoom (Near / Normal / Far), look-ahead (on), camera shake (lightning and thunder only; on).
- **Accessibility:** Text size (100 / 115 / 130%), Calm lightning, Ripe marker shape (sparkle, or sparkle + outline for
  colour-blind players), Reduce motion (no screen fades).
- **Game:**
  - Typewriter speed;
  - Day length (solo: 12 / 15 / 20 min; co-op: host only);
  - Pause in menus (solo: on);
  - autosave checkpoint interval.
- **Account:** sign in / out (rgs pill), cloud save status.

### 5.23 What's new · Credits · Report a bug

- **What's new:** `shared/whats-new.js` + `whats-new.css` with `data/changelog.json`. A button on the title and in ☰,
  with an unread dot. An entry at every publish, in player words.
- **Credits:** `shared/credits.js` (`createCredits({ game: 'larkfield' })`). Rows for the font, the CC0 dog and cat
  models, Quaternius bodies and animations (Tabard), Kenney House Kit parts, and sounds (from `sfx/data/credits.json`
  automatically).
- **Report a bug:** in ☰ only (no floating button).
  - A text box, plus an automatic screenshot (the canvas and the HUD, via `toDataURL` after one render).
  - Debug state: screen, farm code, day and time, weather, position, device, build, recent frames from the perf panel,
    the last 20 log lines.
  - The report is saved on the device first, then sent with `AbortSignal.timeout(8000)` to `/api/report/larkfield`
    (LAN fallback inbox). The player sees "Sent, thank you" or "Saved; we'll send it later" (rule 66).
  - Copy Oathwild `win-report.js` and the Thousandvale perf panel.

### 5.24 Co-op lobby / invite

There's no separate lobby: the farm IS the lobby. ☰ → **Invite friends**:

```
┌──────────────────────────────┐
│ ← Invite friends           ☰ │
│ Farm code   A B C D   [Copy] │
│ ┌──────┐  larkfield.games.   │
│ │ QR   │  radgh.com/?farm=   │
│ │      │  ABCD    [Big QR]   │
│ └──────┘                     │
│ (•) Invite only  ( ) Public  │
│ (•) Friends can play when    │
│     I'm away                 │
│ Here now                     │
│  ● You (host)                │
│  ● Ana        [Make host][⋯] │  ⋯ = Remove / permissions
│  ○ Ivo (away 2 min, seat kept)│
│ Guests may: (•)fell trees    │
│  ( )sell animals  spend up   │
│  to ‹ 2,000 ›                │
│ [ Bring my farm home ] (owner)│
└──────────────────────────────┘
```

- A solo farm first shows "Open your farm to friends": one line saying it moves the farm online, and an "Open it"
  button.
- Joining players arrive at the farm gate bus stop with a short fade. Everyone gets a one-line toast: "Ana arrived".
- Non-hosts see Vote-kick in a player's ⋯ menu.
- Copy Wyrmroad `ui/online.js` (QR, Big QR, copy link), Oathwild `screens/worlds.js` (public list) and the Tumblefair
  lobby rules.

### 5.25 In-world screens that aren't windows

- **TV and radio:**
  - Pressing "Watch TV" by the TV cuts to the TV screen filling the view: a 3D presenter (Tabard, in a little studio
    set) gestures beside a painted valley weather map with icons for the next 3 days. Captions appear as dialog text
    (no voice).
  - Channels (‹ ›): Weather, Market report (today's best buyers and deals), Cooking show (a recipe a week), Local news
    (project progress, festivals).
  - The radio (in the house and every vehicle) plays music and reads the same forecast and market lines as captions at
    set times (07:00, 12:00, 18:00).
- **Shipping bin:** "Ship" opens a small Sell-like panel (bin prices, sell all of kind, undo until bed).
- **Mailbox:** flag up = letters. "Read mail" opens Journal → Letters on the newest.
- **Bed:** "Sleep". In co-op it shows "Ready to sleep (2/3)" and "Ask everyone to sleep".
- **Stove and fishing:** cooking shows a recipe list with what you have and Cook ×N. Fishing is a cast / bite / reel
  minigame drawn in the world with a small HTML meter. The systems brainstorm details both; both use the same window
  kit.

---

## 6. Notifications policy

The owner: "On screen stuff I just want to keep minimum." Lessons rule 42: routine events are not messages.

**The rules (enforced by one module, `js/client/ui/notify.js`, with a unit test):**
1. **At most one toast on screen.** It sits under the clock, one line, ≤ 48 characters, for 3 s (4 s if it has a "Go
   there" tap).
2. **A queue of at most 3.** Older items in the queue drop into the Log. The same message never queues twice (dedupe by
   key for 30 s).
3. **No toasts while a window or dialog is open.** They wait until it closes; if they're older than 10 s by then they
   go to the Log only.
4. **The world says it first.** These are shown in the world, with no toast at all:
   - letters → mailbox flag up;
   - ripe crops → sparkle;
   - an animal that needs care → its own idle "nudge" pose (a hen pecking at an empty feeder);
   - shops → sign lit when open;
   - weather → the radio, the TV and the sky;
   - a friend in co-op → their name tag.
5. **What earns a toast** (you can act on it now, or you'd be confused without it):
   - a refused action you just tried, with the reason ("Bag full: 24 / 24", "Needs the copper watering can") — only the
     first time in 10 s;
   - something taken from you without your doing: passing out ("You were carried home, −10% coins"), a vehicle sent
     home;
   - **co-op people:** "Ana arrived" / "Ana left" / "Ana is the host now";
   - a storm or heatwave warning **only if** you haven't seen today's forecast (TV / radio / journal) and it starts
     within 2 game hours — once a day at most;
   - a festival starting today, at 09:00, once ("Spring Fair in the square till 18:00", tap = show on map);
   - something you started finishing elsewhere: "The bridge is built — the coast road is open" (tap = map).
6. **Journal only (the Log + the end-of-day summary):**
   - sales, purchases and gifts given;
   - friendship changes and skill XP;
   - animal produce, crops grown and new letters;
   - requests posted, prices changing and project progress;
   - autosave.
7. **Money** is never a toast. It's the money slide under the clock (§5.6).
8. **Level-ups** are never toasts. They're in the end-of-day summary, where you choose the perk calmly.
9. **Sounds:** a toast makes one soft sound (paper rustle). Warnings use a distant church bell or radio static. No
   fanfares (rule 88). Refusals make a dull wooden "tock". Volume follows the Effects bus.
10. **Settings → Notifications:** "Co-op arrivals" on / off, "Forecast warnings" on / off. Refusals always show (they're
    the answer to your own tap).

Test: `tests/notify.test.mjs` fires 50 events of every kind in a burst and asserts ≤ 1 on screen, ≤ 3 queued, nothing
twice, journal-only kinds never toast, nothing toasts while a window is open, and stale ones go to the Log.

---

## 7. Sound and music direction

Grounded, the country in the time before mobile phones. **No jingles, fanfares or cartoon stings** (lessons rule 88).
Everything is something you'd hear in the valley. All one-shots go through `sfx/` (`Sfx.create({ method: 'hybrid' })`,
`sfx.play(id, { pan, pitch, gain })`, buses sfx / ui / ambience). Only ambience beds loop (game-standards §4).

### 7.1 Sound library: what exists, what's missing

| Need | Have in sfx/ | Missing, to add to Sound Lab as CC0 recordings (shared ids) |
|---|---|---|
| Footsteps | `travel.step`, `travel.step.soft` | `step.grass`, `step.dirt`, `step.gravel`, `step.wood`, `step.tarmac`, `step.snow`, `step.puddle`, `step.mud` (8 variations each, pitch ±4%) |
| Farm tools | `wood.chop`, `water.pour` | `hoe.till`, `can.water` (sprinkle), `seed.sow`, `crop.pull` (soft pop: the harvest-pop), `scythe.swish`, `hand.pick` |
| Forestry | `wood.chop`, `crate.break` | `axe.chop.big`, `tree.creak`, `tree.fall` (whoosh + thud), `log.split`, `wood.stack` |
| Animals | sheep, hen, pig, cow, hawk | `dog.bark.small/big`, `dog.pant`, `cat.meow`, `cat.purr`, `goat.bleat`, `horse.whinny`, `duck.quack`, `rooster.crow`, `songbird.*` (5), `owl.hoot`, `frog.croak`, `cricket` (bed) |
| Water / fishing | splashes, pour, drain | `rod.cast`, `reel.click`, `fish.splash`, `bobber.plop` |
| Cooking | `fire.crackle`, `steam.hiss` | `pan.sizzle`, `pot.bubble`, `knife.chop`, `stove.click` |
| Vehicles | (Roverlands synth engine) | engine via **Roverlands `sounds.js` synth** (two oscillators + low-pass + fake gears: one voice per vehicle kind: car, jeep, truck diesel, tractor putter); `door.car.open/close`, `horn.car`, `horn.truck`, `tyre.gravel` (bed while moving), `hitch.clunk`, `implement.lower` |
| Money | `coin` | `coins.count` (soft clinks for the summary count-up), `till.drawer` (shop, an old cash register drawer — no bell ding) |
| Doors / UI | `door.grind`, `lever.pull` | `door.wood.open/close`, `screen.door`, `mailbox.lid`, `ui.paper` (toast rustle), `ui.tock` (refusal), `ui.page` (journal / map) |
| Weather | thunder, rain beds, storm, wind | `rain.roof` (bed, indoors), `rain.leaves`, `hail` (optional), `wind.gust` one-shots |
| Town | `bell.toll`, `ambience.town` | `church.bell.hour` (on the hour, from the chapel's direction, panned by position), `train.distant` (after the Rail project), `market.crowd` (bed on market day) |

Positional sound: pan and gain from the screen position relative to the hero (ortho camera, so screen x = pan, distance
fades over 30 m). No HRTF needed.

### 7.2 Ambience by place, time and weather

The ambience bus is capped at 0.6, aiming for −40 LUFS (Sound Lab). Beds crossfade over 4 s through `sfx.ambience(id)`:
- **Farm by day:** meadow (songbirds, distant cow, breeze in grass). Dawn adds a rooster once and a fuller birdsong;
  dusk thins the birds and adds crickets.
- **Night:** crickets, an owl now and then, frogs near water, dogs far off.
- **Forest:** woodpecker, leaves, creak.
- **Lake / river:** lapping water, ducks.
- **Coast:** surf, gulls, rigging creak at the harbour.
- **Village:** footsteps, distant chatter (no words), cart / car pass-bys, the bakery bell at opening, the church bell on
  the hour. **Market day:** crowd bed.
- **Weather layers on top:** light rain / heavy rain / storm with thunder one-shots, timed to the lightning flash plus a
  delay by distance; wind bed scaled by `cond.wind`; snow muffles (low-pass on the world buses, quieter steps, a
  `step.snow` crunch); fog (sounds dimmed by 3 dB, a distant foghorn at the coast); heatwave (cicadas, birds quieter).
- **Indoors:** world beds low-passed and −9 dB, plus room tone; rain on the roof when it rains; the stove crackles in
  winter (firewood heats the house — answer).

### 7.3 Music

| Option | For | Against |
|---|---|---|
| A. Wall-to-wall background music | The genre's habit | Owner dislikes clutter; music fatigue; licence work |
| B. **Sparse pieces + silence + a diegetic radio** | Grounded; the radio fits the era (TVs, radios); silence lets the ambience breathe | Needs CC0 / free music to be found (risk) |
| C. No music | Simple | Loses warmth at dawn and in the evenings |

**Pick B.**
- **Morning and evening pieces:** one short acoustic piece (guitar, piano, fiddle, accordion; 1.5-3 min) plays at dawn
  and at dusk, with a set per season.
- **Silence between them:** after a piece, 4-8 minutes of ambience only.
- **The radio** (house, vehicles; on / off with the context button) plays a rotation of era-appropriate CC0 / public
  domain tracks: folk, light jazz, dance band. The forecast and market report are read as captions at set times.
- **Festivals** get their own live-band piece in the square (diegetic, from the band's position).
- **No victory music.** The end-of-day summary has soft room tone and the count-up clinks.
- Licences go into Credits.
- The music bus ducks under dialog (−6 dB).

---

## 8. Testing plan and folder layout

**The PC rule (C:\claude\CLAUDE.md, 2026-12-01 lock-ups):** one heavy job at a time. Headless browsers run on the GPU
through `tools/browser-guard.cjs` (which takes the machine-wide lock). Never a browser and Blender at once. Helpers run
node tests only. **The lead does all browser looks**, one at a time. The full playground suite is never run unprompted
(scoped publish gate).

### 8.1 Unit tests (node --test, fast, the bulk of the safety net)

- **sim:**
  - `clock.test` (day rollover, passing out, pause rules solo vs co-op);
  - `crops.test` (growth by days and weather, rain waters, missed watering waits and never kills — genre "nothing
    lost" — and season end);
  - `farm.test` (tile verbs, hold-repeat along a row, implements' 3-tile strips through the same verbs);
  - `weather-day.test` (forecast honesty: `sure` matches outcomes over 20 seeded years);
  - `economy.test` and `shop.test` (`quote` == result, undo, Max limits, daily prices inside their bands, the bin
    steady);
  - `people.test` / `schedule.test` (every person reachable at every scheduled spot, nobody inside a wall, schedules the
    same on server and client for the same clock);
  - `gifts.test`; `animals.test` (crowd: no overlaps, herds stay in pens);
  - `vehicle.test` (§3.7 zero-contact matrix, top speeds per surface, reverse, trailer jack-knife cap, hitch range);
  - `projects.test` (unlock changes the walk grid and roads: the bridge is walkable and driveable only once open);
  - `save.test` (round-trip of every field, rule 36; Worker → server → Worker byte-identical; migrations from fixtures);
  - `save-summary.test` (`describe`, conflict kit §4.7).
- **world:**
  - `terrain.test` (tile reader == the bake's heights at sample points);
  - `walk.test` (drawn == walked: every road and bridge driven along three lines each way every 1 m, lessons rules
    22-23);
  - `layout.test` (no tree / prop / house footprint on a road, a bridge deck or another house; every door opens onto a
    street; every road / river crossing has a deck — rules 24-25; trees ≥ 10× a person, rule 74);
  - `farm-flat.test` (every farm tile level).
- **net:**
  - `protocol.test` (unknown / oversize / flood dropped);
  - `snap.test` (deltas rebuild the state);
  - `link.test` (Worker and socket give the same stream for a scripted session).
- **client (pure parts):**
  - `smooth.test` (§1.3 camera chain, uneven frames);
  - `pixel.test` (cell size, low picture size, slide maths, dither tied to the world);
  - `notify.test` (§6);
  - `bindings.test` (every key has one owner, rule 34);
  - `format` / `names` (no raw ids).
- **Data knob checks** (rule 32): move each `tuning.json` value to an odd number and assert the game changes
  (`tests/tuning-readers.test.mjs`).

### 8.2 Goal bot (plays a season, no browser)

`tools/season-bot.mjs`, copying the idea of Kindlewild `tools/bot.mjs`. It runs `js/sim/world.js` directly at full speed:
a scripted farmer that wakes, waters, plants what the shop's Compare says is best, harvests, ships, drives to the best
market, talks to two people a day, gives gifts, feeds animals, funds projects, and sleeps.

Over one season (and a 4-season run nightly), it must:
- reach the farm level and income targets the systems brainstorm sets (written as `_goal` in the data, lessons rule 81
  style);
- unlock the first project;
- never get stuck (path, bag full, money below zero);
- not reach the same targets by idling (the idle bot reaches < 20% of them).

It writes a report (money per day, energy use, time spent per activity) to `test-results/larkfield/season-<seed>.json`.
Balance is a report, not a guess.

A **co-op bot** (2-4 bots on one sim, then on a real local server over sockets, rule 35) checks shared money, sleep
votes, host passing and a dropped seat coming back.

### 8.3 Screens (strict walk) and phone checks

- `tests/walk.mjs` with `strict: true` from the first screen; a line for every screen in §5 as it lands. Play screens
  list `input: [...]`, `inputPhone` taps and `live: true`. Run with `WALK=1` only for new or rebuilt screens (owner
  2026-11-30: speed over polish).
- One **phone check script** (copy Tumblefair `tools/phone-check.mjs`): real CDP touch on the stick and the context
  button at 360 / 390 / 414 widths, both orientations, plus `elementFromPoint` over every HUD button (rule 15).
- `tests/ui/smooth-browser.mjs` (§1.3) and a shader-build count during a lightning storm + a lamp-lit night (must be 0
  after warm-up, rule 29).
- One look by eye (screenshots) for each new screen and at dawn / noon / dusk / night / rain / snow / fog. Plus the before
  / after numbers for any change to the look (lessons rule 75: no wash-out).
- `tests/ui/stale-tab.mjs` (conflict kit part 4).

### 8.4 Folder and file layout

```
prototypes/larkfield/
  index.html                 the one page (title → play), stopPageZoom, module entry
  README.md                  Status / Play / Next / Parked + history
  css/                       larkfield.css (tokens, frames), hud.css, windows.css, shop.css, map.css, creator.css
  docs/                      BRIEF.md, brainstorm-*.md, PLAN.md, feel-log.md
  data/
    tuning.json  changelog.json  palettes.json  sky.json  bindings.json
    items.json  crops.json  shops.json  people/*.json  schedules/*.json  lines/*.json
    animals.json  pets.json  vehicles.json  implements.json  projects.json  festivals.json  recipes.json
    interiors/*.json  sounds.json
    world/ brief.json  map.json  towns.json  hash.json  tiles/*.wbt  scatter/*.json  nav/*.bin
  js/
    sim/       PURE farm world (§4.2): world.js clock.js sky.js weather-day.js farm.js crops.js economy.js shop.js
               people.js schedule.js gifts.js animals.js pets.js vehicle.js trailer.js items.js skills.js
               projects.js mail.js festivals.js save.js save-summary.js rng.js
    world/     PURE map: terrain.js (tile reader) walk.js interior.js nav.js places.js
    net/       protocol.js snap.js link.js (Worker | socket)
    worker/    sim-worker.js
    client/
      main.js  app.js  input/ (bindings, touch, pad, keyboard, hints, cursor)
      render/  pixel.js (moved shared style + slide) camera.js world-chunks.js ground.js farm-tiles.js crops.js
               houses.js interior.js trees.js props.js water.js sky-light.js lamps.js weather.js people.js
               animals.js birds.js vehicles.js marker.js portrait.js
      ui/      kit.js card.js names.js notify.js hud.js title.js farms.js creator.js naming.js loading.js menu.js
               backpack.js journal.js summary.js map.js map-paint.js talk.js people.js skills.js projects.js
               animals.js adopt.js wardrobe.js garage.js shop.js settings.js invite.js report.js tv.js
      audio/   sound.js (sfx bridge, beds, engine synth from Roverlands), music.js
  server/      main.mjs hub.js store.js rgs.mjs admin.js static.js (Oathwild skeleton)
  ops/         start.sh install.sh larkfield.service larkfield-dev.service
  tests/       sim/*.test.mjs world/*.test.mjs net/*.test.mjs client/*.test.mjs walk.mjs ui/*.mjs fixtures/
  tools/       bake-world.mjs season-bot.mjs coop-bot.mjs feedback-report.mjs phone-check.mjs
```

Kit changes (made in the kits, documented there, not copied into the game; "town pieces go in the House Kit"):
- **biome-styles:** the pixel style as a shared module.
- **housekit:** night-window emissive mask + `uHkNight`, `cutTag`, door lists, farm buildings (barn, coop, silo,
  garage, packing shed; helper H is adding several).
- **netkit:** modern surfaces (tarmac, gravel, dirt track) and road markings.
- **biomekit:** `weather-scene.js` with the ortho / cell / area options (helper I).
- **treekit:** the `material.userData.kind` tag.
- **faunakit:** CC0 dog / cat rows.
- **tabard:** farm clothes, tool props, a dye mask, named clips (`Driving_Loop`, `Sitting_Idle_Loop`, `PickUp_Table`,
  `Push_Loop`, `Fixing_Kneeling`, `Crouch_Fwd_Loop`) and procedural tool swings (hoe, axe, watering can, scythe, rod
  cast).

---

## 9. Build order for one long overnight session (lead + up to 3 helpers)

Principles:
- Helpers never edit the same files (ownership by folder, below).
- One heavy job at a time (browser-guard). Helpers run node tests only, and the lead does every browser look.
- Every step ends with its acceptance check passing and a commit by path (sandbox: auto-commit).
- A checklist lives at `agent/larkfield-checklist.md` (the lead keeps it current, so a reboot loses nothing).

### Phase 0: lead, ~45 min (everyone waits)

1. Scaffold the folders (§8.4): `index.html`, README status block, `data/tuning.json`, `changelog.json`, an empty
   `tests/walk.mjs` (`strict: true`).
2. Write the **contracts** the helpers code against:
   - `js/net/protocol.js` (every message with its fields);
   - `js/sim/world.js` interface (`createFarmWorld({ seed, save, data, now })` → `step(dt, inputs)` /
     `snapshot(forPlayer)` / `apply(ui)` / `endDay()` / `export()`);
   - the data schemas (crops, items, shops, people, vehicles) with 2 example rows each;
   - the **mock state** file `tests/fixtures/mock-state.json` that UI code renders from.
3. Move the pixel style into a shared module (§1.4) and check that Biome Styles still runs (one browser look).

Acceptance: `node --test prototypes/larkfield/tests` runs (empty-green), `game-lint` clean, Biome Styles pixel look
unchanged (one screenshot before / after).

### Phase 1: four parallel tracks, ~4-5 h

| Track | Who | Owns (only these paths) | Builds | Acceptance |
|---|---|---|---|---|
| **A. World** | helper 1 | `tools/bake-world.mjs`, `data/world/**`, `js/world/**`, `tests/world/**` (+ netkit surfaces, in netkit) | The brief, the bake (worldbuild → netkit → housekit settlements → biomekit regions), tile reader, walk grid, nav, interiors from plans, farm levelling | Bake is the same byte for byte twice; `walk.test` (every road / bridge both ways), `layout.test`, `farm-flat.test` green; bake < 60 s; data < 20 MB |
| **B. Sim + server** | helper 2 | `js/sim/**`, `js/net/**`, `js/worker/**`, `server/**`, `ops/**`, `tests/sim|net/**`, `tools/season-bot.mjs`, `tools/coop-bot.mjs` | Clock, weather days (biomekit weather.js), farm tiles + crops, shops / economy with `quote`, people schedules, animals (crowd), vehicles + trailers (pure), projects, mail, save + migrations, Worker host, Oathwild-style server | All sim tests green; season bot reaches the goals and the idle bot doesn't; a real-server test with 2 socket clients (rule 35); Worker ↔ server save byte-identical |
| **C. UI screens** | helper 3 | `js/client/ui/**`, `css/**`, `tests/client/**` (pure UI tests), `tests/walk.mjs` entries | Every screen in §5 rendered from `mock-state.json` through the window kit: title, farms, creator (Tabard), naming, loading, HUD, ☰, backpack, journal, summary, map paint, dialog layout (portrait hole), people, skills, projects, animals, adopt, wardrobe, garage, shop (all tools), settings, invite, report, TV | `game-lint` clean; pure tests for `notify`, `names`, shop maths display; each screen listed in walk.mjs. **No browser runs by the helper**: the lead walks them in Phase 2 |
| **D. Renderer + vehicles drawing** | lead | `js/client/render/**`, `js/client/input/**`, `js/client/audio/**`, `js/client/main.js`, `app.js` | Pixel pipeline with slide + world-tied dither, ortho camera + zoom steps + look-ahead, chunk streaming from track A's data (start on a small test tile until A lands), ground + farm-tile texture, crops instancing, House Kit chunks + cutaway, trees / props, water with sky reflection + moon glints, sky light + palette day / night, lamps + windows, weather hook, Tabard people (budget), animals, birds, vehicles drawn from sim, tile marker, input (touch / keys / pad) | `smooth.test` + `pixel.test` green; one browser look at dawn / noon / dusk / night, rain, snow (screenshots looked at); draw calls / triangles within §1.7 on a phone-sized window; 0 shader builds after warm-up |

Tabard models (farm clothes, tools, dye masks) are a **Blender + browser** job that needs the heavy lock. It runs after
Phase 1's browser looks, or by the people + models brainstorm's own helper while nothing else holds the lock (one
heavy job at a time).

### Phase 2: integrate, ~2-3 h (lead, helpers on fixes in their own folders)

1. `app.js` joins it all: Worker link for solo, UI from live state instead of mock. One path: title → creator → farm →
   play.
2. Player-path spec (Part 4 check 4):
   - title → create → start;
   - W moves up the screen;
   - till, plant, water, sleep, summary, harvest, ship;
   - drive to a buyer and sell a load;
   - talk + gift with portrait;
   - every menu by keyboard AND pad;
   - zero console errors.
3. Strict walk of every screen, desktop + phone (`WALK=1`), fixing what it finds.
4. Co-op: a local server, two browsers (one heavy job: both pages in one browser process): invite by code, a shared
   field, a passenger ride, sleep vote, host leaves.
5. Smoothness browser check and the phone touch check.

### Phase 3: sound, polish and go live, ~1-2 h

1. Sound beds and one-shots in (new Sound Lab ids recorded or synthesised as CC0; banned list respected), engine voices,
   music hookup (or silence + radio placeholder ambience if no music is found: write it in the README Parked line).
2. What's new entry, Credits rows, README card (Play / Checked / Not checked / Still broken / Still to do / Guessed /
   Not yet played by a person).
3. Go live (owner: push it live unless he says hold):
   - add `larkfield` to `REPORT_GAMES` and `FEEDS`;
   - add `update_larkfield` to the RGS repo;
   - games.json entry + a real in-game screenshot (1280×720);
   - `tools/go-live.sh larkfield`, then `deploy.sh update playground` and `deploy.sh update larkfield`;
   - live look (desktop + phone).

**Ownership guard:** each helper's brief lists its paths. A change needed outside them is asked of the owner track
(or the lead) through the checklist, never made directly. `git status` before each commit; commit by path.

---

## 10. Open questions and risks

1. **No CC0 dog or cat model exists in the repo.** The Fauna Kit has the fal.ai village dog / cat (paid, not CC0;
   `cc0: []`). The owner asked for CC0 dogs / cats with many options. Plan: source CC0 rigged dog / cat packs (low-poly
   animal packs from CC0 creators are the likely source — check the licence of each file and add Credits rows), add
   them as Fauna Kit rows, and give them coats by texture tint. Several breeds come from a few base meshes with
   scale and proportion changes (ears, tail, snout, size). If none are good enough, ask the owner before using the fal
   pair.
2. **Roverlands vehicles are untextured** (vertex-coloured kit parts), and lessons rule 77 forbids untextured models in
   any 3D game. Plan: model the Larkfield vehicles (pickup, jeep, box truck, tractor, implements, trailers, bus) as
   textured kit parts on a painted atlas, House Kit style (UVs onto painted swatches with wear and grain). Paint colours
   are swatch swaps. This is a models job (people + models brainstorm), and the biggest new-art item after Tabard
   clothes.
3. **House Kit has no interiors and no night windows.** Interiors come from Oddhaven's `planInterior` adapted to House
   Kit footprints. Windows need an emissive mask in the atlas. Both are new kit work and both are needed for the night
   look and the cutaway.
4. **`biomekit/js/weather-scene.js` doesn't exist yet.** §1.6 lists what Larkfield needs from it (ortho view, cell-sized
   streaks, view-box fill). If helper I's version lands without these, the lead adds them in the kit.
5. **`worldFromTiles` (the tile reader) doesn't exist.** Track A writes it in `js/world/terrain.js`. It belongs in
   worldbuild later.
6. **Calendar length.** The weather module uses 28-day seasons; the answer-6 default was 21 days (the owner said "you
   decide"). It's a data value in both. The systems brainstorm picks, and the forecast runs with any length.
7. **Day length vs a large world.** 15 real minutes for 20 game hours and a ~2.5 min drive across the valley. A market
   trip costs ~10% of a day. Tune with the season bot's time-per-activity report.
8. **Real phones are unmeasured.** Every number in §1.7 is from this PC's GPU in phone-sized windows (biome-styles).
   Get the owner to open the soak link on his iPhone early (Oddhaven `?soak=1` idea: drive and walk 10 minutes, post
   numbers to the LAN inbox).
9. **Pixel art + Tabard faces at 20 cells tall.** Faces may read as mush in the world. That's acceptable (the portrait
   carries the face), but check name tags and the outline at Near zoom.
10. **The moon glint is art-directed**, not physical: the moon's arc is tuned to pass the reflected view direction. If
    the owner expects to *see* the moon in the sky, the only place is the water and the title / TV scenes. Say so when
    showing it.
11. **Dye quality.** It only works on items painted with a dye mask, so dyeable clothes must be painted with masks from
    the start (people + models brainstorm). Answer 19's "will it work well?" is yes for those items and not offered for
    others.
12. **Gesture clips don't exist** (no wave / hoe / axe / watering / fishing clips in `anims.glb`). Plan: procedural upper-body moves and tool swings
    (Oathwild `moves.js` approach). Risk: they look stiff next to the library clips. Budget a polish pass, or a paid clip
    pack only with the owner's OK.
13. **Music sourcing.** CC0 / public-domain acoustic and era radio music has to be found and credited. If none is
    good enough, ship with ambience + silence and say so (never jingles).
14. **Droplet capacity** (1 vCPU / 2 GB) with many open farms. Capped at 40 open farms with a polite refusal. Watch
    `/status` after launch.
15. **Co-op guest characters.** Is a guest's character on a friend's farm the same as on their own farm? (Picked:
    separate, sharing only the look.) The systems brainstorm may want skills to travel. Decide before saves ship,
    because changing it later needs a migration.
16. **Point-and-go driving vs players who want classic controls.** Both exist. If playtests show trouble with tight
    turns, add an auto-reverse helper near walls.
17. **Same valley for every farm.** Picked for testability and authored townsfolk. If the owner wants variety, the seed
    could choose between 2-3 baked valleys later (each one a full bake + tests).
