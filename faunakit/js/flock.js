// Fauna Kit — how birds behave (pure: no three.js; node tests run it). One simulation per flock:
//   murmuration  small birds: a boids swarm that swirls over the area, then lands on perches / the ground to hop and peck
//   v            geese: a V behind a leader on a wide loop; land on water and swim
//   circle       gulls / hawks: wide circles on still wings (soaring), a few flaps when they climb; gulls hang and land
//   perch        crows / owls / parrots: sit on perches (tree crowns, roofs, rocks), look about, hop down to peck, fly to another
//   swim         ducks: paddle and dabble on the water, now and then fly a loop
//   wade         herons: stand and step in the shallows, strike, a slow-flapping flight now and then
//   ground       hens: walk, peck, scratch, flutter a short way
//   flit         bats: jinking, fast flaps in a loose swarm
//   drift        spirit birds: slow, graceful loops, gliding
//   roam         (pass style: 'roam') the farm-valley idle (owner ruling 12, 2026-12-01: birds that fly about and land on
//                roofs, fences, trees and ponds — NOT the swarm): each bird on its own, sits / pecks / swims a while, then
//                flies one arc to a new perch, a spot on the ground or a pond and lands; now and then a mate follows it
// Every bird: { p, v, yaw, pitch, bank, mode, phase, amp, fold, peck, look, tail, gait, glow, scale } — the drawing half
// turns these into instance matrices and motion numbers (draw.js).
import { makeRng, clamp, lerp } from './rng.js';

export const STYLE_OF = { songbird: 'murmuration', crow: 'perch', gull: 'circle', hawk: 'circle', owl: 'perch', duck: 'swim', goose: 'v', heron: 'wade', parrot: 'perch', hen: 'ground', chick: 'ground', duckling: 'swim', bat: 'flit', spirit_bird: 'drift' };
// height band above the ground (m) and how near a person may come before they fly (skittish)
const BAND = { roam: [2, 7], murmuration: [4, 16], v: [14, 34], circle: [10, 40], perch: [5, 18], swim: [6, 18], wade: [5, 14], ground: [0.5, 2], flit: [2, 9], drift: [3, 12] };
const FLEE = { songbird: 6, crow: 9, gull: 8, hawk: 14, owl: 7, duck: 10, goose: 12, heron: 14, parrot: 8, hen: 2.5, chick: 2, duckling: 6, bat: 0, spirit_bird: 0 };

/**
 * opts: kind, count, area { x, z, r }, perches [{ x, y, z }], groundAt(x, z), water { y } (a pond's level, swimmers
 *       sit on it), seed, style (override), fly ({ flap, amp, speed, glide, soar, bound }) from birds.js,
 *       waters [{ x, z, r, y }] (roam: the ponds a swimmer may fly between), swims (roam: lands on water, not perches)
 */
