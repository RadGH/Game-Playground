// Net Kit — the whole network for a region, in one call. Pure (node, a worker or the page); same seed = same network.
//
//   import { planNetwork, walkAt } from '<path>/netkit/js/network.js';
//   const net = planNetwork({ seed: 7, size: 1024, towns: 4, rivers: 2, S });   // S = House Kit styles (node reads it)
//   net.T          the terrain (fine 2 m grid with rivers carved and roads pressed in): net.T.heightAt(x, z)
//   net.water      the water grid (surface height, NaN = dry) — net.waterAt(x, z)
//   net.rivers     rivers + streams;  net.waters = rivers + moats + channels (everything a road may have to cross)
//   net.places     towns, the castle, villages, hamlets, a mill, a shrine;  net.exits  the ways out at the edges
//   net.roads      [{ id, tier, width, pts, y (graded heights, one per point), ends }]
//   net.crossings  [{ id, road, river, kind, reasons, spec (a House Kit bridge description), deck (the walked line) … }]
//   net.towns      [{ id, place, desc, houses, world, boxes, walls }]  (House Kit planner output, ready to draw)
//   net.issues     [] when every rule holds (js/checks.js)
//   walkAt(net, x, z) → { y, on: 'deck' | 'road' | 'ground' | 'water' | 'swim', crossing? }
//
// Pinned mode (a bigger map already planned the rivers, places and roads — e.g. Planet Kit's planet pass):
//   planNetwork({ terrain, pinned: { rivers, places, exits, roads, links, culture } })
//     rivers   Net Kit river objects (pts, surface, width, depth …): kept exactly, still carved into the terrain
//     places / exits   kept exactly (no planPlaces)
//     roads    optional [{ id, tier, pts, ends?, width? }]: road lines kept as given (no routing), then crossings,
//              grading and pressing as always;  without roads, links [{ from, to, tier }] (place / exit ids; to = null:
//              the nearest road) are routed instead of the usual town-to-town links
//     culture  the building culture a crossing uses when no place with one is near (default: none → stone)
//     maxSide  how far along a road (m) to look for the far bank (default CROSS.maxSide, 70: a road meeting a wide river
//              at a slant needs more)
//   Without `pinned` nothing changes (tests/pinned.test.mjs proves the output is byte-for-byte the same).
//
// Steps: terrain → rivers (carved) → places → roads (routed) → castle + moat + channel (dug) → crossings (bridges, fords,
// drawbridge) → roads graded (pinned to every deck end and junction; ramps where a deck stands above its bank) → roads
// pressed into the ground, ground kept under every deck (housekit bridgeGroundClear) → towns (House Kit planner, walls
// with gates, the castle) → checks.

import { makeTerrain } from './terrain.js';
import { planRivers, carveRivers, boxRivers, riverAt } from './rivers.js';
import { planPlaces } from './places.js';
import { planRoads, straightEntries, ROAD, arc } from './roads.js';
import { surfaceFor } from './surfaces.js';
import { resolveCrossings } from './crossings.js';
import { planCastle, describeTown, insidePoly } from './towns.js';
import { checkNetwork } from './checks.js';
import { describeBridge, bridgeGroundClear } from '../../housekit/js/describe.js';
import { gridSample, segDist, clamp, fingerprint } from '../../worldbuild/js/core.js';

const IS_NODE = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined';
const NODE_STYLES = IS_NODE ? JSON.parse((await import('node:fs')).readFileSync(new URL('../../housekit/data/styles.json', import.meta.url), 'utf8')) : null;
const r2 = v => Math.round(v * 100) / 100;
export const NET = {
  lift: 0.05,          // a road's top over the ground pressed under it (its ribbon is drawn there and walked there)
  shoulder: 3.5,       // the ground blends back to the land over this many metres beside a road
  clearMargin: 2.9,    // ground kept under a deck this far round it (1.45 × the 2 m cell: housekit bridgeGroundClear)
  smooth: 3,           // passes of a 7-point average over a road's heights before its grade is limited
  wade: 0.9,           // deeper water than this is swum
};

