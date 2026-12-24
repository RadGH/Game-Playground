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
