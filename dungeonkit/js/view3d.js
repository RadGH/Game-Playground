// Dungeon Kit — the 3D review view of a populated dungeon. Browser only.
//
//   const view = createDungeonView(canvas, { onPick(roomId), quality })
//   await view.setPlan(plan, purposes)   builds every level from the plan's grid (walls only where floor meets rock)
//   view.setLevel(n | 'all')  view.setCutaway(bool)  view.setLighting('torch' | 'day')  view.setLayers({ monsters, … })
//   view.focus(roomId)  view.frameAll()  view.render(session?)  view.stats  view.dispose()
//   view.startWalk(roomId?)  view.stopWalk()  view.walking()  view.walker()  view.walkTo(x, z)  view.walkInput(inp)
//     free walk (js/freewalk.js): a Tabard traveller on Oathwild's walk grid, a third-person camera kept out of the rock
//
// Look: the House Kit's painted atlas for stone, plank, iron and cloth (walls, floors, columns, doors, furniture,
// chests), Biome Kit rocks, bones, crystals and fungus, Tree Kit trees outdoors. Light: every torch, brazier, candle,
// glowcap, crystal and lava pool is baked into the stone once (per vertex, with a line-of-sight test on the tile grid
// so light never leaks through rock), and the nearest eight are also real lights from one fixed pool that is moved,
// never added or removed (lessons rule 29). Flames and glows are one point cloud each.
// Cutaway (default) stops walls, columns and frames at 3.2 m so a top-down camera sees into every room; full height
// raises them to the plan's ceiling. Markers (encounters, traps, boss events, objectives) are flat floor rings and
// zones — they mark where things are, they do not stand in for monsters.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TILE, regionMap, heightAt, tileOf } from './grid.js';
import { buildDungeonScene, tickFluids } from './scene3d.js';
import { createMonsterModels } from './monsters3d.js';
import { createFreeWalk } from './freewalk.js';

