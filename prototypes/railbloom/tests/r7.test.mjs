// R7 (the second day): what the fresh-eyes playtest found, held as rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../js/sim/sim.js';
import { loadState } from '../js/sim/state.js';
import { planRoad } from '../js/sim/build.js';
import { joinsGrid, SERVICE_REACH } from '../js/sim/utilities.js';
import { graphOf, planStation } from '../js/sim/rail.js';
import { N, PARCEL } from '../js/sim/worldgen.js';
import { loadData, loadTuning } from './setup.mjs';
import { scriptTown } from '../tools/play-town.mjs';
import { twoTowns, railBetween } from '../tools/two-towns.mjs';

const fresh = (seed = 3, over = {}) => createSim({ data: loadData(), tuning: loadTuning(over), opts: { seed, kind: 'valley' } });
/** A flat dry land tile, bought: → its corner. */
function land(sim) {
  const S = sim.S, W = S.world;
  const p = W.parcels.filter(p => p.trait === 'plain' || p.trait === 'farm').map(p => { let wet = 0, lo = 1e9, hi = -1e9; for (let z = p.pz * PARCEL; z < (p.pz + 1) * PARCEL; z++) for (let x = p.px * PARCEL; x < (p.px + 1) * PARCEL; x++) { if (W.water[z * N + x]) wet++; const h = W.H[z * (N + 1) + x]; lo = Math.min(lo, h); hi = Math.max(hi, h); } return { p, s: wet * 10 + hi - lo }; }).sort((a, b) => a.s - b.s)[0].p;
  assert.ok(sim.command('p1', { type: 'buy', parcel: p.id }).ok);
  return [p.px * PARCEL, p.pz * PARCEL];
}
const place = (sim, id, x, z) => { for (let r = 0; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const q = sim.command('p1', { type: 'place', id, x: x + dx, z: z + dz, rot: 0 }); if (q.ok) return [x + dx, z + dz]; } assert.fail('no room for ' + id); };

test('a street drawn on the diagonal carries power', () => {
  const sim = fresh(), S = sim.S, [x0, z0] = land(sim);
  place(sim, 'townhall', x0 + 4, z0 + 4);
  const diag = Array.from({ length: 12 }, (_, k) => [x0 + 8 + k, z0 + 8 + k]);
  assert.ok(sim.command('p1', { type: 'road', kind: 1, path: diag }).ok);
  const [px, pz] = place(sim, 'power_wind', x0 + 6, z0 + 8);
  assert.ok(Math.max(Math.abs(px - (x0 + 8)), Math.abs(pz - (z0 + 8))) <= SERVICE_REACH + 1);
  assert.ok(sim.command('p1', { type: 'zone', zone: 1, den: 1, rect: [x0 + 20, z0 + 17, x0 + 22, z0 + 18] }).ok);     // beside the far end of the diagonal
  for (let k = 0; k < 31; k++) sim.day();
  const lit = []; for (let z = z0 + 17; z <= z0 + 18; z++) for (let x = x0 + 20; x <= x0 + 22; x++) if (S.zone[z * N + x]) lit.push(S.util[z * N + x] & 1);
  assert.ok(lit.length && lit.every(Boolean), 'the zone at the far end of a diagonal street has power');
});

test('a plant a few tiles off the street still feeds it; one far away does not, and the ghost can tell', () => {
  for (const [gap, want] of [[2, true], [SERVICE_REACH, true], [SERVICE_REACH + 3, false]]) {
    const sim = fresh(), S = sim.S, [x0, z0] = land(sim);
    place(sim, 'townhall', x0 + 4, z0 + 24);
    const road = Array.from({ length: 14 }, (_, k) => [x0 + 6 + k, z0 + 16]);
    assert.ok(sim.command('p1', { type: 'road', kind: 1, path: road }).ok);
    assert.ok(sim.command('p1', { type: 'zone', zone: 1, den: 1, rect: [x0 + 6, z0 + 17, x0 + 12, z0 + 17] }).ok);
    const px = x0 + 14, pz = z0 + 16 - gap - 1;        // a 1 × 1 turbine with `gap` empty tiles between it and the street
    assert.equal(joinsGrid(S, px, pz, 1, 1), want, `ghost, ${gap} tiles off`);
    const r = sim.command('p1', { type: 'place', id: 'power_wind', x: px, z: pz, rot: 0 });
    if (!r.ok) continue;                               // the land said no (a slope): nothing to check on this map
    for (let k = 0; k < 31; k++) sim.day();
    assert.equal(!!(S.util[(z0 + 17) * N + x0 + 8] & 1), want, `${gap} tiles off the street`);
  }
});

