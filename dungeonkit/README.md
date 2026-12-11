# Dungeon Kit

**Status** — Round 3 (2026-12-04, K1 + K4): **Oathwild's first kit dungeon is the Glowroot Caverns** (levels 5-7 there, its section in prototypes/oathwild/README.md), and the kit has a **painted look**: one painted material atlas (16 cells, FLUX dev on fal.ai, US$0.63) on the stone and on 60 chunky pieces built clean in Blender (furniture, chests by tier, loot, levers, bars, portcullises, hidden-door slabs, braziers, altars, sarcophagi, bookshelves, bones, every trap's tell, the Vale's cave mouth); the review page shows **Oathwild's own monster models** in place of floor rings; one shared builder (`js/scene3d.js`) draws the review page and the game. Round 2 (2026-12-01, Claude): a real dungeon-building kit. Three themed dungeons (The Sunken Keep, Glowroot Caverns, Ashfang's Lair) are laid out on a tile grid in exactly the shape Oathwild's walk grid reads, then dressed room by room: purpose, name, monster packs with roles and levels, patrols, ambushes, a boss with fight anchors, loot with tiers, traps with visible tells, pits, lights, 150–300 props, secrets and a barred shortcut. Oathwild's own Catacombs are dressed by the same pass. Eight checks run on every build. Blackpine Camp (Codex's outdoor route) still works as before.

**Play** — `http://localhost:8401/dungeonkit/` on this PC (`http://192.168.1.111:8401/dungeonkit/` on the LAN). Pick a dungeon and a seed, switch between **3D view** and **Plan**, tap a room (in either view or the Rooms list) to see what it holds. Deep links: `?site=ashfang-lair&seed=7&view=plan&room=wyrm-bed`.

