// Realm Kit R7 (owner report 305: "Bridges should attempt to align at 90 degrees to the water, and minimize distance"):
// every water bridge's span and its angle to the river's flow (90° = square), per seed.
//   node realmkit/tools/bridge-stats.mjs [seed …]      (default 1 2 3)
import { generateRealm } from '../js/realm.js';
const seeds = process.argv.slice(2).map(Number); if (!seeds.length) seeds.push(1, 2, 3);
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1) : 0; };
for (const seed of seeds) {
  const t0 = Date.now(), realm = generateRealm({}, seed), W = realm.water, out = [];
  for (const b of realm.net.bridges) {
    if (b.dry || b.kind === 'ford' || b.kind === 'stepping') continue;
    const s = b.spec, dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz) || 1;
    const nr = W.near(b.at[0], b.at[1]); if (!nr || nr.seg < 0 || nr.tx === undefined) continue;
    const off = Math.acos(Math.min(1, Math.abs((dx * nr.tx + dz * nr.tz) / L))) * 180 / Math.PI;     // 90 = square to the flow
    out.push({ span: L, ang: off, w: b.width, over: L / Math.max(1, b.width) });
    if (process.env.WORST && (off < 70 || L / Math.max(1, b.width) > 3 || process.env.WORST === "all")) console.log("  worst", b.id, b.road || b.trail, b.tier, b.kind, b.at.join(","), "span", L.toFixed(0), "water", b.width, "angle", off.toFixed(0));
  }
  const ang = out.map(o => o.ang), span = out.map(o => o.span), over = out.map(o => o.over);
  console.log(JSON.stringify({ seed, bridges: out.length, spanMedian: q(span, 0.5), spanP90: q(span, 0.9), spanMax: q(span, 1), spanOverWater: { median: q(over, 0.5), p90: q(over, 0.9) },
    angleMedian: q(ang, 0.5), angleP10: q(ang, 0.1), within15: +(ang.filter(a => a >= 75).length / Math.max(1, ang.length)).toFixed(2), under60: ang.filter(a => a < 60).length, s: Math.round((Date.now() - t0) / 1000) }));
}
