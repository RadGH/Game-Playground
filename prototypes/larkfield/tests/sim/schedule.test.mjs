// B5 — schedules on places (PLAN §2.18): every round-1 person resolves at every block of every weekday in sun and rain,
// nobody stands inside a wall, the same clock always gives the same answer, people walk the route between blocks.
// Places: data/world/places.json (helper A) wins where it has positions; tests/sim/fixtures/town.json fills the rest
// until A's bake lands. People: data/people.json (helper C) wins; tests/sim/fixtures/people-r1.json stands in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scheduleAt, pathAt, blocksFor, createTownResolver, parseWhere, walkPerGameMinute, toMinute } from '../../js/sim/schedule.js';
import { data, withTune } from './helpers.mjs';

const town = JSON.parse(readFileSync(new URL('./fixtures/town.json', import.meta.url), 'utf8'));
const r1 = JSON.parse(readFileSync(new URL('./fixtures/people-r1.json', import.meta.url), 'utf8'));
const ROUND1 = ['agnes', 'ezra', 'mabel', 'teodor', 'june', 'otto'];
const people = Object.fromEntries(ROUND1.map(id => [id, data.people[id] || r1.people[id]]));
const D = { ...data, schedules: { ...r1.schedules, ...data.schedules } };
// a baked place with positions (A3/A4) replaces the fixture's
const realWithPos = Object.fromEntries(Object.entries(data.world?.places || {}).filter(([k, p]) => !k.startsWith('_') && Array.isArray(p.at)));
const world = createTownResolver({ places: { ...town.places, ...realWithPos }, nav: town.nav });
const opts = (extra = {}) => ({ data: D, world, weather: 'clear', ...extra });

test('every round-1 person resolves to a real place at every block, every weekday, sun and rain', () => {
  for (const id of ROUND1) {
    const p = people[id]; assert.ok(p, id);
    for (let day = 0; day < 7; day++) for (const weather of ['clear', 'rain']) {
      const blocks = blocksFor(p, D.schedules[p.schedule], day, { weather });
      assert.ok(blocks.length >= 3, `${id} day ${day}`);
      for (const [m, where] of blocks) {
        const { place, spot } = parseWhere(p, where);
        if (place === 'away') { assert.equal(scheduleAt(p, day, m + 1, opts({ weather })).at, null); continue; }   // out of the valley
        const r = world.resolve(place, spot);
        assert.ok(r, `${id} ${where}: place "${place}" is unknown`);
        const s = scheduleAt(p, day, m + 1, opts({ weather }));
        assert.ok(s.at, `${id} ${where} has a position`);
        assert.equal(s.place, place);
      }
    }
  }
});

test('nobody stands inside a wall: every spot is ≥ 0.5 m from a building\'s walls', () => {
  // a baked place's own box wins over the fixture's stand-in box (helper A, round 3: Coldwell's farmhouse is furnished now)
  const walls = Object.entries(town.places).filter(([, p]) => p?.box).map(([k, p]) => realWithPos[k]?.box || p.box);
  const distToBox = ([x, , z], [x0, z0, x1, z1]) => {
    const inside = x > x0 && x < x1 && z > z0 && z < z1;
    const d = inside ? Math.min(x - x0, x1 - x, z - z0, z1 - z) : Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    return d;
  };
  for (const id of ROUND1) for (let day = 0; day < 7; day++) for (let m = 360; m < 1560; m += 20) {
    const s = pathAt(people[id], day, m, opts());
    if (!s.pos || s.moving) continue;
    for (const b of walls) assert.ok(distToBox(s.pos, b) >= 0.5, `${id} day ${day} ${m}: ${s.pos} too close to a wall`);
  }
});

