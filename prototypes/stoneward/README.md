# Stoneward

A medieval castle-era **city sim** on a whole generated planet, built on Kindlewild-style pixel physics (independent
project by Radley Sustaire, sandbox). The map wraps east–west and zooms out to a spinning globe. Towns grow on their
own; the player expands, connects and defends. Resources are found as nodes, mined, and hauled home along roads.
Guards patrol, walls are drawn as lines and crack and fall, rivals rise, and ruler powers act like disasters.

- **Read first:** `docs/PLAN.md` (§1 = every owner decision; §0 rules; milestones M0–M12). The verbatim brief is in
  `docs/OWNER-BRIEF.md`. The checklist is `~/claude/agent/stoneward-checklist.md`.
- **Serve:** dev `http://<LAN>:8401/prototypes/stoneward/`, stable `:8400` after `tools/publish-stable.sh`.
- **No build step.** ES modules, standalone CSS, data in `data/*.json`.
- **Tests:** `node --test prototypes/stoneward/tests/*.test.mjs`. Screenshots: `node prototypes/stoneward/tools/shots.mjs <prefix>`
  (needs the dev server).

## Status

| Milestone | State |
|---|---|
| M0 Planet | done 2026-11-03: seamless macro map in 6 sizes, chunks made on demand, 3/4 painter, zoom to globe |
| M1 Cells in 3/4 | done 2026-11-03: fire, heat, water/lava flow, vents that erupt, lava + water → obsidian, sim in the worker at 20 ticks/s × speed, glow light + bloom, day/night colour grade |
| M2 Settlers | done 2026-11-03: land on the globe, keep, migrants, tents → huts → cottages, gatherers, hauling, builders, roads (3 tiers + bridges), worn paths, warehouses + kingdom stock, Build / Roads / Info tabs, saves |
| M3 Harvest & routes | done 2026-11-03: nodes from the macro map, automatic scanning around towns, outposts and scouts, mines on found seams with miners living on site, routes that open by themselves (porters → carts once a road joins up), Routes screen (+cart, vehicle, steer, priority) |
| M4 Industry & homes | done 2026-11-03: 11 workshops (sawmill, charcoal, smelter, smithy, armourer, mill, bakery, brewery, weaver, carpenter, goldsmith), farms/plots/pasture, 6 house levels with needs, merges into wider homes, downgrades, mood + taxes, services (market, tavern, healer, beauty), street lamps, Move for gold, Economy / People screens, data Views |
| M5 Walls & ruin | done 2026-11-03: drawn walls with towers/gates/tiers and in-place upgrade, per-cell hit points + cracks, collapse straight down into rubble that fades, free repair away from enemies, fire stations and bucket lines, firebreaks, keep-clear / build-here areas, outskirts |
| M10 Trains | done 2026-11-03 (built ahead of M4–M9): track that can't be destroyed, stations, lines found by themselves, freight and passenger trains, shared appeal, vulnerable stopped trains, Rails tab + Lines screen |
| M6–M9, M11–M12 | see `docs/PLAN.md` §3 |

## How the planet works (M0)

**Macro map** (`js/planet/macro.js`, PURE). The whole planet at one macro cell per 32 m: X-tiny is 32×16, X-large
is 1024×512, and the largest takes about 1.5 s. Every field is 3D simplex noise sampled on a **cylinder**, with
longitude as an angle. That makes x = 0 and x = mw − 1 neighbours like any other pair, so there is no seam to
hide. The layers are:

- elevation, with sea level set by percentile from the Water setting;
- ridged mountains, added only inland;
- temperature, from latitude and height;
- moisture, from noise plus nearness to the coast (the chamfer distance wraps in x);
- rivers, which run steepest-descent downhill and wrap. Their polylines are stored *unwrapped* so a river crossing
  the seam stays one line;
- biomes from `js/planet/biomes.js`: temperate plus strange (volcanic, haunted moor, crystal, ruins), and ice caps on
  the polar rows;
- `site`, a landing-quality score.

`worldgen/` was not reused. It frames every map in ocean, and its drainage, regions and A* all stop at the map
edges (its README says so).

**Chunks** (`js/planet/chunkgen.js`, PURE). Chunks are 64×64 cells at 1 m each, generated from the seed and the
macro map, and always the same. Each cell holds Kindlewild's layers (`ground mat height temp life flag`) plus
`tall` (column height for the 3/4 view), `hp` and `part` (Uint16). How each part is made:

