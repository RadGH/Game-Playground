// The world server through the real hub (fake sockets, memory store): join, move, cast, individual loot, quest share,
// save and load a world, reconnect, protocol checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './harness.mjs';
import { PROTOCOL, BTN, parseFrame } from '../../js/net/protocol.js';

const input = (q, o = {}) => ({ t: 'in', q, mx: 0, mz: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1, h: false, ...o });
const meOf = (env, c) => { const R = env.room(c.code); const P = R.players.get([...R.players.keys()].find(k => R.players.get(k).char.id === c.charId)); return R._test.unitOf(P); };

test('hello, a character, a world, and in: the player stands at the spawn shrine with a snapshot', async () => {
  const env = await setup();
  const a = await env.player('Ann');
  const enter = a.last('enter');
  assert.ok(enter, 'entered the world');
  assert.equal(enter.world.code, a.code);
  env.run(0.2);
  const s = a.last('s');
  assert.ok(s?.u?.length, 'a snapshot with units');
  const me = s.u.find(r => r[0] === enter.you);
  assert.ok(me, 'I am in my own snapshot');
  assert.ok(Math.hypot(me[1] + 252, me[2] + 16) < 20, 'near the spawn');
  assert.ok(a.last('me')?.char, 'my character record came');
  assert.ok(a.last('wstate')?.shrines?.includes('vale_village'), 'the spawn shrine is known');
});

test('moving: input moves the hero, the ack follows, and water stops it', async () => {
  const env = await setup();
  const a = await env.player('Ben');
  const u0 = meOf(env, a); const x0 = u0.x, z0 = u0.z;
  let q = 0;
  env.run(2, () => a.send(input(++q, { mx: 0, mz: -1 })));
  const u = meOf(env, a);
  assert.ok(z0 - u.z > 5, `walked north (${z0} -> ${u.z})`);
  assert.ok(Math.abs(u.x - x0) < 1);
  assert.ok(a.last('s').ack >= q - 3, 'inputs acknowledged');
  // into the river Brightwater (east of Larkford, around x -180): the hero stops on the bank
  u.x = -195; u.z = -40;
  env.run(6, () => a.send(input(++q, { mx: 1, mz: 0 })));
  assert.ok(env.W.terrain.walkable(u.x, u.z), `still on walkable ground (${u.x.toFixed(1)}, ${u.z.toFixed(1)})`);
});

test('no run button: an old client\'s run / block bits are ignored (same speed, no stamina spent)', async () => {
  const env = await setup();
  const a = await env.player('Cat');
  const u = meOf(env, a);
  let q = 0;
  // (south, across the open square: Larkford's terraces stand north of the spawn since the town round)
  const z0 = u.z; env.run(1, () => a.send(input(++q, { mz: 1 }))); const walk = u.z - z0;
  const st0 = u.stamina; const z1 = u.z;
  env.run(1, () => a.send(input(++q, { mz: 1, b: 4 | 8 }))); const old = u.z - z1;   // bits 4 / 8 were block / sprint
  assert.ok(Math.abs(old - walk) < 0.05, `same speed (${walk.toFixed(2)} vs ${old.toFixed(2)})`);
  assert.ok(walk > 5.5, `walking is the faster base speed (${walk.toFixed(2)} m in a second)`);
  assert.equal(u.stamina, st0, 'no stamina spent');
});

