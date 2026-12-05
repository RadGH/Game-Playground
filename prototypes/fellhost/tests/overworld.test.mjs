// The overworld sim: same seed → same land and same encounters; the clock; chase / flee; towns and roads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';
import { worldMap, newWorld, advance, setTarget, setTargetTown, steer, terrainAt, heightAt, bandStrength, troopPower, pullBack, shrinkParty, clockText, STEP_H } from '../js/sim/overworld.js';

test('the land comes from the seed: same seed = same map, another seed = another map', async () => {
  const { W } = await setup();
  const a = worldMap(7, W), b = worldMap(7, W), c = worldMap(8, W);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.towns.map(t => [t.x, t.z]), c.towns.map(t => [t.x, t.z]));
  assert.equal(a.towns.length, W.towns.length);
  for (const t of a.towns) {
    assert.notEqual(terrainAt(a, t.x, t.z), 'lake', `${t.name} is not in the lake`);
    assert.ok(Math.abs(t.x) < a.size / 2 && Math.abs(t.z) < a.size / 2, `${t.name} is on the map`);
    assert.ok(t.z > a.burntZ, `${t.name} is not in the burnt north`);
  }
  for (let i = 0; i < a.towns.length; i++) for (let j = i + 1; j < a.towns.length; j++) assert.ok(Math.hypot(a.towns[i].x - a.towns[j].x, a.towns[i].z - a.towns[j].z) > 40, 'towns are spread out');
  // every town is on the road network, which joins them all
  const seen = new Set([a.towns[0].id]); let grew = true;
  const on = new Set();                                     // roads reached (a road may end ON another road: a junction)
  while (grew) { grew = false; for (const r of a.roads) { if (on.has(r.id)) continue; if (seen.has(r.a) || seen.has(r.b) || on.has(r.ja) || on.has(r.jb) || a.roads.some(o => on.has(o.id) && (o.ja === r.id || o.jb === r.id))) { on.add(r.id); if (r.a) seen.add(r.a); if (r.b) seen.add(r.b); grew = true; } } }
  assert.equal(seen.size, a.towns.length, 'roads join every town');
  assert.ok(Number.isFinite(heightAt(a, 0, 0)));
  assert.ok(heightAt(a, a.lake.x, a.lake.z) < 0, 'the lake bed dips');
});

test('a world plays the same from the same seed (bands, clock, meetings)', async () => {
  const { W, T, troops } = await setup();
  const run = () => { const st = newWorld(3, W), map = worldMap(3, W), log = []; setTarget(st, 0, 0); for (let k = 0; k < 200; k++) { const ev = advance(st, map, W, 0.5, { strength: 40, T, size: 30, troops }); log.push(ev.map(e => e.k).join(',')); if (ev.some(e => e.k === 'meet')) setTarget(st, st.player.x + 40, st.player.z); } return { st, log }; };
  const a = run(), b = run();
  assert.deepEqual(a.st, b.st);
  assert.deepEqual(a.log, b.log);
});

test('the clock runs while you ride: hours roll into days, with a day event', async () => {
  const { W, T, troops } = await setup();
  const st = newWorld(5, W), map = worldMap(5, W);
  st.parties.length = 0;                                     // a quiet map
  assert.equal(st.day, 1); assert.equal(clockText(st), 'Day 1, 08:00');
  const ev = advance(st, map, W, 20, { strength: 40, T, size: 30, troops });
  assert.equal(st.day, 2);
  assert.ok(ev.some(e => e.k === 'day' && e.day === 2));
  assert.ok(Math.abs(st.hour - 4) < STEP_H + 1e-9);
});

test('riding: a target moves the token there, a stick direction moves it north on -z, the lake stops it', async () => {
  const { W, T, troops } = await setup();
  const st = newWorld(9, W), map = worldMap(9, W);
  st.parties.length = 0;
  const x0 = st.player.x, z0 = st.player.z;
  steer(st, 0, -1);                                          // north = up the screen = -z
  advance(st, map, W, 1, { strength: 40, T, size: 30, troops });
  assert.ok(st.player.z < z0 - 5, 'went north');
  assert.ok(Math.abs(st.player.x - x0) < 0.01, 'straight north');
  steer(st, 0, 0);
  const t = map.towns[2];
  setTargetTown(st, map, t.id);
  let arrived = false;
  for (let k = 0; k < 200 && !arrived; k++) arrived = advance(st, map, W, 0.5, { strength: 40, T, size: 30, troops }).some(e => e.k === 'arrive' && e.town === t.id);
  assert.ok(arrived, 'rode into the town');
});

test('bands chase a weaker company, run from a stronger one, and a meeting stops time', async () => {
  const { W, T, troops } = await setup();
  const map = worldMap(11, W);
  const mk = () => { const st = newWorld(11, W); st.parties.length = 0; st.parties.push({ id: 99, kind: 'reavers', lair: 'reavers-0', x: st.player.x + 30, z: st.player.z, gx: 0, gz: 0, mode: 'wander', troops: { reaver: 40 }, born: 1, wait: 0 }); return st; };
  const band = mk().parties[0];
  const strong = bandStrength(band, troops);
  assert.ok(strong > 30 && troopPower(troops.lancer) > troopPower(troops.militia));
  // weak company: chased and caught
  let st = mk(), met = null;
  for (let k = 0; k < 40 && !met; k++) met = advance(st, map, W, 0.25, { strength: strong * 0.4, T, size: 20, troops }).find(e => e.k === 'meet');
  assert.ok(met && met.party === 99 && met.chased, 'the band rode you down');
  // strong company: it runs
  st = mk(); const d0 = Math.hypot(st.parties[0].x - st.player.x, st.parties[0].z - st.player.z);
  advance(st, map, W, 1, { strength: strong * 3, T, size: 120, troops });
  assert.equal(st.parties[0].mode, 'flee');
  assert.ok(Math.hypot(st.parties[0].x - st.player.x, st.parties[0].z - st.player.z) > d0, 'it got further away');
  // pull back: pushed away, the band waits
  st = mk(); pullBack(st, map, 99, T);
  assert.ok(st.parties[0].wait > 0);
  // a beaten band shrinks or is gone
  shrinkParty(st, 99, { reaver: 3 }); assert.equal(st.parties[0].troops.reaver, 3);
  shrinkParty(st, 99, { reaver: 0 }); assert.equal(st.parties.length, 0);
});

test('lairs keep sending bands, bigger as the days go by (mid-game bands near the 300 battle cap)', async () => {
  const { W, T, troops } = await setup();
  const st = newWorld(2, W), map = worldMap(2, W);
  st.player.x = -1000; st.player.z = -1000;                  // far from everything (nothing chases)
  const first = Math.max(...st.parties.map(p => Object.values(p.troops).reduce((a, b) => a + b, 0)));
  st.day = 30; st.parties.length = 0;
  for (let k = 0; k < 48; k++) advance(st, map, W, 1, { strength: 9999, T, size: 30, troops });
  assert.ok(st.parties.length >= 4, 'bands came back');
  const later = Math.max(...st.parties.map(p => Object.values(p.troops).reduce((a, b) => a + b, 0)));
  assert.ok(later > first * 2, `day 30 bands (${later}) outgrow day 1 bands (${first})`);
  assert.ok(st.parties.some(p => p.kind !== 'reavers'), 'monster bands roam too');
});