export function planNetwork({ seed = 1, size = 1024, towns = 4, rivers: riverCount = 2, tributaries = 3, S = NODE_STYLES, terrain = null, quality = 'medium', layouts = true, pinned = null } = {}) {
  const t0 = now(), time = {};
  const T = terrain || makeTerrain({ seed, size });
  time.terrain = lap(t0);
  const rivers = boxRivers(pinned ? (pinned.rivers || []).map(r => ({ ...r })) : planRivers(T, { seed, count: riverCount, tributaries }));
  const water = carveRivers(T, rivers);
  time.rivers = lap(t0);
  const { places, exits } = pinned ? { places: (pinned.places || []).map(p => ({ ...p })), exits: (pinned.exits || []).map(p => ({ ...p })) } : planPlaces(T, rivers, { seed, towns });
  time.places = lap(t0);
  const roads = pinned?.roads ? pinned.roads.map((r, i) => pinRoad(r, i, [...places, ...exits])) : planRoads(T, rivers, places, exits, pinned?.links ? { links: pinned.links } : undefined);
  for (const p of places) if (p.walled || p.kind === 'castle') straightEntries(roads, p);
  for (let i = roads.length - 1; i >= 0; i--) if (roads[i].drop) roads.splice(i, 1);
  time.roads = lap(t0);
  // the castle, its moat and the channel to the river (dug now, so the moat is water every road must cross)
  const waters = [...rivers], castles = [];
  for (const p of places.filter(q => q.kind === 'castle')) {
    // the castle is laid out on the ground as it was before its moat was dug (castle.js slides wall corners onto higher
    // ground; on the dug ground a corner could slide toward the moat): the same ground is used to draw it later
    const before = T.copy();
    const C = planCastle(p, roads, rivers, before, S);
    C.groundAt = before.heightAt;
    castles.push({ place: p.id, ...C });
    const dug = [C.moat, C.channel].filter(Boolean);
    if (dug.length) { const W2 = carveRivers(T, dug); for (let j = 0; j < W2.data.length; j++) if (!Number.isNaN(W2.data[j])) water.data[j] = Number.isNaN(water.data[j]) ? W2.data[j] : Math.max(water.data[j], W2.data[j]); waters.push(...dug); }
    // a road into the castle ends inside its bailey gate, not at the keep
    const bailey = C.castle.keep?.bailey;
    if (bailey) for (const rd of roads) for (const [ei, end] of rd.ends.entries()) if (end.place === p.id) trimInto(rd, ei, bailey);
  }
  boxRivers(waters);
  const crossings = resolveCrossings(T, roads, waters, places, pinned ? { seed, culture: pinned.culture, maxSide: pinned.maxSide } : { seed });
  for (const c of crossings) { const d = describeBridge(c.spec, S); c.deck = d.deck; c.bridgeWidth = d.width; c.label = d.label || (c.kind === 'stone' ? 'Arched stone bridge' : 'Timber bridge'); c.parts = d.parts.length; }
  time.crossings = lap(t0);
  gradeRoads(T, roads, crossings, water);
  pressRoads(T, roads, crossings, water);
  time.grade = lap(t0);
  const net = { seed, size: T.size, T, water, rivers, waters, places, exits, roads, crossings, castles, towns: [], time, S };
  net.waterAt = (x, z) => { const s = gridSample(water, x, z); if (Number.isNaN(s)) { const j = Math.round((z - water.minZ) / water.cell) * water.nx + Math.round((x - water.minX) / water.cell); const v = water.data[j]; if (Number.isNaN(v)) return null; return { surface: v, depth: v - T.heightAt(x, z) }; } return { surface: s, depth: s - T.heightAt(x, z) }; };
  if (layouts) {
    for (const p of places) if (['town', 'village', 'hamlet', 'castle'].includes(p.kind)) net.towns.push(describeTown(p, net, S, p.kind === 'castle' ? castles.find(c => c.place === p.id)?.groundAt ?? T.heightAt : T.heightAt, { quality }));
  }
  time.towns = lap(t0);
  net.issues = checkNetwork(net);
  time.total = lap(t0);
  net.fingerprint = () => fingerprint(T.fine.data) + ':' + JSON.stringify(roads.map(r => [r.tier, r.pts.length, r.pts[0], r.pts[r.pts.length - 1]])).length + ':' + crossings.map(c => c.kind).join(',');
  return net;
}

