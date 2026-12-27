// Road Kit — a road's height profile, in metres. Pure.
//
// Transit Kit's trackProfile does the ground fit (grade limit, water floors, tunnels under enough rock, bridges landing on
// dry banks): the samples are handed over in its 16 m tiles and the answer turned back into metres. On top of it a road
// can be told to pass OVER or UNDER other roads at given distances (an overpass / underpass): the heights there are pushed
// up (down) and the change spreads out at the kind's grade, then rounded into a vertical curve.
//
//   roadProfile(samples, { groundAt, waterAt, kind | maxGrade, startY, endY, over: [{ s0, s1, y }], under: [...] })
//     → { y: Float32Array, ground, water, kind: string[], spans: [{ kind, s0, s1, i0, i1 }], ok, why? }
//   kinds: ground · cut · fill · bridge · tunnel (Transit Kit's SPAN_KINDS)
import { trackProfile, SPAN_KINDS } from '../../transitkit/js/profile.js';
import { kindOf } from './kinds.js';

export { SPAN_KINDS };
const TILE = 16;
export const OVER_CLEAR = 7.2;        // deck top over the road below: 5.0 m clearance + 1.6 m deck + a little
export const BRIDGE_GAP = 5.5;        // road this far above the ground = a bridge
export const TUNNEL_COVER = 10;       // ground this far above the road = a tunnel (less: a cutting)

export function roadProfile(samples, { groundAt, waterAt = () => false, kind = 'street', maxGrade = null, startY, endY, over = [], under = [], level = false } = {}) {
  const K = kindOf(kind), G = maxGrade ?? K.maxGrade;
  const n = samples.length;
  const tiles = samples.map(p => ({ x: p.x / TILE, z: p.z / TILE, s: p.s / TILE, heading: p.heading, k: (p.k || 0) * TILE }));
  const gT = (x, z) => groundAt(x * TILE, z * TILE) / TILE;
  const wT = (x, z) => { const w = waterAt(x * TILE, z * TILE); return typeof w === 'number' ? w / TILE : w; };
  const base = trackProfile(tiles, {
    groundAt: gT, waterAt: wT, maxGrade: G, clear: TUNNEL_COVER / TILE, deck: 1.6 / TILE, waterClear: 4.5 / TILE,
    cover: 8 / TILE, minSpan: 24 / TILE, abut: 6 / TILE, smooth: 10 / TILE,
    startY: startY != null ? startY / TILE : undefined, endY: endY != null ? endY / TILE : undefined,
  });
  const y = Float32Array.from(base.y, v => v * TILE);
  const ground = Float32Array.from(base.ground, v => v * TILE);
  const water = Float32Array.from(base.water, v => Number.isNaN(v) ? NaN : v * TILE);
  // bridges where the road stands BRIDGE_GAP over the ground (a road embankment much taller than that is a bridge);
  // Transit Kit's tunnels (mouths under enough rock) are kept
  let kinds;
  let ok = base.ok, why = base.why;
  const s = samples.map(p => p.s);
  // a pinned end is held and the grade is kept from it (Transit Kit can leave a step next to a pin it can't meet)
  const G2 = G * 1.0005;
  if (startY != null) { y[0] = startY; for (let i = 1; i < n; i++) { const d = G2 * (s[i] - s[i - 1]); y[i] = Math.min(y[i - 1] + d, Math.max(y[i - 1] - d, y[i])); } }
  if (endY != null) { y[n - 1] = endY; for (let i = n - 2; i >= 0; i--) { const d = G2 * (s[i + 1] - s[i]); y[i] = Math.min(y[i + 1] + d, Math.max(y[i + 1] - d, y[i])); } }
  if (startY != null && endY != null && Math.abs(y[1] - y[0]) > G * 1.05 * (s[1] - s[0]) + 1e-6) { ok = false; why = 'too steep between these two ends for a ' + K.label.toLowerCase(); }
  kinds = classify(y, ground, water, s).map((k, i) => base.kind[i] === 'tunnel' && ground[i] - y[i] > 4 ? 'tunnel' : k);
  if (level) { for (let i = 0; i < n; i++) y[i] = startY ?? y[0]; }
  if (over.length || under.length) {
    const lo = new Float64Array(n).fill(-Infinity), hi = new Float64Array(n).fill(Infinity);
    for (const c of over) for (let i = 0; i < n; i++) if (s[i] >= c.s0 - 1e-6 && s[i] <= c.s1 + 1e-6) lo[i] = Math.max(lo[i], c.y);
    for (const c of under) for (let i = 0; i < n; i++) if (s[i] >= c.s0 - 1e-6 && s[i] <= c.s1 + 1e-6) hi[i] = Math.min(hi[i], c.y);
    // cones: every constraint reaches out at the grade (a little gentler, so the vertical curve has room)
    const g = G * 0.9;
    const coneLo = new Float64Array(n).fill(-Infinity), coneHi = new Float64Array(n).fill(Infinity);
    for (let j = 0; j < n; j++) {
      if (lo[j] > -Infinity) for (let i = 0; i < n; i++) coneLo[i] = Math.max(coneLo[i], lo[j] - g * Math.abs(s[i] - s[j]));
      if (hi[j] < Infinity) for (let i = 0; i < n; i++) coneHi[i] = Math.min(coneHi[i], hi[j] + g * Math.abs(s[i] - s[j]));
    }
    const out = Float64Array.from(y, (v, i) => Math.min(coneHi[i], Math.max(coneLo[i], v)));
    // vertical curves: a moving average over ±30 m, then held inside the cones again (deck level over the road below)
    const R = 30, pre = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + out[i];
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) {
      while (s[a] < s[i] - R) a++;
      while (b + 1 < n && s[b + 1] <= s[i] + R) b++;
      out[i] = Math.min(coneHi[i], Math.max(coneLo[i], (pre[b + 1] - pre[a]) / (b - a + 1)));
    }
    // pinned ends hold, and the grade is kept from them (after the rounding)
    if (startY != null) { out[0] = startY; for (let i = 1; i < n; i++) { const d = G * (s[i] - s[i - 1]); out[i] = Math.min(out[i - 1] + d, Math.max(out[i - 1] - d, out[i])); } }
    if (endY != null) { out[n - 1] = endY; for (let i = n - 2; i >= 0; i--) { const d = G * (s[i + 1] - s[i]); out[i] = Math.min(out[i + 1] + d, Math.max(out[i + 1] - d, out[i])); } }
    for (let i = 0; i < n; i++) y[i] = out[i];
    // can it still clear what it must? (a pinned end too close to the road it passes over or under)
    let short = 0;
    for (let i = 0; i < n; i++) { if (lo[i] > -Infinity) short = Math.max(short, lo[i] - y[i]); if (hi[i] < Infinity) short = Math.max(short, y[i] - hi[i]); }
    let worst = 0;
    for (let i = 1; i < n; i++) if (s[i] - s[i - 1] > 0.5) worst = Math.max(worst, Math.abs(y[i] - y[i - 1]) / (s[i] - s[i - 1]));
    if (short > 0.4 || worst > G * 1.06) { ok = false; why = 'too steep to pass over (or under) the road there: start further away'; }
    kinds = classify(y, ground, water, s);
  }
  return { y, ground, water, kind: kinds, spans: spansOf(kinds, s), ok, ...(ok ? {} : { why }) };
}

