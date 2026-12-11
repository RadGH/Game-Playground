// The arena through the real hub (fake sockets, memory store; lessons rule 35). Since owner report #296 (2026-12-10) the
// Grand Arena stands in Larkford: a hero in any world walks to the Arena Court → the bracket board → a match
// of five waves (each one out of every gate at once) → hand in at the Arena Master (owner 2026-11-28: no reward chest)
// → loot in the bag; a champion bout → the unique and the title; the arena record and a reward not yet handed in survive
// a save and a reload; a level-1 hero can start; the arena's own place, its four gates and its walls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { PROTOCOL, BTN } from '../../js/net/protocol.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';
import { botInput } from '../../js/rules/hero-ai.js';
import { onFloor } from '../../js/world/arena-place.js';

const input = (q, o = {}) => ({ t: 'in', q, mx: 0, mz: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1, h: false, ...o });

/** A hero in a new world (made through the world list like a player does), standing in the Arena Court by the Arena Master. */
async function arenaPlayer(env, name, { cls = 'warrior', code = null, char = null } = {}) {
  const c = env.client(name);
  await c.send({ t: 'hello', v: PROTOCOL, device: `dev-${name.toLowerCase()}-00000001` });
  if (char) c.charId = char;
  else { await c.send({ t: 'charNew', name, cls, background: 'farmhand', attributes: suggestedSpread(env.rules, classDef(env.rules, cls).primary.slice(0, 3)), look: { body: 'male' } }); c.charId = c.last('chars').made; }
  if (!code) { await c.send({ t: 'worldNew', name: `${name}'s world`, public: true }); code = c.last('worlds').made; }
  await c.send({ t: 'join', code, char: c.charId });
  c.code = code;
  const R = env.room(code), P = [...R.players.values()].find(p => p.char.id === c.charId), u = R._test.unitOf(P);
  const m = env.W.book.npcs.arena_master.at, i = R.players.size;
  const p = env.ground.standAt(m[0] - 3, m[1] - 2 + i * 1.2); u.x = p.x; u.z = p.z;
  env.run(0.2);
  return c;
}
const roomOf = (env, c) => env.room(c.code);
const meOf = (env, c) => { const R = roomOf(env, c); const P = [...R.players.values()].find(p => p.char.id === c.charId); return R._test.unitOf(P); };
/** Walk to the Arena Master, talk, pick the gold "hand in" answer → the reward window ('win' kind 'arenaReward'). */
async function handIn(env, c) {
  const u = meOf(env, c), at = c.last('arena').view.master;
  assert.ok(at, 'the view says where the Arena Master stands');
  u.x = at[0] + 1.5; u.z = at[1] + 1.5;
  await c.send({ t: 'act', a: 'talk', npc: 'arena_master' });
  const opt = c.last('win').options.find(o => o.id === 'arena-claim');
  assert.ok(opt && opt.kind === 'turnin', `the Arena Master offers the hand-in first, in gold (${JSON.stringify(c.last('win').options.map(o => o.id))})`);
  assert.equal(c.last('win').options[0].id, 'arena-claim');
  await c.send({ t: 'act', a: 'choose', npc: 'arena_master', option: 'arena-claim' });
  const w = c.last('win');
  assert.equal(w.kind, 'arenaReward', 'the reward window opens');
  return w;
}

/** Drive the hero through the protocol with the bot's own choices (move, aim, swing, roll), stepping the server. */
function fightFor(env, clients, seconds, until = () => false) {
  let q = 0;
  const steps = Math.round(seconds * 20);
  for (let i = 0; i < steps && !until(); i++) {
    for (const c of clients) {
      const R = roomOf(env, c), u = meOf(env, c);
      if (!u) continue;
      const bi = botInput(R.world, u, { basic: true, dodge: true, dodgeSkill: 1, keepIn: { x: env.W.arena.centre[0], z: env.W.arena.centre[1], r: env.W.arena.floor - 4 } });
      const d = bi.aim?.dir || [0, 0, 1];
      c.send(input(++q, { mx: bi.move?.x || 0, mz: bi.move?.z || 0, dx: d[0], dz: d[2], b: (bi.attack ? BTN.attack : 0) | (bi.dodge ? BTN.dodge : 0) }));
    }
    env.run(0.05);
  }
}

