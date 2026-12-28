# Eugene Drive (`prototypes/eugene/`)

**Status:** E1–E4 and two tuning passes done (2026-12-27): a loose, drivable Eugene, Oregon from real map data, built with the kits — the streets, junctions, signals, signs, bridges and freeways from OpenStreetMap, buildings on their real outlines, the river, rail lines with freight trains, traffic round you, grass and trees, day and night; drive the Drive Kit car or walk as a Tabard traveller; a map and an in-game Roadmap. Sandbox, not published.
**Play:** http://localhost:8401/prototypes/eugene/ (dev; LAN http://192.168.1.111:8401/prototypes/eugene/).
**Next:** the open entries of the in-game **Roadmap** (`data/roadmap.json`, ☰ → Roadmap or the title screen): simplified interchanges (no added lanes at exits), landmarks to model, the West 11th junction hole, trains without signals or stations, traffic that does not see your car.
**Parked:** traffic that sees your car; passenger trains and stations; modelled landmarks (all in the Roadmap).

The owner (2026-12-27): *"Can you get map data and create a loose representation of Eugene and let me drive around and
get out of the car. Give it several iterations to fine tune. I want to spawn near 5th & pearl and explore the river,
beltline out to and including Veneta."* · *"It should use our own kits to build the world of course"* · and the
roadmap: *"create and maintain a roadmap for both original goals but also if we discover any interchanges or roads that
don't have proper representation to a list … available in game with categories."*

Checklist: `D:\playground\agent\eugene-checklist.md`. Docs: `D:\playground\docs\eugene.md`.

## What it is

- **The map:** OpenStreetMap (roads with their kinds, lanes, one-ways, bridges, tunnels and layers; rail; water;
  parks and land use; building outlines; signals, stop signs, exits, place names) and the AWS Terrain Tiles for the
  ground height, fetched ONCE by `tools/fetch.mjs` into `.scratch/` (not committed) and baked by `tools/bake.mjs` into
  `data/`. The game never calls an outside API. Map data © OpenStreetMap contributors (ODbL), credited on the title
  screen, in Credits and in `shared/credits.json`.
- **The area:** lon −123.375 … −123.015, lat 43.985 … 44.108: Veneta in the west to east Eugene / west Springfield,
  south past West 11th and Beltline's west end. Local metres, x east, z south, the origin at 5th & Pearl.
- **Our kits build everything** (owner): Road Kit (roads, junctions, signals, signs, street lights, bridges, buildings on
  their footprints, the pressed ground), Drive Kit (the car on Jolt Physics), Tabard through Planet Kit's hero (on foot),
  Tree Kit (trees), Water Kit (the river). Kit additions made for this game are listed below.

## Playing

- **Start:** on the sidewalk of Pearl Street just south of 5th Avenue, beside a parked sedan. E (controller Y, touch Get in) gets in; W/S gas and brake, A/D steer, Space handbrake, C camera, G back onto the nearest road, E gets out (below ~7 km/h).
- **On foot:** W A S D (stick), Shift or a full stick runs, Space jumps, drag to look, wheel zooms. Sidewalks, bridge decks, parks; never through a building; wade and swim in the river.
- **Map** (M): the whole area, drag / pinch / wheel, tap a spot for its street and Go there (by car or on foot).
- **Roadmap** (☰ and the title): the goals with their status and every place drawn simpler than the real one, by category (simplified interchanges, wrong type of road, missing details, landmarks to render later, other), open / fixed / won't fix chips and counts, Go there for each. The bake adds entries itself (exits and their ramps, roads with no lane count, roundabouts, tunnels, overpasses it could not lift fully); look passes add theirs and mark them fixed with the iteration.
- **Time of day** (N, Settings), **Graphics** (☰ → Settings → Graphics: preset, shadows, detail distance, view distance, trees, grass and flowers, buildings, street furniture, traffic and trains, render scale, frame rate limit, frame-time readout).

## The data (`data/`)

| File | What |
|---|---|
| `world.json` | the index: area, squares (512 m, centred on 5th & Pearl), road kinds, names, places, exits, the spawn, the big roads and rail for the far view |
| `height16.bin` | the ground, Int16 decimetres, 16 m grid (the river bed pressed under the water) |
| `land16.bin` | what covers each 16 m cell (`js/world/format.js` LAND: grass, water, park, forest, farmland …) |
| `chunks/cI_J.json` | a square: roads (kind, lanes, name, bridge / tunnel, polyline with solved heights), rail, buildings (use, height, outline), signals / stops, water levels at 8 m |
| `map.json` | every road flat at 1 m for the Map screen |
| `bake-report.json` | counts, sizes, per-square numbers |
| `roadmap.json` | the Roadmap (goals + places; the bake refreshes its own entries) |

## Kit changes made for this game

