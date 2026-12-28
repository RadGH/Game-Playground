// Eugene Drive — grass, wildflowers, ferns and reeds round you: the Biome Kit's ground cover (biomekit/js/groundcover.js,
// hand-painted plant cards in three layers out to ~150 m, leaning in the Tree Kit's ONE wind). This game's "site":
// a square map round the player (1 m, rebuilt when you have moved 40 m) of the drawn ground's height and of where and
// what grows — the lush lawn mix on grass, parks and yards, the tall wild mix on farmland and open country,
// woodland plants under the woods, reeds by the water; nothing on roads, sidewalks, paths, rail, buildings or water.
//
//   const cover = createCover({ THREE, scene, chunks, wind, quality })
//   cover.update(camera, x, z) every frame · cover.setOn(on) · cover.stats
import { createGroundCover, coverRows, GC } from '../../../../biomekit/js/kit.js';
import { LAND_ID } from '../world/format.js';

// lawns and parks: the lush green mix (short grass, clover, a few flowers); open country: the wild mix; woods; wet
const MIX = ['lush', 'wildgrass', 'woodland', 'wet'];
const DENS = [0.85, 1, 0.5, 0.7];
const KIND_OF_LAND = (() => {
  const m = new Array(32).fill(-1);
  for (const k of ['grass', 'park', 'residential', 'campus', 'cemetery', 'golf', 'pitch']) m[LAND_ID[k]] = 0;
  for (const k of ['farmland', 'meadow', 'orchard', 'scrub']) m[LAND_ID[k]] = 1;
  m[LAND_ID.forest] = 2; m[LAND_ID.wetland] = 3;
  return m;
})();

