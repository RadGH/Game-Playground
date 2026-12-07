// Tree Kit — near / far trees for a big instanced forest (P3 2026-12-06, Oathwild Medium on mid-range cards).
// A game that draws its trees as one InstancedMesh per block, species and look (Oathwild's render/trees.js) draws EVERY
// tree of a block whenever any part of the block is on screen or in the sun's shadow box — with 256-512 m blocks that is
// most of the world, at full detail, twice (once for the shadow map). This sorts the trees every few frames instead:
//   near  — in view (or in the sun's shadow box) and within `near` metres: the detailed tree, casts its shadow
//   far   — in view beyond `near`: the light tree (the same tree at a lower detail level; fewer, larger leaf tufts) and
//           no shadow (a far tree is outside the shadow box anyway — the sun's shadows only reach ~40-70 m)
//   gone  — neither in view nor in the shadow box (behind you, or past the view distance)
// Every tree still in the shadow box casts exactly as before, so shadows do not change; trees on screen are all drawn.
//
//   const lod = createForestLod({ near: 60, band: 6 })
//   lod.add({ items: [{ x, cy, z, r, h?, matrix: THREE.Matrix4, color?: THREE.Color }], near: [meshes], far: [meshes] | null })
//     (cy = the middle of the tree's sphere, r its radius, h its height for sizeCull)
//     (meshes: InstancedMesh with room for every item; near ones keep their castShadow; far ones should not cast)
//   lod.update({ camera, shadowCamera?, shadowBox?, far? }) → { near, far, gone, changed }   (call every frame: it only
//     re-sorts when the camera moved / turned enough or every `every` seconds)
//   treeBand(d, wasNear, near, band) — the pure near/far rule with its hysteresis band (tests)
import * as THREE from 'three';

/** Near or far for a tree `d` metres away: past `near + band` it goes far, inside `near - band` it comes near, in
 *  between it keeps what it was (so a tree on the line does not flip back and forth while you stand still). */
export function treeBand(d, wasNear, near, band) {
  if (d < near - band) return true;
  if (d > near + band) return false;
  return !!wasNear;
}

const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _v = new THREE.Vector3(), _sun = new THREE.Vector3();

