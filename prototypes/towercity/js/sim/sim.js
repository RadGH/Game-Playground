// Tower City — one run, stepped 60 times a second. Pure and deterministic: the same level, seed, tuning and drop log
// give the same tower, bit for bit, on every device (fmath.js says how). Nothing here touches the page.
//
//   const sim = createSim({ level, book, data, tuning, seed });
//   sim.act('drop' | 'turn' | 'finish' | 'left' | 'right' | 'stop');   // applied before the next step, written to sim.log as [tick, code]
//   const events = sim.step();               // one 1/60 s step -> what happened (for the picture and the sound)
//   sim.state … sim.hash() … sim.result (when the run is over)
//   replay(opts, log) -> the sim at the end (tests, and a later check of a leaderboard run)
//
// The parts: the crane (a trolley the player drives along the jib, a hook that swings under it like a pendulum —
// pushed by the trolley's starts and stops and by the wind, kept swinging at the level's own width — and the piece
// hanging under it); loose things (rigid.js: a dropped
// piece in the air or sliding, chunks that broke off); the tower (frame.js: every set piece a block, every joint
// springs, a sway that rides the wind); and the city (rules/city.js: neighbours, upgrades, merges).
import { sincos, rng, noise1, bitsHash, clamp, PI } from './fmath.js';
import { makeBody, setAngle, createWorld, stepWorld, KIN, FREE, STATIC } from './rigid.js';
import { buildFrame, bondForces } from './frame.js';
import { makeQueue } from './queue.js';
import { updateMerges, cityValue, neighbours } from '../rules/city.js';
import { scoreRun } from '../rules/score.js';

export const DT = 1 / 60, HZ = 60;
export const CODES = { drop: 'd', turn: 't', finish: 'f', left: 'l', right: 'r', stop: 's' };
const STEER = { left: -1, right: 1, stop: 0 };
const TWO_PI = 2 * PI, SC = [0, 0];
const MAX_TICKS = 60 * 60 * 30;                                   // (30 minutes: a run that long is stopped)

