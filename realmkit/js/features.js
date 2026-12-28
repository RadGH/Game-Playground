// Realm Kit — the named places of a realm: the lands (each huge province area), summits, passes, waterfalls, volcanoes,
// oases, salt flats, great lakes and canyons. Pure data; the review page names them with Name Forge (nameFeatures).
//
//   findFeatures(realm) → [{ id, kind, x, z, y, size, land?, about }]
//   nameFeatures(features, forge, seed)  fills .name (a Name Forge NameGen); names never change the ground
import { PROVINCES } from './provinces.js';

export const FEATURE_PLURAL = Object.freeze({ land: 'Lands', scarp: 'Escarpments', summit: 'Summits', pass: 'Passes', waterfall: 'Waterfalls', volcano: 'Volcanoes', oasis: 'Oases', saltflat: 'Salt flats', lake: 'Lakes', canyon: 'Canyons', river: 'Rivers', harbour: 'Harbours', delta: 'Deltas', town: 'Towns' });
export const FEATURE_KINDS = Object.freeze({
  land: 'Land', scarp: 'Escarpment', summit: 'Summit', pass: 'Pass', waterfall: 'Waterfall', volcano: 'Volcano', oasis: 'Oasis',
  saltflat: 'Salt flat', lake: 'Lake', canyon: 'Canyon', river: 'River', harbour: 'Harbour', delta: 'Delta', town: 'Town',
});

