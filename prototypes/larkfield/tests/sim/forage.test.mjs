// B10 — foraging, dug finds and lost things (PLAN §2.11): fixed spots per area (never in water), the morning's finds by
// season and weather (forage.perArea.*), the glint range, quality and the perks; the hoe's 1 % finds; a lost thing found,
// its request, and handing it back — through the real world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Fo from '../../js/sim/forage.js';
import { waterAt } from '../../js/sim/fishing.js';
import { createRng } from '../../js/sim/rng.js';
import { createFarmWorld } from '../../js/sim/world.js';
import { count } from '../../js/sim/items.js';
import { validate } from '../../js/net/protocol.js';
import { data, withTune } from './helpers.mjs';

const rows = Object.entries(data.forage).filter(([k]) => !k.startsWith('_'));

test('every find is an item with tags; every season has finds in every area (winter included)', () => {
  assert.ok(rows.length >= 45, `${rows.length} finds`);
  for (const [id, r] of rows) { assert.ok(data.items[id], id); assert.ok(r.areas.every(a => Fo.AREAS.includes(a)), id); }
  for (const s of ['spring', 'summer', 'autumn', 'winter']) for (const a of Fo.AREAS) assert.ok(Fo.pool(data, a, s, 'clear').length, `${s} ${a}`);
  for (const id of [...data.forage._finds, ...data.forage._lost.map(l => l.item)]) assert.ok(data.items[id], id);
  for (const l of data.forage._lost) assert.ok(data.people[l.owner], l.owner);
});

test('fixed spots per area: the same every day, never in water, inside their area', () => {
  for (const a of Fo.AREAS) {
    const s = Fo.areaSpots(data, 7, a);
    assert.equal(s.length, data.forage._spotsPerArea, a);
    assert.deepEqual(s, Fo.areaSpots(data, 7, a));
    for (const p of s) assert.equal(waterAt(data, p.at[0], p.at[1]), null, `${a} ${p.at}`);
  }
  assert.notDeepEqual(Fo.areaSpots(data, 7, 'wood'), Fo.areaSpots(data, 8, 'wood'), 'each farm its own');
  const box = data.forage._areas.upper.boxes[0];
  for (const p of Fo.areaSpots(data, 7, 'upper')) assert.ok(p.at[0] >= box[0] && p.at[0] <= box[2] && p.at[1] >= box[1] && p.at[1] <= box[3]);
});

test('the morning\'s finds: forage.perArea.* a day per area, Keen eye +1, rain brings morels, the same day twice is the same', () => {
  const d = Fo.spawnDay(data, { farmSeed: 3, absDay: 4, season: 'spring', weather: 'clear' });
  const n = a => d.spots.filter(s => s.area === a).length;
  assert.deepEqual(Fo.AREAS.map(n), [6, 8, 5, 6, 7]);
  assert.deepEqual(d, Fo.spawnDay(data, { farmSeed: 3, absDay: 4, season: 'spring', weather: 'clear' }));
  assert.equal(Fo.spawnDay(withTune(data, 'forage.perArea.wood', 12), { farmSeed: 3, absDay: 4, season: 'spring', weather: 'clear' }).spots.filter(s => s.area === 'wood').length, 12);
  assert.equal(Fo.spawnDay(data, { farmSeed: 3, absDay: 4, season: 'spring', weather: 'clear', perks: ['keen_eye'] }).spots.filter(s => s.area === 'wood').length, 9);
  for (const s of d.spots) assert.ok(data.forage[s.item].seasons.includes('spring'));
  const morels = w => { let m = 0; for (let day = 0; day < 60; day++) m += Fo.spawnDay(data, { farmSeed: 1, absDay: day, season: 'spring', weather: w }).spots.filter(s => s.item === 'morels').length; return m; };
  assert.ok(morels('rain') > morels('clear'));
});

