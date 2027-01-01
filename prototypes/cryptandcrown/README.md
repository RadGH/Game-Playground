# Crypt and Crown

- **Status:** first version (2027-01-01): act 1 from town to its boss with the Sorcerer, the Necromancer, the Barbarian, the Paladin, the Ranger, the Rogue, the Monk, the Druid, the Engineer and the Warlock (all ten heroes), 1-4 players at one screen and online in any mix.
- **Play:** https://games.radgh.com/cryptandcrown/ (`prototypes/cryptandcrown/` on the dev server with `node server/main.mjs`, port 8770; `--cert <folder>` adds https on 8771).
- **Next:** acts 2 and 3, arena survival and random missions. List and the owner's 30 answers: `D:\playground\agent\arpg-checklist.md`. Publish with `tools/go-live.sh cryptandcrown` while nobody plays (`/healthz` on 8772 says how many).
- **Parked:** nothing.

A top-down action RPG: short acts, real build choices, loot you can judge at a glance, everything playable with a controller, and every player's windows in their own part of the screen so nobody waits for anybody.

## How it is built
The look of the windows: `css/game.css` holds sizes and places, `css/bronze.css` the dress. The bronze itself is modelled in `tools/ui/forge.py` and made by `python tools/ui/make.py [piece]` into `assets/ui/`; the heroes' faces by `node tools/play.mjs faces`.
| Where | What |
|---|---|
| `js/data/` | Everything that is content: `classes`, `skills` (ranks, upgrades), `web` (talents), `items` (bases, affixes, legends, stones, shards), `monsters`, `areas` (places, route, quests), `patterns`, `mercs`, `props`, `looks` (which model a thing uses) |
| `js/sim/` | The rules, 20 ticks a second, seeded, no browser code: `gen` (lands and crypts), `grid` (walking, paths), `zone` (one area and who is in it), `cast` (spells), `steel` (blows, spins, leaps, roars), `fight`, `brain` (monsters, boss, servants), `stats` (the one place numbers are worked out), `hero`, `items`, `town` (smith, merchant, stash), `party` (players, quests, sharing) |
| `js/net/` | `view` (what one player is told), `pack` (small binary frames), `link` (the page's connection) |
| `js/play/` | `seat` (one player here: mouse, controller or touch), `input`, `world` (that player's copy of the area, own steps shown at once), `overlay` (names, numbers, labels), `sound`, `touch` |
| `js/render/` | `scene` (one picture per player), `land`, `lamps`, `figures` (instanced, bones in a texture), `actors`, `spells` (Spell Kit + own lightning in `bolts`), `loot` |
| `js/ui/` | `front` (title, heroes by the fire), `pane` (one player's HUD and windows), `pages` (every window), `webview`, `minimap`, `nav` (focus for controllers), `text` (all wording and comparing) |
| `server/main.mjs` | Games by code, rejoin, heroes saved on the server only (accounts or a device token) |
| `tools/` | `play.mjs [front windows horde necro boss online split phone zoo card walk]` plays in a browser and saves pictures; `soak.mjs <seed> <class,class>` lets bots (`bot.mjs`) play act 1; after ANY change in `assets/models` run `python tools/slim.py` (small copies for the page), after any change in `assets/` `files.mjs`; `gearpics.mjs` photographs every item for the bag; `icons.py`; `art/` (bodies, gear, monsters, buildings: its own README) |

Tests: `node --test tests/*.test.mjs`. `npm install` here fetches only `ws`.

## Rules worth knowing
- Hit frames: a monster's `swing` event says when the blow lands (`h`); the clip is stretched so its own hit frame falls there.
- The client builds the same land from the same seed; use `hyp()` from `js/sim/rng.js`, never `Math.hypot` (slow, and rounds differently per browser).
- All art is made here in code (`tools/art`), icons come from the Icon Kit.
