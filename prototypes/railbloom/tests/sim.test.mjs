// Railbloom sim rules, tested through the same commands the page sends. node --test prototypes/railbloom/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../js/sim/sim.js';
import { generateRegion, N, WATER, PARCEL, PN } from '../js/sim/worldgen.js';
import { loadState } from '../js/sim/state.js';
import { STRUCT } from '../js/sim/consts.js';
import { loadData, loadTuning } from './setup.mjs';
import { scriptTown } from '../tools/play-town.mjs';
import { twoTowns, railBetween } from '../tools/two-towns.mjs';
import { describeSaves } from '../js/client/cloud.js';

const make = (over = {}, opts = {}) => createSim({ data: loadData(), tuning: loadTuning(over), opts: { seed: 3, kind: 'valley', ...opts } });
const days = (sim, n) => { for (let d = 0; d < n; d++) { sim.day(); sim.changes(); } };

test('the region: same seed, same map; sea, rivers that reach it, lakes, 64 land tiles', () => {
  const a = generateRegion({ seed: 11, kind: 'valley' }), b = generateRegion({ seed: 11, kind: 'valley' });
  assert.deepEqual(a.H, b.H); assert.deepEqual(a.water, b.water);
  const count = k => a.water.reduce((s, w) => s + (w === k), 0);
  assert.ok(count(WATER.SEA) > 2000, 'a sea'); assert.ok(count(WATER.RIVER) > 300, 'rivers'); assert.equal(a.parcels.length, PN * PN);
  // the main river touches the sea (rivers run to it)
  let mouth = false;
  for (let i = 0; i < N * N && !mouth; i++) if (a.water[i] === WATER.RIVER) for (const d of [1, -1, N, -N]) if (a.water[i + d] === WATER.SEA) mouth = true;
  assert.ok(mouth, 'a river mouth');
  for (const kind of ['coast', 'lakes', 'pass']) assert.ok(generateRegion({ seed: 5, kind }).parcels.some(p => p.trait !== 'water'));
});

test('a road across a river becomes a bridge that starts and ends on land', () => {
  const sim = make(), S = sim.S;
  S.players.p1.money = 1e8;
  // find a river crossing: a row with river tiles and land on both sides
  let path = null;
  for (let z = 20; z < N - 20 && !path; z += 3) {
    for (let x = 4; x < N - 30 && !path; x++) {
      if (S.world.water[z * N + x] !== WATER.RIVER || S.world.water[z * N + x - 1]) continue;
      let e = x; while (e < N - 1 && S.world.water[z * N + e]) e++;
      if (e - x > 12 || S.world.water[z * N + e] || S.world.water[z * N + e + 1]) continue;
      path = Array.from({ length: e - x + 6 }, (_, k) => [x - 3 + k, z]);
    }
  }
  assert.ok(path, 'found a crossing');
  const r = sim.command('p1', { type: 'road', kind: 1, path });
  assert.ok(r.ok, r.why);
  const tiles = path.map(([x, z]) => z * N + x);
  assert.ok(tiles.some(i => S.struct[i] === STRUCT.BRIDGE), 'a bridge');
  for (const i of tiles) if (S.world.water[i]) assert.equal(S.struct[i], STRUCT.BRIDGE, 'every water tile is bridged');
  assert.equal(S.struct[tiles[0]], STRUCT.GROUND); assert.equal(S.struct[tiles.at(-1)], STRUCT.GROUND);
  for (const i of tiles) if (S.struct[i] === STRUCT.BRIDGE && S.world.water[i]) assert.ok(S.roadH[i] >= S.world.wl[i] + 2.9, 'deck above the water');
});

