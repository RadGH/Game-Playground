// Crownmarch R3 — the fighting rules in the real sim: the counter table and armour on a blow, veteran ranks, towers that
// shoot, lairs that make creeps near a hero (and rest 90 s; creeps live 120 s), the Regent's Strength clock, the hero's
// levels, points and book, lives and camp, the waves after the grace period, the Keep's garrison and its respawn,
// training at the barracks, victory when the Iron Regent falls, defeat when everyone has fallen.
//   node --test prototypes/crownmarch/tests/fight.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, data, STEP } from './setup.mjs';
import { counter, armourCut, rankOf, rankBonus, killXp, blowDamage, SIDE } from '../js/sim/combat.js';
import { xpToNext, questXp, pointGain, newHero, spendPoint, heroNumbers, addXp, bookLevel, campSecs } from '../js/sim/hero.js';
import { creepLevel, pickCreep, lairSeed, strengthPeriod } from '../js/sim/foes.js';

const R = data.rules;
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
/** A finished building of a kind on the first spot near (dx, dz) from the Crossing where it may go. */
function raise(S, W, seat, kind, dx = 50, dz = 50) {
  const E = W.emp(seat).E, g = S.grid, c = S.march.places.crossing.at, [ci, cj] = g.ij(g.cellAt(c[0] + dx, c[1] + dz));
  for (let r = 0; r < 30; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !W.town.check(E, seat, kind, ci + di, cj + dj).ok) continue;
    const b = W.town.place(E, seat, kind, ci + di, cj + dj); W.completeSite(b); return b;
  }
  throw new Error('no spot for ' + kind);
}
/** A place on open meadow near the Crossing (for setting up fights). */
function meadow(S, dx = 40, dz = 30) { const c = S.march.places.crossing.at, g = S.grid; const k = g.nearestWalkable(g.cellAt(c[0] + dx, c[1] + dz), 10); return g.centre(k); }

test('counters and armour: the table, the cut, a blow', () => {
  assert.equal(counter(R, 'arrow', 'light'), 1.5);
  assert.equal(counter(R, 'arrow', 'heavy'), 0.5);
  assert.equal(counter(R, 'siege', 'building'), 1.5);
  assert.equal(counter(R, 'dread', 'hero'), 1);
  assert.ok(near(armourCut(100), 0.5));
  assert.ok(near(armourCut(25), 0.2));
  assert.equal(armourCut(0), 0);
  // an archer (15, arrows) on a Fine Swordsman (40 armour, heavy): 15 × 0.5 × (1 − 0.4/1.4)
  const d = blowDamage(R, { dmg: 15, atk: 'arrow' }, { armour: 40, armourType: 'heavy' }).dmg;
  assert.ok(near(d, 15 * 0.5 * (1 - 0.4 / 1.4), 1e-9), String(d));
  // the Warrior's Stone Skin: 10 off every blow, never under 1
  assert.equal(blowDamage(R, { dmg: 5, atk: 'blade' }, { armour: 0, armourType: 'hero', skin: 10 }).dmg, 1);
  // every attack × armour pair is in the table
  for (const a of R.counters.kinds) for (const b of R.counters.armours) assert.ok(R.counters.table[a][b] > 0, `${a} × ${b}`);
});

test('ranks: kills → Veteran … Paragon, +10 … +100 % damage', () => {
  assert.equal(rankOf(R, 4), -1); assert.equal(rankBonus(R, 4), 0);
  assert.equal(R.ranks.list[rankOf(R, 5)].name, 'Veteran'); assert.equal(rankBonus(R, 5), 0.1);
  assert.equal(rankBonus(R, 10), 0.2); assert.equal(rankBonus(R, 25), 0.3); assert.equal(rankBonus(R, 50), 0.5); assert.equal(rankBonus(R, 100), 0.75); assert.equal(rankBonus(R, 200), 1);
  // in the sim: a club man that kills five gets the rank and an event says so
  const { S, run } = makeSim({ T: { grace: 0, lairs: 0, waves: 0 } });
  const [x, z] = meadow(S);
  const me = S.unit(S.spawn('maceman', x, z, 0));
  let ranked = null;
  for (let k = 0; k < 5; k++) {
    const f = S.unit(S.spawn('goblin_pup', x + 2, z, SIDE.CREEPS));
    S.attack([me.id], f.id);
    for (let s = 0; s < 400 && !f.dead; s++) { S.step(); for (const e of S.drain()) if (e.t === 'rank') ranked = e; }
    assert.ok(f.dead, 'the goblin falls');
  }
  assert.equal(me.kills, 5);
  assert.equal(ranked?.name, 'Veteran');
  assert.equal(S.combat.blowOf(me).bonus, 0.1);
});

