// node --test prototypes/oathwild/tests/net/ashfield.test.mjs
// The real regions through the real hub (owner 2026-11-27: "a graveyard map with catacombs underground … quests
// available when you travel to the graveyard map before actually entering the graveyard … one waypoint to the
// graveyard zone but can be multiple entrances"): the Vale's east road → Ashfield (arrive by the East Road, the
// hamlet's quests are offered), the collapsed grave is blocked until its quest opens it, the Crypt Gate → the
// Catacombs (monsters there, sight + steering on the sim), the stair up → back by the Crypt Gate, the East Road →
// home; a quest taken in Ashfield is in the log everywhere and no Ashfield person shows up in the Vale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';

const roomOf = (env, c, region = null) => env.hub.rooms.get(region ? `${c.code}~${region}` : c.code);
function me(env, c, region = null) { const R = roomOf(env, c, region); const P = [...R.players.values()].find(p => p.char.id === c.charId); return R._test.unitOf(P); }
async function goto(env, c, region, id) {
  const R = roomOf(env, c, region);
  // the East Road opens when the Vale's story is done (data/chapters.json points): these tests start past it
  if (id === 'vale-east-road') R.ws.quests.the_barrow_king ||= { step: 0, done: true, startedAt: 0, doneAt: 0, data: {}, rewarded: {} };
  c.entered = c.last('enter') || c.entered;              // the points of the place we are in (the box is cleared per travel)
  const p = c.entered.points.find(x => x.id === id);
  assert.ok(p, `${id} is a travel point here (${c.entered.points.map(x => x.id)})`);
  const u = me(env, c, region); u.x = p.at[0]; u.z = p.at[1]; u.lastFight = -999;
  c.clear();
  await c.send({ t: 'act', a: 'goto', id });
  return R;
}

test('Vale → Ashfield → the Catacombs → back: arrivals, points, the blocked shortcut, quests everywhere', async () => {
  const env = await setup({ build: 'dev' });
  const a = await env.player('Wren');
  // the Vale: the road out names where it goes and its levels
  const road = a.last('enter').points.find(p => p.id === 'vale-east-road');
  assert.equal(road.toName, 'Ashfield');
  assert.deepEqual(road.toLevels, [3, 8]);
  await goto(env, a, null, 'vale-east-road');
  let e = a.last('enter');
  assert.equal(e?.world.place, 'ashfield', JSON.stringify(a.last('err')));
  const ids = e.points.map(p => p.id);
  for (const id of ['east_road', 'crypt_gate', 'collapsed_grave']) assert.ok(ids.includes(id), `Ashfield has ${id}`);
  assert.deepEqual(e.points.find(p => p.id === 'collapsed_grave').needs, ['ashfield_shortcut_open'], 'the shortcut says what it needs');
  const u = me(env, a, 'ashfield');
  assert.ok(Math.hypot(u.x - 158, u.z - 27) < 4, `arrived by the East Road (${u.x}, ${u.z})`);
  // quests before the graveyard: the priest in the hamlet offers the Chapel Yard
  u.x = 128; u.z = 14;
  await a.send({ t: 'act', a: 'talk', npc: 'ash_priest' });
  await a.send({ t: 'act', a: 'choose', npc: 'ash_priest', option: 'offer:ash_chapel_yard' });
  await a.send({ t: 'act', a: 'choose', npc: 'ash_priest', option: 'accept:ash_chapel_yard' });
  assert.ok(roomOf(env, a, 'ashfield').ws.quests.ash_chapel_yard, `quest taken: ${JSON.stringify(a.last('err'))}`);
  // the collapsed grave is blocked until its quest wedges it open
  await goto(env, a, 'ashfield', 'collapsed_grave');
  assert.match(a.last('err')?.msg || '', /blocked/);
  // the Crypt Gate → the Catacombs
  await goto(env, a, 'ashfield', 'crypt_gate');
  e = a.last('enter');
  assert.equal(e?.world.place, 'catacombs', JSON.stringify(a.last('err')));
  const C = roomOf(env, a, 'catacombs');
  assert.equal(typeof C.world.sight, 'function', 'monsters in the dungeon notice by sight');
  assert.equal(typeof C.world.steer, 'function', 'and walk round walls');
  env.run(0.5);
  const monsters = [...C.world.units.values()].filter(x => x.kind === 'monster');
  assert.ok(monsters.length >= 20, `the Catacombs are full of the dead (${monsters.length})`);
  assert.ok(monsters.some(m => m.defId === 'the_sexton'), 'the Sexton waits in the old chapel');
  for (const m of monsters.slice(0, 40)) assert.ok(C._test.ground.walkable?.(m.x, m.z) ?? true, `${m.defId} stands on the floor`);
  // the quest from the hamlet is in the log down here too (one world book)
  assert.ok(C.ws.quests.ash_chapel_yard && C._test && roomOf(env, a, 'catacombs'));
  // the stair up → by the Crypt Gate
  await goto(env, a, 'catacombs', 'catacombs-main');
  assert.equal(a.last('enter')?.world.place, 'ashfield', JSON.stringify(a.last('err')));
  const g = me(env, a, 'ashfield');
  assert.ok(Math.hypot(g.x + 116, g.z + 70) < 12, `back up by the Crypt Gate (${g.x}, ${g.z})`);
  // the East Road home, arriving by the Vale's road out
  await goto(env, a, 'ashfield', 'east_road');
  assert.equal(a.last('enter')?.world.place, 'world', JSON.stringify(a.last('err')));
  const h = me(env, a);
  assert.ok(Math.hypot(h.x - 488, h.z - 20) < 12, `home by the Lark Road's end (${h.x}, ${h.z})`);
  // the Ashfield quest is in the world's quests, the Vale room knows it, and no Ashfield person stands in the Vale
  const V = roomOf(env, a);
  assert.ok(V.ws.quests.ash_chapel_yard);
  assert.ok(env.W.book.quests.ash_chapel_yard, 'the Vale\'s book knows the Ashfield quest');
  const { npcPresent } = await import('../../js/world/quests.js');
  assert.equal(npcPresent(env.W.book, V.ws, 'ash_priest'), false, 'the priest is not drawn in the Vale');
  assert.equal(npcPresent(env.places.ashfield.W.book, V.ws, 'ash_priest'), true, 'but he is in Ashfield');
});

