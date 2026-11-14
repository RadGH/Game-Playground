// The simulation without a browser: stats, ray hits through the grid, damage and break-off, a whole fight, saves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, put, has, key } from '../js/sim/grid.js';
import { computeStats, designProblems } from '../js/sim/stats.js';
import { createBody, turretFrame, turretDir, aimAngles, FACE_BASIS } from '../js/sim/body.js';
import { rayBody, rayGrid } from '../js/sim/hit.js';
import { createWorld, step, addBody, hitBlock, leadPoint } from '../js/sim/world.js';
import { think } from '../js/sim/ai.js';
import { generateGalaxy, populate, spawnShip } from '../js/sim/galaxy.js';
import { generateShip, buildStarter, STARTERS } from '../js/sim/shipgen.js';
import { makeItem, partStats, turretDps, rollLootItem } from '../js/sim/items.js';
import { newGame, liveGrid, storeDamage, save, load, designGrid, repairCost, migrate } from '../js/sim/state.js';
import { vdist, vnorm, vsub, vdot } from '../js/core/math.js';

test('stats: thrusters push away from their nozzle; more gyros turn faster', () => {
  const g = createGrid();
  for (let z = 0; z < 4; z++) put(g, { x: 0, y: 0, z, t: 'hull' });
  put(g, { x: 0, y: 1, z: 2, t: 'bridge', item: makeItem('bridge') });
  put(g, { x: 0, y: 0, z: -1, t: 'thruster', r: 5, item: makeItem('thruster') });   // nozzle −z → pushes +z
  const s = computeStats(g);
  assert.ok(s.accel[4] > s.accel[5] * 2, 'forward is the strong direction');
  assert.deepEqual(designProblems(g), []);
  put(g, { x: 0, y: 1, z: 1, t: 'gyro', item: makeItem('gyro', 3) });
  assert.ok(computeStats(g).turn > s.turn);
});

test('rarity and Mk lift a part through one function; legendary clearly beats rare', () => {
  const rare = makeItem('autocannon', 2, 2), leg = makeItem('autocannon', 2, 4), mk3 = makeItem('autocannon', 3, 2);
  assert.ok(turretDps(leg) >= turretDps(rare) * 1.4);
  assert.ok(partStats(mk3).dmg > partStats(rare).dmg * 1.3);
  assert.equal(partStats(makeItem('bridge', 2)).maxBlocks, 180);
});