test('the arena in Larkford: a hero of any world stands in its court, the board shows nine brackets, its walls hold', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Ari');
  const enter = a.last('enter');
  assert.equal(enter.world.kind, 'world', 'an ordinary world (no separate arena map)');
  assert.equal(enter.world.place, 'world');
  assert.ok(!enter.points.some(p => p.toRegion === 'arena'), 'no travel to an arena map');
  const u = meOf(env, a), L = env.W.arena;
  assert.ok(!onFloor(L, u.x, u.z), `in the court, not on the sand (${u.x.toFixed(1)}, ${u.z.toFixed(1)})`);
  assert.ok(roomOf(env, a).arena, 'the world room runs the arena');
  await a.send({ t: 'act', a: 'arena-board' });
  const w = a.last('win');
  assert.equal(w.kind, 'arena');
  assert.equal(w.brackets.length, 9);
  assert.equal(w.brackets[0].mark, 'fair', 'a level-1 hero fits Novice (1-2)');
  assert.equal(w.brackets[3].mark, 'hard', 'Steel (4-6) is marked hard for level 1 …');
  assert.ok(w.brackets.every(b => b.first), '… and nothing is cleared yet');
  // the walls: walking out across the sand stops at the stands; the Heroes' Gate lets you through
  const G = env.ground, [cx, cz] = L.centre;
  let p = { x: cx, z: cz };
  for (let i = 0; i < 300; i++) p = G.settle(p, { x: p.x - 0.4, z: p.z });
  assert.ok(cx - p.x < L.cfg.wall.r && cx - p.x > L.floor - 3, `west wall stops at the sand's edge (${(cx - p.x).toFixed(1)} m out)`);
  p = { x: cx, z: cz };
  for (let i = 0; i < 400; i++) p = G.settle(p, { x: p.x, z: p.z - 0.4 });
  assert.ok(cz - p.z > L.cfg.outer.r + 3, `north through the Heroes' Gate to the court (${(cz - p.z).toFixed(1)} m out)`);
});

