# Cairnhollow — plan

## §0 The owner's words and the decisions Claude took

Owner, 2026-12-25 (word for word):

> "Then build a new game. I want a fantasy game where I manage a city: elf dwarf or human. Events like dwarf fortress
> and rimworld. Water and lava physics, minimal fire spread. Get migrants, entertain visitors, provide rooms for your
> citizens or for adventurers on the road. Hire mercenaries or enlist towns folk for the military. View citizens and
> visitors thoughts and requirements. Let me inspect everything. Generate characters appearance and social stats, use
> this info in their conversations and decision making. Mobile first, easy controls, easy to play, mostly just about
> building a city and defending against occasional threats but not as hard core as dwarf fortress. You decide the rest"

Owner items (each one is planned into a round below):

| # | Item | Round |
|---|---|---|
| O1 | Pick elf, dwarf or human | R0 dwarves in full, elves + humans shown as "next update"; R1 both |
| O2 | Events like the colony simulators | R0 (12 events with story cards) |
| O3 | Water and lava physics | R0 |
| O4 | Minimal fire spread | R0 |
| O5 | Migrants | R0 |
| O6 | Entertain visitors | R0 (tavern, bard, drinks) |
| O7 | Rooms for citizens and adventurers | R0 (bedrooms, dormitory, inn rooms rented by quality) |
| O8 | Hire mercenaries or enlist townsfolk | R0 |
| O9 | Thoughts and requirements of citizens and visitors | R0 |
| O10 | Inspect everything | R0 (people, visitors, raiders, rooms, tiles, water, lava, fire, furniture, trees, stores) |
| O11 | Generated appearance + social stats driving talk and decisions | R0 |
| O12 | Mobile first, easy controls, easy to play | R0 |
| O13 | Mostly building + occasional threats; not hard-core | R0 (calm mode, warnings, injuries not deaths) |

