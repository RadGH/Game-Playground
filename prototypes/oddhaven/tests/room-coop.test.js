// M8: the room's rules, in memory: seats, reconnects, parties, permissions (refused by the room, not only hidden in the page), takeback, votes, shared lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoom, PERMS } from '../js/sim/room.js';
import { cleanCommand } from '../js/sim/protocol.js';
import { createMirror } from '../js/sim/snapshot.js';
import { DATA_FILES } from '../js/sim/data.js';
import { fakeTown } from '../js/sim/fake-town.js';
import { createSim } from '../js/sim/index.js';
import { problems } from '../js/sim/audit.js';

const data = Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))]));
const town = fakeTown();
let clock = 1000;
const client = () => { const c = { in: [], mirror: createMirror(), send: m => { c.in.push(m); if (m.type === 'snap') c.mirror.apply(m); }, last: t => c.in.filter(m => m.type === t).at(-1), all: t => c.in.filter(m => m.type === t), events: k => c.in.filter(m => m.type === 'snap').flatMap(m => m.events).filter(e => e.kind === k) }; return c; };
const pump = (room, ms = 300) => { const end = clock + ms; for (; clock <= end; clock += 50) room.pump(clock); };
function setup(n = 2, options = {}, seed = 3) {
  const room = createRoom({ data, town, seed, options }), players = [];
  for (let i = 0; i < n; i++) { const c = client(); c.id = room.join(c.send, { token: `token-for-player-${i}`, name: `P${i}` }); c.m = (msg) => room.message(c.id, msg, clock); c.cmd = cmd => room.message(c.id, { type: 'cmd', cmd }, clock); players.push(c); }
  pump(room, 100);
  return { room, players };
}
const denied = c => c.last('denied')?.why;
const held = (room, id) => room.sim.state.people[id].hold;
const carOf = room => room.sim.state.cars.findIndex(car => !car.engine && !car.company);

test('a seat survives a dropped socket: same token, same seat, same person; nobody else can claim it', () => {
  const { room, players: [a, b] } = setup();
  b.cmd({ kind: 'take', who: 20 }); pump(room);
  assert.equal(held(room, 20).owner, b.id);
  room.drop(b.id, clock);
  pump(room, 2000);
  assert.equal(held(room, 20).owner, b.id, 'still theirs while the seat waits');
  const c = client(), id = room.join(c.send, { token: 'token-for-player-1', name: 'P1' });
  assert.equal(id, b.id, 'same seat');
  assert.deepEqual(c.last('ready').holds.people.map(p => p.who), [20], 'the page is told who it was playing');
  assert.equal(a.last('room').room.players.find(p => p.id === b.id).online, true);
  const d = client(); room.join(d.send, { token: 'a-completely-different-token', name: 'Sneak' });
  assert.notEqual(d.last('ready').you, b.id);
  assert.deepEqual(problems(room.sim), []);
});

test('too long away: the town takes them back, the seat stays', () => {
  const { room, players: [, b] } = setup(2, { grace: 1000 });
  b.cmd({ kind: 'take', who: 20 }); pump(room);
  room.drop(b.id, clock);
  pump(room, 1500);
  assert.equal(held(room, 20), undefined);
  const c = client(); assert.equal(room.join(c.send, { token: 'token-for-player-1' }), b.id);
  assert.deepEqual(c.last('ready').holds.people, []);
});

test('a car stops when its driver\'s line goes, and is theirs again on the way back', () => {
  const { room, players: [, b] } = setup();
  const sim = room.sim, driver = sim.state.people.find(p => p.car >= 0) ?? sim.state.people[1];
  b.cmd({ kind: 'take', who: driver.id }); pump(room);
  b.cmd({ kind: 'summon', car: driver.car, x: 40, z: 40, yaw: 0 }); pump(room);
  const row = sim.state.live.find(r => r.owner === b.id);
  assert.ok(row);
  b.cmd({ kind: 'carIn', who: driver.id, car: row.id }); b.cmd({ kind: 'pos', cars: [[row.id, 50, 50, 0, 20]] }); pump(room);
  assert.equal(row.v, 20);
  room.drop(b.id, clock); pump(room, 500);
  assert.equal(row.v, 0);
  assert.equal(held(room, driver.id).owner, b.id);
});