**Next** — A second Oathwild kit dungeon (the Sunken Keep fits after the Catacombs: levels 7-9 once Oathwild's cap rises); paint the Biome Kit's fungus and crystals to match (they read flat and pale in the dark); a real-phone frame check inside the caverns.

**Parked** — Free walking in this review page (the route walk is guided), a layout editor, multiplayer sync, sky and space art sets.

## What a plan holds

`buildDungeon(brief, purposes, seed)` (`js/dungeon.js`) returns one JSON-safe object. Same brief + seed → the same plan, byte for byte.

| Field | What it is |
|---|---|
| `format`, `id`, `name`, `seed`, `levels`, `areas`, `links`, `objectives`, `start`, `exit`, `completion` | Codex's `dungeonkit/1` route graph (`js/plan.js`). Areas are rooms, links are corridors and ramps, gates and secret doors are `requires` on links. `js/session.js` walks it. |
| `grid` | The tiles. Same fields and meanings as Oathwild's `planDungeon` output: `cols`, `rows`, `tile` (2 m), `cells` (0 rock, 1 floor, 2 pit, 3 gate, 4 secret door), `tiles`, `heights`, `ceiling`, `columns`, `stairs`, `features`, `rooms`, `corridors`, `doors`, `entrances`, `exits`, `levels`. Extra: `region` (which room / corridor owns each tile), room `purpose` / `shape` / `heart` / `depth`, corridor `loop` / `shortcut`, pit features (`fluid`: water, lava, chasm), and every solid prop as a `{ kind: 'prop', at, r, h, solid: true }` feature, so the walk grid collides with furniture. |
| `rooms` | Per room: unique `name`, `purpose`, `condition` (kept, worn, ransacked, fallen, …) and the dressing `sets` it rolled. |
| `encounters` | `{ id, kind: pack · named · ambush · patrol · boss, area, corridor?, level, threat, home, notice, members: [{ monster, role, level, at, facing, lead?, name?, boss? }], route?, hidden?, trigger? }`. Roles: leader, brute, melee, ranged, caster, skirmisher, minion → monster ids through the theme's roster (per floor). |
| `loot` | `{ id, kind: chest · urn · sarcophagus · reliquary · corpse · cache · hoard, area, at, facing, tier 0–3, hidden?, guardedBy? }`. No locks (Oathwild's chests open freely). |
| `hazards` | Traps `{ kind, at, size, facing, trigger, tell, tier }` — every trap has a visible tell (lessons rule 39) — plus pits (lava, deep water, chasm). |
| `lights` | `{ kind: torch · brazier · candles · hearth · campfire · glow · crystal · lava · shaft · sun, at, facing?, color, radius, intensity, flicker }`. |
| `assets` | Set dressing anchors `{ kit, kind, art?, area, at, facing, seed, scale, solid, r, h }` — the same contract Blackpine's scenery uses. `kit` says who draws it: `dungeonkit` (`js/props.js`, House Kit atlas parts), `housekit` (Kenney barrels, crates…), `biomekit` (`art` = a Biome Kit prop), `treekit` (`art` = a species). |
| `events` | Boss-fight anchors: `entry-seal`, `reinforcements`, `phase-two`, `perch`, `landing` (×3), `breath-lane` (`at` → `to`, width 6 m), `collapse`. |
| `secrets`, `shortcuts`, `optional` | Hidden doors and caches; loop corridors (one barred from the deep side); side objectives (free the prisoner, rekindle the shrine, smash the eggs). |

Export (`Export plan`) writes `compactPlan(plan)`: `grid.cells` / `grid.tiles` as row strings, `grid.format: 'dungeon-plan-1'` — Oathwild's own `planFromJSON` reads that form. `expandPlan(json)` turns it back.

## How the kit builds one

1. **Layout** (`js/layout.js`) — rooms from the brief's main line and branches hang off each other through straight corridors 6–8 m wide; each new floor starts at the bottom of a ramp (slope ≤ 0.27, so walk.js's 0.6 m step rule holds). Then loop corridors between rooms far apart in the tree (never into a gated, secret or boss part); with `"shortcut": true` one of them is barred at its deep end. Cave and outdoor rooms are carved into rough shapes, always keeping a lane from every door to the middle; tunnels get rough walls. Pits (lava, water, chasm) never cut a lane. Pillared halls get Oathwild's column rows; caves get stalagmites.
2. **Dressing** (`js/dress.js`, recipes in `data/purposes.json`) — per room: a condition and unique name, about one dressing set per 110 m² (big halls repeat sets), condition debris, lights (torches spaced along walls, braziers, candles on altars, glowcaps, lava glow), loot, traps on the walking lanes, encounters (packs ≥ 8 m from doors, members clear of props), boss anchors, side objectives; corridors get torches or glowcaps, a trap or two per floor and patrols. Every solid piece keeps off the room's lanes (door ↔ door ↔ heart, 3 tiles wide) and off door mouths.
3. **Checks** (`js/validate.js`) — route graph sound; boss reachable without jumps; no doors to nowhere; ≥ 97% of floor joins the entrance with every prop standing; every encounter member, loot spot, lever, key, trap, event, side objective, entrance and exit reachable; monster level never drops along the main route and the boss is the strongest; every room under a roof has a light; corridors ≥ 6 m, rooms ≥ 16 m.

Themes are data (`data/themes/*.json`): floors with `monsterLevel`, `y`, a roster per role, rooms in order, branches (`after`), and room flags `gate: { lever | key: roomId }`, `secret`, `hoard`, `boss: { id, name, level }`, `entrance`, `exit`, `pool`, `chasm`. New purposes go in `data/purposes.json` (size, ceiling, columns / cave, sets, lights, loot, traps, encounter mix, events, optional).

## How Oathwild builds a dungeon from this

Oathwild's dungeon runtime (`prototypes/oathwild/js/world/dungeon/`) already consumes the grid; `tests/dungeon.test.mjs` proves it (`createWalk(plan.grid)`: every monster fits, ramps match `rampY`, gates block until `setOpen`, props collide). The steps for a new dungeon, e.g. Ashfang's Lair:

1. **Bake the plan** with a fixed world seed and keep it as data, so server and clients agree without regenerating:
   ```js
   import { buildDungeon, compactPlan } from '../../dungeonkit/js/dungeon.js';
   const plan = buildDungeon(brief, purposes, WORLD_SEED);        // brief = dungeonkit/data/themes/ashfang-lair.json
   writeFile('data/dungeons/ashfang-lair.plan.json', JSON.stringify(compactPlan(plan)));
   ```
   (Or build at boot: it takes ~0.1–0.6 s in Node.)
2. **Make it a place** — in `js/world/dungeon/place.js` (or a sibling), when the spec has `"kit": "ashfang-lair"`, load the baked file, `expandPlan(json)`, and use `plan.grid` where it now uses `planDungeon(spec, seed)`:
   ```js
   const grid = expandPlan(json).grid;
   const state = featureState(grid, save.dungeons?.['ashfang-lair']);   // gates + secret doors, same helpers
   const walk = createWalk(grid, state);                                // the place's ground: settle / y / standAt
   const pather = createPather(walk);
   ```
   Region link: the world map's dungeon entrance points at `grid.entrances.find(e => e.id === 'main')` (`at`, `facing`), the exit at `grid.exits[0]`. Shift points by the region's origin as for the Catacombs.
3. **Spawn** from `plan.encounters` instead of `planEncounters`: one pack per entry, `home` = `[at[0], at[2]]`, members at `member.at` facing `member.facing`, `level` per member, `notice` as given; `kind: 'patrol'` walks `route`; `kind: 'ambush'` stays hidden until a hero is within `trigger` metres; `kind: 'boss'` is the encounter `objective.encounter.pack` points at. Monster ids come from the theme roster — add the missing ones to `data/monsters.json` first.
4. **Objectives** — award ids with the existing state helpers: a `lever` feature → `pullLever(grid, state, lever.id, walk)`; a `key` feature (gate `opens: 'key'`) → give the key item, then `walk.setOpen(gate.id, true)` and `state.open[gate.id] = true` when a hero with it touches the gate; a bar (`opens: 'bar'`) → same as a lever, only from the deep side; a `secret` → `openSecret(grid, state, id, walk)` when searched near `searchAt`. The boss objective completes on the boss's death; `entry-seal` shuts the arena door (set the door's tiles shut) until the fight ends or the party wipes.
5. **Loot and traps** — each `loot` entry is a chest-kind container rolled at its `tier` (hidden ones only after a search); `hazards` with a `trigger` become trap actors at `at` with footprint `size` turned by `facing`, drawn with their tell; pits are already non-walkable tiles (`CODE.CHASM`) — lava deals fire damage on the rim, water slows.
6. **Draw** — `dungeon-draw.js` draws a grid already; give it a kit branch that reads `plan.style` for looks, places `plan.assets` (House Kit parts from `dungeonkit/js/props.js`, Biome Kit `buildProps`, Tree Kit `makeTree`), bakes `plan.lights` into its existing per-vertex fire light, and leaves no ceiling over `shape: 'outdoor'` rooms (sun + sky instead). `dungeonkit/js/view3d.js` is a working reference for all of it.
7. **Test** — in Oathwild's suite: build the place, assert `validateDungeon(plan).ok`, every spawn `walk.fits(x, z, 0.7)`, a hero can `settle` from the entrance to the boss with levers pulled; then one browser look on desktop and phone before a live entrance.

