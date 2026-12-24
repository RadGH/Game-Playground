// R9: how often does a rail line that starts on high ground beside a river leave no room for a station at that end?
// For every map kind and a few seeds: starts on dry land a few tiles back from a river, standing well above it, the
// line drawn straight across the river and on. Counts the plans whose first stretch has no room for a platform
// (rail.js stationRoom — the same rules the station tool applies).
//   node tools/rail-ends.mjs [seeds=6] [--list]
import { createSim } from '../js/sim/sim.js';
import { planRail, stationRoom, groundAtDraw } from '../js/sim/rail.js';
import { N, WATER, MAP_KINDS } from '../js/sim/worldgen.js';
import { kindOf } from '../../../transitkit/js/kit.js';
import { loadData, loadTuning } from '../tests/setup.mjs';
import { hash01 } from '../js/sim/rng.js';

/** Starts on a bluff: dry, `back` tiles from a river tile, at least `rise` m above its surface; the line crosses the river. */
export function bluffStarts(W, { back = 12, rise = 9, flat = 8, far = 46, max = 40, seed = 1 } = {}) {
  const out = [];
  for (let k = 0; k < 60000 && out.length < max; k++) {
    const x = 20 + Math.floor(hash01(k, seed, 1) * (N - 40)), z = 20 + Math.floor(hash01(k, seed, 2) * (N - 40));
    if (W.water[z * N + x] !== WATER.RIVER) continue;
    const a = hash01(k, seed, 3) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a);
    // walk out of the river to its bank, then `back` tiles more
    let t = 0; while (t < 12 && W.water[Math.floor(z + uz * t) * N + Math.floor(x + ux * t)]) t++;
    if (t >= 12) continue;
    const sx = x + ux * (t + back), sz = z + uz * (t + back), ex = x - ux * far, ez = z - uz * far;
    if ([sx, sz, ex, ez].some(v => v < 6 || v > N - 6)) continue;
    let dry = true; for (let q = t; q <= t + back + 8; q++) if (W.water[Math.floor(z + uz * q) * N + Math.floor(x + ux * q)]) dry = false;
    if (!dry || W.water[Math.floor(ez) * N + Math.floor(ex)]) continue;
    const h = W.H[Math.floor(sz) * (N + 1) + Math.floor(sx)];
    if (h - W.wl[z * N + x] < rise) continue;
    // …and the top is level enough for a platform: the first `flat` tiles towards the river rise or fall under 4 m
    let level = true; for (let q = 1; q <= flat; q++) { const hq = W.H[Math.floor(sz - uz * q) * (N + 1) + Math.floor(sx - ux * q)]; if (Math.abs(hq - h) > 4) level = false; }
    if (!level) continue;
    out.push({ from: { x: sx + 0.3, z: sz + 0.3 }, to: { x: ex + 0.3, z: ez + 0.3 }, rise: h - W.wl[z * N + x] });
  }
  return out;
}

if (process.argv[1] && /rail-ends\.mjs$/.test(process.argv[1])) {
  const seeds = +(process.argv[2] || 6), list = process.argv.includes('--list');
  for (const runOut of [false, true]) {
  let plans = 0, ok = 0, noRoom = 0, cost = 0, tunnel = 0, bridge = 0;
  const len = kindOf('regional').stationLength;
  for (const mk of MAP_KINDS) for (let seed = 1; seed <= seeds; seed++) {
    const sim = createSim({ data: loadData(), tuning: loadTuning(), opts: { seed, kind: mk.id } }), S = sim.S;
    S.players.p1.money = 1e9;
    for (const b of bluffStarts(S.world, { seed })) {
      plans++;
      const p = planRail(S, 'p1', { kind: 'regional', from: b.from, to: b.to, runOut });
      if (!p.ok) continue;
      ok++; cost += p.cost; tunnel += p.lengths.tunnel; bridge += p.lengths.bridge;
      const room = stationRoom(p.lay.samples, p.lay.profile.kind, len, 0);
      if (room < 0) { noRoom++; if (list) console.log(mk.id, seed, JSON.stringify(b.from), JSON.stringify(b.to), 'rise', Math.round(b.rise), p.lay.profile.kind.slice(0, 60).map(k => k[0]).join('')); }
    }
  }
  console.log(`${runOut ? 'R9 (level run-out)' : 'before'}: bluff starts ${plans}, plans ok ${ok}, no room for a station at the bluff end ${noRoom} (${(noRoom / Math.max(1, ok) * 100).toFixed(1)} %), mean cost ₡${Math.round(cost / Math.max(1, ok)).toLocaleString('en-US')}, tunnel ${(tunnel / Math.max(1, ok) * 16).toFixed(0)} m, bridge ${(bridge / Math.max(1, ok) * 16).toFixed(0)} m a line`);
  }
}
