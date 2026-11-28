// The arena through the real hub (fake sockets, memory store; lessons rule 35): New arena → the bracket board → a match
// of five waves → the reward chest → loot in the bag; a champion bout → the unique and the title; the arena record and
// an unopened chest survive a save and a reload; a level-1 hero can start; the arena's own place and walls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { PROTOCOL, BTN } from '../../js/net/protocol.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';
import { botInput } from '../../js/rules/hero-ai.js';
import { onFloor } from '../../js/world/arena-place.js';

const input = (q, o = {}) => ({ t: 'in', q, mx: 0, mz: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1, h: false, ...o });

/** A hero in a NEW ARENA (made through the world list like a player does). */
async function arenaPlayer(env, name, { cls = 'warrior', code = null, char = null } = {}) {
  const c = env.client(name);
  await c.send({ t: 'hello', v: PROTOCOL, device: `dev-${name.toLowerCase()}-00000001` });
  if (char) c.charId = char;
  else { await c.send({ t: 'charNew', name, cls, background: 'farmhand', attributes: suggestedSpread(env.rules, classDef(env.rules, cls).primary.slice(0, 3)), look: { body: 'male' } }); c.charId = c.last('chars').made; }
  if (!code) { await c.send({ t: 'worldNew', name: `${name}'s arena`, public: true, kind: 'arena' }); code = c.last('worlds').made; }
  await c.send({ t: 'join', code, char: c.charId });
  c.code = code;
  return c;
}
const roomOf = (env, c) => env.room(c.code);
const meOf = (env, c) => { const R = roomOf(env, c); const P = [...R.players.values()].find(p => p.char.id === c.charId); return R._test.unitOf(P); };

/** Drive the hero through the protocol with the bot's own choices (move, aim, swing, roll), stepping the server. */
function fightFor(env, clients, seconds, until = () => false) {
  let q = 0;
  const steps = Math.round(seconds * 20);
  for (let i = 0; i < steps && !until(); i++) {
    for (const c of clients) {
      const R = roomOf(env, c), u = meOf(env, c);
      if (!u) continue;
      const bi = botInput(R.world, u, { basic: true, dodge: true, dodgeSkill: 1, keepIn: { x: 0, z: 0, r: 50 } });
      const d = bi.aim?.dir || [0, 0, 1];
      c.send(input(++q, { mx: bi.move?.x || 0, mz: bi.move?.z || 0, dx: d[0], dz: d[2], b: (bi.attack ? BTN.attack : 0) | (bi.dodge ? BTN.dodge : 0) }));
    }
    env.run(0.05);
  }
}

test('New arena: its own place (the court, the walls), listed as an arena, the board shows nine brackets', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Ari');
  const enter = a.last('enter');
  assert.equal(enter.world.kind, 'arena', 'entered an arena');
  const u = meOf(env, a);
  assert.ok(!onFloor(env.arenaPlace.W.arena, u.x, u.z), `starts in the court, not on the sand (${u.x.toFixed(1)}, ${u.z.toFixed(1)})`);
  assert.ok(Math.hypot(u.x, u.z - 115) < 25, 'by the arena shrine');
  await a.send({ t: 'worlds' });
  const row = a.last('worlds').list.find(w => w.code === a.code);
  assert.equal(row.kind, 'arena', 'the world list says it is an arena');
  await a.send({ t: 'act', a: 'arena-board' });
  const w = a.last('win');
  assert.equal(w.kind, 'arena');
  assert.equal(w.brackets.length, 9);
  assert.equal(w.brackets[0].mark, 'fair', 'a level-1 hero fits Novice (1-2)');
  assert.equal(w.brackets[3].mark, 'hard', 'Steel (4-6) is marked hard for level 1 …');
  assert.ok(w.brackets.every(b => b.first), '… and nothing is cleared yet');
  // the walls: walking out across the sand stops at the stands; the Heroes' Gate lets you through
  const G = env.arenaPlace.ground;
  let p = { x: 0, z: 0 };
  for (let i = 0; i < 300; i++) p = G.settle(p, { x: p.x - 0.4, z: p.z });
  assert.ok(Math.abs(p.x) < 60.5 && Math.abs(p.x) > 57, `west wall stops at the sand's edge (${p.x.toFixed(1)})`);
  p = { x: 0, z: 0 };
  for (let i = 0; i < 400; i++) p = G.settle(p, { x: p.x, z: p.z + 0.4 });
  assert.ok(p.z > 100, `south through the Heroes' Gate to the court (${p.z.toFixed(1)})`);
});