test('kill XP: the reference formulas, creeps a quarter more, difficulty %', () => {
  assert.equal(killXp(1, { rate: 100 }), 25);
  assert.equal(killXp(1, { creep: true, rate: 100 }), 31.25);
  assert.equal(killXp(3, { hero: true, rate: 70 }), (25 + 30 + 180) * 0.7);
  assert.equal(killXp(10, { rate: 70 }), (10 + 100 + 500) * 0.7);
});

test('towers shoot: a watch tower kills a creep that comes near, a Guard Tower twice as hard', () => {
  const { S, W, seat, run } = makeSim({ T: { grace: 0, lairs: 0, waves: 0 } });
  W.command(seat, { t: 'unpack' });
  const E = W.emp(seat).E; E.age = 2; E.gold = 1e5; E.wood = 1e5;
  raise(S, W, seat, 'townhall', 20, 20);
  const tw = raise(S, W, seat, 'tower', 60, 40), g = S.grid, [x, z] = [tw.x, tw.z];
  const [tx, tz] = g.centre(g.nearestWalkable(g.cellAt(x + 14, z), 4));
  const f = S.unit(S.spawn('grey_wolf', tx, tz, SIDE.CREEPS));
  f.mode = 'hold';                         // it stands there and takes the arrows
  let shots = 0;
  for (let s = 0; s < 40 / STEP && !f.dead; s++) { S.step(); for (const e of S.drain()) if (e.t === 'shot' && e.tower === tw.id) shots++; }
  assert.ok(f.dead, `the wolf falls (${shots} arrows)`);
  // 105 life, 10 an arrow × 1.5 (arrows on light) = 15: seven or eight arrows
  assert.ok(shots >= 7 && shots <= 9, `${shots} arrows`);
  assert.equal(data.buildings.kinds.guardtower.attack.dmg, 2 * data.buildings.kinds.tower.attack.dmg);
});

test('lairs: creeps only near a hero, by the Strength and the table; the lair rests 90 s; creeps live 120 s', () => {
  assert.deepEqual(lairSeed(1), { table: 1, count: 1 });
  assert.deepEqual(lairSeed(17), { table: 2, count: 2 });
  assert.deepEqual(lairSeed(86), { table: 5, count: 3 });
  assert.equal(creepLevel(6, 0), 6); assert.equal(creepLevel(6, 3), 9); assert.equal(creepLevel(6, 6), 12); assert.equal(creepLevel(40, 0), 30);
  assert.equal(pickCreep(R.lairs.tables['1'], 5), 'prowler');           // the next level the table has
  assert.equal(pickCreep(R.lairs.tables['1'], 4), 'young_prowler');     // (the reference's copy slip put back)
  // no hero near any lair: nothing comes
  const a = makeSim({ T: { waves: 0 } });
  a.run(200);
  assert.equal(a.S.units.filter(u => u.seat === SIDE.CREEPS).length, 0, 'no creeps without a hero');
  // a hero standing at a lair: a pack within 6 s, the next pack from that lair 90 s later; each lives 120 s
  const b = makeSim({ hero: true, T: { waves: 0 } });
  const L = b.M.lairs.find(l => !l.hard && Math.hypot(l.x - b.M.places.crossing.at[0], l.z - b.M.places.crossing.at[1]) < 500) || b.M.lairs[0];
  const h = b.hero; h.x = h.px = L.x + 60; h.z = h.pz = L.z; h.hd.safeUntil = 1e9;      // near enough to wake it, out of the creeps' reach
  h.mode = 'hold'; h.dmg = 0;
  const packs = [];
  for (let s = 0; s < 200 / STEP; s++) { b.S.step(); for (const e of b.S.drain()) if (e.t === 'creeps' && e.lair === L.id) packs.push({ at: b.S.time, n: e.n, kind: e.kind, ids: e.ids }); }
  assert.ok(packs.length >= 2, `${packs.length} packs`);
  assert.ok(packs[0].at <= 7, `first pack at ${packs[0].at} s`);
  assert.ok(packs[1].at - packs[0].at >= 89 && packs[1].at - packs[0].at <= 97, `rested ${packs[1].at - packs[0].at} s`);
  assert.equal(packs[0].kind, 'goblin_pup', 'Strength 1: level-1 creeps');
  const first = b.S.unit(packs[0].ids[0]);
  assert.ok(first.dead && first.gone, 'gone after 120 s');
});

