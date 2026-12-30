# Phaseglass

**Status:** 2026-12-30: sound comes back after switching apps on an iPhone (`shared/audio-wake.js`; checked with `tools/sound-wake.mjs`, an imitation of iOS). Before: R4 built 2026-12-24 (Claude helper) — **the planned game is complete: five chapters, 36 levels.** "First Light" (8), the kaleidoscope chapter "Looking Glasses" (7), "Slow Tides" (7, lights a little out of tune), "Colours" (7, two colours of light that only meet their own) and "Drift" (7, things that move by themselves: a light that circles, buds that drift, ripples that breathe), ending on Last Chord, which brings every chapter back at once. After it the whole journey plays out as a wordless ending; **Open Water** (the field with nothing to solve) opens after chapter 1. **R4 is not published** (the lead publishes; R3 is what is live) and the game is **not yet played by a person**.
**Play:** http://localhost:8401/prototypes/phaseglass/ on this PC (dev tree; off the PC: http://100.123.222.10:8401/prototypes/phaseglass/). Live: https://games.radgh.com/phaseglass/ (R3 until `tools/go-live.sh phaseglass` runs again).
**Next:** a real-iPhone feel pass by the owner — frame rate and heat in Last Chord, Carousel and Open Water; the thumb on a light that circles; whether waiting up to twelve seconds for the water to come round feels like trance or like waiting; how five chapters sound (nothing automated listens); that Share opens the share sheet; whether the touch tick is felt at all; and chapter 4 on real colour-blind eyes (the simulated check passes).
**Parked:** a daily level, WebGPU, an installable page; the dead ends the bot finds in five levels of chapters 1-3 (`node tools/bot-steps.mjs`) — all in `docs/PLAN.md` §12.

An abstract puzzle to sink into, made for a phone. Lights send rings across dark water; where two rings arrive
together the water glows, where a crest meets a trough it goes still. **Buds** open in bright water, **hollows** want
still water. Drag the lights until every bud is open and every hollow calm at once. The whole screen is the moving
wave pattern, and each bud is a note: a solved level is a chord.

Owner's brief (2026-12-23): "something more abstract. More of an experience, with visual effects and puzzles … mobile
iphone first. Single player. Crazy / trippy visuals ideal." Research and the brainstorm: `docs/BRAINSTORM.md`. Plan,
the owner's rulings (§0) and every choice made for him (§14): `docs/PLAN.md`.

## How it is built

