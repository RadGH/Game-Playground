// Crownmarch R5 — the science lab, research, the empires' strengths and power, against the reference's numbers
// (ANALYSIS "Ages, research and upgrades" §2; PLAN "R5 — as built" for the amounts that are ours). Pure rules first
// (js/sim/research.js), then every line's tiers in the real sim (units, buildings, towers, the town's numbers), a whole
// project at a lab, abort, the lab lost, one lab an empire, the strengths, a power cut and the abilities R5 added.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, data, STEP } from './setup.mjs';
import { startResearch, points, offered, refusal, start, abort, labTick, finish, rate, mods, effectText } from '../js/sim/research.js';
import { foodMade, goldIncome, woodIncome } from '../js/sim/empire.js';

const R = data.research;
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test('project sizes: base + step × level for all 16 lines (the reference)', () => {
  const want = { weapons: [300, 600, 30], armour: [300, 600, 30], defence: [300, 600, 30], regen: [250, 500, 30], health: [500, 1000, 30], precision: [750, 1500, 5], grain: [250, 500, null], houses: [500, 1000, 30], wood: [500, 1000, 9], building: [200, 400, 30], movement: [300, 750, 30], infantry: [1000, 2000, 10], machines: [1000, 2000, 10], flight: [1000, 2000, 10], towers: [1000, 2000, 10], destruction: [1000, 2000, 10] };
  assert.equal(Object.keys(R.lines).length, 16);
  for (const [k, [b, s, max]] of Object.entries(want)) {
    assert.equal(points(R, k, 0), b, k); assert.equal(points(R, k, 7), b + 7 * s, k); assert.equal(R.lines[k].max, max, k);
  }
  // all levels of Weapons: 270,000 points (the reference's table)
  let sum = 0; for (let n = 0; n < 30; n++) sum += points(R, 'weapons', n); assert.equal(sum, 270000);
  sum = 0; for (let n = 0; n < 5; n++) sum += points(R, 'precision', n); assert.equal(sum, 18750);
  sum = 0; for (let n = 0; n < 9; n++) sum += points(R, 'wood', n); assert.equal(sum, 40500);
});

test('the 2 s tick: science/20 points for science/25 gold, only with MORE gold than that (whole numbers)', () => {
  assert.deepEqual(rate(R, 19), { points: 0, gold: 0 });
  assert.deepEqual(rate(R, 24), { points: 1, gold: 0 });
  assert.deepEqual(rate(R, 100), { points: 5, gold: 4 });
  assert.deepEqual(rate(R, 1000), { points: 50, gold: 40 });
  const S = startResearch(R), E = { gold: 1000 };
  assert.equal(start(R, S, 'weapons'), null);
  const t = labTick(R, S, E, 100);
  assert.deepEqual([t.points, t.gold, E.gold, S.proj.left], [5, 4, 996, 295]);
  // 4 gold is not MORE than 4: nothing moves, nothing is paid
  E.gold = 4; const t2 = labTick(R, S, E, 100); assert.equal(t2.points, 0); assert.equal(E.gold, 4); assert.equal(S.proj.left, 295);
  // 20 science: a point a tick for nothing, but only with some gold
  E.gold = 0; assert.equal(labTick(R, S, E, 20).points, 0); E.gold = 1; assert.equal(labTick(R, S, E, 20).points, 1); assert.equal(E.gold, 1);
  // level 1 of Weapons at 100 in science: 60 ticks = 120 s and 240 gold (the reference's table)
  const S2 = startResearch(R), E2 = { gold: 1e6 }; start(R, S2, 'weapons'); let n = 0; while (!labTick(R, S2, E2, 100).done) n++;
  assert.equal(n + 1, 60); assert.equal(1e6 - E2.gold, 240);
  const f = finish(R, S2); assert.deepEqual([f.line, f.level, S2.lv.weapons, S2.proj], ['weapons', 1, 1, null]);
});

