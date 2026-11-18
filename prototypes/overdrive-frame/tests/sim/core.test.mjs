// The mission rules with no screen: movement, energy, heat, weapons, enemies, buildings, grades, same-seed replays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { makeMech, stepMech, LEG_TRAITS } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { rollCrit, critAverage } from '../../js/sim/damage.js';
import { makeRng } from '../../js/sim/rng.js';
import { makeWorld, pushOut, groundAt, damageLot } from '../../js/sim/world.js';

const ROOT = new URL('../../', import.meta.url);
const T = makeTuning(JSON.parse(readFileSync(new URL('data/tuning.json', ROOT))));
const KINDS = JSON.parse(readFileSync(new URL('data/enemies.json', ROOT)));
delete KINDS._doc;

const RIFLE = { id: 'test-rifle', kind: 'bullet', dtype: 'kinetic', dmg: 30, rate: 6, speed: 14, range: 8, spread: 0.02, heat: 0.6 };
const PODS = { id: 'test-pods', kind: 'missile', dtype: 'explosive', dmg: 60, rate: 0.7, count: 6, speed: 6, range: 9, splash: 0.35, lock: { count: 6, time: 0.15 }, turn: 5, heat: 4 };
const MORTAR = { id: 'test-mortar', kind: 'lob', dtype: 'explosive', dmg: 120, rate: 0.8, speed: 5, range: 8, splash: 0.8 };

const MAP = { w: 24, h: 24, lots: [
  { id: 'tower', x: 10, z: 6, w: 2, d: 2, h: 1.2, hp: 600, recipe: 'shop-tower' },
  { id: 'tank', x: 4, z: 14, w: 1, d: 1, h: 0.3, hp: 200, explosive: 300 },
  { id: 'block', x: 15, z: 15, w: 2, d: 1, h: 0.6, hp: 900 },
] };

function player(id = 'p1', weapons = [RIFLE, PODS, MORTAR]) {
  return { id, mech: makeMech({ id: 'm-' + id, x: 3, z: 3, weapons: weapons.map((s, i) => arm(s, i)) }) };
}

function botInput(S, m) {     // kites like a player: keeps away from the crowd, circles, boosts out of trouble, fires at the nearest
  let best = null, bd = Infinity, cx = 0, cz = 0, n = 0;
  for (const e of S.enemies) {
    if (e.dead || e.state === 'warn' || e.hidden) continue;
    const d = Math.hypot(e.x - m.x, e.z - m.z);
    if (d < bd) { bd = d; best = e; }
    if (d < 4) { cx += e.x; cz += e.z; n++; }
  }
  if (!best) return { mx: 0, mz: 0, fire: [] };
  let ux = (best.x - m.x) / (bd || 1), uz = (best.z - m.z) / (bd || 1);
  if (n) { const tx = cx / n - m.x, tz = cz / n - m.z, tl = Math.hypot(tx, tz) || 1; ux = tx / tl; uz = tz / tl; }
  const k = bd > 4 ? 0.6 : -0.8;
  // circle sideways, and steer back toward the middle of the map so the bot isn't cornered
  const midx = S.world.w / 2 - m.x, midz = S.world.h / 2 - m.z, ml = Math.hypot(midx, midz) || 1;
  const mx = ux * k - uz * 0.9 + midx / ml * 0.35, mz = uz * k + ux * 0.9 + midz / ml * 0.35;
  return { mx, mz, ax: best.x, az: best.z, fire: [bd < 8, bd < 9, bd < 8 && bd > 2], boost: bd < 2.5, qb: bd < 1.2 && S.time % 1 < 0.05 };
}

function play(seconds, def, seed = 7) {
  const P = [player()];
  const S = createMission(def, { kinds: KINDS, T, players: P, seed });
  const log = [];
  for (let t = 0; t < seconds * 30 && !S.result; t++) {
    const ev = stepMission(S, { p1: botInput(S, P[0].mech) }, 1 / 30);
    for (const e of ev) if (e.type === 'kill' || e.type === 'collapse' || e.type === 'phase') log.push(e.type + ':' + (e.kind || e.lot || e.phase));
  }
  return { S, log, P };
}

