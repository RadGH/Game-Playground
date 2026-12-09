// Net Kit — crossings: wherever a road meets water it gets a House Kit bridge or a ford, chosen by the water's width and
// depth, how high the banks stand, the road's tier and the nearest town's building culture — and the page can say WHY.
// Pure.
//
//   findCrossings(roads, waters)            every road line × river / moat line meeting → [{ road, river, at, s, … }]
//   chooseCrossing(ctx)                     → { kind, reasons: [text…] }   (ctx: width, depth, tier, culture, moat, rise, span)
//   resolveCrossings(T, roads, waters, places) → [crossing]: the span bank to bank along the road, the kind, the deck
//                                            heights tied to the banks (raised where the water needs clearance — then the
//                                            road ramps up to it), the House Kit bridge spec; the road runs straight over
//                                            the deck (its points between the two ends are replaced by the deck's ends)

import { segCross, segDist, clamp, rngFor } from '../../worldbuild/js/core.js';
import { BRIDGE_KINDS } from '../../housekit/js/bridge-data.js';
import { nearestOn, RIVER, bankOf } from './rivers.js';
import { ROAD, arc, pointAt } from './roads.js';

const r2 = v => Math.round(v * 100) / 100;

/** How each building culture builds its bridges (House Kit cultures, data/styles.json). */
export const CULTURE_BUILD = { 'timber-village': 'timber', 'forest-hold': 'timber', 'fishing-hamlet': 'timber', 'stone-town': 'stone', 'market-town': 'stone', 'vale-town': 'stone', 'southern-coast': 'stone' };
/** Deck over water at the middle (m), hump of the deck line (m) — for the kit's kinds (wood / stone: data/styles.json). */
export const CROSS = {
  clear: { footbridge: 0.8, wood: 1.3, covered: 1.4, trestle: 1.3, stone: 1.7, humpback: 1.5, viaduct: 2.2, culvert: 1.3, drawbridge: 0.6,
    'flat-timber': 1.1, 'flat-stone': 1.5, 'long-trestle': 1.5,
    'multi-arch': 2.65, 'wide-road': 2.3 },   // (with their humps: the deck ends stand where a viaduct's / a stone bridge's did, and the arches stay tall)
  hump: { wood: 0.25, stone: 0.9 },
  // the flat-deck and wide-span kinds (2026-12-08): when the chooser takes them (spans in metres, dry bank to dry bank)
  span: {
    flatTimber: 12,        // a track over a short span (too deep to ford, wider than a culvert): a plain flat plank bridge
    longTimber: 30,        // a track, or a road near a timber town, longer than this: a long trestle-and-beam bridge
    multiArch: 22,         // a road near a stone town longer than this: a multi-arch stone bridge (3-5 arches)
    wideMax: 64,           // the multi-arch / long timber / wide road reach; longer (or high banks) → a viaduct
    flatStoneRise: 1.5,    // a road near a stone town over a short span whose banks already stand this high: a flat stone bridge
  },
  margin: { dry: 2.5, wet: 1.2 },   // the bridge ends this far past the water's edge on dry bank
  maxSide: 70,                       // look at most this far along the road for a bank
  merge: 12,                         // two crossings of one road closer than this (between spans) become one bridge
};
const humpOf = (kind, L) => kind === 'humpback' ? Math.min(BRIDGE_KINDS.humpback.arch, L * 0.12) : kind === 'footbridge' ? -BRIDGE_KINDS.footbridge.sag
  : kind === 'multi-arch' ? Math.min(BRIDGE_KINDS[kind].arch, L * 0.025) : kind === 'wide-road' ? Math.min(BRIDGE_KINDS[kind].arch, L * 0.02) : CROSS.hump[kind] ?? BRIDGE_KINDS[kind]?.arch ?? 0;