test('a level-1 hero wins the Novice bracket: five waves through the gates, a reward chest in the court, its loot in the bag', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Bo');
  const R = roomOf(env, a), u = meOf(env, a);
  // a sturdier hero so the test is about the flow, not the dice (the balance sim judges the fight: tools/sim-arena.mjs)
  u.maxHp = u.hp = 5000;
  await a.send({ t: 'act', a: 'arena-start', bracket: 'b1' });
  env.run(0.2);
  assert.ok(R.arena.match, 'a match is on');
  assert.ok(onFloor(env.arenaPlace.W.arena, u.x, u.z), 'walked onto the sand');
  env.run(9);
  const waves = () => a.all('arena').filter(m => m.event === 'wave');
  assert.equal(waves()[0]?.wave, 1, 'wave 1 called');
  const view = a.last('arena').view;
  assert.ok(view.state === 'wave' && view.of === 5 && view.left > 0, `the HUD numbers: ${JSON.stringify({ s: view.state, w: view.wave, of: view.of, left: view.left })}`);
  assert.ok(a.all('arena').some(m => m.event === 'pack' && m.gateName), 'a pack came through a named gate');
  assert.ok(view.gates.length === 5, 'the HUD knows every gate (where they come from)');
  fightFor(env, [a], 900, () => a.all('arena').some(m => m.event === 'won' || m.event === 'lost'));
  const end = a.all('arena').find(m => m.event === 'won' || m.event === 'lost');
  assert.equal(end?.event, 'won', `won (waves seen: ${waves().map(w => w.wave).join(',')})`);
  assert.deepEqual(waves().map(w => w.wave), [1, 2, 3, 4, 5]);
  assert.ok(waves()[2].brute && waves()[4].boss, 'a brute in wave 3 and a boss in wave 5');
  const breather = env.rules.data.arena.match.breather;
  assert.ok(a.all('arena').some(m => m.event === 'breather' && m.seconds === breather), `a ${breather} s breather between waves`);
  // report #147: a match leaves no body to search — the reward chest is the only loot
  assert.ok(![...roomOf(env, a).world.containers.values()].some(c => c.kind === 'corpse'), 'no searchable bodies after an arena match');
  env.run(7);
  assert.ok(!onFloor(env.arenaPlace.W.arena, u.x, u.z), 'back in the court');
  const chests = a.last('arena').view.chests;
  assert.equal(chests.length, 1, 'one reward chest for me');
  // walk to it (the chest stands in the court) and open it
  u.x = chests[0].at[0] - 1; u.z = chests[0].at[1];
  await a.send({ t: 'act', a: 'loot-open', id: chests[0].id });
  const w = a.last('win');
  assert.equal(w.kind, 'arenaChest');
  assert.ok(w.first, 'a first clear');
  const RW = env.rules.data.arena.rewards, want = RW.items + RW.firstItems;   // a first clear's count, from the data
  assert.ok(w.gold > 0 && w.items.length === want, `gold and ${want} items (${w.gold}, ${w.items.length})`);
  assert.ok(w.items.some(it => it.rarity !== 'normal'), 'a first clear holds a magic-or-better piece');
  const bag0 = a.last('me').char.bag.length, gold0 = a.last('me').char.gold;
  // one item with its own Take button (owner report #139), then Take all for the rest
  await a.send({ t: 'act', a: 'loot-take', id: chests[0].id, item: w.items[1].id });
  env.run(0.1);
  assert.equal(a.last('me').char.bag.length, bag0 + 1, 'Take put that one item in my bag');
  assert.deepEqual(a.last('win').items.map(i => i.id), w.items.filter(i => i.id !== w.items[1].id).map(i => i.id), 'the chest window shows what is left');
  await a.send({ t: 'act', a: 'loot-all', id: chests[0].id });
  env.run(0.1);
  const me = a.last('me').char;
  assert.equal(me.bag.length, bag0 + want, 'the items are in my bag');
  assert.equal(me.gold, gold0 + w.gold, 'the gold is mine');
  assert.equal(me.arena.clears.b1, 1, 'the clear is on my hero');
  assert.equal(a.last('arena').view.chests.length, 0, 'the empty chest is gone');
});

