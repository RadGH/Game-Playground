// Planet Kit — draws one body's ground (the planet or the moon): picks patches with lod.js, builds them in workers,
// keeps them on the GPU, and places each one relative to the camera every frame (the camera never leaves 0,0,0 —
// "floating origin": every number on the GPU is small, so the ground is steady at 2 m and at 2,000 km).
import * as THREE from 'three';
import { waterStyle, linearRGB } from '../../waterkit/js/styles.js';

/** (M7) the Water Kit's three sea styles for the far sea (js/shaders.js uSea*): northern, temperate, lagoon. */
function seaUniforms() {
  const S = ['northern_sea', 'temperate_sea', 'tropical_lagoon'].map(id => waterStyle(id));
  return { uSeaShallow: { value: S.map(s => new THREE.Vector3(...linearRGB(s.shallow))) }, uSeaDeep: { value: S.map(s => new THREE.Vector3(...linearRGB(s.deep))) }, uSeaFoam: { value: new THREE.Vector3(...S.map(s => s.shoreFoam)) }, uSeaClarity: { value: new THREE.Vector3(...S.map(s => s.clarity || 4)) } };
}
import { createLod, morphRange } from './lod.js';
import { patchIndices } from './chunk.js';
import { cubeToFace, sphereToCube } from './sphere.js';
import { TERRAIN_VS, TERRAIN_FS } from './shaders.js';

const DETAIL_PERIOD = 256;          // metres: the near-ground detail picture repeats this often (wraps seamlessly)

/** A tiling noise picture for near-ground detail (two layers in r and g). Generated, so nothing to download. */
export function detailTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const lattice = (n, seed) => { const a = new Float32Array(n * n); let s = seed; for (let i = 0; i < a.length; i++) { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; a[i] = s / 4294967296; } return a; };
  const layer = (cells, seed) => {
    const L = lattice(cells, seed), out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * cells, fy = y / size * cells, ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const g = (i, j) => L[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
      out[y * size + x] = (g(ix, iy) * (1 - sx) + g(ix + 1, iy) * sx) * (1 - sy) + (g(ix, iy + 1) * (1 - sx) + g(ix + 1, iy + 1) * sx) * sy;
    }
    return out;
  };
  const a = [layer(8, 1), layer(16, 2), layer(32, 3), layer(64, 4)], b = [layer(4, 7), layer(8, 8), layer(16, 9)];
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.round((a[0][i] * 0.4 + a[1][i] * 0.3 + a[2][i] * 0.2 + a[3][i] * 0.1) * 255);
    data[i * 4 + 1] = Math.round((b[0][i] * 0.5 + b[1][i] * 0.3 + b[2][i] * 0.2) * 255);
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function terrainMaterial({ atmo, tier, body, detail }) {
  const planet = body.kind === 'planet';
  return new THREE.ShaderMaterial({
    vertexShader: TERRAIN_VS, fragmentShader: TERRAIN_FS,
    defines: { ATMO_STEPS: tier.airSteps, ATMO_STEP_LEN: '4000.0' },
    vertexColors: true,
    uniforms: {
      ...atmo,
      uMorph: { value: new THREE.Vector2(1e9, 2e9) }, uCoarse: { value: 0 }, uFine: { value: 0 }, uAge: { value: 1 },
      uBodyC: { value: new THREE.Vector3() }, uAtmo: { value: planet ? 1 : 0 }, uWater: { value: planet ? 1 : 0 },
      uTexO: { value: new THREE.Vector3() }, uTexO2: { value: new THREE.Vector3() }, uSunLight: { value: 4.4 }, uAmbL: { value: 0.3 }, uHaze: { value: 0.7 }, uSat: { value: 1.1 }, uAlb: { value: 0.84 }, uNightL: { value: 2.2 }, uHazeFar: { value: 0.42 }, uCamAlt: { value: 0 },
      uDetail: { value: detail }, uDetailPeriod: { value: DETAIL_PERIOD }, uCanopyFrom: { value: new THREE.Vector2(450, 1050) }, ...seaUniforms(),
    },
  });
}

function freeArray() { this.array = null; }

const LAST = { mat: null, frame: -1 };          // the last terrain draw (all bodies)

