# Tabard art review

**Status** — 2026-12-03: first kit built (`review-kit/tabard-review-kit-2026-12-03.zip`, 4.99 MB: both bodies, the Highmoor
plate warrior with the Highland Claymore, a ready Blender scene). The compare page works on desktop and phone.
**Play** — dev: `http://100.123.222.10:8401/avatar-3d/tabard/review/` · live (after a publish):
https://games.radgh.com/playground/avatar-3d/tabard/review/
**Next** — send the kit to the artist; import what comes back on the `art-review` branch. Sending through
games.radgh.com accounts (below, "5.") is built and tested against a local API but NOT deployed: the API change waits
for the owner's OK (rads-game-server branch `art-submissions`).
**Parked** — more sets in the same zip (each set's two body paintings are ~2.3 MB as PNG, so only the warrior fits in 5 MB:
make a second kit per set instead, see below).

A friend who paints in Photoshop and models in Blender reviews the Tabard characters. He gets a small zip of models and
textures, changes what he likes, and sends the folder back as a zip. This page shows what he changed, and a script
brings it into the repo.

## 1. Make a kit

```bash
cd avatar-3d/tabard
node tools/review-kit.mjs                     # the default: Highmoor plate warrior + Highland Claymore (+ Blender scene)
node tools/review-kit.mjs --warrior crownwall --weapon wpn_gsword_ridgeback_2h
node tools/review-kit.mjs --warrior stonereach --weapon mace_thornhead --out review-kit/stonereach-kit.zip
node tools/review-kit.mjs --sets nightjar,bellflower --limit 9000000 --no-blend   # bigger kit with more sets
```

- It writes `review-kit/tabard-review-kit-<date>.zip`, a `.manifest.json` copy next to it, and `review-kit/latest.json`
  (what the compare page offers for download). The Blender scene takes the machine lock (about a minute).
- Hard limit `--limit` (default 5,000,000 bytes). The warrior always goes in (or the build fails); extra `--sets` go in
  whole or not at all, and the script prints what it left out. Today one plate set + bodies + scene is 4.99 MB.
- Inside: `bodies/male.glb` + `female.glb` (rigged and skinned, as the game loads them), `body-paintings/<body>/<outfit>.png`
  (lossless PNG of the WebP the game uses), `props/<id>.glb` + `props/<id>.png` (the prop's painting taken out of the
  .glb and linked by name, so a Photoshop save shows in Blender at once), `warrior.blend` (the man in the set, idle clip,
  every piece on its bone, textures linked relatively), `manifest.json` (every file's sha1, what it is, which set and item
  ids), `README.txt` for the artist.
- Download it from the dev server: `http://100.123.222.10:8401/avatar-3d/tabard/review-kit/` (or from the live page once
  published).

**Git:** the kit zip is committed (one ~5 MB binary; `review-kit/.gitattributes` marks zips binary). Delete the old zip
when you commit a new one, so the repo carries one kit at a time; the publish snapshot takes it from git.

## 2. Send it

Send him the zip (or the download link on the review page). His README.txt explains Blender, what he may change, and how
to send it back. In short: paint over the PNGs at the same size and name; meshes are allowed if bone names and skinning
stay; zip the folder back (only the changed files are needed).

## 3. Check what comes back

Open the review page and drop his zip. Everything stays in the browser.
- **What changed**: each changed file (by sha1 against the manifest), with warnings — size changed, alpha lost, bones
  renamed ("this won't animate"), a file the game does not have, a body painting changed outside the armour boxes it
  is used for (those spots never show in the game). Unchanged files and files he left out are only counted.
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
git add -- models ref/handpainted && git commit -m "Tabard: art review from <name> (kit <date>)"
```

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
| `tools/review-kit.mjs`, `tools/blender/tb_review_scene.py`, `tools/review_img.py`, `tools/review-lib.mjs` | the kit builder, its Blender scene, picture conversions (Pillow), shared Node helpers |
| `tools/review-import.mjs` | the importer (`--dry`, `--force`, `--no-qa`, `--here`, `--reapply`; `--approved`, `--submission <id>`, `--api`, `--no-commit`, `--no-mark`); `creditFor` / `commitMessage` |
| `review/submit.js` | Send to the owner (account button, note, credit, your sends), `?submission=<id>` for the owner |
| `data/art-credits.json` | approved, public art credits (written by the importer; the page lists them) |
| `tests/review-submit.spec.js` | the send flow against a LOCAL rgs-api (`RGS_TEST_PGPORT=<port>`; skipped without it) |
| `tests/review.test.js`, `tests/review.spec.js`, `tests/review-fixture.mjs` | zip round trip, picture swaps, the hook, the kit, the importer; the page on desktop + phone; the test "returned" zip |
| `shots/review-tool/` | page shots (desktop + phone) and the Blender scene render |

## Known

- The Blender scene has no eyes or hair: the game draws them in code (face layer, hair layer). The face texture is not
  in the kit.
- Two-handers in the Blender scene are held the way the socket places them, not in the game's two-hand idle (that pose is
  made in code, `js/anims-stance.js`).
- The page compares with the files on the site now; if a file was repainted on the site after the kit was made, his
  untouched areas show as changes too. The importer catches this case (refuses without `--force`).
- Blender stores the linked texture paths with `\` on Windows. Blender on a Mac should still find them; if a texture shows
  pink, use File → External Data → Find Missing Files and pick the kit folder.
