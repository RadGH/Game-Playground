# Railbloom feel log

Every balance change, newest last (tools/apply-tune.mjs railbloom appends here). Read before changing balance.

- 2026-12-22 (lead, before any play): taxPerResident 2.6 → 1.5, taxPerShopJob 3.2 → 2.1, taxPerFactoryJob 3.0 → 1.9 — a scripted 12,000-person town cleared ~₡37k a month and had ₡3.8M after five years; now growth has to pay its way (break-even near 3,000 people with a coal plant and two towers).
- 2026-12-22 (lead): reachMid 1,500 → 600, reachHigh 9,000 → 4,000, reachTowers 30,000 → 25,000, reachArcology 90,000 → 80,000; growthTriesPerDay 60 → 120, growthChance 0.18 → 0.32 — a lone town stalled at low density forever (Reach 0.6 × its own people never reached 1,500 on one land tile).

## R7 — the second day (2026-12-23, helper): a fresh-eyes playtest, then fixes

How it was played: `tests/r7-play.mjs` plays a new region the way a new player would — real clicks and touches on the
game's own buttons and on the map, a picture at every step — on a desktop (1366 × 860) and a phone (390 × 844):
land, Town Hall, streets, power, water, zones, watching it grow, every window, a second town, a rail line across a
river, stations, a line, a mission, on to the Smart Age. First run: `shots/r7/before-desktop/`. Not played by a person.

### What a new player trips on, worst first (all found by that run; ✔ = fixed in R7)

1. ✔ **You build blind.** The green / amber / red picture of what a drag will build was drawn at the heights of the
   title screen's region — under the ground or in the air on every other map, so in practice never seen. Roads, zones,
   buildings and rails were all drawn by guessing. (Live since the first build.)
2. ✔ **The first town never grew, and nothing said why.** Two years, 0 people: the Coal Plant stood two tiles from
   the street. Power only passed between tiles that share a side, so a plant had to touch a street exactly, and a
   street drawn on the diagonal carried no power at all. The advisor said "Dry taps: demand is 900 % of what we make".
3. ✔ **The guide stopped at "Zone".** After that a new player is alone exactly when the questions start: why are the
   middles of my zones empty (homes only rise beside a street), why did it stop at 448 people (every lot is taken),
   what next (shops, industry, a fire station, a second town), and how a rail line is three steps (track, stations,
   line).
4. ✔ **Streets refused to cross streets on gentle grass** — "Roads can only meet on the ground". A dip of a few
   metres made a stub of bridge or tunnel, and nothing may join one. 13.4 % of plain dry streets on buildable land
   were refused.
5. ✔ **The rail line could not take a station at one end.** It ran out inside a hill at the edge of the second town
   ("stations can't go in a tunnel"); the ghost said yes where the command said no; a "tunnel" appeared in every river
   bank; from region height the track was a hair you could not see; two stations were both named "Country Halt".
6. ✔ **Freight did nothing.** You could pay for Freight track; no station could go on it, no train could run on it.
7. ✔ **Half of every eight minutes was near black** (the playtest could not see its own rail line), and the streets
   glowed orange like dirt tracks.
