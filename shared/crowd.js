// Crowd Kit core — creatures, crowds, herds, packs, flocks and companions that never walk through each other.
// Pure: no three.js, no DOM — the same file runs in a page, in node tests and on a game server (it lives in shared/,
// which every game-server release already ships). Review page + README: crowdkit/ (owner 2026-11-30: "boars move
// through each other … I try to fix it each game … good AI with flocking for groups and proactive following modes
// where your companions try to stay in front in a formation … a system we can reuse").
//
// Ideas kept from the games (survey 2026-11-30): Rogueloot's separation + slide-round-blockers + unstick and its
// role slots with a catch-up boost; Grimring / Wyrmroad / Splat Town's hard pair push-out; Oathwild's pack spreading
// round a target (#167); the Fauna Kit's boids (topological 7 nearest, V slots, circling).
//
// THREE WAYS TO USE IT
//  1. A whole crowd the kit moves (review page, Fauna Kit biome):
//       const crowd = createCrowd({ seed: 1, obstacles: plan.colliders, blocked: (x, z) => false, bounds: { x: 0, z: 0, r: 60 } });
//       const boar = crowd.add({ x, z, r: 0.6, speed: 3.2 });            boar.seek(x, z) / wander() / flee(x, z) / follow(path)
//       const herd = crowd.herd([boar, …], { home: [x, z], radius: 14 }); herd.flee(x, z) — they run together; herd.moveTo(x, z) / herd.follow([[x, z], …]) — through a gate: the cut-off ones walk its trail
//       const f = crowd.formation(hero, [a, b, c], { shape: 'wedge', mode: 'front' });   f.setMode('flank')
//       crowd.update(dt)   (fixed steps inside; a.rx / a.rz / a.heading are the smoothed draw position and facing)
//  2. A game with its own brains (Oathwild, Splat Town): move as usual, then one call keeps bodies apart and makes
//     walkers step round each other instead of through:
//       for (const u of units) { u.px = u.x; u.pz = u.z; }   …game moves them…   steerMoves(units, dt)   (or resolveOverlaps(units))
//  3. Just the pieces: SpatialHash / SpatialHash3, createFormation (slots for any game's companions), boids3 + vSlot +
//     circleAt for birds, formationOffsets.
//
// Agents are plain objects: { x, z, r, vx, vz, mass } (mass Infinity / fixed: true = never pushed — a player hero).
// Same seed + same steps → same result, in a browser or on a server. Hot loops allocate nothing.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const hash2 = (x, z) => (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 0;
const hash3 = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 83492791) ^ Math.imul(z, 19349663)) >>> 0;
const invMass = a => (a.fixed || a.mass === Infinity ? 0 : 1 / (a.mass || 1));

/** mulberry32 — same seed, same numbers everywhere. */
export function crowdRng(seed = 1) {
  let s = (Math.floor(seed) >>> 0) || 0x9e3779b9;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ===================================================================================================== spatial hash
/**
 * Neighbours for hundreds or thousands of agents. build(list) reads each item's x / z (or p[0] / p[2]); near(x, z, r,
 * out) writes the indices within r into the Int32Array `out` and returns how many (no allocation).
 */
export class SpatialHash {
  constructor(cell = 2) { this.cell = cell; this.inv = 1 / cell; this.cap = 0; this.n = 0; this._ensure(64); }
  _ensure(n) {
    if (n <= this.cap) return;
    let cap = Math.max(64, this.cap); while (cap < n) cap *= 2;
    this.cap = cap; this.next = new Int32Array(cap); this.cx = new Int32Array(cap); this.cz = new Int32Array(cap);
    this.xs = new Float64Array(cap); this.zs = new Float64Array(cap); this.head = new Int32Array(cap * 2); this.mask = cap * 2 - 1;
  }
  build(list, n = list.length) {
    this._ensure(n); this.n = n;
    const { head, next, cx, cz, xs, zs, inv, mask } = this;
    head.fill(-1);
    for (let i = n - 1; i >= 0; i--) {   // backwards, so each cell lists its members in list order
      const a = list[i], x = a.p ? a.p[0] : a.x, z = a.p ? a.p[2] : a.z;
      xs[i] = x; zs[i] = z;
      const ix = Math.floor(x * inv), iz = Math.floor(z * inv); cx[i] = ix; cz[i] = iz;
      const h = hash2(ix, iz) & mask; next[i] = head[h]; head[h] = i;
    }
    return this;
  }
  /**
   * Indices within r of (x, z) (by the positions at build time), skipping `skip`, cell by cell, each cell in list
   * order. whole = true: everyone in the cells that reach r, unfiltered (a caller that measures live positions itself).
   */
  near(x, z, r, out, skip = -1, whole = false) {
    const { head, next, cx, cz, xs, zs, inv, mask } = this, r2 = r * r, max = out.length;
    const x0 = Math.floor((x - r) * inv), x1 = Math.floor((x + r) * inv), z0 = Math.floor((z - r) * inv), z1 = Math.floor((z + r) * inv);
    let k = 0;
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      for (let j = head[hash2(ix, iz) & mask]; j !== -1; j = next[j]) {
        if (j === skip || cx[j] !== ix || cz[j] !== iz) continue;
        if (!whole) { const dx = xs[j] - x, dz = zs[j] - z; if (dx * dx + dz * dz > r2) continue; }
        out[k++] = j; if (k >= max) return k;
      }
    }
    return k;
  }
}

/** The same in 3D (flying flocks): build(list) reads p[0..2] (or x, y, z). */
export class SpatialHash3 {
  constructor(cell = 4) { this.cell = cell; this.inv = 1 / cell; this.cap = 0; this.n = 0; this._ensure(64); }
  _ensure(n) {
    if (n <= this.cap) return;
    let cap = Math.max(64, this.cap); while (cap < n) cap *= 2;
    this.cap = cap; this.next = new Int32Array(cap); this.c = new Int32Array(cap * 3); this.ps = new Float64Array(cap * 3);
    this.head = new Int32Array(cap * 2); this.mask = cap * 2 - 1;
  }
  build(list, n = list.length) {
    this._ensure(n); this.n = n;
    const { head, next, c, ps, inv, mask } = this;
    head.fill(-1);
    for (let i = n - 1; i >= 0; i--) {
      const a = list[i], x = a.p ? a.p[0] : a.x, y = a.p ? a.p[1] : a.y, z = a.p ? a.p[2] : a.z;
      ps[i * 3] = x; ps[i * 3 + 1] = y; ps[i * 3 + 2] = z;
      const ix = Math.floor(x * inv), iy = Math.floor(y * inv), iz = Math.floor(z * inv);
      c[i * 3] = ix; c[i * 3 + 1] = iy; c[i * 3 + 2] = iz;
      const h = hash3(ix, iy, iz) & mask; next[i] = head[h]; head[h] = i;
    }
    return this;
  }
  near(x, y, z, r, out, skip = -1) {
    const { head, next, c, ps, inv, mask } = this, r2 = r * r, max = out.length;
    const x0 = Math.floor((x - r) * inv), x1 = Math.floor((x + r) * inv), y0 = Math.floor((y - r) * inv), y1 = Math.floor((y + r) * inv), z0 = Math.floor((z - r) * inv), z1 = Math.floor((z + r) * inv);
    let k = 0;
    for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) for (let iz = z0; iz <= z1; iz++) {
      for (let j = head[hash3(ix, iy, iz) & mask]; j !== -1; j = next[j]) {
        if (j === skip || c[j * 3] !== ix || c[j * 3 + 1] !== iy || c[j * 3 + 2] !== iz) continue;
        const dx = ps[j * 3] - x, dy = ps[j * 3 + 1] - y, dz = ps[j * 3 + 2] - z;
        if (dx * dx + dy * dy + dz * dz > r2) continue;
        out[k++] = j; if (k >= max) return k;
      }
    }
    return k;
  }
}

// ===================================================================================================== obstacles
/**
 * Things that never move: circles { x, z, r } (tree trunks, rocks — a Biome Kit plan's `colliders` as they are) and
 * boxes { minX, minZ, maxX, maxZ } (or { min: [x, z], max: [x, z] }, or { x, z, w, d } centred). Indexed once.
 *   hit(x, z, r) → is a body of radius r there?      push(a) → move a out (true if it was in)
 */
