// Phone sign-in (owner 2026-10-22, replaces play-test 12's #73): the SIGNED-OUT screen (a PC or console) asks for a code
// (`account {op:'pairAsk'}` -> code + check word), the phone reads the check word (`pairPeek`), signs in with a
// username + password (`pairAuth`, which does NOT sign the phone's socket in) and approves (`pairOk`); the waiting
// screen then gets `accountR {op:'pairDone', token}` — a real session of that account. A code works once, runs out,
// can be refused (`pairNo`), and the password never reaches the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeClient } from './helpers.js';
import { m3Server, settle, joinAs, run } from './m3-helpers.js';
import { PAIR_SIGNIN } from '../../js/sim/accounts.js';

/** A browser that is signed out (a wrong login leaves the socket anonymous). */
async function signedOut(srv, clock) {
  const d = makeClient(srv, clock, { login: { user: 'nobody', pass: 'wrong-wrong' } });
  const rs = []; d.on('accountR', m => rs.push(m));
  await settle(clock, () => rs.length);
  return { d, rs };
}
async function claimed(srv, clock, name, user) {
  const a = await joinAs(srv, clock, name);
  const ar = []; a.on('accountR', m => ar.push(m));
  a.claim(user, 'longenough'); await settle(clock, () => ar.length);
  assert.equal(ar[0].ok, true);
  return a;
}

test('phone sign-in: the screen asks, the phone signs in and approves, the screen gets a session of that account', async () => {
  const { srv, clock } = m3Server();
  await srv.ready;
  const a = await claimed(srv, clock, 'Deckhand', 'deckhand');
  const pc = await signedOut(srv, clock), phone = await signedOut(srv, clock);
  await run(clock, 2500);
  pc.d.accountOp('pairAsk'); await settle(clock, () => pc.rs.length >= 2);
  const made = pc.rs.at(-1);
  assert.equal(made.ok, true, JSON.stringify(made)); assert.match(made.code, /^[0-9a-f]{32}$/); assert.match(made.check, /^[A-Z0-9]{4}$/); assert.equal(made.ttl, PAIR_SIGNIN.ttlMs);

  await run(clock, 2500);
  phone.d.accountOp('pairPeek', { code: made.code }); await settle(clock, () => phone.rs.length >= 2);
  assert.equal(phone.rs.at(-1).check, made.check, 'the phone shows the same check word');
  // approving before signing in is refused
  await run(clock, 2500);
  phone.d.accountOp('pairOk', { code: made.code }); await settle(clock, () => phone.rs.length >= 3);
  assert.equal(phone.rs.at(-1).ok, false);
  // a wrong password is refused and approves nothing
  await run(clock, 2500);
  phone.d.accountOp('pairAuth', { code: made.code, user: 'deckhand', pass: 'not-the-one' }); await settle(clock, () => phone.rs.length >= 4);
  assert.equal(phone.rs.at(-1).ok, false);
  await run(clock, 2500);
  phone.d.accountOp('pairAuth', { code: made.code, user: 'deckhand', pass: 'longenough' }); await settle(clock, () => phone.rs.length >= 5);
  assert.equal(phone.rs.at(-1).ok, true, JSON.stringify(phone.rs.at(-1))); assert.equal(phone.rs.at(-1).username, 'deckhand');
  assert.equal(pc.rs.length, 2, 'signing in on the phone alone does not sign the screen in');
  await run(clock, 2500);
  phone.d.accountOp('pairOk', { code: made.code }); await settle(clock, () => phone.rs.length >= 6 && pc.rs.length >= 3);
  assert.equal(phone.rs.at(-1).ok, true);
  const done = pc.rs.at(-1);
  assert.equal(done.op, 'pairDone'); assert.equal(done.ok, true); assert.match(done.token, /^[0-9a-f]{64}$/); assert.equal(done.username, 'deckhand');
  assert.ok(!JSON.stringify(pc.rs).includes('longenough'), 'the password never reaches the screen');
  // the token is a real session of the same account
  const { memoryTokenStore } = await import('../../js/net/client.js');
  const tok = memoryTokenStore(); tok.set(done.token);
  const screen = makeClient(srv, clock, { tokenStore: tok });
  await settle(clock, () => screen.status === 'select');
  assert.equal(screen.account, a.account); assert.equal(screen.claimed, true);
  assert.deepEqual(screen.chars.map(c => c.name), ['Deckhand']);
  // single use
  await run(clock, 2500);
  phone.d.accountOp('pairPeek', { code: made.code }); await settle(clock, () => phone.rs.length >= 7);
  assert.equal(phone.rs.at(-1).ok, false, 'a code works once');
  assert.equal(srv.world.gateway.accounts?.pairLive?.() ?? 0, 0);
  pc.d.close(); phone.d.close(); screen.close(); a.close();
});