/** Win a bracket match fast (dev build: devArena clears what is out, wave after wave) and walk back to the court. */
async function quickWin(env, a, bracket = 'b1') {
  const R = roomOf(env, a);
  await a.send({ t: 'act', a: 'arena-start', bracket });
  for (let i = 0; i < 400 && R.arena.match && R.arena.match.state !== 'won'; i++) { await a.send({ t: 'devArena' }); env.run(0.5); }
  assert.equal(R.arena.match?.state, 'won', 'the match was won');
  env.run(8);
  assert.ok(!R.arena.match, 'back in the court');
}

test('reward chests (owner report #140): each hero sees only their own, every waiting chest has its own spot and opens, the counts are right', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Gil');
  const b = await arenaPlayer(env, 'Hal', { code: a.code });
  const ua = meOf(env, a), ub = meOf(env, b);
  ua.maxHp = ua.hp = ub.maxHp = ub.hp = 5000;
  await quickWin(env, a);
  await quickWin(env, a);
  let va = a.last('arena').view.chests, vb = b.last('arena').view.chests;
  assert.equal(va.length, 2, 'two wins, two chests for me');
  assert.equal(vb.length, 2, 'and two for my friend');
  assert.ok(va.every(c => c.id.endsWith(a.charId)) && vb.every(c => c.id.endsWith(b.charId)), 'each list holds only that hero\'s chests');
  // the drawn chests: the court has one chest spot per `chestSpots` entry, drawn hidden (render/world.js rewardMeshes);
  // arena-ui.js shows a spot only while one of MY chests stands there — so the spots must be the chest spots
  const L = env.arenaPlace.W.arena, props = env.arenaPlace.W.data.placements.props.filter(p => p.reward);
  assert.deepEqual(props.map(p => p.at), L.chestSpots, 'a hidden reward-chest prop on every chest spot, nothing else drawn there');
  assert.ok(!env.arenaPlace.W.data.placements.props.some(p => p.art?.startsWith('chest') && !p.reward), 'no always-drawn chest in the court');
  assert.notDeepEqual(va[0].at, va[1].at, 'my two chests stand on different spots');
  // what the snapshot lists to use (lb) is mine only
  const lbA = a.all('s').at(-1).lb || [];
  assert.ok(lbA.filter(x => x[3] === 'reward').every(x => x[0].endsWith(a.charId)), 'I can only use my own chests');
  // open the first, empty it: the window says one more waits; then a third win takes a FREE spot (not the second's)
  ua.x = va[0].at[0] - 1; ua.z = va[0].at[1];
  await a.send({ t: 'act', a: 'loot-open', id: va[0].id });
  await a.send({ t: 'act', a: 'loot-all', id: va[0].id }); env.run(0.1);
  assert.equal(a.last('win').left, 1, 'one more chest by the board (not counting the one just emptied)');
  await quickWin(env, a);
  va = a.last('arena').view.chests;
  assert.equal(va.length, 2, 'the second chest and the new one');
  assert.notDeepEqual(va[0].at, va[1].at, 'the new chest does not stack on the one still waiting');
  // each waiting chest opens
  for (const c of va) {
    ua.x = c.at[0] - 1; ua.z = c.at[1];
    await a.send({ t: 'act', a: 'loot-open', id: c.id });
    assert.equal(a.last('win').kind, 'arenaChest', `chest ${c.id} opens`);
    await a.send({ t: 'act', a: 'loot-all', id: c.id }); env.run(0.1);
  }
  assert.equal(a.last('win').left, 0, 'no more chests');
  assert.equal(a.last('arena').view.chests.length, 0, 'all opened');
  assert.equal(b.last('arena').view.chests.length, 3, 'my friend\'s three are untouched');
});