test('a level-1 hero wins the Novice bracket: five waves, each out of every gate at once, handed in at the Arena Master, its loot in the bag', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Bo');
  const R = roomOf(env, a), u = meOf(env, a);
  // a sturdier hero so the test is about the flow, not the dice (the balance sim judges the fight: tools/sim-arena.mjs)
  u.maxHp = u.hp = 5000;
  await a.send({ t: 'act', a: 'arena-start', bracket: 'b1' });
  env.run(0.2);
  assert.ok(R.arena.match, 'a match is on');
  assert.ok(onFloor(env.W.arena, u.x, u.z), 'walked onto the sand');
  env.run(9);
  const waves = () => a.all('arena').filter(m => m.event === 'wave');
  assert.equal(waves()[0]?.wave, 1, 'wave 1 called');
  const view = a.last('arena').view;
  assert.ok(view.state === 'wave' && view.of === 5 && view.left > 0, `the HUD numbers: ${JSON.stringify({ s: view.state, w: view.wave, of: view.of, left: view.left })}`);
  assert.ok(a.all('arena').some(m => m.event === 'pack' && m.gateName), 'a pack came through a named gate');
  // four gates in all (owner 2026-11-28): the Heroes' Gate + West, East and the Champions' Gate, which waves also use
  const L = env.W.arena;
  assert.equal(1 + L.gates.length + 1, 4, 'four gates in the wall');
  assert.deepEqual(L.spawnGates.map(g => g.id).sort(), ['champions', 'east', 'west'], 'waves come out of West, East and the Champions\' Gate');
  assert.equal(view.gates.length, 3, 'the HUD knows every gate monsters use');
  // the whole of wave 1 is out at once (owner 2026-11-28: "release all enemies of a wave at one time")
  assert.equal(R.arena.match.queue.length, 0, 'nothing of wave 1 is still waiting behind a gate');
  assert.equal(R.arena.match.alive.size, R.arena.match.plan.total, 'every monster of wave 1 is out');
  const spots = [...R.arena.match.alive].map(id => R.world.units.get(id)).map(m => [m.x, m.z]);
  assert.ok(spots.every((p, i) => spots.every((q, j) => i === j || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1.5)), 'no two monsters come out on the same spot');
  fightFor(env, [a], 900, () => a.all('arena').some(m => m.event === 'won' || m.event === 'lost'));
  const end = a.all('arena').find(m => m.event === 'won' || m.event === 'lost');
  assert.equal(end?.event, 'won', `won (waves seen: ${waves().map(w => w.wave).join(',')})`);
  assert.deepEqual(waves().map(w => w.wave), [1, 2, 3, 4, 5]);
  assert.ok(waves()[2].brute && waves()[4].boss, 'a brute in wave 3 and a boss in wave 5');
  const breather = env.rules.data.arena.match.breather;
  assert.ok(a.all('arena').some(m => m.event === 'breather' && m.seconds === breather), `a ${breather} s breather between waves`);
  // report #147: a match leaves no body to search — the reward is the only loot
  assert.ok(![...roomOf(env, a).world.containers.values()].some(c => c.kind === 'corpse' && Math.hypot(c.at[0] - env.W.arena.centre[0], c.at[1] - env.W.arena.centre[1]) < 60), `no searchable bodies after an arena match (${[...roomOf(env, a).world.containers.values()].filter(c => c.kind === 'corpse').map(c => c.monster + '@' + c.at.map(Math.round)).join(' ')})`);
  env.run(7);
  assert.ok(!onFloor(env.W.arena, u.x, u.z), 'back in the court');
  const rewards = a.last('arena').view.rewards;
  assert.equal(rewards.length, 1, 'one reward waits for me');
  assert.ok(!(a.all('s').at(-1).lb || []).some(x => x[3] === 'reward'), 'no reward box to open in the court (no chest)');
  // too far from the Arena Master: no window (heroes come back to the court beside him, so step away first)
  const at0 = a.last('arena').view.master, back = [u.x, u.z];
  // owner #239: after a match you come out by the Arena Master (where the reward is handed in), not by the shrine
  assert.ok(Math.hypot(u.x - at0[0], u.z - at0[1]) < 6, `back beside the Arena Master (${Math.hypot(u.x - at0[0], u.z - at0[1]).toFixed(1)} m)`);
  u.x = at0[0] + 25; u.z = at0[1];
  await a.send({ t: 'act', a: 'arena-claim' });
  assert.match(a.last('err').msg, /Arena Master/);
  [u.x, u.z] = back;
  const w = await handIn(env, a);
  assert.equal(w.wins.length, 1);
  assert.ok(w.wins[0].first, 'a first clear');
  const RW = env.rules.data.arena.rewards, want = RW.items + RW.firstItems;   // a first clear's count, from the data
  assert.ok(w.gold > 0 && w.items.length === want, `gold and ${want} items (${w.gold}, ${w.items.length})`);
  assert.ok(w.items.some(it => it.rarity !== 'normal'), 'a first clear holds a magic-or-better piece');
  const bag0 = a.last('me').char.bag.length, gold0 = a.last('me').char.gold;
  // one item with its own Take button (owner report #139), then Take all for the rest
  await a.send({ t: 'act', a: 'arena-take', box: w.items[1].box, item: w.items[1].id });
  env.run(0.1);
  assert.equal(a.last('me').char.bag.length, bag0 + 1, 'Take put that one item in my bag');
  assert.deepEqual(a.last('win').items.map(i => i.id), w.items.filter(i => i.id !== w.items[1].id).map(i => i.id), 'the reward window shows what is left');
  await a.send({ t: 'act', a: 'arena-all' });
  env.run(0.1);
  const me = a.last('me').char;
  assert.equal(me.bag.length, bag0 + want, 'the items are in my bag');
  assert.equal(me.gold, gold0 + w.gold, 'the gold is mine');
  assert.equal(me.arena.clears.b1, 1, 'the clear is on my hero');
  assert.equal(a.last('arena').view.rewards.length, 0, 'nothing more to hand in');
  await a.send({ t: 'act', a: 'talk', npc: 'arena_master' });
  assert.ok(!a.last('win').options.some(o => o.id === 'arena-claim'), 'the Arena Master no longer offers a hand-in');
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

test('rewards (owner 2026-11-28 hand-in; report #140): each hero sees only their own, several wins hand in together in one window, the counts are right', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Gil');
  const b = await arenaPlayer(env, 'Hal', { code: a.code });
  const ua = meOf(env, a), ub = meOf(env, b);
  ua.maxHp = ua.hp = ub.maxHp = ub.hp = 5000;
  await quickWin(env, a);
  await quickWin(env, a);
  let va = a.last('arena').view.rewards, vb = b.last('arena').view.rewards;
  assert.equal(va.length, 2, 'two wins, two rewards for me');
  assert.equal(vb.length, 2, 'and two for my friend');
  assert.ok(va.every(c => c.id.endsWith(a.charId)) && vb.every(c => c.id.endsWith(b.charId)), 'each list holds only that hero\'s rewards');
  // no chest is drawn in the court any more (and so no stray shadow where one stood: render/contact.js)
  assert.ok(!env.W.data.placements.props.some(p => p.reward || p.art?.startsWith('chest')), 'no chest props in the court');
  assert.ok(!('chestSpots' in env.W.arena), 'no chest spots in the layout');
  // one window for both wins
  let w = await handIn(env, a);
  assert.equal(w.wins.length, 2, 'both wins in one window');
  const RW = env.rules.data.arena.rewards;
  assert.equal(w.items.length, (RW.items + RW.firstItems) + RW.items, 'a first clear and a repeat: every item of both');
  assert.ok(w.gold === w.wins.reduce((t, x) => t + x.gold, 0), 'the gold of both together');
  // taking the gold alone empties no reward; Take all then empties both
  await a.send({ t: 'act', a: 'arena-gold' }); env.run(0.1);
  assert.equal(a.last('win').gold, 0, 'the gold is taken');
  assert.equal(a.last('win').wins.length, 2, 'both rewards still hold items');
  await a.send({ t: 'act', a: 'arena-all' }); env.run(0.1);
  w = a.last('win');
  assert.equal(w.items.length + w.gold, 0, 'everything taken');
  assert.equal(a.last('arena').view.rewards.length, 0, 'nothing more to hand in');
  // a third win: one new reward
  await quickWin(env, a);
  assert.equal(a.last('arena').view.rewards.length, 1, 'the new win waits to be handed in');
  assert.equal(b.last('arena').view.rewards.length, 3, 'my friend\'s three are untouched');
});

