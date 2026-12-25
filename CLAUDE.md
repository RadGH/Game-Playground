# Playground — experiments for future games

Reusable **experiments** (libraries, top-level folders; the home page groups them and keeps replaced ones in an **Archive** section — `data/experiments.json`: status `deprecated` + a `deprecated` note moves a card there. Improve an existing kit before starting a new one), **prototypes** (games, under `prototypes/`) and a shared **library** of blueprints (`library/`). Owner: Radley Sustaire (independent). Sandbox: auto-commit freely.

**This file is a short index on purpose.** Each folder's own `README.md` holds its details and its history — read it before touching that folder, and write new notes THERE, never here. Add one line to the tables below when a folder is new; nothing more.

**Codex handoff.** At session start, read [codex-recommendations.md](codex-recommendations.md) for the actionable kit backlog and [Dungeon Kit](dungeonkit/README.md) before extending the kit. Round 2 (2026-12-01, Claude): tile-accurate layouts in Oathwild walk-grid shape, 32 dressed room purposes with encounters/loot/traps/lights, three new themes (Sunken Keep, Glowroot Caverns, Ashfang's Lair) plus Catacombs and Blackpine, reachability and difficulty checks, 3D + plan review page. Round 3 (2026-12-04, K1 + K4): Oathwild's Glowroot Caverns built from it; the painted atlas + 65 painted pieces (Blender) + Oathwild's monster models in the review; one shared scene builder (js/scene3d.js). S6 (2026-12-11): fungus + crystals painted to glow in the dark (js/glowpaint.js), a fourth theme (Hoarfrost Barrow), free walk on the review page (Tabard traveller on Oathwild's walk grid; keys, touch, controller). Next: a second Oathwild kit dungeon (the Sunken Keep fits after the Catacombs). The README gives the review route, test results, and next integration step. Update this status and the README after each round.

## Do not stop while work is queued

When work is laid out (rounds, milestones, a feedback list), finish ALL of it before stopping. Do not stop for feedback unless the user asked for it; do not stop after one milestone while others are pending — use agents, `/loop`, or scheduled tasks to keep going. Anything put on hold is written down in the game's docs and brought up when the rest is done. (2026-09-17: an agent stopped after round 6 overnight with 3 rounds still pending; the user lost 12 hours.)

## Every game (also in `~/claude/CLAUDE.md`)

