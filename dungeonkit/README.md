# Dungeon Kit

**Status** — T4 (2026-12-15, tools overhaul): the 3D view **opens close on the entrance room** at a 3/4 angle (from behind the way in), torchlight a little brighter; on a phone the view comes before the form. S6 (2026-12-11): **fungus and crystals glow in the dark** (painted cavern colours, glowing gills and crystal cores, the baked fire on them — dungeon-side materials, the Biome Kit itself unchanged; Oathwild's Glowroot gets them through the shared builder); a **fourth theme, Hoarfrost Barrow** (dressed barrow halls over ice caves, ice-blue crystals, frost goblins, rime spirits and a troll chieftain); **free walk** on the review page (a Tabard traveller on Oathwild's walk grid, keys + mouse, touch stick, controller; levers, keys, bars and hidden doors work). Round 3 (2026-12-04, K1 + K4): **Oathwild's first kit dungeon is the Glowroot Caverns** (levels 5-7 there, its section in prototypes/oathwild/README.md), and the kit has a **painted look**: one painted material atlas (16 cells, FLUX dev on fal.ai, US$0.63) on the stone and on 60 chunky pieces built clean in Blender (furniture, chests by tier, loot, levers, bars, portcullises, hidden-door slabs, braziers, altars, sarcophagi, bookshelves, bones, every trap's tell, the Vale's cave mouth); the review page shows **Oathwild's own monster models** in place of floor rings; one shared builder (`js/scene3d.js`) draws the review page and the game. Round 2 (2026-12-01, Claude): a real dungeon-building kit. Three themed dungeons (The Sunken Keep, Glowroot Caverns, Ashfang's Lair) are laid out on a tile grid in exactly the shape Oathwild's walk grid reads, then dressed room by room: purpose, name, monster packs with roles and levels, patrols, ambushes, a boss with fight anchors, loot with tiers, traps with visible tells, pits, lights, 150–300 props, secrets and a barred shortcut. Oathwild's own Catacombs are dressed by the same pass. Eight checks run on every build. Blackpine Camp (Codex's outdoor route) still works as before.

**Play** — `http://localhost:8401/dungeonkit/` on this PC (`http://192.168.1.111:8401/dungeonkit/` on the LAN). Pick a dungeon and a seed, switch between **3D view** and **Plan**, tap a room (in either view or the Rooms list) to see what it holds. **Walk** (over the 3D view) puts you on foot — in the selected room, else at the entrance; a room tap while walking takes you there. Deep links: `?site=ashfang-lair&seed=7&view=plan&room=wyrm-bed`, `?site=hoarfrost-barrow&seed=3`.

