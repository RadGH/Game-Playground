// Net Kit — where the places go: towns on flat ground near water (a river bend scores best: the water wraps one side,
// the owner's "rivers around towns"), a castle on higher ground with a moat, villages and hamlets, a mill on a bank, a
// shrine on a rise, and the ways out at the map's edges. Pure and seeded.
//
//   planPlaces(T, rivers, { seed, towns, cultures }) → { places: [place], exits: [place] }
//     place = { id, kind: 'town' | 'castle' | 'village' | 'hamlet' | 'mill' | 'shrine' | 'exit', name, at: [x, z], y,
//               radius, culture, walled, moat, bend (0…1: how much of the place the river wraps), river (id or null) }

import { rngFor, clamp } from '../../worldbuild/js/core.js';
import { riverAt, nearestOn } from './rivers.js';

const r2 = v => Math.round(v * 100) / 100;
export const PLACE = {
  town: { radius: 95, spacing: 300, river: [40, 120] },
  castle: { radius: 55, spacing: 300, river: [50, 220] },
  village: { radius: 70, spacing: 260, river: [35, 160] },
  hamlet: { radius: 42, spacing: 200, river: [30, 260] },
  edge: 70,           // keep this far from the map's edge
  flat: 7,            // most height change (m) wanted over a town's middle
};
const SYL = { a: ['Ash', 'Brack', 'Cal', 'Dun', 'Elm', 'Fen', 'Gar', 'Hal', 'Kes', 'Lan', 'Mar', 'Nor', 'Oak', 'Pell', 'Quen', 'Rook', 'Sel', 'Tarn', 'Ulm', 'Wend', 'Yar'], b: ['ford', 'by', 'wick', 'ham', 'stead', 'mere', 'holt', 'well', 'bridge', 'cote', 'dale', 'ley', 'brook', 'wold', 'gate'] };
function namer(R) { const used = new Set(); return () => { for (let k = 0; k < 40; k++) { const n = SYL.a[Math.floor(R() * SYL.a.length)] + SYL.b[Math.floor(R() * SYL.b.length)]; if (!used.has(n)) { used.add(n); return n; } } return 'Place' + used.size; }; }

/** How much of the circle round (x, z) within `r` m the river wraps (0 = none, 1 = all the way round). */
export function bendAround(rivers, x, z, r) {
  const angs = [];
  for (const rv of rivers) for (const p of rv.pts) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < r && d > 8) angs.push(Math.atan2(p[1] - z, p[0] - x)); }
  if (angs.length < 3) return 0;
  angs.sort((a, b) => a - b);
  let gap = angs[0] + Math.PI * 2 - angs[angs.length - 1];
  for (let i = 1; i < angs.length; i++) gap = Math.max(gap, angs[i] - angs[i - 1]);
  return clamp(1 - gap / (Math.PI * 2), 0, 1);
}

