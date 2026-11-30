#!/usr/bin/env bash
# go-live.sh <game> [game…] — put playground games live on games.radgh.com in one go (owner 2026-11-15: "push it live,
# always do that"). The four steps used to be run by hand, and a step was sometimes missed:
#
#   1. tools/publish-stable.sh   syntax check, unit tests, each changed game's pre-publish check -> `stable` (port 8400)
#   2. tools/publish-pages.sh    the stable snapshot -> gh-pages on GitHub (only changed files upload)
#   3. rads-game-server tools/deploy.sh update playground <game…>   the droplet downloads it; each game's `updated` is stamped
#   4. commit + push the RGS repo (games.json changed)
#
# Before step 1 it checks each game has a games.json entry with a card picture (a NEW game needs both — see
# ~/claude/docs/rgs.md) and warns when the game's What's new list has nothing newer than its last release.
# Games with their own server (Thousandvale, Tumblefair, Knockabout, Roverlands, Rogueloot) have their own publish
# scripts; this refuses them and says so.
#
# Usage: tools/go-live.sh grimring            promote HEAD and ship grimring
#        tools/go-live.sh --ref <sha> farhold   promote a specific commit
#        tools/go-live.sh --check grimring      only the checks above, nothing moves
#        tools/go-live.sh --force grimring      pass --force to publish-stable (skip tests — only for failures older than the change)
set -euo pipefail
cd "$(dirname "$0")/.."
# sibling repos live next to this one (~/claude/* on the old VM, D:\playground\* on Windows)
RGS="${RGS_REPO:-$(cd .. && pwd)/rads-game-server}"

REF=HEAD; FORCE=(); GAMES=(); CHECK=0
while [ $# -gt 0 ]; do
  case "$1" in
    --ref) REF=$2; shift 2 ;;
    --force) FORCE=(--force); shift ;;
    --check) CHECK=1; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) GAMES+=("$1"); shift ;;
  esac
