// Close up, buildings are the City Kit's real age models (homes, shops, offices, factories and every civic building, in
// the look of the age they were last built in). Only the land tiles (chunks) near what the camera looks at get them —
// one mesh per material per chunk, built a chunk per frame — and the far city stays the cheap blocks (blocks.js).
// A chunk drawn here tells the blocks to leave out its finished buildings (scaffolding still comes from the blocks).
import * as THREE from 'three';
import { ageParts, setAgeNight, storeyRange, AGE_KINDS } from '../../../../citykit/js/kit/ages.js';
import { BST } from '../sim/consts.js';
import { YS, CHUNK, CN } from './units.js';

const LIMIT = { low: 4, medium: 9, high: 16 };

/** The City Kit spec for one of the game's buildings (lot turned back to the model's own frame). */
export function specOf(b, D) {
  const turned = b.rot & 1, w = turned ? b.d : b.w, d = turned ? b.w : b.d;
  if (b.civic) {
    const kind = D.byId[b.kind]?.model || b.kind;
    if (!AGE_KINDS[kind]) return null;
    return { kind, age: b.age || 0, w: Math.min(4, w), d: Math.min(4, d), seed: (b.id % 4) + 1 };
  }
  const density = Math.min(3, b.lvl || 1), age = b.age || 0;
  const [lo, hi] = storeyRange(b.kind, age, density);
  // a few storey steps per range, so a whole city shares a few hundred models
  const t = Math.max(0, Math.min(1, ((b.st || lo) - lo) / Math.max(1, hi - lo)));
  const storeys = Math.round(lo + Math.round(t * 4) / 4 * (hi - lo));
  return { kind: b.kind, age, density, w: Math.min(4, w), d: Math.min(4, d), storeys, seed: ((b.seed >>> 0) % 4) + 1 };
}

export function createModels({ scene, mirror, data, blocks, quality = 'medium' }) {
  const group = new THREE.Group(); group.name = 'models'; scene.add(group);
  blocks.hasModel = (b) => !!specOf(b, data);           // what has no City Kit model keeps its block up close
  const near = new Map();           // chunk → { group, dirty }
  const queue = [];
  let lastNight = -1;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const nm = new THREE.Matrix3(), tv = new THREE.Vector3();

  function build(c) {
    const cx = c % CN, cz = (c - cx) / CN;
    const per = new Map();            // material → [{ geo, m }]
    for (const id of blocks.chunkOf.keys()) {
      if (blocks.chunkOf.get(id) !== c) continue;
      const b = mirror.buildings[id];
      if (!b || b.s === BST.BUILDING) continue;
      const spec = specOf(b, data);
      if (!spec) continue;
      let parts;
      try { parts = ageParts(spec); } catch { continue; }
      q.setFromAxisAngle(up, -(b.rot & 3) * Math.PI / 2);
      m4.compose(v.set(b.x + b.w / 2, b.y * YS - 0.02, b.z + b.d / 2), q, one);
      for (const p of parts) { if (!per.has(p.material)) per.set(p.material, []); per.get(p.material).push({ geo: p.geometry, m: m4.clone() }); }
    }
    const old = near.get(c);
    if (old?.group) { group.remove(old.group); old.group.traverse(o => o.geometry?.dispose?.()); }
    const g = new THREE.Group();
    for (const [mat, list] of per) {
      let nv = 0, ni = 0;
      for (const { geo } of list) { nv += geo.attributes.position.count; ni += geo.index.count; }
      const P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni);
      let ov = 0, oi = 0;
      for (const { geo, m } of list) {
        const pa = geo.attributes.position.array, na = geo.attributes.normal.array, ua = geo.attributes.uv.array, ia = geo.index.array, n = geo.attributes.position.count;
        nm.getNormalMatrix(m);
        for (let k = 0; k < n; k++) {
          tv.set(pa[k * 3], pa[k * 3 + 1], pa[k * 3 + 2]).applyMatrix4(m); P[(ov + k) * 3] = tv.x; P[(ov + k) * 3 + 1] = tv.y; P[(ov + k) * 3 + 2] = tv.z;
          tv.set(na[k * 3], na[k * 3 + 1], na[k * 3 + 2]).applyMatrix3(nm); Nn[(ov + k) * 3] = tv.x; Nn[(ov + k) * 3 + 1] = tv.y; Nn[(ov + k) * 3 + 2] = tv.z;
          U[(ov + k) * 2] = ua[k * 2]; U[(ov + k) * 2 + 1] = ua[k * 2 + 1];
        }
        for (let k = 0; k < ia.length; k++) I[oi + k] = ia[k] + ov;
        ov += n; oi += ia.length;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      geo.setIndex(new THREE.BufferAttribute(I, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true;
      g.add(mesh);
    }
    group.add(g);
    near.set(c, { group: g, dirty: false });
  }

  return {
    group,
    /** Which chunks get models this frame, and build at most one (keeps frames smooth). */
    update(rig, night) {
      if (Math.abs(night - lastNight) > 0.02) { setAgeNight(night); lastNight = night; }
      const want = new Set();
      if (rig.dist < 120) {
        const r = Math.max(36, rig.dist * 1.1), list = [];
        for (let c = 0; c < CN * CN; c++) { const cx = (c % CN + 0.5) * CHUNK, cz = (Math.floor(c / CN) + 0.5) * CHUNK, d = Math.hypot(cx - rig.tx, cz - rig.tz) - CHUNK * 0.7; if (d < r) list.push([d, c]); }
        list.sort((a, b) => a[0] - b[0]).slice(0, LIMIT[quality] || 9).forEach(([, c]) => want.add(c));
      }
      for (const [c, e] of near) if (!want.has(c)) { group.remove(e.group); e.group.traverse(o => o.geometry?.dispose?.()); near.delete(c); blocks.setNear(c, false); }
      // nearest first, one per frame
      let built = false;
      for (const c of [...want]) {
        const e = near.get(c);
        if (e && !e.dirty) continue;
        if (built) break;
        build(c); blocks.setNear(c, true); built = true;
      }
    },
    /** Buildings changed in these chunks: rebuild them when their turn comes. */
    dirty(chunks) { for (const c of chunks) { const e = near.get(c); if (e) e.dirty = true; } },
    clear() { for (const [c, e] of near) { group.remove(e.group); blocks.setNear(c, false); } near.clear(); },
  };
}
