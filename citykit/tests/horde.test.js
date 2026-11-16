// The horde rules Arcline depends on: blasts really hurt what they touch (research-boom-feel.md mistake #1), a
// crowd spreads out instead of stacking, nobody swims, a wall in the way gets chewed through, and a bridge is the
// only way across a river.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid, T } from '../js/world/field.js';
import { Horde, KINDS } from '../js/world/horde.js';
import { Defence, TURRETS } from '../js/world/defence.js';

function riverMap() {
  const g = new Grid(20, 20);
  for (let x = 0; x < 20; x++) { g.set(x, 9, T.WATER); g.set(x, 10, T.WATER); }
  g.set(10, 9, T.BRIDGE); g.set(10, 10, T.BRIDGE);
  return g.solve([[10, 18]]);
}

test('an orbital-sized blast on 12 creatures kills them all, and a far one is untouched', () => {
  const g = new Grid(20, 20).solve([[10, 18]]);
  const h = new Horde(g);
  for (let i = 0; i < 12; i++) h.spawn('swarmer', 5 + (i % 4) * 0.3, 5 + Math.floor(i / 4) * 0.3);
  const far = h.spawn('swarmer', 15, 15);
  const r = h.blast(5.5, 5.3, { radius: 4.5, damage: 400 });
  assert.equal(r.killed, 12);
  assert.deepEqual(h.list, [far]);
});

test('a mortar blast damages with falloff and pushes survivors away', () => {
  const g = new Grid(20, 20).solve([[10, 18]]);
  const h = new Horde(g);
  const near = h.spawn('brute', 5, 5), edge = h.spawn('brute', 6.6, 5);
  h.blast(5, 5, { radius: 1.8, damage: 60 });
  assert.ok(near.hp < edge.hp, 'the closer one is hurt more');
  assert.ok(edge.vx > 0, 'pushed away from the blast');
});

test('a crowd started on one tile spreads out (flocking, no stacking)', () => {
  const g = new Grid(30, 30).solve([[15, 28]]);
  const h = new Horde(g);
  for (let i = 0; i < 40; i++) h.spawn('swarmer', 15 + Math.random() * 0.05, 3 + Math.random() * 0.05);
  for (let i = 0; i < 120; i++) h.step(1 / 30);
  let close = 0;
  for (let i = 0; i < h.list.length; i++) for (let j = i + 1; j < h.list.length; j++) {
    const a = h.list[i], b = h.list[j]; if (Math.hypot(a.x - b.x, a.z - b.z) < KINDS.swarmer.radius) close++;
  }
  assert.ok(close < 4, `${close} pairs still on top of each other`);
});

test('nobody swims: the only way over the river is the bridge', () => {
  const g = riverMap(); const h = new Horde(g);
  for (let i = 0; i < 30; i++) h.spawn('swarmer', 2 + Math.random() * 16, 2 + Math.random() * 3);
  let crossedAtBridge = 0;
  for (let i = 0; i < 600; i++) {
    h.step(1 / 30);
    for (const c of h.list) {
      assert.notEqual(g.at(Math.floor(c.x), Math.floor(c.z)), T.WATER, `creature ${c.id} in the water at ${c.x.toFixed(2)},${c.z.toFixed(2)}`);
      if (Math.floor(c.z) === 10 && Math.floor(c.x) === 10) crossedAtBridge++;
    }
  }
  assert.ok(crossedAtBridge > 0, 'they used the bridge');
  assert.ok(h.list.filter(c => c.z > 11).length > 10, 'most got across');
});

test('a wall across the only road gets chewed through, then the path map sees the gap', () => {
  const g = new Grid(12, 12);
  for (let x = 0; x < 12; x++) g.set(x, 6, T.WALL, 60);
  g.solve([[6, 11]]);
  let broken = null;
  const h = new Horde(g, { onWallBroken: (x, z) => { broken = [x, z]; g.solve([[6, 11]]); } });
  for (let i = 0; i < 6; i++) h.spawn('sapper', 5 + i * 0.3, 2);
  for (let i = 0; i < 30 * 20 && !broken; i++) h.step(1 / 30);
  assert.ok(broken, 'a wall tile was broken');
  assert.equal(g.at(...broken), T.LAND);
  for (let i = 0; i < 30 * 10; i++) h.step(1 / 30);
  assert.ok(h.list.some(c => c.z > 7), 'they went through the gap');
});

test('every turret kind fires and hurts a creature in range', () => {
  for (const kind of Object.keys(TURRETS)) {
    const g = new Grid(30, 30).solve([[15, 28]]);
    const h = new Horde(g); const d = new Defence(h);
    d.add(kind, 15, 20);
    const c = h.spawn("brute", 15.5, 17); c.vx = c.vz = 0;
    const start = c.hp;
    for (let i = 0; i < 30 * 4; i++) { d.step(1 / 30); c.x = 15.5; c.z = 17; }
    assert.ok(c.hp < start, `${kind} never hurt the brute`);
  }
});
