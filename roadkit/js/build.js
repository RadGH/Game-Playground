// Road Kit — road geometry as plain arrays, one part per material (pure: node tests measure it; meshes.js turns the
// parts into three.js meshes, merged per chunk). Metres, y up.
//
//   const B = createParts()                       B.get(material) → { p: [], u: [], c: [], i: [] }
//   buildEdge(B, net, edge, ends)                 ends = { tA, tB (trims), pA, pB (paint stops), nA, nB (median noses) }
//   buildJunction(B, net, g)                      g = junctionGeometry(net, node)
//   endsFor(net, geos) → Map(edgeId → ends)       from the junction geometries of every node
//
// Materials: asphalt, asphaltTop (ramps, drawn over what they overlap), panel (freeway concrete), walk, curb, grass,
// gravel, dirt, deck, barrier, paint, decal, rumble, tunnel.
import { along, alongArr, wrapPi } from './curve.js';
import { RAISED } from './kinds.js';
import { DECAL } from './paint.js';
import { CROSSWALK, legPoint } from './junction.js';
import { rng } from './paint.js';
import { bridgePlan, buildBridge, buildTunnel, buildJunctionDeck } from './structures.js';

export const WHITE = [0.93, 0.93, 0.9], YELLOW = [0.92, 0.7, 0.18];
export const PAINT_LIFT = 0.012, DECAL_LIFT = 0.007;
const DASH = 3.05, GAP = 9.15;                   // 10 ft line, 30 ft gap

export function createParts() {
  const parts = new Map();
  return {
    parts,
    get(key) { if (!parts.has(key)) parts.set(key, { p: [], u: [], c: [], i: [] }); return parts.get(key); },
  };
}
/** A vertex: position, uv, colour. Returns its index. */
function vtx(P, x, y, z, u, v, c = null) { P.p.push(x, y, z); P.u.push(u, v); P.c.push(...(c || [1, 1, 1])); return P.p.length / 3 - 1; }
function tri(P, a, b, c) { P.i.push(a, b, c); }
function quadIdx(P, a, b, c, d) { P.i.push(a, b, c, a, c, d); }
/** A triangle wound so it faces up (+y). */
function triUp(P, a, b, c) {
  const p = P.p, ux = p[b * 3] - p[a * 3], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vz = p[c * 3 + 2] - p[a * 3 + 2];
  if (uz * vx - ux * vz >= 0) P.i.push(a, b, c); else P.i.push(a, c, b);
}
function quadUp(P, a, b, c, d) { triUp(P, a, b, c); triUp(P, a, c, d); }
/** A thin vertical quad seen from both sides: each side its own vertices (so their normals don't cancel). */
function dsQuad(P, q) {
  for (const flip of [false, true]) {
    const base = P.p.length / 3;
    for (const v of q) vtx(P, v[0], v[1], v[2], v[3], v[4]);
    if (flip) quadIdx(P, base, base + 3, base + 2, base + 1); else quadIdx(P, base, base + 1, base + 2, base + 3);
  }
}

// ------------------------------------------------------------------------------------------- frames along an edge
/** Rows along an edge from s0 to s1: every sample where the road turns, climbs differently, or 12 m have passed. */
export function rowsOf(e, s0, s1, maxGap = 12) {
  const out = [s0];
  let lastH = along(e.pts, s0).heading, lastS = s0, lastG = null;
  for (const p of e.pts) {
    if (p.s <= s0 + 0.3 || p.s >= s1 - 0.3) continue;
    const g = (alongArr(e.pts, e.ys, p.s + 1) - alongArr(e.pts, e.ys, p.s - 1)) / 2;
    const turn = Math.abs(wrapPi(p.heading - lastH));
    if (turn > 1.5 * Math.PI / 180 || p.s - lastS >= maxGap || (lastG !== null && Math.abs(g - lastG) > 0.004)) { out.push(p.s); lastH = p.heading; lastS = p.s; lastG = g; }
  }
  out.push(s1);
  return out;
}
export function frame(e, s, E = e._ends) {
  const p = along(e.pts, s), y = alongArr(e.pts, e.ys, s);
  const f = { x: p.x, z: p.z, y, h: p.heading, Rx: -Math.sin(p.heading), Rz: Math.cos(p.heading), s, span: e.kinds[Math.max(0, Math.min(e.kinds.length - 1, Math.round(s / 2)))] };
  if (E && (E.sqA || E.sqB)) f.sq = squeezeAt(e, s, E);
  return f;
}
/** Lateral squeeze near a lane add / drop: the extra lane grows from nothing over the taper, everything outside it moves. */
function squeezeAt(e, s, E) {
  const parts = [];
  for (const [sq, t] of [[E.sqA, s], [E.sqB, e.length - s]]) {
    if (!sq || t >= sq.len) continue;
    const x = Math.max(0, t / sq.len), f = x * x * (3 - 2 * x);
    parts.push([sq, f]);
  }
  if (!parts.length) return null;
  return o => {
    for (const [sq, f] of parts) {
      if (sq.r && o > sq.r.b) o = o < sq.r.b + sq.r.W ? sq.r.b + (o - sq.r.b) * f : o - sq.r.W * (1 - f);
      if (sq.l && o < sq.l.b) o = o > sq.l.b - sq.l.W ? sq.l.b - (sq.l.b - o) * f : o + sq.l.W * (1 - f);
    }
    return o;
  };
}
const at = (f, o, dy = 0) => { if (f.sq) o = f.sq(o); return [f.x + f.Rx * o, f.y + dy, f.z + f.Rz * o]; };

