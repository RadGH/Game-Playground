// Every rigged four-legged model the kit walks: it faces +Z (no moonwalking — the riding horse's first rig had its head
// bone in the tail), its legs are where their names say, left and right legs match, and nothing at the bottom of a leg
// is left behind (the Quaternius deer's hooves hang on IK bones outside the leg: they must be listed as `hoofs`).
// And the gait itself: every planted foot travels backward under a body that moves forward, in every gait.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { glbJoints, glbJson, rigFacing } from '../js/glb-rig.js';
import { GAITS, footAt, gaitClock, LEGS } from '../js/gait-core.js';

const ROOT = new URL('../../', import.meta.url);
const RIGS = JSON.parse(readFileSync(new URL('../data/rigs.json', import.meta.url), 'utf8'));
const models = Object.entries(RIGS.models).filter(([, m]) => m.file && existsSync(new URL(m.file, ROOT)));

test('every model faces +Z with its legs where their names say', () => {
  assert.ok(models.length >= 8);
  for (const [id, m] of models) {
    const f = rigFacing(glbJoints(readFileSync(new URL(m.file, ROOT))), RIGS.rigs[m.rig]);
    assert.deepEqual(f.problems, [], `${id}: ${f.problems.join('; ')}`);
    assert.equal(f.forward, 1, `${id} faces backwards (head behind the hips): it would moonwalk`);
    // the mesh agrees with the bones: the highest point at the head end (ears / head above the rump)
    const buf = readFileSync(new URL(m.file, ROOT)), j = glbJson(buf), bin = 20 + buf.readUInt32LE(12) + 8;
    const acc = j.accessors[j.meshes[0].primitives[0].attributes.POSITION], bv = j.bufferViews[acc.bufferView], off = bin + (bv.byteOffset || 0) + (acc.byteOffset || 0);
    if (acc.componentType === 5126 && !acc.normalized && m.rig === 'quad_rig') {
      // the head end of a model carries more detail (eyes, ears, mouth, horns) than the tail end: count the points in
      // the front and back fifths of its length — the head bone must be at the busier end (caught the dog, otter and
      // mammoth rigged back to front, 2026-11-30)
      let z0 = Infinity, z1 = -Infinity; const zs = [];
      for (let i = 0; i < acc.count; i++) { const z = buf.readFloatLE(off + i * 12 + 8); zs.push(z); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const L = z1 - z0, front = zs.filter(z => z > z1 - L * 0.2).length, back = zs.filter(z => z < z0 + L * 0.2).length;
      assert.ok(front > back * 0.9, `${id}: the mesh's busier end (its head) is at the back — rigged back to front (front ${front} points, back ${back})`);
    }
  }
});

test('left and right legs match, fore and hind legs have length, knees bend the right way', () => {
  for (const [id, m] of models) {
    const f = rigFacing(glbJoints(readFileSync(new URL(m.file, ROOT))), RIGS.rigs[m.rig]);
    for (const [a, b] of [['lf', 'rf'], ['lh', 'rh']]) {
      const A = f.legs[a], B = f.legs[b];
      assert.ok(A && B, `${id}: ${a}/${b} missing`);
      assert.ok(Math.abs(A.l1 - B.l1) / A.l1 < 0.12 && Math.abs(A.l2 - B.l2) / A.l2 < 0.12, `${id}: ${a} and ${b} differ (${A.l1.toFixed(3)}/${A.l2.toFixed(3)} vs ${B.l1.toFixed(3)}/${B.l2.toFixed(3)})`);
      // the leg can reach the ground from its top joint (otherwise the reach is always over-stretched and wobbles)
      assert.ok(A.l1 + A.l2 > (A.top[1] - A.end[1]) * 0.98, `${id}: ${a} too short to reach its own foot`);
    }
    // two-bone reach over a whole stride: the knee never flips to the wrong side and never jumps between frames
    for (const [k, L] of Object.entries(f.legs)) {
      const pole = k[1] === 'f' ? 1 : -1, l1 = L.l1, l2 = L.l2, H = L.top, home = L.end;
      let prev = null;
      for (let i = 0; i <= 60; i++) {
        const foot = footAt(i / 60, 0.6), reach = (l1 + l2) * 0.6;
        const T = [home[0], home[1] + foot.lift * (l1 + l2) * 0.15, home[2] + foot.along * reach];
        const d0 = [T[0] - H[0], T[1] - H[1], T[2] - H[2]]; let d = Math.hypot(...d0);
        const dir = d0.map(v => v / d); d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.999);
        let P = [0, 0, pole]; const pd = P[2] * dir[2]; P = [-dir[0] * pd, -dir[1] * pd, pole - dir[2] * pd]; const pl = Math.hypot(...P); P = P.map(v => v / pl);
        const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
        const knee = [0, 1, 2].map(c => H[c] + dir[c] * a + P[c] * h);
        assert.ok(Math.sign(knee[2] - (H[2] + dir[2] * a)) === pole || h < 1e-6, `${id}: ${k} knee on the wrong side`);
        if (prev) assert.ok(Math.hypot(knee[0] - prev[0], knee[1] - prev[1], knee[2] - prev[2]) < (l1 + l2) * 0.12, `${id}: ${k} knee jumps`);
        prev = knee;
      }
    }
  }
});