test('the same clock gives the same answer (every client agrees); a different minute moves people', () => {
  for (const id of ROUND1) for (const m of [400, 700, 1000, 1300]) {
    assert.deepEqual(pathAt(people[id], 3, m, opts()), pathAt(people[id], 3, m, opts()));
    assert.deepEqual(scheduleAt(people[id], 3, m, opts()), scheduleAt(structuredClone(people[id]), 3, m, opts()));
  }
  const counterAt = blocksFor(people.agnes, D.schedules.agnes, 1, {}).find(([, w]) => w === 'post_office:counter')[0];
  const a = pathAt(people.agnes, 1, counterAt + 0.5, opts()), b = pathAt(people.agnes, 1, counterAt + 3, opts());
  assert.equal(a.moving, true); assert.equal(a.activity, 'walk'); assert.notDeepEqual(a.pos, b.pos);
});

test('people walk their route between blocks and arrive; the walking speed is tuned', () => {
  const ag = people.agnes;
  const blocks = blocksFor(ag, D.schedules.agnes, 1, {});
  const [m] = blocks.find(([, w]) => w.startsWith('kettle'));
  const leaving = pathAt(ag, 1, m + 0.5, opts()), later = pathAt(ag, 1, m + 59.5, opts());
  assert.equal(leaving.moving, true);
  assert.equal(later.moving, false); assert.equal(later.place, 'kettle'); assert.equal(later.activity, 'sit');
  const slow = pathAt(ag, 1, m + 20, opts({ data: withTune(D, 'move.walk', 0.3) })), fast = pathAt(ag, 1, m + 20, opts());
  assert.equal(slow.moving, true); assert.notDeepEqual(slow.pos, fast.pos);
  assert.ok(walkPerGameMinute(D) > 1 && walkPerGameMinute(D) < 3);
});

test('weekday / Saturday / Sunday / "tue,thu" blocks; rain swaps; early birds an hour early; low mood home early', () => {
  const ag = people.agnes, S = D.schedules.agnes;
  assert.ok(blocksFor(ag, S, 1, {}).some(([, w]) => w === 'council:chair'));        // Tuesday
  assert.ok(!blocksFor(ag, S, 0, {}).some(([, w]) => w === 'council:chair'));       // Monday
  assert.ok(blocksFor(ag, S, 5, {}).some(([, w]) => w === 'market:browse'));        // Saturday
  assert.ok(blocksFor(ag, S, 6, {}).some(([, w]) => w === 'chapel:choir'));         // Sunday
  if (S.rain?.replace) { const k = Object.keys(S.rain.replace)[0]; assert.ok(!blocksFor(ag, S, 5, { weather: 'rain' }).some(([, w]) => w === k)); }
  const plain = { ...ag, traits: [] };
  const early = blocksFor({ ...ag, traits: ['early_bird'] }, S, 0, {}), base = blocksFor(plain, S, 0, {});
  assert.equal(early[1][0], base[1][0] - 60);
  const owl = blocksFor({ ...ag, traits: ['night_owl'] }, S, 0, {}); assert.equal(owl[1][0], base[1][0] + 90);
  const low = blocksFor(plain, S, 0, { mood: 'low' }), homeAt = b => b.find(([m, w], i) => i > 0 && w.startsWith('home') && m >= 900)[0];
  assert.equal(homeAt(low), homeAt(base) - 60);
  assert.equal(toMinute('01:30'), 1530); assert.equal(toMinute('06:30'), 390);
  assert.deepEqual(parseWhere(ag, 'home:bed'), { place: ag.home.split('.')[0], spot: 'bed' });
  // before the first block of the day they are still where last night ended (in bed)
  assert.equal(scheduleAt(plain, 2, 361, opts()).spot, 'bed');
});

test('a festival puts everyone at its site for its hours', () => {
  const fest = { id: 'seed_swap_fair', site: 'square', role: 'guest', hours: [9, 26], spots: {} };
  const s = scheduleAt(people.ezra, 11, 12 * 60, opts({ festival: fest }));
  assert.equal(s.place, 'square'); assert.equal(s.activity, 'festival');
  assert.notEqual(scheduleAt(people.ezra, 11, 7 * 60, opts({ festival: fest })).activity, 'festival');
});
