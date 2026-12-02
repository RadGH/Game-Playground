// B9 — fishing (PLAN §2.10): the water under the bobber, who bites where and when, junk, waits, the hook window, the
// tension bar (a steady hand lands an easy fish; holding on snaps a hard one), quality and size; and a whole cast at the
// farm pond through the real world with the one action button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Fi from '../../js/sim/fishing.js';
import { createRng } from '../../js/sim/rng.js';
import { createFarmWorld } from '../../js/sim/world.js';
import { count } from '../../js/sim/items.js';
import { validate } from '../../js/net/protocol.js';
import { data, withTune } from './helpers.mjs';

const fishIds = Object.keys(data.fish).filter(k => !k.startsWith('_') && k !== 'junk_ids');
const pond = { kinds: ['pond'] };
const at = (season, hour, weather = 'clear', extra = {}) => ({ water: pond, season, hour, weather, ...extra });

test('30 fish to collect, each an item; the water under the bobber is named right', () => {
  assert.equal(fishIds.length, 29, '29 fish + junk = the 30 rows of the plan');
  for (const id of fishIds) { assert.equal(data.items[id]?.kind, 'fish', id); assert.equal(data.items[id].base, data.fish[id].sell); }
  for (const id of data.fish.junk_ids) assert.ok(data.items[id], id);
  assert.equal(Fi.waterAt(data, -440, 118).kind, 'pond');
  assert.equal(Fi.waterAt(data, 318, 120).kind, 'river');
  assert.equal(Fi.waterAt(data, 405, -1000).kind, 'stream');
  assert.equal(Fi.waterAt(data, 374, -540).kind, 'mill_pond');
  assert.equal(Fi.waterAt(data, -760, -1060).kind, 'tarn');
  assert.equal(Fi.waterAt(data, 60, 960).kind, 'lake');
  assert.equal(Fi.waterAt(data, 170, 900).kind, 'lake', 'no ferry: the deep lake is out of reach');
  assert.equal(Fi.waterAt(data, 170, 900, { open: ['lake_ferry'] }).kind, 'deep_lake');
  assert.deepEqual(Fi.waterAt(data, 170, 950, { open: ['lake_ferry'] }).kinds, ['isle', 'deep_lake']);
  assert.equal(Fi.waterAt(data, 170, 1020), null, 'Heron Isle is dry land');
  assert.equal(Fi.waterAt(data, 250, 770).kind, 'confluence');
  assert.equal(Fi.waterAt(data, -400, 0), null, 'dry land');
});

test('who bites: season, hours (past midnight), weather, the full moon, the lucky lure, the ice', () => {
  assert.ok(Fi.candidates(data, at('spring', 10)).includes('perch'));
  assert.ok(!Fi.candidates(data, at('summer', 10)).includes('tench'));
  assert.ok(Fi.candidates(data, at('summer', 25)).includes('tench'), '01:00 counts for 18–02');
  assert.ok(Fi.candidates(data, at('summer', 1)).includes('tench'), 'a clock past midnight reads 01:00 as 25');
  assert.ok(!Fi.candidates(data, at('summer', 21)).includes('goldtench'));
  assert.ok(Fi.candidates(data, at('summer', 21, 'clear', { moon: 'full' })).includes('goldtench'));
  const deep = { water: { kinds: ['deep_lake'] }, season: 'summer', hour: 6, weather: 'fog' };
  assert.ok(!Fi.candidates(data, deep).includes('oldbrass'));
  assert.ok(Fi.candidates(data, { ...deep, lure: 'lucky_lure' }).includes('oldbrass'));
  const tarn = { water: { kinds: ['tarn'] }, season: 'winter', hour: 8, weather: 'snow' };
  assert.deepEqual(Fi.candidates(data, tarn), []);
  assert.ok(Fi.candidates(data, { ...tarn, ice: true }).includes('icepike'));
  assert.ok(Fi.candidates(data, { water: { kinds: ['river'] }, season: 'summer', hour: 20, weather: 'storm' }).includes('catfish'));
});

test('junk (fish.junkChance), far casts find far fish, Angler\'s luck finds rare ones', () => {
  const rng = createRng(4);
  const ctx = { water: { kinds: ['river'] }, season: 'autumn', hour: 9, weather: 'clear' };
  for (let i = 0; i < 20; i++) assert.ok(data.fish.junk_ids.includes(Fi.pickCatch(rng, withTune(data, 'fish.junkChance', 1), ctx)));
  const tally = (zone, rareMul = 1) => { const r = createRng(9), n = {}; for (let i = 0; i < 2000; i++) { const id = Fi.pickCatch(r, withTune(data, 'fish.junkChance', 0), { ...ctx, zone, rareMul }); n[id] = (n[id] || 0) + 1; } return n; };
  const near = tally('near'), far = tally('far');
  assert.ok((far.pike || 0) > (near.pike || 0) * 2, `far ${far.pike} near ${near.pike}`);
  const lucky = tally('far', 1.5);
  assert.ok((lucky.salmon + lucky.pike) > (far.salmon + far.pike));
  const j = { n: 0 }; const r2 = createRng(2);
  for (let i = 0; i < 4000; i++) if (data.fish.junk_ids.includes(Fi.pickCatch(r2, data, ctx))) j.n++;
  assert.ok(j.n > 120 && j.n < 300, `junk ${j.n} / 4000 ≈ 5 %`);
});