test('a party (owner 2026-11-27: "does arena mode work for multiplayer … scale … loot for each person"): three heroes join by code, all walk onto the sand, wave 1 brings more monsters than for one, a brute is tougher, and each hero gets their own reward', async () => {
  const wave1 = async n => {
    const env = await setup({ build: 'dev' });
    const a = await arenaPlayer(env, 'Ana');
    const others = [];
    for (let i = 1; i < n; i++) others.push(await arenaPlayer(env, `Ben${i}`, { code: a.code }));
    const R = roomOf(env, a);
    await a.send({ t: 'act', a: 'arena-start', bracket: 'b1' });
    env.run(9);
    const L = env.W.arena;
    for (const c of [a, ...others]) assert.ok(onFloor(L, meOf(env, c).x, meOf(env, c).z), `${n} heroes: everyone walked onto the sand`);
    assert.equal(R.arena.match.heroes.size, n, `${n} heroes in the match`);
    return { env, a, others, R, total: R.arena.match.plan.total };
  };
  const solo = await wave1(1), party = await wave1(3);
  assert.ok(party.total > solo.total, `wave 1: ${solo.total} monsters alone, ${party.total} for three`);
  const AR = await import('../../js/rules/arena.js');
  const k1 = AR.arenaScale(party.env.rules, 'champion', 1), k3 = AR.arenaScale(party.env.rules, 'champion', 3);
  assert.ok(k3.hp > k1.hp, 'a brute has more health for three');
  // the win: a reward for EACH hero, each one's own
  const { env, a, others, R } = party;
  for (let i = 0; i < 400 && R.arena.match && R.arena.match.state !== 'won'; i++) { await a.send({ t: 'devArena' }); env.run(0.5); }
  assert.equal(R.arena.match?.state, 'won');
  env.run(8);
  for (const c of [a, ...others]) {
    const mine = c.last('arena').view.rewards;
    assert.equal(mine.length, 1, `${c.charId}: one reward of my own`);
    assert.ok(mine[0].id.endsWith(c.charId));
  }
});

