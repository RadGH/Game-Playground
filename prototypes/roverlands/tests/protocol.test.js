// The wire checks (js/net/protocol.js): every client message type in its good shape passes; junk, extra fields, wrong
// types, absurd numbers and oversized lists are refused; rate limits; codes, names, looks and rating reasons cleaned.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, parseFrame, createBuckets, cleanCode, newCode, cleanName, cleanLook, cleanReasons, isMe, isEnt, CLIENT_MSGS, MAX_FRAME, CODE_ALPHABET, RATE_REASONS } from '../js/net/protocol.js';

const ENT = { id: 3, p: [1, 2, 3], q: [0, 0, 0, 1], v: [0, 1, 0], w: [0, 0, 0], x: [0.1, 2, 3] };
const GOOD = {
  hello: { v: 1, token: 'a'.repeat(24), device: 'd'.repeat(24) }, create: { mode: 'flag', public: true, seed: 7, flagId: 'f1', start: true, name: 'Ann', look: { race: 'elf' } },
  join: { code: 'ABCD', spectate: true }, leave: {}, me: { name: 'Bo' }, opt: { key: 'public', value: true }, start: {}, kick: { pid: 2 }, votekick: { pid: 2, on: false },
  pos: { me: { p: [1, 2, 3], yaw: 1.2, a: 3, on: 4, rel: [0, 1, 0], ryaw: 0.3, seat: [4, 0], rag: 1 }, ents: [ENT] },
  seat: { id: 1, seat: 0 }, unseat: { thrown: 1 }, spawn: { kind: 'trail_jeep', p: [0, 1, 0], yaw: 0 }, own: { id: 1 }, give: { id: 1, to: 2 },
  bump: { id: 1, j: [100, 0, 0], at: [1, 1, 1] }, break: { obj: 99, dir: [1, 0, 0], speed: 12 }, flag: { act: 'take', p: [0, 0, 0] },
  fire: { id: 1, p: [0, 0, 0], d: [0, 0, 1], kind: 'turret_light' }, horn: { id: 1 }, act: { id: 1, what: 'siren', on: true }, cut: { cells: [1, 2, 3] }, crash: { id: 1, v: [12, -3, 0] }, pin: { p: [10, -20] }, rate: { what: 'trail_jeep', up: true, reasons: ['grippy'], note: 'nice' },
  reset: {}, ping: { c: 123 },
  buy: { item: 'top:hoodie' }, go: { place: 'sky', at: [0, 900, 0] }, summon: { vehicle: 'dirtbike', p: [3, 1, 3], yaw: 0.5 },
  upgrade: { id: 'farm_wide_drill' }, stats: { metres: 140.5 }, space: { step: 'launch', id: 4 },
  job: { id: 'farming', step: 'cut', veh: 3, cells: [10, 11, 12], to: 6 },
};

test('every message type has a good example that passes', () => {
  assert.deepEqual(Object.keys(GOOD).sort(), Object.keys(CLIENT_MSGS).sort());
  for (const [t, m] of Object.entries(GOOD)) assert.equal(validate({ t, ...m }), null, t);
  assert.equal(validate({ t: 'pin', p: null }), null, 'a null pin clears it');
});

