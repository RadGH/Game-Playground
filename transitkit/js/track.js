// Transit Kit — track curves. Pure (no three.js, no DOM, no Math.random): runs in node, a Web Worker and the page.
//
// Units: 1 unit = 1 tile = 16 m. x / z on the ground, y up.
// HEADING: radians, 0 = +x, increasing toward +z (direction = [cos h, sin h] on the x/z plane).
//   In a three.js scene (y up) a heading of +π/2 points along +z, and an INCREASING heading is a turn to the
//   traveller's RIGHT; to face a model built along +x: obj.rotation.y = -heading (meshes.js applyPose does it).
//
// Pieces (what a plan is made of):
//   { type: 'line', x0, z0, x1, z1 }
//   { type: 'arc', cx, cz, r, a0, a1, dir }  — the point at angle a is (cx + r cos a, cz + r sin a); travel goes from
//      a0 to a1 (a1 = a0 + dir * sweep, never wrapped); dir +1 = heading increasing, −1 = heading decreasing.
//
//   planTrack({ from: {x, z, heading?}, to: {x, z, heading?}, radius }) → { ok, pieces, length, turn, why? }
//   sampleTrack(pieces, step = 0.25) → [{ x, z, heading, s, k }]   (k = signed curvature, 1 / radius, 0 on a line)
//   pieceLength(p), pointAt(pieces, s), splitPieces(pieces, s), reversePieces(pieces), checkPieces(pieces)

export const TAU = Math.PI * 2;
export const mod2pi = a => ((a % TAU) + TAU) % TAU;
/** An angle into (−π, π]. */
export const wrapPi = a => { const m = mod2pi(a); return m > Math.PI ? m - TAU : m; };
/** Difference of two headings ignoring direction (0..π/2): a track at 10° and one at 190° agree. */
export const axisDiff = (a, b) => { const d = Math.abs(wrapPi(a - b)); return Math.min(d, Math.PI - d); };

export function pieceLength(p) { return p.type === 'line' ? Math.hypot(p.x1 - p.x0, p.z1 - p.z0) : p.r * Math.abs(p.a1 - p.a0); }

/** Point, heading and curvature at distance t along one piece. */
export function piecePoint(p, t) {
  if (p.type === 'line') {
    const L = pieceLength(p) || 1, f = t / L;
    return { x: p.x0 + (p.x1 - p.x0) * f, z: p.z0 + (p.z1 - p.z0) * f, heading: Math.atan2(p.z1 - p.z0, p.x1 - p.x0), k: 0 };
  }
  const a = p.a0 + p.dir * t / p.r;
  return { x: p.cx + p.r * Math.cos(a), z: p.cz + p.r * Math.sin(a), heading: wrapPi(a + p.dir * Math.PI / 2), k: p.dir / p.r };
}

/** An arc of `sweep` radians (≥ 0) from a pose. Returns the piece and the pose at its end. */
export function arcFrom(x, z, h, r, dir, sweep) {
  const cx = x - dir * r * Math.sin(h), cz = z + dir * r * Math.cos(h);
  const a0 = h - dir * Math.PI / 2, a1 = a0 + dir * sweep;
  return { piece: { type: 'arc', cx, cz, r, a0, a1, dir }, x: cx + r * Math.cos(a1), z: cz + r * Math.sin(a1), heading: h + dir * sweep };
}
function lineFrom(x, z, h, len) {
  const x1 = x + Math.cos(h) * len, z1 = z + Math.sin(h) * len;
  return { piece: { type: 'line', x0: x, z0: z, x1, z1 }, x: x1, z: z1, heading: h };
}

const has = v => typeof v === 'number' && isFinite(v);
const total = pieces => pieces.reduce((a, p) => a + pieceLength(p), 0);
const turnOf = pieces => pieces.reduce((a, p) => a + (p.type === 'arc' ? Math.abs(p.a1 - p.a0) : 0), 0);
const drop0 = pieces => pieces.filter(p => pieceLength(p) > 1e-9);

