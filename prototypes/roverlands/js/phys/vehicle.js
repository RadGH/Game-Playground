// A wheeled vehicle on a Rapier rigid body: cast wheels, springs, a tyre model, mud, air control, bike balance.
//
//   const v = createVehicle(phys, def, { id, p: [x,y,z], yaw, local: true });
//   v.input = { throttle 0..1, brake 0..1, steer -1..1 (+1 = right), handbrake bool, boost bool, pitch -1..1, lean -1..1, flip bool }
//   v.setLocal(false)                 // someone else simulates it now: kinematic, moved by setRemote()
//   v.setRemote(p, q, vel, angvel)    // newest interpolated pose for a remote body (call every frame)
//   v.state()                         // { p, q, v, w, x } for the network (x = steer + per-wheel suspension and spin)
//   v.onImpact = (dv, info) => ...    // a sudden change of velocity (crash) this tick, m/s
//
// Frame: +z forward, +y up, +x the LEFT side (driver sits at +x). steer +1 turns right (negative yaw).
//
// Wheels are not colliders: each tick a sphere the size of the tyre is swept down from the top of its suspension
// travel. Where it stops IS where the tyre touches — so a tyre climbs onto a log or a kerb it meets with its front
// edge instead of a thin ray finding the ground under the hub and the tyre passing through the step.
//
// Tyre model (arcade, but from real ideas):
//   * load N from the spring; grip = tyre.grip x surface.grip x N.
//   * sideways: the force that would stop the contact sliding sideways THIS tick, capped by a slip curve that peaks at
//     a small slip angle and falls to `tyre.slide` x grip once the tyre is sliding — that fall is what makes a drift
//     hold instead of snapping back, and what lets the handbrake kick the tail out (rear grip x handbrakeRear).
//   * forward: engine (falls off toward top speed), brakes, rolling drag (surface.drag; mud is ~2.6x).
//   * both share one friction circle, so flooring it mid-corner on the rear wheels breaks them loose (power oversteer).
//   * soft surfaces sink the tyre (surface.sink) — the whole car settles into mud and ruts — and add drag.

import { G, GROUPS, DT } from './physics.js';
import { add, sub, scale, dot, cross, len, norm, madd, clamp, qrot, qrotInv, fromArr } from './vmath.js';

const UP = { x: 0, y: 1, z: 0 };
const DEFAULT_SURFACE = { id: 0, grip: 1, sink: 0, drag: 1, rut: 0.1 };

