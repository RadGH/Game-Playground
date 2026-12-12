// Build Kit — the rules and the shapes (README "Tests"): snap, support refuses / allows, rows round-trip, colliders =
// drawn, ramp slope ≤ 0.27, the ground rules, costs and refunds, Drive Kit statics; Tabard's mesh rules on every piece.
//   node --test buildkit/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBase, fromJSON, loadPieces, snapYaw, edgeKey, PIECE_CODES, TIER_CODES } from '../js/base.js';
import { shapeOf, KINDS, TIERS, insideCollider, CELLS } from '../js/shapes.js';
import { qaPieces } from './qa-pieces.mjs';
import { fixtureShape, FIXTURES } from '../js/fixtures.js';

const P = await loadPieces();
const flat = (h = 0) => ({ heightAt: () => h, waterAt: () => null });
const newBase = (o = {}) => createBase({ at: [100, 0.5, 200], yaw: 0, pieces: P, ground: flat(0), ...o });

test('the base turns in 15° steps; edges and corners have one slot each', () => {
  assert.equal(snapYaw(0.3), 15 * Math.PI / 180);
  assert.equal(snapYaw(-0.14), -15 * Math.PI / 180);
  assert.deepEqual(edgeKey(0, 0, 1), [1, 0, 3]);       // the east edge of (0, 0) is the west edge of (1, 0)
  assert.deepEqual(edgeKey(0, 0, 2), [0, 1, 0]);
  assert.deepEqual(edgeKey(2, 3, 0), [2, 3, 0]);
  const b = newBase();
  b.add([0, 0, 0, 0, 'foundation-low', 'timber']);
  assert.ok(b.add([0, 0, 0, 1, 'wall', 'timber']).ok);
  assert.equal(b.check([1, 0, 0, 3, 'wall', 'timber']).reason, 'Something is already built here');
});

test('snap: a world point picks the square, edge or corner under it (also on a turned base)', () => {
  for (const yaw of [0, snapYaw(0.52), snapYaw(-2)]) {
    const b = newBase({ yaw });
    const W = (lx, ly, lz) => b.toWorld(lx, ly, lz);
    assert.deepEqual(b.snap(W(0.3, 0, -0.4), 'foundation-low', 0).slice(0, 4), [0, 0, 0, 0]);
    assert.deepEqual(b.snap(W(4.2, 0, 8.6), 'floor', 0).slice(0, 4), [1, 2, 0, 0]);
    assert.deepEqual(b.snap(W(1.6, 1.2, 0.2), 'wall', 0).slice(0, 4), [1, 0, 0, 3], 'near the east side → the west edge of the next square');
    assert.deepEqual(b.snap(W(0.1, 1.2, -1.7), 'wall', 0).slice(0, 4), [0, 0, 0, 0], 'near the north side');
    assert.deepEqual(b.snap(W(0.1, 4.1, 1.8), 'wall', 0).slice(0, 4), [0, 1, 1, 0], 'one storey up, south side');
    assert.deepEqual(b.snap(W(-1.8, 0, -1.9), 'pillar', 0).slice(0, 4), [0, 0, 0, 0]);
    assert.deepEqual(b.snap(W(2.2, 0, 1.9), 'pillar', 0).slice(0, 4), [1, 1, 0, 0]);
    assert.deepEqual(b.snap(W(0, 0, 0), 'ramp', 2).slice(0, 4), [0, 0, 0, 2], 'a ramp keeps its facing');
    // a wall's drawn middle is where its row says
    const pl = b.place([1, 0, 0, 3, 'wall', 'timber']), w = b.toWorld(pl.x, pl.y, pl.z), back = b.toLocal(...w);
    assert.ok(Math.abs(back[0] - 2) < 1e-9 && Math.abs(back[2]) < 1e-9);
  }
});

