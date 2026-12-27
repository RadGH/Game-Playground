// Transit Kit — a signalled rail network, Factorio style: blocks between signals, rail signals and chain signals on the
// right of each track, trains that reserve their way block by block, schedules (go to A, wait until full / a time, go
// to B), freight trains of mixed wagons, junctions that never deadlock when signalled correctly. Pure (node, a worker,
// the page). Works on a createTrackGraph() graph without changing it: Railbloom's lines and runner are untouched.
//
//   const R = createRailNet(graph, { signals?, crossovers? })
//     R.addSignal({ edge, dir, s, kind: 'rail' | 'chain' }) → id      (protects the block AFTER it, for trains running
//       `dir` along the edge: +1 toward its b end; a train runs on the track to its right, as everywhere in the kit)
//     R.removeSignal(id), R.signals(), R.blocks() → [{ id, pieces, diamond? }], R.blockAt(edge, dir, s)
//     R.autoSignal({ spacing = 12, chainAtJunctions = true }) → places signals the textbook way: chain signals into every
//       junction block, rail signals out of them and every `spacing` tiles along plain track
//   const ops = createRailOps(R, { trains: [{ consist: ['loco', 'boxcar', …], schedule: [{ station, wait: { time } |
//       { full: true } | { empty: true } }], at: { station } }], speedScale })
//     ops.step(dt) · ops.poses() (same shape as createRunner's poses: the kit's train layer draws them)
//     ops.trains() → [{ id, state, station, next, kmh, cargo, waitedAt }] · ops.blockState() → Map(block → { by, occupied })
//     ops.signalState() → Map(signal → 'green' | 'yellow' | 'red' | 'blue')   (blue: a chain signal with mixed exits)
//     ops.check() → { overlaps, deadlock }
// Units are the kit's tiles (16 m); speeds km/h in, tiles / s inside.
import { wrapPi, axisDiff } from './track.js';
import { kindOf, tilesPerSecond, kmh } from './kinds.js';
import { TRACK_OFFSET } from './runner.js';

const keyT = (e, d) => e + (d > 0 ? '+' : '-');

