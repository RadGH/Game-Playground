# Deepmark

**Status:** 2026-12-06 round D3 — **Odile the enchanter** in Millbridge (break magic pieces into arcane dust, glimmer
shards and starhearts; add a line, roll a line's number again or replace a line — only ever what the piece's level could
roll, every outcome and cost shown first), **the Mill Fields** (the first outdoor zone out of the town's east road:
fenced fields, a brook and bridge, six packs at levels 1-2, a waystone that links back to town), **a character sheet**
(attribute points by hand), **a strongbox** by the inn, a roomier camera outdoors and no toast over a window. Earlier: D2
(Millbridge, trade, gambling, reward choice), D1b (built behind the loading screen), round 0 (the top-down descent).
**Play:** dev http://localhost:8401/prototypes/deepmark/ (LAN http://192.168.1.111:8401/prototypes/deepmark/; https
for a controller: https://192.168.1.111:8441/prototypes/deepmark/). `?seed=N` repeats a dungeon; `?depth=N` tries a
depth of the endless deep early (its scaling, round D6); `?go=1&cls=mage` skips straight into a cellar, `?go=town&cls=mage` into Millbridge, `?go=fields&cls=mage` into the Mill Fields (`&at=waystone` by its waystone) (tests); `?town=N` picks the world seed; `?zone=rookwood` goes down that zone's dungeon (tests).
**Next:** round D4 — the Mill Fields' own dungeon and Rookwood past the fallen trees (act 1's zones), ranked passives,
the ring compare on touch + controller polish, hover cards on the floor, the level-up card naming new skills, a sound
pass; the rest of `docs/PLAN.md` §9.
**Parked:** item professions other than enchanting (owner); co-op (round D5, on Oathwild's server code); the endless depths
(round D6, `docs/PLAN.md` §8).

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
| World map + scaling | `js/rules/zones.js`, `data/world.json` | acts → zones → generated dungeons, rising levels; the endless depths' scaling (no ceiling) |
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
| Character sheet (D3) | `js/client/sheet.js` | Oathwild's sheetOf: attributes (points by hand, where each point comes from), body, defence, attack, magic; Deepmark's ranks and +skills |
| One place runner | `js/client/play.js startPlace` | a cellar or a town: the same hero, sim, input, camera, bodies, loot; the place gives ground, sight, paths, people, spots |
| Page | `js/client/main.js`, `index.html`, `css/deepmark.css` | title, hero creator, loading, every input, settings, controls, What's new, credits, Report a bug |

Small options added to shared code, Oathwild unchanged (its rules + world tests: 650 pass; round D3 added the House Kit's `strongbox` and `enchanting-table` pieces, nothing else shared): `oathwild/js/rules/spells.js`
exports `scalePower`; `classes.js castRow` asks `rules.rankLayer`; `client/render/dungeon-draw.js` takes `roof: false`;
`client/render/loot-bags.js` exports `makeGlow`; Tabard `js/portrait.js` takes any posed model (`{ group }`).

## Controls

Mouse: left click walks / attacks what is under it (hold to keep going, Shift = attack in place), right click = the
chosen skill at the cursor (Shift-click a skill on the bar to choose it). Keys: WASD (W is up the screen), 1-6 skills,
Space attack, Shift roll, Q draught, E pick up / talk / use (the cellar door), Alt every item name, I bag, K skills, C character, R return to Millbridge from a cellar or the fields, Esc menu. Click (or tap) a person or their name to walk over and talk. Controller: left
stick walks, right stick aims, RT attacks, X / Y / RB / LB / LT skills, B roll, A pick up, d-pad draught / bag /
skills / character, Start menu. Phone: left stick walks, right stick aims and attacks (a tap swings at the nearest foe), skill bar
above, roll and pick-up buttons, a tap on the floor walks there. Rebind on Menu → Controls.

## Tests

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
- `tests/walk.mjs` — the strict screen walk (`node tools/walk-screens.mjs deepmark --strict`).

## History

- **2026-12-06 — D3.** Odile the enchanter (disenchant, enchant), the strongbox, the Mill Fields, the character sheet,
  a roomier outdoor camera, toasts beside windows. Card below.
- **2026-12-06 — D2.** Millbridge, the reeve / smith / healer, buy / sell / gamble, reward choice, the cellar and back.
- **2026-12-06 — D0 + D1 (round 0).** Plan, docs, rules (slots, pools, tiers, ranks, zones, briefs) + 17 tests, the
  top-down client on Oathwild's sim and render modules, portraits in frames and dialogs.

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
