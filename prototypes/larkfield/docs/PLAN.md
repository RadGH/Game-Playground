# Larkfield — the plan (2026-12-01)

One buildable plan for the farming life-sim. It merges `brainstorm-systems.md` (farm, money, progression),
`brainstorm-people.md` (story, cast, dialog, animals, models) and `brainstorm-tech-ui.md` (rendering, world, vehicles,
co-op, screens, build order). Where they disagreed, this file decides; the brainstorms stay as background reading only.
Builders read §0 first, then the section for their track, then their round in §7. The checklist is
`D:\playground\agent\larkfield-checklist.md`.

Owner: Radley Sustaire (independent). Sandbox. Folder: `playground/prototypes/larkfield/`.
House rules: `D:\playground\docs\game-standards.md`, `docs\lessons-from-games.md`, genre sheet
`docs\genres\chipsets\farming-life-sim.md`, `playground/CLAUDE.md`. No third-party names in anything a player sees
(`docs/banned-names.md`; never "muster", avoid "ember" / "veil").

---

## §0 Owner rulings and lead decisions — read this first

### 0.1 Owner rulings (from `agent/farm-game-questions.md`, 2026-12-01 — these win over everything)

1. **Era:** "Somewhat modern but before cell phones. Can preserve our medieval styles but no armor or weapons." Radios,
   TVs, cars, jeeps, trucks, tractors. Medieval building styles may stay.
2. **Name:** "You name it. The name should not dictate the game." → Larkfield.
3. **Look:** "splat town is a good example but no splats, the pixel art filter from the biome styles page." Our 3D kits
   drawn through the Biome Styles Pixel Art look; Splat Town's camera and play style.
4. **Phones:** "Both [portrait and landscape]. Very few buttons." Keyboard and controller too.
5. **Characters:** Tabard bodies. "Design new character clothing, faces, etc but make everything usable in tabard system.
   When characters talk, display 3d portraits of them gesturing. do not use our voice system - it is still too robotic."
6. **Calendar, 7. Energy:** "You decide" / "Same."
8. **Weather:** yes to all — sun, cloud, rain (waters crops), storm (lightning can hit a tree), wind, fog, snow,
   heatwave, drought; TV/radio forecast with a 3-day outlook, usually right.
9. **Selling:** yes — shipping bin paid overnight + driving produce to market / buyers for better prices that change.
10. **Vehicles:** "no fuel" (rest of the default OK: arcade driving, no crash damage, trucks carry crates, trailers
    hitch on, vehicles bought over time).
11. **Farm equipment:** "Sure" — hand tools → sprinklers → tractor with attachments, each a progression step.
12. **Animals:** "yes animal farming, pens, roaming. include our bird behaviors although the flocking system looked more
    like bugs so maybe just their idle animation to fly around and land in ponds and stuff without the bug-like flocking
    system. If we can make the flock system look like the fauna birds then let's try it."
13. **Activities:** "Yes cooking, fishing, foraging. No crafting or mining."
14. **Combat:** "No combat. Instead, add pet, browse many options. Add dog/cat models cc0."
15. **People:** "Yes, no romance. Sims like." (~20+ townsfolk, schedules, friendship, gifts, birthdays, festivals.)
16. **Long-term goal:** "idk" → we decide (town projects that wake the valley up).
17. **Co-op:** "yes 1-4 player coop" (online through our game server; solo works).
18. **Progression:** "Sure" — skills with small pick-one perks + a Farm Level that paces unlocks.
19. **Clothing:** "yes clothing, idk about dye will it work well." Mostly looks, a few light effects.
20. **On-screen:** "On screen stuff I just want to keep minimum. My other games were so cluttered and none of it was
    essential. Essential features only."
21. **Extra:** "various things to do in the city to upgrade parts of the city and unlock new features or areas or people.
    The day night cycle should add atmospheric lighting to the world, moon reflection at night. There should be a
    painted map with zoom ability. Shop keeper UI should be detailed with many tools, not mvp. Plan everything out and
    detail every menu, dialog, system, and model. No mvp content."

### 0.2 Lead decisions — Guessed, the owner can overrule any line

Given by the lead for this plan:

- **G1 Calendar:** 4 seasons × **28 days**, 7-day weeks (every season starts on a Monday). A day is **~16 real minutes,
  06:00–02:00**. Birthdays and festivals are re-spread over 28 days (§2.18, §2.20).
- **G2 Skills:** seven — **Farming, Forestry, Ranching, Fishing, Foraging, Cooking, Trade.** Trade replaces Driving
  (there's no fuel or wear to get better at).
- **G3 Cooking staples:** flour, sugar, oil, salt, butter, yeast, rice, oats, cocoa and tea are **sold by the General
  Store** (cheese and cream too once the creamery reopens). No crafting, no milling — recipes use flour, not "wheat".
- **G4 Lightning** may cost a fruit tree that season's fruit (the tree lives). A **lightning rod** within 10 m prevents it.
  A setting turns it off (Settings → Game, on by default).
- **G5 Townsfolk:** adults and teens only (teens use a `youth` body fit). **Children are parked.**
- **G6 Pets:** a build helper searches reputable CC0 sources (Quaternius, Kenney, poly.pizza CC0-only, OpenGameArt
  CC0), downloads into its own new folder, checks licence and rig. Variety comes from breeds, coats, sizes and colours on
  those models. If no usable rigged CC0 model exists, we fall back to the **code-built dogs and cats** from the people
  brainstorm and say so. No fal.ai spend without the owner (§10).
- **G7 Dye:** the 3-outfit dye test runs in the Tabard round (round 2). If it looks bad, we ship fixed colour variants.
  **→ T7 result (Tabard helper, 2026-12-04): dye works — ship DYE WITH MASKS** (16 dyes, recoloured when the character
  loads; ~100 KB of masks an outfit instead of ~3.7 MB of colour files; same look once each mask has had its check).
  Busy prints and near-black cloth: "can't be dyed" or 2–3 fixed colours. Numbers + rule: `agent/larkfield-checklist.md` T7.
  (Note added by the Tabard helper; Larkfield itself is unchanged.)
- **G8 Vehicles:** every vehicle is textured (lessons rule 77). New painted era vehicles — car, jeep, pickup, box truck,
  tractor and attachments — not the flat-colour Roverlands ones.
- **G9 World:** one valley, **2.56 × 2.56 km**, baked to data. Buildings open by **cutaway in place**.
- **G10 Voice:** no voice synthesis. Our Sound Lab has no CC0 recordings of short human sounds (checked 2026-12-01:
  only `hum` and `death.humanoid`), so dialog is **silent text with a soft text-blip** (on by default, off in Settings).
  If CC0 "hm / oh / soft laugh" recordings are added to the Sound Lab later, they plug in at line starts.
- **G11 Tabard work** (farm clothing, faces, tool props, gestures, tool-use animations) waits until the current Tabard
  helper finishes in `avatar-3d/tabard` — it is **round 2**. Round 1 uses the Tabard parts that exist today.

Merges made while writing this plan (also Guessed):

- **G12 Premise:** the Valley Council's "Farm to let" ad (no inheritance, no grief). Ezra next door got the ad placed.
- **G13 Geography:** one inland valley — Larkfield town on the Brannock river, Stillwater Lake with Heron Isle, Haskett
  Wood, Beacon Hill, Orchard Rise across the river, the upper meadows. **No sea coast**: the lake carries the "big
  water" (deep-lake fishing from the pier and the ferry). Sea fish become lake fish.
- **G14 Projects:** 21 town projects merged from both lists (§2.16). The Harvest Show runs from year 1 (no Fairground
  project). Amos's sawmill is working but cut off by the fallen trees on the Mill Road (project 1 opens it).
- **G15 Shops:** seeds at Mabel's **Feed & Seed**; tool upgrades, sprinklers and vehicles at **Pike's Garage &
  Hardware**; farm buildings and house upgrades from **Hugo's building yard**; rod upgrades at **Fergus's tackle shop**.
- **G16 Distances and speeds:** farm gate → town square 400 m; on foot 5 m/s (jog, the default), bicycle 9, car 20.
  Walking to town ≈ 1.7 game hours, by car ≈ 25 game minutes. All tuning keys; the season bot measures them.
- **G17 Crops** are code-built textured plants in a new Biome Kit module (`biomekit/js/crops.js`), not a new kit.
  **Vehicles** get a new experiment, `vehiclekit/` (no maintained vehicle kit exists; the avatar-3d vehicles are
  deprecated).
- **G18 Weather** uses the Biome Kit's nine kinds and its seeded forecast as they are (`clear, cloudy, rain, storm, fog,
  snow, heatwave, drought, windy`), with biome `temperate_mixed`. Larkfield's crop rules never let weather kill or
  flatten a crop ("nothing lost"); the kit's storm damage numbers are not used.
- **G19 Friendship:** 10 levels shown as hearts, per player in co-op. Three hidden needs + one mood shown only through
  body language and one word in the journal.
- **G20 Co-op:** one shared farm purse; skills, friendships, energy and bags per player; the day ends when everyone is in
  bed (or 02:00). The clock stops only when every player is in a menu.
- **G21 Newspaper:** the *Valley Crier* comes out Monday and Thursday (daily after the press project).
- **G22 Saturday market** in the square 09:00–15:00 (the House Kit preset's Sat–Sun 07–13 is overridden).
- **G23 Ports:** stable 8680 / https 8682, dev 8681 / 8683 (free on 2026-12-01).
- **G24 Rounds 1–3 ship as a static playground game** (solo, the sim in a Worker). The game server lands in round 4
  with co-op.

---

## §1 The game in one page

**Premise.** Larkfield Valley has been dozing since the Brannock flooded two springs ago and took the old river bridge.
The rail halt closed, the creamery shut, the market hall roof leaks, the radio mast coughs static, the lake ferry is
beached and the flower clock in the square is bare soil. Old Ezra Coldwell talked the Valley Council into an ad in the
city paper: *"Farm to let. No rent for a year to whoever will work it."* You (and up to three friends) answer it. Agnes
Thornbury, postmistress and council chair, meets you at the bus stop with a key, a rusty hoe and the council's project
board: *"Grow things. Sell things. And if you've any spare, the valley could use a hand."* No villain, no deadline. The
arc is the valley waking up around you, one project at a time, while 31 people live their own small stories.

**The first hour (Spring 1–2).** Make your farmer (Tabard creator, live 3D). Agnes walks you up the lane to Lark Hollow
in four short lines. The field has 9 tilled tiles and 15 radish seeds in a sack. The one context button says what it
will do: **Till**, **Plant Radish**, **Water**. Holding it works along the row. The tile you'll hit is outlined before
you swing. Soil goes dark when watered. The sky moves: shadows sweep across the field, dusk goes violet, the lamps come
on, the moon lays a broken silver path on the farm pond. You go to bed; the screen shows the farm from above at night
and the day's summary; morning comes with sprinklers of dew and the radishes one stage taller. On day 2 a letter from
Mabel invites you to the Feed & Seed; you walk the 400 m lane into town (or take the bicycle on day 3), meet a few
people in 3D portrait close-ups, buy seeds with a detailed shop screen that tells you profit per day per tile and whether
it ripens before the season ends, and at 19:00 Otto's TV forecast says rain on Thursday.

**The first week.** One new thing a day, never more: the TV forecast and the shop (day 2), fishing from Fergus and the
bicycle from Calvin (day 3), the town project board (day 4: clear the Mill Road), the first harvest and the kitchen
(day 5), the old car in the barn Calvin can fix for 800 (day 6), foraging with Hollis and the woodpile (day 7). By
Sunday you have ~40 tiles, ~550 coins, a car and a reason to go to town every day.

**A year.** Spring is about crops and learning the valley (Farm Level 5, the first projects, the Saturday stall).
Summer brings the coop and barn, the pickup and the tractor, regrowing crops and the heat (water twice). Autumn is the
money season: pumpkins and grapes, the Harvest Show, diner contracts, filling the woodpile before the snow. Winter is
slow and warm: the stove burns your seasoned firewood for a warm start, ice fishing on the tarn, winter crops, the
greenhouse if you built it, and the Long Night Market. Year 1 earns ~180,000 coins against ~350,000 of things to buy, so
it forces choices; year 2 finishes the projects, the orchard matures and the Valley Fair is the long goal.

---

## §2 Systems

Every system lists its data shape, its numbers, and the module that owns it. `js/sim/*` is **pure** (no DOM, no
three.js, seeded random, `now` passed in) and runs in the solo Worker and on the server alike. Numbers marked **T:** are
keys in `data/tuning.json` (§8). Items, people and places use lower_snake ids; players only ever see names (through
`js/client/ui/names.js`); numbers go through `shared/format.js`. Currency is **coins** with one coin glyph.

Rules every system obeys:
- **Nothing lost** (genre sheet): a missed watering waits a day; weather never kills a crop, an animal or money; no
  animal dies or gets sick; passing out costs an hour and some energy, never coins.
- **Never too much at once**: at most one new thing introduced per day (§2.15).
- **Minimal screen**: prices, forecasts and tallies live in the world (TV, radio, newspaper, chalkboard) and in the
  journal / end-of-day summary, never on the HUD.
- No crafting, no mining, no fuel, no combat.

### 2.1 Calendar and day — `js/sim/clock.js`, `js/sim/sky.js`, `js/sim/overnight.js`

- 4 seasons × 28 days = a 112-day year (T: `cal.daysPerSeason`). Day 1 of every season is a Monday. Seasons: spring,
  summer, autumn, winter (the Biome Kit's order and names).
- The clock runs **06:00 → 02:00** (20 game hours) at **48 real seconds per game hour** = 16 real minutes
  (T: `cal.realSecondsPerGameHour`). It shows 10-minute steps. Solo players can pick 12 / 16 / 20 minutes in Settings.
- Landmarks: 06:00 wake, sprinklers water, animals wake, radio morning show (forecast + market report, 06:00–09:00) ·
  07:00 newspaper in the mailbox (Mon / Thu) · shops open by their own hours (§2.12) · Saturday market 09:00–15:00 ·
  dusk starts spring 19:00, summer 20:00, autumn 18:00, winter 17:00 · 19:00 evening TV (tomorrow + 3-day outlook;
  Wednesday is the cooking show) · 00:00 bed refills start to shrink · 02:00 pass out.
- **Bed** ends the day any time after 18:00 (before that it offers "Nap until 18:00?": +20 energy). Bed before midnight
  refills energy to max; after midnight max − 10 per half hour past 00:00 (T: `energy.lateBedPenaltyPerHalfHour`).
- **Passing out at 02:00**: wake at home at 07:00 with 60 % energy and a neighbour's note in the journal ("Found you
  snoozing by the fence — walked you home"). No coins taken (T: `day.passOutWakeHour`, `day.passOutEnergyPct`).
- **What pauses the clock**: solo — every menu, dialog, shop, the map and cut-scenes. Co-op — only when every player
  present is in a menu or dialog; cut-scenes pause for all. Fishing, driving and cooking at the stove never pause. A
  hidden tab pauses solo (and writes a resume save).
- **Sky** (`js/sim/sky.js`, copied from Thousandvale `js/client/daynight.js` and reshaped): `nightness(t)`,
  `sunDirection(t, season)`, `moonDirection(t, day)`, `moonPhase(day)` (8 phases over each 28-day season, full on day
  15), `timeName`, `clockText`. Sun rises east at 06:00, peaks south at 13:00 (spring 55°, summer 68°, autumn 45°,
  winter 30°), sets west. Pure, so the server and tests know whether it's dark.

```js
// clock state (in the farm save)
{ year: 1, season: 'spring', day: 1, minute: 360 /* 06:00 */, weekday: 'mon', paused: false }
```

**Overnight, in this exact order** (`js/sim/overnight.js`; each step a pure function of the save + the day seed, so
co-op clients agree): 1 lock input, fade to the bed scene · 2 shipping bin sale at today's prices · 3 stall / contract
leftovers return to the farm · 4 crops (+1 growth day if watered or rained; quality tally; regrowers re-arm;
season-change grace; giant-crop roll) · 5 soil (watered flags clear; empty tilled tiles revert after 3 days, not in
winter; soil health) · 6 trees and forest (saplings, stumps, fruit, forest spawn spots) · 7 animals (products, feeding
from silo / hopper, births, growth) · 8 woodpile seasoning; the stove burns its night's wood · 9 weather: tomorrow
becomes today; forecasts recomputed · 10 prices: every item's index steps; market report and newspaper written ·
11 orders and contracts · 12 town projects (deliveries counted; a finished one schedules its opening) · 13 skills and
Farm Level (XP applied, perks waiting, level gates, tomorrow's intro picked) · 14 mail (letters, recipes, gifts, the
Sunday recap) · 15 **save** (the day save) · 16 summary data per player · 17 morning: 06:00, sprinklers fire as the
screen fades in, the day's intro.

### 2.2 Energy — `js/sim/energy.js`

- A **soft bar**: max 100 (T: `energy.max`); +2 max at levels 5 and 10 of Farming, Forestry, Ranching, Foraging and
  Cooking (up to +20); +20 for the day after a warm night (§2.7).
- At 0 you are **Tired**: tool actions take 1.6× as long, walking is 85 % speed (T: `energy.tiredActionTime`,
  `energy.tiredWalk`). **Never blocked.**
- Costs per action (Basic / Sturdy / Master tool): hoe 2 / 3 / 4 · water 1 / 2 / 3 · scythe 1 / 1 / 2 (hand harvest 0) ·
  axe 3 per swing · maul 2 per swing · cast 2 · pet 0, brush / milk / shear 1 · forage 0 · planting 0 · driving and
  tractor work 0 (that's the point of machines).
- Refill: bed; food (15–120, §2.11); a bench or a lit stove +1 per 10 game minutes; the hot spring +30 once a day.
- Week-1 check: watering 30 tiles + tilling 10 + harvesting ≈ 50 energy — a new player never notices the bar.
- The bar only shows while it is changing or below 30 %, then fades after 3 s.

```js
{ energy: 74, max: 100, tired: false, buff: { id: 'steady', until: 'day' } }   // per player
```

### 2.3 Soil and crops — `js/sim/farm.js`, `js/sim/crops.js`, `data/crops.json`

**Farm grid:** 1 m tiles on whole world metres; the farm is ~260 × 220 m and levelled flat in terraces at bake time.
Tile `(i, j)` covers `[fx0 + i, fx0 + i + 1) × [fz0 + j, fz0 + j + 1)`. State is typed arrays `W × H`:

```js
{ w: 260, h: 220,
  ground: Uint8Array,   // 0 grass 1 tilled 2 path 3 building 4 water 5 debris
  watered: Uint8Array,  // bit0 today, bit1 mulch tomorrow
  soil: Uint8Array,     // health 0..100
  fert: Uint8Array,     // low nibble quality fertiliser, high nibble growth / mulch
  crop: Uint16Array,    // crop index + 1 (0 = none)
  growth: Uint8Array,   // growth days so far
  care: Uint16Array,    // watered days since planting / last harvest (for quality)
  lastFam: Uint8Array,  // family of the last crop (rotation)
  debris: Uint8Array,   // 0 none, weed, stone, stick, stump_small, stump_big, log, branch
  seed: Uint32Array }   // per-tile quality seed
// placed things are sparse: { sprinklers: [{ i, j, kind }], scarecrows, chests, rods, hives, trellis, cloches }
// saved as RLE + base64 per array (a fresh farm ≈ 3 KB)
```

**Tile verbs** (one function per verb; hand tools, the tractor and helpers all call the same ones): `till`, `water`,
`plant(seedId)`, `harvest`, `scythe`, `clear(debris)`, `fertilise(itemId)`, `place(thingId)`, `pickUp(thingId)`. Each
returns `{ ok, why?, energy, items?, xp? }` — `why` is plain words ("Needs tilled soil").

- **Starting state:** 9 tilled tiles in a 40 × 30 m cleared field; the rest of the farm is scrub, saplings, big trees,
  stumps, field stones and weeds to clear over the seasons. Stones are **hauled** to the stone pile, never mined.
- **Tool on tile:** the target tile is outlined before every action (white valid, red with a cross not valid); an
  upgraded tool outlines its whole area. Tap = one action; **hold = work along the row** (step to the next tile in the
  facing direction after each action; stop at the row end, at a crop that doesn't need this tool, or on release; the
  stick sideways while holding changes lane). Upgraded tools have a "Narrow" switch (1 tile), remembered.
- **Context tool** (phones: one button): grass → hoe; tilled empty → the selected seed; planted dry → can; ripe →
  harvest; tree → axe; log at the block → maul; water edge → rod; person → Talk; vehicle → Get in. Picking a hotbar slot
  forces that tool until the tile type changes.
- **Harvest** pops the item into the bag with a soft sound; ripe crops sway and sparkle twice a second; watered soil
  turns dark at once. Bag full → into a carried crate, else the crop waits on the plant.
- **Bag:** 24 slots, stacks of 99; Backpack 36 (General Store 3,000), Big Backpack 48 (9,000).

**Growth:** each night a planted tile that was watered (can, sprinkler, rain ≥ 4 mm, storm, or snow for winter crops)
gains a growth day. Not watered → it **waits** (no growth, a small quality cost). Visual stage =
`floor(growth / days × (stages − 1))`. Season change: crops out of season stop; ripe ones can be picked for 3 more days
(T: `crops.graceDays`), then they go "spent" (brown) and clearing one gives 1 Compost. Multi-season crops carry on;
perennials go dormant.

**Quality** (4 tiers: a coloured ribbon on the icon and a word on the card):

| Tier | Word | Price × | Score |
|---|---|---|---|
| 0 | Fair | 1.00 | < 45 |
| 1 | Good | 1.25 | 45–64 |
| 2 | Fine | 1.50 | 65–84 |
| 3 | Prize | 2.00 | ≥ 85 |

```
score = 40 × wateredShare + 25 × soil/100 + fertiliser (0 / 10 / 20 / 30) + 1.5 × farmingLevel
      + heat (watered heat day on fruiting / gourd: +2, cap +6; thirsty heat day −3)
      + bees (+5 if a hive within 12 m and the crop flowered) + random(−8 … +8, seeded per tile)
```
A new player lands mostly Good; a careful mid-game player mostly Prize.

**Soil health** 0–100 per tile (60 on the inherited field, 70 on new ground; T: `soil.start`): single harvest −8 (roots
−10, leafy −6), regrow −2, legumes +10, same family as last time −5, different family +5, fallow +2 a day, Compost +10,
Rich compost +15, Prize feed +5, clover tilled in +35. Hidden at first; from Farm Level 4 the hoe's tile card says a soil
word (Tired / Fair / Rich / Very rich); Farm Level 6 adds a soil map page in the journal. Never a raw number on the field.

**Fertiliser** (one quality slot + one growth / mulch slot per tile): Compost (+10 quality, +10 soil; from clearing spent
crops, barn manure, or 15 at the Feed & Seed) · Rich compost (+20, +15; big barn manure, Nursery 60) · Prize feed (+30,
+5; Nursery 150, FL8, Harvest Show prize) · Grow feed (growth −10 %; Feed & Seed 40, FL4) · Quick grow (−25 %; Nursery
120, FL8) · Straw mulch (stays watered tomorrow too, not in a heatwave; from wheat, or 20).

**Delights:** giant crops (melon, cabbage, pumpkin, savoy: a ripe, always-watered 3 × 3 block, 1 % a night; T:
`crops.giantChance`); lucky doubles 3 %; heirloom seeds 0.5 % (one heirloom per crop, sells ×1.3, a different look,
collected on the journal's Seed box page); volunteers 1 % per tile at season start; the first harvest of each crop each
year gets a small cheer and a journal entry.

**Crop list** (Seed = coins per tile; Days = to first harvest; Regrow = days between later harvests; Sell = Fair base;
Fam: R roots, L leafy, P legumes, F fruiting, G gourds, C grains, W flowers, B berries, A alliums, K perennials). Trellis
crops block walking — the row is a small planning puzzle.

Spring:

| id | Name | Seed | Days | Regrow | Yield | Sell | Fam | Unlock |
|---|---|---|---|---|---|---|---|---|
| radish | Radish | 20 | 4 | – | 1 | 40 | R | start (15 in the welcome sack) |
| spinach | Spinach | 25 | 5 | – | 1 | 55 | L | start |
| carrot | Carrot (sp, au) | 30 | 6 | – | 1 | 70 | R | start |
| potato | Potato | 50 | 6 | – | 1 (+25 % +1) | 80 | R | start |
| tulip | Tulip | 30 | 6 | – | 1 | 60 | W | start |
| sweet_pea | Sweet pea (flower) | 35 | 7 | – | 1 | 70 | W | start |
| lettuce | Lettuce | 40 | 7 | – | 1 | 95 | L | FL2 |
| garlic | Garlic (wi, sp) | 40 | 8 | – | 1 | 90 | A | FL2 |
| peas | Sugar peas (trellis) | 60 | 9 | 3 | 1 | 35 | P | FL2 |
| onion | Onion (sp, su) | 35 | 8 | – | 1 | 75 | A | FL3 |
| cauliflower | Cauliflower | 80 | 12 | – | 1 | 200 | L | FL3 |
| cabbage | Cabbage (sp, au), giant | 70 | 10 | – | 1 | 190 | L | FL3 |
| strawberry | Strawberry | 100 | 8 | 4 | 1 (+20 % +1) | 80 | B | Seed Swap Fair stall; flower clock project |
| rhubarb | Rhubarb | 100 | 13 | – | 1 | 240 | K | halt seed shelf |
| asparagus | Asparagus (perennial) | 300 | 20 first year | 3 | 1 | 75 | K | FL6 |

Summer:

| id | Name | Seed | Days | Regrow | Yield | Sell | Fam | Unlock |
|---|---|---|---|---|---|---|---|---|
| tomato | Tomato | 50 | 11 | 4 | 1 | 60 | F | summer 1 |
| courgette | Courgette (2 % marrow, 150) | 30 | 7 | 2 | 1 | 25 | G | summer 1 |
| pepper | Bell pepper | 40 | 8 | 3 | 1 | 40 | F | summer 1 |
| cucumber | Cucumber (trellis) | 40 | 9 | 3 | 1 | 45 | G | summer 1 |
| wheat | Wheat (su, au; chicken feed, straw) | 10 | 4 | – | 1 | 25 | C | summer 1 |
| sunflower | Sunflower (su, au) | 40 | 8 | – | 1 + 1 seed | 90 | W | summer 1 |
| lavender | Lavender | 50 | 9 | – | 1 | 110 | W | summer 1 |
| chilli | Hot chilli | 45 | 7 | 3 | 1 | 35 | F | FL4 |
| beans | Runner beans (trellis) | 60 | 10 | 3 | 1 | 40 | P | FL4 |
| melon | Melon, giant | 80 | 12 | – | 1 | 250 | G | FL5 |
| sweetcorn | Sweetcorn (su, au) | 150 | 14 | 4 | 1 | 55 | C | FL5 |
| blueberry | Blueberries | 80 | 13 | 4 | 3 | 50 | B | FL6 |
| redcabbage | Red cabbage | 100 | 9 | – | 1 | 260 | L | market hall project |

Autumn:

| id | Name | Seed | Days | Regrow | Yield | Sell | Fam | Unlock |
|---|---|---|---|---|---|---|---|---|
| beetroot | Beetroot | 20 | 6 | – | 1 | 60 | R | autumn 1 |
| chard | Rainbow chard | 50 | 4 | – | 1 | 85 | L | autumn 1 |
| kale | Kale (au, wi) | 70 | 6 | – | 1 | 110 | L | autumn 1 |
| leek | Leek (au, wi) | 50 | 8 | – | 1 | 110 | A | autumn 1 |
| squash | Winter squash (+10 % in winter) | 60 | 10 | – | 1 | 150 | G | autumn 1 |
| dahlia | Dahlia | 45 | 8 | – | 1 | 100 | W | autumn 1 |
| aubergine | Aubergine | 20 | 5 | 5 | 1 | 60 | F | FL7 |
| sweetpotato | Sweet potato | 60 | 10 | – | 1 | 160 | R | FL7 |
| pumpkin | Pumpkin, giant | 100 | 13 | – | 1 | 320 | G | FL7 |
| artichoke | Artichoke | 30 | 8 | – | 1 | 160 | K | FL8 |
| grape | Grapes (trellis) | 60 | 10 | 3 | 1 | 80 | B | FL8 |
| cranberry | Cranberries | 240 | 7 | 5 | 2 | 75 | B | lake ferry project (the isle bog) |

Winter (outdoor winter crops grow only in winter; snow days count as watered):

| id | Name | Seed | Days | Regrow | Yield | Sell | Fam | Unlock |
|---|---|---|---|---|---|---|---|---|
| parsnip | Parsnip (+5 quality after a frost morning) | 30 | 7 | – | 1 | 80 | R | winter 1 |
| swede | Swede | 25 | 6 | – | 1 | 65 | R | winter 1 |
| winterlettuce | Winter lettuce | 35 | 6 | – | 1 | 80 | L | winter 1 |
| savoy | Savoy cabbage, giant | 70 | 11 | – | 1 | 190 | L | winter 1 |
| sprouts | Sprouts | 80 | 12 | 4 | 1 | 55 | L | winter 1 |
| snowpeas | Snow peas (trellis) | 50 | 8 | 3 | 1 | 35 | P | winter 1 |
| snowrose | Snow rose | 40 | 7 | – | 1 | 90 | W | winter 1 |
| forcedrhubarb | Forced rhubarb (under a 50-coin cloche) | 150 | 10 | – | 1 | 300 | K | halt seed shelf |
| logmushroom | Log mushrooms (sp, au, wi; on an oak / beech / maple log in shade; 6 harvests a log) | 100 | 7 | 4 | 2–4 | 45 | — | FL5 |

Also: **Clover** (cover crop, 10, any season but winter, 7 days, can't be sold, till it in for +35 soil). **Unique
seeds:** the Ostrander runner bean (Mabel heart 10) and night phlox (Pilar heart 10: white, opens after dark, a faint
glow in moonlight). **Greenhouse** (glasshouse project): 12 × 10 = 120 tiles, any crop in any season, no rain inside, no
heatwave effect, 6 tubs for orange / lemon / olive; the second bay adds 120.

**Orchard** (Tree Kit species; saplings from Pilar's nursery once the bridge is open; a clear 3 × 3; mature in 28 days;
1 fruit a day in its season, up to 3 waiting; quality rises a tier a year to Prize in year 4; storms knock an extra fruit
down): cherry (sp; 1,800; sells 80), plum (su; 1,800; 90), peach (su; 2,400; 140), orange (su / any in a tub; 2,500; 120),
apple (au; 2,000; 100), pear (au; 2,000; 110), walnut (au; 2,200; 95), olive (au / tub; 2,200; 70), lemon (tub only;
2,500; 110), berry hedge (su; 500; 25 × 2 a day), maple syrup tap (500 on a maple; 1 syrup every 7 days, every 4 from
winter 15 to spring 14; sells 200).

```json
// data/crops.json (one row; every row is written in round 1, the art follows season by season)
{ "tomato": { "name": "Tomato", "family": "F", "seasons": ["summer"],
  "seed": { "id": "tomato_seed", "price": 50, "shop": "feed_seed", "unlock": { "season": "summer" } },
  "days": 11, "regrow": 4, "yield": [1, 1], "extraChance": 0, "sell": 60,
  "giant": false, "trellis": false, "perennial": false, "soil": { "harvest": -6, "regrow": -2 },
  "heirloom": { "id": "tomato_striped", "name": "Striped tomato", "sellMul": 1.3 },
  "xp": 4, "look": { "stages": 5, "art": "tomato" } } }
