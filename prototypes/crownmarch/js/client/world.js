// Crownmarch — the March drawn: Biome Kit ground in 200 m chunks on the very corner heights the sim walks, the Water
// Kit's river, brook, lake and the Keep's gorge, Tree Kit trees at real size on their trunk cells, Biome Kit rocks on
// the ridges and ruins in the Burnt Fields, the House Kit's castle (the same description the sim blocks), bridges and
// two trader towns, standing stones for the six waystones, and the 4 m grid overlay.
//
//   const W = await buildWorld({ THREE, scene, M, quality, progress })
//   W.update(dt, camera, focus)   wind, water, the grid overlay round the focus
//   W.setGrid(on)                 show / hide the grid overlay      W.refreshGrid()   after cells change
//   W.stats()
import * as THREE from 'three';
import { makeGround, buildProps, makeCover } from '../../../../biomekit/js/kit.js';
import { makeForest, createWind } from '../../../../treekit/js/kit.js';
import { createWaterWorld, createWaterView, styleFor } from '../../../../waterkit/js/kit.js';
import { createHouseKit } from '../../../../housekit/js/housekit.js';
import { keepCastleSpec, townMarketSpec, planTracks } from '../sim/march.js';
import { KIND } from '../sim/grid.js';
import { makeRng } from '../sim/noise.js';

export const CHUNK = 200;

