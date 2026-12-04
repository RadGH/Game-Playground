# Tabard art review

**Status** — 2026-12-03 (kit v2): `review-kit/tabard-review-kit-2026-12-03b.zip`, 34.96 MB: four complete sets (Highmoor
plate + Highland Claymore on the man, Stonereach mail + Sixfold Flanged Mace on the woman, Nightjar leather + Fang Knife
on the man, Bellflower cloth + Oak Spellstaff on the woman), both bodies, the bare skin, **every piece's paint sheet with
its clay outline**, the final textures, and one Blender scene with all four (saved by 2.93; checked in 2.93 and 5.2, no
missing pictures). The importer bakes a changed sheet back onto the model. The old v1 kit (`…-2026-12-03.zip`) stays.
Why v2: the artist (Blender 4.0, Linux) could not find the helmet ("sallet" means nothing to him) and found the textures
"overlapping": a final texture is a camera projection of a 4-view paint sheet, a jumble of mirrored UV islands — a poor
thing to paint on. Now he paints on the sheets (way A) or touches up the textures (way B), and every file has a plain name.
**Play** — dev: `http://100.123.222.10:8401/avatar-3d/tabard/review/` · live (after a publish):
https://games.radgh.com/playground/avatar-3d/tabard/review/
**Next** — send the kit to the artist; import what comes back on the `art-review` branch. Sending through
games.radgh.com accounts (below, "5.") is built and tested against a local API but NOT deployed: the API change waits
for the owner's OK (rads-game-server branch `art-submissions`).
**Parked** — a live 3D preview of a changed sheet on the compare page (it would need the bake's camera framing and
the prop's mesh in the browser: the page shows the sheet beside the old one, the 3D waits for the import). Sending a JPEG
sheet through the site needs the art API's one-line JPEG check (rads-game-server branch `art-submissions`, merge into
main + deploy); until then a sheet sent there must be saved as .png (the page compares either).

A friend who paints in Photoshop and models in Blender reviews the Tabard characters. He gets a small zip of models and
textures, changes what he likes, and sends the folder back as a zip. This page shows what he changed, and a script
brings it into the repo.

## 1. Make a kit

```bash
cd avatar-3d/tabard
node tools/review-kit.mjs --version 2026-12-03b             # the default: the four sets below + both bodies + skin + sets.blend
node tools/review-kit.mjs --sets stonereach,nightjar:wpn_dagger_rondel:female   # id[:weapon[:male|female]] for the others
node tools/review-kit.mjs --warrior crownwall --weapon wpn_gsword_ridgeback_2h --sets "" --limit 9000000 --no-blend
```

- Default sets: Highmoor (plate) + Highland Claymore on the man ("the warrior"), Stonereach (mail) + Sixfold Flanged Mace
  on the woman, Nightjar (leather) + Fang Knife on the man, Bellflower (cloth) + Oak Spellstaff on the woman. Each set is
  its eight armour pieces with the weapon instead of its sword and shield (fal.ai items are left out).
- It writes `review-kit/tabard-review-kit-<version>.zip`, a `.manifest.json` copy next to it and `review-kit/latest.json`
  (what the compare page offers). The Blender scene takes the machine lock (~30 s with Blender 2.93).
- No size cap by default (owner: the 5 MB limit can go for the best result; aim under ~40 MB). `--limit <bytes>` still
  works: the first set always goes in (or the build fails), later sets whole or not at all, listed in `left`.
- Inside (`tabard-review-kit-<version>/`):

