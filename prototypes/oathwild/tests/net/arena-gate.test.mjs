// node --test prototypes/oathwild/tests/net/arena-gate.test.mjs
// The arena by Larkford (owner report #186) through the real hub: walk into the Grand Arena's gate in any world and you
// are in the arena place as one more region of that world, with the arena running (the board, waves, champions); the
// road by the court's shrine takes you back. Old arena worlds keep working (tests/net/arena.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';

const room = (env, key) => env.hub.rooms.get(key);
const unit = (env, c, key) => { const R = room(env, key); const P = [...R.players.values()].find(p => p.char.id === c.charId); return P && R._test.unitOf(P); };

test('the Grand Arena\'s gate by Larkford takes you into the arena of the same world, and its road brings you back', async () => {
  const env = await setup({ build: 'dev' });
  const a = await env.player('Ada');
  const gate = a.last('enter').points.find(p => p.id === 'larkford-arena-gate');
  assert.ok(gate && gate.toRegion === 'arena' && gate.toName === 'The Grand Arena', 'the Vale lists the arena gate');
  const u = unit(env, a, a.code); u.x = gate.at[0]; u.z = gate.at[1];
  a.clear();
  await a.send({ t: 'act', a: 'goto', id: gate.id });
  const e = a.last('enter');
  assert.equal(e?.world.place, 'arena', `travelled: ${JSON.stringify(a.last('err'))}`);
  assert.equal(e.world.code, a.code, 'the same world');
  const R = room(env, `${a.code}~arena`);
  assert.ok(R?.arena, 'the arena runs in that room');
  assert.ok(R.arena.listing(), 'its board answers');
  const back = e.points.find(p => p.id === 'arena-court-road');
  assert.ok(back && back.toRegion === 'vale');
  const f = unit(env, a, `${a.code}~arena`); f.x = back.at[0]; f.z = back.at[1];
  a.clear();
  await a.send({ t: 'act', a: 'goto', id: back.id });
  assert.equal(a.last('enter')?.world.place, 'world', `back: ${JSON.stringify(a.last('err'))}`);
  const h = unit(env, a, a.code);
  assert.ok(Math.hypot(h.x - gate.at[0], h.z - gate.at[1]) < 10, 'back in front of the arena gate');
});

test('a plain world\'s own room has no arena mode (only its arena region does)', async () => {
  const env = await setup();
  const a = await env.player('Bea');
  assert.ok(!room(env, a.code).arena, 'the Vale room is not an arena');
});
