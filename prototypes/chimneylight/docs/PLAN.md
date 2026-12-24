# Chimneylight — plan

## 0. The owner's brief and rulings

Owner, 2026-12-24 (Christmas Eve): **"build a pixely christmas game"**. He had just played Phaseglass and liked it.
The lead's brief on top of that: a finished-feeling, charming pixel-art Christmas game, iPhone first (also desktop,
keyboard, controller), single player, playable and tested the same evening.

| # | Ruling | Where it shows |
|---|---|---|
| O1 | Pixely | A low-resolution canvas (about 195 game pixels across on a phone) scaled up by whole pixels, nearest-neighbour; every sprite and building painted pixel by pixel in code; a pixel face for the words |
| O2 | Christmas | A sleigh, gifts down chimneys, snowy villages, carols, the last village ends at midnight |
| O3 | iPhone first, one thumb | Drag to fly, three gift buttons under the thumb; safe areas; 60 frames a second |
| O4 | Single player, finished in an evening | Six villages (about a minute each), stars and a best score per village, an ending |

Standing rules that apply (game-standards, lessons): phone first, a menu with Report a bug + Send a lag report, What's
new, Credits, Settings that stick, controller everywhere, no browser popups or tooltips, plain words, tuning panel,
strict screen walk, README status block. **Skipped because they do not fit a small single-player arcade game:**
accounts and cloud saves, rooms, bots as opponents, seasons, ratings, 3D characters, combat rules, the shared `sfx/`
library (the brief asks for synth chiptune sound, so every sound is generated — the same exception Phaseglass has).

Genre sheet: `docs/genres/chipsets/arcade-classic.md` leads (best score kept and shown, fair hit areas — the sleigh's
is inside its picture, bells are caught from a little outside —, score pops where they are earned, a streak
multiplier, each village faster and busier). Its "lives, then game over" is broken on purpose: nothing ends a flight
(a bump costs the streak and a few bells), because the brief is charm, not punishment.

## 1. The game in one paragraph

Christmas Eve, six o'clock. The sleigh flies by itself over a village; you choose its height with your thumb and let
gifts go. A gift keeps some of the sleigh's speed and falls in an arc: a dotted line shows where. Down a chimney and
that house lights up — windows, a string of lights on the eave — and stays lit behind you. Some houses ask for a red,
a green or a gold gift. Later villages put tall pines, owls, bakery smoke, gusts and a church spire in the way and
hang golden bells in the sky. Six villages, an hour of the evening each; the last one ends under the town clock as it
strikes midnight.

## 2. Rules (one copy: `js/rules/sim.js`, plan from `js/rules/village.js`)

- The sleigh moves right at the village's speed (38 → 54 game pixels a second). Height between 44 and 150 above the snow.
- A gift leaves with 60 % of the sleigh's speed and falls (gravity 170). It goes down a chimney when it crosses the
  chimney's top inside the flue (9 wide + forgiveness). Within 2 px of the middle = a perfect drop.
- A house that wants no colour takes any gift. The wrong colour = a mix-up: the house still lights, 40 points, counts
  half toward stars, ends the streak. A gift on a roof or the snow ends the streak and stays lying there.
- Points: 100 x streak (up to x5) per gift, +50 x streak for perfect, 20 per bell.
- A bump (roof, pine, spire, tower, owl): the streak ends, up to 3 bells scatter, the sleigh is lifted clear and is
  safe for 1.6 s. Smoke puffs toss the sleigh up without ending the streak. Gusts wobble the sleigh and blow gifts back.
- Stars: happy houses / houses at 50 %, 75 %, 90 %. One star opens the next village. No way to lose a flight.
- A pilot bot (`js/rules/bot.js`) flies the title screen and proves in the tests that every village can be finished
  with three stars, and that doing nothing earns none (lessons rule 41).

## 3. Villages (`data/levels.json`)

| # | Village | Hour | New |
|---|---|---|---|
| 1 | Pinewick | 6-7 | The three lessons: fly, drop, match a colour (its last three houses) |
| 2 | Frostmill | 7-8 | Tall pines; red and green wishes |
| 3 | Candle Row | 8-9 | Owls; gold wishes |
| 4 | Bakers' Hill | 9-10 | Bakeries whose chimneys puff smoke |
| 5 | Galewood | 10-11 | Gusts of wind; a church spire |
| 6 | Bellhaven | 11-12 | Everything, and the clock tower; midnight |

## 4. Look and sound

- Back to front: banded night sky (dithered), twinkling stars, a moon, an aurora that grows through the night,
  mountains, two woods, the village, things in the air, the sleigh and one reindeer, sparkle, falling snow.
- A limited palette (`js/render/sprites.js` PAL): night blues, snow whites, warm window gold, gift red / green / gold.
  Houses are painted twice (dark and lit); the three gifts also differ in shape (box, bauble, star) for colour-blind eyes.
- Sound: a three-voice chip player (pulse lead, triangle bass, broken chords, sleigh bells) for six traditional carols
  written out by hand (`js/audio/tunes.js`), with the bass and chords found by a small arranger; bells for gifts,
  rising with the streak; a deep bell for the twelve strokes.

## 5. Rounds

- **R0 (2026-12-24, built):** everything above.
- **Later (not asked for):** see README "Parked".

## 14. Guessed (every choice made for the owner)

| # | Choice | Why |
|---|---|---|
| G1 | The name **Chimneylight** | Every delivery lights a house; not on the banned list, no "ember"/"veil" |
| G2 | Drag to fly + a button per gift colour (no cycling) | One tap chooses and drops; works with one thumb or two |
| G3 | The collectables are **bells**, not stars | Stars are the village rating; two kinds of star would confuse |
| G4 | No game over; one star (half the houses) opens the next village | Charm over punishment; the pilot test shows three stars are reachable |
| G5 | The aim line is on by default (Settings can turn it off) | A falling arc from a moving sleigh is hard to judge on a small screen |
| G6 | One reindeer | The sleigh must stay short on a 195-pixel-wide phone picture so there is room to see ahead |
| G7 | No red-nosed reindeer, no named characters | Third-party names stay out; the driver is just a figure in red |
| G8 | Village names Pinewick, Frostmill, Candle Row, Bakers' Hill, Galewood, Bellhaven | Invented, plain |
| G9 | Carols: Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, Joy to the World, God Rest Ye Merry Gentlemen, Silent Night | All traditional and long out of copyright; arranged here |
| G10 | Font: Jersey 15 (Google Fonts, OFL) for buttons and cards; a 3 x 5 alphabet drawn in code for the words in the picture | Readable at phone sizes; credited |
| G11 | Volumes are Off / Low / Medium / Full steps, plus one Sound on / off switch | Thumb- and controller-friendly |
| G12 | At midnight the houses the player missed light up with the bell strokes | A warm ending whatever the score |
| G13 | The first time the last village earns a star, midnight plays at once; after that it shows its card with a Midnight button, and Midnight is on the map | So a replay for score is not held up by the ending |