export function createCover({ THREE, scene, chunks, wind = null, quality = 'medium', lag = null }) {
  const N = quality === 'low' ? 160 : 256, STEP = quality === 'low' ? 1.25 : 1, SPAN = N * STEP;
  const hData = new Float32Array((N + 1) * (N + 1)), sData = new Uint8Array((N + 1) * (N + 1) * 4);
  const hTex = new THREE.DataTexture(hData, N + 1, N + 1, THREE.RedFormat, THREE.FloatType);
  const sTex = new THREE.DataTexture(sData, N + 1, N + 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  for (const t of [hTex, sTex]) { t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; }
  const uGrid = { value: new THREE.Vector4(0, 0, STEP, N) };
  const site = {
    key: 'eugene',
    uniforms: { tEuH: { value: hTex }, tEuS: { value: sTex }, uEuGrid: uGrid },
    glsl: /* glsl */`
      uniform sampler2D tEuH, tEuS; uniform vec4 uEuGrid;
      float gcHeight(vec2 xz) {
        vec2 g = (xz - uEuGrid.xy) / uEuGrid.z; ivec2 c = ivec2(clamp(floor(g), vec2(0.0), vec2(uEuGrid.w - 1.0))); vec2 f = clamp(g - vec2(c), 0.0, 1.0);
        float h00 = texelFetch(tEuH, c, 0).r, h10 = texelFetch(tEuH, c + ivec2(1, 0), 0).r;
        float h01 = texelFetch(tEuH, c + ivec2(0, 1), 0).r, h11 = texelFetch(tEuH, c + ivec2(1, 1), 0).r;
        return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
      }
      float gcSite(vec2 xz, float rnd, out float dens, out float dry) {
        vec2 g = (xz - uEuGrid.xy) / uEuGrid.z;
        float inside = step(0.0, g.x) * step(0.0, g.y) * step(g.x, uEuGrid.w) * step(g.y, uEuGrid.w);
        vec4 s = texelFetch(tEuS, ivec2(clamp(floor(g + 0.5), vec2(0.0), vec2(uEuGrid.w))), 0);
        dens = s.r * inside; dry = s.b;
        return floor(s.g * 255.0 + 0.5);
      }`,
  };
  const rows = coverRows(MIX.map((m, i) => ({ mix: GC.mixes[m], tone: [1, 1, 1], dens: DENS[i] })));
  const cover = createGroundCover({ quality, wind, rows, site, name: 'ground cover', scale: 0.9 });
  scene.add(cover.group);
  let centre = null, on = true, lastNear = 0, lastAt = 0;
  const readyNear = (x, z) => { let n = 0; for (const sq of chunks.loaded.values()) if (sq.state === 'ready' && sq.x0 < x + SPAN / 2 + 20 && sq.x0 + 512 > x - SPAN / 2 - 20 && sq.z0 < z + SPAN / 2 + 20 && sq.z0 + 512 > z - SPAN / 2 - 20) n++; return n; };

  function rebuild(cx, cz) {
    const t0 = performance.now();
    const x0 = Math.round((cx - SPAN / 2) / STEP) * STEP, z0 = Math.round((cz - SPAN / 2) / STEP) * STEP;
    const n = N + 1;
    // what grows: by land class, then cleared off roads, paths, rail, buildings and water
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i * STEP, z = z0 + j * STEP, k = j * n + i;
      hData[k] = chunks.groundAt(x, z);
      const kind = KIND_OF_LAND[chunks.landAt(x, z)];
      sData[k * 4] = kind < 0 ? 0 : 255; sData[k * 4 + 1] = Math.max(0, kind); sData[k * 4 + 2] = 0; sData[k * 4 + 3] = 255;
    }
    const clear = (x, z, r) => {
      const i0 = Math.max(0, Math.floor((x - r - x0) / STEP)), i1 = Math.min(N, Math.ceil((x + r - x0) / STEP)), j0 = Math.max(0, Math.floor((z - r - z0) / STEP)), j1 = Math.min(N, Math.ceil((z + r - z0) / STEP));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = x0 + i * STEP - x, dz = z0 + j * STEP - z; if (dx * dx + dz * dz <= r * r) sData[(j * n + i) * 4] = 0; }
    };
    for (const sq of chunks.loaded.values()) {
      if (sq.state !== 'ready' || sq.x0 > x0 + SPAN + 40 || sq.x0 + 512 < x0 - 40 || sq.z0 > z0 + SPAN + 40 || sq.z0 + 512 < z0 - 40) continue;
      for (const e of sq.net.edges()) {
        if (e.box[2] < x0 || e.box[0] > x0 + SPAN || e.box[3] < z0 || e.box[1] > z0 + SPAN) continue;
        const r = e.sec.half + 0.6;
        for (let k = 0; k < e.pts.length; k++) clear(e.pts[k].x, e.pts[k].z, r);
      }
      for (const g of sq.geos.values()) if (g && g.outline.length) { const c = g.centre; let r = 0; for (const p of g.outline) r = Math.max(r, Math.hypot(p.x - c.x, p.z - c.z)); clear(c.x, c.z, r + 1); }
      for (const r of sq.chunk.rail || []) for (let k = 0; k + 1 < r.pts.length; k++) { const [ax, az] = r.pts[k], [bx, bz] = r.pts[k + 1], L = Math.hypot(bx - ax, bz - az); for (let s = 0; s <= L; s += 2) clear(ax + (bx - ax) * s / L, az + (bz - az) * s / L, 3); }
      for (const s of sq.solids || []) { if (Math.abs(s.x - cx) > SPAN || Math.abs(s.z - cz) > SPAN) continue; clear(s.x, s.z, Math.min(s.w, s.d) / 2 + 0.5); }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (chunks.waterAt(x0 + i * STEP, z0 + j * STEP) != null) sData[(j * n + i) * 4] = 0;
    uGrid.value.set(x0, z0, STEP, N);
    hTex.needsUpdate = true; sTex.needsUpdate = true;
    centre = [cx, cz];
    lag?.note?.('grass map ' + Math.round(performance.now() - t0) + ' ms');
  }
  return {
    group: cover.group,
    get stats() { return cover.stats; },
    update(camera, x, z) {
      if (!on) return;
      // again when a square near you finishes after the last map (its roads clear the grass off them)
      const near = readyNear(x, z);
      if (((!centre || Math.hypot(x - centre[0], z - centre[1]) > 40) && chunks.isReady(x, z, 200)) || (centre && near > lastNear && performance.now() - lastAt > 1000)) { rebuild(x, z); lastNear = near; lastAt = performance.now(); }
      cover.update(camera.position, camera);
    },
    setOn(v) { on = v; cover.group.visible = v; },
  };
}