8. ✔ **The rivers looked like tarmac roads** — a dark, hatched strip (the brook's stony bed through shallow water).
9. ✔ **The first rail link could strand you.** Track + two stations + two trains came to about ₡290,000 of the
   ₡500,000 start, while a small first town loses ₡700–900 a month: a careful player could run out one step short.
10. ✔ **The big moment was one line of text.** "Your towns are linked — both grow faster", with no number.
11. ✔ **The calendar ran, and money showed red "− a month", before there was a town.**
12. ✔ **Traffic was ghosts** when you took the wheel.
13. ✔ **One fire could end a town.** In the last desktop run the first town (7,800 people, no fire station yet) lost its
    only power plant to a random fire and emptied to nobody. Fires no longer start in plants or water works.
14. ✔ **On a phone the date and the age were never shown** (the chip is hidden under 420 px) — now a pill under the bar;
    the advisor's bubble lay over the row of pills; the status line hid behind Build / Cancel.
15. ✔ Messages from the rail kit started in lower case; the advisor's bubble lay over the driving screen; "1 trains".

### Seen, not changed (for the owner's play)

- **Money piles up.** A grown town clears ₡8,000–22,000 a month with nothing dear to want but rails and labs: the
  playtest region had ₡4.1 M when the Smart Age came. The scripted mayor: ₡1.59 M after six years alone. Tax numbers
  were set yesterday (above) — left for a person to judge.
- **A passive player waits for the calendar.** Two modest linked towns (10,600 + 1,100 people) made too little
  research to beat 2045: 19 years, about 14 minutes at ×4. The tools' two full towns get there in 2034. The guide now
  points at the Research Lab once a town's Reach allows one.
- **The demand bars** (top left) are three small unlabelled bars; a tap opens the town card that explains them.
- **Land kinds have no key on the map** (brown ore, tan farmland): the land tile's card names them.
- **Tree crowns hide the car** when you drive under them (the camera looks straight down).
- **Cars drive the streets of a town with nobody in it yet.**

### Numbers (before → after)

- Plain dry streets on buildable land (`node tools/road-stubs.mjs`, 8 maps, 1,686 streets): refused 13.4 % → 3.0 %
  (what is left meets a real bridge or tunnel); crossing streets refused 217 → 42 of 956; streets with a bridge or
  tunnel 5.5 % → 4.1 %. `maxGradeRoad` 0.08 → 0.10; new `roadCutClear` 12 m, `roadStubTiles` 4.
- The first rail line, same two towns (`node tools/two-towns.mjs 3`): ₡154,074 → ₡109,074 (cuttings where the kit
  made tunnels). In the browser playtest, the line over the river: ₡224,989 with a 169 m tunnel that left no room for a
  station → ₡190,286, a longer bridge, both stations placed.
- New `firstLineGrant` ₡100,000, paid once when the first rail / ferry / air link opens.
- The playtest's first town: 0 people after two years (never joined to its plant) → 4,312 people, +₡7,600 a month.
- The scripted towns are unchanged day for day (`tools/play-town.mjs 3 6`: 11,798 people, ₡1,593,280 — same before
  and after), so nothing above moved the growth or tax rules.
- Freight (new): the tools' two towns, one goods train between two depots: see `tests/r7.test.mjs`; in the browser
  playtest's small region 115 loads a month, ₡575 against ₡500 running — it pays once both towns have industry and
  shops to trade (`freightShare` 0.3, ₡5 a load, `freightMatch` × 1.5, `freightDemand` +0.2).

## R8 — the R7 leftovers (2026-12-23, helper)

No balance number changed this round (age thresholds, taxes and research rates are the owner's call). What changed is
what the player is told.

- **The waiting player.** R7's two modest towns sat 19 years for the Smart Age with a date and nothing to do. Now the
  Ages window opens on "The road to the Smart Age": the date by research, the date by the calendar (the sooner one
  marked), and every move with its numbers. On the playtest's saved region (Ironpoint 4,524 + Glen Stead 552, no rail,
  +8 research a month): research alone would take 59 years 10 months, the calendar 14 years 4 months; a rail link is
  "about +20 a month — by itself the calendar still comes first", the lab is locked ("Needs Reach 3,000 — Ironpoint
  has 2,714"), the month's missions are "+75 at gold, once — as much as 9 months of today's research". On the tools'
  two full towns (`tools/two-towns.mjs`): +8 a month → the plan offers the rail link (about +49: 8 years 5 months
  sooner) and a lab (+30: 4 years 2 months sooner); with the link built the real rate is +59 (plan said 57) and the age
  comes in Apr 2036; a lab on top: +91, Jun 2033. So a player who acts on the list reaches the Smart Age in 2033,
  not 2045.
- **Demand bars** wear their names (Homes, Shops, Industry, 12 px) with a line across the middle for "enough".
- **Trees over the car**: cut away in a cone from the camera to the car (before / after: `shots/r8/keep/`).
- **Goods between two different towns** (R7 saw a pair in one town), built with the page's own buttons on desktop and
  phone: both depots took their own town's name, the line ran, each town's card got its goods. Ironpoint (1,083
  industry jobs) to Glen Stead (36 shop jobs): 15 loads, ₡75 a month against ₡1,000 for the two trains the bar offered
  — and nothing said why. Now: one train by default (₡500), the "Full 0 %" row is gone, and the line reads "Glen
  Stead's shops (36 jobs) set the size of the trade — goods grow as that grows. It runs at a loss of ₡425 a month for
  now."

### Small things found while playing (✔ = fixed)

- ✔ A region you load said "Ironpoint has no power — build a plant there" over a lit town, showed "payday" for the
  budget and +0 research until the next month: the snapshot now carries grids, budget and the research rate (a player
  joining a room gets them too).
- ✔ On a phone the new line's bar (Cancel, −, trains, +, Make line) ran off both sides of the screen.
- ✔ A goods line showed "Full 0 %" (its trains could carry about a million loads a month).
- Seen, not changed: a rail line that starts on a bluff above a river goes straight into a cutting and a tunnel to
  get down to its bridge — correct for the grade, but it leaves no room for a station at that end (the station tool
  says "Stations can't go in a tunnel"). Starting the line a few tiles back from the edge avoids it.
- Seen, not changed: a goods line between a big town and a village cannot pay yet (₡5 a load); money still piles up
  late; cars drive the streets of an empty town; land kinds have no key on the map.

## R9 — bluffs, traffic, a map key, goods forecasts, and a second fresh-eyes pass on the late game (2026-12-23, helper)

No tax, money or age number changed (the owner's call) — the numbers seen are under "Numbers for the owner".

### The four asked-for fixes

- **A line that starts on a bluff over a river** went straight into a cutting and a tunnel to get down to its bridge and
  left no room for a station at that end. Now an open end that has no room keeps to the ground for a platform's length
  + 3 tiles and the rest of the line makes up the height. `node tools/rail-ends.mjs 6` (188 starts on level ground a
  dozen tiles back from a river 9 m or more below, 24 maps): no room at the bluff end 8 → 5 (the five climb to a river
  that lies ABOVE the start — a real viaduct; the ghost now says "no room for a station at the start"); mean tunnel a
  line 14 m → 11 m, cost ₡188,969 → ₡188,165. A line on easy ground is laid exactly as before (the tools' two towns:
  ₡109,074, same).
- **Cars in an empty town**: the drawn cars had a base number on every road tile, and a town's plant and Town Hall
  made trips with nobody to drive them. Now no trips, no cars; a job makes trips only when somebody holds it. The
  scripted town is unchanged day for day (`tools/play-town.mjs 3 6`: 12,893 people, ₡1,596,786 before and after).
- **Land kinds have a key** in the Land view (colour, what a land tile of it is, × its price), and a land tile's card
  says its ×.
- **Goods between a big town and a village**: said before you pay. On the playtest's saved region the depot ghost
  reads "Goods Ironpoint – Glen Stead: about 15 loads, ₡75 a month — a train costs ₡500 a month to run. Glen Stead's
  shops (36 jobs) hold the trade back: it pays from about 340 jobs." — the same in the new-line bar and in the line's
  first month. The line then carried 15 loads for ₡75: the forecast is the sim's own sum.

### The late game, watched (not played by a person)

How: `tools/late-game.mjs` — a scripted mayor who does everything a keen player would, at once: five towns, rail
between them, labs, universities, new land when a town is full — writes a region at the start of each age. Then
`tests/r9-late.mjs` loads one in the browser and lets it run at ×4 with the page's own button, counting what the player
is shown (toasts, advisor bubbles, the guide line, frame times) with pictures on the way: the Smart Age region on a
desktop for 11.6 minutes (2031 → 2046), the Green Age region on a phone for 10.6 minutes (2033 → 2046), the 620,000
people region on a desktop for 10 minutes (2038 → 2050) — 32 minutes, 40 game years.

What is dull or broken, worst first (✔ = fixed in R9):

1. ✔ **The game shouts every four seconds and says nothing.** An advisor bubble came up every month — the same
   "Dry taps in Brightstead + Pinewood + Hartstead: demand is 133 % of what we make", then 142 %, then 136 % — 141
   bubbles in 11.6 minutes; "Fire in Pinewood" 145 times in the same watch, 295 times in the phone's 10.6 minutes, 556
   times in the big region's 10. On a phone the bubble and two fire toasts lay over the date and the power and water
   pills for the whole watch, and the one piece of real news — "The Neon Age begins!" — was pushed off the screen by
   them (the toasts hold two).
2. ✔ **A new age was a five second toast.** Nothing said what it opened; the Power row in the Green Age still began
   with Coal Plant and Gas Plant (Solar and Fusion were off the right edge of a phone).
3. ✔ **The guide line gave up.** With three towns short of water it read "Your town uses more water than it pumps —
   add a Water Tower or a Pump" for four years, then "…more power than it makes — build another plant" for ten, to a
   mayor with ₡45,000,000 — no number, the same two buildings in every age. Towns left like that stop growing: 112,000
   people from 2032 to 2046. And in the last age, once the driving line had been tapped, it showed nothing at all.
4. **Fires burn most of what they touch.** 188 fires, 148 buildings burnt down (the Smart Age watch); 1,030 and 888
   in the big region's twelve years: one Fire Station a town does not reach a town of four land tiles. The count is
   now on June's page and in the guide line (✔ said); the rule itself is unchanged.
5. **Water has no big answer.** Power grows up (Solar 150 MW, Fusion 3,000 MW); water stays a Tower (250 kL) or a Pump
   on a shore (900 kL, 15,000 people) in every age — a town of 150,000 wants ten pumps. Needs a new building (a
   model, a price): not done; the guide now says how many.
6. **Nothing to spend on** (seen in R7 too) and **the ages race past** — see the numbers.
7. Frame time was never the trouble: median 16.7 ms on every watch (95th percentile 18–24 ms, 120–540 draws), a
   phone-sized view included (desktop GPU, CPU not slowed).

### The top three, fixed

- **Quiet, and said once.** An advisor's alarm makes a bubble when it is new, and again after three years if it
  still stands — not when its number moves. A fire a station will reach says nothing (it goes out; the flames and the siren
  are on the map); a fire nobody will reach is said once a year, with that town's count ("Fire in Hartstead — no
  fire station near: 3 buildings lost this year"). June's page lists the towns' losses with a jump to
  the Fire cover view. Same Smart Age region, first six minutes at ×4: see "after" below.
- **The age card.** "The Green Age begins": when, and how much sooner research brought it; what is new to build with
  its numbers — Maglev (500 km/h, joins two towns at 90 % of each other's people against 70 %), Fusion Plant (3,000
  MW), Air Taxi Port — each row a tap from building it; then the road to the next age. It waits for an open window,
  like the link card. What an age opened wears "New" and comes first in its tool row.
- **The guide line always has a next step, with numbers.** "Pinewood's grid is 2,423 kL short of water — add 4 Water
  Pumps on a shore, or 15 Water Towers" / "Brightstead is 2,480 MW short of power — add 1 Fusion Plant (₡600,000)" —
  the cheapest set of at most six buildings open in this age that covers the use and 15 % more; a tap flies there,
  shows the view and picks the building. It now speaks when a grid is short at all (it waited until half the town was
  dark). Then fire losses; then, when nothing is wrong: a landmark you can build, the next density and the Reach it
  needs, the region's next name.

### Numbers for the owner (nothing changed)

- **Ages.** The scripted mayor (seed 3, five towns): Smart Age 2031, Green Age 2032, Neon Age 2035 — nine years, 27
  minutes at ×1, under 7 at ×4. Research a month: +208 (2030, three towns) → +431 (2031) → +825 (2032) → +1,104
  (2036); thresholds 6,000 / 20,000 / 48,000. Even with nobody touching the Smart Age region (+540 a month) the Green
  Age came in Apr 2033 and the Neon Age in Aug 2037. The whole climb through the ages can be over before the second
  town's skyline has rebuilt once.
- **Money.** ₡583,741 at the Smart Age (2031) → ₡45.9 M in 2046 untouched (+₡215,000 a month from 112,000 people);
  the big region ₡41 M → ₡246 M in twelve years (+₡1.16 M a month from 620,000 people). The dearest things: Space
  Elevator ₡4 M, Fusion Plant ₡600,000, maglev ₡4,200 a tile.
- **Fires.** `firesPerYear` 1.5 per 10,000 people: 620,000 people → about 85 a year; 86 % burnt down in the big
  region's watch (cover from one station a town).
- **Water.** 0.06 kL a person: a Pump serves 15,000 people, a Tower 4,200.

### Before → after (the same regions, the same watch)

- The Smart Age region on a desktop, first six minutes at ×4 (2031 → 2046, measured with a fire toast a year for each
  town and a yearly reminder): toasts 79 → 24, advisor bubbles 76 → 15, and both new ages opened their card. The
  620,000 people region on a phone, 4.4 minutes: toasts about 230 → 27, bubbles 52 → 10.
- Then made calmer still (one fire toast a year for the region, a standing alarm repeated after three years): one
  minute at ×4 on the Smart Age region — about 14 toasts and 16 bubbles before R9, 1 toast and 2 bubbles now.
- The guide line over the same six minutes: "Pinewood's grid is 2,411 kL short of water — add 4 Water Pumps on a
  shore, or 15 Water Towers" from the first month (before: "Your town has jobs for you: take the wheel" for a year,
  then the line without numbers).
- Pictures: `shots/r9/keep/` — `before-neon-age-begins-phone.png` (the Neon Age begins: two fire toasts and a
  bubble over the date, no word of the age) against `age-card-phone.png`; `after-guide-and-new-phone.png`.

### Seen, not changed

- A Coal Plant can still be built after the Smart Age and a Gas Plant after the Green Age (the council stops
  suggesting them — `maxAge` in the data — but the build rule does not read it). The guide's sums leave them out.
- Toasts sit over the row of pills on a phone (top centre). With one every few seconds that hid the date for good;
  at a few a year it is a glance.
- The scripted mayor's towns lose people in the last age (619,000 → 536,000 over five years, then back): fires and
  dry taps in towns nobody tends. A tended region was not watched.
- The numbers under "Numbers for the owner" — ages, money, fires, water.

## R10 — the late-game numbers: ages that last, towns that cost money to run, a fire service that scales, a Water Works (2026-12-23 night, helper)

The owner was away; the lead put R9's "Numbers for the owner" in scope. Every choice is a Guessed row (PLAN §14
G40–G48) and one number in `data/tuning.json`, `data/ages.json` or `data/buildings.json` — overrule any in one line.
Measured in node before and after with the same tools: `tools/late-game.mjs` (the scripted mayor; `--plain` is R9's
mayor, without it he also does what the R10 guide line says) and the new `tools/idle-run.mjs` (a saved region left
alone: `node tools/idle-run.mjs shots/r9/save-late-a1.json 16`, `… save-late-end.json 12 [--fire]`). The regions are
R9's saves, made before R10 — so every "after" is also an old save running under the new rules.

### 1. The ages raced past → research for the Green and Neon ages × 3 and × 3.3

| | Smart Age | Green Age | Neon Age |
|---|---|---|---|
| research needed, before | 6,000 | 20,000 | 48,000 |
| research needed, now | 6,000 | **60,000** | **160,000** |
| by the calendar (unchanged) | 2045 | 2068 | 2092 |

| who | before | after |
|---|---|---|
| R9's scripted mayor, seed 3 (research +900 to +2,000 a month — the fastest region measured) | Smart 2031, Green 2032, Neon 2035: 1 year of Smart Age, 3 of Green | Smart 2031, Green 2035, Neon 2039: **4 years and 4 years** |
| the mayor who follows the guide, seed 3 (three towns, +600 a month) | — | Smart 2031, Green 2039, Neon 2053: 8 years and 14 |
| the same mayor, seed 5 (four towns, +650 then +920 a month) | — | Smart 2031, Green 2038, Neon 2047: 7 years and 9 |
| the Smart Age region left alone (+540 a month) | Green Apr 2033, Neon Aug 2037 | Green **Mar 2039**; Neon not by 2047 (111,600 of 160,000 — about 2055 at that rate) |

- The Smart Age's own number (6,000) is untouched: the keen mayor reaches it in 2031 either way — five years, fifteen
  minutes at ×1 — and that felt right in R7's and R8's playtests.
- Research a month swings fourfold between regions (riders ÷ 40 grows with people and fast lines), so one threshold
  cannot give every region the same years. These give the fastest region four years an age (12 minutes at ×1, three at
  ×4) and a middling one seven to nine (one stalled region: fourteen). A region that neglects its links waits longer — the calendar still caps it.
- The road to the next age (Ages window, Arjun, the tip line) reads the same data and needs no change.

### 2. Money piled up → towns cost money to run ("City services")

Before R10 a region's running costs were 6–9 % of its taxes (buildings' upkeep and roads) at every size. Now each town
pays for its everyday services on payday — street lights, bins, police, its own staff:

    (people − 8,000) × ₡0.30 × (1 + age) × (1 + 0.35 × min(1, people ÷ 150,000))      a month, per town

