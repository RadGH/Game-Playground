// Expansion 1 M4, pure parts + the referee: the job registry (js/game/jobs/registry.js: levels unlock in order, hidden
// jobs, pay, upgrades bought with gold, the checklist, where "Start" points), achievements (js/game/achievements.js:
// counts, events, the hidden rule), the wardrobe rule (js/game/profile.js stripLook: unowned clothes swapped, never
// refused), the summon spot finder (js/game/summon-spot.js) and the room (js/net/room-core.js): `upgrade`, jobDone()
// paying everyone in the job vehicle and recording each one's level, `stats` capped by time, city visits, `ach`
// messages, County looks stripped on join and on `me`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jobTable, upgradeIndex, unlockedLevels, nextLevel, isRevealed, levelPay, levelRefusal, levelDone, upgradeRefusal, applyUpgrade, checklist, jobSpot, jobState, JOB_PLACE_KIND } from '../js/game/jobs/registry.js';
import { achTable, check, record, view, countOf } from '../js/game/achievements.js';
import { newProfile, cleanProfile, stripLook, ownedIn, CLOTHING_SLOTS, shopTable } from '../js/game/profile.js';
import { findSummonSpot, blockersNear } from '../js/game/summon-spot.js';
import { createRoomCore, memoryProfiles } from '../js/net/room-core.js';
import { validate } from '../js/net/protocol.js';
import { partIds } from '../../../avatar-2d/js/parts/index.js';

const JOBS = JSON.parse(readFileSync(new URL('../data/jobs.json', import.meta.url), 'utf8'));
const ACH = JSON.parse(readFileSync(new URL('../data/achievements.json', import.meta.url), 'utf8'));
const SHOP = JSON.parse(readFileSync(new URL('../data/shop.json', import.meta.url), 'utf8'));
const T = jobTable(JOBS), A = achTable(ACH);

// ------------------------------------------------------------------------------------------------ the job registry
test('jobs.json: every job read, ids + upgrade ids unique, every level numbered 1..n, hidden jobs say what they need', () => {
  assert.equal(T.size, JOBS.jobs.length);
  const ups = [...T.values()].flatMap(j => j.upgrades.map(u => u.id));
  assert.equal(new Set(ups).size, ups.length, 'upgrade ids unique across jobs');
  assert.equal(upgradeIndex(T).size, ups.length);
  for (const j of T.values()) {
    assert.deepEqual(j.levels.map(l => l.n), j.levels.map((_, i) => i + 1), j.id + ' levels are 1..n');
    if (j.hidden) { assert.match(j.hidden, /^Requires: /, j.id); assert.ok(A.some(a => a.id === j.reveal) || j.reveal === 'found', j.id + ' reveal is an achievement'); }
    for (const u of j.upgrades) assert.ok(u.cost > 0 && u.name && u.effect, u.id);
  }
  // "Start" can point at a real kind of place for every planet job that has one
  for (const id of Object.keys(JOB_PLACE_KIND)) assert.ok(T.has(id), id);
});

test('levels: 1 is open, N opens once N-1 was done once, a level done twice is still one; out-of-order refused', () => {
  const p = newProfile(), farm = T.get('farming');
  assert.deepEqual(unlockedLevels(p, farm), [1]);
  assert.equal(nextLevel(p, farm), 1);
  assert.match(levelRefusal(p, T, 'farming', 2), /Finish level 1/);
  assert.match(levelRefusal(p, T, 'nope', 1), /no such job/);
  assert.match(levelRefusal(p, T, 'farming', 9), /no such level/);
  assert.deepEqual(levelDone(p, T, 'farming', 3), { ok: false, why: 'Finish level 2 first.' });
  const r = levelDone(p, T, 'farming', 1);
  assert.equal(r.ok, true); assert.equal(r.first, true); assert.equal(r.level, 2); assert.equal(r.pay, levelPay(farm, 1));
  assert.deepEqual(p.jobs.farming, { level: 2, done: [1], upgrades: [] });
  assert.equal(levelDone(p, T, 'farming', 1).first, false, 'again: paid, not new');
  assert.deepEqual(p.jobs.farming.done, [1]);
  levelDone(p, T, 'farming', 2);
  assert.deepEqual(unlockedLevels(p, farm), [1, 2, 3]); assert.equal(nextLevel(p, farm), 3);
  for (const n of [3, 4, 5]) levelDone(p, T, 'farming', n);
  assert.equal(nextLevel(p, farm), null, 'all done');
  // jobState never changes the profile it reads
  const q = newProfile(); jobState(q, 'fire'); assert.deepEqual(q.jobs, {});
});

