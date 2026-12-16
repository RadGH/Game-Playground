// Schedule Kit — the town in 3D (T4, tools overhaul 2026-12-15): the same House Kit settlement and the same people as
// the map, drawn as a real place — the House Kit town (its own decoration slots planted from the Biome Kit / Tree Kit),
// the Biome Kit's painted ground, the clock's sun (dawn, noon, dusk, night with lit windows) and everyone out of doors as
// townsfolk (shared/folk3d.js: one instanced, walking figure for all, Tabard bodies dressed by job for the few nearest
// the middle of the view). Tap a person to follow their day; the map stays a tab away.
//
//   const v = createTown3D({ host, canvas, quality, onPick(id) })
//   await v.setTown(P, life, seed)   (P = planSettlement result, life = createTownLife)
//   v.frame(dt, { minute, weather, selected, follow }) → focus [x, z] (what life.update should treat as near)
//   v.fit()  v.frameOn(person)  v.stats()  v.active
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { adoptStage } from '../../shared/tool-stage.js';
import { createFolk3D } from '../../shared/folk3d.js';
import { createHouseKit } from '../../housekit/js/housekit.js';
import { fillDecor } from '../../housekit/js/decor-biome.js';
import * as biomekit from '../../biomekit/js/kit.js';
import { makeGround } from '../../biomekit/js/build.js';
import { createWind, WIND_PRESETS } from '../../treekit/js/kit.js';

export { sunAt, posesOf } from './sun.js';
import { sunAt, posesOf } from './sun.js';

