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
later flip them, slide them on rails, face them to mirrors, tune them, colour them) until every bud is open and every
hollow is calm at the same time. From chapter 3 the lights may be a little out of tune: then the water sweeps in time,
and "at the same time" becomes a moment to find or to wait for. In the last chapter things move by themselves: a
light circles, a bud drifts, the ripples breathe. Each bud is a note: the solved picture is a chord.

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
- **Pitch (R2, chapter 3).** A light may be whole steps out of tune (`pitch`, −2 … 2). Each step draws its ripples 7 %
  closer and lets its arrow drift one whole turn every 10 s (`beat` 0.1 turns a second), so the sum above gains a term
  that changes in time: e^(i·(2π·d·(1 + 0.07·p)/λ − 2π·beat·p·t)). Lights of one pitch hold still against each other;
  lights of different pitch make wide fringes that sweep slowly across the water (beats), and the brightness at any
  spot swells and fades once a beat. A mirror image keeps its light's pitch. Some lights can be **tuned**: a tap steps
  the pitch through a short list (a light either flips or tunes, never both).
- With beats a target is content only for part of each beat (a bud between two detuned lights: 35 % of it; a hollow:
  22 %). The rule for solving does not change — every target full at once, 0.6 s to fill — so a beating level is
  solved by tuning the beat away, by catching the moment, or by placing the lights where every target comes round
  together and waiting. After a solve the level's clock eases to a stop: the water holds its breath.
- **Colours (R3, chapter 4).** A level may have two families of light, rose and blue (`tones`, a ripple spacing
  each). The sum above is taken inside each family only: rose ripples never add to or cancel blue ones. A light is
  rose, blue or white (both: one light in each family); some change colour on a tap (`hues`; a light flips, tunes or
  changes colour, never two of them). A bud wants its own colour; a **white bud** wants both at once (it reads the
  dimmer of the two); a hollow wants every colour still (it reads the brighter). Beats happen only between lights
  of one colour. Never colour alone: rose pieces are round (six petals), blue ones diamonds (four petals), white
  both (eight petals, a doubled ring).
- **Drift (R4, chapter 5).** A light or a target may move by itself (`drift`): round a circle (`orbit`: radius,
  seconds a round, which way) or to and fro on a line (`sway`: slow at the ends, like a pendulum). The spot it is
  listed at is the MIDDLE of its path — that is what a drag moves, for a light that can be moved — and where it is
  depends on the level's clock. A level's ripple spacing may also breathe (`breath`: by a share, in so many
  seconds). Everything is in whole seconds, so a level is back where it began after a known time (`periodOf`: 12 s at
  most in the levels built). The rule for solving does not change: every target full at once, 0.6 s to fill — so a
  drifting level is solved by shaping the moving water and letting it come round, never by a timer. A light that
  drifts keeps its whole path on the field and in front of the glass. Once solved the clock stops: nothing drifts on.
- Numbers (0.72, 0.12, 0.6 s, the beat, speeds) live in `data/tuning.json`.

## 4. Puzzle grammar: how difficulty grows

Hardness is measured, not guessed: **solve share** = the share of all legal states that count as solved
(`tools/make-levels.mjs`), and a bot (`tools/solver.mjs`) must finish every level from its start with small moves.
Where the water beats, a state counts as solved when every target is content together for a second somewhere in the
beat (`shortfallOver`): the player would only have to wait.

| Lever | Easier → harder |
|---|---|
| Targets | 1 bud → buds + hollows → 5-6 mixed |
| Lights | 2 → 3 → mirror images (4-12) |
| Freedom | free drag → rail → ring → fixed with only a flip |
| Wavelength | long (wide fringes, 2 units) → short (1.2) |
| Pieces | flip → mirror → two mirrors → soft mirror (flips the image) → pitch (tune it away, or time it) → colours → white buds → moving lights |
| Time | still water → water that beats: only a tap stills it → nothing stills it, the targets must come round together → both, with a rail and a mirror |
| Share solved | 34 % (level 1) → about 0.5 % (chapter finale) |
| Dead ends (R4) | Share solved says how RARE an answer is, not how the water leads to it. The bot is a hill climber (it keeps only moves that do not make things worse, like a player following the gauges): a level made with `bot` must be finished by it from 12 different seeds, the middle run within a set number of small moves, the slowest within five times that. `node tools/bot-steps.mjs` lists every level. |

One new idea per level at most; the level after a new idea uses it for real; each chapter ends on a "chord" level
that mixes the chapter's ideas.

## 5. Levels: 5 chapters, 36 levels (all built)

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

