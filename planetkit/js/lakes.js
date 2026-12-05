// Planet Kit — lakes near the camera, drawn by the Water Kit. The planet pass (js/planetpass.js) keeps a lake in the
// bottom of each of the deepest basins its drainage filled; the generator carves its bed and shore and tints it into
// the far ground (js/planetgen.js). Within ~3 km (by tier) each lake gets a Water Kit surface: its style for the biome
// there (clear mountain, glacial, lowland, peat tarn… waterkit `styleFor('lake', biome)`), laid flat on the sphere at
// the lake's level in a local frame at its lowest point, wrapped by js/sea.js `planetWater` (waves and ripples in that
// frame, far fade). Per vertex aWater = [depth (level − the drawn bed), metres to the shore, 0, 0] — still water.
// The mesh covers the lake's grid squares that hold water (25 m steps on Medium), a little past the shore: the land
// rises over the edge (the generator's beach), so the water meets it where the ground says.
//
//   const lakes = createLakes({ THREE, scene, gen, tier })   // gen with the planet pass set (gen.features.lakes)
//   lakes.update(cam, sunDir, t)        every frame (cam: planet-centred camera position, metres)
//   await lakes.warm(renderer, camera, scene)   the lake shader before the first lake shows (one program per quality)
//   lakes.group, lakes.stats { lakes, shown, built, verts, ms }
// The page's sea already ticks the Water Kit clock (tickWater) each frame; lakes share it.
import { makeFrame } from './frame.js';
import { LAKE } from './planetpass.js';
import { waterMaterial, waterAttributes, styleFor } from '../../waterkit/js/kit.js';
import { planetWater } from './sea.js';
import { warmShaders } from '../../shared/shader-warm.js';

const TIER = {
  low: { reach: 2000, step: 50, quality: 'low' },
  medium: { reach: 3000, step: 25, quality: 'medium' },
  high: { reach: 3500, step: 20, quality: 'high' },
};

