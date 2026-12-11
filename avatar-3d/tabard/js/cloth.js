// Tabard cloth + the small physics core the hair layer shares (round 4, 2026-11-23).
//
//   Verlet           — points joined by sticks, pulled toward a rest shape, pushed out of the body. Fixed 1/120 s steps
//                      (frame-rate independent), at most 8 steps a frame (a slow frame never explodes), pinned points
//                      follow their holder smoothly between frames, and a holder that jumps (a teleport, a respawn)
//                      resets everything to the rest shape instead of whipping across the map.
//   bodyColliders()  — capsules fitted to THIS body's mesh per bone (two side by side where the body is wider than deep,
//                      e.g. the chest), so hair and cloth slide over the real torso, shoulders and legs.
//   createCloth()    — any prop with props.json `place.cloth` becomes cloth: a coarse grid of points over the prop's
//                      sheet, its top edge pinned to the holder (the bone socket), the prop's own vertices carried by
//                      the grid (bilinear + their offset from it, so the modelled bow and the torn hem stay).
//
// place.cloth options (all optional — see WORKFLOW.md §2d):
//   pin: 'top' | 'top-front' | 'top-back'   which edge is sewn on (top-front/top-back: the same top edge; the name says
//                                            which side of the body the piece hangs, for readers — colliders work
//                                            either way)
//   pinRows: 1            rows of grid points held by the holder (2 = a stiffer yoke)
//   cols: 7, rows: 9      grid size (points). Cost grows with cols×rows; 7×9 is plenty for a cape
//   down: [0,0,-1]        the sheet's top→bottom direction in the holder's frame (the prop file's -Z after the Y-up turn)
//   out: [0,1,0]          the side facing away from the body, in the holder's frame
//   stiffness: 0.002      pull back to the modelled shape per 1/120 s step at the free edge (0 = pure cloth;
//                         gravity moves a point ~0.7 mm a step, so 0.02 already holds it like a board)
//   topStiffness: 0.06    the same just under the pinned row (eases down to `stiffness`)
//   damping: 0.04         speed lost per step (higher = heavier, slower cloth)
//   gravity: 9.8          m/s², straight down in the world
//   colliders: [...]      bone groups it slides over (default: torso, pelvis, thighs, calves, upper arms)
//   margin: 0.025         how far (m) the cloth stays off a collider (the grid is coarse, so keep a margin)
//   oneSided: false       true = the sheet must stay on its `out` side of every collider: a point inside a limb or in
//                         its shadow behind it is pushed back out to the front (a flap in front of a running thigh)
//   substeps: 1           physics steps per 1/120 s (2 = 1/240 s: for fast limbs)
//   split: 0              (capes 2026-12-03) share of the height (0..1) below which the sheet is two tails: the grid's
//                         middle (cols must be even) is cut there, each tail's points use only their own side's columns
//                         (the split-tail riding cape)
// A node named 'rigid' in the prop (the mantle's fur collar, the hooded cloak's cowl and lowered hood) is not cloth: it
// stays on the holder. update(dt, extra) takes extra spheres { a: [x, y, z], r } for this frame (worn pauldrons, so a cape
// slides over them — tabard.js).
//
// CAPE CLOTH v2 (owner F4, 2026-12-03: "capes look stiff"; CPU only). Capes now move like cloth instead of a board:
//   detail: 'low' | 'high'  the grid: 'low' = the prop's cols × rows (crowds), 'high' ≈ 1.7× across, 1.75× down (≈ 12×16
//                         for a cape: the player's own character and the dressing room). tabard.js createTabard({ clothDetail })
//   v2 numbers            a much looser pull toward the modelled shape (stiffness / topStiffness), little damping, softer
//                         bend links (`bend`), so the hem folds and swings on turns and stops
//   drag: 3               AIR: each point is pushed by the air it moves through, along the sheet's own normal (a sheet
//                         edge-on to the air slips through it, face-on it catches): running, the cape trails and lifts
//   wind                  the air moves too: one shared wind for every cape (CLOTH_WIND; setClothWind({ strength, gust,
//                         angle }) or followWind(treeKitWind) — the Tree Kit / Biome Kit weather drives it; strength 1 ≈ a
//                         gale, the push grows with strength², the default very light air 0.1)
//   friction: 0.35        a point pushed out of a leg or the back loses that share of its speed, so the cloth gathers and
//                         bunches against a moving thigh instead of sliding off it like a board
//   v2: { … }             per-prop overrides used only by v2 (the mantles keep a firmer pull)
// CLOTH_STYLE.v = 1 brings back the old cloth everywhere (the dressing room's before / after switch).
//
// O19 (2026-12-08, WORKFLOW §2ai): extra colliders may carry
//   out: true      gear UNDER the cloth (a shoulder guard): a point inside goes out along the shape's normal, or — when
//                  that points toward the body (its `inner` line) — out along the body's own outward direction
//   lift: true     the same piece also lifts the cloth's rest shape over its REAL shell (rays: O19_CLOTH.exit), one row
//                  re-measured a frame (round robin), at most liftMax and never steeper than liftUp
//   with any lift, the neck is a ceiling: no free point climbs above the sewn-on edge within 15 cm of the neck
import * as THREE from 'three';

export const STEP = 1 / 120;
const MAX_STEPS = 8;

/** Which cloth: 2 = loose cape cloth with air and wind (2026-12-03), 1 = the old stiff sheet (before / after). */
export const CLOTH_STYLE = { v: 2 };
/**
 * One wind for every cape: dir (world x / z, unit), strength 0 calm … 1 gale … 1.5 storm (the Tree Kit's scale), gust 0
 * steady … 1 gusty. Air speed = strength² × METRES_PER_STRENGTH. Default: very light air (0.1).
 */
