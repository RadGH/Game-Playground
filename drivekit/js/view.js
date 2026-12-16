// Drive Kit — a vehicle drawn: the Vehicle Kit model placed at the physics pose (blended between steps), every wheel on
// its own suspension travel, steering and spin; the rover's sliding pillar legs follow their wheels.
//
//   const view = createVehicleView({ THREE, veh, scene, paint })   veh = drive.addVehicle(...)
//   view.update()             each frame after drive.step (reads veh.pose)
//   view.model, view.dispose()
import { buildModel, suspendModel, setMarks, animateModel } from '../../vehiclekit/js/kit.js';

// R6 (owner report 313: "Jeep and rover are too dark compared to the rest of the environment"; painter's rule: no
// black). Vehicle Kit paints by vertex colour over its atlas: olive × the atlas came out ~8 % bright, and plain Lambert
// in shade went to black next to the realm's painted, sky-lit ground. Drive Kit draws its vehicles with a copy of the
// material whose darks are opened up (GAMMA on the painted colour), lifted (×LIFT) and keeps a share of its own colour in the shade (FILL), so they sit in the scene.
export const VEHICLE_LIFT = 1.3, VEHICLE_FILL = 0.22, VEHICLE_GAMMA = 0.72;
const lifted = new WeakMap();
function liftedMaterial(THREE, m) {
  if (lifted.has(m)) return lifted.get(m);
  const c = m.clone();
  c.color.multiplyScalar(VEHICLE_LIFT);
  c.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(' + VEHICLE_GAMMA.toFixed(2) + '));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ' + VEHICLE_FILL.toFixed(2) + ';'); };
  c.customProgramCacheKey = () => 'dk-lift';
  c.name = (m.name || 'vehicle') + ' (drive, lifted)';
  lifted.set(m, c);
  return c;
}

