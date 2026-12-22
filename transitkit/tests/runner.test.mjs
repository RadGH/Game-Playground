// Transit Kit — lines and trains: a loop line found by itself, out-and-back otherwise; trains never overlap on a line,
// slow for tight curves, stop at every station, and every car stays on its track (within 0.05 tiles); tunnels hide them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrackGraph } from '../js/graph.js';
import { createLine, createRunner, TRACK_OFFSET } from '../js/runner.js';
import { layTrack } from '../js/lay.js';
import { kindOf, tilesPerSecond } from '../js/kinds.js';
import { makeDemoTerrain } from '../js/demo-terrain.js';

/** An oval: two straights of `len` and two half circles of radius r, laid as one track that closes on itself. */
function oval(len = 80, r = 8, kind = 'regional') {
  const g = createTrackGraph();
  const pieces = [
    { type: 'line', x0: 0, z0: 0, x1: len, z1: 0 },
    { type: 'arc', cx: len, cz: r, r, a0: -Math.PI / 2, a1: Math.PI / 2, dir: 1 },
    { type: 'line', x0: len, z0: 2 * r, x1: 0, z1: 2 * r },
    { type: 'arc', cx: 0, cz: r, r, a0: Math.PI / 2, a1: 3 * Math.PI / 2, dir: 1 },
  ];
  const E = g.addTrack({ pieces, kind });
  assert.equal(g.lastAdd.b, 'node', 'the oval closes on its own start');
  const a = g.addStation({ edge: E, s: len / 2, length: 6, name: 'North' });
  const b = g.addStation({ edge: E, s: len + Math.PI * r + len / 2, length: 6, name: 'South' });
  return { g, E, stations: [a.id, b.id] };
}

/** Distance from a point to the nearest track centre line. */
const off = (g, p) => g.nearest(p.x, p.z, 2)?.dist ?? Infinity;

test('a line round an oval is a loop; trains keep apart, stop at both stations, stay on their track', () => {
  const { g, stations } = oval();
  const line = createLine(g, stations, { trains: 4 });
  assert.ok(line.ok, line.why); assert.equal(line.loop, true);
  const run = createRunner(g, [line]);
  const K = kindOf('regional'), Lt = line.trainLength;
  const dwellAt = new Map();
  let maxOff = 0, minGap = Infinity;
  for (let t = 0; t < 1500; t++) {
    run.step(0.5);
    const ts = run.trains();
    for (const tr of ts) if (tr.state === 'dwell') dwellAt.set(tr.station, (dwellAt.get(tr.station) || 0) + 1);
    const us = ts.map(q => q.u).sort((a, b) => a - b);
    for (let i = 0; i < us.length; i++) minGap = Math.min(minGap, ((us[(i + 1) % us.length] - us[i]) % line.cycle + line.cycle) % line.cycle);
    if (t % 10 === 0) for (const p of run.poses()) maxOff = Math.max(maxOff, Math.abs(off(g, p) - TRACK_OFFSET));
  }
  assert.ok(minGap >= Lt + 0.05, `trains overlapped: gap ${minGap} < train ${Lt}`);
  assert.ok(dwellAt.get(stations[0]) > 0 && dwellAt.get(stations[1]) > 0, 'stops at both stations');
  assert.ok(maxOff <= 0.05, `a car left its track by ${maxOff}`);
  void K;
});

test('trains slow for tight curves: under the curve limit on the bends, faster on the straights', () => {
  const r = 8, { g, stations } = oval(120, r);
  const line = createLine(g, stations, { trains: 1 });
  const run = createRunner(g, [line]);
  const K = kindOf('regional'), limit = Math.sqrt(K.curveAccel / 16 * r);   // tiles / s
  let onBend = 0, onStraight = 0;
  for (let t = 0; t < 4000; t++) {
    run.step(0.25);
    for (const p of run.poses()) {
      const tps = p.v / 3.6 / 16;
      const inBend = p.x > 120 + 0.2 || p.x < -0.2;
      if (inBend) { onBend = Math.max(onBend, tps); assert.ok(tps <= limit * 1.02, `${p.v} km/h on a radius-${r} bend`); }
      else onStraight = Math.max(onStraight, tps);
    }
  }
  assert.ok(onStraight > limit * 1.5, 'it does speed up between bends');
  assert.ok(onBend > limit * 0.8, 'and takes the bend near its limit');
});

