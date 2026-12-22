// Transit Kit — lines and the trains that run them. Pure (no three.js, no DOM, no Math.random).
//
//   const line = createLine(graph, [stationId…], { kind, trains, cars, loop: 'auto' | true | false, name, color })
//     → { ok, why?, warnings, kind, stations, trains, cars, loop, length, trainLength, runs, stops, cycle }
//     A loop when the last station leads on to the first without reversing; otherwise out and back (trains reverse at
//     the end stations and cross over to the other track). Track is double: a train runs on the track to its right.
//   const runner = createRunner(graph, [line…], { speedScale })
//     runner.step(dt)          seconds of game time (any size: it sub-steps)
//     runner.poses()           [{ line, train, car, kind, model, x, y, z, heading, pitch, roll, hidden, v }]
//     runner.trains()          [{ line, train, state: 'run' | 'dwell', station, next, kmh, u }]
//     runner.addLine(l), runner.removeLine(id), runner.rebuild()  (after the graph changed), runner.lines
//
// How a line is laid out: the route is cut into RUNS at every reversal; each run starts with the train standing on its
// first platform and ends with it standing on its last one (padded by half a train past each end station's centre).
// One cyclic coordinate U (a train's tail along the whole cycle) covers every run, so spacing, stops and reversals are
// all the same simple sums. Cars are placed by their two bogies on the run's track, so each wagon hugs the curve.

import { wrapPi } from './track.js';
import { kindOf, tilesPerSecond, kmh } from './kinds.js';

export const TRACK_OFFSET = 0.12;      // each track's centre from the edge's centre line (tiles)
const STEP = 0.125;                    // run sampling (tiles)
const SAFETY = 0.75;                   // gap kept between one train's head and the next one's tail (tiles)
const CROSS_IN = 0.25, CROSS_LEN = 2.5, CROSS_KMH = 40;
const G_TILES = 9.81 / 16;
let lineSeq = 1;

const reverseLeg = l => ({ edge: l.edge, dir: -l.dir, s0: l.s1, s1: l.s0 });

