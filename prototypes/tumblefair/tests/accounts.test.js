// games.radgh.com accounts in Tumblefair (2026-10-23): ticket redeem against a pretend rgs-api, the profile move / keep
// rules, signing in and out on one socket, and the admin feed's lock (server/rgs.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHub } from '../js/sim/hub.js';
import { createProfiles } from '../js/sim/profiles.js';
import { PROTOCOL } from '../js/shared/protocol.js';
import { createRedeemer, createAdminFeed, summarizeRatings } from '../server/rgs.mjs';
import { DATA } from './helpers.js';

const cleanLook = (look, old) => ({ ok: true, look: { ...old, ...look } });
const mkProfiles = () => { let n = 0; return createProfiles({ cosmetics: DATA.cosmetics, cleanLook, randomToken: () => 'guest' + (++n) }); };
const tick = () => new Promise(r => setTimeout(r, 5));

/** A pretend rgs-api: tickets in `tickets` work once. */
function fakeApi(tickets) {
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', c => { b += c; }); req.on('end', () => {
      if (req.url !== '/api/auth/redeem' || req.method !== 'POST') { res.writeHead(404); res.end(); return; }
      const { ticket } = JSON.parse(b || '{}'), hit = tickets.get(ticket);
      if (!hit) { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { code: 'bad_ticket' } })); return; }
      tickets.delete(ticket);
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(hit));
    });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, api: `http://127.0.0.1:${srv.address().port}/api` })));
}

test('redeem: a good ticket gives the user once; a reused, wrong-game or junk ticket gives null; a dead API gives null', async () => {
  const tickets = new Map([['t1', { user: { id: 'u-1', username: 'rad' }, game: 'tumblefair' }], ['t2', { user: { id: 'u-2' }, game: 'knockabout' }], ['t3', { user: { id: '../../x' }, game: 'tumblefair' }]]);
  const { srv, api } = await fakeApi(tickets);
  const logs = [];
  try {
    const redeem = createRedeemer({ game: 'tumblefair', api, log: (w) => logs.push(w) });
    assert.deepEqual(await redeem('t1'), { id: 'u-1', username: 'rad' });
    assert.equal(await redeem('t1'), null, 'a ticket works once');
    assert.equal(await redeem('t2'), null, 'a ticket made for another game is refused');
    assert.equal(await redeem('t3'), null, 'an odd user id is refused');
    assert.equal(await redeem(''), null);
    assert.equal(await redeem({ id: 'u-1' }), null, 'only a string ticket');
  } finally { srv.close(); }
  const down = createRedeemer({ game: 'tumblefair', api: 'http://127.0.0.1:1/api', log: (w) => logs.push(w), timeoutMs: 800 });
  assert.equal(await down('t1'), null);
  assert.ok(logs.includes('rgs.redeem.down'), 'the API being down is logged');
});

test('profiles: first sign-in moves the guest profile to the account; a second device keeps the account one', () => {
  const P = mkProfiles();
  const g = P.create(); g.coins = 40; g.owned.push('x'); g.name = 'Rad';
  const r1 = P.signIn('u-1', g.token);
  assert.equal(r1.note, 'moved'); assert.equal(r1.profile.token, 'acct:u-1'); assert.equal(r1.profile.coins, 40);
  assert.equal(P.guest(g.token), null, 'moved, not copied');
  assert.equal(P.guest('acct:u-1'), null, 'a browser can never name an account key');
  const g2 = P.create(); g2.coins = 5;
  const r2 = P.signIn('u-1', g2.token);
  assert.equal(r2.note, 'kept'); assert.equal(r2.profile.coins, 40);
  assert.equal(P.guest(g2.token).coins, 5, 'the other device keeps its guest profile');
  const fresh = P.create();
  assert.equal(P.signIn('u-1', fresh.token).note, null, 'nothing worth mentioning on a blank guest');
  const r3 = P.signIn('u-9', null);
  assert.equal(r3.note, 'new'); assert.equal(r3.profile.token, 'acct:u-9');
});

function socket(hub) {
  const got = [];
  const h = hub.accept({ ip: '10.0.0.1', send: s => got.push(JSON.parse(s)) });
  return { got, send: m => h.message(JSON.stringify(m)), last: t => [...got].reverse().find(m => m.t === t), close: () => h.close() };
}