test('a party (owner 2026-11-27: "does arena mode work for multiplayer … scale … loot for each person"): three heroes join by code, all walk onto the sand, wave 1 brings more monsters than for one, a brute is tougher, and each hero gets their own chest', async () => {
  const wave1 = async n => {
    const env = await setup({ build: 'dev' });
    const a = await arenaPlayer(env, 'Ana');
    const others = [];
    for (let i = 1; i < n; i++) others.push(await arenaPlayer(env, `Ben${i}`, { code: a.code }));
    const R = roomOf(env, a);
    await a.send({ t: 'act', a: 'arena-start', bracket: 'b1' });
    env.run(9);
    const L = env.arenaPlace.W.arena;
    for (const c of [a, ...others]) assert.ok(onFloor(L, meOf(env, c).x, meOf(env, c).z), `${n} heroes: everyone walked onto the sand`);
    assert.equal(R.arena.match.heroes.size, n, `${n} heroes in the match`);
    return { env, a, others, R, total: R.arena.match.plan.total };
  };
  const solo = await wave1(1), party = await wave1(3);
  assert.ok(party.total > solo.total, `wave 1: ${solo.total} monsters alone, ${party.total} for three`);
  const AR = await import('../../js/rules/arena.js');
  const k1 = AR.arenaScale(party.env.rules, 'champion', 1), k3 = AR.arenaScale(party.env.rules, 'champion', 3);
  assert.ok(k3.hp > k1.hp, 'a brute has more health for three');
  // the win: a chest for EACH hero, each one's own
  const { env, a, others, R } = party;
  for (let i = 0; i < 400 && R.arena.match && R.arena.match.state !== 'won'; i++) { await a.send({ t: 'devArena' }); env.run(0.5); }
  assert.equal(R.arena.match?.state, 'won');
  env.run(8);
  for (const c of [a, ...others]) {
    const mine = c.last('arena').view.chests;
    assert.equal(mine.length, 1, `${c.charId}: one chest of my own`);
    assert.ok(mine[0].id.endsWith(c.charId));
  }
});

test('everyone down: back to the court, XP kept, no chest', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Cy');
  const R = roomOf(env, a), u = meOf(env, a);
  await a.send({ t: 'act', a: 'arena-start', bracket: 'b9' });
  env.run(12);
  const xp0 = u.char.xp;
  await a.send({ t: 'devDown' });          // (dev build) fall where you stand: the only hero in the match is down
  env.run(1);
  assert.ok(a.all('arena').some(m => m.event === 'lost'), 'lost');
  env.run(3);
  assert.ok(!u.downed && !onFloor(env.arenaPlace.W.arena, u.x, u.z), 'standing again in the court');
  assert.ok(u.char.xp >= xp0, 'XP kept');
  assert.equal((a.last('arena').view.chests || []).length, 0, 'no chest');
  assert.ok(!R.arena.match, 'the match is over');
  assert.ok(![...R.world.units.values()].some(m => m.kind === 'monster'), 'its monsters are gone');
});

