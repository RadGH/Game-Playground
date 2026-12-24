# Deepmark — plan

A top-down action RPG in the classic style (fixed high camera, click to walk and fight, loot on the floor) that
**plays like Oathwild**: Oathwild's classes, spells, combat, monsters, items, affixes and uniques, imported — never
copied. Generated dungeons and zones, a mostly linear world that rises in level, gear slots that open as the hero
grows, tiered affixes, ranked skills with +skills on gear, and an endless generated endgame later.
Independent project by Radley Sustaire. Sandbox. Working name **Deepmark** (Guessed — see §0.4).

## §0 Owner rulings (2026-12-06, verbatim; another game's name removed as "[another game]")

### 0.1 The brief
- "I still want a game that is top down like diablo 2 but plays like oathwild or thousand vale. Rogue loot was
  ultimately a failed attempt. … I want all the items and spells in it."
  *(Claude docs may name other games; nothing in the game does.)*
- "Let's try that and no need to copy existing saves. I also want better item categorization where some slots only
  appear at higher level so at level 1 you aren't getting literally everything in the game, only the good stuff for
  low levels, and higher levels get more things. [Another game] does this like you don't get helmet or shoulders until
  like level 20 but we should use our own numbers. I also think we should lean heavily into generated maps for
  dungeons and environments, and have a mostly linear, level scaling world map. Eventually i would want enchanting
  and other item professions but not yet."
- "We should make use of the avatar system for dialogs and unit frames."
- "Let's also add tiered and level restricted affixes like [another game], where you won't find + all skills until
  later as an example. I would like plus skills system again so many we should rework skill trees so you can rank them
  up traditionally which is not how oathwild currently builds. I'd like to eventually have endless play like the end
  game of [another game] where you fight procedural dungeons."
- "And you might find 5 attributes at level one and +10 attributes at level ten and so on, higher tier affixes. Lower
  ones can still roll, so you have to look at them to see if the gear is good."
- "Numbers are just theoretical not to be used exactly." — so the "+5 at level 1 / +10 at level 10" and "helmet and
  shoulders at about 20" figures above are illustrations only. The real numbers (§3, §4) are ours, from Oathwild's
  stat scale and level range, kept in data files so they are easy to tune.

### 0.2 Lead's decisions (2026-12-06)
- A separate game that IMPORTS Oathwild's rules and data (classes, spells, talents, combat, loot, affixes, uniques,
  inventory, gear power). Where a rule assumes the third-person camera, it is fixed in the shared file in a way that
  keeps Oathwild identical, or a small option is added. Deepmark-only rules (slot unlock, loot pools by level band,
  zone scaling, tiered affixes, ranked skills) live in Deepmark's own `js/rules` + `data` and wrap Oathwild's.
- Own top-down client: fixed high angle (Splat Town's feel; normal 3D models, Tabard heroes), click to move + skills on
  a bar, WASD + cursor aim, controller + phone twin stick, ground-targeted area spells; walls between the camera and
  the hero fade.
- The world is generated: Dungeon Kit for dungeons; World Build / Biome Kit / Tree Kit / House Kit / Water Kit
  outdoors; a mostly linear chain of zones with rising level; town hubs.
- Co-op later through Oathwild's server code; no save carry-over.
- Affixes: tiers + item level (each affix family has tiers, each with a minimum item level; some only exist from a
  level). Deepmark's own data file reuses Oathwild's affix stats so combat maths stays shared; Oathwild unchanged.
- Skills: traditional ranks (a point a level, rank 1-20, soft prerequisites by tree position + level gates); +skills
  ("+N to a skill", "+N to a tree", "+N to all skills") add ranks on top and may pass the cap. The SPELLS themselves
  (effects, visuals, sounds, Spell Lab recipes) come from Oathwild; Deepmark adds the rank/tree layer. Oathwild's talent
  system stays as it is in Oathwild.
- Endless endgame: generated dungeons that scale without a ceiling — built in round D8 (§8).
- Parked by the owner: enchanting and item professions. *(Enchanting and disenchanting un-parked 2026-12-06, below; the
  other item professions stay parked.)*

### 0.2b Owner, 2026-12-06 (round D2, verbatim)
- "I would like to start outdoors in a town before diving into the dungeon, but that can come later"
- "Add: Gambling system, disenchant, and enchanting. Quests should give multiple rewards to choose from to help encourage
  getting correct gear, not stuff for other classes."

### 0.3 Rules carried from the house docs
game-standards (phone first, every input, ☰ menu, What's new, Report a bug, credits, quality over MVP, §5b loot
rules, §12 strict walk + tuning panel + round cards, §13-15 combat feel, spell looks, Crowd Kit) and every rule in
lessons-from-games. Rogueloot's failures to avoid (owner: "a failed attempt"): a slow global-cooldown pace, a copied
rules set that drifted from its source, borrowed quick looks for heroes, browser popups, jitter. Deepmark imports the
rules (no drift), runs Oathwild's real combat pace, dresses heroes with Tabard from the item data, and draws between sim
steps.

### 0.4 Guessed (Claude's choices, overrule in one line)
- **The name.** The working name "Delvemark" holds a banned word ("Delve", playground/docs/banned-names.md), so the
  folder and the game are **Deepmark**.
- One class per hero for life (no Oathwild multiclass): a classic top-down game's build is one tree set; Oathwild's
  class levels still grow with the hero (health, mana, free trainings).
- Loot lies on the floor (the classic way), not in Oathwild's corpse window; gold is picked up by walking over it.
- Attribute points are spent on the class's main attribute automatically until the character sheet arrives (D2).
- The rogue's first skill is Fan of Knives (an area skill, game-standards §13.1; the pack sim showed Eviscerate alone
  losing half its first rooms).
- Ranked passives (D4): two of the class's own Oathwild passives in each tree, ranked 1-20 (§5).
- First zone and its dungeon names, the scout Tess, the hub names (Millbridge, Stonecross, Highmere).
- **Round D14 (fresh eyes), not asked for by the owner:**
  - The guide: a next-step line on the HUD and a gold pointer to it (`js/rules/nextstep.js`, `js/client/guide.js`); in a
    dungeon it gives words but no arrow (finding the way is the game); with no quest in hand it names where the road goes on.
  - The welcome toast now teaches the arrow instead of naming the reeve's well.
  - A wait of two seconds or less on a skill says nothing; a longer wait is said once, not again until it is over.
  - A click on gold walks to it (it used to throw); goods have no Wear button.
  - Item cards drop Oathwild's Speech line and its Weight and Durability rows; a fall never wears gear in Deepmark
    (`boot.js`: respawnLoss 0) — there is no smith's repair here.
  - The reeve's greeting names the hero's craft by class (`talk.json _craft`).
  - Narrow phones: 44 px skill slots (were 48, edge to edge).
  - The cleric: holy spells' level-power from 25 (`ranks.json levelPower.fromLevelBy`) and the trait Consecrated arms from 26
    (its name and numbers are mine).

