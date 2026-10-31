// M8: the hub in memory: limits and accounts, with no sockets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, utimesSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHub } from '../server/hub.mjs';
import { createStore } from '../server/store.mjs';
import { DATA_FILES } from '../js/sim/data.js';
import { fakeTown } from '../js/sim/fake-town.js';
import { LIMITS } from '../js/sim/protocol.js';

const data = Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))]));
const town = fakeTown();
const person = (hub, ip = '1.1.1.1') => { const c = { in: [], closed: false, send: d => c.in.push(JSON.parse(d)), last: t => c.in.filter(m => m.type === t).at(-1) }; c.h = hub.accept({ ip, send: c.send, close: () => { c.closed = true; } }); c.say = (m, now = 1000) => c.h.message(JSON.stringify(m), now); return c; };
const token = n => `token-number-${String(n).padStart(8, '0')}`;
const enter = (hub, n, first, opts = {}) => { const c = person(hub, opts.ip); c.say({ type: 'hello', v: 1, token: token(n), name: `P${n}`, ...opts.hello }); c.say(first); return c; };

test('a room holds eight; the ninth is told it is full and nobody else notices', () => {
  const hub = createHub({ data, town }), a = enter(hub, 0, { type: 'host', seed: 2 }), code = a.last('ready').code;
  const rest = Array.from({ length: LIMITS.players - 1 }, (_, i) => enter(hub, i + 1, { type: 'join', code }, { ip: `2.2.2.${i}` }));
  assert.ok(rest.every(c => c.last('ready')));
  const ninth = enter(hub, 99, { type: 'join', code }, { ip: '3.3.3.3' });
  assert.equal(ninth.last('refused').why, 'full');
  assert.equal(hub.rooms.get(code).room.clients, 8);
});

test('rooms run out politely, and one address cannot open them all', () => {
  const hub = createHub({ data, town, options: { maxRooms: 2, roomsPerIpHour: 3 } });
  enter(hub, 1, { type: 'host' }); enter(hub, 2, { type: 'host' });
  assert.equal(enter(hub, 3, { type: 'host' }).last('refused').why, 'busy');
  const h2 = createHub({ data, town, options: { maxRooms: 20, roomsPerIpHour: 2 } });
  enter(h2, 1, { type: 'host' }); enter(h2, 2, { type: 'host' });
  assert.equal(enter(h2, 3, { type: 'host' }).last('refused').why, 'slow down');
  assert.equal(enter(h2, 4, { type: 'host' }, { ip: '9.9.9.9' }).last('ready') !== undefined, true);
});

test('one address cannot fill the sockets', () => {
  const hub = createHub({ data, town, options: { socketsPerIp: 3 } }), list = Array.from({ length: 5 }, () => person(hub));
  assert.equal(list[2].closed, false); assert.equal(list[3].closed, true); assert.equal(list[3].last('refused').why, 'busy');
  list[0].h.closed(100);
  assert.equal(person(hub).closed, false, 'a free slot is free again');
});

test('accounts are optional. A sign-in that checks out is the same seat on any device; a bad ticket is a guest, not a refusal', async () => {
  const redeem = async t => (t === 'good' ? { id: 'u42', name: 'Radley' } : null), hub = createHub({ data, town, redeem });
  const a = enter(hub, 1, { type: 'host' }, { hello: { ticket: 'good' } });
  await new Promise(r => setTimeout(r, 5));
  const r = a.last('ready'), code = r.code;
  assert.ok(r, 'waited for the ticket');
  assert.equal(hub.rooms.get(code).room.seats.get(r.you).token, 'acct:u42');
  const phone = enter(hub, 2, { type: 'join', code }, { ip: '4.4.4.4', hello: { ticket: 'good' } });
  await new Promise(r2 => setTimeout(r2, 5));
  assert.equal(phone.last('ready').you, r.you, 'the same seat, from another device with another token');
  assert.equal(a.last('closed').why, 'elsewhere');
  const guest = enter(hub, 3, { type: 'join', code }, { ip: '5.5.5.5', hello: { ticket: 'forged' } });
  await new Promise(r2 => setTimeout(r2, 5));
  assert.notEqual(guest.last('ready').you, r.you);
  const raw = person(hub); raw.say({ type: 'hello', v: 1, token: 'acct:u42' });
  assert.equal(raw.last('refused').why, 'bad hello', 'a client cannot say it is an account');
});

test('a room with nobody in it sleeps to disk; a room nobody has opened for a month goes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'odd-store-')), store = createStore(dir), hub = createHub({ data, town, store, options: { sleepEmptyMs: 100 }, roomOptions: { grace: 50 } });
  const a = enter(hub, 1, { type: 'host' }), code = a.last('ready').code;
  a.h.closed(1100);
  hub.pump(1200); hub.pump(1400);
  assert.equal(hub.rooms.has(code), false);
  await new Promise(r => setTimeout(r, 200));
  assert.equal(store.has(code), true);
  const old = Date.now() / 1000 - 40 * 86400;
  for (const f of readdirSync(dir)) utimesSync(join(dir, f), old, old);
  assert.equal(store.prune({ days: 30 }), 1);
  assert.equal(store.has(code), false);
});

test('a room that keeps failing is closed, and the others run on', () => {
  const logs = [], hub = createHub({ data, town, log: (w, d) => logs.push(w) }), a = enter(hub, 1, { type: 'host' }), b = enter(hub, 2, { type: 'host' }, { ip: '6.6.6.6' }), ra = hub.rooms.get(a.last('ready').code);
  ra.room.pump = () => { throw new Error('broken'); };
  for (let i = 0; i < 6; i++) hub.pump(2000 + i * 50);
  assert.equal(hub.rooms.has(a.last('ready').code), false);
  assert.equal(a.last('closed').why, 'broken');
  assert.ok(hub.rooms.has(b.last('ready').code));
  assert.ok(logs.includes('room.pump.fail'));
});
