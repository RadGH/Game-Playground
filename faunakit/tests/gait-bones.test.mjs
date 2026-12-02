// The four-leg gait on real bones (js/gait.js on a stick-figure body with our rig's bone names, tests/quad-fixture.mjs):
// a planted foot stays where it was put — walking straight, on a bend, turning on the spot, up and down a slope — and
// touches the ground. Herd + mount check, 2026-12-01: before, feet skated on every bend (3.8 mm a frame at a walk,
// 6.9 at a trot), spun with the body turning on the spot (10.9 mm a frame — it never stepped), and hung in the air on
// slopes (hind feet 0.15 m up a 25 % slope, 0.25 m up a 40 % one) because the body tipped about its hip bone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { createGait, QUAD_RIG } = await import('../js/gait.js');
const { buildQuad } = await import('./quad-fixture.mjs');

const FOOT = { lf: 'leg_fl_3', rf: 'leg_fr_3', lh: 'leg_bl_3', rh: 'leg_br_3' };
/** Walk the body (speed m/s, turn rad/s, ground slope) and measure planted feet: slide per frame and height off the ground. */
export function walkFeet({ speed = 1.2, turn = 0, slope = 0, secs = 6, scale = 1 } = {}) {
  const { group } = buildQuad(THREE);
  group.scale.setScalar(scale);
  const groundAt = slope ? (x, z) => z * slope : null;
  const g = createGait(group, QUAD_RIG, { groundAt });
  const feet = Object.fromEntries(Object.entries(FOOT).map(([k, n]) => [k, group.getObjectByName(n)]));
  const dt = 1 / 60, prev = {};
  let yaw = 0, slide = 0, slideSum = 0, n = 0, air = 0, steps = 0;
  for (let i = 0; i < secs * 60; i++) {
    yaw += turn * dt; group.rotation.y = yaw;
    group.position.x += Math.sin(yaw) * speed * dt; group.position.z += Math.cos(yaw) * speed * dt;
    if (groundAt) group.position.y = groundAt(group.position.x, group.position.z);
    const st = g.update(dt); group.updateMatrixWorld(true);
    for (const k in feet) {
      const p = feet[k].getWorldPosition(new THREE.Vector3()), f = st.feet[k];
      if (prev[k] && !prev[k].stance && f.stance) steps++;
      if (i > 120 && prev[k]?.stance && f.stance && f.s >= prev[k].s && f.s < 0.7) {
        const d = Math.hypot(p.x - prev[k].p.x, p.z - prev[k].p.z); slide = Math.max(slide, d); slideSum += d; n++;
        air = Math.max(air, Math.abs(p.y - 0.08 * scale - (groundAt ? groundAt(p.x, p.z) : 0)));
      }
      prev[k] = { p, stance: f.stance, s: f.s };
    }
  }
  return { slide, mean: slideSum / Math.max(1, n), air, n, steps, gait: g.gait };
}

test('planted feet stay put walking and trotting straight', () => {
  for (const speed of [1.2, 3]) { const o = walkFeet({ speed }); assert.ok(o.n > 200 && o.slide < 0.0015, `${speed} m/s: a planted foot slid ${(o.slide * 1000).toFixed(1)} mm in a frame`); }
});
test('on a bend a planted foot stays put (it sweeps sideways under the turning body)', () => {
  for (const [speed, turn] of [[1.2, 0.4], [3, 0.75], [1.5, -0.9]]) {
    const o = walkFeet({ speed, turn });
    assert.ok(o.slide < 0.0015, `${speed} m/s turning ${turn} rad/s: slid ${(o.slide * 1000).toFixed(1)} mm in a frame (mean ${(o.mean * 1000).toFixed(2)})`);
  }
});
test('turning on the spot steps the feet round instead of spinning them on the ground', () => {
  const o = walkFeet({ speed: 0, turn: 1.2 });
  assert.ok(o.steps >= 8, `only ${o.steps} steps in 6 s of turning`);
  assert.ok(o.slide < 0.0015, `slid ${(o.slide * 1000).toFixed(1)} mm in a frame`);
});
test('up and down slopes the planted feet touch the ground and stay put', () => {
  for (const [slope, speed] of [[0.25, 1.2], [-0.25, 1.2], [0.4, 3], [-0.4, 3]]) {
    const o = walkFeet({ slope, speed });
    assert.ok(o.air < 0.005, `slope ${slope}: a planted foot ${(o.air * 1000).toFixed(0)} mm off the ground`);
    assert.ok(o.slide < 0.0015, `slope ${slope}: slid ${(o.slide * 1000).toFixed(1)} mm`);
  }
});
test('a scaled body (a game sizes the model) keeps its feet planted on a bend and a slope', () => {
  const o = walkFeet({ speed: 2.4, turn: 0.5, slope: 0.2, scale: 1.6 });
  assert.ok(o.slide < 0.0025 && o.air < 0.008, `slide ${(o.slide * 1000).toFixed(1)} mm, off the ground ${(o.air * 1000).toFixed(0)} mm`);
});
