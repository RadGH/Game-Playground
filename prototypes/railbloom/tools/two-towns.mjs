// Two scripted towns on the flattest land, then (unless --norail) a regional line between them: does the link raise
// Reach, growth and research? The lone-town run is the comparison (PLAN §3: alone is possible, just slower).
//   node tools/two-towns.mjs [seed] [yearsBefore] [yearsAfter] [--norail]
import { createSim } from '../js/sim/sim.js';
import { loadData, loadTuning } from '../tests/setup.mjs';
import { scriptTown } from './play-town.mjs';
import { N, PARCEL, tileSlope } from '../js/sim/worldgen.js';
import { graphOf } from '../js/sim/rail.js';

export function twoTowns(sim) {
  const S = sim.S, W = S.world;
  const flat = (p) => { let f = 0; for (let z = p.pz * PARCEL + 2; z < (p.pz + 1) * PARCEL - 2; z += 2) for (let x = p.px * PARCEL + 2; x < (p.px + 1) * PARCEL - 2; x += 2) if (!W.water[z * N + x] && tileSlope(W, x, z) < 3) f++; return f; };
  const list = W.parcels.filter(p => p.trait !== 'water' && p.trait !== 'mountain').map(p => ({ p, f: flat(p) })).sort((a, b) => b.f - a.f);
  const A = list[0].p, B = list.find(o => Math.abs(o.p.px - A.px) + Math.abs(o.p.pz - A.pz) >= 3 && o.f > 120)?.p;
  scriptTown(sim, 'p1', A.id); scriptTown(sim, 'p1', B.id);
  return { A, B };
}
export function railBetween(sim, A, B, { kind = 'regional', trains = 2 } = {}) {
  const S = sim.S, P = PARCEL, out = [];
  const ax = A.px * P + 16, az = A.pz * P + 16, bx = B.px * P + 16, bz = B.pz * P + 16;
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const r = sim.command('p1', { type: 'rail', kind, from: { x: ax + ux * 17.5 + 0.3, z: az + uz * 17.5 + 0.3 }, to: { x: bx - ux * 17.5 + 0.3, z: bz - uz * 17.5 + 0.3 } });
  out.push(['rail', r.ok, r.why || r.cost]);
  if (!r.ok) return out;
  const e = graphOf(S).edges()[0], ids = [];
  for (const [k0, st] of [[8, 2], [e.pts.length - 9, -2]]) for (let k = k0; k > 0 && k < e.pts.length; k += st) { const s = sim.command('p1', { type: 'station', x: e.pts[k].x, z: e.pts[k].z }); if (s.ok) { ids.push(s.station); break; } }
  out.push(['stations', ids.length]);
  if (ids.length === 2) { const l = sim.command('p1', { type: 'line', stations: ids, trains }); out.push(['line', l.ok, l.why || '']); }
  return out;
}

if (process.argv[1] && /two-towns\.mjs$/.test(process.argv[1])) {
  const args = process.argv.slice(2), seed = +(args[0] || 3), y1 = +(args[1] || 2), y2 = +(args[2] || 3), noRail = args.includes('--norail');
  const sim = createSim({ data: loadData(), tuning: loadTuning(), opts: { seed, kind: 'valley' } });
  const S = sim.S;
  const { A, B } = twoTowns(sim);
  const run = (days) => { for (let d = 0; d < days; d++) { sim.day(); sim.changes(); } };
  const report = (tag) => console.log(tag, S.towns.map(t => `${t.name} pop ${t.pop} reach ${t.reach} [${t.links.map(l => l.mode + ' ' + l.q.toFixed(2)).join(', ')}]`).join(' | '), `research ${S.research} (+${S.researchMonth}/mo) money ${sim.purse('p1')}`);
  run(y1 * 360); report('before');
  if (!noRail) { S.players.p1.money += 300000; console.log(JSON.stringify(railBetween(sim, A, B))); }
  run(y2 * 360); report('after ');
  console.log('lines', JSON.stringify(S.lines.map(l => ({ riders: l.riders, cap: l.capacity, crowd: +l.crowd.toFixed(2), income: l.income, upkeep: l.upkeep }))), 'age', S.age, 'year', 2026 + Math.floor(S.day / 360));
}