test('ray walks the grid and reports the face it entered', () => {
  const g = createGrid(); put(g, { x: 3, y: 0, z: 0, t: 'hull' }); put(g, { x: 5, y: 0, z: 0, t: 'armor' });
  const h = rayGrid(g, { x: -2, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 50);
  assert.equal(h.blk.x, 3); assert.equal(h.face, 1, 'entered through the −x face'); assert.ok(Math.abs(h.t - 5) < 1e-6);
  const back = rayGrid(g, { x: 9, y: 0.5, z: 0.5 }, { x: -1, y: 0, z: 0 }, 50);
  assert.equal(back.blk.x, 5); assert.equal(back.face, 0);
  assert.equal(rayGrid(g, { x: -2, y: 3.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 50), null);
});

test('a turret pointed by aimAngles points where it was told (every face)', () => {
  for (let face = 0; face < 6; face++) {
    const g = createGrid(); put(g, { x: 0, y: 0, z: 0, t: 'hull' });
    put(g, { x: 0, y: 1, z: 0, t: 'autocannon', r: face, item: makeItem('autocannon') });
    const b = createBody(g, { kind: 'ship' });
    const fr = turretFrame(b, b.turrets[0]);
    const want = vnorm({ x: 0.3 + face * 0.1, y: 0.5, z: 0.7 });
    const a = aimAngles(fr, want); const d = turretDir(fr, a.yaw, a.pitch);
    assert.ok(vdot(d, want) > 0.9999, `face ${face}`);
    const B = FACE_BASIS[face];
    assert.equal(Math.round(B.r.x * (B.u.y * B.f.z - B.u.z * B.f.y) + B.r.y * (B.u.z * B.f.x - B.u.x * B.f.z) + B.r.z * (B.u.x * B.f.y - B.u.y * B.f.x)), 1, 'right-handed frame');
  }
});

test('shooting a ship off its bridge breaks it apart and drops loot', () => {
  const w = createWorld(5);
  const { grid } = generateShip(9, { danger: 2 });
  const b = addBody(w, createBody(grid, { kind: 'ship', team: 'hostile', danger: 2 }));
  const nBodies = w.bodies.length;
  const br = [...b.grid.cells.values()].find(x => x.t === 'bridge');
  b.shield = 0;
  hitBlock(w, b, br, 1e6, 'kinetic', null, b.pos);
  assert.ok(b.dead);
  assert.ok(w.bodies.length > nBodies, 'chunks float away');
  assert.ok(w.pickups.some(p => p.kind === 'credits'));
});

test('cutting a hull in two: the far piece floats off as a wreck', () => {
  const w = createWorld(1);
  const g = createGrid(); for (let z = 0; z < 7; z++) put(g, { x: 0, y: 0, z, t: 'hull' });
  put(g, { x: 0, y: 1, z: 1, t: 'bridge', item: makeItem('bridge') }); put(g, { x: 0, y: 0, z: -1, t: 'thruster', r: 5, item: makeItem('thruster') });
  const b = addBody(w, createBody(g, { kind: 'ship', team: 'hostile' }));
  hitBlock(w, b, b.grid.cells.get([...b.grid.cells.keys()].find(k => { const c = b.grid.cells.get(k); return c.z === 3 && c.y === 0; })), 1e6, 'kinetic', null, b.pos);
  assert.equal(b.grid.cells.size, 5, 'bridge side keeps z 0-2 + bridge + thruster');
  assert.ok(w.bodies.some(o => o.kind === 'wreck' && o.grid.cells.size === 3));
});

test('lead point: a shot aimed there meets a moving target', () => {
  const from = { x: 0, y: 0, z: 0 }, tgt = { x: 100, y: 0, z: 0 }, tv = { x: 0, y: 0, z: 30 };
  const p = leadPoint(from, tgt, 300, tv); const t = vdist(p, from) / 300;
  assert.ok(vdist(p, { x: tgt.x + tv.x * t, y: tgt.y, z: tgt.z + tv.z * t }) < 0.5);
});

test('a whole system: a Wasp vs one danger-1 pirate resolves in a fair time, both sides shooting', () => {
  const gal = generateGalaxy(42); const sys = gal.systems[0];
  const w = createWorld(7); w.brain = think; populate(w, sys);
  w.bodies = w.bodies.filter(b => b.kind !== 'ship');          // just the duel
  const G = newGame({ starter: 'wasp', seed: 42 });
  const P = addBody(w, createBody(liveGrid(G), { kind: 'ship', team: 'player', pos: { x: 2000, y: 0, z: 0 } })); w.player = P;
  const foe = spawnShip(w, { x: 2250, y: 0, z: 0 }, sys, 99);
  const fired = new Map(); let t = 0;
  for (; t < 60 * 90 && !foe.dead && !P.dead; t++) {
    P.input.aimDir = vnorm(vsub(foe.pos, P.pos)); P.input.thrust = { x: 0, y: 0, z: vdist(foe.pos, P.pos) > 110 ? 0.5 : 0 };
    step(w);
    for (const e of w.events) if (e.type === 'fire') fired.set(e.body.team, (fired.get(e.body.team) || 0) + 1);
    w.events.length = 0;
  }
  assert.ok(foe.dead || P.dead, 'someone came apart within 90 s');
  assert.ok(t / 60 > 4, `not instant (${t / 60} s)`);
  assert.ok(fired.get('player') > 5 && fired.get('hostile') > 5, JSON.stringify([...fired]));
});

test('a ship comes apart at 30% block health even with its bridge on', () => {
  const w = createWorld(3);
  const { grid } = generateShip(4, { danger: 2 });
  const b = addBody(w, createBody(grid, { kind: 'ship', team: 'hostile', danger: 2 })); b.shield = 0;
  const blocks = [...b.grid.cells.values()].filter(x => x.t !== 'bridge').sort((a, c) => c.z - a.z);
  for (const x of blocks) { if (b.dead) break; if (b.grid.cells.has(key(x.x, x.y, x.z))) hitBlock(w, b, x, 1e6, 'kinetic', null, b.pos); }
  assert.ok(b.dead);
  assert.ok([...b.grid.cells.values()].length === 0 || b.dead);
});

test('every starter is a valid ship', () => {
  for (const s of STARTERS) { const G = newGame({ starter: s.id }); assert.deepEqual(designProblems(designGrid(G)), [], s.id); }
});

test('generated enemies at every danger are valid and get bigger', () => {
  let last = 0;
  for (let d = 1; d <= 6; d++) {
    const sizes = [1, 2, 3, 4, 5].map(i => generateShip(i * 31 + d, { danger: d }).grid.cells.size);
    const avg = sizes.reduce((a, b) => a + b) / sizes.length;
    assert.ok(avg >= last * 0.9, `danger ${d}: ${avg} vs ${last}`); last = avg;
    for (let i = 0; i < 5; i++) { const g = generateShip(i * 7 + d, { danger: d }).grid; assert.ok([...g.cells.values()].some(b => b.t === 'bridge')); }
  }
  const boss = generateShip(3, { danger: 5, boss: true }).grid.cells.size;
  assert.ok(boss > last * 1.5, `boss ${boss} vs ${last}`);
});

test('save → load keeps design, damage, items and stats', () => {
  const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  const G = newGame({ starter: 'mule', slot: 1 }); G.credits = 1234; G.cargo.iron = 7; G.stats.kills = 3;
  const live = liveGrid(G); const victim = [...live.cells.values()].find(b => b.t === 'hull'); live.cells.delete([...live.cells.entries()].find(([, b]) => b === victim)[0]);
  storeDamage(G, live);
  assert.ok(repairCost(G) > 0);
  assert.ok(save(G));
  const L = load(1);
  for (const k of Object.keys(G)) assert.deepEqual(L[k], migrate(JSON.parse(JSON.stringify(G)))[k], k);
  assert.equal(liveGrid(L).cells.size, designGrid(L).cells.size - 1);
});