| Part | Where | Notes |
|---|---|---|
| Rules | `js/rules/field.js` | Pure. R2: a light may be whole steps out of tune (`pitch`): each step draws its ripples 7 % closer and lets its arrow drift a whole turn every 10 s, so lights of different pitch make wide fringes that sweep across the water (beats) and the level has a clock (`state.t`). `shortfallOver` says whether a state solves itself if left for one beat. Brightness at a point = the summed arrows of every light and mirror image, measured against twice their number. The shader computes the same sum, so what is drawn is what is measured. Two mirrors that meet at 90°, 60° or 30° close into a ring of 4, 6 or 12 lights (a kaleidoscope); dark glass turns its image inside out; a free light stays in front of the glass. |
| Drift (R4) | `js/rules/field.js` | A light or a target may move by itself (`drift`: `orbit` — round a circle — or `sway` — to and fro, slow at the ends), and a level's ripple spacing may breathe (`breath`). The spot a piece is listed at is the middle of its path (what a drag moves); `posAt` says where it is at the level's clock, `periodOf` after how many whole seconds everything is back (12 at most in the levels built). Rules, picture and bot all ask the same two functions. A drifting light keeps its whole path on the field and in front of the glass. |
| Colours (R3) | `js/rules/field.js` | A level may have two families of light, rose and blue (`tones`: a ripple spacing each). The sum is taken inside each family only. A light is rose (0), blue (1) or white (2: one light in each family); `hues` lists the colours a tap steps it through. A bud wants its colour, a white bud both at once (the dimmer of the two counts), a hollow every colour still. Beats only happen between lights of one colour. |
| Levels | `data/levels.json`, `js/rules/levels.js` | Made by `tools/make-levels.mjs` from recipes (lights, one answer, how many buds and hollows, a seed); it places targets where the answer's water is clearly bright or still and picks the set inside a difficulty band. `--chapter <id>` remakes one chapter and keeps the rest of the file. For chapter 3 the answer may be a moment of the beat: it must hold for 1.4 s of every beat, and the start must never solve itself. For chapter 2 it finds the answer too, and keeps only answers that forgive a thumb's slip. Two levels are always open. R4: `pickDrift` places targets in water that moves (judged at one moment of the round and 0.7 s either side); `--level <id>` remakes one level; a recipe's `bot` makes the level **fair to the bot** — from 12 seeds the hill climber must finish every time, the middle run within that many small moves, the slowest within five times as many. |
| The bot | `tools/solver.mjs` | Solves a level with small moves (and taps) from its start (tests), and measures how hard a level is: the share of all legal states that count as solved — where the water beats or something drifts, the states that solve themselves within one round. `tools/bot-steps.mjs` (R4) runs it from 12 seeds on every level: the middle run, the best, the worst, how many finished. |
| One level in play | `js/play.js` | No DOM: the page, the node tests and the browser check all drive this. Targets fill over 0.6 s, so a fringe sweeping past does not count. R2: a tap tunes a light that can be tuned; the level's clock runs, and eases to a stop once the level is solved. |
| Picture | `js/render/view.js`, `shaders.js` | three.js r186: one full-screen field pass (waves + every piece drawn from distance shapes) → trails (last frame, zoomed and turned; on a solve folded into a kaleidoscope round the buds) → bloom → lens (colour split, vignette, grain). Low / Medium / High; Auto steps down by itself. R4: the paths of drifting pieces (dotted), the spiral, and — in two-colour levels — a frame per colour (a ring for rose, a diamond for blue, both for white) are drawn in the same field pass. |
| Moods | `js/render/moods.js` | One row per chapter: the water's four colours from still to bright, the dark, liquid / cut-glass / shot-silk ripples, which way trails turn and whether they breathe, how the passage folds, the screens' accent colours. The picture eases from one to the next. R4: Drift's row adds the spiral (`flow`), trails that swirl (`swirl`) and that everything of its turns (`spin`: its map, passage and part of the ending); a level may name a row of its own (`mood` in the level file: Last Chord wears every chapter at once). |
| Other water | `js/render/scenes.js` | The title's wandering lights, the map (every level a bud in water made by the solved levels), the passage between chapters (the water folds into a ring of wedges; into chapter 3 it folds in two and slides out of tune). On a wide screen the map is laid out across it (`MAP_WIDE`). R4: chapter 5's map is a spiral whose lights circle their buds; its passage folds four ways and wheels. |
| The ending (R3) | `js/render/scenes.js` `endingScene`, `js/main.js` mode `ending` | After the last level of the last chapter built: a part per chapter (its solved levels wake as lights where they stand on the map, in its colours and sound, then fold into its mandala), then every chapter in one ring — an open gold bud for each finished, a shut one for each still to come. A card at the end; a tap skips to it; Watch again on the card and on the map's last page. A new chapter becomes one more part by itself. R4: it did — five parts (Drift's constellation turns as it wakes), then five open buds and none shut; the card reads "The whole water". |
| Open Water (R3) | `js/free.js`, `js/main.js` mode `free` | Free play, on the title after chapter 1. A setup (lights, glass, what a tap does, whose water, fold) is turned into a level with no targets for the same `js/play.js`; six one-press tools in a tray; Save picture; the setup is kept in the save. Lights are limited by the glass so the picture never sums more than 16. R4: in Drift's water every light circles by itself. |
| Touch feedback (R3) | `js/haptics.js` | `navigator.vibrate` on Android. On an iPhone (no vibrate) the light tick Safari gives when a switch-style checkbox is toggled — undocumented, silent if it stops working, never checked on a real iPhone. Settings → Vibration. |
| Solve picture | `js/ui/picture.js` | Save picture on the solved card: the water as it is (the mandala), 4 : 5, 1080 × 1350, with the level's name; a window with Share (the device's share sheet where it can share files) and Download. |
| Sound | `js/audio/score.js` (pure), `engine.js` | Tone.js. Buds hold notes of one chord and follow the brightness at them (a little flat until the light arrives); a restless hollow grates; the drone opens toward the solve; plucks on touch; a breath of noise follows the hand; the chord rolls on a solve. A voicing per chapter (chord, scale, drone, voice, echo, how the solve rings). In chapter 3 the drone beats at the water's own rate and steadies when the lights are in tune. In chapter 5 a quiet figure of eight notes goes round in time with whatever circles. Starts on the first tap. |
| Controls | `js/input.js` | Touch / mouse: drag a light (or drag anywhere: the picked light moves by as much; a slow finger moves it by half as much, for the last few pixels), tap to turn it (or tune it, in chapter 3). Keys: arrows / W A S D, Space, Tab, R, H, Esc. Controller: stick, A, LB / RB, X, Y, Start; menus through the UI Kit. |
| Screens | `js/ui/screens.js`, `menu.js`, `picture.js`, `css/phaseglass.css` | First-visit card (Calm / Full visuals), title, the map of levels (one chapter a page), play HUD (a mark per target that fills as it nears content; a Hint button once a level has taken a while) + solved card, the passage into a new chapter, chapter complete; ☰ menu and Settings on UI Kit windows. |
| Save | `js/save.js` | localStorage (`playground:phaseglass:v1:save`): solved levels (best moves, time), last level, chapters walked into, settings. |
| Feel | `data/tuning.json`, `docs/feel-log.md` | The ` key (or `?tune`) opens the tuning panel. |

Libraries: **three.js r186** (MIT, already vendored) and **Tone.js 15.1.22** (MIT, new in `vendor/tone`, loaded on
the first tap). Fonts: Outfit (OFL, Google Fonts). Looked at and left out: LYGIA (non-commercial licence), tweakpane
(the playground has its own tuning panel), `postprocessing`, a physics library. Everything drawn is code; no images.

## Standards

Applied: phone-first, ☰ menu on every screen with Report a bug + Send a lag report, What's new, Credits, controller
everywhere, no browser popups or tooltips, plain words, strict screen walk, tuning panel, lag recorder, frame-rate
limit, reduced motion. **Skipped (they do not fit a single-player abstract puzzle):** accounts and QR sign-in, cloud
saves, rooms / spectate, bots, seasons, ratings, the shared sound library (all sound is generated), 3D characters,
combat rules, genre sheets.

## Tests

- `node --test "prototypes/phaseglass/tests/*.test.mjs"` — 123 (in `npm run test:unit`). Every one of the 36 levels: valid,
  unsolved at the start, the listed answer works, the bot finishes it, idling does not; the wave rules; the play
  object; the hint; the sound mapping; the save; every tuning knob. `r1` kaleidoscopes, `r2` beats, `r3` colours,
  the ending, Open Water, touch feedback. **`r4.test.mjs`** (26): drift (circles, swings, drifting targets, the
  breath, the period, drawn = measured), chapter 5 in real play (answers come round within a period; two minutes of
  idling solve nothing; slips forgiven), the bot from 12 seeds on Prism, White Bud and chapter 5, checksums of
  everything that must not have moved, the trail lines, the mood / map / passage / ending / voicing of Drift, Open
  Water in Drift's water, the colour-blind colours.
- `node prototypes/phaseglass/tests/r4-look.mjs` — a real browser, phone (390 × 844, real touches) then desktop
  (1280 × 800), from a save with chapters 1-4 solved but for Prism: Prism, chapter 4's chapter card, the passage
  into Drift, Orbit by a real drag and a wait, Wanderer by dragging a circling light, all seven levels, Last Chord,
  the whole ending, the spiral map, the last page, Open Water in Drift's water, the trails, Calm with Reduce motion,
  360 × 640 and 390 × 664, frame times. Pictures and `report.json` in `shots/r4/`.
- `node prototypes/phaseglass/tests/r4-cvd.mjs` — the colour-blind check: chapter 4 and Last Chord photographed,
  seen through protan, deutan and tritan eyes and with no colour at all (`tests/cvd.mjs`), measured from the
  pictures' own pixels (the pieces' frames: colour and shape). Pictures in `shots/r4/cvd/`.
- `node prototypes/phaseglass/tests/r4-wash.mjs` — before / after numbers of the look (brightness, contrast, colour,
  blown-out white) for the pictures the R2 and R3 checks retake: before = the last commit's. `shots/r4/wash.json`.
- `node prototypes/phaseglass/tests/r3-look.mjs`, `tests/r2-look.mjs` — the earlier rounds' browser checks, still
  run: chapters 1-3 from a first visit; chapter 4 by real drags, Open Water, the Vibration switch.
- `node tools/walk-screens.mjs phaseglass` — the strict walk, 38 screens on a desktop and a 390 × 664 phone.
- `node prototypes/phaseglass/tests/r4-gpu.mjs` — GPU cost per quality and strength on Rose Window, Prism,
  Carousel, Last Chord and Open Water at its fullest in two waters (`shots/r4/gpu.json`).
- `node prototypes/phaseglass/tools/bot-steps.mjs [level …]` — how the bot fares on each level from 12 seeds.
- `node prototypes/phaseglass/tests/peek.mjs phone "<js>::<name>::<ms>"` — a quick look while building (not a test).

## Round R4 — hand-back card (2026-12-24)

- **Play:** http://localhost:8401/prototypes/phaseglass/ (dev). Not on stable or live: the lead publishes.
- **What is new:**
  - **Chapter 5 "Drift"** (Orbit, Pendulum, Driftwood, Wanderer, Swell, Carousel, Last Chord): things move by
    themselves. A light circles once in twelve seconds, another swings to and fro, buds drift on paths of their
    own, a circling light's whole circle is yours to drag, the ripple spacing breathes, a light circles inside a
    kaleidoscope (six lights going round). You shape water that is already moving and let it come round — the
    rule for solving is the old one, nobody waits longer than one round. **Last Chord** brings every chapter
    back at once (a mirror, two colours, a light out of tune, a rail light to turn, a white light that circles)
    and wears a look made of all of them. Drift's own look: ink colours that cross from magenta to cyan to gold,
    a slow spiral of colour turning through the water, trails that swirl; its passage folds four ways and wheels;
    its map is a spiral whose lights circle; its sound is a chord of stacked fifths with a quiet eight-note figure
    that goes round in time with whatever circles.
  - **The whole game's ending**: five parts, then five open buds and none shut (39 s; a tap skips). The map's
    last page is now **The whole water** (a row per chapter, Watch the ending). **Colours has its chapter card**.
  - **Prism is fair** — still the hardest level of its chapter (0.78 % of states solve it; Short Water 1.7 %),
    no longer a wall. R3's "about 4,500 moves" was one seed; from 12 seeds half the bot's runs never finished.
    The level tool has a new rule (`bot`): the hill-climbing bot must finish from all 12 seeds, the middle run
    short. Prism now: middle run 86 small moves, slowest 192, 12 of 12. **White Bud** had the same illness
    (middle run 1,845, 10 of 12) and the same cure (23, 12 of 12). Both keep every idea they had; their buds moved.
  - **Colour-blind check of chapter 4** — it found a real fault and it is fixed. Simulated for eyes without red,
    green or blue cones and with no colour at all (`tests/cvd.mjs`), measured from the pictures' own pixels: R3's
    rose and blue pieces were pale (a third white) and read 17-28 apart for eyes without red cones (25 =
    unmistakable), bud rings 15-27, and the shape meant to back the colour up was a 13 px heart. Now a rose piece
    stands in a **ring**, a blue one in a **diamond**, a white one in both, in a full orange-rose and a full blue:
    lights 43-54 apart for the worst eye, buds 48-57, and the frames read with no colour at all.
  - **Open Water** has a fifth water: in Drift's every light circles by itself.
  - What's new entry 2026-12-24 "Drift, and the whole water".
- **Found and fixed on the way:**
  - **Four trail settings had sat behind a comment since R2** (`js/render/view.js`: one long line, a `//` in the
    middle): the trails never turned the chapter's way, Wild had Vivid's trails, a solve's fold mixed no
    stronger, and chapter 4's rainbow in the trails never ran. Back as written — except that in two colours of
    light the trails keep the colours true (restored to the letter, Prism on Wild went grey). A test now fails on
    any code behind a `//` on its line.
  - From the lessons pass (every rule checked is listed in `docs/feel-log.md`): the chapter card's row of level
    pictures had a hole on the right for every chapter of seven; the mouse pointer now hides while keys or a
    controller are in use (rule 71); the card a tap brings (passage, ending) takes no press for its first moment
    (rule 86); with a sixth page the map's pager ran off a 360 px phone.
