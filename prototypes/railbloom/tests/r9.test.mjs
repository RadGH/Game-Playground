// R9: rules from the round's list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../js/sim/sim.js';
import { planRail, planStation, stationRoom, graphOf, RAIL_GRADE } from '../js/sim/rail.js';
import { kindOf } from '../../../transitkit/js/kit.js';
import { loadData, loadTuning } from './setup.mjs';
import { twoTowns, railBetween } from '../tools/two-towns.mjs';

const fresh = (seed = 3, kind = 'valley', over = {}) => createSim({ data: loadData(), tuning: loadTuning(over), opts: { seed, kind } });

test('a line that starts on a bluff over a river keeps room for a station at that end', () => {
  // two starts found by tools/rail-ends.mjs: level ground a dozen tiles back from a river well below, the line drawn
  // across it. Before R9 each went straight into a cutting and a tunnel down to its bridge.
  const cases = [
    ['pass', 4, { x: 147.40116116592975, z: 101.36007125497837 }, { x: 102.55568155101365, z: 145.60804248652914 }],
    ['pass', 5, { x: 133.25959274237803, z: 66.74692407348483 }, { x: 80.55724892337406, z: 97.4627661746465 }],
  ];
  const K = kindOf('regional');
  for (const [kind, seed, from, to] of cases) {
    const sim = fresh(seed, kind), S = sim.S; S.players.p1.money = 1e9;
    const old = planRail(S, 'p1', { kind: 'regional', from, to, runOut: false });
    assert.ok(old.ok && stationRoom(old.lay.samples, old.lay.profile.kind, K.stationLength, 0) < 0, 'the old plan had no room (else this case tests nothing)');
    const p = planRail(S, 'p1', { kind: 'regional', from, to });
    assert.ok(p.ok, p.why);
    assert.deepEqual(p.tight, []);
    assert.ok(stationRoom(p.lay.samples, p.lay.profile.kind, K.stationLength, 0) >= 0, 'room for a platform at the start');
    assert.ok(p.lay.profile.grade <= K.maxGrade * RAIL_GRADE * 1.001, 'still within the grade');
    assert.ok(p.lengths.bridge > 0, 'and it still bridges the river');
    // …and the station tool, tapped at that end of the built line, builds one
    const r = sim.command('p1', { type: 'rail', kind: 'regional', from, to });
    assert.ok(r.ok, r.why);
    const e = graphOf(S).edges()[0], at = e.pts[Math.round(4 / (e.step || 0.25))];
    const ghost = planStation(S, 'p1', { x: at.x, z: at.z });
    assert.ok(ghost.ok, ghost.why);
    assert.ok(ghost.near.s < K.stationLength + 10, 'near the end, not slid away down the line');
    const st = sim.command('p1', { type: 'station', x: at.x, z: at.z });
    assert.ok(st.ok, st.why);
  }
});

test('a line on easy ground is laid exactly as before (the run-out only steps in when an end has no room)', () => {
  const sim = fresh(3), S = sim.S;
  const { A, B } = twoTowns(sim);
  S.players.p1.money += 300000;
  const out = railBetween(sim, A, B);
  assert.deepEqual(out[0], ['rail', true, 109074]);
  assert.equal(out[1][1], 2);
});

test('traffic follows people: no cars on the streets of an empty town, cars once it has homes and jobs', async () => {
  const { carsOn } = await import('../js/sim/consts.js');
  const { scriptTown } = await import('../tools/play-town.mjs');
  const { N } = await import('../js/sim/worldgen.js');
  assert.equal(carsOn(0), 0);
  assert.ok(carsOn(1) > 0 && carsOn(120) > carsOn(10));
  const cars = S => { let n = 0, roads = 0; for (let i = 0; i < N * N; i++) if (S.road[i]) { roads++; n += carsOn(S.maps.traffic[i]); } return { n, roads }; };
  // streets, a Town Hall, power and water — and nothing zoned: nobody lives there
  const empty = fresh(3), E = empty.S;
  const cmd = empty.command.bind(empty);
  empty.command = (pid, c) => c.type === 'zone' ? { ok: false, why: 'not in this test' } : cmd(pid, c);
  scriptTown(empty);
  for (let d = 0; d < 65; d++) empty.day();
  assert.equal(E.towns[0].pop, 0);
  assert.ok(cars(E).roads > 100);
  assert.equal(cars(E).n, 0, 'an empty town draws no cars');
  // the same town zoned: people, so cars
  const full = fresh(3); scriptTown(full);
  for (let d = 0; d < 200; d++) full.day();
  assert.ok(full.S.towns[0].pop > 500);
  assert.ok(cars(full.S).n > 20, 'a lived-in town has traffic');
});

