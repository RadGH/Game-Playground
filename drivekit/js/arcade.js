// Drive Kit — arcade: a light top-down car and helicopter with no physics engine (no Jolt). Pure and deterministic:
// same start + same inputs → the same path, byte for byte, in node or a page. For city games seen from above
// (Railbloom's "Take the wheel"), where Jolt's suspension would be wasted and the world is a grid of solid things.
//
//   import { createCar, createHeli, cameraYawFor } from '<playground>/drivekit/js/arcade.js';
//   const car = createCar({ x, z, yaw, ...sizes });         // sizes in YOUR units (Railbloom passes tiles; see below)
//   car.step(dt, { throttle, steer, boost }, world);        // fixed steps (1/60 s) — draw between two steps (lessons 28)
//   car.x, car.z, car.y, car.yaw, car.speed (signed, along the nose), car.vx, car.vz, car.onRoad, car.hit, car.bumps
//   const heli = createHeli({ x, z, yaw });
//   heli.step(dt, { throttle, steer, lift, boost }, world); heli.y, heli.floor, heli.low, heli.bank, heli.pitch, heli.clear
//
// Input: throttle −1..1 (forward / brake + reverse), steer −1..1 (+1 = turn RIGHT as seen from above with the nose up
// the screen), lift −1..1 (helicopter: climb / descend; it holds the height you leave it at), boost (bool).
// Heading: forward = (sin yaw, cos yaw) on the ground (three.js: rotation.y = yaw with +z the front); right =
// (−cos yaw, sin yaw). cameraYawFor(yaw) gives the yaw of a top-down rig whose screen north is (−sin, −cos) — Railbloom's
// view — so W / stick-up drives the nose straight up the screen (game-standards §1, lessons 26).
//
// The world adapter (all optional but groundAt):
//   groundAt(x, z)  → surface height to drive / hover on (a bridge deck, water surface for hovering)
//   solidAt(x, z)   → height ABOVE that surface of a solid thing standing there (a building, a dense wood), 0 = none
//   waterAt(x, z)   → true where a car may not go (a bridge tile is not water)
//   roadAt(x, z)    → 0 off road, else a road speed factor (1 = street; true counts as 1)
//   roughAt(x, z)   → 0..1 how rough off-road ground is (slows the car)
//   bounds          → [x0, z0, x1, z1] the vehicle stays inside
// Solid things must be wider than the car's sample spacing (≤ its width) — buildings, not posts.
//
// Guarantees (tests/arcade.test.mjs): a car is only ever moved or turned to a pose whose footprint is clear, so it never
// ends inside a solid thing or in water from any angle; it slides along walls (axis by axis) instead of sticking; one that
// finds itself inside something (a building grew under it) is moved to the nearest clear spot. A helicopter never sinks
// below the tallest thing under it, climbs early for what is ahead, and is walled by anything taller than its belly.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

/** Car defaults in tiles of 16 m (Railbloom): a ~7 m car drawn 1.5×, ~110 km/h on a street. */
export const CAR_DEFAULTS = {
  length: 0.42, width: 0.19, step: 0.05,
  maxSpeed: 1.9, offroadSpeed: 0.9, reverseSpeed: 0.7, accel: 2.4, brake: 5.5, coast: 0.8,
  turnRate: 2.7, turnFull: 0.5, grip: 10, offroadGrip: 5, driftGrip: 2.4, boost: 1.35, boostAccel: 1.5,
  bounce: 0.25, maxMove: 0.05, hover: false, hoverY: 0,
};
/** Helicopter defaults (tiles across, draw units up — Railbloom's are about the same size). */
export const HELI_DEFAULTS = {
  radius: 0.34, belly: 0.12,
  maxSpeed: 3.6, accel: 3.4, drag: 1.0, turnRate: 1.9, boost: 1.3,
  cruise: 2.0, lowClear: 0.32, minClear: 0.22, maxClear: 5.5, climbRate: 1.8, spring: 9, lookAhead: 0.7,
  maxBank: 0.42, maxPitch: 0.28, maxMove: 0.08,
};

/** Rig yaw for a top-down camera with screen north = (−sin yaw, −cos yaw) so the nose points up the screen. */
export function cameraYawFor(yaw) { return Math.atan2(-Math.sin(yaw), -Math.cos(yaw)); }
export const forwardOf = yaw => [Math.sin(yaw), Math.cos(yaw)];
export const rightOf = yaw => [-Math.cos(yaw), Math.sin(yaw)];

