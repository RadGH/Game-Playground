# Eugene Drive (`prototypes/eugene/`)

**Status:** E1 in progress (2026-12-27): a loose, drivable Eugene, Oregon from real map data, built with the kits. Sandbox, not published.
**Play:** http://localhost:8401/prototypes/eugene/ (dev; LAN http://192.168.1.111:8401/prototypes/eugene/).
**Next:** see the iterations below and the in-game **Roadmap** (`data/roadmap.json`).
**Parked:** nothing yet.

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

## Files

| File | What |
|---|---|
| `tools/fetch.mjs`, `tools/bake.mjs`, `tools/area.mjs`, `tools/png.mjs` | fetch once, bake, the frame, a small PNG reader |
| `js/world/format.js` | the data format (shared by the bake, the game and the tests) |
| `js/world/chunkbuild.js`, `js/world/worker.js` | a square built with Road Kit (in a worker) |
| `js/world/streamer.js`, `js/world/places.js` | which squares to build; place names and the spawn pose |
| `js/render/view.js`, `chunks.js`, `far.js` | renderer + sky + time of day; the streamed squares; the far view |
| `js/play/walker.js`, `js/play/car.js` | on foot; the Drive Kit car |
| `js/ui/*.js` | HUD, menu, settings, Graphics, map, roadmap |
| `tests/world.test.mjs` | node tests (bake output, road graph, spawn, streaming, a built square) |
| `tests/look.mjs` | THE look script (named real spots, desktop + phone) |

## Tests

- `node --test prototypes/eugene/tests/world.test.mjs` · `node --test roadkit/tests/osm.test.mjs`
- `node prototypes/eugene/tests/look.mjs --tag=<name> [--only=spawn,…] [--phone=0]` → `shots/<tag>/` (heavy-job lock)

## History

- **E1 (2026-12-27)** — the fetch and the bake, Road Kit from map ways, the streamed squares, the far view, the spawn at
  5th & Pearl, on foot and the car, the Roadmap.