test('pay per level: the level own pay, else the job base, else the sum of steps, else 50', () => {
  assert.equal(levelPay({ levels: [{ n: 1 }], pay: { base: 60 } }, 1), 60);
  assert.equal(levelPay(T.get('fire'), 1), T.get('fire').levels[0].pay, 'fire levels carry their own pay (M7)');
  assert.equal(levelPay(T.get('farming'), 1), T.get('farming').levels[0].pay, 'farming levels carry their own pay (M6)');
  assert.equal(levelPay({ levels: [{ n: 1 }], steps: { cut: 12, plant: 8, water: 6, deliver_per_unit: 3 } }, 1), 12 + 8 + 6 + 3);
  assert.equal(levelPay({ levels: [{ n: 1, pay: 77 }] }, 1), 77);
  assert.equal(levelPay({ levels: [{ n: 1 }] }, 1), 50);
});

test('hidden jobs: obscured until their reveal achievement (or being done), shown in the checklist as ???', () => {
  const p = newProfile(), moon = T.get('moon');
  assert.equal(isRevealed(p, moon), false); assert.equal(isRevealed(p, T.get('fire')), true);
  const row = checklist(p, T).find(r => r.id === 'moon');
  assert.deepEqual(row, { id: 'moon', name: '???', revealed: false, hidden: true, requires: 'Requires: launch the rocket', done: 0, total: moon.levels.length });
  p.ach.launch_rocket = 1;
  assert.equal(isRevealed(p, moon), true);
  assert.equal(checklist(p, T).find(r => r.id === 'moon').name, 'Moon Work');
  const q = newProfile(); levelDone(q, T, 'station', 1);
  assert.deepEqual(q.seen.jobs, ['station'], 'doing one means you found it');
  assert.equal(checklist(q, T).find(r => r.id === 'station').done, 1);
  assert.match(upgradeRefusal(newProfile(), T, 'moon_big_wheels'), /not found that job/);
});

test('upgrades: bought with gold through the registry, kept, refused when short / owned / unknown', () => {
  const p = newProfile(); p.gold = 1000;
  assert.match(upgradeRefusal(p, T, 'nope'), /no such upgrade/);
  assert.match(upgradeRefusal(p, T, 'farm_quick_grow'), /need 500 more gold/);
  const r = applyUpgrade(p, T, 'farm_wide_drill');
  assert.equal(r.ok, true); assert.equal(r.price, 900); assert.equal(p.gold, 100);
  assert.deepEqual(p.jobs.farming.upgrades, ['farm_wide_drill']);
  p.gold = 5000;
  assert.match(upgradeRefusal(p, T, 'farm_wide_drill'), /already have/);
  assert.equal(applyUpgrade(p, T, 'farm_wide_drill').ok, false); assert.equal(p.gold, 5000);
  // and a saved profile keeps it
  assert.deepEqual(cleanProfile(JSON.parse(JSON.stringify(p))).jobs.farming.upgrades, ['farm_wide_drill']);
});

test('jobSpot: the nearest place of the job kind; the Rustwild middle for raids; null with no sites', () => {
  const sites = { places: [{ kind: 'fire_station', x: 100, z: 0, name: 'Fire Station A' }, { kind: 'fire_station', x: -900, z: 0, name: 'Fire Station B' }, { kind: 'market', x: 5, z: 5, name: 'Market' }],
    rustwild: { name: 'Rustwild', poly: [[0, 0], [100, 0], [100, 100], [0, 100]] } };
  assert.deepEqual(jobSpot(T.get('fire'), sites, [-800, 0]), { x: -900, z: 0, name: 'Fire Station B' });
  assert.deepEqual(jobSpot(T.get('fire'), sites, [0, 0]), { x: 100, z: 0, name: 'Fire Station A' });
  assert.deepEqual(jobSpot(T.get('combat'), sites), { x: 50, z: 50, name: 'Rustwild' });
  assert.equal(jobSpot(T.get('moon'), sites), null);
  assert.equal(jobSpot(T.get('fire'), null), null);
  // farming (M6): the farm yard, where the farm's tractors wait — not the market
  assert.deepEqual(jobSpot(T.get('farming'), { ...sites, farms: { yard: { x: -1010, z: 960, hz: 30 } } }), { x: -1010, z: 936, name: 'Marrow Barn farm yard' });
  assert.equal(jobSpot(T.get('farming'), sites).name, 'Market', 'no farm on this map: the market');
});

