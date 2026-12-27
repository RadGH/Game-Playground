// Road Kit — ramps and interchanges. Pure. Everything is laid through the same network calls a player's drag uses, so
// an interchange is ordinary roads afterwards: editable, removable, saved in the same JSON.
//
//   attachRamp(net, { near: {x, z}, side, mode: 'exit' | 'entrance', aux = 220, road = filter })
//     Splits the road at the point nearest `near` with a flow node, adds an auxiliary lane on the carriageway `side`
//     (+1 = the lanes going along the edge, −1 = the other way) for `aux` metres before an exit / after an entrance (its
//     far end tapers over 90 m), and returns { node, pose: { x, z, heading, off } }: where a ramp leaves (or joins) —
//     the auxiliary lane's centre, heading the way traffic goes.
//   buildInterchange(net, { type, at: {x, z}, size? }) → { ok, why?, type, ramps: [edge ids], nodes: [ids] }
//     diamond · spui · parclo · cloverleaf (collector-distributor roads) · trumpet · stack
//     diamond / spui / parclo / cloverleaf: a road crossing the freeway near `at`; trumpet: a road ending near it;
//     stack: two freeways crossing. Every ramp passes over or under whatever it crosses (no level crossings).
//
// Local frame at the crossing X: u = the freeway's direction, v = to its right. Traffic keeps right: the +u
// carriageway is on the +v side. Right turns increase the heading.
import { planRoad, wrapPi, pieceLength, piecePoint, splitPieces } from './curve.js';
import { planTrack, arcFrom, mod2pi } from '../../transitkit/js/track.js';

export const INTERCHANGES = ['diamond', 'spui', 'parclo', 'cloverleaf', 'trumpet', 'stack'];
export const INTERCHANGE_LABEL = { diamond: 'Diamond', spui: 'Single-point (SPUI)', parclo: 'Partial cloverleaf', cloverleaf: 'Full cloverleaf', trumpet: 'Trumpet', stack: 'Four-level stack' };

const pairOf = e => Array.isArray(e.lanes) ? e.lanes.slice() : [e.sec.lanesPair[0], e.sec.lanesPair[1]];

/** A flow node on a road + an auxiliary lane for a ramp. */
export function attachRamp(net, { near, side = 1, mode = 'exit', aux = 220, road = null }) {
  const hit = net.nearest(near.x, near.z, 80, road || (e => e.kind !== 'ramp'));
  if (!hit) return { ok: false, why: 'no road there' };
  const e = net.edge(hit.edge);
  const oneway = e.sec.oneway;
  const travel = oneway ? 1 : side;
  const s = Math.max(4, Math.min(e.length - 4, hit.s));
  const F = net.split(e.id, s);
  if (!F) return { ok: false, why: 'too near a road end' };
  net.setNode(F, { type: 'flow' });
  const legs = net.legs(F);
  const inE = net.edge(legs.find(l => l.end === 'b').edge), outE = net.edge(legs.find(l => l.end === 'a').edge);
  const upstream = travel > 0 ? inE : outE, downstream = travel > 0 ? outE : inE;
  const auxEdge = mode === 'exit' ? upstream : downstream;
  const L = Math.min(aux, auxEdge.length - 8);
  let auxId = auxEdge.id;
  if (L > 30 && L < auxEdge.length - 8) {
    const T = net.split(auxEdge.id, auxEdge === inE ? auxEdge.length - L : L);
    if (T) auxId = net.legs(F).find(l => (auxEdge === inE ? l.end === 'b' : l.end === 'a')).edge;
  }
  const pair = pairOf(net.edge(auxId));
  if (oneway || travel > 0) pair[1] += 1; else pair[0] += 1;
  net.setEdge(auxId, { lanes: pair });
  const fresh = net.edge(auxId);
  const lanes = fresh.sec.bands.filter(b => b.type === 'lane' && (oneway || b.dir === travel));
  const auxLane = travel > 0 ? lanes.reduce((a, b) => b.o0 > a.o0 ? b : a) : lanes.reduce((a, b) => b.o0 < a.o0 ? b : a);
  const n = net.rawNode(F);
  const at = net.pointAt(fresh, fresh.a === F ? 0 : fresh.length);
  const heading = travel > 0 ? at.heading : wrapPi(at.heading + Math.PI);
  const off = travel > 0 ? auxLane.mid : -auxLane.mid;          // to the right of the travel direction
  return { ok: true, node: F, aux: auxId, pose: { x: n.x - Math.sin(heading) * off, z: n.z + Math.cos(heading) * off, heading, off, y: n.y } };
}

