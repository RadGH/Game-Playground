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
- Brightness at a point = |Σ ± e^(i·2π·d/λ)|² / 2n, over the n lights and mirror images of that colour, d = distance,
  minus sign for a flipped light. 0 = still, 1 = the arrows mostly agree. For two lights that is the brightest possible
  (as in R0); a ring of 6 or 12 images can pass 1 where they all agree. (R1: measured against n², a kaleidoscope was
  nearly all dark and no bud could open — G19.)
- A bud is content at ≥ 0.72 of its colour. A hollow is content at ≤ 0.12 in every colour.
- A mirror = one more light at the mirrored spot (two mirrors: images of images, 16 sources at most). Two mirrors that
  meet at 90°, 60°, 45° or 30° close into a ring of 4, 6, 8 or 12 lights: the picture is the same in every wedge, so the
  whole screen is a kaleidoscope. Dark glass (`soft`) turns its image inside out: the water along it is still. Two
  facing mirrors go on for ever; the level says how many times images are mirrored again (`mirrorDepth`).
- A free light stays 0.32 units in front of every mirror (R1; in R0 it could slip behind the glass).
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
| 6 | Three Voices | three lights, flip used for real | fixed + free + free that flips | 2 / 1 | 1.3 % |
| 7 | Looking Glass | a mirror is a second light | free + mirror | 2 / 1 | 4.5 % |
| 8 | First Chord | everything so far | free that flips + rail + mirror | 2 / 1 | 0.6 % |

**Chapter 2 — Looking Glasses** (R1, built 2026-12-24; kaleidoscope, λ = 2.6). The wedge opens down the screen from a
point above the middle: you play in the thumb's half and the mandala grows over the rest.

| # | Name | New idea | Lights (+ images) | Buds / hollows | Share solved |
|---|---|---|---|---|---|
| 1 | Corner | two mirrors at 90°: four lights | free (4) | 2 / 0 | 30 % |
| 2 | Sixfold | 60°: a ring of six | free (6) | 2 / 1 | 4.2 % |
| 3 | Snowflake | the twist: only a slide | rail + fixed (12) | 2 / 1 | 5.5 % |
| 4 | Dark Glass | a mirror that turns its image inside out | free (4), one dark mirror | 2 / 1 | 4.0 % |
| 5 | Hall of Two | facing mirrors: a row of lights | free + fixed (14) | 2 / 1 | 2.3 % |
| 6 | Twelvefold | 30°: a ring of twelve in a narrow wedge | free (12) | 2 / 1 | 2.5 % |
| 7 | Rose Window | finale: wedge + turn + rail | free that flips + rail (12) | 3 / 1 | 0.33 % |

The level tool finds these answers itself (`find`): random answers, targets placed in each one's field, and only sets
where at least half of the 0.15-unit slips round the answer still solve it (`tol`) are kept.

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
- **Solve** (R1): a bloom that starts at the buds and runs outward (a soft front: the colours lean warm behind it,
  rings run out from every bud), while the trails fold into a kaleidoscope round the buds — the level's own number of
  wedges, 6 where it has no mirrors — and echo outward, then settle into a slow turning mandala for as long as the
  player stays. The buds themselves stay whole. Each echo is dimmer than the frame it echoes, so it never piles up to
  white (lessons rule 75). Calm has no trails, so no fold; Reduce motion also drops the rings. Nothing flashes.
- **A mood per chapter** (R1, `js/render/moods.js`): a four-colour ramp from still to bright water, a dark, a shader
  flavour, the way trails turn, and the screens' own accent colours. First Light is open water at dusk (azure, violet,
  rose, gold; liquid). Looking Glasses is the inside of cut glass (bottle green, emerald, ice, rose; the ripples step
  instead of rolling, with a bright edge on every step; every mirror line of the ring drawn faintly as spokes; trails
  turn the other way). The colours lean back and forth a little but stay the chapter's own; Wild lets them run right
  round. Moving between moods is eased over about a second.
