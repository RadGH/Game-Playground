# Farhaul

**Status:** H12 (2026-12-12) — scanner and nodes: 68 resource nodes per world placed from the realm by ring (the design's counts: stone, iron, oil seeps, springs, Lumite only in the Crystal Fields), each a Biome Kit piece by kind and purity, 40 m from roads, towns and each other, within a jeep's reach of the Landing; mined by hand at purity (never empty), oil seeps and springs filled with a canister (hold 5 s → 10); the scanner's ring of light (150 / 300 / 600 m by tier, one kind +50 %, rain −25 %), beams over what it reaches, node pins on the corner map and the full map, XP for each new node; the survey office's scanner upgrades; the vehicle scanner mast pulses every 30 s while driven; the province card "May hold: …" (only kinds placed there). Section "H12" below. H12 not published. Before: H11 (2026-12-12) — levels and blueprints: XP from gathering, hand-ins (by worth), the workbench, machines, building past your high-water mark, vehicles built and town tiers; the design's level curve (100 × level^1.5, cap 30) and 35 points by level 30; the blueprint tree (B, the level chip, or the menu: six branches, tier rows, lines to what each needs, every card with its state and numbers) gating what you make yourself on top of the Landing's tier; respec at the survey office (free once a game day, else 50 credits); older worlds get back pay. Section "H11" below. H11 not published. Before: H10 (2026-12-12) — towns that grow: the Landing is House Kit's frontier town; its board (in town, by the Landing office) shows the next list in one line with counts; hand in from the bag or from a vehicle parked by the board; a full list starts the tier's building sites (3 at once, 45 s a stage, drawn stage by stage by Realm Kit with colliders following), the last one finished reaches the tier and opens its services with a banner; shops (buy / sell, discounts, daily stock), vehicle sales by tier (bike rack, workshop, garage, truck yard), the clinic; the weekly ask (bonus only); two farming villages and the outer-ring frontier camp grow on lists × 0.6 with their specialties; machines, steel tools, roads, vehicles, modules and building materials open by the Landing's tier. All rules in the sim (js/sim/towns.js, Node tests), the pacing check (tests/pacing.mjs). H10 not published (H0–H9 are live). Before: H8 (2026-12-12) — vehicles: a garage pad at the Landing sells the bicycle (150 credits; a settler starts with 250), a vehicle pad you place builds any of the four in 30 s from parts in your bag and the crates round it; Drive Kit drives them (frontier shells, the motorbike), each capped at its design top speed (bicycle 28, motorbike 85, jeep 100, truck 80 km/h); fuel cans, crash damage, wrecked at 0 until repaired to 25 %, hold R 3 s beside it to repair +25 %; the vehicle screen (cargo beside the bag, modules with before → after numbers and marks on the model, refuel, name, paint); Recall to base (20 s, 25 credits / bicycle 5, free near a road) and Recover to road / last safe spot (free, 60 s); pins and a list on the map; everything saved. Rules in the sim (Node tests), physics and drawing on the page. H8 not published (H0–H5 are live). H5 (roads) and H3 (base, bed, crafting) below.
**Play:** `http://localhost:8401/prototypes/farhaul/` (dev, this PC; LAN `http://192.168.1.111:8401/prototypes/farhaul/`). Live (unlisted): `https://games.radgh.com/playground/prototypes/farhaul/`.
**H0 (2026-12-11):** the world is 8 km (Realm Kit small realms): the Landing is Realm Kit's start town within 300 m of the middle and you start at its gate; provinces in rings (home to 1.5 km, middle to 3 km, outer past 3 km), the Crystal Fields and Glowroot Wilds only past 3 km, two villages in the middle ring, an outpost in the outer ring; an H1 world (32 km) continues and wakes at the Landing with everything it owned. Browser checks `tools/h0-check.mjs` pass on desktop and phone (0 console errors), shots in `shots/h0/`.
**Next:** H13 the map (Realm Kit map layer API, pins, filters with counts, routes), per `agent/haulroad-checklist.md`.
**Parked:** everything after H10 in `agent/haulroad-checklist.md`; trade routes ending at a haulers' depot and auto-selling (H15); hunting (H17: hides are sold at the trading post until then; the bicycle build's 4 hides come from there); XP for places visited and creatures (H13, H17: in data/levels.json, nothing pays them yet); miners and pumps on the nodes (H14: `node.miner` is theirs); sacks and creature groups in a scanner pulse (H16+); the blueprints marked "coming update" (miners, refinery, bridges, weapons, outfits, scanner tiers: H12-H18); the armory's weapons (H18); the crusher, mixer, steel furnace and refinery (H14: the tier 4-5 lists can't be made in play yet); assigning a vehicle to a route (§8, H15).

A frontier hauling game on Realm Kit + Drive Kit: start on foot with an axe and a pick, build a base, refine goods, grow
towns, lay roads and run trade routes between outposts, alone or in co-op. Design: `docs/haulroad.md` (the working name
there is Haulroad); build plan: `agent/haulroad-checklist.md`. Sandbox, independent (Radley Sustaire).

## The rules core (`js/sim/`)

Pure modules: no clocks, storage, sockets or `Math.random`. Time comes in on every command and random numbers come from
the world's seed, so the browser worker (solo) and the Node server (co-op, H19) run the same code and always agree.

```js
import { createSim } from './js/sim/sim.js';
const sim = createSim({ items, tuning });               // data/items.json + data/tuning.json (or shared/tune.js's live object)
let state = sim.newWorld({ seed: 1234, settings: { dropGoodsOnDeath: false } });
const { state: next, events } = sim.apply(state, { type: 'chop', player: 'p1', now: 900, tree: 't-17', hp: 7, at: [1.5, 0, 0] });
```

`apply(state, command) → { state, events }` returns a new state and never changes the one it was given;
`applyInPlace` is the same rules for the hot path. A command that can't run changes nothing and answers
`{ type: 'refused', reason }`; `reasonText(reason)` (`text.js`) gives the words to show.

| File | What it does |
|---|---|
| `sim.js` | The command interface: join, tick, move, chop, mine, pickup, bagMove / bagSplit / bagQuickMove / bagSort / bagDrop, beltSelect / beltSwap, useBed, openSack, hurt, die, returnHome / cancelReturn, grant (debug worlds only). Full list in its header. |
| `world.js` | A new world, a new player, the world settings, storage containers; the state's shape in its header. |
| `items.js` | Items from `data/items.json`, display names (singular / plural), stack limits by kind. |
| `bag.js` | Slot containers: add, remove (all-or-nothing), split, move / merge / swap, quick move, sort. |
| `drops.js` | Goods on the ground; giving goods to a player (tools to an empty belt slot first); a full bag's overflow lands at your feet. |
| `gather.js` | Felling yield (logs = ceil(HP ÷ 2.5)), tool stats, rock piles (24–48 units, 2 a swing with the hand pick, empty, regrow). |
| `life.js` | Health, death and the world setting, waking at the bed or the Landing, Return to bed / base. |
| `save.js` | Versioned save (`farhaul-save` v1), migration hooks, export / import as JSON. |
| `tuning.js`, `rng.js`, `text.js` | Reading `data/tuning.json`, seeded random, refusal sentences. |