/** Kind per sample from heights alone (after an overpass changed them). */
export function classify(y, ground, water, s) {
  const n = y.length, k = new Array(n);
  for (let i = 0; i < n; i++) {
    const d = y[i] - ground[i];
    if (!Number.isNaN(water[i]) && y[i] > water[i] - 0.5) k[i] = 'bridge';
    else if (d > BRIDGE_GAP) k[i] = 'bridge';
    else if (-d > TUNNEL_COVER) k[i] = 'tunnel';
    else if (d > 0.5) k[i] = 'fill';
    else if (d < -0.5) k[i] = 'cut';
    else k[i] = 'ground';
  }
  // spans shorter than 20 m merge into their neighbours (no 6 m bridges); a bridge runs 6 m past where it is needed
  const merge = (kind, into) => {
    let i = 0;
    while (i < n) {
      if (k[i] !== kind) { i++; continue; }
      let j = i; while (j + 1 < n && k[j + 1] === kind) j++;
      if (s[j] - s[i] < 20) for (let q = i; q <= j; q++) k[q] = into(q);
      i = j + 1;
    }
  };
  merge('bridge', q => y[q] > ground[q] ? 'fill' : 'ground');
  merge('tunnel', () => 'cut');
  const grow = [];
  for (let i = 0; i < n; i++) if (k[i] === 'bridge') grow.push(i);
  for (const i of grow) for (let q = i - 1; q >= 0 && s[i] - s[q] <= 6; q--) if (k[q] !== 'tunnel') k[q] = 'bridge';
  for (const i of grow) for (let q = i + 1; q < n && s[q] - s[i] <= 6; q++) if (k[q] !== 'tunnel') k[q] = 'bridge';
  return k;
}

export function spansOf(kinds, s) {
  const out = [];
  for (let i = 0; i < kinds.length; i++) {
    const last = out[out.length - 1];
    if (last && last.kind === kinds[i]) { last.i1 = i; last.s1 = s[i]; }
    else out.push({ kind: kinds[i], i0: i, i1: i, s0: s[i], s1: s[i] });
  }
  return out;
}