const endOf = r => r.node ? { node: r.node, x: r.pose.x, z: r.pose.z, heading: r.pose.heading, off: r.pose.off } : r;
const poseOf = r => r.node ? r.pose : r;

/** One ramp between two attachments / points; crossings are passed over or under. */
function layRamp(net, from, to, { via = null, lanes = 1, name = 'Ramp', radius = null, pieces = null, made, cross = 'separate' }) {
  if (from.ok === false || to.ok === false) { made.failed.push(name + ': ' + (from.why || to.why)); return { ok: false }; }
  const r = net.addRoad({ from: endOf(from), to: endOf(to), via, kind: 'ramp', lanes, name, cross, layer: 1, radius, pieces });
  if (r.ok) { made.ramps.push(...r.edges); made.nodes.push(...r.nodes); } else { made.failed.push(name + ': ' + r.why); (made.debug ||= []).push({ name, ...r }); }
  return r;
}

/**
 * A loop ramp: a right-hand turn of `sweep` (from the start heading to the end heading, usually 270° or 180°) on a
 * circle of radius R placed so its end runs straight into the end pose after `runIn` metres; the start joins the circle
 * with a smooth S. Laid as two roads (split at the far side of the circle) so the loop can pass over or under its own tail.
 */
function loopRamp(net, from, to, { R = 55, runIn = 60, made, name = 'Loop ramp', split = true }) {
  if (from.ok === false || to.ok === false) { made.failed.push(name + ': ' + (from.why || to.why)); return; }
  const S = poseOf(from), E = poseOf(to);
  const he = E.heading, hs = S.heading;
  let sweep = mod2pi(he - hs); if (sweep < 0.3) sweep += Math.PI * 2;
  const T2 = { x: E.x - Math.cos(he) * runIn, z: E.z - Math.sin(he) * runIn };
  const C = { x: T2.x - Math.sin(he) * R, z: T2.z + Math.cos(he) * R };
  const T1 = { x: C.x + Math.sin(hs) * R, z: C.z - Math.cos(hs) * R };
  const p1 = planTrack({ from: { x: S.x, z: S.z, heading: hs }, to: { x: T1.x, z: T1.z, heading: hs }, radius: 60 });
  const arc = arcFrom(T1.x, T1.z, hs, R, 1, sweep);
  const tail = { type: 'line', x0: arc.x, z0: arc.z, x1: E.x, z1: E.z };
  const pieces = [...(Math.hypot(T1.x - S.x, T1.z - S.z) > 0.5 ? p1.pieces : []), arc.piece, tail];
  if (!split) return layRamp(net, from, to, { pieces, name, made });
  // split at the circle's far side
  const before = pieces.slice(0, -2).reduce((a, q) => a + pieceLength(q), 0);
  // split on the far side of the circle, where no other road passes (a split point must not sit on a crossing)
  let a, b, m;
  for (const f of [0.55, 0.45, 0.65, 0.38, 0.72, 0.3, 0.8]) {
    [a, b] = splitPieces(pieces, before + R * sweep * f);
    m = piecePoint(b[0], 0);
    if (!net.nearest(m.x, m.z, 30)) break;
  }
  const r1 = layRamp(net, from, { x: m.x, z: m.z, heading: m.heading, free: true }, { pieces: a, name, made });
  if (!r1.ok) return;
  return layRamp(net, { x: m.x, z: m.z }, to, { pieces: b, name, made });
}

/** The local frame of a crossing. */
function frameAt(net, at, isFw) {
  const fw = net.nearest(at.x, at.z, 200, isFw);
  if (!fw) return null;
  const fe = net.edge(fw.edge);
  const u = { x: Math.cos(fw.heading), z: Math.sin(fw.heading) }, v = { x: -u.z, z: u.x };
  const X = { x: fw.x, z: fw.z, y: fw.y };
  const P = (a, b) => ({ x: X.x + u.x * a + v.x * b, z: X.z + u.z * a + v.z * b });
  const H = (du, dv) => Math.atan2(u.z * du + v.z * dv, u.x * du + v.x * dv);
  const ab = p => ({ a: (p.x - X.x) * u.x + (p.z - X.z) * u.z, b: (p.x - X.x) * v.x + (p.z - X.z) * v.z });
  return { fe, X, u, v, P, H, ab, W: fe.sec.right, hf: fw.heading, name: fe.name };
}