test('waits, the hook window, the cast (fish.range.* and the wind)', () => {
  const rng = createRng(1);
  for (let i = 0; i < 200; i++) { const s = Fi.waitSeconds(rng, data); assert.ok(s >= 3 && s <= 15, s); }
  for (let i = 0; i < 50; i++) assert.ok(Fi.waitSeconds(rng, data, { bait: data.items.worms.bait }) <= 15 * 0.7 + 1e-9);
  for (let i = 0; i < 50; i++) assert.ok(Fi.waitSeconds(rng, withTune(data, 'fish.waitMax', 4)) <= 4);
  assert.ok(Fi.hooked(10, 10.6, data));
  assert.ok(!Fi.hooked(10, 10.8, data));
  assert.ok(Fi.hooked(10, 10.8, withTune(data, 'fish.hookWindow', 1)));
  assert.equal(Fi.castRange(data, 'basic'), 12); assert.equal(Fi.castRange(data, 'master'), 18);
  assert.equal(Fi.castRange(withTune(data, 'fish.range.sturdy', 20), 'sturdy'), 20);
  assert.equal(Fi.castDistance(1, 12, 1), 14.4);
  assert.equal(Fi.zoneOf(3, 12), 'near'); assert.equal(Fi.zoneOf(11, 12), 'far');
});

test('the tension bar: a steady hand lands an easy fish; holding on snaps a hard one; wider bars forgive more', () => {
  const play = (id, opts, ctrl, d = data) => {
    const rng = createRng(5), f = Fi.fightOf(d, id, opts); let st = Fi.newFight(f, rng);
    for (let i = 0; i < 3000 && !st.result; i++) st = Fi.reelStep(f, st, 1 / 30, ctrl(st), rng, d);
    return st;
  };
  const steady = st => st.tension < 0.72;
  assert.equal(play('perch', {}, steady).result, 'caught');
  assert.equal(play('sturgeon', {}, () => true).result, 'slipped');
  assert.equal(play('catfish', { tier: 'master' }, steady).result, 'caught');
  assert.equal(Fi.fightOf(data, 'pike', { tier: 'sturdy', perks: ['steady_hands'] }).bar, 1.25 * 1.15);
  // a longer red allowance holds on longer before the line slips
  const t1 = play('sturgeon', {}, () => true).t, t2 = play('sturgeon', {}, () => true, withTune(data, 'fish.redSlipSeconds', 3)).t;
  assert.ok(t2 > t1);
  const clean = play('perch', { level: 10 }, st => st.tension < 0.6);
  assert.ok(Fi.catchQuality(clean, { level: 10 }) >= 2);
  assert.equal(Fi.catchQuality({ t: 10, yellow: 10 }, { level: 1 }), 0);
  const size = Fi.rollSize(createRng(1), data, 'pike');
  assert.ok(size.cm >= 50 && size.cm <= 110 && size.kg > 0);
  assert.equal(Fi.fishXp(data, 'pike'), 15);
});

