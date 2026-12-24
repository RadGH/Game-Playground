# Phaseglass feel log

Every tuned number, newest first (`tools/apply-tune.mjs phaseglass --why "…"` adds a line). Read before changing the
feel; never undo a tuned number silently.

- 2026-12-23 (R0, Claude, not yet played by a person): first values in `data/tuning.json` — bud opens at 72 % of full
  light, hollow calms at 12 %, 0.6 s to fill, ripple spacing 2 units, drag 1 : 1, keys 3 units a second, Next shows
  1.6 s after the solve. Chosen so a thumb has about 15 px either way on a 390 px wide phone for a bud and 10 px for a
  hollow. The levels were placed for these: run `node prototypes/phaseglass/tools/make-levels.mjs --check` after a change.

- 2026-12-24 (R1, Claude, phone-sized browser view only — still not played by a person or on a real iPhone):
  - **Brightness is measured against twice the number of lights and images** (was: against the brightest possible).
    Two lights read exactly as before. With a ring of 6 or 12 mirror images the old measure left the water nearly all
    dark (under 0.3 % of it "bright"), so no bud could open; now about a quarter of the water is bright and a fifth
    still, like two lights. Levels with 3 or 4 sources (Three Voices, First Chord) got new target spots for it.
  - **Slow-finger drag** `dragFine` 0.5 under about `dragFineBelow` 120 px/s (fades to 1 : 1 by 180 px/s), touch only:
    a bright spot in a kaleidoscope is about 17-20 px across on a 390 px phone, a careful thumb needs finer than 1 : 1.
    The drag is now step by step, so a light held at the edge or at a mirror comes straight back.
  - **Tap slack** 8 → 12 px for touch (6 for a mouse): a thumb's wobble no longer turns a tap into a tiny drag.
  - **Chapter 2 ripple spacing 2.6** (chapter 1 stays 2): bigger bright spots for a thumb, bolder kaleidoscope.
  - **Lights stop 0.32 units in front of a mirror** (`MIRROR_GAP`): on the glass a light and its image are one.
  - **Hint button after `hintAfter` 50 s** on a level with no hint taken yet. `passageHold` 1.3 s before a chapter card.
  - Every chapter 2 answer was chosen so that at least half of the 0.15-unit slips around it (6 px) still count.

- 2026-12-24 (R2, Claude, phone-sized browser view only — still not played by a person or on a real iPhone):
  - **Beat speed** `beat` 0.1 turns a second for each step two lights are out of tune (a swell every 10 s; two steps:
    every 5 s). First tried 0.125 (8 s): a hollow between two detuned lights is calm for only 22 % of a beat — 1.8 s of
    8 — which left under a second to spare after the 0.6 s fill; at 10 s it is 2.25 s. Chapter 3's levels were placed
    for 0.1: after changing it run `node prototypes/phaseglass/tools/make-levels.mjs --check`.
  - **A step of pitch draws the ripples 7 % closer** (`PITCH_K` in js/rules/field.js): enough to see the bands bend,
    not enough to change where a level's bright spots roughly are.
  - **Chapter 3 ripple spacing 2.4** (chapter 1: 2, chapter 2: 2.6).
  - **Every chapter 3 answer holds for at least 1.4 s of each beat**, and (as in chapter 2) at least half of the
    0.15-unit slips around it still solve it. The bot counts a state as solved when every target is content together
    for 1 s somewhere in the beat (0.6 s to fill + 0.4 s to spare).
  - **After a solve the water holds its breath**: the level's clock eases to a stop over half a second, so the buds
    stay open in the picture the player made (and in the picture they save).
  - **No rule of chapters 1-2 changed**: their levels in data/levels.json are byte for byte R1's (checked), the bot
    finishes all 15 again, and they were solved again in the page at 390 × 844. What did change there: an open bud is
    laid over the water in gold (was added to it: white under the glow).

