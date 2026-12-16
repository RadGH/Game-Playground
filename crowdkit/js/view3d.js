// Crowd Kit — the demos in 3D (T4, tools overhaul 2026-12-15: "Crowd Kit and Schedule Kit get a real 3D view … Show
// their simulation as Tabard townsfolk and/or Fauna Kit animals"). The SAME simulation the top-down view draws
// (js/review.js ticks it; this file only draws it), in a place built from the kits:
//   herd       Fauna Kit boars and deer (their four-leg gait at the crowd's speed) in a wood of Tree Kit trees whose drawn
//              trunks ARE the crowd's obstacles (species and height picked so trunkHit(id, h) = the obstacle's radius) and
//              Biome Kit boulders as big as the rock obstacles
//   crossing   36 townsfolk on four crossing streams (shared/folk3d.js: one instanced walking figure for all, Tabard
//   doorway    bodies for the nearest), 30 through a gap in a stone wall
//   party      a Tabard traveller and three companions in formation, the narrow pass between stone walls, the slots as rings
//   birds      the flock as Fauna Kit birds (one instanced draw per kind): crows for the swarm, geese in Vs, hawks soaring
// Everything stands on the Biome Kit's painted ground. Tap = the same tap as the top-down view (a spot on the ground).
//
//   const v = createCrowd3D({ host, canvas, stats, onTap(x, z) })
//   await v.setDemo(name, demo)     v.frame(dt, demo)     v.active = true | false     v.stats()
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { adoptStage } from '../../shared/tool-stage.js';
import { createFolk3D } from '../../shared/folk3d.js';
import { makeGround, buildProps } from '../../biomekit/js/build.js';
import { propFootprint, seat, rockSetOf, rockLook } from '../../biomekit/js/plan.js';
import { PROPS, LOOKS } from '../../biomekit/js/data.js';
import { makeForest, createWind, WIND_PRESETS } from '../../treekit/js/kit.js';

export { TREE_FOR, treeForRadius, agentPose } from './place3d.js';
import { treeForRadius, agentPose, clearView } from './place3d.js';
const TRAVELLER = ['trailwarden_head', 'shoulders_trailwarden', 'chest_trailwarden', 'belt_trailwarden', 'bracers_trailwarden', 'hands_trailwarden', 'legs_trailwarden', 'feet_trailwarden', 'sword_arming', 'cape_wanderer'];