test('champion bout: Garran (rank 10) after Novice — his unique, the title on my name, the next rank; the ladder asks for the bracket first', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Dee');
  const R = roomOf(env, a), u = meOf(env, a);
  await a.send({ t: 'act', a: 'arena-ladder' });
  let w = a.last('win');
  assert.equal(w.kind, 'ladder');
  assert.equal(w.champions.length, 10);
  assert.equal(w.champions[0].name, 'Garran Ashcroft');
  assert.equal(w.champions.at(-1).epithet, 'the Grand Champion');
  assert.ok(!w.champions[0].open && /Novice/.test(w.champions[0].why), `locked until Novice is won: ${w.champions[0].why}`);
  await a.send({ t: 'act', a: 'arena-start', champion: 'garran' });
  assert.match(a.last('err').msg, /Novice/);
  u.char.arena.clears.b1 = 1;                       // (as if the bracket were won: the test above plays that)
  u.maxHp = u.hp = 5000;
  await a.send({ t: 'act', a: 'arena-start', champion: 'garran' });
  env.run(9);
  const champ = [...R.world.units.values()].find(x => x.champion === 'garran');
  assert.ok(champ, 'Garran walked out');
  assert.equal(champ.kind, 'player', 'a champion is built like a hero …');
  assert.equal(champ.side, 'monsters', '… on the other side');
  const s = a.all('s').at(-1);
  assert.ok((s.add || []).length || a.all('s').some(x => (x.add || []).some(i => i.champ === 'garran' && i.look)), 'drawn as a hero (look + gear) for the client');
  fightFor(env, [a], 300, () => a.all('arena').some(m => m.event === 'won' || m.event === 'lost'));
  assert.ok(a.all('s').flatMap(x => x.ev || []).some(e => e.t === 'windup' && e.who === champ.id && e.special), 'his big blows come with a red mark (a tell)');
  assert.equal(a.all('arena').find(m => m.event === 'won' || m.event === 'lost')?.event, 'won');
  env.run(7);
  const chest = a.last('arena').view.chests[0];
  u.x = chest.at[0] - 1; u.z = chest.at[1];
  await a.send({ t: 'act', a: 'loot-open', id: chest.id });
  w = a.last('win');
  assert.equal(w.kind, 'arenaChest');
  assert.equal(w.newTitle, 'Sand Runner');
  assert.equal(w.items[0]?.name, "Garran's Knuckle Shield");
  assert.ok(w.items[0].isUnique);
  await a.send({ t: 'act', a: 'loot-all', id: chest.id });
  env.run(0.2);
  const me = a.last('me').char;
  assert.deepEqual(me.arena.beaten, ['garran']);
  assert.equal(me.arena.title, 'Sand Runner');
  assert.ok(a.all('s').some(x => (x.add || []).some(i => i.id === u.id && i.ti === 'Sand Runner')), 'the title rides with my name');
  await a.send({ t: 'act', a: 'arena-ladder' });
  w = a.last('win');
  assert.ok(w.champions[0].beaten && w.champions[1].name === 'Marra Quill' && /Bronze/.test(w.champions[1].why), 'next rank: Marra, after Bronze');
  // titles can be switched off and on
  await a.send({ t: 'act', a: 'arena-title', title: '' });
  assert.equal(a.last('win').title, '');
  await a.send({ t: 'act', a: 'arena-title', title: 'Sand Runner' });
  assert.equal(a.last('win').title, 'Sand Runner');
});

test('save and reload: the arena record (clears, firsts, champions, titles) is on the hero; an unopened chest waits in the world', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Eli');
  const R = roomOf(env, a), u = meOf(env, a);
  const rec = u.char.arena;
  rec.clears.b1 = 2; rec.firsts.b1 = true; rec.beaten.push('garran'); rec.titles.push('Sand Runner'); rec.title = 'Sand Runner';
  u.maxHp = u.hp = 5000;
  await a.send({ t: 'act', a: 'arena-start', bracket: 'b1' });
  fightFor(env, [a], 900, () => a.all('arena').some(m => m.event === 'won'));
  env.run(7);
  const chestId = a.last('arena').view.chests[0].id;
  a.close();
  env.tick(200000); env.run(1);            // gone long enough to leave; the empty world is put away
  env.tick(200000); env.run(1);
  assert.ok(!env.hub.rooms.has(a.code), 'the arena was saved and put away');
  const saved = env.store.loadPlayer('dev:dev-eli-00000001').chars.find(c => c.id === a.charId);
  assert.equal(saved.arena.clears.b1, 3);
  assert.deepEqual(saved.arena.beaten, ['garran']);
  assert.deepEqual(saved.arena.titles, ['Sand Runner']);
  assert.equal(saved.arena.title, 'Sand Runner');
  assert.ok(saved.arena.firsts.b1);
  assert.ok(env.store.loadWorld(a.code).state.arena.chests[a.charId]?.length === 1, 'the unopened chest is in the world save');
  const b = await arenaPlayer(env, 'Eli', { code: a.code, char: a.charId });
  assert.equal(b.last('enter').world.kind, 'arena');
  env.run(1);
  const v = b.last('arena').view;
  assert.equal(v.chests[0]?.id, chestId, 'the chest is still there after the reload');
  const R2 = roomOf(env, b), u2 = meOf(env, b);
  u2.x = v.chests[0].at[0] - 1; u2.z = v.chests[0].at[1];
  await b.send({ t: 'act', a: 'loot-open', id: chestId });
  assert.equal(b.last('win').kind, 'arenaChest');
  assert.ok(b.last('win').items.length >= 2, 'with its items');
  assert.ok(R2 !== R, 'a fresh room');
});

