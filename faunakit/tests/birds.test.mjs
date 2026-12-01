// Birds: same seed = same bird; nothing is NaN; folded wings lie against the body.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BIRDS, birdSpec, birdMesh } from '../js/birds.js';
import { PART } from '../js/geo.js';

test('same seed → the same bird; other seeds → other birds', () => {
  for (const k of Object.keys(BIRDS)) {
    const a = birdMesh(birdSpec(k, { seed: 42 }), 'medium').arrays, b = birdMesh(birdSpec(k, { seed: 42 }), 'medium').arrays;
    assert.deepEqual(a.position, b.position, k); assert.deepEqual(a.paint, b.paint, k);
    const specs = new Set([1, 2, 3, 4, 5, 6, 7, 8].map(s => { const p = birdSpec(k, { seed: s }); return p.look + ':' + p.size.toFixed(3); }));
    assert.ok(specs.size > 2, `${k}: seeds give too few variations`);
  }
});

test('every kind, look and detail level: no NaN, triangles in budget, Low lighter than High', () => {
  for (const k of Object.keys(BIRDS)) for (let l = 0; l < BIRDS[k].looks.length; l++) {
    const hi = birdMesh(birdSpec(k, { seed: 3, look: l }), 'high'), lo = birdMesh(birdSpec(k, { seed: 3, look: l }), 'low');
    for (const arr of [hi.arrays.position, hi.arrays.normal, hi.arrays.fold, hi.arrays.shade, lo.arrays.position]) for (const v of arr) assert.ok(Number.isFinite(v), `${k}/${l}: NaN`);
    assert.ok(hi.arrays.triangles < 6000, `${k}: ${hi.arrays.triangles} triangles`);
    assert.ok(lo.arrays.triangles < hi.arrays.triangles * 0.75, `${k}: Low is not lighter`);
    assert.ok(hi.wingSpan > 0 && hi.height > 0);
  }
});

test('folded wings stay against the body (inside its width, not sticking out)', () => {
  for (const k of Object.keys(BIRDS)) {
    if (k === 'bat') continue;
    const spec = birdSpec(k, { seed: 5, look: 0 }), a = birdMesh(spec, 'medium').arrays;
    let maxBody = 0, maxFold = 0;
    for (let i = 0; i < a.vertices; i++) {
      const part = a.anim[i * 4];
      if (part === PART.body) maxBody = Math.max(maxBody, Math.abs(a.position[i * 3]));
      if (part === PART.wing) maxFold = Math.max(maxFold, Math.abs(a.fold[i * 3]));
    }
    assert.ok(maxFold <= maxBody * 1.25 + spec.len * 0.05, `${k}: folded wing ${maxFold.toFixed(3)} m out vs body ${maxBody.toFixed(3)} m`);
  }
});

// ---- the neck: one continuous surface from the body through the throat into the head, in every pose
import { headDeform, birdCalibration } from '../js/birds.js';
const POSES = [{}, { peck: 0.9 }, { peck: 1.3 }, { look: 1.6 }, { look: -1.6 }, { peck: 0.9, look: 1.2 }, { roll: 0.7 }, { peck: -0.6, look: -1, roll: -0.7 }, { peck: 0.7 }];
const ringOf = (a, start, segs) => Array.from({ length: segs + 1 }, (_, j) => [a.position[(start + j) * 3], a.position[(start + j) * 3 + 1], a.position[(start + j) * 3 + 2]]);
const moved = (a, i, pivot, pose) => headDeform([a.position[i * 3], a.position[i * 3 + 1], a.position[i * 3 + 2]], a.anim[i * 4 + 1], pivot, pose);

test('neck joins: the tube starts ON the body\'s last ring and ends inside the head, perched, pecking, looking round and banking (every kind and look)', () => {
  let worst = 0;
  for (const k of Object.keys(BIRDS)) for (let l = 0; l < BIRDS[k].looks.length; l++) {
    const m = birdMesh(birdSpec(k, { seed: 4, look: l }), 'medium'), a = m.arrays, J = m.joins;
    for (const pose of POSES) {
      // body points never move with the head; the tube's first ring must stay exactly on them (no gap at the chest)
      const body = ringOf(a, J.bodyRing, J.segs), first = Array.from({ length: J.segs + 1 }, (_, j) => moved(a, J.neckStart + j, J.pivot, pose));
      const gap = Math.max(...first.map((p, j) => Math.hypot(p[0] - body[j][0], p[1] - body[j][1], p[2] - body[j][2])));
      worst = Math.max(worst, gap);
      assert.ok(gap < 1e-6, `${k}/${l} ${JSON.stringify(pose)}: chest seam opens ${gap.toFixed(5)} m`);
      // the tube's last ring lies inside the head (moved the same way), so no open end or gap shows at the head
      const H = J.head;
      for (let j = 0; j <= J.segs; j++) {
        const p = moved(a, J.neckEndRing + j, J.pivot, pose), c = headDeform(H.c, 0, J.pivot, pose);
        // undo the head's own turn to test against its (axis-aligned) oval
        const back = headDeform(p, 0, c, {});
        const q = [back[0] - c[0], back[1] - c[1], back[2] - c[2]];
        const inv = rotBack(q, pose);
        const e = (inv[0] / H.r[0]) ** 2 + (inv[1] / H.r[1]) ** 2 + (inv[2] / H.r[2]) ** 2;
        assert.ok(e <= 1.0001, `${k}/${l} ${JSON.stringify(pose)}: neck end pokes out of the head (${e.toFixed(3)})`);
      }
    }
    // no sharp step along the tube: each ring's size within ×1.6 of the next, rings never further apart than the body is thick
    const segs = J.segs, rings = Math.round((J.headStart - J.neckStart) / (segs + 1));
    let prev = null;
    for (let r = 0; r < rings; r++) {
      const ring = ringOf(a, J.neckStart + r * (segs + 1), segs), c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length, s[2] + p[2] / ring.length], [0, 0, 0]);
      const rad = ring.reduce((s, p) => s + Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), 0) / ring.length;
      if (prev) {
        assert.ok(rad / prev.rad < 1.6 && prev.rad / rad < 1.6, `${k}/${l}: neck steps from ${prev.rad.toFixed(4)} to ${rad.toFixed(4)} m`);
        assert.ok(Math.hypot(c[0] - prev.c[0], c[1] - prev.c[1], c[2] - prev.c[2]) < m.S * 0.4, `${k}/${l}: neck rings too far apart`);
      }
      prev = { rad, c };
    }
  }
  assert.ok(worst < 1e-6);
});
// the inverse of headDeform's rotation (x, then y, then z) for a vector
function rotBack(v, { peck = 0, look = 0, roll = 0 }) {
  const rot = (v, ax, a) => { const c = Math.cos(a), s = Math.sin(a), cr = [ax[1] * v[2] - ax[2] * v[1], ax[2] * v[0] - ax[0] * v[2], ax[0] * v[1] - ax[1] * v[0]], d = ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2]; return [0, 1, 2].map(i => v[i] * c + cr[i] * s + ax[i] * d * (1 - c)); };
  return rot(rot(rot(v, [0, 0, 1], -roll), [0, 1, 0], -look), [1, 0, 0], -peck);
}