/** A piece kind's cells turned `turns` quarter turns -> its shape in metres about its centre of mass. */
export function shapeOf(def, cell, turns = 0) {
  let cells = def.cells.map(c => [...c]);
  for (let t = 0; t < (turns & 3); t++) cells = cells.map(([c, r]) => [-r, c]);
  const mc = Math.min(...cells.map(c => c[0])), mr = Math.min(...cells.map(c => c[1]));
  cells = cells.map(([c, r]) => [c - mc, r - mr]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  let cx = 0, cy = 0; for (const [c, r] of cells) { cx += (c + 0.5) * cell.w; cy += (r + 0.5) * cell.h; } cx /= cells.length; cy /= cells.length;
  // boxes: each storey's runs of side-by-side cells
  const boxes = [], rows = [...new Set(cells.map(c => c[1]))];
  for (const r of rows) {
    const cs = cells.filter(c => c[1] === r).map(c => c[0]).sort((a, b) => a - b);
    let s = cs[0], prev = cs[0];
    for (let i = 1; i <= cs.length; i++) {
      if (i < cs.length && cs[i] === prev + 1) { prev = cs[i]; continue; }
      boxes.push({ hx: (prev - s + 1) * cell.w / 2, hy: cell.h / 2, ox: (s + prev + 1) / 2 * cell.w - cx, oy: (r + 0.5) * cell.h - cy });
      if (i < cs.length) { s = cs[i]; prev = cs[i]; }
    }
  }
  const w = (Math.max(...cells.map(c => c[0])) + 1) * cell.w, h = (Math.max(...cells.map(c => c[1])) + 1) * cell.h;
  return { cells, boxes, cellsLocal: cells.map(([c, r]) => [(c + 0.5) * cell.w - cx, (r + 0.5) * cell.h - cy]), w, h, cx, cy };
}

/** Level ground -> static boxes [{ x, y, a, hx, hy, kind }]. */
export function groundBoxes(level) {
  return (level.ground || []).map(g => {
    if (g.deg != null) { const a = g.deg * PI / 180; sincos(a, SC); const [s, c] = SC; return { x: g.top[0] + s * g.h / 2, y: g.top[1] - c * g.h / 2, a, hx: g.w / 2, hy: g.h / 2, kind: g.kind }; }
    return { x: (g.x0 + g.x1) / 2, y: (g.y0 + g.y1) / 2, a: 0, hx: (g.x1 - g.x0) / 2, hy: (g.y1 - g.y0) / 2, kind: g.kind };
  });
}

/** How much of a piece's side the wind reaches (0.25 .. 1): a piece standing right behind another one on the same
 *  storey is in its lee, so a tower three pieces wide catches the wind of one face per storey, not three. (Without
 *  this a wide tower would catch more wind the wider it got, and width would never pay.) The quarter that is left is
 *  the pull on the lee side and the drag along the roof. */
export function windExposure(set, dir = 1) {
  const up = dir >= 0 ? -1 : 1, faces = [];
  for (const p of set) for (const q of p.boxes) { const x = p.rest.x + q.ox, y = p.rest.y + q.oy; faces.push({ p, x0: x - q.hx, x1: x + q.hx, y0: y - q.hy, y1: y + q.hy }); }
  const out = new Map();
  for (const p of set) {
    let shut = 0, tall = 0;
    for (const a of faces) {
      if (a.p !== p) continue;
      tall += a.y1 - a.y0;
      const face = up < 0 ? a.x0 : a.x1;                              // (the side the wind comes from)
      const cover = [];
      for (const b of faces) {
        if (b.p === p) continue;
        const back = up < 0 ? b.x1 : b.x0, d = (face - back) * -up;     // (how far upwind of the face the other box ends)
        if (d < -0.5 || d > 1.2) continue;
        const lo = Math.max(a.y0, b.y0), hi = Math.min(a.y1, b.y1); if (hi > lo) cover.push([lo, hi]);
      }
      cover.sort((m, n) => m[0] - n[0]);
      let reach = -Infinity; for (const [lo, hi] of cover) { const from = Math.max(lo, reach); if (hi > from) { shut += hi - from; reach = hi; } }
    }
    out.set(p.id, tall > 0 ? clamp(1 - shut / tall, 0.25, 1) : 1);
  }
  return out;
}

export function createSim({ level, book, data, tuning: T, seed = 1 }) {
  const cell = data.cell, g = T.gravity;
  const W = createWorld({ gravity: g, iterations: 12 });
  const queue = makeQueue(level, book, seed);
  const R = rng((seed ^ 0x5eed1234) >>> 0);
  const S = {
    tick: 0, seed, level: level.id, pieces: new Map(), bonds: [], nextPiece: 1, nextBond: 1, merges: [],
    queueAt: 0, queue: queue.pieces, situations: queue.situations,
    crane: { phase: 'lower', t: 0, piece: null, x: level.crane.x, y: 0, hookY: 0, turns: 0, lowered: 0, wait: 0, vx: 0, vy: 0,
      // the trolley (tx, its speed tv, where the player steers it: -1 left, 0 stop, 1 right) and the swing under it (sx the
      // hook's offset from the trolley, sv its speed); it starts at the end of a swing over the middle of the plot
      tx: level.crane.x, tv: 0, steer: 0, sx: level.crane.swing * T.swingScale, sv: 0 },
    L: 0, Ld: 0, omega: 1, zeta: T.damping, wind: { G: 1, W: 0, v: level.wind.v10, top: 0 },
    damage: 0, lostCells: 0, brokenJoints: 0, dropped: 0, landed: 0, heightMax: 0, top: 0,
    over: null, endAt: 0, finishing: false, toppleAt: 0,
  };
  const sim = { state: S, log: [], result: null, queue, level, data, book, T };
  const pending = [];
  let frame = null, nodes = [], nodeOf = new Map(), act = [], ug = null, uw = null, us = null, fw = [], fg = [], fs = [], kStar = 0, mStar = 1, dirty = true;
  const settle = new Map();                                        // ground joint -> how far its ground has sunk (m)

  // ---- the ground
  const groundKind = new Map();
  for (const gb of groundBoxes(level)) {
    const b = makeBody(`g${W.nextId++}`, STATIC, [{ hx: gb.hx, hy: gb.hy, ox: 0, oy: 0 }], { x: gb.x, y: gb.y, a: gb.a, friction: 0.7 });
    W.add(b); groundKind.set(b, book.grounds[gb.kind] || book.grounds.earth);
  }
  const water = level.water || [], lostBelow = level.lostBelow ?? -60;

  // ---- pieces
  function newPiece(kind, { base = null, turns = 0 } = {}) {
    const id = S.nextPiece++;
    if (base) {
      const bd = data.base[base.kind] || data.base.plinth, hx = (base.x1 - base.x0) / 2, hy = (base.y1 - base.y0) / 2;
      const p = { id, kind: `base:${base.kind}`, base: true, def: bd, turns: 0, cellsLocal: [], boxes: [{ hx, hy, ox: 0, oy: 0 }], mass: bd.mass * (hx * hy * 4) / (cell.w * cell.h), w: hx * 2, h: hy * 2, cells: 0, strength: bd.strength, stiff: bd.stiff, state: 'set', rest: { x: (base.x0 + base.x1) / 2, y: (base.y0 + base.y1) / 2, a: 0 }, pose: null, cracks: 0 };
      p.pose = { ...p.rest }; S.pieces.set(id, p); return p;
    }
    const def = data.kinds[kind], sh = shapeOf(def, cell, turns);
    const p = { id, kind, base: false, def, turns, cellsLocal: sh.cellsLocal, boxes: sh.boxes, shape: sh, mass: def.mass * sh.cells.length, w: sh.w, h: sh.h, cells: sh.cells.length, strength: def.strength, stiff: def.stiff, state: 'hook', rest: null, pose: { x: 0, y: 0, a: 0 }, cracks: 0, heavy: false };
    S.pieces.set(id, p); return p;
  }
  const boxesOf = p => p.boxes.map(q => ({ ...q, piece: p.id, density: p.mass / (p.boxes.reduce((s, b) => s + 4 * b.hx * b.hy, 0)) }));
  const structure = () => { const out = []; for (const p of S.pieces.values()) if (p.state === 'set') out.push(p); return out; };
  const cityPieces = () => structure().filter(p => !p.base);

  // the base pieces, joined to the ground under them
  for (const b of level.base || []) { const p = newPiece(null, { base: b }); p.body = makeBody(`k${p.id}`, KIN, boxesOf(p), { x: p.rest.x, y: p.rest.y, friction: 0.7 }); W.add(p.body); }
  // (a base piece sunk into the ground — the hillside's stepped slab — gets a joint along its whole bottom)
  for (const p of structure()) {
    const found = findBonds(p, { ground: true, pieces: false }), len = found.reduce((s, b) => s + b.len, 0);
    if (len >= 0.3 * p.w) { for (const b of found) S.bonds.push(b); continue; }
    const x0 = p.rest.x - p.w / 2, x1 = p.rest.x + p.w / 2, y0 = p.rest.y - p.h / 2;
    let gk = book.grounds[level.ground?.[0]?.kind] || book.grounds.earth;
    for (const [b, k] of groundKind) if (Math.abs(p.rest.x - b.x) <= b.boxes[0].hx) { gk = k; break; }
    S.bonds.push(makeBond({ a: 0, b: p.id, ground: gk, p1: [x0, y0], p2: [x1, y0], n: [0, 1], len: x1 - x0 }));
  }
  { const set = structure(); for (const p of set) for (const b of findBonds(p, { ground: false, pieces: true })) if (b.a < b.b) S.bonds.push(b); }

  // ---- joints: where two posed bodies' faces touch (opposite faces, close, overlapping) -> line segments
  function faces(b) {
    const out = [];
    for (const q of b.boxes) {
      const x = b.x + b.c * q.ox - b.s * q.oy, y = b.y + b.s * q.ox + b.c * q.oy;
      // four faces: centre, outward normal, half length along it
      for (const [nx0, ny0, h, d] of [[1, 0, q.hy, q.hx], [-1, 0, q.hy, q.hx], [0, 1, q.hx, q.hy], [0, -1, q.hx, q.hy]]) {
        const nx = b.c * nx0 - b.s * ny0, ny = b.s * nx0 + b.c * ny0;
        out.push({ x: x + nx * d, y: y + ny * d, nx, ny, h, piece: q.piece });
      }
    }
    return out;
  }
  /** Joints between piece p (posed by its body) and what it touches. */
  function findBonds(p, { ground = true, pieces = true, ledge = null } = {}) {
    const mine = faces(p.body ? poseBody(p) : null), out = [];
    const others = [];
    if (pieces) for (const o of structure()) if (o !== p && o.body) others.push({ body: o.body, piece: o, kind: null });
    if (ground) for (const b of W.bodies) if (b.kind === STATIC) others.push({ body: b, piece: null, kind: groundKind.get(b) });
    for (const o of others) {
      for (const f of faces(o.body)) for (const m of mine) {
        if (f.nx * m.nx + f.ny * m.ny > -0.985) continue;
        const dist = (m.x - f.x) * f.nx + (m.y - f.y) * f.ny;          // m's face out along f's normal
        const side = Math.abs(f.nx) > 0.7 && o.piece;                // (side by side, a gap up to sideGap is filled: pieces that nearly touch join)
        if (dist < -0.15 || dist > (side ? T.sideGap : 0.12)) continue;
        // overlap along the face
        const tx = -f.ny, ty = f.nx, fc = f.x * tx + f.y * ty, mc = m.x * tx + m.y * ty;
        const lo = Math.max(fc - f.h, mc - m.h), hi = Math.min(fc + f.h, mc + m.h);
        if (hi - lo < 0.2) continue;
        const ox = f.x + f.nx * dist / 2 - tx * fc, oy = f.y + f.ny * dist / 2 - ty * fc;     // (the mid line's origin)
        const p1 = [ox + tx * lo, oy + ty * lo], p2 = [ox + tx * hi, oy + ty * hi];
        const mid = (p1[0] + p2[0]) / 2;
        if (ledge && mid > ledge[0] && mid < ledge[1]) continue;
        out.push({ a: o.piece ? o.piece.id : 0, b: p.id, ground: o.kind, p1, p2, n: [f.nx, f.ny], len: hi - lo, fill: side && dist > 0.12 ? 1 - 0.5 * dist / T.sideGap : 1 });
      }
    }
    return out.map(b => makeBond(b));
  }
  function poseBody(p) { return p.body; }
  function makeBond(b) {
    const A = b.a ? S.pieces.get(b.a) : null, B = S.pieces.get(b.b), gk = b.ground;
    const fill = b.fill ?? 1, stiff = (gk ? 1 : Math.min(A.stiff, B.stiff)) * fill, str = (gk ? 1 : Math.min(A.strength, B.strength)) * fill;
    return { id: S.nextBond++, a: b.a, b: b.b, p1: b.p1, p2: b.p2, n: b.n, len: b.len, ground: gk || null,
      kn: gk ? gk.kn : T.jointStiff * stiff, ks: (gk ? gk.kn : T.jointStiff * stiff) * 0.5,
      tension: gk ? gk.tension : T.jointTension * str, crush: gk ? gk.crush : T.jointCrush * str, shear: gk ? gk.shear : T.jointShear * str,
      creep: gk ? gk.creep || 0 : 0, broken: false, ratio: 0, made: S.tick };
  }

  // ---- the structure (frame.js), rebuilt when a piece sets or a joint breaks
  const live = () => S.bonds.filter(b => !b.broken);
  const strengthOf = b => {
    let k = 1;
    if (b.a && b.b) { const ma = S.merges.find(m => m.members.includes(b.a)); if (ma && ma.members.includes(b.b)) k *= data.merges[ma.kind]?.strength || 1; }
    const A = b.a ? S.pieces.get(b.a) : null, B = S.pieces.get(b.b), cracks = Math.max(A?.cracks || 0, B?.cracks || 0);
    for (let i = 0; i < cracks; i++) k *= T.cracked;
    return k;
  };
  function windArea(p) { return p.h * cell.depth; }
  function windUnit(p) { const h = Math.max(3, p.rest.y); return T.windScale * windArea(p) * level.wind.v10 * level.wind.v10 * Math.sqrt(h / 10); }
  function rebuild() {
    dirty = false;
    nodes = structure(); nodeOf = new Map(nodes.map((p, i) => [p.id, i]));
    act = live().filter(b => (b.a === 0 || nodeOf.has(b.a)) && nodeOf.has(b.b));
    if (!nodes.length) { frame = null; return; }
    const fnodes = nodes.map(p => ({ id: p.id, x: p.rest.x, y: p.rest.y, m: p.mass }));
    const fb = act.map(b => ({ a: b.a ? nodeOf.get(b.a) : -1, b: nodeOf.get(b.b), p1: b.p1, p2: b.p2, n: b.n, kn: b.kn, ks: b.ks }));
    frame = buildFrame(fnodes, fb);
    if (!frame.ok) { frame = null; return; }
    const N = nodes.length, Fg = new Float64Array(3 * N), Fw = new Float64Array(3 * N);
    const exp = windExposure(nodes, level.wind.dir);
    for (let i = 0; i < N; i++) { Fg[3 * i + 1] = -nodes[i].mass * g; Fw[3 * i] = windUnit(nodes[i]) * exp.get(nodes[i].id); }
    ug = frame.solve(Fg); uw = frame.solve(Fw);
    fg = act.map((_, i) => bondForces(frame, fnodes, fb, i, ug)); fw = act.map((_, i) => bondForces(frame, fnodes, fb, i, uw));
    solveSettle(fnodes, fb);
    // the sway: a single mode shaped like the wind's bend (Rayleigh: stiffness and mass along that shape)
    kStar = 0; mStar = 0;
    for (let i = 0; i < N; i++) { kStar += Fw[3 * i] * uw[3 * i]; mStar += nodes[i].mass * (uw[3 * i] * uw[3 * i] + uw[3 * i + 1] * uw[3 * i + 1]); }
    S.omega = clamp(mStar > 0 && kStar > 0 ? Math.sqrt(kStar / mStar) : 2, T.swayMin, T.swayMax);
    mStar = kStar > 0 ? kStar / (S.omega * S.omega) : 0;          // (the mass that matches the sway speed used, so a knock moves the tower as much as it should)
    // dampers: each adds its share, more the higher it is
    let top = 1; for (const p of nodes) top = Math.max(top, p.rest.y);
    S.zeta = T.damping; for (const p of nodes) if (p.def?.damping) S.zeta += p.def.damping * clamp(p.rest.y / top, 0.2, 1);
  }
  function solveSettle(fnodes, fb) {
    const N = nodes.length, Fs = new Float64Array(3 * N); let any = false;
    for (let i = 0; i < act.length; i++) {
      const b = act[i], s = settle.get(b.id) || 0; if (!s || b.a) continue; any = true;
      // the ground side moved down by s: the springs pull the piece after it (two Gauss points, half the joint each)
      const k = fb[i], node = fnodes[k.b], gp = frame.gauss[i], w = gp.len / 2;
      for (const [px, py] of gp.pts) { const f = -b.kn * w * s, fx = f * b.n[0], fy = f * b.n[1]; Fs[3 * k.b] += fx; Fs[3 * k.b + 1] += fy; Fs[3 * k.b + 2] += (px - node.x) * fy - (py - node.y) * fx; }
    }
    us = any ? frame.solve(Fs) : null;
    // (a ground joint's own sinking is part of its stretch: when the whole footing sinks evenly nothing is strained)
    fs = us ? act.map((b, i) => { const f = bondForces(frame, fnodes, fb, i, us), s = b.a ? 0 : settle.get(b.id) || 0; if (s) { const k = b.kn * frame.gauss[i].len / 2 * s; f.n1 += k; f.n2 += k; } return f; }) : [];
  }
  const POSE_RATE = 2.5, SPIN_RATE = 0.6;   // m/s and rad/s: the fastest a standing piece moves to a new bend
  /** Where a set piece is now: rest + gravity + settling + the sway (L times the wind's bend). */
  function placeStructure(dt) {
    const N = nodes.length;
    for (let i = 0; i < N; i++) {
      const p = nodes[i], o = 3 * i;
      let dx = ug[o] + S.L * uw[o], dy = ug[o + 1] + S.L * uw[o + 1], da = ug[o + 2] + S.L * uw[o + 2];
      if (us) { dx += us[o]; dy += us[o + 1]; da += us[o + 2]; }
      let x = p.rest.x + dx, y = p.rest.y + dy, a = p.rest.a + da;
      const b = p.body;
      if (dt) {
        // (after a joint breaks the frame is solved again and the new bend can be far from the old one: the piece glides
        //  there at a sway's pace instead of jumping in one step, which would hit anything touching it like a bat)
        const mx = POSE_RATE * dt, ma = SPIN_RATE * dt, ex = x - b.x, ey = y - b.y, d = Math.hypot(ex, ey);
        if (d > mx) { x = b.x + ex * mx / d; y = b.y + ey * mx / d; }
        if (a - b.a > ma) a = b.a + ma; else if (a - b.a < -ma) a = b.a - ma;
        b.vx = (x - b.x) / dt; b.vy = (y - b.y) / dt; b.w = (a - b.a) / dt;
      }
      b.x = x; b.y = y; setAngle(b, a); p.pose.x = x; p.pose.y = y; p.pose.a = a;
    }
  }
  /** How hard each joint works now (0 = idle, 1 = at its limit), and the forces behind it. */
  function jointLoads() {
    let worst = null;
    for (let i = 0; i < act.length; i++) {
      const b = act[i], a = fg[i], w = fw[i], s = fs[i];
      const n1 = a.n1 + S.L * w.n1 + (s ? s.n1 : 0), n2 = a.n2 + S.L * w.n2 + (s ? s.n2 : 0), sh = a.shear + S.L * w.shear + (s ? s.shear : 0);
      const L = Math.max(0.2, b.len), arm = L * 0.28867513459481287, N = n1 + n2, M = (n2 - n1) * arm, k = strengthOf(b);
      const T0 = b.tension * k, C0 = b.crush * k, S0 = b.shear * k;
      let r;
      if (N <= 0) { const Nc = -N; r = Math.max(Math.abs(M) / (Nc * L / 2 + T0 * L * L / 4), (Nc / L + 6 * Math.abs(M) / (L * L)) / C0, Math.abs(sh) / (S0 * L + 0.6 * Nc)); }
      else r = Math.max(N / (T0 * L) + Math.abs(M) / (T0 * L * L / 4), Math.abs(sh) / (S0 * L));
      b.ratio = r; b.N = N; b.M = M; b.V = sh; b.cap = { T: T0, C: C0, S: S0 };
      if (!worst || r > worst.ratio) worst = b;
    }
    return worst;
  }
  /** Ground settling (soft ground): each ground joint sinks a little with what it carries. */
  function creep() {
    let moved = false;
    for (const b of act) {
      if (b.a || !b.creep || !(b.N < 0)) continue;
      const press = -b.N / Math.max(0.2, b.len);                     // kN per metre
      settle.set(b.id, (settle.get(b.id) || 0) + b.creep * press * 0.5);   // (every half second)
      moved = true;
    }
    if (moved && frame) { const fnodes = nodes.map(p => ({ id: p.id, x: p.rest.x, y: p.rest.y, m: p.mass })); const fb = act.map(b => ({ a: b.a ? nodeOf.get(b.a) : -1, b: nodeOf.get(b.b), p1: b.p1, p2: b.p2, n: b.n, kn: b.kn, ks: b.ks })); solveSettle(fnodes, fb); }
  }

  // ---- breaking off: what no longer joins the ground becomes a loose chunk
  function looseParts() {
    const set = structure(), adj = new Map(set.map(p => [p.id, []])), grounded = new Set();
    for (const b of live()) { if (!adj.has(b.b)) continue; if (!b.a) grounded.add(b.b); else if (adj.has(b.a)) { adj.get(b.a).push(b.b); adj.get(b.b).push(b.a); } }
    const reach = new Set(grounded), stack = [...grounded];
    while (stack.length) { const id = stack.pop(); for (const o of adj.get(id)) if (!reach.has(o)) { reach.add(o); stack.push(o); } }
    const groups = [], seen = new Set();
    for (const p of set) {
      if (reach.has(p.id) || seen.has(p.id)) continue;
      const grp = [], st = [p.id]; seen.add(p.id);
      while (st.length) { const id = st.pop(); grp.push(id); for (const o of adj.get(id)) if (!seen.has(o)) { seen.add(o); st.push(o); } }
      groups.push(grp.sort((a, b) => a - b));
    }
    return groups;
  }
  function detach(ids, events) {
    const ps = ids.map(id => S.pieces.get(id)), first = ps[0];
    // one body: the pieces' boxes in the first piece's frame
    let mx = 0, my = 0, m = 0; for (const p of ps) { mx += p.pose.x * p.mass; my += p.pose.y * p.mass; m += p.mass; } mx /= m; my /= m;
    sincos(-first.pose.a, SC); const s = SC[0], c = SC[1], boxes = [];
    let vx = 0, vy = 0;
    for (const p of ps) {
      const lx = c * (p.pose.x - mx) - s * (p.pose.y - my), ly = s * (p.pose.x - mx) + c * (p.pose.y - my);
      p.local = { x: lx, y: ly };
      for (const q of boxesOf(p)) boxes.push({ ...q, ox: q.ox + lx, oy: q.oy + ly });
      vx += p.body.vx * p.mass; vy += p.body.vy * p.mass;
      W.remove(p.body); p.body = null; p.state = 'loose';
    }
    const body = makeBody(`c${W.nextId++}`, FREE, boxes, { x: mx, y: my, a: first.pose.a, friction: T.chunkFriction });
    body.vx = vx / m; body.vy = vy / m; body.pieces = ids; body.chunk = true;
    W.add(body);
    for (const p of ps) p.chunk = body;
    // their joints to the rest are gone; joints inside the chunk stay with it
    for (const b of S.bonds) if (!b.broken && (ids.includes(b.b) || ids.includes(b.a)) && !(ids.includes(b.a) && ids.includes(b.b))) b.broken = true;
    events.push({ type: 'detach', pieces: ids, at: [mx, my] });
    return body;
  }

  // ---- the crane
  const sitNow = () => S.situations.find(s => S.queueAt >= s.at && S.queueAt < s.at + s.n) || null;
  function windNow(t) {
    const sit = sitNow(), sd = sit ? book.situations[sit.kind] : null, base = level.wind;
    const gust = (sd?.gust ?? 1) * base.gust, per = sd?.gustPeriod ?? base.gustPeriod;
    let G = (sd?.wind ?? 1) * (1 + gust * noise1(seed ^ 0x77, t / per) + 0.45 * gust * noise1(seed ^ 0x99, t / (per * 0.31)));
    if (G < 0) G = 0;
    return { G, W: base.dir * G * G };
  }
  function topOf(x0, x1) {
    let top = level.crane.groundTop ?? 0; let any = false;
    for (const b of W.bodies) {
      if (b.kind === STATIC) continue;
      if (b.kind === FREE && !b.chunk && b.age < 30) continue;          // (the piece just dropped)
      for (const q of b.boxes) {
        const x = b.x + b.c * q.ox - b.s * q.oy, y = b.y + b.s * q.ox + b.c * q.oy, ex = Math.abs(b.c) * q.hx + Math.abs(b.s) * q.hy, ey = Math.abs(b.s) * q.hx + Math.abs(b.c) * q.hy;
        if (x + ex < x0 || x - ex > x1) continue;
        if (!any || y + ey > top) top = y + ey; any = true;
      }
    }
    return top;
  }
  /** The trolley and the swing, one step. The trolley speeds up toward where it is steered (and stops at the ends of the
   *  jib's reach); the hook is a pendulum under it: a start or a stop of the trolley swings it the other way, the wind
   *  leans it, and a gentle push keeps it swinging at the level's own width (wider in a crane fault) so a hook never
   *  stops dead and never swings wilder and wilder from one piece to the next. Only + - * / and sqrt: exact everywhere. */
  function moveCrane(t) {
    const C = S.crane, LC = level.crane, sit = sitNow(), sd = sit ? book.situations[sit.kind] : null;
    const [lo, hi] = LC.reach || [LC.x - 10, LC.x + 10], vmax = T.trolleySpeed, acc = T.trolleyAccel;
    // the trolley: toward its steering speed, never past an end (it brakes in time)
    let want = C.steer * vmax;
    const brake = C.tv * C.tv / (2 * acc);
    if ((C.tv > 0 && C.tx + brake >= hi) || (C.tv < 0 && C.tx - brake <= lo)) want = 0;
    if ((C.steer > 0 && C.tx >= hi) || (C.steer < 0 && C.tx <= lo)) want = 0;
    const dv = clamp(want - C.tv, -acc * DT, acc * DT), a = dv / DT;
    C.tv += dv; C.tx += C.tv * DT;
    if (C.tx < lo) { C.tx = lo; C.tv = 0; } else if (C.tx > hi) { C.tx = hi; C.tv = 0; }
    // the swing
    const w = TWO_PI * T.swingSpeed / LC.swingPeriod, w2 = w * w, A = LC.swing * T.swingScale * (sd?.swing ?? 1);
    const lean = 0.35 * T.windPiece * S.wind.W;                       // (the wind leans the hanging piece a little)
    const off = C.sx - lean, amp = Math.sqrt(off * off + C.sv * C.sv / w2);
    const pump = A > 0 && amp > 1e-6 ? T.swingKeep * w * (A - amp) / A : -T.swingKeep * w;
    const sa = -w2 * off + 2 * pump * C.sv - a;
    C.sv += sa * DT; C.sx += C.sv * DT;
    let x = C.tx + C.sx;
    if (sd?.jerk) x += sd.jerk * noise1(seed ^ 0xfa17, t / 0.55);
    return x;
  }
  function nextPiece(events) {
    if (S.queueAt >= S.queue.length || S.finishing) { S.crane.phase = 'none'; S.crane.piece = null; return; }
    const kind = S.queue[S.queueAt], p = newPiece(kind, { turns: 0 });
    const sit = sitNow(); if (sit?.kind === 'heavy') p.heavy = true;
    S.crane.piece = p.id; S.crane.phase = 'lower'; S.crane.t = 0; S.crane.lowered = 0;
    const s = S.situations.find(x => x.at === S.queueAt);
    if (s) events.push({ type: 'situation', kind: s.kind, n: s.n, x: s.x });
    events.push({ type: 'hook', piece: p.id, kind, index: S.queueAt });
  }
  function craneStep(t, events) {
    const C = S.crane, p = C.piece ? S.pieces.get(C.piece) : null;
    C.hxPrev = C.hx ?? C.tx + C.sx; C.hx = moveCrane(t);
    if (!p) C.x = C.hx;
    if (C.phase === 'wait') {
      if (!W.bodies.some(b => b.kind === FREE && b.dropped && !b.done)) { C.wait += DT; if (C.wait >= T.nextAfter) { C.wait = 0; nextPiece(events); } }
      return;
    }
    if (C.phase === 'none' || !p) return;
    const reach = level.crane.reach || [level.crane.x - 10, level.crane.x + 10], top = topOf(reach[0] - 6, reach[1] + 6);
    const target = top + T.clearance + p.h + T.rope;                    // hook height: the piece's bottom clearance above the top
    if (!C.hookY) C.hookY = target + 12;
    C.hookY += clamp(target - C.hookY, -9 * DT, 8 * DT);
    const x = C.hx, xPrev = C.hxPrev, lower = C.phase === 'lower' ? Math.max(0, 1 - C.lowered / 0.8) : 0;
    const y = C.hookY - T.rope - (p.h - p.shape.cy) + lower * lower * 10;
    C.vx = (x - xPrev) / DT; C.vy = C.phase === 'lower' ? -20 * lower / 0.8 : (y - C.y) / DT;
    C.x = x; C.y = y; p.pose.x = x; p.pose.y = y; p.pose.a = 0;
    if (C.phase === 'lower') { C.lowered += DT; if (C.lowered >= 0.8) { C.phase = 'ready'; C.t = 0; } return; }
    C.t += DT;
    if (C.t >= T.autoDrop) dropNow(events, true);
  }
  function dropNow(events, auto = false) {
    const C = S.crane, p = C.piece ? S.pieces.get(C.piece) : null; if (!p || C.phase !== 'ready') return false;
    const body = makeBody(`p${W.nextId++}`, FREE, boxesOf(p), { x: p.pose.x, y: p.pose.y, a: 0, friction: T.wetFriction });
    body.vx = C.vx * T.carry; body.vy = 0; body.dropped = true; body.pieces = [p.id]; p.local = { x: 0, y: 0 }; p.chunk = body; p.state = 'falling';
    W.add(body); S.dropped++; S.queueAt++;
    C.piece = null; C.phase = 'wait'; C.wait = 0;
    events.push({ type: 'drop', piece: p.id, auto, at: [p.pose.x, p.pose.y], v: C.vx });
    return true;
  }
  function turnNow(events) {
    const C = S.crane, p = C.piece ? S.pieces.get(C.piece) : null; if (!p || (C.phase !== 'ready' && C.phase !== 'lower')) return false;
    const turns = (p.turns + 1) & 3, sh = shapeOf(p.def, cell, turns);
    p.turns = turns; p.shape = sh; p.boxes = sh.boxes; p.cellsLocal = sh.cellsLocal; p.w = sh.w; p.h = sh.h;
    events.push({ type: 'turn', piece: p.id, turns });
    return true;
  }

  // ---- loose bodies: setting into the tower, being lost
  function bodyPose(body) {
    for (const id of body.pieces) { const p = S.pieces.get(id); p.pose.x = body.x + body.c * p.local.x - body.s * p.local.y; p.pose.y = body.y + body.s * p.local.x + body.c * p.local.y; p.pose.a = body.a; }
  }
  function lose(body, why, events) {
    W.remove(body); body.done = true;
    let cells = 0;
    for (const id of body.pieces) { const p = S.pieces.get(id); p.state = 'lost'; p.chunk = null; cells += p.base ? 3 : p.cells; S.damage += (p.base ? 3 : p.cells) * book.scoring.lostCell * (p.heavy ? book.scoring.heavyLost : 1); }
    S.lostCells += cells;
    events.push({ type: 'lost', pieces: body.pieces, why, at: [body.x, body.y] });
    dirty = true;
  }
  function trySet(body, events) {
    const sit = sitNow(), ledge = sit?.kind === 'ledge' ? [sit.x - book.situations.ledge.width / 2, sit.x + book.situations.ledge.width / 2] : null;
    // pose each piece as a kinematic body to find its joints
    const ps = body.pieces.map(id => S.pieces.get(id)), made = [];
    const was = ps.map(p => p.state), inChunk = id => body.pieces.includes(id);
    for (const p of ps) { p.body = makeBody(`k${p.id}`, KIN, boxesOf(p), { x: p.pose.x, y: p.pose.y, a: p.pose.a, friction: 0.7 }); p.state = 'set'; }
    // joints to the tower (never to bare ground: a piece joins pieces) and, for a chunk, its own joints found afresh
    let toTower = 0;
    for (const p of ps) {
      for (const b of findBonds(p, { ground: false, pieces: true, ledge })) {
        if (inChunk(b.a)) { if (b.a < b.b) made.push(b); continue; }
        made.push(b); toTower += b.len;
      }
    }
    if (toTower < T.minJoint) { ps.forEach((p, i) => { p.body = null; p.state = was[i]; }); return false; }
    if (body.chunk) S.bonds = S.bonds.filter(b => !(inChunk(b.a) && inChunk(b.b)));
    // set: the support's sway is taken off, so each piece's rest pose is where it would sit with the tower unloaded
    const sup = made.filter(b => b.a && !inChunk(b.a)).sort((x, y) => y.len - x.len)[0], si = sup ? nodeOf.get(sup.a) : null;
    let dx = 0, dy = 0, da = 0, sx = 0, sy = 0;
    if (si != null && ug) { const o = 3 * si; dx = ug[o] + S.L * uw[o] + (us ? us[o] : 0); dy = ug[o + 1] + S.L * uw[o + 1] + (us ? us[o + 1] : 0); da = ug[o + 2] + S.L * uw[o + 2] + (us ? us[o + 2] : 0); sx = nodes[si].pose.x; sy = nodes[si].pose.y; }
    const back = (x, y) => [x - (dx - da * (y - sy)), y - (dy + da * (x - sx))];
    for (const p of ps) { const [rx, ry] = back(p.pose.x, p.pose.y); p.rest = { x: rx, y: ry, a: p.pose.a - da }; p.chunk = null; if (body.chunk) p.cracks++; W.add(p.body); }
    for (const b of made) { [b.p1[0], b.p1[1]] = back(b.p1[0], b.p1[1]); [b.p2[0], b.p2[1]] = back(b.p2[0], b.p2[1]); S.bonds.push(b); }
    W.remove(body); body.done = true;
    if (!body.chunk) S.landed++;
    events.push({ type: 'set', pieces: body.pieces, chunk: !!body.chunk, joints: made.length, at: [body.x, body.y] });
    dirty = true;
    // the city: new merges
    const before = S.merges.length; S.merges = updateMerges(cityPieces(), data, S.merges);
    for (const m of S.merges.made) events.push({ type: 'merge', kind: m.kind, members: m.members, id: m.id });
    if (S.merges.length !== before || S.merges.made.length) dirty = true;
    return true;
  }
  function looseStep(events) {
    for (const body of [...W.bodies]) {
      if (body.kind !== FREE || body.done) continue;
      bodyPose(body);
      // landings: a hit on the tower kicks the sway
      if (body.touchKin && !body.landed) { body.landed = true; events.push({ type: 'land', pieces: body.pieces, at: [body.x, body.y], speed: Math.abs(body.vy) + Math.abs(body.vx), mass: body.m }); }
      const sp = Math.abs(body.vx) + Math.abs(body.vy), still = sp < 0.3 && Math.abs(body.w) < 0.15 && (body.touchKin || body.touchStatic || body.touchFree);
      body.still = still ? body.still + 1 : 0;
      const inWater = water.find(w => body.x > w.x0 && body.x < w.x1 && body.y < w.y);
      if (inWater) { lose(body, 'water', events); continue; }
      if (body.y < lostBelow || Math.abs(body.x - level.crane.x) > 160 || body.age > 60 * HZ) { lose(body, 'fell', events); continue; }
      if (body.still >= Math.round(T.settleTime * HZ)) {
        if (body.touchKin && !body.pieces.some(id => S.pieces.get(id).cracks >= 3)) { if (trySet(body, events)) continue; }     // (a chunk that broke off three times stays loose)
        if (body.still >= Math.round((T.settleTime + T.loseTime) * HZ)) lose(body, body.touchStatic ? 'ground' : 'loose', events);
      }
    }
  }

  // ---- the step
  sim.act = (what) => {
    if (sim.result) return false;
    if (!CODES[what]) return false;
    pending.push(what); sim.log.push([S.tick, CODES[what]]);
    return true;
  };
  sim.step = () => {
    const events = [];
    if (sim.result) return events;
    const t = S.tick * DT;
    for (const a of pending.splice(0)) {
      if (a === 'drop') dropNow(events);
      else if (a === 'turn') turnNow(events);
      else if (a in STEER) S.crane.steer = STEER[a];
      else if (a === 'finish' && !S.finishing) { S.finishing = true; const C = S.crane; if (C.piece && C.phase !== 'wait') { const p = S.pieces.get(C.piece); p.state = 'unused'; C.piece = null; } C.phase = 'none'; events.push({ type: 'finish' }); }
    }
    if (S.tick === 0) nextPiece(events);
    if (dirty) rebuild();
    // wind and sway
    const w = windNow(t); S.wind.G = w.G; S.wind.W = w.W;
    if (frame) {
      const acc = S.omega * S.omega * (w.W - S.L) - 2 * S.zeta * S.omega * S.Ld;
      S.Ld += acc * DT; S.L += S.Ld * DT;
      placeStructure(DT);
    }
    craneStep(t, events);
    // loose bodies under gravity and a little wind
    const arbs = stepWorld(W, DT, { forceOn: b => { const h = Math.max(3, b.y), area = 3.6 * cell.depth; return [T.windPiece * T.windScale * area * level.wind.v10 * level.wind.v10 * Math.sqrt(h / 10) * w.W, 0, 0]; } });
    // what pressed on the tower this step kicks the sway (its share along the sway's shape)
    if (frame && mStar > 0) {
      let gen = 0;
      for (const arb of arbs.values()) {
        if (arb.b2.kind !== KIN || arb.b1.landed) continue;          // (the first touch only: a landing knocks the tower, resting on it does not)
        const pid = arb.b2.boxes[0].piece, i = nodeOf.get(pid); if (i == null) continue;
        let px = 0, py = 0; for (const c of arb.contacts) { px += c.pn * c.nx + c.pt * c.ny; py += c.pn * c.ny - c.pt * c.nx; }
        gen += px * uw[3 * i];                                          // (sideways only: a landing's weight is not a sway)
      }
      S.Ld += T.knock * gen / mStar;
    }
    looseStep(events);
    if (dirty) rebuild();
    // joints: the worst one over its limit breaks (one a step: a crack runs, it does not all go at once)
    if (frame) {
      const worst = jointLoads();
      if (worst && worst.ratio > 1) {
        worst.broken = true; S.brokenJoints++; S.damage += book.scoring.brokenJoint;
        events.push({ type: 'break', bond: worst.id, a: worst.a, b: worst.b, at: [(worst.p1[0] + worst.p2[0]) / 2, (worst.p1[1] + worst.p2[1]) / 2], ground: !!worst.ground });
        rebuild();
        const groups = looseParts(), total = structure().reduce((s, p) => s + (p.base ? 0 : p.cells), 0);
        for (const grp of groups) {
          const cells = grp.reduce((s, id) => s + (S.pieces.get(id).base ? 3 : S.pieces.get(id).cells), 0), base = grp.some(id => S.pieces.get(id).base);
          detach(grp, events);
          if ((base || (cells >= 0.5 * total && total >= 12)) && !S.over) { S.over = 'toppled'; S.endAt = S.tick + 4 * HZ; events.push({ type: 'toppled' }); }
        }
        if (groups.length) { rebuild(); const before = S.merges.length; S.merges = updateMerges(cityPieces(), data, S.merges); if (S.merges.length !== before) events.push({ type: 'unmerge' }); }
      }
      if (S.tick % 30 === 0 && act.some(b => b.creep)) creep();
    }
    // how tall
    S.top = 0; for (const p of structure()) for (const q of p.boxes) { const y = p.pose.y + Math.abs(p.body.s) * q.hx + Math.abs(p.body.c) * q.hy + p.body.s * q.ox + p.body.c * q.oy; if (y > S.top) S.top = y; }
    S.heightMax = Math.max(S.heightMax, S.top);
    S.wind.top = level.wind.v10 * Math.sqrt(Math.sqrt(Math.max(3, S.top) / 10)) * w.G;
    // the end
    if (!S.over && S.crane.phase === 'none' && !W.bodies.some(b => b.kind === FREE && !b.done && b.dropped)) {
      if (!S.endAt) { S.endAt = S.tick + Math.round(T.finalWind * HZ); events.push({ type: 'final', seconds: T.finalWind }); }
    }
    S.tick++;
    if ((S.endAt && S.tick >= S.endAt) || S.tick >= MAX_TICKS) finishRun(events);
    return events;
  };
  function finishRun(events) {
    const city = cityValue(cityPieces(), data, S.merges);
    const run = { level: level.id, seed, reason: S.over || (S.finishing ? 'finished' : 'done'), height: Math.max(0, Math.round(S.top * 10) / 10), heightMax: Math.round(S.heightMax * 10) / 10,
      pop: city.pop, jobs: city.jobs, beauty: city.beauty, merges: city.merges, damage: S.damage, lostCells: S.lostCells, brokenJoints: S.brokenJoints,
      placed: cityPieces().length, dropped: S.dropped, ticks: S.tick };
    run.score = scoreRun(run, book.scoring);
    run.points = run.score.total;
    sim.result = run;
    events.push({ type: 'end', result: run });
  }

  // ---- reading the state (the picture, the overlay, the tests)
  sim.structure = structure;
  sim.cityPieces = cityPieces;
  sim.bonds = () => act;
  sim.loose = () => W.bodies.filter(b => b.kind === FREE && !b.done);
  sim.hook = () => { const C = S.crane, tr = { tx: C.tx, tv: C.tv, steer: C.steer, reach: level.crane.reach }; return C.piece ? { piece: S.pieces.get(C.piece), x: C.x, y: C.y, hookY: C.hookY, phase: C.phase, t: C.t, left: Math.max(0, T.autoDrop - C.t), ...tr } : { piece: null, x: C.x, hookY: C.hookY, phase: C.phase, ...tr }; };
  sim.upcoming = (n = 3) => S.queue.slice(S.queueAt + (S.crane.piece ? 1 : 0), S.queueAt + (S.crane.piece ? 1 : 0) + n);
  sim.situation = () => { const s = sitNow(); return s ? { ...s, ...book.situations[s.kind], left: s.at + s.n - S.queueAt } : null; };
  sim.city = () => cityValue(cityPieces(), data, S.merges);
  sim.windAt = h => level.wind.v10 * Math.sqrt(Math.sqrt(Math.max(3, h) / 10)) * S.wind.G;
  /** The tilt of the top (degrees) and the balance: the centre of the tower's weight against its footing (-1 .. 1 =
   *  over the footing; past 1 = over the edge). */
  sim.balance = () => {
    const set = structure(); if (!set.length) return { tilt: 0, balance: 0, com: 0, lo: 0, hi: 0 };
    let top = set[0]; for (const p of set) if (p.pose.y > top.pose.y) top = p;
    let mx = 0, m = 0; for (const p of set) { mx += p.pose.x * p.mass; m += p.mass; } mx /= m;
    let lo = Infinity, hi = -Infinity; for (const b of act) if (!b.a) { lo = Math.min(lo, b.p1[0], b.p2[0]); hi = Math.max(hi, b.p1[0], b.p2[0]); }
    const mid = (lo + hi) / 2, half = Math.max(1, (hi - lo) / 2);
    return { tilt: top.pose.a * 180 / PI, balance: (mx - mid) / half, com: mx, lo, hi };
  };
  sim.hash = () => {
    const v = [S.tick, S.L, S.Ld, S.damage, S.queueAt, S.bonds.length, S.bonds.filter(b => b.broken).length, S.crane.tx, S.crane.tv, S.crane.sx, S.crane.sv];
    for (const p of S.pieces.values()) v.push(p.id, p.pose.x, p.pose.y, p.pose.a, p.state === 'set' ? 1 : p.state === 'lost' ? 2 : 3);
    for (const b of W.bodies) if (b.kind === FREE) v.push(b.x, b.y, b.a, b.vx, b.vy, b.w);
    return bitsHash(v);
  };
  return sim;
}

/** Play a whole run from its drop log (and nothing else) -> the sim at the end. log: [[tick, code], ...] */
export function replay(opts, log, { maxTicks = MAX_TICKS } = {}) {
  const sim = createSim(opts), byTick = new Map();
  for (const [t, c] of log) { if (!byTick.has(t)) byTick.set(t, []); byTick.get(t).push(c); }
  const names = Object.fromEntries(Object.entries(CODES).map(([k, v]) => [v, k]));
  while (!sim.result && sim.state.tick < maxTicks) {
    for (const c of byTick.get(sim.state.tick) || []) sim.act(names[c]);
    sim.step();
  }
  return sim;
}