export function createVehicleView({ THREE, veh, scene, paint = null, trim = null, shadows = false, marks = null }) {
  // H6: a stand-in shell (the motorbike until Vehicle Kit makes it: the bicycle at 1.3×, its own paint)
  const stand = veh.def.standIn, k = stand?.scale || 1;
  const model = buildModel(veh.model, { paint: paint || stand?.paint || undefined, trim: trim || stand?.trim || undefined });
  if (k !== 1) model.scale.setScalar(k);
  model.traverse(o => { if (o.isMesh && o.material?.userData?.kind === 'vehicle') o.material = liftedMaterial(THREE, o.material); });
  model.name = 'drive ' + veh.model;
  const U = model.userData;
  const byName = new Map(U.wheels.map(w => [w.name, w]));
  const wheels = veh.phys.wheels.map(w => byName.get(w.name));
  // the sliding leg (Vehicle Kit `strut` mover) cloned onto every wheel's pivot: it moves with the suspension and steers
  const strut = U.movers.find(m => m.kind === 'strut' && m.node);
  if (strut) {
    strut.node.parent.visible = false;
    for (const w of wheels) {
      const leg = strut.node.clone(); leg.name = w.name + ' leg';
      if (w.side < 0) leg.rotation.y = Math.PI;
      w.pivot.add(leg);
    }
  }
  const steering = U.movers.find(m => m.kind === 'steering_wheel' && m.node)?.node;
  // H6: a bicycle's handlebars turn with the front wheel, its cranks with the back wheel (pedalling)
  const bars = U.movers.find(m => m.kind === 'handlebars' && m.node)?.node, cranks = U.movers.find(m => m.kind === 'crank' && m.node)?.node;
  // H7: the motorbike's fork turns about its raked axis; its swingarm follows the back wheel's suspension
  const fork = U.movers.find(m => m.kind === 'fork' && m.node), arm = U.movers.find(m => m.kind === 'swingarm' && m.node);
  const armWheel = arm ? veh.phys.wheels.findIndex(w => w.name === arm.wheel) : -1, armAt = arm ? U.wheels.find(w => w.name === arm.wheel).at[1] : 0;
  const forkAxis = fork ? new THREE.Vector3(...fork.axis).normalize() : null;
  if (marks) setMarks(model, marks);
  const pedal = veh.def.kind === 'bike' && !stand;
  // ---- F4: craft. The rowboat's oars row with the stroke; the rower's hands ride their handles (the inboard end of each
  // oar, found from its own mesh); a canoe paddler holds a code-built paddle that sweeps along the side; the sled's
  // driver kicks. No water inside a boat's hull: a depth-only cover at the gunwale-low water line hides it.
  const V3 = () => new THREE.Vector3();
  const oars = (U.movers || []).filter(m => m.kind === 'oar' && m.node).map(m => {
    const g = m.node.geometry; g.computeBoundingBox();
    const b = g.boundingBox, size = b.getSize(V3()), ax = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
    const lo = b.getCenter(V3()), hi = lo.clone(); lo[ax] = b.min[ax]; hi[ax] = b.max[ax];
    const handle = (Math.abs(b.min[ax]) < Math.abs(b.max[ax]) ? lo : hi).clone().lerp(b.getCenter(V3()), 0.05);
    return { m, handle };
  });
  let mask = null;
  if (veh.def.craft === 'boat' && veh.def.float && veh.model !== 'raft') {
    const F = veh.def.float, sh = new THREE.Shape();
    sh.absellipse(0, 0, F.beam * 0.47, F.length * 0.47, 0, Math.PI * 2, false, 0);
    const geo = new THREE.ShapeGeometry(sh, 24).rotateX(-Math.PI / 2);
    mask = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false }));
    mask.position.set(0, 0.2, F.centre || 0); mask.renderOrder = 1;   // (after the hull and riders — before them it hid the floor too — and before the water) mask.name = 'no water in the hull';
    model.add(mask);
  }
  const paddleMat = new THREE.MeshLambertMaterial({ color: '#b07f4f' }), bladeMat = new THREE.MeshLambertMaterial({ color: '#9a6a3c' });
  const paddles = new Map();      // seat index → the paddle held there
  function paddle() {
    const g = new THREE.Group(); g.name = 'paddle';
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 1.18, 8), paddleMat); shaft.position.y = -0.55; g.add(shaft);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.035), paddleMat); grip.position.y = 0.04; g.add(grip);
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.5, 10, 1).scale(1, 1, 0.2), bladeMat); blade.position.y = -1.32; g.add(blade);
    if (shadows) g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    model.add(g); return g;
  }
  const crew = new Map();         // seat index → { hands: [l, r] world, feet?: [l, r] world, lean } (session pins the rider with it)
  const seatsOf = veh.seats?.list || [];
  const toW = (x, y, z) => model.localToWorld(V3().set(x, y, z));
  function craftPose() {
    const st = veh.state; if (!st) return;
    const ph = st.stroke || 0, pull = Math.sin(ph) > 0;
    if (oars.length) {
      animateModel(model, { row: ph });
      model.updateMatrixWorld(true);
      const hw = oars.map(o => o.m.node.localToWorld(o.handle.clone()));
      const seat = seatsOf.find(s => s.pose === 'row');
      // (the rower faces the stern: their left hand holds the oar on the boat's right, -x)
      if (seat) crew.set(seat.i, { hands: (oars[0].m.side < 0 ? [hw[0], hw[1]] : [hw[1], hw[0]]).map(v => [v.x, v.y, v.z]), lean: -0.32 * Math.cos(ph) });
    }
    for (const s of seatsOf) {
      if (s.pose === 'paddle' && s.who != null) {
        const z0 = s.at[2], zc = 0.36 * Math.cos(ph), lift = pull ? 0 : 0.12 * -Math.sin(ph), side = s.role === 'driver' ? 1 : -1;
        const low = [side * 0.34, 0.3 + lift, z0 + 0.3 + zc], top = [side * 0.07, 0.74 + lift * 0.5, z0 + 0.28 + zc * 0.55];
        const P = paddles.get(s.i) || paddles.set(s.i, paddle()).get(s.i);
        const a = V3().set(...top), b = V3().set(...low), d = b.clone().sub(a).normalize();
        P.position.copy(a); P.quaternion.setFromUnitVectors(V3().set(0, -1, 0), d); P.visible = true;
        crew.set(s.i, { hands: [low, top].map(h => toW(...h)).map(v => [v.x, v.y, v.z]), lean: 0.12 * Math.cos(ph) });
        if (side < 0) { const c = crew.get(s.i); c.hands.reverse(); }
      } else if (paddles.has(s.i)) paddles.get(s.i).visible = false;
      if (s.pose === 'stand' && veh.def.craft === 'sled' && s.role === 'driver') {
        const H = veh.spec.sockets.seats[s.i].hands, F = s.feet;
        // the kick: one foot pushes back along the snow on the stroke, comes forward lifted
        const k = st.rpm > 1 ? 1 : 0, back = k * (pull ? 0.55 * (1 - Math.cos(ph)) / 2 + 0.0 : 0.55 * (1 + Math.cos(ph)) / 2 * 0.6);
        const foot = [F[1][0] - 0.06 * k, k ? (pull ? 0.0 : 0.16 * -Math.sin(ph) + 0.02) : F[1][1], F[1][2] - back];
        crew.set(s.i, { hands: H.map(h => toW(...h)).map(v => [v.x, v.y, v.z]), feet: [toW(...F[0]), toW(...foot)].map(v => [v.x, v.y, v.z]), lean: 0.1 + 0.08 * k });
      } else if (s.pose === 'stand' && veh.spec.sockets.seats[s.i].hands) {
        crew.set(s.i, { hands: veh.spec.sockets.seats[s.i].hands.map(h => toW(...h)).map(v => [v.x, v.y, v.z]), lean: 0.05 * Math.sin(ph * 0.5) });
      }
    }
  }
  let lastSpin = 0;
  if (shadows) model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(model);
  const front = veh.phys.wheels.findIndex(w => veh.def.axles[w.axle].steer > 0);
  return {
    model,
    /** H7: show these Vehicle Kit module marks (rack, plating, mast, drone, engine) → the names shown */
    setMarks(names) { return setMarks(model, names); },
    update() {
      const P = veh.pose;
      model.position.set(P.pos[0], P.pos[1], P.pos[2]);
      model.quaternion.set(P.quat[0], P.quat[1], P.quat[2], P.quat[3]);
      for (let i = 0; i < wheels.length; i++) {
        const w = wheels[i], p = P.wheels[i]; if (!w) continue;
        w.pivot.position.y = p.y / k;
        w.pivot.rotation.y = p.steer;
        w.spin.rotation.x = p.spin;
      }
      if (steering && front >= 0) steering.rotation.y = -P.wheels[front].steer * 5;
      if (bars && front >= 0) bars.rotation.y = P.wheels[front].steer;
      if (fork && front >= 0) fork.node.quaternion.setFromAxisAngle(forkAxis, P.wheels[front].steer);
      if (arm && armWheel >= 0) suspendModel(model, { [arm.wheel]: P.wheels[armWheel].y / k - armAt }, { wheels: false });
      if (cranks && pedal) {
        // the wheel's angle wraps round: turn the cranks by its change (a little over half the wheel's turn, a mid gear)
        const sp = P.wheels[P.wheels.length - 1].spin; let dd = sp - lastSpin; lastSpin = sp;
        while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI;
        cranks.rotation.x += dd * 0.55;
      }
      if (veh.def.craft) { model.updateMatrixWorld(true); craftPose(); }
    },
    /** F4: how a craft's rider holds on at seat i — { hands, feet?, lean } in world terms (null: an ordinary seat). */
    crew(i) { return crew.get(i) || null; },
    dispose() { scene.remove(model); mask?.geometry.dispose(); for (const [, g] of paddles) g.traverse(o => o.geometry?.dispose()); },
  };
}
