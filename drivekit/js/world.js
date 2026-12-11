// Drive Kit — one Jolt physics world with a LOCAL ORIGIN.
//
// Hosts give world coordinates (Realm Kit worlds reach 64 km, where 32-bit floats are only ~4 mm apart — too coarse for
// stable contacts). Jolt only ever sees `world − origin`; the origin is moved (re-origin) when the focus vehicle's
// ground patch is rebuilt, and every body is shifted by the same amount, so nothing moves in the world.
//
//   const w = createWorld(J, { gravity: -9.81 })
//   w.toLocal([x, y, z]) / w.toWorld([x, y, z])      arrays, world <-> physics
//   w.setOrigin([x, y, z])                           shifts every body (keeps velocities)
//   w.addStatic(shapeSettings, worldPos, quat?, { friction }) → body     w.removeBody(body)
//   w.step(dt)                                        one fixed step (Jolt collision steps: 1)
//   w.dispose()
export const LAYER_STATIC = 0, LAYER_MOVING = 1;
/** R6: tree trunks (and rocks given as posts) — hit by vehicle bodies but NOT by the wheels' ground test, so a tyre
 *  never climbs a trunk (the rover rode up a post nose-high and sat in the bark). LAYER_WHEEL is the wheels' test layer:
 *  it sees the ground and test-track statics only. */
export const LAYER_POST = 2, LAYER_WHEEL = 3;

export function createWorld(J, { gravity = -9.81 } = {}) {
  const settings = new J.JoltSettings();
  const objFilter = new J.ObjectLayerPairFilterTable(4);
  objFilter.EnableCollision(LAYER_STATIC, LAYER_MOVING);
  objFilter.EnableCollision(LAYER_MOVING, LAYER_MOVING);
  objFilter.EnableCollision(LAYER_POST, LAYER_MOVING);
  objFilter.EnableCollision(LAYER_WHEEL, LAYER_STATIC);
  const bp = new J.BroadPhaseLayerInterfaceTable(4, 2);
  bp.MapObjectToBroadPhaseLayer(LAYER_STATIC, new J.BroadPhaseLayer(0));
  bp.MapObjectToBroadPhaseLayer(LAYER_MOVING, new J.BroadPhaseLayer(1));
  bp.MapObjectToBroadPhaseLayer(LAYER_POST, new J.BroadPhaseLayer(0));
  bp.MapObjectToBroadPhaseLayer(LAYER_WHEEL, new J.BroadPhaseLayer(1));
  settings.mObjectLayerPairFilter = objFilter;
  settings.mBroadPhaseLayerInterface = bp;
  settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, objFilter, 4);
  settings.mMaxWorkerThreads = 0;
  const jolt = new J.JoltInterface(settings);
  J.destroy(settings);
  const system = jolt.GetPhysicsSystem();
  const bi = system.GetBodyInterface();
  const g = new J.Vec3(0, gravity, 0); system.SetGravity(g); J.destroy(g);

  const origin = [0, 0, 0];
  const bodies = new Set();          // every body we added (shifted on re-origin)
  const tv = new J.Vec3(0, 0, 0), trv = new J.RVec3(0, 0, 0);
  const W = {
    J, jolt, system, bi, origin, bodies,
    gravity,
    toLocal: p => [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]],
    toWorld: p => [p[0] + origin[0], p[1] + origin[1], p[2] + origin[2]],
    setGravity(y) { W.gravity = y; const v = new J.Vec3(0, y, 0); system.SetGravity(v); J.destroy(v); },
    /** Move the origin to `o` (world); every body is moved by the difference so nothing moves in the world. */
    setOrigin(o) {
      const dx = o[0] - origin[0], dy = o[1] - origin[1], dz = o[2] - origin[2];
      if (!dx && !dy && !dz) return;
      origin[0] = o[0]; origin[1] = o[1]; origin[2] = o[2];
      for (const b of bodies) {
        const p = b.GetPosition();
        trv.Set(p.GetX() - dx, p.GetY() - dy, p.GetZ() - dz);
        bi.SetPosition(b.GetID(), trv, J.EActivation_DontActivate);
      }
    },
    /** A static body from shape settings at a world position. */
    addStatic(shapeSettings, at, q = [0, 0, 0, 1], { friction = 1, restitution = 0, layer = LAYER_STATIC } = {}) {
      const shape = shapeSettings.Create().Get();
      const l = W.toLocal(at);
      const pos = new J.RVec3(l[0], l[1], l[2]), rot = new J.Quat(q[0], q[1], q[2], q[3]);
      const cs = new J.BodyCreationSettings(shape, pos, rot, J.EMotionType_Static, layer);
      cs.mFriction = friction; cs.mRestitution = restitution;
      const body = bi.CreateBody(cs);
      J.destroy(cs); J.destroy(pos); J.destroy(rot); J.destroy(shapeSettings);
      bi.AddBody(body.GetID(), J.EActivation_DontActivate);
      bodies.add(body);
      return body;
    },
    removeBody(body) {
      if (!body || !bodies.has(body)) return;
      bodies.delete(body);
      const id = body.GetID();
      bi.RemoveBody(id); bi.DestroyBody(id);
    },
    step(dt) { jolt.Step(dt, 1); },
    /** Box / cylinder / sphere shape settings (helpers for hosts). */
    box(hx, hy, hz) { const v = new J.Vec3(hx, hy, hz); const s = new J.BoxShapeSettings(v, Math.min(0.05, hx * 0.2, hy * 0.2, hz * 0.2)); J.destroy(v); return s; },
    cylinder(halfH, r) { return new J.CylinderShapeSettings(halfH, r, Math.min(0.05, r * 0.2)); },
    sphere(r) { return new J.SphereShapeSettings(r); },
    dispose() {
      for (const b of [...bodies]) W.removeBody(b);
      J.destroy(tv); J.destroy(trv);
      J.destroy(jolt);
    },
  };
  return W;
}