test('a party: invite, accept, ask, leave, split, rejoin. Offers go only to who they were for', () => {
  const { room, players: [a, b, c] } = setup(3);
  const view = () => a.last('room').room, party = id => view().players.find(p => p.id === id).party;
  assert.notEqual(party(a.id), party(b.id), 'everyone starts in a party of their own');
  a.m({ type: 'partyInvite', to: b.id });
  assert.deepEqual(view().offers.map(o => [o.from, o.to]), [[a.id, b.id]]);
  a.m({ type: 'partyAnswer', from: a.id, yes: true });
  assert.equal(denied(a), 'no offer', 'you cannot accept your own invite');
  b.m({ type: 'partyAnswer', from: a.id, yes: true });
  assert.equal(party(b.id), party(a.id));
  assert.equal(view().parties.find(q => q.id === party(a.id)).leader, a.id);
  c.m({ type: 'partyAsk', to: a.id });           // asks the leader
  a.m({ type: 'partyAnswer', from: c.id, yes: true });
  assert.equal(party(c.id), party(a.id));
  const before = party(a.id);
  b.m({ type: 'partySplit' });
  assert.notEqual(party(b.id), before);
  assert.equal(view().parties.find(q => q.id === party(b.id)).leader, b.id, 'split: their own party, led by them');
  a.m({ type: 'partyInvite', to: b.id }); b.m({ type: 'partyAnswer', from: a.id, yes: true });
  assert.equal(party(b.id), before, 'rejoining works');
  c.m({ type: 'partyLeave' });
  assert.notEqual(party(c.id), before);
  room.drop(a.id, clock); pump(room, 100);
  assert.equal(b.last('room').room.parties.find(q => q.id === before).leader, b.id, 'the leader dropped: someone here leads');
});

test('every permission is refused by the room, not only hidden in the page; turning it on opens it', () => {
  const { room, players: [host, g] } = setup(2, {}, 5), s = room.sim.state, P = id => s.people[id];
  const free = s.people.find(p => p.car >= 0 && p.at >= 0 && s.cars[p.car].at >= 0), cost = Object.values(room.sim.context.actionById).find(a => a.cost > 0);
  const set = (key, on) => host.m({ type: 'perm', to: g.id, key, on });
  for (const k of PERMS) set(k, false);
  // take
  const w = s.people.find(p => p.at >= 0 && p.id !== free.id).id;
  g.cmd({ kind: 'take', who: w }); pump(room);
  assert.equal(denied(g), 'take'); assert.equal(P(w).hold, undefined);
  g.cmd({ kind: 'partyAdd', who: 31 }); assert.equal(denied(g), 'take');
  set('take', true); g.cmd({ kind: 'take', who: w }); pump(room);
  assert.equal(held(room, w).owner, g.id);
  g.cmd({ kind: 'release' }); pump(room);
  // drive
  g.cmd({ kind: 'take', who: free.id }); pump(room);
  g.cmd({ kind: 'summon', car: free.car, x: 10, z: 10 }); pump(room);
  assert.equal(denied(g), 'drive'); assert.equal(s.live.length, 0);
  g.cmd({ kind: 'liveAdd', model: 'sedan' }); assert.equal(denied(g), 'drive');
  set('drive', true); g.cmd({ kind: 'summon', car: free.car, x: 10, z: 10 }); pump(room);
  assert.equal(s.live.length, 1, 'allowed once it is on');
  assert.equal(s.live[0].comp, true, 'with no money rights the tow home is not charged to the household');
  set('drive', false);
  g.cmd({ kind: 'carIn', who: free.id, car: s.live[0].id }); pump(room);
  assert.notEqual(held(room, free.id).seat, 0, 'not at the wheel'); assert.notEqual(s.live[0].driver, free.id);
  g.cmd({ kind: 'release' }); pump(room);
  // direct and spend
  g.cmd({ kind: 'order', who: 40, order: { kind: 'home' } }); assert.equal(denied(g), 'direct');
  g.cmd({ kind: 'order', who: 40, order: { kind: 'stir', person: 41, stir: 'introduce' } }); assert.equal(denied(g), 'direct');
  g.cmd({ kind: 'cancelOrders', who: 40 }); assert.equal(denied(g), 'direct');
  set('direct', true);
  g.cmd({ kind: 'order', who: 40, order: { kind: 'home' } }); pump(room);
  g.cmd({ kind: 'order', who: 40, order: { kind: 'use', action: cost.id } });
  assert.equal(denied(g), 'spend', 'an order that costs the household money needs the money right too');
  // settings
  g.cmd({ kind: 'autonomy', household: 0, level: 'off' }); assert.equal(denied(g), 'settings');
  g.m({ type: 'setRoom', public: true }); assert.equal(denied(g), 'settings');
  assert.equal(room.settings.public, false);
  g.cmd({ kind: 'editPerson', who: 40, given: 'Eve', gender: 'f', race: 'human' }); assert.equal(denied(g), 'settings');
  set('settings', true); g.m({ type: 'setRoom', public: true }); assert.equal(room.settings.public, true);
  // only the host hands out permissions, and nobody can touch the host
  g.m({ type: 'perm', to: g.id, key: 'spend', on: true }); assert.equal(denied(g), 'host');
  host.m({ type: 'perm', to: host.id, key: 'take', on: false }); assert.equal(denied(host), 'no such player');
  g.m({ type: 'kick', to: host.id }); assert.equal(denied(g), 'host');
  // someone else's body
  host.cmd({ kind: 'take', who: 50 }); pump(room);
  for (const cmd of [{ kind: 'work', who: 50, verb: 'swing' }, { kind: 'fire', who: 50, verb: 'hose' }, { kind: 'wear', who: 50, wear: 'casual', indoors: true }, { kind: 'cast', who: 50, spell: 'tidy' }, { kind: 'press', who: 50, building: 'x', thing: 'y' }]) { g.cmd(cmd); assert.equal(denied(g), 'not yours', cmd.kind); }
  // nothing a client writes on a command gets through: the room stamps it
  g.cmd({ kind: 'release', owner: host.id }); pump(room);
  assert.ok(held(room, 50), 'a lie about who is asking');
  g.cmd({ kind: 'carIn', who: w, car: 1, crew: [host.id] });
  assert.deepEqual(problems(room.sim), []);
});

