// The protocol (PLAN §6.3, §9 "net"): anything not listed is dropped — unknown types, bad fields, oversize messages and
// floods — and the UI's mock snapshot is made only of valid messages.
//   node --test "prototypes/larkfield/tests/**/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UP, DOWN, RATES, MAX_BYTES, validate, parse, accept, createLimiter, encode } from '../../js/net/protocol.js';

const mock = JSON.parse(readFileSync(new URL('../fixtures/mock-state.json', import.meta.url), 'utf8'));

// one valid example of every UP message
const UP_OK = {
  hello: { type: 'hello', token: 'dev-abc', name: 'Robin' },
  farm: { type: 'farm', code: 'KPRT' },
  host: { type: 'host', farm: { v: 1, id: 'farm_x' } },
  watch: { type: 'watch', code: 'KPRT' },
  in: { type: 'in', seq: 12, mx: 0.6, mz: -0.5, act: false, held: true },
  use: { type: 'use', seq: 13, tile: [20, 14], verb: 'plant', item: 'radish_seed' },
  ui: { type: 'ui', op: 'buy', shop: 'feed_seed', lines: [{ item: 'radish_seed', n: 20 }], quote: 'q-buy-1' },
  drive: { type: 'drive', op: 'enter', vehicle: 'v1', seat: 0 },
  say: { type: 'say', text: 'Meet at the pond?' },
  ping: { type: 'ping', at: 1234.5 },
};

test('every UP message type has a valid example that passes', () => {
  assert.deepEqual(Object.keys(UP_OK).sort(), Object.keys(UP).sort());
  for (const [type, m] of Object.entries(UP_OK)) assert.equal(validate('up', m).ok, true, type);
});

test('unknown message types are dropped, both ways', () => {
  for (const m of [{ type: 'teleport', to: [0, 0] }, { type: 'welcome' }, { nope: 1 }, null, 'in', [], { type: '__proto__' }, { type: 'toString' }]) {
    assert.equal(validate('up', m).ok, false, JSON.stringify(m));
  }
  assert.equal(validate('down', { type: 'in', seq: 1, mx: 0, mz: 0, act: false, held: false }).ok, false);   // an UP type sent down
  assert.equal(validate('sideways', UP_OK.in).ok, false);
});

test('bad fields are dropped; unknown fields are stripped', () => {
  assert.equal(validate('up', { ...UP_OK.in, mx: 2 }).ok, false);                  // stick out of range
  assert.equal(validate('up', { ...UP_OK.in, mx: 0.9, mz: 0.9 }).ok, false);       // outside the stick's circle
  assert.equal(validate('up', { ...UP_OK.in, seq: 1.5 }).ok, false);
  assert.equal(validate('up', { ...UP_OK.in, act: 'yes' }).ok, false);
  assert.equal(validate('up', { type: 'in', seq: 1, mx: 0, mz: 0, act: false }).ok, false);   // a missing field
  assert.equal(validate('up', { ...UP_OK.use, verb: 'explode' }).ok, false);
  assert.equal(validate('up', { ...UP_OK.use, person: 'agnes' }).ok, false);       // two targets
  assert.equal(validate('up', { type: 'use', verb: 'till' }).ok, false);           // no target
  assert.equal(validate('up', { ...UP_OK.use, item: 'Radish Seeds!' }).ok, false); // not an id
  assert.equal(validate('up', { ...UP_OK.ui, op: 'give_me_coins' }).ok, false);
  assert.equal(validate('up', { ...UP_OK.ui, lines: [{ item: 'radish_seed', n: 'lots' }] }).ok, false);
  assert.equal(validate('up', { ...UP_OK.say, text: 'x'.repeat(201) }).ok, false);
  assert.equal(validate('up', { ...UP_OK.hello, name: 'x'.repeat(25) }).ok, false);
  const r = validate('up', { ...UP_OK.in, coins: 999999, admin: true });
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.msg).sort(), ['act', 'held', 'mx', 'mz', 'seq', 'type']);
});

