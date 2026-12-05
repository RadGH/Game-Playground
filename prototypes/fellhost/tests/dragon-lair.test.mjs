// The dragon on the map: his lair in the burnt north wakes him when you ride close, sightings come later in the game,
// a beaten dragon sleeps; and a won dragon battle pays a hoard into the company.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, rngOf } from './helpers.mjs';
import { worldMap, newWorld, advance, setTarget, dragonBattle, afterDragon, dragonAwake } from '../js/sim/overworld.js';
import { newCompany, applyBattle } from '../js/sim/company.js';

test('the lair sits in the burnt north and riding near it wakes the dragon', async () => {
  const { W, T, troops } = await setup();
  const map = worldMap(4, W), L = map.dragonLair;
  assert.ok(L && L.z < map.burntZ, 'in the burnt north');
  const st = newWorld(4, W); st.parties.length = 0;
  st.player.x = L.x; st.player.z = L.z + W.dragon.range + 30;
  setTarget(st, L.x, L.z);
  let ev = [];
  for (let k = 0; k < 40 && !ev.some(e => e.k === 'dragon'); k++) ev = advance(st, map, W, 0.5, { strength: 50, T, size: 40, troops });
  const e = ev.find(x => x.k === 'dragon');
  assert.ok(e && e.why === 'lair');
  assert.ok(Math.hypot(st.player.x - L.x, st.player.z - L.z) <= W.dragon.range, 'it stopped where he woke');
  // beaten: he sleeps, and riding by again is quiet
  afterDragon(st, map, W, true);
  assert.equal(dragonAwake(st, W), false);
  assert.ok(Math.hypot(st.player.x - L.x, st.player.z - L.z) >= W.dragon.range);
  setTarget(st, L.x, L.z);
  const quiet = []; for (let k = 0; k < 20; k++) quiet.push(...advance(st, map, W, 0.5, { strength: 50, T, size: 40, troops }));
  assert.ok(!quiet.some(x => x.k === 'dragon'), 'a sleeping dragon stays asleep');
  st.day += W.dragon.sleepDays; assert.equal(dragonAwake(st, W), true, 'and wakes again in time');
});

test('sightings: none before the day they start, some after, only in the northern half', async () => {
  const { W, T, troops } = await setup();
  const map = worldMap(9, W);
  const ride = (day, z) => { const st = newWorld(9, W); st.parties.length = 0; st.day = day; st.player.x = 0; st.player.z = z; const ev = []; for (let k = 0; k < 60; k++) { st.player.x = 0; st.player.z = z; ev.push(...advance(st, map, W, 24, { strength: 50, T, size: 40, troops })); } return ev.filter(e => e.k === 'dragon' && e.why === 'sighting').length; };
  assert.equal(ride(1 - 100, -60), 0, 'never before sightFrom');     // day < sightFrom for the whole run
  assert.ok(ride(W.dragon.sightFrom, -60) > 0, 'he finds you in the north');
  assert.equal(ride(W.dragon.sightFrom, 120), 0, 'never in the south');
});

test('a dragon battle: his health grows by the day, his brood is a band, the hoard pays out on a win', async () => {
  const { W, T, troops } = await setup();
  const st = newWorld(3, W);
  const a = dragonBattle(st, W, rngOf(1)); st.day = 21; const b = dragonBattle(st, W, rngOf(1));
  assert.equal(a.hp, W.dragon.hp); assert.ok(b.hp > a.hp);
  assert.ok(Object.keys(a.troops).every(id => troops[id]), 'brood troops exist'); assert.ok(a.troops.drake_whelp > 0);
  const c = newCompany({ T }), s0 = c.silver;
  const out = applyBattle(c, { won: true, field: { militia: 30 }, fallen: { militia: 3 }, foesBeaten: 40, bonusSilver: W.dragon.silver, bonusFoes: 60, loot: [{ id: 'x', name: 'Ring', rarity: 'rare', level: 9 }] }, troops, T, rngOf(2));
  assert.ok(out.silver >= W.dragon.silver && c.silver === s0 + out.silver, 'the hoard is paid');
  assert.equal(out.heroXp, (40 + 60) * T.heroXpPerFoe, 'the dragon counts for experience');
  const lost = applyBattle(newCompany({ T }), { won: false, retreated: true, field: { militia: 30 }, fallen: {}, foesBeaten: 0, bonusSilver: 999 }, troops, T, rngOf(3));
  assert.equal(lost.silver, 0, 'no hoard without a win');
});
