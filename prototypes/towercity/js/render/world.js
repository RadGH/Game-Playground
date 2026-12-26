// Tower City — everything round the tower: the level's ground (from the same boxes the physics stands on), water, the
// street in front with cars, lamps, big trees and people at their real sizes (game-standards 16.2), the city skyline
// behind, far hills and clouds at several heights. Built once per level.
import * as THREE from 'three';
import { groundBoxes } from '../sim/sim.js';
import { rnd } from './textures.js';

/** Map a material's pictures by world position (metres / size), so one painted picture repeats evenly on any box. */
export function worldUV(mat, sx = 8, sy = sx, { top = null } = {}) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      {
        #ifdef USE_INSTANCING
          vec4 wpU = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 wnU = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        #else
          vec4 wpU = modelMatrix * vec4(position, 1.0); vec3 wnU = normalize(mat3(modelMatrix) * normal);
        #endif
        vec2 cu = abs(wnU.y) > 0.6 ? wpU.xz / vec2(${(top || sx).toFixed(2)}) : (abs(wnU.x) > 0.6 ? wpU.zy : wpU.xy) / vec2(${sx.toFixed(2)}, ${sy.toFixed(2)});
        #ifdef USE_MAP
          vMapUv = cu;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = cu;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = cu;
        #endif
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv = cu;
        #endif
      }`);
  };
  mat.customProgramCacheKey = () => `wuv${sx}:${sy}:${top}`;
  return mat;
}
const stdOf = (t, extra = {}) => new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, ...extra });

export function buildWorld(level, T, { quality = {} } = {}) {
  const group = new THREE.Group(), own = [], R = rnd(level.id.length * 97 + 13), lit = [];
  const keep = m => { own.push(m); return m; };
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; group.add(m); return m; };
  // the plot: the foundation's whole width (the plaza in front of it and the open ground round it follow it)
  const bx = (level.base || []).flatMap(b => [b.x0, b.x1]), plot = bx.length ? [Math.min(...bx), Math.max(...bx)] : [-12, 12], plotMid = (plot[0] + plot[1]) / 2, plotHalf = (plot[1] - plot[0]) / 2;
  const look = { plain: 'earth', hill: 'earth', riverbank: 'mud', ledges: 'rock', pier: 'rock', ruins: 'earth' }[level.id] || 'earth';
  const soil = keep(worldUV(stdOf(T[look], { color: look === 'rock' ? 0xb8b2a8 : 0xffffff }), 12));
  const grass = keep(worldUV(stdOf(T.grass), 6, 6, { top: 6 }));
  // ---- the level's ground: each physics box, deep in z, with a skin of grass on top where it is earth
  const gb = groundBoxes(level), DZ = 260;
  for (const b of gb) {
    const m = add(new THREE.BoxGeometry(b.hx * 2, b.hy * 2, DZ), soil, b.x, b.y, -DZ / 2 + 40); m.rotation.z = b.a;
    if (b.kind === 'earth' || b.kind === 'soft' || b.kind === 'footing') { const top = add(new THREE.BoxGeometry(b.hx * 2, 0.3, DZ), b.kind === 'soft' ? soil : grass, 0, 0, 0); top.position.set(b.x - Math.sin(b.a) * (b.hy - 0.14), b.y + Math.cos(b.a) * (b.hy - 0.14), -DZ / 2 + 40); top.rotation.z = b.a; }
  }
  // ---- water
  let water = null;
  for (const w of level.water || []) {
    const mat = keep(new THREE.MeshStandardMaterial({ color: level.id === 'pier' ? 0x2f5f78 : 0x4a6a5c, roughness: 0.12, metalness: 0.1, normalMap: T.waterNormal, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.92 }));
    T.waterNormal.repeat.set(60, 60);
    const x0 = Math.max(-1500, w.x0), x1 = Math.min(1500, w.x1);
    water = add(new THREE.PlaneGeometry(x1 - x0, 2400).rotateX(-Math.PI / 2), mat, (x0 + x1) / 2, w.y, -1100);
  }
  // ---- far land: a wide plain out to the horizon (or the far shore across the water), hills beyond
  const farY = level.water?.length && level.id === 'pier' ? -0.6 : 0;
  if (level.id === 'pier') add(new THREE.BoxGeometry(5000, 4, 600), soil, 0, -2, -1500);
  else add(new THREE.PlaneGeometry(5000, 2600).rotateX(-Math.PI / 2), grass, 0, farY - 0.05, -1400);
  const hillMat = keep(worldUV(stdOf(T.grass, { color: 0x9fb08a }), 40, 40, { top: 40 }));
  for (let i = 0; i < 9; i++) { const r = 180 + R() * 260, h = 50 + R() * 130, m = add(new THREE.ConeGeometry(r, h, 9, 1), hillMat, (R() - 0.5) * 3600, h / 2 - 2, -1650 - R() * 700); m.scale.z = 0.6; }
  // ---- the city behind: a low town in the middle distance (houses with pitched roofs, 6-15 m), then the city's
  // towers far off (25-170 m), each block its own tint and height so no two neighbours repeat
  const cityMats = T.city.map(t => keep(worldUV(stdOf(t, { emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0 }), 16, 32, { top: 16 })));
  lit.push(...cityMats);
  const boxG = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  const far = quality.distance === 'near' ? 0.55 : 1, per = Math.round(120 * far);
  const shoreZ = level.id === 'pier' ? -1250 : -420;
  const tints = [[0.95, 0.93, 0.9], [0.78, 0.82, 0.88], [0.9, 0.84, 0.76], [0.7, 0.74, 0.8], [0.98, 0.96, 0.92], [0.82, 0.78, 0.74]];
  for (let k = 0; k < 3; k++) {
    const mesh = new THREE.InstancedMesh(boxG, cityMats[k], per); let n = 0;
    for (let i = 0; i < per; i++) {
      const z = shoreZ - R() * (level.id === 'pier' ? 260 : 1000 * far), x = (R() - 0.5) * (2000 + Math.abs(z) * 1.4);
      const dist = Math.min(1, Math.abs(z) / 1200), h = (25 + R() * 35 + R() * R() * 150 * (0.4 + dist)) * (k === 2 ? 1.25 : 1), w = 22 + R() * 30, d = 18 + R() * 24;
      M4.compose(v.set(x, h / 2 + farY, z), q.setFromAxisAngle(v.clone().set(0, 1, 0), (R() - 0.5) * 0.3), s.set(w, h, d)); mesh.setMatrixAt(n, M4);
      const t = tints[Math.floor(R() * tints.length)]; mesh.setColorAt(n++, col.setRGB(t[0], t[1], t[2]));
    }
    mesh.count = n; mesh.receiveShadow = false; group.add(mesh);
  }
  if (level.id !== 'pier' && level.id !== 'ledges') {
    // the low town: houses and small blocks with pitched roofs, between the site and the city
    const houseMat = keep(worldUV(stdOf(T.home[1], { emissiveMap: T.home[1].emissiveMap, emissive: 0xffffff, emissiveIntensity: 0 }), 8, 7.2, { top: 8 })); lit.push(houseMat);
    const roofMat = keep(new THREE.MeshStandardMaterial({ map: T.roof.map, normalMap: T.roof.normalMap, color: 0x8a4a3a, roughness: 0.9 }));
    const roofG = new THREE.CylinderGeometry(0.72, 0.72, 1, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);     // (a ridge along x, the apex up)
    const NH = Math.round(140 * far), houses = new THREE.InstancedMesh(boxG, houseMat, NH), roofs = new THREE.InstancedMesh(roofG, roofMat, NH); let n = 0;
    for (let i = 0; i < NH * 3 && n < NH; i++) {
      const z = -70 - R() * 330, x = (R() - 0.5) * (700 + Math.abs(z) * 1.6);
      if (Math.abs(x - plotMid) < plotHalf + 30 && z > -150) continue;            // (round the site stays open)
      if (level.water?.some(w => x > w.x0 - 10 && x < w.x1 + 10)) continue;
      const h = 6 + Math.floor(R() * 4) * 3, w = 9 + R() * 10, d = 9 + R() * 8, ry = (R() - 0.5) * 0.25, gy = level.id === 'hill' ? Math.tan(8 * Math.PI / 180) * x : 0;
      q.setFromAxisAngle(v.set(0, 1, 0), ry);
      M4.compose(v.set(x, gy + h / 2, z), q, s.set(w, h, d)); houses.setMatrixAt(n, M4); const t = tints[Math.floor(R() * tints.length)]; houses.setColorAt(n, col.setRGB(t[0], t[1] * 0.95, t[2] * 0.9));
      M4.compose(v.set(x, gy + h + 1.6, z), q, s.set(w * 1.02, 3.2, d * 0.75)); roofs.setMatrixAt(n, M4); roofs.setColorAt(n++, col.setHSL(0.02 + R() * 0.06, 0.35 + R() * 0.2, 0.28 + R() * 0.12));
    }
    houses.count = roofs.count = n; houses.castShadow = roofs.castShadow = true; houses.receiveShadow = true; group.add(houses, roofs);
  }
  // ---- the street in front (flat levels): road, pavement, lamps, cars, big trees, people
  const street = level.street || (level.id !== 'pier' && level.id !== 'ledges' && level.id !== 'hill');
  const people = [];
  if (street) {
    const asph = keep(worldUV(stdOf(T.asphalt), 7.2, 7.2, { top: 7.2 })), pave = keep(worldUV(stdOf(T.paving), 4, 4, { top: 4 }));
    add(new THREE.BoxGeometry(400, 0.2, 7.2), asph, 0, 0.05, 25);
    add(new THREE.BoxGeometry(400, 0.3, 3), pave, 0, 0.1, 20); add(new THREE.BoxGeometry(400, 0.3, 3), pave, 0, 0.1, 30);
    add(new THREE.BoxGeometry(plotHalf * 2 + 36, 0.24, 9), pave, plotMid, 0.08, 13.5);          // the plaza in front of the slab
    const post = keep(new THREE.MeshStandardMaterial({ map: T.steelGrey.map, normalMap: T.steelGrey.normalMap, color: 0x3b4148, metalness: 0.6, roughness: 0.5 }));
    const lamp = keep(new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.4 })); lit.push(lamp); lamp.userData.lamp = true;
    for (let x = -120; x <= 120; x += 24) { const p = add(new THREE.CylinderGeometry(0.1, 0.14, 8, 8), post, x, 4, 20.6); p.castShadow = true; const a = add(new THREE.BoxGeometry(1.4, 0.1, 0.12), post, x + 0.6, 8, 20.6); a.castShadow = true; add(new THREE.BoxGeometry(0.8, 0.16, 0.36), lamp, x + 1.1, 7.9, 20.6); }
    // cars: 4.5 x 1.8 x 1.5 (body) with a cabin, parked and moving
    const cars = [];
    for (let i = 0; i < 14; i++) {
      const mat = keep(new THREE.MeshStandardMaterial({ map: T.car[i % 5], roughness: 0.35, metalness: 0.4 })), car = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.8, 1.8), mat); body.position.y = 0.55; const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.65, 1.6), mat); cab.position.set(-0.2, 1.2, 0);
      for (const m of [body, cab]) { m.castShadow = true; car.add(m); }
      const lane = i % 2, x = -150 + R() * 300; car.position.set(x, 0.15, lane ? 23.2 : 26.8); car.rotation.y = lane ? 0 : Math.PI;
      car.userData = { v: i < 6 ? 0 : (lane ? 1 : -1) * (7 + R() * 5) }; if (i < 6) car.position.z = 21.8 - 0.1; cars.push(car); group.add(car);
    }
    group.userData.cars = cars;
    // big street trees (18-27 m: lessons rule 74), a few leaf clumps each
    const bark = keep(new THREE.MeshStandardMaterial({ map: T.bark.map, normalMap: T.bark.normalMap, roughness: 1 })), leaf = keep(new THREE.MeshStandardMaterial({ map: T.leaves, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }));
    for (const x of [-30, -10, 10, 30, 52].map(d => plotMid + Math.sign(d || 1) * (plotHalf + 14 + Math.abs(d)))) {
      const h = 18 + R() * 8, tr = add(new THREE.CylinderGeometry(0.35, 0.75, h * 0.62, 10), bark, x, h * 0.31, 32.5); tr.castShadow = true;
      for (let c = 0; c < 6; c++) { const r = 3.4 + R() * 2.6, m = add(new THREE.IcosahedronGeometry(r, 1), leaf, x + (R() - 0.5) * 7, h * 0.62 + (R() - 0.2) * 5, 32.5 + (R() - 0.5) * 6); m.castShadow = true; }
    }
    // people: 1.8 m, walking the pavements and the plaza
    const pMat = keep(new THREE.MeshStandardMaterial({ map: T.person, roughness: 0.8 }));
    for (let i = 0; i < 26; i++) {
      const g = new THREE.Group(), tint = new THREE.Color().setHSL(R(), 0.45, 0.45), body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.05, 3, 8), pMat.clone()); body.material.color = tint; own.push(body.material);
      body.position.y = 0.75; const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), pMat); head.position.y = 1.62; for (const m of [body, head]) { m.castShadow = true; g.add(m); }
      const onPlaza = i < 10; g.position.set(onPlaza ? plotMid + (R() - 0.5) * (plotHalf * 2 + 26) : -120 + R() * 240, 0.25, onPlaza ? 10 + R() * 6 : (R() < 0.5 ? 20 : 30)); g.userData = { v: (R() < 0.5 ? -1 : 1) * (0.9 + R() * 0.6), plaza: onPlaza };
      people.push(g); group.add(g);
    }
  }
  // ---- the pier's piles and deck edge, rocks under the ledges
  if (level.id === 'ledges') for (let i = 0; i < 40; i++) { const r = 2 + R() * 6, m = add(new THREE.DodecahedronGeometry(r, 0), soil, (R() < 0.5 ? -1 : 1) * (10 + R() * 70), -1 + R() * 2, -10 - R() * 80); m.castShadow = true; }
  // ---- clouds: soft puffs from low haze to high, drifting with the wind
  const clouds = [], nC = quality.clouds === false ? 0 : 60;
  for (let i = 0; i < nC; i++) {
    const mat = keep(new THREE.SpriteMaterial({ map: T.cloud[i % 3], transparent: true, depthWrite: false, opacity: 0.55 + R() * 0.35, fog: true })), sp = new THREE.Sprite(mat);
    const y = 90 + R() * R() * 900, z = -200 - R() * 1400, sc = 90 + R() * 220 + y * 0.15;
    sp.position.set((R() - 0.5) * 3000, y, z); sp.scale.set(sc, sc * 0.45, 1); sp.userData = { drift: 0.6 + R() * 1.2 }; clouds.push(sp); group.add(sp);
  }
  // near clouds the tower climbs through (only once it is tall)
  for (let i = 0; i < (nC ? 10 : 0); i++) {
    const mat = keep(new THREE.SpriteMaterial({ map: T.cloud[i % 3], transparent: true, depthWrite: false, opacity: 0.35, fog: false })), sp = new THREE.Sprite(mat);
    sp.position.set((R() - 0.5) * 300, 160 + R() * 380, -30 - R() * 60); const sc = 60 + R() * 80; sp.scale.set(sc, sc * 0.45, 1); sp.userData = { drift: 1 + R(), near: true }; clouds.push(sp); group.add(sp);
  }
  return {
    group, lit, water, clouds, people,
    update(dt, t, wind) {
      for (const c of clouds) { c.position.x += c.userData.drift * (0.8 + Math.abs(wind) * 0.5) * Math.sign(wind || 1) * dt * 4; if (c.position.x > 1600) c.position.x -= 3200; if (c.position.x < -1600) c.position.x += 3200; }
      for (const c of group.userData.cars || []) { if (!c.userData.v) continue; c.position.x += c.userData.v * dt; if (c.position.x > 200) c.position.x -= 400; if (c.position.x < -200) c.position.x += 400; }
      for (const p of people) { p.position.x += p.userData.v * dt; const lim = p.userData.plaza ? plotHalf + 14 : 130, cx = p.userData.plaza ? plotMid : 0; if (Math.abs(p.position.x - cx) > lim) p.userData.v *= -1; p.rotation.y = p.userData.v > 0 ? Math.PI / 2 : -Math.PI / 2; p.children[0].position.y = 0.75 + Math.abs(Math.sin(t * 6 + p.id)) * 0.04; }
      if (water) { T.waterNormal.offset.x = t * 0.004 * Math.sign(wind || 1); T.waterNormal.offset.y = t * 0.002; }
    },
    dispose() { group.traverse(o => o.geometry?.dispose?.()); for (const m of own) m.dispose(); },
  };
}