test('out and back: reverses at the ends, crosses over, never meets a train head-on, cars stay on the track', () => {
  const T = makeDemoTerrain({ seed: 3 });
  const g = createTrackGraph();
  const lay = layTrack({ from: { x: 8, z: 40, heading: 0 }, to: { x: 120, z: 46 }, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt });
  const E = g.addTrack({ pieces: lay.plan.pieces, ys: lay.profile.y, kinds: lay.profile.kind, kind: 'regional' });
  const ids = [6, 50, lay.plan.length - 6].map((s, i) => g.addStation({ edge: E, s, length: 6, name: 'S' + i }).id);
  const line = createLine(g, ids, { trains: 3 });
  assert.ok(line.ok); assert.equal(line.loop, false);
  assert.equal(line.runs.length, 2);
  const run = createRunner(g, [line]);
  let hidden = 0, maxOff = 0, minGap = Infinity;
  const seen = new Set();
  for (let t = 0; t < 2400; t++) {
    run.step(0.5);
    const ts = run.trains();
    ts.forEach(q => q.station && seen.add(q.station));
    const us = ts.map(q => q.u).sort((a, b) => a - b);
    for (let i = 0; i < us.length; i++) minGap = Math.min(minGap, ((us[(i + 1) % us.length] - us[i]) % line.cycle + line.cycle) % line.cycle);
    if (t % 5) continue;
    const ps = run.poses();
    for (const p of ps) { hidden += p.hidden ? 1 : 0; maxOff = Math.max(maxOff, off(g, p) - TRACK_OFFSET); }
    // two trains side by side are on opposite tracks (never the same spot)
    for (const a of ps) for (const b of ps) if (a.train < b.train && Math.hypot(a.x - b.x, a.z - b.z) < 0.15) assert.fail('two trains on the same spot');
  }
  assert.ok(minGap >= line.trainLength, 'never overlap');
  assert.equal(seen.size, 3, 'every station served');
  assert.ok(hidden > 0, 'hidden in the ridge tunnel');
  assert.ok(maxOff <= 0.05, `a car left the double track by ${maxOff}`);
});

test('the overlap and on-track checks can fail (proven on tampered poses)', () => {
  const { g, stations } = oval();
  const run = createRunner(g, [createLine(g, stations, { trains: 2 })]);
  run.step(30);
  const p = run.poses()[0];
  assert.ok(Math.abs(off(g, p) - TRACK_OFFSET) <= 0.05);
  assert.ok(Math.abs(off(g, { x: p.x + 0.2, z: p.z + 0.2 }) - TRACK_OFFSET) > 0.05, 'a car pushed 0.28 tiles sideways is caught');
});

test('a hyperloop line runs at hyperloop speed on a straight; line errors say why', () => {
  const g = createTrackGraph();
  const E = g.addTrack({ pieces: [{ type: 'line', x0: 0, z0: 0, x1: 1500, z1: 0 }], kind: 'hyperloop' });
  const a = g.addStation({ edge: E, s: 5, length: 4 }).id, b = g.addStation({ edge: E, s: 1495, length: 4 }).id;
  const run = createRunner(g, [createLine(g, [a, b], { kind: 'hyperloop', trains: 1 })]);
  let top = 0;
  for (let t = 0; t < 800; t++) { run.step(0.25); top = Math.max(top, run.trains()[0].kmh); }
  assert.ok(top > 900, `top speed ${top}`);
  assert.ok(top <= 1000 + 1e-6);
  assert.equal(createLine(g, [a]).ok, false);
  const lone = createTrackGraph();
  const e1 = lone.addTrack({ pieces: [{ type: 'line', x0: 0, z0: 0, x1: 30, z1: 0 }] });
  const e2 = lone.addTrack({ pieces: [{ type: 'line', x0: 0, z0: 20, x1: 30, z1: 20 }] });
  const s1 = lone.addStation({ edge: e1, s: 10 }).id, s2 = lone.addStation({ edge: e2, s: 10 }).id;
  const bad = createLine(lone, [s1, s2]);
  assert.equal(bad.ok, false); assert.match(bad.why, /no track joins/);
  void tilesPerSecond;
});
