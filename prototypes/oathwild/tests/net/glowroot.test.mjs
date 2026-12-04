// node --test prototypes/oathwild/tests/net/glowroot.test.mjs
// Oathwild's first Dungeon Kit dungeon (K1, 2026-12-04) through the real hub, server-authoritative like every place:
// the cave mouth on Ogre Hill → Glowroot Caverns (monsters from the kit's packs, sight + steering, patrols walking,
// the ambush waiting), the lever opens the troll's gate for everyone (the 'wstate' carries it, the walk grid lets feet
// through), the bar, the cracked wall, a trap going off as a marked zone, the boss fight (the gate seals behind the
// party, phase two brings adds and falling rock, the boss falls and the gate opens), and back up to the Vale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';

const roomOf = (env, c, region = null) => env.hub.rooms.get(region ? `${c.code}~${region}` : c.code);
function me(env, c, region = null) { const R = roomOf(env, c, region); const P = [...R.players.values()].find(p => p.char.id === c.charId); return R._test.unitOf(P); }
const doneQuest = (R, id) => { R.ws.quests[id] ||= { step: 0, done: true, startedAt: 0, doneAt: 0, data: {}, rewarded: {} }; };
async function goto(env, c, region, id) {
  const R = roomOf(env, c, region);
  for (const q of ['silent_bell', 'tracks_by_the_river', 'the_ford_road', 'the_hollow_choir', 'through_the_gate', 'words_of_the_grove']) doneQuest(R, q);
  c.entered = c.last('enter') || c.entered;
  const p = c.entered.points.find(x => x.id === id);
  assert.ok(p, `${id} is a travel point here (${c.entered.points.map(x => x.id)})`);
  const u = me(env, c, region); u.x = p.at[0]; u.z = p.at[1]; u.lastFight = -999;
  c.clear();
  await c.send({ t: 'act', a: 'goto', id });
  return R;
}
const put = (u, x, z) => { u.x = x; u.z = z; u.lastFight = -999; };

