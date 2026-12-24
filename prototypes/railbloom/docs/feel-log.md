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