test('the head turns with the top of the neck, the chest not at all (weights run 0 → 1 smoothly along the tube)', () => {
  for (const k of Object.keys(BIRDS)) {
    const m = birdMesh(birdSpec(k, { seed: 2, look: 0 }), 'medium'), a = m.arrays, J = m.joins;
    const w = i => 1 - a.anim[i * 4 + 1];
    assert.equal(w(J.neckStart), 0, k);
    assert.ok(w(J.neckEndRing) > 0.999, `${k}: neck end weight ${w(J.neckEndRing)}`);
    for (let i = J.headStart; i < J.headEnd; i++) assert.equal(a.anim[i * 4 + 1], 0, `${k}: a head point that does not turn fully`);
    let last = 0;
    for (let i = J.neckStart; i < J.headStart; i += J.segs + 1) { assert.ok(w(i) >= last - 1e-9, `${k}: weight goes back down`); last = w(i); }
  }
});

// ---- true size (data: BIRDS[kind].real), measured on the built model
test('every kind is built at its real size: length and wingspan within 10 %, standing height within 25 %; each look at its own length', () => {
  for (const k of Object.keys(BIRDS)) {
    const R = BIRDS[k].real;
    assert.ok(R.length > 0 && R.span > 0 && R.height > 0 && R.cm.length === BIRDS[k].looks.length, `${k}: real sizes missing`);
    const s = birdSpec(k, { seed: 9, look: 0 }), m = birdMesh(s, 'low'), f = s.size;
    const near = (v, want, tol, what) => assert.ok(Math.abs(v / f / want - 1) <= tol, `${k} ${what}: ${(v / f).toFixed(3)} m, real ${want} m`);
    near(m.measure.length, R.length, 0.1, 'length'); near(m.measure.span, R.span, 0.1, 'wingspan'); near(m.measure.height, R.height, 0.25, 'height');
    for (let l = 0; l < R.cm.length; l++) {
      const sl = birdSpec(k, { seed: 9, look: l }), ml = birdMesh(sl, 'low');
      const want = R.cm[l] / 100 * sl.size / sl.fit;   // (size = the look's fit × a small natural spread)
      assert.ok(Math.abs(ml.measure.length / want - 1) < 0.1,   // tails vary ±10 % by seed
        `${k}/${BIRDS[k].looks[l].name}: ${ml.measure.length.toFixed(3)} m, real ${R.cm[l]} cm`);
    }
  }
  assert.ok(birdCalibration('heron').S > birdCalibration('songbird').S * 4);
});

test('heron: legs long and not hair-thin, the long neck in an S', () => {
  const m = birdMesh(birdSpec('heron', { seed: 1, look: 0 }), 'high'), a = m.arrays;
  let legTop = 0, minR = Infinity;
  const legs = [];
  for (let i = 0; i < a.vertices; i++) if (a.anim[i * 4] === PART.leg) { legs.push(i); legTop = Math.max(legTop, a.position[i * 3 + 1]); }
  assert.ok(legTop > 0.45, `heron legs only ${legTop.toFixed(2)} m tall`);
  // the shank's thickness: points of one leg at mid-height spread at least 1.2 cm across
  const mid = legs.filter(i => Math.abs(a.position[i * 3 + 1] - 0.2) < 0.02 && a.position[i * 3] > 0);
  const xs = mid.map(i => a.position[i * 3]), zs = mid.map(i => a.position[i * 3 + 2]);
  minR = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  assert.ok(minR > 0.012, `heron shank only ${(minR * 100).toFixed(1)} cm across`);
  // S-neck: the tube's centre line goes forward, back, then forward again
  const J = m.joins, zsC = [];
  for (let i = J.neckStart; i < J.headStart; i += J.segs + 1) { let z = 0; for (let j = 0; j <= J.segs; j++) z += a.position[(i + j) * 3 + 2]; zsC.push(z / (J.segs + 1)); }
  let turns = 0; for (let i = 2; i < zsC.length; i++) if (Math.sign(zsC[i] - zsC[i - 1]) !== Math.sign(zsC[i - 1] - zsC[i - 2]) && Math.abs(zsC[i] - zsC[i - 1]) > 1e-4) turns++;
  assert.ok(turns >= 2, `heron neck is not an S (${turns} turns)`);
});