- **Passage** (R1): the first time into a later chapter the wandering water folds into a ring of wedges while the
  colours and the sound move over; after a moment a card rises (Chapter 2 · Looking Glasses · Enter). A tap brings the
  card at once. With Reduce motion the water does not fold; the colours still change.
- **Targets are their own gauges** (R1): a bud's flower grows with the light and its petal tips touch its ring exactly
  when it is bright enough (then it turns gold); a hollow has a restless red ring that shrinks onto the hollow's own
  ring as the water stills. Under the level's name one small mark per target fills the same way.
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
- **R1 — a voicing per chapter** (`VOICINGS`): First Light is D with soft triangle voices, one long echo, and a solve
  that rolls upward. Looking Glasses is E with a raised fourth in the stray plucks, bell-like sine voices with a
  twelfth above, short repeating echoes, every stray pluck answered by its mirror image in the scale, and a solve
  that rings up and back down (a palindrome). The drone, the chord and the echo glide over during the passage.
- **R1 — more of it answers the hand**: a bud sits up to 34 cents flat in dark water and slides into tune as the light
  arrives (a near miss is audible); a breath of filtered noise follows the speed of the light being moved.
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
  R1: a slow finger moves the light by half as much (fine control for the last few pixels; touch only), a tap may slip
  12 px, and Q / E or LB / RB (or a swipe) turn the map's pages.
- R1: a **Hint** button comes into the bottom corner once a level has taken 50 s with no hint; the hint draws a dotted
  thread from the light to its gold ring.
- Menus: the UI Kit's controller navigation everywhere.
- Hints under the field follow the device in use; nothing about keys on a phone.

## 10. Screens

1. **First visit**: one card — bright moving patterns, pick Calm or Full visuals (changeable in Settings).
2. **Title**: the live field behind the name; Play (continues), Levels, Settings, What's new, Credits; the
   photosensitivity line.
3. **Levels** (R1: a living map): one chapter a page. Every level is a bud standing in the live water — open wide and
   gold when solved, half open and breathing when it can be played, shut when locked — and the water itself is made by
   the solved and open levels as lights, in the chapter's colours. Chapter 1 is a winding path, chapter 2 a rose
   window with the finale in the middle. A thread joins them. Swipe, the arrows or the dots turn the page (the old
   page's water sinks, the new one's rises); the last page lists the chapters still to come. Nothing scrolls.
3b. **Passage** (R1): see §6.
4. **Play**: ☰ top left, level name centre, ↺ top right; the hint line at the bottom; nothing else.
5. **Solved**: the bloom, the level's name, Next (and Levels).
6. **Chapter complete**: after level 8, a card with what was learnt and what comes later.
7. **☰ menu**: Resume, Show a hint, Start over, Levels, Settings, What's new, Credits, Report a bug, Send a lag report, Title.
8. **Settings**: Sound, Visuals (Calm / Vivid / Wild), Reduce motion, Picture quality, Frame rate, Vibration (where the
   device has it), Clear progress.

## 11. Save

`localStorage`, key `playground:phaseglass:v1:save` through `shared/store.js`:
`{ v: 1, solved: { <level id>: { at, moves, seconds } }, last: <level id>, seen: { <chapter id>: true }, settings: { sound, visuals, motion, quality, fps, buzz }, warned: true }`.
Every field round-trips (test). Unknown level ids are kept (a later build may know them). No cloud save (O7).

## 12. Rounds