test('the offer rule: grain always, the four least advanced army lines, never a finished one (the Precision slip fixed)', () => {
  const S = startResearch(R);
  let O = offered(R, S);
  assert.deepEqual(O.research, ['grain', 'wood', 'houses', 'building', 'movement', 'weapons', 'armour', 'defence', 'regen']);
  assert.deepEqual(O.tech, ['infantry', 'machines', 'flight', 'towers', 'destruction']);
  // Precision strictly lowest: offered ONCE, and the next three lowest with it (the reference offered only Precision)
  Object.assign(S.lv, { weapons: 3, armour: 3, defence: 3, regen: 3, health: 3 });
  O = offered(R, S);
  assert.deepEqual(O.research.slice(5), ['weapons', 'armour', 'defence', 'precision']);
  // a finished line is never offered; Woodcraft at its 9 drops off the page
  S.lv.precision = 5; S.lv.wood = 9;
  O = offered(R, S); assert.ok(!O.research.includes('precision') && !O.research.includes('wood'));
  assert.match(refusal(R, S, 'precision'), /last level/);
  assert.match(refusal(R, S, 'health'), /not offered|Not offered/);
  // one project at a time; abort loses it
  assert.equal(start(R, S, 'grain'), null);
  assert.match(refusal(R, S, 'weapons'), /busy/);
  const p = abort(S); assert.equal(p.line, 'grain'); assert.equal(S.proj, null);
  assert.match(refusal(R, S, 'weapons', { lab: false }), /science lab/);
});

test('every line\'s tiers give the map\'s numbers (pure)', () => {
  const S = startResearch(R);
  const row = data.kinds.archer2, sword = data.kinds.swordsman2, cat = data.kinds.catapult, ship = data.kinds.airship, worker = data.kinds.worker;
  Object.assign(S.lv, { weapons: 3, armour: 4, health: 2, regen: 1, precision: 2, movement: 4, infantry: 2 });
  const m = mods(R, S);
  const a = m.unit(row, 'archer2');
  assert.ok(near(a.dmg, 1 + 0.15 + 0.1), 'Weapons 3 and Infantry Drill 2'); assert.equal(a.armour, 4 + 2); assert.ok(near(a.life, 1 + 0.5 + 0.5)); assert.ok(near(a.regen, 1.4)); assert.ok(near(a.range, 6.66)); assert.ok(near(a.speed, 0.3332)); assert.ok(near(a.haste, 1.2));
  const s = m.unit(sword, 'swordsman2'); assert.equal(s.range, 0, 'melee gets no Precision');
  const c = m.unit(cat, 'catapult'); assert.ok(near(c.life, 1.5) && near(c.haste, 1) && near(c.regen, 1), 'Infantry Drill and Healing skip machines; Vigour does not');
  const w = m.unit(worker, 'worker'); assert.equal(w.speed, 0, 'Marching skips workers');
  assert.ok(near(m.unit(ship, 'airship').life, 1.5));
  // buildings and towers
  Object.assign(S.lv, { defence: 2, building: 1, towers: 3 });
  const m2 = mods(R, S), K = data.buildings.kinds;
  assert.ok(near(m2.building(K.guardtower).life, 1 + 0.5 + 0.75)); assert.equal(m2.building(K.guardtower).armour, 2 + 3);
  assert.ok(near(m2.building(K.farm).life, 1.25)); assert.equal(m2.building(K.farm).armour, 1);
  assert.ok(near(m2.building(K.townhall).life, 1), 'town halls take neither');
  const t = m2.tower(K.guardtower); assert.ok(near(t.dmg, 1.1 + 0.15)); assert.ok(near(t.haste, 1.3)); assert.ok(near(t.range, 6.66));
  // the town's own lines: Farming +500 a farm a level, Housing +10 % room, Woodcraft 40-200 a trip and +50 % a level
  Object.assign(S.lv, { grain: 3, houses: 2, wood: 1 });
  const m3 = mods(R, S);
  assert.equal(foodMade(2, 3), 2 * 2500); assert.equal(m3.farm, 1500); assert.ok(near(m3.room, 1.2)); assert.equal(m3.carry, 40); assert.ok(near(m3.chop, 1.5));
  S.lv.wood = 9; assert.equal(mods(R, S).carry, 200);
  // tech tiers at 2 / 5 / 10, each with its age
  for (const k of ['infantry', 'machines', 'flight', 'towers', 'destruction']) assert.deepEqual(R.lines[k].tiers.map(x => x.at), [2, 5, 10], k);
  const S2 = startResearch(R); S2.lv.infantry = 1; start(R, S2, 'infantry'); S2.proj.left = 0; const f = finish(R, S2); assert.equal(f.tier.unit, 'Knight'); assert.equal(f.tier.age, 13);
  assert.match(effectText(R, 'weapons', 3), /\+15% damage/);
  assert.match(effectText(R, 'grain', 2), /2,000 in all/);
});

