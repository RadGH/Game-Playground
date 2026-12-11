// Drive Kit — one Jolt wheeled vehicle from a preset (data/vehicles.json) and a Vehicle Kit model's wheels.
//
//   const v = createVehicle(world, def, spec, { at: [x, y, z], yaw })
//      def  = a preset (Jolt's own settings: body, contact, axles[] with suspension / tyre / wheel / diff, engine, gearbox)
//      spec = Vehicle Kit modelSpec(id) — wheels (name, at, r, width, side) and seats; +z is the front, +x the left
//   v.drive({ throttle -1..1, steer -1..1 (+ = right), brake 0..1, handbrake 0..1 })   before each step
//   v.prePhysics()                       turns the drive input into Jolt's driver input (brakes before reversing)
//   v.read()                             pose (world), velocity, wheels (suspension length, steer, spin), readout
//   v.tune(def)                          apply a changed preset: live where Jolt allows it, else rebuilt in place
//   v.place([x, y, z], yaw)              teleport (resting, no speed)
//   v.dispose()
// All positions in and out are WORLD coordinates (the world's origin is subtracted inside).
const D2R = Math.PI / 180;

/** Static sag of a wheel on its spring: g / (2πf)² (the spring sits this far into its travel at rest). */
export const sagOf = (frequency, g = 9.81) => g / ((2 * Math.PI * frequency) ** 2);

/** The wheels of a preset in Jolt order: axle by axle, left (+x) then right; each with its model wheel and axle. */
export function wheelList(def, spec) {
  const out = [];
  def.axles.forEach((ax, a) => {
    for (const name of ax.wheels) {
      const w = spec.wheels.find(o => o.name === name);
      if (!w) throw new Error(`Drive Kit: model ${spec.id} has no wheel ${name}`);
      out.push({ name, axle: a, at: w.at, r: w.r, width: w.width, side: w.side });
    }
  });
  return out;
}

