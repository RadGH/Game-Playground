// Crownmarch R4 — saving a world and carrying on from it: the value coding, then a real game (an empire bot, its hero bot,
// a second seat, the grace period over, waves, creeps, buildings, fires) saved, written as JSON, loaded into a fresh sim,
// and run on: the loaded world must go on EXACTLY as the original (same snapshot, byte for byte, a minute later), and a
// save of the loaded world must equal the save it came from (every field kept).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { makeSim, data, STEP } from './setup.mjs';
import { createSim } from '../js/sim/sim.js';
import { enc, dec, SAVE_FORMAT } from '../js/sim/save.js';
import { createEmpireBot, createHeroBot } from '../js/sim/bot.js';

test('value coding: maps, sets, typed arrays, odd numbers, nesting', () => {
  const v = { a: 1.0000000000000002, b: -0, inf: Infinity, ninf: -Infinity, nan: NaN, s: 'x', n: null, arr: [1, undefined, 3],
    m: new Map([[1, { x: new Set([2, 3]) }], ['k', [new Float32Array([0.1, 2.5])]]]), u8: new Uint8Array(1000).fill(7, 10, 400), i32: new Int32Array([5, -6, 7]),
    f64: new Float64Array([Math.PI]), dollar: { $: 'not a tag', y: 2 }, skip: undefined, fn: () => 1 };
  const back = dec(JSON.parse(JSON.stringify(enc(v))));
  assert.equal(back.a, v.a); assert.equal(back.inf, Infinity); assert.equal(back.ninf, -Infinity); assert.ok(Number.isNaN(back.nan));
  assert.deepEqual(back.arr, [1, null, 3]);
  assert.ok(back.m instanceof Map); assert.ok(back.m.get(1).x instanceof Set); assert.deepEqual([...back.m.get(1).x], [2, 3]);
  assert.ok(back.m.get('k')[0] instanceof Float32Array); assert.equal(back.m.get('k')[0][0], Math.fround(0.1));
  assert.ok(back.u8 instanceof Uint8Array); assert.equal(back.u8.length, 1000); assert.equal(back.u8[10], 7); assert.equal(back.u8[400], 0);
  assert.deepEqual([...back.i32], [5, -6, 7]); assert.equal(back.f64[0], Math.PI);
  assert.deepEqual(back.dollar, { $: 'not a tag', y: 2 });
  assert.ok(!('skip' in back) && !('fn' in back));
  // a long run of zeros is a handful of numbers
  assert.ok(JSON.stringify(enc(new Uint8Array(160000))).length < 80);
});

/** Two seats: an empire bot with its hero bot, and a hero player (R4 roles); the grace period short so waves come. */
function game(seed = 7) {
  const { S, seat } = makeSim({ hero: true, seed, T: { grace: 240 } });
  const s2 = S.addSeat({ name: 'Friend', hero: true });
  const eb = createEmpireBot(S, seat, {}), hb = createHeroBot(S, seat, { home: () => eb.hall ? [eb.hall.x, eb.hall.z] : S.march.places.crossing.at }), hb2 = createHeroBot(S, s2, {});
  const bots = [eb, hb, hb2];
  return { S, seat, s2, bots, run: secs => { for (let k = 0; k < Math.round(secs / STEP); k++) { for (const b of bots) b.step(); S.step(); S.drain(); } } };
}
function loaded(blob, seed = 7) {
  const { S } = makeSim({ hero: false, empire: false, seed: 999 });           // a different seed and seat on purpose: the save must win
  S.loadState(blob);
  return S;
}
const strip = b => { const o = { ...b }; delete o.savedAt; return o; };

test('a saved world carries on exactly as the original (8 minutes in, then 60 s more)', () => {
  const A = game();
  A.run(480);
  // the world is busy: a town, the hero levelled, foes about, buildings, an order or two in flight
  assert.ok(A.S.works.town.buildings.size > 20, 'a town stands');
  assert.ok(A.S.units.filter(u => u.seat < 0 && !u.dead).length > 10, 'foes about');
  const blob = JSON.parse(JSON.stringify(A.S.saveState({ build: 'test' })));
  assert.equal(blob.format, SAVE_FORMAT);
  const botSaves = A.bots.map(b => JSON.parse(JSON.stringify(b.saveState())));

  const S2 = loaded(blob);
  // every field back: a save of the loaded world is the same save
  assert.deepEqual(strip(JSON.parse(JSON.stringify(S2.saveState({ build: 'test' })))), strip(blob));
  // the loaded world runs on with its bots (their own saves) and stays the same, step for step
  const bots2 = [createEmpireBot(S2, A.seat, {}), null, createHeroBot(S2, A.s2, {})];
  bots2[1] = createHeroBot(S2, A.seat, { home: () => bots2[0].hall ? [bots2[0].hall.x, bots2[0].hall.z] : S2.march.places.crossing.at });
  bots2.forEach((b, i) => b.loadState(botSaves[i]));
  for (let k = 0; k < Math.round(60 / STEP); k++) {
    for (const b of A.bots) b.step(); A.S.step(); const ea = A.S.drain();
    for (const b of bots2) b.step(); S2.step(); const eb = S2.drain();
    if (k % 200 === 0) assert.deepEqual(eb.map(e => e.t), ea.map(e => e.t), `the same events at step ${k}`);
  }
  assert.equal(S2.time, A.S.time);
  assert.equal(S2.units.length, A.S.units.length);
  assert.deepEqual(Array.from(S2.snapshot()), Array.from(A.S.snapshot()), 'every unit where the original has it, a minute on');
  assert.deepEqual(S2.works.empire(A.seat), A.S.works.empire(A.seat));
  assert.equal(S2.foes.strength, A.S.foes.strength);
});