```
`xp = max(1, round(sell / 15))` Farming XP per item harvested.

### 2.4 Weather and forecast — `js/sim/weather-day.js` on `biomekit/js/weather.js`

Larkfield does **not** roll its own weather. It uses the Biome Kit's pure module as it is (`forecast`, `weatherAt`,
`outlook`, `KINDS`; 28-day seasons already):

```js
import { forecast, outlook, weatherAt } from '<playground>/biomekit/js/weather.js';
// once per farm-year, from the farm seed (Worker and server alike):
const year = forecast({ biome: 'temperate_mixed', seed: farm.seed * 31 + farm.year, days: 112, startSeason: 'spring',
                        accuracyBonus: farm.forecastBonus });   // 0, 0.05 or 0.10 — kit addition in round 1
const today = fixups(year, farm)[dayIndex];   // Larkfield's fixed days, below
weatherAt(year, dayIndex + hour / 24)         // → { from, to, mix }: a storm can roll in at 15:00
outlook(year, dayIndex, 3)                    // TV / radio / journal / clock long-press
// wire to clients: { kind, next, mix, wet, snowCover, dryness, flash } — a few numbers, sent when they change
```

- **Kinds** (kit ids → player words, one table in `data/weather-words.json`): clear "Sunny", cloudy "Cloudy", rain
  "Rain", storm "Storm", fog "Fog", snow "Snow", heatwave "Heatwave", drought "Dry spell", windy "Windy".
- **Larkfield fixups** (`fixups(year, farm)`, pure, tested): spring 1 of year 1 is clear; days 1–3 of a new farm never
  rain (so the first watering lesson happens); festival days are never storm (made cloudy); the Ice Derby needs the lake
  frozen (winter 9–12 forced snow or cold cloudy). A changed day's forecast is changed the same way, so a forecast is
  never "wrong" because of a fixup. Round 1 checks over 5 seeds that `temperate_mixed` gives a real winter (≥ 6 snow
  days a winter) and warm summers (≥ 2 heatwave days); if not, the fixups nudge the season weights through a kit option.
- **Forecast honesty:** the kit's accuracy (84 % tomorrow, 78 % two days, 72 % three days) is "usually right". The radio
  mast and the fire lookout each add +5 % to every lead (kit addition: `accuracyBonus`, written by helper B with a kit
  test). Otto's heart-10 barometer adds a 4th "maybe" day. A wrong forecast gets a one-line apology on the next radio
  show ("Well, that rain went north of us").
- **Where the forecast is shown:** evening TV 19:00–23:00 and morning radio 06:00–09:00 (tomorrow + 3-day outlook: a
  glyph and one plain line each), the newspaper (Monday: the week ahead), the journal's Today page and a long-press on
  the clock pill. Never a HUD widget.
- **What weather does** (Larkfield's rules; the kit's crop damage numbers are not used — G18):

| Kind | Crops | Fishing | Foraging | Animals | Other |
|---|---|---|---|---|---|
| clear | normal | normal | normal | outside +8 | — |
| cloudy | normal | bites +5 % | normal | outside +8 | cloud shadows drift |
| rain | every outdoor tile watered (set at 06:00, so the soil is dark in the morning) | +15 %, rain fish | mushrooms +50 %, rain forage | keep in (outside −5) | outdoor market 30 % fewer shoppers |
| storm | watered; lightning (below) | +25 %, storm fish; ferry stops | fallen branches ×2 after | keep in (−10) | market stalls close (the covered hall stays open) |
| fog | normal | +20 %, rare ×1.5, fog fish | mushrooms +50 %, rare ×1.5, glints only 8 m | outside +4 | lifts by 11:00 |
| snow | winter crops watered; tilled tiles keep their tilling | ice fishing on the tarn after 3 snow days | winter forage | keep in (−5) | snow plough jobs; bicycle 0.8× |
| heatwave | a tile watered once is thirsty by 14:00 (soil lightens); thirsty at bed = −3 quality that day; watered again after 14:00, mulch or drip line = +2 on fruiting / gourds | −20 % at midday, +20 % mornings and evenings | −20 % | trough must be full (empty −15) | heat shimmer over roads |
| drought ("dry spell"; the kit starts it after ≥ 4 dry days) | crops as normal (you water them); empty tilled tiles revert after 1 day | the farm pond shrinks (−1 fish kind) | −30 % | — | cracked ground on dry fields |
| windy | no effect; fruit trees drop +1 fruit | cast ±20 %, bites −5 % | 3–6 fallen branches on the farm (kindling) | bees stay in | — |

- **Lightning** (storm days): 0–2 strikes on the farm between 12:00 and 22:00 (60 % one, 15 % two;
  T: `weather.lightningChance`). Target: the tallest tree in a random 24 × 24 m cell; never a crop, animal, building,
  vehicle or person. A struck tree becomes a fallen trunk + broken stump, gives 2 storm-split logs (already seasoned) and,
  3 days later, a ring of mushrooms. **Fruit trees** can be chosen only while `weather.lightningFruitTrees` is on
  (Settings → Game, default on) and no **lightning rod** (General Store, 800) stands within 10 m; a struck fruit tree
  drops its waiting fruit and gives no more that season, then regrows a full crown next season (G4). A strike within
  20 m flashes and shakes the camera a little ("Calm lightning" caps it); a message only if it hit the farm ("Lightning
  split the old pine by the pond").

```json
// data/weather.json (Larkfield's side; the kit's data/weather.json stays the kit's)
{ "biome": "temperate_mixed", "words": "weather-words.json", "waterMm": 4,
  "fixed": [ { "year": 1, "season": "spring", "day": 1, "kind": "clear" } ], "noRainFirstDays": 3,
  "festivalNever": ["storm"], "iceDerby": { "season": "winter", "days": [9, 12], "kinds": ["snow", "cloudy"] },
  "lightning": { "perStorm": [0.6, 0.15], "hours": [12, 22], "cell": 24, "rodRadius": 10 },
  "bonus": { "radio_mast": 0.05, "fire_lookout": 0.05 } }
```

### 2.5 Tools and equipment — `js/sim/tools.js`, `data/tools.json`

Three tiers that change *how* you work, upgraded overnight (you keep a loaner Basic, so nothing is blocked). Master needs
the matching skill at level 5 (hoe / can / scythe → Farming; axe / maul → Forestry; rod → Fishing).

| Tool | Basic (start) | Sturdy (2,000; FL3) | Master (10,000; FL7 + skill 5) | Where |
|---|---|---|---|---|
| Hoe | 1 tile | 1 × 3 ahead | 3 × 3 | Pike's Garage & Hardware |
| Watering can | 1 tile, holds 30 | 1 × 3, holds 60 | 3 × 3, holds 120 | Pike's |
| Axe | mature tree 8 swings; small stumps | 5 swings; any stump but ancient | 3 swings; big stumps; a giant crop in 1 | Pike's |
| Scythe | 1 tile; hay 50 % | 3-tile arc; hay 75 % | 3 × 3; hay 100 % | Pike's |
| Splitting maul | 4 swings a log | 2 swings; hold to split a stack | 1 swing | Pike's |
| Fishing rod | bobber only (gift, day 3) | tension +25 %, bait slot | tension +50 %, bait + lure, casts 30 % farther | Fergus's tackle shop |
| Ranch kit (pail, brush, shears) | one tier; comes with the first coop / barn | — | — | — |
| Seed bag | — | Feed & Seed 1,500 (FL4): 4 seed kinds, plants 1 × 3 on hold | — | Feed & Seed |

Refill the can at the farm well, the pond, the river or the greenhouse pump.

**Sprinklers** (Pike's; placed on a tile; water at 06:00; picked up and moved freely; don't run on snow days):
Sprinkler — 4 tiles (+ shape), 500, FL3 · Ring sprinkler — 8 (3 × 3 ring), 1,800, FL5 · Big sprinkler — 24 (5 × 5 ring),
6,000, FL8 · Drip line — a 10-tile row, counts as watered twice (no heat thirst), 2,500, FL9.

**Other placeables:** scarecrow (Feed & Seed 150; crows land beside it — décor and a perch, there is no crow damage),
chest (General Store 300, 36 slots), lightning rod (800), cloche (50), bee hive (Hugo, 1,000, FL5), path tiles (gravel 2,
flagstone 5 a tile), fence (10 per 2 m, gate 60), mushroom log (any placed log), maple tap (500).

```json
{ "hoe": { "tiers": [
  { "id": "basic", "area": [1, 1], "energy": 2 },
  { "id": "sturdy", "area": [1, 3], "energy": 3, "price": 2000, "unlock": { "farmLevel": 3 } },
  { "id": "master", "area": [3, 3], "energy": 4, "price": 10000, "unlock": { "farmLevel": 7, "skill": ["farming", 5] } } ],
  "shop": "pikes", "look": { "prop": "hoe", "tiers": ["wood", "iron", "steel"] } } }
```

### 2.6 Vehicles — `js/sim/vehicle.js`, `js/sim/trailer.js`, `js/sim/crates.js`, `data/vehicles.json`, `data/implements.json`

**Physics:** a small arcade model in pure JS shared by the sim and the client's prediction (no Rapier): a 2D bicycle
model (wheelbase, max steer, steer rate 3/s, speed falls off with steer) on the heightfield; pitch and roll from four
wheel heights are looks only (it never tips); acceleration, braking and top speed per vehicle × surface grip (tarmac 1,
gravel 0.9, grass 0.8, mud 0.55 — jeep and tractor 0.9 — sand 0.6); fixed step 1/30 s. **No fuel, no wear, no crash
damage.** Mud on the body after rain; a hose by the garage washes it (looks only).

**Point-and-go steering** (default on every device): the stick (or WASD) says *where* to drive; the vehicle turns toward
it at its steer rate; stick length = throttle; beyond 100° from the heading at under 3 m/s it reverses (reversing lights
show); release = gentle brake to a stop. Within 1 m of a road edge at speed a gentle pull toward the lane (tunable, off in
Classic). Settings → Controls → Driving: **Point and go** · **Classic** (W gas, S brake / reverse, A / D steer; pad RT /
LT). **Context button while driving:** Get out (stopped) · Hitch / Unhitch (near a tongue) · Lower / Raise (implement) ·
Load / Sell load (at a bed or a buyer's dock) · otherwise Horn. Holding it at speed brakes.

**Never hurt anyone** (rules in the sim, not the client): a bubble from the front bumper out to the stopping distance
(`v² / 2·brake + 1 m`), as wide as the vehicle + 0.6 m; people and animals in it step aside (crowd `avoidVelocity`, a
little hop-step); the vehicle's speed is capped so it can always stop 0.5 m short — **contact never happens** (a walker
who walks into a stopped car slides round it); an automatic friendly horn once per person when it had to slow sharply;
other vehicles: a soft bump, both slow, no damage; herds move off the road together (cows slowly, on purpose). Crops are
never crushed: non-tractor vehicles slow to walking pace over planted tiles and leave them alone.

| id | Vehicle | Price | Seats | Crates | Off-road | Top m/s | What it is for | Unlock |
|---|---|---|---|---|---|---|---|---|
| bicycle | Bicycle (front basket) | gift from Calvin, day 3 | 1 | 1 | farm tracks | 9 | the first trips to town | day 3 |
| hatchback | Abel's old hatchback (in the barn) | fix for 800 at Pike's | 4 | 4 | no | 20 | everyday trips, carrying friends | day 6 |
| pickup | Pickup truck (round lamps) | 12,000 | 2 | 8 (+12 trailer) | light | 18 | the market truck: stall days, Kettle drops | FL4 |
| jeep | Jeep (canvas top, spare wheel) | 9,000 | 4 | 3 (+12 trailer) | yes | 17 | far woods, the upper meadows, lake tracks | FL5 (+ upper road project for the meadows) |
| horse | Horse (needs the stable) | 5,000 | 1 | 2 saddlebags | everywhere incl. narrow trails | 12 | trails no car fits on | FL7 |
| boxtruck | Box truck | 30,000 | 2 | 30 | no | 15 | bulk: the City Depot and bulk contracts | FL9 + halt project |
| tractor | Tractor (old red open-cab; a cab version later) | 25,000 (−30 % with Calvin's heart-10 plans) | 1 (+1 step) | trailer only | yes | 8 | field work, no energy | FL6 |

Crates hold 24 items of one kind and quality (36 with Crate packer). You can carry one crate in your arms (walk 70 %).
Garage: 2 bays at the start; Garage extension 6,000 (FL5) → 4 bays; a machine shed comes with the tractor. A vehicle
stays exactly where you leave it; one left off the farm overnight is brought home (a journal line); one left on a road
overnight is moved to the verge.

**Tractor attachments** (one at a time; swapped at the machine shed or by walking up to one): Tiller 6,000 (FL6: tills a
3-wide strip; turns spent crops and clover in) · Wide tiller +8,000 (FL9: 5-wide) · Seeder 8,000 (FL6: plants 3-wide
from a 3-kind, 300-seed hopper; can spread compost on the same pass) · Waterer 9,000 (FL7: 3-wide; 150 tiles a tank;
refills at the pond or well in 3 s) · Harvester (pull-type) 15,000 (FL8: harvests a ripe 3-wide strip, regrowers stay;
a 200-item hopper empties into a hitched trailer or the bin) · Mower 5,000 (FL7: grass to hay at 100 %, into the silo) ·
Trailer 4,000 (FL5: 12 crates or 8 logs; hitches to tractor, pickup or jeep) · Log grapple 7,000 (FL7 + Forestry 4:
loads logs, stumps and fallen trees) · Snow plough 3,000 (FL9: clears farm paths; the town pays 300 on snow days for the
main roads before 10:00). Every implement applies the **same tile verbs** as the hand tools, once per tile its strip
crosses (one code path for crop rules).

**Trailers:** a one-axle follower; jack-knife capped at 80° (slows instead); reversing with a trailer is assisted (it
points where the stick points behind you). Hitch: reverse within 1.5 m of a tongue.

**Crates and selling from a vehicle:** crates are sim objects (`{ id, item, quality, count, at | in }`). Walk to a bed or
trailer and press Load; "Load all" appears beside the farm's packing shed. Park at a buyer's dock → "Sell load" opens that
buyer's shop on the Sell tab with the load first.

**Passengers (co-op):** Get in takes the driver seat if free, else the nearest free seat; a passenger's stick does
nothing, their action button is Change seat / Get out (under 2 m/s); their camera follows the vehicle; menus open freely.
Your dog rides in the passenger seat or the pickup bed, head out of the window.

```json
{ "pickup": { "name": "Pickup truck", "price": 12000, "seats": 2, "crates": 8, "offroad": "light", "speed": 18,
  "accel": 6, "brake": 9, "wheelbase": 3.2, "steerMax": 0.6, "hitch": [0, 0.5, -2.9], "bed": { "slots": 8 },
  "seatPoints": [[-0.4, 1.0, 0.3], [0.4, 1.0, 0.3]], "petSeat": "bed", "size": [5.4, 2.05],
  "unlock": { "farmLevel": 4 }, "shop": "pikes", "look": { "kit": "vehiclekit", "art": "pickup", "paints": ["sage", "cream", "red", "navy"] } } }
```

### 2.7 Forestry and firewood — `js/sim/forest.js`, `data/trees.json`

- **Where:** the farm's woodlot (east edge, ~60 trees), Haskett Wood (the Mill Road project opens its south half; the
  far half by jeep or horse), the Beacon Hill slopes, the edge of the upper meadows. Plantings follow the Biome Kit plans,
  so the species mix looks right. Tree Kit `STATES`: sapling → young → mature (ancient: special trees only).
- **Chop** (swings per §2.5; young trees take half and give half): the tree falls away from you; logs drop along the
  trunk; 50 % chance of a tree seed (acorn, cone, keys…; 100 % with Seedkeeper). **Stumps**: axe or log grapple → 1 log,
  tile cleared. On a forest spawn spot a sapling returns 14 days after the stump is gone (T: `forest.respawnDays`); on
  the farm nothing regrows unless you plant (seed → sapling 7 days → young 10 → mature 18 more; conifers 14, oaks 28).
- **The old oak** on the farm (ancient) can't be cut — it's Ezra's favourite; an ancient oak in the square is the
  festival tree.

| Tree Kit ids | Logs | Wood | Pieces per log · green · seasoned value | Notes |
|---|---|---|---|---|
| oak | 6 | hardwood | 5 · 15 · 25 | best firewood; mushroom logs |
| beech | 5 | hardwood | 5 · 14 · 24 | mushroom logs; beech nuts |
| maple, autumn_maple | 5 | hardwood | 4 · 13 · 22 | syrup tap |
| birch, silver_birch | 3 | light | 4 · 9 · 18 | bark = a kindling bundle (sells 40; halves the stove's wood that night) |
| aspen, poplar | 3 | light | 4 · 8 · 15 | fast growing |
| willow | 4 | light | 4 · 8 · 15 | by water |
| pine, fir, spruce, larch | 4–5 | softwood | 4 · 8 · 14 | cones (forage, kindling) |
| cedar | 5 | softwood | 4 · 10 · 20 | the Kettle wants smoking planks |
| fruit trees (if cut) | 2 | fruitwood | 4 · 20 · 35 | prized by the Kettle's smoker |
| dead_snag, dead_pine | 3 | dry | 4 · – · 18 | already seasoned |

- **Sawmill** (Amos, after the Mill Road project) buys raw logs: oak 60, beech 55, maple 55, cedar 50, birch 30,
  softwood 30, fruitwood 70; the bin pays 70 % of that. Amos sells saplings of every forest species.
- **Splitting:** the chopping block beside the **woodpile** (a lean-to holding 400 pieces; a second lean-to 2,000 coins).
  Drop logs by the block (carry 4 in your arms, or bring the trailer). 1 log → 4 pieces (oak, beech 5). The stack grows on
  screen in 10 steps.
- **Seasoning:** pieces split today are green; after 7 days in the pile they are seasoned (T: `forest.seasonDays`;
  Seasoner 4). The pile tracks batches; its card reads "Seasoned 120 · Drying 48 (ready Thursday)".
- **Bundles** of 10 pieces: price = 10 × piece value × index; seasoned bundles +40 % in autumn, +80 % in winter (T:
  `forest.autumnMul`, `forest.winterMul`); green bundles never get the bonus. Buyers: General Store, the orders board
  (neighbours, autumn / winter, +50 %), the bakery and the Kettle (fruitwood / oak contracts), the City Depot.
- **Heating:** light the farmhouse stove in the evening: it takes 6 seasoned pieces (or 10 green) for the night
  (T: `heat.seasonedPerNight`, `heat.greenPerNight`). A warm night = **Warm start**: +20 max energy for the day and the
  first meal gives +50 %. The windows glow and the chimney smokes. A cold night costs nothing ("A chilly night"). Big
  barn / big coop stoves: 4 pieces a night each; animals +4 contentment a winter day. A whole warm winter ≈ 168 seasoned
  pieces ≈ 42 logs — the autumn journal goal "Fill the woodpile before the snow".

```json
// data/trees.json
{ "oak": { "logs": 6, "wood": "hardwood", "firewood": { "pieces": 5, "green": 15, "seasoned": 25 },
  "regrow": { "seedToSapling": 7, "saplingToYoung": 10, "youngToMature": 28 },
  "seed": "acorn", "sawmill": 60, "mushroomLog": true, "tap": null } }
// woodpile state: { capacity: 400, batches: [{ species: 'oak', count: 40, splitDay: 31 }] }
// forest state: { felled: { treeId: day }, stumps: {...}, planted: [{ species, i, j, stage, day }] }
```

### 2.8 Animals — `js/sim/animals.js`, `data/animals.json`, `data/buildings.json`

- **Unlocks:** coop from summer 1 (FL5), barn from summer 15 (FL6). Spring stays about crops.
- **Buildings** (ordered at Hugo's building yard; built overnight; drawn by House Kit pieces on the farm's build plots):
  Coop 4,000 (4 spaces; feed hopper, water dish, ranch kit) → Big coop 10,000 (8, stove, incubator) → Deluxe coop 20,000
  (12, auto-feed, eggs into a crate) · Barn 6,000 (4; hay rack, trough, manure bin) → Big barn 12,000 (8, stove, rich
  compost) → Deluxe barn 25,000 (12, auto-feed, auto-water, a milking stall into a crate) · Stable 8,000 (2 horses) ·
  Silo 1,500 (240 hay; a second silo) · Bee hive 1,000 · Water trough 300.
- **Pasture:** any fenced grass joined to a building door. Each grass tile feeds one animal a day and regrows in 3 days
  (spring 2, autumn 5, none in winter).
- **Roaming:** animals walk out to pasture on fair days, ducks to the pond, chickens round the yard; they walk back in
  by themselves when rain starts or at dusk (with a dog or the Herder perk the doors close at 20:00). Movement on the
  Crowd Kit (`crowd.herd`, `steerMoves`; nobody walks through anybody; players `fixed`). No death, no sickness.

| id | Animal | Home | Buy | Adult in | Product | Every | Sell (Fair) | Large | Unlock |
|---|---|---|---|---|---|---|---|---|---|
| chicken | Chicken | coop | 400 | 7 days | Egg | 1 day | 25 | Large egg 40 (≥ 70) | FL5, summer 1 |
| duck | Duck | coop | 600 | 7 | Duck egg | 2 | 50 | Feather 100 (5 %) | FL5 |
| rabbit | Rabbit | big coop | 2,500 | 10 | Soft wool | 4 | 250 | — | FL8 |
| cow | Cow | barn | 1,500 | 14 | Milk | 1 | 60 | Large milk 90 | FL6, summer 15 |
| goat | Goat | barn | 2,000 | 12 | Goat milk | 2 | 110 | Large 160 | FL6 |
| sheep | Sheep | barn | 3,000 | 14 | Wool (shears) | 3 | 200 | — | FL7 |
| pig | Pig | big barn | 6,000 | 14 | Truffles (let out on a dry day) | 1 | 180 × 1–3 | — | FL8 |
| horse | Horse | stable | 5,000 | grown | a ride | — | — | — | FL7 |
| bees | Bee colony | hive | in the hive | — | Honey | 4 | 100 × flower bonus (tulip ×1.3; sunflower, lavender, snow rose ×1.5; fruit blossom ×2) | — | FL5 |

Animals are sold by **Ruben at the Feed & Seed pens**. Ezra gives you his old cow Clover at heart 8.

**Contentment** 0–100 (start 50): unfed −20 · empty water −10 (−15 in a heatwave) · petted +10 · brushed +5 (cow, goat,
horse, sheep, pig) · let out on a fair day +8 · left out in rain / snow −5, storm −10 · warm building on a winter night
+4 · a dog on the farm +2 · product collected the same day +2. Above 50 it drifts down 3 a day. Product tier: Fair below
40 ≤ Good < 70 ≤ Fine < 90 ≤ Prize. Shown by behaviour (hops, wags, lying in the sun) and words, never bars. **Hay:** 1 per
animal per day it doesn't graze (rain, snow, winter); from scything / mowing into the silo, or 50 at the Feed & Seed; a
winter for 12 barn animals ≈ 336 hay (the summer goal). **Babies:** a building toggle "Raise young": ≥ 2 adults, a free
space, both ≥ 70 → 3 % a night (T: `animals.birthChance`); eggs hatch in the big coop's incubator in 5 days; babies
follow a parent. **Selling** an animal: Ruben pays 50 % + 10 per point above 50, after a confirm in the game's own style.
**Chores scale:** ~2 real minutes at 8 animals; automation (silo + hopper, deluxe buildings, the dog) keeps it ~2 minutes
at 24.

```json
{ "cow": { "name": "Cow", "home": "barn", "price": 1500, "adultDays": 14, "brush": true, "grazes": true, "manure": 0.5,
  "product": { "id": "milk", "every": 1, "sell": 60, "big": { "id": "milk_large", "sell": 90, "min": 70 }, "tool": "pail" },
  "unlock": { "farmLevel": 6, "date": { "season": "summer", "day": 15 } },
  "look": { "kit": "faunakit", "art": "fa_cow", "baby": "calf" } } }
// per animal: { id, kind, name, born, adult, content: 62, today: { fed, water, pet, brush, out, collected }, home, pos }
```

### 2.9 Pets — `js/sim/pets.js`, `data/pets.json`

- **Where:** Ruben's **rescue corner** at the Feed & Seed pens; introduced in spring week 2; open all year; free
  adoption; the litter changes each season (24 animals, seeded; "Meet more" rolls 12 more, unlimited).
- **Limits:** one dog and one cat per player; at most 4 pets on a farm (T: `pets.dogsPerPlayer`, `pets.catsPerPlayer`,
  `pets.maxPerFarm`). Rehoming is allowed (Ruben takes the pet back kindly; no penalty).
- **Models** (G6): CC0 dog and cat models found and checked in round 2; variety from type, coat pattern and colour, size,
  eyes; fallback: the code-built pet kit (`faunakit/js/pets.js`). Types the data can name (plain words; no breed brand
  names): shepherd collie, retriever, labrador type, spaniel, wire terrier, scottie type, beagle-type hound, long hound,
  low herder, shaggy sheepdog, sled dog, spitz, snub-nosed, curly, big mastiff type, greyhound type, village mutt; cats:
  shorthair, longhair, big longhair, slim, colour-point, bob-tail, folded-ear. Coats: solid colours, black-and-tan,
  tricolour, merle, brindle, sable, spotted, white blaze and socks; tabbies, tuxedo, calico, tortoiseshell, points. True
  sizes (terrier ~0.3 m at the shoulder, big dog ~0.75 m, cats 0.23–0.3 m), readable through outline and silhouette.
- **Jobs:** the dog brings the animals in at dusk (doors close at 20:00 by themselves), digs up 1 forage item or dug find
  a day on the farm, gives farm animals +2 contentment; with Ruben's heart-10 whistle it herds them into the barn. The cat
  brings a small gift (a feather, a found coin 10–50) and makes the house cozy (+5 energy at waking). Pet it once a day
  (+pet friendship; no penalty if you don't).
- **Behaviour** (pure; Crowd Kit steering; companion formation `front`, game-standards §15): the dog ranges 3–6 m ahead
  and checks back, drops behind in doorways, never blocks the path; its talk menu: Pet · Sit · Stay here · Come · Play
  fetch; it rides with its head out of the window, chases ducks and songbirds (they scatter, never caught), rolls in mud
  after rain (muddy until brushed), jumps in the pond and shakes, begs while you cook, hides under the porch in storms,
  plays in snow. The cat follows half the time at a distance, ignores Sit half the time, sleeps on the bed / tractor seat
  / sunny fence post / warm car bonnet, stalks barn mice (they run off), kneads and purrs when petted, refuses vehicles,
  stays in when it rains.
- Personality: two traits from playful, calm, curious, brave, cuddly, independent, weighting the behaviours above.

```json
{ "id": "pet_7f3a", "species": "dog", "type": "low_herder", "coat": { "pattern": "bicolour", "base": "red", "second": "white" },
  "size": 0.32, "eyes": "brown", "traits": ["brave", "playful"], "name": "Biscuit", "collar": { "color": "teal", "tag": "bone" },
  "friend": 120, "owner": "p1", "model": { "src": "cc0", "id": "dog_a" } }