test('phone sign-in: an already signed-in phone approves without a password; "no" tells the screen', async () => {
  const { srv, clock } = m3Server();
  await srv.ready;
  const a = await claimed(srv, clock, 'Steamer', 'steamer');
  const ar = []; a.on('accountR', m => ar.push(m));
  const pc = await signedOut(srv, clock);
  await run(clock, 2500);
  pc.d.accountOp('pairAsk'); await settle(clock, () => pc.rs.length >= 2);
  a.accountOp('pairNo', { code: pc.rs.at(-1).code }); await settle(clock, () => pc.rs.length >= 3);
  assert.equal(pc.rs.at(-1).op, 'pairDone'); assert.equal(pc.rs.at(-1).ok, false); assert.equal(pc.rs.at(-1).why, 'declined');
  await run(clock, 2500);
  pc.d.accountOp('pairAsk'); await settle(clock, () => pc.rs.length >= 4);
  await run(clock, 2500);
  a.accountOp('pairOk', { code: pc.rs.at(-1).code }); await settle(clock, () => pc.rs.length >= 5);
  assert.equal(pc.rs.at(-1).ok, true); assert.equal(pc.rs.at(-1).username, 'steamer');
  pc.d.close(); a.close();
});

test('phone sign-in: asking again replaces the code; a code runs out; junk is refused', async () => {
  const { srv, clock } = m3Server();
  await srv.ready;
  await claimed(srv, clock, 'Rigger', 'rigger');
  const pc = await signedOut(srv, clock), phone = await signedOut(srv, clock);
  await run(clock, 2500);
  pc.d.accountOp('pairAsk'); await settle(clock, () => pc.rs.length >= 2);
  const first = pc.rs.at(-1).code;
  await run(clock, 2500);
  pc.d.accountOp('pairAsk'); await settle(clock, () => pc.rs.length >= 3);
  const second = pc.rs.at(-1).code;
  assert.notEqual(first, second);
  phone.d.accountOp('pairPeek', { code: first }); await settle(clock, () => phone.rs.length >= 2);
  assert.equal(phone.rs.at(-1).ok, false, 'the older code was replaced');
  await run(clock, 2500);
  phone.d.accountOp('pairPeek', { code: 'not-a-code' }); await settle(clock, () => phone.rs.length >= 3);
  assert.equal(phone.rs.at(-1).ok, false);
  await run(clock, PAIR_SIGNIN.ttlMs + 1000, 500);
  phone.d.accountOp('pairAuth', { code: second, user: 'rigger', pass: 'longenough' }); await settle(clock, () => phone.rs.length >= 4);
  assert.equal(phone.rs.at(-1).ok, false, 'a code runs out');
  assert.match(phone.rs.at(-1).msg, /run out|used/);
  // a screen that closes takes its code with it
  await run(clock, 2500);
  pc.d.accountOp('pairAsk'); await settle(clock, () => pc.rs.length >= 5);
  const third = pc.rs.at(-1).code;
  pc.d.close(); await run(clock, 500);
  await run(clock, 2500);
  phone.d.accountOp('pairPeek', { code: third }); await settle(clock, () => phone.rs.length >= 5);
  assert.equal(phone.rs.at(-1).ok, false, 'a closed screen kills its code');
  phone.d.close();
});