so ₡0.30 a head Today, ₡0.60 in the Smart Age, ₡0.90 Green, ₡1.20 Neon, up to 35 % more a head in a city of 150,000
(a resident pays ₡1.35 in tax at 9 %, and every job about ₡1.80 more). A town's first 8,000 people cost nothing.

| | before | after |
|---|---|---|
| one scripted town, six years (`tools/play-town.mjs 3 6`): money | ₡1,596,786 | ₡1,545,904 (−3 %) — early play is all but untouched |
| the Smart Age region left alone, 2031 → 2046 (five towns of 20–30,000, 112,000 people): money | ₡0.58 M → ₡45.6 M | ₡0.58 M → **₡35.5 M** |
| …its costs as a share of taxes | 9 % | 30 % (Smart Age) → 41 % (Green Age) |
| the 620,000 people region left alone, 2038 → 2050: money | ₡41 M → ₡236 M | ₡41 M → **₡115 M** |
| …its month | taxes +₡1.24 M, costs −₡0.08 M (6 %) | taxes +₡1.23 M, costs −₡0.98 M (79 %); rail +₡0.25 M on top |

- The Space Elevator costs **₡12,000,000** (was ₡4,000,000): four months of a megaregion's money before, about two
  years of it now.
- Said in the game: a "City services" line in the budget and on each town's card, Harold's page (the sum, its share
  of taxes, the dearest town, "the next age will cost more again"), and the age card ("city services are ₡162,202 a
  month now (they were ₡108,134)").
- Honest limit: money still grows when nobody spends it — at about half the speed in a big region, a fifth slower in
  a region of small towns (their first 8,000 people each are free). Making the middle game tight would take costs of
  85–90 % of taxes, which is a different economy; that is the owner's call. Left as is: tax rates, rail fares.

### 3. Fires burnt 86 % of what they touched → reach grows with the ages, a bigger station, and a guide line with numbers

- **Fire cover reaches 15 % of its first radius farther in each age** (faster engines): a Fire Station 14 tiles (224 m)
  Today, 16 / 18 / 20 tiles after.
- **Fire Headquarters** (Smart Age, Reach 6,000, 3 × 2 tiles, ₡160,000, ₡2,400 a month): 30 tiles — 4.6 stations'
  ground. Four Fire Stations (₡120,000) stay the cheaper way; the headquarters is the one-building way.
- **The sim counts, once a month, each town's buildings that no station would reach in time** and works out how many
  more stations close the gap (the spot that reaches the most unreached buildings, again and again, until 5 % or fewer
  are left). The guide line and June say it: "No fire station reaches 165 of Hartstead's 276 buildings (12 burnt down
  in the last year) — add 2 Fire Stations (₡60,000), or 1 Fire Headquarters (₡160,000)". A tap flies to the best spot
  with the Fire cover view on and the building in hand.

