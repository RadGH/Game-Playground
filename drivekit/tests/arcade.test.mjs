// Drive Kit arcade (js/arcade.js) — node checks. `node --test drivekit/tests/arcade.test.mjs`
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCar, createHeli, cameraYawFor, forwardOf, rightOf } from '../js/arcade.js';

const DT = 1 / 60;
// a flat world with boxes { x0, z0, x1, z1, h } and water where water(x, z) says
function world({ boxes = [], water = () => false, road = () => 0, bounds = [-50, -50, 50, 50] } = {}) {
  const inBox = (x, z) => boxes.find(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
  return { bounds, groundAt: () => 0, solidAt: (x, z) => inBox(x, z)?.h || 0, waterAt: water, roadAt: road, inBox };
}
// every footprint corner and the middle of the car, outside every box
function footprintClear(car, W) {
  const [fx, fz] = forwardOf(car.yaw), [rx, rz] = rightOf(car.yaw), hl = car.o.length / 2, hw = car.o.width / 2;
  for (const [a, b] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0]]) {
    const x = car.x + fx * a * hl + rx * b * hw, z = car.z + fz * a * hl + rz * b * hw;
    if (W.inBox(x, z)) return false;
  }
  return true;
}

test('the car never ends inside a solid box, from any approach angle, steering or not, boosting or not', () => {
  const box = { x0: -1, z0: -1, x1: 1, z1: 1, h: 1 };
  const thin = { x0: 3, z0: -4, x1: 3.3, z1: 4, h: 1 };               // a thin wall, thicker than the car's sample spacing
  const W = world({ boxes: [box, thin] });
  let runs = 0;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    for (const steer of [0, 0.4, -1]) for (const boost of [false, true]) {
      const car = createCar({ x: Math.cos(a) * 3.2, z: Math.sin(a) * 3.2 });
      car.place(W, car.x, car.z, Math.atan2(-Math.cos(a), -Math.sin(a)));   // nose at the box
      for (let s = 0; s < 240; s++) {
        car.step(DT, { throttle: 1, steer: s > 60 ? steer : 0, boost }, W);
        assert.ok(footprintClear(car, W), `angle ${k}, steer ${steer}, boost ${boost}, step ${s}: inside a box at ${car.x.toFixed(3)}, ${car.z.toFixed(3)}`);
      }
      runs++;
    }
  }
  assert.equal(runs, 144);
});

test('the car hits the box (it does not drive through) and bumps count', () => {
  const W = world({ boxes: [{ x0: -1, z0: -1, x1: 1, z1: 1, h: 1 }] });
  const car = createCar(); car.place(W, 0, -4, 0);                    // nose toward +z, the box ahead
  for (let s = 0; s < 360; s++) car.step(DT, { throttle: 1 }, W);
  assert.ok(car.z < -1, `stopped before the box (z ${car.z})`);
  assert.ok(car.bumps >= 1, 'a bump was counted');
});

test('the car slides along a wall it meets at an angle instead of sticking', () => {
  const W = world({ boxes: [{ x0: -20, z0: 2, x1: 20, z1: 3, h: 1 }] });
  const car = createCar(); car.place(W, 0, 0, Math.PI / 4);           // 45° at the wall
  for (let s = 0; s < 240; s++) car.step(DT, { throttle: 1 }, W);
  assert.ok(car.x > 2, `slid along the wall (x ${car.x.toFixed(2)})`);
  assert.ok(footprintClear(car, W));
});

test('a car inside something (a building grew under it) is moved out to the nearest clear spot', () => {
  const W = world({ boxes: [{ x0: -1, z0: -1, x1: 1, z1: 1, h: 1 }] });
  const car = createCar({ x: 0.2, z: 0.1 });
  car.step(DT, {}, W);
  assert.ok(footprintClear(car, W), `out at ${car.x}, ${car.z}`);
  assert.ok(Math.hypot(car.x, car.z) < 2.2, 'not thrown far away');
});

test('the car cannot enter water: it stops at the edge from any angle', () => {
  const W = world({ water: (x) => x > 5 });
  for (let k = -3; k <= 3; k++) {
    const car = createCar(); car.place(W, 0, 0, Math.PI / 2 + k * 0.35);   // toward +x, at angles
    for (let s = 0; s < 400; s++) {
      car.step(DT, { throttle: 1, boost: true }, W);
      const [fx] = forwardOf(car.yaw), [rx] = rightOf(car.yaw);
      const front = car.x + Math.abs(fx) * car.o.length / 2 + Math.abs(rx) * car.o.width / 2;
      assert.ok(front <= 5 + 1e-9, `angle ${k}: in the water (front x ${front})`);
    }
  }
  const hover = createCar({ hover: true }); hover.place(W, 0, 0, Math.PI / 2);
  for (let s = 0; s < 600; s++) hover.step(DT, { throttle: 1 }, W);
  assert.ok(hover.x > 6, 'a hover car floats over water');
});

