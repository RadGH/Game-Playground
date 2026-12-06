// Fellhost dragon (M2; flight and landings rebuilt for owner reports #272 / #273, 2026-12-05): telegraphed strafing
// passes over the densest formation, real flight (turn-rate limits, banking, wing beats from climb / glide), landings
// every ~20-30 s (or sooner when hurt) with a warned take-off, reduced damage in the air, and a fight that takes about
// one to two minutes with an army behind the hero (tools/dragon-sim.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBattle, SIDE_PLAYER, STEP } from '../js/sim/battle.js';
import { createDragon, DRAGON } from '../js/sim/dragon.js';
import { dragonFight } from '../tools/dragon-sim.mjs';

const TROOPS = Object.fromEntries(Object.entries(JSON.parse(readFileSync(new URL('../data/troops.json', import.meta.url))).troops).map(([id, t]) => [id, { id, ...t }]));
function field(seed = 2) {
  const b = createBattle({ seed, troops: TROOPS, groups: [
    { side: SIDE_PLAYER, troop: 'spearman', count: 120, x: -20, z: -20, facing: 0, order: 'line' },
    { side: SIDE_PLAYER, troop: 'bowman', count: 60, x: 30, z: -30, facing: 0, order: 'hold' },
  ], hero: { x: 0, z: -40, hp: 400 } });
  return { b, d: createDragon(b, { seed, z: 140 }) };
}
const run = (b, d, secs, onEv, each) => { for (let k = 0; k < secs * 20; k++) { b.step(); d.step(); each?.(); for (const e of d.drain()) onEv?.(e); b.drain(); } };
const wrapA = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

test('every breath is warned first, along the same line, and the mark lasts until the fire', () => {
  const { b, d } = field();
  const warns = [], breaths = [];
  run(b, d, 70, e => { if (e.k === 'warn') warns.push({ ...e, t: b.time }); if (e.k === 'breath') breaths.push({ ...e, t: b.time }); });
  assert.ok(breaths.length >= 2, 'several passes: ' + breaths.length);
  for (const br of breaths) {
    const w = warns.filter(x => x.t <= br.t).at(-1);
    assert.ok(w, 'a warning came first');
    assert.ok(br.t - w.t >= Math.min(w.seconds, DRAGON.warnMin) - 0.06, 'the mark shows for its full time');
    assert.equal(w.dir, br.dir); assert.equal(w.x, br.x); assert.equal(w.z, br.z);
  }
});

test('a strafing pass runs over the densest formation and sets many soldiers on fire', () => {
  const { b, d } = field();
  let best = 0;
  run(b, d, 50, e => { if (e.k === 'breath' && !e.ground) best = Math.max(best, e.hit); });
  assert.ok(best >= 15, 'one breath catches a stretch of the spear line: ' + best);
  assert.ok(b.soldiers.some(s => !s.alive), 'fire kills');
});

test('#272 it FLIES: turns no faster than its turn rate, banks into turns, never skates at ground speed, beats its wings to climb and glides down', () => {
  const { b, d } = field(3);
  let lastYaw = d.yaw, maxTurn = 0, maxBank = 0, maxV = 0, climbFlap = [], diveFlap = [], airborne = 0, lowFast = 0;
  run(b, d, 60, null, () => {
    if (d.grounded || d.state === 'dead') { lastYaw = d.yaw; return; }
    airborne++;
    if (d.state !== 'land' && d.state !== 'takeoff') maxTurn = Math.max(maxTurn, Math.abs(wrapA(d.yaw - lastYaw)) / STEP);
    lastYaw = d.yaw;
    maxBank = Math.max(maxBank, Math.abs(d.bank)); maxV = Math.max(maxV, d.v);
    if (d.state !== 'land' && d.state !== 'takeoff') { if (d.vy > 2) climbFlap.push(d.flap); if (d.vy < -2) diveFlap.push(d.flap); }
    if (d.y < 2 && d.v > 8) lowFast++;
  });
  assert.ok(airborne > 400, 'it spends most of the time in the air');
  assert.ok(maxTurn <= DRAGON.turnRate * 1.4 + 1e-6, `turn rate ${maxTurn.toFixed(2)} rad/s within its limit`);
  assert.ok(maxBank > 0.2, `it banks into turns (${maxBank.toFixed(2)} rad)`);
  assert.ok(maxV <= DRAGON.passSpeed * 1.05, `air speed ${maxV.toFixed(1)} m/s`);
  const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  assert.ok(climbFlap.length && diveFlap.length, 'it both climbs and dives');
  assert.ok(avg(climbFlap) > avg(diveFlap) + 0.25, `wings beat harder climbing (${avg(climbFlap).toFixed(2)}) than gliding down (${avg(diveFlap).toFixed(2)})`);
  assert.equal(lowFast, 0, 'it never runs along the ground at flying speed');
});

