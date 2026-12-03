// Fauna Kit — the flocking system's brain (pure: no three.js, so node tests and a server can run it). Semi-realistic
// boids for flying flocks of one bird kind:
//   swarm  starlings, sparrows, bats: each bird watches its 7 nearest (a starling's real rule), so turns run through the
//          flock in waves; the flock splits round two drifting centres and joins up again; panic draws it tighter
//   v      geese, ducks, herons: a V behind a leader, each bird in the wake slot of the one ahead (at ~35° to the line of
//          flight), wing beats rippling back along each arm; every half minute the leader drops back to the end of the
//          shorter arm and the next bird leads (a "honk" hook fires then, and now and then)
//   soar   hawks, eagles, gulls: circle in rising air (thermals) on still wings, climb to the top, glide out to the next
//   loose  crows, parrots, owls: a loose straggling group, flap-and-glide, wide spacing
//   chase  a predator (a hawk) that stoops at the nearest bird of a prey flock, misses, climbs away and comes again
// Every preset: ground / terrain avoided through heightAt(x, z) (with a look ahead), spheres and boxes avoided, a
// threat (a predator, the camera, a point) fled, landing exactly on perch points (trees, roofs) and taking off, staying
// inside an area or following a path, speed and turn-rate limits, a little wander. Same seed + same steps → same flight.
//
//   const sim = createFlockingSim({ kind, count, fly, preset, bounds, path, heightAt, perches, obstacles, wind, seed, quality })
//   sim.step(dt, cameraPos?)   sim.scatter([x, y, z])   sim.land()   sim.takeOff()   sim.setThreats([...])   sim.debug()
// Every bird: { p, v, mode, yaw, pitch, bank, phase, amp, fold, peck, look, seedR, scale } (what draw.js reads).
import { makeRng, clamp, lerp } from './rng.js';
import { SpatialHash } from '../../shared/crowd.js';   // the Crowd Kit's neighbour grid (no allocation per step)

// speeds are shares of the kind's own flying speed (birds.js fly.speed); distances in metres; band = height above ground
export const PRESETS = {
  swarm: { label: 'Swarm', speed: [0.95, 1.45], neighbours: 7, view: 7, sepR: 0.9, sep: 7, align: 2.4, cohere: 1.4, turn: 5.5, wander: 0.25, band: [7, 30], flight: 'flap' },
  v: { label: 'V formation', speed: [0.9, 1.35], angle: 0.6, spacing: 1.05, turn: 0.4, band: [16, 40], rotate: [22, 34], honk: 0.05, flight: 'steady' },
  soar: { label: 'Soaring', speed: [0.8, 1.15], thermals: 2, radius: [11, 20], climb: 1.3, sink: 0.9, turn: 1.4, band: [10, 60], flight: 'glide' },
  loose: { label: 'Loose group', speed: [0.85, 1.2], neighbours: 5, view: 14, sepR: 2.6, sep: 4, align: 0.8, cohere: 0.45, turn: 2.6, wander: 0.9, band: [6, 24], flight: 'flapglide' },
  chase: { label: 'Hunting', speed: [1.1, 1.9], turn: 1.9, band: [8, 45], flight: 'glide' },
};
/** The preset each kind flies in when none is given. */
export const PRESET_OF = { songbird: 'swarm', bat: 'swarm', crow: 'loose', parrot: 'loose', owl: 'loose', hen: 'loose', chick: 'loose', duckling: 'loose', duck: 'v', goose: 'v', heron: 'v', gull: 'soar', hawk: 'soar', spirit_bird: 'soar' };
const QUALITY = { high: { hz: 30, nb: 1 }, medium: { hz: 30, nb: 0.85 }, low: { hz: 20, nb: 0.6 } };
const G = 9.81;

const wrapA = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const len3 = v => Math.hypot(v[0], v[1], v[2]);
const posOf = t => (typeof t === 'function' ? t() : Array.isArray(t) ? t : t?.p ? t.p : t?.position ? [t.position.x, t.position.y, t.position.z] : null);

/**
 * opts: kind, count, fly (birds.js BIRDS[kind].fly: speed, flap, amp, bound), preset ('swarm' | 'v' | 'soar' | 'loose' |
 *   'chase' | 'auto'), bounds ({ x, z, r } or { min: [x, z], max: [x, z] }), path ([[x, y, z], …]: y = height above
 *   ground; the flock follows it round), heightAt(x, z), perches ([{ x, y, z }]: a bird lands exactly there),
 *   obstacles ([{ x, y, z, r }] spheres, [{ min: [x,y,z], max: [x,y,z] }] boxes), wind ({ x, z } m/s), seed, quality,
 *   band ([low, high] m above the ground), fleeCamera (m; 0 = never), threats ([bird | {p} | Vector3-like | () => [x,y,z]]),
 *   prey (chase only: another sim, or anything with .birds), cycle (true = land and take off by itself now and then when
 *   there are perches), onHonk(event) (V: a honk — the leader changing, or now and then)
 */