test('a town needs land and a Town Hall; zones grow only with power', () => {
  const sim = make(), S = sim.S;
  const pi = S.world.parcels.find(p => p.trait === 'plain' || p.trait === 'farm').id, px = (pi % PN) * PARCEL, pz = Math.floor(pi / PN) * PARCEL;
  assert.equal(sim.command('p1', { type: 'zone', zone: 1, den: 1, rect: [px + 2, pz + 2, px + 5, pz + 5] }).ok, false, 'no zoning on land you do not own');
  assert.ok(sim.command('p1', { type: 'buy', parcel: pi }).ok);
  const z = sim.command('p1', { type: 'zone', zone: 1, den: 1, rect: [px + 2, pz + 2, px + 5, pz + 5] });
  assert.equal(z.ok, false); assert.match(z.why, /Town Hall/);
  const { log } = scriptTown(make()); assert.ok(log.some(l => l[0] === 'place' && l[1] === 'townhall'));
  // a town with no power plant grows nothing
  const dark = make(), D = dark.S;
  scriptTown(dark);
  for (const b of Object.values(D.buildings)) if (D._D.byId[b.kind]?.power) dark.command('p1', { type: 'clear', rect: [b.x, b.z, b.x, b.z] });
  days(dark, 200);
  assert.equal(D.towns[0].pop, 0, 'no power, no people');
  const lit = make(); scriptTown(lit); days(lit, 200);
  assert.ok(lit.S.towns[0].pop > 300, 'with power it grows');
});

test('Reach: a rail link between two towns raises both, and research runs faster (PLAN §3)', () => {
  const alone = make(), linked = make();
  const a = twoTowns(alone); const b = twoTowns(linked);
  days(alone, 720); days(linked, 720);
  linked.S.players.p1.money += 400000;
  const r = railBetween(linked, b.A, b.B);
  assert.ok(r.some(x => x[0] === 'line' && x[1]), JSON.stringify(r));
  days(alone, 400); days(linked, 400);
  const ra = alone.S.towns.map(t => t.reach), rl = linked.S.towns.map(t => t.reach);
  assert.ok(linked.S.towns.every(t => t.links.some(l => l.mode === 'rail')), 'both towns are linked by rail');
  assert.ok(rl[0] > ra[0] * 1.4 && rl[1] > ra[1] * 1.4, `Reach linked ${rl} vs alone ${ra}`);
  assert.ok(linked.S.researchMonth > alone.S.researchMonth * 3, `research ${linked.S.researchMonth} vs ${alone.S.researchMonth}`);
});

test('ages: research or the calendar, whichever first; old buildings rebuild in the new look', () => {
  const sim = make({ firesPerYear: 0 }); scriptTown(sim); days(sim, 200);
  sim.S.research = 6000; days(sim, 31);
  assert.equal(sim.S.age, 1, 'research brings the Smart Age');
  const cal = make({ startYear: 2044 }); days(cal, 365);
  assert.equal(cal.S.age, 1, 'the calendar brings it too');
  days(sim, 360 * 2);
  assert.ok(Object.values(sim.S.buildings).some(b => b.age === 1), 'some buildings rebuilt in the Smart Age look');
});

test('land: the first buyer owns it, others need access; gifts move money between separate purses', () => {
  const sim = make({}, { players: [{ id: 'p1', name: 'Ada' }, { id: 'p2', name: 'Ben' }] }), S = sim.S;
  const pi = S.world.parcels.find(p => p.trait === 'plain' || p.trait === 'farm').id, px = (pi % PN) * PARCEL + 4, pz = Math.floor(pi / PN) * PARCEL + 4;
  assert.ok(sim.command('p1', { type: 'buy', parcel: pi }).ok);
  assert.equal(sim.command('p2', { type: 'buy', parcel: pi }).ok, false, 'already owned');
  const refused = sim.command('p2', { type: 'place', id: 'townhall', x: px, z: pz });
  assert.equal(refused.ok, false); assert.match(refused.why, /Ada owns this land/);
  assert.ok(sim.command('p1', { type: 'place', id: 'townhall', x: px, z: pz }).ok);
  assert.equal(sim.command('p2', { type: 'road', kind: 1, path: [[px + 4, pz], [px + 5, pz]] }).ok, false);
  assert.ok(sim.command('p1', { type: 'share', parcel: pi, who: 'p2', on: true }).ok);
  assert.ok(sim.command('p2', { type: 'road', kind: 1, path: [[px + 4, pz], [px + 5, pz]] }).ok, 'shared: Ben may build');
  // sharing ALL my land covers land bought later
  assert.ok(sim.command('p1', { type: 'share', parcel: 'all', who: 'p2', on: true }).ok);
  const later = S.world.parcels.find(p => p.trait !== 'water' && !S.parcels[p.id].owner).id;
  assert.ok(sim.command('p1', { type: 'buy', parcel: later }).ok);
  assert.ok(S.parcels[later].access.includes('p2'), 'new land is shared too');
  const m1 = S.players.p1.money, m2 = S.players.p2.money;
  assert.ok(sim.command('p1', { type: 'gift', to: 'p2', amount: 5000 }).ok);
  assert.equal(S.players.p1.money, m1 - 5000); assert.equal(S.players.p2.money, m2 + 5000);
  const shared = make({}, { shared: true, players: [{ id: 'p1', name: 'Ada' }, { id: 'p2', name: 'Ben' }] });
  assert.equal(shared.command('p1', { type: 'gift', to: 'p2', amount: 10 }).ok, false, 'one purse: nothing to gift');
});

