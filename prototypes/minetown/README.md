# Mine Town

**Status:** R0 (2026-12-26), built by a Fable helper, **not published and not yet played by a person**. A complete first version: dig down from the yard, carry lumps of ore up, build haulage so you stop carrying, and grow a camp into a lit town over four eras. No combat. 44 node tests pass; the browser look passes on desktop, phone and WebKit (iPhone 13), with a first loop played by real keys and clicks; the strict screen walk is clean.
**Play:** http://localhost:8401/prototypes/minetown/ on this PC (dev). LAN: http://192.168.1.111:8401/prototypes/minetown/. Not live yet (the lead publishes).
**Next:** a person plays the first hour and says where it drags; then the pacing of the Steam Years and later (only the Camp has been played through, by a bot); a second look pass on the deep zones with real play.
**Parked:** helpers who haul for you underground; more than one save; cloud saves; a leaderboard (none built: say if one is wanted, e.g. fastest Beacon or deepest mine); music.

Plan and the research note: [docs/PLAN.md](docs/PLAN.md). Checklist: `D:\playground\agent\minetown-checklist.md`.

## The game in a paragraph

A side view of the ground under a mine yard. One tile is 2 m; the claim is 288 m wide and 464 m deep. You are one miner with a pick, a bag and a lamp. Ore breaks out as **lumps that are real things**: they fall, lie in heaps, slide down chutes, ride belts and carts, wait in hoppers and go up in buckets. Everything that reaches the **depot** goes into the yard, where the trader's **orders**, the **works** (kiln, smelter, workshop...) and the town's **projects** use it. Each project is a real building on the surface and unlocks new pieces; four of them open the next **era**. The last one lights the Beacon.

## What is in it

| | |
|---|---|
| Rock (14) | soil, clay, gravel, sandstone, shale, limestone, granite, basalt, hot rock, crystal rock, obsidian, rubble, bedrock, town ground. Soft kinds fall in when dug too wide without props. |
| Materials (11 dug + 10 made + water) | stone, clay, coal (fuel), copper, iron, silver, quartz (shatters after a 4-tile fall), gold (2 bag places), ruby, heartstone (3 bag places), obsidian (water on lava); bricks, copper / iron / silver / gold bars, steel, glass, copper wire, machine parts, cut gems; water in the town's tank. |
| Structures (28) | Ways: ladder, timber prop, torch, plank floor, lantern, electric lamp. Haulage: chute, winch, steam hoist, electric lift, conveyor belt, hopper, rail, tip stop, cart, belt lift, sorter, tube. Power and water: steam engine, drive line, pump, pipe, generator. Machines: fan, blasting charge, drill rig, cooler, tunneller. |
| Eras (4) | The Camp → The Steam Years (Steam works) → The Electric Town (Power station) → The Deep Works (Deep works institute). |
| Projects (26 buildings) | Miner's hut, Trader's stall, Carpenter's shed, Winch maker, Brick kiln, Cottages, Smelter, Steam works, Rail yard, Pump house, Hoist works, Powder store, Workshop, Brick terraces, Chapel, Power station, Blast furnace, Glassworks, Street lamps, Bank, Railway station, Clock tower, Deep works institute, Gem cutter, Great hall, The Beacon. |
| Upgrades (14 lines, 36 steps) | Miner: pick (5), bag (5), lamp (4), boots (4), canary, heat gear (3). Machines: winding gear (4), buckets and cages (4), belts (4), carts (3), engines (3), works (4), drill bits (3), pumps (2). |
| Hazards | soft roof (creaks, then falls), gravel, water (flows; pumps), gas (rises; flames set it off), heat below 300 m, lava (water makes obsidian), hard rock. None kills: a fall or a blast knocks the miner down and spills half his bag. |

## How it is built

- `js/sim/`: the simulation, pure and fixed-step (30 a second; node tests play it). `sim.js` the state, the miner and the lumps; `machines.js` hoists, carts, power, pumps, rigs; `hazards.js` water / lava / gas, cave-ins, heat; `town.js` stock, orders, works, projects, upgrades; `build.js` placing and removing with reasons; `world.js` the ground from a seed; `defs.js` constants and lookups.
- `js/render/`: one 2D canvas. `textures.js` paints every rock, ore and lump in code (each rock one seamless picture six tiles square); `view.js` chunks of rock, the light map (darker with depth, warm lamps, multiplied over the picture), fluids, lumps, effects; `sprites.js` structures and the miner as shapes; `town.js` the sky by the hour and every building, to scale (a tile is 2 m: doors 2.1 m, storeys 3 m, trees 20-26 m), with night copies and lit windows.
- `js/ui/`: `hud.js` the HUD, build tray and tile card; `townui.js` the Town window and the map; `menu.js` ☰, Settings, Graphics, How to play; `goals.js` the "what next" line.
- `data/`: `materials.json` (rock, goods, ore by depth), `structures.json`, `town.json` (eras, projects, recipes, upgrades, orders), `tuning.json` (the ` key opens the panel), `changelog.json`.
- Saves: localStorage (`minetown.game` the mine, `minetown.settings` this device), autosave every 20 s and when the page is hidden; ☰ → Save to a file / Load a file.

## Tests

- `node --test "prototypes/minetown/tests/*.test.mjs"`: 44. The sim's rules (digging, carrying, ladders and stairs, heaps, every haulage piece delivering, power, water conserved, pump to the tank, gas at a flame, cave-ins and props, heat, charges, rig, tunneller, removing, reasons, same seed same mine, save round trip) and the town's (the data holds together, nothing costs a good before it can be made, plots fit, the ground holds the ore the town needs twice over, orders, projects and eras, works, every upgrade read by the game, tuning read live, the goal line, words, saves, a bot that plays the first projects).
- `node prototypes/minetown/tests/look.mjs [--only phone|desktop|webkit]`: the real page: title, a new mine, digging with the real key / touch stick, building with a real tap, the tile card, every Town tab (rows not squashed, no sideways scroll), map, menu, Graphics, How to play, an era banner, a controller, save and reload; then a new player's first loop with keys and the mouse only (dig to the coal, ladders, climb out, the depot, an order). Pictures in `shots/r0/`.
- `node prototypes/minetown/tests/showcase.mjs`: staged scenes for the look pass (a steam line, the deep, the whole town by day and night).
- `node prototypes/minetown/tools/bot.mjs --seed 1 --mins 40`: a plain bot playing the Camp through the real controls, printing when each project is built.
- `tests/walk.mjs`: the screens for `tools/walk-screens.mjs minetown --strict`.

## Guessed (overrule any in one line)

One miner, no helpers. Building is instant anywhere you have seen, paid from the yard. No fall damage, no drowning, no deaths. Surface works run from the yard's stock; the underground chain is fully physical. One save per device. The miner cannot jump (stairs are dug with up + sideways; ladders; lifts). Day and night turn in 7 minutes. No leaderboard.

## History

- **R0 (2026-12-26)**: everything above.