test('oversize messages are dropped before parsing', () => {
  const big = encode({ type: 'say', text: 'hi', pad: 'x'.repeat(MAX_BYTES.up) });
  assert.equal(parse(big).ok, false);
  assert.equal(parse(big).why, 'message too big');
  assert.equal(parse({ type: 'say', text: 'hi', pad: 'x'.repeat(MAX_BYTES.up) }).ok, false);   // postMessage objects too
  assert.equal(parse(encode(UP_OK.say)).ok, true);
  // a farm upload may be big, but not unlimited
  assert.equal(parse(encode({ type: 'host', farm: { blob: 'x'.repeat(100_000) } })).ok, true);
  assert.equal(parse(encode({ type: 'host', farm: { blob: 'x'.repeat(MAX_BYTES.host) } })).ok, false);
  assert.equal(parse('{not json').ok, false);
});

test('floods are dropped by rate buckets (in 30/s, act 12/s, ui 8/s, chat 2/s)', () => {
  const lim = createLimiter();
  const count = (type, n, overMs) => { let ok = 0; for (let i = 0; i < n; i++) if (lim.allow(type, 1000 + (overMs * i) / n)) ok++; return ok; };
  const inOk = count('in', 300, 1000);
  assert.ok(inOk >= 30 && inOk <= 61, `in: ${inOk}`);              // a burst of 30 + 30 a second
  const lim2 = createLimiter();
  let said = 0; for (let i = 0; i < 50; i++) if (lim2.allow('say', 5000)) said++;
  assert.equal(said, RATES.chat);                                    // 50 at once → 2 pass
  let acts = 0; for (let i = 0; i < 50; i++) if (lim2.allow(i % 2 ? 'use' : 'drive', 5000)) acts++;
  assert.equal(acts, RATES.act);                                     // use and drive share the act bucket
  let uis = 0; for (let i = 0; i < 50; i++) if (lim2.allow('ui', 5000)) uis++;
  assert.equal(uis, RATES.ui);
  assert.equal(lim2.allow('say', 5000), false);
  assert.equal(lim2.allow('say', 5600), true);                       // refills with time
  assert.equal(lim2.allow('teleport', 9999), false);                 // no bucket → dropped
  // a steady 30 Hz stream of `in` is never dropped
  const lim3 = createLimiter(); let steady = 0;
  for (let i = 0; i < 300; i++) if (lim3.allow('in', i * (1000 / 30))) steady++;
  assert.equal(steady, 300);
});

test('accept = parse + rate check', () => {
  const lim = createLimiter();
  const raw = encode(UP_OK.say);
  assert.equal(accept(raw, lim, 0).ok, true);
  assert.equal(accept(raw, lim, 0).ok, true);
  const third = accept(raw, lim, 0);
  assert.equal(third.ok, false); assert.equal(third.why, 'too many messages');
});

test('the mock snapshot validates against the protocol and covers every screen\'s needs', () => {
  const types = mock.messages.map(m => m.type);
  for (const m of mock.messages) { const r = validate('down', m); assert.equal(r.ok, true, `${m.type}: ${JSON.stringify(r)}`); }
  for (const need of ['welcome', 's', 'tiles', 'ui', 'day', 'room']) assert.ok(types.includes(need), need);
  const s = mock.messages.find(m => m.type === 's');
  assert.equal(s.full, true);
  assert.equal(s.d.me.bag.length, 24);
  assert.ok(s.d.people.length >= 2);
  const w = mock.messages.find(m => m.type === 'welcome');
  assert.equal(w.weather.outlook.length, 3);
  const shop = mock.messages.find(m => m.type === 'ui' && m.op === 'shop');
  assert.ok(shop.view.rows.some(r => !r.ok && r.why), 'a greyed row carries its reason');
  assert.ok(mock.messages.find(m => m.type === 'ui' && m.op === 'quote'));
  // every tile run is consistent
  const t = mock.messages.find(m => m.type === 'tiles');
  for (const r of t.patch) for (const k of ['g', 'w', 'c', 's', 'r', 'd', 'p']) assert.equal(r[k].length, r.n, k);
  // every item id in the mock is a real item
  const items = JSON.parse(readFileSync(new URL('../../data/items.json', import.meta.url), 'utf8'));
  const ids = new Set();
  JSON.stringify(mock.messages, (k, v) => { if (k === 'item' && typeof v === 'string') ids.add(v); return v; });
  for (const id of ids) assert.ok(items[id], `item ${id} in data/items.json`);
  // and every DOWN type is described
  for (const type of types) assert.ok(DOWN[type]);
});