export async function buildWorld({ scene, M, quality = 'medium', progress = () => {}, shadows = false }) {
  const root = new THREE.Group(); root.name = 'march'; scene.add(root);
  // (R8: the castle, its curtain and the bridges never move: their matrices are made once, not every frame — the Keep's
  // hundreds of stone pieces were a tenth of a phone's frame at the Keep)
  const freeze = g => { g.updateMatrixWorld(true); g.traverse(o => { o.matrixAutoUpdate = false; }); };
  const stats = { chunks: 0, trees: M.trees.length, rocks: 0 };
  const wind = createWind({ seed: 3, strength: 0.28 });
  const tick = () => new Promise(r => setTimeout(r, 0));

  // ---------------------------------------------------------------- ground: Biome Kit ground on the sim's corners
  progress('Laying the ground', 0.05);
  const ground = new THREE.Group(); ground.name = 'ground'; root.add(ground);
  const n = M.size / CHUNK;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const cx = M.minX + (i + 0.5) * CHUNK, cz = M.minZ + (j + 0.5) * CHUNK;
      // vertices every 4 m, exactly on the grid corners the sim reads (drawn ground = walked ground)
      const mesh = makeGround({ size: CHUNK, center: [cx, cz], groundAt: M.heightAt, biomeAt: M.biomeAt, res: M.cell, blend: 6 });
      mesh.receiveShadow = shadows; mesh.name = `ground ${i},${j}`;
      ground.add(mesh); stats.chunks++;
    }
    progress('Laying the ground', 0.05 + 0.3 * (j + 1) / n);
    await tick();
  }

  // ground cover (Biome Kit K11): grass and flowers by biome, round the camera's look point; none on water, rock, the
  // Keep, the towns' squares or bridges
  const noCover = new Set([KIND.WATER, KIND.SHALLOW, KIND.RIDGE, KIND.CLIFF, KIND.BRIDGE, KIND.KEEP, KIND.TOWN]);
  // R2 (lead's look at R1: "the flower ground cover is noisy"): a quarter of the wildflowers, so units and buildings
  // stand out from a strategy camera (lessons rule 104); roads and lots clear their own patch (cover.clear)
  // (R12, the lead: "grass tall around units in close-ups" — the plants at 70 % of the kit's height: a soldier's boots show)
  const cover = makeCover({ size: M.size, center: [0, 0], groundAt: M.heightAt, biomeAt: M.biomeAt, quality, wind, foliage: 0.5, flowers: 0.2, seedHeads: 0.25, scale: 0.7, avoid: (x, z) => noCover.has(M.kindAt(x, z)) });
  if (cover.mesh) root.add(cover.mesh);
  const coverAt = new THREE.Vector3();

  // ---------------------------------------------------------------- water
  progress('Filling the river', 0.38);
  const water = createWaterWorld({ groundAt: M.heightAt });
  const Wt = M.water;
  water.add({ id: 'river', kind: 'river', style: 'mountain_stream', path: Wt.river.pts, width: Wt.river.width, surface: Wt.river.level });
  water.add({ id: 'brook', kind: 'river', style: 'mountain_stream', path: Wt.brook.pts, width: Wt.brook.width + 1, surface: Wt.brook.level.map(v => v + 0.02) });
  const lake = [];
  { const L = Wt.lake, c = Math.cos(L.rot), s = Math.sin(L.rot); for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2, u = Math.cos(a) * L.rx * 1.02, v = Math.sin(a) * L.rz * 1.02; lake.push([L.at[0] + u * c - v * s, L.at[1] + u * s + v * c]); } }
  water.add({ id: 'lake', kind: 'lake', style: 'clear_lake', level: Wt.lake.level, shape: lake });
  const gorge = []; for (let k = 0; k < 96; k++) { const a = k / 96 * Math.PI * 2; gorge.push([Wt.gorge.at[0] + Math.cos(a) * (Wt.gorge.outer + 2), Wt.gorge.at[1] + Math.sin(a) * (Wt.gorge.outer + 2)]); }
  water.add({ id: 'gorge', kind: 'lake', style: 'glacial_lake', level: Wt.gorge.level, shape: gorge });
  const waterView = createWaterView(water, { quality: quality === 'low' ? 'low' : 'medium', chunk: 160 });
  root.add(waterView.group);
  await tick();

  // ---------------------------------------------------------------- trees: Tree Kit, big, on their trunk cells
  progress('Growing the woods', 0.45);
  const list = M.trees.map(t => ({ id: t.species, x: t.x, z: t.z, y: M.heightAt(t.x, t.z) - 0.15, rot: t.rot, h: t.h }));
  const forest = await makeForest(list, { quality, wind, shadows, cell: 160 });
  root.add(forest.group);
  stats.treeTris = forest.stats?.triangles;
  await tick();

  // ---------------------------------------------------------------- rocks on the ridges, ruins in the Burnt Fields, waystones
  progress('Setting the stones', 0.62);
  const rng = makeRng(77);
  const items = [];
  const g = M.grid;
  for (let c = 0; c < g.N; c += 1) {
    const k = g.kind[c];
    if (k !== KIND.RIDGE && k !== KIND.CLIFF) continue;
    if (rng() > 0.11) continue;
    const [x, z] = g.centre(c), jx = x + rng.range(-1.5, 1.5), jz = z + rng.range(-1.5, 1.5);
    const kind = rng.weighted([['rock_cluster', 3], ['boulder', 3], ['cliff_chunk', 2], ['slab', 1.5], ['cracked_boulder', 1]]);
    const sc = rng.range(1.6, 3.4);
    items.push({ kind, x: jx, y: M.heightAt(jx, jz) - 0.4 * sc, z: jz, rot: rng.range(0, 6.28), scale: sc, look: rng.int(0, 2), b: 'mountain_rock' });
  }
  for (let c = 0; c < g.N; c++) {
    if (g.kind[c] !== KIND.BURNT || g.block[c] || rng() > 0.004) continue;
    const [x, z] = g.centre(c);
    const kind = rng.weighted([['ruined_wall', 2], ['ruined_pillar', 2], ['broken_column', 1.5], ['ash_patch', 3], ['bone_scatter', 1]]);
    items.push({ kind, x, y: M.heightAt(x, z) - 0.1, z, rot: rng.range(0, 6.28), scale: rng.range(0.9, 1.3), look: rng.int(0, 2), b: 'ash_plain' });
  }
  for (const w of M.places.waystones) items.push({ kind: 'standing_stone', x: w.at[0], y: M.heightAt(...w.at) - 0.2, z: w.at[1], rot: 0.3, scale: 2.2, look: 1, b: 'meadow' });
  const props = buildProps(items, { quality, wind });
  props.group.traverse(o => { if (o.isMesh) { o.castShadow = shadows && o.castShadow; o.receiveShadow = shadows; } });
  root.add(props.group);
  stats.rocks = items.length;
  await tick();

  // ---------------------------------------------------------------- the House Kit: the Black Keep, bridges, the two towns
  progress('Raising the Black Keep', 0.72);
  const hk = await createHouseKit({ quality: quality === 'high' ? 'medium' : 'low' });
  const keep = hk.castle(keepCastleSpec(M.spec), { groundAt: M.heightAt, chunk: 48, shadows });
  root.add(keep.group); freeze(keep.group);
  // R3: the Keep's curtain wall on the grid (js/sim/march.js keepCurtain: the same cells the sim blocks), in the castle's
  // stone, its two gateways standing open
  const cu = M.places.keep.curtain;
  if (cu) {
    const curtain = hk.build({ grid: { cell: M.cell, origin: [M.minX, M.minZ], style: 'castle', walls: cu.walls, gates: cu.gates.map(g => ({ i: g.i, j: g.j, axis: g.axis })), towers: cu.towers, roads: [], surface: 'earth', seed: 7, knobs: { tower: { roof: 0 } } } }, { groundAt: M.heightAt, chunk: 48, shadows });
    curtain.group.name = "the Keep's curtain"; root.add(curtain.group); freeze(curtain.group);
  }
  for (const b of M.places.bridges) {
    const br = hk.bridge({ a: [b.at[0], b.z0], b: [b.at[0], b.z1], ya: b.ya, yb: b.yb, kind: b.kind, width: b.width, base: b.level - 1 }, { groundAt: M.heightAt, shadows });
    root.add(br.group); freeze(br.group);
  }
  progress('Building the trader towns', 0.82);
  // the trader towns as their market squares (the shops, quests and the Captain move in later): the same House Kit
  // description the sim blocks (js/sim/march.js townMarketSpec)
  const towns = [];
  for (const t of M.places.towns) {
    const ms = townMarketSpec(t);
    const T = hk.market(ms, { groundAt: M.heightAt, chunk: 48, shadows });
    root.add(T.group); towns.push({ id: t.id, group: T.group });
  }
  await tick();

  // ---------------------------------------------------------------- tracks: the towns' fronts and the bridges joined up
  // (R1 left the market squares' front paths and the bridge approaches ending on the grass — lessons rule 24). Packed-earth
  // House Kit drives, routed over the walk grid (round ridges, woods and deep water) and pulled straight where they can be.
  progress('Laying the tracks', 0.86);
  const tracks = planTracks(M);
  const tr = hk.build({ drives: tracks.map(t => ({ pts: t, width: 3.2, surface: 'dirt' })) }, { groundAt: M.heightAt, chunk: 96, shadows });
  root.add(tr.group);
  for (const t of tracks) for (let k = 0; k < t.length - 1; k++) {
    const [a, b] = [t[k], t[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let u = 0; u <= L; u += 2) { const x = a[0] + (b[0] - a[0]) * u / L, z = a[1] + (b[1] - a[1]) * u / L; cover.clear?.(x - 2.4, z - 2.4, x + 2.4, z + 2.4); }
  }
  stats.tracks = tracks.length;
  await tick();

  // ---------------------------------------------------------------- the 4 m grid overlay (shown when placing / on Grid)
  const gridView = createGridOverlay(M);
  root.add(gridView.mesh);

  progress('Ready', 0.95);
  let t = 0;
  return {
    root, wind, water: waterView, forest, props, keep, towns, grid: gridView, hk, cover, stats: () => ({ ...stats, water: waterView.stats?.() }),
    update(dt, camera, focus) {
      t += dt; wind.update(dt);
      waterView.update(dt, { t });
      gridView.update(focus);
      if (cover.mesh && focus) { coverAt.set(focus[0], M.heightAt(focus[0], focus[1]) + 30, focus[1]); cover.update(coverAt, camera); }
    },
    setGrid: on => gridView.setOn(on), refreshGrid: () => gridView.refresh(),
  };
}