export function createForestLod({ near = 60, band = 6, farMax = 0, sizeCull = 0, order = false, every = 0.5, move = 2, turn = 0.06, viewMargin = 1.35, shadowMargin = 8 } = {}) {
  // live numbers (a game may change them; the next sort uses them): farMax = no tree past this (0: the camera's far);
  // order = each mesh's trees nearest first (measured in Oathwild: no gain, and it re-uploads on every move — off)
  // sizeCull = a tree is drawn out to sizeCull × its height (h) only: a 3 m bush is a few pixels at 100 m, a 25 m oak is
  // not (0: no size limit). Half the far trees in Oathwild's Vale are shrubs and saplings under 4 m.
  // shadowInView: casters only where their shadow can be seen (see sort)
  const o = { near, band, farMax, sizeCull, order, off: false, shadowInView: true };   // off: every tree near (drawn as before: for side-by-side pictures)
  const groups = [];
  let last = null, lastT = -1e9, clock = 0;
  const camPos = new THREE.Vector3(), camDir = new THREE.Vector3(), wide = new THREE.PerspectiveCamera();
  const stats = { near: 0, far: 0, gone: 0, changed: 0, sorts: 0, ms: 0 };

  function add({ items, near: nearMeshes, far: farMeshes = null }) {
    const g = { items, near: nearMeshes.filter(Boolean), far: (farMeshes || []).filter(Boolean), state: new Uint8Array(items.length).fill(1), sigN: -1, sigF: -1, sphere: new THREE.Sphere() };
    // the whole group's sphere: a block wholly out of view and out of the shadow box is skipped without a per-tree test
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const t of items) { x0 = Math.min(x0, t.x - t.r); x1 = Math.max(x1, t.x + t.r); y0 = Math.min(y0, t.cy - t.r); y1 = Math.max(y1, t.cy + t.r); z0 = Math.min(z0, t.z - t.r); z1 = Math.max(z1, t.z + t.r); }
    if (items.length) { g.sphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.sphere.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; }
    // the far meshes' instance colours / matrices are written per sort; keep the originals in the items
    groups.push(g);
    return g;
  }

  /** Write the chosen items into a mesh's first slots and its bounding sphere (no per-instance geometry walk). */
  function fill(meshes, items, pick, n) {
    if (!meshes.length) return;
    // bounding sphere of the picked trees (centre = middle of their box, radius covers every tree's own sphere)
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < n; k++) { const t = items[pick[k]]; x0 = Math.min(x0, t.x - t.r); x1 = Math.max(x1, t.x + t.r); y0 = Math.min(y0, t.cy - t.r); y1 = Math.max(y1, t.cy + t.r); z0 = Math.min(z0, t.z - t.r); z1 = Math.max(z1, t.z + t.r); }
    for (const m of meshes) {
      const mat = m.instanceMatrix.array, col = m.instanceColor?.array;
      for (let k = 0; k < n; k++) {
        const t = items[pick[k]];
        t.matrix.toArray(mat, k * 16);
        if (col && t.color) t.color.toArray(col, k * 3);
      }
      m.count = n; m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      if (n) {
        if (!m.boundingSphere) m.boundingSphere = new THREE.Sphere();
        m.boundingSphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        m.boundingSphere.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2;
      }
    }
  }

  const pickN = [], pickF = [], dist = new Float32Array(1 << 16);
  const byDist = (a, b) => dist[a] - dist[b];
  function sort(camera, shadowCamera, shadowBox, farDist) {
    // a frustum a little wider than the camera's (turning between sorts never shows an empty edge)
    wide.copy(camera); wide.fov = Math.min(170, camera.fov * viewMargin + 12); wide.far = farDist || camera.far;
    wide.updateProjectionMatrix(); wide.matrixWorldInverse.copy(camera.matrixWorldInverse);
    _m.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse); _f.setFromProjectionMatrix(_m);
    const sInv = shadowCamera ? shadowCamera.matrixWorldInverse : null;
    // the way the sunlight travels: a caster matters only if its shadow on the ground (foot → where its top's shadow
    // lands) is in view — a tree behind you whose shadow falls behind you too is not drawn into the shadow map
    if (shadowCamera) shadowCamera.getWorldDirection(_sun);
    const reach = shadowCamera && _sun.y < -0.05 ? 1 / -_sun.y : 0;
    const box = shadowBox || 0;
    const cx = camera.position.x, cz = camera.position.z, farMax2 = o.farMax ? o.farMax : Infinity;
    stats.near = stats.far = stats.gone = stats.changed = 0;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    for (const g of groups) {
      pickN.length = 0; pickF.length = 0;
      const items = g.items, hasFar = g.far.length > 0;
      let sigN = 0, sigF = 0;
      // the block as a whole: in view, or near enough the shadow box to hold a caster?
      let skip = !o.off && !_f.intersectsSphere(g.sphere);
      if (skip && sInv && box) { _v.copy(g.sphere.center).applyMatrix4(sInv); const lim = box + g.sphere.radius + shadowMargin; skip = !(Math.abs(_v.x) < lim && Math.abs(_v.y) < lim); }
      if (skip) g.state.fill(0);
      for (let i = 0; i < (skip ? 0 : items.length); i++) {
        const t = items[i];
        _s.center.set(t.x, t.cy, t.z); _s.radius = t.r;
        const inView = _f.intersectsSphere(_s);
        let inShadow = false;
        if (sInv && box) { _v.set(t.x, t.cy, t.z).applyMatrix4(sInv); const lim = box + t.r + shadowMargin; inShadow = Math.abs(_v.x) < lim && Math.abs(_v.y) < lim; }
        if (inShadow && !inView && reach && o.shadowInView) {
          const h = t.h || t.r / 0.6, L = h * reach;          // the shadow runs L metres along the light from the foot
          _s.center.set(t.x + _sun.x * L * 0.5, t.cy - h * 0.5, t.z + _sun.z * L * 0.5); _s.radius = Math.hypot(_sun.x, _sun.z) * L * 0.5 + t.r + shadowMargin;
          inShadow = _f.intersectsSphere(_s);
        }
        const d = Math.hypot(t.x - cx, t.z - cz);
        if (i < dist.length) dist[i] = d;
        let s = 0;   // 0 gone, 1 near, 2 far
        if (inShadow || o.off) s = 1;
        else if (inView && d - t.r < farMax2 && !(o.sizeCull && d - t.r > (t.h || t.r / 0.6) * o.sizeCull)) s = !hasFar || treeBand(d, g.state[i] === 1, o.near, o.band) ? 1 : 2;
        g.state[i] = s;
        if (s === 1) pickN.push(i); else if (s === 2) pickF.push(i);
      }
      if (o.order && items.length <= dist.length) { pickN.sort(byDist); pickF.sort(byDist); }
      for (const i of pickN) sigN = (sigN * 31 + i + 1) | 0;
      for (const i of pickF) sigF = (sigF * 31 + i + 1) | 0;
      stats.near += pickN.length; stats.far += pickF.length; stats.gone += items.length - pickN.length - pickF.length;
      // upload only when the set changed (most sorts while walking change nothing in most blocks)
      if (sigN !== g.sigN || pickN.length !== g.nN) { fill(g.near, items, pickN, pickN.length); g.sigN = sigN; g.nN = pickN.length; stats.changed++; }
      if (hasFar && (sigF !== g.sigF || pickF.length !== g.nF)) { fill(g.far, items, pickF, pickF.length); g.sigF = sigF; g.nF = pickF.length; stats.changed++; }
    }
    stats.sorts++;
    if (t0) stats.ms = +(performance.now() - t0).toFixed(2);
  }

  return {
    add, stats, options: o,
    get groups() { return groups; },
    /** dt-free: decides by itself when to sort again. far = how far trees are drawn (the camera's far by default). */
    update({ camera, shadowCamera = null, shadowBox = 0, far = 0, dt = 1 / 60, force = false }) {
      clock += dt;
      camera.getWorldDirection(camDir);
      const moved = !last || camPos.distanceTo(camera.position) > move || camDir.dot(last) < Math.cos(turn) || clock - lastT > every;
      if (!moved && !force) return stats;
      camPos.copy(camera.position); (last ||= new THREE.Vector3()).copy(camDir); lastT = clock;
      sort(camera, shadowCamera, shadowBox, far);
      return stats;
    },
  };
}