/**
 * Plan a track between two points.
 *  - no headings: a straight line;
 *  - from.heading only: an arc of `radius` tangent to the start heading, turning toward the target's side, then a
 *    straight to the target. A target inside that turning circle cannot be reached without looping round the other way:
 *    ok = false, the pieces are the curve it CAN do (the arc round to the circle's point nearest the target), why says so;
 *  - to.heading only: the same, planned backwards from the target;
 *  - both: the shortest Dubins path (arc–straight–arc or arc–arc–arc), always tangent at both ends.
 */
export function planTrack({ from, to, radius = 1 } = {}) {
  if (!from || !to || !has(from.x) || !has(from.z) || !has(to.x) || !has(to.z)) return { ok: false, pieces: [], length: 0, turn: 0, why: 'missing a point' };
  const r = Math.max(1e-6, radius);
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const done = (pieces, extra = {}) => { pieces = drop0(pieces); return { ok: true, pieces, length: total(pieces), turn: turnOf(pieces), ...extra }; };
  if (has(from.heading) && has(to.heading)) {
    const best = dubins(from, to, r);
    if (!best) return { ok: false, pieces: [], length: 0, turn: 0, why: 'no curve joins these two ends' };
    return done(best.pieces, { word: best.word });
  }
  if (dist < 1e-6) return { ok: false, pieces: [], length: 0, turn: 0, why: 'too short' };
  if (has(from.heading)) return arcThenLine(from, to, r);
  if (has(to.heading)) {
    const back = arcThenLine({ x: to.x, z: to.z, heading: to.heading + Math.PI }, { x: from.x, z: from.z }, r);
    const pieces = reversePieces(back.pieces);
    return { ...back, pieces };
  }
  return done([{ type: 'line', x0: from.x, z0: from.z, x1: to.x, z1: to.z }]);
}

/** Arc from a heading, then straight to a point. */
function arcThenLine(from, to, r) {
  const options = [];
  // turn toward the side the target is on (the other way round is always longer: more than half a circle)
  const cross = Math.cos(from.heading) * (to.z - from.z) - Math.sin(from.heading) * (to.x - from.x);
  for (const dir of [cross >= 0 ? 1 : -1]) {
    const cx = from.x - dir * r * Math.sin(from.heading), cz = from.z + dir * r * Math.cos(from.heading);
    const d = Math.hypot(to.x - cx, to.z - cz), phi = Math.atan2(to.z - cz, to.x - cx);
    const a0 = from.heading - dir * Math.PI / 2;
    if (d < r - 1e-9) {
      // inside the turning circle: show the arc round to the circle's point nearest the target
      const sweep = mod2pi(dir * (phi - a0));
      const arc = arcFrom(from.x, from.z, from.heading, r, dir, sweep);
      options.push({ ok: false, pieces: drop0([arc.piece]), miss: r - d, sweep, dir });
      continue;
    }
    const a = phi - dir * Math.acos(Math.min(1, r / d));          // tangent point angle
    const sweep = mod2pi(dir * (a - a0));
    const arc = arcFrom(from.x, from.z, from.heading, r, dir, sweep);
    const len = Math.hypot(to.x - arc.x, to.z - arc.z);
    const line = lineFrom(arc.x, arc.z, arc.heading, len);
    options.push({ ok: true, pieces: drop0([arc.piece, line.piece]), length: r * sweep + len, dir });
  }
  const good = options.filter(o => o.ok).sort((a, b) => a.length - b.length);
  if (good.length) { const g = good[0]; return { ok: true, pieces: g.pieces, length: total(g.pieces), turn: turnOf(g.pieces) }; }
  const o = options.sort((a, b) => a.sweep - b.sweep)[0];
  return { ok: false, pieces: o.pieces, length: total(o.pieces), turn: turnOf(o.pieces), why: 'Too sharp: that turn needs a curve tighter than the ' + fmtR(r) + '-tile minimum', needRadius: r - o.miss };
}
const fmtR = r => String(Math.round(r * 10) / 10);

/** Dubins words: segment types (+1 = heading increasing, −1 = decreasing, 0 = straight). */
const WORDS = { LSL: [1, 0, 1], RSR: [-1, 0, -1], LSR: [1, 0, -1], RSL: [-1, 0, 1], RLR: [-1, 1, -1], LRL: [1, -1, 1] };