```

### 2.10 Fishing — `js/sim/fishing.js`, `data/fish.json`

**Spots:** the farm pond; the Brannock (town; the east bank after the bridge); Mill Pond (Mill Road); Stillwater Lake
shore and Fergus's pier; Heron Isle and the deep lake (ferry project); the upper meadows tarn (upper road project; ice
fishing after 3 snow days in a row); Haskett stream (jeep / horse).

**The catch (one button, phone-first):** (1) **Cast**: hold; a power arc fills (0–1 over 1.2 s, bouncing); release → the
bobber lands at power × rod range (Basic 12 m, Sturdy 14, Master 18; wind ±20 %). Farther = deeper = the spot's rarer
fish (each fish has a zone: near / mid / far). (2) **Wait** 3–15 s (bait −30 %; weather and time change it); nibbles
twitch the bobber — ignore them. (3) **Bite**: the bobber pulls under, pad rumble / phone vibrate, a splash; **tap within
0.7 s** (T: `fish.hookWindow`; a miss costs only time). (4) **Reel**: one tension bar is the only UI. Hold = reel in,
tension rises; let go = tension falls and the fish takes line. Runs spike tension by the fish's difficulty (strength =
difficulty / 100 × 0.6; every 3.5 − 2.5 × difficulty / 100 s; line 10 + difficulty / 5 m). Red for 1 s → the line slips
(only the bait is lost). Line at 0 → caught. Bar width: Basic 1.0, Sturdy 1.25, Master 1.5 (Steady hands +15 %).
(5) Quality from little time in the yellow + Fishing level. Keys Space / E; pad A; the same button all through.

**Bait / tackle** (Fergus; worms also at the General Store from day 3): worms 5 (−30 % wait), spinner 500 (rare ×1.3,
reused), fly 800 (river only, difficulty −15), Fergus's heart-10 lucky lure (the only lure Old Brass takes).

| id | Fish | Where | Seasons | Hours | Weather | Zone | Diff | Sell |
|---|---|---|---|---|---|---|---|---|
| perch | Perch | pond, lake | all | 06–20 | any | near | 15 | 40 |
| roach | Roach | river, pond | sp su au | 06–20 | any | near | 10 | 30 |
| bream | Bream | lake, mill pond | sp su | 06–14 | any | mid | 25 | 60 |
| carp | Carp | pond, mill pond | su au | any | any | mid | 35 | 80 |
| tench | Tench | pond | su | 18–02 | any | near | 30 | 75 |
| pike | Pike | river, lake | au wi | 06–18 | any | far | 60 | 180 |
| trout | Brown trout | stream, river | sp au | 06–12 | rain / cloudy | mid | 45 | 120 |
| brooktrout | Brook trout | stream | su | 06–10 | any | mid | 50 | 140 |
| grayling | Grayling | stream | au wi | 08–16 | fog | mid | 55 | 160 |
| eel | Eel | river, pond | su au | 20–02 | rain / storm | near | 55 | 150 |
| catfish | Catfish | river | su | 18–02 | storm | far | 70 | 260 |
| sunfish | Sunfish | pond | su | 10–18 | clear / heatwave | near | 10 | 35 |
| crayfish | Crayfish | river edge | sp su | 18–24 | any | near | 5 | 45 |
| salmon | River salmon | river | au | 06–18 | any | far | 65 | 220 |
| chub | Chub | river | all | 08–18 | any | mid | 20 | 50 |
| zander | Zander | lake (pier) | su au | 18–24 | windy | far | 55 | 190 |
| laketrout | Lake trout | deep lake (isle) | sp au | 06–12 | any | far | 50 | 160 |
| char | Lake char | tarn, deep lake | wi sp | 06–12 | snow / fog | far | 60 | 200 |
| whitefish | Whitefish | tarn (ice), deep lake | wi | 08–16 | snow | mid | 40 | 130 |
| burbot | Burbot | lake (pier) | wi | 18–02 | any | far | 55 | 170 |
| sturgeon | Old sturgeon | deep lake | su wi | 06–10 | fog | far | 85 | 600 |
| bleak | Bleak | lake shore | sp su | 08–18 | clear | near | 8 | 25 |
| rudd | Rudd | mill pond | su | 10–18 | clear | near | 15 | 45 |
| stormfish | Storm runner | where the river meets the lake | sp su au | any | storm | far | 80 | 500 |
| fogcarp | Ghost carp | mill pond | au | 20–02 | fog | mid | 70 | 450 |
| icepike | Ice pike | tarn (ice) | wi | 06–10 | snow | far | 85 | 650 |
| mussel | Lake mussel | isle shallows | sp su au | any | any | near | 10 | 60 |
| goldtench | Golden tench | farm pond | su | 20–24 | clear night, full moon | near | 75 | 800 |
| oldbrass | **Old Brass** (the lake's huge golden carp; a legend) | deep lake, lucky lure only | su | 05–07 | fog | far | 95 | 2,000 |
| junk | Old boot / tin can / soggy newspaper / driftwood | anywhere | all | any | any | near | 1 | 0 / 5 / kindling |

Junk 5 % (T: `fish.junkChance`). Each catch rolls a length and weight; the journal keeps the biggest of each (the
Regatta and the Ice Derby judge them). 30 real fish to collect.

### 2.11 Foraging and cooking — `js/sim/forage.js`, `js/sim/cooking.js`, `data/forage.json`, `data/recipes.json`

**Foraging:** fixed spawn spots per area, seeded per day, refilled each morning (per day: meadow & farm edges 6, Haskett
Wood 8, riverbank 5, Heron Isle 6, upper meadows 7; T: `forage.perArea.*`). A small glint within 16 m (8 in fog; Keen eye
+30 m). Pick = 0 energy, Foraging XP 3.

| Season | Meadow / farm edges | Haskett Wood | Riverbank | Heron Isle | Upper meadows |
|---|---|---|---|---|---|
| Spring | dandelion 25, wild garlic 40, spring onion 30, nettles 20 | morels 120 (rain ×1.5), fiddleheads 60, elderflower 50 | watercress 45, marsh marigold 35 | reed cuttings 15, gull feather 30 | wild thyme 40, alpine flowers 70 |
| Summer | wild berries 25, chamomile 35, poppy 40 | chanterelles 110, wild strawberries 50 | water mint 40, river pearl (rare) 400 | water lily (décor) 20, wild plums 45 | bilberries 55, wild rosemary 45 |
| Autumn | blackberries 30, rosehips 35, hazelnuts 40, sloes 35 | porcini 150, beech nuts 35, chestnuts 50, pine cones 5 | wild apples 40 | crab apples 30, isle cranberries 60 | cloudberries 130, hill mushrooms 140 |
| Winter | holly 40, winter roots 50, snowdrops 45 | pine cones 5, winter mushrooms 90, snow-split branches | frosted reeds (décor) 20 | driftwood (kindling), heron feather 60 | snow truffle (rare) 500, juniper 60 |

**Dug finds** (the hoe 1 % per tilled tile; the dog daily): old coin, clay pipe, horseshoe, glass bottle, arrowhead —
they go on Elsie's valley shelf in the library. **Lost things** (0.5 % a forage pick: a pocket watch, an old postcard)
belong to a townsperson and start a small request.

**Cooking:** the farmhouse stove takes recipes of up to 3 ingredients; the Cottage upgrade gives a full kitchen (5
ingredients, 2 dishes at once). Cooking takes 10 game minutes at the stove (the clock runs). Campfires by fishing spots
(lit with kindling) cook 2-ingredient recipes. **Staples** (General Store; G3): flour 15, sugar 12, oil 15, salt 5,
butter 30, yeast 10, rice 20, oats 10, cocoa 25, tea 15; cheese 60 and cream 40 once the creamery reopens (Solveig sells
them for 45 / 30). Staples are bought, never made.

**Effect rule:** every dish restores energy; some add **one** buff for the rest of the day (a new dish replaces the old
buff), written with numbers on the dish card. Dish quality = average ingredient quality (+1 tier from Cooking 8).

| id | Dish | Ingredients | Energy | Buff | Sell | Source |
|---|---|---|---|---|---|---|
| fried_egg | Fried egg | egg, oil | 30 | — | 50 | start |
| garden_salad | Garden salad | lettuce or spinach, any vegetable | 40 | — | 120 | start |
| baked_potato | Baked potato | potato, butter | 35 | — | 110 | start |
| grilled_fish | Grilled fish | any fish | 40 | — | fish × 1.4 | start |
| veg_soup | Vegetable soup | 2 vegetables | 50 | Warm: +10 % speed in snow | 150 | TV week 1 |
| omelette | Omelette | egg, milk, any vegetable | 60 | — | 200 | TV week 2 |
| porridge | Porridge | oats, milk | 45 | Steady: tool energy −10 % | 120 | TV week 3 |
| pancakes | Pancakes | flour, egg, milk | 70 | — | 240 | TV week 4 |
| jam_toast | Jam toast | flour, any jam or berry | 40 | — | 140 | TV spring |
| nettle_soup | Nettle soup | nettles, potato, onion | 55 | Steady | 180 | Mabel heart 4 |
| leek_potato_soup | Leek and potato soup | leek, potato, milk | 70 | Warm | 260 | Ezra letter |
| hearty_stew | Hearty stew | 3 vegetables, any mushroom | 90 | Hard worker: +20 max energy | 340 | Hugo letter |
| potato_bake | Potato bake | 2 potatoes, cheese, milk | 80 | — | 300 | Teodor heart 4 |
| mushroom_omelette | Mushroom omelette | egg, any mushroom | 65 | Keen nose: +1 forage spot an area today | 240 | Hollis letter |
| mushroom_toast | Mushroom toast | flour, any mushroom, butter | 55 | Keen nose | 220 | forager letter |
| herb_omelette | Herb omelette | egg, 2 wild herbs | 65 | Keen nose | 260 | forager letter |
| fish_stew | Fish stew | fish, potato, onion | 80 | Steady hands: tension +10 % | 300 | TV summer |
| fish_pie | Fish pie | fish, potato, milk, flour | 95 | Angler: rare fish ×1.2 | 380 | Fergus letter |
| campfire_trout | Campfire trout | any trout (campfire) | 50 | Angler | trout × 1.6 | Bram heart 4 |
| tomato_soup | Tomato soup | tomato, onion | 55 | — | 180 | TV summer |
| corn_chowder | Corn chowder | sweetcorn, milk, potato | 85 | Hard worker | 320 | TV summer |
| stuffed_pepper | Stuffed peppers | pepper, rice, onion | 65 | — | 260 | TV summer |
| chilli_pot | Chilli pot | chilli, beans, tomato | 90 | Warm: no tired slow-down for 2 h | 360 | Library |
| berry_tart | Berry tart | flour, any berry, egg | 60 | Light step: +10 % walk speed | 280 | Library |
| blueberry_pancakes | Blueberry pancakes | flour, egg, milk, blueberry | 85 | Light step | 330 | Otto heart 4 |
| strawberry_shortcake | Strawberry shortcake | strawberry, flour, cream, sugar | 75 | — | 360 | Delphine heart 4 |
| rhubarb_crumble | Rhubarb crumble | rhubarb, flour, butter, sugar | 80 | — | 380 | Agnes heart 4 |
| plum_cake | Plum cake | plum, flour, egg, sugar | 85 | — | 400 | Elsie heart 4 |
| apple_pie | Apple pie | apple, flour, egg, butter | 80 | Light step | 380 | Harvest Show prize |
| pumpkin_soup | Pumpkin soup | pumpkin, onion, milk | 90 | Warm | 420 | TV autumn |
| roast_roots | Roast roots | 3 root vegetables, oil | 75 | Steady | 300 | TV autumn |
| blackberry_jam | Blackberry jam | 3 blackberries, sugar | 30 | — | 160 | TV autumn |
| mushroom_risotto | Mushroom risotto | 2 mushrooms, rice, onion, goat milk | 100 | Keen nose | 450 | Library |
| smoked_fish | Cedar-smoked fish | fish, cedar firewood | 70 | Angler | fish × 2 | Kettle contract |
| honey_bread | Honey bread | honey, flour, yeast | 70 | — | 260 | Delphine heart 6 |
| honey_cake | Honey cake | honey, flour, egg | 85 | Sweet: animals +5 when petted | 420 | Library |
| maple_pancakes | Maple pancakes | maple syrup, flour, egg, milk | 110 | Hard worker | 520 | Library |
| cheese_toastie | Cheese toastie | cheese, flour, butter | 60 | — | 200 | creamery opening |
| scones | Scones | flour, milk, egg, butter | 60 | — | 220 | Delphine letter |
| winter_stew | Winter stew | parsnip, swede, leek, milk | 120 | Warm + Hard worker | 520 | TV winter |
| sprout_hash | Sprout hash | sprouts, potato, egg | 70 | Steady | 260 | TV winter |
| truffle_pasta | Truffle pasta | truffle, flour, egg | 100 | Lucky: +5 quality on harvests today | 900 | Library |
| roast_chestnuts | Roast chestnuts | 3 chestnuts (campfire) | 35 | Warm | 120 | Cider Pressing |
| hot_cocoa | Hot cocoa | cocoa, milk, sugar | 25 | Warm | 90 | Ice Derby |
| restoring_broth | Restoring broth | any vegetable, onion, salt | 120 | — | 200 | Iris heart 8 |
| lake_platter | Lake platter | 2 mussels or crayfish, 1 fish, lemon | 110 | Angler | 800 | Tamsin letter |

Recipe sources: 4 known at start; the Wednesday TV cooking show (one a week, in order); friends' letters and heart
levels; the library cooking shelf project (one a week, 12); festival prizes. Cooking XP 15 the first time, then 3. The
Kettle contracts pay +50 % for Fine+ dishes.

```json
{ "pancakes": { "name": "Pancakes", "needs": [{ "item": "flour" }, { "item": "egg" }, { "tag": "milk" }],
  "energy": 70, "buff": null, "sell": 240, "source": { "tv": 4 }, "slots": 3 } }
```

### 2.12 Economy, buyers and shops — `js/sim/economy.js`, `js/sim/shop.js`, `data/items.json`, `data/shops.json`

**Price today** = `base × qualityMul × index[item] × buyerMul × perkMul`, rounded to whole coins.
- **Daily index** per item (per family for unknown items): starts at 1.0; each night
  `index = clamp(index + 0.35 × (target − index) + noise(±0.06), 0.75, 1.40)`; target = 1.0 + season demand (squash
  +0.10 in winter, strawberries +0.15 in Seed Swap week, pumpkins +0.20 in Harvest Show week) (T: `econ.indexPull`,
  `econ.indexNoise`, `econ.indexMin`, `econ.indexMax`).
- **Glut:** items sold this week (Mon–Sun, all buyers but the City Depot) lose 1 % per 10 sold, floor 70 %
  (T: `econ.glutPer10`, `econ.glutFloor`); resets Monday; the chalkboard says "Market is full of radishes this week".
- **Shown in the world:** the radio (06:00–09:00, and the car radio: the 3 items up most and 2 down most, one line each)
  · the newspaper (a full price board for everything you've sold, with arrows; the week's Kettle wishes; the weather week)
  · the chalkboard outside the General Store (5 featured prices + the glut line) · item cards ("Sells for 76 today at the
  bin") · the journal's Prices page (a 14-day sparkline per item you've sold) · each shop's Sell tab. Nothing on the HUD.

| Buyer | Where / when | Pays (× base) | Limits | Needs |
|---|---|---|---|---|
| Shipping bin | the farm, any time, paid overnight | 1.00 × index | none | — |
| General Store / Feed & Seed counters | town, open hours, paid now | 1.00 × index | — | — |
| Saturday market stall | the square, Sat 09–15 | 1.30 on average (1.15–1.50 by variety, quality, crowd) | 4 crates (8 in the hall); ~30 items an hour (Regulars +30 %) | FL3 + market project; crates make a vehicle worth it |
| Market hall (covered) | Tue / Thu / Sat after the roof project | 1.20 | 8 crates; rain-proof | project |
| The Kettle contracts | a weekly list each Monday | 1.50 for Fine+, 1.25 Good, refuses Fair | 3–5 lines a week; deliver by vehicle Mon–Sat; a full week +10 % and +1 reputation (5 → bulk contracts that need the box truck) | kitchen project |
| Orders board | the post office cork board | 1.30–1.60 + friendship | 1–6 items, 3–7 days | — |
| City Depot (rail) | Larkfield Halt, Mon / Thu 08–12 | 1.15 flat, no glut, no index | unlimited; box truck only | halt project + box truck |
| Cosmo, the city buyer | halt stall, Thursdays 10–17 | 2.0 × for 3 named items this week | 10 of each | halt project |
| Sawmill | Mill Road | logs and firewood (§2.7) | — | Mill Road project |
| Solveig's creamery | the creamery door | milk and goat milk 1.20 | — | creamery project |
| Fergus | the tackle shop | fish 1.10 | — | — |

**Stall play:** drive crates to your stall spot and press the action button → the crates unpack onto the table.
Shoppers (Crowd Kit townsfolk and visitors) buy; each sale pops a small coin over the table. You can leave; the stall
sells until 15:00. Variety +3 % per kind on the table (max +15 %); quality +5 % per average tier; rain −30 % shoppers
outside the hall. Leftovers come home.

**Orders board:** 3 orders (4 with Regulars): a person, items, sometimes a quality minimum, coins 1.3–1.6 × value +
friendship, 3–7 days; new ones post overnight; deliver into the board's drop box or to the person.

**Shops and hours** (`data/shops.json`; lots and doors from the baked House Kit town; these hours override the preset's):

| id | Shop | Keeper(s) | Sells | Buys | Hours | Closed |
|---|---|---|---|---|---|---|
| general | Vance General Store | Teodor, Lottie | staples, ready food, worms, backpacks, chests, lightning rod, cloches, gravel sacks, kitchen and furniture, radios, gift wrap | anything at bin price | 08–18 (Wed 08–13) | Sun |
| feed_seed | Ostrander Feed & Seed | Mabel | crop seeds, clover, fertiliser, hay, feed, seed bag, scarecrow | crops at bin price | 07–17 | Sun |
| pens | Feed & Seed pens + rescue corner | Ruben | animals, ranch kit, troughs; pets (free) | animals | 08–17 | Sun |
| pikes | Pike's Garage & Hardware | Calvin | tool upgrades, sprinklers, vehicles, attachments, trailer, the car fix, vehicle paint | — | 08–18 | Sun |
| yard | Brennick Building Yard | Hugo | coop, barn, stable, silo, hives, lean-to, fences, house upgrades, garage extension | — | 07–17 | Sun |
| nursery | Brennick Nursery | Pilar | flower seeds, bouquets, rich compost, Prize feed, Quick grow; fruit saplings after the bridge | flowers | 08–17 | Sun |
| tackle | Dunmore Tackle & Boat Shed | Fergus, Wren | rod upgrades, bait, lures | fish | 09–17 | Mon |
| tailor | Quill's Tailoring | Roz | clothes, dyes (if the round-2 test passes), mending | wool | 10–18 | Sun, Mon |
| kettle | The Kettle (diner) | June | meals with buffs | contract goods | 07–15; suppers Thu–Sat 17–21 | Sun |
| bakery | Holloway Bakery | Delphine | bread, pies, cakes | — | 07–13 | Mon |
| inn | Sheaf & Lantern | Baxter | suppers, cider, cocoa | — | 11–24 (Mon 17–24) | — |
| sawmill | Greaves Sawmill | Amos, Tobin | forest saplings | logs, firewood | 06–17 | Sun |
| market | Saturday market / market hall | Margo | other stalls' goods | — | Sat 09–15 (+ Tue / Thu in the hall) | — |
| creamery | Larkfield Creamery (project) | Solveig | cheese, butter, cream | milk | 05–15 | Sun |
| halt | Larkfield Halt (project) | Gideon, Cosmo | the rare seed shelf | depot goods | 06:30–19 | — |

The street lamps project keeps the town's shops open until 20:00.

```json
{ "feed_seed": { "name": "Ostrander Feed & Seed", "lot": "feed-store", "keeper": "mabel",
  "hours": { "open": 7, "close": 17, "days": ["mon","tue","wed","thu","fri","sat"] },
  "stock": [ { "item": "radish_seed" }, { "item": "lettuce_seed", "unlock": { "farmLevel": 2 } } ],
  "buys": { "tags": ["crop"], "mul": 1.0 }, "deals": { "perDay": [1, 3], "off": [0.15, 0.30] }, "orders": true } }
// sim API: shop.view(shopId, player) → rows with reasons; shop.quote(op) → { coins, items, ok, why };
// shop.apply(op) does exactly what quote said (lessons rule 64); shop.undo(); shop.buyBack(visit)
```

```json
// data/items.json (one row) — every item a player can hold
{ "radish": { "name": "Radish", "kind": "crop", "tags": ["vegetable", "root", "spring"], "base": 40, "stack": 99,
  "gift": true, "eat": { "energy": 10 }, "icon": "radish", "family": "R" } }
```

**Money sinks** (year 1 if everything were bought): seeds and fertiliser ~40,000 · tool upgrades ~42,000 · sprinklers
~25,000 · animals and buildings ~35,000 · vehicles ~80,000 · house ~35,000 · town projects ~70,000 · orchard ~12,000 ·
clothes, furniture, pet things ~10,000 → **~350,000** against **~180,000** of income. Year 1 forces choices on purpose.

**House upgrades** (Hugo): Farmhouse (start: bed, small stove, TV, radio, fridge 36) → Cottage 10,000, FL4 (full
kitchen, fireplace, fridge 72, 4 guest beds for co-op) → Farmhouse with porch 25,000, FL8 (porch seat, cellar: stored
roots +10 % in winter, mudroom) · Garage extension 6,000, FL5.

**Balance targets** (Fair–Good mix, a player who plays every day): start 500 coins, 15 radish seeds, 9 tilled tiles,
house, bin, hoe / can / axe / scythe. Week 1 ≈ 2,000 in and ≈ 1,950 out (ends ~550 coins, ~40 tiles, a car). Spring
~18,000 (FL5) · summer ~45,000 (FL7) · autumn ~75,000 (FL9) · winter ~40,000 (FL10) → **~180,000**; year 2 ~400,000.
Tested by `tools/season-bot.mjs` + `tests/sim/economy.test.mjs`: the average bot lands each season within ±25 %; a lazy
bot (half the watering) reaches FL5 by summer 14; nothing buyable stays out of reach more than one season after it
unlocks; an idle bot reaches < 20 % of the targets.

### 2.13 Skills and perks — `js/sim/skills.js`, `data/skills.json`

Seven skills (G2), levels 1–10, **per player**. XP to reach a level (cumulative): L2 100 · L3 250 · L4 450 · L5 700 ·
L6 1,000 · L7 1,400 · L8 1,900 · L9 2,500 · L10 3,200 (T: `skills.curve`). Year-1 aim: the main skill L8–9, others L4–7.

XP: Farming = the crop's xp per item harvested · Forestry = 6 per mature tree, 2 per stump, 1 per log split · Ranching =
2 per pet, 1 per brush, 2 per product · Fishing = 3 + difficulty / 5 per fish · Foraging = 3 per pick · Cooking = 15 the
first time, 3 after · Trade = 2 per 100 coins sold through the stall, hall, orders, contracts, depot or Cosmo (never the
bin).

Small automatic gains every level: Farming +1.5 quality score · Forestry axe / maul energy −2 % · Ranching +1
contentment a day per petted animal · Fishing reel speed +2 % · Foraging glint range +1 m · Cooking dish energy +2 % ·
Trade stall price +0.5 %. (+2 max energy at 5 and 10 for Farming, Forestry, Ranching, Foraging, Cooking.)

**Perks:** at levels 3, 6 and 9 the end-of-day summary offers two cards with the numbers written out; a perk can be
changed once a season at the library perk desk for 1,000 coins (after the library shelf project).

| Skill | Lv | Option A | Option B |
|---|---|---|---|
| Farming | 3 | Market eye: crops sell +10 % | Quick hands: hoe and watering energy −25 % |
| | 6 | Green thumb: quality score +8 | Swift growth: crops grow 10 % faster (≥ 7-day crops at least 1 day) |
| | 9 | Big harvest: +10 % chance of an extra crop | Giant grower: giant chance ×3 |
| Forestry | 3 | Woodsman: +1 log a tree | Light swing: axe and maul energy −30 % |
| | 6 | Seasoner: firewood seasons in 4 days | Seedkeeper: felled trees always drop a seed; saplings 25 % faster |
| | 9 | Warm house: the stove burns 30 % less; Warm start +30 | Timber trade: logs and firewood sell +25 % |
| Ranching | 3 | Gentle touch: every animal +5 a day | Herder: animals go in at dusk and doors close themselves |
| | 6 | Fine produce: 25 % a product is a tier better | Breeder: births ×2, babies grow 30 % faster |
| | 9 | Ranch brand: animal products +20 % | Busy hives: honey every 3 days; 10 % double products |
| Fishing | 3 | Steady hands: tension bar 15 % wider | Patient: bites 25 % sooner |
| | 6 | Angler's luck: rare fish ×1.5 | Fishmonger: fish sell +20 % |
| | 9 | Double hook: 10 % two fish | Master caster: fish a tier better |
| Foraging | 3 | Keen eye: glints 30 m farther; +1 spot an area | Light step: +8 % walk speed off roads |
| | 6 | Gatherer: 20 % double pick | Mushroom sense: mushrooms ×2 in rain and fog |
| | 9 | Botanist: forage always Fine or better | Wild seeds: 15 % a pick also gives 5 seasonal seeds |
| Cooking | 3 | Hearty: dishes +20 % energy | Quick cook: no game time; 15 % keep an ingredient |
| | 6 | Lasting flavour: buffs last until 12:00 the next day | Chef's table: cooked food sells +25 % |
| | 9 | Double serving: 20 % two dishes | Signature dish: pick one; its buff is doubled |
| Trade | 3 | Crate packer: crates hold 36 | Smooth driver: vehicles +10 % speed; tractor work +15 % |
| | 6 | Haggler: stall prices +10 % | Regulars: stalls sell 30 % faster; +1 order on the board |
| | 9 | Wholesaler: the City Depot pays +10 % | Good name: contracts +15 % and accept one tier lower |

Level 10: a trophy on the farmhouse wall and a looks-only clothing piece (straw hat, logger's cap, ranch boots, fishing
vest, forager's satchel, apron, driving gloves).

```json
{ "farming": { "name": "Farming", "perks": { "3": ["market_eye", "quick_hands"], "6": ["green_thumb", "swift_growth"], "9": ["big_harvest", "giant_grower"] },
  "perLevel": { "qualityScore": 1.5 }, "energyAt": { "5": 2, "10": 2 } } }
```

### 2.14 Farm Level and the unlock timeline — `js/sim/farm-level.js`, `data/farm-level.json`, `data/milestones.json`

**Farm points:** 1 per 25 coins earned (all buyers; T: `farm.pointsPerCoins`) + milestones (first harvest 50, first sale
25, first fish 25, first animal 50, first giant crop 100, each town project 200, each festival attended 50, every 10 fish
kinds 50 …). Shared by the farm in co-op. A level arrives when it has its points **and** its earliest day has come ("Farm
Level 3 arrives on Monday"); if the day comes without the points nothing happens — the player keeps earning.

| FL | Points | Earliest day | Opens |
|---|---|---|---|
| 1 | 0 | sp 1 | field, bin, start tools |
| 2 | 150 | sp 3 | lettuce, garlic, peas; foraging spots on the map |
| 3 | 400 | sp 8 | your market stall, Sturdy tools, Sprinkler, onion, cauliflower, cabbage |
| 4 | 800 | sp 15 | pickup, chilli / beans (summer), Cottage, Seed bag, Grow feed, soil words |
| 5 | 1,400 | sp 22 | Ring sprinkler, jeep, trailer, hives, coop (summer 1), log mushrooms, melon / sweetcorn, Garage extension |
| 6 | 2,200 | su 8 | tractor + tiller + seeder, barn (summer 15), asparagus, blueberries, soil map |
| 7 | 3,200 | su 22 | waterer, mower, log grapple, stable + horse, sheep, Master tools, aubergine / sweet potato / pumpkin |
| 8 | 4,400 | au 8 | harvester, Big sprinkler, rabbits, pigs, Prize feed, Quick grow, artichoke, grapes, porch house |
| 9 | 5,800 | au 22 | box truck (with the halt), wide tiller, drip line, snow plough |
| 10 | 7,500 | wi 15 | second glasshouse bay project, the farm sign, a year-2 seed preview |
| 11–15 | 9,500 / 12,000 / 15,000 / 18,500 / 22,500 | year 2+ | big projects, the heirloom catalogue, Ezra's Coldwell orchard field |

### 2.15 Introductions: never too much at once — `js/sim/intro.js`, `data/intros.json`

At most **one** new thing a day (T: `intro.perDay`), in the morning, as one short line from a person or a letter + a
journal page. Unlocks that land together queue up.

| Day | Introduction | Through |
|---|---|---|
| sp 1 | Arrival; till, plant radish, water, the bin, bed | Agnes walks you up the lane (4 short lines); Ezra waves from his fence |
| sp 2 | The Feed & Seed; the evening TV forecast | Mabel's letter; the TV glows at 19:00 |
| sp 3 | Fishing (Basic rod + 10 worms); the bicycle; FL2 | Fergus at the farm pond; Calvin's bicycle ("pay me in sweetcorn") |
| sp 4 | The town project board: Clear the Mill Road | Agnes's letter |
| sp 5 | First harvest → quality ribbons; the kitchen (4 recipes) | the harvest pop + a note on the fridge |
| sp 6 | The Saturday market (watch it; your stall at FL3); Abel's old car can be fixed (800) | Calvin waves you over |
| sp 7 | Foraging walk; the woodpile and maul; the Sunday recap letter | Hollis; Amos leaves the maul |
| sp w2 | FL3: stall, Sturdy upgrades, Sprinkler; the orders board; the rescue corner | one a day |
| sp w3 | FL4: pickup, Cottage, Seed bag, soil words; the Seed Swap Fair (sp 12) | |
| sp w4 | FL5: Ring sprinkler, jeep, trailer, bees; "the coop comes in summer"; Blossom Walk (sp 26) | |
| su w1 | summer seeds; coop + chickens / ducks; heat rules (the first heat spell: a radio warning + a one-line tip) | |
| su w2 | FL6: tractor, tiller, seeder; the newspaper's full board; Lake Regatta (su 12) | |
| su w3 | the barn: cows, goats; hay and the silo; the Kettle kitchen project | |
| su w4 | FL7: waterer, mower, stable / horse, Master tools; Lantern Night (su 26) | |
| au w1 | autumn seeds; firewood demand; "Fill the woodpile before the snow" | |
| au w2 | FL8: harvester, Big sprinkler, pigs / rabbits, Prize feed; Harvest Show (au 12) | |
| au w3 | Kettle contracts (if built); the school bus project | |
| au w4 | FL9: box truck (needs the halt), drip line; Cider Pressing & Barn Dance (au 26) | |
| wi w1 | the stove, ice fishing, snow plough jobs, winter crops | |
| wi w2–4 | FL10; Ice Derby (wi 12); Long Night Market (wi 26); the year-review letter (wi 28) | |

### 2.16 Town projects — `js/sim/projects.js`, `data/projects.json`

Funded with **coins + goods + sometimes a task** at the council hall board (goods into the drop box or a crate left at
the hall; coins from anywhere through the Town projects screen). At most 4 open at once (T: `projects.maxOpen`); the rest
wait in "Coming up" (names only). After full funding, **3 days of builders** on site (House Kit scaffolding), then a short
opening scene the next morning. Each project has a plaque with every contributor's name (co-op). An opening changes the
world's **state layer** (a barrier removed, a crossing opened, a building's "after" look), never the bake.

| # | id | Project | Coins | Goods | Task | Opens | Needs | Year-1 aim |
|---|---|---|---|---|---|---|---|---|
| 1 | mill_road | Clear the Mill Road | 500 | 20 logs | — | Mill Road, south Haskett Wood, Mill Pond, Amos's sawmill as a buyer | — | sp w1–2 |
| 2 | saturday_market | Reopen the Saturday market | 1,500 | 5 spring crops × 5 | set out tables with Margo (talk to 3 stallholders) | your stall (FL3), more shoppers, Margo's price board | 1 | sp w2 |
| 3 | radio_mast | Fix the radio mast | 3,000 | — | carry 3 crates of parts from Pike's to Beacon Hill | the radio market report, forecast +5 %, Lottie's Valley Hour | 1 | sp w3 |
| 4 | river_bridge | Rebuild the river bridge | 6,000 | 40 logs, 20 firewood bundles | — | the east bank: Orchard Rise (Mirela, hives), fruit saplings at the nursery, east river fishing, the road to the halt | 1 | sp w4 |
| 5 | flower_clock | Replant the flower clock and community garden | 2,500 | 1 of every spring crop + 20 flowers | plant the first bed with Pilar | the seed swap table (5 of a crop → an heirloom seed of another), strawberry seed, the clock in bloom | 2 | su w1 |
| 6 | kettle_kitchen | A new kitchen for the Kettle | 8,000 | 30 eggs, 20 milk, 40 vegetables | — | Kettle contracts, suppers Thu–Sat, 12 dishes to eat | 4 | su w3 |
| 7 | glasshouse | Restore the old glasshouse (on the farm) | 15,000 | 50 logs, 10 crop kinds × 3 | — | the greenhouse: 120 tiles + 6 tubs | 4, FL6 | su w4–au w1 |
| 8 | rail_halt | Reopen Larkfield Halt | 20,000 | 100 crops, Good or better | — | Gideon, Cosmo, the City Depot, the rare seed shelf, festival visitors by train | 3, 4 | au w2 |
| 9 | creamery | Restore the creamery | 9,000 | 20 milk, 20 logs | — | Solveig; milk ×1.20 at her door; cheese, butter, cream cheaper | 6 | au |
| 10 | school_bus | Get the school bus running | 7,000 | — | — | Calvin's bus: free rides between the farm gate, the square, the lake and the halt, 4 times a day; Nell's and Bram's arcs can finish | 2 | au |
| 11 | library_shelf | A cooking shelf at the library | 6,000 | 20 different forage | return 3 overdue books found round town | 12 recipe books (1 a week), the perk desk | 3 | au |
| 12 | fire_lookout | Fire lookout on the ridge | 5,000 | 20 logs, 10 seasoned bundles | climb it once with Hollis | forecast +5 %, a storm warning the night before, forage spots on the map | 1, 4 | au |
| 13 | street_lamps | Street lamps round the square | 10,000 | — | — | shops open until 20:00, Friday music at the bandstand | 2 | wi |
| 14 | upper_road | Mend the upper meadows road | 18,000 | 50 logs, 20 sacks of gravel (General Store, 50 each — bought, not mined) | — | the upper meadows, the tarn (ice fishing), the hot spring (+30 energy once a day), hill forage | 4, a jeep owned | wi |
| 15 | lake_ferry | Mend the lake ferry | 25,000 | 40 fish, 20 logs | bring planks and rope with Fergus | Heron Isle: Tamsin, the heronry, isle forage, deep-lake fishing, cranberry seed | 3 | year 2 sp |
| 16 | market_hall | Mend the market hall roof | 30,000 | 10 crates of mixed Good+ produce | — | the covered market Tue / Thu / Sat, red cabbage seed, the gallery | 2, 8 | year 2 |
| 17 | dance_hall | Reopen the dance hall | 12,000 | 30 firewood bundles, 20 logs | find 3 players for Felix's band | Felix; Saturday film nights; the barn-dance band at festivals | 13 | year 2 |
| 18 | crier_press | A new press for the Crier | 6,000 | — | deliver the first edition (5 stops, by car) | a daily paper, classified ads (people sell rare items) | 3 | year 2 |
| 19 | animal_clinic | Ruben's animal clinic | 9,000 | 20 milk, 20 eggs | — | births +50 %, more pet types in the rescue corner, check-ups in words | 4 | year 2 |
| 20 | glasshouse_bay2 | Second glasshouse bay | 30,000 | 80 logs | — | +120 greenhouse tiles | 7, FL10 | year 1 end / year 2 |
| 21 | valley_fair | The Valley Fair | 60,000 | 1 Prize item of every crop family | — | the year-end festival grows; the valley sign; a thank-you scene with everyone you've met | 8, 15, 16 | year 2–3 |

```
1 Mill Road ─┬─ 2 Saturday market ─┬─ 5 Flower clock
             │                     ├─ 10 School bus
             │                     ├─ 13 Street lamps ── 17 Dance hall
             │                     └─ 16 Market hall (needs 8) ─────┐
             ├─ 3 Radio mast ─┬─ 11 Library shelf                   │
             │                ├─ 18 Crier press                     │
             │                ├─ 15 Lake ferry ─────────────────────┼─ 21 Valley Fair
             │                └─ 8 Rail halt (needs 4) ─────────────┘
             └─ 4 River bridge ─┬─ 6 Kettle kitchen ─ 9 Creamery
                                ├─ 7 Glasshouse ─ 20 Second bay
                                ├─ 12 Fire lookout
                                ├─ 14 Upper road (jeep)
                                └─ 19 Animal clinic
