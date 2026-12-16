// Drive Kit — the Tuning panel's controls: Jolt's OWN vehicle settings (owner 2026-12-10: "use whatever sliders come with
// the engine"), grouped and named in plain words. No blend slider: every control is one Jolt setting.
//
//   tuningControls(def) → [{ group, id, label, unit, min, max, step, path, kind: 'range' | 'select' | 'toggle',
//                            options?, jolt, scale? }]
//   getAt(def, path) / setAt(def, path, v)
// `path` points into the preset (data/vehicles.json); `jolt` names the Jolt setting it is, for the README and the panel's
// info line. Settings Jolt reads every step change live; the body shape, centre of mass, contact test and gear count
// rebuild the vehicle in place (same spot, same speed).
export const getAt = (o, p) => p.reduce((a, k) => a?.[k], o);
export function setAt(o, p, v) { const last = p[p.length - 1]; const t = p.slice(0, -1).reduce((a, k) => a[k], o); t[last] = v; }

const R = (group, id, label, unit, min, max, step, path, jolt, extra = {}) => ({ group, id, label, unit, min, max, step, path, jolt, kind: 'range', ...extra });

/** F4: a craft's settings (data/craft.json; js/craft.js reads them every step — Drive Kit's own, not Jolt's car settings). */
export function craftControls(def) {
  const C = [];
  C.push(R('Body', 'mass', 'Weight (empty)', 'kg', 10, def.body.mass * 3, 1, ['body', 'mass'], 'BodyCreationSettings mass (+ 75 kg a rider)'));
  C.push(R('Body', 'comY', 'Centre of mass height', 'm', 0, 1, 0.01, ['body', 'com', 1], 'OffsetCenterOfMassShape (rebuilds)', { rebuild: true }));
  if (def.craft === 'boat') {
    C.push(R('Floating', 'fill', 'Bottom fullness (buoyancy)', '', 0.3, 1, 0.01, ['float', 'fill'], 'Drive Kit: water pushes up ρ·g × bottom area × depth at each float point'));
    C.push(R('Floating', 'fdamp', 'Bobbing damping', 'N·s/m³', 0, 4000, 10, ['float', 'damping'], 'Drive Kit: each float point damped by its own vertical speed'));
    C.push(R('Water drag', 'df', 'Drag along the hull', 'N·s²/m²', 1, 400, 1, ['water', 'dragForward'], 'Drive Kit: × speed² ahead'));
    C.push(R('Water drag', 'ds', 'Drag across the hull (keel)', 'N·s²/m²', 10, 2000, 5, ['water', 'dragSide'], 'Drive Kit: × speed² sideways'));
    C.push(R('Water drag', 'dt', 'Turning drag', 'N·m·s²', 10, 4000, 10, ['water', 'dragTurn'], 'Drive Kit: × turn rate²'));
    C.push(R('Rowing', 'thr', 'Push (average a stroke)', 'N', 20, 1500, 5, ['drive', 'thrust'], 'Drive Kit: Jolt AddForce at the stroke rate'));
    C.push(R('Rowing', 'rate', 'Strokes a minute', '', 6, 70, 1, ['drive', 'rate'], 'Drive Kit'));
    C.push(R('Rowing', 'turn', 'Turning push', 'N·m', 20, 4000, 10, ['drive', 'turn'], 'Drive Kit: Jolt AddTorque, more with speed'));
  } else {
    C.push(R('Runners', 'glide', 'Glide (snow friction)', '× weight', 0, 0.3, 0.005, ['snow', 'glide'], 'Drive Kit: against the way it moves'));
    C.push(R('Runners', 'bite', 'Sideways bite', '× weight', 0.05, 1.5, 0.01, ['snow', 'bite'], 'Drive Kit: the runners carve'));
    C.push(R('Runners', 'grind', 'Off the snow', '× weight', 0, 1.5, 0.01, ['snow', 'grind'], 'Drive Kit: grass, gravel, dirt'));
    C.push(R('Driver', 'kick', 'Kick', 'm/s²', 0.2, 6, 0.05, ['drive', 'kick'], 'Drive Kit: pulses at the kick rate'));
    C.push(R('Driver', 'top', 'Kicks up to', 'm/s', 1, 12, 0.1, ['drive', 'topSpeed'], 'Drive Kit'));
    C.push(R('Driver', 'turn', 'Turn rate', 'rad/s', 0.2, 3, 0.05, ['drive', 'turn'], 'Drive Kit: Jolt AddTorque toward it'));
  }
  return C;
}

