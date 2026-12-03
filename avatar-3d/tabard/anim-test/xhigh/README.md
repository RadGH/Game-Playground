# Tabard animation test (xhigh helper)

**Status** — 2026-12-02 effort test. Chibi 2.6 weapon clips ported to both Tabard bodies through Tabard's own runtime,
plus a new grounded run. Nothing in Tabard itself changed; nothing is live.
**Play** — `http://localhost:8401/avatar-3d/tabard/anim-test/xhigh/` (body, clip, slow-motion chips; drag to orbit).
**Next** — owner look at the pictures; if kept, move `retarget.js` next to `js/tabard.js` and give Tabard an off-hand
blade slot and a drawn bow string of its own.
**Parked** — two-handed axes (only the greatsword is set up), a run that changes stride with speed.

## What is here

| Clip | From | Holding |
|---|---|---|
| `xh_twohand` | Chibi `twinSlam` (its two-hander attack) | Wraith greatsword (fal) on Tabard's pole grip, left fist on the handle |
| `xh_dual`, `xh_dual_r`, `xh_dual_l` | Chibi `dualCross`, `dualSlashR`, `dualSlashL` | an arming sword in each hand (the left on the right socket, mirrored) |
| `xh_bow` | Chibi `shoot` (timing and stance), re-timed to 1.7 s with a real hold | Horn Recurve (fal) on `palm_l`; its painted string swapped for one the hand draws, plus an arrow |
| `xh_run` | new | — (the library run stays as it was) |

`retarget.js` builds the clips per body (works in node too: `node --import ./tools/three-hook.mjs tools/node-check.mjs`);
`addAnimTestClips(t, { loadScene, sockets })` adds them to a `createTabard` instance and wraps `t.play` / `t.update`
(calm fades out while a test clip plays). `extras.js`: left-hand sword, drawn bow string + arrow. `tools/sheets.mjs`
renders the pictures, `tools/measure.mjs` writes `result.json` (both use the real page and runtime, 120 samples/s).

## How the retarget works (short)

1. Chibi's own baked clip is sampled; every Chibi bone rests at identity, so its world rotation is its turn from rest.
2. Mirrored through x = 0: Chibi's "R" arm sits at +X, which is the character's anatomical left; Tabard's hand_r is at -X.
3. Tabard bone = (mirrored Chibi turn) × Tabard-in-Chibi's-rest-pose (T-pose arms turned down, palms in). Chest turn
   spread over three spine bones, head over neck + head. Torso, head, legs, hip drop toned down per clip.
4. Feet planted with leg IK where the first frame puts them (Chibi's hip twist slides them); hips drop if a leg can't reach.
5. Weapons: Chibi's ball-hands hold blades along the forearm or out past the little finger — no fist can. Two-hander:
   the wrist is read as forearm twist + a remapped wrist tilt + edge roll; the left fist is the right one mirrored through
   the blade's plane one hand-width up the handle; the weapon slides (both arms IK) so the left can reach and the pommel
   clears the belly. Dual: Chibi's blade direction is kept exactly and the forearm swings at the elbow until a fist can
   hold it; blades and fists are pushed out of the head and chest. Wrist and forearm turns are rate-limited per key
   (Chibi's blade passing the forearm line flipped them within one frame).
6. Bow: Chibi's archer stands square-on with the bow shoulder turned away — a 25 cm draw on a tall body. Kept its timing
   and stance, turned the trunk side-on, arms by IK: arrow line from the mouth corner along the facing direction.
7. Run: planned on the ground at 3.2 m/s, made in place; the planted ball slides back at exactly that speed, the swing
   foot leaves and meets the ground at ground speed (no skating), heel folds up behind, lands flat and low.

Pictures: `twohand.png`, `twohandgrip.png`, `dual.png`, `dualgrip.png`, `dualcuts.png`, `bow.png`, `run.png`,
`run-compare.png`. Numbers and honest notes: `result.json`.
