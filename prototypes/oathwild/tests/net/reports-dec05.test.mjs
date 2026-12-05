// Owner reports 2026-12-05 through the real hub (fake sockets): #265 "You can level up" said once — not on every kill
// while the level waits (the unit frame's up-arrow shows it); #267 a named foe killed before its quest is counted when
// the quest is taken (the world's history, shared by every region room of the world, saved with it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { BTN } from '../../js/net/protocol.js';
import { xpToReach, levelCap } from '../../js/rules/levels.js';

const input = (q, o = {}) => ({ t: 'in', q, mx: 0, mz: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1, h: false, ...o });
const meOf = (env, c) => { const R = env.room(c.code); const P = R.players.get([...R.players.keys()].find(k => R.players.get(k).char.id === c.charId)); return { P, u: R._test.unitOf(P) }; };

/** Put monster `def` (or the first monster) in front of the hero at 1 hp and swing until it dies. */
function killOne(env, a, R, u, pick) {
  const m = [...R.world.units.values()].find(x => x.kind === 'monster' && x.alive !== false && pick(x));
  assert.ok(m, 'a monster to kill');
  m.x = u.x; m.z = u.z - 1.5; m.home = { x: m.x, z: m.z }; m.hp = 1; u.safeUntil = 0;
  let q = 0;
  env.run(1.5, () => a.send(input(++q, { dx: 0, dz: -1, b: BTN.attack })));
  assert.ok(!R.world.units.has(m.id), `${m.defId} died`);
  env.run(1.2);                                  // out of the fight, wounds or not
  return m;
}
const levelSays = a => a.all('say').filter(s => /level up/i.test(s.text)).length;

test('#265 "You can level up" is said once, when the level is earned — not on every kill after', async () => {
  const env = await setup();
  const a = await env.player('Lev');
  const R = env.room(a.code);
  const { P, u } = meOf(env, a);
  // the owner's case: XP one short of the cap (every level earned, none put into a class yet)
  P.char.xp = xpToReach(env.rules, levelCap(env.rules)) - 1;
  killOne(env, a, R, u, m => m.defId === 'vale_wolf');
  assert.equal(levelSays(a), 1, 'told once when the level came');
  assert.ok(a.last('me').pending >= 1, 'the level waits (the unit frame shows the arrow from me.pending)');
  // more kills at the XP cap while the levels wait: no more chat lines
  for (let i = 0; i < 2; i++) killOne(env, a, R, u, m => m.defId === 'vale_wolf' || m.level <= 3);
  assert.equal(levelSays(a), 1, 'no repeat while the level waits: ' + JSON.stringify({ pending: a.last('me').pending, xp: a.last('me').char.xp, says: a.all('say').map(s => s.text) }));
});

test('#267 the Bandit Chief killed before The Ford Road is taken: the quest counts him at once', async () => {
  const env = await setup();
  const a = await env.player('Dia');
  const R = env.room(a.code);
  const { u } = meOf(env, a);
  for (const id of ['silent_bell', 'tracks_by_the_river']) R.ws.quests[id] = { step: 9, done: true, startedAt: 0, doneAt: 0, data: {}, rewarded: {} };
  const chief = [...R.world.units.values()].find(x => x.kind === 'monster' && x.defId === 'bandit_chief');
  assert.ok(chief, 'the chief is at his camp');
  killOne(env, a, R, u, m => m === chief);
  assert.ok(R.ws.history.kills.bandit_chief >= 1, 'the world remembers the kill');
  assert.equal(R.ws.quests.the_ford_road, undefined);
  // the hub's world family holds the same history object (every region room of this world sees it)
  assert.equal(env.hub.families?.get?.(a.code)?.history ?? R.ws.history, R.ws.history);
  // take the quest from Captain Edda, the way a player does
  const giver = env.W.book.npcs[env.W.book.quests.the_ford_road.giver];
  u.x = giver.at[0]; u.z = giver.at[1] + 2;
  await a.send({ t: 'act', a: 'talk', npc: giver.id });
  const offer = a.last('win').options.find(o => o.id === 'offer:the_ford_road');
  assert.ok(offer, 'offered: ' + JSON.stringify(a.last('win').options.map(o => o.id)));
  await a.send({ t: 'act', a: 'choose', npc: giver.id, option: offer.id });
  const acc = a.last('win').options.find(o => o.kind === 'accept');
  await a.send({ t: 'act', a: 'choose', npc: giver.id, option: acc.id });
  env.run(0.2);
  assert.equal(R.ws.quests.the_ford_road.step, 1, 'the chief step is already done');
  assert.ok(a.all('say').some(s => /already done before/.test(s.text)), 'the chat says so');
  // the ledger can be found now; the wstate tells the page which loose quest items are taken
  assert.ok(Array.isArray(a.last('wstate').took));
});