/** The shortest Dubins path; each candidate is built piece by piece and checked against the target pose. */
function dubins(from, to, r) {
  const dx = (to.x - from.x) / r, dz = (to.z - from.z) / r, d = Math.hypot(dx, dz);
  const th = d > 1e-12 ? mod2pi(Math.atan2(dz, dx)) : 0;
  const al = mod2pi(from.heading - th), be = mod2pi(to.heading - th);
  const sa = Math.sin(al), sb = Math.sin(be), ca = Math.cos(al), cb = Math.cos(be), cab = Math.cos(al - be);
  const out = {};
  { // LSL
    const t0 = d + sa - sb, psq = 2 + d * d - 2 * cab + 2 * d * (sa - sb);
    if (psq >= 0) { const t1 = Math.atan2(cb - ca, t0); out.LSL = [mod2pi(t1 - al), Math.sqrt(psq), mod2pi(be - t1)]; }
  }
  { // RSR
    const t0 = d - sa + sb, psq = 2 + d * d - 2 * cab + 2 * d * (sb - sa);
    if (psq >= 0) { const t1 = Math.atan2(ca - cb, t0); out.RSR = [mod2pi(al - t1), Math.sqrt(psq), mod2pi(t1 - be)]; }
  }
  { // LSR
    const psq = -2 + d * d + 2 * cab + 2 * d * (sa + sb);
    if (psq >= 0) { const p = Math.sqrt(psq), t0 = Math.atan2(-ca - cb, d + sa + sb) - Math.atan2(-2, p); out.LSR = [mod2pi(t0 - al), p, mod2pi(t0 - be)]; }
  }
  { // RSL
    const psq = -2 + d * d + 2 * cab - 2 * d * (sa + sb);
    if (psq >= 0) { const p = Math.sqrt(psq), t0 = Math.atan2(ca + cb, d - sa - sb) - Math.atan2(2, p); out.RSL = [mod2pi(al - t0), p, mod2pi(be - t0)]; }
  }
  { // RLR
    const t0 = (6 - d * d + 2 * cab + 2 * d * (sa - sb)) / 8;
    if (Math.abs(t0) <= 1) { const phi = Math.atan2(ca - cb, d - sa + sb), p = mod2pi(TAU - Math.acos(t0)), t = mod2pi(al - phi + p / 2); out.RLR = [t, p, mod2pi(al - be - t + p)]; }
  }
  { // LRL
    const t0 = (6 - d * d + 2 * cab + 2 * d * (sb - sa)) / 8;
    if (Math.abs(t0) <= 1) { const phi = Math.atan2(ca - cb, d + sa - sb), p = mod2pi(TAU - Math.acos(t0)), t = mod2pi(-al - phi + p / 2); out.LRL = [t, p, mod2pi(be - al - t + p)]; }
  }
  let best = null;
  for (const [word, seg] of Object.entries(out)) {
    const types = WORDS[word];
    let x = from.x, z = from.z, h = from.heading;
    const pieces = [];
    for (let i = 0; i < 3; i++) {
      const step = types[i] === 0 ? lineFrom(x, z, h, seg[i] * r) : arcFrom(x, z, h, r, types[i], seg[i]);
      pieces.push(step.piece); x = step.x; z = step.z; h = step.heading;
    }
    // keep only candidates that really land on the target pose (a guard against a bad formula or rounding)
    if (Math.hypot(x - to.x, z - to.z) > 1e-6 * Math.max(1, r) + 1e-6 || Math.abs(wrapPi(h - to.heading)) > 1e-6) continue;
    const len = (seg[0] + seg[1] + seg[2]) * r;
    if (!best || len < best.length - 1e-9) best = { word, pieces, length: len };
  }
  return best;
}

/** The same track driven the other way. */
export function reversePieces(pieces) {
  return pieces.slice().reverse().map(p => p.type === 'line'
    ? { type: 'line', x0: p.x1, z0: p.z1, x1: p.x0, z1: p.z0 }
    : { type: 'arc', cx: p.cx, cz: p.cz, r: p.r, a0: p.a1, a1: p.a0, dir: -p.dir });
}

