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
