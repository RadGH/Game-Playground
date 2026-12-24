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