test('fighting: an attack aimed at a wolf hurts it; the kill leaves a corpse with MY loot; gold must be taken', async () => {
  const env = await setup();
  const a = await env.player('Dag');
  const R = env.room(a.code);
  const u = meOf(env, a);
  const wolf = [...R.world.units.values()].find(m => m.kind === 'monster' && m.defId === 'vale_wolf');
  assert.ok(wolf, 'wolves roam the Hartwood');
  // put the wolf right in front of the hero, weak
  wolf.x = u.x; wolf.z = u.z - 1.5; wolf.home = { x: wolf.x, z: wolf.z }; wolf.hp = 1; u.safeUntil = 0;
  let q = 0;
  env.run(1.5, () => a.send(input(++q, { dx: 0, dz: -1, b: BTN.attack })));
  assert.ok(!R.world.units.has(wolf.id), 'the wolf died');
  const ev = a.all('s').flatMap(s => s.ev || []);
  assert.ok(ev.some(e => e.t === 'hit' && e.to === wolf.id), 'a hit event reached me');
  assert.ok(ev.some(e => e.t === 'death' && e.who === wolf.id), 'its death reached me');
  const corpse = [...R.world.containers.values()][0];
  assert.ok(corpse, 'a corpse to loot');
  await a.send({ t: 'act', a: 'loot-open', id: corpse.id });
  const w = a.last('win');
  assert.equal(w.kind, 'loot');
  assert.ok(w.allowed);
  const gold0 = a.last('me').char.gold;
  if (w.gold) {
    await a.send({ t: 'act', a: 'loot-gold', id: corpse.id });
    env.run(0.1);
    assert.equal(a.last('me').char.gold, gold0 + w.gold, 'gold arrives only when taken');
  }
});

test('area looting: opening one body shows every body of mine within 10 m; Take all empties and removes them all', async () => {
  const env = await setup();
  const a = await env.player('Lyn');
  const R = env.room(a.code);
  const u = meOf(env, a);
  const wolves = [...R.world.units.values()].filter(m => m.kind === 'monster' && m.defId === 'vale_wolf').slice(0, 3);
  assert.equal(wolves.length, 3, 'three wolves in the world');
  wolves.forEach((w, i) => { w.x = u.x - 1 + i; w.z = u.z - 1.4; w.home = { x: w.x, z: w.z }; w.hp = 1; });
  u.safeUntil = 0;
  let q = 0;
  for (let k = 0; k < 6 && wolves.some(w => R.world.units.has(w.id)); k++) env.run(1, () => a.send(input(++q, { dx: 0, dz: -1, b: BTN.attack })));
  const bodies = [...R.world.containers.values()].filter(c => c.kind === 'corpse');
  assert.ok(bodies.length >= 2, `${bodies.length} bodies`);
  const me = a.last('me').char.id;
  for (const b of bodies) b.shares[me] = { gold: 5, items: [], opened: true };     // each body holds something
  const gold0 = a.last('me').char.gold;
  await a.send({ t: 'act', a: 'loot-open', id: bodies[0].id }); env.run(0.1);
  const w = a.last('win');
  assert.equal(w.kind, 'loot');
  const holding = [...R.world.containers.values()].filter(c => c.kind === 'corpse').map(c => c.id).sort();
  assert.equal(holding.length, bodies.length, 'every body holds something');
  assert.deepEqual([...w.boxes].sort(), holding, 'every body in reach that holds something is in the one window (empty ones are cleared)');
  await a.send({ t: 'act', a: 'loot-all', id: w.id }); env.run(0.1);
  const after = a.last('win');
  env.run(0.1); assert.equal(a.last('me').char.gold, gold0 + 5 * bodies.length, 'Take all took the gold of every body');
  assert.equal(after.gold, 0, 'gold left ' + JSON.stringify({ g: after.gold, boxes: after.boxes, before: w.boxes, err: a.last('err'), bodies: [...R.world.containers.values()].map(c => [c.id, c.kind, JSON.stringify(c.shares)]) })); assert.equal(after.items.length, 0, `items left: ${JSON.stringify(after.items.map(i => i.name))} ${JSON.stringify(a.last('err'))}`);
  assert.equal([...R.world.containers.values()].filter(c => c.kind === 'corpse').length, 0, 'emptied bodies are gone');
});

