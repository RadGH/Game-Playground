// The monthly maps behind the data views and the growth rules: service cover, pollution, noise, traffic and land
// value. Each is a byte per tile (0–255). Land value is what makes buildings grow taller and pick better looks.
import { N, WATER } from './worldgen.js';
import { STRUCT, BST, DIRS } from './consts.js';
import { idx } from './build.js';

const SERVICES = ['fire', 'health', 'school', 'park', 'bus'];

/** R10 — how far (tiles) a building's fire cover reaches now: its own radius, and `fireReachPerAge` more of it in each
 *  later age (faster engines, then drones). A Fire Station's 14 tiles are 14 / 16 / 18 / 20 through the four ages. */
export const fireRadius = (S, D) => (D?.cover?.fire || 0) * (1 + (S._T?.fireReachPerAge ?? 0) * (S.age || 0));

function blur(src, r, passes = 2) {
  let a = Float32Array.from(src), b = new Float32Array(a.length);
  for (let p = 0; p < passes; p++) {
    for (let z = 0; z < N; z++) { let s = 0; for (let x = -r; x <= r; x++) s += a[z * N + Math.max(0, Math.min(N - 1, x))];
      for (let x = 0; x < N; x++) { b[z * N + x] = s / (2 * r + 1); s += a[z * N + Math.min(N - 1, x + r + 1)] - a[z * N + Math.max(0, x - r)]; } }
    for (let x = 0; x < N; x++) { let s = 0; for (let z = -r; z <= r; z++) s += b[Math.max(0, Math.min(N - 1, z)) * N + x];
      for (let z = 0; z < N; z++) { a[z * N + x] = s / (2 * r + 1); s += b[Math.min(N - 1, z + r + 1) * N + x] - b[Math.max(0, z - r) * N + x]; } }
  }
  return a;
}
const put = (dst, f) => { for (let i = 0; i < dst.length; i++) dst[i] = Math.max(0, Math.min(255, Math.round(f[i]))); };