export class Obstacles {
  constructor(list = [], { cell = 4 } = {}) {
    this.cell = cell; this.inv = 1 / cell; this.map = new Map(); this.items = [];
    for (const o of list) this.add(o);
  }
  add(o) {
    let it;
    if (o.minX != null || o.min) {
      const x0 = o.minX ?? o.min[0], z0 = o.minZ ?? o.min[o.min.length === 3 ? 2 : 1], x1 = o.maxX ?? o.max[0], z1 = o.maxZ ?? o.max[o.max.length === 3 ? 2 : 1];
      it = { box: true, x0, z0, x1, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: 0 };
    } else if (o.w != null) it = { box: true, x0: o.x - o.w / 2, z0: o.z - o.d / 2, x1: o.x + o.w / 2, z1: o.z + o.d / 2, x: o.x, z: o.z, r: 0 };
    else it = { box: false, x: o.x, z: o.z, r: o.r, x0: o.x - o.r, z0: o.z - o.r, x1: o.x + o.r, z1: o.z + o.r };
    const idx = this.items.length; this.items.push(it);
    const pad = 2;   // bodies up to 2 m across find it from the next cell
    for (let ix = Math.floor((it.x0 - pad) * this.inv); ix <= Math.floor((it.x1 + pad) * this.inv); ix++)
      for (let iz = Math.floor((it.z0 - pad) * this.inv); iz <= Math.floor((it.z1 + pad) * this.inv); iz++) {
        const k = (ix + 32768) * 65536 + (iz + 32768);
        let l = this.map.get(k); if (!l) this.map.set(k, l = []); l.push(idx);
      }
    return it;
  }
  get count() { return this.items.length; }
  _list(x, z) { return this.map.get((Math.floor(x * this.inv) + 32768) * 65536 + (Math.floor(z * this.inv) + 32768)); }
  hit(x, z, r = 0) {
    const l = this._list(x, z); if (!l) return false;
    for (let i = 0; i < l.length; i++) {
      const o = this.items[l[i]];
      if (o.box) { const cx = clamp(x, o.x0, o.x1), cz = clamp(z, o.z0, o.z1), dx = x - cx, dz = z - cz; if (dx * dx + dz * dz < r * r || (dx === 0 && dz === 0)) return true; }
      else { const dx = x - o.x, dz = z - o.z, R = o.r + r; if (dx * dx + dz * dz < R * R) return true; }
    }
    return false;
  }
  push(a) {
    const l = this._list(a.x, a.z); if (!l) return false;
    let moved = false;
    for (let i = 0; i < l.length; i++) {
      const o = this.items[l[i]];
      if (o.box) {
        const cx = clamp(a.x, o.x0, o.x1), cz = clamp(a.z, o.z0, o.z1);
        let dx = a.x - cx, dz = a.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 === 0) {   // centre inside the box: out through the nearest face
          const l0 = a.x - o.x0, l1 = o.x1 - a.x, l2 = a.z - o.z0, l3 = o.z1 - a.z, m = Math.min(l0, l1, l2, l3);
          if (m === l0) a.x = o.x0 - a.r; else if (m === l1) a.x = o.x1 + a.r; else if (m === l2) a.z = o.z0 - a.r; else a.z = o.z1 + a.r;
          moved = true;
        } else if (d2 < a.r * a.r) { const d = Math.sqrt(d2), k = (a.r - d) / d; a.x += dx * k; a.z += dz * k; moved = true; }
      } else {
        const dx = a.x - o.x, dz = a.z - o.z, R = o.r + a.r, d2 = dx * dx + dz * dz;
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2);
        if (d < 1e-9) { a.x = o.x + R; } else { const k = (R - d) / d; a.x += dx * k; a.z += dz * k; }
        moved = true;
      }
    }
    return moved;
  }
}

function keepInBounds(a, b) {
  if (!b) return;
  if (b.r != null) { const dx = a.x - b.x, dz = a.z - b.z, R = b.r - a.r, d = Math.hypot(dx, dz); if (d > R && d > 0) { a.x = b.x + dx / d * R; a.z = b.z + dz / d * R; } }
  else { a.x = clamp(a.x, b.minX + a.r, b.maxX - a.r); a.z = clamp(a.z, b.minZ + a.r, b.maxZ - a.r); }
}
function inBounds(x, z, r, b) {
  if (!b) return true;
  if (b.r != null) { const dx = x - b.x, dz = z - b.z; return dx * dx + dz * dz <= (b.r - r) * (b.r - r); }
  return x >= b.minX + r && x <= b.maxX - r && z >= b.minZ + r && z <= b.maxZ - r;
}

// ===================================================================================================== keep apart
const _buf = new Int32Array(64);
const _grid = new SpatialHash(2);

/**
 * HARD rule: no two bodies overlap. Pushes overlapping pairs apart by their overlap, shared by mass (mass Infinity /
 * fixed: true never moves — a player hero), a few passes, then out of obstacles / back inside bounds / off blocked
 * ground (blocked(x, z, agent) → true — the agent lets one kind keep to the shore and another off the water; slides back toward px / pz, the position before this step, when it has one).
 * opts: { iterations = 4, gap = 0.02, obstacles (Obstacles or a list), blocked, bounds, grid, count, skip(a) }
 */
export function resolveOverlaps(list, opts = {}) {
  const n = opts.count ?? list.length; if (!n) return;
  const iters = opts.iterations ?? 4, gap = opts.gap ?? 0.02, grid = opts.grid || _grid, skip = opts.skip;
  const obs = opts.obstacles ? (opts.obstacles instanceof Obstacles ? opts.obstacles : new Obstacles(opts.obstacles)) : null;
  let maxR = 0; for (let i = 0; i < n; i++) if (list[i].r > maxR) maxR = list[i].r;
  for (let it = 0; it < iters; it++) {
    grid.build(list, n);   // fresh each pass: bodies moved in the last one
    let any = false;
    for (let i = 0; i < n; i++) {
      const a = list[i]; if (skip && skip(a)) continue;
      const ia = invMass(a);
      const cnt = grid.near(a.x, a.z, a.r + maxR + gap, _buf, i);
      for (let q = 0; q < cnt; q++) {
        const j = _buf[q]; if (j < i) continue;
        const b = list[j]; if (skip && skip(b)) continue;
        const ib = invMass(b), sum = ia + ib; if (sum === 0) continue;
        let dx = b.x - a.x, dz = b.z - a.z; const min = a.r + b.r + gap, d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-9) { const ang = ((i * 92821 + j * 68917) % 997) / 997 * TAU; dx = Math.cos(ang); dz = Math.sin(ang); d = 1; }
        else { dx /= d; dz /= d; }
        const push = min - (d2 < 1e-18 ? 0 : d); any = true;
        a.x -= dx * push * ia / sum; a.z -= dz * push * ia / sum;
        b.x += dx * push * ib / sum; b.z += dz * push * ib / sum;
      }
    }
    if (obs || opts.blocked || opts.bounds) for (let i = 0; i < n; i++) settleOne(list[i], obs, opts.blocked, opts.bounds);
    if (!any) break;   // nobody touching: done
  }
}
function settleOne(a, obs, blocked, bounds) {
  if (invMass(a) === 0) return;
  if (obs) obs.push(a);
  keepInBounds(a, bounds);
  if (blocked && blocked(a.x, a.z, a) && a.px != null) {
    if (!blocked(a.x, a.pz, a)) a.z = a.pz; else if (!blocked(a.px, a.z, a)) a.x = a.px; else { a.x = a.px; a.z = a.pz; }
  }
}

// ===================================================================================================== avoidance
export const AVOID = {
  horizon: 1.6,      // seconds ahead a walker looks for a coming bump
  margin: 0.12,      // extra metres kept between bodies when passing
  sepRange: 0.45,    // soft push starts this far outside touching
  sep: 2.4,          // soft push strength (m/s at touching)
  avoid: 2.2,        // strength of the sidestep
  keepRight: 0.6,    // head-on: both step to their own right, so they never dance
  queueGap: 0.55,    // a walker slows behind a slower one this close ahead in its lane (doorways queue)
  neighbours: 24,    // most neighbours looked at
  look: 4,           // farthest (m) a walker looks for others
  avoidFixed: true,  // step round fixed bodies (a hero) too; false = only the hard push (a game whose creatures CHASE the hero)
};
let _abuf = new Int32Array(24);
/**
 * One walker's velocity, bent so it steps round the others instead of through them: time-to-collision sidestep
 * (each walker takes half; a fixed one takes none, so the other takes all), "keep right" when head-on, a soft push
 * when close, and a slow-down behind a slower walker in its lane (queueing at gaps). Writes { x, z } into out.
 * Others' velocities are their vx / vz.
 */