/** Point at distance s along a whole plan (clamped to its ends). */
export function pointAt(pieces, s) {
  let acc = 0;
  for (let i = 0; i < pieces.length; i++) {
    const L = pieceLength(pieces[i]);
    if (s <= acc + L || i === pieces.length - 1) return { ...piecePoint(pieces[i], Math.max(0, Math.min(L, s - acc))), s };
    acc += L;
  }
  return null;
}

/** Cut a plan in two at distance s (used when a branch splits a track). */
export function splitPieces(pieces, s) {
  const a = [], b = [];
  let acc = 0;
  for (const p of pieces) {
    const L = pieceLength(p);
    if (acc + L <= s + 1e-12) a.push(p);
    else if (acc >= s - 1e-12) b.push(p);
    else {
      const t = s - acc;
      if (p.type === 'line') {
        const m = piecePoint(p, t);
        a.push({ type: 'line', x0: p.x0, z0: p.z0, x1: m.x, z1: m.z });
        b.push({ type: 'line', x0: m.x, z0: m.z, x1: p.x1, z1: p.z1 });
      } else {
        const am = p.a0 + p.dir * t / p.r;
        a.push({ ...p, a1: am }); b.push({ ...p, a0: am });
      }
    }
    acc += L;
  }
  return [drop0(a), drop0(b)];
}

/**
 * Samples every `step` tiles along the plan, the last one exactly at its end.
 * @returns {{x:number,z:number,heading:number,s:number,k:number}[]}
 */
export function sampleTrack(pieces, step = 0.25) {
  const lens = pieces.map(pieceLength), L = lens.reduce((a, b) => a + b, 0);
  if (!pieces.length) return [];
  const n = Math.max(1, Math.ceil(L / step - 1e-9));
  const out = [];
  let pi = 0, acc = 0;
  for (let i = 0; i <= n; i++) {
    const s = i === n ? L : i * step;
    while (pi < pieces.length - 1 && s > acc + lens[pi] + 1e-12) { acc += lens[pi]; pi++; }
    const p = piecePoint(pieces[pi], Math.max(0, Math.min(lens[pi], s - acc)));
    out.push({ x: p.x, z: p.z, heading: p.heading, s, k: p.k });
  }
  return out;
}

/**
 * Checks a plan: every piece starts where the last one ended, with the same heading (no kink), and no arc is
 * tighter than minRadius. → { ok, kink (largest heading jump, radians), gap (largest position jump), minRadius }.
 */
export function checkPieces(pieces, { minRadius = 0 } = {}) {
  let kink = 0, gap = 0, rmin = Infinity;
  for (let i = 0; i < pieces.length; i++) {
    if (pieces[i].type === 'arc') rmin = Math.min(rmin, pieces[i].r);
    if (!i) continue;
    const a = piecePoint(pieces[i - 1], pieceLength(pieces[i - 1])), b = piecePoint(pieces[i], 0);
    kink = Math.max(kink, Math.abs(wrapPi(a.heading - b.heading)));
    gap = Math.max(gap, Math.hypot(a.x - b.x, a.z - b.z));
  }
  return { ok: kink < 0.5 * Math.PI / 180 && gap < 1e-4 && rmin >= minRadius - 1e-9, kink, gap, minRadius: rmin };
}

/** Largest heading change between neighbouring samples, beyond what the curvature explains (a kink detector). */
export function sampleKink(samples) {
  let worst = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    const ds = Math.hypot(b.x - a.x, b.z - a.z);
    const chord = Math.atan2(b.z - a.z, b.x - a.x);
    // the chord's direction lies between the two tangents; each tangent may differ from it by half the arc turned
    const allow = Math.max(Math.abs(a.k || 0), Math.abs(b.k || 0)) * ds / 2 + 1e-6;
    worst = Math.max(worst, Math.abs(wrapPi(chord - a.heading)) - allow, Math.abs(wrapPi(b.heading - chord)) - allow);
  }
  return Math.max(0, worst);
}
