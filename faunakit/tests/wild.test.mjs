// Tools overhaul T6: the code-built seal and monkey (js/wild.js) — every look at every quality builds, repeats, has our
// rig's bones, stands on the ground at its real size and passes Tabard's mesh rules (0 flat / stacked / sliver /
// degenerate / broken / flipped / repeated faces); the seal humps along on its own motion, the monkey walks on the gait.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildWild, WILD } from '../js/wild.js';
import { checkMesh, faultOf } from '../../avatar-3d/tabard/tests/qa-mesh.mjs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { QUAD_RIG, createGait } = await import('../js/gait.js');
const { createSealMotion } = await import('../js/wild-motion.js');
const { skinnedFrom, faunaMaterial } = await import('../js/material.js');
const RIGS = JSON.parse(readFileSync(new URL('../data/rigs.json', import.meta.url), 'utf8'));

const box = a => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[i + k]); hi[k] = Math.max(hi[k], a[i + k]); } return { lo, hi }; };

test('every look at every quality: finite, repeatable, our rig\'s bones, on the ground, mesh rules clean', () => {
  const names = new Set([QUAD_RIG.hips, ...QUAD_RIG.spine, ...QUAD_RIG.neck, QUAD_RIG.head, ...QUAD_RIG.tail, ...Object.values(QUAD_RIG.legs).flat()]);
  for (const kind of Object.keys(WILD)) for (const look of Object.keys(WILD[kind].looks)) for (const quality of ['high', 'medium', 'low']) {
    const w = buildWild(kind, { look, quality, seed: 3 }), a = w.arrays;
    for (const v of a.position) assert.ok(Number.isFinite(v), `${kind}/${look}: NaN`);
    for (const n of names) assert.ok(w.bones.some(b => b[0] === n), `${kind}: bone ${n} missing`);
    for (let i = 0; i < a.skinWeight.length; i += 4) assert.ok(Math.abs(a.skinWeight[i] + a.skinWeight[i + 1] + a.skinWeight[i + 2] + a.skinWeight[i + 3] - 1) < 1e-4, `${kind}: weights`);
    const b = box(a.position);
    assert.ok(b.lo[1] > -0.002 && b.lo[1] < 0.02, `${kind}/${look}: lowest point ${b.lo[1]} (on the ground)`);
    const r = checkMesh({ pos: Float64Array.from(a.position), uv: Float64Array.from(a.uv), tri: Uint32Array.from(a.index), node: [] }, 256);
    assert.deepEqual(faultOf(r), {}, `${kind}/${look}/${quality}: mesh faults`);
    if (quality === 'high') {
      assert.deepEqual(buildWild(kind, { look, quality, seed: 3 }).arrays.position, a.position, `${kind}: not repeatable`);
      assert.ok(a.triangles < 10000, `${kind}: ${a.triangles} triangles`);
    }
  }
});

test('real sizes: the seal 1.6-1.8 m nose to flippers and under 0.5 m lying, the monkey ~0.42 m at the shoulder', () => {
  const s = box(buildWild('seal').arrays.position), m = buildWild('monkey');
  const len = s.hi[2] - s.lo[2];
  assert.ok(len > 1.6 && len < 1.85, `seal length ${len}`);
  assert.ok(s.hi[1] > 0.38 && s.hi[1] < 0.5, `seal height ${s.hi[1]}`);
  const sh = m.bones.find(b => b[0] === 'leg_fl_1')[2][1] + 0.05;
  assert.ok(Math.abs(sh - WILD.monkey.h) < 0.05, `monkey shoulder ${sh}`);
  const mb = box(m.arrays.position);
  assert.ok(mb.hi[2] - mb.lo[2] > 1.0 && mb.hi[2] - mb.lo[2] < 1.3, 'monkey nose to tail');
});

test('rigs.json rows and the matrix point at them', () => {
  const F = JSON.parse(readFileSync(new URL('../data/fauna.json', import.meta.url), 'utf8'));
  for (const [id, kind] of [['seal_code', 'seal'], ['monkey_code', 'monkey']]) {
    const m = RIGS.models[id];
    assert.equal(m.procedural, 'wild'); assert.equal(m.kind, kind); assert.equal(m.rig, 'quad_rig');
    assert.equal(F.kinds[kind].status, 'ready'); assert.equal(F.kinds[kind].set.today, 'procedural');
    assert.ok(F.kinds[kind].set.procedural.some(p => p.model === id));
  }
});

function skinned(kind) {
  const w = buildWild(kind, { quality: 'low' });
  const g = new THREE.Group(); g.add(skinnedFrom(w.arrays, w.bones, faunaMaterial({ instanced: false })));
  g.updateMatrixWorld(true);
  return { g, w };
}
const wp = (g, n) => { g.updateMatrixWorld(true); return g.getObjectByName(n).getWorldPosition(new THREE.Vector3()); };

test('the seal humps along (the back and fore flippers move, nothing flies off) and rests its chin', () => {
  const { g } = skinned('seal');
  const m = createSealMotion(g, RIGS.rigs.quad_rig, { hip: 0.22 });
  assert.deepEqual(m.missing, []);
  const h0 = wp(g, 'head').clone();
  let lo = Infinity, hi = -Infinity, flip = [];
  for (let i = 0; i < 120; i++) { m.update(1 / 60, { speed: 1 }); const y = wp(g, 'spine_2').y; lo = Math.min(lo, y); hi = Math.max(hi, y); flip.push(wp(g, 'leg_fl_3').z); }
  assert.equal(m.gait, 'hump');
  assert.ok(hi - lo > 0.01 && hi - lo < 0.12, `back rises and falls ${hi - lo}`);
  assert.ok(Math.max(...flip) - Math.min(...flip) > 0.02, 'fore flippers push');
  assert.ok(wp(g, 'head').distanceTo(h0) < 0.15, 'head stays near home');
  m.pose = 'graze'; for (let i = 0; i < 240; i++) m.update(1 / 60, { speed: 0 });
  assert.equal(m.gait, 'still');
  assert.ok(wp(g, 'head').y < h0.y - 0.02, 'chin down at rest');
});

test('the monkey walks on the gait with primate knees: elbows back, knees forward, feet planted', () => {
  const { g } = skinned('monkey');
  const gait = createGait(g, RIGS.rigs.quad_rig, { hip: 0.44, poles: RIGS.models.monkey_code.poles });
  assert.deepEqual(gait.missing, []);
  for (let i = 0; i < 90; i++) { g.position.z += 0.8 / 60; gait.update(1 / 60, { speed: 0.8 }); }
  const z = n => wp(g, n).z;
  // elbow behind the line shoulder → wrist; knee in front of hip → ankle
  for (const s of ['l', 'r']) {
    const e = z(`leg_f${s}_2`) - (z(`leg_f${s}_1`) + z(`leg_f${s}_3`)) / 2, k = z(`leg_b${s}_2`) - (z(`leg_b${s}_1`) + z(`leg_b${s}_3`)) / 2;
    assert.ok(e < 0.01, `elbow ${s} bends back (${e})`); assert.ok(k > -0.01, `knee ${s} bends forward (${k})`);
  }
  assert.ok(['walk', 'trot'].includes(gait.gait));
});
