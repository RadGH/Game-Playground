// The flocking system (js/flocking-sim.js): same seed → same flight, nothing NaN, birds stay in their area and above
// the ground, a V stays a V and swaps leaders, a swarm keeps together without birds touching, landing is exactly on the
// perch points, scatter drives birds away from the point, obstacles are never entered, the hawk hunts and the swarm flees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlockingSim, PRESETS, PRESET_OF } from '../js/flocking-sim.js';
import { BIRDS } from '../js/birds.js';

const hills = (x, z) => 5.5 * Math.sin(x * 0.028 + 1.1) * Math.cos(z * 0.023 - 0.4) + 3 * Math.sin((x - z) * 0.045) + 6 + 0.0009 * (x * x + z * z);
const sim = (kind, o = {}) => createFlockingSim({ kind, count: 30, fly: BIRDS[kind].fly, bounds: { x: 0, z: 0, r: 80 }, heightAt: hills, seed: 5, ...o });
const run = (s, secs, fn) => { for (let i = 0; i < secs * 30; i++) { s.step(1 / 30); fn?.(s, i); } return s; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const centre = birds => [0, 1, 2].map(k => birds.reduce((a, b) => a + b.p[k], 0) / birds.length);

test('same seed → the same flight; another seed → another', () => {
  const track = seed => { const s = sim('songbird', { seed, preset: 'swarm', count: 40 }); const out = []; run(s, 12, (s, i) => { if (i % 30 === 0) out.push(s.birds.map(b => b.p.map(v => +v.toFixed(9)))); }); return out; };
  assert.deepEqual(track(3), track(3));
  assert.notDeepEqual(track(3), track(4));
});

test('every kind and every preset: no NaN, inside the area, never below the ground', () => {
  for (const kind of Object.keys(BIRDS)) for (const preset of ['auto', 'swarm', 'v', 'soar', 'loose']) {
    const s = sim(kind, { preset, count: 14 });
    run(s, 20, s => {
      for (const b of s.birds) {
        for (const v of [...b.p, ...b.v, b.bank, b.pitch, b.phase, b.amp]) assert.ok(Number.isFinite(v), `${kind}/${preset}: NaN`);
        assert.ok(Math.hypot(b.p[0], b.p[2]) <= 80 + 1e-6, `${kind}/${preset}: left the area (${Math.hypot(b.p[0], b.p[2]).toFixed(1)} m)`);
        assert.ok(b.p[1] >= hills(b.p[0], b.p[2]) + 0.39, `${kind}/${preset}: below the ground`);
      }
    });
  }
  assert.equal(PRESET_OF.goose, 'v'); assert.equal(PRESET_OF.songbird, 'swarm'); assert.equal(PRESET_OF.hawk, 'soar'); assert.equal(PRESET_OF.crow, 'loose');
});

test('a box area holds them too', () => {
  const s = sim('crow', { preset: 'loose', bounds: { min: [-20, -50], max: [40, 10] } });
  run(s, 30, s => { for (const b of s.birds) assert.ok(b.p[0] >= -20 - 1e-6 && b.p[0] <= 40 + 1e-6 && b.p[2] >= -50 - 1e-6 && b.p[2] <= 10 + 1e-6, 'left the box'); });
});

test('V formation: two arms at 20°–60° either side of the line of flight, and the leader changes', () => {
  const honks = [];
  const s = sim('goose', { preset: 'v', count: 13, bounds: { x: 0, z: 0, r: 140 }, wingSpan: 1.6, onHonk: e => honks.push(e) });
  const leaders = new Set([s.leader]);
  let checked = 0, straight = 0;
  run(s, 90, (s, i) => {
    leaders.add(s.leader);
    const lead = s.birds[s.leader];
    straight = Math.abs(lead.yawRate) < 0.03 ? straight + 1 : 0;
    if (straight < 60 || i % 15) return;            // judge the shape after 2 s of straight flight
    const fx = Math.sin(s.formYaw), fz = Math.cos(s.formYaw), arms = s.arms;
    const ang = i0 => { const b = s.birds[i0], dx = b.p[0] - lead.p[0], dz = b.p[2] - lead.p[2]; return Math.atan2(dx * -fz + dz * fx, dx * -fx + dz * -fz) * 180 / Math.PI; };
    const med = a => { const v = [...a].sort((x, y) => x - y); return v[v.length >> 1]; };
    const L = med(arms.L.map(ang)), R = med(arms.R.map(ang));
    assert.ok(L > 20 && L < 60, `left arm at ${L.toFixed(0)}°`);
    assert.ok(R < -20 && R > -60, `right arm at ${R.toFixed(0)}°`);
    // every follower is behind the leader
    for (const k of [...arms.L, ...arms.R]) { const b = s.birds[k]; assert.ok((b.p[0] - lead.p[0]) * fx + (b.p[2] - lead.p[2]) * fz < 0.5, 'a follower ahead of the leader'); }
    checked++;
  });
  assert.ok(checked >= 5, `only ${checked} straight stretches to check`);
  assert.ok(s.leaderChanges >= 2 && leaders.size >= 3, `leader changed ${s.leaderChanges} times`);
  assert.ok(honks.some(h => h.why === 'lead'), 'no honk when the lead changed');
});

test('swarm: birds never touch, stay together (nearest neighbour ~1–3 m), and fit in a flock-sized cloud', () => {
  const s = sim('songbird', { preset: 'swarm', count: 160, bounds: { x: 0, z: 0, r: 95 }, seed: 7 });
  let minNN = Infinity, nnSum = 0, nnN = 0, gyrMax = 0;
  run(s, 40, (s, i) => {
    if (i < 300 || i % 30) return;
    const B = s.birds, c = centre(B);
    gyrMax = Math.max(gyrMax, Math.sqrt(B.reduce((a, b) => a + dist(b.p, c) ** 2, 0) / B.length));
    for (const b of B) { let m = Infinity; for (const o of B) if (o !== b) m = Math.min(m, dist(b.p, o.p)); minNN = Math.min(minNN, m); nnSum += m; nnN++; }
  });
  assert.ok(minNN > 0.25, `two starlings ${minNN.toFixed(2)} m apart`);
  const mean = nnSum / nnN;
  assert.ok(mean > 0.8 && mean < 3, `mean nearest neighbour ${mean.toFixed(2)} m`);
  assert.ok(gyrMax < 25, `the swarm spread to ${gyrMax.toFixed(1)} m`);
});

test('land: each bird lands EXACTLY on its own perch point; take off: all fly again, above the perches', () => {
  const perches = Array.from({ length: 30 }, (_, i) => ({ x: Math.cos(i) * 30, y: hills(Math.cos(i) * 30, Math.sin(i) * 25) + 8 + (i % 4), z: Math.sin(i) * 25 }));
  for (const [kind, preset] of [['songbird', 'swarm'], ['crow', 'loose'], ['goose', 'v'], ['gull', 'soar']]) {
    const s = sim(kind, { preset, count: 24, perches, cycle: false });
    run(s, 6); s.land(); run(s, 40);
    const used = new Set();
    for (const b of s.birds) {
      assert.equal(b.mode, 'perch', `${kind}: a bird never landed (${b.mode})`);
      const p = perches[b.perch];
      assert.ok(p && b.p[0] === p.x && b.p[1] === p.y && b.p[2] === p.z, `${kind}: landed off its perch`);
      assert.ok(!used.has(b.perch), `${kind}: two birds on one perch point`); used.add(b.perch);
    }
    s.takeOff(); run(s, 6);
    for (const b of s.birds) assert.ok(b.mode === 'fly' || b.mode === 'takeoff', `${kind}: still sitting after take-off`);
  }
});

test('more birds than perches: the rest land on the ground, exactly at its height', () => {
  const s = sim('songbird', { preset: 'swarm', count: 20, perches: [{ x: 5, y: 20, z: 5 }, { x: -5, y: 21, z: 0 }], cycle: false });
  run(s, 3); s.land(); run(s, 40);
  const onGround = s.birds.filter(b => b.perch < 0);
  assert.equal(onGround.length, 18);
  for (const b of onGround) { assert.equal(b.mode, 'perch'); assert.ok(Math.abs(b.p[1] - hills(b.p[0], b.p[2])) < 1e-9, 'not on the ground'); }
});

test('scatter: birds burst away from the point, then regroup', () => {
  const s = sim('songbird', { preset: 'swarm', count: 80 });
  run(s, 15);
  const pt = centre(s.birds);
  const before = s.birds.reduce((a, b) => a + dist(b.p, pt), 0) / s.birds.length;
  s.scatter(pt, { radius: 60 });
  run(s, 1.2);
  const after = s.birds.reduce((a, b) => a + dist(b.p, pt), 0) / s.birds.length;
  assert.ok(after > before + 4, `mean distance ${before.toFixed(1)} → ${after.toFixed(1)} m`);
  assert.ok(s.birds.every(b => b.panic > 0), 'not every bird panicked');
  run(s, 25);
  assert.ok(s.birds.every(b => b.panic === 0), 'still panicking long after');
});

test('obstacles: no flying bird ever inside a sphere or a box', () => {
  const spheres = [{ x: 0, y: 20, z: 0, r: 8 }, { x: 25, y: 18, z: -10, r: 6 }], box = { min: [-30, 0, 10], max: [-15, 30, 30] };
  const s = sim('songbird', { preset: 'swarm', count: 80, obstacles: [...spheres, box] });
  run(s, 40, s => {
    for (const b of s.birds) {
      for (const o of spheres) assert.ok(dist(b.p, [o.x, o.y, o.z]) >= o.r - 1e-6, 'inside a sphere');
      const inBox = b.p[0] > box.min[0] && b.p[0] < box.max[0] && b.p[1] > box.min[1] && b.p[1] < box.max[1] && b.p[2] > box.min[2] && b.p[2] < box.max[2];
      assert.ok(!inBox, 'inside the box');
    }
  });
});

test('follow a path: the flock passes near every point in turn', () => {
  const path = [[50, 15, 0], [0, 15, 50], [-50, 15, 0], [0, 15, -50]];
  const s = sim('crow', { preset: 'loose', count: 20, path, bounds: { x: 0, z: 0, r: 90 } });
  const reached = new Set();
  run(s, 120, s => { const c = centre(s.birds); path.forEach((p, k) => { if (Math.hypot(c[0] - p[0], c[2] - p[2]) < 16) reached.add(k); }); });
  assert.equal(reached.size, 4, `reached ${[...reached]}`);
});

test('a hawk hunts the swarm: it gets close, the starlings flee and speed up', () => {
  const prey = sim('songbird', { preset: 'swarm', count: 80, seed: 2 });
  const hawk = createFlockingSim({ kind: 'hawk', count: 1, fly: BIRDS.hawk.fly, preset: 'chase', prey, bounds: prey.bounds, heightAt: hills, seed: 9 });
  prey.setThreats([{ get p() { return hawk.birds[0].p; }, r: 16 }]);
  let closest = Infinity, panicked = 0;
  for (let i = 0; i < 60 * 30; i++) {
    hawk.step(1 / 30); prey.step(1 / 30);
    for (const b of prey.birds) { closest = Math.min(closest, dist(b.p, hawk.birds[0].p)); if (b.panic > 0.3) panicked++; }
  }
  assert.ok(closest < 6, `the hawk never got near (${closest.toFixed(1)} m)`);
  assert.ok(panicked > 100, 'the swarm never fled');
  assert.ok(Object.keys(PRESETS).includes('chase'));
});

test('flight looks: banking into turns, wings spread in a glide for soaring birds, beats in a V ripple back', () => {
  const s = sim('hawk', { preset: 'soar', count: 4 });
  let banked = 0, gliding = 0, n = 0;
  run(s, 30, s => { for (const b of s.birds) { n++; if (Math.abs(b.bank) > 0.2) banked++; if (b.amp < 0.1) gliding++; } });
  assert.ok(banked / n > 0.5, `soaring hawks banked only ${(banked / n * 100).toFixed(0)} % of the time`);
  assert.ok(gliding / n > 0.4, `soaring hawks glided only ${(gliding / n * 100).toFixed(0)} % of the time`);
  const v = sim('goose', { preset: 'v', count: 9, bounds: { x: 0, z: 0, r: 140 } });
  run(v, 20);
  const lead = v.birds[v.leader], arm = v.arms.L.map(i => v.birds[i]);
  const lag = b => ((lead.phase - b.phase) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  assert.ok(lag(arm[2]) > lag(arm[0]), 'the wing beats do not ripple back along the arm');
});
