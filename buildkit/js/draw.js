// Build Kit — drawing (browser, three.js): the painted atlas material, one InstancedMesh per piece kind × tier per base
// (instanced: one draw each), a far outline (the whole base as one cheap block mesh, seen past `far` metres), and the
// ghost (the piece where it would go: green when it fits, red when refused).
//
//   const look = await createBuildLook({ THREE, renderer })          the atlas + the shared material (load once)
//   const view = createBaseView({ THREE, scene, look, base, far })    view.sync() after a change (cheap when nothing
//                                                                    changed: it reads base.version), view.update(camera)
//   view.stats → { draws, instances, triangles, far }   view.dispose()   view.meshes() (for picking)
//   const ghost = createGhost({ THREE, scene, look })                ghost.show(base, row, ok) · ghost.hide()
//                                                                    ghost.showFixture(kind, at, yaw, ok) (a placed thing)
//   const things = createFixtureView({ THREE, scene, look })         placed things (js/fixtures.js): things.set([{ kind,
//                                                                    at: [x, y, z], yaw }]) — one InstancedMesh per kind
//   look.geometry(kind, 'fixture')                                    a placed thing's geometry
//
// The material: Lambert lit, the atlas sampled per part cell with its own repeat (uv in metres, wrapped inside the cell's
// gutter: textureGrad keeps the mip level of the unwrapped uv, no seams), painted shading from the vertex colour, glow
// cells (light strips, lamps) lit by themselves. A foundation body's uv stretches with its instance's height.
import { shapeOf, KINDS, TIERS, GLOW_CELLS } from './shapes.js';
import { fixtureShape, FIXTURES } from './fixtures.js';
import { markPainted } from '../../shared/texfilter.js';

const BASE_URL = new URL('../', import.meta.url);