| Path | What |
|---|---|
| `README.txt` | for the artist: the two ways to paint (A: sheets, recommended; B: textures / Texture Paint, touch-ups), an index by piece |
| `CONTENTS.txt` | every piece by what it is: "Helmet (Highmoor Sallet)" → its sheet, outline, texture, model |
| `paint-sheets/<slot>_<piece>.jpg` | the Codex paint sheet (`ref/prop_<id>/paint.png`, `ref/<body>/<outfit>.png`) as JPEG q93 (PNGs would be ~47 MB for 40 sheets). Slot words: helmet_, shoulders_, belt_, bracers_, gloves-cuff_, boots-cuff_, weapon_, body_<outfit>_<body> |
| `paint-sheets/<slot>_<piece>_outline.png` | the clay render (`base.png`) moved onto where each painted figure stands (the same per-view box match as `tools/align.py`), see-through round it with a dark line: a guide layer that lies 1:1 on the sheet |
| `textures/props/<id>.png`, `textures/bodies/<body>/<outfit>.png` | the final textures (lossless PNG of the game's WebP), incl. the bare skin |
| `props/<id>.glb` | each piece; links `../textures/props/<id>.png` by name |
| `bodies/male.glb`, `female.glb` | the rigged bodies |
| `sets.blend` | the four characters, idle: the plate man with the claymore a step in front, the others beside him. Body paint = skin + each slot's boxes from its outfit texture (UV-math Mix nodes, as `composePaint` in js/tabard.js); boot cuffs under a robe left off (hideWith) |
| `manifest.json` | every file: sha1, kind, `piece` (plain name), `what`, sets, items; sheets: `source`, `sheetOf` prop / body, `prop` (the painted original, e.g. `wpn_gsword_highland` for the `_2h` copy), `rebuilds`, `outline`, `textures`; textures and models: `sheet`. Each sheet also has an `alt` row for the same name as .png (not in the zip), so either comes back |

- The scene is saved by **Blender 2.93** (`C:/Program Files/Blender Foundation/Blender 2.93`), else the newest 5.x: a 5.x file
  reads as "not a blend file" in 4.x. Check a kit with
  `blender -b <kit>/sets.blend --python tools/blender/tb_review_check.py -- out.png` (prints every picture and whether it is
  found, the characters, renders one look). Shot: `shots/review-tool/blender_sets_scene.png`.
- Download it from the dev server: `http://100.123.222.10:8401/avatar-3d/tabard/review-kit/` (or the live page once published).

**Git:** kit zips are committed (`review-kit/.gitattributes` marks them binary). The v1 kit is kept beside v2 (owner).

## 2. Send it

Send him the zip (or the download link on the review page). His README.txt explains both ways to paint, Blender, what he
may change, and how to send it back. In short: paint on the sheets (keep every figure inside its outline: each view is
projected back by position, so a changed silhouette does not change the model) or touch up the textures; save with the
same name (a sheet as .jpg or .png); meshes are allowed if bone names and skinning stay; zip the folder back.

## 3. Check what comes back

Open the review page and drop his zip. Everything stays in the browser.
- **What changed**: each changed file (by sha1 against the manifest), with warnings — size changed, alpha lost, bones
  renamed ("this won't animate"), a file the game does not have, a body painting changed outside the armour boxes it
  is used for (those spots never show in the game). Unchanged files and files he left out are only counted.
- **Paint sheets** (kit v2): compared with the Codex sheet on the site (`ref/…png`) with the same side by side / Changes /
  Wipe views; a note says sheets are projected onto the model after the owner approves, so the 3D view shows the old
  texture for those pieces until then. A sheet AND its texture both changed: both get a warning (the sheet wins).
  Outlines are only guides. No live 3D preview of a sheet (see Parked).
- **Texture**: side by side, **Changes** (changed pixels red over the dimmed original), **Wipe** (a slider), close-up on
  the changed area or the whole picture.
- **Mesh**: triangles, points, size and bones, old vs new.
- **3D**: the left character uses the site's files, the right one the same look with his files swapped in
  (`createTabard({ assetOverrides })`). Changed pieces glow (a pulsing orange; on a body painting only where pixels
  changed), **Only changed pieces** hides the rest, **A / B** shows one character on the same spot and switches. Body,
  set, motion, turn, zoom.
- **Download changed files** (a zip with only his changed files + the manifest + a summary) or **Copy a summary** —
  hand either to Claude.

## 4. Import it

Never on chibi26 directly: use the `art-review` branch in its own worktree (other helpers work in this tree).

```bash
git worktree add ../playground-art-review art-review      # once (from the playground repo)
cd ../playground-art-review/avatar-3d/tabard
node tools/review-import.mjs ~/Downloads/his-kit.zip --dry   # what it would change
node tools/review-import.mjs ~/Downloads/his-kit.zip         # apply + tools/qa.sh (≈6 min, dev server 8401 up)
git add -- models ref && git commit -m "Tabard: art review from <name> (kit <date>)"   # ref/: his sheets + ref/handpainted
```

- **Paint sheets** → written as PNG over the Codex sheet (`ref/prop_<id>/paint.png`, `ref/<body>/<outfit>.png`; a copy in
  `ref/handpainted/sheets/`), then the projection bake runs for that piece: `tools/review-rebake.sh prop <id> <trims> [align
  flags]` (align.py → `tb_prop.py bake` → `tb_trim.py` for the `_2h` copies → banner_hide) or `body <body> <outfit>`
  (align.py → `tb_bake.py` → head_clean → robe_paint → seam_clean → that outfit's WebP only). It prints what was rebaked.
  A sheet whose pixels match the original (a re-save) is skipped; one sent as both .jpg and .png uses the .png; `--no-bake`
  writes the sheet and prints the command. The bake's `build/` inputs (gitignored) are copied from the main checkout when
  the worktree has none. Since his sheet IS the source now, later rebuilds (rebuild-body.sh, bake-props.sh) keep it;
  `--reapply` skips sheet entries.
- **Sheet + texture of the same piece both changed:** the sheet wins; the texture / model is listed under "WARNING … NOT used".
- Body paintings → `models/<body>/<outfit>.webp` (WebP q88 at the original size, as `tools/publish.py` writes them);
  prop paintings → re-embedded in `models/props/<id>.glb` (WebP q85, alpha kept); a reshaped prop → its .glb with the
  pictures embedded; a body .glb → `models/<body>.glb` (refused if bones are missing or renamed).
- A file that changed in the repo since the kit was made is refused (someone repainted it meanwhile); `--force` takes
  his version anyway. The importer refuses to write on chibi26 / main / stable unless `--here`.
- His files are kept as they came in `ref/handpainted/` with a log (`ref/handpainted/applied.json`): the pipeline
  re-bakes paintings from the Codex sheets (`tools/rebuild-body.sh`, `tools/bake-props.sh`) and would undo a hand repaint.
  After any such rebuild run `node tools/review-import.mjs --reapply`.
- Look at it in the dressing room (`?set=highmoor`), then merge `art-review` into chibi26 when happy.

## 5. Sending through games.radgh.com (accounts, no email)

- **The artist**, signed in with a games.radgh.com account (the account button at the top of the page), drops his zip,
  then **Send to the owner**: a note, and **Credit** — "Credit me as" (defaults to his username), an optional GitHub
  username (used only for the GitHub noreply address, so commits show on his profile; his email is never used), and
  "I'm happy to be credited publicly" (on by default). The credit is kept on his account for next time. Only the changed
  files + the kit list go up (a small zip built in the page). **Your sends** lists each send: Waiting for the owner,
  Approved or Not used, with the owner's comment. Signed out, the page compares exactly as before.
- **The server** (rads-game-server `api/src/art.js`, docs/API.md "Art submissions") keeps only kit files that differ from
  the kit's manifest and that this account has not sent before; each file is stored once by its sha1, whoever sends it.
  Limits: zip ≤ 10 MB, 10 sends a day, 100 MB per account, 2 GB in all; unsafe zips are refused.
- **The owner**: games.radgh.com/admin/ → **Art submissions** (waiting first): who, when, note, how many files, credit;
  **Open in the compare page** loads the send from the server into this page (`?submission=<id>`, with Approve / Reject
  and a comment right there too); or Approve / Reject with a comment on the admin page. The artist sees it in his menu.
- **Bringing approved sends in** (this PC, the `art-review` worktree):
  ```bash
  cd ../playground-art-review/avatar-3d/tabard
  node tools/review-import.mjs --approved --dry       # what would change
  node tools/review-import.mjs --approved            # apply + commit each send, mark it applied, then qa.sh
  node tools/review-import.mjs --submission 12       # one send (even one still waiting: a look on the branch first)
  ```
  It reads them over `ssh rgs` from the API's internal routes on the droplet (the admin secret stays on the droplet).
  Each send becomes its own commit with the **artist as the author** — his name and GitHub noreply address
  (`<id>+<name>@users.noreply.github.com`, or `<name>@users.noreply.github.com` when the id can't be looked up), or
  `art-submission-<id>@games.radgh.com` without a GitHub name — the committer stays the usual one, the message says
  "Art by <name> (submission #id)" and ends with `Co-authored-by:` when he gave a GitHub name. If he asked not to be
  named: "Anonymous artist", no trailer. Approved + public sends go into `data/art-credits.json` (shown at the bottom
  of this page) and the Tabard README's "Art credits" list. Then merge `art-review` into chibi26 when happy.
- Local testing: `--api http://127.0.0.1:<port>` with `RGS_ADMIN_SECRET` in the environment talks to a local API instead.

## Files

| Path | What |
|---|---|
| `review/index.html`, `review/review.js`, `review/review.css` | the compare page (`window.__review` for tests, `?zip=<url>` loads a zip) |
| `review/compare.js` | zip / manifest comparison, texture diffs, mesh stats, the override files for `createTabard` |
| `js/zip.js` | zip reader (native `DecompressionStream('deflate-raw')` in the browser, zlib in Node) and writer |
| `js/glb.js` | .glb read / write, picture swap (webp / png), linked pictures out and in, mesh stats |
| `js/asset-overrides.js` | the `assetOverrides` hook createTabard uses (path → URL) |
| `tools/review-kit.mjs`, `tools/blender/tb_review_scene.py`, `tools/review_img.py`, `tools/review-lib.mjs` | the kit builder, its Blender scene, picture conversions (Pillow: sheets + outlines, PNG / WebP, diffs), shared Node helpers |
| `tools/review-rebake.sh`, `tools/blender/tb_review_check.py` | one piece's projection bake from its sheet (the importer runs it); open a kit's scene and check / render it |
| `tools/review-import.mjs` | the importer (`--dry`, `--force`, `--no-qa`, `--here`, `--reapply`; `--approved`, `--submission <id>`, `--api`, `--no-commit`, `--no-mark`); `creditFor` / `commitMessage` |
| `review/submit.js` | Send to the owner (account button, note, credit, your sends), `?submission=<id>` for the owner |
| `data/art-credits.json` | approved, public art credits (written by the importer; the page lists them) |
| `tests/review-submit.spec.js` | the send flow against a LOCAL rgs-api (`RGS_TEST_PGPORT=<port>`; skipped without it) |
| `tests/review.test.js`, `tests/review.spec.js`, `tests/review-fixture.mjs` | zip round trip, picture swaps, the hook, the kit, the importer; the page on desktop + phone; the test "returned" zip |
| `shots/review-tool/` | page shots (desktop + phone) and the Blender scene render |

## Known

- The Blender scene has no eyes or hair: the game draws them in code (face layer, hair layer). The face texture is not
  in the kit. Body sheets show painted heads; the game redraws the head as plain skin (head_clean), README.txt says so.
- Body sheet rebakes use the main checkout's `build/` body files: if the bodies were rebuilt there after the art-review
  branch was cut, the baked texture follows the newer body. Rebake on a branch that matches the main tree's bodies.
- A changed **skin** sheet rebakes only the skin texture; every outfit takes its head from the skin, so run
  `tools/rebuild-body.sh <body>` afterwards (the importer says so).
- Sending through the site: the live art API (deployed 2026-12-03) keeps only .png / .glb / .blend files; a sheet saved as
  .jpg is skipped as "invalid" there until the one-line `jpg` check (rads-game-server branch `art-submissions`) is merged
  into main and deployed. A sheet saved as .png goes through now. Dropping the zip on the page or the importer take both.
- Two-handers in the Blender scene are held the way the socket places them, not in the game's two-hand idle (that pose is
  made in code, `js/anims-stance.js`).
- The page compares with the files on the site now; if a file was repainted on the site after the kit was made, his
  untouched areas show as changes too. The importer catches this case (refuses without `--force`).
- Texture paths in the scene are relative with forward slashes (Linux / Mac). If a texture shows pink anyway: File →
  External Data → Find Missing Files, pick the kit folder.