test('streets on buildable land: few bridge or tunnel stubs, and a street can cross a street', () => {
  let streets = 0, refused = 0, stubs = 0;
  for (const seed of [1, 2, 3]) {
    const sim = fresh(seed), S = sim.S; S.players.p1.money = 1e9;
    for (const p of S.world.parcels.filter(p => p.trait === 'plain' || p.trait === 'farm')) {
      sim.command('p1', { type: 'buy', parcel: p.id });
      const x0 = p.px * 32, z0 = p.pz * 32, lines = [];
      for (const z of [8, 14, 20]) lines.push(Array.from({ length: 22 }, (_, k) => [x0 + 5 + k, z0 + z]));
      for (const x of [9, 16, 23]) lines.push(Array.from({ length: 22 }, (_, k) => [x0 + x, z0 + 5 + k]));
      for (const path of lines) {
        if (path.some(([x, z]) => S.world.water[z * N + x])) continue;
        const r = planRoad(S, 'p1', { kind: 1, path }); streets++;
        if (!r.ok) { refused++; continue; }
        if (r.lengths.bridge >= 1 || r.lengths.tunnel >= 1) stubs++;
        sim.command('p1', { type: 'road', kind: 1, path });
      }
    }
  }
  assert.ok(streets > 200);
  assert.ok(refused / streets < 0.05, `refused ${refused} of ${streets} (was 13 % before R7)`);
  assert.ok(stubs / streets < 0.06, `stubs ${stubs} of ${streets}`);
});

test('a station slides along the track to where it fits, and the ghost and the command agree', () => {
  const sim = fresh(), S = sim.S;
  const { A, B } = twoTowns(sim); S.players.p1.money = 1e7;
  assert.ok(railBetween(sim, A, B)[0][1]);
  const e = graphOf(S).edges()[0];
  let asked = 0;
  for (let k = 2; k < e.pts.length - 2; k += 7) {
    const p = planStation(S, 'p1', { x: e.pts[k].x, z: e.pts[k].z });
    if (!p.ok) continue;
    asked++;
    const before = graphOf(S).stations().length, r = sim.command('p1', { type: 'station', x: e.pts[k].x, z: e.pts[k].z });
    if (r.ok) assert.equal(graphOf(S).stations().length, before + 1);
    else assert.fail(`the ghost said yes, the command said: ${r.why}`);
  }
  assert.ok(asked >= 2);
  const names = graphOf(S).stations().map(s => s.name);
  assert.equal(new Set(names).size, names.length, 'no two stations share a name: ' + names.join(', '));
});

test('the first line between two towns: a report with both towns\' Reach before and after, and one grant', () => {
  const sim = fresh(), S = sim.S;
  const { A, B } = twoTowns(sim);
  const run = d => { const ev = []; for (let k = 0; k < d; k++) { sim.day(); ev.push(...(sim.changes().events || [])); } return ev; };
  run(540);
  S.players.p1.money = 1e6;
  for (const row of railBetween(sim, A, B)) assert.ok(row[1], JSON.stringify(row));
  const cash = sim.purse('p1');
  const ev = run(60).filter(e => e.kind === 'linked');
  assert.equal(ev.length, 1);
  const L = ev[0];
  assert.equal(L.mode, 'rail');
  assert.equal(L.grant, S._T.firstLineGrant);
  for (const [was, now] of L.reach) assert.ok(now > was, `Reach rose: ${was} → ${now}`);
  assert.ok(S.log.some(l => l.what === 'Regional grant' && l.amount === S._T.firstLineGrant));
  assert.ok(sim.purse('p1') > cash);
  // never twice: not next month, not after a save and load
  assert.equal(run(90).filter(e => e.kind === 'linked').length, 0);
  const again = createSim({ data: loadData(), tuning: loadTuning(), state: loadState(JSON.parse(JSON.stringify(sim.save()))) });
  const ev2 = []; for (let k = 0; k < 60; k++) { again.day(); ev2.push(...(again.changes().events || [])); }
  assert.equal(ev2.filter(e => e.kind === 'linked').length, 0);
  // the knob is read
  const none = fresh(3, { firstLineGrant: 0 }); const t2 = twoTowns(none); for (let k = 0; k < 400; k++) none.day(); none.S.players.p1.money = 1e6; railBetween(none, t2.A, t2.B);
  const ev3 = []; for (let k = 0; k < 60; k++) { none.day(); ev3.push(...(none.changes().events || [])); }
  assert.equal(ev3.find(e => e.kind === 'linked')?.grant, 0);
});