const SWARM_DEF = { id: 'test-swarm', name: 'Test', seed: 3, map: MAP, start: [{ x: 3, z: 3 }], drop: 1,
  waves: [{ at: 2, kind: 'swarmer', count: 30, from: 'edge' }, { at: 8, kind: 'spitter', count: 3, from: 'edge' }, { at: 12, kind: 'leaper', count: 6, from: 'edge' }],
  objectives: [{ id: 'clear', type: 'killAll', label: 'Clear the block' }], extract: null, par: { time: 120 } };

test('same seed, same inputs → the same mission (the co-op server and players agree)', () => {
  const a = play(25, SWARM_DEF), b = play(25, SWARM_DEF);
  assert.deepEqual(a.log, b.log);
  assert.equal(a.S.stats.kills, b.S.stats.kills);
  assert.ok(Math.abs(a.P[0].mech.x - b.P[0].mech.x) < 1e-9);
});

test('a bot with a rifle, missiles and a mortar clears a swarm wave and gets a grade', () => {
  const { S, log } = play(120, SWARM_DEF);
  assert.ok(S.stats.kills >= 39, 'killed ' + S.stats.kills + ' phase ' + S.phase + ' hp ' + Math.round(S.mechs[0].hp) + ' alive ' + S.enemies.filter(e => !e.dead).map(e => e.kind + (e.hidden ? 'H' : '') + '@' + e.x.toFixed(1) + ',' + e.z.toFixed(1) + ':' + e.state).join(' ') + ' t ' + S.time.toFixed(1));
  assert.equal(S.phase, 'won', log.slice(-5).join(' '));
  assert.ok(['S', 'A', 'B', 'C', 'D'].includes(S.result.grade));
  assert.ok(S.result.pay > 0);
});

test('losing pays nothing but keeps what was picked up', () => {
  const def = { ...SWARM_DEF, id: 'test-lose', waves: [{ at: 1.2, kind: 'brute', count: 6, from: { x: 5, z: 5 }, spread: 1, warn: 0.1 }, { at: 1.2, kind: 'swarmer', count: 80, from: { x: 6, z: 3 }, spread: 2, warn: 0.1 }] };
  const P = [player('p1', [])];
  const S = createMission(def, { kinds: KINDS, T, players: P, seed: 2 });
  P[0].mats.scrap = 5;
  for (let t = 0; t < 30 * 90 && !S.result; t++) stepMission(S, { p1: {} }, 1 / 30);
  assert.equal(S.phase, 'failed');
  assert.equal(S.result.pay, 0); assert.equal(S.result.grade, null);
  assert.equal(S.result.perPlayer[0].mats.scrap, 5);
});

test('enemies never appear within the safe radius of a player, and flash in first', () => {
  const P = [player()];
  const def = { ...SWARM_DEF, waves: [{ at: 0.1, kind: 'swarmer', count: 40, from: { x: 4, z: 4 }, spread: 3 }] };
  const S = createMission(def, { kinds: KINDS, T, players: P, seed: 5 });
  let warned = 0;
  for (let t = 0; t < 60; t++) for (const e of stepMission(S, { p1: {} }, 1 / 30)) {
    if (e.type === 'ewarn') { warned++; assert.ok(Math.hypot(e.x - P[0].mech.x, e.z - P[0].mech.z) >= T.spawnSafeRadius - 1e-6); }
  }
  assert.ok(warned > 0);
});