export function findFeatures(realm) {
  const { L, water, shape } = realm, out = [], look = shape.lookup();
  const g = water.grid, n = g.n, cell = g.cell;
  // lands: connected regions of one province (inside the realm) — the huge biomes
  const seen = new Set();
  for (const s of L.seeds) {
    if (!s.inside || s.sea || seen.has(s.id)) continue;
    const group = [], q = [s]; seen.add(s.id);
    while (q.length) { const a = q.pop(); group.push(a); for (const k of a.nb) { const b = L.seeds[k]; if (b.inside && !seen.has(b.id) && b.prov === s.prov) { seen.add(b.id); q.push(b); } } }
    const x = group.reduce((a, b) => a + b.x, 0) / group.length, z = group.reduce((a, b) => a + b.z, 0) / group.length;
    const c = group.reduce((best, b) => ((b.x - x) ** 2 + (b.z - z) ** 2 < (best.x - x) ** 2 + (best.z - z) ** 2 ? b : best), group[0]);
    out.push({ id: 'land' + out.length, kind: 'land', province: s.prov, x: c.x, z: c.z, y: 0, size: Math.round(group.length * L.step * L.step / 1e6), regions: group.map(b => b.id), about: PROVINCES[s.prov].label });
  }
  // escarpments: the cliff borders inside the realm that climb at least 250 m (seen from their foot)
  for (const pr of Object.values(L.pairs)) {
    if (pr.kind !== 'cliff' || pr.rise < 250) continue;
    const A = L.seeds[pr.a], B = L.seeds[pr.b];
    if (!A.inside || !B.inside) continue;
    const lo = A.alt < B.alt ? A : B, hi = lo === A ? B : A;
    // walk from the low seed toward the high one until the ground has climbed half way: the middle of the scarp
    let x = lo.x, z = lo.z, t = 0;
    const mid = (lo.alt + hi.alt) / 2;
    for (; t < 1; t += 0.01) { x = lo.x + (hi.x - lo.x) * t; z = lo.z + (hi.z - lo.z) * t; if (shape.macroAt(x, z) > mid) break; }
    if (t >= 1) continue;
    out.push({ id: 'scarp' + out.length, kind: 'scarp', x, z, y: Math.round(mid), size: Math.round(pr.rise), toward: [hi.x - lo.x, hi.z - lo.z], about: `${Math.round(pr.rise)} m in ${pr.bands} cliff bands` });
  }
  // summits: the highest cell within ~3 km, at least 1100 m
  const R = Math.max(2, Math.round(3000 / cell));
  const peaks = [];
  for (let j = 1; j < n - 1; j += 2) for (let i = 1; i < n - 1; i += 2) {
    const h = g.H[j * n + i]; if (h < 1100) continue;
    let top = true;
    for (let dj = -R; dj <= R && top; dj += 2) for (let di = -R; di <= R; di += 2) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; if (g.H[jj * n + ii] > h) { top = false; break; } }
    if (top) peaks.push({ x: (i + 0.5) * cell, z: (j + 0.5) * cell, h });
  }
  peaks.sort((a, b) => b.h - a.h);
  for (const p of peaks.slice(0, 14)) {
    // the true top nearby on the fine ground
    let bx = p.x, bz = p.z, bh = shape.heightAt(p.x, p.z, 8);
    for (let k = 0; k < 40; k++) { const a = k * 2.4, rr = (k / 40) * cell * 1.5, x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr, h = shape.heightAt(x, z, 8); if (h > bh) { bh = h; bx = x; bz = z; } }
    out.push({ id: 'summit' + out.length, kind: 'summit', x: bx, z: bz, y: Math.round(bh), size: Math.round(bh), about: `${Math.round(bh)} m` });
  }
  for (const r of L.ranges) for (const p of r.passes) {
    if (p.x < 0 || p.z < 0 || p.x > L.size || p.z > L.size) continue;
    const y = Math.round(shape.heightAt(p.x, p.z, 16));
    out.push({ id: 'pass' + out.length, kind: 'pass', x: p.x, z: p.z, y, size: y, about: `a way over the range at ${y} m` });
  }
  // waterfalls: neighbouring drops merge; at least 15 m in all
  const falls = [...water.falls].sort((a, b) => a.x - b.x);
  const used = new Set();
  for (const f of falls) {
    if (used.has(f)) continue;
    let top = f.top, bottom = f.bottom, x = f.x, z = f.z, k = 1;
    for (const o of falls) if (o !== f && !used.has(o) && Math.hypot(o.x - f.x, o.z - f.z) < 150) { used.add(o); top = Math.max(top, o.top); bottom = Math.min(bottom, o.bottom); x += o.x; z += o.z; k++; }
    used.add(f);
    if (top - bottom < 20) continue;
    out.push({ id: 'falls' + out.length, kind: 'waterfall', x: x / k, z: z / k, y: Math.round(top), bottom: Math.round(bottom), size: Math.round(top - bottom), w: f.w, dir: f.dir, about: `${Math.round(top - bottom)} m drop` });
  }
  for (const v of L.volcanoes) out.push({ id: v.id, kind: 'volcano', x: v.x, z: v.z, y: Math.round(shape.heightAt(v.x, v.z, 16)), size: Math.round(v.h), about: `crater ${Math.round(v.crater * 2)} m across` });
  for (const o of water.oases) out.push({ id: o.id, kind: 'oasis', x: o.x, z: o.z, y: o.level, size: Math.round(o.r * 2), about: `spring pool ${Math.round(o.r * 2)} m across` });
  const lakes = [...water.lakes].sort((a, b) => b.area - a.area);
  for (const lk of lakes.filter(l => l.dry).slice(0, 4)) out.push({ id: 'salt' + lk.id, kind: 'saltflat', x: lk.x, z: lk.z, y: lk.level, size: Math.round(lk.area / 1e4), about: `${(lk.area / 1e6).toFixed(1)} km² of salt` });
  for (const lk of lakes.filter(l => !l.dry).slice(0, 8)) out.push({ id: 'lake' + lk.id, kind: 'lake', x: lk.x, z: lk.z, y: lk.level, size: Math.round(lk.area / 1e4), about: `${(lk.area / 1e6).toFixed(1)} km²` });
  // big rivers (S2): the trunks and every river over 30 m wide and 3 km long, the biggest first; how far boats sail on
  // each (the default boat); the harbour basins at their mouths; the broad lakes on the trunks
  { const net = realm.boatRoutes ? realm.boatRoutes() : null, sail = new Map();
    if (net) for (const rt of net.routes) sail.set(rt.reach, (sail.get(rt.reach) || 0) + rt.length);
    const byReach = new Map();
    for (const rv of water.rivers) { if (!rv.wet) continue; if (!byReach.has(rv.reach)) byReach.set(rv.reach, []); byReach.get(rv.reach).push(rv); }
    const big = [];
    for (const [id, runs] of byReach) {
      const pts = runs.sort((a, b) => a.i0 - b.i0).flatMap(r => r.pts), info = water.reaches?.[id];
      let maxW = 0; for (const p of pts) maxW = Math.max(maxW, p.w);
      const len = pts.length * 20;
      if (!((info && info.trunk >= 0) || (maxW >= 30 && len >= 3000))) continue;
      const p = pts[Math.floor(pts.length * 0.6)];
      shape.regionAt(p.x, p.z, look);
      big.push({ id: 'river' + id, kind: 'river', reach: id, x: p.x, z: p.z, y: Math.round(p.y), size: Math.round(maxW), province: L.seeds[look.id[0]].prov, trunk: info?.trunk ?? -1,
        about: `${(len / 1000).toFixed(1)} km, up to ${Math.round(maxW)} m wide` + (sail.get(id) > 500 ? `, boats ${(sail.get(id) / 1000).toFixed(1)} km` : '') });
    }
    big.sort((a, b) => (b.trunk >= 0) - (a.trunk >= 0) || b.size - a.size);
    out.push(...big.slice(0, 10));
    for (const sp of net ? net.spots : []) if (sp.kind === 'harbour') { const rv = big.find(b => b.reach === water.spots.find(q => q.id === sp.id)?.reach); out.push({ id: 'harbour' + out.length, kind: 'harbour', x: sp.x, z: sp.z, y: 0, size: sp.room * 2, river: rv?.id, province: rv?.province, about: `a basin ${sp.room * 2} m across` + (rv ? ' at a river mouth' : '') }); }
    for (const lk of water.riverLakes || []) out.push({ id: 'rlake' + out.length, kind: 'lake', x: lk.x, z: lk.z, y: lk.level, size: Math.round(lk.w * lk.length * 0.6 / 1e4), about: `${(lk.w * lk.length * 0.6 / 1e6).toFixed(1)} km² on a river, ${lk.w} m across` });
  }
  // canyons: the longest canyon runs
  const can = water.rivers.filter(r => r.valley === 'canyon' && r.length > 1500).sort((a, b) => b.length - a.length).slice(0, 4);
  for (const r of can) { const p = r.pts[Math.floor(r.pts.length / 2)]; out.push({ id: 'canyon' + out.length, kind: 'canyon', x: p.x, z: p.z, y: Math.round(p.y), size: Math.round(r.length), about: `${(r.length / 1000).toFixed(1)} km long` }); }
  // deltas (W1b): the fans of land the biggest rivers built at their mouths
  for (const d of realm.world?.deltas || []) out.push({ id: 'delta' + out.length, kind: 'delta', x: d.x, z: d.z, y: 0, size: d.r * 2, toward: d.dir, about: `a fan of low land ${(d.r * 2 / 1000).toFixed(1)} km across, cut by three arms` });
  return out;
}

