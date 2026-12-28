# Far Wilds — plan

## §0 Owner rulings (fixed; from `agent/farwilds-checklist.md` and `agent/wildlands-plan.md`)

- An endless world from a seed, in the spirit of the early voxel open-world RPG alphas and the old hack-and-mine
  game mods: danger rises with distance from the start, in bands of biomes; levels have no cap; loot keeps its power
  everywhere.
- Spells, classes and talents: **Oathwild's catalogue** (27 classes, 221 spells, talents), read through Oathwild's own
  modules, never forked.
- All classes open, except ONE locked as a demonstration of the unlock system (Dragon Knight, unlocked by "slay your
  first dragon") — F1. F0: all 27 open.
- Trainers: three kinds only — Combat, Magic, Faith — each teaching its group of classes (the groups are data from F0:
  `data/loadouts.json` groups).
- Look: painted low-poly, Tabard heroes. **Phone first.**
- Controls: 3 buttons + Ultimate. Attack (tap combo, 3rd hit = class finisher, hold = heavy), Skill (tap = quick spell,
  hold-aim-release = big spell), Dodge (class style; in the air = glider, at a wall = climb), Ultimate (appears when
  charged). Jump, loot, talk, mount are automatic or context buttons. Loadout per class chosen in town or at a waystone.
- Accepted systems (brainstorm #6-25): elites with named properties, flatter numbers, movement skills as progression
  (glide / climb / swim / sail / ride), taming by favourite food, class specialisations, loot with properties + biome
  sets, artifacts (permanent travel boosts), towns with jobs (bounties), Dungeon Kit dungeons per biome, day/night,
  weather, a home town that grows, co-op 1-4, waystones, gathering (nodes, no terrain digging), spellcrafting, mounts
  with skills, corruption fronts, bounty-board leaderboard, seasons (monthly seeds).

- **Always daytime for now (owner 2026-12-28):** "It would be much simpler if we have it always day time for now. Unless
  there's a reason to add night time later we can bring it back." — `data/sky.json` `dayNight: false` holds the sun at
  `dayHour` (10:30); the clock still runs (weather, the blight, season hunts); the day/night code and data stay, one switch.
- **Owner reports 2026-12-28 (fixed in C2):** class change scrolled to the top (all screens keep their scroll: UI Kit
  `keepView` / `redrawKeeping`); spells had basically no effects (the log-depth bridge used three.js's old define name, so
  every effect was hidden behind the ground; phones' lite looks fuller); messages over the middle of the screen (a corner
  feed); the hero vanished while dodging (blink no longer hides the body); no shadows (real sun shadows Low/Medium/High +
  contact shadows).

## Genre lead

Action RPG (combat, loot, levels) leads the fights and the bag; open-world exploration leads the land and danger by
distance. Each class plays from four of its own spells plus the dodge; the rest of its tree comes with trainers (F1).

## Rounds

- **F0 Foundations (2026-12-28, built)** — world from a seed (Realm Kit + Biome / Tree / Water Kit), rings of biomes with
  a level by distance, Tabard hero, phone controls (stick + 3 buttons + Ultimate), combat with Oathwild's monsters and
  Spell Kit looks for every class's loadout, loot that drops and equips, levels with no cap, title / ☰ / What's new /
  Report / lag report / Graphics / Controls / Credits, save on the device. See README.
- **F1** — towns (House Kit) with the three trainers (Combat, Magic, Faith), class switch and the loadout screen (pick
  the four from the class's known spells, in town or at a waystone), talents from Oathwild's trees through the trainers,
  achievements and the locked Dragon Knight, waystones (travel), town bounties.
- **F2 Getting around** — jump, glide (Dodge in the air), climb (Dodge at a wall: `dodgeContext()` is the hook),
  swim as a skill, sail, taming by favourite food, mounts with skills, artifacts.
- **F3** — Dungeon Kit dungeons per biome, elites with properties, bosses incl. the first dragon, day/night danger,
  weather per biome.
- **F4 Spell look + feel** — Spell Kit parts-based looks (delivery × element × size × impact; talents change the look),
  physics on impact, coverage page.
- **F5** — gathering + crafting, the home town that grows, loot sets per biome, spellcrafting.
- **Then** — more rings, monsters, dungeons, corruption fronts, the bounty-board leaderboard (Leaderboard Kit), seasons,
  co-op 1-4; a truly endless land (realms joined round the first, levels already have no ceiling).

## F0 decisions Claude made (the owner can overrule any in one line)

- **Land size:** one 12 km Realm Kit realm (Realm Kit's small-realm defaults, ~1 km lands) — about 6 km from the start
  each way; levels keep rising to the edge. Bigger realms load slower on phones (Realm Kit README: 32 km ≈ 21 s first
  visit on a phone-sized page).
- **Rings:** The Greenfold (to 1.4 km), The Deepwood (2.8 km), The Red Breaks (4.2 km), The High Cold (5.4 km), The Far
  Wilds (past that; crystal fields and glowing woods only there).
- **Level by distance:** 1 + (distance − 220 m) / 95 m. **Monster growth past level 10:** health × 1.05, damage × 1.035,
  XP × 1.07 a level (chosen with `tools/sim-fights.mjs`). **XP per level past 10:** each step × 1.07.
- **Packs:** 1-2 near the start, 1-3 further out; a "with" kind may join (a shaman with goblins).
- **The hero's body:** Oathwild's actors (a Tabard body) rather than Planet Kit's traveller: the spell looks need the
  body's hands, clips and hit reactions, which Oathwild's renderer gives.
- **Heavy attack:** Oathwild's own power swing (stamina). **Ultimate charge:** +2 % a hit landed, +8 % a kill, +2.5 % a
  hit taken; using it sets its wait and mana aside.
- **Starting kits** for classes Oathwild opens by play: trained weapons, cloth or leather.
- **Names:** Far Wilds, Hearthstead, the ring names.
- **Save:** one hero per device in F0.

## F1 decisions Claude made (the owner can overrule any in one line)

- **Towns:** Hearthstead on every seed (a hilly middle is flattened for it), plus 2 farming villages in The Deepwood, 2
  frontier forts in The Red Breaks and 1 market town in The High Cold (Realm Kit places them by fit). Every town has the
  same six people: Combat, Magic and Faith trainers, a smith (buys at Oathwild's sell price), an innkeeper (rest = full
  health and mana; you get back up at the inn you last rested in) and a bounty keeper. Townsfolk only in the town you
  are in (4 on Low, 6 Medium, 8 High).
- **Class switch:** free, at the trainer of the class you want; the new class gets your whole level (no levelling it
  again); talents are kept per class; gear the class cannot use goes to the bag; a class with no usable weapon gets its
  starting kit once.
- **Talent points:** Oathwild's own (2 a level). Forget talents is free.
- **Loadout:** any of the class's own known spells on any of the four buttons (repeats allowed), kept per class; only
  in a town or within 6 m of a lit waystone.
- **Waystones:** one by each town + two in each outer ring; lit by walking up to one; travel only from a lit stone (not
  from anywhere), never in a fight.
- **Achievements:** per device (every hero adds to them), 20 to start; unlocks stay open for later heroes.
- **The young dragon:** "Scorchwing, a young dragon" (Oathwild's drake body) 3 km out, level by distance (~30), 3.2 ×
  health; comes back 4 minutes after it falls.
- **Bounties:** one camp, one trophy run, one named elite a board; rewards gold (× level), a third to a half of a
  level's XP, one magic / rare piece; the board refreshes when all three are handed in.
- **Balance (tools/sim-fights.mjs):** spells grow ×1.05 a level past 10 (Oathwild's stop at class level 10); class power
  Chronomancer 1.9, Starcaller 1.8, Oracle 1.35, Stormcaller 1.3, Warlock 1.15; packs of at most two up to level 4.

## F2 decisions Claude made (the owner can overrule any in one line)

- **Jump with no button:** automatic off any ledge over 1.4 m (a fall, carried by your run), and Dodge jumps when running toward a drop (1.8 m lower 4.5 m on). No jump on flat ground (the three buttons stay three).
- **Glider:** a hang-glider look, painted in the class's dodge colour; level 1 falls 2.6 m/s at 10 m/s (≈ 190 m from 50 m up), level 30 about 1.1 m/s at 19 m/s. No fighting while gliding. Updrafts at the foot of cliffs 9 m+ high, 14 m wide columns, up to 70 m over the top.
- **Climbing:** any face steeper than the hero walks (slope 1.15 ≈ 49°, also the new walking limit on foot); stamina 5 s at level 1 (+0.8 s a level); hanging still drains half as fast. The look is the swim crawl stood up against the face (no climbing clip in the animation library).
- **Swimming:** breath 25 s at level 1 (+3 s a level); out of breath you lose 5 % health a second (never below 1).
- **Boats:** the Vehicle Kit rowboat (Drive Kit's boat) on lake and sea shores, moved by simple rules (no Jolt: it would load a physics engine for one boat); the skill is still called Sailing (the lead's word); 8 m/s at level 1 (+0.4 a level).
- **Animals:** horse (Greenfold, apples), grey wolf and brown bear (Deepwood; raw meat dropped by beasts, honeycomb), dune runner and mountain cat (Red Breaks; cactus fruit, marrowbones dropped past the Deepwood), snow elk (High Cold; frost lichen). One companion with you at a time; a fallen one rests a minute. Mounts fight weakly as companions (40 % damage).
- **Mount skills:** horse 12 % faster than the rest; elk ×1.5 in the High Cold; cat: Dodge leaps 15 m with no fall damage; dune runner: walks slopes up to 4 : 1. Riding ×1.6 walking speed at level 1 (+3.5 % a level). Any fight button gets you off.
- **Artifacts:** one a ring on the highest dry ground near a seeded spot (worth climbing or gliding to): Feather (glider falls slower), Otter-Skin Charm (swim), Red Leather Saddle (mounts), Iron Climbing Spikes (climb), Windcatcher Compass (sail + glide speed).

## F3 decisions Claude made (the owner can overrule any in one line)

- **Dungeons:** 13 entrances on every world: 2 ruined keeps in the Greenfold and 3 in the Far Wilds (the Sunken Keep inside), 3 cave mouths in the Deepwood (Glowroot Caverns), 3 in the Red Breaks (Ashfang's Lair), 2 barrow doors in the High Cold (Hoarfrost Barrow). Each dungeon is laid out from the world number and the site, so the same world has the same dungeon every visit; its first floor is the level of the ground over it and its deeper floors and boss keep the theme's own steps. Cleared packs stay cleared 10 minutes; opened chests and gates stay open for the hero. No map, glider, climbing or mounts underground; the night and weather stay outside.
- **Chests:** tier 0-3 give 1 / 2 / 3 / 5 loot rolls at the dungeon level + the tier, with a 0 / 30 / 55 / 80 % chance a plain piece is rolled again for a better one, and gold ×1-4. Guarded chests open once their guards fall.
- **Traps:** stepping on one marks its footprint, which fills for 0.2-0.7 s before it fires (a roll gets you out); a share (0.5-2) of a blow at the dungeon's level; snares root for 1.2 s; armed again after 4-6 s.
- **Elites:** 9 properties (6 of Oathwild's elite affixes under Far Wilds names + Frozen, Thorns, Splitting); 5 % of packs in the Greenfold (from level 3, one property) up to 15 % in the Far Wilds (two or three); ×1.8 at night. Thorns returns a fifth of a weapon blow and never finishes you; Splitting makes two Lesser ones at 35 % health a level lower.
- **The dragon fight:** ground (fire breath cone, tail sweep, wing buffet) → from 70 % the perch (14-26 m away on the highest ground, 9 m up, out of reach, 3 drakes, 1-2 breath lanes every 2.8 s that fill for 1.6 s, 22 s or until the drakes fall) → from 35 % enraged (×1.25 speed, ×1.2 damage, 2 more drakes). Older dragons: Cinderjaw 4.3 km, Frostmaw 5.1 km, Morrowmaw 5.8 km, bigger and harder each; any dragon counts for Dragonslayer.
- **Day and night:** a 24-minute day, night 8:30 pm to 5:30 am. Night monsters +2 levels, ×1.15 health, ×1.1 damage, see 20 % less far; kills give +0.6 loot rolls and ×1.25 XP. The lantern is one real light (a Graphics switch) plus a cheap glow on the ground (Realm Kit's hand light).
- **Weather:** a new weather every 4 game hours per ring, by weight. Monsters see ×0.85 in rain, ×0.75 in storms, ×0.6 in fog, ×0.55 in dust, ×0.8 in snow, ×0.5 in blizzards. 30-45 % of packs in a weather that brings its own kinds are those kinds (Model Library recolour variants of Oathwild's monsters).

## F4 decisions Claude made (the owner can overrule any in one line)

- **Spell looks:** every spell's look is built by the Spell Kit from its parts (delivery, element, true size, what it does where it lands, how many times, the statuses it carries, words in its name, power, Ultimate) read from the row the hero really casts, so talents and gear that change a spell change its look. 221 spells → 221 different looks; 30 pairs stay close (mostly spells that are the same in the rules) and are told apart by a flourish and a colour turn, flagged on the Spell Kit's Coverage page. `?looks=old` shows Oathwild's hand mapping (for comparing).
- **Bolts in flight:** every projectile the sim fires (your bolts and fireballs, monster arrows and casters' shots) is drawn flying from the hand along the sim's path (F0-F3 drew only where it hit).
- **Weight:** a thrown body flies by its size: under 1 m ×1.7, under 1.4 m ×1.35, a person ×1, a big brute ×0.6, a giant ×0.35, champions ×0.7 of that, bosses ×0.15. A heavy blow of yours that carries no knock of its own shoves a light body 0.45 m (0.7 on a crit).
- **Tumbles:** a monster no heavier than a person, killed by a big blow (a spell worth most of a blow, a crit, a quarter of its health, or the Ultimate), is thrown 3.6-5.8 m/s away from the blow (×1.5 by the Ultimate), turning over, and bounces up to twice before it lies still; six at most at once; never a boss.
- **Debris and marks:** 140 chunks on a computer, 72 on a phone (8 a big hit, 4 a small one; half that on a phone), the kind by the element of the blow or the body (stone, ice, bone, bark, cinders, crystal, flesh, slime, light, shadow, sparks); 48 marks (28 on a phone), 26 s each, fading over the last 9, one per spell per 3 m square every 4 s; a crit with a weapon leaves a small dark blood mark, kills by weapons a larger one.
- **Hit pause:** 0.045 s on a big hit, 0.07 on a crit, 0.12 on an Ultimate followed by 0.45 s of slow motion (from a third of the speed back up) and the view widening 7° for a moment. Graphics → Hit pause turns all of it off (and Oathwild's own freeze); Camera shake is the same switch as in Settings.
- **The Ultimate's ring:** every monster within its radius + 2.5 m (5 m at least) is thrown away from where it lands (up to 4 m before weight) and knocked down 0.6 s (0.2 s for heavy ones), with a ring of cracks and its element's marks and a burst of debris.
- **Plates:** never over the frame, the boss bar, the bounty tracker or the corner buttons (moved down below them, faded when there is no room); a plate that would cover a nearer one moves up above it; past three in a pile the farther ones fade and lose their bar.
- **Dungeons:** patrols walk their corridor end to end and back (members a step apart side by side), stopping to look round at each end; ambushes are not there at all until you step within their trigger (6 m), then rise in a burst of dust and shadow with a shout of "Ambush!" and come at once. An opened chest's lid stands open (its painted piece with the lid swung back on its hinge).
- **The dragon in the air:** its wing bones beat (fast while it climbs, slower up on the perch), its body rises and falls with each beat, the nose lifts while it climbs and it banks as it turns.

## F5 decisions Claude made (the owner can overrule any in one line)

- **Gathering on the same buttons:** Attack gathers when no foe is within 9 m and a node, a tree or a beaten beast is within 2.6 m (the button's word changes: Mine, Cut, Pick, Chop, Skin); a foe near → Attack fights. Materials go in a satchel (no bag slots); five kinds (wood, ore, herbs, crystals, hides) × five tiers (the ring they came from).
- **Nodes:** ore veins, crystal clusters (Biome Kit rock props, tinted by tier) and herb patches (Biome Kit forage pieces) — one possible node per 46 m square, more ore further out, more crystals in the Far Wilds; none in towns or within 70 m of Hearthstead's middle. Wood comes from the land's own trees (Tree Kit felling: they fall), hides from beasts (a body lies 22 s). Nodes grow back in 5 minutes, trees in 7 (felled trees stand again on the next visit).
- **Skills:** Woodcutting, Mining, Herbalism, Gem cutting, Skinning, to 50: one blow fewer every 6 levels, +1.2 % a level for a piece more, a piece of the next tier at 10 / 25 / 40 (5 / 10 / 15 %).
- **Crafting:** one material tier per recipe; gear at the tier's item levels (held to your level inside the band), magic or better; stations: every town's smith is a forge, the rest only in Hearthstead. No crafting skill yet (quality = the tier).
- **Draughts:** healing, mana, swiftness; the belt is a flask button by the frame (the three fight buttons stay three; 1 on keys, pad up); one sip every 6 s.
- **The home town:** Hearthstead only (the start village), claimed at a steward; it is the House Kit's new hearth village (the farming village's streets — its tests pass — as an old-world village, no fuel station) at tier 1 for every hero; the Deepwood's two villages became hearth villages at tier 3. Projects cost materials of any tier at or above their minimum (tiers 4 and 5 need Deepwood / Red Breaks materials) and gold; 90 s to build once paid, real time.
- **Sets:** two a ring (one for fighters, one for casters or skirmishers), four pieces, bonuses at 2 and 4, made at the drop's level so they never fall behind; Oathwild's set rules carry them.
- **Spellcrafting:** at any trainer, level 3 on, three slots, 60 gold × (1 + level / 10); large and huge need the mage tower; a shaped spell works in every class and grows with your level like any spell.

## C1 decisions Claude made (the owner can overrule any in one line)

- **The realm grew to 20 km** (from 12 km) so the new rings fit: about 10 km from Hearthstead to each edge, 14 km to the corners. The Greenfold to the Far Wilds keep their distances; the Far Wilds now end at 6.6 km. A realm over 12 km gets none of the Realm Kit's small-realm defaults, so Far Wilds' brief gives them itself (1 km lands, mostly land, town gaps, gate roads). The land is generated again from the same world number: every hero saved before wakes in Hearthstead (gear, levels, lit waystones kept; boats and felled trees reset once). Loading a new world the first time takes longer (README frame/load numbers).
- **Three rings:** The Salt Barrens (6.6–7.8 km: a new Realm Kit fantasy province — salt pans and stone forests; white from afar), The Ashen Reach (7.8–9 km: the kit's volcanic wastes; black ash), The Gloamwood (9 km on: a new fantasy province — blighted violet woods and gloom hills; the light kept at 62 % and the lantern half lit by day). Each wears only its own lands (Realm Kit zones `alone`), so the Far Wilds' crystal fields stop at its edge.
- **Monsters:** recolour variants of Oathwild bodies only (no fal.ai): salt skeletons, archers, ghouls, golems, bone lions, salt drakes; ash wolves, fire cultists, magma golems, fire drakes, ash ogres, cinder trolls; gloom wolves, blight thornlings, blight hags, gloom knights, blight bears, gloom trolls. A ring roster may name a variant; it fights by its base monster's rules. Elites 17 / 19 / 21 %.
- **Weather:** salt wind (sight ×0.6, brings salt golems and bone lions), ashfall (×0.65, magma golems, fire drakes), gloom (×0.55, gloom knights, blight hags) — three new Realm Kit weather kinds with their own air colour; the game's particles (blown salt, drifting ash, violet motes) under the Dust storms and Strange light switches.
- **Travel trouble per ring:** a meter under the frame. Thirst in the Salt Barrens (150 s to full by day; water, night, a town, a lit waystone or a dungeon ease it), Heat in the Ashen Reach (120 s; water, gliding, town, waystone, dungeon), Dread in the Gloamwood (140 s; only a waystone, a town or a dungeon). Full: 1.5 / 2.5 / 1.2 % of your health a second and slower on foot, with no health back on its own (as in a fight), until it falls under 60 %; it never kills you (stops at 1 health). Each ring's artifact halves it (Salt-Glass Visor, Ashwalker Boots, Sunstone Lantern); crafted travel gear (waterskin, heat-ward cloak, sunstone charm) adds 10 % a tier; capped at 85 %.
- **Dungeons:** three a ring, made from the kit's own themes (Salt Tomb from the Hoarfrost Barrow, Fire Deep from Ashfang's Lair, Gloom Hollows from the Glowroot Caverns): the same layouts and checks, their colours, monsters, bosses and names swapped as data (`data/dungeons.json` themes). The Dungeon Kit is unchanged.
- **Dragons:** Saltwing 7.2 km, Ashcrown 8.4 km, Gloomwing 9.6 km. **Sets:** Saltguard, Bonereader; Ashforged, Cinderstep; Duskwarden, Gloomweave. **Materials:** tiers 6-8 (saltwood / cinderite / duskiron …; Saltforged, Cinderforged, Duskforged gear).
- **Crafting skill:** one per station (Smithing, Leatherwork, Woodwork, Brewing, Jewelling) to 50; each thing made gives 12 + 6 × tier XP; each level moves 0.9 rare and 0.12 legendary weight up and 1.2 to high / elite quality, +1 item level every 10 levels (inside the tier's band), Brewing +1 draught a brew every 15 levels.
- **Outer towns grow (lighter):** Town works at each outer town's inn. The Deepwood villages (hearth villages at tier 3) rise through Hearthstead's own tier 4-5 projects at 60 % of the cost, built in a minute as House Kit sites; their stations work there (the workers stay in Hearthstead). The forts and the market town have no tiers in the House Kit: their works open a station each (forts: tanning racks, a workbench; market town: an apothecary stall, a jeweller).
- **Hearthstead at tier 5:** the House Kit's hearth village got a lane to the mage tower and one to the chapel off the main street, a house beside each (built with their project) and lamps down the lanes.
- **Felled trees** are saved with the hero (the newest 800; older ones grow back).
- **Leaderboard:** four boards — farthest from Hearthstead, toughest monster beaten, bounties done, dragons slain — a hero's best, less play time first. The join card waits until the hero has left the Greenfold, handed in a bounty or slain a dragon. Server rule `farwilds` in rads-game-server (committed, not deployed).

## C2 decisions Claude made (the owner can overrule any in one line)

- **Look fixes (in the kits):** the Salt Barrens and the Gloamwood wear Realm Kit biomes of their own (salt pan, salt stone forest, salt dunes; gloam wood, gloam hills, gloam marsh — `realmkit/data/biomes.json`, used only by those two provinces): salt crust polygons (a new Biome Kit prop, `salt_crust`), crusted pools, pale pillars (the province's rock is now limestone), stone trees and stone logs, dunes with skulls and ribcages; blight oaks, blight snags, gloom willows and a blight shrub (new Tree Kit species with two new leaf pictures, `blight` and `gloom`), the gloom grass tinted grey-violet (`coverTone`). The Ashen Reach is recoloured black with glowing cracks by the Realm Kit's new **ground zones** (`look.setZones`: up to four rings / discs of land recoloured, with glowing cracks drawn by their own light so they show from afar; plants die back inside). The Salt Tomb uses the pale stone cell, tinted paler.
- **Corruption fronts:** one blighted patch in each ring past the Greenfold, round a seeded spot on flat dry ground; it starts at 150–240 m and creeps 30–46 m a game day (24 real minutes of play) up to 420–640 m. Inside: the ground recoloured dark violet with glowing violet cracks (a ground zone; the nearest fronts, four zones in all with the Ashen Reach's), the blight haze (a Realm Kit weather kind), violet motes, blighted crystals / brambles / totems / glowcaps round you; packs 18 % more common, a third get a member more, every member blighted (+3 levels, ×1.45 health, ×1.2 damage, ×1.6 XP, a violet recolour, "Blighted" before the name). Saved with the hero (one hero = one world).
- **The Blight Heart:** an earth elemental body recoloured violet, ×1.9 size, +4 levels, ×6 health, at the front's middle; three phases (a pulse marked round it; then it calls blighted monsters and lanes run out from it; then faster and harder). Destroyed: the front shrinks to half its start and holds still 2 game days; 4 loot rolls (90 % better), 40 gold × level, 60 season points.
- **Rifts:** every 75 s while you walk within 140 m of a front's edge (and no fight), a rift opens on the rim near you: three waves (2, 3, 4 blighted monsters of the ring). Beat them all: the front draws back 70 m, 2 rolls, 12 gold × level, XP, 15 season points. Walk away or leave it 90 s unfought and it fades.
- **Seasons:** one a calendar month (UTC), the same for everyone; season 1 = December 2026; twelve themes come round in order (`data/seasons.json`). Each changes two or three numbers (XP, gold, extra loot, packs, how fast the fronts creep, how fast thirst / heat / dread fill), sends one kind out past the Greenfold (10–12 % of packs) and names a hunt: one beast a ring each game day (+3 levels, ×4 health; 3 rolls, 25 gold × level, 30 points). Points: a monster 1, an elite 5, a blighted monster +2, a bounty 12, a dungeon boss 20, a rift 15, a hunt 30, a dragon 40, a heart 60. Ten rewards at 25…1200 points (gold by level, magic / rare / legendary pieces at your level, draughts, the season's title). A new month starts the points afresh (last season's total is kept to show). Each season has a world number (1000–9999) for everyone.
- **The season board:** `season-YYYY-MM` (points, then less play time) next to the four boards — it needs a server rule: written on the rads-game-server branch `farwilds-season` (from `farwilds-board`), NOT pushed or deployed.
- **New monsters (recolour variants on Oathwild bodies, no fal.ai):** Crag Boar (Red Breaks) and Cinder Boar (Ashen) charge; Salt Mole (×2.3 size, Salt Barrens) and Root Stalker (Gloamwood) burrow; Frost Bat (High Cold) and Gloom Bat (Gloamwood) fly; Cinder Caller (Ashen) and Hollow Seer (Gloamwood) cast; Salt Mites (Salt Barrens, packs of 6–8, ×0.85 size) swarm. The ways are Far Wilds' own (`data/behave.json`, `js/client/behave.js`), beside Oathwild's sim: a charger backs off when you are too close, lowers its head (a lane marked 0.8 s) and charges 16 m (1.8 × a blow, thrown back), then stands dazed 1 s; a burrower dives (out of reach, a trail of dust), comes up 2–3 s later under you (a circle marked 0.75 s, 1.5 × a blow); a flier circles 4 m up out of reach 4–6 s, then swoops (marked) and fights on the ground 3.5–4.5 s; a caster blinks 8 m off when you close within 6 m (every 8 s) and marks a pool under you every 7 s (1.4 × a blow after 1.2 s); swarmers bite +12 % for every other swarmer round you (up to +60 %) and run ×1.3.
- **New dungeons:** the Blight Warren (from the Glowroot Caverns: blight-violet caves, root stalkers, hollow seers, gloom bats; the Rot Mother hides behind 3 pods, then spores, then 4 new pods) in the Deepwood and the Gloamwood; the Drowned Vault (from the Sunken Keep: sea-green halls, the tide drowned; the Drowned Warden sends lanes of water out from her, calls the drowned, then floods the hall) in the High Cold and the Salt Barrens. Each ring keeps its own entrances and ids; the new ones sit between them (`extra`).

## C5 decisions Claude made (the owner can overrule any in one line)

- **Towns:** the Red Breaks' two forts are the House Kit's new `stockade-fort` and the High Cold's market town its new `guild-town` (both grow in three tiers); every role building stands from tier 1 (inn, smithy, general store, combat hall = a drill yard with dummies and a weapon rack, mage tower, chapel / shrine, notice board, stalls), so the trainers stand at their own halls' doors from the start. They start at tier 1 and grow through Town works at the inn (works name the House Kit lots they build: building sites, the stages, the town rises a tier when every work of it stands). Hearthstead and the Deepwood villages keep the hearth village.
- **Ring looks (House Kit cultures):** the Deepwood forest-hold, the Red Breaks redrock (sandstone, ochre plaster, low roofs), the High Cold highland (grey stone, slate), and one fort more in each outer ring — the Salt Barrens saltpan (white plaster), the Ashen Reach ashen (dark stone), the Gloamwood gloam (dark planks, grey-violet) — placed as Realm Kit `kind#slot` towns that may stand on bare land. A town in the outer rings is a rest from thirst, heat and dread like any town.
- **People:** every post has a seeded first name (same world = same people) and a plate (role icon, name, what they do; townsfolk a smaller one, the nearest 3 within 10 m on a phone, 5 within 16 m on a computer). Greetings in the corner feed once every two minutes a person, within 7 m; Use or a tap on the near plate talks or trades (a line in the feed as the window opens); townsfolk answer by what they are doing. Townsfolk keep to the day shifts (08:00–18:00, then the next day), since it is always day.
- **The general store:** a seventh post in every town (the general store's door, else a shop): draughts up to the ring's tier (two at most) and every animal food.
- **The travelling merchant:** a world event (45 % a ring a day) beside a road of the ring; a House Kit covered wagon (made once on the realm's own House Kit material, moved to the nearest merchant within 900 m) and its trader; six pieces of rare or better gear at the ground's level, two rare materials a tier up, a bundle of swiftness draughts; each sold once a day; the same goods on every device.
- **Standing and errands (the E part):** points per town for bounties (10), errands (15), Town works payments (3) and store gold (1 per 60 gold); Stranger → Known (3 % off) → Friend (6 %, greeted by name) → Honoured (10 %) → Hero of the town (15 %). The board shows the standing and one errand at a time, asked by one of the town's named people (materials of the ring's tier or food), paid in gold, XP and standing.
- **The computer's HUD:** only with keys + mouse or a controller on a screen at least 900 px wide (never a touch screen): the action bar (the player's own bindings, the controller's buttons with a controller), designed tooltips above the bar and beside the frame's bars, a 210 px corner map (250 px on big screens), the belt and the corner buttons inside the bar, windows as a panel on the right (the bag and other wide windows 700 px).
- **The shore:** a steady foam line at the waterline on every quality, less see-through shallows, the deep colour sooner, wet sand / mud up to ~1 m above still water (Realm Kit + Water Kit knobs, off for every other game).

## Co-op 1–4: feasibility and plan (C2)

**Feasible, with a room server like Deepmark's** (`prototypes/deepmark/server/main.mjs`, `js/net/hub.js`, `room.js`, `protocol.js`: Node + WebSockets, rooms of 1–4 by a 4-letter code, one Oathwild sim per room with every hero in it, personal loot, a dropped hero keeps the seat 120 s). Far Wilds already runs the same Oathwild sim at the same 20 Hz step; what it adds is an open world, so the work is mostly about what the room must own.

What must be shared (the room owns it; the pages only draw it):
- **The world number and the land:** every page makes the same realm from the seed already (Realm Kit is deterministic), so the room sends only the seed. The room does NOT build the realm's meshes; it needs heights for monster moves: the Realm Kit's `heightAt` / `waterAt` run in Node (its tests do), so the room builds the realm's fields once at start (≈10–30 s for 20 km; cache the fields per seed on disk).
- **The clock:** one world clock per room (day/night, weather slots, the fronts' growth, the season hunts' day). The host's saved clock seeds it.
- **Packs:** `packAt` is pure and seeded; the room wakes packs round EVERY hero (the union of each hero's spawn radius), steps their AI and sends snapshots (positions, health, the behaviours' states, marks). The pages stop waking packs themselves.
- **Kills, loot and XP:** the room rolls loot per hero (Deepmark's personal loot), XP for every hero within 40 m of a kill, gold split. Elites, bosses, the dragons, hearts and rifts are room events; front pushes are saved to the host's world (the room keeps one `fw.fronts`).
- **Per hero, never shared:** gear, bag, talents, class, travel skills, crafting, the home town, achievements, the season track (each hero earns their own points from shared kills).
- **Places:** a dungeon is a room-wide place (Deepmark moves the whole party; here: entering asks the party, everyone within 30 m goes in). Dungeon plans are pure already (`buildFor`).
- **Not shared at first:** felled trees, gathering nodes (each page keeps its own), boats and mounts (drawn from the snapshots as a hero state).

Plan (three rounds): **K1** the room server (seed, clock, packs round all heroes, the sim, snapshots; the page's net mirror and prediction copied from Deepmark's `netplay.js`), the lobby (start / join by code, QR, party frames); **K2** loot / XP / gold rules, bosses, dragons, hearts, rifts and season hunts as room events, dungeons as party places; **K3** a two-page co-op flow test (desktop + phone), go-live on the droplet (ports like Deepmark's: a free pair from `docs/rgs.md`). Party scaling: Deepmark's `world.json party` numbers (health × 1 + 0.6 a hero).

**C2: not built** — the corruption fronts, seasons, monsters and dungeons took the round; co-op is the first thing for a later round if the owner wants it.