test('everyone down: back to the court, XP kept, no reward', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Cy');
  const R = roomOf(env, a), u = meOf(env, a);
  await a.send({ t: 'act', a: 'arena-start', bracket: 'b1' });
  env.run(12);
  const xp0 = u.char.xp;
  await a.send({ t: 'devDown' });          // (dev build) fall where you stand: the only hero in the match is down
  env.run(1);
  assert.ok(a.all('arena').some(m => m.event === 'lost'), 'lost');
  env.run(3);
  assert.ok(!u.downed && !onFloor(env.W.arena, u.x, u.z), 'standing again in the court');
  assert.ok(u.char.xp >= xp0, 'XP kept');
  assert.equal((a.last('arena').view.rewards || []).length, 0, 'no reward');
  assert.ok(!R.arena.match, 'the match is over');
  assert.ok(![...R.world.units.values()].some(m => m.kind === 'monster' && m.arena), 'its monsters are gone');
});

test('brackets open in order (D1): a new hero cannot start Silver ("Clear Steel first."); the board says so; a bracket already won stays open', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Lock');
  const R = roomOf(env, a), u = meOf(env, a);
  await a.send({ t: 'act', a: 'arena-start', bracket: 'b5' });
  env.run(1);
  assert.match(a.last('err')?.msg || '', /Clear Steel first/);
  assert.ok(!R.arena.match, 'no match started');
  await a.send({ t: 'act', a: 'arena-board' });
  const w = a.last('win');
  assert.equal(w.brackets[0].locked, null, 'Novice is open');
  assert.equal(w.brackets[1].locked, 'Clear Novice first.');
  // an old save that skipped ahead (cleared b1-b4 and b9): b9 and b5 open, b6-b8 locked
  u.char.arena = { clears: { b1: 1, b2: 1, b3: 1, b4: 1, b9: 1 } };
  await a.send({ t: 'act', a: 'arena-board' });
  const v = a.last('win');
  assert.deepEqual(v.brackets.map(b => !!b.locked), [false, false, false, false, false, true, true, true, false]);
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
  w = await handIn(env, a);
  assert.equal(w.wins[0].newTitle, 'Sand Runner');
  assert.equal(w.items[0]?.name, "Garran's Knuckle Shield");
  assert.ok(w.items[0].isUnique);
  await a.send({ t: 'act', a: 'arena-all' });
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

test('save and reload: the arena record (clears, firsts, champions, titles) is on the hero; a reward not yet handed in waits in the world', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Eli');
  const R = roomOf(env, a), u = meOf(env, a);
  const rec = u.char.arena;
  rec.clears.b1 = 2; rec.firsts.b1 = true; rec.beaten.push('garran'); rec.titles.push('Sand Runner'); rec.title = 'Sand Runner';
  u.maxHp = u.hp = 5000;
  await a.send({ t: 'act', a: 'arena-start', bracket: 'b1' });
  fightFor(env, [a], 900, () => a.all('arena').some(m => m.event === 'won'));
  env.run(7);
  const rewardId = a.last('arena').view.rewards[0].id;
  a.close();
  env.tick(200000); env.run(1);            // gone long enough to leave; the empty world is put away
  env.tick(200000); env.run(1);
  assert.ok(!env.hub.rooms.has(a.code), 'the world was saved and put away');
  const saved = env.store.loadPlayer('dev:dev-eli-00000001').chars.find(c => c.id === a.charId);
  assert.equal(saved.arena.clears.b1, 3);
  assert.deepEqual(saved.arena.beaten, ['garran']);
  assert.deepEqual(saved.arena.titles, ['Sand Runner']);
  assert.equal(saved.arena.title, 'Sand Runner');
  assert.ok(saved.arena.firsts.b1);
  assert.ok(env.store.loadWorld(a.code).state.arena.chests[a.charId]?.length === 1, 'the waiting reward is in the world save');
  const b = await arenaPlayer(env, 'Eli', { code: a.code, char: a.charId });
  assert.equal(b.last('enter').world.kind, 'world');
  env.run(1);
  const v = b.last('arena').view;
  assert.equal(v.rewards[0]?.id, rewardId, 'the reward still waits after the reload');
  const R2 = roomOf(env, b);
  const rw = await handIn(env, b);
  assert.ok(rw.items.length >= 2, 'with its items');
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

test('between matches in the court: the smith stocks weapons, mail and plate round MY level and repairs; the provisioner and the tanner sell their own goods (no class trainer, #297)', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Gus');
  const R = roomOf(env, a), u = meOf(env, a);
  u.char.gold = 5000;
  await a.send({ t: 'devXp', levels: 4 });
  const lv = (await (async () => { const P = [...R.players.values()][0]; return P.char; })());
  // level up four times as a warrior (the level-up window's own action)
  for (let i = 0; i < 4; i++) await a.send({ t: 'act', a: 'levelup', cls: 'warrior' });
  assert.equal(lv.level, 5, 'level 5 now');
  const smith = env.W.book.npcs.arena_smith;
  u.x = smith.at[0] + 1.5; u.z = smith.at[1];
  await a.send({ t: 'act', a: 'choose', npc: 'arena_smith', option: 'service:shop' });
  const shop = a.last('win');
  assert.equal(shop.kind, 'shop');
  assert.ok(shop.stock.length && shop.stock.every(s => s.item.ilvl >= 3 && s.item.ilvl <= 7), `stock round level 5 (${shop.stock.map(s => s.item.ilvl).join(',')})`);
  await a.send({ t: 'act', a: 'choose', npc: 'arena_smith', option: 'service:repair' });
  assert.equal(a.last('win').kind, 'repair');
  const tier = it => env.rules.data.items.armorBases[it.baseKey]?.tier;
  assert.ok(shop.stock.every(s => s.item.type === 'weapon' || ['medium', 'heavy'].includes(tier(s.item))), `the smith: weapons, mail and plate (${shop.stock.map(s => s.item.name).join(', ')})`);
  assert.ok(!env.W.book.npcs.arena_trainer, 'no class trainer in the court');
  for (const [id, ok] of [['arena_goods', it => it.type === 'weapon' || tier(it) === 'cloth' || it.type === 'accessory' || /ring|amulet|necklace|signet/.test(it.baseKey)], ['arena_tanner', it => /bow|javelin|quiver/.test(it.baseKey) || tier(it) === 'light']]) {
    const n = env.W.book.npcs[id]; u.x = n.at[0] + 1.5; u.z = n.at[1];
    await a.send({ t: 'act', a: 'choose', npc: id, option: 'service:shop' });
    const st = a.last('win');
    assert.equal(st.kind, 'shop', id);
    assert.ok(st.stock.length && st.stock.every(s => ok(s.item)), `${id}: its own goods (${st.stock.map(s => s.item.name).join(', ')})`);
  }
  await a.send({ t: 'act', a: 'choose', npc: 'arena_master', option: 'service:arena' });
  assert.match(a.last('err')?.msg || '', /Walk closer/, 'the Arena Master must be near to talk');
  const m = env.W.book.npcs.arena_master; u.x = m.at[0] + 1.5; u.z = m.at[1];
  await a.send({ t: 'act', a: 'choose', npc: 'arena_master', option: 'service:arena' });
  assert.equal(a.last('win').kind, 'arena', 'the Arena Master opens the board');
});

/** Win a champion bout fast (dev build: devArena downs the champion) and walk back to the court. */
async function quickChampion(env, a, id) {
  const R = roomOf(env, a);
  await a.send({ t: 'act', a: 'arena-start', champion: id });
  assert.ok(R.arena.match, `the bout with ${id} began (${JSON.stringify(a.last('err'))})`);
  for (let i = 0; i < 200 && R.arena.match && R.arena.match.state !== 'won'; i++) { if (R.arena.match.champUnit) await a.send({ t: 'devArena' }); env.run(0.5); }
  assert.equal(R.arena.match?.state, 'won', 'the bout was won');
  return R;
}

test('report #229: beat the 2nd champion → the ladder says Beaten, the 3rd opens after its bracket; the record saves; a line says what is next', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Gil');
  const u = meOf(env, a);
  u.char.arena.clears.b1 = 1; u.char.arena.clears.b2 = 1;
  await quickChampion(env, a, 'garran');
  env.run(8);
  await quickChampion(env, a, 'marra');
  assert.ok(a.all('say').some(m => /Next on the ladder: Tobiah/.test(m.text)), `a line names the next rank (${a.all('say').map(m => m.text).slice(-4)})`);
  env.run(8);
  await a.send({ t: 'act', a: 'arena-ladder' });
  let w = a.last('win');
  const by = id => w.champions.find(c => c.id === id);
  assert.ok(by('garran').beaten && by('marra').beaten, 'Garran and Marra show Beaten');
  assert.ok(!by('marra').open || by('marra').beaten, 'Marra is not "Ready" any more');
  assert.equal(w.rank, 2);
  assert.ok(!by('tobiah').open && /Silver|b3|bracket/i.test(by('tobiah').why), `Tobiah waits for his bracket: ${by('tobiah').why}`);
  u.char.arena.clears.b3 = 1;
  await a.send({ t: 'act', a: 'arena-ladder' });
  w = a.last('win');
  assert.ok(by('tobiah').open, 'with Silver won, Tobiah (rank 8) is ready');
  // saved on the hero
  a.close();
  env.tick(200000); env.run(1); env.tick(200000); env.run(1);
  const saved = env.store.loadPlayer('dev:dev-gil-00000001').chars.find(c => c.id === a.charId);
  assert.deepEqual(saved.arena.beaten, ['garran', 'marra']);
});

