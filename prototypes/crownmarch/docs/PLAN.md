# Crownmarch — plan (R0, 2026-12-17)

**Pitch.** A co-op strategy game for any number of people (owner D2) on one big map. Each player is either an **empire**, growing a town
from a camp of huts through twenty ages with roads, walls, gates and towers, or a **hero**, a blank adventurer who
levels up, learns weapons, forges gear and runs quests. Together they hold off waves from **the Black Keep**, an
enemy fortress that gets stronger the longer the game runs, and finally storm it. Sessions are long: the world is
saved on the server, towns keep growing, and anyone can drop out and come back to the same seat.

The design follows the owner's reference map (kept private in `D:\playground\references\heroes-and-empires\`; the full
read is `ANALYSIS.md` there). We keep its underlying systems and its numbers; every name, picture, piece of text and
the map itself are ours. Where the reference leaves something unknown, the value below is marked **ours**.

Genre mix (`docs/genres/`): **real-time strategy** leads the camera, orders, army and enemy waves; **city builder**
leads the town (roads first, houses that grow, comfort buildings with a visible reach); **co-op** leads the session
(shared win, seats kept, bots); the **hero** half follows our action-RPG rules (Oathwild abilities, areas not bullets).

---

## §0 Owner rulings

### The request (2026-12-17, verbatim)

> Here's a map from warcraft 3 called heroes and empires. I want you to build a game just like it with our tabard
> system, a pre designed map or random map, enemy fortress to take over, play as civilization or hero on a big map and
> level up. Building system should be similar, grid and walls and roads are importance in the game. Multiplayer co op
> with rejoin. Long game sessions with evolving towns and technology. Redesign things but keep the under lying systems
> similar. Adapt things to our engine and the models we have available. Use numbers and events from the map to have
> similar progression, upgrades, etc. If you are unable to interpret the map stop and tell me, do not make assumptions
> or pick the wrong map

