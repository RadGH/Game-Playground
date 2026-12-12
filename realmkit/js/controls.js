// Realm Kit — the three ways to look at a realm, and the walker.
//
//   const ctl = createControls({ THREE, camera, realm, colliders, boxes, speeds, solids })
//     colliders(x, z, r) → [[x, z, radius]] (trunks, rocks); boxes(x, z, r) → [{ x, z, w, d, yaw, y0, y1, r?, under? }]
//     (W3 / S3: the towns' houses, walls and props, the bridges' parts — the walker steps round them)
//     speeds (R8, for games): the walker's { run, walk, swim, jump } in m/s (defaults WALKER_SPEEDS: 8.5 / 3.2 / 2.6 / 8.2);
//     ctl.setSpeeds({ run: 5.5 }) changes any of them later (a game's tuning panel), ctl.speeds reads them
//     solids (H2, Build Kit): a list (kept by reference: add to it later) of things to stand on and be stopped by, each
//     { surfaceAt(x, z, feetY, stepUp) → top | null, push(x, z, feetY, radius, height, stepUp) → [x, z] } — a game's
//     bases: floors, ramps, stairs and roofs are walked on, walls stop the walker (buildkit/js/base.js)
//   ctl.mode                     'fly' (god view) | 'top' (map view from above) | 'walk' (third person)
//   ctl.setMode(mode, at?)       at = [x, z] for 'walk' (where to put the traveller) or 'fly' / 'top' (where to look)
//   ctl.update(dt, input)        input from js/input.js: { move: [x, y] (y + = forward), lift (−1..1), look: [dx, dy] px,
//                                zoom (steps), jump, walk (hold to walk instead of run), boost }
//   ctl.walker                   { x, y, z, vy, yaw, speed, moving, grounded, air, swim, depth, turn }
//   ctl.groundUnder(x, z)        the drawn ground height
//   ctl.pick(ndcX, ndcY) → [x, y, z] | null    where a screen point meets the ground
//
// Fly: W/S forward/back along the view, A/D sideways, Q/E (or C/Space) down/up, Shift ×4; speed grows with height
// above the ground, so crossing 30 km takes seconds while skimming a ridge stays gentle.
// Top: W is north (up the screen); the wheel zooms; drag pans; the view tilts a little to show the relief.
// Walk: always running (hold Shift to walk); Space jumps; drag or the right stick turns the camera; the wheel zooms.
export const WALKER_SPEEDS = Object.freeze({ run: 8.5, walk: 3.2, swim: 2.6, jump: 8.2 });
const GRAVITY = 22, STEP_UP = 0.65;