**Chapter 3 — Slow Tides** (R2, built 2026-12-24; beats, λ = 2.4, one beat = 10 s a step). The lead's ruling on G35:
chapter 3 is led by beats — two lights of slightly different pitch make slow, wide, moving fringes; the water visibly
pulses, and solutions are about timing or matching pitch, not only place.

| # | Name | New idea | Lights | Buds / hollows | Share solved | The answer |
|---|---|---|---|---|---|---|
| 1 | Out of Tune | tap a light to tune it; in tune, the water holds still (two taps solve it: a teaching level) | fixed + fixed that tunes (3 pitches) | 2 / 1 | 32 % | a pitch |
| 2 | Together | two lights that can never match: find where both buds open at the same moment, then wait | fixed + free a step sharp | 2 / 0 | 29 % | a moment |
| 3 | Ebb and Flow | a bud at the crest while a hollow lies in the trough | fixed a step sharp + free | 2 / 1 | 5.8 % | a moment |
| 4 | Still Point | tune it AND place it | fixed + free that tunes | 2 / 1 | 3.7 % | a pitch and a place |
| 5 | Three Tides | three lights, one of them out of tune: part of the water holds, part sweeps | fixed + fixed sharp + free | 2 / 1 | 2.8 % | a moment |
| 6 | Tide Glass | a mirror (chapter 2 comes back): a flat light, its image, and an in-tune light | fixed + free a step flat + mirror (4) | 2 / 1 | 2.4 % | a moment |
| 7 | Slack Water | finale: a light that tunes, a rail, a sharp fixed light | fixed sharp + free that tunes + rail | 3 / 1 | 0.7 % | a pitch, two places and a moment |

Share solved here = the share of all legal states that solve themselves if left for one beat. Every answer holds for
at least 1.4 s of each beat and forgives a 0.15-unit slip at least half the time; no level solves itself from its
start however long it is left; in Out of Tune neither wrong pitch ever comes close.

**Chapter 4 — Colours** (R3, built 2026-12-24; two families of light, rose and blue)

| # | Name | New idea | Lights | Buds / hollows | Share solved |
|---|---|---|---|---|---|
| 1 | Two Waters | two colours that ignore each other: a pair of lights each | fixed + free rose, fixed + free blue | rose + blue / 0 | 12 % |
| 2 | Shared Stone | a white light is both colours: one spot must serve both | fixed rose, fixed blue, free white | rose + blue / 0 | 10 % |
| 3 | White Bud | a bud that wants both colours together | fixed + free rose, fixed + free blue | white + rose / 0 | 3.7 % (R4: was 2.6 %, with dead ends) |
| 4 | Short Water | blue ripples run closer together (1.7 against 2.6) | fixed rose, fixed blue, free white | rose + blue / 1 | 1.7 % |
| 5 | Either Or | tap a light to change its colour (one tap solves it: a teaching level) | fixed rose, blue, white + a fixed light that changes | rose + blue / 1 | 50 % |
| 6 | Two Tunings | beats inside one colour only: the rose water sweeps, the blue holds | fixed + free sharp rose, fixed + rail blue | rose + blue / 1 | 2.0 % |
| 7 | Prism | finale: a mirror, a white light, a rail light that changes colour, two spacings | fixed rose, fixed blue, free white, rail that changes + mirror (10) | rose + blue + white / 1 | 0.78 % (R4: was 0.17 %, a wall) |

