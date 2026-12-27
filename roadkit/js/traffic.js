// Road Kit — traffic on the lane graph. Pure (node, a Web Worker or the page), seeded: same network + seed = same run.
//
//   const sim = createTraffic(net, graph, { seed, target, peds })
//   sim.step(dt)          seconds of game time (sub-steps at 0.1 s)
//   sim.poses(out?)       Float32Array, 12 numbers a vehicle: x, y, z, heading, pitch, type, colour, brake, turn (−1/0/1),
//                         speed (m/s), id, flags (1 = stopped at a line, 2 = changing lanes)
//   sim.signal(node, leg, left?) → 'green' | 'yellow' | 'red' | 'off'      sim.walk(node, leg) → 'walk' | 'hand'
//   sim.stats() → { vehicles, spawned, arrived, meanSpeed, stopped, queues, gridlock }
//   sim.overlay() → per lane link: { link, speed (m/s), flow (vehicles a minute), queue }
//   sim.peds() → [{ x, y, z, h }]                  pedestrians crossing at signalled crosswalks
//   sim.check() → { overlaps: [...], redRuns }    (for tests: no two vehicles in one place, nobody through a red)
//
// Car following: the Intelligent Driver Model. Lane changes: MOBIL (and a must-change toward the lane the route needs,
// harder the nearer the junction). Junctions: signals with protected and permitted lefts, actuated by the queue, walk
// phases, right turn on red after a stop; all-way stops in arrival order; stop signs on side roads (yield to the main
// road); roundabout entries yield to the ring; nobody enters a junction without room on the far side. Routing: the
// quickest way by travel time, the times updated with congestion.
import { pointOn } from './lanes.js';
import { kindOf } from './kinds.js';

export const VEHICLES = {
  car: { len: 4.6, w: 1.85, a: 1.6, b: 2.6, T: 1.3, s0: 2.4, p: 0.42, colors: 8 },
  suv: { len: 4.9, w: 1.95, a: 1.5, b: 2.6, T: 1.35, s0: 2.4, p: 0.18, colors: 8 },
  pickup: { len: 5.6, w: 2.0, a: 1.4, b: 2.5, T: 1.4, s0: 2.5, p: 0.14, colors: 8 },
  van: { len: 5.3, w: 2.0, a: 1.3, b: 2.4, T: 1.5, s0: 2.5, p: 0.07, colors: 4 },
  bus: { len: 12.2, w: 2.55, a: 0.9, b: 2.0, T: 1.7, s0: 3.0, p: 0.03, colors: 2 },
  box: { len: 8.5, w: 2.5, a: 1.0, b: 2.2, T: 1.6, s0: 3.0, p: 0.05, colors: 3 },
  semi: { len: 16.8, w: 2.6, a: 0.7, b: 1.8, T: 1.9, s0: 3.5, p: 0.05, colors: 4 },
  police: { len: 5.0, w: 1.95, a: 1.8, b: 2.8, T: 1.2, s0: 2.4, p: 0.02, colors: 1 },
};
export const VEHICLE_TYPES = Object.keys(VEHICLES);
const STEP = 0.1, YELLOW = 3.5, ALL_RED = 1.5, MIN_GREEN = 7, MAX_GREEN = 32, LEFT_GREEN = 9;

function rng(seed) { let s = (seed >>> 0) || 1; return () => (s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0, ((s >>> 0) % 1e9) / 1e9); }

