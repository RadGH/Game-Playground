# Cairnhollow — brainstorm (2026-12-25)

Claude doc. Other games are named here as reference only; none of their names, words or assets go into the game.

## The owner's ask, pulled apart

| Owner's words | What it means for the design |
|---|---|
| "manage a city: elf dwarf or human" | Pick a people at the start. Each changes buildings, needs, likes, events and the look. |
| "Events like dwarf fortress and rimworld" | Stories that happen on their own: a storyteller that paces events, each a short card with a choice. |
| "Water and lava physics, minimal fire spread" | Cellular fluids on the tile grid (fill dug spaces, flood, run downhill), lava + water → stone, fire that spreads a little and burns out. |
| "Get migrants, entertain visitors" | Migrant waves pulled by fame and room; travellers on the road who want a bed, food, drink and a show. |
| "provide rooms for your citizens or for adventurers on the road" | Bedrooms for citizens, inn rooms for visitors (rented; quality sets price and their mood). |
| "Hire mercenaries or enlist towns folk for the military" | Two ways to fill a squad: enlist a citizen (free, loses a worker, courage matters) or hire an adventurer (coins each season, loyalty). |
| "View citizens and visitors thoughts and requirements" | Every person's card: mood with reasons (thoughts), needs bars, wants ("A private bedroom", "Ale"). |
| "Let me inspect everything" | Tap anything: a person, a visitor, a raider, a room, a tile, water, lava, fire, a bed, a tree, the stockpile. Each gets a designed card. |
| "Generate characters appearance and social stats, use this info in their conversations and decision making" | Seeded people: Tabard look, name in their own tongue, age, traits, social stats (charm, temper, courage, greed, kindness, faith, curiosity), likes. The stats pick what they say (Lingo) and drive leave / stay / fight / flee / love / quarrel. |
| "Mobile first, easy controls, easy to play" | One-finger pan, pinch zoom, tap to inspect; big bottom tool bar; auto-furnish; a calm mode; a guided start. |
| "mostly just about building a city and defending against occasional threats" | Building leads; threats are occasional, warned ahead, easy to defend (squad station, a gate). |
| "not as hard core as dwarf fortress" | No item-by-item hauling, no hundred-step production chains, no hidden numbers; setbacks not endings. |

## What the reference games teach (research notes)

- **Dwarf Fortress**: the 3D grid seen one level at a time is the genre's magic — digging down, finding a cavern, breaching
  an aquifer, magma at the bottom. The pain: unreadable UI, item hauling, 50 jobs. Keep the levels and the dig; drop the
  hauling (stone goes straight to the store) and the labour screen (everyone works on what suits them best).
- **RimWorld**: thoughts with numbers ("Ate without a table −3") are what make moods readable and fixable. A storyteller
  spaces events: quiet after a big one, pressure building when the colony is rich. Social fights come from opinion +
  temper. Every event is a short letter with a choice. Keep all of that.
- **Going Medieval / Timberborn**: a cut-away 3D view of a small settlement is readable on a laptop; levels as a slider
  on the side; Timberborn's water is cellular and is the toy people love (dams, floods). On phones: few levels.
- **Oxygen Not Included**: liquids that settle by weight and flow are fun when they are visible and predictable.
- **Tavern / inn sims**: the guest arrives, wants a room of a quality, a drink, a seat, a show; their review brings more
  guests. Simple loop, very legible.