```
Year-1 projects 1–14 ≈ 115,000 if all done; a typical player finishes 1–10 (~75,000).

```json
{ "river_bridge": { "name": "Rebuild the river bridge", "coins": 6000,
  "goods": [ { "tag": "log", "count": 40 }, { "id": "firewood_bundle", "count": 20 } ],
  "task": null, "needs": ["mill_road"], "farmLevel": 1, "buildDays": 3, "site": "bridge_east",
  "opens": { "areas": ["orchard_rise", "east_bank"], "people": ["mirela"], "crossings": ["bridge_east"],
             "features": ["saplings"], "looks": { "bridge_east": "after" } }, "plaque": true } }
```

### 2.17 People, friendship and needs — `js/sim/people.js`, `js/sim/gifts.js`, `js/sim/mood.js`, `data/people.json`, `data/relations.json`

**The cast:** 25 core townsfolk + 6 who arrive with projects = **31 named people**; market days add 4–8 unnamed visitors
(crowd-template looks, one ambient line each, no friendship). Adults and teens only (G5). Couples are already married;
nobody courts on screen; no romance anywhere.

| # | Person | Age | Role (home) | Arrives |
|---|---|---|---|---|
| 1 | Agnes Thornbury | 68 | postmistress, council chair (flat above the post office) | start |
| 2 | Teodor Vance | 52 | General Store | start |
| 3 | Lottie Vance | 19 | the store's radio counter; helps Otto | start |
| 4 | Mabel Ostrander | 61 | Feed & Seed | start |
| 5 | Ruben Ostrander | 34 | rancher; the pens; the rescue corner | start |
| 6 | Dr Iris Kemble | 45 | the valley clinic | start |
| 7 | Calvin Pike | 39 | Pike's Garage & Hardware | start |
| 8 | June Pike | 37 | the Kettle diner | start |
| 9 | Bram Pike | 16 | school; fishing, rafts | start |
| 10 | Elsie Marchbank | 72 | the library; valley historian | start |
| 11 | Nell Ashdown | 29 | upper-school teacher | start |
| 12 | Hugo Brennick | 47 | builder (every project, your buildings) | start |
| 13 | Pilar Brennick | 44 | florist and nursery | start |
| 14 | Otto Fairweather | 58 | radio operator and forecaster, Beacon Hill | start |
| 15 | Roz Quill | 33 | tailor and dyer | start |
| 16 | Fergus Dunmore | 64 | fisherman; tackle shop; the beached ferry | start |
| 17 | Wren Dunmore | 24 | apprentice boatbuilder; bird counter | start |
| 18 | Baxter Holloway | 41 | innkeeper, the Sheaf & Lantern | start |
| 19 | Delphine Holloway | 40 | baker | start |
| 20 | Amos Greaves | 55 | sawmill | start |
| 21 | Tobin Greaves | 27 | sawmill hand, woodcarver | start |
| 22 | Margo Lindqvist | 50 | the Saturday market and the market hall | start |
| 23 | Ezra Coldwell | 80 | the farmer next door; your mentor | start |
| 24 | Anjali Mehra | 31 | editor of the *Valley Crier* | start |
| 25 | Hollis Reyes | 36 | forest ranger, Haskett Wood | start |
| 26 | Gideon Hale | 60 | stationmaster | rail halt |
| 27 | Cosmo Varga | 45 | city buyer (Thursdays) | rail halt |
| 28 | Solveig Brandt | 38 | cheesemaker | creamery |
| 29 | Mirela Tosh | 46 | beekeeper and orchardist | river bridge |
| 30 | Felix Okafor | 30 | bandleader, projectionist | dance hall |
| 31 | Tamsin Wick | 74 | painter on Heron Isle | lake ferry |

Each person's full sheet — traits, sliders, loved / liked / disliked gifts, schedule, relations, the heart-event arc at
levels 2 / 4 / 6 / 8 / 10, and the Tabard look — is in `brainstorm-people.md` §2.6–2.7. **Builders copy it into
`data/people.json` with these fixes:** birthdays from §2.18; item ids re-mapped to the canonical lists in §2.3 / §2.10 /
§2.11 ("brook trout" → `brooktrout`, "green beans" → `beans`, "Old Brass" → `oldbrass`; cheese and butter are buyable
after the creamery); "Friday's paper" → Thursday's; Teodor drives his own van to restock; schedules name the places in
`data/world/places.json`; the weather words are the kit ids (`clear`, `cloudy`, …). **Traits** are behaviour ids, never
flavour: `early_bird` / `night_owl` (±1.5 h), `homebody` / `outdoorsy`, `gossip`, `green_thumb`, `animal_lover`,
`foodie`, `thrifty` (haggles: shop prices ±), `competitive`, `sentimental`, `proud` / `stubborn`, `shy`, topic traits
(`tinkerer`, `artistic`, `bookworm`, `storyteller`, `organiser`), `worrier`, `generous`.

```json
{ "id": "agnes", "name": "Agnes Thornbury", "short": "Agnes", "pronouns": "she", "age": 68,
  "job": "postmistress", "shop": null, "home": "post_office.flat", "arrives": null,
  "traits": ["organiser", "proud", "kind", "early_bird"],
  "sliders": { "warmth": 0.6, "energy": 0.7, "tidiness": 0.95, "curiosity": 0.6, "humour": 0.4, "patience": 0.5 },
  "weather": { "likes": ["clear", "snow"], "dislikes": ["heatwave", "storm"] },
  "gifts": { "loved": ["rhubarb_crumble", "sweet_pea", "plum_cake"], "liked": ["strawberry", "honey", "apple_pie", "lavender"],
             "disliked": ["carp", "wild_garlic", "junk"] },
  "birthday": { "season": "spring", "day": 4 }, "schedule": "agnes", "arc": "agnes",
  "look": { "body": "female", "fit": "elder", "skin": "#f0c9a8", "hair": { "id": "set_curls", "color": "#c9c6c2" },
            "items": ["cardigan_twinset@lavender", "skirt_tweed", "shoes_court", "glasses_halfmoon"],
            "round1": { "outfit": "cloth", "hair": "bun" } } }
```
(`look.round1` is the stand-in from today's Tabard parts until the round-2 clothing exists.)

**Friendship:** 10 levels shown as hearts (5 hearts with halves and "6 / 10"). Bands: 0 Stranger · 1–2 Acquaintance ·
3–4 Neighbour · 5–6 Friend · 7–8 Good friend · 9–10 Close friend. Points per level 60, 80, 100 … 240 (1,500 in all;
T: `friend.levelPoints`). **Per player** in co-op.

| Action | Points |
|---|---|
| First talk of the day | +8 (`shy` ×0.7 until level 2; `proud` / `stubborn` ×0.8 until level 3) |
| Chat topic answered (one a day) | +6 good / +2 neutral / −2 poor (scored by their traits) |
| Gift loved / liked / neutral / disliked | +60 / +25 / +8 / −15; birthday ×3; Prize +25 %, Fine +10 % |
| Same item again within 7 days | ×0.5, then ×0.25 (they say so) |
| Request done | +40 to +80 (late: half; refusing costs nothing) |
| Heart event seen | +30 |
| Festival: talked there / joined their contest | +15 / +25 |
| Petting their pet, helping their animals | +5 |
| Missed their birthday after being told | −20 once |
| Bumped by a tool / vehicle / sprinkler spray | −5 / −10 / −3, at most once an hour; never for what you couldn't see |
| Not talked to for 7+ days (only above level 4) | −2 a day, **never below the start of the current level** (no lost hearts) |

**Gifts:** 2 a week per person (resets Monday), at most 1 a day; birthday gifts don't count. Hold an item and Talk →
"Give the brook trout" / "Just chat" (a tap that opened the dialog never answers it). Reaction = a gesture + a line naming
the item. Each person keeps a gift log (the last 20) and **known likes** — written onto their journal page the first time
you learn a tier ("Loves: plum cake ✓"); lines call back to memorable gifts. `generous` people and anyone at level 6+ may
leave a gift at your door once a week, from their own work.

**Requests:** the post office cork board (2–4 a day from Agnes: fetch, fix, deliver, drive, find), each with a giver, a
reward (coins + friendship + sometimes an item) and a gentle deadline (it just comes down). Personal asks at levels 1 / 3
/ 5 / 7 / 9 (heart events at 2 / 4 / 6 / 8 / 10). A pixel envelope over the board when there are new ones; never a
floating name tag.

**Needs and mood ("Sims-like", owner ruling 15):** three hidden needs 0–1, simulated hourly — **energy** (work, sleep,
meals), **social** (chatting with friends or you; `homebody` falls slower), **comfort** (warm, dry, fed). **Mood** =
weighted needs + weather likes + recent events → cheerful · content · fine · low · cross. Mood shifts the schedule (low →
home an hour early; cheerful → an extra stop at the square or the lake), walk speed ×0.9–1.1, posture (head down / brisk
arms), the first line's pool and expression, gift points ±10 %, and whether they stop to chat with others. **The player
sees body language only — no bars.** The journal's person page shows one mood word and a reason ("Low: the rain spoiled
her dye vats"). A small pixel thought icon (a raincloud, a music note, a heart, a sweat drop) shows over a person within
6 m for 2 s, one at a time on screen.

**Life between people:** directional warmth / trust / familiarity per pair (`data/relations.json`; the Lingo
`relations.js` factors). People who share a place may stop and talk (talk loop + gestures; drawn, never captioned);
friends sit together at the Kettle; Calvin and Hugo play darts at the inn. **Listen in:** stand within 3 m of two people
chatting for 2 s → a small "…" beside them; Talk plays a 2–4-line overheard exchange from a Larkfield topic file for the
Conversations engine (target 160 topics). **Gossip:** news (you won the Harvest Show, a project opened, you gave Lottie a
melon) spreads from witnesses one hop a day through `gossip` people (June, Anjali, Agnes), slower through others; whoever
heard it gets matching lines for 5 days.

### 2.18 Schedules on House Kit anchors — `js/sim/schedule.js`, `data/schedules.json`, `data/world/places.json`

- The baked town is House Kit `planSettlement` output (§5.2). Its **lots** (id, role, hours, staff) and typed **anchors**
  (`door, home, work, stall, deliver, parking, sit, chat, water, animals, field, ship, mail, notice, stable, watch,
  patrol`) are copied at bake time into `data/world/places.json` under Larkfield place ids:
  `place → { lot, door, spots: { spot → anchorId | interiorSpot } }`. Interior spots (counter, booth, armchair, bed,
  workbench, stove) come from `data/interiors/<kind>.json`, because the kit gives a door anchor where an interior starts.
- A schedule block names `place:spot`; the activity pose comes from the spot's type (counter → counter lean; booth / bench
  → `Sitting_Idle_Loop`; work → the job clip; stall → stall idle). Opening hours come from `data/shops.json`.
- **Pure:** `scheduleAt(person, dayIndex, minute, { weather, projects, festival, mood }) → { place, spot, activity,
  from, to, t }` and `pathAt(...)` along the nav graph (paths and roads). Every client computes the same positions from
  the shared clock — **no bandwidth for townsfolk**. The server sends only interruptions ("Agnes stops to talk to player
  2", "festival starts"). Crowd Kit `steerMoves` keeps anyone from walking through anyone (players `fixed`).

```json
"agnes": {
  "weekday": [["06:30","home"],["08:00","post_office:counter"],["12:00","kettle:booth_2"],["13:00","post_office:counter"],
              ["17:00","home"],["19:00","home:armchair"],["22:00","home:bed"]],
  "tue,thu": { "after": "17:00", "blocks": [["17:30","council:chair"],["20:00","home"]] },
  "sat": [["09:00","market:browse"],["12:00","kettle"],["14:00","square:flower_bed"],["16:30","home"]],
  "sun": [["10:00","chapel:choir"],["12:30","home"],["14:00","library:tea"],["17:00","home"]],
  "rain": { "replace": { "square:flower_bed": "home:armchair" } },
  "festival": "host" }
```
- Traits shift blocks (`early_bird` −60 min, `night_owl` +90); mood can cut a block short or add a stop. Townsfolk drive
  their own vehicles where their sheet says (Teodor's van, Ruben's pickup and livestock trailer, Ezra's old tractor,
  Calvin's bus after the project) under the same never-hurt rules.
- **Phone budget:** at most ~16 full Tabard bodies near the camera; beyond ~45 m cheaper copies (the same model at
  256–512², no props; the pixel filter hides it); dressed-alike people share textures; at most 2 props per townsperson in
  the world (the portrait shows everything).

**Birthdays** (28-day seasons; none on a festival day):

| Season | Birthdays |
|---|---|
| Spring | 4 Agnes · 7 Wren · 9 Solveig · 13 Hollis · 16 Iris · 20 Nell · 24 Margo · 27 Hugo |
| Summer | 3 Calvin · 7 Teodor · 9 Delphine · 15 Pilar · 16 Mirela · 19 Lottie · 21 Fergus · 27 Cosmo |
| Autumn | 3 Tobin · 5 Mabel · 9 Otto · 15 Felix · 17 June · 20 Anjali · 21 Baxter · 27 Ezra |
| Winter | 3 Amos · 5 Bram · 8 Roz · 16 Ruben · 19 Gideon · 21 Elsie · 24 Tamsin |

Friends mention a birthday in the 3 days before it.

### 2.19 Dialog and portraits — `js/sim/talk.js`, `js/client/ui/talk.js`, `js/client/render/portrait.js`, `data/lines/*.txt` → `data/lines.json`

- **Lines are hand-written per person** in plain text files chosen by tags; Lingo only expands templates (`{crop.a}`,
  `{player.name}`, `{~a|b|c}`, plurals); the Conversations engine only for overheard NPC-to-NPC talk. A build tool copied
  from Oddhaven (`tools/build-lines.mjs`) turns the text into `data/lines.json`. No speech output (owner ruling 5).

```text
# greet lvl:0-2 season:spring time:morning
Morning. You're the one Ezra put the ad in for. Well. Welcome.
# greet lvl:5+ weather:rain mood:cheerful
Rain on the gauge, kettle on the stove. Best kind of morning, {player.short}.
# gift:loved item:plum_cake {g:hand_on_chest} {e:happy}
Oh! You've been talking to Elsie. Don't tell her I cried.
```
- **Choosing a line:** slot (`greet` first talk of the day · `chat` a topic with 2–3 answers · `small` later talks ·
  `gift:<tier>` · `birthday` · `request` · `event` · `festival` · `bye`) → keep blocks whose tags all match (level,
  season, weather kind, time band, place, mood, festival / eve, project state, recent news, arc stage, farm facts,
  weekday, player count) → score (more tags = higher; a line used in the last 5 days is out; a block used in the last 2
  days ×0.3; mood fit) → pick from the top 3, seeded per day so co-op players hear the same thing. Anti-repeat is shared.
- **A talk:** first talk of the day = greeting + a topical line + a chat topic with 2–3 answer buttons; the second talk =
  a small line; later = a short goodbye and a wave. Shopkeepers: "Let's see what you've got" opens the shop.
- **Line targets:** ≈ 330 per core person (greetings 60, small talk 40, 12 chat topics, gift reactions 30, birthday 8,
  requests 16, festivals 16, projects 20, news 15, memory callbacks 12, arc scenes 60, weather / night / your pet 15,
  shop 20), ≈ 200 per arrival, 160 overheard topics, 80 visitor lines — **≈ 10,000 lines**, written by friendship band
  (levels 0–4 first) across the rounds in §7, never shelved. Each person gets a voice sheet (5 sample lines, words they
  would and wouldn't use). Every line original, plain, warm, in era (no phones; radios, letters, the phone box). Tests:
  ≥ 3 lines per reachable greeting combination, ≤ 140 characters, no banned word, no unresolved `{…}`.
- **The 3D gesturing portrait** (owner ruling 5): the real Tabard model standing in the world, drawn by the **main
  renderer** with a second camera aimed at the speaker into its own small render target, through the same pixel pass at a
  finer cell (≈ half the world's, ~100 cells tall), then composited into the portrait rectangle. **The rectangle and the
  DOM text box are both laid out in JavaScript from the canvas size** — never from a DOM rectangle (the Thousandvale
  iPhone lesson); no second WebGL context; no pixel read-back. Waist-up framing (hands in frame), eye level, 15° off
  toward the lit side, 1.3–1.6 m away, a 30° field of view; short people get a lower camera, not a crop. A portrait fill
  light on its own layer (intensity animated; never added or removed — rule 29), warm lamplight or cool moonlight at
  night. Background = the real place, darkened 25 % and softened. In solo the main view is held as a still frame while
  talking (the clock is stopped), so it costs ~one pass. The speaker alone gets the 1024² body texture. Low-tier devices:
  the portrait updates at 6 frames a second. Never a 2D picture.
- **Gestures:** each line carries an optional `{g:…}` / `{e:…}` tag (or one inferred from the block: gift loved →
  overjoyed). Base clips from the animation library (`Idle_Talking_Loop`, `Sitting_Talking_Loop`, `Idle_Loop`,
  `PickUp_Table`, `Interact`, a softened slowed `Hit_Chest` for surprise, `Spell_Simple_*` as "ta-da" / explaining hands
  with no spell effect, `Dance_Loop`, `Fixing_Kneeling`, `Crouch_Idle_Loop`, `Idle_Torch_Loop`, `Driving_Loop`) + **new
  gesture layers as pose data** (round 2, §4.4): nod, head shake, shrug, wave, laugh, chuckle, sigh, arms crossed, hands
  on hips, scratch head, point, beckon, hand on chest, hands clasped, thumbs up, hand to forehead, wipe brow, rub hands,
  hug self, look away, lean in, tip hat, hold mug, check notebook, think, wag finger, shush.
- **Expressions** (round 2): brows drawn with an offset + three mouth shapes (closed, open, smile) on the face layer, for
  the one speaking person only (a 512² repaint); neutral, happy, laughing, shy-pleased, surprised, sad, worried, annoyed,
  thinking, tired, proud. While text types the mouth flips open / closed every 90–140 ms on vowels; blinks continue.
- **Sound:** silent text with a soft text-blip (G10); the music bus ducks −6 dB under dialog.

### 2.20 Festivals — `js/sim/festivals.js`, `data/festivals.json`

Two a season, both on **Fridays: day 12 and day 26**. Shops close; the festival runs 09:00–02:00 (night ones
17:00–01:00); chores can be done before or after; the clock pauses for the opening scene; every person stands at a
festival spot with their own activity; the site is laid out from House Kit pieces (stalls, bunting, a stage, bale
seating). Festival days are never storm.

| Day | Festival | Where | Activities (no combat) |
|---|---|---|---|
| Spring 12 | **Seed Swap Fair** | the square | seed swap (3 of your seeds → 1 rare packet), seedling tray contest (Mabel judges), lamb naming (bottle-feed: a hold-and-release timing game), ribbon dance (a 3-button rhythm game) |
| Spring 26 | **Blossom Walk** (evening) | orchard path → the flower clock | flower crown (pick 5 flowers; worn for the day), Anjali's photograph for the Crier, a picnic (share a dish: friendship with everyone on the blanket) |
| Summer 12 | **Lake Regatta** | Stillwater Lake | raft race (one stick, a paddle button), rowing pairs with a friend, duck race, pier fishing hour |
| Summer 26 | **Lantern Night** | the lake shore at night | lantern float (write one word on it), star count with Otto's telescope (original constellations), a slow sway with friends, fireworks — the moon on the water is the star of it |
| Autumn 12 | **Harvest Show** | market hall + square | giant vegetable weigh-in, best in show (one crop per class), the cooking table, the tractor pull (a hold-the-throttle balance game), the animal show |
| Autumn 26 | **Cider Pressing & Barn Dance** | Coldwell barn and orchard | apple pressing (crank in time; litres shown), the bale maze (a new seed each year), apple bobbing, barn dance (follow the caller; 1–4 players) |
| Winter 12 | **Ice Derby** | frozen Stillwater Lake | ice-fishing derby (most weight in an hour), the sled run down Beacon Hill (one-button steering, timed), snow sculpture (pick a shape, build it in 3 steps, the town votes) |
| Winter 26 | **Long Night Market** | the square, evening to midnight | gift swap (draw a name; a hint), Roz's fashion show (townsfolk vote), the choir (press-and-hold notes), the year look-back at the bandstand |

Also on the calendar: the Saturday market every week; Saturday film nights (dance hall project); the council meeting on
the first Thursday of each season (projects are voted; after Agnes's heart 10 you vote on festival themes); the Valley
Radio season-eve special. Rewards: ribbons and rosettes for the farmhouse, small prizes (seeds, Prize feed, a pet
accessory) and friendship. No fanfares: a brass band on the stage, a crowd cheer, the chapel bell, the regatta horn.

```json
{ "harvest_show": { "name": "Harvest Show", "season": "autumn", "day": 12, "hours": [9, 26], "site": "square",
  "contests": [ { "id": "weigh_in", "entry": { "giant": true }, "judge": "mabel" },
                { "id": "tractor_pull", "minigame": "throttle_balance", "rivals": ["calvin", "hugo"] } ],
  "spots": { "agnes": "stage:podium", "june": "square:cook_table" }, "outfit": "harvest_best", "never": ["storm"] } }
```

### 2.21 Journal, mail and notifications — `js/sim/mail.js`, `js/sim/log.js`, `js/client/ui/notify.js`

- **Log entry** (everything routine lands here, never as a toast):
  `{ day, minute, kind: 'farm' | 'money' | 'people' | 'animals' | 'town', key, text, data }`.
- **Mail:** letters arrive in the mailbox overnight (the flag goes up in the world); attachments (items, recipes, coins)
  are taken with "Take". The Sunday recap letter; the year-review letter on winter 28.
- **Notifications** (one module, unit-tested): at most **one toast on screen** (under the clock, one line ≤ 48
  characters, 3 s; 4 s with a "Go there" tap); a queue of at most 3 (older ones drop into the Log; the same key never
  queues twice within 30 s); no toasts while a window or dialog is open (they wait; older than 10 s → Log only).
  - **The world says it first:** letters → the mailbox flag; ripe crops → sparkle; an animal needing care → a nudge pose
    (a hen pecking at an empty feeder); shops → a lit sign when open; weather → radio, TV and sky; a co-op friend → their
    name tag.
  - **Toasts only for:** a refused action you just tried (the first time in 10 s, with the reason) · something done
    without you (you passed out and were walked home; a vehicle was brought home) · co-op arrivals, leavers, a new host ·
    a storm or heatwave warning only if you haven't seen today's forecast and it starts within 2 game hours (once a day) ·
    a festival starting (09:00, once) · something you started finishing ("The bridge is open").
  - **Never toasts:** sales, purchases, gifts, friendship, XP, produce, crops grown, letters, requests, prices, project
    progress, autosave, money (the money slide shows it), level-ups (the summary has them).
  - Settings → Notifications: co-op arrivals on / off, forecast warnings on / off. Refusals always show.

### 2.22 Co-op (1–4 players) — `server/`, `js/net/`, rules in `js/sim/world.js`

| Decision | Rule |
|---|---|
| Money | one shared farm purse; the journal's Ledger page shows who earned and spent what |
| Day end | everyone online in bed, or 02:00 (anyone not in bed passes out at home); a player in bed sees "Waiting for Sam (in the wood)" and can watch or get up again; "Ask everyone to sleep?" from the bed (60 s, majority) |
| Clock pause | only when every player is in a menu or dialog; a dialog in co-op is "talk while the world moves" |
| Tools | each player has a full set; an upgrade applies to every copy |
| Per player | skills, XP, perks, friendships, energy, bag, looks |
| Shared | Farm Level, projects, money, animals, buildings, vehicles, pets on the farm |
| Vehicles | anyone drives any owned vehicle; passengers take free seats; the driver's Trade perks apply |
| Conflicts | two players on one tile: the first action wins, the second costs nothing; shops: everyone has their own window, stock is shared ("Sam bought the last one") |
| Owner / host | the owner owns the save; the host holds the options this session; if the host leaves, the longest-present player becomes host; the farm runs while anyone is in it; empty farms save and close after 2 min |
| Away friends | the farm plays on without them; their character is "away"; the morning journal lists what happened. Owner options: "Friends can play when I'm away" (default on for friends who've joined before), "Days only pass when everyone is here" (default off) |
| Guest permissions | spend shared money over a limit (default 2,000), sell animals (off), fell trees on the farm (on), move buildings (off), adopt pets (off) — refusals are written on the button ("Ask Ana: big buys need the host"); kick and vote-kick |
| Guest characters | a guest's character on a friend's farm is separate from their own farm's; only the look (Tabard preset) is shared |
| Join / leave | joiners arrive at the farm gate bus stop with a short fade ("Ana arrived"); leavers walk home and vanish; their bag stays with them; a sleeping phone keeps its seat for 5 min |

### 2.23 Saves — `js/sim/save.js`, `js/sim/save-summary.js`, `js/client/save-local.js`

| Farm kind | Where | Writes | Account |
|---|---|---|---|
| Solo | the browser (IndexedDB through a small wrapper; localStorage keeps only the index) + `shared/rgs-cloudsave.js` to the account | the **day save** at bed; a **resume point** every 60 s of play and on `visibilitychange` / `pagehide` (T: `save.resumeEverySec`) | optional |
| Co-op | server disk `/var/lib/larkfield/farms/<CODE>.json` (Oathwild `store.js`: write `.tmp`, rename), hourly tar backup | day end, every 60 s of world time, when a player leaves, on SIGTERM | the owner's account key or device key |

- Loading a resume point puts you where you stood, same clock.
- **One format both ways:** "Invite friends" uploads a solo farm (`farm.export()` → the server's `host { farm }` → a
  code); "Bring my farm home" downloads it back. A test proves Worker → server → Worker is byte-identical.
- Versioned (`save.v`) with migrations; real old saves kept as fixtures (never regenerated); a round-trip test of every
  field (lessons rule 36).
- **Conflict kit** (game-standards §3, all six parts): `describe()` → "Spring 14, Year 1 · 12,450 coins · Farm Level 4 ·
  6 h 12 m played" with `playedAt` written by the game; unknown time → "not recorded on this device"; the side not chosen
  is kept ("Bring these saves back" on My farms); a waking tab checks `cloud.peek()` after a minute hidden and every 5 min
  and offers "Load the newer copy / Keep playing this tab"; in-game `chooseCopy` (no browser popups); tests including a
  stale-tab browser check.

```js
{ v: 1, id, name, seed, owner, createdAt, savedAt, playMs,
  clock: { year, season, day, minute }, weather: { forecastBonus },
  purse: 500, ledger: [], farmLevel: { level, points, milestones: {} },
  farm: { /* §2.3 arrays as RLE */ placed: {} }, woodpile: {}, forest: {}, buildings: [], animals: [], pets: [],
  vehicles: [{ id, kind, pos, yaw, trailer, attachment, paint }], crates: [],
  prices: { index: {}, glut: {}, history: {} }, orders: [], contracts: [],
  projects: { river_bridge: { coins, goods, done, openedDay, plaque: [] } }, stateLayer: {},
  mail: [], log: [], intros: { seen: [], queue: [] }, festivals: { results: {} },
  people: { agnes: { mood, needs, gossip: [] } },
  players: { p1: { name, look, pos, energy, bag, hotbar, tools, skills, perks, recipes,
                   friends: { agnes: { pts, gifts: [], known: {} } } } } }