- Biome edges are a jittered macro lookup.
- Ground mixes come in clumps.
- Trees, bushes, boulders, crystals, graves and vents are scattered by biome rates in `biomes.js`.
- Rivers are the macro polylines rasterised per cell with a noise meander. Only the segments near the chunk are
  checked, using a chunk-keyed bucket.
- Ruins are broken wall rectangles.

Generating a chunk takes about 5 ms.

**Chunk store** (`js/planet/chunks.js`). Chunks are generated on first use, and unedited ones are forgotten when the
store is over budget. Edited chunks are kept and are the only ones a save needs. x wraps; y outside the map gives
`null`.

**Worker** (`js/worker/sim-worker.js`). Owns the macro map and the chunk store. It sends the page copies of chunk
layers as transferred buffers.

**Painter** (`js/render/paint.js`). Turns a chunk into an RGBA image of `(64+8)×(64+32)` cells. There are 4 cells of
side margin for canopies and 32 rows above for columns, which stand **up**. Rows are painted north to south and
chunks are drawn north to south, so whatever is further south is drawn later and covers what is behind it. That is
the whole 3/4 occlusion rule. Trees are drawn as canopy blobs or pine triangles on a trunk. Walls and stones are a
darker front face with a lighter top.

**Renderer** (`js/render/gl.js`, WebGL2). Three passes share one camera:

1. The macro pass is always drawn first. It reads the biome texture through a jitter, so ragged edges show and a
   chunk that hasn't arrived yet looks like its biome instead of a hole.
2. The chunk quads are drawn at the copy nearest the camera.
3. The globe pass is a ray/sphere test sampling the same textures. Its radius is `W·ppc/2π`, so at the moment it
   fades in, its circumference equals the flat map's width.

**Camera** (`js/ui/camera.js`). Zoom is `ppc`, CSS pixels per cell, from 14 down to "the globe fills 38% of the
short side". The globe fades in once the map is about 1.7 screens wide. Controls:

- touch: one finger drags, two fingers pinch;
- mouse wheel;
- keyboard: WASD or arrows (W = screen north = north), Q/E to zoom;
- gamepad: left stick, triggers.

`window.gameEye.state()` reports the screen, world, camera and chunk counts.

## The live world (M1)

**Sim** (`js/sim/sim.js`, PURE). The chunk store, a seeded rng, the clock (a day is 12,000 ticks, 10 minutes
at 1x; tod 0 = dawn), drifting wind, `order()` (every change to the world goes through it), and `systems[]`
(later milestones append `{ id, step(sim) }`). Chunks are stepped only while **awake**. Chunks in the focus
rect (the view) run every tick; awake chunks elsewhere run every 4th tick (`farEvery`).

**Cell rules** (`js/sim/cells.js`). Kindlewild's rules rewritten for chunks. Every neighbour read goes through
`nb()`: the fast path stays inside the chunk, and the slow path asks the store for the next chunk (x wraps). A
neighbour chunk that is not in memory is treated as a wall. The rules:

- Fire spends fuel, heats its neighbours (more downwind) and burns out to `burnsTo` / `burnGround`.
- Heat is shared with the 4 neighbours and drifts back to ambient.
- Liquids flow steepest-first toward lower `height*8 + amount`. Thin lava rolls and leaves crust.
- Crust cools to basalt.
- Lava touching water becomes obsidian.
- Vents erupt on their own clock (`ventCycle`/`ventBurst`).

**Generated sea and river water is STILL** and never flows. Its beds are not flat, so flowing would drain every
sea into its deepest point. A changed chunk is marked edited, so it is the only kind a save keeps.

**Worker loop** (`js/worker/sim-worker.js`). Every 50 ms it runs `speed` ticks (0/1/2/4/8). About 10 times a
second it sends a `tick` message with the clock and the chunks the page holds that changed. The page sends its
view rect, which becomes the focus.

**Light** (`js/render/gl.js` + `js/render/daylight.js`):

1. The scene is drawn into a full-size target.
2. Each chunk's glow image (lava, fire, crystals, lamps; `paintGlow`) is drawn additively at half size, then
   blurred twice at quarter size.
3. The composite gives scene × ambient. The ambient colour comes from an 11-key table: warm dusk, cool night,
   bright noon.
4. Light tints what it falls on toward its own colour, then bloom is added.