export function avoidVelocity(i, list, grid, vx, vz, maxSpeed, out, P = AVOID, maxR = 1) {
  const a = list[i], sp = Math.hypot(vx, vz), ia = invMass(a);
  let ax = 0, az = 0, sx = 0, sz = 0, cap = Infinity;
  const look = Math.min(P.look ?? 4, a.r + maxR + P.sepRange + (sp + maxSpeed) * P.horizon * 0.5);
  if (_abuf.length !== P.neighbours) _abuf = new Int32Array(P.neighbours);   // only when the setting changes
  const buf = _abuf, cnt = grid.near(a.x, a.z, look, buf, i);
  const fx = sp > 1e-6 ? vx / sp : 0, fz = sp > 1e-6 ? vz / sp : 0;
  for (let q = 0; q < cnt; q++) {
    const b = list[buf[q]];
    const px = b.x - a.x, pz = b.z - a.z, d2 = px * px + pz * pz, R = a.r + b.r;
    const ib = invMass(b), share = ia === 0 ? 0 : ib === 0 ? 2 : 2 * ia / (ia + ib);   // who gives way
    if (ib === 0 && !P.avoidFixed) continue;
    const d = Math.sqrt(d2) || 1e-6;
    // soft push when close
    const sr = R + P.sepRange;
    if (d < sr) { const k = (sr - d) / P.sepRange * share; sx -= px / d * k; sz -= pz / d * k; }
    // time to collision
    const bvx = b.vx || 0, bvz = b.vz || 0, rvx = vx - bvx, rvz = vz - bvz, A = rvx * rvx + rvz * rvz;
    if (A > 1e-6) {
      const B = px * rvx + pz * rvz;
      if (B > 0) {
        const Rm = R + P.margin, C = d2 - Rm * Rm;
        if (C > 0) {
          const disc = B * B - A * C;
          if (disc > 0) {
            const t = (B - Math.sqrt(disc)) / A;
            if (t < P.horizon) {
              let nx = -(px - rvx * t), nz = -(pz - rvz * t); const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
              // head-on (the push is mostly backwards): add a step to the walker's own right
              const back = -(nx * fx + nz * fz);
              if (back > 0.5) { nx += fz * P.keepRight * 2 * back; nz += -fx * P.keepRight * 2 * back; }
              const w = clamp((P.horizon - t) / (t + 0.25), 0, 4) * share;
              ax += nx * w; az += nz * w;
            }
          }
        }
      }
    }
    // queueing: a slower one right ahead in my lane
    if (sp > 0.05 && ia > 0) {
      const along = px * fx + pz * fz, lat = Math.abs(px * fz - pz * fx);
      if (along > 0 && lat < R * 0.9 && along < R + P.queueGap) {
        const bsp = bvx * fx + bvz * fz;
        if (bsp > -0.2 * sp && bsp < sp) cap = Math.min(cap, Math.max(0, bsp) + (sp - Math.max(0, bsp)) * clamp((along - R) / P.queueGap, 0, 1));
      }
    }
  }
  let ox = vx + ax * P.avoid * Math.max(sp, 0.6) * 0.5 + sx * P.sep * 0.5;
  let oz = vz + az * P.avoid * Math.max(sp, 0.6) * 0.5 + sz * P.sep * 0.5;
  let os = Math.hypot(ox, oz);
  const lim = Math.min(maxSpeed, cap === Infinity ? Infinity : Math.max(cap, 0.15 * sp));
  if (os > lim) { ox *= lim / os; oz *= lim / os; }
  out.x = ox; out.z = oz;
  return out;
}

const _o = { x: 0, z: 0 };
/**
 * For games that move their own creatures: call after the game moved them this step (each with px / pz = where it
 * was). Velocities come from the move; each one is bent round its neighbours (avoidVelocity), then resolveOverlaps.
 * opts: { iterations, gap, obstacles, blocked, bounds, avoid (AVOID overrides), skip(a) (left exactly as the game put it),
 *         still(a) (a body that holds its spot unless pushed — default: did not move) }
 */
export function steerMoves(list, dt, opts = {}) {
  const n = list.length; if (!n || !(dt > 0)) return;
  const P = opts.avoid ? { ...AVOID, ...opts.avoid } : AVOID, skip = opts.skip, grid = opts.grid || _grid;
  let maxR = 0;
  for (let i = 0; i < n; i++) {
    const a = list[i]; if (a.r > maxR) maxR = a.r;
    const px = a.px ?? a.x, pz = a.pz ?? a.z;
    a.vx = (a.x - px) / dt; a.vz = (a.z - pz) / dt;
    a._mx = a.x; a._mz = a.z; a.x = px; a.z = pz;   // think from where everyone stood
  }
  grid.build(list, n);
  for (let i = 0; i < n; i++) {
    const a = list[i];
    if ((skip && skip(a)) || invMass(a) === 0) { a._nx = a._mx; a._nz = a._mz; continue; }
    const sp = Math.hypot(a.vx, a.vz);
    avoidVelocity(i, list, grid, a.vx, a.vz, Math.max(sp * 1.05, 0.5), _o, P, maxR);
    a._nx = a.x + _o.x * dt; a._nz = a.z + _o.z * dt;
  }
  for (let i = 0; i < n; i++) { const a = list[i]; a.x = a._nx; a.z = a._nz; }
  resolveOverlaps(list, { ...opts, grid });
}

// ===================================================================================================== formations
export const FORMATION_SHAPES = ['line', 'column', 'wedge', 'vee', 'box', 'circle', 'escort'];
export const FOLLOW_MODES = ['front', 'flank', 'behind', 'free'];
export const SHAPE_LABEL = { line: 'Line abreast', column: 'Column', wedge: 'Wedge', vee: 'V', box: 'Box', circle: 'Circle', escort: 'Escort' };
export const MODE_LABEL = { front: 'In front', flank: 'Flanking', behind: 'Behind', free: 'Free' };

/** A shape's slots for n members: [{ s, f }] — s to the right, f forward, front-most slot at f = 0 (rings: centred). */
export function formationOffsets(shape, n, spacing = 1.8, out = []) {
  out.length = n;
  const c = spacing;
  for (let i = 0; i < n; i++) {
    const o = out[i] || (out[i] = { s: 0, f: 0 });
    const k = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
    switch (shape) {
      case 'column': o.s = 0; o.f = -i * c; break;
      case 'wedge': o.s = i ? side * k * c * 0.8 : 0; o.f = i ? -k * c * 0.75 : 0; break;
      case 'vee': o.s = i ? side * k * c * 0.8 : 0; o.f = i ? k * c * 0.75 : 0; break;
      case 'box': { const cols = Math.ceil(Math.sqrt(n)), row = Math.floor(i / cols), col = i % cols, inRow = Math.min(cols, n - row * cols); o.s = (col - (inRow - 1) / 2) * c; o.f = -row * c; break; }
      case 'circle': { const R = Math.max(c, n * c / TAU), a = (i / n) * TAU; o.s = Math.sin(a) * R; o.f = Math.cos(a) * R; break; }
      case 'escort': { const R = c * 1.3, a = ((i + 0.5) / n - 0.5) * TAU * 0.85; o.s = Math.sin(a) * R; o.f = Math.cos(a) * R; break; }
      default: o.s = (i - (n - 1) / 2) * c; o.f = 0;   // line
    }
  }
  if (shape === 'vee' && n) { let m = -Infinity; for (const o of out) m = Math.max(m, o.f); for (const o of out) o.f -= m; }
  return out;
}