test('a save from before R7 (no rail keys) loads, keeps its link and gets no second "linked" report', () => {
  const sim = fresh(), S = sim.S;
  const { A, B } = twoTowns(sim);
  for (let k = 0; k < 400; k++) sim.day();
  S.players.p1.money = 1e6; railBetween(sim, A, B);
  for (let k = 0; k < 60; k++) sim.day();
  const old = JSON.parse(JSON.stringify(sim.save())); delete old.railKeys; delete old.milestones['First line']; old.log = old.log.filter(l => l.what !== 'Regional grant');
  const again = createSim({ data: loadData(), tuning: loadTuning(), state: loadState(old) });
  const cash = again.purse('p1'), ev = [];
  for (let k = 0; k < 60; k++) { again.day(); ev.push(...(again.changes().events || [])); }
  assert.ok(again.S.towns.every(t => t.links.some(l => l.mode === 'rail')));
  assert.equal(ev.filter(e => e.kind === 'linked').length, 0);
  assert.ok(!again.S.log.some(l => l.what === 'Regional grant'));
  assert.ok(Math.abs(again.purse('p1') - cash) < 200000);
});

test('goods: a freight line between two depots on regional rail pays, and lifts demand for industry', () => {
  const sim = fresh(), S = sim.S;
  const { A, B } = twoTowns(sim);
  for (let k = 0; k < 720; k++) sim.day();
  S.players.p1.money = 2e6;
  for (const row of railBetween(sim, A, B)) assert.ok(row[1], JSON.stringify(row));
  const g = () => graphOf(S), e = g().edges()[0];
  // a depot needs regional rail; a station tool on it stays a station
  const depots = [];
  for (const [k0, step] of [[14, 3], [e.pts.length - 15, -3]]) {
    let r = null; for (let k = k0; k > 0 && k < e.pts.length && !(r = sim.command('p1', { type: 'station', x: e.pts[k].x, z: e.pts[k].z, depot: true })).ok; k += step);
    assert.ok(r.ok, r.why); depots.push(r.station);
    assert.equal(g().station(r.station).kind, 'freight');
    assert.match(r.name, /Goods Yard|Sidings/);
  }
  const before = S.towns.map(t => ({ i: t.demand.i }));
  const line = sim.command('p1', { type: 'line', stations: depots, trains: 1 });
  assert.ok(line.ok, line.why);
  for (let k = 0; k < 60; k++) sim.day();
  const L = S.lines.find(l => l.id === line.id);
  assert.equal(L.kind, 'freight');
  assert.ok(L.riders > 0 && L.income > 0, `loads ${L.riders}, income ${L.income}`);
  assert.equal(L.income, Math.round(L.riders * S._D.transit.kinds.freight.fare));
  assert.ok(S.towns.every(t => t.goods > 0), 'both towns trade');
  // a freight line is not a passenger link: the towns' rail link still comes from the passenger line alone
  assert.ok(S.towns.every(t => t.links.filter(l => l.mode === 'rail').length === 1));
  // the knob is read: no share, no goods
  S._T = { ...S._T, freightShare: 0 };
  for (let k = 0; k < 31; k++) sim.day();
  assert.equal(L.riders, 0);
});