test('heading-up: throttle moves the nose forward, +steer turns right, and the camera yaw puts the nose up the screen', () => {
  const W = world();
  for (const yaw of [0, 0.7, 2.4, -1.9]) {
    const car = createCar(); car.place(W, 0, 0, yaw);
    for (let s = 0; s < 60; s++) car.step(DT, { throttle: 1 }, W);
    const [fx, fz] = forwardOf(yaw), d = Math.hypot(car.x, car.z);
    assert.ok(d > 0.5, 'it moved');
    assert.ok((car.x * fx + car.z * fz) / d > 0.999, `straight ahead at yaw ${yaw}`);
    // the view's screen north for this camera yaw (Railbloom view.js: north = (−sin, −cos), east = (cos, −sin))
    const cy = cameraYawFor(yaw), north = [-Math.sin(cy), -Math.cos(cy)], east = [Math.cos(cy), -Math.sin(cy)], [rx, rz] = rightOf(yaw);
    assert.ok(Math.abs(north[0] - fx) < 1e-9 && Math.abs(north[1] - fz) < 1e-9, 'nose = screen north (W)');
    assert.ok(Math.abs(east[0] - rx) < 1e-9 && Math.abs(east[1] - rz) < 1e-9, 'right side = screen east (D)');
    // turning right: the car ends up on its right-hand side
    const c2 = createCar(); c2.place(W, 0, 0, yaw);
    for (let s = 0; s < 40; s++) c2.step(DT, { throttle: 1 }, W);
    for (let s = 0; s < 40; s++) c2.step(DT, { throttle: 1, steer: 1 }, W);
    assert.ok(c2.x * rx + c2.z * rz > 0.05, 'a right turn goes right');
  }
});

test('roads are faster than open ground', () => {
  const on = world({ road: () => 1 }), off = world();
  const a = createCar(), b = createCar(); a.place(on, 0, 0, 0); b.place(off, 0, 0, 0);
  for (let s = 0; s < 240; s++) { a.step(DT, { throttle: 1 }, on); b.step(DT, { throttle: 1 }, off); }
  assert.ok(a.speed > b.speed * 1.5, `road ${a.speed} vs ground ${b.speed}`);
});

test('the helicopter hovers above the roofs it crosses and climbs early for a tower', () => {
  const tower = { x0: 4, z0: -1, x1: 6, z1: 1, h: 4 };
  const W = world({ boxes: [{ x0: -2, z0: -2, x1: 2, z1: 2, h: 1.2 }, tower] });
  const h = createHeli(); h.place(W, -6, 0, Math.PI / 2, 1.0);
  for (let s = 0; s < 600; s++) {
    h.step(DT, { throttle: 1 }, W);
    const under = W.solidAt(h.x, h.z);
    assert.ok(h.y >= under + h.o.minClear - 1e-9, `step ${s}: below a roof (y ${h.y}, roof ${under})`);
    if (W.inBox(h.x, h.z) === tower) assert.ok(h.y > tower.h, 'over the tower, not inside it');
  }
  assert.ok(h.x > 6, `flew on past the tower (x ${h.x})`);
});

test('the helicopter descends to hover height and holds the height it is left at', () => {
  const W = world();
  const h = createHeli(); h.place(W, 0, 0, 0);
  for (let s = 0; s < 300; s++) h.step(DT, { lift: -1 }, W);
  assert.ok(h.low, 'low enough to scoop or pick up');
  const y = h.y;
  for (let s = 0; s < 120; s++) h.step(DT, {}, W);
  assert.ok(Math.abs(h.y - y) < 0.02, 'it stays there');
  for (let s = 0; s < 120; s++) h.step(DT, { lift: 1 }, W);
  assert.ok(h.y > y + 1 && !h.low, 'and climbs again');
});

test('the helicopter banks into a turn', () => {
  const h = createHeli(); const W = world(); h.place(W, 0, 0, 0);
  for (let s = 0; s < 60; s++) h.step(DT, { throttle: 1, steer: 1 }, W);
  assert.ok(h.bank > 0.2 && h.pitch > 0.05);
});

test('deterministic: the same inputs give the same path, byte for byte', () => {
  const run = () => {
    const W = world({ boxes: [{ x0: 2, z0: 2, x1: 4, z1: 5, h: 1 }], water: (x, z) => z < -6, road: (x) => (x > 0 ? 1.2 : 0) });
    const car = createCar(), heli = createHeli(); car.place(W, 0, 0, 0.3); heli.place(W, 0, 0, 0.3);
    const out = [];
    for (let s = 0; s < 900; s++) {
      const inp = { throttle: Math.sin(s * 0.013) > -0.3 ? 1 : -1, steer: Math.sin(s * 0.021), boost: s % 200 < 50, lift: Math.cos(s * 0.01) };
      car.step(DT, inp, W); heli.step(DT, inp, W);
      if (s % 30 === 0) out.push(car.state(), heli.state());
    }
    return JSON.stringify(out);
  };
  assert.equal(run(), run());
});