test('strengths (profiles): the reference\'s numbers on units, walls and the town\'s income', () => {
  const S = startResearch(R), K = data.buildings.kinds;
  const sky = mods(R, S, 'skyfleet').unit(data.kinds.airship, 'airship'); assert.ok(near(sky.life, 2) && near(sky.haste, 2.5));
  const iw = mods(R, S, 'ironwheels').unit(data.kinds.catapult, 'catapult'); assert.ok(near(iw.life, 1.75) && near(iw.haste, 2));
  const ft = mods(R, S, 'foot').unit(data.kinds.swordsman, 'swordsman'); assert.ok(near(ft.life, 1.5) && near(ft.haste, 1.5) && near(ft.regen, 1.5));
  assert.ok(near(mods(R, S, 'foot').unit(data.kinds.catapult, 'catapult').life, 1), 'Foot Soldiers leave machines alone');
  const wl = mods(R, S, 'walls'); assert.ok(near(wl.building(K.wall).life, 1.5)); assert.ok(near(wl.tower(K.tower).haste, 1.5)); assert.ok(near(wl.building(K.farm).life, 1));
  // Gatherers: a fifth more food, gold and wood (the reference's income code)
  assert.equal(foodMade(3, 0, 'gatherers'), 3600); assert.equal(woodIncome(50, 'gatherers'), 24);
  assert.equal(goldIncome(1000, 2, 500, 100, 'gatherers'), goldIncome(1000, 2, 500, 100) + Math.trunc(goldIncome(1000, 2, 500, 100) / 5));
});

/** A town with a finished hall, people and money, built straight from the rules (no walking about). */
function townSim(T = {}) {
  const G = makeSim({ T: { grace: 0, waves: 0, lairs: 0, ...T } });
  const { S, seat, W } = G;
  const em = W.emp(seat), E = em.E;
  E.gold = 1e6; E.wood = 1e6; E.age = 13; E.started = true;
  const c = S.march.places.crossing.at, [ci, cj] = S.grid.ij(S.grid.cellAt(c[0] + 40, c[1] + 20));
  const raise = (kind, near = [ci, cj]) => { for (let r = 0; r < 40; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const b = W.town.place(E, seat, kind, near[0] + di, near[1] + dj); if (b) { W.completeSite(b); return b; } } return null; };
  const up = (b, to) => { assert.equal(W.command(seat, { t: 'upgrade', id: b.id, to }).ok, true, 'upgrade to ' + to); b.upgrading.progress = b.upgrading.need; G.run(STEP * 2); return b; };
  const hall = raise('townhall');
  return { ...G, E, em, raise, up, hall, ci, cj };
}