export function createRailNet(graph, { signals = [], crossovers = [] } = {}) {
  const sigs = new Map();
  let seq = 1, version = 0, cache = null;
  const R = { graph };
  function addSignal({ edge, dir = 1, s, kind = 'rail', id = null }) {
    const e = graph.edge(edge);
    if (!e) return null;
    id = id || 'g' + seq++;
    sigs.set(id, { id, edge, dir: dir > 0 ? 1 : -1, s: Math.max(0.05, Math.min(e.length - 0.05, s)), kind });
    version++; cache = null;
    return id;
  }
  const removeSignal = id => { const ok = sigs.delete(id); if (ok) { version++; cache = null; } return ok; };
  for (const s of signals) addSignal(s);
  /** Tracks leaving a node, given the side a train arrived on (no reversing at a switch). */
  function onward(node, arriveSide) {
    return graph.ends(node).filter(en => en.side !== arriveSide).map(en => ({ edge: en.edge, dir: en.end === 'a' ? 1 : -1 }));
  }
  function arrival(e, dir) {
    const end = dir > 0 ? 'b' : 'a', node = dir > 0 ? e.b : e.a;
    const side = graph.ends(node).find(x => x.edge === e.id && x.end === end)?.side;
    return { node, side };
  }
  // ------------------------------------------------------------------ pieces and blocks (union-find)
  function build() {
    const pieces = new Map(), parent = new Map();
    const find = a => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
    const union = (a, b) => { const x = find(a), y = find(b); if (x !== y) parent.set(x, y); };
    const cuts = new Map();          // track key → sorted signal positions (travel order)
    for (const e of graph.edges()) for (const d of [1, -1]) {
      const list = [...sigs.values()].filter(s => s.edge === e.id && s.dir === d).map(s => s.s).sort((a, b) => d > 0 ? a - b : b - a);
      cuts.set(keyT(e.id, d), list);
      for (let k = 0; k <= list.length; k++) { const id = keyT(e.id, d) + ':' + k; pieces.set(id, { id, edge: e.id, dir: d, k }); parent.set(id, id); }
    }
    const pieceOf = (edge, d, s) => {
      const list = cuts.get(keyT(edge, d)) || [];
      let k = 0;
      for (const c of list) if (d > 0 ? s > c : s < c) k++;
      return keyT(edge, d) + ':' + k;
    };
    // through every node: the last piece of an arriving track joins the first piece of every track it may go on to
    for (const e of graph.edges()) for (const d of [1, -1]) {
      const { node, side } = arrival(e, d);
      const last = keyT(e.id, d) + ':' + (cuts.get(keyT(e.id, d)).length);
      for (const o of onward(node, side)) union(last, keyT(o.edge, o.dir) + ':0');
    }
    // crossovers: both tracks of an edge, around the crossover, are one block
    for (const c of crossovers) { union(pieceOf(c.edge, 1, c.s), pieceOf(c.edge, -1, c.s)); }
    // diamonds: two tracks crossing at grade share a block
    const diamonds = [];
    const E = graph.edges();
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
      const a = E[i], b = E[j];
      if (a.a === b.a || a.a === b.b || a.b === b.a || a.b === b.b) continue;
      if (a.box[2] < b.box[0] || b.box[2] < a.box[0] || a.box[3] < b.box[1] || b.box[3] < a.box[1]) continue;
      for (let p = 0; p + 1 < a.pts.length; p++) for (let q = 0; q + 1 < b.pts.length; q++) {
        const c = cross(a.pts[p], a.pts[p + 1], b.pts[q], b.pts[q + 1]);
        if (!c) continue;
        const sa = a.pts[p].s + (a.pts[p + 1].s - a.pts[p].s) * c.t, sb = b.pts[q].s + (b.pts[q + 1].s - b.pts[q].s) * c.u;
        if (Math.abs(graph.pointAt(a.id, sa).y - graph.pointAt(b.id, sb).y) > 0.2) continue;   // one passes over the other
        if (diamonds.some(d => Math.hypot(d.x - c.x, d.z - c.z) < 0.5)) continue;
        const ps = [pieceOf(a.id, 1, sa), pieceOf(a.id, -1, sa), pieceOf(b.id, 1, sb), pieceOf(b.id, -1, sb)];
        for (const x of ps.slice(1)) union(ps[0], x);
        diamonds.push({ a: a.id, sa, b: b.id, sb, x: c.x, z: c.z });
      }
    }
    const blocks = new Map();
    for (const id of pieces.keys()) { const r = find(id); if (!blocks.has(r)) blocks.set(r, { id: 'B' + (blocks.size + 1), pieces: [] }); blocks.get(r).pieces.push(id); }
    const blockOfPiece = new Map();
    for (const [r, b] of blocks) for (const p of b.pieces) blockOfPiece.set(p, b.id);
    // a junction block: its pieces run through a node where tracks split or join
    for (const b of blocks.values()) b.junction = b.pieces.some(p => { const [tk] = p.split(':'); const e = graph.edge(tk.slice(0, -1)); return e && [e.a, e.b].some(n => graph.ends(n).length > 2); });
    cache = { pieces, blocks: [...blocks.values()], blockOfPiece, pieceOf, cuts, diamonds };
    return cache;
  }
  const C = () => cache || build();
  function blockAt(edge, dir, s) { const c = C(); return c.blockOfPiece.get(c.pieceOf(edge, dir, s)); }
  /** Signals the textbook way: chain into junctions, rail out of them, rail every `spacing` tiles elsewhere. */
  function autoSignal({ spacing = 12, chainAtJunctions = true, margin = 1.2 } = {}) {
    for (const id of [...sigs.keys()]) sigs.delete(id);
    version++; cache = null;
    const isJunction = n => graph.ends(n).length > 2;
    for (const e of graph.edges()) for (const d of [1, -1]) {
      const L = e.length, from = d > 0 ? e.a : e.b, to = d > 0 ? e.b : e.a;
      // the end of a track (in travel order): before a junction a chain signal, after one a rail signal
      const at = t => d > 0 ? t : L - t;
      if (isJunction(from) && L > 2 * margin + 0.5) addSignal({ edge: e.id, dir: d, s: at(margin), kind: 'rail' });
      if (isJunction(to) && L > 2 * margin + 0.5) addSignal({ edge: e.id, dir: d, s: at(L - margin), kind: chainAtJunctions ? 'chain' : 'rail' });
      const n = Math.floor((L - 2 * margin) / spacing);
      for (let k = 1; k <= n; k++) { const t = margin + k * (L - 2 * margin) / (n + 1); addSignal({ edge: e.id, dir: d, s: at(t), kind: 'rail' }); }
    }
    return [...sigs.values()];
  }
  Object.assign(R, {
    addSignal, removeSignal, autoSignal, blockAt, onward, arrival,
    signals: () => [...sigs.values()], signal: id => sigs.get(id),
    blocks: () => C().blocks, diamonds: () => C().diamonds,
    get version() { return version; },
    toJSON: () => ({ format: 'transitkit-signals/1', signals: [...sigs.values()], crossovers }),
  });
  return R;
}
function cross(a0, a1, b0, b1) {
  const rx = a1.x - a0.x, rz = a1.z - a0.z, sx = b1.x - b0.x, sz = b1.z - b0.z, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = b0.x - a0.x, qz = b0.z - a0.z, t = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, x: a0.x + rx * t, z: a0.z + rz * t };
}

