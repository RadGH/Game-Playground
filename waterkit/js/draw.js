// Water Kit — DRAWING a water world (bodies.js) with three.js: one merged mesh per style, splashes, floating things.
//
//   const view = createWaterView(world, { quality: 'medium', resolution: 1, style: 'realistic', reflections: 'sky', chunk: 0 })
//       chunk = metres: a river is cut into separate meshes this long (a game culls them by tile); the cut rows are the
//       SAME points on both sides, so there is never a gap or a step between chunks
//   scene.add(view.group)
//   await view.warm(renderer, camera, { scene, into: ['screen'] })   build the shaders BEFORE the water is first seen
//   every frame: view.update(dt, { rain: 0..1, wind: 0..1, sky: THREE.Color | '#hex', t })   (t: seconds, else its own clock)
//   view.splash(x, z, strength)        droplets + a ring on the water (strength 0.3 a pebble … 2 a jumping hero)
//   view.float(object3D, { size, drift }) → handle { remove() }   it bobs on the waves and drifts with a river
//   view.setFlow(on)                   still water everywhere (a review toggle; the queries follow it)
//   view.setQuality('low' | 'medium' | 'high')   a settings change: the water's materials are made again (one build each)
//   view.setLook('realistic' | 'cartoon' | 'pixel' | 'clear', which?)   live, numbers only; which = a kind or a body id
//   view.setReflections('off' | 'sky' | 'mirror', which?)   mirror = desktop High only (elsewhere it shows the sky)
//   view.setWaves('style' | 'calm' | 'ripples' | 'rolling', which?)   the swell (the queries follow it)
//   view.renderMirror(renderer, scene, camera)   once a frame before drawing, while some surface shows the mirror
//   view.meshes                                  [{ mesh, key, kinds, ids }] (a game may move them into its own tiles)
//   view.stats() → { meshes, materials, vertices, triangles, bodies, splashes, floaters }
//   view.dispose()
// The water's height under every vertex comes from the same bodies the game asks (waterAt / inWater), and the waves
// in the shader are bodies.js waveHG — so a floating barrel sits on the water it is drawn on (lessons rule 22).
import * as THREE from 'three';
import { waterMaterial, WK, rippleNormals, LOOKS, REFLECTIONS } from './shader.js';
import { waveHG, waveDamp, polyDistance } from './bodies.js';
import { warmShaders } from '../../shared/shader-warm.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- per-body meshes (plain arrays; merged per style)
function newPart() { return { pos: [], water: [], foam: [], uv: [], idx: [] }; }
function foamAt(b, x, z, speed) {
  let f = 0;
  for (const o of b.obstacles || []) { const d = Math.hypot(x - o.x, z - o.z); f = Math.max(f, smooth(o.r + 0.9, o.r * 0.8, d) * clamp(0.25 + speed / 1.6, 0, 0.85)); }
  for (const o of b.fords || []) { const d = Math.hypot(x - o.x, z - o.z); f = Math.max(f, smooth(o.r, o.r * 0.4, d) * 0.45); }
  return f;
}
/** A regular grid over the body's box, keeping the cells that lie in it (lakes, ponds, puddles, seas). */
function gridPart(b, groundAt, step, part) {
  const [x0, z0, x1, z1] = b.bbox, nx = Math.max(1, Math.ceil((x1 - x0) / step)), nz = Math.max(1, Math.ceil((z1 - z0) / step));
  const sx = (x1 - x0) / nx, sz = (z1 - z0) / nz, id = new Int32Array((nx + 1) * (nz + 1)).fill(-1), info = new Array((nx + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * sx, z = z0 + k * sz, p = b.at(x, z);
    info[k * (nx + 1) + i] = p ? { x, z, p, dep: p.rest - groundAt(x, z) } : null;
  }
  const vert = j => {
    if (id[j] >= 0) return id[j];
    const { x, z, p, dep } = info[j], n = part.pos.length / 3;
    part.pos.push(x, p.rest, z); part.uv.push(x / 4, z / 4);
    part.water.push(dep, p.shore ?? dep * 6, p.fx, p.fz);
    part.foam.push(foamAt(b, x, z, p.speed));
    id[j] = n; return n;
  };
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const a = k * (nx + 1) + i, c = [a, a + 1, a + nx + 1, a + nx + 2];
    if (c.some(j => !info[j])) continue;
    if (Math.max(...c.map(j => info[j].dep)) < -0.25) continue;      // dry land inside the box
    const [v0, v1, v2, v3] = c.map(vert);
    part.idx.push(v0, v2, v1, v1, v2, v3);
  }
}
/**
 * ONE continuous ribbon down the whole river: rows every `step` metres along its (rounded) path, columns from bank to
 * bank and a little under each bank. Rows on each side of a bend are spread from the bend's own direction, so the
 * ribbon never folds or tears; uv = (across 0..1, metres along) and the flow run along it. With `chunk` the ribbon is
 * cut into pieces that share their cut row (identical points): no gap, no step, no square at a tile border.
 */