export function tuningControls(def) {
  if (def.craft) return craftControls(def);
  const C = [];
  C.push(R('Body', 'mass', 'Weight', 'kg', def.body.mass < 300 ? 30 : 300, def.body.mass > 3000 ? 9000 : 4000, def.body.mass < 300 ? 1 : 10, ['body', 'mass'], 'BodyCreationSettings.mMassPropertiesOverride.mMass'));
  C.push(R('Body', 'comY', 'Centre of mass height', 'm', 0.2, 1.6, 0.01, ['body', 'com', 1], 'OffsetCenterOfMassShape (rebuilds)', { rebuild: true }));
  C.push(R('Body', 'comZ', 'Centre of mass forward', 'm', -1, 1, 0.01, ['body', 'com', 2], 'OffsetCenterOfMassShape (rebuilds)', { rebuild: true }));
  C.push(R('Body', 'tip', 'Tip-over limit (180 = off)', '°', 20, 180, 1, ['body', 'maxPitchRoll'], 'VehicleConstraintSettings.mMaxPitchRollAngle'));
  // H6: a two-wheeler's lean controller (Jolt MotorcycleControllerSettings) — changes rebuild the vehicle in place
  if (def.kind === 'bike') {
    const L = def.lean || (def.lean = {});
    for (const [k, d] of [['max', 45], ['spring', 5000], ['damping', 1000], ['integration', 0], ['decay', 4], ['smoothing', 0.8]]) if (L[k] == null) L[k] = d;
    C.push(R('Leaning', 'lmax', 'Most lean', '°', 5, 70, 1, ['lean', 'max'], 'MotorcycleControllerSettings.mMaxLeanAngle (rebuilds)', { rebuild: true }));
    C.push(R('Leaning', 'lk', 'Lean spring', 'N·m/rad', 100, 20000, 50, ['lean', 'spring'], 'MotorcycleControllerSettings.mLeanSpringConstant (rebuilds)', { rebuild: true }));
    C.push(R('Leaning', 'ld', 'Lean damping', 'N·m·s/rad', 10, 5000, 10, ['lean', 'damping'], 'MotorcycleControllerSettings.mLeanSpringDamping (rebuilds)', { rebuild: true }));
    C.push(R('Leaning', 'li', 'Lean catch-up', '', 0, 20, 0.1, ['lean', 'integration'], 'MotorcycleControllerSettings.mLeanSpringIntegrationCoefficient (rebuilds)', { rebuild: true }));
    C.push(R('Leaning', 'lde', 'Lean catch-up fade', '', 0, 20, 0.1, ['lean', 'decay'], 'MotorcycleControllerSettings.mLeanSpringIntegrationCoefficientDecay (rebuilds)', { rebuild: true }));
    C.push(R('Leaning', 'ls', 'Lean smoothing', '', 0, 1, 0.01, ['lean', 'smoothing'], 'MotorcycleControllerSettings.mLeanSmoothingFactor (rebuilds)', { rebuild: true }));
    if (def.steerFade != null) C.push(R('Leaning', 'sf', 'Steering halves at', 'm/s', 1, 40, 0.5, ['steerFade'], 'Drive Kit (not a Jolt setting): the steering lock × 1 / (1 + (speed / this)²)'));
  }
  def.axles.forEach((ax, a) => {
    const g = ax.name + ' suspension', A = ['axles', a];
    if (ax.caster != null) C.push(R(g, `s${a}cas`, 'Fork rake (caster)', '°', 0, 45, 1, [...A, 'caster'], 'WheelSettings.mSuspensionDirection + mSteeringAxis (rebuilds)', { rebuild: true }));
    C.push(R(g, `s${a}min`, 'Shortest (bump stop)', 'm', 0.02, 0.8, 0.01, [...A, 'suspension', 'min'], 'WheelSettings.mSuspensionMinLength'));
    C.push(R(g, `s${a}max`, 'Longest (full droop)', 'm', 0.1, 1.4, 0.01, [...A, 'suspension', 'max'], 'WheelSettings.mSuspensionMaxLength'));
    C.push(R(g, `s${a}pre`, 'Preload', 'm', 0, 0.5, 0.01, [...A, 'suspension', 'preload'], 'WheelSettings.mSuspensionPreloadLength'));
    C.push(R(g, `s${a}f`, 'Spring stiffness', 'Hz', 0.3, 5, 0.05, [...A, 'suspension', 'frequency'], 'WheelSettings.mSuspensionSpring.mFrequency'));
    C.push(R(g, `s${a}d`, 'Damping', '', 0, 2, 0.01, [...A, 'suspension', 'damping'], 'WheelSettings.mSuspensionSpring.mDamping'));
    C.push(R(g, `s${a}roll`, 'Anti-roll bar', 'N·m/rad', 0, 8000, 50, [...A, 'antiRoll'], 'VehicleAntiRollBar.mStiffness', { off0: !ax.antiRoll }));
    const t = ax.name + ' tyres and brakes';
    const L = ax.tyre.long, S = ax.tyre.lat;
    C.push(R(t, `t${a}gp`, 'Grip, forward (peak)', '', 0.2, 3, 0.01, [...A, 'tyre', 'long', 1, 1], 'WheelSettingsWV.mLongitudinalFriction peak'));
    C.push(R(t, `t${a}gs`, 'Slip at the peak', '', 0.01, 0.5, 0.01, [...A, 'tyre', 'long', 1, 0], 'WheelSettingsWV.mLongitudinalFriction peak slip ratio'));
    C.push(R(t, `t${a}gl`, 'Grip, forward, spinning', '', 0.1, 3, 0.01, [...A, 'tyre', 'long', L.length - 1, 1], 'WheelSettingsWV.mLongitudinalFriction at full slip'));
    C.push(R(t, `t${a}sp`, 'Grip, sideways (peak)', '', 0.2, 3, 0.01, [...A, 'tyre', 'lat', 1, 1], 'WheelSettingsWV.mLateralFriction peak'));
    C.push(R(t, `t${a}sa`, 'Slide angle at the peak', '°', 1, 30, 0.5, [...A, 'tyre', 'lat', 1, 0], 'WheelSettingsWV.mLateralFriction peak slip angle'));
    C.push(R(t, `t${a}sl`, 'Grip, sideways, sliding', '', 0.1, 3, 0.01, [...A, 'tyre', 'lat', S.length - 1, 1], 'WheelSettingsWV.mLateralFriction at 90°'));
    C.push(R(t, `t${a}st`, 'Steering lock (− = steers the other way)', '°', -45, 45, 1, [...A, 'steer'], 'WheelSettingsWV.mMaxSteerAngle'));
    C.push(R(t, `t${a}br`, 'Brake', 'N·m', 0, 8000, 50, [...A, 'brake'], 'WheelSettingsWV.mMaxBrakeTorque'));
    C.push(R(t, `t${a}hb`, 'Handbrake', 'N·m', 0, 8000, 50, [...A, 'handbrake'], 'WheelSettingsWV.mMaxHandBrakeTorque'));
    C.push(R(t, `t${a}in`, 'Wheel weight (inertia)', 'kg·m²', 0.1, 6, 0.05, [...A, 'wheel', 'inertia'], 'WheelSettingsWV.mInertia'));
    C.push(R(t, `t${a}wd`, 'Wheel spin damping', '', 0, 2, 0.01, [...A, 'wheel', 'damping'], 'WheelSettingsWV.mAngularDamping'));
    if (ax.diff?.share) {
      const d = ax.name + ' differential';
      C.push(R(d, `d${a}r`, 'Final drive ratio', '', 1, 12, 0.05, [...A, 'diff', 'ratio'], 'VehicleDifferentialSettings.mDifferentialRatio'));
      C.push(R(d, `d${a}sp`, 'Left / right split', '', 0, 1, 0.01, [...A, 'diff', 'split'], 'VehicleDifferentialSettings.mLeftRightSplit'));
      C.push(R(d, `d${a}ls`, 'Limited slip (1 = locked)', '', 1, 6, 0.05, [...A, 'diff', 'limitedSlip'], 'VehicleDifferentialSettings.mLimitedSlipRatio'));
      C.push(R(d, `d${a}sh`, 'Share of the engine', '', 0, 1, 0.01, [...A, 'diff', 'share'], 'VehicleDifferentialSettings.mEngineTorqueRatio'));
    }
  });
  C.push(R('Drivetrain', 'axls', 'Limited slip between axles', '', 1, 6, 0.05, ['drivetrain', 'axleLimitedSlip'], 'WheeledVehicleControllerSettings.mDifferentialLimitedSlipRatio'));
  const E = def.engine;
  C.push(R('Engine', 'tq', 'Most torque', 'N·m', 50, 2000, 10, ['engine', 'maxTorque'], 'VehicleEngineSettings.mMaxTorque'));
  C.push(R('Engine', 'rmin', 'Idle', 'rpm', 300, 3000, 10, ['engine', 'minRPM'], 'VehicleEngineSettings.mMinRPM'));
  C.push(R('Engine', 'rmax', 'Red line', 'rpm', 1500, 12000, 50, ['engine', 'maxRPM'], 'VehicleEngineSettings.mMaxRPM'));
  C.push(R('Engine', 'c0', 'Torque at idle', '× most', 0.1, 1, 0.01, ['engine', 'curve', 0, 1], 'VehicleEngineSettings.mNormalizedTorque at idle'));
  C.push(R('Engine', 'c1', 'Torque in the middle', '× most', 0.1, 1, 0.01, ['engine', 'curve', 1, 1], 'VehicleEngineSettings.mNormalizedTorque middle point'));
  C.push(R('Engine', 'c2', 'Torque at the red line', '× most', 0.1, 1, 0.01, ['engine', 'curve', E.curve.length - 1, 1], 'VehicleEngineSettings.mNormalizedTorque at red line'));
  C.push(R('Engine', 'ein', 'Engine inertia', 'kg·m²', 0.05, 3, 0.01, ['engine', 'inertia'], 'VehicleEngineSettings.mInertia'));
  C.push(R('Engine', 'ed', 'Engine damping', '', 0, 2, 0.01, ['engine', 'damping'], 'VehicleEngineSettings.mAngularDamping'));
  C.push({ group: 'Gearbox', id: 'mode', label: 'Gear change', kind: 'select', options: [['auto', 'Automatic'], ['manual', 'By hand (R / F keys)']], path: ['gearbox', 'mode'], jolt: 'VehicleTransmissionSettings.mMode' });
  def.gearbox.gears.forEach((g, i) => C.push(R('Gearbox', 'g' + i, `Gear ${i + 1} ratio`, '', 0.3, 8, 0.01, ['gearbox', 'gears', i], 'VehicleTransmissionSettings.mGearRatios')));
  C.push(R('Gearbox', 'rev', 'Reverse ratio', '', -8, -0.3, 0.01, ['gearbox', 'reverse', 0], 'VehicleTransmissionSettings.mReverseGearRatios'));
  C.push(R('Gearbox', 'up', 'Change up at', 'rpm', 800, 12000, 50, ['gearbox', 'shiftUp'], 'VehicleTransmissionSettings.mShiftUpRPM'));
  C.push(R('Gearbox', 'down', 'Change down at', 'rpm', 500, 8000, 50, ['gearbox', 'shiftDown'], 'VehicleTransmissionSettings.mShiftDownRPM'));
  C.push(R('Gearbox', 'sw', 'Gear change time', 's', 0, 2, 0.05, ['gearbox', 'switchTime'], 'VehicleTransmissionSettings.mSwitchTime'));
  C.push(R('Gearbox', 'cl', 'Clutch release time', 's', 0, 2, 0.05, ['gearbox', 'clutchReleaseTime'], 'VehicleTransmissionSettings.mClutchReleaseTime'));
  C.push(R('Gearbox', 'lat', 'Wait between changes', 's', 0, 2, 0.05, ['gearbox', 'switchLatency'], 'VehicleTransmissionSettings.mSwitchLatency'));
  C.push(R('Gearbox', 'cs', 'Clutch strength', '', 0.5, 50, 0.5, ['gearbox', 'clutchStrength'], 'VehicleTransmissionSettings.mClutchStrength'));
  C.push({ group: 'Wheel contact', id: 'tester', label: 'How a wheel finds the ground', kind: 'select', options: [['cylinder', 'Wheel shape (cylinder)'], ['sphere', 'Ball'], ['ray', 'Line (cheapest)']], path: ['contact', 'tester'], jolt: 'VehicleCollisionTesterCastCylinder / CastSphere / Ray (rebuilds)', rebuild: true });
  C.push(R('Wheel contact', 'cvx', 'Tyre edge rounding', '', 0, 0.5, 0.01, ['contact', 'convexFraction'], 'VehicleCollisionTesterCastCylinder convex radius fraction (rebuilds)', { rebuild: true }));
  // H6: the fleet spans a 95 kg bicycle (pedals: 25–110 turns a minute) to a 4.2 t truck — a range widens to fit the
  // vehicle's own value (half of it to double it), so every slider starts on its real setting
  for (const c of C) {
    if (c.kind !== 'range') continue;
    const v = getAt(def, c.path); if (typeof v !== 'number') continue;
    if (v < c.min) { c.min = v > 0 ? +(v / 2).toPrecision(2) : +(v * 2).toPrecision(2); c.step = Math.min(c.step, Math.max(0.001, +(Math.abs(v) / 100).toPrecision(1))); }
    if (v > c.max) c.max = +(v * 2).toPrecision(2);
  }
  return C;
}
/** World settings (not per vehicle). */
export const WORLD_CONTROLS = [
  { group: 'World', id: 'gravity', label: 'Gravity', unit: 'm/s²', min: 1, max: 20, step: 0.01, kind: 'range', jolt: 'PhysicsSystem.SetGravity' },
];
