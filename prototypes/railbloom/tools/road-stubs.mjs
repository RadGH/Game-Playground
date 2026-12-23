// How often does a plain street on buildable land get a bridge or tunnel it should not need — or fail to cross
// another street? (R7: "Roads can only meet on the ground" on gentle grass.)   node tools/road-stubs.mjs [seeds]
import { createSim } from '../js/sim/sim.js';
import { planRoad } from '../js/sim/build.js';
import { loadData, loadTuning } from '../tests/setup.mjs';
const seeds = +(process.argv[2] || 8);
const byTrait = {}, allTrait = {};
let streets = 0, stub = 0, fail = 0, crossFail = 0, cross = 0, why = {};
for (let seed = 1; seed <= seeds; seed++) {
  const sim = createSim({ data: loadData(), tuning: loadTuning(), opts: { seed, kind: 'valley' } }), S = sim.S;
  S.players.p1.money = 1e9;
  for (const p of S.world.parcels.filter(p => ['plain', 'farm', 'forest', 'port', 'beach'].includes(p.trait))) {
    sim.command('p1', { type: 'buy', parcel: p.id });
    const x0 = p.px * 32, z0 = p.pz * 32;
    const lines = [];
    for (const z of [8, 14, 20]) lines.push(Array.from({ length: 22 }, (_, k) => [x0 + 5 + k, z0 + z]));
    for (const x of [9, 16, 23]) lines.push(Array.from({ length: 22 }, (_, k) => [x0 + x, z0 + 5 + k]));
    lines.push(Array.from({ length: 18 }, (_, k) => [x0 + 6 + k, z0 + 6 + k]));
    for (const [n, path] of lines.entries()) {
      if (path.some(([x, z]) => S.world.water[z * 256 + x])) continue;      // dry streets only
      const r = planRoad(S, 'p1', { kind: 1, path });
      streets++; allTrait[p.trait] = (allTrait[p.trait] || 0) + 1; if (n >= 3) cross++;
      if (!r.ok) { byTrait[p.trait] = (byTrait[p.trait] || 0) + 1; fail++; if (n >= 3 && /meet|join/.test(r.why)) crossFail++; why[r.why] = (why[r.why] || 0) + 1; continue; }
      if (r.lengths.bridge >= 1 || r.lengths.tunnel >= 1) stub++;
      sim.command('p1', { type: 'road', kind: 1, path });
    }
  }
}
console.log(`dry streets ${streets}: with a bridge / tunnel ${stub} (${(stub / streets * 100).toFixed(1)} %), refused ${fail} (${(fail / streets * 100).toFixed(1)} %), crossing streets refused (a bridge or tunnel in the way) ${crossFail} of ${cross}`);
console.log(why, "refused by land", byTrait, "of", allTrait);