test('the collapsed grave opens with its flag and leads into the Catacombs\' second level', async () => {
  const env = await setup({ build: 'dev' });
  const a = await env.player('Kit');
  await goto(env, a, null, 'vale-east-road');
  roomOf(env, a, 'ashfield').ws.flags.push('ashfield_shortcut_open');
  await goto(env, a, 'ashfield', 'collapsed_grave');
  assert.equal(a.last('enter')?.world.place, 'catacombs', JSON.stringify(a.last('err')));
  const u = me(env, a, 'catacombs');
  const D = env.places.catacombs.W.dungeon.plan;
  const shaft = D.entrances.find(x => x.id === 'collapsed');
  assert.ok(Math.hypot(u.x - shaft.at[0], u.z - shaft.at[1]) < 12, 'came down at the fallen grave');
});

test('open graves: a cache opens a loot window once per hero; a skeleton or a named dead climbs out; story graves are quest objects', async () => {
  const env = await setup({ build: 'dev' });
  const a = await env.player('Moss');
  await goto(env, a, null, 'vale-east-road');
  const G = env.places.ashfield.W.graveyard.openGraves;
  const by = o => G.find(g => g.outcome === o && !g.object);
  const u = me(env, a, 'ashfield');
  // a cache: the loot window, then "only dirt" the second time
  const cache = by('cache');
  u.x = cache.at[0] + 1; u.z = cache.at[1];
  a.clear();
  await a.send({ t: 'act', a: 'grave', id: cache.id });
  assert.ok(a.last('win') || a.box.some(m => m.t === 'win' || m.t === 'loot'), `a loot window: ${JSON.stringify(a.box.slice(-2))}`);
  a.clear();
  await a.send({ t: 'act', a: 'grave', id: cache.id });
  assert.ok(a.all('say').some(m => /Only dirt/.test(m.text)), 'dug once per hero');
  // a skeleton climbs out
  const R = roomOf(env, a, 'ashfield');
  const sk = by('skeleton');
  u.x = sk.at[0] + 1; u.z = sk.at[1];
  const before = [...R.world.units.values()].filter(x => x.kind === 'monster').length;
  await a.send({ t: 'act', a: 'grave', id: sk.id });
  assert.equal([...R.world.units.values()].filter(x => x.kind === 'monster').length, before + 1, 'one more monster');
  assert.ok(a.all('say').some(m => /claws its way out/.test(m.text)));
  // a named dead carries the buried one's name
  const nd = by('named');
  if (nd) {
    u.x = nd.at[0] + 1; u.z = nd.at[1];
    await a.send({ t: 'act', a: 'grave', id: nd.id });
    const risen = [...R.world.units.values()].find(x => x.name === nd.named.name);
    assert.ok(risen, `${nd.named.name} rose`);
  }
  // a story grave is the quest's (use), not a dig
  const story = G.find(g => g.object);
  await a.send({ t: 'act', a: 'grave', id: story.id });
  assert.match(a.last('err')?.msg || '', /nothing to dig/);
});