/**
 * Companions holding slots round a leader — PROACTIVE: the slots sit where the leader is GOING (its position a moment
 * ahead from its velocity, facing its smoothed heading), so companions stay in front / on the flanks while it walks.
 *   const f = createFormation({ shape: 'wedge', mode: 'front', spacing: 1.8 });
 *   f.update(leader, dt, members, isFree)   → each member gets slotX, slotZ (where to be), slotVX, slotVZ (the leader's
 *                                              velocity, to match), slotBoost (≥ 1: catch up when far), slotFar (m)
 *   followVelocity(m, speed, out)            → a velocity toward the slot (feed-forward + arrive), for any game
 * leader: { x, z, vx?, vz?, yaw?/heading? } (velocity is estimated from its moves when it has none).
 * modes: front (slots ahead — the owner's default), flank (both sides), behind (trailing), free (loose ring, only moves
 *   when it drifts far). isFree(x, z, r) → false where a slot can't be stood on: that member falls back BEHIND, on
 *   the leader's own trail, until there is room again (tight spaces). A member with busy = true (fighting) is left
 *   alone; when busy clears it comes back with the catch-up boost (regroup). Slots are re-assigned so paths don't
 *   cross (fewest total metres), and a companion in the leader's way steps aside.
 */
export function createFormation(opts = {}) {
  const P = { shape: 'wedge', mode: 'front', spacing: 1.8, gap: 1.9, lead: 0.6, turn: 4, catchUp: 1.7, reassign: 1.2, radius: 0.5, ...opts };
  const offs = [], assign = [], trail = new Float64Array(128); let trailN = 0, trailHead = 0;
  let heading = opts.heading ?? 0, lvx = 0, lvz = 0, lx = null, lz = null, clock = 0, nextAssign = 0, lastN = -1, dirty = true, unsettled = true;
  const F = {
    get shape() { return P.shape; }, get mode() { return P.mode; }, get heading() { return heading; }, P,
    setShape(s) { if (s !== P.shape) { P.shape = s; dirty = true; } return F; },
    setMode(m) { if (m !== P.mode) { P.mode = m; dirty = true; } return F; },
    set(o) { Object.assign(P, o); dirty = true; return F; },
    regroup(members) { if (members) for (const m of members) m.busy = false; dirty = true; return F; },
    /** The slot (leader-local s right, f forward) member index i holds now. */
    slotOf(i) { return offs[assign[i]] || null; },
    update(leader, dt, members, isFree = null) {
      const n = members.length; clock += dt;
      // the leader's motion: its own velocity, or estimated from how it moved
      let vx = leader.vx, vz = leader.vz;
      if (vx == null) { if (lx == null || !(dt > 0)) { vx = 0; vz = 0; } else { vx = (leader.x - lx) / dt; vz = (leader.z - lz) / dt; } lvx += (vx - lvx) * Math.min(1, dt * 8); lvz += (vz - lvz) * Math.min(1, dt * 8); vx = lvx; vz = lvz; }
      else { lvx = vx; lvz = vz; }
      lx = leader.x; lz = leader.z;
      const ls = Math.hypot(vx, vz), moving = ls > 0.35;
      const want = moving ? Math.atan2(vx, vz) : (leader.heading ?? leader.yaw ?? heading);
      heading += clamp(wrapA(want - heading), -P.turn * dt, P.turn * dt);
      if (Math.abs(wrapA(want - heading)) > 2.6 && moving) heading = want;   // a full about-turn: snap, don't sweep through the leader
      const fx = Math.sin(heading), fz = Math.cos(heading), rx = fz, rz = -fx;
      // the trail (for falling back behind in tight spaces): a point every 0.5 m
      const last = trailN ? (trailHead + 63) % 64 : -1;
      if (!trailN || Math.hypot(trail[last * 2] - leader.x, trail[last * 2 + 1] - leader.z) > 0.5) { trail[trailHead * 2] = leader.x; trail[trailHead * 2 + 1] = leader.z; trailHead = (trailHead + 1) % 64; trailN = Math.min(64, trailN + 1); }
      // slots in leader space, placed by mode
      formationOffsets(P.mode === 'free' ? 'escort' : P.shape, n, P.spacing, offs);
      const ring = P.shape === 'escort' || P.mode === 'free';   // round the leader (a circle sits wholly ahead / behind like any shape)
      if (P.mode === 'flank') for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, rank = Math.floor(i / 2); offs[i].s = side * (P.gap + 0.2); offs[i].f = 0.5 - rank * P.spacing * 0.9; }
      else if (!ring) {
        let minF = Infinity, maxF = -Infinity; for (let i = 0; i < n; i++) { minF = Math.min(minF, offs[i].f); maxF = Math.max(maxF, offs[i].f); }
        if (P.mode === 'front') for (let i = 0; i < n; i++) offs[i].f += P.gap - minF;
        else for (let i = 0; i < n; i++) offs[i].f += -P.gap - maxF;   // behind
      } else if (P.mode === 'behind') for (let i = 0; i < n; i++) { offs[i].f = -offs[i].f; offs[i].s = -offs[i].s; }   // escort behind: the open side faces forward, the lane stays clear
      // front: no slot in the leader's walking lane short of where it will be in a moment (never in its way)
      const lane = P.radius * 2 + 0.2, corridor = ls * 0.7 + P.radius * 2 + 0.6;
      // (the whole shape moves up, so it keeps its form)
      if (P.mode === 'front' && moving) {
        let need = 0; for (let i = 0; i < n; i++) if (Math.abs(offs[i].s) < lane && offs[i].f < corridor) need = Math.max(need, corridor - offs[i].f);
        if (need) for (let i = 0; i < n; i++) offs[i].f += need;
      }
      // where the slots are in the world: from where the leader is GOING
      const t = moving && P.mode !== 'behind' ? P.lead : 0, cx = leader.x + vx * t, cz = leader.z + vz * t;   // trailing slots hang off where it IS
      // assignment: fewest total metres (greedy, then swap pairs while it helps)
      if (n !== lastN || dirty || clock >= nextAssign) { assignSlots(members, offs, cx, cz, fx, fz, rx, rz, assign, n !== lastN || dirty); lastN = n; dirty = false; nextAssign = clock + (unsettled ? 0.35 : P.reassign); }   // look again soon while someone is still finding its place
      let back = 0; unsettled = false;
      for (let i = 0; i < n; i++) {
        const m = members[i]; if (m.busy) continue;
        const o = offs[assign[i]];
        let x = cx + rx * o.s + fx * o.f, z = cz + rz * o.s + fz * o.f;
        // no room there (a wall, a cliff, a narrow pass): fall in behind, on the leader's trail
        const blockedHere = isFree && (!isFree(x, z, m.r ?? P.radius) || !isFree((x + leader.x) / 2, (z + leader.z) / 2, (m.r ?? P.radius) * 0.8));
        if (blockedHere) m.fallUntil = clock + 0.8;
        if (m.fallUntil > clock && trailN > 1) {
          const want2 = P.gap * 0.9 + back * P.spacing * 0.9; back++;
          let acc = 0, px = leader.x, pz = leader.z, k = (trailHead + 63) % 64, got = false;
          for (let s = 0; s < trailN; s++) { const qx = trail[k * 2], qz = trail[k * 2 + 1], d = Math.hypot(qx - px, qz - pz); if (acc + d >= want2) { const u = (want2 - acc) / (d || 1); x = px + (qx - px) * u; z = pz + (qz - pz) * u; got = true; break; } acc += d; px = qx; pz = qz; k = (k + 63) % 64; }
          if (!got) { x = px; z = pz; }
          m.slotBack = true;
        } else m.slotBack = false;
        // a companion standing in the leader's lane just ahead steps aside
        if (moving) {
          const dx = m.x - leader.x, dz = m.z - leader.z, along = dx * fx + dz * fz, lat = dx * rx + dz * rz;
          // about to be walked into: step out of its lane (further up the lane a companion may cross to its slot)
          if (along > 0 && along < P.radius * 2 + 0.4 + ls * 0.3 && Math.abs(lat) < lane) { const side = lat >= 0 ? 1 : -1; x = m.x + rx * side * (lane + 0.4) + fx * 0.3; z = m.z + rz * side * (lane + 0.4) + fz * 0.3; }
        }
        const far = Math.hypot(x - m.x, z - m.z); if (far > 1.2) unsettled = true;
        m.slotX = x; m.slotZ = z; m.slotVX = vx; m.slotVZ = vz; m.slotFar = far; m.slotLoose = P.mode === 'free';
        m.slotBoost = 1 + clamp((far - 1.5) / 4, 0, 1) * (P.catchUp - 1);
        m.slotHeading = heading;
      }
      return F;
    },
  };
  return F;
}
const _perm = new Int8Array(8), _bestP = new Int8Array(8), _used = new Uint8Array(8);
function assignSlots(members, offs, cx, cz, fx, fz, rx, rz, assign, fresh) {
  const n = members.length;
  const cost = (i, s) => { const m = members[i], o = offs[s], x = cx + rx * o.s + fx * o.f, z = cz + rz * o.s + fz * o.f; return (m.x - x) ** 2 + (m.z - z) ** 2; };
  const fresh2 = fresh || assign.length !== n;
  let now = 0; if (!fresh2) for (let i = 0; i < n; i++) now += cost(i, assign[i]);
  if (n <= 6) {
    // small parties: try every order (720 at most) — the fewest total metres never has two paths crossing
    let best = Infinity;
    const rec = (i, acc) => {
      if (acc >= best) return;
      if (i === n) { best = acc; for (let k = 0; k < n; k++) _bestP[k] = _perm[k]; return; }
      for (let s = 0; s < n; s++) if (!_used[s]) { _used[s] = 1; _perm[i] = s; rec(i + 1, acc + cost(i, s)); _used[s] = 0; }
    };
    rec(0, 0);
    if (fresh2 || best < now * 0.92 - 0.05) { assign.length = n; for (let k = 0; k < n; k++) assign[k] = _bestP[k]; }
    return;
  }
  if (fresh2) {
    assign.length = n; const taken = new Uint8Array(n);
    for (let i = 0; i < n; i++) { let best = -1, bc = Infinity; for (let s = 0; s < n; s++) if (!taken[s]) { const c = cost(i, s); if (c < bc) { bc = c; best = s; } } assign[i] = best; taken[best] = 1; }
  }
  // bigger groups: swap pairs while the total shrinks (removes crossings); a small margin keeps it from flickering
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = assign[i], b = assign[j];
      if (cost(i, b) + cost(j, a) < (cost(i, a) + cost(j, b)) * 0.9 - 0.05) { assign[i] = b; assign[j] = a; changed = true; }
    }
    if (!changed) break;
  }
}
/** A velocity for a formation member toward its slot: the leader's velocity plus an arrive, capped at speed x boost. */
export function followVelocity(m, speed, out = { x: 0, z: 0 }) {
  const dx = m.slotX - m.x, dz = m.slotZ - m.z, d = Math.hypot(dx, dz);
  if (m.slotLoose && d < 2.5 && Math.hypot(m.slotVX, m.slotVZ) < 0.3) { out.x = 0; out.z = 0; return out; }
  const k = d < 0.08 ? 0 : 2.2;
  let vx = (m.slotVX || 0) + dx * k, vz = (m.slotVZ || 0) + dz * k;
  const s = Math.hypot(vx, vz), lim = speed * (m.slotBoost || 1);
  if (s > lim) { vx *= lim / s; vz *= lim / s; }
  out.x = vx; out.z = vz; return out;
}