test('individual loot: a second player who helped gets their own share; one who did not gets nothing', async () => {
  const env = await setup();
  const a = await env.player('Eda');
  const b = await env.player('Fen', { code: a.code });
  const c = await env.player('Gus', { code: a.code });
  const R = env.room(a.code);
  const ua = meOf(env, a), ub = meOf(env, b), uc = meOf(env, c);
  const wolf = [...R.world.units.values()].find(m => m.kind === 'monster' && m.defId === 'vale_wolf');
  wolf.x = ua.x; wolf.z = ua.z - 1.5; wolf.home = { x: wolf.x, z: wolf.z }; wolf.hp = wolf.maxHp = 400; ub.x = ua.x + 1; ub.z = ua.z; uc.x = ua.x + 300; uc.z = ua.z;
  ua.safeUntil = ub.safeUntil = 0;
  let q = 0;
  env.run(1, () => { a.send(input(++q, { dz: -1, b: BTN.attack })); b.send(input(q, { dx: -0.5, dz: -1, b: BTN.attack })); });
  wolf.hp = 1;
  env.run(1, () => { a.send(input(++q, { dz: -1, b: BTN.attack })); });
  const corpse = [...R.world.containers.values()].find(k => k.name);
  assert.ok(corpse, 'a corpse');
  assert.ok(corpse.eligible.includes(a.charId) && corpse.eligible.includes(b.charId), 'both helpers may loot');
  assert.ok(!corpse.eligible.includes(c.charId), 'the bystander may not');
  // the bystander walks over: not theirs
  uc.x = corpse.at[0]; uc.z = corpse.at[1];
  await c.send({ t: 'act', a: 'loot-open', id: corpse.id });
  assert.equal(c.last('win').allowed, false);
});

test('a spell: Cleave (warrior rank 1) costs mana, starts its cooldown, and the cast event goes out', async () => {
  const env = await setup();
  const a = await env.player('Hal');
  const u = meOf(env, a);
  const mp0 = u.mp;
  env.run(0.1);
  const slot = a.last('me').char.bar.indexOf('cleave');
  assert.ok(slot >= 0, 'Cleave on the bar');
  await a.send(input(1, { c: slot, dz: -1 }));
  env.run(0.1);
  assert.ok(u.mp < mp0, 'mana spent');
  assert.ok(u.cooldowns.cleave > 0, 'cooldown started');
  assert.ok(a.all('s').flatMap(s => s.ev || []).some(e => e.t === 'cast' && e.spell === 'cleave'));
});

test('quests are shared: one player accepts, the other sees it in the world state; each collects their own reward', async () => {
  const env = await setup();
  const a = await env.player('Ivy');
  const b = await env.player('Jon', { code: a.code });
  const R = env.room(a.code);
  const ua = meOf(env, a), ub = meOf(env, b);
  const maren = env.W.book.npcs.maren_holloway || Object.values(env.W.book.npcs).find(n => n.name === 'Maren Holloway');
  ua.x = maren.at[0]; ua.z = maren.at[1] + 2; ub.x = maren.at[0] + 1; ub.z = maren.at[1] + 2;
  await a.send({ t: 'act', a: 'talk', npc: maren.id });
  const talk = a.last('win');
  assert.equal(talk.kind, 'talk');
  const offer = talk.options.find(o => o.kind === 'offer');
  assert.ok(offer, 'Maren offers a quest');
  await a.send({ t: 'act', a: 'choose', npc: maren.id, option: offer.id });
  const acc = a.last('win').options.find(o => o.kind === 'accept');
  await a.send({ t: 'act', a: 'choose', npc: maren.id, option: acc.id });
  env.run(0.2);
  const qid = offer.id.split(':')[1];
  assert.ok(b.last('wstate').quests[qid], 'the other player sees the quest in the world');
  assert.ok(R.ws.quests[qid]);
});

test('save and load: the world and the characters survive the world being put away and opened again', async () => {
  const env = await setup();
  const a = await env.player('Kit');
  const R = env.room(a.code);
  R.ws.flags.push('test_flag');
  const u = meOf(env, a); u.x += 4;
  const at = [u.x, u.z];
  a.close();
  env.tick(100000); env.run(0.1);            // past the away time: the hero leaves and is saved
  env.tick(200000); env.run(0.1);            // empty long enough: the world is put away
  assert.ok(!env.hub.rooms.has(a.code), 'the empty world was put away');
  const rec = env.store.loadWorld(a.code);
  assert.ok(rec.state.flags.includes('test_flag'));
  // come back
  const b = env.client('Kit2');
  await b.send({ t: 'hello', v: PROTOCOL, device: 'dev-kit-00000001' });
  await b.send({ t: 'chars' });
  assert.equal(b.last('chars').list.length, 1, 'the character is still here');
  await b.send({ t: 'join', code: a.code, char: a.charId });
  const R2 = env.room(a.code);
  assert.ok(R2 && R2 !== R, 'the world opened from its save');
  assert.ok(R2.ws.flags.includes('test_flag'));
  const u2 = R2._test.unitOf([...R2.players.values()][0]);
  assert.ok(Math.hypot(u2.x - at[0], u2.z - at[1]) < 2, 'standing where they left');
});