test('Citywire: a real problem becomes one post at its place, and likes grow instead of new posts', () => {
  const sim = make({ firesPerYear: 0 }); scriptTown(sim); days(sim, 240);
  const S = sim.S;
  for (const b of Object.values(S.buildings)) if (S._D.byId[b.kind]?.water) sim.command('p1', { type: 'clear', rect: [b.x, b.z, b.x, b.z] });
  days(sim, 60);
  const posts = S.feed.filter(p => p.topic === 'water' && !p.fixed);
  assert.equal(posts.length, 1, 'one post for dry taps in the town');
  const p = posts[0], likes = p.likes;
  assert.ok(p.x >= 0 && p.z >= 0 && p.x < N && p.z < N && typeof p.text === 'string' && p.who.handle);
  days(sim, 60);
  assert.equal(S.feed.filter(q => q.topic === 'water' && !q.fixed).length, 1);
  assert.ok(S.feed.find(q => q.id === p.id).likes > likes, 'the same post gathers likes');
});

test('save → load keeps every layer, the towns, the rails and the lines', () => {
  const sim = make(); const { A, B } = twoTowns(sim); days(sim, 400); sim.S.players.p1.money += 4e5; railBetween(sim, A, B); days(sim, 60);
  const S = sim.S, save = JSON.parse(JSON.stringify(sim.save()));
  const T = loadState(save);
  for (const k of ['road', 'roadDir', 'struct', 'roadH', 'zone', 'bld', 'trees', 'util', 'railT']) assert.deepEqual(Array.from(T[k]), Array.from(S[k]), k);
  for (const k of ['H', 'water', 'wl', 'land']) assert.deepEqual(Array.from(T.world[k]), Array.from(S.world[k]), 'world ' + k);
  assert.deepEqual(T.towns.map(t => [t.name, t.pop]), S.towns.map(t => [t.name, t.pop]));
  assert.deepEqual(T.rail, S.rail); assert.equal(T.lines.length, S.lines.length);
  assert.equal(Object.keys(T.buildings).length, Object.keys(S.buildings).length);
  const again = createSim({ data: loadData(), tuning: loadTuning(), state: T }); days(again, 31);
  assert.ok(again.S.towns[0].pop > 0);
});

test('describeSaves: the game\'s own time, never "now"; empty and broken saves', () => {
  assert.deepEqual(describeSaves({}), { playedAt: 0, lines: ['No saved regions'] });
  assert.deepEqual(describeSaves({ index: '{nope' }).lines, ['No saved regions']);
  const d = describeSaves({ index: JSON.stringify([{ slot: 'a', name: 'Silver Valley', savedAt: 1000, towns: 2, pop: 12345, age: 'Smart Age', when: 'Mar 2031' }, { slot: 'b', name: 'Old', savedAt: 500, towns: 1, pop: 10 }, { slot: 'c', name: 'Never', savedAt: 0 }]) });
  assert.equal(d.playedAt, 1000);
  assert.match(d.lines[0], /Silver Valley: 2 towns, 12,345 people, Smart Age \(Mar 2031\)/);
  assert.equal(d.lines.length, 2, 'a slot never saved is not a save');
});

test('a tuning knob is read: Reach for medium density changes what grows', () => {
  const low = make({ reachMid: 100, firesPerYear: 0 }), high = make({ reachMid: 200000, reachHigh: 300000, reachTowers: 400000, firesPerYear: 0 });
  scriptTown(low); scriptTown(high); days(low, 500); days(high, 500);
  const lv = s => Math.max(...Object.values(s.S.buildings).filter(b => !b.civic).map(b => b.lvl));
  assert.ok(lv(low) >= 2, 'medium density grows when Reach allows');
  assert.equal(lv(high), 1, 'only low density when Reach is too small');
});
