#!/usr/bin/env bash
# Puts a trailer on https://games.radgh.com/trailers/<game>/ (Git Bash). The videos are too big for git, so they go straight to
# the droplet, into a folder the site's own build never touches. Safe to run again.   tools/trailer/upload.sh girderfall
set -euo pipefail
game="${1:?which game?}"; here="$(cd "$(dirname "$0")" && pwd)"; work="$here/../../../trailers/$game"; to="/srv/rgs/www/trailers/$game"
[[ "$game" =~ ^[a-z0-9-]+$ ]] || { echo "a game's folder name, please"; exit 1; }
ssh rgs "install -d '$to'"
scp -q "$here/$game/page/"* "$work/poster.jpg" "$work/$game"-trailer-*.mp4 "rgs:$to/"
ssh rgs "chmod -R a+rX /srv/rgs/www/trailers; ls -la '$to'"
for f in "" poster.jpg style.css "$game-trailer-wide-1080.mp4"; do curl -s -o /dev/null -w "%{http_code} $f\n" -I "https://games.radgh.com/trailers/$game/$f"; done
