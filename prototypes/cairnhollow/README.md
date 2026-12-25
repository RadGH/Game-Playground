# Cairnhollow

**Status:** R4 built 2026-12-25 (R0–R3 live, the open items and R4 handed over): treasures on show in 3D, water wheels, lava forges, market squares; sieges with siege engines; the Deep Hall under the mountain; a region map with second settlements. Not yet played by a person.
**Play:** on this PC http://localhost:8401/prototypes/cairnhollow/ (dev) · http://localhost:8400/prototypes/cairnhollow/ once on stable · a phone on the LAN http://192.168.1.111:8401/prototypes/cairnhollow/ · live https://games.radgh.com/cairnhollow/ once published.
**Next:** owner feedback from a first play; after that, ideas in docs/PLAN.md §3 (a road between sister towns you can watch, trade between them by caravan).
**Parked:** time passing in towns you are not watching (only the town on screen moves); the region record is kept in this browser (each town's save goes to the cloud, the region map does not yet).

A fantasy settlement builder in the colony-sim style, phone first. Lead seven dwarves into a mountain valley and dig a home
into the rock, one level at a time. Paint rooms over dug floor and your people furnish them. Water and lava flow into what
you dig (and meet as stone); fire flares on grass, trees and furniture and soon dies out. Every person is generated — a
Tabard body with dwarf proportions, a beard and braids, a name in their own tongue, social stats, traits, likes — and has
needs, thoughts with numbers, wants, friends, rivals and a partner. They talk (their stats pick the topic and how it goes;
the words come from Lingo coloured by their traits), fall in love, quarrel, come to blows, and decide to stay, leave, fight
or flee. Travellers on the road rent inn rooms and drink at the tavern; their word sets your fame, and fame brings
newcomers each season. Enlist the brave or hire adventurers, station the squad and shut the gate when goblin raiders come or
lurkers climb out of the caverns. Stories arrive as cards with a choice. Independent project by Radley Sustaire. Sandbox.

## How to play (the short version)
- **Dig** (G): drag a box over rock (or tap two corners) and confirm. The arrows on the right change the level; everything
  above it is cut away. **Stairs down** joins levels.
- **Rooms** (T): paint over dug floor; **Paint and furnish** asks builders for what the room needs. **Build** (B): walls,
  doors, gates, single pieces of furniture, the squad's post.
- Tap anyone or anything to inspect it. **People** (P), **Defend** (V), **Town** (N) for the lists, stores, stories and the
  chronicle. Space pauses, 1 / 2 / 3 set the speed, W A S D move the view, Q / E turn, R / F change level.

## Files

| Path | What it is |
|---|---|
| `docs/PLAN.md` | §0 the owner's words, items O1–O13 and every **Guessed** choice; systems; rounds R0–R4 |
| `docs/BRAINSTORM.md` | the research: what the colony and city-builder games teach, pillars, the three peoples |
| `data/` | `tuning.json` (every feel number; panel on ` or `?tune`), `races.json`, `rooms.json` (14 kinds), `furniture.json` (26 pieces → Dungeon Kit pieces), `thoughts.json` (63 thoughts with numbers), `talk.json` (conversation topics), `events.json` (16 story cards), `changelog.json` (What's new) |
| `js/sim/` | the sim — pure, runs in the worker and in node: `consts.js` (grid, codes), `world.js` (the valley; walking rules), `fluid.js` (water, lava, obsidian, fire), `path.js` (A*), `people.js` (a person from a seed), `mind.js` (needs, thoughts, mood, wants), `ai.js` (what people decide and do; combat; visitors; raiders), `rooms.js` (quality, what a room lacks, furnishing), `social.js` (talk, love, quarrels), `events.js` (the storyteller and the cards), `sim.js` (state, commands, saves, frames), `lingo-bridge.js` (Lingo + Name Forge) |
| `js/host/worker.js`, `js/client/` | the worker; the page's line to it (`host-link.js`), its copy of the sim (`mirror.js`), camera + pointer + keys + controller (`controls.js`), the tools (`tools.js`), saves (`saves.js`) |
| `js/render/` | `view.js` (renderer, sky, sun, day and night, far mountains, light pool), `terrain.js` (painted blocks per level, the cut, baked torchlight), `fluids.js` (water and lava surfaces), `pieces.js` (furniture, camp, doors, gates, crops, room outlines, work marks), `trees.js` (Tree Kit), `dressing.js` (grass, flowers, rocks, cavern fungus), `people.js` (Tabard bodies + Folk 3D stand-ins), `monsters.js` (Model Library raiders), `fx.js` (flames, steam, dust, notes, rain) |
| `js/ui/` | `hud.js` (top bar, level picker, bottom bar, drawers, confirm bar), `inspect.js` (the inspect cards), `gamewin.js` (☰ menu, People, Defend, Town, settings, how to play), `story.js` (story cards), `screens.js` (title, new settlement, load), `bubbles.js` (speech), `portraits.js` (faces from the 3D bodies), `icons.js` (Lucide subset, `tools/icons.mjs`) |
| `js/audio/audio.js` | Sound Lab one-shots + ambience by where you look |
| `tests/` | node tests (`node --test prototypes/cairnhollow/tests/*.test.mjs`), `walk.mjs` (strict screen walk), `r0-look.mjs` (browser check, phone + desktop), `peek.mjs` (a quick look), `setup-town.js` (a snippet that digs a hall and paints rooms) |
| `tools/play-sim.mjs` | a scripted overseer in node: digs, paints rooms, runs N days, prints what happened |

## Tests
- `node --test prototypes/cairnhollow/tests/*.test.mjs` — fluids (9: falling, levelling, floods, lava + water → obsidian,
  fire spreads a little and burns out, water puts it out, lava lights grass, the river stays in its bed, floods spill),
  the sim (21: same seed same valley and people, the valley's parts, traits from stats, thoughts with numbers / stacking /
  fading, needs and the stores, wants, digging + rooms + furnishing, refused rooms, talk by stats, love, raid choices,
  combat in calm mode, the cavern breach, visitors paying, hiring and greed, enlisting by courage, cave-ins, saves
  round-trip, goals, lava), words (4: names never banned, Lingo lines fill every slot, no banned names in data, every story
  card reads well).
- `node prototypes/cairnhollow/tests/r0-look.mjs` — the real page on a desktop and a phone (see "R0" below).
- `node tools/walk-screens.mjs cairnhollow --strict`.

## R0 (2026-12-25)
See the hand-back card in the lead's report and docs/PLAN.md §0 for every Guessed choice.

## R1 (2026-12-25)
- Elves and humans (data/races.json: looks, likes, stores, start), the house goal; the raise command in js/sim/sim.js (walls by race, a door, roofs over room + walls); hipped roofs in js/render/terrain.js (height from each corner's distance to the eaves); floodgates (fluids treat a shut gate as rock); the forge (the smith job) and armed soldiers; wolves (events.js + spawnBeasts, the Fauna Kit wolf in js/render/monsters.js).
- Tests: tests/r1.test.mjs (7). Now 41 node tests; browser check 11/11 desktop + 11/11 phone; strict walk all screens clean.

## After R3 (2026-12-25): the open items
- Treasures on show drawn in 3D (js/render/treasures.js): display cases (glass, turning), weapon racks, armour stands; a model per artefact kind; legendary glow.
- Water wheels (House Kit water-wheel + rotor), lava forges, market squares with House Kit stalls (js/sim/works.js, js/render/kitpieces.js); paved markets; truer lava colours.

## R4 (2026-12-25)
- Sieges (js/sim/siege.js, js/render/engines.js): the warband card, battering ram and catapult (House Kit battering-ram, trebuchet), wall/gate hit points, ballistas, the warband camp, stones and bolts in flight.
- The Deep Hall (js/sim/deepgen.js, js/sim/deep.js): an ancient hall under the north-west of every map, its guards, the sealed vault and the Deep Warden, deepsilver.
- The region (js/sim/region.js, js/client/region.js, js/ui/regionwin.js): a painted region map, founding a second settlement with chosen settlers and supplies, sister towns, wagons between them.
- Tests: tests/works, siege, deep, region (17). 88 node tests in all; strict walk clean (Region screen added).

## R3 (2026-12-25)
- Life over years (js/sim/life.js): births to married couples (foundlings for two women or two men), childhood in 36 days learning a parent's trade, a year older each spring, elders, a peaceful end with a funeral card (Normal) or kin (Calm); families on person cards.
- Named artefacts and heirlooms (js/sim/artefacts.js, data/artefacts.json): masterworks with Name Forge names, keeper bonuses, stories, inheritance; Town → Treasures, give / put on show.
- The fame ladder and visitors of rank (js/sim/rank.js, data/fame.json): six ranks, five visitors with live-checked asks and gifts (song, lessons, charter, sword, crown).
- Monuments (js/sim/monuments.js): memorial stone, statue on a plinth, obelisk, victory cairn — each remembers one thing (founding, someone gone, a battle, a wedding, an honoured guest, a legendary maker); Build → Monuments.
- Tests: tests/r3.test.mjs (22). Now 70 node tests; strict walk clean with the new screens.

## R2 (2026-12-25)
- Map sizes and kinds (js/sim/consts.js setMapSize, js/sim/world.js MAP_KINDS); cloud saves (js/client/cloud.js); the chronicle (js/sim/chronicle.js, Town → Chronicle); winter (snow / ice / snowfall in the renderers, resting grain and cold nights in js/sim/ai.js); caravans (js/sim/market.js, the Market window); Tree Kit `bareWinter` (opt-in, documented in treekit/README.md).
- Tests: tests/r2.test.mjs (8). Now 48 node tests.

## History
- 2026-12-25 — R4: sieges, the Deep Hall, the region and second settlements; before it, treasures in 3D, water wheels, lava forges, markets.
- 2026-12-25 — R3: children and old age, artefacts and heirlooms, the fame ladder and visitors of rank, monuments.
- 2026-12-25 — R2: sizes, valley kinds, cloud saves, chronicle, winter, caravans; built walls; Tree Kit bareWinter.
- 2026-12-25 — R1: elves and humans, raised buildings, the forge, floodgates, wolves.
- 2026-12-25 — R0: the dwarves. Brainstorm + plan; the sim (valley generation, fluids, fire, people, needs, thoughts, talk,
  rooms, visitors, migrants, squads, raids, lurkers, 16 stories); the cut-away 3D view; the play screen; tests.