test('hub: hello with a ticket plays on the account; account {} signs out to a guest; a failed redeem stays a guest', async () => {
  const P = mkProfiles();
  const users = { good: { id: 'u-1', username: 'rad', name: 'Radley' } };
  const hub = createHub({ data: DATA, profiles: P, redeem: async t => { await tick(); return users[t] || null; } });

  const a = socket(hub);
  a.send({ t: 'hello', v: PROTOCOL });
  const guestTok = a.last('welcome').token;
  a.send({ t: 'profile', name: 'Pip' });
  a.send({ t: 'account', ticket: 'good' });
  a.send({ t: 'profile', name: 'Rad' });          // waits in the queue until the ticket is redeemed
  await tick(); await tick();
  const acct = a.last('acct');
  assert.equal(acct.account.username, 'rad'); assert.equal(acct.note, 'moved'); assert.equal(acct.token, undefined, 'no guest token: it became the account');
  assert.equal(a.last('me').name, 'Rad');
  assert.equal(P.get('acct:u-1').name, 'Rad');
  assert.equal(P.guest(guestTok), null);

  a.send({ t: 'account' });                         // sign out
  await tick();
  const out = a.last('acct');
  assert.equal(out.account, null); assert.ok(out.token && out.token !== guestTok, 'a fresh guest for this device');
  assert.notEqual(a.last('me').name, 'Rad');

  // another device: its guest is left alone, the account's profile is used
  const b = socket(hub);
  b.send({ t: 'hello', v: PROTOCOL });
  b.send({ t: 'profile', name: 'Bob' });
  const bTok = b.last('welcome').token;
  b.close();
  const c = socket(hub);
  c.send({ t: 'hello', v: PROTOCOL, token: bTok, ticket: 'good' });
  await tick(); await tick();
  const w = c.last('welcome');
  assert.equal(w.name, 'Rad'); assert.equal(w.note, 'kept'); assert.equal(w.token, bTok, 'the guest token stays on the device');
  assert.equal(P.guest(bTok).name, 'Bob');

  // a bad ticket / API down: carry on as the guest
  const d = socket(hub);
  d.send({ t: 'hello', v: PROTOCOL, token: bTok, ticket: 'nope' });
  await tick(); await tick();
  assert.equal(d.last('welcome').account, null); assert.equal(d.last('welcome').note, 'failed'); assert.equal(d.last('welcome').name, 'Bob');

  // the browser cannot name an account
  const e = socket(hub);
  e.send({ t: 'hello', v: PROTOCOL, token: 'acct:u-1' });
  assert.notEqual(e.last('welcome').name, 'Rad');
  assert.notEqual(e.last('welcome').token, 'acct:u-1');
});

test('hub: signing in while in a room moves the seat onto the account (rewards go there)', async () => {
  const P = mkProfiles();
  const hub = createHub({ data: DATA, profiles: P, redeem: async t => t === 'good' ? { id: 'u-7', username: 'z' } : null });
  const a = socket(hub);
  a.send({ t: 'hello', v: PROTOCOL }); a.send({ t: 'create' });
  const room = [...hub.rooms.values()][0], m = [...room.members.values()][0];
  a.send({ t: 'account', ticket: 'good' });
  await tick();
  assert.equal(m.token, 'acct:u-7');
});

// ---- the admin feed ----------------------------------------------------------------------------------------------
async function withFeed(secret, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'tf-admin-'));
  mkdirSync(join(dir, 'feedback')); mkdirSync(join(dir, 'insights'));
  for (let i = 1; i <= 3; i++) writeFileSync(join(dir, 'feedback', `${i}.json`), JSON.stringify({ id: i, at: `2026-10-2${i}T10:00:00.000Z`, kind: i === 2 ? 'idea' : 'bug', name: 'Pip', text: 'report ' + i, state: 'new', ip: '1.2.3.4', debug: { phase: 'lobby' } }));
  const at = new Date().toISOString();
  writeFileSync(join(dir, 'insights', `${at.slice(0, 7)}.jsonl`), [
    { at, kind: 'played', game: 'coinstorm' }, { at, kind: 'rate', game: 'coinstorm', v: 1, voter: 1, why: ['fun'] }, { at, kind: 'rate', game: 'coinstorm', v: -1, voter: 2 }, { at, kind: 'match' },
  ].map(x => JSON.stringify(x)).join('\n') + '\n');
  writeFileSync(join(dir, 'insights', `counts-${at.slice(0, 10)}.json`), JSON.stringify({ day: at.slice(0, 10), visitors: 3, events: { page_view: 5 }, props: {} }));
  const feed = createAdminFeed({ game: 'tumblefair', build: 'b1', dataDir: dir, secret, online: () => ({ rooms: 2, players: 5, sockets: 9 }), names: { coinstorm: 'Coinstorm' } });
  const srv = http.createServer((req, res) => { if (!feed.handle(req, res, req.url.split('?')[0])) { res.writeHead(418); res.end(); } });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try { await fn(base, dir); } finally { srv.close(); rmSync(dir, { recursive: true, force: true }); }
}

