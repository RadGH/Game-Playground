// Deepmark round D11 — act 3's packs (tests/act2-pack-sim.mjs --act 3): along every High Barrens zone's road, every class at
// the zone's first level, in the gear a player has by then, beats at least two packs in three one at a time; a zone is no
// walkover (its winners average under 95 % health left, and some class falls somewhere in it); and the packs ask few draughts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAct2PackSim } from './act2-pack-sim.mjs';

test('act 3\'s packs: beatable by every class, not a walkover, few draughts (5 zones x 8 classes, 2 road plans)', async () => {
  const r = await runAct2PackSim({ seeds: 2, act: 'act3' });
  const zones = [...new Set(r.map(v => v.zone))];
  assert.deepEqual(zones, ['windscour', 'rimewood', 'glassbarrens', 'stonewood', 'cinderscar']);   // (round D12: the second half too)
  for (const z of zones) {
    const rows = r.filter(v => v.zone === z);
    for (const v of rows) {
      assert.ok(v.won / v.of >= 2 / 3, `${z}: a ${v.cls} at ${v.hero} won ${v.won} of ${v.of} packs`);
      assert.ok(v.sips <= 1, `${z}: a ${v.cls} drank ${v.sips} draughts a pack`);
    }
    const left = rows.filter(v => v.hpLeft != null), mean = left.reduce((s, v) => s + v.hpLeft, 0) / left.length;
    assert.ok(mean < 95, `${z}: winners keep ${mean.toFixed(1)} % health on average`);
    assert.ok(rows.some(v => v.deaths > 0), `${z}: nobody ever falls`);
  }
});
