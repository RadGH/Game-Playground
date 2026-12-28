// Road Kit — street furniture: where every light, sign, signal, hydrant, tree, bus stop, guard rail and post goes.
// Pure (node tests check none stands in a lane and every stop approach has its sign). The three.js side (props.js)
// draws the list.
//
//   placeFurniture(net, geos, { seed, school: [names] }) → [{ type, x, y, z, h, …params }]
//   h = the way the item FACES (a sign's face, a light's arm, a signal head looks along h). Metres.
// Types: streetlight · highmast · hydrant · mailbox · tree · busstop · sign (face: stop · allway · yield · speed ·
//   oneway · noleft · school · ped · route · dead-end · curve) · blades (street names) · signal (mast arm + heads) ·
//   pedhead · guardrail (pts) · delineator · fence (pts) · bench
import { frame } from './build.js';
import { legPoint } from './junction.js';
import { kindOf, roundMph, speedOf } from './kinds.js';
import { rng } from './paint.js';
import { wrapPi, nearestOn } from './curve.js';

/** Is a point on some road's driving surface (between its carriageway edges)? */
export function inCarriageway(net, x, z, pad = 0.3) {
  for (const e of net.edges()) {
    if (x < e.box[0] || x > e.box[2] || z < e.box[1] || z > e.box[3]) continue;
    const n = nearestOn(e.pts, x, z);
    if (!n || n.s <= 0.5 || n.s >= e.length - 0.5) continue;
    const o = n.side * n.dist;
    if (o > e.sec.edgeL - pad && o < e.sec.edgeR + pad) return true;
  }
  return false;
}

const R2 = (f, o) => ({ x: f.x + f.Rx * o, z: f.z + f.Rz * o });

