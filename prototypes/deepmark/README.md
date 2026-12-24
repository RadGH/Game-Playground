# Deepmark

**Status:** 2026-12-24 — round D16 (built and tested, NOT published yet: the lead publishes — the page AND the room
server): **act 1 played for real on a phone** (`tests/d16-eyes.mjs`: a new ranger, real touch on the sticks and buttons, only
what the screen says; five hours, `docs/feel-log.md` D16). It found that **no dungeon boss could be reached on foot** — every
dungeon of two floors or more shuts its master's room behind a gate whose lever nothing could pull (since D1; every test
stood the hero beside the boss). Now a lever is pulled by walking up to it (`js/rules/gates.js`, alone and in a party), the
guide hints at it and shows it once the hero has stood at the shut gate. **The first cellar** no longer grows with a hero who
comes back (`firstCellar.heroCap`: he fell 19 times in 70 minutes on the old rule; sim 42 → 95 of 96 coming back at level
4) and **its boss** has his own share at last (`firstCellar.boss`: 0 → 47 of 48 for a new hero in the starter kit who dodges
nothing). **The ranger, rogue and bard** start with a little more health and weapon damage that fades by level 6
(`ranks.json classStart`: 6 / 7 / 7 → 12 / 11 / 11 of 12 first cellars with no rolls). **The flask** fills from the spares every
8 s out of a fight (30 before). A long walk no longer sticks on a door's corner; the gold arrow keeps clear of the corner map on
a phone; the bag's card says why a piece cannot be worn; the phone's level card and target frame fit. **Mirewood and
Greymere** have the Reedwater's low reeds. **A fallen hero in Stonecross / Highmere** wakes up the street, looking east.
Before it — round D15: **the fresh-eyes list's
leftovers**. **Talk**: a press on the words finishes a line / goes on, and **Skip all** lays the whole talk out as one card with
the replies under it — the reeve's first task 10 presses → 3, no line lost. **A forgiving first cellar** (`world.json
firstCellar`): nobody but its boss and his guards more than a level over the hero who walks in, the elite at the hero's level,
85 % health and 75 % damage — a hero who mashes the attack, never rolls and spends no point cleared 11 of 96 cellars without a
fall before and 80 of 96 after (`tests/masher-sim.mjs`); the boss untouched. **Unspent points**: the Skills button glows, the
guide says "You have 1 skill point — tap ★" once, and for a hero who has never spent one the older points go into the starter
skill at a level-up (to level 5; the newest waits). **The hero reads**: a gold outline and a two-part ring (bigger on a phone);
the camera's width is the owner's and is unchanged. **The Reedwater**: reeds lower and off the causeway, the ground cover at
62 % height and bent away round the hero. **Passives**: each of the 48 has its own Icon Kit glyph and plate colour (no new
art). **Found by a second fresh-eyes pass (act 1 → act 2)**: a tap on the gold arrow walks there AND talks / takes the road
(it used to stand there); a long walk on one tap stops at the first blow (it walked a hero to his death down the causeway);
the fallen panel no longer says "cellar" out of doors. Details: `docs/feel-log.md` D15.
Before it — round D14: **fresh eyes** — the game played
as a brand-new player with real clicks and taps on a desktop and a phone, every step looked at, what tripped a new player
ranked in `docs/feel-log.md` and the top of the list fixed. **The guide**: a line under the hero's frame says the next step
and a gold arrow points to it (at the screen's edge with the metres, over the spot once in view; tap it to walk there) — a
new hero used to get one 4-second toast naming "the well" while standing at the wrong well, 33 m from the reeve.
**Found by playing**: a click on a pile of gold threw an error and lost the gold; "not ready" toasts nagged every second;
goods had a Wear button; cards spoke of Speech, weight and durability (none exist here) and a party member's fall wore gear
with no way to repair it; a phone's skill bar ran edge to edge; loot labels lay over "You have fallen"; the reeve told a mage
she could swing a blade. **Known ones**: toasts never cover the boss bar or the target's frame; **the cleric in the deep**
(holy spells grow from level 25, Consecrated arms from 26: crowned guardians 2, 3, 2, 2, 2 of 6 → 6, 6, 6, 5, 4, wins a third
quicker; nothing before level 25 changes).
Before it — round D13: **the endgame after act 3**. **The
Endless Deep has crowned depths**: from depth 25 every fifth depth is guarded by one of act 3's bosses come back — **Varnoth
Unburied** (25), **Hrimmar the Thawed** (30), **the Colossus Reforged** (35), **Gorvash Twice-Burned** (40), **Ordrun the Hollow
Star** (45), then round again from 50 with no end. Each is the same body in new colours, drawn bigger, with a new fight (three
or four phases, a new mix of marked blows, a court borrowed from the others); the depth is dug as that boss's own dungeon and
its bar says who it wakes. **Its hoard**: the best piece 3 item levels over the depth's (lower affix tiers still roll), +25 %
legendary chance and always legendary the first time, 2 more pieces, twice the gold. **A depth record per hero**: every
town's **notice board** opens it (deepest depth, guardians beaten, swift depths, best times, the five crowned guardians beaten
or waiting) and the character sheet carries the short form; this device only. **Balance** (`boss-sim 6 --act all`): the
bard's Road-hardened starts gently at level 6 (+2.4 % health and armour a level to 15, folded back into the main step by 25) —
Lord Hadric 3 → 5 of 6 for a level-10 bard, the abbot 3 → 5; Sir Corvin hits a little softer (41 → 45 of 48: mage 3 → 5) so
Hadric (42) stays act 1's hardest. `deep-sim.test` now holds bounds past depth 21: depths 29 and 39 beatable in their own
gear, the crowned guardians beatable but tougher than their depth's ordinary ones, and a hero in depth 21's gear stopped by
crowned depth 40. Co-op: the room runs crowned depths (rules-side) and keeps the record on its copy of each hero.
Before it — round D12: **act 3 "The High Barrens" can be finished (levels 26-30)**. Once the Shardbound Colossus is
broken, **the old kings' road** opens east off the Glass Barrens (a signpost short of the tower) into **the Stonewood** (26-28, a
forest the star turned to stone, the stone-cutters' camp, the Ashmark clans; **the Stoneroot Deep** with **Gorvash Cinderhand**, 29,
two phases) and, once the Stonewood's named champion is dead, down onto **the Cinderscar** (28-30, black ash where the High King's
hall stood, Highmere's last watchfire; the burned hall at the road's end over **the Crownfire Deep**, three floors of caverns with
pools of fire, and **the act boss, Ordrun the Star-Called**, 32: the last High King in a cavern arena with a lake of fire, **four
phases**, drawn 1.4 times the dust kings' body in the star's white-gold). Six quests from the warden and the two camps (clear,
slay, item, free); **the act ends**: the game says so as you climb out, the warden pays (four pieces to choose from) and then
points you at the Endless Deep. Ten new variants on existing bodies; a monster row may carry **`size`** (its body drawn bigger).
**The Endless Deep borrows act 3's dungeons past the cap** (the tombs, the rime halls and the vault from depth 24, the Stoneroot
and Crownfire Deeps from 28; depths 1-23 build as before). **The bard's class fix** (measured with `tests/boss-sim.mjs --act all`:
53 of 72 boss fights won, 2 of 6 against the colossus, with the least health and armour of any class): **Road-hardened**, from
level 11 +3.4 % health and +4.2 % armour a level (`ranks.json classMods`, Deepmark-side) — 61 of 72, the colossus 5, the wyrm 6;
act 1 untouched. Co-op: the room builds both zones and dungeons and runs the act boss's four phases; coop-flow walks a party onto
the Cinderscar and down to the king. Earlier: D11 (act 3's first half), D10, D9 (act 2), D8b, D8 (the Endless Deep), D7, D6 (co-op), D5, D4, D3, D2, round 0.
**Play:** dev http://localhost:8401/prototypes/deepmark/ (LAN http://192.168.1.111:8401/prototypes/deepmark/; https
for a controller: https://192.168.1.111:8441/prototypes/deepmark/). `?seed=N` repeats a dungeon; `?depth=N` goes straight down a
depth of the Endless Deep (`?go=deep&cls=mage&depth=N&lvl=N`; `?go=town&cls=warrior&lvl=14&open=1&best=4` = Millbridge after the act with depths 1-4 behind you, Ione by the waystone); `?go=1&cls=mage` skips straight into a cellar, `?go=town&cls=mage` into Millbridge, `?go=fields&cls=mage` into the Mill Fields (`&at=waystone|east|barrow`), `?go=<zone>&cls=mage&open=1` into any act-1 zone (`open=1`: every zone before it counts as cleared and its named elite as slain; `&lvl=N` a hero of that level) (tests); `?town=N` picks the world seed; `?zone=mill-fields` / `?zone=rookwood` / `?zone=bleakmoor` / `?zone=cragpass` goes down that zone's dungeon (tests). Act 2 (D9): `?go=stonecross&cls=mage&lvl=11&open=1` = Stonecross with act 1 done (`&at=west|fields|back`), `?go=reedwater|mirewood|greymere&cls=mage&lvl=13&open=1` = a Duskwater zone with everything before it done, `?zone=reedwater|mirewood|greymere` its dungeon. D10: `?go=saltreach|duskmouth&cls=mage&lvl=18&open=1`, `?zone=saltreach|duskmouth` (the wreckers' caves, the cathedral and the wyrm). D11: `?go=highmere&cls=mage&lvl=21&open=1` (Highmere with acts 1-2 done), `?go=windscour|rimewood|glassbarrens&cls=mage&lvl=22&open=1`, `?zone=windscour|rimewood|glassbarrens` (the tombs, the rime halls, the vault and the colossus). D12: `?go=stonewood|cinderscar&cls=mage&lvl=28&open=1`, `?zone=stonewood|cinderscar` (the Stoneroot Deep; the Crownfire Deep and the High King). D13: `?go=deep&cls=warrior&depth=25&lvl=30` (a crowned depth; 30 / 35 / 40 / 45 the others), `?go=town&cls=warrior&lvl=30&open=1&best=27` (27 depths behind you: the notice board on the square, Ione's window on depth 25).
**Next:** publish D16 (the lead; **the room server too**: `js/rules/gates.js` is new and `js/net/room.js`, `spawns.js`,
`sim-place.js`, `ranks.js`, `boot.js`, `journey.js` and `data/world.json`, `ranks.json`, `fields.json`, `town.json` are on its
side — without the deploy a party cannot open a boss's gate); **the dungeons after the first cellar for a player who never rolls** (the phone run ended at the barrow's elite room, 22 falls of 22; `masher-sim --zone mill-fields --level 4 --gear magic`: 22 of 96, the Rook Caves 7, the Old Pass Mine 2 — feel-log D16 #11: the owner's call how hard they should be); a real-phone look (the lever's arrow, the Attack stick
with a second thumb on a skill, the level card); the bag after an hour of play (no sorting, goods first — feel-log D16 #12); a
weapon of another kind shown as "better" than the class's own (#13); loot that falls where the hero cannot walk (#14); the
barrow's Sexton against a shaman who dodges nothing (3 of 6); a low-level guest carried to a crowned depth gets no guaranteed
piece; an act 4.
**Parked:** item professions other than enchanting (owner); public party lists (invite only for now); depth leaderboards.

A top-down action RPG in the classic style — fixed high camera, click to walk and fight, loot on the floor — that plays
like Oathwild. **Read `docs/PLAN.md` first**: §0 holds the owner's rulings word for word.

## How it is built

| Part | Where | What |
|---|---|---|
| The rules | `js/rules/boot.js` | Oathwild's rules engine booted as is (classes, spells, combat, monsters, items, affixes, uniques — imported, never copied) + Deepmark's data beside it; Deepmark's level table and rank layer laid over it in memory |
| Gear slots by level | `js/rules/slots.js`, `data/slots.json` | five slots at level 1, hands 3, ring 5, neck 8, head 11, second ring 14; shoulders / waist / wrists / back / trinkets later |
| Loot | `js/rules/loot.js`, `data/loot-pools.json` | Oathwild's `rollShare` on a narrowed view: the band's pool (widens with level), only open slots, a share steered to what the class can use, a magic-or-better floor early |
| Tiered affixes, +skills | `js/rules/affixes.js`, `data/affix-tiers.json` | every tier unlocked at the item level can roll (higher ones weighted up, lower ones still possible); "+1 to a skill" from item level 4, "+ to a tree" from 12, "+ to all skills" from 24 |
| Ranked skills | `js/rules/ranks.js`, `data/skill-trees.json`, `data/ranks.json` | three trees a class, every skill an Oathwild spell, a point a level, rank 1-20, gear ranks on top; Oathwild's `castRow` asks `rules.rankLayer` |
| A hero | `js/rules/hero.js` | Oathwild's `createCharacter` + one class for life + levels taken at once |
| World map + scaling | `js/rules/zones.js`, `data/world.json` | acts → zones → generated dungeons, rising levels |
| The Endless Deep (D8) | `js/rules/deep.js`, `data/world.json endless`, `data/bosses.json deep_*`, `js/client/deepwin.js` | depthScale (no ceiling), stat-level scaling, mixed templates, modifiers, the kill bar, guardians, rewards, the record; Ione's window, the depth bar, Go deeper; the room's `deep` kind |
| Generated dungeons | `js/rules/briefs.js`, `data/dungeon-themes.json` | a template + seed + level range → a Dungeon Kit brief → `buildDungeon` → the kit's eight checks |
| One descent | `js/client/play.js` | Oathwild's world sim in the page (20 Hz), the walk grid as the ground, Oathwild's actors / fx / spell looks fed by the sim's events, ground loot |
| Camera, see-through walls | `js/client/camera.js` | fixed 45° / 56° view, follows the drawn hero; a dithered round window through walls between the camera and the hero; a portrait screen is fitted by width (≥ 16.5 m across) |
| Reading foes and blows | `js/client/foes.js`, `hud.js`, `js/rules/spawns.js limitReach` | owner 2026-12-06 "can't see the rats … killed by something off screen": a light rim + own-colour glow on every monster, a red floor ring under each (one instanced draw), glowing shots in flight, health bars over hurt / chosen foes, a red screen-edge pulse on every blow and an edge arrow at an attacker off screen; notice ≤ 14 m, shots ≤ 10 m |
| Portraits | `js/client/portraits.js` + Tabard `portrait.js` | the real models as pictures with the game's renderer, cached; hit flinch and low health are CSS |
| HUD | `js/client/hud.js` | unit frames, skill bar (keys, cooldowns, ranks), draught, experience, numbers, level card, fallen panel, the phone's two sticks |
| Windows | `js/client/ui.js` | Bag and gear (paper doll, bag, full card with compare + rolls), Skills (trees, ranks), Talk (both portraits, mouth moving), menu |
| Millbridge (D2) | `js/rules/town.js`, `data/town.json`, `js/client/town.js` | the starting town from the world seed: House Kit streets, landmarks, square, bridge, cellar door + waystone (new kit pieces), stream (Water Kit), wood (Biome Kit + Tree Kit), named people, Schedule Kit townsfolk dressed by job |
| Walking in the open | `js/rules/townwalk.js` | a 0.5 m grid over every collider, water blocked except the bridge deck (walked at its height), A* paths |
| Trade, task, flask | `js/rules/shop.js`, `js/rules/journey.js`, `data/class-wants.json` | the smith's rack, Oathwild's prices, gambling (odds in data), the reeve's reward choice (class-wanted gear only), spare draughts, the healer; the trip on the save (task, draughts, world seed) |
| The enchanter (D3) | `js/rules/enchant.js`, `data/enchanting.json`, `js/client/crafts.js` | disenchant (yields by rarity + item level, a question before a rare piece breaks), enchant (add / roll again / replace a line, a skill line for a starheart) — the outcomes are exactly what the piece's own maker can roll at its level (Farhold's pool + Oathwild's rows, Deepmark's tiers), each with its chance and range before you pay; materials as stacks (bag + strongbox) |
| The Mill Fields (D3) | `js/rules/fields.js`, `data/fields.json`, `js/client/fields.js` | a 200 m country road east of town: House Kit farms (planFarm), crops (Biome Kit), a brook (Water Kit) and wooden bridge, the meadow + a Tree Kit wood belt, six packs at levels 1-2 (elites late, the cellars' spawn safety), a waystone linked to town, fallen trees closing the road on |
| The barrow, Rookwood (D4) | `data/dungeon-themes.json barrow`, `data/fields.json` (`barrow`, `rookwood`), `js/rules/fields.js` | a barrow template (crypts, the dead, its own air) behind a mound with standing stones in the Mill Fields; Rookwood on the same zone planner (farms and brook optional, its own light), opening once the barrow is cleared; a screen-space window in the canopy (`camera.js` canopy cut) |
| Act 1's end (D5) | `data/fields.json` (`bleakmoor`, `cragpass`, `broken-keep`, Rookwood's `cave` + `camp`), `js/rules/fields.js`, `js/client/fields.js`, `data/dungeon-themes.json` (`rootcaves`, `brokenkeep`) | the same zone planner: a cave entrance (Dungeon Kit's painted cave mouth on a rocky hump), a ruined keep where the road ends (House Kit `describeCastle` style ruin, a cellar door in its bailey), camps (Dungeon Kit tent + fire pieces, a quest giver), cliffs kept in a belt (`wood.rocks`), no brook where there is none; zones open on a cleared dungeon or a slain named elite (`world.json opens.slain`, `trip.slain`) |
| The act boss (D5) | `data/bosses.json`, `js/rules/bosses.js`, `js/client/bossfight.js` | Lord Hadric's row laid into Oathwild's monster table in memory; phases by health (Oathwild's marked specials per phase, speed / damage steps, adds on a ring, a pause and his words), the boss bar (`hud.boss`), his loot (a guaranteed rare / legendary piece the class wants and can wear, extra rolls, gold) |
| Quests (D5) | `data/quests.json`, `js/rules/quests.js`, `js/client/questlog.js`, `data/talk.json` | a chain from the reeve and three camps: clear / slay / item / free, counted whenever they happened (lessons 41); offered once the one before is handed in; talk for every state; the quest log (J); "!" / "?" over givers; the map's quest marks; the quest item where its keeper falls; the captive in her dungeon |
| Later slots (D5) | `data/late-gear.json`, `js/rules/late-gear.js`, `tools/late-icons.mjs` | shoulders / waist / wrists / back / trinket bases laid over the item table; Oathwild's sheet + equip read `rules.gearSlots`, its `tabardItems` asks `rules.tabardLayer` (both unset in Oathwild); icons rendered from the Tabard pieces into the Icon Kit |
| World map (D4) | `js/rules/zones.js` (`placeOf`, `zoneState`, `actMap`), `js/client/worldmap.js` | the act's road town → zones: levels, open / closed (and why) / later, waystones, dungeons cleared; the waystone travel screen |
| Ranked passives (D4) | `data/skill-trees.json passives`, `data/ranks.json passive`, `js/rules/ranks.js` | two Oathwild passives per tree, a point a rank to 20, +skills on top; Oathwild's sheet asks `rules.modsLayer` |
| Floor cards, ring choice (D4) | `js/client/lootcard.js`, `js/client/ui.js` | a card over floor loot (hover / hold / the pad's nearest); a ring compared with both worn rings, two buttons |
| Sound (D4) | `data/sounds.json`, `app.cue` / `app.step` in `js/client/main.js` | every cue by meaning → Sound Lab id; footsteps by ground (`place.groundKind`); a bed per place; four volume sliders |
| Character sheet (D3) | `js/client/sheet.js` | Oathwild's sheetOf: attributes (points by hand, where each point comes from), body, defence, attack, magic; Deepmark's ranks and +skills |
| The moor's and the pass's dungeons (D7) | `data/dungeon-themes.json` (`mirehold`, `cragdeep`), `data/world.json`, `data/fields.json` (Bleakmoor's `barrow`, Cragpass's `cave`: `rock` / `tone` / `moss`), `data/quests.json` + `data/talk.json` (`moor-horn`, `pass-watchman`) | two templates on the same brief generator (own rosters, air, fixed boss names), their entrances off each road on the D4/D5 mound and cave code, an item quest and a free-the-captive quest |
| Boss balance (D7) | `data/bosses.json` (`tune`, `addLevel`, `mire_lord`, `quarry_king`), `js/rules/spawns.js` (`bossTune`, guards at the floor's level), `js/rules/bossfight.js`, `tests/boss-sim.mjs` | each boss's own health / damage share on top of packScale (the page, the room and the sim spawn through it); adds and the boss room's guards at the deepest floor's level; the sim fights every boss with every class |
| Act 2, first half (D9) | `data/world.json` act2, `data/town.json stonecross`, `data/fields.json` (`reedwater`, `mirewood`, `greymere`, the Broken Keep's `ends.east`), `data/dungeon-themes.json` (`sunkenchapel`, `rothollow`, `drownedabbey`), `data/bosses.json` (`bog_mother`, `rot_troll`, `drowned_abbot`), `data/quests.json` + `data/talk.json` | a second town on the same planner (`planTown(…, { id })`, no cellar, a road back west); zones.js `homeOf` (each place's town: where you walk back and wake), a hub's `opens`, `firstOfAct`, `actsShown`; the zone planner's `ponds` (Water Kit pools in hollows, kept off the road, trees and packs off them) and ends that stand off the road; the world map's act tabs; the room builds either town |
| Act 2, second half (D10) | `data/world.json` act2 (`saltreach`, `duskmouth`), `data/fields.json` (`saltreach`, `duskmouth`, Greymere's `ends.east`, `scatter`, `pondLook`, `packs.weight`), `data/dungeon-themes.json` (`saltcaves`, `wyrmdeep`), `data/bosses.json` (`wreck_captain`, `dusk_wyrm`, phase `kinds`), `data/quests.json` + `data/talk.json` (`saltwarden`, `bellringer`, the marshal) | two zones on the same planner and the act boss; a phase may reshape one of Oathwild's marked specials for its boss alone (`bosses.js phaseSpecials`: name, reach, ring, timing — Oathwild's rows untouched); a zone's own scatter (`fields.js`: keep / size / tone / ground cover cleared round a Biome Kit kind), its pools' look over the Water Kit style (`client/fields.js pondStyle`), its packs' weight (`spawns.js planSpawns`) |
| Act 3, first half (D11) | `data/world.json` act3, `data/town.json highmere`, `data/fields.json` (`windscour`, `rimewood`, `glassbarrens`, the Duskmouth's `ends.east`), `data/dungeon-themes.json` (`dusttombs`, `rimehalls`, `glassvault`), `data/bosses.json` (`dust_king`, `rime_king`, `glass_colossus` + the variants), `data/quests.json` + `data/talk.json` (`hm-warden`, `hm-smith`, `hm-healer`, `prospector`, `trapper`, `starwatcher`) | a third town on the same planner (a highland look: House Kit `forest-hold`, a mountain stream) and three zones on the zone planner; nothing new in the code but names — act 3 is data |
| Monster colours (D11) | `data/bosses.json` monster rows `recolour` + variants `of`, `js/rules/bosses.js installBossMonsters`, `js/client/recolour.js` (since 2026-12-11 a door to the shared hook `model-library/js/recolour.js`; the variants are mirrored in `model-library/data/recolours.json`), `play.js` | a row may name an existing row (`of`: same body, rules and marked specials, its own name) and a `recolour` (hue, mix, saturation, value): each body drawn for it gets its own copies of its materials, each pixel's hue turned to the row's and its light and shade kept (a multiply tint only darkens an orange body to brown); done the frame the body arrives, before the rim patch. Morrowmaw in sea-green; ten act-3 variants (dust lions, rime wolves, snow bears, glass golems …) |
| Class fixes (D11) | `data/ranks.json` `rowTune`, `classMods`, `js/rules/ranks.js` (rank layer, `classTrait` on `rules.modsLayer`), `tests/class-dps.mjs` | a class may reshape one of its spells for Deepmark (`rowTune`: the mage's Fireball every 1 s) and carry a trait that grows a level (`classMods`: the mage's Arcane ward, +2 % health and +3 % armour a level, its own line on the character sheet); Oathwild's rows are untouched |
| Places the sim stands on (D6) | `js/rules/sim-place.js` | one module plans every place's ground, way in and monsters (`simDungeon` / `simFields` / `simTown`, `populateDungeon` / `populateFields`, `partyScale`, `arrivalSpots`): the page's places are built on it and the room server builds the very same ones from the same seed |
| Co-op room server (D6) | `server/main.mjs`, `js/net/hub.js`, `js/net/room.js`, `js/net/protocol.js` | Node + WebSockets (ports 8710 ws / 8711 wss dev, 8712 / 8713 stable; live 127.0.0.1:8712 behind `/ws/deepmark`); rooms of 1-4 by a 4-letter code; the leader picks the place; per room Oathwild's sim with every hero in it, the boss fight (`js/rules/bossfight.js`), XP for all within 40 m of a fight, personal loot (each hero's own roll, sent only to them; gold split), party scaling (`world.json party`); a dropped hero keeps the seat 120 s; signed-in players' tickets redeemed with Oathwild's `server/rgs.mjs` |
| Co-op in the page (D6) | `js/client/net.js`, `js/client/netplay.js`, `js/client/party.js` | the line (tab token, reconnect, ping); a mirror of the room's world in the shape play.js reads (snapshots on the page's own 50 ms clock, your hero predicted and corrected by the acknowledged input); the lobby (start / join by code / recent parties / account), the Party window (code, link, QR, big QR, Remove, Leave), party frames with live portraits, names over friends, the connection pill |
| One place runner | `js/client/play.js startPlace` | a cellar or a town: the same hero, sim, input, camera, bodies, loot; the place gives ground, sight, paths, people, spots |
| The place's map (#286) | `js/client/minimap.js` | a round corner map under the corner buttons (turns with the camera: up is up the screen) and a large see-through map (Tab / pad L3 / a tap on it; between the frames and the bottom bar, never over the sticks): dungeons from the Dungeon Kit grid under fog (a room known whole on entry, a corridor as far as you see, ~9 m), outdoors the House Kit layout (roads, drives, water, houses, fences, fields, bridges, trees); you with your facing, the party, quest givers, the way in / out, doors down, the waystone, the strongbox, the boss's room once found, foes only within 16 m; painted once offscreen, redrawn 6 / 5 times a second |
| Page | `js/client/main.js`, `index.html`, `css/deepmark.css` | title, hero creator, loading, every input, settings, controls, What's new, credits, Report a bug |

Small options added to shared code, Oathwild unchanged (its rules + world tests: 650 pass; round D3 added the House Kit's `strongbox` and `enchanting-table` pieces; round D4: `oathwild/js/rules/sheet.js collectMods` asks `rules.modsLayer`, which Oathwild never sets): `oathwild/js/rules/spells.js`
exports `scalePower`; `classes.js castRow` asks `rules.rankLayer`; `client/render/dungeon-draw.js` takes `roof: false`;
`client/render/loot-bags.js` exports `makeGlow`; Tabard `js/portrait.js` takes any posed model (`{ group }`).

## Controls

Mouse: left click walks / attacks what is under it (hold to keep going, Shift = attack in place), right click = the
chosen skill at the cursor (Shift-click a skill on the bar to choose it). Keys: WASD (W is up the screen), 1-6 skills,
Space attack, Shift roll, Q draught, E pick up / talk / use (the cellar door, the barrow), Alt every item name, I bag, K skills, C character, M world map, Tab the map of this place (large / small; tap the corner map on a phone, left-stick click on a pad), R return to Millbridge (from the barrow: climb out to the fields), Esc menu. Point at a piece on the floor for its card (phone: press and hold it; controller: walk up to it). Click (or tap) a person or their name to walk over and talk. Controller: left
stick walks, right stick aims, RT attacks, X / Y / RB / LB / LT skills, B roll, A pick up, d-pad draught / bag /
skills / character, Start menu. Phone: left stick walks, right stick aims and attacks (a tap swings at the nearest foe), skill bar
above, roll and pick-up buttons, a tap on the floor walks there. Rebind on Menu → Controls.

## Tests

- `node --test prototypes/deepmark/tests/d16.test.mjs` (D16, 10): A fresh start by level (and no level loses health), the masher
  ≥ 10 of 12 with every class, a hero who comes back to the first cellar at level 3-4 clears it (and did not), the first boss
  falls to a starter-kit hero who dodges nothing (and beat them all before), the boss's gate in the guide (hint → arrow → open),
  the flask's refill, Mirewood's and Greymere's reeds, where a fallen hero wakes and what he is told.
- `node prototypes/deepmark/tests/d16-flow.mjs [--desktop|--phone] [--only reeds|wake|lever|phone] [--tag before|after]` (D16) —
  in a browser: the two fens' reeds, the Stonecross wake, the cellar's gate (hint, arrow, a tap walks to the lever, the hero
  walks through), the phone's level card and target frame. Pictures in `shots/d16/`.
- `node prototypes/deepmark/tests/d16-eyes.mjs [--new] [--cls ranger] [--secs 1500]` (D16) — the real-touch phone walk from a new
  hero, following only the screen; the hero is kept between runs. Pictures and notes in `shots/d16/eyes/` (ignored by git: a run is
  about 100 pictures of 1.2 MB; D16's kept ones are in `shots/d16/eyes-keep/`). Asserts nothing but
  "no errors": it is for looking.
- `node prototypes/deepmark/tests/masher-sim.mjs 12 nudge --level 4 [--zone mill-fields]`, `boss-sim.mjs 6 --act first [--dodge 0]` (D16).
- `node --test prototypes/deepmark/tests/*.test.mjs` — 19 (+ card line = rolled number, + the pack sim): slots (open by level, only ever open, future never), loot
  (no drop for a closed slot in 400 kills, pools widen, a moved slot level is read, the first band steers to usable
  gear), affix tiers (every tier up to the item level rolls and none above, the lowest still rolls at 40, higher weighted
  but never only, retier keeps the stat), +skills (+all never below 24, +skill never below 4), ranks (power per rank,
  a point raises the cast row combat uses, tiers / prerequisites / points, gear ranks stack past the cap and never teach),
  Oathwild unchanged without the layer, zones (rising, floors, depths without a ceiling), generated dungeons
  (same seed = same brief, the boss is the strongest, the kit's checks pass), every tree skill is a real spell of its class.
- `node --test prototypes/deepmark/tests/town.test.mjs` (D2, 9): same seed = same town; nothing grows on streets / water / spots;
  every arrival reaches the cellar door and every named person (3 seeds), the bridge carries you; the smith's prices are
  Oathwild's, gold in and out, a new rack each trip; draughts and the healer; quest rewards wanted + wearable for all 8
  classes at levels 1 / 3 / 6 / 12; the task once; gambling (kinds by level, price by level, never plain, 300 crates);
  the save round trip. `tests/telegraphs.test.mjs` (#280).
- `node --test prototypes/deepmark/tests/enchant.test.mjs` (D3, 6): disenchant yields by rarity and item level (common refused, rare asks), add never a stat the piece has nor past its item level's tiers nor a +skills line below its own level or on a slot it does not go on, reroll keeps stat and tier inside the range, replace keeps the line count and changes the stat, costs rise with item level and rarity (unique / set / common refused, paid from the bag then the strongbox), 1000 adds all inside the shown list (every listed stat seen), the save. `tests/fields.test.mjs` (5): same seed = same fields, nothing grows on the road / fields / brook, nothing a farm builds stands on the road, the walk end to end over the bridge with every pack reachable, levels 1-2 rising, elites late and one named, nobody at or in sight of an arrival. `tests/sheet.test.mjs` (3): attribute points wait for the sheet, spending raises what they power and survives the save, the rank summary adds up.
- `node prototypes/deepmark/tests/d3-flow.mjs [--desktop|--phone] [--fields]` — round D3 in a browser: Odile (disenchant, the rare-piece question, add a line), the strongbox, the sheet, a toast beside a window, the road out, a fight in the fields, the waystone found, waystone to town and back. Pictures in `shots/d3/`.
- `node prototypes/deepmark/tests/town-flow.mjs [--desktop|--phone]` — the whole D2 loop in a browser (13 checks, 0
  errors): reeve, smith (draught, buy card, gamble, sell), bag drag and drop, healer, cellar door → cellar → cleared →
  waystone → reward, die → chapel, reload → Continue in town. Pictures in `shots/town/`.
- `node prototypes/deepmark/tests/first-play.mjs [--start town|cellar|fields]` — cold browser, 20 s, fails on a frame over 250 ms.
- `node prototypes/deepmark/tests/look.mjs [--desktop|--phone]` — the browser look: title, creator, a descent, W walks up
  the screen, a fight, loot, bag, skills, talk with both portraits, menu, frame pacing; fails on any console error;
  shots in `shots/`, numbers in `shots/look-report.json`.
- `node --test prototypes/deepmark/tests/reach.test.mjs` — nothing notices or shoots from past the screen: every roster
  monster after `limitReach` notices within `world.json foeReach.noticeMetres` (14 m), stands to shoot within a portrait
  phone's half width (10 m shot × 0.8), aimed-shot lines ≤ 12 m and thrown pools ≤ 10 m; Oathwild's own rows unchanged.
- `node prototypes/deepmark/tests/contrast.mjs [--desktop|--phone]` — every roster monster on the cellar floor, the
  cavern floor and Millbridge's streets at three spots, silhouette vs the floor round it with the rim off (before) and
  on (the game), ≥ 3:1 at desktop 1366×820 and phone 390×844; the portrait camera ≥ 16 m across; a hit from off screen
  shows the edge arrow on the right side (Millbridge streets: or the body 0.3 brighter). 2026-12-06: before 1.0-2.05:1 everywhere, after 3.6-9.8:1 in the cellars and caverns on both sizes, town 2.3-5.8 (all passing), 0 errors. Pictures + numbers in `shots/contrast/`.
- `node --test prototypes/deepmark/tests/world.test.mjs` (D4, 5): the town's cellar and the fields' barrow (a different theme, the dead, ten seeds pass the kit's checks, floors 2 then 3, the boss strongest, its own air); Rookwood opens only on the barrow; the map's data; the reeve's task is the cellar only. `tests/fields.test.mjs` (9): + the barrow mound (door toward the road, standing stones, reached from both ends), fallen trees → log pile, Rookwood (a wood, no farms, end to end, every pack reached; levels 3-5 rising, one named). `tests/passives.test.mjs` (5): passives are real Oathwild passives of the class, per-rank scaling, a point raises the sheet and the world sim, +skills on passives, Oathwild unchanged.
- `node prototypes/deepmark/tests/d4-flow.mjs [--desktop|--phone] [--only barrow|rookwood|map|ui|sound]` — round D4 in a browser: the barrow (down, the climb-out label, out by the mound), the road on to Rookwood, its packs and frames, its waystone, the world map and waystone travel, the level-up card, passives in the skills window, the ring choice, a floor card, sound cues and volume sliders. Pictures in `shots/d4/`.
- `node --test prototypes/deepmark/tests/bridges.test.mjs` (#285, 3): Millbridge and every outdoor zone, 5 seeds each — no road point in the water off a deck (centre + both edges every 0.5 m), every bridge end has a road ending on it (≤ 0.3 m), along the deck (≤ 10°), about as wide, its top level with the deck end (± 0.15 m); the check fails on the old Millbridge (1.5 m short, 0.25 m step, a ford).
- `node prototypes/deepmark/tests/map-flow.mjs [--desktop|--phone]` (#286): the corner map in a cellar (you, the way in, only what you have seen, growing as you walk), Tab / a tap opens and closes the large map, which keeps off the frames, corner buttons, skill bar, draught, sticks and buttons; Millbridge from where the owner stood on the bridge; the Mill Fields' bridge. 0 errors. Pictures in `shots/map/`.
- `node prototypes/deepmark/tests/webkit-load.mjs` — the page in WebKit with an iPhone 13 profile (lessons 105): the title, then Millbridge in play, the import map before every module script.
- `node --test prototypes/deepmark/tests/d5.test.mjs` (D5, 11): act 1 rises to the act boss; every new zone planned end to end (a waystone, one named elite, packs at its levels, everything reached on foot); the way on (caves → Bleakmoor, named elites → Cragpass, the Keep); the caves and the keep generate (5 seeds, the act boss strongest); the boss's three phases and their specials; his loot for all eight classes; later-slot gear only from its level (1500 drops each side); a worn later piece counts on the sheet and shows on the hero; the quest chain and its talk; the quest flow (early credit, the reward choice, the next opens); the last quest's four pieces for every class.
- `node prototypes/deepmark/tests/d5-flow.mjs [--desktop|--phone] [--only camp|caves|zones|boss|gear]` — round D5 in a browser: the camp's "!", a quest taken in talk, the quest log (J), the map's quest marks, the named beast → "?", the cave mouth → the Rook Caves → Elsie freed, the three new zones, the keep's cellar door, Lord Hadric's three phases and his loot, plate pauldrons on a level-20 hero. Pictures in `shots/d5/`.
- `node --test prototypes/deepmark/tests/net.test.mjs` (D6, 6): party scaling is data (one hero exactly x1, the same dungeon
  filled for one and for three heroes); the server builds the same dungeon the page builds from the place message; only the
  leader moves the party, the next leads when the leader leaves, a full party says so, a hero with no class is refused;
  personal loot (each helper their own drops, gold split, nobody gets the other's items) and XP for everyone near; strange
  frames refused; a REAL server through sockets: create, join by code, both in Millbridge, A's inputs move A and B sees it,
  inputs acknowledged, A's line drops and comes back with its tab token into the same hero, B leaves, a wrong code said plainly.
- `node prototypes/deepmark/tests/coop-flow.mjs` — two pages at once (desktop + phone) against the room server (started on
  8710 when none runs): the lobby, start a party, the phone joins with the invite link, both in Millbridge seeing each other
  (party frame with a portrait, the pill), the Party window with its QR, a non-leader's door refused, the leader's cellar door
  takes both into the same cellar, each kills a monster with the other near and finds their own drops, XP for both, the phone
  reloads mid-dungeon and walks back into the party's cellar, the leader takes everyone home, the phone leaves; 0 errors on
  both. Shots in `shots/d6/`.
- `node prototypes/deepmark/tests/boss-sim.mjs [fights=6] [--boss mirehold] [--dodge 0.6]` (D7) — every act-1 dungeon boss
  (the Rook Caves' troll, Sir Corvin, the Quarry King, Lord Hadric) against a hero of every class at the level a player meets him
  (6 / 7 / 8 / 10), in a magic piece the class wants in every open slot at that level, skill points like a player; the game's own
  dungeon, boss pack, designed fight and Oathwild's balance bot (plus standing off for a bow or a wand, dodging 60 % of the marked
  blows). Prints wins, deaths, time to kill, sips and health left per class. `node --test tests/boss-sim.test.mjs` (~75 s)
  holds it: every class wins at least 2 of 6 against every boss, every boss 60 %+ of all fights, 25-150 s to kill on average,
  winners keep at most 85 % health on average, somebody falls to each, Lord Hadric the hardest.
- `node prototypes/deepmark/tests/d7-flow.mjs [--desktop|--phone] [--only roads|moor|pass|keep|map]` (D7) — the roads in
  every zone's look, Bleakmoor's mound → the Drowned Hold (its air, Sir Corvin's bar and phase two, the herd-horn and his piece
  where he falls), Cragpass's mine mouth → the Old Pass Mine (Grummoch, Tobin Pell bound inside), the Broken Keep's low walls,
  the world map; 0 console errors. Shots in `shots/d7/`.
- `node --test prototypes/deepmark/tests/deep.test.mjs` (D8, 8): depthScale (a level a depth to cap + 2, then health / damage
  only, item level +1 a depth, never asking past the cap, 400 depths + 1000); stat-level scaling; the old odd-floor bug; every depth
  1-50 + 75 / 120 / 333 / 1000 / 5000 builds and passes the kit's checks, mixes templates, same seed + depth = same place; modifiers;
  a filled depth (no boss waiting, the bar, the guardian near the hero, its designed fight); loot at the depth's item level and the
  guardian's reward (wearable now); the record and the reeve's task untouched. `net.test` D8: the leader's sigils, the room's depth =
  the page's, one bar for the party, the guardian's fight in the room, each hero's own reward, the time to every page.
- `node prototypes/deepmark/tests/deep-sim.mjs [fights=4] [--depth N]` (D8) — every class at depths 1 / 11 / 21 / 30 against the depth's
  strongest pack and its guardian at the recommended level and expected gear; `deep-sim.test.mjs` (~60 s) holds the bounds.
- `node prototypes/deepmark/tests/d8-flow.mjs [--desktop|--phone] [--only town|depth|odd]` (D8) — Ione, her talk, the window, a
  depth, the bar to the guardian, its bar, its reward, the record, Go deeper, back to town; `?depth=3/7` build. Shots in `shots/d8/`.
- `node --test prototypes/deepmark/tests/d9.test.mjs` (D9, 10): Stonecross opens on Lord Hadric and act 2's zones open one by one; levels 11-15 to the middle boss at 16, each place's town, the map; Stonecross the same per seed with no cellar, every arrival reaching its people, waystone, strongbox and both roads (3 seeds); the three zones end to end (pools off the road, packs out of the water, one named elite, camps, everything reached), the Broken Keep's road east; older zones unchanged; each dungeon generates (5 seeds) with its boss the strongest; the bosses' two phases, adds and loot for all eight classes; the quests' chain, words and marks; the mage past the cap; the deep's first depths unchanged. `net.test` D9: the room builds Stonecross and each Duskwater dungeon with its boss.
- `node prototypes/deepmark/tests/d9-flow.mjs [--desktop|--phone] [--only road|town|zones|down|abbot]` (D9) — the Broken Keep's road east (shut, then open) into Stonecross, the marshal's quest, Garet's window, the map's two acts and the waystone back to Millbridge, the three zones (pools, air, camps, the named one, the way down), the chapel and the hollow, the abbot's two phases, loot and the climb out. Shots in `shots/d9/`.
- `node --test prototypes/deepmark/tests/d10.test.mjs` (D10, 9): the Saltreach opens on the abbey and the Duskmouth on the Saltreach's named elite; act 2 rises to 20, Vell at 19 and the wyrm at 22 on three floors; both zones end to end (one named elite, packs at the zone's levels and weight, camps, everything reached, the long timber bridge), Greymere's road east; the puddles and pool looks (older zones unchanged); both dungeons generate (5 seeds) with the boss the strongest; Vell's two phases and the wyrm's three (every blow a marked shape, ≥ 0.9 s, rings with a safe middle, the phase rows over Oathwild's untouched ones), loot for all eight classes; the herald's pools; the six quests' chain, words and marks; the deep past depth 21. `net.test` D10: the room builds both dungeons with their bosses. `act2-pack.test` (every class beats two packs in three in every Duskwater zone, none a walkover), `boss-sim.test` D10 (Vell and the wyrm, every class ≥ 2 of 6, the wyrm the harder), `dirge.test` (the herald's dirge: marked ≥ 1.2 s, a safe middle and outside, never over 40 % of full health; a mage wins half her fights at depths 30 and 40), `bridges.test` D10 (every bridge of every place and every House Kit kind over each brook walked both ways every 0.5 m).
- `node prototypes/deepmark/tests/d10-flow.mjs [--desktop|--phone] [--only road|zones|bridge|down|wyrm|marshal]` (D10) — Greymere's road east (shut, then open) onto the Saltreach, both camps' quests, pools and ways down, the long bridge walked with the keys both ways, the wreckers' caves and Captain Vell, the wyrm's three phases, a marked blow, his fall, loot and the climb out, the marshal's news and the act's reward choice. Shots in `shots/d10/`. `tests/d10-look.mjs` stands the hero at one spot of a zone (a rock kind, a pool, x,z) for a quick look; `tests/dirge-sim.mjs` and `tests/act2-pack-sim.mjs` print the sims.
- `node --test prototypes/deepmark/tests/d11.test.mjs` (D11, 10): Highmere opens on Morrowmaw and act 3's zones open one by one, each place's town, the map's act tab; levels 21-25 to the bosses at 24, 25 and the middle boss at 26; Highmere the same per seed, not Stonecross, every arrival reaching its people, waystone, strongbox and both roads (3 seeds), the Duskmouth's road east; the three zones end to end (one named elite, packs at the zone's levels, camps, everything reached on foot); each dungeon generates (5 seeds) with its boss the strongest; the three bosses' phases (marked shapes ≥ 0.9 s, rings with a safe middle, adds that exist, words) in their own colours, loot for all eight classes; the recolour hook (variants copy the body, rules and specials; Morrowmaw sea-green; Oathwild's table untouched); the mage's fix (Fireball 1 s, Arcane ward on the sheet, nobody else touched); the road to its end and the House Kit's bend joints; the seven quests' chain, words and marks. `net.test` D11: the room builds Highmere, each High Barrens zone with its recoloured variants and each dungeon with its boss and fight. `act3-pack.test` (every class beats two packs in three in every High Barrens zone, none a walkover), `boss-sim.test` D11 (the three bosses, every class ≥ 2 of 6, the colossus the hardest).
- `node prototypes/deepmark/tests/d11-flow.mjs [--desktop|--phone] [--only road|town|zones|down|colossus|wyrm]` (D11) — the Duskmouth's road east (shut, then open) up to Highmere, the warden's quest and the road east, the three zones (air, camps, quests, the named one, monsters in their own colours, the ways down), the tombs and the rime halls with their bosses in colour, the colossus's three phases, a marked blow, his fall, the warden's reward; Morrowmaw in sea-green. Shots in `shots/d11/`. `tests/class-dps.mjs` prints each class's damage on a boss that never hits back; `tests/act2-pack-sim.mjs --act 3` the High Barrens' packs; `tests/boss-sim.mjs --act 3` its bosses.
- `node --test prototypes/deepmark/tests/d12.test.mjs` (D12, 8): the Stonewood opens on the Glassfall Vault and the Cinderscar on the Stonewood's named elite; act 3 rises to 30 (the hero cap), Gorvash at 29 and Ordrun at 32 on three floors; both zones end to end (one named elite, packs at the zone's levels and weight, camps, everything reached on foot, the burned hall), the Glass Barrens' road east and back; both dungeons generate (5 seeds) with the boss the strongest and fire in the act boss's arena, the king on the floor; the two bosses' phases (2 and 4: marked shapes ≥ 0.9 s, rings with a safe middle, their own names, adds that exist, later phases no slower), drawn bigger (`size`) in their own colours, loot for all eight classes, the ten variants (body, rules and marked blows of their base); the six quests' chain, words for every state, every talk node and quest action real, the warden's words by where you are in the act and the act's end; the Endless Deep past the cap (1-23 as before, act 3's dungeons from 24 and 28, a depth dug from them builds); the bard's fix (nothing in act 1, on the sheet, his damage unchanged, nobody else touched). `net.test` D12: the room builds both zones with their variants and both dungeons with their bosses, the party's share of health on the king, his four phases and their adds in the room. `act3-pack.test` (now all five High Barrens zones), `boss-sim.test` D12 (Gorvash and Ordrun, every class ≥ 2 of 6, Ordrun the harder and under the colossus's 42 of 48).
- `node prototypes/deepmark/tests/d12-flow.mjs [--desktop|--phone] [--only road|zones|down|king|deep]` (D12) — the Glass Barrens' road east (shut, then open) into the Stonewood and back, both zones (air, camps, quests, the named one, monsters in their own colours, the ways down, the road between them shut then open), the Stoneroot Deep and Gorvash drawn bigger, his fall and the charter, the Crownfire Deep: the king in his arena of fire, the boss bar, a marked blow, four phases with their adds out of the fire, his fall and loot, what the game says climbing out, the warden's reward and his words after, the world map's six stops, a depth of the Endless Deep dug from the Crownfire Deep. Shots in `shots/d12/`. `tests/boss-sim.mjs --act 3b` prints the two bosses; `tests/act2-pack-sim.mjs --act 3 --zone stonewood|cinderscar` the packs.
- `tests/coop-flow.mjs` D12 leg: both pages onto the Cinderscar and down into the same Crownfire Deep, the High King drawn in his colours and at his size on the guest's page (the room's dev action 'boss' stands a hero in sight of him; dev / test servers only).
- `node --test prototypes/deepmark/tests/d14.test.mjs` (D14, 8): the next step (`js/rules/nextstep.js`) from a new hero's first minute on — the reeve has work, the task points at the cellar door, below it says what you are there for, its master beaten it points at the way out, done it points back to the reeve; the seal quest across two places; the road going on (never back); every quest in both states from four places gives words and never an id; the cleric's step and trait (nothing before 25 / 26, the mage's and the bard's as they were); a fall wears no gear.
- `node prototypes/deepmark/tests/d14-flow.mjs [--desktop|--phone] [--only guide|toast|floor]` (D14, 27 checks each) — the guide line and its pointer (a new hero, a tap walks there, the task taken, in the cellar, cleared; covering nothing of the HUD), the crowned wake's toast against the boss bar and the target's frame, gold by a click on its label, the goods card, the quiet "not ready", the level card, fallen. Pictures in `shots/d14/`.
- `node prototypes/deepmark/tests/d14-eyes.mjs --dev desktop|phone --part open|town|cellar|more|later [--cls mage]` (D14) — the fresh-eyes walk: plays with real clicks / taps only and takes a picture at every step (`shots/d14/eyes/`, notes in `<dev>-<part>.json`); it asserts nothing but "no console error" — the pictures are for looking at. The hero is kept between parts in `shots/d14/eyes/.state-<dev>.json` (not committed).
- `node --test prototypes/deepmark/tests/d13.test.mjs` (D13, 7): the crowned schedule (every fifth depth from 25, the five in order, round again, nothing before); each crowned guardian an act-3 boss remade (name, colours, size, a new fight of marked blows, its court, its own weight); a crowned depth dug as its guardian's dungeon and the right guardian rising; the hoard (item levels over the depth's, legendary the first time, more pieces and gold, low tiers still rolling); the record and what the board and the sheet read from it; the bard's early step (never a level that loses health); the room running a crowned depth for two heroes.
- `node prototypes/deepmark/tests/deep-sim.mjs 6 --crowned [--depth 25]` (D13) — every class against the crowned guardian of each crowned depth at the depth's level and gear. `deep-sim.test.mjs` (5 tests, ~12 min) now also holds: depths 29 / 39 beatable, crowned 25 / 30 beatable with somebody falling, every crowned guardian tougher than its depth's ordinary ones, and the gear gate (depth 21's gear slips at crowned 30, stops at 40).
- `node prototypes/deepmark/tests/d13-flow.mjs [--desktop|--phone] [--only board|window|crowned]` (D13) — the notice board (shut, then the record; Highmere's too), the sheet's lines, Ione's window on a crowned depth and the one after, crowned depth 25 from the bar to Varnoth Unburied's three phases, his fall, the hoard, the record, Go deeper. Shots in `shots/d13/`.
- `tests/coop-flow.mjs` D13 leg: the leader leads down to crowned depth 25, the guest's bar names the guardian, he rises in his colours and size on the guest's page, both records keep him.
- `tests/walk.mjs` — the strict screen walk (`node tools/walk-screens.mjs deepmark --strict`).

## History

- **2026-12-10 — D11.** **act 3 "The High Barrens", first half (levels 21-25)**. Once Morrowmaw dies, a road east off the Duskmouth (a signpost short of the cathedral) climbs to **Highmere** (the act's town on the same planner: log halls on stone footings, a mountain stream; Warden Brannoc Hale, Ottilie the smith, Mother Agnes) and three zones on the zone planner: **the Windscour** (21-22, red rock barrens, the prospectors' camp; **the Dust Kings' Tombs** with **Varnoth the Dust-Crowned**, 24, two phases), **Rimewood** (22-24, a frozen forest, the trappers' lodge; opens on the Windscour's named raider; **the Rime Halls** with **Hrimmar the Rime Troll**, 25, two phases) and **the Glass Barrens** (24-25, crystal flats where a star fell, the star-watchers' camp; opens once the Rime Halls are cleared; **the Glassfall Vault**, three floors, with the act's middle boss **the Shardbound Colossus**, 26, three phases). Seven quests from the warden and the three camps (clear, slay, item, free). **Monsters in their own colours** (`bosses.json` variant rows `of` + `recolour`, `js/client/recolour.js`): ten act-3 variants on existing bodies, and **Morrowmaw is sea-green**. **The mage's class fix** (measured with `tests/class-dps.mjs`: at level 20 she did 1040 damage a second against 2300-2500 for the other damage classes, with the least armour and ~600 health): Fireball every 1 s and an Arcane ward (+2 % health, +3 % armour a level), Deepmark-side (`ranks.json rowTune` / `classMods`) — Vell 3 → 6 of 6, the wyrm 2 → 4, Hadric 6, act 2 4-5. **The road jog**: a country road's bends left a wedge of bare ground (House Kit drives now pave the bend), and a road whose length was not a whole number of knots stopped short of its east end (the Saltreach, 14 m). Co-op: the room builds Highmere and the new dungeons; coop-flow walks a party up to Highmere and into the tombs.

- **2026-12-09 — D8b.** Polish: guardian ahead of the hero, varied words, compounding past-cap scaling, the sim plays fragile
  classes like a player, mage level power, phone buttons above the bar, co-op depth in the two-page flow. Card below.
- **2026-12-09 — D8.** The Endless Deep: Ione's window, depths with no ceiling, the kill bar and guardians, rewards and
  sigils, Go deeper, co-op depths; the odd-depth bug fixed. Card below.
- **2026-12-09 — D7.** Bleakmoor's Drowned Hold and Cragpass's Old Pass Mine with their bosses and quests, the boss
  balance sim and tuning, boss loot that really falls, roads in each zone's look, the Broken Keep's low walls. Card below.
- **2026-12-07 — D6.** Co-op: 1-4 heroes per party on its own room server, personal loot, party scaling, the lobby,
  party frames, reconnect. Card below.
- **2026-12-07 — D5.** Act 1 to its end: Rookwood's caves, Bleakmoor, Cragpass, the Broken Keep and its lord, camps and quests,
  the quest log, gear for the later slots. Card below.
- **2026-12-07 — D4.** The barrow, Rookwood, the world map, ranked passives, the ring choice, floor cards, the level-up
  card, a sound pass, outlined monsters outdoors. Card below.
- **2026-12-06 — D3.** Odile the enchanter (disenchant, enchant), the strongbox, the Mill Fields, the character sheet,
  a roomier outdoor camera, toasts beside windows. Card below.
- **2026-12-06 — D2.** Millbridge, the reeve / smith / healer, buy / sell / gamble, reward choice, the cellar and back.
- **2026-12-06 — D0 + D1 (round 0).** Plan, docs, rules (slots, pools, tiers, ranks, zones, briefs) + 17 tests, the
  top-down client on Oathwild's sim and render modules, portraits in frames and dialogs.

## Round D8b card (2026-12-09, polish)

- **Phone buttons:** Return / Go deeper (and the old return button) sit above the skill bar in touch play (254 px up; 104 px
  on a narrow mouse screen); `d8-flow` checks they touch none of the skill bar, draught, experience bar or sticks.
- **Guardian spot** (`deep.js guardianSpot`): in front of the hero (its facing first, then wider), 7-10 m, walkable, in sight,
  never closer than 6.5 m (a narrow place: the farthest clear spot in sight, 4-6 m); always a hero (in a party the one who made
  the kill when that was a hero, not a pet). `deep.test`: 7 depths × room hearts × 4 facings, all in sight on the walk, 80 %+
  within 60° of straight ahead.
- **Past the cap** the health / damage shares compound (+8 % / +6 % a depth, was added) and the depths 1-21 shares are steeper
  (monsters above level 10 grow 16 % / 14 % a level, +3 % / +2 % a depth): the sim's expected gear is now one steady model (magic at
  your level to depth 5, then rare two item levels under the depth's) and the old one's jump at the cap made depth 30 look easy.
  Toughness against the expected hero (seconds to bring a guardian down × the share of your health one blow takes, every class and
  guardian): depth 1 4.0, 11 7.2, 21 16.8, 25 24.4, 30 31.7, 35 53.3, 40 90.5, 50 276 — `deep-sim.test` holds 21 < 25 < 30 < 35 < 40.
- **Why the mage, rogue and bard lost:** the sim played them badly. It put every attribute point into the main attribute (health is
  mostly Constitution, ~45 a point at level 30; a level-30 mage had 264-1,001 health on gear luck), never ranked a passive, and cast
  nothing while backing off. Now it alternates main / Constitution, ranks passives from starter rank 8, and fires instant skills
  (nova, blast, blink) while backing off. Then a real gap was left: deep rare gear's added damage, attack speed and on-hit lines
  pay per hit, so at depth 30 a mage did 4.4 k damage a second to a rogue's 39 k (even at level 10). Deepmark's own fix
  (`ranks.json levelPower`, Oathwild unchanged): a mage's damaging spells +10 % a level from 10 (11 k at depth 30).
- **Results** (`deep-sim`, 2 fights per guardian per depth): every class beats every guardian at least 2 of 6 over depths 1 / 11 / 21
  (mage: gaoler 3, maw 4-5, herald 3-4; everyone else 6/6 or close). Past the cap the mage falls off first (depth 30: 1 of 6, 40: 0) —
  the depths are meant to stop somewhere. Act 1 (`boss-sim 6`): every class 2+/6 against every boss; Lord Hadric still the hardest
  (36 of 48); rogue 3, mage 2, bard 3, shaman 4 of 6 against him.
- **Guardian words:** four lines per phase per guardian, picked by its name (named anew each depth), the same on every page.
- **Checked:** unit tests 95/95 (`deep.test` 10, `deep-sim.test` ~4 min, `boss-sim.test`); Oathwild untouched this round; game-lint clean;
  `d8-flow` phone 18/18 + desktop 18/18, 0 console errors (the new no-overlap check; the guardian rose 7.9 m from the hero);
  `coop-flow` all ok, 0 errors on both pages, with the new depth leg (same depth and seed, one bar of 30, B's kills raise the
  guardian on both pages, its bar, it falls, each hero notes the depth, B's own reward on its floor, Go deeper, back up). Shots:
  `shots/d8/`, `shots/d6/` (07-09 the depth).
- **Not checked:** a real phone or controller; two real people over the internet.

## Round D8 card (2026-12-09)

- **Play:** after the act: `?go=town&cls=warrior&town=7&lvl=14&open=1&best=4` — Ione the stone-reader by the waystone, her talk,
  "Show me the way down"; straight down: `?go=deep&cls=mage&lvl=13&depth=3` (or `?go=1&cls=mage&depth=N`, any depth).
- **The numbers** (`data/world.json endless`, illustrative): depth 1 = levels 10-11, 2 floors × 5 rooms; depth 21 = 30-32; from there the
  level stays and health / damage climb +10 % / +8 % a depth; item level 10 + depth − 1 with no ceiling. Bar goal 60 % of the
  depth's worth (~25-65 kills' worth). Swift = 4 min + 2 a floor.
- **The depth sim** (`node tests/deep-sim.mjs 4`, 4 packs + 4 guardians per class; wins of 4 guardian fights, warrior ranger
  rogue mage cleric druid bard shaman): depth 1 (heroes 11) 4 4 4 2 4 4 4 4; depth 11 (21) 4 4 3 1 4 4 4 3; depth 21 (30)
  4 4 3 0 4 4 2 3; depth 30 (30, rare gear) 4 4 4 2 4 4 4 4. Guardians take 10-225 s; packs 8-100 s.
  Before the stat-level scaling a straight level-30 skeleton had 719 k health (hero 1.6-6.3 k damage a second): unbeatable.
- **Checked:** unit tests 92/92 (`deep.test` 8, `deep-sim.test` ~60 s, `net.test` 8 with the D8 room test, `boss-sim.test` and
  every act-1 test unchanged); Oathwild rules + world 656 pass, 0 fail (its `proficiency.js` `reqIlvl` option); game-lint clean.
  Browser: `d8-flow` desktop 1707×791 + phone 390×780, 17/17 each, 0 console errors (Ione, her talk, the window, the stepper's
  limit, depth 3, the bar, the guardian and its boss bar, its loot, the record, Go deeper, back to town, `?depth=3/7`); worst
  frame in depth 3: 53 ms desktop, 72 ms phone. Pictures: `shots/d8/`.
- **Not checked:** a real phone; a real controller in the window (every control is a button the UI Kit's navigation reaches;
  only keys were tried); two real people in a depth over the internet (the room test drives the room; `coop-flow` not rerun).
- **Weak spots:** the sim's mage is fragile at every depth (0 of 4 guardians at depth 21, as against Lord Hadric); past the cap
  the sim's rare gear makes depth 30 easier than depth 21 — the pastCap shares may want to be steeper; the guardian rises where
  the last kill was made, so a hero who runs on may meet it a few metres off; the guardians' words are the same each depth (only
  the names change); acts 2-3 do not exist yet, so depths 1-20 are also the levelling road from 12 to 30.

## Round D7 card (2026-12-09)

- **Play:** `?go=bleakmoor&cls=mage&lvl=7&open=1` (walk east past the bridge: the sunken mound "The Drowned Hold" south of the
  road at ~84 %) or `?go=1&zone=bleakmoor&cls=mage&lvl=7` straight down; `?go=cragpass&cls=ranger&lvl=8&open=1` (the mine
  mouth "The Old Pass Mine" past the waystone) or `?go=1&zone=cragpass&cls=ranger&lvl=8`; the Broken Keep's low walls:
  `?go=broken-keep&cls=warrior&lvl=9&open=1&at=barrow`.
- **The boss sim, before → after** (6 fights each, wins of 6 per class: warrior ranger rogue mage cleric druid bard shaman):
  troll under Rookwood 2 0 1 0 2 0 0 0 (of 3) → 6 6 5 3 6 6 6 6; Sir Corvin (new) 3 0 1 0 1 0 0 0 (of 3, untuned) → 6 6 4 6 6 6 5 6;
  Grummoch (new) 3 1 2 0 3 3 1 0 (of 3, untuned) → 6 6 4 6 6 6 6 6; Lord Hadric 0 of 3 for every class → 6 6 2 3 6 6 3 4 (29 s
  to 87 s to kill on average per class; the act boss stays the hardest; numbers from `node tests/boss-sim.mjs 6`). A fragile class (rogue, mage,
  bard) still loses some fights against Lord Hadric at level 10 without dodging more than 60 % of his marked blows.
- **Checked:** unit tests 82/82 (`boss-sim.test` ~75 s; `net.test` 7: the new dungeons through the room — the
  page's plan, the designed boss and his fight, in and out by the zone's door; `d5.test` quest list updated); House Kit 100/100;
  Oathwild rules + world 656/656. Browser: `d7-flow` desktop 1707×791 + phone 390×780 (roads in every zone's look, the mound →
  the Drowned Hold, Sir Corvin's bar + phase two, the herd-horn + his piece where he falls, the mine mouth → the Old Pass Mine,
  Grummoch, Tobin Pell bound inside, the keep's low walls, the world map), 0 console errors, worst frame 19-22 ms desktop, 20-39 ms phone in the new
  places; `coop-flow` all ok, 0 errors both; `look.mjs` 0 errors desktop + phone; `contrast.mjs --only cragpass`
  pass (3.35:1 worst desktop, 4.08 phone, on the new pale road; the darker flagstones tried first failed at 2.16). game-lint
  clean. Pictures: `shots/d7/`.
- **Not checked:** a real phone; the new dungeons with a real party over the internet (the room test builds them, runs the
  designed fights and moves a party in and out; the two-page co-op flow still runs through the granary cellar).
- **Weak spots:** the sim's player is Oathwild's balance bot (no potions bought between fights, no stash, no kiting with
  slows); the cut walls inside the Broken Keep show their sun shadows as dark tops (the shadow pass still sees the full
  walls).

## Round D6 card (2026-12-07)

- **Play:** two tabs (or a desktop and a phone): http://localhost:8401/prototypes/deepmark/ → Play with friends → Start a
  party; the other joins with the code or the invite link. The room server must run: `node prototypes/deepmark/server/main.mjs`
  (8710; `--https-port 8711` for the https pages). On games.radgh.com once the lead has deployed it (below).
- **Checked:** unit tests 77/77 (`net.test` 6: scaling, the same dungeon as the page, the leader, personal loot + shared XP,
  frames, a real server through sockets with join / sync / leave / reconnect); Oathwild rules + world 653 pass (nothing in
  Oathwild changed). Browser: `coop-flow` desktop 1600×860 + phone 390×780 at once, 21/21, 0 console errors on both (lobby,
  start, join by link, the same Millbridge, each sees the other walk 6.5 m, party frame portrait, the pill, the Party window
  QR, a non-leader's door refused, the same cellar and seed, each kills next to the other, each page sent only its own drops
  (desktop 3 drops / 1 item, phone 4 / 4, no item to both), B's XP, B reloads mid-cellar and is back in the same cellar, the
  leader leads home, B leaves). Solo unchanged: `town-flow` 13/13, `d5-flow --only boss` (the boss fight now on
  `js/rules/bossfight.js`) 5/5, `d3-flow --fields` 6/6, all 0 errors; WebKit iPhone 13: title + Millbridge in play, import map
  first. game-lint clean, prepublish-check pass (44 modules, all reached), `go-live --check deepmark` pass (listing + every
  file the server imports is in its droplet release). Server: boots in ~50 ms, ~90 MB with two parties, 20 steps a second.
  Pictures: `shots/d6/`.
- **Not checked:** a real phone over the internet (ping was 1 ms on this PC: the prediction's corrections at 80-150 ms are
  untested by hand), a real controller in the lobby (it is plain buttons + the UI Kit's pad navigation; typing a code needs a
  keyboard — the recent list and the invite link / QR are the pad's ways in), four heroes at once, the act boss with a party.
- **Weak spots:** your own roll, leap or charge is shown on the server's clock (a ping late) rather than predicted; casting
  slows the predicted walk by a guess (0.55) until the server's correction; monsters and friends are drawn on the snapshot
  clock with a small queue (no extra delay buffer), so a jittery connection shows small hitches; the hero record is trusted from
  the page (fine for friends, not a ladder); the leader alone moves the party (a friend at another door is told so); a party
  restart (server deploy) ends every party; party scaling is set when a place fills (a friend who joins mid-cellar does not
  toughen it). In the headless desktop shots the warrior's dark armour reads faint in town (the same in the D2 shots).

## Going live with co-op (for the lead)

1. RGS repo (committed, NOT pushed): `server/units/deepmark.service`, `update_deepmark` in `server/rgs`, bootstrap, status
   lines, `games.json` deepmark `"server": { unit: deepmark, port: 8712, ws: /ws/deepmark }`. Push it.
2. `cd /d/playground/playground && tools/go-live.sh deepmark` — publishes the page and, because games.json now has a
   `server`, runs `rgs update deepmark` on the droplet (builds the release from the snapshot, `npm ci`, starts the unit on
   127.0.0.1:8712, health check, rolls back if it does not come up).
3. First time only: `cd /d/playground/rads-game-server && tools/deploy.sh` (the site step) so Caddy gets the `/ws/deepmark`
   route; then `tools/deploy.sh status` shows `deepmark: ok`.
4. Check: two browsers on https://games.radgh.com/deepmark/ → Play with friends.

## Round D5 card (2026-12-07)

- **Play:** http://localhost:8401/prototypes/deepmark/ (dev; the lead publishes). Straight to a zone for a look:
  `?go=bleakmoor&cls=warrior&open=1&lvl=6` (also `rookwood`, `cragpass`, `broken-keep`); the act boss:
  `?go=1&zone=broken-keep&cls=warrior&lvl=10`. J opens the quest log.
- **Checked:** unit tests 71/71 (`d5.test` 11 + the earlier ones); Oathwild rules + world 653 pass (the `gearSlots` /
  `tabardLayer` hooks and the extra-slot armour line; Oathwild sets none); Icon Kit 37 pass. Browser, desktop 1707×791 +
  phone 390×780, 0 console errors: `d5-flow` 20/20 each (the camp's "!", a quest taken in talk, the quest log, the map's
  marks, the beast → "?", the cave mouth → the Rook Caves → Elsie freed, the three zones, the keep's cellar door, Lord
  Hadric's three phases and loot, pauldrons on a level-20 hero), `d4-flow`, `d3-flow` and `town-flow` 13/13 on both, `look`
  0 errors both. WebKit (iPhone 13 profile): title + Millbridge in play, import map first. First play in a cold browser
  (20 s walking in, no frame over 250 ms after the curtain): the Rook Caves 17 / 17 ms (desktop / phone), Rookwood 17 / 17,
  Bleakmoor 33-183 / 33-100 (two runs), Cragpass 17 / 17, the Broken Keep 17 / 17, the keep below 17 / 17, Millbridge 133 / 100 (as in D3).
  Contrast (`tests/contrast.mjs`, every new ground, both sizes, 0 errors): the Rook Caves dungeon floor 6.7:1 desktop / 3.6:1
  phone worst; Bleakmoor (pale outline) 3.35 / 3.31:1; Cragpass 3.04 / 4.28:1; the Broken Keep's hills (pale outline)
  4.56 / 3.49:1; the keep below 6.0 / 3.3:1. game-lint clean, prepublish-check pass (35 modules, all reached), go-live --check
  pass. Pictures: `shots/d5/` (+ `late-icons.png`), contrast in `shots/contrast/`.
- **Fixed on the way:** the first time a person (a camp's quest giver) went far from the camera, Tabard built their far body
  (its P3b far mesh) in play — one 870-880 ms frame in Rookwood, Bleakmoor and Cragpass; now built behind the loading curtain
  (`play.js`, not in town: its first walk measured as before). The paper doll shows only the next locked slots (the next two
  or those within 8 levels): with seven later slots open to drop, a new hero's doll pushed the bag off a phone's screen
  (`town-flow` drag check).
- **Not checked:** a real phone, a real controller (J has no pad button: the quest log is on Start → Quests); sound by ear;
  the boss fight's balance — no per-class boss sim yet (his numbers: the Deep King's health scale, the phases' steps are
  first guesses); the quests' rewards over a real play-through.
- **Weak spots:** the cave mouth model reads blue-grey against the mossy hump (it is the Dungeon Kit's painted piece as is);
  Bleakmoor's road and Rookwood's path are the House Kit's dark red cobbles ("earth"); a camp's fire is two flickering cones
  (no light, so no new shader); the ruined keep is shrunk (0.62, two storeys) so it does not fill the screen from above —
  its walls between the camera and the hero still use the round see-through window, not a clean cut; Bleakmoor's and
  Cragpass's own dungeons are later parts; trinkets show a ring / necklace picture (they have no Tabard piece); first loads
  of Rookwood are ~7 s longer (the camp and the far bodies built behind the curtain).
- **Guessed:** every name (the Rook Caves, Hob Ashby, Elsie Brand, Wenna Cray, Warden Osk, Lord Hadric the Oathless, the
  named beasts), the zones' layouts, packs and air, which zone opens on what, the boss's phases / thresholds / adds / loot
  weights, the quest chain and its rewards, the later slots' bases, armour numbers and Tabard looks.
- **Not yet played by a person.**

## Round D4 card (2026-12-07)

- **Play:** http://localhost:8401/prototypes/deepmark/ (dev; the lead publishes). The barrow mound is off the road in the
  Mill Fields a little before the brook; clear it and the road east opens to Rookwood. M opens the world map.
- **Checked:** unit tests 60/60 (world 5, passives 5, fields 9 + the earlier ones); Oathwild rules + world 650 pass (the
  `modsLayer` hook). Browser, desktop 1707×791 + phone 390×780, 0 console errors: `d4-flow` (barrow down and out, the
  road to Rookwood, its packs at levels 4-5 with a named elite, its waystone, the map and waystone travel, the level-up
  card, passives, the ring choice, a floor card, sound cues + sliders), `d3-flow` 15/15 each (now travelling by the map),
  `town-flow` 13/13 each, `look` (frames worst 17 ms). WebKit with an iPhone 13 profile: title and Millbridge in play,
  import map first. First play in a cold browser: Rookwood worst frame 17 ms desktop and phone (load 15 / 12 s, ~250 trees),
  the barrow 17 ms both (12 / 11 s); no frame over 100 ms after the curtain. Contrast (`tests/contrast.mjs`): cellars,
  caverns and the barrow ≥ 3:1 on both sizes (barrow worst 5.4 desktop); the Mill Fields before: bodies only 1.9-2.0:1
  (passing by being 0.3 brighter — the pale ghosts), after: the outline 3.7-7:1 desktop / 5.9-6:1 phone; Rookwood 3.2-8.4:1.
  game-lint clean, prepublish-check pass (30 modules, all reached), go-live --check pass. Pictures: `shots/d4/` (before /
  after monsters in `shots/d4/before/` and `after-*`).
- **Not checked:** a real phone and a real controller (the ring buttons, sliders and the pad's floor card driven by script
  only); sound by ear (headless browsers play nothing: the test checks which cues fire); whether the passives' numbers
  feel right over an hour (first guesses in `data/ranks.json passive`).
- **Lead review fixes (2026-12-07):** Rookwood from above — a tree standing nearer the camera than the hero, or with its base
  in an oval round the hero, now loses its crown WHOLE and cleanly (no dither speckle, no giant leaves in front); the
  crowns beyond frame the edges; the wood's light calmer (less yellow). Outlines — one silhouette per character (every
  part pushed out from the character's middle), 3 px desktop / 2.5 px phone, dark warm brown, bodies in their own colours
  (no glow in the fields; Rookwood's dark floor keeps a little glow and a pale outline). Before / after: `shots/d4/before/`,
  `shots/d4/review/`.
- **Weak spots:** the barrow mound reads only faintly from the high camera (a 4 m hump on matte grass; the standing stones
  and the door carry it); in Rookwood the canopy window is a soft oval — big trunks just outside it can still sit at the
  screen's edge; trunks nearer the camera than the hero are cut at 5 m (stumps with branch ends); Rookwood's caves, Bleakmoor and beyond are on the map as later parts.
- **Guessed:** the barrow template (rooms, roster, boss and names), the mound's place (40 % along, 15 m off), Rookwood's
  layout and packs, the named beasts' names, that the barrow opens Rookwood, two passives a tree and which ones, the
  passive rank curve (1x / 5x / 8x / 11.5x), the sound cue choices, a 4.5 px outline (dark in the fields, pale gold in
  the wood).
- **Not yet played by a person.**

## Round D3 card (2026-12-06)

- **Play:** http://localhost:8401/prototypes/deepmark/ (dev; the lead publishes). Odile stands by her table east of the
  square; the strongbox at the street's edge by the inn; the road to the Mill Fields leaves past the waystone and the
  cart (east end).
- **Checked:** unit tests 46/46 (`node --test prototypes/deepmark/tests/*.test.mjs`: enchant 6, fields 5, sheet 3, town 10
  + the earlier ones); Oathwild rules + world 650 pass; House Kit 91 pass. Browser: `tests/d3-flow.mjs` desktop + phone
  15/15 each, 0 console errors (disenchant, the rare-piece question, add a line, strongbox, sheet, a toast beside a
  window, the road out, a fight, the waystone found, waystone to town and back); `tests/town-flow.mjs` 13/13 both;
  `tests/look.mjs` 0 errors both (frames worst 17 ms); first play in a cold browser — fields: worst frame 17 ms desktop
  and phone (load 15 / 12 s), town: 150 ms desktop / 117 ms phone (D2: 117 / 100; the townsfolk now show further out with
  the roomier camera); contrast in the fields: every monster kind at 3 spots on both sizes at least 0.3 brighter than
  the meadow (before the outdoor glow: 1.6-2.5:1, every spot failing); game-lint clean, every module reached,
  prepublish-check pass, go-live --check pass. Strict screen walk (`node tools/walk-screens.mjs deepmark --strict`, its
  first full run): the new sheet, enchanter (both tabs) and strongbox pass on desktop and phone, and so do the bag and
  talk now that the HUD steps back while a window is open (156 problems → 48). Pictures: `shots/d3/`.
- **Not checked:** a real phone and a real controller (d-pad right opens the sheet; driven only by script), sound,
  whether the enchanting costs feel right over a real hour of play (numbers are first guesses in `data/enchanting.json`).
- **Still broken / weak:** in the sunny fields the monsters' glow makes them read as pale, almost white shapes on their
  red rings (it is what lifts them off the bright meadow; `foeLiftOutdoor` / `foeRimOutdoor` on the tuning panel);
  small ground-cover plants still lean over the road's edge in places; the road is the House Kit's dark cobble look
  (same as the town's lane); the town's first walk is a little heavier than in D2 (150 ms worst on desktop). The
  strict walk's 48 left are older: 11 px key badges on the HUD buttons and skill slots, the title text counted under
  the What's new / credits / report boxes, and the walk's own menu step timing out on the title (round 0 never ran it).
- **Still to do:** ranked passives, ring compare on touch + pad polish, hover cards on the floor, the level-up card naming
  new skills, a sound pass, the fields' own dungeon and Rookwood (D4).
- **Guessed:** Odile's name, look (scholar's clothes) and table spot; materials' names (arcane dust, glimmer shard,
  starheart); lines a rarity may carry (3 / 5 / 7); add / replace pick evenly among the possible affixes; a skill line
  is its own switch for a starheart more; the strongbox by the street's edge (not the inn's door: street houses stand
  in front of it on most seeds), 40 pieces; the fields' layout (200 m road, four fields, the brook at 52 %), the six
  packs and their groups, elites from 60 %, the named elite's names; the cellar kept at the town's edge; waystones link
  only once found; the camera 22 % further back outdoors; attribute points spent by hand from now on (old saves too);
  C / d-pad right for the sheet, and on a phone the hero's own portrait opens it (three corner buttons stay).
- **Not yet played by a person.**

## Round 0 card (2026-12-06)

- **Play:** http://localhost:8401/prototypes/deepmark/ (dev; not on stable or games.radgh.com yet — the lead decides).
- **Checked:** rules 17/17 (`node --test prototypes/deepmark/tests/*.test.mjs`); Oathwild's rules + world suites 650
  pass with the shared-code options in; browser look desktop 1366×820 + phone 390×780: 0 console errors on both, W
  walks straight up the screen (100 % along "up"), a real fight with kills and drops, bag / skills / talk / menu
  opened, frames median 16.7 ms worst 17 ms, no sideways scroll (shots in `shots/`); game-lint clean;
  prepublish-check: all checks pass (16 modules, all reached).
- **Not checked:** a real phone (touch sticks driven by script, not fingers; portrait build time on an iPhone), a
  controller (pad code written, no pad attached), sound, the strict screen walk (`tests/walk.mjs` written, not run —
  the heavy-job lock was busy with other helpers' runs most of the session), whether it is fun.
- **Balance (lead review):** `tests/pack-sim.mjs` — a level-1 hero of every class against the first room's pack of 12
  generated cellars, with a simple bot that never rolls: 11-12 of 12 won per class, 0-0.5 draughts on average
  (`packScale` 0.45 health / 0.6 damage; ordinary packs led by a thug, the chief only as named or boss; the rogue starts
  with Fan of Knives, an area skill). `tests/pack.test.mjs` holds it. **Still weak:** the scripted browser look drops a
  mage beside several packs at once and it can fall there. Loot steering can still hand a mage leather (25 % of rolls
  are open on purpose). The first portrait of a session costs ~0.15-0.5 s (shader build) — not yet warmed behind the
  loading curtain. `Report a bug` saves on the device until `deepmark` is on the RGS API's report list (at go-live).
- **Still to do:** rounds D2-D6 in `docs/PLAN.md` §9 (sheet, ranked passives, hub, outdoor zones, act 1, co-op,
  endless deep). Nothing the lead asked for round 0 is left out: ranked skills, the rank-up screen and +skills drops are
  in round 0.
- **Guessed:** the name Deepmark ("Delve" is banned); every number in slots / bands / tiers / ranks / packScale /
  camera; one class per hero; loot on the floor; auto attribute points; the scout Tess and the zone and hub names.
- **Not yet played by a person.**
