# Twenty Ages

- **Status:** live (2026-12-31; expansion 2027-01-01). Empire and hero, Classic and Enhanced editions, random lands, rooms with watching, the sea, places and lairs, talents and companions, events, weather, formations, signals, achievements, and The Long March: a campaign of seven linked lands, alone or with friends.
- **Play:** https://games.radgh.com/twentyages/ (`prototypes/twentyages/` on the dev server); rooms need `node server/main.mjs` (port 8760, `--cert <folder>` adds https on 8761).
- **Next:** steps and rulings in `D:\playground\agent\heroes-remaster-checklist.md`. Publish with `tools/go-live.sh twentyages` only while nobody plays (room server on 8762).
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

## Editions and settings
A match has an edition (`classic` = the original, locked by `tests/options.test.mjs`; `enhanced` = default, may differ ONLY in the Helpers group), a map, and knobs on top (`KNOBS` in `js/sim/options.js`: one row per setting gives the setup screen, the server's check, saves and `world.rule`). Comfort features (sizes, buttons, groups) go to both. Game changers are off in both (owner 2026-12-31: armies must be able to send reinforcements, so wild monsters meet armies only when asked). Matches saved without an edition are Classic.

## Known differences from the original
The time between raids has a floor (the original's timers reach zero with 11-12 players, and it had 10 seats). Roads and walls are drawn as lines. "Call to Arms" is a button, not a bag item. Things on the ground vanish after 5 minutes.

**After any change in `assets/models/`: `node tools/files.mjs`** (fingerprints, so browsers never mix old and new files; a test refuses the publish otherwise). `node tools/cache-check.mjs <commit>` replays a visit to an older version followed by today's.