test('backpack + journal ops pass the validator (helper C round 1)', async () => {
  const { validate } = await import('../../js/net/protocol.js');
  for (const m of [{ type: 'ui', op: 'tidy' }, { type: 'ui', op: 'move', id: '3', value: 'chest' }, { type: 'ui', op: 'eat', item: 'egg', q: 0, id: '2' },
    { type: 'ui', op: 'drop', item: 'stone', q: 0, n: 2, id: '5' }, { type: 'ui', op: 'track', id: 'req:1' }]) {
    const r = validate('up', m);
    assert.equal(r.ok, true, `${m.op}: ${JSON.stringify(r)}`);
  }
});

// round 2 (B8–B14): the messages the new systems use are all in the protocol already — tree / stump / woodpile / stove /
// water / forage / animal / building / silo / kitchen / campfire things, the perk / cook / order / sell_animal / rename
// ops, bait / raise / lightning settings, and the round-2 views and events
test('round-2 systems speak the protocol (use things, ui ops, views, events)', () => {
  const up = [
    { type: 'use', thing: 'tree:t-2617_881', verb: 'chop' }, { type: 'use', thing: 'stump:t-2617_881', verb: 'clear' },
    { type: 'use', thing: 'woodpile', verb: 'split', item: 'log_oak' }, { type: 'use', thing: 'woodpile', verb: 'collect' },
    { type: 'use', thing: 'stove', verb: 'open' }, { type: 'use', thing: 'stove', verb: 'auto' }, { type: 'use', thing: 'campfire', verb: 'auto' },
    { type: 'use', thing: 'water', verb: 'cast' }, { type: 'use', thing: 'forage:meadow_12', verb: 'forage' },
    { type: 'use', thing: 'animal:chicken_1', verb: 'pet' }, { type: 'use', thing: 'animal:cow_3', verb: 'milk' }, { type: 'use', thing: 'animal:sheep_4', verb: 'shear' },
    { type: 'use', thing: 'building:coop_1', verb: 'feed' }, { type: 'use', thing: 'building:coop_1', verb: 'refill' }, { type: 'use', thing: 'silo', verb: 'load' },
    { type: 'ui', op: 'perk', skill: 'farming', perk: 'market_eye' }, { type: 'ui', op: 'perk', skill: 'farming', perk: 'quick_hands', value: 'change' },
    { type: 'ui', op: 'cook', recipe: 'pancakes' }, { type: 'ui', op: 'order', id: 'ord_9_0_radish' }, { type: 'ui', op: 'sell_animal', id: 'cow_3' },
    { type: 'ui', op: 'rename', id: 'cow_3', name: 'Clover' }, { type: 'ui', op: 'settings', id: 'bait', value: 'worms' },
    { type: 'ui', op: 'settings', id: 'raise', value: { building: 'barn_1', on: true } }, { type: 'ui', op: 'settings', value: { lightning: false } },
    { type: 'ui', op: 'eat', item: 'veg_soup', q: 1 }, { type: 'ui', op: 'buy', shop: 'yard', item: 'build_coop', n: 1 },
  ];
  for (const m of up) assert.equal(validate('up', m).ok, true, JSON.stringify(m));
  const down = [
    { type: 'ui', op: 'cook', id: 'stove', view: { kitchen: 'stove', slots: 3, rows: [] } }, { type: 'ui', op: 'perk', id: 'farming', view: { offers: [] } },
    { type: 'ev', kind: 'strike', key: 'strike:40:900', data: { at: [1, 2], kind: 'fruit_tree' } }, { type: 'ev', kind: 'perk_ready', key: 'perk:farming', data: { skill: 'farming', levels: [3] } },
  ];
  for (const m of down) assert.equal(validate('down', m).ok, true, JSON.stringify(m));
});
