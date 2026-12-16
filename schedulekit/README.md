# Schedule Kit — townsfolk who live a whole day

**Status:** new kit (2026-12-04, K5) — the day planner and runtime are done, tested on all four House Kit settlement presets, and used by Splat Town and Oathwild. **The review page opens on the town in 3D** (2026-12-15, tools overhaul T4: `js/view3d.js` — the House Kit town with its decoration slots planted, the clock's sun and lit windows at night, everyone out of doors as townsfolk from `shared/folk3d.js`, tap to follow; the map is the Map tab). **Play:** `http://localhost:8401/schedulekit/` on this PC (`http://192.168.1.111:8401/schedulekit/` on the LAN). **Next:** owner look at the review page and at Oathwild's Larkford (are the days believable, is the pace right?); Larkfield and Oddhaven adopt it when their owners are free (steps below). **Parked:** see "Not done" at the bottom.

Owner-approved job K5: *"an NPC daily schedule helper built on House Kit work spots + the Crowd Kit. Larkfield, Oathwild, Oddhaven and Splat Town each have their own version."*

## Where it lives and why

- **The engine: `shared/schedule.js`** and its **data: `shared/schedule-data.js`** (a plain data module). Pure — no three.js, no page, no `Math.random` — so the same file runs in a page, in node tests and on a game server, and the same town + seed + day + minute gives the same answer on every machine. It sits in `shared/` for the same reason the Crowd Kit's `crowd.js` does: every game-server release on the droplet already ships `shared/`, so a server can use it with no change to the deploy lists.
- **Not in the House Kit:** the House Kit builds places (geometry, colliders, anchors). Who goes where hour by hour is a separate job that also has to run for towns the House Kit didn't plan (Oathwild's own streets, Larkfield's pixel valley, Oddhaven's sim). The House Kit gained one helper for that: `settlementFromBuild` (lots + anchors for ANY `hk.build()` town, not just the presets).
- **This folder:** the review page, these notes and the tests.

## Use it (the short version)

```js
import { planSettlement } from '<playground>/housekit/js/settlement.js';
import { createTown, townFromSettlement, makeRoster, createTownLife } from '<playground>/shared/schedule.js';
import DATA from '<playground>/shared/schedule-data.js';

const P = planSettlement('farming-village', STYLES, PRESETS, { seed: 3 });   // or settlementFromBuild(desc, hk.build(desc), PRESETS)
const town = createTown(townFromSettlement(P));          // walk grid + way-point graph from the House Kit's colliders and roads
const roster = makeRoster(town, DATA, { seed: 3, count: 100 });   // jobs from the lots, homes, residents
const life = createTownLife({ town, data: DATA, roster, rate: 0.5 });   // rate = game minutes per real second

// every frame
life.update(dt, { day, minute, focus: [hero.x, hero.z], hero: { x: hero.x, z: hero.z, r: 0.4 } });
for (const p of life.people) if (!p.inside) drawPerson(p.npc, p.x, p.z, p.heading, p.moving ? 'walk' : p.clip);

// questions a game asks
life.find('farming-village-12');      // { x, z, act, label ('Shopkeeper (Seed shop): working'), anchor, lot, inside, from, to, … }
life.atLot('saloon');  life.isOpen('saloon');  life.staffed('saloon');  life.who(x, z, 5);  life.schedule(id, day);
```

A server, a 2D game or a test can skip the runtime and ask the pure functions: `whereAt(npc, day, minute, ctx)` (where someone is now) and `planDay(npc, day, ctx)` (their whole day as stays, walks and rounds). Both are worked out from the clock, so a multiplayer game sends nothing for its townsfolk.

## How a day is made

