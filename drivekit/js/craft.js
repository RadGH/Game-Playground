// Drive Kit — CRAFT (follow-up F4, 2026-12-16): Vehicle Kit's rowboat, canoe and log raft on water and its cargo sled on
// snow, on Jolt Physics without a wheeled controller. Owner: "add water and snow so the rowboat, canoe and log raft can be
// driven on water and the cargo sled on snow … sensible boat physics in the Jolt setup: buoyancy, drag, paddle / oar
// thrust, and no driving onto land beyond beaching".
//
//   const c = createCraft(world, def, spec, { at, yaw, ground, surface })   def = data/craft.json row
//   the same face as createVehicle (vehicle.js): drive(), prePhysics(), read(), tune(), place(), setExtraMass(), dispose()
//   + c.setRiders(n) (75 kg each), read() adds { afloat 0..1, aground, depth, stroke (radians: the oars' / paddle's phase),
//     grounded (sled), surface (sled: what is under the runners) }
//
// A BOAT, every physics step:
//   buoyancy   float points spread over its bottom (def.float: length × beam × fill, a grid of points), each pushed up by
//              the water it displaces, ρ·g·A·h (h = how deep the point is under the host's water surface, up to the hull's
//              height), at the point — so it sits level, rights itself and pitches on a slope of water; each point is
//              damped in the water by its own vertical speed (no endless bobbing)
//   drag       along the hull (small) and across it (large: the keel) — it goes the way it points; turning is damped too.
//              All in proportion to how much of it is in the water (afloat 0..1)
//   thrust     the rower's / paddler's / poler's strokes: pulses at the stroke rate, the average def.drive.thrust newtons;
//              backing water is weaker; a raft's pole needs the bottom (deeper than poleDepth: the sweep, deepShare of it)
//   turning    a yaw torque from the steer input, stronger with speed (turnAtRest share when still)
//   beaching   the thrust fades with `afloat`, so a boat runs up the shore until it grounds, then stops: its hull is a solid
//              box that rests on the lake bed (no driving onto land); back it off while its stern still floats
// THE SLED: runners on snow — the body slides on almost no friction (Jolt's contact) plus the runners' own rules here:
//   glide (snow.glide × weight against the way it moves), bite (sideways speed taken away up to snow.bite × weight — it
//   carves where it points), kick (def.drive.kick m/s² in pulses up to topSpeed), brake (the foot dragged: S while moving),
//   back (walking it backwards slowly), steering a yaw rate that grows with speed; off the snow (grass, gravel, dirt …)
//   it grinds (snow.grind × weight): it stops within a few metres.
const RHO = 1000, RIDER = 75;

