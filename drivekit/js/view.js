// Drive Kit — a vehicle drawn: the Vehicle Kit model placed at the physics pose (blended between steps), every wheel on
// its own suspension travel, steering and spin; the rover's sliding pillar legs follow their wheels.
//
//   const view = createVehicleView({ THREE, veh, scene, paint })   veh = drive.addVehicle(...)
//   view.update()             each frame after drive.step (reads veh.pose)
//   view.model, view.dispose()
import { buildModel } from '../../vehiclekit/js/kit.js';

export function createVehicleView({ THREE, veh, scene, paint = null, trim = null, shadows = false }) {
  const model = buildModel(veh.model, { paint: paint || undefined, trim: trim || undefined });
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
  if (shadows) model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(model);
  const front = veh.phys.wheels.findIndex(w => veh.def.axles[w.axle].steer > 0);
  return {
    model,
    update() {
      const P = veh.pose;
      model.position.set(P.pos[0], P.pos[1], P.pos[2]);
      model.quaternion.set(P.quat[0], P.quat[1], P.quat[2], P.quat[3]);
      for (let i = 0; i < wheels.length; i++) {
        const w = wheels[i], p = P.wheels[i]; if (!w) continue;
        w.pivot.position.y = p.y;
        w.pivot.rotation.y = p.steer;
        w.spin.rotation.x = p.spin;
      }
      if (steering && front >= 0) steering.rotation.y = -P.wheels[front].steer * 5;
    },
    dispose() { scene.remove(model); },
  };
}