test('a project at the lab in the sim: science people pay and research; done → the units change; abort and a lost lab lose it; one lab', () => {
  const G = townSim({ houseTick: 1e6 });             // (no house ticks: the people stay as set below)
  const { S, seat, W, E, raise, up } = G;
  // research needs the lab
  assert.match(W.command(seat, { t: 'research', line: 'weapons' }).reason, /science lab/);
  const lab = up(raise('foundation'), 'lab');
  assert.equal(lab.kind, 'lab');
  // a second lab is refused
  const f2 = raise('foundation');
  assert.match(W.command(seat, { t: 'upgrade', id: f2.id, to: 'lab' }).reason, /Only one Science Lab/);
  // people to science: 400 people, 25 % → 100 in science
  E.citizens = 400; W.command(seat, { t: 'econ', split: { science: 25 } });
  S.spawn('swordsman', lab.x + 10, lab.z + 10, seat);
  const unit = S.units.find(u => u.kind === 'swordsman' && u.seat === seat);
  const dmg0 = unit.dmg;
  assert.equal(W.command(seat, { t: 'research', line: 'weapons' }).ok, true);
  G.run(6);                                         // an economy tick sets the science people; then the lab's 2 s ticks
  assert.ok(E.sci >= 99 && E.sci <= 100, 'science people ' + E.sci);
  assert.ok(E.research.proj.left < 300 && E.research.proj.paid > 0, 'progress and gold paid');
  G.run(130);
  assert.equal(E.research.lv.weapons, 1, 'level 1 in about 120 s at 100 in science');
  assert.ok(near(unit.dmg, dmg0 * 1.05, 1e-9), 'the swordsman hits 5 % harder');
  // abort: everything paid is lost
  assert.equal(W.command(seat, { t: 'research', line: 'armour' }).ok, true);
  G.run(10); const left = E.research.proj.left;
  assert.ok(left < 300);
  assert.equal(W.command(seat, { t: 'abort' }).ok, true); assert.equal(E.research.proj, null); assert.equal(E.research.lv.armour, 0);
  // the lab lost with a project: gone
  W.command(seat, { t: 'research', line: 'armour' }); G.run(4);
  W.destroy(lab); assert.equal(E.research.proj, null);
  assert.match(W.command(seat, { t: 'research', line: 'armour' }).reason, /science lab/);
});

test('research effects in the sim: buildings, towers, houses, farms and workers', () => {
  const G = townSim();
  const { S, seat, W, E, raise } = G;
  const tower = raise('guardtower'), farm = raise('farm');
  const tl = tower.maxLife, fl = farm.maxLife;
  Object.assign(E.research.lv, { defence: 2, building: 2, precision: 1, grain: 2, houses: 1, wood: 2 });
  E.grain = 2; E.houseLevel = 1;
  W.refreshSeat(seat);
  assert.ok(near(tower.maxLife, tl * 1.5)); assert.ok(near(farm.maxLife, fl * 1.5));
  const a = W.towerAttack(tower); assert.ok(near(a.dmg, 20 * 1.1)); assert.ok(near(a.range, 26.7 + 3.33));
  assert.equal(foodMade(E.farms, E.grain), E.farms * 2000);
  // a hut's room: 20 → 22 with Housing 1
  const hut = raise('hut', [G.ci + 8, G.cj]) || null;
  if (hut) { hut.house.people = 21; G.run(1); assert.ok(hut.house.people > 21 && hut.house.people <= 22 + 1e-9, 'the hut fills past its old 20'); }
  // a worker carries 60 with Woodcraft 2 and chops 2× as fast
  assert.equal(W.modsOf(seat).carry, 60); assert.ok(near(W.modsOf(seat).chop, 2));
});

test('a strength taken at the wagon (or picked for you); old empires choose once', () => {
  const G = makeSim({ T: { grace: 0, waves: 0, lairs: 0 } });
  const r = G.W.command(G.seat, { t: 'unpack', profile: 'foot' });
  assert.equal(r.ok, true); assert.equal(G.W.emp(G.seat).E.profile, 'foot');
  const sold = G.S.units.find(u => u.seat === G.seat && u.kind === 'clubman2');
  assert.ok(near(sold.maxHp, data.kinds.clubman2.life * 1.5)); assert.ok(near(sold.cd, 1 / 1.5));
  assert.match(G.W.command(G.seat, { t: 'profile', profile: 'walls' }).reason, /already/);
  // no strength picked: one is picked for you
  const H = makeSim({ seed: 9 }); const r2 = H.W.command(H.seat, { t: 'unpack' });
  assert.ok(R.profiles.order.includes(r2.profile));
});

