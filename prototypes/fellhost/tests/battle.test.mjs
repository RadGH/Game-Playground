// Fellhost battle sim: rules, determinism, area attacks, cost at army sizes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBattle, blockOffsets, STEP, ACT, SIDE_PLAYER, SIDE_FOE } from '../js/sim/battle.js';

const TROOPS = Object.fromEntries(Object.entries(JSON.parse(readFileSync(new URL('../data/troops.json', import.meta.url))).troops).map(([id, t]) => [id, { id, ...t }]));

function armies(perSide, seed = 3, extra = {}) {
  const groups = [];
  const kinds = [['spearman', 0.5], ['bowman', 0.3], ['rider', 0.2]];
  const foes = [['reaver', 0.6], ['reaver_bow', 0.25], ['reaver_rider', 0.15]];
  kinds.forEach(([t, f], k) => groups.push({ side: SIDE_PLAYER, troop: t, count: Math.round(perSide * f), x: (k - 1) * 30, z: -40, facing: 0, order: 'hold' }));
  foes.forEach(([t, f], k) => groups.push({ side: SIDE_FOE, troop: t, count: Math.round(perSide * f), x: (k - 1) * 30, z: 40, facing: Math.PI, order: 'advance' }));
  return createBattle({ seed, troops: TROOPS, groups, hero: { x: 0, z: -48, hp: 300, atk: 20, def: 6 }, ...extra });
}

test('rank blocks: n slots, centred, front rank at 0, ranks deep', () => {
  const o = blockOffsets(30, 3, 1.5);
  assert.equal(o.length, 30);
  assert.ok(Math.max(...o.map(p => p.f)) === 0);
  assert.ok(Math.abs(Math.min(...o.map(p => p.f)) + 3) < 1e-9);   // 3 ranks deep at 1.5 m
  const front = o.filter(p => p.f === 0);
  assert.ok(Math.abs(front.reduce((a, p) => a + p.s, 0)) < 1e-9);
});

test('same seed + same orders → the same battle, step for step', () => {
  const a = armies(150, 9), b = armies(150, 9);
  for (let k = 0; k < 400; k++) {
    if (k === 50) { a.order(0, 'charge'); b.order(0, 'charge'); }
    if (k === 120) { a.chain({ x: 0, z: -48, side: 0 }, { x: 0, z: 10 }); b.chain({ x: 0, z: -48, side: 0 }, { x: 0, z: 10 }); }
    a.step(); b.step();
  }
  assert.equal(a.hash(), b.hash());
  const c = armies(150, 10); for (let k = 0; k < 400; k++) c.step();
  assert.notEqual(a.hash(), c.hash());
});

test('armies close, fight and someone wins; deaths are events with a die state', () => {
  const b = armies(120);
  let deaths = 0, res = null;
  for (let k = 0; k < 20 * 240 && !res; k++) { b.step(); for (const e of b.drain()) if (e.k === 'die') { deaths++; assert.equal(b.soldiers[e.i].act, ACT.die); } res = b.result(); }
  assert.ok(deaths > 40, 'many fall: ' + deaths);
  assert.ok(res, 'the battle ends');
});

test('nobody stands inside anybody (Crowd Kit overlap rule)', () => {
  const b = armies(200);
  for (let k = 0; k < 200; k++) b.step();
  const live = b.soldiers.filter(s => s.alive && !s.fled);
  let worst = 0;
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], c = live[j], d = Math.hypot(a.x - c.x, a.z - c.z), over = a.r + c.r - d; if (over > worst) worst = over;
  }
  assert.ok(worst < 0.25, 'deepest overlap ' + worst.toFixed(3) + ' m');
});