/** Build a line through stations (in order). */
export function createLine(graph, stationIds, { kind = null, trains = 2, cars = null, loop = 'auto', name = '', color = null, id = null } = {}) {
  const warnings = [];
  const st = stationIds.map(i => graph.station(i));
  const fail = why => ({ ok: false, why, warnings, stations: stationIds.slice(), kind, trains: 0 });
  if (st.some(s => !s)) return fail('a station on this line no longer exists');
  if (st.length < 2) return fail('a line needs at least two stations');
  kind = kind || st[0].kind || 'regional';
  const K = kindOf(kind);
  cars = Math.max(1, Math.round(cars ?? K.cars));
  const plat = Math.min(...st.map(s => s.length));
  const trainLen = n => n * K.carLength + (n - 1) * K.carGap;
  if (trainLen(cars) > plat + 1e-9) {
    const fit = Math.max(1, Math.floor((plat + K.carGap) / (K.carLength + K.carGap)));
    warnings.push(`${cars} cars do not fit a ${Math.round(plat * 10) / 10}-tile platform: ${fit} car${fit > 1 ? 's' : ''}`);
    cars = fit;
  }
  const Lt = trainLen(cars);
  const at = s => ({ edge: s.edge, s: s.s });

  // legs station to station, trying both starting directions
  let best = null;
  for (const d0 of [1, -1]) {
    let carry = d0, ok = true;
    const legs = [], breaks = [];
    for (let i = 0; i + 1 < st.length; i++) {
      let r = graph.route(at(st[i]), carry, at(st[i + 1]));
      if (!r) { r = graph.route(at(st[i]), -carry, at(st[i + 1])); if (r && i > 0) breaks.push(i); }
      if (!r) { ok = false; break; }
      legs.push(r); carry = r.arriveDir;
    }
    if (!ok) continue;
    let closing = null;
    if (loop !== false && !breaks.length) {
      const c = graph.route(at(st[st.length - 1]), carry, at(st[0]));
      if (c && c.arriveDir === legs[0].startDir) closing = c;
    }
    const isLoop = !!closing && loop !== false;
    const len = legs.reduce((a, r) => a + r.length, 0) + (isLoop ? closing.length : 0);
    const score = breaks.length * 1e7 + (loop === true && !isLoop ? 1e6 : 0) + (isLoop ? 0 : len * 2) + (isLoop ? len : 0);
    if (!best || score < best.score) best = { score, legs, breaks, closing: isLoop ? closing : null, d0 };
  }
  if (!best) return fail('no track joins these stations in this order (trains cannot reverse at a switch)');
  if (loop === true && !best.closing) warnings.push('the last station does not lead back to the first: runs out and back');
  if (best.breaks.length) warnings.push('the train reverses at ' + best.breaks.map(i => st[i].name).join(', '));

  // runs
  const runs = [];
  const isLoop = !!best.closing;
  if (isLoop) {
    const legs = [...best.legs.flatMap(r => r.legs), ...best.closing.legs];
    let acc = 0;
    const stops = [];
    for (let i = 0; i < st.length; i++) { stops.push({ station: st[i].id, c: acc }); acc += i < best.legs.length ? best.legs[i].length : 0; }
    runs.push(buildRun(graph, legs, { cyclic: true, Lt, stops, K }));
  } else {
    // forward station-to-station routes, then the same backwards; reversal points = ends + breaks
    const fwd = best.legs.map((r, i) => ({ from: i, to: i + 1, legs: r.legs, length: r.length }));
    const back = fwd.slice().reverse().map(r => ({ from: r.to, to: r.from, legs: r.legs.slice().reverse().map(reverseLeg), length: r.length }));
    const all = [...fwd, ...back];
    const rev = new Set([0, st.length - 1, ...best.breaks]);
    let cur = null;
    for (const r of all) {
      if (!cur) cur = { legs: [], stops: [{ station: st[r.from].id, c: 0 }], len: 0 };
      cur.legs.push(...r.legs); cur.len += r.length;
      cur.stops.push({ station: st[r.to].id, c: cur.len });
      if (rev.has(r.to)) { runs.push(buildRun(graph, cur.legs, { cyclic: false, Lt, stops: cur.stops, K })); cur = null; }
    }
    if (cur) runs.push(buildRun(graph, cur.legs, { cyclic: false, Lt, stops: cur.stops, K }));
  }
  // the cycle: U runs over every run's usable length
  let cycle = 0;
  const stops = [];
  for (const run of runs) {
    run.u0 = cycle;
    for (const sp of run.stops) {
      const u = isLoop ? ((sp.c - Lt / 2) % run.length + run.length) % run.length : sp.c - Lt / 2;
      if (!isLoop && u < 1e-6) continue;          // the run's first stop is the previous run's last
      stops.push({ station: sp.station, u: cycle + u, run: runs.indexOf(run) });
    }
    cycle += run.usable;
  }
  stops.sort((a, b) => a.u - b.u);
  const maxTrains = Math.max(1, Math.floor(cycle / (Lt + SAFETY + 0.5)));
  if (trains > maxTrains) { warnings.push(`only ${maxTrains} train${maxTrains > 1 ? 's' : ''} fit on this line`); trains = maxTrains; }
  const length = isLoop ? runs[0].length : runs.reduce((a, r) => a + r.length - Lt, 0) / 2;
  return {
    ok: true, id: id || 'L' + lineSeq++, name: name || st.map(s => s.name).join(' – '), color: color || K.color, kind,
    stations: stationIds.slice(), trains, cars, loop: isLoop, length, trainLength: Lt, cycle, runs, stops, warnings,
    spec: { stations: stationIds.slice(), kind, trains, cars, loop, name, color },
  };
}