test('energy: boosting drains it, running dry stalls the boost, it recharges after a pause', () => {
  const m = makeMech({ id: 'm', x: 5, z: 5 });
  const W = { groundAt: () => 0, pushOut: () => false };
  const full = T.energyMax; let stalled = false;
  for (let i = 0; i < 30 * 8; i++) { stepMech(m, { mx: 1, mz: 0, boost: true }, 1 / 30, T, W); if (m.stall > 0) stalled = true; }
  assert.ok(stalled, 'never stalled'); assert.ok(m.energy < full);
  const low = m.energy;
  for (let i = 0; i < 30 * 4; i++) stepMech(m, {}, 1 / 30, T, W);
  assert.ok(m.energy > low + 20);
});

test('boost is faster than walking; quick boost is faster still', () => {
  const W = { groundAt: () => 0, pushOut: () => false };
  const speed = inp => { const m = makeMech({ id: 'm', x: 0, z: 0 }); for (let i = 0; i < 20; i++) stepMech(m, inp, 1 / 30, T, W); return Math.hypot(m.vx, m.vz); };
  const walk = speed({ mx: 1 }), boost = speed({ mx: 1, boost: true });
  const m = makeMech({ id: 'q', x: 0, z: 0 }); stepMech(m, { mx: 1, qb: true }, 1 / 30, T, W);
  assert.ok(boost > walk * 1.6, `${boost} vs ${walk}`);
  assert.ok(Math.hypot(m.vx, m.vz) > boost);
});

test('heat: firing hot builds heat; past the limit the mech slows and takes damage until it cools', () => {
  const W = { groundAt: () => 0, pushOut: () => false };
  const m = makeMech({ id: 'm', x: 0, z: 0 });
  m.heat = T.heatMax + 1; m.overheated = true;
  const hp = m.hp;
  for (let i = 0; i < 10; i++) stepMech(m, { mx: 1 }, 1 / 30, T, W);
  assert.ok(m.hp < hp);
  assert.ok(Math.hypot(m.vx, m.vz) < T.walkSpeed * 0.99);
  for (let i = 0; i < 30 * 8; i++) stepMech(m, {}, 1 / 30, T, W);
  assert.equal(m.overheated, false);
});

test('jump + hover reaches a rooftop; buildings block walking', () => {
  const W0 = makeWorld(MAP);
  const W = { groundAt: (x, z) => groundAt(W0, x, z), pushOut: (b, r) => pushOut(W0, b, r) };
  const m = makeMech({ id: 'm', x: 9.5, z: 7 });
  for (let i = 0; i < 60; i++) stepMech(m, { mx: 1 }, 1 / 30, T, W);
  assert.ok(m.x < 10, 'walked into a building: ' + m.x);
  const j = makeMech({ id: 'j', x: 9.6, z: 7 });
  for (let i = 0; i < 90; i++) stepMech(j, { mx: i > 12 ? 1 : 0, jump: true, jumpPressed: i === 0 }, 1 / 30, T, W);
  assert.ok(j.x > 10.2 && j.y >= 1.2 - 1e-6, `x ${j.x} y ${j.y}`);
});

test('treads cannot jump; reverse joints jump higher than two legs', () => {
  const W = { groundAt: () => 0, pushOut: () => false };
  const peak = legs => { const m = makeMech({ id: 'm', x: 0, z: 0, stats: { legs } }); let top = 0; for (let i = 0; i < 60; i++) { stepMech(m, { jumpPressed: i === 0 }, 1 / 30, T, W); top = Math.max(top, m.y); } return top; };
  assert.equal(peak('treads'), 0);
  assert.ok(peak('reverse') > peak('biped') * 1.2);
  assert.ok(LEG_TRAITS.quad.steadyFire);
});

test('crit tiers: over 100% chance always crits, and can crit twice', () => {
  const r = makeRng(9); let t2 = 0;
  for (let i = 0; i < 1000; i++) { const c = rollCrit(r, 1.5, 2); assert.ok(c.tier >= 1); if (c.tier === 2) { t2++; assert.equal(c.mult, 3); } }
  assert.ok(t2 > 400 && t2 < 600, String(t2));
  assert.equal(critAverage(1.5, 2), 2.5);
});