export function buildInterchange(net, { type = 'diamond', at, size = 1 } = {}) {
  const made = { ramps: [], nodes: [], failed: [] };
  const isFw = e => e.kind === 'freeway' || e.kind === 'expressway';
  const fr = frameAt(net, at, isFw);
  if (!fr) return { ok: false, why: 'put an interchange on a freeway', type, ...made };
  const { P, H, W, u, v, ab } = fr;
  const fwName = fr.name;
  const onF = e => isFw(e) && (!fwName || e.name === fwName);
  const atF = (a, travel, mode, aux = 230) => attachRamp(net, { near: P(a, travel * W * 0.7), side: travel, mode, aux, road: onF });
  const fail = why => ({ ok: false, why, type, ...made });
  // the crossing road: the nearest non-freeway road passing within 40 m of X
  const crossing = net.edges().filter(e => !isFw(e) && e.kind !== 'ramp').map(e => {
    let best = null;
    for (const p of e.pts) { const d = Math.hypot(p.x - fr.X.x, p.z - fr.X.z); if (!best || d < best.d) best = { d }; }
    return { e, d: best.d };
  }).filter(c => c.d < 40).sort((a, b) => a.d - b.d)[0];
  const S = size, L1 = 340 * S;
  // which way the crossing road's edges run: +1 when along +v
  const cdirOf = e => Math.sign(Math.cos(e.pts[Math.floor(e.pts.length / 2)].heading - Math.atan2(v.z, v.x))) || 1;
  const onC = (b, travelV, mode, aux = 150) => {
    const ce = crossing.e, sideEdge = travelV * cdirOf(ce);
    return attachRamp(net, { near: P(0, b), side: sideEdge, mode, aux, road: e => e.name === ce.name && !isFw(e) && e.kind !== 'ramp' });
  };
  const term = b => { const p = P(0, b), n = net.nearest(p.x, p.z, 60, e => e.name === crossing.e.name && e.kind !== 'ramp'); return { ...(n ? { x: n.x, z: n.z } : p), onto: crossing.e.name }; };
  const auxB = W - 1.9;                       // the auxiliary lane's centre, sideways from the freeway's middle

  if (type === 'diamond' || type === 'spui' || type === 'parclo') {
    if (!crossing) return fail('a ' + INTERCHANGE_LABEL[type].toLowerCase() + ' needs a road crossing the freeway here');
    const cw = crossing.e.sec.half;
    if (type === 'spui') {
      // all four ramps meet ONE signalled junction over the freeway
      // the ramps run out beside the freeway, then sweep in diagonally to meet at the crossing (on its wide deck)
      const o = W + 46, k = 150 * S;
      for (const s of [1, -1]) {
        layRamp(net, atF(-s * L1, s, 'exit'), { ...term(0), heading: H(s, -s), split: true }, { made, name: 'Exit ramp', via: [{ ...P(-s * k, s * o), heading: H(s, 0) }] });
        layRamp(net, { ...term(0), heading: H(s, s) }, atF(s * L1, s, 'entrance'), { made, name: 'Entrance ramp', via: [{ ...P(s * k, s * o), heading: H(s, 0) }] });
      }
    } else if (type === 'diamond') {
      const D = W + 70 * S;
      layRamp(net, atF(-L1, 1, 'exit'), { ...term(D), heading: H(1, 0) }, { made, name: 'Exit ramp' });
      layRamp(net, { ...term(D), heading: H(1, 0) }, atF(L1, 1, 'entrance'), { made, name: 'Entrance ramp' });
      layRamp(net, atF(L1, -1, 'exit'), { ...term(-D), heading: H(-1, 0) }, { made, name: 'Exit ramp' });
      layRamp(net, { ...term(-D), heading: H(-1, 0) }, atF(-L1, -1, 'entrance'), { made, name: 'Entrance ramp' });
    } else {
      // parclo: exits end at signalled terminals; the entrances are 180° loops from terminals nearer the freeway, so
      // nobody turns left across traffic to get on
      const R = 52 * S, Dl = auxB + 2 * R, Dx = Dl + 55 * S;
      for (const s of [1, -1]) {
        layRamp(net, atF(-s * L1, s, 'exit'), { ...term(s * Dx), heading: H(s, 0) }, { made, name: 'Exit ramp' });
        const en = atF(s * 130, s, 'entrance', 180);
        loopRamp(net, { ...term(s * Dl), heading: H(-s, 0) }, en, { R, runIn: 130 + cw + 28, made, split: false });
      }
    }
  } else if (type === 'cloverleaf') {
    if (!crossing) return fail('a cloverleaf needs a road crossing the freeway here');
    const cw = crossing.e.sec.half, R = 80 * S, bcd = W + 34;
    // collector-distributor roads alongside each carriageway (two lanes), carrying every ramp off the freeway itself
    for (const s of [1, -1]) {
      const ex = atF(-s * 640 * S, s, 'exit', 200), en = atF(s * 640 * S, s, 'entrance', 200);
      layRamp(net, ex, en, { made, name: 'Collector road', lanes: 2, via: P(0, s * bcd) });
    }
    const onCD = (s, a, mode) => attachRamp(net, { near: P(a, s * bcd), side: 1, mode, aux: 110, road: e => e.name === 'Collector road' && Math.sign(ab(e.pts[Math.floor(e.pts.length / 2)]).b) === s });
    for (const s of [1, -1]) {
      // loop off the C-D past the crossing road → onto the crossing road heading −s·v (a left turn by three rights)
      const run = 70;
      const bE = s * (bcd + 14 + R - run);           // the merge onto the crossing road (its loop then starts 14 m off the C-D)
      const len = onC(bE, -s, 'entrance');
      // where the loop's circle meets the C-D's line: T1 = centre − R·right(start heading); place the C-D exit 80 m before
      if (len.ok) {
        const E = len.pose, C = { x: E.x - Math.cos(E.heading) * run - Math.sin(E.heading) * R, z: E.z - Math.sin(E.heading) * run + Math.cos(E.heading) * R };
        const t1 = ab(C).a;
        const lx = onCD(s, t1 - s * 90, 'exit');
        loopRamp(net, lx, len, { R, runIn: run, made });
      } else made.failed.push('Loop ramp: ' + len.why);
      // outer ramp off the C-D before the crossing road → onto the crossing road heading s·v (a right turn)
      layRamp(net, onCD(s, -s * (cw + 2 * R + 190), 'exit'), onC(s * (bcd + 2 * R + 150), s, 'entrance'), { made, name: 'Ramp' });
      // loop from the crossing road (heading s·v, past the freeway) → onto the C-D before the crossing road
      const enCD = onCD(s, -s * (cw + 26) + s * 0, 'entrance');
      if (enCD.ok) {
        const E = enCD.pose, C = { x: E.x - Math.cos(E.heading) * run - Math.sin(E.heading) * R, z: E.z - Math.sin(E.heading) * run + Math.cos(E.heading) * R };
        const lx2 = onC(ab(C).b - s * 95, s, 'exit');
        loopRamp(net, lx2, enCD, { R, runIn: run, made });
      } else made.failed.push('Loop ramp: ' + enCD.why);
      // outer ramp from the crossing road (heading −s·v, before the freeway) → onto the C-D past it
      layRamp(net, onC(s * (bcd + 2 * R + 190), -s, 'exit'), onCD(s, s * (cw + 2 * R + 150), 'entrance'), { made, name: 'Ramp' });
    }
  } else if (type === 'trumpet') {
    const end = net.nodes().filter(n => n.legs === 1 && n.type !== 'flow').map(n => ({ n, d: Math.hypot(n.x - fr.X.x, n.z - fr.X.z) })).filter(o => o.d < 450).sort((a, b) => a.d - b.d)[0];
    if (!end) return fail('a trumpet needs a road ending near the freeway');
    const E = net.rawNode(end.n.id), side = Math.sign(ab(E).b) || 1;
    const lg = net.legs(E.id)[0], re = net.edge(lg.edge);
    net.setNode(E.id, { type: 'flow' });
    const inH = wrapPi(lg.h + Math.PI);                         // travelling toward the freeway
    const toward = lg.end === 'b' ? 1 : -1;                     // edge lanes heading toward E have this dir
    const inLane = re.sec.lanes.find(l => l.dir === toward) || re.sec.lanes[0];
    const outLane = re.sec.lanes.find(l => l.dir === -toward) || re.sec.lanes[re.sec.lanes.length - 1];
    const oIn = toward * inLane.o, oOut = -toward * outLane.o;   // to the right of each travel direction
    const fromE = { node: E.id, pose: { x: E.x - Math.sin(inH) * oIn, z: E.z + Math.cos(inH) * oIn, heading: inH, off: oIn } };
    const outH = wrapPi(inH + Math.PI);
    const toE = { node: E.id, pose: { x: E.x - Math.sin(outH) * oOut, z: E.z + Math.cos(outH) * oOut, heading: outH, off: oOut } };
    const near = side;                                          // the carriageway on E's side travels near·u
    // near carriageway: direct ramps both ways
    layRamp(net, atF(-near * L1, near, 'exit'), toE, { made, name: 'Ramp' });
    layRamp(net, fromE, atF(near * L1, near, 'entrance'), { made, name: 'Ramp' });
    // far carriageway: a flyover from it, and the loop onto it (over the freeway, round 270°, under its own approach)
    // the flyover runs on beside the far carriageway, climbing, before it turns across the freeway
    layRamp(net, atF(near * L1 * 1.1, -near, 'exit'), toE, { made, name: 'Flyover', radius: 150, via: [{ ...P(near * L1 * 1.1 - near * 260, -near * (W + 40)), heading: H(-near, 0) }] });
    const en2 = atF(-near * L1 * 0.95, -near, 'entrance', 200);
    loopRamp(net, fromE, en2, { R: 58 * S, runIn: L1 * 0.95, made });
  } else if (type === 'stack') {
    const other = net.edges().filter(e => isFw(e) && e.name !== fwName).map(e => {
      let best = Infinity; for (const p of e.pts) best = Math.min(best, Math.hypot(p.x - fr.X.x, p.z - fr.X.z));
      return { e, d: best };
    }).filter(o => o.d < 60).sort((a, b) => a.d - b.d)[0];
    if (!other) return fail('a stack needs two freeways crossing here');
    const W2 = other.e.sec.right, f2 = other.e.name;
    const f2dir = cdirOf(other.e);
    // F2 travel +v runs on its right = the −u side (a < 0); travel −v on the +u side
    const atF2 = (b, travelV, mode, aux = 230) => attachRamp(net, { near: P(-travelV * W2 * 0.7, b), side: travelV * f2dir, mode, aux, road: e => isFw(e) && e.name === f2 });
    const Lr = 430 * S, Ll = 980 * S, Lm = 700 * S, out = 40, RF = 200;
    // right turns first (they stay at ground level in their quadrants)
    for (const s of [1, -1]) {
      layRamp(net, atF(-s * Lr, s, 'exit'), atF2(s * Lr, s, 'entrance'), { made, name: 'Ramp' });           // s·u → s·v
      layRamp(net, atF2(-s * Lr, s, 'exit'), atF(-s * Lr * 1.0 - s * 0, -s, 'entrance'), { made, name: 'Ramp' });   // s·v → −s·u
    }
    // then the four left turns: each flies over everything laid before it (the third and fourth levels)
    for (const s of [1, -1]) {
      layRamp(net, atF(-s * Ll, s, 'exit'), atF2(-s * Lm, -s, 'entrance'), { made, name: 'Flyover', cross: 'over', radius: 200, via: [{ ...P(s * (W2 + out) - s * (RF + 10), s * (W + out)), heading: H(s, 0) }, { ...P(s * (W2 + out), s * (W + out) - s * (RF + 10)), heading: H(0, -s) }] });   // s·u → −s·v: one 90° curve round the corner, over the middle
      layRamp(net, atF2(-s * Ll, s, 'exit'), atF(s * Lm, s, 'entrance'), { made, name: 'Flyover', cross: 'over', radius: 200, via: [{ ...P(-s * (W2 + out), s * (W + out) - s * (RF + 10)), heading: H(0, s) }, { ...P(-s * (W2 + out) + s * (RF + 10), s * (W + out)), heading: H(s, 0) }] });       // s·v → s·u
    }
  } else return fail('unknown interchange ' + type);
  const ok = made.failed.length === 0;
  return { ok, ...(ok ? {} : { why: made.failed.join('; ') }), type, ...made };
}
void planRoad;