| the 620,000 people region, 2038 → 2050 (one station a town, as R9's mayor left it) | fires | burnt down |
|---|---|---|
| before | 905 | 777 — **86 %** |
| after, nobody touching it (the farther reach alone) | 755 | 569 — 75 % |
| after, doing only what the fire line says (`--fire`): 15 more Fire Stations, ₡450,000 | 448 | 43 — **10 %** (17 in the first year while the stations went up, then 1 to 3 a year) |

  (2035 → 2054, the whole late game: R9's mayor, one station a town, lost 825 buildings to 977 fires — 84 %; the mayor
  who adds stations where the line says lost 34 to 264 on seed 3 and 7 to 193 on seed 5 — 13 % and 4 %.)
  Fewer fires start at all once a town is covered: cover also lowers the chance a fire starts (the old rule).

### 4. No big water building → the Water Works

Smart Age, on a shore (lake, river or sea), 2 × 2 tiles, **9,000 kL a day — water for 150,000 people** — ₡220,000,
₡1,800 a month. Ten Water Pumps make the same for ₡120,000 on ten shore tiles; the guide's sums pick the Works when
the gap would take more than six pumps ("Pinewood is 8,100 kL short of water — add 2 Water Works on a shore, or 38
Water Towers"). Towns joined by road or rail share a grid, so one town's shore can water its neighbours. The model is
City Kit Ages `water_works` (settling tanks, a filter hall, a pump house on the intake, in all four ages' looks);
the Fire Headquarters is `fire_hq`. Both from code, in the kit, for any game.

Found on the way: **a building on a shore stood on the river bed.** A placed building stands on its lot's lowest
corner, and a shore lot's corners dip under the water — the Works' tanks were buried in the bank (so, less visibly,
were the pump's pipes). Shore and river buildings now stand on the level of the water beside them (+0.4 m). Only new
ones: a standing pump keeps its place.

### 5. Coal and Gas could be built past their age → the build rule reads `maxAge`

A Coal Plant is no longer built once the Green Age begins, a Gas Plant once the Neon Age begins: the command and the
ghost refuse with "No longer built since the Green Age began", the tool row keeps the kind — greyed, last, with that
line — and a tap on it says the ones standing keep running. They do: nothing is removed, old saves keep every plant.
The age card lists what the new age retired.

### 6. On a phone the advisor's bubble lay over the Land view's map key

R9 moved a bubble under the key when the key was already open and there was room. It still covered the key's heading
and its ✕ when the key opened after the bubble, when the key was folded to its button, and on a 390 × 844 phone it
landed on the key's foot line. Now the key makes room for the bubble while it is up (its notes go, then its foot
line; on a 390 × 664 phone it folds to its heading) and the bubble stands under it; when the bubble leaves, the key
is whole again. Measured, phone 390 × 844: key 198–486, bubble 492–565, guide line from 620; short phone: key
198–245, bubble 251–324, guide from 440 — nothing overlaps.

### Seen, not changed

- The scripted mayor's towns stop growing for years at a time (262,000 people from 2034 to 2050 in one run): homes
  demand sits at zero while industry demand stays up — his zoning never changes. A person would rezone. It makes the
  scripted years-per-age numbers swing; the table above gives the range.
- A region can jump from 170,000 to 580,000 people in the first year of the Neon Age (arcology blocks open all at
  once). Not new, not touched.
- Rosa's page repeats a tip once for every grid that is short.
- The Expo Center (₡500,000) and every other price are as they were.