test('a guest may always bring and be their own person, even with Take off; they stay in town after they go', () => {
  const { room, players: [host, g] } = setup(2, {}, 7), sim = room.sim;
  for (const k of PERMS) host.m({ type: 'perm', to: g.id, key: k, on: false });
  g.cmd({ kind: 'addPerson', given: 'Nell', family: 'Vane', gender: 'f', race: 'human', age: 31, traits: [], household: 3 });
  assert.equal(denied(g), 'settings', 'not into someone else\'s family');
  g.cmd({ kind: 'addPerson', given: 'Nell', family: 'Vane', gender: 'f', race: 'human', age: 31, traits: [], household: null, guest: 'forged' });
  pump(room);
  const row = g.events('person.added')[0]?.row;
  assert.ok(row); assert.equal(sim.state.guests.at(-1).name, 'P1', 'the room writes who brought them');
  g.cmd({ kind: 'take', who: row.id }); pump(room);
  assert.equal(held(room, row.id).owner, g.id);
  g.cmd({ kind: 'addPerson', given: 'Two', gender: 'f', race: 'human', household: null }); assert.equal(denied(g), 'settings', 'one is a guest; more is a settings matter');
  room.leave(g.id); pump(room);
  assert.equal(held(room, row.id), undefined); assert.equal(sim.state.people[row.id].name, 'Nell Vane');
  assert.deepEqual(problems(sim), []);
});

test('leader takeback: the browser lets go first, the room moves the body between ticks, and nothing about the person changes', () => {
  const { room, players: [a, b] } = setup(), s = room.sim.state, id = s.people.find(p => p.car >= 0).id, P = s.people[id];
  a.m({ type: 'partyInvite', to: b.id }); b.m({ type: 'partyAnswer', from: a.id, yes: true });
  a.cmd({ kind: 'take', who: 60 }); b.cmd({ kind: 'take', who: id }); pump(room);
  b.cmd({ kind: 'summon', car: P.car, x: 40, z: 40, yaw: 0 }); pump(room);
  const row = s.live.find(r => r.owner === b.id);
  b.cmd({ kind: 'carIn', who: id, car: row.id }); pump(room);
  b.cmd({ kind: 'partyAdd', who: 61 }); pump(room);
  b.cmd({ kind: 'pos', cars: [[row.id, 100, 200, 0, 20]] }); pump(room, 100);
  b.m({ type: 'takeback', who: 60 }); assert.equal(denied(b), 'not leader', 'only the leader');
  const t0 = s.t, was = JSON.stringify({ n: P.n, mood: P.mood, f: P.f });
  a.m({ type: 'takeback', who: id });
  assert.equal(held(room, id).owner, b.id, 'nothing moves until the browser running them answers');
  const y = b.last('yield');
  assert.equal(y.who, id);
  b.cmd({ kind: 'pos', cars: [[row.id, 104, 200, 0, 20]] });      // its last word
  b.m({ type: 'yielded', n: y.n });
  assert.equal(s.t, t0, 'between ticks');
  assert.equal(held(room, id).owner, a.id); assert.equal(row.owner, a.id); assert.equal(row.driver, id);
  assert.equal(row.x, 104, 'the car carries on from its last word, not from a quarter second ago');
  const e = a.events('owner.moved').at(-1);
  assert.equal(e.to, a.id); assert.equal(e.live.x, 104); assert.equal(e.live.v, 20); assert.equal(e.wasYou, 60);
  assert.equal(held(room, 60).kind, 'party', 'who the leader was playing joins their party');
  assert.equal(held(room, 61), undefined, 'nobody is left steering the follower, so they go on with their day');
  assert.equal(JSON.stringify({ n: P.n, mood: P.mood, f: P.f }), was);
  pump(room);
  assert.deepEqual(problems(room.sim), []);
});