/** Every place a road line meets a water line. */
export function findCrossings(roads, waters) {
  const out = [];
  for (const rd of roads) {
    const s = arc(rd.pts);
    for (const w of waters) {
      const loop = w.closed ? w.pts.length : w.pts.length - 1;
      for (let k = 0; k < rd.pts.length - 1; k++) {
        const p1 = { x: rd.pts[k][0], z: rd.pts[k][1] }, p2 = { x: rd.pts[k + 1][0], z: rd.pts[k + 1][1] };
        if (w.box && (Math.max(p1.x, p2.x) < w.box[0] - 5 || Math.min(p1.x, p2.x) > w.box[2] + 5 || Math.max(p1.z, p2.z) < w.box[1] - 5 || Math.min(p1.z, p2.z) > w.box[3] + 5)) continue;
        for (let i = 0; i < loop; i++) {
          const a = w.pts[i], b = w.pts[(i + 1) % w.pts.length];
          const h = segCross(p1, p2, { x: a[0], z: a[1] }, { x: b[0], z: b[1] });
          if (!h) continue;
          out.push({ road: rd.id, river: w.id, at: [r2(h.x), r2(h.z)], s: s[k] + h.t * (s[k + 1] - s[k]), seg: k, wseg: i, wt: h.u });
        }
      }
    }
  }
  return out;
}

/** The kind of crossing, and why (plain words for the page). */
export function chooseCrossing({ width, depth, tier, culture = null, moat = false, rise = 0, span = width }) {
  const T = ROAD.tiers[tier] || ROAD.tiers.road, build = CULTURE_BUILD[culture] || 'stone';
  const why = [`Water ${width.toFixed(1)} m wide, ${depth.toFixed(1)} m deep; banks ${rise.toFixed(1)} m over it.`, `${T.label} (${T.width} m wide).`];
  const pick = (kind, reason) => ({ kind, reasons: [...why, reason] });
  if (moat) return pick('drawbridge', 'A castle moat: the gate is reached over a drawbridge that can be raised.');
  if (tier === 'path') {
    if (width <= 6 && depth <= 0.8) return pick('stepping', 'A footpath over a shallow stream: stepping stones are enough.');
    if (span <= 18) return pick('footbridge', 'A footpath over water too deep to step across: a plank footbridge with rope hand-lines.');
    return pick('wood', 'A footpath over a wide river: a plain timber bridge.');
  }
  const P = CROSS.span;
  if (tier === 'track') {
    if (depth <= RIVER.ford.depth && width <= RIVER.ford.width && rise < 3) return pick('ford', `A farm track over water under ${RIVER.ford.depth} m deep: carts wade it on a paved ford.`);
    if (width <= 3.2) return pick('culvert', 'A narrow stream: the track runs over it on a culvert.');
    if (rise >= 4) return pick('trestle', 'A track high over the water: a timber trestle reaches down to the bed.');
    if (span > P.longTimber) return pick('long-trestle', `A track over a ${span.toFixed(0)} m span: a long, level timber bridge on pile piers.`);
    if (span <= P.flatTimber) return pick('flat-timber', `A track over a short span (${span.toFixed(0)} m), too deep to ford: a plain flat plank bridge with square rails.`);
    return pick('wood', 'A track over water too deep to ford: a timber bridge on trestle bents.');
  }
  // roads and highways: carts both ways, built to last
  if (width <= 3.2) return pick('culvert', `A narrow stream under a ${T.label.toLowerCase()}: carried over on a culvert, no bridge needed.`);
  if (rise >= 5 && span >= 24) return build === 'timber' && tier === 'road' ? pick('trestle', `High banks over a gully and a ${build} culture: a tall timber trestle.`) : pick('viaduct', 'High banks over a wide gap: a stone viaduct of many arches.');
  if (span > P.wideMax) return pick('viaduct', `A span of ${span.toFixed(0)} m: too long for a river bridge — a stone viaduct with cutwaters on its piers.`);
  if (tier === 'highway') return pick('wide-road', `A highway${build === 'timber' ? ` (built in stone even near a ${build} town)` : ''}: a wide road bridge, two carts abreast, its arches by the span.`);
  if (build === 'timber') return span > P.longTimber ? pick('long-trestle', `A ${span.toFixed(0)} m span near a timber town: a long trestle-and-beam bridge.`) : pick('covered', `The nearest town builds in timber: a covered timber bridge (the roof keeps the deck dry).`);
  if (span > P.multiArch) return pick('multi-arch', `A ${span.toFixed(0)} m span near a stone town: a multi-arch stone bridge with cutwaters.`);
  if (span <= 16) return rise >= P.flatStoneRise ? pick('flat-stone', `A short span with banks ${rise.toFixed(1)} m over the water: a level stone bridge on square piers (no hump needed).`) : pick('humpback', `A short span on a road near a stone town: one humpback arch.`);
  return pick('stone', `A ${T.label.toLowerCase()} near a stone-building town: an arched stone bridge.`);
}