export const CLOTH_WIND = { dirX: 0.8, dirZ: -0.6, strength: 0.1, gust: 0.4, source: null, time: 0 };
// The air speed grows with the SQUARE of strength (owner 2026-12-03: "Breeze" held the cape out from the back like a board,
// ~30°): a breeze (0.12) is ~0.2 m/s of air — the hem sways and flutters, the cape stays on the back; windy (0.5) ~3.5 m/s
// lifts it; a gale (1) is the 14 m/s it always was. Capped at MAX_AIR so a storm never throws the sheet about.
const METRES_PER_STRENGTH = 14, MAX_AIR = 20;
/** Set the capes' wind: { strength, gust, angle (radians, 0 = toward +x) | dirX, dirZ } — Biome Kit sceneTargets(cond).wind fits. */
export function setClothWind(w = {}) {
  if (w.strength != null) CLOTH_WIND.strength = Math.max(0, Math.min(2, +w.strength));
  else if (w.wind != null) CLOTH_WIND.strength = Math.max(0, Math.min(2, +w.wind));
  if (w.gust != null) CLOTH_WIND.gust = Math.max(0, Math.min(1, +w.gust));
  if (w.angle != null) { CLOTH_WIND.dirX = Math.cos(w.angle); CLOTH_WIND.dirZ = Math.sin(w.angle); }
  if (w.dirX != null && w.dirZ != null) { const l = Math.hypot(w.dirX, w.dirZ) || 1; CLOTH_WIND.dirX = w.dirX / l; CLOTH_WIND.dirZ = w.dirZ / l; }
  return CLOTH_WIND;
}
/** Follow a Tree Kit wind object (its dirX / dirZ / strength / gust as drawn, read every frame); null = stop following. */
export function followWind(wind) { CLOTH_WIND.source = wind || null; return CLOTH_WIND; }
const _wind = new Float32Array(3);
/** The wind's air speed (m/s, world) right now: the set wind plus slow gusts (two long sines, never below a third). */
function windNow(now) {
  const W = CLOTH_WIND, s = W.source;
  const dx = s ? s.dirX : W.dirX, dz = s ? s.dirZ : W.dirZ, st = s ? s.strength : W.strength, g = s ? s.gust : W.gust;
  const puff = 1 + g * (0.55 * Math.sin(now * 0.9) + 0.35 * Math.sin(now * 2.3 + 1.7));
  const v = Math.min(MAX_AIR, Math.max(0, st * st * METRES_PER_STRENGTH * Math.max(0.33, puff)));
  _wind[0] = dx * v; _wind[1] = 0; _wind[2] = dz * v;
  return _wind;
}

/** Points + sticks. Positions are world space. `t1` = where each point's rest shape is this frame, `t0` last frame. */
export class Verlet {
  constructor(n) {
    this.n = n;
    this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3);          // now, previous step
    this.t0 = new Float32Array(n * 3); this.t1 = new Float32Array(n * 3);        // rest targets, last frame / now
    this.pin = new Uint8Array(n); this.pull = new Float32Array(n); this.rad = new Float32Array(n).fill(0.01);
    this.links = []; this.lens = null; this.stiff = null;
    this.damping = 0.04; this.gravity = -9.8; this.iters = 3; this.jump = 0.6; this.acc = 0; this.ready = false;
    // cape cloth v2 (all off for hair): drag = air push along the sheet normal (nrm: one normal per point, last frame's);
    // wind = the air's speed (m/s, world); friction = speed lost by a point pushed out of a collider
    this.drag = 0; this.nrm = null; this.wind = null; this.friction = 0;
  }
  link(a, b, stiff = 1) { this.links.push(a, b); (this._s ||= []).push(stiff); }
  /** Rest lengths come from the rest targets (called on reset, so a scaled character gets scaled sticks). */
  measure() {
    const L = this.links, t = this.t1; this.lens = new Float32Array(L.length / 2); this.stiff = Float32Array.from(this._s || []);
    for (let i = 0, k = 0; i < L.length; i += 2, k++) {
      const a = L[i] * 3, b = L[i + 1] * 3;
      this.lens[k] = Math.hypot(t[a] - t[b], t[a + 1] - t[b + 1], t[a + 2] - t[b + 2]);
    }
  }
  /** Everything back to the rest shape, then `settle` steps holding the targets still (so it starts hanging). */
  reset(colliders, settle = 0) {
    this.measure(); this.p.set(this.t1); this.q.set(this.t1); this.t0.set(this.t1); this.ready = true; this.acc = 0;
    for (let s = 0; s < settle; s++) this._sub(1, colliders);
  }
  /** Advance by dt seconds. Call after filling t1 (and t0 keeps last frame's t1). */
  step(dt, colliders) {
    if (!this.ready) { this.reset(colliders, 60); return; }
    let jump = 0;
    for (let i = 0; i < this.n; i++) if (this.pin[i]) {
      const k = i * 3; jump = Math.max(jump, Math.hypot(this.t1[k] - this.t0[k], this.t1[k + 1] - this.t0[k + 1], this.t1[k + 2] - this.t0[k + 2]));
    }
    if (jump > this.jump || !(dt >= 0)) { this.reset(colliders, 60); return; }      // teleported: start hanging again
    if (this.adapt) {   // capes v2: while the body spins (a whirl, a spin sweep) the pinned edge turns fast: twice the steps this frame
      let mx = 0, my = 0, mz = 0, np = 0, spin = 0;
      for (let i = 0; i < this.n; i++) if (this.pin[i]) { const k = i * 3; mx += this.t1[k] - this.t0[k]; my += this.t1[k + 1] - this.t0[k + 1]; mz += this.t1[k + 2] - this.t0[k + 2]; np++; }
      if (np) { mx /= np; my /= np; mz /= np; }
      for (let i = 0; i < this.n; i++) if (this.pin[i]) { const k = i * 3; spin = Math.max(spin, Math.hypot(this.t1[k] - this.t0[k] - mx, this.t1[k + 1] - this.t0[k + 1] - my, this.t1[k + 2] - this.t0[k + 2] - mz)); }
      const want = this.baseSub * (dt > 0 && spin / dt > 1.2 ? 2 : 1);
      if (want !== this.sub) {   // the step length changes: rescale each point's move per step so its speed is kept
        const k = this.sub / want, p = this.p, q = this.q;
        for (let i = 0; i < p.length; i++) q[i] = p[i] - (p[i] - q[i]) * k;
        this.sub = want;
      }
    }
    this.acc += Math.min(dt, 0.25);
    const h = STEP / (this.sub || 1);
    let steps = Math.floor(this.acc / h);
    if (steps > MAX_STEPS * (this.sub || 1)) { steps = MAX_STEPS * (this.sub || 1); this.acc = 0; } else this.acc -= steps * h;
    const t0 = this.t0, t1 = this.t1;
    if (steps === 0) { t0.set(t1); return; }
    // targets slide from last frame's to this frame's over the steps (a fast head turn drags the hair smoothly)
    const from = this._from ||= new Float32Array(this.n * 3); from.set(t0);
    for (let s = 1; s <= steps; s++) {
      const a = s / steps;
      for (let i = 0; i < t0.length; i++) t0[i] = from[i] + (t1[i] - from[i]) * a;
      this._sub(0, colliders, t0);
    }
    t0.set(t1);
  }
  _sub(still, colliders, tgt = this.t1) {
    const hs = STEP / (this.sub || 1), d = 1 - this.damping / (this.sub || 1), g = this.gravity * hs * hs;
    const { p, q, pin, n } = this, pull = this.pull;
    const N = this.drag > 0 ? this.nrm : null, ad = Math.min(0.9, this.drag * hs), W = this.wind;
    const wx = W ? W[0] * hs : 0, wy = W ? W[1] * hs : 0, wz = W ? W[2] * hs : 0;   // the air's move per step
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      if (pin[i]) { p[k] = q[k] = tgt[k]; p[k + 1] = q[k + 1] = tgt[k + 1]; p[k + 2] = q[k + 2] = tgt[k + 2]; continue; }
      let vx = (p[k] - q[k]) * d, vy = (p[k + 1] - q[k + 1]) * d, vz = (p[k + 2] - q[k + 2]) * d;
      if (N) {   // air: the part of the move through the air that is square to the sheet is pushed back (lift + trail)
        const nx = N[k], ny = N[k + 1], nz = N[k + 2], dn = ((vx - wx) * nx + (vy - wy) * ny + (vz - wz) * nz) * ad;
        vx -= dn * nx; vy -= dn * ny; vz -= dn * nz;
      }
      q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2];
      p[k] += vx; p[k + 1] += vy + g; p[k + 2] += vz;
      const pl = pull[i] / (this.sub || 1);
      p[k] += (tgt[k] - p[k]) * pl; p[k + 1] += (tgt[k + 1] - p[k + 1]) * pl; p[k + 2] += (tgt[k + 2] - p[k + 2]) * pl;
    }
    const L = this.links, lens = this.lens, st = this.stiff;
    for (let it = 0; it < this.iters; it++) {
      for (let j = 0, m = 0; j < L.length; j += 2, m++) {
        const a = L[j], b = L[j + 1], ka = a * 3, kb = b * 3;
        const dx = p[kb] - p[ka], dy = p[kb + 1] - p[ka + 1], dz = p[kb + 2] - p[ka + 2];
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const wa = pin[a] ? 0 : 1, wb = pin[b] ? 0 : 1; if (wa + wb === 0) continue;
        const f = (len - lens[m]) / len / (wa + wb) * st[m];
        p[ka] += dx * f * wa; p[ka + 1] += dy * f * wa; p[ka + 2] += dz * f * wa;
        p[kb] -= dx * f * wb; p[kb + 1] -= dy * f * wb; p[kb + 2] -= dz * f * wb;
      }
    }
    if (colliders) collide(this, colliders);   // once a step, after the sticks (every pass cost 6× for no visible gain)
  }
}