test('goods: the forecast before you build is what the line then does; a big town and a village is said to lose', async () => {
  const { goodsForecast, goodsPartner, townNear } = await import('../js/sim/rail.js');
  const { forecastText } = await import('../js/ui/goods.js');
  const sim = fresh(), S = sim.S;
  const { A, B } = twoTowns(sim);
  for (let k = 0; k < 720; k++) sim.day();
  S.players.p1.money = 2e6;
  for (const row of railBetween(sim, A, B)) assert.ok(row[1], JSON.stringify(row));
  const e = graphOf(S).edges()[0], depots = [];
  for (const [k0, step] of [[14, 3], [e.pts.length - 15, -3]]) {
    let r = null, at = null;
    for (let k = k0; k > 0 && k < e.pts.length; k += step) {
      at = e.pts[k];
      if (depots.length === 1 && !r) {
        // the second depot's ghost: its partner is the town that already has a depot
        const town = townNear(S, at.x, at.z, 48), other = goodsPartner(S, town, 'p1');
        assert.equal(other, townNear(S, graphOf(S).station(depots[0]).x, graphOf(S).station(depots[0]).z, 48));
      }
      if ((r = sim.command('p1', { type: 'station', x: at.x, z: at.z, depot: true })).ok) break;
    }
    assert.ok(r.ok, r.why); depots.push(r.station);
  }
  const [ta, tb] = depots.map(id => { const st = graphOf(S).station(id); return townNear(S, st.x, st.z, 48); });
  assert.notEqual(ta, tb);
  // run to the last day before a month's accounts, forecast, then let the month close
  const line = sim.command('p1', { type: 'line', stations: depots, trains: 1 });
  assert.ok(line.ok, line.why);
  for (let k = 0; k < 31; k++) sim.day();
  const f = goodsForecast(S, ta, tb, 1);
  for (let k = 0; k < 30; k++) sim.day();
  const L = S.lines.find(l => l.id === line.id);
  assert.ok(f.ok && f.loads > 0);
  assert.ok(Math.abs(L.riders - f.loads) <= Math.max(5, f.loads * 0.12), `forecast ${f.loads} loads, the line carried ${L.riders}`);
  assert.equal(f.net, f.income - f.upkeep);
  assert.equal(f.upkeep, S._D.transit.kinds.freight.trainUpkeep);
  // a village on one side: few shops and little industry there — the forecast is a loss and says who holds it back
  const V = S.towns[tb], keep = { jobsC: V.jobsC, jobsI: V.jobsI };
  Object.assign(V, { jobsC: 36, jobsI: 0 });
  const small = goodsForecast(S, ta, tb, 1), txt = forecastText(S, small);
  assert.ok(small.net < 0 && small.loads <= 36 * 0.3 * 1.5 + 1);
  assert.equal(txt.kind, 'warn');
  assert.match(txt.text, new RegExp(`${V.name}'s shops \\(36 jobs\\) hold the trade back: it pays from about [\\d,]+ jobs`));
  assert.match(txt.text, /a train costs ₡500 a month to run/);
  // the size it names is right: that many matched jobs make one train's running cost
  const T = S._T, per = (T.freightShare ?? 0.3) * (small.match ? (T.freightMatch ?? 1.5) : 1);
  assert.ok(small.pays * per * 5 >= 500 && (small.pays - 10) * per * 5 < 500);
  Object.assign(V, keep);
  assert.equal(goodsForecast(S, ta, ta).ok, false);
  assert.equal(forecastText(S, goodsForecast(S, ta, tb, 1)).kind, f.net >= 0 ? 'ok' : 'warn');
});

