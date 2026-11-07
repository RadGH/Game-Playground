// Live reports #34, #40, #43 and #44 (2026-11-06): room chat, a player who left, the same person in two windows, and
// the board's catch-up gift. Room rules through the pretend server (tests/helpers.js); board rules straight through
// createBoardMatch on a pretend clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { world, withBots, DATA } from './helpers.js';
import { createRoom, TIMES } from '../js/sim/room.js';
import { createBoardMatch, BOARD } from '../js/sim/board.js';
import { makeRng } from '../js/shared/rng.js';
import { cleanChat, CHAT_MAX, CHAT_QUICK, validate } from '../js/shared/protocol.js';

const def = JSON.parse(readFileSync(new URL('../data/boards/fairground.json', import.meta.url)));
const chance = JSON.parse(readFileSync(new URL('../data/chance.json', import.meta.url)));

function party(n, opts = {}) {
  const w = world(opts);
  const host = w.phone({ bot: false }); host.send({ t: 'create' });
  const code = host.room.code;
  const rest = []; for (let i = 1; i < n; i++) { const p = w.phone({ bot: false }); p.send({ t: 'join', code }); rest.push(p); }
  return { w, host, rest, all: [host, ...rest], code };
}

// ------------------------------------------------------------------ #34 chat
test('#34 chat: lines are cleaned, reach everyone in the room (the big screen too), and a late joiner gets the last few', () => {
  assert.equal(cleanChat('  hi\u0000 \n there  '), 'hi there');
  assert.equal(cleanChat('   '), null);
  assert.equal(cleanChat('<b>gg</b>'), '<b>gg</b>', 'markup is kept as text (the page draws it with textContent)');
  assert.equal([...cleanChat('x'.repeat(200))].length, CHAT_MAX);
  assert.equal(cleanChat('🎉'.repeat(100)), '🎉'.repeat(CHAT_MAX), 'cut by characters, never half an emoji');
  for (const q of CHAT_QUICK) assert.equal(cleanChat(q), q, 'every quick line survives cleaning');
  assert.equal(validate({ t: 'chat', text: 'x'.repeat(121) }), 'field:text');
  const { w, host, rest, code } = party(2);
  const tv = w.phone({ bot: false }); tv.send({ t: 'join', code, display: true });
  rest[0].send({ t: 'chat', text: '  Good   game! ' });
  for (const p of [host, rest[0], tv]) { const m = p.got.filter(x => x.t === 'chat').pop(); assert.ok(m, 'everyone hears it'); assert.equal(m.text, 'Good game!'); assert.equal(m.pid, rest[0].pid); assert.equal(m.name, rest[0].room.members.find(x => x.pid === rest[0].pid).name); }
  const before = host.got.filter(x => x.t === 'chat').length;
  host.send({ t: 'chat', text: ' \n ' });
  assert.equal(host.got.filter(x => x.t === 'chat').length, before, 'an empty line is dropped');
  for (let i = 0; i < 10; i++) host.send({ t: 'chat', text: 'spam ' + i });
  assert.ok(host.got.filter(x => x.t === 'chat').length - before <= 4, 'a burst is rate limited');
  const late = w.phone({ bot: false }); late.send({ t: 'join', code });
  const log = late.got.find(x => x.t === 'chatlog');
  assert.ok(log && log.list.some(l => l.text === 'Good game!'), 'a phone that joins sees what was said');
  // nobody outside the room hears it
  const other = party(1, { seed: 9 });
  other.host.send({ t: 'chat', text: 'elsewhere' });
  assert.ok(!host.got.some(x => x.t === 'chat' && x.text === 'elsewhere'));
});

// ------------------------------------------------------------------ #43 the same person in two windows
test('#43 the same player opening the game in a second window: one seat, the old window is told, and its later drop changes nothing', () => {
  const { w, host, rest, code } = party(2);
  const pid = rest[0].pid, token = rest[0].token;
  const twin = w.phone({ token, bot: false }); twin.send({ t: 'join', code });
  assert.equal(twin.pid, pid, 'the second window takes the same seat');
  assert.equal(host.room.members.filter(m => !m.display).length, 2, 'still two players, not three');
  assert.equal(rest[0].last.kicked?.why, 'elsewhere', 'the first window is told it moved');
  rest[0].send({ t: 'ready', on: true });
  assert.equal(host.room.members.find(m => m.pid === pid).ready, false, 'the old window no longer speaks for the seat');
  rest[0].close();
  w.run(200);
  assert.equal(host.room.members.find(m => m.pid === pid).on, true, 'closing the old window does not mark the seat gone');
  twin.send({ t: 'ready', on: true });
  assert.equal(host.room.members.find(m => m.pid === pid).ready, true, 'the new window plays');
});