export const NECK_T = 0.45;
// O19: when a cape re-measures one row of its lift (rays: the cost). Within rayNear every 2nd frame; to rayFar everyone
// shares rayShare re-measures a frame (a crowd costs about what one person does; a game camera 6-8 m behind its hero still
// refreshes it); held beyond.
const RAY_BUDGET = { t: 0, n: 0 };
function rayTurn(dist, tick) {
  if (dist <= O19_CLOTH.rayNear) return (tick & 1) === 1;
  if (dist > O19_CLOTH.rayFar) return false;
  const now = performance.now(); if (now - RAY_BUDGET.t > 6) { RAY_BUDGET.t = now; RAY_BUDGET.n = 0; }
  if (RAY_BUDGET.n >= O19_CLOTH.rayShare) return false;
  RAY_BUDGET.n++; return true;
}
/** O19 knobs (tests / experiments; window.__o19Cloth before load): ceil = the neck ceiling; pinOnly = lift only the sewn-on rows
 *  (off: lifting the sewn rows alone left the rest of a mantle held to its old shape, and it flipped up behind the head);
 *  exit = js/worn-fit.js exitAlong */
export const O19_CLOTH = Object.assign({ ceil: true, exit: null, pinOnly: false, rayNear: 3, rayFar: 15, rayShare: 1 }, globalThis.__o19Cloth || {});   // exit: js/worn-fit.js exitAlong (set by tabard.js: cloth.js stays free of it)
const CEIL_R = 0.15;
/** Push every free point out of every sphere / capsule (world space, from colliders.world()). */
function collide(v, C) {
  const { p, q, pin, rad, n } = v, list = C.list, sd = v.side, fr = v.friction;   // sd: one-sided (a sheet that must stay on that side); fr: friction (v2)
  for (let i = 0; i < n; i++) {
    if (pin[i]) continue;
    const k = i * 3;
    for (let j = 0; j < list.length; j++) {
      const c = list[j]; let cx, cy, cz;
      if (c.slab) {   // S5: back gear seated OVER the cape straps it down: a point under the gear's footprint (seen from the
        // body, slice by slice, a little wider) that is not on the body's side of its underside by m — inside it or in its shadow behind it,
        // within reach — goes back to the body's side of it, along the body's forward (c.strap)
        const u = c.strap, d = c.d, dx = p[k] - c.a[0], dy = p[k + 1] - c.a[1], dz = p[k + 2] - c.a[2];
        const t = dx * d[0] + dy * d[1] + dz * d[2], w = c.wide; if (t < -w || t > c.L + w) continue;
        const B = c.bins, nb = B.length, b = B[t <= 0 ? 0 : t >= c.L ? nb - 1 : Math.floor(t / c.L * nb)], sc = c.sc;   // the gear's slice here (js/worn-fit.js fitSlab)
        const dn = dx * u[0] + dy * u[1] + dz * u[2], want = b.T * sc + c.m;
        if (c.solid) {   // a solid slab: a point inside it goes back out on the side it came from (its last step's side)
          const out = -(b.O * sc + c.m); if (dn >= want || dn <= out) continue;
          const pn = (q[k] - c.a[0]) * u[0] + (q[k + 1] - c.a[1]) * u[1] + (q[k + 2] - c.a[2]) * u[2];
          const sd0 = dx * c.side[0] + dy * c.side[1] + dz * c.side[2]; if (sd0 < b.lo * sc - c.wide || sd0 > b.hi * sc + c.wide) continue;
          const mv = (pn > (want + out) / 2 ? want : out) - dn; p[k] += u[0] * mv; p[k + 1] += u[1] * mv; p[k + 2] += u[2] * mv;
          if (fr) { const kk = 1 - fr; q[k] = p[k] - (p[k] - q[k]) * kk; q[k + 1] = p[k + 1] - (p[k + 1] - q[k + 1]) * kk; q[k + 2] = p[k + 2] - (p[k + 2] - q[k + 2]) * kk; }
          continue;
        }
        if (dn >= c.under || dn < -c.reach) continue;   // under: only past the gear's middle (squeezed between it and the back it stays: pulled down to its underside it went into the back)
        if (c.top) {   // between two planes square to the spine: below the neck (pulled in there the cape went into the hair) and
          // above the hips (there the legs swing back into the sheet: held, it went into them)
          const h = (p[k] - c.top[0]) * c.top[3] + (p[k + 1] - c.top[1]) * c.top[4] + (p[k + 2] - c.top[2]) * c.top[5];
          if (h > 0 || h < -c.top[6]) continue;
        }
        const sd = dx * c.side[0] + dy * c.side[1] + dz * c.side[2]; if (sd < b.lo * sc - w || sd > b.hi * sc + w) continue;
        const mv = Math.min(want - dn, c.step || 1); p[k] += u[0] * mv;   // step: at most this far a step (a sheet far out behind is reeled in, never thrown through the body) p[k + 1] += u[1] * mv; p[k + 2] += u[2] * mv;
        if (fr) { const kk = 1 - fr; q[k] = p[k] - (p[k] - q[k]) * kk; q[k + 1] = p[k + 1] - (p[k + 1] - q[k + 1]) * kk; q[k + 2] = p[k + 2] - (p[k + 2] - q[k + 2]) * kk; }
        continue;
      }
      if (v.noNeck && v.noNeck[i] && ((!c.src && !c.o18) || c.src?.bone === 'neck_01')) continue;   // O15: a beard strand hangs from the chin, by the neck
      if (c.b) {   // capsule: nearest point on the segment
        const ax = c.a[0], ay = c.a[1], az = c.a[2], bx = c.b[0] - ax, by = c.b[1] - ay, bz = c.b[2] - az;
        const L2 = bx * bx + by * by + bz * bz || 1e-9;
        // O15: for a beard strand the chest capsule ends short of the neck (its round end bulged up round the chin)
        const tm = v.noNeck && v.noNeck[i] && c.src?.bone === 'spine_03' ? NECK_T : 1;
        let t = ((p[k] - ax) * bx + (p[k + 1] - ay) * by + (p[k + 2] - az) * bz) / L2; t = t < 0 ? 0 : t > tm ? tm : t;
        cx = ax + bx * t; cy = ay + by * t; cz = az + bz * t;
      } else { cx = c.a[0]; cy = c.a[1]; cz = c.a[2]; }
      const dx = p[k] - cx, dy = p[k + 1] - cy, dz = p[k + 2] - cz, r = c.r + (c.m != null ? c.m : c.tight ? Math.min(rad[i], 0.012) : rad[i]);   // O18: a worn piece's shape is tight already (the coarse cape's 4.5 cm margin pushed it into the body); O19: its own margin
      if (c.out) {   // O19: worn gear UNDER the cloth (guards, a quiver, a weapon on the back): out over it, never toward the body
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < r * r) { outward(c, p, k, cx, cy, cz, dx, dy, dz, d2, r); if (fr) { const kk = 1 - fr; q[k] = p[k] - (p[k] - q[k]) * kk; q[k + 1] = p[k + 1] - (p[k + 1] - q[k + 1]) * kk; q[k + 2] = p[k + 2] - (p[k + 2] - q[k + 2]) * kk; } }
        continue;
      }
      if (sd) {
        // one-sided: everything inside the limb OR in its shadow behind it (seen from the sheet's side) goes back out
        // to the front, along the side direction. A fast thigh can then never carry a point through to its back.
        const dn = dx * sd[0] + dy * sd[1] + dz * sd[2], lat2 = dx * dx + dy * dy + dz * dz - dn * dn;
        if (lat2 < r * r) { const h = Math.sqrt(r * r - lat2); if (dn < h) { const m = h - dn; p[k] += sd[0] * m; p[k + 1] += sd[1] * m; p[k + 2] += sd[2] * m; } }
        continue;
      }
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r * r) {
        const d = Math.sqrt(d2) || 1e-6, f = r / d;
        if (c.under) {   // O18: one-sided (a quiver / a weapon on the back): always out on the body's side, never wrapped over it
          let nx = dx / d, ny = dy / d, nz = dz / d; const u = c.under, s = nx * u[0] + ny * u[1] + nz * u[2];
          if (s < 0) { nx -= 2 * s * u[0]; ny -= 2 * s * u[1]; nz -= 2 * s * u[2]; }
          p[k] = cx + nx * r; p[k + 1] = cy + ny * r; p[k + 2] = cz + nz * r;
        } else { p[k] = cx + dx * f; p[k + 1] = cy + dy * f; p[k + 2] = cz + dz * f; }
        if (fr) { const kk = 1 - fr; q[k] = p[k] - (p[k] - q[k]) * kk; q[k + 1] = p[k + 1] - (p[k + 1] - q[k + 1]) * kk; q[k + 2] = p[k + 2] - (p[k + 2] - q[k + 2]) * kk; }   // bunches on the leg
      }
    }
    if (v.ceil && !pin[i]) {   // O19: round the neck the sewn-on top is a ceiling: nothing climbs above it into the hood / helmet
      const C0 = v.ceil, ex = p[k] - C0[0], ey = p[k + 1] - C0[1], ez = p[k + 2] - C0[2], h = ex * C0[3] + ey * C0[4] + ez * C0[5];
      if (h > 0 && ex * ex + ey * ey + ez * ez - h * h < C0[6]) { p[k] -= C0[3] * h; p[k + 1] -= C0[4] * h; p[k + 2] -= C0[5] * h; }
    }
  }
}