function inBounds(world, x, z) { const b = world.bounds; return !b || (x >= b[0] && z >= b[1] && x <= b[2] && z <= b[3]); }

// ---------------------------------------------------------------- the car
export function createCar(opts = {}) {
  const o = { ...CAR_DEFAULTS, ...opts };
  const car = {
    kind: 'car', o, x: o.x ?? 0, z: o.z ?? 0, y: 0, yaw: o.yaw ?? 0, vx: 0, vz: 0, speed: 0, slip: 0,
    onRoad: false, hit: 0, bumps: 0, blockedBy: null, steerAngle: 0, travelled: 0,
  };
  // footprint samples: along the length every ≤ width, three across
  const na = Math.max(2, Math.ceil(o.length / o.width)), SAMPLES = [];
  for (let a = 0; a <= na; a++) for (const b of [-1, 0, 1]) SAMPLES.push([(a / na) * 2 - 1, b]);

  /** What a pose at (x, z, yaw) runs into: null when clear, else 'edge' | 'water' | 'solid'. */
  function blockedAt(world, x, z, yaw) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx, hl = o.length / 2, hw = o.width / 2;
    for (const [a, b] of SAMPLES) {
      const px = x + fx * a * hl + rx * b * hw, pz = z + fz * a * hl + rz * b * hw;
      if (!inBounds(world, px, pz)) return 'edge';
      if (!o.hover && world.waterAt?.(px, pz)) return 'water';
      if ((world.solidAt?.(px, pz) || 0) > o.step) return 'solid';
    }
    return null;
  }
  /** Out of anything the car finds itself inside: the nearest clear spot on growing rings, any heading. */
  function unstick(world) {
    if (!blockedAt(world, car.x, car.z, car.yaw)) return false;
    for (let r = o.width * 0.5; r < 6; r += o.width * 0.5) {
      const n = Math.max(8, Math.ceil(r * 40));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = car.x + Math.cos(a) * r, z = car.z + Math.sin(a) * r;
        for (const dy of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) if (!blockedAt(world, x, z, car.yaw + dy)) { car.x = x; car.z = z; car.yaw += dy; car.vx = car.vz = 0; return true; }
      }
    }
    return false;
  }

  car.blockedAt = (world, x = car.x, z = car.z, yaw = car.yaw) => blockedAt(world, x, z, yaw);
  car.place = (world, x, z, yaw = car.yaw) => { car.x = x; car.z = z; car.yaw = yaw; car.vx = car.vz = 0; unstick(world); car.y = surfaceY(world); return car; };
  const surfaceY = world => (world.groundAt ? world.groundAt(car.x, car.z) : 0) + (o.hover ? o.hoverY : 0);

  car.step = (dt, input = {}, world = {}) => {
    const throttle = clamp(+input.throttle || 0, -1, 1), steer = clamp(+input.steer || 0, -1, 1), boost = !!input.boost;
    car.hit = 0; car.blockedBy = null;
    unstick(world);
    const road = world.roadAt ? +world.roadAt(car.x, car.z) || 0 : 0;
    const rough = world.roughAt ? clamp(+world.roughAt(car.x, car.z) || 0, 0, 1) : 0;
    car.onRoad = road > 0;
    const top = (road ? o.maxSpeed * road : o.offroadSpeed * (1 - 0.55 * rough)) * (boost ? o.boost : 1);

    // turn first (by how fast the nose moves), only to a clear pose
    let fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
    let fwd = car.vx * fx + car.vz * fz;
    const turnK = clamp(Math.abs(fwd) / o.turnFull, 0, 1) * Math.sign(fwd) * (1 - 0.3 * clamp(Math.abs(fwd) / (o.maxSpeed * 1.6), 0, 1));
    car.steerAngle = approach(car.steerAngle, steer * 0.5, dt * 4);
    const yaw2 = car.yaw - steer * o.turnRate * turnK * dt;
    if (yaw2 !== car.yaw && !blockedAt(world, car.x, car.z, yaw2)) car.yaw = yaw2;
    fx = Math.sin(car.yaw); fz = Math.cos(car.yaw);
    const rx = -fz, rz = fx;
    fwd = car.vx * fx + car.vz * fz;
    let side = car.vx * rx + car.vz * rz;

    // gas, brake, reverse, coasting
    if (throttle > 0) {
      if (fwd < -0.02) fwd = Math.min(0, fwd + o.brake * throttle * dt);
      else if (fwd < top) fwd = Math.min(top, fwd + o.accel * throttle * (boost ? o.boostAccel : 1) * dt);
    } else if (throttle < 0) {
      if (fwd > 0.02) fwd = Math.max(0, fwd + o.brake * throttle * dt);
      else fwd = Math.max(-o.reverseSpeed, fwd + o.accel * throttle * dt);
    } else fwd = approach(fwd * Math.exp(-o.coast * dt), 0, 0.15 * dt);
    if (fwd > top) fwd = Math.max(top, fwd - o.brake * 0.45 * dt);           // off the road: down to its speed
    if (fwd < -o.reverseSpeed) fwd = -o.reverseSpeed;
    // the tyres hold the side slip; boosting through a turn lets the tail swing out a little (a drift)
    const grip = boost && Math.abs(steer) > 0.3 && Math.abs(fwd) > o.offroadSpeed ? o.driftGrip : road ? o.grip : o.offroadGrip;
    side *= Math.exp(-grip * dt);
    car.vx = fx * fwd + rx * side; car.vz = fz * fwd + rz * side;

    // move in small pieces; a blocked piece slides along whichever axis is free, else bumps back
    const dx = car.vx * dt, dz = car.vz * dt, dist = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(dist / o.maxMove));
    const sx = dx / n, sz = dz / n;
    const x0 = car.x, z0 = car.z;
    for (let k = 0; k < n; k++) {
      const why = blockedAt(world, car.x + sx, car.z + sz, car.yaw);
      if (!why) { car.x += sx; car.z += sz; continue; }
      car.blockedBy = why;
      const impact = Math.hypot(car.vx, car.vz);
      const bx = blockedAt(world, car.x + sx, car.z, car.yaw), bz = blockedAt(world, car.x, car.z + sz, car.yaw);
      const keep = why === 'water' || why === 'edge' ? 0 : o.bounce;
      if (!bx && Math.abs(sx) >= Math.abs(sz) * 0.2) { car.x += sx; car.hit = Math.max(car.hit, Math.abs(car.vz)); car.vz *= -keep * 0.5; }
      else if (!bz && Math.abs(sz) >= Math.abs(sx) * 0.2) { car.z += sz; car.hit = Math.max(car.hit, Math.abs(car.vx)); car.vx *= -keep * 0.5; }
      else { car.hit = Math.max(car.hit, impact); car.vx *= -keep; car.vz *= -keep; break; }
    }
    if (car.hit > 0.45) car.bumps++;
    car.travelled += Math.hypot(car.x - x0, car.z - z0);
    car.speed = car.vx * Math.sin(car.yaw) + car.vz * Math.cos(car.yaw);
    car.slip = car.vx * -Math.cos(car.yaw) + car.vz * Math.sin(car.yaw);
    car.y = surfaceY(world);
    return car;
  };
  car.state = () => ({ x: car.x, z: car.z, y: car.y, yaw: car.yaw, vx: car.vx, vz: car.vz, speed: car.speed, bumps: car.bumps });
  return car;
}

