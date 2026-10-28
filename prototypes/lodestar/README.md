# Lodestar

A pixel-physics city-and-defence game played from a commander's bunker (independent project by Radley Sustaire,
sandbox). The spec is `docs/PLAN.md` (it overrides `docs/BRAINSTORM.md`); the owner's words are `docs/OWNER-BRIEF.md`.
Each milestone appends its own section below.

Run: dev server `tools/serve-both.sh` at the playground root, then `http://<LAN IP>:8401/prototypes/lodestar/`
(8441 over https for a controller).

---

## M2 — The bunker (the console)

**What it is.** The whole interface is a desk of physical machines round a CRT, and every machine is also a fast
control (PLAN §0.1–0.2). Plain HTML/CSS/SVG machines, synthesized room sounds, no images, no build step.

**Screens.**
- **Title = the bunker hatch** (`js/console/title.js`, `css/title.css`): NEW GAME (difficulty, map size, seed — knobs
  and a nixie seed readout with ROLL), CONTINUE (the last world's seed + settings, from localStorage
  `lodestar.lastGame`; real saves arrive in M8), WHAT'S NEW (`shared/whats-new.js`, `data/changelog.json`, empty until
  the first publish), SETTINGS. Starting spins the wheel and swings the hatch open (under a second; skipped with
  reduced motion).
- **The desk** (`js/console/desk.js`): one DOM, three CSS layouts — desktop grid (`css/bunker.css`), phone portrait
  and phone landscape (`css/phone.css`, breakpoint `max-width: 899px` or `max-height: 559px`). On a phone the scope,
  the lamp strip and a strip of mini knobs stay on screen and everything else lives in ONE fixed-height drawer that
  pages — TOOLS · DIALS · TIME · LOG · MORE — and never scrolls. On a desktop a pulled-out drawer takes the lower part
  of the scope's bay (the scope shrinks above it; nothing is ever covered).

**Machines** (`js/console/machines/`, registry `machines/index.js` — one line per machine, append only):

| Machine | File | Controls |
|---|---|---|
| Tactical Scope | `scope-bezel.js` | the picture; grid-reference stencils round the glass; readout (pen grid square, cell, range, filter); DEGAUSS (colour wobble, thunk); CHART / filter / TIME STOPPED stamps |
| Range knob | `range.js` | 6 detents ¼ ½ 1 2 4 8 px per cell; ¼ and ½ draw the chart (`js/render/chart.js`) |
| Filter selector | `filter.js` | SIGHT works; ORE / FLOW / THREAT show their empty layer ("NO SURVEY DATA"…) — M3/M4 add to this file |
| Tool bank | `toolbank.js` | BUILD WALL ROAD RAIL ORDER CLEAR toggles, one up at a time (slap); RAIL capped until unlocked |
| Time dial | `timedial.js` | PAUSE 1× 2× 4× (0/20/40/80 ticks a second) |
| Teletype | `teletype.js` | typed-out log, red ribbon lines, OLDER / NEWER pages, PIN (cork strip); M8 adds the daily report printer |
| Radio | `radio.js` | speaker grille, signal lamp, subtitles (voices arrive in M11) |
| Alarms + Klaxon | `alarms.js` | RAID FIRE CONVOY HQ BASE jewel lamps (press a lit one = scope jumps there), klaxon on RAID/HQ blink, MUTE, LAMP TEST |
| Day clock | `dayclock.js` | sun/moon disc behind a window + nixie time; M11 adds the barometer |
| ☰ menu + Settings | `menu.js` | Return, What's new, Settings, Quit to title. Settings: SOUND, QUALITY, PAD PEN knobs; ROOM HUM, RADIO VOICE, CRT GLASS, TOUCH PEN ABOVE FINGER toggles |
| Drawer bay | `desk.js` | groups FRONT / LOGISTICS / ARCANE / SPACE as tabs; RESERVED plates for every machine not yet earned |

