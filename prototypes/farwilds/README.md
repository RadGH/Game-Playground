# Far Wilds

**Status:** F0 built (2026-12-28), not published yet — the lead reviews and publishes. A generated land in rings round a start village, any of Oathwild's 27 classes on three buttons + an Ultimate, packs by distance with levels that never stop rising, loot that drops with a glow and is worn from a phone bag, title / ☰ / What's new / Report a bug / lag report / Settings (Graphics, Controls) / Credits, the hero saved on the device.
**Play:** http://localhost:8401/prototypes/farwilds/ on this PC (dev); a phone on the LAN: http://192.168.1.111:8401/prototypes/farwilds/. Test shortcut: `?go=play&cls=mage&seed=7&lvl=5`.
**Next:** F1 — towns and the three trainers (Combat, Magic, Faith), class switch and the loadout screen (in town or at a waystone), achievements and the locked Dragon Knight, waystones, town bounties (`agent/farwilds-checklist.md`).
**Parked:** gliding, climbing, swimming as a skill, sailing, taming, mounts, artifacts (F2); dungeons, elites, bosses, day/night danger (F3); the parts-based spell looks (F4); gathering, crafting, the home town (F5); co-op 1-4, seasons, the bounty board (later). Dodge in the air (glider) and at a wall (climb) are stubbed: `dodgeContext()` in `js/client/play.js` tells them apart (no jump yet, so never "air"); against a cliff it says once that climbing comes later.

An endless world from a seed, in the spirit of the early voxel open-world RPGs: walk out of the village and the land gets
harder the further you go, in rings of biomes, with every monster's level over its head. No level cap, no gear that
stops mattering. Phone first.

Owner's fixed decisions: `agent/farwilds-checklist.md` (and `docs/PLAN.md` §0).

## How it is built

