// Fauna Kit — how small animals behave (pure: node tests run it). One simulation per group, by the kind's `move`:
//   hop      rabbits, hares, frogs: sit and nibble, a few hops, bolt in long hops from a person (skittish)
//   dart / scurry   squirrels, rats, lizards: dash, freeze, look; squirrels sit up
//   swim     fish: a shoal (boids) under the water, darting away together from a person
//   flutter  butterflies, moths: erratic flight low over the ground, rest with wings up now and then
//   drift    fireflies, glow moths: slow wandering, tails / wings blinking
//   swarm    midges: a dancing cloud over one spot
//   slither  snakes: a slow S along the ground, the body wave matched to the speed; coil and rest
//   crawl    beetles, scorpions: walk with stops
//   scuttle  crabs: sideways
//   glide    sky rays: wide slow loops high up, wings rippling
//   forage   bees: out of the hive to a flower, a sip hovering on it, on to the next, home to the hive (hidden inside a
//            moment) and out again. opts.home = the hive entrance { x, y, z }; opts.flowers = [{ x, y, z }] (flower tops)
// Each animal: { p, yaw, pitch, roll, phase, amp, fold, gait, head, yawHead, glow, tail, scale } (draw.js reads them).
import { makeRng, clamp, lerp } from './rng.js';
import { CRITTERS } from './critters.js';

const FLEE = { rabbit: 7, hare: 12, moon_hare: 10, squirrel: 5, rat: 4, frog: 2.5, spore_toad: 1.5, fish: 4, lizard: 3, ember_salamander: 2.5, crab: 3, snake: 2 };