- **Checked:** 123 of 123 unit tests — all 36 levels again (valid, unsolved at the start, the listed answer works,
  the bot finishes it, idling does not), chapter 5 in real play (every answer comes round within one round; two
  minutes of idling solve nothing; half the 0.15-unit slips still count), the bot from 12 seeds on Prism, White
  Bud and all of chapter 5, and checksums: chapters 1-3 and the other five levels of chapter 4 are byte for byte
  R3's. The R4 browser check on a phone-sized view (390 × 844, 3× screen, real touches: 78 checks) and a
  desktop (1280 × 800: 66 checks), 0 console errors, no browser popup, every press landed the first time:
  Prism, chapter 4's card, the passage, **Orbit by a real drag and then the wait**, **Wanderer by taking the
  circling light where it was and dragging its circle into place**, the other five through the game's own play
  object, a real tap on Last Chord's rail light, the ending watched part by part (five moods, then five open
  buds), its card, Watch again, the skip; the spiral map; the last page; Open Water in Drift's water (a real
  drag); the trails; Calm with Reduce motion; and on the phone the new screens again at 360 × 640 and 390 × 664.
  No shader was built after start-up (the program count is the same after everything). The R3 check (phone
  49, desktop 52) and the R2 check from a first visit (phone 112, desktop 119) pass with their ending and
  last-page expectations moved to R4's. The colour-blind check passes. The strict screen walk (38 screens ×
  desktop and a 390 × 664 phone) inside `WALK=1 tools/prepublish-check.sh phaseglass`: all screens clean, the check passes; game-lint
  clean; every module connected (19 of 19).
  **Frame times** (this PC's graphics card, Auto = Medium on the phone-sized view, High on the desktop): the
  middle frame is 16.7 ms and the slowest 1 in 20 is 16.8 ms on every screen measured — the passage, Orbit in play
  and in its burst, Carousel, Last Chord in play, in its burst and on Wild, the ending, Open Water in Drift's
  water folded, Calm with Reduce motion: the browser's 60 a second, no slow frames. **GPU work per frame** at
  phone size (`shots/r4/gpu.json`), Low / Medium / High: Last Chord 0.34 / 1.09 / 2.00 ms, Carousel 0.28 /
  0.97 / 1.81, Rose Window 0.32 / 1.08 / 2.10 (R3: 0.33 / 1.09 / 2.0), Prism 0.32 / 1.05 / 1.96; the
  heaviest picture there is, Open Water in Drift's water at its fullest (sixteen circling lights and images),
  0.38 / 1.21 / 2.12 ms. Mid-burst is the same. A phone's chip is several times slower than this card; Medium
  should still fit 60 a second on a recent iPhone and Auto steps down if not — a sum, not a measurement.
  **Did the look wash out?** (lessons rule 75; `shots/r4/wash.json`: 18 pictures the R2 and R3 checks retake,
  before = the last commit's): colour 0.463 → 0.471, contrast 0.163 → 0.159, brightness 0.318 → 0.32, pixels
  blown to white 0.335 % → 0.231 %; no picture lost both colour and contrast. Prism on Wild: colour 0.441 →
  0.4 (it read 0.30 with the trail lines restored to the letter: that is what was changed).
- **Not checked:** a real iPhone — frame rate and heat in Last Chord and Open Water, the thumb on a light that
  moves, the share sheet, the touch tick (still unverified from R3). How Drift sounds: the eight-note figure
  and the chord are checked as numbers only; nothing automated listens. Real colour-blind eyes (the check is a
  simulation of the strongest form of each kind). A real controller. Firefox and Safari engines. Whether
  waiting up to twelve seconds for the water to come round feels like trance or like waiting, and whether
  chapter 5 is the right difficulty for a person: the bot proves each level can be finished without dead ends
  and the slip test that it forgives a thumb — not that it is fun.
- **Still broken:** nothing known.
- **Not done:** the real-iPhone pass (needs the owner's phone). **Chapters 1-3 were not made fair to the bot**
  (live and outside this round): Sixfold finishes 6 of 12 runs, Rose Window 9, Slack Water 8, First Chord and
  Still Point 11 — `node tools/bot-steps.mjs` — the same illness Prism had, milder; one line in a recipe each
  (`bot: N`) and their bud spots would move. Where both colours are bright, the pearl water and plain bright
  blue stay close for eyes without red or green cones (13 and 9): left, because a white bud is its own gauge.
- **Guessed:** rows G58-G70 in `docs/PLAN.md` §14 (seven levels and which — Two Clocks dropped, Driftwood and
  Wanderer added; the old solve rule with at most one round to wait; dragging a circling light by itself or its
  middle; Drift's colours, spiral and sound; Last Chord's own look; fairness to the bot as a rule, and remaking
  Prism and White Bud; the frames that change how live chapter 4 looks; "The whole water"; Drift's water in Open
  Water; drift going on with Reduce motion; the trail lines; 36 levels).
- **Not yet played by a person.**
## Round R3 — hand-back card (2026-12-24)

- **Play:** http://localhost:8401/prototypes/phaseglass/ (dev). Not on stable or live: the lead publishes.
- **What is new:**
  - **Chapter 4 "Colours"** (Two Waters, Shared Stone, White Bud, Short Water, Either Or, Two Tunings, Prism): two
    colours of light, rose and blue, whose ripples only add up or cancel inside their own colour. A white light is
    both at once; a white bud wants both together; blue ripples can run closer than rose ones; some lights change
    colour on a tap; in Two Tunings only the rose water beats; Prism mixes all of it with a mirror. Never colour
    alone: rose is round with six petals, blue a diamond with four, white both with eight. Its own look (pearl with
    oil-film colours where the two cross, a faint lattice of the two sets of ripples, trails that turn through the
    colour wheel, a harder colour split), its own passage (the water folds three ways and parts into two families)
    and its own sound (a voice and notes per colour).
  - **The ending**: Finish on the last level plays the journey out without a word — a part per chapter, then all
    chapters in one ring with a shut bud for the one still to come — and ends on a card (chapters, totals, Levels /
    Open Water, Watch again). A tap skips to the card. It can be watched again from the map's last page.
  - **Open Water** (free play), on the title once chapter 1 is finished: no targets; a tray of six one-press tools
    (Lights, Glass, A tap, Water, Fold, Picture); the setup is kept.
  - **Touch feedback**: a short buzz on taking or tapping a light, a target filling, a solve (Android). On an iPhone
    the only road without a permission or a popup is an undocumented Safari tick; it is wired in and switched by the
    same setting, and has never been felt on a real iPhone (see Not checked).
  - What's new entry 2026-12-24 "Colours, an ending and Open Water".
- **Checked:** 90 of 90 unit tests (all 29 levels: valid, unsolved at the start, listed answer works, the bot
  finishes it, idling a whole minute does not; chapter 4 from 12 % of states solved down to 0.17 %; every chapter 4
  answer still counts after a 0.15-unit slip at least half the time; Two Tunings' answer holds 1.3 s of each beat;
  chapters 1-3 in `data/levels.json` are byte for byte R2's — a checksum test now guards that). The R3 browser check
  on a phone-sized view (390 × 844, 3× screen, real touches: 56 checks) and a desktop (1280 × 800: 59 checks), 0
  console errors, no browser popup, every press landed the first time: Two Waters solved by two real drags (the blue
  light first — the rose water did not change), Either Or by one real tap, the other five through the game's own
  play object, the ending watched part by part (four chapters in their own colours, then the ring: four gold buds,
  one shut), its card, Watch again, the skip; Open Water (a real drag, a real tap, a fourth light, a corner of glass
  with 16 lights and images, the fourth water, a colour tap, the fold, a 1080 × 1350 picture, the setup after a
  reload; on the desktop H into the tray and Esc back); the Vibration switch (on: the test browser's vibrate was
  called on grabs, fills and the solve; off: not called). The R2 browser check still passes from a first visit
  (phone 113, desktop 118: chapters 1-3 played through, Save picture downloaded). The strict screen walk (32 screens
  × desktop and a 390 × 664 phone, clean) inside `WALK=1 tools/prepublish-check.sh phaseglass`, which passes;
  game-lint clean; every module connected (19 of 19).
  **Frame times** (this PC's graphics card, phone-sized view, Auto = Medium): the middle frame is 16.7 ms and the
  slowest 1 in 20 is 16.8 ms on every screen measured — the passage, Two Waters' burst, Prism in play, in its burst
  and on Wild, the ending, Open Water folded with 16 lights, chapter 4 on Calm with Reduce motion, and every R2
  screen again: the browser's 60 a second, no slow frames. **GPU work per frame** at phone size
  (`shots/r3/gpu.json`): the heaviest picture is now Open Water at its fullest (two colours, 16 lights and images) —
  0.35 ms on Low (0.33 million pixels), 1.13 ms on Medium (0.74 M), 2.0 ms on High (1.32 M); Prism 0.32 / 1.05 /
  1.94; Rose Window 0.33 / 1.09 / 2.0 (R2 measured 0.3 / 1.0 / 1.9: the two-colour branches cost every level about a
  twentieth more). Mid-burst is the same. A phone's chip is several times slower than this card; Medium should still
  fit 60 a second on a recent iPhone and Auto steps down if not — a sum, not a measurement.
- **Found and fixed on the way:** the ending crashed on its first frame when the frame's clock read a hair before
  the moment Finish was pressed (seen in the phone run; clamped, with a test); on a wide screen the map of chapter 4
  made both its open levels blue (the strand was read from the phone layout).
- **Not checked:** a real iPhone — frame rate and heat with two colours, the thumb, the share sheet, and above all
  **whether the iPhone touch tick does anything**: it rests on an undocumented Safari behaviour that could not be
  tried here, may work only inside a press (so perhaps on taps but not when a bud fills by itself) and may be gone
  in current iOS. Android vibration was checked only as "the browser's vibrate was called", not felt. How chapter 4
  and the ending sound (nothing automated listens). Whether rose and blue read apart for colour-blind eyes (shapes
  back them up; no simulation was run). A real controller in Open Water (keys were checked on the desktop; the
  controller's Y into the tray is the same code path, untested). Firefox and Safari engines. Whether chapter 4 is
  fun or the right difficulty for a person: Prism took the bot about 4,500 small moves against under 100 for the
  other six, so it may be too hard a finale — the hint walks it in three steps.
- **Still broken:** nothing known.
- **Not done:** chapter 5 (not in this round). The real-iPhone pass (needs the owner's phone). The chapter-complete
  card is skipped for the LAST chapter (Finish goes straight to the ending, whose card carries the totals); when
  chapter 5 is built chapter 4 gets its card back by itself.
- **Guessed:** rows G48-G57 in `docs/PLAN.md` §14 (rose and blue with a shape each, white lights and pearl water,
  one tap-verb per light, Two Tunings without a tuning tap, the mood, the ending straight from Finish and showing
  only what was solved, the iPhone tick overruling G9, Open Water's name, tools and limits).
- **Not yet played by a person.**

## Round R2 — hand-back card (2026-12-24)

- **Play:** http://localhost:8401/prototypes/phaseglass/ (dev). Not on stable or live: the lead publishes.
- **What is new:** chapter 3 "Slow Tides" (Out of Tune, Together, Ebb and Flow, Still Point, Three Tides, Tide Glass,
  Slack Water): lights a little out of tune make wide bands that sweep slowly over the water; a tap tunes a light
  (in tune, the water holds still), and where nothing can be tuned you place the lights so every target comes round
  at the same moment, then wait. Its own look (a night sea in crimson, orange and cream with fine sea-green threads;
  trails that breathe), its own passage (the water folds in two and slides out of tune) and its own sound (a drone
  that swells with the water and steadies when the lights match). **Save picture** on the solved card. Open buds are
  gold. The map spreads across a desktop. What's new entry 2026-12-24 "Slow Tides".
- **Checked:** 71 of 71 unit tests (all 22 levels: valid, unsolved at the start, listed answer works, the bot
  finishes it, idling a whole minute does not; chapter 3 from 32 % and 29 % of states solved down to 0.7 %; every
  chapter 3 answer holds 1.3 s of each beat and still counts after a 0.15-unit slip at least half the time; chapters
  1-2 in `data/levels.json` are byte for byte R1's). The browser check on a phone-sized view (390 × 844, 3× screen,
  real touches: 111 checks) and a desktop (1280 × 800: 118 checks), 0 console errors, every press landed the first
  time: all 22 levels solved in the page, Out of Tune by two real taps, Together by a real drag (in both runs the buds opened together while the light was
  still on its way: it was caught on the move; placing and then waiting is shown on the other timing levels and in
  the unit test), the saved
  picture downloaded and read back as a 1080 × 1350 PNG, an open bud's pixels read from the finished picture (red
  over green over blue on every sample). The strict screen walk (24 screens × desktop and a 390 × 664 phone, clean) inside `WALK=1 tools/prepublish-check.sh phaseglass`, which passes;
  game-lint clean; every module connected (17 of 17).
  **Frame times** (this PC's graphics card, phone-sized view, Auto = Medium): the middle frame is 16.7 ms and the
  slowest 1 in 20 is 16.8 ms on every screen measured — title, play, Wild, Calm, both passages, Twelvefold, Rose
  Window's burst, Slack Water in play and in its burst, chapter 3 on Calm with Reduce motion, the map: the browser's
  60 a second, no slow frames. **GPU work per frame** at phone size (`shots/r2/gpu.json`): the heaviest level is
  still Rose Window (12 lights and images) — 0.3 ms on Low (0.33 million pixels), 1.0 ms on Medium (0.74 M), 1.9 ms
  on High (1.32 M), the same mid-burst and the same as R1 (the pitch adds one multiply a light). Chapter 3 is cheaper:
  Slack Water and Tide Glass 0.2 / 0.8 / 1.5 ms — the threads cost no extra trigonometry. A phone's chip is several
  times slower than this card; Medium should still fit 60 a second on a recent iPhone and Auto steps down if not —
  a sum, not a measurement.
- **Not checked:** a real iPhone (frame rate, heat, the thumb, that **Share** opens the share sheet from the picture
  window — the test browser cannot share files, so only the Download road ran: the Share button and the sheet
  itself are untested; so is the long press on the picture that should offer Save to Photos); how chapter 3 sounds (the beating
  drone is checked as numbers: nothing automated listens); a real controller; Firefox and Safari engines; whether
  chapter 3 is fun or the right difficulty for a person (the bot and the slip test prove it can be finished and
  forgives a thumb — not that waiting for a beat feels good).
- **Still broken:** nothing known.
- **Not done:** the real-iPhone pass (needs the owner's phone). Colours as a RULE (two families of light) is not in
  this chapter: by the lead's ruling beats lead, and colour came in as the look only; it is planned as chapter 4.
- **Guessed:** rows G36-G47 in `docs/PLAN.md` §14 (a step of pitch = 7 % and a 10 s beat, tuning on the same tap as
  flipping, a beating level solved by the old rule, the water holding its breath after a solve, the names, the mood,
  the beating drone, the beat staying on with Reduce motion, the picture window with its own Share and Download, the
  picture's size and caption, the wide map, five chapters).
- **Not yet played by a person.**


## Round R1 — hand-back card (2026-12-24)

- **Play:** http://localhost:8401/prototypes/phaseglass/ (dev). Not on stable or live: the lead publishes.
- **What is new:** chapter 2 "Looking Glasses" (Corner, Sixfold, Snowflake, Dark Glass, Hall of Two, Twelvefold, Rose
  Window); a mood and a voicing per chapter with a passage between them; the solve's bloom and kaleidoscope burst;
  Levels as a living map; targets that show how close they are, pips under the level name, a slow-finger drag, a
  kinder tap, a Hint button when stuck and a thread on the hint. What's new entry 2026-12-24.
- **Checked:** 52 of 52 unit tests (every one of the 15 levels: valid, unsolved at the start, listed answer works, the
  bot finishes it, idling does not; chapter 2 grows harder from 30 % of states solved to 0.33 %; every chapter 2 answer
  still counts after a 0.15-unit slip at least half the time). The browser check on a phone-sized view (390 × 844, 3×
  screen, real touches: 70 checks) and a desktop (1280 × 800: 77 checks), 0 console errors. The strict screen walk
  (19 screens × desktop and a 390 × 664 phone, clean). game-lint clean; every module connected (16 of 16).
  **Frame times** (this PC's graphics card, phone-sized view, Auto = Medium): the middle frame is 16.7 ms and the
  slowest 1 in 20 is 16.8 ms on the title, in play, on Wild, on Calm, in the passage, on Twelvefold (12 lights), in the
  solve burst and on the map — the browser's 60 a second, no slow frames. GPU work per frame on Rose Window (12 lights
  and images) at phone size (`shots/r1/gpu.json`): about 0.2 ms on Low (0.33 million pixels), 1.0 ms on Medium
  (0.74 M), 1.8 ms on High (1.32 M), the same in play and mid-burst. R0's finale cost 0.7 ms on Medium, so the
  kaleidoscope costs about a third more; a phone's chip is several times slower than this card, Medium should still fit
  60 a second on a recent iPhone and Auto steps down if not — a sum, not a measurement.
- **Found and fixed on the way:** the first tap after a quick drag (or a swipe on the map) did nothing — the browser
  started a "fling" with nothing to scroll and swallowed the next tap to stop it. R0 has this too (a light flung, then
  a tap on ☰ or on a light to turn it). The water and the map now keep their touches from the browser
  (`js/input.js`, the map's swipe); the browser check counts any press that does not land.
- **Not checked:** a real iPhone (frame rate, heat, the slow-finger drag and the tap under a real thumb, that the
  fling fix holds in Safari, sound starting on the first tap); how either chapter sounds (nothing automated listens: the
  voicings, the flat-until-lit buds and the stir are checked as numbers only); a real controller (a stand-in pad);
  Firefox and Safari engines (Chromium only); whether chapter 2 is fun or the right difficulty for a person (the bot
  and the slip test only prove it can be finished and forgives a thumb).
- **Still broken:** nothing known.
- **Not done:** chapter 3 (the stretch: not started — `docs/PLAN.md` G35); a solve picture to share (in the plan's R1
  line, not in this round's brief); the desktop map is drawn at the phone's proportions (small on a wide screen).
- **Guessed:** rows G19-G35 in `docs/PLAN.md` §14 (the brightness measure, new target spots for three chapter 1
  levels, wedges opening downward, lights stopping at the glass, ripple spacing 2.6, the level names, the two moods,
  colours that stay the chapter's own, the passage once per chapter, the burst, the map a page per chapter, gauges
  without numbers, the fine drag, when the Hint button appears, the two voicings, no chapter 3).
- **Not yet played by a person.**

## Round R0 — hand-back card (2026-12-23)

- **Play:** http://localhost:8401/prototypes/phaseglass/ (dev; not on stable or live yet).
- **Checked:** 32 of 32 unit tests; the browser check on a phone-sized view (390 × 844, 3× screen, real touches: 27 checks) and a desktop (1280 × 800: 36 checks, keys and a stand-in controller included) — level 1 solved by a real drag, progress and settings kept over a reload, sound running after the first taps, 0 console errors; the strict screen walk (14 screens × desktop and a 390 × 664 phone, clean); game-lint clean; every module connected (14 of 14); `tools/go-live.sh --check phaseglass` passes. **Frame times** (this PC's graphics card, phone-sized view, Auto = Medium): the middle frame is 16.7 ms and the slowest 1 in 20 is 16.8 ms on the title, in play, on Wild and on Calm — the browser's 60 a second, no slow frames. GPU work per frame at that size (`shots/r0/gpu.json`): about 0.1 ms on Low (0.33 million pixels), 0.7 ms on Medium (0.74 M), 1.3 ms on High (1.32 M). A phone's chip is several times slower than this card, so Medium should fit 60 a second on a recent iPhone and Auto steps down if it does not — but that is a sum, not a measurement.
- **Not checked:** a real iPhone (frame rate, heat, the feel of the drag under a thumb, sound starting on the first
  tap, the silent switch); how it sounds (nothing automated listens); a real controller (a stand-in pad was used);
  Firefox and Safari engines (Chromium only); whether the levels are fun or the right difficulty for a person (the bot
  only proves they can be finished).
- **Still broken:** nothing known.
- **Still to do:** chapters 2-4 (20 levels) are planned, not built: the Levels screen says so.
- **Guessed:** every choice is a row in `docs/PLAN.md` §14 (the concept, the name, no timers or scores, two levels
  open at once, free hints, Vivid by default, the first-visit card, generated sound only, portrait field on every
  screen, the thresholds, the font, four chapters).
- **Not yet played by a person.**

## History

- **R4 (2026-12-24, Claude helper)** — chapter 5 "Drift" (7 levels: things that move by themselves), its mood, passage, map and voicing; Last Chord; the whole game's ending and "The whole water"; Prism and White Bud made fair to the bot; the colour-blind check of chapter 4 (a frame per colour); chapter 4's chapter card; the lessons pass; four trail settings found behind a comment since R2. The rules and levels of chapters 1-3 and five of chapter 4's seven levels are unchanged (checksums in the tests).
- **R3 (2026-12-24, Claude helper)** — chapter 4 "Colours" (7 levels: two families of light, a white light, white buds, two ripple spacings, lights that change colour, beats in one colour), a shape per colour, its mood (pearl overlaps, a moiré lattice, trails that turn through the colour wheel), passage and voicing; the ending; touch feedback; Open Water. The rules and levels of chapters 1-3 are unchanged (checksum in the tests).
- **R2 (2026-12-24, Claude helper)** — chapter 3 "Slow Tides" (7 levels of beats: pitch, tuning by a tap, timing), its mood (shot silk, breathing trails), passage and voicing (a drone that beats with the water); Save picture; open buds gold; the map laid out wide on a desktop. The rules of chapters 1-2 and their levels are unchanged.
- **R1 (2026-12-24, Claude helper)** — chapter 2 "Looking Glasses" (7 kaleidoscope levels), a mood and a voicing per chapter, the passage between chapters, the solve's bloom and burst, Levels as a living map, the feel pass (fine drag, tap slack, targets as gauges, pips, Hint button and thread). Brightness is now measured against twice the number of lights; lights stay in front of mirrors; three chapter 1 levels got new target spots.
- **R0 (2026-12-23, Claude helper)** — research + brainstorm, plan, the slice above.