// ------------------------------------------------------------------------------------------------ achievements
test('achievements.json: ids unique, every hidden one has a requires line and a real reveal', () => {
  assert.equal(A.length, ACH.achievements.length);
  for (const a of A.filter(a => a.hidden)) { assert.match(a.requires, /^Requires: /); assert.ok(A.some(b => b.id === a.reveal), a.id); }
});

test('check: events earn their own, counts earn at n, nothing earned twice; record() keeps the first time', () => {
  const p = newProfile();
  assert.deepEqual(check(p, null, A), [], 'a new player has earned nothing');
  assert.deepEqual(check(p, { when: 'summoned' }, A), ['summon']);
  assert.deepEqual(check(p, { when: ['bought_vehicle', 'bought_rocket'] }, A), ['first_buy', 'buy_rocket']);
  assert.deepEqual(record(p, ['summon'], 5), ['summon']); assert.deepEqual(record(p, ['summon'], 9), []);
  assert.equal(p.ach.summon, 5);
  assert.deepEqual(check(p, { when: 'summoned' }, A), []);
  p.stats.metres = 9999; assert.deepEqual(check(p, { when: 'stats' }, A), []);
  p.stats.metres = 10000; assert.deepEqual(check(p, { when: 'stats' }, A), ['drive_10k']);
  p.gold = 50000; assert.ok(check(p, null, A).includes('rich'));
  p.seen.cities = ['a', 'b', 'c', 'd']; assert.ok(check(p, null, A).includes('all_cities')); assert.equal(countOf(p, 'cities'), 4);
});

test('jobs_l1: level 1 of every planet job; Moon and station jobs do not count', () => {
  const p = newProfile();
  for (const j of T.values()) if (j.place === 'county' || j.place === 'sky') { if (j.id !== 'skydive') levelDone(p, T, j.id, 1); }
  assert.ok(!check(p, null, A, { jobs: T }).includes('every_job'));
  levelDone(p, T, 'skydive', 1);
  assert.ok(check(p, null, A, { jobs: T }).includes('every_job'));
  assert.ok(!check(p, null, A).includes('every_job'), 'no job table, no claim');
});

test('the hidden rule: locked with its requires line until the reveal is earned (or it is earned itself)', () => {
  const p = newProfile();
  const row = view(p, A).find(r => r.id === 'orbit');
  assert.deepEqual(row, { id: 'orbit', name: '???', text: 'Requires: launch the rocket', earned: false, at: null, locked: true });
  assert.equal(view(p, A).find(r => r.id === 'drive_10k').progress.n, 10000);
  p.ach.launch_rocket = 7;
  assert.equal(view(p, A).find(r => r.id === 'orbit').name, 'Around the world');
  const q = newProfile(); q.ach.moon_landing = 3;
  assert.equal(view(q, A).find(r => r.id === 'moon_landing').locked, false, 'earned shows itself');
});

// ------------------------------------------------------------------------------------------------ the wardrobe rule
test('stripLook: owned pieces kept, unowned swapped for owned (never refused), colours kept, free slots untouched', () => {
  const p = newProfile();
  const look = { race: 'elf', seed: 3, preset: 'cos_x', custom: { hair: { id: 'bob' } },
    wear: { hat: { id: 'wizard', color: '#ff0000' }, top: { id: 'robe', color: '#00ff00' }, bottom: { id: 'jeans', color: '#123456' }, shoes: { id: 'sneakers' }, cape: { id: 'cape' }, accessory: { id: 'none' }, extras: { id: 'freckles' }, ears: { id: 'pointed' } } };
  const r = stripLook(look, p);
  assert.deepEqual(r.stripped.sort(), ['cape:cape', 'hat:wizard', 'top:robe']);
  assert.deepEqual(r.look.wear.hat, { id: 'none' });
  assert.deepEqual(r.look.wear.top, { id: 'tshirt', color: '#00ff00' });
  assert.deepEqual(r.look.wear.bottom, { id: 'jeans', color: '#123456' });
  assert.deepEqual(r.look.wear.cape, { id: 'none' });
  assert.deepEqual(r.look.wear.extras, { id: 'freckles' }); assert.deepEqual(r.look.wear.ears, { id: 'pointed' });
  assert.deepEqual(r.look.custom, look.custom); assert.equal(r.look.preset, undefined);
  assert.equal(look.wear.hat.id, 'wizard', 'the input is not changed');
  // no wear at all (the seed's own random clothes): the plain owned set
  const n = stripLook({ race: 'human', seed: 9 }, p).look.wear;
  assert.deepEqual(Object.keys(n).sort(), [...CLOTHING_SLOTS].sort());
  assert.deepEqual([n.top.id, n.bottom.id, n.shoes.id, n.hat.id], ['tshirt', 'jeans', 'sneakers', 'none']);
  // bought: kept
  p.owned.clothes.push('top:robe');
  assert.deepEqual(stripLook(look, p).look.wear.top, { id: 'robe', color: '#00ff00' });
  // a strip of a stripped look changes nothing
  const once = stripLook(look, p).look; assert.deepEqual(stripLook(once, p), { look: once, stripped: [] });
  assert.deepEqual(ownedIn(newProfile(), 'hat'), ['none', 'ball_cap']);
  assert.deepEqual(ownedIn(newProfile(), 'top'), ['tshirt']);
});

