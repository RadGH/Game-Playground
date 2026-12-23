# Crownmarch (working name)

**Status:** R12 (2026-12-23, the last round before the pause; not published) — balance, bots, a phone pass and polish on top
of R10's long sessions (R12 needs the room server redeployed: the bot players changed in `js/sim/bot.js` / `server/room.js`;
protocol 7, save format 8 unchanged). **Sound** at last (the Sound Lab: world sounds only, Settings → Sound). **Bot players
defend like players** (towers before the raids and up their lines, walls and gates by tier, repairs, an army that grows,
rebel camps burnt, the Black Obelisk broken, another player's hero paid): at Normal with 8 seats every bot town stands at
40 min and 22 of 24 at 50 (were 12 of 16), about half still fall to the great armies by 60. **The first hero levels come
quicker** (level 2 needs 160 experience, was 348; a bot hero paid by a bot empire reaches it at 1.7 min; the R10 bots, unpaid, took 12–14). A pacing report against the map's own clock in
`docs/feel-log.md`. Looks: a glowing Black Obelisk, houses that vary, huts with yards, no grass through camps, lower grass,
the side's colour on every tier, bigger held weapons far off, soldier pictures on Train buttons, Vanguard plates off women's
helms. Phone: the Keep's fight 31.9 → 26.9 ms median (budget 20: not reached), first-minute stalls ≥ 250 ms 23 → 19.
Earlier: R10 long sessions (caretaker, the world's story, pace, Play as alone), R9 late ages, R8 the Black Keep, R4 co-op.
**Play:** solo `http://localhost:8401/prototypes/crownmarch/`; together: start the dev room server
(`cd prototypes/crownmarch && node server/main.mjs`, port 8730, worlds in `server/saves/dev/`), then Play together (or
`?together`; an invite is `?join=CODE`). A phone on the LAN: `http://192.168.1.111:8401/prototypes/crownmarch/`.
Difficulty from the address: `?diff=0`–`7` (Peaceful … Impossible). Tuning panel: the ` key, ☰ → Tuning, or `?tune` (*Last age reachable*: 20, all the ages; lower it to end a game early). A bot builds
your solo town: `?play=1&bot=1`; a hero without the chooser: `?hero=wizard:builder` (class:way) (`&collect=1`: one of every building and unit as its age opens), the sim faster: `?speed=4`.
**Next:** PAUSED after R12 (owner 12-18). When work resumes: the Keep's phone frame to 20 ms (scene matrices / culling, a lighter Low castle), the Easy bot party at the Keep (its towns fall at ~48 min — see feel-log), mantles and hooded cloaks over the Vanguard plates (Tabard), bot ages vs defence (they age slower now).
**Parked:** a rivals mode, a hands-on hero mode, random maps (R11 skipped, owner 12-18), turrets that aim at their mark (the kit can; the game keeps them ahead) — all in docs/PLAN.md.

Crownmarch is a co-op strategy game for any number of people on one big map. Each player runs an **empire** (a town that grows
from huts through twenty ages, with roads, walls, gates and towers on a grid, an army drawn in Fellhost's three tiers)
or plays a **hero** (a blank adventurer who levels up, trains eight weapons, forges gear and runs quests). Together
they hold off the waves of **the Black Keep**, an enemy fortress that grows stronger the longer the game runs, and
finally storm it. Long sessions: the world is saved on the server, towns keep growing, and anyone can leave and come
back to the same seat.

Independent project by Radley Sustaire. Sandbox. Built on the playground kits: Tabard, Fellhost army tech, House Kit,
Build Kit, Net Kit, Realm / Biome / Tree / Water Kits, Crowd Kit, Schedule Kit, Model Library and fal monsters, Spell
Kit, Icon Kit, UI Kit.

## Files

| File | What it is |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | §0 owner rulings (D1–D11 answered 2026-12-17), names, the system map, numbers, the map (+ the R1 ground decision), multiplayer, controls, performance budget (+ the strategy-camera army tiers), rounds R1–R12, risks |
| `index.html`, `css/crownmarch.css` | the page: loading card, title, play HUD; one look (dark oak, parchment ink, red-gold) |
| `data/march.json` | the hand-made main map as data: the Keep's crag, gorge, causeway and ford; the Burnt Fields; ridges with passes; the Silverrun, its bridges and fords; the brook; Greymere; the trader towns; waystones; woods; lairs |
| `data/tuning.json`, `data/units.json`, `data/changelog.json` | feel numbers (tuning panel), the R1 test units, What's new |
| `js/sim/march.js` | builds the March: heights on every 4 m corner, cell kinds, the walk grid, trees on their trunk cells, lairs, biome per cell, the Keep's castle and the towns' market squares (House Kit's pure describers — the same boxes the page draws) |
| `js/sim/grid.js`, `flow.js` | the 4 m grid (blockers, gates that open and shut, straight-line sight) and cached flow fields (Dial's algorithm, ~25 ms for the whole map) |
| `js/sim/sim.js`, `worker.js` | the sim (formations, slots picked as the column arrives, stuck handling, Crowd Kit against wall boxes) and the worker that runs it at 20 Hz — the same module the room server will run (R4) |
| `js/sim/measures.js`, `noise.js` | the map's measures (the reference's structure) and seeded noise |
| `js/client/main.js` | boot, title, play, ☰ menu, settings, controls, tuning, reports, the frame loop, `window.gameEye` |
| `js/client/world.js` | the March drawn: Biome Kit ground chunks, Water Kit water, Tree Kit forest, Biome Kit rocks / ruins / waystones, House Kit castle, bridges and market squares, the grid overlay |
| `js/client/units.js` | the worker link, units drawn between sim steps with Fellhost's three army tiers, selection rings, order markers |
| `js/client/camera.js`, `select.js`, `input.js`, `keys.js`, `minimap.js` | the strategy camera's maths, choosing on screen, every device's controls, the key table, the corner map |
| `data/buildings.json`, `data/ages.json` | R2: everything an empire builds (price, life, armour, build time, footprint, age, needs, the road rule, upgrades, comfort, what it does; the seven house tiers with their House Kit looks) and the 20 ages (the reference's costs; what ages 1–4 open) |
| `js/sim/empire.js` | R2: the empire's rules, pure — the 5 s economy tick in the reference's order (food made / eaten, starving, deserters, power, happiness, work split, gold, wood), the 7.5 s house tick (growth, tiers up and down), comfort, fires, ages |
| `js/sim/town.js` | R2: building on the grid — footprints, every refusal in words, the road rule, wall lines, gates set into walls or across roads, the gate rule (never shut on anyone), upgrades; the page's mirror (`adopt`) |
| `js/sim/works.js`, `path.js`, `bot.js` | R2: the empire inside the sim (the wagon and its unpacking, workers' errands — build, chop, carry —, sites and their stages, ticks, comfort, house fires and fire crews, gates opening for your own, ages, training, starving, deserters); a short A* for errands; an empire bot that plays a seat with the player's own commands |
| `js/client/town-view.js` | R2: the towns drawn by the House Kit in 48 m chunks (staged construction, grid walls / gates / towers / roads, gate leaves that swing), house fires and smoke, comfort rings, the settlers' wagon and the two pulling it, trees that fall |
| `js/client/build.js`, `town-panel.js`, `folk.js` | R2: the build menu's pictures and the placing ghost (price, reason, comfort reach, dragged lines); the town panel (rations, tax, work, ages, the next tick); townsfolk on the roads (Crowd Kit, drawn as Tabard people by the army tiers) |
| `tests/*.test.mjs` | node: grid, pathing (walls + gates for each side), camera, selection, the map's measures, 200-worker marches; R2: the empire formulas (`empire`), building, roads, gates, fires, growth in the real sim (`town`), the empire bot (`bot`) |
| `data/foes.json`, `data/combat.json` | R3: the creeps of the lairs, the Black Keep's soldiers and the Rebels (the reference's numbers, our names and looks); every fighting rule's numbers (counters, armour, ranks, difficulty, the Regent's Strength, lairs, waves, captains, the Keep's garrison, the hero, the Warrior's book) |
| `js/sim/combat.js`, `hero.js`, `foes.js` | R3: fighting (blows, missiles, counters, armour, ranks, looking for a fight, chasing, towers, buildings hit, raiders breaking walls, kill XP, deaths); the Warrior (XP curve, weapon skills, book, lives, revive, camp, Taunt); the foes (the Regent's Strength, lairs, waves, the Keep's garrison and respawn, victory, defeat) |
| `js/client/army-ui.js` | R3: unit and foe cards with their numbers, the hero's card and skills window, the barracks' training and queue, towers' arrows, the Strength and raid clock, wave banners, level-up moments, the hero-hit edge pulse and arrow, the win and lose screens |
| `tests/setup.mjs`, `tests/fight.test.mjs` | R3: the shared sim set-up; the fighting rules in the real sim (14 tests) |
| `tests/r3-shots.mjs`, `tests/contrast.mjs` | R3: the browser walk-through (desktop + phone, shots in `tests/shots/r3/`); friend / foe marks measured against three grounds |
| `tools/r3-run.mjs`, `hero-sims.mjs`, `frame-battle.mjs`, `load-time.mjs`, `bake-gap.mjs` | R3: the 30-minute bot run (+ the boss assault with `--boss`); the Warrior 1v1 / 1v2 / 1v3 sims; the phone frame in a 300-unit battle; first / second visit load times; how long a soldier is a stand-in on a first phone visit |
| `tests/r1-shots.mjs`, `tests/r2-shots.mjs`, `tests/walk.mjs` | the browser looks (shots in `tests/shots/r1/`, `r2/`; R2 played with the mouse, keys and taps) and the strict screen walk |
| `tools/march-preview.mjs`, `march-sim.mjs`, `frame-cost.mjs`, `empire-bot.mjs`, `r2-probe.mjs` | the map as a picture + its measures; the 200-worker march; the phone frame check (`--town`: a grown town first); the 30-minute empire bot run; a quick look at a bot-built town |
| `js/sim/save.js`, `js/sim/coop.js` | R4: the whole world saved and loaded (every module's own part; the value coding for maps, sets, typed arrays); playing together inside the sim (hiring a hero and his pay, food, trade points, shared command) |
| `server/main.mjs`, `hub.js`, `room.js`, `store.js`, `rgs.mjs` | R4: the room server — HTTP + WebSockets and the 20 Hz clock; the front desk (hello and tokens, accounts, codes, the public list, your games, worlds loaded from disk on join); one world (seats, bots and the caretaker, the stream to each page, events routed, host tools, autosave); the saves on disk; games.radgh.com tickets |
| `js/net/protocol.js`, `snap.js`, `diff.js` | R4: the wire — message checks and rate limits, ports, seat colours, event routing; the unit stream (what changed, near your view, positions with their speed), the corner map's dots and missiles as binary frames; the town numbers as what changed |
| `js/client/net.js`, `net-link.js`, `together.js` | R4: the page's line to the room (token, ticket, reconnecting into your seat); the room dressed as the sim worker (units.js unchanged); the lobby, the Players window, Help each other, the host's tools, the connection pill |
| `package.json`, `.gitignore` | R4: the room server's one library (`ws`); saves and modules stay out of git |
| `tests/save.test.mjs`, `coop.test.mjs`, `net.test.mjs`, `fixtures/` | R4: save round-trip (a loaded world goes on exactly as the original), the co-op rules, the room server end to end (real sockets); a format-1 save kept for old-save loading |
| `tests/r4-shots.mjs`, `tools/r4-load.mjs`, `tools/r4-probe.mjs` | R4: the browser walk-through (two desktops + a phone in one game, rejoin, a server restart; shots in `tests/shots/r4/`); the 8 / 16 seat measure (step time, bytes a page); a quick two-page look |
| `data/research.json`, `js/sim/research.js` | R5: the science lab's 16 lines (sizes, last levels, what each level does, the tech tiers), the offer rule, the 2 s lab tick, abort, finishing; what research and the empire's strength (profiles, same file) do to units, buildings, towers and the town's numbers — pure |
| `js/client/research-ui.js` | R5: the research screen (two pages, level pips, now / next / costs, why a line waits, tiers), the lab's card, the strength chooser, power lines on cards |
| `tests/research.test.mjs`, `tools/r5-run.mjs`, `tests/r5-shots.mjs` | R5: the research and power rules, the strengths, the abilities, every unlock 1–12 reachable, protocol 2 (node); the long bot run to the Clockwork Age with every unlock it reached; the browser walk-through (shots in `tests/shots/r5/`) |
| `data/heroes.json` | R6: the seven classes (main attribute, reach, about), every skill with its tier at book levels 1–10 and the map's numbers, the weapon skills' spells, the three ways, the mercenaries' growth, the Builder's camp (temple, tower), drops, the bag |
| `data/items.json`, `tools/make-items.mjs` | R6: every item (materials, the armour / sword / helm / wand chains Basic + 15, claymores Basic + 5, potions, horns, wards, scrolls, gifts, camp kits) with its price and numbers, the shops, the forging chains and brewing — written by the tool |
| `tools/make-r6-rows.mjs` | R6: writes the camp's buildings (hideout … tower 1–10) into `data/buildings.json` and the six new classes, the eleven mercenaries, bone servants, temple guardians, the Great Fiend, coins, wards and the shopkeepers into `data/units.json` |
| `js/sim/skills.js` | R6: the map's level formulas, skills by book, every cast (foe / ground / self), passives, auras (Bond of Death, Shield of Fear, Holy Light, the horns, the Enchanter's), Unholy Strength's autocast, Heal's, lasting effects (rings, pulses, waves, the light ray, storms, coins, wards), spirits, Trade Flow — pure |
| `js/sim/items.js` | R6: the bag and the slot rule, what items give, buying and selling in a trader town, using things (potions, wards, scrolls, gifts, a thrown rock, Call to Arms), drops and things on the ground, building contents, forging and brewing — pure |
| `js/sim/camp.js` | R6: the Builder's kits, pitching, the hideout, travel to a campfire, the forge, the library, the temple (sacrifice, gifts, great spells), traps, the tower's levels — pure |
| `data/quests.json` | R7: the quests and the random events in the map's numbers — givers, quest types, the monster table by hero level, the rewards, a town's defence, the cargo wagon, the 56 s roll, the Black Obelisk, rebel camps, the deserters' army, the lairs' jobs |
| `js/sim/quests.js`, `js/sim/happen.js` | R7: quests (givers in the towns and the wilds, taking, quest monsters, items handed to the Captains, defending a town, the cargo wagon, rewards by where heroes stand) and the random events (rats, plague, baby boom, the Black Obelisk, rebel camps with workers, towers, a barracks, war bands and guards, the deserters' army) — pure |
| `js/client/quest-ui.js` | R7: the givers drawn (townsfolk and wanderers) with a gold mark, a gold marker over your quest's target and an edge arrow with its distance, the corner map's marks, the quest offer, the quest log (the hero window's Quests tab) |
| `tools/make-r7-rows.mjs`, `tools/r7-run.mjs`, `tests/quests.test.mjs`, `tests/r7-shots.mjs` | R7: the new rows (Rebels 11–30, the rebel camp and its buildings, the Black Obelisk, quest monsters, the cargo wagon, children, the Warchief, quest items); the 30-minute run with quests and events; the node tests (odds over 10,000 rolls, every quest paid by its formula, desertion, the obelisk, camps, saving + the R6 fixture, protocol 4); the browser walk-through (shots in `tests/shots/r7/`) |
| `data/keep.json`, `tools/make-r8-keep.mjs`, `tools/keep-plan.mjs` | R8: the Black Keep's whole garrison (the reference's 127 + 118 Rebels, its own positions, our kinds) written from the private reference tables, the one new row and the powers on the rows; a picture of the Keep's land with every spot laid (`tests/shots/r8/keep-plan.png`) |
| `js/sim/keep.js`, `js/sim/powers.js` | R8: the garrison laid on our crag and the Burnt Fields, respawn, the Iron Regent's fight (advisers, phases, the Judgement), who did what at the end; the foes' powers (casts, warnings, auras, barrages, life drinking) and the spell rules (Spell Ward, the empire's quarter, Spell Shield, Hard Skin) — pure |
| `js/client/keep-ui.js` | R8: the difficulty window (solo, the host's New game, every player's vote), the Iron Regent's bar, the fight's banners, the end screens' who did what |
| `tests/keep.test.mjs`, `tools/r8-run.mjs`, `tests/r8-shots.mjs` | R8: the garrison, respawn, waves at all eight levels, the vote, the spell rules, every power, the boss fight, the summary, saves (+ the R7 fixture), protocol 5 (node; + the online vote and win in `net.test.mjs`); a bot party taking the Keep (`createSiegeBot`); the browser walk-through (shots in `tests/shots/r8/`) |
| `tools/make-r9-rows.mjs` | R9: the late ages' 47 units and 28 buildings (ages 13–20) written into data/units.json, buildings.json, ages.json and research.json from the private reference tables, under our names (each row keeps its `ref`) |
| `js/sim/wonders.js` | R9: the Star Tower's Falling Star (a flying missile that can be shot down; 25,000 / 33 m + 10,000 / 67 m), the Rift Engine's rift (1,000 a second in 27 m for 10 s), power plants' blasts, walking bombs — every blast to friend and foe — pure |
| `js/client/machines.js` | R9: every machine (tanks, guns, walkers, aircraft, the airship) drawn instanced from the Vehicle Kit: one prototype per look, its still parts merged, each moving part (turret, rotors, legs) posed per unit |
| `tests/late.test.mjs`, `tools/r9-run.mjs`, `tests/r9-shots.mjs` | R9: every unit and building of the age table built / trained, tech tiers, power + blasts + taking a plant down, the wonders' areas, walking bombs, flyers, bombs, anti-air, coils, hero towers, Retire, saves (+ the R8 fixture), protocol 6; a bot empire to the Bright Age; the browser walk-through (shots in `tests/shots/r9/`) |
| `js/sim/timeline.js` | R10: the world's story (ages, war bands sent and beaten, quests, the Keep's fights, heroes, joins / aways / backs; at most 800) and the day clock (a day = 48 minutes of play), saved with the world |
| `js/client/session-ui.js` | R10: the story window (by day, filter chips), the win screen's story, "While you were away", the pace table for New game and the host's tools |
| `js/client/start-ui.js` | R10 (owner 12-18): solo *Play the March* — Empire and hero / Empire / Hero with the Keep's army; the hero chooser follows only with a hero |
| `tests/longrun.test.mjs`, `tests/fixtures/save-format7.json`, `room-r9.json.gz` | R10: every old save (formats 1–7) and an R9 room-server world load and run; reaping, the timeline, the pace, Repair, the caretaker, the away card, protocol 7, playing alone as an empire or a hero |
| `tools/lag-path.mjs` | R10 L1 (lag report #326): the owner's path in a browser with the lag recorder on (title → Play → the first minute → the hero's windows), every frame ≥ 250 ms after the loading screen with its scripts and shaders; `--phone` (4× slower), `--visits 2`, `--base` (the stable build for a before); R12: `--prof` (a CPU profile: each stall's own-time functions), `--out` |
| `tools/r10-soak.mjs`, `r10-grow.mjs`, `make-room-fixture.mjs`, `tests/r10-shots.mjs` | R10: the 2-hour 8-seat soak (a real room server, 8 WebSocket pages, a graceful restart in the middle; `tests/shots/r10/soak.json`); growing a long world; the room fixture; the browser look (Play as, Repair, the story, the win, pace, away and back) |
| `js/client/sound.js` | R12: sound — the sim's events through the shared Sound Lab (`sfx/`), heard near where the camera looks, panned, at most 6 a frame; the town / woods bed; Settings → Sound |
| `tools/r12-bots.mjs`, `tools/r12-pacing.mjs`, `docs/feel-log.md` | R12: the bot players on the real room code at a difficulty (ages, hero levels, trade points, what broke each town, the Strength's own clock beside them; `tests/shots/r12/bots-*.json`); the pacing tables from those runs; the pacing report |
| `tests/r12-shots.mjs` | R12: the polish list in a browser, desktop + phone (difficulty words, the obelisk, a camp without grass, riders + priests close, guns at the play zoom, the Vanguard's side colour, a bot town's houses, Sound) |
| `js/sim/mercs.js` | R6: the Captain's mercenaries for a General (15 rations), their growth with his level, his pace, the Defender's taunt and the Enchanter's spells, Call to Arms, death with the hero — pure |
| `js/client/hero-ui.js` | R6: the hero chooser, the hero's card (bars, the skill bar with its cooldowns, keys 1–7), his window (sheet with the weapon skills, the class book with every number, the bag with item cards, camp kits, band), the trader town's shops and the Captain, the camp buildings' windows |
| `js/client/spell-look.js`, `data/spell-looks.json` | R6: the Spell Kit's looks for every skill, temple spell and trap at the size the sim says; the Coin Swarm's coins |
| `js/client/ground-items.js` | R6: things on the ground as loot sacks with a glow |
| `tests/heroes.test.mjs`, `tools/class-sims.mjs`, `tools/r6-run.mjs`, `tests/r6-shots.mjs` | R6: the books' numbers, the casts in the sim, the slot rule, shops, potions, drops, every forging recipe, brewing, the camp, mercenaries and their death with the hero, the ways, research leaving heroes alone, saves (+ the R5 fixture), protocol 3 (node); the class sims 1v1 / 1v2 / 1v3 bare and geared; the 30-minute run with a hero of every class; the browser walk-through (shots in `tests/shots/r6/`) |

Round checklist: `D:\playground\agent\crownmarch-checklist.md` ("Rounds (RESUME HERE)").

## R5 hand-back (2026-12-18)

- **Play:** see Play above. Quickest look at the late ages: `?play=1&bot=1&collect=1&speed=4` (a bot builds one of every
  building and trains one of every unit as each age opens), or the tuning panel's *Last age reachable* + the bot.
- **Publish + deploy (the lead):** the page (go-live) and the room server again (`tools/deploy.sh update crownmarch`):
  protocol 2 (R4 pages are told to reload), save format 2 (worlds saved by the R4 server load: research 0, each empire
  chooses its strength at its town hall), the server reads `data/research.json`. The research icons are served from
  `iconkit/layers/abilities/` (21 new pictures): check one loads live.
- **Checked:** node tests (Crownmarch 112 + 1 skipped; House Kit, Tabard, Fellhost, Vehicle Kit, Icon Kit for the kit
  changes); a bot from the wagon to the Clockwork Age in ~44 game minutes with 67 of 68 unlocks (`tools/r5-run.mjs`); a
  phone-sized 300-unit Clockwork battle with airships at 12–12.6 ms median (Low, processor 4× slower); the new models' mesh
  checks; the browser walk-through `tests/r5-shots.mjs` on desktop + phone (shots in `tests/shots/r5/`, all looked at); the
  strict screen walk with the research, lab, strength, power, stables and musketeer screens; game-lint, game-reach.
  Numbers: the checklist's "R5 results".
- **Not checked:** a real phone and controller; R5 played online by people; ages 13+ (R9).
- **Guessed (ours):** PLAN "R5 — ages and research, as built".

## R4 hand-back (2026-12-17)

- **Play:** see Play above (the dev room server first). Two browsers (or a phone) on one game: one starts it, the other
  joins with the code from Players.
- **Deploy (the lead):** the RGS repo has the pieces committed, not pushed: `server/units/crownmarch.service` (port 8732,
  worlds in /var/lib/crownmarch), `rgs update crownmarch` (+ the `all` list and `rgs status`), bootstrap / backup lines,
  games.json's "server" block (Caddy's `/ws/crownmarch`), the new description. Steps: publish the playground (go-live or
  stable + pages) → push the RGS repo → on the droplet `tools/deploy.sh` (site: Caddy gets the route, the FIRST time) →
  `tools/deploy.sh update crownmarch` (snapshot + the room server; it checks /healthz on 8732 and rolls back by itself).
  Check: `curl https://games.radgh.com/ws/crownmarch/healthz` and a game with two browsers.
- **Checked:** 100 node tests (99 pass; the SIGTERM restart is skipped on Windows) — the save round-trip (a
  loaded world goes on exactly as the original), the co-op rules, the room server end to end; the browser walk-through
  (`tests/r4-shots.mjs`, 27 checks, 0 console errors: two desktops and a phone in one game, the lobby, code / link / QR,
  open games, a hero-only player, a town hall over the wire, a lair fight, hire + pay, food, trade points, shared command,
  chat + a mark, the phone back into its seat, a server restart with every page back in 10 s, the host's pause; 0.8–1.3 KB/s
  a page); the seat counts (`tools/r4-load.mjs`): **8 seats** step 5.3 ms busy mean (p95 21 ms), a page 1.6 KB/s median /
  5.0 p95; **16 seats** 20 ms (p95 112 ms), 2.6 / 7.4 KB/s. **Practical limit: 8 players a world play smoothly, up to ~12
  is fine; 16 runs but hitches in fights** (and several worlds share the droplet's one core: ~16–20 players across all
  worlds). The strict screen walk with the new screens; game-lint, game-reach. Numbers: the checklist's "R4 results".
- **Not checked:** a real phone and a real controller; the droplet itself (its one processor: see the seat limit); a
  game of several hours with people; how a long session feels.
- **Guessed (ours):** PLAN "R4 — co-op and rejoin, as built".
- **Not yet played by a person** (R3's slice is live; nobody has played it together yet).

## R3 hand-back (2026-12-17)

- **Play:** `http://localhost:8401/prototypes/crownmarch/` → Play the March. Your wagon and your Warrior (the gold ring)
  wait at the Crossing. Unpack, build a town hall, roads, huts, farms, a barracks (it trains at once), walls with gates and
  watch towers before the grace period ends (the clock under the numbers strip). Take the Warrior (Y, or his chip) to the
  creeps near the lairs; spend his points in his skills window (N). The Black Keep is in the north-west.
- **Checked:** see "R3 results" in the checklist — the node tests, the 30-minute bot run, the boss reached and killed with the
  Keep turned down, the hero sims, the phone frame in a 300-unit battle, the load times, the contrast measure, the browser
  walk-through and the strict screen walk on desktop + phone.
- **Not checked:** a real phone and a real controller; sound (none yet); how a long session feels to a person.
- **Guessed (ours):** PLAN "R3 — first fights, as built".
- **Lead review fixes (12-17):** stand-ins while a type bakes (never an empty mark) + types baked ahead; one level-up toast
  (toasts with the same words but other numbers replace each other); a closer start and hero camera, bigger creeps, foe
  life bars near your Warrior; the level-up glow is a short ring at his feet (the tall beam read as a glitch); the card
  follows the real selection. Numbers in the checklist.
- **Not yet played by a person.**

## R2 hand-back (2026-12-17)

- **Play:** `http://localhost:8401/prototypes/crownmarch/` (dev; not published until R3). Phone on the LAN:
  `http://192.168.1.111:8401/prototypes/crownmarch/`. Your wagon is chosen at the start: drive it to open ground, Unpack
  (U), choose the workers, Build (B). Watch a bot build a town: `?play=1&bot=1&speed=4`.
- **Checked:** the empire formulas against the reference's on fixed inputs (17 tests: food, eaten, happiness, work split,
  gold, wood, the tick's order with starving and deserters, house growth, tiers, the house tick, comfort, fires, ages);
  building in the real sim (10 tests: the wagon, the road rule and every refusal's words, staged construction and the crew
  speed, chopping and carrying, the gate rule — opens for your own, never shuts on a soldier, locked shuts everyone out —,
  Hut → Small House → House by the Copper Age, house fires and the fire crew, training); the empire bot (8 minutes in a
  test, 30 minutes as a tool: no errors); House Kit grid pieces (6 tests); the browser walk-through on desktop + phone
  with the mouse, keys and taps (`tests/r2-shots.mjs`); the phone frame with a grown town and 300 units; game-lint, game-reach.
- **Not checked:** a real phone and a real controller; how the economy feels over an hour (the bot is not a person);
  sound (none yet).
- **Still broken / short:** see "R2 results" in the checklist (⚠️ lines).
- **Guessed:** footprints in cells, the wall's 20 wood, the crew speed, a tree's wood, the chop rate and load, gates on
  roads, comfort from any player's buildings, the house looks per tier, the wagon pulled by two settlers, townsfolk numbers
  (one for every 20 people, at most 40; 20 on a phone) — all in PLAN "R2 — the empire core, as built" and `data/tuning.json`.
- **Not yet played by a person.**

## R1 hand-back (2026-12-17)

- **Play:** `http://localhost:8401/prototypes/crownmarch/` (dev; not published until R3). Phone on the LAN: `http://192.168.1.111:8401/prototypes/crownmarch/`.
- **Checked:** 38 node tests (grid, pathing with walls and gates, camera, selection, the map's measures, 200-worker
  marches to three places); a 200-worker march in the browser (box + right click, all standing, nobody inside anybody,
  nobody on a blocked cell); the strict screen walk on desktop + phone (10 screens); the phone frame with 300 units
  (median 6.0 / 5.8 / 10.1 ms zoomed out / at play zoom / zoomed in, processor 4× slower); game-lint, game-reach.
- **Not checked:** a real phone, a real controller, sound (R1 has none), feel of the camera speeds (tuning panel).
- **Still broken / short:** the phone load is 13–15 s (budget 12 s; the army bakes — R3's bake cache); the town squares' front paths and the bridge approaches end on the grass (roads come in R2).
- **Guessed:** the map's layout, names (the Silverrun, Greymere, Crossing Brook, the Greyback, Thornridge, Crow's Gap,
  Hawk Ridge, Eastfell, the Middle Spur, Barrow Ridge, Sheepback, the Low Downs, Deepholt, Westwood, Northwood,
  Fellwood, Hollow Wood, Brook Wood, South Wood, Dead Wood, Reed Ford, Stony Ford, West / Mill / East Bridge, the Cinder
  Pass); 1 reference unit = 1/15 m (PLAN); the Keep in the north-west; the towns as market squares; foot pace 3.33 m/s;
  formation spacing 1.7 m; the camera's angles and zooms; red-and-gold heraldry for the first seat; bridges laid
  north–south on the grid; the test units (24 workers + 16 spearmen at the Crossing).
- **Not yet played by a person.**

## History

- **R9b (2026-12-22)** — the R9 art follow-up, kits only (no game code): the Vehicle Kit's last four add-on sheets painted (the attack helicopter's rocket pods, the jet's missiles and scout pod, the bomber's big parts, the walking bomb's big casing); Tabard's strike trooper (Strikeline) elbow pads, glove cuffs and knee pads fitted to the limbs (they stood off as loose hoops: the elbow pad's strap sat where the gun arm's skin folds in), the field medic's satchel seated on the side of the hip (was 4 cm off it), the power armour (Vanguard) off-white instead of bone / tan. Before / after pictures: `tests/shots/r9b/` (cmp-*.png; the battle close-up in `after/`). Tabard README "Future soldiers and guns" + Vehicle Kit README "Crownmarch R9".

- **R9 (2026-12-18)** — the late ages (see the Status line; PLAN "R9 — the late ages, as built"). Kits changed by its three art helpers: Tabard (four future soldier sets, six guns), Vehicle Kit (16 war machines and aircraft, mover kinds turret / spin / leg, the atlas 2048 × 4096), House Kit (13 late landmarks, 15 tower tops, steel and energy wall tiers, the Steam / Lightning era looks). Save format 7, protocol 6 (the launch, rift and retire orders).

- **R8 follow-up (2026-12-18)** — spells pierce armour (the map's rule; tuning `spellArmour` 1 = the old rule); save format 6.

- **R8 (2026-12-18)** — the Black Keep in full (see the Status line). No kit changed; `server/room.js` exports `townSites`
  (the bot party's second town).

- **R5 (2026-12-18)** — ages and research (see the Status line and the hand-back above). Kits: the House Kit's
  `describeGridFortMixed` (wall tiers in one line) and eight new landmarks; the Vehicle Kit's airship and repair wagon
  (atlas 2048 × 3584, a `prop` mover, `cart` wheels); Tabard's first guns (musket, long rifle) and the shoot clip for
  them; Fellhost's troop looks take any Tabard armour set; the Icon Kit's 21 research / strength pictures and a free Codex
  painter for library pictures.

- **R4 (2026-12-17)** — co-op and rejoin (see the Status line and the hand-back above). The sim gained saving, the co-op
  rules, seat roles and two speed-ups for many towns (errand paths on typed arrays, stale flow fields rebuilt at most every
  8 s and one a step); the R3 bots a caretaker mode and their own town spots; no kit changed.

- **R3 (2026-12-17)** — first fights: the playable solo slice (see the Status line and the hand-back above). Fellhost's
  army renderer gained `ensure`, `bakeStore` (`js/render/bake-store.js`), `lazyNear` and `look.scale` (all optional);
  the House Kit's grid forts are used for the Keep's curtain (no kit change).

- **R1 (2026-12-17)** — ground, camera, orders (see the Status line and the hand-back above). Fellhost's army renderer
  gained three optional inputs for it (`groundAt`, `nearOnly`, `qualityOverride`); Fellhost itself is unchanged.

- **R0 (2026-12-17)** — reference read (every trigger, object, terrain; the analysis and tables stay private in
  `D:\playground\references\heroes-and-empires\`), plan written, ports 8730–8733 reserved.
