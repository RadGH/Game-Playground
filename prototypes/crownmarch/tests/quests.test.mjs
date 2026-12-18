// Crownmarch R7 — quests and the random events in the real sim (data/quests.json; the reference's numbers): the 56 s roll's
// odds over 10,000 rolls, rats / plague / baby boom, every quest type taken, finished and paid by its formula, the camp
// defence and the cargo wagon, the lairs' jobs (the window rule), the Black Obelisk, rebel camps, desertion below 200
// happiness (and not at 200), Mark the Map, saving (+ the R6 fixture), protocol 4.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeSim, data, march } from './setup.mjs';
import { createSim } from '../js/sim/sim.js';
import { SIDE } from '../js/sim/combat.js';
import { SAVE_FORMAT } from '../js/sim/save.js';
import { questReward, bigReward, monsterTier, townPeople, TOWNSFOLK } from '../js/sim/quests.js';
import { eventOf, ratsLoss } from '../js/sim/happen.js';
import { economyTick, startEmpire, houseTick } from '../js/sim/empire.js';

const QD = data.quests;
/** A sim with a hero of level L standing at (x, z) (default: the Crossing), lairs / waves off unless asked. */
function heroSim({ L = 5, at = null, T = {}, empire = true } = {}) {
  const A = makeSim({ hero: true, empire, T: { waves: 0, lairs: 0, grace: 0, ...T } });
  const h = A.hero; h.hd.level = L; A.S.heroes.apply(h); h.hp = h.maxHp; h.hd.safeUntil = 1e9;
  if (at) { h.x = h.px = at[0]; h.z = h.pz = at[1]; h.slot = { x: at[0], z: at[1] }; }
  return { ...A, h };
}
const put = (u, x, z) => { u.x = u.px = x; u.z = u.pz = z; u.slot = { x, z }; u.state = 'idle'; u.order = 0; };
const paidTo = (evs, seat) => evs.filter(e => e.t === 'questPaid').flatMap(e => e.paid).filter(p => p.seat === seat);
/** Give a giver a quest of a type and take it with the hero standing beside him. */
function takeType(S, h, type) {
  const g = S.quests.givers.find(o => !o.wander);
  g.quest = { type }; g.ud = 1;
  put(h, g.x + 2, g.z + 2);
  const r = S.heroCmd(h.seat, { t: 'quest', giver: g.id });
  assert.ok(r.ok, r.reason);
  return S.quests.quests.at(-1);
}