export function createCrowd3D({ host, canvas, stats = false, onTap = () => {} } = {}) {
  const phone = matchMedia('(max-width: 820px)').matches || matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a9cbe2'); scene.fog = new THREE.Fog('#c4d8e4', 90, 320);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 1200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 4; controls.maxDistance = 160;
  const hemi = new THREE.HemisphereLight('#e4f0ff', '#5d6a44', 1.3);
  const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
  sun.position.set(40, 70, 25); sun.castShadow = true; sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.4;
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
  scene.add(hemi, sun, sun.target);
  const stage = adoptStage({ THREE, renderer, scene, camera, controls, el: host, stats, env: 0.3, autoHome: false });
  const wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.5 });
  const place = new THREE.Group(); scene.add(place);
  const folk = createFolk3D({ THREE, parent: scene, quality: phone ? 'low' : 'medium', renderer, camera });
  let name = null, token = 0, active = false, animals = [], birds = null, rings = null, scare = null, dummy = null, follow = null;
  const st = { demo: null, trees: 0, animals: 0, people: 0, birds: 0, buildMs: 0 };

  function clearPlace() {
    for (const o of [...place.children]) { o.userData.dispose?.(); o.traverse?.(m => { if (m.isMesh && !m.userData.keep) m.geometry?.dispose?.(); }); }
    place.clear(); animals = []; birds = null; rings = null; scare = null; dummy = null; follow = null;
    folk.setPeople([]);
  }
  // (out past the fog, so no edge shows)
  function ground(size, biome = 'meadow') { size = Math.max(size, 240); place.add(makeGround({ size, center: [0, 0], groundAt: () => 0, biome, res: size / (phone ? 120 : 180) })); }
  // the crowd's box obstacles drawn as they are: a thin one (a wall with a doorway) as the House Kit's dry-stone wall along
  // its middle; a thick one (the companions' narrow pass) filled with Biome Kit basalt columns that never reach past it
  let hk = null;
  async function walls(list, my) {
    const thin = list.filter(b => Math.min(b.maxX - b.minX, b.maxZ - b.minZ) < 1.5), thick = list.filter(b => !thin.includes(b));
    if (thin.length) {
      hk ||= await (await import('../../housekit/js/housekit.js')).createHouseKit({ quality: phone ? 'low' : 'medium' });
      if (my !== token) return;
      const fences = [];
      for (const b of thin) { const alongX = b.maxX - b.minX > b.maxZ - b.minZ, cz = (b.minZ + b.maxZ) / 2, cx = (b.minX + b.maxX) / 2; fences.push(alongX ? { a: [b.minX, cz], b: [b.maxX, cz], kind: 'stone' } : { a: [cx, b.minZ], b: [cx, b.maxZ], kind: 'stone' }); }
      const res = hk.build({ seed: 3, fences }, {}); res.group.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); place.add(res.group);
    }
    const items = [], set = rockSetOf('mountain_rock');
    for (const b of thick) {
      const alongX = b.maxX - b.minX > b.maxZ - b.minZ, L = alongX ? b.maxX - b.minX : b.maxZ - b.minZ, T = alongX ? b.maxZ - b.minZ : b.maxX - b.minX;
      const n = Math.ceil(L / (T * 0.8));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = alongX ? b.minX + L * t : (b.minX + b.maxX) / 2, z = alongX ? (b.minZ + b.maxZ) / 2 : b.minZ + L * t;
        const kind = 'basalt_columns', look = i % LOOKS, P = PROPS.kinds[kind];
        let size = T, F = propFootprint(kind, look, size); size *= (T / 2 * 0.95) / Math.max(0.05, F.reach); F = propFootprint(kind, look, size);
        const st0 = seat(() => 0, x, z, F.reach * 0.9, P.align);
        items.push({ kind, x, y: st0.y, z, rot: i * 1.3, size, scale: F.scale, look, normal: st0.normal, tone: P.tone, b: 'mountain_rock', solid: true, ...rockLook(kind, set, (i * 0.29) % 1) });
      }
    }
    if (items.length) { const g = buildProps(items, { quality: 'medium', wind }).group; g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); place.add(g); }
  }
  function ring(color, r = 0.45, w = 0.08) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
    m.renderOrder = 2; return m;
  }
  function view(dist, pitch = 0.95, yaw = 0.35, target = [0, 0, 0]) {
    resize();
    const d = dist / Math.min(1, camera.aspect * 1.15);
    controls.target.set(...target);
    camera.position.set(target[0] + Math.sin(yaw) * Math.cos(pitch) * d, target[1] + Math.sin(pitch) * d, target[2] + Math.cos(yaw) * Math.cos(pitch) * d);
    controls.update(); stage.homeHere();
  }

  async function setDemo(n, demo) {
    const my = ++token, t0 = performance.now();
    name = n; st.demo = n; clearPlace();
    if (n === 'herd') {
      ground(80, 'temperate_deciduous');
      const set = rockSetOf('temperate_deciduous'), list = [], rocks = [];
      demo.obs.forEach((o, i) => {
        if (o.kind === 'rock') {
          const kind = o.r > 1 ? 'boulder' : 'mossy_boulder', look = i % LOOKS, P = PROPS.kinds[kind];
          let size = o.r * 2, F = propFootprint(kind, look, size); size *= o.r / Math.max(0.05, F.reach); F = propFootprint(kind, look, size);
          const s = seat(() => 0, o.x, o.z, F.reach * 0.9, P.align);
          rocks.push({ kind, x: o.x, y: s.y, z: o.z, rot: i * 1.7, size, scale: F.scale, look, normal: s.normal, tone: P.tone, b: 'temperate_deciduous', solid: true, ...rockLook(kind, set, (i * 0.37) % 1) });
        } else { const t = treeForRadius(o.r); list.push({ id: t.id, x: o.x, y: 0, z: o.z, h: t.h, rot: i * 2.1 }); }
      });
      const forest = await makeForest(list, { quality: phone ? 'low' : 'medium', wind });
      if (my !== token) return forest.dispose();
      place.add(forest.group);
      const props = buildProps(rocks, { quality: 'medium', wind }).group; props.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); place.add(props);
      st.trees = list.length;
      {   // T5: the side with no trunk or rock in the picture, at the distance the view really uses (js/place3d.js clearView)
        resize();
        const tx = demo.h1.cx, tz = demo.h1.cz, pitch = phone ? 0.36 : 0.3, dist = phone ? 15 : 22, d = dist / Math.min(1, camera.aspect * 1.15);
        const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
        const v = clearView(demo.obs, [tx, 0.8, tz], { d, pitch, hfov });
        view(dist * v.d / d, pitch, v.yaw, [tx, 0.8, tz]);
      }
      // the animals: the Fauna Kit's own models and gait (the models the In a biome view uses)
      const [{ FAUNA }, { loadAnimal }] = await Promise.all([import('../../faunakit/js/plan.js'), import('../../faunakit/js/models.js')]);
      const modelOf = kind => { const s = FAUNA.kinds[kind]?.set; if (!s) return null; const m = s.fal.find(x => x.role !== 'monster' && x.dress !== 'saddled' && !x.tint) || s.fal.find(x => x.tint) || s.cc0[0] || s.fal[0]; return m?.model || null; };
      for (const [kind, list2] of [['boar', demo.boars], ['deer', demo.deer]]) {
        const id = modelOf(kind); if (!id) continue;
        for (const ag of list2) {
          const a = await loadAnimal(id, { groundAt: () => 0, quality: phone ? 'medium' : 'high' }).catch(e => { console.warn('crowdkit 3D:', e.message); return null; });
          if (my !== token) return;
          if (!a) continue;
          a.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
          a.agent = ag; place.add(a.group); animals.push(a);
        }
      }
      st.animals = animals.length;
      scare = ring('#ff7a64', 1.2, 0.18); scare.visible = false; place.add(scare);
    } else if (n === 'crossing' || n === 'doorway') {
      ground(60, 'meadow');
      if (n === 'doorway') await walls(demo.walls, my);
      folk.setPeople(demo.list.map((a, i) => ({ id: n + i, seed: (i * 2654435761 + 7) >>> 0, role: i % 7 === 0 ? 'elder' : i % 5 === 0 ? 'labourer' : 'villager', job: null })));
      st.people = demo.list.length;
      view(n === 'doorway' ? 30 : 34, 0.85, n === 'doorway' ? 0.9 : 0.4);
    } else if (n === 'party') {
      ground(70, 'meadow');
      await walls(demo.walls, my);
      folk.setPeople([{ id: 'hero', seed: 7, role: 'hero', items: TRAVELLER, sex: 'male' }, ...demo.comp.map((c, i) => ({ id: 'companion' + i, seed: 101 + i * 37, role: 'companion', job: 'watch', sex: i === 1 ? 'female' : 'male' }))]);
      rings = demo.comp.map(() => { const r = ring('#a0e6ff'); place.add(r); return r; });
      rings.goal = ring('#ffdc8c', 0.4); place.add(rings.goal);
      dummy = new THREE.Group();
      { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.7, 8), new THREE.MeshStandardMaterial({ color: '#7a5634', roughness: 0.85 })); post.position.y = 0.85; const sack = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.6, 4, 10), new THREE.MeshStandardMaterial({ color: '#c8a86a', roughness: 0.95 })); sack.position.y = 1.35; dummy.add(post, sack); dummy.traverse(o => { o.castShadow = true; }); }
      dummy.visible = false; place.add(dummy);
      st.people = 4;
      follow = true;
      view(20, 0.8, 0.6, [demo.hero.x, 0, demo.hero.z]);
    } else if (n === 'birds') {
      ground(110, 'meadow');
      const { birdGeometry, birdMaterial, Instances, birdPose } = await import('../../faunakit/js/draw.js');
      const { birdSpec, BIRDS } = await import('../../faunakit/js/birds.js');
      if (my !== token) return;
      birds = {};
      for (const kind of ['crow', 'goose', 'hawk']) {
        const spec = birdSpec(kind, { seed: 3 }), inst = new Instances(birdGeometry(spec, phone ? 'low' : 'medium'), birdMaterial(kind), demo.birds.length);
        for (let i = 0; i < demo.birds.length; i++) inst.colors(i, birdSpec(kind, { seed: 3 + i % 4 }).colors);
        inst.mesh.userData.keep = true; place.add(inst.mesh);
        birds[kind] = { inst, geo: inst.mesh.geometry.userData, F: BIRDS[kind].fly };
      }
      birds.pose = birdPose;
      // a few big trees round the field, for scale (owner rule: 18-27 m)
      const forest = await makeForest([[-30, -26, 'oak', 21], [32, -20, 'beech', 24], [-24, 30, 'pine', 25], [36, 28, 'oak', 19]].map(([x, z, id, h], i) => ({ id, x, y: 0, z, h, rot: i })), { quality: phone ? 'low' : 'medium', wind });
      if (my !== token) return forest.dispose();
      place.add(forest.group);
      st.birds = demo.birds.length;
      follow = true;
      view(34, 0.22, 0.3, [0, 11, 0]);
    }
    st.buildMs = Math.round(performance.now() - t0);
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    const s = renderer.getSize(new THREE.Vector2()); if (s.x === w && s.y === h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  // a tap on the ground = the top-down view's tap at that spot
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) onTap(hit.x, hit.z);
  });

  let time = 0;
  const lead = new THREE.Vector3();
  let flip = false;
  function frame(dt, demo) {
    if (!active) return;
    resize(); time += dt; wind.update(dt);
    if (name === 'herd') {
      // F3 (phone frame check): on a phone each animal's gait (bones + planted feet) is worked every other frame, half the
      // herd one frame and half the next, with the time it missed — the herd still moves every frame
      flip = !flip;
      animals.forEach((a, i) => {
        const p = agentPose(a.agent); a.group.position.set(p.x, 0, p.z); a.group.rotation.y = p.heading;
        a.dtAcc = (a.dtAcc || 0) + dt;
        if (!phone || (i % 2 === 0) === flip) { a.update(a.dtAcc, { speed: p.speed }); a.dtAcc = 0; }
      });
      if (scare) { const s = demo.scareAt; scare.visible = !!s && s.t > 0; if (scare.visible) { scare.position.set(s.x, 0.05, s.z); scare.scale.setScalar(1 + (1.2 - s.t) * 3.5); scare.material.opacity = Math.max(0, s.t); } }
    } else if (name === 'crossing' || name === 'doorway') {
      const poses = demo.list.map(agentPose);
      folk.update(dt, poses, [controls.target.x, controls.target.z]);
    } else if (name === 'party' && rings && dummy) {
      const list = [demo.hero, ...demo.comp], poses = list.map(agentPose);
      folk.update(dt, poses, [demo.hero.x, demo.hero.z]);
      demo.comp.forEach((c, i) => { const r = rings[i]; r.visible = c.slotX != null && !c.busy; if (r.visible) { r.position.set(c.slotX, 0.04, c.slotZ); r.material.color.set(c.slotBack ? '#ffaa78' : '#a0e6ff'); } });
      rings.goal.visible = !!demo.goal; if (demo.goal) rings.goal.position.set(demo.goal[0], 0.04, demo.goal[1]);
      dummy.visible = !!demo.dummy; if (demo.dummy) dummy.position.set(demo.dummy.x, 0, demo.dummy.z);
      // the camera follows the hero (its angle and distance kept) until the person turns it themselves
      if (follow) { lead.set(demo.hero.rx ?? demo.hero.x, 0, demo.hero.rz ?? demo.hero.z).sub(controls.target).multiplyScalar(Math.min(1, dt * 2.5)); controls.target.add(lead); camera.position.add(lead); }
    } else if (name === 'birds' && birds) {
      const style = demo.style, kind = style === 'v' ? 'goose' : style === 'circle' ? 'hawk' : 'crow';
      for (const k of ['crow', 'goose', 'hawk']) birds[k].inst.mesh.visible = k === kind;
      const B = birds[kind], mode = kind === 'hawk' ? 'soar' : 'flap';
      demo.birds.forEach((b, i) => {
        const p = birds.pose(kind, mode, time + i * 0.37, 3 + (i % 4), B.F), sp = Math.hypot(b.v[0], b.v[2]) || 1, pitch = Math.atan2(b.v[1], sp) * 0.6;
        const scale = kind === 'goose' ? 1 : kind === 'hawk' ? 1.1 : 1.2;
        B.inst.set(i, [b.p[0], b.p[1] + p.bob * B.geo.wingSpan * scale, b.p[2]], b.heading, pitch + p.pitch, p.bank, scale, [p.phase, p.amp, p.fold, 0], [p.peck, p.look, 1, p.tailLift], [time + i, p.bank, p.fan, 0]);
      });
      B.inst.commit(demo.birds.length);
      // the camera keeps the flock in view (its middle, smoothed) until the person turns it themselves
      if (follow) { let x = 0, y = 0, z = 0; for (const b of demo.birds) { x += b.p[0]; y += b.p[1]; z += b.p[2]; } const n = demo.birds.length || 1; lead.set(x / n, y / n, z / n).sub(controls.target).multiplyScalar(Math.min(1, dt * 1.5)); controls.target.add(lead); camera.position.add(lead); }
    }
    controls.update();
    renderer.render(scene, camera);
  }
  controls.addEventListener('start', () => { follow = false; });
  return {
    renderer, scene, camera, controls, folk, setDemo, frame,
    get active() { return active; }, set active(on) { active = on; canvas.hidden = !on; if (on) resize(); },
    stats: () => ({ ...st, folk: folk.stats(), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  };
}