Made by the level tool as chapters 2-3 (it finds the answers; every answer forgives a 0.15-unit slip at least half
the time; Two Tunings' answer holds 1.4 s of each beat; nothing solves itself).
**R4 — Prism was a wall.** R3 reported "about 4,500 small moves" for the bot: that was one seed. Over 12 seeds half
the runs never finished: its buds were rare to hit AND the water led into dead ends. It was made again with the
same lights, mirror, spacings and ideas and the tool's new fairness rule (`bot: 300`): the middle run takes 86
small moves, the slowest 192, all 12 finish; solve share 0.78 %, still the hardest of its chapter. White Bud had
the same illness (middle run 1,845, 10 of 12) and the same cure (`bot: 150`: 23, all 12). The bud spots of both
moved; saves hold level ids only.

**Chapter 5 — Drift** (R4, built 2026-12-24; things that move by themselves, λ = 2.6, one round = 12 s)

| # | Name | New idea | Lights | Buds / hollows | Share solved | Bot, middle of 12 runs |
|---|---|---|---|---|---|---|
| 1 | Orbit | a light circles by itself: place the other where both buds open together as it comes round | fixed that circles + free | 2 / 0 | 30 % | 4 |
| 2 | Pendulum | a light that swings to and fro; a hollow must be calm at the same moment | fixed that swings + free | 2 / 1 | 6.7 % | 32 |
| 3 | Driftwood | the buds drift (one round a circle, one to and fro); the lights hold still | fixed + free | 2 that drift / 1 | 4.6 % | 29 |
| 4 | Wanderer | a circling light whose whole circle is yours to drag | fixed + free that circles | 2 / 1 | 6.0 % | 75 |
| 5 | Swell | the ripple spacing itself breathes; a light to turn | fixed + fixed that turns + free | 2 / 1 | 3.1 % | 31 |
| 6 | Carousel | chapter 2 comes back: a circling light in a sixfold kaleidoscope — six lights going round | free that circles (6) | 2 / 1 | 3.2 % | 33 |
| 7 | Last Chord | the whole journey: a mirror, two colours, a light out of tune, a rail light to turn, a white light that circles | fixed rose, fixed blue a step sharp, free white that circles, rail blue that turns + mirror (10) | rose + blue + white / 1 | 0.44 % | 28 |

Made by the level tool (`pickDrift`: spots are judged at one moment of the level's round and 0.7 s either side,
with every light where it is at that moment). Every answer holds 1.4 s of each round, forgives a 0.15-unit slip at
least half the time, and is found by the bot from all 12 seeds; no start solves itself however long it is left.
The sketch had six levels (Orbit, Pendulum, Two Clocks, Tide, Carousel, Last Chord): see G58 for what changed.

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
- **Chapter 3's mood** (R2, `slow-tides`): a night sea under a low red moon — deep sea green in the still, crimson
  and hot orange between, moon cream where the ripples agree. Its flavour is **shot silk**: the same waves summed a
  second time five times finer (cos 5a and sin 5a come from cos a and sin a, so it costs no more trigonometry), which
  lays fine threads inside the fringes; they lean the colour to and fro, lift a sea-green sheen that is clearest in
  still water, and drift with the beat. The trails draw in and out once a beat (breathing) instead of only running
  outward. An out-of-tune light glows rose (sharp) or sea green (flat) with a thin ring that breathes on its own beat; a
  light that can be tuned carries one bead per pitch in an arc over it, the one it is on lit. A solve blooms five ways.
  With Reduce motion the threads fade to a third and trails are off; the beat itself stays (it is the puzzle): one
  swell in ten seconds, the whole screen never changing brightness at once.
- **Chapter 3's passage** (R2): the wandering water folds in two (onto its own reflection, like an ink blot) while its
  three lights slide out of tune one way and the other — pitch eased in, never a jump — so the folded picture starts to
  breathe; the drone starts to beat with it.
- **An open bud is gold** (R2): it is laid over the bright water in a deep gold and its light is capped, where R1 added
  it to the water and the glow washed it to white.
- **Chapter 4's mood** (R3, `colours`): two ramps — rose (wine, crimson, coral, peach) and blue (midnight, azure,
  cyan, ice) — on near-black. Where both are bright the water turns **pearl**, tinted like oil on water by how far
  the two families' ripples are out of step (so the tints drift slowly and never jump), and everywhere a faint
  lattice shows where the two sets of ripples cross (moiré; clearest in Short Water and Prism, where the spacings
  differ). The trails turn their colours a little further round the wheel at every echo (a rainbow tunnel on Vivid
  and Wild), and the lens splits colour twice as hard (a prism). A solve blooms seven ways. With Calm or Reduce
  motion there are no trails, so none of the turning; the pearl and the lattice are steady colour and stay.
- **Chapter 4's passage** (R3): the wandering water folds three ways while a fourth light wanders in and the four
  part into two families that no longer meet; the second colour eases in over about a second.
