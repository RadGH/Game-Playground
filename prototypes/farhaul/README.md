# Farhaul

**Status:** H1b (2026-12-11) — playable on foot in a browser: title, New world, walking the realm, chopping, rock piles, pick-ups, the bag, the tool belt, saves with Export / Import, the ☰ menu. All 10 browser checks pass on desktop and phone (0 console errors); 61 node tests pass. Not yet played by a person.
**Play:** `http://localhost:8401/prototypes/farhaul/` (dev, this PC; LAN `http://192.168.1.111:8401/prototypes/farhaul/`). Not on games.radgh.com.
**H0 (2026-12-11):** the world is 8 km (Realm Kit small realms): the Landing is Realm Kit's start town within 300 m of the middle and you start at its gate; provinces in rings (home to 1.5 km, middle to 3 km, outer past 3 km), the Crystal Fields and Glowroot Wilds only past 3 km, two villages in the middle ring, an outpost in the outer ring; an H1 world (32 km) continues and wakes at the Landing with everything it owned. Browser checks `tools/h0-check.mjs` pass on desktop and phone (0 console errors), shots in `shots/h0/`.
**Next:** H2 (Build Kit) and H3 (base, bed, machines) per `agent/haulroad-checklist.md`.
**Parked:** everything after H1 in `agent/haulroad-checklist.md` (bases, vehicles, roads, towns, routes, creatures, co-op).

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

## Tests

`node --test "tests/*.test.mjs"` from this folder (or `npm test`; also in the root `npm run test:unit`) — 61 tests: items and stack sizes, bag operations and
their edge cases, the belt, full-bag overflow, felling yields, piles and regrowth, death with the setting off and on
(solo and online sacks), waking, the Return wind-up / cancel / cooldown, a save round trip of every field (a "busy world"
fixture with every field away from its fresh value), the first real save (`tests/fixtures/save-v1.json`, never
regenerated), migration hooks, bad imports, same seed = same world over a 700-command session, `apply` never changing its
input, every refusal having words, every tuning number having a reader (in the sim or the page); and the page's pure parts — rock pile placement from the seed, the Export / Import file, one owner per key (`tests/page.test.mjs`). `tests/walk.mjs` (strict) is for `tools/walk-screens.mjs` (not run yet).

## History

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