- Read `~/claude/docs/game-standards.md` and `~/claude/docs/lessons-from-games.md` before building or changing a game.
- **Every publish runs `tools/prepublish-check.sh <game>`**: game-lint, every module connected (`tools/game-reach.mjs`), and — only when asked with `WALK=1` (planned screens) or `WALK=all` — a walk of the screens on desktop + phone (`tools/walk-screens.mjs` + the game's `tests/walk.mjs`). **Speed over polish (owner 2026-11-30: "I don't mind a couple UI bugs getting through if it saves hours of dev time"):** the walk is off by default; use it only for a brand-new or rebuilt screen. Don't write a Playwright screenshot script per feature or chase test-page flakiness — one quick look in the browser for a new screen is enough; the unit tests + lint gate the publish. A failing game is not published. **No sweep of every game (owner 2026-11-11):** each game has a "QA pass pending" note at the top of its README — when you next work on that game, do its pass first, then add it to `tools/qa-passed.json` (`tests/game-quality.test.js` checks only those).
- **README status block**: every game README opens with **Status / Play / Next / Parked** lines — update them at the end of every round.
- **game-lint runs by itself**: a hook (`tools/hooks/game-lint-hook.mjs`, wired in `~/.claude/settings.json`) lints every game file you edit when you finish a turn and sends you back once to fix problems. You can still run `node tools/game-lint.mjs prototypes/<game>` by hand. Mark a true exception with `// lint-ok: <why>`.
- **Town pieces go in the House Kit (owner 2026-11-29):** unless the request names something very specific to one game, a building, town or street change is made in `housekit/` as a documented, reusable piece (data + the kit's door), never as a game-side customisation. That includes signage, fences, gates, sheds, wells, lamps, market stalls and landmarks. Allowed exception: decoration special to one region that doesn't belong to its town's style (e.g. a cursed shrine, ruins). Same idea for trees → `treekit/`.
- **What's new** (`shared/whats-new.js`, the game's `data/changelog.json`): append a player-language entry at every publish. **Credits** (`shared/credits.js`, `shared/credits.json`): add a row when a game starts using someone else's work.
- **fal.ai is for CHARACTERS only (owner 2026-11-30)** — people, monsters, animals, mounts and their weapons. No fal.ai scenery, props or buildings: those come from the kits or code. The fal scenery set is deprecated except chests, loot bag, stolen goods and the respawn shrine (see `~/claude/docs/model-catalogue.md`).
- **No third-party IP in player-facing text or data** — invent original names; other games may be named only in chat and Claude docs. Banned names are listed in `docs/banned-names.md`. Never use "muster"; stop reaching for "ember" and "veil".
- Experiments (libraries) aim for wide option coverage; games aim for finished, designed screens (no MVP menus).

## Layout and conventions

- `<experiment>/` — kebab-case folder, `index.html` entry, thorough `README.md`, tests. Stable APIs.
- `prototypes/<name>/` — a game: `index.html`, `README.md` (what it tests, history), `js/`, `data/`, `tests/`. Many have `docs/PLAN.md` with owner rulings in §0 — read that first.
- `shared/` — helpers every page imports (format, dialog, tooltip, store, voices, accounts…). **`shared/README.md` lists them**; use them instead of writing a new copy.
- **No build step**: plain HTML, standalone `.css`, ES modules. Third-party code vendored under `vendor/` (licences in `vendor/README.md`).
- **Data first**: anything reusable goes in JSON or a plain data module, apart from UI code.
- **Adding an experiment**: one row in `data/experiments.json` (`tests/experiments.test.js` checks it), one line in the table below, one line in `~/claude/docs/playground.md`, the folder in `ALLOW` in `prototypes/thousandvale/server/static.js` (`tests/H/public-lists.test.js` checks it), and the README.
- **Tests**: `npm test` (Playwright, serial — never run two suites at once) and `npm run test:unit` (node). Screenshots land in `test-results/`.
- Building a game from the parts: `GAME-GUIDE.md`. Shared character JSON: `shared/character-schema.md`. Research before building: `docs/research-*.md`.

## Servers and publishing (full note: `tools/README-servers.md`)

- Start both with `tools/serve-both.sh`. **8400 = STABLE** (worktree `~/claude/playground-stable`, `stable` branch) — the URL to give the user. **8401 = DEV** (this working tree, often broken mid-edit). https for gamepads: 8442 stable, 8441 dev. Give the URLs serve-both.sh prints: on the Windows PC (where the owner works since 2026-11-30) `http://localhost:8400/` works, the LAN IP is for phones; on the old VM it was always the LAN IP. They start at logon (`D:\playground\start-play2.cmd`). Do not use `./serve.sh --bg`.
- **Game servers (own Node server per game) are OFF by default** — start with `tools/game-servers.sh start <unit>` when working on that game; an hourly timer stops them after 24 h; `keep` only when the owner asks; `status` lists them. 8400/8401 stay up.
- **Going live, one command: `tools/go-live.sh <game…>`** (all the steps below + the RGS commit; `--check` only checks the games.json entry, picture and What's new). On the Windows PC run it in Git Bash: `cd /d/playground/playground && tools/go-live.sh <game>`. It is fast on purpose (owner 2026-11-30): it syntax-checks only changed JS, runs only the test folders that changed (`tools/unit-scope.mjs`; abandoned games in `tools/test-skip.json` never run), checks a server game's imports against its droplet release list (`tools/server-imports.mjs`), and ends with a live HTTP check + step timings.
- Promote by hand: commit → `tools/publish-stable.sh` (refuses unparseable JS or red unit tests) → `tools/publish-pages.sh` (GitHub Pages, https://radgh.github.io/Game-Playground/ — never use a path starting with `/`) → for games.radgh.com, `cd ~/claude/rads-game-server && tools/deploy.sh update playground` (stamps every changed game) (`~/claude/docs/rgs.md`). Games with their own server (Thousandvale, Tumblefair, Knockabout, Roverlands, Oddhaven, Rogueloot) have their own publish script — see their README.

## Experiments

| Folder | What it is |
|---|---|
| `icons/` | SVG spell icons for all Thousandvale classes + game icons (buttons, materials, potions…) |
| `iconkit/` | Icon Kit: layered spell icons (frame + tinted plate + glyph + glow, circle/square) + review of every game icon |
| `voice-lab/` | Character voices: our formant synth (`FORMANT.md`), espeak, babble, Piper, Web Speech; presets, effects |
| `lingo/` | Text language: templates, lexicon, traits, memory (`MEMORY.md`), scene awareness, relationships (`RELATIONS.md`) |
| `avatar-2d/` | DEPRECATED (owner 2026-11-30) — SVG paper-doll builder; `js/parts/chibi2-parts.js` still registers every Chibi 2 part id (Chibi 2.6 uses it) |
| `avatar-3d/` | Three.js characters (Chibi 2.6 — read `CHIBI2.md`). Its creatures, mounts, vehicles and old spell-effects pages are DEPRECATED (owner 2026-11-30) |
| `avatar-3d/chibi3`, `chibi4/`, `kestrel/` | DEPRECATED (owner 2026-11-30: only Chibi 2.6 and Tabard are maintained) — character-system trials — `CHIBI3.md`, `chibi4/README.md`, `kestrel/README.md`. Kestrel's Meshy male/female are NOT for games (owner 2026-11-11) |
| `avatar-3d/tabard/` | Tabard: low-poly painted characters, armour swappable per slot (painted boxes + swap-in pieces + props); free path |
| `avatar-3d/spellkit/` | Spell Lab: layered, painted spell visuals (wind-up hands, ground indicators, missiles, impacts, lingering ground spells, auras) from JSON; Codex-painted textures; pooled, budgeted |
| `avatar-3d/pixelsplat/` | Pixel Splats: a model as square splats carrying material, lit live on a fixed pixel grid (from a Reddit post); vs baked splats / pixel filter / smooth |
| `splat-town/` | Splat Town: a walkable isometric town (House Kit, Tree Kit, Tabard villagers) drawn entirely in Pixel Splats — skinned splats, sun shadows, live light; temporary experiment |
| `biome-styles/` | Biome Styles (2026-11-30): one Biome Kit place drawn 8 ways, switchable live — cel/toon, ink & wash, watercolour, low-poly flat, pixel art (palettes, steady pixels), retro PS1, storybook, moonlit ink |
| `avatar-3d/fal/` | Paid fal.ai test (2026-11-22): Rodin bodies + Meshy rig moved onto the free animation skeleton, Trellis-2 armour/weapon sets fitted and swappable; costs in `data/spend.json` |
| `namegen/` | Name Forge: per-race languages and names for people, places, artifacts |
| `items/` | Item Vault: tagged item catalog, materials, loot roller |
| `library/` | Blueprint library (characters, npcs, items, parties, enemies) + sync to Claude |
| `conversations/` | Structured conversations on top of Lingo + memory |
| `sfx/` | Sound Lab: 164 sound ids, CC0 recordings + synth, loudness normalising |
| `meters/` | Damage meter (records every hit, drill-down UI) |
| `worldgen/` | World Forge: procedural world maps, regions, roads, weather |
| `assets/` | Shared art: scenery backdrops, map icons, fx sprites |
| `universe/` | Star Forge: galaxy, star systems, planets, moons, surface maps |
| `proctown/` | Procedural towns (streets from cuts, cultures, building kit, prop kit) |
| `highdef-3d/` | High-detail outdoor world in plain three.js (lighting, grass, post effects) |
| `armory/` | Review page for every wearable/holdable Chibi 2 model |
| `model-library/` | Meshy-made rigged + animated enemy models (goblins, skeletons, orc, ogre, bandits…) with their Codex sheets and prompts — **no game uses them yet: remind the owner when Thousandvale or Rogueloot is worked on; he decides** |
| `combined/` | Two full characters talking in one 3D scene |
| `mechkit/` | Overdrive Frame's mech parts (4 makers, 116 parts with stats), layered baked sprites + paint masks, dress-up page |
| `citykit/` | Arcline's procedural iso city: three.js models baked to 2D day + night pictures; review page for buildings, walls, turrets, creatures, vehicles |
| `worldbuild/` | World Build: a brief → shape → regions → places → roads → detail → checks pipeline for big worlds (Oathwild 4 × 4 km sample with the hand map pinned), stage pictures, a streamed 3D fly view, `tools/build.mjs` |
| `housekit/` | House Kit: modular town houses (Kenney walls + Codex-painted atlas, decorations, landmarks), streets with front yards, market squares, town walls / keeps / castles (`js/castle.js`) — Oathwild imports it; review page |
| `treekit/` | Tree Kit: Oathwild's trees from parts (species.json: trunk, roots, branches, leaf clumps, bark, wind), the ONE wind shader, live editing with Claude (`tools/live.mjs` 8670 + `tools/tree-edit.mjs`) — Oathwild imports it |
| `biomekit/` | Biome Kit (2026-11-30): 46 biomes (Tree Kit + merged from World Forge / World Build / Oathwild / Star Forge + fantasy), 62 rock / plant / ruin / ground props built on highdef-3d's rock kit, `planBiome` / `planRegion` / `pickBiome` for the coming world generator |
| `netkit/` | Net Kit (2026-11-30): the road + river layer for the coming map generator — rivers downhill, 4 road tiers, towns/castles/moats from the House Kit, every crossing resolved (9 new House Kit bridge kinds: covered, trestle, footbridge, stepping stones, ford, viaduct, humpback, drawbridge, culvert) and gates at walls; `planNetwork()` |
| `faunakit/` | Fauna Kit (2026-11-30): where creatures live now — 60 animals × 46 biomes matrix, 12 birds (57 looks, flocks, perching), 22 small animals, a four-leg gait system (walk/trot/pace/canter/gallop, planted feet) that fixes the fal beasts' bounding run; camel test (ours / fal.ai / CC0); costed fal list |
| `uikit/` | UI Kit (2026-12-04, K3): the shared menus and controls — controller/keyboard menu navigation, touch stick + buttons, key bindings + Controls screen, Report a bug, windows (keep scroll, full screen on phones, tap guard), toasts, the in-game questions; looks from data themes or the game's own classes. Oathwild + Wyrmroad run on it; README lists the steps for the rest |
| `crowdkit/` | Crowd Kit (2026-11-30): `shared/crowd.js` — nobody walks through anybody, herds/packs, proactive companion formations (in front by default), boids for birds; used by the Fauna Kit, Biome Styles, Oathwild, Wyrmroad |
| `schedulekit/` | Schedule Kit (2026-12-04, K5): `shared/schedule.js` + `schedule-data.js` — townsfolk's whole days on any House Kit town (jobs + shifts from lots, homes, weekday / weather / season days, routes, Crowd Kit near you, time-sliced far away; same seed = same place everywhere); review page with a time slider; used by Splat Town and Oathwild |
| `dungeonkit/` | Dungeon Kit with seeded layouts, gates, objectives, lifts and platforms. Tile-accurate dressed dungeons (Sunken Keep, Glowroot Caverns, Ashfang's Lair, Hoarfrost Barrow, Catacombs, Blackpine) in 3D and plan view, with a free walk on foot. |
| `vehiclekit/` | Vehicle Kit (2026-12-02, Larkfield round 3): era vehicles built in code on one painted atlas (bicycle, hatchback, pickup, jeep, box truck, tractor open / cab, two trailers, 8 tractor attachments), paint swaps + mud, seat / hitch / mount / pet / crate sockets, review page |
| `waterkit/` | Water Kit (2026-12-04, K9): lakes, ponds, flowing rivers, seas, puddles; 21 styles (Biome Kit river styles + its own) by biome; depth colour, foam, flow, rain rings, fake sky reflection; height / depth / wade / swim queries, splashes, floating things; Low/Medium/High; used by the Biome Kit rivers and Oathwild |
| `realmkit/` | Realm Kit (2026-12-09): huge generated flat worlds seen to the horizon — 32 km realms (16–64 km) of provinces (alpine ranges, escarpment-bound plateaus, red canyons, dune seas with oases + salt flats, savanna domes, karst jungle, volcanoes, marsh, taiga, lowlands) with ranges + passes between; rivers by style (meanders, braided, canyons, waterfalls, washes); CDLOD ground in workers, Water Kit near water, Tree Kit trees near + baked cards far; god / map / walk (Tabard) views; registries for provinces, biomes, relief |
| `drivekit/` | Drive Kit (2026-12-10): vehicles on Jolt Physics (vendor/jolt) — the jeep and a six-wheel all-terrain rover (Vehicle Kit), real suspension / tyre curves / engine / gearbox / differentials, four seats with Tabard riders (get in, swap, get out), chase + hood cameras, keys / controller / touch, a Tuning panel of Jolt's own settings; test track review page + Realm Kit's Drive button; host plugs in a ground source (heightfield patch with a local origin) and a Tree Kit-shaped tree source |
| `buildkit/` | Build Kit (2026-12-11, H2 for Farhaul): 4 m snap pieces (foundations to the ground, floors, walls, ramp, stairs, roofs, yard pieces) in timber / stone / alloy on one code-made atlas; ghost with cost + reason, support rule, compact rows, instanced drawing, walker + Drive Kit colliders, far outline; sandbox on a pad or a Realm Kit hillside |
| `transitkit/` | Transit Kit (2026-12-22, for Railbloom): curved track (arc + straight, Dubins joins — never a square turn), one height profile → ground / cutting / embankment / bridge (piers, truss over wide water) / tunnel (portals under enough rock), tile rasterising, price split, a track graph (joins, switches, stations, JSON), lines (loop or out and back) and trains that run them (curve speed limits, dwell, spacing, wagons on their bogies); textured track / bridge / portal / train / station meshes; pure parts run in node and workers; review page on a demo valley |
| `planetkit/` | Planet Kit (2026-12-08, M7: far trees baked from the real Tree Kit trees, one tier per tree; the Water Kit near + far; a generated world plan — plates, ranges with passes, plateaus / canyons / badlands / fjords / volcanoes, named landmarks, roads routed by grade; plan.html per seed) — M6: painterly sunsets/nights, town lights, gangway step-out, walking on Ossel; M5: rooms to fly, land and walk together (local room server 8700/8701, code/link/QR), the cruise drive to the moon; M4: on foot as a Tabard traveller on exactly the drawn ground (bridges, wading, swimming, townsfolk); Tellmor (600 km) + moon Ossel, seamless from 2 m to orbit; a painted skyship (arcade air → real orbits, moon landing, floats on the Water Kit sea); a planet pass of rivers / towns / roads carved into the ground, Net Kit bridges where roads cross rivers; Biome Kit + Tree Kit forests near, crowns and canopy clumps out to ~20 km, painted canopy from orbit; House Kit towns + castles near, blocks mid, night lights from orbit; Schedule Kit townsfolk; PLAN.md M4–M6 |

## Prototypes (games)

| Folder | What it is | Status |
|---|---|---|
| `prototypes/emberveil/` | Emberveil 2: auto-battle party RPG rebuild | done |
| `prototypes/frontier-foundry/` | 4X + RTS automation across planets | done |
| `prototypes/farhold/` | Third-person RPG on a whole planet (also `RPG.md`, `BUILD-MODE.md`, `CLASSES.md`) | abandoned (owner 2026-11-30) |
| `prototypes/lodestar/` | Pixel-physics commander RTS from a bunker | building |
| `prototypes/oddhaven/` | Modern life sim with fantasy races; jump into anyone | building |
| `prototypes/kindlewild/` | Pixel god-game sandbox | live |
| `prototypes/stoneward/` | Planet-wrapping medieval pixel city sim | live |
| `prototypes/voidwright/` | 2D block-built space game | live |
| `prototypes/hullforge/` | 3D block-built space game (auto corners, animated turrets, 6-direction flight); desktop only | new |
| `prototypes/spirehold/` | Semi-idle city defence | playable |
| `prototypes/arcline/` | SimCity 4-style iso cyber city builder + wall/turret defence (plan in docs/PLAN.md) | planning — round 0 = `citykit/` |
| `prototypes/overdrive-frame/` | Iso co-op mech action in a neon city; fully prerendered (City Kit + Mech Kit); co-op room server 8620/8621 | live, round 4 |
| `prototypes/grimring/` | Arena with the Model Library Meshy fighters (1-2 foes at a time) | live |
| `prototypes/wyrmroad/` | Side-scrolling 3D beat 'em up, Tabard heroes (Round 3: four buttons, squads, choices, kit streets), story + gear, co-op 1–4 local/online, own server 8640/8641 | live |
| `prototypes/oathwild/` | Third-person co-op open-world RPG, own server 8660/8661; tools: `editor/` (map editor), with `housekit/`, `treekit/`, `worldbuild/` (README "Tools") | live |
| `prototypes/larkfield/` | Farming life-sim in one valley, Tabard people in the Biome Styles pixel-art look, 1–4 co-op later (plan in docs/PLAN.md) | round 0 (scaffold + contracts) |
| `prototypes/fellhost/` | Open-world army game: hundreds of Tabard soldiers in three render tiers (full / baked VAT instanced / cards), Oathwild hero + chain lightning, dragons (plan in docs/PLAN.md) | M0 army tech |
| `prototypes/farhaul/` | Near-future frontier hauling game on Realm Kit + Drive Kit (design `docs/haulroad.md`, plan `agent/haulroad-checklist.md`): on foot chopping / mining into a 20-slot bag, the sim in a worker (same rules as the co-op server later), saves in IndexedDB + export / import; bases, roads, vehicles (buy / build at a pad, Drive Kit physics, repair, recall, recover); towns, routes and co-op (ports 8720-8723) to come | H13 (the map: layers with filter chips + counts, pin cards, your own pins, Go home in the map; browser-checked; H13 not published) |
| `prototypes/deepmark/` | Top-down action RPG that plays like Oathwild (imports its rules + render modules), generated Dungeon Kit dungeons, slots by level, tiered affixes, ranked skills + +skills, Tabard portraits, co-op 1-4 on its own room server 8710/8711 (plan in docs/PLAN.md) | live, round D16 (boss-gate levers work, fairer first cellar + first boss, phone act-1 run) |
| `prototypes/crownmarch/` | Co-op strategy game: an empire (20 ages, roads, walls, gates, towers on a grid, Fellhost-tier armies) or a hero (levels, weapon skills, forging, quests) on one big map against the Black Keep; long saved sessions with rejoin, own room server 8730–8733 (plan in docs/PLAN.md) | live, R12 — PAUSED 2026-12-23 (owner) |
| `prototypes/railbloom/` | City builder across a region (no combat): land tiles, towns, curved rails (Transit Kit) with auto bridges/tunnels, Reach from linked towns, four ages to a neon future (City Kit Ages), advisors, Citywire feed, drive missions; sim in a worker, same sim on a room server 8750–8753 (plan in docs/PLAN.md) | live (12-22) |
| `prototypes/phaseglass/` | Abstract single-player puzzle experience, iPhone first: drag lights so their ripples add up on buds and cancel on hollows (wave interference drawn full screen by one shader; trails, bloom; sound generated with Tone.js); 8 levels of chapter 1, 28 planned (research + plan in docs/BRAINSTORM.md, docs/PLAN.md) | live (12-24), R4 complete: chapters 1-5 (36 levels), ending, Open Water sandbox, colour-blind shapes |
| `prototypes/chimneylight/` | Pixel-art Christmas arcade game, iPhone first, single player: the sleigh flies over six snowy villages, drag to choose its height, tap a gift (red / green / gold) so it arcs down a chimney and the house lights up; pines, owls, bakery smoke, gusts, a spire; bells, streaks, stars and a best score per village; ends at midnight under the town clock. All art painted in code on a low-resolution canvas, chiptune carols from a Web Audio synth (plan in docs/PLAN.md) | live (12-24), R0 |
| `prototypes/girderfall/` | 3D demolition game with real physics (three.js + Jolt in a worker), phone first: buildings from data (steel frames, concrete, brick, wood, glass) joined by joints that break by their real load; steel yields, bends for good and tears; glass shatters from where it is hit; rubble wrecks what it lands on. Charges, cutter charges, a big blast, a wrecking-ball crane, ropes and winches; ten jobs with stars for money left, a sandbox, a slow-motion replay; every texture and sound made in code (research + plan in docs/BRAINSTORM.md, docs/PLAN.md) | live, R1 (12-25): 45 jobs in 7 chapters, 50-storey glass skyscrapers, 5 drivable machines, aimed wrecking ball, quick replays |
| `prototypes/cairnhollow/` | Fantasy settlement builder in the colony-sim style, phone first (dwarves in R0; elves + humans in R1): a 40 × 40 valley 10 levels deep seen one level at a time (cut away above), dig into the mountain, paint 14 kinds of rooms that builders furnish (Dungeon Kit pieces), cellular water + lava (lava + water → obsidian), short fire; generated Tabard people (dwarf proportions, Name Forge names, social stats → Lingo traits) with needs, thoughts with numbers, wants, friendships, love, quarrels; travellers rent inn rooms, migrants each season, enlist or hire a squad, goblin raiders + deep lurkers (Model Library), story cards; sim in a worker (plan in docs/PLAN.md) | R0 (12-25) |
| `prototypes/tinyrts/` | Symlink to its own repo `~/claude/tinyrts` — commit THERE; keep its `master` green (stable serves it) | playable |
| `prototypes/lanternfall/` | Side-scrolling pixel action RPG (`docs/HANDOFF.md` = remaining work) | playable |
| `prototypes/bannerline/` | Lockstep RTS of game modes (lane wars, hunters vs farmers) | abandoned (owner 2026-11-30) |
| `prototypes/thousandvale/` | Online RPG server (Node + WebSockets + Postgres), 8490/8491 | on hold — read `docs/ON-HOLD.md` |
| `prototypes/knockabout/` | Floppy physics brawler, own server 8470-8473 | live |
| `prototypes/rogueloot/` | Co-op action RPG, own server 8580-8583 | on hold |
| `prototypes/roverlands/` | Co-op vehicle game, own server 8550-8553 | on hold |
| `prototypes/tumblefair/` | Phone party game, own server 8480/8483 (`docs/MINIGAMES.md`) | live |