// O19 (cape cloth, 2026-12-07): a worn piece under the cloth pushes a point out of its shape along the shape's own normal,
// except that the push may never carry the point toward the body: the part of the normal pointing to the shape's `inner`
// line (the spine for back gear, the shoulder line for a guard) is turned round. A point that slipped in between the gear
// and the back goes back out over the gear, never deeper into the back (O18's one-sided try pressed it into the back).
const _ol = [0, 0, 0];
function nearOn(line, x, y, z, out) {
  let bd = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const A = line[i], B = line[i + 1], ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2];
    const t = Math.max(0, Math.min(1, ((x - A[0]) * ex + (y - A[1]) * ey + (z - A[2]) * ez) / (ex * ex + ey * ey + ez * ez || 1)));
    const qx = A[0] + ex * t, qy = A[1] + ey * t, qz = A[2] + ez * t, d = (x - qx) ** 2 + (y - qy) ** 2 + (z - qz) ** 2;
    if (d < bd) { bd = d; out[0] = qx; out[1] = qy; out[2] = qz; }
  }
  return out;
}
function outward(c, p, k, cx, cy, cz, dx, dy, dz, d2, r, radial = false) {
  const d = Math.sqrt(d2) || 1e-6; let nx = dx / d, ny = dy / d, nz = dz / d;
  if (c.inner) {
    nearOn(c.inner, p[k], p[k + 1], p[k + 2], _ol);
    let ux = p[k] - _ol[0], uy = p[k + 1] - _ol[1], uz = p[k + 2] - _ol[2]; const ul = Math.hypot(ux, uy, uz);
    if (ul > 1e-6) {
      ux /= ul; uy /= ul; uz /= ul;
      // the shortest way out leads toward the body (or a rest shape is being lifted): out along the body's own outward
      // direction instead, to where that line leaves the shape (the far root of |p + u t - c| = r)
      if (radial || nx * ux + ny * uy + nz * uz < 0) {
        const b = dx * ux + dy * uy + dz * uz, t = -b + Math.sqrt(Math.max(0, b * b - (d2 - r * r)));
        p[k] += ux * t; p[k + 1] += uy * t; p[k + 2] += uz * t; return;
      }
    }
  }
  p[k] = cx + nx * r; p[k + 1] = cy + ny * r; p[k + 2] = cz + nz * r;
}
/** O19: the lift of the cloth's rest shape over the gear under it, as an ENVELOPE in the holder's frame. Each grid point
 *  moves out along the body's own outward direction (from the piece's `inner` line — the shoulder line for a guard,
 *  blended with the spine's when `liftInner` is given) past the piece's REAL last surface (its triangles: js/worn-fit.js
 *  exitAlong) + its lift margin `lm`. A guard rides the arm, so one pose is not enough (planned once in a run pose only
 *  the forward shoulder was cleared): rows are re-measured one per frame, round robin (each row a few frames old at
 *  most). Keeping each point's LARGEST lift instead (an envelope over the swing) left a mantle flipped up behind the head
 *  in the idle after an attack (the arms raised the guards): not done.
 *  rawRow(): row r's raw lifts (holder frame) into Raw; spread(): Raw -> L with each lift spread to its neighbours
 *  (0.6 of their mean where that is more), so the edge and the yoke rise over the gear in one smooth slope. */
