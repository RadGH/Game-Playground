# Crownmarch (working name)

**Status:** R3 (2026-12-17) — the playable solo slice: one seat is an empire AND its Warrior. Soldiers for ages 1–6 trained
at the barracks and its upgrades (Improved Barracks, Archery Range, Siege Workshop), with the reference's numbers; orders
(move, attack a target, attack-move, hold, patrol, stop) by touch, mouse, keys and controller; the counter table and armour
on every blow, shown as numbers on each unit's card; veteran ranks; watch towers and Guard Towers shoot; the 86 lairs make
creeps (Oathwild's monsters) near a hero, at the Regent's Strength; the Warrior (levels, eight weapon skills, his book 1–3,
ten lives, camp, Taunt); the Black Keep walled on its crag with 30 guards and the Iron Regent, each back after 600 s; the
Regent's war bands after the grace period, breaking walls in their way; the win and lose screens; deserters as Rebels.
Troop types bake when first seen and are kept in the browser between visits; while one bakes its soldiers are drawn as a
ready type of their side (never an empty mark), and the types an age opens, the next Strength's creeps and the Keep's
garrison are baked ahead (`tools/bake-gap.mjs` measures the gap). Not published yet (the lead publishes R3).
**Play:** `http://localhost:8401/prototypes/crownmarch/` (dev; a phone on the LAN: `http://192.168.1.111:8401/prototypes/crownmarch/`).
Tuning panel: the ` key, ☰ → Tuning, or `?tune` (group **The Keep**: difficulty, the Keep's power, waves / lairs on or off;
**Hero**: experience speed). A bot builds your town: `?play=1&bot=1` (`?bot=instant`), the sim faster: `?speed=4`.
**Next:** R4 — co-op and rejoin (the room server, lobby, seat tokens, autosave; hero hiring; bot seats).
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
| `data/buildings.json`, `data/ages.json` | R2: everything an empire builds (price, life, armour, build time, footprint, age, needs, the road rule, upgrades, comfort, what it does; the seven house tiers with their House Kit looks) and the 20 ages (the reference's costs; what ages 1–4 open) |
| `js/sim/empire.js` | R2: the empire's rules, pure — the 5 s economy tick in the reference's order (food made / eaten, starving, deserters, power, happiness, work split, gold, wood), the 7.5 s house tick (growth, tiers up and down), comfort, fires, ages |
| `js/sim/town.js` | R2: building on the grid — footprints, every refusal in words, the road rule, wall lines, gates set into walls or across roads, the gate rule (never shut on anyone), upgrades; the page's mirror (`adopt`) |
| `js/sim/works.js`, `path.js`, `bot.js` | R2: the empire inside the sim (the wagon and its unpacking, workers' errands — build, chop, carry —, sites and their stages, ticks, comfort, house fires and fire crews, gates opening for your own, ages, training, starving, deserters); a short A* for errands; an empire bot that plays a seat with the player's own commands |
| `js/client/town-view.js` | R2: the towns drawn by the House Kit in 48 m chunks (staged construction, grid walls / gates / towers / roads, gate leaves that swing), house fires and smoke, comfort rings, the settlers' wagon and the two pulling it, trees that fall |
| `js/client/build.js`, `town-panel.js`, `folk.js` | R2: the build menu's pictures and the placing ghost (price, reason, comfort reach, dragged lines); the town panel (rations, tax, work, ages, the next tick); townsfolk on the roads (Crowd Kit, drawn as Tabard people by the army tiers) |
| `tests/*.test.mjs` | node: grid, pathing (walls + gates for each side), camera, selection, the map's measures, 200-worker marches; R2: the empire formulas (`empire`), building, roads, gates, fires, growth in the real sim (`town`), the empire bot (`bot`) |
| `data/foes.json`, `data/combat.json` | R3: the creeps of the lairs, the Black Keep's soldiers and the Rebels (the reference's numbers, our names and looks); every fighting rule's numbers (counters, armour, ranks, difficulty, the Regent's Strength, lairs, waves, captains, the Keep's garrison, the hero, the Warrior's book) |
| `js/sim/combat.js`, `hero.js`, `foes.js` | R3: fighting (blows, missiles, counters, armour, ranks, looking for a fight, chasing, towers, buildings hit, raiders breaking walls, kill XP, deaths); the Warrior (XP curve, weapon skills, book, lives, revive, camp, Taunt); the foes (the Regent's Strength, lairs, waves, the Keep's garrison and respawn, victory, defeat) |
| `js/client/army-ui.js` | R3: unit and foe cards with their numbers, the hero's card and skills window, the barracks' training and queue, towers' arrows, the Strength and raid clock, wave banners, level-up moments, the hero-hit edge pulse and arrow, the win and lose screens |
| `tests/setup.mjs`, `tests/fight.test.mjs` | R3: the shared sim set-up; the fighting rules in the real sim (14 tests) |
| `tests/r3-shots.mjs`, `tests/contrast.mjs` | R3: the browser walk-through (desktop + phone, shots in `tests/shots/r3/`); friend / foe marks measured against three grounds |
| `tools/r3-run.mjs`, `hero-sims.mjs`, `frame-battle.mjs`, `load-time.mjs`, `bake-gap.mjs` | R3: the 30-minute bot run (+ the boss assault with `--boss`); the Warrior 1v1 / 1v2 / 1v3 sims; the phone frame in a 300-unit battle; first / second visit load times; how long a soldier is a stand-in on a first phone visit |
| `tests/r1-shots.mjs`, `tests/r2-shots.mjs`, `tests/walk.mjs` | the browser looks (shots in `tests/shots/r1/`, `r2/`; R2 played with the mouse, keys and taps) and the strict screen walk |
| `tools/march-preview.mjs`, `march-sim.mjs`, `frame-cost.mjs`, `empire-bot.mjs`, `r2-probe.mjs` | the map as a picture + its measures; the 200-worker march; the phone frame check (`--town`: a grown town first); the 30-minute empire bot run; a quick look at a bot-built town |

Round checklist: `D:\playground\agent\crownmarch-checklist.md` ("Rounds (RESUME HERE)").

## R3 hand-back (2026-12-17)

- **Play:** `http://localhost:8401/prototypes/crownmarch/` → Play the March. Your wagon and your Warrior (the gold ring)
  wait at the Crossing. Unpack, build a town hall, roads, huts, farms, a barracks (it trains at once), walls with gates and
  watch towers before the grace period ends (the clock under the numbers strip). Take the Warrior (Y, or his chip) to the
  creeps near the lairs; spend his points in his skills window (N). The Black Keep is in the north-west.
- **Checked:** see "R3 results" in the checklist — the node tests, the 30-minute bot run, the boss reached and killed with the
  Keep turned down, the hero sims, the phone frame in a 300-unit battle, the load times, the contrast measure, the browser
  walk-through and the strict screen walk on desktop + phone.
- **Not checked:** a real phone and a real controller; sound (none yet); how a long session feels to a person.
- **Guessed (ours):** PLAN "R3 — first fights, as built".
- **Lead review fixes (12-17):** stand-ins while a type bakes (never an empty mark) + types baked ahead; one level-up toast
  (toasts with the same words but other numbers replace each other); a closer start and hero camera, bigger creeps, foe
  life bars near your Warrior; the level-up glow is a short ring at his feet (the tall beam read as a glitch); the card
  follows the real selection. Numbers in the checklist.
- **Not yet played by a person.**

## R2 hand-back (2026-12-17)

- **Play:** `http://localhost:8401/prototypes/crownmarch/` (dev; not published until R3). Phone on the LAN:
  `http://192.168.1.111:8401/prototypes/crownmarch/`. Your wagon is chosen at the start: drive it to open ground, Unpack
  (U), choose the workers, Build (B). Watch a bot build a town: `?play=1&bot=1&speed=4`.
- **Checked:** the empire formulas against the reference's on fixed inputs (17 tests: food, eaten, happiness, work split,
  gold, wood, the tick's order with starving and deserters, house growth, tiers, the house tick, comfort, fires, ages);
  building in the real sim (10 tests: the wagon, the road rule and every refusal's words, staged construction and the crew
  speed, chopping and carrying, the gate rule — opens for your own, never shuts on a soldier, locked shuts everyone out —,
  Hut → Small House → House by the Copper Age, house fires and the fire crew, training); the empire bot (8 minutes in a
  test, 30 minutes as a tool: no errors); House Kit grid pieces (6 tests); the browser walk-through on desktop + phone
  with the mouse, keys and taps (`tests/r2-shots.mjs`); the phone frame with a grown town and 300 units; game-lint, game-reach.
- **Not checked:** a real phone and a real controller; how the economy feels over an hour (the bot is not a person);
  sound (none yet).
- **Still broken / short:** see "R2 results" in the checklist (⚠️ lines).
- **Guessed:** footprints in cells, the wall's 20 wood, the crew speed, a tree's wood, the chop rate and load, gates on
  roads, comfort from any player's buildings, the house looks per tier, the wagon pulled by two settlers, townsfolk numbers
  (one for every 20 people, at most 40; 20 on a phone) — all in PLAN "R2 — the empire core, as built" and `data/tuning.json`.
- **Not yet played by a person.**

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

- **R3 (2026-12-17)** — first fights: the playable solo slice (see the Status line and the hand-back above). Fellhost's
  army renderer gained `ensure`, `bakeStore` (`js/render/bake-store.js`), `lazyNear` and `look.scale` (all optional);
  the House Kit's grid forts are used for the Keep's curtain (no kit change).

- **R1 (2026-12-17)** — ground, camera, orders (see the Status line and the hand-back above). Fellhost's army renderer
  gained three optional inputs for it (`groundAt`, `nearOnly`, `qualityOverride`); Fellhost itself is unchanged.

- **R0 (2026-12-17)** — reference read (every trigger, object, terrain; the analysis and tables stay private in
  `D:\playground\references\heroes-and-empires\`), plan written, ports 8730–8733 reserved.
