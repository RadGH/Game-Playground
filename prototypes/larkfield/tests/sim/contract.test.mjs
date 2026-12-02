// The round-0 sim contract (PLAN §6.2): seeded random repeats exactly, and the world stub already speaks the protocol's
// shapes (its snapshot is a valid `s`, its welcome a valid `welcome`, its save round-trips). Helper B keeps these green
// while filling world.js in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRng, hashSeed, daySeed, tileSeed, forkRng } from '../../js/sim/rng.js';
import { createFarmWorld, weekdayOf, DAY_START } from '../../js/sim/world.js';
import { validate } from '../../js/net/protocol.js';

const DATA = new URL('../../data/', import.meta.url);
const data = Object.fromEntries(readdirSync(DATA).filter(f => f.endsWith('.json')).map(f => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(new URL(f, DATA), 'utf8'))]));

test('rng: same seed → same numbers; different seeds differ; ranges hold', () => {
  const a = createRng(42), b = createRng(42), c = createRng(43);
  const sa = Array.from({ length: 50 }, () => a.next()), sb = Array.from({ length: 50 }, () => b.next()), sc = Array.from({ length: 50 }, () => c.next());
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every(x => x >= 0 && x < 1));
  const r = createRng(7);
  for (let i = 0; i < 2000; i++) { const n = r.int(3, 6); assert.ok(n >= 3 && n <= 6 && Number.isInteger(n)); }
  const seen = new Set(); for (let i = 0; i < 400; i++) seen.add(r.int(1, 4)); assert.equal(seen.size, 4);
  assert.deepEqual(createRng(5).shuffle([1, 2, 3, 4, 5]).sort(), [1, 2, 3, 4, 5]);
  assert.equal(createRng(9).weighted([['a', 0], ['b', 1]]), 'b');
});

test('rng: a saved state resumes the stream exactly', () => {
  const r = createRng(99); r.next(); r.next();
  const resumed = createRng(r.state());
  assert.deepEqual([r.next(), r.next()], [resumed.next(), resumed.next()]);
});

test('rng: day and tile seeds are stable and distinct', () => {
  assert.equal(daySeed(1, 1, 'spring', 3), daySeed(1, 1, 'spring', 3));
  assert.notEqual(daySeed(1, 1, 'spring', 3), daySeed(1, 1, 'spring', 4));
  assert.notEqual(tileSeed(1, 2, 3), tileSeed(1, 3, 2));
  assert.equal(hashSeed('a', 1) >>> 0, hashSeed('a', 1));
  assert.notEqual(forkRng(5, 'forage').next(), forkRng(5, 'fish').next());
});

test('world stub: snapshot, welcome and events speak the protocol', () => {
  const w = createFarmWorld({ seed: 11, data, now: 1000 });
  w.join('p1', { name: 'Robin' });
  assert.equal(validate('down', w.welcome('p1')).ok, true);
  assert.equal(validate('down', { type: 's', t: 0, ack: 0, full: true, d: w.snapshot('p1') }).ok, true);
  const d = w.snapshot('p1');
  assert.equal(d.me.bag.length, data.tuning?.['bag.slots']?.value ?? 24);
  assert.equal(d.me.purse, data.tuning?.['econ.startCoins']?.value ?? 500);
  for (const e of w.events()) assert.equal(validate('down', e).ok, true, e.kind);
  assert.deepEqual(w.events(), []);                                   // cleared after reading
  const r = w.apply('p1', { type: 'use', tile: [0, 0], verb: 'till' });
  assert.equal(typeof r.ok, 'boolean'); assert.ok(Array.isArray(r.events));
  if (!r.ok) assert.equal(typeof r.why, 'string');
});

test('world stub: the clock runs at the tuned speed and the day ends on the calendar', () => {
  const w = createFarmWorld({ seed: 3, data });
  w.join('p1');
  const perHour = data.tuning?.['cal.realSecondsPerGameHour']?.value ?? 48;
  for (let i = 0; i < 30; i++) w.step(perHour / 30, []);
  assert.equal(w.snapshot('p1').clock.minute, DAY_START + 60);
  const { summaries } = w.endDay();
  assert.ok(summaries.p1);
  assert.equal(validate('down', { type: 'day', summary: summaries.p1 }).ok, true);
  const c = w.snapshot('p1').clock;
  assert.deepEqual([c.season, c.day, c.weekday, c.minute], ['spring', 2, 'tue', DAY_START]);
  assert.equal(weekdayOf(1), 'mon'); assert.equal(weekdayOf(8), 'mon'); assert.equal(weekdayOf(28), 'sun');
});

test('world stub: export → resume gives the same world', () => {
  const w = createFarmWorld({ seed: 5, data, now: 10 });
  w.join('p1', { name: 'Robin' });
  w.step(10, []); w.endDay();
  const save = w.export();
  assert.equal(save.v, 1);
  const again = createFarmWorld({ save, data, now: 10 });
  assert.deepEqual(again.export(), save);
  assert.deepEqual(JSON.parse(JSON.stringify(save)), save);           // JSON-safe
  assert.deepEqual(again.snapshot('p1'), w.snapshot('p1'));
});
