// Girderfall — the physics of one site, on Jolt (vendor/jolt). No DOM: the same file runs in the page's worker and in
// node (the tests play whole levels with it).
//
// Every part of a building is a body; parts that touch are held by a joint (a six-axis constraint with every axis
// locked). After each step the force and the twist every awake joint carried are read back from the solver:
//   over its limit           -> the joint lets go
//   steel past its yield     -> the joint stops holding its angle and only resists with a fixed torque: it bends, stays
//                               bent, and tears when bent too far
// A hard enough knock breaks concrete, brick and wood into chunks (rules/fracture.js); glass panes ride their frame
// and shatter when it racks, jolts, is blasted or something flies through them. Ropes are distance limits with a
// winch; a crane is a moving hook point with a ball on a rope.
import { expandBuilding, partMass, jointStrength, jointLoad, jointFate } from '../rules/blueprint.js';
import { fracturePieces, breakEnergy, cutInTwo } from '../rules/fracture.js';
import { swingPlan } from '../rules/crane.js';
import { VEHICLES, headAt } from '../rules/vehicles.js';

const H = 1 / 60;
const L_STATIC = 0, L_MOVING = 1, L_GHOST = 2;
const GAP = 0.02;                                  // colliders are this much smaller a side, so joined neighbours never rub

// ---- small vector helpers (plain arrays)
const qRot = (q, v) => {
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
};
const qInv = q => [-q[0], -q[1], -q[2], q[3]];
const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qEuler = r => { if (!r) return [0, 0, 0, 1]; const q = (ax, a) => { const s = Math.sin(a / 2), o = [0, 0, 0, Math.cos(a / 2)]; o[ax] = s; return o; }; return qMul(qMul(q(1, r[1]), q(0, r[0])), q(2, r[2])); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]), mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

