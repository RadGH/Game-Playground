# Phaseglass

**Status:** R0 built 2026-12-23 (Claude helper) — a real playable slice: chapter 1 "First Light", eight levels, every screen, sound, settings, save. **Not published** (the lead publishes) and **not yet played by a person**.
**Play:** http://localhost:8401/prototypes/phaseglass/ on this PC (dev tree; off the PC: http://100.123.222.10:8401/prototypes/phaseglass/). Live at https://games.radgh.com/phaseglass/ once `tools/go-live.sh phaseglass` has run.
**Next:** R1 — chapter 2 "Looking Glasses" (two mirrors make a ring of lights: the kaleidoscope levels), a palette per chapter, and a first pass on feel from a real iPhone (drag speed, how wide the bright bands are, the sound mix).
**Parked:** chapters 3 (Colours) and 4 (Drift), a free-play garden, a daily level, WebGPU, an iPhone vibration trick (unofficial and going away) — all in `docs/PLAN.md` §12.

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
| Rules | `js/rules/field.js` | Pure. Brightness at a point = the summed arrows of every light and mirror image. The shader computes the same sum, so what is drawn is what is measured. |
| Levels | `data/levels.json`, `js/rules/levels.js` | Made by `tools/make-levels.mjs` from recipes (lights, one answer, how many buds and hollows, a seed); it places targets where the answer's water is clearly bright or still and picks the set inside a difficulty band. Two levels are always open. |
| The bot | `tools/solver.mjs` | Solves a level with small moves from its start (tests), and measures how hard a level is: the share of all legal states that count as solved. |
| One level in play | `js/play.js` | No DOM: the page, the node tests and the browser check all drive this. Targets fill over 0.6 s, so a fringe sweeping past does not count. |
| Picture | `js/render/view.js`, `shaders.js` | three.js r186: one full-screen field pass (waves + every piece drawn from distance shapes) → trails (last frame, zoomed and turned) → bloom → lens (colour split, vignette, grain). Low / Medium / High; Auto steps down by itself. |
| Sound | `js/audio/score.js` (pure), `engine.js` | Tone.js. Buds hold notes of one chord and follow the brightness at them; a restless hollow grates; the drone opens toward the solve; plucks on touch; the chord rolls on a solve. Starts on the first tap. |
| Controls | `js/input.js` | Touch / mouse: drag a light (or drag anywhere: the picked light moves by as much), tap to turn it. Keys: arrows / W A S D, Space, Tab, R, H, Esc. Controller: stick, A, LB / RB, X, Y, Start; menus through the UI Kit. |
| Screens | `js/ui/screens.js`, `menu.js`, `css/phaseglass.css` | First-visit card (Calm / Full visuals), title, levels, play HUD + solved card, chapter complete; ☰ menu and Settings on UI Kit windows. |
| Save | `js/save.js` | localStorage (`playground:phaseglass:v1:save`): solved levels (best moves, time), last level, settings. |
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

- `node --test "prototypes/phaseglass/tests/*.test.mjs"` — 32: the wave rules (known bright and still spots, flip, a
  mirror = a second light, soft mirrors, the hold time, where lights may be), every level (valid, unsolved at the
  start, the listed answer works, the bot finishes it, idling does not), difficulty grows, two levels open, the play
  object from start to solved, the hint walks every level to solved, the sound mapping, the save round trip, every
  tuning knob is read. In `npm run test:unit`.
- `node prototypes/phaseglass/tests/r0-look.mjs` — a real browser, phone (390 × 844, real touches) then desktop
  (1280 × 800): first visit → title → levels → **level 1 solved by a real drag** → Next → reload keeps progress →
  menu, hint, settings (three strengths, reduce motion), What's new, Credits, keys, a stand-in controller, later levels
  solve in the page, chapter card; frame times; 0 console errors. Pictures and `report.json` in `shots/r0/`.
- `node tools/walk-screens.mjs phaseglass` — the strict walk, 14 screens on a desktop and a 390 × 664 phone.
- `node prototypes/phaseglass/tests/r0-gpu.mjs` — GPU cost per quality and strength (`shots/r0/gpu.json`).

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

- **R0 (2026-12-23, Claude helper)** — research + brainstorm, plan, the slice above.