test('support: up to 4 squares out from a foundation; the fifth is refused, and with a reason', () => {
  const b = newBase();
  assert.equal(b.check([0, 0, 1, 0, 'floor', 'timber']).reason, 'Start with a foundation');
  assert.ok(b.add([0, 0, 0, 0, 'foundation-low', 'timber']).ok);
  // walls round the first square, then floors reaching out at the next storey
  for (const f of [0, 1, 2, 3]) assert.ok(b.add([0, 0, 0, f, 'wall', 'timber']).ok, 'wall ' + f);
  assert.ok(b.add([0, 0, 1, 0, 'floor', 'timber']).ok);
  for (let i = 1; i <= 4; i++) { const r = b.add([i, 0, 1, 0, 'floor', 'timber']); assert.ok(r.ok, 'floor ' + i + ': ' + r.reason); assert.equal(r.steps, i); }
  // the east wall (half a square from the foundation) holds the next floor: 0.5 + 0.5, then a square a floor
  const far = b.check([5, 0, 1, 0, 'floor', 'timber']);
  assert.equal(far.ok, false);
  assert.match(far.reason, /Too far from a foundation \(5 squares; 4 at most\)/);
  // a foundation under the far end makes it fine
  assert.ok(b.add([6, 0, 0, 0, 'foundation-low', 'timber']).ok);
  assert.ok(b.add([6, 0, 0, 3, 'wall', 'timber']).ok);
  assert.ok(b.add([5, 0, 1, 0, 'floor', 'timber']).ok);
  // nothing touching: refused
  assert.equal(b.check([20, 20, 2, 0, 'floor', 'timber']).reason, 'Nothing here to hold it up');
  // a piece that holds others can't be taken down
  const r = b.removeCheck([0, 0, 0, 0, 'foundation-low', 'timber']);
  assert.equal(r.ok, false); assert.match(r.reason, /holds up \d+ piece/);
  // the far floor only rests on the far wall: that wall can't go now, the end floor can
  assert.equal(b.removeCheck([6, 0, 0, 3, 'wall', 'timber']).ok, false);
  assert.ok(b.remove([5, 0, 1, 0, 'floor', 'timber']).ok); assert.ok(b.remove([6, 0, 0, 3, 'wall', 'timber']).ok);
});

test('ground support: fences, gates, light posts and pillars stand on the ground by themselves', () => {
  const b = newBase();          // base floor at 0.5 m over flat ground at 0: storey 0's foot is 0.5 m up (within 0.6)
  assert.ok(b.add([0, 0, 0, 0, 'fence', 'timber']).ok);
  for (let i = 1; i < 10; i++) assert.ok(b.add([i, 0, 0, 0, 'fence', 'stone']).ok, 'fence ' + i);
  assert.ok(b.add([10, 0, 0, 0, 'gate', 'alloy']).ok);
  assert.ok(b.add([12, 0, 0, 0, 'light', 'timber']).ok);
  // a wall is not a ground piece
  assert.equal(b.check([0, 3, 0, 0, 'wall', 'timber']).ok, false);
  // high in the air nothing stands on the ground
  const hi = createBase({ at: [0, 5, 0], pieces: P, ground: flat(0) });
  assert.equal(hi.check([0, 0, 0, 0, 'fence', 'timber']).ok, false);
});

test('the ground: water, ground over the floor and too-high foundations are refused with the way out', () => {
  const slope = { heightAt: (x) => x * 0.4, waterAt: () => null };       // 0.4 rise a metre along x (1.6 m a square)
  const b = createBase({ at: [0, 0.85, 0], pieces: P, ground: slope });      // top 0.85: ground −0.8 … 0.8 under (0, 0)
  assert.ok(b.add([0, 0, 0, 0, 'foundation-low', 'timber']).ok);            // ground −0.8 … +0.8 under it; top 0.6
  const hiSide = b.check([1, 0, 0, 0, 'foundation-low', 'timber']);           // ground 0.8 … 2.4 > the top
  assert.match(hiSide.reason, /The ground rises above the floor here .*build a storey higher/);
  const loSide = b.check([-2, 0, 0, 0, 'foundation-low', 'timber']);          // ground −4.0 … −2.4: 4.85 m deep, none reaches
  assert.match(loSide.reason, /^Too high above the ground \(4\.[89] m\)$/);
  const mid = b.check([-1, 0, 0, 0, 'foundation-low', 'timber']);             // ground −2.4 … −0.8: 3.25 m deep
  assert.match(mid.reason, /use Foundation 3 m/);
  assert.ok(b.check([-1, 0, 0, 0, 'foundation-tall', 'timber']).ok);
  const wet = createBase({ at: [0, 0.5, 0], pieces: P, ground: { heightAt: () => 0, waterAt: () => 0.4 } });
  assert.equal(wet.check([0, 0, 0, 0, 'foundation-low', 'timber']).reason, 'Can\'t build on water');
  // a floor where the ground is above it: build a foundation there instead
  const hill = createBase({ at: [0, 0.5, 0], pieces: P, ground: { heightAt: () => 1.2, waterAt: () => null } });
  hill.load([[0, 0, 1, 0, 0, 0]]);
  assert.match(hill.check([1, 0, 0, 0, 'floor', 'timber']).reason, /The ground is in the way/);
});