// ---------------------------------------------------------------- the helicopter
export function createHeli(opts = {}) {
  const o = { ...HELI_DEFAULTS, ...opts };
  const h = {
    kind: 'heli', o, x: o.x ?? 0, z: o.z ?? 0, y: o.y ?? null, yaw: o.yaw ?? 0, vx: 0, vz: 0, vy: 0,
    clear: o.clear ?? o.cruise, floor: 0, shadowY: 0, low: false, bank: 0, pitch: 0, speed: 0, rotor: 0, hit: 0, blockedBy: null,
  };
  const RING = [[0, 0]];
  for (let k = 0; k < 8; k++) RING.push([Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);
  /** The tallest thing (ground, water, roofs) under a disc of the helicopter's size. */
  function floorAt(world, x, z) {
    let f = -Infinity;
    for (const [a, b] of RING) { const px = x + a * o.radius, pz = z + b * o.radius; const g = (world.groundAt ? world.groundAt(px, pz) : 0) + (world.solidAt?.(px, pz) || 0); if (g > f) f = g; }
    return f;
  }
  const pointTop = (world, x, z) => (world.groundAt ? world.groundAt(x, z) : 0) + (world.solidAt?.(x, z) || 0);
  h.floorAt = (world, x = h.x, z = h.z) => floorAt(world, x, z);
  h.place = (world, x, z, yaw = h.yaw, clear = h.clear) => { h.x = x; h.z = z; h.yaw = yaw; h.clear = clear; h.vx = h.vz = h.vy = 0; h.floor = floorAt(world, x, z); h.y = h.floor + clear; h.shadowY = pointTop(world, x, z); return h; };
  h.setClear = (v) => { h.clear = clamp(v, o.lowClear, o.maxClear); };

  h.step = (dt, input = {}, world = {}) => {
    const throttle = clamp(+input.throttle || 0, -1, 1), steer = clamp(+input.steer || 0, -1, 1), lift = clamp(+input.lift || 0, -1, 1), boost = !!input.boost;
    h.hit = 0; h.blockedBy = null;
    if (h.y == null) h.place(world, h.x, h.z, h.yaw);
    // turn on the spot (a helicopter does), push along the nose
    h.yaw -= steer * o.turnRate * dt;
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    const top = o.maxSpeed * (boost ? o.boost : 1);
    h.vx += fx * throttle * o.accel * (boost ? 1.3 : 1) * dt; h.vz += fz * throttle * o.accel * (boost ? 1.3 : 1) * dt;
    const k = Math.exp(-o.drag * dt * (throttle ? 0.6 : 1.6));
    h.vx *= k; h.vz *= k;
    let sp = Math.hypot(h.vx, h.vz);
    if (sp > top) { h.vx *= top / sp; h.vz *= top / sp; sp = top; }
    // height: a clearance over the tallest thing under it and just ahead; it holds the height it is left at
    h.clear = clamp(h.clear + lift * o.climbRate * dt, o.lowClear, o.maxClear);
    h.floor = floorAt(world, h.x, h.z);
    const ahead = floorAt(world, h.x + h.vx * o.lookAhead, h.z + h.vz * o.lookAhead);
    const want = Math.max(h.floor, ahead) + h.clear;
    h.vy += ((want - h.y) * o.spring - h.vy * 2 * Math.sqrt(o.spring)) * dt;
    h.y += h.vy * dt;
    if (h.y < h.floor + o.minClear) { h.y = h.floor + o.minClear; if (h.vy < 0) h.vy = 0; }
    // sideways: anything taller than the belly is a wall (it climbs over it next, as `ahead` sees it)
    const dx = h.vx * dt, dz = h.vz * dt, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / o.maxMove));
    const walled = (x, z) => !inBounds(world, x, z) ? 'edge' : floorAt(world, x, z) > h.y - o.belly ? 'solid' : null;
    for (let i = 0; i < n; i++) {
      const nx = h.x + dx / n, nz = h.z + dz / n, why = walled(nx, nz);
      if (!why) { h.x = nx; h.z = nz; continue; }
      h.blockedBy = why; h.hit = Math.max(h.hit, sp);
      if (!walled(nx, h.z)) { h.x = nx; h.vz *= 0.2; } else if (!walled(h.x, nz)) { h.z = nz; h.vx *= 0.2; } else { h.vx *= -0.2; h.vz *= -0.2; break; }
    }
    h.floor = floorAt(world, h.x, h.z);
    if (h.y < h.floor + o.minClear) h.y = h.floor + o.minClear;
    h.shadowY = pointTop(world, h.x, h.z);
    h.low = h.y - h.floor <= o.lowClear + 0.12;
    h.speed = Math.hypot(h.vx, h.vz);
    // looks: bank into the turn, nose down to go
    const fwd = h.vx * fx + h.vz * fz;
    h.bank = approach(h.bank, steer * o.maxBank * clamp(0.35 + h.speed / o.maxSpeed, 0, 1), dt * 1.8);
    h.pitch = approach(h.pitch, clamp(throttle * 0.6 + fwd / o.maxSpeed * 0.4, -1, 1) * o.maxPitch, dt * 1.2);
    h.rotor += dt * (22 + h.speed * 2);
    return h;
  };
  h.state = () => ({ x: h.x, z: h.z, y: h.y, yaw: h.yaw, vx: h.vx, vz: h.vz, vy: h.vy, clear: h.clear, bank: h.bank, pitch: h.pitch });
  return h;
}