export function createCritterSim({ kind, count = 8, area = { x: 0, z: 0, r: 6 }, groundAt = () => 0, water = null, seed = 1, home: hive = null, flowers = null } = {}) {
  const K = CRITTERS[kind]; if (!K) throw new Error('faunakit: unknown critter ' + kind);
  const rng = makeRng(seed), move = K.move;
  const all = [];
  const wy = water?.y ?? 0;
  for (let i = 0; i < count; i++) {
    const a = rng() * 6.283, r = Math.sqrt(rng()) * area.r * 0.8, x = area.x + Math.cos(a) * r, z = area.z + Math.sin(a) * r;
    const c = { i, p: [x, 0, z], v: [0, 0, 0], yaw: rng() * 6.28, pitch: 0, roll: 0, phase: rng() * 6.28, amp: 0, fold: 0, gait: 0, head: 0, yawHead: 0, glow: 1, tail: 0, scale: 0.85 + rng() * 0.3, state: 'rest', t: rng() * 3, hop: 0, seedR: rng(), h: 0 };
    if (move === 'swim') c.p[1] = wy - 0.25 - rng() * 0.6;
    else if (move === 'flutter' || move === 'drift' || move === 'swarm') { c.h = 0.4 + rng() * 1.8; c.p[1] = groundAt(x, z) + c.h; }
    else if (move === 'forage') { const h = hive || { x: area.x, y: groundAt(area.x, area.z) + 0.4, z: area.z }; c.p = [h.x, h.y, h.z]; c.state = 'in'; c.t = rng() * 6; c.hidden = true; }
    else if (move === 'glide') { c.h = 10 + rng() * 14; c.p[1] = groundAt(x, z) + c.h; c.ring = { a: rng() * 6.28, r: area.r * (0.4 + rng() * 0.5), w: rng() < 0.5 ? 0.12 : -0.12 }; }
    else c.p[1] = groundAt(x, z);
    all.push(c);
  }
  let clock = 0;
  const swarmC = [area.x, area.z];
  function wrapAng(a) { return ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; }
  function turnTo(c, yaw, k, dt) { c.yaw += wrapAng(yaw - c.yaw) * Math.min(1, k * dt); }
  function keepIn(c, k = 1) {
    const dx = area.x - c.p[0], dz = area.z - c.p[2], d = Math.hypot(dx, dz);
    return d > area.r * k ? Math.atan2(dx, dz) : null;
  }
  function step(dt, cam = null) {
    dt = Math.min(dt, 0.1); clock += dt;
    for (const c of all) {
      c.t -= dt;
      const scare = cam && FLEE[kind] ? Math.hypot(cam.x - c.p[0], cam.z - c.p[2]) < FLEE[kind] : false;
      const away = scare ? Math.atan2(c.p[0] - cam.x, c.p[2] - cam.z) : null;
      const home = keepIn(c, 0.9);
      let speed = 0;
      switch (move) {
        case 'hop': {
          // a hop = an arc; between hops the animal sits (nibbles: head down, ears flick)
          if (c.state === 'hop') {
            c.hop += dt * (scare ? 3.2 : 2.4);
            speed = K.speed * (scare ? 1.6 : 0.6);
            if (c.hop >= 1) { c.hop = 0; c.state = scare ? 'hop' : (rng() < 0.5 ? 'hop' : 'rest'); c.t = 1 + rng() * 3; }
          } else if (c.t < 0 || scare) { c.state = 'hop'; c.hop = 0; if (!scare) turnTo(c, c.yaw + (rng() - 0.5) * 2.5, 50, 1); }
          if (away != null) turnTo(c, away + Math.sin(clock * 3 + c.i) * 0.6, 6, dt); else if (home != null) turnTo(c, home, 3, dt);
          c.gait = c.state === 'hop' ? 1 : 0; c.phase = c.state === 'hop' ? c.hop * Math.PI * 2 : c.phase;
          c.head = c.state === 'rest' ? 0.25 + 0.15 * Math.max(0, Math.sin(clock * 3 + c.seedR * 9)) : 0;
          c.pitch = c.state === 'hop' ? Math.sin(c.hop * Math.PI * 2) * 0.25 : 0;
          c.lift = Math.sin(Math.PI * c.hop) * (kind === 'frog' || kind === 'spore_toad' ? 0.06 : 0.16) * (c.state === 'hop' ? 1 : 0) * (K.len / 0.3 + 0.4);
          if (kind === 'frog' || kind === 'spore_toad') { c.tail = 0; c.throat = Math.max(0, Math.sin(clock * 4 + c.seedR * 7)) * (c.state === 'rest' ? 1 : 0); }
          break;
        }
        case 'dart': case 'scurry': case 'crawl': case 'scuttle': {
          if (c.state === 'go') { speed = K.speed * (scare ? 1.5 : 1) * (move === 'crawl' ? 1 : 0.9); if (c.t < 0) { c.state = 'rest'; c.t = move === 'crawl' ? 1 + rng() * 3 : 0.6 + rng() * 2.5; } }
          else if (c.t < 0 || scare) { c.state = 'go'; c.t = move === 'crawl' ? 1.5 + rng() * 3 : 0.3 + rng() * 0.9; turnTo(c, c.yaw + (rng() - 0.5) * 3, 50, 1); }
          if (away != null) turnTo(c, away, 8, dt); else if (home != null) turnTo(c, home, 3, dt);
          c.gait = c.state === 'go' ? 1 : 0;
          c.phase += dt * Math.PI * 2 * (c.state === 'go' ? (move === 'crawl' ? 4 : 9) : 0);
          c.head = c.state === 'rest' ? Math.sin(clock * 2 + c.seedR * 5) * 0.15 : 0;
          c.yawHead = c.state === 'rest' ? Math.sin(clock * 1.3 + c.seedR * 7) * 0.5 : 0;
          if (kind === 'squirrel') c.pitch = c.state === 'rest' && c.seedR > 0.4 ? -0.9 : 0;           // sits up
          c.amp = c.state === 'go' ? 1 : 0.25;
          if (K.claws) c.amp = scare ? 1.2 : 0.4;
          break;
        }
        case 'slither': {
          if (c.state === 'go') { speed = K.speed; if (c.t < 0) { c.state = 'rest'; c.t = 3 + rng() * 5; } }
          else if (c.t < 0 || scare) { c.state = 'go'; c.t = 4 + rng() * 6; }
          if (away != null) turnTo(c, away, 2, dt); else if (home != null) turnTo(c, home, 1, dt); else turnTo(c, c.yaw + Math.sin(clock * 0.3 + c.i) * 0.6, 0.3, dt);
          // the body wave travels at the snake's speed: one wavelength per (length / waves) metres
          c.phase += dt * (speed / (K.len * c.scale / 1.6)) * Math.PI * 2 + dt * (c.state === 'rest' ? 0.4 : 0);
          c.amp = c.state === 'go' ? 1 : 0.35; c.head = c.state === 'rest' ? -0.25 : 0;
          break;
        }
        case 'swim': {
          // a shoal: stay together, follow the leader of the moment, scatter from a person
          const lead = all[0];
          if (c === lead) { if (c.t < 0) { c.t = 2 + rng() * 3; c.goal = rng() * 6.28; } turnTo(c, home ?? c.goal ?? 0, 1.2, dt); }
          else { const dx = lead.p[0] - c.p[0], dz = lead.p[2] - c.p[2]; turnTo(c, Math.atan2(dx, dz) + Math.sin(clock + c.i) * 0.5, 2.5, dt); }
          if (away != null) turnTo(c, away, 10, dt);
          speed = K.speed * (scare ? 2.5 : 1) * (0.8 + 0.2 * Math.sin(clock * 2 + c.i));
          for (const o of all) if (o !== c) { const dx = c.p[0] - o.p[0], dz = c.p[2] - o.p[2], d2 = dx * dx + dz * dz; if (d2 < 0.06) { c.p[0] += dx * dt * 4; c.p[2] += dz * dt * 4; } }
          c.phase += dt * Math.PI * 2 * (1.5 + speed * 1.4); c.amp = 0.6 + speed * 0.25;
          c.p[1] += ((wy - 0.3 - (c.seedR * 0.6)) - c.p[1]) * dt;
          break;
        }
        case 'flutter': case 'drift': case 'swarm': {
          const g = groundAt(c.p[0], c.p[2]);
          if (move === 'swarm') {
            const t = clock * 2 + c.i * 1.7;
            const tx = swarmC[0] + Math.sin(t * 1.3) * 0.6 + Math.sin(c.i) * 0.3, tz = swarmC[1] + Math.cos(t * 1.1) * 0.6 + Math.cos(c.i * 2) * 0.3;
            turnTo(c, Math.atan2(tx - c.p[0], tz - c.p[2]), 6, dt); speed = K.speed;
            c.p[1] += (g + 1.6 + Math.sin(t * 1.7) * 0.5 - c.p[1]) * dt * 3;
            c.amp = 1; c.fold = 0;
          } else if (c.state === 'rest') {
            c.amp = 0; c.fold += (1 - c.fold) * dt * 6; c.p[1] += (g + 0.02 - c.p[1]) * dt * 4;
            if (c.t < 0 || scare) { c.state = 'fly'; c.t = 4 + rng() * 8; }
          } else {
            c.fold += (0 - c.fold) * dt * 8; c.amp = move === 'drift' ? 0.75 : 1;
            turnTo(c, home ?? (c.yaw + Math.sin(clock * (move === 'drift' ? 0.7 : 2.6) + c.seedR * 10) * 2), move === 'drift' ? 1 : 3, dt);
            speed = K.speed * (0.7 + 0.3 * Math.sin(clock * 3 + c.i));
            c.h += Math.sin(clock * (move === 'drift' ? 0.8 : 3.4) + c.i) * dt * (move === 'drift' ? 0.3 : 0.9);
            c.h = clamp(c.h, 0.25, move === 'drift' ? 3 : 2.4);
            c.p[1] += (g + c.h - c.p[1]) * dt * 3;
            if (move === 'flutter' && c.t < 0) { c.state = 'rest'; c.t = 2 + rng() * 4; }
          }
          c.phase += dt * Math.PI * 2 * (K.flap || 10) * (c.state === 'rest' ? 0 : 1);
          c.glow = move === 'drift' ? Math.max(0, Math.sin(clock * (kind === 'firefly' ? 2.2 : 0.9) + c.seedR * 12)) ** (kind === 'firefly' ? 3 : 1) * 1.2 + (kind === 'firefly' ? 0 : 0.35) : 1;
          c.pitch = 0; c.roll = Math.sin(c.phase * 0.07) * 0.2;
          break;
        }
        case 'forage': {
          // out to a flower, hover and sip, a few flowers, then home; a slight zig-zag on the way
          const H = hive || { x: area.x, y: groundAt(area.x, area.z) + 0.4, z: area.z };
          const pickFlower = () => { if (flowers && flowers.length) { const f = flowers[Math.floor(rng() * flowers.length)]; return [f.x + (rng() - 0.5) * 0.08, f.y + 0.04, f.z + (rng() - 0.5) * 0.08]; } const a = rng() * 6.283, r = (0.3 + 0.7 * Math.sqrt(rng())) * area.r, x = area.x + Math.cos(a) * r, z = area.z + Math.sin(a) * r; return [x, groundAt(x, z) + 0.35, z]; };
          if (c.state === 'in') { c.hidden = true; c.amp = 0; if (c.t < 0) { c.state = 'out'; c.hidden = false; c.goal = pickFlower(); c.visits = 2 + Math.floor(rng() * 4); c.p = [H.x, H.y, H.z]; } }
          else if (c.state === 'sip') {
            c.amp = 1; const g = c.goal;
            c.p[0] += (g[0] + Math.sin(clock * 5 + c.i) * 0.015 - c.p[0]) * Math.min(1, dt * 6); c.p[2] += (g[2] + Math.cos(clock * 4 + c.i) * 0.015 - c.p[2]) * Math.min(1, dt * 6);
            c.p[1] += (g[1] + Math.sin(clock * 7 + c.i) * 0.01 - c.p[1]) * Math.min(1, dt * 6);
            if (c.t < 0) { c.visits--; c.state = c.visits > 0 ? 'out' : 'home'; c.goal = c.visits > 0 ? pickFlower() : [H.x, H.y, H.z]; }
          } else {
            const g = c.goal, dx = g[0] - c.p[0], dy = g[1] - c.p[1], dz = g[2] - c.p[2], d = Math.hypot(dx, dy, dz);
            const sp = Math.min(K.speed, d * 3 + 0.2), zig = Math.sin(clock * 9 + c.seedR * 20) * 0.35 * Math.min(1, d);
            const yaw = Math.atan2(dx, dz) + zig; turnTo(c, yaw, 10, dt);
            const hd = Math.hypot(dx, dz) || 1;
            // cruise a little above the flowers, drop onto the goal at the end
            const cruise = Math.max(g[1], groundAt(c.p[0], c.p[2]) + 0.9) * Math.min(1, d / 1.5) + g[1] * (1 - Math.min(1, d / 1.5));
            c.p[0] += Math.sin(c.yaw) * sp * dt * Math.min(1, hd / 0.05); c.p[2] += Math.cos(c.yaw) * sp * dt * Math.min(1, hd / 0.05);
            c.p[1] += (cruise - c.p[1]) * Math.min(1, dt * 4);
            c.amp = 1;
            if (d < 0.08) { if (c.state === 'home') { c.state = 'in'; c.t = 2 + rng() * 5; c.hidden = true; } else { c.state = 'sip'; c.t = 1.5 + rng() * 3; } }
          }
          c.phase += dt * Math.PI * 2 * (K.flap || 40) * (c.hidden ? 0 : 1); c.fold = 0; c.pitch = 0; c.roll = Math.sin(clock * 6 + c.i) * 0.15;
          speed = 0;
          break;
        }
        case 'glide': {
          const r = c.ring; r.a += r.w * dt * (K.speed / Math.max(6, r.r)) * 8;
          const tx = area.x + Math.cos(r.a) * r.r, tz = area.z + Math.sin(r.a) * r.r;
          turnTo(c, Math.atan2(tx - c.p[0], tz - c.p[2]), 1.5, dt); speed = K.speed;
          c.p[1] += (groundAt(c.p[0], c.p[2]) + c.h + Math.sin(clock * 0.3 + c.i) * 2 - c.p[1]) * dt;
          c.phase += dt * Math.PI * 2 * (K.flap || 0.5); c.amp = 0.45; c.roll = -r.w * 2.5; c.glow = 0.7 + 0.3 * Math.sin(clock * 1.5 + c.i);
          break;
        }
      }
      // move: along the facing (crabs: sideways)
      const side = move === 'scuttle';
      const dirx = side ? Math.cos(c.yaw) : Math.sin(c.yaw), dirz = side ? -Math.sin(c.yaw) : Math.cos(c.yaw);
      c.p[0] += dirx * speed * dt * (side && c.seedR > 0.5 ? -1 : 1); c.p[2] += dirz * speed * dt * (side && c.seedR > 0.5 ? -1 : 1);
      if (move !== 'swim' && move !== 'flutter' && move !== 'drift' && move !== 'swarm' && move !== 'glide' && move !== 'forage') c.p[1] = groundAt(c.p[0], c.p[2]) + (c.lift || 0);
      if (move === 'hop' && c.state !== 'hop') { /* stays */ }
      c.speed = speed;
    }
    return all;
  }
  return { kind, move, all, step, area, hive, flowers };
}
