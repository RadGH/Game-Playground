# Guest character (unlisted)

**Status:** 2026-12-06. A friend's hand-made model (by ScottishStump, shared with his OK) on our Tabard animation library. This folder is unlisted: it is not in `data/experiments.json` and nothing links to it. It is still public on gh-pages and games.radgh.com/playground/, so treat it as unlisted, not secret.
**Play:** `guest/4u49q8dfs3/` on 8400 / 8401.
**Next:** if he sends a version with the arm fixes (see the page's "Notes for the artist"), replace `other-character.glb` and re-run the check.

## How it works

His file is skinned to an exact copy of the Tabard man's skeleton: the same 65 bones, rest turns and bind matrices. A hidden Tabard man (`createTabard` + `addAnims`) plays every clip, and each frame his bones' local turns are copied onto the guest's bones. Held items are cloned from the Tabard man's holders onto the same bones. "Grip moved to his visible hand" slides them 10 cm up the hand bone.

## Files

- `index.html`, `guest.css`, `guest.js` — the page (`window.__guest` for the check)
- `other-character.glb` — his file, unchanged (444 triangles, 512² texture embedded); `texture.png` — his texture
- `../../tests/friend-model.mjs` — screenshots (desktop + phone) and the fit check of every clip → `test-results/friend-model/`