/** A road line handed in by the caller (pinned mode): kept as given; an end without one names the place / exit there. */
function pinRoad(r, i, all) {
  const tier = r.tier || 'road', pts = r.pts.map(p => [p[0], p[1]]);
  const endAt = p => { const q = all.find(o => Math.hypot(o.at[0] - p[0], o.at[1] - p[1]) < 0.5); return q ? { place: q.id, at: q.at } : { at: p }; };
  return { id: r.id || 'road' + (i + 1), tier, width: r.width ?? ROAD.tiers[tier].width, surface: r.surface ?? surfaceFor(tier), pts, ends: r.ends ? r.ends.map(e => ({ ...e })) : [endAt(pts[0]), endAt(pts[pts.length - 1])], name: r.name ?? null, pinned: true };
}

/** Cut a road's end (0 = start, 1 = end) back to 4 m inside a ring it ends in. */
function trimInto(rd, ei, ring) {
  const pts = ei === 0 ? rd.pts.slice().reverse() : rd.pts.slice();
  let k = pts.length - 1;
  while (k > 0 && insidePoly(ring, pts[k][0], pts[k][1])) k--;
  if (k === pts.length - 1) return;
  // the crossing point on segment k → k+1, then 4 m on inside
  const a = pts[k], b = pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (insidePoly(ring, a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m)) hi = m; else lo = m; }
  const t = Math.min(1, hi + 4 / L), end = [r2(a[0] + (b[0] - a[0]) * t), r2(a[1] + (b[1] - a[1]) * t)];
  const out = [...pts.slice(0, k + 1), end];
  rd.pts = ei === 0 ? out.reverse() : out;
  rd.ends[ei] = { ...rd.ends[ei], at: end, inside: true };
}

/**
 * Heights along every road: densified to 2 m, pinned at every deck end (the deck's own height), every junction (the
 * other road's height there; higher tiers are graded first) and both place ends; smoothed; then no step steeper than
 * the tier allows (forward and backward from the pins) — so a deck raised over its bank gets a ramp.
 */