Rules as built:
- **Bag:** 20 slots; stacks raw / refined 50, parts / rare 20, ammo 100, tools, weapons, outfits and chips 1. A pick-up
  that doesn't fit leaves the rest lying on the ground; anything else that doesn't fit drops at your feet.
- **Tool belt:** axe, pick, scanner, builder, repair kit. Tools never take bag slots unless that belt slot is taken;
  swapping puts the old tool where the new one was.
- **Chopping:** the axe's damage a swing (hand axe 1, steel 1.6, chainsaw 4) against the tree's HP from Realm Kit;
  at 0 the logs land round the stump as separate drops. A 7 HP birch: 7 hand-axe swings, 3 logs.
- **Rock piles:** stone or iron rubble, 24–48 units fixed by the world seed and the pile's id, 2 a swing (steel pick 3);
  an emptied pile comes back full in the same place after 20 minutes of play.
- **Death:** nothing is lost by default. In a world made with "Drop carried goods on death" on, raw, refined, parts and
  rare goods go into a sack where you fell (solo: kept for good; online: 60 minutes); tools, weapons, ammo, outfits and
  chips stay. You wake after 8 s at your bed, else at the Landing.
- **Return to bed / base:** free; 3 s wind-up that moving (over 0.5 m) or a hit cancels at no cost; then a 2 minute
  cooldown.
- **Swings** are refused when they land before the tool's swing time (0.1 s grace), out of reach (2 m + the thing's
  radius) or without the tool on the belt.

Every number is in `data/tuning.json` and read on each use (the tuning panel arrives with the page in H1b).

## The page (H1b)