/** A ribbon between lateral offsets, with optional extra lateral cuts and a colour per cut. uv: 'world' | 'road'. */
function ribbon(P, frames, offs, { dy = 0, dyOf = null, uv = 'world', us = 12, vs = 12, u0 = 0, cols = null, colOf = null } = {}) {
  const base = P.p.length / 3, m = offs.length;
  for (const f of frames) {
    for (let k = 0; k < m; k++) {
      const o = offs[k], [x, y, z] = at(f, o, dyOf ? dyOf(o, k, f) : dy);
      const u = uv === 'world' ? x / us : (o - u0) / us, v = uv === 'world' ? z / vs : f.s / vs;
      const c = colOf ? colOf(o, k, f) : (cols ? cols[k] : null);
      vtx(P, x, y, z, u, v, c);
    }
  }
  for (let r = 0; r + 1 < frames.length; r++) for (let k = 0; k + 1 < m; k++) {
    const a = base + r * m + k, b = a + 1, c = a + m + 1, d = a + m;
    // winding so the face points up (right-handed, y up): a (left, near) → d (left, far) → c → b
    quadIdx(P, a, b, c, d);
  }
}
/** A vertical wall along the road at offset o, from y+dy0 to y+dy1, facing +side (the R direction × side). */
function wall(P, frames, o, dy0, dy1, side, { us = 2, vs = 1, c = null } = {}) {
  const base = P.p.length / 3;
  for (const f of frames) {
    const [x0, y0, z0] = at(f, o, dy0), [x1, y1, z1] = at(f, o, dy1);
    vtx(P, x0, y0, z0, f.s / us, dy0 / vs, c); vtx(P, x1, y1, z1, f.s / us, dy1 / vs, c);
  }
  for (let r = 0; r + 1 < frames.length; r++) {
    const a = base + r * 2, b = a + 1, cc = a + 3, d = a + 2;
    if (side > 0) quadIdx(P, a, d, cc, b); else quadIdx(P, a, b, cc, d);
  }
}
/** Extrude a closed-ish profile [[o, dy]…] along frames (flat shaded: each segment its own vertices). */
function extrude(P, frames, prof, { us = 1, vs = 4, c = null, flip = false } = {}) {
  let acc = 0;
  for (let k = 0; k + 1 < prof.length; k++) {
    const [o0, y0] = prof[k], [o1, y1] = prof[k + 1], len = Math.hypot(o1 - o0, y1 - y0);
    const base = P.p.length / 3;
    for (const f of frames) {
      const a = at(f, o0, y0), b = at(f, o1, y1);
      vtx(P, ...a, acc / us, f.s / vs, c); vtx(P, ...b, (acc + len) / us, f.s / vs, c);
    }
    for (let r = 0; r + 1 < frames.length; r++) {
      const a = base + r * 2, b = a + 1, cc = a + 3, d = a + 2;
      if (flip) quadIdx(P, a, d, cc, b); else quadIdx(P, a, b, cc, d);
    }
    acc += len;
  }
}

/** A flat quad lying on the road (decals, arrows): centre, heading, size, atlas cell. */
function flatQuad(P, x, y, z, h, len, wid, uv4, c = null) {
  const dx = Math.cos(h), dz = Math.sin(h), rx = -dz, rz = dx;
  const pts = [[-len / 2, -wid / 2], [len / 2, -wid / 2], [len / 2, wid / 2], [-len / 2, wid / 2]];
  const [u0, v0, u1, v1] = uv4;
  const uvs = [[u0, v1], [u0, v0], [u1, v0], [u1, v1]];
  const base = P.p.length / 3;
  pts.forEach(([a, b], k) => vtx(P, x + dx * a + rx * b, y, z + dz * a + rz * b, uvs[k][0], uvs[k][1], c));
  quadIdx(P, base, base + 3, base + 2, base + 1);
}
const cellUV = k => { const cx = k % 4, cy = Math.floor(k / 4); return [cx / 4, 1 - cy / 4, (cx + 1) / 4, 1 - (cy + 1) / 4]; };