test('junk is refused', () => {
  assert.equal(validate(null), 'shape');
  assert.equal(validate([]), 'shape');
  assert.equal(validate({ t: 'nope' }), 'type');
  assert.equal(validate({ t: 'toString' }), 'type');
  assert.equal(validate({ t: 'seat', id: 1, seat: 0, extra: 1 }), 'extra:extra');
  assert.equal(validate({ t: 'seat', id: '1', seat: 0 }), 'field:id');
  assert.equal(validate({ t: 'seat', id: -1, seat: 0 }), 'field:id');
  assert.equal(validate({ t: 'bump', id: 1, j: [1, 2], at: [0, 0, 0] }), 'field:j');
  assert.equal(validate({ t: 'bump', id: 1, j: [1, 2, NaN], at: [0, 0, 0] }), 'field:j');
  assert.equal(validate({ t: 'spawn', kind: 'x', p: [1e9, 0, 0], yaw: 0 }), 'field:p', 'outside the world');
  assert.equal(validate({ t: 'pos', me: { p: [0, 0, 0] } }), 'field:me', 'no yaw');
  assert.equal(validate({ t: 'pos', me: { p: [0, 0, 0], yaw: 0, hack: 1 } }), 'field:me');
  assert.equal(validate({ t: 'pos', me: { p: [0, 0, 0], yaw: 0 }, ents: Array(25).fill(ENT) }), 'field:ents', 'too many bodies');
  assert.equal(validate({ t: 'pos', me: { p: [0, 0, 0], yaw: 0 }, ents: [{ ...ENT, x: Array(33).fill(0) }] }), 'field:ents');
  assert.equal(validate({ t: 'pos', me: { p: [0, 0, 0], yaw: 0 }, ents: [{ ...ENT, q: [0, 0, 0, 2] }] }), 'field:ents');
  assert.equal(validate({ t: 'rate', what: 'x', up: 1 }), 'field:up');
  assert.equal(validate({ t: 'rate', what: 'x', up: true, note: 'x'.repeat(401) }), 'field:note');
  assert.equal(parseFrame('{').bad, 'json');
  assert.equal(parseFrame('x'.repeat(MAX_FRAME + 1)).bad, 'size');
  assert.equal(parseFrame(new Uint8Array(3)).bad, 'binary');
  assert.deepEqual(parseFrame('{"t":"horn","id":2}').msg, { t: 'horn', id: 2 });
  assert.ok(isMe(GOOD.pos.me)); assert.ok(isEnt(ENT)); assert.ok(!isEnt({ ...ENT, id: 1.5 }));
});

test('rate limits: a burst, then the message type is refused until time passes', () => {
  let t = 0; const b = createBuckets(() => t);
  const burst = CLIENT_MSGS.horn.burst;
  for (let i = 0; i < burst; i++) assert.ok(b.take('horn'));
  assert.ok(!b.take('horn'));
  assert.ok(b.take('seat'), 'each type has its own bucket');
  t += 1000 / CLIENT_MSGS.horn.rate; assert.ok(b.take('horn'));
  assert.ok(!b.take('unknown'));
  // pos: 20 a second is fine for a long time
  let ok = 0; for (let i = 0; i < 200; i++) { t += 50; if (b.take('pos')) ok++; }
  assert.equal(ok, 200);
});

test('codes, names, looks and reasons are cleaned', () => {
  assert.equal(cleanCode('abcd'), 'ABCD');
  assert.equal(cleanCode('ab1cd'), 'ABCD');
  assert.equal(cleanCode('ABIO'), null, 'no I or O');
  assert.equal(cleanCode('ABC'), null);
  let i = 0; const c = newCode(() => (i++ * 0.13) % 1); assert.equal(c.length, 4); assert.ok([...c].every(ch => CODE_ALPHABET.includes(ch)));
  assert.equal(cleanName('  <b>Ann</b>   the\nGreat  '), 'bAnn/b theGrea');
  assert.equal(cleanName('   '), null);
  assert.deepEqual(cleanLook({ race: 'elf', __proto__: { x: 1 }, n: Infinity, deep: { a: { b: { c: { d: { e: { f: 1 } } } } } } }), { race: 'human', deep: { a: { b: { c: { d: {} } } } } });
  assert.equal(cleanLook({ race: 'dwarf', seed: 3 }).race, 'human', 'Roverlands is humans only: any race comes in as a human');
  assert.equal(cleanLook({ big: 'x'.repeat(60), list: Array(24).fill('y'.repeat(60)), more: Array(24).fill('z'.repeat(60)), m2: Array(24).fill('w'.repeat(60)) }), null, 'over 4 KB');
  assert.deepEqual(cleanReasons(true, ['grippy', 'grippy', 'floaty', 'fast']), ['grippy', 'fast']);
  assert.deepEqual(cleanReasons(false, 'floaty,buggy,nope'), ['floaty', 'buggy']);
  assert.ok(RATE_REASONS.up.length >= 5 && RATE_REASONS.down.length >= 7);
});
