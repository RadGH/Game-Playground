# Twenty Ages

- **Status:** live (2026-12-31; expansion 2027-01-01). Empire and hero, Classic and Enhanced editions, random lands, rooms with watching, the sea, places and lairs, talents and companions, events, weather, formations, signals, achievements, and The Long March: a campaign of seven linked lands, alone or with friends. **Custom Games** (short matches with their own rules): Barracks War, Ship Battles, Harbor Watch, Tower Defence, Hero Lanes, Castle Clash, Tug of War, Tower Duel, Last Stand, Three Roads, Hero Arena, Hide and Seek, Party Games.
- **Play:** https://games.radgh.com/twentyages/ (`prototypes/twentyages/` on the dev server); rooms need `node server/main.mjs` (port 8760, `--cert <folder>` adds https on 8761).
- **Next:** polish and balance of the Custom Games (`D:\playground\agent\twentyages-custom-games-checklist.md`); steps and rulings in `D:\playground\agent\heroes-remaster-checklist.md`. Publish with `tools/go-live.sh twentyages` only while nobody plays (room server on 8762).
- **After any change in `js/sim`:** run one full bot match before publishing (`node tools/bots.mjs 1 1 2 45 3 1`, about a minute). The unit tests missed a crash on 2027-01-01 that only showed ten minutes into a match (a new field on soldiers reused a name the Emperor's guards already used). Before adding a field to a unit, search `js/sim` for that name.
- **Parked:** more hand-made maps (add to `js/sim/maps.js` + `data/maps/<id>.json`); controller.

**Empire against hero (2027-01-01, from Radley's first full match):** the Enhanced rule `pace` (`people.js paceOf`, `capOf`) makes soldiers and towers grow with ages and research. Measure it with `node tools/balance.mjs enhanced 40 ranger guards|leaders|pack` (biggest pack an army and a hero beat at the same minute).

A real-time strategy game for 1-12 players: lead an empire through twenty ages, or play one hero, against the Emperor's armies. A faithful remaster of a favourite custom map: rules and numbers come from it, all art, names and code are our own. Nothing is taken from Crownmarch.

## How it is built
| Where | What |
|---|---|
| `js/sim/` | The rules in plain JS, 10 ticks a second, seeded: `world` (units, fighting), `grid` + `lines` (walking, roads, walls), `building`, `economy`, `enemy`, `hero` + `hero-data`, `quests`, `pacts` (alliances, gifts, pay), `vision`, `match` (what each seat is told), `save`; `campaign` (the Long March: pure data, same code alone and in a room; `net/room.js` `landOver` counts a finished land; screen in `js/play/march.js`, country picture from `tools/country.py`); `options` (editions + every match setting in one table), `maps` (the list of maps), `land` (random lands from a seed, see docs/RANDOM-MAPS.md) |
| `js/net/` | `worker` runs a solo match, `room` is the lobby (same code on page and server), `online` the page's connection, `saves` the solo save, `pack` the frame format |
| `js/play/` | `front` (title, room), `game` (input), `hud`, `hero-hud`, `players`, `draw`, `spells` (effects), `sound`, `menu` |
| `js/render/` | `scene`, `ground`, `models` (instanced, rigid bones from `rigs.bin`) |
| `server/main.mjs` | Room server: codes, rejoin, a save every minute and on stop, kept 14 days |
| `data/` | `units.json`, `heroes.json`, `maps/first-land.json` (compiled from the private source; map data is separate from rules) |
| `tools/` | `shots.mjs [room hero empire]` plays in a browser and saves pictures, `bots.mjs` lets computer players run a match, `soak.mjs <number>` throws random orders and every event at one, `icons.py`, `art/` (Blender, brief in `docs/ART.md`) |

`npm install` here fetches only `ws` for the server. Tests: `node --test tests/*.test.mjs`.

## Custom Games
One registry row, one rules class, one page module for each game; the core only has small hooks (`World.ruleFrom / unitsFrom`, `makeWorld`, `me.mode` and `all.mode` in frames, `room.game`).
| Where | What |
|---|---|
| `js/sim/modes/games.js` | `GAMES` (name, pitch, options, sides, stats), cleaning a setup, filling sides with computer players, `stat()` (units on one plain scale), hero gear prices |
| `js/sim/modes/base.js` | `ModeWorld`: teams, gold, hero who returns after a wait, catch-up pay, flow fields for crowds, who won, what the page is told; `bot.js` plays any hero; `paint.js` paints a land from shapes; `make.js` picks the class |
| `js/sim/modes/<id>.js`, `<id>-data.js` | the rules (`begin`, `rules`, `act`, `think`, `view`, `modeAll`) and the numbers + land |
| `js/play/modes/` | `front-modes` (list, setup, room), `mode-hud` (gold, sides, shop at the edge / sheet on phones, help, scores), `mode-end`, `look`, and a page module for each game listed in `pages.js` |

**Ship Battles** (two sides) and **Harbor Watch** (everybody against pirate waves) share `ships-data.js` (ships with their weapon places, weapons, abilities, care, both seas), `ships.js` (a ship turns and gathers speed, each weapon finds its own target and fires by itself, shots fly and land, cargo, fleets, the Kraken, waves), `ships-bot.js`, the page `js/play/modes/ships.js` and the pictures `ship-fx.js` (rolling hulls, weapons on deck, wakes, smoke, shots, sinking). Models: pack `fleet` from `tools/art/fleet.py`. Models without bones can lean (`models.put(..., nose, lean)`), and `waterMat.uOpen = 1` gives the sea swell and white tops; both are off everywhere else. Radley asked for the genre of a favourite ship map; its file could not be downloaded, so rules, numbers, names and art are ours. Tests: `tests/ships.test.mjs`.

**Tower Defence** stands on `towers.js` (`TowerWorld`: build, improve, sell, aim, banners, slowing, creatures that run a flow field, a check that the way stays open), `towers-data.js` (towers and creatures; a tower of each level is its own unit type `t-<kind>-<1|2|3|a|b>`), `towers-bot.js` (computer builders; `maze` makes rows with gaps on the open field). Goals whose name starts with `r:` keep creatures on the painted road. The page parts for towers are in `js/play/modes/towers.js`: shop rows with `cmd.place` stay in hand until called off, `page.pick` gives the buttons of a picked tower, `page.paint` draws on top of the land, `draw.looks` takes over how a shot looks. Tests: `tests/defence.test.mjs`.

**Hero Lanes** (`lanes.js`, `lanes-data.js`, page `js/play/modes/lanes.js`) is a `TowerWorld` too: one lane each, own waves every 30 s, `SENDS` go to the other side and raise income (paid every 10 s), lives for each side. `EDGE` / `TOUGH` even out the classes, the warrior's Taunt is shorter here, and `behind` helps less than elsewhere, or the side that receives creatures would win. Measure with `tools/mode-bots.mjs lanes 14 heroes=1 seed=100` (and 101, 103: the pairings change). Tests: `tests/lanes.test.mjs`.

**Castle Clash and Tug of War** (`clash.js`, `clash-data.js`, page `js/play/modes/clash.js`) share ten kinds of soldiers that nobody commands. Clash: houses on your plot (`h-<kind>`, 14 at most, three levels) send one every few seconds. Tug: the crew you hire comes with every wave, and the war cart moves towards the gate of the side with less health near it; soldiers who run too far ahead of the cart walk back to it. `AGAINST` is what computer players know about who beats whom: measure it again when stats change. `SKILL` sets how well they judge; only easy ones earn less. Tests: `tests/clash.test.mjs`. A test checks that no mode reuses a method name of the core by accident (`strike` did, and nobody hurt anybody).

**Tower Duel** (`duel.js`, `duel-data.js`, page `js/play/modes/duel.js`) is a `TowerWorld` with one field per player in a ring (`m.ring`): what you send goes to the next one still in, takes lives there, brings them to you and runs on. `HP` is health per gold, `haste` and `bite` make creatures tougher and hungrier by the minute so matches end at 14 to 22 min. Hard beats normal 6 of 6 and normal beats easy 6 of 6 (two players). Tests: `tests/duel.test.mjs`.

**Last Stand** (`stand.js`, `stand-data.js`, page `js/play/modes/stand.js`) is co-op: 1 to 6 heroes round a king (unit `king`, `kept`), waves from four gates (`waveOf`, `gatesOf`), bosses with marked strikes (`slam`, painted by the page), gifts that stack on the hero in `restat` and `damage`, guards and shared upgrades. Every kill pays everybody. `many()` and `hpAt` / `hitAt` set the difficulty: normal computer players win about 4 in 5 on Normal with three heroes, half on Hard, and alone they usually fall around wave 10 to 13. The page hook `float` puts one thing to do now under the side panel. Tests: `tests/stand.test.mjs`.

**Three Roads** (`roads.js`, `roads-data.js`, page `js/play/modes/roads.js`): troops by themselves on three roads, two towers a road, then the castle (`safe` until a road is open). Heroes near a fall are all paid (`nearOf`); `t.by` holds who hit a hero, for the feller and the helpers. Hard computer players earn what a person earns, normal ones 88%, easy ones 70%. A hero alone does 12% damage to towers, with soldiers near 55%. `TOUGH` and `EDGE` even the classes out. `calmWays` lets one field of ways a tick be worked out when a tower falls. Tests: `tests/roads.test.mjs`.

**Hero Arena** (`arena.js`, `arena-data.js`, page `js/play/modes/arena.js`): rounds of `prep` and `fight`, a ring (`radius`) that closes and burns, gifts worked into `restat` and `damage`, a twist every second round, at most three times as many rounds as are needed to win. `EVEN` is each class's share of health (and its square root of damage): `tools/mode-even.mjs arena` measures it again after a change to classes or spells. Tests: `tests/arena.test.mjs`.

**Hide and Seek** (`hide.js`, `hide-data.js`, page `js/play/modes/hide.js`): the one game with fog (`rule.reveal: false`) and with sides of different sizes (`caps`, `sideNames` in the game's row). A hider leads one person (`p.unit`), a hunter plays a hero (`p.h`). Doors are real gates of the walk grid: friends pass, hunters don't. `grip`, `alone` and `GROW` set how strong hunters are by numbers and night. 14 computer matches per setup: hiders win 36 to 86% (five against one, the default, 86%). A test checks on eight lands that every door closes its nook. Tests: `tests/hide.test.mjs`.

**Achievements of the Custom Games:** `js/play/modes/mode-feats.js`, one row each, looked at once on the end screen (`mode-end.js`) and kept with the others by `ending.js`.

**Which heading a game stands under:** `GROUPS` at the end of `js/sim/modes/games.js`; a test checks that every game is there once.

**Party Games** (`party.js`, `party-data.js`, the eight small games in `party-games.js`; page `js/play/modes/party.js`, ground `party-ground.js`): a small game is a row in `LIST` (name, rule, last one in or most gathered, time) and an object in `PLAY` with `start`, `play` (every tick), `think` (computer players) and maybe `from` (starting places) and `stop`. What it puts on the square is drawn by `party-ground.js`; rocks move by `rocksAt(lane, t)`, the same sum on both sides, so nothing is sent for them. Large screens see the whole square with a still camera (`hud.whole` hides map and panel), phones follow the player. Equal points at the end: up to three deciding games for those players.

A new game: data + rules + page module, a row in `GAMES`, `KIND` (make.js) and `PAGES`, a picture `assets/modes/<id>.webp` (from `tools/mode-shots.mjs <id> card=1`). `tests/modes.test.mjs` then plays it to the end and through a save.
Tools: `tools/mode-bots.mjs <id> <games> [option=value] [heroes=1] [quiet=1]` (balance), `tools/mode-shots.mjs <id>` (every screen, desktop + phone), `tools/mode-online.mjs <id>` (two browsers in a room).

## Editions and settings
A match has an edition (`classic` = the original, locked by `tests/options.test.mjs`; `enhanced` = default, may differ ONLY in the Helpers group), a map, and knobs on top (`KNOBS` in `js/sim/options.js`: one row per setting gives the setup screen, the server's check, saves and `world.rule`). Comfort features (sizes, buttons, groups) go to both. Game changers are off in both (owner 2026-12-31: armies must be able to send reinforcements, so wild monsters meet armies only when asked). Matches saved without an edition are Classic.

## Known differences from the original
The time between raids has a floor (the original's timers reach zero with 11-12 players, and it had 10 seats). Roads and walls are drawn as lines. "Call to Arms" is a button, not a bag item. Things on the ground vanish after 5 minutes.

**After any change in `assets/models/`: `node tools/files.mjs`** (fingerprints, so browsers never mix old and new files; a test refuses the publish otherwise). `node tools/cache-check.mjs <commit>` replays a visit to an older version followed by today's.