export function planPlaces(T, rivers, { seed = T.seed ?? 1, towns = 4, cultures = ['market-town', 'stone-town', 'timber-village', 'fishing-hamlet'] } = {}) {
  const R = rngFor(seed, 'places'), name = namer(rngFor(seed, 'names'));
  const [x0, z0, x1, z1] = T.bounds, m = PLACE.edge, step = 16;
  // every candidate spot once: flatness, water nearby, a bend
  const cands = [];
  for (let x = x0 + m; x <= x1 - m; x += step) for (let z = z0 + m; z <= z1 - m; z += step) {
    const y = T.heightAt(x, z);
    let lo = y, hi = y;
    for (let a = 0; a < 8; a++) for (const rr of [18, 36]) { const h = T.heightAt(x + Math.cos(a * Math.PI / 4) * rr, z + Math.sin(a * Math.PI / 4) * rr); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const near = riverAt(rivers, x, z, 400);
    const edgeD = near ? near.d - near.half : 400;
    cands.push({ x, z, y, range: hi - lo, edgeD, river: near?.river.id ?? null, surface: near?.surface ?? null, j: R() });
  }
  const places = [];
  const far = (c, kind) => places.every(p => Math.hypot(p.at[0] - c.x, p.at[1] - c.z) >= Math.max(PLACE[kind]?.spacing ?? 150, PLACE[p.kind]?.spacing ?? 150) * 0.85);
  const pick = (kind, score) => {
    let best = null;
    for (const c of cands) {
      if (!far(c, kind)) continue;
      const P = PLACE[kind], [lo, hi] = P.river;
      if (c.edgeD < lo || c.range > PLACE.flat * (kind === 'castle' ? 1.8 : kind === 'hamlet' ? 1.4 : 1)) continue;
      const s = score(c) + c.j * 2 - c.range * 1.3 - (c.edgeD > hi ? (c.edgeD - hi) * 0.08 : 0);
      if (!best || s > best.s) best = { ...c, s };
    }
    return best;
  };
  const add = (kind, c, extra = {}) => {
    const bend = c.river ? bendAround(rivers, c.x, c.z, PLACE[kind].radius + 70) : 0;
    const p = { id: kind + (places.filter(q => q.kind === kind).length + 1), kind, name: name(), at: [r2(c.x), r2(c.z)], y: r2(c.y), radius: PLACE[kind].radius, culture: null, walled: false, moat: false, bend: r2(bend), river: c.river, ...extra };
    places.push(p); return p;
  };
  // 1. the walled town: flat, by the water, on a bend if it can
  const t1 = pick('town', c => (c.river ? 14 : 0) + bendAround(rivers, c.x, c.z, 165) * 40 - Math.abs(c.edgeD - 60) * 0.06);
  if (t1) add('town', t1, { walled: true, culture: cultures[0] });
  // 2. the castle: higher ground, a river near enough to feed a moat
  const c1 = pick('castle', c => c.y * 0.5 - Math.abs(c.edgeD - 110) * 0.05);
  if (c1) add('castle', c1, { moat: true, culture: cultures[1] });
  // 3. villages and hamlets
  const kinds = ['village', 'village', 'hamlet', 'hamlet'].slice(0, Math.max(0, towns - 2));
  kinds.forEach((k, i) => { const c = pick(k, c => (c.river ? 6 : 0) + bendAround(rivers, c.x, c.z, 120) * 8); if (c) add(k, c, { culture: cultures[(i + 2) % cultures.length] }); });
  // the fishing culture goes to whichever village sits nearest the water
  // 4. a mill on a river bank (by the biggest river, away from towns) and a shrine on a rise
  const main = rivers.find(r => r.kind === 'river');
  if (main) {
    let best = null;
    for (let i = Math.floor(main.pts.length * 0.25); i < main.pts.length * 0.8; i += 3) {
      const [x, z] = main.pts[i], j = Math.min(main.pts.length - 1, i + 1), tx = main.pts[j][0] - x, tz = main.pts[j][1] - z, tl = Math.hypot(tx, tz) || 1;
      for (const s of [-1, 1]) {
        const off = main.width[i] / 2 + 14, px = x - tz / tl * off * s, pz = z + tx / tl * off * s;
        if (px < x0 + m || px > x1 - m || pz < z0 + m || pz > z1 - m) continue;
        const dTown = Math.min(...places.map(p => Math.hypot(p.at[0] - px, p.at[1] - pz) - p.radius));
        const near = riverAt(rivers, px, pz, 30);
        if (dTown < 60 || !near || near.d - near.half < 8) continue;
        const sc = -Math.abs(dTown - 140) * 0.05 + R();
        if (!best || sc > best.sc) best = { sc, x: px, z: pz };
      }
    }
    if (best) places.push({ id: 'mill1', kind: 'mill', name: name() + ' Mill', at: [r2(best.x), r2(best.z)], y: r2(T.heightAt(best.x, best.z)), radius: 10, river: main.id, culture: null, walled: false, moat: false, bend: 0 });
  }
  {
    let best = null;
    for (const c of cands) { if (c.edgeD < 40) continue; const dTown = Math.min(...places.map(p => Math.hypot(p.at[0] - c.x, p.at[1] - c.z) - p.radius)); if (dTown < 120) continue; const sc = c.y - c.range * 0.5 + c.j; if (!best || sc > best.sc) best = { ...c, sc }; }
    if (best) places.push({ id: 'shrine1', kind: 'shrine', name: 'Shrine of ' + name(), at: [r2(best.x), r2(best.z)], y: r2(best.y), radius: 8, river: null, culture: null, walled: false, moat: false, bend: 0 });
  }
  // 5. ways out at the edges: dry, not too steep, apart from each other
  const exits = [], edgeSpots = [];
  for (let t = m; t <= (x1 - x0) - m; t += 24) for (const [x, z] of [[x0 + 4, z0 + t], [x1 - 4, z0 + t], [x0 + t, z0 + 4], [x0 + t, z1 - 4]]) {
    const near = riverAt(rivers, x, z, 30);
    if (near) continue;
    edgeSpots.push({ x, z, slope: T.slopeAt(x, z, 4), j: R() });
  }
  for (let n = 0; n < 3 && edgeSpots.length; n++) {
    let best = null;
    for (const e of edgeSpots) { const d = Math.min(Infinity, ...exits.map(q => Math.hypot(q.at[0] - e.x, q.at[1] - e.z))); if (d < 380) continue; const sc = -e.slope * 30 + e.j * 3 + Math.min(d, 900) * 0.002; if (!best || sc > best.sc) best = { ...e, sc }; }
    if (!best) break;
    exits.push({ id: 'exit' + (exits.length + 1), kind: 'exit', name: 'The road to ' + name(), at: [r2(best.x), r2(best.z)], y: r2(T.heightAt(best.x, best.z)), radius: 0, river: null });
  }
  return { places, exits };
}

/** Is (x, z) inside any place's ground? (`grow` m more) */
export function placeAt(places, x, z, grow = 0) { return places.find(p => Math.hypot(p.at[0] - x, p.at[1] - z) < p.radius + grow) || null; }
export { nearestOn };