// ------------------------------------------------------------------------------------------- per-edge ends
export function endsFor(net, geos) {
  const out = new Map();
  for (const e of net.edges()) out.set(e.id, { tA: 0, tB: 0, pA: 0, pB: 0, nA: 0, nB: 0, jA: false, jB: false });
  for (const g of geos.values()) {
    if (!g) continue;
    const junction = g.type === 'junction' || g.type === 'roundabout' || g.type === 'transition';
    if (g.type === 'taper' && g.legs.length === 2) {
      // the road with a lane more on a side tapers it in over 90 m (an added lane before an exit, a dropped one after an entrance)
      for (const [L, M] of [[g.legs[0], g.legs[1]], [g.legs[1], g.legs[0]]]) {
        const e = net.edge(L.edge), m = net.edge(M.edge), E = out.get(L.edge);
        const mp = M.end !== L.end ? m.sec.lanesPair : m.sec.lanesPair.slice().reverse();
        // (a one-way road has no lanes against it: its pair's first number is not lanes, 2026-12-27 map roads)
        const [nb, nf] = e.sec.lanesPair, sq = { len: 90 };
        const fwd = e.sec.bands.filter(b => b.type === 'lane' && b.dir > 0).sort((a, b) => a.o0 - b.o0);
        const back = e.sec.bands.filter(b => b.type === 'lane' && b.dir < 0).sort((a, b) => b.o1 - a.o1);
        if (nf > mp[1] && mp[1] > 0 && fwd[mp[1] - 1]) sq.r = { b: fwd[mp[1] - 1].o1, W: fwd.slice(mp[1]).reduce((a, b) => a + b.w, 0) };
        if (nb > mp[0] && mp[0] > 0 && back[mp[0] - 1]) sq.l = { b: back[mp[0] - 1].o0, W: back.slice(mp[0]).reduce((a, b) => a + b.w, 0) };
        if (sq.r || sq.l) { if (L.end === 'a') E.sqA = sq; else E.sqB = sq; }
      }
    }
    if (g.type === 'flow') for (const lg of g.legs) { const E = out.get(lg.edge); if (E) { if (lg.end === 'a') E.flowA = true; else E.flowB = true; } }
    for (const lg of g.legs) {
      const E = out.get(lg.edge); if (!E) continue;
      const trim = junction ? lg.trim : 0;
      const paint = junction ? Math.max(trim, (lg.stopAt ?? trim) - 0.3) : 0;
      const nose = junction ? trim + (g.crosswalks.some(c => g.legs[c.leg] === lg) ? CROSSWALK + 1.6 : 1.5) : 0;
      if (lg.end === 'a') Object.assign(E, { tA: trim, pA: paint, nA: nose, jA: junction });
      else Object.assign(E, { tB: trim, pB: paint, nB: nose, jB: junction });
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------- an edge
export function buildEdge(B, net, e, ends = {}) {
  const { tA = 0, tB = 0, pA = tA, pB = tB, nA = tA, nB = tB } = ends;
  const s0 = Math.min(tA, e.length / 2 - 0.1), s1 = Math.max(e.length - tB, e.length / 2 + 0.1);
  if (s1 - s0 < 0.2) return;
  e._ends = ends;
  const sec = e.sec, K = sec.K, rand = rng(hashStr(e.id) + 7);
  const top = e.layer > 0;
  const rows = rowsOf(e, s0, s1);
  const frames = rows.map(s => frame(e, s));
  // spans: runs of frames by kind (surface / bridge / tunnel) — we cut ribbons at kind changes so skirts and decks match
  const noise = s => 0.95 + 0.07 * Math.sin(s / 23 + hashStr(e.id)) * Math.sin(s / 7.7 + 1.3);
  const surfKey = b => {
    if (b.type === 'gutter' || b.type === 'curb') return 'curb';
    if (b.type === 'sidewalk') return 'walk';
    if (b.type === 'verge' || b.type === 'median') return b.surface === 'gravel' ? 'gravel' : 'grass';
    if (b.type === 'apron') return b.surface === 'grass' ? 'grass' : 'gravel';
    if (b.type === 'shoulder') return K.surface === 'dirt' || K.surface === 'gravel' ? K.surface : (top ? 'asphaltTop' : 'asphalt');
    if (b.type === 'barrier') return 'panel';
    if (b.surface === 'concrete' && b.type === 'lane' && K.surface === 'concrete') return 'panel';
    if (b.surface === 'concrete') return 'curb';
    if (b.surface === 'dirt') return 'dirt';
    if (b.surface === 'gravel') return 'gravel';
    return top ? 'asphaltTop' : 'asphalt';
  };
  const medianish = b => b.type === 'median' || b.type === 'barrier' || b.nearMedian;
  const medFrames = (() => {
    const a = Math.max(s0, nA), b = Math.min(s1, e.length - nB);
    return b - a > 1 ? rowsOf(e, a, b).map(s => frame(e, s)) : null;
  })();
  for (const b of sec.bands) {
    const key = surfKey(b);
    const raised = b.raised;
    const dyBand = raised ? RAISED : (b.type === 'apron' ? -0.04 : 0);
    let offs = [b.o0, b.o1], colOf = null;
    if (b.type === 'lane' && (key === 'asphalt' || key === 'asphaltTop' || key === 'dirt' || key === 'gravel')) {
      const c = b.mid;
      offs = [b.o0, c - 1.3, c - 0.9, c - 0.5, c - 0.15, c, c + 0.15, c + 0.5, c + 0.9, c + 1.3, b.o1].filter((o, k, arr) => o >= b.o0 - 1e-6 && o <= b.o1 + 1e-6 && (!k || o > arr[k - 1] + 0.01));
      const dirtRut = key === 'dirt' || key === 'gravel';
      colOf = (o, k, f) => {
        const d = Math.abs(o - c), n = noise(f.s);
        let v = 1;
        if (Math.abs(d - 0.9) < 0.05) v = dirtRut ? 0.72 : 0.83;
        else if (d < 0.05) v = dirtRut ? 1.08 : 0.93;
        v *= n;
        return dirtRut && d < 0.05 ? [v * 0.9, v * 1.02, v * 0.78] : [v, v, v * 0.99];
      };
    } else if (b.type === 'median' && b.surface === 'swale') {
      offs = [b.o0, b.o0 + b.w * 0.3, b.mid, b.o1 - b.w * 0.3, b.o1];
    } else if (b.type === 'parking') {
      colOf = (o, k, f) => { const v = 0.97 * noise(f.s + 40); return [v, v, v]; };
    }
    const fr = medianish(b) && medFrames !== null ? medFrames : frames;
    if (medianish(b) && !medFrames) continue;
    const swaleDy = b.type === 'median' && b.surface === 'swale' ? (o => -0.9 * Math.max(0, 1 - Math.abs(o - b.mid) / (b.w * 0.5)) ** 0.7) : null;
    ribbon(B.get(key), fr, offs, {
      dy: dyBand, dyOf: swaleDy, uv: key === 'panel' ? 'road' : key === 'walk' ? 'road' : key === 'curb' ? 'road' : 'world',
      us: key === 'panel' ? b.w : key === 'walk' ? 1.5 : key === 'curb' ? 1 : key === 'dirt' ? 8 : key === 'grass' || key === 'gravel' ? 6 : 12,
      vs: key === 'panel' ? 20 : key === 'walk' ? 1.5 : key === 'curb' ? 2 : key === 'dirt' ? 8 : key === 'grass' || key === 'gravel' ? 6 : 12,
      u0: b.o0, colOf,
    });
    // median nose: the road fills the gap between the junction and the median's end
    if (medianish(b)) {
      const fill = top ? 'asphaltTop' : (K.surface === 'concrete' ? 'panel' : 'asphalt');
      for (const [a, z] of [[s0, Math.max(s0, nA)], [Math.min(s1, e.length - nB), s1]]) {
        if (z - a > 0.2) ribbon(B.get(fill), rowsOf(e, a, z).map(s => frame(e, s)), [b.o0, b.o1], { us: fill === 'panel' ? b.w : 12, vs: fill === 'panel' ? 20 : 12, uv: fill === 'panel' ? 'road' : 'world', u0: b.o0 });
      }
      if (b.type === 'median' && b.surface !== 'swale') {
        for (const s of [Math.max(s0, nA), Math.min(s1, e.length - nB)]) {
          if (s <= s0 + 0.2 || s >= s1 - 0.2) continue;
          const f = frame(e, s), P = B.get('curb'), side = s < e.length / 2 ? -1 : 1;
          // the nose: a rounded end of the raised median
          const r = (b.w + 0.3) / 2, cx = f.x + f.Rx * b.mid, cz = f.z + f.Rz * b.mid;
          const steps = 10, dx = Math.cos(f.h) * side, dz = Math.sin(f.h) * side;
          const centre = vtx(P, cx - dx * 0.0, f.y + RAISED, cz - dz * 0.0, 0.5, 0.5);
          const ring = [];
          for (let k = 0; k <= steps; k++) {
            const a = -Math.PI / 2 + Math.PI * k / steps;
            const px = cx + (dx * Math.cos(a) - dz * Math.sin(a) * 0) * r * 0 + (dx * Math.cos(a) + f.Rx * Math.sin(a)) * r;
            const pz = cz + (dz * Math.cos(a) + f.Rz * Math.sin(a)) * r;
            ring.push([px, pz]);
          }
          const ids = ring.map(([px, pz]) => vtx(P, px, f.y + RAISED, pz, 0.5, 0.5));
          for (let k = 0; k < steps; k++) triUp(P, centre, ids[k + 1], ids[k]);
          for (let k = 0; k < steps; k++) {
            const [ax, az] = ring[k], [bx, bz] = ring[k + 1];
            dsQuad(P, [[ax, f.y, az, k / 4, 0], [bx, f.y, bz, (k + 1) / 4, 0], [bx, f.y + RAISED, bz, (k + 1) / 4, 0.15], [ax, f.y + RAISED, az, k / 4, 0.15]]);
          }
        }
      }
    }
  }
  // curb faces (vertical, facing the road)
  for (const cb of sec.curbs) {
    const b = sec.bands.find(x => x.type === 'curb' && (Math.abs(x.o0 - cb.o) < 1e-6 || Math.abs(x.o1 - cb.o) < 1e-6));
    const fr = b && b.nearMedian ? medFrames : frames;
    if (!fr) continue;
    wall(B.get('curb'), fr, cb.o, 0, RAISED, cb.side > 0 ? 1 : -1, { us: 2, vs: 1 });
  }
  // outer edges: skirts into the ground on surface stretches; parapets on bridges
  addEdgesAndStructures(B, e, frames, s0, s1);
  // bridges (piers, girders, trusses, arches, towers) and tunnels (tube, lights, fans, portals)
  for (const sp of e.spans) {
    const a = Math.max(s0, sp.s0), b = Math.min(s1, sp.s1);
    if (b - a < 8) continue;
    if (sp.kind === 'bridge' && net.groundAt) buildBridge(B, net, e, { s0: a, s1: b }, bridgePlan(e, { s0: a, s1: b }, net));
    if (sp.kind === 'tunnel') buildTunnel(B, net, e, { s0: a, s1: b }, { portals: [a > s0 + 1 || sp.s0 > 0.5, b < s1 - 1 || sp.s1 < e.length - 0.5] });
  }
  // the jersey barrier on a barrier median
  for (const b of sec.bands.filter(x => x.type === 'barrier')) {
    if (!medFrames) continue;
    extrude(B.get('barrier'), medFrames, jersey(b.mid, 1.0), { us: 1, vs: 4 });
  }
  // markings
  const gore = (ends.flowA || ends.flowB) ? buildGore(B, e, ends) : null;
  buildMarkings(B, e, Math.max(s0, pA), Math.min(s1, e.length - pB), rand, gore);
  // decals: patches, cracks, manholes, drains
  buildDecals(B, e, s0, s1, rand, ends);
}

/** The jersey barrier profile around offset o (a closed loop, base 0.6 m wide, 0.81 m high). */
export function jersey(o, side = 1) {
  return [[o - 0.3, 0], [o - 0.24, 0.08], [o - 0.15, 0.33], [o - 0.08, 0.81], [o + 0.08, 0.81], [o + 0.15, 0.33], [o + 0.24, 0.08], [o + 0.3, 0]];
}

function addEdgesAndStructures(B, e, frames, s0, s1) {
  const sec = e.sec;
  // split the frames into runs by span kind
  const runs = [];
  let prev = null;
  for (const f of frames) {
    const kind = f.span === 'bridge' ? 'bridge' : f.span === 'tunnel' ? 'tunnel' : 'surface';
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) last.frames.push(f);
    else runs.push({ kind, frames: prev ? [prev, f] : [f] });
    prev = f;
  }
  const edgeDy = o => { const b = sec.bands.find(x => o >= x.o0 - 1e-6 && o <= x.o1 + 1e-6); return b && b.raised ? RAISED : (b && b.type === 'apron' ? -0.04 : 0); };
  for (const r of runs) {
    if (r.frames.length < 2) continue;
    const L = sec.left, R = sec.right;
    if (r.kind === 'surface') {
      const kl = sec.bands[0], kr = sec.bands[sec.bands.length - 1];
      const keyL = kl.type === 'sidewalk' ? 'walk' : kl.type === 'apron' ? (kl.surface === 'grass' ? 'grass' : 'gravel') : 'curb';
      const keyR = kr.type === 'sidewalk' ? 'walk' : kr.type === 'apron' ? (kr.surface === 'grass' ? 'grass' : 'gravel') : 'curb';
      // a skirt sloping down and out, so a cut or fill never shows a gap at the road's edge
      extrude(B.get(keyL === 'walk' ? 'grass' : keyL), r.frames, [[L - 2.2, edgeDy(L) - 1.6], [L, edgeDy(L)]], { us: 6, vs: 6 });
      extrude(B.get(keyR === 'walk' ? 'grass' : keyR), r.frames, [[R, edgeDy(R)], [R + 2.2, edgeDy(R) - 1.6]], { us: 6, vs: 6 });
    } else if (r.kind === 'bridge') {
      // deck slab under the road, a parapet on each side
      const D = B.get('deck');
      extrude(D, r.frames, [[R + 0.35, edgeDy(R) + 0.0], [R + 0.35, -1.0], [R - 0.6, -1.25], [L + 0.6, -1.25], [L - 0.35, -1.0], [L - 0.35, edgeDy(L)]], { us: 4, vs: 4 });
      extrude(B.get('barrier'), r.frames, [[L - 0.35, edgeDy(L)], [L - 0.35, edgeDy(L) + 1.05], [L + 0.05, edgeDy(L) + 1.05], [L + 0.12, edgeDy(L) + 0.35], [L + 0.25, edgeDy(L)]], { us: 1, vs: 4 });
      extrude(B.get('barrier'), r.frames, [[R - 0.25, edgeDy(R)], [R - 0.12, edgeDy(R) + 0.35], [R - 0.05, edgeDy(R) + 1.05], [R + 0.35, edgeDy(R) + 1.05], [R + 0.35, edgeDy(R)]], { us: 1, vs: 4 });
    }
  }
}

// ------------------------------------------------------------------------------------------- markings
function lineAt(B, e, sA, sB, o, w, color, { dash = 0, gap = 0, phase = 0, dy = PAINT_LIFT } = {}) {
  if (sB - sA < 0.3) return;
  const P = B.get('paint');
  const emit = (a, b) => {
    if (b - a < 0.15) return;
    const rows = rowsOf(e, a, b, 3).map(s => frame(e, s));
    ribbon(P, rows, [o - w / 2, o + w / 2], { dy: dy, uv: 'road', us: w, vs: 3, u0: o - w / 2, cols: [color, color] });
  };
  if (!dash) { emit(sA, sB); return; }
  const per = dash + gap;
  let s = sA + ((phase - sA) % per + per) % per - per;
  for (; s < sB; s += per) emit(Math.max(sA, s), Math.min(sB, s + dash));
}

export function markingsPlan(e) {
  const sec = e.sec, K = sec.K, style = K.markings, out = [];
  if (style === 'none') return out;
  const bands = sec.bands;
  for (let k = 0; k + 1 < bands.length; k++) {
    const a = bands[k], b = bands[k + 1], o = a.o1;
    const lane = x => x.type === 'lane';
    if (lane(a) && lane(b)) {
      if (a.dir !== b.dir) {
        if (style === 'rural') out.push({ o, kind: 'centre-rural' });
        else out.push({ o, kind: 'double-yellow' });
      } else out.push({ o, kind: 'dash-white' });
    } else if ((lane(a) && b.type === 'turn') || (a.type === 'turn' && lane(b))) {
      const turnSide = a.type === 'turn' ? -1 : 1;   // the turn lane is on the −o side of the line when a is the turn lane
      out.push({ o, kind: 'twltl', turnSide });
    } else if (lane(a) || lane(b)) {
      const L = lane(a) ? a : b, other = lane(a) ? b : a;
      // which side of the lane's driver the line is on: +o side is the right for dir +1
      const rightOfDriver = (lane(a) ? 1 : -1) * (L.dir >= 0 ? 1 : -1) > 0;
      if (other.type === 'shoulder' || other.type === 'barrier' || other.type === 'median' || (other.type === 'apron' && style !== 'urban') || (other.type === 'gutter' && style === 'highway'))
        out.push({ o, kind: rightOfDriver ? 'edge-white' : 'edge-yellow' });
      else if (other.type === 'parking') out.push({ o, kind: 'parking', side: lane(a) ? 1 : -1 });
      else if ((other.type === 'curb' || other.type === 'gutter') && style === 'highway') out.push({ o, kind: rightOfDriver ? 'edge-white' : 'edge-yellow' });
    }
    if (K.rumble && b.type === 'shoulder' && lane(a)) out.push({ o: o + 0.45, kind: 'rumble' });
    if (K.rumble && a.type === 'shoulder' && lane(b)) out.push({ o: o - 0.45, kind: 'rumble' });
  }
  return out;
}

/**
 * Where a ramp leaves or joins at a flow node: the gore — a wide white line along the ramp's inner lane edge until the
 * two roads are 7.5 m apart, and chevrons in the widening wedge between it and the main road's edge line.
 * → { a: length of the gore at the start, b: at the end } (the ramp's own left edge line starts past it).
 */
function buildGore(B, e, ends) {
  const lanes = e.sec.bands.filter(b => b.type === 'lane');
  if (!lanes.length) return null;
  const oL = Math.min(...lanes.map(b => b.o0));
  const out = { a: 0, b: 0 };
  for (const [flow, atStart] of [[ends.flowA, true], [ends.flowB, false]]) {
    if (!flow) continue;
    const s0 = atStart ? 0 : e.length, f0 = frame(e, s0);
    const P0 = at(f0, oL), dir = { x: Math.cos(f0.h), z: Math.sin(f0.h) };
    const gapAt = s => { const q = at(frame(e, s), oL); return Math.abs(dir.x * (q[2] - P0[2]) - dir.z * (q[0] - P0[0])); };
    let L = 0;
    for (let t = 2; t < Math.min(240, e.length * 0.6); t += 2) { L = t; if (gapAt(atStart ? t : e.length - t) >= 7.5) break; }
    if (atStart) out.a = L; else out.b = L;
    const sA = atStart ? 0 : e.length - L, sB = atStart ? L : e.length;
    lineAt(B, e, sA, sB, oL + 0.1, 0.2, WHITE);
    // chevrons: stripes across the wedge, every 6 m where it is wider than a metre
    const P = B.get('paint');
    for (let t = 6; t < L; t += 6) {
      const s = atStart ? t : e.length - t, gap = gapAt(s);
      if (gap < 1.2) continue;
      const f = frame(e, s), a1 = at(f, oL - 0.15, PAINT_LIFT), a2 = at(f, oL - gap + 0.3, PAINT_LIFT);
      const back = atStart ? -1 : 1, dx = Math.cos(f.h) * back * Math.min(2.5, gap * 0.6), dz = Math.sin(f.h) * back * Math.min(2.5, gap * 0.6);
      const w = 0.45, nx = Math.cos(f.h) * w / 2, nz = Math.sin(f.h) * w / 2;
      const q = [[a1[0] - nx, a1[1], a1[2] - nz], [a1[0] + nx, a1[1], a1[2] + nz], [a2[0] + dx + nx, a2[1], a2[2] + dz + nz], [a2[0] + dx - nx, a2[1], a2[2] + dz - nz]];
      const base = P.p.length / 3;
      q.forEach(v => vtx(P, v[0], v[1], v[2], 0.5, 0.5, WHITE));
      quadUp(P, base, base + 1, base + 2, base + 3);
    }
  }
  return out;
}

function buildMarkings(B, e, sA, sB, rand, gore = null) {
  if (sB - sA < 1) return;
  const W = WHITE, Y = YELLOW;
  const phase = hashStr(e.id) % 12;
  for (const m of markingsPlan(e)) {
    switch (m.kind) {
      case 'double-yellow': lineAt(B, e, sA, sB, m.o - 0.1, 0.11, Y); lineAt(B, e, sA, sB, m.o + 0.1, 0.11, Y); break;
      case 'centre-rural': {
        // passing allowed on straights (one line dashed), double solid on curves
        let s = sA;
        while (s < sB) {
          const f = along(e.pts, s), curvy = Math.abs(f.k || 0) > 1 / 700;
          let t = s; while (t < sB && (Math.abs(along(e.pts, t).k || 0) > 1 / 700) === curvy) t += 4;
          t = Math.min(sB, t);
          lineAt(B, e, s, t, m.o + 0.1, 0.11, Y);
          if (curvy) lineAt(B, e, s, t, m.o - 0.1, 0.11, Y); else lineAt(B, e, s, t, m.o - 0.1, 0.11, Y, { dash: DASH, gap: GAP, phase });
          s = t;
        }
        break;
      }
      case 'dash-white': lineAt(B, e, sA, sB, m.o, e.sec.K.markings === 'highway' ? 0.15 : 0.11, W, { dash: DASH, gap: GAP, phase }); break;
      case 'twltl': {
        const solidO = m.o + 0.1 * m.turnSide * -1, dashO = m.o + 0.1 * m.turnSide;
        lineAt(B, e, sA, sB, solidO, 0.11, Y); lineAt(B, e, sA, sB, dashO, 0.11, Y, { dash: DASH, gap: GAP, phase });
        break;
      }
      case 'edge-white': lineAt(B, e, sA, sB, m.o, 0.15, W); break;
      case 'edge-yellow': lineAt(B, e, sA + (gore && m.o < 0 ? gore.a : 0), sB - (gore && m.o < 0 ? gore.b : 0), m.o, 0.12, Y); break;
      case 'parking': {
        lineAt(B, e, sA, sB, m.o, 0.1, W);
        // stall ticks every 6.7 m (22 ft) into the parking lane
        for (let s = sA + 6; s < sB - 3; s += 6.7) {
          const f = frame(e, s), P = B.get('paint'), w = 0.1, L = 0.75 * m.side * -1;
          const a = at(f, m.o, PAINT_LIFT), b = at(f, m.o + L * -1 * -1, PAINT_LIFT);
          const dx = Math.cos(f.h) * w / 2, dz = Math.sin(f.h) * w / 2;
          const base = P.p.length / 3;
          vtx(P, a[0] - dx, a[1], a[2] - dz, 0, 0, W); vtx(P, a[0] + dx, a[1], a[2] + dz, 1, 0, W);
          vtx(P, b[0] + dx, b[1], b[2] + dz, 1, 0.25, W); vtx(P, b[0] - dx, b[1], b[2] - dz, 0, 0.25, W);
          quadUp(P, base, base + 1, base + 2, base + 3);
        }
        break;
      }
      case 'rumble': {
        const rows = rowsOf(e, sA, sB, 4).map(s => frame(e, s));
        ribbon(B.get('rumble'), rows, [m.o - 0.2, m.o + 0.2], { dy: 0.004, uv: 'road', us: 0.4, vs: 0.6, u0: m.o - 0.2 });
        break;
      }
    }
  }
}

// ------------------------------------------------------------------------------------------- decals
function buildDecals(B, e, s0, s1, rand, ends) {
  const sec = e.sec, K = sec.K;
  const P = B.get('decal');
  const lanes = sec.lanes;
  if (!lanes.length || K.surface === 'dirt' || K.surface === 'gravel') return;
  const L = s1 - s0;
  const onBridge = s => frame(e, s).span === 'tunnel';
  // patches and crack seal along the lanes (seeded per road)
  const nPatch = Math.round(L / 45 * (K.surface === 'concrete' ? 0.4 : 1));
  for (let k = 0; k < nPatch; k++) {
    const s = s0 + 6 + rand() * Math.max(1, L - 12), lane = lanes[Math.floor(rand() * lanes.length)];
    const f = frame(e, s);
    if (onBridge(s)) continue;
    const pick = rand();
    const [x, y, z] = at(f, lane.o + (rand() - 0.5) * 1.2, DECAL_LIFT);
    if (pick < 0.3) flatQuad(P, x, y, z, f.h + (rand() - 0.5) * 0.1, 1.6 + rand() * 2.4, 1.2 + rand() * 1.4, cellUV(DECAL.patch));
    else if (pick < 0.45) flatQuad(P, x, y, z, f.h + Math.PI / 2, lane.w * 0.95, 1.2, cellUV(DECAL.cut));
    else if (pick < 0.6) flatQuad(P, x, y, z, rand() * 6, 1.2 + rand(), 1.2 + rand(), cellUV(DECAL.roundPatch));
    else if (pick < 0.8) flatQuad(P, x, y, z, rand() * 6, 2.5 + rand() * 2, 2.5 + rand() * 2, cellUV(DECAL.crackWeb));
    else flatQuad(P, x, y, z, f.h, 5 + rand() * 4, 1.2, cellUV(DECAL.crackLine));
  }
  // a crack seal along a lane joint now and then
  if (lanes.length > 1) for (let s = s0 + 10; s < s1 - 10; s += 30 + rand() * 50) {
    const f = frame(e, s), o = lanes[0].o + lanes[0].w / 2 * (rand() < 0.5 ? 1 : -1);
    const [x, y, z] = at(f, o, DECAL_LIFT);
    flatQuad(P, x, y, z, f.h, 8, 0.9, cellUV(DECAL.crackLine));
  }
  if (sec.sidewalk) {
    // manholes in the middle of a lane, storm drains at the curb
    for (let s = s0 + 20 + rand() * 20; s < s1 - 10; s += 60 + rand() * 30) {
      const lane = lanes[Math.floor(rand() * lanes.length)], f = frame(e, s);
      const [x, y, z] = at(f, lane.o + (rand() - 0.5) * 0.6, DECAL_LIFT);
      flatQuad(P, x, y, z, rand() * 6, 0.9, 0.9, cellUV(rand() < 0.75 ? DECAL.manhole : DECAL.valve));
    }
    for (const cb of sec.curbs) {
      const b = sec.bands.find(x => x.type === 'curb' && (Math.abs(x.o0 - cb.o) < 1e-6 || Math.abs(x.o1 - cb.o) < 1e-6));
      if (b?.nearMedian) continue;
      for (let s = s0 + 4 + rand() * 6; s < s1 - 4; s += 45 + rand() * 20) {
        const f = frame(e, s), [x, y, z] = at(f, cb.o + cb.side * 0.42, DECAL_LIFT + 0.002);
        flatQuad(P, x, y, z, f.h, 1.1, 0.7, cellUV(DECAL.drain));
      }
      // a drain just before each junction end
      for (const [t, j] of [[s0 + 2.5, ends.jA], [s1 - 2.5, ends.jB]]) if (j && s1 - s0 > 10) { const f = frame(e, t), [x, y, z] = at(f, cb.o + cb.side * 0.42, DECAL_LIFT + 0.002); flatQuad(P, x, y, z, f.h, 1.1, 0.7, cellUV(DECAL.drain)); }
    }
    // oil stains where cars wait
    for (const [t, j, d] of [[s0 + 8, ends.jA, -1], [s1 - 8, ends.jB, 1]]) {
      if (!j || s1 - s0 < 24) continue;
      for (const l of lanes) if (l.dir === d || (d < 0 ? l.dir < 0 : l.dir > 0)) {
        const f = frame(e, t + (rand() - 0.5) * 4), [x, y, z] = at(f, l.o, DECAL_LIFT);
        flatQuad(P, x, y, z, f.h, 4.5, 1.6, cellUV(DECAL.oil));
      }
    }
  }
}

// ------------------------------------------------------------------------------------------- junctions
export function buildJunction(B, net, g) {
  if (!g || !g.outline.length) { if (g && g.legs.length === 1) buildEndCap(B, net, g); return; }
  const c = g.centre;
  const anyTop = g.legs.some(l => net.edge(l.edge).layer > 0);
  const P = B.get(anyTop ? 'asphaltTop' : (g.legs.every(l => l.K.surface === 'concrete') ? 'asphalt' : g.legs.every(l => l.K.surface === 'dirt') ? 'dirt' : g.legs.every(l => l.K.surface === 'gravel' || l.K.surface === 'dirt') ? 'gravel' : 'asphalt'));
  const us = P === B.get('dirt') ? 8 : P === B.get('gravel') ? 6 : 12;
  const ci = vtx(P, c.x, c.y, c.z, c.x / us, c.z / us, [0.93, 0.93, 0.93]);
  const ids = g.outline.map(p => vtx(P, p.x, p.y, p.z, p.x / us, p.z / us));
  for (let k = 0; k < ids.length; k++) triUp(P, ci, ids[(k + 1) % ids.length], ids[k]);
  // curbs around the corners: face + top; sidewalks behind them
  for (const run of g.curbs) curbAlong(B, run);
  for (const w of g.walks) walkAlong(B, w);
  // rural corners: a gravel apron outside the edge
  for (const cr of g.corners) if (!cr.urban && cr.arc && cr.arc.length > 2) apronAlong(B, cr.arc);
  // crosswalks (continental bars), stop bars, arrows
  const Pp = B.get('paint');
  for (const cw of g.crosswalks) {
    const lg = g.legs[cw.leg];
    const width = lg.wL + lg.wR - 0.6;
    const n = Math.max(2, Math.floor(width / 1.2));
    for (let k = 0; k < n; k++) {
      const o = -lg.wL + 0.3 + (k + 0.5) * width / n;
      const p = legPoint(net, lg, cw.t0 + CROSSWALK / 2, o);
      flatQuad(Pp, p.x, p.y + PAINT_LIFT, p.z, lg.h, CROSSWALK, 0.6, [0, 0, 1, 1], WHITE);
    }
  }
  for (const sb of g.stopBars) {
    const mx = (sb.a.x + sb.b.x) / 2, mz = (sb.a.z + sb.b.z) / 2, my = (sb.a.y + sb.b.y) / 2;
    const len = Math.hypot(sb.b.x - sb.a.x, sb.b.z - sb.a.z);
    flatQuad(Pp, mx, my + PAINT_LIFT, mz, Math.atan2(sb.b.z - sb.a.z, sb.b.x - sb.a.x), len, 0.6, [0, 0, 1, 1], WHITE);
  }
  for (const a of g.arrows) arrowShape(Pp, a);
  // roundabout: the central island (raised, grass, a truck apron of concrete), splitter islands
  if (g.island) island(B, g);
  for (const sp of g.splitters) splitter(B, sp);
  if (net.groundAt) buildJunctionDeck(B, g, net.groundAt);
}
function buildEndCap(B, net, g) { /* a road end: nothing extra (the road simply stops) */ }

function curbAlong(B, run) {
  if (run.length < 2) return;
  const P = B.get('curb');
  let acc = 0;
  for (let k = 0; k + 1 < run.length; k++) {
    const a = run[k], b = run[k + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.01) continue;
    const nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len;           // outward (to the block side): left of travel a→b?
    // face
    dsQuad(P, [[a.x, a.y, a.z, acc / 2, 0], [b.x, b.y, b.z, (acc + len) / 2, 0], [b.x, b.y + RAISED, b.z, (acc + len) / 2, 0.15], [a.x, a.y + RAISED, a.z, acc / 2, 0.15]]);
    // top (0.15 m wide)
    const j0 = vtx(P, a.x, a.y + RAISED, a.z, acc / 2, 0), j1 = vtx(P, b.x, b.y + RAISED, b.z, (acc + len) / 2, 0);
    const j2 = vtx(P, b.x - nx * 0.15, b.y + RAISED, b.z - nz * 0.15, (acc + len) / 2, 0.15), j3 = vtx(P, a.x - nx * 0.15, a.y + RAISED, a.z - nz * 0.15, acc / 2, 0.15);
    quadUp(P, j0, j1, j2, j3);
    acc += len;
  }
}
function walkAlong(B, w) {
  const P = B.get('walk'), inner = w.inner, outer = w.outer;
  const base = P.p.length / 3;
  for (let k = 0; k < inner.length; k++) {
    const a = inner[k], b = outer[k];
    vtx(P, a.x, a.y + RAISED, a.z, a.x / 1.5, a.z / 1.5);
    vtx(P, b.x, b.y + RAISED, b.z, b.x / 1.5, b.z / 1.5);
  }
  for (let k = 0; k + 1 < inner.length; k++) {
    const a = base + k * 2;
    quadUp(P, a, a + 1, a + 3, a + 2);
  }
  // the back edge: a skirt down into the ground
  const G = B.get('grass');
  for (let k = 0; k + 1 < outer.length; k++) { const p = outer[k], q = outer[k + 1]; dsQuad(G, [[p.x, p.y - 1.2, p.z, p.x / 6, 0], [q.x, q.y - 1.2, q.z, q.x / 6, 0], [q.x, q.y + RAISED, q.z, q.x / 6, 0.22], [p.x, p.y + RAISED, p.z, p.x / 6, 0.22]]); }
}
function apronAlong(B, arc) {
  const G = B.get('gravel'), base = G.p.length / 3;
  for (let k = 0; k < arc.length; k++) {
    const p = arc[k], q = arc[Math.min(arc.length - 1, k + 1)], o = arc[Math.max(0, k - 1)];
    const tx = q.x - o.x, tz = q.z - o.z, L = Math.hypot(tx, tz) || 1;
    const nx = tz / L, nz = -tx / L;
    vtx(G, p.x, p.y - 0.03, p.z, p.x / 6, p.z / 6);
    vtx(G, p.x - nx * 1.4, p.y - 0.25, p.z - nz * 1.4, (p.x - nx) / 6, (p.z - nz) / 6);
  }
  for (let k = 0; k + 1 < arc.length; k++) { const a = base + k * 2; quadUp(G, a, a + 1, a + 3, a + 2); }
}
function island(B, g) {
  const { r, apron, y } = g.island, c = g.centre, n = 40;
  const ring = (rad, dy) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; return [c.x + Math.cos(a) * rad, y + dy, c.z + Math.sin(a) * rad]; });
  const outer = ring(r + apron, 0.08), mid = ring(r, 0.08), top = ring(r - 0.25, 0.3), grass = ring(r - 0.25, 0.3);
  // truck apron (concrete, mountable) and the island's curb
  const Cc = B.get('curb'), Gg = B.get('grass');
  const band = (P, A, Bv, us) => { const base = P.p.length / 3; for (let k = 0; k < n; k++) { vtx(P, ...A[k], A[k][0] / us, A[k][2] / us); vtx(P, ...Bv[k], Bv[k][0] / us, Bv[k][2] / us); } for (let k = 0; k < n; k++) { const a = base + k * 2, b = base + ((k + 1) % n) * 2; quadUp(P, a, b, b + 1, a + 1); } };
  band(Cc, ring(r + apron, 0.0), outer, 2);
  band(Cc, outer, mid, 2);
  band(Cc, mid, top, 1);
  const base = Gg.p.length / 3, ci = vtx(Gg, c.x, y + 0.45, c.z, c.x / 6, c.z / 6);
  for (const p of grass) vtx(Gg, ...p, p[0] / 6, p[2] / 6);
  for (let k = 0; k < n; k++) triUp(Gg, ci, base + 1 + k, base + 1 + ((k + 1) % n));
}
function splitter(B, pts) {
  const P = B.get('curb'), G = B.get('grass');
  const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cz = pts.reduce((a, p) => a + p.z, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  const ci = vtx(G, cx, cy + RAISED, cz, cx / 6, cz / 6), base = G.p.length / 3;
  for (const p of pts) vtx(G, p.x, p.y + RAISED, p.z, p.x / 6, p.z / 6);
  for (let k = 0; k < pts.length; k++) triUp(G, ci, base + k, base + (k + 1) % pts.length);
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k], b = pts[(k + 1) % pts.length];
    dsQuad(P, [[a.x, a.y, a.z, k / 2, 0], [b.x, b.y, b.z, (k + 1) / 2, 0], [b.x, b.y + RAISED, b.z, (k + 1) / 2, 0.15], [a.x, a.y + RAISED, a.z, k / 2, 0.15]]);
  }
}