export function createTraffic(net, G, { seed = 7, target = null, peds = true, railStops = null } = {}) {
  // railway level crossings: lane link → [{ s, id }]; which are active (lights on) is set from outside each step
  const rail = railStops instanceof Map ? railStops : new Map(railStops || []);
  let railOn = {};
  const rand = rng(seed);
  const L = G.links;
  const vehicles = [];
  let railRuns = 0, nextId = 1, time = 0, spawned = 0, arrived = 0, redRuns = 0, lastRed = null, stopRuns = 0, entries = 0;
  const lanesTotal = L.filter(l => l.kind === 'lane').reduce((a, l) => a + l.length, 0);
  const TARGET = target ?? Math.max(20, Math.min(420, Math.round(lanesTotal / 110)));
  // ------------------------------------------------------------------ routing graph: (edge, dir) → reachable (edge, dir)
  const key = (e, d) => e + (d > 0 ? '+' : '-');
  const laneOf = new Map();                         // key → [lane link ids]
  for (const l of L) if (l.kind === 'lane') { const k = key(l.edge, l.dir); if (!laneOf.has(k)) laneOf.set(k, []); laneOf.get(k).push(l.id); }
  /** Lane links reachable from a lane link's end, through connectors / rings (BFS, depth-limited). */
  const reachCache = new Map();
  function reachFrom(id) {
    if (reachCache.has(id)) return reachCache.get(id);
    const out = new Map();     // key(edge, dir) → first link after id on the way there
    const q = L[id].next.map(n => [n, n]);
    const seen = new Set(q.map(x => x[0]));
    while (q.length) {
      const [cur, first] = q.shift();
      const l = L[cur];
      if (l.kind === 'lane') { const k = key(l.edge, l.dir); if (!out.has(k)) out.set(k, first); continue; }
      for (const n of l.next) if (!seen.has(n) && seen.size < 64) { seen.add(n); q.push([n, first]); }
    }
    reachCache.set(id, out);
    return out;
  }
  const trans = new Map();   // key → Set of keys
  for (const [k, ids] of laneOf) { const s = new Set(); for (const id of ids) for (const k2 of reachFrom(id).keys()) s.add(k2); trans.set(k, s); }
  const lenOf = new Map(); for (const [k, ids] of laneOf) lenOf.set(k, L[ids[0]].length);
  const speedOf = new Map(); for (const [k, ids] of laneOf) speedOf.set(k, L[ids[0]].speed);
  const delay = new Map();   // congestion: measured speed per key (EMA)
  function route(fromK, toK) {
    const dist = new Map([[fromK, 0]]), prev = new Map(), open = [[0, fromK]];
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]);
      const [d, k] = open.shift();
      if (k === toK) break;
      if (d > (dist.get(k) ?? Infinity)) continue;
      for (const k2 of trans.get(k) || []) {
        const sp = Math.max(1.5, delay.get(k2) ?? speedOf.get(k2) ?? 10);
        const nd = d + (lenOf.get(k2) || 10) / sp + 4;
        if (nd < (dist.get(k2) ?? Infinity)) { dist.set(k2, nd); prev.set(k2, k); open.push([nd, k2]); }
      }
    }
    if (!dist.has(toK)) return null;
    const path = [toK]; let k = toK;
    while (prev.has(k)) { k = prev.get(k); path.unshift(k); }
    return path;
  }
  // sources and sinks: lanes leaving / entering the map at road ends (single-leg nodes)
  const endNodes = new Set(net.nodes().filter(n => n.legs === 1).map(n => n.id));
  const sources = [], sinks = [];
  for (const [k, ids] of laneOf) {
    const l = L[ids[0]];
    if (endNodes.has(l.from)) sources.push(k);
    if (endNodes.has(l.to)) sinks.push(k);
  }
  // ------------------------------------------------------------------ signals
  const ctl = new Map();
  for (const [nid, info] of G.nodes) {
    if (info.control !== 'signal') continue;
    const n = net.node(nid), legs = net.legs(nid);
    // two groups by axis: the legs most nearly opposite leg 0, and the others
    const axis = legs[0].h;
    const group = legs.map(lg => Math.abs(Math.cos(lg.h - axis)) > 0.7 ? 0 : 1);
    const groups = [0, 1].filter(gi => group.some(x => x === gi));
    const phases = [];
    for (const gi of groups) {
      const hasLeft = [...info.approaches.entries()].some(([li, ids]) => group[li] === gi && ids.length >= 2);
      if (hasLeft) phases.push({ group: gi, left: true });
      phases.push({ group: gi, left: false });
    }
    ctl.set(nid, { node: nid, group, phases, k: 0, t: 0, state: 'green', approaches: info.approaches, n });
  }
  function stepSignals(dt) {
    for (const c of ctl.values()) {
      c.t += dt;
      const ph = c.phases[c.k];
      if (c.state === 'green') {
        const demandHere = demand(c, ph), others = c.phases.some((p, i) => i !== c.k && demand(c, p));
        const max = ph.left ? LEFT_GREEN + 6 : MAX_GREEN;
        if (c.t >= (ph.left ? 5 : MIN_GREEN) && ((!demandHere && others) || c.t >= max)) { c.state = 'yellow'; c.t = 0; }
      } else if (c.state === 'yellow' && c.t >= YELLOW) { c.state = 'allred'; c.t = 0; }
      else if (c.state === 'allred' && c.t >= ALL_RED) {
        // next phase with demand (a protected left only runs when someone waits for it)
        for (let i = 1; i <= c.phases.length; i++) { const k = (c.k + i) % c.phases.length; if (!c.phases[k].left || demand(c, c.phases[k])) { c.k = k; break; } }
        c.state = 'green'; c.t = 0;
      }
    }
  }
  function demand(c, ph) {
    for (const [li, ids] of c.approaches) {
      if (c.group[li] !== ph.group) continue;
      for (const id of ids) for (const v of onLink[id] || []) if (L[id].length - v.s < 45 && (!ph.left || v.move === 'left')) return true;
    }
    return false;
  }
  /** What a driver on leg `leg` making `move` sees. */
  function signalFor(nid, leg, move) {
    const c = ctl.get(nid); if (!c) return { light: 'off' };
    const ph = c.phases[c.k], mine = c.group[leg] === ph.group;
    if (!mine || c.state === 'allred') return { light: 'red' };
    if (ph.left) return move === 'left' ? { light: c.state === 'green' ? 'green' : 'yellow', protected: true } : { light: 'red' };
    return { light: c.state === 'green' ? 'green' : 'yellow', permitted: move === 'left' };
  }
  // ------------------------------------------------------------------ pedestrians at signalled crosswalks
  const pedList = [];
  function stepPeds(dt) {
    if (!peds) return;
    for (const c of ctl.values()) {
      const legs = net.legs(c.node);
      for (let li = 0; li < legs.length; li++) {
        // a crosswalk across leg li is walked when the OTHER group runs straight (parallel traffic)
        const walk = c.state === 'green' && !c.phases[c.k].left && c.group[li] !== c.phases[c.k].group && c.t < 14;
        c.walk = c.walk || {}; c.walk[li] = walk;
        if (walk && rand() < dt * 0.06) {
          const g = G.geos?.get(c.node);
          const cw = g?.crosswalks.find(x => x.leg === li);
          if (cw) { const dir = rand() < 0.5 ? 1 : -1; pedList.push({ node: c.node, leg: li, a: dir > 0 ? cw.a : cw.b, b: dir > 0 ? cw.b : cw.a, t: 0, len: Math.hypot(cw.b.x - cw.a.x, cw.b.z - cw.a.z), v: 1.2 + rand() * 0.4, off: (rand() - 0.5) * 2.2, h: cw.h }); }
        }
      }
    }
    for (let i = pedList.length - 1; i >= 0; i--) { const p = pedList[i]; p.t += p.v * dt; if (p.t > p.len) pedList.splice(i, 1); }
  }
  const pedOn = (node, leg) => pedList.some(p => p.node === node && p.leg === leg);

  // ------------------------------------------------------------------ vehicles
  let onLink = [];
  function index() {
    onLink = new Array(L.length);
    for (const v of vehicles) { (onLink[v.link] ||= []).push(v); }
    for (const arr of onLink) if (arr) arr.sort((a, b) => a.s - b.s);
  }
  function pickType() { let r = rand(); for (const t of VEHICLE_TYPES) { r -= VEHICLES[t].p; if (r <= 0) return t; } return 'car'; }
  function spawn() {
    if (!sources.length || !sinks.length) return;
    const from = sources[Math.floor(rand() * sources.length)];
    let to = sinks[Math.floor(rand() * sinks.length)];
    if (to === from) return;
    const path = route(from, to);
    if (!path || path.length < 2) return;
    const lanes = laneOf.get(from), id = lanes[Math.floor(rand() * lanes.length)];
    const first = (onLink[id] || [])[0];
    const type = pickType(), P = VEHICLES[type];
    if (first && first.s < P.len + 8) return;
    const v = { id: nextId++, type, P, link: id, s: 0, v: Math.min(L[id].speed, first ? first.v : L[id].speed) * 0.8, acc: 0, path, pi: 0, color: Math.floor(rand() * P.colors), lc: null, lcT: 0, stopT: 0, arrive: Infinity, commit: null, turn: 0, desire: 0.9 + rand() * 0.2, born: time };
    vehicles.push(v); spawned++;
    (onLink[id] ||= []).unshift(v);
  }
  /** The link this vehicle will take after `link` toward its route (or null: it must change lanes first). */
  function nextFor(v, link) {
    const l = L[link];
    if (l.kind !== 'lane') {
      if (l.next.length === 1) return l.next[0];
      // a ring: carry on round, or take the exit toward the route
      const want = v.path[v.pi + 1];
      for (const n of l.next) { const m = L[n]; if (m.kind === 'conn' && m.toLink != null && key(L[m.toLink].edge, L[m.toLink].dir) === want) return n; }
      return l.next.find(n => L[n].kind === 'ring') ?? l.next[0];
    }
    const want = v.path[v.pi + 1];
    if (!want) return null;
    return reachFrom(link).get(want) ?? null;
  }