**Guessed** (Claude's decisions — overrule any in one line):

- G1 Name **Cairnhollow**.
- G2 R0 builds the **dwarves** first: they use everything asked for at once (digging, water, lava, threats from below).
- G3 A 40 × 40 tile map (2 m tiles), 8 levels of 3 m: valley floor at level 6 (counting from 1 at the bottom), the
  mountain to level 8, five levels below the valley. Bigger maps in R2.
- G4 The view: a cut-away — the chosen level and everything below; a level picker always on the right edge.
- G5 No item hauling: dug stone, ore, felled wood and harvests go straight into the stores. Furniture is built where it
  stands by a builder who walks there.
- G6 Rooms are painted over dug floor; **Furnish** adds what the room needs as build orders (you can also place pieces
  one by one).
- G7 Everyone works at what they are best at; there is no labour screen. The player can pin a person to a job.
- G8 Calm mode (default): nobody dies — the beaten are "down" and get up hurt; raiders are rare and smaller.
  Normal mode: more and bigger threats, a person who goes down with no one near can die.
- G9 A day is 4 minutes at normal speed; a season 6 days; a year 4 seasons. Speeds: pause, 1×, 2×, 4×.
- G10 Coins come from visitors (rooms, drinks), selling crafts to traders, and a gold vein. Coins pay mercenaries,
  traders, and some event choices.
- G11 Threats for dwarves: goblin raiders on the road (Model Library goblins), deep lurkers from the caverns when you
  breach them (Model Library lizardfolk), and magma floods if you dig into the magma sea. Wolves come with R1.
- G12 Dwarves are drawn as Tabard bodies made short and broad (0.86 tall, 1.12 wide), bearded, braided, in earthy work
  clothes from Tabard's trades wardrobe. Tabard has no other peoples (owner ruling 2026-12-03) — the proportions are
  done game-side and do not change Tabard.
- G13 Furniture is the Dungeon Kit's painted pieces (beds, tables, benches, barrels, hearths, altars, braziers…);
  stone and soil use the Dungeon Kit's painted atlas. No new House Kit pieces in R0 (no surface houses for dwarves).
- G14 Conversations: Lingo lines (crude / gore / cruel tags turned off), traits made from the social stats.
- G15 Saves in this browser (three slots + autosave); cloud saves in R2.
- G16 (R1) Elves and humans build on the valley floor: a room painted under the sky gets **Raise walls and roof** — walls of the people's own kind (dwarves stone, 1 stone a tile; humans timber, 1 wood; elves grow living wood for nothing, but mind every felled tree) round it with a door on the road side, and a hipped roof over room and walls (tiles for humans, turf for elves, slate for dwarves). Voxel buildings, not House Kit houses: the building IS the room, so the cut-away shows inside it.
- G17 (R1) The forge makes one set of weapons and armour from 2 ore + 1 wood; an armed soldier gets +2 to hit, +2 damage, takes 2 less, +10 health, and wears the watch outfit.
- G18 (R1) Floodgates (2 stone + 1 ore) all open and shut together from the Defend window or a floodgate's card (no separate levers).
- G20 (R2) Map sizes 40 / 52 / 64 (large is for desktops; phones default to small). A caravan trades for one day; prices are
  each good's base × the caravan's home (cheap 0.7×, dear 1.4×), they pay 80 % and ask 125 %, fame narrows the gap by up to 15 %.
- G21 (R2) Winter is the 4th season: grain under the sky rests, cave farms do not; −7 for a night under the sky, +3 near a fire.
- G24 (R4) Sieges from day 18 at fame 35 (or a village), every 16 days at most; calm: smaller, no catapult. A warband that flees leaves its
  engines. The Deep Hall is on the cavern level (y 1) under the north-west of every map, carved last with its own random numbers. A
  second settlement needs a village with ten grown townsfolk; 3–8 settlers go, 6 stay; three towns at most; a town you come back to catches up
  (a summary, at most 24 days, gentle: no deaths on calm); the region record travels to the cloud with the saves.
- G23 (R3) Artefacts: one carried each (a second goes on show); an unhappy leaver takes theirs away. Fame ladder: a town keeps its best
  rank; one visitor of rank at a time, every 7–13 days. Monuments: one per memory; placed only from Build → Monuments.
- G22 (R3) A year is four seasons (24 days). A childhood takes 36 days for every people (the valley's years run quickly for the young); a
  child shows the age it would be (a dwarf of 18 is still a child). Couples need a bedroom and food in the stores; at most two small
  children at a time. Children never fight and are never killed (raiders and beasts pass them by). Calm keeps "nobody dies": the very
  old leave for kin instead.
- G19 (R1) Wolves are the Fauna Kit's fal.ai wolf (a creature: allowed); 2-4 of them, they flee at half; a ring of fires (8 wood) keeps them off.

## §1 The game in one paragraph

Lead a small band of settlers to a valley, dig a home into the mountain, and grow it into a living town. Paint rooms
and let your people furnish them; farm, brew, cook and craft; open a tavern and an inn for travellers on the road;
welcome migrants; keep everyone's mood up by giving them what they want. Water runs downhill and floods what you dig,
lava burns and cools to stone where it meets water, and fire flares and dies. Every person is someone: a face, a name,
traits, social stats, likes and a mood with reasons, and they talk, make friends, fall in love, quarrel and decide to
stay or go. Now and then raiders come down the road or something climbs out of the deep: enlist your people or hire
adventurers, station the squad, shut the gate.

## §2 Systems (R0)

### 2.1 The ground
- Cells: rock kinds (soil, sandy soil, stone, dark stone, obsidian), ores (copper, iron, silver, gold, gems), built
  stone wall; open cells hold a fluid (water or lava, 1–7), fire, furniture, a door / stairs, a room.
- Walking: an open cell with solid ground below (or stairs) is a floor; a step up of one level is a ramp when the cell
  above you is open; stairs join levels you build them on.
- Orders: Dig (a box over solid cells, one level), Dig stairs down, Cut trees, Build wall, Door, Gate, Remove.

### 2.2 Fluids and fire (in the worker)
- Water and lava fall, then spread to lower neighbours; the river is refilled at the west edge and drains at the east;
  the magma sea is refilled. Lava touching water: lava cools to obsidian, water boils to steam. Water 4+ deep can't
  be walked; 1–3 slows. Puddles dry. Lava 1 cools to obsidian slowly.
- Fire: grass, trees, wooden furniture, the wood store; lit by lava or fire next to it (small chance), burns 8–15 s,
  leaves ash; water puts it out; people flee it and take a "Saw a fire" thought.

### 2.3 People
- Generated from the seed: race, sex, age, name (Name Forge), look (Tabard preset), 2–3 traits, social stats 1–10
  (charm, temper, courage, greed, kindness, faith, curiosity), skills 0–10, likes (a food, a drink, a stone or metal,
  a pastime), dislikes.
- Needs 0–100: food, drink, rest, room, fun, faith, social, safety. Thoughts: `{ text, mood, days }` from events.
- Mood 0–100 = 50 + needs + thoughts. Low mood for days → "thinking of leaving" warning → leaves (calm mode: a card
  first, with what they want).
- Jobs: dig, build, cut, farm, brew, cook, craft, serve (innkeeper), play music (bard), heal, train (soldiers).

### 2.4 Social
- Idle people in the same room near each other talk. Topic from shared likes, a recent thought, the relation,
  the place. The tone: charm helps, temper hurts, kindness softens; result moves warmth.
- Love: warmth ≥ 60, both adults, free, attraction from charm + a shared like → couple → wedding event.
- Quarrel: temper high and warmth low → a quarrel (thoughts both ways) → feud event if repeated; fistfight if temper ≥ 8.
- Decisions: leave / stay (visitors may ask to stay), fight or flee by courage, join the squad when asked (courage),
  greedy mercenaries ask for more.

### 2.5 Visitors, inn and tavern
- Travellers walk the road; with a tavern they come in. They want: a room (inn room, by quality → price 4–20 coins a
  night), a drink (2 coins), music. They rate the stay; Fame rises or falls. Adventurers among them can be hired.

### 2.6 Military and threats
- Squads: enlist (courage ≥ 4 agree gladly; lower: a sad thought) or hire (coins a season, loyalty falls when unpaid).
  Station a squad on a tile; soldiers train in the barracks.
- Raiders: warned a day ahead; come down the road for the stores; fight anyone in reach; flee when half are down.
- Deep lurkers: when a dig opens into the cavern, a few climb out over the next days.

### 2.7 Events (storyteller)
Storm, river flood, cave-in, feud, wedding, plague scare, noble's visit, strange trader, gold vein, brewing contest,
lost traveller, wandering bard, migrants, raiders warned, lurkers stirring. Each: a card with a picture (3D portraits),
a few lines, 1–3 choices with their cost shown.

## §3 Rounds

- **R0 (this build)** — dwarves complete: generation, the cut-away 3D view, digging, rooms + furnish, fluids, fire,
  people with needs / thoughts / talk / love / quarrels, visitors + inn + tavern, migrants, enlist + hire, raiders +
  lurkers, 12+ events, guided start, calm / normal, saves, ☰ menu, What's new, Credits, settings, tuning panel, sound,
  node tests + a phone / desktop browser check.
- **R1 (built 2026-12-25)** — elves and humans playable (their own looks, likes, stores, first goal; raised buildings with
  hipped roofs), the forge and armed soldiers, floodgates, wolves. Moved to R2: lava forges, water wheels, a market.
- **R2 (built 2026-12-25)** — map sizes 40 / 52 / 64 and kinds (river valley, lake shore, fire mountain); cloud saves with the
  conflict kit; the chronicle (a chapter a season); winter (snow, ice, resting grain, cold nights, bare trees via the Tree Kit's
  opt-in bareWinter); trade caravans with their own prices. Also: built-looking walls, clean floors.
- **R3 (built 2026-12-25)** — the town over years: children growing up, old age, heirlooms and named artefacts, legendary
  visitors, monuments, a fame ladder that unlocks visitors of rank.
- **R4 (built 2026-12-25)** — the long game: sieges with siege engines, the deep below the caverns (the Deep Hall), a second settlement on
  the region map. Before it, the R1/R2 leftovers: water wheels, lava forges, a market square; treasures drawn on their stands.

## §4 Numbers (all in data/tuning.json)
Speeds, need decay per day, thought strengths, room quality weights, prices, visitor rates, migrant wave size,
threat sizes and spacing, fluid rates, fire chances — see the tuning panel (the ` key or `?tune`).
