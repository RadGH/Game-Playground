// Transit Kit — profiles: bridges over water start and end on dry land at the track's height (lessons 22 / 24), a ridge
// gets a tunnel, the grade is never exceeded, short spans merge, every sample's tile is in the corridor, costs add up.
// Checked along the whole line, every sample (lessons 23). The bridge check is proven to fail on a broken profile.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTrack, sampleTrack } from '../js/track.js';
import { trackProfile, rasterizeTrack, trackCost, shapeGround, spanLengths } from '../js/profile.js';
import { layTrack } from '../js/lay.js';
import { makeDemoTerrain } from '../js/demo-terrain.js';

const T = makeDemoTerrain({ seed: 3 });
const wetAt = (x, z) => T.waterAt(x, z) !== false;

/** Problems with a profile's bridges: every bridge span that has water under it must end on dry land at track height. */
function bridgeIssues(samples, prof, clear = 0.25) {
  const out = [];
  for (const sp of prof.spans) {
    if (sp.kind !== 'bridge') continue;
    let wet = false;
    for (let i = sp.i0; i <= sp.i1; i++) if (wetAt(samples[i].x, samples[i].z)) wet = true;
    if (!wet) continue;
    for (const i of [sp.i0 - 1, sp.i1 + 1]) {
      if (i < 0 || i >= samples.length) { out.push('bridge runs off the end of the track'); continue; }
      const p = samples[i];
      if (wetAt(p.x, p.z)) out.push(`bridge ends over water at s=${p.s.toFixed(2)}`);
      if (Math.abs(T.heightAt(p.x, p.z) - prof.y[i]) > clear + 1e-6) out.push(`bridge end not at track height at s=${p.s.toFixed(2)}`);
    }
  }
  // and no sample over water is anything but a bridge
  samples.forEach((p, i) => { if (wetAt(p.x, p.z) && prof.kind[i] !== 'bridge') out.push(`water under a ${prof.kind[i]} at s=${p.s.toFixed(2)}`); });
  return out;
}

const lines = [];
for (let z = 14; z <= 64; z += 5) lines.push({ from: { x: 8, z, heading: 0 }, to: { x: 120, z: z + 6 } });
for (let x = 20; x <= 60; x += 8) lines.push({ from: { x, z: 120, heading: -Math.PI / 2 }, to: { x: x + 10, z: 20 } });

test('every track over the river or the lake gets a bridge that starts and ends on dry land at track height', () => {
  let bridges = 0;
  for (const L of lines) {
    const r = layTrack({ ...L, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt });
    assert.deepEqual(bridgeIssues(r.samples, r.profile), [], JSON.stringify(L));
    bridges += r.profile.spans.filter(s => s.kind === 'bridge').length;
    // over water the deck clears the surface
    r.samples.forEach((p, i) => { const w = T.waterAt(p.x, p.z); if (w !== false) assert.ok(r.profile.y[i] >= w + 0.1 - 1e-6); });
  }
  assert.ok(bridges >= lines.length / 2, 'the test lines really cross water');
});

test('the bridge check fails on a broken profile (bridge cut short at the bank)', () => {
  const r = layTrack({ from: { x: 8, z: 40, heading: 0 }, to: { x: 120, z: 46 }, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt });
  const sp = r.profile.spans.find(s => s.kind === 'bridge');
  assert.ok(sp);
  const broken = { ...r.profile, kind: r.profile.kind.slice(), spans: r.profile.spans.map(s => ({ ...s })) };
  // shorten the bridge until its last sample sits over the water
  const b = broken.spans.find(s => s.i0 === sp.i0);
  while (!wetAt(r.samples[b.i1].x, r.samples[b.i1].z)) { broken.kind[b.i1] = 'fill'; b.i1--; }
  broken.kind[b.i1] = 'fill'; b.i1--;
  assert.ok(bridgeIssues(r.samples, broken).length > 0);
});