test('the Regent\'s Strength: +1 every 500 − 3·td s (Normal 482 s), the first 70 s + a period in', () => {
  assert.equal(strengthPeriod(R, 6), 482);
  assert.equal(strengthPeriod(R, 50), 350);
  const { S, run } = makeSim({ T: { waves: 0, lairs: 0 } });
  const rises = [];
  for (let s = 0; s < 1100 / STEP; s++) { S.step(); for (const e of S.drain()) if (e.t === 'strength') rises.push([Math.round(S.time), e.value]); }
  assert.deepEqual(rises, [[552, 2], [1034, 3]]);
});

test('the hero: XP curve, points into weapon skills, book levels, numbers', () => {
  assert.equal(questXp(1), 116); assert.equal(xpToNext(1), 348); assert.equal(xpToNext(10), 3 * (150 + 100 + 150));
  assert.equal(bookLevel(9), 1); assert.equal(bookLevel(10), 2); assert.equal(bookLevel(25), 3); assert.equal(bookLevel(800), 10);
  assert.deepEqual(pointGain(5, R.hero.skills.sword), { str: 4, agi: 4, int: 0 });
  const hd = newHero(R);
  assert.equal(hd.points, 1);
  assert.equal(spendPoint(hd, 'axe', R), null);
  assert.equal(hd.str, 4);
  assert.match(spendPoint(hd, 'axe', R), /No points/);
  const up = addXp(hd, xpToNext(1) + xpToNext(2) + 5);
  assert.equal(up, 2); assert.equal(hd.level, 3); assert.equal(hd.points, 2);
  // axe to 10: Σ (s/5 + 1) × 4 for s = 1…10 = 4 × 17
  const h2 = newHero(R); h2.points = 10;
  for (let k = 0; k < 10; k++) spendPoint(h2, 'axe', R);
  assert.equal(h2.str, 68);
  const n = heroNumbers({ ...h2, level: 20 }, R);
  assert.equal(n.life, 150 + 680); assert.equal(n.dmg, 10 + 204); assert.equal(n.book, 3); assert.equal(n.might, 0.3); assert.equal(n.skin, 10); assert.equal(n.crit.chance, 0.2);
  // the cap: 100 a skill
  const h3 = newHero(R); h3.points = 101; h3.skills.hand = 100;
  assert.match(spendPoint(h3, 'hand', R), /at its best/);
  assert.equal(campSecs(50, 100), 11);
});

test('the hero in the sim: kills feed him XP, a level up, a point spent, lives and the revive, camp', () => {
  const { S, run, hero, seat } = makeSim({ hero: true, T: { grace: 0, lairs: 0, waves: 0 } });
  const [x, z] = meadow(S);
  hero.x = hero.px = x; hero.z = hero.pz = z; hero.hd.safeUntil = 0;
  const ev = [];
  // two level-3 goblin bosses: 2 × (10 + 30 + 45) × 0.7 × 1.25 = 148.75 XP
  for (let k = 0; k < 2; k++) { const f = S.unit(S.spawn('goblin_boss', x + 3 + k, z, SIDE.CREEPS)); S.attack([hero.id], f.id); for (let s = 0; s < 600 && !f.dead; s++) { S.step(); ev.push(...S.drain()); } assert.ok(f.dead); }
  assert.ok(near(hero.hd.xp, 2 * (10 + 30 + 45) * 0.7 * 1.25, 1e-6), String(hero.hd.xp));
  S.heroes.give(hero, xpToNext(1));
  ev.push(...S.drain());
  assert.equal(hero.hd.level, 2);
  assert.ok(ev.some(e => e.t === 'levelup' && e.level === 2));
  assert.equal(S.heroCmd(seat, { t: 'spend', skill: 'sword' }).ok, true);
  assert.equal(hero.hd.skills.sword, 1); assert.equal(hero.maxHp, 150 + 20);
  // a death: a life spent, back at a waystone 2 s later, full life, safe for 15 s
  const lives = hero.hd.lives;
  S.combat.die(hero, null, 'killed');
  assert.equal(hero.hd.lives, lives - 1); assert.ok(!hero.dead);
  run(2.5);
  const ws = S.march.places.waystones.some(w => Math.hypot(w.at[0] - hero.x, w.at[1] - hero.z) < 30);
  assert.ok(ws, 'revived at a waystone');
  assert.equal(hero.hp, hero.maxHp);
  assert.ok(S.combat.untouchable(hero), 'safe for a while');
  // camp: refused with a foe near, then a rest that fills life
  run(16);
  const f = S.unit(S.spawn('grey_wolf', hero.x + 6, hero.z, SIDE.CREEPS)); f.mode = 'hold'; f.dmg = 0;
  S.combat.index();
  assert.match(S.heroCmd(seat, { t: 'camp' }).reason, /Not safe/);
  S.combat.die(f, null, 'expired');
  hero.hp = hero.maxHp / 2;
  S.combat.index();
  const r = S.heroCmd(seat, { t: 'camp' });
  assert.ok(r.ok, r.reason); assert.ok(near(r.secs, 11, 0.01), String(r.secs));
  run(11.5);
  assert.equal(hero.hp, hero.maxHp);
  // out of lives: he falls for good
  hero.hd.lives = 0; hero.hd.safeUntil = 0;
  S.combat.die(hero, null, 'killed');
  assert.ok(hero.dead && hero.hd.fallen);
});