**Next** — A second Oathwild kit dungeon (the Sunken Keep fits after the Catacombs: levels 7-9 once Oathwild's cap rises; the Hoarfrost Barrow suits a later snowy region at 6-10); a real-phone frame check inside the caverns (and while free walking); monsters that move in free walk (they stand in their idle poses today).

**Parked** — A layout editor, multiplayer sync, sky and space art sets, fights in free walk (it is a walk-through, not a game).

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
| `js/art.js` | Loads the atlas + pieces (and, since 2026-12-17, `loadPieceFile(url)`: another tool's pieces built the same way on THIS atlas — Wyrmroad's wyrm plates and bells, `prototypes/wyrmroad/tools/blender/wr_pieces.py`, which imports `dk_props.py`'s parts: its build runs only as a script); the shell material (House Kit tile shader, looks pointing into this atlas, baked light per vertex) and the piece material (instanced, baked light per instance); `PIECE_OF` maps the plan's kinds to pieces |
| `js/scene3d.js` | The one builder: a plan → per-level meshes (shell, roof when inside a game, instanced pieces, Biome Kit pieces, trees), the movers (portcullis, bar, slab, lever arm), the baked light |
| `js/monsters3d.js` | A monster id → Oathwild's model the way the game finds it (Model Library, fal body + recolour, critter); a named recolour variant (`model-library/data/recolours.json`, e.g. `frost-goblin`) works as an id too, and `make(id, { recolour })` takes a spec or a variant name |

Phone budget: one draw per piece kind per level (instancing), one shell material, the light baked (no per-light cost);
Oathwild compiles every new material behind its loading screen (`view.warm`, the shared shader warm-up).

## The review page

- **3D view** — the painted atlas on walls, floors, columns and door frames, the painted pieces (furniture, chests, mechanisms, trap tells — portcullises, bars and hidden slabs as their own moving pieces); Biome Kit rocks, bones, crystals and fungus (rough walls are lined with half-sunk rocks); Tree Kit trees outdoors; lava and water surfaces. Every light is baked into the stone per vertex with a tile line-of-sight test, and the nearest eight are real lights from a fixed pool. **Cutaway walls** stops walls and columns at 3.2 m (off = full height to the plan's ceiling), **Daylight** lifts the dark for inspection, **Whole floor** frames the chosen floor. Oathwild's own monster models stand where each pack waits (a ring only for an id with no model), orange zones traps, violet rings and lanes boss events, gold / red / violet rings levers, gates and secret doors, mint rings entrances and exits.
- **Plan** — room colours by purpose, walls, ramps hatched, pits coloured by fluid, gates red, secret doors violet, the main route dashed; legend chips toggle each layer and show counts. Drag to pan, wheel or pinch to zoom, tap a room.
- **Side panel** — totals, the difficulty curve along the main route, the eight checks, rooms by floor, the selected room (who lives there with roles and levels, loot tiers, traps with their tells, boss anchors, objectives, dressing tally), and **Walk the route** (Codex's guided session: objectives, gates, platforms, the boss duel).

## Fungus and crystals in the dark (S6, 2026-12-11)

The Biome Kit draws mushrooms and crystals for daylight; underground they read flat and pale. `js/glowpaint.js` repaints them **only in the dungeon** (the swap happens on the dungeon's own copy of each instanced mesh after `buildProps`; the Biome Kit's geometry, materials and other users are untouched):

| | What it does |
|---|---|
| Parts | Each corner of a piece is sorted once: crystal or its stone base (crystal colours are blue-heavy, the base near grey), stem, cap, gill / underside (anything glowing or facing down). |
| Painted colour | Every piece takes a cavern palette from its spot (`PALETTES`: dark → light → glow; dark colours stay colours — deep teal, violet, indigo, never black). Caps shade darker at the rim, stems from a slate foot to a pale top, crystals from a deep base to a bright tip; a fixed painted key light gives facets and caps a lit and a shaded side; the painted atlas lies over them as grain (crystal cell on crystals, rock on their base, a soft cell on fungus). |
| Glow | Gills and undersides glow in the piece's light colour (glowcaps' own glow parts the most), crystals glow from inside (brighter toward the tips, a slow pulse), a rim of light on every silhouette. |
| Baked light | The dungeon's fire baked per instance (as the painted pieces), shaped by the same painted form. |
| Per theme | `style.glow` in a brief overrides the palettes (`{ fungus, glowcap, crystal }`): the Hoarfrost Barrow's crystals are ice-blue. |
| Cost | Two materials (fungus, crystal) sharing ONE shader program; still one draw per kind × look; nothing per frame but the pulse uniform. |

Before / after: `shots/s6/before-*-glow-*.png` vs `after-*-glow-*.png` (Glowroot seed 4: the fungus grove, the crystal grotto, a corridor glowcap; desktop + phone).

## The fourth theme: Hoarfrost Barrow (S6)

`data/themes/hoarfrost-barrow.json` — a chieftains' mound under the snow. **The Mound Halls** (level 6): built rooms in dressed stone — the barrow door, a guardroom, the Cairn Hall (new purpose **barrow**: aisles of columns, sarcophagi, statues, urns), a crypt, an ossuary, a grave shrine, a storeroom; skeletons, barrow ghouls, crypt zombies, frost goblins grave-robbing, a Tomb Guard leading. **The Frozen Deep** (level 8): raw ice caves (new purpose **icefall**: great crystals, stalagmites, crystal light), a still lake, a goblin dig that holds the lever, a bat roost, a sealed barrow behind a secret door with the hoard; frost goblins, rime spirits, rime wolves, rime trolls, and the boss **Kalgrim of the Cold Cairn** (the `rime-king` variant, level 10) in the Crowned Cave with an entry seal, adds, a second phase and a collapse. Monster ids are Oathwild's own or named recolour variants (`model-library/data/recolours.json`; a test checks every theme's roster against both).

Style options added for it (any theme may use them): `caveWall`, `caveWallTint`, `caveFloor`, `caveFloorTint` (natural caves in a built dungeon wear rough rock while the halls keep dressed stone) and `glow` (above).

Dressing fix found by it: a chest, urn or hoard could wall off one placed before it (two sarcophagi and a column sealed a corner chest on the barrow's seed 1). Now a new container must be reachable from a door once it stands and must not cut off an older one (`dress.js`, sampled the way the validator samples). Over 30 seeds per theme the validator failures went from 5 to 1 (the remaining one is listed under Known); the three older themes' plans for the test seeds are unchanged.

## Free walk (S6)

**Walk** over the 3D view: a Tabard traveller (Planet Kit's `createHero`: the look made in the Tabard dressing room, else a Trailwarden explorer; a capsule stands in for the second it loads) walks the dungeon, carrying a lantern (one light, made once).

| | |
|---|---|
| Feet | Oathwild's own walk grid (`createWalk(plan.grid)` from `prototypes/oathwild/js/world/dungeon/walk.js`): walls, pits, columns, every solid prop, ramps (height from the grid), shut gates and hidden doors — exactly what a hero meets in the game. |
| Camera | Third person on a boom; Oathwild's `cameraBoom` shortens it before it would enter rock, a column or a shut gate and it eases back out (never pops); the body hides when the camera is squeezed against it. **View** (V / Y) switches to eye height. Walls go to full height and the floor rings hide while walking; every floor shows. |
| Use | E / A / the **Use** button: pull a lever (its gate rises), lift a bar from its side, take a key then unlock its door, search a hidden door. A line over the view says what Use does here (or why a gate is shut). |
| Keys + mouse | W A S D / arrows walk, Shift runs, drag the view to look (no pointer lock: it shows a browser banner), Esc stops. |
| Touch | The UI Kit stick (left) and Use / Run / View buttons (right); drag elsewhere on the view to look. |
| Controller | Left stick walks, right stick looks, X (or the left stick click) runs, A uses, Y switches the camera, B stops. When not walking, the controller moves through the page's buttons (UI Kit `createPadNav`). |
| Hint line | Under the view, in the words of the device in hand (keys / touch / controller). |

Files: `js/freewalk.js` (walker, camera, use), `js/walkinput.js` (keys, mouse, touch, pad), `js/view3d.js` `startWalk / stopWalk / walking / walker / walkTo / walkInput`.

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
| `js/glowpaint.js` | S6: fungus and crystals repainted for the dark (palettes, glow, baked light). |
| `js/freewalk.js`, `js/walkinput.js` | S6: free walk on the review page and its controls. |
| `js/view3d.js`, `js/planview.js`, `js/page.js` | The review page. `js/view.js` + `js/session.js` are Codex's schematic route view and guided session (Blackpine). |
| `data/purposes.json` | Room purposes, the dressing catalog, loot, traps and light kinds. |
| `data/themes/*.json` | The four theme briefs (Sunken Keep, Glowroot Caverns, Ashfang's Lair, Hoarfrost Barrow). `data/bandit-camp.json` is Blackpine. |

## Tests

- `node --test "dungeonkit/tests/*.test.mjs"` — 15 checks (S6: the fourth theme in every theme test, the barrow's own check, every roster id against Oathwild's monsters + recolour variants): every theme × 5 seeds builds, repeats exactly and passes every check; rooms populated (unique names, no two rooms dressed alike, roles, tiers, tells, ≈ a dozen props a room, a secret and a barred shortcut each); the lair's outdoor approach, cave, barred shortcut, lava arena and all seven event kinds; **Oathwild's `createWalk` consumes each grid** (fits, ramps, gates, props, walking to a door); the route session clears each theme on foot; the validator catches a dark room, a buried chest, a door to nowhere, a weak boss, a level dip and a jump-only boss; export round-trips; the dressed Catacombs keep the game's encounters; plus Codex's Blackpine / Catacombs route tests.
- `node dungeonkit/tests/qa-props.mjs` — every painted piece passes Tabard's mesh rules (0 faults on all 65). `node dungeonkit/tests/k4-shots.mjs` — the painted look and the monster models on desktop + phone, close-ups in `shots/k4/`, 0 errors.
- `node dungeonkit/tests/s6-shots.mjs [--part glow,theme,walk] [--tag before|after]` — S6 in a browser, desktop + phone: the glow close-ups, the barrow (8 checks, 3D + plan), free walk (moves with keys / the touch stick, stays on the grid, camera clear after walking into a wall, the lever opens its gate, leaving), frame times, no sideways scroll, 0 errors. Pictures + `report-<tag>.json` in `shots/s6/`.
- `npx playwright test dungeonkit/tests/review.spec.js` — every theme + the Catacombs on desktop (1366×860) and phone (390×844): builds, 8 checks pass, the boss room card, 3D and plan screenshots, no sideways scroll, zero errors; legend layers, floor picker, a tap on the plan, export; Blackpine walked end to end on a phone. Screenshots: `test-results/dungeonkit/`.

## Known

- (Fixed 2026-12-04, K1: Oathwild's `planDungeon` snaps entrances and exits with `walk.standAt` — the Catacombs pass at seed 1; the four missing monster ids are in `data/monsters.json`.)
- Ashfang's Lair seed 10 (not a test seed) fails the anchors check: a boss-room chest sits in a pocket that the dressing pass counts as reachable and the validator does not; the two disagree somewhere other than the containers' own footprints (not found in S6).
- A brief room may carry its own boss `events` (the Glowroot troll's hollow is a plain cavern with an entry seal, adds, phase two and collapse).

## History

- **2026-12-28 (Far Wilds C4)** — the Biome Kit's rocks, scree, bones, skulls and broken columns in a dungeon take the baked fire per instance (`glowpaint.js bakeStone`: a dungeon-side copy of each Biome Kit material with the fire as an emissive term, the brightest of the piece's middle and four spots round it — a rock half sunk in a rough wall has its middle in the rock); they stood dark and flat beside the painted stone. Trap tells carry a little light of their own (`scene3d.js TELL_GLOW`, `instancePieces` item `glow`: the fire jet's embers): in an unlit corridor the fire jet's tell read as a black, unpainted lump. The kit's themes look the same otherwise.

- **2026-12-28 (Far Wilds C1)** — Far Wilds remakes three kit themes as data for its outer rings (the Salt Tomb from the Hoarfrost Barrow, the Fire Deep from Ashfang's Lair, the Gloom Hollows from the Glowroot Caverns): the brief's style colours merged, every monster id swapped for recolour variants, names changed (prototypes/farwilds/data/dungeons.json `themes`, `js/rules/dungeons.js` briefOf); every one passes the kit's checks. The kit is unchanged.

- **2026-12-28 (Far Wilds F3)** — Far Wilds builds its dungeons per ring from four themes (Sunken Keep, Glowroot Caverns, Ashfang's Lair, Hoarfrost Barrow), the way Oathwild's Glowroot does: `buildDungeon` + `validateDungeon` (a failing seed is passed over), Oathwild's `buildKitDungeon` walk grid, `buildDungeonScene(plan, { roof: true })` drawn in the game's own scene with a light pool, the movers for levers / keys / bars / hidden walls, traps from `plan.hazards`, chests from `plan.loot` (prototypes/farwilds/js/client/dungeon.js). The kit is unchanged.

- **2026-12-17 (Wyrmroad R6b)** — `loadPieceFile(url)` in `js/art.js` (more painted pieces on the kit's atlas from another tool) and `dk_props.py` importable (its build behind `if __name__ == '__main__'`): Wyrmroad builds its dorsal plates and bells with the kit's parts, cells and baked shading. The kit's own pieces are unchanged (`qa-props` 65/65).

- **2026-12-16 (tools overhaul F3, phone frame check — an emulation: phone-sized view, Chrome CPU 4× slower, desktop GPU)** — on Low (phones) no MSAA, a 4-light pool (was 8), and monsters more than 40 m from where you look stand still: their bones are neither posed nor re-sent to the GPU (three re-uploads every skinned mesh's bone texture each render; 53 monsters were most of the frame). Median frame 35.9 → 19.4 ms, 90th percentile 77 → 34 ms.

- **T4 (tools overhaul, 2026-12-15)** — `view3d.frameStart()` frames the main entrance's room for the view's shape (camera beyond the entrance, looking across the room to its door) instead of `frameAll` on every floor; torch mode hemi 1.6 → 2.2, exposure 1.1 → 1.22, bake 1.5 → 1.6; under 900 px the page is one column: 3D view, then the form, then the cards (`style.css`). Phone-size frame (uncapped median): 7.7 → 6.8 ms.
- **S6 (Claude helper, 2026-12-11)** — fungus and crystals painted for the dark; the Hoarfrost Barrow; free walk; containers can't wall each other off.

- **Round 1 (Codex, 2026-12-01)** — the shared `dungeonkit/1` route format, Blackpine Camp, the Catacombs adapter, the schematic reviewer with guided travel, lifts, a ferry and a turn-based duel.
- **Round 3 (Claude, 2026-12-04, K1 + K4)** — Oathwild's Glowroot Caverns from the kit; the painted atlas and pieces; Oathwild's monster models in the review; the shared scene builder.
- **Round 2 (Claude, 2026-12-01)** — tile-accurate themed layouts on Oathwild's grid, the dressing pass, the validator, three themes, the dressed Catacombs, the 3D and plan review page.

- **Tools overhaul T2 (2026-12-15)** — the shared tool header's Share, Picture, What's new (`data/changelog.json`), Report a bug (slug `tools`); the page's own `createPadNav` call is replaced by the header's (whole page, header included), which waits while walking (`padBusy`).
