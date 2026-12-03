// Larkfield — crops on the farm (PLAN §5.3 budget: one draw per crop × stage; Lead L2). Reads farm-tiles.js's crop
// list; every (crop, stage) pair is ONE InstancedMesh, re-filled only when the tiles change (ft.version). The plant
// models come from helper A's Biome Kit crop builder (biomekit/js/crops.js, A5: cropGeometry + cropMaterial, the default
// `models`); a crop the kit has no look for yet gets a textured stand-in (leafy tufts that grow with the stage, a coloured root / fruit at stage 4 — rule
// 77: nothing untextured). Ripe crops twinkle (fx.js) — this file only reports where.
//
//   const crops = createCrops(scene, { farm, heightAt, models })
//   crops.update(dt) → rebuilds instances when farm.version changed · crops.ripeSpots → [[x, y, z]] · crops.stats
//   crops.pop(i, j) → the instance's world position (the harvest pop starts there)
//   crops.setGiants([{ i, j, crop }])   round 3: a giant fills a 3 × 3 block (giantGeometry at the centre tile, the 9 plants
//                                       under it hidden); a giant that goes splits open for a moment (the harvest swing)
//   trellis crops (peas, beans, cucumber, grape, snowpeas) stand on a House Kit trellis piece (hk.build props, rebuilt
//   when the set of trellis tiles changes)
import * as THREE from 'three';
import { cropGeometry, cropMaterial, cropList, giantGeometry } from '../../../../../biomekit/js/crops.js';

/** round 3 (A6): crops that climb a House Kit trellis on their tile (data/world/pieces.json trellis.crops) */
export const TRELLIS = new Set(['peas', 'beans', 'cucumber', 'grape', 'snowpeas']);

/** Helper A's Biome Kit crop builder (A5): the textured plant for a crop at a stage; null = draw the stand-in. */
const KIT = new Set(cropList());
export function kitModel(crop, stage) { if (!KIT.has(crop)) return null; try { return cropGeometry(crop, stage); } catch { return null; } }

const LOOK = {   // stand-in colours per crop (A5 replaces the whole model)
  radish: { leaf: '#4f8a34', fruit: '#c8344a' }, parsnip: { leaf: '#5f9a3a', fruit: '#e8dcb0' }, potato: { leaf: '#3f7a30', fruit: '#a07a4a' },
  carrot: { leaf: '#5a9a2a', fruit: '#e07a28' }, lettuce: { leaf: '#7ab84a', fruit: '#9ad05a' }, _: { leaf: '#4f8a34', fruit: '#d0a040' },
};