test('the leader can hand someone over; only a member of the party can receive them; a follower goes with the same handshake', () => {
  const { room, players: [a, b, c] } = setup(3);
  a.m({ type: 'partyInvite', to: b.id }); b.m({ type: 'partyAnswer', from: a.id, yes: true });
  a.cmd({ kind: 'take', who: 20 }); a.cmd({ kind: 'partyAdd', who: 21 }); pump(room);
  a.m({ type: 'give', who: 21, to: c.id }); assert.equal(denied(a), 'not in your party');
  b.m({ type: 'give', who: 21, to: a.id }); assert.equal(denied(b), 'not leader');
  a.m({ type: 'give', who: 21, to: b.id });
  const y = a.last('yield');
  assert.equal(y.who, 21);
  a.m({ type: 'yielded', n: y.n });
  assert.equal(held(room, 21).owner, b.id); assert.equal(held(room, 21).kind, 'you', 'they had nobody: they play them');
  assert.equal(held(room, 20).owner, a.id, 'the leader carries on');
  assert.deepEqual(problems(room.sim), []);
});

test('a page that asks for whole answers hundreds of times a second is ignored past a sensible rate', () => {
  const { room, players: [, g] } = setup();
  const before = g.in.length;
  for (let i = 0; i < 500; i++) g.m({ type: 'phone', household: 1, who: 1 });
  assert.ok(g.in.length - before < 40, String(g.in.length - before));
  void room;
});

test('takeback when the old browser is silent or gone: the leader still gets the body', () => {
  const { room, players: [a, b] } = setup(2, { yieldMs: 200 });
  a.m({ type: 'partyInvite', to: b.id }); b.m({ type: 'partyAnswer', from: a.id, yes: true });
  b.cmd({ kind: 'take', who: 20 }); pump(room);
  a.m({ type: 'takeback', who: 20 });
  pump(room, 300);       // never answers
  assert.equal(held(room, 20).owner, a.id);
  b.cmd({ kind: 'take', who: 21 }); pump(room);
  room.drop(b.id, clock);
  a.m({ type: 'takeback', who: 21 });
  assert.equal(held(room, 21).owner, a.id, 'away: no need to ask');
});

test('a party shares seats across players: passengers in someone else\'s car, and a car with nobody at the wheel changes hands standing still', () => {
  const { room, players: [a, b, c] } = setup(3), s = room.sim.state, id = s.people.find(p => p.car >= 0).id, P = s.people[id];
  a.cmd({ kind: 'take', who: id }); b.cmd({ kind: 'take', who: 20 }); c.cmd({ kind: 'take', who: 21 }); pump(room);
  a.cmd({ kind: 'summon', car: P.car, x: 40, z: 40 }); pump(room);
  const row = s.live[0];
  b.cmd({ kind: 'carIn', who: 20, car: row.id }); pump(room);
  assert.equal(held(room, 20).car, -1, 'not in the party: no');
  a.m({ type: 'partyInvite', to: b.id }); b.m({ type: 'partyAnswer', from: a.id, yes: true });
  a.cmd({ kind: 'carIn', who: id, car: row.id }); pump(room);
  b.cmd({ kind: 'carIn', who: 20, car: row.id }); pump(room);
  assert.equal(held(room, 20).car, row.id); assert.equal(held(room, 20).seat, 1);
  assert.equal(held(room, 20).owner, b.id, 'their body stays theirs');
  a.cmd({ kind: 'carOut', who: id }); pump(room);
  a.cmd({ kind: 'release' }); pump(room);
  assert.equal(held(room, 20).car, -1, 'the car went home, so the passenger got out');
  assert.equal(b.events('car.left').at(-1).who, 20);
  assert.equal(s.live.length, 0);
  a.cmd({ kind: 'take', who: id }); pump(room);
  a.cmd({ kind: 'summon', car: P.car, x: 40, z: 40 }); pump(room);
  const r2 = s.live[0];
  b.cmd({ kind: 'carIn', who: 20, car: r2.id }); pump(room);
  assert.equal(r2.owner, b.id, 'nobody at the wheel and you may drive: it comes to your browser');
  assert.equal(r2.driver, 20);
  assert.ok(a.events('car.owner').length);
  assert.deepEqual(problems(room.sim), []);
});