- 2026-12-24 (R3, Claude, phone-sized browser view only — still not played by a person or on a real iPhone):
  - **Two colours of light** (chapter 4). Ripple spacing 2.4 for both in the first levels; Short Water sets rose 2.6
    and blue 1.7, Prism 2.6 and 1.9 (the two lattices then drift against each other: moiré). A white bud reads the
    dimmer of its two colours; a hollow the brighter.
  - **Every chapter 4 answer forgives a 0.15-unit slip at least half the time** (as chapters 2-3); Two Tunings' answer
    holds 1.4 s of each beat. Solve share runs 12 % (Two Waters) → 0.17 % (Prism); Either Or is a one-tap teaching
    level (50 %), like Turnabout and Out of Tune.
  - **Where both colours are bright the water turns pearl** (starts at 45 % of the dimmer colour, full at 95 %). First
    tried from 22 % with a near-white pearl: the whole screen washed to grey-white under the glow. Now a mid grey with
    strong oil-film tints, so the rose and the blue stay readable.
  - **Trails turn their colours 0.16 radians further each echo on Vivid (0.32 on Wild)**, by a true turn round the
    colour wheel. First tried by blending toward swapped channels: it greyed everything.
  - **Touch feedback**: 6 ms for a light taken, 10 ms for a tap, 8 ms when a target fills, 14-60-14-60-22 for a solve.
    Short on purpose (a tick, not a rumble). js/haptics.js PATTERNS.
  - **The ending**: 6 s a chapter, 9 s for the ring, its card 6.2 s into the ring (30 s in all with four chapters); a
    tap brings the card at once. js/render/scenes.js ENDING.
  - **No rule or level of chapters 1-3 changed** (tests/r3.test.mjs holds a checksum of their level data).