test('the save keeps every part of the world (seats, coop, keep, hero, fires, gates)', () => {
  const A = game(11);
  A.run(200);
  const S = A.S, seat = A.seat;
  // co-op state worth keeping: a hire with pay banked, shared command, trade points
  S.works.emp(seat).E.gold += 5000;
  const hall = [...S.works.town.buildings.values()].find(b => b.seat === seat && b.kind === 'townhall');
  if (hall?.site) S.works.completeSite(hall);
  assert.equal(S.coopCmd(seat, { t: 'hire', hero: A.s2 }).ok, true);
  assert.equal(S.coopCmd(seat, { t: 'pay', by: 5 }).ok, true);
  assert.equal(S.coopCmd(A.s2, { t: 'share', to: seat, on: true }).ok, true);
  S.seats[A.s2].tp = 37;
  A.run(12);
  S.works.startFire(S.works.emp(seat));
  const blob = JSON.parse(JSON.stringify(S.saveState()));
  const S2 = loaded(blob);
  assert.equal(S2.seats.length, 2);
  assert.equal(S2.seats[seat].hire, A.s2); assert.deepEqual(S2.seats[A.s2].share, [seat]); assert.equal(S2.seats[A.s2].tp, 37);
  assert.equal(S2.works.emp(seat).E.payment, 10);
  assert.deepEqual(S2.coop.banks.get(seat), S.coop.banks.get(seat));
  assert.equal(S2.canControl(seat, A.s2), true); assert.equal(S2.canControl(A.s2, seat), false);
  assert.equal(S2.heroes.heroes.length, 2); assert.equal(S2.heroes.of(A.s2).id, S.heroes.of(A.s2).id);
  assert.equal(S2.foes.keep.spots.length, S.foes.keep.spots.length);
  const guard = S2.units.find(u => u.guard); assert.ok(guard && S2.foes.keep.spots.includes(guard.guard), 'a guard stands on its own spot object');
  assert.equal(S2.works.fires.length, S.works.fires.length);
  assert.equal(S2.works.town.buildings.size, S.works.town.buildings.size);
  assert.deepEqual([...S2.grid.gates], [...S.grid.gates]);
  assert.deepEqual(Array.from(S2.grid.block), Array.from(S.grid.block));
  assert.deepEqual(Array.from(S2.works.felled), Array.from(S.works.felled));
  // the save is small once written (the server gzips it): the grid arrays are run-length coded
  assert.ok(JSON.stringify(blob).length < 3e6, `save ${JSON.stringify(blob).length} characters`);
});

test('old saves still load (the format-1 fixture)', () => {
  const url = new URL('./fixtures/save-format1.json', import.meta.url);
  if (!existsSync(url)) {
    // the first run writes the fixture (kept in git: every later format must still read it)
    const A = game(3); A.run(90);
    mkdirSync(new URL('./fixtures/', import.meta.url), { recursive: true });
    writeFileSync(url, JSON.stringify(A.S.saveState({ build: 'fixture' })));
  }
  const blob = JSON.parse(readFileSync(url, 'utf8'));
  const S = loaded(blob);
  assert.ok(S.time >= 89);
  assert.ok(S.units.length > 5);
  for (let k = 0; k < 200; k++) S.step();          // and it runs
  assert.ok(S.time > blob.time);
  // R5: an R4 world comes up with research at level 0, no strength yet (its town hall offers the choice), power none
  for (const em of S.works.empires.values()) {
    assert.ok(em.E.research && Object.values(em.E.research.lv).every(v => v === 0) && em.E.research.proj === null);
    assert.equal(em.E.profile, null); assert.equal(em.E.power.off, false);
  }
  assert.equal(S.saveState().format, SAVE_FORMAT);
});

test('R5 state round-trips: research levels and a project, the strength, power, the units’ base numbers, passengers aboard', () => {
  const A = game(13);
  A.run(150);
  const S = A.S, seat = A.seat, E = S.works.emp(seat).E;
  Object.assign(E.research.lv, { weapons: 3, grain: 2, houses: 1 }); E.grain = 2; E.houseLevel = 1;
  E.research.proj = { line: 'armour', need: 300, left: 120, at: S.time, paid: 77 };
  S.works.refreshSeat(seat);
  const ship = S.spawn('airship', S.march.places.crossing.at[0] + 20, S.march.places.crossing.at[1], seat);
  const sw = S.spawn('swordsman', S.march.places.crossing.at[0] + 21, S.march.places.crossing.at[1], seat);
  S.unit(sw).aboard = ship;
  const blob = JSON.parse(JSON.stringify(S.saveState()));
  const S2 = loaded(blob), E2 = S2.works.emp(seat).E;
  assert.deepEqual(E2.research, E.research); assert.equal(E2.profile, E.profile); assert.deepEqual(E2.power, E.power);
  assert.equal(S2.unit(sw).aboard, ship); assert.deepEqual(S2.unit(sw).base, S.unit(sw).base);
  assert.equal(S2.unit(sw).dmg, S.unit(sw).dmg);
});

test('a save from a newer game is refused with a reason', () => {
  const { S } = makeSim({});
  assert.throws(() => S.loadState({ format: SAVE_FORMAT + 1 }), /newer/);
});