| File | What it does |
|---|---|
| `index.html`, `css/farhaul.css` | The page: canvas, HUD, screens. UI Kit's look themed in `main.js`; Realm Kit's `realm.css` for the canvas, minimap and full map. |
| `js/main.js` | Title → New world (seed, "When you fall": keep everything / drop carried goods) or Continue / Import → the realm. The kit pieces (UI Kit windows, toasts, controller menus, key bindings, Report a bug; What's new, Credits, the tuning panel), the ☰ menu, saving, the frame, `window.gameEye`. |
| `js/worker.js`, `js/simlink.js` | The "server in a worker": the sim runs in a Web Worker; the page sends commands stamped with the play-time clock (runs only while playing) and draws the `view` that comes back. |
| `js/world.js` | Realm Kit's `createRealmView` (`realmkit/js/view.js`, R8) with the game's choices: `REALM_SIZE` (the one size constant, 8 km, set in `js/sim/world.js` so the worker and a co-op server read it too) and `REALM_BRIEF` (Realm Kit's small-realm defaults; the start-town slot named "The Landing"), the Tabard settler in a work suit, the walker's speeds from tuning (`walk.runSpeed` 5.5 m/s, `walk.walkSpeed`), no travel from the full map; and the start spot: just outside the Landing's gate (`realm.startTown()`). |
| `js/play/gather.js` | What is in reach (Realm Kit `trees.find`, the piles), the prompt, the swing; the sim decides each blow; Tree Kit's felling draws it with the same hit points (`treeHp`). |
| `js/play/piles.js` | Placeholder rock piles from the seed, one 48 m cell at a time, on open ground only (dry, gentle, off roads / trails / towns, not in thick woods); Biome Kit `rock_cluster` drawn smaller as a pile empties. |
| `js/play/drops.js` | Goods on the ground; in pick-up reach they fly to you and `pickup` is sent when they arrive; a full bag says so once. |
| `js/ui/bag.js` | The bag window: belt, 5 × 4 grid, the picked stack's card (Move, Split half, Split one, Put on the belt, Drop), Sort. Drag (mouse / touch), hold to split, Shift-click to split, controller / keys: A lifts, A puts down, B puts back. |
| `js/ui/screens.js`, `js/ui/icons.js` | Title, New world, loading, the HUD (☰, health, Map, Bag with slots used, the prompt, the hotbar, "+3 Logs", the Return home bar); one flat SVG icon style. |
| `js/input.js`, `js/keys.js` | Keys, mouse drag, touch stick + Use / Jump / Bag, controller; one key table (rebindable through UI Kit bindings). |
| `js/savestore.js` | IndexedDB (one world on this device; saved every 30 s, when the tab hides, from the menu) and the Export / Import file (the sim save + the felled trees' records under `realm`). |

Controls (H3 adds building): with the Builder (4) in hand, F / E or the big button (Place on a phone) places the aimed piece, X takes down what the crosshair is on, T turns it, Z / C step through the pieces (controller: RT / X place, d-pad down take down, R3 turn, d-pad left / right pieces; phone: Take down and Turn in the piece menu). F / E at a placed thing or the town board opens it.

Controls: W A S D (or the stick) walk — always running, Shift walks; Space jumps; drag turns the camera; F or E chops / mines (hold to keep swinging); 1–5 pick a tool, Q / R step through them; I or Tab the bag; M the map; H Return home; Esc the menu. Controller: left stick walks, right stick looks, X or RT uses, A jumps, Y bag, LB / RB tools, d-pad up map, hold Back Return home, Start menu.

### H1b: the browser checks (desktop 1366 × 860 and phone 390 × 664) — all pass, 2026-12-11
1. The page loads with 0 console errors; title → New world → Start makes the realm and puts the settler beside the town nearest the middle; the loading card ticks through its stages.
2. W walks north (up the screen and up the map: lessons 26).
3. Chop a birch: 7 swings with the hand axe, it falls (Tree Kit), 3 logs land and fly into the bag ("+3 Logs"); the prompt's hits-left bar matches.
4. A rock pile near the start: drawn, solid, mined 2 a swing, shrinks, empties to rubble; emptied piles come back after 20 min of play.
5. Fill the bag (tuning panel: stacks down) → "Your bag is full." once, goods stay on the ground.
6. Bag window: drag, merge, swap, split (hold, Shift-click, buttons), Sort, Drop, Put on the belt — mouse, touch, controller.
7. Save → reload → Continue: bag, belt, felled trees (stumps), emptied piles, position, play time all back. Export → Import on a fresh browser profile gives the same world.
8. ☰ menu: Report a bug (posts to /api/report/farhaul), What's new, Credits, Return home (3 s bar, cancelled by walking, 2 min cooldown), back to the title.
9. Phone: stick + Use / Jump / Bag, hotbar above them, nothing overlapping; the corner map and the full map (M); the tuning panel (` key or `?tune`).
10. `node tools/walk-screens.mjs farhaul --strict` (tests/walk.mjs).

Run them: `node prototypes/farhaul/tools/h1-check.mjs [--phone] [--fresh] [--shots] --steps ./h1-steps.mjs` (checks 1-6, 8, 9 and the phone's touch checks; one browser profile per device keeps the made realm and the save), `node prototypes/farhaul/tools/h1-save.mjs` (check 7: reload, Export, Import on a fresh profile), `node tools/walk-screens.mjs farhaul` (check 10, strict: all screens clean on both). `tools/rk-compare.mjs` opens Realm Kit's own page in the same browser (kit or game?). Shots: `shots/h1/`.

Found and fixed in the browser (part 2):
- The loading card went away before the ground was built (the ground calls itself settled before its first update): the first picture was bare white ground with no trees. Now the ground, trees and grass round the settler are built first.
- Toasts threw (wrong call), so nothing after a toast in that batch ran; each event is now handled on its own.
- Goods dropped by hand flew straight back into the bag; they now stay until you have walked away from them once.
- The bag: a redraw in the middle of a drag (goods flying in) dropped the drag — redraws wait for the release; a tap's late click lifted the stack (tap = select, Move or a drag moves; A twice lifts only with keys / a controller); "Raw goods" printed twice on the card; the card's buttons were squeezed out of it on a phone.
- Return home could finish up to a second late (only a 1 s tick), and the wind-up measured "moved" from where you were a quarter second before: the position is sent first, and the clock ticks every 0.1 s while a wind-up or wake-up waits.
- Rock piles were hidden in the grass: now 3 m across, taller, darker stone and rust ore.
- On phones the Chop / Mine prompt sat over the settler: it now sits beside the corner map.
- The What's new button was blank (white on white); the title bar now owns the corner; key hints were 11 px (12 now).
- Windows and dialogs now make what is under them unreachable and hidden from screen readers (`inert`), which also fixed the screen walk's "text under the window" reports on phones.

### H1b guesses (lead can overrule)
- The start is beside the town nearest the realm's middle (the Landing proper is H0's start-town slot).
- Placeholder piles: one chance in 0.3 per 48 m square of open ground (≈130 per km² of open land; the design's 40 per km² comes with H12), 30 % iron rubble; drawn with Biome Kit's rock cluster.
- Logs on the ground are Biome Kit driftwood, stone and ore Biome Kit stones (ore rust-tinted) until item models; item pictures are a flat SVG set until Icon Kit.
- Use picks the right tool for what is in reach (the axe for a tree, the pick for a pile) and switches the belt to it.
- The swing is Realm Kit's (Tabard's sword swing with the wood axe in hand); real axe / pick clips are H18.
- Return home (key H, hold Back, the ☰ menu) is in now (the sim had it; owner ruling: never stuck), not only at H3.
- One world per device (New world asks before replacing it; Export first to keep a copy).
- Wildlife is off in the game for now (phone budget; Realm Kit's `installFauna` can be turned on later).

## H3: base, bed, crafting (2026-12-12)

| File | What it does |
|---|---|
| `js/sim/build.js` | Bases as Build Kit rows in the sim: `build` / `unbuild` run the kit's own rules (`buildkit/js/base.js`: snap, ground, support, cost) on every placement, costs from the bag, refunds (100 % within 60 s, 75 % after); placed things (`place` / `unplace`): on the ground or a floor, clear of other things and walls, not on water or a steep slope; a crate owns a 12-slot container; a bed sets where you wake (beside it). The ground: a ground source given to the sim (tests, the co-op server's realm) or the height patch the page sends with each command (33 × 33 Realm Kit heights, 1 m apart). |
| `js/sim/yard.js` | Yard machines: storage within 12 m, nearest first; a batch starts only with all its input (and fuel) there and room for its output; rates from tuning (`machine.<id>.seconds`, `machine.smelter.fuelEvery`); signs working / noInput / noFuel / full / noStorage; catch-up = second by second. The workbench: recipes one after another, bag first then the crates round it; walking away stops it and gives back the batch in hand. |
| `data/recipes.json`, `data/towns.json` | Placed things (cost, size, storage, machine), machine recipes, workbench recipes; the Landing's tiers (tier 2 Camp: 60 logs · 40 stone · 10 iron ore). |
| `js/landing.js` | The start spot at the Landing's gate and the town board's spot (pure: the page, the canyon test and later the server agree). |
| `js/play/build.js` | The builder tool: the piece menu's data, aiming (the crosshair a little above the middle, so the settler never hides what you aim at), the ghost (the same kit checks as the sim, plus trees and rocks in the way), place / take down, every base drawn (Build Kit `createBaseView`) and every placed thing (`createFixtureView`), their colliders for the walker. |
| `js/play/effects.js` | Signs over machines that can't work, the Return wind-up ring and beam, the tool in hand (axe / pick / hammer). |
| `js/ui/buildbar.js`, `js/ui/stations.js` | The piece menu over the belt; the windows of the workbench, a crate, a machine, a bed and the town board. |

Models: the Build Kit's placed things (`buildkit/js/fixtures.js`: code shapes on its atlas, Tabard mesh rules 0 faults); no fal.ai, no Blender.

Browser: `node prototypes/farhaul/tools/h3-check.mjs [--phone]` — 25 checks (the menu and ghost, a foundation by the crosshair and taken down again, the 3-wall hut with a roof and a bed, die → wake beside the bed on the hut floor with the whole bag, the workbench, "Put all goods in", the sawmill working the yard, the smelter's out-of-fuel sign, the machine window, a cancelled wind-up, the map's Go home, home to the bed, the cooldown on the menu row, the Landing board, the pick in hand, no sideways scroll, 0 console errors). Shots `shots/h3/`.

H3 guesses (lead can overrule): workbench 10 logs + 6 stone; **planks by hand** at the workbench (1 log → 2 planks, 2 s; timber pieces and the sawmill both need planks, so something has to make the first ones); crate 10 planks; bed 8 planks + 2 logs (the design's 2 hide wait for hunting, H17); sawmill 20 planks + 10 stone + 4 iron ore; kiln 30 stone + 6 planks; smelter 40 stone + 10 planks; machines and steel tools are not locked behind the Camp tier yet (H10, when towns grow); only timber pieces in the menu (stone and alloy open with later tiers); placing a bed makes it yours; you wake 1.1 m beside your bed.

## H5: roads (2026-12-12)

The owner's pitch: "You can build (or destroy) roads by placing segments which smooths the terrain automatically."

| File | What it does |
|---|---|
| `js/sim/roads.js` | The sim's roads: `road` (lay a segment), `unroad` (take it up: `road.refund` 75 % of everything paid, rounded down), `upgradeRoad` (the same line in a better surface, wider, the new grade checked, paying the difference good by good). `checkRoad` — length (`road.minLength` 6 … `road.maxLength` 120 m), the steepest grade per surface (dirt 18 %, gravel 14 %, paved 10 %), cut / fill ≤ 6 m, no water (bridges are H15), no town land, nothing you built in the way, reach (`road.reach` 60 m) — each refusal in its own words. Every road and every foundation pad is an entry of `state.edits`; `editList` turns them into Realm Kit records (the list a co-op server will send). |
| `js/sim/build.js` | Foundations lay a pad (Realm Kit's edits layer) 4.4 m square at the lowest ground under them (never below their own bottom): flat under the floor, no grass or bushes through it; the pad goes with the foundation. |
| `js/roadground.js` | The ground a road is checked on, from the realm: town land (each town's House Kit plan; Realm Kit has no fields outside towns), water, heights; the probe the page sends with a road command (values at the sim's own sample points, so the worker's sim checks the same line); Realm Kit's gates and road stretches for snapping. |
| `js/play/roads.js` | The road tool (the Builder's Roads group): Use at a start, then at an end; Realm Kit's `planRoad` grades the line for the chosen surface; the ghost strip (green, red where a stretch is too steep, drawn over the grass) with posts at the ends; the card: length, steepest grade against the limit, cost (or the reason). A finished road's end is the next one's start; Turn (T / Stop) ends it. Ends snap to your road ends, generated roads and town gates (`road.snap` 6 m, gates 9 m). With no start, aiming at your road with a better surface chosen upgrades it; Take down (X / Take up) removes the road under the crosshair. `roads.pin` holds the end for tests and pictures. |
| `js/world.js` `syncEdits` | The sim's edits into `realm.edits` — only what changed, in the sim's order; a save's edits are laid before the ground is built (`createWorld({ groundEdits })`). |
| `data/recipes.json` `roads`, `data/tuning.json` `road.*` | Surfaces (goods per 10 m: dirt 1 stone, gravel 4 gravel, paved 3 asphalt + 2 gravel; rank; the tier that opens them, shown, enforced from H10); widths (4 / 6 / 7 m) and grades. |

Realm Kit (kit commit a6532c8d5): player roads painted per pixel by surface with a clean edge, `realm.edits.surfaceAt` (Drive Kit's grip in H6), map colours by surface.

Browser: `node prototypes/farhaul/tools/h5-check.mjs [--phone]` — 28 checks: the Roads group, a start by the crosshair (Use), the ghost green with length / grade / cost, paved on the same rise red "Too steep: N % here, 10 % allowed", Stop drops the start, **300 m of dirt road in three segments over a 10 m rise** (30 stone) in Realm Kit's ground, the walked ground on the road's profile (within 10 cm: the ground's 2 m triangles) and never over 18.6 %, **walked end to end on foot** (298 of 300 m in 54 s, on the line), a dirt, a gravel (an upgrade of dirt: 24 gravel for 60 m) and a paved stretch side by side (`surfaceAt` reads each), taking a road up (6 stone paid, 4 back), refusals through the Landing and across water with their words, a foundation on a slope with its pad (flat to 2 cm, no grass), the map, Save → reload → Continue with every road and pad back (identical list, the road on its profile), no sideways scroll, 0 console errors. Shots `shots/h5/`.

H5 guesses (lead can overrule): roads are not locked behind town tiers yet (H10); gravel and asphalt are not made anywhere yet (crusher / refinery: H12–H14), tested with the debug grant; a road can't be laid shorter than 6 m; reach 60 m from the road; anyone in a world may take up or upgrade any road (co-op rules wait for H19); an upgrade keeps the road's profile (a dirt road steeper than gravel allows can't become gravel: lay a gentler one); a foundation pad sits at the lowest ground under the square (the uphill side is cut back, so a placed thing right beside a foundation's uphill edge could be left standing on the old height — not seen in the checks); the ghost strip is drawn over everything (grass, bushes and hills) so it can always be seen.

Not done in H5: upgrading Realm Kit's own generated roads (they are drawn from the network, not the edits layer: a later kit round); bridges (H15); the jeep can't be driven in the game yet (vehicles are H8) — it was driven on a painted gravel road on Realm Kit's review page instead (`realmkit/tools/h5-shots.mjs`: 86 of 100 m at 77 km/h, `surfaceAt` 'gravel' under it the whole way).

## H8: vehicles in the game (2026-12-12)

Design §5.5 (never stuck), §6 (the four, the vehicle screen, modules, damage and repair, load). Drive Kit (Jolt) runs the
physics of the vehicles near you on your device; **every rule is the sim's** (`js/sim/vehicles.js`, tested in Node).

| File | What it does |
|---|---|
| `data/vehicles.json` | The four (§6.1): Drive Kit preset, Vehicle Kit frontier shell (`bicycle_frontier`, `motorbike`, `jeep_frontier`, `boxtruck_frontier`), the game's top speed (governor), cruise, cargo slots, seats, health, fuel (cans, minutes a can), module slots, buy (credits, Landing tier), build (parts, tier), repair cost per 25 %, recall price, paints (the shell's swatches). The game side of the nine modules (§6.3): costs per tier, unlock tiers, fits, what the game does (slots, fuel use, tank, scanner pulse, mending) and the mark it shows. |
| `js/sim/vehicles.js` | `state.vehicles` + a cargo container per vehicle (the bag commands work on it within reach; yard machines never use it), `player.credits`, `player.repairing`. Commands: vehicleBuy (at the Landing's garage pad), vehicleBuild (a vehicle pad: 30 s, parts from the bag then storage within 12 m), vehicleEnter / Exit, vehicleMove (the driver's physics: where, speed for the fuel, the last safe spot), vehicleHit (raw crash damage; plating takes its share here; wrecked at 0), repairStart / repairStop (hold 3 s within 3 m: +25 %, paid from the bag then its cargo; wrecked until 25 %), vehicleRefuel (whole cans; a can at least ¾ used still fits), vehicleModule / ModuleOff (pay / paid back; rack slots), vehicleName, vehiclePaint, vehicleYard (fill from / empty into storage within 12 m), vehicleRecall (20 s to your home pad else the garage pad; 25 credits, bicycle 5, free within 50 m of a road; not while driven; a wreck arrives at 25 %), vehicleRecover (Drive Kit's `pickRecoverSpot`: the nearest road point within 400 m, else the last safe spot; free; 60 s cooldown), grantCredits / grantVehicle (debug). `vehicleStats` = the card's numbers; `moduleLines` = the game's before → after lines; `govern` = the top-speed cap and the fuel cut. |
| `js/sim/build.js` | The **vehicle pad** placed thing (Build Kit `vehicle_pad`: a 5.2 × 9.2 m slab) levels a Realm Kit pad under it (corners within 1.2 m); taken away mid-build it gives the parts back. |
| `js/landing.js` `garageSpot` | The Landing's garage pad beside the start spot (dry, levelled, off the town and its roads); `state.world.garage`; its pad edit comes from `editList` (never saved as an edit). |
| `js/play/vehicles.js` | Drive Kit through `createRealmDrive` with the game's hooks (no spawn bar, no Tuning, `governor`, `actions`: Recover goes through the sim's cooldown): vehicles within `vehicle.sight` (450 m) get physics, farther ones wait in the save; paint (Vehicle Kit `setLook`), marks (`setMarks`), modules (`drive.setModules`: the same Jolt settings the card's numbers come from), cargo mass (`drive.setCargo`: raw 2 kg a unit, refined 1.5, parts 1), health / wrecked from the sim; Build Kit bases and placed things as Drive Kit statics; the driver reports 4× a second; crashes go to the sim raw; the repair hold (R, controller X, the touch Repair button, the window's button). |
| `js/ui/vehicle.js` | The vehicle screen (UI Kit window per vehicle): status (health and fuel bars with numbers, Hold to repair with its cost and what is missing, Refuel with the cans it takes, the numbers), cargo beside the bag (drag between, tap sends across, Fill from / Empty into the yard), modules (each tier's before → after lines: the game's and Drive Kit's `moduleReport`, Fit / Change / Remove, the lock reason), name and paint (the shell's swatches), Recall / Recover / Show on map. |
| `js/ui/stations.js` | The garage pad's window (buy: price, the tier that sells it) and a vehicle pad's (build: each part's count in bag + yard, the build under way). |
| `js/main.js` | Use beside a vehicle gets in; I / Tab beside one (or while driving) opens its screen; the ☰ menu's Vehicle row while driving; Return home steps out first; map pins (name, health, fuel) and the map's vehicle list (Mark route, Open) through Realm Kit's map overlay. |

Kit hooks this round (small, documented in each kit): Drive Kit `createDriveSession({ governor, actions, hide })` + `spawn(…, { shell, marks })`, `createRealmDrive({ spawnBar: false, … })` + `rd.place()`; Realm Kit `view.frame(…, { riding })`; Build Kit `vehicle_pad` placed thing.

Controls: Use (E / F, controller RT, the Use button) gets in; inside, Drive Kit's keys (W A S D, Space, E out, C camera, G Recover, Q flip back; controller and touch the same as Drive Kit's); I (or the dash's Vehicle button) the vehicle screen; **R held (controller X, the touch Repair button)** repairs; **Next tool moved from R to V** (controller RB unchanged); controller X is no longer Use (RT is).

Lead decisions / guesses (H8): the jeep's governor caps it at 100 km/h (Drive Kit's jeep reaches ~137 flat); top speeds governed on the flat (node, Drive Kit's physics): bicycle 26.3, motorbike 84.9, jeep 99.3, truck 78.4 km/h; a new settler has **250 credits** (no selling until H10); vehicles above the Landing's tier 1 (all but the bicycle) and every module (tiers 2-4) are **locked in a normal world until the Landing grows (H10)** — debug worlds open them (the browser check and the tests use one); building a bicycle needs 4 hide (hunting is H17: debug grant for now); module tiers II / III cost about 2× / 3× tier I (design gives only I); removing a module gives its parts back whole; fuel cans come from the workbench (3 charcoal → 1 can) until the refinery (H14); the scanner mast fits and shows its mark but its pulse comes with the scanner (H12); the repair drone mends 1 % a second after 5 s parked; vehicle pad: 30 stone + 10 planks; a can of fuel at idle burns at 15 % of cruise; Recover finds roads with Realm Kit's road network plus your own roads.

Browser: `node prototypes/farhaul/tools/h8-check.mjs [--phone] [--fresh]` — the garage pad, buy a bicycle, a vehicle pad + build a bicycle (the hide from a crate), ride it, crash it into a smelter, hold R to repair it, a jeep crash at ~70 km/h, wrecked → no drive → repaired to 25 % → drives, fuel burns, the vehicle screen (tap and drag cargo, a module's card and its mark, refuel, rename, paint), recover from a pit (before / after) and its cooldown, recall (20 s), every vehicle in the world, the map's list and Mark route, Save → reload → Continue, no sideways scroll, 0 console errors. Shots `shots/h8/`.

Node: `tests/h8.test.mjs` (14: data against the kits, the governor, module readers — every module × tier × vehicle moves its Jolt setting and the card's number —, fitting, tier locks, buying, building, repair costs and the hold, plating, recall rules and price, recover road / safe spot / cooldown, fuel, cargo and its weight, name and paint), `tests/h8-drive.test.mjs` (governed top speeds on Drive Kit's physics; the tuned engine's 108; no fuel = no drive), `tests/canyon-jeep.test.mjs` (3 seeds: a jeep in the deepest canyon — Recover, Recall and Return home each land somewhere drivable that reaches the Landing; ~2.5 min).

## H10: towns and quotas (2026-12-12)

Design §4.2, §12 (owner ruling: a fixed shopping list per tier + a small weekly ask; building sites in visible stages).

| File | What it does |
|---|---|
| `data/towns.json` | The three kinds of town: the Landing (House Kit `frontier-town`, tiers 1-5), farming villages (`farming-village`, 1-3), the outer-ring camp (`frontier-camp`, 1-3). Per tier: the list (other towns: the Landing's × 0.6), its sites (House Kit lot ids, a test checks them against the presets), services, discount, stock, extra pay (the Camp's logs +10 %), what it opens. Services (shop markets, vehicle sales, the clinic, "later" text for what comes with H11-H18), the tier markets (a tier-1 Landing buys raw goods and planks), prices (§12.3), daily stock by kind, the weekly ask's pools and bonuses, the pacing assumptions. |
| `js/sim/towns.js` | The rules: `townDeliver` (bag or a vehicle of yours within 30 m of the board; the list first, then the weekly ask), `townBuy` / `townSell` at an open service's door (credits, stock, bag room), `grantTown` (debug); `advanceTowns`: sites one stage every `town.stageSeconds` (1 stakes … 5 finished), `town.sitesAtOnce` at a time, a finished site starts the next queued one at that moment (exact for any jump in time), the last one reaches the tier (`tierDone`, `serviceOpened` per service); the weekly ask every 7 game days (40 min each) from the Camp — met: bonus credits + 5 % off the next week; missed: nothing. `buyUnit` = price × 2.5 × (1 − discount), discount = tier + the ask's week + the exchange's; `tierOpen` = the Landing's tier opens part sets. |
| `tests/pacing.mjs` | The pacing check: each list's minutes by the best method at the tier below (tool damage / swing and piles from tuning, machines from recipes and the design's machines for H14, passive producers, haul with the tier's carrier, outer-ring trips). |
| `js/brief.js` | The realm's brief (one pure module for the page, the tests, the co-op server): the Landing `{ preset: 'frontier-town', tier: 1 }`, villages at tier 1, the outpost as `frontier-camp` at tier 1 (Realm Kit H10: a town slot may name another preset). |
| `js/places.js` | Where each town's board (the notice spot of its office lot, a metre toward the wall) and every service's door stand, from the House Kit plan at its top tier → `state.world.places` (set again on every load: the realm decides). |
| `js/play/towns.js` | The boards (Build Kit's town board, drawn and solid), service doors and building sites in reach; the growth drawn by Realm Kit `towns.setTier` / `setStage` — a town is planned with its next tier's lots as sites (stage 0 = empty) and its next streets laid, so a full list starts the sites without re-planning the town in front of you; a reached tier keeps its old plan (sites drawn finished) until the town's near pieces are out of sight. |
| `js/ui/towns.js` | The board window (tier, discount, the next list in one line + a row per good with what you and your vehicle carry, Hand in buttons with what each takes, the sites with their stage and "ready in about N min", what the tier opens, the weekly ask, what is in town), a service window (Vehicles / Buy / Sell tabs: unit price, stock left today, Buy 1 / 10 / max with totals, Sell 1 / all, the clinic, coming-update text), the banner. |
| `js/sim/build.js`, `yard.js`, `roads.js`, `vehicles.js` | Part sets by the Landing's tier in a normal world: machines (sawmill, kiln, smelter, the new **stone works** T2), workbench recipes (steel tools T2), road surfaces (dirt 2, gravel 3, paved 4), materials (stone pieces 3, alloy 4), vehicles and modules (H8's locks, now reachable); `vehicleBuy` also at the service that sells the kind. |
| `js/sim/life.js` | With no bed, a fall wakes you at the Landing's clinic once it is open (tier 4). |
| `js/sim/world.js` `moveToFrontier` | An older save (the Landing was a farming village): the start spot and garage pad are the new realm's; a vehicle on the old pad moves to the new one; anyone on the new town's ground or at the old start spot wakes at the new one; bases stay where they were built. Runs once (`world.townLook`). |

Kit work this round (committed separately): House Kit `frontier-camp` preset (three tiers) and the farming village's tiers (no tier = the whole village, unchanged); Realm Kit town slots may name another preset at a tier; Build Kit `stone_works`.

**Pacing (sim, `tests/h10.test.mjs`; minutes by the best method at the tier below):** the Landing — tier 2: 10.4 (bicycle), 3: 12.2 (motorbike; 20 hides bought), 4: 25.0 (jeep), 5: 35.4 (truck); villages — 2: 18.9, 3: 11.5; the camp — 2: 26.1, 3: 13.9. Lists retuned to land in 10-40 min: tier 2 100 logs · 60 stone · 20 iron ore (was 60 · 40 · 10: 7 min); tier 4 300 gravel · 150 concrete · 150 iron bars · 60 fuel cans · 12 Lumite (steel plate needs the furnace, which tier 4 opens); tier 5 200 steel plate · 300 concrete · 150 asphalt · 30 Lumite · 20 Heartwood · 6 beast cores · 1 Titan core (the design's tier 5 was ~3 h). A tier's sites take 6 / 9 / 12 / 3 minutes (4 / 8 / 11 / 3 sites, 3 at once).

Browser: `node prototypes/farhaul/tools/h10-check.mjs [--phone] [--fresh]` — 23 checks on desktop and phone (all pass, 0 console errors): the realm's four growing towns, the Landing is the frontier town at tier 1, the board opens with Use (the list in one line), Hand in from your bag takes the 180 goods, three sites start and the fourth waits, the workshop's site at each stage 1-5, the sites finish and the tier is reached with its banner (the stage clock is sped to 8 s **in the test only**), the workshop's window (motorbike bought, parts with today's stock), the trading post pays 3.3 a log at the Camp, a toast no longer covers a window's title, the map's Go home clears the bar. Shots `shots/h10/`.

H10 guesses (lead can overrule): the pacing model's assumptions (`data/towns.json pacing`: a home-ring tree 10 HP, 6 s between trees, 2 machines of each kind, 2 passive producers, 500 m base-to-town, 3.5 km to the outer ring, hunting 3 hides / 0.5 cores a minute, the Titan 8 min); the market lists per tier and the daily stock (raw 100, refined 60, parts 20, rare 4, tools 2 × the tier's multiplier); prices of tools and parts (fittings 3, gear set 25, canister 20, repair kit 40, steel axe / pick 60); the trading post sells hides (until hunting); the weekly ask's pools; the exchange takes 5 % more off; the board and service reach 6 m, vehicle hand-in within 30 m; the village and camp services (feed store, garage parts, camp outfitter); the stone works costs 30 stone + 12 planks + 4 iron ore; vehicles are sold at the bike rack / workshop / garage / truck yard (and still at the garage pad).

## H11: levels and blueprints (2026-12-12)

Design §12.5 (lead default: town tiers open sets, points pick the order).

| File | What it does |
|---|---|
| `data/levels.json` | XP sources (each with its number and unit; `later` = the update that brings it: nodes found H12, places visited H13, creatures H17), the blueprint tree (six branches; each blueprint: tier, cost, needs, what it opens as `[kind, id]`, or `later` = a coming-update card), the levels pacing model's assumptions. |
| `data/tuning.json` | `level.base` 100, `level.exp` 1.5, `level.cap` 30, `level.pointsEvery` 5, `respec.credits` 50 (the tuning panel's Levels group). |
| `js/sim/levels.js` | The curve (XP to the next level = 100 × level^1.5 rounded to 10), points (1 a level + 1 every 5th), `status` (known · ready · tier · needs · points · later), `gate(state, data, p, kind, id)` — the one check build / place / craft / road / vehicle build / module fit ask after the tier lock (debug worlds skip it; a thing no blueprint opens is never gated; buying in town is never gated) —, `awardXp` (sim.js runs it on every command's events), `ensureLevels` (back pay once for a player saved before H11: what stands + every town tier reached, its list's worth and tier-up), commands `learnBlueprint`, `respec` (at a service with `respec: true`: the survey office), `grantXp` (debug), `gateText` (the page's words for a lock). |
| `js/sim/blueprints.js` | `blueprintLines(data, node)`: what a blueprint opens in words with numbers, from the data the rules use (costs, machine rates, tool damage / yield before → after, road widths and grades, vehicle stats, each module's before → after on a vehicle it fits). |
| `js/ui/blueprints.js` | The tree window: level, XP bar, points (earned / spent); a tab per branch with a badge of what is ready; each branch drawn as rows by tier (name, open / not yet) with cards placed under what they need (`treeColumns`) and lines between; the chosen card's detail (why it is locked, what it opens, Learn); the level-up banner (one per hand-in, however many levels). |
| `js/ui/towns.js` | The survey office's Blueprints tab: what you learned, give them all back (free today / 50 credits, a question first), Open Blueprints. |
| `js/ui/screens.js`, `css/farhaul.css` | The level chip beside health (level, XP bar, points badge, a pulse on a level-up; tap = Blueprints). |
| `js/keys.js`, `js/input.js`, `js/main.js` | B / controller L3 opens and closes Blueprints; the ☰ menu has Blueprints (level and points on the button). The build bar, the road tool, the workbench, the vehicle pad and the module cards say which blueprint a thing needs. |

**XP (data/levels.json):** 2 per log / stone / ore chopped or mined by hand; 1 per credit of worth handed in to a list or the weekly ask; 3 per workbench batch; 0.4 per credit of worth your machines make (to their owner); 4 per base piece, 15 per placed thing, 3 per 10 m of road (× 2 gravel, × 3 paved) — each past the most you ever had standing; a vehicle built at your pad 100 / 300 / 800 / 2,000; a Landing tier 500 / 3,000 / 10,000 / 20,000 to everyone (villages 400 / 1,500, the camp 800 / 2,500).

**The tree:** 34 points in all against 35 by level 30 (design: one point spare, a solo player learns everything). Learnable now: 18 points (Bicycle and vehicle pad 1 · Wide door and ramp 1 · Stone works 1 · Dirt roads 1 · Motorbike 1 · Modules I 1 · Steel axe and pick 1 · Stone pieces 1 · Gravel roads 1 · Jeep 2 · Modules II 1 · Alloy pieces 2 · Paved roads 1 · Truck 2 · Modules III 1); free with their tier: timber pieces, workbench / crate / bed (start), sawmill / kiln / smelter (Camp); coming-update cards (16 points): locker + silo, tree farms, crusher / mixer / pump, miners, steel furnace, refinery, route depot, bridges, weapons, outfits, scanner filters / pins / tiers.

**Pacing (tests/levels-pacing.mjs; design §3's play story: tier 2 at 50 min, 3 at 2 h 40, 4 at 6 h 20, 5 at 10 h; 60 % of play earning at the best method's rate on the next list):** level 5 at 0.6 h, 10 at 1.6 h, 15 at 3.5 h, 20 at 6.3 h, 25 at 8.9 h, 30 at 11.4 h. Tier 2 arrives at level 5 (5 points of the 9 it opens), tier 3 at 13 (14 of 21), tier 4 at 20 (23 of 34), tier 5 at 28 — always fewer points than open blueprints, so the order is a choice.

Node: `tests/h11.test.mjs` (10): the curve and points; the tree (six branches, 34 vs 35, every blueprint's tier = its things' tiers in the data, nothing opened twice, needs first, every learnable card's lines carry numbers); every learnable blueprint tried with its real command — refused `needBlueprint` (named) without, not with; free / start ones, buying in town and debug worlds not gated; locked reasons and refusals; XP from a felled tree, a hand-in, a placed crate (not again after taking it down), the workbench, level-ups with their points, a town tier to everyone; machines by worth; respec (reach, the survey office at tier 3, free then 50 credits, free again the next day); back pay once + the save round trip; the pacing model.

Browser: `node prototypes/farhaul/tools/h11-check.mjs [--phone] [--fresh]` — desktop 20/20, phone 19/19, 0 console errors: a debug world grown to tier 3 then played by the normal rules (`debugEnd`); the level chip; a vehicle pad refused for its blueprint; 50 iron bars handed in → +462 XP (with 10 planks to the weekly ask), level 3, 2 points, the banner; Blueprints by B / a tap on the chip (six tabs, rows, cards, lines); Vehicles states (Bicycle ready, Motorbike after it, Truck opens at tier 4); the Bicycle card's numbers; Learn; the pad no longer refused for it; the arrow keys (the controller's d-pad runs the same code) walk the cards and press one; coming-update cards; the survey office: give back 2 points free, then 50 credits. Shots `shots/h11/`.

UI Kit fix found here: keyboard menu navigation showed no highlight without a controller connected (the frame loop cleared it at once) — `uikit/js/nav.js` now counts a key press as menu use.

H11 guesses (lead can overrule): the XP numbers and the pacing model (design's "1 per 10 items gathered / 1 per 5 delivered" gave a few hundred XP an hour against the design's own curve: retuned so level 30 lands at ~11 h of the design's play story); machines pay XP by worth; building XP only past your high-water mark (so take-down-and-rebuild earns nothing); the tree trimmed from the design's ~61 points to 34 (costs 1-2; merged sets: "Crusher, mixer and water pump", "Miner Mk2 and tree farm Mk2", "Arc maul, pulse rifle and exo-suit", chips left out); the vehicle pad comes with the Bicycle blueprint (design: "T1 + bicycle blueprint"); a blueprint gates making a thing, never buying it; free blueprints (cost 0) are known once their tier opens; respec gives back everything (no single-card refund); B / L3 for Blueprints; back pay for older worlds (what stands, each town tier's list and tier-up).

## H12: scanner and nodes (2026-12-12)

Design §5.3 (nodes by hand, the canister Fill), §7.4 (nodes: models, counts per ring, 40 m apart, jeep-reachable), §11.1 (the scanner), §6.3 (the scanner mast), §4.1 (the province card).

| File | What it does |
|---|---|
| `data/nodes.json` | The five kinds (item, mined or filled, province hint, map colour, the Biome Kit piece and its width per purity), the counts per ring and purity (the design's table; stone's purities in the middle and outer rings and their counts are a guess), placement rules (gap 40 m to roads / towns / nodes edge to edge, 260 m from the realm's edge, 150 m from the Landing's start spot, open ground: canopy, slope — pools flatter —, the jeep's reach grid: 16 m cells, climb 0.42; Lumite falls back to a steeper `climb` 0.6, then `foot` 0.8 only on a seed whose Crystal Fields a jeep cannot reach), the scanner's tiers (where, price) and the blueprint tiers. |
| `js/nodes.js` | PURE placement from the realm: `reachGrid` (a flood from the Landing over the world grid's height, through water only on roads), `placeNodes(realm, data, { landing })` (same seed = same nodes; even spread over each ring, the province's `holds` first; Lumite sampled from the Crystal Fields' own cells), `landAt` (the Realm Kit land under a point). The page runs it once a world (or for a save from before H12: `world.nodesVersion`) — ~1.1-1.7 s, 4.4 s on a seed with a hard Crystal Fields. |
| `js/sim/nodes.js` | The rules: `mineNode` (the pick's yield at the node's purity, tuning `tool.*.node.*`; endless; goods land at its edge toward you; XP as gathering), `fillStart` / `fillStop` (a canister in the bag; a seep, a spring or any water the page probes; 5 s → 10, the canister kept; walking off stops it), `scan` (radius by tier × 1.5 with a filter × 0.75 in rain; a cooldown per tier; marks `player.found`; `nodeFound` events → 10 XP each), `scannerBuy` at the survey office (tier 2 at the Landing's tier 3, 400 credits; tier 3 at tier 4, 1,200 credits + 6 Lumite: the lens), the vehicle scanner mast's pulse every `pulseEvery` s while driven (`v.mastAt`), `provinceHolds` (the card's kinds), debug `setNodes` / `grantScanner`. |
| `js/sim/roads.js` `editList` | A Realm Kit **clear patch** per node (r + 1.5 m): no trees, shrubs, grass or small rocks through it, its ground and colours unchanged (the world's, never saved as an edit). |
| `js/play/nodes.js` | The pieces within `node.viewRadius` (Biome Kit `buildProps`: one draw per kind × look) sat on the lowest ground under them (pools: their mound's skirt covers a gentle slope), the oil seep's bubble, colliders for the walker and the vehicles, the scanner's ring (a wall of light following the land at `scanner.ringSpeed`, mint from your hand, amber from a mast), a beam and a ping over each node it reaches. |
| `js/ui/scanner.js` | The scanner bar (scanner in hand: range now, ready / charging, All kinds or one kind; Z / C or a tap; phones: at the top, the big button reads Pulse), toasts as the ring reaches a new node, rock piles marked on the map for `scanner.pileMinutes`, node pins (a shape and colour per kind, its purity in words on the full map) and the running rings on both maps, the province card on entering a land, the survey office's Scanner tab. |
| `js/play/gather.js` | Use at a node: Mine (the pick) or hold to Fill; the prompt says the yield a swing with your pick, or what a canister fills with and how long. |
| `data/levels.json` | The Survey branch's Scanner filters (start), Scanner tier 2 (tier 3) and tier 3 (tier 4) are real now (free with their tier); `nodeFound` XP is paid. |

**Numbers** (`tests/h12.test.mjs`, the real realm): seeds 1, 2, 3 — 68 nodes each: home 17 (stone 8, iron 4 impure + 2 normal, 3 springs), middle 27 (stone 6 + 2 pure, iron 2 / 6 / 2, oil 2 impure + 4 normal, 3 springs), outer 24 (stone 2 + 2, iron 2 normal + 4 pure, oil 2 + 2 pure, Lumite 4 + 4, 2 springs); every one a jeep reaches (checked again on an 8 m grid and on the exact ground for the last 30 m in). Seed 4242 (the browser check's): all 68, its 8 Lumite clusters only by the steeper way (its Crystal Fields are tall rock). Yields: hand pick 1 · 1 · 2, steel 1 · 2 · 3 a swing; Fill 10 in 5 s; scanner 150 / 300 / 600 m, one kind 225 / 450 / 900, rain 112.5 at tier 1; mast 250 / 400 / 600 every 30 s.

Browser: `node prototypes/farhaul/tools/h12-check.mjs [--phone] [--fresh]` — desktop 27/27, phone 27/27, 0 console errors: the 68 nodes; every kind and purity beside the settler; the scanner bar; a pulse (the ring mid-pulse), the node found, XP, a tier-3 pulse; the corner map and the full map with the results; the filter's +50 %; mining an iron node by holding Use; filling a canister at an oil seep; the province card in the Crystal Fields; the survey office's Scanner tab; no sideways scroll. Shots `shots/h12/`; the pieces alone on the Biome Kit page `biomekit/shots/h12/`.

H12 guesses (lead can overrule): stone purities past the home ring (middle 6 normal + 2 pure, outer 2 + 2); a canister is kept when filled (the goods go in the bag); filling works at any water too; the mast pulses only while someone drives (no ring from parked vehicles); rain read from the weather at the settler; scanner tier 2 400 credits, tier 3 1,200 credits + 6 Lumite; piles marked only by an "All kinds", stone or iron pulse; 10 XP a node (levels.json); a node stands 150 m from the start spot; nodes keep 12 m from trails; the oil seep and spring stand in a low mound (it shows over the grass); Lumite placed by a steeper way when no jeep reaches the Crystal Fields (seed 4242).

## Tests

`node --test "tests/*.test.mjs"` from this folder (or `npm test`; also in the root `npm run test:unit`) — 139 tests (H12: `tests/h12.test.mjs` — see "H12" above; H11: `tests/h11.test.mjs` — see "H11" above; H10: `tests/h10.test.mjs` — see "H10" above; H8: `tests/h8.test.mjs`, `h8-drive.test.mjs`, `canyon-jeep.test.mjs` — see "H8" above; H5: `tests/h5.test.mjs` grades per surface never exceeded on the real realm and in the laid ground, refunds, an upgrade costs the difference, every refusal says why, no road across a town or water — with the realm and with the page's probe —, a foundation pad round-trips through the save and into Realm Kit; H3: `tests/h3.test.mjs` building, placed things, the workbench, yards, rates, beds, Return; `tests/canyon.test.mjs` the deepest canyon of 3 realms → Return home and a fall both land at the Landing or the bed): items and stack sizes, bag operations and
their edge cases, the belt, full-bag overflow, felling yields, piles and regrowth, death with the setting off and on
(solo and online sacks), waking, the Return wind-up / cancel / cooldown, a save round trip of every field (a "busy world"
fixture with every field away from its fresh value), the first real save (`tests/fixtures/save-v1.json`, never
regenerated), migration hooks, bad imports, same seed = same world over a 700-command session, `apply` never changing its
input, every refusal having words, every tuning number having a reader (in the sim or the page); and the page's pure parts — rock pile placement from the seed, the Export / Import file, one owner per key (`tests/page.test.mjs`). `tests/walk.mjs` (strict) is for `tools/walk-screens.mjs` (not run yet).

## History

- **H12 (2026-12-12, Claude helper)** — scanner and nodes: js/nodes.js placement, js/sim/nodes.js rules, js/play/nodes.js + js/ui/scanner.js, data/nodes.json; Biome Kit node pieces (11 kinds), Realm Kit clear patches; tests h12 (9) + browser check tools/h12-check.mjs desktop + phone 27/27.
- **H11 (2026-12-12, Claude helper)** — levels and blueprints: js/sim/levels.js + blueprints.js, data/levels.json, the tree window, the level chip, respec at the survey office, gates in build / yard / roads / vehicles, back pay for older worlds; tests h11 (10) + browser check tools/h11-check.mjs desktop 20/20 + phone 19/19; UI Kit keyboard nav highlight fix.
- **H10 (2026-12-12, Claude helper)** — towns and quotas: js/sim/towns.js + pacing.js, the frontier Landing, places, boards, sites drawn by stage, shops and services, the weekly ask, part sets by tier, old saves moved; House Kit frontier-camp + village tiers, Realm Kit preset slots, Build Kit stone works; tests h10 (12) + browser check tools/h10-check.mjs desktop + phone 23/23.
- **H8 (2026-12-12, Claude helper)** — vehicles in the game: js/sim/vehicles.js (buy, build at a pad, drive reports, fuel, crashes, repair hold, modules, recall, recover), the Landing garage pad, Build Kit vehicle_pad, the vehicle screen, map pins; Drive Kit / Realm Kit hooks; tests h8 + h8-drive + canyon-jeep; browser check tools/h8-check.mjs.
- **H5 (2026-12-12, Claude helper)** — roads: the sim's road / unroad / upgradeRoad with the page's probe, state.edits, foundation pads; the road tool and ghost; Realm Kit painted surfaces (kit commit); browser check desktop + phone 28/28.
- **H3 (2026-12-12, Claude helper)** — base, bed, crafting: the sim's build / yard rules, the builder tool, placed things, the town board, Return to the bed; Build Kit placed things (kit hook); browser check desktop + phone 25/25.

- **H1b part 2 (2026-12-11, Claude helper)** — the first browser runs, desktop and phone: the 10 checks pass (fixes listed under "H1b: the browser checks"); Realm Kit R8 hooks (createRealmView, walker speeds, the map without travel) and the game moved onto them; shots in `shots/h1/`.

- **H1b part 1 (2026-12-11, Claude helper)** — the page written with no browser (the heavy-job lock was held): worker + sim link, the realm and the settler, chopping, rock piles, pick-ups, the bag window, hotbar, IndexedDB + Export / Import, the ☰ menu, What's new / Credits / Report a bug / tuning panel, `tests/walk.mjs` (strict, not run yet), `tests/page.test.mjs` (pile placement, the export file, the key table).

- **H1a (2026-12-11, Claude helper)** — the pure rules core, data, save format and tests. No browser work this round
  (another helper held the machine's heavy-job lock).

## H0: the 8 km realm (2026-12-11)

- `js/sim/world.js` `REALM_SIZE = 8192` (the one place it is set); a new world records `world.realmSize`.
- `js/world.js` `REALM_BRIEF = { size: REALM_SIZE, start: { name: 'The Landing' } }` → Realm Kit's small defaults (its
  README "Small realms for games (H0)"); `landing()` stands you just outside the Landing's gate.
- A world saved before H0 (no `realmSize`: H1's 32 km realm) is moved on load (`moveToRealm`, run in the worker with this
  realm's landing): players, goods on the ground, sacks and containers come to the Landing; beds clear; felled trees and
  touched rock piles start fresh (their tree list is not loaded either). `tests/realm.test.mjs`.
- Province hints for the map later: `realm.provinceAt(x, z).holds` (Lumite = `crystal`, Heartwood = `glowwood`).
- Browser: `node prototypes/farhaul/tools/h0-check.mjs [--phone]` — an H1 save continues at the Landing with its bag
  (desktop; the phone profile had no H1 save), a new world starts within 300 m of the middle beside the Landing,
  continues from the store, 0 console errors; ready new world 22.4 s first / 9.5 s again desktop, 18.0 / 7.4 s phone.
  Shots `shots/h0/`.