/** A driver in a lane that doesn't lead where they meant to go takes the way it does lead, and plans again from there. */
  function reroute(v) {
    const l = L[v.link];
    if (l.kind !== 'lane') return;
    const dest = v.path[v.path.length - 1];
    let best = null;
    for (const [k2] of reachFrom(v.link)) {
      const p = k2 === dest ? [k2] : route(k2, dest);
      if (!p) continue;
      if (!best || p.length < best.length) best = p;
    }
    const here = key(l.edge, l.dir);
    if (best) { v.path = [here, ...best]; v.pi = 0; v.rerouted = (v.rerouted || 0) + 1; }
    else { const any = [...reachFrom(v.link).keys()][0]; v.path = any ? [here, any] : [here]; v.pi = 0; }
  }
  /** Lanes (of v's current edge and direction) from which the route continues. */
  function goodLane(v, link) { return nextFor(v, link) != null || !v.path[v.pi + 1]; }

  function idm(v, gap, dv, v0) {
    const P = v.P, sStar = P.s0 + Math.max(0, v.v * P.T + v.v * dv / (2 * Math.sqrt(P.a * P.b)));
    const free = 1 - Math.pow(Math.max(0, v.v) / Math.max(0.1, v0), 4);
    return P.a * (free - (gap > 0.1 ? (sStar / gap) ** 2 : 100));
  }
  /** The nearest thing ahead: { gap, dv, stop: true when it is a stop line }. Looks up to 160 m along the planned path. */
  /** A level crossing with its lights on, ahead on this link: the gap to its stop point (6.5 m before the rails). */
  function railGap(link, s, base, P) {
    const list = rail.get(link); if (!list) return Infinity;
    let g = Infinity;
    for (const r of list) { const stopAt = r.s - 6.5; if (railOn[r.id] && stopAt > s - 0.3) g = Math.min(g, base + stopAt - s + P.s0); }
    return g;
  }
  function ahead(v, link = v.link, s = v.s, plan = true) {
    let gap = Infinity, dv = 0, stopLine = null;
    const arr = onLink[link] || [];
    const rg = railGap(link, s, 0, v.P);
    for (const o of arr) if (o !== v && o.s > s) { const g0 = o.s - o.P.len - s; return g0 <= rg ? { gap: g0, dv: v.v - o.v, who: o } : { gap: rg, dv: v.v, stop: true, rail: true }; }
    if (rg < Infinity) return { gap: rg, dv: v.v, stop: true, rail: true };
    let dist = L[link].length - s, cur = link, guard = 0;
    // the end of this link: a junction entry check, a lane drop, or a lane that doesn't lead on
    while (dist < 160 && guard++ < 6) {
      const l = L[cur];
      const nx = plan ? nextFor(v, cur) : l.next[0];
      const block = l.kind === 'lane' ? mustStop(v, cur, nx, dist) : null;
      if (block) { stopLine = { gap: dist - 1.0 + v.P.s0, dv: v.v }; break; }
      if (nx == null) { if (v.path[v.pi + (cur === v.link ? 1 : 2)]) stopLine = { gap: dist - 1.0 + v.P.s0, dv: v.v }; break; }
      const rg2 = railGap(nx, 0, dist, v.P);
      const o = (onLink[nx] || [])[0];
      if (o && dist + o.s - o.P.len <= rg2) { gap = dist + o.s - o.P.len; dv = v.v - o.v; return { gap, dv, who: o }; }
      if (rg2 < Infinity) return { gap: rg2, dv: v.v, stop: true, rail: true };
      // vehicles on other connectors merging into the same place: keep clear of the nearest
      dist += L[nx].length; cur = nx;
    }
    return stopLine ? { ...stopLine, stop: true } : { gap, dv };
  }
  /** Must the vehicle stop at the end of lane `link` (about to enter connector `nx`)? */
  function mustStop(v, link, nx, dist) {
    if (nx == null) return false;
    const l = L[link], c = L[nx];
    if (c.kind === 'lane' || c.kind === 'ring') return false;   // flow node / straight on
    if (v.commit === nx) return false;
    const rule = l.end?.rule || 'free';
    const nid = c.node;
    if (rule === 'signal') {
      const sig = signalFor(nid, c.inLeg, c.move);
      if (sig.light === 'red') {
        // right on red: after a full stop, when the way is clear
        if (c.move === 'right' && v.stopT > 1.2 && dist < 2 && canEnter(v, nx, 'all')) return false;
        return true;
      }
      if (sig.light === 'yellow' && !v.commit) { const need = v.v * v.v / (2 * 3.2); if (need < dist - 1) return true; }
      if (sig.permitted) return !canEnter(v, nx, 'permitted');
      return !canEnter(v, nx, 'protected');
    }
    if (rule === 'stop') {
      if (dist > 3 || v.stopT < 0.8) return true;
      const info = G.nodes.get(nid);
      if (info.control === 'allstop') {
        // in arrival order: anyone waiting at another stop line who came first goes first
        for (const [li, ids] of info.approaches) for (const id of ids) {
          if (id === link) continue;
          const w = (onLink[id] || []).at(-1);
          if (w && L[id].length - w.s < 3 && w.stopT > 0.5 && w.arrive < v.arrive) return true;
        }
        return !canEnter(v, nx, 'all');
      }
      return !canEnter(v, nx, 'minor');
    }
    if (rule === 'yield') return !canEnter(v, nx, 'yield');
    if (rule === 'yield-right' || rule === 'free') return !canEnter(v, nx, rule === 'free' ? 'major' : 'minor');
    return false;
  }
  /** Is the way through connector `id` free for v? mode: how much it must yield to. */
  let why = null;
  function canEnter(v, id, mode) {
    const c = L[id];
    why = null;
    // room on the far side (don't block the box)
    const out = c.toLink != null ? L[c.toLink] : null;
    if (out) {
      // blocked only by a slow queue whose tail is near the start of the far lane (a short lane may be empty and too short)
      const last = (onLink[out.id] || [])[0];
      let room = last ? last.s - last.P.len : Infinity;
      for (const o of onLink[id] || []) room -= o.P.len + 2;
      if (last && last.v < 2.5 && room < v.P.len + 2.5) { why = 'room'; return false; }
      if (!last && (onLink[id] || []).some(o => o.v < 1)) { why = 'room'; return false; }
    }
    // vehicles in the junction on a crossing path that have not yet passed the crossing point
    for (const cf of c.conflicts) {
      for (const o of onLink[cf.link] || []) if (o !== v && o.s - o.P.len < cf.theirAt + 1.5) { why = 'inside:' + o.id + ':' + L[cf.link].kind; return false; }
    }
    // pedestrians on the crosswalk this turn crosses
    if ((c.move === 'right' || c.move === 'left') && (pedOn(c.node, c.outLeg) || pedOn(c.node, c.inLeg))) return false;
    if (mode === 'protected' || mode === 'major') {
      if (mode === 'major') return true;
      return true;
    }
    // yield: anyone coming toward a crossing connector who has priority and will be there soon
    for (const cf of c.conflicts) {
      const other = L[cf.link];
      if (other.kind === 'ring') { if (ringComing(other, 3.2)) return false; continue; }
      const from = other.fromLink != null ? L[other.fromLink] : null;
      if (!from) continue;
      for (const o of onLink[from.id] || []) {
        if (o === v || nextFor(o, from.id) !== other.id) continue;
        const d = from.length - o.s, eta = d / Math.max(1, o.v);
        if (o.v < 0.5 && (mode === 'all' || o.stopT > 0 || d > 8)) continue;          // standing: not coming yet
        why = 'yield:' + o.id;
        if (mode === 'permitted') {
          // a permitted left yields to traffic going straight or right from the opposite approach (on green)
          if (other.move === 'left') continue;
          const sig = signalFor(other.node, other.inLeg, other.move);
          if (sig.light === 'red') continue;
          if (eta < 4.5 && d < 70) return false;
        } else if (mode === 'minor') {
          const r = from.end?.rule;
          if ((r === 'free' || r === 'yield-right') && eta < 4.5 && d < 70) return false;
        } else if (mode === 'yield' || mode === 'all') {
          if (eta < 3.5 && d < 50) return false;
        }
      }
    }
    return true;
  }
  function ringComing(ring, within) {
    // any vehicle on this ring link or the one feeding it, close to its end
    for (const o of onLink[ring.id] || []) if (ring.length - o.s < Math.max(6, o.v * within)) return true;
    const prev = L.find(x => x.kind === 'ring' && x.next.includes(ring.id) && x.node === ring.node);
    if (prev) for (const o of onLink[prev.id] || []) if (prev.length - o.s < o.v * within && o.v > 1) return true;
    return false;
  }

  // ------------------------------------------------------------------ lane changes (MOBIL + must-change)
  function laneChange(v) {
    const l = L[v.link];
    if (l.kind !== 'lane' || v.lc) return;
    const toEnd = l.length - v.s;
    if (toEnd < 12 && !l.dropsAt) return;
    const here = goodLane(v, v.link) && !l.dropsAt;
    const cur = accelOn(v, v.link, v.s);
    let best = null;
    for (const side of ['left', 'right']) {
      const nid = l[side];
      if (nid == null) continue;
      const n = L[nid], s2 = v.s * n.length / l.length;
      if (s2 < 3 || s2 > n.length - 3) continue;
      // safety: the new follower must not brake harder than 4 m/s²
      const arr = onLink[nid] || [];
      let lead = null, follow = null;
      for (const o of arr) { if (o.s >= s2) { lead = o; break; } follow = o; }
      if (lead && lead.s - lead.P.len - s2 < 2) continue;
      if (follow && s2 - v.P.len - follow.s < 2) continue;
      const urgent = (l.dropsAt || !here) && toEnd < 40;
      if (follow) { const g = s2 - v.P.len - follow.s; const af = idmRaw(follow, g, follow.v - v.v); if (af < (urgent ? -7 : -4)) continue; }
      const aNew = accelOn(v, nid, s2);
      const good = goodLane(v, nid) && !n.dropsAt;
      let gain = aNew - cur;
      if (!here && good) gain += 3 + 200 / Math.max(10, toEnd);
      if (here && !good) gain -= 8;
      if (v.mustRight && side === 'right') gain += 0.6;
      if (gain > (here ? 0.35 : 0.05) && (!best || gain > best.gain)) best = { nid, s2, gain, side };
    }
    if (best) { v.lc = { from: v.link, t: 0, dur: 2.6, side: best.side }; v.link = best.nid; v.s = best.s2; v.commit = null; }
  }
  function idmRaw(v, gap, dv) { return idm(v, gap, dv, L[v.link].speed * v.desire); }
  function accelOn(v, link, s) { const a = ahead(v, link, s); return idm(v, a.gap, a.dv, L[link].speed * v.desire); }

  // ------------------------------------------------------------------ the step
  function sub(dt) {
    time += dt;
    stepSignals(dt);
    stepPeds(dt);
    index();
    // accelerations first (all from the same picture), then moves
    for (const v of vehicles) {
      const l = L[v.link];
      const a = ahead(v);
      const v0 = l.speed * v.desire;
      v.acc = Math.max(-8, idm(v, a.gap, a.dv, v0));
      v.atLine = !!a.stop && L[v.link].length - v.s < 3;
      v.brake = v.acc < -0.6 || v.v < 0.3;
      const toLine = L[v.link].length - v.s;
      if (a.stop && toLine < 3 && v.v < 0.3) { v.stopT += dt; if (v.arrive === Infinity) v.arrive = time; } else if (v.v > 1) v.stopT = 0;
      if (Math.floor(time / 0.5) !== Math.floor((time - dt) / 0.5)) { laneChange(v); const l2 = L[v.link]; if (l2.kind === 'lane' && l2.length - v.s < 25 && v.v < 2 && nextFor(v, v.link) == null && v.path[v.pi + 1]) reroute(v); }
    }
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      v.v = Math.max(0, v.v + v.acc * dt);
      let ds = v.v * dt;
      // never into the one ahead (a hard floor on top of the model)
      const a = ahead(v);
      if (a.gap < Infinity) ds = Math.min(ds, Math.max(0, a.gap - 0.4 + (a.stop ? 1.0 : 0)));
      if (ds < v.v * dt - 1e-6 && v.v > 0) v.v = ds / dt;
      { const list = rail.get(v.link); if (list) for (const r of list) if (railOn[r.id] && v.s < r.s - 6.5 - 0.5 && v.s + ds >= r.s - 2) railRuns++; }
      v.s += ds;
      if (v.lc) { v.lc.t += dt; if (v.lc.t >= v.lc.dur) v.lc = null; }
      // onto the next link
      let guard = 0;
      while (v.s >= L[v.link].length && guard++ < 4) {
        const l = L[v.link];
        const nx = nextFor(v, v.link);
        if (nx == null && v.path[v.pi + 1]) reroute(v);
        if (nextFor(v, v.link) == null) {
          if (!v.path[v.pi + 1]) { vehicles.splice(i, 1); arrived++; break; }
          // stuck at a lane end that does not lead on (a missed lane change): wait there
          v.s = l.length; v.v = 0; break;
        }
        const nx2 = nextFor(v, v.link), n = L[nx2];
        if (l.kind === 'lane' && n.kind === 'conn') {
          const rule = l.end?.rule;
          entries++;
          // through a stop sign without stopping
          if (rule === 'stop' && time > 5 && !(v.commit === nx2 && v.commitStop >= 0.8)) stopRuns++;
          // through a red light without having been let through (a green, a yellow too late to stop, a right on red after a stop)
          if (rule === 'signal') { const sig = signalFor(n.node, n.inLeg, n.move); if (sig.light === "red" && v.commit == null && time > 5) { redRuns++; lastRed = { id: v.id, node: n.node, move: n.move, t: time }; } }
        }
        v.s -= l.length; v.link = nx2; v.commit = null; v.stopT = 0; v.arrive = Infinity;
        if (n.kind === 'lane') {
          const k = key(n.edge, n.dir);
          const idx = v.path.indexOf(k, v.pi);
          if (idx >= 0) v.pi = idx;
          v.turn = 0;
        }
        v.move = n.move;
      }
      if (i < vehicles.length && vehicles[i] === v) {
        // commit to the junction once moving into it
        const l = L[v.link];
        if (l.kind === 'lane' && !v.commit && l.length - v.s < 3) { const c = nextFor(v, v.link); if (c != null && !mustStop(v, v.link, c, l.length - v.s)) { v.commit = c; v.commitStop = v.stopT; } }
        // indicators: a turn or a lane change ahead
        const nx = l.kind === 'lane' && l.length - v.s < 60 ? nextFor(v, v.link) : null;
        v.turn = v.lc ? (v.lc.side === 'left' ? -1 : 1) : nx != null && L[nx].kind === 'conn' ? (L[nx].move === 'left' ? -1 : L[nx].move === 'right' ? 1 : 0) : 0;
        v.move = nx != null ? L[nx].move : v.move;
      }
    }
    // congestion for routing: measured speeds per road direction
    if (Math.floor(time / 5) !== Math.floor((time - dt) / 5)) {
      const acc = new Map();
      for (const v of vehicles) { const l = L[v.link]; if (l.kind !== 'lane') continue; const k = key(l.edge, l.dir); const a = acc.get(k) || [0, 0]; a[0] += v.v; a[1]++; acc.set(k, a); }
      for (const [k, [s, n]] of acc) delay.set(k, 0.7 * (delay.get(k) ?? speedOf.get(k)) + 0.3 * Math.max(1.5, s / n));
      for (const k of delay.keys()) if (!acc.has(k)) delay.set(k, 0.8 * delay.get(k) + 0.2 * speedOf.get(k));
      flowTick();
    }
    // keep the town busy
    const want = TARGET - vehicles.length;
    if (want > 0) for (let k = 0; k < Math.min(3, Math.ceil(want / 20)); k++) if (rand() < dt * 6) spawn();
  }
  // counts per road (vehicles a minute) and queues
  const counts = new Map(); let countT = 0;
  function flowTick() { countT += 5; }
  function step(dt) {
    if (!(dt > 0)) return;
    const n = Math.max(1, Math.ceil(dt / STEP));
    for (let i = 0; i < n; i++) sub(dt / n);
  }
  // ------------------------------------------------------------------ output
  function poses(out = null) {
    const N = vehicles.length;
    if (!out || out.length < N * 12) out = new Float32Array(Math.max(16, N) * 12);
    vehicles.forEach((v, i) => {
      const l = L[v.link];
      const P = v.P, back = Math.max(0, v.s - P.len);
      const f = pointOn(l, v.s - P.len * 0.15), r = pointOn(l, back + P.len * 0.15);
      let x = (f.x + r.x) / 2, y = (f.y + r.y) / 2, z = (f.z + r.z) / 2;
      const h = Math.atan2(f.z - r.z, f.x - r.x), pitch = Math.atan2(f.y - r.y, Math.hypot(f.x - r.x, f.z - r.z) || 1);
      if (v.lc && L[v.lc.from]) {
        // slide over from the old lane
        const q = pointOn(L[v.lc.from], v.s * L[v.lc.from].length / l.length - P.len / 2), t = v.lc.t / v.lc.dur, k = 1 - t * t * (3 - 2 * t);
        x += (q.x - x) * k; z += (q.z - z) * k;
      }
      const o = i * 12;
      out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = h; out[o + 4] = pitch; out[o + 5] = VEHICLE_TYPES.indexOf(v.type);
      out[o + 6] = v.color; out[o + 7] = v.brake ? 1 : 0; out[o + 8] = v.turn; out[o + 9] = v.v; out[o + 10] = v.id; out[o + 11] = (v.atLine ? 1 : 0) | (v.lc ? 2 : 0);
    });
    return { data: out, count: N };
  }
  function stats() {
    const n = vehicles.length;
    const stopped = vehicles.filter(v => v.v < 0.3).length;
    const queues = {};
    for (const [nid, info] of G.nodes) { let q = 0; for (const ids of info.approaches.values()) for (const id of ids) q += (onLink[id] || []).filter(v => v.v < 1 && L[id].length - v.s < 80).length; if (q) queues[nid] = q; }
    const longStop = vehicles.filter(v => time - (v.lastMove ?? v.born) > 180).length;
    return { lastRed, stopRuns, entries, time, vehicles: n, target: TARGET, spawned, arrived, meanSpeed: n ? vehicles.reduce((a, v) => a + v.v, 0) / n : 0, stopped, queues, redRuns, gridlock: longStop };
  }
  function overlay() {
    const out = [];
    for (const l of L) {
      if (l.kind !== 'lane') continue;
      const arr = onLink[l.id] || [];
      const sp = arr.length ? arr.reduce((a, v) => a + v.v, 0) / arr.length : null;
      out.push({ link: l.id, edge: l.edge, dir: l.dir, speed: sp, limit: l.speed, count: arr.length, queue: arr.filter(v => v.v < 1).length });
    }
    return out;
  }
  function check() {
    // overlaps: on each link, consecutive vehicles never closer than 0.2 m bumper to bumper
    const overlaps = [];
    index();
    for (const arr of onLink) if (arr) for (let i = 1; i < arr.length; i++) { const g = arr[i].s - arr[i].P.len - arr[i - 1].s; if (g < -0.2) overlaps.push({ link: arr[i].link, gap: g }); }
    return { overlaps, redRuns };
  }
  // track "last moved" for the gridlock count
  const origStep = sub;
  function trackedSub(dt) { origStep(dt); for (const v of vehicles) if (v.v > 0.5) v.lastMove = time; }
  // seed the roads with traffic so the first look isn't empty
  index();
  for (let k = 0; k < TARGET * 3 && vehicles.length < TARGET * 0.85; k++) { spawn(); const v = vehicles[vehicles.length - 1]; if (v && v.s === 0 && v.born === time) { const l = L[v.link]; v.s = Math.min(l.length - 5, rand() * l.length); index(); } }
  return {
    step: dt => { if (!(dt > 0)) return; const n = Math.max(1, Math.ceil(dt / STEP)); for (let i = 0; i < n; i++) trackedSub(dt / n); },
    poses, stats, overlay, check,
    signal: (node, leg, left = false) => { const c = ctl.get(node); if (!c) return 'off'; const s = signalFor(node, leg, left ? 'left' : 'straight'); return s.light; },
    walk: (node, leg) => ctl.get(node)?.walk?.[leg] ? 'walk' : 'hand',
    peds: () => pedList.map(p => { const t = p.t / p.len, dx = (p.b.x - p.a.x) / p.len, dz = (p.b.z - p.a.z) / p.len; return { x: p.a.x + (p.b.x - p.a.x) * t + p.h * 0 - dz * p.off, y: (p.a.y ?? 0) + ((p.b.y ?? 0) - (p.a.y ?? 0)) * t + 0.15, z: p.a.z + (p.b.z - p.a.z) * t + dx * p.off, h: Math.atan2(dz, dx) }; }),
    debug() {
      index();
      return vehicles.filter(v => v.v < 0.3).map(v => {
        const l = L[v.link], a = ahead(v), nx = nextFor(v, v.link);
        let reason = null; if (nx != null && L[nx].kind === 'conn') { const m = l.end?.rule; canEnter(v, nx, m === 'free' ? 'major' : m === 'stop' ? 'minor' : m === 'yield' ? 'yield' : 'protected'); reason = why; }
        return { reason, id: v.id, kind: l.kind, link: v.link, edge: l.edge, node: l.node ?? l.to, toEnd: +(l.length - v.s).toFixed(1), stop: !!a.stop, leader: a.who?.id ?? null, nextNull: nx == null, rule: l.end?.rule, nk: nx != null ? L[nx].kind : null, move: nx != null ? L[nx].move : null, drops: !!l.dropsAt, want: v.path[v.pi + 1] || null };
      });
    },
    setRail: on => { railOn = on || {}; },
    railRuns: () => railRuns,
    vehicles: () => vehicles, time: () => time, TARGET, ctl, step_: step, kindOf,
  };
}