1. **The town** (`createTown`) — anchors (the House Kit's typed spots: doors, homes, work spots, stalls, benches, wells, watch posts, patrol routes) and lots (buildings with a role, opening hours and staff). Routes: the kit lays a 0.5 m walk grid over the colliders (grown by a person's 0.3 m), joins every anchor, road centre points and patrol corners where a person can walk straight, joins any cut-off part (a yard behind a fence gap) through the grid, and pulls each route straight. Or the game passes its own `route(from, to)` (Oathwild's street graph, Splat Town's A*).
2. **The people** (`makeRoster`) — every lot with hours gets its staff with a job from `DATA.jobs` (smith, groom, carpenter, innkeeper, healer, watch, priest, clerk, farmer, shopkeeper); a place open more than 12 hours gets shifts (a 24-hour tower: 06:00–18:00 and 18:00–06:00); every market stall gets a trader on its market days; every ground-level patrol a guard a shift. Homes go to workers first (one a household), then residents from `DATA.residents` (villagers, labourers, elders, children). A worker with no home left lives at work (above the shop, a room at the inn, the barracks). `jobs: false` = residents only (a game whose shops are run by its own named people).
3. **The template** — each role has a day as `[time, activity, opts?]` blocks per weekday (`default`, `sat`, `sun`, `'tue,fri'`, `weekend`); a worker's day hangs off their shift (`'start'`, `'end+0:30'`, `'min(06:30,start-1:00)'`, `'max(end+1:45,20:00)'`), a night shift has its own (`night`), and a day the work place is shut uses the role's `off` day. The day starts at `dayStart` (03:30): a time before it belongs to the night before (01:00 = 25:00), so late shifts and bed times run on.
4. **The changes** — the season moves mornings (before 10:00) and evenings (after 17:00) and swaps a few activities (winter: no reading on benches); the weather swaps outdoor leisure for indoor (rain: chats become meals, walks become home; a storm sends everyone in) — work goes on; a person may be an early riser or a night owl; every fixed time moves a few minutes day to day.
5. **Where** — each activity names where it can happen (`where`: `home`, `type:chat`, `open:shop` = a shop open now and for the stay, `lot:inn`, `kind:chapel`, `anchor:<id>`, with weights). Nearer places are likelier (people shop near home), never certain. Social spots are stood round in a ring, facing in. Shopping, errands and walks visit two or three places in their block. A place that isn't open falls back (shop → stroll; worship with no chapel → socialise).
6. **The walks** — between blocks the person walks the route at their own pace (1.15–1.45 m/s, in game minutes through `rate`). They **leave early so they arrive on time**; for a shift (or a block marked `{ ontime: true }`) earlier stops are given up if there isn't time; nobody walks off a shift before it ends.
7. **Clips** — every stay has Tabard clip names to play (`sitEat`, `sitRead`, `profHammer`, `pray`, `talk`, `laugh`, `lookAround`, `forage`, `hoeChop`…), changing every few game minutes; work spots pick by name (an anvil hammers, a garden hoes). A game without a clip maps it (Oathwild keeps to talk / dance / idle). `tests/schedule.test.mjs` checks every name exists in Tabard.

## The runtime (phones, 50–200 people)

`createTownLife` keeps everyone on their plan and spends work only where it shows:

- **Near the focus** (the hero / camera, 45 m by default) people are **Crowd Kit** agents: they follow a point moving along their planned route but step round each other and round the hero (`hero` is a fixed body), queue at gaps, and catch up when they fall behind (teleport only if 8 m off, or after a jump in time). Nobody overlaps (`tests`: closest two ≥ 0.95 × touching).
- **Far away** they are put where the plan says, a slice of them each frame (`slices`, 6 by default) — no steering, no crowd.
- **Inside** (asleep, eating at the inn, a shopkeeper in the shop) they are flagged `inside` — the game hides them (or shows its interior).
- **Fast clocks** (over 25× the plan's pace) drop the crowd and place everyone from the plan.

Numbers (this PC, node, `tests/perf.test.mjs`): 100 people ≈ 0.17 ms a frame, 200 ≈ 0.54 ms (the crowd included); a market town + its walk graph + 200 people's days planned in ≈ 0.4 s. Browser numbers: "Browser checks" below.

## Data (`shared/schedule-data.js`)

| Key | What |
|---|---|
| `rate`, `dayStart`, `walk`, `bodyR`, `jitter`, `clipMinutes` | game minutes a real second (0.5 = a 48-minute day), when the day turns, walking paces, body radius, daily time wobble, how often a standing clip changes |
| `activities` | sleep, morning, home, eat, supper, shop, errand, market, socialise, read, stroll, pray, play, tend: label, `where`, `inside`, `stay` (must stay open this long), `visits` / `minutes`, `ring` (stand round it), `clips`, `fallback` |
| `jobs` | the staff a lot gets (first match by words in its id / label / kind, its role, its house kind): label, work anchors in order of preference, `inside: 'door'` (inside when working at a door), clips |
| `workClips` | a work spot's clips by a word in its name (anvil, saw, vat, trough, garden, dock, porch…) |
| `roles` | worker (day / night / off), villager, labourer, elder, child — the templates |
| `residents` | the mix of non-working residents |
| `defaultHours` | hours for a lot that has none (the market town's street shops), by role |
| `weather`, `seasons`, `traits` | the swaps and time moves |

A game passes its own copy (`{ ...DATA, roles: { ...DATA.roles, villager: … } }`) — Oathwild does (`js/world/townsfolk.js`).

## Games

| Game | State | How |
|---|---|---|
| **Splat Town** | **adopted** | `settlementFromBuild(TOWN, W.built)` → 22 lots, 28 anchors; 12 townsfolk (inn staff, priest, smith, groom, baker, three market traders on Tue/Fri/Sat, residents) instead of 8 random wanderers; its own A* routes; the Crowd Kit near the hero; Tabard's work / eat / read / pray clips (`addAnims`); people inside are hidden; a **Townsfolk** list in the ☰ menu (who is doing what). The day now passes at 24 minutes a day (was 4) so people walk to where they're going; holding the time keeps them within an hour of the chosen hour. |
| **Oathwild** | **adopted** (townsfolk only — the named townspeople are server units and stay as they were) | `js/world/townsfolk.js` turns each town's plan into a kit town (houses' doors and gates, the market's stalls and fountain, benches and wells on the street, `towns.json` stops; its street graph routes them, kept right) — residents only (`jobs: false`). The world clock maps to a 07:00–21:00 day (Oathwild has no night yet) at 0.25 game minutes a second (56 real minutes a day); everyone is home when the day turns. Same plan ids, seeds, paces and bodies; same clock → same place for every player, server sends nothing (as before). Heavy rain / a storm sends them in. Travellers on the long roads keep their loops. `tests/world/townsfolk.test.mjs`. |
| **Larkfield** | not changed (on hold) | see below |
| **Oddhaven** | not changed (another session owns it) | see below |

### Larkfield adoption steps (when it is off hold)

Larkfield's `js/sim/schedule.js` is the closest cousin: `blocksFor` / `scheduleAt` / `pathAt` are pure functions of person, day and minute, with weekday / rain / trait / mood changes and its own `world.resolve` + `world.route`.
1. Build the valley town with `createTown({ anchors, lots, route })`: anchors from `js/world/places.js` (every place's spots → `{ id: 'place:spot', type, at }`; `kind` bed → home, counter / booth / bench → sit, work → work, stall → stall), lots from its shops with their hours, `route` = its `nav.js` route.
2. Move each person's `data.schedules` into the kit's template form: `[['07:00','kettle:booth_2']…]` becomes `[['07:00', 'eat', { where: ['anchor:kettle:booth_2'] }]…]`; keep the `sat` / `sun` / `'tue,thu'` keys (the kit reads the same keys); `rain.replace` becomes `DATA.weather.rain.swap`; the `early_bird` / `night_owl` traits map to `traits.early` / `traits.late` (Larkfield's +90 / −60 minute shifts go in its own `traits`).
3. Keep Larkfield's own extras on top: festivals (a block that overrides the day: run `whereAt` only outside the festival hours), `mood: 'low'` (home an hour early: an `ontime` home block moved earlier), `away` (the city run: a block with `where: []` and the game hides them).
4. Replace `pathAt` with `whereAt` (same inputs: person, day, minute) and draw near people from `createTownLife` so they stop walking through each other in the square. Its `walkPerGameMinute` = the kit's `speed / rate`.
5. Tests: its `tests/**/schedule*.test.mjs` keep passing; add `checkDay` (everyone reaches every place, shops staffed).

### Oddhaven adoption steps (when its session is done)

Oddhaven's people are a needs-driven sim (`js/sim/people.js`: utility choices at detail level 0–1, a cheap `pickSchedule` for background level 2, cars, money, moods). The kit should NOT replace that brain. What fits:
1. **Background people (level 2):** `pickSchedule` already plays "the day's blocks"; swap it for the kit's role templates (`dayBlocks` + `resolveBlock` via `planDay`) so background folk follow the same weekday / weather / season rules as everyone else, and keep Oddhaven's `travelTicks`, cars and wallets for the trip itself.
2. **Street level:** where Oddhaven draws walkers between places, run the near ones through `createTownLife`'s crowd (or `steerMoves` from the Crowd Kit) so they step round each other.
3. **Places:** its `places.js` slots and hours map to kit lots / anchors (`openAt` has the same past-midnight rule as its `inWindow`), so `life.isOpen` / `life.staffed` can back its "who is at work" UI.
4. Keep its own detail levels (they are the same idea as the kit's near / far split) and its save format (the kit stores nothing).

## Clothes by job (2026-12-04, Tabard O6)

Townsfolk wear what their job needs: Tabard's **town & trades wardrobe** (`avatar-3d/tabard/js/trades.js`, table
`avatar-3d/tabard/data/trades.json`) maps every kit job and resident role to outfits — 23 trades (smith in a leather apron,
baker in white, innkeeper, cook, merchant, noble, priest, monk, scholar, herbalist, bard, sailor, fisher, miner, hunter,
woodcutter, stablehand, tailor, shepherd, town guard, courier, vagabond) and 14 everyday town outfits — each in a few colours.

```js
import { loadTrades, dressFor } from '<playground>/avatar-3d/tabard/js/trades.js';
const W = await loadTrades(), D = await loadTabardData();
const d = dressFor(person.npc, W, D.items, { sex: 'female' });   // { outfit, name, colour, items, why, tool } (tool: the trade's hand tool — TOOL_CLIPS[tool] is its work clip)
createTabard({ body: 'female', items: d.items, … });
```

How it picks: the **job** first (smith → Blacksmith, guard / watch → Town guard, priest → Priest or Monk), narrowed by a **word in
the work place's name** (a shopkeeper at the Bakery dresses as a baker, at the Tailor's as a tailor; a trader at a fish stall
as a fisher), else the **resident role** (villager → tunics, kirtles, doublets, dresses; labourer → work clothes and the
labouring trades; elder → coats, robes, fine clothes; child → simple town clothes on the same adult bodies; since P3 an outfit
listed for several roles counts 1 / that many, and the work place's lot id only counts when the label names no trade, so no
outfit takes more than ~15 % of a town — tests/dress.test.mjs). One of the
matches and one of its colours by the person's seed — same person, same clothes on every machine, nothing to send. Dresses go
to women when the game gives the body's sex. `tools: false` leaves the hands empty. The review page names it in the person
card ("wears Blacksmith (charcoal)"). Splat Town and Oathwild's townsfolk use it. Test: `tests/dress.test.mjs`.

## The review page

`schedulekit/` — a settlement from above (2D, cheap on phones): roads, buildings, work places marked, every anchor, patrol lines; people as dots coloured by what they are doing (work gold, meals orange, chatting / market / play pink, errands / shopping teal, walking blue with a heading tick); a number at a door = how many are inside; the dashed ring is the detail zone (Crowd Kit inside it, plan-placed outside). **Time** slider, speed (pause, walking pace, 10×, 60×, 300×), day of the week; **Town**: place (four presets), 50 / 100 / 200 people, weather, season, seed, and the checks; **People**: everyone with what they are doing now, search ("smith", "trader", "child"), tap to follow — their whole day with the current block marked and today's walks drawn; **Places**: hours, open / shut, staffed, how many are there. Drag to pan, wheel or pinch to zoom.

Address: `?place=market-town&seed=3&n=200&day=5&hour=10.5&speed=60&wx=rain&season=winter&who=<id>`.

## Tests

- `node --test schedulekit/tests/*.test.mjs` (in `npm run test:unit`, ~3 s): every preset × 2 seeds × 7 days — everyone reaches every place, every place staffed through its hours; rain / storm / snow / winter still staffed and reachable, rain empties the square, winter mornings later; walks never cross a building (every 2 game minutes all day); same seed = same place (and another seed differs); the roster (shifts over long hours, traders only on market days, the guard on the round, every home lived in, the night watch at 02:00, the saloon at 00:30); the day reads like a day (asleep at 03:00, out at 11:00, in by 23:30, every activity happens); every clip name is a Tabard clip; opening hours past midnight; `settlementFromBuild` on Splat Town's town (a chapel, stalls, a working week, worship on Sunday); the runtime (near people never overlap or stand in a house, the queries answer). `perf.test.mjs`: the speed budget above.
- Oathwild: `prototypes/oathwild/tests/world/townsfolk.test.mjs` (4).
- Browser: `node schedulekit/tests/look.mjs [--only review|splat|oathwild]` (takes the machine lock) → `schedulekit/shots/`.

## Browser checks (2026-12-04)

`node schedulekit/tests/look.mjs` (GPU Chromium, pictures in `schedulekit/shots/`), 0 page errors:
- **Review page**, all four places on desktop (1400 × 860) and phone (390 × 844): checks pass, no sideways scroll, no tooltips; builds in 50–160 ms.
- **Frame time on the phone-sized page** (people update + drawing the whole town, rolling average): 100 people 0.40 ms (update 0.24 ms, 35 on the Crowd Kit), 200 people 0.61 ms (update 0.40 ms, 83 on the Crowd Kit) at walking pace; 0.32 / 0.45 ms at 60× (crowd off, plan only).
- **Splat Town** (Friday 10:40, desktop + phone): 12 townsfolk — smith and groom working outside, three traders at the stalls, the priest, the baker and an innkeeper inside, villagers at the market and walking to a chat; closest two near people ≥ 0.97 × touching; the menu's Townsfolk list.
- **Oathwild** (Larkford, desktop): 27 townsfolk + 10 road travellers; all 14 Larkford villagers out and drawn round the square, bodies built one a frame; 0 errors from the game (the accounts server on port 8600 isn't run on this PC — its sign-in check is filtered).

## Not done / weak spots

- **Weather changes mid-day re-plan everyone at once:** when rain starts, people who now head indoors are moved to where the new plan says (near the hero the crowd walks them there if it is within 8 m, otherwise they jump). A softer change (finish the current walk, then follow the new plan) is the next step.
- **Elevated patrols** (a wall walk) are skipped: the kit's walk grid is the ground. A guard on a wall needs the game's own route.
- **Interiors:** an `inside` person is only flagged; games with interiors start them at the door anchor (the House Kit gives no interior spots).
- **Capacity:** a bench or a stall has no seat count; several people can choose the same bench (the crowd keeps them apart, so they stand round it).
- **Vehicles:** nobody drives (the farming village's parking bays and truck lanes are unused); Larkfield / Oddhaven bring their own drivers.
- **Splat Town's day now takes 24 minutes** (was 4) so walking looks like walking; a faster day would need people to hurry or skip walks.
- **Oathwild:** its villager loops in `js/world/town.js` (`makeVillagers` routes) are still planned and tested but only the road travellers use them now; they can go once the owner is happy with the days.

- **Tools overhaul T4 (2026-12-15)** — the town in 3D, the default view (`js/view3d.js`, pure half `js/sun.js`): `hk.build(P.desc, { decor: true })` + `fillDecor` (Biome Kit / Tree Kit), the Biome Kit's painted ground, a sun from the clock (`sunAt`) and `hk.night` windows, people through `shared/folk3d.js` (100-200 in one instanced draw that walks in the shader; up to 6 Tabard bodies dressed by job near the middle of the view, 3 on a phone), opening on the busiest street from the side with the clearest line of sight; tap a person, Follow keeps them in the middle; Fit / Reset view = the whole town. The page opens at 10× (no `?speed` used to read as paused). Phone-size frame (uncapped median): 0.4 → 3.1 ms; JS per frame 3-7 ms with 100-200 people (`tests/look.mjs`). Tests: `tests/view3d.test.mjs`.
- **Tools overhaul T2 (2026-12-15)** — the shared tool header's Share puts the town, people, day, hour, speed, weather, season and the followed person in the address; Picture, What's new (`data/changelog.json`), Report a bug (slug `tools`), controller menus.

## History

- **2026-12-16 (tools overhaul F3, phone frame check — emulated)** — on a phone the side lists rebuild every 1.5 s (was 0.5 s) and folk3d Low swaps Tabard bodies less often (in 14 m / out 24 m, 10 spare bodies kept). Median ~11 ms at 4× slower CPU before and after; the spikes (a body being dressed, ~30 ms) remain.