function riverParts(b, groundAt, step, chunk) {
  const rows = [];
  // a row at least every `step` metres, and more where the water falls fast (a cascade): at most 12 cm a row, 24 rows a segment
  for (const s of b.segs) {
    const y0 = b.at(s.x0, s.z0)?.rest ?? 0, y1 = b.at(s.x0 + s.dx * s.l, s.z0 + s.dz * s.l)?.rest ?? y0;
    const n = Math.max(1, Math.ceil(s.l / step), Math.min(24, Math.ceil(Math.abs(y1 - y0) / 0.12)));
    for (let k = 0; k < n; k++) rows.push({ x: s.x0 + s.dx * s.l * k / n, z: s.z0 + s.dz * s.l * k / n, s: s.at + s.l * k / n });
  }
  const last = b.segs.at(-1); rows.push({ x: last.x0 + last.dx * last.l, z: last.z0 + last.dz * last.l, s: b.length });
  const across = [-1 - b.margin, -1, -0.88, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.88, 1, 1 + b.margin];
  const R = rows.length, C = across.length;
  // one row of points each (computed ONCE, so chunks that share a row share its numbers exactly)
  const V = rows.map((r, i) => {
    const A = rows[Math.max(0, i - 1)], B = rows[Math.min(R - 1, i + 1)], dl = Math.hypot(B.x - A.x, B.z - A.z) || 1;
    const nx = -(B.z - A.z) / dl, nz = (B.x - A.x) / dl, N = b.near(r.x, r.z), half = N.half, mid = b.at(r.x, r.z);
    return across.map((f, c) => {
      const off = Math.abs(f) > 1 ? Math.sign(f) * (half + b.margin) : f * half;
      const x = r.x + nx * off, z = r.z + nz * off, p = b.at(x, z) || { rest: mid.rest, shore: -b.margin, fx: mid.fx * 0.2, fz: mid.fz * 0.2, speed: 0 };
      return { x, y: p.rest, z, water: [p.rest - groundAt(x, z), half - Math.abs(off), p.fx, p.fz], foam: foamAt(b, x, z, p.speed), uv: [c / (C - 1), r.s] };
    });
  });
  // S7 falls: rows where the river pours over a drop (surface steeper than 0.5 m a metre) and a churning pool of foam
  // at the foot for ~7 m downstream (the falling sheet itself is drawn by the shader from the surface's steepness)
  const mid = (C - 1) >> 1, fallAt = [];
  for (let i = 0; i < R; i++) {
    const A = V[Math.max(0, i - 1)][mid], B = V[Math.min(R - 1, i + 1)][mid], l = Math.hypot(B.x - A.x, B.z - A.z) || 1;
    if ((A.y - B.y) / l > 0.5) fallAt.push(rows[i].s);
  }
  if (fallAt.length) for (let i = 0; i < R; i++) {
    let foot = 0;
    for (const s0 of fallAt) { const ds = rows[i].s - s0; if (ds >= 0 && ds < 7) foot = Math.max(foot, 1 - ds / 7); }
    if (foot > 0) V[i].forEach((v, c) => { if (Math.abs(across[c]) <= 1) v.foam = Math.max(v.foam, 0.95 * Math.sqrt(foot) * (1 - 0.6 * Math.abs(across[c]) ** 4)); });
  }
  const cuts = [0];
  if (chunk > 0) { let next = chunk; for (let i = 1; i < R - 1; i++) if (rows[i].s >= next) { cuts.push(i); next = rows[i].s + chunk; } }
  cuts.push(R - 1);
  const parts = [];
  for (let k = 0; k < cuts.length - 1; k++) {
    const part = newPart(), r0 = cuts[k], r1 = cuts[k + 1];
    for (let r = r0; r <= r1; r++) for (const v of V[r]) { part.pos.push(v.x, v.y, v.z); part.water.push(...v.water); part.foam.push(v.foam); part.uv.push(...v.uv); }
    for (let r = 0; r < r1 - r0; r++) for (let c = 0; c < C - 1; c++) { const a0 = r * C + c, b0 = a0 + 1, d0 = a0 + C, e0 = d0 + 1; part.idx.push(a0, b0, d0, b0, e0, d0); }
    // faces up whichever way the path runs
    const P = j => part.pos.slice(j * 3, j * 3 + 3), [pa, pb, pc] = [P(part.idx[0]), P(part.idx[1]), P(part.idx[2])];
    if ((pb[2] - pa[2]) * (pc[0] - pa[0]) - (pb[0] - pa[0]) * (pc[2] - pa[2]) < 0) for (let i = 0; i < part.idx.length; i += 3) { const t = part.idx[i + 1]; part.idx[i + 1] = part.idx[i + 2]; part.idx[i + 2] = t; }
    part.split = cuts.length > 2;
    parts.push(part);
  }
  return parts;
}
function merge(parts) {
  const g = new THREE.BufferGeometry(), pos = [], water = [], foam = [], uv = [], idx = [];
  for (const p of parts) { const o = pos.length / 3; for (let i = 0; i < p.pos.length; i++) pos.push(p.pos[i]); for (let i = 0; i < p.water.length; i++) water.push(p.water[i]); for (let i = 0; i < p.foam.length; i++) foam.push(p.foam[i]); for (let i = 0; i < p.uv.length; i++) uv.push(p.uv[i]); for (const i of p.idx) idx.push(i + o); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aWater', new THREE.Float32BufferAttribute(water, 4));
  g.setAttribute('aFoam', new THREE.Float32BufferAttribute(foam, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  // waves lift the surface: grow the bounds so the mesh is not culled while a crest is in view
  return g;
}

// ---------------------------------------------------------------- splashes: pooled droplets
const SPLASH_MAX = 240;
function createSplashes() {
  const pos = new Float32Array(SPLASH_MAX * 3).fill(0), alpha = new Float32Array(SPLASH_MAX), vel = new Float32Array(SPLASH_MAX * 3), life = new Float32Array(SPLASH_MAX), floor = new Float32Array(SPLASH_MAX);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(alpha, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const m = new THREE.ShaderMaterial({
    uniforms: { uSize: { value: 0.11 }, uScale: { value: 400 } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'attribute float aA; varying float vA; uniform float uSize; uniform float uScale; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aA > 0.0 ? uSize * uScale / -mv.z : 0.0; }',
    fragmentShader: 'varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d); if (r > 0.25) discard; gl_FragColor = vec4(vec3(0.9, 0.95, 0.97), vA * (1.0 - r * 3.0)); }',
  });
  m.name = 'waterkit splash';
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'water splashes'; pts.renderOrder = 3;
  let next = 0, live = 0;
  return {
    pts,
    emit(x, y, z, strength, rnd) {
      const n = Math.round(8 + 22 * clamp(strength, 0, 2.5));
      for (let k = 0; k < n; k++) {
        const i = next; next = (next + 1) % SPLASH_MAX;
        const a = rnd() * Math.PI * 2, s = (0.4 + rnd() * 1.4) * (0.6 + strength * 0.4), up = (1.6 + rnd() * 2.6) * Math.sqrt(0.4 + strength * 0.6);
        pos.set([x + Math.cos(a) * 0.1, y + 0.02, z + Math.sin(a) * 0.1], i * 3); vel.set([Math.cos(a) * s, up, Math.sin(a) * s], i * 3);
        life[i] = 1; floor[i] = y; alpha[i] = 0.9;
      }
    },
    update(dt) {
      live = 0;
      for (let i = 0; i < SPLASH_MAX; i++) {
        if (life[i] <= 0) { alpha[i] = 0; continue; }
        live++;
        vel[i * 3 + 1] -= 9.8 * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        life[i] -= dt * 0.9;
        if (pos[i * 3 + 1] < floor[i] - 0.05 && vel[i * 3 + 1] < 0) life[i] = 0;
        alpha[i] = Math.max(0, life[i]) * 0.9;
      }
      g.getAttribute('position').needsUpdate = true; g.getAttribute('aA').needsUpdate = true;
    },
    setScale(px) { m.uniforms.uScale.value = px; },
    get live() { return live; },
    dispose() { g.dispose(); m.dispose(); },
  };
}

/** The water of a world (bodies.js createWaterWorld) drawn. See the header. */
export function createWaterView(world, { quality = 'medium', resolution = 1, seed = 7, style = 'realistic', reflections = 'sky', chunk = 0 } = {}) {
  const group = new THREE.Group(); group.name = 'water';
  let Q = quality, meshes = [], mats = new Map();
  const groundAt = world.groundAt;
  const steps = { lake: 1.6, pond: 0.8, puddle: 0.22, sea: 3, river: 1.3 };
  let s = seed >>> 0 || 1; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  // what each surface wears: a look and a reflection mode (a kind or a body id may differ from the rest)
  const mode = { style: { '*': style }, reflections: { '*': reflections } };
  const pickFor = (table, kinds, ids) => { for (const id of ids) if (table[id]) return table[id]; for (const k of kinds) if (table[k]) return table[k]; return table['*']; };
  const reflFor = r => (r === 'mirror' && Q !== 'high' ? 'sky' : r);

  function applyModes() {
    for (const M of meshes) {
      const m = M.mesh.material, bs = world.bodies.filter(b => M.ids.has(b.id));
      m.userData.setMode({ style: pickFor(mode.style, M.kinds, M.ids), reflections: reflFor(pickFor(mode.reflections, M.kinds, M.ids)), ripple: Math.min(...bs.map(b => b.ripple ?? 1)) });
      const amp = Math.max(0, ...bs.map(b => b.wave?.waves ?? b.style.waves)), wl = bs[0]?.wave?.wavelength ?? bs[0]?.style.wavelength;
      m.userData.U.uWkC.value.z = amp; if (wl) m.userData.U.uWkC.value.w = wl;
      const g = M.mesh.geometry; if (amp > 0 && !g.userData.grown) { g.boundingSphere.radius += 1.2; g.userData.grown = true; }
    }
  }
  function build() {
    for (const M of meshes) { M.mesh.removeFromParent(); M.mesh.geometry.dispose(); }
    meshes = [];
    const byKey = new Map();
    const add = (key, b, part) => { if (!byKey.has(key)) byKey.set(key, { look: b.style, dir: b.dir, parts: [], solo: [] }); const e = byKey.get(key); (part.split ? e.solo : e.parts).push({ part, b }); };
    for (const b of world.bodies) {
      const key = b.style.id + '|' + b.dir.toFixed(3);
      const st = steps[b.kind] / Math.max(0.25, resolution);
      if (b.kind === 'river') for (const part of riverParts(b, groundAt, st, chunk)) add(key, b, part);
      else { const part = newPart(); gridPart(b, groundAt, st, part); if (part.idx.length) add(key, b, part); }
    }
    for (const [key, v] of byKey) {
      if (!mats.has(key)) mats.set(key, waterMaterial(v.look, { quality: Q, dir: v.dir }));
      const groups = [...(v.parts.length ? [v.parts] : []), ...v.solo.map(x => [x])];
      for (const list of groups) {
        const geo = merge(list.map(x => x.part)), mesh = new THREE.Mesh(geo, mats.get(key));
        mesh.name = 'water ' + v.look.id; mesh.renderOrder = 2; mesh.receiveShadow = Q !== 'low';
        group.add(mesh); meshes.push({ mesh, key, kinds: new Set(list.map(x => x.b.kind)), ids: new Set(list.map(x => x.b.id)) });
      }
    }
    applyModes();
  }
  build();

  // the mirror (desktop High): the scene drawn upside down at one water level — the body nearest the camera
  let rt = null;
  const mirrorCam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4(), up = new THREE.Vector3(0, 1, 0);
  const P0 = new THREE.Vector3(), eye = new THREE.Vector3(), target = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4(), size = new THREE.Vector2();
  function mirrorLevel(camera) {
    // the water really nearest the camera (a long river's box holds half the map, so boxes are not enough)
    let best = null, bd = Infinity;
    const cx = camera.position.x, cz = camera.position.z;
    for (const b of world.bodies) {
      if (b.kind === 'puddle') continue;
      let d, y;
      if (b.kind === 'river') { const N = b.near(cx, cz); d = Math.max(0, N.d - N.half); y = b.at(...nearestOnRiver(b, cx, cz))?.rest; }
      else if (b.poly) { d = Math.max(0, -polyDistance(b.poly, cx, cz)); y = b.level; }
      else { const [a0, b0, a1, b1] = b.bbox; d = Math.hypot(cx - clamp(cx, a0, a1), cz - clamp(cz, b0, b1)); y = b.level; }
      if (d < bd && Number.isFinite(y)) { bd = d; best = y; }
    }
    return best;
  }
  const nearestOnRiver = (b, x, z) => { const N = b.near(x, z); return [N.g.x0 + N.g.dx * N.g.l * N.t, N.g.z0 + N.g.dz * N.g.l * N.t]; };

  const splashes = createSplashes(); group.add(splashes.pts);
  let ring = 0, clock = 0;
  const floaters = new Set(), _c = new THREE.Color();

  const view = {
    group, world,
    get quality() { return Q; },
    rebuild: build,
    get meshes() { return meshes; },
    setLook(look, which = null) { if (!LOOKS.includes(look)) throw new Error(`waterkit: no look "${look}" (${LOOKS.join(', ')})`); if (!which) mode.style = { '*': look }; else mode.style[which] = look; applyModes(); },
    setReflections(r, which = null) { if (!REFLECTIONS.includes(r)) throw new Error(`waterkit: no reflections "${r}" (${REFLECTIONS.join(', ')})`); if (!which) mode.reflections = { '*': r }; else mode.reflections[which] = r; applyModes(); },
    setWaves(m, which = null) { world.setWaves(m, which); applyModes(); },
    lookOf(which) { const M = meshes.find(x => x.ids.has(which) || x.kinds.has(which)) || meshes[0]; return M ? { style: pickFor(mode.style, M.kinds, M.ids), reflections: reflFor(pickFor(mode.reflections, M.kinds, M.ids)) } : null; },
    /** Draw the mirror picture (only while some surface shows it, on High). Call after moving the camera, before drawing. */
    renderMirror(renderer, scene, camera, { scale = 0.5, far = 300 } = {}) {
      if (Q !== 'high' || !meshes.some(M => M.mesh.material.userData.U.uWkMode.value.y > 1.5)) { WK.uWkMirrorY.value = -1e5; return false; }
      const y = mirrorLevel(camera);
      if (y == null || camera.position.y < y) { WK.uWkMirrorY.value = -1e5; return false; }
      renderer.getDrawingBufferSize(size);
      const w = Math.max(64, Math.round(size.x * scale)), h = Math.max(64, Math.round(size.y * scale));
      if (!rt) rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
      else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      camera.updateMatrixWorld();
      P0.set(camera.position.x, y, camera.position.z);
      eye.copy(P0).sub(camera.position).reflect(up).negate().add(P0);
      rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(camera.position);
      target.copy(P0).sub(look).reflect(up).negate().add(P0);
      mirrorCam.position.copy(eye); mirrorCam.up.set(0, 1, 0).applyMatrix4(rot).reflect(up); mirrorCam.lookAt(target);
      mirrorCam.near = camera.near; mirrorCam.far = Math.min(camera.far, far); mirrorCam.fov = camera.fov; mirrorCam.aspect = camera.aspect;
      mirrorCam.updateMatrixWorld(); mirrorCam.updateProjectionMatrix();
      WK.uWkMirrorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
      // clip everything under the water line (an oblique near plane, as three.js's Reflector and the Tree Kit's puddles do)
      plane.setFromNormalAndCoplanarPoint(up, P0).applyMatrix4(mirrorCam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const pe = mirrorCam.projectionMatrix.elements;
      qv.x = (Math.sign(clip.x) + pe[8]) / pe[0]; qv.y = (Math.sign(clip.y) + pe[9]) / pe[5]; qv.z = -1; qv.w = (1 + pe[10]) / pe[14];
      clip.multiplyScalar(2 / clip.dot(qv));
      pe[2] = clip.x; pe[6] = clip.y; pe[10] = clip.z + 1 - 0.003; pe[14] = clip.w;
      const prevRT = renderer.getRenderTarget(), prevShadow = renderer.shadowMap.autoUpdate, vis = group.visible;
      group.visible = false; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, mirrorCam);
      renderer.setRenderTarget(prevRT); renderer.shadowMap.autoUpdate = prevShadow; group.visible = vis;
      WK.tWkMirror.value = rt.texture; WK.uWkMirrorY.value = y;
      return true;
    },
    async warm(renderer, camera, opts = {}) { return warmShaders(renderer, group, { camera, scene: opts.scene || null, into: opts.into || ['screen'], shadows: opts.shadows ?? true }); },
    update(dt, { rain = null, wind = null, sky = null, t = null, pixelScale = null } = {}) {
      clock = t ?? clock + dt;
      WK.uWkTime.value = clock;
      if (rain != null) WK.uWkRain.value = clamp(rain, 0, 1);
      if (wind != null) WK.uWkWind.value = clamp(wind, 0, 1.5);
      if (sky != null) WK.uWkSky.value.copy(sky.isColor ? sky : _c.set(sky));
      if (pixelScale) splashes.setScale(pixelScale);
      WK.uWkSplashLive.value = WK.uWkSplash.value.reduce((n, v) => n + (v.w > 0 && clock - v.z < 2.4 && clock >= v.z ? 1 : 0), 0);
      splashes.update(dt);
      for (const f of floaters) f.tick(dt, clock);
    },
    splash(x, z, strength = 1) {
      const w = world.waterAt(x, z, clock);
      const y = w ? w.surface : groundAt(x, z);
      splashes.emit(x, y, z, strength, rnd);
      if (w) { WK.uWkSplash.value[ring].set(x, z, clock, strength); ring = (ring + 1) % WK.uWkSplash.value.length; }
      return !!w;
    },
    float(obj, { size = 0.6, drift = true, bob = 1, sink = 0.3 } = {}) {
      const ph = rnd() * 6.28, yaw = obj.rotation.y, spin = (rnd() - 0.5) * 0.3;
      const f = {
        obj,
        tick(dt, t) {
          const p = obj.position, w = world.waterAt(p.x, p.z, t);
          if (!w) return;
          if (drift && w.speed > 0.01) {
            const nx = p.x + w.flow[0] * dt * 0.85, nz = p.z + w.flow[1] * dt * 0.85, w2 = world.waterAt(nx, nz, t);
            if (w2 && w2.depth > size * 0.4) { p.x = nx; p.z = nz; obj.rotation.y += spin * dt * w.speed; }
          }
          const [, gx, gz] = waveHG(p.x, p.z, t, w.body.wave, w.body.dir), d = waveDamp(w.rest - groundAt(p.x, p.z));
          p.y = w.surface - size * sink + Math.sin(t * 1.8 + ph) * 0.025 * bob;
          obj.rotation.x = clamp(gz * d, -0.4, 0.4) + Math.sin(t * 1.3 + ph) * 0.04 * bob;
          obj.rotation.z = clamp(-gx * d, -0.4, 0.4) + Math.cos(t * 1.1 + ph) * 0.04 * bob;
          if (!drift) obj.rotation.y = yaw + Math.sin(t * 0.3 + ph) * 0.15;
        },
      };
      floaters.add(f);
      return { remove() { floaters.delete(f); } };
    },
    setFlow(on) { WK.uWkFlowOn.value = on ? 1 : 0; for (const b of world.bodies) b.flowOn = on ? 1 : 0; },
    setQuality(q) {
      if (q === Q) return;
      Q = q; for (const m of mats.values()) m.dispose(); mats = new Map(); build();
      if (q !== 'high') WK.uWkMirrorY.value = -1e5;
    },
    stats() {
      let v = 0, tr = 0; for (const { mesh: m } of meshes) { v += m.geometry.getAttribute('position').count; tr += m.geometry.index.count / 3; }
      return { meshes: meshes.length, materials: mats.size, vertices: v, triangles: tr, bodies: world.bodies.length, splashes: splashes.live, floaters: floaters.size, quality: Q };
    },
    dispose() {
      group.removeFromParent();
      for (const { mesh: m } of meshes) m.geometry.dispose();
      for (const m of mats.values()) m.dispose();
      rt?.dispose();
      splashes.dispose(); floaters.clear();
    },
  };
  return view;
}
export { rippleNormals };