const ROLE_COLOR = { boss: '#ff4d5e', leader: '#ff9a3c', brute: '#e8664a', melee: '#e65a5a', ranged: '#f2c94c', caster: '#b67cff', skirmisher: '#5fd0c0', minion: '#c9a0a0' };
export function createDungeonView(canvas, { onPick = () => {}, quality = 'medium' } = {}) {
  // F3 (2026-12-16, phone frame check): on Low (phones) no MSAA, half the light pool, only nearby monsters breathe
  const low = quality === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'low' ? 1.25 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 2000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.maxPolarAngle = 1.42;
  controls.minDistance = 6;
  controls.maxDistance = 600;
  controls.screenSpacePanning = false;
  const hemi = new THREE.HemisphereLight('#9fb0d0', '#3a3028', 1.2);
  const sun = new THREE.DirectionalLight('#ffe6c4', 0.5);
  sun.position.set(-60, 120, 40);
  scene.add(hemi, sun, sun.target);
  const pool = Array.from({ length: low ? 4 : 8 }, () => { const light = new THREE.PointLight('#ffb36b', 0, 14, 2); scene.add(light); return light; });
  let bakeUniform = { value: 1 };
  const world = new THREE.Group();
  scene.add(world);
  let plan = null, levelGroups = new Map(), disposables = [], markers = new Map(), flames = null, glows = null;
  let lightList = [], level = 'all', cutaway = true, lighting = 'torch', layers = { monsters: true, traps: true, events: true, objectives: true };
  // F3: on Low a monster far from where you look stands still — its bones are neither moved nor re-sent to the GPU every
  // frame (three re-uploads a skinned mesh's bone texture each render: 53 monsters were most of a phone's frame)
  function freeze(b, still) {
    if (!b.skeletons) {
      b.skeletons = [];
      b.group.traverse(o => { if (o.isSkinnedMesh && !b.skeletons.includes(o.skeleton)) { const sk = o.skeleton, up = sk.update.bind(sk); sk.dirty = true; sk.update = () => { if (sk.dirty) { up(); sk.dirty = false; } }; b.skeletons.push(sk); } });
    }
    if (still === !!b.still) return;
    b.still = still;
    if (still) b.group.updateMatrixWorld(true);
    b.group.traverse(o => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = !still; });
  }
  let anim = null, poolTimer = 0, hero = null, freeWalk = null, walkInp = {}, walkSaved = null;
  const stats = { triangles: 0, meshes: 0, props: 0, lights: 0, buildMs: 0 };

  // ------------------------------------------------------------ monsters: Oathwild's own models (js/monsters3d.js), a few at a time
  const monsterLooks = createMonsterModels();
  let monsterBodies = [], ringFor = () => {};
  async function placeMonsters(expected) {
    const group = markers.get('monsters');
    for (const pack of plan.encounters ?? []) for (const m of pack.members) {
      if (plan !== expected) return;
      const body = await monsterLooks.make(m.monster, { boss: !!m.boss });
      if (plan !== expected || !group) { body && disposeBody(body); return; }
      if (!body) { ringFor(m, pack); continue; }
      body.group.position.set(m.at[0], m.at[1], m.at[2]);
      body.group.rotation.y = m.facing ?? 0;
      body.group.userData.area = pack.area;
      group.add(body.group);
      monsterBodies.push(body);
      stats.monsters = monsterBodies.length;
    }
    applyLevel();
  }
  const disposeBody = b => b.group.traverse(o => { if (o.isMesh) { o.geometry?.dispose?.(); } });

  // ------------------------------------------------------------ build: the shared builder (js/scene3d.js — the same meshes Oathwild draws)
  let scene3d = null;
  async function setPlan(next, purposes) {
    void purposes;
    const t0 = performance.now();
    clear();
    plan = next;
    if (!plan?.grid) return stats;
    const built = await buildDungeonScene(plan, { quality });
    if (plan !== next) { built.dispose(); return stats; }
    scene3d = built;
    bakeUniform = built.bake;
    const style = { fog: '#0d0f13', ...(plan.style ?? {}) };
    scene.background = new THREE.Color(style.fog);
    hemi.color.set(style.fill ?? '#9fb0d0');
    scene.fog = new THREE.Fog(style.fog, 60, 420);
    for (const [n, rec] of built.levels) {
      rec.group.userData.trees = rec.trees;
      world.add(rec.group);
      levelGroups.set(n, rec.group);
    }
    // the gates, bars and hidden doors stand as the plan starts them (shut); levers lie back
    for (const g of built.movers.gates) if (g.f.open) g.mesh.position.y = g.y0 + g.lift;
    lightList = built.lights;
    buildMarkers();
    buildFlames();
    hero = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1, 4, 10), new THREE.MeshStandardMaterial({ color: '#79e5c6', emissive: '#2a6a5a', roughness: 0.5 }));
    hero.visible = false;
    world.add(hero);
    disposables.push(hero.geometry, hero.material);
    Object.assign(stats, built.stats);
    stats.meshes = 0;
    world.traverse(o => { if (o.isMesh) stats.meshes++; });
    stats.buildMs = Math.round(performance.now() - t0);
    applyLevel();
    applyLighting();
    frameStart(true);
    built.plantTrees(() => plan === next);
    placeMonsters(next);
    return stats;
  }

  // ------------------------------------------------------------ flames and glows: two point clouds
  function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(c);
    disposables.push(texture);
    return texture;
  }
  function buildFlames() {
    const fires = lightList.filter(l => ['torch', 'brazier', 'candles', 'hearth', 'campfire', 'lava', 'glow', 'crystal'].includes(l.kind));
    const map = glowTexture();
    const make = (size, opacity, scale) => {
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(fires.length * 3), colours = new Float32Array(fires.length * 3);
      fires.forEach((l, i) => {
        positions.set([l.at[0] + Math.sin(l.facing ?? 0) * (l.kind === 'torch' ? 0.25 : 0), l.at[1] + (l.kind === 'torch' ? 0.28 : 0), l.at[2] + Math.cos(l.facing ?? 0) * (l.kind === 'torch' ? 0.25 : 0)], i * 3);
        const c = new THREE.Color(l.color);
        colours.set([c.r, c.g, c.b], i * 3);
      });
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      const materialPoints = new THREE.PointsMaterial({ size, map, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
      const points = new THREE.Points(geometry, materialPoints);
      points.userData = { fires, base: colours.slice(), scale };
      disposables.push(geometry, materialPoints);
      world.add(points);
      return points;
    };
    flames = make(0.9, 1, 1);
    glows = make(4.2, 0.35, 1);
  }

  // ------------------------------------------------------------ markers
  function buildMarkers() {
    markers = new Map();
    const grid = plan.grid;
    const ring = new THREE.RingGeometry(0.5, 0.68, 24); ring.rotateX(-Math.PI / 2);
    const pin = new THREE.ConeGeometry(0.28, 0.6, 4); pin.rotateX(Math.PI);
    const quad = new THREE.PlaneGeometry(1, 1); quad.rotateX(-Math.PI / 2);
    disposables.push(ring, pin, quad);
    const groupFor = kind => { const g = new THREE.Group(); g.userData.kind = kind; world.add(g); markers.set(kind, g); return g; };
    const basic = (color, opacity = 1) => { const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, fog: false }); disposables.push(m); return m; };
    const monsters = groupFor('monsters');
    // (the monsters themselves are Oathwild's models, placed by placeMonsters; a ring stands in only for an id with none)
    ringFor = (m, pack) => {
      const color = ROLE_COLOR[m.role] ?? ROLE_COLOR.melee, size = m.boss ? 2.6 : m.lead ? 1.4 : 1;
      const r = new THREE.Mesh(ring, basic(color)); r.position.set(m.at[0], m.at[1] + 0.06, m.at[2]); r.scale.setScalar(size); r.userData.area = pack.area; monsters.add(r);
      const p = new THREE.Mesh(pin, basic(color)); p.position.set(m.at[0], m.at[1] + (m.boss ? 3.4 : 2.0), m.at[2]); p.scale.setScalar(m.boss ? 2 : 1); p.userData.area = pack.area; p.userData.bob = true; monsters.add(p);
    };
    for (const pack of (plan.encounters ?? []).filter(p => p.route)) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pack.route.map(p => new THREE.Vector3(p[0], p[1] + 0.12, p[2]))), new THREE.LineDashedMaterial({ color: '#ff9a7a', dashSize: 1, gapSize: 0.6, fog: false }));
      line.computeLineDistances(); disposables.push(line.geometry, line.material); monsters.add(line);
    }
    const traps = groupFor('traps');
    for (const h of (plan.hazards ?? []).filter(h => !h.pit && h.size)) {
      const zone = new THREE.Mesh(quad, basic('#ff8a2a', 0.42));
      zone.scale.set(h.size[0], 1, h.size[1]); zone.rotation.y = h.facing ?? 0; zone.position.set(h.at[0], h.at[1] + 0.07, h.at[2]); traps.add(zone);
      const edge = new THREE.Mesh(ring, basic('#ffb15a')); edge.position.set(h.at[0], h.at[1] + 0.08, h.at[2]); edge.scale.setScalar(0.8); traps.add(edge);
    }
    const events = groupFor('events');
    for (const e of plan.events ?? []) {
      if (e.kind === 'breath-lane') {
        const len = Math.hypot(e.to[0] - e.at[0], e.to[2] - e.at[2]);
        const lane = new THREE.Mesh(quad, basic('#c070ff', 0.25));
        lane.scale.set(e.width ?? 6, 1, Math.max(1, len)); lane.rotation.y = Math.atan2(e.to[0] - e.at[0], e.to[2] - e.at[2]);
        lane.position.set((e.at[0] + e.to[0]) / 2, e.to[1] + 0.09, (e.at[2] + e.to[2]) / 2); events.add(lane);
        continue;
      }
      const r = new THREE.Mesh(ring, basic('#c98cff')); r.position.set(e.at[0], e.at[1] + 0.1, e.at[2]); r.scale.setScalar(e.radius ? e.radius * 1.4 : 1.8); events.add(r);
    }
    const objectives = groupFor('objectives');
    for (const f of grid.features.filter(f => ['lever', 'key', 'secret', 'gate'].includes(f.kind))) {
      const y = heightAt(grid, f.at[0], f.at[1]);
      const color = f.kind === 'secret' ? '#a78bfa' : f.kind === 'gate' ? '#ff6b5a' : '#ffd36b';
      const r = new THREE.Mesh(ring, basic(color)); r.position.set(f.at[0], y + 0.1, f.at[1]); r.scale.setScalar(f.kind === 'gate' || f.kind === 'secret' ? 3 : 1.6); objectives.add(r);
    }
    for (const e of grid.entrances) { const r = new THREE.Mesh(ring, basic('#79e5c6')); r.position.set(e.at[0], heightAt(grid, e.at[0], e.at[1]) + 0.1, e.at[1]); r.scale.setScalar(2.4); objectives.add(r); }
    for (const e of grid.exits) { const r = new THREE.Mesh(ring, basic('#79e5c6')); r.position.set(e.at[0], heightAt(grid, e.at[0], e.at[1]) + 0.1, e.at[1]); r.scale.setScalar(2.4); objectives.add(r); }
  }

  // ------------------------------------------------------------ state
  function clear() {
    anim = null;
    if (freeWalk) { endWalk(); freeWalk.dispose(); freeWalk = null; }
    for (const d of disposables) d.dispose?.();
    disposables = [];
    scene3d?.dispose(); scene3d = null;
    monsterBodies = [];
    world.clear();
    levelGroups = new Map();
    markers = new Map();
    flames = glows = hero = null;
    lightList = [];
    Object.assign(stats, { triangles: 0, meshes: 0, props: 0, lights: 0, buildMs: 0 });
  }
  const visibleLevel = n => level === 'all' || String(n) === String(level);
  function applyLevel() {
    for (const [n, group] of levelGroups) {
      group.visible = visibleLevel(n);
      for (const child of group.children) if (child.userData.kind === 'upper') child.visible = !cutaway;
    }
    const levelOfY = y => {
      let best = null, gap = Infinity;
      for (const L of plan?.grid?.levels ?? []) { const d = Math.abs(L.y - y); if (d < gap) { gap = d; best = L.n; } }
      return best;
    };
    for (const [kind, group] of markers) {
      group.visible = layers[kind] !== false;
      for (const child of group.children) {
        const y = child.position.y || child.geometry?.boundingSphere?.center?.y || 0;
        child.visible = level === 'all' || levelOfY(y - 0.5) === Number(level);
      }
    }
    for (const points of [flames, glows]) {
      if (!points) continue;
      const pos = points.geometry.getAttribute('position'), col = points.geometry.getAttribute('color');
      points.userData.hidden = points.userData.fires.map(l => level !== 'all' && levelOfY(l.at[1] - 2) !== Number(level));
      void pos; void col;
    }
  }
  function applyLighting() {
    const day = lighting === 'day';
    // (T4: torchlight a little brighter — the stone and the painted pieces read at the opening view; still firelit)
    hemi.intensity = day ? 2.6 : 2.2;
    sun.intensity = day ? 1.8 : 0.7;
    bakeUniform.value = day ? 0.35 : 1.6;
    renderer.toneMappingExposure = day ? 1.0 : 1.22;
    if (scene.fog) { scene.fog.near = day ? 200 : 60; scene.fog.far = day ? 900 : 420; }
  }

  function boundsOf(filter = () => true) {
    const box = new THREE.Box3();
    const grid = plan.grid;
    for (const room of grid.rooms) {
      if (!filter(room)) continue;
      box.expandByPoint(new THREE.Vector3(room.rect[0], room.y, room.rect[1]));
      box.expandByPoint(new THREE.Vector3(room.rect[2], room.y + 2, room.rect[3]));
    }
    return box;
  }
  function flyTo(target, distance, instant) {
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1) dir.set(0.3, 1.1, 0.62);
    dir.normalize();
    if (dir.y < 0.55) { dir.y = 0.75; dir.normalize(); }
    const to = target.clone().add(dir.multiplyScalar(distance));
    if (instant) { controls.target.copy(target); camera.position.copy(to); controls.update(); return; }
    anim = { t: 0, fromTarget: controls.target.clone(), toTarget: target.clone(), fromPos: camera.position.clone(), toPos: to };
  }
  function frameAll(animate = true) {
    if (!plan?.grid) return;
    const box = boundsOf(room => visibleLevel(room.level));
    if (box.isEmpty()) return;
    const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const aspect = Math.max(0.4, canvas.clientWidth / Math.max(1, canvas.clientHeight));
    const span = Math.max(size.z, size.x / aspect);
    flyTo(centre, span * 0.78 + 14, !animate);
  }
  // T4 (tools overhaul): the view opens on the entrance room, close, from behind the way in (looking across the room to
  // its door) at a 3/4 angle — it opened on a far top-down of every floor, too small and too dark to read. "Whole floor"
  // still frames them all.
  function frameStart(instant = true) {
    const grid = plan?.grid; if (!grid?.rooms?.length) return;
    const e = grid.entrances?.find(x => x.id === 'main') ?? grid.entrances?.[0];
    const room = grid.rooms.find(r => r.id === e?.room) ?? grid.rooms[0];
    const [x0, z0, x1, z1] = room.rect;
    const hx = room.heart?.[0] ?? (x0 + x1) / 2, hz = room.heart?.[1] ?? (z0 + z1) / 2;
    const target = new THREE.Vector3(hx, room.y, hz);
    const aspect = Math.max(0.45, canvas.clientWidth / Math.max(1, canvas.clientHeight));
    const dist = (Math.max(x1 - x0, z1 - z0) * 0.85 + 9) / Math.min(1, aspect * 1.2);
    let vx = (e?.at?.[0] ?? hx) - hx, vz = (e?.at?.[1] ?? hz) - hz;
    const L = Math.hypot(vx, vz); if (L < 1) { vx = 0.45; vz = 0.9; } else { vx /= L; vz /= L; }
    const to = target.clone().addScaledVector(new THREE.Vector3(vx * 0.72, 0.8, vz * 0.72).normalize(), dist);
    if (instant) { anim = null; controls.target.copy(target); camera.position.copy(to); controls.update(); return; }
    anim = { t: 0, fromTarget: controls.target.clone(), toTarget: target, fromPos: camera.position.clone(), toPos: to };
  }
  function focus(roomId) {
    const room = plan?.grid?.rooms.find(r => r.id === roomId);
    if (!room) return;
    if (freeWalk?.active) { const h = room.heart ?? [(room.rect[0] + room.rect[2]) / 2, (room.rect[1] + room.rect[3]) / 2]; freeWalk.walkTo(h[0], h[1]); return; }
    const [x0, z0, x1, z1] = room.rect;
    const target = new THREE.Vector3(room.heart?.[0] ?? (x0 + x1) / 2, room.y, room.heart?.[1] ?? (z0 + z1) / 2);
    flyTo(target, Math.max(x1 - x0, z1 - z0) * 1.05 + 12, false);
  }

  // ------------------------------------------------------------ picking: a tap on the floor selects its room
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || !plan?.grid) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const targets = [...levelGroups.values()].filter(g => g.visible).flatMap(g => g.children.filter(c => c.userData.kind === 'lower'));
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return;
    const t = tileOf(plan.grid, hit.point.x, hit.point.z);
    const v = t >= 0 ? regionMap(plan.grid)[t] : -1;
    if (v >= 0 && v < plan.grid.rooms.length) onPick(plan.grid.rooms[v].id);
  });

  // ------------------------------------------------------------ frame
  let last = performance.now(), time = 0, animT = 0;
  const near = new THREE.Vector3();
  function render(session = null) {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now; time += dt;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    if (anim) {
      anim.t = Math.min(1, anim.t + dt / 0.6);
      const k = anim.t * anim.t * (3 - 2 * anim.t);
      controls.target.lerpVectors(anim.fromTarget, anim.toTarget, k);
      camera.position.lerpVectors(anim.fromPos, anim.toPos, k);
      if (anim.t >= 1) anim = null;
    }
    if (freeWalk?.active) { freeWalk.update(dt, walkInp); walkInp = {}; }
    else controls.update();
    tickFluids(time);
    // flicker: one colour write per flame, hidden ones go black (never removed: rule 29)
    for (const points of [flames, glows]) {
      if (!points) continue;
      const col = points.geometry.getAttribute('color'), base = points.userData.base, fires = points.userData.fires, hidden = points.userData.hidden ?? [];
      for (let i = 0; i < fires.length; i++) {
        const f = hidden[i] ? 0 : 1 - fires[i].flicker * (0.5 + 0.5 * Math.sin(time * (9 + (i % 7)) + i * 1.7)) * Math.abs(Math.sin(time * 2.3 + i));
        col.setXYZ(i, base[i * 3] * f, base[i * 3 + 1] * f, base[i * 3 + 2] * f);
      }
      col.needsUpdate = true;
    }
    for (const group of markers.values()) for (const child of group.children) if (child.userData.bob) child.position.y += Math.sin(time * 3 + child.position.x) * 0.004;
    // the monsters breathe (their idle clips), at most every other frame and only the shown ones
    animT += dt;
    if (animT > 0.033) {
      const at = freeWalk?.active ? freeWalk.state.at : null, cx = at ? at[0] : controls.target.x, cz = at ? at[2] : controls.target.z;
      for (const b of monsterBodies) {
        if (!(b.group.visible && b.group.parent?.visible)) continue;
        const near = !low || Math.hypot(b.group.position.x - cx, b.group.position.z - cz) < 40;
        if (low) freeze(b, !near);
        if (near) { b.update(animT); for (const sk of b.skeletons || []) sk.dirty = true; }
      }
      animT = 0;
    }
    // the light pool follows the camera's target
    poolTimer -= dt;
    if (poolTimer <= 0 && lightList.length) {
      poolTimer = 0.25;
      if (freeWalk?.active) near.set(...freeWalk.state.at); else near.copy(controls.target);
      const candidates = lightList.filter(l => level === 'all' || Math.abs(l.at[1] - (plan.grid.levels.find(L => L.n === Number(level))?.y ?? l.at[1])) < 6)
        .map(l => ({ l, d: Math.hypot(l.at[0] - near.x, l.at[2] - near.z) })).sort((a, b) => a.d - b.d).slice(0, pool.length);
      pool.forEach((light, i) => {
        const c = candidates[i];
        if (!c || lighting === 'day') { light.intensity = 0; return; }
        // (a fire's light hangs above its bowl, a torch's out from its wall: never inside the piece it stands on)
        const lift = ['brazier', 'campfire', 'hearth'].includes(c.l.kind) ? 1.1 : 0.3;
        light.position.set(c.l.at[0] + Math.sin(c.l.facing ?? 0) * 0.5, c.l.at[1] + lift, c.l.at[2] + Math.cos(c.l.facing ?? 0) * 0.5);
        light.color.set(c.l.color);
        light.distance = c.l.radius * 1.2;
        light.userData.base = c.l.intensity * 9;
        light.userData.flicker = c.l.flicker;
      });
    }
    for (const [i, light] of pool.entries()) if (light.userData.base && lighting !== 'day') light.intensity = light.userData.base * (1 - (light.userData.flicker ?? 0) * 0.4 * Math.abs(Math.sin(time * 7 + i)));
    if (hero) {
      hero.visible = !!session;
      if (session) hero.position.set(session.state.at[0], session.state.at[1] + 1, session.state.at[2]);
    }
    renderer.render(scene, camera);
  }

  // ------------------------------------------------------------ free walk
  async function startWalk(roomId = null) {
    if (!plan?.grid || !scene3d) return false;
    freeWalk ??= createFreeWalk({ THREE, scene, camera, renderer, plan, scene3d });
    // walking wants the whole dungeon: every floor shown, walls to full height, eyes-close near plane
    walkSaved = { level, cutaway, near: camera.near, layers: { ...layers } };
    // (the floor rings that mark things for the top-down review would only clutter the view at eye height)
    level = 'all'; cutaway = false; Object.assign(layers, { traps: false, events: false, objectives: false }); applyLevel();
    camera.near = 0.08; camera.updateProjectionMatrix();
    controls.enabled = false; anim = null;
    const room = roomId && plan.grid.rooms.find(r => r.id === roomId);
    const heart = room && (room.heart ?? [(room.rect[0] + room.rect[2]) / 2, (room.rect[1] + room.rect[3]) / 2]);
    await freeWalk.start(heart ? heart[0] : null, heart ? heart[1] : null);
    return true;
  }
  function endWalk() {
    if (!freeWalk?.active) return;
    freeWalk.stop();
    controls.enabled = true;
    if (walkSaved) { level = walkSaved.level; cutaway = walkSaved.cutaway; Object.assign(layers, walkSaved.layers); camera.near = walkSaved.near; camera.updateProjectionMatrix(); applyLevel(); walkSaved = null; }
    // the orbit view picks up where the walker stood
    const at = freeWalk.state.at;
    controls.target.set(at[0], at[1] + 1, at[2]);
    controls.update();
  }

  return {
    setPlan, render, focus, frameAll, frameStart, stats, controls, camera,
    startWalk, stopWalk: endWalk,
    walking: () => !!freeWalk?.active,
    walker: () => (freeWalk?.active ? freeWalk.state : null),
    walkTo(x, z) { freeWalk?.walkTo(x, z); },
    walkInput(inp) { walkInp = inp; },
    setLevel(value) { level = value; applyLevel(); frameAll(); },
    setCutaway(value) { cutaway = value; applyLevel(); },
    setLighting(value) { lighting = value; applyLighting(); poolTimer = 0; },
    setLayers(value) { Object.assign(layers, value); applyLevel(); },
    dispose() { clear(); renderer.dispose(); controls.dispose(); },
  };
}

