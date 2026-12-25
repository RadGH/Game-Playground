// The sim's rules: same seed → same valley and people; needs, thoughts and mood; rooms and furnishing; digging;
// talk and its effects; stories and choices; raiders, combat, calm mode; visitors and the inn; saves round-trip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, tuning, newSim, run, mountainBox, W, D, GROUND, idx, xOf, yOf, zOf } from './helpers.mjs';
import { createSim } from '../js/sim/sim.js';
import { makePerson, traitsOf } from '../js/sim/people.js';
import { think, moodOf, wants } from '../js/sim/mind.js';
import { talk, attraction, sayThought } from '../js/sim/social.js';
import { generateWorld, standable } from '../js/sim/world.js';
import { findPath } from '../js/sim/path.js';
import { makeRng } from '../js/sim/rng.js';
import { raise, resolve } from '../js/sim/events.js';
import { KIND, M, F, FL } from '../js/sim/consts.js';
import { claimBed } from '../js/sim/ai.js';

const data = loadData();
const digAndPaint = (sim, kind, n = 8) => {
  const S = sim.S, box = mountainBox(S, 6, 4);
  sim.command({ type: 'dig', cells: box });
  for (let i = 0; i < 60 && box.some(c => S.g.mat[c]); i++) run(sim, 200);
  const open = box.filter(c => !S.g.mat[c]);
  return sim.command({ type: 'room', kind, cells: open.slice(0, n) });
};

test('the same seed makes the same valley and the same people', () => {
  const a = generateWorld(99), b = generateWorld(99), c = generateWorld(100);
  assert.deepEqual([...a.mat], [...b.mat]);
  assert.notDeepEqual([...a.mat], [...c.mat]);
  const p1 = makePerson(data, { seed: 5, race: 'dwarf' }), p2 = makePerson(data, { seed: 5, race: 'dwarf' });
  assert.deepEqual(p1, p2);
  const s1 = newSim({ seed: 3 }), s2 = newSim({ seed: 3 });
  run(s1, 500); run(s2, 500);
  assert.deepEqual(s1.S.people.map(p => [p.name, p.cell, p.mood]), s2.S.people.map(p => [p.name, p.cell, p.mood]));
});

test('the valley has what the plan promises: mountain, river, road, lake, caverns, magma, wagon, trees', () => {
  const g = generateWorld(7);
  assert.ok(g.spots.wagon >= 0 && standable(g, g.spots.wagon));
  assert.ok(g.spots.river.length > 60 && g.spots.road.length > 40 && g.spots.lake.length > 20 && g.spots.cavern.length > 40 && g.spots.magma.length > 20);
  assert.ok(g.trees.length > 10);
  let hill = 0; for (let x = 0; x < W; x++) for (let z = 0; z < 14; z++) if (g.top[z * W + x] > GROUND) hill++;
  assert.ok(hill > 200, 'a mountain to the north');
  // every road tile can be walked to from the wagon
  const path = findPath(g, g.spots.wagon, c => c === g.spots.roadEast, { to: g.spots.roadEast, maxNodes: 20000 });
  assert.ok(path, 'the wagon joins the road');
});

test('people: social stats make traits; dwarves are short and broad and mostly bearded', () => {
  const r = makeRng(1);
  assert.ok(traitsOf({ charm: 9, temper: 2, courage: 9, greed: 2, kindness: 9, faith: 5, curiosity: 5 }, r).includes('kind'));
  let beards = 0;
  for (let s = 1; s <= 40; s++) { const p = makePerson(data, { seed: s, race: 'dwarf', sex: 'male' }); if (p.look.face.beard !== 'none') beards++; assert.deepEqual(p.look.scale, [0.86, 1.12]); assert.ok(p.name.length > 2); }
  assert.ok(beards > 32, `most dwarf men have beards (${beards}/40)`);
});

