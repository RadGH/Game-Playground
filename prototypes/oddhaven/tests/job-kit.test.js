// The pure half of M4's page: the job kit, the prompts on the real site, every letter and every line of Happening now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { promptFor, needle, quality, CARRY_PACE } from '../js/world/job-kit.js';
import { letterOf, happeningLine, bookReason } from '../js/client/phone-text.js';
import { buildWorld } from '../js/world/build-world.js';
import { buildNetwork } from '../js/world/routes.js';
import { FIRST_MAP } from '../js/world/first-map.js';
import { townFromWorld } from '../js/sim/world-town.js';
import { createSim } from '../js/sim/index.js';
import { DATA_FILES } from '../js/sim/data.js';
import { rosterOf } from '../js/sim/snapshot.js';
import { createFeet } from '../js/world/walker.js';
import { ordersFor } from '../js/client/orders.js';

const data = Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))]));
const world = buildWorld(FIRST_MAP), town = townFromWorld(world, data.buildings), T = world.timber, k = data.balance.work;
const sim = createSim({ seed: 3, data, town }), roster = rosterOf(sim.context);
const site = over => ({ trees: T.trees.map(() => [0, 0, 0, 0, 0]), landing: 0, cart: { st: 0, t: 0, load: 0 }, deck: 0, benches: T.benches.map(() => [0, 0, 0, -1]), rack: 0, yards: {}, ...over });

test('the needle sweeps there and back, and a press is judged by how near the middle it was', () => {
  assert.equal(needle(0, 2), 0); assert.equal(needle(0.5, 2), 0.5); assert.equal(needle(1, 2), 1); assert.equal(needle(1.5, 2), 0.5);
  assert.equal(quality(0.5), 1); assert.equal(quality(0), 0); assert.equal(quality(1), 0);
  assert.ok(CARRY_PACE < 1);
});

test('the prompts walk a logger through the job, on the real site', () => {
  const tree = [T.trees[0].x, T.trees[0].z], base = { chain: 'forest', k, T, who: 1 };
  assert.equal(promptFor({ ...base, me: tree, carry: null, site: site() }).label, 'SWING');
  assert.equal(promptFor({ ...base, me: tree, carry: null, site: site() }).timed, 'swing');
  assert.equal(promptFor({ ...base, me: [0, 0], carry: null, site: site() }).label, undefined, 'too far away to swing');
  const s2 = site(); s2.trees[0] = [1, 0, 3, 5, 0];
  assert.equal(promptFor({ ...base, me: tree, carry: null, site: s2 }).label, 'PICK UP');
  assert.equal(promptFor({ ...base, me: tree, carry: 'log', site: s2 }).label, undefined);
  assert.equal(promptFor({ ...base, me: T.landing, carry: 'log', site: s2 }).label, 'PUT DOWN');
  assert.equal(promptFor({ ...base, me: T.lever, carry: null, site: site({ landing: 3 }) }).label, 'SEND CART');
});

test('the prompts walk a sawyer through the job', () => {
  const base = { chain: 'saw', k, T, who: 7 }, B = T.benches[0];
  assert.equal(promptFor({ ...base, me: T.deck, carry: null, site: site({ deck: 4 }) }).label, 'PICK UP');
  assert.equal(promptFor({ ...base, me: B.infeed, carry: 'log', site: site() }).label, 'FEED');
  const on = site(); on.benches[0] = [1, 1, 1, 7];
  const p = promptFor({ ...base, me: B.lever, carry: null, site: on });
  assert.equal(p.label, 'PULL'); assert.equal(p.timed, 'lever');
  const done = site(); done.benches[0] = [0, 0, 4, 7];
  assert.equal(promptFor({ ...base, me: B.out, carry: null, site: done }).label, 'PICK UP');
  assert.equal(promptFor({ ...base, me: T.rack, carry: 'bundle', site: site() }).label, 'STACK');
});