export function updateMaps(S) {
  const M = S.maps, W = S.world, NN = N * N;
  const blds = Object.values(S.buildings).filter(b => b.s !== BST.ABANDONED);
  // ---- service cover: strongest nearby station, fading to its radius
  for (const k of SERVICES) M[k].fill(0);
  const stops = S._busStops || [];
  for (const b of blds) {
    const D = b.civic ? S._D.byId[b.kind] : null;
    if (!D?.cover || b.s !== BST.OK || !b.pw) continue;
    const cx = b.x + b.w / 2, cz = b.z + b.d / 2;
    for (const [k, r0] of Object.entries(D.cover)) {
      if (!M[k]) continue;
      const r = k === 'fire' ? fireRadius(S, D) : r0;
      for (let z = Math.max(0, Math.floor(cz - r)); z < Math.min(N, Math.ceil(cz + r)); z++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(N, Math.ceil(cx + r)); x++) {
        const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / r;
        if (d >= 1) continue;
        const v = 255 * (1 - d * d * 0.7);
        const i = z * N + x; if (v > M[k][i]) M[k][i] = v;
      }
    }
  }
  // bus cover only reaches tiles near a road (buses need streets)
  for (let i = 0; i < NN; i++) if (M.bus[i] && !nearRoad(S, i, 3)) M.bus[i] = 0;

  // ---- pollution and noise
  const pol = new Float32Array(NN), noise = new Float32Array(NN);
  for (const b of blds) {
    const D = b.civic ? S._D.byId[b.kind] : null;
    let p = D ? (D.pollution || 0) : b.kind === 'ind' ? 24 * b.lvl * (S.age >= 2 ? 0.35 : S.age >= 1 ? 0.7 : 1) : 0;
    let n = D ? (D.noise || 0) : b.kind === 'com' ? 4 * b.lvl : b.kind === 'ind' ? 10 * b.lvl : 0;
    if (b.s !== BST.OK) { p *= 0.2; n *= 0.2; }
    for (let zz = b.z; zz < b.z + b.d; zz++) for (let xx = b.x; xx < b.x + b.w; xx++) { const i = idx(xx, zz); pol[i] += p * 1.6; noise[i] += n * 1.6; }
  }
  for (let i = 0; i < NN; i++) {
    if (S.road[i] && S.struct[i] !== STRUCT.TUNNEL) { const t = M.traffic[i]; pol[i] += t * 0.18; noise[i] += (S.road[i] === 3 ? 40 : S.road[i] === 2 ? 14 : 5) + t * 0.12; }
    if (S.railT[i] === 1) noise[i] += 18;
  }
  put(M.pol, blur(pol, 3)); put(M.noise, blur(noise, 2));
  // parks clean the air near them
  for (let i = 0; i < NN; i++) if (M.park[i]) M.pol[i] = Math.max(0, M.pol[i] - M.park[i] * 0.25);

  // ---- traffic: every building's car trips enter the road next to it and spread along the network
  const seed = new Float32Array(NN);
  const T = S._T;
  // R9: a job makes trips only when somebody holds it — a town with nobody living in it has no traffic (its plant and
  // Town Hall used to put cars on empty streets). A town with as many people as jobs or more is as before.
  const popOf = {}, jobsOf = {};
  for (const b of blds) { if (b.s !== BST.OK) continue; popOf[b.town] = (popOf[b.town] || 0) + (b.pop || 0); jobsOf[b.town] = (jobsOf[b.town] || 0) + (b.jobs || 0); }
  for (const b of blds) {
    if (b.s !== BST.OK) continue;
    const staffed = jobsOf[b.town] ? Math.min(1, (popOf[b.town] || 0) / jobsOf[b.town]) : 0;
    const trips = ((b.pop || 0) + (b.jobs || 0) * staffed) * 0.32;
    if (!trips) continue;
    const i0 = idx(b.x, b.z);
    const share = T.commuteCarShare * (1 - 0.4 * M.bus[i0] / 255) * (1 - 0.65 * M.transit[i0] / 255);
    const r = roadNear(S, b);
    if (r >= 0) seed[r] += trips * share;
  }
  let L = Float32Array.from(seed);
  for (let it = 0; it < 14; it++) {
    const nx = Float32Array.from(seed);
    for (let i = 0; i < NN; i++) {
      if (!L[i]) continue;
      const links = S.roadDir[i]; let n = 0;
      for (let d = 0; d < 8; d++) if (links & (1 << d)) n++;
      if (!n) continue;
      const share = L[i] * 0.86 / n, x = i % N, z = (i - x) / N;
      for (let d = 0; d < 8; d++) if (links & (1 << d)) nx[(z + DIRS[d][1]) * N + x + DIRS[d][0]] += share;
    }
    L = nx;
  }
  for (let i = 0; i < NN; i++) {
    if (!S.road[i]) { M.traffic[i] = 0; continue; }
    const cap = T.streetCapacity * (S.road[i] === 3 ? 5 : S.road[i] === 2 ? 2.4 : 1);
    M.traffic[i] = Math.min(255, Math.round(128 * L[i] / cap));
  }

  // ---- land value
  const civicLv = new Float32Array(NN);
  for (const b of blds) {
    const D = b.civic ? S._D.byId[b.kind] : null;
    if (!D?.lv || b.s !== BST.OK) continue;
    const r = 6 + Math.max(b.w, b.d) * 2, cx = b.x + b.w / 2, cz = b.z + b.d / 2;
    for (let z = Math.max(0, Math.floor(cz - r)); z < Math.min(N, Math.ceil(cz + r)); z++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(N, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / r; if (d < 1) civicLv[z * N + x] += D.lv * (1 - d);
    }
  }
  if (!S._view) S._view = waterView(S);
  for (let i = 0; i < NN; i++) {
    if (W.water[i]) { M.lv[i] = 0; continue; }
    let v = 48 + S._view[i]
      + M.park[i] * 0.22 + M.school[i] * 0.1 + M.health[i] * 0.08 + M.fire[i] * 0.05 + M.bus[i] * 0.05 + M.transit[i] * 0.16
      + civicLv[i] - M.pol[i] * 0.55 - M.noise[i] * 0.3;
    M.lv[i] = Math.max(0, Math.min(255, Math.round(v)));
  }
}

function nearRoad(S, i, r) {
  const x = i % N, z = (i - x) / N;
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, zz = z + dz; if (xx >= 0 && zz >= 0 && xx < N && zz < N && S.road[zz * N + xx] && S.road[zz * N + xx] < 3) return true; }
  return false;
}
function roadNear(S, b) {
  for (let r = 1; r <= 2; r++) for (let z = b.z - r; z < b.z + b.d + r; z++) for (let x = b.x - r; x < b.x + b.w + r; x++) {
    if (x < 0 || z < 0 || x >= N || z >= N) continue; const i = z * N + x; if (S.road[i] && S.struct[i] === STRUCT.GROUND) return i;
  }
  return -1;
}
/** Views of water and height: a lake or sea shore is worth more (computed once). */
function waterView(S) {
  const W = S.world, out = new Float32Array(N * N), near = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) if (W.water[i]) near[i] = W.water[i] === WATER.SEA || W.water[i] === WATER.LAKE ? 60 : 40;
  const b = blur(near, 3, 2);
  for (let i = 0; i < N * N; i++) { const x = i % N, z = (i - x) / N; const h = W.H[z * (N + 1) + x]; out[i] = Math.min(40, b[i] * 1.4) + Math.max(0, Math.min(14, (h - 20) / 8)); }
  return out;
}