test('the shop clothes are all real parts in a clothing slot, priced, and the start set is free', () => {
  const S = shopTable(SHOP);
  for (const r of SHOP.clothes) { const [slot, id] = r.id.split(':'); assert.ok(CLOTHING_SLOTS.includes(slot), r.id); assert.ok(partIds(slot).includes(id), r.id); assert.ok(S.has(r.id)); }
  for (const slot of CLOTHING_SLOTS) assert.ok(SHOP.clothes.some(r => r.id.startsWith(slot + ':')), 'something to buy for ' + slot);
});

// ------------------------------------------------------------------------------------------------ the summon spot
test('findSummonSpot: flat, dry, clear, within 25 m; a road wins; null when there is nowhere', () => {
  const flatWorld = { heightAt: () => 2, slopeAt: () => 0, waterAt: () => null, roadDistAt: (x, z) => Math.abs(z - 12) };
  const s = findSummonSpot({ world: flatWorld, from: [0, 0], lift: 0.8, blockers: [] });
  assert.ok(s && Math.hypot(s.p[0], s.p[2]) <= 25 && Math.hypot(s.p[0], s.p[2]) >= 4);
  assert.ok(Math.abs(s.p[2] - 12) <= 3.5, 'on the road (z = 12)'); assert.equal(s.road, true);
  assert.equal(s.p[1], 2.8, 'lifted above the ground');
  // a blocker where the road spot was: somewhere else, still clear of it
  const b = [{ x: s.p[0], z: s.p[2], r: 4 }];
  const s2 = findSummonSpot({ world: flatWorld, from: [0, 0], lift: 0.8, blockers: b, halfLen: 2.5 });
  assert.ok(Math.hypot(s2.p[0] - b[0].x, s2.p[2] - b[0].z) > 4 + 2.5);
  // water everywhere / too steep everywhere: nowhere
  assert.equal(findSummonSpot({ world: { ...flatWorld, waterAt: () => 5 }, from: [0, 0] }), null);
  assert.equal(findSummonSpot({ world: { ...flatWorld, slopeAt: () => 0.4 }, from: [0, 0] }), null);
  // only water near the player except one dry patch 20 m east
  const patch = { ...flatWorld, roadDistAt: () => 99, waterAt: (x, z) => (Math.hypot(x - 20, z) < 5 ? null : 3) };
  const s3 = findSummonSpot({ world: patch, from: [0, 0] });
  assert.ok(Math.hypot(s3.p[0] - 20, s3.p[2]) < 5);
  // blockers from world objects: a box and a cylinder near, a far one left out
  const objs = [{ x: 5, z: 0, s: 1, shape: { t: 'box', hx: 2, hz: 3 } }, { x: 0, z: 6, s: 2, shape: { t: 'cyl', r: 0.5 } }, { x: 900, z: 0, s: 1, shape: { t: 'cyl', r: 1 } }];
  assert.deepEqual(blockersNear(objs, [0, 0], 60), [{ x: 5, z: 0, r: Math.hypot(2, 3) }, { x: 0, z: 6, r: 1 }]);
});

