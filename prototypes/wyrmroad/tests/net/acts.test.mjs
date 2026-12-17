// Acts II/III online (the real hub + room code, fake sockets and clock — tests/net/harness.mjs):
//   the room's chapter list is the HOST's own road (no other road named), a pick off that road is refused;
//   a pre-boss scene holds the fight until the host reads it (a guest cannot let the boss in), and never freezes the
//   room (past its time the boss walks in anyway); the host's choice at a fork goes into the result with the road's
//   next chapter, and the host's road moves on in the room at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, heroOf, data } from './harness.mjs';
import { bossSceneLimit } from '../../server/room.js';

const FREE = { story: { reached: 10, choices: { act1: 'free' } } };     // at Bellwater on the free road (R7: eight Act I chapters)

async function room(env, { host = FREE, chapter = 'brokenreach', section = data.chapters.chapters.find(c => c.id === 'brokenreach').sections.findIndex(s => s.boss) } = {}) {
  const a = env.client('Ann'), b = env.client('Ben');
  a.send({ t: 'create' });
  const code = a.room.code;
  b.send({ t: 'join', code });
  a.send({ t: 'me', hero: heroOf('vanguard', 'Ann', host) });
  b.send({ t: 'me', hero: heroOf('arcanist', 'Ben') });
  a.send({ t: 'pick', chapter, section });
  a.send({ t: 'start' }); b.send({ t: 'ready', on: true });
  a.send({ t: 'ready', on: true }); b.send({ t: 'ready', on: true });     // through the intro scene
  const R = env.room(code);
  if (R.phase === 'play') { await a.load(); await b.load(); }
  return { a, b, R, code };
}
/** Walk everyone right until the pre-boss scene holds the street. */
function walkToHold(env, R, maxSec = 40) {
  for (let k = 0; k < maxSec * 4 && !R.G?.hold; k++) env.run(0.25, () => { for (const h of R.G.heroes) h.x += 0.03; });
  return !!R.G?.hold;
}

test('the room lists the host\'s own road, and only that', () => {
  const env = setup();
  const a = env.client('Ann');
  a.send({ t: 'create' });
  a.send({ t: 'me', hero: heroOf('vanguard', 'Ann', { story: { reached: 10, choices: { act1: 'hold' } } }) });
  const r = a.room;
  assert.deepEqual(r.road.slice(8), ['kingsway', 'gallows', 'rookhaven', 'kiln'], 'the hold road follows Act I');   // R8: Gallows Moor
  assert.ok(!r.road.includes('brokenreach'), 'the other road is not named');
  assert.deepEqual(r.pickable, r.road.slice(0, 11));
  a.send({ t: 'pick', chapter: 'brokenreach' });
  assert.ok(a.errs.some(e => e.code === 'pick'), 'a chapter off the host\'s road is refused');
  a.send({ t: 'pick', chapter: 'rookhaven' });
  assert.equal(a.room.pick, 'rookhaven');
  // R8 (protocol 7): the host's open side paths are listed and can be picked; one off another road cannot
  assert.deepEqual(a.room.sides, ['tidecaves', 'bonefields']);
  a.send({ t: 'pick', chapter: 'petrified' });
  assert.equal(a.room.pick, 'rookhaven', 'a side path off the free road is refused on the hold road');
  a.send({ t: 'pick', chapter: 'tidecaves' });
  assert.equal(a.room.pick, 'tidecaves');
});

test('a pre-boss scene holds the fight until the host reads it; a guest cannot let the boss in', async () => {
  const env = setup();
  const { a, b, R } = await room(env);
  assert.equal(R.phase, 'play');
  assert.ok(walkToHold(env, R), 'the boss fight held for its scene');
  env.run(0.5);
  const sawScene = a.inbox.some(m => m.t === 'e' && m.ev.some(e => e.type === 'bossScene' && e.scene === 'br_boss')) && b.inbox.some(m => m.t === 'e' && m.ev.some(e => e.type === 'bossScene'));
  assert.ok(sawScene, 'both devices got the scene');
  b.send({ t: 'release' }); env.run(1);
  assert.ok(R.G.hold, 'a guest\'s release does nothing');
  assert.ok(!R.G.foes.some(f => f.boss), 'no boss yet');
  a.send({ t: 'release' }); env.run(1);
  assert.ok(!R.G.hold, 'the host\'s release lets the fight go on');
  assert.ok(b.inbox.some(m => m.t === 'e' && m.ev.some(e => e.type === 'boss')), 'the boss walked in on the guest\'s screen too');
});

test('a pre-boss scene never freezes the room: past its time the boss walks in without the host', async () => {
  const env = setup();
  const { R } = await room(env);
  assert.ok(walkToHold(env, R));
  const limit = bossSceneLimit(data, 'br_boss');
  assert.ok(limit >= 8000 && limit <= 60000, `a sensible limit (${limit} ms)`);
  env.run(limit / 1000 - 1);
  assert.ok(R.G.hold, 'still the host\'s to read before the limit');
  env.run(2);
  assert.ok(!R.G.hold, 'released once the limit passed');
});

test('the host\'s choice at a fork: the result carries it and the road\'s next chapter', async () => {
  const env = setup();
  const { a, b, R } = await room(env, { host: { story: { reached: 7, choices: {} } }, chapter: 'crownhollow', section: 0 });
  assert.equal(R.phase, 'play');
  R.G.over = true; R.G.outcome = 'won';                                   // as if the last fight just fell
  env.run(0.1);
  assert.equal(R.phase, 'outro');
  b.send({ t: 'ending', id: 'free' }); env.run(0.1);
  assert.equal(a.inbox.filter(m => m.t === 'scene').at(-1).id, data.chapters.chapters.find(c => c.id === 'crownhollow').outro, 'only the host chooses');
  a.send({ t: 'ending', id: 'hold' }); env.run(0.1);
  for (const c of [a, b]) c.send({ t: 'ready', on: true });              // skip the ending scene
  env.run(61);
  const res = a.results.at(-1)?.result;
  assert.ok(res, 'a result');
  assert.deepEqual(res.choice, { key: 'act1', pick: 'hold' });
  assert.equal(res.next, 'kingsway', 'the next chapter is on the chosen road');
  assert.deepEqual(b.results.at(-1).result.choice, res.choice, 'the guest is told the same road');
  assert.ok(a.room.road.includes('kingsway') && a.room.pickable.includes('kingsway'), 'the room\'s list follows the host\'s new road');
});

test('R8: a side path in a room — the host picks it, it plays, its result names no next chapter, the road stays', async () => {
  const env = setup();
  const host = { story: { reached: 5, choices: {} } };                   // past Saltmere: the Tide Caves are open
  const { a, b, R } = await room(env, { host, chapter: 'tidecaves', section: 0 });
  assert.equal(R.phase, 'play'); assert.equal(R.G.ch.id, 'tidecaves');
  R.G.over = true; R.G.outcome = 'won';
  env.run(0.1);
  for (const c of [a, b]) c.send({ t: 'ready', on: true });              // skip the closing scene
  env.run(61);
  const res = a.results.at(-1)?.result;
  assert.ok(res && res.outcome === 'won' && res.chapter === 'tidecaves');
  assert.equal(res.next, null, 'a side path leads nowhere on the road');
  assert.equal(res.choice, null);
  assert.ok(a.room.sides.includes('tidecaves'), 'still open to play again');
  assert.equal(a.room.pickable.length, 6, 'the host\'s place on the road did not move');
});
