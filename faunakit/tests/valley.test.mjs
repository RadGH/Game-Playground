// Larkfield round 3, F4: the valley's birds — the idle (perch, peck, swim, one arc to a roof / fence / tree / pond and
// land), never the swarm (owner ruling 12); fence perches; the geese V only behind its setting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planValleyBirds, perchesFromFences } from '../js/valley.js';
import { createFlockSim } from '../js/flock.js';
import { BIRDS } from '../js/birds.js';
import { planFauna } from '../js/plan.js';
import { planBiome } from '../../biomekit/js/plan.js';

const lookNames = Object.fromEntries(Object.entries(BIRDS).map(([k, K]) => [k, K.looks.map(l => l.name)]));
const groundAt = (x, z) => 0.02 * x;
const fences = perchesFromFences([{ a: [-20, 10], b: [20, 10] }, { a: [-20, 10], b: [-20, 30] }], { groundAt });
const roofs = [[0, -8], [12, -6], [-14, -10]].flatMap(([x, z]) => [-2, -1, 0, 1, 2].map(i => ({ x: x + i * 1.4, y: groundAt(x, z) + 6.5, z })));
const ponds = [{ x: 22, z: -4, r: 5, y: -0.25 }, { x: -30, z: 30, r: 3, y: 0.1 }];

test('fence perches: along the top of every rail line, on the ground\'s height', () => {
  assert.equal(fences.length, 21 + 11);
  for (const p of fences) assert.ok(Math.abs(p.y - (groundAt(p.x, p.z) + 1.05)) < 0.02 && p.fence);
});

test('the valley plan: no swarm anywhere, ponds get ducks and a heron, the V of geese only when switched on', () => {
  const opts = { area: { x: 0, z: 0, r: 60 }, ponds, roofs, fences, season: 'autumn', time: 'day', seed: 3, lookNames };
  const a = planValleyBirds(opts), b = planValleyBirds(opts);
  assert.deepEqual(a, b, 'same inputs, same birds');
  assert.ok(a.flocks.length >= 6 && a.counts.birds >= 20, `${a.flocks.length} flocks, ${a.counts.birds} birds`);
  for (const f of a.flocks) {
    assert.ok(!['murmuration', 'swarm', 'v'].includes(f.style), `${f.id}: ${f.style}`);
    assert.ok(BIRDS[f.kind].looks[f.look].name === f.lookName, `${f.id}: look ${f.lookName}`);
    if (f.kind === 'songbird' || f.kind === 'crow') assert.ok(f.perches.length >= 3, `${f.id}: no perches`);
  }
  assert.ok(a.flocks.some(f => f.kind === 'duck' && f.waters.length), 'ducks on the ponds');
  assert.ok(a.flocks.some(f => f.kind === 'heron'), 'a heron at a pond');
  assert.equal(a.vee, null, 'geese V must be off by default');
  assert.ok(planValleyBirds({ ...opts, geeseV: true }).vee?.preset === 'v');
  assert.ok(!planValleyBirds({ ...opts, time: 'night' }).flocks.some(f => f.kind === 'songbird'), 'songbirds roost at night');
  assert.ok(planValleyBirds({ ...opts, season: 'winter' }).flocks.some(f => f.lookName === 'Swan'), 'swans in winter');
  assert.ok(!planValleyBirds({ ...opts, ponds: [] }).flocks.some(f => f.kind === 'duck'), 'no ducks without water');
});

test('the idle (roam): mostly sitting, flights are single arcs that land EXACTLY on a perch, a spot on the ground or the pond', () => {
  const perches = [...roofs, ...fences];
  const s = createFlockSim({ kind: 'songbird', count: 6, area: { x: 0, z: 2, r: 20 }, perches, groundAt, seed: 5, style: 'roam', fly: BIRDS.songbird.fly });
  let air = 0, total = 0, landings = 0, onPerch = 0;
  const last = s.birds.map(b => b.mode);
  for (let i = 0; i < 30 * 180; i++) {
    s.step(1 / 30);
    s.birds.forEach((b, k) => {
      total++; if (b.mode === 'fly' || b.mode === 'land' || b.mode === 'takeoff') air++;
      if (last[k] === 'land' && b.mode !== 'land') {
        landings++;
        if (b.mode === 'perch') { onPerch++; assert.ok(perches.some(p => Math.hypot(p.x - b.p[0], p.y - b.p[1], p.z - b.p[2]) < 0.9), 'landed off its perch'); }
        else assert.ok(Math.abs(b.p[1] - groundAt(b.p[0], b.p[2])) < 0.05, 'landed in the air');
      }
      last[k] = b.mode;
      assert.ok(Math.hypot(b.p[0], b.p[2] - 2) < 40, 'a songbird left the valley patch');
    });
  }
  assert.ok(landings >= 12, `only ${landings} landings in 3 minutes`);
  assert.ok(onPerch >= 5, `only ${onPerch} perch landings`);
  assert.ok(air / total < 0.35, `in the air ${Math.round(air / total * 100)} % of the time (they should mostly sit)`);
});

test('the idle (roam) on ponds: ducks swim on the water, now and then fly to the other pond and land on it', () => {
  const s = createFlockSim({ kind: 'duck', count: 5, area: { x: 22, z: -4, r: 5 }, waters: ponds, groundAt, seed: 9, style: 'roam', fly: BIRDS.duck.fly });
  let swimFrames = 0, total = 0, otherPond = 0;
  for (let i = 0; i < 30 * 400; i++) {
    s.step(1 / 30);
    for (const b of s.birds) {
      total++;
      if (b.mode === 'swim') {
        swimFrames++;
        const w = ponds.find(p => Math.hypot(p.x - b.p[0], p.z - b.p[2]) < p.r);
        assert.ok(w, `a swimming duck is off the water at ${b.p[0].toFixed(1)}, ${b.p[2].toFixed(1)}`);
        assert.ok(Math.abs(b.p[1] - w.y) < 0.15, 'not sitting on the water');
        if (w !== ponds[0]) otherPond++;
      }
    }
  }
  assert.ok(swimFrames / total > 0.7, `ducks swam only ${Math.round(swimFrames / total * 100)} % of the time`);
  assert.ok(otherPond > 0, 'no duck ever flew to the other pond');
});

test('planFauna takes House Kit roof and fence perches (birds that use roofs get them)', () => {
  const plan = planBiome('meadow', { size: 100, seed: 2, groundAt: () => 0 });
  const f = planFauna(plan, { seed: 1, groundAt: () => 0, roofs, fences, classes: ['bird'] });
  const all = f.spawns.flatMap(s => s.perches || []);
  assert.ok(all.some(p => roofs.some(r => r.x === p.x && r.z === p.z) || fences.some(r => r.x === p.x && r.z === p.z)), 'no roof / fence perch used');
});
