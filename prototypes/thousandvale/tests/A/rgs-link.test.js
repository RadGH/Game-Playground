// The games.radgh.com account link (2026-10-23, server/rgs-link.mjs): a username that is not a Thousandvale account
// but IS a games.radgh.com account signs in here with that password (a claimed account is made for it, its stored
// password a `rgs:<id>` marker, so every later check asks games.radgh.com again); its password can't be changed or
// reset here; and a name being claimed here must be free there too. rgs-api itself is faked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeClient } from './helpers.js';
import { m3Server, settle, joinAs, run } from './m3-helpers.js';
import { RGS_PASS } from '../../js/sim/accounts.js';
import { rgsLinkFromEnv } from '../../server/rgs-link.mjs';

function fakeRgs() {
  const users = { 'Wayfarer': { id: '11111111-2222-3333-4444-555555555555', pass: 'far away pass' }, 'takenthere': { id: 'x', pass: 'zzzzzzzz' } };
  const calls = [];
  return {
    calls,
    async verify(login, pass) { calls.push(['verify', login]); const k = Object.keys(users).find(n => n.toLowerCase() === String(login).toLowerCase()); return k && users[k].pass === pass ? { id: users[k].id, username: k, linkedHere: false } : null; },
    async nameFree(name) { calls.push(['free', name]); return !Object.keys(users).some(n => n.toLowerCase() === name.toLowerCase()); },
    setPass(n, p) { users[n].pass = p; },
    tickets: new Map(),
    async redeem(t) { const u = this.tickets.get(t); this.tickets.delete(t); return u || null; },
  };
}
const signIn = async (srv, clock, user, pass) => {
  const d = makeClient(srv, clock, { login: { user, pass } });
  const rs = []; d.on('accountR', m => rs.push(m));
  await settle(clock, () => d.status === 'select' || rs.length);
  return { d, rs };
};

test('a games.radgh.com account signs in to Thousandvale with its own password, checked there every time', async () => {
  const rgs = fakeRgs();
  const { srv, clock, store } = m3Server({ worldOpts: { rgs } });
  await srv.ready;
  const first = await signIn(srv, clock, 'wayfarer', 'far away pass');
  assert.equal(first.d.status, 'select', JSON.stringify(first.rs)); assert.equal(first.d.claimed, true);
  const info = await store.loginInfo('Wayfarer');
  assert.equal(info.passHash, RGS_PASS + '11111111-2222-3333-4444-555555555555', 'no copy of the password is kept here');
  const account = first.d.account; first.d.close();

  await run(clock, 2500);
  const again = await signIn(srv, clock, 'Wayfarer', 'far away pass');
  assert.equal(again.d.account, account, 'the same account the second time'); again.d.close();

  rgs.setPass('Wayfarer', 'a new password');                     // changed on games.radgh.com
  await run(clock, 2500);
  const old = await signIn(srv, clock, 'wayfarer', 'far away pass');
  assert.notEqual(old.d.status, 'select'); assert.equal(old.rs.at(-1).ok, false); old.d.close();
  await run(clock, 2500);
  const fresh = await signIn(srv, clock, 'wayfarer', 'a new password');
  assert.equal(fresh.d.status, 'select');

  // its password lives on games.radgh.com
  const rs = []; fresh.d.on('accountR', m => rs.push(m));
  fresh.d.accountOp('password', { old: 'a new password', pass: 'something else' }); await settle(clock, () => rs.length);
  assert.equal(rs[0].ok, false); assert.match(rs[0].msg, /games\.radgh\.com/);
  fresh.d.close();

  await run(clock, 2500);
  const nobody = await signIn(srv, clock, 'stranger', 'whatever1');
  assert.notEqual(nobody.d.status, 'select'); nobody.d.close();
});

test('claiming a name here needs it free on games.radgh.com too; no link = unchanged', async () => {
  const rgs = fakeRgs();
  const { srv, clock } = m3Server({ worldOpts: { rgs } });
  await srv.ready;
  const a = await joinAs(srv, clock, 'Claimer');
  const ar = []; a.on('accountR', m => ar.push(m));
  a.claim('TakenThere', 'longenough'); await settle(clock, () => ar.length);
  assert.equal(ar[0].ok, false); assert.match(ar[0].msg, /taken/);
  await run(clock, 2500);
  a.claim('freename', 'longenough'); await settle(clock, () => ar.length >= 2);
  assert.equal(ar[1].ok, true, JSON.stringify(ar[1]));
  assert.ok(rgs.calls.some(c => c[0] === 'free' && c[1] === 'freename'));
  a.close();
  assert.equal(rgsLinkFromEnv({}), null, 'off without RGS_API');
});