test('the clock: nobody alone. Everyone online has to agree, a no ends it, a newcomer ends it, and anyone can bring it back to 1x', () => {
  const { room, players: [a, b] } = setup();
  const speed = () => room.driver.speed;
  a.m({ type: 'speed', x: 4 }); a.m({ type: 'turbo', x: 40 }); assert.equal(speed(), 1);
  a.m({ type: 'vote', what: 'speed4' });
  assert.equal(speed(), 1, 'one yes is not all');
  b.m({ type: 'voteAnswer', yes: false });
  assert.equal(speed(), 1);
  a.m({ type: 'vote', what: 'speed2' }); b.m({ type: 'voteAnswer', yes: true });
  assert.equal(speed(), 2);
  b.cmd({ kind: 'take', who: 20 }); pump(room);
  assert.equal(speed(), 2, 'all agreed: being played does not undo it');
  b.m({ type: 'vote', what: 'speed1' });
  assert.equal(speed(), 1);
  a.m({ type: 'vote', what: 'speed2' }); b.m({ type: 'voteAnswer', yes: true });
  const c = client(); room.join(c.send, { token: 'a-newcomer-token-123', name: 'New' });
  assert.equal(speed(), 1, 'they did not agree to that');
  a.m({ type: 'vote', what: 'speed4' }); pump(room, 31000);
  assert.equal(speed(), 1, 'nobody answered');
});

test('the night: only at night, only if everyone agrees, runs the night through and stops at morning', () => {
  const { room, players: [a, b] } = setup(2);
  a.m({ type: 'vote', what: 'night' });
  assert.equal(denied(a), 'not night');
  while (room.sim.clock.minute(room.sim.t) < 22 * 60) room.driver.stepNow(40);
  pump(room, 100);
  a.m({ type: 'vote', what: 'night' }); b.m({ type: 'voteAnswer', yes: true });
  assert.ok(room.driver.speed > 1);
  const t0 = room.sim.t;
  for (let i = 0; i < 40000 && room.driver.speed > 1; i += 50) pump(room, 50);
  const m = room.sim.clock.minute(room.sim.t);
  assert.equal(room.driver.speed, 1); assert.ok(m >= 6 * 60 && m < 7 * 60, String(m));
  assert.ok(room.sim.t > t0, 'ticks, not a jump: every minute of the night ran');
  assert.deepEqual(problems(room.sim), []);
});

test('no-repeat is one list: a line said on one screen is passed to the others and to anyone who joins later', () => {
  const { room, players: [a, b] } = setup();
  a.m({ type: 'said', id: 'od_greet#3', d: 0.5 });
  assert.deepEqual(b.last('said'), { type: 'said', id: 'od_greet#3', d: 0.5 });
  assert.equal(a.last('said'), undefined);
  const c = client(); room.join(c.send, { token: 'a-late-token-1234567', name: 'Late' });
  assert.deepEqual(c.last('ready').lines, [['od_greet#3', 0.5]]);
  b.m({ type: 'said', id: 'od_greet#3', d: 0.6 });
  assert.equal(room.stats.dupes, 1, 'counted, so a test can see it');
});

