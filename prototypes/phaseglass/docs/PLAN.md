# Phaseglass — plan

Read `BRAINSTORM.md` first for the research and why this concept won.

## 0. The owner's brief and rulings

Owner, 2026-12-23: "For the new game give me something more abstract. More of an experience, with visual effects and
puzzles. Do research and planning with a brainstorm session to unlock new ideas. I'll leave the creative process to
you. It would probably be good to experiment with using some online tools rather than starting from scratch but i'll
let you decide the rest. It should be mobile iphone first. Single player. Crazy / trippy visuals ideal."

| # | Ruling | Where it shows |
|---|---|---|
| O1 | Abstract; an experience more than a score chase | No characters, story, timers, scores or fail states. The play field is the artwork. |
| O2 | Visual effects and puzzles | Wave interference drawn full screen; levels with rules a bot can prove solvable. |
| O3 | Research + brainstorm first | `docs/BRAINSTORM.md`. |
| O4 | Creative process is Claude's | Every choice made for the owner is a row in §14. |
| O5 | Try online tools instead of starting from scratch | three.js (renderer, pass chain, bloom) and Tone.js (all sound); the playground's UI Kit and shared helpers. |
| O6 | iPhone first | Portrait field, one thumb, 60 frames a second target, phone checks at 390 × 844 and 390 × 664. |
| O7 | Single player | No accounts, rooms, servers. |
| O8 | Crazy / trippy visuals ideal | Three strengths of effects (Calm, Vivid, Wild); Vivid by default. |

Standing rules that apply (game-standards, lessons): phone-first, ☰ menu with Report a bug and Send a lag report,
What's new, Credits, controller support, no browser popups or tooltips, designed screens, plain words, tuning panel,
strict screen walk, README status block. **Skipped because they do not fit a single-player abstract game:** accounts
and QR sign-in, cloud saves and the save-conflict kit, rooms / join / spectate, bots, seasons, ratings, insights log,
the shared `sfx/` sound library (all sound here is generated, O5 / the brief), characters and 3D previews, combat and
spell rules (§13-15 of the standards), the genre sheets (no sheet covers abstract puzzle experiences).

## 1. The game in one paragraph

Lights sit in dark water and send out rings. Where rings from two lights arrive together the water is bright; where a
crest meets a trough it is still. **Buds** open in bright water. **Hollows** want still water. Drag the lights (and
later flip them, slide them on rails, face them to mirrors, colour them) until every bud is open and every hollow is
calm at the same time. Each bud is a note: the solved picture is a chord.

## 2. Core loop

1. A level opens: the field is already moving. One short line appears only when the level brings a new idea.
2. Drag a light. The whole picture and the sound change under the thumb.
3. A content target fills over 0.6 s (so a fringe sweeping past does not count); when all are full the level blooms.
4. The player may stay in the bloom; **Next** waits for a tap.
5. No fail state. ☰ → Show a hint draws where one light goes. Two levels are always open, so one can be skipped.

## 3. Rules (one copy: `js/rules/field.js`)

- Field: 9 × 16 units, origin in the middle, y down. One wavelength per colour (2 units in chapter 1).
- Brightness at a point = |Σ ± e^(i·2π·d/λ)|² / n², over the n lights and mirror images of that colour, d = distance,
  minus sign for a flipped light. 0 = still, 1 = brightest possible.
- A bud is content at ≥ 0.72 of its colour. A hollow is content at ≤ 0.12 in every colour.
- A mirror = one more light at the mirrored spot (two mirrors: images of images, 16 sources at most).
- A light is fixed, free (anywhere in the field), on a rail, or (later) on a ring; some can be flipped by a tap.
- Numbers (0.72, 0.12, 0.6 s, speeds) live in `data/tuning.json`.

## 4. Puzzle grammar: how difficulty grows

Hardness is measured, not guessed: **solve share** = the share of all legal states that count as solved
(`tools/make-levels.mjs`), and a bot (`tools/solver.mjs`) must finish every level from its start with small moves.