/** A deck's two ends in the order the road meets them (coming from point p). */
const inOrder = (c, p) => Math.hypot(c.spec.a[0] - p[0], c.spec.a[1] - p[1]) <= Math.hypot(c.spec.b[0] - p[0], c.spec.b[1] - p[1]) ? [c.spec.a, c.spec.b] : [c.spec.b, c.spec.a];

/** Resolve every crossing (mutates roads: straight over each deck). waters = rivers + moats; heightAt = the carved ground. */
export function resolveCrossings(T, roads, waters, places, { seed = 1, culture = undefined, maxSide = CROSS.maxSide } = {}) {   // culture: used where no place with one is near; maxSide: how far along the road to look for a bank (pinned mode)
  const byId = new Map(waters.map(w => [w.id, w]));
  const hits = findCrossings(roads, waters);
  const crossings = [];
  for (const rd of roads) {
    const S = arc(rd.pts);
    const mine = hits.filter(h => h.road === rd.id).sort((a, b) => a.s - b.s);
    const spans = [];
    for (const h of mine) {
      const w = byId.get(h.river), n = nearestOn(w, h.at[0], h.at[1]);
      const wetAt = u => { const p = pointAt(rd.pts, S, u).p, q = nearestOn(w, p[0], p[1]); return q.d <= q.half + 0.2 || (q.d <= q.half + bankOf(q.width) && T.heightAt(p[0], p[1]) < n.surface + 0.02); };   // (land lower than the water beyond a levee is not the river)
      // walk out from the crossing both ways to dry bank
      let s0 = h.s, s1 = h.s;
      const side = Math.min(maxSide, maxSide === CROSS.maxSide ? n.width * 1.5 + 20 : Infinity);
      while (s0 > 0 && h.s - s0 < side && wetAt(s0)) s0 -= 0.5;
      while (s1 < S[S.length - 1] && s1 - h.s < side && wetAt(s1)) s1 += 0.5;
      spans.push({ h, w, n, s0, s1 });
    }
    // overlapping / close spans → one bridge
    const merged = [];
    for (const sp of spans) { const last = merged[merged.length - 1]; if (last && sp.s0 - last.s1 < CROSS.merge) { last.s1 = Math.max(last.s1, sp.s1); if (sp.n.width > last.n.width) { last.n = sp.n; last.w = sp.w; } last.hits.push(sp.h); } else merged.push({ ...sp, hits: [sp.h] }); }
    for (const sp of merged) {
      const w = sp.w, n = sp.n, moat = w.kind === 'moat';
      const near = places.filter(p => p.culture).sort((a, b) => Math.hypot(a.at[0] - n.x, a.at[1] - n.z) - Math.hypot(b.at[0] - n.x, b.at[1] - n.z))[0];
      // the dry-bank span first (wet kinds end nearer the water), then the kind from it
      const wetSpan = Math.max(sp.s1 - sp.s0 + 2 * CROSS.margin.wet, n.width + 2);
      const drySpan = Math.max(sp.s1 - sp.s0 + 2 * CROSS.margin.dry, n.width + 4);
      const total = S[S.length - 1];
      const bankY = u => T.heightAt(...pointAt(rd.pts, S, clamp(u, 0, total)).p);
      const rise = Math.min(bankY(sp.s0 - CROSS.margin.dry), bankY(sp.s1 + CROSS.margin.dry)) - n.surface;
      const ch = chooseCrossing({ width: n.width, depth: n.depth, tier: rd.tier, culture: near?.culture ?? culture, moat, rise: Math.max(0, rise), span: drySpan });
      const wet = ch.kind === 'ford' || ch.kind === 'stepping';
      const m = wet ? CROSS.margin.wet : ch.kind === 'culvert' ? 1.4 : CROSS.margin.dry;
      let u0 = clamp(sp.s0 - m, 0.5, total - 0.5), u1 = clamp(sp.s1 + m, 0.5, total - 0.5);
      if (u1 - u0 < 3) { const c = (u0 + u1) / 2; u0 = Math.max(0.5, c - 1.5); u1 = Math.min(total - 0.5, c + 1.5); }
      const A = pointAt(rd.pts, S, u0).p, B = pointAt(rd.pts, S, u1).p, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      let ya = T.heightAt(A[0], A[1]), yb = T.heightAt(B[0], B[1]);
      if (!wet) {
        // the deck's middle must clear the water: raise the lower end(s) (the road then ramps up to the deck)
        const need = n.surface + (CROSS.clear[ch.kind] ?? 1.3), mid = (ya + yb) / 2 + humpOf(ch.kind, L);
        if (mid < need) { const lift = need - mid; ya += lift; yb += lift; }
        // a deck never slopes more than the road may
        const g = ROAD.tiers[rd.tier].grade, dy = yb - ya;
        if (Math.abs(dy) > g * L) { if (dy > 0) ya = yb - g * L; else yb = ya - g * L; }
        if (ch.kind === 'culvert') { const top = Math.max(ya, yb); ya = yb = Math.max(top, n.surface + CROSS.clear.culvert); }
        if (ch.kind === 'drawbridge') { const top = Math.max(ya, yb); ya = yb = top; }
      }
      const K = BRIDGE_KINDS[ch.kind], tierW = ROAD.tiers[rd.tier].width;
      const width = ['stepping', 'footbridge'].includes(ch.kind) ? (K?.width ?? 1.5) : Math.max(K?.width ?? (ch.kind === 'stone' ? 4.2 : 3.2), tierW + 0.6);
      const spec = { a: [r2(A[0]), r2(A[1])], b: [r2(B[0]), r2(B[1])], ya: r2(ya), yb: r2(yb), kind: ch.kind, width: r2(width), base: r2(n.surface - n.depth - 0.25), water: r2(n.surface), seed: (seed * 131 + crossings.length) >>> 0 };
      if (ch.kind === 'drawbridge') {
        // the leaf hinges at the castle's side (b): its pillars stand by the gate, it rests on a landing on the far bank
        spec.raised = false;
        const home = places.find(p => p.id === w.place);
        if (home && Math.hypot(spec.a[0] - home.at[0], spec.a[1] - home.at[1]) < Math.hypot(spec.b[0] - home.at[0], spec.b[1] - home.at[1])) { [spec.a, spec.b] = [spec.b, spec.a]; [spec.ya, spec.yb] = [spec.yb, spec.ya]; }
      }
      if (ch.kind === 'culvert') spec.hole = r2(Math.max(1.2, n.width + 0.4));
      const id = 'x' + (crossings.length + 1);
      crossings.push({ id, road: rd.id, tier: rd.tier, river: w.id, waterKind: w.kind, kind: ch.kind, reasons: ch.reasons, at: [r2(n.x), r2(n.z)], u0: r2(u0), u1: r2(u1), length: r2(L), width: r2(n.width), depth: r2(n.depth), surface: r2(n.surface), rise: r2(Math.max(0, rise)), culture: near?.culture ?? culture ?? null, town: near?.name ?? null, spec, wet });
    }
  }
  // the road runs straight over each deck: its points between the two ends become exactly the deck's ends
  for (const rd of roads) {
    const mine = crossings.filter(c => c.road === rd.id).sort((a, b) => a.u0 - b.u0);
    if (!mine.length) continue;
    const S = arc(rd.pts), out = [];
    let ci = 0;
    for (let i = 0; i < rd.pts.length; i++) {
      while (ci < mine.length && S[i] > mine[ci].u1) ci++;
      const c = mine[ci];
      if (c && S[i] >= c.u0 && S[i] <= c.u1) continue;
      if (mine.some(cc => Math.hypot(rd.pts[i][0] - cc.spec.a[0], rd.pts[i][1] - cc.spec.a[1]) < 0.3 || Math.hypot(rd.pts[i][0] - cc.spec.b[0], rd.pts[i][1] - cc.spec.b[1]) < 0.3)) continue;   // (the deck end itself stands there)
      // insert the deck ends in order
      for (const cc of mine) if (!cc._in && S[i] > cc.u1) { out.push(...inOrder(cc, out[out.length - 1] || rd.pts[0])); cc._in = true; }
      out.push(rd.pts[i]);
    }
    for (const cc of mine) if (!cc._in) { out.push(...inOrder(cc, out[out.length - 1] || rd.pts[0])); cc._in = true; }
    for (const cc of mine) delete cc._in;
    rd.pts = out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 0.05);
  }
  return crossings;
}