test('admin feed: off without a secret (404), 403 on a wrong one, JSON with the right one', async () => {
  await withFeed('', async base => {
    assert.equal((await fetch(base + '/internal/admin/feed', { headers: { 'x-rgs-admin': '' } })).status, 404);
    assert.equal((await fetch(base + '/internal/admin/action', { method: 'POST' })).status, 404);
  });
  await withFeed('s3cret', async base => {
    assert.equal((await fetch(base + '/internal/admin/feed')).status, 403);
    assert.equal((await fetch(base + '/internal/admin/feed', { headers: { 'x-rgs-admin': 's3cre' } })).status, 403);
    const r = await fetch(base + '/internal/admin/feed', { headers: { 'x-rgs-admin': 's3cret' } });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.game, 'tumblefair'); assert.equal(j.build, 'b1'); assert.ok(j.uptime_s >= 0);
    assert.deepEqual(j.online, { rooms: 2, players: 5 });
    assert.deepEqual(j.reports.map(x => x.id), [3, 2, 1], 'newest first');
    assert.equal(j.reports[0].page, 'lobby'); assert.equal(j.reports[0].who, 'Pip'); assert.equal(j.reports[0].ip, undefined, 'no addresses in the feed');
    const cs = j.ratings.find(x => x.id === 'coinstorm');
    assert.equal(cs.name, 'Coinstorm'); assert.equal(cs.up, 1); assert.equal(cs.down, 1); assert.equal(cs.plays, 1); assert.deepEqual(cs.reasons, { '+fun': 1 });
    assert.equal(j.insights.matches, 1);
    assert.equal(j.counts.totals.visitors, 3); assert.equal(j.counts.totals.events.page_view, 5);
  });
});

test('admin action marks reports like feedback-report.mjs --mark', async () => {
  await withFeed('s3cret', async (base, dir) => {
    const post = body => fetch(base + '/internal/admin/action', { method: 'POST', headers: { 'x-rgs-admin': 's3cret', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const r = await post({ action: 'report', ids: [1, 3, 99], state: 'done', note: 'fixed in round 10' });
    assert.deepEqual(await r.json(), { ok: true, changed: 2 });
    const one = JSON.parse(readFileSync(join(dir, 'feedback', '1.json'), 'utf8'));
    assert.equal(one.state, 'done'); assert.equal(one.note, 'fixed in round 10'); assert.ok(one.markedAt);
    assert.equal(JSON.parse(readFileSync(join(dir, 'feedback', '2.json'), 'utf8')).state, 'new');
    assert.equal((await post({ action: 'report', ids: [1], state: 'gone' })).status, 400);
    assert.equal((await post({ action: 'nuke' })).status, 400);
    assert.equal((await fetch(base + '/internal/admin/action', { method: 'POST', headers: { 'x-rgs-admin': 'nope' }, body: '{}' })).status, 403);
  });
});

test('summarizeRatings: a change of mind replaces the earlier rating', () => {
  const rows = summarizeRatings([{ kind: 'rate', arena: 'a', v: 1, voter: 'd1' }, { kind: 'rate', arena: 'a', v: -1, voter: 'd1' }, { kind: 'vote', offered: [{ arena: 'a', votes: 2 }], pick: 'a' }], { key: 'arena' });
  assert.equal(rows[0].up, 0); assert.equal(rows[0].down, 1); assert.equal(rows[0].offered, 1); assert.equal(rows[0].picked, 1);
});