test('costs: the ghost says what a piece needs and refuses when the goods are short; refunds 100 % then 75 %', () => {
  let t = 1000;
  const b = newBase({ now: () => t });
  const stock = { plank: 10 };
  const have = g => stock[g] || 0;
  const r1 = b.check([0, 0, 0, 0, 'foundation-low', 'timber'], { have });
  assert.ok(r1.ok); assert.deepEqual(r1.cost, { plank: 8 });
  assert.equal(b.check([0, 0, 0, 0, 'foundation-tall', 'timber'], { have }).reason, 'Needs 16 Planks (you have 10)');
  assert.equal(b.check([0, 0, 0, 0, 'foundation-low', 'stone'], { have }).reason, 'Needs 6 Stone blocks (you have 0)');
  b.add([0, 0, 0, 0, 'foundation-low', 'timber']);
  b.add([0, 0, 0, 0, 'wall', 'timber']);
  t += 30000; assert.deepEqual(b.removeCheck([0, 0, 0, 0, 'wall', 'timber']).refund, { plank: 4 });
  t += 40000; assert.deepEqual(b.removeCheck([0, 0, 0, 0, 'wall', 'timber']).refund, { plank: 3 });
});

test('rows round-trip: saved, loaded, the same base (rows, drawing, colliders)', () => {
  const b = newBase({ yaw: snapYaw(0.8) });
  const add = r => { const x = b.add(r); assert.ok(x.ok, JSON.stringify(r) + ' ' + x.reason); };
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) add([i, j, 0, 0, ['foundation-low', 'foundation-mid', 'foundation-tall'][i], TIERS[(i + j) % 3]]);
  add([0, 0, 0, 0, 'wall', 'timber']); add([0, 0, 0, 3, 'wall-window', 'stone']); add([1, 0, 0, 0, 'wall-door', 'alloy']); add([2, 0, 0, 0, 'wall-wide', 'timber']);
  add([0, 1, 0, 3, 'wall-half', 'stone']); add([0, 0, 1, 0, 'floor', 'alloy']); add([1, 0, 1, 0, 'roof-slope', 'timber']);
  add([2, 1, 0, 0, 'pillar', 'stone']); add([3, 0, 0, 0, 'fence', 'timber']); add([3, 1, 0, 0, 'light', 'alloy']);
  const json = JSON.parse(JSON.stringify(b.toJSON()));
  assert.equal(json.v, 1);
  for (const r of json.rows) { assert.equal(r.length, 6); for (const v of r) assert.equal(typeof v, 'number'); }
  const c = fromJSON(json, { pieces: P, ground: flat(0) });
  assert.deepEqual(c.rows(), b.rows());
  assert.deepEqual(c.instances(), b.instances());
  assert.equal(c.colliders().length, b.colliders().length);
  assert.deepEqual(c.toJSON(), json);
  // the codes are append-only: these must never move
  assert.equal(PIECE_CODES[0], 'foundation-low'); assert.equal(PIECE_CODES[17], 'light'); assert.deepEqual(TIER_CODES, ['timber', 'stone', 'alloy']);
  for (const id of Object.keys(P.pieces)) assert.ok(PIECE_CODES.includes(id), id + ' has a code');
  // a broken row is skipped, not fatal
  const d = createBase({ at: [0, 0, 0], pieces: P }); assert.equal(d.load([[0, 0, 0, 0, 99, 0], [0, 0, 0, 0, 0, 0]]).skipped, 1); assert.equal(d.size, 1);
});

