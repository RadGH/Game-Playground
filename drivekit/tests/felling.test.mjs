// Drive Kit × Tree Kit felling (V2, 2026-12-10): the jeep into a sapling, a young pine and a grown oak, with Tree Kit's
// own rules deciding (treekit/js/fell.js). node --test drivekit/tests/felling.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrive } from '../js/drive.js';
const { createTreeEdits, treeId } = await import('../../treekit/js/edits.js');
const { createFelling, breakEnergy } = await import('../../treekit/js/fell.js');

const FAR = [30000, -22000];
const flat = { heightAt: () => 250 };
const run = (d, s, each) => { for (let i = 0; i < Math.round(s * 60); i++) { d.step(1 / 60); each?.(i); } };

/** A Tree Kit tree source over a list of trees (what Realm Kit's trees3d.js gives Drive Kit). */
function source(list) {
  const edits = createTreeEdits();
  const fells = [];
  const felling = createFelling({ edits, find: id => list.find(t => t.id === id) || null, onFell: f => fells.push(f) });
  return {
    edits, fells,
    near: (x, z, r) => list.filter(t => !edits.get(t.id) && Math.hypot(t.x - x, t.z - z) < r).map(t => ({ x: t.x, z: t.z, r: t.r, id: t.id, soft: t.soft })),
    impact: (trunk, hit) => felling.impact(trunk.id, hit),
  };
}
const tree = (species, dz, h, extra = {}) => ({ id: treeId(FAR[0], FAR[1] + dz, species), species, x: FAR[0], z: FAR[1] + dz, h, r: Math.max(0.15, h * 0.022), ...extra });

async function ram(t, { throttle = 1, secs = 7 } = {}) {
  const src = source([t]);
  const d = await createDrive({ ground: flat, trees: src });
  const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0 });
  d.enter(v, 'me', 0);
  run(d, 1);
  v.drive({ throttle, handbrake: 0 });
  let before = 0, after = null;
  // the speed the step before the trunk broke, and the step it broke in (no time to speed up again)
  let last = 0, n = 0;
  run(d, secs, () => { const s = v.state; if (src.fells.length > n) { n = src.fells.length; before = last; after = s.speed; } last = s.speed; });
  if (!n) { before = last; after = last; }
  const out = { src, d, v, before, after, z: v.state.pos[2] };
  d.dispose();
  return out;
}

test('a sapling is flattened: no post, the jeep rolls on through, the tree is felled for good', async () => {
  const t = tree('oak', 20, 5, { soft: true, state: 'sapling' });
  const r = await ram(t);
  assert.ok(r.z > t.z + 5, `through it (${(r.z - FAR[1]).toFixed(1)} m)`);
  assert.equal(r.src.fells.length, 1); assert.equal(r.src.fells[0].cause, 'vehicle');
  assert.ok(r.after > r.before * 0.85, `barely slowed (${r.before.toFixed(1)} → ${r.after.toFixed(1)} m/s)`);
  assert.ok(r.src.edits.get(t.id), 'in the edits list');
});

test('a young pine snaps at speed and slows the jeep by the energy it took', async () => {
  const t = tree('pine', 45, 12);
  const r = await ram(t, { secs: 9 });
  assert.equal(r.src.fells.length, 1, 'snapped');
  assert.ok(r.z > t.z + 3, 'carried on');
  const E = breakEnergy('pine', 12), m = 1250;
  const expect = Math.sqrt(Math.max(0, r.before ** 2 - 2 * E / m));
  assert.ok(r.after < r.before - 0.5, `slowed: ${r.before.toFixed(1)} → ${r.after.toFixed(1)} m/s`);
  assert.ok(Math.abs(r.after - expect) < 2.5, `by about the break energy (${expect.toFixed(1)} m/s expected)`);
  assert.equal(r.src.edits.get(t.id).state, 'stump_broken');
  assert.ok(Math.abs(r.src.fells[0].fallDir) < 0.25, 'falls the way the jeep was going (+z)');
});

test('a grown oak stops the jeep dead and stands', async () => {
  const t = tree('oak', 40, 21);
  const r = await ram(t);
  assert.equal(r.src.fells.length, 0, 'not broken');
  assert.ok(r.z < t.z - 1.5, `stopped before the trunk (${(r.z - FAR[1]).toFixed(1)} m, trunk at 40)`);
  assert.equal(r.src.edits.size, 0);
});