test('where others are goes straight on, between ticks, stamped with the room\'s clock, and only for what the sender really runs', () => {
  const { room, players: [a, b] } = setup();
  a.cmd({ kind: 'focus', points: [{ x: 10, z: 10 }], party: [] }); b.cmd({ kind: 'focus', points: [{ x: 10, z: 10 }], party: [] });
  a.cmd({ kind: 'take', who: 20 }); pump(room);
  a.cmd({ kind: 'pos', people: [[20, 12, 13, 1], [21, 500, 500, 0]] });
  pump(room, 150);
  const rel = b.last('rel');
  assert.deepEqual(rel.g[0].p.map(r => r[0]), [20], 'nobody else\'s body');
  assert.equal(rel.g[0].o, a.id);
  assert.equal(a.last('rel'), undefined, 'not back to the sender');
  b.cmd({ kind: 'focus', points: [{ x: 3000, z: 3000 }], party: [] });
  const n = b.all('rel').length;
  a.cmd({ kind: 'pos', people: [[20, 14, 13, 1]] }); pump(room, 150);
  assert.equal(b.all('rel').length, n, 'nowhere near: not sent');
});

test('a phone that cannot keep up is skipped, loses no news, and catches up whole', () => {
  const { room, players: [a] } = setup(1);
  const slow = client(); let full = true;
  room.join(slow.send, { token: 'a-slow-phone-token-12', name: 'Slow', busy: () => full });
  slow.in.length = 0;
  a.cmd({ kind: 'take', who: 20 }); pump(room, 1000);
  assert.equal(slow.all('snap').length, 0);
  full = false; pump(room, 400);
  assert.ok(slow.events('took.done').some(e => e.who === 20), 'the news that waited arrived');
});

test('a room closes and opens again: town, seats, parties and lines, and a save that went through co-op is the same save', () => {
  const { room, players: [a, b] } = setup();
  a.m({ type: 'partyInvite', to: b.id }); b.m({ type: 'partyAnswer', from: a.id, yes: true }); a.m({ type: 'said', id: 'x#1', d: 0 });
  a.m({ type: 'perm', to: b.id, key: 'direct', on: true });
  const d = room.dump(clock), again = createRoom({ data, town, save: d.text, meta: d.meta }), c = client();
  assert.equal(again.hash(), room.hash());
  assert.equal(again.join(c.send, { token: 'token-for-player-1' }), b.id);
  const v = c.last('room').room;
  assert.equal(v.players.find(p => p.id === b.id).perms.direct, true);
  assert.equal(v.players.find(p => p.id === b.id).party, v.players.find(p => p.id === a.id).party);
  assert.deepEqual(c.last('ready').lines, [['x#1', 0]]);
  const solo = createSim({ data, town, save: d.text });
  assert.equal(solo.hash(), room.hash(), 'nothing about parties or permissions is in the save');
});

test('kick: they stay out', () => {
  const { room, players: [a, b] } = setup();
  a.m({ type: 'kick', to: b.id });
  assert.equal(b.last('closed').why, 'removed');
  const c = client();
  assert.equal(room.join(c.send, { token: 'token-for-player-1' }), null);
  assert.equal(c.last('refused').why, 'removed');
});

test('the same player on a new socket: the old one is told and finished, and its dying does not take the seat with it', () => {
  const { room, players: [, b] } = setup();
  const c = client(), id = room.join(c.send, { token: 'token-for-player-1' });
  assert.equal(b.last('closed').why, 'elsewhere');
  room.drop(id, clock, b.send);
  assert.equal(room.seats.get(id).online, true);
});

