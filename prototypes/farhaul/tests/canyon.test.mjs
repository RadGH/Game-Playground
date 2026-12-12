// H3 canyon test (owner 2026-12-11: no one may ever be stuck for good). In 3 realms (Farhaul's 8 km brief) the player is
// dropped at the bottom of the deepest dry hollow (canyon floor: the ground lowest against the ring 80 m round it), then
// uses Return home: with no bed they land at the Landing's start spot; with a bed at a hut they land beside it. Both
// spots are dry, gentle ground, and the Landing spot is next to the town's gate. Dying there wakes them at the same
// spots. The realm is the game's own (Realm Kit generateRealm with js/world.js's brief), so the sim's ground is the
// realm's ground (createSim(data, { ground })).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../../../realmkit/js/realm.js';
import { landingSpot, landingTown, isGentle } from '../js/landing.js';
import { REALM_SIZE } from '../js/sim/world.js';
import { REALM_BRIEF } from '../js/brief.js';
import { setup, ofType, refusal } from './helpers.mjs';

const SEEDS = [1, 2, 3];

/** The deepest dry hollow: every 32 m, the ground's depth under the mean of 12 points 80 m round it. */
function deepestCanyon(realm) {
  let best = null;
  const S = realm.size, M = 300;
  for (let x = M; x < S - M; x += 32) for (let z = M; z < S - M; z += 32) {
    if (realm.waterAt(x, z) !== null) continue;
    const h = realm.groundAt(x, z);
    let ring = 0;
    for (let a = 0; a < 12; a++) ring += realm.groundAt(x + Math.cos(a / 12 * 6.283) * 80, z + Math.sin(a / 12 * 6.283) * 80);
    const depth = ring / 12 - h;
    if (!best || depth > best.depth) best = { x, z, y: h, depth };
  }
  return best;
}

for (const seed of SEEDS) {
  test(`canyon, seed ${seed}: Return home and a fall both bring the player out to the Landing or the bed`, () => {
    const realm = generateRealm(REALM_BRIEF, seed);
    const ground = { heightAt: (x, z) => realm.groundAt(x, z), waterAt: (x, z) => realm.waterAt(x, z) };
    const pit = deepestCanyon(realm);
    assert.ok(pit.depth > 15, `a real canyon (${pit.depth.toFixed(1)} m deep)`);
    const landing = landingSpot(realm), town = landingTown(realm);
    assert.ok(isGentle(realm, landing[0], landing[2]), 'the Landing spot is dry and gentle');
    assert.ok(Math.hypot(landing[0] - town.x, landing[2] - town.z) < town.R + 80, 'beside the town');
    const run = setup({ ground, landing, seed });
    // 1. no bed: Return home → the Landing
    run.do('move', { at: [pit.x, pit.y, pit.z] });
    assert.equal(refusal(run.do('returnHome')), null);
    let ev = run.wait(3000);
    assert.equal(ofType(ev, 'returned')[0].where, 'landing');
    assert.deepEqual(run.p.at, landing);
    // 2. a hut with a bed beside the Landing; dropped in the canyon again, Return lands beside the bed
    const at = [landing[0] + 8, 0, landing[2] + 8];
    let spot = null;
    for (let r = 0; r < 80 && !spot; r += 4) for (let a = 0; a < 8 && !spot; a++) {
      const x = at[0] + Math.cos(a) * r, z = at[2] + Math.sin(a) * r;
      if (isGentle(realm, x, z, 0.5) && isGentle(realm, x + 2, z + 2, 0.5) && isGentle(realm, x - 2, z - 2, 0.5)) spot = [x, z];
    }
    assert.ok(spot, 'flat ground near the Landing');
    let lo = Infinity, hi = -Infinity;
    for (const dx of [-2, 0, 2]) for (const dz of [-2, 0, 2]) { const h = realm.groundAt(spot[0] + dx, spot[1] + dz); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    run.do('move', { at: [spot[0], hi, spot[1]] });
    for (const [item, n] of [['plank', 60], ['log', 4]]) run.do('grant', { item, n });
    const floor = Math.max(lo + 0.5, hi);
    ev = run.do('build', { at: [spot[0], floor, spot[1]], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'] });
    assert.equal(refusal(ev), null, ev.find(e => e.type === 'refused')?.text);
    const base = ofType(ev, 'built')[0].base;
    for (const f of [0, 1, 3]) assert.equal(refusal(run.do('build', { base, row: [0, 0, 0, f, 'wall', 'timber'] })), null);
    assert.equal(refusal(run.do('build', { base, row: [0, 0, 1, 0, 'roof-flat', 'timber'] })), null);
    ev = run.do('place', { kind: 'bed', at: [spot[0] - 0.6, floor, spot[1] - 0.4], yaw: 0 });
    assert.equal(refusal(ev), null);
    const wake = run.p.bed.at;
    run.now += 120000;
    run.do('move', { at: [pit.x, pit.y, pit.z] });
    run.do('returnHome');
    ev = run.wait(3000);
    assert.equal(ofType(ev, 'returned')[0].where, 'bed');
    assert.deepEqual(run.p.at, wake);
    assert.ok(Math.abs(wake[1] - floor) < 0.01, `on the hut floor (${wake[1]} vs ${floor})`);
    console.log(`seed ${seed}: canyon ${pit.depth.toFixed(1)} m deep at ${pit.x}, ${pit.z}; ${Math.round(Math.hypot(pit.x - landing[0], pit.z - landing[2]))} m from the Landing`);
    // 3. falling in the canyon wakes them at the bed too
    run.do('move', { at: [pit.x, pit.y, pit.z] });
    run.do('die');
    run.wait(8000);
    assert.deepEqual(run.p.at, wake);
  });
}