| Lever | Easier → harder |
|---|---|
| Targets | 1 bud → buds + hollows → 5-6 mixed |
| Lights | 2 → 3 → mirror images (4-12) |
| Freedom | free drag → rail → ring → fixed with only a flip |
| Wavelength | long (wide fringes, 2 units) → short (1.2) |
| Pieces | flip → mirror → two mirrors → soft mirror (flips the image) → colours → white buds → moving lights |
| Share solved | 34 % (level 1) → about 0.5 % (chapter finale) → 0.1 % (late chapters) |

One new idea per level at most; the level after a new idea uses it for real; each chapter ends on a "chord" level
that mixes the chapter's ideas.

## 5. Levels: 4 chapters, 28 levels

**Chapter 1 — First Light** (R0, built; one colour, λ = 2)

| # | Name | New idea | Lights | Buds / hollows | Share solved |
|---|---|---|---|---|---|
| 1 | Two Stones | drag a light | fixed + free | 1 / 0 | 34 % |
| 2 | Crossing | two buds at once | fixed + free | 2 / 0 | 13 % |
| 3 | Quiet Water | hollows want still water | fixed + free | 1 / 1 | 7 % |
| 4 | The Rail | a light that only slides | fixed + rail | 2 / 1 | 6 % |
| 5 | Turnabout | tap to flip (one tap solves it: a teaching level) | fixed + fixed that flips | 2 / 1 | 50 % |
| 6 | Three Voices | three lights, flip used for real | fixed + free + free that flips | 2 / 1 | 0.8 % |
| 7 | Looking Glass | a mirror is a second light | free + mirror | 2 / 1 | 4.5 % |
| 8 | First Chord | everything so far | free that flips + rail + mirror | 2 / 1 | 0.5 % |

**Chapter 2 — Looking Glasses** (R1; kaleidoscope) — 7 levels: Corner (two mirrors at 90°: four lights), Sixfold
(60°: a ring of six), Snowflake (rail light in a 60° wedge), Soft Glass (a mirror that flips its image), Hall of Two
(parallel mirrors: a row of lights), Twelvefold (30°), Rose Window (finale: wedge + flip + rail).

**Chapter 3 — Colours** (R2) — 7 levels: Red and Blue (two families that ignore each other), Shared Stone (one light
carries both colours), White Bud (wants every colour), Short Water (a shorter wavelength), Shimmer (two close
wavelengths beat into slow wide fringes), Dial (turn a light to change its colour), Prism (finale).

**Chapter 4 — Drift** (R3) — 6 levels: Orbit (a light circles by itself; place the other so the buds stay lit all the
way round), Pendulum, Two Clocks, Tide (the wavelength breathes), Carousel (ring lights you turn), Last Chord (finale).

## 6. The look

- **The field is the picture.** One fragment shader sums the waves per pixel (the same sum as the rules), then colours
  them: travelling ripples on top of the steady fringes, a cosine palette indexed by brightness and phase that drifts
  slowly, thin contour lines on the fringes (the "glass" look), deep indigo for still water.
- **Pieces are drawn in the same shader** from distance shapes: lights (a core, a soft halo, a ring when it can move,
  a split core when flipped), buds (a rosette that opens as it fills), hollows (a thin ring that steadies), rails,
  mirrors (a bright line; the far side is the mirror image because the sum is symmetric), touch ripples, the hint ring.
- **Trails**: each frame is blended over a slightly zoomed and turned copy of the last one (frame feedback): the
  tunnel / smear that makes it trippy. Strength by setting; off with reduced motion.
- **Bloom** (three.js `UnrealBloomPass`, half size) on High and Medium, threshold above the field's mid tones so it
  glows without washing out (lessons rule 75).
- **Lens pass**: slight colour split toward the edges, vignette, fine grain.
- **Solve**: a slow bloom over about 2.5 s (the palette swings warm, rings run out from every bud, trails deepen);
  nothing flashes.
- **Effects strength**: Calm (no trails, slow ripples, soft palette, no colour split), Vivid (default), Wild (strong
  trails, palette cycling, contour bands, kaleidoscope swirl on solve).
- **Safety**: no strobing at any strength — full-screen brightness never jumps (changes ease over ≥ 0.4 s, ripple speed
  keeps the flicker of any pixel under 3 a second); `prefers-reduced-motion` starts the game on Calm with motion
  reduced (ripples nearly frozen, no trails, no zoom); a note and a choice on first visit; Settings can change it any time.