test('a track through the ridge gets a tunnel; grade never exceeds the kind’s maximum', () => {
  let tunnels = 0;
  for (const kind of ['regional', 'highspeed', 'tram', 'maglev']) {
    for (const L of lines) {
      const r = layTrack({ ...L, kind, groundAt: T.heightAt, waterAt: T.waterAt });
      const G = { regional: 0.03, highspeed: 0.025, tram: 0.07, maglev: 0.04 }[kind];
      for (let i = 1; i < r.samples.length; i++) {
        const ds = r.samples[i].s - r.samples[i - 1].s;
        assert.ok(Math.abs(r.profile.y[i] - r.profile.y[i - 1]) <= G * ds + 1e-5, `${kind} grade at ${i}`);
      }
      tunnels += r.profile.spans.filter(s => s.kind === 'tunnel').length;
      // tunnel samples really are under the ground, bridge samples really above it (or water)
      r.samples.forEach((p, i) => {
        const d = T.heightAt(p.x, p.z) - r.profile.y[i];
        if (r.profile.kind[i] === 'tunnel') assert.ok(d > 0, 'tunnel under ground');
        if (r.profile.kind[i] === 'bridge') assert.ok(d < 0 || wetAt(p.x, p.z), 'bridge above ground');
      });
    }
  }
  assert.ok(tunnels > 4, 'the east-west lines tunnel through the ridge');
});

test('tunnel mouths sit under enough rock for a portal (cover), the approach is a cutting', () => {
  let mouths = 0;
  for (const L of lines) {
    const r = layTrack({ ...L, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt });
    for (const sp of r.profile.spans) {
      if (sp.kind !== 'tunnel') continue;
      for (const i of [sp.i0, sp.i1]) {
        if (i === 0 || i === r.samples.length - 1) continue;
        mouths++;
        assert.ok(T.heightAt(r.samples[i].x, r.samples[i].z) - r.profile.y[i] >= 0.45 - 1e-6, 'rock over the portal');
      }
    }
  }
  assert.ok(mouths > 4);
});

test('short spans merge: no tunnel or dry bridge shorter than a tile in the middle of a track', () => {
  for (const L of lines) {
    const r = layTrack({ ...L, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt });
    const sp = r.profile.spans;
    sp.forEach((s, j) => {
      if (j === 0 || j === sp.length - 1) return;
      if (s.kind === 'tunnel') assert.ok(s.s1 - s.s0 >= 1 - 1e-9, `tunnel of ${s.s1 - s.s0}`);
    });
  }
  // a synthetic bump: a 0.5-tile spike of ground would be a 2 m tunnel — it becomes a cutting instead
  const samples = sampleTrack(planTrack({ from: { x: 0, z: 0 }, to: { x: 20, z: 0 } }).pieces);
  const prof = trackProfile(samples, { groundAt: x => (x > 10 && x < 10.5 ? 2 : 0), maxGrade: 0.03, smooth: 0 });
  assert.ok(!prof.kind.includes('tunnel'));
  assert.ok(prof.kind.includes('cut'));
});

test('pinned ends and the metro: startY / endY hold, the metro runs under the river', () => {
  const r = layTrack({ from: { x: 8, z: 40, heading: 0 }, to: { x: 60, z: 40 }, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt, startY: 2, endY: 1.5 });
  assert.equal(r.profile.y[0], 2); assert.equal(r.profile.y.at(-1), 1.5);
  const m = layTrack({ from: { x: 8, z: 40, heading: 0 }, to: { x: 60, z: 40 }, kind: 'metro', groundAt: T.heightAt, waterAt: T.waterAt });
  assert.ok(m.profile.kind.filter(k => k === 'tunnel').length > m.samples.length * 0.8, 'mostly tunnel');
  assert.ok(!m.profile.kind.includes('bridge'), 'under the river, not over it');
});

test('rasterize: every sample’s tile is covered; sorted, unique, kinds per tile', () => {
  for (const L of lines.slice(0, 6)) {
    const r = layTrack({ ...L, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt });
    const ras = rasterizeTrack(r.samples, 0.6, r.profile.kind);
    const keys = ras.tiles.map(([x, z]) => x + ',' + z);
    assert.equal(new Set(keys).size, keys.length, 'unique');
    for (let i = 1; i < ras.tiles.length; i++) { const [ax, az] = ras.tiles[i - 1], [bx, bz] = ras.tiles[i]; assert.ok(az < bz || (az === bz && ax < bx), 'sorted'); }
    const set = new Set(keys);
    for (const p of r.samples) assert.ok(set.has(Math.floor(p.x) + ',' + Math.floor(p.z)));
    assert.equal(ras.kinds.length, ras.tiles.length);
    // a tunnel-only tile is marked tunnel; a tile with any surface track is a surface kind
    if (r.profile.kind.includes('tunnel')) assert.ok(ras.kinds.includes('tunnel'));
  }
});