/** Sample a run (a list of legs) into arrays the trains read: position on its own track, heading, curvature, speed. */
function buildRun(graph, legs, { cyclic, Lt, stops, K }) {
  // pad non-cyclic runs by half a train past each end station's centre (inside its platform, so inside the edge)
  legs = legs.map(l => ({ ...l }));
  if (!cyclic && legs.length) {
    const f = legs[0], e0 = graph.edge(f.edge);
    const s0 = Math.max(0, Math.min(e0.length, f.s0 - f.dir * Lt / 2));
    const padA = Math.abs(f.s0 - s0);
    f.s0 = s0;
    for (const sp of stops) sp.c += padA;
    const l = legs[legs.length - 1], e1 = graph.edge(l.edge);
    l.s1 = Math.max(0, Math.min(e1.length, l.s1 + l.dir * Lt / 2));
  }
  const lens = legs.map(l => Math.abs(l.s1 - l.s0));
  const R = lens.reduce((a, b) => a + b, 0);
  const n = Math.max(2, Math.ceil(R / STEP) + 1);
  const x = new Float32Array(n), z = new Float32Array(n), y = new Float32Array(n), hd = new Float32Array(n), k = new Float32Array(n), off = new Float32Array(n);
  const hidden = new Uint8Array(n), vlim = new Float32Array(n);
  let li = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const p = Math.min(R, i * R / (n - 1));
    while (li < legs.length - 1 && p > acc + lens[li] + 1e-9) { acc += lens[li]; li++; }
    const l = legs[li], t = p - acc;
    const pt = graph.pointAt(l.edge, l.s0 + l.dir * t);
    const h = l.dir > 0 ? pt.heading : wrapPi(pt.heading + Math.PI);
    x[i] = pt.x; z[i] = pt.z; y[i] = pt.y; hd[i] = h; k[i] = (pt.k || 0) * l.dir; hidden[i] = pt.kind === 'tunnel' ? 1 : 0;
    // which track: the right-hand one; a run that starts at a reversal crosses over from the other one first
    let o = TRACK_OFFSET;
    if (!cyclic) { const q = (p - Lt - CROSS_IN) / CROSS_LEN; o = q <= 0 ? -TRACK_OFFSET : q >= 1 ? TRACK_OFFSET : TRACK_OFFSET * (-1 + 2 * q * q * (3 - 2 * q)); }
    off[i] = o;
  }
  const ds = R / (n - 1);
  // offset positions (the track a train runs on): lateral = (−sin h, cos h), the traveller's right in a y-up scene
  const ox = new Float32Array(n), oz = new Float32Array(n);
  for (let i = 0; i < n; i++) { ox[i] = x[i] - Math.sin(hd[i]) * off[i]; oz[i] = z[i] + Math.cos(hd[i]) * off[i]; }
  // speed limit at the HEAD: the tightest curve anywhere under the train, the crossover, the kind's top speed
  const vmax = tilesPerSecond(K.speed), aLat = K.curveAccel / 16, b = K.brake / 16;
  const vc = new Float32Array(n);
  for (let i = 0; i < n; i++) vc[i] = Math.min(vmax, Math.abs(k[i]) > 1e-9 ? Math.sqrt(aLat / Math.abs(k[i])) : vmax);
  const w = Math.ceil(Lt / ds);
  for (let i = 0; i < n; i++) {
    let m = vmax;
    for (let j = i - w; j <= i; j++) { const jj = cyclic ? ((j % n) + n) % n : Math.max(0, j); m = Math.min(m, vc[jj]); }
    if (!cyclic) { const p = i * ds; if (p >= Lt && p <= Lt + CROSS_IN + CROSS_LEN + Lt) m = Math.min(m, tilesPerSecond(CROSS_KMH)); }
    vlim[i] = m;
  }
  // braking curve: never faster than can slow for the next limit
  for (let pass = 0; pass < (cyclic ? 2 : 1); pass++) {
    for (let i = n - 2; i >= 0; i--) vlim[i] = Math.min(vlim[i], Math.sqrt(vlim[i + 1] ** 2 + 2 * b * ds));
    if (cyclic) vlim[n - 1] = Math.min(vlim[n - 1], Math.sqrt(vlim[0] ** 2 + 2 * b * ds));
  }
  return { legs, length: R, usable: cyclic ? R : R - Lt, cyclic, ds, n, x, z, y, hd, k, off, ox, oz, hidden, vlim, stops };
}

