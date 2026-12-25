# Girderfall feel log

Every change to `data/tuning.json`, `data/materials.json` or `data/tools.json` that changes how the game feels, newest first.
The tuning panel's Save block goes through `node tools/apply-tune.mjs girderfall --why "<his words>"`, which adds a line here.

- 2026-12-24 (R0, Claude, from the node replays of every job): steel twist limit 3.0e7 → 1.5e7 and snap 1.0 → 0.7 rad (a
  frame with half its ground columns cut must come down); brick mortar pull 0.9e6 → 0.3e6, twist 1.4e6 → 0.5e6 (a chimney
  with one side of its foot gone topples); charge cut radius 1.1 → 2.2 m and push 2600 → 3600 (one charge takes most of a
  small wall); a bent joint softens to a tenth of its yield as it nears its snap angle; a part still built in is hit as if
  eight times heavier (falling debris wrecks what it lands on); cutter gap 0.7 → up to 2.2 m and a cut column lets go of
  the frame (its stubs no longer prop the floor).