export function createFlockSim(opts) {
  const { kind, count = 10, area = { x: 0, z: 0, r: 30 }, perches = [], groundAt = () => 0, water = null, seed = 1, fly = {} } = opts;
  const style = opts.style || STYLE_OF[kind] || 'murmuration';
  const rng = makeRng(seed);
  const band = opts.band || BAND[style];
  const F = { flap: 6, amp: 0.8, speed: 8, glide: 0.2, ...fly };
  const birds = [];
  const ground = (x, z) => (water && (style === 'swim' || style === 'v') ? water.y : groundAt(x, z));
  const roam = style === 'roam', swims = opts.swims ?? (STYLE_OF[kind] === 'swim' || STYLE_OF[kind] === 'v');
  const waters = opts.waters?.length ? opts.waters : water ? [{ x: area.x, z: area.z, r: area.r * 0.5, y: water.y }] : [];
  const pickWater = () => waters[Math.floor(rng() * waters.length)];
  const onWater = (w, k = 0.7) => { const a = rng() * 6.28, r = Math.sqrt(rng()) * w.r * k; return { x: w.x + Math.cos(a) * r, y: w.y, z: w.z + Math.sin(a) * r, perch: false, swim: true, pond: w }; };
  let lastPick = null;
  /** roam: where to go next — a perch, a spot on the ground near the area, or a pond; now and then the same place a mate just chose */
  function roamTarget(b) {
    if (lastPick && clock - lastPick.t < 2.5 && rng() < 0.45 && lastPick.by !== b) { const L = lastPick.at; return L.swim ? onWater(L.pond, 0.5) : L.perch ? nearPerch(L) : { x: L.x + (rng() - 0.5) * 1.6, y: groundAt(L.x, L.z), z: L.z + (rng() - 0.5) * 1.6, perch: false }; }
    let t;
    if (swims && waters.length) t = rng() < 0.85 ? onWater(b.pond || pickWater()) : onWater(pickWater());
    else if (perches.length && rng() < 0.65) { const pp = perches[Math.floor(rng() * perches.length)]; t = { x: pp.x, y: pp.y, z: pp.z, perch: true }; }
    else { const a = rng() * 6.28, r = Math.sqrt(rng()) * area.r * 0.8, x = area.x + Math.cos(a) * r, z = area.z + Math.sin(a) * r; t = { x, y: groundAt(x, z), z, perch: false }; }
    lastPick = { at: t, t: clock, by: b };
    return t;
  }
  function nearPerch(L) { let best = null, bd = Infinity; for (const p of perches) { const d = Math.hypot(p.x - L.x, p.z - L.z) + rng() * 0.8; if (d > 0.3 && d < bd) { bd = d; best = p; } } return best ? { x: best.x, y: best.y, z: best.z, perch: true } : { ...L }; }
  const startFlying = style === 'v' || style === 'circle' || style === 'murmuration' || style === 'flit' || style === 'drift';
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * area.r * 0.7;
    const x = area.x + Math.cos(a) * r, z = area.z + Math.sin(a) * r;
    const b = {
      i, p: [x, 0, z], v: [Math.cos(a + 1.6) * F.speed * 0.6, 0, Math.sin(a + 1.6) * F.speed * 0.6], yaw: 0, pitch: 0, bank: 0,
      mode: 'fly', timer: rng() * 6, phase: rng() * 6.28, amp: F.amp, fold: 0, peck: 0, look: 0, tail: 0, gait: 0, glow: 1, scale: 0.92 + rng() * 0.16,
      hop: 0, hopV: 0, target: null, wantH: lerp(band[0], band[1], rng()), circ: { r: area.r * (0.35 + rng() * 0.5), w: (rng() < 0.5 ? 1 : -1) * (0.08 + rng() * 0.08), a: rng() * 6.28 },
      flapOn: true, flapT: rng() * 2, seedR: rng(),
    };
    if (!startFlying) {
      if (roam) {
        const t = swims && waters.length ? onWater(pickWater()) : perches.length && rng() < 0.6 ? (pp => ({ x: pp.x, y: pp.y, z: pp.z, perch: true }))(perches[i % perches.length]) : { x, y: groundAt(x, z), z, perch: false };
        b.p = [t.x, t.y, t.z]; b.mode = t.swim ? 'swim' : t.perch ? 'perch' : 'ground'; b.perchY = t.y; b.pond = t.pond || null; b.waterY = t.swim ? t.y : null; b.timer = 2 + rng() * 14;
      }
      else if (style === 'perch' && perches.length) { const pp = perches[i % perches.length]; b.p = [pp.x + (rng() - 0.5) * 0.6, pp.y, pp.z + (rng() - 0.5) * 0.6]; b.mode = 'perch'; b.perchY = pp.y; }
      else { b.mode = style === 'swim' ? 'swim' : style === 'wade' ? 'wade' : 'ground'; b.p[1] = ground(x, z); }
      b.fold = 1; b.amp = 0; b.v = [0, 0, 0];
    } else b.p[1] = ground(x, z) + b.wantH;
    birds.push(b);
  }
  if (style === 'v') { birds.forEach(b => { b.p[1] = groundAt(b.p[0], b.p[2]) + band[0] + 8; }); }
  let clock = 0, leaderA = rng() * 6.28;
  const cell = 4, grid = new Map();
  const key = (x, z) => ((Math.floor(x / cell) & 0xffff) << 16) | (Math.floor(z / cell) & 0xffff);

  function steerTo(b, tx, ty, tz, speed, k, dt) {
    const dx = tx - b.p[0], dy = ty - b.p[1], dz = tz - b.p[2], d = Math.hypot(dx, dy, dz) || 1;
    const s = Math.min(speed, d * 1.5 + 0.3);
    b.v[0] += (dx / d * s - b.v[0]) * Math.min(1, k * dt);
    b.v[1] += (dy / d * s - b.v[1]) * Math.min(1, k * dt);
    b.v[2] += (dz / d * s - b.v[2]) * Math.min(1, k * dt);
    return d;
  }
  function land(b, rngv) {
    // pick a perch (tree crown / roof) or a spot on the ground / water
    const onPerch = perches.length && (style === 'perch' || rngv < 0.6) && style !== 'swim' && style !== 'v';
    if (onPerch) { const pp = perches[Math.floor(rng() * perches.length)]; b.target = { x: pp.x + (rng() - 0.5) * 0.8, y: pp.y, z: pp.z + (rng() - 0.5) * 0.8, perch: true }; }
    else { const a = rng() * 6.28, r = Math.sqrt(rng()) * area.r * 0.6, x = area.x + Math.cos(a) * r, z = area.z + Math.sin(a) * r; b.target = { x, y: ground(x, z), z, perch: false }; }
    b.mode = 'land';
  }
  function takeOff(b) { b.mode = 'takeoff'; b.timer = 0.9 + rng() * 0.5; b.v[1] = F.speed * 0.45; b.target = null; b.wantH = lerp(band[0], band[1], rng()); }

  function step(dt, cam = null) {
    dt = Math.min(dt, 0.1); clock += dt;
    // neighbour grid (for the swarm rules)
    grid.clear();
    for (const b of birds) if (b.mode === 'fly') { const k = key(b.p[0], b.p[2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
    leaderA += dt * (F.speed / Math.max(10, area.r * 0.75));
    for (const b of birds) {
      const gy = groundAt(b.p[0], b.p[2]);
      b.timer -= dt;
      const near = cam && FLEE[kind] ? Math.hypot(cam.x - b.p[0], cam.z - b.p[2]) < FLEE[kind] && Math.abs(cam.y - b.p[1]) < 8 : false;
      let flapping = true, targetAmp = F.amp, foldTo = 0;
      switch (b.mode) {
        case 'fly': {
          if (roam) {
            // one arc to the chosen spot: climb to a cruise a few metres over the higher end, glide / bound across, come down
            if (!b.target) { b.target = roamTarget(b); b.cruise = (swims ? 3 : 1.5) + rng() * (swims ? 5 : 3.5); }
            const t = b.target, hd = Math.hypot(t.x - b.p[0], t.z - b.p[2]);
            const top = Math.max(t.y, gy) + b.cruise, ty = hd > 7 ? top : lerp(t.y + 0.3, top, hd / 7);
            steerTo(b, t.x, ty, t.z, F.speed, 2.4, dt);
            if (F.bound) { const ph = (clock * 1.3 + b.seedR * 3) % 1; if (ph > 0.6) { flapping = false; foldTo = 0.65; } }
            else if (F.glide && hd > 6 && b.v[1] < 0.3) { flapping = (clock * 0.5 + b.seedR * 5) % 1 < 1 - F.glide; if (!flapping) targetAmp = 0.04; }
            if (hd < Math.max(2.2, F.speed * 0.35)) b.mode = 'land';
          } else if (style === 'v') {
            const lead = birds[0], R = area.r * 0.75;
            if (b === lead) steerTo(b, area.x + Math.cos(leaderA) * R, gy + b.wantH, area.z + Math.sin(leaderA) * R, F.speed, 1.5, dt);
            else {
              const hv = Math.hypot(lead.v[0], lead.v[2]) || 1, fx = lead.v[0] / hv, fz = lead.v[2] / hv;
              const k = Math.ceil(b.i / 2), side = b.i % 2 ? 1 : -1, sp = 1.6 * b.scale + 0.6;
              steerTo(b, lead.p[0] - fx * k * sp + -fz * side * k * sp * 0.8, lead.p[1] - k * 0.15, lead.p[2] - fz * k * sp + fx * side * k * sp * 0.8, F.speed * 1.3, 3, dt);
            }
            if (water && b.timer < -40 && b === birds[0]) { for (const o of birds) land(o, 1); }
          } else if (style === 'circle' || style === 'drift') {
            const c = b.circ; c.a += c.w * dt * (F.speed / Math.max(8, c.r)) * 6;
            const wob = style === 'drift' ? Math.sin(clock * 0.4 + b.seedR * 6) * area.r * 0.25 : 0;
            steerTo(b, area.x + Math.cos(c.a) * (c.r + wob), gy + b.wantH + Math.sin(clock * 0.3 + b.i) * 2, area.z + Math.sin(c.a) * (c.r + wob), F.speed, 1.2, dt);
            // soaring: still wings while level or sinking, a few flaps to climb
            flapping = b.v[1] > 0.6 || (b.flapT -= dt) > 0;
            if (b.flapT < -6 - b.seedR * 6) b.flapT = 0.8 + b.seedR;
            if (!flapping) { targetAmp = 0.04; }
            if (kind === 'gull' && b.timer < -25 - b.seedR * 20) land(b, rng());
          } else {
            // swarm (murmuration, flit, perch / swim / wade birds on the wing)
            let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, n = 0;
            const gx = Math.floor(b.p[0] / cell), gz = Math.floor(b.p[2] / cell);
            for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) {
              const l = grid.get((((gx + ix) & 0xffff) << 16) | ((gz + iz) & 0xffff)); if (!l) continue;
              for (const o of l) {
                if (o === b) continue;
                const dx = o.p[0] - b.p[0], dy = o.p[1] - b.p[1], dz = o.p[2] - b.p[2], d2 = dx * dx + dy * dy + dz * dz;
                if (d2 > cell * cell) continue;
                n++; ax += o.v[0]; ay += o.v[1]; az += o.v[2]; cx += dx; cy += dy; cz += dz;
                if (d2 < 1.2) { const k = 1 / Math.max(0.05, d2); sx -= dx * k; sy -= dy * k; sz -= dz * k; }
              }
            }
            const k = style === 'flit' ? 0.6 : 1;
            if (n) {
              b.v[0] += ((ax / n - b.v[0]) * 0.9 * k + cx / n * 0.6 * k + sx * 1.6) * dt;
              b.v[1] += ((ay / n - b.v[1]) * 0.9 * k + cy / n * 0.6 * k + sy * 1.6) * dt;
              b.v[2] += ((az / n - b.v[2]) * 0.9 * k + cz / n * 0.6 * k + sz * 1.6) * dt;
            }
            // stay over the area and in the height band; wander
            const dx = area.x - b.p[0], dz = area.z - b.p[2], dc = Math.hypot(dx, dz);
            if (dc > area.r * 0.8) { b.v[0] += dx / dc * (dc - area.r * 0.8) * 1.4 * dt; b.v[2] += dz / dc * (dc - area.r * 0.8) * 1.4 * dt; }
            const h = b.p[1] - gy;
            if (h < band[0]) b.v[1] += (band[0] - h) * 2.5 * dt; else if (h > band[1]) b.v[1] -= (h - band[1]) * 2.5 * dt;
            const wa = clock * (style === 'flit' ? 3 : 0.7) + b.seedR * 20;
            b.v[0] += Math.cos(wa) * (style === 'flit' ? 9 : 2.2) * dt; b.v[2] += Math.sin(wa * 1.3) * (style === 'flit' ? 9 : 2.2) * dt; b.v[1] += Math.sin(wa * 0.7) * (style === 'flit' ? 4 : 0.8) * dt;
            // songbirds fly in bursts: flap, then wings closed for a moment (bounding flight)
            if (F.bound) { const ph = (clock * 1.3 + b.seedR * 3) % 1; if (ph > 0.6) { flapping = false; foldTo = 0.65; } }
            if (style !== 'flit' && b.timer < -(8 + b.seedR * 10)) land(b, rng());
          }
          break;
        }
        case 'takeoff': {
          b.v[1] += (F.speed * 0.4 - b.v[1]) * 2 * dt; targetAmp = F.amp * 1.25;
          if (b.timer < 0) { b.mode = 'fly'; b.timer = 0; }
          break;
        }
        case 'land': {
          const t = b.target, d = steerTo(b, t.x, t.y + 0.05, t.z, F.speed * 0.8, 2.5, dt);
          targetAmp = d < 3 ? F.amp * 1.1 : F.amp * 0.5;
          if (d < 0.25) {
            b.p = [t.x, t.y, t.z]; b.v = [0, 0, 0];
            b.mode = t.swim ? 'swim' : t.perch ? 'perch' : water && (style === 'swim' || style === 'v') ? 'swim' : style === 'wade' ? 'wade' : 'ground'; b.perchY = t.y;
            if (t.swim) { b.pond = t.pond; b.waterY = t.y; } else b.waterY = null;
            b.timer = (b.mode === 'perch' ? 6 : 8) + rng() * 10;
          }
          break;
        }
        default: {   // perch / ground / swim / wade: on the ground or a branch
          flapping = false; targetAmp = 0; foldTo = 1;
          const onG = b.mode !== 'perch';
          b.v[0] *= Math.exp(-6 * dt); b.v[2] *= Math.exp(-6 * dt); b.v[1] = 0;
          // look about, peck, hop or walk
          b.look += (Math.sin(clock * (kind === 'owl' ? 0.6 : 1.7) + b.seedR * 9) * (kind === 'owl' ? 1.6 : 0.7) - b.look) * Math.min(1, dt * 4);
          const pk = onG && b.mode !== 'swim' ? Math.max(0, Math.sin(clock * 2.3 + b.seedR * 13)) : 0;
          b.peck += ((pk > 0.85 ? 0.9 : 0) - b.peck) * Math.min(1, dt * 14);
          if (b.mode === 'swim') { b.tail = Math.max(0, Math.sin(clock * 0.5 + b.seedR * 7)) > 0.9 ? 1 : 0; b.peck = b.tail * 1.3; }
          if (onG && b.hop <= 0 && b.hopV === 0 && rng() < dt * (kind === 'songbird' ? 0.9 : 0.3) && b.mode !== 'swim' && b.mode !== 'wade') { b.hopV = kind === 'songbird' || kind === 'crow' ? 1.4 : 0.6; const a = rng() * 6.28; b.v[0] = Math.cos(a) * 0.9; b.v[2] = Math.sin(a) * 0.9; }
          if (b.mode === 'swim' || b.mode === 'wade' || kind === 'hen' || kind === 'chick') {
            const a = clock * 0.2 + b.seedR * 6; const sp = b.mode === 'wade' ? 0.25 : 0.4;
            b.v[0] = Math.cos(a) * sp; b.v[2] = Math.sin(a) * sp; b.gait = 1;
            const A = b.pond || area, dx = A.x - b.p[0], dz = A.z - b.p[2], dc = Math.hypot(dx, dz);
            if (dc > A.r * 0.6) { b.v[0] += dx / dc * 0.5; b.v[2] += dz / dc * 0.5; }
          } else b.gait = 0;
          if (b.hopV) { b.hop += b.hopV * dt * 6; if (b.hop >= 1) { b.hop = 0; b.hopV = 0; b.v[0] = 0; b.v[2] = 0; } }
          b.p[0] += b.v[0] * dt; b.p[2] += b.v[2] * dt;
          if (onG) b.p[1] = (b.mode === 'swim' && (b.waterY != null || water) ? (b.waterY ?? water.y) : groundAt(b.p[0], b.p[2])) + Math.sin(Math.PI * b.hop) * 0.12 * b.scale;
          if (b.timer < 0 || near) {
            b.timer = 6 + rng() * 10;
            if (roam && b.mode === 'swim' && !near && rng() < 0.7) { /* a swimmer mostly stays on its pond */ }
            else if (roam) takeOff(b);
            else if (style === 'perch' && perches.length > 1 && rng() < 0.5 && !near) { land(b, 0); b.v[1] = 2; }
            else if (style !== 'ground' || near) takeOff(b);
          }
          break;
        }
      }
      if (b.mode === 'fly' || b.mode === 'takeoff' || b.mode === 'land') {
        // speed limits, then move
        const sp = Math.hypot(b.v[0], b.v[1], b.v[2]), max = F.speed * (b.mode === 'takeoff' ? 0.8 : 1.15), min = F.speed * (b.mode === 'land' ? 0 : 0.45);
        if (sp > max) { const k = max / sp; b.v[0] *= k; b.v[1] *= k; b.v[2] *= k; }
        if (sp < min && sp > 1e-6) { const k = min / sp; b.v[0] *= k; b.v[2] *= k; }
        b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt;
        const gyNow = groundAt(b.p[0], b.p[2]);   // (a pond's surface may lie below the ground's height function: a landing may go down to it)
        b.p[1] = Math.max(b.p[1], b.mode === 'land' ? Math.min(gyNow, b.target?.y ?? gyNow) : gyNow + 0.4);
        b.peck = 0; b.look *= 0.9; b.gait = 0;
      }
      // wings: flap phase, amplitude and fold ease toward their targets
      b.amp += ((flapping ? targetAmp : Math.min(targetAmp, 0.05)) - b.amp) * Math.min(1, dt * 6);
      b.fold += (foldTo - b.fold) * Math.min(1, dt * (foldTo > b.fold ? 5 : 9));
      b.phase += dt * Math.PI * 2 * F.flap * (b.mode === 'takeoff' ? 1.3 : 1) * (flapping || b.mode === 'land' ? 1 : 0.15);
      if (b.mode === 'ground' || b.mode === 'swim' || b.mode === 'wade' || b.mode === 'perch') b.phase += dt * Math.PI * 2 * (b.gait ? 1.6 : 0);
      // facing: along the flight; bank into turns; nose up / down with climb
      const hv = Math.hypot(b.v[0], b.v[2]);
      if (hv > 0.05) {
        const yaw = Math.atan2(b.v[0], b.v[2]);
        let dy = yaw - b.yaw; dy = ((dy + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        b.yaw += dy * Math.min(1, dt * 6);
        const air = b.mode === 'fly' || b.mode === 'land' || b.mode === 'takeoff';
        b.bank += (clamp(-dy * 4, -0.9, 0.9) * (air ? 1 : 0) - b.bank) * Math.min(1, dt * 4);
        b.pitch += (clamp(-Math.atan2(b.v[1], hv) * (air ? 1 : 0), -0.7, 0.7) - b.pitch) * Math.min(1, dt * 4);
      } else { b.bank *= 0.9; b.pitch *= 0.9; }
      b.glow = 0.75 + 0.25 * Math.sin(clock * 2 + b.i);
    }
    return birds;
  }
  return { kind, style, birds, step, area, get clock() { return clock; } };
}