// ===================================================================================================== birds (3D)
/**
 * Classic boids for one bird: separation (within P.sepR), alignment and cohesion with its P.neighbours nearest within
 * P.view (a starling watches ~7, not everyone in range — turns ripple through the flock). Adds to out[0..2] the
 * steering acceleration (weights P.sep, P.align, P.cohere). list items: { p: [x, y, z], v: [x, y, z] }.
 */
const _b3 = new Int32Array(96), _d3 = new Float64Array(96);
export function boids3(i, list, grid, P, out) {
  const b = list[i], x = b.p[0], y = b.p[1], z = b.p[2];
  const cnt = grid.near(x, y, z, P.view, _b3, i), K = Math.min(P.neighbours || 7, cnt);
  for (let q = 0; q < cnt; q++) { const o = list[_b3[q]]; _d3[q] = (o.p[0] - x) ** 2 + (o.p[1] - y) ** 2 + (o.p[2] - z) ** 2; }
  // partial selection: the K nearest to the front
  for (let a = 0; a < K; a++) { let m = a; for (let c = a + 1; c < cnt; c++) if (_d3[c] < _d3[m]) m = c; if (m !== a) { let t = _d3[a]; _d3[a] = _d3[m]; _d3[m] = t; t = _b3[a]; _b3[a] = _b3[m]; _b3[m] = t; } }
  let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0;
  const sr2 = P.sepR * P.sepR;
  for (let q = 0; q < K; q++) {
    const o = list[_b3[q]], dx = o.p[0] - x, dy = o.p[1] - y, dz = o.p[2] - z, d2 = _d3[q];
    ax += o.v[0]; ay += o.v[1]; az += o.v[2]; cx += dx; cy += dy; cz += dz;
    if (d2 < sr2) { const k = (P.sepR - Math.sqrt(d2)) / P.sepR / Math.max(0.05, Math.sqrt(d2)); sx -= dx * k; sy -= dy * k; sz -= dz * k; }
  }
  if (K) {
    out[0] += sx * P.sep + (ax / K - b.v[0]) * P.align + cx / K * P.cohere;
    out[1] += sy * P.sep + (ay / K - b.v[1]) * P.align + cy / K * P.cohere;
    out[2] += sz * P.sep + (az / K - b.v[2]) * P.align + cz / K * P.cohere;
  }
  return K;
}
/**
 * A V formation's slot i behind its leader: { back, side } in metres (i = 0 is the leader; odd to the right, even to
 * the left; each bird in the wake of the one ahead, `angle` from the line of flight). out is reused.
 */
export function vSlot(i, { angle = 0.6, spacing = 1.2 } = {}, out = { back: 0, side: 0 }) {
  const k = Math.ceil(i / 2), side = i === 0 ? 0 : i % 2 ? 1 : -1;
  out.back = k * spacing * Math.cos(angle); out.side = side * k * spacing * Math.sin(angle);
  return out;
}
/** A point on a circle (soaring, a herd's patrol, an orbit): centre, radius, angle → out [x, y, z]. */
export function circleAt(cx, cy, cz, r, angle, out = [0, 0, 0]) { out[0] = cx + Math.cos(angle) * r; out[1] = cy; out[2] = cz + Math.sin(angle) * r; return out; }

// ===================================================================================================== the managed crowd
export const CROWD_DEFAULTS = { hz: 30, maxSteps: 5, cell: 3, turn: 6, probe: 0.8, iterations: 4, gap: 0.03 };
const _d = { x: 0, z: 0 };

/**
 * A crowd the kit moves itself. createCrowd({ seed, hz, obstacles, blocked, bounds, avoid, threats }) →
 *   add(spec) → agent        remove(agent)        update(dt) (fixed steps) / step(h)
 *   herd(members, opts) / pack(members, opts)    formation(leader, members, opts)
 *   isFree(x, z, r)          agents, groups, threats ([{ x, z, range }] — herds run from these), stats()
 * An agent: { x, z, r, speed, accel, mass, vx, vz, heading, rx, rz (draw position, smoothed between fixed steps),
 *   mode ('idle' | 'seek' | 'wander' | 'flee' | 'path' | 'slot' | 'herd' | 'manual'), moving (0..1 of its top speed) }
 *   and its orders: seek(x, z, { arrive, run }), wander({ home, radius, pause }), flee(x, z, { range }), pursue(other),
 *   follow(points, { loop }) (any A* result: [[x, z], …] or [{ x, z }, …]), stop(), manual(vx, vz) (the game steers,
 *   the kit still keeps it off the others).
 */
