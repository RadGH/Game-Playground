#!/usr/bin/env bash
# Puts a trailer on https://games.radgh.com/trailers/<game>/ (Git Bash). The videos are too big for git, so they go straight to
# the droplet, into a folder the site's own build never touches. Safe to run again.   tools/trailer/upload.sh girderfall
set -euo pipefail
game="${1:?which game?}"; here="$(cd "$(dirname "$0")" && pwd)"; work="$here/../../../trailers/$game"; to="/srv/rgs/www/trailers/$game"
[[ "$game" =~ ^[a-z0-9-]+$ ]] || { echo "a game's folder name, please"; exit 1; }
ssh rgs "install -d '$to'"
scp -q "$here/$game/page/"* "$work/poster.jpg" "rgs:$to/"
# About 7 minutes per 270 MB from this PC. Each video goes up beside the live one and swaps in when its checksum matches;
# a stopped upload carries on where it left off.
for v in "$work/$game"-trailer-*.mp4; do
  n="$(basename "$v")"; sum="$(sha1sum < "$v" | cut -c1-40)"; part="$to/$n.${sum:0:8}.part"
  [[ "$(ssh rgs "sha1sum < '$to/$n' 2>/dev/null" | cut -c1-40)" == "$sum" ]] && { echo "same: $n"; continue; }
  have="$(ssh rgs "stat -c %s '$part' 2>/dev/null || echo 0")"
  tail -c +$((have + 1)) "$v" | ssh rgs "cat >> '$part'"
  [[ "$(ssh rgs "sha1sum < '$part'" | cut -c1-40)" == "$sum" ]] || { echo "$n did not arrive whole; delete $part and run again"; exit 1; }
  ssh rgs "mv '$part' '$to/$n'"; echo "sent: $n"
done
ssh rgs "chmod -R a+rX /srv/rgs/www/trailers; ls -la '$to'"
for f in "" poster.jpg style.css "$game-trailer-wide-1080.mp4"; do curl -s -o /dev/null -w "%{http_code} $f\n" -I "https://games.radgh.com/trailers/$game/$f"; done
