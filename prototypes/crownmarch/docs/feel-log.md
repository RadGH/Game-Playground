# Feel log — crownmarch

Every tuning-panel change kept (tools/apply-tune.mjs), newest last: what moved and why, in Radley's words. The R12 pacing
report (below) is the bots' rhythm measured against the reference's own clocks.

## 2026-12-23 — R12 pacing report (the pacing bot against the reference's rhythm)

**What "the reference's rhythm" is.** The map sets no target for when a player should reach an age or a hero level —
those depend on the players. What it does set is the clock everything else runs on: the Regent's **Strength** (+1 every
500 − 3·td s; 482 s at Normal, +2 for every Black Obelisk left standing 600 s), which picks the level of every lair's
creeps (table index = Strength, the hard lairs Strength + ½), the Rebels' war bands and the wave captains (level =
Strength). So the rhythm a player meets is fixed by the minute; the report puts the bots beside it: what the clock makes at
each minute, and where the bot empires (age) and heroes (level) stand at that minute.

**How it was measured.** `tools/r12-bots.mjs` runs one room on the real room code (`server/room.js`: the same bot players a
world with bot seats has — an empire + a hero per seat, the siege party from an hour in) with 8 bot seats at Normal for 60
game minutes, as fast as the processor goes; `tools/r12-pacing.mjs` turns the runs into the tables below. Three room codes
(GROW, KQRV, MNPQ — the room code seeds the world's dice). Runs and pictures: `tests/shots/r12/bots-normal-*.json`.

### Before R12 (the R10 bots)

| min | Strength | lair creeps L | hard lairs L | Rebels L | empire age (median, low–high) | hero level (median, low–high) | towns standing |
|---|---|---|---|---|---|---|---|
| 10 | 2 | 2 | 3 | 2 | 4 (4–4) | 1 (1–1) | 8 / 8 |
| 20 | 3–4 | 3 | 4 | 3 | 5–6 (4–7) | 3–4 (1–5) | 8 / 8 |
| 30 | 4–5 | 4 | 6 | 4 | 7–8 (6–11) | 6–8 (4–10) | 8 / 8 |
| 40 | 5–6 | 6 | 8–10 | 5–6 | 9 (7–13) | 8–11 (6–14) | 8 / 8 |
| 50 | 9–10 | 10 | 13 | 9 | 12 (9–14) | 11–15 (6–18) | 8 and 4 / 8 |
| 60 | 10–11 | 10 | 16 | 10 | — | 11–19 | **3 and 0 / 8** |

(GROW and KQRV.) Ages: Copper (4) at 2.5 min, Bronze (5) at ~18 min, Knight (8) at ~31 min. Hero level 2 at **12.5–14
min**, 5 at 22–29, 10 at 35–39. Trade points: none at all but the one Trader's own flow (215–285 an hour) — the bot
empires paid no hero and the heroes sold nothing. The obelisks were never broken (the Strength jumped 5 → 9 between
minutes 40 and 50) and the rebel camps never burnt. Towns lost 375–421 buildings to the Keep's armies and 120–316 to Rebel
war bands; **13 of 16 towns fell between minutes 42 and 59** (the R10 soak saw the same, 21–40 min).

### What was tuned (only what the map leaves open, or our own bots)

- **The hero XP curve (gap G1, ours):** a level still costs three quests' worth (PLAN), but the first nine cost less —
  × (0.4 + 0.06 × level), full price from level 10: level 2 needs 160 XP (was 348). A hero nobody pays waited 12–14
  minutes for level 2 (16 kills of the level-1 creeps the clock makes then). Later levels are unchanged.
- **The bot players (ours):** defend like players (towers before the war, raised up their lines, walls and gates by
  tier, repairs, an army that grows with the ages), burn rebel camps near home when they outnumber them, break the Black
  Obelisk, and **hire another bot player's hero** for 15 % of their gold income (25 % from the Bronze Age) — the
  reference's pay in experience and trade points (`income × pay / 75 + 3 × pay` XP a tick; `pay / 25` trade points a tick,
  so under 25 % there are none — the map's own rounding).
- **Not touched (the map's):** every age's price, the Strength clock, war bands, great armies, captains, creeps, the
  economy formulas, kill XP, quest XP, item prices.

### After R12

(GROW, KQRV, MNPQ, the final code; `tests/shots/r12/pacing-final.md`.)

#### bots-normal-final-GROW.json — 8 seats, 60 game min, difficulty 2, room GROW

| min | Strength | lair creeps L | hard lairs L | Rebels L | empire age (median, low–high) | hero level (median, low–high) | towns standing |
|---|---|---|---|---|---|---|---|
| 0 | 1 | 1 | 1 | 1 | 1 (1–1) | 1 (1–1) | 8 / 8 |
| 5 | 1 | 1 | 1 | 1 | 4 (4–4) | 7 (6–7) | 8 / 8 |
| 10 | 2 | 2 | 3 | 2 | 4 (4–4) | 10 (9–10) | 8 / 8 |
| 20 | 3 | 3 | 4 | 3 | 4 (4–5) | 14 (14–15) | 8 / 8 |
| 30 | 4 | 4 | 6 | 4 | 6 (5–7) | 18 (17–20) | 8 / 8 |
| 40 | 6 | 6 | 10 | 6 | 6 (5–9) | 24 (22–25) | 8 / 8 |
| 50 | 9 | 10 | 13 | 9 | 8 (5–11) | 27 (27–30) | 6 / 8 |
| 60 | 10 | 10 | 16 | 10 | 9 (8–9) | 32 (30–33) | 2 / 8 |

Age reached, median game minute (seats that got there): age 2 1 (8/8) · age 4 3.3 (8/8) · age 5 22.8 (8/8) · age 6 26.8 (7/8) · age 8 37.8 (5/8) · age 10 44.1 (1/8) · age 12 53.6 (1/8)
Hero level reached, median minute: L2 1.7 (8) · L5 3.3 (8) · L10 9.9 (8) · L15 21.1 (8) · L20 32.4 (8) · L25 42.8 (8) · L30 55.8 (8)
Trade points taken in, per hero for the run: median 442 (388–913); from pay 442, selling 0, the Trader's flow 435 (one Trader); spent 80
Towns fallen: seat 0 at 53.9 min, seat 1 at 41 min, seat 3 at 59.9 min, seat 4 at 57.3 min, seat 5 at 54.4 min, seat 6 at 41.2 min; buildings lost (all seats): keep 260, rebels 244, fire 6, creeps 0, other 0
Most towers / soldiers a town stood with: 13 / 42 (median)

#### bots-normal-final-KQRV.json — 8 seats, 60 game min, difficulty 2, room KQRV

| min | Strength | lair creeps L | hard lairs L | Rebels L | empire age (median, low–high) | hero level (median, low–high) | towns standing |
|---|---|---|---|---|---|---|---|
| 0 | 1 | 1 | 1 | 1 | 1 (1–1) | 1 (1–1) | 8 / 8 |
| 5 | 1 | 1 | 1 | 1 | 4 (4–4) | 7 (6–7) | 8 / 8 |
| 10 | 2 | 2 | 3 | 2 | 4 (4–4) | 10 (9–10) | 8 / 8 |
| 20 | 3 | 3 | 4 | 3 | 4 (4–6) | 15 (14–16) | 8 / 8 |
| 30 | 4 | 4 | 6 | 4 | 5 (5–8) | 20 (19–21) | 8 / 8 |
| 40 | 6 | 6 | 10 | 6 | 6 (5–10) | 25 (22–26) | 8 / 8 |
| 50 | 8 | 8 | 13 | 8 | 7 (6–11) | 28 (27–29) | 8 / 8 |
| 60 | 9 | 10 | 13 | 9 | 8 (8–12) | 32 (30–35) | 4 / 8 |

Age reached, median game minute (seats that got there): age 2 1 (8/8) · age 4 3.5 (8/8) · age 5 22.3 (8/8) · age 6 33.7 (8/8) · age 8 54.8 (4/8) · age 10 39.6 (1/8) · age 12 51 (1/8)
Hero level reached, median minute: L2 1.7 (8) · L5 3.3 (8) · L10 9.8 (8) · L15 19.9 (8) · L20 30.7 (8) · L25 41.7 (8) · L30 54.2 (8)
Trade points taken in, per hero for the run: median 452 (358–874); from pay 448, selling 0, the Trader's flow 450 (one Trader); spent 160
Towns fallen: seat 0 at 52.9 min, seat 1 at 50.4 min, seat 5 at 56 min, seat 6 at 51.1 min; buildings lost (all seats): keep 265, rebels 164, fire 3, creeps 0, other 0
Most towers / soldiers a town stood with: 13 / 42 (median)

#### bots-normal-final-MNPQ.json — 8 seats, 60 game min, difficulty 2, room MNPQ

| min | Strength | lair creeps L | hard lairs L | Rebels L | empire age (median, low–high) | hero level (median, low–high) | towns standing |
|---|---|---|---|---|---|---|---|
| 0 | 1 | 1 | 1 | 1 | 1 (1–1) | 1 (1–1) | 8 / 8 |
| 5 | 1 | 1 | 1 | 1 | 4 (4–4) | 7 (6–7) | 8 / 8 |
| 10 | 2 | 2 | 3 | 2 | 4 (4–4) | 10 (9–10) | 8 / 8 |
| 20 | 3 | 3 | 4 | 3 | 4 (4–5) | 14 (14–16) | 8 / 8 |
| 30 | 5 | 6 | 8 | 5 | 6 (5–7) | 20 (19–21) | 8 / 8 |
| 40 | 6 | 6 | 10 | 6 | 6 (5–9) | 25 (22–28) | 8 / 8 |
| 50 | 8 | 8 | 13 | 8 | 7 (6–11) | 29 (26–35) | 8 / 8 |
| 60 | 9 | 10 | 13 | 9 | 8 (7–11) | 32 (29–39) | 5 / 8 |

Age reached, median game minute (seats that got there): age 2 1 (8/8) · age 4 3.5 (8/8) · age 5 21.3 (8/8) · age 6 29.7 (8/8) · age 8 43.4 (4/8) · age 10 52.3 (2/8) · age 12 —
Hero level reached, median minute: L2 1.7 (8) · L5 3.3 (8) · L10 9.9 (8) · L15 20.5 (8) · L20 29.9 (8) · L25 41.9 (8) · L30 50.5 (7)
Trade points taken in, per hero for the run: median 452 (358–916); from pay 452, selling 0, the Trader's flow 450 (one Trader); spent 120
Towns fallen: seat 1 at 50.8 min, seat 3 at 50.4 min, seat 6 at 51.3 min; buildings lost (all seats): keep 293, rebels 18, fire 6, creeps 0, other 0
Most towers / soldiers a town stood with: 13 / 42 (median)

Together: towns standing at minute 40: **24 / 24** (before 16 / 16); at minute 50: **22 / 24** (before 12 / 16); at
minute 60: **11 / 24** (before 3 / 16). Buildings lost per run: 430–510 (before 495–737), now mostly to the Keep's great
armies (the Dark Sage's meteors, the Hourkeeper) and the Rebel Warchiefs at Strength 8–10. Hero level 2 at **1.7 min**, 10
at ~10 min, 20 at ~30 min, 30 at 50–56 min (paid). Trade points **~450 an hour** for a paid hero (358–916), the Trader's flow
on top for the Trader.

### Reading it

- **Ages against the clock.** The bot empires reach the Bronze Age (5) around minute 21–23 and the Knight Age (8) around
  38–55 (median age 6 at minute 40, 7–8 at minute 50); the clock's creeps are level 6 at minute 40 and 8–10 at minute 50,
  its war bands' captains level 8–10. The ages come **later than before R12** (median age 12 at minute 50 then): the
  towers, their upgrades, a bigger army and the hero's pay take what the R10 bots put into ages. That is the trade a
  player makes too; it is the bots' choice (ours), not the map's — a later round could weigh it again (an age first when
  the towers stand).
- **Heroes against the clock.** A paid hero (an empire hires him) runs far ahead of the creeps: level 10 by minute 12–13,
  20 by 31–42, 30 by the hour, against creeps of level 6–10 — as in the reference, where a hired hero lives off his
  empire. A hero alone (nobody pays) now reaches level 2 in a few minutes instead of 12–14; past level 10 he levels on kills
  and quests at the same rate as before.
- **Trade points.** 380–900 an hour for a hero paid at 15–25 % (none at 10–20 %: the map's rounding), plus the Trader's
  own 5–25 a minute; selling materials adds a little. That buys a healing potion or two and the first armour steps in
  the first hour — the gear chains (Armour 5 = thousands of points) stay a long-session goal, as the map's prices make
  them.
- **The bot towns at Normal** with eight seats now stand through the middle ages (all 24 at minute 40, 22 at minute 50)
  and about half fall between minutes 41 and 60, when the Strength reaches 8–10 (the obelisks are broken now, so it rises
  more slowly than before) and the Keep's great army with its two captains comes; before R12, 13 of 16 had fallen by minute
  59. One run with an earlier version (after1, room GROW: the same towers and pay, the army at any camp, the old XP curve)
  kept all 8 to minute 60; the final code on the same room lost 6 and on two other rooms 4 and 3 — which towns the war
  bands and great armies hunt (the map's dice) weighs as much as the bots (`tests/shots/r12/bots-normal-after1.json`).
- **The Easy bot party at full Keep power** (`tools/r8-run.mjs --diff 1 --power 1`, two empires + two hero players):
  both towns fell together at minute 48 (Rebel war bands killed 220 of their soldiers, the Keep's armies 117; 200
  buildings lost; no starving, no deserting) — before any siege. With the map's numbers the 4-seat bot party cannot
  hold its towns past the Strength's jump to 8, so it never reaches the Keep with the late ages its Iron Regent needs
  (R8 / R9: 40 Laser Soldiers + 10 Laser Tanks took him to 1 %). No rule was invented to change that.