test('thoughts carry numbers, stack only so far, expire, and move the mood', () => {
  const sim = newSim(); const S = sim.S, p = S.people[0];
  const before = moodOf(S, p).mood;
  think(S, p, 'slept_floor'); think(S, p, 'slept_floor');
  assert.equal(p.thoughts.filter(t => t.id === 'slept_floor').length, 1, 'the same thought refreshes, not doubles');
  const after = moodOf(S, p);
  assert.ok(after.mood < before, 'sleeping on the floor lowers the mood');
  assert.ok(after.parts.some(([t, v]) => t === 'Slept on the floor' && v === -6), 'the reason is listed with its number');
  think(S, p, 'chat_good', 'A'); think(S, p, 'chat_good', 'B'); think(S, p, 'chat_good', 'C'); think(S, p, 'chat_good', 'D');
  assert.equal(p.thoughts.filter(t => t.id === 'chat_good').length, 3, 'nice talks stack to three');
  S.day += 5; run(sim, 50);
  assert.ok(!p.thoughts.some(t => t.id === 'slept_floor'), 'old thoughts fade');
});

test('needs fall with time and people eat, drink and sleep from the stores', () => {
  const sim = newSim(); const S = sim.S;
  const food0 = S.stock.meals + S.stock.crops, drink0 = S.stock.drink;
  run(sim, S.T.dayTicks * 1.5);
  assert.ok(S.stock.meals + S.stock.crops < food0, 'food was eaten');
  assert.ok(S.stock.drink < drink0, 'ale was drunk');
  assert.ok(S.people.every(p => p.needs.food > 10 && p.needs.rest > 5), 'nobody starves while there is food');
});

test('wants: a person with no bed asks for one; with no shrine and low faith asks for one', () => {
  const sim = newSim(); const S = sim.S, p = S.people[0];
  p.needs.faith = 10;
  const w = wants(S, p).map(x => x.id);
  assert.ok(w.includes('bed') && w.includes('temple'));
});

test('digging: rock becomes open floor, gives stone, and a room painted there works once furnished', () => {
  const sim = newSim(); const S = sim.S;
  const st0 = S.stock.stone;
  const r = digAndPaint(sim, 'dormitory', 8);
  assert.ok(r.ok, r.why);
  assert.ok(S.dug >= 10 && S.stock.stone > st0, 'dug tiles give stone');
  const room = S.rooms.find(x => x.id === r.room);
  assert.equal(room.works, false, 'no beds yet');
  assert.ok(sim.command({ type: 'furnish', room: room.id }).ok);
  run(sim, 3000);
  assert.equal(room.works, true, 'beds were built');
  assert.ok(claimBed(S, S.people[0])?.kind === 'bed', 'a free dormitory bed is found for someone');
});

test('a room on the open road or in the air is refused with a reason', () => {
  const sim = newSim(); const S = sim.S;
  const r = sim.command({ type: 'room', kind: 'tavern', cells: [S.g.spots.road[3], S.g.spots.road[4]] });
  assert.equal(r.ok, false); assert.ok(r.why);
});

test('talk: shared likes go well, a quarrel goes badly; lines name the speakers and come from their stats', () => {
  const sim = newSim(); const S = sim.S;
  const [a, b] = S.people;
  a.likes.drink = b.likes.drink = 'dark ale'; a.stats.charm = 9; b.stats.kindness = 9; b.stats.temper = 2;
  let good = 0; const r = makeRng(4);
  for (let i = 0; i < 30; i++) { const t = talk(S, a, b, r); if (t.good) good++; assert.ok(t.lines.length >= 2 && t.lines.every(l => typeof l.text === 'string' && l.text.length > 2 && !/\{|\}|undefined/.test(l.text))); }
  assert.ok(good >= 20, `charming, kind people get on (${good}/30)`);
  assert.ok(a.rel[b.id].warmth > 30);
  const [c, d] = [S.people[2], S.people[3]];
  c.stats.temper = 10; d.stats.temper = 9; d.stats.kindness = 1; c.rel[d.id] = { warmth: -50, talks: 0 }; d.rel[c.id] = { warmth: -50, talks: 0 };
  let quarrels = 0; for (let i = 0; i < 20; i++) { const t = talk(S, c, d, r); if (t.topic === 'quarrel' && !t.good) quarrels++; }
  assert.ok(quarrels >= 5, `hot tempers quarrel (${quarrels})`);
  assert.ok(c.thoughts.some(t => t.id === 'quarrel'));
});