- **Round D15 (the fresh-eyes list's leftovers), owner away — every one of these is a guess:**
  - Talk: "Skip all" shows every line of the part as one card and stays on for the rest of that talk (not for the next
    talk); the words themselves take a press.
  - The first cellar's numbers (`world.json firstCellar`: overHero 1, eliteOverHero 0, hp 0.85, dmg 0.75), that they bind to
    the level the hero walks in at, and that the boss and his guards are left alone.
  - Points spend themselves only for a hero who has NEVER spent one by hand, only to level 5, always leaving the newest
    (`ranks.json autoSpend`); into the starter skill. The guide's line shows from level 2, once per hero, 40 s at most.
  - The hero's outline is gold, 2 px, in every place and on every device; the ring is 1.35× on a phone. The camera is the
    owner's (§2, 2026-12-06 "killed by something off screen"): not touched.
  - The Reedwater only: cover at 0.62 height with a 2.6 m trodden ring, reed clumps none within 5 m of the causeway, to
    0.95 m out to 16 m, to 1.4 m beyond. Mirewood and Greymere (the same reeds) are left for the owner's eye.
  - Each passive's glyph and colour (`skill-trees.json passiveIcons`): Icon Kit glyphs that exist, colour by what it does.
  - A tap on the guide's arrow also talks to / uses what it walks to; a walk ordered that way stops at the first blow.

- **Round D16 (ranged mashers, two more fens, a real act-1 run on a phone, the Stonecross wake), owner away — every one of these is a guess:**
  - **Levers are pulled by walking up to them** (`js/rules/gates.js`: a lever or a bar within 2.6 m, a cracked wall within
    3.2 m). Every dungeon of two floors or more has shut its boss's room behind a portcullis since round D1 and nothing in
    Deepmark could pull the lever: no boss could be reached on foot. A top-down game has no "use" on a wall, so a touch does it.
  - The guide inside a dungeon: "…A lever in a side room opens his gate." from the way in; once the hero has stood within
    11 m of the shut gate the gold arrow shows the lever — the one arrow inside a dungeon (D14 said none: "finding the way
    is the game"; a lever in a dark side room on a phone is not that).
  - **The first cellar never grows past a level-1 hero's version** (`world.json firstCellar.heroCap` 1). D15 had it grow
    with the hero ("come back stronger and they are stronger"); a hero who fell and came back met a harder cellar each time.
  - **"A fresh start"** (`ranks.json classStart`): the ranger +20 health and +40 % bow damage, the rogue +15 and +20 % melee,
    the bard +18 and +30 % melee, in full to level 3, fading, gone at level 6. Its name and numbers are mine.
  - **The flask fills from the spares every 8 s out of a fight** (`world.json flask`; Oathwild's 30 s is untouched).
  - Mirewood and the Greymere shore take the Reedwater's reed rule; their far reeds stop at × 1.2 (their own tallest), not 1.4.
  - A fallen hero in Stonecross and Highmere wakes at [-37, 0.5] on the high street looking east (it was [-43.5, 0.5], 12 m
    from the west gate); Millbridge's wake looks east too. After a fall out of doors the wake's words leave the cellar out.
  - **The first cellar's boss and his guards carry 45 % health and 25 % damage of their share** (`firstCellar.boss`), set for a
    new hero in the starter kit who dodges nothing. D15's What's new said "its master is as tough as before"; he is not now.
  - A long walk goes straight only when a hero's width of floor is clear (it stuck on door corners); the gold arrow and the
    foes' edge arrows keep below 230 px on a portrait phone (under the frame, the guide line and the corner map).
  - The bag's card shows "You cannot wear this yet" and the reason in place of a live Wear button.
  - Phones: the level card is a wide band under the guide line (not a tall column over the hero); the target's frame cuts a
    long name short instead of running off the screen.

## §1 What is shared and what is Deepmark's own

| Part | From | How |
|---|---|---|
| Classes, spells, combat, monsters, statuses, items, affixes, uniques, sets, gear power, proficiency, XP per kill | Oathwild `js/rules/*`, `data/*.json` (+ Emberveil / Farhold / Thousandvale tables it reads) | booted as is (`bootRules`), read in place |
| The world sim | Oathwild `js/rules/combat.js` | `createWorld / addPlayer / spawnMonster / step` run in the page at 20 Hz (round 0, single player); co-op moves the same calls onto Oathwild's server code |
| Walls, sight, paths | Oathwild `js/world/dungeon/` (walk, sight, path, kit) | the Dungeon Kit grid as Oathwild's walk; monsters see and path round walls (`dungeonAI`) |
| Bodies, spell looks, hits, swings, loot glows | Oathwild `js/client/render/*` (actors, fx, spell-look, moves, swings, dungeon-draw, loot-bags) | imported; fed with the sim's events |
| Heroes, townsfolk, portraits | Tabard (`createTabard`, `portrait.js`) | heroes dressed from their item data; portraits of the real models |
| Dungeons | Dungeon Kit (`buildDungeon`, `validateDungeon`, `scene3d.js`) | a brief generated per descent (`js/rules/briefs.js`) |
| Menus, controller, touch, reports, toasts | UI Kit | as is |
| Slot unlock by level | Deepmark `data/slots.json`, `js/rules/slots.js` | own |
| Loot pools by level band | Deepmark `data/loot-pools.json`, `js/rules/loot.js` | own, wraps Oathwild's `rollShare` |
| Tiered, level-gated affixes, +skills lines | Deepmark `data/affix-tiers.json`, `js/rules/affixes.js` | own, same stat ids |
| Ranked skill trees, +skills | Deepmark `data/skill-trees.json`, `data/ranks.json`, `js/rules/ranks.js` | own; Oathwild's `castRow` asks `rules.rankLayer` |
| Level curve | Deepmark `data/levels.json` | laid over Oathwild's in memory (same XP for 1-10, cap 30) |
| World map, zone scaling | Deepmark `data/world.json`, `js/rules/zones.js` | own |
| The Endless Deep (D8) | Deepmark `data/world.json endless`, `js/rules/deep.js`, `data/bosses.json deep_*` | own; Oathwild's `proficiency.js` reads `reqIlvl` |
| Dungeon templates | Deepmark `data/dungeon-themes.json` | own |

**Small options added to shared code (Oathwild identical, its 650 rules + world tests green):** `spells.js` exports
`scalePower`; `classes.js castRow` asks `rules.rankLayer` last (Oathwild never sets it); `dungeon-draw.js` takes
`roof: false` (the kit's cutaway walls); `loot-bags.js` exports `makeGlow`; Tabard `portrait.js` takes any posed model
(`{ group }`: monsters' fal bodies, critters) without changing its Tabard path.

## §2 The top-down client

- **Camera**: fixed, 45° turn (the classic diagonal over the dungeon grid), 56° down, 27 m (23 m on a phone), a narrow
  34° lens; follows the drawn hero with `1 - exp(-k dt)`, leans a little toward the cursor; all in `data/tuning.json`.
- **Walls**: the kit's cutaway walls (3.2 m) with the upper part left out of the picture, and a see-through circle:
  fragments between the camera and the hero, above the hero's feet, are dithered away in a soft round window (one
  shader patch, no transparency sorting). Roofs and trees get the same patch outdoors (D3).
- **Controls**: mouse — left click walks / attacks what is under it (hold to keep going; Shift = attack in place),
  right click = the chosen skill at the cursor; keys — WASD (W = up the screen), 1-6 skills at the cursor, Space attack,
  Shift roll, Q draught, E pick up / talk, Alt every item name, I bag, K skills; controller — left stick walks, right
  stick aims, RT attacks, X/Y/RB/LB/LT skills, B roll, A pick up, d-pad draught / bag / skills, Start menu; phone — left
  stick walks, right stick aims and attacks (a tap swings at the nearest foe), the skill bar above, roll and pick-up
  buttons, a tap on the floor walks there. Ground spells land at the cursor (mouse) or on the nearest foe ahead (pad,
  phone). One key table (`js/client/keys.js`), rebindable on the Controls screen.
- **Loot** on the floor: the loot sack with Oathwild's rarity glow and beam, the name in its colour (clickable /
  tappable), labels pushed apart, gold picked up by walking over it.

## §3 Gear slots by level (our numbers)

| Level | Slot opens | Why then |
|---|---|---|
| 1 | Main hand, off hand, chest, legs, feet | a hero can fight and wear a body from the first kill |
| 3 | Hands | the first new kind of drop in the first zone |
| 5 | Ring | jewellery joins as the second zone opens |
| 8 | Neck | the last act-1 zones bring a new hunt |
| 11 | Head | act 2 begins with helmets |
| 14 | Second ring | |
| 18 | Shoulders | round D5: mantles, spaulders, pauldrons by tier (`data/late-gear.json`), each with its Tabard piece |
| 22 | Waist | sashes, belts, girdles |
| 26 | Wrists | cuffs, bracers, vambraces |
| 30 | Back | a travelling cloak, a war cape (cloth: anyone) |
| 36 / 45 | Trinket / second trinket | charms and idols (no Tabard piece); past the level cap until it rises, for the endless depths |

**Round D5:** the later slots have real bases now (Deepmark's own, laid over the item table in memory: `js/rules/late-gear.js`),
in the 18+ loot band; Oathwild's sheet and equip read `rules.gearSlots` and its `tabardItems` asks `rules.tabardLayer` (Oathwild sets
neither) so the pieces count and show (a worn piece replaces what a named set's chest or gloves fold in); item icons rendered
from the Tabard pieces (`tools/late-icons.mjs`). A new kind of gear every 2-4 levels through act 1, so every zone has something new to hunt. When the cap rises, new
rows go ABOVE the old cap; an opened slot never moves down. A slot that is not open never drops (and a unique or set
piece for it is skipped); a "future" slot stays out of every roll until its bases exist. Data: `data/slots.json`.

## §4 Loot pools by level band, tiered affixes

**Bands** (`data/loot-pools.json`, by the level of whatever dropped it; each band adds to the ones before, so the pool
only widens):
- 1-4 "first steps": 7 weapon kinds, wand / staff / sceptre, cloth / light / medium body armour, boots, gloves,
  buckler, quiver, ring — **75% of rolls steered to what the hero's class can use, 55% at least magic**.
- 5-9: the rest of the common weapons, tome / orb / focus, heavy armour, shields, helmets, necklaces, the first named
  armour sets (Oathwild's level-5 sets) — 60% steered, 40% magic+.
- 10-17: warhammer, halberd, javelin, the rune aegis / spellguard orb, heavy helmets, kite shields, the amulets, the
  level-7 and level-9 named sets — 50%, 35%.
- 18+: everything — 45%, 30%.

**Tiers** (`data/affix-tiers.json`): every affix family keyed by the stat it changes (Strength, Health, Armour,
Critical chance, Spell power, Enhanced damage, Attack speed, …). A tier = [minimum item level, low, high]. Attributes:
2-4 from item level 1, 4-7 from 6, 7-10 from 12, 10-14 from 18, 14-19 from 26, 19-25 from 36 — about 1.5x a tier,
a new tier every 6-10 item levels, keeping pace with monster health. **At item level N every tier whose minimum is
<= N can roll**, weighted 1, 1.5, 2, … from the lowest (`tierLift` 0.5) — a level-30 ring can still be a +3, so
reading the card matters. The card shows each roll's tier and range ("Strength +6 · Tier 2 of 6 · 4-7", with a bar of
where it fell), on by default, a Settings switch to hide it.

**+skills** (Deepmark's own lines, level-gated): "+1 to a skill" from item level 4 (weapons, off hands, necklaces,
gloves), "+1 to a skill tree" from 12, "+1 to all skills" only from 24 (weapons, necklaces, rings; rare or better).
Each has its own tiers (+1, then +1-2, then +2-3). Oathwild's own "+1 rank to <class> spells" affix is replaced by these.

## §5 Ranked skills and +skills

- Three trees per class (`data/skill-trees.json`), every skill an Oathwild spell of that class; six tiers that open at
  levels 1, 3, 6, 10, 15, 22; a skill above tier 1 needs a point in a lower skill of its tree. The class's starter skill
  is free at rank 1; **one point every level**; rank 1-20 by points.
- **Per rank** (`data/ranks.json`): power +14% a rank to 8, +10% to 16, +6% after (rank 8 = 1.98x, 16 = 2.78x,
  20 = 3.02x); mana +6% a rank; area +2% a rank up to 1.4x; a ground spell's linger +3% a rank up to 1.6x; cooldowns
  never change. Power goes through Oathwild's own `scalePower` (damage, heals, barriers, summons; buffs at half).
- **+skills**: gear adds ranks on top of points (a rank-20 Fireball with "+2 to Fireball" casts at rank 22); they count
  only on a skill with at least one point; "+N to a tree" counts on every skill of that tree; "+N to all skills" on all.
- Oathwild's combat reads it through `castRow`: Deepmark's `rules.rankLayer` scales the row (`js/rules/ranks.js`).
- **Ranked passives (round D4)**: each tree also lists `passives` — two of the class's own Oathwild passive nodes (Hard
  Strikes, Iron Body, Fire Study…), on the same tiers with the same soft prerequisite, a point a rank to 20, +skills from
  gear on top (a "+1 to Hard Strikes" line can roll). A rank is worth Oathwild's one-rank numbers × `ranks.json passive`:
  1x, 5x at rank 5, 8x at 10, 11.5x at 20 (Hard Strikes: +6 / +30 / +48 / +69 % melee). They reach combat through
  Oathwild's sheet: `sheet.js collectMods` asks `rules.modsLayer` (Deepmark's passive sources; Oathwild sets none).
  Never on the skill bar; the skills window draws them as round nodes with the next rank's numbers.

## §6 Portraits (owner 2026-12-06)

Tabard's portrait rig (`avatar-3d/tabard/js/portrait.js`) renders the real 3D models to pictures with the game's own
renderer (no second WebGL context) — the real models, so it is not a 2D avatar (lessons 19).
- **Unit frames**: the hero's (round "party" crop, health, mana, name, level), the target's (a monster's own model —
  the rig now takes any posed model — or an NPC's), and party frames waiting for co-op.
- **Talk window**: the speaker's live portrait ("dialog" crop) with the face for each line (`data/talk.json` mood) and
  the mouth opening and closing while the words type; the hero's portrait on the reply side; the speaker lit, the
  listener dimmed.
- **Cost**: a picture is made again only when the look or gear changes (hero), once per kind (monsters: every road thug
  shares one), and every ~90 ms while words type. A hit flinch and the low-health tint are CSS on top, never a render.
  Measured in the browser look (`tests/look.mjs`, `gameEye.state().portraits`), 2026-12-06 on this PC (RTX 3080 Ti):
  the first picture of a session ~460 ms on a desktop page / ~140-260 ms on a 390 x 780 phone page (the portrait
  scene's shaders being built — once), then 17-22 ms a picture on both; a talk of 2 lines made 6 pictures (each face
  and mouth shape once, then reused while the words type). **Not measured: a real phone** (the owner's iPhone) — the
  first-picture build is the risk; warm it behind the loading curtain if it shows.

## §7 The world map (mostly linear, rising in level)

`data/world.json`: acts in a row, each a chain of zones, a town hub at its start, one or two generated dungeons per
zone. Monster levels come from where you are (never scaled down to the hero). Act 1 "The Greywater Reach" (levels
1-10, hub Millbridge with its granary cellar 1-3): The Mill Fields 1-2 (its barrow 2-3, D4) → Rookwood 3-5 (opens once
the barrow is cleared; its caves 5-6) → Bleakmoor 5-7 (opens once the caves are cleared) → Cragpass 7-8 (opens on
Bleakmoor's named elite) → The Broken Keep 8-9, the keep below 8-10 and its lord (opens on Cragpass's named elite) — all
open in round D5; Bleakmoor's own dungeon (the Drowned Hold, 6-7) and Cragpass's (the Old Pass Mine, 7-8) in round D7.
**The world map window (D4, M / menu / any waystone):** the act's road from the town through every zone in order, each
stop with its levels, open / closed (and what opens it) / later, its waystone found or not, its dungeons cleared or not;
from a waystone it is the travel screen (a Travel button on every found waystone). Data: `zones.js actMap` /
`zoneState` (a zone's `opens: { cleared: zoneId }` rule in world.json). Act 2 "The Duskwater" 11-20 (hub Stonecross, round D9:
opens once the Broken Keep is cleared, by a road east off the keep's road; its first half — the Reedwater Fens 11-12 and the
Sunken Chapel 12-13 → Mirewood 12-14 (opens on the fens' named elite) and the Rotting Hollow 13-14 → Greymere Shore 14-15 (opens once
the Hollow is cleared) and the Drowned Abbey 14-15 with the act's middle boss at 16; the second half, round D10 — the Saltreach 16-18 (opens once the abbey is cleared, by a shore road east off Greymere) and
the Wreckers' Caves 17-18 with Captain Vell at 19 → the Duskmouth 18-20 (opens on the Saltreach's named elite) and the Sunken
Cathedral 18-20 with the act boss, Morrowmaw the Duskwater Wyrm, at 22),
act 3 "The High Barrens" 21-30 (hub Highmere, round D11: opens once Morrowmaw falls, by a road east off the Duskmouth; its first half — the Windscour 21-22 and the Dust Kings' Tombs 22-23 (Varnoth the Dust-Crowned at 24) → Rimewood 22-24 (opens on the Windscour's named elite) and the Rime Halls 23-24 (Hrimmar the Rime Troll at 25) → the Glass Barrens 24-25 (opens once the Rime Halls are cleared) and the Glassfall Vault 23-25 with the act's middle boss, the Shardbound Colossus, at 26; the second half, round D12 — the Stonewood 26-28 (opens once the vault is cleared, by the old kings' road east off the Glass Barrens) and the Stoneroot Deep 27-28 with Gorvash Cinderhand at 29 → the Cinderscar 28-30 (opens on the Stonewood's named elite) and the Crownfire Deep 28-30 with the act boss, Ordrun the Star-Called, at 32). Each place belongs to its act's town (`zones.js homeOf`): walking back,
waking after a fall and "Return to …" go there; the map shows a tab per act reached. Then **The Endless Deep** (§8).

Dungeons are generated per visit (`js/rules/briefs.js`: template + seed + level range + size → a Dungeon Kit brief →
`buildDungeon` → the kit's eight checks; a seed that fails is passed over). Outdoor zones come from World Build / Biome
Kit / Tree Kit / Water Kit with the House Kit for the hubs (D3).

## §8 The Endless Deep (round D8)

Owner (2026-12-06): "I'd like to eventually have endless play like the end game of [another game] where you fight procedural
dungeons" — our own words and numbers (illustrative, in `data/world.json endless`, set with `tests/deep-sim.mjs`).
`js/rules/deep.js` is the one reader; the page and the co-op room run the same calls.

- **Opens** once Lord Hadric falls (`endless.opens.cleared`: the Broken Keep). **Ione the stone-reader** then stands by
  Millbridge's waystone; her talk opens the Endless Deep's window (record, a depth stepper + quick picks, recommended level,
  item level, health / damage shares, floors, swift time, best time, the modifiers). You may choose any depth up to your
  best + 1 (the "deep sigil" of your best).
- **Scaling** (`depthScale`): depth 1 = monster level 10 (a hero fresh from the act, 10-12); +1 level a depth until the hero cap
  + 2 (the floors climb a level each, the last at cap + 2), then the level stays; health +3 % / damage +2 % a depth on the
  way, past it ×1.08 / ×1.06 a depth (compounding, D8b), **no ceiling**; loot item level 10 + 1 a depth, no ceiling (affix tiers to 40 and +skills keep
  opening), and what a piece asks (level, attributes) is read at most at the cap (Oathwild's `reqIlvl` option). **Oathwild's
  monster curve** grows 31.6 % health a level while a hero grows ~12 % (measured: `tests/deep-sim.mjs`); a straight level 30
  skeleton has 719 k health against a hero's 2-6 k damage a second. So above `statLevel` (10) a monster keeps Oathwild's numbers of
  that level and grows by the hero's measured growth instead (`heroGrowth` 1.16 health / 1.14 damage / 1.09 experience a level (D8b);
  `unitScale`); it is still shown, rewarded and looted at its real level. Act 1 (levels 1-12) is untouched.
- **A depth**: the same brief generator (`briefs.js`, `deepRow`): the first floor's template gives the look, every later floor
  borrows another template's monsters (and its rooms when both are dug the same way); 2 floors × 5 rooms from depth 1, 3 × 5
  from 5, 3 × 6 from 15. Same seed + depth = the same layout and modifiers on every page and the room. **Modifiers** from depth
  3 (one, two from 12, three from 25), seeded by the depth: Stonehide, Sharp claws, Proud elites, Gilded depth, Rich seam,
  Swarming, Iron guardian.
- **Objective**: kills fill a bar (ordinary 1, elite 4, named 8; Proud elites doubles the elites, Swarming takes a quarter off
  the ordinary); the goal is 60 % of the depth's whole worth (no need to clear everything). Full → the **guardian** rises 7-10 m
  from the hero who made the kill, in sight (`guardianSpot`): one of three designed fights (`bosses.json deep_gaoler` — the
  Wraith Knight's body, `deep_maw` — the Deep Troll's, `deep_herald` — the Drowned Brute's; two phases, adds at half, adds
  spawned the depth's way), named anew each depth. No boss waits in the plan's boss room. **Swift**: beaten within 4 min + 2 a
  floor → one more piece.
- **Reward** (`deepReward`): a rare or legendary piece the class wants and can wear now at the depth's item level (legendary 30 %
  + 1 % a depth, at most 60 %), 2 more pieces (+1 swift, +1 Rich seam), gold growing 8 % a depth; the record
  (`char.dm.deep`: best, runs, best time per depth); the next depth opens. Then **Go deeper** (straight to the next depth) or
  Return to Millbridge.
- **Co-op**: the room's `go { kind: 'deep', depth }` (the leader's own best + 1 at most, the act done for them); the room builds the
  same depth, runs one bar for the party (`deep` messages: bar / guardian / done), the guardian's fight with the party's
  shares, each hero's own reward; every page notes the record on its own hero.
- **Crowned depths (round D13, `endless.crowned`, `deep.js crownOf`)**: past act 3's depths the deep has milestones. Every
  fifth depth from 25 is **crowned**: its guardian is one of act 3's five bosses come back (`bosses.json crown_*`, each `of` its
  own row: the same body in new colours, drawn bigger, under a new name, with a new fight — one more phase than the first
  meeting or a new mix of marked blows, a court borrowed from the others): **Varnoth Unburied** 25, **Hrimmar the Thawed** 30,
  **the Colossus Reforged** 35, **Gorvash Twice-Burned** 40, **Ordrun the Hollow Star** 45, then round again from 50 with no end
  (the depth's own shares make each round tougher). A crowned depth's first floor is dug as that boss's own dungeon; the bar
  says who it wakes; the guardian still rises by the hero when the bar is full (one rule for every depth, the page and the
  room). **Its hoard** on top of a depth's ordinary reward: the guaranteed piece 3 item levels over the depth's (the tiers and
  +skills that opens; lower tiers still roll, §0.1), +25 % chance of a legendary and always legendary the first time a hero
  beats that guardian, 2 more pieces, twice the gold. **The record** keeps each one beaten (`char.dm.deep.crowns`: how often,
  the deepest, the best time).
- **The record in the world (round D13)**: every town's notice board (the House Kit's own prop on the square; `town.js` spot
  `board`, `js/client/deeprecord.js`) opens the hero's depth record — deepest depth, guardians beaten, swift depths, the five
  deepest best times, the five crowned guardians (beaten / waiting / how far off), what is open next — and the character
  sheet carries the short form. This hero, this device (public lists stay parked).
- **Guessed (overrule in one line)**: Ione and the waystone as the way in; depth 1 = level 10; the level stops at cap + 2;
  (D13) crowned depths every fifth from 25, their names, the hoard's numbers, the notice board as the record's place;
  the shares; the bar at 60 %; the swift time; the three guardians; a depth rerolled every visit (only its modifiers are fixed).

## §9 Rounds

- **D0 (done 2026-12-06)** — this plan, README, docs, project rows.
- **D1 / round 0 (done 2026-12-06)** — playable: the hero creator (class, name, body, face, the real 3D hero), a
  generated cellar from above with every control, Oathwild's combat and spells, monster packs with their models, the
  boss, loot on the floor obeying slots + bands + tiers + +skills, pick-up, the bag with the paper doll and full cards,
  the skills screen (points, ranks, gear ranks), portraits in unit frames and the talk window, death and rising again,
  ☰ menu, What's new, Report a bug, Credits, Settings, Controls; rules tests; a desktop + phone browser look.
- **Lead review (2026-12-06, done)** — rounded roll numbers match the card lines; brighter top-down fill + a glow ring
  under the hero + a wider see-through circle; the first-room pack sim per class (`tests/pack-sim.mjs`); go-live prepared
  (games.json entry + in-game card, `deepmark` on the reports list), not published.
- **D1b (2026-12-06, owner reports #277-#279)** — everything built behind the loading screen (bodies, loot glows, spell
  kit, portraits, every material: `prepare()`), the sim asleep until the hero is in, no monster at or in sight of the way
  in, 4 s of arrival grace, the named elite on the deepest floor and capped at hero level + 1 in the first zone, packs
  lighter (0.35 / 0.45), Send a lag report (Oathwild's lag recorder), the first-three-rooms sim per class.
- **D2 (done 2026-12-06) — Millbridge, the starting town, outdoors** (owner: "I would like to start outdoors in a town
  before diving into the dungeon"; then "Add: Gambling system, disenchant, and enchanting. Quests should give multiple
  rewards to choose from"). What landed:
  - **The town** (`js/rules/town.js` reads `data/town.json`; `js/client/town.js` draws it): a House Kit description —
    the kit's street planner lines the high street and the chapel lane from the world seed; the inn, smithy, chapel and
    water mill; the market square with its well and stalls; a stone bridge over a stream (its bed carved into the ground,
    the Water Kit's water on it); two new **House Kit pieces**, `cellar-door` (look open) and `waystone`. The Biome
    Kit's temperate wood round the town (Tree Kit trees, rocks, flowers, its ground cover), kept off every street, house,
    the stream and the named people's spots. Same world seed (saved with the hero) = the same Millbridge every visit.
  - **Walking in the open** (`js/rules/townwalk.js`): a 0.5 m grid over every collider, the stream blocked except on the
    bridge's deck (walked at its height); paths round houses (A*, pulled straight). The play code is now one place runner
    (`play.js startPlace`) for a town or a cellar: same hero, sim, camera, windows.
  - **People**: Reeve Aldous (the task: clear the granary cellar), Brannoc the smith (Buy / Sell / Gamble), Sister Maelis
    (heals you and fills your flask for nothing), name tags (tap to walk there and talk), "!" / "?" over the reeve; 12
    townsfolk (6 on Low) on Schedule Kit days, dressed by Tabard's town & trades wardrobe. A safe town: no monsters,
    weapons stay sheathed.
  - **The way down and back**: the cellar door across the bridge → the cellar (behind the loading screen); dying → you
    wake at the chapel; a cleared cellar → a "Return to Millbridge" button (R / Back on a pad, also in the menu any time,
    with a question if the cellar is not cleared) → you step out by the waystone. Hero, bag, gear, gold, spare draughts
    and the task are saved; Continue starts in town.
  - **Draughts**: Oathwild's flask (2 sips) — out of a fight a sip only comes back from a spare draught you carry (start
    with 4, buy more at 12 gold + 2 a level, carry 10); the healer fills the flask.
  - **Quest rewards to choose from** (owner): `questRewards` offers 3 pieces the hero's class WANTS
    (`data/class-wants.json`: armour tiers, weapon kinds, off-hands) and can wear now, each for a different open slot, at
    the task's level (one rare, two magic), plus one plain option (gold or draughts); full cards with compare. On top: the
    task's 60 gold and 120 experience.
  - **Gambling** (owner): at the smith, pick a kind of piece your level has opened; price = (40 + 9 × (level − 1)) × the
    slot's factor (rings 1.5, necklaces 1.6, weapons 1.2…); item level = yours −1 … +2; odds shown in words: magic 8 in
    10, rare about 1 in 6, legendary 1 in 50 — never a plain piece; 70 % of crates hold a kind your class wants
    (`data/town.json gamble`).
  - **Reports #280-#282** fixed: a dying monster's warnings vanish in the same step (Oathwild's sim, both clients, a test,
    lessons rule 92 sharpened); bag drag and drop + Wear in off hand; one thin rarity border per piece.
  - **First play**: everyone's body, every picture and shader built behind the loading screen, the HUD laid out under it;
    cold browser, 20 s walking from the inn to the cellar door: worst frame 117 ms desktop (1707×791), 100 ms phone;
    straight into a cellar: 17 ms both.
- **D3 (2026-12-06) — the enchanter, the Mill Fields, the sheet** (owner: "Add: … disenchant, and enchanting"; lead: the
  first outdoor zone, a roomier town camera, no toast over a window, the character sheet, a stash). What landed:
  - **Odile the enchanter** (`js/rules/enchant.js` reads `data/enchanting.json`; `js/client/crafts.js` draws it): her table
    in the square (a new House Kit piece, `enchanting-table`), the portrait talk, then one window with two tabs.
    *Disenchant*: a magic piece or better from the bag breaks into **arcane dust** (magic+), **glimmer shards** (rare+) and
    a **starheart** (legendary, unique, set) — base by rarity + 0.2-0.3 dust per item level; the window shows the range
    first and a rare or better piece asks (the game's own question). *Enchant* (magic, rare, legendary; worn or carried):
    **add a line** (a free line only: magic 3, rare 5, legendary 7 — set from 1,700 made pieces), **roll a line's number
    again** (same affix, same tier, a new number in the tier's range), **replace a line** (a different affix the piece
    could carry, never one it has); a "skill line" switch makes the outcome a +skills line where affix-tiers.json allows it
    (slot, item level, rarity) for a starheart more. The one promise: the possible affixes are exactly those the piece's
    own maker can roll (Farhold's pool for that base + rarity + item level, Oathwild's own rows for that kind of piece),
    each from Deepmark's tiers open at the item level — the window lists every outcome with its chance and every tier with
    its range and chance before you pay. Cost = base × (1 + 0.08 × item level) × rarity (1 / 1.6 / 2.5) in dust, shards and
    gold. Materials are stacks on the hero (`char.dm.mats`), shown in the bag; the enchanter spends the bag's, then the
    strongbox's. Tests: `tests/enchant.test.mjs` (6: yields, the gates, reroll / replace, costs, 1000 adds = the shown list,
    the save).
  - **The strongbox** (a new House Kit piece, `strongbox`) at the high street's edge on the inn's side (the street houses
    stand in front of the inn's own door on most seeds): your stash, 40 pieces and the material stacks, a tap to move.
  - **The Mill Fields** (`js/rules/fields.js` reads `data/fields.json`; `js/client/fields.js` draws it): out of
    Millbridge's east end (a gravel road on from the mill lane, the "The Mill Fields" spot), a 200 m country road west to
    east, fenced fields of wheat, cabbage and sweetcorn along it (House Kit planFarm: fences, gate, track, hay store; Biome
    Kit crops in rows), a brook (Water Kit) under a wooden bridge, the Biome Kit's meadow with a Tree Kit wood belt from
    24 m off the road, a signpost, carts, haystacks, a **waystone** near the far end and fallen trees closing the road on
    to Rookwood. Six packs at levels 1-2 rising along the road (rats, wolves, cutpurses first; thugs, boars, scarecrows;
    then thugs with a crossbowman), elites only from 60 % of the way (one named); the cellars' spawn safety and reach rules
    for both arrivals; monsters see and walk round fences and trees on the walk grid. The waystone is found by walking up
    to it; then Millbridge's waystone travels there (and it back). R / the menu returns to Millbridge from the fields;
    dying there wakes you in the chapel. **The cellar stays at the town's edge** (Guessed): the reeve's task says "the
    cellar under the old granary across the bridge", the first trip down stays a short walk from where you wake, and the
    D2 loop (and its browser test) keeps working; the fields are the next step out, with their own dungeon in D4.
    Tests: `tests/fields.test.mjs` (5: same seed = same fields, nothing grows on the road / fields / brook, no farm building on the road, the walk from
    end to end over the bridge with every pack reachable, levels / elites / spawn safety).
  - **Camera**: `camOutdoor` 1.22 — the town and the fields 22 % further back (a portrait phone 22 % wider); cellars as
    they were. Townsfolk are shown by distance along the ground (as actors.js measures Tabard's LOD).
  - **Monsters on sunlit ground**: the meadow is bright (luminance ~0.3), so 3:1 cannot hold there; outdoors the monsters'
    glow is raised (`foeLiftOutdoor` 1.7, `foeRimOutdoor` 1.3) until every kind is at least 0.3 brighter than the meadow
    (`tests/contrast.mjs --only fields`, lessons 104 sharpened). Portraits are drawn without the in-play glow (a rat's
    frame picture had washed out white).
  - **Toasts never over a window**: above or below the open window, else they wait until it closes (lessons 15 sharpened).
  - **The character sheet** (C, d-pad right, the corner button): portrait, level and experience, the six attributes with
    where every point comes from and **attribute points spent by hand** (no longer automatic; a dot on the button while
    points wait), body, defence and resistances, attack, magic (Oathwild's sheetOf), the rank layer (points, every learned
    skill's rank as points + gear, every +skills line worn). Tests: `tests/sheet.test.mjs` (3).
  - Still to do from D2's old list: ranked passives, the ring compare on touch + controller polish, hover cards on the
    floor, the level-up card naming new skills, a sound pass (→ D4, done).
- **D4 (2026-12-07) — the barrow, Rookwood, the map, ranked passives, the small gaps, sound, outdoor monsters.** What landed:
  - **The Mill Fields' own dungeon**: a new template, `barrow` (Dungeon Kit theme catacombs: crypts, ossuaries, shrines,
    prisons; skeleton warriors and archers, crypt zombies, a barrow ghoul brute, cultists and grave robbers; a keeper of
    the dead for a boss, a restless named knight; levels 2-3 on two floors; its own grey-green air over Oathwild's cold
    cellar light). Its door is out in the fields: a grassy mound off the road (`fields.json barrow`, the House Kit
    cellar door, open) ringed by Biome Kit standing stones; you climb out where you went in. The granary cellar is now
    Millbridge's own dungeon (`world.json hub.dungeons`); the reeve's task counts only it.
  - **Rookwood** (`fields.json rookwood`, the same planner as the fields made general: farms and brook optional): a 220 m
    earth path through an autumn wood (Biome Kit autumn_deciduous floor and trees, a temperate_mixed belt from 14 m off
    the path), a forest brook and wooden bridge, log piles and a cart, its own light (nearer greener fog, weaker sun,
    warm fill); seven packs at levels 3-5 (wolves, thornlings, root callers, a bear, goblins, mountain lions), elites from
    55 %, one named; a waystone at 72 %; storm-felled oaks close the path on to Bleakmoor. It opens once the barrow is
    cleared (the fallen trees on the Mill Fields' road become a log pile). **A wood from above is a roof of leaves**: the
    see-through shader cuts a tree's crown WHOLE (by where the tree stands: its instance base) and cleanly when the tree
    stands nearer the camera than the hero (+ `canopyBand`) or its base is inside an oval round the hero (`canopyCut`);
    leaves above 2.4 m, bark above 5 m (`canopyHeight`); the crowns beyond frame the picture (lead review: no giant
    leaves, no dither). (The patch now takes the world position from the view-space one,
    so it works on Tree Kit's billboard leaf tufts too.) Rookwood's caves are next round's.
  - **The world map** (§7) and **ranked passives** (§5).
  - **Small gaps**: a ring with both ring slots open compares against each worn ring and offers "Replace ring" /
    "Replace second ring" (touch and pad: real buttons, no toggle); a card over a piece on the floor (mouse hover, press
    and hold on touch, the controller's nearest piece in reach); the level-up card names the skills, passives and gear
    slots that just opened.
  - **Sound pass** (`data/sounds.json`): windows, equip, pick-up by rarity, gold, sell, gamble, enchant (and a failed one),
    disenchant, a skill point, level up, waystones found / travelled, an elite's fall; footsteps by the ground (stone,
    gravel, earth path, grass, forest floor, planks, water); a bed per place; four volume sliders.
  - **Outdoor monsters**: no pale glow; one outline per character (each mesh's child pushed a few pixels out from the
    character's middle and back from the camera), 3 px desktop / 2.5 px phone, dark warm brown (pale gold on Rookwood's
    dark floor, which keeps a little glow); `tests/contrast.mjs` passes an outdoor body on its outline 3:1 against the ground.
- **D5 (2026-12-07) — act 1 to its end.** What landed:
  - **Rookwood's caves**: template `rootcaves` (thornlings, root callers, bears, goblins and bats round a deep troll; a mossy
    green-gold air) behind a cave mouth off the path (the Dungeon Kit's painted `cave-mouth.glb`, backed into a rocky hump of
    mossy boulders; `fields.json rookwood.cave`). The woodcutters' camp (Hob Ashby) near the start of the path.
  - **Bleakmoor** (`moor` ground, a few copses, a moor stream and bridge, a grey overcast air; boars, wolves, ogres, orcs,
    water spirits and bandits at 5-7; the drovers' camp, Wenna Cray), **Cragpass** (`mountain_rock` gravel, the mountain's own
    cliffs and spires kept in the belt from 7 m — `wood.rocks`; lions, goblins, ogres, earth spirits at 7-8; the pass watch,
    Warden Osk), **the Broken Keep** (`gloom_hills` + a blighted wood belt, a violet air; the dead at 8-9; a House Kit ruined
    keep where the road ends — `describeCastle` style ruin, the keep shrunk to 0.62 and two storeys so from above it does not
    cover the screen — and a cellar door in its bailey). Each: a waystone, one named elite (the last elite pack's leader), the
    D4 rules (spawn safety at every arrival, reach capped to the screen, outlines; the zone's own outline colour and air).
    Zones open on a cleared dungeon (`opens.cleared`) or a slain named elite (`opens.slain`, noted on `trip.slain`).
  - **The act boss** (`data/bosses.json`): Lord Hadric the Oathless (the Barrow King's body; `keep_lord` laid into Oathwild's
    monster table in memory) at the bottom of template `brokenkeep` (three floors, 8-10; he is 12). Phase 1 cleave + charge;
    at two thirds "The dead answer" (dirge ring, grave cleave, charge; two skeleton warriors and an archer rise round him);
    at one third "The last stand" (whirling blades, quake, grave cleave, 20 % faster, 15 % harder; two zombies). Every blow is
    an Oathwild special with its warning shape; each phase starts with a 1.6 s pause and his words. A boss bar at the top
    (desktop: centre; phone: under the frames, the target frame steps aside) with the phase marks. His loot: a guaranteed rare
    (65 %) or legendary (35 %) piece the hero's class wants and can wear now (item level = his, capped at the hero's + 1),
    two extra rolls and 140-220 gold.
  - **Quests** (`data/quests.json`): after the cellar the reeve's old seal (the barrow's keeper drops it), the beast of
    Rookwood and the lost forager (Hob Ashby; Elsie Brand bound beside the strongest pack in the caves, freed with E / a tap),
    the moor's beast (Wenna Cray), the guardian of the rockfall and the Oathless Lord (Warden Osk; told to the reeve). 3 pieces
    to choose from (4 for the last) + a plain option, gold and experience; goals count whenever they happened (lessons 41).
    The quest log (J / L / the menu), "!" / "?" over givers, quest marks on the world map.
  - **Later slots** (§3) and their icons.
- **D6 (2026-12-07) — co-op, 1 to 4 heroes in one shared place per party.** What landed:
  - **The room server** (`server/main.mjs`, Fellhost's pattern; `js/net/hub.js` + `room.js` + `protocol.js`, pure): parties by a
    4-letter code (Oathwild's code + name helpers), invite only (code, link `?party=CODE`, QR); the first hero leads, the next by
    join order when the leader goes; the leader's door / road / waystone / map choice moves everyone (`go`), anyone else is
    told who decides. Each place is planned by `js/rules/sim-place.js` — the same module the page's places now use, so the
    room and every page stand on the same tiles from the same seed — and run with **Oathwild's sim** (`createWorld` /
    `addPlayer` per hero / `spawnMonster` / `step`, the walk's settle, the arrival grace, the flask rule) and the boss fight
    (`js/rules/bossfight.js`, split out of the page's). Oathwild's own world server is not reused whole (it runs one big
    persistent world with saves, regions and an editor); its sim, rules, protocol helpers and account redeemer are.
  - **Personal loot**: a corpse's helpers each roll their own drops (`rollDrops` with their own hero: their class, their open
    slots) and only they are sent them; the gold of one roll is split between them; a boss with a loot table gives every hero in
    the place their own guaranteed piece. **XP**: everyone within `party.xpMetres` (40 m) of a monster in a fight becomes one
    of its helpers, so the kill's XP is shared by range (Oathwild's `killXp` divides it by the helpers). **Quest credit**: a
    boss's or a named elite's fall is told to every page; each notes it on its own hero.
  - **Scaling** (`world.json party`): monsters' health x(1 + 0.7 per extra hero), damage x(1 + 0.15 per extra hero), set when a
    place is filled (one hero: exactly x1).
  - **The page**: a mirror of the room's world in the shape play.js reads (`js/client/netplay.js`: snapshots applied on the page's
    50 ms clock, your hero predicted with the server's walking speed and corrected by the acknowledged input), the lobby
    (start, join by code, recent parties, the games.radgh.com account pill; guests welcome), the Party window (code, link, QR,
    big QR, Remove, Leave), party frames with live Tabard portraits, names over friends, the connection pill (ping /
    Reconnecting), reconnect (tab token: a dropped line or a reload walks back into the party with the same hero within 120 s).
    A fallen hero in a party rises at the place's way in. Heroes stay saved on each player's device (no server saves); the room
    keeps a checked copy (class, level, size) that the page refreshes when gear or level change.
  - **Guessed (overrule in one line)**: invite-only parties (no public list); the leader decides every move; the scaling numbers;
    XP range 40 m; a fallen hero rises at the way in instead of the town; the hero record is trusted from the page (friends'
    co-op, not a ladder).
- **D7 (2026-12-09) — the moor's and the pass's dungeons, boss balance, visual leftovers.** What landed:
  - **The Drowned Hold** (Bleakmoor, template `mirehold`, levels 6-7 inside the moor's 5-7): a hold sunk into the peat —
    crypts, wells, prisons, shrines; skeleton warriors, water spirits, marsh witches, drowned brutes, the hollowborn and
    zombies; a bog-green air; a marsh witch as its named elite; **Sir Corvin the Drowned** (8; the Drowned Lord's body) — phase
    1 cleave + poison pool, at half "The mire rises" (grave cleave, poison pool, dirge, two zombies). Its door: a sunken mound
    ringed with standing stones off the road at 84 % (the barrow code of D4). Quest: Wenna Cray's **Cray herd-horn** (item,
    level 7: Sir Corvin carries it).
  - **The Old Pass Mine** (Cragpass, template `cragdeep`, 7-8 inside the pass's 7-8): the quarrymen's galleries — mines,
    caverns, dens; goblins, mountain lions, stone spirits, an orc leader, bats; a cold grey-blue air; a hill ogre as its named
    elite; **Grummoch the Quarry King** (9; the Hill Ogre's body) — slam + charge, at half "Bring down the roof" (quake, slam,
    charge, two goblin warriors and a sneak). Its door: a gallery mouth (the Dungeon Kit cave mouth) in grey boulders off the
    road at 80 %. Quest: Warden Osk's **missing watchman**, Tobin Pell (free, level 8).
  - Both bosses' own loot (a piece the class wants at their level, rare or legendary by weight, an extra roll, gold), both on
    the world map (open) and the corner map; the room server builds and syncs them like every dungeon (same seed, same plan).
  - **The boss balance sim** (`tests/boss-sim.mjs`, game-standards §13.4): every act-1 dungeon boss × every class at the
    level a player meets him (6 / 7 / 8 / 10) in a magic piece the class wants in every open slot, Oathwild's balance bot with
    60 % of marked blows dodged (and standing off for a bow or a wand). Before tuning most fragile classes lost every fight
    (Lord Hadric: 0 of 24 wins for rogue / mage / bard / ranger); tuned with `bosses.json tune` (each boss's own health and damage
    share on top of packScale.boss: troll 1 / 0.3, Corvin 0.85 / 0.2, Grummoch 1 / 0.4, Hadric 0.45 / 0.15), adds and boss-room
    guards at the deepest floor's level (`addLevel`), fewer adds for Corvin and Hadric. After: every class wins 2-6 of 6 against
    every boss, 30-90 s to kill, the act boss the hardest. `tests/boss-sim.test.mjs` holds the bounds.
  - **Found and fixed:** a boss's own loot and its quest item never fell in solo play since D5 (Oathwild's sim removes a dead
    monster in the step it dies; the page looked it up afterwards). The roads: House Kit pavings `pebble` / `dirt` / `peat`
    (and a castle's `track` top) so a country road reads as gravel or earth from above, not warm red cobbles; Cragpass on pale
    dressed stone (limestone: 3.35:1 worst outline contrast, was 3.18). The Broken Keep: inside its grounds everything over 3 m above the hero within 12 m is cut cleanly (rising
    further off), back faces hidden, no dither window (the round window had left speckled 10 m walls in the way).
- **D8 (2026-12-09) — the Endless Deep** (§8, owner: "endless play … where you fight procedural dungeons"). What landed:
  - **The old ?depth bug fixed**: a depth with three floors never built (`floorLevels([L, L+1], 3)` gave two floors the same
    level; the Dungeon Kit puts a floor's deeper rooms a level up, so the next floor's first room "dropped" and failed the
    curve check). Floors now climb at least a level each (`zones.js floorLevels`; act 1's dungeons unchanged).
  - **`js/rules/deep.js`**: depthScale, the stat-level scaling, mixed templates, modifiers, the kill bar, the guardian and its
    spot, the reward, the record; `sim-place.js` builds a depth (`simDungeon({ depth, seed })`) and fills it (`spawnDeep`);
    `bossfight.js` takes `spawnAdd` (a guardian's adds the depth's way); Oathwild's `proficiency.js` reads an item's needs at
    `reqIlvl` when set (Oathwild never sets it).
  - **The way in**: Ione the stone-reader by the waystone after Lord Hadric, her talk, **the Endless Deep's window**
    (`js/client/deepwin.js`); the depth's bar + time at the top of the play (the boss bar takes its place while the guardian
    fights); **Go deeper** beside Return to Millbridge.
  - **Co-op**: room kind `deep` (protocol `go.depth`, `deep` messages), `net.test` + a depth test.
  - **Tests**: `deep.test.mjs` (8), `deep-sim.mjs` + `deep-sim.test.mjs`, `d8-flow.mjs` (browser), `net.test` D8.
- **D8b (2026-12-09) — polish** (lead's list): the guardian rises in front of the hero (7-10 m, in sight); four words per phase per
  guardian; past the cap the shares compound (+8 % / +6 % a depth) and above level 10 monsters grow 16 % / 14 % a level — toughness
  rises every depth from 21 on (`deep-sim.test`); the sim spends attributes on Constitution, ranks passives and casts instant
  skills while backing off (the fragile classes' losses were the sim's); a mage's damaging spells +10 % a level from 10
  (`ranks.json levelPower`: rare gear's per-hit lines left it at a ninth of a rogue's damage at depth 30); phone buttons above the bar;
  `coop-flow` goes down a depth together.
- **D9 (2026-12-09) — act 2 "The Duskwater", first half + the mage past depth 30.** What landed:
  - **Stonecross** (`data/town.json stonecross`): Millbridge's planner by id (no cellar; `west` = a road back to the Broken Keep's
    `ends.east`, which stands off the road by a signpost and opens once the keep is cleared); stone-town culture, riparian wood, a
    slow brown river under a stone bridge; Garet the smith (the same trade windows), Brother Edwy (healer), Marshal Hesketh (quests);
    the same strongbox; its waystone found on the way in. A hub may carry `opens` like a zone (`zoneState`).
  - **Three zones** (`data/fields.json`): the Reedwater Fens (fen + riparian, a timber trestle over a lowland river, 6 pools),
    Mirewood (swamp wood with the leaf-roof cut, a rope footbridge over a swamp channel, 4 pools), Greymere Shore (dead marsh, a 24 m
    lake beside the road + 3 pools, a ruined abbey at the road's end). The planner's `ponds`: Water Kit ponds in hollows (wobbly
    rings, ground carved under a level), walk-blocked, trees / rocks / packs kept off; `side` given in data so no random is drawn and
    older zones plan exactly as before. Only the House Kit's first nine bridge kinds carry the walk (`long-trestle` / `flat-timber`
    decks are not walked — left as a note for the House Kit).
  - **Dungeons + bosses**: templates `sunkenchapel` (keep, the drowned dead and fen witches), `rothollow` (cavern, roots, goblins,
    drakes), `drownedabbey` (keep, the abbey's dead); fixed names; bosses `bog_mother` (Marsh Hag body), `rot_troll` (Troll body),
    `drowned_abbot` (Drowned Lord body, `midBoss`) — two phases each with adds; `tune` set with `boss-sim.mjs --act 2` on the act's **hero curve** (world.json act2 `heroCurve`: past level 10 monsters grow by the hero's measured growth, as the depths do — on Oathwild's 32 % a level the level-15 troll took ~4 minutes and the abbot won 40 of 48); tune Sallow 1.4 / 0.37, Gnarlback 0.85 / 0.26, the abbot 1 / 0.27 → 44, 44 and 32 of 48 fights won, every class 2-6 of 6, 50-75 s to kill, the abbot the hardest (`boss-sim.test` holds it). Act 1 keeps Oathwild's curve.
  - **Quests** (7): the marshal's sunken bells, Nell Garrow's terror of the causeway and her boy Pip (freed in the chapel), Rufus
    Venn's beast and lantern (from Gnarlback), Edda Lowe's shore-walker and the Drowned Abbot (handed in to the marshal).
  - **Depths**: levels unchanged (the deep still opens at 10 beside act 2 — a player picks either road); `endless.templatesLater`
    mixes the three new dungeons in from depth 6, depths 1-5 build exactly as before.
  - **Mage past depth 30** (`ranks.json levelPower.pastCap` 0.25): at the level cap a mage's damaging spells gain 25 % of their
    level-power a level for each item level of the worn weapon over the cap — rare gear's per-hit lines keep growing with the depths'
    item level, a few big spells did not (depth 21 → 40 the mage's damage a second grew 1.34x, everyone else 2.5x).
    deep-sim (6 fights a guardian): depth 30 mage 2 → 10 of 18 (gaoler / maw / herald 0/2/0 → 3/5/2; cleric 3/3/4, druid 5/4/5), depth 40 0 → 9 of 18 (3/3/3; cleric 2/2/2, druid 4/4/6). pastCap 0.32 was no better (the herald still catches a mage in its dirge ring).
  - **Co-op**: the room builds either town (`go.zone` for a town), `net.test` D9.
  - **Tests**: `d9.test.mjs` (10), `net.test` D9, `bridges.test` Stonecross, `boss-sim.mjs --act 2`, `d9-flow.mjs`.
- **D10 (2026-12-09) — act 2 "The Duskwater", second half, the act boss; the herald's dirge; bridges; the marsh's water.** What landed:
  - **The Saltreach** (`fields.json saltreach`, levels 16-18; opens once the Drowned Abbey is cleared, by a shore road east off
    Greymere Shore that stands off the road by a signpost, the Broken Keep's D9 pattern): the Duskwater's estuary under the salt
    cliffs (Biome Kit `beach`, the `sea_cliffs` rocks kept in a belt), tide pools, the river under a House Kit **long-trestle**
    (walked since this round), Corra Pike's salt-wardens' camp, wreckers, drowned brutes, water spirits and drake whelps, a named
    wrecker; the **Wreckers' Caves** (template `saltcaves`, cavern, 17-18) behind a sea-cave mouth: **Captain Mordaunt Vell** (19,
    the Bandit Chief's body) — cutlass sweep, harpoon throw, bola; at half "All hands!" (charge, crossbow volley; a crossbowman and
    two thugs).
  - **The Duskmouth** (`fields.json duskmouth`, 18-20; opens on the Saltreach's named elite): bone flats (`bone_fields` + a
    `blighted_wood` belt), black pools, Ansel Brigg the bell-ringer's camp, the dead, the choir and drake whelps; a ruined
    cathedral where the road ends (House Kit `describeCastle` ruin) over **the Sunken Cathedral** (template `wyrmdeep`, three
    floors 18-20) and **the act boss, Morrowmaw the Duskwater Wyrm** (22, the Cinder Wyrm's body): "The wyrm wakes" (tide breath
    — a long narrow cone, lunge, crushing coil), at two thirds "The bells ring under the water" (the drowned bell — a 3-9 m ring,
    tide breath, brine burst, black tide; a drowned brute and two hollowborn), at a third "The Duskwater rises" (undertow, breath,
    lunge, brine burst, 15 % faster; two water spirits). **A phase may reshape a special for its boss alone** (`bosses.json`
    phase `kinds`, read by `bosses.js phaseSpecials`: name, reach, angle, ring, wind-up, status) — Oathwild's rows are untouched,
    every blow keeps its marked shape and fill.
  - **Quests** (6): the marshal's false lights (clear the caves), Corra Pike's terror of the strand (slay) and Vell's ledger
    (item), Ansel Brigg's thing on the flats (slay), his grandson Wenn (free, in the cathedral) and the Duskwater Wyrm (clear,
    handed in to the marshal: four pieces to choose from). The Endless Deep borrows both new dungeons past the cap (depth 22 on).
  - **Balance**: `boss-sim.mjs --act 2b` (Vell 0.85 / 0.45 → 44 of 48 won, mage 3; the wyrm 0.45 / 0.34 → 40 of 48, mage 2, 60 s;
    more health left the mage unable to finish him, more damage dropped her to 1 — the mage is the weakest class against bosses,
    a class question, not a boss one). **The act-2 pack sim** (`tests/act2-pack-sim.mjs`, `act2-pack.test`): every pack of every
    Duskwater zone, one at a time, every class at the zone's first level — Greymere and the Duskmouth were walkovers (97-100 %
    health left); a zone's `packs.weight` (Greymere 1.25 / 1.35, the Saltreach 1.3 / 1.4, the Duskmouth 1.35 / 1.5) → every class
    beats at least two packs in three, somebody falls in every zone.
  - **The herald's dirge vs the mage** (`tests/dirge-sim.mjs`, `dirge.test`): the ring was fair all along — marked 1.3 s, safe
    inside 2.4 m and past 7.5 m, it hit a mage 6 times in 27 for at most a third of her health; her losses were the herald's
    poison pools (0.6 of her health a fight at depth 11, the poison carried out after). Its pools now last 3 s and hurt only while
    you stand in them: mage at depth 30 2 → 5 of 6, depth 40 3 → 5 of 6 (D9's "the herald catches a mage in its dirge" was the
    pools).
  - **House Kit bridges walked** (lessons 22 / 24): a walker that read colliders against the ground met the abutments of the
    flat-timber, flat-stone, long-trestle and covered bridges and the long trestle's pile rows as walls across the deck. The kit
    now marks every box under a deck `under: true` and `bodyMeets(box, footY)` is the one height rule (`housekit/js/bridges.js`);
    Deepmark's walk skips `under` boxes on deck cells. Tests: the kit walks every kind (spans 6-60 m, three widths, both ways,
    centre and lanes every 0.5 m) and proves the old rule failed; Deepmark walks every bridge of every place and every kit kind
    laid over each brook with its own settle.
  - **Greymere's "dark slabs"** were the Biome Kit's puddle decals (3-4 m, near black — the kit's brown tone darkened the water
    twice — with grass growing through): a zone's `scatter.puddle_ring` keeps two in five, 1.2-2 m across, in their own colours,
    ground cover kept off (no random drawn: everything else plans as before). **The pools** (`pondLook`): the high camera sees
    almost no sky in a pool, so the swamp looks read as dark smears — lighter water, a pale shore line, little scum.
  - **Tests**: `d10.test` (9), `act2-pack.test`, `dirge.test` (2), `boss-sim.test` D10, `bridges.test` D10 (2), `net.test` D10,
    `d10-flow.mjs` (browser), `d10-look.mjs`.
- **D11 (2026-12-10) — act 3 "The High Barrens", first half; monsters in their own colours; the mage's class fix; the road jog.** What landed:
  - **Highmere** (`town.json highmere`, act 3's town on Stonecross's street plan: House Kit `forest-hold` log halls on stone footings,
    the alpine tree line, a mountain stream under a stone bridge; Warden Brannoc Hale, Ottilie the smith, Mother Agnes; the road west
    back down to the Duskmouth, east onto the Windscour). Opens once Morrowmaw dies, by a road east off the Duskmouth (`ends.east`,
    off the road short of the cathedral by a signpost — the Broken Keep's D9 pattern).
  - **The Windscour** (21-22, `badlands` with a juniper scrub belt, a dry wash under a footbridge, the prospectors' camp — Hobb
    Tanager), **the Dust Kings' Tombs** (`dusttombs`, catacombs in warm sandstone, 22-23) and **Varnoth the Dust-Crowned** (24, the
    Barrow King's body in dust-gold: tomb blade, kingly charge, the crown's weight; at half "the dust rises": a dust-storm ring, grave
    sand, a tomb guard and two archers). **Rimewood** (22-24, `frostwood`, a glacial beck, the trappers' lodge — Inga Rask; opens on
    the Windscour's named raider), **the Rime Halls** (`rimehalls`, ice caves, 23-24) and **Hrimmar the Rime Troll** (25, the Deep
    Troll's body in ice blue: ice claws, ice stamp, hailstones; at half the halls freeze — frost shatter, an ice slide, two rime
    wolves). **The Glass Barrens** (24-25, `crystal_fields`, the star-watchers' camp — Sister Ysolde Marr; opens once the Rime Halls
    are cleared; the star-watchers' ruined tower where the road ends), **the Glassfall Vault** (`glassvault`, three floors 23-25) and
    **the act's middle boss, the Shardbound Colossus** (26, the Earth Elemental's body in star-violet: glass fist, shard burst,
    crystal rush; at two thirds "starlight in the glass" — the starglass ring, falling stars, a glass golem and two glass drakes; at a
    third "the vault cracks" — the vault shakes, 12 % faster, two cultists). Every blow one of Oathwild's marked specials reshaped per
    phase (`kinds`).
  - **Quests** (7): the warden's kings in the dust (clear), Hobb's raider on the ridge (slay) and the surveyor's chart (item, where the
    dust king falls), Inga's beast on the trap lines (slay) and her brother Tobin (free, in the Rime Halls), Sister Ysolde's thing in
    the glass (slay) and the Shardbound Colossus (clear, handed in to the warden: four pieces to choose from). Act 2's marshal now
    points up the high road.
  - **Monsters in their own colours** (owner note D10: Morrowmaw wore the Cinder Wyrm's orange): a `bosses.json` monster row may be
    a variant `of` another (its body, rules and marked specials copied; its own name) and carry a `recolour` (hue, mix, saturation,
    value). The page (`js/client/recolour.js`, from `play.js` the frame a body arrives, before the rim patch) gives that body its own
    copies of its materials and turns each pixel's hue to the row's, keeping its light and shade — Oathwild's `tint` multiplies, which
    only turns an orange body brown. Morrowmaw is sea-green and deep teal; ten act-3 variants (dust lion, dust golem, tomb guard, rime
    wolf, snow bear, rime spirit, rime troll, glass golem, glass drake, glassfall cultist) and the three bosses use it. The contrast
    probe draws them recoloured. Co-op: the room spawns the same rows; every page colours them by def id.
  - **The mage against bosses** (`tests/class-dps.mjs`, new: each class's damage for 60 s on a boss that never hits back, at the boss
    sim's level and gear): at level 20 the mage did 1040 a second against warrior 2530, ranger 2410, rogue 2310, shaman 2860 (druid
    1690, bard 1660, cleric 1070 — but the cleric heals and has the most health), with the least armour (66-99) and ~600 health; three
    to six of the wyrm's blows killed her. Her damage is a few spells on cooldowns with nothing between them (no weapon swings like the
    others'). Fix, Deepmark-side (`ranks.json`; Oathwild's mage and Fireball unchanged): **`rowTune`** — her Fireball is ready every
    1 s (Oathwild 2.5 s; mana is what holds it back now, the classic main bolt) → 1350 a second; **`classMods`** — the Arcane ward, +2 %
    health and +3 % armour a level (level 20: +40 % / +60 %), its own line on the character sheet (`ranks.js classTrait` on
    `rules.modsLayer`). Alone, the bolt took Vell 3 → 3 and the wyrm 2 → 2; the ward alone 4 and 3; both: **Vell 6 of 6, the wyrm 4,
    Hadric 6, Sir Corvin 3, the act-2 bosses 4-5**. No other class's rows changed; every act's "hardest boss" order holds.
  - **The road jog** (Saltreach, by the caves): a country road is straight runs between knots (24 m, ±6 m wiggle), each run a House
    Kit drive strip — at every bend the outer side left a wedge of bare ground (0.7 m at 20°). The House Kit now lays a short run
    along each bend's bisector, a hair lower (`layout.js`, tag `drive-joint`); and a road whose length was not a whole number of
    knots stopped short of its east end (the Saltreach's 14 m before the tide gate) — it now runs on to the end (`fields.js`).
  - **Balance** (act 3 on the hero curve like act 2): `boss-sim.mjs --act 3` — Varnoth 1 / 0.25 → 42 of 48, Hrimmar 1.3 / 0.9 → 42 (at 1 / 0.3
    nobody fell), the colossus 1.1 / 0.7 → 39, the hardest (mage 3, bard 2 — the bard is now the class that loses most to the middle
    bosses); `act2-pack-sim.mjs --act 3`: champion hill ogres, dust golems, snow bears and rime trolls (a pack's first member is its
    elite) beat the bard 5 times in 14 — the lighter member leads now; weights Windscour 1.45 / 1.6, Rimewood 1.3 / 1.35, the Glass
    Barrens 1.4 / 1.5 → every class 9-14 of 12-14, somebody falls in every zone.
  - **Contrast** (`contrast.mjs`, the probes now drawn in their recolours): the Rime Halls' pale ice floor left 145 phone spots under
    3:1 and the tombs' sandstone 22 — both floors darker (the walls keep their colour); a pale rime spirit vanished on Rimewood's
    snow (outline 2.98:1) — a deeper blue. All new places pass desktop + phone; one note: in the vault's wide entry hall on desktop
    the test's foe, moved 14 m aside, is still on screen, so no edge arrow shows (correct for the game, the check expects one).
  - **Tests**: `d11.test` (10), `net.test` D11, `act3-pack.test`, `boss-sim.test` D11 (unit 135 / 135), `d11-flow.mjs` (34 / 34 desktop
    and phone, 0 errors), `coop-flow.mjs` act-3 leg (all ok: both pages up to Highmere, the Windscour's variants coloured on the guest's
    page, both down in the same tombs), `contrast.mjs` (Highmere, the three zones, the three dungeons).
- **D12 (2026-12-23) — act 3 "The High Barrens", second half, the act boss; the deep past the cap; the bard's class fix.** What landed:
  - **The story the act ends on**: when the cold came down on the Barrens (Rimewood), the last High King, Ordrun, called a star out
    of the sky to warm his land. It broke over the plateau (the Glass Barrens), turned his hunting forest to stone in a night (the
    Stonewood) and its heart struck his hall (the Cinderscar). He still stands in its fire with his burned court; the Glassfall
    cult, the Ashmark clans and the walking dust kings all answer to him, and he is calling again.
  - **The Stonewood** (26-28, `petrified_forest`: dead grey trunks close along a pale dressed-stone road, a dry gully under a
    footbridge, the stone-cutters' camp — Halla Durn; opens once the Glassfall Vault is cleared, by `glassbarrens.ends.east`, off the
    road short of the tower by a signpost — the Greymere → Saltreach pattern), **the Stoneroot Deep** (`stoneroot`, caverns, 27-28)
    and **Gorvash Cinderhand** (29, the Goblin Warchief's body burned red, drawn 1.6 times its 1.35 m: cleaver sweep, cinder fist,
    the warchief's rush; at half "the clans answer": burning chains, hot coals, an Ashmark orc and two goblins).
  - **The Cinderscar** (28-30, `volcanic_ashlands` with an `ash_plain` belt, Highmere's last watchfire — Serjeant Dag Holloway;
    opens on the Stonewood's named champion; the High King's burned hall where the road ends — House Kit ruin in `basalt-block`,
    a new `keep.stone` pass-through in `fields.js`), **the Crownfire Deep** (`crownfire`, caverns with the kit's fire rooms — bone
    pits, clutch chambers — three floors 28-30) and **the act boss, Ordrun the Star-Called** (32) in the Dungeon Kit's **lair arena**
    (54 × 48 m with a lake of fire; nobody is placed in it and nobody walks into it: the kit's pits are not floor): the dust kings'
    body (the Barrow King's model, as Varnoth's) drawn 1.4 times (2.9 m beside a 1.8 m hero) in white-gold. **Four phases** (from
    100 / 70 / 40 / 15 %): the last High King (burning blade, the king strides, the crown's weight) → the court that burned (the
    king's command ring, falling stars, star fire; a burned guard and two archers) → the star answers (falling stars, the crater
    shakes, star bursts; a slag golem and two cinder drakes) → the crown burns out (crown of fire, every 3.8 s, 18 % faster; two
    cultists). Every blow one of Oathwild's marked specials reshaped per phase, in fire.
  - **Drawn size**: a `bosses.json` monster row may carry `size` (`js/client/foes.js grow`: the body's drawn scale, which the
    boss bar's height, the outline and the ground ring already follow) — lessons rule 21 / 84: a king and a warchief stand over a hero.
  - **Ten variants** on existing bodies (`of` + `recolour`): stonebark, cinder hound (a wolf is dark grey: `lift` so its fur takes
    the colour), Ashmark goblin / sneak / shaman / orc, basalt ogre, slag golem, cinder drake, burned guard.
  - **Quests** (6): the warden's old kings' road (clear the Stoneroot Deep), Halla's Ashmark champion (slay) and the stone-cutters'
    charter (item, where the warchief falls), Serjeant Holloway's thing in the ash (slay), the watchman who went down (free Corin
    Pike in the Crownfire Deep) and the Star-Called (clear, handed in to the warden: four pieces, 2,000 gold).
  - **How the act ends** (as acts 1 and 2 do, and there is no act 4 to open): climbing out, the game says the High Barrens are free
    (`main.js CLEARED_SAYS`); the watch serjeant sends you to the warden; the warden's reward; after it his words point at the
    Endless Deep (`talk.json hm-warden act-after`), which now holds what you fought up here.
  - **The Endless Deep past the cap** (`world.json endless.templatesLater`): the tombs, the rime halls and the vault join the mix from
    depth 24, the Stoneroot and Crownfire Deeps from 28; depths 1-23 build exactly as before (the guardians are the same three; a depth's packs are drawn from the new rosters past 24: numbers under Balance).
  - **The bard against bosses** (`boss-sim.mjs --act all`, 6 fights a boss, before): 53 of 72 — Hadric 3, Corvin 4, the abbot 3, the
    wyrm 4, Varnoth 4, the colossus 2 — winning at 80-100 % health or dying with the boss at 20-55 %: the least health of any class
    (500-700 at level 25 against 800-1300) and the least armour, in 70-110 s fights; his damage is middling (`class-dps`: 1660 a
    second at 20, over the cleric and the mage). Fix, Deepmark-side like the mage's: `ranks.json classMods.bard` — **Road-hardened**,
    from level 11 +3.4 % health and +4.2 % armour a level (level 25: +51 % / +63 %), its own line on the sheet. After: **61 of 72**
    (the colossus 5, the wyrm 6, Varnoth 5, Vell 6; the abbot still 3; act 1 unchanged). Tried and dropped: from level 1 at 2.5 / 3
    (68 of 72, but Lord Hadric stopped being act 1's hardest boss, and making him harder cost the rogue a win). Every act's
    hardest-boss order holds.
  - **Balance**: `boss-sim --act 3b` — Gorvash 1.25 / 0.7 → 42 of 48, 61 s (at 0.85 / 0.45 a blade killed him in 9-18 s); Ordrun
    0.75 / 0.2 → 37 of 48 (rogue 3, mage 3, bard 4), 79 s, the hardest of the act (at 1.1 / 0.3: 27 of 48 and three minutes for a
    cleric). Packs (`act2-pack-sim --act 3`): the Stonewood 1.8 / 1.8 → 102 of 112 (at 1.4 / 1.5 a blade cleared a pack in 2 s),
    the Cinderscar 1.65 / 1.7 → 91 of 96. Knock-ons of the bard's fix (he had been the only one who ever fell there, and the tests ask that somebody does): Captain Vell 0.85 / 0.45 → 0.85 / 0.6 (45 of 48, mage 4, bard 5; at 1 / 0.7 the mage won 2) and the Windscour's packs 1.45 / 1.6 → 1.7 / 2 (109 of 112). The deep (`deep-sim` 4 fights, before → after): depths 1-21 the same packs and guardians; at depth 30 the strongest packs won 22 → 19 of 32 and at 40 21 → 18 (act 3's ogres, golems and guards in the mix), the three guardians unchanged.
  - **Looks fixed on the way**: both new caverns' floors read near black at first (floor tints raised: the arena's cobbles and the
    fire now read); the Cinderscar's light raised and its monsters' glow lowered (they read white); the world map's row fits six
    stops on a wide screen (it cut the sixth card off).
- **D13 (2026-12-23) — the endgame after act 3: crowned depths, the depth record, the bard's early step.** What landed:
  - **Crowned depths** (§8): every fifth depth from 25 one of act 3's five bosses guards again (`world.json endless.crowned`,
    `bosses.json crown_*` rows `of` the originals + their own fights, `deep.js crownOf / nextCrown / guardianOf / deepRow /
    deepReward / noteDepth / crownsOf`). The guardian still rises when the bar fills — one rule for every depth, so the page and
    the co-op room needed no new path. Ione's window shows the crowned card or where the next one is; the depth's bar turns
    gold-edged and names who it wakes.
  - **Their weight** (`tests/deep-sim.mjs 6 --crowned`, every class at the depth's level in rare gear two item levels under
    the depth's, 6 fights): Varnoth Unburied 0.55 / 0.5 → 40 of 48; Hrimmar the Thawed 0.6 / 1.05 → 40 (at 0.55 / 0.62 he was
    a walkover: 45); the Colossus Reforged 0.55 / 0.58 → 38; Gorvash Twice-Burned 0.5 / 0.5 → 39 (at 0.6 / 0.56 the cleric
    won 1); Ordrun the Hollow Star 0.38 / 0.27 → 35 (at 0.7 / 0.5 only 6 of 24: four phases of adds). Every class at least 2 of
    6 against each; the ordinary guardians at the same depths win 41-44 of 48, and each crowned one is tougher by the
    toughness measure (25: 47.5 against 19.2; 45: 124 against 101). They carry less health than an ordinary guardian of
    their depth and hit about twice as hard: the slow classes (cleric, druid, bard) already take 2-3 minutes a guardian.
  - **The gate** (`deep-sim.test`): past depth 21 the sim's hero wears the depth's own gear, so "beatable" said nothing about
    going deeper in old gear. Measured and now held: a level-30 hero still in depth 21's gear wins 12 of 24 at crowned depth 30
    (20 in the depth's gear) and 4 of 24 at 40. Depths 29 and 39 (ordinary) hold ≥ 70 % of guardian fights in their own gear.
  - **The depth record** (§8): `js/client/deeprecord.js` — the notice board's window in every town and the sheet's four lines.
    Found on the way: the use key gave a person within 3.2 m the say over a spot the hero stood on (Highmere's warden stands
    by the board) — the nearer of the two answers now (`play.js`).
  - **Balance** (`boss-sim 6 --act all`, before → after): the bard's early step (`ranks.json classMods.bard.early`: +2.4 %
    health and armour a level from 6 to 15, folded back from 16 so that from 25 he is exactly as D12 left him) — Lord Hadric
    3 → 5 of 6, the abbot 3 → 5 (33 → 35 of 48, still act 2's hardest), Sir Corvin 4 → 5. That tied Hadric with Corvin (42
    each), so Corvin's blows are a little lighter (0.85 / 0.2 → 0.17: 41 → 45 of 48, mage 3 → 5, rogue 4 → 5) and Hadric (40 →
    42) stays act 1's hardest. Kept for good, the early step tied the colossus with Hrimmar (43 each) — hence the fold.
  - **Tests**: `d13.test` (7), `deep-sim.test` (5), `d12.test` trait numbers, `d13-flow.mjs` desktop + phone (0 errors),
    `coop-flow.mjs` D13 leg (all ok).
- **D14 (2026-12-23) — fresh eyes.** Played as a new player with real input (`tests/d14-eyes.mjs`: desktop warrior, phone
  mage; title → hero → town → the reeve → the cellar → fights, loot, a level, a death → bag / skills / sheet; later play
  sampled by link), every picture looked at, findings ranked in `docs/feel-log.md`. What landed:
  - **The guide** (feel-log #1): `js/rules/nextstep.js` decides the step (hand in → a taken quest's goal or the way to it →
    someone here has work → the road goes on from here → someone elsewhere has work; a dungeon's own line), `js/client/guide.js`
    draws the line and the pointer (edge with metres / over the spot; hidden behind windows, in a boss fight, while a foe is
    targeted, when fallen). The same step for every quest of the three acts; `roadOrder` gives which end of a place leads on.
  - **Found by real clicks**: gold's label (`play.js pickUp`: no item → walk there); refused-cast toasts (`play.js`); the
    goods card and Oathwild's words (`ui.js itemCard`); no gear wear on a fall (`boot.js`); the fallen panel
    (`body.dm-isdead`); the phone's skill bar; the level card over names; the reeve's greeting (`talk.json _craft`).
  - **Known ones**: toasts clear the target's frame as well as the boss bar (`main.js placeToasts`); the cleric
    (`ranks.json`: `levelPower.fromLevelBy.cleric` 25 at 0.4 a level = the mage's ×3 at 30, pastCap 0.25;
    `classMods.cleric` Consecrated arms from 26: armour 10, health 4, melee 16, haste 3 % a level). Tried first from level 21
    at half the step — the same at 30, but the colossus tied Hrimmar (43 each) and the abbot fight changed; from 25 / 26
    `boss-sim 6 --act all` is number for number as before up to the colossus, then Gorvash 42 → 44 and Ordrun 38 → 39 of 48
    (cleric 4 → 6 and 5 → 6, 119 → 78 s and 142 → 89 s). `deep-sim 6 --crowned`: cleric 2, 3, 2, 2, 2 of 6 at 181 / 156 /
    156 / 123 / 180 s → 6, 6, 6, 5, 4 at 91 / 103 / 134 / 118 / 172 s; all classes 40, 40, 38, 39, 35 → 44, 43, 42, 42, 37.
  - **Not done** (feel-log): painted icons for the passive skills; the hero's size on a portrait phone (owner's camera
    ruling); the two-tap talk lines; the first cellar for a hero who spends no points.
  - **Tests**: `d14.test` (8), `d14-flow.mjs` desktop + phone (27 each, 0 errors), the unit suite, `coop-flow.mjs`.
- **D15 (2026-12-24) — the fresh-eyes list's leftovers** (feel-log D14 #10-#13 and the reeds). What landed:
  - **Talk** (`ui.js talk`): a press on the words = Skip / Go on; **Skip all** = the part's lines as one card (who says what)
    with the replies, kept for the rest of that talk; `app.talkTaps` counts. The reeve's first task: 10 presses → 3.
  - **The first cellar** (`world.json firstCellar`, `spawns.js` `firstDungeon`, set in `sim-place.js simDungeon` for the
    first hub's own dungeon — page and room alike): levels capped over the hero who walks in, 0.85 health / 0.75 damage; boss
    and guards as before. `tests/masher-sim.mjs` (12 cellars a class, every room of both floors, attack + first skill +
    draughts, no rolls, no points): 11 of 96 cleared without a fall → 80 of 96 (warrior, mage, cleric, druid, shaman 12; bard
    and rogue 7; ranger 6). Spending the points changes almost nothing at level 2-3 (81 of 96): the cellar was the trouble,
    not the points. `pack-sim` (the first three rooms) as before: 10-12 of 12.
  - **Points**: `ranks.js autoSpend` + `spentByHand` (`dm.auto` counts the placed ones), called at a level-up
    (`play.js levelGained`, the level card names the skill); `guide.js pointsTip` (`dm.told.points`; the pointer stays on the
    quest under it); `.dm-round.dm-glow` on the Skills button.
  - **The hero**: `foes.js heroOutline` (the monsters' outline shader with its own colour and width), `play.js heroRing`
    (a dark band and a solid gold line under the additive glow, so it shows on bright ground); tuning `heroOutline`,
    `heroOutlinePhone`, `heroRingPhone`.
  - **The Reedwater** (`fields.json reedwater.cover` + `scatter.reeds.bands`): `client/fields.js` sets the Biome Kit
    cover's own uniforms (height, the push round the player) — the kit is unchanged; `rules/fields.js` bands reed clumps by
    metres from the road.
  - **Passive icons** (`skill-trees.json passiveIcons`, `ui.js passiveOwn`, `tools/passive-icons.mjs`): 31 of 48 wore the
    kit's "physical buff" stone; now 48 glyph + colour pairs, none repeated in a class.
  - **Second fresh-eyes pass** (`tests/d14-eyes.mjs --part act2 --out d15/eyes`: Stonecross → the marshal → the Reedwater by
    the guide alone): the arrow's tap now talks / uses (`guide.js`), a guide walk stops at the first blow (`play.js`), the
    fallen panel's words by place (`hud.js`).
  - **Tests**: `d15.test` (5), `d15-flow.mjs` desktop + phone, the unit suite, `town-flow`, `d14-flow`.
- **D16 (2026-12-24) — act 1 on a phone for real** (the walk, what it found ranked, and the numbers: `docs/feel-log.md` D16). What landed:
  - **Gates** (`js/rules/gates.js`, pure; `play.js` dungeon place, `room.js` + `party.js` `gate` message, `placeMsg.gates`):
    levers, bars and cracked walls open at a hero's touch; `nextstep.js` + `guide.js` `barred` (the hint, then the arrow).
    Before it no boss of a two-floor dungeon could be reached on foot.
  - **The first cellar** (`world.json firstCellar`: `heroCap` 1, `boss` { hp 0.45, dmg 0.25 }; `spawns.js`), **the flask**
    (`world.json flask.refillSeconds` 8; `boot.js`), **A fresh start** (`ranks.json classStart`; `ranks.js classStart`).
  - **Walking** (`sim-place.js` dungeon `towards`: three sight lines a hero's width apart), **the arrow's room** (`hud.js clearRect`),
    **the bag card** (`ui.js wearButton`), phone level card + target frame (`deepmark.css`), the wake's words out of doors
    (`journey.js afterDescent outdoors`).
  - **Reeds** (`fields.json mirewood / greymere`: `cover` + `scatter.reeds.bands`), **the wake** (`town.json` `arrive.died`
    of the three towns).
  - **Sims**: `masher-sim` `--level N` (a hero who comes back), `--zone` (any place's first dungeon), `--d15`; `boss-sim --act first`
    (the cellar's master and the barrow's Sexton, never fought by a sim before), `starterHero`, `fightBoss` `char`.
  - **Tests**: `d16.test` (10), `net.test` D16 (the room opens a gate, tells every page, late joiners), `d16-flow.mjs`
    (reeds, wake, lever, phone card + frame; desktop + phone), `d16-eyes.mjs` (the walker), the unit suite, `d15-flow`, `coop-flow`.
- **Next** — publish D16 (page + room server: a party cannot open a gate without the deploy); the barrow for a hero in a poor
  kit; the bag's order; a real-phone look; an act 4.
- **Parked (owner)** — item professions other than enchanting.