// ------------------------------------------------------------------ colliders = drawn
/** Is point p inside the closed triangle shell (triangles t0 … t1 of mesh)? Ray parity along a skewed direction. */
function insidePart(mesh, t0, t1, p) {
  const dir = [0.5773, 0.5774, 0.5773 + 1e-3];
  let hits = 0;
  for (let t = t0; t < t1; t++) {
    const a = mesh.idx[t * 3] * 3, b = mesh.idx[t * 3 + 1] * 3, c = mesh.idx[t * 3 + 2] * 3, P = mesh.pos;
    const v0 = [P[a], P[a + 1], P[a + 2]], e1 = [P[b] - v0[0], P[b + 1] - v0[1], P[b + 2] - v0[2]], e2 = [P[c] - v0[0], P[c + 1] - v0[1], P[c + 2] - v0[2]];
    const h = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]];
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
    const s = [p[0] - v0[0], p[1] - v0[1], p[2] - v0[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]) / det; if (v < 0 || u + v > 1) continue;
    if ((e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det > 0) hits++;
  }
  return hits % 2 === 1;
}
const insideDrawn = (S, p) => S.mesh.parts.some(pt => insidePart(S.mesh, pt.tri0, pt.tri1, p));
/** Sample points through a collider (a grid inside it, 1 cm in from its faces). */
function colliderSamples(c) {
  const out = [], n = 7;
  if (c.box) {
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let d = 0; d < n; d++) {
      const f = k => -1 + 2 * (k + 0.5) / n, lx = f(a) * (c.half[0] - 0.01), ly = f(b) * (c.half[1] - 0.01), lz = f(d) * (c.half[2] - 0.01);
      const cs = Math.cos(c.yaw || 0), sn = Math.sin(c.yaw || 0);
      out.push([c.box[0] + lx * cs + lz * sn, c.box[1] + ly, c.box[2] - lx * sn + lz * cs]);
    }
    return out;
  }
  const L = c.slope || c.hip;
  for (let a = 0; a < n; a++) for (let d = 0; d < n; d++) for (let b = 0; b < n; b++) {
    const x = L.x[0] + 0.01 + (L.x[1] - L.x[0] - 0.02) * (a + 0.5) / n, z0 = Math.min(L.z[0], L.z[1]), z1 = Math.max(L.z[0], L.z[1]), z = z0 + 0.01 + (z1 - z0 - 0.02) * (d + 0.5) / n;
    const probe = [x, 0, z];
    // find this column's top and bottom from the collider itself (bisection is not needed: insideCollider + a scan)
    let lo = Infinity, hi = -Infinity; for (let y = -6; y <= 6; y += 0.01) { probe[1] = y; if (insideCollider(c, probe)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }
    if (hi < lo) continue;
    out.push([x, lo + 0.01 + (hi - lo - 0.02) * (b + 0.5) / n, z]);
  }
  return out;
}

test('colliders = drawn: no invisible walls, nothing drawn that the walker passes through', () => {
  const bad = [];
  for (const kind of KINDS) for (const tier of TIERS) {
    const S = shapeOf(kind, tier);
    assert.ok(S.colliders.length, `${kind} ${tier} has colliders`);
    // (a) every point inside a collider is inside something drawn
    for (const c of S.colliders) for (const p of colliderSamples(c)) if (!insideDrawn(S, p)) { bad.push(`${kind}·${tier}: collider point ${p.map(v => v.toFixed(2))} is not drawn`); break; }
    // (b) every drawn part is within 5 cm of a collider (light strips and glass panes included)
    S.mesh.parts.forEach((pt, n) => {
      const P = S.mesh.pos;
      for (let t = pt.tri0; t < pt.tri1; t++) for (let k = 0; k < 3; k++) {
        const v = S.mesh.idx[t * 3 + k] * 3, q = [P[v], P[v + 1], P[v + 2]];
        if (!S.colliders.some(c => insideCollider(c, q, 0.05))) { bad.push(`${kind}·${tier}: part ${n} corner ${q.map(x => x.toFixed(2))} has no collider`); return; }
      }
    });
  }
  assert.deepEqual(bad, []);
});