test('power: a powered building stops in a power cut and starts again with a plant (the reference: paused while need > supply)', () => {
  const G = townSim({ ageCap: 13 });
  const { S, seat, W, E, raise, up } = G;
  const tw = up(raise('tower', [G.ci + 6, G.cj + 6]), 'stoneshooter');
  assert.equal(tw.kind, 'stoneshooter');
  // a creep in reach to shoot at
  const foe = S.spawn('goblin_boss', tw.x + 20, tw.z, -3); S.combat.arm(S.unit(foe));
  S.unit(foe).maxHp = S.unit(foe).hp = 1e6;
  G.run(6);                                          // an economy tick: need 1, supply 0 → power cut
  assert.equal(E.power.need, 1); assert.equal(E.power.supply, 0); assert.equal(E.power.off, true);
  assert.equal(W.paused(tw), true);
  const hp0 = S.unit(foe).hp; G.run(4);
  assert.equal(S.unit(foe).hp, hp0, 'a paused tower does not shoot');
  // a small power plant: 2 power → on at the next tick, the tower shoots again
  up(raise('powerplant', [G.ci - 8, G.cj - 8]), 'smallplant');
  G.run(6);
  assert.equal(E.power.supply, 2); assert.equal(E.power.off, false); assert.equal(W.paused(tw), false);
  const hp1 = S.unit(foe).hp; G.run(4);
  assert.ok(S.unit(foe).hp < hp1, 'it shoots again');
  // the coal plant's smoke slows houses near it (comfort −0.8)
  assert.equal(data.buildings.kinds.coalplant.comfort.grow, -0.8);
});

test('abilities: evade, flyers out of melee reach, unseen assassins, priests, the hospital, the repair wagon, the airship carries', () => {
  const G = townSim();
  const { S, seat, W, E, raise, up } = G;
  const x0 = G.hall.x + 30, z0 = G.hall.z + 30;
  // evade: about a quarter of blows on a horseman miss
  const hm = S.unit(S.spawn('horseman', x0, z0, seat)), foe = S.unit(S.spawn('goblin_boss', x0 + 1, z0, -3));
  let miss = 0, n = 2000; for (let k = 0; k < n; k++) { const before = hm.hp = hm.maxHp; S.combat.hit(foe, hm, false, { dmg: 1, atk: 'blade', bonus: 0, crit: 1, by: foe.id, seat: -3 }); if (hm.hp === before) miss++; }
  assert.ok(Math.abs(miss / n - 0.25) < 0.04, 'evade ' + miss / n);
  // a flyer: melee foes never take it, shooters do
  const ship = S.unit(S.spawn('airship', x0 + 6, z0, seat));
  assert.equal(ship.flying, true);
  const melee = S.unit(S.spawn('wolf_cub', x0 + 8, z0, -3));
  hm.dead = true; S.combat.index();
  assert.equal(S.combat.acquire(melee, 30), null, 'a melee creep cannot pick the airship');
  const shooter = S.unit(S.spawn('goblin_thrower', x0 + 8, z0 + 1, -3)); S.combat.index();
  assert.equal(S.combat.acquire(shooter, 30), ship.id, 'a shooting creep can');
  shooter.dead = true;
  // an assassin is unseen until it strikes
  const as = S.unit(S.spawn('assassin', x0 + 10, z0 + 3, seat));
  ship.dead = true; S.combat.index();
  assert.equal(S.combat.acquire(melee, 30), null, 'nobody sees the assassin');
  as.struckAt = S.time; assert.equal(S.combat.acquire(melee, 30), as.id, 'seen just after it strikes');
  melee.dead = true; foe.dead = true;
  // a priest heals the most hurt friend near it
  const pr = S.unit(S.spawn('priest', x0, z0 + 12, seat)), hurt = S.unit(S.spawn('swordsman', x0 + 3, z0 + 12, seat));
  hurt.hp = 10; S.combat.index(); G.run(0.5);
  assert.ok(hurt.hp >= 10 + 25, 'healed 25 a cast');
  // the hospital heals 3 a second round it
  const hos = up(raise('foundation', [G.ci - 10, G.cj + 10]), 'hospital');
  const p2 = S.unit(S.spawn('swordsman', hos.x + 8, hos.z, seat)); p2.hp = 10; pr.dead = true;
  G.run(3.05); assert.ok(p2.hp >= 10 + 9 - 1e-9 && p2.hp < 10 + 9 + 3 + 1e-6 + p2.regen * 3.1, 'hospital ' + p2.hp);
  // the repair wagon mends a hurt building near it
  const wag = S.unit(S.spawn('repairwagon', hos.x + 9, hos.z + 2, seat));
  hos.life = hos.maxLife - 200; G.run(6);
  assert.ok(hos.life > hos.maxLife - 200 + 40, 'mended ' + (hos.life - (hos.maxLife - 200)));
  // the airship takes people aboard and sets them down somewhere else
  const sh2 = S.unit(S.spawn('airship', x0 - 20, z0 - 20, seat));
  const crew = S.spawnGroup('swordsman', 4, x0 - 26, z0 - 20, seat);
  assert.equal(W.command(seat, { t: 'board', ship: sh2.id, ids: crew }).ok, true);
  G.run(12);
  assert.equal(crew.filter(id => S.unit(id).aboard === sh2.id).length, 4, 'four aboard');
  S.order([sh2.id], x0 - 60, z0 - 60); G.run(25);
  assert.equal(S.unit(crew[0]).x, sh2.x, 'they ride along');
  const L = W.command(seat, { t: 'land', ship: sh2.id });
  assert.equal(L.ok, true); assert.equal(L.n, 4);
  assert.ok(crew.every(id => !S.unit(id).aboard));
});