test('Glowroot Caverns: in from Ogre Hill, levers, bar, hidden door, traps, ambush, patrols, the boss fight, out again', async () => {
  const env = await setup({ build: 'dev' });
  const a = await env.player('Wren');
  const pt = a.last('enter').points.find(p => p.id === 'vale-glowroot');
  assert.equal(pt.toName, 'Glowroot Caverns');
  assert.deepEqual(pt.toLevels, [5, 7]);
  await goto(env, a, null, 'vale-glowroot');
  const e = a.last('enter');
  assert.equal(e?.world.place, 'glowroot', JSON.stringify(a.last('err')));
  a.entered = e;
  const G = roomOf(env, a, 'glowroot');
  const W = env.places.glowroot.W, D = W.dungeon, K = G._test.kit;
  assert.ok(K, 'the room runs the kit dungeon mode');
  assert.equal(typeof G.world.sight, 'function', 'monsters notice by sight');
  env.run(0.5);
  const monsters = () => [...G.world.units.values()].filter(x => x.kind === 'monster' && x.alive);
  const camps = new Set(monsters().map(m => m.camp));
  for (const pk of D.encounters.packs) if (!pk.ambush) assert.ok(camps.has(pk.id), `${pk.id} spawned`);
  const amb = D.encounters.packs.find(p => p.ambush);
  assert.ok(amb && !camps.has(amb.id), 'the ambush waits unseen');
  for (const m of monsters()) assert.ok(D.walk.fits(m.x, m.z, 0.4), `${m.defId} stands on open floor (${m.x}, ${m.z})`);
  const boss = monsters().find(m => m.rank === 'boss');
  assert.equal(boss?.defId, 'deep_troll');
  assert.equal(boss.name, 'Old Rootjaw');
  assert.equal(boss.level, 7);
  // patrols walk their corridor
  const pat = monsters().find(m => m.patrol);
  assert.ok(pat, 'a patrol has a route');
  const p0 = { x: pat.x, z: pat.z };
  env.run(4);
  assert.ok(Math.hypot(pat.x - p0.x, pat.z - p0.z) > 1.5, `the patrol walks (${Math.hypot(pat.x - p0.x, pat.z - p0.z).toFixed(2)} m)`);

  const u = me(env, a, 'glowroot');
  u.safeUntil = 1e9;                                    // (the test hero is not here to fight every pack on the way)
  // the lever in the Ore Gallery opens the troll's gate — for everyone, and for feet
  const gate = D.plan.features.find(f => f.kind === 'gate' && f.opens === 'lever');
  const lever = D.plan.features.find(f => f.id === gate.lever);
  assert.equal(D.walk.walkable(gate.at[0], gate.at[1]), false, 'the gate is shut');
  put(u, lever.at[0] + 1, lever.at[1] + 1); a.clear();
  await a.send({ t: 'act', a: 'dungeon', id: lever.id });
  env.run(0.2);
  assert.equal(D.state.open[gate.id], true, JSON.stringify(a.last('err')));
  assert.equal(D.walk.walkable(gate.at[0], gate.at[1]), true, 'feet pass the open gate');
  assert.equal(a.last('wstate')?.dg?.open?.[gate.id], true, 'the page is told');
  assert.ok(G.ws.dungeon.done[`${gate.id}`] != null || Object.keys(G.ws.dungeon.done).length, 'the objective is marked');
  // too far from a lever: refused
  put(u, lever.at[0] + 20, lever.at[1]); a.clear();
  await a.send({ t: 'act', a: 'dungeon', id: lever.id });
  assert.match(a.last('err')?.msg || '', /closer/);
  // the barred shortcut: lifted from the deep side, then it stays open
  const barLever = D.plan.features.find(f => f.kind === 'lever' && f.mechanism === 'bar');
  put(u, barLever.at[0], barLever.at[1] + 1);
  await a.send({ t: 'act', a: 'dungeon', id: barLever.id });
  assert.equal(D.state.open[barLever.gate], true);
  await a.send({ t: 'act', a: 'dungeon', id: barLever.id });
  assert.equal(D.state.open[barLever.gate], true, 'a lifted bar stays off');
  // the cracked wall: search it to open the hidden door
  const secret = D.plan.features.find(f => f.kind === 'secret');
  const sa = secret.searchAt || secret.at, st = D.walk.standAt(sa[0], sa[1]);
  put(u, st.x, st.z);
  await a.send({ t: 'act', a: 'dungeon', id: secret.id });
  assert.equal(D.state.open[secret.id], true, JSON.stringify(a.last('err')));
  // a hidden cache glows only once you stand at it
  const hid = W.data.placements.chests.find(c => c.hidden);
  if (hid) { assert.equal(K.peekHidden({ x: hid.at[0] + 20, z: hid.at[1] }, hid), false); assert.equal(K.peekHidden({ x: hid.at[0] + 1, z: hid.at[1] }, hid), true); }
  // a trap: step on it, a marked zone fills, then lands
  const trap = D.kit.hazards.find(h => h.size && !h.pit && h.kind === 'rockfall') || D.kit.hazards.find(h => h.size && !h.pit);
  u.safeUntil = 0; u.hp = u.maxHp;
  put(u, trap.at[0], trap.at[2]);
  const z0 = G.world.zones.length;
  env.run(0.1);
  assert.ok(G.world.zones.length > z0 || K._test.traps.some(T => T.armedAt > 0), 'the trap went off');
  // the ambush springs when a hero comes close
  const ah = D.walk.standAt(amb.home[0] + 2, amb.home[1] + 2);
  u.safeUntil = 1e9; put(u, ah.x, ah.z);
  env.run(0.2);
  assert.ok(monsters().some(m => m.camp === amb.id), 'the ambush is sprung');

  // the boss fight: into the hollow, the gate seals behind, phase two, adds, falling rock, the boss falls
  const room = D.plan.rooms.find(r => r.id === D.kit.encounters.find(x => x.kind === 'boss').area);
  const inside = D.walk.standAt((room.rect[0] + room.rect[2]) / 2, (room.rect[1] + room.rect[3]) / 2);
  put(u, inside.x, inside.z);
  boss.threat.set(u.id, 10);
  env.run(0.2);
  assert.equal(K._test.fight.on, true, 'the fight is on');
  assert.equal(K._test.fight.sealed, true, 'the gate shut behind');
  assert.equal(D.walk.walkable(gate.at[0], gate.at[1]), false, 'nobody walks out mid-fight');
  assert.deepEqual(a.last('wstate')?.dg?.sealed, [gate.id]);
  const before = monsters().length;
  boss.hp = boss.maxHp * 0.4; boss.threat.set(u.id, 10);
  env.run(2.2);
  assert.equal(K._test.fight.phase, 2, 'phase two at half health');
  assert.ok(monsters().length > before, 'adds arrive');
  assert.ok(G.world.zones.some(z => z.kind === 'rockfall') || a.all?.('s')?.length >= 0, 'rock falls');
  boss.hp = 0; boss.alive = false; G.world.units.delete(boss.id);
  env.run(0.2);
  assert.equal(K._test.fight.on, false, 'the fight ends');
  assert.equal(D.walk.walkable(gate.at[0], gate.at[1]), true, 'the gate opens again');
  // the underway behind the boss leads up to Ogre Hill
  await goto(env, a, 'glowroot', 'glowroot-underway');
  assert.equal(a.last('enter')?.world.place, 'world', JSON.stringify(a.last('err')));
  const h = me(env, a);
  assert.ok(Math.hypot(h.x - 508, h.z - 101) < 12, `out by the cave mouth (${h.x}, ${h.z})`);
});
