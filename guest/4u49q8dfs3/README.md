# Guest character (unlisted)

**Status:** 2026-12-10. A friend's hand-made model (by ScottishStump, shared with his OK) on our Tabard animation library. Two versions are on the page: **New (10 Dec)** is the default, and **Old (6 Dec)** is kept for comparison (`?v=1` / `?v=2`). His new mask and right glove are separate items that he, the Tabard man and the Tabard woman can wear. They are **off by default on him**, because both of his bodies still have their own hood and right gauntlet; the items are near copies of those parts, 1-2 cm further out (`?mask=1`, `?glove=1`). This folder is unlisted: it is not in `data/experiments.json` and nothing links to it. It is still public on gh-pages and games.radgh.com/playground/, so treat it as unlisted, not secret.
**Play:** `guest/4u49q8dfs3/` on 8400 / 8401. Deep links: `?v=1|2`, `?beside=man|woman|both`, `?mask=1`, `?glove=1`.
**Next:** if he sends a mouth texture (TextureMouthTest.png is the same picture as before), add a "Mouth test" texture toggle. If he sends a version with toe-cap feet or shared joint weights (see the page's "Notes for the artist"), add it as v3 and re-run the check.

## How it works

Both versions are skinned to the Tabard man's 65 bones, which have the same names. A hidden Tabard man (`createTabard` + `addAnims`) plays every clip. Each frame, every guest bone is placed so that its skinning matrix equals the Tabard man's for the same bone (`boneCopy` in guest.js: his model-space matrix = ours · inverse(our bind) · his bind). With equal bind matrices (v1), that is the old one-for-one copy. v2 "reparented the bones": the root bone's -90° X turn moved into the pelvis, so `root` now rests level with an identity bind matrix, and `pelvis` rests at (0, 0.949, -0.043) with the turn built in. The other 63 bones keep our bind matrices. Copying local turns one for one would still look right (no vertex follows `root`), but the matrix copy holds for any re-rested skeleton. `measure().boneError` checks it every frame of the fit check.

Held items are cloned from the Tabard man's holders onto the same bones on the guest. "Grip moved to his visible hand" slides them up the hand bone by the distance between his drawn fist and ours. **Beside him** adds a visible Tabard man, a Tabard woman, or both. The woman is a second `createTabard({ body: 'female' })`, built the first time she is shown; she plays and holds whatever he does. The mask and glove are re-bound to the wearer's bones by name, with the item's own bind matrices, so they ride that body's head and right arm. Under the mask, a Tabard character's hair and beard are left off with `setLook`, as Tabard does under a full helm. Tabard's data is not changed.

## What changed in his model (v1 → v2)

| | v1 (6 Dec) | v2 (10 Dec) |
|---|---|---|
| Triangles / corners | 444 / 472 | 652 / 728 |
| Pieces (all on one bone each) | 34 | 64 |
| Fingertip reach from the middle (ours 0.92 m) | 1.02 m | 0.84 m (forearm ends 2 cm past the wrist, was 15 cm) |
| Fit check, all 139 clips | worst one-frame vertex jump 2.2× ours (poleSpin 82 cm) | 1.3× ours, the same as ours within 3 cm |
| Bones that move him | 18: neck_01, foot_l/r … | 18: spine_03 (collar) in place of neck_01; ball_l/r (whole shoe) in place of foot_l/r |
| Skeleton | ours exactly | root level (identity bind), its turn moved into pelvis; the other 63 bones are ours |
| Texture | 512² embedded | the same picture, byte for byte |

**Mask** (`other-mask.glb`): 60 triangles in 6 pieces, hood + face plate on `Head` (32 corners) and a collar on `spine_03` (26 corners). **Glove** (`other-glove.glb`): 48 triangles in 2 pieces, a gauntlet on `lowerarm_r` (26) and a block fist on `hand_r` (23). It is a **right** glove: every corner is weighted to a `_r` bone, and it sits on the right side (x -0.40 to -0.85 m). It is **not mirrored**. Both of his bodies have only the right arm painted as a gauntlet, so one glove is the design. Fit (`node tests/friend-model.mjs report`, 139 clips; `itemFit` checks each item piece only against body corners on the same part). On **v2** both items stay exactly put (drift 0 cm in every clip): they ride the same bones as his body. On **v1**, the mask's collar rides `spine_03` while v1's neck rides `neck_01`, so the collar slides up to 13 cm against his neck in bow / attack (the mask was made for v2). On the **Tabard man / woman**, the mask moves at most 6 / 4.5 cm against the nearest neck corner (bow draw), and the glove up to 11 / 13 cm. That glove figure is the Tabard fingers opening and closing under the block fist (death, roll), not the glove coming loose. The screenshots of bow, roll and death show nothing floating. What does show through: on the woman, a patch of her ear at the side of the mask and her relaxed fingertips under the fist; on the man, a thin sliver of the face plate's edge from behind. The poke counts in report.json are rough (the item shells are open), so judge them by the close-ups.

**TextureMouthTest.png** is byte-identical to `texture.png` (and to the picture inside all four .glb's), so there is no separate mouth test to show. It was not copied again.

## Feedback and new versions (2026-12-06)

`send.js` adds two cards. **Tell Radley what you see** posts to games.radgh.com `/api/report/general` with page
`guest-4u49q8dfs3` and kind `feedback`. The page's state (version, items, clip, moment, held item, toggles) goes with it,
plus an optional picture of the stage (JPEG ≤ 400 kB). No account is needed. It lands in the admin report inbox. **Send a new
version** needs a free games.radgh.com account (shared sign-in box, QR from a phone). It takes a .zip only: .7z / .rar
are refused here with a friendly line. It posts to `/api/art/submissions` with project `guest`, and the upload shows
on the admin page's Art submissions tab as a "Guest model" card with download links. Server rules:
rads-game-server `api/src/guest.js`, docs/API.md "Guest uploads".

## Files

- `index.html`, `guest.css`, `guest.js`: the page (`window.__guest` for the check). `send.js`: feedback + new version.
- `other-character-v1.glb`: his first file, unchanged (was `other-character.glb`). `other-character-v2.glb`: his OtherBody.glb (2026-12-10), unchanged.
- `other-mask.glb`, `other-glove.glb`: his OtherMask.glb and OtherHand.glb (2026-12-10), unchanged. `texture.png`: his texture (= TextureMouthTest.png).
- His .fbx copies stay in the inbox (`D:\playground\inbox\stump-2026-12-10\`), not here.
- `../../tests/friend-model.mjs`: screenshots (desktop + phone, close-ups of the items on all three), the fit check of every clip for both versions with and without the items, and `send` (both cards against a mocked API). Output goes to `test-results/friend-model/`.
