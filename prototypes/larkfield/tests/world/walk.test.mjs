// js/world/walk.js (PLAN §7 A4): every valley road, settlement street and the bridge walked AND driven along three lines,
// both ways, every 1 m (lessons rules 22-23: along the whole line, never at sample points); barriers block until their
// project opens them; locked areas keep you out; deep water and cliffs are walls; shallow water is waded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, MAP, TOWNS, terrain } from './load.mjs';
import { PERSON_R } from '../../js/world/walk.js';

const CAR_R = 1.0;                                        // a car's half width (1.85 m) + a little
const open = world({ open: 'all' }), shut = world();

/** walk a polyline at a sideways offset, every 1 m, both ways: every point fits and every step is a step */
function walkLine(W, pts, off, r, label, bad) {
  const line = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    for (let s = 0; s < L; s += 1) line.push([a[0] + ux * s - uz * off, a[1] + uz * s + ux * off]);
  }
  line.push(pts[pts.length - 1]);
  // a road that runs off the map (the county road: the way to the city) is walked up to a body's width from the edge
  const B = MAP.bounds, inside = ([x, z]) => x - r - 1 > B.minX && x + r + 1 < B.maxX && z - r - 1 > B.minZ && z + r + 1 < B.maxZ;
  for (let i = line.length - 1; i >= 0; i--) if (!inside(line[i])) line.splice(i, 1);
  for (const dir of [1, -1]) {
    const L2 = dir > 0 ? line : [...line].reverse();
    for (let i = 0; i < L2.length; i++) {
      const [x, z] = L2[i], why = W.blockedAt(x, z, r);
      if (why) { bad.push(`${label} off ${off}: ${why} at ${x.toFixed(1)},${z.toFixed(1)}`); return; }
      if (i && !W.stepOk(L2[i - 1][0], L2[i - 1][1], x, z, 0.6)) { bad.push(`${label} off ${off}: a step at ${x.toFixed(1)},${z.toFixed(1)}`); return; }
    }
  }
}

test('every valley road and the bridge: walked and driven along 3 lines both ways every 1 m (all projects open)', () => {
  const bad = [];
  for (const r of MAP.roads) {
    const walkOff = r.width / 2 - PERSON_R - 0.25, driveOff = Math.max(0, r.width / 2 - CAR_R - 0.25);
    for (const o of [-walkOff, 0, walkOff]) walkLine(open.walk, r.pts, o, PERSON_R, r.id + ' walk', bad);
    if (r.tier !== 'path') for (const o of [-driveOff, 0, driveOff]) walkLine(open.walk, r.pts, o, CAR_R, r.id + ' drive', bad);
  }
  assert.deepEqual(bad.slice(0, 12), []);
});

test('every settlement street: walked and driven along 3 lines both ways every 1 m', () => {
  const bad = [];
  for (const [sid, t] of Object.entries(TOWNS)) {
    if (sid.startsWith('_')) continue;
    for (const st of t.streets) {
      const walkOff = st.width / 2 - PERSON_R - 0.3, driveOff = Math.max(0, st.width / 2 - CAR_R - 0.3);
      for (const o of [-walkOff, 0, walkOff]) walkLine(open.walk, st.pts, o, PERSON_R, `${sid}.${st.id} walk`, bad);
      for (const o of [-driveOff, 0, driveOff]) walkLine(open.walk, st.pts, o, CAR_R, `${sid}.${st.id} drive`, bad);
    }
  }
  assert.deepEqual(bad.slice(0, 12), []);
});

test('the bridge: its deck is walked at deck height once mended; before, the gap and its barriers stop you', () => {
  const c = MAP.crossings[0], [a, b] = c.deck, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  assert.equal(open.walk.blockedAt(...mid, PERSON_R), null);
  assert.ok(Math.abs(open.walk.groundY(...mid) - a[2]) < 0.05, 'on the deck');
  assert.ok(shut.walk.blockedAt(...mid, PERSON_R), 'the gap');
  // walking from the town end of the road towards the river stops before the water
  let p = { x: a[0] - 12, z: a[1] }, stopped = false;
  for (let i = 0; i < 40; i++) { const m = shut.walk.move(p, 1, 0); if (m.blocked && Math.abs(m.x - p.x) < 1e-6) { stopped = true; break; } p = m; }
  assert.ok(stopped && p.x < mid[0], `stopped at ${p.x.toFixed(1)}`);
});

