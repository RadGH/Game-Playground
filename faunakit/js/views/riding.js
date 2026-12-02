// Herd + rider (herd + mount check, 2026-12-01 — codex-recommendations "Fauna Kit and Crowd Kit": "Verify one herd and one
// mount in a game … speed-matched gait on slopes, turns, rider alignment, trunks, and narrow gates").
// On a hill: a flock of sheep (fal.ai set, four-leg gait) moves between two pastures through a gate in a fence a little
// wider than one sheep, past oak trunks (Crowd Kit herd: nobody in the fence, the trees or each other; the ones cut off
// by the fence walk the herd's trail through the gate). A riding horse with a Tabard rider laps the hill — up, down and
// round bends — the rider on the saddle bone (js/rider.js) or, to compare, on a fixed seat as Oathwild does today.
import { loadAnimal, RIGS } from '../models.js';
import { attachRider } from '../rider.js';
import { createCrowd } from '../../../shared/crowd.js';
import { makeTree } from '../../../treekit/js/kit.js';
import { trunkHit } from '../../../biomekit/js/plan.js';
import { createTabard } from '../../../avatar-3d/tabard/js/tabard.js';
import { makeSurface } from '../../../highdef-3d/js/kit/textures.js';

const GATE = 1.7;                                   // the gap in the fence (m): a sheep is ~0.9 m across
const PENS = [[-2, -11], [3, 12]];                  // the two pastures, either side of the fence (z = 0)
const TREES = [['oak', 6, 5.5, 11], ['oak', -5, 6.5, 9], ['elder_oak', 9, -6, 13]];   // [species, x, z, height]
const groundAt = (x, z) => 2.6 * Math.exp(-((x - 18) ** 2 + (z - 2) ** 2) / 90) + 0.9 * Math.sin(x * 0.07 + 0.5) * Math.cos(z * 0.06) + 0.04 * z;