function gradeRoads(T, roads, crossings, water) {
  const order = { highway: 0, road: 1, track: 2, path: 3 };
  const sorted = roads.slice().sort((a, b) => order[a.tier] - order[b.tier]);
  const done = new Map();
  for (const rd of sorted) {
    const decks = crossings.filter(c => c.road === rd.id);
    const isDeckSeg = (p, q) => decks.find(c => near(p, c.spec.a) && near(q, c.spec.b) || near(p, c.spec.b) && near(q, c.spec.a));
    // densify (not across a deck)
    const pts = [rd.pts[0]], deckAfter = [];
    for (let i = 0; i < rd.pts.length - 1; i++) {
      const a = rd.pts[i], b = rd.pts[i + 1], dk = isDeckSeg(a, b), L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = dk ? 1 : Math.max(1, Math.ceil(L / 2));
      for (let k = 1; k <= n; k++) { pts.push(k === n ? b : [r2(a[0] + (b[0] - a[0]) * k / n), r2(a[1] + (b[1] - a[1]) * k / n)]); deckAfter.push(dk && k === n ? dk : null); }
    }
    const N = pts.length, y = pts.map(p => T.heightAt(p[0], p[1])), pin = new Array(N).fill(null);
    for (let i = 0; i < N - 1; i++) { const c = deckAfter[i]; if (!c) continue; const fwd = near(pts[i], c.spec.a); pin[i] = fwd ? c.spec.ya : c.spec.yb; pin[i + 1] = fwd ? c.spec.yb : c.spec.ya; }
    // junction ends take the other road's height
    // (a place end is free: the road grades to whatever its pins allow and the ground is cut / filled to it)
    rd.ends.forEach((e, ei) => { const i = ei ? N - 1 : 0; if (e.road && done.has(e.road)) { const o = done.get(e.road); pin[i] = profileAt(o, pts[i]); } });
    const floor = new Array(N).fill(-Infinity);
    // a road skirting a river's shore (off any bridge) stays over the water: there it is held up as a low causeway
    for (let i = 0; i < N; i++) if (pin[i] == null && !deckAfter[i] && !deckAfter[i - 1]) {
      let top = -Infinity;
      for (const [dx, dz] of [[0, 0], [rd.width / 2, 0], [-rd.width / 2, 0], [0, rd.width / 2], [0, -rd.width / 2]]) { const s = gridSample(water, pts[i][0] + dx, pts[i][1] + dz); if (!Number.isNaN(s)) top = Math.max(top, s); }
      if (top > -Infinity) floor[i] = top + 0.2;
    }
    // smooth the free heights, then limit the grade between pins
    for (let pass = 0; pass < NET.smooth; pass++) { const z = y.slice(); for (let i = 1; i < N - 1; i++) if (pin[i] == null) { let s = 0, n = 0; for (let k = -3; k <= 3; k++) { const j = clamp(i + k, 0, N - 1); s += y[j]; n++; } z[i] = s / n; } for (let i = 0; i < N; i++) y[i] = z[i]; }
    for (let i = 0; i < N; i++) if (pin[i] != null) y[i] = pin[i]; else y[i] = Math.max(y[i], floor[i]);
    const G = ROAD.tiers[rd.tier].grade, ds = i => Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    // the reach of each pin: the free stretch between two pins is bent to meet both (ramps away from decks)
    // a stretch between two pins that cannot meet both at this grade is a straight even slope between them (the steepness
    // spread out, never one cliff); a stretch that can is clamped back and forth until it holds
    const S2 = [0]; for (let i = 1; i < N; i++) S2.push(S2[i - 1] + ds(i));
    const pins = [...pin.keys()].filter(i => pin[i] != null);
    for (let q = 0; q < pins.length - 1; q++) { const p0 = pins[q], p1 = pins[q + 1]; if (p1 - p0 < 2 || deckAfter[p0] && p1 === p0 + 1) continue; if (Math.abs(y[p1] - y[p0]) > G * (S2[p1] - S2[p0])) for (let i = p0 + 1; i < p1; i++) pin[i] = y[i] = y[p0] + (y[p1] - y[p0]) * (S2[i] - S2[p0]) / (S2[p1] - S2[p0]); }
    for (let it = 0; it < 40; it++) {
      let moved = 0;
      for (let i = 1; i < N; i++) if (pin[i] == null && !deckAfter[i - 1]) { const v = Math.max(floor[i], clamp(y[i], y[i - 1] - G * ds(i), y[i - 1] + G * ds(i))); moved += Math.abs(v - y[i]); y[i] = v; }
      for (let i = N - 2; i >= 0; i--) if (pin[i] == null && !deckAfter[i]) { const v = Math.max(floor[i], clamp(y[i], y[i + 1] - G * ds(i + 1), y[i + 1] + G * ds(i + 1))); moved += Math.abs(v - y[i]); y[i] = v; }
      if (moved < 1e-4) break;
    }
    rd.pts = pts; rd.y = y.map(r2); rd.deckSeg = deckAfter.map(c => c?.id ?? null); rd.s = arc(pts);
    done.set(rd.id, rd);
  }
}
const near = (p, q) => Math.abs(p[0] - q[0]) < 0.02 && Math.abs(p[1] - q[1]) < 0.02;
/** A graded road's height at the point of its line nearest (x, z). */
export function profileAt(rd, p) {
  let best = null;
  for (let i = 0; i < rd.pts.length - 1; i++) { const a = rd.pts[i], b = rd.pts[i + 1], { d, t } = segDist(p[0], p[1], a[0], a[1], b[0], b[1]); if (!best || d < best.d) best = { d, y: rd.y[i] + (rd.y[i + 1] - rd.y[i]) * t }; }
  return best.y;
}