export function createFlockingSim(opts = {}) {
  const { kind = 'songbird', count = 30, seed = 1, heightAt = () => 0, wind = null, quality = 'medium' } = opts;
  const fly = { speed: 8, flap: 6, amp: 0.8, ...(opts.fly || {}) };
  let presetName = !opts.preset || opts.preset === 'auto' ? PRESET_OF[kind] || 'swarm' : opts.preset;
  let P = { ...PRESETS[presetName] };
  const Qv = QUALITY[quality] || QUALITY.medium;
  const rng = makeRng(seed);
  const bounds = normBounds(opts.bounds || { x: 0, z: 0, r: 60 });
  const perches = (opts.perches || []).map(p => ({ x: p.x, y: p.y, z: p.z }));
  const obstacles = opts.obstacles || [];
  const path = opts.path || null;
  let threats = opts.threats || [];
  const band = () => opts.band || P.band;
  const cycle = opts.cycle ?? perches.length > 0;
  const birds = [];
  const speedOf = () => [fly.speed * P.speed[0], fly.speed * P.speed[1]];
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * bounds.r * 0.45;
    const x = bounds.x + Math.cos(a) * r, z = bounds.z + Math.sin(a) * r;
    const h = lerp(band()[0], band()[1], 0.35 + rng() * 0.3);
    const head = rng() * 0.6;
    const sp = fly.speed;
    birds.push({
      i, p: [x, heightAt(x, z) + h, z], v: [Math.cos(head) * sp, 0, Math.sin(head) * sp], mode: 'fly', yaw: 0, pitch: 0, bank: 0,
      phase: rng() * 6.28, amp: fly.amp, fold: 0, peck: 0, look: 0, gait: 0, glow: 1, tail: 0, seedR: rng(), scale: 0.94 + rng() * 0.12,
      flapping: true, flapT: rng() * 3, sub: i % 2, panic: 0, wanderA: rng() * 6.28, perch: -1, timer: 0, therm: i % 2, yawRate: 0,
    });
  }
  // shared state: drifting centres (swarm splits), thermals, V arms, the goal along the path, the land / take-off cycle
  let clock = 0, acc = 0, goalI = 0;
  const anchors = [0, 1].map(k => ({ a: rng() * 6.28 + k * Math.PI, p: [bounds.x, 0, bounds.z] }));
  let splitPhase = 0;
  const thermals = [];
  const nTherm = path ? path.length : Math.max(1, P.thermals || 2);
  for (let k = 0; k < nTherm; k++) {
    const at = path ? path[k] : (() => { const a = rng() * 6.28, r = bounds.r * (0.2 + rng() * 0.45); return [bounds.x + Math.cos(a) * r, 0, bounds.z + Math.sin(a) * r]; })();
    thermals.push({ x: at[0], z: at[2], r: lerp((PRESETS.soar.radius)[0], PRESETS.soar.radius[1], rng()), top: band()[1] * (0.7 + rng() * 0.3), dir: rng() < 0.5 ? 1 : -1 });
  }
  let arms = makeArms();
  if (presetName === 'v') formUp();
  /** Put a V flock straight into its slots (at the start, or when switched to the V). */
  function formUp() {
    const lead = birds[arms.lead], hv = Math.hypot(lead.v[0], lead.v[2]) || 1, fx = lead.v[0] / hv, fz = lead.v[2] / hv;
    const sp = (opts.wingSpan || 1.6) * PRESETS.v.spacing, th = PRESETS.v.angle;
    for (const [side, arm] of [[1, arms.L], [-1, arms.R]]) arm.forEach((i, k) => {
      const b = birds[i], r = k + 1;
      b.p = [lead.p[0] - fx * sp * Math.cos(th) * r - fz * side * sp * Math.sin(th) * r, lead.p[1] - 0.12 * r, lead.p[2] - fz * sp * Math.cos(th) * r + fx * side * sp * Math.sin(th) * r];
      b.v = [...lead.v];
    });
  }
  let nextRotate = lerp(PRESETS.v.rotate[0], PRESETS.v.rotate[1], rng()), leaderChanges = 0;
  let cycleT = lerp(25, 45, rng()), cycleState = 'fly';
  const events = [];
  const grid = new SpatialHash(8), fliers = [];
  let cand = new Int32Array(64);

  function makeArms() {
    const ids = birds.map(b => b.i);
    return { lead: ids[0], L: ids.filter((_, k) => k > 0 && k % 2 === 1), R: ids.filter((_, k) => k > 0 && k % 2 === 0) };
  }
  function slotOf(i) {
    if (i === arms.lead) return { rank: 0, side: 0 };
    let k = arms.L.indexOf(i); if (k >= 0) return { rank: k + 1, side: 1, pred: k ? arms.L[k - 1] : arms.lead };
    k = arms.R.indexOf(i); if (k >= 0) return { rank: k + 1, side: -1, pred: k ? arms.R[k - 1] : arms.lead };
    return { rank: 0, side: 0 };
  }
  function rotateLeader() {
    const old = arms.lead;
    const from = arms.L.length >= arms.R.length ? arms.L : arms.R;
    if (!from.length) return;
    arms.lead = from.shift();
    (arms.L.length <= arms.R.length ? arms.L : arms.R).push(old);
    leaderChanges++;
    honk(arms.lead, 'lead');
  }
  function honk(i, why) { const e = { i, why, p: [...birds[i].p], t: clock }; events.push(e); opts.onHonk?.(e); }

  // ---- neighbours: a grid on the ground plane, cell = how far a bird looks
  function buildGrid() {
    fliers.length = 0;
    for (const b of birds) if (b.mode === 'fly' || b.mode === 'takeoff') fliers.push(b);
    const c = P.view || 8;
    if (grid.cell !== c) { grid.cell = c; grid.inv = 1 / c; }
    grid.build(fliers);
    if (cand.length < fliers.length) cand = new Int32Array(fliers.length);   // room for the whole flock (only when it grows)
  }
  const near = [], nearD = [];
  function nearest(b, k) {
    const c = P.view || 8, R2 = c * c;
    near.length = 0; nearD.length = 0;
    // everyone within the view on the ground plane (the grid), then the 3D distance, keeping the k nearest
    const n = grid.near(b.p[0], b.p[2], c, cand, -1, true);   // the 3 x 3 cells round it, measured live below
    for (let q = 0; q < n; q++) {
      const o = fliers[cand[q]];
      if (o === b) continue;
      const dx = o.p[0] - b.p[0], dy = o.p[1] - b.p[1], dz = o.p[2] - b.p[2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > R2) continue;
      if (near.length < k) { near.push(o); nearD.push(d2); }
      else { let w = 0; for (let j = 1; j < k; j++) if (nearD[j] > nearD[w]) w = j; if (d2 < nearD[w]) { near[w] = o; nearD[w] = d2; } }
    }
    return near;
  }

  // ---- the area: inside a circle or a box (soft push in from 80 %, a hard wall at the edge)
  function boundsPush(b, out) {
    const dx = b.p[0] - bounds.x, dz = b.p[2] - bounds.z;
    if (bounds.box) {
      const ox = Math.max(0, Math.abs(dx) - bounds.hx * 0.8), oz = Math.max(0, Math.abs(dz) - bounds.hz * 0.8);
      out[0] -= Math.sign(dx) * ox * 3; out[2] -= Math.sign(dz) * oz * 3;
    } else {
      const d = Math.hypot(dx, dz), o = d - bounds.r * 0.8;
      if (o > 0) { out[0] -= dx / d * o * 3; out[2] -= dz / d * o * 3; }
    }
  }
  function boundsClamp(b) {
    const dx = b.p[0] - bounds.x, dz = b.p[2] - bounds.z;
    if (bounds.box) {
      if (Math.abs(dx) > bounds.hx) { b.p[0] = bounds.x + Math.sign(dx) * bounds.hx; b.v[0] = -Math.abs(b.v[0]) * Math.sign(dx); }
      if (Math.abs(dz) > bounds.hz) { b.p[2] = bounds.z + Math.sign(dz) * bounds.hz; b.v[2] = -Math.abs(b.v[2]) * Math.sign(dz); }
    } else {
      const d = Math.hypot(dx, dz);
      if (d > bounds.r) {
        b.p[0] = bounds.x + dx / d * bounds.r; b.p[2] = bounds.z + dz / d * bounds.r;
        const vn = (b.v[0] * dx + b.v[2] * dz) / d; if (vn > 0) { b.v[0] -= 2 * vn * dx / d; b.v[2] -= 2 * vn * dz / d; }
      }
    }
  }
  // ---- terrain: keep the height band, look ahead one second so hills are climbed before they are hit
  function heightPush(b, out) {
    const g0 = heightAt(b.p[0], b.p[2]), g1 = heightAt(b.p[0] + b.v[0], b.p[2] + b.v[2]), g2 = heightAt(b.p[0] + b.v[0] * 2, b.p[2] + b.v[2] * 2);
    const ground = Math.max(g0, g1, g2 - 2), [lo, hi] = band();
    const h = b.p[1] - ground;
    if (h < lo) out[1] += (lo - h) * 2.2 + (h < lo * 0.4 ? 8 : 0);
    else if (b.p[1] - g0 > hi) out[1] -= (b.p[1] - g0 - hi) * 1.4;
  }
  // ---- spheres and boxes: steer round anything within a few metres ahead, never end up inside
  function obstaclePush(b, out) {
    for (const o of obstacles) {
      const q = closestOn(o, b.p), dx = b.p[0] - q[0], dy = b.p[1] - q[1], dz = b.p[2] - q[2], d = Math.hypot(dx, dy, dz);
      const margin = 4;
      if (d < margin) {
        const k = (margin - d) / margin, s = 22 * k * k / Math.max(d, 0.2);
        out[0] += dx * s; out[1] += dy * s * 0.6 + 4 * k; out[2] += dz * s;
      }
    }
  }
  function obstacleClamp(b) {
    for (const o of obstacles) {
      if (o.r != null) { const dx = b.p[0] - o.x, dy = b.p[1] - o.y, dz = b.p[2] - o.z, d = Math.hypot(dx, dy, dz); if (d < o.r) { const k = o.r / Math.max(d, 1e-6); b.p = [o.x + dx * k, o.y + dy * k, o.z + dz * k]; } }
      else if (inBox(o, b.p)) { const top = o.max[1] + 0.2; b.p[1] = top; if (b.v[1] < 0) b.v[1] = 0; }
    }
  }
  // ---- threats (a predator, the camera, a point): flee, and panic (faster, tighter)
  function threatPush(b, out, cam) {
    const list = cam && (opts.fleeCamera ?? 0) > 0 ? [...threats, { p: cam, r: opts.fleeCamera }] : threats;
    for (const t of list) {
      const tp = posOf(t); if (!tp) continue;
      const r = t.r || opts.fleeRadius || 14;
      const dx = b.p[0] - tp[0], dy = b.p[1] - tp[1], dz = b.p[2] - tp[2], d = Math.hypot(dx, dy, dz);
      if (d < r) { const k = (r - d) / r * 26 / Math.max(d, 0.5); out[0] += dx * k; out[1] += dy * k * 0.5 + 2; out[2] += dz * k; b.panic = Math.max(b.panic, (r - d) / r); }
    }
  }

  // ---- goals: the swarm's two drifting centres, the path's next point, the V leader's loop
  function goalPoint() {
    if (path) { const g = path[goalI % path.length]; return [g[0], heightAt(g[0], g[2]) + (g[1] ?? lerp(band()[0], band()[1], 0.5)), g[2]]; }
    return null;
  }
  function updateGoals(h) {
    splitPhase += h;
    for (const [k, an] of anchors.entries()) {
      // the two centres: together most of the time; every ~25 s they drift apart for a few seconds, then join again
      const apart = Math.max(0, Math.sin(splitPhase * 0.25 + 0.6)) ** 3;
      an.a += h * 0.09;
      const A = anchors[0].a;                     // one shared wandering middle; the two centres only part during a split
      const base = path ? goalPoint() : [bounds.x + Math.cos(A * 0.7) * bounds.r * 0.35, 0, bounds.z + Math.sin(A) * bounds.r * 0.35];
      const off = (k ? 1 : -1) * apart * Math.min(12, bounds.r * 0.15);
      an.p = [base[0] + Math.cos(an.a * 1.3) * off, 0, base[2] + Math.sin(an.a * 1.3) * off];
    }
    if (path) {
      const g = goalPoint(); let cx = 0, cz = 0, n = 0;
      for (const b of birds) if (b.mode === 'fly') { cx += b.p[0]; cz += b.p[2]; n++; }
      if (n && Math.hypot(cx / n - g[0], cz / n - g[2]) < 14) goalI++;
    }
  }

  // ---- steering for one flying bird → wanted acceleration
  const accv = [0, 0, 0];
  function steerFly(b, cam) {
    accv[0] = accv[1] = accv[2] = 0;
    const [smin, smax] = speedOf();
    const name = presetName;
    if (name === 'swarm' || name === 'loose') {
      const nb = nearest(b, Math.max(3, Math.round((P.neighbours || 7) * Qv.nb)));
      let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0;
      const sepR = P.sepR * (1 + b.panic * 0.3);
      for (const o of nb) {
        const dx = o.p[0] - b.p[0], dy = o.p[1] - b.p[1], dz = o.p[2] - b.p[2], d = Math.hypot(dx, dy, dz) || 1e-3;
        ax += o.v[0]; ay += o.v[1]; az += o.v[2]; cx += dx; cy += dy; cz += dz;
        if (d < sepR * 2.2) { const k = (sepR * 2.2 - d) / (sepR * 2.2) / d; sx -= dx * k; sy -= dy * k; sz -= dz * k; }
      }
      const n = nb.length;
      if (n) {
        const coh = P.cohere * (1 + b.panic * 1.5);
        accv[0] += (ax / n - b.v[0]) * P.align + cx / n * coh + sx * P.sep * 3;
        accv[1] += (ay / n - b.v[1]) * P.align * 0.6 + cy / n * coh * 0.7 + sy * P.sep * 3;
        accv[2] += (az / n - b.v[2]) * P.align + cz / n * coh + sz * P.sep * 3;
      }
      // pulled gently toward its sub-flock's drifting centre (splits and rejoins), or along the path
      const an = anchors[b.sub].p, dx = an[0] - b.p[0], dz = an[2] - b.p[2], d = Math.hypot(dx, dz) || 1;
      const pull = name === 'swarm' ? 0.32 : 0.2;
      accv[0] += dx / d * Math.min(d, 40) * pull; accv[2] += dz / d * Math.min(d, 40) * pull;
      const anY = heightAt(an[0], an[2]) + lerp(band()[0], band()[1], 0.45); accv[1] += clamp(anY - b.p[1], -10, 10) * pull * 0.4;
      // and toward the middle of its own sub-flock (stragglers come back; the two halves can still split)
      const m = subMid[b.sub]; if (m.n > 3) { const mx = m.x / m.n - b.p[0], my = m.y / m.n - b.p[1], mz = m.z / m.n - b.p[2], md = Math.hypot(mx, my, mz); if (md > 6) { const k = (md - 6) * (name === 'swarm' ? 0.12 : 0.05) / md; accv[0] += mx * k; accv[1] += my * k * 0.5; accv[2] += mz * k; } }
      // wander: each bird's own slow drift
      b.wanderA += (Math.sin(clock * 0.7 + b.seedR * 30) * 1.6) * 0.033;
      accv[0] += Math.cos(b.wanderA) * P.wander * 2; accv[2] += Math.sin(b.wanderA) * P.wander * 2;
      accv[1] += Math.sin(clock * 0.5 + b.seedR * 11) * P.wander;
    } else if (name === 'v') {
      const s = slotOf(b.i), lead = birds[arms.lead];
      if (s.rank === 0) {
        // the leader: along the path, or a wide loop round the area that swaps direction now and then
        const g = goalPoint();
        let tx, tz, ty;
        if (g) { tx = g[0]; ty = g[1]; tz = g[2]; }
        else {
          // long straight legs between far points of the area (geese fly straight; a V that circles all the time bends)
          b.wayT = (b.wayT || 0) - 1 / Qv.hz;
          const near = Math.max(bounds.r * 0.12, 0.8 * fly.speed / P.turn);
          if (!b.way || b.wayT < 0 || Math.hypot(b.way[0] - b.p[0], b.way[2] - b.p[2]) < near) {
            b.wayT = 25;
            // the next point: ahead, a gentle turn off the present heading; back toward the middle when that would leave
            const yaw = Math.atan2(b.v[0], b.v[2]), L = Math.max(bounds.r * 0.55, near * 2);
            let a = yaw + (rng() - 0.5) * 1.6, w = [b.p[0] + Math.sin(a) * L, 0, b.p[2] + Math.cos(a) * L];
            if (Math.hypot(w[0] - bounds.x, w[2] - bounds.z) > bounds.r * 0.75) { a = yaw + clamp(wrapA(Math.atan2(bounds.x - b.p[0], bounds.z - b.p[2]) - yaw), -1.3, 1.3); w = [b.p[0] + Math.sin(a) * L, 0, b.p[2] + Math.cos(a) * L]; }
            b.way = w;
          }
          tx = b.way[0]; tz = b.way[2]; ty = heightAt(tx, tz) + lerp(band()[0], band()[1], 0.5);
        }
        const dx = tx - b.p[0], dy = ty - b.p[1], dz = tz - b.p[2], d = Math.hypot(dx, dz) || 1;
        const sp = lerp(smin, smax, 0.4);
        accv[0] += (dx / d * sp - b.v[0]) * 1.2; accv[2] += (dz / d * sp - b.v[2]) * 1.2; accv[1] += clamp(dy, -3, 3) * 0.8 - b.v[1] * 0.8;
      } else {
        // a follower: in the wake slot behind and to one side of the bird ahead of it in its arm
        const fx = Math.sin(formYaw), fz = Math.cos(formYaw);   // the V's own heading: the leader's, smoothed
        const sp = (opts.wingSpan || 1.6) * P.spacing * (0.97 + b.seedR * 0.06);
        const th = P.angle;
        // the wake slot of the bird ahead, laid out from the leader along the V's heading (so the V turns as one piece)
        const rk = s.rank, tx = lead.p[0] - fx * sp * Math.cos(th) * rk + -fz * s.side * sp * Math.sin(th) * rk;
        const tz = lead.p[2] - fz * sp * Math.cos(th) * rk + fx * s.side * sp * Math.sin(th) * rk;
        const ty = lead.p[1] - 0.12 * rk + Math.sin(clock * 0.8 + b.i) * 0.08;
        const dx = tx - b.p[0], dy = ty - b.p[1], dz = tz - b.p[2];
        // arrive: match the leader's velocity plus close the gap
        accv[0] += (lead.v[0] + dx * 1.6 - b.v[0]) * 2.2; accv[1] += (lead.v[1] + dy * 1.6 - b.v[1]) * 2.2; accv[2] += (lead.v[2] + dz * 1.6 - b.v[2]) * 2.2;
        b.slotAt = [tx, ty, tz];
      }
    } else if (name === 'soar') {
      // ride a thermal round and up; at its top glide off to the next one, sinking
      const T = thermals[b.therm % thermals.length];
      const dx = b.p[0] - T.x, dz = b.p[2] - T.z, d = Math.hypot(dx, dz) || 1;
      if (b.mode === 'fly' && b.gliding) {
        const tx = T.x - b.p[0], tz = T.z - b.p[2], dd = Math.hypot(tx, tz) || 1, sp = lerp(smin, smax, 0.7);
        accv[0] += (tx / dd * sp - b.v[0]) * 0.9; accv[2] += (tz / dd * sp - b.v[2]) * 0.9; accv[1] += (-P.sink - b.v[1]) * 1.2;
        if (dd < T.r) b.gliding = false;
      } else {
        const sp = lerp(smin, smax, 0.35), dir = T.dir * (b.seedR < 0.2 ? -1 : 1);
        // tangent round the centre plus a pull onto the circle
        const tx = -dz / d * dir, tz = dx / d * dir, pull = (T.r * (0.8 + b.seedR * 0.4) - d) * 0.6;
        accv[0] += (tx * sp + dx / d * pull - b.v[0]) * 1.4; accv[2] += (tz * sp + dz / d * pull - b.v[2]) * 1.4;
        accv[1] += (P.climb * (0.8 + b.seedR * 0.4) - b.v[1]) * 1.2;
        if (b.p[1] - heightAt(b.p[0], b.p[2]) > T.top) { b.gliding = true; b.therm = (b.therm + 1 + Math.floor(b.seedR * 2)) % thermals.length; }
      }
      // keep a little apart
      const nb = nearest(b, 4);
      for (const o of nb) { const ex = b.p[0] - o.p[0], ey = b.p[1] - o.p[1], ez = b.p[2] - o.p[2], e = Math.hypot(ex, ey, ez) || 1; if (e < 4) { accv[0] += ex / e * (4 - e) * 2; accv[1] += ey / e * (4 - e); accv[2] += ez / e * (4 - e) * 2; } }
    } else if (name === 'chase') {
      // the predator: stoop at the nearest prey bird; after a pass (or 6 s) pull up and climb away, then come again
      const prey = opts.prey?.birds || [];
      let tgt = null, td = Infinity;
      for (const o of prey) { if (o.mode !== 'fly' && o.mode !== 'takeoff') continue; const d = Math.hypot(o.p[0] - b.p[0], o.p[1] - b.p[1], o.p[2] - b.p[2]); if (d < td) { td = d; tgt = o; } }
      b.timer -= 1 / Qv.hz;
      if (b.hunt !== 'climb' && (td < 2.2 || b.timer < 0)) { b.hunt = 'climb'; b.timer = 4 + b.seedR * 3; }
      else if (b.hunt === 'climb' && b.timer < 0) { b.hunt = 'stoop'; b.timer = 7; }
      if (tgt && b.hunt !== 'climb') {
        const lead = 0.5, tx = tgt.p[0] + tgt.v[0] * lead - b.p[0], ty = tgt.p[1] + tgt.v[1] * lead - b.p[1], tz = tgt.p[2] + tgt.v[2] * lead - b.p[2], d = Math.hypot(tx, ty, tz) || 1;
        accv[0] += (tx / d * smax - b.v[0]) * 1.6; accv[1] += (ty / d * smax - b.v[1]) * 1.6; accv[2] += (tz / d * smax - b.v[2]) * 1.6;
      } else {
        const a = clock * 0.3 + b.seedR * 6, R = bounds.r * 0.4, tx = bounds.x + Math.cos(a) * R - b.p[0], tz = bounds.z + Math.sin(a) * R - b.p[2], d = Math.hypot(tx, tz) || 1;
        accv[0] += (tx / d * smin - b.v[0]) * 0.8; accv[2] += (tz / d * smin - b.v[2]) * 0.8; accv[1] += (3 - b.v[1]) * 0.8;
      }
    }
    if (name !== 'v' || slotOf(b.i).rank === 0) boundsPush(b, accv);
    heightPush(b, accv); obstaclePush(b, accv);
    if (name !== 'chase') threatPush(b, accv, cam);
  }

  // ---- landing: each bird its own perch (or a spot on the ground when there are more birds than perches)
  function assignPerches() {
    const taken = new Set();
    const order = [...birds].sort((a, b) => a.seedR - b.seedR);
    for (const b of order) {
      let best = -1, bd = Infinity;
      for (let k = 0; k < perches.length; k++) { if (taken.has(k)) continue; const p = perches[k], d = Math.hypot(p.x - b.p[0], p.z - b.p[2]); if (d < bd) { bd = d; best = k; } }
      if (best >= 0) { taken.add(best); b.target = { ...perches[best], perch: best }; }
      else {
        const a = rng() * 6.28, r = Math.sqrt(rng()) * bounds.r * 0.4, x = bounds.x + Math.cos(a) * r, z = bounds.z + Math.sin(a) * r;
        b.target = { x, y: heightAt(x, z), z, perch: -1 };
      }
    }
  }
  function land() {
    assignPerches();
    for (const b of birds) if (b.mode === 'fly' || b.mode === 'takeoff') { b.mode = 'land'; b.timer = 0; }
    cycleState = 'land'; cycleT = lerp(15, 25, rng());
  }
  function takeOff() {
    for (const b of birds) if (b.mode === 'perch' || b.mode === 'land') {
      const wasDown = b.mode === 'perch';
      b.mode = 'takeoff'; b.timer = 0.8 + b.seedR * 0.6 + (wasDown ? b.seedR * 0.8 : 0);
      const a = b.seedR * 6.28; b.v = [Math.cos(a) * fly.speed * 0.4, fly.speed * 0.55, Math.sin(a) * fly.speed * 0.4];
      b.target = null; b.perch = -1;
    }
    cycleState = 'fly'; cycleT = lerp(25, 50, rng());
  }
  function steerLand(b) {
    const t = b.target, dx = t.x - b.p[0], dz = t.z - b.p[2], dh = Math.hypot(dx, dz);
    // come in from a little above and behind, slowing, then drop onto the spot
    const above = dh > 3 ? Math.min(6, dh * 0.3) : 0;
    const ty = t.y + above + 0.05;
    const dy = ty - b.p[1], d = Math.hypot(dx, dy, dz) || 1e-3;
    const sp = Math.min(fly.speed * 0.9, d * 1.3 + 0.4);
    accv[0] = (dx / d * sp - b.v[0]) * 3; accv[1] = (dy / d * sp - b.v[1]) * 3; accv[2] = (dz / d * sp - b.v[2]) * 3;
    if (dh > 6) obstaclePush(b, accv);
    return Math.hypot(dx, t.y - b.p[1], dz);
  }

  let formYaw = birds.length ? Math.atan2(birds[0].v[0], birds[0].v[2]) : 0;
  const subMid = [{ x: 0, y: 0, z: 0, n: 0 }, { x: 0, y: 0, z: 0, n: 0 }];
  function stepOnce(h, cam) {
    clock += h;
    for (const m of subMid) { m.x = m.y = m.z = m.n = 0; }
    for (const b of birds) if (b.mode === 'fly') { const m = subMid[b.sub]; m.x += b.p[0]; m.y += b.p[1]; m.z += b.p[2]; m.n++; }
    if (presetName === 'v' && birds.length) { const l = birds[arms.lead]; formYaw += wrapA(Math.atan2(l.v[0], l.v[2]) - formYaw) * Math.min(1, h * 2.5); }
    buildGrid(); updateGoals(h);
    if (presetName === 'v' && birds.length > 2 && birds.every(b => b.mode === 'fly')) {
      nextRotate -= h; if (nextRotate < 0) { rotateLeader(); nextRotate = lerp(P.rotate[0], P.rotate[1], rng()); }
      if (rng() < (P.honk || 0) * h) honk(Math.floor(rng() * birds.length), 'call');
    }
    if (cycle && perches.length && presetName !== 'chase') {
      cycleT -= h;
      if (cycleT < 0) { if (cycleState === 'fly') land(); else takeOff(); }
    }
    const [smin, smax] = speedOf();
    for (const b of birds) {
      b.panic = Math.max(0, b.panic - h * 0.35);
      if (b.mode === 'perch') { perchIdle(b, h, cam); continue; }
      let dist = Infinity;
      if (b.mode === 'land') dist = steerLand(b);
      else steerFly(b, cam);
      if (b.mode === 'takeoff') { accv[1] += 6; b.timer -= h; if (b.timer < 0) b.mode = 'fly'; }
      // integrate with a turn-rate limit (heading can only swing so fast) and speed limits
      const nvx = b.v[0] + accv[0] * h, nvy = b.v[1] + accv[1] * h, nvz = b.v[2] + accv[2] * h;
      const h0 = Math.atan2(b.v[0], b.v[2]), h1 = Math.atan2(nvx, nvz), hs = Math.hypot(nvx, nvz);
      const maxTurn = (b.mode === 'land' ? 4 : P.turn * (1 + b.panic)) * h;
      const dh = clamp(wrapA(h1 - h0), -maxTurn, maxTurn), hd = h0 + dh;
      b.yawRate = dh / h;
      b.v = [Math.sin(hd) * hs, nvy, Math.cos(hd) * hs];
      const lo = b.mode === 'land' ? 0 : presetName === 'v' && b.i !== arms.lead ? fly.speed * 0.6 : smin, hi = smax * (1 + b.panic * 0.35);   // V followers may slow to hold the inside of a turn
      const sp = len3(b.v);
      if (sp > hi) { const k = hi / sp; b.v[0] *= k; b.v[1] *= k; b.v[2] *= k; }
      if (sp < lo && sp > 1e-6) { const k = lo / sp; b.v[0] *= k; b.v[2] *= k; }
      b.v[1] = clamp(b.v[1], -fly.speed * 0.8, fly.speed * 0.6);
      b.p[0] += b.v[0] * h; b.p[1] += b.v[1] * h; b.p[2] += b.v[2] * h;
      if (wind && b.mode !== 'land') { b.p[0] += wind.x * h; b.p[2] += wind.z * h; }
      if (b.mode !== 'land') boundsClamp(b);
      // a bird coming in to land may go into the tree it lands in (a crown is an obstacle to everyone else)
      if (b.mode !== 'land' || Math.hypot(b.target.x - b.p[0], b.target.z - b.p[2]) > 6) obstacleClamp(b);
      // never below the ground
      const g = heightAt(b.p[0], b.p[2]);
      const floor = b.mode === 'land' ? g : g + 0.4;
      if (b.p[1] < floor) { b.p[1] = floor; if (b.v[1] < 0) b.v[1] = 0; }
      if (b.mode === 'land' && dist < 0.18) {
        const t = b.target; b.p = [t.x, t.y, t.z]; b.v = [0, 0, 0]; b.mode = 'perch'; b.perch = t.perch; b.timer = 0;
      }
      flightLook(b, h);
    }
  }
  function perchIdle(b, h, cam) {
    b.amp += (0 - b.amp) * Math.min(1, h * 8); b.fold += (1 - b.fold) * Math.min(1, h * 6);
    b.bank *= 0.9; b.pitch *= 0.9;
    b.look += (Math.sin(clock * 1.3 + b.seedR * 9) * 0.7 - b.look) * Math.min(1, h * 4);
    const pk = Math.max(0, Math.sin(clock * 2.1 + b.seedR * 13));
    b.peck += ((pk > 0.9 && b.perch < 0 ? 0.9 : 0) - b.peck) * Math.min(1, h * 12);
    // a person (the camera) walking right up, or a threat: off they go
    if (cam && (opts.fleeCamera ?? 0) > 0 && Math.hypot(cam[0] - b.p[0], cam[2] - b.p[2]) < opts.fleeCamera * 0.6 && Math.abs(cam[1] - b.p[1]) < 8) takeOff();
    for (const t of threats) { const tp = posOf(t); if (tp && Math.hypot(tp[0] - b.p[0], tp[1] - b.p[1], tp[2] - b.p[2]) < (t.r || 14) * 0.8) { takeOff(); break; } }
  }
  // ---- how it looks: facing, bank from the turn (a coordinated turn: tan(bank) = speed × turn rate / g), flap or glide
  function flightLook(b, h) {
    const hv = Math.hypot(b.v[0], b.v[2]), sp = len3(b.v);
    if (hv > 0.05) {
      b.yaw = Math.atan2(b.v[0], b.v[2]);
      const want = clamp(Math.atan(hv * b.yawRate / G), -1.2, 1.2);
      b.bank += (-want - b.bank) * Math.min(1, h * 5);
      b.pitch += (clamp(-Math.atan2(b.v[1], hv), -0.6, 0.6) * 0.8 - b.pitch) * Math.min(1, h * 4);
    }
    b.fold += ((b.mode === 'land' && b.target && Math.hypot(b.target.x - b.p[0], b.target.z - b.p[2]) < 0.6 ? 0.2 : 0) - b.fold) * Math.min(1, h * 6);
    // flap or glide
    const f = P.flight, climbing = b.v[1] > 1.2, slow = sp < speedOf()[0] * 0.9;
    let flap = true, foldTo = 0;
    if (b.mode === 'takeoff' || b.mode === 'land' || b.panic > 0.3 || climbing || slow) flap = true;
    else if (f === 'glide') { b.flapT -= h; flap = b.flapT > 0; if (b.flapT < -(5 + b.seedR * 7)) b.flapT = 0.6 + b.seedR * 0.6; }
    else if (f === 'flapglide') { const c = (clock * 0.35 + b.seedR * 3) % 1; flap = c < 0.6; }
    else if (f === 'flap' && fly.bound) { const c = (clock * 1.4 + b.seedR * 3) % 1; if (c > 0.62) { flap = false; foldTo = 0.6; } }
    else if (f === 'flap') { const c = (clock * 0.5 + b.seedR * 3) % 1; flap = c < 0.8; }
    b.flapping = flap;
    const amp = flap ? fly.amp * (b.mode === 'takeoff' ? 1.25 : b.panic > 0.3 ? 1.15 : 1) : 0.03;
    b.amp += (amp - b.amp) * Math.min(1, h * 6);
    if (foldTo) b.fold += (foldTo - b.fold) * Math.min(1, h * 10);
    const rate = fly.flap * (b.mode === 'takeoff' ? 1.3 : 1) * (1 + b.panic * 0.2);
    // V: the beats ripple back along each arm, each bird a little behind the one ahead
    if (presetName === 'v') { const s = slotOf(b.i); const lead = birds[arms.lead]; const want = lead.phase - s.rank * 0.8; b.phase += h * Math.PI * 2 * rate + wrapA(want - b.phase) * Math.min(1, h * 2); }
    else b.phase += h * Math.PI * 2 * rate * (flap || b.mode === 'land' ? 1 : 0.15);
    b.peck = 0; b.look *= 0.95;
  }

  function step(dt, cam = null) {
    const h = 1 / Qv.hz;
    acc += Math.min(dt, 0.25);
    const camP = cam ? (Array.isArray(cam) ? cam : [cam.x, cam.y, cam.z]) : null;
    let n = 0;
    while (acc >= h && n < 6) { stepOnce(h, camP); acc -= h; n++; }
    if (n === 6) acc = 0;
    return birds;
  }
  /** Scare the flock from a point: every bird within `radius` bursts away, then they regroup. */
  function scatter(point, { radius = 40, strength = 1 } = {}) {
    const pt = posOf(point) || point;
    if (birds.some(b => b.mode === 'perch')) takeOff();
    for (const b of birds) {
      const dx = b.p[0] - pt[0], dy = b.p[1] - pt[1], dz = b.p[2] - pt[2], d = Math.hypot(dx, dy, dz) || 1;
      if (d > radius) continue;
      const k = (1 - d / radius) * strength;
      b.panic = Math.max(b.panic, 0.6 + 0.4 * k);
      const sp = fly.speed * (0.8 + 0.9 * k);
      b.v[0] += dx / d * sp; b.v[1] += Math.max(0.3, dy / d) * sp * 0.5; b.v[2] += dz / d * sp;
      if (b.mode === 'land') b.mode = 'fly';
    }
  }
  function setPreset(name) {
    presetName = !name || name === 'auto' ? PRESET_OF[kind] || 'swarm' : name; P = { ...PRESETS[presetName] };
    arms = makeArms();
    if (presetName === 'v' && birds.every(b => b.mode === 'fly')) formUp();
  }
  function setThreats(list) { threats = list || []; }
  /** What the rules are doing right now (for drawing them): neighbour links of a few birds, V slots, thermals, centres. */
  function debug({ sample = 6 } = {}) {
    const links = [];
    if (presetName === 'swarm' || presetName === 'loose') {
      buildGrid();
      for (let s = 0; s < Math.min(sample, birds.length); s++) {
        const b = birds[Math.floor(s * birds.length / sample)]; if (b.mode !== 'fly') continue;
        for (const o of nearest(b, Math.max(3, Math.round((P.neighbours || 7) * Qv.nb)))) links.push([b.p, o.p]);
      }
    }
    const slots = presetName === 'v' ? birds.filter(b => b.slotAt && b.i !== arms.lead).map(b => [b.p, b.slotAt]) : [];
    return {
      preset: presetName, links, slots, sepR: P.sepR || 0, view: P.view || 0, leader: presetName === 'v' ? arms.lead : -1,
      thermals: presetName === 'soar' ? thermals.map(t => ({ ...t, y: heightAt(t.x, t.z) })) : [],
      centres: presetName === 'swarm' || presetName === 'loose' ? anchors.map(a => [a.p[0], heightAt(a.p[0], a.p[2]) + band()[0], a.p[2]]) : [],
      goal: goalPoint(),
    };
  }
  return {
    kind, birds, step, scatter, land, takeOff, setPreset, setThreats, debug, events, bounds,
    get preset() { return presetName; }, get clock() { return clock; }, get leader() { return arms.lead; }, get formYaw() { return formYaw; }, get leaderChanges() { return leaderChanges; },
    get arms() { return { lead: arms.lead, L: [...arms.L], R: [...arms.R] }; },
  };
}

function normBounds(b) {
  if (b.min && b.max) return { box: true, x: (b.min[0] + b.max[0]) / 2, z: (b.min[1] + b.max[1]) / 2, hx: (b.max[0] - b.min[0]) / 2, hz: (b.max[1] - b.min[1]) / 2, r: Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]) / 2 };
  return { box: false, x: b.x || 0, z: b.z || 0, r: b.r || 60 };
}
function inBox(o, p) { return p[0] > o.min[0] && p[0] < o.max[0] && p[1] > o.min[1] && p[1] < o.max[1] && p[2] > o.min[2] && p[2] < o.max[2]; }
function closestOn(o, p) {
  if (o.r != null) { const dx = p[0] - o.x, dy = p[1] - o.y, dz = p[2] - o.z, d = Math.hypot(dx, dy, dz) || 1; return [o.x + dx / d * o.r, o.y + dy / d * o.r, o.z + dz / d * o.r]; }
  return [clamp(p[0], o.min[0], o.max[0]), clamp(p[1], o.min[1], o.max[1]), clamp(p[2], o.min[2], o.max[2])];
}