/** Turn arrows (US shapes, 7.3 m long), painted flat: built from rectangles and triangles in local coords. */
const ARROWS = {
  straight: [['r', 0, -3.4, 0.3, 4.6], ['t', [-0.75, 1.2], [0.75, 1.2], [0, 3.6]]],
  left: [['r', 0.45, -3.4, 0.3, 4.0], ['r', -0.2, 0.45, 1.6, 0.3], ['t', [-0.8, -0.35], [-0.8, 1.25], [-2.3, 0.45]]],
  right: [['r', -0.45, -3.4, 0.3, 4.0], ['r', 0.2, 0.45, 1.6, 0.3], ['t', [0.8, -0.35], [0.8, 1.25], [2.3, 0.45]]],
};
ARROWS['left-straight'] = [...ARROWS.straight, ['r', -0.45, -0.6, 0.9, 0.3], ['t', [-0.9, -1.4], [-0.9, 0.2], [-2.2, -0.6]]];
ARROWS['straight-right'] = [...ARROWS.straight, ['r', 0.45, -0.6, 0.9, 0.3], ['t', [0.9, -1.4], [0.9, 0.2], [2.2, -0.6]]];
ARROWS.all = [...ARROWS['left-straight'], ['r', 0.45, -0.6, 0.9, 0.3], ['t', [0.9, -1.4], [0.9, 0.2], [2.2, -0.6]]];
function arrowShape(P, a) {
  const parts = ARROWS[a.kind] || ARROWS.straight;
  // local: x = to the driver's right, y = forward (the arrow points along heading a.h)
  const fx = Math.cos(a.h), fz = Math.sin(a.h), rx = -fz, rz = fx;
  const put = (lx, ly) => vtx(P, a.x + rx * lx + fx * ly, a.y + PAINT_LIFT, a.z + rz * lx + fz * ly, 0.5 + lx / 3, ly / 3, WHITE);
  for (const p of parts) {
    if (p[0] === 'r') {
      const [, cx, y0, w, len] = p;
      const i0 = put(cx - w / 2, y0), i1 = put(cx + w / 2, y0), i2 = put(cx + w / 2, y0 + len), i3 = put(cx - w / 2, y0 + len);
      quadIdx(P, i0, i1, i2, i3);
    } else {
      const [, A, Bp, C] = p;
      const i0 = put(...A), i1 = put(...Bp), i2 = put(...C);
      triUp(P, i0, i1, i2);
    }
  }
}

export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 100000; }
export { vtx, tri, quadIdx, ribbon, wall, extrude, flatQuad, cellUV, at };
