# Phaseglass feel log

Every tuned number, newest first (`tools/apply-tune.mjs phaseglass --why "…"` adds a line). Read before changing the
feel; never undo a tuned number silently.

- 2026-12-23 (R0, Claude, not yet played by a person): first values in `data/tuning.json` — bud opens at 72 % of full
  light, hollow calms at 12 %, 0.6 s to fill, ripple spacing 2 units, drag 1 : 1, keys 3 units a second, Next shows
  1.6 s after the solve. Chosen so a thumb has about 15 px either way on a 390 px wide phone for a bud and 10 px for a
  hollow. The levels were placed for these: run `node prototypes/phaseglass/tools/make-levels.mjs --check` after a change.