- 2026-12-24 (R4, Claude, phone-sized browser view only — still not played by a person or on a real iPhone):
  - **Drift** (chapter 5). A circling light goes round once in 12 s (Last Chord: 10 s, the length of its beat, so the
    two come round together); a swinging one to and fro in 10 s; the ripple spacing in Swell breathes by a tenth
    either way in 12 s. Circles are 0.7-0.9 units across the radius (Orbit first had 1.1: with a sweep that wide
    nearly every spot of the free light worked, 38 % of states — easier than level 1; at 0.7 it is 30 %). Ripple
    spacing 2.6 (wide bands: a thumb is placing water that moves). Nobody waits longer than one round: 12 s.
  - **Every chapter 5 answer holds for 1.4 s of each round and forgives a 0.15-unit slip at least half the time**; no
    start solves itself however long it is left (two minutes of real play in the tests). Solve share runs 30 %
    (Orbit) → 0.44 % (Last Chord).
  - **Fair to the bot** (new in the level tool, `bot`): the bot is a hill climber — it keeps only moves that do not
    make things worse, as a player following the gauges does. From 12 seeds it must finish every time, the middle run
    within a set number of small moves, the slowest within five times that. R3's one number for Prism ("about 4,500
    moves") was one seed; over 12 seeds half the runs never finished at all. **Prism** was made again with `bot: 300`:
    same lights, mirror, two spacings and ideas, new bud spots — solve share 0.17 % → 0.78 % (still the hardest of
    chapter 4: Short Water is 1.7 %), middle run 86 moves, slowest 192, 12 of 12. **White Bud** had the same illness
    (10 of 12, middle 1,845) and got the same cure (`bot: 150`: middle 23, slowest 51, share 2.6 % → 3.7 %).
    Not touched: Sixfold (6 of 12), Rose Window (9 of 12), First Chord, Still Point and Slack Water each lose a run or
    more out of 12 — chapters 1-3 are live and were out of this round's scope; `node tools/bot-steps.mjs` lists all 36.
  - **Drift's colours**: navy → magenta → cyan → pale gold (they cross over instead of running cool to warm). First
    tried an aurora (violet, teal, green, lilac white): it read as chapter 2's green again, and its lilac top washed
    to white in the passage. The passage's water is held at 1.05 (was 1.25 for the others) for the same reason.
  - **The spiral** (Drift's flavour) leans the colours by 0.07-0.17 of the ramp and turns once in about a minute; it
    never touches brightness (the picture is still the rule). Trails swirl 3× in Drift (2× in Last Chord).
  - **Last Chord's water is held at 0.84**: two colours, ten lights and images and the sheen added up to white
    patches in the solve's fold (seen in the first phone run; R3's Prism has none).
  - **The trail lines a comment had swallowed** (js/render/view.js, since R2): the trail's turn (so its direction per
    chapter), its mix (so Wild's 0.92 against Vivid's 0.7, and the stronger mix of a solve's fold), its hue drift
    (0.03 Vivid, 0.1 Wild) and chapter 4's colour spin (0.16 rad an echo) were never set — the pictures of R2 and R3
    were tuned without them. They are back as R1 and R3 wrote them, with ONE change: in two colours of light on Wild
    the restored lines greyed the picture (Prism on Wild lost a third of its colour, 0.44 → 0.30, and rose and blue
    pieces both went lavender) — so where there are two colours the trails no longer drift toward swapped channels at
    all, and their turn round the wheel on Wild is Vivid's (0.16, not 0.32). Before / after numbers:
    shots/r4/wash.json (tests/r4-wash.mjs).
  - **Colour-blind check** (tests/r4-cvd.mjs + tests/cvd.mjs: protan, deutan, tritan at full strength, and no colour
    at all). Found: R3's pieces wore the water's colours with a third of white in them — pale pink against pale sky
    blue. From the pictures' own pixels a rose light against a blue one read 17-28 for eyes without red cones (25 is
    "unmistakable"), bud rings 15-27; and the shape that was to back the colour up was a 13 px heart (round against
    a diamond) inside the same round ring. Fixed: the pieces are a full orange-rose (1, 0.36, 0.2) and a full blue
    (0.2, 0.62, 1), drawn opaque instead of added to the water, and **each colour has a frame of its own shape** —
    rose pieces stand in a ring, blue ones in a diamond, white ones in both — on buds, on lights that stay, on the
    ring a movable light is held by, on the ring of a light out of tune. After: lights 43-54, buds 48-57 for the
    worst eye; with no colour at all the frames still read (measured: a diamond's line lies 1.35-1.43 times further
    out along the axes than along the diagonals, a ring's 0.96-1.03). **Not fixed:** where both colours are bright
    the pearl water and plain bright blue are close for eyes without red or green cones (13 and 9) — that is the
    water, not a piece: a white bud is its own gauge (it grows with the dimmer of its two colours), so nothing has
    to be read from the pearl.
  - **Lessons pass** — every rule of docs/lessons-from-games.md that can apply to a single-player abstract puzzle,
    and what was found (rules about characters, combat, loot, world geometry, towns, trees, servers, accounts and
    camera rigs — 5, 19-21, 23-26 in part, 33, 35, 39 in part, 40, 47-51, 53-60, 62-65, 67, 70, 72, 74, 76-84, 89-96,
    100-104, 106-111 — have nothing here to apply to):
    - 1 numbers through the shared formatter — ok (`fmt` on every stat; the only `toFixed` is an SVG coordinate).
    - 2 no code names — ok (level and chapter ids never reach the screen; Open Water shows chapter names).
    - 3 stats with a number and a unit — ok ("4 min", "39" moves, "7 of 7").
    - 4 one printer per sentence — ok (one hint line; "wait for the water" is said from one place, now for beats AND drift).
    - 6 no manuals — ok (every level's line is one sentence under 60 letters: a test).
    - 7 no third-party names or banned words — ok (game-lint).
    - 8 no browser popups, 9 no browser tooltips — ok (game-lint, the popup counter in the browser checks).
    - 10 nothing only on hover — ok (there is no hover text).
    - 11 every menu fits a 360 × 640 phone, the main button without scrolling at 390 × 664 — **checked for the new
      screens** (the whole water, the map of Drift, chapter 4's card, the ending's card with five rows, Last Chord
      solved) at both sizes in tests/r4-look.mjs; the whole-water rows were made 46 px on short screens so Watch the
      ending needs no scrolling.
    - 12 lists keep their place on a redraw — ok (nothing here scrolls but What's new, the shared window; Open Water's tray keeps its focus).
    - 13 one screen, one job — ok.   14 the top bar holds only what is there — ok (four pips fit at 360 px).
    - 15 nothing covers the play area; no invisible touch layer over a button — ok (the skip layer of the passage and the ending is hidden the moment their card shows).
    - 16 no MVP screens — **fixed**: the chapter card's row of level pictures was a grid of eight, so a chapter of
      seven left a hole on the right (every chapter but the first); it is centred now.
    - 17 one icon style — ok (the game's own thin-line set; no emoji).   18 keys shown on their buttons — ok.
    - 22 what is drawn and what is measured come from one source — **held for drift**: a circling light, a drifting
      bud and a breathing spacing are drawn from the same `posAt` / `wavelengths` the rules measure with (tests).
    - 27 the controller works in every menu; a window opens on its first useful item — ok (the whole-water rows are
      buttons the UI Kit reaches; the first row takes the focus).
    - 28 moving things drawn smoothly — ok (the level's clock runs on the frame's own time; no fixed step to draw between).
    - 29 no shader built mid-game — **checked**: the program count after five chapters, the ending and Open Water
      equals the count at start-up (tests/r4-look.mjs); R4's new pieces are uniforms of the one field program.
    - 30 iPhone touch (stuck pointers, long press, audio) — ok (unchanged; the touch guard is linked).
    - 31 a feature is done when a player can reach it — ok (Orbit and Wanderer by real drags, the last page's rows and Watch the ending by real presses).
    - 32 every data rule has a reader — **tested** for the new data: a drift's radius, period, direction and phase, a breath's size, a level's own look, the mood's flow / swirl / spin, the voicing's cycle.
    - 34 one owner per key — ok (no new keys).   36 the save round-trips — ok (no new fields; "drift" is one more name the Open Water setup may hold).
    - 37 a real page, zero console errors — ok.   38 browser-safe code — ok.
    - 41 goals can be finished, and not by idling — ok (the bot on all 36 levels; two minutes of idling on chapter 5).
    - 42 no repeated messages — ok ("Now wait for the water to come round." is said once per hint).
    - 43 settings stick — ok.   46 a toggled state is visible — ok (Fold: On).   52 shared widgets survive the game's CSS — ok (every class is `pg-`; one stylesheet).
    - 61 one reset for everything a level owns — **fixed**: the step the level's cycle had reached (R4's sound) is cleared with the level.
    - 66 the report buttons reach somewhere and never hang — ok (the UI Kit's reporter; unchanged).
    - 68 bars float, they never push — ok.   69 buttons on a drawn map share one box with it — **held for the spiral**: the map's lights circle, its buds and buttons do not (a test, and the browser check).
    - 71 the mouse pointer hides while keys or a controller are in use — **was missing, added** (and comes back when the mouse really moves).
    - 73 a controller press that leaves the screen ends that pass — ok (the keys' gate is asked again after every press).
    - 75 after-effects never wash the picture out — **checked with numbers** (tests/r4-wash.mjs, before = the last
      commit's pictures); Last Chord's fold and Drift's passage were washing to white and are held down (above).
    - 85 a window that fills the screen is full screen — ok (the UI Kit's windows).
    - 86 the tap that brings a card must not press a button on it — **was missing on the passage's and the ending's
      cards** (a tap anywhere brings them at once; a second quick tap could land on Enter or Levels): they take no
      press for their first 0.38 s now.
    - 87 one bad pixel never reaches a blur — ok (8-bit targets cannot hold one; the new spiral's `atan` is kept off (0, 0)).
    - 88 sounds fit the world — ok (generated; no jingles; Drift adds a quiet figure, never a fanfare).
    - 97 what the game gives is shown when it is given — ok (Open Water on chapter 1's card; the ending's card names Open Water).
    - 98 pictures of the game are the game — ok (no painted or generated art anywhere; the store card is a screenshot).
    - 99 a frame-rate limit, a measured GPU cost, Auto steps down — ok (measured again: shots/r4/gpu.json).
    - 105 the import map before any module script — ok (index.html unchanged).
    - Part 4: 1 screen text (the strict walk), 2 source scan (game-lint), 3 fits the phone (the walk + r4-look), 4 the
      player's path, 5 smoothness (frame times), 7 save round trip, 8 dead data, 10 the goal bot, 11 the pictures
      looked at — all run this round.