- **Road Kit:** `js/osm.js` (roads from map data: tags → kinds and lanes, one height solve for every road and rail line
  with overpass clearances and approach grades, polylines → smooth pieces, junctions from shared vertices, ramp Ys as
  flow nodes, signals from the map), four kinds (`motorway1` freeway carriageway, `carriage` one side of a divided road,
  `highway4`, `path`), `js/footprints.js` + `js/footprints3d.js` + `paint.js` `paintFacadeAtlas` (US buildings on real
  footprints), a leg index in the network (thousands of edges), `surfaceQuery(...).at(x, z, nearY)` (the level nearest
  you where roads cross), paths meet without signs, a taper fix for one-way roads. Tests: `roadkit/tests/osm.test.mjs`.

- **Transit Kit:** `trackMesh(…, { single: true })` — one track per mapped way.
- **Used as they are:** Drive Kit (`createDrive` + `createDriveSession`: the sedan on Jolt, seats, get in / out, recover), Planet Kit's hero (the Tabard traveller in flannel, jeans and canvas shoes from Tabard's own clothes), Tree Kit (`makeForest`, the ONE wind), Water Kit (`waterMaterial` + `gridWater` on the river grid), Biome Kit (`createGroundCover` with this game's own site), Road Kit traffic (`importWays` + lane graph + `createTraffic` in a worker) and vehicles, Transit Kit freight rolling stock.

## Files

| File | What |
|---|---|
| `tools/fetch.mjs`, `tools/bake.mjs`, `tools/area.mjs`, `tools/png.mjs` | fetch once, bake, the frame, a small PNG reader |
| `js/world/format.js` | the data format (shared by the bake, the game and the tests) |
| `js/world/chunkbuild.js`, `js/world/worker.js` | a square built with Road Kit (in a worker) |
| `js/world/streamer.js`, `js/world/places.js` | which squares to build; place names and the spawn pose |
| `js/render/view.js`, `chunks.js`, `far.js` | renderer + sky + time of day; the streamed squares; the far view |
| `js/play/walker.js`, `js/play/car.js` | on foot; the Drive Kit car |
| `js/play/traffic.js`, `js/world/traffic-worker.js` | Road Kit traffic round you; signal heads driven by it |
| `js/play/trains.js`, `js/world/rail.js` | freight trains on the joined main lines |
| `js/render/cover.js` | Biome Kit ground cover round you |
| `js/ui/*.js` | HUD, menu, settings, Graphics, map, roadmap |
| `tests/world.test.mjs` | node tests (bake output, road graph, spawn, streaming, a built square) |
| `tests/look.mjs` | THE look script (named real spots, desktop + phone) |

## Tests

- 2026-12-27: world 10/10, Road Kit 28/28 (incl. osm 6), Transit Kit 33/33, strict screen walk clean (13 screens × desktop + phone), game-lint clean, game-quality 32/32. Perf while driving from 5th & Pearl: desktop median 16.7 / p95 33 ms; phone-sized with the CPU 4× slower median 16.8 / p95 33 ms (a stand-in, not a real phone). Data 13.1 MB. Best pictures: `shots/best/`.

- `node --test prototypes/eugene/tests/world.test.mjs` · `node --test roadkit/tests/osm.test.mjs`
- `node prototypes/eugene/tests/look.mjs --tag=<name> [--only=spawn,…] [--phone=0] [--desktop=0]` → `shots/<tag>/` (heavy-job lock; 24 spots incl. a perf step)
- `node tools/walk-screens.mjs eugene --strict` (`tests/walk.mjs`)

## History

- **E1 (2026-12-27)** — the fetch and the bake, Road Kit from map ways, the streamed squares, the far view, the spawn at
  5th & Pearl, on foot and the car, the Roadmap.
- **E2** — water levels from the lowest reading along the river (no raised slabs), overpass lifts that no longer climb
  through loops of paths, steady lit windows at night, facades picked per building, buildings mapped inside others dropped.
- **E3** — real exit numbers on Road Kit's gantries, the Biome Kit ground cover, Veneta and the farmland from the data.
- **E4** — traffic round you (run ahead so the streets are full), signal heads in step with it, Transit Kit track and
  freight trains, level crossings from the map rail, the phone driving layout, the Roadmap filled from the look passes.
- **Lighting round (2026-12-27)** — on the shared lighting (`shared/lighting.js`): AgX tone mapping with the fitted look (the sky drawn as before), cascaded sun shadows (Sharp 2 maps to 400 m, Soft 3 to 700 m; the far maps draw only the big merged pieces and are redrawn every 3rd / 6th frame), Ambient shade (GTAO, Graphics; High on desktop) and Valley mist (height fog along the river, Graphics). Frame cost (desktop High, uncapped): downtown from above 16.5 → 21.9 ms, Pearl Street 15.7 → 18.8 ms (the old single shadow map reached 130 m, the cascades 700 m; ambient shade ~0.4 ms); phone Low 3.3 → 3.6 / 3.1 → 3.3 ms; driving at 60 fps the median frame stayed 16.7 ms. Frame times and pictures: `shots/lighting/` (frame cost) and `shots/lighting-before/` + `shots/lighting-after/` (look script; not committed).
