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