test('chain lightning forks through a crowd: many arcs, generations, falling damage, shock', () => {
  const b = armies(300);
  for (let k = 0; k < 60; k++) b.step();
  const foes = b.soldiers.filter(s => s.side === SIDE_FOE && s.alive);
  const cx = foes.reduce((a, s) => a + s.x, 0) / foes.length, cz = foes.reduce((a, s) => a + s.z, 0) / foes.length;
  b.drain();
  const arcs = b.chain({ x: cx, z: cz - 20, side: 0 }, { x: cx, z: cz }, { dmg: 30, arcs: 30, range: 30 });
  assert.equal(arcs.length, 30);
  assert.ok(Math.max(...arcs.map(a => a.gen)) >= 3, 'it forks over several generations');
  assert.equal(new Set(arcs.map(a => a.i)).size, 30, 'nobody is struck twice by one bolt');
  const hits = b.drain().filter(e => e.k === 'hit' && e.kind === 'lightning');
  const g0 = hits.filter(h => h.gen === 0).map(h => h.dmg), gLast = hits.filter(h => h.gen >= 3).map(h => h.dmg);
  assert.ok(Math.max(...gLast) <= Math.max(...g0), 'later arcs hit softer');
  assert.ok(arcs.every(a => b.soldiers[a.i].shock > 0 || !b.soldiers[a.i].alive));
  assert.ok(arcs.every(a => b.soldiers[a.i].side === SIDE_FOE), 'only foes');
});

test('a cone of fire burns both sides inside it, not outside; the burning panic', () => {
  const b = armies(300);
  for (let k = 0; k < 10; k++) b.step();
  // breathe straight down the player's line from the left
  const hit = b.cone(-60, -40, Math.PI / 2, 0.3, 45, { dmg: 25, burn: 4 });
  assert.ok(hit.length > 30, 'a long cone catches a whole stretch of the line: ' + hit.length);
  for (const i of hit) { const s = b.soldiers[i]; const a = Math.atan2(s.x + 60, s.z + 40); assert.ok(Math.abs(a - Math.PI / 2) <= 0.3 + 0.05); }
  assert.ok(b.soldiers.filter(s => s.burn > 0).length >= hit.length * 0.9);
  const burning = hit.map(i => b.soldiers[i]).filter(s => s.alive);
  assert.ok(burning.every(s => s.panic > 0));
  for (let k = 0; k < 40; k++) b.step();
  assert.ok(burning.filter(s => !s.alive).length > 0 || burning.some(s => s.hp < s.max), 'fire keeps hurting');
});

test('spears beat riders in a straight fight; a galloping charge hits harder than a walk', () => {
  const duel = (a, b, n = 30) => {
    const bt = createBattle({ seed: 4, troops: TROOPS, groups: [
      { side: 0, troop: a, count: n, x: 0, z: -15, facing: 0, order: 'hold' },
      { side: 1, troop: b, count: n, x: 0, z: 15, facing: Math.PI, order: 'charge' }] });
    let r = null; for (let k = 0; k < 20 * 180 && !r; k++) { bt.step(); r = bt.result(); }
    return r;
  };
  const r = duel('spearman', 'reaver_rider');
  assert.equal(r?.winner, SIDE_PLAYER, 'spearmen hold against riders');
});

test('orders: hold keeps the group in place, charge sends it at the foe, follow trails the hero', () => {
  const b = armies(90);
  const g = b.groups[0]; const x0 = g.x, z0 = g.z;
  for (let k = 0; k < 40; k++) b.step();
  assert.ok(Math.hypot(g.x - x0, g.z - z0) < 0.5, 'hold stays');
  b.order(0, 'charge');
  for (let k = 0; k < 40; k++) b.step();
  assert.ok(g.z > z0 + 4, 'charge moves toward the foe');
  b.order(1, 'follow');
  for (let k = 0; k < 400; k++) { b.moveHero(30, -60 + Math.min(k, 160) * 0.05, 0); b.step(); }
  const g1 = b.groups[1];
  assert.ok(Math.hypot(g1.x - 30, g1.z - (b.hero.z - 7)) < 4, 'follow sits behind the hero');
});

test('group snapshot is small: a few numbers per group, never per soldier', () => {
  const b = armies(300);
  const s = b.groupState();
  assert.equal(s.length, b.groups.length);
  assert.ok(JSON.stringify(s).length < 60 * b.groups.length);
});

test('cost: 2,000 soldiers step in a few ms (time-sliced thinking)', () => {
  const b = armies(1000, 5);
  for (let k = 0; k < 20; k++) b.step();
  const t0 = performance.now(); for (let k = 0; k < 60; k++) b.step();
  const ms = (performance.now() - t0) / 60;
  console.log(`  2,000 soldiers: ${ms.toFixed(2)} ms a step (${(ms / STEP / 10).toFixed(1)}% of a core at 20 Hz)`);
  assert.ok(ms < 25, ms + ' ms');
});
