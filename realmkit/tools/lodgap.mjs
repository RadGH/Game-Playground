// Realm Kit — how far the drawn ground at each level of detail sits from the true ground (no browser).
//   node realmkit/tools/lodgap.mjs [--seed N] [--n points]
// For each sampling spacing (2 m … 128 m) the drawn surface is the lattice of that spacing (heights asked with the
// spacing's own detail cut, js/nodebuild.js) split into the same triangles; it is compared with the finest ground at
// random points per province: the mean gap (negative = the far ground sits LOWER: trees float, mountains rise as you
// come near), the 99th percentile and the worst gap, and the same on rims and peaks only (the highest 10% of points of
// each 400 m window: what the owner sees float or sink).
import { generateRealm } from '../js/realm.js';
import { latticeHeights, setLatticeFilter } from '../js/nodebuild.js';
if (process.env.NOFILTER) setLatticeFilter(false);       // NOFILTER=1: the lattice without its prefilter (before)
import { rng } from '../js/noise.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const seed = +arg('seed', 1), NP = +arg('n', 600);
const realm = generateRealm({}, seed);
const R = rng(77);
/** The drawn height at (x, z) of a lattice of spacing s (the same triangles as the ground mesh). */
export function drawnAt(realm, x, z, s) {
  const i = Math.floor(x / s), j = Math.floor(z / s), u = x / s - i, v = z / s - j;
  const H = latticeHeights(realm, i * s - s, j * s - s, s, 4, 4);       // a 4×4 patch (the filter needs neighbours)
  const h = (a, b) => H[(b + 1) * 4 + a + 1];
  if (u >= v) return h(0, 0) + (h(1, 0) - h(0, 0)) * u + (h(1, 1) - h(1, 0)) * v;
  return h(0, 0) + (h(1, 1) - h(0, 1)) * u + (h(0, 1) - h(0, 0)) * v;
}
const byProv = new Map();
const g = realm.water.grid;
for (let k = 0; k < NP * 20 && [...byProv.values()].reduce((a, b) => a + b.length, 0) < NP * 12; k++) {
  const x = 1000 + R() * (realm.size - 2000), z = 1000 + R() * (realm.size - 2000);
  const p = g.provIds[g.prov[Math.floor(z / g.cell) * g.n + Math.floor(x / g.cell)]];
  if (p === 'ocean') continue;
  const a = byProv.get(p) || byProv.set(p, []).get(p); if (a.length < NP) a.push([x, z]);
}
const S = [2, 8, 32, 128];
const all = Object.fromEntries(S.map(s => [s, []])), rims = Object.fromEntries(S.map(s => [s, []]));
const t0 = Date.now();
for (const [prov, pts] of byProv) {
  const row = [];
  for (const s of S) {
    const gaps = [];
    for (const [x, z] of pts) {
      const t = realm.groundAt(x, z), d = drawnAt(realm, x, z, s) - t;
      gaps.push(d); all[s].push(d);
      // a rim or peak: higher than 8 points round it 60 m away
      let top = true; for (let q = 0; q < 8 && top; q++) if (realm.heightAt(x + 60 * Math.cos(q * 0.785), z + 60 * Math.sin(q * 0.785), 4) > t) top = false;
      if (top) rims[s].push(d);
    }
    const m = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    row.push(`${s}m mean ${m.toFixed(2)} worst ${Math.max(...gaps.map(Math.abs)).toFixed(1)}`);
  }
  console.log(prov.padEnd(16), row.join(' | '));
}
const pct = (a, q) => { const b = a.map(Math.abs).sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * q))] || 0; };
for (const s of S) {
  const a = all[s], r = rims[s], mean = v => v.reduce((x, y) => x + y, 0) / Math.max(1, v.length);
  console.log(`ALL ${String(s).padStart(3)} m: mean ${mean(a).toFixed(2)}  p99 ${pct(a, 0.99).toFixed(1)}  worst ${pct(a, 1).toFixed(1)}  | rims/peaks (${r.length}): mean ${mean(r).toFixed(2)}  p99 ${pct(r, 0.99).toFixed(1)}`);
}
console.log('took', Date.now() - t0, 'ms');