test('waves: after the grace period, two war bands with captains at the Strength, refilled only when dead; a big army at 900 s', () => {
  const { S, W, seat, run } = makeSim({ hero: true, T: { lairs: 0 } });
  W.command(seat, { t: 'unpack' });
  const waves = [];
  for (let s = 0; s < 1000 / STEP; s++) { S.step(); for (const e of S.drain()) if (e.t === 'wave') waves.push({ at: Math.round(S.time), army: e.army, n: e.n, captains: e.captains }); }
  // one player: the first check 600 + 120 − 10 = 710 s; Normal (kd 10): 1 creep + a captain each
  assert.equal(waves[0].at, 710);
  assert.deepEqual(waves.slice(0, 2).map(w => [w.army, w.n]), [['army1', 2], ['army2', 2]]);
  assert.deepEqual(waves[0].captains, ['Rebel Captain']);
  const big = waves.find(w => w.army === 'big');
  assert.ok(big && big.at === 900 && big.n === 8, JSON.stringify(big));
  // a captain's numbers from the Strength (2 by now): strength 8 → life 105, armour 104
  const cap = S.units.find(u => u.captain && u.kind === 'rebel_captain');
  assert.equal(cap.level, 2); assert.equal(cap.maxHp, 25 + 80); assert.equal(cap.armour, 104);
  // armies stay one at a time: nothing new for army1 while any of it lives
  const a1 = waves.filter(w => w.army === 'army1');
  for (let k = 1; k < a1.length; k++) assert.ok(a1[k].at - a1[k - 1].at >= 91);
});

test('the Black Keep: 30 guards + the Iron Regent, each back at its spot 600 s after it dies; the Regent falls = victory', () => {
  const { S, run } = makeSim({ T: { waves: 0, lairs: 0 } });
  run(0.2);
  const K = S.foes.keep;
  assert.equal(K.spots.length, 30);
  const boss = S.unit(K.boss);
  assert.equal(boss.kind, 'iron_regent'); assert.equal(boss.maxHp, 400000); assert.equal(boss.armour, 1000);
  const counts = {}; for (const s of K.spots) counts[s.kind] = (counts[s.kind] || 0) + 1;
  assert.deepEqual(counts, { keep_guard: 9, crown_guard: 7, keep_catapult: 5, rebel_guardian: 5, court_mage: 2, warmaster: 1, high_adviser: 1 });
  // every spot inside the Keep's land, every guard on its own walkable cell
  for (const s of K.spots) assert.ok(Math.hypot(s.at[0] - S.march.places.keep.at[0], s.at[1] - S.march.places.keep.at[1]) < 120, s.kind);
  // a guard dies: back 600 s later at the same spot
  const s0 = K.spots[0], g0 = S.unit(s0.unit);
  S.combat.die(g0, { seat: 0 }, 'killed');
  run(599);
  assert.ok(S.unit(s0.unit)?.dead !== false || s0.back != null, 'not yet');
  run(2);
  const again = S.unit(s0.unit);
  assert.ok(again && !again.dead && again.kind === s0.kind, 'back');
  assert.ok(Math.hypot(again.x - s0.at[0], again.z - s0.at[1]) < 3, 'at its spot');
  // the boss: victory for everyone
  S.combat.die(boss, { seat: 0 }, 'killed');
  run(0.1);
  assert.ok(S.foes.won);
});