export function createCrowd(opts = {}) {
  const C = { ...CROWD_DEFAULTS, ...opts };
  const P = opts.avoid ? { ...AVOID, ...opts.avoid } : { ...AVOID };
  const rng = crowdRng(opts.seed ?? 1);
  const agents = [], groups = [], formations = [];
  const grid = new SpatialHash(C.cell);
  let obstacles = opts.obstacles ? (opts.obstacles instanceof Obstacles ? opts.obstacles : new Obstacles(opts.obstacles)) : null;
  let acc = 0, clock = 0, nextId = 1, stepMs = 0, steps = 0;
  const crowd = {
    agents, groups, formations, rng, P, C,
    threats: opts.threats || [],
    get time() { return clock; },
    get obstacles() { return obstacles; },
    setObstacles(list) { obstacles = list ? (list instanceof Obstacles ? list : new Obstacles(list)) : null; },
    blocked: opts.blocked || null,
    bounds: opts.bounds || null,
    isFree(x, z, r = 0.4, who = null) { return inBounds(x, z, r, crowd.bounds) && !(obstacles && obstacles.hit(x, z, r)) && !(crowd.blocked && crowd.blocked(x, z, who)); },
    /** Can a body of radius r walk straight from (x0, z0) to (x1, z1)? (samples every 0.7 r along the line) */
    canWalk(x0, z0, x1, z1, r = 0.4) {
      const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), n = Math.ceil(L / Math.max(0.15, r * 0.7));
      for (let i = 1; i <= n; i++) { const t = i / n; if (!crowd.isFree(x0 + dx * t, z0 + dz * t, r)) return false; }
      return true;
    },
    add(spec = {}) { const a = makeAgent(spec, nextId++, rng, crowd); agents.push(a); return a; },
    remove(a) { const i = agents.indexOf(a); if (i >= 0) agents.splice(i, 1); for (const g of groups) { const k = g.members.indexOf(a); if (k >= 0) g.members.splice(k, 1); } for (const f of formations) { const k = f.members.indexOf(a); if (k >= 0) f.members.splice(k, 1); } },
    herd(members, o = {}) { const g = makeHerd(crowd, members, { kind: 'herd', ...o }); groups.push(g); return g; },
    pack(members, o = {}) { const g = makeHerd(crowd, members, { kind: 'pack', spread: 1.3, pace: 1.6, roam: 0.7, ...o }); groups.push(g); return g; },
    formation(leader, members, o = {}) {
      const f = createFormation({ radius: members[0]?.r ?? 0.5, ...o });
      const wrap = { leader, members: [...members], f, setMode: m => { f.setMode(m); return wrap; }, setShape: s => { f.setShape(s); return wrap; }, regroup: () => { f.regroup(wrap.members); return wrap; }, release(m) { m.busy = true; }, dispose() { const i = formations.indexOf(wrap); if (i >= 0) formations.splice(i, 1); for (const m of wrap.members) if (m.mode === 'slot') m.mode = 'idle'; } };
      for (const m of wrap.members) { m.mode = 'slot'; m.formation = wrap; }
      formations.push(wrap); return wrap;
    },
    /** Move on by dt seconds of real time (any frame rate): fixed steps of 1/hz inside; rx / rz are smoothed between. */
    update(dt) {
      acc += Math.min(dt, C.maxSteps / C.hz);
      const h = 1 / C.hz;
      while (acc >= h) { crowd.step(h); acc -= h; }
      const t = acc / h;
      for (const a of agents) { a.rx = a.px + (a.x - a.px) * t; a.rz = a.pz + (a.z - a.pz) * t; }
    },
    step(h) {
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      clock += h;
      const n = agents.length;
      let maxR = 0, maxS = 0;
      for (let i = 0; i < n; i++) { const a = agents[i]; a.px = a.x; a.pz = a.z; if (a.r > maxR) maxR = a.r; if (a.speed > maxS) maxS = a.speed; }
      grid.build(agents, n);
      for (const g of groups) g.think(h);
      for (const w of formations) {
        const L = w.leader;
        w.f.update(L, h, w.members, (x, z, r) => crowd.isFree(x, z, r));
      }
      // what each one wants, bent round still things and round each other
      for (let i = 0; i < n; i++) {
        const a = agents[i];
        desire(crowd, a, h, _d);
        if (_d.x || _d.z) probeObstacles(crowd, a, _d);
        if (invMass(a) === 0 && a.mode === 'manual') { a.dx = _d.x; a.dz = _d.z; continue; }
        avoidVelocity(i, agents, grid, _d.x, _d.z, a.speed * (a.boost || 1) * (a.mode === 'flee' || a.run ? 1.25 : 1), _d, P, maxR);
        a.dx = _d.x; a.dz = _d.z;
      }
      // turn the wish into motion (limited acceleration), then move
      for (let i = 0; i < n; i++) {
        const a = agents[i];
        let ex = a.dx - a.vx, ez = a.dz - a.vz; const e = Math.hypot(ex, ez), lim = a.accel * h;
        if (e > lim) { ex *= lim / e; ez *= lim / e; }
        a.vx += ex; a.vz += ez;
        a.x += a.vx * h; a.z += a.vz * h;
        const sp = Math.hypot(a.vx, a.vz);
        a.moving = sp / Math.max(0.01, a.speed);
        if (sp > 0.12) a.heading += clamp(wrapA(Math.atan2(a.vx, a.vz) - a.heading), -C.turn * h * Math.max(1, sp), C.turn * h * Math.max(1, sp));
        else if (a.mode === 'slot' && a.slotHeading != null && a.slotFar < 0.5) a.heading += wrapA(a.slotHeading - a.heading) * Math.min(1, h * 3);
      }
      resolveOverlaps(agents, { grid, obstacles, blocked: crowd.blocked, bounds: crowd.bounds, iterations: C.iterations, gap: C.gap });
      // what the push-out did counts as motion too (others read vx / vz next step)
      for (let i = 0; i < n; i++) { const a = agents[i]; a.vx = (a.x - a.px) / h; a.vz = (a.z - a.pz) / h; stuckCheck(crowd, a, h); }
      if (t0) { stepMs += performance.now() - t0; steps++; }
    },
    stats() { return { agents: agents.length, groups: groups.length, formations: formations.length, obstacles: obstacles?.count || 0, stepMs: steps ? stepMs / steps : 0, time: clock }; },
    /** Closest two bodies (centre distance / sum of radii): ≥ 1 means nobody overlaps. For tests and the review page. */
    minGap() { let m = Infinity; grid.build(agents); const b = new Int32Array(64); for (let i = 0; i < agents.length; i++) { const a = agents[i], c = grid.near(a.x, a.z, a.r + 3, b, i); for (let q = 0; q < c; q++) { const o = agents[b[q]]; m = Math.min(m, Math.hypot(o.x - a.x, o.z - a.z) / (a.r + o.r)); } } return m; },
  };
  return crowd;
}

function makeAgent(spec, id, rng, crowd) {
  const a = {
    id, x: spec.x ?? 0, z: spec.z ?? 0, r: spec.r ?? 0.4, speed: spec.speed ?? 2.5, accel: spec.accel ?? (spec.speed ?? 2.5) * 4, mass: spec.mass ?? 1,
    fixed: !!spec.fixed, vx: 0, vz: 0, dx: 0, dz: 0, px: spec.x ?? 0, pz: spec.z ?? 0, rx: spec.x ?? 0, rz: spec.z ?? 0, heading: spec.heading ?? rng() * TAU,
    mode: 'idle', tx: 0, tz: 0, arrive: 1, run: false, boost: 1, moving: 0, seedR: rng(),
    home: null, wanderR: 0, pause: 0, waitT: 0, fleeX: 0, fleeZ: 0, fleeR: 0, target: null, path: null, pathI: 0, loop: false,
    group: null, formation: null, busy: false, arrived: false, stuck: 0, avoidSide: 1, mvx: 0, mvz: 0, data: spec.data ?? null, kind: spec.kind ?? null,
  };
  a.seek = (x, z, o = {}) => { a.mode = 'seek'; a.tx = x; a.tz = z; a.arrive = o.arrive ?? 1; a.run = !!o.run; a.arrived = false; return a; };
  a.wander = (o = {}) => { a.mode = 'wander'; a.home = o.home ? [o.home[0], o.home[1]] : [a.x, a.z]; a.wanderR = o.radius ?? 6; a.pause = o.pause ?? 4; a.waitT = 0; a.tx = a.x; a.tz = a.z; a.arrived = true; return a; };
  a.flee = (x, z, o = {}) => { a.mode = 'flee'; a.fleeX = x; a.fleeZ = z; a.fleeR = o.range ?? 10; a.then = o.then || 'idle'; return a; };
  a.pursue = (other, o = {}) => { a.mode = 'pursue'; a.target = other; a.arrive = o.arrive ?? (a.r + (other.r || 0.4) + 0.2); return a; };
  a.follow = (pts, o = {}) => {
    const n = pts.length; a.path = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) { const p = pts[i]; a.path[i * 2] = Array.isArray(p) ? p[0] : p.x; a.path[i * 2 + 1] = Array.isArray(p) ? p[1] : p.z; }
    a.pathI = 0; a.loop = !!o.loop; a.mode = 'path'; a.arrive = o.arrive ?? 1; a.arrived = false; return a;
  };
  a.stop = () => { a.mode = 'idle'; return a; };
  a.manual = (vx, vz) => { a.mode = 'manual'; a.mvx = vx; a.mvz = vz; return a; };
  return a;
}