test('report #230: a champion\'s first win offers a pick of four (the unique + weapons of other kinds); Take keeps one, the rest go back; Take all never takes the offer', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Hal', { cls: 'mage' });
  const u = meOf(env, a);
  u.char.arena.clears.b1 = 1;
  await quickChampion(env, a, 'garran');
  env.run(8);
  let w = await handIn(env, a);
  const C = env.rules.data.arena.rewards.championChoice;
  const offer = w.items.filter(i => i.choice);
  assert.equal(offer.length, C.options, `${C.options} to pick from`);
  assert.equal(offer[0].name, "Garran's Knuckle Shield");
  assert.equal(new Set(offer.map(i => i.baseKey)).size, offer.length, 'all different');
  assert.ok(w.wins[0].choice, 'the win says it is a pick');
  const bag0 = a.last('me').char.bag.length, gold0 = a.last('me').char.gold;
  await a.send({ t: 'act', a: 'arena-all' });
  env.run(0.1);
  assert.equal(a.last('me').char.bag.length, bag0, 'Take all took none of the offer …');
  assert.ok(a.last('me').char.gold > gold0, '… only the gold');
  w = a.last('win');
  assert.equal(w.items.length, C.options, 'the offer still waits');
  const pick = w.items.find(i => i.baseKey !== 'shield');
  await a.send({ t: 'act', a: 'arena-take', box: pick.box, item: pick.id });
  env.run(0.1);
  const me = a.last('me').char;
  assert.equal(me.bag.length, bag0 + 1, 'one item in the bag');
  assert.ok(me.bag.some(i => i.id === pick.id), 'the one I picked');
  assert.equal(a.last('win').items.length, 0, 'the others went back');
  assert.equal(a.last('arena').view.rewards.length, 0, 'nothing more to hand in');
});