const LANG = { 'alpine': 'dwarf', 'high-plateau': 'elf', 'red-canyons': 'orc', 'dune-sea': 'human', 'savanna': 'halfling', 'green-lowlands': 'human', 'old-forest': 'elf', 'marshland': 'troll', 'jungle': 'fey', 'taiga': 'dwarf', 'volcanic': 'giant', 'frost-wastes': 'giant', 'sunlit-coast': 'halfling', 'crystal-fields': 'elf', 'glowroot-wilds': 'fey' };
const LAND_FORM = { 'alpine': n => `The ${n} Range`, 'high-plateau': n => `${n} Tableland`, 'red-canyons': n => `The ${n} Breaks`, 'dune-sea': n => `The ${n} Dunes`, 'savanna': n => `${n} Plains`, 'green-lowlands': n => `${n} Vale`, 'old-forest': n => `${n} Wood`, 'marshland': n => `${n} Fens`, 'jungle': n => `The ${n} Towers`, 'taiga': n => `${n} Lakeland`, 'volcanic': n => `The ${n} Ashlands`, 'frost-wastes': n => `The ${n} Wastes`, 'sunlit-coast': n => `The ${n} Coast`, 'crystal-fields': n => `The ${n} Shardlands`, 'glowroot-wilds': n => `The ${n} Glowroot` };
const FORM = { scarp: n => `The ${n} Scarp`, summit: n => `Mount ${n}`, pass: n => `${n} Pass`, waterfall: n => `${n} Falls`, volcano: n => `${n}, the Burning Mountain`, oasis: n => `${n} Well`, saltflat: n => `The ${n} Salt`, lake: n => `Lake ${n}`, canyon: n => `${n} Gorge`, river: n => `The ${n} River`, harbour: n => `${n} Haven`, delta: n => `The ${n} Delta` };
// W3 / S3: towns by their House Kit preset (a market town or village is its own name)
const TOWN_FORM = { 'frontier-outpost': n => `Fort ${n}`, 'stockade-fort': n => `Fort ${n}`, 'frontier-camp': n => `${n} Camp`, farmstead: n => `${n} Farm` };
export function nameFeatures(features, forge, seed) {
  for (const f of features) {
    if (f.name) continue;
    const race = f.province ? LANG[f.province] || 'human' : 'human';
    let word = '';
    try { word = forge.generate('settlement', { race, seed: (seed ^ hash(f.id)) >>> 0 }).text.split(/[\s,]/)[0]; } catch { word = ''; }
    word = (word.replace(/^the$/i, '') || f.id).replace(/[^A-Za-z'-]/g, '');
    word = word.charAt(0).toUpperCase() + word.slice(1);
    f.name = f.kind === 'land' ? (LAND_FORM[f.province] || (n => n))(word) : f.kind === 'town' ? (TOWN_FORM[f.preset] || (n => n))(word) : (FORM[f.kind] || (n => n))(word);
  }
  return features;
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