- **UI**: thin geometric type (Outfit), frosted dark panels, one set of thin-line SVG icons drawn for this game.

## 7. Audio (Tone.js, started on the first tap)

- A low drone per colour; it opens (a filter) as more targets are content.
- Each bud holds a note of a pentatonic chord (D); its loudness follows the brightness at the bud, so the chord
  swells and fades as you drag. A full bud adds a soft octave shimmer.
- Each hollow that is not calm adds a rough, slightly out-of-tune low tone; it fades as the water stills.
- Touch: a soft pluck on grab, pitch by where the light is; a two-note turn on flip; a bell when a target fills.
- Solved: the chord rolls upward through a long reverb.
- Now and then (a slow random loop) single plucks from the scale, more often as the level nears solved.
- Pure mapping in `js/audio/score.js` (tested); the engine in `js/audio/engine.js`. Volume setting Off / Soft / Full.
- iPhone: start in the tap handler, `navigator.audioSession.type = 'playback'` where it exists (so the silent switch
  does not mute it), resume on the next tap after an interruption, quiet when the page is hidden.

## 8. Frame budget on a phone

Target: 60 frames a second on an iPhone 12 or newer (16.6 ms; aim ≤ 8 ms of GPU work at High).

| Setting | Pixel ratio (cap) | Field pass | Trails | Bloom | Lens |
|---|---|---|---|---|---|
| High | 2 | full | yes | yes, half size | yes |
| Medium | 1.5 | full | yes | yes, half size | yes |
| Low | 1 | full | no | no | vignette only |

- Field pass: ≤ 16 sources × (length + cos + sin) per pixel, plus ≤ 8 targets and a few lines: about 150 ALU per pixel.
  At 780 × 1688 (2×) that is 1.3 M pixels: well inside an A14.
- **Auto** (default) starts on Medium on a phone and High on a desktop, then steps down when the middle frame of the last
  3 s is over 22 ms, and says so with a toast. It never steps up by itself in a session (no flapping).
- Frame-rate limit: 60 (default) or 30. A menu over the game drops it to 30.
- One shader program for the field (uniform arrays sized once); nothing compiles mid-game (lessons rule 29).
- The lag recorder (`shared/lagmeter.js`) runs always; ☰ → Send a lag report.

## 9. Controls

| | Move | Flip | Pick another light | Menu | Restart | Next |
|---|---|---|---|---|---|---|
| Touch | drag a light, or drag anywhere to move the picked light | tap the light | tap it | ☰ | ↺ button | Next button |
| Mouse | same, with the pointer | click | click | ☰ / Esc | ↺ / R | Next / Enter |
| Keys | arrows or W A S D (Shift = fine) | Space | Tab, Q / E | Esc | R | Enter |
| Controller | left stick (right stick = fine) | A | LB / RB, d-pad | Start | X | A |

- Dragging is relative (the light moves by as much as the finger does), so the thumb never has to cover the light.
- Menus: the UI Kit's controller navigation everywhere.
- Hints under the field follow the device in use; nothing about keys on a phone.

## 10. Screens

1. **First visit**: one card — bright moving patterns, pick Calm or Full visuals (changeable in Settings).
2. **Title**: the live field behind the name; Play (continues), Levels, Settings, What's new, Credits; the
   photosensitivity line.
3. **Levels**: chapter 1 as a constellation of eight nodes (solved / open / locked), the three later chapters as
   quiet "later" cards.
4. **Play**: ☰ top left, level name centre, ↺ top right; the hint line at the bottom; nothing else.
5. **Solved**: the bloom, the level's name, Next (and Levels).
6. **Chapter complete**: after level 8, a card with what was learnt and what comes later.
7. **☰ menu**: Resume, Show a hint, Start over, Levels, Settings, What's new, Credits, Report a bug, Send a lag report, Title.
8. **Settings**: Sound, Visuals (Calm / Vivid / Wild), Reduce motion, Picture quality, Frame rate, Vibration (where the
   device has it), Clear progress.

## 11. Save