```

---

## §3 Every screen and menu — `js/client/ui/*`, `css/*`

### 3.0 Rules for every screen

- **One screen, one job** (rule 13): title, my farms, the creator, naming and loading are separate screens.
- **HTML over the canvas.** One scroller per screen (on phones the page scrolls, rule 11). The main button is pinned
  (`position: sticky; bottom: 0`) and reachable on a 390 × 664 phone.
- **Windows** from one kit: copy Oathwild `js/client/ui/kit.js` (`openWin`, `keepView` / `restoreView` for every
  scroller including sideways ones (rule 12), `.lf-full` at ≥ 90 % of the screen (rule 85)); classes renamed `lf-`, one
  class name per screen; windows re-render only when their signature changes (rule 12b).
- **Dialogs:** `shared/dialog.js` (`ask`, `tell`, `askText`). No browser popups (rule 8). A dialog ignores clicks for its
  first 350 ms; buttons act on release (rule 86).
- **Tooltips:** `shared/tooltip.js` only (rule 9). On a phone a selected item shows its FULL card inline (rule 10), drawn
  by one card function (`js/client/ui/card.js itemCardHtml`, copied from Oathwild `tip.js`).
- **Numbers** through `shared/format.js`, **ids** through `js/client/ui/names.js` (rules 1–2); "coins" with one coin
  glyph (◉).
- **Controller in every menu:** `tumblefair/js/client/padnav.js` (`createPadNav`: d-pad / stick moves a highlight, A
  presses, B backs out, LB / RB switch tabs); focus lands on the first useful item, never Close, and is found again after
  a redraw (rule 27); Thousandvale `input/hints.js` shows the key or pad glyph of the last device (no keyboard letters on
  phones, rule 18); the mouse pointer hides on keys or pad (Wyrmroad `cursor.js`, rule 71).
- **Look:** a warm country-almanac theme: cream paper `#f3ead6`, ink `#2f2618`, soft green `#5d8a4a`, wood-brown frames;
  **pixel-art 9-slice frames** (drawn at 16 px, shown at whole-number scale, `image-rendering: pixelated`) around readable
  text; a clean rounded sans (vendored, OFL, in Credits) ≥ 14 px body, 12 px minimum (the strict walk fails below 12);
  one icon style — pixel icons baked from the item models (rule 20; Icon Kit review). No emoji except the coin mark.
- **Every screen opens instantly and pauses the solo clock**, and goes into `tests/walk.mjs` (`strict: true`) as it is
  built.

Notation: `[Button]`, `‹ value ›` stepper rows, `(•)` toggles, `▤` list rows, `☰` menu.

### 3.1 Title screen — `ui/title.js`

Behind it: the real world at dawn, the camera drifting slowly along the farm lane, pixel pass at Normal zoom, birds —
the game's own renderer, already warming shaders and the first chunks.

```
PORTRAIT                          LANDSCAPE
┌──────────────────────┐          ┌──────────────────────────────────────────┐
│ (acct pill)       ☰  │          │ (acct pill)                           ☰  │
│      LARKFIELD       │          │   LARKFIELD            [ Continue      ] │
│   (live world pan)   │          │   (live world)          Lark Hollow      │
│ [ Continue         ] │          │                         Summer 12, yr 2  │
│  Lark Hollow · Su 12 │          │                        [ My farms      ] │
│ [ My farms         ] │          │                        [ New farm      ] │
│ [ New farm         ] │          │                        [ Join a friend ] │
│ [ Join a friend    ] │          │  What's new•  Settings  Credits          │
│ What's new• Settings │          └──────────────────────────────────────────┘
│ Credits              │
└──────────────────────┘
```
Continue (hidden with no farm) · My farms · New farm · Join a friend (code box, a "Find a farm" public list, a "Just
visit" spectate toggle; `?farm=ABCD` goes straight in; round 4) · What's new (unread dot), Settings, Credits · account
pill top-left (`shared/rgs-signin.js accountButton`, QR sign-in) · ☰ adds Report a bug. Focus starts on Continue (or New
farm). Copy Thousandvale `ui/title-front.js` (loading state first).

### 3.2 My farms — `ui/farms.js`

One card per farm: the farm's last morning (a 320 × 180 webp taken at bed by the game's own render), the name and the
`describe()` lines (season and day, coins, Farm Level, play time, players), badges **On this device / In your account /
Co-op (code)**, and Play · Invite (makes it co-op) · More (rename, download a copy, delete with a typed-name confirm via
`askText`). At the bottom "Bring these saves back" restores cloud backups; conflict cards show side by side when
`chooseCopy` fires.

### 3.3 New farm: Your look (Tabard creator) — `ui/creator.js`

```
PORTRAIT                               LANDSCAPE
┌─────────────────────────┐            ┌───────────────────────────────────────────┐
│ ← Back    Your look   ☰ │            │ ← Back           Your look             ☰  │
│   (3D Tabard, full res, │            │ ┌──────────────┐  Body  Face  Hair  Clothes│
│    turns under finger;  │            │ │  3D body,    │  ‹ Body: B              › │
│    idle, wave, walk)    │            │ │  turns       │  ‹ Skin            ●    › │
│  [Close up] [Whole]     │            │ └──────────────┘  ‹ Eyes: Round         › │
│ Body Face Hair Clothes  │            │  [Random]  [Close up]                     │
│ ‹ Body: B            ›  │            │                          [ Next: Names ]  │
│ ‹ Skin            ● ›   │            └───────────────────────────────────────────┘
│ [Random]                │
│ [ Next: Names        ]  │ (sticky)
└─────────────────────────┘
```
Tabs with at most 6 rows each (nothing scrolls on a phone): **Body** (body A / B, fit), **Face** (skin, eye shape, eye
colour, brows, marks, facial hair — Tabard `FACE_OPTIONS`), **Hair** (styles, colour), **Clothes** (shirt, trousers /
overalls / skirt, boots, hat; colours from the dye list if the round-2 test passes, else colour variants). Tapping a value
opens a grid of small thumbnails (baked once, cached). Random changes the whole look; a long-press on a row randomises
that row. Saved as the versioned Tabard appearance preset. Round 1 offers today's Tabard parts; round 2 swaps in the farm
wardrobe. Pad: up / down rows, left / right values, LB / RB tabs, Y random, X close-up, A next. Sign-in never happens
inside this flow.

### 3.4 New farm: Names — `ui/naming.js`

Your name; the farm name with a Suggest button (Name Forge with a farm-names table; default "Lark Hollow"); a co-op
toggle "Open to friends" (off; can change later; round 4); the sticky main button **Start farming**. No pet choice here
(you adopt one in town).

### 3.5 Loading — `ui/loading.js`

A paper panel over the world as it fades in: the farm name; a progress bar with plain stages driven by real promises
("The valley", "Your farm", "Neighbours", "Sounds"); no tips (rule 6). Shaders warm during loading with the real lights
present (`renderer.compileAsync`, rule 29). The first view is your farmer waking in bed (interior cutaway).

### 3.6 The play HUD (owner: "essential features only") — `ui/hud.js`

**Always on screen:** (1) the **clock pill** — day, time, weather glyph (`Tue 14 · 9:40 ☁`); tap → Journal → Today;
long-press → the 3-day outlook peek and (co-op) arrows to friends; (2) **☰** in its corner; (3) the **held-item chip**
(icon + count); (4) on touch devices the **context button**, whose label IS the action ("Water", "Talk", "Get in",
"Harvest 3", "Plant Radish", "Ship"; greyed with the reason when it can't: "Bag full"); (5) the **touch stick** where the
thumb lands on the left half (no drawn base until touched).

**Only when it matters:** money slides out under the clock for 3 s when it changes (+120 / −40) · the energy bar beside
the item chip only below 30 % or while changing · one toast under the clock (§2.21) · in a vehicle the item chip becomes
the implement chip ("Seeder: up"), no speedometer · co-op: a connection dot inside ☰, friends' name tags (decluttered) ·
festival timer inside the clock pill.

```
PORTRAIT (390×780)                    LANDSCAPE (844×390)
┌──────────────────────┐              ┌──────────────────────────────────────────────┐
│[Tue 14 · 9:40 ☁]  ☰ │              │[Tue 14 · 9:40 ☁]                          ☰ │
│ +120 ◉              │              │ +120 ◉     (toast here)                       │
│   (toast here)       │              │                 world                        │
│        world         │              │                                              │
│                      │              │   (stick)                        ┌───┐       │
│ (stick)       ┌────┐ │              │                           [▣ 12] │ACT│       │
│        [▣ 12] │ACT │ │              │                                  └───┘       │
│               └────┘ │              └──────────────────────────────────────────────┘
└──────────────────────┘
```
**Desktop:** no stick and no context button — E / Space and the mouse act; the action name shows as a small label by the
tile marker ("E Water"); the item chip grows into a 10-slot hotbar for 2 s when you change slot (1–0, wheel, Q / R), then
shrinks back. **No minimap** (the painted map is one key away; the world shows where things are). Layering, bottom to
top: canvas → touch layer → HUD (`pointer-events: none`, its buttons `auto`) → windows → dialogs → toasts; a phone test
checks `elementFromPoint` at every HUD button's centre with a real CDP touch (Oathwild `phone-slots.mjs`).

### 3.7 Touch, keyboard and controller — `js/client/input/*`, `data/bindings.json`

**Touch:** floating stick on the left half · one big (72 px) labelled context button bottom-right · the item chip left
of it (tap → tool strip; swipe left / right → previous / next tool) · **tap the world** to walk there and act on that
tile, person or thing (pathing round obstacles) · **hold the context button** to work along the row · two-finger pinch =
zoom step · long-press the clock = outlook + friends' arrows · a left-handed setting mirrors the stick and button · iOS:
clear stuck pointers on `pointerdown` before the stick takes the finger (rule 30); `stopPageZoom()`.

| Key | Does |
|---|---|
| WASD / arrows | move (W = up the screen); point-and-go in a vehicle |
| Shift (hold) | walk slowly (jogging is the default) |
| E or Space | the context action (hold = along the row; in a vehicle: get out / hitch / lower) |
| Mouse left / right | act on what's under the cursor (walks there first) / inspect (item or person card) |
| 1–0, wheel, Q / R | hotbar slot / previous / next tool |
| Tab or I · J · M · P · K | Backpack · Journal · Map · People · Skills |
| Esc | close the top window; with none open, ☰ |
| Z / X | zoom in / out one step |
| Enter | chat (co-op) |
| F9 / ` | performance panel / tuning panel |

| Pad | In play | In menus |
|---|---|---|
| LS | move / drive | move the highlight |
| A | context action (hold = along the row) | press |
| B | cancel / back (in a vehicle: horn) | back |
| X | Backpack | secondary action ("Sell all of kind") |
| Y | Map | details / compare |
| LB / RB | previous / next tool | tabs |
| LT / RT | zoom (Classic driving: brake / gas) | quantity − / + |
| d-pad | up Journal, down People, left / right tool | move the highlight |
| Start · View · RS click | ☰ · Journal · recentre | — |

One binding table, rebindable (Thousandvale `input/bindings.js` shape); a test proves every key has one owner (rule 34).

### 3.8 ☰ menu — `ui/menu.js`

A full-screen sheet on phones, a framed side panel on desktop. Big rows, each with a glyph, a name and one live line
(each line comes from the same function as its screen, rule 4):

```
☰
 ▤ Backpack            18 / 24 slots
 ▤ Journal             2 new letters
 ▤ Map
 ▤ People              met 14
 ▤ Skills              a perk to choose
 ▤ Animals             9 animals, 1 pet
 ▤ Town projects       Bridge 62 %
 ▤ Garage              3 vehicles
 ▤ Invite friends      Co-op: on (ABCD)
 ▤ Settings
 ▤ What's new •
 ▤ Report a bug
 ▤ Credits
 ▤ Save and quit       (solo: saves a resume point; co-op: leaves the farm)
```
The wardrobe isn't here — it's the dresser at home, a real place. Focus starts on Backpack.

### 3.9 Backpack and hotbar — `ui/backpack.js`

```
PORTRAIT                                LANDSCAPE / DESKTOP
┌──────────────────────────┐            ┌────────────────────────────────────────────────┐
│ ← Backpack    ◉ 1,240  ☰ │            │ ← Backpack                    ◉ 1,240       ☰ │
│ [All][Tools][Seeds][Crops│            │ [All][Tools][Seeds][Crops][Fish][Food][Goods]  │
│  ][Fish][Food][Goods]    │            │ ┌────────────────────────┐ ┌─────────────────┐ │
│ Hotbar: ▣▣▣▣▣▣▣▣▣▣       │            │ │ Hotbar ▣▣▣▣▣▣▣▣▣▣      │ │ Radish (Good)   │ │
│ ┌──┬──┬──┬──┬──┬──┐      │            │ │ ▣ ▣ ▣ ▣ ▣ ▣ ▣ ▣         │ │ Crop · Spring   │ │
│ │▣ │▣ │▣ │▣ │▣ │▣ │      │            │ │ ▣ ▣ ▣ ▣ ▣ ▣ ▣ ▣         │ │ Sells 50 (bin)  │ │
│ └──┴──┴──┴──┴──┴──┘      │            │ └────────────────────────┘ │ Market today 64 │ │
│ Radish (Good) ×12        │            │ Sort: Kind ▾   [Tidy up]   │ Loved by: Ezra  │ │
│ Sells 50 · market 64     │            │                            │ [To hotbar][Eat]│ │
│ [To hotbar] [Eat] [Drop] │            │                            │ [Drop]          │ │
└──────────────────────────┘            └────────────────────────────┴─────────────────┘
```
24 slots to start, tabs by kind; sort by kind / value / newest / name; **Tidy up** stacks and sorts; drag (mouse, touch)
or A-then-A (pad) to move. **The card:** name, quality word + ribbon, kind and season, what it does with numbers
("Restores 30 energy"), bin price and the best known market price today, who loves it (only learned), recipes that use
it. Actions: To hotbar (slot picker), Eat / Use, Drop (confirm for valuables). Gifting happens in person (the dialog
opens the backpack in gift mode). **Chests:** backpack and chest side by side with arrows and "Move all of this kind".
**Tool strip** (from the item chip): the 10 hotbar slots pop up above the chip (portrait) or beside it (landscape). Copy
Thousandvale `bag.js` + `ui/inv-core.js` + `item-cell.js`, Oathwild `win-bag.js`.

### 3.10 Journal — `ui/journal.js`

Tabs **Today · Letters · Requests · People notes · Collection · Calendar · Prices · Farm · Log**, unread counts on tabs
(never a badge on the clock pill; the mailbox flag is the signal for letters).
- **Today:** the day so far (shipped, earned, gifts, friendship changes, skill progress), the 3-day outlook card (the same
  one as TV and radio), "Tomorrow" notes (crops ripening, birthdays, festivals), the day's intro page.
- **Letters:** list with the sender's portrait thumbnail, subject, date, attachment icon; reading view on paper; "Take".
- **Requests:** board jobs and personal asks: who, what (item × count, with what you have), reward, days left; "Track"
  (one tracked request gets a small arrow on the map only, never the HUD).
- **People notes:** the mood word + reason for people you know; known likes.
- **Collection:** crops, heirlooms (Seed box), fish (with biggest length), forage, dishes, dug finds — pixel icons,
  unknown as silhouettes; a card says when first found, best quality, where and when to find it.
- **Calendar:** the season grid with birthdays (portrait thumbnails), festivals, market days, project deadlines; today
  shows the outlook; tap a day for details.
- **Prices:** a 14-day sparkline per item you've sold, with min / max / today labelled.
- **Farm:** the soil map (FL6), the woodpile, the Ledger (co-op: who earned and spent what).
- **Log:** every routine message, newest first, filter by Farm, Money, People, Animals, Town.

### 3.11 End-of-day summary — `ui/summary.js`

After bed (or passing out): fade to the farm from above at night, then one scroller with a sticky Continue.

```
┌──────────────────────────────────┐
│  Spring 14 is done               │
│  Shipped                         │
│   Radish (Good) ×24  ...... 1,200│  ← lines count up one by one, soft coin clinks
│   Eggs ×6            ......   180│
│   Firewood ×10       ......   150│
│   Total              ...... 1,530│
│  Market sales today          +420│
│  Skills  Farming  ▓▓▓▓▓░  +86    │
│          Forestry ▓▓░░░   +20    │
│  People  Agnes ♥ 3/10 (loved the…)│
│  Tomorrow                        │
│   ☀ Sunny (TV: fairly sure)      │
│   12 cauliflowers ripen          │
│   Hollis's birthday              │
│  [ Choose a perk (Farming 3) ]   │  ← only when a level was reached
│  [ Continue ]                    │  (sticky)
└──────────────────────────────────┘
```
Tap anywhere to finish the count-up; A / Space / Continue moves on. **The save happens before this sheet shows**, so
quitting here is safe; there's never a save toast. Co-op: each player sees their own lines + the shared money; Continue
shows "Waiting for Ana…" with ready marks. Count-up pacing from `shared/rewards.js`.

### 3.12 Painted world map with zoom — `ui/map.js`, `ui/map-paint.js`

Copy Oathwild `ui/map-paint.js` (parchment, watercolour washes, ink rivers and hills, double-ink roads, little ink
trees, hatched fog and wax seals on locked areas) and re-theme it for the countryside: washes for fields, meadow,
woodland, the lake; tarmac roads as a grey double line, the rail line hatched, buildings as little roofs; your farm with
its tilled fields painted from farm state; locked areas under hatched fog with the **town project's seal** (tap → the
project card). Painted once at day start and again when a project opens.

```
┌──────────────────────────────────────┐
│ ← Map                       [−][+] ☰ │
│ ┌──────────────────────────────────┐ │
│ │  (painted map, drag to pan,      │ │
│ │   pinch / wheel to zoom 1×–4×,   │ │
│ │   pins: you ▲, friends ●,        │ │
│ │   vehicles, shops (lit when      │ │
│ │   open), people you track, the   │ │
│ │   tracked request, buyers)       │ │
│ └──────────────────────────────────┘ │
│ Show: (•)Shops (•)Buyers ( )People   │
│ [Sawmill: buys logs, open 6–17,      │
│  today: oak 63 (+3)]        [Track]  │
└──────────────────────────────────────┘
```
Pins and drawing share ONE scaled box (rule 69: Wyrmroad `map.js fit()` — ResizeObserver, `min(fw/W, fh/H)`, centred).
Pad: LS moves a cursor that snaps to pins, RS pans, LT / RT zoom, A selects, Y recentres. Details: place name and what it
is, opening hours now, what it buys with today's trend, who you know is usually there now, Track. No fast travel —
driving is the travel (the school bus project adds rides). Test: pin centres against drawn nodes at 3 window sizes.

### 3.13 Dialog box with a 3D gesturing portrait — `ui/talk.js` + `render/portrait.js`

```
PORTRAIT                                   LANDSCAPE
                                           ┌────────────────────────────────────────────┐
  (world, the speaker turned to you,       │ (world)                                    │
   eased into the top half)                │ ┌────────┐ Delphine · Baker     ♥♥♥♡♡ 6/10│
┌──────────────────────────────┐           │ │ 3D     │ "You're up early! The ovens │
│┌────────┐ Delphine · Baker    │           │ │portrait│  have been on since half    │
││ 3D     │ ♥♥♥♡♡ 6/10          │           │ └────────┘  past four."                │
││portrait│ "You're up early!   │           │            [Ask about the Harvest Show] │
│└────────┘  The ovens have…"   │           │            [Give a gift]  [Goodbye]    │
│ [Ask about the Harvest Show]  │           └────────────────────────────────────────────┘
│ [Give a gift]  [Goodbye]      │
└──────────────────────────────┘
```
- **Layout:** phone portrait — a bottom sheet of 42 % of the screen; the portrait square on the left (40 % of the sheet
  width), name plate and small hearts over the text on the right; text ≥ 17 px, ≤ 3 lines a box; up to 3 full-width
  choice buttons ≥ 48 px high. Landscape / desktop — a bottom band; the portrait 30 % of its width and 34 % of the screen
  height. **All of it laid out from the canvas size in JavaScript**; the DOM box is placed from those numbers. Nothing
  covers the speaker in the world (rule 15).
- **The portrait** (§2.19): the real model, the main renderer, a second camera, the pixel pass at a finer cell, waist-up,
  gestures and expressions.
- **Text:** typewriter Slow 30 · Normal 50 (default) · Fast 90 characters a second · Instant; punctuation pauses (`,`
  80 ms, `.?!` 220 ms, `…` 400 ms). Tap / A / Space / E finishes the line, again advances; d-pad / arrows / stick move
  between choices (focus on the first); B / Esc closes when no choice is pending. The soft text-blip (setting).
- **Give a gift** opens the backpack filtered to giftable items, marked "loves" / "likes" only where learned; the reaction
  plays as the next line with its gesture. A friendship change fills the hearts in the header (no toast).
- Copy Oathwild `win-talk.js` (structure), Wyrmroad `renderPortrait` / `portraitRig()` (framing from the real model),
  Oddhaven `portraits.js` (thumbnail cache).
- **Thumbnails elsewhere** (People grid, letters, calendar): baked once per look into a small offscreen target during
  loading in spare frames (one per frame, ≤ 40 people) — the only read-back, once per person.

### 3.14 People — `ui/people.js`

```
PORTRAIT                                 LANDSCAPE
┌──────────────────────────┐             ┌───────────────────────────────────────────┐
│ ← People   [Met][All]   ☰│             │ ← People     Sort: Hearts ▾   [Met|All]   │
│ Sort: Hearts ▾  Search ⌕ │             │ ┌──────────────────┐ ┌──────────────────┐ │
│ ▤ (img) Delphine · Baker │             │ │ ▤ Delphine ♥♥♥♡♡ │ │ (3D live) Delphine│ │
│        ♥♥♥♡♡ 6/10 gift 1/2│             │ │ ▤ Calvin ♥♥♡♡♡ ◆ │ │ Baker · bakery    │ │
│ ▤ (img) Calvin · Garage ◆│             │ │ ▤ Fergus ♥♡♡♡♡   │ │ Birthday Su 9     │ │
│ ▤ (img) Fergus · Tackle  │             │ │ ...              │ │ Loves: rhubarb ✓  │ │
└──────────────────────────┘             │ └──────────────────┘ │ Gifts this week 1/2│ │
                                         │                      │ Now: bakery till 13│ │
                                         │                      │ [Show on map]     │ │
                                         └──────────────────────┴───────────────────┘ │
```
Rows: portrait thumbnail, name, role, hearts + "6 / 10", gifts this week, ◆ birthday within 3 days. **Details:** live 3D
portrait (gesturing idle), the band word, birthday, likes discovered (unknown as "?"), the last gift and reaction, what
they've told you, household, mood word + reason, **where they are now** (from `scheduleAt`) with Show on map, friendship
perks unlocked with numbers. "All" lists unmet people as silhouettes with a hint where they live. A **You** row at the
top shows your own look and stats (read-only). Pad: list left, details right; Y toggles the sort.

### 3.15 Skills — `ui/skills.js`

At the top the **Farm Level card**: the level, a bar with the number ("2,340 / 3,200 farm points"), the earliest day if
waiting, and "Next unlocks: …" with the exact list. Below, **seven** skill rows (Farming, Forestry, Ranching, Fishing,
Foraging, Cooking, Trade):

```
Farming      Lv 4  ▓▓▓▓▓▓░░░  620 / 700 XP
  Lv3 ● Market eye: crops sell +10 %
  Lv6 ○ choose at level 6 · Lv9 ○
```
A level with a choice waiting pulses gently and opens the **perk pick**: two cards side by side (stacked in portrait),
each with the exact effect and number and its own "Choose" button, then a confirm ("You can change this once a season at
the library desk for 1,000 coins" — after that project). Big numbers, plain names (rules 78–79).

### 3.16 Town projects board — `ui/projects.js`

The physical board in the council hall; ☰ also opens it to look and to give coins.

```
┌───────────────────────────────────────┐
│ ← Town projects               ◉ 1,240 │
│ [Open][Done][Locked]                  │
│ ┌───────────────────────────────────┐ │
│ │ (pixel render of the bridge,      │ │
│ │  broken vs rebuilt, House Kit)    │ │
│ │ Rebuild the river bridge   62 %   │ │
│ │ ▓▓▓▓▓▓▓░░░░                       │ │
│ │ Coins   3,800 / 6,000   [Give…]   │ │
│ │ Logs      40 / 40 ✔               │ │
│ │ Firewood  12 / 20  you have 6     │ │
│ │ Opens: Orchard Rise, Mirela, fruit│ │
│ │  saplings, east river fishing,    │ │
│ │  the road to the halt             │ │
│ │ Builders start the day after it's │ │
│ │  funded; open in 3 days.          │ │
│ │ Given by: You 3,000 · Ana 800     │ │
│ │ [Show on map]                     │ │
│ └───────────────────────────────────┘ │
│ Coming up: Fire lookout, Upper road   │
└───────────────────────────────────────┘
```
Each card: a picture rendered once from the kit piece in its "after" state; progress; each requirement with have / need
and "you have N"; Give… (a stepper with "all I have"); the exact unlock list; build time; contributors; Show on map.
Tabs: **Open** (at most 4), **Done** (what changed), **Locked** ("after the bridge").

### 3.17 Animals — `ui/animals.js`

Tabs by building (Coop, Barn, Stable, Pasture) + **Pets**. Each row: 3D thumbnail, name (rename) and kind, age, mood
words + hearts, today (fed ✔ / petted ✔ / brushed —), produce today and tomorrow, value if sold. Detail: a live 3D model
on a turntable (Fauna Kit gait idle) with the same facts; Rename · Move to… (a building picker with space left) · Sell
(dialog with the price and "this can't be undone") · Let out / Bring in. Building card: capacity N / M, stove and feeder
upgrades, hay stored. Same list / detail pattern as People.

### 3.18 Pet adoption browser (the rescue corner) — `ui/adopt.js`

```
PORTRAIT                                       LANDSCAPE
┌────────────────────────────────┐             ┌──────────────────────────────────────────────┐
│ ← Ruben's rescue corner      ☰ │             │ ← Ruben's rescue corner                    ☰ │
│ ┌────────────────────────────┐ │             │ ┌──────────────────┐ [Dogs][Cats][All]        │
│ │ (live 3D pen: the pet      │ │             │ │ (live 3D pen,    │ Small Medium Large       │
│ │  walks, sits, wags; drag   │ │             │ │  drag to turn,   │ Long coat Short coat     │
│ │  to turn, pinch to zoom)   │ │             │ │  pinch to zoom)  │ ┌──┬──┬──┬──┬──┬──┐      │
│ └────────────────────────────┘ │             │ │ [See it play]    │ │▣ │▣ │▣ │▣ │▣ │▣ │ 24  │
│ [See it play]                  │             │ └──────────────────┘ │▣ │▣ │▣ │▣ │▣ │▣ │      │
│ [Dogs][Cats][All] Size ▾ Coat ▾│             │ Low herder, red and white · 32 cm      │      │
│ ┌──┬──┬──┬──┐ (grid of 24,     │             │ "Bold. Digs everything." brave, playful│      │
│ │▣ │▣ │▣ │▣ │  baked portraits)│             │ Name ‹ Biscuit › [Suggest] Collar ● Tag ◇   │
│ └──┴──┴──┴──┘ [Meet more]      │             │ [Meet more]          [ Take Biscuit home ] │
│ Low herder, red and white      │             └──────────────────────────────────────────────┘
│ 32 cm at the shoulder · brave, │
│ playful · "Bold. Digs          │
│ everything."                   │
│ Name ‹ Biscuit › [Suggest]     │
│ Collar ● teal  Tag ◇ bone      │
│ [ Take Biscuit home ]          │ (sticky)
└────────────────────────────────┘
```
The litter: 24 dogs and cats (seeded per season) as baked portraits from the real models; filters Dog, Cat, Small,
Medium, Large, Long coat, Short coat; "Meet more" rolls 12 more ("the next farm over has a litter"). A pet's card: type in
plain words, shoulder height in cm, coat, two traits, Ruben's one-line note. Naming: a field (on-screen keyboard on a pad)
and **Suggest** from 200 original pet names (Biscuit, Juniper, Pepper, Maple, Scout, Tilly, Rufus, Pip, Hazel, Bramble,
Toffee, Dot…). Collar colour (8) and tag shape (round, bone, heart, star). One big commit button separate from looking
(rule 47). The pet walks out with you (companion formation `front`) and goes home to its bed.

### 3.19 Wardrobe / dresser — `ui/wardrobe.js`

At the dresser at home (verb "Change clothes"). Same layout as the creator, tabs **Wear · Dye · Outfits**. **Wear:** slot
rows `‹ item ›` for head, chest, legs, hands, feet, back, plus "nothing"; only owned items; each item shows its light
effect with a number ("Rain coat: −20 % energy use in rain"; "Rubber boots: full speed in mud"). **Dye** (only if the
round-2 test passes, G7): only items painted with a dye mask show Dye rows (others say "This can't be dyed"); 16 named
dyes from the pixel palette; the preview toggles **In the world** (the real pixel pass at play zoom) / **Close up**; undo.
If the test fails, Dye is replaced by **Colour**: fixed colour variants you own. **Outfits:** save up to 6 named outfits,
wear one with a tap. Saved with the Tabard appearance preset.

### 3.20 Garage — `ui/garage.js`

At the farm garage (☰ → Garage to look). Each owned vehicle: a 3D turntable with an "In the world" toggle; name (rename),
kind, seats, crate slots, top speed, attachment fitted; where it is now ("Parked at the sawmill") with **Bring it home**
(next morning, or at once if nobody can see either spot) and **Show on map**; **Paint** (curated colours swapped on the
painted atlas); **Attachments** (tractor: owned implements, Fit / Leave in the shed). Vehicles are bought through Pike's
shop.

### 3.21 Shop: detailed, many tools (owner: "not MVP") — `ui/shop.js`

**One shop shell for every seller**, driven by `data/shops.json`. Every number shown comes from the sim's
`shop.quote()`, so the preview is exactly the result (rule 64). Copy Thousandvale `ui/shop.js` (Buy / Sell / Buy back,
greyed rows with the reason), Emberveil `loot.js` quote → apply, Oathwild `win-shop.js` + `tip.js`.

```
PORTRAIT (full screen)                         LANDSCAPE / DESKTOP
┌────────────────────────────────┐             ┌──────────────────────────────────────────────────────────┐
│ ← Feed & Seed    ◉ 1,240     ☰ │             │ ← Ostrander Feed & Seed   Open till 17:00     ◉ 1,240  ☰ │
│ ┌───────┐ "Peas are cheap     │             │ ┌──────┐ "Peas are cheap today: the rain did them good."  │
│ │3D     │  today."            │             │ │ 3D   │ Friends' price −5 % (Mabel ♥6)                    │
│ │keeper │  ♥ friends' −5 %    │             │ └──────┘ [Buy][Sell][Buy back][Orders]                     │
│ └───────┘                     │             │ ┌───────────────────────────────┐ ┌──────────────────────┐ │
│ [Buy][Sell][Buy back][Orders] │             │ │Deals today: Peas −25 % ★      │ │ Radish seeds         │ │
│ ★ Deals: Peas −25 %           │             │ │Show: (•)In season ( )Ripens   │ │ Spring · 4 days      │ │
│ Show ▾  Sort: Profit/day ▾  ⌕ │             │ │ in time ( )Regrows ( )Afford  │ │ Regrows: no          │ │
│ ▤ Radish seeds   20  ▸        │             │ │Sort: Profit/day ▾  Search ⌕   │ │ Sells 40–80 by grade │ │
│   4 d · +5.0/day/tile         │             │ │▤ Radish   20  4d  +5.0/d ☐cmp │ │ Profit/day/tile +5.0 │ │
│ ▤ Peas ★ 60→45  ▸             │             │ │▤ Peas ★ 60→45 9d +4.1/d ☐cmp  │ │ Ripens in time: ✔    │ │
│   9 d · regrows · +4.1        │             │ │▤ Cauliflower 80 12d +5.4 ☐cmp │ │  (14 days left)      │ │
│ ▤ Cauliflower    80           │             │ │...                            │ │ Price, 14 days: ▁▂▂▃ │ │
│ ── selected: Radish seeds ──  │             │ └───────────────────────────────┘ │ (3D ripe plant)      │ │
│ (full card inline)            │             │ Basket: Radish ×20, Peas ×10      │ Loved by: Ezra       │ │
│ Qty [−] 20 [+] [×10][Max]     │             │ Total 850 → you'll have 390       │ Qty ‹ 20 › [×10][Max]│ │
│ [Add to basket]               │             │ [Compare (2)]  [ Buy basket ]     │ [Add to basket]      │ │
│ Basket 2 · 850 → left 390     │ (sticky)    └───────────────────────────────────┴──────────────────────┘ │
│ [Compare 2]   [ Buy basket ]  │
└────────────────────────────────┘
```
1. **Buy** — rows: icon, name, price (a deal shows the old price struck through → the new one ★), key facts by kind
   (seeds: days, regrows, profit per day per tile; tools: what it improves; animals: produce per day; vehicles: seats,
   crates, speed). Greyed rows say why on the row (rule 10): "Needs Farm Level 3", "Coop full: 8 / 8", "Not enough coins:
   need 80".
2. **Sell** — your backpack (at a buyer's dock the vehicle's load first; at a stall the crates you carried). Each row:
   this buyer's price today, the bin price and the best known price elsewhere today ("Bin 42 · here 55 · Sawmill 61"),
   quality, count; Sell 1 / Sell N (stepper) / "All 24 for 1,320"; Sell all crops / all fish (a summary dialog); a "Keep 1
   of each" toggle that also protects starred favourites; a "Loved by" warning when a friend's birthday this week wants it.
3. **Buy back** — everything sold here this visit at the price you got (cleared when you leave); an "Undo" chip on the
   top row for 10 s after any sale (full refund).
4. **Orders** — items not in stock to order for delivery to your mailbox in N days (out-of-season seeds for the
   greenhouse, rare tools), and this keeper's requests.

**Shared tools:** quantity steppers (− / + hold-to-repeat speeding from 1 to steps of 5, ×10, **Max** that names its
limit: "Max 20 (bag space)") · a **basket** (several lines, the total and coins left after, one "Buy basket", bag space
checked first: "Needs 3 free slots — you have 2") · **sort** (price, name, profit per day, days to grow, newest, in
season first) · **filter chips** (In season · **Ripens in time** — from today's date + days to grow; a seed that can't
ripen is greyed with "Ripens on Summer 2: after the season" · Regrows · Can afford · kind) · **search** (on a pad the
Thousandvale on-screen keyboard) · **Compare** up to 3 (cost, days, regrow, yield, bin and market price by quality,
**profit per tile per day** and **for the rest of this season**, watering, seasons, loved by; best value green, worst red)
· **price history** (a 14-day sparkline on the card, min / max / today labelled; ▲ ▼ on rows) · **daily deals** (1–3,
seeded; the radio reads them) · **the full seed card** (season chips, days, regrow, yield, quality chances by fertiliser,
prices by quality, profit, "Ripens in time ✔ / ✘ (why)", sprinkler or trellis needs, a small 3D render of the ripe plant)
· **who loves this** (learned only) · **the shopkeeper** (a small live 3D portrait, a reacting line, friendship discounts
written out) · **opening hours** in the header (amber 30 min before closing; at closing the keeper says goodbye; a sale in
progress still completes) · **receipts** go to the Log, no toast. Pad: LB / RB tabs, A select / add, X sell all of kind /
add to basket, Y compare tick, LT / RT quantity, Start buy basket. Tests: `quote()` == result for every action; undo
restores coins and items exactly; Max respects the limit it names.

The **shipping bin** opens a small Sell-like panel (bin prices, sell all of kind, undo until bed). The **stall** opens a
"Set out" panel (what goes on the table, variety and quality bonus shown as numbers).

### 3.22 Settings — `ui/settings.js`

Tabs, one scroller, per-device values (`shared/store.js` in try / catch, rule 43); a side sheet with the world visible so
changes show live.
- **Sound:** Master, Effects, Ambience, Music, Radio (in-world radio / TV) sliders; Text blip (on).
- **Graphics:** Quality (Low / Medium / High; Auto by device); Pixel size (Chunky 180 / Normal 216 / Fine 270 cells);
  Colours (Palette / Full); Outline; Dither (Off / Soft / Strong); Shadows; Weather effects (Full / Light); Frame cap.
- **Controls:** Driving (Point and go / Classic); Hold to repeat; Tap the world to walk; Left-handed; stick size;
  vibration; button hints; rebind keys and pad.
- **Camera:** default zoom (Near / Normal / Far), look-ahead, camera shake (lightning only).
- **Accessibility:** text size 100 / 115 / 130 %; Calm lightning; ripe marker shape (sparkle, or sparkle + outline);
  Reduce motion.
- **Game:** typewriter speed; day length (solo 12 / 16 / 20 min; co-op host only); pause in menus (solo); **Lightning can
  strike fruit trees** (on); resume-save interval.
- **Notifications:** co-op arrivals, forecast warnings.
- **Account:** sign in / out (the RGS pill), cloud save status.

### 3.23 What's new · Credits · Report a bug

- **What's new:** `shared/whats-new.js` + `whats-new.css` with `data/changelog.json`; a button on the title and in ☰ with
  an unread dot; an entry in player words at every publish.
- **Credits:** `shared/credits.js` (`createCredits({ game: 'larkfield' })`): the font, CC0 dog and cat models (each with
  its licence line), the Tabard bodies and animation library, Kenney House Kit parts, sounds (from `sfx/data/credits.json`
  automatically), any CC0 / public-domain music.
- **Report a bug:** in ☰ only: a text box + an automatic screenshot + debug state (screen, farm code, day and time,
  weather, position, device, build, recent frames, the last 20 log lines); saved on the device first, then sent with
  `AbortSignal.timeout(8000)` to `/api/report/larkfield`; "Sent, thank you" / "Saved; we'll send it later" (rule 66).
  Copy Oathwild `win-report.js`.

### 3.24 Invite friends (co-op; round 4) — `ui/invite.js`

```
┌──────────────────────────────┐
│ ← Invite friends           ☰ │
│ Farm code   A B C D   [Copy] │
│ ┌──────┐  larkfield.games.   │
│ │ QR   │  radgh.com/?farm=   │
│ │      │  ABCD    [Big QR]   │
│ └──────┘                     │
│ (•) Invite only  ( ) Public  │
│ (•) Friends can play when    │
│     I'm away                 │
│ Here now                     │
│  ● You (host)                │
│  ● Ana        [Make host][⋯] │  ⋯ = Remove / permissions
│  ○ Ivo (away 2 min, seat kept)│
│ Guests may: (•) fell trees   │
│  ( ) sell animals  spend up  │
│  to ‹ 2,000 ›                │
│ [ Bring my farm home ] (owner)│
└──────────────────────────────┘
```
A solo farm first shows "Open your farm to friends" — one line saying it moves the farm online — and an "Open it" button.
Non-hosts see Vote-kick in a player's ⋯ menu. Copy Wyrmroad `ui/online.js` (QR, Big QR, copy link), Oathwild
`screens/worlds.js` (public list).

### 3.25 In-world screens that aren't windows

- **TV** ("Watch TV"): cuts to the TV filling the view — a Tabard presenter (Otto) in a small studio set gesturing beside
  a painted valley weather map with icons for the next 3 days; captions as dialog text. Channels ‹ ›: Weather, Market
  report (best buyers and deals), Cooking show (a recipe a week, Wednesdays), Local news (projects, festivals).
- **Radio** (house and every vehicle; on / off with the context button): music, and the forecast and market lines as
  captions at 07:00, 12:00 and 18:00 (and the 06:00–09:00 morning show).
- **Newspaper:** a paper-styled reading view (price board, wishes, weather week, the front page about you).
- **Mailbox:** flag up = letters; "Read mail" opens Journal → Letters on the newest.
- **Bed:** "Sleep" (before 18:00 "Nap until 18:00?"); co-op: "Ready to sleep (2/3)" and "Ask everyone to sleep".
- **Stove:** a recipe list with what you have (missing ingredients named), Cook ×N; the farmer stirs the pot.
- **Fishing:** cast arc and tension bar drawn as a small HTML meter by the bobber; nothing else on screen.
- **Woodpile, chopping block, projects board, stall, chalkboard, notice board:** each opens its small card or window.

---

## §4 Every model and animation

Status: **exists** (use as is) · **adapt** (exists, needs changes) · **new**. Rule 77: nothing untextured in the game.
Builders (§7): **Lead**; round-1 helpers **A** (world), **B** (sim), **C** (UI + content); later **T** (Tabard), **F**
(Fauna Kit), **V** (Vehicle Kit), **S** (server). "fal" rows need the owner's yes and money (§10); everything else is
free (code, Codex paintings, CC0). Round = the round in §7 it lands in. Tabard work is round 2 or later (G11).

### 4.1 Characters (Tabard, `avatar-3d/tabard/`)

| id | What | Status | How it's made | Who | Round |
|---|---|---|---|---|---|
| body_man, body_woman | the two Tabard bodies, 512² in the world, 1024² for the speaker | exists | as is | — | 1 |
| stand-in looks | today's outfits (cloth, leather, sage), hair, faces for the farmer and the first 6 townsfolk | exists | `look.round1` rows in people.json | C | 1 |
| fit_tall / short / stout / slim / youth / elder | body fits (points only, so paintings still fit); elder stoop as a runtime pose; elders walk 0.8× | new | `data/shapes.json <body>.fit` + `tb_measure.py` checks | T | 2 |
| eng_boxes | per-item `boxes` (a feet item paints only `foot_l/r`; shins come from the legs painting) | new | small code in `js/tabard.js` | T | 2 |
| eng_overlay | `overlay: true` items stacked on a slot (bib overalls, braces, sleeve garters, mud, flour) | new | code + BGKEY keying of the painted base | T | 2 |
| geo_skirt_knee, geo_coat_knee | knee skirt and open-front knee coat geosets (robe lessons: tuck ring, weights, qa-poke) | new | `tb_geo.py` | T | 2 |
| eng_grip_l | left-hand two-bone reach onto a `grip_l` point for two-handed tools | new | code + qa-poke / qa-anim | T | 2 |
| face_age_lines, face_flour, face_mud, face_soot, face_rosy | face extras (work dirt washes off at home; rosy cheeks in cold weather) | new | `js/face.js` marks | T | 2 |
| eyes_kind, eyes_tired | two eye shapes | new | `EYE_SHAPES` rows | T | 2 |
| expr_brows, mouth_closed / open / smile | expression offsets + 3 mouth shapes (speaker only, 512² repaint) | new | `js/face.js` | T | 2 |
| beard_long_grey, chin_curtain, handlebar, pencil_moustache, sideburns | beards | new | `face.js` beard areas | T | 2 |
| hair ×10 | set curls, comb-over crown, balding fringe, slicked quiff, feathered shoulder, pixie cut, low bun, side-swept long, crew cut with part, headscarf-tucked bun | new | `data/hair.json` rows (code, no Blender) | T | 2 |
| hair_acc ×3 | flower behind the ear, polka-dot band, bobby pins | new | small head props | T | 4 |
| glasses ×5 | round, square, half-moon on a chain, cat-eye, aviator-style (lenses in front of the eyes) | new | new `glasses` prop shape | T | 2 |
| hats ×14 | straw hat (new `hat_brim`), peaked farm cap (+ backwards), flat cap, knit beanie + bobble, rancher felt, ranger campaign hat, sou'wester, bucket hat, headscarf, sun bonnet, beret, bee hood (mesh part), uniform peaked cap, earmuffs | new | `data/props.json` + `tb_prop.py` shapes / parts, Codex paint | T | 2 (farm hats) / 4 (the rest) |
| neck props ×9 | knit scarf (`place.hang`), stethoscope, headphones, measuring tape, binoculars, film camera, neckerchief, ear defenders, bow tie | new | `tb_prop.py` + paint | T | 4 |
| back / belt props ×6 | ranger backpack, tool belt (hammer + tape), rope coil, mailbag, satchel, fishing creel | new | `tb_prop.py` + paint | T | 4 |
| outfit set 1 (farm work, ~20 paintings × 2 bodies) | plaid flannel shirt, work shirt with rolled sleeves, plain / striped tee, cable-knit sweater, cardigan, henley, denim jacket, waxed field jacket, quilted gilet, bib overalls (legs + overlay), jeans, canvas work trousers, corduroys, cut-off shorts, rubber boots (green, yellow), work boots, sneakers, work gloves, gardening gloves | new | Codex paint-over of the body sheet per body → align → bake (WORKFLOW.md) | T | 2 |
| weather wear ×6 | oilskin rain coat (light effect: −20 % energy in rain), duffel coat / parka, scarf, beanie, waders, rubber boots (full speed in mud) | new | paintings + `coat_knee` | T | 2 |
| outfit set 2 (townsfolk uniforms, ~30 paintings × 2) | twin-set cardigan, tweed knee skirt, shop apron, coveralls, white coat, diner dress, baker's whites, sweater vest, blouse, turtleneck, blazer, waistcoat, puffed-sleeve shirt, buffalo-check flannel, fisherman's sweater, oilskin bibs, Fair-Isle-style sweater, khaki ranger shirt, stationmaster jacket, bee suit, corduroy suit, paint smock, smock + striped apron, knitted tank top, check trousers, long skirt (robe), sundress, low shoes ×5 | new | Codex paintings | T | 4 |
| festival sets ×8 | Seed Swap jacket + flower crown, Blossom Walk florals, Regatta stripes, Lantern Night linen, Harvest Show Sunday best + rosette, Barn Dance check + neckerchief + flared skirt, Ice Derby parka + mittens, Long Night patterned sweater + red scarf | new | paintings + props | T | 5 |
| lark_outfit | Roz's heart-10 outfit in your farm's colours with an embroidered lark | new | painting | T | 5 |
| skill_l10 ×7 | straw hat, logger's cap, ranch boots, fishing vest, forager's satchel, apron, driving gloves | new / reuse | from the sets above | T | 4 |
| crowd templates ×12 | unnamed visitors from shared paintings (they share textures) | new | data | C | 4 |
| dye_test | 3 outfits (flannel, cardigan, rain coat) × 2 bodies, k-means dye masks (`tools/dye-mask.py`), OKLab recolour keeping painted light and shade, 16 palette dyes; contact sheet through the pixel filter | new | code + masks | T | 2 → decision (G7) |
| dye_all / colour_variants | masks for every cloth outfit **or** fixed colour variants if the test fails | new | masks or extra paintings | T | 4 |
| portrait_rig | the speaker framing + fill light | new | `render/portrait.js` | Lead | 1 |

### 4.2 Tool props (held; `data/props.json`, `tb_prop.py`, Codex paint)

Every tool is a new `shape` sized against the hand (rule 84); long tools `hold: "pole"`; two-handed tools use `grip_l`.

| id | Tool | Tiers (looks) | Grip | Who | Round |
|---|---|---|---|---|---|
| hoe | shaft + blade (+ wide part) | wood · iron · steel | two-hand | T | 2 |
| watering_can | body, spout, rose, handle | tin · galvanised · copper | right hand | T | 2 |
| axe_felling | shaft + wedge head | 3 | two-hand | T | 2 |
| maul | shaft + heavy wedge | 3 | two-hand | T | 2 |
| scythe | snath with two nibs + long blade | 3 | two-hand | T | 2 |
| rod | bamboo · fibreglass · split cane, reel; line drawn in code, bends under load | 3 | right (+ left on the reel) | T | 2 |
| seed_bag | shoulder cloth bag (strap prop) | 1 | worn | T | 2 |
| pail + stool, shears, brush | ranch kit | 1 | right hand | T | 3 |
| sickle, fork, spade, rake, dibber, trowel, net | farm hand props | 1 | various | T | 3 |
| basket, bucket, lantern, umbrella (open / closed), wheelbarrow | carried kit | 1 | various | T | 3 |
| job props | hammer, hand saw, wrench, rolling pin, spatula, coffee pot, clipboard, notebook, camera, carving knife + block, secateurs, order pad, mug | 1 | right hand | T | 4 |
| pet props | stick (fetch), wool ball, dog lead | 1 | hand / mouth socket | T | 4 |
| festival props | picnic basket, bouquet, pie dish, rosette, floating lantern, sled rope | 1 | hand | T | 5 |
| round-1 stand-ins | no tool props yet: the existing `Interact` / `Crouch_Idle_Loop` / `PickUp_Table` clips play for till, water, plant, harvest, with a code-drawn soil puff / water arc | exists | — | Lead | 1 |

### 4.3 Carried items and the harvest pop

| id | What | How | Who | Round |
|---|---|---|---|---|
| crate (empty / full) | produce crate; a full one shows a heap of the crop's own model on top | House Kit-style textured box + crop model instance | A (a House Kit piece) | 2 |
| sack, log on the shoulder, firewood armful, hay bale, milk churn, egg basket, wool bundle, honey jar | carried goods | housekit / biomekit textured pieces | A | 2–3 |
| held_crop / held_fish | each crop's or fish's own model in a "show" hold | from §4.6 / §4.7 models | Lead (attach) | 2 |

### 4.4 Animations (people)

Existing library (CC0 Universal Animation Library, 43 clips in `models/anims.glb`): walk, formal walk, jog, sprint,
idle, talk, sit (enter / idle / talk / exit), crouch idle / walk, interact, pick up (table), push loop, fixing
(kneeling), driving, torch idle, dance, jump, swim, hit chest / head (softened for surprise), spell enter / idle / exit
(as "ta-da" and explaining hands). Sword, pistol, punch, roll and death clips are never used. Round 1 names the ones it
needs in `CLIPS` without editing Tabard (a Larkfield-side clip map).

New clips are **pose clips as data** (keyframes per bone in JSON, played over library clips after `calm` on the clean
pose, like Tabard's `hold: "pole"`; reviewed on a new "Clips" tab of the Tabard page, both bodies, front / side / slow;
qa-anim checks weight sums, no T-pose, no drift). First check whether the animation library has a free second part with
work clips (licence check).

| Group | Clips | Who | Round |
|---|---|---|---|
| farm tools | hoe, walk-hoe, water pour, walk-water, sow scatter, crouch harvest pick, reach-up pick (orchard), scythe sweep, sickle cut, fork toss, dig, rake, dibber plant | T | 2 |
| forestry | chop, fell (step back as the tree tips), split on the block, stack wood, carry log on the shoulder | T | 2 |
| fishing | cast, hold idle with bob, bite jerk, reel loop, catch show-off, net scoop | T | 2 |
| carry | carry_front, carry_shoulder, carry_side, carry_under, hold_up (harvest pop 0.6 s) | T | 2 |
| ranch | milking (seated), shearing, brushing, petting (crouch + stroke), feeding (scatter grain, pour into a trough) | T | 3 |
| home | sleep (lie in bed), eat / drink, read a newspaper, stir a pot, watch TV seated, open the mailbox | T | 2 |
| vehicles | climb in / out, pedal, tractor wheel hands, row, paddle, sled seated, rider on the horse (with Fauna Kit `attachRider`) | T | 3 |
| town life | counter lean, sweep, hammer, saw, knit (seated), sketch / paint at an easel, umbrella hold, elder walk with a cane, darts throw | T | 4 |
| dialog gestures (~28) | nod, head shake, shrug, wave, laugh, chuckle, sigh, arms crossed, hands on hips, scratch head, point, beckon, hand on chest, hands clasped, thumbs up, hand to forehead, wipe brow, rub hands, hug self, look away, lean in, tip hat, hold mug, check notebook, think, wag finger, shush | T | 2 |
| festivals | claps, cheers, barn-dance partner step, ribbon dance, ice-fishing jig, lantern lowered to the water, choir hold | T | 5 |

### 4.5 Animals (Fauna Kit, `faunakit/`)

| id | Animal | Status | How | Who | Round |
|---|---|---|---|---|---|
| hen (brown, white, speckled, black), rooster | chickens | exists (`makeBird('hen')`) | coop behaviour: walk-and-peck, roost at dusk | F | 2 |
| duck, goose | pond birds | exists | swim / dabble, waddle to the coop at dusk | F | 2 |
| fa_cow, fa_bull, fa_ox | cattle | exists (fal, painted) | on the gait | F | 2 |
| cow looks ×2 (dairy black-and-white, belted dark) | variety | **fal (owner)** US$1.00 | Tripo like the set | F | after owner yes |
| fa_sheep, fa_ram | sheep | exists | herd through gates exists | F | 2 |
| sheep_shorn | sheared look (wool regrows over 3 days, swaps overnight) | **fal (owner)** US$0.54; free fallback: a code-tightened wool shell | FLUX edit + Tripo | F | after owner yes |
| fa_goat, fa_pig, horse_fal / horse_fal_plain, fa_pony, fa_donkey, fa_llama | farm animals | exists | on the gait; the saddled horse carries a rider (`attachRider`) | F | 2–3 |
| rabbit | hutch rabbit | exists (`js/critters.js`) | hop, hutch idle, be held | F | 3 |
| chick, duckling | babies | new | new kit bird looks (round body, no tail) following a parent | F | 2 |
| calf, lamb, piglet, kid, foal | babies | adapt first (bone scale: head ×1.3, legs ×1.15, body ×0.55); **fal (owner)** up to US$2.50 if they read wrong | gait handles it | F | 3 |
| bee | bees round hives and flowers | new | procedural critter (striped body, butterfly-style wings, a forage loop home to the hive) | F | 2 |
| dogs (17 types) and cats (7 types), coats × sizes | pets | **CC0 search first** (G6) → `faunakit/assets/pets-cc0/<source>/`, licence + rig report; fallback **new** `faunakit/js/pets.js` code-built body plan | F | 2 (search + decision) / 4 (in game) |
| songbirds (sparrow, finch, robin, swallow, starling), crows, herons, gulls, swans (winter), owls, bats, a hawk, a geese V | birds | exists (12 kinds, 57 looks) | `makeFlock` living-flock behaviour (perch-hop, swim, wade, land at ponds) — **not** the swarm preset (owner ruling 12); House Kit roof and fence perches wired into `planFauna({ roofs })`; the geese V only if the owner says it doesn't read as bugs | F | 2 |
| deer, doe, fox, badger, squirrels, wild rabbits, frogs, butterflies, dragonflies, fireflies, moths, fish shoals | wildlife | exists | Fauna Kit critters + fal deer / fox | F | 3 |
| barn mice | the cat's quarry | exists (rat look, smaller) | runs off, no gore | F | 4 |

**Animal pose clips** (same pose-data format, four-leg rig): lie down + get up, sleep (slow breathing), eat from a trough
or the ground, drink, stand to be milked / brushed, lean into petting (head turn + tail wag), sheep shake after shearing,
hen sit (laying), startle jump, goat hop-up onto low walls, follow-the-leader into the barn at dusk (Crowd Kit herd with
`home` = the barn door). F, round 2–3. **Pet clips:** sit, lie down, sleep curled, beg, jump up (greet), dig loop, carry
stick (mouth socket), drop, shake, roll, play bow, swim paddle, ride (head out of the window), stretch; cat groom, knead,
stalk crouch, pounce. F, round 4.

### 4.6 Crops, trees, forage and food (Biome Kit, Tree Kit, Icon Kit)

| id | What | Status | How | Who | Round |
|---|---|---|---|---|---|
| biomekit `js/crops.js` + `data/crops-look.json` | the crop builder: stems, leaves, heads, fruit, root tops, trellis, per stage; one instanced draw per crop × stage | new | code-built low-poly plants on a small painted crop atlas (leaf, skins, soil); a code-painted atlas first, Codex paint-over later — never untextured | A | 1 |
| spring crops ×15 × 5 stages + clover | radish … asparagus | new | crop builder rows | A | 1 |
| summer crops ×13, autumn ×12, winter ×9 + log mushrooms | × 5 stages, spent (brown) look | new | crop builder rows | A | 2 (summer) / 3 (autumn, winter) |
| giants ×4 | giant melon, cabbage, pumpkin, savoy | new | scaled builder + split look | A | 3 |
| heirloom looks ×44 | striped tomato, purple carrot … | new | colour / pattern rows | A | 3 |
| trellis | wooden trellis for peas, beans, cucumber, grapes, snow peas | new | housekit piece | A | 2 |
| soil tiles | tilled / watered / fertilised / snow / spent texel look | new | the farm ground shader (data texture) | Lead | 1 |
| debris | weeds, stones, sticks, small and big stumps, logs, branches | new / adapt | Biome Kit props (rocks, stumps exist) | A | 1 |
| orchard trees | cherry, plum, peach, orange, apple, pear, walnut, olive, lemon, berry hedge, maple | adapt | Tree Kit species (+ new walnut / citrus rows if missing), fruit clumps | A | 3 |
| forest trees, fallen trunks, stumps, saplings | woodlots, Haskett Wood | exists | Tree Kit `STATES` incl. `fallen`, `stump_broken` | A | 1 |
| forage items ×~45 | mushrooms, berries, nuts, flowers, shells, feathers | new | small Biome Kit prop rows (plants, fungi exist) | A | 2 |
| fish ×30 | every fish (held and in the journal) | new | one parametric fish builder (body, fins, pattern) + painted atlas | A | 2 |
| dishes ×47, staples ×12, goods | food and goods as small 3D props | new | a food prop builder (plate, bowl, loaf, pie, jar) + colour rows | A | 3 |
| item icons | every item's pixel icon | new | baked from the models in a browser (Icon Kit review page, rule 20) | Lead | 1 (spring set) → each round |

### 4.7 Vehicles (new experiment `vehiclekit/`, G8, G17)

Code-built era vehicles from part lists (body panels, round lamps, chrome bumpers, bench seats, wood bed boards, canvas
tops), box-projected UVs onto a **painted atlas** (Codex paint: body paint, chrome, glass, tyres, wood, canvas, rust and
mud wear; a code-painted atlas first so nothing is ever untextured); seats, hitch and pet-seat sockets; wheels and
implements animated; colours as swatch swaps; a review page with turntables and an "In the world" pixel toggle. The
avatar-3d / Roverlands vehicles are references for shapes and seat data only.

| id | Vehicle | Status | Who | Round |
|---|---|---|---|---|
| bicycle | bicycle with a front basket | new | V | 3 (round 1: none; walking) |
| hatchback | Abel's old round-lamp hatchback (dusty in the barn until fixed) | new | V | 3 |
| pickup | 1970s-style round-lamp pickup, 8-crate bed, pet seat in the bed | new | V | 3 |
| jeep | canvas top, spare wheel | new | V | 3 |
| boxtruck | box truck (also Teodor's van look) | new | V | 3 |
| tractor_red / tractor_cab | old red open-cab tractor; a cab version | new | V | 3 |
| trailer, livestock trailer | one-axle trailer; slatted sides + ramp | new | V | 3 |
| attachments ×8 | tiller, wide tiller, seeder, waterer tank, pull-type harvester, mower deck, log grapple, snow plough | new | V | 3 |
| townsfolk vehicles | sedan, station wagon (wood panels), mail van, Ezra's old tractor | new (colour / part variants) | V | 4 |
| school_bus | valley school bus | new | V | 4 |
| railcar | one railcar + carriage (runs on rails at set times) | new | V | 5 |
| ferry_launch, rowboat, canoe, raft, sled | water and festival craft | new | V | 5 |
| horse riding | fal riding horse with `attachRider` | exists | F | 3 |

### 4.8 Buildings, town pieces and farm placeables (House Kit, `housekit/`; owner rule: town pieces live in the kit)

| Group | Pieces | Status | Who | Round |
|---|---|---|---|---|
| settlement presets | `farming-village` (base for the town), `farmstead` (Lark Hollow and Coldwell farm) | exist | A (uses) | 1 |
| Larkfield town layout | the town as a custom preset object (lots, anchors, hours) in `data/world/town.json`, from kit pieces; the preset's fuel station lot replaced by the Kettle diner and a bus stop (no fuel, owner ruling 10) | new data | A | 1 |
| kit additions, round 1 | `cutTag` + `doors` per building in the chunk mesh (cutaway); a night-window emissive mask channel + one `uHkNight` uniform with a seeded per-house lights-on schedule; `material.userData.kind` tags; phone box, bus stop, bandstand, bare flower-clock bed, chalkboard, cork notice board | new | A | 1 |
| farm pieces | farmhouse (3 upgrade looks), barn shell (Abel's old barn holding the car), shipping bin (exists), mailbox (exists), well (exists), woodpile lean-to with 10 fill steps, chopping block, stone pile, tool shed / garage, packing shed, old glasshouse ruin → glasshouse, scarecrow, chest | adapt / new | A | 1 (farmhouse, bin, mailbox, well, woodpile, ruins) / 2 (rest) |
| animal buildings | coop (exists) → big / deluxe looks, barn (exists) → big / deluxe, stable, silo (exists), hives, hutch, troughs (exist), dog house, pet bed, incubator | adapt / new | A | 2 |
| placeables | sprinklers ×3 + drip line, lightning rod, cloche, mushroom log, maple tap, path tiles, fence kinds (post-and-rail, picket, wire) + gates, trellis | new | A | 2 |
| town buildings | post office, general store (exists as a trade), feed & seed + pens (exists), garage + workshop (exists, no pumps), building yard, nursery + greenhouse, diner, bakery, inn (exists), clinic (exists), school, library + cottage, tailor + dye shed, tackle shop + boat shed + pier, sawmill + water wheel, council hall (townhall exists), chapel hall with bell, radio shack + lattice mast (Beacon Hill), ranger hut, print office | adapt / new | A | 1 (general store, feed & seed, garage, council hall, post office, diner) / 2 (the rest) |
| project before / after looks | broken bridge → rebuilt bridge (Net Kit crossing kinds), boarded halt → halt + platform + water tower, shut creamery → creamery, boarded dance hall → dance hall, leaky market hall → new roof, beached ferry + jetty → working ferry, bare flower clock → planted clock, coughing mast → new mast, glasshouse ruin → glasshouse, fallen trees on Mill Road, washed-out upper road; House Kit scaffolding for the 3 building days | new | A | 1 (the "before" barriers) / 3 (the "after" looks) |
| era shop fronts | signs as pictograms (no text in textures), era window displays, awnings | adapt | A | 2 |
| festival dressing | bunting, stage, bale seating, lantern strings, pie table, weigh-in scale, tractor-pull sled, ice huts, cocoa stand, choir risers, gift-swap tree | new | A | 5 |
| interiors | farmhouse, general store, feed & seed (round 1); every other building with a door (round 2–3); furniture from `data/interiors/*.json` (bed, TV, radio, stove, fridge, dresser, counters, shelves, booths) | new | A (plans + furniture) / Lead (cutaway drawing) | 1–3 |

### 4.9 World, sky and effects (renderer, Lead)

| id | What | How | Round |
|---|---|---|---|
| pixel pass | Biome Styles Pixel Art pass moved to a shared module; whole-cell camera + slide by the leftover fraction; world-tied dither; night palette twins; 4 reserved light colours | shared module + `render/pixel.js` | 0–1 |
| ground | chunk meshes (64 m) with the farm tile data texture | `render/ground.js`, `render/farm-tiles.js` | 1 |
| water | Oathwild `water-look.js` + analytic sky reflection: moon glints, stars, dusk colours, shore darkening | `render/water.js` | 1 |
| sky light | sun / moon light, colour table by hour, cloud shadows | `render/sky-light.js`, `data/sky.json` | 1 |
| lamps, windows, headlights, carried light | pooled lights, never added or removed | `render/lamps.js` | 1 (lamps, windows) / 3 (headlights) |
| weather | Biome Kit `createSceneWeather` with the ortho-top additions (§5.3) | `render/weather.js` | 1 |
| tile marker, ripe sparkle, harvest pop, soil puff, water arc | small effects | `render/marker.js`, `render/fx.js` | 1 |
| lightning strike, falling tree, splashes, smoke from chimneys, mud on vehicles | effects | `render/fx.js` | 2–3 |

---

## §5 World, regions and rendering

### 5.1 The valley (G9, G13)

One valley **2.56 × 2.56 km** (10 × 10 tiles of 256 m), baked offline and committed as data. Every farm shares the
valley (the town is the town); per-farm seeds vary the farm's starting scrub, stones and stumps, forage spawns, the
weather year, fish shadows, birds' favourite perches and which side of the farmhouse the pet bed sits.

```
 N  ┌───────────────────────────────────────────────────────────────────┐
    │ UPPER MEADOWS + TARN     │  HASKETT WOOD (north half: jeep/horse)  │
    │ hot spring (locked:      │  ranger hut · fire lookout ridge (12)   │
    │  upper road, 14)         │                                         │
    │──────────washed-out road─┤  HASKETT WOOD (south half) · MILL POND  │
    │ BEACON HILL              │  Greaves sawmill on the Brannock        │
    │ radio shack + mast (3)   │  (locked: fallen trees, Mill Road, 1)   │
    │──────────────────────────┼─────────────── Brannock river ──┐       │
    │ COLDWELL FARM (Ezra)     │ LARKFIELD TOWN (west bank)       │ ORCHARD│
    │ LARK HOLLOW (your farm)  │ square · flower clock · shops ·  │ RISE  │
    │ ~260 × 220 m, woodlot E, │ council hall · market hall ·     │ Mirela │
    │ farm pond, old oak       │ dance hall · chapel · school ·   │ (bridge│
    │ ── 400 m lane to town ── │ library · creamery (shut)        │  4)    │
    │                          │ ═══ broken bridge (4) ═══════════╡────────│
    │ MEADOWS (forage)         │                                  │ LARK- │
    │                          │                                  │ FIELD │
    │──────────────────────────┴──── county road ─────────────────│ HALT  │
    │ STILLWATER LAKE shore: Fergus's tackle shop, boat shed, pier │ (8)   │
    │        ~~~~~~~~~~~~~ HERON ISLE (ferry, 15) ~~~~~~~~~~~~~~  └───────│
 S  └───────────────────────────────────────────────────────────────────┘
```
- **Distances** (G16): farm gate → town square 400 m (jog 80 s ≈ 1.7 game hours; bicycle ≈ 55 min; car ≈ 25 min); farm
  → lake shore 500 m; town → sawmill 600 m; town → halt 700 m; across the valley ≈ 2.5 km (car ≈ 2 real minutes).
- **Farm:** ~260 × 220 m; a 40 × 30 m cleared field to start with 9 tilled tiles; the farmhouse, Abel's old barn (the car
  inside), the well, woodpile, chopping block, shipping bin, mailbox; the old glasshouse ruin; build plots for coop, barn,
  silo, stable; the woodlot on the east edge (~60 trees); the farm pond; the old oak.
- **Locked areas** sit behind real obstacles drawn in the world: fallen trees across the Mill Road, the broken bridge,
  the washed-out upper road, the beached ferry, the boarded halt. Opening one changes the **state layer** (a barrier
  removed, a crossing opened, colliders updated, a building's "after" look), never the bake.

### 5.2 How the valley is baked — `tools/bake-world.mjs` (helper A; one heavy Node job, never during browser tests)

1. **worldbuild** `runPipeline(brief, { seed })` with `data/world/brief.json`: 2.56 km bounds and a **pinned map**
   (worldbuild `pin.js`) of the layout above; themes farmland / oldwood / lake; the Brannock from the north into
   Stillwater Lake; places (farm, Coldwell, town, sawmill, radio hill, halt, lake shore, isle, meadows, tarn) → terrain
   heights (2 m), water, biomes (4 m), regions, places, fields.
2. **netkit** `planNetwork(...)` for roads with **era surfaces** added in netkit (not a game copy): county highway 7 m
   tarmac with a painted centre line · village road / lane 5 m (tarmac in town, gravel outside) · farm track 3.5 m (dirt
   with a grass strip) · footpath 2 m. The town square stays cobbled (medieval styles may stay). Crossings from House Kit
   bridge kinds; the broken bridge is a crossing with a `broken` state closed until its project opens. Driveways and
   parking bays from the House Kit lots.
3. **housekit** `planSettlement`: the town from `data/world/town.json` (the farming-village preset shape, extended with
   Larkfield's lots; no fuel station) and `farmstead` for Lark Hollow and the Coldwell farm. **The player's later
   buildings are not baked**: they are farm state drawn by the same kit at run time.
4. **biomekit** `planRegion({ biomeAt, bounds, seed, avoid })` per tile: trees (Tree Kit species, sizes per rule 74 —
   big trees 10–15× a person), shrubs, rocks, props and colliders, avoiding roads, plots, the farm field and every House
   Kit footprint (rules 24–25).
5. **Out:** `data/world/map.json` (places, regions, roads, crossings, lamps, spawn points, shop doors), `places.json`
   (lots + anchors → place ids, §2.18), `tiles/*.wbt` (worldbuild `writeTile`), `scatter/*.json` per tile,
   `towns.json`, `nav/*.bin` (coarse 2 m grid per tile + the road graph), `state-layer.json` (barriers and their
   projects), `hash.json` (cache-busting). Committed, so the server never runs the kits.
6. **Tile reader** `js/world/terrain.js` (the worldbuild report's missing `worldFromTiles`): `heightAt`, `waterAt`,
   `biomeAt`, `roadAt`, `regionAt`, `walkable`. **The farm is levelled flat** in terraces at bake time (low stone walls
   where the land steps), so every tile is flat and the marker never floats.

**Collision** (`js/world/walk.js`, one pure module for the sim and the client's prediction, rule 22): ground
`heightAt`, steps ≤ 0.6 m walkable; shallow water (< 0.5 m) wadeable at half speed, deeper is a wall (no swimming; boats
are vehicles); circles for trees, rocks, props, animals, people (0.35 m); boxes for House Kit buildings, interior walls
with door gaps, fences with gate gaps, parked vehicles; an 8 m spatial hash of static colliders per tile; dynamic bodies
through `shared/crowd.js resolveOverlaps` (players `fixed`). NPC paths: a coarse 2 m A* inside a region + the road graph
between regions.

**Interiors: cutaway in place** (G9): copy Oddhaven `js/sim/interior.js planInterior` into `js/world/interior.js`
(adapted to House Kit footprints) and `js/client/interior-view.js` into `js/client/render/interior.js`. The roof and the
camera-facing (south) wall of a building sink in the vertex shader by its `cutTag` when any local player is inside —
nothing is rebuilt; rooms are lit by their lamps and the time of day as a uniform. Remote players inside a building you're
not in: you see the roof and their name tag with a small "inside" glyph. Multi-floor only for the porch farmhouse and the
inn (stairs swap the cut floor). Furniture from `data/interiors/*.json`; interactive furniture is a spot with a verb the
context button names ("Watch TV", "Cook", "Sleep", "Change clothes").

### 5.3 Rendering — `js/client/render/*` (Lead)

**Camera:** orthographic, **fixed** (never turns), looking north, 50° down (T: `cam.pitch`, 45–60). Zoom steps by the
short side of the screen in ground metres: Near 14 m (close work, interiors, festivals) · **Normal 18 m** · Far 26 m ·
Drive 30–34 m (automatic in a vehicle, eased with speed). Zoom changes ease over 0.35 s; no free zoom. Look-ahead: 2.5 m
on foot, up to 9 m in a vehicle, eased (`1 − exp(−k·dt)`, k = 4). Every device sees the same ground on its short side, except phone portrait, which multiplies every zoom by `cam.portraitZoom` (0.72; lead 2026-12-02: the farmer was too small on a tall screen).

**Pixel size:** ~12 cells per metre at Normal on every device: `cellsShort = 216` cells across the short side (Settings:
Chunky 180 / Normal 216 / Fine 270); `pix = max(2, round(shortSideDevicePx / cellsShort))` in device pixels so every
cell is the same size; the canvas may hang a few pixels past the edge. A person ≈ 20 cells tall; a crop tile ≈ 12 × 9
cells. Tabard bodies use 512² textures in the world.

**Steady pixels** (the Splat Town lesson; every frame, in this order): read input → step the sim for what the clock owes
(your own farmer / vehicle predicted at 1/30 s; snapshots from the Worker or server taken in) → **drawn positions**
(your own blended between the last two predicted steps, corrections faded `exp(−dt·14)`; others drawn 100 ms behind on the
sim clock; townsfolk from the pure schedule at the drawn time) → **camera target** = your drawn position + look-ahead,
damped (always the drawn position, rule 51) → **snap and slide**: `R = (1,0,0)`, `U = cross(VIEW, R)`,
`cell = viewShort / cellsShort`, `er = target·R / cell`, `eu = target·U / cell`, `sr = round(er)`, `su = round(eu)`;
the ortho camera stands at `R·sr·cell + U·su·cell + VIEW·(target·VIEW)` with a frustum one cell wider on each side; the
low picture is `(lowW + 2) × (lowH + 2)` → render the low picture; the screen pass samples
`uv' = (1 + uv·low + sub) / (low + 2)` with `sub = (er − sr, eu − su)` (Splat Town's blit; picking maps through the same
slide) → **the dither is tied to the world**: the Bayer index is `cell + (sr, su)` → HTML overlays placed from drawn
positions through the same slide, on whole CSS pixels, decluttered. Day-one test: `tests/client/smooth.test.mjs` feeds
uneven frame times (30 / 60 / 144 Hz and jittery) at walk, jog and drive speeds and asserts a still point moves ≤ 1 screen
pixel per frame in a near-constant step.

**The pixel pass** (Biome Styles `patch.js`, `post.js`, `maths.js`, `styles/pixel.js` moved into a shared module by the
lead in round 0 — Biome Styles imports it back; no copy in the game, rule 45): scene into a half-float target at low
resolution with depth → 4 light bands (uniforms) → NaN / infinity clamp, cap at 6 (rule 87) → palette match in OKLab with
ordered dither (Soft 0.6) → a 1-cell outline from depth (ink by kind: grass 0, leaves 0.4, ground 0.55, props / people 1)
→ **Vale 32** palette by day; at night the same 32 entries slide to hand-picked **night twins** (`data/palettes.json`,
uniform lerp, no shader rebuild, rule 29); **four reserved light colours** never remapped: lamp amber `#ffbe6e`, window
warm `#ffd890`, moon silver `#dfe8ff`, lightning white. Materials carry `material.userData.kind` (leaf, bark, rock,
ground, grass, water, glass, lamp) — added in the kits. Settings → Colours: Palette / Full colour. UI text never goes
through the filter.

**Day and night** (owner ruling 21): sun and moon arcs from `js/sim/sky.js`; a light colour table by hour
(`data/sky.json`, eased): dawn rose-gold, morning pale yellow, noon white, golden hour amber, dusk violet-pink, blue hour,
night blue-black with silver moonlight, × weather multipliers from `sceneTargets(cond).light`. **One shadow light** — the
sun by day, the moon by night — cross-faded at zero intensity around dusk and dawn; never added, removed or hidden; the
shadow box follows the snapped camera in whole shadow texels. **Street lamps** (Oathwild `render/lamps.js`: one points
draw for every lamp glass, one instanced additive pool draw, 0 / 2 / 3 real lights jumping to the nearest lamps) — the
pools become stepped rings in the pixel look. **Windows** glow from the House Kit night mask (`uHkNight`, a seeded per-house
lights-on schedule baked as a vertex attribute; the farmhouse when someone's in). Car headlights as additive ground decals,
on at dusk and in rain or fog. A carried battery torch / lantern uses one reserved pooled light.

**Moonlight on water** (owner ruling 21): the water material (from Oathwild `water-look.js`: Fresnel, depth foam,
ripples) evaluates the **sky function** (gradient + stars + moon disc + glow, the same `skyAt` as the light table) along
the view ray reflected off the rippled normal. With the camera fixed at 50°, still water reflects the sky 50° up to the
north; ripples spread that into a band; when the moon passes that part of the sky a **broken path of bright 1-cell
glints** forms on every pond, river and puddle and drifts as the moon moves. The moon's arc is tuned to cross that band
for a few hours most nights (art-directed, said plainly in the hand-back). Glints are brighter than 1 so they land on the
reserved moon silver; ripple noise is world-tied so glints don't swim. Stars reflect as rare single cells on calm water;
by day the same code gives sky-blue water, golden-hour copper and grey storm water; a depth-based darkening within 1–2 m
of shore sells the mirror. Full-moon fishing nights look special (and the golden tench bites).

**Weather visuals:** Biome Kit `createSceneWeather(scene, { wind, sun, hemi, heightAt, quality })` drives trees, ground,
grass, rocks and light from one conditions object (`uWet`, `uSnow`, `uDry`, flash). Asks for the kit (the lead adds them
in the kit if the kit owner hasn't): `view: 'ortho-top'` (no sky dome or horizon fog; fog as a world-tied drifting ground
layer, thicker over water and low ground); streak sizes in cells (rain ≥ 1 cell wide and 3–6 long, slanted; 1-cell snow;
1–2-cell splash rings); fill only the camera's ground box + 4 m. Lightning = a 2-frame exposure lift + the full-bright
palette ("Calm lightning" caps it). Heatwave: warm palette shift + parched ground + a 1-cell shimmer only over roads.
Drought: dry trees and grass, cracked decals on dry fields. Wet: puddles, darker soil, shiny roads — watered farm tiles
use the **same** dark-soil look, so rain visibly waters the field. Snow: cover on ground, roofs, trees. Cloud shadows
(Oathwild `atmos.js`, world-tied, drifting with the wind) are the "cloudy day" signal from above.

**Performance budget** (mid phone, Low): ≤ 90 draw calls (ceiling 140) incl. shadows; ≤ 180k triangles (300k); low
picture ~235 × 510 cells; ≤ 10 full Tabard bodies drawn (14 ceiling; Oathwild `budget()` nearest first); ≤ 5 ms JS per
frame (8); ≤ 250 MB GPU (350); 0 shader builds after loading. How: 64 m render chunks (one ground mesh, one merged House
Kit mesh, one merged fences / roads / props mesh each); Tree Kit `makeForest` per 64 m block; instancing for Biome Kit
props, crops (one draw per crop × stage), animals, birds; a 5 × 5 chunk ring streamed (≤ 1 chunk built per frame,
prefetched along a vehicle's velocity); shadows only inside the camera box + 12 m; quality settings thin only what nothing
collides with (rule 22b: grass, flowers, birds, critters, splashes).

---

## §6 Tech layout

### 6.1 Folders and files (`playground/prototypes/larkfield/`)

```
index.html                 the one page (title → play), stopPageZoom, import map, module entry
README.md                  Status / Play / Next / Parked + round history + hand-back cards
css/                       larkfield.css (tokens, frames), hud.css, windows.css, shop.css, map.css, creator.css, talk.css
docs/                      BRIEF.md, brainstorm-*.md, PLAN.md (this), feel-log.md
data/
  tuning.json changelog.json bindings.json palettes.json sky.json weather.json weather-words.json
  items.json crops.json tools.json trees.json animals.json buildings.json pets.json fish.json forage.json recipes.json
  shops.json vehicles.json implements.json skills.json farm-level.json milestones.json intros.json projects.json
  people.json relations.json schedules.json festivals.json mail.json lines/*.txt lines.json topics.json
  interiors/*.json sounds.json
  world/ brief.json town.json map.json places.json towns.json state-layer.json hash.json tiles/*.wbt scatter/*.json nav/*.bin
js/
  sim/      PURE farm world: world.js (createFarmWorld) clock.js sky.js overnight.js energy.js farm.js crops.js
            weather-day.js tools.js vehicle.js trailer.js crates.js forest.js animals.js pets.js fishing.js forage.js
            cooking.js economy.js shop.js skills.js farm-level.js intro.js projects.js people.js gifts.js mood.js
            schedule.js talk.js festivals.js mail.js log.js save.js save-summary.js rng.js items.js
  world/    PURE map: terrain.js walk.js nav.js places.js interior.js state-layer.js
  net/      protocol.js (validator + rates) snap.js (deltas) link.js (Worker | socket, one interface)
  worker/   sim-worker.js (runs js/sim/world.js for solo; same messages as the server)
  client/
    main.js app.js save-local.js
    input/  bindings.js touch.js pad.js keyboard.js hints.js cursor.js
    render/ pixel.js camera.js chunks.js ground.js farm-tiles.js crops.js houses.js interior.js trees.js props.js
            water.js sky-light.js lamps.js weather.js people.js portrait.js animals.js birds.js pets.js vehicles.js
            marker.js fx.js
    ui/     kit.js card.js names.js notify.js hud.js title.js farms.js creator.js naming.js loading.js menu.js
            backpack.js journal.js summary.js map.js map-paint.js talk.js people.js skills.js projects.js animals.js
            adopt.js wardrobe.js garage.js shop.js stall.js cooking.js fishing.js settings.js invite.js report.js tv.js
    audio/  sound.js (Sound Lab bridge, beds, engine synth from Roverlands sounds.js) music.js
server/     main.mjs hub.js store.js rgs.mjs admin.js static.js     (Oathwild's skeleton; round 4)
ops/        start.sh install.sh larkfield.service larkfield-dev.service                (round 4)
tests/      sim/*.test.mjs world/*.test.mjs net/*.test.mjs client/*.test.mjs walk.mjs ui/*.mjs fixtures/
tools/      bake-world.mjs build-lines.mjs season-bot.mjs coop-bot.mjs phone-check.mjs
```
Kit changes are made **in the kits** and documented in each kit's README (owner rules): biome-styles (shared pixel
module), housekit (cutTag, doors, night windows, era pieces, farm pieces, before / after looks, interiors' furniture),
netkit (era road surfaces), biomekit (`accuracyBonus` in `weather.js`, the ortho-top weather options, `js/crops.js`, food
and fish props), treekit (`userData.kind` tags, orchard rows), faunakit (farm behaviour, babies, bee, pets), tabard (the
whole wardrobe and clips), and the new `vehiclekit/` experiment (with its `data/experiments.json` row, CLAUDE.md table
line, `docs/playground.md` line, the `ALLOW` list in `prototypes/thousandvale/server/static.js`, README and tests).

### 6.2 The sim contract (written by the lead in round 0; everyone codes against it)

```js
// js/sim/world.js — pure; no DOM, no three, no Date.now
export function createFarmWorld({ seed, save, data, now }) → {
  step(dt, inputs),            // inputs: [{ player, seq, mx, mz, act, held }] at 30 Hz
  apply(player, msg),          // ui / use / drive messages → { ok, why, events }
  snapshot(forPlayer),         // what that player needs (≤ 60 m around them + their UI state)
  endDay(),                    // §2.1 overnight order → { summary per player, events }
  export(), events() }         // save object (§2.23); events since last call
```
`data` is every JSON in `data/` (loaded by the Worker / server). `tests/fixtures/mock-state.json` is a full snapshot the UI
renders from before the sim is wired.

### 6.3 Protocol — `js/net/protocol.js` (the same over `postMessage` and the WebSocket)

- **Up:** `hello { token, name, ticket? }` (+ `farm { code }`, `host { farm }`, `watch { code }`) · `in { seq, mx, mz,
  act, held }` at the sim rate · `use { tile | thing | person, verb, item? }` · `ui { op, … }` (buy / sell / undo, gift,
  ship, give to a project, wear, adopt, rename, sell an animal, pick a perk, sleep, cook, set stall) · `drive { seat, … }`
  (enter, exit, hitch, implement) · `say { text }` · `ping`.
- **Down:** `welcome { you, code, farm summary, clock, weather, stateLayer }` · `s { t, ack, d }` 20 Hz delta snapshot
  within 60 m of each player (players, vehicles, animals, pets, crates, interrupted townsfolk) · `tiles { patch }` (changed
  farm tiles as runs) · `ev { … }` (harvested, sold, gift reaction, mail, level up, strike, festival) · `day { summary }`
  · `ui { … }` (shop views, quotes, results) · `err { why, msg }` (plain words, written on the button or row, rule 10) ·
  `room { players, host, perms, public }`.
- JSON frames (permessage-deflate on the socket); a validator per message type (anything not listed is dropped); rate
  buckets (`in` 30/s, `act` 12/s, `ui` 8/s, `chat` 2/s). A busy snapshot ≈ 1–2 KB before deflate.

### 6.4 Solo Worker (rounds 1–3)

`js/worker/sim-worker.js` runs `js/sim/world.js` in a module Worker at 20 Hz (animals 10 Hz), speaking the protocol over
`postMessage`; `js/net/link.js` hides whether it's the Worker or a socket. Solo needs no network and no server; the main
thread only predicts the player and draws. Day end for a 57k-tile farm takes a few ms in the Worker. Rounds 1–3 ship as a
**static playground game** (no server unit).

### 6.5 Server (round 4) — copy of Oathwild's skeleton

`server/main.mjs` + `hub.js` + `store.js` + `rgs.mjs` (Oathwild: persistent worlds with an owner, 4-letter codes without
look-alike letters, JSON on disk with `.tmp` + rename, account keys via ticket redeem, seats kept, save on SIGTERM,
interest-limited snapshots) + Wyrmroad's `snap.js` deltas and host passing + Wyrmroad's `admin.js` (feed + actions) +
`static.js`. The server imports only `js/sim`, `js/world`, `js/net`, the baked `data/` and `shared/crowd.js` — never the
kits (they ran at bake time); `tools/server-imports.mjs` checks it before every go-live. Caps: 40 open farms
(`MAX_OPEN_FARMS`, a polite "busy" refusal); empty farms close after 2 min; ~5–15 MB per open farm; ~1–3 % CPU per active
farm on the 1 vCPU droplet.

### 6.6 Deploy

- **Rounds 1–3:** a normal playground game: `tools/go-live.sh larkfield` (Git Bash on this PC) → games.json entry
  (`type: playground`) + a real in-game screenshot (1280 × 720) + the What's new entry; then `rads-game-server
  tools/deploy.sh update playground`. A live look (desktop + phone) via `tools/live-look.mjs larkfield`.
- **Round 4 (server):** subdomain `larkfield.games.radgh.com`; games.json `{ "server": { "unit": "larkfield", "port":
  8680, "ws": "/ws/larkfield" } }`; ports stable 8680 / https 8682, dev 8681 / 8683 (G23; checked against
  `tools/README-servers.md` before taking them); `ops/` units linked, **not enabled** (`tools/game-servers.sh start`; the
  reaper stops them after 24 h); RGS repo: `update_larkfield()` copied from `update_oathwild()` with an ALLOW list of only
  `prototypes/larkfield` + `shared`; `/etc/larkfield/env`; `larkfield` added to `REPORT_GAMES` (`api/src/reports.js`) and
  `FEEDS` (`api/src/admin.js`); order: `tools/go-live.sh larkfield` → `deploy.sh update playground` FIRST → `deploy.sh
  update larkfield`. Saves in `/var/lib/larkfield/farms/`.

---

## §7 Build rounds

**How rounds work** (from the tech brainstorm, the PC rules and `playground/CLAUDE.md`):
- **Lead + up to 3 helpers per round.** Helpers **never edit the same files**: each step below names the paths its owner
  may touch; anything needed outside them is asked of the path's owner through the checklist, never made directly. A
  kit README that two helpers both touch is updated by the lead at the end of the round from the helpers' checklist notes.
- **One heavy job at a time on this PC** (browsers through `tools/browser-guard.cjs`, never a browser and Blender at
  once). **Helpers run node tests only; the lead does every browser look**, one at a time. Never the full playground
  suite unprompted.
- Every step ends with its acceptance check passing, then a commit by path (sandbox: auto-commit) and a tick in
  `D:\playground\agent\larkfield-checklist.md`.
- **Every round ends live** (owner: "push it live, always"): go-live, the What's new entry, the README status block and
  the hand-back card (§9).
- Round 1 is tonight's must-have; rounds 2–6 follow back to back while the session lasts (the checklist keeps the place
  across a disconnect). If the current Tabard helper is still in `avatar-3d/tabard` when round 2 is due, **round 3 runs
  before round 2** (it touches no Tabard files).

Roles: **Lead** (renderer, input, audio, app, integration, browser looks, go-live) · **A** world + kit art · **B** sim ·
**C** UI + written content · **T** Tabard · **F** Fauna Kit · **V** Vehicle Kit · **S** server.

### Round 0 — lead alone, ~1 hour (helpers wait)

| Step | Work | Paths | Acceptance |
|---|---|---|---|
| 0.1 | Scaffold: `index.html` (import map, `stopPageZoom`), README with the Status / Play / Next / Parked block, `css/larkfield.css` tokens, `data/changelog.json`, `docs/feel-log.md`, `tests/walk.mjs` with `strict: true`, the §6.1 folders | `prototypes/larkfield/**` | `node tools/game-lint.mjs prototypes/larkfield` clean; `node --test prototypes/larkfield/tests` runs green (empty) |
| 0.2 | Contracts: `js/net/protocol.js` (every message + validator), `js/sim/world.js` interface stub + `js/sim/rng.js`, two example rows in every data file of §6.1, `tests/fixtures/mock-state.json` (a full snapshot: farm, bag, clock, weather, people nearby, a shop view, a summary) | `js/net/protocol.js`, `js/sim/world.js`, `js/sim/rng.js`, `data/*.json`, `tests/fixtures/` | protocol test: unknown / oversize / flood messages dropped; mock state validates against the protocol |
| 0.3 | `data/tuning.json` with every §8 key (format `{ value, min, max, step, label, group, unit, note }`) + `tests/tuning-pending.json` listing keys whose reader comes in a later round | `data/tuning.json`, `tests/` | tuning file parses; pending list ⊆ keys |
| 0.4 | Move the Biome Styles pixel pass (`patch.js`, `post.js`, `maths.js`, `styles/pixel.js`) into a shared module `biome-styles/js/shared-style/`; Biome Styles imports it back | `biome-styles/**` | one browser screenshot before / after: Pixel Art look unchanged; Biome Styles tests green |
| 0.5 | Post the round-1 ownership table into the checklist; brief A, B, C | checklist | each helper's brief lists its paths and steps |

### Round 1 — the first playable game (tonight, ~5–6 hours, 3 helpers + lead)

**Round 1 must end with:** make a farmer → walk the farm → till / plant / water with the tile marker and hold-to-row →
sleep → the summary → crops grow → harvest → ship → money in the morning → walk the 400 m lane to town → buy seeds in a
detailed shop → talk to 6 townsfolk with a 3D portrait → TV and radio forecast with a 3-day outlook → rain waters the
field → day / night with lamps, lit windows and the moon on the pond → phone portrait, phone landscape, desktop, pad →
live on games.radgh.com.

**Helper A — world and spring crops.** Paths: `tools/bake-world.mjs`, `data/world/**`, `data/interiors/**`,
`js/world/**`, `tests/world/**`, `housekit/**`, `netkit/**`, `treekit/**` (kind tags only), `biomekit/js/crops.js`,
`biomekit/data/crops-look.json`, `biomekit/tests/crops.test.mjs`.

| Step | Work | Acceptance |
|---|---|---|
| A1 | `data/world/brief.json` with the pinned §5.1 layout; `data/world/town.json` (the farming-village preset shape with Larkfield's lots and hours, the fuel lot → the Kettle + bus stop); farmstead layouts for Lark Hollow and Coldwell | `checkSettlement(town).issues` = [] (every anchor reachable, vehicles fit); every shop in `shops.json` has a lot and a door |
| A2 | Kit additions: netkit era surfaces (tarmac, gravel, dirt track, footpath, centre line); housekit `cutTag` + `doors` per building, the night-window mask + `uHkNight` + seeded lights-on attribute, `userData.kind` tags, phone box, bus stop, bandstand, bare flower-clock bed, chalkboard; the "before" barriers (fallen trees on Mill Road, broken bridge, washed-out road, beached ferry, boarded halt / creamery / dance hall, leaky market hall) | `node --test housekit/tests netkit/tests` green; each new piece on the kit's review page (the lead looks) |
| A3 | `tools/bake-world.mjs` (worldbuild → netkit → housekit → biomekit) → `data/world/*` incl. `places.json`, `state-layer.json`, `nav/*` | the bake is byte-identical twice; < 60 s; data < 20 MB |
| A4 | `js/world/terrain.js` (tile reader), `walk.js`, `nav.js`, `places.js`, `state-layer.js`, `interior.js` + `data/interiors/` for the farmhouse, General Store and Feed & Seed | `terrain.test` (reader == bake at sample points); `walk.test` (every road and bridge walked and driven along 3 lines both ways every 1 m); `layout.test` (no tree / prop / house on a road or deck; every door onto a street; trees ≥ 10× a person); `farm-flat.test`; `places.test` (every schedule place resolves; every anchor reachable); a barrier blocks until its project opens it |
| A5 | `biomekit/js/crops.js` + `crops-look.json`: the crop builder on a code-painted crop atlas; 15 spring crops × 5 stages + clover + spent look; farm debris (weeds, stones, sticks, stumps) from Biome Kit props | `crops.test`: every crop × stage builds, has a texture, stays under its triangle budget (≤ 300 a plant at stage 4), and instancing gives one draw per crop × stage |

**Helper B — the sim.** Paths: `js/sim/**` (except `vehicle.js`, `trailer.js`, `crates.js`), `js/net/snap.js`,
`js/net/link.js`, `js/worker/**`, `tests/sim/**`, `tests/net/**`, `tools/season-bot.mjs`, `data/crops.json`,
`data/items.json`, `data/tools.json`, `data/shops.json`, `data/weather.json`, `data/weather-words.json`,
`data/intros.json`, `data/recipes.json`, `biomekit/js/weather.js` + `biomekit/tests/weather.test.mjs` (the
`accuracyBonus` option only).

| Step | Work | Acceptance |
|---|---|---|
| B1 | `clock.js`, `sky.js` (sun / moon arcs, 8 moon phases a season), `overnight.js` (the §2.1 order as a list of pure steps; later rounds fill steps in), `energy.js`, bed / nap / pass out | `clock.test`: rollover, pass out at 02:00 → 07:00 at 60 %, late-bed refills, pause rules solo vs co-op, the 12 / 16 / 20-minute settings; `sky.test`: dark hours per season, full moon on day 15 |
| B2 | `weather-day.js` on the kit: `forecast` for `temperate_mixed`, `fixups`, `outlook`, `weatherAt`; the kit's `accuracyBonus` option with a kit test; forecast lines for TV / radio / journal (text keys) | over 20 seeded years: forecast honesty matches the kit's accuracy ±3 %; fixups hold (no rain days 1–3, no storm on festival days); ≥ 6 snow days a winter and ≥ 2 heatwave days a summer on 5 seeds (else nudge, documented) |
| B3 | `farm.js` + `crops.js`: tile arrays, every tile verb, the context-tool resolver, hold-to-row stepping, growth / waiting / grace / spent, quality, soil health, fertiliser slots, delights; **all 45 crop rows** in `data/crops.json` | `farm.test` + `crops.test`: a missed watering waits and never kills; rain waters every outdoor tile; a season change gives 3 days of grace; quality distribution of a new player is mostly Good; the same verbs called by a fake implement over a 3-wide strip give the same result |
| B4 | `items.js`, `economy.js` (bin, index, glut), `shop.js` (`view`, `quote`, `apply`, `undo`, buy back, deals, Max with its named limit); `data/items.json`, `data/shops.json` (every shop's row; Feed & Seed and General Store stocked) | `shop.test`: `quote()` == result for every op; undo restores coins and items exactly; Max names its limit; daily prices stay in their band; the bin stays steady |
| B5 | `people.js`, `gifts.js`, `mood.js` (basic needs), `talk.js` (slot → filter → score → pick, seeded per day; reads `data/lines.json`), `schedule.js` (`scheduleAt`, `pathAt` over `places.json` — a fixture until A3 lands) | `schedule.test`: every round-1 person reachable at every block, nobody inside a wall, the same answer for the same clock; `talk.test`: no line twice in 5 days; gift limits; known likes recorded |
| B6 | `world.js` filled in (`step`, `apply`, `snapshot`, `endDay`, `export`), `log.js`, `mail.js` (letters + attachments), `intro.js` (week 1), `save.js` v1 + migrations scaffold + `save-summary.js` (`describe`), `js/worker/sim-worker.js`, `js/net/link.js` (Worker side), `js/net/snap.js` | `save.test`: round-trip of every field; `link.test`: a scripted session gives the same stream twice; `world.test`: a scripted day 1 (till, plant, water, ship, sleep) gives the expected summary |
| B7 | `tools/season-bot.mjs` (a scripted spring farmer + an idle bot) | the bot reaches ~18,000 coins by spring 28 (±25 %); the idle bot < 20 % of that; a report in `test-results/larkfield/season-<seed>.json` |

**Helper C — screens and the first six people.** Paths: `js/client/ui/**`, `css/**`, `tests/client/ui-*.test.mjs`,
`tests/walk.mjs` (screen entries), `data/people.json`, `data/schedules.json`, `data/relations.json`, `data/lines/**`,
`data/lines.json`, `tools/build-lines.mjs`.

| Step | Work | Acceptance |
|---|---|---|
| C1 | `kit.js` (windows, `lf-` classes), `card.js`, `names.js`, `notify.js`, the almanac theme + pixel 9-slice frames (drawn as small PNGs from code) | `notify.test` (50-event burst: ≤ 1 on screen, ≤ 3 queued, nothing twice, journal-only kinds never toast, nothing while a window is open); `names.test` (no raw id ever shown) |
| C2 | Title, My farms, the creator (Tabard read-only, today's parts), Names, Loading | each screen in `walk.mjs` (strict) rendering from `mock-state.json`; game-lint clean |
| C3 | `hud.js`: clock pill (tap / long-press), ☰, item chip + tool strip, context-button label and greyed reason, the stick drawing (from the lead's input state), money slide, energy bar rule, toast slot | HUD layout numbers for 360 / 390 / 414 portrait, two landscape sizes and desktop in a pure test (no overlap, buttons ≥ 48 px) |
| C4 | ☰ menu, Backpack + hotbar + chests, Journal (Today, Letters, Requests, Calendar, Prices, Log), the end-of-day summary, Settings (all tabs; unbuilt options hidden), What's new, Credits, Report a bug | in `walk.mjs`; the summary count-up and "save before the sheet" order in a pure test |
| C5 | The **full shop** (§3.21: Buy / Sell / Buy back / Orders, basket, compare, filters incl. Ripens in time, sort, search, deals, sparkline, keeper portrait slot, hours) + the shipping-bin panel | pure test: every number shown comes from a `quote()` result in the mock; greyed rows carry their reason |
| C6 | `talk.js` dialog layout — `talkLayout(canvasW, canvasH)` returns the portrait rectangle and text box in canvas pixels (the lead's portrait pass uses it), typewriter, choices, gift mode — and the TV / radio screen | layout test for every phone size × orientation: the portrait never overlaps text, the speaker's world spot stays uncovered |
| C7 | People data for **Agnes, Ezra, Mabel, Teodor, June, Otto** (sheets from the brainstorm with the §2.17 fixes, birthdays from §2.18, `look.round1` stand-ins), their schedules, voice sheets, **lines for levels 0–4** (greet, small, chat topics, gift tiers, bye, shop lines), `tools/build-lines.mjs` | lines test: ≥ 3 lines per reachable greeting combination for these 6, ≤ 140 characters, no banned word, no unresolved `{…}` |

**Lead — renderer, input, sound, app.** Paths: `js/client/render/**`, `js/client/input/**`, `js/client/audio/**`,
`js/client/main.js`, `js/client/app.js`, `js/client/save-local.js`, `index.html`, `tests/client/smooth.test.mjs`,
`tests/client/pixel.test.mjs`, `data/bindings.json`, `data/sky.json`, `data/palettes.json`, `data/sounds.json`,
`data/changelog.json`, README.

| Step | Work | Acceptance |
|---|---|---|
| L1 | Pixel pipeline (shared module + slide + world-tied dither + reserved colours + night twins), ortho camera, zoom steps, look-ahead — on a small test tile until A3 lands | `smooth.test` + `pixel.test` green |
| L2 | Chunk streaming from A's data; ground + the farm tile data texture; crop instancing (A5); tile marker, ripe sparkle, harvest pop, soil puff, water arc | one browser look: the field reads at a glance (dark watered soil, stages, sparkle) |
| L3 | House Kit chunks + cutaway (farmhouse, 2 shops); trees and props; water with sky reflection and moon glints; sky light + night palette; lamps + windows; Biome Kit weather scene with the ortho-top asks | browser looks at dawn, noon, dusk, night (moon on the pond), rain, snow, fog — screenshots looked at; draw calls / triangles inside §5.3 on a phone-sized window; 0 shader builds after warm-up |
| L4 | Tabard people: the farmer + 6 townsfolk from `people.json` (budget, 512²), a Larkfield-side clip map; the portrait pass into C6's rectangle | a talk on phone portrait and landscape: portrait in place, gestures play, no flicker |
| L5 | Input: floating stick, context button, hold-to-row, tap-to-walk, keys, pad, `bindings.json` | `bindings.test` (every key one owner); a phone touch check of the stick and button |
| L6 | `app.js`: the Worker link, title → creator → names → loading → farm, UI fed from live snapshots instead of the mock; `save-local.js` (IndexedDB day save + resume points) | the player-path spec below passes in one browser run |
| L7 | Sound, minimal and grounded: footsteps (grass, dirt, gravel, wood), hoe, water, the harvest pop, coin count-up, door, mailbox, rain and birdsong beds, the text-blip — Sound Lab ids, no jingles | sounds play from the Effects / Ambience buses; nothing loops but beds |
| L8 | Integrate, fix, strict walk (`WALK=1`) on desktop + phone, the phone check, README card, What's new entry, **go live** (static) | **Round-1 player path:** title → create → names → farm; W moves up the screen; till, plant, water (marker + hold-to-row); sleep → summary → stages grow; harvest → ship → coins next morning; walk to town; buy seeds (basket + Ripens in time); talk to all 6 with a portrait and a gift; TV + radio forecast; a rain day waters the field; night with lamps, windows and moon glints; every menu by keyboard AND pad; phone portrait + landscape; zero console errors; live link opens on desktop + phone (`tools/live-look.mjs larkfield`) |

### Round 2 — the farmer's wardrobe and the deep systems (~5–6 h; after the current Tabard helper finishes)

**Helper T — Tabard** (paths: `avatar-3d/tabard/**`). T1 engine options (`boxes`, `overlay`, `skirt_knee` / `coat_knee`
geosets, `grip_l` two-hand reach) — acceptance: Tabard qa (mesh health, qa-poke, qa-anim) green on both bodies. T2 body
fits (6) — `tb_measure.py` in range. T3 outfit set 1 (~20 paintings × 2) + weather wear + farm hats + glasses + 10 hair
styles + face extras + expressions + mouth shapes — every item on the Dressing room page, front / side / back. T4 tool
props (hoe, can, axe, maul, scythe, rod, seed bag; tiers) — sized against the hand (rule 84). T5 pose clips: farm tools,
forestry, fishing, carry, home (a new "Clips" tab) — qa-anim green; the lead looks at each on both bodies. T6 the ~28
dialog gesture layers. T7 **the 3-outfit dye test** → a contact sheet through the pixel filter → decision written in
the checklist and §0 (masks for all, or fixed colour variants).

**Helper B — deep systems** (paths: as round 1 + `data/trees.json`, `fish.json`, `forage.json`, `skills.json`,
`farm-level.json`, `milestones.json`, `animals.json`, `buildings.json`, `mail.json`). B8 `forest.js` (chop, stumps,
regrowth, woodpile, seasoning, bundles, the stove) · B9 `fishing.js` (cast / bite / reel rules as pure functions,
tables) · B10 `forage.js` + dug finds + lost things · B11 `cooking.js` + staples · B12 `skills.js` + perks ·
`farm-level.js` + milestones · the full `intro.js` table · B13 `animals.js` (care, contentment, products, hay, births,
buildings ordered and built overnight) · B14 lightning + lightning rod + the setting · orders board · letters content
hooks · B15 season-bot through summer. Acceptance: each module's tests; the bot hits spring and summer within ±25 % and
FL7 by summer 22; the lazy bot reaches FL5 by summer 14.

**Helper C — screens for those systems + six more people** (paths: as round 1). C8 Skills + perk pick · C9 Animals screen
· C10 Journal full (Collection, People notes, Farm) · C11 cooking window, fishing meter, woodpile card · C12 **painted map**
(`map.js` + `map-paint.js`, pins in one scaled box) · C13 People screen · C14 Wardrobe (Wear + Colour or Dye per T7) ·
C15 people data + lines levels 0–4 for **Pilar, Hugo, Calvin, Fergus, Hollis, Delphine**. Acceptance: walk entries;
pure tests; the map pin test at 3 window sizes; the lines test for these 6.

**Lead:** dress the farmer and the 12 townsfolk in the round-2 wardrobe; tool props and clips in play (hoe swing, can
pour, chop, split, cast, reel, carry); felling, stumps, the woodpile stack, fishing line and bobber, campfires; the map;
browser looks; go live.

### Round 3 — the valley's art, animals, pets and vehicles (~5–6 h)

**Helper A — world art** (paths: as round 1). A6 summer, autumn and winter crops × 5 stages + spent + giants + heirloom
looks; trellis · A7 fish builder (30), forage props (~45), food props (dishes, staples, goods) · A8 farm pieces and
placeables (sprinklers, lightning rod, cloche, mushroom log, maple tap, fences and gates, path tiles, woodpile fill steps,
packing shed, chest, scarecrow), animal buildings and their upgrade looks, crates and carried goods · A9 every remaining
town building + interiors + era shop fronts · A10 the project "after" looks + scaffolding; orchard rows in the Tree Kit.
Acceptance: crops / props tests (textured, triangle budgets); housekit tests; every project's before / after on the kit
page; `walk.test` still green with every after-look applied.

**Helper F — Fauna Kit** (paths: `faunakit/**`). F1 a farm-animal behaviour door (coop / barn / pasture, out on fair
days, in at rain or dusk, herd through gates, the dog's dusk round) · F2 chick, duckling, bee; animal pose clips (lie,
sleep, eat, drink, stand for milking / brushing, lean-in, shake, hen sit, startle, goat hop-up) · F3 babies by bone scale
(calf, lamb, piglet, kid, foal) — **if they read wrong, list the fal fix for the owner (§10), don't spend** · F4 birds in
the valley with `makeFlock` (no swarm preset) and House Kit roof / fence perches wired into `planFauna({ roofs })`; the
geese V behind a setting, off until the owner looks · F5 **pets: the CC0 search** (Quaternius, Kenney, poly.pizza CC0 only,
OpenGameArt CC0) → each download in its own new folder `faunakit/assets/pets-cc0/<source>-<model>/`, a licence line and a
rig check per model, a side-by-side "pet test" view (CC0 finds, the fal village dog and cat, a code-built prototype) →
**decision** (G6: CC0 if usable and rigged, else the code-built pet kit `faunakit/js/pets.js`) written in the checklist,
Credits rows ready. Acceptance: Fauna Kit tests; the herd-through-gate test; the pet decision with its evidence;
`shared/credits.json` rows for every CC0 model kept.

**Helper V — Vehicle Kit + vehicle sim** (paths: `vehiclekit/**` (new experiment, with its experiments.json row, the
CLAUDE.md table line, `docs/playground.md` line, the thousandvale `static.js` ALLOW entry), `js/sim/vehicle.js`,
`js/sim/trailer.js`, `js/sim/crates.js`, `tests/sim/vehicle*.test.mjs`, `data/vehicles.json`, `data/implements.json`).
V1 the kit: part lists, painted atlas (code-painted first; Codex paint-over list written), sockets (seats, hitch, pet
seat), review page · V2 bicycle, hatchback, pickup, jeep, box truck, tractor (red open-cab + cab), trailer, livestock
trailer, 8 attachments · V3 the arcade model, point-and-go + Classic, trailers, implements through the tile verbs, crates
and loading, the never-hurt rules. Acceptance: `vehicle.test` drives every vehicle at full speed at a person, a pet, a
cow herd and another car from 12 angles — **zero contacts**, no stop longer than 4 s; trailer jack-knife cap; hitch
range; every model textured; the experiment test (`tests/experiments.test.js`) green.

**Lead:** animals, pets (placeholder until round 4's sim), birds and vehicles drawn from the sim; the driving camera,
headlights, mud, the garage spot; Get in / out, Tabard driving and pedalling poses; browser looks; go live. Mark for the
owner: the fal list (§10) if F3 found babies reading wrong.

### Round 4 — co-op online, the town wakes up, pets and festivals (~6 h)

**Helper S — server** (paths: `server/**`, `ops/**`, `tools/coop-bot.mjs`, `js/net/link.js` socket side,
`tests/net/server*.test.mjs`, the RGS repo's `update_larkfield()`, `api/src/reports.js` and `api/src/admin.js` entries).
S1 copy Oathwild's skeleton (hub, store, rgs, admin with actions, static) · S2 rooms, codes, seats, host passing,
permissions, away friends, the owner options · S3 upload a solo farm / bring it home (byte-identical) · S4 the coop-bot
(2–4 bots on a real local server over sockets, rule 35: shared money, sleep vote, host leaves, a dropped seat returns) ·
S5 deploy wiring (ports per G23, units linked not enabled, `server-imports.mjs`). Acceptance: server tests; coop-bot
green; Worker → server → Worker save identical.

**Helper B — the town** (paths: as before + `data/projects.json`, `data/festivals.json`, `data/pets.json`,
`data/topics.json`). B16 `projects.js` (funding, goods, tasks, build days, openings → state layer) · B17 market stall,
market hall, Kettle contracts, City Depot, Cosmo, the newspaper content · B18 `pets.js` (behaviour, jobs, limits) ·
B19 `festivals.js` (8 festivals, contests, the minigame rules as pure functions) · B20 full needs / mood, gossip,
NPC-to-NPC relations, the requests board, heart-event arc data for levels 2 and 4. Acceptance: tests per module; the bot
funds projects 1–4 in spring and opens the bridge; the year bot finishes winter within ±25 %.

**Helper C — screens and the rest of the cast** (paths: as before). C16 Invite friends · C17 pet adoption browser · C18
Town projects board · C19 Garage · C20 stall panel · C21 festival screens (each minigame's one-button UI) · C22 people
data + **lines levels 0–4 for the other 19 core and the 6 arrivals** + 60 overheard topics + 80 visitor lines.
Acceptance: walk entries; the lines test for all 31.

**Lead:** co-op in the client (other players, passengers, sleep vote UI hooks, name tags), festivals staged, pets drawn,
the whole cast placed; the two-browser co-op check (one browser process); **go live with the server** (§6.6).

### Round 5 — the whole wardrobe, the rest of the vehicles, festival dressing (~5 h)

**T:** uniforms for all 31 (outfit set 2), the remaining props (neck, back, job, hair accessories), town-life and
festival clips, festival outfit sets, the Lark Hollow outfit, level-10 pieces, dye masks for every cloth outfit (or the
colour variants), crowd templates' shared paintings. **V:** townsfolk vehicles, the school bus, the railcar, the ferry
launch, rowboat, canoe, raft, sled. **A:** festival dressing pieces, the remaining interiors, Codex paint-over of the
crop and vehicle atlases from the written paint list. **Lead:** dress everyone, the festivals in full, Tabard rider on
the horse, boats and the bus in the world; browser looks; go live.

### Round 6 — every line, balance, sound and polish (~5 h)

**C:** lines for levels 5–10 and heart events 6–10 for all 31, topics to 160, letters, the Crier's front pages, TV and
radio scripts for every season — the lines test for every reachable combination. **B:** a full-year balance pass with
the bots (all four seasons ±25 %), every `tuning.json` key read (`tuning-pending.json` empty), save migrations from real
round-1 fixtures. **Lead:** the sound library additions (CC0 recordings in the Sound Lab, the banned list respected),
ambience beds by place / time / weather, the Roverlands engine synth voices, sparse CC0 / public-domain acoustic pieces at
dawn and dusk + the radio rotation (or silence and the radio's static if none are good enough — written in the README
Parked line), phone performance on a real iPhone via a soak link, strict walk of every screen on desktop and phone,
final README card, go live.

### Needs the owner (nothing waits on these)

- **fal.ai (≈ US$4–5, §10 Q1):** 2 cow looks, the shorn sheep, up to 5 young animals — only after his yes; free fallbacks
  ship meanwhile.
- **Looks only he can judge:** the dye test (T7), the pet test (F5), the geese V (F4), the gestures (T6).

---

## §8 Tuning list — `data/tuning.json`

Format per game-standards §12: `{ "key": { "value", "min", "max", "step", "label", "group", "unit", "note" } }`, read
through `loadTuning()` every time it's used; `tunePanel()` behind the ` key or `?tune`. Every key has a reader and a test
that moves it to an odd value (rule 32; `tests/tuning-readers.test.mjs`, keys not yet wired listed in
`tests/tuning-pending.json`, which must be empty by round 6).

| Key | Value | Min | Max | Unit | Read by |
|---|---|---|---|---|---|
| cal.daysPerSeason | 28 | 14 | 28 | days | clock (weeks stay 7 days; the kit's year length follows) |
| cal.realSecondsPerGameHour | 48 | 30 | 90 | s | clock (48 → 16 real minutes) |
| cal.dayStartHour / passOutHour | 6 / 2 | 5 / 0 | 8 / 4 | h | clock |
| day.passOutWakeHour / passOutEnergyPct | 7 / 60 | 6 / 30 | 9 / 100 | h / % | clock |
| save.resumeEverySec | 60 | 15 | 300 | s | save-local |
| energy.max | 100 | 60 | 200 | energy | energy |
| energy.lateBedPenaltyPerHalfHour | 10 | 0 | 25 | energy | energy |
| energy.tiredActionTime / tiredWalk | 1.6 / 0.85 | 1 / 0.5 | 3 / 1 | × | energy |
| energy.hoe / water / axe / maul / cast / scythe | 2 / 1 / 3 / 2 / 2 / 1 | 0 | 10 | energy | tools (one key each) |
| energy.benchPer10Min / warmStartBonus / napEnergy | 1 / 20 / 20 | 0 | 50 | energy | energy |
| move.jog / walk / tiredFactor | 5 / 2.2 / 0.85 | 1 | 9 | m/s | walk |
| crops.graceDays | 3 | 0 | 7 | days | crops |
| crops.giantChance / doubleChance / heirloomChance / volunteerChance | 0.01 / 0.03 / 0.005 / 0.01 | 0 | 0.2 | chance | crops |
| crops.untendedRevertDays / droughtRevertDays | 3 / 1 | 1 | 10 | days | farm |
| quality.waterWeight / soilWeight / levelWeight / random | 40 / 25 / 1.5 / 8 | 0 | 60 | points | crops |
| quality.good / fine / prize | 45 / 65 / 85 | 20 | 100 | score | crops |
| quality.mul.good / fine / prize | 1.25 / 1.5 / 2.0 | 1 | 3 | × | economy |
| soil.start / startNew / fallowPerDay / rotationBonus / sameFamilyPenalty / clover | 60 / 70 / 2 / 5 / 5 / 35 | 0 | 100 | soil | crops |
| weather.biome | temperate_mixed | — | — | id | weather-day (text, edited as text) |
| weather.waterMm | 4 | 1 | 20 | mm | weather-day |
| weather.lightningChance / lightningTwoChance | 0.6 / 0.15 | 0 | 1 | per storm day | weather-day |
| weather.lightningFruitTrees | 1 | 0 | 1 | on / off | weather-day (also a Settings toggle) |
| weather.rodRadius | 10 | 0 | 30 | m | weather-day |
| weather.bonusRadio / bonusLookout | 0.05 / 0.05 | 0 | 0.2 | accuracy | weather-day |
| tools.sturdyPrice / masterPrice | 2000 / 10000 | 500 | 50000 | coins | tools |
| tools.canSize.basic / sturdy / master | 30 / 60 / 120 | 10 | 300 | tiles | tools |
| tools.axeSwings.basic / sturdy / master | 8 / 5 / 3 | 1 | 15 | swings | forest |
| tools.maulSwings.basic / sturdy / master | 4 / 2 / 1 | 1 | 8 | swings | forest |
| bag.slots / stack | 24 / 99 | 12 / 20 | 96 / 999 | slots / items | items |
| vehicles.crateSize | 24 | 10 | 60 | items | crates |
| vehicles.speed.bicycle / hatchback / pickup / jeep / horse / boxtruck / tractor | 9 / 20 / 18 / 17 / 12 / 15 / 8 | 3 | 30 | m/s | vehicle (one key each) |
| vehicles.steerRate / reverseAngle / reverseSpeed | 3 / 100 / 3 | — | — | 1/s, °, m/s | vehicle |
| vehicles.laneAssist | 0.5 | 0 | 1 | strength | vehicle |
| vehicles.bubbleMargin / stopGap | 0.6 / 0.5 | 0 | 3 | m | vehicle |
| tractor.rowSeconds | 0.5 | 0.2 | 2 | s | vehicle |
| trailer.jackknifeMax | 80 | 30 | 120 | ° | trailer |
| forest.respawnDays / seasonDays / piecesPerLog | 14 / 7 / 4 | 1 | 56 | days / pieces | forest |
| forest.autumnMul / winterMul | 1.4 / 1.8 | 1 | 3 | × | forest |
| heat.seasonedPerNight / greenPerNight | 6 / 10 | 1 | 20 | pieces | forest |
| animals.birthChance | 0.03 | 0 | 0.2 | per night | animals |
| animals.pet / brush / outside / unfed / noWater / drift | 10 / 5 / 8 / −20 / −10 / 3 | −50 | 30 | contentment | animals |
| animals.hayPrice | 50 | 10 | 200 | coins | animals |
| pets.dogsPerPlayer / catsPerPlayer / maxPerFarm | 1 / 1 / 4 | 1 | 4 | pets | pets |
| pets.leadDistance | 4.5 | 2 | 8 | m | pets (front formation) |
| fish.waitMin / waitMax / hookWindow / redSlipSeconds / junkChance | 3 / 15 / 0.7 / 1.0 / 0.05 | 0 | 60 | s / chance | fishing |
| fish.range.basic / sturdy / master | 12 / 14 / 18 | 5 | 30 | m | fishing |
| forage.perArea.meadow / wood / river / isle / upper | 6 / 8 / 5 / 6 / 7 | 0 | 20 | items | forage |
| forage.glintRange | 16 | 4 | 60 | m | forage |
| cook.minutes | 10 | 0 | 60 | game min | cooking |
| econ.startCoins | 500 | 0 | 10000 | coins | world |
| econ.indexPull / indexNoise / indexMin / indexMax | 0.35 / 0.06 / 0.75 / 1.40 | 0 | 3 | — | economy |
| econ.glutPer10 / glutFloor | 0.01 / 0.70 | 0 | 1 | — | economy |
| econ.stallMul / stallPerHour / hallMul / contractMul / depotMul | 1.30 / 30 / 1.20 / 1.50 / 1.15 | 1 | 100 | × / items | economy |
| econ.orderMulMin / orderMulMax | 1.3 / 1.6 | 1 | 3 | × | economy |
| skills.curve | [100,250,450,700,1000,1400,1900,2500,3200] | — | — | XP | skills (array, edited as text) |
| skills.perkChangeCost | 1000 | 0 | 10000 | coins | skills |
| farm.pointsPerCoins | 25 | 5 | 100 | coins per point | farm-level |
| farm.levelPoints / levelEarliestDay | arrays (§2.14) | — | — | points / day | farm-level |
| intro.perDay | 1 | 1 | 3 | intros | intro |
| projects.buildDays / maxOpen | 3 / 4 | 0 / 2 | 14 / 8 | days / projects | projects |
| friend.levelPoints | [60,80,100,120,140,160,180,200,220,240] | — | — | points | people |
| friend.firstTalk / giftLoved / giftLiked / giftNeutral / giftDisliked / birthdayMul | 8 / 60 / 25 / 8 / −15 / 3 | −50 | 200 | points | gifts |
| friend.giftsPerWeek / decayAfterDays / decayPerDay | 2 / 7 / 2 | 0 | 14 | — | gifts |
| people.maxBodiesNear / farCopyDistance | 16 / 45 | 4 / 20 | 32 / 100 | bodies / m | render (client) |
| cam.pitch | 50 | 45 | 60 | ° | camera |
| cam.zoomNear / Normal / Far / Drive | 14 / 18 / 26 / 32 | 8 | 50 | m | camera |
| cam.lookAhead / lookAheadDrive / ease | 2.5 / 9 / 4 | 0 | 20 | m / k | camera |
| pixel.cellsShort | 216 | 150 | 320 | cells | pixel |
| pixel.portraitCellFactor | 0.5 | 0.25 | 1 | × | portrait |
| pixel.dither | 0.6 | 0 | 1 | strength | pixel |
| talk.charsPerSecond | 50 | 20 | 200 | chars/s | talk UI |
| notify.toastSeconds / queueMax / dedupeSeconds / staleSeconds | 3 / 3 / 30 / 10 | 1 | 60 | s / items | notify |
| coop.pauseWhenAllInMenus | 1 | 0 | 1 | on / off | world |
| coop.seatKeepMinutes / emptyCloseMinutes / guestSpendLimit | 5 / 2 / 2000 | 0 | 50000 | min / coins | server |

---

## §9 Tests and the hand-back card

**Unit (node --test, fast — the bulk of the safety net):**
- **sim:** `clock`, `sky`, `energy`, `crops` (growth by days and weather; a missed watering waits and never kills; season
  end), `farm` (tile verbs; hold-to-row; implements through the same verbs), `weather-day` (honesty over 20 seeded years;
  fixups), `economy` + `shop` (`quote` == result; undo; Max; prices in band; bin steady), `people` / `schedule` (every
  person reachable at every block; nobody in a wall; same on server and client), `talk`, `gifts`, `mood`, `forest`,
  `fishing`, `forage`, `cooking`, `skills`, `farm-level`, `intro` (never more than one a day), `animals` (crowd: no
  overlaps; herds stay in pens), `pets`, `vehicle` (the zero-contact matrix; top speeds per surface; reverse; jack-knife
  cap; hitch range), `projects` (an opening changes the walk grid and roads: the bridge is walkable and drivable only once
  open), `festivals`, `save` (round-trip of every field; migrations from kept fixtures; Worker → server → Worker
  identical), `save-summary` (`describe`, the conflict kit).
- **world:** `terrain`, `walk` (drawn == walked: every road and bridge along 3 lines both ways every 1 m, rules 22–23),
  `layout` (rules 24–25, trees rule 74), `farm-flat`, `places`, `state-layer`.
- **net:** `protocol` (unknown / oversize / flood dropped), `snap` (deltas rebuild the state), `link` (Worker and socket
  give the same stream for a scripted session), server tests (round 4).
- **client (pure parts):** `smooth` (the camera chain under uneven frames), `pixel` (cell size, low picture, slide,
  world-tied dither), `notify`, `bindings`, `names`, HUD and talk layout numbers, shop numbers from `quote`.
- **content:** lines coverage (≥ 3 per reachable greeting, ≤ 140 characters, no banned word, no unresolved `{…}`);
  `tuning-readers` (every key moved to an odd value changes the game); banned-names grep over `data/`.
- **kits:** each kit's own tests stay green (housekit, netkit, biomekit incl. crops and weather, faunakit, vehiclekit,
  Tabard qa).

**Bots (no browser):** `tools/season-bot.mjs` — a scripted farmer (wakes, waters, plants what Compare says is best,
harvests, ships, drives to the best buyer, talks to two people a day, gives gifts, feeds animals, funds projects, sleeps)
must hit the §2.12 targets per season and never get stuck (path, full bag, coins below zero); the idle bot < 20 %; a
report `test-results/larkfield/season-<seed>.json` (coins a day, energy use, time per activity — tunes the distances in
G16). `tools/coop-bot.mjs` (round 4): 2–4 bots on a real local server over sockets.

**Browser (the lead only, one at a time):** `tests/walk.mjs` with `strict: true` (every §3 screen as it lands; play
screens with `input: [...]`, `inputPhone` taps, `live: true`), run with `WALK=1` for new or rebuilt screens; the phone
check (real CDP touch on the stick and the context button at 360 / 390 / 414 widths, both orientations, `elementFromPoint`
over every HUD button); `tests/ui/smooth-browser.mjs` (reads `window.larkfield.cam` every frame while walking and driving
with the real keys); a shader-build count through a lightning storm and a lamp-lit night (0 after warm-up); one look by
eye at dawn / noon / dusk / night / rain / snow / fog; the stale-tab check (round 2); the two-browser co-op check (round 4);
`tools/prepublish-check.sh larkfield` at every publish; `tools/live-look.mjs larkfield` after going live.

**The hand-back card** (game-standards §12.4) — written at the end of every round into the README's round section and
the chat report:

```
Round N — <name> (date)
Play:      http://localhost:8400/prototypes/larkfield/ (stable on this PC) · LAN http://192.168.1.111:8400/prototypes/larkfield/
           · live https://games.radgh.com/… (round 4+: https://larkfield.games.radgh.com/)
Checked:   prepublish check ✔ · unit tests <n> passed · bots: spring <coins> (target 18,000) · walk desktop + phone <n> screens
           · phone touch check ✔ · smooth check ✔ · live look desktop + phone ✔
Not checked: sound and feel by ear · a real iPhone · co-op over the internet (until round 4) · <anything else, why>
Still broken: <known wrong things, or "nothing known">
Still to do: <asked for and not built yet — the next rounds' list, never silently shelved>
Guessed:   <every decision the owner didn't make: G1–G24 plus anything new this round>
Not yet played by a person.
```

---

## §10 Open questions (only what truly needs the owner)

1. **fal.ai spend, ≈ US$4–5:** 2 more cow looks (dairy black-and-white, belted dark) US$1.00 + a shorn-sheep look US$0.54
   + up to 5 young animals (calf, lamb, piglet, kid, foal) if the bone-scaled ones read wrong, US$2.50 — ≈ US$4.04,
   ≈ US$5.25 with the usual 30 % margin (the ledger had ≈ US$26 on 2026-11-30). Yes / no / only some? Until then the game
   uses the existing cow, a code-tightened wool shell for shorn sheep, and bone-scaled babies.
2. **Pets (look only, not blocking):** after the CC0 search (round 3) you'll get a side-by-side pet test — the CC0 finds,
   the existing fal village dog and cat, and our code-built prototype. The plan ships whichever passes (G6); say if you'd
   rather have a different one.
3. **Geese flying over in a V** (spring and autumn): your rule says flocking looked like bugs. It stays off until you
   look at it once in the game (round 3) and say yes or no.
4. **Dye (look only):** the 3-outfit test in round 2 decides it (G7); you'll see the contact sheet. Say if you want dye
   even if the test is marginal, or never.

Everything else in this plan is decided; overrule any "Guessed" line in §0.2 in one sentence.