const FADE = 0.99;
function rawRow(r, t, owners, C, Raw, holder, exit, keep, up) {
  const P = [0, 0, 0], e = holder.matrixWorld.elements, sc = 1 / (holder.matrixWorld.getMaxScaleOnAxis() ** 2 || 1);
  let any = 0;
  for (let c0 = 0; c0 < C; c0++) {
    const i = r * C + c0, k = i * 3; P[0] = t[k]; P[1] = t[k + 1]; P[2] = t[k + 2];
    for (const c of owners) {
      const il = c.liftLine || c.inner; if (!il || !c.owner || !c.owner.parent) continue;
      nearOn(il, P[0], P[1], P[2], _ol);
      let ux = P[0] - _ol[0], uy = P[1] - _ol[1], uz = P[2] - _ol[2]; let ul = Math.hypot(ux, uy, uz); if (ul < 1e-6) continue;
      ux /= ul; uy /= ul; uz /= ul;
      if (c.liftInner && c.liftInner !== il) {
        nearOn(c.liftInner, P[0], P[1], P[2], _ol);
        const vx = P[0] - _ol[0], vy = P[1] - _ol[1], vz = P[2] - _ol[2], vl = Math.hypot(vx, vy, vz);
        if (vl > 1e-6) { const w = c.liftMix ?? 0.5; ux = ux * (1 - w) + vx / vl * w; uy = uy * (1 - w) + vy / vl * w; uz = uz * (1 - w) + vz / vl * w; ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul; }
      }
      if (c.liftUp != null && up) {   // never steeper than liftUp: out more than up (a mantle's corners stood up like horns)
        const s0 = ux * up[0] + uy * up[1] + uz * up[2];
        if (s0 > c.liftUp) { const hx = ux - up[0] * s0, hy = uy - up[1] * s0, hz = uz - up[2] * s0, hl = Math.hypot(hx, hy, hz); if (hl > 1e-6) { const cs = Math.sqrt(1 - c.liftUp * c.liftUp); ux = hx / hl * cs + up[0] * c.liftUp; uy = hy / hl * cs + up[1] * c.liftUp; uz = hz / hl * cs + up[2] * c.liftUp; } }
      }
      const m = c.lm ?? 0.03, d = exit(c.owner, P[0] - ux * m, P[1] - uy * m, P[2] - uz * m, ux, uy, uz, 0.3);
      if (d > 0) { const dd = Math.min(d, c.liftMax ?? 1); P[0] += ux * dd; P[1] += uy * dd; P[2] += uz * dd; any = 1; }   // liftMax: a tall guard never inflates the cloth into wings / horns
    }
    const x = P[0] - t[k], y = P[1] - t[k + 1], z = P[2] - t[k + 2];
    const lx = (e[0] * x + e[1] * y + e[2] * z) * sc, ly = (e[4] * x + e[5] * y + e[6] * z) * sc, lz = (e[8] * x + e[9] * y + e[10] * z) * sc;
    if (keep && Raw[k] * Raw[k] + Raw[k + 1] * Raw[k + 1] + Raw[k + 2] * Raw[k + 2] > (lx * lx + ly * ly + lz * lz) / (FADE * FADE)) { Raw[k] *= FADE; Raw[k + 1] *= FADE; Raw[k + 2] *= FADE; }
    else { Raw[k] = lx; Raw[k + 1] = ly; Raw[k + 2] = lz; }
  }
  return any;
}
function spread(Raw, L, C, R, N) {
  L.set(Raw);
  for (let it = 0; it < 3; it++) {
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const i = r * C + c, k = i * 3; let sx = 0, sy = 0, sz = 0, n = 0;
      if (r > 0) { const q = k - C * 3; sx += L[q]; sy += L[q + 1]; sz += L[q + 2]; n++; }
      if (r + 1 < R) { const q = k + C * 3; sx += L[q]; sy += L[q + 1]; sz += L[q + 2]; n++; }
      if (c > 0) { const q = k - 3; sx += L[q]; sy += L[q + 1]; sz += L[q + 2]; n++; }
      if (c + 1 < C) { const q = k + 3; sx += L[q]; sy += L[q + 1]; sz += L[q + 2]; n++; }
      sx *= 0.6 / n; sy *= 0.6 / n; sz *= 0.6 / n;
      if (sx * sx + sy * sy + sz * sz > L[k] * L[k] + L[k + 1] * L[k + 1] + L[k + 2] * L[k + 2]) { N[k] = sx; N[k + 1] = sy; N[k + 2] = sz; } else { N[k] = L[k]; N[k + 1] = L[k + 1]; N[k + 2] = L[k + 2]; }
    }
    L.set(N);
  }
  let big = 0; for (let k = 0; k < L.length; k += 3) big = Math.max(big, L[k] * L[k] + L[k + 1] * L[k + 1] + L[k + 2] * L[k + 2]);
  return Math.sqrt(big);
}
/** add the planned lift (holder frame) to this frame's targets */
function addLift(t, L, holder) {
  const e = holder.matrixWorld.elements;
  for (let k = 0; k < L.length; k += 3) {
    const x = L[k], y = L[k + 1], z = L[k + 2]; if (!x && !y && !z) continue;
    t[k] += e[0] * x + e[4] * y + e[8] * z; t[k + 1] += e[1] * x + e[5] * y + e[9] * z; t[k + 2] += e[2] * x + e[6] * y + e[10] * z;
  }
}