done
(( ${#GAMES[@]} )) || { sed -n '2,20p' "$0"; exit 2; }

# ---- checks before anything moves ----
for g in "${GAMES[@]}"; do
  node -e '
    const [slug, rgs] = process.argv.slice(1);
    const fs = require("fs");
    const all = JSON.parse(fs.readFileSync(rgs + "/games.json", "utf8")).games;
    const g = all.find(x => x.slug === slug || x.path === `prototypes/${slug}/`);
    if (!g) { console.error(`✗ ${slug}: no entry in ${rgs}/games.json. A new game needs one entry + a real 1280x720 screenshot in site/img/ (docs/rgs.md), then run this again.`); process.exit(1); }
    if (g.type !== "playground") { console.error(`✗ ${slug}: type "${g.type}" has its own publish script (see its README and docs/rgs.md deploy map).`); process.exit(1); }
    if (!fs.existsSync(rgs + "/site/" + g.image)) { console.error(`✗ ${slug}: card picture ${g.image} is missing in ${rgs}/site/.`); process.exit(1); }
    // a report button that posts to the RGS API needs the game on the API list, or every live report fails
    // (Overdrive Frame 2026-11-18: "stuck at Sending…" — the API answered No such game)
    const dir = `prototypes/${g.path.split("/")[1]}`, walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (["node_modules", "tests", "tools", "data"].includes(e.name) ? [] : walk(d + "/" + e.name)) : /\.m?js$/.test(e.name) ? [d + "/" + e.name] : []);
    const posts = new Set(); for (const f of walk(dir)) for (const m of fs.readFileSync(f, "utf8").matchAll(/\/api\/report\/([a-z0-9-]+)/g)) posts.add(m[1]);
    const allowed = (fs.readFileSync(rgs + "/api/src/reports.js", "utf8").match(/REPORT_GAMES\s*=\s*\[([^\]]*)\]/) || [, ""])[1];
    for (const p of posts) if (!allowed.includes(`\x27${p}\x27`)) { console.error(`✗ ${slug}: its report button posts to /api/report/${p}, but ${rgs}/api/src/reports.js REPORT_GAMES lacks ${p} — add it and run tools/deploy.sh update api.`); process.exit(1); }
    const cl = `prototypes/${g.path.split("/")[1]}/data/changelog.json`;
    if (!fs.existsSync(cl)) { console.error(`! ${slug}: no ${cl} — every published game needs a What\x27s new list.`); process.exit(0); }
    const list = JSON.parse(fs.readFileSync(cl, "utf8"));
    const entries = Array.isArray(list) ? list : (list.entries || list.updates || []);
    const newest = entries.map(e => String(e.date || e.id || "")).sort().pop() || "";
    const last = String(g.updated || "").slice(0, 10);
    if (newest.slice(0, 10) < last) console.error(`! ${slug}: What\x27s new has nothing since ${last} — add a player-language entry if players will notice this release.`);
    console.log(`✓ ${slug}: listed as "${g.title}" (${g.category === "playable" ? "Playable" : "Prototype"})`);
  ' "$g" "$RGS"
  # A game whose own server release is built from an ALLOW list (rads-game-server server/rgs `update_<game>`): every
  # file that server imports must be on the list, or the droplet refuses to start it and rolls back (Oathwild
  # 2026-11-30: terrain.js began importing housekit/). Checked here in a second, before anything moves.
  allow="$(awk -v fn="update_${g//-/_}()" 'index($0, fn) == 1 {f = 1} f && /local ALLOW=\(/ {sub(/.*local ALLOW=\(/, ""); sub(/\).*/, ""); print; exit} f && /^}/ {exit}' "$RGS/server/rgs")"
  if [ -n "$allow" ]; then
    allow="${allow//\$g/prototypes/$g}"
    entry="$(node -e 'const s = (JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).scripts || {}).start || ""; console.log((s.match(/node\s+(\S+)/) || [])[1] || "")' "prototypes/$g/package.json" 2>/dev/null || true)"
    if [ -n "$entry" ] && ! out="$(node tools/server-imports.mjs "prototypes/$g/$entry" --allow "$allow")"; then
      echo "✗ $g: its server imports files the droplet release leaves out — add their folders to ALLOW in update_${g//-/_} ($RGS/server/rgs):"
      echo "$out" | sed 's/^/    /'; exit 1
    fi
    [ -n "$entry" ] && echo "✓ $g: every file its server imports is in the release"
  fi
done

[ "$CHECK" = 1 ] && exit 0

# ---- 1-2: stable, then GitHub Pages ----
T0=$SECONDS; STEPS=()
tools/publish-stable.sh "${FORCE[@]}" "$REF"; STEPS+=("checks + stable $((SECONDS - T0)) s"); T=$SECONDS
tools/publish-pages.sh; STEPS+=("GitHub Pages $((SECONDS - T)) s"); T=$SECONDS

# ---- 3: the droplet ----
SLUGS=()
for g in "${GAMES[@]}"; do
  SLUGS+=("$(node -e 'const [s, r] = process.argv.slice(1); const g = JSON.parse(require("fs").readFileSync(r + "/games.json", "utf8")).games.find(x => x.slug === s || x.path === `prototypes/${s}/`); console.log(g.slug)' "$g" "$RGS")")
done
( cd "$RGS" && tools/deploy.sh update playground "${SLUGS[@]}" )
# a playground game with its own co-op room server (games.json "server": { unit, port, ws }) gets that rebuilt too
for s in "${SLUGS[@]}"; do
  if node -e 'const [s, r] = process.argv.slice(1); const g = JSON.parse(require("fs").readFileSync(r + "/games.json", "utf8")).games.find(x => x.slug === s); process.exit(g?.server?.unit ? 0 : 1)' "$s" "$RGS"; then
    echo "== $s: its room server"; ssh -o ServerAliveInterval=30 "${RGS_HOST:-rgs}" "rgs update $s"
  fi
done

# ---- 4: record it ----
if ! git -C "$RGS" diff --quiet -- games.json; then
  git -C "$RGS" add games.json
  git -C "$RGS" commit -q -m "games.json: ${SLUGS[*]} updated (go-live)"
  git -C "$RGS" push -q origin HEAD
  echo "== RGS repo committed and pushed"
fi
STEPS+=("droplet + record $((SECONDS - T)) s")
echo
# quick automatic look at the live site: every page answers 200 (a blank-screen bug still needs a real browser)
BAD=0
for s in "${SLUGS[@]}"; do
  code="$(curl -sL -o /dev/null -m 20 -w '%{http_code}' "https://games.radgh.com/$s/" || echo 000)"
  [ "$code" = 200 ] && echo "LIVE: https://games.radgh.com/$s/" || { echo "!! https://games.radgh.com/$s/ answered $code"; BAD=1; }
done
[ "$BAD" = 0 ] || exit 1
# the browser look, automated: each live page in headless Chromium on a desktop and a phone, page errors + failed
# module loads reported, screenshots in test-results/live-look/ (look at them). SKIP_LOOK=1 skips it.
T=$SECONDS
if [ "${SKIP_LOOK:-0}" != 1 ]; then
  node tools/live-look.mjs "${SLUGS[@]}" || BAD=1
  node tools/live-look.mjs "${SLUGS[@]}" --phone || BAD=1
  STEPS+=("browser look $((SECONDS - T)) s")
fi
echo "== go-live took $((SECONDS - T0)) s (${STEPS[*]/%/;})"
[ "$BAD" = 0 ] || { echo "!! a live page threw or failed to load a module (above) — fix it before saying it's done"; exit 1; }
echo "Live, checked in a browser on desktop + phone. Glance at the screenshots in test-results/live-look/ before saying it's done."