test('#43 signing in as an account that is already seated: the other window leaves, one character per person', () => {
  const sent = { a: [], b: [] };
  const R = createRoom({ code: 'ABCD', now: () => 1000, data: DATA });
  const a = R.join({ token: 'acct:7', name: 'Rad', look: null, costume: 'cos_none', send: s => sent.a.push(JSON.parse(s)) });
  const b = R.join({ token: 'guest-b', name: 'Rad', look: null, costume: 'cos_none', send: s => sent.b.push(JSON.parse(s)) });
  assert.equal(R.members.size, 2);
  R.rekey(b, 'acct:7');
  assert.equal(R.members.size, 1, 'the account sits once');
  assert.ok(R.members.has(b.pid) && !R.members.has(a.pid), 'the window that signed in keeps its seat');
  assert.ok(sent.a.some(m => m.t === 'kicked' && m.why === 'elsewhere'));
  assert.equal(b.token, 'acct:7');
});

// ------------------------------------------------------------------ #40 a player who left
test('#40 a player who closes the game mid-board is shown away, their turn is played at once, and after 2 minutes they leave the board', () => {
  const { w, host, rest } = party(3, { seed: 3 });
  host.send({ t: 'opt', key: 'rounds', value: 6 }); host.send({ t: 'start' });
  assert.equal(host.phase, 'board');
  const R = [...w.hub.rooms.values()][0], gone = rest[1], pid = gone.pid;
  gone.close();
  assert.equal(host.room.members.find(m => m.pid === pid).on, false, 'shown as away');
  // the others play on (host and rest[0] tap at once); the away player's roll comes from the board, fast
  const bots = [host, rest[0]];
  const turnOf = () => R.match?.board?.S;
  let waited = null;
  w.run(60000, () => {
    for (const p of bots) { const S = turnOf(); if (!S) continue; if (S.sub === 'roll' && S.pid === p.pid) p.send({ t: 'roll' }); const c = R.match.board.botChoice(p.pid, w.now); if (c && S.sub !== 'roll') p.send(c); }
    const S = turnOf();
    if (S?.sub === 'roll' && S.pid === pid && waited == null) waited = w.now;
    if (waited != null && S?.pid === pid && S.sub !== 'roll') { waited = w.now - waited; return true; }
    return false;
  });
  assert.ok(typeof waited === 'number' && waited <= BOARD.AWAY_MS + 100, `the away player's roll took ${waited} ms (the timer is ${BOARD.ROLL_MS})`);
  assert.ok(R.match.board.S.order.includes(pid), 'still on the board inside the grace time (a locked phone comes back)');
  // a whole board round with them away is quick: nobody waits out their timers
  w.run(TIMES.GONE_MATCH_MS + 2000, () => {
    if (R.phase === 'vote') for (const p of bots) p.send({ t: 'vote', i: 0 });
    if (R.phase === 'intro' || R.phase === 'results') for (const p of bots) p.send({ t: 'skip' });
    for (const p of bots) { const S = R.match?.board?.S; if (R.phase !== 'board' || !S) continue; if (S.sub === 'roll' && S.pid === p.pid) p.send({ t: 'roll' }); const c = R.match.board.botChoice(p.pid, w.now); if (c && S.sub !== 'roll') p.send(c); }
    return false;
  });
  assert.ok(!host.room.members.some(m => m.pid === pid), 'gone for two minutes: off the board and out of the room');
  if (R.match?.board) assert.ok(!R.match.board.S.order.includes(pid));
});