| Round | What | State |
|---|---|---|
| **R0** | The slice: rules + bot + level tool, chapter 1 (8 levels), the look (field, trails, bloom, lens), generated sound, all screens, settings, save, touch / mouse / keys / controller, tests, phone + desktop browser check | **built 2026-12-23** |
| **R1** | Chapter 2 — Looking Glasses (7 levels: wedges of 90°, 60° and 30°, dark glass, facing mirrors); a mood per chapter and the passage between; the solve's bloom and kaleidoscope burst; Levels as a living map; a voicing per chapter; the feel pass on a phone-sized view (fine drag, tap slack, targets as gauges, pips, Hint button + thread) | **built 2026-12-24** |
| R1b | Left from R1: a real-iPhone pass (frame rate, heat, thumb feel, how it sounds); a solve picture to share | next |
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
| G19 | (R1) Brightness is measured against twice the number of lights and images, not the brightest possible | With 6-12 mirror images the old measure left under 0.3 % of the water bright: no bud could open and the picture was dark. Two-light levels read exactly as before |
| G20 | (R1) Three Voices, Looking Glass and First Chord have new target spots | G19 changes levels with 3-4 sources; G22 changes mirror levels. Saves hold level ids only, so nobody loses progress |
| G21 | (R1) Chapter 2's wedges open DOWN the screen from a point above the middle | The play area is the thumb's half of an iPhone; the mandala fills the rest |
| G22 | (R1) A free light stops 0.32 units in front of a mirror | On the glass a light and its image are one light: the count (and the brightness) would jump |
| G23 | (R1) Chapter 2 uses ripple spacing 2.6 (chapter 1: 2) | Bright spots in a ring of images are small; wider ripples give a thumb about 20 px |
| G24 | (R1) "Soft Glass" became **Dark Glass**; the levels are Corner, Sixfold, Snowflake, Dark Glass, Hall of Two, Twelvefold, Rose Window | "Soft mirror" is a rule-book word; dark glass is what you see |
| G25 | (R1) Snowflake is a rail light plus a fixed light (12 sources), Hall of Two a free light plus a fixed one | A lone rail light in a wedge was a one-line search; the second light gives the picture its snowflake |
| G26 | (R1) Moods: First Light = dusk water (azure → violet → rose → gold, liquid); Looking Glasses = cut glass (bottle green → emerald → ice → rose, stepped ripples with bright edges, spokes) | A new chapter should feel like a new place, not a new tint |
| G27 | (R1) Colours stay the chapter's own on Calm and Vivid (they lean back and forth); only Wild cycles right round | In R0 the hue drifted through everything in 80 s, so no chapter could have a colour of its own |
| G28 | (R1) The passage plays once per chapter, only for chapters after the first, and a tap brings its card at once | A moment, not a toll; the first chapter starts straight from the title |
| G29 | (R1) The solve burst folds the trails round the buds into the level's own number of wedges (6 without mirrors) and settles into a slow mandala; none of it on Calm | The brief asks for a bloom-out or kaleidoscope burst; Calm promises no trails |
| G30 | (R1) Levels is a map with one chapter a page (path for chapter 1, rose window for chapter 2); the little level pictures moved to the chapter-complete card only | A living map on a phone has room for eight buds a page; a page per chapter lets each wear its own colours |
| G31 | (R1) Targets show how close they are by their own shape (petals reach the ring; a red ring shrinks onto the hollow), plus a row of small marks under the level name — no numbers | "Players should SEE how close each target is"; numbers would break the wordless look |
| G32 | (R1) A slow finger moves the light half as far (touch only); a tap may slip 12 px | Chapter 2's bright spots need finer placing than 1 : 1; all in the tuning panel |
| G33 | (R1) The Hint button appears only after 50 s on a level (the menu, H and Y always have it); the hint draws a thread from the light | Offered when wanted, not a temptation on every level |
| G34 | (R1) Sound: a voicing per chapter (D triangle voices → E glassy sine voices with mirrored plucks and a palindrome solve); buds sit flat until lit; a stir of noise follows the hand | "Richer reactive audio per chapter"; a near miss should be heard as well as seen |
| G35 | (R1) Chapter 3 was NOT started | The stretch was allowed only once 1-4 were solid; the time went on checking them. Note the lead's brief calls chapter 3 "moiré / beats" while §5 plans "Colours" with beats as its Shimmer level: the owner or lead should pick which leads |