**Test tools:** add `?dev` to the URL for a Test tab (drop fire, lava or water; Night/Noon).
`window.gameEye.order(...)` and `.speed(n)` work too.

## The town (M2)

**Town** (`js/sim/town/town.js`, PURE, a sim system). State is kept in `sim.state.town` as plain JSON:

- `towns`
- `buildings`: `{ id, kind, town, x, y, w, h, state: site|up, work, need, got, store, workers }`
- `people`: `{ id, town, x, y, home, job, task, carry }`

How it runs:

- **People** pick their own work (`think`). Job workers gather; everyone else hauls producers' piles home,
  fetches building materials to sites, and builds. A task is a small state machine run by `act`.
- **Paths** come from `js/sim/town/nav.js`: A* over cells where a cell's cost is 100 / walk%. Faster roads
  therefore win, and solid cells and water block.
- **Worn paths:** walking on grass wears it, and enough wear turns the cell into a dirt path (the owner's "paths
  form where people walk a lot").
- **The planner** (`plan`, every 2 s per town) puts up, in order:
  1. tents for the homeless;
  2. food (forager, fisher if water is near, hunter);
  3. a woodcutter or quarry when stock is low;
  4. upgrades: tent → hut → cottage, when stock covers twice the cost;
  5. wells and warehouses.
- **Plots** sit beside road cells (`findPlot`). When nothing fits, the town pushes a new dirt road out
  (`growRoads`).
- **Kingdom stock** is whatever sits in the keep or warehouses (`kingdom: true` in `data/buildings.json`).
  A producer's pile doesn't count until a hauler carries it home (§0.2).
- **Daily:** each person eats one food from the stock. Hungry people leave. Taxes come in by home level.
  Migrants arrive every `migrantEverySecs` while there is food.
- **Buildings are real cells** (`js/sim/town/blueprints.js`): houses get a gable, keeps get crenels and corner
  towers. While a site is being built its cells are stamped in step by step. A building with less than half its
  cells left is lost.

**Saves** (`js/sim/save.js` + `js/client/saves.js`). A save holds the settings (which regenerate the planet
exactly), the clock, `sim.state`, and only the edited chunks, each run-length encoded and stored as base64. Saves
live in IndexedDB in 6 slots, with an autosave every 2 minutes and when the tab is hidden.

**Page:**

- **Landing:** spin the globe and tap; `camera.toWorld` inverts the globe shader. Then "Found here".
- **Build tab:** a ghost footprint follows the pointer, green or red from the worker's `fits`.
- **Roads tab:** a camera *tool* takes single-finger drags (two fingers still move the map) and lays a road
  2 cells wide. Shallow water becomes a bridge.
- **Info tab:** town cards with their stock.
- **Tapping a building** opens its sheet, with Demolish.
- **People** are drawn as 1×2-cell figures from the worker's 10 Hz snapshot, eased between snapshots.

## Harvest and routes (M3)

**Nodes** (`js/sim/discover.js`). `generateNodes(macro)` puts iron, coal, granite, gold and crystal seams in
rocky biomes. They are generated the same way every time, so only the **found** ids are saved. Scanning runs
every 2 s: towns scan 260 m around them, outposts scan `scan` m, and scouts scan 110 m as they ride. Every town
keeps one scout riding out toward land with few finds. "Send a scout" (Info) costs 20 gold and rides to the
spot you tap. Nodes never run out; `rich` 1–3 multiplies output.

**Mines** (`data/buildings.json`, `node: <kind>`). A mine has to sit on a found seam of its kind (the town's
`build` order checks this, and the ghost snaps to a seam). When it finishes far from every keep (`remoteAt`
90 m), it is **remote**: its miners move in on site, and town haulers ignore it.

**Routes** (`js/sim/logistics/routes.js`):

- Every remote producer and every outpost gets a route automatically. The destination is the nearest
  outpost (for a mine near one) or the nearest town store with room.
- Long paths come from `nav.findLong`: A* on 4×4-cell tiles. A tile with a road costs its road cost; one
  without costs `offroad` times more for carts.
- A route starts with **porters**. Once at least 85% of its tiles are road it switches to **handcarts** by
  itself.
- Carts really drive the path, load at the source and unload at the destination. Goods join the kingdom
  stock only on arrival.
- A full destination sends the route to another store.
- The Routes screen (Info → Routes) can add or remove carts (costs gold), cycle the vehicle (porter, handcart,
  ox cart, wagon from `vehicles`), steer through a tapped waypoint, and set a priority.

## Industry and homes (M4)

**Workshops** (`job.kind: 'craft'` with `in` and `out` in `data/buildings.json`). A worker fetches inputs
from the stores into the workshop's `input` pile, works for `secs`, and puts the output in its own `store`.
Haulers then carry that home. Nothing teleports.

**Farms** (shape `farm`) are a farmhouse plus a field of crop cells that belong to the building. Workers
harvest the crops (`job.kind: 'farm'`), and each crop grows back after `regrow` ticks. A pasture (`herd`)
works the cells inside its fence.

**Homes** (`data/buildings.json` `homes`). The ladder is tent → hut → cottage → house → townhouse → manor.
Each level lists its `needs`:

- `cover`: water, market, faith, tavern, health, filled by a service in reach (faith is any kind with a
  `faith` field);
- `food`: how many different foods are in stock;
- `goods`: eaten daily per household;
- `safety`.

How levels change:

- A home climbs when the NEXT level's needs are met and the stock holds 1.5× the cost.
- A house or townhouse beside another of the same kind **merges** with it into one wider building (`b.w` /
  `b.h` override the kind's size; capacity scales with area).
- A home missing a need for more than `dropDays` drops a level in place.
- Outskirts (once walls exist) stop at cottage.

**Mood** is needs met (80%) + 20% base + the tax effect + beauty − recent attacks. Below 40% no migrants come;
below 35% people leave.

**Planner** (`plan`). It decides food from yesterday's production against consumption, keeps critical food
ahead of everything else, and runs an ordered rule list for workshops and services. The rules are in
`town.wants`, which is the Build tab's "★ wanted" badge. Street lamps go along the roads where people live.

**Economy counters.** `S.econ[town]` keeps today's made/used tally and 20 days of history; the Economy screen
draws sparklines from it.

**Page:** `js/features/city.js` adds Info → Economy (stock, made/used, trend, sparkline, tax buttons) and
Info → People (census, mood, what holds homes back). It also adds the **Views** tab (home level, each service's
coverage, land value, safety, fire cover), which tints buildings in view from the worker's `layer` list.
## Trains (M10)

**System** `js/sim/logistics/trains.js` (PURE, registered in `js/sim/extra-systems.js` as `sim.trains`).
**Page** `js/features/trains.js` (Rails tab, Info → Lines, rails and trains drawn as sprites, tap a train).
**Data** `data/buildings-trains.json` (the `station` kind, `trains`, `rail`) and `data/materials-trains.json`
(`rail`, `rail_bridge`, `platform`), both listed in `extras`. Train kinds live under `trains`, not
`vehicles`, so they never show up in a route's vehicle list.

- **Track** is cells. `{ t: 'rail', x0, y0, x1, y1 }` lays a straight run 2 cells wide: the ground becomes
  `rail`, or a `rail_bridge` cell over water whose bed is at least `rail.shallow` (deeper water, buildings,
  lava or the ice refuse the whole run). Every track cell's `part` is `RAIL_PART` (65535), so roads, building
  plots and site clearing all leave it alone. It costs `rail.cost` (stone + iron ore) per `rail.per` metres
  from the kingdom stock, nearest store first, and refuses with a sentence when the stock is short. Laying
  over track already there is free. The Track tool snaps a drag to the 8 compass directions; a drag that
  starts within 7 cells of a track end carries on from that end.
- **Track can never be destroyed (PLAN §0.3).** Its materials have hard 255 and no `ignite`, `melt` or
  `blastTo`. **Rule for every later fire, blast, melt, flow or wall rule: a cell whose ground or material
  has hard 255 is never changed.** `js/sim/cells.js` asks `fixedGround()` before cooling crust turns the
  ground to basalt and before something burning out leaves scorched ground; the rail bridge `floats`, so
  liquids lap round it instead of replacing it. (Lava can still run over the track bed; when it cools, the
  track is still there.)
- **Stations**: `{ t: 'station', x, y }` (centre of the footprint; `instant: true` is a test tool) must touch
  track and not cover it. It joins the nearest town and is built by that town's builders like anything
  else. It is a **kingdom store**, so what a train unloads there is in that town's stock. Drawn by the
  `station` shape in `js/sim/town/blueprints.js`: stone platforms along both long sides, a slate-roofed hall
  between them with a little clock tower.
- **Lines** are found by themselves: a flood fill over the track cells, and any connected piece with 2 or
  more finished stations is a line, keyed by its lowest station id. Each station stops at the track cell
  beside it nearest its middle. Stations are put in order along the track (start from the station farthest
  from the first one, then by distance along the track); the path between neighbours is a breadth-first walk
  over the track, smoothed over 5 cells. Rebuilt whenever track or the set of stations changes. A train
  whose line changes starts again from a station; a train whose line is gone is laid up for half its price.
- **Trains** are only a place along the line (`leg`, `d`) and a speed: no signals, no collisions, trains pass
  through each other. They run end to end and back, pull away over `accel` seconds, brake in time for each
  platform and wait `dwell` seconds. At a terminus the train just reverses (its old tail is its new front).
  Freight runs at 9× a walker, passengers 10× (wagons are 1.5×).
- **Freight rule** (at every stop, after unloading what fits): load the good that THIS town has the most more
  of than the NEXT stop's town (largest stock gap, at least `rail.minDiff`), up to half that gap and the
  train's `carry`. It loads from the station's own store first, then from that town's other stores within
  `rail.yard` metres (the goods yard: a station built near the keep can send the keep's goods). Goods ride
  the train and reach the other town only when it arrives.
- **Passenger trains**: `appeal(town)` adds `rail.appealShare` extra settlers per person every bigger town on
  the same passenger line has more than this one, capped at `rail.appealCap` per migrant group (town.js's
  `migrants()` already sums `appeal()`). A freight-only line adds nothing. **Commuters**: at each stop a
  passenger train takes min(seats, idle people here, open job slots at the next stop) and counts them when
  they get off (`stats.commuters`, shown on the Lines screen). They are counted only; giving them the job in
  the other town needs town.js (see below).
- **Danger**: a train is `vulnerable` while standing at a station or slower than `safeAbove` of its top speed
  (pulling away, braking). `sim.trains.hit(id, dmg)` (or the order `train.hit`) does nothing to a train at
  speed; a vulnerable one loses hp, and at 0 it is wrecked: removed, its load lost, a `say` event.
- **Orders**: `rail`, `station`, `train.add { line, kind }` (costs `gold` + `cost`), `train.remove { line, kind }`
  (half the gold back), `train.hit { id, dmg }`, and the test tool `dev.give { goods, gold }`. Refusals come
  back as a sentence (a string), because the worker's reply keeps only id/x/y/name of an object.
- **View** (`town.trains` on the page): `segs` (the runs that were drawn, for the steel rails), `lines`
  (stations, length, trip time, train counts, delivered, commuters), `trains` (carriage positions engine
  first, `vul`, hp, load, riders, speed in m/s, wait).
- **Commuters filling jobs (not done, needs town.js):** in `assignJobs(town)`, after the town's own people,
  let idle people from towns sharing a passenger line with it take the remaining open slots
  (`sim.trains.linkedTowns(town.id)` would list them), keeping their `p.town` and home; their walk to work
  is the train ride, so `think()` should send a commuter whose job is in another town to their station
  instead of `goTo` the workplace directly.
- Research: every train row and the station carry `research: 'railways'` for when research gating is
  switched on (M12). Tests: `tests/trains.test.mjs`. Screenshots: `node prototypes/stoneward/tools/shots-m10.mjs
  <prefix> [w h] [base-url]`.

## Files

- `js/planet/`: `noise.js` (a copy of `worldgen/js/noise.js`, made to be copied), `macro.js`, `biomes.js`,
  `chunkgen.js`, `chunks.js`
- `js/sim/`: `materials.js` (Kindlewild's compiler plus `tall`), `rng.js`
- `js/render/`: `paint.js`, `gl.js`
- `js/client/`: `link.js` (talks to the worker), `stream.js` (decides which chunks to request and turns them into
  textures)
- `js/ui/`: `camera.js`, `names.js` (Name Forge kingdom and town names; "ember", "veil" and "muster" are rerolled)
- `js/main.js`: title, new-world settings, HUD, dock tabs, menu, loop
- `data/`: `worldsettings.json` (sizes and New World choices), `materials.json` (Kindlewild's table plus Stoneward
  rows and `tall`), `changelog.json`
- `tools/`: `macro-png.mjs`, `chunk-png.mjs`, `shots.mjs`