**The map was read completely** (R0): the whole trigger script, all object data, terrain, pathing. What it does not
contain (Warcraft 3's built-in defaults and engine rules) is listed in ANALYSIS.md "Gaps"; each such value below is
marked **ours**.

### The lead's defaults (from `agent/crownmarch-checklist.md`, said to the owner)

- Name **Crownmarch** (working name). No name, text, art, sound or terrain from the reference; its proper names get
  our own; generic words (Swordsman, Catapult, Town Hall) are fine.
- **Both ways to play in one session**, as the reference does: Empire and Hero. **Any number of people** (owner D2; phones); bots
  fill seats.
- **A hand-made main map first**, random maps later from the same recipe. The reference terrain is studied only for
  size, distances and counts.
- **Strategy camera** (angled, pan / zoom / turn) with select-and-order; heroes ordered the same way (a hands-on mode
  later). Phone first, keys + mouse, controller.
- Armies drawn with **Fellhost's three-tier army**; buildings, walls, gates and towers from the **House Kit**;
  placement on a **grid** like the Build Kit; roads with the **Net Kit** / Realm Kit edits.
- **Own room server** (ports 8730–8733), the server runs the game; rejoin with a seat token; long sessions saved on
  the server and resumable.
- **No paid fal.ai** unless named to the owner first.

### Owner rulings 2026-12-17 (his answer to D1–D11)

> "New models for futuristic / Online co op. Bots optional. / Killing the boss is victory / Any number of players /
> Everything else good"

| # | Ruling | What it changes |
|---|---|---|
| D1 | **The full ladder to the future ages, with NEW models made for the futuristic ages** — future soldiers, guns, vehicles and aircraft as needed: Tabard armour sets and weapon props for people, the Vehicle Kit / Blender for machines; fal.ai for characters only, and any paid fal job named to the owner first. | Ages 1–20 follow the reference's history (stone → future), not the "magic and machines" default. R5 (ages 5–12) and R9 (13–20) carry the new art; the art list is under "Risks". The army cache and the phone cap on troop kinds (Performance budget) matter more: many more kinds. |
| D2 | **Any number of players.** | No seat cap anywhere in the design: seats are an open list in the sim (js/sim/sim.js `addSeat`), the server takes what joins. The practical limit is set by the room server and the phone budget, **measured and stated** (R4 tests 8 and 16 seats). |
| D3 | **Online co-op; bots optional.** | A lobby setting fills empty seats with bots or not; solo stays possible. No rivals mode. |
| D4 | **Killing the boss is victory.** | A shared win screen; no take-over step (R8 drops it). The session may still carry on after the win screen. |
| D5–D11 | **As recommended**: heroes ordered like units, 800 levels, the reference's timers with a pause when empty, the caretaker bot, a 1.6 km map, the two late wonders with our look, desertion to the Rebels. | — |

### Open decisions as asked (answered above; kept for the record)

| # | Question | Recommended default | Other options |
|---|---|---|---|
| D1 | **How far do the ages go?** The reference runs from the stone age to the far future (guns, tanks, planes, rockets). Our models are medieval: no firearms, no modern vehicles. | **History up to the age of guilds (ages 1–9), then a "magic and machines" ladder (ages 10–20)**: clockwork, steam, lightning, skyships, star-forged arms. Same 20 steps, same costs and unlock rhythm; late units keep their jobs (fast armour, flyers, long-range guns, bombers) with looks we can build. | (b) real history to the future, like the reference — the biggest art job (guns, tanks, aircraft, modern buildings); (c) stop at a medieval ceiling and make the 20 ages smaller steps. |
| D2 | Players per session | **8 humans** + bots in empty seats | 10, as the reference |
| D3 | Co-op only, or players may fight each other? | **Co-op**: everyone is on one side; the win is shared. Giving food and trade points and sharing control stay. | A "rivals" setting later with war and truce (the reference has them). |
| D4 | What does "take over the fortress" mean? | Killing the end boss **wins the session**; the Black Keep's walls and towers then **change hands to the players**, and the session may carry on (a victory screen, then "keep playing"). | The win ends the session. |
| D5 | Hero control | **Ordered like any unit** (tap to move, attack, cast) | A hands-on third-person mode later (Oathwild style) as its own round. |
| D6 | Hero levels | Keep the reference: **800 levels**, 8 weapon skills to 100, class skills every 10 levels | A shorter ladder (100 levels, 10 points a level). |
| D7 | Session pace | **1× the reference's timers**, and the world **pauses when everybody has left** | A "slow" pace (all timers × 2) for week-long campaigns. |
| D8 | Away players | A **caretaker bot** keeps an away player's town fed, happy and defended, but spends nothing big | The town freezes while its owner is away. |
| D9 | Map size | **1.6 km square** main map (see §Map) | 2–3 km. |
| D10 | Late wonders (the reference's nuclear missile and black hole) | **Keep** as end-age wonders with our look (a falling star, a rift), friendly fire on | Leave out. |
| D11 | Defectors | Keep the reference: soldiers **desert to the rebels** when happiness falls below 200 | Soldiers just leave. |

---

## Names (ours)

The reference's proper names stay in the private reference folder (`references/heroes-and-empires/NAMES.md` maps each
one to the name below). Here only our names and what they stand for. All plain words; none on the banned list.

| What it is | Our name |
|---|---|
| The game | **Crownmarch** (working name) |
| The end boss, a ruler in his fortress | **the Iron Regent** |
| His fortress | **the Black Keep** |
| His guards / elite guards / court mages / siege engines / gate guardians / soldiers | Keep Guard / Crown Guard / Court Mage / Keep Catapult / Gate Warden / Keep Soldier |
| His general and adviser (boss helpers) | the Warmaster, the High Adviser |
| The computer rebel side (and soldiers who desert) | **the Rebels**; their bases: **rebel camps** |
| Rebel war-band leaders (5 wave heroes in the reference) | Rebel Captain, Grave Lord, Warchief, Hourkeeper, Dark Sage |
| The enemy strength that grows over time | **the Regent's Strength** (shown as a number and a bar) |
| The tower that makes the enemy stronger if left alone (random event) | **the Black Obelisk** |
| The two neutral towns with shops and quests | **the trader towns** (our map: Westford and Eastmere) |
| The mercenary seller | **the Captain** (sells mercenaries to Generals) |
| Hero shop currency | **trade points** |
| Empire resources | **gold, wood, food**; plus **people** (citizens), **happiness**, **power** |
| The five empire starting bonuses ("profiles") | Skyfleet, Iron Wheels, Foot Soldiers, Walls and Towers, Gatherers |
| Hero types | **Freelancer** (more XP), **Builder** (builds a camp), **General** (hires mercenaries) |
| Hero classes (7) | Warrior, Ranger, Necromancer, Monk, Cleric, Wizard, Trader (generic words) |
| Veteran ranks (6) | Veteran, Seasoned, Elite, Champion, Legend, Paragon |
| Difficulty (8) | Peaceful, Easy, Normal, Hard, Very Hard, Brutal, Savage, Impossible |
| Summoned undead servant (Necromancer) | Bone Servant |
| Class skills with coined names | Warrior's Might, Stone Skin, Battle Cry, Unholy Strength, Shield of Fear, Bond of Death, Holy Light, Holy Shield, Light Ray, Gold Strike, Gold Rush, Trade Flow, Coin Swarm; temple spells Blessing, Renewal, Fire Storm, Fire Rain, Temple Guardians (each checked against the banned list) |
| Late wonders | the Falling Star (missile silo), the Rift Engine (black hole) |
| Ages (20, default D1) | 1 Wild, 2 Hearth, 3 Stone, 4 Copper, 5 Bronze, 6 Iron, 7 Fort, 8 Knight, 9 Guild, 10 Crown, 11 Lantern, 12 Clockwork, 13 Steam, 14 Foundry, 15 Rail, 16 Spark, 17 Lightning, 18 Skyship, 19 Star, 20 Bright — each "… Age" |
| Creep families | named from our own monsters (goblins, bandits, the dead, orcs, ogres, trolls, wolves, bears, elementals, golems, drakes) |

Words avoided on purpose: the reference's coined unit and boss names, its real-war age names, a famous orc chieftain's
name, a demon title from the same publisher, any god's name, and the banned word for anger (so: Battle Cry).

---

## How each system works in Crownmarch, and what it is built with

"Kit" = an existing playground kit; **NEW** = must be built. Numbers are in §Numbers.

| Reference system | Crownmarch | Built with |
|---|---|---|
| **Start**: everyone at one spot; difficulty vote; Empire / Hero / random; profile or class + type; 600 s grace | Same flow as lobby screens (one screen per choice), the vote averaged as in the reference; grace period 600 s with a visible countdown | UI Kit windows + pad nav; room server lobby (Oathwild hub pattern) |
| **Empire start wagon** that drives anywhere and unpacks into 5 workers + 5 + 5 soldiers | Same; the wagon is an ox wagon (Tabard driver + Fauna Kit ox) and may jump a screen away (the reference's teleport) | Tabard, Fauna Kit; **NEW** wagon model (code-built, House Kit cart size) |
| **Grid placement** | Everything an empire builds snaps to a 4 m grid (Build Kit's size) with a ghost, its price and the reason when refused | Build Kit `check / snap` model + **NEW** RTS placement layer |
| **Roads** gate placement: a road must touch a road or a town hall; huts and foundations need a road beside them | Kept exactly. **Ours, added:** soldiers and workers move 1.5× faster on roads, and carts only use roads (owner: roads matter) | Realm Kit edits layer (`planRoad`), Net Kit road surfaces by age (dirt → cobbles → paved) |
| **Huts grow into houses** by population (mana), stepping up seven tiers by age, down below 40 % | Kept: a house's people grow every 7.5 s by the reference's formula; full + age allows → it rebuilds as the next tier (scaffold stage between) | House Kit houses per culture/age + staged construction (`setStage`); Schedule Kit folk |
| **Comfort buildings** (campfire, market, tavern, church, theatre, pool, lights) raise growth nearby; power plants lower it | Kept, with the reach shown as a ring before placing (city-builder rule) | House Kit landmarks (inn, chapel, market…) + **NEW** era pieces |
| **5-second economy**: food made and eaten, rations, tax, happiness, workforce sliders, gold, wood | Kept, formulas unchanged (§Numbers); one town panel with the bars and "next tick" | **NEW** empire sim (pure, seeded, server-run) |
| **Starving / desertion / power cuts** | Kept: starving kills soldiers and costs happiness; below 200 happiness soldiers desert to the Rebels; power short → powered buildings stop | Empire sim |
| **Workers chop trees**; wood cutting research raises the load | Kept; trees are real Tree Kit trees that fall and regrow (the reference's "grow trees") | Tree Kit, Realm Kit edits (felled trees), Crowd Kit |
| **20 ages** at the town hall, 10 s each, costs climbing | Kept: 20 ages, same costs; D1 decides the looks | Data tables; Tabard looks per age band |
| **Science lab**: one project at a time paid by science workers per 2 s; 16 lines; elite units unlocked by "tech" levels | Kept; a research screen like a tree of lines with progress bars | **NEW** research sim + screen |
| **Walls and gates** in 5 tiers; gates open and close (close refused if anyone is within 150) | Kept: walls are drawn as lines on the grid, towers snap onto them, gates open for your side (auto) and can be locked; tiers wood → stone → reinforced → iron → crystal | House Kit castle look as **NEW** placeable pieces (wall run, corner tower, gatehouse); Build Kit grid |
| **Towers** in six lines (21 towers) | Kept as six lines with our looks | House Kit tower pieces + **NEW** era tops |
| **Army** of ~75 units across the ages, unit lines, ranks by kills | Kept as lines with our looks; unit counters as a clear loop (G3); ranks Veteran → Paragon | Fellhost army tiers (near / mid / far), Tabard looks + factions, `vat-bake`; Crowd Kit spacing |
| **Supply cap** (75 per player) | Kept: 75 supply per player | Empire sim |
| **Hero**: blank stats, 8 weapon skills, class skill book every 10 levels, 10 lives, camp | Kept; abilities drawn as areas with Spell Kit looks (game standards §13–14) | Tabard hero, Oathwild ability looks + rules where they fit, Spell Kit, Icon Kit |
| **Hiring a hero** by an empire for 5–100 % of income | Kept (co-op glue between the two ways to play) | Empire sim + room server |
| **Items**: one armour, one helm, one weapon; shops paid in trade points; 6 bag slots | Kept; item cards with numbers (lessons rules 1–7) | Thousandvale/Emberveil item card + inventory to copy; Icon Kit item art |
| **Forging** from creep materials (rock, wood, herb, firestone, iron, gem), no chance, 15 steps per chain | Kept | **NEW** forge screen; Icon Kit materials |
| **Hero camp** (Builder): hideout, campfire, forge, library, traps, temple, tower (10 levels) | Kept | House Kit camp pieces (tents, cook fire), Build Kit pieces |
| **Creeps from 86 hidden spawners**, only while a hero is near, level from the enemy strength | Kept: spawn points on the map, 1–3 creeps every 90 s near a hero, each lives 120 s | Model Library + fal monsters through `dungeonkit/js/monsters3d.js`; Crowd Kit packs |
| **Quests** from town folk: slay a quest monster, potions, defend a camp, escort a cargo wagon; XP rewards | Kept; quest markers + edge arrows (lessons rule 67) | Schedule Kit townsfolk, **NEW** quest sim |
| **Random event every 56 s**: obelisk, rats, plague, baby boom, rebel equipment camp | Kept, with a warning banner and a map ping | Event sim, House Kit camp pieces |
| **Enemy waves** from the fortress after grace, sized by difficulty, hunting random players | Kept, with a warning before each wave (RTS rule "enemy-waves") | Fellhost army render, wave sim |
| **The fortress**: a boss with 400,000 life, a castle maze, 127 guards + rebels nearby, all respawn after 600 s | Kept as the Black Keep (House Kit castle, our own layout); the Iron Regent as a big Tabard figure in full plate (or a fal boss) | House Kit `castle` (keep, bailey, walls, gatehouse), Tabard sets |
| **Diplomacy** (war, truce, ally, share, ignore) | Co-op default (D3): share control, give food, give trade points; no war | Room server |
| **Chat camera commands** | Not needed: real camera controls | — |
| **Scoreboards** (empire 17 rows, hero 12 rows) | A town panel and a hero panel, each its own screen, numbers through `format.js` | UI Kit windows |
| **Teleport** (heroes to a spot near an allied unit a screen away; the wagon anywhere a screen away) | Kept as **Travel**: a hero jumps to any of your buildings or allies in sight, 0.25 s wind-up | Spell Kit look |

**Missing — must be built new** (in the rounds below): the strategy camera for a 3D map (phone first); tap / box select
and orders (move, attack-move, hold, patrol, gather, build, repair, garrison) with order markers and replies; a
command card for touch and controller; pathfinding for many units that knows walls, open/locked gates, roads and
buildings (flow fields + Crowd Kit steering); fog of war and a corner map with attack pings; the empire sim, research
sim, wave sim and quest sim; placeable wall / gate / tower pieces in the House Kit castle look; era looks after the
Middle Ages (D1); a room server for a long co-op world with autosave; seat bots and a caretaker bot; icons for
buildings, units, research, ages and resources (Icon Kit has none); a hand-made map file format the Realm Kit view can
show.

---

## Numbers (reference → Crownmarch)

**Kept** means the same number. **Rescaled** gives the reason. **Ours** fills a gap the reference doesn't contain.
Every number lives in `data/tuning.json` (game standards §12) so the owner can tune while playing.

### Distance, speed and time

| What | Reference | Crownmarch | Why |
|---|---|---|---|
| Distances (ranges, reach, map) | Warcraft units | **1 unit = 1/15 m** (ours) | puts the map at 1.6 km (D9); archer range 250 → 17 m, catapult 600 → 40 m, tower 750 → 50 m, hero sight 1,250 → 83 m |
| Move speeds | 150–522 | **speed ÷ 60 m/s** (ours): foot 200 → 3.3 m/s, horse 300 → 5 m/s, siege 150 → 2.5 m/s, hero 250 → 4.2 m/s | real walking pace for Tabard bodies; the march to the Keep is ~8 min on foot, ~5.5 min on roads |
| Road bonus | none (roads only gate placement) | **×1.5 speed on roads** (ours) | owner: "roads are importance" |
| Economy tick | 5 s | **5 s** kept | |
| House growth tick | 7.5 s | **7.5 s** kept | |
| Science tick | 2 s | **2 s** kept | |
| Grace period | 600 s | **600 s** kept | |
| Random event roll | every 56 s | kept | |
| Creep spawn near a hero | every 90 s, 1–3 creeps, live 120 s | kept | |
| Fortress respawn | 600 s per unit | kept | |
| Enemy strength +1 | every 500 − 3 × (difficulty timer) s (500 → 350) | kept | |
| Age research | 10 s | kept | |
| Build times | per building (5–30 s) | kept; **upgrades take their build time** (ours, G11; the reference swaps instantly) | visible construction |
| Session pace | — | 1× (D7) | |

### Empire

| What | Reference | Crownmarch |
|---|---|---|
| Start | +700 gold, +6,000 wood, 20,000 food, rations 6, tax 1, happiness 450, 5 workers + 5 club + 5 spear | kept |
| Food made | each farm `1000 + 500 × Grain Farming` per tick | kept |
| Food eaten | `people × rations² / 100` per tick | kept |
| Happiness per tick | `−20 + 6 × rations − 10 × tax`, 0–1000, 10 named bands | kept |
| Happiness events | house lost −10, anything lost −5, a kill +5, starving −50 | kept |
| Gold per tick | `5 + people×tax×H/5000 + commerce×H×6/3000 + commerce×H×tax/3000` (H = happiness/100) | kept |
| Wood per tick | `10 + industry/5`, plus chopping (load per trip 40 → 200 with the 9 wood-cutting levels; the untrained load is not in the reference — ours: 20) | kept |
| Workforce | sliders in 5 % steps: relaxing / industry / commerce / science | kept |
| House growth | `(happiness/250 + relaxing%/7.5 − 15) × 4` per 7.5 s + 0.8/s + comfort | kept |
| House tiers | 20 / 40 / 80 / 160 / 320 / 720 / 1,280 people at ages 1/2/4/6/9/13/18; down below 40 % | kept |
| New hut's people | ⚠️ not in reference | **5** (ours, G9) |
| Comfort reach | +0.16 / 0.32 / 0.48 per s within 500–1,000 (33–67 m); plants −0.8 | kept, strongest of each kind counts (ours, G10) |
| Starving | `1 + army/10` soldiers die, −50 happiness | kept |
| Desertion | happiness < 200 → `1 + army/10` soldiers join the Rebels | kept (D11) |
| House fire | 1 in 40 per player per 7.5 s after grace; fire department sends a fire crew | kept |
| Power | plants 2 / 10 / 15 / 25 / 50; users 1–100 | kept |
| Supply cap | 75 | kept |
| Hut | 250 wood; Road 1 gold + 5 wood; Farm 100 + 2,000; Town hall 100 + 1,000 (1,000 life) → 250 + 1,000 (5,000) → 1,000 + 2,500 (25,000) | kept (all building costs, life and armour from `buildings.json`; gaps G8 ours) |
| Hero pay | 5–100 % of income; every 50 s the hero gets `Σ income×pay/75 + 3×pay` XP and `Σ pay/25` trade points | kept |
| Profiles | Skyfleet +150 % attack speed / +100 % life to flyers; Iron Wheels +100 % / +75 % to armour units; Foot Soldiers +50 % / +50 % / +regen; Walls and Towers +50 % / +50 %; Gatherers +20 % food, gold, wood | kept (the reference's help text; its data is partly default — ours where it is) |

### Ages and research

| What | Reference | Crownmarch |
|---|---|---|
| Ages | 20; costs 50 g / 100 w (age 2) … 30,000 / 30,000 (age 20); total ≈ 125k gold, 169k wood | kept, per-age table in `data/ages.json` |
| Age unlocks | buildings, units, house tiers per age (`tech-tree.json`) | kept as a rhythm: each age opens 2–5 things; content per D1 |
| Science | workers = people × science %; each 2 s: progress `workers/20`, cost `workers/25` gold (only if affordable) | kept |
| Project size | `base + step × level`: weapons/armour/defence 300 + 600n (30 levels), regeneration 250 + 500n, health 500 + 1000n, precision 750 + 1500n (5), grain farming 250 + 500n (no cap), houses 500 + 1000n, wood cutting 500 + 1000n (9), building 200 + 400n, movement 300 + 750n, five tech lines 1000 + 2000n (10) | kept |
| Research effects | health/defence +25 % life per level, regen +40 %, precision +50 range, movement +5 speed, houses +10 % people, tech lines +25 % life +10 % attack speed | kept; **weapons +5 % damage, armour +1 armour per level** (ours, G6) |
| Tech tiers | tech line level 2 / 5 / 10 (+ an age) unlocks an elite unit | kept |
| Offer rule | the 4 least advanced combat lines are offered | kept (the reference's bug fixed) |

### Army and defences

| What | Reference | Crownmarch |
|---|---|---|
| Unit stats | life, damage base, armour, range, cooldown, cost per unit (`units.json`) | kept; damage = base + 1 (G2); missing cooldowns/speeds ours (G7) |
| Damage vs armour | constant 0.01 | ours: reduction `0.01a/(1+0.01a)` (G4) |
| Counters | 8 attack × 8 armour table (engine order unknown) | ours: five attack kinds (blade, arrows, siege, magic, and dread — the reference's chaos, the Keep's and the monsters') × four armours (light, heavy, building, hero) in a clear loop (G3; R3 numbers in "R3 — as built") |
| Ranks | 5 / 10 / 25 / 50 / 100 / 200 kills → +10 (ours) / 20 / 30 / 50 / 75 / 100 % damage | kept |
| Walls | 5 tiers, life 200 → 10,000, armour 10 → 200 | kept (Strong Wall life ours, G8) |
| Gates | 5 tiers; close refused if any unit within 150 (10 m) or an item within 300 | kept; our gates also open by themselves for your side |
| Wonders | missile 25,000 in 33 m / 10,000 in 67 m, 300 s recharge; rift 1,000 per beat in 27 m for 10 s | kept (D10) |

### Heroes

| What | Reference | Crownmarch |
|---|---|---|
| Max level | 800 | kept (D6) |
| XP per level | ⚠️ not in reference | **ours** (G1): a curve set by a pacing bot so a quest is worth about a third of a level at any level |
| Attribute points | 1 per level; 8 skills to 100; each point gives `(skill/5 + 1) ×` a multiplier | kept |
| Stats from attributes | strength: +10 life, +3 damage; intellect +1.5 mana; agility +0.5 armour, +1 % attack speed (reference constants) | kept |
| Class skills | book level `1 + level/10`, max 10 | kept |
| Spell power | Fireball `L³/300 + 25L`, Gold Strike / Battle Cry `L³/500 + 25L`, Nova `L³/1000 + 10L` a hit… | kept |
| Kill XP | creep `(10 + 10L + 5L²) × rate × 1.25`; enemy hero `(25 + 10L + 20L²) × rate`; shared among allied heroes within 2,500 (167 m); Freelancer ×1.75 | kept; difficulty rate 125 → 45 % kept |
| Quest XP | `3L²/2 + 100 + 15L`; camp / wagon `3L² + 250 + 30L` | kept |
| Lives | 10; Life Potion +1; each death kills the hero player's own hired troops; revive after 2 s at an entry point, 15 s safe | kept (revive at full life, ours G16) |
| Camp rest | `1 + (100−life%)/5 + (100−mana%)/5` s; no enemy within 750 (50 m) | kept |
| Materials | creeps drop 40 in 175, keep troops 40 in 300: rock, wood, herb, firestone, iron, gem | kept |
| Forging | e.g. armour 2 iron + 1 firestone + 1 gem per step, 15 steps, 20 armour / 100 life → 500 / 60,000 | kept (`forging.json`) |
| Hero tower | 10 levels, 4 rock + 1 wood each, life 1,000 → 40,000 | kept |
| Prices | trade points = item value; sell for half | kept |

### Enemies and events

| What | Reference | Crownmarch |
|---|---|---|
| Difficulty | 8 levels: wave size factor 0 / 10 / 10 / 20 / 20 / 30 / 30 / 40, timer factor 0 / 3 / 6 / 10 / 16 / 25 / 35 / 50, XP rate 125 / 75 / 70 / 65 / 60 / 55 / 50 / 45 %, creep upgrade 0–10 | kept |
| Regent's Strength | starts 1, +1 per timer, +2 per Black Obelisk left 600 s, +1 per cargo wagon lost; picks creep and wave levels from 5 tables | kept |
| Waves | two armies of `⌊F/10⌋ + ⌊F/20⌋ + ⌊F/30⌋` + a captain, refilled when dead, checked every `100 − 9 × players` s; a big army every 300 s | kept |
| Events | 5 % obelisk, 5 % rats (lose 43–71 % food), 5 % plague (55–75 s, houses −2 %), 15 % rebel camp, 5 % baby boom (93–105 s, +3 %), 65 % nothing | kept |
| Camp defence | 90 s warning, 90 s of 5 attackers every 7.5 s | kept |
| End boss | 400,000 life, 3,500 a second back, armour 1,000, 49,999 damage | kept; plus three helper summons on a timer (G18) |
| Keep garrison | 127 + 118 rebels nearby, each back after 600 s | kept in count; layout ours |

---

## The map

**Main map — "the March" (hand-made, ours).** 1.6 × 1.6 km (the reference's playable area at 1/15 m). Built from our
kits, laid out from scratch; only the reference's *measures* carry over:

| Measure (from the reference) | Ours |
|---|---|
| Everyone starts at one central spot | **the Crossing**, a ford camp in the middle where the wagons and heroes gather |
| Fortress in a corner, ~1,140 m straight / ~1,670 m on foot from the start, walled, behind water with one dry way in | **the Black Keep** on a crag in the **north**, ringed by a gorge with one causeway and one shallow ford; the walk winds ~1.5× the straight line |
| Rebel lands next to the fortress (~12 % of the map) | **the Burnt Fields** below the crag, rebel camps among ruins |
| Two identical neutral towns on opposite sides (~1,250 m apart) | **Westford** and **Eastmere**, trader towns with the shops, quest givers and the Captain |
| Six hero entry points on the edges | six **waystones** on the edges |
| 86 creep spawn points, ~130 m apart, a few harder ones | ~86 hidden **lairs**, about a quarter marked harder (23 of 86 in the reference); none inside the Keep's land |
| 35 % of the land blocked by ridges, 7 % water | ridges and woods to ~30 %, a river across the south with 3 bridges and 2 fords, a lake in the south-west; real valleys so walls and gates have places to close |
| ~3,000 trees | big trees in clumps (lessons rule 74), more in the south-east woods |

**Ground — decided in R1: our own ground, not a Realm Kit view.** The March is `data/march.json` turned by
`js/sim/march.js` into heights on every 4 m grid corner (401 × 401), a kind per cell, the walk grid, trees on their trunk
cells and lairs; the page draws exactly those corners with Biome Kit ground (64 chunks of 200 m, one draw each), the
Biome Kit's ground cover round the look point, Water Kit water, Tree Kit trees, Biome Kit rocks, and the House Kit's
castle, bridges and market squares from the SAME pure descriptions the sim blocks cells with. Why not the Realm Kit:
(1) it generates its relief from a seed with its own physics-first pipeline — a hand-made 1.6 km map would need a new
"hand-made relief" input, and every Realm Kit change could move our ridges and passes; (2) the sim (worker, room server)
must walk exactly the drawn ground, and the Realm Kit's CDLOD heights live in its workers, not in a grid the sim owns
(lessons rule 22: one source); (3) a strategy camera sees at most ~500 m, so the Realm Kit's horizon (its main cost:
CDLOD workers, far tree cards, sky volume) buys nothing, and the phone frame budget goes to units instead; (4) random
maps (R11) are the same data written by a generator. Measured: the map builds in ~1.3 s (node), the page shows its
title in ~13–15 s (desktop and phone-sized, the army bakes included).

**The R1 block-out, as built** (picture: `tests/shots/r1/march-plan.png`, `tools/march-preview.mjs`): the Crossing at
(150, 140) on Crossing Brook; the Black Keep's crag in the north-west at (−588, −598) — a 30 m plateau, a water gorge
118–158 m out, one causeway (south-east) and one ford (south), a House Kit castle whose walls and keep block their
cells and whose gate passage is open; the Burnt Fields round it behind the Greyback ridge with one pass (the Cinder
Pass); Thornridge with Crow's Gap, Eastfell, Hawk Ridge, the Middle Spur and smaller ridges; the Silverrun across the
south from Greymere (the lake) with three grid-aligned bridges and two fords; Westford and Eastmere as House Kit market
squares (shops on three sides); six waystones; eight woods + 70 clumps + river willows (~2,200 trees, 18–30 m, ~70
giants 36–46 m); 86 lairs ≥ 130 m apart (23 harder, none within 150 m of the start or in the Keep's land). Measures:
blocked 13 % of cells (the reference 35 % — ours keeps room for towns; ridges + woods 22 %), water 4 %, the walk from
the Crossing to the Keep's gate 1,377 m = 1.37 × the straight line, the towns 1,259 m apart, every lair, town and
waystone reachable on foot.

**R2 — the empire core, as built (2026-12-17).** The rules are pure and run in the sim (`js/sim/empire.js` the formulas,
`js/sim/town.js` the grid placement and gate rules, `js/sim/works.js` the empire running inside the sim, `js/sim/bot.js`
an empire bot); the page keeps a mirror of each town and asks the same `check()` for its ghost. Footprints in 4 m cells
(ours: the reference's pathing maps are not readable): road, campfire, wall, gate, watch tower 1×1; hut, woodcutter's
lodge 2×2; farm, foundation (and what it becomes), barracks 3×3; town hall 4×4. A hut's 8 m lot holds every tier (the
later tiers grow upward). The road rule in grid words: a road touches (8 neighbours) a road or a finished town hall; a
hut or foundation has a road touching its footprint; a road still being built counts (a dragged road joins itself up).
Gates may stand on a road (the road stays under it) and take their way along it. Ours, said here once: workers queue a
new site after the ones they are building; a crew builds 1 + 0.5 × (n − 1) times as fast; a tree holds its height × 10
wood (a 20 m oak 200); a worker chops 2 wood a second and carries 20; a fire crew throws 2 (a fire has 4); comfort from
any player's buildings counts (co-op allies); gates open for any player's people on the move within 6 m and shut after
1.5 s with nobody within 10 m (the reference's 150); the wooden wall costs 20 wood (G8). Numbers live in
`data/buildings.json`, `data/ages.json` and `data/tuning.json` (groups Empire, Workers, Town).

**R3 — first fights, as built (2026-12-17).** Pure sim modules: `js/sim/combat.js` (life, blows, missiles, the counter
table, armour, ranks, looking for a fight, chasing, towers, buildings hit and destroyed, raiders breaking walls, kill XP,
deaths), `js/sim/hero.js` (the Warrior), `js/sim/foes.js` (the Regent's Strength, lairs, waves, the Keep's garrison, victory
and defeat); data in `data/units.json` (your units, ages 1–6, and the hero), `data/foes.json` (53 creeps, the Keep's
soldiers, Rebels — the reference's numbers under our names), `data/combat.json` (every rule's numbers). The choices the
reference does not set, said here once (all ours):
- **Sides.** Seats 0, 1, 2… are the players (co-op: all one side); the foes are negative seats: −1 the Rebels, −2 the Keep
  (the garrison and the waves), −3 the creeps of the lairs. Foes never fight each other.
- **Counters (G3).** Five attack kinds × four armours (`combat.json counters`): blade 1 / 0.8 / 0.5 / 1 on light / heavy /
  building / hero; arrows 1.5 / 0.5 / 0.35 / 1; siege 0.5 / 1 / 1.5 / 0.75; magic 1.25 / 1.25 / 0.75 / 0.75; dread (the
  Keep's and the monsters', the reference's "chaos") 1 everywhere. The reference's armour types map to ours: small → light,
  large / normal → heavy; our swordsmen line and catapults are heavy (so arrows glance off them), club men, throwers, archers
  light. Armour cuts a blow by 0.01·a / (1 + 0.01·a) (G4).
- **Damage = base + 1** (G2); missing cooldowns 1.5 s for archers (G7); Veteran +10 % (G12); catapults splash 2.5 m
  (everyone in it takes half).
- **Fighting behaviour** (engine rules in the reference): a unit standing or attack-moving takes the nearest enemy within
  25 m (or its reach + 5); a guard chases at most 30 m past where it stood, then walks back; an attack-move chases twice
  that and walks on; a plain move ignores enemies; hold fights only what is within reach; patrol = attack-move there and
  back. Foes also take players' buildings when no unit is near. Missiles fly at 30 m/s (boulders 22 m/s) and hit their
  mark. A melee fighter walks straight at its mark (no sidestep — sidestepping round the mark made them circle it).
- **Raiders.** Waves march on a flow field (`flow.js` side `'raiders'`) where the players' own walls, gates and buildings
  cost 300 (≈ 30 cells of walking): they go round a wall when there is a way and break through when there is none — the next
  cell of their way being a wall makes them attack it.
- **Grace.** Your people and buildings cannot be hurt for the first 600 s (the reference); the Hut tier is never hurt (the
  reference's huts carry invulnerability), not even by house fires.
- **Lairs.** The March's 86 lairs; the 23 harder ones use the reference's "+½ Strength" offset; a hero within 133 m wakes a
  lair; a town hall within 133 m or any building within 33 m keeps it quiet; creeps stand at their lair, chase 40 m.
  Table 1's missing level-4 row (a copy slip in the reference) is the young prowler.
- **Waves.** As the reference (timings, army sizes by difficulty, captains' attribute formulas, the big army every 300 s
  from 900 s, a hunted unit or building every 90 s); they gather at the foot of the causeway. Captains' base damage 2 (ours).
  Difficulty is one tuning value (default Normal; R8: the vote — see "R8 as built").
- **The Black Keep's layout (ours).** The crag's top ringed by a curtain wall on the 4 m grid (the same wall pieces a player
  lays, in the castle stone: `march.js keepCurtain`), an 8 m gateway where the causeway comes up and a postern toward the
  ford (both open: the reference's castle is a maze of open ways), crenellated towers; the House Kit's lone castle (walled
  bailey, keep) inside. 30 of the reference's 127: 9 Keep Guards (stationary, 83 m reach) at the curtain's towers, 7 Crown
  Guards and 5 Keep Catapults (stationary) in the outer ward, 5 Rebel Guardians at the top of the causeway, 2 Court Mages,
  the Warmaster and the High Adviser in the bailey, the Iron Regent before his keep's door. Each back at its spot 600 s after
  it dies. Drawn bigger than a person (ours: guards 1.15–1.5×, the Iron Regent 2.4×). `keepPower` (tuning, default 1 = the
  reference) scales the garrison's life, damage, armour and regeneration — with the reference's numbers the Iron Regent
  (400,000 life, armour 1,000, 50,000 a blow) is an end-game fight, out of reach of an Iron Age army.
- **The hero (G1, G13).** Base life 150, damage 10, a blow every 2 s, 4.2 m/s; XP for the next level = 3 × a quest's XP at
  that level; kill XP shared among your heroes within 167 m (none near: nobody gets it); a level up heals him; he revives at
  full life at the nearest waystone 2 s after a death, safe for 15 s; his death does not kill the empire's army (the
  reference kills a *hero player's* hired troops; our solo seat is both, and its army is the empire's). Taunt's cooldown is
  8 s (the reference 0.5 s). In the solo slice one seat is both an empire and a hero (the Warrior starts beside the wagon).
- **Defeat** = every seat out: its hero fallen (no lives) and its empire fallen (its last town hall lost after it started) or
  never started with nobody left; the reference's 60 s, then the lose screen. Victory = the Iron Regent dies (D4).
- **Kills give no gold** (the reference's kill trigger gives none); each empire kill +5 happiness (the reference).
- **Deserters** walk to the Burnt Fields unharmed (nobody turns on them on the way) and stay there as Rebels.
- **Drawn:** troop types bake when a unit of them first comes within ~350 m of the view (Fellhost `army.ensure`), kept in
  IndexedDB between visits (`bake-store.js`); near characters built on first need; your marks blue discs, foes red / orange
  diamonds, your hero a gold ring (lessons rule 104a), marks growing with the camera's distance past 55 m; life bars over
  the hurt and the chosen; arrows, spears, stones and boulders in flight; the catapult = the House Kit's trebuchet built at a
  third with two crew; the wagon pulled by two Fauna Kit oxen with a driver; inside the Keep the camera looks down at 66°.

**R4 — co-op and rejoin, as built (2026-12-17).** One sim for solo and online: solo keeps its worker; online the room
server runs the same `js/sim/sim.js` and the page swaps the worker for the room (`js/client/net-link.js` answers the
worker's own messages, so the drawing code is unchanged). The choices the reference does not set (all ours):
- **Seats and roles.** Any number of seats (owner D2). Each player picks *Empire and hero* (solo's way), *Empire* or *Hero*
  when joining; an empire gets its wagon at the Crossing, a hero his Warrior beside it. Seat colours cycle through eight
  cloth colours (seat 9 wears seat 1's); your marks are always blue, an ally's in its own ally colour (never red / orange).
  The host is the game's maker; if the host is away a minute, the first player there hosts.
- **Seat tokens.** A browser token in `localStorage` (`crownmarch.online-token`) and, when signed in on games.radgh.com,
  the account (one-time ticket → `/auth/redeem`). A seat is kept for as long as the world is kept (PLAN "Multiplayer":
  not 90 s): a closed tab, a phone that slept, a server restart — the same seat, town, army and hero. Kicked: the token and
  account are refused in that world.
- **Away players** (room setting *care*): `bot` — after 60 s away a caretaker (the R3 bots in a `care` mode) keeps the town
  fed (rations), content (tax down when unhappy), idle workers chopping and soldiers defending the town hall; it builds,
  trains and spends nothing (D8: "spends nothing big"; the full caretaker is R10); the hero rests when hurt. `idle` — the
  town stands. The world pauses when nobody is connected (D7).
- **Bot players** (D3: bots optional): the host adds bots when creating the game or later (empire, hero or both); each plays
  the R3 empire bot (its own town site on a ring 170–330 m round the Crossing) and hero bot. Removing a bot leaves its seat
  empty: a newcomer may take it. Bots think on staggered beats (their whole-map paths never land in one step).
- **Hero hiring and pay, food, trade points, shared command** (`js/sim/coop.js`): the reference's rules (ANALYSIS §6): pay
  5–100 % in 5 % steps, the empire's gold income cut by it, the bank `floor(income × pay / 75) + 3 × pay` XP and
  `floor(pay / 25)` trade points a 5 s tick, paid every 10th tick, the bank kept when the hero is let go; food only to an
  empire, trade points only to a hero player; never to yourself or more than you have. Ours: hiring needs your town hall
  standing (the reference's button lives there); shared command is one way (you share yours) and lets the friend choose your
  people and use your buildings (their orders go to your seat; your gold pays). Trade points buy nothing yet (shops: R6).
- **The wire** (`js/net/protocol.js`, `snap.js`, `diff.js`): JSON both ways, checked field by field and rate-limited per
  type; units as a binary frame 10 times a second — each page gets the units within its camera's circle (2.2× the camera
  distance + 30 m, 2.6× on a portrait phone) plus every unit it may command (those out of view at 2 Hz); positions as
  2.5 cm steps, a move under 5 cm or a turn under 3° not sent; a unit leaving the view is hidden with one byte; the corner
  map gets one dot per 8 m cell and kind for the rest every 2 s. Missiles in flight go as their own small binary frame (12–14 bytes each; as JSON they were most of a battle's bytes). Events routed: the shared world to all, a seat's numbers
  and toasts to it, missiles / hits / deaths only near your view; the town numbers (0.5 s) as what changed, two levels
  deep. Per-message deflate on the socket. A page out of date (another PROTOCOL) is told to reload.
- **Saving** (`js/sim/save.js`): every module saves its own state; a loaded world carries on exactly as the original (the
  round-trip test compares the snapshot a minute later, byte for byte). Worlds save every 30 s while played, when the last
  player leaves and on a clean stop (a gzipped JSON a world + an index; 25 KB gzipped at the start, 1.3 MB of JSON — about
  0.3 MB gzipped — for 8 seats 25 minutes in, written in ~40 ms); a save from a newer format is refused with a reason, older formats upgrade (fixture
  `tests/fixtures/save-format1.json`). Worlds untouched for 60 days are removed at start; one nobody is in leaves memory
  after 10 minutes and loads again on join.
- **Server cost** (R4 changes to the sim, behaviour the same): errand paths (A*) on typed arrays (~5× faster); a stale
  flow field is rebuilt at most once every 8 s and at most one a step (sixteen towns building kept every army's field
  stale); the March is built once per server and each world gets its own copy of the grid (`cloneMarch`).
- **The practical seat limit (D2, measured R4 — `tools/r4-load.mjs`, every seat a bot empire + hero, 25 game minutes on
  Normal, this PC's one core):** 8 seats: step 4.0 ms mean, 5.3 ms after the grace period, p95 21 ms; a page 1.6 KB/s
  median, 5.0 KB/s 95th percentile. 16 seats: 14 / 20 ms, p95 112 ms (one step in 20 over 60 ms); a page 2.6 / 7.4 KB/s.
  **8 players a world play smoothly, up to ~12 is fine, 16 runs but hitches in fights**; worlds share the droplet's one core,
  so about 16–20 players across all worlds at once. Nothing in the design caps seats: the limit is the sim's cost (16 towns'
  flow fields and errands). **R10 re-measured (S7), the limit stands:** after R10's cheaper fields and target search, 16 seats
  step 24 ms busy mean, p95 130 ms (1,487 of 30,000 steps over 60 ms) — crowd steering and workers' paths now lead the profile;
  a thread per world adds nothing on the droplet's one core, so it was not built. **8 players a world smooth, up to ~12 fine,
  16 runs with hitches in fights** (12 not re-measured); the 2-hour 8-seat soak below is the long-session proof.
- **Ports.** 8730 ws dev, 8731 wss dev, **8732 the live server** (127.0.0.1 on the droplet behind Caddy's
  `/ws/crownmarch`), 8733 wss stable on the LAN.

**R5 — ages and research, as built (2026-12-18).** Ages 1–12 play (`ageCap` 12, the tuning panel's *Last age reachable*);
the age table's units and buildings for ages 5–12 are in `data/units.json` / `data/buildings.json` with the reference's
numbers; the science lab, the 16 lines and their tiers in `data/research.json` + `js/sim/research.js` (pure; the page's
research screen asks the same functions); the empire's strength (the reference's *profiles*) in the same file. The choices
the reference does not set (all ours, said here once):
- **Research amounts the engine left at its defaults (G6):** Weapons +5 % damage a level, Armour +1 armour a level (as R0
  planned); Defences, Masonry and every tech line also +1 armour a level, Defences and the tech lines +5 % damage a level
  (the reference sets the effect but not its size). The reference's own sizes kept: Defences / Vigour / the tech lines
  +25 % life, Healing +40 % life regeneration, Precision +50 range (3.33 m), Marching +5 speed (0.083 m/s; not workers),
  Housing +10 % room (R2 had read it as faster filling: fixed), Farming +500 food a farm, Woodcraft the 40–200 loads and
  +50 % chopping a level (untrained 20, ours), the tech lines +10 % attack speed, Great Weapons +10 % life.
- **Who a line touches** = the reference's upgrade lists read as classes: *foot* (every soldier on foot or horseback and
  the workers), *machine* (catapults, later engines), *air* (the airship, later flyers), *walls* (walls, gates, towers),
  *buildings* (every other building but town halls). Effects apply to a unit's or building's **base** numbers (kept on it
  as `base`), so research and the strength add up, never compound.
- **The offer rule** as the reference, its slip fixed: each of the four least advanced army lines once. The research and
  tech pages are both readable at any time on the screen (the reference hid one); starting needs a free lab either way.
- **The lab** works once its upgrade from a foundation is built (G11: upgrades take their build time; the reference's lab
  appears at once). One an empire (the reference's limit); a lost lab loses its project (the reference).
- **Strengths (profiles):** chosen in a window when the wagon unpacks (one screen for the job); *Pick one for me* and a
  page that sends none get one picked from the seat and the clock (not the sim's dice, so a game's luck stays the same);
  an empire from an R4 save gets a *Choose your strength* button at its town hall, once. Iron Wheels' attack speed is the
  reference's help text (+100 %; its data keeps the default). Bonuses on the base numbers (the reference's note).
- **Unit abilities from the map's object data:** Evade 25 % (cavalry), Dodge 30 % (the airship), True Shot 10 % ×2 (the
  ×2 ours: the map leaves the multiplier at the engine default), Head Shot 25 % ×3, Deadly Blow 5 % ×5, Heavy Impact and
  Backstab 25 % to stun 1 s (heroes ½ s); assassins unseen until 2 s after they strike (the reference's permanent
  invisibility); priests heal 25 (Light Priest: the engine's default) / 60 (Battle Priest) a cast from 50 mana regained
  1 a second, 3 a cast; the life regeneration of every R3 unit from the map (it had none).
- **Flyers:** the airship flies at 20 m (ours), straight over everything, out of the crowd steering; only units whose map
  row hits air (throwers, archers, horse archers, priests, gunners) and towers of the arrow line reach it, foes that shoot
  too; a boulder's splash never reaches it. It carries 8 (the engine's zeppelin), boards within 5 m, sets everyone down on
  the walkable ground below it; a falling airship takes its passengers with it. It has no weapon (the map's zeppelin).
- **Buildings' gaps (G8):** Strong Wall / Gate 500 life, the Lantern 500, the Hospital 500, the Coal Power Plant 1,000;
  the Hospital heals people (not machines) within 20 m 3 life a second (the reference's regeneration aura keeps the
  engine's amount); the repair wagon mends 20 life a second (ours) — idle, it goes to the nearest hurt building within
  30 m; the Snare Tower (the reference's hero-stopping tower) shoots war band captains and the Keep's heroes only and slows
  them 25 % for 10 s (its Combust Charge); the Grand Master Swordsman is not trainable (as in the reference).
- **Power** as the reference: plants supply 2 / 10 / 25 / 15 / 50, a powered building needs its power; every economy tick
  (5 s) the need is counted against the supply, and while it is more every powered building stops (towers do not shoot,
  trainers do not train, a powered comfort gives none) until it is not; a word when it cuts and when it comes back. No
  building of ages 1–12 needs power, so R5 built the Steam Age's power line ahead — the Power Plant Yard on a foundation,
  the Small and the Coal Power Plant, and the Stone Shooting Tower (the first powered tower) — behind the age cap (13
  opens them from the tuning panel; the checks and the pictures use it). Nuclear, solar and fusion plants are data only.
- **Era looks:** a town is drawn in its empire's era — four bands (ages 1–4 thatch and timber, 5–8 stone and shingles,
  9–12 plaster and slate with mansard roofs on the big ones, 13+ stone, lead roofs and flat tops; `data/buildings.json`
  `eras`); houses keep their tier looks; landmarks keep their walls and take the band's roof from the third band. Walls,
  gates and towers by tier: palisade, stone town wall, castle (the House Kit's `describeGridFortMixed`). Other players'
  towns follow their empires' ages (an `era` event; a joining page gets every empire's age first).
- **New looks:** Tabard named armour sets for the new soldiers (Crownwall, Blackthorn, Hawkridge, Saltwind, Seawarden,
  Copperwick, Nightjar, Duskhound, Sunmantle, Bellflower, Trailwarden scout) with the seat's cape; Fauna Kit horses under
  the cavalry (Fellhost's mounted troops); the Lockfire Musket and the Longsight Rifle (new Tabard props, Codex-painted)
  firing with the crossbow's shot; the airship and the repair wagon (new Vehicle Kit models, Blender + Codex; the wagon
  pulled by the settlers' wagon's oxen); the heavy and steel war catapults as bigger trebuchets.
- **Saves and the wire:** save format 2 (an R4 save loads: research at 0, no strength yet, no power), protocol 2 (an R4
  page is told to reload). New messages: `research`, `abort`, `profile`, `board`, `land`; new events `research`,
  `researched`, `profile`, `power`, `boarded`, `landed` (a seat's), `era` (everyone's), `miss`, `stun`, `heal` (near).
- **Measured** (the checklist's "R5 results"): a bot reaches the Clockwork Age in ~44 game minutes; a phone (390 × 844,
  Low, processor 4× slower) in a 300-unit Clockwork battle with airships: 12.0–12.6 ms median, ≤ 606k triangles, ≤ 110
  draws.

**R6 — heroes in full, as built (2026-12-18).** The seven classes, the three ways (hero types), items and the trader
towns' shops, potions, material drops, forging, brewing, the Builder's camp and the General's mercenaries, with the
map's numbers (`data/heroes.json`, `data/items.json` — written by `tools/make-items.mjs` — and the camp's buildings and the
new people in `data/buildings.json` / `data/units.json`, written by `tools/make-r6-rows.mjs`). Pure sim modules:
`js/sim/skills.js` (every class skill, the weapon skills' spells, casts, passives, auras, lasting effects),
`js/sim/items.js` (the bag, the slot rule, shops, potions, drops, forging, brewing), `js/sim/camp.js` (the Builder's
camp), `js/sim/mercs.js` (the Captain's mercenaries); `js/sim/hero.js` holds them together. The page: `js/client/hero-ui.js`
(the chooser, the hero's card with its skill bar, his window — sheet, skills book, bag, camp kits, band —, the shops, the
camp buildings' windows), `js/client/spell-look.js` (+ `data/spell-looks.json`: the Spell Kit's looks for every cast),
`js/client/ground-items.js` (things on the ground). The choices the map does not set (all ours, said here once):
- **Choosing.** Solo: Play opens the hero chooser (one screen: seven class cards with their book at level 90 in numbers,
  three ways); the hero is made then, beside the wagon (R10: after the "Play as" step, and only when the game has a hero). Online: the lobby shows "Your hero (a new seat)" — the same
  chooser, kept on the device — and a new seat brings its class and way (`join` / `create` carry `cls`, `way`); bots get
  a class and way by their seat number. An R5 hero keeps his class (the Warrior) and chooses his way once from his
  window. `?hero=wizard:builder` skips the chooser (tests, tools).
- **The class's main attribute gives the damage** (the engine's rule the map relies on: +3 a point of strength for the
  Warrior and the Trader, agility for the Ranger and the Monk, intellect for the Necromancer, the Cleric and the Wizard).
  Strength also gives 0.05 life back a second a point (the map's constant). Blows come at most 5× as fast (the engine's
  +400% cap; agility is uncapped in the map — a level-260 Ranger would otherwise strike 20 times a second).
- **Ranges** (map ÷ 15): Ranger 25 m, Trader 10 m, the others close. Spells: 40 m reach (600), auras 33–100 m.
- **Skills the map leaves open:** Taunt's 8 s rest (R3); Critical Strike's 20% (its text); Slowing Poison's 50% / 25%
  for 5 s (text); Volcano's radius 20 m and 60 s rest (the engine defaults the map keeps are not in it); Heal once every
  0.5 s at most (the map's 0.1 s); bone servants at most 12 (the map has no cap: three a cast for ever); a growing ring
  (Thorn Ring, Fire Nova) hits a foe once for every ring step that passes within 5 m of it — up to 7 times (the map's 36
  points round each step, read as a full circle); Spirit / Holy Shield's spirits are checked every 0.25 s; Mana Shield is
  on from the first Magic point (the map orders it on) and can be turned off; the Trader's book level 2 is empty (the map
  names an ability that does not exist); Mark the Map marks the trader towns (the rebel camps and the Black Obelisk join
  in R7); Clear Sight shows foes (and the unseen) on a 100 m circle — there is no fog of war to lift; Coin Swarm's coins
  live 30 s at most; Battle Cry's +25% damage (text). Spells hit with the "magic" kind (counters G3) — spells never miss
  and Stone Skin does not stop them; Gold Strike, a thrown rock, coins and traps hit as siege.
- **Items.** Prices are the map's (trade points; sold for half); every shop always has stock; a hero carries six things,
  one armour, one helm, one weapon (a wand or a claymore is a weapon: the map's item classes); materials do not stack (the
  map); carried materials give their small bonuses (herb +2 mana, wood +5 damage, iron +5 armour; a gem shows the unseen
  within 50 m; a rock is thrown at a foe within 40 m for 100, 10 s apart; firestone has nothing to show — no fog). Gifts
  are used up for good (+10 to an attribute; the Gift of Power +1 level a use — its item text). Healing / Mana potions
  +50% (the map's trigger); the Speed Potion costs 40 (its text; the data's 1 is a slip). Wards heal 2% a second within
  33 m for 40 s; Scrolls of Renewing heal 25% within 40 m (the engine defaults the map keeps are not in it). Horns: your
  soldiers within 50 m (not heroes, not machines) +25 / 50 / 75% damage.
- **Shops** are the whole trader town: a hero within 70 m of Westford's or Eastmere's middle buys and sells there; five
  shopkeepers and the Captain stand in each square (Tabard townsfolk).
- **Drops** (the map's rolls: creeps 40 in 175, the Keep's and the Rebels' 40 in 300; rock … gem by its table) lie where
  the foe fell — a loot sack with a glow (Oathwild's) — for 300 s (ours; the map's lie for ever), at most 200 on the
  ground; a hero walking within 2.5 m with room in his bag picks one up.
- **Forging and brewing** are the map's recipes exactly (`tests/heroes.test.mjs` reproduces every chain to its best); the
  materials must be in the building (its slots), the lowest piece of a chain is improved first, nothing is used up on a
  refusal. A hero must be within 12 m of a camp building to put things in, take them out or use it.
- **The Builder's camp.** A kit is put together from the materials in his bag (the Builder's Book), then pitched: it rises
  at once on the nearest free ground within 12 m of him (the map builds it where the kit is used). Hideout first for every
  kit but the tower; the forge first for the land mine; the temple only beside a library. The hideout heals 12.5% a second;
  the campfire is a place to travel back to (with his band; the map's text promises it, its script has none); the temple's
  power regenerates 0.01 a second, its spells reach 67 m round it; traps are hidden from foes (they cannot be targeted) and
  go off once on the first foe in reach after 5 s; the tower is drawn as a grid tower (palisade to level 3, stone town wall
  4–6, castle 7–10), level 8's range is ours (53 m). Camp buildings regenerate (the map's numbers), stand outside research,
  and are drawn with the House Kit's camp and trade pieces (a tent hideout, a stone-ringed fire, an open forge, a pavilion
  library, a crate, a stake trap, a shot-pile mine, an open round shrine for the temple).
- **Mercenaries.** The Captain sells the map's eleven for trade points (prices ours: 40–150; the map's are 0). Only a
  General has room: 15 rations, a Night Rider 3, the rest 1 (the map's food: a hero makes 15 and eats 15, a General eats
  none). Their numbers grow with his level (the map's six level sets; what each effect code does is the engine's — ours:
  life × (1 + share), damage + flat (and + share from level 76), armour + flat, blows quicker, at most +400%). They take his
  pace every 10.49 s (the map). The Defender taunts foes within 50 m when he fights (5 s apart), the Enchanter gives friends
  within 50 m +10% damage (30 s) and slows foes within 33 m by 25%, the Cleric heals 5% of a friend's life a cast, the Rogue
  is unseen until it strikes. **When the hero dies — a life spent or for good — every mercenary, bone servant and summoned
  helper of his seat dies with him** (the reference's DyingHero; the empire's army of a solo seat is not his and stays).
  Call to Arms (his item and his skill) sets them all down beside him (the airship's landing code).
- **Heroes and research:** no hero line — research never touches heroes, their mercenaries, bone servants or summons, nor
  the camp's buildings (`works.applyMods` skips them; tested).
- **Saves and the wire:** save format 3 (an R5 save loads: `tests/fixtures/save-format2.json`), protocol 3 (an R5 page is
  told to reload). New hero orders (`cast`, `toggle`, `type`, `buy`, `sell`, `use`, `drop`, `put`, `take`, `hire`,
  `combine`, `pitch`, `enter`, `leave`, `travel`, `forge`, `brew`, `sacrifice`, `gift`, `temple`, `up`); events: things on
  the ground (`item+`, `item-`) to everyone, the bag and the shops to the seat, casts and their waves near.
- **Bots** put their points into their class's attribute and the axe in turn (a strength class all in the axe), cast their
  skills in fights (`heroFight`: foe skills at their foe, ground skills where it stands, rings and cries with foes close,
  shields while fighting, heals when hurt, servants when there is room), drink a healing potion under a third of their
  life, walk to a trader town for potions when they have trade points, and a General hires three mercenaries.
- **Measured** (the checklist's "R6 results"): class sims 1v1 / 1v2 / 1v3 against creeps of the hero's level, bare and
  with shop gear of about his level (`tests/shots/r6/class-sims.json`): every class wins at levels 1–5; bare, the map's
  creeps from level 16 on (built for forged gear) beat every class by level 20; geared, the Warrior, Monk and Necromancer
  are near untouchable — the map's armour pieces (Armour 5: 150 armour, 3,500 life) outweigh a creep of level 20. A
  30-minute run with a bot hero of every class: no errors. Phone (390 × 844, Low, processor 4× slower), a 300-unit battle
  with three book-10 heroes casting all the time: 16.2 / 17.1 / 16.1 ms median.

**R7 — quests and events, as built (2026-12-18).** The reference's Set_Quests / Getting_Quest / Quest_Table /
Monster_Table / Camp_Attack / Supply_Wagon / Returning_Quest_Items_To_Towns, Trigger_Random_Events, Spawning's jobs,
Equipment_Camp_Grow and the deserters' army, with its numbers (`data/quests.json` says each rule in words). Pure sim modules:
`js/sim/quests.js` (givers, taking, the quest monsters, items handed to the Captains, a town's defence, the cargo wagon,
rewards) and `js/sim/happen.js` (the 56 s roll, the Black Obelisk, rebel camps and their war bands, rats, plague, baby boom,
the deserters' army); the lairs' jobs (the window rule) in `foes.js stepLairs`. New rows (`tools/make-r7-rows.mjs`): the
Rebels 11–30 (the RebelLevel table was cut at 10 in R3), the rebels' worker, the rebel camp and its four buildings, the Black
Obelisk, three quest monsters our lair families lacked (Goblin Warchief, Hill Ogre Chief, the Horned Overlord), the cargo
wagon, the camp children, the Warchief captain, three quest items. Save format 4, protocol 4. What the reference does not
set, said here once (all ours):
- **Who owns a quest (co-op).** As the map: the hero who takes it owns it — his log lists it, his corner map and edge arrow
  show it, his toast says where its monster waits — but the reward goes by where heroes stand: every player's hero within
  100 m of a slain quest monster (all players are allies), within 100 m of the Captain a quest item is handed to (anyone
  carrying it may hand it in), within 167 m of a defended town, within 100 m of the town a wagon reaches; each gets the whole
  reward at his own level (not the Freelancer's bonus, not the difficulty's rate — the map's AddHeroXP). A friend's open quest
  shows in your log under "Friends' quests".
- **The offer shows the quest before you take it**: the map rolls the quest type when the giver is selected; we roll it when
  the giver gets his quest (the same odds: town 1 in 4 each, wandering 3/7 slay and 1/7 each other) so the offer can say what
  it is; the monster is still picked from the taker's level when he takes it, and the town's two events still fall back to a
  50/50 monster or potion quest when one is already running.
- **Taking**: the map's "select the giver with your hero within 250" is a tap on the giver: within 16.7 m the quest is his at
  once, farther he walks over and takes it on arrival. **Handing in**: the map's "select the Captain" is automatic within
  16.7 m of either Captain (one item a time, the map's order), and the log's "Walk to the Captain" sends him.
- **Town givers give one quest each** (the map replaces a giver with a plain citizen whose user data is 0, so he can only
  ever send out wandering givers) — eight town quests a game, then wanderers; at most 20 givers at once.
- **Givers' places (ours):** four townsfolk on the open near half of each market square round its well (the map's eight
  citizens stand by its two Camp Leaders); wandering givers wait at quiet lairs (the map's spawners). The Captain is the map's
  Camp Leader (he sells mercenaries, R6) — the same spot the page draws and the sim measures (`quests.js townPeople`).
- **A town's defence (ours where the map uses its own rects):** the attack point 75 m out from the square toward the Black
  Keep, the three children 20 m in from the middle on the far side (the map's two rects ~95 m apart); the children (140 life,
  the engine's default for its villager child) and the cargo wagon stand on a friendly seat no player has (`TOWNSFOLK` 999:
  every player's friend, every foe's target). The attackers are re-sent at a random player's unit every 12 s as the map's
  Order_Creeps does, so they may leave the children: kept.
- **The cargo wagon** is re-ordered only when it stands (a flow field every 2 s for one wagon is the map's engine order, not
  a rule); it wakes the lairs it passes (the heroes' aura it carries, kept).
- **The Black Obelisk** is drawn as the Biome Kit's standing stone made 8 m tall and black, a violet glow up its middle and a
  rune ring at its foot (no fal: it is not a character). Its nine guards stand on the 20 m ring (a guard on rock stands on
  the nearest open ground).
- **Rebel camps** are House Kit pieces: a war tent (pavilion) with a cook fire and two stake barriers; guard / watch / long
  towers = the lookout tower at 0.62 / 0.72 / 0.85; the barracks = a bell tent. Their buildings rise in 60 s (10 % → full
  life; they shoot once finished). The worker's build spot uses the map's `d` exactly (a random real, so the first worker
  of a tick usually gets no order). War bands are counted by living members (the map's clean-up bug that never frees bands
  6–24 is not copied: it only kept slots full); a deserter near a camp stays in the deserters' army instead of joining a band.
- **Spell Shield / Unbreakable Skin** on the obelisk, camps, wagon and children are not built (no foe casts spells yet; R8).
- **Desertion (D11, the map):** below 200 happiness 1 + army/10 soldiers change to the Rebels and join their army, sent at a
  random player's unit every 12 s — they turn on whoever is hunted, their old town included (R3 had them walk off to the
  Burnt Fields; that path stays for a sim without R7's data).
- **Messages:** the big events (an obelisk, a rebel camp, a town to defend, the wagon, rats, plague, a baby boom) are a banner
  with where and what to do and a Look button (one at a time, queued, never repeated); a rebel war band setting out is only a
  ping on the corner map (lessons rule 42: routine news is not a message). The town panel's "On the March" lists what is
  going on for an empire player without a hero.
- **Mark the Map** pings the trader towns and Captains, every giver, every quest monster out (the map's Show Quest Monsters,
  folded in), the rebel camps and the obelisk, and shows friends' quest monsters and the Captains on the corner map for 15 s.
- **Bots** (`bot.js questThink`): hand in what they carry, go after their quest's monster or potion, help a town under
  attack and walk beside the cargo wagon within reach, else take a quest from a giver within reach once a minute.
- **Measured** (the checklist's "R7 results"): 10,000 rolls of the sim's own roll: obelisk 511, rats 508, plague 521, rebel
  camp 1,471, baby boom 500, nothing 6,489 (the map's 5 / 5 / 5 / 15 / 5 / 65 %); every quest type paid exactly its formula;
  30-minute runs with an empire bot and seven hero bots (seeds 3 and 11): no errors, quests taken and finished, rebel camps
  (the third and fourth dropped as the map does), war bands, obelisk, plague, rats, a town defended, a wagon. Phone (390 × 844,
  Low, processor 4× slower), a 300-unit battle with a grown rebel camp beside it and its war band in it: 15.0 / 14.8 /
  14.8 ms median, 90th percentile 19–20 ms.

**R8 — the Black Keep in full, as built (2026-12-18).** `js/sim/keep.js` (the garrison, the boss fight, who did what),
`js/sim/powers.js` (what the foes do besides hitting, and the spell rules), the vote in `js/sim/foes.js`, `data/keep.json`
(written by `tools/make-r8-keep.mjs` from the private reference tables: numbers only), `combat.json` "boss", "powers",
"spells", "vote"; the page: `js/client/keep-ui.js` (the difficulty window, the Iron Regent's bar, who did what), the foes'
looks in `spell-look.js` / `spell-looks.json` "foes". Save format 5, protocol 5. What the reference does not set (ours):
- **The whole garrison.** The reference's 127 of the Regent's (the Iron Regent, the Warmaster, the High Adviser, 10 Court
  Mages, 39 Keep Guards, 31 Crown Guards, 21 Keep Catapults, 20 Rebel Guardians and 3 Rebel Mages — the last two his, as in
  the reference) and the 118 Rebels round his land (Shamans 19, Hexers 16, Rebel Veterans 16 — the one new row —, Death Priests
  9, Elder Elementals 9, Raiders 7, Cannon Crews 6, Bone Callers 6, Mages 5, Riders 5, Swamp Spirits 5, Crushers 4, Gate
  Wardens 3, Deep Spirits 2, High Wizards 2, Catapult Crews 2, a Mire Brute, a Great Cannon Crew) stand on the reference's own
  spots laid onto our map: its castle rectangle goes into our curtain as a square into a circle, turned so its bridge (east)
  faces our causeway; a spot outside the castle stands beyond the gorge in the same direction at gorge + 10 m + (its
  distance past the castle's wall ÷ 15) × 0.6, pulled in until it is in the Burnt Fields (`layKeep`, `tools/keep-plan.mjs`
  draws it). 96 stand inside the curtain (the reference: 96 inside the castle). Each comes back at its own spot 600 s after it
  dies. An R7 save's 30-guard Keep is replaced by the whole garrison on its first step (the Iron Regent keeps his life).
- **The vote.** The reference's rule (each player once, the average rounded down, not voting not counted, nobody voting =
  Peaceful at kill XP 100 %); ours: open for the world's first 60 s (the reference's 30 s: friends join by a code); the
  host's New game choice (solo: the chooser's "The Keep's army") is seat 0's vote; the host can still change it later
  (Players → Host). The Strength's first rise follows the result (70 s + its period from the start, the reference's
  Vote_Over + 70). The difficulty window says each level in numbers (war band size, how often bands set out for the
  players there, how often the Strength grows, kill XP, the foes' strength).
- **The foes cast (G18: no AI script in the reference; ours casts as soon as a power is ready and a mark is in range).**
  Wave captains: the Rebel Captain Cripple + Grave Bolt (his strength in damage) + life drinking 25 %; the Grave Lord Curse
  (50 % of blows miss, 10 s) + life drinking + 30 % evasion; the Dark Sage Falling Fire (a 1.5 s warning ring — ours —, 10 damage
  and 5 s stunned within 20 m, 10 s of fire) + a barrage on one more mark; the Hourkeeper Slow, Time Stop (30 s, woken by a
  blow) and Haste on a friend (the reference's 1.25 read as 55 % less time between blows); the Warchief Frenzy, the Mending
  Chant (two hurt friends healed in full, from under 40 % — ours) and Purge (good effects stripped, 5 s slowed — the engine's).
  The garrison: Crown Guards Berserk (+30 % pace, 30 s, every 30 s — ours), Keep Guards and Court Mages a barrage on one more
  mark, the Warmaster's Command (the Keep's people within 100 m walk twice as fast, never past the fastest pace there is, and
  heal 1 a second more), Spell Ward on the Iron Regent, the Warmaster and the High Adviser; Rebel Mages, Bone Callers and Death
  Priests drink life (25 %), the latter two Cripple. The Horned Overlord: Howl (−25 % damage, −10 armour within 67 m, 10 s) and
  Spell Ward. The Rebel Mage's Destruction Bolt deals nothing in the reference (its trigger never runs) and is left out.
- **The spell rules.** A spell is any damage from a hero's skill, a temple spell, a foe's power; a blow never is. Spell Ward:
  half (the Iron Regent, the Warmaster, the High Adviser, the Horned Overlord). The reference's Empire Armor: an empire's
  people, soldiers, buildings, mercenaries and a Builder's camp buildings take a quarter (heroes and summons take it whole).
  Spell Shield (the Black Obelisk, rebel camps and their four buildings, the cargo wagon, the children): the first spell cast
  at one (Fireball, Gold Strike, Soul Drain, Soul Burn, Hunter's Mark, Chain Lightning's first mark; a foe's Cripple, Curse,
  Slow, Time Stop, Purge, Grave Bolt) is blocked and spent; the shield is back 40 s later (the engine's) — areas still hurt.
  Hard Skin (the same): no blow deals more than 5 (the reference's minimum 5 / ignore 99,999; a weaker blow stays as it is).
  **Spells meet no armour** (R8 follow-up, the lead 2026-12-18: the map's rule — the engine it ran on never cut a spell by
  armour; R6–R8 had armour cut spells like blows, which left the Iron Regent out of reach): heroes' spells and foes' spells
  alike; Spell Ward, the empire's quarter, Spell Shield and Hard Skin stay. The tuning value spellArmour 1 brings back the
  old rule. Save format 6: a world saved before plays on by the map's rule (the R8 fixture `save-format5.json` checks it).
- **The Iron Regent's fight (G18).** He turns to fight when a player's unit comes within 80 m (his bar shows); every 30 s he
  calls three High Advisers for 120 s, a ring marking each spot 3 s before (six called at most, ours); three phases (ours):
  from 66 % of his life *His Judgement* — every 12 s a ring (8 m) under the thickest knot of his foes within 53 m (a hero counts
  three), his own blow on everyone in it 3 s later (a spell: the empire's quarter) —, from 33 % *His Last Stand* — half as
  fast again between blows, advisers every 20 s, Judgement every 8 s. A phase reached stays for the fight (his 3,500 a second
  back never steps him back); 30 s with no player near ends the fight (his advisers leave, he heals by his own regeneration).
- **The end (D4).** Victory and defeat carry one summary for every player: the time, the difficulty, the Strength, the
  garrison standing, and each seat's empire (age, people, buildings, fallen), hero (class, level, lives), foes slain, the
  Keep's soldiers slain, damage on the Iron Regent, who struck the last blow, people and soldiers lost, quests done. Keep
  playing stays after a win.
- **Bots attack the Keep** (`createSiegeBot` in `js/sim/bot.js`): the armies and heroes of a party gather on the March's own
  way in, 60 m short of the Keep's land; push along that way ~45 m a stretch (attack-moving), a stretch done when half stand
  at its end and its foes are gone (or after 90 s: a guard behind a wall they cannot reach); at the Iron Regent everyone
  attacks him and the heroes cast; under a third of their strength they fall back and gather again with new soldiers.
- **Measured** (the checklist's "R8 results"): waves at all eight levels (node: 0 / 1 / 1 / 3 / 3 / 5 / 5 / 7 soldiers and a
  captain per band, the first at the grace + 110 s alone, the great army of 8 at 300 s, Peaceful none); a bot party on Easy
  (two empires and four heroes, 40 minutes of real economy: ages 5 and 9, 12 soldiers, heroes 12–23) cannot take the Keep at
  the reference's numbers — two sieges, 3 of the Keep killed, every hero's ten lives spent — and takes it at keepPower 1 %
  in 65 minutes (five sieges, the Necromancer at level 72 strikes the last blow) and at 0.1 % in 47 minutes (one siege);
  with the engine's spell rule (spellArmour 0) a book-10 Necromancer's Death Quake fells the Iron Regent in 1.7 s, with ours he
  keeps 81 %. Phone (390 × 844, Low, processor 4× slower) at the Keep: the castle alone 13 ms median, the whole garrison
  standing 19–20 ms, the garrison + 60 of yours + a war band with all four captains casting + the Iron Regent fighting 26–32 ms
  (over the 20 ms budget: R12's phone pass — see the checklist's ⚠️).
  After the follow-up (spells pierce armour, the default now): the casters gain at levels 10–30 in the class sims; a book-10
  Death Quake ends the Iron Regent in 1.7 s; the Easy bot party at 100 % still fails — rebel-camp war bands and wave captains
  cut its armies from 76 to 15 on the way out (151 dead in 5 minutes, 800–1,100 m from the Keep): R12's balance.

**R9 — the late ages, as built (2026-12-18).** Ages 13–20 play (`ageCap` 20, the tuning panel's *Last age reachable* — an
R5–R8 world saved at 12 opens the full ladder on load, save format 7). Every row comes from the reference's object data by
`tools/make-r9-rows.mjs` (its id kept in each row's `ref`): **47 units and 28 buildings**, the same conversions as R3/R5
(damage = base + 1, range = map / 15, speed = map / 200; armour kinds small → light, normal / none → heavy; attack kinds
magic → shot, pierce → arrow, siege → siege, melee → blade; the towers' default attack → magic).
- **Units by trainer**: Training Grounds — Commando (13), Veteran Commando (15), Strike Trooper (17), Sniper (17), Elite
  Trooper (18), Laser Soldier (20); Cloister — Master Assassin (14), Field Medic (14, heals 250), Grand Master Assassin (17),
  Chief Medic (17, heals 1,000), Shadow Blade (20); Factory (the Siege Workshop's upgrade, 13) — Field Gun, Small Tank, Battle
  Tank, Heavy Field Gun, Assault Tank, Flak Tank (flyers only), Holy Cannon; Airfield (the Stables' upgrade, 14) — Sky Scout
  (no weapon, sees what hides), Helicopter, Bomber Helicopter, Assault Helicopter, Heavy Bomber Helicopter, Strato Bomber,
  Satellite (no weapon, sees what hides), Great Bomber (20,000 gold + 50,000 wood, 120 s), Star Flyer; Robot Works (the
  Factory's upgrade, 17) — Iron Walker I–III, Sky Fighter I–III, Artillery, Laser Tank, Robot Destroyer; **Advanced Lab** (the
  Improved Barracks' upgrade, 13) — the tech tiers' elites: Knight / Ghost Marksman / Plasma Mortar Crew (Infantry Drill 2 / 5
  / 10), Swift Tank / Ray Tank / Long Gun (Machine Works), Rotor Scout / Rocket Flyer / Shade Flyer (Flight); Spark Works /
  Bomb Works (Great Weapons 2 / 5) — the walking bombs Spark Walker (2,500 within 20 m) and Bomb Walker (10,000 within 50 m).
- **Our names** for the reference's coined ones (NAMES.md): Sky Fighter I–III, Iron Walker I–III, Strike / Elite Trooper,
  Shadow Blade, Holy Cannon, Star Flyer / Shade Flyer, Great Bomber; the wonders the Star Tower (the Falling Star) and the
  Rift Engine (owner D11).
- **Rules carried** (the map's abilities): Trueshot 10 % ×2, Head Shot 25 % ×3, Deadly Blow 5 % ×5, Heavy Impact 25 % ×2 + a
  1 s stun, Backstab, Evade 25 %, Dodge 30 % (flyers), Assassin Speed 60 %, unseen until striking (assassins, the Ghost
  Marksman, the Shade Flyer), true sight (Sky Scout 67 m, Satellite and Light Tower 167 m: nothing hides near them).
  **Flyers fight** (they fly straight, over walls, and hover over their mark); only units marked to reach flyers hit them
  (`air`), the Flak Tank and the anti-air towers reach only flyers (`airOnly`); **bombers** drop on what is under them (the
  map's range 1) and never hit flyers; **bursts in rings** — the map's full / medium / small areas ÷ 15 at 1 / ½ / ¼ (the
  engine's factors): shells, bombs, rockets, the mortar, the coils (flyers too). The R5 Stone Shooting Tower took the map's
  10 m / 20 m burst (R5 had 2.5 m, ours).
- **Buildings**: Factory (power 2), Advanced Lab (power 5), Spark / Bomb Works, Airfield (power 5), Robot Works (power 10),
  Light Tower (the Lantern's upgrade, 18: houses within 33 m grow 0.48 a second, true sight 167 m, power 2); the plants made
  real — **Atom Plant** (25 power, blows up: 10,000 within 33 m, 5,000 to 67 m), **Sun Plant** (15, clean), **Star Furnace**
  (50, blows up: 25,000 within 50 m, 10,000 to 83 m); pulled down, a plant goes quietly (the map's Demolish Plant).
  **Towers to tier 6** — the arrow line's guns (Royal Guard Tower → Gatling → Machine Gun → Whirlwind: 5 shots a second),
  the stone line (Stone Shooting → Cannon → Rocket → Laser Tower, bursting 10 / 20 m), the hero line (Snare → Implosion 40 % →
  Concussion 55 % → Great Concussion), the coils (Storm Coil I–III at Tower Craft 2 / 5 / 10, power 10 / 25 / 50, arcs 3 / 7 /
  10 m), anti-air (Sky Guard → Anti-Air → Flak Tower: three missiles at a time, flyers only). `from` may list several kinds
  (the Cannon Tower from a Stone Shooting or a Royal Guard Tower). **Walls and gates tiers 4–5**: Steel (3,000 life, armour
  100, the Rail Age) and Energy (10,000, 200, the Star Age); the wall card's *All N walls* raises every one.
- **The two wonders** (`js/sim/wonders.js`): the **Star Tower** (on a foundation, Bright Age, 20,000 gold + 50,000 wood, power
  10) launches the **Falling Star** at any spot on the March every 300 s: a flying missile (750 life, armour 250) at 80 m/s
  from the tower, bursting within 20 m of its mark on the way in (the map's 300 units) — **25,000 within 33 m, 10,000 out to
  67 m** to everything on the ground, friend and foe; foes can shoot it down and it bursts where it falls (the map's death
  blast). The **Rift Engine** (the Star Tower's upgrade, Great Weapons 10, 30,000 + 50,000, power 100) opens a rift every 300 s:
  **1,000 a second to everything within 27 m (flyers too) for 10 s**, never stopped. Every blast is a spell's damage (armour
  does not stand, the map's rule; an empire's people and buildings take a quarter — the map's Empire Armor — so your own town
  is hurt, less). Everyone sees the warning: two red rings at the burst point filling until it lands (Spell Kit indicators),
  a banner with Look and a ping on the corner map; the card says when it is ready again; aiming shows the reach under the
  pointer.
- **Wire**: protocol 6 (`launch`, `rift`; the warnings and blasts go to every page); save format 7 (rifts and launches in
  flight; a wonder's clock on its building).
- **Retire** (the reference's A07D on every soldier): chosen soldiers and machines leave for good — no price back, no happiness
  lost — to make room under the 75 for newer ones (a unit card's *Retire* from the Steam Age; bots retire the oldest when the
  room runs out).
- **Measured** (the checklist's "R9 results"): every unit and building of the age table (75 entries: 47 units, 28 + the 7 R5 built
  ahead) built and trained in a Bright Age test town; the wonders' and plants' areas exactly the table's; a bot empire on the
  economy alone reaches the Bright Age at 7,076 s (118 game minutes) and builds or trains 62 of the 83 late unlocks in the hour
  after (the Star Tower, the Rift Engine and the dearest units wait on gold); phone (390 × 844, Low, processor 4× slower) in a
  Bright Age battle of 300 with tanks, walkers, helicopters and jets: median 19.1 / 19.0 / 19.0 ms (far / play / close), 90th
  percentile 30 / 29.5 / 26, ≤ 129 draws, ≤ 621k triangles, 671 MB script memory. A late army at the Iron Regent (his garrison
  cleared): 40 Laser Soldiers + 10 Laser Tanks bring him to 1 % before they fall; one Falling Star takes 3 % (12,500 after his
  Spell Ward) — R12's balance.

**R10 — long sessions, as built (2026-12-18 → 12-22).** Long online worlds that hold up for hours and days. The choices the reference
does not set (all ours, said here once):
- **The caretaker in full** (`js/sim/bot.js` careThink; the room's *When a player leaves* setting, now worded "A helper keeps
  it going" / "The town waits"): from the moment it takes over (a minute away) it notes the town's level — its workers and
  soldiers — and half the store as a floor; then it keeps rations and tax as R4 did, **repairs** hurt buildings (under 85 % of
  their life, the worst first, two at a time, two workers each — the new worker Repair below), **lays lost buildings again**
  on their own spot (a Stables by its chain: the base laid, then raised step by step), works the player's own unfinished sites,
  **trains workers and soldiers back to the level** (the best its barracks and age allow), **defends** with the soldiers
  within 250 m of the town hall (soldiers sent farther are left where they were) and its hero helps when foes come within
  150 m of the town and he is within 300 m. **Nothing big** (owner D8): no age, research, wonder or new kind of building, and
  never below half the gold and wood held when the player left. Its notes are saved with the room (a restart carries them).
- **"While you were away"** (`server/room.js` startAway / tallyAway / awaySummary; `js/client/session-ui.js`): the room notes
  a seat's town and hero when its player has been gone a minute (whatever the setting), counts what happens to it (soldiers,
  workers and buildings lost, foes its people slew, house fires, ages, levels) and on return sends a card: game time away (and
  the wall time, which also counts time the world was empty), gold / wood / food / people / buildings then → now, the age, the
  hero's levels and lives, the losses, what the helper did, and up to twelve of the world's big moments meanwhile.
- **Repair** (`js/sim/works.js` 'mend', for players and the helper): workers sent to a hurt building mend it — from nothing to
  full in **1.5× its build time**, for **35 % of its price** over its whole life, paid as the life comes back (Warcraft's own
  repair defaults; the reference leaves repair to the engine). A crew shares it as on a site. The building's card says what
  mending it all costs. Roads need none.
- **Pause when empty** (D7, R4) stays: the room steps only while someone is in it; a returning player's first join starts it.
  The Your games list now shows each world's day and "waiting for its players (its clock is stopped)".
- **The session pace** (tuning `pace`; New game and the host's tools: *Map pace* 1, *Steady* 0.75, *Long world* 0.5): the
  foes' clocks run at that share — the Regent's Strength (Normal: every 482 s → 643 s → 964 s), the war bands
  ((100 − 9·P) s ÷ pace), the great army (300 s → 400 s → 600 s), the 56 s event roll (→ 75 s → 112 s) and rebel camps
  growing (89 s → 119 s → 178 s). The grace period, the Keep's 600 s respawn, the obelisk's 600 s, the towns, research,
  heroes and the lairs keep the map's times. The New game window and the host's tools show the table for the game's players
  and difficulty.
- **The session timeline** (`js/sim/timeline.js`, saved with the world; the room adds joins, aways, backs and bot players):
  entries `{ t, k, s?, n?, a? }` for ages, war bands and great armies sent and **beaten** (every soldier of one dead: looked at
  every 2 s), quests done, a town's defence and the cargo wagon, obelisks, rebel camps, the Iron Regent's fights and phases,
  victory / defeat, heroes by every tenth level, the Strength by fives, Falling Stars, fallen towns and heroes, the vote.
  At most 800 (the minor kinds go first). An older world's story starts where today's build first carries it on.
  The window (☰ *This world's story*) groups it by day with filter chips (Towns, Battles, The Keep, Quests, Heroes, Players);
  the win / lose screen shows its biggest moments.
- **The day clock** (`dayClock(time)`): a day on the March is **48 minutes of play** — the Schedule Kit's own pace
  (0.5 game minutes a real second), so `createTownLife.update(dt, { day, minute })` fits the world's clock as it is; the
  first day starts at 06:00. The townsfolk themselves still walk R2's errands (the swap is client-side work, not this round).
- **Long worlds' memory** (`js/sim/sim.js` reap): a unit dead 60 s (tuning `reapSecs`) gives up its slot — the slot holds an
  empty record until the next unit is made into it (the lowest first), its id leaves byId (lookups find nothing, as for an id
  never made), and **orders nobody alive follows are let go** (each held a whole-map flow field: 640 KB). Heroes, wagons and
  the Iron Regent are never cleared. A standing order lets go of its field too and makes it again (from the cache when it is
  still there) when one of its people is pushed off his slot. Pages are told **slot by slot** (a slot whose unit changed is
  born again: `js/net/snap.js` keeps the id per slot, the worker too); a reconnect or a restart makes the page forget the units
  it knew (`reset`). Saves keep the gaps as `null` with the free list (format 8), so a loaded world takes the same slots.
- **A crash found by the long run, fixed**: a formation whose every slot was held (or whose ground round the goal was full)
  had no slot to give and the step threw (`assignSlots`) — at ~45 game minutes with 8 seats the old build stopped the world.
- **The server's cost** (all sim, behaviour the same): flow fields searched only as far as an order's people stand plus
  160 m (`need`; a shared army field widens when a later caller is not reached), the search on two per-side tables made
  once per grid version instead of a function call per neighbour (a whole-map field ~21 → ~12 ms measured side by side, ~8 ms on a quiet processor; a 200 m order ~1.6 ms);
  foes pick a building to break from the 32 m squares within reach (they looked at every building of every town);
  a soldier looks for foes only among the other side (idle soldiers looked through their own town-mates every think).
- **The stream** (`js/net/snap.js`, `server/room.js`): units in the outer part of a page's view (past 55 % of its radius)
  send their small changes every other update; a unit on the move faces the way it goes on the page (a facing is sent only
  when 20° off its heading); a fight's repeated blow once a second, life in steps of 3 / 255, a press's jostle only past
  0.4 m; past 240 bytes in an update a unit sent less than 0.6 s ago waits with its small changes, past 520 every small change
  waits (who waited longest goes first next time); deaths, a unit coming into view or leaving it always go at once. A
  building's change goes as what changed since the record the page last had (`js/net/diff.js`); your own buildings' bars
  far from your view every 2 s; houses' people in steps of 2.
- **Protocol 7**: `create.pace`, `timeline` (the story asked for), `mend` among the empire's orders, the `away` message,
  building diffs, facings implied by speed, `watch` (tools only: refused unless the server runs with `tools`, never on a
  stable build — the soak's pages). **Save format 8**, room format 2 (pace, away records). Every older save loads
  (fixtures 1–7 in `tests/fixtures/`, and `room-r9.json.gz` — a world as an R9 room server wrote it).
- **The 2-hour soak** (`tools/r10-soak.mjs`, 12-22: a real room server in one process, 8 seats — 7 bot players and Ann, played by
  the bots for 30 game minutes, then away with the helper on — 8 pages on real WebSockets, the clock ×3 = 6 game hours, a
  graceful restart at the hour; at Peaceful so the towns live — at Normal the eight bot towns fell 21–35 minutes in and the
  world was lost at 60, which the R9 build does too by ~40, R12's balance): **0 errors**; heap after a full collection
  36.7 → 38.4 MB over 3 game hours, then (the tool keeping the first world alive) 58.7 → 62.5 MB over 3 more — flat; step
  3.7–6.2 ms mean, worst 86 ms, the ×3 clock kept; a page **0.38 / 0.89 / 3.0 KB/s** median / p95 / busiest 10 s; the
  6-hour save **1.06 MB JSON, 153 KB gzipped, 31–45 ms** to write (every 30 s); after the restart 809 slots = 809, the
  helper back on; Ann back after 5.5 hours: her seat, her town at age 7 with its 82 buildings, the card.
- **Stalls in the first minutes** (lag report #326, the owner's desktop on the live R9: 11.7 s, 5.5 s, 3.3 s, 2.9 s frozen):
  three causes. (1) Shaders built in the first frames (31 at the title's first frame; the near characters' 4–7 at each kind's
  first close-up) → every view of the first minutes (the title's turn, the Crossing at play and far zoom, the trader town of a
  hero alone) is made and its shaders built (the driver's parallel compile, `shared/shader-warm.js`) behind the loading card,
  and Fellhost's lazy near characters are warmed before use. (2) Soldier types baked in play in one go (a Tabard body, its
  paint, face and hair, the clip sampling, the far cards: 0.3–2 s each, several at once when they shared a picture) → the
  army renderer's `pace` waits a frame between every step. (3) A visit's first Tabard build (its data, face and hair set-up)
  happened in play when the bakes came from the browser's store → the hero's close-up character is built on the loading card.
  The building pictures are drawn a frame each. `tools/lag-path.mjs` (title → Play → Play as → the chooser → the first minute
  → the hero's windows), frames ≥ 250 ms after the loading screen, before (the live build) → after: desktop first visit
  **13 (worst 1.1 s) → 0 (worst 185 ms)**, second visit **2 (0.83 s) → 0 (95 ms)**; a phone-sized page with the processor 4×
  slower **43 (worst 2.2 s, 35.7 s frozen in all) → 23 (0.84 s, 19.6 s)** — still glTF reading and face painting in one piece
  (R12 phone pass). Loading: desktop first visit ~13–14.7 → 15.4 s, second 9.4 → 11.9 s.
- **Play as, alone** (the owner, 12-18: "How do I play as an empire? It looks like I have to choose a hero"): solo Play opens
  *Play the March* (`js/client/start-ui.js`) — *Empire and hero* (the default, as before), *Empire* (a town, no hero) or *Hero* (a
  hero, no town) — with the Keep's army (the difficulty) on the same screen; its button reads *Begin* for an empire and *Next:
  your hero* otherwise, and the hero chooser follows only then. An empire alone is never "out" for having no hero; a hero alone
  starts 6 m off the trader town nearest the Crossing (its shops, quests and the lairs round it) — his seat's wagon leaves the
  world (`dropEmpire`, the same hero-only record a Hero seat online gets). The choice and the difficulty are kept on the device;
  `?role=empire|hero|both` skips the screen. Click path: title `[data-act=play]` → `.cm-playas [data-go]` → (with a hero)
  `.cm-hu-choose [data-go]`.

**R12 — balance, bots, phone pass and polish, as built (2026-12-22 → 23).** The last round before the pause (R11 random maps
skipped by the owner). The choices the reference leaves open (all ours, said here once):
- **The pacing report** (`docs/feel-log.md`, `tools/r12-bots.mjs` + `tools/r12-pacing.mjs`): the reference sets no target
  time for an age or a hero level; its rhythm is the Strength clock (creep, Rebel and captain levels by the minute). The
  report puts the bot players' ages, heroes' levels and trade points beside that clock, 8 seats at Normal, three room codes.
- **XP curve (G1)**: a level is still three quests' worth, × (0.4 + 0.06·L) below level 10 — level 2 needs 160 XP (was
  348): an unpaid hero waited 12–14 min for level 2.
- **Bot players defend like players** (`js/sim/bot.js` defenceStep / campStep / hireStep; the room's bots hire the next bot
  player's hero): 4 watch towers before the war, then 6 + one every two ages (at most 14), each raised along its tower line
  (Guard → Reinforced → Royal → Gatling → Machine Gun → Whirlwind; every third the cannon line from the Steam Age); walls and
  gates a tier up as the ages open them; the worst hurt building mended by two workers once no foe is within 60 m; an army of
  18 + 3 a age (at most 45; 24 for instant / collect runs); a rebel camp within 450 m burnt when the army has 12 and more than the
  Rebels standing at it (home when half have fallen, that camp left alone 5 minutes); its hero breaks a Black Obelisk within
  reach and burns a rebel camp near home while he has more than 4 lives (a run without the heroes at the camps lost 3 towns
  of 8 where one with them lost none: the camps' war bands are what breaks a town); pay 15 % of the gold income to
  the hired hero, 25 % from the Bronze Age (under 25 % the map's pay brings no trade points). Defence spending keeps 60 % of
  the next age's price back except in the last 5 minutes of the grace period.
- **Sound** (`js/client/sound.js`, the shared Sound Lab): only world sounds (rule 88) — bowstrings and tower bolts, deaths by
  the dead's family, hammers on sites, stone falling, a bell for an age, a war horn for the Keep's armies, a house fire, the
  town / woods bed; heard within twice the view's reach of where the camera looks, panned by the screen, ≤ 6 a frame, the same
  sound ≥ 90 ms apart; your own town's news from anywhere; a quiet click under buttons; Settings → Sound (Off / Low / Medium /
  Full).
- **Looks**: the Black Obelisk lit from inside (stone violet, three halos, a faint beam, the ring); houses vary their walls,
  roof covering and roof shape by tier from their own seed, a hut stands at the front of its lot with a yard behind; no grass
  through camp pieces, rebel camps or the obelisk ring; the grass at 70 % height (Biome Kit `makeCover({ scale })`); held
  weapons baked 1.25–1.35× bigger for the baked / card tiers (Fellhost `heldScale`, the close full bodies true size); every
  tier wears the side's colour on its livery pieces (Fellhost army-near: the near tier gets the mid tier's livery blend);
  soldier pictures on Train buttons (Fellhost `army.portrait`: the far card, standing, from the front).
- **Phone pass** (Fellhost + Tabard, measured with `tools/lag-path.mjs --phone --prof` and `tools/frame-battle.mjs --keep`):
  a worn helmet's fitting grid cached by what the helmet is, not by its copy's id (it was cast again — 60–250 ms on a slowed
  phone — for every soldier built); the far cards baked in slices (each pass, each read-back and the mip chain a frame apart)
  and their packing for the bake store a frame later; a new kind's pictures sent to the graphics card one a frame before its
  warm-up draw; a troop tier with nobody to draw sends nothing; the edge arrow 20 times a second; past 12 kinds on a phone the
  least seen (no soldier of it within 450 m for 30 s) is let go and read back when seen again. Numbers (a phone-sized page, Low, the processor 4× slower): the Keep's full fight median 25.9 / 31.9 / 32.9 → 20.9 / 26.9 / 26.9 ms (zoomed out / play / close; 90th percentile 41 / 48 / 49 → 26 / 38 / 42) — still over the 20 ms budget at the play distance (the rest: the scene's matrices and culling ~12 %, the castle and its land ~13 ms alone, particles, two near bodies' cloth); the first-minute path frames ≥ 250 ms 23 → 19, time frozen 23.9 → 19.5 s, 95th percentile 61 → 49 ms (what is left: a new kind's pictures sent in one piece ~250 ms, and each Tabard soldier built — face painting, animation set-up: many small steps, none over 70 ms, still ~500 ms in one frame).
- **Tabard**: `place.seat.<body>` (per-body seat numbers, `tools/blender/tb_prop.py`); the Vanguard plates on women 0.92 ×,
  1 cm farther out, 1.5 cm lower, roll 22°: the helm crossing 59.5 → 33.4 mm (now in the cast pose, arms up; the class's usual).

**Random maps — the same recipe.** A seeded generator places: the start in the middle; the fortress in a random
corner or edge on high ground with one causeway; rebel lands beside it; two trader towns on opposite sides, each ≥ 0.75
of the map's side apart; six waystones on the edges; lairs spread by a minimum spacing (130 m) and about a quarter harder ones
farther from the start; ridges, rivers (with bridges and fords where roads cross) and lakes to the same shares. Checks
on every seed: everything reachable on foot from the start; start → fortress walk 1.3–1.7× the straight line;
no lair within 150 m of the start; every road/river crossing a bridge, every road/wall crossing a gate (lessons rules
22–25).

---

## Multiplayer

- **Server:** Node room server `prototypes/crownmarch/server/`, ports **8730** ws dev, **8731** wss dev, **8732** ws
  stable / droplet (the live server, R4), **8733** wss stable. As built: "R4 — co-op and rejoin, as built" above. The server runs the whole game (empire sim, armies, creeps, waves) at a fixed
  step; the page draws it. The same sim runs in a worker for solo, so solo and online are one code.
- **What is sent:** the units near each player's view (interest areas), packed and only what changed (Wyrmroad's packer
  pattern), 10 updates a second; town numbers every economy tick; events (hits, deaths, builds) as they happen.
  Target ≤ 6 KB/s per player.
- **Joining:** four-letter room codes, invite link + QR, public list (game standards §2). Rooms take any number of people (owner D2): nothing in the sim or the protocol assumes a seat count; the stated limit is what the server and a phone measure (R4: 8 and 16 seats).
- **Rejoin:** a seat token in the browser (`crownmarch.seat`); a dropped player keeps the seat for good in a saved
  world (not 90 s: a long session belongs to its players); the caretaker bot (D8) looks after the town meanwhile.
- **Long sessions:** the world is saved to disk every 30 s, on every leave and on shutdown (Oathwild's store pattern:
  write to a temp file then rename); the world pauses when the last person leaves; a session list shows each saved
  world with its age, day and players; old saves stay loadable (save fixtures in tests).
- **Bots:** empty seats can take a bot empire or a bot hero (host's choice in the lobby), so one person can play a full
  game.
- **Host:** the host sets difficulty if no vote, kicks, and can end the session; vote-kick for the rest.

## Controls

| | Phone (first) | Keys + mouse | Controller |
|---|---|---|---|
| Camera | one-finger drag pans, pinch zooms, two-finger twist turns; tap the corner map to jump | W A S D / arrows pan (W = screen north), Q / E turn, wheel zooms, edges pan, middle-drag | left stick pans, right stick turns / zooms |
| Select | tap a unit; press-and-drag draws a box; double-tap selects all of that kind; army / workers / idle buttons | click, drag box, double-click, Ctrl + number groups | a cursor on the left stick; A selects, hold A to box |
| Order | tap the ground / an enemy / a building; the command card for the rest | right click; A attack-move, H hold, S stop, P patrol, B build | A orders, X opens the command card, LB / RB cycle groups |
| Build | build menu → ghost with price and reason → tap to place; drag to draw walls and roads | B, then click; drag for walls / roads | Y build menu, stick moves the ghost |
| Feedback | a marker where you ordered, a ring under the chosen units, a short reply sound; attack pings on the corner map with a jump button | Space jumps to the last alert | Back jumps to the last alert |

Every key shows on its button; hints follow the device (lessons rules 18, 26, 71).

## Performance budget

| | Phone (iPhone-class, 60 Hz) | Desktop |
|---|---|---|
| Frame | median ≤ 20 ms, 90th percentile ≤ 33 ms | ≤ 8 ms |
| Soldiers on screen | 300 (Fellhost tiers: 10 near, mid instanced, far cards) | 1,200 |
| Units in the world | 1,500 (8 × 75 supply + 245 keep + rebels + creeps) | same |
| Draw calls | ≤ 150 | ≤ 400 |
| Triangles | ≤ 700k | ≤ 3M |
| Buildings | House Kit chunks (one draw per 48 m chunk), far towns as outlines | same, higher detail |
| Trees | Tree Kit near + baked far | same |
| Graphics memory | ≤ 500 MB; ≤ 12 baked troop kinds on screen (~15–20 MB each, measured R1) | ≤ 2 GB |
| Server step | 20 Hz, ≤ 10 ms per step with 1,500 units (pathing by cached flow fields, Crowd Kit steering ~2 ms) — R4 measured: 5.3 ms at 8 seats, 20 ms at 16 (see "R4 — as built") | |
| Network | ≤ 6 KB/s per player — R4 measured: 1.6 KB/s median, 5.0 p95 at 8 seats; the busiest 10 s 8.6 KB/s | |
| Load | first view ≤ 12 s on a phone, every shader warmed before the map shows | |

**Army tiers for the strategy camera (R1, with the lead 2026-12-17: no new character system — Fellhost's three tiers,
retuned).** `js/client/units.js` TIERS, passed to Fellhost's `createArmyRenderer` as `qualityOverride`:
1. **The tiers follow the zoom.** The hand-over distances are measured across the ground from the camera, so the zoom
   decides: zoomed out every unit is a far picture card (2 triangles) — on phones from ~45 m out, so the play zoom (~70 m,
   ~105 m upright) is cards and the hand-over band sits between zooms players rest at; on desktops baked soldiers reach
   ~80 m across the ground; full Tabard bodies only zoomed right in, and **only for the chosen units** (Fellhost's
   new `nearOnly` option) — a pool of **4 on phones** (each full body costs ~4 ms of a 4×-slowed phone's processor; 5
   took the zoomed-in median to 21.8 ms), 16 / 24 on Medium / High. Heroes join the pool in R3.
2. **A lighter baked tier**: Low bakes ~1,000 triangles a soldier (Fellhost phones 1,500), Medium 1,400, High 1,700, with
   the same meshoptimizer step. The strategy camera never shows a baked soldier closer than ~20 m, where a unit is a few
   dozen pixels tall. (One lighter bake per quality rather than two baked tiers side by side: the zoom already hands
   zoomed-out views to the cards, so a second baked tier would only ever cover the 55–65 m band.)
3. **Many kinds**: one bake per troop kind serves every seat — every seat wears one shared armour look and its own colour
   rides on the livery mask, so more players never mean more bakes. Measured R1 (Low): 15.1 MB (Worker) and 20.5 MB
   (Spearman) of graphics memory each (vertex-animation textures 2.2 MB, packed atlas 5–11 MB, far cards 7.6 MB) →
   **a phone cap of 12 kinds on screen** (~240 MB, leaving the rest of the 500 MB for the land). Fellhost keeps bakes for
   the whole visit (a second battle prepares in 0.75 s). Still to build (R3, when the age table brings dozens of
   kinds): bake a kind only when it first appears (now every kind bakes at load — R1 has two), keep bakes in IndexedDB
   between visits (or pre-bake to files if that measures cheaper), and drop the least-seen kind past the cap.
   **R3 built the first two** (Fellhost `army.ensure` + `bake-store.js`; numbers in the checklist's "R3 results"); dropping
   the least-seen kind past the cap is still to do (a 340-unit battle with 10 kinds stayed in budget).
4. **Measured** (R1 acceptance, `tools/frame-cost.mjs`: phone-sized page 390 × 844, Low, processor 4× slower, desktop
   graphics card, 300 units marching, 20 chosen): numbers in `agent/crownmarch-checklist.md` "R1 results".

---

## Rounds

Each round is sized for one helper session and ends with the hand-back card (game standards §12). Tests every round:
rules as `node --test`, strict `tests/walk.mjs` for new screens, phone + desktop look at new screens only.

| Round | What | Acceptance checks |
|---|---|---|
| **R1 — Ground, camera, orders** | Folder, title (☰, What's new, Report a bug, Credits, account pill), `data/tuning.json` + tune panel; the March blocked out (heights, river, ridges, Keep crag, towns as markers) shown in the Realm Kit view or our own ground (decide in round); strategy camera for touch / keys / pad; the 4 m grid; tap + box select; move orders with markers; pathfinding on the grid (walls and buildings block); Crowd Kit steering; corner map; the sim in a worker | 200 Tabard workers walk across the map on orders without overlap; W pans north at every camera turn; phone frame ≤ 20 ms median with 300 units; strict walk passes on title + map; path tests (blocked cell, gate open / shut) |
| **R2 — Empire core** | Start wagon + unpack; workers build road, hut, farm, foundation, woodcutter, town hall, campfire, barracks, wall, gate, watch tower on the grid with the road rule; staged construction; chopping trees; the 5 s economy tick, houses growing every 7.5 s with tiers, comfort reach rings, house fires; the town panel; ages 1–4 | Economy rule tests reproduce the reference formulas (food, happiness, gold, growth, tiers) on fixed inputs; a hut beside no road is refused with the reason; a gate refuses to close with a soldier in it; houses grow from Hut to House by age 4 in a scripted run |
| **R3 — First fights: the playable slice** | Barracks units for ages 1–6 (Fellhost tiers, Tabard looks), attack / attack-move / hold, counters, ranks, towers shooting; lairs spawning creeps near a hero; the Regent's Strength clock; **one hero** (Warrior): levels, attribute points into 8 skills, class book levels 1–3, lives, camp rest; a first **Black Keep** (castle, boss, 30 guards, respawn) and the first waves after grace; win and lose | Solo: one empire with walls, gates and roads plus one hero can be played from wagon to a wave held off and the boss reachable; a bot run of 30 min has no errors; hero 1 v 1 / 1 v 2 / 1 v 3 sims per §13; phone + desktop look; **owner plays the slice** |
| **R4 — Co-op and rejoin** | Room server 8730–8733, lobby (codes, QR, public list), server-run sim, interest-area updates, seat tokens and rejoin, autosave every 30 s, session list, host tools; hiring a hero (pay slider); give food / trade points / share control; bot hero and bot empire for empty seats (simple) | Two browsers + a phone play together; one closes and rejoins to the same seat with the town grown; server restart resumes the world; save round-trip test of every field; ≤ 6 KB/s measured |
| **R5 — Ages and research** | Ages 5–12 content (units, buildings, towers, walls / gates tiers 2–3) per D1 — the reference's history; new Tabard sets and weapon props where the ages need them; the science lab, research screen, all 16 lines, tech tiers unlocking elite units; power plants and power cuts; profiles | Research tests (progress and cost per 2 s, offer rule, abort); every age 1–12 unlock reachable in a scripted game; power cut pauses powered buildings |
| **R6 — Heroes in full** | All 7 classes with their books 1–10 (Spell Kit looks, areas not bullets), the 3 hero types, items and shops in trade points, one-per-slot rule, potions, material drops, forging (5 chains), the Builder camp (hideout, campfire, forge, library, traps, temple, tower 1–10), the General's mercenaries | Class sims 1v1/1v2/1v3; every recipe in `forging.json` reproduced; item cards show numbers; strict walk on hero, bag, forge, shop screens |
| **R7 — Quests and events** | Town quest givers, wandering givers, quest monsters by hero level, camp defence, cargo wagon escort, XP rewards; the 56 s event roll: Black Obelisk, rats, plague, baby boom, rebel camps with workers, towers and war bands; desertion to the Rebels | Event odds measured over 10,000 rolls; each quest completes and pays the formula; desertion happens below 200 happiness |
| **R8 — The Black Keep in full** | The whole garrison (127) and the rebels nearby, respawn, the two wave armies + big army, captains by strength level, difficulty vote with all 8 levels, the boss fight (summons, phases), the shared win screen (D4: killing the boss is victory) | A bot party can take the Keep on Easy; waves scale per the formula at each difficulty; the boss's death shows every player the win |
| **R9 — Late ages** | Ages 13–20 content per D1 — the future ages with NEW models: future soldiers and their guns (Tabard sets + weapon props), vehicles and aircraft (Vehicle Kit / Blender), any paid fal job named to the owner first; towers to tier 6, walls / gates tiers 4–5, the two wonders | Every unit and building in the age table placeable / trainable; wonder damage areas match the table |
| **R10 — Long sessions** | Caretaker bot, pause when empty, session pace, a session timeline (ages reached, waves held), old-save loading, a full 8-player bot soak (2 h) | 2-hour bot soak with no errors and steady memory; a week-old save loads |
| **R11 — Random maps** | The generator from the recipe, its checks, a seed picker in the lobby | 100 seeds pass every check; distances inside the ranges |
| **R12 — Balance, bots and publish** | A pacing bot (time to each age, hero level per hour) tuned against the reference's rhythm, bot empires that build like a player, a phone frame pass, icons, sounds, games.radgh.com entry | Pacing report in `docs/feel-log.md`; prepublish check passes; live look desktop + phone |

The playable slice comes at R3 (solo). Co-op and rejoin (R4) come before the long-session and content rounds.

## Risks

- **Art for later ages** (D1, owner: new models for the futuristic ages): every age after the Middle Ages needs new
  looks. The list to make, by round: R5 (ages 5–12: pike and shot, early guns and cannon, plate to buff coats) — Tabard
  armour sets and weapon props; R9 (ages 13–20: rifles, machine guns, armoured cars, tanks, aircraft, rockets, future
  troops and machines) — Tabard sets + weapon props for people, the Vehicle Kit / Blender for machines; fal.ai only for
  characters, and only after the job is named to the owner. The largest art job in the playground so far.
- **A strategy camera on a phone over a 3D world** is new; touch select, box select and the command card must fit a
  402 × 780 screen without covering the battle (lessons rules 11–16). Build it first (R1) and look at it on a phone.
- **Hundreds of units pathing on the server** with walls and gates that open and shut: flow fields must be cached per
  target and rebuilt only around a changed gate or wall.
- **Long saved worlds**: a save format that changes every round must keep old saves loading (fixtures from R4 on).
- **Hero numbers grow fast** (level 800, damage in the tens of thousands): every number goes through `format.js`
  (12.5k, 1.2M) so nothing overflows a card.
- **The XP curve and several stats are ours** (Gaps G1–G22), so balance needs the pacing bot early, not at the end.
- **Realm Kit's view is built for 8 km generated realms** — decided in R1: our own ground (see "The map", Ground).
- **Server cost**: a long world with 1,500 units runs all the time while anyone is in; it pauses when empty.