test('the late game: a short grid is said with numbers and the plant of its age; fires are counted; there is always a goal', async () => {
  const { shortfalls, shortText, lateGoal, openMakers } = await import('../js/ui/short.js');
  const { nextReach, burntLastYear, startFire, FIRE_SAVED } = await import('../js/sim/growth.js');
  const { MILESTONES } = await import('../js/sim/towns.js');
  const { scriptTown } = await import('../tools/play-town.mjs');
  const sim = fresh(3), S = sim.S, D = S._D; scriptTown(sim);
  for (let d = 0; d < 400; d++) sim.day();
  const t = S.towns[0], G = S.grids.find(g => g.towns.includes(0));
  assert.ok(t.pop > 1000 && G);
  // ---- a grid short of power and water
  const real = { power: { ...G.power }, water: { ...G.water } };
  G.power = { supply: 420, use: 300 }; G.water = { supply: 500, use: 500 };
  assert.deepEqual(shortfalls(S, D, 'p1'), [], 'a grid that makes what it uses is not on the list');
  G.power = { supply: 420, use: 1660 }; G.water = { supply: 500, use: 2900 };
  let sf = shortfalls(S, D, 'p1');
  assert.deepEqual(sf.map(s => s.kind), ['water', 'power'], 'worst first');
  const pw = sf.find(s => s.kind === 'power'), wt = sf.find(s => s.kind === 'water');
  assert.equal(pw.short, 1240);
  // today: coal is the cheapest cover (1,660 × 1.15 − 420 = 1,489 MW → 4 Coal Plants); a dam needs a river, so it is never the plain answer
  assert.equal(pw.best.def.id, 'power_coal'); assert.equal(pw.best.n, 4);
  assert.match(shortText(pw), new RegExp(`^${t.name} is 1,240 MW short of power — add 4 Coal Plants \\(₡240,000\\)$`));
  // water: pumps are cheaper but need a shore — towers are offered as the answer that stands anywhere
  assert.equal(wt.best.def.id, 'water_pump'); assert.equal(wt.best.n, 4); assert.equal(wt.alt.def.id, 'water_tower'); assert.equal(wt.alt.n, 12);
  assert.match(shortText(wt), /is 2,400 kL short of water — add 4 Water Pumps on a shore, or 12 Water Towers$/);
  // the Green Age with Reach for it: one Fusion Plant, and no coal on the list any more
  S.age = 2; t.reach = 40000;
  assert.ok(!openMakers(S, D, 'power', t.reach).some(b => b.id === 'power_coal'));
  sf = shortfalls(S, D, 'p1');
  const fz = sf.find(s => s.kind === 'power');
  assert.equal(fz.best.def.id, 'power_gas');                     // 5 Gas Plants ₡425,000 beat one Fusion Plant ₡600,000 for 1,489 MW
  // a bigger gap: ten Gas Plants would be cheaper by a little — a set of more than six buildings is not offered when a smaller one exists
  G.power = { supply: 420, use: 2900 };
  assert.match(shortText(shortfalls(S, D, 'p1').find(s => s.kind === 'power')), /is 2,480 MW short of power — add 1 Fusion Plant \(₡600,000\)$/);
  Object.assign(G, real); S.age = 0;
  // ---- fires: the event says whether a station will reach it, and a burnt building is counted for a year
  const b = Object.values(S.buildings).find(x => !x.civic && x.s === 0);
  S.maps.fire.fill(0);
  sim.changes();
  startFire(S, b);
  const ev = sim.changes().events.find(e => e.kind === 'fire');
  assert.equal(ev.cover, 0); assert.ok(!(ev.cover > FIRE_SAVED));
  S.maps.fire.fill(0);
  let burnt = false; for (let d = 0; d < 45 && !burnt; d++) { sim.day(); S.maps.fire.fill(0); burnt = !!sim.changes().events?.some(e => e.kind === 'burnt' && e.b === b.id); }
  assert.ok(burnt, 'with no cover it burns down');
  assert.ok(burntLastYear(S, t) >= 1);
  const lostNow = burntLastYear(S, t), day = S.day; S.day += 400;
  assert.equal(burntLastYear(S, t), 0, 'a year on it no longer counts'); S.day = day;
  assert.equal(JSON.parse(JSON.stringify(sim.snapshot())).towns[0].burnt.length, lostNow, 'the count reaches the page');
  // ---- a goal when nothing is wrong: the next density first, then a landmark, then the region's next name
  t.reach = 700;
  let g = lateGoal(S, D, S._T, 'p1', { nextReach, milestones: MILESTONES });
  assert.match(g.text, /^High density open at Reach 4,000 — .* has 700/);
  t.reach = 70000; S.players.p1.money = 600000;
  g = lateGoal(S, D, S._T, 'p1', { nextReach, milestones: MILESTONES });
  assert.match(g.text, /can build the Expo Center now \(₡500,000\)/); assert.equal(g.go.building, 'landmark_expo');
  S.players.p1.money = 1000;
  assert.match(lateGoal(S, D, S._T, 'p1', { nextReach, milestones: MILESTONES }).text, /^Arcology blocks open at Reach 80,000/);
  t.reach = 90000; S.age = 3;
  assert.match(lateGoal(S, D, S._T, 'p1', { nextReach, milestones: MILESTONES }).text, /^The Space Elevator needs Reach 150,000 — .* has 90,000$/);
});