test('glints, picking, quality and the perks; the hoe\'s 1 %; lost things', () => {
  assert.equal(Fo.glintRange(data), 16);
  assert.equal(Fo.glintRange(data, { weather: 'fog' }), 8);
  assert.equal(Fo.glintRange(data, { level: 5, perks: ['keen_eye'] }), 50);
  assert.equal(Fo.glintRange(withTune(data, 'forage.glintRange', 30)), 30);
  const st = Fo.spawnDay(data, { farmSeed: 3, absDay: 4, season: 'spring', weather: 'clear' });
  const s0 = st.spots[0];
  assert.equal(Fo.visible(st, s0.at, 1).length >= 1, true);
  assert.equal(Fo.pick(st, s0.id, { data, rng: createRng(1), from: [s0.at[0] + 10, s0.at[1]] }).why, 'Too far away');
  const r = Fo.pick(st, s0.id, { data, rng: createRng(1), from: s0.at });
  assert.equal(r.ok, true); assert.equal(r.xp, 3); assert.equal(r.items[0].item, s0.item);
  assert.equal(Fo.pick(st, s0.id, { data, rng: createRng(1) }).ok, false, 'picked until tomorrow');
  assert.ok(!Fo.visible(st, s0.at, 1).some(s => s.id === s0.id));
  let fine = 0, two = 0, seeds = 0;
  for (let i = 0; i < 300; i++) {
    const t = Fo.spawnDay(data, { farmSeed: 3, absDay: i, season: 'spring', weather: 'clear' });
    const x = Fo.pick(t, t.spots[0].id, { data, rng: createRng(i), perks: ['botanist', 'gatherer', 'wild_seeds'] });
    if (x.items[0].q >= 2) fine++; if (x.items[0].n === 2) two++; if (x.seeds) seeds++;
  }
  assert.equal(fine, 300, 'Botanist: always Fine or better');
  assert.ok(two > 30 && two < 100, `gatherer ${two}`); assert.ok(seeds > 20 && seeds < 80, `wild seeds ${seeds}`);
  let finds = 0; const rng = createRng(2);
  for (let i = 0; i < 5000; i++) if (Fo.dugFind(rng, data)) finds++;
  assert.ok(finds > 25 && finds < 80, `${finds} finds in 5000 tiles ≈ 1 %`);
  assert.equal(Fo.lostOwner(data, 'pocket_watch'), 'ezra');
});

test('in the world: walk to a glint and pick it; dig up a find; hand a lost thing back to its owner', () => {
  const w = createFarmWorld({ seed: 5, data, now: 0 });
  w.join('p1', { name: 'Robin' });
  const S = w.save, me = S.players.p1;
  const st = w.snapshot('p1');
  assert.ok(Array.isArray(st.forage));
  const spot = S.forage.spots.find(s => s.area === 'meadow');
  w.moveTo('p1', [spot.at[0], 0, spot.at[1] + 1]);
  const seen = w.snapshot('p1').forage;
  assert.ok(seen.some(s => s.id === spot.id), 'the glint is in the snapshot');
  const r = w.apply('p1', { type: 'use', thing: 'forage:' + spot.id, verb: 'forage' });
  assert.equal(r.ok, true, r.why);
  assert.ok(count(me.bag, spot.item) >= 1);
  assert.equal(me.skills.foraging.xp, 3);
  assert.equal(w.apply('p1', { type: 'use', thing: 'forage:' + spot.id, verb: 'forage' }).ok, false);
  assert.equal(validate('down', { type: 's', t: 0, ack: 0, d: w.snapshot('p1') }).ok, true);
  // tomorrow: new finds
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay(); w.snapshot('p1');
  assert.equal(S.forage.day, 1); assert.equal(S.forage.picked.length, 0);
  // the hoe: 300 tiles turn up a few things
  const f = w.farm, L = f.layout;
  let tilled = 0;
  for (let j = 0; j < 30 && tilled < 400; j++) for (let i = 0; i < 40 && tilled < 400; i++) {
    const t = [L.field[0] + i, L.field[1] + j];
    const c = [f.x0 + t[0] + 0.5, 0, f.z0 + t[1] + 1.5]; w.moveTo('p1', c); me.energy = 100;
    if (w.apply('p1', { type: 'use', tile: t, verb: 'till' }).ok) tilled++;
  }
  const finds = Object.values(me.collection.finds || {}).reduce((a, b) => a + b, 0);
  assert.ok(finds >= 1 && finds <= 15, `${finds} finds in ${tilled} tiles`);
  // a lost thing: Ezra's pocket watch, handed back to Ezra
  S.requests.push({ id: 'lost_pocket_watch', from: 'ezra', kind: 'lost', item: 'pocket_watch', n: 1, reward: { coins: 0, friendship: 40, item: null }, daysLeft: null, fresh: true, player: 'p1' });
  me.bag[me.bag.findIndex(s => !s)] = { item: 'pocket_watch', q: 0, n: 1 };
  assert.equal(w.snapshot('p1').requests.length, 1);
  S.clock = { ...S.clock, minute: 11 * 60 };
  const ezra = w.dev({ op: 'people' }).people.find(p => p.id === 'ezra');
  w.moveTo('p1', [ezra.meet[0], 0, ezra.meet[1]]);
  const back = w.apply('p1', { type: 'use', person: 'ezra', verb: 'talk', item: 'pocket_watch' });
  assert.equal(back.ok, true, back.why + ' ' + JSON.stringify(ezra));
  assert.equal(count(me.bag, 'pocket_watch'), 0);
  assert.ok(me.friends.ezra.pts >= 40);
  assert.equal(w.snapshot('p1').requests.length, 0);
});