| Part | What it is | Where |
|---|---|---|
| Rules | **Oathwild's own rules engine**, imported, never copied: classes, spells, talents, combat sim (20 Hz), monsters, items, affixes, loot tables, describe.js. Two overlays in memory only: every class open, and a level table to 400 (Oathwild's XP for 1-10, then each step `xpStepGrowth` × more). | `js/rules/boot.js` |
| Loadouts | Every class on three buttons + Ultimate, each slot one of the class's own Oathwild spells: finisher (3rd hit), tap skill, hold skill, ultimate, plus the dodge's style (roll, blink, shadow step, shield charge, leap, dash) and its colour, and a starting kit for classes Oathwild gives none. Classes grouped Combat / Magic / Faith (the three trainers). | `data/loadouts.json`, `js/rules/hero.js` |
| The land | **Realm Kit** `createRealmView` (12 km realm: Biome Kit ground, Tree Kit trees, Water Kit water, clouds, weather, sky by `shared/lighting.js` AgX). Our rings are its zones, so the lands grow in rings: The Greenfold, The Deepwood, The Red Breaks, The High Cold, The Far Wilds (crystal fields, glowing woods). Start village Hearthstead (when the seed has flat ground for it). | `data/bands.json`, `js/rules/bands.js`, `js/client/world.js` |
| Danger | Monster level = 1 + (distance past the safe ground) / `metresPerLevel` (95 m), with no cap. Past level `statLevel` (10) a monster is Oathwild's level-10 monster grown by `growHp` / `growDmg` / `growXp` a level (flatter numbers). | `js/rules/scale.js`, `data/tuning.json` |
| Packs | One possible pack per 70 m square, from the seed and the square only (same world, same packs). The ring picks the roster (Oathwild monster ids; "with" monsters come along, some flee at low health), the distance the level. Packs wake within 95 m, sleep past 150 m, come back 4 minutes after they are cleared. | `js/rules/packs.js`, `js/client/play.js` |
| Controls | Attack (tap → swing; 3rd landed swing in a row → finisher; hold → Oathwild's power swing), Skill (tap → quick spell at the nearest foe; hold → its true shape on the ground, aimed by dragging off the button / the right stick / the cursor, released → the big spell), Dodge (Oathwild's roll, drawn in the class's style), Ultimate (a charge from hits, kills and hurts; its button shows only when full; the charge pays its mana and wait). Loot is picked up by walking over it. | `js/rules/combo.js`, `js/client/controls.js`, `js/client/play.js` |
| Bodies and spells | Oathwild's render modules on the realm's scene: actors (Tabard heroes, Model Library / fal monsters), fx + spell-look (the Spell Kit's looks via Oathwild's spell-visuals mapping), moves, swings. The realm draws with a logarithmic depth buffer; `js/client/logdepth.js` lays it into the effect shaders that had none. Aim marks and monster warnings draw over the tall grass. | `js/client/play.js`, `js/client/logdepth.js` |
| Camera | Third person behind the hero, swings behind a running hero by itself, drag on open ground / right stick / Q E / middle mouse to turn; never under the ground. Up the stick = away from the camera. | `js/client/camera.js` |
| Screens | Title, new hero (3D Tabard preview, 27 classes by group with their four spells, name, body, face, world number), loading (the realm's own stages), HUD (frame, ring line, monster plates with level colour, rounded damage numbers, level-up moment, ring card, fallen card), bag (worn slots, grid, the full Oathwild item card inline with the comparison), ☰ menu, Settings, Graphics, Controls, How to play. | `js/client/*.js`, `css/farwilds.css` |
| Save | One hero on this device (localStorage `farwilds.save`): Oathwild's character record + `fw`, world number, where you stand, cleared packs, played time. Saved every 20 s, on level up, gear change, hiding the page. | `js/rules/save.js` |

## Graphics (☰ → Settings → Graphics)

Preset Auto / Low / Medium / High (Realm Kit's own quality: shadows, smooth edges, grass, clouds; a new preset reloads
the world after saving), then switches that apply at once: render scale, rain and snow, monsters awake at once, frame rate
limit, show frame time (median and slow frame, draw calls, triangles).

## Tests

- `node --test prototypes/farwilds/tests/*.test.mjs` — 16 checks: 27 classes open with loadouts that are each class's own spells and castable at level 1, starting kits wearable, Combat / Magic / Faith groups, levels to 400, rings and levels by distance (the knob is read), packs the same for the same seed and none on the safe ground, monster scaling, loot (items described, wearable ones, equipped through Oathwild's gear rules), Attack / Skill / Ultimate rules, the save round trip, a whole fight in Oathwild's sim, and the balance goal (every class wins one same-level fight at level 1; over all classes and levels 1-50 a single foe is won ≥ 85 %).
- `node prototypes/farwilds/tests/look.mjs [--phone]` — the browser look (phone 390 × 844 with real CDP touches; desktop with keys + mouse): title, creator, into the wilds, walk (up = away from the camera), a pack wakes with level plates, a fight with the three buttons (combo, held + dragged Skill, Dodge), the Ultimate hidden until charged then cast, loot, bag, menu, Graphics, frame times (phone: CPU 4× slower), no sideways scroll, 0 console errors. Pictures `shots/f0/`.
- `node prototypes/farwilds/tools/sim-fights.mjs [--levels 1,10,25,50] [--classes …] [--runs 3]` — the balance table (every class vs 1 / 2 / 3 same-level monsters in gear found at that level).
- `tests/walk.mjs` — the strict screen walk (`node tools/walk-screens.mjs farwilds`).

## Known

- The land is a 12 km Realm Kit realm (about 6 km from the start each way): the levels keep rising to its edge, but the land itself does not go on past it yet. A truly endless land (more realms joined round the first) is not built.
- Four of Oathwild's later classes (Chronomancer, Starcaller, Oracle, Stormcaller) lose to one same-level monster at levels 10-50 in the sim; Oathwild made them as second classes. Every class wins at level 1.
- Monsters standing in tall grass are hard to see; their plates (name, level, health) show over the grass.
- Some seeds have no flat ground for the start village; the hero then starts in the middle of the land.

## History

- **F0 (2026-12-28)** — the foundations, listed above.
