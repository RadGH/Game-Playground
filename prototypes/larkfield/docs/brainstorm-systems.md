# Larkfield — systems brainstorm: the farm, money, time and growth (2026-12-01)

Scope of this file: calendar and day, crops and soil, weather rules, tools and vehicles, forestry, animals,
fishing / foraging / cooking, the economy, skills and the Farm Level, town projects, co-op rules, and the tuning list.
People, festivals, menus, art and the world map are other designers' files.

Inputs read: `BRIEF.md`, `agent/farm-game-questions.md` (owner's answers win), the farming-life-sim genre sheet,
`docs/game-standards.md` (§1, §3, §4, §12), `docs/lessons-from-games.md` Part 1, `docs/banned-names.md`,
`treekit/README.md` (species list).

How to read it: every section first lists the options with trade-offs, then **Pick** with the reason, then the full
spec (numbers, tables, data shapes). Every number marked `T:` is a key in `data/tuning.json` (§12). Names in tables
are the player-facing names; ids are lower_snake. Currency is **coins** (shown with the coin mark, through
`shared/format.js`). Nothing here names another game in anything a player sees.

House rules this file obeys on purpose:
- Nothing ever dies or is lost from one missed day (genre sheet "nothing-lost"). Weather can cost *quality* or a
  *day*, never a crop, an animal or money.
- "Never too much at once": every system starts as one button and one idea; depth arrives through the Farm Level
  timeline (§9.3), never more than one new thing introduced per day.
- Minimal screen: no number on screen that isn't needed right now. Prices, forecasts and tallies live on things in the
  world (TV, radio, newspaper, chalkboard) and in the journal / end-of-day summary.
- No crafting, no mining, no fuel, no combat (owner).

---

## 1. Calendar and day

### 1.1 Season length

| Option | For | Against |
|---|---|---|
| 21 days (3 weeks) | Faster years; the default I offered | Only 3 market days a season; long crops (14 days) get one harvest; little room for festivals + projects |
| **28 days (4 weeks)** | 4 market Saturdays, room for 1–2 festivals, long crops and regrowers pay off, maths in whole weeks | A year is ~30 real hours at 16 min/day |
| 14 days | Very fast seasons; good for short sessions | Shallow planning; tree and animal timings feel rushed |
| 30 days (month-like) | Feels real | Weeks don't divide it; market days drift |

**Pick: 4 seasons × 28 days, 7-day weeks** (T: `cal.daysPerSeason`). Weeks make the market, the newspaper, the weekly
recap letter and town-project deliveries line up. A year = 112 days. Day names are plain (Monday … Sunday).
Year 1 is the "learning year"; the Farm Level timeline in §9.3 is written against it.

### 1.2 Hours and day length

| Option | For | Against |
|---|---|---|
| 12 real min, 06:00–02:00 | Snappy | Phone players feel rushed doing chores + a town visit |
| **16 real min, 06:00–02:00** | ~4 min of morning chores, ~8 min of town/forest/fishing, ~4 min of evening; a session = 1–2 days | 30 h per year |
| 20+ real min | Cozy | Days drag once automated; co-op waits longer at bed |

**Pick: the clock runs 06:00 → 02:00 (20 game hours) in 16 real minutes** = 48 real seconds per game hour
(T: `cal.realSecondsPerGameHour` = 48). The clock shows 10-minute steps (it ticks every 8 real seconds). The clock
lives in the small corner badge with the date and weather glyph — the only always-on HUD item besides the hotbar.

Day landmarks:

| Time | What happens |
|---|---|
| 06:00 | Wake (or 07:00 after passing out). Sprinklers water. Animals wake. |
| 06:00–09:00 | Radio morning show (forecast + market report) on any radio. |
| 07:00 | Newspaper in the mailbox (on days it comes: Mon / Thu; daily after the Print Shop project). |
| 09:00–17:00 | Most shops open (each shop has its own hours and a closed day, in `data/shops.json`). |
| 09:00–15:00 | Saturday market. |
| 18:00 | Dusk starts (season-dependent: spring 19:00, summer 20:00, autumn 18:00, winter 17:00). |
| 19:00 | Evening TV: tomorrow's weather + 3-day outlook; Wednesday = cooking show. |
| 00:00 | Midnight. Energy recovery from bed starts shrinking (below). |
| 02:00 | Pass out. |

### 1.3 Bed, passing out, what saves when

| Option | For | Against |
|---|---|---|
| Save only at bed | Classic; clean day boundary | Phones kill tabs: a lost tab loses a day. Breaks "stopping is always safe" |
| **Bed is the day boundary + a resume save every 60 s and when the tab hides** | Never lose more than a minute; the day still ends cleanly | Two save kinds to test |
| Save anywhere manually | Player control | Clutter; forgetting loses work |

**Pick: bed ends the day and makes the full "day save"; a "resume point" is written every 60 real seconds and on
`visibilitychange`/`pagehide`** (T: `save.resumeEverySec`). Loading a resume point drops you where you stood, same
clock. Cloud saves use `shared/rgs-cloudsave.js` with the full conflict kit (game-standards §3): `describe()` returns
`Spring 14, Year 1 · 12,450 coins · Farm Level 4 · 6 h 12 m played`.

Going to bed:
- Any time after 18:00 (before that, the bed asks "Nap until 18:00?" — a nap passes time, restores 20 energy).
- Bed before midnight: energy refills to max.
- Bed after midnight: refill = max − 10 per half hour past 00:00 (01:30 → max − 30). T: `energy.lateBedPenaltyPerHalfHour`.
- **Passing out at 02:00**: you wake at home at 07:00 (not 06:00) with energy at 60% of max. A neighbour's note in the
  journal ("Found you snoozing by the fence — walked you home"). **No money taken, nothing lost** (T:
  `day.passOutEnergyPct`, `day.passOutWakeHour`). Why: the owner wants gentle; losing one hour of morning is the cost.

### 1.4 Overnight, in order

The server (or the solo tab) runs these in this exact order; each step is a pure function of the save + day seed so
co-op clients agree:

1. **Lock** inputs, fade to the bed scene.
2. **Shipping bin sale** — price every item in every bin at *today's* prices (§8.2), add coins, record lines for the
   summary. Glut counters update.
3. **Stall / contract leftovers** — unsold stall crates return to the farm's shed; contract deliveries logged.
4. **Crops** — for every planted tile: if it was watered today (or it rained / snowed), +1 growth day; update the
   quality tally (§2.4); ripe regrowers re-arm; season-change wilting (§2.6). Giant-crop roll (§2.7).
5. **Soil** — un-watered tiles lose "watered"; tilled tiles with nothing planted for 3 days in a row revert to grass
   (not in winter); soil health changes (§2.5).
6. **Trees and forest** — saplings and stumps advance; fruit trees add fruit; forest spawn spots refill (§5).
7. **Animals** — product rolls by contentment; feeding from the silo/hopper; births; growth (§6).
8. **Woodpile** — firewood seasoning advances; the house stove burns its night's wood if lit (§5.4).
9. **Weather** — tomorrow's weather becomes "today"; a new day 4 ahead is rolled; forecasts recomputed (§3).
10. **Prices** — every item's daily price index steps; the market report and newspaper are written (§8.3).
11. **Orders and contracts** — expired orders drop, new orders post (§8.4).
12. **Town projects** — deliveries counted; a finished project schedules its "opening" for the morning (§10).
13. **Skills and Farm Level** — XP from the day is applied; perks chosen are waiting in the summary; Farm Level gate
    checks (§9.3); tomorrow's one "new thing" picked from the intro queue.
14. **Mail** — letters, recipes, gifts, the weekly recap (Sundays).
15. **Save** — the day save.
16. **Summary** — the end-of-day screen (sales counting up line by line, what is ready tomorrow, tomorrow's weather,
    level-ups). One button: "Sleep". In co-op each player sees their own skill lines and the shared sales.
17. **Morning** — 06:00, sprinklers fire (watering animation as the screen fades in), the day's one intro (if any).

### 1.5 Energy

| Option | For | Against |
|---|---|---|
| None | Cozy, no friction | Time is the only limit; food and cooking have no reason to exist |
| Hard bar: at 0 you can't use tools | Planning pressure | Blocks a new player; feels punishing; the owner wants easy progression |
| **Soft bar: at 0 you can still do everything, but slowly** | Food matters, nothing is ever blocked | Needs the "tired" state to be readable |
| Hunger + energy | Deep | Two meters = clutter |

**Pick: a soft energy bar.** Max 100 (T: `energy.max`), +10 from Farming/Forestry/Ranching levels (§9.1, +2 per
5 levels in each of five skills = up to +20) and +20 from a warm house in winter (§5.4). Tools cost energy per action.
At 0 you are **Tired**: tool actions take 1.6× as long and walking is 85% speed (T: `energy.tiredActionTime`,
`energy.tiredWalk`). Never blocked. The bar only shows while it's changing or below 30% (fades out after 3 s) —
minimal HUD.

Energy costs (per action, before perks; one action may hit several tiles with an upgraded tool):

| Action | Basic tool | Sturdy | Master |
|---|---|---|---|
| Hoe (till) | 2 | 3 (3 tiles) | 4 (9 tiles) |
| Water | 1 | 2 (3 tiles) | 3 (9 tiles) |
| Scythe (harvest / cut grass) | 0 harvest by hand, 1 scythe | 1 | 2 |
| Axe swing | 3 | 3 | 3 (fewer swings) |
| Maul swing (split) | 2 | 2 | 2 (fewer swings) |
| Cast a line | 2 | 2 | 2 |
| Pet / brush / milk / shear | 0 / 1 / 1 / 1 | | |
| Forage pick | 0 | | |
| Driving, tractor work | 0 (the point of machines) | | |

Week-1 check: 30 tiles watered (30) + 10 tilled (20) + 3 trees (≈ 24 swings × 3 = 72) = 122 → you'd hit Tired by
afternoon only if you chop heavily. Watering + harvest + a little foraging = ~50 — a new player never notices the bar.

Refill: bed (above); food (§7.3, 15–120 each); sitting on a bench or by a lit stove: +1 per 10 game minutes; a hot
spring (Mountain Road project) +30 once a day.

### 1.6 What pauses the clock

| Situation | Solo | Co-op |
|---|---|---|
| ☰ menu, settings, journal, map, inventory, shop window | Pauses | Doesn't pause (others keep playing); **pauses only when every player is in a menu or dialog** |
| Talking to a person (portrait dialog) | Pauses | As above |
| Cut-scenes (festival openings, project openings) | Pauses | Pauses for everyone (all players are shown it) |
| End-of-day summary | Time is between days | Same |
| Fishing minigame, driving, cooking at the stove | Runs | Runs |
| Tab hidden | Pauses + resume save | Your character stands still; the farm keeps going if others are on |

---

## 2. Crops and soil

### 2.1 Decisions

| Decision | Options | Pick and why |
|---|---|---|
| Missed watering | crop dies · crop wilts after N days · **crop waits a day** | **Waits** (owner/genre "nothing-lost"); it costs quality a little (§2.4) |
| Season change | old crops die at once · **3-day grace then they go "spent"** · they keep growing slowly | **Grace**: ripe crops can be picked for 3 days into the new season; unripe ones turn into 1 *Compost* each when cleared (nothing lost) |
| Quality | none · 3 stars · **4 tiers from a care score** | 4 tiers read at a glance (a coloured ribbon on the icon) and give watering/soil/fertiliser a purpose |
| Soil | flat (tilled/watered only) · **soil health 0–100 + crop families** · full NPK chemistry | Health + families: starts invisible (fields begin at 60, fine), becomes a planning layer later (rotation, clover, compost from animals) |
| Regrow | none · **some crops regrow** | Regrowers are the mid-game money and reward trellis planning |
| Delights | giant crops · **giant crops + lucky doubles + heirloom seeds + county-fair ribbons** | Several small surprises, all from data |

### 2.2 Crop tables

Columns: **Seed** = cost of one seed from the General Store (one tile). **Days** = growth days to first harvest.
**Regrow** = days between later harvests (– = single harvest, tile is cleared). **Yield** = items per harvest.
**Sell** = base price of a Fair item (before the daily index). **Fam** = family for rotation (R roots, L leafy,
P legumes, F fruiting, G gourds, C grains, W flowers, B berries, A alliums, K perennials). **Unlock** = when the seed
appears (FL = Farm Level; project names from §10). **c/d** = coins per tile per day over one season at Fair, for
balancing only (not shown to players).

Trellis crops (peas, beans, grapes, snow peas, hops-like vines are not used) block walking — the row is a planning
puzzle. Giant = can form a giant crop (§2.7).

**Spring (28 days)**

| id | Name | Seasons | Seed | Days | Regrow | Yield | Sell | Fam | Unlock | c/d | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| radish | Radish | sp | 20 | 4 | – | 1 | 40 | R | start | 5.0 | 15 seeds in the welcome gift |
| spinach | Spinach | sp | 25 | 5 | – | 1 | 55 | L | start | 6.0 | |
| carrot | Carrot | sp, au | 30 | 6 | – | 1 | 70 | R | start | 6.7 | |
| potato | Potato | sp | 50 | 6 | – | 1 (+25% chance +1) | 80 | R | start | 8.3 | |
| tulip | Tulip | sp | 30 | 6 | – | 1 | 60 | W | start | 5.0 | bees love it (§6.6) |
| lettuce | Lettuce | sp | 40 | 7 | – | 1 | 95 | L | FL2 | 7.9 | |
| garlic | Garlic | wi, sp | 40 | 8 | – | 1 | 90 | A | FL2 | 6.3 | plant in late winter, carries into spring |
| peas | Sugar peas | sp | 60 | 9 | 3 | 1 | 35 | P | FL2 | 6.9 | trellis; +10 soil on harvest |
| onion | Onion | sp, su | 35 | 8 | – | 1 | 75 | A | FL3 | 5.0 | |
| cabbage | Cabbage | sp, au | 70 | 10 | – | 1 | 190 | L | FL3 | 12.0 | giant |
| strawberry | Strawberry | sp | 100 | 8 | 4 | 1 (+20% +1) | 80 | B | Spring festival stall; Community Garden | 15.0 | |
| rhubarb | Rhubarb | sp | 100 | 13 | – | 1 | 240 | K | Rail Stop seed seller | 10.8 | |
| asparagus | Asparagus | sp | 300 | 20 (first year) | 3 | 1 | 75 | K | FL6 | — | **perennial**: stays dormant outside spring, regrows each spring from day 1 |

**Summer (28 days)**

| id | Name | Seasons | Seed | Days | Regrow | Yield | Sell | Fam | Unlock | c/d | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tomato | Tomato | su | 50 | 11 | 4 | 1 | 60 | F | start of summer | 9.3 | |
| courgette | Courgette | su | 30 | 7 | 2 | 1 | 25 | G | start of summer | 9.0 | 2% chance of a "marrow" (sell 150) |
| pepper | Bell pepper | su | 40 | 8 | 3 | 1 | 40 | F | start of summer | 8.9 | |
| chilli | Hot chilli | su | 45 | 7 | 3 | 1 | 35 | F | FL4 | 8.7 | |
| cucumber | Cucumber | su | 40 | 9 | 3 | 1 | 45 | G | start of summer | 10.2 | trellis |
| beans | Runner beans | su | 60 | 10 | 3 | 1 | 40 | P | FL4 | 8.1 | trellis; +10 soil |
| wheat | Wheat | su, au | 10 | 4 | – | 1 | 25 | C | start of summer | 3.8 | flour for cooking; feeds chickens; straw bedding |
| sunflower | Sunflower | su, au | 40 | 8 | – | 1 + 1 seed | 90 | W | start of summer | 6.3 | bees; seed heads feed chickens |
| melon | Melon | su | 80 | 12 | – | 1 | 250 | G | FL5 | 14.2 | giant |
| sweetcorn | Sweetcorn | su, au | 150 | 14 | 4 | 1 | 55 | C | FL5 | 8.3 (two seasons) | |
| blueberry | Blueberries | su | 80 | 13 | 4 | 3 | 50 | B | FL6 | 19.3 | |
| redcabbage | Red cabbage | su | 100 | 9 | – | 1 | 260 | L | Market Hall | 17.8 | |

**Autumn (28 days)**

| id | Name | Seasons | Seed | Days | Regrow | Yield | Sell | Fam | Unlock | c/d | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| beetroot | Beetroot | au | 20 | 6 | – | 1 | 60 | R | start of autumn | 6.7 | |
| chard | Rainbow chard | au | 50 | 4 | – | 1 | 85 | L | start of autumn | 8.8 | |
| kale | Kale | au, wi | 70 | 6 | – | 1 | 110 | L | start of autumn | 6.7 | |
| leek | Leek | au, wi | 50 | 8 | – | 1 | 110 | A | start of autumn | 7.5 | |
| squash | Winter squash | au | 60 | 10 | – | 1 | 150 | G | start of autumn | 9.0 | keeps: sells +10% in winter |
| aubergine | Aubergine | au | 20 | 5 | 5 | 1 | 60 | F | FL7 | 10.4 | |
| sweetpotato | Sweet potato | au | 60 | 10 | – | 1 | 160 | R | FL7 | 10.0 | |
| pumpkin | Pumpkin | au | 100 | 13 | – | 1 | 320 | G | FL7 | 16.9 | giant; carving festival |
| artichoke | Artichoke | au | 30 | 8 | – | 1 | 160 | K | FL8 | 16.3 | |
| grape | Grapes | au | 60 | 10 | 3 | 1 | 80 | B | FL8 | 18.5 | trellis |
| cranberry | Cranberries | au | 240 | 7 | 5 | 2 | 75 | B | Ferry Landing | 18.9 | |
| (carrot, cabbage, sweetcorn, sunflower, wheat carry on) | | | | | | | | | | | |

**Winter (28 days)** — outdoor winter crops only grow in winter; snow days count as watered (§2.6).

| id | Name | Seasons | Seed | Days | Regrow | Yield | Sell | Fam | Unlock | c/d | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| parsnip | Parsnip | wi | 30 | 7 | – | 1 | 80 | R | start of winter | 7.1 | sweeter after frost: +5 quality points |
| swede | Swede | wi | 25 | 6 | – | 1 | 65 | R | start of winter | 6.7 | |
| winterlettuce | Winter lettuce | wi | 35 | 6 | – | 1 | 80 | L | start of winter | 7.5 | |
| savoy | Savoy cabbage | wi | 70 | 11 | – | 1 | 190 | L | start of winter | 10.9 | giant |
| sprouts | Sprouts | wi | 80 | 12 | 4 | 1 | 55 | L | start of winter | 7.2 | |
| snowpeas | Snow peas | wi | 50 | 8 | 3 | 1 | 35 | P | start of winter | 7.2 | trellis; +10 soil |
| snowrose | Snow rose | wi | 40 | 7 | – | 1 | 90 | W | start of winter | 7.1 | flower |
| forcedrhubarb | Forced rhubarb | wi | 150 | 10 | – | 1 | 300 | K | Rail Stop | 15.0 | must be under a cloche (bought, 50) |
| (garlic, kale, leek carry on) | | | | | | | | | | | |
| logmushroom | Log mushrooms | sp, au, wi | 100 spore pack | 7 | 4 | 2–4 | 45 | — | FL5 | — | placed on an oak, beech or maple **log** in shade (forestry tie, §5); a log lasts 6 harvests |

**Greenhouse** (Old Glasshouse project, §10): 12 × 10 = 120 tiles, every crop grows in any season, rain doesn't reach
it (sprinklers or hand), heatwave doesn't affect it; 6 tub spots for orange / lemon / olive trees. A second bay (+120)
is a later project.

**Orchard trees** (Tree Kit species ids, so the trees on screen are the same as the kit's). Bought as saplings at the
Garden Centre (Hillside, after the Old Bridge project). A sapling needs a clear 3 × 3. It grows young → mature in
**28 days** (any season, no watering), then gives **1 fruit per day in its season, up to 3 waiting** on the tree
(shake or pick). Fruit quality rises with the tree's age: year 1 Fair, year 2 Good, year 3 Fine, year 4+ Prize
(T: `orchard.qualityPerYear`). Storm wind knocks 1 extra fruit to the ground per tree (free).

| Tree Kit id | Fruit | Season | Sapling | Sell | Notes |
|---|---|---|---|---|---|
| cherry | Cherries | sp | 1,800 | 80 | blossom in spring (kit's spring look) |
| plum | Plums | su | 1,800 | 90 | |
| peach | Peaches | su | 2,400 | 140 | |
| orange | Oranges | su (any in greenhouse tub) | 2,500 | 120 | |
| apple | Apples | au | 2,000 | 100 | |
| pear | Pears | au | 2,000 | 110 | |
| olive | Olives | au (any in tub) | 2,200 | 70 | restaurants buy in crates |
| lemon | Lemons | greenhouse tub only | 2,500 | 110 | |
| berry_bush | Wild berries | su | 500 (hedge plant) | 25 × 2/day | also grows wild |
| maple | Maple syrup (tap, 500) | all; fast in late winter / early spring | — | 200 | 1 syrup per 7 days, every 4 days in wi 15–sp 14 |

### 2.3 Tool-on-tile and planting

- The **target tile is outlined** (soft white corners) in front of the player before any action — always, for every
  tool (genre "tool-on-tile"). With an upgraded tool the whole area is outlined.
- **Tap** = one action. **Hold** = keep working: the character steps forward one tile after each action along the
  direction it faces and stops at the row's end, at a crop that doesn't need this tool, or when you let go.
  Holding the stick sideways while holding the button changes lane. This is the "hold to work a row".
- **Context tool**: on phones there is ONE action button. It picks the tool from the tile: grass → hoe; tilled
  empty → seeds (the selected seed); planted dry → can; ripe → hand-harvest; tree → axe; log at block → maul; water
  edge → rod (hold to cast). A small icon on the button shows which. The hotbar (swipe on phone, 1–8 / bumpers) lets
  you force a tool; forcing sticks until you change tile type.
- Upgraded tools always use their full area; the tool wheel has one switch per tool, **Narrow** (1 tile), remembered.
- **Seeds plant with no energy**; a seed pack plants along a row on hold like any tool.
- Harvest pops the item up into the bag with a soft sound (genre "harvest-pop"). Ripe crops sway a little and show
  their final model (genre "field-shows-work"); watered soil goes dark at once.
- **Bag**: 24 slots (36 after the Backpack from the General Store, 3,000 coins; 48 after the Big Backpack, 9,000),
  stacks of 99. Full bag → items go straight into a crate if you are carrying one, else the harvest waits on the plant.

### 2.4 Quality

Four tiers, shown as a coloured ribbon on the item icon and a word in its card:

| Tier | Word | Price × | Score |
|---|---|---|---|
| 0 | Fair | 1.00 | < 45 |
| 1 | Good | 1.25 | 45–64 |
| 2 | Fine | 1.50 | 65–84 |
| 3 | Prize | 2.00 | ≥ 85 |

Quality score at harvest:

```
score = 40 × wateredShare            // growth days ÷ days since planting (a waiting day lowers it)
      + 25 × soil / 100             // soil health of the tile at planting (§2.5)
      + fertiliser                  // 0 none · 10 Compost · 20 Rich compost · 30 Prize feed
      + 1.5 × farmingLevel          // 0–15
      + weather                     // heatwave: +2 per watered heat day (fruiting/gourds only, cap +6); −3 per thirsty heat day
      + bees                        // +5 if a hive is within 12 m and the crop flowered (W, F, G, B families)
      + random(−8 … +8)             // seeded per tile per harvest
```

New player check: all days watered (40) + soil 60 (15) + nothing (0) + L1 (1.5) = 56.5 ± 8 → mostly Good, some Fine,
a few Fair. A careful mid-game player: 40 + 22 + 20 + 9 = 91 → Prize most of the time. Regrow harvests re-roll with
the same formula; wateredShare counts from the previous harvest.

Fertiliser (one per tile, until the tile is cleared):

| id | Name | Effect | Source |
|---|---|---|---|
| compost | Compost | +10 quality, +10 soil | cleared unripe crops; manure from cows/pigs/horses (1 per 2 animals per day, in the barn's manure bin); General Store 15 |
| richcompost | Rich compost | +20 quality, +15 soil | Barn manure bin after the Big Barn; Garden Centre 60 |
| prizefeed | Prize feed | +30 quality, +5 soil | Garden Centre 150 (FL8); county fair prize |
| growfeed | Grow feed | growth −10% (round down, min 1 day off for crops ≥ 7 days) | General Store 40 (FL4) |
| fastgrow | Quick grow | growth −25% | Garden Centre 120 (FL8) |
| mulch | Straw mulch | tile stays watered on the next day too (not in heatwave) | from wheat (1 straw per wheat) or 20 |

A tile takes one quality fertiliser and one growth/mulch item (two slots). No mixing machines — these are bought or
come from animals.

### 2.5 Soil

Tile states: **grass → tilled (dry) → tilled (watered) → planted (dry/watered) → ripe → (cleared → tilled)**.
Plus overlays: fertiliser slots, mulch, snow, puddles (rain, cosmetic), frost (winter mornings, cosmetic).

Soil health 0–100 per tile (T: `soil.start` = 60 on the inherited field, 70 on new ground):
- Harvest of a single-harvest crop: −8 (roots −10, leafy −6). Each regrow harvest: −2.
- Legumes (P): **+10** on each harvest instead.
- Same family as the last crop on this tile: extra −5. Different family: +5 (rotation).
- Fallow (tilled, nothing planted, or grass): +2 per day.
- Compost +10, Rich compost +15, Prize feed +5.
- **Clover** (cover crop, seed 10, any season but winter, 7 days, can't be sold): till it in → +35.
- Hidden at first; at FL4 the hoe's tile card shows a "soil" word (Tired / Fair / Rich / Very rich) — never a raw
  number on the field. The journal's Farm page has a soil map view (FL6).

### 2.6 What weather does to crops

Never kills anything. What it DOES:

| Weather | Effect on outdoor crops |
|---|---|
| Rain, Storm | Every outdoor tile counts as watered for the day (set at 06:00, so the morning shows dark soil) |
| Snow (winter) | Counts as watered for winter crops; tilled tiles keep their tilling all winter |
| Heatwave | A tile watered once is "thirsty" by 14:00 (soil lightens). Thirsty at bedtime → growth still counts, quality −3 for that day. Watered again after 14:00, or under a drip line / with mulch → not thirsty, and fruiting / gourd crops get +2 quality (sweeter). Sprinklers count once (they fire at 06:00) |
| Drought (a spell of 5–8 dry days in summer) | No rain at all; tilled tiles with nothing planted revert to grass after 1 day instead of 3; forage −30%; the farm pond shrinks (fish there −1 kind). Crops behave as normal (you water them) |
| Wind | No crop effect. Fruit trees drop +1 fruit (free). Bees stay in. Seeds sown by hand on a windy day: no effect (no punishment) |
| Fog | No crop effect |
| Storm lightning | Never hits crops (§3.4) |
| Season change | Crops out of season stop growing; 3-day grace to pick ripe ones; then "spent" (brown); clearing a spent crop gives 1 Compost. Multi-season crops (`seasons` list) carry on. Perennials go dormant |
| Frost mornings (winter, early spring days 1–5, late autumn days 24–28) | Cosmetic sparkle; parsnip +5 quality if a frost morning happened while it grew |

### 2.7 Delights

- **Giant crops** (melon, cabbage, pumpkin, savoy): if a full 3 × 3 block of the same giant crop is ripe and every
  tile was watered every growth day, 1% chance per night (T: `crops.giantChance`, ×3 with the Giant grower perk) to
  merge into one giant. Chop it with the axe: 15–21 items of Good or better, and a "Giant [crop]" trophy entry for
  the county fair (§10, Fairground).
- **Lucky double**: 3% of single harvests give 2 (shown with a little sparkle; Big harvest perk +10%).
- **Heirloom seeds**: 0.5% of harvests drop a seed of an *heirloom* variety of the same crop (sells × 1.3 at the same
  quality, different look — a striped tomato, a purple carrot). Each crop has one heirloom in data. The journal's
  "Seed box" shows which you've found (12 + 12 + 11 + 9 = 44 to collect).
- **Volunteer**: a tile of a crop you grew last season may sprout by itself in the same season next year (1% per
  tile at season start) — free plant.
- **First of the season**: the first harvest of each crop each year gets a small cheer + an entry in the journal.

### 2.8 Data shape (`data/crops.json`)

```json
{
  "tomato": {
    "name": "Tomato", "family": "F", "seasons": ["su"],
    "seed": { "id": "tomato_seed", "price": 50, "shop": "general", "unlock": { "season": "su" } },
    "days": 11, "regrow": 4, "yield": [1, 1], "extraChance": 0,
    "sell": 60, "giant": false, "trellis": false, "perennial": false,
    "soil": { "harvest": -6, "regrow": -2 },
    "heirloom": { "id": "tomato_striped", "name": "Striped tomato", "sellMul": 1.3 },
    "xp": 4,
    "model": { "stages": 5, "kit": "cropkit", "art": "tomato" }
  }
}
```
`xp` = round(sell / 15), min 1 (Farming XP per item harvested). Stage count drives the per-morning visual stage
(stage = floor(growthDay / days × (stages − 1))).

---

## 3. Weather and forecast rules

The look is the weather kit's job. This section is the rules only.

### 3.1 How weather is generated

| Option | For | Against |
|---|---|---|
| Roll each morning | Simple | Forecasts are lies or perfect, nothing in between |
| **Roll 4 days ahead; forecasts show the stored day with a chance of a "near miss" in the display** | Same for every co-op client (seeded), forecast accuracy is one number, the actual day never changes after it's rolled | Need "near" tables |
| Weekly patterns | Realistic spells | Hard to tune |

**Pick: roll 4 days ahead with persistence and spells.** Each night day+4 is rolled from the season table, with a 35%
chance to repeat day+3's kind (T: `weather.persist`), except that a **spell** in progress (drought, heatwave, snowy
week) forces its kind.

Base chances per day (when no spell runs):

| Kind | Spring | Summer | Autumn | Winter |
|---|---|---|---|---|
| Sun | 35% | 45% | 25% | 20% |
| Cloud | 20% | 15% | 20% | 20% |
| Rain | 25% | 15% | 25% | 5% |
| Storm | 5% | 10% | 10% | 0% |
| Wind | 10% | 5% | 12% | 10% |
| Fog | 5% | 0% | 8% | 10% |
| Snow | 0% | 0% | 0% | 35% |
| Heatwave | 0% | 10% | 0% | 0% |

Spells (rolled once at season start, placed on random days with ≥ 3 days' notice):

| Spell | Season | Chance per season | Length | Forced kind |
|---|---|---|---|---|
| Drought | Summer | 35% | 5–8 days | Sun / Heatwave only, no rain at all |
| Heat spell | Summer | 70% (1 spell), 20% (a second) | 2–4 days | Heatwave |
| Snowy week | Winter | 60% | 4–7 days | Snow (Cloud allowed) |
| Wet week | Spring | 40% | 4–6 days | Rain / Storm / Cloud |

Fixed days: day 1 of spring year 1 is Sun; days 1–3 of the game never rain (so the first watering lesson happens);
festival days are never Storm (rolled again).

### 3.2 Forecasts

- **Evening TV (19:00–23:00)** and the **morning radio (06:00–09:00)**: tomorrow + a 3-day outlook (glyph + one
  line each: "Rain in the afternoon, clearing by evening"). Drought and heat spells are named ("A dry spell is
  coming"). The newspaper prints the week ahead on Monday (day+1 to day+4 detailed, the rest "settled / unsettled").
- **Today is always true**. Accuracy of what's *shown* for:

| Distance | Shown = actual | Near miss (shown a neighbour kind) | Wrong |
|---|---|---|---|
| Tomorrow | 90% | 9% | 1% |
| +2 days | 75% | 20% | 5% |
| +3 days | 60% | 30% | 10% |

Near neighbours: Rain↔Cloud, Rain↔Storm, Sun↔Cloud, Heatwave↔Sun, Wind↔Cloud, Fog↔Cloud, Snow↔Cloud.
T: `weather.accuracy1/2/3`. The Radio Tower project (§10) and the Fire Lookout project each add +5% to every row
(the forecaster gets better gear) — a player who funds them notices "the forecast's been spot on lately".
- A forecast that was wrong yesterday gets a one-line apology on the radio ("Well, that rain went north of us").

### 3.3 Weather on activities (gameplay only)

| Kind | Fishing | Foraging | Animals | Other |
|---|---|---|---|---|
| Sun | normal | normal | out = +8 contentment | — |
| Cloud | bites +5% | normal | out OK (+8) | — |
| Rain | bites +15%; rain-only fish | mushrooms +50%; rain-only forage (morels, watercress) | keep in (out = −5, no harm) | crops watered; outdoor market has 30% fewer shoppers |
| Storm | bites +25%; storm-only fish; ferry cancelled | windfall branches ×2 after | keep in (out = −10) | lightning (§3.4); market stalls closed (moved to Market Hall if built) |
| Wind | cast distance ±20% (with/against); bites −5% | windfall: 3–6 fallen branches (kindling, 3 firewood each) on the farm, more in forest | bees stay in | fruit trees drop +1 |
| Fog | bites +20%, rare-fish chance ×1.5, fog-only fish | mushrooms +50%, rare forage ×1.5; forage glints shorter (8 m) | out OK (+4) | world view distance shorter (art) |
| Snow | ice fishing on the Mountain Lake after 3 snow days in a row | winter roots, pine cones, holly | keep in (out = −5) | tractor snow plough jobs (§4.4); bicycle slower 0.8× |
| Heatwave | bites −20% 11:00–16:00, +20% 06:00–09:00 & 18:00–21:00 | −20% | needs water trough full (empty = −15) | crops: §2.6 |

### 3.4 Lightning

- On a Storm day, the farm gets 0–2 strikes (60% one, 15% two) between 12:00 and 22:00; the forest areas get their
  own strikes (not tracked unless loaded).
- Targets: the tallest tree in a random 24 × 24 m cell of the farm; never a crop, animal, building, vehicle or
  person. Fruit trees within 10 m of a **Lightning rod** (Hardware, 800, placed like furniture) are never chosen.
- A struck tree splits: it becomes a **fallen** tree (Tree Kit state `fallen`) + a **broken stump**, gives
  2 **Storm-split logs** (dry, already seasoned when split: firewood with the "Seasoned" tag at once) and, 3 days later,
  a ring of 3–5 mushrooms around the stump. A struck fruit tree drops all its waiting fruit and loses that season's
  remaining fruit (it does not die; it regrows a full crown next season). Rods exist so this is the player's choice.
- A strike within 20 m shakes the camera a little and a flash; a message only if it hit the farm ("Lightning split
  the old pine by the pond").

### 3.5 Data shape (`data/weather.json`)

```json
{
  "kinds": ["sun","cloud","rain","storm","wind","fog","snow","heatwave"],
  "chances": { "sp": { "sun":0.35,"cloud":0.20,"rain":0.25,"storm":0.05,"wind":0.10,"fog":0.05 } },
  "persist": 0.35,
  "spells": [ { "id":"drought","season":"su","chance":0.35,"len":[5,8],"kinds":["sun","heatwave"] } ],
  "near": { "rain":["cloud","storm"], "sun":["cloud","heatwave"] },
  "accuracy": [ [0.90,0.09,0.01], [0.75,0.20,0.05], [0.60,0.30,0.10] ],
  "fixed": [ { "year":1,"season":"sp","day":1,"kind":"sun" } ]
}
```

---

## 4. Tools, equipment and vehicles

### 4.1 Decisions

| Decision | Options | Pick and why |
|---|---|---|
| Tool tiers | 5 tiers (copper…) · **3 tiers (Basic, Sturdy, Master)** · none | 3 = "meaningful and few": each step changes how you work (area or one-hit), not +5% |
| Upgrade cost | metals (needs mining — banned) · **coins + a night at the Hardware** · skill level | Coins + overnight; Master also needs the matching skill at level 5 (keeps it a reward) |
| Sprinklers | crafted (banned) · **bought, 4 kinds** | Bought from the Hardware |
| Vehicle upkeep | fuel (owner: no) · wear + repairs · **no upkeep at all; optional wash for looks** | The owner rejected fuel; repairs are the same chore with another name. Vehicles cost once and then simply work. Mud on the body after rain; a hose by the garage washes it (looks only) |
| Vehicle purpose | all the same with skins · **each one has a job** | A vehicle is a capability (cargo, off-road, bulk, field work), not a speed upgrade |

### 4.2 Hand tools

Upgrades at the **Hardware** (town, open 9–17, closed Sunday): hand the tool over, get it back the next morning
(you keep a loaner Basic in the meantime, so nothing is blocked).

| Tool | Basic (start) | Sturdy (2,000; FL3) | Master (10,000; FL7 + skill 5) |
|---|---|---|---|
| Hoe | 1 tile | 1 × 3 line ahead | 3 × 3 |
| Watering can | 1 tile, holds 30 | 1 × 3, holds 60 | 3 × 3, holds 120 |
| Axe | mature tree 8 swings; small stumps only | 5 swings; any stump but ancient | 3 swings; ancient trees and big stumps; splits giant crops in 1 |
| Scythe | 1 tile harvest / grass | 3-tile arc | 3 × 3; cutting grass gives hay at 100% (Basic 50%, Sturdy 75%) |
| Fishing rod | bobber only | tension bar +25%, bait slot | tension +50%, bait + lure slots, casts 30% farther (sea and lake far spots) |
| Splitting maul | 4 swings a log | 2 swings; hold to split a stack (auto-feeds logs from the pile beside the block) | 1 swing |
| Ranch kit (pail, brush, shears) | one tier; comes with the first coop/barn | — | — |
| Seed bag | — | Seed bag (General Store 1,500, FL4): holds 4 seed kinds, plants 1 × 3 on hold | — |

Skill gates for Master: hoe/can/scythe → Farming 5; axe/maul → Forestry 5; rod → Fishing 5.
Refill the can at any water: the well (farm), pond, river, the hand pump in the greenhouse.

### 4.3 Sprinklers (Hardware, placed on a tile, water at 06:00 every day)

| id | Name | Waters | Price | Unlock |
|---|---|---|---|---|
| sprinkler | Sprinkler | 4 tiles (+ shape) | 500 | FL3 |
| ringsprinkler | Ring sprinkler | 8 tiles (3 × 3 ring) | 1,800 | FL5 |
| bigsprinkler | Big sprinkler | 24 tiles (5 × 5 ring) | 6,000 | FL8 |
| dripline | Drip line | a straight row of 10 tiles; counts as watered twice (no heatwave thirst) | 2,500 | FL9 |

Sprinklers can be picked up and moved freely (no loss). Snow day: they don't run (crops are watered anyway).

### 4.4 Tractor and attachments

Tractor: **25,000** at **Valley Machinery** (opens after the Mill Road project; buy from FL6). One seat. It is slow on
roads (5 m/s) and does field work at 1 tile-row per 0.5 s with **no energy cost**. One attachment on the back at a
time, swapped at the machine shed (or anywhere by walking up to the attachment and pressing the action button).

| Attachment | Price | What it does | Unlock |
|---|---|---|---|
| Tiller | 6,000 | tills a 3-wide strip as you drive; also turns spent crops and clover into the soil (compost effect) | FL6 |
| Wide tiller | +8,000 | 5-wide | FL9 |
| Seeder | 8,000 | plants a 3-wide strip from the seed hopper (holds 3 seed kinds, 300 seeds); can spread compost on the same pass | FL6 |
| Waterer | 9,000 | waters a 3-wide strip; tank waters 150 tiles, refills at the pond / well in 3 s | FL7 |
| Harvester | 15,000 | harvests a 3-wide strip of ripe crops (regrowers stay); hopper holds 200 items; empties into a hitched trailer or the shipping bin | FL8 |
| Mower | 5,000 | cuts grass 3-wide into hay (to the silo, 100%) | FL7 |
| Trailer | 4,000 | 12 crates or 8 logs; hitches to tractor, pickup or jeep | FL5 |
| Log grapple | 7,000 | picks up logs / stumps / fallen trees in one press, loads the trailer; removes any stump | FL7 + Forestry 4 |
| Snow plough | 3,000 | winter: clears farm paths; the town pays 300 a day for clearing the main roads before 10:00 on a snow day (an order on the board) | FL9 |

### 4.5 Vehicles

All arcade driving, **no fuel, no wear, no crash damage** (owner). Cargo is in **crates** (a crate holds 24 items of
one kind and quality; 36 with the Crate packer perk). Players can carry 1 crate in their arms (walk 70% speed).

| Vehicle | Price | Seats | Crates | Off-road | Top speed | What it is FOR | Unlock |
|---|---|---|---|---|---|---|---|
| Bicycle | gift, day 3 | 1 | 1 (basket) | farm tracks | 7 m/s | getting to town in the first days | day 3 |
| Old hatchback (grandparent's car) | fix for 800 at the town garage | 4 | 4 | no | 16 m/s | everyday trips, carrying friends | day 6 |
| Pickup truck | 12,000 | 2 | 8 (+12 trailer) | light (farm, forest roads) | 15 m/s | **the market truck**: stall days, restaurant drops | FL4 |
| Jeep | 9,000 | 4 | 3 (+12 trailer) | yes (forest trails, Mountain Road, beach) | 14 m/s | reaching the far forest, the mountain lake, the coast, foraging trips with friends | FL5 + Mountain Road project for the mountain |
| Horse | 5,000 + stable | 1 | 2 (saddlebags) | everywhere incl. narrow trails | 9 m/s (gallop) | trails no car fits on; the joy of it | Stable, FL7 |
| Box truck | 30,000 | 2 | 30 | no | 13 m/s | **bulk**: the City Depot at the Rail Stop and restaurant bulk contracts (they only accept a box-truck delivery) | FL9 + Rail Stop project |
| Tractor | 25,000 | 1 | trailer only | yes | 5 m/s | field work (§4.4) | FL6 |

Garage: 2 bays from the start (car + one), **Garage extension** 6,000 → 4 bays, a machine shed (tractor + 4
attachments) comes free with the tractor. Vehicles left anywhere on the farm stay there; anything left off the farm
is towed home overnight (free, a line in the journal).

Driving rules that make vehicles matter: shops and the market are 600–900 m from the farm (walk ~2.5 game hours, bike
~50 game min, car ~20 game min). Crate count limits what one market trip can sell (§8.3).

### 4.6 Data shape (`data/tools.json`, `data/vehicles.json`)

```json
{ "hoe": { "tiers": [
  { "id":"basic","area":[1,1],"energy":2 },
  { "id":"sturdy","area":[1,3],"energy":3,"price":2000,"unlock":{"farmLevel":3} },
  { "id":"master","area":[3,3],"energy":4,"price":10000,"unlock":{"farmLevel":7,"skill":["farming",5]} } ] } }
```
```json
{ "pickup": { "name":"Pickup truck","price":12000,"seats":2,"crates":8,"offroad":"light","speed":15,
  "hitch":true,"unlock":{"farmLevel":4},"model":{"kit":"vehiclekit","art":"pickup"} } }
```

---

## 5. Forestry

### 5.1 Decisions

| Decision | Options | Pick and why |
|---|---|---|
| Trees on the farm | one-time clearing · **a renewable resource with stumps, regrowth, replanting** | owner: "trees as a resource"; renewable means it stays a job all year |
| Firewood | logs sell directly · **logs → split → stack → season** | the splitting step is the owner's ask; seasoning gives the woodpile a reason to exist and a "plan ahead for winter" goal |
| Wild forest | infinite · **spawn spots that refill on a timer** | a forest that looks tended; no clear-cut wasteland |
| Heating | required (cold = penalty) · **optional bonus** | "nothing lost": a warm house is a treat, a cold one costs nothing |

### 5.2 Trees as a resource

- **Where**: the farm's woodlot (east edge, ~60 trees), the Mill Road forest (after project 1), the Far Woods
  (jeep/horse), the mountain slopes (Mountain Road). Forest plantings follow the Tree Kit biome plans
  (`planBiome`), so species mixes look right.
- **States** (Tree Kit `STATES`): sapling → young → mature → (ancient, special trees only). Chopping a mature tree
  leaves a **stump**; a fallen tree (storm / old age) can be cut into logs where it lies.
- **Chopping**: swings per §4.2 (young trees take half and give half). The tree falls away from the player (art);
  logs drop at the fallen trunk; 50% chance of 1 tree seed (acorn, cone, keys…; 100% with the Seedkeeper perk).
- **Stumps**: axe or log grapple. Removing a stump gives 1 log of the species and clears the tile. On a **forest
  spawn spot**, a sapling appears 14 days after the stump is gone (T: `forest.respawnDays`). On the farm, nothing
  regrows unless you plant.
- **Replanting**: plant a tree seed (any season but winter) → sapling in 7 days → young after 10 → mature after
  18 more (conifers 14; oaks 28; ancient never from seed). Bought saplings from the Garden Centre skip the seed stage.

Species values (Tree Kit ids):

| Tree Kit id | Logs (mature) | Wood | Firewood value (green / seasoned) | Regrow from sapling | Notes |
|---|---|---|---|---|---|
| oak | 6 | hardwood | 15 / 25 | 28 + 10 days | the best firewood; mushroom logs |
| ancient_oak, elder_oak | 14 | hardwood | 15 / 25 | never (protected landmark on the farm: "the old oak"; can't be cut — it's a friend's favourite) | one in town is a festival tree |
| beech | 5 | hardwood | 14 / 24 | 24 + 10 | mushroom logs; nuts forage in autumn |
| maple, autumn_maple | 5 | hardwood | 13 / 22 | 24 + 10 | syrup tap (§2.2) |
| birch, silver_birch | 3 | light | 9 / 18 | 14 + 10 | bark = **kindling** bundle (sells 40, lights the stove at 50% wood that night) |
| aspen, poplar | 3 | light | 8 / 15 | 14 + 10 | fast |
| willow | 4 | light | 8 / 15 | 18 + 10 | by water only |
| pine, fir, spruce, larch | 4–5 | softwood | 8 / 14 | 14 + 10 | cones forage; quick sell |
| cedar | 5 | softwood | 10 / 20 | 20 + 10 | sweet smell — restaurants pay for cedar smoking planks (order) |
| apple, pear, cherry, plum, peach (if cut) | 2 | **fruitwood** | 20 / 35 | — | prized by the restaurant smokers |
| dead_snag, dead_pine | 3 | dry | — / 18 (already seasoned) | — | free winter wood, found in the forest |
| sapling, shrubs | 0 | — | — | — | clearing gives 1 fibre-less "brush" — no use; they just clear |

Logs sell raw at the **Sawmill** (after the Sawmill project): oak 60, beech 55, maple 55, cedar 50, birch 30,
softwood 30, fruitwood 70. Shipping bin pays 70% of that for logs.

### 5.3 Splitting and the woodpile

- **Chopping block** (comes with the farm) by the **woodpile** (a lean-to that holds 400 pieces; second lean-to 2,000
  coins holds 400 more). Drop logs beside the block (carry 4 logs in arms, or the trailer).
- **Split**: maul swings per §4.2. 1 log → **4 firewood pieces** (oak, beech: 5). Pieces stack onto the woodpile by
  themselves (you see the stack grow — the art shows fill level in 10 steps).
- **Seasoning**: pieces split today are **green**; after 7 days in the woodpile they are **seasoned**
  (T: `forest.seasonDays`; Seasoner perk 4). The pile tracks batches (`{ species, count, splitDay }`), shown as two
  numbers in its card: "Seasoned 120 · Drying 48 (ready Thursday)".
- **Bundles**: firewood is sold in bundles of 10 pieces (the pile makes bundles when you take them). Bundle price =
  10 × piece value × daily index; seasoned bundles sell +40% in autumn and +80% in winter (T: `forest.winterMul`),
  green bundles never get the bonus. Buyers: general store (always), the orders board (neighbours, autumn/winter,
  3–6 bundles, pays +50%), the bakery and restaurants (fruitwood / oak, contracts), the City Depot (bulk).

### 5.4 Heating the house in winter

- The house has a **stove** (the Cottage tier, §8.6, upgrades it to a fireplace that looks nicer; same rules).
- Light it in the evening (action on the stove): it pulls **6 seasoned pieces** (or 10 green) from the woodpile for
  the night (T: `heat.seasonedPerNight`, `heat.greenPerNight`). A kindling bundle halves that.
- A warm night gives **Warm start** next morning: max energy +20 for the day, and the first meal of the day gives
  +50% energy. The house has a warm glow at night (light from the windows, smoke from the chimney) — the art carries
  the reward.
- A cold night: nothing bad. The morning line in the journal just says "A chilly night".
- Barn and coop stoves (Big Barn / Big Coop upgrades): 4 pieces a night each, animals +4 contentment a winter day.
- A full winter warm every night ≈ 28 × 6 = 168 seasoned pieces ≈ 42 logs ≈ 7 oaks or 10 pines. That is the autumn
  forestry goal the journal suggests ("Fill the woodpile before the snow").

### 5.5 Data shape

```json
{ "oak": { "logs": 6, "wood": "hardwood", "firewood": { "pieces": 5, "green": 15, "seasoned": 25 },
  "regrow": { "seedToSapling": 7, "saplingToYoung": 10, "youngToMature": 28 },
  "seed": "acorn", "sawmill": 60, "mushroomLog": true, "tap": null } }
```

---

## 6. Animals

### 6.1 Decisions

| Decision | Options | Pick and why |
|---|---|---|
| Unlock time | day 1 · late spring · **summer day 1 (coop), summer week 3 (barn)** | The genre default I offered ("after the first season") and owner OK; spring stays about crops |
| Daily chores | feed + water + pet + brush + let out + collect each by hand · **feed & water automatic once you have the silo/trough; you pet, brush and collect** | Light but meaningful: the touches that matter emotionally stay manual |
| Roaming | pens only · free roam everywhere · **pens + a pasture they walk out to; ducks to the pond; chickens around the yard; the dog herds them in** | Owner: "pens, roaming"; looks alive, no lost animals |
| Death / sickness | yes · **no** | Never. A neglected animal is just less happy and gives less |
| Babies | buy only · **buy + optional births with a toggle** | A toggle per building ("Raise young"), so nobody gets surprise mouths |

### 6.2 Buildings (bought at the Ranch Supply, built overnight by the town builder)

| Building | Price | Spaces | Comes with | Upgrade |
|---|---|---|---|---|
| Coop | 4,000 | 4 | feed hopper, water dish, Ranch kit | Big coop 10,000 (8, coop stove, incubator), Deluxe coop 20,000 (12, auto-feed and auto-collect into a crate) |
| Barn | 6,000 | 4 | hay rack, trough, manure bin | Big barn 12,000 (8, barn stove, rich compost), Deluxe barn 25,000 (12, auto-feed, auto-water, milking stall collects into a crate) |
| Stable | 8,000 | 2 horses | tack | — |
| Silo | 1,500 | 240 hay | — | second silo |
| Bee hive | 1,000 each | 1 colony | — | — |
| Fence | 10 per 2 m piece; gate 60 | | | |
| Water trough (outside) | 300 | | auto-fills from the well with the Deluxe barn; else fill with the can | |

Pasture: any fenced area of grass connected to a building door. Each grass tile feeds one animal one day and
regrows in 3 days (2 in spring, 5 in autumn, none in winter).

### 6.3 Species

| id | Animal | Home | Buy | Adult in | Product | Every | Sell (Fair) | Big/Fine product | Unlock |
|---|---|---|---|---|---|---|---|---|---|
| chicken | Chicken | coop | 400 | 7 days | Egg | 1 day | 25 | Large egg 40 (contentment ≥ 70) | FL5, summer day 1 |
| duck | Duck | coop | 600 | 7 | Duck egg | 2 days | 50 | Feather 100 (5%) | FL5 |
| rabbit | Rabbit | big coop | 2,500 | 10 | Soft wool | 4 days | 250 | — | FL8 |
| cow | Cow | barn | 1,500 | 14 | Milk (pail) | 1 day | 60 | Large milk 90 | FL6, summer day 15 |
| goat | Goat | barn | 2,000 | 12 | Goat milk | 2 days | 110 | Large 160 | FL6 |
| sheep | Sheep | barn | 3,000 | 14 | Wool (shears) | 3 days | 200 | — | FL7 |
| pig | Pig | big barn | 6,000 | 14 | Truffles (found when let out on a dry day) | 1 day | 180 × 1–3 | — | FL8 |
| horse | Horse | stable | 5,000 | — (bought grown) | a ride (§4.5) | — | — | — | FL7 |
| bees | Bee colony | hive | (in the hive price) | — | Honey | 4 days | 100 | flavour by nearest flowers within 12 m: tulip ×1.3, sunflower ×1.5, snow rose ×1.5, fruit blossom ×2 | FL5 |

Product quality: Fair < 40 contentment ≤ Good < 70 ≤ Fine < 90 ≤ Prize; Ranching perks shift it (§9.1).

Pets (owner: "browse many options"): a dog or cat comes from the animal shelter in town (free adoption, a browse
screen of many CC0 dog and cat looks + name). Mechanics: the dog brings the animals in at dusk (doors close at 20:00
by themselves once you have a dog — the "herder" job), digs up 1 forage item a day on the farm; the cat brings a small
gift (a feather, a found coin 10–50) and makes the house "cozy" (+5 energy at waking). A pet is petted once a day
(+friendship; no penalty if not). One dog and one cat max on a farm (T: `pets.maxEach`).

### 6.4 Care loop and contentment (0–100, start 50)

| Daily event | Change |
|---|---|
| Fed (hay in rack, grass outside, or hopper) | 0; not fed −20 |
| Water (dish / trough full) | 0; empty −10 (−15 in heatwave) |
| Petted (once a day) | +10 |
| Brushed (cow, goat, horse, sheep, pig) | +5 |
| Let out on a fair day (sun, cloud, fog, wind) | +8 |
| Left out in rain / snow / storm | −5 / −5 / −10 (no harm otherwise) |
| Warm barn/coop at night in winter | +4 |
| Dog lives on the farm | +2 |
| Product collected the same day | +2 (animals like being tended) |

Drift: contentment above 50 drifts down 3 a day if nothing happens. Chores at 8 animals early ≈ 2 real minutes
(walk in, pet each, collect). Automation (silo + hopper, Deluxe buildings, the dog) keeps it at ~2 minutes as the
herd grows to 24 — the scaling goal.

**Hay**: 1 per animal per day it doesn't graze (rain/snow/winter). From scything grass (Basic 50% chance per tile)
or the mower, into the silo. Ranch Supply sells hay at 50. A winter for 12 barn animals = 336 hay — the summer goal.

**Babies**: building toggle "Raise young". With ≥ 2 adults of a species, a free space and both ≥ 70 contentment,
3% chance a night (T: `animals.birthChance`; Breeder perk ×2). Eggs in the Big coop's incubator hatch in 5 days.
Babies follow their parent, grow to adult per the table.

**Selling animals**: allowed (Ranch Supply buys at 50% of price + 10 per contentment point above 50); a confirm
dialog in the game's own style (lessons rule 8) — no surprise.

### 6.5 Weather and animals

Covered in §3.3. Summary for the player: "Let them out on dry days; keep them in when it rains". The animals walk
back in by themselves when rain starts (no penalty for the rain that fell while they walked in).

### 6.6 Data shape (`data/animals.json`)

```json
{ "cow": { "name":"Cow","home":"barn","price":1500,"adultDays":14,"brush":true,
  "product": { "id":"milk","every":1,"sell":60,"big":{"id":"milk_large","sell":90,"min":70},"tool":"pail" },
  "grazes":true,"manure":0.5,"unlock":{"farmLevel":6,"date":{"season":"su","day":15}},
  "model":{"kit":"faunakit","art":"cow"} } }
```

---

## 7. Fishing, foraging and cooking

### 7.1 Fishing

**Spots**: Farm pond, River (town + Old Bridge east), Mill Pond (Mill Road), Mountain Lake (jeep, Mountain Road
project; ice fishing in winter after 3 snow days), Sea pier and beach (Ferry Landing project), Mountain stream
(horse / jeep).

**The catch minigame (one button, phone-first)** — options considered: a bar to keep a fish inside (hard on phones),
timing taps (dull), **a tension meter with one hold button** (picked: one thumb, readable).

1. **Cast**: hold the action button; a power arc fills (0–1 over 1.2 s, bounces); release → the bobber lands at
   distance = power × rod range (Basic 12 m, Sturdy 14 m, Master 18 m; wind ±20%). Farther = deeper water = rarer fish
   in that spot's table (each fish has a `zone`: near / mid / far).
2. **Wait**: 3–15 s (base, T: `fish.waitMin/Max`; bait −30%; weather and time mods §3.3). Small nibbles (bobber twitch,
   ignore them). The **bite**: bobber pulls under + a controller rumble / phone vibrate + a splash sound.
3. **Hook**: tap within 0.7 s (T: `fish.hookWindow`). Miss = the fish swims off; cast again. No penalty but time.
4. **Reel**: one tension bar appears (the only UI). Hold = reel in (line distance shrinks), tension rises; let go =
   tension falls, the fish pulls line back out. The fish makes **runs** (bursts that spike tension) by its
   difficulty. Tension in the red for 1 s → the line slips (fish escapes, nothing lost but the bait). Bring the line
   to 0 → caught.
   - Difficulty 1–100 per fish: run strength = difficulty / 100 × 0.6 tension, run frequency every 3.5 − 2.5 ×
     difficulty / 100 seconds, line length 10 + difficulty / 5 m.
   - Rod tension bar width: Basic 1.0, Sturdy 1.25, Master 1.5 (Steady hands perk +15%).
   - Keyboard: Space / E. Controller: A. Same single button.
5. Quality: from how little time you spent in the yellow zone (Fair → Prize) + Fishing level; Master caster perk +1.

Bait (General Store): Worms 5 (−30% wait), Lure: spinner 500 (rare ×1.3, reused), fly 800 (river only, difficulty
−15). Bait shop opens with the Old Bridge project; the General Store sells worms from day 3.

**Fish list** (season letters: sp su au wi; time windows in game hours; weather "any" unless noted):

| id | Fish | Where | Seasons | Time | Weather | Zone | Diff | Sell |
|---|---|---|---|---|---|---|---|---|
| perch | Perch | pond, lake | all | 06–20 | any | near | 15 | 40 |
| roach | Roach | river, pond | sp su au | 06–20 | any | near | 10 | 30 |
| bream | Bream | lake, mill pond | sp su | 06–14 | any | mid | 25 | 60 |
| carp | Carp | pond, mill pond | su au | any | any | mid | 35 | 80 |
| tench | Tench | pond | su | 18–02 | any | near | 30 | 75 |
| pike | Pike | river, lake | au wi | 06–18 | any | far | 60 | 180 |
| trout | Brown trout | stream, river | sp au | 06–12 | rain/cloud | mid | 45 | 120 |
| rainbowtrout | Speckled trout | stream | su | 06–10 | any | mid | 50 | 140 |
| grayling | Grayling | stream | au wi | 08–16 | fog | mid | 55 | 160 |
| eel | Eel | river, pond | su au | 20–02 | rain/storm | near | 55 | 150 |
| catfish | Catfish | river | su | 18–02 | storm | far | 70 | 260 |
| sunfish | Sunfish | pond | su | 10–18 | sun/heat | near | 10 | 35 |
| crayfish | Crayfish | river edge | sp su | 18–24 | any | near | 5 | 45 |
| salmon | River salmon | river | au | 06–18 | any | far | 65 | 220 |
| char | Lake char | mountain lake | wi sp | 06–12 | snow/fog | far | 60 | 200 |
| whitefish | Whitefish | mountain lake (ice) | wi | 08–16 | snow | mid | 40 | 130 |
| sturgeon | Old sturgeon | lake | su wi | 06–10 | fog | far | 85 | 600 |
| goldentench | Golden tench | farm pond | su | 20–24 | clear night, full moon | near | 75 | 800 |
| mackerel | Mackerel | pier | su au | 06–14 | any | mid | 30 | 70 |
| herring | Herring | pier | wi sp | 06–12 | any | near | 20 | 50 |
| seabass | Sea bass | beach, pier | su au | 18–24 | wind | far | 55 | 190 |
| flounder | Flounder | beach | sp su | 06–18 | any | near | 25 | 85 |
| cod | Cod | pier | au wi | any | any | far | 45 | 140 |
| crab | Shore crab | beach rocks | sp su au | any | any | near | 10 | 60 |
| squid | Squid | pier | wi | 18–02 | any | mid | 50 | 160 |
| tuna | Bluefin | pier far | su | 06–10 | sun | far | 90 | 900 |
| stormfish | Storm runner | river mouth | sp su au | any | storm | far | 80 | 500 |
| fogcarp | Ghost carp | mill pond | au | 20–02 | fog | mid | 70 | 450 |
| icepike | Ice pike | mountain lake (ice) | wi | 06–10 | snow | far | 85 | 650 |
| oldboot | An old boot / tin / driftwood | anywhere | all | any | any | near | 1 | 0 / 5 / firewood 1 | (junk 5%; driftwood is seasoned kindling — forestry tie) |

Fish journal: 29 real fish + "biggest" length per fish (each catch rolls a length; the biggest is kept); the river
festival judges length.

### 7.2 Foraging

Forage items appear at **spawn spots** fixed per area (seeded per day), refilled each morning: each area has a count
per day (meadow 6, forest 8, riverbank 5, beach 6, mountain 7). A small glint shows within 16 m (8 in fog; Keen eye
+30 m). Pick = 0 energy, Foraging XP 3. Quality from Foraging level (Botanist perk: always Fine+).

| Season | Meadow / farm edges | Forest | Riverbank | Beach | Mountain |
|---|---|---|---|---|---|
| Spring | Dandelion 25, Wild garlic 40, Spring onion 30 | Morels 120 (rain ×1.5), Fiddleheads 60, Elderflower 50 | Watercress 45, Marsh marigold 35 | Mussels 50, Seaweed 25 | Wild thyme 40, Alpine flowers 70 |
| Summer | Wild berries 25, Chamomile 35, Poppy 40 | Chanterelles 110, Wild strawberries 50 | Water mint 40, River pearls (rare) 400 | Clams 60, Sea glass 80 (rare), Samphire 45 | Bilberries 55, Wild rosemary 45 |
| Autumn | Blackberries 30, Rosehips 35, Hazelnuts 40 | Porcini 150, Beech nuts 35, Chestnuts 50, Pine cones (kindling) 5 | Wild apples 40 | Oysters 120, Driftwood (firewood) | Cloudberries 130, Mountain mushrooms 140 |
| Winter | Holly 40, Winter roots 50 | Pine cones 5, Winter oyster mushrooms 90, Snow-split branches (firewood) | Ice-rimmed reeds (decor only) 20 | Winter clams 70, Sea glass 80 | Snow truffle (rare) 500, Juniper berries 60 |

Rare finds (0.5% per pick): a dropped pocket watch, an old postcard — "lost things" that a townsperson recognises
(feeds the people designer's quests; flagged in data with `lostItem: true`).

### 7.3 Cooking

**Kitchen**: the house starts with a small stove (3 recipe slots of ingredients, i.e. up to 3 ingredients a
recipe). The Cottage house upgrade gives a full kitchen (up to 5 ingredients, 2 dishes at once). Cooking takes 10
game minutes (shown as the character at the stove — the clock runs). Campfires by fishing spots (light with
kindling) can cook 2-ingredient recipes.

**Recipe sources**: 4 known at start; the Wednesday TV cooking show (one recipe a week, in order); letters from
friends (heart levels — people designer); the Library + Cooking School project (a recipe book a week, 12 recipes);
the diner owner's thanks after contracts; the festival prize.

**Effect rule**: every dish restores energy; some add **one** buff for the rest of the day (a new dish replaces the
old buff). Energy and buffs are written as numbers + units on the dish card (lessons rule 3).

| id | Dish | Ingredients | Energy | Buff | Sell | Source |
|---|---|---|---|---|---|---|
| fried_egg | Fried egg | egg | 30 | — | 50 | start |
| salad | Garden salad | lettuce or spinach, any vegetable | 40 | — | 120 | start |
| baked_potato | Baked potato | potato | 35 | — | 110 | start |
| grilled_fish | Grilled fish | any fish | 40 | — | fish × 1.4 | start |
| veg_soup | Vegetable soup | 2 vegetables | 50 | Warm: +10% move speed in snow | 150 | TV w1 |
| omelette | Omelette | egg, milk, any vegetable | 60 | — | 200 | TV w2 |
| porridge | Porridge | wheat, milk | 45 | Steady: tool energy −10% | 120 | TV w3 |
| pancakes | Pancakes | wheat, egg, milk | 70 | — | 240 | TV w4 |
| mushroom_toast | Mushroom toast | wheat, any mushroom | 55 | Keen nose: forage +1 spot today | 220 | letter (forager) |
| fish_stew | Fish stew | fish, potato, onion | 80 | Steady hands: fishing tension +10% | 300 | letter (fisher) |
| tomato_soup | Tomato soup | tomato, onion | 55 | — | 180 | TV su |
| corn_chowder | Corn chowder | sweetcorn, milk, potato | 85 | Hard worker: +20 max energy | 320 | TV su |
| berry_tart | Berry tart | wheat, any berry, egg | 60 | Light step: +10% walk speed | 280 | Library |
| stuffed_pepper | Stuffed peppers | pepper, wheat, onion | 65 | — | 260 | TV su |
| chilli_pot | Chilli pot | chilli, beans, tomato | 90 | Warm: no tired slow-down for 2 h | 360 | Library |
| pumpkin_soup | Pumpkin soup | pumpkin, onion, milk | 90 | Warm | 420 | TV au |
| apple_pie | Apple pie | apple, wheat, egg | 80 | Light step | 380 | festival |
| roast_roots | Roast roots | 3 root vegetables | 75 | Steady | 300 | TV au |
| mushroom_risotto | Mushroom risotto | 2 mushrooms, onion, goat milk | 100 | Keen nose | 450 | Library |
| smoked_fish | Cedar-smoked fish | fish, cedar firewood | 70 | Angler: rare fish ×1.2 | fish × 2 | diner contract |
| honey_cake | Honey cake | honey, wheat, egg | 85 | Sweet: animals +5 contentment when petted | 420 | Library |
| maple_pancakes | Maple pancakes | maple syrup, wheat, egg, milk | 110 | Hard worker | 520 | Library |
| winter_stew | Winter stew | parsnip, swede, leek, milk | 120 | Warm + Hard worker | 520 | TV wi |
| truffle_pasta | Truffle pasta | truffle, wheat, egg | 100 | Lucky: +5 quality score on harvests today | 900 | Library |
| sea_platter | Seafood platter | 2 shellfish, 1 fish, lemon | 110 | Angler | 800 | Ferry cook |
| sprout_hash | Sprout hash | sprouts, potato, egg | 70 | Steady | 260 | TV wi |
| berry_jam_toast | Jam toast | wheat, any berry | 40 | — | 140 | TV sp |
| herb_omelette | Herb omelette | egg, 2 wild herbs | 65 | Keen nose | 260 | forager letter |
| scones | Scones | wheat, milk, egg | 60 | — | 220 | bakery owner |
| chestnut_roast | Roast chestnuts | chestnuts ×3 (campfire) | 35 | Warm | 120 | autumn festival |

(Data note: no cheese/butter/flour processing machines — owner said no crafting. "Wheat" stands for flour in recipes;
"milk" any milk.)

Cooking XP: first time a dish is cooked 15, then 3. Cooked food in the bin sells at the price above; the diner
contracts pay +50% for Fine+ dishes (dish quality = average ingredient quality, +1 tier with Cooking 8+).

---

## 8. Economy

### 8.1 Decisions

| Decision | Options | Pick and why |
|---|---|---|
| Base selling | shop counter only · **shipping bin paid overnight** + other buyers | Owner yes; the bin is the "always works" floor |
| Better prices | fixed markup · **daily-changing prices + better buyers you must drive to** | Owner: "driving to market for better prices, prices change" — vehicles matter because of crate capacity and distance |
| Price display | a big price list screen · **radio report (top movers), newspaper (full board), shop chalkboard; the journal remembers** | Minimal HUD; prices live in the world |
| Glut | none · **soft: selling lots of one crop in a week lowers its price a little** | Rewards variety, no hard cap |

### 8.2 Prices

Price of an item today = `base × qualityMul × index[item] × buyerMul × perkMul`, rounded to whole coins.

**Daily index** per item (and per crop family for unknown items): starts at 1.0; each night
`index = clamp(index + 0.35 × (target − index) + noise(±0.06), 0.75, 1.40)` where target = 1.0 + season demand
(e.g. squash +0.10 in winter, strawberries +0.15 during the spring festival week) (T: `econ.indexPull`,
`econ.indexNoise`, `econ.indexMin/Max`).

**Glut**: each item counts how many were sold this week (Mon–Sun, all buyers except the City Depot): price ×
`max(0.70, 1 − 0.01 × floor(count / 10))` — 100 sold = −10%; floor 70% (T: `econ.glutPer10`, `econ.glutFloor`).
Resets on Monday. Shown on the chalkboard: "Market is full of radishes this week."

**Buyers**:

| Buyer | Where / when | Pays (× base) | Limits | Needs |
|---|---|---|---|---|
| Shipping bin | farm, any time; paid overnight | 1.00 × index | none | — |
| General Store counter | town, 9–17 | 1.00 × index, paid now | sells only (no crates needed) | walking/any |
| Saturday market stall | town square, Sat 9–15 | 1.30 average (1.15–1.50 by variety + quality + crowd) | stall holds 4 crates (8 after Market Hall); shoppers buy ~30 items/hour (Regulars perk +30%) | FL3; crates → pickup makes it practical |
| Market Hall (daily stall) | after the project | 1.20 average | 8 crates | project |
| Diner and restaurants | town diner, harbour restaurant, inn | contracts: 1.50 for Fine+ | weekly contract lists (§8.4) | delivery by vehicle within a window |
| Orders board | town hall | 1.30–1.60 + friendship | 1–6 items, 3–7 days to deliver | — |
| City Depot (rail) | Rail Stop, Mon/Thu 8–12 | 1.15 flat, **no glut, no index** (weekly fixed price) | unlimited; box truck only | Rail Stop + box truck |
| Sawmill | Mill Road | logs §5.2 | — | project |
| Travelling buyer | arrives by rail every 2nd Friday | 2.0 × for 3 named items this visit | 10 of each | Rail Stop |

**Stall play** (the owner wants vehicles to matter and few buttons): drive crates to the square, press the action
button at your stall spot → the crates unpack onto the table (art). Shoppers (Crowd Kit townsfolk) come by; each
sale pops a small coin over the table. You can leave — the stall keeps selling till 15:00 while you shop, fish or
talk. Variety bonus: +3% per different item kind on the table (max +15%). Quality bonus: average tier × 5%. Rain:
30% fewer shoppers (unless in the Market Hall). Leftovers go home with you (or are delivered to the farm shed).

### 8.3 How prices are shown

- **Radio** (06:00–09:00 any radio, the car radio while driving): the market report — the 3 items up most and the
  2 down most today, read by the host in one line each in the dialog box ("Pumpkins are up — the city wants them for
  the fair").
- **Newspaper** (Mon/Thu; daily after the Print Shop): the full price board for every item you've ever sold, with
  arrows, plus the week's restaurant wishes and the weather week.
- **Chalkboard** outside the General Store: today's 5 featured prices and the glut line.
- **Item card** (tap any item in the bag): "Sells for 76 today at the bin (index ↑)" with the bin price only; the
  journal's Prices page keeps a 14-day sparkline per item you've sold.
- Nothing on the HUD.

### 8.4 Orders and contracts

- **Orders board** (town hall door): 3 orders at a time (4 with the Regulars perk). An order = a person, items,
  quality minimum (sometimes), reward coins (1.3–1.6× value) + friendship, a deadline 3–7 days. New ones post
  overnight when an order is done or expires. Deliver by putting the items in the board's drop box (or to the person).
- **Diner contracts** (after the Diner project): each Monday, the diner posts a weekly list of 3–5 lines
  (e.g. "20 Tomatoes, Good or better", "10 bundles of fruitwood", "6 Pancakes"). Deliver to the back door Mon–Sat
  by vehicle (the drop accepts crates). Pays 1.5× base for Fine+, 1.25× for Good, refuses Fair. A full week completed
  = a bonus 10% and +1 diner reputation (reputation 5 → bulk contracts that need the box truck).
- **Seasonal buyer events**: e.g. "The cannery in the city will take 200 tomatoes at 1.2× on Thursday" (Rail Stop).

### 8.5 Money sinks (year 1 total, if everything was bought)

| Group | Items | Coins |
|---|---|---|
| Seeds and fertiliser | ongoing | ~40,000 |
| Tool upgrades | 6 tools × Sturdy + 3 Master | ~42,000 |
| Sprinklers | 20 basic-equivalents mix | ~25,000 |
| Animals and buildings | coop, barn, silo, stable, 8 chickens, 4 cows, 2 goats, horse | ~35,000 |
| Vehicles | car fix, pickup, jeep, tractor, 3 attachments, trailer | ~80,000 |
| House | Cottage, kitchen, bedroom, garage extension | ~35,000 |
| Town projects | §10, year-1 ones | ~70,000 |
| Orchard | 6 saplings | ~12,000 |
| Clothing, furniture, pet things | | ~10,000+ |
| **Total** | | **~350,000** |

Year 1 income target ~180,000 (below) — so year 1 forces choices; year 2 buys the rest. That gap is deliberate.

### 8.6 House upgrades (Town Builder)

| Tier | Price | Gives | Unlock |
|---|---|---|---|
| Farmhouse (start) | — | bed, small stove (3-ingredient recipes), TV, radio, fridge 36 slots | — |
| Cottage | 10,000 | full kitchen (5 ingredients, 2 at once), fireplace, bigger fridge (72), guest beds for co-op (4) | FL4 |
| Farmhouse with porch | 25,000 | porch (sit for energy, watch the farm), a cellar (keeps squash/roots: +10% price in winter for stored roots), mudroom (boots off = no mud) | FL8 |
| Garage extension | 6,000 | 4 bays | FL5 |

### 8.7 Balance sheet (target, Fair–Good quality mix, a player who plays every day)

Start: **500 coins**, 15 radish seeds, 9 tilled tiles, house, bin, hoe / can / axe / scythe.

**Week 1 (days 1–7)**

| Day | Income | Spend | Notes |
|---|---|---|---|
| 1 | 0 | 0 | plant 15 radish (gift; 9 tiles + 6 tilled) |
| 2 | 120 forage + 60 wood | 300 seeds (spinach, potato, carrot ×~8) | |
| 3 | 150 forage/fish | 150 seeds | rod from the fisher |
| 4 | 100 | 200 seeds | first project shown |
| 5 | 600 (15 radish Good avg 50) | 300 seeds | first harvest |
| 6 | 300 | 800 (car fix) — optional | |
| 7 | 700 (spinach/carrot/potato) | 200 | |
| **Week 1** | **~2,000** | **~1,950** | ends ~550 coins + a bigger field (~40 tiles) and a car |

**Season 1 (spring)**: income ~18,000 (weeks 2–4 ≈ 3,500 / 5,000 / 7,500); spend: Sturdy can 2,000, 6 sprinklers
3,000, project 1 (500) + market (1,500), Cottage partial savings, seeds ~5,000. Ends ~2,500–4,000 coins, ~120 tiles,
FL5.

**Year 1 by season**

| Season | Income | Main sources | Farm Level at end |
|---|---|---|---|
| Spring | ~18,000 | crops (75%), forage, fish, first stall days | 5 |
| Summer | ~45,000 | regrowers, stall (pickup), first eggs/milk, orders | 7 |
| Autumn | ~75,000 | pumpkins/grapes/cranberries, tractor field, firewood bundles, diner contracts | 9 |
| Winter | ~40,000 | greenhouse (if built), winter crops, animals, firewood (×1.8), fishing, the depot | 10 |
| **Year 1** | **~180,000** | | **10** |

Income curve shape: roughly ×2.5 spring→summer, ×1.7 summer→autumn, winter dips (the rest season — firewood and
animals keep it meaningful). Year 2 target ~400,000 (orchard maturing, Prize quality, box truck).

Balance tests (node, `tests/economy.test.mjs`): a scripted "average player" bot plays 112 days with a fixed seed and
the balance sheet above must hold within ±25% per season; a "lazy player" (half watering) must still reach FL5 by
summer day 14; nothing a player can buy is unaffordable for more than one season after it unlocks.

---

## 9. Progression

### 9.1 Skills

| Option | For | Against |
|---|---|---|
| No skills, only gear | simple | the owner asked for skills with perks |
| **7 skills, levels 1–10, a pick-one-of-two perk at 3, 6 and 9, a small automatic gain every level** | the owner's ask; perks are few and readable | 42 perks to tune |
| Perk trees | deep | menu clutter |

**Pick: 7 skills — Farming, Forestry, Ranching, Fishing, Foraging, Cooking, Trade.** *Trade* replaces "Driving /
Mechanics": with no fuel and no repairs, a driving skill has nothing to improve; Trade improves what driving is *for*
(crates, stalls, contracts). Skills are per player in co-op.

XP to reach each level (cumulative): L2 100 · L3 250 · L4 450 · L5 700 · L6 1,000 · L7 1,400 · L8 1,900 · L9 2,500 ·
L10 3,200 (T: `skills.curve`). Year-1 target: main skill (usually Farming) L8–9, others L4–7.

XP sources: Farming = crop `xp` per item harvested (round(sell/15)); Forestry = 6 per mature tree, 2 per stump,
1 per log split; Ranching = 2 per pet, 1 per brush, 2 per product; Fishing = 3 + difficulty/5 per fish; Foraging = 3
per pick; Cooking = 15 first time, 3 after; Trade = 2 per 100 coins sold through stall / orders / contracts / depot
(never the bin).

Automatic per-level gains (small, always on):

| Skill | Per level | Every 5 levels |
|---|---|---|
| Farming | +1.5 quality score | +2 max energy |
| Forestry | axe/maul energy −2% | +2 max energy |
| Ranching | +1 contentment a day per animal for petting | +2 max energy |
| Fishing | reel speed +2% | — |
| Foraging | glint range +1 m | +2 max energy |
| Cooking | dish energy +2% | +2 max energy |
| Trade | stall price +0.5% | — |

Perks (a card at the end-of-day summary: two choices, the numbers written out; it can be changed once a season at
the Library for 1,000 coins):

| Skill | Lvl | Option A | Option B |
|---|---|---|---|
| Farming | 3 | **Market eye**: crops sell +10% | **Quick hands**: hoe and watering energy −25% |
| | 6 | **Green thumb**: crop quality score +8 | **Swift growth**: crops grow 10% faster (≥ 7-day crops at least 1 day) |
| | 9 | **Big harvest**: +10% chance of an extra crop | **Giant grower**: giant crop chance ×3 |
| Forestry | 3 | **Woodsman**: +1 log per tree | **Light swing**: axe and maul energy −30% |
| | 6 | **Seasoner**: firewood seasons in 4 days, not 7 | **Seedkeeper**: chopped trees always drop a seed; saplings grow 25% faster |
| | 9 | **Warm house**: the stove burns 30% less and Warm start gives +30 (not +20) | **Timber trade**: logs and firewood sell +25% |
| Ranching | 3 | **Gentle touch**: every animal +5 contentment a day | **Herder**: animals go in at dusk and doors close by themselves (no dog needed) |
| | 6 | **Fine produce**: 25% chance a product is one tier better | **Breeder**: birth chance ×2, babies grow 30% faster |
| | 9 | **Ranch brand**: animal products sell +20% | **Busy hives**: honey every 3 days; 10% chance an animal gives a double product |
| Fishing | 3 | **Steady hands**: tension bar 15% wider | **Patient**: bites come 25% sooner |
| | 6 | **Angler's luck**: rare fish chance ×1.5 | **Fishmonger**: fish sell +20% |
| | 9 | **Double hook**: 10% chance of two fish | **Master caster**: caught fish one tier better |
| Foraging | 3 | **Keen eye**: glints show 30 m farther; +1 spot per area a day | **Light step**: +8% walk speed off roads |
| | 6 | **Gatherer**: 20% chance of a double pick | **Mushroom sense**: mushrooms ×2 in rain and fog |
| | 9 | **Botanist**: forage always Fine or better | **Wild seeds**: 15% chance a pick also gives a seasonal seed packet (5 seeds) |
| Cooking | 3 | **Hearty**: dishes give +20% energy | **Quick cook**: cooking takes no game time; 15% chance to keep one ingredient |
| | 6 | **Lasting flavour**: buffs also last through the next morning until 12:00 | **Chef's table**: cooked food sells +25% |
| | 9 | **Double serving**: 20% chance of two dishes | **Signature dish**: choose a dish; its buff is doubled |
| Trade | 3 | **Crate packer**: crates hold 36, not 24 | **Smooth driver**: vehicles +10% speed; tractor work +15% |
| | 6 | **Haggler**: stall prices +10% | **Regulars**: stalls sell 30% faster; +1 order on the board |
| | 9 | **Wholesaler**: City Depot pays +10% | **Good name**: contracts pay +15% and accept one tier lower |

Level 10 in a skill: a small trophy on the house wall and a clothing piece (looks only — owner: clothing is mostly
looks): straw hat, logger's cap, ranch boots, fishing vest, forager's satchel, apron, driving gloves.

### 9.2 Farm Level

The pace setter. **Farm points** come from: coins earned (1 point per 25; bin and all buyers), and milestones (first
harvest 50, first sale 25, first fish 25, first animal 50, first giant crop 100, every town project 200, every
festival attended 50, every 10 fish kinds 50…, listed in `data/milestones.json`). Shared by the whole farm in co-op.

| FL | Points | Earliest day (year 1) | Opens |
|---|---|---|---|
| 1 | 0 | day 1 | the field, bin, start tools |
| 2 | 150 | sp 3 | lettuce, garlic, peas; bicycle; foraging spots marked on the map |
| 3 | 400 | sp 8 | market stall, Sturdy tool upgrades, Sprinkler, onion, cabbage |
| 4 | 800 | sp 15 | pickup truck, chilli/beans (summer), Cottage, Seed bag, Grow feed, soil word on the hoe card |
| 5 | 1,400 | sp 22 | Ring sprinkler, jeep, trailer, bee hives, coop (chickens/ducks from su 1), log mushrooms, melon/sweetcorn (summer), Garage extension |
| 6 | 2,200 | su 8 | tractor + tiller + seeder, barn (cows/goats from su 15), asparagus, blueberries, soil map |
| 7 | 3,200 | su 22 | waterer, mower, log grapple, stable + horse, sheep, Master tools, aubergine/sweet potato/pumpkin |
| 8 | 4,400 | au 8 | harvester, Big sprinkler, rabbits, pigs, Prize feed, Quick grow, artichoke, grapes, Farmhouse with porch |
| 9 | 5,800 | au 22 | box truck (with Rail Stop), wide tiller, drip line, snow plough |
| 10 | 7,500 | wi 15 | second greenhouse bay project, "Valley farm" sign, year-2 seeds preview |
| 11–15 | 9,500 / 12,000 / 15,000 / 18,500 / 22,500 | year 2+ | cosmetic and big projects (§10 late), heirloom catalogue, second farm field (the old orchard plot) |

T: `farm.levelPoints`, `farm.levelEarliestDay`. If points arrive early, the level waits for its day (shown in the
journal: "Farm Level 3 arrives on Monday"). If the day arrives without the points, nothing happens — the player keeps
earning; the "lazy" test (§8.7) guarantees FL5 by summer 14.

### 9.3 Introductions — "never too much at once"

Rule: at most **one** new thing is introduced per day, in the morning, as one short message (one at a time, owner)
plus a journal page. Unlocks that land together are queued. Each intro is: a person comes by or a letter arrives, one
line, one thing to try; the journal page holds the rest.

**Week 1, day by day**

| Day | Introduction (one each) | Through |
|---|---|---|
| sp 1 | Arrive. The mayor walks you to the field: till, plant radish, water, the shipping bin, bed | mayor (scripted walk, 4 short lines) |
| sp 2 | The TV forecast (evening) and the General Store (seeds) | a letter from the shopkeeper; TV glows at 19:00 |
| sp 3 | Fishing: the fisher at the farm pond gives the Basic rod + 10 worms; the bicycle (gift from the neighbour); FL2 | fisher visit |
| sp 4 | Town projects: the board at the town hall, project 1 "Clear the Mill Road" | mayor letter |
| sp 5 | First harvest → quality ribbons; the kitchen (4 recipes) | harvest pop + a note on the fridge |
| sp 6 | The Saturday market (watch it; the stall opens at FL3); the garage can fix the old car (800) | the mechanic waves you over |
| sp 7 | Foraging: the forager's walk; the woodpile and splitting maul from the woodcutter; the weekly recap letter | forager visit; recap in the mailbox |

**Weeks 2 onward** (one line per week; each week's intros are spread one a day):

| Week | New things |
|---|---|
| sp w2 | FL3: your own stall, Sturdy upgrades, Sprinkler; orders board; the radio's market report |
| sp w3 | FL4: pickup truck, Cottage, Seed bag; soil words; first festival (people designer's calendar) |
| sp w4 | FL5: Ring sprinkler, jeep, trailer, bees; the coop is shown "coming in summer" |
| su w1 | Summer seeds; coop + chickens/ducks; heatwave rules (first heat spell gets a radio warning + a 1-line tip) |
| su w2 | FL6: tractor, tiller, seeder; the newspaper's full price board |
| su w3 | Barn: cows, goats; hay and the silo; the Diner reopening project available |
| su w4 | FL7 lands su 22: waterer, mower, stable/horse, Master tools |
| au w1 | Autumn seeds; firewood demand starts; "Fill the woodpile before the snow" journal goal |
| au w2 | FL8: harvester, Big sprinkler, pigs/rabbits, Prize feed |
| au w3 | Diner contracts (if the Diner project is done); the county fair entries (if the Fairground is done) |
| au w4 | FL9: box truck (needs the Rail Stop), drip line |
| wi w1 | Winter: stove heating, ice fishing, snow plough jobs, winter crops |
| wi w2–w4 | FL10; the greenhouse bay 2 project; year review letter (wi 28) with the year's numbers |

---

## 10. Town projects

### 10.1 Decisions

| Decision | Options | Pick and why |
|---|---|---|
| How funded | coins only · **coins + goods + sometimes a helping task** · goods only (bundles) | coins sink money, goods give crops/fish/wood a purpose, a task pulls you into the town and its people |
| Visibility | all at once · **a tree: 2–4 open at a time, each opening the next** | "never too much at once"; the board never shows more than 4 |
| Who contributes | host only · **anyone in co-op, shared progress** | co-op fun; everyone sees their name on the plaque |
| Build time | instant · **3 days of builders after full funding, with an opening the morning after** | the town visibly works on it (scaffolding art), then a small opening scene |

Contributions are dropped at the town hall board (goods) or paid there (coins), in any amounts over any days.
Each project has a plaque listing contributors (co-op names).

### 10.2 The projects

| # | Project | Coins | Goods | Task | Opens | Needs | Year-1 target |
|---|---|---|---|---|---|---|---|
| 1 | **Clear the Mill Road** | 500 | 20 logs | — | the Mill Road forest, Mill Pond fishing, the woodcutter's cabin (wood buyer), Valley Machinery's yard | — | sp w1–2 |
| 2 | **Reopen the Saturday market** | 1,500 | 5 kinds of spring crops × 5 | help the market keeper set out tables (talk to 3 stallholders) | the market stall for you; more shoppers | 1 | sp w2 |
| 3 | **Fix the Radio Tower** | 3,000 | — | carry 3 crates of parts from the rail yard (car) | the morning radio's market report + forecast accuracy +5%; the radio host joins the town | 1 | sp w3 |
| 4 | **Mend the Old Bridge** | 6,000 | 40 logs, 20 firewood bundles | — | the east bank: Hillside (Garden Centre with saplings and fertiliser, bait shop, Ranch Supply), river fishing east, 3 new townsfolk | 1 | sp w4 |
| 5 | **Community Garden** | 2,500 | 1 of every spring crop | plant the first bed with the gardener | seed swap (strawberry, heirloom trades: give 5 of a crop, get an heirloom seed of another), the gardener | 2 | su w1 |
| 6 | **Reopen the Diner** | 8,000 | 30 eggs, 20 milk, 40 vegetables (any) | — | diner contracts, 12 dishes on its menu (eat for buffs), the cook | 4 | su w3 |
| 7 | **Restore the Old Glasshouse** (on the farm) | 15,000 | 50 logs (frame), 10 kinds of crops × 3 | — | the greenhouse (120 tiles, 6 tubs) | 4, FL6 | su w4–au w1 |
| 8 | **Reopen the Sawmill** | 7,000 | 60 logs (any), 10 oak logs | — | the Sawmill buys logs (§5.2), sells saplings of every forest species, the log grapple discount (−20%) | 1, FL5 | su |
| 9 | **Reopen the Rail Stop** | 20,000 | 100 crops (any, Good+) | — | the City Depot (box truck bulk sales), the travelling buyer every 2nd Friday, the seed seller (rhubarb, forced rhubarb, rare seeds), 2 new townsfolk, visitors at festivals | 3, 4 | au w2 |
| 10 | **Build the Fairground** | 12,000 | 30 firewood bundles, a giant crop *or* 3 Prize crops | — | the county fair in autumn (judging: biggest giant crop, best fish length, best animal, best pie — prize ribbons + Prize feed), the summer dance moves there | 2 | au w3 |
| 11 | **Library and Cooking School** | 6,000 | 20 different foraged items | return 3 overdue books (find them around town — people designer) | 12 recipes (1 a week), perk change desk, the librarian | 3 | au |
| 12 | **Fire Lookout on the ridge** | 5,000 | 20 logs, 10 seasoned bundles | climb it once with the ranger | forecast +5%, storm warnings the night before, a map overlay of forest spawn spots, the ranger | 1, 4 | au |
| 13 | **Mountain Road** | 18,000 | 50 logs, 20 sacks of gravel (Hardware, 50 each — bought, not mined) | — | the mountain: Mountain Lake (ice fishing), high meadow foraging, the hot spring (+30 energy once a day), the shepherd (sheep sold cheaper) | 4, jeep | wi |
| 14 | **Ferry Landing** | 25,000 | 40 fish (any), 20 logs | — | the coast: pier and beach fishing/foraging, the harbour restaurant (seafood contracts), cranberries, 3 townsfolk | 9 | year 2 sp |
| 15 | **Market Hall** | 30,000 | 10 crates of mixed produce (Good+) | — | a covered daily market (1.20×, 8 crates, rain-proof), red cabbage seed, the stall upgrade | 2, 9 | year 2 |
| 16 | **Street lamps and the bandstand** | 10,000 | — | — | evening events (Friday music), shops open until 20:00 | 2 | year 1 wi or year 2 |
| 17 | **Print Shop** | 6,000 | — | deliver the first edition with the car (5 stops) | daily newspaper, classified ads (people sell rare items), the printer | 3 | year 2 |
| 18 | **Animal clinic** | 9,000 | 20 milk, 20 eggs | — | the vet: births +50% chance, pet adoptions widen (more breeds), animal check-ups (tells you each animal's contentment in words) | 4 | year 2 |
| 19 | **Second Glasshouse bay** | 30,000 | 80 logs | — | +120 greenhouse tiles | 7, FL10 | year 1 end / year 2 |
| 20 | **The Valley Fair (grand)** | 60,000 | 1 Prize item of every crop family | — | the year-end festival grows; the valley's sign; credits-style thank-you scene with every townsperson met | 10, 15 | year 2–3 (the long goal) |

Tree (what opens what):

```
1 Mill Road ─┬─ 2 Saturday market ─┬─ 5 Community Garden
             │                     ├─ 10 Fairground ──────────────┐
             │                     ├─ 16 Lamps + bandstand         │
             │                     └─ 15 Market Hall (needs 9) ────┤
             ├─ 3 Radio Tower ─┬─ 11 Library                       │
             │                 ├─ 17 Print Shop                    │
             │                 └─ 9 Rail Stop (needs 4) ─ 14 Ferry ├─ 20 Valley Fair
             ├─ 4 Old Bridge ─┬─ 6 Diner                           │
             │                ├─ 7 Glasshouse ─ 19 Second bay      │
             │                ├─ 12 Fire Lookout                   │
             │                ├─ 13 Mountain Road (jeep)           │
             │                └─ 18 Animal clinic                  │
             └─ 8 Sawmill (FL5)                                    ┘
```

Board rule: show at most 4 open projects; when more are open, the rest wait in a "Coming up" list (names only).
Year-1 project spend ≈ 1–12 = ~95,000 if all done; a typical player does 1–9 (~65,000).

### 10.3 Data shape (`data/projects.json`)

```json
{ "old_bridge": { "name": "Mend the Old Bridge", "coins": 6000,
  "goods": [ { "id":"log","any":true,"count":40 }, { "id":"firewood_bundle","count":20 } ],
  "task": null, "needs": ["mill_road"], "farmLevel": 1, "buildDays": 3,
  "opens": { "areas":["east_bank"], "shops":["garden_centre","bait_shop","ranch_supply"], "people":["…"], "features":[] },
  "plaque": true } }
```

---

## 11. Co-op rules (1–4 players)

| Decision | Options | Pick and why |
|---|---|---|
| Money | split purses · **one shared farm purse** · shared + personal | Shared: one farm, one goal; the journal shows who earned/spent what (a "ledger" page), so it stays fair without two currencies |
| Day end | host decides · **everyone in bed (or 02:00)** · vote | everyone in bed: no one gets their day cut short; a player in bed sees "Waiting for Sam (in the forest)" and can **watch** from the bed or get up again |
| Clock pause | never · **when every player is in a menu/dialog** | no one stalls others; solo pauses normally |
| Tools | shared single tool · **each player has their own set; upgrades apply to every copy** | no queuing for the hoe; an upgrade bought is a farm upgrade |
| Skills / XP / perks | shared · **per player** | everyone grows their own way (one fishes, one farms) |
| Friendships | shared · **per player** | Sims-like relationships are personal |
| Farm Level, projects, money, animals, buildings, vehicles | **shared** | it's one farm |
| Vehicles | **anyone drives any owned vehicle; passengers ride in free seats** (car 4, jeep 4, pickup 2, box truck 2, tractor 1, horse 1) | a market trip with friends; the driver's Trade perk applies |
| Bag / crates | per player bag; crates are world objects anyone can carry | |
| Energy | per player | |
| Clothing / looks | per player (Tabard) | |

**Who owns the save**: the farm save lives on the game server, keyed by farm id; the host who created it is the
**owner**. Members (up to 3) can be invited (QR / 4-letter code, game-standards §2).

**When a friend isn't online**: the farm plays without them. Their character is "away" (not in the world); their
skills, bag and friendships are kept. When they return, the morning journal lists what happened ("While you were away:
3 days, 4,200 coins earned, the barn was built"). Option in farm settings (owner only): **"Days only pass when
everyone is here"** (off by default; on = the bed is locked unless all members are online — for groups who want to
play together only).

**When the owner isn't online**: a member may open the farm and play it solo if the owner turned on "Friends can
play without me" (default on). Off = members can only join while the owner is in.

**Sleeping**: day ends when all online players are in bed or it's 02:00 (everyone who isn't in bed passes out at home
— the same gentle cost). Summary screen: shared sales, then each player's own skills.

**Joining mid-day**: you appear at the farmhouse door with the time as it is. Leaving mid-day: your character walks
home and disappears; anything in your bag stays with you.

**Conflicts**: two players on one tile — the first action wins, the second gets no effect and no energy cost.
Two players at one shop — each has their own shop window; stock is shared (limited items show "Sam bought the last
one").

---

## 12. Tuning list (`data/tuning.json`)

Format per game-standards §12: `{ "key": { "value", "min", "max", "step", "label", "group", "unit", "note" } }`.
Keys below (value / min / max / unit). `step` = 1 for integers unless noted.

| Key | Value | Min | Max | Unit | Note |
|---|---|---|---|---|---|
| cal.daysPerSeason | 28 | 14 | 30 | days | weeks must still be 7 days |
| cal.realSecondsPerGameHour | 48 | 30 | 90 | s | 48 → 16 real min per day |
| cal.dayStartHour | 6 | 5 | 8 | h | |
| cal.passOutHour | 2 | 0 | 4 | h (next day) | |
| day.passOutWakeHour | 7 | 6 | 9 | h | |
| day.passOutEnergyPct | 60 | 30 | 100 | % | |
| save.resumeEverySec | 60 | 15 | 300 | s | |
| energy.max | 100 | 60 | 200 | energy | |
| energy.lateBedPenaltyPerHalfHour | 10 | 0 | 25 | energy | |
| energy.tiredActionTime | 1.6 | 1 | 3 | × (step 0.1) | |
| energy.tiredWalk | 0.85 | 0.5 | 1 | × (step 0.05) | |
| energy.hoe / water / axe / maul / cast | 2 / 1 / 3 / 2 / 2 | 0 | 10 | energy | one key each |
| energy.benchPer10Min | 1 | 0 | 5 | energy | |
| energy.warmStartBonus | 20 | 0 | 50 | energy | |
| crops.graceDays | 3 | 0 | 7 | days | season-change grace |
| crops.giantChance | 0.01 | 0 | 0.1 | per night (step 0.005) | |
| crops.doubleChance | 0.03 | 0 | 0.2 | chance | |
| crops.heirloomChance | 0.005 | 0 | 0.05 | chance | |
| crops.untendedRevertDays | 3 | 1 | 10 | days | tilled empty → grass |
| quality.waterWeight | 40 | 0 | 60 | points | |
| quality.soilWeight | 25 | 0 | 40 | points | |
| quality.levelWeight | 1.5 | 0 | 3 | points / level (step 0.5) | |
| quality.random | 8 | 0 | 20 | ± points | |
| quality.good / fine / prize | 45 / 65 / 85 | 20 | 100 | score | thresholds |
| quality.mul.good / fine / prize | 1.25 / 1.5 / 2.0 | 1 | 3 | × (step 0.05) | |
| soil.start | 60 | 20 | 100 | soil | |
| soil.fallowPerDay | 2 | 0 | 10 | soil | |
| soil.rotationBonus | 5 | 0 | 20 | soil | |
| soil.sameFamilyPenalty | 5 | 0 | 20 | soil | |
| weather.persist | 0.35 | 0 | 0.8 | chance (step 0.05) | |
| weather.accuracy1 / 2 / 3 | 0.90 / 0.75 / 0.60 | 0.3 | 1 | chance (step 0.05) | |
| weather.lightningChance | 0.6 | 0 | 1 | per storm day | |
| weather.droughtChance | 0.35 | 0 | 1 | per summer | |
| tools.sturdyPrice / masterPrice | 2000 / 10000 | 500 | 50000 | coins (step 100) | |
| tools.canSize.basic / sturdy / master | 30 / 60 / 120 | 10 | 300 | tiles | |
| tools.axeSwings.basic / sturdy / master | 8 / 5 / 3 | 1 | 15 | swings | |
| vehicles.cratesPerCrate | 24 | 10 | 60 | items | crate size |
| vehicles.speed.* | per §4.5 | 3 | 30 | m/s (step 0.5) | one key per vehicle |
| tractor.rowSeconds | 0.5 | 0.2 | 2 | s (step 0.1) | |
| forest.respawnDays | 14 | 3 | 56 | days | |
| forest.seasonDays | 7 | 1 | 21 | days | |
| forest.piecesPerLog | 4 | 2 | 8 | pieces | |
| forest.winterMul / autumnMul | 1.8 / 1.4 | 1 | 3 | × (step 0.1) | seasoned bundles |
| heat.seasonedPerNight / greenPerNight | 6 / 10 | 1 | 20 | pieces | |
| animals.birthChance | 0.03 | 0 | 0.2 | per night (step 0.01) | |
| animals.pet / brush / outside | 10 / 5 / 8 | 0 | 30 | contentment | |
| animals.unfed / noWater | -20 / -10 | -50 | 0 | contentment | |
| animals.drift | 3 | 0 | 10 | per day | |
| pets.maxEach | 1 | 1 | 3 | pets | |
| fish.waitMin / waitMax | 3 / 15 | 1 | 60 | s | |
| fish.hookWindow | 0.7 | 0.3 | 2 | s (step 0.1) | |
| fish.redSlipSeconds | 1.0 | 0.3 | 3 | s (step 0.1) | |
| fish.junkChance | 0.05 | 0 | 0.3 | chance | |
| forage.perArea.* | 6/8/5/6/7 | 0 | 20 | items | |
| forage.glintRange | 16 | 4 | 60 | m | |
| cook.minutes | 10 | 0 | 60 | game min | |
| econ.startCoins | 500 | 0 | 10000 | coins (step 50) | |
| econ.indexPull | 0.35 | 0 | 1 | (step 0.05) | |
| econ.indexNoise | 0.06 | 0 | 0.3 | ± (step 0.01) | |
| econ.indexMin / indexMax | 0.75 / 1.40 | 0.3 | 3 | × (step 0.05) | |
| econ.glutPer10 | 0.01 | 0 | 0.05 | per 10 items (step 0.005) | |
| econ.glutFloor | 0.70 | 0.3 | 1 | × (step 0.05) | |
| econ.stallMul | 1.30 | 1 | 2 | × (step 0.05) | average |
| econ.stallPerHour | 30 | 5 | 100 | items/h | |
| econ.contractMul | 1.50 | 1 | 3 | × (step 0.05) | |
| econ.depotMul | 1.15 | 1 | 2 | × (step 0.05) | |
| econ.orderMulMin / Max | 1.3 / 1.6 | 1 | 3 | × (step 0.05) | |
| skills.curve | [100,250,450,700,1000,1400,1900,2500,3200] | — | — | XP | array, edited as text |
| farm.pointsPerCoins | 25 | 5 | 100 | coins per point | |
| farm.levelPoints | [150,400,800,…] | — | — | points | array |
| farm.levelEarliestDay | [3,8,15,22,36,50,64,78,99] | — | — | day of year | array |
| intro.perDay | 1 | 1 | 3 | intros | "never too much at once" |
| projects.buildDays | 3 | 0 | 14 | days | |
| projects.maxOpen | 4 | 2 | 8 | projects | |
| coop.pauseWhenAllInMenus | 1 | 0 | 1 | on/off | |

Every key needs a reader and a test that moves it to an odd value (lessons rule 32).

---

## 13. Open questions and risks

1. **Day length vs co-op waiting**: 16 min is fine solo; in co-op a player who's done early waits in bed. The "watch
   from bed" view must be pleasant, or the default should drop to 14 min for co-op. Needs a play test.
2. **Trade replacing Driving/Mechanics** is my call (no fuel, no repairs left nothing for a driving skill). The owner
   may want a driving feel skill anyway — say so and it becomes a 7th → 8th skill.
3. **"Wheat" standing in for flour** keeps "no crafting" pure but reads odd in recipes. Alternative: the General Store
   sells flour, milk-to-cheese is never made by the player. Owner call.
4. **Shared purse in co-op** can feel unfair in public groups. Fine for friends; if public farms ever exist, add
   per-player allowances.
5. **Economy numbers are paper numbers.** The bot test (§8.7) must exist before tuning; the glut and index can make
   income swing ±20%.
6. **The stall needs crowds** (Crowd Kit townsfolk buying): performance on phones with 30+ shoppers in the square at
   the Pixel Art filter is unmeasured.
7. **Weather kit integration**: this file assumes kinds `sun/cloud/rain/storm/wind/fog/snow/heatwave` and spells; the
   visual kit's names must match or a mapping table goes in `data/weather.json`.
8. **Lightning on fruit trees** is the one place weather takes something away (that season's fruit). It's avoidable
   with a rod, and the tree lives — but if the owner reads it as "loss", set `weather.lightningFruitTrees` to off.
9. **Horse and jeep overlap** (both reach trails). Kept both: the horse is slower but goes on the narrowest trails and
   is a friend; the jeep carries friends and cargo.
10. **Map distances** (600–900 m from farm to town) set how much vehicles matter — the world designer's map must keep
    them, or the bicycle makes the car pointless.
11. **Crop count**: 13 + 12 + 11 + 9 (+ multi-season carry-overs, greenhouse, orchard, log mushrooms) = 45 crop models +
    44 heirloom looks + 10 orchard fruit — a large art list for the crop kit; stage models (5 per crop) are the bulk.
12. **Festival dates** belong to the people/festival designer; this file only reserves "festival days are never Storm"
    and the strawberry/county-fair hooks.