export function createTerrain({ body, gen, tier, pool, material, scene, name, finest = null }) {
  let drawnKeys = new Set();          // the keys drawn now (levelAt)
  const R = gen.R;
  const relief = body.relief;
  const planet = body.kind === 'planet';
  const lod = createLod(R, {
    K: tier.K, maxLevel: finest ?? tier.maxLevel,
    occluder: planet ? R : R - relief.deep,
    hMin: planet ? 0 : -relief.deep * 1.6, hMax: relief.peak * 1.3,
  });
  const index = new THREE.BufferAttribute(patchIndices(tier.N), 1);
  const group = new THREE.Group(); group.name = name;
  scene.add(group);
  const ready = new Map();            // key → { mesh, patch, used, born, shown }
  const pending = new Set();
  let frame = 0, lastWant = [], failures = 0;
  const last = { res: null, cam: null, frame: 0, built: -1 };
  const stat = { drawn: 0, built: 0, buildMs: 0, ready: 0, pending: 0, want: 0, urgent: 0, maxLevel: 0 };

  function makeMesh(p) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
    g.setAttribute('morph', new THREE.BufferAttribute(p.morph, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3, true));
    g.setAttribute('normalC', new THREE.BufferAttribute(p.normalC, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(p.color, 4, true));        // rgb + forest canopy
    g.setAttribute('colorC', new THREE.BufferAttribute(p.colorC, 4, true));
    g.setAttribute('hh', new THREE.BufferAttribute(p.hh, 2));
    g.setAttribute('edge', new THREE.BufferAttribute(p.edge, 1));
    g.setIndex(index);
    for (const a of Object.values(g.attributes)) a.onUpload(freeArray);   // the GPU has it: let the JS copy go
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), p.radius + 1);
    const m = new THREE.Mesh(g, material);
    m.matrixAutoUpdate = true;
    m.visible = false;
    m.userData = { morph: [0, 0], coarse: 0, fine: 0, age: 1, texO: [0, 0, 0], texO2: [0, 0, 0] };
    m.onBeforeRender = (r, s, c, geo, mat) => {
      const u = mat.uniforms, d = m.userData;
      // only this patch's own uniforms go up again for the 2nd… patch of a frame (the shared ones — air, sun, light — are
      // already on the GPU from the first): ~40 uniforms × hundreds of patches was a large part of the frame's CPU time
      // (only when the last terrain draw was this same material in this same frame: the planet and the moon may share a program)
      const fr = r.info.render.frame;
      if (LAST.mat === mat && LAST.frame === fr) for (const k of shared(u)) u[k].needsUpdate = false;
      LAST.mat = mat; LAST.frame = fr;
      u.uMorph.value.set(d.morph[0], d.morph[1]); u.uCoarse.value = d.coarse; u.uFine.value = d.fine; u.uAge.value = d.age;
      u.uTexO.value.set(d.texO[0], d.texO[1], d.texO[2]);
      u.uTexO2.value.set(d.texO2[0], d.texO2[1], d.texO2[2]);
      mat.uniformsNeedUpdate = true;
    };
    m.onAfterRender = (r, s, c, geo, mat) => { for (const k of shared(mat.uniforms)) mat.uniforms[k].needsUpdate = true; };
    return m;
  }

  function launch(w) {
    const job = pool.request({ body: planet ? 'planet' : 'moon', node: { f: w.f, level: w.level, i: w.i, j: w.j }, N: tier.N });
    if (!job) return false;
    pending.add(w.key);
    job.then(p => {
      pending.delete(w.key);
      const mesh = makeMesh(p);
      group.add(mesh);
      ready.set(w.key, { mesh, patch: { center: p.center, level: p.level }, used: frame, born: 0, shown: -10 });
      lod.setRange(w.key, p.minH, p.maxH);
      stat.built++; stat.buildMs += p.ms;
    }, err => { pending.delete(w.key); if (failures++ < 5) console.error('planetkit patch', err); });
    return true;
  }

  const mod = (a, p) => ((a % p) + p) % p;
  // uniforms that are the same for every patch (samplers always go up: another draw may have used the units in between)
  const PER_PATCH = new Set(['uMorph', 'uCoarse', 'uFine', 'uAge', 'uTexO', 'uTexO2']);
  let sharedList = null;
  const shared = u => sharedList || (sharedList = Object.keys(u).filter(k => !PER_PATCH.has(k) && !(u[k].value && u[k].value.isTexture)));
  /**
   * cam: camera position relative to THIS body's centre (double). bodyRel: the body's centre relative to the camera.
   * now: seconds. stream: false = draw what is built, ask for nothing (measurements).
   */
  function update(cam, bodyRel, now, { stream = true, nearFirst = false } = {}) {
    frame++;
    // the body's centre relative to the camera: the ground shader's "up" (slopes, sea, sky light) is measured from it
    material.uniforms.uBodyC.value.set(bodyRel[0], bodyRel[1], bodyRel[2]);
    // choose again only when it can matter: the camera moved a bit (half a percent of its height), a patch arrived, or every
    // 90th frame. In between the morph runs on the GPU per vertex, so nothing is late on screen.
    // (M6) 1 m on foot (was 0.3 m: a fresh choice every 4th frame at a run; the finest patches split 23 m out)
    const h = 1 + Math.max(0, Math.hypot(cam[0], cam[1], cam[2]) - R) * 0.005;
    const moved = !last.cam ? Infinity : Math.hypot(cam[0] - last.cam[0], cam[1] - last.cam[1], cam[2] - last.cam[2]);
    const fresh = !last.res || moved > h || frame - last.frame >= 90 || last.built !== stat.built || !stream;
    if (fresh) { last.res = lod.select(cam, { ready: key => ready.has(key) }); last.cam = cam.slice(); last.frame = frame; last.built = stat.built; }
    const res = last.res;
    if (fresh) { drawnKeys = new Set(); for (const n of res.draw) drawnKeys.add(n.key); }
    lastWant = res.want;
    // urgent patches always; patches built ahead of need only while there is room (else they are evicted and built
    // again forever)
    const room = ready.size + pending.size < tier.patches * 0.85;
    // nearFirst (the first view): the urgent patches nearest the camera before the rest, so the ground round the camera is
    // finished first and the far ground fills in after the cover lifts (each patch grows in from its parent: no pops)
    const order = nearFirst ? res.want.filter(w => w.pri < 100).sort((a, b) => a.dist - b.dist) : res.want;
    if (stream) for (const w of order) { if (pending.has(w.key)) continue; if (!pool.free()) break; if (w.pri >= 100 && !room) break; launch(w); }
    for (const e of ready.values()) e.mesh.visible = false;
    let maxL = 0;
    for (const n of res.draw) {
      const e = ready.get(n.key); if (!e) continue;
      const m = e.mesh, p = e.patch;
      if (e.shown !== frame - 1) e.born = now;
      e.shown = frame; e.used = frame;
      m.visible = true;
      m.position.set(bodyRel[0] + p.center[0], bodyRel[1] + p.center[1], bodyRel[2] + p.center[2]);
      const [a, b] = morphRange(R, tier.K, n.level);
      const d = m.userData;
      d.morph[0] = a; d.morph[1] = b;
      d.coarse = n.coarse; d.fine = n.fine;
      d.age = Math.min(1, (now - e.born) / 0.45);
      d.texO[0] = mod(p.center[0], 256); d.texO[1] = mod(p.center[1], 256); d.texO[2] = mod(p.center[2], 256);
      d.texO2[0] = mod(p.center[0], 4096); d.texO2[1] = mod(p.center[1], 4096); d.texO2[2] = mod(p.center[2], 4096);
      maxL = Math.max(maxL, n.level);
    }
    // keep the ancestors of everything drawn (merging back needs them), drop the oldest of the rest
    if (fresh) for (const k of res.keep) { const e = ready.get(k); if (e) e.used = frame; }
    if (fresh) for (const n of res.draw) {
      let { f, level, i, j } = n;
      while (level > 0) { level--; i >>= 1; j >>= 1; const e = ready.get(`${f}/${level}/${i}/${j}`); if (e) e.used = frame; }
    }
    if (fresh && ready.size > tier.patches) {
      const old = [...ready.entries()].filter(([k, e]) => e.used < frame - 30 && !k.includes('/0/0/0')).sort((x, y) => x[1].used - y[1].used);
      for (const [k, e] of old.slice(0, ready.size - tier.patches)) {
        group.remove(e.mesh); e.mesh.geometry.dispose(); ready.delete(k); lod.forget(k);
      }
    }
    stat.drawn = res.draw.length; stat.ready = ready.size; stat.pending = pending.size; stat.want = res.want.length;
    stat.urgent = res.want.filter(w => w.pri < 100).length; stat.maxLevel = maxL;
    return res;
  }
  /** The level of the patch drawn under a direction (the walker stands on exactly that mesh: js/drawnground.js). */
  function levelAt(dir) {
    const fu = cubeToFace(sphereToCube(dir));
    for (let L = tier.maxLevel; L >= 0; L--) { const n = 2 ** L, i = Math.min(n - 1, Math.floor((fu.u + 1) / 2 * n)), j = Math.min(n - 1, Math.floor((fu.v + 1) / 2 * n)); if (drawnKeys.has(fu.f + '/' + L + '/' + i + '/' + j)) return L; }
    return tier.maxLevel;
  }
  /** Nothing urgent left to build (what the camera needs is all on screen). */
  const settled = () => pending.size === 0 && !lastWant.some(w => w.pri < 100);
  /** The ground within reach metres of the camera is finished (the first view can show; the rest streams in). */
  const nearSettled = (reach = 3000) => !lastWant.some(w => w.pri < 100 && w.dist < reach);
  /** Nothing urgent left at or below this level (the whole world in broad strokes). */
  const coarseSettled = (level = 9) => !lastWant.some(w => w.pri < 100 && w.level <= level);
  return { update, settled, nearSettled, coarseSettled, levelAt, stat, wants: () => lastWant.filter(w => w.pri < 100).map(w => `${w.key} ${w.pri.toFixed(2)}${pending.has(w.key) ? " (building)" : ""}`), group, lod, ready, material, warmMesh: () => { for (const e of ready.values()) return e.mesh; return null; } };
}