export function createLakes({ THREE, scene, gen, tier = 'medium' }) {
  const T = TIER[tier] || TIER.medium, R = gen.R;
  const pass = gen.features, list = pass?.lakes || [];
  const group = new THREE.Group(); group.name = 'lakes'; scene.add(group);
  const mats = new Map();       // style id → material (one shader for every lake style)
  const matFor = look => {
    let m = mats.get(look.id);
    if (!m) { m = planetWater(THREE, waterMaterial(look, { quality: T.quality }), { far: [T.reach * 0.75, T.reach] }); mats.set(look.id, m); }
    return m;
  };
  const built = new Map();      // lake id → { mesh, F }
  const stats = { lakes: list.length, shown: 0, built: 0, verts: 0, ms: 0 };
  // each lake's rough size: the far side of its grid's water from its lowest point (m)
  const radius = list.map(l => { const { n, sdf, G } = l.box; let r = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (sdf[j * n + i] < 0) r = Math.max(r, Math.hypot(i - LAKE.half, j - LAKE.half) * G); return r + G; });

  /** A point of a lake's grid (grid steps from its middle, fractional) as a unit direction. */
  function gridDir(l, i, j) {
    const { E, N, G } = l.box, x = i * G / R, z = j * G / R;
    const p = [l.dir[0] + E[0] * x + N[0] * z, l.dir[1] + E[1] * x + N[1] * z, l.dir[2] + E[2] * x + N[2] * z], s = Math.hypot(...p);
    return [p[0] / s, p[1] / s, p[2] / s];
  }

  function build(l) {
    const t0 = performance.now();
    const { n, sdf, G } = l.box, sub = Math.max(1, Math.round(G / T.step)), h = LAKE.half;
    const F = makeFrame(gen, l.dir, { spacing: 0.9, origin: l.level });
    const verts = new Map(), pos = [], wat = [], uv = [], idx = [];
    const h3 = [0, 0, 0];
    const vert = (a, b) => {                   // a, b: sub-steps from the grid's corner
      const key = b * (n * sub + 1) + a;
      let v = verts.get(key);
      if (v === undefined) {
        const d = gridDir(l, a / sub - h, b / sub - h), lk = pass.lakeNear(d), sd = lk && lk.lake === l ? lk.d : LAKE.reach;
        gen.heights(d[0], d[1], d[2], T.step, h3);
        const r = R + l.level, q = F.toLocal([d[0] * r, d[1] * r, d[2] * r]);
        v = { v: pos.length / 3, sd };
        pos.push(q[0], q[1], q[2]); uv.push(q[0], q[2]);
        wat.push(Math.max(0, l.level - h3[0]) * (sd < 0 ? 1 : 0), Math.max(0, -sd), 0, 0);
        verts.set(key, v);
      }
      return v;
    };
    // the grid squares with water near them (the shore wobbles up to ~30 m off the grid's own line)
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const o = j * n + i;
      if (Math.min(sdf[o], sdf[o + 1], sdf[o + n], sdf[o + n + 1]) > 45) continue;
      for (let bj = 0; bj < sub; bj++) for (let bi = 0; bi < sub; bi++) {
        const A = i * sub + bi, B = j * sub + bj;
        const p00 = vert(A, B), p10 = vert(A + 1, B), p01 = vert(A, B + 1), p11 = vert(A + 1, B + 1);
        if (Math.min(p00.sd, p10.sd, p01.sd, p11.sd) > 4) continue;        // dry: no water in this little square
        // wound to face up (x east, z north here: E × N = −U, so the order is flipped from x / z south)
        idx.push(p00.v, p01.v, p10.v, p10.v, p01.v, p11.v);
      }
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    waterAttributes(g, new Float32Array(wat));
    g.setIndex(idx);
    // which way is up for the triangles: check one against the frame's up and flip all if they face down
    const P = g.getAttribute('position'), [a, b, c] = idx;
    const ux = P.getX(b) - P.getX(a), uz = P.getZ(b) - P.getZ(a), vx = P.getX(c) - P.getX(a), vz = P.getZ(c) - P.getZ(a);
    if (uz * vx - ux * vz < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); }
    const look = styleFor('lake', gen.biomeAt(l.dir[0], l.dir[1], l.dir[2]));
    const mesh = new THREE.Mesh(g, matFor(look));
    mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.name = `lake ${l.id} ${look.id}`;
    group.add(mesh);
    stats.verts += P.count; stats.built++; stats.ms = Math.round(performance.now() - t0);
    return { mesh, F, look };
  }
  function drop(id) {
    const b = built.get(id); if (!b) return;
    group.remove(b.mesh); b.mesh.geometry.dispose(); stats.verts -= b.mesh.geometry.getAttribute('position').count; stats.built--;
    built.delete(id);
  }

  let frame = 0;
  function update(cam, sunDir, t) {
    if (!list.length) return;
    const r = Math.hypot(cam[0], cam[1], cam[2]), alt = r - R, up = [cam[0] / r, cam[1] / r, cam[2] / r];
    group.visible = alt < T.reach;
    // which lakes are near (every 20 frames; one built a frame at most)
    if (frame++ % 20 === 0 || built.size === 0) {
      let one = false;
      list.forEach((l, k) => {
        const far = Math.acos(Math.min(1, up[0] * l.dir[0] + up[1] * l.dir[1] + up[2] * l.dir[2])) * R - radius[k];
        if (far < T.reach * 1.1 && alt < T.reach && !built.has(l.id) && !one) { const b = build(l); if (b) { built.set(l.id, b); one = true; } }
        else if (built.has(l.id) && (far > T.reach * 1.3 || alt > T.reach * 1.2)) drop(l.id);
      });
    }
    stats.shown = 0;
    for (const b of built.values()) {
      b.mesh.matrix.fromArray(b.F.matrixElements(cam)); b.mesh.matrixWorldNeedsUpdate = true;
      b.mesh.material.userData.setFrame(b.F);
      if (group.visible) stats.shown++;
    }
    void sunDir; void t;
  }
  async function warm(renderer, camera, sc) {
    const g = new THREE.Group(), geo = waterAttributes(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new Float32Array(16).fill(1));
    const m = new THREE.Mesh(geo, matFor(styleFor('lake', null))); m.frustumCulled = false; g.add(m);   // one program serves every lake style
    await warmShaders(renderer, g, { camera, scene: sc, into: ['screen'], shadows: false });
    geo.dispose();
  }
  return { update, warm, group, stats, get built() { return [...built.keys()]; } };
}