function arriveInto(a, tx, tz, speed, slow, out) {
  const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
  if (d < 0.05) { out.x = 0; out.z = 0; return d; }
  const s = speed * Math.min(1, d / Math.max(0.01, slow));
  out.x = dx / d * s; out.z = dz / d * s; return d;
}

function desire(crowd, a, h, out) {
  out.x = 0; out.z = 0; a.boost = 1;
  if (a.busy && a.mode === 'slot') return;
  switch (a.mode) {
    case 'seek': { const d = arriveInto(a, a.tx, a.tz, a.speed * (a.run ? 1.25 : 1), a.arrive, out); if (d < 0.1) a.arrived = true; break; }
    case 'pursue': { const t = a.target; if (!t) break; const d = Math.hypot(t.x - a.x, t.z - a.z), T = clamp(d / Math.max(0.5, a.speed), 0, 1.5); arriveInto(a, t.x + (t.vx || 0) * T, t.z + (t.vz || 0) * T, a.speed * 1.15, a.arrive, out); if (d < a.arrive) { out.x = 0; out.z = 0; } break; }
    case 'wander': {
      if (a.waitT > 0) { a.waitT -= h; break; }
      if (a.arrived) {
        // a new spot within the home ring that can be stood on (a few tries)
        for (let k = 0; k < 6; k++) { const ang = crowd.rng() * TAU, r = Math.sqrt(crowd.rng()) * a.wanderR, x = a.home[0] + Math.cos(ang) * r, z = a.home[1] + Math.sin(ang) * r; if (crowd.isFree(x, z, a.r, a)) { a.tx = x; a.tz = z; break; } }
        a.arrived = false;
      }
      const d = arriveInto(a, a.tx, a.tz, a.speed * 0.45, 1, out);
      if (d < Math.max(0.4, a.r) || a.stuck > 1.2) { a.arrived = true; a.stuck = 0; a.waitT = a.pause * (0.4 + crowd.rng() * 1.2); out.x = 0; out.z = 0; }
      break;
    }
    case 'flee': {
      const dx = a.x - a.fleeX, dz = a.z - a.fleeZ, d = Math.hypot(dx, dz) || 1;
      if (d > a.fleeR) { a.mode = a.then; break; }
      out.x = dx / d * a.speed * 1.25; out.z = dz / d * a.speed * 1.25; break;
    }
    case 'path': {
      const P = a.path, n = P.length / 2; if (!n) break;
      let tx = P[a.pathI * 2], tz = P[a.pathI * 2 + 1];
      const last = a.pathI === n - 1 && !a.loop;
      const d = Math.hypot(tx - a.x, tz - a.z);
      if (!last && d < Math.max(0.6, a.r * 1.5)) { a.pathI = (a.pathI + 1) % n; tx = P[a.pathI * 2]; tz = P[a.pathI * 2 + 1]; }
      if (last) { const dd = arriveInto(a, tx, tz, a.speed, a.arrive, out); if (dd < 0.1) a.arrived = true; }
      else { const dd = Math.hypot(tx - a.x, tz - a.z) || 1; out.x = (tx - a.x) / dd * a.speed; out.z = (tz - a.z) / dd * a.speed; }
      break;
    }
    case 'slot': if (a.slotX != null) { followVelocity(a, a.speed, out); a.boost = a.slotBoost || 1; } break;
    case 'herd': { if (a.group) a.group.memberDesire(a, out); break; }
    case 'manual': out.x = a.mvx; out.z = a.mvz; break;
  }
}

// look ahead along the wish; if a still thing / blocked ground / the edge is there, turn to the first clear side
// (keeping the side it chose last time, so it doesn't dither)
function probeObstacles(crowd, a, d) {
  const sp = Math.hypot(d.x, d.z); if (sp < 0.05) return;
  if (!crowd.obstacles && !crowd.blocked && !crowd.bounds) return;
  const L = a.r + Math.max(0.6, sp * crowd.C.probe), fx = d.x / sp, fz = d.z / sp;
  if (clearAhead(crowd, a, fx, fz, L)) return;
  for (let k = 1; k <= 6; k++) for (let t = 0; t < 2; t++) {
    const sgn = t ? -a.avoidSide : a.avoidSide, ang = sgn * k * 0.38, c = Math.cos(ang), s = Math.sin(ang), rx = fx * c + fz * s, rz = -fx * s + fz * c;
    if (clearAhead(crowd, a, rx, rz, L)) { a.avoidSide = sgn; d.x = rx * sp; d.z = rz * sp; return; }
  }
  d.x *= 0.15; d.z *= 0.15; a.avoidSide = -a.avoidSide;
}

function clearAhead(crowd, a, cx, cz, L) {
  return crowd.isFree(a.x + cx * L, a.z + cz * L, a.r * 0.9, a) && crowd.isFree(a.x + cx * L * 0.5, a.z + cz * L * 0.5, a.r * 0.9, a);
}
function stuckCheck(crowd, a, h) {
  const wish = Math.hypot(a.dx, a.dz), got = Math.hypot(a.vx, a.vz);
  if (wish > 0.3 && got < wish * 0.15) a.stuck += h; else a.stuck = Math.max(0, a.stuck - h * 2);
}

// ===================================================================================================== herds and packs
/**
 * A group that lives together: grazes spread out round a spot, moves on as one (cohesion + alignment: members keep
 * their place round the moving centre and match its pace), and runs TOGETHER from a threat (crowd.threats or
 * flee(x, z)), then calms down and drifts home. kind 'herd' (boar, deer, sheep) or 'pack' (wolves: tighter, roam more).
 * opts: { home: [x, z], radius (how far from home it roams), spread (m between grazers), pace (walk share of top speed),
 *         graze: [min, max] seconds standing, scare (m a threat must come within), roam (share of time on the move) }
 */