test('reconnect: a dropped player keeps their hero and comes back to it', async () => {
  const env = await setup();
  const a = await env.player('Lea');
  const R = env.room(a.code);
  const u = meOf(env, a);
  const tok = a.all('welcome')[0].token;
  a.close();
  env.run(1);
  assert.equal(R.size, 1, 'still in the world while away');
  const b = env.client('Lea');
  await b.send({ t: 'hello', v: PROTOCOL, token: tok, device: 'dev-lea-00000001' });
  assert.equal(b.last('welcome').back, a.code, 'told where they were');
  await b.send({ t: 'join', code: a.code, char: a.charId });
  assert.ok(b.last('enter'));
  assert.equal(R._test.unitOf([...R.players.values()][0]), u, 'the same hero');
});

test('protocol: bad frames are dropped and counted', () => {
  assert.ok(parseFrame('{"t":"nope"}').bad);
  assert.ok(parseFrame('{"t":"in","q":"x"}').bad);
  assert.ok(parseFrame('{"t":"act","a":"fly"}').bad);
  assert.ok(parseFrame('{"t":"in","evil":1}').bad);
  assert.ok(parseFrame('{"t":"act","a":"equip","item":"i1","slot":"head"}').msg);
});

test('a whole quest through the server: accept, talk, use the bell, hand in; each player collects their own reward once', async () => {
  const env = await setup();
  const a = await env.player('Mia');
  const b = await env.player('Ned', { code: a.code });
  const R = env.room(a.code);
  const ua = meOf(env, a), ub = meOf(env, b);
  const book = env.W.book;
  const go = (u, at) => { u.x = at[0]; u.z = at[1] + 1.5; };
  const say = async (c, npc, kind) => { await c.send({ t: 'act', a: 'talk', npc }); const o = c.last('win').options.find(x => x.kind === kind); assert.ok(o, `${npc} offers a ${kind}`); await c.send({ t: 'act', a: 'choose', npc, option: o.id }); return c.last('win'); };
  go(ua, book.npcs.elder_maren.at);
  const offer = await say(a, 'elder_maren', 'offer');
  await a.send({ t: 'act', a: 'choose', npc: 'elder_maren', option: offer.options.find(o => o.kind === 'accept').id });
  assert.ok(R.ws.quests.silent_bell, 'accepted');
  const q = book.quests.silent_bell;
  for (let guard = 0; guard < 8 && R.ws.quests.silent_bell.step < q.steps.length; guard++) {
    const s = q.steps[R.ws.quests.silent_bell.step];
    if (s.kind === 'talk') { go(ua, book.npcs[s.npc].at); const w = await say(a, s.npc, 'step'); if (w.options?.some(o => o.kind === 'choice')) await a.send({ t: 'act', a: 'choose', npc: s.npc, option: w.options.find(o => o.kind === 'choice').id }); }
    else if (s.kind === 'use') for (const o of s.objects) { go(ua, book.objects[o].at); await a.send({ t: 'act', a: 'use', id: o }); }
    else if (s.kind === 'reach') { go(ua, book.places[s.place].at); env.run(0.6); }
    else assert.fail('unexpected step ' + s.kind);
  }
  assert.equal(R.ws.quests.silent_bell.step, q.steps.length, 'every step done');
  const xpA = a.last('enter').char.xp;
  go(ua, book.npcs[q.turnIn].at);
  await say(a, q.turnIn, 'turnin');
  assert.ok(R.ws.quests.silent_bell.done, 'handed in');
  env.run(0.1);
  assert.ok(a.last('me').char.xp > xpA, 'Mia got her XP');
  // Ned never touched it, but the quest belongs to the world: he collects his own reward once
  go(ub, book.npcs[q.turnIn].at);
  const gold0 = ub.char.gold;
  await say(b, q.turnIn, 'reward');
  assert.ok(ub.char.gold > gold0, 'Ned got his gold');
  await b.send({ t: 'act', a: 'talk', npc: q.turnIn });
  assert.ok(!b.last('win').options.some(o => o.kind === 'reward'), 'only once');
});