export function createVehicle(phys, def, { id = 0, p = [0, 2, 0], yaw = 0, local = true } = {}) {
  const { RAPIER, rw, world } = phys;
  const ch = def.chassis;
  const mass = def.mass;
  const com = fromArr(ch.com || [0, 0, 0]);
  const bodyDesc = (local ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.kinematicPositionBased())
    .setTranslation(p[0], p[1], p[2])
    .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
    .setCcdEnabled(true).setLinearDamping(def.linDamp ?? 0.05).setAngularDamping(def.angDamp ?? 0.4);
  const rb = rw.createRigidBody(bodyDesc);
  const self = { id, def, rb, local, kind: def.id };
  const info = { body: self };

  // Colliders: the chassis box carries ALL the mass (with a lowered centre and a slightly fattened inertia — real cars
  // keep their weight low and between the wheels; a plain box's inertia makes them twitchy), extra parts are massless.
  const inertiaScale = def.inertiaScale ?? 1.4;
  const ix = mass / 12 * ((2 * ch.hy) ** 2 + (2 * ch.hz) ** 2) * inertiaScale;
  const iy = mass / 12 * ((2 * ch.hx) ** 2 + (2 * ch.hz) ** 2) * inertiaScale;
  const iz = mass / 12 * ((2 * ch.hx) ** 2 + (2 * ch.hy) ** 2) * inertiaScale * (def.type === 'bike' ? 1.6 : 1);
  const colliders = [];
  const main = rw.createCollider(RAPIER.ColliderDesc.cuboid(ch.hx, ch.hy, ch.hz).setTranslation(...(ch.p || [0, 0, 0]))
    .setMassProperties(mass, com, { x: ix, y: iy, z: iz }, { x: 0, y: 0, z: 0, w: 1 })
    .setCollisionGroups(GROUPS.body).setFriction(0.5).setRestitution(0.05), rb);
  colliders.push(main);
  for (const part of def.parts || []) {
    let d;
    if (part.box) d = RAPIER.ColliderDesc.cuboid(...part.box);
    else if (part.ball) d = RAPIER.ColliderDesc.ball(part.ball);
    else if (part.cyl) d = RAPIER.ColliderDesc.cylinder(part.cyl[1] / 2, part.cyl[0]);
    if (!d) continue;
    d.setTranslation(...(part.p || [0, 0, 0])).setDensity(0).setCollisionGroups(GROUPS.body).setFriction(part.friction ?? 0.6);
    if (part.rot) d.setRotation(eulerQ(part.rot));
    colliders.push(rw.createCollider(d, rb));
  }
  for (const c of colliders) phys.tagCollider(c, info);
  // the space swept for smashable things ahead (physics.js smashAhead): the chassis box plus the wheels' reach
  self.smash = new RAPIER.Cuboid(ch.hx + 0.25, ch.hy + 0.25, ch.hz + 0.3);
  const offSmash = phys.addSmasher(self);

  // --- wheels ---------------------------------------------------------------------------------------------------
  const susp = def.susp;
  const wheels = def.wheels.map((w, i) => ({
    i, def: w, p: fromArr(w.p), r: w.r, comp: 0, compPrev: 0, ground: false, normal: UP, point: null, surface: DEFAULT_SURFACE,
    spin: 0, spinRate: 0, steer: 0, slip: 0, slide: 0, load: 0, hitInfo: null,
    side: w.p[0] > 0 ? 'L' : 'R', axle: Math.round(w.p[2] * 10),
    shape: new RAPIER.Ball(w.r * 0.92),
  }));
  const driven = wheels.filter(w => w.def.drive).length || 1;
  const pairs = [];   // anti-roll: wheels on the same axle
  for (const a of wheels) for (const b of wheels) if (a.i < b.i && a.axle === b.axle && a.side !== b.side) pairs.push([a, b]);

  const input = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false, pitch: 0, lean: 0, flip: false };
  self.input = input;
  self.wheels = wheels;
  self.colliders = colliders;
  self.steer = 0;
  self.driver = false;        // someone is in the driver seat (bikes balance only then)
  self.crashed = 0;           // seconds a bike stays down after a crash
  self.boostFuel = 1;
  self.upsideDownFor = 0;
  self.onImpact = null;
  self.onWheelContact = null; // (wheel, pointArr, normalArr, surface, slideAmount, dirArr) for tracks / dust
  let vPrev = null, remote = null;
  self.airTime = 0;

  function engineForce(vf) {
    const e = def.engine;
    const top = e.top * (input.boost && self.boostFuel > 0 && e.boost ? 1.25 : 1);
    if (input.throttle > 0.01) {
      if (vf > top) return 0;
      const f = e.force * (1 - 0.75 * clamp(vf / top, 0, 1) ** 2) * (input.boost && e.boost && self.boostFuel > 0 ? 1 + e.boost : 1);
      return f * input.throttle;
    }
    return 0;
  }

  // a parked vehicle that has settled goes to sleep: no casts, no forces, until someone gets in or something hits it
  // (Rapier wakes a sleeping body on contact by itself)
  let still = 0;
  function tick(dt) {
    if (!self.local) { tickRemote(dt); return; }
    if (!self.driver && self.crashed <= 0) {
      if (rb.isSleeping()) return;
      const lv0 = rb.linvel(), av0 = rb.angvel();
      if (Math.hypot(lv0.x, lv0.z) < 0.05 && Math.abs(lv0.y) < 0.12 && Math.hypot(av0.x, av0.y, av0.z) < 0.05 && wheels.every(w => w.ground)) {
        if ((still += dt) > 1.5) { rb.sleep(); still = 0; return; }
      } else still = 0;
    } else still = 0;
    const t = rb.translation(), q = rb.rotation();
    const lv = rb.linvel(), av = rb.angvel();
    const up = qrot(q, UP), fwd = qrot(q, { x: 0, y: 0, z: 1 });
    const worldCom = add(t, qrot(q, com));
    const speed = len(lv);
    const vfBody = dot(lv, fwd);

    // steering: smaller lock at speed so a flick at 25 m/s doesn't spin you
    const st = def.steer;
    const target = -input.steer * st.max * (1 - (st.speedFalloff ?? 0.6) * clamp(Math.abs(vfBody) / def.engine.top, 0, 1));
    self.steer += clamp(target - self.steer, -(st.rate ?? 3) * dt, (st.rate ?? 3) * dt);

    let grounded = 0;
    const travel = susp.travel;
    for (const w of wheels) {
      const anchor = add(t, qrot(q, { x: w.p.x, y: w.p.y + travel, z: w.p.z }));
      const down = scale(up, -1);
      const hit = rw.castShape(anchor, q, down, w.shape, 0, travel + 0.05, true, undefined, GROUPS.wheel, undefined, rb);
      w.compPrev = w.comp;
      if (hit) {
        const toi = hit.time_of_impact ?? hit.timeOfImpact;
        const n = norm(hit.normal1 ? { x: -hit.normal2.x, y: -hit.normal2.y, z: -hit.normal2.z } : up);
        const centre = madd(anchor, down, toi);
        w.ground = true; grounded++;
        w.normal = dot(n, up) > 0.2 ? n : up;
        w.point = madd(centre, w.normal, -w.r);
        const hi = phys.infoOf(hit.collider);
        w.hitInfo = hi;
        w.surface = hi?.kind === 'terrain' || !hi ? (world.surfaceAt ? world.surfaceAt(w.point.x, w.point.z) : DEFAULT_SURFACE) : (hi.obj?.surface ?? ROADISH);
        // a tyre sinks into soft ground: the hub rides lower, and the car settles into the mud
        const sink = (w.surface.sink || 0);
        w.comp = clamp(travel - toi + 0.05 - sink, 0, travel + 0.1);
      } else {
        w.ground = false; w.comp = 0; w.point = null; w.hitInfo = null;
      }
      w.steer = w.def.steer ? self.steer * w.def.steer : 0;
    }

    // anti-roll bars: share load across an axle so a car doesn't lean like a boat
    const ar = susp.antiRoll ?? susp.k * 0.35;
    const arForce = new Map();
    for (const [a, b] of pairs) {
      const d = (a.comp - b.comp) * ar;
      arForce.set(a, (arForce.get(a) || 0) + d); arForce.set(b, (arForce.get(b) || 0) - d);
    }

    const g = 9.81;
    const perWheelMass = mass / Math.max(1, grounded);
    for (const w of wheels) {
      if (!w.ground) {
        // spinning in the air: a driven wheel revs up with the throttle, others slow down
        w.spinRate += ((w.def.drive && input.throttle > 0 ? def.engine.top / w.r : 0) - w.spinRate) * dt * 2;
        w.spin += w.spinRate * dt;
        w.load = 0; w.slide = 0;
        continue;
      }
      const cv = (w.comp - w.compPrev) / dt;
      let Fs = susp.k * w.comp + susp.damp * cv + (arForce.get(w) || 0);
      if (w.comp > travel * 0.92) Fs += (w.comp - travel * 0.92) * susp.k * 6;    // bump stop
      Fs = Math.max(0, Fs);
      w.load = Fs;
      const at = w.point;
      rb.applyImpulseAtPoint(scale(up, Fs * dt), at, true);

      // contact frame
      const n = w.normal;
      const steerQ = { x: up.x * Math.sin(w.steer / 2), y: up.y * Math.sin(w.steer / 2), z: up.z * Math.sin(w.steer / 2), w: Math.cos(w.steer / 2) };
      let f = qrot(steerQ, fwd);
      f = norm(madd(f, n, -dot(f, n)));
      const s = norm(cross(n, f));     // points to the wheel's left
      const r = sub(at, worldCom);
      const pv = add(lv, cross(av, r));
      // the ground under us may itself be moving (a truck bed, a trailer)
      const gb = w.hitInfo?.body;
      const groundV = gb && gb.rb && gb !== self ? pointVel(gb.rb, at) : null;
      const rel = groundV ? sub(pv, groundV) : pv;
      const vf = dot(rel, f), vs = dot(rel, s);

      const surf = w.surface;
      const mu = (def.tyre.grip ?? 1.5) * (surf.grip ?? 1);
      const N = Math.max(Fs, 0);
      const maxF = mu * N;

      // forward force
      let Fx = 0;
      const rear = !w.def.steer;
      const handLocked = input.handbrake && (w.def.hand ?? rear);
      if (w.def.drive) {
        Fx += engineForce(vf) / driven;
        // brake doubles as reverse once nearly stopped (the way every arcade car works)
        if (input.brake > 0.01 && vf < 1.0) Fx -= def.engine.force * 0.6 * input.brake * (vf > -def.engine.reverse ? 1 : 0) / driven;
      }
      // brake against the way we are rolling: forwards, or backwards faster than the car can reverse (after a spin)
      if (input.brake > 0.01 && (vf > 1.0 || vf < -def.engine.reverse * 1.1)) Fx -= Math.sign(vf) * maxF * 0.9 * input.brake * (w.def.brake ?? 1);
      if (input.throttle > 0.01 && vf < -1.0) Fx += maxF * 0.8 * input.throttle;        // pressing gas while rolling back brakes
      // rolling drag: soft ground holds you back, hard roads barely
      Fx -= vf * N * (0.001 + 0.008 * Math.max(0, (surf.drag ?? 1) - 1)) + Math.sign(vf) * Math.min(Math.abs(vf) * 50, N * 0.012 * (surf.drag ?? 1));
      if (handLocked) Fx = -Math.sign(vf) * Math.min(Math.abs(vf) * perWheelMass / dt, maxF * 0.75);
      // coasting with no input: a gentle engine brake so a parked car on a slope eventually stops
      if (input.throttle < 0.01 && input.brake < 0.01 && Math.abs(vf) < 1.5 && !self.driver) Fx -= vf * perWheelMass / dt * 0.25;

      // sideways force
      const slipAngle = Math.atan2(Math.abs(vs), Math.abs(vf) + 0.8);
      const peak = def.tyre.peak ?? 0.16;
      const slideK = handLocked ? (def.tyre.handbrakeRear ?? 0.35) : (def.tyre.slide ?? 0.72);
      const curve = handLocked ? slideK : slipAngle < peak ? 0.6 + 0.4 * (slipAngle / peak) : Math.max(slideK, 1 - (slipAngle - peak) * 2.5);
      const stopSide = -vs * perWheelMass / dt * (def.tyre.stiff ?? 0.85);
      let Fy = clamp(stopSide, -maxF * curve, maxF * curve);
      // friction circle
      const tot = Math.hypot(Fx, Fy);
      if (tot > maxF && tot > 0) { Fx *= maxF / tot; Fy *= maxF / tot; }
      w.slide = clamp(Math.abs(vs) / 6 + (handLocked ? 0.5 : 0) + (Math.abs(Fx) > maxF * 0.95 && w.def.drive && input.throttle > 0.5 ? 0.4 : 0), 0, 1);
      w.slip = slipAngle;

      // apply raised toward the centre of mass: real cars roll less than a box would (roll centre)
      const rc = def.tyre.rollCenter ?? 0.45;
      const apply = add(at, scale(sub(worldCom, at), 0)) ;
      const lift = scale(up, dot(sub(worldCom, at), up) * rc);
      rb.applyImpulseAtPoint(scale(add(scale(f, Fx), scale(s, Fy)), dt), add(apply, lift), true);

      // visuals
      w.spinRate = handLocked ? 0 : vf / w.r;
      if (w.def.drive && input.throttle > 0.6 && Math.abs(Fx) >= maxF * 0.95) w.spinRate += 8;   // wheelspin
      w.spin += w.spinRate * dt;
      if (self.onWheelContact) self.onWheelContact(w, [at.x, at.y, at.z], [n.x, n.y, n.z], surf, w.slide, [f.x, f.y, f.z], Math.abs(vf));
    }

    // ground reaction on what we're standing on (a car on a trailer bed pushes the trailer down)
    for (const w of wheels) {
      const gb = w.ground && w.hitInfo?.body;
      if (gb && gb !== self && gb.local && gb.rb) gb.rb.applyImpulseAtPoint(scale(up, -w.load * dt), w.point, true);
    }

    // air: steer the car's attitude like the old arcade jeeps — pitch with gas/brake, yaw with steer, lean with roll
    const air = def.air || {};
    if (grounded === 0) {
      self.airTime += dt;
      const right = qrot(q, { x: -1, y: 0, z: 0 });
      const k = (air.control ?? 0.6) * mass;
      const pitch = (input.pitch || (input.throttle - input.brake)) * k;
      const yaw = -input.steer * k * 0.6;
      const roll = (input.lean || 0) * k * 0.8;
      rb.applyTorqueImpulse(scale(add(add(scale(right, pitch), scale(up, yaw)), scale(fwd, roll)), dt), true);
      // a little damping on the spin so it lands readable
      rb.setAngvel(scale(av, 1 - (air.damp ?? 0.6) * dt), true);
    } else self.airTime = 0;

    // downforce grows with speed: keeps a fast car planted over crests
    if (grounded > 0 && def.downforce) rb.applyImpulse(scale(up, -def.downforce * speed * speed * dt), true);

    // boost (rocket car, buggy nitro)
    if (input.boost && def.engine.boost && self.boostFuel > 0 && def.engine.boostThrust) {
      rb.applyImpulse(scale(fwd, def.engine.boostThrust * dt), true);
      self.boostFuel = Math.max(0, self.boostFuel - dt / (def.engine.boostSecs ?? 4));
    } else self.boostFuel = Math.min(1, self.boostFuel + dt / (def.engine.boostRefill ?? 6));

    // two-wheelers stay up while someone rides them: lean into the turn the way a real rider does
    if (def.type === 'bike') balanceBike(dt, q, lv, av, fwd, up, grounded);

    // upside down: the old trick — hold jump (flip) to roll it back on its wheels
    if (up.y < 0.3 && speed < 3) self.upsideDownFor += dt; else self.upsideDownFor = 0;
    if (input.flip && self.upsideDownFor > 0.6 && def.type !== 'bike') {
      const side = qrot(q, { x: 1, y: 0, z: 0 });
      const axis = norm(cross(up, UP));
      const amt = len(cross(up, UP)) < 0.05 ? side : axis;
      rb.applyImpulse({ x: 0, y: mass * 3.5 * dt * 2, z: 0 }, true);
      rb.applyTorqueImpulse(scale(amt, mass * 5 * dt), true);
    }

    // crashes: compare this tick's velocity change with what gravity alone would do
    const v = rb.linvel();
    if (vPrev) {
      const dv = Math.hypot(v.x - vPrev.x, v.y - vPrev.y + g * dt, v.z - vPrev.z);
      if (dv > 4 && self.onImpact) self.onImpact(dv, { from: vPrev, to: { x: v.x, y: v.y, z: v.z }, upright: up.y });
    }
    vPrev = { x: v.x, y: v.y, z: v.z };
  }

  function balanceBike(dt, q, lv, av, fwd, up, grounded) {
    if (self.crashed > 0) { self.crashed -= dt; return; }
    const parked = !self.driver;
    // roll = angle of the bike's up from the plane containing world-up and forward
    const right = norm(cross(fwd, UP));
    const roll = Math.asin(clamp(dot(up, right), -1, 1));     // + = leaning right
    const yawRate = dot(av, UP);
    const vf = dot(lv, fwd);
    // the lean a real bike needs to carry this turn: tan(lean) = v * yawRate / g
    let target = parked ? 0 : Math.atan(clamp(-vf * yawRate / 9.81, -1.1, 1.1));
    if (!parked && grounded === 0) target = -(input.lean || 0) * 0.5;
    const rollRate = dot(av, fwd);
    // a fork's trail steers a real bike back into line: hold the yaw rate the bars ask for, so hard braking or a
    // bump can't swap the ends
    if (grounded > 0) {
      const wb = Math.abs(def.wheels[0].p[2] - def.wheels[1].p[2]) || 1.4;
      const want = vf * Math.tan(self.steer) / wb;
      rb.applyTorqueImpulse(scale(UP, (want - yawRate) * def.mass * (def.yawHold ?? 1.2) * dt * 60 * 0.05), true);
    }
    const kp = (parked ? 0.6 : 1) * def.mass * 14, kd = def.mass * 2.4;
    const tau = kp * (target - roll) - kd * rollRate;
    if (grounded > 0 || !parked) rb.applyTorqueImpulse(scale(fwd, tau * dt), true);
    // wheelie / stoppie with lean (shift / pitch) when on the back wheel
    if (!parked && input.pitch && grounded > 0) rb.applyTorqueImpulse(scale(right, -input.pitch * def.mass * 2.2 * dt), true);
    // too far over: the rider loses it
    if (!parked && Math.abs(roll) > 1.15) { self.crashed = 2.5; if (self.onImpact) self.onImpact(99, { fell: true, upright: up.y }); }
  }

  // --- remote bodies: moved to the interpolated pose; their velocity still pushes whatever they hit -----------------
  function tickRemote() {
    if (!remote) return;
    rb.setNextKinematicTranslation(remote.p);
    rb.setNextKinematicRotation(remote.q);
  }
  self.setRemote = (p, q, vel, w) => {
    remote = { p: { x: p[0], y: p[1], z: p[2] }, q: { x: q[0], y: q[1], z: q[2], w: q[3] }, v: vel, w };
  };
  self.setLocal = (on) => {
    if (on === self.local) return;
    self.local = on;
    if (on) {
      rb.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      if (remote?.v) rb.setLinvel({ x: remote.v[0], y: remote.v[1], z: remote.v[2] }, true);
      if (remote?.w) rb.setAngvel({ x: remote.w[0], y: remote.w[1], z: remote.w[2] }, true);
      vPrev = null;
    } else {
      rb.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      remote = null;
    }
  };
  self.state = () => {
    const t = rb.translation(), q = rb.rotation(), lv = rb.linvel(), av = rb.angvel();
    const x = [r3(self.steer)];
    for (const w of wheels) x.push(r3(w.comp), r3(w.spin % (Math.PI * 2)));
    return { p: [r3(t.x), r3(t.y), r3(t.z)], q: [r4(q.x), r4(q.y), r4(q.z), r4(q.w)], v: [r3(lv.x), r3(lv.y), r3(lv.z)], w: [r3(av.x), r3(av.y), r3(av.z)], x };
  };
  /** A remote body's extras (steer, suspension, spin) so its wheels draw right. */
  self.applyExtras = (x) => {
    if (!x) return;
    self.steer = x[0] || 0;
    wheels.forEach((w, i) => { w.comp = x[1 + i * 2] ?? w.comp; w.spin = x[2 + i * 2] ?? w.spin; w.steer = w.def.steer ? self.steer * w.def.steer : 0; });
  };
  self.wake = () => rb.wakeUp();
  self.applyBump = (j, at) => { if (self.local) rb.applyImpulseAtPoint({ x: j[0], y: j[1], z: j[2] }, { x: at[0], y: at[1], z: at[2] }, true); };
  self.teleport = (p, yaw = 0) => {
    rb.setTranslation({ x: p[0], y: p[1], z: p[2] }, true);
    rb.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    vPrev = null;
  };
  /** World position of a point given in the vehicle's frame. */
  self.toWorld = (lp) => { const t = rb.translation(), q = rb.rotation(); return add(t, qrot(q, lp)); };
  self.toLocal = (wp) => { const t = rb.translation(), q = rb.rotation(); return qrotInv(q, sub(wp, t)); };
  self.speed = () => len(rb.linvel());
  self.forwardSpeed = () => dot(rb.linvel(), qrot(rb.rotation(), { x: 0, y: 0, z: 1 }));
  self.grounded = () => wheels.some(w => w.ground);
  self.dispose = () => { for (const c of colliders) phys.untagCollider(c); off(); offSmash(); rw.removeRigidBody(rb); };
  const off = phys.onTick(tick);
  return self;
}

const ROADISH = { id: 7, grip: 1.1, sink: 0, drag: 0.9, rut: 0 };
const r3 = v => Math.round(v * 1000) / 1000;
const r4 = v => Math.round(v * 10000) / 10000;
function pointVel(rb, at) {
  const t = rb.translation(), lv = rb.linvel(), av = rb.angvel();
  return add(lv, cross(av, sub(at, t)));
}
function eulerQ([x, y, z]) {
  const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2);
  return { x: sx * cy * cz + cx * sy * sz, y: cx * sy * cz - sx * cy * sz, z: cx * cy * sz + sx * sy * cz, w: cx * cy * cz - sx * sy * sz };
}
export { pointVel };
