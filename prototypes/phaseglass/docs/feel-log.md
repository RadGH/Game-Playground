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