export async function createBuildLook({ THREE, renderer = null, base = BASE_URL } = {}) {
  const [A, tex] = await Promise.all([
    fetch(new URL('art/atlas.json', base)).then(r => r.json()),
    new THREE.TextureLoader().loadAsync(new URL('art/atlas.webp', base).href + '?v=' + 1),
  ]);
  tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4); tex.needsUpdate = true;
  markPainted?.(tex);
  // per cell: column, row, 1 / metres a tile, glow
  const cells = new Array(16).fill(0).map(() => new THREE.Vector4(0, 0, 1, 0));
  for (const c of Object.values(A.cells)) cells[c.index].set(c.col, c.row, 1 / c.metres, GLOW_CELLS.includes(c.index) ? 1 : 0);
  const U = { uAtlas: { value: tex }, uCells: { value: cells }, uAtlasK: { value: new THREE.Vector3(A.cell / A.size, A.gutter / A.size, A.tile / A.size) }, uGlow: { value: 1.0 } };
  const make = (opts = {}) => {
    const M = new THREE.MeshLambertMaterial({ vertexColors: true, name: 'buildkit pieces', ...opts });
    M.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aCell;\nvarying vec2 vUvM;\nvarying float vCell;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vUvM = uv; vCell = aCell.x;
          #ifdef USE_INSTANCING
            if (aCell.y > 0.5) vUvM.y *= length(instanceMatrix[1].xyz);     // a foundation body: v in metres when stretched
          #endif`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uAtlas; uniform vec4 uCells[16]; uniform vec3 uAtlasK; uniform float uGlow;
          varying vec2 vUvM; varying float vCell;
          vec4 atlasAt(out float glow) {
            vec4 C = uCells[int(vCell + 0.5)];
            vec2 t = vUvM * C.z;                                   // tiles
            vec2 f = fract(t);
            // image rows run down: the tile's v grows upward in the world
            vec2 st = vec2(C.x * uAtlasK.x + uAtlasK.y + f.x * uAtlasK.z, C.y * uAtlasK.x + uAtlasK.y + (1.0 - f.y) * uAtlasK.z);
            vec2 k = vec2(uAtlasK.z, -uAtlasK.z);
            glow = C.w;
            return textureGrad(uAtlas, st, dFdx(t) * k, dFdy(t) * k);
          }`)
        .replace('#include <map_fragment>', `float bkGlow; vec4 bkTex = atlasAt(bkGlow); diffuseColor.rgb *= bkTex.rgb;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * bkGlow * 0.95 * uGlow;`);
    };
    M.customProgramCacheKey = () => 'buildkit-atlas' + (opts.transparent ? '-t' : '');
    return M;
  };
  const material = make();
  // per kind × tier geometry (shared by every base)
  const geos = new Map();
  const geometry = (kind, tier) => {
    const key = kind + '|' + tier;
    if (geos.has(key)) return geos.get(key);
    const { mesh } = tier === 'fixture' ? fixtureShape(kind) : shapeOf(kind, tier);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(mesh.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(mesh.uv, 2));
    g.setAttribute('aCell', new THREE.BufferAttribute(mesh.cell, 2));
    g.setAttribute('color', new THREE.BufferAttribute(mesh.col, 3));
    g.setIndex(new THREE.BufferAttribute(mesh.idx, 1));
    g.computeBoundingSphere();
    geos.set(key, g);
    return g;
  };
  // the tier colours for the far outline (the atlas cells' means, a little lifted)
  const mean = name => new THREE.Color(A.cells[name].mean);
  const farColor = { timber: mean('plank'), stone: mean('block'), alloy: mean('panel') };
  const farRoof = { timber: mean('shingle'), stone: mean('slate'), alloy: mean('ribbed') };
  const farMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, name: 'buildkit far outline' });
  return { THREE, A, tex, material, make, geometry, uniforms: U, farColor, farRoof, farMaterial };
}

/** One base on screen. */
export function createBaseView({ THREE, scene, look, base, far = 160, hideAt = 2500 }) {
  const group = new THREE.Group(); group.name = 'buildkit base'; scene.add(group);
  const near = new THREE.Group(); near.name = 'near'; group.add(near);
  let farMesh = null, version = -1, centre = new THREE.Vector3(), radius = 0;
  const meshes = new Map();                // 'kind|tier' → InstancedMesh
  const stats = { draws: 0, instances: 0, triangles: 0, far: false, syncMs: 0 };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

  function sync() {
    if (base.version === version) return false;
    const t0 = performance.now();
    version = base.version;
    const inst = base.instances();
    let draws = 0, count = 0, tris = 0;
    const box = new THREE.Box3();
    for (const [key, list] of Object.entries(inst)) {
      const [kind, tier] = key.split('|');
      let m = meshes.get(key);
      if (!m || m.instanceMatrix.count < list.length) {
        if (m) { near.remove(m); m.dispose(); }
        const cap = Math.max(16, 2 ** Math.ceil(Math.log2(list.length)));
        m = new THREE.InstancedMesh(look.geometry(kind, tier), look.material, cap);
        m.name = key; m.frustumCulled = true;
        meshes.set(key, m); near.add(m);
      }
      list.forEach((o, i) => { Q.setFromAxisAngle(Y, o.yaw); V.set(o.x, o.y, o.z); S.set(1, o.sy, 1); M4.compose(V, Q, S); m.setMatrixAt(i, M4); box.expandByPoint(V); });
      m.count = list.length; m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere(); m.computeBoundingBox?.();
      draws++; count += list.length; tris += list.length * m.geometry.index.count / 3;
    }
    for (const [key, m] of meshes) if (!inst[key]) { m.count = 0; }
    box.getCenter(centre); radius = box.isEmpty() ? 0 : box.getSize(V).length() / 2 + 6;
    buildFar(inst);
    Object.assign(stats, { draws, instances: count, triangles: Math.round(tris), syncMs: +(performance.now() - t0).toFixed(1) });
    return true;
  }
  /** The far outline: each piece as its own bounding block (12 triangles), coloured by tier, one mesh. */
  function buildFar(inst) {
    if (farMesh) { group.remove(farMesh); farMesh.geometry.dispose(); farMesh = null; }
    const pos = [], col = [], idx = [];
    const add = (o, b, c) => {
      const C = Math.cos(o.yaw), S = Math.sin(o.yaw), base0 = pos.length / 3;
      for (let k = 0; k < 8; k++) {
        const x = k & 1 ? b[3] : b[0], y = (k & 2 ? b[4] : b[1]) * o.sy, z = k & 4 ? b[5] : b[2];
        pos.push(o.x + x * C + z * S, o.y + y, o.z - x * S + z * C);
        const sh = k & 2 ? 1 : 0.72; col.push(c.r * sh, c.g * sh, c.b * sh);
      }
      for (const f of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5], [2, 6, 7, 3], [0, 1, 5, 4]]) idx.push(base0 + f[0], base0 + f[1], base0 + f[2], base0 + f[0], base0 + f[2], base0 + f[3]);
    };
    for (const [key, list] of Object.entries(inst)) {
      const [kind, tier] = key.split('|');
      if (kind.startsWith('joint') || kind === 'light') continue;          // too thin to see from afar
      const b = shapeOf(kind, tier).box, c = /^roof/.test(kind) ? look.farRoof[tier] : look.farColor[tier];
      for (const o of list) add(o, b, c);
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    farMesh = new THREE.Mesh(g, look.farMaterial); farMesh.name = 'buildkit far outline'; farMesh.visible = false;
    group.add(farMesh);
  }
  function update(camera) {
    const d = camera.position.distanceTo(centre) - radius;
    const isFar = d > far;
    near.visible = !isFar && d < hideAt;
    if (farMesh) farMesh.visible = isFar && d < hideAt;
    stats.far = isFar;
  }
  function dispose() { for (const m of meshes.values()) m.dispose(); if (farMesh) farMesh.geometry.dispose(); scene.remove(group); }
  return { group, sync, update, stats, dispose, meshes: () => [...meshes.values()], get far() { return far; }, set far(v) { far = v; } };
}

/** The ghost: the piece drawn see-through where it would go (green / red). */
export function createGhost({ THREE, scene, look }) {
  const group = new THREE.Group(); group.name = 'buildkit ghost'; scene.add(group);
  const mats = {
    ok: new THREE.MeshBasicMaterial({ color: 0x7dff9a, transparent: true, opacity: 0.42, depthWrite: false, name: 'ghost ok' }),
    no: new THREE.MeshBasicMaterial({ color: 0xff6a5e, transparent: true, opacity: 0.42, depthWrite: false, name: 'ghost refused' }),
  };
  const pool = [];
  let shown = 0;
  function show(base, row, ok) {
    if (!row || !row[5]) return hide();
    // drawn exactly as the real piece would be (a foundation's body down to the ground, joint posts at a wall's ends)
    const inst = base.preview(row);
    shown = 0;
    for (const [key, list] of Object.entries(inst)) {
      const [kind, tier] = key.split('|');
      for (const o of list) {
        let m = pool[shown];
        if (!m) { m = new THREE.Mesh(look.geometry(kind, tier), mats.ok); m.renderOrder = 5; pool.push(m); group.add(m); }
        m.geometry = look.geometry(kind, tier); m.material = ok ? mats.ok : mats.no;
        m.position.set(o.x, o.y, o.z); m.rotation.set(0, o.yaw, 0); m.scale.set(1.004, o.sy * 1.004, 1.004);
        m.visible = true; shown++;
      }
    }
    for (let i = shown; i < pool.length; i++) pool[i].visible = false;
    group.visible = true;
  }
  function hide() { group.visible = false; }
  /** A placed thing (js/fixtures.js) where it would stand. */
  function showFixture(kind, at, yaw, ok) {
    let m = pool[0];
    if (!m) { m = new THREE.Mesh(look.geometry(kind, 'fixture'), mats.ok); m.renderOrder = 5; pool.push(m); group.add(m); }
    m.geometry = look.geometry(kind, 'fixture'); m.material = ok ? mats.ok : mats.no;
    m.position.set(at[0], at[1], at[2]); m.rotation.set(0, yaw, 0); m.scale.set(1.004, 1.004, 1.004); m.visible = true;
    for (let i = 1; i < pool.length; i++) pool[i].visible = false;
    group.visible = true;
  }
  return { group, show, showFixture, hide, materials: mats };
}
/** Placed things (js/fixtures.js) on screen: one InstancedMesh per kind, all sharing the pieces' material. */
export function createFixtureView({ THREE, scene, look }) {
  const group = new THREE.Group(); group.name = 'buildkit placed things'; scene.add(group);
  const meshes = new Map();
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
  function set(list) {
    const by = new Map();
    for (const f of list) { if (!FIXTURES[f.kind]) continue; let l = by.get(f.kind); if (!l) by.set(f.kind, l = []); l.push(f); }
    for (const [kind, l] of by) {
      let m = meshes.get(kind);
      if (!m || m.instanceMatrix.count < l.length) {
        if (m) { group.remove(m); m.dispose(); }
        m = new THREE.InstancedMesh(look.geometry(kind, 'fixture'), look.material, Math.max(8, 2 ** Math.ceil(Math.log2(l.length))));
        m.name = 'fixture ' + kind; meshes.set(kind, m); group.add(m);
      }
      l.forEach((f, i) => { Q.setFromAxisAngle(Y, f.yaw || 0); V.set(f.at[0], f.at[1], f.at[2]); M4.compose(V, Q, S); m.setMatrixAt(i, M4); });
      m.count = l.length; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    }
    for (const [kind, m] of meshes) if (!by.has(kind)) m.count = 0;
  }
  function dispose() { for (const m of meshes.values()) m.dispose(); scene.remove(group); }
  return { group, set, dispose, meshes: () => [...meshes.values()] };
}
export { KINDS, TIERS, FIXTURES };
