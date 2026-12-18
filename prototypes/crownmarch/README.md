# Crownmarch (working name)

**Status:** R1 (2026-12-17) — ground, camera and orders: the title over the live March, the whole 1.6 km map blocked
out from our kits, the strategy camera (touch, keys + mouse, controller), choosing units (tap, box, double tap) and
sending them (flow-field pathing on the 4 m grid, formations, Crowd Kit), the corner map, the build grid, the sim in a
worker. Not published (Crownmarch goes live after R3, the playable slice).
**Play:** `http://localhost:8401/prototypes/crownmarch/` (dev; a phone on the LAN: `http://192.168.1.111:8401/prototypes/crownmarch/`).
Tuning panel: the ` key, ☰ → Tuning, or `?tune`. Test armies: `?workers=150&soldiers=150`; straight into play: `?play=1`.
**Next:** R2 — the empire core (wagon, workers build roads / huts / farms / walls / gates / towers on the grid with the
road rule, the 5 s economy, houses that grow, ages 1–4).
**Parked:** a rivals mode, a hands-on hero mode, random maps until R11 — all in docs/PLAN.md.

Crownmarch is a co-op strategy game for 1–8 people on one big map. Each player runs an **empire** (a town that grows
from huts through twenty ages, with roads, walls, gates and towers on a grid, an army drawn in Fellhost's three tiers)
or plays a **hero** (a blank adventurer who levels up, trains eight weapons, forges gear and runs quests). Together
they hold off the waves of **the Black Keep**, an enemy fortress that grows stronger the longer the game runs, and
finally storm it. Long sessions: the world is saved on the server, towns keep growing, and anyone can leave and come
back to the same seat.

Independent project by Radley Sustaire. Sandbox. Built on the playground kits: Tabard, Fellhost army tech, House Kit,
Build Kit, Net Kit, Realm / Biome / Tree / Water Kits, Crowd Kit, Schedule Kit, Model Library and fal monsters, Spell
Kit, Icon Kit, UI Kit.

## Files

| File | What it is |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | §0 owner rulings (D1–D11 answered 2026-12-17), names, the system map, numbers, the map (+ the R1 ground decision), multiplayer, controls, performance budget (+ the strategy-camera army tiers), rounds R1–R12, risks |
| `index.html`, `css/crownmarch.css` | the page: loading card, title, play HUD; one look (dark oak, parchment ink, red-gold) |
| `data/march.json` | the hand-made main map as data: the Keep's crag, gorge, causeway and ford; the Burnt Fields; ridges with passes; the Silverrun, its bridges and fords; the brook; Greymere; the trader towns; waystones; woods; lairs |
| `data/tuning.json`, `data/units.json`, `data/changelog.json` | feel numbers (tuning panel), the R1 test units, What's new |
| `js/sim/march.js` | builds the March: heights on every 4 m corner, cell kinds, the walk grid, trees on their trunk cells, lairs, biome per cell, the Keep's castle and the towns' market squares (House Kit's pure describers — the same boxes the page draws) |
| `js/sim/grid.js`, `flow.js` | the 4 m grid (blockers, gates that open and shut, straight-line sight) and cached flow fields (Dial's algorithm, ~25 ms for the whole map) |
| `js/sim/sim.js`, `worker.js` | the sim (formations, slots picked as the column arrives, stuck handling, Crowd Kit against wall boxes) and the worker that runs it at 20 Hz — the same module the room server will run (R4) |
| `js/sim/measures.js`, `noise.js` | the map's measures (the reference's structure) and seeded noise |
| `js/client/main.js` | boot, title, play, ☰ menu, settings, controls, tuning, reports, the frame loop, `window.gameEye` |
| `js/client/world.js` | the March drawn: Biome Kit ground chunks, Water Kit water, Tree Kit forest, Biome Kit rocks / ruins / waystones, House Kit castle, bridges and market squares, the grid overlay |
| `js/client/units.js` | the worker link, units drawn between sim steps with Fellhost's three army tiers, selection rings, order markers |
| `js/client/camera.js`, `select.js`, `input.js`, `keys.js`, `minimap.js` | the strategy camera's maths, choosing on screen, every device's controls, the key table, the corner map |
| `tests/*.test.mjs` | node: grid, pathing (walls + gates), camera, selection, the map's measures, 200-worker marches |
| `tests/r1-shots.mjs`, `tests/walk.mjs` | the browser look (shots in `tests/shots/r1/`) and the strict screen walk |
| `tools/march-preview.mjs`, `march-sim.mjs`, `frame-cost.mjs` | the map as a picture + its measures; the 200-worker march; the phone frame check |

Round checklist: `D:\playground\agent\crownmarch-checklist.md` ("Rounds (RESUME HERE)").

## R1 hand-back (2026-12-17)

- **Play:** `http://localhost:8401/prototypes/crownmarch/` (dev; not published until R3). Phone on the LAN: `http://192.168.1.111:8401/prototypes/crownmarch/`.
- **Checked:** 38 node tests (grid, pathing with walls and gates, camera, selection, the map's measures, 200-worker
  marches to three places); a 200-worker march in the browser (box + right click, all standing, nobody inside anybody,
  nobody on a blocked cell); the strict screen walk on desktop + phone (10 screens); the phone frame with 300 units
  (median 6.0 / 5.8 / 10.1 ms zoomed out / at play zoom / zoomed in, processor 4× slower); game-lint, game-reach.
- **Not checked:** a real phone, a real controller, sound (R1 has none), feel of the camera speeds (tuning panel).
- **Still broken / short:** the phone load is 13–15 s (budget 12 s; the army bakes — R3's bake cache); the town squares' front paths and the bridge approaches end on the grass (roads come in R2).
- **Guessed:** the map's layout, names (the Silverrun, Greymere, Crossing Brook, the Greyback, Thornridge, Crow's Gap,
  Hawk Ridge, Eastfell, the Middle Spur, Barrow Ridge, Sheepback, the Low Downs, Deepholt, Westwood, Northwood,
  Fellwood, Hollow Wood, Brook Wood, South Wood, Dead Wood, Reed Ford, Stony Ford, West / Mill / East Bridge, the Cinder
  Pass); 1 reference unit = 1/15 m (PLAN); the Keep in the north-west; the towns as market squares; foot pace 3.33 m/s;
  formation spacing 1.7 m; the camera's angles and zooms; red-and-gold heraldry for the first seat; bridges laid
  north–south on the grid; the test units (24 workers + 16 spearmen at the Crossing).
- **Not yet played by a person.**

## History

- **R1 (2026-12-17)** — ground, camera, orders (see the Status line and the hand-back above). Fellhost's army renderer
  gained three optional inputs for it (`groundAt`, `nearOnly`, `qualityOverride`); Fellhost itself is unchanged.

- **R0 (2026-12-17)** — reference read (every trigger, object, terrain; the analysis and tables stay private in
  `D:\playground\references\heroes-and-empires\`), plan written, ports 8730–8733 reserved.
