// Biome Styles — the ranger: a Tabard man in the ranger set (avatar-3d/tabard, through its door: createTabard), standing
// on the Biome Kit ground, walking and running round the biome and sliding along its trunks and rocks (the plan's
// colliders: circles at body height).
//
//   const H = createHero(W)            W = js/world.js
//   await H.load()                     the Tabard body + ranger gear (once per page)
//   H.place(x, z, yaw)                 stand him somewhere clear (after a rebuild)
//   H.step(dt, { dx, dz, run, face })  move (dx, dz = wanted direction in the world, length ≤ 1) — call BEFORE the camera
//   H.pos (THREE.Vector3, feet), H.yaw, H.speed, H.group, H.ready
import * as THREE from 'three';
import { createTabard } from '../../avatar-3d/tabard/js/tabard.js';
import { damp, dampAngle, yawOf, pushOut, keepIn } from './play-maths.js';

export const RANGER = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail', 'cap_trail', 'pauldrons_trail', 'bow_horn', 'cape_wanderer'];
export const SPEED = { walk: 1.55, run: 4.2 };      // metres a second (Walk_Loop / Jog_Fwd_Loop's own pace)
const RADIUS = 0.35;

export function createHero(W) {
  const H = {
    group: new THREE.Group(), pos: new THREE.Vector3(), yaw: 0, speed: 0, ready: false, t: null, clip: null,
    vel: new THREE.Vector2(), stride: 0, stats: null,
  };
  H.group.name = 'ranger';
  H.group.userData.bsKind = 'actor';                // js/patch.js: drawn as a character (outline, texture kept in low-poly)
  W.scene.add(H.group);

  H.load = async () => {
    if (H.t) return H;
    const t = await createTabard({ body: 'male', items: RANGER, clip: 'idle', calm: 0.6 });
    t.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    H.t = t; H.group.add(t.group); H.clip = 'idle';
    H.ready = true;
    H.stats = t.stats?.();
    return H;
  };

  const cols = () => W.plan?.colliders || [];
  const half = () => (W.built?.region ? 98 : 66);

  /** A clear spot near (x, z): pushed out of every collider, on the ground. */
  H.place = (x, z, yaw = H.yaw) => {
    [x, z] = pushOut(x, z, RADIUS + 0.3, cols(), 12);
    [x, z] = keepIn(x, z, half());
    H.pos.set(x, W.groundAt(x, z), z); H.yaw = yaw; H.vel.set(0, 0); H.speed = 0;
    H.group.position.copy(H.pos); H.group.rotation.y = H.yaw + Math.PI;   // the Tabard body faces +z; yaw 0 = facing -z
  };

  function play(name) { if (H.clip !== name && H.t) { H.t.play(name, 0.22); H.clip = name; } }

  /**
   * One frame of walking. dx, dz: wanted direction (world), run: run, face: a yaw to face (first person: where you
   * look) or null (third person: face the way you walk).
   */
  H.step = (dt, { dx = 0, dz = 0, run = false, face = null } = {}) => {
    const m = Math.min(1, Math.hypot(dx, dz));
    const want = m * (run ? SPEED.run : SPEED.walk);
    // speed eases up and down (no instant starts); the direction follows the input
    const tvx = m > 0 ? dx / Math.max(m, 1e-6) * want : 0, tvz = m > 0 ? dz / Math.max(m, 1e-6) * want : 0;
    H.vel.x = damp(H.vel.x, tvx, 10, dt); H.vel.y = damp(H.vel.y, tvz, 10, dt);
    let x = H.pos.x + H.vel.x * dt, z = H.pos.z + H.vel.y * dt;
    [x, z] = pushOut(x, z, RADIUS, cols());
    [x, z] = keepIn(x, z, half());
    const moved = Math.hypot(x - H.pos.x, z - H.pos.z);
    H.speed = dt > 0 ? moved / dt : 0;
    H.stride += moved;
    H.pos.x = x; H.pos.z = z;
    // feet on the ground; a small ease over bumps so the body (and the camera) don't jolt on a steep face
    H.pos.y = damp(H.pos.y, W.groundAt(x, z), 20, dt);
    if (face != null) H.yaw = dampAngle(H.yaw, face, 18, dt);
    else if (m > 0.05) H.yaw = dampAngle(H.yaw, yawOf(dx, dz), 10, dt);
    H.group.position.copy(H.pos); H.group.rotation.y = H.yaw + Math.PI;
    play(H.speed > 2.6 ? 'run' : H.speed > 0.25 ? 'walk' : 'idle');
    H.t?.update(dt);
  };
  /** Standing still (orbit views): idle, on the ground. */
  H.idle = dt => { if (!H.t) return; H.vel.set(0, 0); H.speed = 0; play('idle'); H.t.update(dt); };
  return H;
}