test('report #227: a beaten champion lying on the sand is never offered for Revive; a fallen friend is', async () => {
  const { revivable } = await import('../../js/client/play/revive.js');
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Ivo');
  meOf(env, a).char.arena.clears.b1 = 1;
  const R = await quickChampion(env, a, 'garran');
  const champ = [...R.world.units.values()].find(x => x.champion === 'garran');
  assert.ok(champ?.downed, 'Garran lies downed after the bout');
  const info = a.all('s').flatMap(x => x.add || []).filter(i => i.id === champ.id).at(-1);
  assert.ok(info && info.k === 'player' && info.champ === 'garran' && info.side === 'monsters', 'the client is told he is a champion on the other side');
  const me = meOf(env, a);
  assert.equal(revivable({ id: champ.id, downed: true, info }, { meId: me.id, side: 'heroes' }), false, 'no Revive for the champion');
  assert.equal(revivable({ id: 'p2', downed: true, info: { k: 'player', side: 'heroes' } }, { meId: me.id, side: 'heroes' }), true, 'Revive for a fallen friend');
  assert.equal(revivable({ id: me.id, downed: true, info: { k: 'player', side: 'heroes' } }, { meId: me.id, side: 'heroes' }), false, 'not yourself');
});

// owner report #296 (2026-12-10): the arena is in the open world, so co-op players can be in town and in a match at once
test('#296: a friend questing elsewhere in the Vale is not pulled onto the sand, sees no match panel, and gets none of its news', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Kai');
  const b = await env.player('Lia', { code: a.code });
  const R = roomOf(env, a), ub = [...R.players.values()].map(P => R._test.unitOf(P)).find(u => u.char.name === 'Lia');
  ub.x = -262; ub.z = -8;                        // in Larkford's market square, far from the arena
  env.run(0.5);
  meOf(env, a).maxHp = meOf(env, a).hp = 5000;
  b.clear();
  await a.send({ t: 'act', a: 'arena-start', bracket: 'b1' });
  env.run(9);
  assert.deepEqual([...R.arena.match.heroes], [meOf(env, a).id], 'only the hero at the arena is in the match');
  assert.ok(Math.hypot(ub.x + 262, ub.z + 8) < 3, 'my friend is still in the market');
  assert.ok(R.arena.match.alive.size > 0, 'wave 1 is out');
  assert.ok(!b.all('arena').some(m => m.event), 'no wave / pack news for my friend');
  assert.equal(b.last('arena')?.view?.state || 'idle', 'idle', 'my friend\'s panel stays idle');
  const ids = new Set(b.all('s').flatMap(s => (s.add || []).map(i => i.id)));
  assert.ok(![...R.arena.match.alive].some(id => ids.has(id)), 'the arena\'s monsters are not sent to someone across town');
  // camps fill as in any world (the arena runs beside them)
  assert.ok([...R.world.units.values()].some(u => u.kind === 'monster' && !u.arena), 'the Vale still has its own monsters');
});

