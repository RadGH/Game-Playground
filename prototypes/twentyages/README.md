# Twenty Ages

- **Status:** live prototype (2026-12-31). Empire and hero sides, title, rooms, saves, sound and menus are in; every visible unit and building has its own model.
- **Play:** https://games.radgh.com/twentyages/ (`prototypes/twentyages/` on the dev server); rooms need `node server/main.mjs` (port 8760, `--cert <folder>` adds https on 8761).
- **Next:** see `D:\playground\agent\heroes-remaster-checklist.md` (balance of the late ages, more polish on models and textures; publish with `tools/go-live.sh twentyages`, room server on 8762).
- **Parked:** more hand-made maps (add to `js/sim/maps.js` + `data/maps/<id>.json`); controller.

A real-time strategy game for 1-12 players: lead an empire through twenty ages, or play one hero, against the Emperor's armies. A faithful remaster of a favourite custom map: rules and numbers come from it, all art, names and code are our own. Nothing is taken from Crownmarch.

## How it is built
| Where | What |
|---|---|
| `js/sim/` | The rules in plain JS, 10 ticks a second, seeded: `world` (units, fighting), `grid` + `lines` (walking, roads, walls), `building`, `economy`, `enemy`, `hero` + `hero-data`, `quests`, `pacts` (alliances, gifts, pay), `vision`, `match` (what each seat is told), `save`; `options` (editions + every match setting in one table), `maps` (the list of maps), `land` (random lands from a seed, see docs/RANDOM-MAPS.md) |
| `js/net/` | `worker` runs a solo match, `room` is the lobby (same code on page and server), `online` the page's connection, `saves` the solo save, `pack` the frame format |
| `js/play/` | `front` (title, room), `game` (input), `hud`, `hero-hud`, `players`, `draw`, `spells` (effects), `sound`, `menu` |
| `js/render/` | `scene`, `ground`, `models` (instanced, rigid bones from `rigs.bin`) |
| `server/main.mjs` | Room server: codes, rejoin, a save every minute and on stop, kept 14 days |
| `data/` | `units.json`, `heroes.json`, `maps/first-land.json` (compiled from the private source; map data is separate from rules) |
| `tools/` | `shots.mjs [room hero empire]` plays in a browser and saves pictures, `bots.mjs` lets computer players run a match, `icons.py`, `art/` (Blender, brief in `docs/ART.md`) |

`npm install` here fetches only `ws` for the server. Tests: `node --test tests/*.test.mjs`.

## Editions and settings
A match has an edition (`classic` = the original, locked by `tests/options.test.mjs`; `enhanced` = default, may differ ONLY in the Helpers group), a map, and knobs on top (`KNOBS` in `js/sim/options.js`: one row per setting gives the setup screen, the server's check, saves and `world.rule`). Comfort features (sizes, buttons, groups) go to both. Game changers are off in both (owner 2026-12-31: armies must be able to send reinforcements, so wild monsters meet armies only when asked). Matches saved without an edition are Classic.

## Known differences from the original
The time between raids has a floor (the original's timers reach zero with 11-12 players, and it had 10 seats). Roads and walls are drawn as lines. "Call to Arms" is a button, not a bag item. Things on the ground vanish after 5 minutes.

**After any change in `assets/models/`: `node tools/files.mjs`** (fingerprints, so browsers never mix old and new files; a test refuses the publish otherwise). `node tools/cache-check.mjs <commit>` replays a visit to an older version followed by today's.