test('buildings wreck in stages, collapse, and a fuel tank chains into a blast', () => {
  const W = makeWorld(MAP); const ev = [];
  const l = W.lots.find(x => x.id === 'tower');
  damageLot(W, l, 200, ev); assert.equal(l.stage, 1);
  damageLot(W, l, 200, ev); assert.equal(l.stage, 2);
  damageLot(W, l, 500, ev); assert.equal(l.stage, 3);
  assert.deepEqual(ev.map(e => e.type), ['wreck', 'wreck', 'wreck', 'collapse']);
  assert.ok(groundAt(W, 10.5, 6.5) < 0.1, 'rubble is walkable');
  // a mission: shoot the fuel tank near a swarm → it collapses, blows, and kills the swarm around it
  const def = { ...SWARM_DEF, id: 'boom', waves: [], enemies: Array.from({ length: 8 }, (_, i) => ({ kind: 'swarmer', x: 4.2 + (i % 4) * 0.25, z: 13.4 + Math.floor(i / 4) * 1.9 })) };
  const P = [player('p1', [])]; P[0].mech.x = 4.5; P[0].mech.z = 9;
  const S = createMission(def, { kinds: KINDS, T, players: P, seed: 1 }); S.phase = 'fight';
  // one shell lands on the tank
  S.shots.push({ owner: P[0].mech.id, team: 'player', kind: 'lob', lob: true, x: 4.5, z: 14.5, y: 0.01, vx: 0, vz: 0, vy: -1, g: 0, life: 0.01, age: 0, dmg: 400, splash: 0.3, dtype: 'explosive', hits: [], crit: 0 });
  const ev2 = stepMission(S, { p1: {} }, 1 / 30);
  assert.ok(ev2.some(e => e.type === 'collapse' && e.lot === 'tank'));
  assert.ok(ev2.filter(e => e.type === 'boom').length >= 2, 'the tank blew up');
  assert.ok(S.stats.kills >= 4, 'chain blast kills: ' + S.stats.kills);
});

test('a salvo of missiles launches `count` missiles, one per lock (lessons 54)', () => {
  const P = [player('p1', [PODS])]; P[0].mech.x = 5; P[0].mech.z = 5;
  const def = { ...SWARM_DEF, id: 'locks', waves: [], enemies: Array.from({ length: 10 }, (_, i) => ({ kind: 'brute', x: 9 + (i % 5) * 0.5, z: 4 + Math.floor(i / 5) * 2 })) };
  const S = createMission(def, { kinds: KINDS, T, players: P, seed: 4 }); S.phase = 'fight';
  for (let t = 0; t < 40; t++) stepMission(S, { p1: { ax: 10, az: 5 } }, 1 / 30);
  assert.equal(P[0].mech.weapons[0].locks.length, 6);
  stepMission(S, { p1: { ax: 10, az: 5, fire: [true] } }, 1 / 30);
  assert.equal(S.shots.filter(s => s.kind === 'missile').length, 6);
  assert.equal(new Set(S.shots.map(s => s.target)).size, 6);
});

test('brutes shrug off shots from the front; flanking works', () => {
  const S = createMission({ ...SWARM_DEF, waves: [] }, { kinds: KINDS, T, players: [player()], seed: 1 });
  S.phase = 'fight';
  const b = S.spawn('brute', 10, 10, { warn: 0 }); b.face = 0;   // facing +x
  const front = { dmg: 100, dtype: 'energy', vx: -1, vz: 0, crit: 0 }, back = { ...front, vx: 1 };
  const { resolveHit } = S.__weapons || {};
  return import('../../js/sim/weapons.js').then(W => {
    const f = W.resolveHit(S, front, b, T).amount, k = W.resolveHit(S, back, b, T).amount;
    assert.ok(f < k * 0.3, `front ${f} back ${k}`);
  });
});