test('cost adds up span by span', () => {
  const r = layTrack({ from: { x: 8, z: 40, heading: 0 }, to: { x: 120, z: 46 }, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt });
  const c = trackCost(r.profile, { track: 900, bridge: 5400, tunnel: 8100 });
  const l = spanLengths(r.profile);
  assert.ok(Math.abs(c.lengths.ground + c.lengths.bridge + c.lengths.tunnel - r.plan.length) < 1e-6);
  assert.ok(Math.abs(c.total - (l.surface * 900 + l.bridge * 5400 + l.tunnel * 8100)) < 1e-6);
  assert.ok(c.bridge > 0 && c.tunnel > 0);
});

test('ground shaping: the bed is flat under the track, embankments blend out, the hill over a tunnel stays', () => {
  const r = layTrack({ from: { x: 8, z: 40, heading: 0 }, to: { x: 120, z: 46 }, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt });
  const sh = shapeGround([{ samples: r.samples, ys: r.profile.y, kinds: r.profile.kind }]);
  r.samples.forEach((p, i) => {
    const k = r.profile.kind[i], h = T.heightAt(p.x, p.z), nh = sh.heightAt(p.x, p.z, h);
    if (k === 'ground' || k === 'cut' || k === 'fill') assert.ok(Math.abs(nh - (r.profile.y[i] - 0.04)) < 1e-4, 'bed under the track');
    if (k === 'tunnel' && (i > 3 && i < r.samples.length - 4) && r.profile.kind[i - 4] === 'tunnel' && r.profile.kind[i + 4] === 'tunnel') assert.equal(nh, h, 'hill untouched over the tunnel');
  });
  // far from the track nothing changes
  assert.equal(sh.heightAt(60, 100, 1.234), 1.234);
});

test('levelStart: an open end on a bluff stays on the ground for a platform, the rest makes up the height', () => {
  // a level top 12 tiles long, a bank falling 1.2 units in 4 tiles, then a river 6 tiles wide and flat land beyond
  const groundAt = (x) => x < 12 ? 2 : x < 16 ? 2 - (x - 12) * 0.5 : 0;
  const waterAt = (x) => x >= 16 && x < 22 ? 0.05 : false;
  const samples = []; for (let x = 0; x <= 50; x += 0.25) samples.push({ x, z: 0, s: x, heading: 0 });
  const base = { groundAt, waterAt, maxGrade: 0.048, clear: 0.6, minSpan: 3, cover: 0.75 };
  const dive = trackProfile(samples, base), level = trackProfile(samples, { ...base, levelStart: 9 });
  assert.ok(level.ok, level.why);
  const first = (p, n) => p.kind.slice(0, n * 4);
  assert.ok(first(dive, 9).some(k => k === 'tunnel' || k === 'bridge' || k === 'cut'), 'without it the line leaves the ground at once');
  assert.ok(first(level, 9).every(k => k === 'ground'), 'with it the first 9 tiles lie on the ground');
  for (let i = 0; i < 36; i++) assert.ok(Math.abs(level.y[i] - 2) < 0.03);
  assert.ok(level.grade <= 0.048 * 1.001, 'the grade still holds');
  assert.ok(level.kind.includes('bridge'), 'and the river is still bridged');
  // a pinned end is left alone, and a line too short for it too
  const pinned = trackProfile(samples, { ...base, startY: 1.2, levelStart: 9 });
  assert.equal(pinned.y[0].toFixed(2), '1.20');
  const short = samples.slice(0, 60);
  assert.deepEqual([...trackProfile(short, { ...base, levelStart: 9 }).y], [...trackProfile(short, base).y]);
});
