// Girderfall — the things around the buildings, all built in code: the city to the horizon, the site (paving, kerb,
// barriers, containers), cranes, charges, ropes with their winches, and the goal lines.
import * as THREE from 'three';

import { rnd, containerSpots } from '../rules/yard.js';
import { nearPost } from './sightline.js';

/** Box-projected texture coordinates in metres for instanced (or plain) boxes scaled by their matrix; optional girder bending. */
export function metreMaterial(mat, { scale = 0.5, bend = false, instanced = true } = {}) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.gTexScale = { value: scale };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float gTexScale; attribute vec2 aSeed;
        ${bend ? `attribute vec3 aBendA; attribute vec3 aBendB; attribute vec3 aBow;
        vec3 gRot(vec3 v, vec3 r) { float a = length(r); if (a < 1e-4) return v; vec3 k = r / a; float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }` : ''}
        vec3 gSizeOf() { ${instanced ? 'return vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));' : 'return vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));'} }`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        { vec3 gs = gSizeOf(); vec3 gp = position * gs; vec3 an = abs(normal); vec2 guv = an.x > 0.5 ? gp.zy : (an.y > 0.5 ? gp.xz : gp.xy); guv = guv * gTexScale + aSeed;
          #ifdef USE_MAP
            vMapUv = guv;
          #endif
          #ifdef USE_NORMALMAP
            vNormalMapUv = guv;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = guv;
          #endif
          #ifdef USE_EMISSIVEMAP
            vEmissiveMapUv = guv;
          #endif
        }`);
    if (bend) sh.vertexShader = sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { float gh = gSizeOf().y * 0.5; float gt = position.y * 2.0; objectNormal = gRot(gRot(objectNormal, aBendB * smoothstep(0.15, 1.0, gt)), aBendA * smoothstep(0.15, 1.0, -gt)); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 gs = gSizeOf(); vec3 gp = position * gs; float gh = gs.y * 0.5; float gt = gp.y / gh;
          vec3 pb = vec3(0.0, gh, 0.0), pa = vec3(0.0, -gh, 0.0);
          gp = pb + gRot(gp - pb, aBendB * smoothstep(0.15, 1.0, gt));
          gp = pa + gRot(gp - pa, aBendA * smoothstep(0.15, 1.0, -gt));
          float mid = 1.0 - gt * gt; gp += aBow * mid * mid;
          transformed = gp / gs; }`);
  };
  mat.customProgramCacheKey = () => `metre-${bend}-${instanced}`;
  return mat;
}
const seedAttr = (mesh, n, r = Math.random) => { const a = new Float32Array(n * 2); for (let i = 0; i < a.length; i++) a[i] = r() * 7; mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 2)); };

/** The ground, the site and the city around it. Returns { group, setLook(look), dispose() }. */
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
/** A flat square (side `span`, facing up) with a square hole of half-size `hole` in the middle; uv 0-1 over the whole span. */
export function holedPlane(span, hole) {
  const h = span / 2, pos = [], uv = [], idx = [];
  const ring = [[-h, -h], [h, -h], [h, h], [-h, h]], inner = [[-hole, -hole], [hole, -hole], [hole, hole], [-hole, hole]];
  for (const [x, z] of [...ring, ...inner]) { pos.push(x, 0, z); uv.push(x / span + 0.5, 0.5 - z / span); }
  // four strips: outer i, outer i+1, inner i+1, inner i (wound so the face looks up)
  for (let i = 0; i < 4; i++) { const a = i, b = (i + 1) % 4, c = 4 + (i + 1) % 4, d = 4 + i; idx.push(a, d, c, a, c, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export function createBackdrop(tex, { half = 34, seed = 7, tall = 0 } = {}) {
  const group = new THREE.Group(), R = rnd(seed), M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const own = [];
  const std = (t, extra = {}) => { const p = { roughness: 1, metalness: 0, ...extra }; for (const k of ['map', 'normalMap', 'roughnessMap']) if (t[k]) p[k] = t[k]; const m = new THREE.MeshStandardMaterial(p); own.push(m); return m; };
  // ---- ground: asphalt out to the city, a paved site in the middle with a kerb
  const rep = t => { const o = {}; for (const k of ['map', 'normalMap', 'roughnessMap']) { o[k] = t[k].clone(); o[k].needsUpdate = true; } return o; };
  const BLOCK = 44, SPAN = BLOCK * 36;
  const asph = { map: tex.streets.clone(), normalMap: tex.asphalt.normalMap.clone(), roughnessMap: tex.asphalt.roughnessMap.clone() }; asph.map.repeat.set(SPAN / BLOCK, SPAN / BLOCK); asph.map.offset.set(0.5, 0.5); asph.normalMap.repeat.set(SPAN / 5, SPAN / 5); asph.roughnessMap.repeat.set(SPAN / 5, SPAN / 5); for (const k in asph) asph[k].needsUpdate = true;
  // (R4, reports #329/#330: the streets flickered through the paved site seen from high up. The asphalt now has a hole
  // where the site is, so no two ground layers ever lie on top of each other, and it sits a little lower as well.)
  const ground = new THREE.Mesh(holedPlane(SPAN, half), std(asph, { color: 0xbdbdc0 })); ground.receiveShadow = true; ground.position.y = -0.05; group.add(ground);
  const pave = rep(tex.paving); for (const k in pave) pave[k].repeat.set(half / 2, half / 2);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2), std(pave, { color: 0xb9b4aa })); pad.receiveShadow = true; group.add(pad);
  const boxG = new THREE.BoxGeometry(1, 1, 1);
  // kerb + barriers + containers + lamp posts (instanced, metre-mapped)
  const conc = metreMaterial(std(tex.concrete, { color: 0xc8c4bc })), n1 = 4 + Math.floor(half * 8 / 3.2);
  const kerb = new THREE.InstancedMesh(boxG, conc, n1); kerb.castShadow = kerb.receiveShadow = true; let k1 = 0;
  const put = (mesh, i, x, y, z, sx, sy, sz, ry = 0) => { M.compose(v.set(x, y, z), q.setFromAxisAngle(s.set(0, 1, 0), ry), s.set(sx, sy, sz)); mesh.setMatrixAt(i, M); };
  put(kerb, k1++, 0, 0.07, -half, half * 2 + 0.6, 0.18, 0.5); put(kerb, k1++, 0, 0.07, half, half * 2 + 0.6, 0.18, 0.5); put(kerb, k1++, -half, 0.07, 0, 0.5, 0.18, half * 2 + 0.6); put(kerb, k1++, half, 0.07, 0, 0.5, 0.18, half * 2 + 0.6);
  for (let side = 0; side < 4; side++) for (let t = -half + 2; t < half - 1; t += 3.2) {
    if (Math.abs(t) < 4 && side === 0) continue;                    // the gate
    const x = side < 2 ? t : (side === 2 ? -half + 0.9 : half - 0.9), z = side < 2 ? (side === 0 ? half - 0.9 : -half + 0.9) : t;
    put(kerb, k1++, x, 0.45, z, side < 2 ? 2.9 : 0.5, 0.9, side < 2 ? 0.5 : 2.9);
  }
  kerb.count = k1; seedAttr(kerb, n1, R); group.add(kerb);
  const steel = metreMaterial(std({ normalMap: tex.steel.normalMap, roughnessMap: tex.concrete.roughnessMap }, { metalness: 0.35, roughness: 0.7 }));
  // (#331: a top container always stands on a bottom one: rules/yard.js)
  const spots = containerSpots(half, R, 6), cont = new THREE.InstancedMesh(boxG, steel, 24); cont.castShadow = cont.receiveShadow = true; let k2 = 0;
  const hues = [0x9c3b2e, 0x2e5f8c, 0x3d7a4e, 0xc48a2c, 0x7a7f86, 0x8a4a2a];
  for (const o of spots) { put(cont, k2, o.at[0], o.at[1], o.at[2], o.size[0], o.size[1], o.size[2], o.ry); cont.setColorAt(k2++, c.setHex(hues[o.hue])); }
  cont.count = k2; seedAttr(cont, 24, rnd(seed * 7 + 3)); group.add(cont);
  for (let i = 0; i < 28; i++) R();                                    // (the draws the old container seeds took: the city after them is unchanged)
  // ---- the city: blocks on the street grid, four kinds of front, hazier with distance
  const cityMats = tex.fronts.map((f, i) => { const m = metreMaterial(new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.lit, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: i === 2 ? 0.25 : 0.8, metalness: i === 2 ? 0.6 : 0.05 }), { scale: 1 / [26, 28, 30, 22][i] }); own.push(m); return m; });
  const NB = 150, cities = cityMats.map(m => { const c2 = new THREE.InstancedMesh(boxG, m, NB); c2.count = 0; c2.castShadow = false; c2.receiveShadow = false; seedAttr(c2, NB, R); group.add(c2); return c2; });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5b5d61, roughness: 0.9 }); own.push(roofMat);
  const roofs = new THREE.InstancedMesh(boxG, roofMat, 420); roofs.count = 0; group.add(roofs);
  const blocks = [];                                                 // (each city block's box, so one between the camera and the site can step aside)
  const taken = new Set(), reach = Math.ceil((half + 30) / BLOCK);
  for (let bx = -14; bx <= 14; bx++) for (let bz = -14; bz <= 14; bz++) {
    if (Math.max(Math.abs(bx), Math.abs(bz)) <= reach) continue;                // the site and the streets round it
    const ring = Math.max(Math.abs(bx), Math.abs(bz)) - reach, cx = bx * BLOCK, cz = bz * BLOCK;
    if (ring > 3 && R() < 0.25 + ring * 0.05) continue;                         // gaps further out
    // one to three buildings on a block
    const n = R() < 0.45 ? 1 : R() < 0.7 ? 2 : 3, far = Math.min(1, ring / 6);
    for (let k = 0; k < n; k++) {
      const kind = Math.floor(R() * 4), mesh = cities[ring < 2 && kind === 2 ? 0 : kind]; if (mesh.count >= NB) continue;
      const w = n === 1 ? 24 + R() * 6 : 11 + R() * 4, d = n === 3 ? 11 + R() * 4 : 24 + R() * 6, ox = n === 1 ? 0 : (k === 0 ? -8 : k === 1 ? 8 : 0), oz = n === 3 ? (k === 2 ? 8 : -8) : 0;
      let h = (8 + R() * 14 + far * (20 + R() * R() * 150)) * (kind === 3 ? 0.5 : 1) * (kind === 2 ? 1.4 : 1);
      if (tall > 60) h = Math.min(h, tall * (0.3 + 0.06 * ring));          // (round a skyscraper site the city stays lower near by, so the towers on the site lead the skyline)
      put(mesh, mesh.count, cx + ox, h / 2, cz + oz, n === 3 && k === 2 ? 26 : w, h, n === 3 && k === 2 ? 11 : d);
      { const bw = (n === 3 && k === 2 ? 26 : w) / 2 + 0.6, bd = (n === 3 && k === 2 ? 11 : d) / 2 + 0.6; blocks.push({ mesh, i: mesh.count, roof: [], r0: roofs.count, min: [cx + ox - bw, 0, cz + oz - bd], max: [cx + ox + bw, h + 4, cz + oz + bd], hid: false, m: null, rm: [] }); }
      const g = 0.3 + R() * 0.3, wm = R() * 0.07; mesh.setColorAt(mesh.count++, c.setRGB(g + wm, g + wm * 0.5, g));
      if (roofs.count < 418) { put(roofs, roofs.count++, cx + ox, h + 0.25, cz + oz, (n === 3 && k === 2 ? 26 : w) + 0.6, 0.5, (n === 3 && k === 2 ? 11 : d) + 0.6); if (R() < 0.6) put(roofs, roofs.count++, cx + ox + (R() - 0.5) * 4, h + 1.6, cz + oz + (R() - 0.5) * 4, 3 + R() * 4, 2.4, 3 + R() * 4); }
      { const b = blocks[blocks.length - 1]; for (let r = b.r0; r < roofs.count; r++) b.roof.push(r); }
    }
  }
  // lamp posts along the kerb, their lamps glow
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.6, metalness: 0.6 }); own.push(postMat);
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.13, 8, 8), postMat, 16), lampMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }); own.push(lampMat);
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.12, 0.3), lampMat, 16); let kp = 0; const postAt = [];
  for (let side = 0; side < 4; side++) for (let t = -1.5; t <= 1.5; t += 1) { const off = half + 3, x = side === 0 ? t * half * 0.62 : side === 1 ? t * half * 0.62 : side === 2 ? off : -off, z = side === 0 ? -off : side === 1 ? off : t * half * 0.62; put(posts, kp, x, 4, z, 1, 1, 1); put(lamps, kp, x - Math.sign(x) * (side > 1 ? 0.5 : 0), 7.95, z - Math.sign(z) * (side < 2 ? 0.5 : 0), 1, 1, 1, side < 2 ? Math.PI / 2 : 0); postAt.push({ i: kp, x, z, hid: false }); kp++; }
  posts.count = lamps.count = kp; posts.castShadow = true; group.add(posts, lamps);
  // ---- traffic: cars on the streets round the site (headlights ahead, tail lights behind)
  const NC = 64, carMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.5 }), headMat = new THREE.MeshBasicMaterial({ color: 0xfff3d0, toneMapped: false }), tailMat = new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false });
  own.push(carMat, headMat, tailMat);
  const cars = new THREE.InstancedMesh(boxG, carMat, NC * 2), heads = new THREE.InstancedMesh(boxG, headMat, NC), tails = new THREE.InstancedMesh(boxG, tailMat, NC);
  for (const m of [cars, heads, tails]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); }
  cars.castShadow = true;
  const lines = []; for (let k = -6; k <= 5; k++) { const cc = (k + 0.5) * BLOCK; if (Math.abs(cc) > half + 12) lines.push(cc); }
  const paints = [0xb9bcc2, 0x30343a, 0x8c2f27, 0x2f4f7a, 0xd8d4c8, 0x4c5a44, 0x1f2227, 0xc9a23a], fleet = [];
  for (let i = 0; i < NC; i++) { const dir = R() < 0.5 ? 1 : -1, van = R() < 0.2; fleet.push({ axis: i % 2, line: lines[Math.floor(R() * lines.length)], dir, at: (R() - 0.5) * 520, speed: 7 + R() * 7, van }); cars.setColorAt(i * 2, c.setHex(paints[Math.floor(R() * paints.length)])); cars.setColorAt(i * 2 + 1, c.setHex(0x1c2228)); }
  const drive = dt => {
    for (let i = 0; i < NC; i++) {
      const f = fleet[i]; f.at += f.speed * f.dir * dt; if (f.at > 270) f.at -= 540; else if (f.at < -270) f.at += 540;
      const lane = f.line + f.dir * (f.axis ? -2.4 : 2.4), x = f.axis ? f.at : lane, z = f.axis ? lane : f.at, ry = f.axis ? (f.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (f.dir > 0 ? 0 : Math.PI);
      const L = f.van ? 5.4 : 4.3, H = f.van ? 2.2 : 0.75, fx = f.axis ? f.dir : 0, fz = f.axis ? 0 : f.dir;
      put(cars, i * 2, x, 0.3 + H / 2, z, 1.85, H, L, ry);
      if (f.van) put(cars, i * 2 + 1, x + fx * 2.1, 1.75, z + fz * 2.1, 1.7, 0.7, 0.9, ry); else put(cars, i * 2 + 1, x - fx * 0.25, 1.3, z - fz * 0.25, 1.6, 0.55, 2.1, ry);
      put(heads, i, x + fx * L / 2, 0.75, z + fz * L / 2, 1.5, 0.16, 0.1, ry); put(tails, i, x - fx * L / 2, 0.8, z - fz * L / 2, 1.5, 0.14, 0.1, ry);
    }
    cars.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = tails.instanceMatrix.needsUpdate = true;
  };
  drive(0);
  return {
    group, ground, pad, update: drive,
    /** A tall site's camera stands far out, among the city: a block that stands between the camera and the point it looks
     *  at (or round the camera) is hidden, and comes back once the view is clear of it. */
    clearView(eye, ats) {
      const o = [eye.x, eye.y, eye.z], dirty = new Set();
      const crosses = (b, at) => { const d = [at.x - o[0], at.y - o[1], at.z - o[2]]; let t0 = 0, t1 = 1; for (let a = 0; a < 3 && t0 <= t1; a++) { if (Math.abs(d[a]) < 1e-9) { if (o[a] < b.min[a] - 2 || o[a] > b.max[a] + 2) return false; continue; } let u = (b.min[a] - 2 - o[a]) / d[a], w = (b.max[a] + 2 - o[a]) / d[a]; if (u > w) [u, w] = [w, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, w); } return t0 <= t1; };
      for (const b of blocks) {
        const hide = ats.some(at => crosses(b, at));
        if (hide === b.hid) continue;
        if (!b.m) { b.m = new THREE.Matrix4(); b.mesh.getMatrixAt(b.i, b.m); b.rm = b.roof.map(r => { const m4 = new THREE.Matrix4(); roofs.getMatrixAt(r, m4); return [r, m4]; }); }
        b.hid = hide; b.mesh.setMatrixAt(b.i, hide ? HIDE : b.m); for (const [r, m4] of b.rm) roofs.setMatrixAt(r, hide ? HIDE : m4); dirty.add(b.mesh); dirty.add(roofs);
      }
      // A lamp post is thin, but one right in front of the lens is a bar across the picture: a post the line of sight passes
      // within 1.2 m of, less than 30 m from the camera (or one the camera stands beside), is hidden with its lamp.
      for (const p of postAt) {
        const hide = ats.some(at => nearPost(o, at, p));
        if (hide === p.hid) continue;
        if (!p.m) { p.m = new THREE.Matrix4(); posts.getMatrixAt(p.i, p.m); p.lm = new THREE.Matrix4(); lamps.getMatrixAt(p.i, p.lm); }
        p.hid = hide; posts.setMatrixAt(p.i, hide ? HIDE : p.m); lamps.setMatrixAt(p.i, hide ? HIDE : p.lm); dirty.add(posts); dirty.add(lamps);
      }
      for (const m of dirty) m.instanceMatrix.needsUpdate = true;
    },
    setLook(L) { for (const m of cityMats) m.emissiveIntensity = L.cityLit; lampMat.color.setScalar(1).multiply(new THREE.Color(0xffd9a0)).multiplyScalar(L.lamps); headMat.color.set(0xfff3d0).multiplyScalar(0.6 + L.lamps * 0.5); tailMat.color.set(0xff3020).multiplyScalar(0.6 + L.lamps * 0.4); },
    dispose() { group.traverse(o => { o.geometry?.dispose?.(); }); for (const m of own) m.dispose(); for (const t of [asph, pave]) for (const k in t) t[k].dispose(); },
  };
}

/** A tower crane: mast, turning jib with counterweights and a cab. `jib` turns (rotation.y = -angle). */
export function buildCrane(tex, { height, reach }) {
  const g = new THREE.Group(), jib = new THREE.Group(); jib.position.y = height;
  const paint = new THREE.MeshStandardMaterial({ map: tex.yellow.map, normalMap: tex.yellow.normalMap, roughnessMap: tex.yellow.roughnessMap, metalness: 0.35, roughness: 1, color: 0xbdbdbd });
  const lat = (rx, ry) => { const t = tex.lattice.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.3, roughness: 0.6, color: 0xb4b4b4 }); };
  const conc = new THREE.MeshStandardMaterial({ map: tex.concrete.map, normalMap: tex.concrete.normalMap, roughness: 1 });
  const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  add(g, new THREE.BoxGeometry(5, 0.8, 5), conc, 0, 0.4, 0);
  const mw = 1.5; add(g, new THREE.BoxGeometry(mw, height - 0.8, mw), lat(1, Math.round((height - 0.8) / mw)), 0, 0.8 + (height - 0.8) / 2, 0);
  add(g, new THREE.CylinderGeometry(1.25, 1.25, 0.7, 20), paint, 0, height - 0.35, 0);
  // the jib along +x, the counter-jib along -x, an A-frame on top with tie bars
  const jl = reach + 2, cj = reach * 0.36;
  add(jib, new THREE.BoxGeometry(jl, 1.3, 1.2), lat(Math.round(jl / 1.3), 1), jl / 2, 0.9, 0);
  add(jib, new THREE.BoxGeometry(cj, 0.9, 1.2), lat(Math.round(cj / 1.1), 1), -cj / 2, 0.7, 0);
  for (let i = 0; i < 3; i++) add(jib, new THREE.BoxGeometry(1.1, 1.5, 1.6), conc, -cj + 0.8 + i * 1.25, 0.2, 0);
  add(jib, new THREE.BoxGeometry(1.1, 5, 1.1), lat(1, 4), 0, 3.4, 0);
  const tie = (x1, y1, x2, y2) => { const l = Math.hypot(x2 - x1, y2 - y1), m = add(jib, new THREE.CylinderGeometry(0.05, 0.05, l, 6), paint, (x1 + x2) / 2, (y1 + y2) / 2, 0); m.rotation.z = Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2; };
  tie(0, 5.8, jl * 0.62, 1.6); tie(0, 5.8, -cj * 0.85, 1.2);
  const cab = add(jib, new THREE.BoxGeometry(1.5, 1.7, 1.4), paint, 1.7, -0.75, 1.1);
  add(cab, new THREE.BoxGeometry(1.52, 0.8, 1.1), new THREE.MeshStandardMaterial({ color: 0x18242c, roughness: 0.08, metalness: 0.8 }), 0, 0.25, 0.18);
  const trolley = add(jib, new THREE.BoxGeometry(1.2, 0.5, 1.5), paint, reach, 0.15, 0);  // the trolley over the hook (it runs in and out)
  const beacon = add(jib, new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false }), 0, 6.1, 0); beacon.castShadow = false;
  g.add(jib);
  return { group: g, jib, beacon, trolley };
}

/** A charge as it sits on a part. kind: charge (a bundle of sticks), cutter (a copper strip), blast (a drum). */
export function chargeMesh(kind, tex) {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xb8301f, roughness: 0.6 }), dark = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.5, metalness: 0.4 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }));
  if (kind === 'charge') { for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.46, 10), red); s.position.set((i - 1) * 0.15, 0, 0); g.add(s); } const band = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.17), dark); g.add(band); led.position.set(0, 0.1, 0.1); }
  else if (kind === 'cutter') { const strip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.14), new THREE.MeshStandardMaterial({ color: 0xc77b3a, roughness: 0.35, metalness: 0.9 })); g.add(strip); const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.18), dark); cap.position.x = 0.3; g.add(cap); led.position.set(0.3, 0.1, 0.06); }
  else { const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.8, 16), new THREE.MeshStandardMaterial({ map: tex.hazard, roughness: 0.5, metalness: 0.3 })); g.add(drum); const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 16), dark); lid.position.y = 0.42; g.add(lid); led.position.set(0, 0.5, 0); led.scale.setScalar(1.6); }
  g.add(led); g.traverse(o => { if (o.isMesh && o !== led) o.castShadow = true; });
  return { group: g, led };
}

/** A rope drawn as a tube that sags when slack. update(a, b, length). */
export function ropeMesh(tex, { thick = 0.07, cable = false } = {}) {
  const SEG = 22, RAD = 6, pos = new Float32Array((SEG + 1) * RAD * 3), nor = new Float32Array((SEG + 1) * RAD * 3), uv = new Float32Array((SEG + 1) * RAD * 2), idx = [];
  for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) { const a = i * RAD + j, b = i * RAD + (j + 1) % RAD, c = a + RAD, d = b + RAD; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
  const mat = cable ? new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.45, metalness: 0.85 }) : new THREE.MeshStandardMaterial({ map: tex.rope.map, normalMap: tex.rope.normalMap, roughness: 0.95 });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = true;
  const P = new THREE.Vector3(), Tn = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), prev = new THREE.Vector3();
  const pts = new Float32Array((SEG + 1) * 3);
  return {
    mesh, mid: new THREE.Vector3(),
    update(a, b, length, tight = 0) {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), slack = Math.max(0, length - d), sag = Math.sqrt(3 * slack * Math.max(d, 0.5) / 8);
      for (let i = 0; i <= SEG; i++) { const t = i / SEG; pts[i * 3] = a[0] + (b[0] - a[0]) * t; pts[i * 3 + 1] = Math.max(0.04, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t)); pts[i * 3 + 2] = a[2] + (b[2] - a[2]) * t; }
      let run = 0;
      for (let i = 0; i <= SEG; i++) {
        P.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]); const n = Math.min(SEG, i + 1), p = Math.max(0, i - 1);
        Tn.set(pts[n * 3] - pts[p * 3], pts[n * 3 + 1] - pts[p * 3 + 1], pts[n * 3 + 2] - pts[p * 3 + 2]).normalize();
        U.set(0, 1, 0); if (Math.abs(Tn.y) > 0.95) U.set(1, 0, 0); W.crossVectors(Tn, U).normalize(); U.crossVectors(W, Tn);
        if (i) run += P.distanceTo(prev); prev.copy(P);
        for (let j = 0; j < RAD; j++) { const an = j / RAD * Math.PI * 2, cx = Math.cos(an), sy = Math.sin(an), o = (i * RAD + j) * 3, nx = W.x * cx + U.x * sy, ny = W.y * cx + U.y * sy, nz = W.z * cx + U.z * sy; pos[o] = P.x + nx * thick; pos[o + 1] = P.y + ny * thick; pos[o + 2] = P.z + nz * thick; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz; uv[(i * RAD + j) * 2] = j / RAD * 2; uv[(i * RAD + j) * 2 + 1] = run * 3; }
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.uv.needsUpdate = true;
      const m = Math.floor(SEG / 2) * 3; this.mid.set(pts[m], pts[m + 1], pts[m + 2]);
      if (!cable) mat.color.setRGB(1, 1 - tight * 0.45, 1 - tight * 0.6);
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/** A winch: a drum on a frame, pegged to the ground where a rope ends. */
export function winchMesh(tex) {
  const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ map: tex.yellow.map, roughness: 0.7, metalness: 0.3 }), dark = new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.5, metalness: 0.7 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.8), dark); base.position.y = 0.07; g.add(base);
  for (const z of [-0.33, 0.33]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.08), paint); p.position.set(0, 0.4, z); g.add(p); }
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.58, 14), new THREE.MeshStandardMaterial({ map: tex.rope.map, roughness: 0.9 })); drum.rotation.x = Math.PI / 2; drum.position.y = 0.42; g.add(drum);
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.3), paint); motor.position.set(-0.36, 0.3, 0.52); g.add(motor);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { group: g, drum };
}

/** The line a building has to come below: a glowing frame at that height on four thin posts. */
// (R6, owner #332: "not clear which building is the middle building or where boundaries are": a side shared with a
// neighbour — a party wall — gets its line just inside the wall instead of out in the street, so two houses' frames
// never cross; `margins` = [x-, x+, z-, z+] in metres)
export function goalFrame(bounds, line, tex, margins = [1.2, 1.2, 1.2, 1.2]) {
  const g = new THREE.Group(), x0 = bounds.min[0] - margins[0], x1 = bounds.max[0] + margins[1], z0 = bounds.min[2] - margins[2], z1 = bounds.max[2] + margins[3];
  const mat = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.9, toneMapped: false }), thin = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.28 });
  const curtain = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false });
  const bar = (x, y, z, sx, sy, sz, mm = mat) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mm); b.position.set(x, y, z); g.add(b); };
  const t = 0.09;
  bar((x0 + x1) / 2, line, z0, x1 - x0, t, t); bar((x0 + x1) / 2, line, z1, x1 - x0, t, t); bar(x0, line, (z0 + z1) / 2, t, t, z1 - z0); bar(x1, line, (z0 + z1) / 2, t, t, z1 - z0);
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) bar(x, line / 2, z, 0.05, line, 0.05, thin);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), curtain); top.position.set((x0 + x1) / 2, line, (z0 + z1) / 2); top.renderOrder = 15; g.add(top);
  return { group: g, pulse(t) { mat.opacity = 0.62 + 0.38 * Math.sin(t * 2.4) ** 2; curtain.opacity = 0.04 + 0.07 * Math.sin(t * 2.4) ** 2; }, setMet(on) { const c = on ? 0x4be08a : 0xffb020; mat.color.setHex(c); thin.color.setHex(c); curtain.color.setHex(c); }, dispose() { g.traverse(o => o.geometry?.dispose()); mat.dispose(); thin.dispose(); curtain.dispose(); } };
}
/** A building to keep (green) or to bring down (amber): a wide line on the ground round it and, for a building
 *  (`height` > 0), thin posts at its corners up to its top with a rim there, so which block is which reads from any side
 *  (R6). `margins` as goalFrame's. */
export function keepFrame(bounds, { wreck = false, margins = [0.8, 0.8, 0.8, 0.8], height = 0 } = {}) {
  const g = new THREE.Group(), x0 = bounds.min[0] - margins[0], x1 = bounds.max[0] + margins[1], z0 = bounds.min[2] - margins[2], z1 = bounds.max[2] + margins[3];
  const mat = new THREE.MeshBasicMaterial({ color: wreck ? 0xffb020 : 0x4be08a, transparent: true, opacity: 0.85, toneMapped: false });
  const thin = new THREE.MeshBasicMaterial({ color: wreck ? 0xffb020 : 0x4be08a, transparent: true, opacity: 0.45, toneMapped: false, depthWrite: false });
  const box = (x, y, z, sx, sy, sz, mm) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mm); b.position.set(x, y, z); g.add(b); };
  const w = 0.32;                                                     // (wide enough to read on a phone from across the site)
  box((x0 + x1) / 2, 0.05, z0, x1 - x0 + w, 0.06, w, mat); box((x0 + x1) / 2, 0.05, z1, x1 - x0 + w, 0.06, w, mat); box(x0, 0.05, (z0 + z1) / 2, w, 0.06, z1 - z0, mat); box(x1, 0.05, (z0 + z1) / 2, w, 0.06, z1 - z0, mat);
  if (height > 0.5) {
    const top = height + 0.15, t = 0.08;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) box(x, top / 2, z, t, top, t, thin);
    box((x0 + x1) / 2, top, z0, x1 - x0, t, t, thin); box((x0 + x1) / 2, top, z1, x1 - x0, t, t, thin); box(x0, top, (z0 + z1) / 2, t, t, z1 - z0, thin); box(x1, top, (z0 + z1) / 2, t, t, z1 - z0, thin);
  }
  const base = wreck ? 0xffb020 : 0x4be08a;
  return { group: g, pulse(tm) { const k = Math.sin(tm * 2.4) ** 2; mat.opacity = 0.55 + 0.45 * k; thin.opacity = 0.3 + 0.25 * k; }, setMet(ok) { const c = ok ? 0x4be08a : wreck ? base : 0xff5a4a; mat.color.setHex(c); thin.color.setHex(c); }, dispose() { g.traverse(o => o.geometry?.dispose()); mat.dispose(); thin.dispose(); } };
}

/** The site's edge (R6, owner #332): yellow and black tape painted on the ground just inside the kerb, and SITE EDGE
 *  painted beside it on every side. Rubble beyond it is off the site (the clean-up bonus, rules/score.js offSite).
 *  The words turn each frame (`face(camera)`) so they read the right way up from where the camera is, and fade on the
 *  sides that run toward the camera (they could not be read there). Unlit paint (toneMapped off) so it reads at night. */
export function siteEdge(half) {
  const g = new THREE.Group(), e = half - 0.7;
  const tc = document.createElement('canvas'); tc.width = 128; tc.height = 32; const tx = tc.getContext('2d');
  tx.fillStyle = '#16181b'; tx.fillRect(0, 0, 128, 32); tx.fillStyle = '#ffc21a';
  for (let i = -2; i < 8; i++) { tx.beginPath(); tx.moveTo(i * 32, 32); tx.lineTo(i * 32 + 16, 32); tx.lineTo(i * 32 + 32, 0); tx.lineTo(i * 32 + 16, 0); tx.closePath(); tx.fill(); }
  const tape = new THREE.CanvasTexture(tc); tape.wrapS = THREE.RepeatWrapping; tape.colorSpace = THREE.SRGBColorSpace; tape.anisotropy = 4;
  const len = e * 2 + 0.5, wide = 0.55; tape.repeat.set(len / (wide * 4), 1);
  const tapeMat = new THREE.MeshBasicMaterial({ map: tape, toneMapped: false, color: 0xd8d8d8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  const plane = new THREE.PlaneGeometry(len, wide).rotateX(-Math.PI / 2);
  for (const [x, z, r] of [[0, -e, 0], [0, e, 0], [-e, 0, Math.PI / 2], [e, 0, Math.PI / 2]]) { const m = new THREE.Mesh(plane, tapeMat); m.position.set(x, 0.035, z); m.rotation.y = r; m.renderOrder = 2; g.add(m); }
  const wc = document.createElement('canvas'); wc.width = 512; wc.height = 128; const wx = wc.getContext('2d');
  wx.font = '700 92px "Barlow Condensed", "Arial Narrow", sans-serif'; wx.textAlign = 'center'; wx.textBaseline = 'middle'; wx.fillStyle = '#ffd24a'; wx.fillText('SITE EDGE', 256, 68);
  const words = new THREE.CanvasTexture(wc); words.colorSpace = THREE.SRGBColorSpace; words.anisotropy = 4;
  const wordMat = [];
  const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([nx, nz]) => {
    const mat = new THREE.MeshBasicMaterial({ map: words, transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); wordMat.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25).rotateX(-Math.PI / 2), mat); m.renderOrder = 3;
    const d = e - 2.2; m.position.set(nx * d, 0.04, nz * d); g.add(m);
    return { m, mat, nx, nz };
  });
  return {
    group: g,
    face(camera) {
      for (const S of sides) {
        const dx = S.m.position.x - camera.position.x, dz = S.m.position.z - camera.position.z, l = Math.hypot(dx, dz) || 1;
        const along = S.nx === 0 ? Math.abs(dx / l) : Math.abs(dz / l);     // looking along this side's line: the words are edge-on
        S.mat.opacity = Math.max(0, Math.min(0.9, (1 - along) * 1.6 - 0.2));
        // (letters' tops point away from the camera, the words run along the side)
        if (S.nx === 0) S.m.rotation.y = dz > 0 ? Math.PI : 0; else S.m.rotation.y = dx > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
    },
    dispose() { plane.dispose(); tape.dispose(); tapeMat.dispose(); words.dispose(); for (const m of wordMat) m.dispose(); for (const S of sides) S.m.geometry.dispose(); },
  };
}
