// Realm Kit — the near water builds in small steps (12-10, lag reports #288 / #289: a 46 s freeze nearing a waterfall on
// a 64 km realm — a 3 × 5 km lake drawn whole in one step; 1.3 s steps for a 1 km² lake; 300 ms river pieces).
// The windows at the reported spots (seed 47, 64 km, lands 7000, mountains 0.1, Medium) are built here the way the page
// builds them (a ground grid from "the workers", then the generator stepped) and every single step must stay small.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { generateRealm } = await import('../js/realm.js');
const { createWaterNear, lakeIndex } = await import('../js/water3d.js');
const { polyDistance } = await import('../../waterkit/js/bodies.js');

const STEP_MS = +(process.env.STEP_MS || 16);
const realm = generateRealm({ size: 65536, regionSize: 7000, mountains: 0.1, grid: 2048 }, 47);
// the workers' 'heights' job (js/worker.js), answered here
const heights = m => { const out = new Float32Array(m.nx * m.nz), w = Math.max(2, m.step); for (let j = 0; j < m.nz; j++) for (let i = 0; i < m.nx; i++) out[j * m.nx + i] = realm.heightAt(m.x0 + i * m.step, m.z0 + j * m.step, w); return { heights: out }; };
const pool = { call: m => new Promise(r => setImmediate(() => r(heights(m)))) };     // later, like a worker's reply

test('a lake outline asked through its index gives the Water Kit distance (to 64 m) and the same inside / outside', () => {
  const lk = realm.water.lakes.filter(l => !l.dry && l.ring?.length > 100).sort((a, b) => b.ring.length - a.ring.length)[0];
  assert.ok(lk, 'a big lake');
  const I = lakeIndex(lk.ring);
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of lk.ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  for (let k = 0; k < 3000; k++) {
    const x = x0 - 80 + ((k * 7919) % 1000) / 1000 * (x1 - x0 + 160), z = z0 - 80 + ((k * 104729) % 997) / 997 * (z1 - z0 + 160);
    const a = polyDistance(lk.ring, x, z), b = I.sd(x, z);
    assert.equal(Math.sign(a), Math.sign(b), `inside / outside at ${x}, ${z}`);
    if (Math.abs(a) < 64) assert.ok(Math.abs(a - b) < 1e-9, `distance at ${x}, ${z}: ${a} vs ${b}`);
    else assert.equal(Math.abs(b), 64);
  }
});

test(`the near water at the lag report spots: no build step over ${STEP_MS} ms`, async () => {
  const scene = new THREE.Scene();
  const wn = await createWaterNear({ THREE, scene, realm, quality: 'medium', pool });
  const cam = { position: new THREE.Vector3() };
  /** the window round (x, z), built as the page builds it (one frame's worth of steps per update) */
  const buildAt = async (x, z) => {
    cam.position.set(x, Math.max(0, realm.heightAt(x, z, 8)) + 300, z);
    let frames = 0;
    wn.update(cam, 0, null);
    while (wn.building && frames++ < 20000) { await new Promise(r => setImmediate(r)); wn.update(cam, frames / 60, null); }
    assert.ok(!wn.building, 'the window finished');
    return { b: wn.lastBuild, s: wn.stats() };
  };
  // the first window warms the code up (not counted: the page's first window is built behind the loading screen)
  await buildAt(55803, 36022);
  // the 46 s spot (a 3.3 × 5 km lake), the 1.3 s spots (a 1 km² lake, rivers falling through the hills); a window far
  // away between them, so each is built afresh
  // + a stretch of coast (the sea in tiles too): the first sea cell with land 400 m inland
  const g = realm.water.grid, coast = (() => { for (let j = 8; j < g.n - 8; j += 4) for (let i = 8; i < g.n - 8; i += 4) if (g.sea[j * g.n + i] && !g.sea[j * g.n + i + Math.round(400 / g.cell)] && realm.heightAt((i + Math.round(400 / g.cell)) * g.cell, j * g.cell, 8) > 5) return [i * g.cell, j * g.cell]; })();
  assert.ok(coast, 'a coast');
  // W1: the world is laid out by its physics now (seed 47 is another world than the one in the reports), so the same
  // KINDS of spot are found in it: the biggest lake, a ~1 km² lake, the biggest waterfall's rivers, a coast
  const lakes = realm.water.lakes.filter(l => !l.dry).sort((p, q) => q.area - p.area);
  const mid = lakes.find(l => l.area < 1.5e6 && l.area > 0.5e6) || lakes[1] || lakes[0];
  const fall = realm.water.falls.slice().sort((p, q) => (q.top - q.bottom) * q.w - (p.top - p.bottom) * p.w)[0];
  const spots = [[lakes[0].x, lakes[0].z], [mid.x, mid.z], fall ? [fall.x, fall.z] : [lakes[0].x + 1500, lakes[0].z], coast];
  for (const [x, z] of spots) {
    // up to three tries: other test files running at the same time (node --test runs them side by side) or a garbage
    // collection can stretch one step; the 46 s step this guards against is never a fluke
    let b, s;
    for (let k = 0; k < 3; k++) { await buildAt(20000, 20000); ({ b, s } = await buildAt(x, z)); if (b.worst <= STEP_MS) break; }
    console.log(`  ${x}, ${z}: ${s.views} views, ${s.bodies} bodies, ${b.steps} steps, worst ${b.worst.toFixed(1)} ms (${b.what}), total ${b.total.toFixed(0)} ms`);
    assert.ok(b.worst <= STEP_MS, `worst step ${b.worst.toFixed(1)} ms (${b.what}) at ${x}, ${z}`);
    assert.ok(s.views > 0, 'water drawn there');
  }
});