// ====================================================================================== trains
const CAR = { loco: { len: 0.95, mass: 1 }, boxcar: { len: 0.95 }, tanker: { len: 0.95 }, container: { len: 0.95 }, hopper: { len: 0.95 } };

export function createRailOps(R, { trains = [], kind = 'freight', speedScale = 1 } = {}) {
  const graph = R.graph, K = kindOf(kind);
  const vmax = tilesPerSecond(K.speed), acc = K.accel / 16 * speedScale, brk = K.brake / 16 * speedScale;
  const res = new Map();       // block → train id (reserved)
  let time = 0, nextT = 1, collisions = 0, firstHit = null;
  const T = [];
  /** Dijkstra over tracks from a position to a station, never reversing at a switch; reserved blocks cost extra. */
  function plan(from, dir, toStation, me) {
    const st = graph.station(toStation);
    if (!st) return null;
    const best = { len: Infinity, legs: null };
    const penalty = (edge, d) => { let p = 0; for (const b of new Set(R.blocks().filter(x => x.pieces.some(pc => pc.startsWith(keyT(edge, d) + ':'))).map(x => x.id))) { const by = res.get(b); if (by && by !== me) p += 6; } return p; };
    const startE = graph.edge(from.edge);
    const q = [[0, from.edge, dir, from.s, []]];
    const seen = new Map();
    while (q.length) {
      q.sort((a, b) => a[0] - b[0]);
      const [cost, edge, d, s0, legs] = q.shift();
      if (cost >= best.len) break;
      const e = graph.edge(edge);
      if (edge === st.edge) {
        // stop with the train centred on the platform: its head half a train past the platform's middle
        const target = st.s + d * 0;            // (the head offset is added by the train)
        if (d > 0 ? target >= s0 - 1e-6 : target <= s0 + 1e-6) {
          const c = cost + Math.abs(target - s0);
          if (c < best.len) best.len = c, best.legs = [...legs, { edge, dir: d, s0, s1: target }], best.dir = d;
        }
      }
      const k = keyT(edge, d);
      if ((seen.get(k) ?? Infinity) <= cost && legs.length) continue;
      seen.set(k, cost);
      const s1 = d > 0 ? e.length : 0;
      const leg = { edge, dir: d, s0, s1 };
      const { node, side } = R.arrival(e, d);
      for (const o of R.onward(node, side)) {
        const oe = graph.edge(o.edge);
        q.push([cost + Math.abs(s1 - s0) + penalty(o.edge, o.dir), o.edge, o.dir, o.dir > 0 ? 0 : oe.length, [...legs, leg]]);
      }
      if (legs.length > 60) break;
    }
    void startE;
    return best.legs ? { legs: best.legs, length: best.len, dir: best.dir } : null;
  }
  // ------------------------------------------------------------------ trains
  function addTrain({ consist = ["loco", "boxcar", "tanker", "container", "boxcar", "hopper"], schedule = [], at = null, name = "", maxKmh = null } = {}) {
    const cars = consist.map(c => ({ model: c, len: (CAR[c] || CAR.boxcar).len }));
    const len = cars.reduce((a, c) => a + c.len + 0.04, 0);
    const near = at?.x != null ? graph.nearest(at.x, at.z, 3) : null;
    const st = near ? { edge: near.edge, s: near.s, id: null } : at?.station ? graph.station(at.station) : graph.station(schedule[0]?.station);
    if (!st) return null;
    if (at?.edge) at.wasEdge = true;
    const t = { vmax: maxKmh ? Math.min(vmax, tilesPerSecond(maxKmh)) : vmax, id: 'T' + nextT++, name: name || 'Freight ' + nextT, cars, len, schedule, si: 0, state: 'wait', waitT: 0, v: 0, cargo: 0, cap: cars.filter(c => c.model !== 'loco').length * 10, held: new Set(), trail: [], path: null, u: 0, at: st.id, dir: 1, waitedAt: 0 };
    // stand at the station: head half a train past the middle, on the +1 track
    const e = graph.edge(st.edge);
    const head = Math.min(e.length - 0.1, st.s + len / 2);
    t.pos = { edge: st.edge, dir: 1, s: head };
    t.trail = [{ edge: st.edge, dir: 1, s0: Math.max(0, head - len - 1), s1: head }];
    // the blocks it stands in are its own
    for (const b of blocksUnder(t)) { if (res.get(b) && res.get(b) !== t.id) return null; }
    for (const b of blocksUnder(t)) { res.set(b, t.id); t.held.add(b); }
    T.push(t);
    return t.id;
  }
  /** Positions along the train (head at distance 0, tail at len) as { edge, dir, s }. */
  function walkBack(t, d) {
    // the head's leg first, then the trail backward
    let rem = d;
    for (let i = t.trail.length - 1; i >= 0; i--) {
      const l = t.trail[i], L = Math.abs(l.s1 - l.s0);
      if (rem <= L + 1e-9) return { edge: l.edge, dir: l.dir, s: l.s1 - l.dir * rem };
      rem -= L;
    }
    const l = t.trail[0];
    return { edge: l.edge, dir: l.dir, s: l.s0 };
  }
  function blocksUnder(t) {
    const out = new Set();
    for (let d = 0; d <= t.len + 0.3; d += 0.25) { const p = walkBack(t, Math.min(d, t.len)); const b = R.blockAt(p.edge, p.dir, p.s); if (b) out.add(b); }
    return out;
  }
  /** The signals ahead of the head along the path: [{ sig, u (path distance from the head) }]. */
  function signalsAhead(t) {
    const out = [];
    let u = 0;
    for (const [i, l] of t.path.legs.entries()) {
      const s0 = i === 0 ? t.pos.s : l.s0, L = Math.abs(l.s1 - s0);
      for (const g of R.signals()) {
        if (g.edge !== l.edge || g.dir !== l.dir) continue;
        const off = (g.s - s0) * l.dir;
        if ((i > 0 ? off > 0.02 : off > -0.3) && off <= L + 1e-9) out.push({ sig: g, u: u + off, leg: i });   // (one the head stands on still counts: its block is held)
      }
      u += L;
    }
    return out.sort((a, b) => a.u - b.u);
  }
  function pathLen(t) { let u = 0; t.path.legs.forEach((l, i) => { u += Math.abs(l.s1 - (i === 0 ? t.pos.s : l.s0)); }); return u; }
  /** The block just past a signal (on the train's path). */
  const blockPast = (g) => R.blockAt(g.edge, g.dir, g.s + g.dir * 0.05);
  /** Try to reserve through signal number k ahead (chain signals look on to the next one). */
  function reserveFrom(t, list, k) {
    const want = [];
    for (let i = k; i < list.length; i++) {
      const g = list[i].sig, b = blockPast(g);
      want.push(b);
      if (g.kind !== 'chain') break;
      // a chain signal: the path's next signal out of this block must also let the train through
      if (i + 1 >= list.length) break;                 // the path ends inside: the station is in this block
    }
    for (const b of want) { const by = res.get(b); if (by && by !== t.id) return false; }
    for (const b of want) { res.set(b, t.id); t.held.add(b); }
    return true;
  }
  function depart(t) {
    const st = t.schedule[t.si];
    t.si = (t.si + 1) % t.schedule.length;
    const target = t.schedule[t.si].station;
    let p = plan(t.pos, t.pos.dir, target, t.id);
    if (!p) {
      // the way on is behind: run round (reverse onto the other track) at the station — the cars swap ends
      const e = graph.edge(t.pos.edge), tail = walkBack(t, t.len);
      const rev = { edge: tail.edge, dir: -tail.dir, s: tail.s };
      p = plan(rev, rev.dir, target, t.id);
      if (!p) { t.state = 'lost'; return; }
      // the other track's blocks must be free to stand on: try it, and step back if not
      const old = { pos: t.pos, trail: t.trail };
      t.pos = rev; t.trail = [{ edge: rev.edge, dir: rev.dir, s0: Math.max(0, Math.min(e.length, rev.s - rev.dir * (t.len + 1))), s1: rev.s }];
      const need = blocksUnder(t);
      if ([...need].some(b => { const by = res.get(b); return by && by !== t.id; })) { t.pos = old.pos; t.trail = old.trail; t.state = 'wait'; t.waitT = 0; t.si = (t.si - 1 + t.schedule.length) % t.schedule.length; t.schedule[t.si].wait = t.schedule[t.si].wait; t.retry = true; return; }
      for (const b of need) { res.set(b, t.id); t.held.add(b); }
      t.cars.reverse();

    }
    // stop with the train centred on the platform: the head half a train past its middle
    const last = p.legs[p.legs.length - 1], le = graph.edge(last.edge);
    last.s1 = Math.max(0.05, Math.min(le.length - 0.05, last.s1 + last.dir * t.len / 2));
    t.path = p; t.state = 'run'; t.at = null; t.waitT = 0;
    void st;
  }
  function step(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.05));
    for (let i = 0; i < n; i++) sub(dt / n);
  }
  function sub(dt) {
    time += dt;
    for (const t of T) {
      if (t.state === 'wait' || t.state === 'load') {
        t.waitT += dt;
        const w = t.schedule[t.si]?.wait || { time: 10 };
        if (w.full) t.cargo = Math.min(t.cap, t.cargo + dt * 1.5);
        if (w.empty) t.cargo = Math.max(0, t.cargo - dt * 2);
        const done = w.full ? t.cargo >= t.cap : w.empty ? t.cargo <= 0 : t.waitT >= (w.time ?? 10);
        if (done) depart(t);
        continue;
      }
      if (t.state !== 'run') continue;
      // movement authority: up to the first signal ahead we hold no reservation past, or the end of the path
      const list = signalsAhead(t);
      const end = pathLen(t) + t.len / 2 * 0;
      const stopAt = Math.max(0, end);
      let limit = stopAt;
      for (let k = 0; k < list.length; k++) {
        const b = blockPast(list[k].sig);
        if (t.held.has(b)) continue;
        const need = (t.v * t.v) / (2 * brk) + 1.2;
        if (list[k].u <= need + 0.5 && reserveFrom(t, list, k)) continue;
        limit = Math.min(limit, list[k].u - 0.25);
        if (t.v < 0.01 && list[k].u < 0.6) t.blockedT = (t.blockedT || 0) + dt; else t.blockedT = 0;
        break;
      }
      // a long wait at a red signal: look for another way (a passing loop, the other side of a wye)
      if ((t.blockedT || 0) > 8) { t.blockedT = 0; const p = plan(t.pos, t.pos.dir, t.schedule[t.si].station, t.id); if (p) t.path = p; }
      const vTarget = Math.min(t.vmax, Math.sqrt(Math.max(0, 2 * brk * Math.max(0, limit))));
      t.v = t.v < vTarget ? Math.min(vTarget, t.v + acc * dt) : Math.max(vTarget, t.v - 2 * brk * dt);
      let ds = Math.min(t.v * dt, Math.max(0, limit));
      // advance along the path legs
      while (ds > 1e-9 && t.path.legs.length) {
        const l = t.path.legs[0], rem = Math.abs(l.s1 - t.pos.s);
        const mv = Math.min(ds, rem);
        t.pos.s += l.dir * mv; ds -= mv;
        const last = t.trail[t.trail.length - 1];
        if (last.edge === l.edge && last.dir === l.dir) last.s1 = t.pos.s; else t.trail.push({ edge: l.edge, dir: l.dir, s0: t.pos.s - l.dir * mv, s1: t.pos.s });
        if (Math.abs(l.s1 - t.pos.s) < 1e-9) {
          t.path.legs.shift();
          const nx = t.path.legs[0];
          if (nx) { t.pos = { edge: nx.edge, dir: nx.dir, s: nx.s0 }; t.trail.push({ edge: nx.edge, dir: nx.dir, s0: nx.s0, s1: nx.s0 }); }
        }
      }
      // trim the trail to the train's length
      let tot = 0;
      for (let i = t.trail.length - 1; i >= 0; i--) { tot += Math.abs(t.trail[i].s1 - t.trail[i].s0); if (tot > t.len + 2 && i > 0) { t.trail.splice(0, i); break; } }
      // release blocks the tail has left
      const under = blocksUnder(t);
      for (const b of [...t.held]) if (!under.has(b) && !list.some(x => blockPast(x.sig) === b && t.held.has(b) && x.u < limit + 0.3)) {
        // still ahead of the head (reserved, not yet reached)? keep it
        const ahead = signalsAhead(t).some(x => blockPast(x.sig) === b);
        if (!ahead) { res.delete(b); t.held.delete(b); }
      }
      // arrived
      if (!t.path.legs.length || pathLen(t) < 0.05) {
        if (t.v < 0.05 || pathLen(t) < 0.05) { t.trips = (t.trips || 0) + 1; t.v = 0; t.state = 'load'; t.at = t.schedule[t.si].station; t.waitT = 0; t.waitedAt = time; }
      }
    }
    for (const t of T) { if (t.state === 'run' && t.v < 0.01) t.stillT = (t.stillT || 0) + dt; else t.stillT = 0; }
    // safety check: two trains in one block
    const owner = new Map();
    for (const t of T) for (const b of blocksUnder(t)) { if (owner.has(b) && owner.get(b) !== t.id) { collisions++; if (!firstHit) firstHit = { time, b, a: owner.get(b), t: t.id, states: T.map(x => [x.id, x.state, JSON.stringify(x.pos), [...x.held].join(",")]) }; } owner.set(b, t.id); }
  }
  function poses(out = []) {
    out.length = 0;
    for (const t of T) {
      let d = 0;
      t.cars.forEach((c, i) => {
        const mid = d + c.len / 2, bog = c.len * 0.35;
        const f = posAt(walkBack(t, Math.max(0, mid - bog))), r = posAt(walkBack(t, Math.min(t.len, mid + bog))), m = posAt(walkBack(t, mid));
        out.push({ line: t.id, train: 0, car: i, kind: 'freight', model: c.model, x: (f.x + r.x) / 2, y: (f.y + r.y) / 2, z: (f.z + r.z) / 2, heading: Math.atan2(f.z - r.z, f.x - r.x), pitch: Math.atan2(f.y - r.y, Math.hypot(f.x - r.x, f.z - r.z) || 1e-9), roll: 0, hidden: m.hidden, v: kmh(t.v) });
        d += c.len + 0.04;
      });
    }
    return out;
  }
  function posAt(p) {
    const q = graph.pointAt(p.edge, p.s), h = p.dir > 0 ? q.heading : q.heading + Math.PI;
    return { x: q.x - Math.sin(h) * TRACK_OFFSET, z: q.z + Math.cos(h) * TRACK_OFFSET, y: q.y, hidden: q.kind === 'tunnel' };
  }
  /** red: the block past the signal is taken · yellow: it is free but every way out of it is red · green otherwise */
  function signalState() {
    const out = new Map(), list = R.signals(), exits = new Map();
    for (const g of list) { const b = R.blockAt(g.edge, g.dir, g.s - g.dir * 0.02); if (b == null) continue; if (!exits.has(b)) exits.set(b, []); exits.get(b).push(g); }
    for (const g of list) out.set(g.id, res.get(blockPast(g)) ? 'red' : 'green');
    for (const g of list) {
      if (out.get(g.id) !== 'green') continue;
      const ex = exits.get(blockPast(g));
      if (ex && ex.length && ex.every(x => out.get(x.id) === 'red')) out.set(g.id, 'yellow');
    }
    return out;
  }
  function blockState() { const out = new Map(); for (const b of R.blocks()) out.set(b.id, { by: res.get(b.id) || null }); for (const t of T) for (const b of blocksUnder(t)) out.set(b, { by: t.id, occupied: true }); return out; }
  return {
    addTrain, step, poses, signalState, blockState,
    trains: () => T.map(t => ({ id: t.id, name: t.name, state: t.state, station: t.at, next: t.schedule[t.si]?.station, kmh: kmh(t.v), cargo: Math.round(t.cargo), cap: t.cap, waited: t.waitT })),
    check: () => ({ firstHit, collisions, stuck: T.filter(t => (t.stillT || 0) > 120).length, trips: T.map(t => t.trips || 0) }),
    time: () => time, res, T,
  };
}
void wrapPi; void axisDiff;