/** Value of a run array at distance p (linear). */
function sampleRun(run, arr, p) {
  if (run.cyclic) p = ((p % run.length) + run.length) % run.length;
  else p = Math.max(0, Math.min(run.length, p));
  const f = p / run.ds, i = Math.min(run.n - 2, Math.floor(f)), t = f - i;
  return arr[i] + (arr[i + 1] - arr[i]) * t;
}

/** Point on the run's own track at distance p: { x, y, z, hidden, k }. */
export function runPoint(run, p) {
  return { x: sampleRun(run, run.ox, p), z: sampleRun(run, run.oz, p), y: sampleRun(run, run.y, p), k: sampleRun(run, run.k, p), hidden: sampleRun(run, run.hidden, p) > 0.5 };
}

/** Run trains on lines. */
export function createRunner(graph, lines = [], { speedScale = 1 } = {}) {
  const state = new Map();     // line id → { line, trains: [{ u, v, dwell, next, at }] }
  function place(line, old = null) {
    const ts = [];
    for (let j = 0; j < line.trains; j++) {
      const u = old && old[j] ? (old[j].frac * line.cycle) : j * line.cycle / line.trains;
      const t = { u: u % line.cycle, v: 0, dwell: 0, at: null, next: 0 };
      t.next = nextStopIndex(line, t.u);
      ts.push(t);
    }
    return ts;
  }
  const nextStopIndex = (line, u) => { const i = line.stops.findIndex(s => s.u >= u - 1e-6); return i < 0 ? 0 : i; };
  function addLine(line) { if (line?.ok) state.set(line.id, { line, trains: place(line) }); return line; }
  for (const l of lines) addLine(l);

  /** Where a U falls: the run and the head's distance along it. */
  function headOf(line, u) {
    const runs = line.runs;
    if (line.loop) return { run: runs[0], h: u + line.trainLength };
    let r = runs.length - 1;
    for (let i = 0; i < runs.length; i++) if (u < runs[i].u0 + runs[i].usable) { r = i; break; }
    return { run: runs[r], h: u - runs[r].u0 + line.trainLength };
  }

  function stepLine(L, dt) {
    const { line, trains } = L, K = kindOf(line.kind), C = line.cycle;
    const a = K.accel / 16 * speedScale, b = K.brake / 16 * speedScale, vmax = tilesPerSecond(K.speed);
    const order = trains.map((t, i) => i).sort((p, q) => trains[p].u - trains[q].u);
    const before = trains.map(t => t.u);
    for (let oi = 0; oi < order.length; oi++) {
      const t = trains[order[oi]];
      if (t.dwell > 0) { t.dwell -= dt; if (t.dwell <= 0) { t.dwell = 0; t.at = null; t.next = (t.next + 1) % line.stops.length; } continue; }
      // limits: profile at the head, the next stop, the train ahead
      const { run, h } = headOf(line, t.u);
      let target = Math.min(vmax, sampleRun(run, run.vlim, h));
      const stop = line.stops[t.next];
      let toStop = Infinity;
      if (stop) { toStop = ((stop.u - t.u) % C + C) % C; if (toStop > C - 1e-6) toStop = 0; target = Math.min(target, Math.sqrt(2 * b * Math.max(0, toStop))); }
      let gapU = Infinity, aheadU = null;
      if (trains.length > 1) {
        const ahead = order[(oi + 1) % order.length];
        aheadU = before[ahead];
        gapU = ((aheadU - t.u) % C + C) % C;
        target = Math.min(target, Math.sqrt(2 * b * Math.max(0, gapU - line.trainLength - SAFETY)));
      }
      if (t.v < target) t.v = Math.min(target, t.v + a * dt);
      else t.v = Math.max(target, t.v - 2 * b * dt);
      let du = t.v * dt;
      if (du > toStop) du = toStop;
      if (gapU < Infinity) du = Math.min(du, Math.max(0, gapU - line.trainLength - 0.1));
      t.u = (t.u + du) % C;
      if (stop && toStop - du < 0.01 && t.v < tilesPerSecond(12)) {
        t.u = stop.u % C; t.v = 0; t.dwell = K.dwell; t.at = stop.station;
      }
    }
  }

  function step(dt) {
    if (!(dt > 0)) return;
    const sub = Math.max(1, Math.ceil(dt / 0.05));
    for (let i = 0; i < sub; i++) for (const L of state.values()) stepLine(L, dt / sub);
  }

  function poses(out = []) {
    out.length = 0;
    for (const { line, trains } of state.values()) {
      const K = kindOf(line.kind), Lt = line.trainLength;
      const bogie = K.carLength * 0.35;
      trains.forEach((t, ti) => {
        const { run, h } = headOf(line, t.u);
        for (let c = 0; c < line.cars; c++) {
          const d = c * (K.carLength + K.carGap) + K.carLength / 2;
          const p = h - d;
          const f = runPoint(run, p + bogie), r = runPoint(run, p - bogie), m = runPoint(run, p);
          const dx = f.x - r.x, dz = f.z - r.z, horiz = Math.hypot(dx, dz) || 1e-9;
          const roll = K.tilt ? K.tilt * Math.atan(t.v * t.v * m.k / G_TILES) * 0.6 : 0;
          out.push({
            line: line.id, train: ti, car: c, kind: line.kind, model: modelFor(line.kind, c, line.cars),
            x: (f.x + r.x) / 2, y: (f.y + r.y) / 2, z: (f.z + r.z) / 2,
            heading: Math.atan2(dz, dx), pitch: Math.atan2(f.y - r.y, horiz), roll, hidden: m.hidden, v: kmh(t.v),
          });
        }
        void Lt;
      });
    }
    return out;
  }

  function trains() {
    const out = [];
    for (const { line, trains: ts } of state.values()) ts.forEach((t, i) => {
      out.push({ line: line.id, train: i, state: t.dwell > 0 ? 'dwell' : 'run', station: t.at, next: line.stops[t.next]?.station ?? null, kmh: kmh(t.v), u: t.u, cycle: line.cycle });
    });
    return out;
  }

  /** Rebuild every line from its stations (after track or stations changed); trains keep their share of the cycle. */
  function rebuild() {
    for (const [id, L] of [...state.entries()]) {
      const fresh = createLine(graph, L.line.stations, { ...L.line.spec, id });
      if (!fresh.ok) { state.delete(id); continue; }
      const old = L.trains.map(t => ({ frac: t.u / L.line.cycle }));
      state.set(id, { line: fresh, trains: place(fresh, old) });
    }
  }

  return {
    step, poses, trains, rebuild, addLine,
    removeLine: id => state.delete(id),
    get lines() { return [...state.values()].map(s => s.line); },
    line: id => state.get(id)?.line || null,
    headOf, speedScale,
  };
}

/** Which model a car uses: the cab at each end, middles between; freight = a locomotive then wagons. */
export function modelFor(kind, car, cars) {
  if (kind === 'freight') return car === 0 ? 'loco' : ['boxcar', 'tanker', 'container'][(car - 1) % 3];
  if (kind === 'hyperloop') return 'pod';
  if (car === 0) return 'head';
  if (car === cars - 1) return 'tail';
  return 'mid';
}