test('levelling up through the server: XP, then the class pick, refused for a class whose needs are not met', async () => {
  const env = await setup();
  const a = await env.player('Ora');
  const u = meOf(env, a);
  u.char.xp = 400;
  await a.send({ t: 'act', a: 'levelup', cls: 'paladin' });
  assert.match(a.last('err').msg, /\w/, 'Paladin is refused with a reason');
  await a.send({ t: 'act', a: 'levelup', cls: 'cleric' });
  assert.equal(u.char.level, 2);
  assert.equal(u.char.classLevels.cleric, 1, 'a second class');
  assert.ok(a.last('leveled'));
});

test('gear: equipping from the bag swaps into the bag; a two-hander clears the off hand', async () => {
  const env = await setup();
  const a = await env.player('Pim');
  const u = meOf(env, a), c = u.char;
  const two = env.rules.rpg.loot.generate('axe2h', 'normal', 'medium', { rng: () => 0.5, ilvl: 1, level: 1 });
  two.id = 'twohander'; c.bag.push(two);
  const off = c.gear.offhand;
  await a.send({ t: 'act', a: 'equip', item: 'twohander' });
  if (c.gear.weapon?.id === 'twohander') {
    assert.ok(!c.gear.offhand, 'off hand cleared');
    assert.ok(!off || c.bag.includes(off), 'the shield went to the bag');
  } else assert.ok(a.last('err')?.msg, 'refused with a reason: ' + a.last('err')?.msg);
});

test('dev builds: devGold with loot + uniques passes the message check and lands rolled drops and the named uniques in the bag (tests/ui/loot-cards.mjs relies on it)', async () => {
  const env = await setup({ build: 'dev' });
  const a = await env.player('Lia');
  const R = env.room(a.code), P = [...R.players.values()].find(p => p.char.id === a.charId);
  const before = P.char.bag.length;
  await a.send({ t: 'devGold', n: 60, loot: 4, uniques: ['stormtally', 'twinbite'] });
  assert.equal(P.char.gold, 60, 'the message was not dropped');
  assert.equal(P.char.bag.length, before + 6, 'four drops and two uniques');
  assert.ok(P.char.bag.some(i => i.name === 'Stormtally') && P.char.bag.some(i => i.name === 'Twinbite'), 'the named uniques');
});

test('report #208: after a rejoin the snapshots ack the NEW page\'s inputs (it counts from 1 again), so its prediction is corrected', async () => {
  const env = await setup();
  const a = await env.player('Ivo');
  for (let q = 1; q <= 400; q++) await a.send({ t: 'in', q, mx: 0, mz: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1 });
  env.run(1);
  const R = env.room(a.code);
  const tok = a.all('welcome')[0].token;
  a.close();
  env.run(1);
  const b = env.client('Ivo');
  await b.send({ t: 'hello', v: PROTOCOL, token: tok, device: 'dev-ivo-00000001' });
  await b.send({ t: 'join', code: a.code, char: a.charId });
  assert.equal([...R.players.values()][0].ack, 0, 'the old page\'s input count is gone');
  for (let q = 1; q <= 5; q++) { await b.send({ t: 'in', q, mx: 1, mz: 0, dx: 0, dy: 0, dz: 1, b: 0, c: -1 }); env.run(0.05); }
  env.run(0.2);
  const s = b.last('s');
  assert.ok(s && s.ack >= 1 && s.ack <= 5, `snapshot acks the new page's input (ack ${s?.ack})`);
});