- **Banished**: migrants and a calm build; no combat. Good pacing model for the calm mode.
- **Phone colony games** (Fallout Shelter's vault cutaway): a side-cut of rooms on a phone works because each room is
  big and tappable. Our cut-away top view keeps rooms big: one level at a time, tiles 2 m, a small map.

## Pillars

1. **A little settlement you can read at a glance.** One level at a time, rooms large and clear, people visible doing
   what they do.
2. **People with reasons.** Every person has a face, a name, stats, wants and a mood with named reasons; what they say
   and do follows from them.
3. **A living ground.** Water and lava move by rules you can learn and use; fire is short and local.
4. **Stories, not spreadsheets.** Events arrive as cards with a picture and a choice.
5. **Gentle by default.** Calm mode, warnings ahead, injuries not deaths, nothing lost for good.

## The three peoples (R0 builds the dwarves in full)

| | Dwarves (R0) | Elves (R1) | Humans (R1) |
|---|---|---|---|
| Home | Halls dug into a mountain; many levels down | Groves and tree halls on the surface | A walled village on the valley floor (House Kit houses) |
| Loves | Ale, fine stone, gold, crafts, a good hall | Music, trees, art, quiet | Coin, company, fairs, faith |
| Hates | Going without ale, cramped rooms, the sky in storms | Felled trees, smoke, crowding | Hunger, danger, boredom |
| Events | A gold vein, a cave-in, a brewing contest, deep lurkers | A singer's visit, a blight in the grove, a moonlit dance | A fair, a lord's tax collector, bandits on the road |
| Threats | Goblin raiders, deep lurkers from caverns, magma floods | Raiders after timber, wolves | Bandits, wolves, raiders |
| Look | Short and broad (body 0.86 tall, 1.12 wide), beards, braids, earthy cloth | Tall and slim, long hair, green and silver cloth | Plain proportions, mixed cloth |

## Systems sketch

- **Grid**: 40 × 40 tiles of 2 m, 8 levels of 3 m. Valley floor at level 5, the mountain to level 7, five levels below.
  Layers: soil, stone, darker stone, ore seams (copper, iron, silver, gold, gems), a cavern with glowing fungus at levels
  1–2, an underground lake at 2–3, the magma sea under one corner at levels 0–1. A river along the south of the valley
  floor (in from the west, out east), the road beside it.
- **View**: a level picker on the side. Everything above the chosen level is hidden; the chosen level's solid cells are
  cut flat (a darker section face); lower levels show through holes. On the surface the whole land shows.
- **Fluids**: amount 1–7 per cell. Falls first, then spreads to lower neighbours, the river refilled at its source and
  drained at its mouth, the magma sea refilled. Lava next to water: the lava cools into obsidian, the water boils off as
  steam. Water at 4+ is too deep to walk. Shallow puddles dry up.
- **Fire**: grass, trees, wooden furniture and the wood store burn; fire starts from lava, spreads with a small chance to
  touching flammables, burns out in seconds; water puts it out.
- **People**: needs (food, drink, rest, room, fun, faith, safety, social), thoughts with numbers and a time, mood = sum.
  Jobs come from orders (dig, build, cut a tree) and rooms (farm, brew, cook, serve, play music, train). Everyone works
  what they are best at first.
- **Social**: idle people in the same room talk; the topic comes from shared likes, thoughts, relations; the words come
  from Lingo with traits made from their stats; charm and temper move how it goes; love, marriage, quarrels, feuds.
- **Visitors**: travellers on the road; they come in if there is a tavern; they rent an inn room by quality, drink, watch
  the bard, pay, and leave a word that moves Fame. Adventurers among them can be hired.
- **Migrants**: each season, a wave sized by fame, free beds and mood.
- **Military**: squads; enlist or hire; station a squad on a tile; gates you can close. Raiders come warned (a day
  ahead), go for the stores, fight whoever stops them, and run when half are down.
- **Events**: a storyteller with a calm/normal budget: storm, flood, cave-in, feud, wedding, plague scare, noble's visit,
  strange trader, gold vein, brewing contest, lost traveller, a bard, migrants.

## Risks

- Phone frame time with Tabard bodies: cap bodies by quality; far LOD (one draw); simple figures past the cap.
- Readability of a 3D cut-away on a 390 px screen: big tiles, the level picker always on screen, outlines on rooms.
- Pathing cost: A* on 12,800 cells in the worker; cached per tick; small population (≤ 40).
- Scope: R0 = dwarves complete; elves and humans in R1 (shown on the pick screen as coming next).
