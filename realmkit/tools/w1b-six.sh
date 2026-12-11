#!/bin/sh
# Realm Kit W1b: the six worlds' numbers and maps (seeds 1-6, 32 km), three at a time. realmkit/tools/w1b-six.sh <out dir>
OUT=${1:-test-results/realmkit/w1b/after}
mkdir -p "$OUT"
for s in 1 2 3; do node realmkit/tools/w1b-stats.mjs --seed $s --out "$OUT" --json "$OUT/seed$s.json" > /dev/null & done; wait
for s in 4 5 6; do node realmkit/tools/w1b-stats.mjs --seed $s --out "$OUT" --json "$OUT/seed$s.json" > /dev/null & done; wait
for s in 1 2 3 4 5 6; do node -e "const j=require('./$OUT/seed$s.json');console.log(j.seed,j.preset,'land',j.land,'sea',j.sea,'lakes',j.lakes.n,JSON.stringify(j.lakes.km2.slice(0,5)),'islets',j.islets,'coast',j.coastKm,'range',JSON.stringify(j.range),'high',j.high,'flat',j.flat,'reg',JSON.stringify(j.regions),'boat',JSON.stringify(j.boat),'falls',JSON.stringify(j.falls),'ms',j.ms)"; done
