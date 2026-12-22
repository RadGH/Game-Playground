// Transit Kit — track curves: every plan is tangent at every joint, never tighter than its radius, and lands exactly on
// its target. The kink detector is proven to catch a deliberate kink.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTrack, sampleTrack, checkPieces, sampleKink, splitPieces, reversePieces, pieceLength, pointAt, wrapPi } from '../js/track.js';

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const HALF_DEG = 0.5 * Math.PI / 180;

test('Dubins joins (both headings): tangent everywhere, radius kept, exact end pose — 1500 random cases', () => {
  for (let i = 0; i < 1500; i++) {
    const from = { x: rnd() * 60 - 30, z: rnd() * 60 - 30, heading: rnd() * 6.283 }, to = { x: rnd() * 60 - 30, z: rnd() * 60 - 30, heading: rnd() * 6.283 };
    const r = 2 + rnd() * 20;
    const p = planTrack({ from, to, radius: r });
    assert.ok(p.ok, 'a Dubins path always exists');
    const c = checkPieces(p.pieces, { minRadius: r });
    assert.ok(c.kink < HALF_DEG, `kink ${c.kink}`);
    assert.ok(c.gap < 1e-6);
    assert.ok(c.minRadius >= r - 1e-9, 'radius never below the minimum');
    const s = sampleTrack(p.pieces, 0.25), e = s[s.length - 1];
    assert.ok(Math.hypot(e.x - to.x, e.z - to.z) < 1e-5);
    assert.ok(Math.abs(wrapPi(e.heading - to.heading)) < 1e-5);
    assert.ok(Math.hypot(s[0].x - from.x, s[0].z - from.z) < 1e-9 && Math.abs(wrapPi(s[0].heading - from.heading)) < 1e-9);
    assert.ok(sampleKink(s) < HALF_DEG, 'no kink between samples');
    assert.ok(Math.abs(p.length - s[s.length - 1].s) < 1e-6);
  }
});

test('arc then straight (start heading only): tangent, shorter side, reaches the target; too sharp says why', () => {
  let tooSharp = 0;
  for (let i = 0; i < 1500; i++) {
    const from = { x: 0, z: 0, heading: rnd() * 6.283 }, to = { x: rnd() * 80 - 40, z: rnd() * 80 - 40 };
    const r = 2 + rnd() * 12;
    const p = planTrack({ from, to, radius: r });
    const c = checkPieces(p.pieces, { minRadius: r });
    assert.ok(c.kink < HALF_DEG && c.minRadius >= r - 1e-9);
    assert.ok(p.pieces.length <= 2 && (p.pieces.length < 2 || p.pieces[1].type === 'line'));
    const s = sampleTrack(p.pieces);
    if (p.ok) assert.ok(Math.hypot(s.at(-1).x - to.x, s.at(-1).z - to.z) < 1e-6);
    else { tooSharp++; assert.match(p.why, /too sharp/i); assert.ok(p.needRadius < r); }
  }
  assert.ok(tooSharp > 0, 'some random targets fall inside the turning circle on their side');
  // a target straight ahead is one straight piece; one just beside the start is too sharp
  const ahead = planTrack({ from: { x: 0, z: 0, heading: 0 }, to: { x: 20, z: 0 }, radius: 7 });
  assert.equal(ahead.pieces.length, 1); assert.equal(ahead.pieces[0].type, 'line');
  const beside = planTrack({ from: { x: 0, z: 0, heading: 0 }, to: { x: 1, z: 3 }, radius: 7 });
  assert.equal(beside.ok, false);
});

test('no headings: a straight line; end heading only: planned backwards, still tangent at the end', () => {
  const line = planTrack({ from: { x: 0, z: 0 }, to: { x: 3, z: 4 }, radius: 5 });
  assert.equal(line.length, 5);
  const back = planTrack({ from: { x: 0, z: 0 }, to: { x: 30, z: 10, heading: Math.PI / 2 }, radius: 6 });
  assert.ok(back.ok);
  const s = sampleTrack(back.pieces);
  assert.ok(Math.abs(wrapPi(s.at(-1).heading - Math.PI / 2)) < 1e-6);
  assert.ok(Math.hypot(s[0].x, s[0].z) < 1e-6);
});

test('split and reverse keep the curve: same points, same length', () => {
  const p = planTrack({ from: { x: 0, z: 0, heading: 0.3 }, to: { x: 40, z: -12, heading: 2.5 }, radius: 7 });
  const L = p.length;
  for (const cut of [0.1, L / 3, L / 2, L - 0.2]) {
    const [a, b] = splitPieces(p.pieces, cut);
    const la = a.reduce((s, q) => s + pieceLength(q), 0), lb = b.reduce((s, q) => s + pieceLength(q), 0);
    assert.ok(Math.abs(la - cut) < 1e-9 && Math.abs(la + lb - L) < 1e-9);
    const m = pointAt(p.pieces, cut), b0 = pointAt(b, 0);
    assert.ok(Math.hypot(m.x - b0.x, m.z - b0.z) < 1e-9);
    assert.ok(checkPieces([...a, ...b]).ok);
  }
  const r = reversePieces(p.pieces), s = sampleTrack(r), f = sampleTrack(p.pieces);
  assert.ok(Math.hypot(s[0].x - f.at(-1).x, s[0].z - f.at(-1).z) < 1e-9);
  assert.ok(Math.abs(wrapPi(s[0].heading - f.at(-1).heading - Math.PI)) < 1e-9);
  assert.ok(checkPieces(r).ok);
});

test('the checks can fail: a deliberate kink and a too-tight arc are caught', () => {
  const kinked = [{ type: 'line', x0: 0, z0: 0, x1: 10, z1: 0 }, { type: 'line', x0: 10, z0: 0, x1: 20, z1: 2 }];
  const c = checkPieces(kinked);
  assert.equal(c.ok, false);
  assert.ok(c.kink > HALF_DEG);
  assert.ok(sampleKink(sampleTrack(kinked)) > HALF_DEG, 'the sample-level kink detector sees it too');
  const p = planTrack({ from: { x: 0, z: 0, heading: 0 }, to: { x: 20, z: 20, heading: Math.PI / 2 }, radius: 4 });
  assert.equal(checkPieces(p.pieces, { minRadius: 7 }).ok, false, 'radius 4 is below a 7 minimum');
  // a gentle curve sampled densely is NOT a kink
  assert.ok(sampleKink(sampleTrack(p.pieces, 0.05)) < 1e-6);
});
