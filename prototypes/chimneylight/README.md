# Chimneylight

**Status:** R0 built 2026-12-24 (Claude helper), Christmas Eve — the whole small game: six villages, the three first lessons, bells, streaks, stars and a best score per village, midnight under the town clock. **Not published** (the lead publishes) and **not yet played by a person**.
**Play:** http://localhost:8401/prototypes/chimneylight/ on this PC (dev tree; off the PC: http://100.123.222.10:8401/prototypes/chimneylight/). Live once the lead runs `tools/go-live.sh chimneylight`: https://games.radgh.com/chimneylight/.
**Next:** a real-iPhone feel pass by the owner — is drag-to-fly comfortable with one thumb, are the gift buttons where the thumb wants them, do the carols sound right (nothing automated listens), is three stars too easy or too hard in Galewood and Bellhaven.
**Parked:** an endless "one more round" village with a daily seed, a second reindeer and sleigh skins, snow that piles up through a flight, vibration on a bump, an installable page (all in `docs/PLAN.md` §5).

A pixel-art Christmas Eve game for one thumb. The sleigh flies by itself over a snowy village; you drag to choose
its height and tap a red, green or gold gift so it arcs down a chimney. Every house you reach lights up and stays lit
behind you. Six villages, an hour of the evening each, from a hamlet in the pines to the town under the clock, which
strikes midnight as you arrive.

Owner's brief (2026-12-24): "build a pixely christmas game". Plan, his rulings (§0) and every choice made for him
(§14): `docs/PLAN.md`.

## How to play

| | Touch | Keys | Controller |
|---|---|---|---|
| Fly up / down | drag anywhere | W S or the arrows | left stick or d-pad |
| Drop a gift | tap its button (a tap on the sky drops the last colour again) | 1 red, 2 green, 3 gold (or J K L), Space = the last colour | B red, A green, Y gold, X = the last colour |
| Menu (pauses) | the bars, top left | Esc or P | Start |

A dotted line shows where a gift would fall (Settings can turn it off). A gift down the right chimney is 100 points
times your streak (up to x5), a perfect drop adds half again, a bell is 20. The wrong colour still lights the house
but counts half and ends the streak; so does a gift in the snow or a bump. Stars: half, three quarters, nine tenths of
the houses happy. One star opens the next village. Nothing ends a flight.

## How it is built