function makeHerd(crowd, members, o) {
  const rng = crowd.rng;
  const G = {
    kind: o.kind, members: [...members], home: o.home ? [o.home[0], o.home[1]] : null, radius: o.radius ?? 14, spread: o.spread ?? 2.2,
    pace: o.pace ?? 0.5, graze: o.graze ?? [5, 12], scare: o.scare ?? 9, roam: o.roam ?? 0.45,
    state: 'graze', timer: 2 + rng() * 4, ax: 0, az: 0, tx: 0, tz: 0, hx: 0, hz: 1, fx: 0, fz: 0, calm: 0, cx: 0, cz: 0, cvx: 0, cvz: 0,
    route: [], ri: 0, trail: [],   // waypoints the centre walks (moveTo / follow); where it has been (members cut off by a fence or a gate follow it)
  };
  let sx = 0, sz = 0; for (const m of G.members) { sx += m.x; sz += m.z; }
  G.ax = sx / Math.max(1, G.members.length); G.az = sz / Math.max(1, G.members.length);
  if (!G.home) G.home = [G.ax, G.az];
  G.members.forEach((m, i) => { m.mode = 'herd'; m.group = G; m.slotI = i; m.spotT = 0; m.gx = m.x; m.gz = m.z; });
  /** Run from (x, z) together. */
  G.flee = (x, z, range = G.scare * 2) => { G.state = 'flee'; G.fx = x; G.fz = z; G.fleeR = range; G.calm = 0; face(G.cx - x, G.cz - z); };
  G.moveTo = (x, z) => G.follow([[x, z]]);
  /** Walk the centre along waypoints ([[x, z], …] or [{ x, z }, …] — any A* result: through a gate, round a pond). */
  G.follow = pts => {
    G.route = pts.map(p => (Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z])); G.ri = 0; if (!G.route.length) return G;
    G.state = 'move'; G.tx = G.route[0][0]; G.tz = G.route[0][1]; face(G.tx - G.ax, G.tz - G.az); return G;
  };
  // places round the centre turn with the heading: set it at once when the group sets off, so nobody runs backwards
  const face = (dx, dz) => { const l = Math.hypot(dx, dz); if (l > 1e-6) { G.hx = dx / l; G.hz = dz / l; } };
  G.add = m => { G.members.push(m); m.mode = 'herd'; m.group = G; m.slotI = G.members.length - 1; m.gx = m.x; m.gz = m.z; };
  G.think = h => {
    const ms = G.members; if (!ms.length) return;
    let cx = 0, cz = 0, vx = 0, vz = 0, slow = Infinity;
    for (const m of ms) { cx += m.x; cz += m.z; vx += m.vx; vz += m.vz; slow = Math.min(slow, m.speed); }
    cx /= ms.length; cz /= ms.length; G.cx = cx; G.cz = cz; G.cvx = vx / ms.length; G.cvz = vz / ms.length;
    // a threat near the group: everyone runs, from the same thing, the same way
    // (scare 0: a herd that never runs — cattle, a bear)
    if (G.state !== 'flee' && G.scare > 0) for (const t of crowd.threats) if (Math.hypot(t.x - cx, t.z - cz) < (t.range ?? G.scare)) { G.flee(t.x, t.z, (t.range ?? G.scare) * 2.2); break; }
    G.timer -= h;
    if (G.state === 'graze') {
      G.ax += (cx - G.ax) * Math.min(1, h * 0.3); G.az += (cz - G.az) * Math.min(1, h * 0.3);   // the spot settles where they stand
      if (G.timer < 0) {
        if (rng() < G.roam) { for (let k = 0; k < 8; k++) { const a = rng() * TAU, r = (0.35 + rng() * 0.65) * G.radius, x = G.home[0] + Math.cos(a) * r, z = G.home[1] + Math.sin(a) * r; if (crowd.isFree(x, z, G.spread, G.members[0])) { G.moveTo(x, z); break; } } }
        if (G.state === 'graze') G.timer = G.graze[0] + rng() * (G.graze[1] - G.graze[0]);
      }
    } else {
      // the centre walks (or runs); it waits for stragglers so the group stays one group
      let dx, dz, sp;
      if (G.state === 'flee') {
        dx = G.ax - G.fx; dz = G.az - G.fz; const d = Math.hypot(dx, dz) || 1;
        // away from the threat, bent back toward home when far out
        const hx = G.home[0] - G.ax, hz = G.home[1] - G.az, hd = Math.hypot(hx, hz) || 1, homeK = clamp((hd - G.radius * 1.3) / G.radius, 0, 0.8);
        dx = dx / d * (1 - homeK) + hx / hd * homeK; dz = dz / d * (1 - homeK) + hz / hd * homeK;
        sp = slow * 1.05;
        if (d > G.fleeR) { G.calm += h; if (G.calm > 1.5) { G.state = 'graze'; G.timer = 2 + rng() * 3; } } else G.calm = 0;
      } else {
        dx = G.tx - G.ax; dz = G.tz - G.az; sp = slow * G.pace;
        if (Math.hypot(dx, dz) < 0.6 && G.ri < G.route.length - 1) { G.ri++; G.tx = G.route[G.ri][0]; G.tz = G.route[G.ri][1]; dx = G.tx - G.ax; dz = G.tz - G.az; }
        if (Math.hypot(dx, dz) < 0.6) { G.state = 'graze'; G.timer = G.graze[0] + rng() * (G.graze[1] - G.graze[0]); dx = dz = 0; }
      }
      const L = Math.hypot(dx, dz);
      if (L > 1e-6) {
        dx /= L; dz /= L;
        const lag = Math.hypot(cx - G.ax, cz - G.az), wait = clamp(1.6 - lag / (G.spread * 1.5), 0.15, 1);
        let nx = G.ax + dx * sp * wait * h, nz = G.az + dz * sp * wait * h;
        if (!crowd.isFree(nx, nz, 0.3, G.members[0])) {   // the centre slides round still things too
          for (const ang of [0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) { const c = Math.cos(ang), s = Math.sin(ang), rx = dx * c + dz * s, rz = -dx * s + dz * c; if (crowd.isFree(G.ax + rx * sp * h * 4, G.az + rz * sp * h * 4, 0.3, G.members[0])) { nx = G.ax + rx * sp * wait * h; nz = G.az + rz * sp * wait * h; break; } }
        }
        G.hx += (dx - G.hx) * Math.min(1, h * 2); G.hz += (dz - G.hz) * Math.min(1, h * 2);
        G.ax = nx; G.az = nz;
        // the trail: where the centre went (it slid round still things and found the gap) — anyone cut off follows it
        const T = G.trail, last = T[T.length - 1];
        if (!last || Math.hypot(nx - last[0], nz - last[1]) > 0.8) { T.push([nx, nz]); if (T.length > 64) T.shift(); }
      }
    }
  };
  // where member m wants to be: its own place round the centre (sunflower spiral — spread out grazing, closer moving)
  G.memberDesire = (m, out) => {
    const ms = G.members, i = m.slotI, n = ms.length;
    const tight = G.state === 'graze' ? 1 : G.state === 'flee' ? 0.8 : 0.85;   // closer on the move — but never closer than bodies fit
    const ang = i * 2.39996, rr = Math.max(G.spread * 0.62 * tight, m.r * 2.6) * Math.sqrt(i + 0.5);
    let ox = Math.cos(ang) * rr, oz = Math.sin(ang) * rr;
    if (G.state !== 'graze') {   // on the move: places turn with the heading (the herd faces where it goes)
      const hl = Math.hypot(G.hx, G.hz) || 1, fx = G.hx / hl, fz = G.hz / hl;
      const s = ox, f = oz; ox = fz * s + fx * f; oz = -fx * s + fz * f;
    }
    if (G.state === 'graze') {
      // grazers drift: now and then a few steps to a new bite near their place, otherwise they stand
      m.spotT -= 1 / crowd.C.hz;
      if (m.spotT <= 0) { m.spotT = 3 + crowd.rng() * 7; const a = crowd.rng() * TAU, r = crowd.rng() * G.spread * 0.6; m.gx = G.ax + ox + Math.cos(a) * r; m.gz = G.az + oz + Math.sin(a) * r; }
      const d = Math.hypot(m.gx - m.x, m.gz - m.z);
      if (d < 0.5) { out.x = 0; out.z = 0; return; }
      if (via(m, m.gx, m.gz)) { arriveInto(m, m.viaX, m.viaZ, m.speed * G.pace * 1.2, 0.5, out); return; }
      arriveInto(m, m.gx, m.gz, m.speed * 0.3, 1, out);
      return;
    }
    const tx = G.ax + ox, tz = G.az + oz;
    const run = G.state === 'flee';
    const top = m.speed * (run ? 1.2 : G.pace * 1.5);
    if (via(m, tx, tz)) { m.run = run; arriveInto(m, m.viaX, m.viaZ, top, 0.3, out); return; }
    // feed-forward: the centre's own pace and heading (alignment) plus an arrive to the place (cohesion)
    const hl = Math.hypot(G.hx, G.hz) || 1, pace = run ? m.speed : m.speed * G.pace;
    let vx = G.hx / hl * pace + (tx - m.x) * 1.4, vz = G.hz / hl * pace + (tz - m.z) * 1.4;
    if (run) { const ax = m.x - G.fx, az = m.z - G.fz, ad = Math.hypot(ax, az) || 1; vx += ax / ad * m.speed * 0.3; vz += az / ad * m.speed * 0.3; }
    const s = Math.hypot(vx, vz); if (s > top) { vx *= top / s; vz *= top / s; }
    m.run = run;
    out.x = vx; out.z = vz;
  };
  /**
   * A member whose place is behind a fence, a wall or a tree from where it stands (the gap the centre took is to one
   * side) walks the centre's trail instead: to the newest trail point it can walk to in a straight line, re-checked a
   * few times a second. True (and m.viaX / m.viaZ set) while it is on the trail.
   */
  function via(m, tx, tz) {
    if (!crowd.obstacles && !crowd.blocked) return false;
    if ((m.viaT = (m.viaT || 0) - 1) > 0) return !!m.via;
    m.viaT = 6 + (m.slotI % 3);   // spread the checks over steps
    const r = m.r * 0.9;
    m.via = false;
    if (crowd.canWalk(m.x, m.z, tx, tz, r)) return false;
    const T = G.trail;
    for (let k = T.length - 1; k >= 0; k--) {
      if (Math.hypot(T[k][0] - m.x, T[k][1] - m.z) < m.r) break;   // standing on it: the ones after it were not visible
      if (crowd.canWalk(m.x, m.z, T[k][0], T[k][1], r)) { m.via = true; m.viaX = T[k][0]; m.viaZ = T[k][1]; break; }
    }
    return m.via;
  }
  return G;
}