test('#40 a match whose phones ALL sleep (a break) keeps everyone; a phone back inside the grace keeps its seat and score', () => {
  const { w, host, rest, code } = party(2, { seed: 5 });
  host.send({ t: 'start' });
  const R = [...w.hub.rooms.values()][0], tokens = [host.token, rest[0].token], pids = [host.pid, rest[0].pid];
  host.close(); rest[0].close();
  w.run(TIMES.GONE_MATCH_MS * 2);
  assert.equal(R.members.size, 2, 'nobody was dropped while the whole room slept');
  const back = tokens.map(token => { const p = w.phone({ token, bot: false }); p.send({ t: 'join', code }); return p; });
  assert.deepEqual(back.map(p => p.pid), pids, 'same seats');
  assert.ok(R.match, 'the match is still on');
  w.run(TIMES.EMPTY_MS + 1000);
  assert.equal(w.hub.rooms.size, 1);
  for (const p of back) p.close();
  w.run(TIMES.EMPTY_MS + 1000);
  assert.equal(w.hub.rooms.size, 0, 'a match nobody comes back to still closes');
});

test('#40 the board answers for an away player in a live event after AWAY_MS', () => {
  const evs = [], gone = new Set();
  const B = createBoardMatch({ def, chance, order: [1, 2], rng: makeRng(2), names: { 1: 'A', 2: 'B' }, emit: e => evs.push(e), away: p => gone.has(p) });
  B.beginRound(0, 1, 3);
  // walk player 1 to the first duel space
  const duel = def.spaces.find(s => s.type === 'duel');
  B.S.pos[1] = duel.id; B.S.sub = 'walk'; B.S.left = 0; B.S.until = 0; B.S.pid = 1; B.S.turn = 0;
  B.tick(10);
  assert.equal(B.S.sub, 'event');
  gone.add(2);
  B.choose(1, 0, 100);                                 // the lander rolls; the rival is away
  B.tick(100 + BOARD.AWAY_MS - 100);
  assert.ok(!(2 in B.S.ev.inp), 'not before AWAY_MS');
  B.tick(10 + BOARD.AWAY_MS + 50);
  assert.ok(B.S.ev?.stage === 'settle' || B.S.sub === 'fx', 'answered for the away rival, well before the event timer');
});

// ------------------------------------------------------------------ #44 catch-up
test('#44 catch-up: from round 2, whoever is furthest behind by a ribbon or more gets a few tickets (ties share it)', () => {
  const mk = () => { const evs = []; const B = createBoardMatch({ def, chance: { ...chance, bulletins: [] }, order: [1, 2, 3], rng: makeRng(1), names: { 1: 'A', 2: 'B', 3: 'C' }, emit: e => evs.push(e) }); return { B, evs }; };
  { const { B, evs } = mk(); B.S.tickets = { 1: 30, 2: 4, 3: 12 }; B.beginRound(0, 1, 4); assert.ok(!evs.some(e => e.kind === 'catchup'), 'never in round 1'); }
  { const { B, evs } = mk(); B.S.tickets = { 1: 30, 2: 4, 3: 12 }; B.beginRound(0, 2, 4);
    const c = evs.filter(e => e.kind === 'catchup'); assert.equal(c.length, 1); assert.equal(c[0].pid, 2); assert.equal(c[0].d, BOARD.CATCHUP); assert.equal(B.S.tickets[2], 4 + BOARD.CATCHUP);
    assert.match(c[0].text, /B is furthest behind/); assert.equal(c[0].tickets[2], 4 + BOARD.CATCHUP, 'the event carries the new totals');
    assert.equal(B.S.stats[2].earned, 0, 'a gift, not tickets picked up on the board'); }
  { const { B, evs } = mk(); B.S.tickets = { 1: 12, 2: 5, 3: 5 }; B.S.ribbons = { 1: 1, 2: 0, 3: 0 }; B.beginRound(0, 3, 4);
    assert.deepEqual(evs.filter(e => e.kind === 'catchup').map(e => e.pid).sort(), [2, 3], 'a ribbon counts as 10, ties share'); }
  { const { B, evs } = mk(); B.S.tickets = { 1: 14, 2: 5, 3: 8 }; B.beginRound(0, 2, 4); assert.ok(!evs.some(e => e.kind === 'catchup'), 'a close game gets no gift'); }
  { const evs = []; const B = createBoardMatch({ def, chance, order: [1], rng: makeRng(1), names: { 1: 'A' }, emit: e => evs.push(e) }); B.beginRound(0, 2, 4); assert.ok(!evs.some(e => e.kind === 'catchup'), 'nobody to catch up with alone'); }
});