test('barriers block until their project opens them; locked areas keep everyone out', () => {
  for (const id of ['mill_road_trees', 'upper_road_washout']) {
    const s = shut.state.sites[id], [x, z] = s.at;
    assert.ok(shut.walk.blockedAt(x, z, PERSON_R), `${id} blocks before`);
    assert.equal(open.walk.blockedAt(x, z, PERSON_R), null, `${id} open after`);
  }
  // a road walker meets the fallen trees and gets no further north
  const mill = MAP.roads.find(r => r.id === 'mill_road');
  let p = { x: mill.pts[0][0], z: mill.pts[0][1] }, far = p.z;
  for (const q of mill.pts) { const m = shut.walk.move(p, q[0] - p.x, q[1] - p.z); p = m; far = Math.min(far, p.z); if (m.blocked) break; }
  assert.ok(far > -205, `stopped by the trees at z ${far.toFixed(1)}`);
  // locked areas: Haskett Wood, the upper meadows, the east bank, Heron Isle — shut, then open
  for (const [x, z] of [[150, -700], [-800, -1000], [800, 0], [170, 1020]]) {
    assert.ok(shut.state.lockedAt(x, z), `${x},${z} locked`);
    assert.equal(open.state.lockedAt(x, z), null, `${x},${z} opens`);
  }
  // opening one project opens only its own sites
  const one = world({ open: ['mill_road'] });
  assert.ok(one.state.isOpen('mill_road_trees') && !one.state.isOpen('bridge_east'));
  assert.deepEqual(one.state.save().open, ['mill_road_trees']);
});

test('deep water is a wall, shallow water is waded, cliffs are walls', () => {
  const lake = MAP.lakes.find(l => l.id === 'stillwater');
  assert.equal(open.walk.blockedAt(lake.at[0] - 150, lake.at[1], PERSON_R), 'water');
  // the farm pond's shallow rim is wadeable, its middle is not
  const pond = MAP.lakes.find(l => l.id === 'farm_pond');
  assert.equal(open.walk.blockedAt(...pond.at, PERSON_R), 'water');
  let waded = false;
  for (let e = 0.75; e < 1.0 && !waded; e += 0.02) { const x = pond.at[0] + pond.radius[0] * e; if (open.walk.wadeAt(x, pond.at[1]) && !open.walk.blockedAt(x, pond.at[1], PERSON_R)) waded = true; }
  assert.ok(waded, 'the pond rim is waded');
  // the plateau scarp: walking north off the upper road's line meets a cliff
  let cliff = false;
  for (let x = -1100; x < -700 && !cliff; x += 20) for (let z = -760; z > -840; z -= 1) if (!open.walk.stepOk(x, z, x, z - 1, 0.6)) { cliff = true; break; }
  assert.ok(cliff, 'the upper meadows stand on a cliff');
});

test('buildings are solid, furnished ones are walked inside through their door', () => {
  const t = TOWNS.town, chapel = t.houses.find(h => h.id === 'chapel');
  assert.equal(open.walk.blockedAt(...chapel.at, PERSON_R), 'thing');
  const farm = TOWNS.lark_hollow.houses.find(h => h.id === 'farmhouse');
  assert.equal(open.walk.blockedAt(...farm.at, PERSON_R), null, 'inside the farmhouse');
  // from the door anchor straight in
  let p = { x: farm.door[0], z: farm.door[1] };
  const ix = farm.at[0] - p.x, iz = farm.at[1] - p.z, L = Math.hypot(ix, iz);
  for (let i = 0; i < Math.ceil(L / 0.25); i++) p = open.walk.move(p, ix / L * 0.25, iz / L * 0.25);
  assert.ok(Math.hypot(p.x - farm.at[0], p.z - farm.at[1]) < 1.2, `walked in to ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
  assert.ok(terrain.heightAt(p.x, p.z) > 0);
});

test('round 3: Fergus\'s pier — walk from the shore to its end over deep water, never off its side; the lake:pier spot stands on the deck', async () => {
  const { places } = await import('./load.mjs');
  const W = world().walk, P = MAP.piers[0], [[ax, az, y], [bx, bz]] = P.deck;
  let p = { x: ax, z: az + 0.5 };
  for (let i = 0; i < 320; i++) { const m = W.move(p, 0, 0.2); p = { x: m.x, z: m.z }; }
  assert.ok(p.z > bz - 2.6, `walked to ${p.z.toFixed(1)} of ${bz}`);
  assert.ok(Math.abs(W.groundY(p.x, p.z) - y) < 0.01, 'on the deck');
  assert.ok(W.blockedAt(ax - P.width / 2 - 0.4, bz - 3), 'deep water beside the pier end');
  const s = places.resolve('lake', 'pier'); assert.ok(Math.abs(s.at[1] - y) < 0.05 && W.fits(s.at[0], s.at[2], 0.35), 'the pier spot');
});
