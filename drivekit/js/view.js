// Drive Kit — a vehicle drawn: the Vehicle Kit model placed at the physics pose (blended between steps), every wheel on
// its own suspension travel, steering and spin; the rover's sliding pillar legs follow their wheels.
//
//   const view = createVehicleView({ THREE, veh, scene, paint })   veh = drive.addVehicle(...)
//   view.update()             each frame after drive.step (reads veh.pose)
//   view.model, view.dispose()
import { buildModel, suspendModel, setMarks } from '../../vehiclekit/js/kit.js';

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
    },
    dispose() { scene.remove(model); },
  };
}