export function createCraft(world, def, spec, { at = [0, 0, 0], yaw = 0, ground, surface = null } = {}) {
  const { J, bi } = world;
  const isBoat = def.craft === 'boat';
  let body = null, extraMass = 0, riders = 1, phase = 0, strokeRate = 0;
  const input = { throttle: 0, steer: 0, brake: 0, handbrake: 1 };
  const last = { afloat: 0, aground: false, depth: 0, grounded: false, surface: null };
  const tv = new J.Vec3(0, 0, 0), tr = new J.RVec3(0, 0, 0);

  // ---- the float points (model frame) and their share of the bottom
  let floats = [];
  function makeFloats() {
    const F = def.float; if (!F) { floats = []; return; }
    const [nz, nx] = F.points, out = [], c = F.centre || 0;
    for (let i = 0; i < nz; i++) for (let k = 0; k < nx; k++) {
      const z = c + (nz > 1 ? (i / (nz - 1) - 0.5) : 0) * F.length * 0.86, x = (nx > 1 ? (k / (nx - 1) - 0.5) : 0) * F.beam * 0.8;
      out.push([x, F.keel, z]);
    }
    floats = out;
  }
  const area = () => def.float.length * def.float.beam * def.float.fill / floats.length;
  const mass = () => def.body.mass + extraMass + riders * RIDER;

  function build(pos, q, lin = [0, 0, 0], ang = [0, 0, 0]) {
    makeFloats();
    const B = def.body, comp = new J.StaticCompoundShapeSettings(), qi = new J.Quat(0, 0, 0, 1);
    let vol = 0, cx = 0, cy = 0, cz = 0;
    for (const h of B.hull) {
      const hv = new J.Vec3(...h.half), p = new J.Vec3(...h.at);
      comp.AddShape(p, qi, new J.BoxShapeSettings(hv, 0.04), 0);
      J.destroy(hv); J.destroy(p);
      const v = h.half[0] * h.half[1] * h.half[2]; vol += v; cx += h.at[0] * v; cy += h.at[1] * v; cz += h.at[2] * v;
    }
    const off = new J.Vec3(B.com[0] - cx / vol, B.com[1] - cy / vol, B.com[2] - cz / vol);
    const shape = new J.OffsetCenterOfMassShapeSettings(off, comp).Create().Get();
    J.destroy(off);
    const lp = world.toLocal(pos), rp = new J.RVec3(lp[0], lp[1], lp[2]), rq = new J.Quat(q[0], q[1], q[2], q[3]);
    const cs = new J.BodyCreationSettings(shape, rp, rq, J.EMotionType_Dynamic, 1);
    cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
    cs.mMassPropertiesOverride.mMass = mass();
    cs.mFriction = B.friction ?? 0.5; cs.mRestitution = 0;
    cs.mLinearDamping = 0.02; cs.mAngularDamping = isBoat ? 0.3 : 0.1;
    cs.mMotionQuality = J.EMotionQuality_LinearCast;
    // a flat bottom sliding over the ground's triangles catches on their inner edges (it stuck at 0.1 m/s): Jolt's fix
    cs.mEnhancedInternalEdgeRemoval = true;
    body = bi.CreateBody(cs);
    J.destroy(cs); J.destroy(rp); J.destroy(rq); J.destroy(qi);
    body.userData = 'vehicle';
    bi.AddBody(body.GetID(), J.EActivation_Activate);
    world.bodies.add(body);
    const lv = new J.Vec3(...lin), av = new J.Vec3(...ang); bi.SetLinearAndAngularVelocity(body.GetID(), lv, av); J.destroy(lv); J.destroy(av);
  }
  const structural = d => JSON.stringify([d.body.hull, d.body.com, d.body.friction]);
  let applied = null;
  const yq = y => [0, Math.sin(y / 2), 0, Math.cos(y / 2)];
  build(at, yq(yaw)); applied = structural(def);

  // ---- helpers on the body's pose this step
  const rot = (q, v) => {
    const [x, y, z, w] = q, [vx, vy, vz] = v, tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
  };
  function pose() {
    const p = body.GetPosition(), r = body.GetRotation(), v = body.GetLinearVelocity(), w = body.GetAngularVelocity(), c = body.GetCenterOfMassPosition();
    return { pos: [p.GetX(), p.GetY(), p.GetZ()], com: [c.GetX(), c.GetY(), c.GetZ()], q: [r.GetX(), r.GetY(), r.GetZ(), r.GetW()], v: [v.GetX(), v.GetY(), v.GetZ()], w: [w.GetX(), w.GetY(), w.GetZ()] };
  }
  // (F3: forces never wake a resting craft by themselves — a moored boat or a parked sled sleeps until it is driven or hit)
  let wake = J.EActivation_Activate;
  function force(f, atLocal = null) {
    tv.Set(f[0], f[1], f[2]);
    if (atLocal) { tr.Set(atLocal[0], atLocal[1], atLocal[2]); bi.AddForce(body.GetID(), tv, tr, wake); }
    else bi.AddForce(body.GetID(), tv, wake);
  }
  function torqueY(t) { tv.Set(0, t, 0); bi.AddTorque(body.GetID(), tv, wake); }
  /** the stroke's push 0..: an average of 1 over a stroke, peaking mid-pull (oars, paddle, pole, kick) */
  const pulse = k => (1 - k) + k * Math.PI * Math.max(0, Math.sin(phase));

  function boatStep(P, h) {
    const F = def.float, Wt = def.water, D = def.drive, g = -world.gravity, A = area();
    let sub = 0, wetPts = 0, depthSum = 0;
    for (const m of floats) {
      const r = rot(P.q, m), wl = [P.pos[0] + r[0], P.pos[1] + r[1], P.pos[2] + r[2]], ww = world.toWorld(wl);
      const s = ground.waterAt?.(ww[0], ww[2]);
      if (s == null) continue;
      const d = Math.min(F.height, s - ww[1]);
      depthSum += Math.max(0, s - ground.heightAt(ww[0], ww[2]));
      if (d <= 0) continue;
      // the point's own velocity (v + ω × r from the centre of mass)
      const rc = [wl[0] - P.com[0], wl[1] - P.com[1], wl[2] - P.com[2]];
      const vy = P.v[1] + (P.w[2] * rc[0] - P.w[0] * rc[2]);
      force([0, RHO * g * A * d - F.damping * A * vy, 0], wl);
      sub += d; wetPts++;
    }
    const draft = mass() / (RHO * A * floats.length);
    const afloat = Math.min(1, sub / Math.max(1e-3, floats.length * draft));
    last.afloat = afloat; last.depth = depthSum / floats.length;
    // along / across the hull, flat
    const f0 = rot(P.q, [0, 0, 1]), fl = Math.hypot(f0[0], f0[2]) || 1, fx = f0[0] / fl, fz = f0[2] / fl, lx = fz, lz = -fx;
    const vf = P.v[0] * fx + P.v[2] * fz, vs = P.v[0] * lx + P.v[2] * lz, wy = P.w[1];
    const k = afloat;
    const Ff = -(Wt.dragForward * vf * Math.abs(vf) + Wt.dragForwardLinear * vf) * k, Fs = -(Wt.dragSide * vs * Math.abs(vs) + Wt.dragSideLinear * vs) * k;
    // the stroke: phase runs at the stroke rate while pulling; a raft's pole needs the bottom
    const thr = Math.max(-1, Math.min(1, input.throttle || 0));
    strokeRate = Math.abs(thr) > 0.02 ? D.rate * (0.55 + 0.45 * Math.abs(thr)) : Math.abs(input.steer || 0) > 0.1 ? D.rate * 0.5 : 0;
    phase += strokeRate / 60 * 2 * Math.PI * h * (thr < 0 ? -1 : 1);
    let push = thr >= 0 ? thr * D.thrust : thr * D.thrust * D.reverse;
    if (D.style === 'pole' && last.depth > D.poleDepth) push *= D.deepShare;
    const wetPush = Math.max(0, Math.min(1, (afloat - 0.25) / 0.45));       // beaching: no push once it is out of the water
    const T = push * pulse(D.pulse) * wetPush;
    force([(Ff + T) * fx + Fs * lx, 0, (Ff + T) * fz + Fs * lz]);
    // turning: a torque growing with speed (+ steer = right = a negative turn about +y); the water damps it
    const st = Math.max(-1, Math.min(1, input.steer || 0)), sp = Math.min(1, Math.abs(vf) / (D.topSpeed || 2.5));
    const dir = vf < -0.2 ? -1 : 1;
    const turn = -st * D.turn * (D.turnAtRest + (1 - D.turnAtRest) * sp) * dir * wetPush;
    torqueY(turn - (Wt.dragTurn * wy * Math.abs(wy) + Wt.dragTurnLinear * wy) * Math.max(0.15, k));
    // water damps a roll or a pitch
    if (k > 0.05) { tv.Set(-P.w[0] * 60 * k * mass() / 100, 0, -P.w[2] * 60 * k * mass() / 100); bi.AddTorque(body.GetID(), tv, wake); }
    last.aground = afloat < 0.75 && last.depth < 0.4;     // (the bow up on the shore: part of the hull out of the water, the bed close under it)
  }

  function sledStep(P, h) {
    const S = def.snow, D = def.drive, g = -world.gravity, m = mass();
    const ww = world.toWorld(P.pos), gy = ground.heightAt(ww[0], ww[2]), up = rot(P.q, [0, 1, 0]);
    const grounded = ww[1] - gy < 0.3 && up[1] > 0.6;
    last.grounded = grounded;
    const surf = surface ? surface(ww[0], ww[2]) : 'snow';
    last.surface = surf;
    const thr = Math.max(-1, Math.min(1, input.throttle || 0));
    strokeRate = grounded && thr > 0.02 ? D.rate * (0.6 + 0.4 * thr) : 0;
    phase += strokeRate / 60 * 2 * Math.PI * h;
    if (!grounded) return;
    const f0 = rot(P.q, [0, 0, 1]), fl = Math.hypot(f0[0], f0[2]) || 1, fx = f0[0] / fl, fz = f0[2] / fl, lx = fz, lz = -fx;
    const vf = P.v[0] * fx + P.v[2] * fz, vs = P.v[0] * lx + P.v[2] * lz, wy = P.w[1];
    const onSnow = surf === 'snow' || surf === 'ice';
    // the runners: glide forward (snow: a little; off it: grinding), bite sideways (carves where it points)
    const fric = (onSnow ? S.glide : S.grind) * m * g, slow = Math.min(1, Math.abs(vf) / 0.25);
    let Ff = -Math.sign(vf) * fric * slow;
    const Fs = -Math.max(-S.bite * m * g, Math.min(S.bite * m * g, vs * m * 10));
    // the driver: kicks it along (pulses), drags a foot to brake, walks it back
    if (thr > 0.02) Ff += m * D.kick * thr * pulse(D.pulse) * Math.max(0, 1 - Math.max(0, vf) / D.topSpeed);
    else if (thr < -0.02) Ff += vf > 0.4 ? -D.brake * m * g * -thr : -m * D.back * -thr * Math.max(0, 1 - Math.max(0, -vf) / 1.2);
    if ((input.handbrake || 0) > 0.5 && Math.abs(vf) > 0.05) Ff += -Math.sign(vf) * 0.5 * m * g;
    force([Ff * fx + Fs * lx, 0, Ff * fz + Fs * lz]);
    // steering: a yaw rate that grows with speed (the runners carve); held by a firm hand (a damped spring on the rate)
    const st = Math.max(-1, Math.min(1, input.steer || 0)), sp = Math.min(1, Math.abs(vf) / 3);
    const want = -st * D.turn * (D.turnAtRest + (1 - D.turnAtRest) * sp) * (vf < -0.2 ? -1 : 1);
    const Iy = m * ((spec.dims.length ** 2) + (spec.dims.width ** 2)) / 12;
    torqueY(Iy * 6 * (want - wy));
  }

  const C = {
    def, spec, wheels: [], input, grip: new Float32Array(0), bike: false, craft: def.craft,
    get extraMass() { return extraMass; },
    get mass() { return mass(); },
    get body() { return body; },
    /** cargo (kg) on top of the craft and its riders */
    setExtraMass(kg) { extraMass = Math.max(0, +kg || 0); body.GetMotionProperties().ScaleToMass(mass()); bi.ActivateBody(body.GetID()); return mass(); },
    /** riders aboard (75 kg each: a boat sits lower with three in it) */
    setRiders(n) { riders = Math.max(0, n | 0); body.GetMotionProperties().ScaleToMass(mass()); bi.ActivateBody(body.GetID()); return mass(); },
    get riders() { return riders; },
    contactAt() { return null; },
    drive(o) { Object.assign(input, o); },
    prePhysics(h = 1 / 60) {
      const busy = Math.abs(input.throttle || 0) > 0.02 || Math.abs(input.steer || 0) > 0.02;
      if (!busy && !bi.IsActive(body.GetID())) { strokeRate = 0; return; }        // asleep: nothing to do
      wake = busy ? J.EActivation_Activate : J.EActivation_DontActivate;
      const P = pose();
      if (isBoat) boatStep(P, h); else sledStep(P, h);
    },
    forwardSpeed() {
      const v = body.GetLinearVelocity(), r = body.GetRotation(), f = rot([r.GetX(), r.GetY(), r.GetZ(), r.GetW()], [0, 0, 1]);
      return v.GetX() * f[0] + v.GetY() * f[1] + v.GetZ() * f[2];
    },
    read(out = {}) {
      const p = body.GetPosition(), r = body.GetRotation(), v = body.GetLinearVelocity(), av = body.GetAngularVelocity();
      out.pos = world.toWorld([p.GetX(), p.GetY(), p.GetZ()]);
      out.quat = [r.GetX(), r.GetY(), r.GetZ(), r.GetW()];
      out.vel = [v.GetX(), v.GetY(), v.GetZ()];
      out.angVel = [av.GetX(), av.GetY(), av.GetZ()];
      out.speed = Math.hypot(out.vel[0], out.vel[1], out.vel[2]);
      out.forward = C.forwardSpeed();
      out.wheels = out.wheels || [];
      out.contacts = isBoat ? (last.afloat > 0.3 ? 1 : 0) : (last.grounded ? 1 : 0);
      out.rpm = strokeRate; out.gear = Math.abs(out.forward) < 0.15 ? 0 : out.forward > 0 ? 1 : -1; out.switching = false;
      out.afloat = last.afloat; out.aground = last.aground; out.depth = last.depth; out.stroke = phase; out.grounded = last.grounded; out.surface = last.surface;
      return out;
    },
    shift() {},
    tune(newDef) {
      if (newDef) C.def = def = newDef;
      if (structural(def) !== applied) {
        const s = C.read(); world.removeBody(body); build(s.pos, s.quat, s.vel, s.angVel); applied = structural(def);
        return 'rebuilt';
      }
      makeFloats(); body.GetMotionProperties().ScaleToMass(mass()); bi.ActivateBody(body.GetID());
      return 'live';
    },
    place(pos, yaw2 = 0) {
      const l = world.toLocal(pos), q = yq(yaw2);
      const rp = new J.RVec3(l[0], l[1], l[2]), rq = new J.Quat(...q), z = new J.Vec3(0, 0, 0);
      bi.SetPositionRotationAndVelocity(body.GetID(), rp, rq, z, z);
      J.destroy(rp); J.destroy(rq); J.destroy(z);
      bi.ActivateBody(body.GetID());
    },
    dispose() { world.removeBody(body); J.destroy(tv); J.destroy(tr); body = null; },
  };
  return C;
}

/** The numbers a card shows for a craft (Fleet panel): weight, draft, top speed on flat water / snow, push. */
export function craftNumbers(def, spec, extra = 0) {
  const m = def.body.mass + extra + RIDER, D = def.drive;
  if (def.craft === 'boat') {
    const F = def.float, W = def.water, A = F.length * F.beam * F.fill;
    // top speed: thrust = a·v² + b·v
    const a = W.dragForward, b = W.dragForwardLinear, v = (-b + Math.sqrt(b * b + 4 * a * D.thrust)) / (2 * a);
    return { mass: m, draft: m / (RHO * A), top: v * 3.6, push: D.thrust, kind: 'boat' };
  }
  return { mass: m, top: D.topSpeed * 3.6, push: D.kick * m, kind: 'sled' };
}