test('every command the page really sends gets through the door, exactly as it sends it', () => {
  const good = [
    { kind: 'focus', points: [{ x: 1.5, z: 2 }], party: [1, 2] },
    { kind: 'order', who: 1, order: { kind: 'stir', person: 2, stir: 'date' } }, { kind: 'order', who: 1, order: { kind: 'use', action: 'coffee', place: 4 } }, { kind: 'cancelOrders', who: 1 },
    { kind: 'work', who: 1, verb: 'swing', tree: 3, q: 0.8 }, { kind: 'work', who: 1, verb: 'pull', cart: true }, { kind: 'work', who: 1, verb: 'pick', bench: 0 }, { kind: 'work', who: 1, verb: 'drop' },
    { kind: 'fire', who: 1, verb: 'spray', room: 'r3', secs: 0.25 }, { kind: 'fire', who: 1, verb: 'force', door: 'd2', q: 1 }, { kind: 'fire', who: 1, verb: 'lift', person: 9 }, { kind: 'fire', who: 1, verb: 'hook' },
    { kind: 'cast', who: 1, spell: 'tidy', target: 2 }, { kind: 'wear', who: 1, wear: 'work', indoors: true }, { kind: 'mailRead', household: 1, id: 4 }, { kind: 'setJob', who: 1, job: 'nurse' }, { kind: 'autonomy', household: 1, level: 'full' },
    { kind: 'take', who: 1 }, { kind: 'take', who: 1, x: 1.25, z: 2.5, h: 0.1 }, { kind: 'partyAdd', who: 1 }, { kind: 'release' }, { kind: 'release', who: 1 },
    { kind: 'pos', people: [[1, 1.5, 2.5, 0.1, null, null, null, 0, -1], [2, 1, 1, 0, 'oddhaven:1>2', true, 3.5, 2, 44], [3, 1, 2, 3]], cars: [[5, 1, 2, 0.5, 19.5, 'a>b', false, 2.5], [6, 1, 2, 0.5, 0]] },
    { kind: 'rideOut', who: 1 }, { kind: 'carIn', who: 1, car: 3 }, { kind: 'carOut', who: 1 }, { kind: 'summon', car: 3, x: 1, z: 2, yaw: 0.5 }, { kind: 'swap', who: 2 }, { kind: 'liveAdd', model: 'sedan' }, { kind: 'liveDrop', id: 3 },
    { kind: 'press', who: 1, building: 'oddhaven-b0', thing: 't3' }, { kind: 'plate', who: 1, building: 'oddhaven-b0', thing: 't3', on: false },
    { kind: 'addPerson', given: 'A', family: 'B', gender: 'f', race: 'elf', age: 30, traits: ['kind'], quirk: 'x', voice: { pitch: 0.5 }, design: { a: 1 }, household: null, job: null }, { kind: 'editPerson', who: 1, given: 'A', family: '', gender: 'm', race: 'orc', age: 40, traits: [], quirk: 'x', voice: null, design: null },
  ];
  for (const c of good) assert.deepEqual(cleanCommand(c), Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined)), JSON.stringify(c));
  assert.equal(cleanCommand({ kind: 'transfer', who: 1, from: 'p1', to: 'p2' }), null);
  assert.equal(cleanCommand({ kind: 'startFire', building: 'x' }), null); assert.ok(cleanCommand({ kind: 'startFire', building: 'x' }, { dev: true }));
  assert.equal(cleanCommand({ kind: 'carIn', who: 1, car: 2, crew: ['p1'] }).crew, undefined);
});

test('M9: the law and the rifts are the room\'s to rule on: nobody swings, books or buys with what is not theirs', () => {
  const { room, players: [host, g] } = setup(), s = room.sim.state, off = s.people.find(p => p.job || true), other = s.people.find(p => p !== off && p.household !== off.household);
  host.cmd({ kind: 'take', who: off.id }); g.cmd({ kind: 'take', who: other.id });
  room.pump(clock += 300);
  g.cmd({ kind: 'fight', who: off.id, verb: 'hit' }); assert.equal(denied(g), 'not yours');
  g.cmd({ kind: 'law', who: off.id, verb: 'step', how: 'arrest' }); assert.equal(denied(g), 'not yours');
  g.cmd({ kind: 'law', who: off.id, verb: 'take', id: 1 }); assert.equal(denied(g), 'not yours');
  g.cmd({ kind: 'permit', who: off.id, permit: 'magic' }); assert.equal(denied(g), 'not yours');
  const money = s.households[other.household].money;
  g.cmd({ kind: 'permit', who: other.id, permit: 'magic' }); assert.equal(denied(g), 'spend', 'your own person, but the money is the host\'s to allow');
  pump(room); assert.equal(s.households[other.household].money, money);
  host.m({ type: 'perm', to: g.id, key: 'spend', on: true });
  g.cmd({ kind: 'permit', who: other.id, permit: 'magic' }); pump(room);
  assert.equal(s.households[other.household].money, money - data.law.permits.magic.fee);
  // the commands a test or a dev server has are not on the list for a real one
  const before = room.stats.bad;
  g.cmd({ kind: 'startRift', now: true }); g.cmd({ kind: 'startCall', call: 'theft' });
  assert.equal(room.stats.bad, before + 2, 'dropped before the sim saw them');
  // an owner field from a browser is thrown away: the room stamps its own
  g.m({ type: 'cmd', cmd: { kind: 'fight', who: off.id, verb: 'hit', owner: host.id } }); assert.equal(denied(g), 'not yours');
});
