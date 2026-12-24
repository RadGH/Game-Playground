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
