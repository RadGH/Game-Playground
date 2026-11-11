#!/usr/bin/env bash
# Restart the Rogueloot DEV server (working tree) on 8581 / https 8583. Tracks the process by a pid file, so it never
# matches its own command line (a `pkill -f` on the server's arguments kills the shell that runs it).
cd "$(dirname "$0")/.."
PIDF=.data/dev.pid; mkdir -p .data
[[ -f $PIDF ]] && kill "$(cat $PIDF)" 2>/dev/null; sleep 0.4
for p in $(ss -ltnp 2>/dev/null | grep -E ':(8581|8583) ' | grep -oE 'pid=[0-9]+' | cut -d= -f2 | sort -u); do kill "$p" 2>/dev/null; done; sleep 0.3
setsid nohup node server/main.mjs --port 8581 --https-port 8583 > .data/dev.log 2>&1 &
echo $! > $PIDF
for _ in $(seq 1 20); do curl -fsS -m 1 http://127.0.0.1:8581/healthz >/dev/null 2>&1 && { echo "dev up (pid $(cat $PIDF))"; exit 0; }; sleep 0.25; done
echo "dev did not come up"; tail -5 .data/dev.log; exit 1
