// Eugene Drive — on foot: a Tabard traveller (Planet Kit's hero) walking the drawn ground, sidewalks and bridge decks,
// never through a building, wading into shallow water and swimming in deep water. Third-person camera on a boom that
// stays out of the ground. Same body the car seats (Drive Kit's session pins it in the driver's seat).
//
//   const w = createWalker({ THREE, scene, camera, renderer, world: chunks })
//   w.place([x, y, z], [dx, dz])   w.update(dt, { mx, my, run, lookX, lookY, zoom, jump })   w.pos → [x, y, z]
//   w.body (THREE.Group, the hero once loaded) · w.hero (Promise) · w.active (false while seated)
export const LOOK = { body: 'male', items: ['farm_flannel_shirt', 'farm_jeans', 'farm_plimsolls'] };
const WALK = 1.55, RUN = 5.2, STEP_UP = 0.6, GRAV = 22, BOOM = 4.6;

export function createWalker({ THREE, scene, camera, renderer, world, onHero = () => {} }) {
  const me = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, camYaw: 0, pitch: 0.28, boom: BOOM, speed: 0, air: false, swim: 0, active: true, turn: 0 };
  const standIn = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.1, 4, 10), new THREE.MeshStandardMaterial({ color: '#4f7fa8', roughness: 0.6 }));
  standIn.position.y = 0.87; standIn.castShadow = true;
  const body = new THREE.Group(); body.name = 'walker'; body.add(standIn); scene.add(body);
  let hero = null;
  const heroP = import('../../../../planetkit/js/hero.js').then(async m => {
    // a Eugene look: flannel, jeans and canvas shoes (Tabard's own clothes; not the fantasy traveller)
    const h = m.createHero({ THREE, quality: 'low', look: LOOK });
    await h.ready;
    await h.warm(renderer, camera, scene);
    // the body stands in the scene itself (Drive Kit seats it by world position while you drive)
    scene.add(h.group); standIn.visible = false; hero = h; onHero(h);
    return h;
  }).catch(err => { console.warn('walker: traveller', err); return null; });

  const surface = (x, z, y) => world.surfaceAt(x, z, y);
  function place(at, dir = null) {
    me.x = at[0]; me.z = at[2];
    const s = surface(me.x, me.z, at[1] + 0.5);
    me.y = s.y; me.vy = 0; me.air = false; me.speed = 0;
    if (dir) { me.yaw = Math.atan2(dir[0], dir[1]); me.camYaw = me.yaw + Math.PI; }
    me.active = true; body.visible = true;
    if (hero) hero.group.visible = true;
  }
  function blocked(x, z, y) {
    if (world.insideBuilding(x, z, 0.3)) return true;
    const s = surface(x, z, y);
    if (s.y - y > STEP_UP) return true;           // a wall, a curb too high, a deck edge above
    return false;
  }
  function update(dt, inp) {
    if (!me.active) return;
    // camera look (drag / right stick)
    me.camYaw -= (inp.lookX || 0) * 0.005;
    me.pitch = Math.max(-0.35, Math.min(1.25, me.pitch + (inp.lookY || 0) * 0.004));
    me.boom = Math.max(2.2, Math.min(14, me.boom * (1 + (inp.zoom || 0) * 0.0015)));
    // movement relative to the camera: forward = away from the camera
    const fx = -Math.sin(me.camYaw), fz = -Math.cos(me.camYaw), rx = Math.cos(me.camYaw), rz = -Math.sin(me.camYaw);
    let dx = fx * inp.my + rx * inp.mx, dz = fz * inp.my + rz * inp.mx;
    const m = Math.min(1, Math.hypot(dx, dz));
    const water = world.waterAt(me.x, me.z), depth = water != null ? water - me.y : 0;
    me.swim = depth > 1.25 ? 1 : depth > 0.15 ? depth / 1.25 : 0;
    const top = (inp.run && me.swim < 0.4 ? RUN : WALK * 1.3) * (me.swim >= 1 ? 0.45 : me.swim > 0 ? 0.65 : 1);
    const want = m * top;
    me.speed += (want - me.speed) * Math.min(1, dt * (want > me.speed ? 6 : 9));
    if (m > 0.05) {
      const target = Math.atan2(dx, dz);
      let d = target - me.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const step = Math.max(-dt * 9, Math.min(dt * 9, d)); me.yaw += step; me.turn = step / Math.max(dt, 1e-3);
      dx /= Math.hypot(dx, dz); dz /= Math.hypot(dx, dz) || 1;
    } else me.turn = 0;
    const vx = Math.sin(me.yaw) * me.speed, vz = Math.cos(me.yaw) * me.speed;
    // move, sliding along what blocks (each axis on its own)
    const nx = me.x + vx * dt, nz = me.z + vz * dt;
    if (!blocked(nx, nz, me.y)) { me.x = nx; me.z = nz; }
    else if (!blocked(nx, me.z, me.y)) me.x = nx;
    else if (!blocked(me.x, nz, me.y)) me.z = nz;
    else me.speed *= 0.3;
    // height: on the surface, falling when it drops away, floating when swimming
    const s = surface(me.x, me.z, me.y + 0.5);
    let floor = s.y;
    if (me.swim >= 1 && water != null) floor = Math.max(floor, water - 1.3);
    if (inp.jump && !me.air && me.swim < 0.5) { me.vy = 5.2; me.air = true; }
    if (me.y > floor + 0.05 || me.vy > 0) { me.vy -= GRAV * dt; me.y += me.vy * dt; if (me.y <= floor) { me.y = floor; me.vy = 0; me.air = false; } else me.air = me.y > floor + 0.3; }
    else { me.y = floor; me.vy = 0; me.air = false; }
    body.position.set(me.x, me.y, me.z);
    body.rotation.y = me.yaw;
    if (hero) { hero.group.position.set(me.x, me.y, me.z); hero.group.rotation.set(0, me.yaw, 0); hero.group.visible = true; }
    if (hero) { hero.set({ speed: me.speed, moving: m > 0.05, run: !!inp.run, air: me.air, vy: me.vy, swim: me.swim, turn: me.turn, grounded: !me.air }); hero.update(dt); }
    else standIn.position.y = 0.87 + Math.abs(Math.sin(performance.now() / 160)) * 0.04 * Math.min(1, me.speed);
    // the camera on its boom, kept out of the ground
    const cp = Math.cos(me.pitch), tx = me.x, ty = me.y + 1.55, tz = me.z;
    let d = me.boom;
    for (let k = 0; k < 6; k++) { const px = tx + Math.sin(me.camYaw) * d * cp, pz = tz + Math.cos(me.camYaw) * d * cp, py = ty + Math.sin(me.pitch) * d; if (py > world.groundAt(px, pz) + 0.4 && !world.insideBuilding(px, pz, 0)) break; d *= 0.75; }
    const px = tx + Math.sin(me.camYaw) * d * cp, pz = tz + Math.cos(me.camYaw) * d * cp;
    const py = Math.max(ty + Math.sin(me.pitch) * d, world.groundAt(px, pz) + 0.4);
    camera.position.set(px, py, pz);
    camera.lookAt(tx, ty, tz);
  }
  return {
    body, get hero() { return heroP; }, get heroNow() { return hero; },
    get pos() { return [me.x, me.y, me.z]; }, get yaw() { return me.yaw; }, get speed() { return me.speed; }, get swim() { return me.swim; },
    get active() { return me.active; }, set active(on) { me.active = on; body.visible = on && !hero; },
    state: me, place, update,
    lookAt(yaw) { me.camYaw = yaw; },
  };
}