test('the ramp: slope ≤ 0.27 (Drive Kit climbs it), up one storey; drawn top and collider agree', () => {
  for (const tier of TIERS) {
    const S = shapeOf('ramp', tier), deck = S.colliders.find(c => c.slope && c.slope.x[0] === -2 && c.slope.x[1] === 2);
    const L = deck.slope, slope = Math.abs((L.y[1] - L.y[0]) / (L.z[1] - L.z[0]));
    assert.ok(slope <= 0.27, 'collider slope ' + slope);
    assert.equal(L.y[1] - L.y[0], P.grid.storey);
    // the drawn deck's upward faces are no steeper
    const M = S.mesh, part = M.parts[0];
    for (let t = part.tri0; t < part.tri1; t++) {
      const v = M.idx[t * 3] * 3, ny = M.nrm[v + 1], nz = M.nrm[v + 2];
      if (ny > 0.5) assert.ok(Math.abs(nz / ny) <= 0.27 + 1e-6, 'face slope ' + Math.abs(nz / ny));
    }
  }
  // a whole base: a ramp from the ground to a first storey of foundations 3 m tall, the walker's surface along it
  const b = newBase({ at: [0, 0, 0] });
  b.add([0, -3, 1, 0, 'foundation-tall', 'stone']);
  assert.ok(b.add([0, 0, 0, 0, 'ramp', 'timber']).ok, b.check([0, 0, 0, 0, 'ramp', 'timber']).reason);
  let prev = b.surfaceAt(0, 2, 0.1);
  assert.ok(Math.abs(prev) < 0.01);
  for (let z = 2; z >= -10; z -= 0.5) { const s = b.surfaceAt(0, z, prev + 0.2); assert.ok(s !== null && s - prev <= 0.27 * 0.5 + 1e-6, 'z ' + z); prev = s; }
  assert.ok(Math.abs(prev - 3) < 0.01);
  // the ramp keeps its path clear
  assert.equal(b.check([0, -1, 0, 0, 'wall', 'timber']).ok, false);
});

test('the walker: stands on floors and stairs, is stopped by walls, steps onto a low foundation', () => {
  const b = newBase({ at: [0, 0.5, 0] });
  b.add([0, 0, 0, 0, 'foundation-low', 'stone']); b.add([1, 0, 0, 0, 'foundation-low', 'stone']);
  b.add([0, 0, 0, 3, 'wall', 'stone']);
  assert.equal(b.surfaceAt(0, 0, 0), 0.5, 'a 0.5 m foundation is a step up from the ground');
  // the wall on the west edge (x = −2) stops a walker coming from the west
  const [x] = b.push(-2.1, 0, 0.5); assert.ok(x < -2.1 - 0.2, 'pushed back out: ' + x);
  // but a walker high above it passes
  assert.deepEqual(b.push(-2.1, 0, 3.6), [-2.1, 0]);
  const st = b.add([1, 0, 0, 2, 'stairs', 'timber']); assert.ok(st.ok, st.reason);   // stairs on square (1, 0)'s foundation, climbing toward +z
  const s1 = b.surfaceAt(4, -1.8, 0.6), s2 = b.surfaceAt(4, 1.8, 3.4);
  assert.ok(Math.abs(s1 - 0.75) < 1e-6 && Math.abs(s2 - 3.5) < 1e-6, s1 + ' → ' + s2); assert.equal(b.check([1, 0, 1, 0, 'floor', 'timber']).reason, 'Keep the stairwell clear');
});