test('protocol 2+ and the R5 messages (an R4 page is told to reload)', async () => {
  const P = await import('../js/net/protocol.js');
  assert.ok(P.PROTOCOL >= 2);       // (R6 made it 3: tests/heroes.test.mjs)
  for (const t of ['research', 'abort', 'profile', 'board', 'land']) assert.ok(P.CMD_TYPES.has(t), t);
  for (const t of ['research', 'researched', 'profile', 'power']) assert.ok(P.EVENT_ROUTE.SEAT.has(t), t);
  assert.ok(P.EVENT_ROUTE.ALL.has('era'));
  assert.equal(P.validate({ t: 'cmd', msg: { t: 'research', line: 'weapons' } }), null);
});

test('every unlock of ages 1–12 is reachable: a bot reaches the Clockwork Age and builds / trains every one', async () => {
  const { createEmpireBot } = await import('../js/sim/bot.js');
  const { unlocks } = await import('../tools/r5-run.mjs');
  const G = makeSim({ T: { grace: 1e9, waves: 0, lairs: 0, ageCap: 12 } });
  const { S, seat, W } = G;
  const bot = createEmpireBot(S, seat, { instant: true, collect: true });
  const got = new Set();
  for (let k = 0; k < Math.round(1500 / STEP) && got.size < unlocks(12).length; k++) {
    bot.step(); S.step();
    for (const e of S.drain()) {
      if ((e.t === 'built' || e.t === 'upgraded') && e.seat === seat) got.add('b:' + e.kind);
      if (e.t === 'trained' && e.seat === seat) got.add('u:' + e.kind);
    }
    if (k % 400 === 0) { for (const u of S.units) if (u.seat === seat && !u.dead) got.add('u:' + u.kind); for (const b of W.town.buildings.values()) if (b.seat === seat && !b.site) got.add('b:' + b.kind); }
  }
  for (const u of S.units) if (u.seat === seat) got.add('u:' + u.kind);
  for (const b of W.town.buildings.values()) if (b.seat === seat && !b.site) got.add('b:' + b.kind);
  const missing = unlocks(12).filter(x => !got.has(x.id)).map(x => `${x.name} (${x.age})`);
  assert.equal(W.emp(seat).E.age, 12, 'the Clockwork Age');
  assert.deepEqual(missing, [], 'every unlock of ages 1-12');
});