- **Chapter 5's mood** (R4, `drift`): ink let go in deep water — navy in the still, then magenta, then electric
  cyan, a pale gold where the ripples agree. The colours cross over instead of running from cool to warm, so every
  fringe is ringed like a soap film. Its flavour is **the spiral**: a slow three-armed spiral leans the colours as
  it turns through the whole water, once in about a minute (colour only: brightness stays the rule's own sum). The
  trails swirl three times as hard as elsewhere and draw in and out with the level's own round, so a circling light
  drags a comet's tail into a vortex. A piece that moves by itself has its path drawn under it as a dotted circle or
  line, with a small mark at its middle when the middle can be dragged. A solve blooms nine ways. With Reduce motion:
  no trails, slow ripples and the spiral nearly still — but what drifts still drifts (it is the puzzle: one round in
  twelve seconds, nothing flickers).
- **Chapter 5's passage** (R4): the wandering water folds four ways while its three lights open out into circles of
  their own, and the folded picture wheels — easing in over 3.6 s, never faster than a turn in twelve seconds.
- **Last Chord's own look** (R4, `last-chord`): the last level of the game wears every chapter at once — Colours'
  rose and blue (the level has both), threads of shot silk, Drift's spiral and swirl, First Light's dusk behind it,
  a mirror in the level itself. Its water is held a little under the others' (0.84) so the sum never washes white.
- **A frame per colour** (R4, the colour-blind check): in two-colour levels a rose piece stands in a ring, a blue
  one in a diamond, a white one in both — buds, lights that stay, the ring a movable light is held by, the ring of
  a light out of tune — and the pieces wear a full orange-rose and a full blue, drawn opaque over the water. (R3:
  the water's own colours with a third of white, added to the water: two near-whites for eyes without red cones.)
- **The ending** (R3): after the last level of the last chapter built, the journey plays out without a word. One
  part per chapter (6 s): its levels stand where they stand on the map and wake one after another as lights — only
  those the player solved; the rest stay shut — in the chapter's own colours, water and sound; then the
  constellation folds into that chapter's mandala and sinks. Last (9 s), every chapter of the game stands in one
  slowly turning ring: an open gold bud for each one finished, a shut bud for each still to come, and the water
  blooms as many ways as there are chapters. Then a card: the chapters with what was solved, the ones still to come,
  the totals, Levels / Open Water, Watch again. A tap brings the card at once. When chapter 5 is built it simply
  becomes one more part and one more open bud. With Reduce motion nothing folds; the colours still change.
  **R4: it is the whole game's ending now** — five parts (Drift's constellation turns as it wakes), then five open
  buds and none shut, 39 s in all; the card reads "The whole water" once all 36 levels are solved.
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
- **R2 — Slow Tides' voicing**: C minor with a ninth, round sine voices with an octave above, one long slow echo, and a
  solve that comes in like a tide (low and high notes by turns, closing on the middle). **The drone beats**: a second
  low voice sits as many Hz above the drone as the water has beats a second (0.1 Hz a step), so the swell that is seen
  is the swell that is heard; in tune it falls silent and the drone is one steady voice. A tap that tunes plucks a
  step up for sharp, a step down for flat.
- **R3 — Colours' voicing**: A, bright (lydian). Each colour has its own voice and notes: rose buds are warm triangle
  voices on the chord (A, E, C sharp), blue buds clear sine voices on the notes above it (B, G sharp, D sharp) with
  a fifth ringing over them, a white bud holds a note between the two. A tap that changes a colour plucks that
  colour's note; the solve is braided (two notes up, one back). In the ending each bud that wakes rings a note of
  its chapter's chord.
- **R4 — Drift's voicing**: G with no third at all — fifths stacked on fifths (G, D, A, E, B), so the chord never
  settles. Soft sine voices with a fifth ringing over them, long overlapping echoes. **The level's round is heard**:
  a quiet figure of eight notes, one for each eighth of the round, climbs and comes back in time with whatever
  circles (the first of each round a little clearer). The solve is a round: the notes rise and the same notes come
  in again behind them.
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
- R4, measured (`shots/r4/gpu.json`, this PC's card, phone-sized view): Low / Medium / High = 0.32 / 1.09 / 2.1 ms
  on Rose Window (as R3), 0.34 / 1.09 / 2.0 on Last Chord (two colours, ten lights and images, silk and the spiral
  at once), 0.28 / 0.97 / 1.8 on Carousel, and 0.38 / 1.21 / 2.1 on the heaviest picture there is — Open Water in
  Drift's water at its fullest (sixteen circling lights and images, four dotted paths). The spiral is one `atan`,
  one `log` and one `sin` a pixel; a path is one distance.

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
- R2: a tap on a light that can be tuned steps its pitch (the same tap, key and button that flip a light that flips:
  Space, A); the line under the field says "tunes" for those levels.
- R4: a light that circles or swings is taken by the light itself or by the middle of its path; the drag moves the
  whole path (the hint then says "Bring the middle of its path to the gold ring"). The mouse pointer hides while
  keys or a controller are in use and comes back when the mouse moves.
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
   R2: chapter 3 is a crescent open to the right (a low moon). On a wide screen (900 px and wider, and wider than
   tall) every chapter is laid out ACROSS the screen — the path left to right, the rose window as a wide ring, the
   crescent as one long wave — and the picture is fitted to that box (R1 drew the phone's column in the middle).
   R3: chapter 4 is two strands that cross in the middle (a braid; the levels on the left are blue lights in the
   map's water, on the right rose). Once the ending has been reached, the last page offers **Watch the ending**.
   R4: chapter 5 is a spiral wound inward to Last Chord in the middle; in its water each level's light circles its
   own bud (the buds and their buttons stand still). With every chapter built, the last page is **The whole water**:
   a row per chapter (what is solved in it; a press opens its page) and Watch the ending.
3b. **Passage** (R1): see §6.
3c. **Open Water** (R3; on the title once chapter 1 is finished): the field with nothing to solve. A tray of six
   tools under it, each one press: **Lights** (one more, up to what the glass holds, then back to one), **Glass**
   (none, one mirror, a corner, sixfold, twelvefold, a hall), **A tap** (turns / tunes / colours a light), **Water**
   (any chapter reached), **Fold** (the solve's mandala, on for as long as you like), **Picture** (Save picture).
   The setup is kept. Keys and controller: H / Y moves into the tray, Esc / B back to the water.
3d. **The ending** (R3): see §6.
4. **Play**: ☰ top left, level name centre, ↺ top right; the hint line at the bottom; nothing else.
5. **Solved**: the bloom, the level's name, Next (and Levels), and (R2) **Save picture**: the water as it is at that
   moment (the mandala), cropped 4 : 5 round the field, 1080 × 1350, with the chapter, the level's name and
   "Phaseglass" along the foot. It opens in a small window with **Share** (the device's own share sheet, where the
   browser can share files — iPhone can) and **Download**; a long press on the picture also saves it on an iPhone.
   The sheet opens only from its own button; nothing pops up by itself.
6. **Chapter complete**: after the last level of a chapter (but the last chapter: there the ending plays), a card
   with the chapter's solved waters, the time and moves, and what comes next. R4: chapter 4 has one now.
7. **☰ menu**: Resume, Show a hint, Start over, Levels, Settings, What's new, Credits, Report a bug, Send a lag report, Title.
8. **Settings**: Sound, Visuals (Calm / Vivid / Wild), Reduce motion, Picture quality, Frame rate, Vibration (where the
   device has it; "Touch ticks" on an iPhone that can), Clear progress.
9. **Touch feedback** (R3, `js/haptics.js`): a short buzz when a light is taken or tapped, a target fills, a level is
   solved, a bud of the ending wakes. Android: `navigator.vibrate`. iPhone has no vibrate; the only road that needs
   no permission and shows nothing is the light tick Safari 17.4+ gives when a switch-style checkbox is toggled
   (through its label). It is undocumented, may be limited to presses or removed in any iOS release, and has not
   been felt on a real iPhone from this PC — if it does nothing, nothing is lost.

## 11. Save

`localStorage`, key `playground:phaseglass:v1:save` through `shared/store.js`:
`{ v: 1, solved: { <level id>: { at, moves, seconds } }, last: <level id>, seen: { <chapter id>: true }, settings: { sound, visuals, motion, quality, fps, buzz }, warned: true }`.
Every field round-trips (test). Unknown level ids are kept (a later build may know them). No cloud save (O7).

## 12. Rounds

| Round | What | State |
|---|---|---|
| **R0** | The slice: rules + bot + level tool, chapter 1 (8 levels), the look (field, trails, bloom, lens), generated sound, all screens, settings, save, touch / mouse / keys / controller, tests, phone + desktop browser check | **built 2026-12-23** |
| **R1** | Chapter 2 — Looking Glasses (7 levels: wedges of 90°, 60° and 30°, dark glass, facing mirrors); a mood per chapter and the passage between; the solve's bloom and kaleidoscope burst; Levels as a living map; a voicing per chapter; the feel pass on a phone-sized view (fine drag, tap slack, targets as gauges, pips, Hint button + thread) | **built 2026-12-24** |
| **R2** | Chapter 3 — Slow Tides (7 levels of beats: pitch, tuning by a tap, timing); its mood (shot silk, breathing trails), passage and voicing (a drone that beats with the water); Save picture; open buds gold; the map laid out wide on a desktop | **built 2026-12-24** |
| R2b | Still owed: a real-iPhone pass (frame rate, heat, thumb feel, how it sounds, that Share opens the sheet, whether the touch tick is felt) | owed |
| **R3** | Chapter 4 — Colours (7 levels: two families, a white light, white buds, two spacings, lights that change colour, beats in one colour); a shape per colour; its mood (pearl, lattice, rainbow trails), passage and voicing; the ending; touch feedback; Open Water (free play) | **built 2026-12-24** |
| **R4** | Chapter 5 — Drift (7 levels: a light that circles, one that swings, buds that drift, a circle to drag, a breathing spacing, a kaleidoscope carousel, Last Chord), its mood (the spiral, swirling trails), passage, map and voicing; the whole game's ending; a fairer Prism and White Bud (the bot's fairness rule); the colour-blind check of chapter 4 (a frame per colour, stronger piece colours); chapter 4's chapter card; the lessons pass; the trail lines a comment had swallowed since R2 | **built 2026-12-24 — the planned game is complete** |
| R4b | Still owed: a real-iPhone pass by the owner (frame rate and heat in Last Chord and Open Water, the thumb on a circling light, how five chapters sound, Share, the touch tick; real colour-blind eyes on chapter 4) | owed |
| later | A daily level from a seed, WebGPU look-again, installable page; the dead ends the bot finds in Sixfold, Rose Window, First Chord, Still Point and Slack Water | parked |

## 13. Tests

- `node --test prototypes/phaseglass/tests/*.test.mjs` — rules (two-light fringes at known spots, flip swaps bright
  and still, a mirror equals a second light, hollows check every colour, charges need the hold time), every level
  (valid data, unsolved at the start, the listed answer solves it, the bot finishes it from the start, share solved
  falls within the chapter's band), open-level rule, save round-trip, the sound mapping, the tuning knobs are read.
- `node prototypes/phaseglass/tests/r0-look.mjs` — a real browser at 390 × 844 (touch) and 1280 × 800 (mouse): first
  visit card, title, levels, level 1 solved by real drags, the solved card, menu, settings; 0 console errors; frame
  times; pictures in `shots/r0/`.
- `tests/walk.mjs` for `tools/walk-screens.mjs` (strict).
- R4: `tests/r4.test.mjs` (drift: circles and swings, drawn = measured, drifting targets, the breath, the period,
  solved-in-the-period against brute force, paths kept on the field and in front of the glass, level data checks;
  chapter 5's seven levels: real play, slips, the bot from 12 seeds; Prism and White Bud fair to the bot; chapters
  1-3 and the other five levels of chapter 4 unchanged by checksum; the trail lines; the mood, map, passage, ending
  and voicing; Open Water in Drift's water; the colour-blind colours); `tests/r4-look.mjs` (a real browser: chapter
  4's card, the passage, Orbit and Wanderer by real drags, all seven levels, the ending, the map, the last page,
  Open Water, the trails, 360 × 640, frame times); `tests/r4-cvd.mjs` + `tests/cvd.mjs` (the colour-blind check from
  the pictures' own pixels, and the pictures as each eye sees them); `tests/r4-wash.mjs` (before / after numbers of
  the look: lessons rule 75); `tests/r4-gpu.mjs`. `tests/r2-look.mjs` and `tests/r3-look.mjs` still run (their
  ending and last-page checks moved to R4's).
- R3: `tests/r3.test.mjs` (two colours never meet, white buds and hollows, a white light, the colour tap, beats per
  colour, chapter 4's seven levels: difficulty, slips, the bot; a checksum of chapters 1-3; the mood, map, passage
  and voicing; the ending's parts and ring; touch feedback's roads and patterns; every Open Water setup);
  `tests/r3-look.mjs` (a real browser from a save with chapters 1-3 solved: chapter 4 by real drags and a real tap,
  the ending, Open Water, the Vibration switch, frame times); `tests/r3-gpu.mjs` (GPU time on Rose Window, Slack
  Water, Prism and Open Water at its fullest). `tests/r2-look.mjs` still plays chapters 1-3 from a first visit.
- R2: `tests/r2.test.mjs` (beats: one swell a beat, the knob is read, solved-somewhere-in-the-beat, chapter 3's seven
  levels and their difficulty, answers that hold and forgive, the tap that tunes, the clock stopping on a solve, the
  mood / map / voicing, the wide map, the picture's crop and name); `tests/r2-look.mjs` (was r1-look: everything
  before plus chapter 3 in a real browser, Save picture with a real download, the bud's colour read from the picture,
  the wide map); `tests/r2-gpu.mjs` (GPU time on Rose Window, Tide Glass and Slack Water).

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
| G35 | (R1) Chapter 3 was NOT started. **Settled 2026-12-24 (the lead's ruling): chapter 3 is led by BEATS** — two lights of slightly different pitch make slow, wide, moving fringes; solutions involve timing or matching pitch, not only place. Colours may be the chapter's look or a later chapter | Built in R2 as Slow Tides (§5). Colours came in as the look only (rose and sea-green lights, sea-green threads); as a rule they are now chapter 4, and Drift is chapter 5 |
| G36 | (R2) Pitch is whole steps; a step = ripples 7 % closer and one swell every 10 s; lights of one pitch hold still | "Slightly different pitches make slow, wide fringes": 7 % bends the bands without moving a level's bright spots far; 10 s leaves a hollow 2.25 s of calm each beat (8 s left too little after the 0.6 s fill) |
| G37 | (R2) Tuning is the same tap as flipping; a light does one or the other; a tunable light shows a bead per pitch | One verb for "change this light"; nothing new to learn on the hand |
| G38 | (R2) A beating level is solved by the old rule (all full at once), so it can be won by tuning, by catching the moment, or by placing and waiting; the bot counts a state as solved if waiting one beat solves it | Timing as asked, without a new fail state or a timer on screen (G3) |
| G39 | (R2) After a solve the water holds its breath (the clock eases to a stop in half a second) | Otherwise the buds would close again in the picture the player just made — and in the one they save |
| G40 | (R2) Chapter and level names: Slow Tides — Out of Tune, Together, Ebb and Flow, Still Point, Three Tides, Tide Glass, Slack Water | Plain sea words; "Tide" was a planned Drift level name and is free to rename there |
| G41 | (R2) The mood: night sea in crimson, orange and cream with sea-green threads ("shot silk"), trails that breathe, a passage that folds in two, a five-way solve | Each chapter a new place (G26): the hues the first two left unused, and an effect that IS the chapter's idea (finer waves beating inside the waves) |
| G42 | (R2) The drone beats at the water's own rate and steadies when the lights are in tune | Beats are a sound before they are a picture; matching pitch should be heard |
| G43 | (R2) With Reduce motion the beat still runs (threads fade, no trails) | It is the puzzle, it is one slow swell in ten seconds, and no pixel flickers faster than about once a second |
| G44 | (R2) Save picture opens a small window with the picture, then Share / Download as its own buttons (not straight into the share sheet) | iPhone only opens the share sheet from a tap; making the PNG takes a moment, so a second tap is the reliable road — and the player sees the picture first. A long press on it also saves |
| G45 | (R2) The picture is 1080 × 1350 (4 : 5), cropped round the field from what is on screen, with the chapter, the level name and "Phaseglass" along the foot | The mandala exists only as the trails on screen, so it cannot be drawn again larger; 4 : 5 suits photo apps |
| G46 | (R2) On a wide screen the map is laid out across it (path left to right, rose as a wide ring, crescent as a wave); the play field stays a portrait column (G10) | The polish item: the map was a thin column on a desktop. Levels are designed for the portrait field, so play does not change |
| G47 | (R2) Five chapters, 35 levels planned (was four, 28) | Beats took chapter 3; Colours and Drift keep their plans as 4 and 5 |
| G48 | (R3) The two colours are **rose and blue** (warm coral-red against azure), never told apart by colour alone: round / diamond lights, six / four / eight petals | Orange-red against blue is the pair most colour-blind eyes keep apart; the chapter line's old "red water" became "Two colours of light. Each only meets its own." |
| G49 | (R3) A white light is one light in each family; a white bud reads the dimmer of its two colours; where both are bright the water is drawn pearl | "Mixing makes new colours where families overlap": the overlap is its own colour AND the thing a white bud wants, so the picture still is the rule |
| G50 | (R3) Changing colour is the same tap as flipping and tuning (a light does one of the three); the level is **Either Or** (planned as "Dial"), the first **Two Waters** (planned as "Red and Blue") | One verb for "change this light" (G37); plain words |
| G51 | (R3) Two Tunings has no tuning tap: the rose pair can never match, the blue pair is in tune and one of them slides on a rail | Beats inside one colour, as planned; a second tap-verb in one level would break G50 |
| G52 | (R3) The mood: pearl overlaps with oil-film tints, a moiré lattice, trails that turn through the colour wheel, a harder colour split, a three-way passage and a seven-way solve | "The most visually wild chapter yet", from effects that ARE the idea (two sets of ripples crossing); all of it steady or slow, none of it on Calm's missing trails |
| G53 | (R3) The ending comes straight from Finish on the last level (no chapter card first), takes 30 s, can be skipped by a tap, and ends on a card with a few words (chapters, totals, where to go) | A closing moment, not a toll; the sequence itself is wordless, the card is how you leave. The last chapter's stats are on that card |
| G54 | (R3) The ending shows only what was solved (a skipped level stays shut; a chapter with a gap is a shut bud in the ring) and one shut bud per chapter still to come | It plays out THIS player's journey, and says wordlessly what remains |
| G55 | (R3) iPhone touch feedback uses the switch-checkbox tick, overruling G9 | The lead asked for "the iOS Safari light-touch alternative if one exists without a popup": this is the only one. It is unofficial; it fails silently |
| G56 | (R3) Free play is called **Open Water**, opens after chapter 1, has six one-press tools and no menus of its own; the fold is a switch the player holds | "Pure experience": nothing to read, nothing to finish; the mandala is the reward players already know |
| G57 | (R3) Open Water limits the lights by the glass (6 with none or one mirror, 4 in a corner, 2 sixfold or in a hall, 1 twelvefold) and has no white lights | The picture sums 16 lights and images at most; past that the kaleidoscope would be drawn wrong |
| G58 | (R4) Chapter 5 is seven levels: **Orbit, Pendulum, Driftwood, Wanderer, Swell, Carousel, Last Chord** (the sketch had six: Orbit, Pendulum, Two Clocks, Tide, Carousel, Last Chord) | Two Clocks (two lights on different rounds) would have meant waiting up to 24 s for both to come round: dropped. Driftwood (the BUDS drift) and Wanderer (a circle you drag) are the two ideas the sketch lacked — "lights or targets that move", and a moving thing in the hand. Tide became Swell (G40 took the word). Carousel is a circling light in a kaleidoscope (six lights going round), not "ring lights you turn": turning a ring by hand is not drift |
| G59 | (R4) A drifting level is solved by the old rule (all full at once, 0.6 s); nobody waits longer than one round of 12 s; once solved the clock stops and nothing drifts on | Timing without a timer (G3, G38); the picture made — and saved — is the one that solved it (G39) |
| G60 | (R4) A light that circles is taken by the light or by the middle of its path, and the drag moves the whole path; its path is drawn dotted, with a small mark at a middle that can be dragged | The drag was already relative (the light moves by as much as the finger), so a moving light needs no new skill; the dotted path says where it will be |
| G61 | (R4) Drift's place: colours that cross over (navy, magenta, cyan, pale gold), a slow spiral of colour, trails that swirl; a spiral map whose lights circle; a passage that folds four ways and wheels | "The strongest sense of trance in the game": everything turns, slowly, and nothing flickers. An aurora (violet, teal, green) was tried first: it read as chapter 2 again |
| G62 | (R4) Last Chord wears a look of its own: every chapter's flavour at once | "A final level that brings the whole journey together" — in the picture as well as in the pieces (a mirror, two colours, a beat, a turn, a circle) |
| G63 | (R4) Drift's sound: G in stacked fifths with no third, and a quiet eight-note figure that goes round in time with the level | A chord that never settles; what circles is heard circling (as chapter 3's beat is heard) |
| G64 | (R4) "Fair to the bot" is a rule of the level tool, and Prism and White Bud were made again by it (their bud spots moved; Prism's share went 0.17 % → 0.78 %) | "Still a finale but not a wall": Prism is still the hardest of its chapter; what changed is that the gauges now lead toward the answer. Chapters 1-3 were left as they are (live, out of scope) though Sixfold, Rose Window and three more show the same in the bot's table |
| G65 | (R4) The colour-blind fix changes how chapter 4 (live) looks: stronger piece colours, and a ring / a diamond / both as a frame round every piece | The check found the pieces' colours too pale and their shapes too small to carry the rule alone; a frame is readable with no colour at all |
| G66 | (R4) With nothing still to come, the map's last page is "The whole water" (a row per chapter, Watch the ending), and the ending's card reads "The whole water" when all 36 are solved | The page that listed the future now sums up the game; Watch the ending needed a home |
| G67 | (R4) Open Water gets Drift's water with no new tool: picking it makes every light circle | "Whose water" already changes what the lights are (two colours in Colours) |
| G68 | (R4) With Reduce motion what drifts still drifts (the passage does not wheel, trails are off, the spiral nearly stops) | It is the puzzle (G43): one round in twelve seconds, no pixel flickers faster than about once in four seconds |
| G69 | (R4) The trail lines found commented out since R2 were put back as written — but in two colours of light the trails never drift toward swapped channels, and Wild turns them round the wheel no further than Vivid | They are what R1 (direction, Wild's strength) and R3 (the colour spin) designed. Restored to the letter, Prism on Wild lost a third of its colour and its rose and blue pieces looked alike: where colour is the rule the trails must keep it |
| G70 | (R4) 36 levels in all (G47 said 35) | Chapter 5 has seven, like chapters 2-4 |