| Part | Where | Notes |
|---|---|---|
| Rules | `js/rules/sim.js` | Pure, 60 steps a second: the sleigh, falling gifts (`stepGift`), chimneys, mix-ups, streaks, bumps (roofs, pines, spire, tower, owls), smoke puffs, gusts, bells, the village card (`resultOf`). `predict` is the aim line: the same steps a real gift takes. |
| A village | `js/rules/village.js`, `data/levels.json` | A row + a seed → the same plan everywhere: buildings (houses, bakeries) with roof shapes and chimneys, obstacles, owls, gusts, bells, small things on the snow. `surfaceAt` / `obstacleHalf` are what both the rules and the painter use. |
| The pilot | `js/rules/bot.js` | Flies the title screen's sleigh; the tests use it to prove three stars are reachable in every village. |
| Picture | `js/render/scene.js` | One small canvas (about 195 x 422 game pixels on a phone, 426 x 267 on a 1280 x 800 desktop), scaled by whole pixels with `image-rendering: pixelated`. Sky, stars, moon, aurora, three parallax strips, snow, the village, wind, bells, smoke, owls, the aim line, gifts, the sleigh, up to 700 sparkles, falling snow, pop-up words. |
| Art | `js/render/sprites.js`, `paint.js` | Sprites as rows of letters + a 21-colour palette; houses painted twice (dark, lit) from the plan; pines, the spire and the clock tower; looping mountain and forest strips; the dithered sky; a 3 x 5 alphabet. Nothing is loaded from a file. |
| Sound | `js/audio/tunes.js` (pure), `chip.js` | Six traditional carols as note lists; an arranger that finds a chord per bar and adds bass + broken chords; a Web Audio player (pulse lead, triangle bass, square chords, noise sleigh bells; bell voices for Silent Night) and every effect. Starts on the first tap. |
| Controls | `js/input.js` | Touch / mouse drag, gift buttons, keys, controller; one reading per step of the rules. |
| Screens | `js/ui/screens.js`, `menu.js`, `icons.js`, `css/chimneylight.css` | Title (the pilot flies behind it), the night's round (map of villages), the flying HUD (houses lit, bells, score, the clock, a progress line, the streak), the three lessons, the village card, midnight and its card; the menu and Settings on UI Kit windows; pixel icons. |
| Save | `js/save.js` | localStorage (`playground:chimneylight:v1:save`): stars, best score and plays per village, lessons done, midnight seen, settings. |
| Feel | `data/tuning.json`, `docs/feel-log.md` | The ` key (or `?tune`) opens the tuning panel. |

Shared pieces: What's new (`shared/whats-new.js`, `data/changelog.json`), Credits, the UI Kit (windows, controller
menus, Report a bug, Send a lag report), the lag recorder, the tuning panel, the touch guard, the in-game question for
Clear progress. Font: Jersey 15 (OFL, in `shared/credits.json`).

## Tests

- `node --test "prototypes/chimneylight/tests/*.test.mjs"` (in `npm run test:unit`) — 16: every village builds the same
  from its seed with room to fly; the lesson village; a gift dropped when the aim line ends in a chimney goes down it
  (drawn = measured); mix-up / spare / miss; the streak cap read from tuning; bumps and the safe moment; owls, smoke,
  gusts; **the pilot earns three stars in every village and doing nothing earns none**; stars from the share of happy
  houses; the clock; the save round trip, broken saves, villages opening one by one; every carol in whole bars, the
  arranger's chords, every village's tune exists.
- `node prototypes/chimneylight/tests/r0-look.mjs [--phone | --desktop] [--quick]` — a real browser: a phone
  (390 x 844, real touches: thumb drags, taps on the gift buttons) and a desktop (1280 x 800, keys, a mocked
  controller). Plays the first village as a new player through the three lessons, reads the card and the save, opens
  every window, looks at the later villages and midnight, a small phone and a phone on its side, frame times, 0 console
  errors, no browser popup. Pictures + `report.json` in `shots/r0/`.
- `node tools/walk-screens.mjs chimneylight` — the strict screen walk (`tests/walk.mjs`).

## Round 0 card (2026-12-24)

- **Play:** http://localhost:8401/prototypes/chimneylight/ (dev tree). Not published: the lead publishes.
- **Checked:** 16 unit tests pass (the pilot earns three stars in all six villages; idling earns none). Browser check
  `tests/r0-look.mjs`: phone 48 checks, desktop 44 checks, all pass, 0 console errors, no browser popups — the first
  village played with real thumb drags and real taps through the three lessons, the card and the save, every window,
  later villages, a bump, the map, midnight (twelve strokes, fireworks, the card), a 360 x 640 phone, a phone on its
  side, a mocked controller. game-lint clean, every module connected.
- **Frame times:** phone size (390 x 844 at 3x) 16.7 ms median, 16.7 ms 95th, worst 16.8 ms while flying and during the
  fireworks; the same with the processor slowed four times. One frame of work (a step of the rules + the whole
  picture) costs 0.6 ms (2.6 ms slowed four times). Desktop 1280 x 800: 16.7 ms median, 0.8 ms of work. Measured in
  headless Chrome on this PC's graphics card, not on an iPhone.
- **Not checked:** how it sounds (nothing automated listens: the carols were written out from memory and checked only
  for whole bars), a real iPhone (safe areas, thumb comfort, Safari's audio start), a real controller (a mocked one
  passed), colour-blind eyes (the three gifts differ in shape as well as colour).
- **Still broken:** nothing known.
- **Still to do:** nothing from the brief is left out on purpose except "snow piling on roofs" as an animation — roofs
  carry snow caps that are deeper in later villages, and missed gifts stay lying in the snow, but snow does not build
  up during a flight.
- **Guessed:** `docs/PLAN.md` §14 (the name, bells instead of star pickups, no game over, one reindeer, the font, the
  carols, midnight lighting every house).
- **Not yet played by a person.**
- **Not run:** the strict screen walk (`node tools/walk-screens.mjs chimneylight`, `tests/walk.mjs` is written). It
  waited 30 minutes behind another helper's long browser job on the machine-wide lock and was stopped; the browser
  check above opens every one of its screens. The big-screen HUD sizes (the last rule in the CSS) were added after the
  desktop pictures were taken and have not been looked at.