export function createVehicle(world, def, spec, { at = [0, 0, 0], yaw = 0 } = {}) {
  const { J, bi, system } = world;
  const wheels = wheelList(def, spec);
  let body = null, constraint = null, controller = null, listener = null, tester = null, applied = null, callbacks = null;
  const input = { throttle: 0, steer: 0, brake: 0, handbrake: 1 };
  let prevForward = 1;
  const vRight = new J.Vec3(1, 0, 0), vUp = new J.Vec3(0, 1, 0);

  function attachY(w, ax) {
    const s = ax.suspension, sag = Math.min(s.max - s.min, sagOf(s.frequency, Math.abs(world.gravity)));
    return w.at[1] + (s.max - sag);
  }
  function setCurve(curve, pts) { curve.Clear(); for (const [x, y] of pts) curve.AddPoint(x, y); curve.Sort(); }

  /** Wheel settings from the preset (used at build and live). */
  function fillWheel(ws, w) {
    const ax = def.axles[w.axle], s = ax.suspension;
    const p = new J.Vec3(w.at[0], attachY(w, ax), w.at[2]); ws.mPosition = p; J.destroy(p);
    ws.mRadius = w.r; ws.mWidth = w.width;
    ws.mSuspensionMinLength = s.min; ws.mSuspensionMaxLength = s.max; ws.mSuspensionPreloadLength = s.preload;
    ws.mSuspensionSpring.mFrequency = s.frequency; ws.mSuspensionSpring.mDamping = s.damping;
    ws.mMaxSteerAngle = ax.steer * D2R; ws.mMaxBrakeTorque = ax.brake; ws.mMaxHandBrakeTorque = ax.handbrake;
    ws.mInertia = ax.wheel.inertia; ws.mAngularDamping = ax.wheel.damping;
    setCurve(ws.mLongitudinalFriction, ax.tyre.long);
    setCurve(ws.mLateralFriction, ax.tyre.lat);
  }
  function fillEngine(e) {
    const E = def.engine;
    e.mMaxTorque = E.maxTorque; e.mMinRPM = E.minRPM; e.mMaxRPM = E.maxRPM; e.mInertia = E.inertia; e.mAngularDamping = E.damping;
    setCurve(e.mNormalizedTorque, E.curve);
  }
  function fillGearbox(t, live = false) {
    const G = def.gearbox;
    t.mMode = G.mode === 'manual' ? J.ETransmissionMode_Manual : J.ETransmissionMode_Auto;
    const fill = (arr, vals) => {
      if (!live || arr.size() !== vals.length) { arr.clear(); for (const v of vals) arr.push_back(v); return; }
      const view = new Float32Array(J.HEAPF32.buffer, J.getPointer(arr.data()), vals.length); view.set(vals);
    };
    fill(t.mGearRatios, G.gears); fill(t.mReverseGearRatios, G.reverse);
    t.mSwitchTime = G.switchTime; t.mClutchReleaseTime = G.clutchReleaseTime; t.mSwitchLatency = G.switchLatency;
    t.mShiftUpRPM = G.shiftUp; t.mShiftDownRPM = G.shiftDown; t.mClutchStrength = G.clutchStrength;
  }
  function fillDiff(d, a) {
    const ax = def.axles[a], i = wheels.findIndex(w => w.axle === a);
    d.mLeftWheel = i; d.mRightWheel = i + 1;
    d.mDifferentialRatio = ax.diff.ratio; d.mLeftRightSplit = ax.diff.split; d.mLimitedSlipRatio = ax.diff.limitedSlip;
    d.mEngineTorqueRatio = ax.diff.share;
  }

  function build(pos, q, lin = [0, 0, 0], ang = [0, 0, 0]) {
    // body: the hull boxes as one compound, centre of mass moved to the preset's
    const B = def.body;
    const comp = new J.StaticCompoundShapeSettings();
    let vol = 0, cx = 0, cy = 0, cz = 0;
    const qi = new J.Quat(0, 0, 0, 1);
    for (const h of B.hull) {
      const hv = new J.Vec3(...h.half), p = new J.Vec3(...h.at);
      comp.AddShape(p, qi, new J.BoxShapeSettings(hv, 0.05), 0);
      J.destroy(hv); J.destroy(p);
      const v = h.half[0] * h.half[1] * h.half[2]; vol += v; cx += h.at[0] * v; cy += h.at[1] * v; cz += h.at[2] * v;
    }
    const off = new J.Vec3(B.com[0] - cx / vol, B.com[1] - cy / vol, B.com[2] - cz / vol);
    const shapeSet = new J.OffsetCenterOfMassShapeSettings(off, comp);
    const shape = shapeSet.Create().Get();
    J.destroy(off);
    const lp = world.toLocal(pos);
    const rp = new J.RVec3(lp[0], lp[1], lp[2]), rq = new J.Quat(q[0], q[1], q[2], q[3]);
    const cs = new J.BodyCreationSettings(shape, rp, rq, J.EMotionType_Dynamic, 1);
    cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
    cs.mMassPropertiesOverride.mMass = B.mass;
    cs.mFriction = 0.5;
    body = bi.CreateBody(cs);
    J.destroy(cs); J.destroy(rp); J.destroy(rq); J.destroy(qi);
    body.userData = 'vehicle';
    bi.AddBody(body.GetID(), J.EActivation_Activate);
    world.bodies.add(body);
    const lv = new J.Vec3(...lin), av = new J.Vec3(...ang); bi.SetLinearAndAngularVelocity(body.GetID(), lv, av); J.destroy(lv); J.destroy(av);

    // the vehicle constraint: wheels, anti-roll bars, the wheeled controller (engine, gearbox, differentials)
    const vs = new J.VehicleConstraintSettings();
    vs.mMaxPitchRollAngle = B.maxPitchRoll * D2R;
    vs.mWheels.clear();
    for (const w of wheels) { const ws = new J.WheelSettingsWV(); fillWheel(ws, w); vs.mWheels.push_back(ws); }
    vs.mAntiRollBars.clear();
    def.axles.forEach((ax, a) => {
      if (!ax.antiRoll) return;
      const i = wheels.findIndex(w => w.axle === a), bar = new J.VehicleAntiRollBar();
      bar.mLeftWheel = i; bar.mRightWheel = i + 1; bar.mStiffness = ax.antiRoll; vs.mAntiRollBars.push_back(bar);
    });
    const cset = new J.WheeledVehicleControllerSettings();
    fillEngine(cset.mEngine); fillGearbox(cset.mTransmission);
    cset.mDifferentials.clear();
    def.axles.forEach((ax, a) => { if (!ax.diff || !ax.diff.share) return; const d = new J.VehicleDifferentialSettings(); fillDiff(d, a); cset.mDifferentials.push_back(d); });
    cset.mDifferentialLimitedSlipRatio = def.drivetrain.axleLimitedSlip;
    vs.mController = cset;
    constraint = new J.VehicleConstraint(body, vs);
    const C = def.contact;
    tester = C.tester === 'ray' ? new J.VehicleCollisionTesterRay(1)
      : C.tester === 'sphere' ? new J.VehicleCollisionTesterCastSphere(1, 0.5 * Math.min(...wheels.map(w => w.width)))
        : new J.VehicleCollisionTesterCastCylinder(1, C.convexFraction);
    constraint.SetVehicleCollisionTester(tester);
    // tyre grip × the ground's grip (Jolt's default is the square root of the product, which turns a 1.9 tyre on
    // 1.0 ground into 1.38): the Tuning panel's grip numbers are the real grip, and a host's ground grip (mud, sand,
    // ice: the ground body's friction) scales it in proportion
    callbacks = new J.VehicleConstraintCallbacksJS();
    callbacks.GetCombinedFriction = (wheelIndex, dir, tireFriction, body2) => tireFriction * J.wrapPointer(body2, J.Body).GetFriction();
    callbacks.OnPreStepCallback = () => {}; callbacks.OnPostCollideCallback = () => {}; callbacks.OnPostStepCallback = () => {};
    callbacks.SetVehicleConstraint(constraint);
    system.AddConstraint(constraint);
    listener = new J.VehicleConstraintStepListener(constraint);
    system.AddStepListener(listener);
    controller = J.castObject(constraint.GetController(), J.WheeledVehicleController);
    applied = structural(def);
  }
  /** The settings that need a rebuild when they change (the body's shape, centre of mass, contact test, gear count). */
  const structural = d => JSON.stringify([d.body.hull, d.body.com, d.contact, d.gearbox.gears.length, d.gearbox.reverse.length, d.axles.map(a => !!a.antiRoll && !!a.diff?.share)]);

  function teardown() {
    system.RemoveStepListener(listener); J.destroy(listener);
    system.RemoveConstraint(constraint);
    world.removeBody(body);
    body = constraint = controller = listener = null;
  }

  /** Live changes: everything Jolt reads each step from its settings objects. */
  function applyLive() {
    for (let i = 0; i < wheels.length; i++) fillWheel(J.castObject(constraint.GetWheel(i).GetSettings(), J.WheelSettingsWV), wheels[i]);
    fillEngine(controller.GetEngine());
    fillGearbox(controller.GetTransmission(), true);
    const diffs = controller.GetDifferentials(); let k = 0;
    def.axles.forEach((ax, a) => { if (ax.diff?.share) fillDiff(diffs.at(k++), a); });
    controller.SetDifferentialLimitedSlipRatio(def.drivetrain.axleLimitedSlip);
    const bars = constraint.GetAntiRollBars(); k = 0;
    def.axles.forEach(ax => { if (ax.antiRoll) bars.at(k++).mStiffness = ax.antiRoll; });
    constraint.SetMaxPitchRollAngle(def.body.maxPitchRoll * D2R);
    body.GetMotionProperties().ScaleToMass(def.body.mass);
    bi.ActivateBody(body.GetID());
  }

  const yq = y => [0, Math.sin(y / 2), 0, Math.cos(y / 2)];
  build(at, yq(yaw));

  const V = {
    def, spec, wheels, input,
    get body() { return body; }, get constraint() { return constraint; }, get controller() { return controller; },
    drive(o) { Object.assign(input, o); },
    prePhysics() {
      let forward = Math.max(-1, Math.min(1, input.throttle || 0)), right = Math.max(-1, Math.min(1, input.steer || 0));
      let brake = Math.max(0, Math.min(1, input.brake || 0)), hand = Math.max(0, Math.min(1, input.handbrake || 0));
      // asking the other way while still rolling: brake first, then change direction (the Jolt demo's rule)
      if (forward !== 0 && prevForward * forward < 0) {
        const vz = V.forwardSpeed();
        if ((forward > 0 && vz < -0.3) || (forward < 0 && vz > 0.3)) { forward = 0; brake = Math.max(brake, 1); }
        else prevForward = forward;
      }
      if (forward) prevForward = Math.sign(forward);
      controller.SetDriverInput(forward, right, brake, hand);
      if (forward || right || brake) bi.ActivateBody(body.GetID());
    },
    /** Speed along the vehicle's forward (+z) axis, m/s. */
    forwardSpeed() {
      const v = body.GetLinearVelocity(), r = body.GetRotation();
      const x = r.GetX(), y = r.GetY(), z = r.GetZ(), w = r.GetW();
      const fx = 2 * (x * z + w * y), fy = 2 * (y * z - w * x), fz = 1 - 2 * (x * x + y * y);   // the body's +z in the world
      return v.GetX() * fx + v.GetY() * fy + v.GetZ() * fz;
    },
    read(out = {}) {
      const p = body.GetPosition(), r = body.GetRotation(), v = body.GetLinearVelocity(), av = body.GetAngularVelocity();
      out.pos = world.toWorld([p.GetX(), p.GetY(), p.GetZ()]);
      out.quat = [r.GetX(), r.GetY(), r.GetZ(), r.GetW()];
      out.vel = [v.GetX(), v.GetY(), v.GetZ()];
      out.angVel = [av.GetX(), av.GetY(), av.GetZ()];
      out.speed = Math.hypot(out.vel[0], out.vel[1], out.vel[2]);
      out.forward = V.forwardSpeed();
      out.wheels ??= wheels.map(() => ({}));
      let contacts = 0;
      for (let i = 0; i < wheels.length; i++) {
        const wh = constraint.GetWheel(i), o = out.wheels[i];
        o.len = wh.GetSuspensionLength(); o.steer = wh.GetSteerAngle(); o.spin = wh.GetRotationAngle(); o.contact = wh.HasContact();
        o.attachY = attachY(wheels[i], def.axles[wheels[i].axle]); o.y = o.attachY - o.len; o.hard = wh.HasHitHardPoint();
        if (o.contact) contacts++;
      }
      out.contacts = contacts;
      const e = controller.GetEngine(), t = controller.GetTransmission();
      out.rpm = e.GetCurrentRPM(); out.gear = t.GetCurrentGear(); out.switching = t.IsSwitchingGear();
      return out;
    },
    /** Shift gear by hand (manual gearbox): +1 up, −1 down. */
    shift(d) {
      if (def.gearbox.mode !== 'manual') return;
      const t = controller.GetTransmission(), n = def.gearbox.gears.length;
      const g = Math.max(-1, Math.min(n, t.GetCurrentGear() + d));
      t.Set(g, 1);
    },
    tune(newDef) {
      if (newDef) { V.def = def = newDef; }
      if (structural(def) !== applied) {
        const s = V.read();
        teardown();
        build(s.pos, s.quat, s.vel, s.angVel);
        return 'rebuilt';
      }
      applyLive();
      return 'live';
    },
    place(pos, yaw = 0) {
      const l = world.toLocal(pos), q = yq(yaw);
      const rp = new J.RVec3(l[0], l[1], l[2]), rq = new J.Quat(...q), z = new J.Vec3(0, 0, 0);
      bi.SetPositionRotationAndVelocity(body.GetID(), rp, rq, z, z);
      J.destroy(rp); J.destroy(rq); J.destroy(z);
      bi.ActivateBody(body.GetID());
    },
    dispose() { teardown(); J.destroy(vRight); J.destroy(vUp); },
  };
  return V;
}