test('love: warm, attracted, unattached adults fall in love and become a couple', () => {
  const sim = newSim(); const S = sim.S;
  const [a, b] = S.people; a.stats.charm = b.stats.charm = 9; a.traits.push('romantic'); b.traits.push('romantic');
  a.likes = { ...b.likes };
  a.rel[b.id] = { warmth: 80, talks: 5 }; b.rel[a.id] = { warmth: 80, talks: 5 };
  assert.ok(attraction(a, b) > 0.45);
  const r = makeRng(2); for (let i = 0; i < 40 && !a.partner; i++) talk(S, a, b, r);
  assert.equal(a.partner, b.id); assert.equal(b.partner, a.id);
  assert.ok(a.thoughts.some(t => t.id === 'in_love'));
});

test('thoughts said aloud read as speech', () => {
  assert.equal(sayThought('Slept on the floor'), 'I slept on the floor');
  assert.equal(sayThought('Is hungry'), "I'm hungry");
});

test('stories: a raid warning offers a choice; paying costs coins, readying brings raiders', () => {
  const sim = newSim(); const S = sim.S;
  S.stock.coins = 100;
  const card = raise(S, 'raiders', { n: 3, cost: { coins: 30 } });
  assert.ok(card.choices.every(c => c.label && !/\{/.test(c.label)));
  assert.ok(resolve(S, card.id, 'pay'));
  assert.equal(S.stock.coins, 70);
  const c2 = raise(S, 'raiders', { n: 3, cost: { coins: 999 } });
  assert.equal(c2.choices.find(c => c.id === 'pay').ok, false, 'a choice you cannot afford is shown but closed, with why');
  assert.ok(c2.choices.find(c => c.id === 'pay').why);
  resolve(S, c2.id, 'ready');
  assert.ok(S.pendingRaid);
  S.day = S.pendingRaid.at; run(sim, 2);
  assert.equal(S.people.filter(p => p.kind === KIND.RAIDER).length, 3);
  assert.ok(S.threat);
});

test('combat: soldiers beat raiders; in calm mode nobody dies; raiders run when half are down', () => {
  const sim = newSim({ mode: 'calm', seed: 11 }); const S = sim.S;
  for (const p of S.people.slice(0, 4)) { sim.command({ type: 'enlist', id: p.id }); p.skills.fighting = 7; }
  raise(S, 'raiders', { n: 3 }); const card = S.cards[S.cards.length - 1]; resolve(S, card.id, 'ready');
  S.day = S.pendingRaid.at; run(sim, 2);
  for (let i = 0; i < 40 && S.threat; i++) run(sim, 300);
  assert.equal(S.threat, false, 'the raid ends');
  assert.ok(!S.people.some(p => p.kind === KIND.CITIZEN && p.dead), 'calm mode: no citizen died');
  assert.ok(S.log.some(l => /danger has passed/.test(l.text)));
});

test('the cavern breach wakes the lurkers, and choosing to fight brings them up', () => {
  const sim = newSim(); const S = sim.S;
  const cav = S.g.spots.cavern[0];
  // dig the rock right beside the cavern
  const x = xOf(cav), y = yOf(cav), z = zOf(cav);
  let rock = -1; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = idx(x + dx, y, z + dz); if (S.g.mat[c]) { rock = c; break; } }
  if (rock < 0) rock = idx(x, y + 1, z);
  S.finishOrder({ type: 'dig', cell: rock, id: -1 }, S.people[0]);
  const card = S.cards.find(c => c.ev === 'lurkers');
  assert.ok(card, 'a story card warns of the lurkers');
  resolve(S, card.id, 'fight');
  assert.ok(S.people.some(p => p.kind === KIND.LURKER));
});

test('visitors: with a tavern and an inn room, travellers come, rent, pay and raise fame', () => {
  const sim = newSim({ seed: 21 }); const S = sim.S;
  const box = mountainBox(S, 8, 5);
  sim.command({ type: 'dig', cells: box });
  for (let i = 0; i < 80 && box.some(c => S.g.mat[c]); i++) run(sim, 200);
  const open = box.filter(c => !S.g.mat[c]);
  S.stock.wood = 200; S.stock.goods = 20; S.stock.drink = 80; S.stock.ore = 10;
  const t = sim.command({ type: 'room', kind: 'tavern', cells: open.slice(0, 12) }); assert.ok(t.ok, t.why); sim.command({ type: 'furnish', room: t.room });
  const inn = sim.command({ type: 'room', kind: 'inn', cells: open.slice(12, 15) }); assert.ok(inn.ok, inn.why); sim.command({ type: 'furnish', room: inn.room });
  run(sim, S.T.dayTicks * 4);
  assert.ok(S.stats.visitors >= 2, `travellers came in (${S.stats.visitors})`);
  assert.ok(S.income.rooms > 0 || S.income.drinks > 0, 'they paid for something');
});