/**
 * The grid overlay: a patch of ground-hugging lines (one mesh, 30 × 30 cells round the focus, rebuilt when the focus moves
 * to another cell) with blocked cells tinted red and gates amber, from a data texture of the walk grid.
 */
export function createGridOverlay(M) {
  const g = M.grid, R = 15, S = R * 2;
  const tex = new THREE.DataTexture(new Uint8Array(g.nx * g.nz * 4), g.nx, g.nz, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const refresh = () => {
    const d = tex.image.data;
    for (let c = 0; c < g.N; c++) {
      const b = g.block[c], gate = g.isGate(c);
      d[c * 4] = b ? 255 : 0; d[c * 4 + 1] = gate ? 255 : 0; d[c * 4 + 2] = gate && g.gateOpen(c) ? 255 : 0; d[c * 4 + 3] = 255;
    }
    tex.needsUpdate = true;
  };
  refresh();
  const geo = new THREE.BufferGeometry();
  const N = S * 2 + 1;               // two quads a cell, so lines follow the ground's bend between corners
  const pos = new Float32Array(N * N * 3), idx = [];
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { tGrid: { value: tex }, uMin: { value: new THREE.Vector2(M.minX, M.minZ) }, uCell: { value: g.cell }, uN: { value: new THREE.Vector2(g.nx, g.nz) }, uFocus: { value: new THREE.Vector2() }, uR: { value: R * g.cell } },
    vertexShader: `varying vec2 vW; void main() { vW = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tGrid; uniform vec2 uMin; uniform float uCell; uniform vec2 uN; uniform vec2 uFocus; uniform float uR; varying vec2 vW;
      void main() {
        vec2 q = (vW - uMin) / uCell; vec2 f = fract(q); vec2 cell = floor(q);
        vec4 m = texture2D(tGrid, (cell + 0.5) / uN);
        vec2 w = fwidth(q) * 1.2; vec2 l = smoothstep(vec2(0.0), w, f) * smoothstep(vec2(0.0), w, 1.0 - f);
        float line = 1.0 - min(l.x, l.y);
        float fade = 1.0 - smoothstep(uR * 0.55, uR, length(vW - uFocus));
        vec3 col = vec3(0.96, 0.92, 0.78); float a = line * 0.55;
        if (m.r > 0.5) { col = mix(vec3(0.85, 0.22, 0.18), col, line * 0.6); a = max(a, 0.32); }
        if (m.g > 0.5) { col = m.b > 0.5 ? vec3(0.4, 0.85, 0.45) : vec3(0.95, 0.65, 0.2); a = max(a, 0.5); }
        gl_FragColor = vec4(col, a * fade);
      }`,
  });
  mat.extensions = { derivatives: true };
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'grid overlay'; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 2;
  let at = null, on = false;
  function rebuild(ci, cj) {
    const x0 = M.minX + (ci - R) * g.cell, z0 = M.minZ + (cj - R) * g.cell, h = g.cell / 2;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = x0 + i * h, z = z0 + j * h, k = (j * N + i) * 3;
      pos[k] = x; pos[k + 1] = M.walkY(x, z) + 0.06; pos[k + 2] = z;
    }
    geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere();
  }
  return {
    mesh, tex, refresh,
    setOn(v) { on = !!v; mesh.visible = on; at = null; },
    get on() { return on; },
    update(focus) {
      if (!on || !focus) return;
      const ci = Math.floor((focus[0] - M.minX) / g.cell), cj = Math.floor((focus[1] - M.minZ) / g.cell), key = ci * 10000 + cj;
      mat.uniforms.uFocus.value.set(focus[0], focus[1]);
      if (key !== at) { at = key; rebuild(ci, cj); }
    },
  };
}