// ------------------------------------------------------------------------------------------------ the referee
const SITES = { home: { x: 0, z: 0, r: 20 }, flags: [], pads: [{ x: 5, z: 0, yaw: 0, vehicle: 'trail_jeep' }], cities: [{ id: 'port', x: 300, z: 0, hx: 50, hz: 50 }, { id: 'high', x: -300, z: 0, hx: 50, hz: 50 }] };
const VEHICLES = [{ id: 'trail_jeep', name: 'Trail Jeep', seats: [{}, {}, {}] }, { id: 'dirtbike', name: 'Dirtbike', seats: [{}, {}] }];
const Q = [0, 0, 0, 1];
function room(opts = {}) {
  let t = 1_000_000;
  const inbox = new Map(), reports = [];
  const core = createRoomCore({ code: 'ABCD', mode: 'county', seed: 7, now: () => t, sites: SITES, vehicles: VEHICLES, shop: SHOP, jobs: JOBS, achievements: ACH, profiles: memoryProfiles(),
    report: (k, d) => reports.push({ kind: k, ...d }), send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); }, ...opts });
  const R = {
    core, reports, advance: ms => { t += ms; },
    msgs: (pid, type) => (inbox.get(pid) || []).filter(m => !type || m.t === type),
    last: (pid, type) => { const L = R.msgs(pid, type); return L[L.length - 1] || null; },
    join: (name, look = { race: 'elf', seed: 1, wear: { hat: { id: 'ball_cap' }, top: { id: 'tshirt' }, bottom: { id: 'jeans' }, shoes: { id: 'sneakers' } } }) =>
      core.join({ token: 'tok-' + name + '-0000000000000', name, look, profileKey: 'dev:' + name }).pid,
    at: (pid, x, z) => core.message(pid, { t: 'pos', me: { p: [x, 0, z], yaw: 0 } }),
    drive: (pid, id, x, z) => core.message(pid, { t: 'pos', me: { p: [x, 1, z], yaw: 0, seat: [id, 0] }, ents: [{ id, p: [x, 1, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }] }),
    prof: pid => core.players.get(pid).profile,
  };
  return R;
}

test('protocol: upgrade + stats are valid messages; junk refused', () => {
  assert.equal(validate({ t: 'upgrade', id: 'farm_wide_drill' }), null);
  assert.equal(validate({ t: 'stats', metres: 120.5 }), null);
  assert.equal(validate({ t: 'stats', metres: 'far' }), 'field:metres');
  assert.equal(validate({ t: 'stats', metres: 1, extra: 1 }), 'extra:extra');
});

test('room: upgrade takes gold and sends the profile; a refusal says why and takes nothing', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  R.core.message(a, { t: 'upgrade', id: 'farm_wide_drill' });
  assert.match(R.last(a, 'deny').why, /need 700 more gold/); assert.equal(R.prof(a).gold, 200);
  R.core.grant(a, 900, 'test');
  R.core.message(a, { t: 'upgrade', id: 'farm_wide_drill' });
  const m = R.last(a, 'profile');
  assert.equal(m.why, 'upgrade'); assert.equal(m.gold, -900); assert.equal(m.job, 'farming');
  assert.equal(m.profile.gold, 200); assert.deepEqual(m.profile.jobs.farming.upgrades, ['farm_wide_drill']);
});

test('room: jobDone pays everyone in the job vehicle the whole amount, records each one level, earns achievements', () => {
  const R = room(); const a = R.join('Ann'), b = R.join('Bo'), c = R.join('Cy');
  R.core.message(a, { t: 'start' });
  R.at(a, 5, 1); R.at(b, 6, 1); R.at(c, 400, 400);
  R.core.message(a, { t: 'seat', id: 1, seat: 0 }); R.core.message(b, { t: 'seat', id: 1, seat: 1 });
  R.drive(a, 1, 200, 200);
  // Bo has already done farming 1 and 2: still paid for Ann's level 1, his level 3 stays open
  levelDone(R.prof(b), T, 'farming', 1); levelDone(R.prof(b), T, 'farming', 2);
  const r = R.core.jobDone(a, 'farming', 1, { vehicle: 1 });
  assert.equal(r.ok, true); assert.deepEqual(r.paid.sort(), [a, b]);
  const pay = levelPay(T.get('farming'), 1);
  assert.equal(R.prof(a).gold, 200 + pay); assert.equal(R.prof(b).gold, 200 + pay); assert.equal(R.prof(c).gold, 200, 'far away on foot: not paid');
  assert.deepEqual(R.prof(a).jobs.farming.done, [1]); assert.deepEqual(R.prof(b).jobs.farming.done, [1, 2]);
  const m = R.last(a, 'profile');
  assert.equal(m.gold, pay); assert.equal(m.why, 'Farming · One field'); assert.equal(m.job, 'farming'); assert.equal(m.level, 1); assert.equal(m.first, true);
  assert.deepEqual(R.msgs(a, 'ach').flatMap(x => x.ids).sort(), ['co_op', 'first_gold']);
  assert.ok(R.prof(a).ach.co_op && R.prof(b).ach.first_gold);
  // a locked level: refused, nothing paid
  assert.deepEqual(R.core.jobDone(a, 'farming', 3), { ok: false, why: 'Finish level 2 first.' });
  assert.equal(R.prof(a).gold, 200 + pay);
  assert.ok(R.reports.some(x => x.kind === 'job' && x.job === 'farming'));
});