export function createControls({ THREE, camera, realm, colliders = null, boxes = null, speeds = null, solids = null }) {
  const SP = { ...WALKER_SPEEDS };
  const setSpeeds = o => { for (const k of Object.keys(SP)) if (typeof o?.[k] === 'number' && o[k] > 0) SP[k] = o[k]; };
  setSpeeds(speeds);
  const ground = (x, z) => realm.groundAt(x, z);
  // W3: on a bridge the deck is the ground (when the feet are near it, not when swimming under it)
  const walkGround = (x, z) => {
    const g = realm.groundAt(x, z), d = realm.deckAt ? realm.deckAt(x, z) : null;
    let h = d !== null && d > g && W.y > d - 1.2 ? d : g;
    if (solids) for (const s of solids) { const t = s.surfaceAt(x, z, W.y, STEP_UP); if (t !== null && t > h) h = t; }
    return h;
  };
  const S = realm.size;
  const state = { mode: 'fly' };
  const fly = { yaw: 0, pitch: -0.18 };
  const top = { x: S / 2, z: S / 2, alt: 9000 };
  const W = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, speed: 0, moving: false, grounded: true, air: false, swim: 0, depth: 0, turn: 0, camYaw: 0, camPitch: -0.28, camDist: 7.5, vx: 0, vz: 0 };
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  function clampInside(p) { p.x = Math.max(-S * 0.5, Math.min(S * 1.5, p.x)); p.z = Math.max(-S * 0.5, Math.min(S * 1.5, p.z)); }
  function setMode(mode, at = null) {
    if (mode === 'walk') {
      const x = at ? at[0] : camera.position.x, z = at ? at[1] : camera.position.z;
      W.x = Math.max(4, Math.min(S - 4, x)); W.z = Math.max(4, Math.min(S - 4, z));
      W.y = ground(W.x, W.z); const w = realm.waterAt(W.x, W.z); if (w !== null && w > W.y) W.y = Math.max(W.y, w - 1.3);
      W.vy = 0; W.camYaw = state.mode === 'fly' ? fly.yaw : 0; W.yaw = W.camYaw; W.camPitch = -0.25;
    } else if (mode === 'top') {
      const x = at ? at[0] : camera.position.x, z = at ? at[1] : camera.position.z;
      top.x = x; top.z = z; top.alt = Math.max(top.alt, 1500);
    } else if (mode === 'fly' && state.mode === 'top') {
      // leave the map view low and looking ahead, over the spot that was in the middle
      const gy = realm.heightAt(top.x, top.z, 32);
      camera.position.set(top.x, Math.max(gy + 350, Math.min(top.alt, gy + 1600)), top.z + 900);
      fly.yaw = 0; fly.pitch = -0.32;
    } else if (mode === 'fly' && state.mode === 'walk') {
      camera.position.set(W.x - Math.sin(W.camYaw) * 30, W.y + 25, W.z + Math.cos(W.camYaw) * 30);
      fly.yaw = W.camYaw; fly.pitch = -0.25;
    }
    if (mode === 'fly' && at) { const gy = realm.heightAt(at[0], at[1], 32); camera.position.set(at[0], gy + 420, at[1] + 1400); fly.yaw = 0; fly.pitch = -0.22; }
    state.mode = mode;
  }

  function updateFly(dt, inp) {
    fly.yaw -= inp.look[0] * 0.0032; fly.pitch = Math.max(-1.5, Math.min(1.4, fly.pitch - inp.look[1] * 0.0032));
    const gy = realm.heightAt(camera.position.x, camera.position.z, 8);
    const above = Math.max(2, camera.position.y - Math.max(gy, 0));
    let speed = Math.max(12, Math.min(4000, above * 0.9)) * (inp.boost ? 4 : 1) * (inp.walk ? 0.25 : 1);
    fwd.set(-Math.sin(fly.yaw) * Math.cos(fly.pitch), Math.sin(fly.pitch), -Math.cos(fly.yaw) * Math.cos(fly.pitch));
    right.set(Math.cos(fly.yaw), 0, -Math.sin(fly.yaw));
    camera.position.addScaledVector(fwd, inp.move[1] * speed * dt).addScaledVector(right, inp.move[0] * speed * dt).addScaledVector(up, inp.lift * speed * dt);
    clampInside(camera.position);
    const g2 = realm.heightAt(camera.position.x, camera.position.z, 4);
    camera.position.y = Math.min(Math.max(camera.position.y, Math.max(g2, 0) + 2.5), 40000);
    camera.rotation.set(0, 0, 0); camera.rotation.order = 'YXZ'; camera.rotation.y = fly.yaw; camera.rotation.x = fly.pitch;
  }
  function updateTop(dt, inp) {
    if (inp.zoom) top.alt = Math.max(250, Math.min(70000, top.alt * Math.pow(1.15, inp.zoom)));
    const sp = top.alt * 0.9;
    top.x += (inp.move[0] * sp * dt) + inp.look[0] * -top.alt * 0.0012 * (inp.dragPan ? 1 : 0);
    top.z += (-inp.move[1] * sp * dt) + inp.look[1] * -top.alt * 0.0012 * (inp.dragPan ? 1 : 0);
    top.x = Math.max(-S * 0.3, Math.min(S * 1.3, top.x)); top.z = Math.max(-S * 0.3, Math.min(S * 1.3, top.z));
    const tilt = 0.28;                                         // a slight tilt shows the relief
    const gy = Math.max(0, realm.planH(top.x, top.z));
    camera.position.set(top.x, gy + top.alt, top.z + top.alt * Math.tan(tilt));
    camera.rotation.order = 'YXZ'; camera.rotation.set(-(Math.PI / 2 - tilt), 0, 0);
  }
  function updateWalk(dt, inp) {
    W.camYaw -= inp.look[0] * 0.004; W.camPitch = Math.max(-1.25, Math.min(0.6, W.camPitch - inp.look[1] * 0.003));
    if (inp.zoom) W.camDist = Math.max(2.5, Math.min(40, W.camDist * Math.pow(1.12, inp.zoom)));
    const mx = inp.move[0], my = inp.move[1], ml = Math.min(1, Math.hypot(mx, my));
    // the water here: wading slows, deep water swims
    const gy = walkGround(W.x, W.z);
    const wy = realm.waterAt(W.x, W.z);
    const depth = wy !== null ? Math.max(0, wy - gy) : 0;
    W.depth = depth;
    W.swim = depth > 1.3 ? 1 : depth > 0.05 ? depth / 1.3 : 0;
    const swimming = W.swim >= 1;
    const target = ml < 0.05 ? 0 : (swimming ? SP.swim : inp.walk ? SP.walk : SP.run * (depth > 0.3 ? 0.6 : 1)) * ml;
    let dirYaw = W.yaw;
    if (ml >= 0.05) {
      dirYaw = W.camYaw + Math.atan2(-mx, my);
      let d = dirYaw - W.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const turn = Math.max(-1, Math.min(1, d * 10 * dt));
      W.turn = turn / Math.max(dt, 1e-3); W.yaw += turn;
    } else W.turn = 0;
    const accel = W.grounded || swimming ? 18 : 4;
    const wantX = -Math.sin(dirYaw) * target, wantZ = -Math.cos(dirYaw) * target;
    W.vx += (wantX - W.vx) * Math.min(1, accel * dt); W.vz += (wantZ - W.vz) * Math.min(1, accel * dt);
    let nx = W.x + W.vx * dt, nz = W.z + W.vz * dt;
    nx = Math.max(2, Math.min(S - 2, nx)); nz = Math.max(2, Math.min(S - 2, nz));
    // tree trunks: step round them (pushed out along the line from the trunk)
    if (colliders) for (const [tx, tz, tr] of colliders(nx, nz, 2)) {
      const dx = nx - tx, dz = nz - tz, d = Math.hypot(dx, dz), need = tr + 0.4;
      if (d < need && d > 1e-4) { nx = tx + dx / d * need; nz = tz + dz / d * need; }
    }
    // W3: the towns' buildings and the bridges' parts (boxes turned by yaw; a few are posts): pushed out along the
    // shallower side; low things (kerbs, steps) are stepped over, parts under a deck are passed when on it
    if (boxes) for (const b of boxes(nx, nz, 2)) {
      if (b.under || b.y1 < W.y + STEP_UP || b.y0 > W.y + 1.7) continue;
      if (b.r) { const dx = nx - b.x, dz = nz - b.z, d = Math.hypot(dx, dz), need = b.r + 0.35; if (d < need && d > 1e-4) { nx = b.x + dx / d * need; nz = b.z + dz / d * need; } continue; }
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = nx - b.x, dz = nz - b.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c, hx = b.w / 2 + 0.35, hz = b.d / 2 + 0.35;
      if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
      let ox = lx, oz = lz;
      if (hx - Math.abs(lx) < hz - Math.abs(lz)) ox = Math.sign(lx || 1) * hx; else oz = Math.sign(lz || 1) * hz;
      nx = b.x + ox * c + oz * s; nz = b.z - ox * s + oz * c;
    }
    if (solids) for (const s of solids) [nx, nz] = s.push(nx, nz, W.y, 0.35, 1.7, STEP_UP);
    const ny = walkGround(nx, nz);
    // too steep to climb (a cliff): stop against it unless in the air above it
    const rise = ny - gy, run = Math.hypot(nx - W.x, nz - W.z);
    if (W.grounded && !swimming && rise > STEP_UP && run > 0 && rise / run > 1.6) { nx = W.x; nz = W.z; W.vx *= 0.2; W.vz *= 0.2; }
    else if (!W.grounded && W.y < ny - 0.2) { nx = W.x; nz = W.z; W.vx = 0; W.vz = 0; }
    W.x = nx; W.z = nz;
    const g2 = walkGround(W.x, W.z);
    if (swimming) {
      const sy = wy - 1.3;
      W.y += (sy - W.y) * Math.min(1, 6 * dt); W.vy = 0; W.grounded = false; W.air = false;
      if (inp.jump && depth < 1.8) { W.vy = SP.jump * 0.8; W.air = true; }
    } else {
      if (inp.jump && W.grounded) { W.vy = SP.jump; W.grounded = false; W.air = true; }
      W.vy -= GRAVITY * dt; W.y += W.vy * dt;
      if (W.y <= g2) {
        // follow the ground down gentle slopes while running (no little hops), land otherwise
        W.y = g2; W.vy = 0; W.grounded = true; W.air = false;
      } else if (W.grounded && W.y - g2 < 0.6 && W.vy <= 0) { W.y = g2; W.vy = 0; }
      else { W.grounded = false; W.air = true; }
    }
    W.speed = Math.hypot(W.vx, W.vz); W.moving = ml >= 0.05;
    // the camera: behind and above the traveller, never under the ground
    const head = W.y + 1.6;
    const cp = Math.cos(W.camPitch), sp = Math.sin(W.camPitch);
    let cx = W.x + Math.sin(W.camYaw) * cp * W.camDist, cz = W.z + Math.cos(W.camYaw) * cp * W.camDist, cy = head - sp * W.camDist;
    const cg = Math.max(ground(cx, cz), wy ?? -1e9) + 0.6;
    if (cy < cg) cy = cg;
    camera.position.set(cx, cy, cz);
    camera.lookAt(W.x, head, W.z);
  }

  const ray = new THREE.Raycaster();
  /** Where a screen point (−1..1) meets the ground: march along the ray on the broad shape, then refine. */
  function pick(nx, ny) {
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let prev = 0, step = 4;
    const above = t => o.y + d.y * t - Math.max(0, realm.heightAt(o.x + d.x * t, o.z + d.z * t, 16));
    if (above(0) < 0) return null;
    for (let t = step; t < 90000; t += step) {
      if (above(t) < 0) {
        let a = prev, b = t;
        for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (above(m) < 0) b = m; else a = m; }
        return [o.x + d.x * b, o.y + d.y * b, o.z + d.z * b];
      }
      prev = t; step = Math.min(250, step * 1.12);
    }
    return null;
  }
  return {
    get mode() { return state.mode; }, setMode, pick, walker: W, fly, top,
    setSpeeds, get speeds() { return { ...SP }; },
    groundUnder: ground,
    update(dt, inp) { if (state.mode === 'fly') updateFly(dt, inp); else if (state.mode === 'top') updateTop(dt, inp); else updateWalk(dt, inp); },
  };
}