test('nothing at the bottom of a leg is left behind (IK hooves are listed)', () => {
  for (const [id, m] of models) {
    const rig = RIGS.rigs[m.rig], buf = readFileSync(new URL(m.file, ROOT)), j = glbJson(buf), P = glbJoints(buf);
    const joints = new Set((j.skins || []).flatMap(s => s.joints).map(i => j.nodes[i].name));
    const kids = new Map(); j.nodes.forEach(n => kids.set(n.name, (n.children || []).map(c => j.nodes[c].name)));
    const below = name => { const out = new Set(); const walk = n => { out.add(n); for (const c of kids.get(n) || []) walk(c); }; walk(name); return out; };
    const carried = new Set();
    for (const names of Object.values(rig.legs)) for (const n of below(names[0])) carried.add(n);
    for (const n of Object.values(rig.hoofs || {})) for (const c of below(n)) carried.add(c);
    const lowest = Math.min(...Object.values(rig.legs).map(names => P.get(names[1])?.[1] ?? Infinity));
    for (const name of joints) {
      const p = P.get(name); if (!p) continue;
      if (/^root$/i.test(name)) continue;   // an unused root bone at the ground
      const under = below(name); if (under.has(rig.hips) || Object.values(rig.legs).some(l => under.has(l[0]))) continue;   // the root and anything above the hips / legs carries the whole body
      if (p[1] < lowest * 0.5 && !carried.has(name)) assert.fail(`${id}: ${name} sits at the bottom of a leg but nothing moves it (add it to the rig's hoofs)`);
    }
  }
});

test('no moonwalking in any gait: a planted foot moves backward under the body, a lifted one forward', () => {
  for (const g of Object.keys(GAITS)) {
    const G = GAITS[g];
    for (const k of LEGS) {
      let back = 0, fwd = 0;
      for (let i = 0; i < 200; i++) {
        const a = footAt(i / 200 - G.offsets[k], G.duty), b = footAt((i + 1) / 200 - G.offsets[k], G.duty);
        if (a.stance && b.stance) { assert.ok(b.along < a.along, `${g} ${k}: a planted foot moved forward`); back++; }
        if (!a.stance && !b.stance && b.s > a.s) fwd += b.along - a.along;
      }
      assert.ok(back > 0 && fwd > 0.5, `${g} ${k}: the swing does not carry the foot forward`);
    }
  }
  // the clock agrees, at every speed band
  const c = gaitClock({ hipHeight: 1 });
  for (const sp of [0.8, 2.6, 5, 9]) for (let i = 0; i < 120; i++) { const st = c.step(1 / 60, sp); assert.ok(st.reach >= 0 && Number.isFinite(st.body.front) && Number.isFinite(st.body.back)); }
});

test('the rig map built into gait.js (for games) is the same as data/rigs.json quad_rig', () => {
  const src = readFileSync(new URL('../js/gait.js', import.meta.url), 'utf8');
  const m = src.match(/export const QUAD_RIG = Object\.freeze\((\{.*\})\);/);
  assert.ok(m, 'QUAD_RIG not found');
  const { about, ...rig } = RIGS.rigs.quad_rig;
  assert.deepEqual(JSON.parse(m[1]), rig);
});
