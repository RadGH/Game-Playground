# Transit Kit (`transitkit/`) — curved rails, bridges, tunnels, stations, lines and trains

**Status:** new kit, 2026-12-22, built for Railbloom (`prototypes/railbloom/docs/PLAN.md` §4). The pure part (curves,
profiles, tiles, costs, graph, lines, trains) runs in node, a Web Worker and the page; 28 node tests pass. The three.js
part draws every track kind, bridges with piers and trusses, tunnel portals, six train kinds plus freight, and stations,
all textured in code. Sandbox experiment, not published.
**Play:** `http://localhost:8401/transitkit/` (dev). Drag to lay track, `?demo=0` starts empty, `?kind=maglev` picks a kind,
`?run=0` starts with the trains paused.
**R4 (2026-12-27, for the Road Kit round): a signalled network, Factorio style** — blocks between signals, rail and
chain signals, trains that reserve their way block by block, schedules (go to A, wait until full / empty / a time, go to
B), freight trains of mixed wagons (a new **hopper** wagon), wyes, crossovers, diamonds, a passing siding, run-round
reversal at dead-end stations; `network.html` shows it with the signals and a block overlay. Added files only (plus the
hopper model): Railbloom's lines and runner are unchanged and its 69 tests pass. Level crossings with the Road Kit.
**Next:** Railbloom R2 wires it in (its sim worker owns the graph; the page draws `trackMesh` per edge, or per chunk);
level crossings and diamonds where two tracks cross; trains that keep their distance across lines sharing track.
**Parked:** signals drawn on the track; a raised span over shipping rivers (PLAN §4 mentions it); catenary masts; roads
(PLAN §4 roads use the same `trackProfile` with an 8% grade — the kit's profile already takes any grade); a below-ground
view for the metro.

The owner (Railbloom §0, 2026-12-22): *"Better rails and transports … Rails should have slight angles not 90 degree
turns. … I want water, bridges, tunnels. … Make everything available to our kits as needed."*

![The demo valley: six kinds of line](shots/desktop-overview.jpg)
![A track laid by dragging, with its height profile](shots/desktop-laid-profile.jpg)
![A steel truss over the lake](shots/close-lake-truss.jpg)
![A portal set into the hill at the end of its cutting](shots/close-regional-portal.jpg)
![High-speed train](shots/train-highspeed.jpg)
![Maglev on its beams](shots/train-maglev.jpg)
![Hyperloop tubes on pylons](shots/close-hyperloop.jpg)
![Regional station](shots/station-regional.jpg)
![Tram loop](shots/close-tram.jpg)
![Laying track with a finger on a phone](shots/phone-touch-drag.jpg)
![Too sharp: the ghost shows the curve it can do and why](shots/desktop-ghost-too-sharp.jpg)

## Units and conventions

- **1 unit = 1 tile = 16 m.** x / z on the ground, **y up**, heights in tiles too (a game converts metres ÷ 16).
- **Heading:** radians, **0 = +x, increasing toward +z**: the direction is `[cos h, sin h]` on the x/z plane. In a y-up
  three.js scene an increasing heading is a turn to the traveller's **right**. A model built along +x faces heading h with
  `rotation.y = -h` — `applyPose(obj, pose)` does it (Euler order `'YZX'`: roll about the car's length, then pitch, then yaw).
- **Arc `dir`:** +1 = heading increasing, −1 = decreasing. Arc angles `a0 → a1` are never wrapped (`a1 = a0 + dir·sweep`).
- **Double track:** every edge is two tracks, centres ±`TRACK_OFFSET` (0.12 tiles) from the edge's line. A train runs on
  the track to its right: offset `+0.12 · (−sin h, cos h)`.
- **Grades** are rise / run (0.03 = 3%). **Speeds** in kinds.json are km/h; inside, tiles per second (`tilesPerSecond`).

## The pure API (`js/kit.js` re-exports everything)

```js
import { planTrack, sampleTrack, trackProfile, rasterizeTrack, trackCost, shapeGround, layTrack,
         createTrackGraph, createLine, createRunner, KINDS, TRACK_KINDS, kindOf } from '../../transitkit/js/kit.js';
```

| Call | Returns |
|---|---|
| `planTrack({ from: {x, z, heading?}, to: {x, z, heading?}, radius })` | `{ ok, pieces, length, turn, why?, needRadius?, word? }` — no headings: a straight; `from.heading` only: an arc (≥ radius, turning toward the target's side) then a straight; `to.heading` only: the same planned backwards; both: the **shortest Dubins path** (LSL, RSR, LSR, RSL, RLR, LRL; every candidate is built piece by piece and checked against the end pose). A target inside the turning circle on its side → `ok: false`, `why: 'Too sharp: …'`, pieces = the arc it CAN do. |
| pieces | `{ type: 'line', x0, z0, x1, z1 }` · `{ type: 'arc', cx, cz, r, a0, a1, dir }` — tangent at every joint. |
| `sampleTrack(pieces, step = 0.25)` | `[{ x, z, heading, s, k }]` every `step` tiles, the last exactly at the end (`k` = signed curvature). |
| `trackProfile(samples, { groundAt, waterAt, maxGrade, clear = 0.25, deck = 0.1, waterClear = 0.12, cover = 0.45, startY, endY, underground, minSpan = 1, abut = 0.3, levelStart = 0, levelEnd = 0 })` (`levelStart` / `levelEnd`, tiles: a run-out — that much of an open end stays on the ground, room for a platform, and the rest of the line makes up the height; ignored at a pinned end, over water, or on a line under 2.5 × as long. Railbloom R9, 2026-12-23) | `{ y: Float32Array, ground, water (surface or NaN), kind: [...], spans: [{ kind, s0, s1, i0, i1 }], grade, ok, why? }` — see "How a profile is made". `waterAt(x, z)` returns false / null for dry, **a number = the water surface**, or `true` = water at the ground's height. |
| `rasterizeTrack(samples, halfWidth = 0.6, kinds?)` | `{ tiles: [[tx, tz]…], kinds: [...] }` sorted by tz then tx, unique; each tile's kind is the one that matters most there: ground > fill > cut > bridge > tunnel (a `tunnel` tile has nothing on the surface; a `bridge` tile only a deck overhead). |
| `trackCost(profile, rates)` | `{ track, bridge, tunnel, total, lengths: { ground, bridge, tunnel } }` — rates per tile (`{ track, bridge, tunnel, cut?, fill? }`; a kinds.json `cost` fits). |
| `shapeGround(tracks, { halfWidth = 0.42, slope = 0.55, bed = 0.04 })` | `{ heightAt(x, z, h), touches(box), reach }` — the game's ground pressed to the track bed: flat under the track, cuttings and embankments blending out at `slope`, nothing changed over tunnels or under bridges, nothing past a portal or a bridge end. Feed it to the terrain mesh (the review page does). |
| `layTrack({ from, to, kind, groundAt, waterAt, startY?, endY?, radius?, rates?, profile? })` (`profile`: your own `trackProfile` options — `clear`, `minSpan`, `cover`…) | `{ ok, why?, plan, samples, profile, cost, kind, minRadius }` — one call per pointer move (3–7 ms for a 2 km line). |

### The track graph

```js
const g = createTrackGraph(json?);              // json from g.toJSON()
const id = g.addTrack({ pieces, ys: profile.y, kinds: profile.kind, kind: 'regional' });   // or { samples, … }
g.lastAdd   // { id, a: 'node' | 'split' | 'new', b: …, refused: ['start: crosses a track at an angle …'] }
```

- An end within **0.3 tiles** of a node joins it; within 0.3 tiles of an edge's middle it **splits that edge into two and
  makes a switch** — both only if the directions agree within **10°** and the kinds share track (freight counts as
  regional). A few cm of mismatch is mopped up (lines move their end; arcs shift whole with their neighbour line), but
  plan from `g.nearest()` / `g.joinFor()`'s point and heading for an exact join (the review page does).
- `g.nearest(x, z, maxDist, filter?)` → `{ edge, s, x, z, y, heading, kind, dist, node?, end? }` (node / end when s is
  within 0.3 of an end). `g.joinFor(x, z, heading, { kind })` says what an end there would do, without changing anything.
- `g.removeEdge(id)` (its stations go, lone nodes go) · `g.split(edge, s)` · `g.pointAt(edge, s)` → `{ x, z, y, heading, k, kind }`
- `g.path(fromNode, toNode)` → `{ length, steps: [{ edge, dir }] }` shortest by length, **never reversing at a switch**
  (a node has a heading; each edge end is on side +1 or −1; arriving through a side-σ end you may leave only by −σ).
  `g.route(from: {edge, s}, dir (+1 / −1 / 0), to: {edge, s})` is the same between two points on edges (used by lines).
- `g.addStation({ edge, s, length, name, kind? })` → `{ ok, id, s }` or `{ ok: false, why }` — the platform (centred on
  s, nudged inside the edge) must be straight within 4°, not in a tunnel (the metro's may), not on another station.
  `g.stations()` → `[{ id, edge, s, length, name, kind, x, z, y, heading }]`. Stations follow an edge when it is split.
- `g.edges()` → `[{ id, a, b, kind, pieces, step, pts: [{x, z, heading, s, k}], ys, kinds, length, box }]`, `g.nodes()`,
  `g.ends(node)`, `g.version` (bumped on every change).

**JSON** (`g.toJSON()`, about 1 kB per km — the whole demo network is 9 kB):

```json
{ "format": "transitkit-graph/1", "next": { "node": 14, "edge": 10, "station": 15 },
  "nodes": [["n1", 10, 40, 1.52, 0]],                       // id, x, z, y, heading
  "edges": [{ "id": "e2", "a": "n1", "b": "n3", "kind": "regional", "step": 0.25,
              "pieces": [[0, x0, z0, x1, z1], [1, cx, cz, r, a0, a1, dir]],
              "ys": [1520, 1, 0, -2, …],                     // heights in 1/1000 tile, each the change from the last
              "kinds": [0, 0, 1, 22, 3, 40] }],             // runs: [kind index (SPAN_KINDS), from sample, …]
  "stations": [{ "id": "s1", "edge": "e2", "s": 6, "length": 6, "name": "Westmere", "kind": "regional" }] }
```

Samples are regenerated from the pieces, so a loaded graph is the same curve to 1e-5 tiles.

### Lines and trains

```js
const line = createLine(g, [stationId, …], { kind, trains: 2, cars, loop: 'auto' | true | false, name, color });
// → { ok, why?, warnings, id, name, color, kind, stations, trains, cars, loop, length, trainLength, cycle, runs, stops, spec }
const runner = createRunner(g, [line, …]);
runner.step(dt);                 // seconds of game time; any size (it sub-steps at 0.05 s)
runner.poses();                  // [{ line, train, car, kind, model, x, y, z, heading, pitch, roll, hidden, v (km/h) }]
runner.trains();                 // [{ line, train, state: 'run' | 'dwell', station, next, kmh, u, cycle }]
runner.addLine(l); runner.removeLine(id); runner.rebuild();   // rebuild after the graph changed; trains keep their place
```

- **Loop or out and back:** a loop when the last station leads on to the first without reversing; otherwise trains run
  out and back, reversing at the end stations (and wherever the order needs it — said in `warnings`), crossing over to
  the other track as they leave a terminus. Too many cars for the shortest platform, or too many trains for the line,
  are cut down with a warning.
- **How it runs:** the route is cut into runs at each reversal, each padded half a train past its end stations, and every
  train has one number `u` along the whole cycle — so spacing, stops and reversals are plain arithmetic. Speed limit at
  the head = the kind's top speed, `√(curveAccel · r)` for the tightest curve anywhere under the train, 40 km/h over a
  crossover, and a braking curve ahead of each; trains accelerate and brake at the kind's rates, stop at every station
  for `dwell` seconds, never close to within `0.75` tiles of the train ahead, and lean into curves by `tilt`.
- **Wagons hug the curve:** each car stands on two bogie points on its own track (0.35 of a car length either side of its
  middle), so a car is the chord of the curve, never a rigid block: car centres stay within 0.05 tiles of their track.
- `hidden` = the car's middle is in a tunnel. `model`: `head` / `mid` / `tail` (the cab at each end; after a reversal
  car 0 is still the front), `loco` / `boxcar` / `tanker` / `container` for freight, `pod` for the hyperloop.

## How a profile is made (`js/profile.js`)

1. Target = the ground (minus `underground` for the metro), lightly smoothed (±0.75 tiles).
2. **Grade-limited fit:** each step steeper than `maxGrade` is split half and half between its two ends, sweeping both
   ways until none is left (solved on a ~1-tile grid, then refined) — the track hugs the ground and only bends near the
   slope it can't climb. A strict clamp pass afterwards guarantees the grade. Pinned `startY` / `endY` are held.
3. **Water:** the track is raised to `surface + deck + waterClear` and the rise spreads out at the grade.
   **Metro:** a ceiling instead — always `cover` under the ground or the river bed.
4. **Kinds:** ground more than `clear` (4 m) above the track = tunnel; more than `clear` below, or water = bridge; else
   cut / fill / ground (±0.5 m). Then tidied: tunnels and dry bridges shorter than `minSpan` (1 tile) become cuttings /
   embankments; short breaks between two bridges or two tunnels join them; **a bridge over water runs on until dry land
   `abut` tiles past the water** (lessons rules 22 / 24); **a tunnel's mouths move in to where the hill is `cover` (7 m)
   above the track** — a portal needs rock over it, the approach is a deep cutting.

The same profile is drawn (`trackMesh`), walked by the trains (`ys` in the graph), charged (`trackCost`), rasterised
(`rasterizeTrack`) and pressed into the ground (`shapeGround`) — one source (lessons 22).

## The three.js part (`js/meshes.js`, `js/trains.js`)

`THREE` is passed in, so any copy works. Every texture is painted in code on a canvas (`js/paint.js`: ballast with
sleepers, tram setts with rail grooves, concrete, stone blocks, painted steel, rail, tube, roofs, facades — rule 77);
materials are made once per `THREE` and shared; `warmMaterials(THREE)` lists them for a shader warm-up at load (rule 29).

| Call | What |
|---|---|
| `trackMesh(THREE, { samples, ys, kinds, kind, quality, groundAt, waterAt })` | One Group per track, **one mesh per material** (a 6 km line with every span kind = **5 draws, 56k triangles**, built in 29 ms). `rails` (regional, high-speed, freight): ballast bed + four shiny rails; `paved` (tram): setts with flush rails; `beam` (maglev): two concrete guideways on T-columns every 1.5 tiles; `tube` (hyperloop): two see-through tubes on pylons; `metro`: only its portals and surface stretches. **Bridges:** deck with parapets, piers every 1.5 tiles down to the ground or river bed, abutments in the banks, a **steel through-truss** (Warren with verticals, sloped end posts, top bracing) over water longer than 6 tiles, in spans ≤ 8 tiles. **Tunnels:** nothing inside; a **stone portal** (face, lintel, coping standing proud — rule 83, wing walls, a dark mouth) at every mouth. |
| `tunnelLine(THREE, { samples, kinds, groundAt, color })` | Dashed line on the ground over each tunnel (a "show tunnels" view). |
| `stationModel(THREE, kind, length)` | Along +x, centred, y 0 = the profile's height: side platforms (edge line), canopies with painted roofs, a footbridge, the station building — roofs carry the kind's colour; tram: low platforms + shelters; metro: two street entrances (place it at ground height). |
| `trainModel(THREE, kind, { car, livery })` | A lofted car (rounded sections; bullet noses for high-speed and maglev, a commuter cab, a hood locomotive, boxcar, tanker, container flat, hyperloop pod) + bogies, roof units and pantographs, merged into **one mesh on one 512² painted canvas** (windows, doors, stripes, windscreen, lights). |
| `createTrainLayer(THREE, parent).update(runner.poses())` | Every car of every line through one InstancedMesh per kind × model (13 draws for the demo's 7 lines). |
| `rideHeight(kind)`, `applyPose(obj, pose)`, `material(THREE, name)`, `canvasTexture(…)` | Helpers. |

## A signalled network (R4, `js/blocks.js`)

```js
import { createRailNet, createRailOps } from '../../transitkit/js/blocks.js';
const R = createRailNet(graph);                       // any createTrackGraph() graph, unchanged
R.addSignal({ edge, dir: +1 | -1, s, kind: 'rail' | 'chain' });   // on the right of the track running dir along the edge
R.autoSignal({ spacing: 14 });                        // the textbook way: chain into junctions, rail out of them and every 14 tiles
R.blocks() · R.blockAt(edge, dir, s) · R.diamonds()
const ops = createRailOps(R);
ops.addTrain({ name, consist: ['loco', 'hopper', 'tanker', 'boxcar', 'container'], maxKmh,
               schedule: [{ station, wait: { full: true } }, { station, wait: { empty: true } }, { station, wait: { time: 20 } }],
               at: { station } | { x, z } });
ops.step(dt); ops.poses()   // the same pose shape as createRunner: createTrainLayer draws them
ops.trains() · ops.signalState() · ops.blockState() · ops.check() → { collisions, stuck, trips }
```

- **Tracks and blocks:** each edge carries two one-way tracks (right-hand running, as everywhere in the kit). Signals cut
  a track into pieces; pieces joined through a switch (a train may go from one to the other without reversing) are one
  block — a junction block; tracks crossing at grade (a **diamond**: two lines crossing within 3 m of height) share one
  block; a **crossover** joins both tracks of a line.
- **Reservations:** a train may pass a **rail signal** when the block after it is free, and reserves it; a **chain
  signal** only when it can reserve on through the next signal as well (so no train ever stops inside a junction or a
  diamond). Blocks are freed as the tail leaves them. A train held at a red signal for 8 s looks for another way (a
  passing siding, the other side of a wye) with reserved blocks counted as slow.
- **Stations and schedules:** trains stop centred on the platform, load until full (1.5 units a second), unload until
  empty or wait a time, then go on. A dead-end station: the train runs round onto the other track (only when that
  track's blocks are free).
- **Demo** (`js/rail-demo.js`, `network.html`): an oval main line, two yards, a passing siding, a branch to a mine with a
  wye, an industrial line crossing the oval twice at grade, 102 signals, five freight trains (coal, mixed, an express,
  a stone shuttle on the industrial line, a tank train). Signals are drawn as masts with a lens (chain signals carry a
  blue band, `js/signal-meshes.js`); the **block overlay** colours every block: its own pale colour when free, amber
  when reserved, red while a train is in it.
- **R6 look round (2026-12-27):** the network page stands on rolling farmland (gentle swells, the track bed pressed in
  with `shapeGround`) with Tree Kit woodlots kept two tiles off the track. Signals at full size: a 5.5 m galvanised
  mast with a ladder and a concrete foot, a round black target 0.9 m across, a hooded lens and a glow (points of a fixed
  size on screen, so they read from the overview); `ops.signalState()` now also gives **yellow** (the block past the
  signal is free but every signal out of it is red). The block overlay is twice as wide and raised clear of the rails.
  Freight cars (`trains.js` `freightDetail`, only `kind: 'freight'`): three-piece trucks with wheels on the rails,
  couplers and draft gear, end ladders, a brake wheel; hoppers with outside ribs, discharge bays and the load heaped in
  the top; tank cars with a walkway, dome and end platforms; boxcars with posts, door tracks and a plug door; a six-axle
  road diesel (two three-axle trucks, fuel tank, walkway handrails, radiator fans, exhaust stack, headlight and ditch
  lights). Railbloom's freight trains get the same detail; its tests (69) pass.
- **Level crossings:** the Road Kit lays a line through its demo (`roadkit/js/rail.js`): the rail heads pressed to the
  road's height, crossing panels, signal masts with flashers and gates, advance warning signs; road traffic stops while
  a train is near.

## Kinds (`data/kinds.json`)

| Kind | km/h | min radius | max grade | car × n | platform | track / bridge / tunnel ₡ per tile |
|---|---|---|---|---|---|---|
| tram | 50 | 3 | 7% | 0.65 × 3 | 2 | 450 / 2,700 / 4,500 |
| metro (12 m down) | 80 | 5 | 4% | 0.95 × 4 | 4 | 1,400 / 6,000 / 5,200 |
| regional | 120 | 7 | 3% | 1.45 × 4 | 6 | 900 / 5,400 / 8,100 |
| high-speed | 300 | 16 | 2.5% | 1.55 × 5 | 8 | 2,200 / 13,200 / 19,800 |
| maglev | 500 | 22 | 4% | 1.55 × 5 | 8 | 4,200 / 16,800 / 33,600 |
| hyperloop | 1,000 | 32 | 3% | 1.9 × 2 | 4 | 7,000 / 21,000 / 42,000 |
| freight (on regional track) | 100 | 7 | 2.5% | 0.95 × 8 | 8 | — |

Also per kind: accel / brake / curveAccel (m/s²), tilt, dwell, capacity per car, line colour, livery, look.

## Review page

`index.html` + `js/page.js` + `js/view.js` (renderer, camera rig, demo ground + water) on a seeded demo valley
(`js/demo-terrain.js`: hills, a ridge with a saddle, a river into a lake) with a starting network (`js/demo-layout.js`:
the Valley Line with a branch and switch to Lakeside, a tram loop, a maglev over the river, a metro under it, a
high-speed line through the ridge, a hyperloop on pylons — seven lines running).

- **Track:** drag to lay; start on a track end to continue it, on a track's middle to branch off (a switch); end on a
  track to join it (the full curve between the two). The ghost is green, **blue over bridges, violet through tunnels,
  amber with the reason** when too sharp or too steep; the readout says "Track 580 m · Bridge 630 m · Tunnel 240 m · ₡363k".
- **Station** (tap straight track) · **Line** (tap stations in order → Make line; the list shows each line, remove it) ·
  **Remove** (tap a track) · **Look** (drag to move; tap a track for its **profile strip**: ground, water, track by span
  kind, piers). Run / Pause, ×1 / ×4 / ×16. Header: **Tunnels** (dashed lines over tunnels), **Start over**.
- Camera: one finger draws with the Track tool (moves with Look), two fingers move / pinch / twist; mouse: right-drag
  or Space + drag moves, wheel zooms, Q / E turn, R / F tilt, W A S D move; + / − / ⟲ / ⟳ buttons. Phone first (390 × 664).
- `window.__tk` for scripts: `lay(from, to, kind)`, `commit()`, `select(edge)`, `tool(name)`, `tap(point)`, `stats()`,
  `perfLine()` (builds a 6 km serpentine track mesh and reports draws / triangles).

## Tests

- `node --test "transitkit/tests/*.test.mjs"` — **33 tests** (R4: blocks cut by signals, switches and diamonds joining blocks, a chain signal reserving on, an hour of five freight trains with no two in a block and nobody stuck, safety with no signals at all; and the 27 before): Dubins joins and arc + straight over 3,000 random cases
  (no kink > 0.5°, radius never below the minimum, exact end pose), too sharp says why, split / reverse keep the curve,
  **the kink and radius checks proven to fail** on a deliberate kink; bridges over the river and lake start and end on
  dry land at track height (**proven to fail** on a bridge cut short), the deck clears the water, the ridge gets
  tunnels, the grade is never exceeded (4 kinds × 16 lines), tunnel mouths have rock over them, short spans merge,
  pinned ends hold, the metro runs under the river, rasterize covers every sample's tile (sorted, unique, kinds), costs
  add up, ground shaping (flat bed, hill untouched over a tunnel); graph joins, edge split → switch, no join at an angle,
  routes never reverse through a switch, stations only on straight track and follow a split, JSON round trip, removal;
  a loop line (4 trains never overlap, stop at both stations, cars within 0.05 tiles of their track), slowing for a
  radius-8 bend (never over `√(a·r)`, faster on the straights), out and back through the ridge (reversals, crossovers,
  never two trains on one spot, hidden in the tunnel, every station served), **the overlap / on-track check proven to
  fail**, a hyperloop reaching 900+ km/h, line errors; the demo network builds with no complaints and no kinks.
- `node transitkit/tests/shots.mjs [--only=desktop,ghost,close,perf,phone] [--readme]` — pictures (desktop 1366×860,
  phone 390×664), a real CDP touch drag laying track on the phone, frame stats, the 6 km draw check → `test-results/transitkit/`.
  Takes the machine-wide browser lock.

## Files

| File | What |
|---|---|
| `js/track.js` | Pieces, `planTrack` (arc + straight, Dubins), `sampleTrack`, `splitPieces`, `reversePieces`, `checkPieces`, `sampleKink` |
| `js/profile.js` | `trackProfile`, `spanLengths`, `trackCost`, `rasterizeTrack`, `shapeGround` |
| `js/graph.js` | `createTrackGraph` |
| `js/runner.js` | `createLine`, `createRunner`, `runPoint`, `modelFor`, `TRACK_OFFSET` |
| `js/lay.js` | `layTrack` |
| `js/kinds.js` | `KINDS`, `KIND_ORDER`, `TRACK_KINDS`, `kindOf`, `tilesPerSecond` (loads `data/kinds.json` with top-level await, node or browser) |
| `js/kit.js` | Re-exports all of the above |
| `js/paint.js`, `js/meshes.js`, `js/trains.js` | Textures, track / bridge / portal / station meshes, train models + instanced layer |
| `js/demo-terrain.js`, `js/demo-layout.js`, `js/view.js`, `js/page.js` | The review page |

## Single track (2026-12-27, for Eugene Drive)

`trackMesh(THREE, { …, single: true })` draws ONE pair of rails on a bed and bridge deck 0.55 × as wide: map data (OpenStreetMap) has a way per track, so a double-track main line is two ways side by side. Defaults unchanged (Railbloom: two tracks per edge).

## History

- **2026-12-27 Lighting round** — on the shared lighting (`shared/lighting.js`): AgX look instead of ACES, the sun shadow's bias from its texel size, **Ambient shade** (GTAO, on for desktop) and **Low mist** in ☰ (the network page too). Frame time 0.7 → 0.8–1.7 ms over two runs (desktop, ambient shade on: ~0.8 ms on the GPU); phone 0.5 → 0.5 ms. Pictures: `shots/lighting/`.
- **2026-12-27 R6** — look round: freight detail, full-size signals with yellow, rolling ground + woodlots on the network page.
- **2026-12-27 R4** — `blocks.js` (blocks, rail / chain signals, reservations, schedules, run-round, passing), `rail-demo.js`, `signal-meshes.js`, `network.html`, the hopper wagon; tests `tests/blocks.test.mjs` (5).

- **2026-12-22** — First version, for Railbloom R2 (Claude helper): everything above.