`localStorage`, key `playground:phaseglass:v1:save` through `shared/store.js`:
`{ v: 1, solved: { <level id>: { at, moves, seconds } }, last: <level id>, settings: { sound, visuals, motion, quality, fps, buzz }, warned: true }`.
Every field round-trips (test). Unknown level ids are kept (a later build may know them). No cloud save (O7).

## 12. Rounds

| Round | What | State |
|---|---|---|
| **R0** | The slice: rules + bot + level tool, chapter 1 (8 levels), the look (field, trails, bloom, lens), generated sound, all screens, settings, save, touch / mouse / keys / controller, tests, phone + desktop browser check | **built 2026-12-23** |
| R1 | Chapter 2 — Looking Glasses (two mirrors, soft mirrors, wedges); a per-chapter palette; solve replay picture to share; first real-iPhone pass on feel (drag speed, thresholds) | next |
| R2 | Chapter 3 — Colours (two families, white buds, the colour dial, shimmer levels); colour-blind safe palettes + shapes per colour | |
| R3 | Chapter 4 — Drift (moving lights, breathing wavelength, ring lights) | |
| R4 | A free-play garden (place anything, save a picture), a daily level from a seed, WebGPU look-again, installable page | |

## 13. Tests

- `node --test prototypes/phaseglass/tests/*.test.mjs` — rules (two-light fringes at known spots, flip swaps bright
  and still, a mirror equals a second light, hollows check every colour, charges need the hold time), every level
  (valid data, unsolved at the start, the listed answer solves it, the bot finishes it from the start, share solved
  falls within the chapter's band), open-level rule, save round-trip, the sound mapping, the tuning knobs are read.
- `node prototypes/phaseglass/tests/r0-look.mjs` — a real browser at 390 × 844 (touch) and 1280 × 800 (mouse): first
  visit card, title, levels, level 1 solved by real drags, the solved card, menu, settings; 0 console errors; frame
  times; pictures in `shots/r0/`.
- `tests/walk.mjs` for `tools/walk-screens.mjs` (strict).

## 14. Guessed (choices made for the owner — overrule any in one line)

| # | Choice | Why |
|---|---|---|
| G1 | The concept: wave interference with lights, buds and hollows | Best total in the brainstorm: the picture is the rule, trippy for free, cheap on a phone |
| G2 | The name **Phaseglass** | Invented, no clash found |
| G3 | No timers, scores, stars or move limits | An experience, not a score chase (O1) |
| G4 | Two levels open at once (one skip) | Nobody stuck on one puzzle |
| G5 | The hint shows one light's place at a time, free, no cooldown | Stuck players leave; no shame in it |
| G6 | Vivid is the default strength; Calm when the device asks for reduced motion | Trippy asked for (O8), safety first where the device says so |
| G7 | A first-visit card about bright patterns with a Calm / Full choice | The brief asks for a photosensitivity note; a choice is better than small print |
| G8 | Sound is all generated (Tone.js), no recordings, not the shared sound library | The brief asks for generative audio that reacts to play |
| G9 | No iPhone vibration trick | Unofficial and being removed (research §1.2) |
| G10 | Portrait field on every screen; on a wide screen the field is a centred column and the waves fill the rest | iPhone first; one layout to design levels for |
| G11 | Chapter names and level names (First Light, Two Stones, …) | Plain, calm words |
| G12 | Thresholds: bud ≥ 72 %, hollow ≤ 12 %, hold 0.6 s, wavelength 2 units | Bright band ≈ 15 px either way for a thumb on a phone; all in the tuning panel |
| G13 | Font Outfit (Google Fonts, OFL) | Thin geometric letters suit the look; already used in the playground |
| G14 | Four chapters, 28 levels in all; R0 ships chapter 1 | The brief asks for 20-30 planned and one full chapter built |
| G15 | Later chapters are shown on the Levels screen as "later" cards | Says where the game is going without a dead button |
| G16 | Tone.js is the one new library; LYGIA, tweakpane, `postprocessing` and a physics library were looked at and left out | Licence (LYGIA) or already covered by what the playground has |
| G17 | Picture quality Auto steps down by itself and never back up in a session | Heat on phones; no flapping |
| G18 | No "skip level" button beyond G4, no level editor in R0 | Scope of the slice |