test('#273 it lands every 20-30 s, stays down 8-12 s, rears up (a tell) before it takes off, and goes up again', () => {
  const { b, d } = field(4);
  const ev = [];
  run(b, d, 100, e => { if (['land', 'rise', 'takeoff', 'descend'].includes(e.k)) ev.push({ ...e, t: b.time }); });
  const lands = ev.filter(e => e.k === 'land'), offs = ev.filter(e => e.k === 'takeoff'), rises = ev.filter(e => e.k === 'rise');
  assert.ok(lands.length >= 2, 'it lands again and again: ' + lands.length);
  assert.ok(lands[0].t <= 45, `first landing at ${lands[0].t.toFixed(0)} s`);
  for (let i = 0; i < offs.length; i++) {
    const down = offs[i].t - lands[i].t;
    assert.ok(down >= 8 - 0.1 && down <= 12.1, `on the ground ${down.toFixed(1)} s`);
    const r = rises.filter(x => x.t <= offs[i].t).at(-1);
    assert.ok(r && offs[i].t - r.t >= 1.5 - 0.06, 'the rise tell comes at least 1.5 s before take-off');
    if (lands[i + 1]) { const up = lands[i + 1].t - offs[i].t; assert.ok(up >= 14 && up <= 40, `airborne ${up.toFixed(0)} s between landings`); }
  }
});

test('#273 a big hurt brings it down sooner', () => {
  const { b, d } = field(4);
  run(b, d, 6);
  d.hurt(d.max * 0.3 / DRAGON.airMult * 1.2, 'lightning');
  let landedAt = null;
  run(b, d, 30, e => { if (e.k === 'land' && landedAt == null) landedAt = b.time; });
  assert.ok(landedAt != null && landedAt < 30, `landed at ${landedAt?.toFixed(0)} s (after ~6 s of flight)`);
});

test('#272 in the air: melee cannot reach it, arrows and spells deal less; on the ground everything lands in full', () => {
  const { b, d } = field();
  run(b, d, 2);
  assert.ok(d.y > 5);
  assert.equal(d.hurt(100, 'melee'), 0, 'no sword reaches a flying dragon');
  const air = d.hurt(100, 'lightning');
  d.y = 0; d.grounded = true;
  const ground = d.hurt(100, 'lightning');
  assert.ok(air < ground * 0.6 && air > ground * 0.3, `air ${air} vs grounded ${ground} (its open window)`);
  assert.ok(d.hurt(100, 'melee') > 0);
});

test('#273 troops told to charge go at a grounded dragon and hurt it; archers shoot it in the air', () => {
  const { b, d } = field(5);
  b.order(0, 'charge');
  const by = { troops: 0 }, kinds = {};
  run(b, d, 130, e => { if (e.k === 'dragon-hit' && e.by === 'troops') { by.troops += e.dmg; kinds[e.kind] = (kinds[e.kind] || 0) + e.dmg; } });
  assert.ok(kinds.arrow > 0, 'arrows hit it: ' + kinds.arrow);
  assert.ok(kinds.melee > 0, 'spears hit it on the ground: ' + kinds.melee);
});

test('#272 the goal: with an army a hero brings it down in about one to two minutes, never sitting on empty mana', async () => {
  for (const cls of ['stormcaller', 'warrior']) {
    const r = await dragonFight({ cls, seed: 1 });
    assert.ok(r.killed, `${cls}: the dragon falls (left ${r.hpLeft} of ${r.hp})`);
    // casters reach it in the air; a sword only when it lands, so a warrior takes a little longer
    assert.ok(r.seconds >= 50 && r.seconds <= (cls === 'warrior' ? 200 : 150), `${cls}: ${r.seconds} s`);
    assert.ok(r.manaEmpty <= 20, `${cls}: no mana for any ability ${r.manaEmpty}% of the fight`);
    assert.ok(r.landings >= 1, `${cls}: it landed ${r.landings}×`);
    assert.ok(r.heroShare >= 20, `${cls}: the hero's own share ${r.heroShare}%`);
  }
});

test('it can be brought down; same seed → same dragon', () => {
  const a = field(5), c = field(5);
  run(a.b, a.d, 30); run(c.b, c.d, 30);
  assert.equal(a.b.hash(), c.b.hash());
  assert.equal(Math.round(a.d.x * 100), Math.round(c.d.x * 100));
  a.d.hurt(1e7, 'lightning');
  assert.equal(a.d.state, 'dead');
});