test('an arena hero is the same hero in the open world: level, gold and title carry over', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Fen');
  const u = meOf(env, a);
  u.char.gold = 777; u.char.arena.titles.push('Sand Runner'); u.char.arena.title = 'Sand Runner';
  await a.send({ t: 'leave' });
  await a.send({ t: 'worldNew', name: 'Fen world', public: false });
  const code = a.last('worlds').made;
  await a.send({ t: 'join', code, char: a.charId });
  assert.equal(a.last('enter').world.kind, 'world');
  assert.equal(a.last('enter').char.gold, 777);
  env.run(0.3);
  assert.ok(a.all('s').some(x => (x.add || []).some(i => i.ti === 'Sand Runner')), 'the title shows in the open world too');
});

test('between matches in the court: the smith stocks round MY level, repairs; the class trainer sells a respec beside him', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Gus');
  const R = roomOf(env, a), u = meOf(env, a);
  u.char.gold = 5000;
  await a.send({ t: 'devXp', levels: 4 });
  const lv = (await (async () => { const P = [...R.players.values()][0]; return P.char; })());
  // level up four times as a warrior (the level-up window's own action)
  for (let i = 0; i < 4; i++) await a.send({ t: 'act', a: 'levelup', cls: 'warrior' });
  assert.equal(lv.level, 5, 'level 5 now');
  const smith = env.arenaPlace.W.book.npcs.arena_smith;
  u.x = smith.at[0] + 1.5; u.z = smith.at[1];
  await a.send({ t: 'act', a: 'choose', npc: 'arena_smith', option: 'service:shop' });
  const shop = a.last('win');
  assert.equal(shop.kind, 'shop');
  assert.ok(shop.stock.length && shop.stock.every(s => s.item.ilvl >= 3 && s.item.ilvl <= 7), `stock round level 5 (${shop.stock.map(s => s.item.ilvl).join(',')})`);
  await a.send({ t: 'act', a: 'choose', npc: 'arena_smith', option: 'service:repair' });
  assert.equal(a.last('win').kind, 'repair');
  const tr = env.arenaPlace.W.book.npcs.arena_trainer;
  u.x = tr.at[0] + 2; u.z = tr.at[1] + 3;
  await a.send({ t: 'act', a: 'choose', npc: 'arena_trainer', option: 'service:respec' });
  assert.equal(a.last('win').kind, 'respec');
  const gold0 = u.char.gold;
  await a.send({ t: 'act', a: 'respec', kind: 'points' });
  assert.ok(u.char.gold < gold0, `paid for the respec (${gold0} → ${u.char.gold})`);
  await a.send({ t: 'act', a: 'choose', npc: 'arena_master', option: 'service:arena' });
  assert.match(a.last('err')?.msg || '', /Walk closer/, 'the Arena Master must be near to talk');
  const m = env.arenaPlace.W.book.npcs.arena_master; u.x = m.at[0] + 1.5; u.z = m.at[1];
  await a.send({ t: 'act', a: 'choose', npc: 'arena_master', option: 'service:arena' });
  assert.equal(a.last('win').kind, 'arena', 'the Arena Master opens the board');
});