test('rgs-link speaks the rgs-api contract: /auth/token then logout, /auth/username', async () => {
  const seen = [];
  const fetchFn = async (url, o = {}) => {
    seen.push([o.method || 'GET', url, o.body ? JSON.parse(o.body) : null]);
    if (url.endsWith('/auth/token')) { const b = JSON.parse(o.body); return b.password === 'right one!' ? { ok: true, status: 200, json: async () => ({ session: { access_token: 'T', user: { id: 'u1', username: 'Pip', linked: { thousandvale: false } } } }) } : { ok: false, status: 400 }; }
    if (url.endsWith('/auth/logout')) return { ok: true, status: 200, json: async () => ({}) };
    if (url.includes('/auth/username')) return { ok: true, status: 200, json: async () => ({ free: url.includes('free') }) };
    return { ok: false, status: 500 };
  };
  const L = rgsLinkFromEnv({ RGS_API: 'http://127.0.0.1:8600/api/' }, { fetchFn });
  assert.deepEqual(await L.verify('pip', 'right one!'), { id: 'u1', username: 'Pip', linkedHere: false });
  assert.equal(await L.verify('pip', 'wrong'), null);
  assert.equal(await L.nameFree('freebie'), true); assert.equal(await L.nameFree('other'), false);
  assert.deepEqual(seen[0], ['POST', 'http://127.0.0.1:8600/api/auth/token', { login: 'pip', password: 'right one!' }]);
  assert.equal(seen[1][1], 'http://127.0.0.1:8600/api/auth/logout', 'the check leaves no session behind');
});

test('"Continue as": a games.radgh.com ticket signs in — a new account for an outside user, the linked one for a Thousandvale user', async () => {
  const rgs = fakeRgs();
  const { srv, clock, store } = m3Server({ worldOpts: { rgs } });
  await srv.ready;
  const tvUser = await joinAs(srv, clock, 'Homebody');
  const ar = []; tvUser.on('accountR', m => ar.push(m));
  tvUser.claim('homebody', 'longenough'); await settle(clock, () => ar.length);
  const homeAccount = tvUser.account; tvUser.close();

  const viaTicket = async (t) => {
    const d = makeClient(srv, clock, { login: { ticket: t } });
    const rs = []; d.on('accountR', m => rs.push(m));
    await settle(clock, () => d.status === 'select' || rs.length);
    return { d, rs };
  };
  rgs.tickets.set('T-outside', { id: '11111111-2222-3333-4444-555555555555', username: 'Wayfarer', linkedHere: false });
  await run(clock, 2500);
  const a = await viaTicket('T-outside');
  assert.equal(a.d.status, 'select', JSON.stringify(a.rs)); assert.equal(a.d.username, 'Wayfarer');
  assert.equal((await store.loginInfo('wayfarer')).passHash, RGS_PASS + '11111111-2222-3333-4444-555555555555'); a.d.close();

  rgs.tickets.set('T-home', { id: 'some-rgs-id', username: 'homebody', linkedHere: true });
  await run(clock, 2500);
  const b = await viaTicket('T-home');
  assert.equal(b.d.status, 'select'); assert.equal(b.d.account, homeAccount, 'the Thousandvale account itself'); b.d.close();

  await run(clock, 2500);
  const c = await viaTicket('T-home');                         // used up
  assert.notEqual(c.d.status, 'select'); assert.equal(c.rs.at(-1).ok, false); c.d.close();
  // a ticket naming an outside user whose name here belongs to someone else signs in to nothing
  rgs.tickets.set('T-clash', { id: 'other-id', username: 'homebody', linkedHere: false });
  await run(clock, 2500);
  const x = await viaTicket('T-clash');
  assert.notEqual(x.d.status, 'select'); x.d.close();
});

test('an email address in the username box asks games.radgh.com: a linked account signs in to its Thousandvale account; one with no username is told to pick one', async () => {
  const rgs = fakeRgs();
  const { srv, clock } = m3Server({ worldOpts: { rgs } });
  await srv.ready;
  const tvUser = await joinAs(srv, clock, 'Owner');
  const ar = []; tvUser.on('accountR', m => ar.push(m));
  tvUser.claim('owner_tv', 'longenough'); await settle(clock, () => ar.length);
  const home = tvUser.account; tvUser.close();
  rgs.verify = async (login, pass) => login === 'me@example.com' && pass === 'tv pass 123' ? { id: 'rid', username: 'owner_tv', linkedHere: true }
    : login === 'old@example.com' && pass === 'old pass 123' ? { id: 'rid2', username: null, linkedHere: false } : null;
  await run(clock, 2500);
  const a = await signIn(srv, clock, 'me@example.com', 'tv pass 123');
  assert.equal(a.d.status, 'select', JSON.stringify(a.rs)); assert.equal(a.d.account, home); a.d.close();
  await run(clock, 2500);
  const b = await signIn(srv, clock, 'old@example.com', 'old pass 123');
  assert.notEqual(b.d.status, 'select'); assert.match(b.rs.at(-1).msg, /no username yet/); b.d.close();
  await run(clock, 2500);
  const c = await signIn(srv, clock, 'me@example.com', 'wrong pass 1');
  assert.notEqual(c.d.status, 'select'); assert.match(c.rs.at(-1).msg, /Wrong email or password/); c.d.close();
});