test('#296: an old arena world opens as an ordinary world, its hero comes back in the Arena Court and its waiting reward is handed in there', async () => {
  const env = await setup({ build: 'dev' });
  const a = await arenaPlayer(env, 'Old');
  meOf(env, a).maxHp = meOf(env, a).hp = 5000;
  // a world saved before #296 as an arena world, with a reward waiting for this hero and the hero saved on the old map
  await quickWin(env, a);
  a.close(); env.tick(200000); env.run(1); env.tick(200000); env.run(1);
  const rec = env.store.loadWorld(a.code);
  rec.meta.kind = 'arena'; rec.state.at = { [a.charId]: [0, 122] };
  env.store.saveWorld(a.code, rec);
  const b = await env.client('Old2');
  await b.send({ t: 'hello', v: PROTOCOL, device: 'dev-old-00000001' });
  await b.send({ t: 'join', code: a.code, char: a.charId });
  assert.equal(b.last('enter')?.world.kind, 'world', 'it opens as a world');
  const R = env.room(a.code), u = R._test.unitOf([...R.players.values()][0]), m = env.W.book.npcs.arena_master.at;
  assert.ok(Math.hypot(u.x - m[0], u.z - m[1]) < 6, `back in the Arena Court by the Arena Master (${u.x.toFixed(1)}, ${u.z.toFixed(1)})`);
  env.run(1);
  assert.equal(b.last('arena').view.rewards.length, 1, 'the reward still waits');
  // a hero whose save says it stood in the old arena region of a world comes back in the court too
  const P = env.store.loadPlayer('dev:dev-old-00000001'); P.chars[0].where = { code: a.code, region: 'arena' };
  b.close(); env.tick(200000); env.run(1); env.tick(200000); env.run(1);
  env.store.savePlayer('dev:dev-old-00000001', P);
  const c = await env.client('Old3');
  await c.send({ t: 'hello', v: PROTOCOL, device: 'dev-old-00000001' });
  await c.send({ t: 'join', code: a.code, char: a.charId });
  assert.equal(c.last('enter')?.world.place, 'world');
  const R2 = env.room(a.code), u2 = R2._test.unitOf([...R2.players.values()][0]);
  assert.ok(Math.hypot(u2.x - m[0], u2.z - m[1]) < 6, 'from the old arena region: in the Arena Court');
});
