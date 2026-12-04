# Art review — bringing an artist's changes into Tabard

This branch (`art-review`) is where returned art lands first. It starts from `chibi26`; returned textures and models
are applied and committed here, looked at, and merged into `chibi26` when they are good. Nothing here is applied to
`chibi26` directly (other helpers work there).

Full detail: `avatar-3d/tabard/review/README.md`. The artist's own instructions are `README.txt` inside the kit zip.

## The loop

1. **Make a kit** — `cd avatar-3d/tabard && node tools/review-kit.mjs` (≤ 5 MB: both bodies, the Highmoor plate warrior
   with the Highland Claymore, PNG paintings, a Blender scene, a manifest of sha1s). It lands in `review-kit/`; the
   review page offers it for download.
2. **He changes things** in Photoshop (the PNGs, same size and names) and Blender (meshes, keeping bone names and
   skinning), and either sends the zip back by hand or presses **Send to the owner** on the review page while signed
   in with a games.radgh.com account (with a note and how he'd like to be credited).
3. **Look** — the review page (`/playground/avatar-3d/tabard/review/`): drop the zip, or open his send from
   games.radgh.com/admin/ → **Art submissions** → "Open in the compare page". Changed textures beside the originals
   (changes highlighted, wipe), mesh and bone checks, two characters side by side with his files glowing.
   Approve or reject with a comment (he sees it on the page).
4. **Apply here** (this branch, in its own worktree — never in the shared chibi26 tree):
   ```bash
   git worktree add ../playground-art-review art-review          # once, from the playground repo
   cd ../playground-art-review && git merge chibi26              # bring the branch up to date first
   cd avatar-3d/tabard
   node tools/review-import.mjs --approved --dry                 # sends approved on games.radgh.com: what would change
   node tools/review-import.mjs --approved                       # apply, one commit per send, mark applied, qa.sh
   node tools/review-import.mjs path/to/his-kit.zip              # a zip he sent by hand (then commit yourself)
   ```
   The importer converts his files back the way the game ships them — body paintings to `models/<body>/<outfit>.webp`
   (WebP q88, original size), prop paintings re-embedded into `models/props/<id>.glb` (WebP q85, alpha kept), reshaped
   props and bodies to their `.glb` (bodies only when every bone is still there) — keeps his originals in
   `ref/handpainted/` with a log, refuses a file that changed in the repo since the kit was made (`--force` overrides),
   refuses to write on chibi26 / main / stable, and runs `tools/qa.sh` at the end (`--no-qa` skips).
5. **Credit** — each send pulled from games.radgh.com is its own commit with **the artist as the author**: his name and
   GitHub noreply address (`<id>+<name>@users.noreply.github.com`; plain `<name>@users.noreply.github.com` when the id
   can't be looked up), or `art-submission-<id>@games.radgh.com` when he gave no GitHub name. The committer stays the
   usual one. The message says "Art by <name> (submission #id)" and ends with a `Co-authored-by:` line when he gave a
   GitHub name. If he asked not to be named: "Anonymous artist", no trailer, not listed. Approved + public sends go into
   `avatar-3d/tabard/data/art-credits.json` (shown on the review page) and the Tabard README's "Art credits".
   For a zip sent by hand, commit with `git commit --author="Name <address he gave>"` only if he gave that address.
6. **Look again** in the dressing room (`avatar-3d/tabard/?set=highmoor`), on both bodies, then merge into chibi26:
   ```bash
   cd <the chibi26 tree> && git merge --no-ff art-review
   ```
7. **After any rebuild** (`tools/rebuild-body.sh`, `tools/bake-props.sh`), which re-bakes paintings from the Codex
   sheets and would undo a hand repaint: `node tools/review-import.mjs --reapply`.

## Sending through games.radgh.com — where things live

- The API (rads-game-server `api/src/art.js`, docs/API.md "Art submissions"): only files that differ from the kit and
  that the account has not sent before are kept, each stored once by sha1 in `/var/lib/rgs/art` on the droplet.
- The importer reads approved sends over `ssh rgs` from the API's internal routes on the droplet (the admin secret
  never leaves the droplet).
- As of 2026-12-03 this API part is on rads-game-server branch `art-submissions` and NOT deployed; until the owner
  deploys it, the Send card says sending is not switched on yet, and comparing works as before.