export function createSim(J, { materials, tools, tuning }) {
  const T = tuning;
  // ---- the Jolt world
  const settings = new J.JoltSettings();
  const pairs = new J.ObjectLayerPairFilterTable(3);
  pairs.EnableCollision(L_STATIC, L_MOVING); pairs.EnableCollision(L_MOVING, L_MOVING);
  const bpl = new J.BroadPhaseLayerInterfaceTable(3, 2);
  bpl.MapObjectToBroadPhaseLayer(L_STATIC, new J.BroadPhaseLayer(0));
  bpl.MapObjectToBroadPhaseLayer(L_MOVING, new J.BroadPhaseLayer(1));
  bpl.MapObjectToBroadPhaseLayer(L_GHOST, new J.BroadPhaseLayer(1));
  settings.mObjectLayerPairFilter = pairs; settings.mBroadPhaseLayerInterface = bpl;
  settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bpl, 2, pairs, 3);
  settings.mMaxBodies = 4096; settings.mMaxBodyPairs = 32768; settings.mMaxContactConstraints = 16384;
  const jolt = new J.JoltInterface(settings); J.destroy(settings);
  const sys = jolt.GetPhysicsSystem(), bi = sys.GetBodyInterface();
  const ps = sys.GetPhysicsSettings();
  // (R7: fewer position passes are a third quicker, but 24 jobs then play out differently: keep 3)
  ps.mNumVelocitySteps = T.solverV ?? 8; ps.mNumPositionSteps = T.solverP ?? 3; ps.mBaumgarte = T.baumgarte ?? 0.45; ps.mPointVelocitySleepThreshold = 0.06;
  sys.SetPhysicsSettings(ps);
  const v3 = new J.Vec3(0, 0, 0), v3b = new J.Vec3(0, 0, 0), rv = new J.RVec3(0, 0, 0), rvb = new J.RVec3(0, 0, 0), jq = new J.Quat(0, 0, 0, 1);
  const V = a => { v3.Set(a[0], a[1], a[2]); return v3; }, V2 = a => { v3b.Set(a[0], a[1], a[2]); return v3b; };
  const R = a => { rv.Set(a[0], a[1], a[2]); return rv; }, R2 = a => { rvb.Set(a[0], a[1], a[2]); return rvb; };
  const Q = q => { jq.Set(q[0], q[1], q[2], q[3]); return jq; };
  V([0, -(T.gravity ?? 9.81), 0]); sys.SetGravity(v3);
  const AX = [J.SixDOFConstraintSettings_EAxis_TranslationX, J.SixDOFConstraintSettings_EAxis_TranslationY, J.SixDOFConstraintSettings_EAxis_TranslationZ,
    J.SixDOFConstraintSettings_EAxis_RotationX, J.SixDOFConstraintSettings_EAxis_RotationY, J.SixDOFConstraintSettings_EAxis_RotationZ];

  // ---- state of one site
  const S = {
    time: 0, steps: 0, nextId: 1, pieces: new Map(), joints: new Set(), panes: new Map(), ropes: new Map(), charges: new Map(), cranes: new Map(), vehicles: new Map(), shots: new Set(),
    buildings: new Map(), statics: [], events: [], impacts: [], timers: [], watch: [], ground: null, quiet: 0, lastAction: -1, chunks: 0, armed: false,
    counts: { breaks: 0, bends: 0, shatters: 0, fractures: 0 },
  };
  const emit = e => { S.events.push(e); };

  // (R7: the numbers are read straight from Jolt's memory: one call each where it took four or five. The same numbers.)
  const ptr = J.getPointer, read3 = v => { const f = J.HEAPF32, i = ptr(v) >> 2; return [f[i], f[i + 1], f[i + 2]]; }, read4 = v => { const f = J.HEAPF32, i = ptr(v) >> 2; return [f[i], f[i + 1], f[i + 2], f[i + 3]]; };
  const posOf = b => read3(b.GetPosition()), rotOf = b => read4(b.GetRotation()), velOf = b => read3(b.GetLinearVelocity()), angOf = b => read3(b.GetAngularVelocity());
  const toWorld = (pc, local) => add(posOf(pc.body), qRot(rotOf(pc.body), local));
  const toLocal = (pc, world) => qRot(qInv(rotOf(pc.body)), sub(world, posOf(pc.body)));

  function makeBody({ shape, at, q = [0, 0, 0, 1], type, layer, mass, friction = 0.6, bounce = 0.02, awake = false, gravity = 1, damp = null }) {
    const cs = new J.BodyCreationSettings(shape, R(at), Q(q), type, layer);
    if (mass) { cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; cs.mMassPropertiesOverride.mMass = mass; }
    cs.mFriction = friction; cs.mRestitution = bounce; cs.mAllowDynamicOrKinematic = true;
    cs.mLinearDamping = damp ? damp[0] : 0.04; cs.mAngularDamping = damp ? damp[1] : 0.08; if (gravity !== 1) cs.mGravityFactor = gravity;
    const body = bi.CreateBody(cs); J.destroy(cs);
    bi.AddBody(body.GetID(), awake ? J.EActivation_Activate : J.EActivation_DontActivate);
    return body;
  }
  const boxShape = size => { const h = size.map(s => Math.max(0.015, s / 2 - GAP)); const cr = Math.min(0.02, Math.min(...h) * 0.4); return new J.BoxShape(V(h), cr, null); };

  /** A piece: one body the page draws. kind: part (of a building) | chunk | ball | weight | hook. */
  function addPiece({ m, size, at, q = [0, 0, 0, 1], kind = 'part', bid = null, tag = '', gen = 0, awake = false, vel = null, ang = null, shape = 'box', mass = null, origin = true, part = -1, storey = -1, inner = null, gravity = 1, friction = null, damp = null, paint = null }) {
    const mat = materials[m], id = S.nextId++;
    const vol = shape === 'ball' ? 4.19 * (size[0] / 2) ** 3 : size[0] * size[1] * size[2];
    const kg = mass ?? vol * mat.density;
    const sh = shape === 'ball' ? new J.SphereShape(size[0] / 2, null) : boxShape(size);
    const ghost = kind === 'hook';
    const body = makeBody({ shape: sh, at, q, type: ghost ? J.EMotionType_Kinematic : J.EMotionType_Dynamic, layer: ghost ? L_GHOST : L_MOVING, mass: ghost ? 0 : kg, friction: friction ?? mat.friction, bounce: mat.bounce, awake, gravity, damp });
    body.SetUserData(id);
    const pc = { id, body, bodyId: body.GetID(), m, size: [...size], kind, bid, tag, gen, mass: kg, shape, reach: Math.hypot(size[0], size[1], size[2]) / 2, joints: new Set(), home: origin ? [...at] : null, awakeBefore: awake, still: 0, fixed: false, part, hits: 0, storey, inner };
    S.pieces.set(id, pc);
    if (vel) { bi.SetLinearAndAngularVelocity(pc.bodyId, V(vel), V2(ang || [0, 0, 0])); }
    if (kind === 'chunk') S.chunks++;
    if (paint) pc.paint = paint;                                      // (R9: painted plates; a look only)
    emit({ type: 'spawn', id, m, size: pc.size, at: [...at], q: [...q], kind, bid, tag, shape, gen, ...(paint ? { paint } : {}) });
    return pc;
  }
  function removePiece(pc, why = 'gone') {
    if (!S.pieces.has(pc.id)) return;
    for (const j of [...pc.joints]) dropJoint(j, 'lost');
    for (const r of S.ropes.values()) if (!r.cut && (r.a.pc === pc || r.b.pc === pc)) cutRope(r, 'lost');
    bi.RemoveBody(pc.bodyId); bi.DestroyBody(pc.bodyId);
    S.pieces.delete(pc.id);
    if (pc.kind === 'chunk') S.chunks--;
    emit({ type: 'remove', id: pc.id, why });
  }

  // ---- joints
  function addJoint({ a, b, at, area, axis, ground = false, state = 'fixed', weaken = 1 }) {
    // a, b: pieces (b null = the ground); at: world point; axis: the way the joint faces (in a's own frame at creation)
    const str = jointStrength(a.m, b ? b.m : null, area, materials, (T.strength ?? 1) * (ground ? 1.5 : 1) * weaken * (S.buildings.get(a.bid)?.strength || 1));
    const cs = new J.SixDOFConstraintSettings();
    cs.mSpace = J.EConstraintSpace_WorldSpace;
    cs.mPosition1 = R(at); cs.mPosition2 = R(at);
    const qa = rotOf(a.body), ex = [0, 0, 0], ey = [0, 0, 0]; ex[axis] = 1; ey[(axis + 1) % 3] = 1;
    const wx = qRot(qa, ex), wy = qRot(qa, ey);
    cs.mAxisX1 = V(wx); cs.mAxisY1 = V2(wy); cs.mAxisX2 = V(wx); cs.mAxisY2 = V2(wy);
    for (const ax of AX) cs.MakeFixedAxis(ax);
    const c = J.castObject(cs.Create(a.body, b ? b.body : S.ground), J.SixDOFConstraint); J.destroy(cs);
    sys.AddConstraint(c);
    // which way along the axis b lies from a (+1 / -1): a pull is the two moving apart along it
    const side = b ? Math.sign(toLocal(a, posOf(b.body))[axis] - toLocal(a, at)[axis]) || 1 : Math.sign(toLocal(a, at)[axis]) || -1;
    const j = { c, a, b, area, axis, side, str, state: 'fixed', bent: 0, load: 0, la: toLocal(a, at), lb: b ? toLocal(b, at) : at, ground, sent: 0, steel: !!str.yield,
      // boards and rafters only rest on their walls: such a joint is not broken by being twisted
      pin: !str.yield && (a.tag === 'floor' || a.tag === 'roof' || b?.tag === 'floor' || b?.tag === 'roof') };
    a.joints.add(j); if (b) b.joints.add(j);
    S.joints.add(j);
    if (state === 'plastic') yieldJoint(j);
    return j;
  }
  function dropJoint(j, why = 'break') {
    if (!S.joints.has(j)) return;
    S.joints.delete(j); j.a.joints.delete(j); if (j.b) j.b.joints.delete(j);
    sys.RemoveConstraint(j.c);
    if (why !== 'lost' && why !== 'move') {
      S.counts.breaks++;
      const at = toWorld(j.a, j.la), m = j.b && materials[j.b.m].joint.pull < materials[j.a.m].joint.pull ? j.b.m : j.a.m;
      emit({ type: 'break', at, m, bid: j.a.bid, size: Math.sqrt(j.area), bent: j.bent, why });
      if (j.b) { bi.ActivateBody(j.b.bodyId); } bi.ActivateBody(j.a.bodyId);
      touch(j.a); if (j.b) touch(j.b);
    }
  }
  function yieldJoint(j, soften = 1) {
    if (j.state === 'plastic') { if (soften < 1) { j.soft = Math.min(j.soft || 1, soften); setFriction(j, j.str.yield * soften); } return; }
    j.soft = soften;
    j.state = 'plastic'; S.counts.bends++;
    V([-Math.PI, -Math.PI, -Math.PI]); V2([Math.PI, Math.PI, Math.PI]);
    j.c.SetRotationLimits(v3, v3b);
    setFriction(j, j.str.yield * soften);
    emit({ type: 'yield', at: toWorld(j.a, j.la), bid: j.a.bid });
    touch(j.a); if (j.b) touch(j.b);
  }
  function setFriction(j, f) { j.fric = f; for (let i = 3; i < 6; i++) j.c.SetMaxFriction(AX[i], f); }
  /** A building that has been touched: its lights flicker, its glass is checked. */
  function touch(pc) {
    const b = pc.bid && S.buildings.get(pc.bid); if (!b) return;
    if (!b.hurt) { b.hurt = S.time; emit({ type: 'hurt', bid: b.id }); }
    // the whole building wakes: a sleeping part would hold its neighbours up like a rock (joints do not wake bodies)
    if (S.time - (b.woke ?? -9) > 0.4) { b.woke = S.time; for (const p of b.parts) if (S.pieces.has(p.id)) bi.ActivateBody(p.bodyId); }
  }

  function checkJoints() {
    const k = 1 / H, smooth = T.stressSmooth ?? 0.5; let awake = 0;
    for (const j of S.joints) {
      if (!j.c.IsActive()) continue; awake++;
      let i = ptr(j.c.GetTotalLambdaPosition()) >> 2, m = J.HEAPF32; const fx = m[i] * k, fy = m[i + 1] * k, fz = m[i + 2] * k;
      i = ptr(j.c.GetTotalLambdaRotation()) >> 2; m = J.HEAPF32; const twist = Math.hypot(m[i], m[i + 1], m[i + 2]) * k;
      // (the solver reports the force in world axes, as applied to b: along the joint's facing it pushes or pulls, across it slides)
      const e = [0, 0, 0]; e[j.axis] = j.side; const n = qRot(rotOf(j.a.body), e), fn = fx * n[0] + fy * n[1] + fz * n[2];
      const f = { pull: -fn, slide: Math.hypot(fx - fn * n[0], fy - fn * n[1], fz - fn * n[2]), twist: j.state === 'plastic' || j.pin ? 0 : twist };
      // a bent joint has less left to give: its pull and slide limits shrink as it bends
      const now = jointLoad(j.str, f) * (j.state === 'plastic' ? 1 + 2.5 * j.bent / j.str.snap : 1);
      j.load = j.load * smooth + now * (1 - smooth);
      j.tw = (j.tw || 0) * smooth + twist * (1 - smooth);
      if (j.state === 'plastic') {
        const q = j.c.GetRotationInConstraintSpace(), w = Math.min(1, Math.abs(q.GetW()));
        j.bent = 2 * Math.acos(w);
        // a bent joint grows weaker the further it bends
        const soft = Math.max(0.1, 1 - 0.9 * j.bent / j.str.snap) * (j.soft || 1);
        if (Math.abs(soft * j.str.yield - j.fric) > j.str.yield * 0.05) setFriction(j, soft * j.str.yield);
        if (Math.abs(j.bent - j.sent) > 0.02) {
          j.sent = j.bent;
          const s = j.bent > 1e-4 ? j.bent / Math.sin(j.bent / 2) * (q.GetW() < 0 ? -1 : 1) : 2;
          const rc = [q.GetX() * s, q.GetY() * s, q.GetZ() * s], rl = [0, 0, 0];
          rl[j.axis] = rc[0]; rl[(j.axis + 1) % 3] = rc[1]; rl[(j.axis + 2) % 3] = rc[2];
          emit({ type: 'bend', a: j.a.id, b: j.b ? j.b.id : 0, la: j.la, lb: j.lb, r: rl, angle: j.bent });
          if (j.bent - (j.groaned || 0) > 0.12) { j.groaned = j.bent; emit({ type: 'groan', at: toWorld(j.a, j.la), power: Math.min(1, j.area * 4) }); }
        }
      }
      const fate = jointFate(j.str, j.load, { twist: j.tw }, j.bent);
      if (fate === 'break') dropJoint(j, j.state === 'plastic' ? 'tear' : 'break');
      else if (fate === 'bend' && j.state === 'fixed') yieldJoint(j);
    }
    S.awakeJoints = awake;
  }

  // ---- load a site
  function load(site) {
    clear();
    V([0, -(T.gravity ?? 9.81), 0]); sys.SetGravity(v3);            // (tuning may have changed since the last job)
    const gs = new J.BoxShape(V([400, 5, 400]), 0.05, null);
    S.ground = makeBody({ shape: gs, at: [0, -5, 0], type: J.EMotionType_Static, layer: L_STATIC, friction: 0.8 });
    S.ground.SetUserData(0);
    S.watch = site.watch || []; S.zones = (site.zones || []).map(z => ({ ...z, peak: 0 }));
    for (const def of site.buildings || []) {
      const b = expandBuilding(def), B = { strength: def.strength || 1, tough: def.tough || 1, rusty: def.rusty || 0, id: b.id, name: b.name, role: b.role, parts: [], mass: 0, count: b.parts.length, hurt: 0, height: b.height, bounds: b.bounds };
      S.buildings.set(b.id, B);
      b.parts.forEach((p, i) => { const pc = addPiece({ m: p.m, size: p.size, at: p.at, q: qEuler(p.rot), kind: 'part', bid: b.id, tag: p.tag, part: i, storey: p.storey ?? -1, mass: p.light ? partMass(p, materials) : null, inner: p.inner || null, paint: p.paint || null }); B.parts.push(pc); B.mass += pc.mass; });
      for (const j of b.joints) addJoint({ a: B.parts[j.a], b: j.b < 0 ? null : B.parts[j.b], at: j.at, area: j.area, axis: j.axis, ground: !!j.ground });
      b.panes.forEach((p, i) => {
        const host = B.parts[p.host], other = B.parts[p.other], id = S.nextId++;
        const pane = { id, bid: b.id, host, other, local: sub(p.at, host.home), size: p.size, axis: p.axis, face: p.face, rest: sub(other.home, host.home), q0: rotOf(host.body), at: [...p.at], broken: false,
          far: other !== host && (other.tag === 'plate' || other.tag === 'segment'), r0: qMul(qInv(rotOf(other.body)), rotOf(host.body)) };
        S.panes.set(id, pane);
        emit({ type: 'pane', id, bid: b.id, host: host.id, at: p.at, local: pane.local, size: p.size, axis: p.axis, face: p.face, storey: p.storey, curtain: !!p.curtain });
      });
      b.decor.forEach(d => { const host = B.parts[d.host]; emit({ type: 'decor', bid: b.id, host: host.id, kind: d.kind, local: sub(d.at, host.home), size: d.size }); });
      emit({ type: 'building', id: b.id, name: b.name, role: b.role, bounds: b.bounds, height: b.height });
    }
    for (const l of site.loose || []) { const pc = addPiece({ m: l.m || 'steel', size: l.size, at: l.at, kind: 'weight', tag: l.id || 'weight', mass: l.mass, shape: l.shape || 'box' }); pc.name = l.id; }
    for (const c of site.cranes || []) addCrane(c);
    for (const v of site.vehicles || []) addVehicle(v);
    for (const r of site.ropes || []) { const rope = addRope(r.a, r.b, { slack: r.slack || 0, placed: false }); if (rope && r.id) rope.name = r.id; }
    S.events.push({ type: 'loaded', pieces: S.pieces.size, joints: S.joints.size, panes: S.panes.size });
  }
  function clear() {
    for (const j of S.joints) sys.RemoveConstraint(j.c);
    for (const r of S.ropes.values()) if (!r.cut) sys.RemoveConstraint(r.c);
    for (const pc of S.pieces.values()) { bi.RemoveBody(pc.bodyId); bi.DestroyBody(pc.bodyId); }
    for (const b of S.statics) { bi.RemoveBody(b.GetID()); bi.DestroyBody(b.GetID()); } S.statics.length = 0;
    if (S.ground) { bi.RemoveBody(S.ground.GetID()); bi.DestroyBody(S.ground.GetID()); S.ground = null; }
    S.pieces.clear(); S.joints.clear(); S.panes.clear(); S.ropes.clear(); S.charges.clear(); S.cranes.clear(); S.vehicles.clear(); S.buildings.clear();
    S.events.length = 0; S.shots.clear(); S.impacts.length = 0; S.timers.length = 0; S.time = 0; S.steps = 0; S.nextId = 1; S.quiet = 0; S.lastAction = -1; S.chunks = 0; S.armed = false;
    S.counts = { breaks: 0, bends: 0, shatters: 0, fractures: 0 };
  }

  // ---- hits
  const listener = new J.ContactListenerJS();
  listener.OnContactValidate = () => J.ValidateResult_AcceptAllContactsForThisBodyPair;
  listener.OnContactPersisted = () => {};
  listener.OnContactRemoved = () => {};
  listener.OnContactAdded = (p1, p2, pm) => {
    const b1 = J.wrapPointer(p1, J.Body), b2 = J.wrapPointer(p2, J.Body);
    const va = b1.GetLinearVelocity(), ax = va.GetX(), ay = va.GetY(), az = va.GetZ();
    const vb = b2.GetLinearVelocity(), dx = ax - vb.GetX(), dy = ay - vb.GetY(), dz = az - vb.GetZ();
    const sp2 = dx * dx + dy * dy + dz * dz;
    if (sp2 < (T.hitSpeed ?? 2.2) ** 2) return;
    const man = J.wrapPointer(pm, J.ContactManifold), n = man.mWorldSpaceNormal, vn = Math.abs(dx * n.GetX() + dy * n.GetY() + dz * n.GetZ());
    if (vn < (T.hitSpeed ?? 2.2)) return;
    const pt = man.GetWorldSpaceContactPointOn1(0);
    S.impacts.push({ a: b1.GetUserData(), b: b2.GetUserData(), va: [ax, ay, az], vb: [vb.GetX(), vb.GetY(), vb.GetZ()], vn, at: [pt.GetX(), pt.GetY(), pt.GetZ()], n: [n.GetX(), n.GetY(), n.GetZ()] });
  };
  sys.SetContactListener(listener);

  /** Rubble that had set is loose again (a ball or a machine ploughs through a pile; it sets again when it lies still). */
  function unfix(pc) { if (!pc.fixed || !S.pieces.has(pc.id)) return; pc.fixed = false; pc.still = 0; bi.SetMotionType(pc.bodyId, J.EMotionType_Dynamic, J.EActivation_Activate); bi.SetObjectLayer(pc.bodyId, L_MOVING); }
  function handleImpacts() {
    let sounds = 0;
    for (const im of S.impacts) {
      const A = S.pieces.get(im.a), B = S.pieces.get(im.b);
      if (!A && !B) continue;
      // something heavy and fast into set rubble: the pile gives
      if (A && B && (A.fixed !== B.fixed)) { const fx = A.fixed ? A : B, o = A.fixed ? B : A; if (o.mass * im.vn > 12000) { for (const p of S.pieces.values()) if (p.fixed && dist(posOf(p.body), im.at) < 2.5) unfix(p); } }
      // (a part still built into its building has the building behind it: it is hit as if much heavier)
      const built = p => (p.joints.size ? p.mass * (T.builtMass ?? 8) : p.mass);
      const ma = A && !A.fixed ? built(A) : Infinity, mb = B && !B.fixed ? built(B) : Infinity;
      const mu = ma === Infinity ? mb : mb === Infinity ? ma : ma * mb / (ma + mb);
      if (!isFinite(mu)) continue;
      const E = 0.5 * mu * im.vn * im.vn, I = mu * im.vn;
      let broke = false;
      for (const pc of [A, B]) {
        if (!pc || !S.pieces.has(pc.id)) continue;
        const mat = materials[pc.m];
        if (pc.inner) { if (im.vn > (T.burstSpeed ?? 3) && mu > 12000) broke = burst(pc, im.at) || broke; continue; }
        if (pc.shape === 'box' && mat.tough && E > breakEnergy(pc.size, mat) * (pc.kind === 'part' && pc.joints.size ? T.jointedTough ?? 1.6 : 1) * (pc.bid ? S.buildings.get(pc.bid)?.tough ?? 1 : 1)) { broke = breakPiece(pc, { at: im.at, kick: Math.min(3, im.vn * 0.25) }) || broke; }
        else if (pc.m === 'steel' && pc.shape === 'box' && I > (T.dentImpulse ?? 9000)) {
          const amt = Math.min(0.35, (I / (T.dentImpulse ?? 9000) - 1) * 0.06 + 0.04), dir = qRot(qInv(rotOf(pc.body)), pc === A ? mul(im.n, -1) : im.n);
          emit({ type: 'dent', id: pc.id, dir, amount: amt, at: im.at });
        }
      }
      // a wrecking ball goes through what it breaks: the solver had stopped it against the whole building, so it gets most of its speed back
      if (broke) for (const [pc, v] of [[A, im.va], [B, im.vb]]) if (pc && pc.plough && S.pieces.has(pc.id)) { const now = velOf(pc.body), keep = T.ploughKeep ?? 0.8; if (len(now) < len(v) * keep) bi.SetLinearVelocity(pc.bodyId, V(mul(v, keep))); }
      if (I > (T.soundImpulse ?? 1500) && sounds < 6) { sounds++; emit({ type: 'impact', at: im.at, m: (A || B).m, m2: (B || A).m, power: Math.min(1, I / 60000), speed: im.vn, broke }); }
      const hitRole = pc => { const b = pc && pc.bid && S.buildings.get(pc.bid); if (b) touch(pc); };
      if (I > 4000) { hitRole(A); hitRole(B); }
    }
    S.impacts.length = 0;
  }

  /** Break a part into chunks (or to dust when it is already small). Returns true when it broke. */
  function breakPiece(pc, { at = null, kick = 1.5, force = false, carry = null } = {}) {
    const mat = materials[pc.m];
    touch(pc);                                                       // (what stood on it must wake, however far along the building it is)
    if (pc.inner) return burst(pc, at);
    if (pc.shape !== 'box' || pc.m === 'steel') return false;
    const pieces = fracturePieces(pc.size, mat, pc.id, force ? Math.min(pc.gen, mat.gens - 1) : pc.gen);
    const p0 = posOf(pc.body), q = rotOf(pc.body), v0 = velOf(pc.body), w0 = angOf(pc.body);
    const vol = pc.size[0] * pc.size[1] * pc.size[2];
    if (!pieces) {
      if (vol > 0.12 && !force) return false;
      emit({ type: 'crumble', at: p0, m: pc.m, size: pc.size, vel: v0, bid: pc.bid });
      shatterHosted(pc, at); removePiece(pc, 'dust');
      return true;
    }
    S.counts.fractures++;
    emit({ type: 'fracture', id: pc.id, at: p0, hit: at || p0, m: pc.m, size: pc.size, q, vel: v0, bid: pc.bid });
    shatterHosted(pc, at);
    const made = [];
    for (const [i, pz] of pieces.entries()) {
      const off = qRot(q, pz.at), wp = add(p0, off), out = len(pz.at) > 1e-3 ? mul(off, kick / len(off)) : [0, 0, 0];
      const vel = [v0[0] + w0[1] * off[2] - w0[2] * off[1] + out[0], v0[1] + w0[2] * off[0] - w0[0] * off[2] + out[1] * 0.5, v0[2] + w0[0] * off[1] - w0[1] * off[0] + out[2]];
      if (carry) { vel[0] += carry[0]; vel[1] += carry[1]; vel[2] += carry[2]; }
      const sp = (hash(pc.id, i) - 0.5) * kick;
      made.push(addPiece({ m: pc.m, size: pz.size, at: wp, q, kind: 'chunk', bid: pc.bid, paint: pc.paint, tag: pc.tag, gen: pc.gen + 1, awake: true, vel, ang: [w0[0] + sp, w0[1] + sp * 0.5, w0[2] - sp], origin: false }));
    }
    moveAttachments(pc, made);
    removePiece(pc, 'broke');
    return true;
  }
  /** A rigid segment of a high-rise comes apart into the plates, columns and core it was drawn as (they share its mass). */
  function burst(pc, at = null) {
    const I = pc.inner, p0 = posOf(pc.body), q = rotOf(pc.body), v0 = velOf(pc.body), w0 = angOf(pc.body), [w, , d] = pc.size, made = [];
    const list = [];
    for (let s = 0; s < I.n; s++) {
      const yb = -pc.size[1] / 2 + s * I.H, ch = I.H - I.t;
      list.push({ m: pc.m, at: [0, yb + I.H - I.t / 2, 0], size: [w, I.t, d], tag: 'plate' });
      for (const [x, z] of I.cols) list.push({ m: I.cm, at: [x, yb + ch / 2, z], size: [I.cw, ch, I.cw], tag: 'column' });
      if (I.core) list.push({ m: 'concrete', at: [0, yb + ch / 2, 0], size: [I.core[0], ch, I.core[1]], tag: 'core' });
    }
    const total = list.reduce((k, p) => k + p.size[0] * p.size[1] * p.size[2] * materials[p.m].density, 0);
    S.counts.fractures++;
    emit({ type: 'burst', id: pc.id, at: p0, hit: at || p0, size: pc.size, q, vel: v0, bid: pc.bid });
    for (const [i, p] of list.entries()) {
      const off = qRot(q, p.at), sp = (hash(pc.id, i) - 0.5) * 0.6;
      const vel = [v0[0] + w0[1] * off[2] - w0[2] * off[1] + (hash(pc.id, i + 50) - 0.5), v0[1] + w0[2] * off[0] - w0[0] * off[2], v0[2] + w0[0] * off[1] - w0[1] * off[0] + (hash(pc.id, i + 90) - 0.5)];
      made.push(addPiece({ m: p.m, size: p.size, at: add(p0, off), q, kind: 'chunk', bid: pc.bid, tag: p.tag, gen: 0, awake: true, vel, ang: [w0[0] + sp, w0[1], w0[2] - sp], origin: false, mass: p.size[0] * p.size[1] * p.size[2] * materials[p.m].density / total * pc.mass }));
    }
    moveAttachments(pc, made);
    // (R5: the glass of a segment that bursts is not all broken in that instant: each pane moves on to the plate of its
    // storey and cracks outward from where the segment was hit, at the speed a crack runs through a curtain wall)
    const plates = []; list.forEach((p, i) => { if (p.tag === 'plate') plates.push(made[i]); });
    const hit = at || p0;
    for (const p of S.panes.values()) {
      if (p.broken) continue;
      if (p.other === pc && p.host !== pc) { p.other = p.host; p.far = false; continue; }
      if (p.host !== pc) continue;
      const c = paneCentre(p), l = toLocal(pc, c), s = Math.max(0, Math.min(plates.length - 1, Math.floor((l[1] + pc.size[1] / 2) / I.H))), nh = plates[s];
      if (!nh) { shatter(p, at); continue; }
      const dq = qMul(rotOf(pc.body), qInv(p.q0)), np = posOf(nh.body);
      p.host = nh; p.other = nh; p.far = false; p.q0 = qMul(qInv(dq), rotOf(nh.body)); p.local = qRot(qInv(dq), sub(c, np)); p.rest = [0, 0, 0]; p.r0 = [0, 0, 0, 1]; p.hv = null;
      emit({ type: 'rehost', id: p.id, host: nh.id, local: p.local });
      crack(p, hit, at, null, 'burst');
    }
    removePiece(pc, 'broke');
    return true;
  }
  /** Charges and ropes on a part that is going away move to the nearest piece that replaces it. */
  function moveAttachments(pc, made) {
    const nearest = w => made.reduce((best, m) => (dist(posOf(m.body), w) < dist(posOf(best.body), w) ? m : best), made[0]);
    for (const c of S.charges.values()) if (c.pc === pc) { const w = toWorld(pc, c.local), n = nearest(w); c.pc = n; c.local = toLocal(n, w); }
    for (const r of S.ropes.values()) {
      if (r.cut) continue;
      for (const end of [r.a, r.b]) if (end.pc === pc) { const w = toWorld(pc, end.local), n = nearest(w); end.pc = n; end.local = toLocal(n, w); r.dirty = true; }
      if (r.dirty) { r.dirty = false; sys.RemoveConstraint(r.c); r.c = ropeConstraint(r); }
    }
  }
  function shatterHosted(pc, at) {
    for (const p of S.panes.values()) {
      if (p.broken) continue;
      if (p.host === pc) { p.at = paneCentre(p); p.qAt = qMul(rotOf(pc.body), qInv(p.q0)); crack(p, at || p.at, at, null, 'host'); }
      else if (p.other === pc) { if (p.far) { p.other = p.host; p.far = false; } else crack(p, at, at, null, 'other'); }
    }
  }

  /** Cut a part clean in two across its long side (the cutter charge). Joints stay with the half they are on. */
  function cutPiece(pc, world) {
    if (pc.shape !== 'box') return false;
    touch(pc);
    const d = pc.size.indexOf(Math.max(...pc.size)), local = toLocal(pc, world);
    const { pieces } = cutInTwo(pc.size, local[d] / pc.size[d]);
    if (pieces.some(p => p.size[d] < 0.1)) return false;
    const p0 = posOf(pc.body), q = rotOf(pc.body), v0 = velOf(pc.body), awake = true;
    const old = [...pc.joints].map(j => ({ a: j.a, b: j.b, at: toWorld(j.a, j.la), area: j.area, axis: j.axis, ground: j.ground, state: j.state, mine: j.a === pc ? 'a' : 'b', l: (j.a === pc ? j.la : j.lb)[d] }));
    for (const j of [...pc.joints]) dropJoint(j, 'move');
    const B = pc.bid && S.buildings.get(pc.bid);
    // the cut is slanted: the two halves slide apart sideways
    const side = [0, 0, 0]; side[(d + 1) % 3] = hash(pc.id, 7) < 0.5 ? 1 : -1; const kickDir = qRot(q, side);
    const halves = pieces.map((pz, i) => addPiece({ m: pc.m, size: pz.size, at: add(p0, qRot(q, pz.at)), q, kind: pc.kind, bid: pc.bid, paint: pc.paint, mass: pc.mass * pz.size[d] / pc.size[d], tag: pc.tag, gen: pc.gen, awake, vel: add(v0, mul(kickDir, (i ? 1 : -1) * (T.cutKick ?? 2.5))), origin: false, part: i === 0 ? pc.part : -1, storey: pc.storey }));
    halves.forEach((h, i) => { h.home = pc.home ? add(pc.home, qRot(q, pieces[i].at)) : null; });
    if (B) { const k = B.parts.indexOf(pc); if (k >= 0) B.parts[k] = halves[0]; }
    const cutAt = pieces[0].at[d] + pieces[0].size[d] / 2;
    for (const o of old) {
      const half = o.l < cutAt ? halves[0] : halves[1], other = o.mine === 'a' ? o.b : o.a;
      if (other && !S.pieces.has(other.id)) continue;
      // a cut column carries nothing: its stubs let go of the frame (the foot stays on the ground)
      if (pc.tag === 'column' && pc.m === 'steel' && !o.ground) { S.counts.breaks++; if (other) bi.ActivateBody(other.bodyId); continue; }
      // keep the joint's facing in the frame of whichever piece is its 'a'
      const nj = o.mine === 'a' ? addJoint({ a: half, b: o.b, at: o.at, area: o.area, axis: o.axis, ground: o.ground, state: o.state }) : addJoint({ a: o.a, b: half, at: o.at, area: o.area, axis: o.axis, ground: o.ground, state: o.state });
      if (nj.steel && pc.tag === 'column') yieldJoint(nj, 0.25);
    }
    moveAttachments(pc, halves);
    shatterHosted(pc, world);
    emit({ type: 'cut', id: pc.id, at: world, m: pc.m, halves: halves.map(h => h.id), axis: d });
    removePiece(pc, 'cut');
    for (const h of halves) for (const j of h.joints) { bi.ActivateBody(j.a.bodyId); if (j.b) bi.ActivateBody(j.b.bodyId); }
    return true;
  }

  // ---- glass
  function shatter(p, at = null, push = null, why = 'other') {
    if (p.broken) return;
    S.glassLog?.push([S.time, why]);                                 // (tests/glass-wave.mjs: when and why each pane broke)
    p.broken = true; S.counts.shatters++;
    const host = S.pieces.has(p.host.id) ? p.host : null;
    const q = host ? qMul(rotOf(host.body), qInv(p.q0)) : p.qAt || [0, 0, 0, 1];
    const c = host ? add(posOf(host.body), qRot(q, p.local)) : p.at;
    emit({ type: 'shatter', id: p.id, bid: p.bid, at: c, q, size: p.size, axis: p.axis, face: p.face, hit: at, vel: host ? velOf(host.body) : [0, 0, 0], push });
    if (p.bid) { const b = S.buildings.get(p.bid); if (b && !b.hurt) { b.hurt = S.time; emit({ type: 'hurt', bid: b.id }); } }
  }
  /** R5 (owner 12-25: "most all the glass breaks instantly. To be realistic it should travel in a wave"): a pane cracks
   *  after the time a crack takes to run to it from `origin` (none: now, give or take a few hundredths of a second). */
  function crack(p, origin, at = null, push = null, why = 'crack') {
    if (p.broken || p.due) return;
    const d = origin ? dist(paneCentre(p), origin) : 0, wait = d / (T.glassCrack ?? 26) + hash(p.id, 7) * (T.glassJitter ?? 0.08);
    if (wait < H) { shatter(p, at, push, why); return; }
    p.due = true; S.timers.push({ at: S.time + wait, run: () => { p.due = false; shatter(p, at, push, why); } });
  }
  function checkGlass() {
    if (!S.panes.size) return;
    // A pane breaks where its frame really deforms: racked out of square (near), or bent against the storey under it by
    // more than glassBend degrees (a whole tower tipping in one piece bends nothing: before R5 a tilt of 20 degrees from
    // where it was built broke every pane of a falling tower in the same instant); jolted (a sudden change of speed: it
    // landed or was hit — the crack runs out from the lowest pane of that body); touching the ground; or struck by debris.
    const rack = T.glassRack ?? 0.06, bend = Math.cos((T.glassBend ?? 5) * Math.PI / 360), fast = [], jolted = new Map();
    for (const pc of S.pieces.values()) { if (!pc.body.IsActive() || pc.kind === 'hook') continue; const v = velOf(pc.body), s = len(v); if (s > (T.glassHit ?? 3.5)) fast.push({ pc, p: posOf(pc.body), r: Math.min(1.6, Math.max(...pc.size) * 0.5) }); }
    for (const p of S.panes.values()) {
      if (p.broken || p.due) continue;
      const hostAwake = p.host.body.IsActive(), otherAwake = p.other.body.IsActive();
      if (!hostAwake && !otherAwake && !fast.length) continue;
      const hp = posOf(p.host.body), hq = rotOf(p.host.body), dq = qMul(hq, qInv(p.q0));
      if (hostAwake || otherAwake) {
        if (p.other !== p.host) {
          const oq = rotOf(p.other.body), dr = qMul(qMul(qInv(oq), hq), qInv(p.r0));
          if (Math.abs(dr[3]) < bend) { crack(p, p.far ? toWorld(p.host, [0, -p.host.size[1] / 2, 0]) : null, null, null, 'bend'); continue; }
          if (!p.far && dist(qRot(qInv(dq), sub(posOf(p.other.body), hp)), p.rest) > rack) { crack(p, null, null, null, 'rack'); continue; }
        }
        const hv = velOf(p.host.body), dv = p.hv ? len(sub(hv, p.hv)) : 0; p.hv = hv;
        if (dv > (T.glassJolt ?? 1.4)) { let list = jolted.get(p.host); if (!list) jolted.set(p.host, list = []); list.push(p); continue; }
      }
      if (hostAwake && hp[1] < 30) { const c = add(hp, qRot(dq, p.local)); if (c[1] - p.size[1] / 2 < 0.15 && c[1] < p.at[1] - 0.5) { crack(p, null, c, null, 'ground'); continue; } }
      if (fast.length) {
        const c = add(hp, qRot(dq, p.local)), nrm = [0, 0, 0]; nrm[p.axis] = 1; const wn = qRot(dq, nrm);
        const half = Math.max(p.size[0], p.size[2]) / 2 + 0.2, hy = p.size[1] / 2 + 0.2;
        for (const f of fast) {
          if (f.pc === p.host || f.pc === p.other) continue;
          const d = sub(f.p, c), dn = d[0] * wn[0] + d[1] * wn[1] + d[2] * wn[2];
          if (Math.abs(dn) > f.r) continue;
          const inPlane = sub(d, mul(wn, dn));
          if (Math.abs(inPlane[1]) > hy + f.r || Math.hypot(inPlane[0], inPlane[2]) > half + f.r) continue;
          shatter(p, f.p, mul(velOf(f.pc.body), 0.4), 'debris'); break;
        }
      }
    }
    // a jolted body: the crack starts at its lowest pane (where it landed, as a rule) and runs out from there
    for (const list of jolted.values()) { const cs = list.map(paneCentre); let o = cs[0]; for (const c of cs) if (c[1] < o[1]) o = c; for (const p of list) crack(p, o, null, null, 'jolt'); }
  }

  // ---- explosives
  function explode(kind, at, pc = null) {
    const t = tools[kind], wave = T.waveSpeed ?? 90;
    S.lastAction = S.time;
    emit({ type: 'boom', kind, at, cut: t.cut, blast: t.blast, fire: t.fire, onSteel: pc?.m === 'steel' });
    // the part it is stuck to
    if (pc && S.pieces.has(pc.id)) {
      if (kind === 'cutter') {
        // a cutter always does its job: masonry breaks up, steel is sliced, and a part too short to slice is cut loose
        const done = (pc.m !== 'steel' && pc.kind !== 'weight' && breakPiece(pc, { at, kick: 1.2, force: true })) || cutPiece(pc, at);
        if (!done && S.pieces.has(pc.id)) { for (const j of [...pc.joints]) dropJoint(j, 'blast'); bi.ActivateBody(pc.bodyId); emit({ type: 'cut', id: pc.id, at, m: pc.m, halves: [pc.id], axis: 0 }); }
      }
      else if (pc.m === 'steel') { for (const j of [...pc.joints]) if (dist(toWorld(j.a, j.la), at) < Math.max(t.cut, 1.2) * 1.6) { if (j.steel) yieldJoint(j, 0.35); else dropJoint(j, 'blast'); } }
      else breakPiece(pc, { at, kick: 2.5, force: true });
    }
    // everything near: joints let go, parts break up
    if (t.cut > 0) {
      for (const j of [...S.joints]) { if (!S.joints.has(j)) continue; const d = dist(toWorld(j.a, j.la), at); if (d > t.cut) continue; if (j.steel) yieldJoint(j, 0.4); else dropJoint(j, 'blast'); }
      for (const p of [...S.pieces.values()]) { if (p.kind === 'hook' || p.m === 'steel' || p.shape !== 'box' || !S.pieces.has(p.id) || p.inner) continue; if (dist(posOf(p.body), at) - Math.min(...p.size) * 0.5 < t.cut * 0.8) breakPiece(p, { at, kick: 3, force: true }); }
    }
    // right at the charge nothing is left but dust: a real hole, not a pile that props up what stood on it
    if (t.cut > 0) for (const p of [...S.pieces.values()]) { if (p.kind !== 'chunk' || !S.pieces.has(p.id)) continue; if (dist(posOf(p.body), at) < t.cut * (T.blastDust ?? 0.85)) { emit({ type: 'crumble', at: posOf(p.body), m: p.m, size: p.size, vel: [0, 0, 0], quiet: true }); removePiece(p, 'dust'); } }
    // the push
    for (const p of S.pieces.values()) {
      if (p.kind === 'hook' || p.fixed) continue;
      const c = posOf(p.body), d = sub(c, at), r = len(d);
      if (r > t.blast) continue;
      const fall = (1 - r / t.blast) ** 2, s = p.size, area = p.shape === 'ball' ? 0.8 * s[0] * s[0] : (s[0] * s[1] + s[1] * s[2] + s[2] * s[0]) / 3;
      let imp = t.push * fall * area; imp = Math.min(imp, p.mass * (T.maxKick ?? 22));
      const dir = r > 0.05 ? mul(d, 1 / r) : [0, 1, 0]; dir[1] += 0.25;
      bi.AddImpulse(p.bodyId, V(mul(dir, imp)));
      if (p.kind !== 'part' || !p.joints.size) { const sp = imp / p.mass * 0.4; bi.AddAngularImpulse(p.bodyId, V([(hash(p.id, 1) - 0.5) * sp * p.mass * 0.3, (hash(p.id, 2) - 0.5) * sp * p.mass * 0.3, (hash(p.id, 3) - 0.5) * sp * p.mass * 0.3])); }
      touch(p);
    }
    // glass, as the wave reaches it
    for (const p of S.panes.values()) { if (p.broken) continue; const c = paneCentre(p), r = dist(c, at); if (r < t.glass) S.timers.push({ at: S.time + r / wave, run: () => shatter(p, null, mul(sub(c, at), Math.min(6, 30 / (r * r + 4))), 'blast') }); }
    wakeAll();
  }
  const paneCentre = p => (S.pieces.has(p.host.id) ? add(posOf(p.host.body), qRot(qMul(rotOf(p.host.body), qInv(p.q0)), p.local)) : p.at);
  function wakeAll() { /* joints carry no load while asleep: a blast wakes what it touched through its impulses */ }

  // ---- tools the player places
  // A charge that fires must do its job, and one that cannot is never paid for: it is refused when placed (with the
  // reason), and handed back (an 'unplaced' event with refund) when the part it was stuck to is gone before it fires.
  let why = '';
  const nearPiece = (w, reach) => { let best = null, bd = reach; for (const pc of S.pieces.values()) { if (pc.kind === 'hook') continue; const l = toLocal(pc, w), d = Math.hypot(Math.max(0, Math.abs(l[0]) - pc.size[0] / 2), Math.max(0, Math.abs(l[1]) - pc.size[1] / 2), Math.max(0, Math.abs(l[2]) - pc.size[2] / 2)); if (d < bd) { bd = d; best = pc; } } return best; };
  function place(tool, pieceId, world, group = 0) {
    const pc = S.pieces.get(pieceId); why = '';
    if (!pc || pc.kind === 'hook') { why = 'Stick it on a part of a building'; return null; }
    if (tool === 'cutter') {
      if (pc.shape !== 'box') { why = 'A cutter cannot slice the ball'; return null; }
      for (const c of S.charges.values()) if (c.pc === pc && c.kind === 'cutter' && !c.armed) { why = 'That part already has a cutter'; return null; }
    }
    const id = S.nextId++, c = { id, kind: tool, pc, local: toLocal(pc, world), delay: 0, armed: false, at: world, group };
    S.charges.set(id, c);
    emit({ type: 'placed', id, kind: tool, piece: pc.id, local: c.local, group });
    return c;
  }
  /** Several at once, as one group with one fuse. Returns the id of each (0 = refused, see sim.why). */
  function placeMany(tool, spots) {
    const group = S.nextId++, ids = []; let said = '';
    for (const s of spots) { const c = place(tool, s.piece, s.at, group); ids.push(c ? c.id : 0); if (!c && !said) said = why; }
    why = said; return ids;
  }
  /** Every part like this one on its floor (same building, same storey, same kind of part): where a tool would go on each. */
  function floorSpots(pieceId) {
    const pc = S.pieces.get(pieceId); if (!pc || pc.kind !== 'part' || !pc.bid) return [];
    const B = S.buildings.get(pc.bid), y = posOf(pc.body)[1];
    return B.parts.filter(p => S.pieces.has(p.id) && p.tag === pc.tag && (pc.storey >= 0 ? p.storey === pc.storey : Math.abs(posOf(p.body)[1] - y) < 0.5)).map(p => { const at = posOf(p.body); return { piece: p.id, at, tag: p.tag, size: p.size }; });
  }
  const group = c => (c.group ? [...S.charges.values()].filter(x => x.group === c.group) : [c]);
  function unplace(id) { const c = S.charges.get(id); if (!c || c.armed) return false; const all = group(c).filter(x => !x.armed); for (const x of all) { S.charges.delete(x.id); emit({ type: 'unplaced', id: x.id }); } return all.map(x => x.kind); }
  function detonate() {
    let n = 0;
    for (const c of S.charges.values()) if (!c.armed) { c.armed = true; c.t = S.time + c.delay; n++; }
    if (n) { S.armed = true; S.lastAction = S.time; emit({ type: 'armed', count: n }); }
    return n;
  }
  function tickCharges() {
    for (const c of [...S.charges.values()]) {
      if (S.pieces.has(c.pc.id)) c.at = toWorld(c.pc, c.local);
      else {
        // the part it was stuck to is gone (crumbled, cleared): it moves to what is left there, or it is handed back
        const n = nearPiece(c.at, 0.7);
        if (n) { c.pc = n; c.local = toLocal(n, c.at); }
        else if (c.kind === 'cutter' || !c.armed) { S.charges.delete(c.id); emit({ type: 'unplaced', id: c.id, refund: c.kind, at: c.at }); continue; }
      }
      if (c.armed && S.time >= c.t) { S.charges.delete(c.id); emit({ type: 'unplaced', id: c.id, fired: true }); explode(c.kind, c.at, S.pieces.has(c.pc.id) ? c.pc : null); }
    }
  }

  // ---- ropes
  /** An end: { piece: id, at: [world] } on a piece, or { at } on the ground / on whatever part is there. */
  function ropeEnd(e) {
    if (e.piece != null) { const pc = S.pieces.get(e.piece); if (!pc) return null; return { pc, local: toLocal(pc, e.at) }; }
    if (e.name) { for (const pc of S.pieces.values()) if (pc.name === e.name) return { pc, local: e.local || [0, pc.size[1] / 2, 0] }; return null; }
    if (e.crane) { const c = S.cranes.get(e.crane); return c ? { pc: c.hook, local: [0, 0, 0] } : null; }
    // a world point: the part whose box holds it, else the ground
    let best = null, bd = 0.6;
    for (const pc of S.pieces.values()) { if (pc.kind === 'hook') continue; const l = toLocal(pc, e.at), dx = Math.max(0, Math.abs(l[0]) - pc.size[0] / 2), dy = Math.max(0, Math.abs(l[1]) - pc.size[1] / 2), dz = Math.max(0, Math.abs(l[2]) - pc.size[2] / 2), d = Math.hypot(dx, dy, dz); if (d < bd) { bd = d; best = pc; } }
    if (best) return { pc: best, local: toLocal(best, e.at) };
    if (e.at[1] > 0.8) return null;                                // nothing there to tie to
    return { pc: null, local: [e.at[0], Math.max(0, e.at[1]), e.at[2]] };
  }
  const endWorld = e => (e.pc ? toWorld(e.pc, e.local) : e.local);
  function ropeConstraint(r) {
    const cs = new J.DistanceConstraintSettings();
    cs.mSpace = J.EConstraintSpace_WorldSpace;
    cs.mPoint1 = R(endWorld(r.a)); cs.mPoint2 = R2(endWorld(r.b));
    cs.mMinDistance = 0; cs.mMaxDistance = r.len;
    const c = J.castObject(cs.Create(r.a.pc ? r.a.pc.body : S.ground, r.b.pc ? r.b.pc.body : S.ground), J.DistanceConstraint); J.destroy(cs);
    c.SetDistance(0, r.len);
    sys.AddConstraint(c);
    return c;
  }
  function addRope(ea, eb, { slack = 0, placed = true, thick = 0.07, holds = tools.rope.holds } = {}) {
    const a = ropeEnd(ea), b = ropeEnd(eb);
    if (!a || !b || (a.pc === b.pc)) return null;
    const d = dist(endWorld(a), endWorld(b));
    if (d < 0.5 || d > tools.rope.longest) return null;
    const r = { id: S.nextId++, a, b, len: d + slack, cut: false, winch: 0, tension: 0, placed, thick, holds, used: false, min: 1.2 };
    r.c = ropeConstraint(r);
    S.ropes.set(r.id, r);
    emit({ type: 'rope', id: r.id, placed, thick });
    return r;
  }
  function cutRope(r, why = 'cut') {
    if (r.cut) return;
    r.cut = true; r.winch = 0;
    sys.RemoveConstraint(r.c);
    for (const e of [r.a, r.b]) if (e.pc && S.pieces.has(e.pc.id)) bi.ActivateBody(e.pc.bodyId);
    if (why !== 'lost') S.lastAction = S.time;
    emit({ type: 'ropeCut', id: r.id, why, a: endWorld(r.a), b: endWorld(r.b) });
  }
  function tickRopes() {
    for (const r of S.ropes.values()) {
      if (r.cut) continue;
      if (r.c.IsActive()) r.tension = Math.abs(r.c.GetTotalLambdaPosition()) / H;      // (asleep = at rest: the last pull still holds)
      if (r.winch) {
        const d = dist(endWorld(r.a), endWorld(r.b));
        if (r.winch < 0 && r.tension < tools.rope.pull) r.len = Math.max(r.min, Math.min(r.len, d + 0.05) - tools.rope.reel * H);
        if (r.winch > 0) r.len = Math.min(tools.rope.longest, r.len + tools.rope.reel * H);
        r.c.SetDistance(0, r.len);
        for (const e of [r.a, r.b]) if (e.pc) bi.ActivateBody(e.pc.bodyId);
        r.used = true; S.lastAction = S.time;
        r.stall = r.winch < 0 && r.tension >= tools.rope.pull;
      }
      if (r.tension > r.holds) cutRope(r, 'snap');
    }
  }

  // ---- cranes: a hook on a trolley (turn, in / out, rope up / down) with a ball on its rope. The ball is steady: its
  // sway against the hook dies quickly, so turning the crane never whips it about. A hit is aimed (rules/crane.js): the
  // hook goes above the target, a drag line hauls the ball back along the arc and lets go.
  function addCrane(c) {
    const ang = (c.angle || 0) * Math.PI / 180, tip = [c.at[0] + Math.cos(ang) * c.reach, c.height, c.at[1] + Math.sin(ang) * c.reach];
    const hook = addPiece({ m: 'steel', size: [0.3, 0.3, 0.3], at: tip, kind: 'hook', tag: 'hook' });
    // the mast and its footing stand in the way of whatever falls on them (a crane on tracks has its own body)
    if (!c.base) for (const [half, at] of [[[0.75, c.height / 2, 0.75], [c.at[0], c.height / 2, c.at[1]]], [[2.5, 0.4, 2.5], [c.at[0], 0.4, c.at[1]]]]) { const b = makeBody({ shape: new J.BoxShape(V(half), 0.05, null), at, type: J.EMotionType_Static, layer: L_STATIC, friction: 0.6 }); b.SetUserData(0); S.statics.push(b); }
    const d = c.ball || 1.8, rl = c.rope || c.height - 3, ball = addPiece({ m: 'steel', size: [d, d, d], at: [tip[0], tip[1] - rl, tip[2]], kind: 'ball', tag: 'ball', shape: 'ball', mass: c.mass || 4200 });
    ball.plough = true; bi.SetGravityFactor(ball.bodyId, T.ballFall ?? 1.5);        // (R7: it comes down faster than a free fall, so a hit lands)
    const crane = { id: c.id || `crane${S.cranes.size + 1}`, at: c.at, height: c.height, reach: c.maxReach || c.reach, near: c.near ?? 4, ballSize: d, base: c.base || null, radius: c.reach, angle: ang, speed: 0, slew: 0, hoist: 0, trolley: 0, hook, ball, ran: 0, auto: null, tip, swings: 0 };
    // (the rope holds the ball by its middle: a true pendulum, so an aimed swing goes exactly where it was aimed)
    crane.rope = addRope({ piece: hook.id, at: tip }, { piece: ball.id, at: [tip[0], tip[1] - rl, tip[2]] }, { placed: false, thick: 0.1, holds: 1e9 });
    crane.rope.min = 2.5; crane.rope.crane = crane.id;
    S.cranes.set(crane.id, crane);
    if (c.base) return crane;
    emit({ type: 'crane', id: crane.id, at: c.at, height: c.height, reach: crane.reach, near: crane.near, ball: d, angle: ang, hook: hook.id, ballId: ball.id, rope: crane.rope.id });
    return crane;
  }
  /** R7 (owner, 2026-12-30: "they don't have the speed or momentum to crash through the wall, you have to kind of pull it
   *  through"): the ball breaks what is in its way BEFORE it touches it, and pays for it out of its own energy. Left to
   *  the solver, the first wall it met was the whole building's weight and stopped it dead (13.6 m/s -> 0.4 m/s). Now a
   *  wall costs it some speed, a floor slab more, a steel column more again (its joints tear and it is carried along);
   *  when it has not enough left for the next thing, that thing really stops it. Any fast ball does this: an aimed
   *  swing, one whipped round by turning the crane, or one that is dropped. */
  function smash(ball) {
    const v = velOf(ball.body), sp = len(v), least = T.smashSpeed ?? 3; if (sp < least || !ball.body.IsActive()) return;
    const p = posOf(ball.body), dir = mul(v, 1 / sp), r = ball.size[0] / 2, q = add(p, mul(v, H * 1.3)), hit = [];
    for (const pc of S.pieces.values()) {
      if (machinePart(pc) || pc.kind === 'weight') continue;
      const R0 = r + pc.reach + 0.6, o = pc.body.GetPosition(), dx = o.GetX() - q[0], dy = o.GetY() - q[1], dz = o.GetZ() - q[2];
      if (dx * dx + dy * dy + dz * dz > R0 * R0) continue;
      const l = toLocal(pc, q), n = [0, 1, 2].map(k => Math.max(-pc.size[k] / 2, Math.min(pc.size[k] / 2, l[k]))), d = dist(l, n);
      if (d > r + 0.05) continue;
      const w = toWorld(pc, n); if ((w[0] - p[0]) * dir[0] + (w[1] - p[1]) * dir[1] + (w[2] - p[2]) * dir[2] < -0.1 * r) continue;      // (behind it, or grazed)
      hit.push({ pc, w, d });
    }
    if (ball.tag === 'shot' || S.shots.size) for (const g of S.panes.values()) { if (g.broken) continue; const c = paneCentre(g), k = Math.max(0, Math.min(1.5, (c[0] - p[0]) * v[0] * H / (sp * sp * H * H) + (c[1] - p[1]) * v[1] * H / (sp * sp * H * H) + (c[2] - p[2]) * v[2] * H / (sp * sp * H * H))), near = add(p, mul(v, H * k)); if (Math.abs(c[0] - near[0]) < r + g.size[0] / 2 + 0.1 && Math.abs(c[1] - near[1]) < r + g.size[1] / 2 + 0.1 && Math.abs(c[2] - near[2]) < r + g.size[2] / 2 + 0.1) shatter(g, near, mul(v, 0.25), 'ball'); }
    if (!hit.length) return;
    hit.sort((a, b) => a.d - b.d || a.pc.id - b.pc.id);
    let E = 0.5 * ball.mass * sp * sp, did = 0; const cost0 = E, share = T.smashCost ?? 0.8;
    for (const { pc, w } of hit) {
      if (!S.pieces.has(pc.id)) continue;
      if (pc.fixed) unfix(pc);
      const mat = materials[pc.m], tough = pc.bid ? S.buildings.get(pc.bid)?.tough ?? 1 : 1, held = pc.joints.size > 0;
      if (pc.inner) { if (E > 250000) { E -= 200000; burst(pc, w); did++; } continue; }
      const carry = mul(v, 0.85);
      if (pc.m === 'steel') {
        // steel does not shatter: its joints tear and it goes along with the ball, bent
        if (!held || pc.kind !== 'part') continue;
        const cost = (T.smashSteel ?? 90000) * tough * Math.min(2.5, Math.max(0.5, pc.mass / 900)); if (E < cost) continue;
        E -= cost; touch(pc); for (const j of [...pc.joints]) dropJoint(j, 'tear');
        bi.ActivateBody(pc.bodyId); bi.SetLinearVelocity(pc.bodyId, V(add(velOf(pc.body), carry))); did++;
        emit({ type: 'dent', id: pc.id, dir: qRot(qInv(rotOf(pc.body)), dir), amount: 0.3, at: w });
        continue;
      }
      if (!mat.tough) continue;
      if (!held && pc.kind === 'chunk' && pc.gen >= 1 && pc.mass < ball.mass * 0.12) {
        // (loose rubble is swept along: it is paid for once, when it is set moving, not again every step it rides in front)
        const u = velOf(pc.body), along = u[0] * dir[0] + u[1] * dir[1] + u[2] * dir[2]; if (along > sp * 0.8) continue;
        const go = sp * 0.95 - along; bi.ActivateBody(pc.bodyId); bi.SetLinearVelocity(pc.bodyId, V(add(u, mul(dir, go)))); E -= 0.5 * pc.mass * go * go; continue;
      }
      const cost = breakEnergy(pc.size, mat) * (held ? T.jointedTough ?? 1.6 : 1) * tough * share; if (E < cost) continue;
      if (breakPiece(pc, { at: w, kick: Math.min(3, sp * 0.2), carry })) { E -= cost; did++; }
    }
    if (E < cost0) { const k = Math.sqrt(Math.max(0.02, E / cost0)); bi.SetLinearVelocity(ball.bodyId, V(mul(v, k))); }
    if (did) { S.lastAction = Math.max(S.lastAction, S.time); emit({ type: 'smash', at: hit[0].w, m: hit[0].pc.m, power: Math.min(1, cost0 / 900000), speed: sp, n: did }); }
  }
  /** R7: the cannon. A steel ball from `from` that arrives at `at`; it goes through what its energy pays for (smash) and is
   *  taken away a few seconds later. */
  function fire(at, from) {
    const t = tools.cannon, d = sub(at, from), n = len(d); why = '';
    if (!(n > 1)) { why = 'Too close to fire'; return false; }
    const fly = n / t.speed, vel = [d[0] / fly, d[1] / fly + (T.gravity ?? 9.81) * fly / 2, d[2] / fly];
    const pc = addPiece({ m: 'steel', size: [t.ball, t.ball, t.ball], at: [...from], kind: 'ball', tag: 'shot', mass: t.mass, awake: true, vel, shape: 'ball', origin: false, damp: [0.02, 1.2] });
    S.shots.add(pc); S.lastAction = S.time; emit({ type: 'fire', at: [...from], vel });
    S.timers.push({ at: S.time + t.stays, run: () => { S.shots.delete(pc); removePiece(pc, 'gone'); } });
    return true;
  }
  const ballG = () => (T.gravity ?? 9.81) * (T.ballFall ?? 1.5);
  const craneDef = c => ({ at: c.at, height: c.height, reach: c.base ? c.radius + 0.5 : c.reach, near: c.base ? 0.5 : c.near, ball: c.ballSize });
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function craneSwing(c, at, normal, power) {
    if (c.rope.cut) { why = 'The ball has been dropped'; return false; }
    const plan = swingPlan(craneDef(c), at, normal || [0, 0, 0], power ?? 1, ballG());
    if (!plan.ok) { why = plan.why; return false; }
    c.auto = { plan, phase: 'wind', t: 0, power: power ?? 1 }; c.slew = c.hoist = c.trolley = 0; c.swings++;
    c.rope.len = 500; c.rope.c.SetDistance(0, 500);               // (the drag line has the ball until it is let go)
    S.lastAction = S.time; emit({ type: 'craneWind', id: c.id, at: plan.at });
    return true;
  }
  function endAuto(c) {
    if (!c.auto) return;
    if (c.auto.phase === 'wind' && !c.rope.cut) { c.rope.len = dist(endWorld(c.rope.a), endWorld(c.rope.b)); c.rope.c.SetDistance(0, c.rope.len); }
    c.auto = null;
  }
  function tickCranes() {
    for (const c of S.cranes.values()) {
      const A = c.auto, was = c.tip; let working = false;
      if (c.base) { const p = posOf(c.base.pc.body); c.at = [p[0], p[2]]; c.angle = c.base.heading; c.height = p[1] - c.base.def.size[1] / 2 + c.base.def.crane.height; c.slew = c.trolley = 0; c.speed = 0; if (A?.phase === 'wind') {
        // (a ball crane on its way to a target hauls the ball back as it drives: the swing is laid from where its boom is now)
        const ca = Math.cos(c.angle), sa = Math.sin(c.angle), next = swingPlan(craneDef(c), [c.at[0] + ca * c.radius, A.plan.at[1], c.at[1] + sa * c.radius], [-ca, 0, -sa], A.power, ballG());
        if (next.ok) A.plan = next; A.plan.angle = c.angle; A.plan.radius = c.radius;
      } }
      if (A && c.rope.cut) c.auto = null;
      else if (A) {
        working = true; A.t += H; S.lastAction = S.time;
        const p = A.plan;
        if (A.phase === 'wind') {
          const da = wrap(p.angle - c.angle), dr = p.radius - c.radius, sl = (T.craneSlew ?? 0.7) * 2 * H, tr = (T.craneTrolley ?? 4) * 1.6 * H;
          c.angle += Math.max(-sl, Math.min(sl, da)); c.radius += Math.max(-tr, Math.min(tr, dr)); c.speed = 0;
          // the drag line: the ball is hauled to where it will be let go
          const bp = posOf(c.ball.body), to = sub(p.wind, bp), far = len(to), v = mul(to, Math.min(T.craneHaul ?? 9, 0.6 + far * 4) / Math.max(far, 1e-6));
          bi.ActivateBody(c.ball.bodyId); bi.SetLinearAndAngularVelocity(c.ball.bodyId, V(v), V2([0, 0, 0]));
          if (!c.base?.goto && ((Math.abs(da) < 0.004 && Math.abs(dr) < 0.03 && far < 0.25) || A.t > 14)) {
            bi.SetLinearAndAngularVelocity(c.ball.bodyId, V([0, 0, 0]), V2([0, 0, 0]));
            A.phase = 'swing'; A.t = 0; A.release = true;
          }
        } else if (A.phase === 'swing') {
          // free as a pendulum until it has been through the bottom and is coming back, or has stopped against something
          const v = velOf(c.ball.body), along = -(v[0] * p.back[0] + v[2] * p.back[1]);
          if (A.t > p.period * 0.62 || (A.t > p.period * 0.2 && along < 0.3)) { A.phase = 'settle'; A.t = 0; emit({ type: 'craneSwung', id: c.id }); }
        } else { const bp = posOf(c.ball.body), v = velOf(c.ball.body); if (A.t > 4 || (A.t > 0.5 && Math.hypot(bp[0] - c.tip[0], bp[2] - c.tip[2]) < 0.4 && Math.hypot(v[0], v[2]) < 0.5)) c.auto = null; }
      } else {
        const want = c.slew * (T.craneSlew ?? 0.7), acc = (T.craneAccel ?? 1.4) * H;
        c.speed += Math.max(-acc, Math.min(acc, want - c.speed));
        c.angle += c.speed * H;
        if (c.trolley) c.radius = Math.max(c.near, Math.min(c.reach, c.radius + c.trolley * (T.craneTrolley ?? 4) * 0.6 * H));
        if (c.hoist && !c.rope.cut) { c.rope.len = Math.max(c.rope.min, Math.min(c.height - 1.2, c.rope.len + c.hoist * (T.craneHoist ?? 2.2) * H)); c.rope.c.SetDistance(0, c.rope.len); }
        working = !!(c.slew || c.hoist || c.trolley);
        if (working) S.lastAction = S.time;
      }
      const tip = c.tip = [c.at[0] + Math.cos(c.angle) * c.radius, c.height, c.at[1] + Math.sin(c.angle) * c.radius];
      const moved = dist(tip, was) > 1e-6;
      // (once more after it stops: a kinematic body keeps the speed of its last move)
      if (moved || c.wasMoving) bi.MoveKinematic(c.hook.bodyId, R(tip), Q([0, 0, 0, 1]), H);
      c.wasMoving = moved;
      if (c.auto?.release) {                                         // let go: the rope is exactly as long as it hangs now
        c.auto.release = false; c.rope.len = dist(endWorld(c.rope.a), endWorld(c.rope.b)); c.rope.c.SetDistance(0, c.rope.len); emit({ type: 'craneLoose', id: c.id });
      }
      if (!c.rope.cut && (moved || working)) bi.ActivateBody(c.ball.bodyId);
      // steady: outside a swing the ball's sway against the hook dies away
      if (!c.rope.cut && c.auto?.phase !== 'swing' && c.auto?.phase !== 'wind' && c.ball.body.IsActive()) {
        // (it is held under the hook as if by a stiff tag line, and what sway is left dies: turning never whips it about)
        const v = velOf(c.ball.body), bp = posOf(c.ball.body), hv = [(tip[0] - was[0]) / H, 0, (tip[2] - was[2]) / H], k = Math.min(1, (T.craneDamp ?? 6) * H), hold = (T.craneHold ?? 9) * H;
        bi.SetLinearVelocity(c.ball.bodyId, V([v[0] + (hv[0] - v[0]) * k + (tip[0] - bp[0]) * hold, v[1], v[2] + (hv[2] - v[2]) * k + (tip[2] - bp[2]) * hold]));
      }
      if (!c.rope.cut || c.ball.body.IsActive()) smash(c.ball);
      if (working) { if (c.base) { c.base.ran += H; c.base.busy = true; } else c.ran += H; }
    }
  }

  // ---- machines that are driven: a heavy body steered by its speed (its push is limited, so a wall it cannot move
  // stops it), with a boom and a tool, a ball on a rope, or a bed for rubble (rules/vehicles.js)
  function addVehicle(def) {
    const D = VEHICLES[def.kind]; if (!D) throw new Error(`Unknown vehicle "${def.kind}"`);
    const heading = (def.angle || 0) * Math.PI / 180, at = [def.at[0], D.size[1] / 2 + 0.05, def.at[1]];
    const pc = addPiece({ m: 'steel', size: D.size, at, q: qEuler([0, -heading, 0]), kind: 'vehicle', tag: def.kind, mass: D.mass, friction: 0.05, damp: [0.1, 2.5] });
    pc.plough = true;
    const v = { id: def.id || `${def.kind}${S.vehicles.size + 1}`, kind: def.kind, def: D, pc, heading, in: { throttle: 0, steer: 0, boom: 0, reach: 0, work: false }, ran: 0, load: 0, busy: false, head: null, headKind: D.arm?.heads[0] || '', ext: D.arm?.start[0] || 0, elev: D.arm?.start[1] || 0, strike: 0, hits: new Map(), crane: null, tick: 0, said: '' };
    if (D.arm) { v.head = addPiece({ m: 'steel', size: [D.arm.head, D.arm.head, D.arm.head], at: headAt(D, at, heading, v.ext, v.elev), kind: 'head', tag: 'head', mass: D.mass * 0.06, gravity: 0, damp: [0.2, 6] }); v.head.plough = true; }
    if (D.crane) v.crane = addCrane({ id: `${v.id}-ball`, base: v, at: [at[0], at[2]], angle: def.angle || 0, reach: D.crane.reach, height: D.crane.height, ball: D.crane.ball, mass: D.crane.mass, rope: D.crane.rope });
    S.vehicles.set(v.id, v);
    emit({ type: 'vehicle', id: v.id, kind: v.kind, piece: pc.id, head: v.head?.id || 0, crane: v.crane?.id || null, ball: v.crane?.ball.id || 0 });
    return v;
  }
  // (how fast a machine's turn rate builds: full turn in about a third of a second; and the most its tracks can twist it
  // against drag, from its push at the end of the tracks over its turning inertia: push x half length / (mass x k^2))
  const turnAccel = D => D.turnAccel ?? D.turn * 3;
  const turnPush = D => D.turnPush ?? (D.push * D.size[0] / 2) / (D.mass * (D.size[0] ** 2 + D.size[2] ** 2) / 12);
  const boxDist = (pc, w) => { const l = toLocal(pc, w); return Math.hypot(Math.max(0, Math.abs(l[0]) - pc.size[0] / 2), Math.max(0, Math.abs(l[1]) - pc.size[1] / 2), Math.max(0, Math.abs(l[2]) - pc.size[2] / 2)); };
  /** Does any corner (or the middle) of piece b come within `reach` of piece a's box? */
  const touches = (a, b, reach) => { const h = b.size; if (boxDist(a, posOf(b.body)) < reach) return true; for (let i = 0; i < 8; i++) if (boxDist(a, toWorld(b, [(i & 1 ? 0.5 : -0.5) * h[0], (i & 2 ? 0.5 : -0.5) * h[1], (i & 4 ? 0.5 : -0.5) * h[2]])) < reach) return true; return false; };
  const machinePart = pc => pc.kind === 'hook' || pc.kind === 'vehicle' || pc.kind === 'head' || pc.kind === 'ball';
  /** One blow of the tool on the end of the boom: the breaker breaks masonry and bends steel, the shears cut steel and wood. */
  function strike(v) {
    const hp = posOf(v.head.body), reach = v.def.arm.head / 2 + 0.75; let best = null, bd = reach;
    for (const pc of S.pieces.values()) { if (machinePart(pc)) continue; const d = boxDist(pc, hp); if (d < bd) { bd = d; best = pc; } }
    if (!best) { emit({ type: 'hammer', at: hp, tool: v.headKind, miss: true }); return false; }
    const m = best.m, at = hp; let did = '';
    unfix(best); touch(best);
    if (v.headKind === 'breaker') {
      if (m === 'steel') { const n = (v.hits.get(best.id) || 0) + 1; v.hits.set(best.id, n); for (const j of [...best.joints]) { if (n >= 4) dropJoint(j, 'tear'); else if (j.steel) yieldJoint(j, 0.45 - n * 0.1); else dropJoint(j, 'blast'); } bi.ActivateBody(best.bodyId); emit({ type: 'dent', id: best.id, dir: [0, 0, 1], amount: 0.08, at }); did = n >= 4 ? 'torn' : 'bent'; }
      else { breakPiece(best, { at, kick: 1.4, force: true }); did = 'broke'; }
    } else {
      if (m === 'steel' || m === 'wood' || best.kind === 'weight') { if (!cutPiece(best, at)) { for (const j of [...best.joints]) dropJoint(j, 'blast'); bi.ActivateBody(best.bodyId); emit({ type: 'cut', id: best.id, at, m, halves: [best.id], axis: 0 }); } did = 'cut'; }
      else if (Math.min(...best.size) <= 0.42 || best.kind === 'chunk') { breakPiece(best, { at, kick: 1, force: true }); did = 'broke'; }
      else { emit({ type: 'hammer', at: hp, tool: v.headKind, miss: true, why: 'Too thick for the shears: use the breaker' }); v.said = 'Too thick for the shears: use the breaker'; return false; }
    }
    S.lastAction = S.time;
    emit({ type: 'hammer', at, tool: v.headKind, m, did });
    return true;
  }
  /** R7: a ball crane sent at a target turns to it, drives until its boom's end is over it, and lets the ball go. Any push
   *  on its own controls takes over again. Returns the controls for this step. */
  function goTo(v) {
    const G = v.goto, p = posOf(v.pc.body), dx = G.at[0] - p[0], dz = G.at[2] - p[2], d = Math.hypot(dx, dz), want = v.crane.radius;
    G.t += H;
    let da = Math.atan2(dz, dx) - v.heading; da = Math.atan2(Math.sin(da), Math.cos(da));
    const gap = d - want, here = Math.abs(gap) < 0.35 && Math.abs(da) < 0.035;
    if (here || G.t > 16) { v.goto = null; return { throttle: 0, steer: 0 }; }
    // (stuck against rubble or a wall for two seconds: swing from here)
    if (d < G.best - 0.15 || Math.abs(da) > 0.1 || gap < 0) { G.best = Math.min(G.best, d); G.stuck = 0; } else if ((G.stuck += H) > 2) { v.goto = null; return { throttle: 0, steer: 0 }; }
    return { throttle: Math.abs(da) < 0.4 ? Math.max(-1, Math.min(1, gap * 0.9)) : 0, steer: Math.max(-1, Math.min(1, da * 3.5)) };
  }
  function tickVehicles() {
    for (const v of S.vehicles.values()) {
      const sent = v.goto ? goTo(v) : null, D = v.def, I = sent ? { ...v.in, ...sent } : v.in, b = v.pc.body, auto = !!v.crane?.auto && !sent;
      const armOn = !!(D.arm && (I.boom || I.reach)), driving = !auto && (Math.abs(I.throttle) > 0.03 || Math.abs(I.steer) > 0.03), on = driving || armOn || (I.work && !!D.arm);
      if (on && !(sent && v.crane.auto)) v.ran += H;                  // (hauling the ball back while it drives is paid once)
      if (on) S.lastAction = S.time;
      v.busy = on || auto;
      if (!on && !auto && !b.IsActive() && !(v.head && v.head.body.IsActive())) continue;
      const q = rotOf(b), f = qRot(q, [1, 0, 0]), fl = Math.hypot(f[0], f[2]) || 1, fx = f[0] / fl, fz = f[2] / fl;
      v.heading = Math.atan2(fz, fx);
      if (on || auto || b.IsActive()) {
        const vel = velOf(b), ang = angOf(b), vf = vel[0] * fx + vel[2] * fz, lx = vel[0] - fx * vf, lz = vel[2] - fz * vf;
        // (the speed asked for builds up gently; holding it against a load takes up to the machine's full push)
        const want = auto ? 0 : I.throttle * (I.throttle >= 0 ? D.speed : D.reverse), pa = D.push / D.mass * H;
        v.cmd = (v.cmd || 0) + Math.max(-D.accel * H, Math.min(D.accel * H, want - (v.cmd || 0)));
        const nv = vf + Math.max(-pa, Math.min(pa, v.cmd - vf));
        // (heading grows to the right of the way it faces; turning about the up axis the other way)
        // Tracks turn on the spot (one runs forward, the other back): the turn rate asked for builds up at the machine's
        // turnAccel and is then HELD against the drag of the ground and the rubble, up to the torque its tracks have
        // (turnPush, rad/s2, from its push: a wall it cannot turn against still stops it). The old rule only nudged the
        // spin by 5 rad/s2 a step, which the ground's drag ate: the robot turned at 7 degrees a second (R3).
        // Wheels (the truck) only turn while rolling.
        const wy = auto ? 0 : -I.steer * D.turn * (D.wheels ? Math.max(-1, Math.min(1, nv / 2.5)) : 1);
        v.yaw = (v.yaw || 0) + Math.max(-turnAccel(D) * H, Math.min(turnAccel(D) * H, wy - (v.yaw || 0)));
        // (what the ground's drag takes off each step is won back by a small trim, never more than half the rate again)
        v.trim = Math.abs(v.yaw) < 1e-3 ? 0 : Math.max(-0.5 * Math.abs(v.yaw), Math.min(0.5 * Math.abs(v.yaw), (v.trim || 0) + (v.yaw - ang[1]) * 0.12));
        const grip = turnPush(D) * H, ny = ang[1] + Math.max(-grip, Math.min(grip, v.yaw + v.trim - ang[1]));
        if (on || auto) bi.ActivateBody(v.pc.bodyId);
        bi.SetLinearAndAngularVelocity(v.pc.bodyId, V([fx * nv + lx * 0.7, vel[1], fz * nv + lz * 0.7]), V2([ang[0] * 0.92, ny, ang[2] * 0.92]));
      }
      if (v.head) {
        const A = D.arm;
        if (armOn) { v.elev = Math.max(A.low, Math.min(A.high, v.elev + I.boom * (A.speed / Math.max(v.ext, 3)) * H)); v.ext = Math.max(A.min, Math.min(A.max, v.ext + I.reach * A.speed * H)); }
        const p = posOf(b), want = headAt(D, p, v.heading, v.ext, v.elev); want[1] = Math.max(want[1], A.head / 2 + 0.05);
        const hp = posOf(v.head.body), to = sub(want, hp), far = len(to);
        if (far > 0.02 || on) { bi.ActivateBody(v.head.bodyId); bi.SetLinearAndAngularVelocity(v.head.bodyId, V(mul(to, Math.min(A.speed * 2.2, far * 12) / Math.max(far, 1e-6))), V2([0, 0, 0])); }
        else if (v.head.body.IsActive()) bi.SetLinearAndAngularVelocity(v.head.bodyId, V([0, 0, 0]), V2([0, 0, 0]));
        if (I.work && S.time >= v.strike) { v.strike = S.time + A.rate; strike(v); }
      }
      // rubble that had set gives way in front of a machine, and what it leans on wakes
      if ((on || auto) && (v.tick++ % 8) === 0) {
        const p = posOf(b), reach = D.size[0] / 2 + 2.2, pts = [p]; if (v.head) pts.push(posOf(v.head.body));
        const sp = len(velOf(b)), ram = !D.arm && !D.crane && (D.wheels ? sp > 3 : Math.abs(I.throttle) > 0.3), hit = [];
        for (const pc of S.pieces.values()) { if (machinePart(pc)) continue; for (const c of pts) { const d = dist(posOf(pc.body), c); if (d < reach + Math.max(...pc.size) / 2) { if (pc.fixed) unfix(pc); else if (pc.kind === 'part' && d < reach) touch(pc); if (ram && pc.kind === 'part' && pc.joints.size && touches(v.pc, pc, D.wheels ? 0.4 : 1.3)) hit.push(pc); break; } } }
        // the blade (or the bull bar) bites: what it is pushed into at speed breaks or bends, it does not just lean on it
        for (const pc of hit) { if (!S.pieces.has(pc.id)) continue; if (pc.m === 'steel') { for (const j of [...pc.joints]) if (j.steel) yieldJoint(j, 0.5); else dropJoint(j, 'blast'); } else breakPiece(pc, { at: posOf(pc.body), kick: 1 + sp * 0.3, force: true }); emit({ type: 'hammer', at: posOf(v.pc.body), tool: 'ram', m: pc.m, did: 'broke' }); }
      }
    }
  }
  /** What a machine's button does: change the tool on the boom, load rubble, swing the ball. */
  function vehicleAct(v, action, cmd) {
    const D = v.def; why = '';
    if (action === 'head' && D.arm) { const i = D.arm.heads.indexOf(v.headKind); v.headKind = D.arm.heads[(i + 1) % D.arm.heads.length]; emit({ type: 'headChange', id: v.id, head: v.headKind }); return v.headKind; }
    if (action === 'load' && D.bed) {
      if (v.load >= D.bed) { why = 'The truck is full'; return 0; }
      const p = posOf(v.pc.body), c = [p[0] + Math.cos(v.heading) * (D.size[0] / 2 + 1.6), 1, p[2] + Math.sin(v.heading) * (D.size[0] / 2 + 1.6)]; let n = 0;
      const near = [...S.pieces.values()].filter(pc => pc.kind === 'chunk' && Math.hypot(posOf(pc.body)[0] - c[0], posOf(pc.body)[2] - c[2]) < 4.8 && posOf(pc.body)[1] < 4 && pc.size[0] * pc.size[1] * pc.size[2] < 14);
      for (const pc of near) { if (v.load >= D.bed) break; emit({ type: 'hauled', at: posOf(pc.body), m: pc.m, size: pc.size, to: p }); removePiece(pc, 'hauled'); v.load++; n++; }
      if (!n) why = 'No rubble in front of the truck'; else { v.ran += 1.5; S.lastAction = S.time; }
      return n;
    }
    if (action === 'swing' && v.crane) {
      const c = v.crane; if (c.auto) return false;
      const bp = posOf(c.ball.body), tip = c.tip;
      if (cmd.at) {                                                  // sent at a target: it drives up by itself
        const p = posOf(v.pc.body), y = Math.max(c.ballSize / 2 + 0.2, Math.min(c.height - c.ballSize / 2 - 3.2, cmd.at[1]));
        if (!craneSwing(c, [tip[0], y, tip[2]], [-Math.cos(v.heading), 0, -Math.sin(v.heading)], cmd.power ?? 1)) return false;
        v.goto = { at: [...cmd.at], t: 0, stuck: 0, best: Math.hypot(cmd.at[0] - p[0], cmd.at[2] - p[2]) };
        return true;
      }
      return craneSwing(c, [tip[0], Math.max(bp[1], c.ballSize / 2 + 0.2), tip[2]], [-Math.cos(v.heading), 0, -Math.sin(v.heading)], cmd.power ?? 1);
    }
    if (action === 'hoist' && v.crane) { v.crane.hoist = Math.max(-1, Math.min(1, cmd.dir || 0)); return true; }
    return false;
  }

  // ---- upkeep: settle debris, keep the count down, measure the goals
  function upkeep() {
    let moving = 0;
    const loose = [], tied = new Set(); for (const r of S.ropes.values()) if (!r.cut) { if (r.a.pc) tied.add(r.a.pc); if (r.b.pc) tied.add(r.b.pc); }
    for (const pc of S.pieces.values()) {
      if (pc.kind === 'hook' || pc.kind === 'head' || pc.fixed) continue;
      const awake = pc.body.IsActive();
      // (a weight or a ball on its rope loses its swing to the air, and a gentle swing does not keep a job open)
      const hangs = (pc.kind === 'ball' || pc.kind === 'weight') && tied.has(pc);
      // (R3, owner 12-25: a cut mast that starts to tip slowly read as "nothing moving" and the job was judged before it
      // fell. Moving now also means: turning (angular speed), a tall piece creeping (lower bar), or a building part off
      // its home and still awake — leaning, not yet settled)
      if (awake) { const v = velOf(pc.body), w = len(angOf(pc.body)), tall = Math.max(...pc.size) > 3, off = pc.kind === 'part' && pc.home && dist(posOf(pc.body), pc.home) > 0.3;
        if (len(v) > (hangs ? 2.5 : tall ? 0.12 : 0.35) || (!hangs && w > (tall ? 0.04 : 0.12)) || (off && (len(v) > 0.03 || w > 0.01))) moving++; pc.still = 0; if (hangs && !pc.plough) bi.SetLinearVelocity(pc.bodyId, V(mul(v, 0.985))); } else pc.still += 0.25;
      if (pc.kind === 'chunk') {
        const p = posOf(pc.body);
        if (p[1] < -3 || Math.abs(p[0]) > 300 || Math.abs(p[2]) > 300) { removePiece(pc, 'gone'); continue; }
        loose.push(pc);
        // settled rubble on the ground turns to stone: it never wakes again (cheap piles)
        if (!awake && pc.still >= (T.settleAfter ?? 2.5) && p[1] < 1.6 && !tied.has(pc)) {
          bi.SetMotionType(pc.bodyId, J.EMotionType_Static, J.EActivation_DontActivate); bi.SetObjectLayer(pc.bodyId, L_STATIC); pc.fixed = true;
        }
      }
    }
    const max = T.maxChunks ?? 420;
    if (loose.length > max) {
      loose.sort((a, b) => (a.size[0] * a.size[1] * a.size[2]) - (b.size[0] * b.size[1] * b.size[2]));
      for (let i = 0; i < loose.length - max; i++) { emit({ type: 'crumble', at: posOf(loose[i].body), m: loose[i].m, size: loose[i].size, vel: [0, 0, 0], quiet: true }); removePiece(loose[i], 'dust'); }
    }
    S.moving = moving;
    S.quiet = moving === 0 ? S.quiet + 0.25 : 0;
  }
  function stats() {
    const out = {};
    for (const B of S.buildings.values()) {
      const line = S.watch.find(w => w.building === B.id)?.line ?? 0;
      let standing = 0, above = 0, top = 0;
      for (const pc of B.parts) { if (!S.pieces.has(pc.id) || !pc.home) continue; const p = posOf(pc.body); if (dist(p, pc.home) < (T.standingSlack ?? 0.6) + pc.home[1] * 0.008) standing++; }      // (a high tower settles a little under its own weight)
      for (const pc of S.pieces.values()) { if (pc.bid !== B.id) continue; const p = posOf(pc.body); if (p[1] > line) above += pc.mass; const t = p[1] + Math.min(...pc.size) / 2; if (t > top) top = t; }
      out[B.id] = { above: Math.min(1, above / B.mass), standing: standing / B.count, top, hurt: !!B.hurt };
    }
    // zones to be cleared: how many pieces of rubble lie in each (machines and standing parts do not count)
    for (const z of S.zones || []) {
      let n = 0;
      for (const pc of S.pieces.values()) { if (machinePart(pc) || pc.kind === 'weight') continue; const p = posOf(pc.body); if (p[0] < z.min[0] || p[0] > z.max[0] || p[2] < z.min[1] || p[2] > z.max[1] || p[1] > 6) continue; if (pc.home && dist(p, pc.home) < 1) continue; if (pc.size[0] * pc.size[1] * pc.size[2] < 0.1) continue; n++; }
      z.peak = Math.max(z.peak, n); out[z.id] = { above: 0, standing: 0, top: 0, hurt: false, count: n, peak: z.peak };
    }
    return out;
  }

  /** (R9) A rusty building ({ rusty: 0.1 } = a tenth of its strength left) holds while it stands; once a quarter of it is really
   *  falling its joints are rotten: an old ship breaks up when she comes off her blocks instead of landing in one piece. */
  function checkRust() {
    for (const B of S.buildings.values()) {
      if (!B.rusty) continue;
      let n = 0; for (const pc of B.parts) if (S.pieces.has(pc.id) && pc.body.IsActive() && pc.body.GetLinearVelocity().GetY() < -2) n++;
      if (n < B.parts.length * 0.25) continue;
      const k = B.rusty; B.rusty = 0;
      for (const j of S.joints) if (j.a.bid === B.id || j.b?.bid === B.id) { j.str = { ...j.str, pull: j.str.pull * k, slide: j.str.slide * k, twist: j.str.twist * k, yield: j.str.yield * k }; if (j.state === 'plastic') setFriction(j, j.str.yield * (j.soft || 1)); }
    }
  }
  function step() {
    tickCharges();
    tickVehicles();
    tickCranes();
    tickRopes();
    for (let i = S.timers.length - 1; i >= 0; i--) if (S.time >= S.timers[i].at) { const t = S.timers[i]; S.timers.splice(i, 1); t.run(); }
    jolt.Step(H, 1);
    S.time += H; S.steps++;
    checkJoints();
    if (S.impacts.length) handleImpacts();
    if (S.steps % 2 === 0) checkGlass(); else checkRust();
    if (S.steps % 15 === 0) upkeep();
  }

  /** Poses of every body that moved this step (and of those that just fell asleep): [id, x, y, z, qx, qy, qz, qw] each. */
  function poses(all = false) {
    const out = [];
    for (const pc of S.pieces.values()) {
      const awake = pc.body.IsActive();
      if (!awake && !pc.awakeBefore && !all) continue;
      pc.awakeBefore = awake;
      const p = posOf(pc.body), q = rotOf(pc.body);
      out.push(pc.id, p[0], p[1], p[2], q[0], q[1], q[2], q[3]);
    }
    return out;
  }
  /** Ropes, charges and cranes as the page draws them. */
  function extras() {
    return {
      vehicles: [...S.vehicles.values()].map(v => ({ id: v.id, kind: v.kind, piece: v.pc.id, at: posOf(v.pc.body), heading: v.heading, ran: v.ran, busy: v.busy, load: v.load, head: v.head ? posOf(v.head.body) : null, headKind: v.headKind, ext: v.ext, elev: v.elev, work: v.in.work, throttle: v.in.throttle, steer: v.in.steer, crane: v.crane?.id || null, phase: v.goto ? 'drive' : v.crane?.auto?.phase || '', dropped: v.crane ? v.crane.rope.cut : false, said: v.said })),
      ropes: [...S.ropes.values()].filter(r => !r.cut).map(r => ({ id: r.id, a: endWorld(r.a), b: endWorld(r.b), len: r.len, tension: Math.round(r.tension), winch: r.winch, stall: !!r.stall, placed: r.placed, used: r.used, crane: r.crane || null })),
      charges: [...S.charges.values()].map(c => ({ id: c.id, kind: c.kind, at: c.at, delay: c.delay, armed: c.armed, group: c.group || 0, left: c.armed ? Math.max(0, c.t - S.time) : c.delay })),
      cranes: [...S.cranes.values()].map(c => ({ id: c.id, base: c.base ? c.base.id : null, angle: c.angle, radius: c.radius, ran: c.ran, rope: c.rope.cut ? 0 : c.rope.len, dropped: c.rope.cut, tip: c.tip, ball: S.pieces.has(c.ball.id) ? posOf(c.ball.body) : null, phase: c.auto?.phase || '', plan: c.auto ? { at: c.auto.plan.at, pivot: c.auto.plan.pivot, len: c.auto.plan.len, back: c.auto.plan.back, theta: c.auto.plan.theta } : null, swings: c.swings })),
    };
  }

  /** Commands from the player. */
  function act(cmd) {
    switch (cmd.type) {
      case 'place': { const c = place(cmd.tool, cmd.piece, cmd.at); return c ? c.id : 0; }
      case 'fire': return fire(cmd.at, cmd.from);
      case 'placeMany': return placeMany(cmd.tool, cmd.spots);
      case 'floorSpots': return floorSpots(cmd.piece);
      case 'unplace': return unplace(cmd.id);
      case 'delay': { const c = S.charges.get(cmd.id); if (!c || c.armed) return false; const d = Math.max(0, Math.min(T.maxDelay ?? 6, cmd.delay)); for (const x of group(c)) if (!x.armed) x.delay = d; return true; }
      case 'detonate': return detonate();
      case 'rope': { const r = addRope(cmd.a, cmd.b, { slack: cmd.slack || 0 }); return r ? r.id : 0; }
      case 'unrope': { const r = S.ropes.get(cmd.id); if (!r || r.cut || r.used || !r.placed) return false; r.cut = true; sys.RemoveConstraint(r.c); S.ropes.delete(r.id); emit({ type: 'ropeGone', id: r.id }); return true; }
      case 'winch': { const r = S.ropes.get(cmd.id); if (!r || r.cut) return false; r.winch = Math.sign(cmd.dir || 0); if (!r.winch) r.stall = false; return true; }
      case 'cut': { const r = S.ropes.get(cmd.id); if (!r || r.cut) return false; cutRope(r, 'cut'); return true; }
      case 'crane': { const c = S.cranes.get(cmd.id); if (!c) return false; const on = cmd.slew || cmd.hoist || cmd.trolley; if (on && c.auto) { if (c.auto.phase === 'swing') return false; endAuto(c); } if (cmd.slew != null) c.slew = Math.max(-1, Math.min(1, cmd.slew)); if (cmd.hoist != null) c.hoist = Math.max(-1, Math.min(1, cmd.hoist)); if (cmd.trolley != null) c.trolley = Math.max(-1, Math.min(1, cmd.trolley)); return true; }
      case 'craneSwing': { const c = S.cranes.get(cmd.id); if (!c) return false; why = ''; return craneSwing(c, cmd.at, cmd.normal, cmd.power); }
      case 'drive': { const v = S.vehicles.get(cmd.id); if (!v) return false; if (v.goto && (Math.abs(cmd.throttle || 0) > 0.1 || Math.abs(cmd.steer || 0) > 0.1)) { v.goto = null; endAuto(v.crane); } for (const k of ['throttle', 'steer', 'boom', 'reach']) if (cmd[k] != null) v.in[k] = Math.max(-1, Math.min(1, cmd[k])); if (cmd.work != null) v.in.work = !!cmd.work; return true; }
      case 'vact': { const v = S.vehicles.get(cmd.id); return v ? vehicleAct(v, cmd.action, cmd) : false; }
      case 'drop': { const c = S.cranes.get(cmd.id); if (!c || c.rope.cut) return false; endAuto(c); cutRope(c.rope, 'cut'); return true; }
      default: return false;
    }
  }

  return {
    load, step, poses, extras, act, stats, clear,
    drain() { const e = S.events; S.events = []; return e; },
    // (quiet is never longer than the time since the last blast, cut or blow: the frame a blast fires in is not quiet,
    // even though the count of moving things is only refreshed four times a second — R3, the masts judged on the bang)
    get time() { return S.time; }, get why() { return why; }, get quiet() { return S.lastAction >= 0 ? Math.min(S.quiet, Math.max(0, S.time - S.lastAction)) : S.quiet; }, get moving() { return S.moving || 0; }, get lastAction() { return S.lastAction; },
    get counts() { return { ...S.counts, pieces: S.pieces.size, joints: S.joints.size, chunks: S.chunks, awake: [...S.pieces.values()].filter(p => p.body.IsActive()).length }; },
    state: S, H,
    // (tests and the page's picking use these)
    pieceAt(id) { const pc = S.pieces.get(id); return pc ? { at: posOf(pc.body), q: rotOf(pc.body), size: pc.size, m: pc.m, kind: pc.kind, bid: pc.bid, paint: pc.paint, tag: pc.tag } : null; },
    findPart(bid, test) { const B = S.buildings.get(bid); return B ? B.parts.filter(pc => S.pieces.has(pc.id) && test(pc, pc.home)) : []; },
    wake(id) { const pc = S.pieces.get(id); if (pc) bi.ActivateBody(pc.bodyId); },
    destroy() { clear(); J.destroy(jolt); },
  };
}