test('a whole cast at the farm pond: hold, release, wait, tap on the bite, reel — the perch lands in the bag', () => {
  const w = createFarmWorld({ seed: 12, data, now: 0 });
  w.join('p1', { name: 'Robin' });
  const me = () => w.save.players.p1;
  const stand = w.ground.standAt(-440, 103);
  w.moveTo('p1', [stand[0], 0, stand[1]]);
  me().yaw = Math.atan2(-440 - stand[0], 118 - stand[1]);
  assert.equal(w.apply('p1', { type: 'use', thing: 'water', verb: 'cast' }).why, 'Needs a fishing rod');
  me().tools.fishing_rod = 'basic';
  let seq = 0, caught = 0, landed = null;
  const tick = (act, n = 1) => { for (let i = 0; i < n; i++) w.step(1 / 30, [{ player: 'p1', seq: ++seq, mx: 0, mz: 0, act, held: act }]); return w.snapshot('p1').fishing; };
  for (let cast = 0; cast < 12 && caught < 2; cast++) {
    tick(false, 2);
    const r = w.apply('p1', { type: 'use', thing: 'water', verb: 'cast' });
    assert.equal(r.ok, true, r.why);
    let v = tick(true, 18);                                    // ~0.6 s: half power
    assert.equal(v.phase, 'aim'); assert.ok(v.power > 0.3 && v.power < 0.7, `power ${v.power}`);
    v = tick(false);
    assert.equal(v.phase, 'wait', JSON.stringify(v));
    for (let i = 0; i < 30 * 20 && v.phase === 'wait'; i++) v = tick(false);
    assert.equal(v.phase, 'bite');
    v = tick(true);
    if (v.phase === 'done') continue;                         // junk lands at once
    assert.equal(v.phase, 'reel');
    for (let i = 0; i < 30 * 60 && v.phase === 'reel'; i++) v = tick(v.tension < 0.72);
    assert.equal(v.phase, 'done');
    if (v.result === 'caught') { caught++; landed = v; ok(v); }
  }
  assert.ok(caught >= 1, 'landed a fish');
  assert.ok(count(me().bag, landed.fish) >= 1);
  assert.ok(me().skills.fishing.xp > 0);
  if (data.fish[landed.fish]) assert.ok(me().collection.fish[landed.fish].best.cm > 0);
  for (const e of w.events()) assert.equal(validate('down', e).ok, true, JSON.stringify(e));
  assert.equal(validate('down', { type: 's', t: 0, ack: 0, d: w.snapshot('p1') }).ok, true);
  // walking away while the line is out reels it in
  w.apply('p1', { type: 'use', thing: 'water', verb: 'cast' }); tick(true, 10); tick(false);
  w.step(1 / 30, [{ player: 'p1', seq: ++seq, mx: 1, mz: 0, act: false, held: false }]);
  assert.equal(w.snapshot('p1').fishing.result, 'reeled_in');
});
const ok = v => { assert.ok(v.fish && v.q >= 0 && v.q <= 3 && v.n >= 1); };

test('tool upgrades (rods at the tackle shop, the rest at Pike\'s): locked by Farm Level and skill, ready the next morning, undone with the deal', () => {
  const w = createFarmWorld({ seed: 3, data, now: 0 });
  w.join('p1', { name: 'Robin' });
  const S = w.save, me = S.players.p1;
  S.clock = { ...S.clock, day: 2, minute: 10 * 60 };           // Tuesday, the tackle shop is open
  S.purse = 30000; me.tools.fishing_rod = 'basic';
  const row = item => w.apply('p1', { type: 'ui', op: 'open', shop: 'tackle' }).events[0].view.rows.find(r => r.item === item);
  assert.equal(row('upgrade_rod_sturdy').why, 'Farm Level 3');
  S.farmLevel.level = 3;
  assert.equal(row('upgrade_rod_sturdy').ok, true);
  assert.equal(row('upgrade_rod_sturdy').price, 2000);
  assert.equal(row('upgrade_rod_master').why, 'Farm Level 7');
  const b = w.apply('p1', { type: 'ui', op: 'buy', shop: 'tackle', item: 'upgrade_rod_sturdy', n: 1 });
  assert.equal(b.ok, true, b.why);
  assert.equal(S.purse, 28000);
  assert.equal(row('upgrade_rod_sturdy').why, 'Ready tomorrow');
  w.apply('p1', { type: 'ui', op: 'undo', shop: 'tackle' });
  assert.equal(S.purse, 30000); assert.equal(S.toolOrders.length, 0);
  w.apply('p1', { type: 'ui', op: 'buy', shop: 'tackle', item: 'upgrade_rod_sturdy', n: 1 });
  w.apply('p1', { type: 'ui', op: 'close' });
  assert.equal(me.tools.fishing_rod, 'basic', 'a loaner until morning');
  w.apply('p1', { type: 'ui', op: 'sleep' });
  const { summaries } = w.endDay();
  assert.equal(me.tools.fishing_rod, 'sturdy');
  assert.ok(summaries.p1.notes.some(n => n.key === 'tool_ready'));
  // the can: a bigger can holds more from the morning it arrives
  S.clock = { ...S.clock, minute: 10 * 60 };
  S.farmLevel.level = 7; me.skills.farming = { level: 5, xp: 700 };
  const p = w.apply('p1', { type: 'ui', op: 'buy', shop: 'pikes', item: 'upgrade_can_master', n: 1 });
  assert.equal(p.ok, false, 'master needs the sturdy first');
  assert.equal(w.apply('p1', { type: 'ui', op: 'buy', shop: 'pikes', item: 'upgrade_can_sturdy', n: 1 }).ok, true);
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  assert.deepEqual([me.tools.watering_can, me.can.holds], ['sturdy', 60]);
});
