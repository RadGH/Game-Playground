# Guest character (unlisted)

**Status:** 2026-12-06. A friend's hand-made model (by ScottishStump, shared with his OK) on our Tabard animation library. This folder is unlisted: it is not in `data/experiments.json` and nothing links to it. It is still public on gh-pages and games.radgh.com/playground/, so treat it as unlisted, not secret.
**Play:** `guest/4u49q8dfs3/` on 8400 / 8401.
**Next:** if he sends a version with the arm fixes (see the page's "Notes for the artist"), replace `other-character.glb` and re-run the check.

## How it works

His file is skinned to an exact copy of the Tabard man's skeleton: the same 65 bones, rest turns and bind matrices. A hidden Tabard man (`createTabard` + `addAnims`) plays every clip, and each frame his bones' local turns are copied onto the guest's bones. Held items are cloned from the Tabard man's holders onto the same bones. "Grip moved to his visible hand" slides them 10 cm up the hand bone.

## Feedback and new versions (2026-12-06)

`send.js` adds two cards. **Tell Radley what you see** posts to games.radgh.com `/api/report/general` with page
`guest-4u49q8dfs3` and kind `feedback`. The page's state (clip, moment, held item, toggles) goes with it, plus an
optional picture of the stage (JPEG ≤ 400 kB). No account is needed. It lands in the admin report inbox. **Send a new
version** needs a free games.radgh.com account (shared sign-in box, QR from a phone). It takes a .zip only: .7z / .rar
are refused here with a friendly line. It posts to `/api/art/submissions` with project `guest`, and the upload shows
on the admin page's Art submissions tab as a "Guest model" card with download links. Server rules:
rads-game-server `api/src/guest.js`, docs/API.md "Guest uploads".

## Files

- `index.html`, `guest.css`, `guest.js` — the page (`window.__guest` for the check); `send.js` — feedback + new version
- `other-character.glb` — his file, unchanged (444 triangles, 512² texture embedded); `texture.png` — his texture
- `../../tests/friend-model.mjs` — screenshots (desktop + phone), the fit check of every clip, and `send` (both cards against a mocked API) → `test-results/friend-model/`