export function createTown3D({ host, canvas, quality = 'medium', onPick = () => {}, stats = false } = {}) {
  const phone = matchMedia('(max-width: 820px)').matches || matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a9cbe2'); scene.fog = new THREE.Fog('#c4d8e4', 160, 520);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 1500);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.46; controls.minDistance = 6; controls.maxDistance = 320;
  const hemi = new THREE.HemisphereLight('#e4f0ff', '#5d6a44', 1.3);
  const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.4;
  scene.add(hemi, sun, sun.target);
  const stage = adoptStage({ THREE, renderer, scene, camera, controls, el: host, stats, env: 0.3, autoHome: false });
  const wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.5 });
  const town = new THREE.Group(); scene.add(town);
  const folk = createFolk3D({ THREE, parent: scene, quality: phone ? 'low' : 'medium', renderer, camera });
  let hk = null, built = null, P = null, bounds = [0, 0, 1, 1], token = 0, people = [], poses = [], active = false;
  const st = { town: 0, decor: 0, buildMs: 0 };

  async function setTown(plan, life, seed) {
    const my = ++token;
    const t0 = performance.now();
    P = plan; bounds = plan.bounds;
    hk ||= await createHouseKit({ quality: phone ? 'low' : 'medium' });
    if (my !== token) return;
    for (const c of [...town.children]) { c.userData.dispose?.(); c.traverse?.(o => o.geometry?.dispose?.()); }
    town.clear();
    built?.dispose?.(); built = hk.build(plan.desc, { decor: true });
    town.add(built.group);
    const [x0, z0, x1, z1] = bounds, size = Math.max(x1 - x0, z1 - z0) + 160, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    town.add(makeGround({ size, center: [cx, cz], groundAt: () => -0.04, biome: 'meadow', res: phone ? 3 : 2 }));
    try {
      const decor = await fillDecor(built.decor || [], { biomekit, biome: 'temperate_deciduous', seed, groundAt: () => 0, quality: phone ? 'low' : 'medium', wind });
      if (my !== token) { decor.userData?.dispose?.(); return; }
      town.add(decor); st.decor = built.decor?.length || 0;
    } catch (e) { console.warn('schedulekit 3D: decoration not planted —', e.message); }
    people = life.people.map(p => ({ id: p.npc.id, seed: p.npc.seed, role: p.npc.role, job: p.npc.job, label: p.npc.label, work: p.npc.work }));
    folk.setPeople(people);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -size / 2.4; sun.shadow.camera.right = sun.shadow.camera.top = size / 2.4;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = size * 2; sun.shadow.camera.updateProjectionMatrix();
    st.town = built.stats.houses; st.buildMs = Math.round(performance.now() - t0);
    fit(); street(life);
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    const s = renderer.getSize(new THREE.Vector2()); if (s.x === w && s.y === h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  /** The whole place from the south, looking north at a readable angle (framed for this view's shape). */
  function fit() {
    resize();
    const [x0, z0, x1, z1] = bounds, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = Math.max(x1 - x0, z1 - z0) / 2;
    const d = Math.max(30, R * 1.25 / Math.min(1, camera.aspect * 1.1));
    controls.target.set(cx, 0, cz); camera.position.set(cx - d * 0.25, d * 0.62, cz + d * 0.78); controls.update();
    stage.homeHere();
  }
  /** The opening view: down among the people, where most of them are out and about (the whole town is Fit / Reset view). */
  function street(life) {
    const out = life.people.filter(p => !p.inside); if (!out.length) return;
    // the busiest 30 m: the person with the most others round them
    let best = out[0], bn = -1;
    for (const p of out) { let n = 0; for (const o of out) if (Math.hypot(o.x - p.x, o.z - p.z) < 30) n++; if (n > bn) { bn = n; best = p; } }
    const d = 40 / Math.min(1, camera.aspect * 1.15);
    // from the side whose line of sight crosses the fewest roofs (built.boxes: the town's colliders, roofs included)
    const boxes = (built?.boxes || []).filter(b => (b.y1 ?? 0) > 2.5);
    const blocked = (ax, ay, az) => { let n = 0; for (let k = 1; k < 12; k++) { const t = k / 12, x = ax + (best.x - ax) * t, y = ay * (1 - t) + 1.2 * t, z = az + (best.z - az) * t; for (const b of boxes) { const c = Math.cos(b.yaw || 0), sn = Math.sin(b.yaw || 0), ox = x - b.at[0], oz = z - b.at[1]; if (Math.abs(ox * c - oz * sn) < b.w / 2 && Math.abs(ox * sn + oz * c) < b.d / 2 && y < b.y1) n++; } } return n; };
    let pick = null;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.3, x = best.x + Math.sin(a) * d * 0.72, y = d * 0.62, z = best.z + Math.cos(a) * d * 0.72, n = blocked(x, y, z) + (Math.cos(a) < 0 ? 0.5 : 0); if (!pick || n < pick.n) pick = { n, x, y, z }; }
    controls.target.set(best.x, 0, best.z); camera.position.set(pick.x, pick.y, pick.z); controls.update();
  }
  /** Close on a person (follow): the camera keeps its angle and comes to 14 m. */
  function frameOn(p) {
    const dir = camera.position.clone().sub(controls.target).normalize();
    if (dir.y < 0.35) { dir.y = 0.5; dir.normalize(); }
    controls.target.set(p.x, 1, p.z); camera.position.copy(controls.target).addScaledVector(dir, 16); controls.update();
  }

  // tap a person (the nearest one on screen within 28 px)
  let down = null; const v = new THREE.Vector3();
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = canvas.getBoundingClientRect(); let best = null, bd = 28;
    poses.forEach((p, i) => { if (p.hidden) return; v.set(p.x, 1, p.z).project(camera); if (v.z > 1) return; const d = Math.hypot((v.x + 1) / 2 * r.width - (e.clientX - r.left), (1 - v.y) / 2 * r.height - (e.clientY - r.top)); if (d < bd) { bd = d; best = i; } });
    onPick(best == null ? null : people[best].id);
  });

  const sunDir = new THREE.Vector3(), skyDay = new THREE.Color('#a9cbe2'), skyNight = new THREE.Color('#1c2438'), skyDusk = new THREE.Color('#e0a58a'), c = new THREE.Color();
  let night = -1;
  function frame(dt, { life, minute = 720, weather = 'clear', follow = null } = {}) {
    if (!active) return [controls.target.x, controls.target.z];
    resize();
    wind.update(dt);
    // the clock's sun: day light, a warm low sun, then night with the windows lit
    const S = sunAt(minute), gloom = weather === 'storm' ? 0.55 : weather === 'rain' ? 0.35 : weather === 'snow' ? 0.25 : 0;
    sunDir.set(...S.dir);
    const [x0, z0, x1, z1] = bounds, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    sun.position.set(cx + sunDir.x * 200, Math.max(20, sunDir.y * 200), cz + sunDir.z * 200); sun.target.position.set(cx, 0, cz);
    const low = Math.max(0, 1 - Math.abs(S.height) / 0.35);
    sun.color.set('#fff0d8').lerp(c.set('#ffb070'), low * 0.7);
    sun.intensity = 2.6 * S.day * (1 - gloom * 0.75);
    hemi.intensity = 0.35 + 1.0 * S.day * (1 - gloom * 0.3);
    scene.background.copy(skyNight).lerp(skyDay, S.day).lerp(skyDusk, low * S.day * 0.35).lerp(c.set('#8e98a2'), gloom * S.day);
    scene.fog.color.copy(scene.background).lerp(c.set('#ffffff'), 0.15 * S.day);
    const n = Math.round((1 - S.day) * 20) / 20;
    if (n !== night && hk) { night = n; hk.night(n, minute / 60); }
    // the people
    if (life) {
      poses = posesOf(life.people);
      if (follow) { const p = life.find(follow); if (p && !p.inside) { const dx = p.x - controls.target.x, dz = p.z - controls.target.z; controls.target.x += dx; controls.target.z += dz; camera.position.x += dx; camera.position.z += dz; } }
      folk.update(dt, poses, [controls.target.x, controls.target.z]);
    }
    controls.update();
    renderer.render(scene, camera);
    return [controls.target.x, controls.target.z];
  }
  return {
    renderer, scene, camera, controls, folk, setTown, frame, fit, frameOn,
    get active() { return active; }, set active(on) { active = on; canvas.hidden = !on; if (on) resize(); },
    stats: () => ({ ...st, ...folk.stats(), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  };
}