/** Press every road into the fine grid (the ground under it = its graded height), wade-ford beds, ground under decks. */
function pressRoads(T, roads, crossings, water) {
  const g = T.fine, orig = Float32Array.from(g.data), best = new Float32Array(g.data.length).fill(Infinity), tgt = new Float32Array(g.data.length);
  for (const rd of roads) {
    const half = rd.width / 2, reach = half + NET.shoulder;
    for (let i = 0; i < rd.pts.length - 1; i++) {
      if (rd.deckSeg[i]) continue;
      const a = rd.pts[i], b = rd.pts[i + 1];
      T.gridBox((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + reach, (ii, k, x, z, j) => {
        const { d, t } = segDist(x, z, a[0], a[1], b[0], b[1]);
        const y = rd.y[i] + (rd.y[i + 1] - rd.y[i]) * t;
        if (d > reach || water.data[j] > y - 0.1) return;   // (never under the water: where the road stands over it, the bank is built up under it; NaN > x is false)
        const rel = d - half;
        if (rel >= best[j]) return;
        best[j] = rel;
        if (d <= half + 0.4) tgt[j] = y;
        else { const q = (d - half - 0.4) / (NET.shoulder - 0.4), sm = q * q * (3 - 2 * q); tgt[j] = y * (1 - sm) + orig[j] * sm; }
      });
    }
  }
  for (let j = 0; j < g.data.length; j++) if (best[j] < Infinity) g.data[j] = tgt[j];
  for (const c of crossings) {
    const s = c.spec;
    if (c.kind === 'ford') {
      // a gravel bar under the paved bed (hidden inside it), so the ford is not a causeway floating over a deep bed
      const D = c.deck, half = s.width / 2 + 0.6;
      for (let i = 0; i < D.length - 1; i++) T.gridBox((D[i][0] + D[i + 1][0]) / 2, (D[i][2] + D[i + 1][2]) / 2, half + 1.5, (ii, k, x, z, j) => { const { d, t } = segDist(x, z, D[i][0], D[i][2], D[i + 1][0], D[i + 1][2]); if (d <= half) g.data[j] = Math.max(g.data[j], D[i][1] + (D[i + 1][1] - D[i][1]) * t - 0.15); });
      continue;
    }
    if (c.kind === 'stepping') continue;
    const clear = bridgeGroundClear({ a: s.a, b: s.b, width: c.bridgeWidth ?? s.width, ya: s.ya, yb: s.yb }, { margin: NET.clearMargin });
    const mx = (s.a[0] + s.b[0]) / 2, mz = (s.a[1] + s.b[1]) / 2;
    T.gridBox(mx, mz, c.length / 2 + s.width + NET.clearMargin, (ii, k, x, z, j) => { g.data[j] = clear.lower(x, z, g.data[j]); });
  }
}

/** Where a walker stands at (x, z): a deck, a road, the ground, wading or swimming. */
export function walkAt(net, x, z) {
  for (const c of net.crossings) {
    if (c.kind === 'drawbridge' && c.spec.raised) continue;
    const D = c.deck, half = (c.bridgeWidth ?? c.spec.width) / 2;
    let best = null;
    for (let i = 0; i < D.length - 1; i++) {
      const { d, t } = segDist(x, z, D[i][0], D[i][2], D[i + 1][0], D[i + 1][2]);
      if (d <= half && !(i === 0 && t <= 0) && !(i === D.length - 2 && t >= 1) && (!best || d < best.d)) best = { d, y: D[i][1] + (D[i + 1][1] - D[i][1]) * t };
    }
    if (best) return { y: r2(best.y), on: 'deck', crossing: c.id };
  }
  const gy = net.T.heightAt(x, z);
  for (const rd of net.roads) {
    for (let i = 0; i < rd.pts.length - 1; i++) {
      if (rd.deckSeg[i]) continue;
      const a = rd.pts[i], b = rd.pts[i + 1];
      if (Math.abs(x - a[0]) > 40 && Math.abs(x - b[0]) > 40) continue;
      const { d, t } = segDist(x, z, a[0], a[1], b[0], b[1]);
      if (d <= rd.width / 2) return { y: r2(rd.y[i] + (rd.y[i + 1] - rd.y[i]) * t + NET.lift), on: 'road', road: rd.id };
    }
  }
  const w = net.waterAt(x, z);
  if (w && w.depth > 0.02) return w.depth > NET.wade ? { y: r2(w.surface - NET.wade), on: 'swim' } : { y: r2(gy), on: 'water' };
  return { y: r2(gy), on: 'ground' };
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const lap = t0 => Math.round(now() - t0);
export { riverAt };
