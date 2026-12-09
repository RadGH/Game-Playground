// Planet Kit — the ship on screen: the painted model (js/shipmodel.js, built in Blender and hand-painted) placed
// relative to the camera each frame, its engine flames following the controls, and the sun + sky light it.
// Until the model file has loaded (or if it is missing) a plain stand-in of the same size is shown.

export function createShipView({ THREE, scene, quality = 'high' }) {
  const group = new THREE.Group(); group.name = 'ship';
  scene.add(group);
  // light for the ship only (the ground and sky have their own shading): the sun, and a sky / ground fill
  const sun = new THREE.DirectionalLight(0xfff2dd, 6.0);
  const fill = new THREE.HemisphereLight(0x9fc3ff, 0x6b5a44, 2.2);
  sun.target = group; scene.add(fill, sun);
  let model = null, setFlame = null;
  const holder = new THREE.Group(); group.add(holder);

  function standIn() {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0x8a7d6a, roughness: 0.7, metalness: 0.2 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.4, 8, 6, 12), m); body.rotation.x = Math.PI / 2; body.position.y = 2.4; g.add(body);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(8, 0.35, 2.4), m); wing.position.set(0, 2.2, -1); g.add(wing);
    for (const [x, z] of [[2.2, 3], [-2.2, 3], [2.2, -3], [-2.2, -3]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6), m); leg.position.set(x, 0.8, z); g.add(leg); }
    return { group: g, setFlame: null };
  }
  const placeholder = standIn();
  holder.add(placeholder.group);
  const ready = import('./shipmodel.js').then(mod => mod.loadShip({ quality })).then(s => {
    holder.remove(placeholder.group);
    model = s; holder.add(s.group); setFlame = s.group.userData.setFlame || null;
    return s;
  }).catch(e => { console.warn('planetkit: ship model not available yet, using the stand-in —', e?.message || e); return null; });

  return {
    group, ready, lights: { sun, fill },
    get model() { return model; },
    /** rel = ship position minus camera (metres), q = [x, y, z, w] ship → world, ctl = the controls, sunDir = THREE.Vector3,
     *  up = the local up at the ship. */
    place(rel, q, ctl, sunDir, up = [0, 1, 0]) {
      group.position.set(rel[0], rel[1], rel[2]);
      group.quaternion.set(q[0], q[1], q[2], q[3]);
      sun.position.copy(group.position).addScaledVector(sunDir, 1000);
      fill.position.set(up[0], up[1], up[2]);          // the sky side of the fill light is the local up
      // the sun sets for the ship (and the towns' houses, lit by the same lights): dim with the sun's height there
      const sh = sunDir.x * up[0] + sunDir.y * up[1] + sunDir.z * up[2], day = Math.min(1, Math.max(0, (sh + 0.08) / 0.25));
      sun.intensity = 6.0 * day * day * (3 - 2 * day); fill.intensity = 0.35 + 1.85 * day;
      setFlame?.(Math.max(0, ctl.throttle || 0), Math.max(0, ctl.lift || 0));
    },
  };
}
