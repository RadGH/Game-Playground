// Road Kit — road centre lines. Pure. Built on Transit Kit's curves (arcs + straights, Dubins joins), in metres.
//
//   planRoad({ from: {x, z, heading?}, to: {x, z, heading?}, via?: {x, z}, kind, radius? })
//     → { ok, pieces, length, why?, via? }
//     The road leaves `from` (along its heading when it continues a road), passes through the bend handle `via` (if
//     any) and reaches `to` (arriving along its heading when it joins a road end). Every joint is tangent: no kinks.
//   sampleRoad(pieces, step = 2) → [{ x, z, heading, s, k }]
//   offsetPoint(p, o) → { x, z }   (o metres to the right of the centre line)
//   segCross(a0, a1, b0, b1) → { t, u, x, z } | null
import { planTrack, sampleTrack, pieceLength, piecePoint, wrapPi, reversePieces, splitPieces, checkPieces, sampleKink, axisDiff } from '../../transitkit/js/track.js';
import { kindOf } from './kinds.js';

export { pieceLength, piecePoint, wrapPi, reversePieces, splitPieces, checkPieces, sampleKink, axisDiff };
export const STEP = 2;

const has = v => typeof v === 'number' && isFinite(v);

export function planRoad({ from, to, via = null, kind = 'street', radius = null } = {}) {
  const K = kindOf(kind);
  const r = Math.max(K.minRadius, radius || K.designRadius);
  if (!from || !to) return { ok: false, pieces: [], length: 0, why: 'missing a point' };
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  if (d < 4) return { ok: false, pieces: [], length: 0, why: 'too short' };
  const vias = (Array.isArray(via) ? via : via ? [via] : []).filter(Boolean);
  const tryPlan = rr => {
    // chain: from → each via (no heading there; the curve leaves it the way it arrived) → to
    let cur = from, pieces = [], ok = true, why = null;
    for (const v of vias) {
      if (Math.hypot(v.x - cur.x, v.z - cur.z) < 2) continue;
      const a = planTrack({ from: cur, to: v.heading != null ? { x: v.x, z: v.z, heading: v.heading } : { x: v.x, z: v.z }, radius: rr });
      if (!a.pieces.length) return a;
      pieces.push(...a.pieces); ok = ok && a.ok; why = why || a.why;
      const end = piecePoint(a.pieces[a.pieces.length - 1], pieceLength(a.pieces[a.pieces.length - 1]));
      cur = { x: end.x, z: end.z, heading: end.heading };
    }
    if (Math.hypot(to.x - cur.x, to.z - cur.z) < 2 && pieces.length) return { ok, pieces, length: pieces.reduce((q, p) => q + pieceLength(p), 0), why };
    const b = planTrack({ from: cur, to, radius: rr });
    pieces.push(...b.pieces);
    return { ok: ok && b.ok, pieces, length: pieces.reduce((q, p) => q + pieceLength(p), 0), why: why || b.why };
  };
  // the design radius first; if the points don't allow it, the tightest the kind allows
  let p = tryPlan(r);
  if (!p.ok && r > K.minRadius) {
    // a wide sweep that can't fit: step the radius down to the minimum before giving up
    for (const f of [0.6, 0.35, 0]) {
      const rr = K.minRadius + (r - K.minRadius) * f;
      const q = tryPlan(rr);
      if (q.ok) { p = q; break; }
      p = q;
    }
  }
  if (p.ok && has(from.heading) && has(to.heading) && p.length > d * 3 + 60) return { ...p, ok: false, why: 'that join would loop round: move the end or bend it' };
  return { ok: !!p.ok, pieces: p.pieces || [], length: p.length || 0, ...(p.ok ? {} : { why: (p.why || 'can’t join these').replace(/-tile/, ' m') }) };
}

export function sampleRoad(pieces, step = STEP) { return sampleTrack(pieces, step); }

export const offsetPoint = (p, o) => ({ x: p.x - Math.sin(p.heading) * o, z: p.z + Math.cos(p.heading) * o });

/** Two segments crossing: t along a, u along b (0..1). */
export function segCross(a0, a1, b0, b1) {
  const rx = a1.x - a0.x, rz = a1.z - a0.z, sx = b1.x - b0.x, sz = b1.z - b0.z;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = b0.x - a0.x, qz = b0.z - a0.z;
  const t = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, x: a0.x + rx * t, z: a0.z + rz * t };
}

/** Point at distance s along samples (linear between samples). */
export function along(pts, s) {
  const n = pts.length;
  if (!n) return null;
  if (s <= 0) return { ...pts[0], s: 0 };
  if (s >= pts[n - 1].s) return { ...pts[n - 1] };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].s <= s) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi], t = (s - a.s) / (b.s - a.s || 1);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: wrapPi(a.heading + wrapPi(b.heading - a.heading) * t), s, k: t < 0.5 ? a.k : b.k, i: lo, t };
}

/** Value of a per-sample array at distance s. */
export function alongArr(pts, arr, s) {
  const p = along(pts, s);
  if (!p) return 0;
  const i = p.i ?? (s <= 0 ? 0 : pts.length - 1);
  const j = Math.min(pts.length - 1, i + 1), t = p.t ?? 0;
  return arr[i] + (arr[j] - arr[i]) * t;
}

/** Nearest point on a sampled line: { s, dist, side (+ right / − left), i }. */
export function nearestOn(pts, x, z) {
  let best = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)) : 0;
    const px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz);
    if (!best || d < best.dist) best = { s: a.s + (b.s - a.s) * t, dist: d, i, side: Math.sign(-dz * (x - px) * 0 + (-(dz) * (x - a.x) + dx * (z - a.z))) || 1 };
  }
  return best;
}
