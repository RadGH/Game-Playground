// Realm Kit — how rough the walked ground is for a vehicle (V3, 2026-12-11). The lead's sampler: random spots over the
// middle 80 % of the realm, dry, not steeper than 30° along a random heading, read on realm.groundAt (the 2 m drawn
// ground every vehicle drives on).
//   bump   over a 4 m wheelbase: the most the ground at −1, 0, +1 m strays off the line between the two ends (m)
//   grade  change over 4 m: |slope ahead − slope behind| (a crest or a dip)
//   roll   side tilt over a 1.6 m track (tan)
//
//   import { roughness } from './roughness.mjs'; roughness(realm, { tries: 20000 }) → { n, bump: {p50,p90,p99,over}, … }
//   node realmkit/tools/roughness.mjs [seed…]       a fresh realm per seed (≈ 20 s each)
const GENTLE = Math.tan(25 * Math.PI / 180);
const P = (a, p) => +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(3);
/** The world grid's slope (tan) round a point over 32 m (what Realm Kit calls gentle: under ~25°). */
export function gridSlope(realm, x, z) {
  const m = realm.planH, d = 16;
  return Math.hypot(m(x + d, z) - m(x - d, z), m(x, z + d) - m(x, z - d)) / (2 * d);
}
export function roughness(realm, { tries = 20000, seed = 12345, centre = null } = {}) {
  const S = realm.size || 32768, [cx, cz] = centre || [S / 2, S / 2], gentle = []; let rnd = seed; const r = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  const bump = [], roll = [], grade = [], T30 = Math.tan(30 * Math.PI / 180);
  for (let k = 0; k < tries; k++) {
    // the realm spans [0, S]: centre the window (the lead's first script sampled round 0: ¾ of it past the edge)
    const X = (r() - 0.5) * S * 0.8 + cx, Z = (r() - 0.5) * S * 0.8 + cz, a = r() * Math.PI * 2;
    const gs = gridSlope(realm, X, Z);
    const w = realm.waterAt(X, Z); if (w != null && w > realm.groundAt(X, Z) - 0.2) continue;
    const c = Math.cos(a), s = Math.sin(a), h = (f, l) => realm.groundAt(X + f * c - l * s, Z + f * s + l * c);
    const g = (h(2, 0) - h(-2, 0)) / 4; if (Math.abs(g) > T30) continue;
    let mx = 0; const e0 = h(-2, 0), e1 = h(2, 0);
    for (const f of [-1, 0, 1]) mx = Math.max(mx, Math.abs(h(f, 0) - (e0 + e1) / 2 - f * g));
    bump.push(mx);
    if (gs < GENTLE) gentle.push(mx);
    roll.push(Math.abs(h(0, 0.8) - h(0, -0.8)) / 1.6);
    grade.push(Math.abs((h(4, 0) - h(0, 0)) / 4 - (h(0, 0) - h(-4, 0)) / 4));
  }
  const st = (a, lim) => { a.sort((p, q) => p - q); return { p50: P(a, 0.5), p90: P(a, 0.9), p99: P(a, 0.99), over: +(a.filter(v => v > lim).length / a.length).toFixed(3) }; };
  return { n: bump.length, bump: st(bump, 0.15), grade: st(grade, 0.25), roll: st(roll, Math.tan(22 * Math.PI / 180)), gentle: { share: +(gentle.length / bump.length).toFixed(3), bump: st(gentle, 0.15) } };
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  const { generateRealm } = await import('../js/realm.js');
  for (const seed of (process.argv.slice(2).length ? process.argv.slice(2) : ['1']).map(Number)) {
    const realm = generateRealm({}, seed);
    console.log('seed', seed, JSON.stringify(roughness(realm)));
  }
}