test('drawing: a foundation is a cap and a body down to the ground; joint posts where walls meet', () => {
  const b = createBase({ at: [0, 1.0, 0], pieces: P, ground: { heightAt: x => (x < 0 ? -0.5 : 0), waterAt: () => null } });
  b.add([0, 0, 0, 0, 'foundation-mid', 'stone']);
  b.add([0, 0, 0, 0, 'wall', 'stone']); b.add([0, 0, 0, 3, 'wall', 'stone']);
  const I = b.instances();
  assert.equal(I['found-cap|stone'].length, 1);
  const body = I['found-body|stone'][0];
  // top 1.0; the body reaches below the lowest ground (−0.5) by 0.3 m: from 0.77 down to −0.8
  assert.ok(Math.abs(body.y - 0.77) < 1e-9 && Math.abs(body.sy - 1.57) < 1e-9, JSON.stringify(body));
  assert.equal(I['joint-wall|stone'].length, 3, 'three corners: two wall ends + the corner they share');
  b.add([0, 0, 0, 0, 'pillar', 'timber']);
  assert.equal(b.instances()['joint-wall|stone'].length, 2, 'a pillar takes the joint post\'s place');
});

test('Drive Kit statics: boxes and the ramp as a tilted box whose top is the ramp', () => {
  const b = newBase({ at: [10, 0, 10], yaw: snapYaw(0.5) });
  b.add([0, -3, 1, 0, 'foundation-tall', 'stone']); b.add([0, 0, 0, 0, 'ramp', 'alloy']);
  const st = b.driveStatics(10, 10, 60);
  assert.ok(st.length > 4);
  const ramp = st.filter(s => s.key[0] === 's').sort((a, c) => c.half[0] - a.half[0])[0];
  // the tilted box's top face middle (centre + its own up × half thickness) is the ramp's middle top (1.5 m)
  const [x, y, z, w] = ramp.quat, up = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)];
  const top = ramp.at[1] + up[1] * ramp.half[1];
  assert.ok(Math.abs(top - 1.5) < 0.01, 'top ' + top);
  assert.ok(Math.abs(ramp.half[2] * 2 - Math.hypot(12, 3)) < 1e-6);
});

test('every piece in pieces.json is drawn in every tier, from atlas cells that exist', () => {
  for (const id of Object.keys(P.pieces)) for (const tier of TIERS) {
    const kind = P.pieces[id].foundation ? 'found-cap' : id;
    assert.ok(KINDS.includes(kind)); const S = shapeOf(kind, tier); assert.ok(S.mesh.idx.length > 0);
    for (const c of S.mesh.cell.filter((_, i) => i % 2 === 0)) assert.ok(Object.values(CELLS).includes(c));
    assert.ok(P.pieces[id].cost[tier], id + ' ' + tier + ' has a cost');
  }
});

test('Tabard mesh rules: every piece × tier has 0 faults', () => {
  const res = qaPieces();
  const bad = Object.entries(res).filter(([, r]) => Object.keys(r.faults).length).map(([id, r]) => id + ' ' + JSON.stringify(r.faults));
  assert.deepEqual(bad, []);
  assert.equal(Object.keys(res).length, KINDS.length * TIERS.length + Object.keys(FIXTURES).length);
});

test('placed things (fixtures.js): stand on y = 0, match their listed size, every part a collider, atlas cells only', () => {
  for (const [kind, F] of Object.entries(FIXTURES)) {
    const S = fixtureShape(kind), b = S.box;
    assert.ok(Math.abs(b[1]) < 1e-9, kind + ' stands on y = 0');
    assert.ok(Math.abs(b[3] - b[0] - F.w) < 0.02 && Math.abs(b[5] - b[2] - F.d) < 0.02 && Math.abs(b[4] - F.h) < 0.02, kind + ' size ' + b.join(','));
    assert.ok(S.colliders.length >= 3);
    for (const c of S.colliders) for (let a = 0; a < 3; a++) { assert.ok(c.box[a] - c.half[a] >= b[a] - 1e-6 && c.box[a] + c.half[a] <= b[a + 3] + 1e-6, kind + ' collider inside its bounds'); }
    for (const c of S.mesh.cell.filter((_, i) => i % 2 === 0)) assert.ok(Object.values(CELLS).includes(c));
  }
  assert.throws(() => fixtureShape('nothing'));
});