// ------------------------------------------------------------------------------------------------ body colliders
// Bone groups (a capsule from a bone to its child, fitted to the vertices that bone mostly moves).
export const COLLIDER_GROUPS = {
  torso: [['spine_01', 'spine_02'], ['spine_02', 'spine_03'], ['spine_03', 'neck_01']],
  pelvis: [['pelvis', 'spine_01']],
  thighs: [['thigh_l', 'calf_l'], ['thigh_r', 'calf_r']],
  calves: [['calf_l', 'foot_l'], ['calf_r', 'foot_r']],
  arms: [['upperarm_l', 'lowerarm_l'], ['upperarm_r', 'lowerarm_r']],
  shoulders: [['clavicle_l', 'upperarm_l'], ['clavicle_r', 'upperarm_r']],
  neck: [['neck_01', 'Head']],
};
const fitCache = new Map();
const _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/** Capsules fitted to the body's bind pose, each in its bone's own frame (so they follow the bone). Cached per body. */
export function fitCapsules(bodyMesh, pairs) {
  const key = bodyMesh.geometry.uuid + '|' + pairs.map(p => p.join('>')).join(',');
  if (fitCache.has(key)) return fitCache.get(key);
  const sk = bodyMesh.skeleton, names = sk.bones.map(b => b.name);
  const geo = bodyMesh.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const bindOf = i => new THREE.Matrix4().copy(sk.boneInverses[i]).invert();     // bone frame -> bind (mesh) space
  const out = [];
  for (const [na, nb] of pairs) {
    const ia = names.indexOf(na), ib = names.indexOf(nb); if (ia < 0 || ib < 0) continue;
    const A = new THREE.Vector3().setFromMatrixPosition(bindOf(ia)), B = new THREE.Vector3().setFromMatrixPosition(bindOf(ib));
    const ax = B.clone().sub(A), len = ax.length(); ax.normalize();
    // the body's side (X) and front (Z) directions, made square to the bone
    const side = new THREE.Vector3(1, 0, 0).addScaledVector(ax, -ax.x).normalize();
    const front = new THREE.Vector3().crossVectors(ax, side).normalize();
    if (front.z < 0) front.negate();
    const xs = [], zs = [];
    for (let i = 0; i < pos.count; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === ia) w += sw.getComponent(i, k);
      if (w < 0.5) continue;
      _a.fromBufferAttribute(pos, i).applyMatrix4(bodyMesh.bindMatrix).sub(A);
      const t = _a.dot(ax) / len; if (t < 0.05 || t > 0.95) continue;
      xs.push(_a.dot(side)); zs.push(_a.dot(front));
    }
    if (xs.length < 6) continue;
    const pct = (arr, f) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * f))]; };
    const zc = (pct(zs, 0.85) + pct(zs, 0.15)) / 2, xc = (pct(xs, 0.85) + pct(xs, 0.15)) / 2;
    const halfW = (pct(xs, 0.9) - pct(xs, 0.1)) / 2, halfD = (pct(zs, 0.9) - pct(zs, 0.1)) / 2;
    const inv = sk.boneInverses[ia];
    const add = (dx, r) => {
      const o = side.clone().multiplyScalar(xc + dx).addScaledVector(front, zc);
      out.push({ bone: na, a: A.clone().add(o).applyMatrix4(inv), b: B.clone().add(o).applyMatrix4(inv), r });
    };
    if (halfW > halfD * 1.35) { add(-(halfW - halfD), halfD); add(halfW - halfD, halfD); }   // wide: two side by side
    else add(0, (halfW + halfD) / 2);
  }
  fitCache.set(key, out);
  return out;
}

/** World-space colliders for a character: { list, update() } — update() after the skeleton is posed this frame. */
export function bodyColliders(bodyMesh, bones, groups = ['torso', 'pelvis', 'thighs', 'calves', 'arms'], extra = []) {
  const pairs = groups.flatMap(g => COLLIDER_GROUPS[g] || []);
  const caps = fitCapsules(bodyMesh, pairs);
  const list = caps.map(c => ({ a: [0, 0, 0], b: [0, 0, 0], r: c.r, src: c })).concat(extra);
  const ws = new THREE.Vector3();
  return {
    list,
    update() {
      for (const c of list) {
        if (!c.src) { c.update?.(c); continue; }
        const bone = bones[c.src.bone]; if (!bone) continue;
        _a.copy(c.src.a).applyMatrix4(bone.matrixWorld); _b.copy(c.src.b).applyMatrix4(bone.matrixWorld);
        c.a[0] = _a.x; c.a[1] = _a.y; c.a[2] = _a.z; c.b[0] = _b.x; c.b[1] = _b.y; c.b[2] = _b.z;
        bone.matrixWorld.decompose(_c, _q, ws); c.r = c.src.r * ws.x;
      }
    },
  };
}
const _q = new THREE.Quaternion();

// ------------------------------------------------------------------------------------------------ cloth props
// v2 numbers (owner F4): the prop's own pull scaled down (about an eighth at the hem and under the collar, falling off within
// the first rows), little damping (the old 0.04 a step stopped all swing in a fifth of a second), soft bend links, air drag, leg friction.
// yoke (owner F14, 2026-12-03: "capes stick out from the back like a board, ~30°" — standing still, in calm air too): the pull
// toward the modelled shape now acts only in the top `yoke` share of the sheet (the collar keeps its line) and is gone
// below it, so the rest of the cape hangs from it under gravity and drapes on the back and legs. The capes are modelled
// leaning out (their hem ~55 cm behind the collar), and the old falling-off pull (pullCurve) still held the middle rows
// there: the idle cape stood ~30° off the back.
const V2 = { damping: 0.01, bend: 0.12, drag: 6, friction: 0.35, pullCurve: 0.35, yoke: 0.2 }, V2_PULL = 0.12, V2_TOP = 0.15;
let phaseN = 0;
/**
 * Make a prop's sheet move as cloth. holder = the socket group on the bone (its frame: x side, -z down, +y away from
 * the body for the capes). Returns { update(dt), reset(), dispose(), points } — tabard.js calls update after posing.
 */