export function placeFurniture(net, geos, { seed = 1, school = [], ends = null, crossings = [], highway = {} } = {}) {
  const out = [];
  const rand = rng(seed * 7919 + 13);
  const push = it => { out.push(it); return it; };
  const trimsOf = e => ends?.get(e.id) || { tA: 0, tB: 0 };
  // ------------------------------------------------------------------ tunnel name plates over each portal
  for (const e of net.edges()) {
    for (const sp of (e.spans || []).filter(x => x.kind === 'tunnel')) for (const [s, dir] of [[sp.s0, -1], [sp.s1, 1]]) {
      if (s < 0.5 || s > e.length - 0.5) continue;
      const f = frame(e, s), w = e.sec.right - e.sec.left + 1.2, crown = 5.6 + Math.min(3.2, w * 0.18), mid = (e.sec.left + e.sec.right) / 2;
      const out = dir < 0 ? f.h + Math.PI : f.h, ox = Math.cos(out) * 0.62, oz = Math.sin(out) * 0.62;
      const name = (e.name || 'Hill').replace(/ (Freeway|Highway|Road|Street|Avenue|Boulevard)$/i, '') + ' Tunnel';
      push({ type: 'plate', key: 'tunnel:' + name, x: f.x + f.Rx * mid + ox, y: f.y + crown + 1.45, z: f.z + f.Rz * mid + oz, h: out, scale: 1 });
    }
  }
  // ------------------------------------------------------------------ along each road
  for (const e of net.edges()) {
    const sec = e.sec, K = sec.K, E = trimsOf(e);
    const s0 = E.tA + 4, s1 = e.length - E.tB - 4;
    if (s1 - s0 < 6) continue;
    const span = s => frame(e, s).span;
    const onSurface = s => { const k = span(s); return k !== 'tunnel'; };
    const walk = sec.bands.filter(b => b.type === 'sidewalk');
    const verge = sec.bands.filter(b => b.type === 'verge');
    const edgeL = sec.bands[0].o0, edgeR = sec.bands[sec.bands.length - 1].o1;
    // the spot for a post on each side: behind the curb (in the verge, else at the kerb edge of the sidewalk), or past
    // the shoulder / apron on rural roads
    const postO = side => {
      const vb = verge.find(b => Math.sign(b.mid) === side);
      if (vb) return vb.mid;
      const cb = sec.curbs.find(c => Math.sign(c.o) === side);
      if (cb) return cb.back + side * 0.45;
      return side > 0 ? edgeR + 0.8 : edgeL - 0.8;
    };
    // street lights (staggered) and high masts
    if (K.lights) {
      let side = 1;
      for (let s = s0 + 6 + rand() * 8; s < s1 - 3; s += K.lights) {
        if (!onSurface(s)) continue;
        const f = frame(e, s), o = postO(side), p = R2(f, o);
        if (K.rank >= 5) { push({ type: 'highmast', x: p.x, y: f.y, z: p.z, h: f.h }); }
        else push({ type: 'streetlight', x: p.x, y: f.y + 0.15, z: p.z, h: wrapPi(f.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2)), arm: Math.min(3.2, Math.abs(o - (side > 0 ? sec.edgeR : sec.edgeL)) + 1.6) });
        if (sec.oneway || K.rank >= 3) side = -side; else side = -side;
      }
    }
    // trees on verges and medians (big, as street trees grow), spaced like a planted street
    if (K.furniture.includes('streettree')) for (const b of verge) for (let s = s0 + 5 + rand() * 4; s < s1 - 3; s += 13 + rand() * 3) {
      if (!onSurface(s)) continue;
      const f = frame(e, s), p = R2(f, b.mid);
      if (out.some(o => o.type === 'streetlight' && Math.hypot(o.x - p.x, o.z - p.z) < 4)) continue;
      push({ type: 'tree', x: p.x, y: f.y + 0.15, z: p.z, h: rand() * 6.28, size: 0.8 + rand() * 0.35, kind: 'street', seed: Math.floor(rand() * 1e6) });
    }
    if (K.furniture.includes('mediantree')) for (const b of sec.bands.filter(x => x.type === 'median')) for (let s = Math.max(s0, (E.nA || 0) + 6) + rand() * 4; s < Math.min(s1, e.length - (E.nB || 0) - 6); s += 15 + rand() * 4) {
      if (!onSurface(s)) continue;
      const f = frame(e, s), p = R2(f, b.mid);
      push({ type: 'tree', x: p.x, y: f.y + 0.15, z: p.z, h: rand() * 6.28, size: 0.9 + rand() * 0.3, kind: 'median', seed: Math.floor(rand() * 1e6) });
    }
    // hydrants near the ends and every ~120 m, on alternating sides, at the curb
    if (K.furniture.includes('hydrant')) for (let s = s0 + 8; s < s1 - 4; s += 110 + rand() * 30) {
      const side = rand() < 0.5 ? 1 : -1, cb = sec.curbs.find(c => Math.sign(c.o) === side && !sec.bands.find(b => b.nearMedian && Math.abs(b.mid - c.o) < 0.2));
      if (!cb) continue;
      const f = frame(e, s), p = R2(f, cb.back + side * 0.55);
      push({ type: 'hydrant', x: p.x, y: f.y + 0.15, z: p.z, h: wrapPi(f.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2)) });
    }
    // rural mailboxes (right side going along), delineators, fences along farm roads
    if (K.furniture.includes('mailbox')) for (let s = s0 + 30 + rand() * 40; s < s1 - 10; s += 90 + rand() * 120) {
      const side = rand() < 0.5 ? 1 : -1, f = frame(e, s), p = R2(f, side > 0 ? edgeR + 0.9 : edgeL - 0.9);
      if (onSurface(s)) push({ type: 'mailbox', x: p.x, y: f.y, z: p.z, h: wrapPi(f.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2)) });
    }
    if (K.furniture.includes('delineator')) for (let s = s0 + 10; s < s1 - 5; s += 50) {
      for (const side of [1, -1]) {
        const f = frame(e, s); if (f.span !== 'ground' && f.span !== 'cut' && f.span !== 'fill') continue;
        const p = R2(f, side > 0 ? edgeR + 0.4 : edgeL - 0.4);
        push({ type: 'delineator', x: p.x, y: f.y, z: p.z, h: wrapPi(f.h + Math.PI * (side > 0 ? 0 : 1)) });
      }
    }
    if (K.furniture.includes('fencepost')) for (const side of [1, -1]) {
      const pts = [];
      for (let s = s0; s <= s1; s += 3) { const f = frame(e, s); if (f.span === 'bridge' || f.span === 'tunnel') { if (pts.length > 1) push({ type: 'fence', pts: pts.splice(0) }); pts.length = 0; continue; } const p = R2(f, side * (sec.half + 3.5)); pts.push({ x: p.x, y: net.groundAt(p.x, p.z), z: p.z }); }
      if (pts.length > 1) push({ type: 'fence', pts });
    }
    // guard rail where the road stands high on its embankment (and on each bridge approach)
    if (K.furniture.includes('guardrail') || K.rank >= 2) for (const side of [1, -1]) {
      let run = [];
      const flush = () => { if (run.length > 3) push({ type: 'guardrail', pts: run, side }); run = []; };
      for (let s = s0; s <= s1; s += 2) {
        const f = frame(e, s), o = side > 0 ? edgeR - 0.35 : edgeL + 0.35, p = R2(f, o);
        const drop = f.y - net.groundAt(p.x + f.Rx * side * 4, p.z + f.Rz * side * 4);
        const near = e.kinds.slice(Math.max(0, Math.round(s / 2) - 10), Math.round(s / 2) + 10).includes('bridge');
        if (f.span !== 'bridge' && f.span !== 'tunnel' && (drop > 2.6 || (near && drop > 0.8))) run.push({ x: p.x, y: f.y + (sec.bands[side > 0 ? sec.bands.length - 1 : 0].raised ? 0.15 : 0), z: p.z, h: f.h });
        else flush();
      }
      flush();
    }
    // speed limit signs a little past each junction, facing the traffic that just turned in
    if (K.rank >= 1 && K.markings !== 'none') {
      const mph = roundMph(speedOf(e.kind));
      for (const dir of [1, -1]) {
        if (sec.oneway && dir < 0) continue;
        if (!sec.lanes.some(l => l.dir === dir)) continue;
        const s = dir > 0 ? s0 + 22 : s1 - 22;
        if (s < s0 || s > s1 || !onSurface(s)) continue;
        const f = frame(e, s), side = dir;               // the driver's right
        const p = R2(f, postO(side));
        push({ type: 'sign', face: 'speed', value: mph, x: p.x, y: f.y + (sec.sidewalk ? 0.15 : 0), z: p.z, h: dir > 0 ? wrapPi(f.h + Math.PI) : f.h });
        if (e.route) {
          const q = R2(frame(e, s + dir * 30), postO(side));
          push({ type: 'sign', face: 'route', value: e.route, x: q.x, y: frame(e, s + dir * 30).y, z: q.z, h: dir > 0 ? wrapPi(f.h + Math.PI) : f.h });
        }
      }
    }
    // school zone: the yellow-green sign at both ends and SCHOOL painted on the lanes
    if (school.includes(e.name) && s1 - s0 > 80) for (const dir of [1, -1]) {
      const s = dir > 0 ? s0 + 40 : s1 - 40, f = frame(e, s), p = R2(f, postO(dir));
      push({ type: 'sign', face: 'school', x: p.x, y: f.y + 0.15, z: p.z, h: dir > 0 ? wrapPi(f.h + Math.PI) : f.h });
      for (const l of sec.lanes.filter(l => l.dir === dir)) { const q = R2(frame(e, s + dir * 12), l.o); push({ type: 'word', word: 'SCHOOL', x: q.x, y: f.y, z: q.z, h: dir > 0 ? f.h : wrapPi(f.h + Math.PI) }); }
    }
    // a bus stop on the busier town roads, on the right side going along
    if (K.furniture.includes('busstop') && s1 - s0 > 160) {
      const s = s0 + (s1 - s0) * 0.42, f = frame(e, s), wb = walk.find(b => b.mid > 0);
      if (wb && onSurface(s)) {
        const p = R2(f, wb.o1 - 0.9);
        push({ type: 'busstop', x: p.x, y: f.y + 0.15, z: p.z, h: wrapPi(f.h - Math.PI / 2) });
        const q = R2(frame(e, s + 7), wb.o0 + 0.5);
        push({ type: 'sign', face: 'bus', x: q.x, y: f.y + 0.15, z: q.z, h: wrapPi(f.h + Math.PI) });
      }
    }
  }
  // ------------------------------------------------------------------ at each junction
  for (const g of geos.values()) {
    if (!g || g.legs.length < 2) continue;
    const N = g.centre, legs = g.legs;
    if (g.type === 'taper' || g.type === 'join' || g.type === 'flow') continue;
    // dead-end and curve warnings are not junction business; here: stop / yield / signals / names
    legs.forEach((lg, i) => {
      const curbBack = (side) => side < 0 ? lg.wL + (lg.urban ? 1.0 : 1.4) : lg.wR + (lg.urban ? 1.0 : 1.4);
      // the approaching driver's right is the leg's −R side
      const atRight = (t) => legPoint(net, lg, t, -curbBack(-1));
      if (lg.approach.length) {
        if (lg.rule === 'stop') {
          const p = atRight(Math.max(lg.trim + 1.2, lg.stopAt - 0.3));
          push({ type: 'sign', face: 'stop', plaque: g.control === 'allstop' ? 'allway' : null, x: p.x, y: p.y + (lg.urban ? 0.15 : 0), z: p.z, h: lg.h });
        } else if (lg.rule === 'yield') {
          const p = atRight(lg.stopAt + 1.5);
          push({ type: 'sign', face: 'yield', x: p.x, y: p.y + (lg.urban ? 0.15 : 0), z: p.z, h: lg.h });
        }
        if (lg.kind === 'alley' && legs.some(o => o !== lg && kindOf(o.kind).rank >= 3)) {
          const p = atRight(lg.stopAt + 4);
          push({ type: 'sign', face: 'noleft', x: p.x, y: p.y, z: p.z, h: lg.h });
          lg.noLeft = true;
        }
      }
      // one-way signs at the mouth of a one-way leg, facing the cross street, arrow along its traffic
      if (lg.sec.oneway && g.type === 'junction') {
        const away = lg.exit.length > 0;            // traffic leaves the junction along this leg
        for (const side of [-1, 1]) {
          const p = legPoint(net, lg, lg.trim + 1.5, side * (side < 0 ? lg.wL + 1.0 : lg.wR + 1.0));
          push({ type: 'sign', face: 'oneway', arrow: away ? 1 : -1, x: p.x, y: p.y + 0.15, z: p.z, h: wrapPi(lg.h + side * Math.PI / 2), along: lg.h, mount: 2.3 });
        }
        if (!away) { const p = legPoint(net, lg, lg.trim + 2.5, lg.wR + 1.0); push({ type: 'sign', face: 'noentry', x: p.x, y: p.y + 0.15, z: p.z, h: lg.h }); }
      }
    });
    // street name blades on one corner (two names, crossed)
    const names = [...new Set(legs.map(l => net.edge(l.edge).name).filter(Boolean))];
    if (names.length >= 2 && g.control !== 'signal') {
      const c = g.corners.find(c => !c.straight) || g.corners[0];
      if (c && c.arc?.length) {
        const mid = c.arc[Math.floor(c.arc.length / 2)];
        const A = legs[c.i];
        const back = c.C ? Math.hypot(c.C.x - mid.x, c.C.z - mid.z) : 1;
        const dx = c.C ? (c.C.x - mid.x) / back : 0, dz = c.C ? (c.C.z - mid.z) / back : 0;
        push({ type: 'blades', names: [net.edge(A.edge).name || names[0], net.edge(legs[c.j].edge).name || names[1]], hs: [A.h, legs[c.j].h], x: mid.x + dx * 1.2, y: mid.y + 0.15, z: mid.z + dz * 1.2, h: A.h });
      }
    }
    // signals: a mast arm per approach on the far-right corner, a head over each approach lane, walk heads at crosswalks
    if (g.control === 'signal') {
      legs.forEach((lg, i) => {
        if (!lg.approach.length) return;
        const u = { x: -lg.d.x, z: -lg.d.z }, r = { x: -lg.R.x, z: -lg.R.z };     // the approaching driver's forward / right
        const D = farEdge(g, N, u) + 1.4;
        const lanesO = lg.approach.map(l => -l.o).sort((a, b) => a - b);          // in the driver's frame: right = +
        const outer = lg.wL + (lg.urban ? 1.2 : 2.2);
        const pole = { x: N.x + u.x * D + r.x * outer, z: N.z + u.z * D + r.z * outer };
        const heads = lanesO.map(o => ({ x: N.x + u.x * D + r.x * o, z: N.z + u.z * D + r.z * o }));
        if (lg.turn || lg.approach.length >= 2) heads.unshift({ x: N.x + u.x * D + r.x * (lanesO[0] - 3.4), z: N.z + u.z * D + r.z * (lanesO[0] - 3.4), left: true });
        const blade = net.edge(legs[(i + 1) % legs.length].edge)?.name || null;
        const span = legs.every(l => !l.urban);
        const far = { x: N.x + u.x * D - r.x * (Math.max(...lanesO.map(Math.abs)) + lg.wR + 2.2), z: N.z + u.z * D - r.z * (Math.max(...lanesO.map(Math.abs)) + lg.wR + 2.2) };
        push({ type: 'signal', span, far, leg: i, node: g.node.id, x: pole.x, y: N.y + (span ? 0 : 0.15), z: pole.z, h: lg.h, arm: { x: -r.x, z: -r.z }, heads, armLen: Math.max(...heads.map(h => Math.hypot(h.x - pole.x, h.z - pole.z))) + 0.6, name: crossName(net, g, i) || blade });
      });
      for (const cw of g.crosswalks) {
        const lg = legs[cw.leg];
        for (const side of [-1, 1]) {
          const p = legPoint(net, lg, cw.t0 + 0.4, side < 0 ? -(lg.wL + 0.9) : lg.wR + 0.9);
          push({ type: 'pedhead', leg: cw.leg, node: g.node.id, x: p.x, y: p.y + 0.15, z: p.z, h: wrapPi(lg.h + (side < 0 ? Math.PI / 2 : -Math.PI / 2)) });
        }
      }
    }
  }
  highwayFurniture(net, out, { seed, ...highway });
  // railway level crossings: a signal mast on the right of each approach (gates on paved roads), the round advance
  // warning sign 100 m before
  for (const c of crossings) {
    const e = net.edge(c.road); if (!e) continue;
    for (const dir of [1, -1]) {
      if (!e.sec.lanes.some(l => l.dir === dir)) continue;
      const s = c.sRoad - dir * 7.5, f = frame(e, s), side = dir;
      const o = side > 0 ? e.sec.edgeR + 1.4 : e.sec.edgeL - 1.4;
      const lanesW = e.sec.lanes.filter(l => l.dir === dir).reduce((a, l) => a + l.w, 0);
      out.push({ type: 'xing', crossing: c.id, armDir: { x: -f.Rx * side, z: -f.Rz * side }, x: f.x + f.Rx * o, y: f.y, z: f.z + f.Rz * o, h: dir > 0 ? wrapPi(f.h + Math.PI) : f.h, gate: kindOf(e.kind).rank >= 1 && e.sec.K.surface !== 'dirt' ? lanesW + 0.6 : 0, tracks: 2 });
      const sa = c.sRoad - dir * 110;
      if (sa > 5 && sa < e.length - 5) { const fa = frame(e, sa), oa = side > 0 ? e.sec.edgeR + 1.2 : e.sec.edgeL - 1.2; out.push({ type: 'sign', face: 'rxr', x: fa.x + fa.Rx * oa, y: fa.y, z: fa.z + fa.Rz * oa, h: dir > 0 ? wrapPi(fa.h + Math.PI) : fa.h }); }
    }
  }
  // nothing that stands may stand on another road's carriageway (a ramp running beside a freeway, a road ending nearby)
  const STAND = new Set(['streetlight', 'highmast', 'hydrant', 'tree', 'blades', 'mailbox', 'delineator', 'busstop', 'sign']);
  return out.filter(it => !STAND.has(it.type) || !inCarriageway(net, it.x, it.z));
}
/** Distance from the centre along a direction to the junction's outline. */
function farEdge(g, N, u) {
  let best = 8;
  const P = g.outline;
  for (let k = 0; k < P.length; k++) {
    const a = P[k], b = P[(k + 1) % P.length];
    const ex = b.x - a.x, ez = b.z - a.z, den = u.x * ez - u.z * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - N.x) * ez - (a.z - N.z) * ex) / den, s = ((a.x - N.x) * u.z - (a.z - N.z) * u.x) / den;
    if (t > 0 && s >= 0 && s <= 1) best = Math.max(best, t);
  }
  return best;
}
function crossName(net, g, i) {
  const lg = g.legs[i];
  let best = null, bd = -1;
  g.legs.forEach((o, k) => { if (k === i) return; const d = Math.abs(Math.sin(o.h - lg.h)); if (d > bd) { bd = d; best = net.edge(o.edge)?.name; } });
  return best;
}