function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,40,0,${0.08 + (i % 5) * 0.03})`; x.fillRect((i * 7) % 32, (i * 13) % 32, 3, 2); }
  x.fillStyle = 'rgba(255,255,220,0.35)'; for (let i = 0; i < 6; i++) x.fillRect(15, i * 5, 2, 3);   // a midrib
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t;
}

/** A stand-in plant: 3–6 leaf blades in a tuft, height by stage, a fruit / root top at stage ≥ 3. */
function standIn(stage) {
  const parts = [];
  const blades = 3 + Math.min(3, stage), h = 0.08 + stage * 0.09;
  for (let b = 0; b < blades; b++) {
    const g = new THREE.PlaneGeometry(0.09 + stage * 0.02, h, 1, 2);
    g.translate(0, h / 2, 0);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > h * 0.6) pos.setX(i, pos.getX(i) * 0.3);   // pointed tips
    g.rotateX(-0.35 - stage * 0.05).rotateY(b / blades * Math.PI * 2);
    const col = new Float32Array(pos.count * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }
  if (stage >= 3) {
    const f = new THREE.IcosahedronGeometry(0.06 + (stage - 3) * 0.03, 0).translate(0, 0.05, 0);
    const n = f.getAttribute('position').count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([2.2, 2.2, 2.2], i * 3);            // marks the fruit (tinted by the shader)
    f.setAttribute('color', new THREE.BufferAttribute(col, 3)); f.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!f.index) parts.push(f.toNonIndexed ? f : f); else parts.push(f);
  }
  return merge(parts);
}
function merge(list) {
  const geos = list.map(g => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of geos) n += g.getAttribute('position').count;
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const a = new Float32Array(n * size); let o = 0;
    for (const g of geos) { const s = g.getAttribute(name); if (s) a.set(s.array, o); o += g.getAttribute('position').count * size; }
    out.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  out.computeBoundingSphere();
  return out;
}

export function createCrops(scene, { farm, heightAt = () => 0, models = kitModel, style = null, hk = null }) {
  const group = new THREE.Group(); group.name = 'crops'; scene.add(group);
  const tex = leafTexture();
  const geos = new Map(), mats = new Map(), meshes = new Map();
  const mat = (crop, stage) => {
    if (models === kitModel && kitModel(crop, stage)) return cropMaterial();
    if (!mats.has(crop)) {
      const L = LOOK[crop] || LOOK._;
      const m = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, side: THREE.DoubleSide, color: L.leaf });
      m.name = 'crop ' + crop;
      const fruit = new THREE.Color(L.fruit), leaf = new THREE.Color(L.leaf);
      m.onBeforeCompile = sh => {
        sh.uniforms.uFruit = { value: new THREE.Vector3(fruit.r / leaf.r, fruit.g / leaf.g, fruit.b / leaf.b) };
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFruit;')
          .replace('#include <color_fragment>', '#if defined( USE_COLOR )\n if (vColor.r > 1.5) diffuseColor.rgb *= uFruit; \n#endif');
      };
      m.customProgramCacheKey = () => 'lf-crop';
      mats.set(crop, m);
    }
    return mats.get(crop);
  };
  const geo = (crop, stage) => {
    const k = crop + ':' + stage;
    if (!geos.has(k)) geos.set(k, models?.(crop, stage) || standIn(stage));
    return geos.get(k);
  };
  let version = -1;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const ripe = [];
  let giants = [], giantKey = '', giantMeshes = [], splitting = [], trellisKey = '', trellis = null;
  const underGiant = (i, j) => giants.some(g => i >= g.i && i < g.i + 3 && j >= g.j && j < g.j + 3);
  function buildTrellis() {
    if (!hk) return;
    const list = [...farm.crops.values()].filter(c => TRELLIS.has(c.crop) && c.stage !== 'spent');
    const k = list.map(c => c.i + ',' + c.j).join(';');
    if (k === trellisKey) return; trellisKey = k;
    if (trellis) { group.remove(trellis.group); trellis.dispose?.(); trellis = null; }
    if (!list.length) return;
    try {
      trellis = hk.build({ seed: 5, props: list.map(c => { const [x, z] = farm.centre(c.i, c.j); return { kind: 'trellis', at: [x, z], facing: 0 }; }) }, { groundAt: heightAt, chunk: 0 });
      trellis.group.name = 'trellis'; style?.(trellis.group); group.add(trellis.group);
    } catch (e) { console.warn('[larkfield] trellis', e?.message); }
  }
  function rebuild() {
    const groups = new Map();
    ripe.length = 0;
    buildTrellis();
    for (const c of farm.crops.values()) {
      if (giants.length && underGiant(c.i, c.j)) continue;
      const k = c.crop + ':' + c.stage;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(c);
    }
    for (const [k, m] of meshes) if (!groups.has(k)) { m.count = 0; }
    for (const [k, list] of groups) {
      let m = meshes.get(k);
      if (!m || m.instanceMatrix.count < list.length) {
        if (m) { group.remove(m); m.dispose(); }
        const [crop, stage] = k.split(':');
        const st = Number.isNaN(+stage) ? stage : +stage;
        m = new THREE.InstancedMesh(geo(crop, st), mat(crop, st), Math.max(8, list.length * 2));
        m.name = 'crop ' + k; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
        meshes.set(k, m); group.add(m); style?.(m);
      }
      list.forEach((c, i) => {
        const [x, z] = farm.centre(c.i, c.j), y = heightAt(x, z);
        q.setFromAxisAngle(up, ((c.i * 73 + c.j * 37) % 17) / 17 * Math.PI * 2);
        p.set(x, y, z);
        m.setMatrixAt(i, m4.compose(p, q, s));
        if (c.ripe) ripe.push([x, y + 0.25 + c.stage * 0.06, z]);
      });
      m.count = list.length; m.instanceMatrix.needsUpdate = true;
    }
  }
  // one hidden radish under the ground so the kit's crop program is built while loading, not at the first planting (rule 29)
  const warm = new THREE.Mesh(kitModel('radish', 2) || standIn(2), cropMaterial());
  warm.position.set(farm.farm.x0, -60, farm.farm.z0); warm.scale.setScalar(0.01); warm.name = 'crop warm-up'; warm.frustumCulled = false; group.add(warm); style?.(warm);
  return {
    group, ripeSpots: ripe,
    get stats() { return { meshes: [...meshes.values()].filter(m => m.count > 0).length, plants: farm.crops.size, giants: giantMeshes.length, trellis: trellisKey ? trellisKey.split(';').length : 0 }; },
    update(dt = 0) {
      if (farm.version !== version) { version = farm.version; rebuild(); }
      for (const sp of splitting) { sp.t += dt; sp.mesh.position.y -= dt * 0.8; if (sp.t > 1.2) { group.remove(sp.mesh); sp.mesh.geometry.dispose(); } }
      splitting = splitting.filter(sp => sp.t <= 1.2);
    },
    /** round 3: the farm's giants ({ i, j, crop }, top-left of the 3 × 3) */
    setGiants(list = []) {
      const k = list.map(g => g.i + ',' + g.j + ',' + g.crop).join(';');
      if (k === giantKey) return; giantKey = k;
      const before = new Map(giantMeshes.map(m => [m.userData.key, m]));
      giants = list.slice(); giantMeshes = [];
      for (const g of list) {
        const key = g.i + ',' + g.j + ',' + g.crop;
        if (before.has(key)) { giantMeshes.push(before.get(key)); before.delete(key); continue; }
        try {
          const [x, z] = farm.centre(g.i + 1, g.j + 1);
          const m = new THREE.Mesh(giantGeometry(g.crop), cropMaterial()); m.name = 'giant ' + g.crop; m.userData.key = key; m.userData.crop = g.crop;
          m.position.set(x, heightAt(x, z), z); m.castShadow = true; m.receiveShadow = true; style?.(m); group.add(m); giantMeshes.push(m);
        } catch (e) { console.warn('[larkfield] giant', g.crop, e?.message); }
      }
      // gone (harvested): the split look for a moment, sinking away
      for (const m of before.values()) {
        group.remove(m);
        try { const sm = new THREE.Mesh(giantGeometry(m.userData.crop, { split: true }), cropMaterial()); sm.position.copy(m.position); style?.(sm); group.add(sm); splitting.push({ mesh: sm, t: 0 }); } catch { /* no split look */ }
      }
      version = -1;
    },
    get giants() { return giantMeshes.length; },
    dispose() { scene.remove(group); for (const m of meshes.values()) m.dispose(); meshes.clear(); },
    /** Throw away cached models (when A's builder arrives). */
    setModels(fn) { models = fn; for (const g of geos.values()) g.dispose(); geos.clear(); for (const m of meshes.values()) { group.remove(m); m.dispose(); } meshes.clear(); version = -1; },
  };
}