test('room: stats add metres (capped by the time since the last report), note cities, earn Road trip', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  R.at(a, 0, 0);
  R.core.message(a, { t: 'stats', metres: 500 });
  assert.equal(R.prof(a).stats.metres, 500, 'the first report may cover 10 s');
  R.advance(1000); R.core.message(a, { t: 'stats', metres: 99999 });
  assert.equal(R.prof(a).stats.metres, 620, '1 s later: at most 120 m more');
  R.advance(30_000); R.core.message(a, { t: 'stats', metres: -50 }); assert.equal(R.prof(a).stats.metres, 620, 'never less');
  R.at(a, 310, 10); R.advance(10_000); R.core.message(a, { t: 'stats', metres: 1000 });
  assert.deepEqual(R.prof(a).seen.cities, ['port']);
  R.prof(a).stats.metres = 9900; R.advance(10_000); R.core.message(a, { t: 'stats', metres: 200 });
  assert.ok(R.prof(a).ach.drive_10k); assert.deepEqual(R.last(a, 'ach').ids, ['drive_10k']);
  assert.equal(R.last(a, 'profile').why, 'stats');
});

test('room: buying clothes / a vehicle and summoning earn their achievements', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  R.core.message(a, { t: 'buy', item: 'hat:beanie' });
  assert.deepEqual(R.last(a, 'profile').ach, ['dress_up']);
  assert.deepEqual(R.msgs(a, 'ach').map(m => m.ids), [['dress_up']], 'and the ach message');
  R.core.grant(a, 400, 'test');
  R.core.message(a, { t: 'buy', item: 'dirtbike' });
  assert.deepEqual(R.last(a, 'profile').ach, ['first_buy']);
  R.at(a, 0, 0); R.core.message(a, { t: 'summon', vehicle: 'dirtbike', p: [4, 0, 4] });
  assert.ok(R.prof(a).ach.summon); assert.deepEqual(R.last(a, 'profile').ach, ['summon']);
});

test('room (County): a look is worn with owned clothes only — stripped on join and on `me`, the owner told, never refused', () => {
  const R = room();
  const a = R.join('Ann', { race: 'elf', seed: 1, wear: { hat: { id: 'wizard' }, top: { id: 'tshirt' }, bottom: { id: 'jeans' }, shoes: { id: 'sneakers' } } });
  const p = R.core.players.get(a);
  assert.equal(p.look.wear.hat.id, 'none'); assert.deepEqual(R.last(a, 'look').stripped, ['hat:wizard']);
  assert.equal(R.prof(a).look.wear.hat.id, 'none', 'the profile keeps the worn look');
  R.core.message(a, { t: 'start' });
  R.core.message(a, { t: 'me', look: { race: 'elf', seed: 1, wear: { hat: { id: 'beanie', color: '#ff0000' }, top: { id: 'hoodie' }, bottom: { id: 'jeans' }, shoes: { id: 'sneakers' } } } });
  assert.deepEqual([p.look.wear.hat, p.look.wear.top.id], [{ id: 'none' }, 'tshirt']);
  R.core.message(a, { t: 'buy', item: 'hat:beanie' });
  R.core.message(a, { t: 'me', look: { race: 'elf', seed: 1, wear: { hat: { id: 'beanie', color: '#ff0000' }, top: { id: 'tshirt' }, bottom: { id: 'jeans' }, shoes: { id: 'sneakers' } } } });
  assert.deepEqual(p.look.wear.hat, { id: 'beanie', color: '#ff0000' });
  assert.ok(R.last(a, 'room').players.find(x => x.pid === a).look.wear.hat.id === 'beanie', 'everyone sees the owned hat');
  // Sandbox / Flag Run rooms keep the old free looks
  const S = room({ mode: 'sandbox' }); const s = S.join('Sam', { race: 'elf', seed: 1, wear: { hat: { id: 'wizard' } } });
  assert.equal(S.core.players.get(s).look.wear.hat.id, 'wizard');
});