## The painted look (K4, 2026-12-04)

| Piece | What it is |
|---|---|
| `data/paint-prompts.json`, `tools/paint-art.mjs` | The 18 + 7 material sheets painted by FLUX dev (text to image, US$0.025 a picture, logged in avatar-3d/fal/data/spend.json, tag dungeonkit-k4-paint, US$0.63 in all). Raws in `_raw/art/` (not committed). |
| `tools/finish-art.py` | Each sheet seamless (slow light flattened, edges blended), packed into `art/props-atlas.webp` (4 × 4 cells of 512 px, 32 px wrapped gutters) + `art/props-atlas.json`; `art/cave-mouth.png` for Oathwild's open world |
| `tools/blender/dk_props.py`, `tools/build-props.sh` | The pieces from code shapes (bevelled boxes, round-edged cylinders, lumpy stones), each part a closed shell sunk into what it sits on, UVs made per part (grain along the long side), a cell per part (TEXCOORD_1), painted shading baked into vertex colour (rays against the piece). Out: `models/props.glb` + `props.json`, `models/cave-mouth.glb`. Takes the machine-wide heavy-job lock. |
| `tests/qa-props.mjs` | Tabard's mesh rules per piece: 0 flat / stacked / sliver / degenerate / broken / flipped / repeated faces. (Tabard's relayout step is for projection-painted gear; these are painted by sheets, their UVs are clean at build.) |
| `js/art.js` | Loads the atlas + pieces; the shell material (House Kit tile shader, looks pointing into this atlas, baked light per vertex) and the piece material (instanced, baked light per instance); `PIECE_OF` maps the plan's kinds to pieces |
| `js/scene3d.js` | The one builder: a plan → per-level meshes (shell, roof when inside a game, instanced pieces, Biome Kit pieces, trees), the movers (portcullis, bar, slab, lever arm), the baked light |
| `js/monsters3d.js` | A monster id → Oathwild's model the way the game finds it (Model Library, fal body + recolour, critter); a named recolour variant (`model-library/data/recolours.json`, e.g. `frost-goblin`) works as an id too, and `make(id, { recolour })` takes a spec or a variant name |

Phone budget: one draw per piece kind per level (instancing), one shell material, the light baked (no per-light cost);
Oathwild compiles every new material behind its loading screen (`view.warm`, the shared shader warm-up).

## The review page