test('the site is on the map: a road reaches it, feet can walk it, nothing stands in the way', () => {
  const net = buildNetwork(world), feet = createFeet(world, net);
  assert.ok(world.roads.some(r => r.id === 'timber-lane'));
  for (const p of [T.landing, T.deck, T.rack, T.lever, ...T.benches.flatMap(b => [b.infeed, b.lever, b.out]), ...T.trees.map(t => [t.x, t.z])]) {
    assert.ok(!feet.inside(p[0], p[1]), `${p} is inside a building`);
    assert.ok(!feet.blocked(p[0], p[1]), `${p} is blocked`);
    assert.ok(Math.abs(world.heightAt(p[0], p[1]) - T.y) < 1.2, `${p} ground ${world.heightAt(p[0], p[1])}`);
    assert.ok(Math.hypot(p[0] - T.centre[0], p[1] - T.centre[1]) < T.radius, `${p} is off the site`);
  }
  for (const t of world.trees) assert.ok(Math.hypot(t.x - T.centre[0], t.z - T.centre[1]) > T.radius - 1, 'a plain tree on the site');
});

test('every letter and every line of Happening now reads as words', () => {
  const clean = (t, what) => assert.ok(!/undefined|NaN|\[object|null/.test(t), `${what}: ${t}`);
  const letters = [
    { k: 'statement', bill: 80, pay: 300, pension: 0, planks: 3, short: 0, money: 900 }, { k: 'statement', bill: 80, pay: 0, pension: 170, planks: 0, short: 4, money: 1 }, { k: 'hardship', amount: 3 },
    { k: 'wage', who: 1, job: 'logger', pay: 200, hands: 4.2, heldHours: 5 }, { k: 'promoted', who: 2, job: 'clerk', rank: 1 }, { k: 'mishap', who: 2, job: 'logger' }, { k: 'tow', who: 2, amount: 5, reason: 'blocked' },
    { k: 'tow', who: 2, amount: 35, reason: 'flipped' }, { k: 'fetched', who: 2, amount: 5 }, { k: 'newjob', who: 3, job: 'sawyer', place: 0 }, { k: 'friends', a: 1, b: 2 },
    ...['introduce', 'date', 'row', 'patch'].flatMap(stir => [{ k: 'stir', a: 1, b: 2, stir, ok: 1 }, { k: 'stir', a: 1, b: 2, stir, ok: 0 }]), { k: 'somethingnew' },
  ];
  for (const m of letters) { const t = letterOf(m, roster); clean(`${t.from} ${t.subject} ${t.lines.join(' ')}`, m.k); assert.ok(t.lines.length > 0); }
  const rows = [{ k: 'scene', a: 1, b: 2, stir: 'row' }, { k: 'flipped', who: 1 }, { k: 'blocked', n: 1 }, { k: 'felling', n: 3 }, { k: 'sawing', n: 2 }, { k: 'truck', who: 1, planks: 60 }, { k: 'deckfull' }, { k: 'noplanks' }, { k: 'stir', a: 1, b: 2, stir: 'date', ok: 1 }, { k: 'quarrel', a: 1, b: 2 }, { k: 'friends', a: 1, b: 2 }, { k: 'promoted', who: 1 }, { k: 'mishap', who: 1 }, { k: 'wage', who: 1 }, { k: 'tow', who: 1 }, { k: 'bills' }, { k: 'whatever' }];
  for (const r of rows) clean(happeningLine(r, roster), r.k);
  for (const r of ['pay', 'handson', 'pension', 'bills', 'repairs', 'food', 'treats', 'tow', 'travel', 'hardship', 'zzz']) clean(bookReason(r), r);
});

test('the short list offers Stir on another person, so keys and a pad reach every scene', () => {
  const rows = ordersFor({ who: { ...roster.people[0], id: 0 }, target: { kind: 'person', id: 9, name: 'Ada Bloom' }, roster, minute: 600 });
  assert.equal(rows.filter(r => r.order.kind === 'stir').length, Object.keys(data.stir.kinds).length);
});
