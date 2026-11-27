// node --test prototypes/oathwild/tests/net/regions.test.mjs
// Regions (owner 2026-11-27: "new regions, separated by travel points and loading screens"; docs/BRAINSTORM-2026-11-27-
// regions.md §1) through the real hub: a world's second region is its own room; a travel point moves you there and
// back; quests and found shrines are world-wide; a friend in another region is in the same world; a drop and a rejoin
// put you back in the region you were in; save/reload keeps it. The second region here is a stand-in map (the arena's
// place) so this test is about the travel core, not a region's content.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';

const VALE_GATE = { id: 'vale-gate', region: 'vale', at: [-252, -10], radius: 7, facing: 0, arrive: 6, label: 'The road out', to: 'far-gate', toRegion: 'far' };
const index = {
  home: 'vale',
  regions: { vale: { name: 'Brightwater Vale', levels: [1, 5], kind: 'wilds' }, far: { name: 'Far Field', levels: [3, 8], kind: 'graveyard' } },
  points: [VALE_GATE],
};

async function env2() {
  const base = await setup({ build: 'dev' });
  const far = { W: base.arenaPlace.W, ground: base.arenaPlace.ground };
  const L = far.W.arena;
  FAR = far;
  far.W.travel = [{ id: 'far-gate', at: [L.heroAt[0], L.heroAt[1] + 40], radius: 7, facing: Math.PI, arrive: 6, label: 'The road back', to: 'vale-gate', toRegion: 'vale' }];
  return setup({ build: 'dev', store: base.store, hub: { places: { far }, regionIndex: index } });
}
let FAR = null;
const FAR_GATE = () => FAR.W.travel[0];
const room = (env, key) => env.hub.rooms.get(key);
const unit = (env, c, key) => { const R = room(env, key); const P = [...R.players.values()].find(p => p.char.id === c.charId); return P && R._test.unitOf(P); };

test('a travel point takes you to the other region and back; the enter message names the place and its points', async () => {
  const env = await env2();
  const a = await env.player('Ada');
  const enter = a.last('enter');
  assert.equal(enter.world.place, 'world');
  assert.ok(enter.points.some(p => p.id === 'vale-gate' && p.toName === 'Far Field' && p.toLevels[0] === 3), 'the Vale lists its road out with where it goes');
  const u = unit(env, a, a.code); u.x = VALE_GATE.at[0]; u.z = VALE_GATE.at[1];
  a.clear();
  await a.send({ t: 'act', a: 'goto', id: 'vale-gate' });
  const e2 = a.last('enter');
  assert.equal(e2?.world.place, 'far', `travelled: ${JSON.stringify(a.last('err'))}`);
  assert.equal(e2.world.code, a.code, 'the same world (same code)');
  assert.ok(room(env, `${a.code}~far`).players.size === 1 && room(env, a.code).players.size === 0, 'my seat moved to the far room');
  const f = unit(env, a, `${a.code}~far`);
  const farGate = env.hub.rooms.get(`${a.code}~far`) && FAR_GATE();
  assert.ok(Math.hypot(f.x - farGate.at[0], f.z - (farGate.at[1] - 6)) < 3, 'arrived in front of the far gate');
  f.x = farGate.at[0]; f.z = farGate.at[1];
  a.clear();
  await a.send({ t: 'act', a: 'goto', id: 'far-gate' });
  assert.equal(a.last('enter')?.world.place, 'world', `back home: ${JSON.stringify(a.last('err'))}`);
  const h = unit(env, a, a.code);
  assert.ok(Math.hypot(h.x - VALE_GATE.at[0], h.z - (VALE_GATE.at[1] + 6)) < 3, 'arrived in front of the Vale gate');
});

test('travel refuses: too far from the point, mid-fight; quests and shrines are world-wide; a friend elsewhere is in the same world', async () => {
  const env = await env2();
  const a = await env.player('Bea');
  const b = await env.player('Cal', { code: a.code });
  await a.send({ t: 'act', a: 'goto', id: 'vale-gate' });
  assert.match(a.last('err')?.msg || '', /Walk up to/);
  const u = unit(env, a, a.code); u.x = VALE_GATE.at[0]; u.z = VALE_GATE.at[1]; u.lastFight = room(env, a.code).world.t;
  await a.send({ t: 'act', a: 'goto', id: 'vale-gate' });
  assert.match(a.last('err')?.msg || '', /fighting/);
  u.lastFight = -999;
  await a.send({ t: 'act', a: 'goto', id: 'vale-gate' });
  assert.equal(a.last('enter').world.place, 'far');
  assert.ok(b.all('say').some(m => /travelled to Far Field/.test(m.text)), 'my friend is told where I went');
  // world-wide parts are the same objects in both rooms
  const home = room(env, a.code), far = room(env, `${a.code}~far`);
  for (const k of ['quests', 'flags', 'playerFlags', 'shrines', 'found']) assert.equal(home.ws[k], far.ws[k], `${k} shared`);
  far.ws.flags.push('test_flag');
  assert.ok(home.ws.flags.includes('test_flag'));
  // the world list counts both of us
  await b.send({ t: 'worlds' });
  const row = b.last('worlds').list.find(w => w.code === a.code);
  assert.equal(row.players, 2, 'two players in the world, in two regions');
  assert.ok(!b.last('worlds').list.some(w => String(w.code).includes('~')), 'region rooms are never listed as worlds');
});

test('a drop and a rejoin put you back in the region you were in; saving keeps the region and the shared quests', async () => {
  const env = await env2();
  const a = await env.player('Dee');
  const u = unit(env, a, a.code); u.x = VALE_GATE.at[0]; u.z = VALE_GATE.at[1];
  await a.send({ t: 'act', a: 'goto', id: 'vale-gate' });
  room(env, `${a.code}~far`).ws.flags.push('far_flag');
  a.close();
  env.run(1);
  const a2 = env.client('Dee2');
  await a2.send({ t: 'hello', v: 2 === 2 ? (await import('../../js/net/protocol.js')).PROTOCOL : 0, device: 'dev-dee-00000001' });
  assert.equal(a2.last('welcome').back, a.code, 'welcome back names the world, not the region room');
  await a2.send({ t: 'join', code: a.code, char: a.charId });
  assert.equal(a2.last('enter')?.world.place, 'far', 'back in the far region');
  // leave the world, let the rooms close, and come back from the saves
  await a2.send({ t: 'leave' });
  env.run(0.1); env.tick(60 * 60 * 1000); env.run(0.1);
  assert.ok(!env.hub.rooms.has(a.code) && !env.hub.rooms.has(`${a.code}~far`), 'both rooms put away');
  assert.ok(env.store.loadWorld(a.code).state.flags.includes('far_flag'), 'the far room wrote the shared flags into the world record');
  assert.ok(env.store.loadWorld(`${a.code}~far`), 'the region has its own record');
  const a3 = env.client('Dee3');
  await a3.send({ t: 'hello', v: (await import('../../js/net/protocol.js')).PROTOCOL, device: 'dev-dee-00000001' });
  await a3.send({ t: 'join', code: a.code, char: a.charId });
  assert.equal(a3.last('enter')?.world.place, 'far', 'the hero remembers its region across a reload');
  assert.ok(env.hub.rooms.get(a.code) == null || env.hub.rooms.get(a.code).ws.flags.includes('far_flag'));
});
