// The four-leg gait: the right footfall order for each gait, front feet never together, and feet that stay put.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAITS, pickGait, gaitSpeeds, gaitClock, footAt, LEGS } from '../js/gait-core.js';

const down = (g, leg) => GAITS[g].offsets[leg];
test('walk: left hind, left fore, right hind, right fore, a quarter apart', () => {
  const o = GAITS.walk.offsets;
  assert.deepEqual([o.lh, o.lf, o.rh, o.rf], [0, 0.25, 0.5, 0.75]);
  assert.ok(GAITS.walk.duty > 0.6, 'three feet down most of the time');
});
test('trot = diagonal pairs, pace = same-side pairs (camels)', () => {
  assert.equal(down('trot', 'lh'), down('trot', 'rf')); assert.equal(down('trot', 'rh'), down('trot', 'lf'));
  assert.notEqual(down('trot', 'lf'), down('trot', 'rf'));
  assert.equal(down('pace', 'lh'), down('pace', 'lf')); assert.equal(down('pace', 'rh'), down('pace', 'rf'));
});
test('the front legs never land together (the owner report) in walk, trot, pace, canter or gallop', () => {
  for (const g of ['walk', 'trot', 'pace', 'canter', 'gallop']) {
    const d = Math.abs(down(g, 'lf') - down(g, 'rf')); const gap = Math.min(d, 1 - d);
    assert.ok(gap >= 0.14, `${g}: front feet ${gap} of a stride apart`);
  }
});
test('gaits follow speed, scaled by size; pacers pace', () => {
  const s = gaitSpeeds(1.2);
  assert.equal(pickGait(s.trot * 0.5, 1.2), 'walk'); assert.equal(pickGait((s.trot + s.canter) / 2, 1.2), 'trot');
  assert.equal(pickGait((s.canter + s.gallop) / 2, 1.2), 'canter'); assert.equal(pickGait(s.gallop * 1.2, 1.2), 'gallop');
  assert.equal(pickGait((s.trot + s.canter) / 2, 1.2, null, { trot: 'pace' }), 'pace');
  assert.ok(gaitSpeeds(0.5).trot < gaitSpeeds(1.5).trot, 'small animals change gait sooner');
});
test('a foot on the ground does not slide: it moves back at exactly the body speed', () => {
  for (const speed of [0.8, 2.5, 6, 11]) {
    const c = gaitClock({ hipHeight: 1.2 });
    let st = null; for (let i = 0; i < 200; i++) st = c.step(1 / 60, speed);   // settle into the gait
    let body = 0; const prev = {};
    for (let i = 0; i < 240; i++) {
      st = c.step(1 / 60, speed); body += speed / 60;
      for (const k of LEGS) {
        const f = st.feet[k], worldZ = body + f.along * st.reach;
        if (prev[k] && prev[k].stance && f.stance && f.s > prev[k].s) assert.ok(Math.abs(worldZ - prev[k].z) < 0.004, `${st.gait} ${speed} m/s: ${k} slid ${(worldZ - prev[k].z).toFixed(4)} m`);
        prev[k] = { z: worldZ, stance: f.stance, s: f.s };
      }
    }
  }
});
test('standing: the feet come home and the body stops bobbing', () => {
  const c = gaitClock({ hipHeight: 1 });
  for (let i = 0; i < 120; i++) c.step(1 / 60, 2);
  let st; for (let i = 0; i < 240; i++) st = c.step(1 / 60, 0);
  assert.ok(st.move < 0.05 && st.reach === 0 && Math.abs(st.body.bob) < 0.01);
  assert.equal(footAt(0, 0.5).stance, true);
});