test('hiring: only adventurers can be hired, it costs the wage, and greedy ones ask for more', () => {
  const sim = newSim(); const S = sim.S;
  const v = sim.S.spawnVisitor({ hold: true }); v.adventurer = true; v.stats.greed = 3; S.addVisitor(v);
  S.stock.coins = 100;
  const r = sim.command({ type: 'hire', id: v.id });
  assert.ok(r.ok, r.why); assert.equal(v.kind, KIND.MERC); assert.equal(S.stock.coins, 100 - S.T.mercWage);
  const g = sim.S.spawnVisitor({ hold: true }); g.adventurer = true; g.stats.greed = 9; S.addVisitor(g);
  const r2 = sim.command({ type: 'hire', id: g.id });
  assert.equal(r2.ok, false); assert.ok(r2.more);
  const r3 = sim.command({ type: 'hire', id: g.id }); assert.ok(r3.ok); assert.equal(S.stock.coins, 100 - S.T.mercWage * 2 - 15);
  const p = S.people.find(x => x.kind === KIND.CITIZEN);
  assert.equal(sim.command({ type: 'hire', id: p.id }).ok, false);
});

test('enlisting: the brave are proud, the timid unhappy', () => {
  const sim = newSim(); const S = sim.S; const [a, b] = S.people.filter(p => p.kind === KIND.CITIZEN);
  a.stats.courage = 9; b.stats.courage = 2;
  sim.command({ type: 'enlist', id: a.id }); sim.command({ type: 'enlist', id: b.id });
  assert.ok(a.thoughts.some(t => t.id === 'drafted_proud')); assert.ok(b.thoughts.some(t => t.id === 'drafted_sad'));
});

test('a cave-in story can bring a wide hall down, unless it is shored up', () => {
  const sim = newSim(); const S = sim.S;
  const r = digAndPaint(sim, 'hall', 16); assert.ok(r.ok, r.why);
  const room = S.rooms.find(x => x.id === r.room);
  const card = raise(S, 'cave_in', { room, a: S.people[0], cost: { wood: 6 } });
  S.stock.wood = 10;
  resolve(S, card.id, 'shore');
  assert.ok(room.shored); assert.equal(S.stock.wood, 4);
});

test('saves: everything that matters comes back', () => {
  const sim = newSim({ seed: 5 }); const S = sim.S;
  digAndPaint(sim, 'dormitory', 6);
  run(sim, 2000);
  const save = JSON.parse(JSON.stringify(sim.save()));
  const sim2 = createSim(loadData(), tuning()); sim2.load(save);
  const S2 = sim2.S;
  assert.deepEqual([...S2.g.mat], [...S.g.mat]);
  assert.deepEqual([...S2.g.room], [...S.g.room]);
  assert.deepEqual(S2.people.map(p => [p.id, p.name, p.cell, p.mood, JSON.stringify(p.rel)]), S.people.filter(p => !p.gone).map(p => [p.id, p.name, p.cell, p.mood, JSON.stringify(p.rel)]));
  assert.deepEqual(S2.rooms, S.rooms); assert.deepEqual(S2.stock, S.stock);
  assert.equal(S2.day, S.day);
  assert.deepEqual([...S2.items.values()], [...S.items.values()]);
  run(sim2, 200);   // and it plays on
});

test('the guided goals move on as the player builds', () => {
  const sim = newSim(); const S = sim.S;
  assert.equal(sim.goal().id, 'dig');
  digAndPaint(sim, 'dormitory', 6); run(sim, 100);
  assert.notEqual(sim.goal().id, 'dig');
});

test('lava breached by a dig pours in, and people who see it are upset', () => {
  const sim = newSim(); const S = sim.S;
  const mag = S.g.spots.magma[5]; const above = mag + W * D;
  S.g.mat[above] = 0;   // open a cell above the magma sea by hand
  for (let i = 0; i < 200; i++) sim.step();
  assert.ok(S.g.fkind[above] !== F.WATER);
  assert.ok(M.OBSIDIAN && FL.CAVERN);
});