**Parts** (`js/console/`): `knob.js` (pure `knobModel` + DOM knob: drag, wheel, key, pad, tap a detent; `mini` 44 px
variant where a tap on the left/right half steps it; `bind` gives one value several faces — the phone strip knob and
the drawer knob turn together), `switch.js` (bank of bat-lever toggles, pure `pressSwitch`), `lamp.js`, `pen.js`
(light pen), `padnav.js` (controller), `view.js` (pure: centre + range, grid refs; screen north = smaller y),
`settings.js` (pure load/save with try/catch), `state.js` (tiny observable store), `link.js` (the line to the world).
Sounds: `js/audio/room.js` (detent clicks that climb in pitch, toggle slaps, push-button clunks, teletype hammers +
bell, squelch, klaxon, degauss, freight lift + crate, hatch, 50 Hz hum + fan). Overlay glyphs: `js/render/sprites.js`.

**Inputs.** Every knob: drag (right/up = clockwise, 26 px a detent), wheel (one notch a detent; trackpads accumulate),
arrow keys / Home / End when focused, tap a labelled detent, and the controller. Keyboard: WASD / arrows pan (W =
north), Q E or − = range, F filter, 1–6 tools, Space pause, `,` `.` time, G degauss, Esc = undo pen point / close drawer
/ drop tool / menu. Mouse: drag with no tool or right/middle drag = pan, wheel on the glass = Range at the cursor.
Touch: one finger pans (no tool) or draws (tool up) with the reticle 40 px ABOVE the finger and a dotted cord to it;
two fingers pan + pinch (pinch steps the Range knob a detent at a time). Controller (`padnav.js`, Tumblefair's model):
d-pad walks an amber highlight between controls (spatially, edge to edge), the machine holding it lights its amber
FOCUS lamp; A presses; **A on a knob grabs it** (lamp turns green), d-pad turns it, A/B lets go — so the d-pad can never
get trapped; B backs (undo point → close window → close drawer → drop tool); LB/RB jump machine to machine; left stick
= light pen (snaps to the HQ when you let go near it; pushing past the glass edge pans), right stick = pan (up =
north), LT/RT = Range, Select = Filter, X = Tool bank, Start = ☰. Gamepads need https: port 8441 (dev) / 8442 (stable).

**Fog of war** (rule in `js/console/stub/fog.js`, node-tested): quarter-res field, 0 never seen (crawling static), 1
seen before (the last picture in grey), 2 live (full colour). Live = inside a sensor circle (HQ: 160 cells,
`console.json sight`) AND gas below `smokeBlocks` AND (daylight ≥ `darkBelow` OR light ≥ `litAbove`). Seen stays seen.

**The console grows.** `data/console.json` lists every machine with its group, place (`desk` or `drawer`) and the
unlock that delivers it. A `machineUnlocked` event (§3.4) drops a crate down the freight lift into its RESERVED slot
(lift whine, thud, "THIS SIDE UP"), the teletype prints the delivery, and the slot becomes a live drawer pull. A machine
whose milestone has not landed yet arrives as a placeholder panel.

**Behind the glass (until M1 is wired).** The console talks to the world only through `js/console/link.js`: commands
out (§3.3 shapes), §1.2 frames in (chunks of §3.1 cells, quarter-res `gas`/`fog`/`light` fields, `hud`, `events`).
Today the other end is a STAND-IN world (`js/console/stub/world.js`, pure, seeded, node-tested) with grass/forest/
sand/river with fords/lake/lava/cliff plateau/outcrops, an HQ spot, a forest fire whose smoke blinds the sensor, a
day/night clock and plain-word `refused` answers for every build/draw command. It is drawn by a stand-in 2D renderer
(`js/console/stub/scope2d.js`). **`index.html?world=m1`** runs M1's real world instead, through
`js/console/m1-bridge.js` (M2's file — M1's files are untouched): `createM1Link` starts M1's worker
(`init / view / rate / cmd` in, `ready / frame` out, and sends the visible rectangle every frame), and
`createM1Renderer` wraps M1's WebGL scope (`createScope` → `setWorld / putChunk / putGas / putFog / setDebris /
event / render / readAt`). Until the worker sends a fog field of its own, the bridge works the fog out on the page
with the same rule (`stub/fog.js`) from the gas in the frames and the HQ's sensor circle; when M1/M3 send
`fields.fog`, pass it through and delete that block. Tested by `tests/m2-m1bridge.spec.js`.

**window.gameEye** (`js/eye.js`): `state()` → screen, modal, drawer, page, tool, range {index, ppc, chart}, filter, pen
{x, y, grid, src}, tick, rate, needles {day, hour, daylight}, lamps, view, focus {machine, label, grabbed}, machines.
`act('probe', x, y)` (fog + drawn pixel together), `act('unlock', id)`, `act('hour', h)`, `act('smoke', x, y)`,
`act('centre', x, y)`, `act('hq')`, `act('padMark', selector)`, `act('flush')`.

**Tests.** Node: `node --test prototypes/lodestar/tests/m2-*.test.js` (knob model incl. odd-knob drag threshold, switch
bank, teletype paging, view north + zoom anchor, grid refs, pad spatial pick, settings with a throwing storage, chart
downsample keeps cliffs/lava/ore, frame merge, console.json shape + registry rows, banned names, fog rules incl.
odd-knob thresholds, stand-in world purity + repeatability + refusals). Playwright (run alone, under the lock):
`flock /tmp/claude-1000/farhold-pw.lock node_modules/.bin/playwright test prototypes/lodestar/tests/m2-` from the
playground root — `m2-knobs` (every knob × every input × every detent, desktop + phone), `m2-gamepad` (title → game →
every machine → ☰ → back with A/B/d-pad only; sticks; phone handles), `m2-layout` (5 sizes incl. 402×780 and
780×402: no overlaps, every tap target ≥ 44 px, nothing scrolls, nothing off screen — title, its windows, the desk,
every drawer page, an open drawer, menu, settings), `m2-scope` (drawn == measured fog: outside the radius never live
and drawn grey, inside live and in colour; smoke over a lit cell hides it; night keeps only lit spots live; W/up pan
north; wheel = Range; chart view; crate delivery; tool bank; settings survive a reload). Every spec asserts zero
console errors. Screenshots: `node prototypes/lodestar/tools/shots.mjs` → `shots/m2/` (MORE=1 adds every phone page).

**Not in M2 (by plan):** the "!" report button and account pill (M8), radio voices (M11), FLOW/ORE/THREAT contents
(M3/M4), the barometer (M11), real saves (M8).

---

## M1 — The cell world

**What it is.** The flat pixel world the whole game stands on, and the page that proves it looks right and runs fast
enough before anything else is built: `bench.html` (paint toy + perf readout, kept forever as the perf check).

Open it: `http://<LAN IP>:8401/prototypes/lodestar/bench.html` (options: `?seed=7&size=small|normal|large&crt=0&q=low|standard|high&zoom=2`).
Tools along the bottom: Pan, Paint (pick a material — grass, dry grass, trees, soil, sand, rock, coal, crystal,
shallow/deep water, lava, wall, cliff, road), Fire, Blast, Big blast, Frost, Lightning, Rain, Lamp; `⋯` opens brush
size, time of day, wind direction and strength, quality, CRT, speed, seed + map size, "80 fires", "50 blasts", global
rain, and "Next sight" (jumps between the HQ spot, the fords, the lava field and the plateaus). Wheel / pinch zooms
through the six Range detents (¼ ½ 1 2 4 8 px per cell); WASD / arrows pan (W = screen north); right-drag pans.

### How a cell works (PLAN §3.1)

One `Uint32` per cell: `mat` (8 bits, index into `data/materials.json` `list` — order fixed, new rows append), `temp`
(8 bits on `tempCurve`, ambient 60 ≈ 20 °C), `amt` (8 bits: fuel left, ore left, or wall hit points), and flag bits
`burning owned scorched road bridge rail edge wet`. **There is no height anywhere** — relief is worked out by the
renderer from the material's `relief` and a position hash, and no rule reads it.

The map is ONE buffer laid out chunk by chunk (`js/world/grid.js`): chunk `ci` is cells `[ci·4096, ci·4096+4096)`, so
`grid.chunk(cx, cy)` is a real `Uint32Array` per 64×64 chunk (what frames and saves send) while the rules still walk
across borders with one index function. Quarter-res fields (one byte per 4×4 cells): `gasDensity`, `gasKind`, `wet`,
`fog`, `noise`, `glow`, `light`.

**Sleeping chunks.** Only awake chunks run the fire/heat rules. A chunk wakes when something touches it (paint, a
blast, debris, a spark) and stays awake while anything in it burns or is hotter than ambient; then it sleeps. Gas, wet
and regrowth keep their own per-chunk "awake" flags.

### The rules (all in `js/world/`, all pure and deterministic)

| File | What it does |
|---|---|
| `fire.js` | Every tick. A burning cell (and lava next to something burnable) heats its 8 neighbours — side 4, diagonal 2, times the **wind table** (`fire.windWeights[strength][0 downwind … 4 upwind]`). A flammable cell warms by `gain` per 4 heat and catches at `igniteAt`; `gain` is worked out from the material's `ignite` ticks so one calm side neighbour lights it in **exactly** that many ticks (odd-knob tested). Wet cells take heat only `wetHeat` of the ticks. Road, bridge and cliff cells never burn; heat only goes through a diagonal corner if one of the two side cells can burn, so a one-cell line of stone or a diagonal road is a real firebreak. Burning spends fuel and puffs smoke; at zero the cell becomes its `burnsTo` (scorched ground, ash), glowing and cooling. Water that gets heat steams; ice melts. Only burning cells are visited in the scatter pass (a list kept by the apply pass), and idle cells cost one masked compare. |
| `gas.js` | Every 2nd tick, awake gas chunks only: diffuse, decay, and the wind carries `advect[strength]` of each cell downwind. Kinds: smoke, steam, ash. `gas.blindAt` is where it blocks sight. |
| `blast.js` | Breaks ground instead of digging it: core → the material's `blast` result (ground → rubble, tree → burning log), ring → `blastRing` (grass → scorched); everything inside gets hot (glowing rubble), burnables catch, ice melts, water steams, walls lose hit points. Broken cells throw debris. Emits an `explosion` event. |
| `debris.js` | Particles on a fake arc (a pretend height used only for drawing). Caps: `debris.max` (300) alive, `landingsPerSecond` (80) turning into cells; a spawn over the cap is refused, a landing over budget waits on the ground then vanishes. Landing: hot into water → steam; hot on burnables → fire; on bare ground → rubble. |
| `water.js` | `frost` (water → ice / thick ice, fires out, very cold — thaws back by itself in about 40 s, `frost.warmEvery`; heat melts it at once), `lightning` (floods the charge through CONNECTED water, 4-way, within `floodRadius` and `floodMax`; ice does not conduct; a dry strike scorches and lights), `rain` (a shower over a circle). |
| `slow.js` | Every 20 ticks: thaw, wet field (rain up, drying down; crossing `wetAt` sets the cells' wet bit, `mudAt` turns bare soil to mud), regrowth (scorched → grass over `regrowTicks`, ash → scorched, rubble → gravel), and the coarse `light` field (is this spot lit at night). |
| `fog.js` | The three-state fog field (never seen / seen before / live) from sensor circles, blocked by gas and by darkness. M2's console has its own stand-in (`js/console/stub/fog.js`, used by `js/console/m1-bridge.js` when the desk runs on this world with `index.html?world=m1`); this is the world-side version for when the fog moves into the sim. |
| `vectors.js` | Polylines rasterised into cells (cliffs now; walls, roads, rails later) — so the drawn line and the blocked cells are the same cells. |
| `edges.js` | `walkable()` and the walking flood (8-way, no cutting a blocked corner). |
| `mapgen.js` + `noise.js` | The home world (below). |
| `world.js` | Wires it together: `createWorld(data, { seed, size })`, `step()`, `blast/ignite/frost/lightning/rain/paint`, `hash()`. |

Every number is in `data/materials.json` (`fire`, `gas`, `blast`, `debris`, `frost`, `lightning`, `wet`, `slow`
blocks plus the per-material rows) and `data/mapgen.json` (the home archetype). `js/sim/rng.js` is the seeded
generator: `split(name)` gives each system its own stream keyed by NAME, so adding a system never shifts another;
trig comes from a table built with + × ÷ only.

### The home map (`js/world/mapgen.js`)

One long river edge to edge (deep channel, shallow edges, **2–4 fords** where the channel stops), 1–2 lakes on it and
maybe one more, the HQ spot on open land away from the water, a lava field ringed in basalt far from the HQ
(obsidian where it meets water), 1–2 plateaus whose rims are **cliff polylines with 1–2 gaps**, ground cover from two
noise fields (grass, dry grass, forest with clearings and shrubby edges, soil patches, beaches), and rock outcrops of
copper, iron, coal, building stone, silica sand and mana crystal — one of each of the first four within reach of the
HQ. Last, a walking flood from the HQ: any land it did not reach gets a ford cut to it (islets in deep water become
water). `meta` carries the HQ spot, fords (with their crossing direction), lakes, lava, plateaus, cliff polylines and
outcrops.

### The worker (`js/worker/sim-worker.js`)

Owns the world; the page sends commands (`dev.*` paint-toy commands in M1) and the view rectangle. Each frame posts
only chunks that changed AND are in or next to the view (≤ 96 a frame, centre first), the changed gas chunks, the
debris list and the events. Every buffer is a fresh copy and is **transferred**, never shared. M3 swaps the bare world
for `js/sim/index.js`; the frame shape stays.

### The renderer (`js/render/`, raw WebGL2)

`scope.js` keeps its OWN copy of every chunk it has been sent (same layout as the sim) and one `R32UI` world texture
holding the sim's exact 32 bits (updated a chunk at a time), plus an RG8 gas texture and an R8 fog texture.
Passes:
1. **Emitter pass** (`light.js`) — a world-space light buffer over the view plus a 40-cell margin, one texel per 2/3/4
   cells by quality: fire, lava (animated crust), lamps, crystal, hot ground; then point splats for hot debris,
   blast flashes, lightning through water. A dual-filter blur sums five scales with a gain of 1.35 per scale, so a lamp
   lights ~15 cells, a fire front ~30, and a lava field the whole plain. Because it is in world space, a glow covers the
   same metres at every zoom.
2. **Cell pass** (`cells.glsl.js`) — palette with per-cell variation and big soft patches, **relief normals from the
   four neighbours** (visual only), sun from the time of day with short soft shadows toward the sun, ambient
   occlusion, emitter light that is **brighter on the side of a raised pixel that faces the light** (it reads the
   light buffer's gradient) and stronger on tall pixels, water with slow swell + thin glints + reflected emitter
   light, ice with cracks, patchy rime on frozen ground, flickering flames, ember glow, smoke/steam/ash lit by the
   fire under it, fog (off on the bench).
3. Debris pixels with shadows; additive fireballs, shock rings, splashes and lightning bolts.
4. **Bloom** (`bloom.js`) on the brightest pixels, then **CRT** (`crt.js`: tone curve that bleaches fire cores instead of
   clipping, barrel curve, scan lines, mask, vignette, grain, phosphor afterglow on High). CRT off = a clean picture.

Quality: **Low** = dpr 1, light every 4 cells, 4 blur levels, no bloom, no afterglow · **Standard** = dpr ≤ 1.5, every
3 cells, bloom · **High** = dpr ≤ 2, every 2 cells, bloom, afterglow. 8-bit fallback when the device cannot render to
half-float targets.

### Tests

```
node --test --test-concurrency=1 prototypes/lodestar/tests/m1-*.test.js      # rules, mapgen, determinism, bench
flock /tmp/claude-1000/farhold-pw.lock npx playwright test prototypes/lodestar/tests/m1-bench.spec.js
node prototypes/lodestar/tools/bench.mjs [--seed 7] [--chunks 80] [--ticks 200] [--blasts 4]   # tick timings
```

`--test-concurrency=1` matters only for the timing test (parallel files share the CPU). Node tests: fire runs downwind
faster, spreads evenly in still air, never crosses shallow/deep water, a road or a one-cell line of stone (also
diagonally); the ignite odd knob (dry grass at 7 ticks catches on tick 7, grass at 13 on 13); wet cells catch later;
scorch regrows (odd knob); smoke drifts downwind; chunks go back to sleep; no height field exists and the blast centre
is rubble/scorched; trees become burning logs; the debris cap holds under 50 blasts (and an odd-knob cap of 37); hot
debris into water steams; frost ↔ heat round-trips and thick ice thaws back to deep water; lightning floods only
connected water, stops at ice, stays inside its radius (odd knob); rain makes mud and dries back, and puts fires out;
50 seeds: every walkable cell reachable from the HQ, the river runs edge to edge with ≥ 2 fords that really cross;
every listed feature exists; no `Math.random`/clock/DOM/`fetch`/engine-dependent maths under `js/sim` and
`js/world`; same seed + same orders → same hash after 2,000 ticks; named rng streams; the material table compiles.
Playwright: the bench page at 402×780 (touch, dpr 2) builds the map, ticks, draws fire, blasts, frost, lightning and
rain with **zero console errors**, no horizontal overflow, every button ≥ 44 px; and **drawn == measured** — at a
cliff and at a ford the pixels drawn as cliff / deep water are exactly the cells the sim blocks, and the ford's
crossing is drawn wadeable all the way over.

### Measured (2026-10-28)

This VM has no GPU (software WebGL through SwiftShader) and its CPU was shared with other agents' test runs, so
read the browser frame rates as "it runs and is correct", not as phone numbers. The phone check that matters is the
owner opening the bench on his phone.

| What | Measured |
|---|---|
| World rules, node, Normal map, 80 chunks kept burning (`tools/bench.mjs`) | **2.8–3.0 ms median** a tick (98–107 awake chunks, ~250 gas chunks, ~30 k burning cells), p95 5.3–6.7 ms — target ≤ 4 ms ✔ |
| Same plus a big blast every 4 ticks (stress, far past any raid) | 3.3–4.0 ms median, p95 5.9–7.3 ms |
| Small / Large map, same fire load | 3.9 / 3.9 ms median (measured under load; the cost is per awake chunk, ~0.03–0.04 ms each, not per map size) |
| Map generation (node) | Small ~0.7 s · Normal ~1.1–1.3 s · Large ~1.8 s |
| World rules in the browser's worker, 80 fires, 83 awake chunks, 32 k burning cells | 3.1–3.8 ms median, max 7–11 ms (Chrome headless, CPU shared with software GL) |
| Debris under 50 simultaneous blasts | peak 300 alive, 80 landings a second (both caps hold) |
| Bench page weight (M1 code + data, uncompressed) | 177 KB — no images, no libraries |
| Frame rate, SwiftShader (software GL), 1280×800 | idle 15–25 fps; with 80 fires on screen 1–3 fps (the CPU is drawing the GPU's work and running the sim at once) |
| Frame CPU cost (main thread, outside the GPU) | 0.1–0.7 ms a frame |

How it got there: the fire's scatter pass visits only a list of burning cells, rows of a chunk with nothing going on
are skipped whole (a 64-bit row mask per chunk), the middle of a big fire stops costing anything once a burning cell
has nothing left to heat, smoke is puffed one tick in four per cell, and idle cells cost one masked compare.

### Not in M1 (on purpose)

Walls, roads, rails as drawn vectors with their own look (M3/M4/M10 — the rasteriser is ready), flow fields (M4),
the console around the scope (M2), saves of chunks (M8). Breaching cliffs with blasts is cut by the PLAN.