export function createCloth({ holder, bodyMesh, bones, opts = {}, detail = 'low' }) {
  const v2 = CLOTH_STYLE.v >= 2;
  const { v2: o2 = null, ...own } = opts;
  const o = { pin: 'top', pinRows: 1, cols: 7, rows: 9, down: [0, 0, -1], out: [0, 1, 0], stiffness: 0.002, topStiffness: 0.06,
    damping: 0.04, gravity: 9.8, colliders: ['torso', 'pelvis', 'thighs', 'calves', 'arms'], margin: 0.025, oneSided: false, substeps: 1,
    bend: 0.3, drag: 0, friction: 0, wind: false, iters: 3, ...own };
  if (v2) Object.assign(o, { stiffness: o.stiffness * V2_PULL, topStiffness: o.topStiffness * V2_TOP, damping: V2.damping, pullCurve: V2.pullCurve, yoke: V2.yoke, bend: V2.bend, drag: V2.drag,
    friction: V2.friction, wind: true }, o2 || {});
  if (v2 && detail === 'high') {   // the player's own cape: a denser grid (split tails need an even number of columns)
    o.cols = o.hiCols || Math.round(o.cols * 1.7); if (o.split && o.cols % 2) o.cols++;
    o.rows = o.hiRows || Math.round(o.rows * 1.75); o.iters = Math.max(o.iters, 4); o.substeps = Math.max(o.substeps, 2);   // 1/240 s: a spin attack never carries the fine sheet through the body
  } else if (v2) o.margin = Math.max(o.margin, 0.045);   // the coarse grid: a wider margin, so the loose sheet between points stays out of a spinning body
  const phase = (phaseN++ % 7) * 1.37;   // each cape meets the gusts a little apart
  const meshes = []; holder.traverse(m => { if (m.isMesh && m.name !== 'rigid' && m.parent?.name !== 'rigid') meshes.push(m); });
  holder.updateWorldMatrix(true, true);
  const hInv = holder.matrixWorld.clone().invert();
  const down = new THREE.Vector3(...o.down).normalize(), out = new THREE.Vector3(...o.out).normalize();
  const side = new THREE.Vector3().crossVectors(out, down).normalize();
  // every vertex of the sheet in holder space -> (s: across, h: down from the top, d: off the sheet's middle surface)
  const verts = [];
  for (const m of meshes) {
    const src = m.userData.clothSrc || m.geometry; m.userData.clothSrc = src;   // the modelled sheet (a rebuild at another detail starts from it)
    m.geometry = src.clone();                           // our own copy: we move its points
    m.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage); m.geometry.attributes.normal?.setUsage(THREE.DynamicDrawUsage);
    const rel = hInv.clone().multiply(m.matrixWorld), pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      _a.fromBufferAttribute(pos, i).applyMatrix4(rel);
      const nAttr = m.geometry.attributes.normal;
      const flip = nAttr ? _b.fromBufferAttribute(nAttr, i).transformDirection(rel).dot(out) < 0 : false;
      verts.push({ m, i, s: _a.dot(side), h: _a.dot(down), d: _a.dot(out), flip });
    }
  }
  let s0 = Infinity, s1 = -Infinity, h0 = Infinity, h1 = -Infinity;
  for (const v of verts) { s0 = Math.min(s0, v.s); s1 = Math.max(s1, v.s); h0 = Math.min(h0, v.h); h1 = Math.max(h1, v.h); }
  const C = o.cols, R = o.rows, ds = (s1 - s0) / (C - 1) || 1, dh = (h1 - h0) / (R - 1) || 1;
  // the sheet's middle surface depth at each grid point (average of nearby vertices: keeps the modelled bow)
  const depth = new Float32Array(C * R);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const gs = s0 + c * ds, gh = h0 + r * dh; let sw = 0, sd = 0;
    for (const v of verts) { const w = 1 / (0.0004 + (v.s - gs) ** 2 + (v.h - gh) ** 2); sw += w; sd += v.d * w; }
    depth[r * C + c] = sd / sw;
  }
  const rest = [];   // grid rest points, holder space
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++)
    rest.push(new THREE.Vector3().addScaledVector(side, s0 + c * ds).addScaledVector(down, h0 + r * dh).addScaledVector(out, depth[r * C + c]));
  // each vertex: its grid cell + where in it + its offset off the bilinear middle surface
  // split tails: rows from rCut down have no links across the middle; a tail's point uses only its own side's columns
  const half = C >> 1, split = o.split > 0 && C % 2 === 0 && C >= 4, hCut = h0 + (o.split || 0) * (h1 - h0);
  const rCut = split ? Math.ceil((hCut - h0) / dh - 1e-6) : R, sMid = (s0 + s1) / 2;
  for (const v of verts) {
    const fc = Math.min(C - 1.0001, Math.max(0, (v.s - s0) / ds)), fr = Math.min(R - 1.0001, Math.max(0, (v.h - h0) / dh));
    v.c = Math.floor(fc); v.r = Math.floor(fr); v.u = fc - v.c; v.w = fr - v.r;
    if (split && v.h > hCut) { v.c = v.s < sMid ? Math.min(v.c, half - 2) : Math.max(v.c, half); v.u = fc - v.c; }
    const k = v.r * C + v.c, dd = depth[k] * (1 - v.u) * (1 - v.w) + depth[k + 1] * v.u * (1 - v.w) + depth[k + C] * (1 - v.u) * v.w + depth[k + C + 1] * v.u * v.w;
    v.off = v.d - dd;
  }
  const yokeFloor = own.stiffness != null ? o.stiffness : 0;   // v2 yoke: a prop that sets its own stiffness (the short mantles) keeps that much pull everywhere
  const V = new Verlet(C * R);
  V.damping = o.damping; V.gravity = -o.gravity; V.sub = Math.max(1, o.substeps | 0); V.iters = o.iters;
  V.drag = o.drag; V.friction = o.friction; V.wind = o.wind ? new Float32Array(3) : null; V.baseSub = V.sub; V.adapt = v2;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c;
    if (r < o.pinRows) V.pin[i] = 1;
    const f = (r - o.pinRows + 1) / Math.max(1, R - o.pinRows);
    const ff = Math.min(1, Math.max(0, f));
    V.pull[i] = o.yoke ? (r < o.pinRows ? o.topStiffness : Math.max(yokeFloor, o.topStiffness * Math.max(0, 1 - ff / o.yoke) ** 2))   // v2: only the yoke keeps its shape
      : o.topStiffness + (o.stiffness - o.topStiffness) * ff ** (o.pullCurve ?? 0.7);
    V.rad[i] = o.margin;
    const gap = c === half - 1 && split;     // the cell between the two tails' columns
    if (c + 1 < C && !(gap && r >= rCut)) V.link(i, i + 1, 1);
    if (r + 1 < R) V.link(i, i + C, 1);
    if (c + 1 < C && r + 1 < R && !(gap && r + 1 >= rCut)) { V.link(i, i + C + 1, 0.5); V.link(i + 1, i + C, 0.5); }
    if (r + 2 < R) V.link(i, i + 2 * C, o.bend);        // bend: keeps it from folding like paper (v2: softer, so it folds)
  }
  const cols = bodyColliders(bodyMesh, bones, o.colliders);
  const tgt = () => { for (let i = 0; i < rest.length; i++) { _a.copy(rest[i]).applyMatrix4(holder.matrixWorld); V.t1[i * 3] = _a.x; V.t1[i * 3 + 1] = _a.y; V.t1[i * 3 + 2] = _a.z; } };
  const P = (i, t) => t.set(V.p[i * 3], V.p[i * 3 + 1], V.p[i * 3 + 2]);
  const nrm = new Float32Array(C * R * 3); V.nrm = nrm;   // v2 air push reads last frame's normals
  const _n = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3(), _p = new THREE.Vector3(), _o = new THREE.Vector3();
  const invs = new Map();
  function write() {
    // a normal per grid point (across × down), pointing the way `out` points on the holder
    _o.copy(out).transformDirection(holder.matrixWorld);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const i = r * C + c;
      P(r * C + Math.min(C - 1, c + 1), _e1).sub(P(r * C + Math.max(0, c - 1), _p));
      P(Math.min(R - 1, r + 1) * C + c, _e2).sub(P(Math.max(0, r - 1) * C + c, _p));
      _n.crossVectors(_e2, _e1).normalize(); if (_n.dot(_o) < 0) _n.negate();
      nrm[i * 3] = _n.x; nrm[i * 3 + 1] = _n.y; nrm[i * 3 + 2] = _n.z;
    }
    for (const m of meshes) { if (!invs.has(m)) invs.set(m, new THREE.Matrix4()); invs.get(m).copy(m.matrixWorld).invert(); }
    for (const v of verts) {
      const k = v.r * C + v.c, ks = [k, k + 1, k + C, k + C + 1], ws = [(1 - v.u) * (1 - v.w), v.u * (1 - v.w), (1 - v.u) * v.w, v.u * v.w];
      let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0;
      for (let j = 0; j < 4; j++) { const q = ks[j] * 3, w = ws[j]; x += V.p[q] * w; y += V.p[q + 1] * w; z += V.p[q + 2] * w; nx += nrm[q] * w; ny += nrm[q + 1] * w; nz += nrm[q + 2] * w; }
      const inv = invs.get(v.m);
      _p.set(x + nx * v.off, y + ny * v.off, z + nz * v.off).applyMatrix4(inv);
      v.m.geometry.attributes.position.setXYZ(v.i, _p.x, _p.y, _p.z);
      // the grid's own normal (no per-frame normal rebuild); the back face keeps the file's sign
      _n.set(nx, ny, nz).transformDirection(inv); if (v.flip) _n.negate();
      v.m.geometry.attributes.normal?.setXYZ(v.i, _n.x, _n.y, _n.z);
    }
    for (const m of meshes) { m.geometry.attributes.position.needsUpdate = true; if (m.geometry.attributes.normal) m.geometry.attributes.normal.needsUpdate = true; }
  }
  const all = { list: [] };
  // O19: worn gear under the cloth (extra colliders with `lift`) lifts the rest targets; with any, the neck is a ceiling
  const liftL = new Float32Array(C * R * 3), lifters = [], ceil = new Float32Array(7);
  let lastC = null;   // S5: the colliders of the last update (hang())
  const liftPrev = []; let liftSig = '', lifted = 0, liftRR = 0, liftOwners = [], liftTick = phaseN;
  const upA = [0, 0, 0], upW = () => { _o.copy(down).transformDirection(holder.matrixWorld).negate(); upA[0] = _o.x; upA[1] = _o.y; upA[2] = _o.z; return upA; };   // the holder's up, world
  const liftRaw = new Float32Array(C * R * 3), liftN = new Float32Array(C * R * 3), liftRows = O19_CLOTH.pinOnly ? o.pinRows : Math.min(R, Math.ceil(R * 0.45) + o.pinRows);   // the rows a guard can reach (pinOnly: only the sewn-on rows)
  return {
    points: V, colliders: cols, split: split ? { rCut, half } : null,
    get lifted() { return lifted; },
    update(dt, extra, dist = 0) {   // dist: the camera distance (m), for O19's rays
      tgt(); cols.update();
      if (o.oneSided) { _o.copy(out).transformDirection(holder.matrixWorld); V.side = [_o.x, _o.y, _o.z]; }
      lifters.length = 0; if (extra) for (const c of extra) if (c.lift) lifters.push(c);
      let same = lifters.length === liftPrev.length; if (same) for (let i = 0; i < lifters.length; i++) if (lifters[i].key !== liftPrev[i]) { same = false; break; }
      const sig = same ? liftSig : lifters.map(c => c.key || '').join(',');   // a new string only when the gear changed
      if (!same) { liftPrev.length = 0; for (const c of lifters) liftPrev.push(c.key); }
      const ex = O19_CLOTH.exit;
      if (sig !== liftSig) {   // the gear under it changed: measure every row now and hang over the new shape (sticks re-measured)
        liftSig = sig; V.ready = false; liftRaw.fill(0); lifted = 0; liftOwners = [...new Map(lifters.map(c => [c.owner, c])).values()];
        if (lifters.length && ex) { for (let r = 0; r < liftRows; r++) rawRow(r, V.t1, liftOwners, C, liftRaw, holder, ex, false, upW()); lifted = spread(liftRaw, liftL, C, R, liftN); }
        else liftL.fill(0);
      } else if (lifters.length && ex && rayTurn(dist, ++liftTick)) {   // one row a turn (round robin); see rayTurn
        liftRR = (liftRR + 1) % liftRows; rawRow(liftRR, V.t1, liftOwners, C, liftRaw, holder, ex, false, upW()); lifted = spread(liftRaw, liftL, C, R, liftN);
      }
      if (lifted) addLift(V.t1, liftL, holder);
      if (lifters.length && bones.neck_01) {   // the ceiling: the highest sewn-on point, square to the holder's up, within NECK_R of the neck
        _o.copy(down).transformDirection(holder.matrixWorld).negate();
        let top = -Infinity; for (let c = 0; c < C; c++) { const k = c * 3, h = V.t1[k] * _o.x + V.t1[k + 1] * _o.y + V.t1[k + 2] * _o.z; if (h > top) top = h; }
        bones.neck_01.getWorldPosition(_p); const h0 = _p.x * _o.x + _p.y * _o.y + _p.z * _o.z;
        _p.addScaledVector(_o, top - h0 + 0.01);
        ceil[0] = _p.x; ceil[1] = _p.y; ceil[2] = _p.z; ceil[3] = _o.x; ceil[4] = _o.y; ceil[5] = _o.z; ceil[6] = CEIL_R * CEIL_R;
        V.ceil = O19_CLOTH.ceil && !globalThis.__o19NoCeil ? ceil : null;
      } else V.ceil = null;
      let C_ = cols;
      if (extra?.length) { all.list.length = 0; for (const c of extra) if (c.slab) all.list.push(c); for (const c of cols.list) all.list.push(c); for (const c of extra) if (!c.slab) all.list.push(c); C_ = all; }   // S5: straps first, so the body's own colliders have the last word
      if (V.wind) { CLOTH_WIND.time = performance.now() / 1000; V.wind.set(windNow(CLOTH_WIND.time + phase)); }
      lastC = C_; V.step(dt, C_); write();
    },
    reset() { V.ready = false; },
    /** S5: the sheet as it HANGS in this pose (rest targets held still, 240 heavily damped steps against the last frame's
     *  colliders, without the straps, still air), world positions [x, y, z]…; the running cloth is left exactly as it was. Call
     *  after update(); rest = true: in the rest pose the caller has just set (the seat does not depend on the moment it was
     *  taken). Once per outfit (tabard.js seats back gear over it). */
    hang(rest = false) {
      if (!lastC && !rest) return null;
      const keep = [V.p.slice(), V.q.slice(), V.t0.slice()], st = { ready: V.ready, acc: V.acc, sub: V.sub, lens: V.lens, damping: V.damping, drag: V.drag, wind: V.wind };
      // rest: the skeleton was just put in its rest pose by the caller — the targets and the body's colliders are taken
      // here and now (the gear's guard shapes were placed in the frame's pose: left out; their lift stays, in the holder's frame)
      if (rest) { tgt(); cols.update(); if (lifted) addLift(V.t1, liftL, holder); }
      const list = rest ? cols.list : lastC.list.filter(c => !c.slab);
      // still air and heavy damping: the modelled sheet leans out (its hem ~55 cm behind the collar) and must fall to hang
      V.drag = 0; V.wind = null; V.damping = 0.15; V.sub = 1;
      V.reset({ list }, 240); const outP = V.p.slice();
      V.p.set(keep[0]); V.q.set(keep[1]); V.t0.set(keep[2]); Object.assign(V, st);
      return outP;
    },
    dispose() { for (const m of meshes) { m.geometry.dispose(); if (m.userData.clothSrc) m.geometry = m.userData.clothSrc; } },
    detail, grid: [C, R], style: v2 ? 2 : 1,
  };
}