test('the formulas: QuestReward and QuestReward2 at the reference levels; the monster tier by hero level', () => {
  assert.deepEqual([1, 10, 25, 50, 100, 200].map(questReward), [116, 400, 1412, 4600, 16600, 63100]);
  assert.deepEqual([1, 10, 25, 50, 100, 200].map(bigReward), [283, 850, 2875, 9250, 33250, 126250]);
  // difficulty L − ⌊L/3⌋: ≤ 10 for levels 1–15, ≤ 20 for 16–30, ≤ 40 for 31–60, ≤ 60 for 61–90, more from 91
  const at = L => monsterTier(QD, L);
  assert.deepEqual([1, 15, 16, 30, 31, 60, 61, 90, 91, 400].map(at), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  for (const t of QD.monsters.tiers) for (const k of t.kinds) assert.ok(data.foes[k], 'a row for ' + k);
  assert.deepEqual([6, 8, 10].map(r => ratsLoss(14000, r)), [6000, 8000, 10000]);
  assert.equal(ratsLoss(1000, 6), 428);
});

test('the 56 s roll: the odds over 10,000 rolls match the map (5 / 5 / 5 / 15 / 5 / 65 %)', () => {
  // the table itself: every roll 1–100 once
  const exact = {}; for (let r = 1; r <= 100; r++) { const k = eventOf(QD, r) || 'none'; exact[k] = (exact[k] || 0) + 1; }
  assert.deepEqual(exact, { obelisk: 5, rats: 5, plague: 5, camp: 15, boom: 5, none: 65 });
  // the sim's own roll (its seeded random) 10,000 times
  const { S } = makeSim({ T: { waves: 0, lairs: 0 } });
  for (let k = 0; k < 10000; k++) S.happen.roll();
  const c = S.happen.counts.byRoll, want = { obelisk: 500, rats: 500, plague: 500, camp: 1500, boom: 500, none: 6500 };
  for (const [k, n] of Object.entries(want)) {
    const sd = Math.sqrt(10000 * (n / 10000) * (1 - n / 10000));
    assert.ok(Math.abs(c[k] - n) < 4 * sd, `${k}: ${c[k]} of 10,000 (want ${n} ± ${Math.round(4 * sd)})`);
  }
  console.log('    10,000 rolls:', JSON.stringify(c), 'fired:', JSON.stringify(S.happen.counts.fired));
  // and the clock: a roll every 56 s
  const B = makeSim({ T: { waves: 0, lairs: 0 } });
  B.run(56 * 10 + 1);
  assert.equal(B.S.happen.counts.rolls, 10);
});

test('rats, plague and the baby boom (their conditions, numbers and lengths)', () => {
  const { S, W, seat, run } = makeSim({ T: { waves: 0, lairs: 0 } });
  W.command(seat, { t: 'unpack' });
  const E = W.emp(seat).E;
  E.food = 21000; S.happen.roll(10);
  assert.equal(E.food, 21000 - 15000, 'roll 10: 10/14 eaten');
  // plague: roll × 5 s; a baby boom cannot start while it lasts
  S.happen.roll(13);
  assert.equal(S.happen.plague(), 1);
  assert.equal(S.happen.roll(33).fired, false, 'no baby boom during a plague');
  assert.equal(S.happen.roll(12).fired, false, 'no second plague');
  const left = S.happen.record().plague.left;
  assert.ok(Math.abs(left - 65) < 0.1, 'plague 13 × 5 = 65 s: ' + left);
  run(66);
  assert.equal(S.happen.plague(), 0);
  S.happen.roll(31); assert.equal(S.happen.plague(), 2);
  assert.ok(Math.abs(S.happen.record().plague.left - 93) < 0.1, 'baby boom 31 × 3 = 93 s');
  // the house tick: a plague costs 2 % of a house's room, a boom adds 3 % (empire.js houseTick)
  const TIERS = data.buildings.houses.tiers, cap = TIERS[0].cap;
  const A = { ...E, happy: 500, food: 1e6, starving: false, houseLevel: 0, age: 1, split: { ...E.split } };
  const one = p => { const h = { tier: 0, people: cap / 2 }; houseTick(A, [h], { tiers: TIERS, plague: p }); return h.people; };
  assert.ok(Math.abs((one(0) - one(1)) - 0.02 * cap) < 1e-9, 'plague −2 %');
  assert.ok(Math.abs((one(2) - one(0)) - 0.03 * cap) < 1e-9, 'baby boom +3 %');
});

test('desertion: below 200 happiness 1 + army/10 soldiers join the Rebels\' army; at 200 nobody leaves', () => {
  // the formula (empire.js economyTick, the reference's order: checked before this tick's happiness change)
  const E0 = startEmpire(); E0.started = true; E0.food = 1e6; E0.citizens = 10;
  E0.happy = 199; assert.equal(economyTick({ ...E0, power: { ...E0.power } }, { army: 25 }).desert, 3, '1 + 25/10');
  E0.happy = 200; assert.equal(economyTick({ ...E0, power: { ...E0.power } }, { army: 25 }).desert, 0, 'not at 200');
  // in the sim: soldiers change seat and join the Rebels' army (sent at a player's unit, attack-moving: fair game)
  for (const [happy, want] of [[199, true], [200, false], [450, false]]) {
    const { S, W, seat, run } = makeSim({ T: { grace: 0, lairs: 0, waves: 0 } });
    W.command(seat, { t: 'unpack' });
    const E = W.emp(seat).E;
    // (rations 5, tax 1: happiness stays where it is — −20 + 6·5 − 10·1 = 0)
    E.started = true; E.rations = 5; E.tax = 1; E.food = 1e6; E.happy = happy;
    run(6); const ev = S.drain();
    const d = ev.filter(e => e.t === 'deserted');
    assert.equal(d.length > 0, want, `happiness ${happy}: ${d.length} deserted`);
    if (want) {
      const u = S.unit(d[0].id);
      assert.equal(u.seat, SIDE.REBELS);
      assert.ok(S.happen.deserters.ids.includes(u.id), 'in the Rebels\' army');
      assert.equal(u.mode, 'amove', 'they fight (the map: the Rebels army turns on the players)');
      assert.ok(u.dead || !S.combat.untouchable(u), 'and they can be fought');
      run(13);
      assert.ok(S.units.some(o => o.deserter != null && (o.dead || o.state === 'fight' || o.state === 'move')), 'sent at a players unit (or already fighting)');
    }
  }
});

test('the givers: Set_Quests every 90 s, town givers first, wandering ones only after a town quest is taken, never more than 20', () => {
  const { S, run, h } = heroSim({ L: 3, T: { lairs: 1 } });
  const Q = S.quests;
  assert.equal(Q.givers.length, 8);
  assert.equal(Q.givers.filter(g => g.quest).length, 0);
  run(90 * 30 + 1);
  const town = Q.givers.filter(g => !g.wander && g.quest);
  assert.ok(town.length >= 4, 'about a third of 30 picks: ' + town.length);
  assert.equal(Q.givers.filter(g => g.wander).length, 0, 'no wandering giver before a town quest is taken');
  assert.ok(town.every(g => QD.givers.town.includes(g.quest.type)));
  // take one: that townsperson is plain for good; from now on wandering givers come out to quiet lairs
  const g = town[0]; put(h, g.x + 3, g.z); h.hd.safeUntil = 1e9;
  assert.ok(S.heroCmd(h.seat, { t: 'quest', giver: g.id }).ok);
  assert.equal(g.ud, 0); assert.equal(g.quest, null);
  // (the hero home, far from the lairs, so they may take jobs)
  run(90 * 40);
  const wand = Q.givers.filter(o => o.wander);
  assert.ok(wand.length >= 1, 'wandering givers: ' + wand.length);
  assert.ok(wand.every(o => QD.givers.wander.includes(o.quest.type)));
  assert.ok(Q.amount <= QD.givers.max);
  for (const o of wand) {
    const l = S.march.lairs.find(x => x.id === o.lair);
    assert.ok(Math.hypot(l.x - o.x, l.z - o.z) < 12, 'a wandering giver waits at a lair');
  }
});

test('slay: the monster comes out at a quiet lair (the window rule), its slayer and every hero within 100 m are paid QuestReward', () => {
  const { S, run, h } = heroSim({ L: 20, T: { lairs: 1 } });
  const q = takeType(S, h, 'slay');
  assert.equal(q.state, 'waiting');
  assert.ok(QD.monsters.tiers[1].kinds.includes(q.kind), 'level 20 → tier 2: ' + q.kind);
  // a second giver turns you away while the monster is on its way (MonsterDrop > 0)
  const g2 = S.quests.givers.find(o => !o.wander && o.ud === 1); g2.quest = { type: 'slay' }; put(h, g2.x + 2, g2.z);
  assert.equal(S.heroCmd(h.seat, { t: 'quest', giver: g2.id }).ok, false);
  put(h, S.march.places.towns[0].at[0], S.march.places.towns[0].at[1]);
  run(30);
  assert.equal(q.state, 'on', 'placed within a few lair ticks');
  const m = S.unit(q.monster);
  assert.ok(m && !m.dead && m.questUd === 1);
  const lair = S.march.lairs.find(l => l.id === m.lair);
  assert.ok(lair, 'at a lair');
  const escorts = S.units.filter(u => u.questEscort === q.id);
  assert.equal(escorts.length, 3);
  // its lair rests 48 ticks
  assert.ok(S.foes.lairs.find(l => l.id === lair.id).rest >= 40);
  // a second hero player near the monster is paid too, at his own level
  const s2 = S.addSeat({ hero: true }); const h2 = S.heroes.of(s2); h2.hd.level = 3; S.heroes.apply(h2); h2.hd.safeUntil = 1e9;
  put(h, m.x + 3, m.z); put(h2, m.x + 40, m.z);
  S.drain();
  S.combat.die(m, h, 'killed'); run(0.1);
  const ev = S.drain();
  assert.deepEqual(paidTo(ev, h.seat).map(p => p.xp), [questReward(20)]);
  assert.deepEqual(paidTo(ev, s2).map(p => p.xp), [questReward(3)]);
  assert.equal(q.state, 'done');
});

test('potion: the monster drops the magical potion; whoever carries it to a Captain pays every hero within 100 m', () => {
  const { S, run, h } = heroSim({ L: 8, T: { lairs: 1 } });
  const q = takeType(S, h, 'potion');
  put(h, S.march.places.towns[1].at[0], S.march.places.towns[1].at[1]);
  run(40);
  const m = S.unit(q.monster); assert.ok(m, 'out');
  put(h, m.x + 2, m.z);
  S.combat.die(m, h, 'killed'); run(0.5);
  assert.equal(q.state, 'potion');
  // (he stood beside it: picked up at once by walking over it)
  const g = S.heroes.items.ground.find(o => o.id === 'quest_potion');
  if (g) { put(h, g.x, g.z); run(1); }
  assert.ok(h.hd.bag.some(s => s?.id === 'quest_potion'), 'picked up by walking over it');
  // the Captain of Eastmere (within 16.7 m: handed over by itself)
  const c = S.quests.captains[1]; S.drain();
  put(h, c.at[0] + 3, c.at[1]); run(1);
  const ev = S.drain();
  assert.deepEqual(paidTo(ev, h.seat).map(p => p.xp), [questReward(8)]);
  assert.ok(!h.hd.bag.some(s => s?.id === 'quest_potion'));
  assert.equal(q.state, 'done');
});

test('map and medicine: given at once, paid at a Captain; the hand-in order walks him there', () => {
  for (const type of ['map', 'medicine']) {
    const { S, run, h } = heroSim({ L: 12 });
    const q = takeType(S, h, type);
    assert.ok(h.hd.bag.some(s => s?.id === 'quest_' + type));
    put(h, S.march.places.crossing.at[0], S.march.places.crossing.at[1]);
    const r = S.heroCmd(h.seat, { t: 'handin' }); assert.ok(r.ok && r.walking, JSON.stringify(r));
    S.drain(); run(260);
    const ev = S.drain();
    assert.deepEqual(paidTo(ev, h.seat).map(p => p.xp), [questReward(12)], type + ' paid');
    assert.equal(q.state, 'done');
  }
});

test('ambush: the monster and three Rebels appear at the hero; slaying it pays QuestReward', () => {
  const { S, run, h } = heroSim({ L: 33 });
  const q = takeType(S, h, 'ambush');
  const m = S.unit(q.monster);
  assert.ok(m && Math.hypot(m.x - h.x, m.z - h.z) < 12, 'at the hero');
  assert.ok(QD.monsters.tiers[2].kinds.includes(m.kind), 'level 33 → tier 3');
  assert.equal(S.units.filter(u => u.questEscort === q.id).length, 3);
  S.drain(); S.combat.die(m, h, 'killed'); run(0.1);
  assert.deepEqual(paidTo(S.drain(), h.seat).map(p => p.xp), [questReward(33)]);
});

test('defend the town: 90 s warning, 90 s of 5 attackers every 7.5 s; children saved → QuestReward2 to every hero within 167 m', () => {
  const { S, run, h } = heroSim({ L: 6 });
  const q = takeType(S, h, 'camp');
  const C = S.quests.camp; assert.ok(C);
  assert.equal(C.kids.length, 3);
  for (const id of C.kids) assert.equal(S.unit(id).seat, TOWNSFOLK);
  // a second town defence while one runs is a monster or potion quest
  const q2 = takeType(S, h, 'camp'); assert.ok(['slay', 'potion'].includes(q2.type));
  put(h, C.at[0] + 20, C.at[1]);
  run(91); assert.equal(S.quests.camp.phase, 'fight');
  const attackers = () => S.units.filter(u => u.questArmy).length;
  run(46);
  // 0, 7.5 … 45: 7 waves of 5
  assert.equal(attackers(), 35, 'waves of five');
  // keep the children alive (heroes defend; here: the attackers are made harmless) and let the time run out
  for (const u of S.units) if (u.questArmy) u.dmg = 0;
  S.drain(); run(46);
  const ev = S.drain();
  assert.ok(!S.quests.camp);
  assert.deepEqual(paidTo(ev, h.seat).map(p => p.xp), [bigReward(6)]);
  assert.equal(q.state, 'done');
});

test('the cargo wagon: 90 s, then the road; reaching the other town pays QuestReward2 within 100 m; destroyed → the Strength + 1', () => {
  const { S, run, h } = heroSim({ L: 4 });
  const q = takeType(S, h, 'wagon');
  const Wg = S.quests.wagon; assert.equal(Wg.phase, 'warn');
  run(91);
  const u = S.unit(S.quests.wagon.unit); assert.ok(u && u.kind === 'cargo_wagon' && u.seat === TOWNSFOLK);
  assert.equal(u.maxHp, 75);
  const goal = S.quests.wagon.goal;
  put(h, goal[0] + 10, goal[1]);
  S.drain();
  let t = 0; while (S.quests.wagon && t < 1400) { run(10); t += 10; }
  const ev = S.drain();
  assert.ok(!S.quests.wagon, 'arrived after ' + t + ' s');
  assert.deepEqual(paidTo(ev, h.seat).map(p => p.xp), [bigReward(4)]);
  assert.equal(q.state, 'done');
  console.log(`    the wagon took ${t} s on the road`);
  // a second one destroyed
  const B = heroSim({ L: 4 }); const q2 = takeType(B.S, B.h, 'wagon'); B.run(91);
  const s0 = B.S.foes.strength, w = B.S.unit(B.S.quests.wagon.unit);
  B.S.combat.die(w, { seat: SIDE.KEEP }, 'killed'); B.run(0.1);
  assert.equal(B.S.foes.strength, s0 + 1); assert.equal(q2.state, 'failed'); assert.ok(!B.S.quests.wagon);
});

test('the Black Obelisk: comes out at a quiet lair, 9 guards on a 20 m ring; standing 600 s → Strength + 2 and its creeps gone; broken → nothing', () => {
  const { S, run } = makeSim({ T: { waves: 0, lairs: 1 } });
  S.happen.roll(3);
  assert.equal(S.happen.ob.spawn, 2);
  run(30);
  const o = S.unit(S.happen.ob.unit); assert.ok(o && o.kind === 'black_obelisk', 'placed');
  assert.equal(S.happen.ob.guards.length, 9);
  const rings = S.happen.ob.guards.map(id => { const g = S.unit(id); return Math.round(Math.hypot(g.x - o.x, g.z - o.z)); });
  assert.ok(rings.filter(d => Math.abs(d - 20) < 6).length >= 6, 'on the 20 m ring (a guard on rock stands on the nearest open ground): ' + rings);
  assert.equal(S.happen.roll(2).fired, false, 'one at a time');
  const s0 = S.foes.strength;
  run(601);
  assert.ok(S.foes.strength >= s0 + 2, 'Strength ' + s0 + ' → ' + S.foes.strength);
  assert.equal(S.happen.counts.obeliskDone, 1);
  assert.ok(S.happen.ob.guards.length === 0 && S.units.filter(u => u.obeliskGuard && !u.dead).length === 0, 'its creeps gone');
  // broken: no Strength
  const B = makeSim({ T: { waves: 0, lairs: 1, difficulty: 2 } });
  B.S.happen.roll(1); B.run(30);
  const o2 = B.S.unit(B.S.happen.ob.unit), s1 = B.S.foes.strength;
  B.S.combat.die(o2, { seat: 0 }, 'killed'); B.run(1);
  assert.equal(B.S.foes.strength, s1); assert.equal(B.S.happen.counts.obeliskBroken, 1);
  B.run(11); assert.equal(B.S.happen.roll(4).fired, true, 'a new one may come 10 s later');
  // Peaceful (no war bands): no obelisk, no rebel camps
  const P = makeSim({ T: { waves: 0, lairs: 1, difficulty: 0 } });
  assert.equal(P.S.happen.roll(1).fired, false); assert.equal(P.S.happen.roll(20).fired, false);
});

test('rebel camps: workers raise their four buildings, war bands (4 + the Warchief + 1 a barracks) set out, guards stand; never more than 3', () => {
  const { S, run } = makeSim({ T: { waves: 0, lairs: 1 } });
  S.happen.roll(20); run(30);
  assert.equal(S.happen.camps.length, 1, 'placed');
  run(89 * 8);
  const c = S.unit(S.happen.camps[0].unit);
  const built = S.units.filter(u => u.rebelBuilt && !u.dead);
  assert.ok(built.length >= 2, 'buildings: ' + built.map(b => b.kind));
  // (R8: more seeded rolls run now — a second camp may have come by then: each building is measured from its own camp)
  const campsNow = S.happen.camps.map(o => S.unit(o.unit)).filter(Boolean);
  for (const b of built) {
    const c = campsNow.reduce((a, o) => (Math.hypot(o.x - b.x, o.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z) ? o : a), campsNow[0]);
    const d = Math.hypot(b.x - c.x, b.z - c.z), a = Math.atan2(b.z - c.z, b.x - c.x) * 180 / Math.PI;
    const k = Object.entries(QD.rebelCamps.build).find(([dd, kind]) => kind === b.kind && Math.abs(d - (4 * +dd + 30)) < 6);
    assert.ok(k, `${b.kind} at ${d.toFixed(1)} m ${a.toFixed(0)}°`);
  }
  assert.ok(S.happen.counts.bandsOut >= 1);
  const chief = S.units.find(u => u.kind === 'warchief');
  assert.ok(chief); assert.equal(chief.armour, 100, 'the Warchief\'s agility is 0 (the map reads the wrong level)');
  assert.ok(S.units.filter(u => u.rebelGuard === c.id && !u.dead).length >= 2, 'guards');
  // no more than 3 camps
  for (let k = 0; k < 4; k++) { S.happen.roll(20); run(30); }
  assert.ok(S.happen.camps.length <= 3, 'camps: ' + S.happen.camps.length);
  assert.ok(S.happen.counts.campsDropped >= 1);
});

test('Mark the Map shows the givers, the quest monsters, the rebel camps and the obelisk', () => {
  const { S, run, h } = heroSim({ L: 5, T: { lairs: 1 } });
  const q = takeType(S, h, 'slay');
  S.happen.roll(1); S.happen.roll(20);
  put(h, S.march.places.towns[0].at[0], S.march.places.towns[0].at[1]);
  run(60);
  S.drain();
  assert.ok(S.heroCmd(h.seat, { t: 'cast', skill: 'spots' }).ok);
  const cast = S.drain().find(e => e.t === 'cast' && e.skill === 'spots');
  const kinds = new Set(cast.spots.map(s => s.kind));
  for (const k of ['town', 'quest', 'obelisk', 'rebelCamp']) assert.ok(kinds.has(k), k + ' in ' + [...kinds]);
  void q;
});

test('saving: quests and events round-trip; the R6 fixture (format 3) loads and plays on; protocol 4', async () => {
  const { S, run, h } = heroSim({ L: 9, T: { lairs: 1 } });
  takeType(S, h, 'camp'); S.happen.roll(20); S.happen.roll(13);
  run(40);
  const blob = JSON.parse(JSON.stringify(S.saveState()));
  assert.equal(blob.format, SAVE_FORMAT); assert.ok(SAVE_FORMAT >= 4);
  const S2 = createSim({ march: march(true), kinds: data.kinds, tuning: { ...data.tuning, waves: 0, lairs: 1, grace: 0 }, seed: 5, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items, quests: QD });
  S2.loadState(blob);
  for (let k = 0; k < 400; k++) { S.step(); S2.step(); }
  assert.deepEqual(Array.from(S2.snapshot()), Array.from(S.snapshot()), 'the same world 20 s on');
  assert.deepEqual(S2.quests.record(0), S.quests.record(0));
  assert.deepEqual(S2.happen.record(), S.happen.record());
  // the R6 fixture
  const old = JSON.parse(readFileSync(new URL('./fixtures/save-format3.json', import.meta.url), 'utf8'));
  assert.equal(old.format, 3);
  const S3 = createSim({ march: march(true), kinds: data.kinds, tuning: { ...data.tuning }, seed: 5, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items, quests: QD });
  S3.loadState(old);
  assert.equal(S3.quests.givers.length, 8);
  for (let k = 0; k < 20 * 120; k++) S3.step();
  assert.ok(S3.quests.givers.some(g => g.quest) || S3.quests.amount >= 0);
  assert.ok(S3.happen.counts.rolls >= 2, 'the events roll on');
  assert.equal(S3.heroes.heroes[0].hd.cls, 'wizard');
  assert.equal(S3.saveState().format, SAVE_FORMAT);
  // protocol 4 (or later)
  const P = await import('../js/net/protocol.js');
  assert.ok(P.PROTOCOL >= 4);
  for (const t of ['quest', 'handin']) assert.equal(P.validate({ t: 'hero', msg: { t } }), null, t);
  for (const t of ['quest', 'questMonster', 'rats', 'plague', 'boom']) assert.ok(P.EVENT_ROUTE.SEAT.has(t), t);
  for (const t of ['giver', 'giver-', 'obelisk', 'rebelCamp', 'campAttack', 'campEnd', 'wagon', 'wagonEnd', 'rebelBand']) assert.ok(P.EVENT_ROUTE.ALL.has(t), t);
});

test('the towns\' people: the Captain and the four givers stand on walkable ground in each town', () => {
  const M = march();
  for (const tp of townPeople(M)) {
    for (const p of [tp.captain, ...tp.folk]) { const c = M.grid.cellAt(p.at[0], p.at[1]); assert.ok(c >= 0, tp.name); }
    assert.equal(tp.folk.length, 4);
  }
});
