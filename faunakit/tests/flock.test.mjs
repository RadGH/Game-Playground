// Flocks: stay over their area, never NaN, same seed → same flight, perched birds sit on the given perches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlockSim } from '../js/flock.js';
import { BIRDS } from '../js/birds.js';

const perches = [{ x: 3, y: 8, z: 2 }, { x: -5, y: 10, z: 4 }, { x: 6, y: 7, z: -6 }];
const run = (kind, seed = 4, secs = 60) => {
  const s = createFlockSim({ kind, count: 24, area: { x: 10, z: -5, r: 30 }, perches, seed, fly: BIRDS[kind].fly, water: BIRDS[kind].swims ? { y: 0 } : null });
  const track = [];
  for (let i = 0; i < secs * 30; i++) { s.step(1 / 30, null); if (i % 30 === 0) track.push(s.birds.map(b => [...b.p])); }
  return { s, track };
};

test('every kind stays over its area and never goes NaN', () => {
  for (const k of Object.keys(BIRDS)) {
    const { track } = run(k);
    for (const frame of track) for (const p of frame) {
      for (const v of p) assert.ok(Number.isFinite(v), `${k}: NaN`);
      assert.ok(Math.hypot(p[0] - 10, p[2] + 5) < 30 * 1.6, `${k}: left the area (${Math.hypot(p[0] - 10, p[2] + 5).toFixed(1)} m)`);
      assert.ok(p[1] > -0.5 && p[1] < 80, `${k}: height ${p[1]}`);
    }
  }
});

test('same seed → the same flight', () => {
  const a = run('songbird', 9, 20).track, b = run('songbird', 9, 20).track;
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, run('songbird', 10, 20).track);
});

test('perched birds sit on the perch points they were given', () => {
  const s = createFlockSim({ kind: 'crow', count: 12, area: { x: 0, z: 0, r: 20 }, perches, seed: 2, fly: BIRDS.crow.fly });
  let perched = 0;
  for (let i = 0; i < 40 * 30; i++) {
    s.step(1 / 30, null);
    for (const b of s.birds) if (b.mode === 'perch') {
      perched++;
      const near = perches.some(p => Math.hypot(p.x - b.p[0], p.z - b.p[2]) < 0.8 && Math.abs(p.y - b.p[1]) < 0.05);
      assert.ok(near, `crow perched off a perch at ${b.p.map(v => v.toFixed(2))}`);
    }
  }
  assert.ok(perched > 100, 'crows never perched');
});

test('a person walking up makes skittish birds take off', () => {
  const s = createFlockSim({ kind: 'crow', count: 6, area: { x: 0, z: 0, r: 15 }, perches: [{ x: 0, y: 0, z: 0 }], seed: 3, fly: BIRDS.crow.fly });
  for (let i = 0; i < 30; i++) s.step(1 / 30, { x: 50, y: 0, z: 50 });
  for (let i = 0; i < 30; i++) s.step(1 / 30, { x: 0.5, y: 0, z: 0.5 });
  assert.ok(s.birds.every(b => b.mode !== 'perch'), 'birds stayed put with a person next to them');
});