test('the boss is reachable on foot from the Crossing (causeway, the curtain\'s gateway, the bailey gate)', async () => {
  const { createFlows, UNREACHED } = await import('../js/sim/flow.js');
  const { S } = makeSim({ T: { waves: 0, lairs: 0 } });
  S.step();
  const g = S.grid, F = createFlows(g), b = S.unit(S.foes.keep.boss);
  const f = F.field([g.cellAt(...S.march.places.crossing.at)], 'reach');
  const c = g.nearestWalkable(g.cellAt(b.x, b.z), 2);
  assert.notEqual(f.dist[c], UNREACHED);
  const m = F.pathLength(f, c);
  assert.ok(m > 1200 && m < 2000, `${Math.round(m)} m on foot`);
});

test('the barracks trains soldiers in turn, the age and the price checked; the queue is refunded', () => {
  const { S, W, seat, run } = makeSim({ T: { grace: 0, lairs: 0, waves: 0 } });
  W.command(seat, { t: 'unpack' });
  const E = W.emp(seat).E; E.gold = 2000; E.wood = 5000;
  raise(S, W, seat, 'townhall', 50, 50);
  const b = raise(S, W, seat, 'barracks', 80, 50);
  assert.match(W.command(seat, { t: 'train', id: b.id, what: 'maceman' }).reason, /Opens in the Copper Age/);
  assert.match(W.command(seat, { t: 'train', id: b.id, what: 'swordsman' }).reason, /cannot train/);
  const g0 = E.gold, w0 = E.wood;
  for (let k = 0; k < 3; k++) assert.ok(W.command(seat, { t: 'train', id: b.id, what: 'clubman' }).ok);
  assert.equal(E.wood, w0 - 180);
  assert.ok(W.command(seat, { t: 'untrain', id: b.id }).ok);
  assert.equal(E.wood, w0 - 120);
  const trained = [];
  for (let s = 0; s < 21 / STEP; s++) { S.step(); for (const e of S.drain()) if (e.t === 'trained') trained.push([Math.round(S.time), e.kind]); }
  assert.deepEqual(trained, [[10, 'clubman'], [20, 'clubman']]);
});

test('the empire falls with its last town hall (its people with it); everyone fallen → defeat a minute later', () => {
  const { S, W, seat, run, hero } = makeSim({ hero: true, T: { grace: 0, lairs: 0, waves: 0 } });
  W.command(seat, { t: 'unpack' });
  const E = W.emp(seat).E; E.gold = 2000; E.wood = 5000;
  const hall = raise(S, W, seat, 'townhall', 50, 50);
  S.step();
  assert.ok(E.started);
  const ev = [];
  S.combat.damageBuilding(hall, 1e9, { seat: SIDE.KEEP });
  ev.push(...S.drain());
  assert.ok(E.fallen && ev.some(e => e.t === 'fallen'));
  assert.ok(!S.units.some(u => u.seat === seat && !u.dead && !u.hd && u.kind !== 'wagon'), 'its people died with it');
  // the hero still stands: not over
  run(70); assert.ok(!S.foes.lost);
  hero.hd.lives = 0; hero.hd.safeUntil = 0; S.combat.die(hero, null, 'killed');
  run(59); assert.ok(!S.foes.lost, 'a minute to go');
  const got = []; run(2); got.push(...S.drain());
  assert.ok(S.foes.lost && got.some(e => e.t === 'defeat'));
});

test('deserters (R2–R6, without the R7 events): unhappy soldiers change to the Rebels and walk to the Burnt Fields', () => {
  const { S, W, seat, run } = makeSim({ T: { grace: 0, lairs: 0, waves: 0 }, r7: false });
  W.command(seat, { t: 'unpack' });
  const E = W.emp(seat).E;
  const hall = raise(S, W, seat, 'townhall', 50, 50);
  E.happy = 100; E.tax = 20;
  const ev = [];
  run(6); ev.push(...S.drain());
  const d = ev.filter(e => e.t === 'deserted');
  assert.ok(d.length >= 1, 'someone deserts');
  const u = S.unit(d[0].id);
  assert.equal(u.seat, SIDE.REBELS);
  assert.ok(u.order && (u.state === 'move' || u.state === 'fight'), 'on the way: ' + u.state + ' ' + u.order + ' ' + u.dead);
  const P = S.march.places.burnt.poly, cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
  const d0 = Math.hypot(u.x - cx, u.z - cz);
  run(30);
  assert.ok(Math.hypot(u.x - cx, u.z - cz) < d0 - 50, 'walking to the Burnt Fields');
});
