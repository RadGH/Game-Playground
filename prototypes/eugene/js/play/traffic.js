// Eugene Drive — Road Kit traffic near you (js/world/traffic-worker.js runs it) drawn with Road Kit's vehicles, and the
// signal heads of every built square driven by the same signals the cars obey (matched by place and heading), or by a
// steady two-phase cycle where the traffic area does not reach.
//
//   const T = createTrafficNear({ THREE, scene, chunks, view })
//   T.update(dt, x, z) · T.setOn(on) · T.stats()
import { createVehicleLayer } from '../../../../roadkit/js/vehicles.js';
import { clipWays } from '../world/chunkbuild.js';

const AREA = 760, MOVE = 420;           // metres round you that have traffic; rebuilt when you are this far from its middle

export function createTrafficNear({ THREE, scene, chunks, view, density = 1 }) {
  const layer = createVehicleLayer(THREE, scene, { max: 420 });
  const T = { on: true, worker: null, busy: false, frame: null, centre: null, gen: 0, nodes: [], building: false, cycle: 0 };
  function rebuild(x, z) {
    // (the cars drawn stay until the new area's first frame: no empty streets while it builds)
    T.gen++; T.busy = false;
    if (T.worker) { T.worker.terminate(); T.worker = null; }
    // the roads of the built squares round (x, z), cut to the area (cars come and go at its edges)
    const ways = [], signals = [], stops = [], allStops = [];
    for (const sq of chunks.loaded.values()) {
      if (sq.state !== 'ready' || !sq.chunk) continue;
      if (sq.x0 > x + AREA || sq.x0 + 512 < x - AREA || sq.z0 > z + AREA || sq.z0 + 512 < z - AREA) continue;
      for (const r of sq.chunk.roads) if (r.kind !== 'path' && r.kind !== 'alley' && r.kind !== 'dirt' && r.kind !== 'gravel') ways.push(r);
      signals.push(...sq.chunk.signals); stops.push(...sq.chunk.stops); allStops.push(...sq.chunk.allStops);
    }
    const near = clipWays(ways, x - AREA, z - AREA, x + AREA, z + AREA).map(w => ({ pts: w.pts, ys: w.ys, kind: w.kind, lanes: w.lanes, name: w.name, route: w.route, bridge: w.bridge, tunnel: w.tunnel }));
    T.centre = [x, z]; T.age = 0; T.squares = countNear(x, z);
    if (!near.length || !T.on) return;
    const gen = T.gen;
    const w = new Worker(new URL('../world/traffic-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = e => {
      if (gen !== T.gen) return;
      const m = e.data;
      if (m.type === 'ready') { T.busy = false; T.nodes = m.nodes; T.vehicles = m.vehicles; matchSignals(); return; }
      if (m.type === 'frame') { if (T.frame?.poses?.buffer?.byteLength) { /* the old buffer went back with give */ } T.frame = m; T.busy = false; return; }
      if (m.type === 'error') console.error('traffic', m.message);
    };
    w.onerror = err => { console.warn('traffic worker', err.message); w.terminate(); if (T.worker === w) T.worker = null; };
    const target = Math.round(Math.min(320, near.reduce((a, r) => a + r.pts.length, 0) * 0.35) * density);
    w.postMessage({ type: 'init', ways: near, signals, stops, allStops, seed: 7, target });
    T.worker = w; T.busy = true;
  }
  // each square's signal heads → the traffic node at the same place, its legs matched by heading
  const links = new Map();         // sq key → Map(chunk node id → { id, legs: [traffic leg index…] })
  function matchSignals() {
    links.clear();
    for (const [k, sq] of chunks.loaded) {
      if (!sq.net) continue;
      const m = new Map();
      for (const n of sq.net.nodes()) {
        if (n.control !== 'signal') continue;
        const t = T.nodes.find(q => Math.abs(q.x - n.x) < 1.5 && Math.abs(q.z - n.z) < 1.5);
        if (!t) continue;
        const legs = sq.net.legs(n.id).map(l => { let best = 0, bd = Infinity; t.legs.forEach((h, i) => { const d = Math.abs(Math.atan2(Math.sin(h - l.h), Math.cos(h - l.h))); if (d < bd) { bd = d; best = i; } }); return best; });
        m.set(n.id, { id: t.id, legs });
      }
      links.set(k, m);
    }
  }
  const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
  function cycleState(sq, it, left) {
    // a steady two-phase cycle: legs along the first leg's axis, then the cross axis
    const legs = sq.net.legs(it.node); if (!legs.length) return 'red';
    const axis = Math.abs(Math.cos(legs[it.leg]?.h - legs[0]?.h)) > 0.7 ? 0 : 1;
    const t = (T.cycle + hash(it.node + sq.x0) % 40) % 52, rel = (t - axis * 26 + 52) % 52;
    if (left) return rel < 20 ? 'green' : rel < 23.5 ? 'yellow' : 'red';
    return rel < 20 ? 'green' : rel < 23.5 ? 'yellow' : 'red';
  }
  let sigT = 0;
  function driveSignals(dt) {
    sigT -= dt; if (sigT > 0) return; sigT = 0.25;
    const f = T.frame;
    for (const [k, sq] of chunks.loaded) {
      if (!sq.props || !sq.net) continue;
      const L = links.get(k);
      const state = (it, left) => {
        const ln = L?.get(it.node), row = ln && f?.signals?.[ln.id];
        if (row) { const s = row[ln.legs[it.leg] * 3 + (left ? 1 : 0)]; return s === 'off' || !s ? 'red' : s; }
        return cycleState(sq, it, left);
      };
      sq.props.setSignals((it, head, left) => state(it, left), it => {
        const ln = L?.get(it.node), row = ln && f?.signals?.[ln.id];
        if (row) return row[ln.legs[it.leg] * 3 + 2] || 'hand';
        return cycleState(sq, { node: it.node, leg: (it.leg + 1) % Math.max(1, sq.net.legs(it.node).length) }, false) === 'green' ? 'walk' : 'hand';
      });
    }
  }
  /** Built squares within the traffic area (a rebuild once more of them have arrived). */
  function countNear(x, z) { let n = 0; for (const sq of chunks.loaded.values()) if (sq.state === 'ready' && sq.x0 <= x + AREA && sq.x0 + 512 >= x - AREA && sq.z0 <= z + AREA && sq.z0 + 512 >= z - AREA) n++; return n; }
  let lastKeys = '';
  return {
    layer,
    update(dt, x, z) {
      T.cycle += dt;
      T.age = (T.age || 0) + dt;
      const moved = !T.centre || Math.hypot(x - T.centre[0], z - T.centre[1]) > MOVE;
      // early on, more squares arriving round the area are worth a rebuild (cars appear on their roads)
      const grown = T.centre && T.age > 6 && (T.regrow || 0) < 3 && countNear(T.centre[0], T.centre[1]) > T.squares;
      if (grown) T.regrow = (T.regrow || 0) + 1; else if (moved) T.regrow = 0;
      if (T.on && (moved ? chunks.isReady(x, z, 260) : grown)) rebuild(moved ? x : T.centre[0], moved ? z : T.centre[1]);
      const keys = chunks.loadedKeys().join('|'); if (keys !== lastKeys && T.nodes.length) { lastKeys = keys; matchSignals(); }
      if (T.worker && !T.busy && T.on) { T.busy = true; T.worker.postMessage({ type: 'step', dt: Math.min(0.25, dt) }); }
      const f = T.frame;
      if (f && T.on) layer.update(f.poses, f.count, { night: view.env.night, time: performance.now() / 1000 });
      driveSignals(dt);
    },
    setOn(on) { T.on = on; if (!on) { T.gen++; T.worker?.terminate(); T.worker = null; T.frame = null; T.centre = null; layer.update(new Float32Array(0), 0); } },
    stats: () => ({ on: T.on, vehicles: T.frame?.count || 0, target: T.vehicles || 0, signals: T.nodes.length }),
  };
}