// ------------------------------------------------------------------------------------------ highways
const FREEWAY = new Set(['freeway', 'expressway', 'motorway1']);
/**
 * Gantries with green guide signs before every exit (the exit number, where it goes, EXIT ONLY over the lane that
 * leaves), a gore sign where it leaves, a route shield after every entrance, reference markers every 0.2 mile, sound
 * walls where a freeway passes the town.
 */
// highway (a real place, map data): exitAt(x, z) → { ref, name } the real exit at a ramp's split (its number and where it
// goes); through(name, h, route) → the place a through sign points at that way; routeOf(edge) → the route on its shield
function highwayFurniture(net, out, { seed = 1, baseMile = 112, exitAt = null, through = null, routeOf: routeOfEdge = null } = {}) {
  const fw = net.edges().filter(e => FREEWAY.has(e.kind));
  if (!fw.length) return;
  // a chainage along each named freeway: its overall direction, from its first point
  const byName = new Map();
  for (const e of fw) { const k = e.name || e.kind; if (!byName.has(k)) byName.set(k, []); byName.get(k).push(e); }
  const chain = new Map();
  for (const [k, list] of byName) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const e of list) for (const p of [e.pts[0], e.pts[e.pts.length - 1]]) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1;
    const ref = Math.abs(dx) >= Math.abs(dz) ? { x: x0, z: (z0 + z1) / 2 } : { x: (x0 + x1) / 2, z: z0 };
    chain.set(k, { ux: Math.abs(dx) >= Math.abs(dz) ? 1 : 0, uz: Math.abs(dx) >= Math.abs(dz) ? 0 : 1, ref, L, base: baseMile + (k.length % 7) * 11 });
  }
  const milesAt = (name, x, z) => { const c = chain.get(name); return c ? c.base + ((x - c.ref.x) * c.ux + (z - c.ref.z) * c.uz) / 1609.34 : 0; };
  const routeOf = name => { if (routeOfEdge) { const e = fw.find(q => (q.name || q.kind) === name); const r = e && routeOfEdge(e); if (r !== undefined) return r; } return (name || '').match(/I-\d+/)?.[0] || null; };
  // reference markers every 0.2 mile on the right of each carriageway
  for (const e of fw) {
    const c = chain.get(e.name || e.kind); if (!c) continue;
    for (const dir of e.sec.oneway ? [1] : [1, -1]) {
      let last = null;
      for (let s = 6; s < e.length - 6; s += 4) {
        const p = net.pointAt(e, s), m = milesAt(e.name || e.kind, p.x, p.z), tenth = Math.floor(m * 5);
        if (last !== null && tenth !== last && p.span !== 'tunnel') {
          const o = dir > 0 ? e.sec.right + 0.5 : e.sec.left - 0.5;
          out.push({ type: 'sign', face: 'mile', value: (tenth / 5).toFixed(1), x: p.x - Math.sin(p.heading) * o, y: p.y, z: p.z + Math.cos(p.heading) * o, h: dir > 0 ? p.heading + Math.PI : p.heading, mount: 0.9 });
        }
        last = tenth;
      }
    }
  }
  // exits and entrances at flow nodes
  const used = new Set();
  for (const n of net.nodes()) {
    if (n.type !== 'flow') continue;
    const legs = net.legs(n.id), main = legs.filter(l => FREEWAY.has(l.kind)), ramps = legs.filter(l => l.kind === 'ramp');
    if (main.length < 2 || !ramps.length) continue;
    const fwName = net.edge(main[0].edge).name || 'freeway';
    for (const r of ramps) {
      const re = net.edge(r.edge), exit = r.end === 'a';
      const h = exit ? re.pts[0].heading : re.pts[re.pts.length - 1].heading;
      const ux = Math.cos(h), uz = Math.sin(h), rx = -uz, rz = ux;
      const real = exitAt ? exitAt(n.x, n.z) : null;
      const exitNo = real?.ref || Math.max(1, Math.round(milesAt(fwName, n.x, n.z)));
      const dest = real?.name || rampDestination(net, re, exit) || 'Local traffic';
      if (exit && !used.has(n.id)) {
        used.add(n.id);
        // the gantry 240 m before the exit, across this carriageway; a second one at the gore
        for (const [back0, key] of [[240, 'advance'], [40, 'gore']]) {
          // not inside a tunnel or a deep cutting: slide toward the exit until the sky is overhead
          let hit = null;
          for (let back = back0; back >= 25; back -= 15) {
            const h1 = net.nearest(n.x - ux * back, n.z - uz * back, 30, e => FREEWAY.has(e.kind));
            if (!h1) continue;
            const q = net.pointAt(h1.edge, h1.s);
            if (q.span === 'tunnel' || net.groundAt(q.x, q.z) - q.y > 5) continue;
            hit = h1; break;
          }
          if (!hit) continue;
          const fe = net.edge(hit.edge), hp = net.pointAt(fe, hit.s);
          const along = Math.cos(hp.heading - h) > 0 ? 1 : -1;
          // this carriageway's span: from the median edge out past the shoulder (in the travel direction's frame)
          const lanes = fe.sec.bands.filter(b => b.type === 'lane' && b.dir === along).map(b => along > 0 ? [b.o0, b.o1] : [-b.o1, -b.o0]);
          if (!lanes.length) continue;
          const inner = Math.min(...lanes.map(l => l[0])), outer = Math.max(...lanes.map(l => l[1]));
          const px = (o) => ({ x: hp.x - Math.sin(h) * o * 1 + 0, z: hp.z + Math.cos(h) * o });
          const a = px(inner - 2.6), b = px(outer + 4.2);
          const exitLaneO = outer - 1.85, throughO = (inner + outer - 3.7) / 2;
          const route = routeOf(fwName);
          out.push({
            type: 'gantry', x: hp.x, y: hp.y, z: hp.z, h: h + Math.PI, a, b, at: key,
            signs: [
              { key: 'guide:' + JSON.stringify({ lines: [dest.split(' / ')[0], dest.split(' / ')[1] || ''].filter(Boolean), arrow: key === 'gore' ? 'up-right' : 'down', arrows: [0.5], only: key === 'advance' }), o: exitLaneO + 0.4, tab: 'exittab:EXIT ' + exitNo },
              ...(route ? [{ key: 'guide:' + JSON.stringify({ shield: route, dir: directionWord(h), lines: [(through && through(fwName, h, route)) || throughName(fwName, h)], arrow: 'down', arrows: [0.3, 0.7] }), o: throughO }] : []),
            ],
          });
        }
        // the gore sign: EXIT n with an arrow up and to the right
        // in the gore: to the left of the ramp where it has pulled 6 m clear of the main road
        for (let s = 40; s < Math.min(240, re.length - 10); s += 5) {
          const q = net.pointAt(re, s), o = Math.min(...re.sec.lanes.map(l => l.o - l.w / 2)) - 2.4;
          const gx = q.x - Math.sin(q.heading) * o, gz = q.z + Math.cos(q.heading) * o;
          const main = net.nearest(gx, gz, 60, e => FREEWAY.has(e.kind));
          if (main && main.dist > net.edge(main.edge).sec.right + 1.5) { out.push({ type: 'sign', face: 'exitgore', value: String(exitNo), x: gx, y: q.y, z: gz, h: q.heading + Math.PI, mount: 2.0 }); break; }
        }
      }
      if (!exit) {
        // a route shield after the entrance, on the right
        const route = routeOf(fwName);
        if (!route) continue;
        const ax = n.x + ux * 260, az = n.z + uz * 260;
        const hit = net.nearest(ax, az, 30, e => FREEWAY.has(e.kind));
        if (!hit) continue;
        const fe = net.edge(hit.edge), hp = net.pointAt(fe, hit.s), along = Math.cos(hp.heading - h) > 0 ? 1 : -1;
        const o = along > 0 ? fe.sec.right + 1.2 : fe.sec.left - 1.2;
        out.push({ type: 'sign', face: 'shield', value: route, plaque2: directionWord(h), x: hp.x - Math.sin(hp.heading) * o, y: hp.y, z: hp.z + Math.cos(hp.heading) * o, h: h + Math.PI, mount: 2.1 });
      }
    }
  }
  // sound walls where the freeway passes within 220 m of town streets, away from ramps and bridges
  const town = net.edges().filter(e => e.sec.sidewalk);
  for (const e of fw) {
    if (Array.isArray(e.lanes)) continue;
    for (const side of [1, -1]) {
      let run = [];
      const flush = () => { if (run.length > 12) out.push({ type: 'soundwall', pts: run }); run = []; };
      for (let s = 30; s < e.length - 30; s += 4) {
        const p = net.pointAt(e, s);
        const o = side > 0 ? e.sec.right + 3.2 : e.sec.left - 3.2;
        const x = p.x - Math.sin(p.heading) * o, z = p.z + Math.cos(p.heading) * o;
        const near = town.some(t => Math.abs(t.box[0] - x) < 900 && t.pts.some((q, i) => i % 6 === 0 && Math.hypot(q.x - x, q.z - z) < 220));
        const ramp = net.nearest(x, z, 26, q => q.kind === 'ramp');
        const g = net.groundAt(x, z);
        if (near && !ramp && p.span !== 'bridge' && p.span !== 'tunnel' && Math.abs(p.y - g) < 2.2) run.push({ x, y: Math.min(p.y, g) - 0.3, z, h: p.heading });
        else flush();
      }
      flush();
    }
  }
}
/** The far city a through sign points at (invented names, picked by direction so both carriageways differ). */
function throughName(name, h) {
  const CITIES = ['Ashford', 'Millbrook', 'Cedar Falls', 'Brookhaven', 'Granton', 'Pell City', 'Halvern', 'Westgate'];
  let k = 0; for (const c of name) k = (k * 31 + c.charCodeAt(0)) >>> 0;
  return CITIES[(k + (Math.cos(h) + Math.sin(h) > 0 ? 0 : 3)) % CITIES.length];
}
function directionWord(h) {
  const a = ((h % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  // +x east, +z south (the town map has north up at −z)
  if (a < Math.PI / 4 || a >= 7 * Math.PI / 4) return 'EAST';
  if (a < 3 * Math.PI / 4) return 'SOUTH';
  if (a < 5 * Math.PI / 4) return 'WEST';
  return 'NORTH';
}
/** Where an exit ramp leads: the names of the roads at its far end. */
function rampDestination(net, re, exit) {
  const far = exit ? re.b : re.a, seen = new Set([re.id]);
  let node = far;
  for (let k = 0; k < 6; k++) {
    const names = net.legs(node).map(l => net.edge(l.edge)).filter(e => !seen.has(e.id) && e.kind !== 'ramp' && e.name).map(e => e.name.replace(/ Avenue$/, ' Ave').replace(/ Boulevard$/, ' Blvd').replace(/ Street$/, ' St').replace(/ Road$/, ' Rd'));
    if (names.length) return [...new Set(names)].slice(0, 2).join(' / ');
    const next = net.legs(node).map(l => net.edge(l.edge)).find(e => !seen.has(e.id));
    if (!next) break;
    seen.add(next.id);
    node = next.a === node ? next.b : next.a;
  }
  return null;
}