- **3D view** — the painted atlas on walls, floors, columns and door frames, the painted pieces (furniture, chests, mechanisms, trap tells — portcullises, bars and hidden slabs as their own moving pieces); Biome Kit rocks, bones, crystals and fungus (rough walls are lined with half-sunk rocks); Tree Kit trees outdoors; lava and water surfaces. Every light is baked into the stone per vertex with a tile line-of-sight test, and the nearest eight are real lights from a fixed pool. **Cutaway walls** stops walls and columns at 3.2 m (off = full height to the plan's ceiling), **Daylight** lifts the dark for inspection, **Whole floor** frames the chosen floor. Oathwild's own monster models stand where each pack waits (a ring only for an id with no model), orange zones traps, violet rings and lanes boss events, gold / red / violet rings levers, gates and secret doors, mint rings entrances and exits.
- **Plan** — room colours by purpose, walls, ramps hatched, pits coloured by fluid, gates red, secret doors violet, the main route dashed; legend chips toggle each layer and show counts. Drag to pan, wheel or pinch to zoom, tap a room.
- **Side panel** — totals, the difficulty curve along the main route, the eight checks, rooms by floor, the selected room (who lives there with roles and levels, loot tiers, traps with their tells, boss anchors, objectives, dressing tally), and **Walk the route** (Codex's guided session: objectives, gates, platforms, the boss duel).

## Files

| File | What it does |
|---|---|
| `js/plan.js` | The `dungeonkit/1` route graph: `buildSite` (outdoor briefs like Blackpine), `assertPlan`, `route`, `explore`. |
| `js/layout.js` | Brief + seed → tile grid (rooms, corridors, ramps, doors, gates, secret doors, loops, barred shortcut, cave / outdoor carving, pits, columns, levers / keys / bars, entrances, exits). |
| `js/dress.js` | The dressing pass (and `CATACOMBS_PURPOSES` for dressing Oathwild's own rooms). |
| `js/dungeon.js` | `buildDungeon`, `dressGrid`, `compactPlan`, `expandPlan`. |
| `js/validate.js` | `validateDungeon` / `assertDungeon`. |
| `js/grid.js` | Tile helpers shared by all of the above (seeded random, noise, pass map, flood, lanes, `rampY`). |
| `js/catacombs.js` | Oathwild's Catacombs as a kit plan: its own grid and encounters, the kit's dressing on top. |
| `js/props.js` | Furniture, loot, torches and mechanisms as House Kit parts. |
| `js/view3d.js`, `js/planview.js`, `js/page.js` | The review page. `js/view.js` + `js/session.js` are Codex's schematic route view and guided session (Blackpine). |
| `data/purposes.json` | Room purposes, the dressing catalog, loot, traps and light kinds. |
| `data/themes/*.json` | The three theme briefs. `data/bandit-camp.json` is Blackpine. |

## Tests

- `node --test dungeonkit/tests/` — 13 checks: every theme × 5 seeds builds, repeats exactly and passes every check; rooms populated (unique names, no two rooms dressed alike, roles, tiers, tells, ≈ a dozen props a room, a secret and a barred shortcut each); the lair's outdoor approach, cave, barred shortcut, lava arena and all seven event kinds; **Oathwild's `createWalk` consumes each grid** (fits, ramps, gates, props, walking to a door); the route session clears each theme on foot; the validator catches a dark room, a buried chest, a door to nowhere, a weak boss, a level dip and a jump-only boss; export round-trips; the dressed Catacombs keep the game's encounters; plus Codex's Blackpine / Catacombs route tests.
- `node dungeonkit/tests/qa-props.mjs` — every painted piece passes Tabard's mesh rules (0 faults on all 65). `node dungeonkit/tests/k4-shots.mjs` — the painted look and the monster models on desktop + phone, close-ups in `shots/k4/`, 0 errors.
- `npx playwright test dungeonkit/tests/review.spec.js` — every theme + the Catacombs on desktop (1366×860) and phone (390×844): builds, 8 checks pass, the boss room card, 3D and plan screenshots, no sideways scroll, zero errors; legend layers, floor picker, a tap on the plan, export; Blackpine walked end to end on a phone. Screenshots: `test-results/dungeonkit/`.

## Known

- (Fixed 2026-12-04, K1: Oathwild's `planDungeon` snaps entrances and exits with `walk.standAt` — the Catacombs pass at seed 1; the four missing monster ids are in `data/monsters.json`.)
- A brief room may carry its own boss `events` (the Glowroot troll's hollow is a plain cavern with an entry seal, adds, phase two and collapse).

## History

- **Round 1 (Codex, 2026-12-01)** — the shared `dungeonkit/1` route format, Blackpine Camp, the Catacombs adapter, the schematic reviewer with guided travel, lifts, a ferry and a turn-based duel.
- **Round 3 (Claude, 2026-12-04, K1 + K4)** — Oathwild's Glowroot Caverns from the kit; the painted atlas and pieces; Oathwild's monster models in the review; the shared scene builder.
- **Round 2 (Claude, 2026-12-01)** — tile-accurate themed layouts on Oathwild's grid, the dressing pass, the validator, three themes, the dressed Catacombs, the 3D and plan review page.
