// A scripted mayor: founds a town on good land, lays a street grid, power, water, zones — then runs the clock.
//   node tools/play-town.mjs [seed] [years]
import { createSim } from '../js/sim/sim.js';
import { N, PARCEL, PN, tileSlope } from '../js/sim/worldgen.js';
import { loadData, loadTuning } from '../tests/setup.mjs';

export function scriptTown(sim, pid = 'p1', parcelPick = null) {
  const S = sim.S, W = S.world;
  // the flattest dry land tile
  let best = -1, bs = -1;
  for (const p of W.parcels) {
    if (S.parcels[p.id].owner) continue;
    let flat = 0;
    for (let z = p.pz * PARCEL + 2; z < (p.pz + 1) * PARCEL - 2; z++) for (let x = p.px * PARCEL + 2; x < (p.px + 1) * PARCEL - 2; x++) if (!W.water[z * N + x] && tileSlope(W, x, z) < 3) flat++;
    if (flat > bs) { bs = flat; best = p.id; }
  }
  const pi = parcelPick ?? best, px = (pi % PN) * PARCEL, pz = Math.floor(pi / PN) * PARCEL;
  const log = [];
  const run = (c) => { const r = sim.command(pid, c); log.push([c.type, r.ok, r.why || '']); return r; };
  run({ type: 'buy', parcel: pi });
  // a grid of streets every 6 tiles; zones between
  for (let z = pz + 3; z < pz + PARCEL - 2; z += 6) run({ type: 'road', kind: 1, path: Array.from({ length: PARCEL - 6 }, (_, k) => [px + 3 + k, z]) });
  for (let x = px + 3; x < px + PARCEL - 2; x += 6) run({ type: 'road', kind: 1, path: Array.from({ length: PARCEL - 6 }, (_, k) => [x, pz + 3 + k]) });
  const tryPlace = (id) => { for (let z = pz + 4; z < pz + PARCEL - 4; z++) for (let x = px + 4; x < px + PARCEL - 4; x++) { const r = sim.command(pid, { type: 'place', id, x, z, rot: 0 }); if (r.ok) { log.push(['place', id, x, z]); return r; } } log.push(['place', id, 'FAILED']); return null; };
  tryPlace('townhall'); tryPlace('power_coal'); tryPlace('water_tower'); tryPlace('water_tower');
  for (let z = pz + 3; z < pz + PARCEL - 3; z += 6) for (let x = px + 3; x < px + PARCEL - 3; x += 6) {
    const k = ((x - px) / 6 + (z - pz) / 6) % 4, zone = k < 2 ? 1 : k === 2 ? 2 : 3;
    run({ type: 'zone', zone, den: 3, rect: [x + 1, z + 1, x + 5, z + 5] });
  }
  return { parcel: pi, log };
}

if (process.argv[1] && /play-town\.mjs$/.test(process.argv[1])) {
  const seed = +(process.argv[2] || 3), years = +(process.argv[3] || 2);
  const sim = createSim({ data: loadData(), tuning: loadTuning(), opts: { seed, kind: 'valley' } });
  const t0 = Date.now();
  const { log } = scriptTown(sim);
  console.log(log.filter(l => !l[1]).slice(0, 12));
  for (let d = 0; d < years * 360; d++) {
    sim.day();
    if (d % 90 === 89) { const t = sim.S.towns[0]; console.log(`day ${sim.S.day} pop ${t.pop} jobs ${t.jobs} C${t.jobsC} I${t.jobsI} demand ${JSON.stringify(t.demand)} reach ${t.reach} money ${sim.purse('p1')} blds ${Object.keys(sim.S.buildings).length} research ${sim.S.research} age ${sim.S.age}`); }
  }
  console.log('ms', Date.now() - t0);
}