export async function mount(ctx) {
  const { THREE, scene, camera, controls, ui, frameSun, q, label } = ctx;
  const st = { seat: q.get('seat') === 'fixed' ? 'fixed' : 'saddle', watch: ['herd', 'rider', 'gate'].includes(q.get('mode')) ? q.get('mode') : 'rider', pace: q.get('pace') === 'trot' ? 'trot' : 'walk' };
  // ---- the land: a hill, the fence with its gate, oaks
  const geo = new THREE.PlaneGeometry(110, 110, 160, 160).rotateX(-Math.PI / 2);
  const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, groundAt(P.getX(i), P.getZ(i)));
  geo.computeVertexNormals();
  const tex = makeSurface('grass', { size: 512, seed: 4 }).map.clone(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(22, 22); tex.anisotropy = 8; tex.needsUpdate = true;
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 1 })); land.receiveShadow = true; land.userData.disposable = true; scene.add(land);
  const wood = new THREE.MeshStandardMaterial({ color: '#7a5634', roughness: 0.9 });
  const fence = new THREE.Group(); scene.add(fence);
  const obstacles = [];
  for (const side of [-1, 1]) {
    const x0 = side * GATE / 2, x1 = side * 16;
    obstacles.push({ minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: -0.12, maxZ: 0.12 });
    for (let x = x0; Math.abs(x) <= 16.01; x += side * 2) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.16), wood); post.position.set(x, groundAt(x, 0) + 0.5, 0); post.castShadow = true; fence.add(post);
    }
    for (const h of [0.45, 0.95]) for (let x = x0; Math.abs(x) < 16; x += side * 2) {
      const xa = x, xb = x + side * 2, ya = groundAt(xa, 0) + h, yb = groundAt(xb, 0) + h;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.09, 0.07), wood);
      rail.position.set((xa + xb) / 2, (ya + yb) / 2, 0); rail.rotation.z = Math.atan2(yb - ya, xb - xa);   // a box turned half round is the same box
      rail.castShadow = true; fence.add(rail);
    }
  }
  for (const [id, x, z, h] of TREES) {
    const t = await makeTree(id, { seed: 3 + x, height: h, quality: 'medium' }); t.position.set(x, groundAt(x, z), z); scene.add(t);
    obstacles.push({ x, z, r: trunkHit(id, h, 'mature') });
  }
  label('Gate ' + GATE.toFixed(1) + ' m', null, new THREE.Vector3(0, groundAt(0, 0) + 1.7, 0));

  // ---- the flock (Crowd Kit herd) on the four-leg gait
  const crowd = createCrowd({ seed: 2, obstacles, bounds: { x: 0, z: 0, r: 50 } });
  const sheep = [];
  for (let i = 0; i < 7; i++) {
    const a = await loadAnimal(i % 3 === 2 ? 'fa_ram' : 'fa_sheep', { groundAt });
    const box = new THREE.Box3().setFromObject(a.group), len = box.max.z - box.min.z, wid = box.max.x - box.min.x;
    const r = Math.max(0.25, Math.max(wid * 0.5, len * 0.36));
    const ang = i * 2.39996, d = 1.2 + Math.sqrt(i) * 1.4, x = PENS[0][0] + Math.cos(ang) * d, z = PENS[0][1] + Math.sin(ang) * d;
    a.agent = crowd.add({ x, z, r, speed: 3.2, accel: 5 });
    a.group.position.set(x, groundAt(x, z), z); scene.add(a.group); sheep.push(a);
  }
  const herd = crowd.herd(sheep.map(s => s.agent), { home: PENS[0], radius: 4, spread: 2.2, pace: 0.4, scare: 0, roam: 0 });
  let pen = 0, rest = 4;
  const drive = () => { pen = 1 - pen; const to = PENS[pen], from = PENS[1 - pen], s = Math.sign(to[1]); herd.home = [...to]; herd.follow([[from[0] * 0.3, -s * 3.2], [0, s * 2.6], to]); };

  // ---- the riding horse and its rider, lapping the hill
  const horse = await loadAnimal('horse_fal', { groundAt });
  scene.add(horse.group);
  const lap = new THREE.CatmullRomCurve3([[18, -12], [30, -4], [29, 10], [18, 15], [9, 8], [11, -4]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  const lapLen = lap.getLength();
  let rider = null, seat = null, s = 0;
  try {
    rider = await createTabard({ body: 'male', items: [], clip: 'sit', calm: 0.4 });
    scene.add(rider.group);
    const saddle = RIGS.models.horse_fal.saddle;
    seat = attachRider(horse.group, rider.group, { saddle });
  } catch (e) { console.warn('rider', e); }
  const FIXED = [0, 1.38 * 0.98, -0.374 * 0.4];   // Oathwild today (actors.js setMounted): a seat fixed to the mount, no bone
  const place = (t) => { const p = lap.getPointAt(t), d = lap.getTangentAt(t); horse.group.position.set(p.x, groundAt(p.x, p.z), p.z); horse.group.rotation.y = Math.atan2(d.x, d.z); };
  place(0);

  // ---- panel
  const c1 = ui.card('Herd + rider', 'The check asked for: speed-matched legs on slopes and bends, the rider on the saddle, nobody walking into trunks, and a herd through a narrow gate. Sheep move between two pastures through a ' + GATE.toFixed(1) + ' m gate; the horse laps the hill with a rider.');
  ui.seg(c1, 'Watch', [['rider', 'Rider'], ['herd', 'Herd'], ['gate', 'Gate']], st.watch, v => { st.watch = v; });
  ui.seg(c1, 'Rider', [['saddle', 'On the saddle'], ['fixed', 'Fixed seat (old)']], st.seat, v => { st.seat = v; });
  ui.seg(c1, 'Horse', [['walk', 'Walk'], ['trot', 'Trot']], st.pace, v => { st.pace = v; });
  const c2 = ui.card('Measured live');
  const m = { offSaddle: 0, closest: Infinity, inFence: 0, through: 0, trips: 0 };
  const saddlePoint = new THREE.Vector3(), pel = new THREE.Vector3();
  const pelvisBone = (() => { let b = null; rider?.group.traverse(o => { if (!b && o.isBone && /^(pelvis|hips?)$/i.test(o.name)) b = o; }); return b; })();
  let shown = 0;
  const camPos = new THREE.Vector3(), camAt = new THREE.Vector3();
  frameSun(new THREE.Vector3(8, 0, 0), 40);
  camera.position.set(4, 9, -22); controls.target.set(4, 1, 0); controls.update();

  return {
    tick(dt) {
      // the herd: rests in a pasture, then is driven through the gate to the other one
      if (herd.state === 'graze') { herd.timer = 99; rest -= dt; if (rest < 0) { rest = 7; drive(); m.trips++; } }
      crowd.update(dt);
      for (const a of sheep) {
        const ag = a.agent;
        a.group.position.set(ag.rx, groundAt(ag.rx, ag.rz), ag.rz); a.group.rotation.y = ag.heading;
        a.update(dt, { speed: Math.hypot(ag.vx, ag.vz) });
      }
      m.closest = Math.min(m.closest, crowd.minGap());
      for (const a of crowd.agents) if (crowd.obstacles.hit(a.x, a.z, a.r * 0.95)) m.inFence++;
      m.through = sheep.filter(a => Math.sign(a.agent.z) === Math.sign(PENS[pen][1])).length;
      // the horse: along the lap at its pace (the gait measures the speed from how far it moved)
      const v = st.pace === 'trot' ? 3.6 : 1.6;
      s = (s + v * dt / lapLen) % 1; place(s);
      horse.update(dt);
      if (rider) {
        if (st.seat === 'saddle') seat.update();
        else { const g = horse.group; rider.group.position.copy(g.localToWorld(new THREE.Vector3(...FIXED))); rider.group.quaternion.copy(g.quaternion); rider.group.updateMatrixWorld(true); }
        rider.update(dt);
        if (seat && pelvisBone) {
          // how far the rider's sitting point is from the saddle the bone carries (whichever way it is seated)
          if (st.seat !== 'saddle') { const keep = [rider.group.position.clone(), rider.group.quaternion.clone()]; seat.update(); saddlePoint.copy(seat.seatWorld); rider.group.position.copy(keep[0]); rider.group.quaternion.copy(keep[1]); rider.group.updateMatrixWorld(true); }
          else saddlePoint.copy(seat.seatWorld);
          pelvisBone.getWorldPosition(pel);
          m.offSaddle = pel.distanceTo(saddlePoint);
        }
      }
      // the camera follows what is watched
      const watch = st.watch === 'rider' ? horse.group.position : st.watch === 'herd' ? new THREE.Vector3(herd.cx, groundAt(herd.cx, herd.cz), herd.cz) : new THREE.Vector3(0, groundAt(0, 0), 0);
      const yaw = st.watch === 'rider' ? horse.group.rotation.y + Math.PI * 0.55 : -0.5;
      const far = st.watch === 'rider' ? 7 : st.watch === 'gate' ? 9 : 13;
      camAt.set(watch.x, watch.y + 1.1, watch.z); camPos.set(watch.x + Math.sin(yaw) * far, watch.y + far * 0.45, watch.z + Math.cos(yaw) * far);
      const k = Math.min(1, dt * 2.5); controls.target.lerp(camAt, k); camera.position.lerp(camPos, k);
      shown += dt;
      if (shown > 0.5) { shown = 0; ui.facts(c2, [['Rider off the saddle', (m.offSaddle * 100).toFixed(1) + ' cm'], ['Horse', horse.gait.gait], ['Closest two sheep', (m.closest === Infinity ? 1 : m.closest).toFixed(2) + ' × touching'], ['In the fence or a trunk', ui.n0(m.inFence) + ' frames'], ['Through to this pasture', `${m.through} of ${sheep.length}`], ['Trips through the gate', ui.n0(m.trips)]]); }
    },
    hud: () => [['Rider', st.seat === 'saddle' ? 'on the saddle' : 'fixed seat (old)'], ['Off the saddle', (m.offSaddle * 100).toFixed(1) + ' cm']],
    stats: () => ({ ...m, closest: m.closest === Infinity ? null : m.closest, herd: herd.state, gait: horse.gait.gait, seat: seat?.seat, sheep: sheep.map(a => [+a.agent.x.toFixed(2), +a.agent.z.toFixed(2)]) }),
    dispose() { seat?.detach(); },
  };
}
