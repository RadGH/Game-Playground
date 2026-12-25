// Cairnhollow — the ground as painted blocks, one mesh per level, cut away above the level you look at.
// Every face samples the Dungeon Kit's painted atlas (rock, soil, moss, bricks, crystal, ash…) in world metres; corners
// are nudged by a fixed noise so caves look hewn, not boxy; floors darken at their corners (ambient occlusion); torch,
// hearth, brazier and lava light is baked into each face from the open cell in front of it (no per-light cost).
//   const ter = await createTerrain({ scene, mirror, quality })
//   ter.setLevel(L) · ter.update() (rebuild dirty levels) · ter.rebake() (lights changed) · ter.material (shared uniforms)
import * as THREE from 'three';
import { W, D, H, N, TILE, LEVEL, GROUND, M, FL, F, idx, xOf, yOf, zOf , LAYER } from '../sim/consts.js';
import { rampDir, CARD } from '../sim/world.js';
import { loadDungeonArt } from '../../../../dungeonkit/js/art.js';

// material → atlas cell, metres a repeat, tint (sRGB-ish multipliers)
const LOOK = {
  [M.SOIL]: ['soil', 2.6, [0.9, 0.7, 0.52]], [M.SAND]: ['soil', 1.8, [1.0, 0.92, 0.75]],
  [M.STONE]: ['rock', 2.4, [0.95, 0.95, 0.98]], [M.DARK]: ['rock', 2.0, [0.62, 0.6, 0.7]],
  [M.COPPER]: ['rock', 2.0, [1.15, 0.72, 0.5]], [M.IRON]: ['ash', 1.8, [1.05, 0.85, 0.8]], [M.SILVER]: ['iron', 1.6, [1.35, 1.4, 1.5]],
  [M.GOLD]: ['gold', 1.4, [1.0, 0.9, 0.6]], [M.GEM]: ['crystal', 1.2, [1, 1, 1]], [M.OBSIDIAN]: ['iron', 1.4, [0.42, 0.3, 0.52]],
  [M.WALL]: ['stone', 1.8, [1, 0.97, 0.92]], [M.RUBBLE]: ['rock', 1.2, [0.8, 0.75, 0.7]],
  [M.TIMBER]: ['timber', 1.6, [1.05, 0.95, 0.85]], [M.LIVEWOOD]: ['wood', 1.4, [1.15, 1.3, 0.95]], [M.ROOF]: ['wood', 1.2, [1.1, 0.88, 0.72]],
  [M.ANCIENT]: ['stone', 1.4, [0.82, 0.88, 1.05]], [M.DEEPSILVER]: ['iron', 1.3, [1.25, 1.48, 1.8]],
};
const GRASS = ['soil', 3.2, [0.5, 0.84, 0.34]], ROAD = ['rock', 1.5, [1.0, 0.92, 0.8]], ASH = ['ash', 1.6, [0.7, 0.62, 0.6]], FLOOR = ['dark-stone', 2.2, [1.0, 0.94, 0.86]], DUG = ['rock', 1.8, [0.86, 0.76, 0.66]], CAP = ['rock', 2.0, [0.86, 0.76, 0.66]], SNOW = ['wax', 2.6, [1.18, 1.22, 1.3]], PLANKS = ['wood', 1.6, [1.05, 0.92, 0.8]];

function hash3(x, y, z) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

export async function createTerrain({ scene, mirror, quality = 'medium' }) {
  const art = await loadDungeonArt();
  const rect = {};
  for (const name of Object.keys(art.A.cells)) rect[name] = art.rectOf(art.A.cells[name].cell);
  const U = { uCut: { value: 1e4 }, uBake: { value: 1 }, uTime: { value: 0 } };
  const S = art.A.size, maxLod = Math.log2(art.A.gutter || 32) - 0.5;
  const patch = (sh) => {
    Object.assign(sh.uniforms, U); sh.uniforms.atlasSize = { value: new THREE.Vector2(S, S) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 tile; attribute vec3 bake; varying vec4 vTile; varying vec2 vTUv; varying vec3 vBake; uniform float uCut;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTile = tile; vTUv = uv; vBake = bake;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y = min(transformed.y, uCut);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vTile; varying vec2 vTUv; varying vec3 vBake; uniform vec2 atlasSize; uniform float uBake;')
      .replace('#include <map_fragment>', `
        vec2 cCell = fract(vTUv);
        vec2 cUv = vTile.xy + cCell * vTile.zw;
        vec2 cGx = dFdx(vTUv) * vTile.zw * atlasSize, cGy = dFdy(vTUv) * vTile.zw * atlasSize;
        float cLod = clamp(0.5 * log2(max(max(dot(cGx, cGx), dot(cGy, cGy)), 1e-8)), 0.0, ${maxLod.toFixed(2)});
        diffuseColor *= textureLod(map, cUv, cLod);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vBake * uBake * diffuseColor.rgb;');
  };
  const material = new THREE.MeshLambertMaterial({ map: art.tex, vertexColors: true });
  material.onBeforeCompile = patch; material.customProgramCacheKey = () => 'cairnhollow-ground-v1';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = sh => { sh.uniforms.uCut = U.uCut; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y = min(transformed.y, uCut);'); };
  depth.customProgramCacheKey = () => 'cairnhollow-ground-depth-v1';

  const group = new THREE.Group(); group.name = 'ground'; scene.add(group);
  const levels = [];      // y → { main, cap, air: Int32Array (per vertex: the open cell lighting it) }
  let view = H - 1, lastSeason = null;
  let light = new Float32Array(N * 3);     // baked light per open cell (re-made when the map size changes)

  // ---------------------------------------------------------- light: BFS from each source through open cells on its level
  function computeLight() {
    if (light.length !== N * 3) light = new Float32Array(N * 3);
    light.fill(0);
    const g = mirror.g;
    const src = [];
    const F_ITEMS = mirror.furniture?.items || {};
    for (const it of mirror.items || []) { const f = F_ITEMS[it.kind]; if (it.built && f?.light) src.push([it.cell, f.light, new THREE.Color(f.color)]); }
    for (let i = 0; i < N; i++) if (g.fkind[i] === F.LAVA && g.fluid[i] >= 3 && (i % 3 === 0)) src.push([i, 3.5, new THREE.Color('#ff6a20')]);
    const dist = new Map();
    for (const [c, r, col] of src) {
      dist.clear(); dist.set(c, 0); const q = [c];
      while (q.length) {
        const k = q.shift(), d = dist.get(k);
        const f = Math.max(0, 1 - d / (r + 0.5)) ** 1.4 * 1.15;
        light[k * 3] += col.r * f; light[k * 3 + 1] += col.g * f; light[k * 3 + 2] += col.b * f;
        if (d >= r) continue;
        const x = xOf(k), z = zOf(k);
        for (const [dx, dz] of CARD) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue; const j = k + dx + dz * W; if (!g.mat[j] && !dist.has(j)) { dist.set(j, d + 1); q.push(j); } }
        // light also spills up one level through open ceilings and down onto the floor below
        if (k + LAYER < N && !g.mat[k + LAYER] && !dist.has(k + LAYER)) { dist.set(k + LAYER, d + 1.5); q.push(k + LAYER); }
      }
    }
    for (let i = 0; i < light.length; i++) light[i] = Math.min(1.6, light[i]);
    void 0;
  }

  // ---------------------------------------------------------- building one level
  function corner(x, y, z, natural) {
    const j = natural ? 1 : 0.35;
    const dx = x === 0 || x === W ? 0 : (hash3(x, y, z) - 0.5) * 0.34 * j;
    const dz = z === 0 || z === D ? 0 : (hash3(z, x, y + 7) - 0.5) * 0.34 * j;
    const dy = y === 0 ? 0 : (hash3(y, z, x + 3) - 0.5) * 0.28 * j;
    return [x * TILE + dx, y * LEVEL + dy, z * TILE + dz];
  }
  function buildLevel(y) {
    const g = mirror.g;
    const P = [], NR = [], UV = [], TL = [], C = [], B = [], AIR = [];
    const capP = [], capNR = [], capUV = [], capTL = [], capC = [], capB = [], capAIR = [];
    // roofs: a hipped roof over every building, its height at each corner from how far the corner is from the eaves
    const rd = new Int16Array(W * D).fill(-1); const rq = [];
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { if (g.mat[idx(x, y, z)] !== M.ROOF) { rd[z * W + x] = 0; rq.push(z * W + x); } }
    for (let h = 0; h < rq.length; h++) { const k = rq[h], x = k % W, z = Math.floor(k / W); for (const [dx, dz] of CARD) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue; const j = nz * W + nx; if (rd[j] < 0) { rd[j] = rd[k] + 1; rq.push(j); } } }
    const ridge = (cx, cz) => { let m = 99; for (const [ox, oz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const x = cx + ox, z = cz + oz; m = Math.min(m, x < 0 || z < 0 || x >= W || z >= D ? 0 : rd[z * W + x]); } return m; };
    const winter = mirror.season === 'Winter';
    const roofLook = mirror.race === 'elf' ? ['moss', 1.3, [0.95, 1.1, 0.85]] : mirror.race === 'human' ? ['leather', 1.6, [1.05, 0.62, 0.48]] : ['stone', 1.6, [0.85, 0.82, 0.8]];
    const solid = (x, yy, z) => x < 0 || z < 0 || x >= W || z >= D || yy < 0 ? true : yy >= H ? false : g.mat[idx(x, yy, z)] !== 0;
    const inMap = (x, z) => x >= 0 && z >= 0 && x < W && z < D;
    const skyOf = c => { const yy = yOf(c), col = zOf(c) * W + xOf(c); return yy > g.top[col] ? 1 : 0.44; };
    function quad(arr, corners, normal, look, uvs, tint, air, aos = [1, 1, 1, 1]) {
      const [Pp, Nn, Uu, Tt, Cc, Bb, Aa] = arr;
      const r = rect[look[0]], tt = look[2], sky = air >= 0 ? skyOf(air) : 0.44;
      { const a = corners[0], b = corners[1], c2 = corners[2]; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c2[0] - a[0], vy = c2[1] - a[1], vz = c2[2] - a[2]; const d = (uy * vz - uz * vy) * normal[0] + (uz * vx - ux * vz) * normal[1] + (ux * vy - uy * vx) * normal[2]; if (d < 0) { corners = [corners[0], corners[3], corners[2], corners[1]]; uvs = [uvs[0], uvs[3], uvs[2], uvs[1]]; aos = [aos[0], aos[3], aos[2], aos[1]]; } }
      const order = [0, 1, 2, 0, 2, 3];
      for (const k of order) {
        const v = corners[k]; Pp.push(v[0], v[1], v[2]); Nn.push(normal[0], normal[1], normal[2]);
        Uu.push(uvs[k][0] / look[1], uvs[k][1] / look[1]); Tt.push(r[0], r[1], r[2], r[3]);
        const s = sky * aos[k] * tint;
        Cc.push(tt[0] * s, tt[1] * s, tt[2] * s);
        if (air >= 0) Bb.push(light[air * 3], light[air * 3 + 1], light[air * 3 + 2]); else Bb.push(0, 0, 0);
        Aa.push(air);
      }
    }
    const main = [P, NR, UV, TL, C, B, AIR], cap = [capP, capNR, capUV, capTL, capC, capB, capAIR];
    // a box in world metres (no bottom), every face on the atlas in real-scale repeats
    function box(x0, y0, z0, x1, y1, z1, look, tint, air) {
      const n = [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
      quad(main, [n[0], n[3], n[2], n[1]], [0, 1, 0], look, [[x0, z0], [x0, z1], [x1, z1], [x1, z0]], tint, air);
      const sides = [[[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]]];
      for (const [a, b, c2, d, nn] of sides) { const along = nn[0] !== 0 ? 2 : 0; quad(main, [a, b, c2, d], nn, look, [a, b, c2, d].map(v => [v[along], v[1]]), tint * 0.92, air, [0.82, 0.82, 1, 1]); }
    }
    // a raised wall tile drawn as a built wall: stone footing, a post at the middle, planks (humans) or bark and leaves
    // (elves) along the line to each neighbouring wall, a top beam, and now and then a window with open shutters
    function builtWall(x, y, z, c, m) {
      const elf = m === M.LIVEWOOD, by = y * LEVEL, cx = x * TILE + 1, cz = z * TILE + 1;
      const wallAt = (dx, dz) => { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) return false; const j = idx(nx, y, nz); return g.mat[j] === M.TIMBER || g.mat[j] === M.LIVEWOOD || g.mat[j] === M.WALL || g.struct[j] === 1 || g.struct[j] === 2; };
      let air = -1; for (const [dx, dz] of CARD) { const nx = x + dx, nz = z + dz; if (nx >= 0 && nz >= 0 && nx < W && nz < D && !g.mat[idx(nx, y, nz)]) { air = idx(nx, y, nz); break; } }
      const arms = CARD.filter(([dx, dz]) => wallAt(dx, dz));
      const T = 0.26, H1 = LEVEL;          // half thickness, full height
      const BODY = elf ? ['wood', 1.1, [1.0, 0.86, 0.66]] : ['timber', 1.2, [1.0, 0.9, 0.8]];
      const BEAM = elf ? ['moss', 1.4, [0.85, 1.1, 0.75]] : ['wood', 0.9, [0.62, 0.48, 0.38]];
      const FOOT = ['stone', 0.9, [0.95, 0.92, 0.88]], POST = elf ? ['wood', 0.8, [0.8, 0.66, 0.5]] : ['wood', 0.8, [0.55, 0.42, 0.33]];
      const straight = arms.length === 2 && arms[0][0] === -arms[1][0] && arms[0][1] === -arms[1][1];
      const win = straight && !elf && (((x * 7 + z * 13) % 5) < 2);
      const list = arms.length ? arms : [[1, 0], [-1, 0]];
      for (const [dx, dz] of list) {
        // the arm runs from the middle of the tile to its edge
        const ax0 = dx < 0 ? cx - 1 : dx > 0 ? cx : cx - T, ax1 = dx > 0 ? cx + 1 : dx < 0 ? cx : cx + T;
        const az0 = dz < 0 ? cz - 1 : dz > 0 ? cz : cz - T, az1 = dz > 0 ? cz + 1 : dz < 0 ? cz : cz + T;
        if (!elf) box(ax0 - (dz ? 0.08 : 0), by, az0 - (dx ? 0.08 : 0), ax1 + (dz ? 0.08 : 0), by + 0.5, az1 + (dx ? 0.08 : 0), FOOT, 1, air);
        const b0 = elf ? by : by + 0.5;
        if (win) {
          box(ax0, b0, az0, ax1, by + 1.25, az1, BODY, 1, air);
          box(ax0, by + 2.15, az0, ax1, H1 + by - 0.3, az1, BODY, 1, air);
          box(ax0 - (dz ? 0.04 : 0), by + 1.2, az0 - (dx ? 0.04 : 0), ax1 + (dz ? 0.04 : 0), by + 1.3, az1 + (dx ? 0.04 : 0), POST, 1, air);   // sill
        } else box(ax0, b0, az0, ax1, H1 + by - 0.3, az1, BODY, 1, air);
        box(ax0 - (dz ? 0.06 : 0), by + H1 - 0.3, az0 - (dx ? 0.06 : 0), ax1 + (dz ? 0.06 : 0), by + H1, az1 + (dx ? 0.06 : 0), BEAM, 1, air);
      }
      if (win) {
        // two shutters folded open, painted, on the outer face
        const [dx, dz] = list[0], side = (x + z) % 2 ? 1 : -1, col = [[0.55, 0.9, 0.6], [0.55, 0.7, 1.05], [1.05, 0.6, 0.5]][(x * 3 + z) % 3];
        const SH = ['cloth', 0.6, col];
        for (const s2 of [-1, 1]) {
          if (dx) { const zz = cz + side * (T + 0.03); box(cx + s2 * 0.45 - 0.22, by + 1.3, zz - 0.03, cx + s2 * 0.45 + 0.22, by + 2.1, zz + 0.03, SH, 1, air); }
          else { const xx = cx + side * (T + 0.03); box(xx - 0.03, by + 1.3, cz + s2 * 0.45 - 0.22, xx + 0.03, by + 2.1, cz + s2 * 0.45 + 0.22, SH, 1, air); }
        }
      }
      // the post (elves: a living trunk, wider at the foot)
      const pw = elf ? 0.42 : 0.34;
      if (elf) box(cx - pw - 0.12, by, cz - pw - 0.12, cx + pw + 0.12, by + 0.5, cz + pw + 0.12, POST, 1, air);
      box(cx - pw, by + (elf ? 0 : 0.5), cz - pw, cx + pw, by + H1 + 0.12, cz + pw, POST, 1, air);
      // elves: leaves on top of the living wall
      if (elf && ((x + z * 3) % 2 === 0)) box(cx - 0.7, by + H1 - 0.1, cz - 0.7, cx + 0.7, by + H1 + 0.55, cz + 0.7, ['moss', 1.2, [0.9, 1.15, 0.8]], 1.1, air);
    }
    const marketIds = new Set((mirror.rooms || []).filter(r => r.kind === 'market').map(r => r.id));
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const c = idx(x, y, z), m = g.mat[c];
      if (!m) { stairs(x, y, z, c); continue; }
      if (m === M.TIMBER || m === M.LIVEWOOD) { builtWall(x, y, z, c, m); continue; }
      const natural = m !== M.WALL && m !== M.TIMBER && m !== M.ROOF && m !== M.LIVEWOOD;
      const roof = m === M.ROOF, thin = v => { if (roof) { const cx = Math.round(v[0] / TILE), cz = Math.round(v[2] / TILE); v[1] = y * LEVEL + 0.35 + Math.min(3, ridge(cx, cz)) * 1.35; } return v; };
      const look = LOOK[m] || LOOK[M.STONE];
      const y1 = y + 1;
      // top face
      const above = y1 < H ? idx(x, y1, z) : -1;
      const topOpen = y1 >= H || !g.mat[above] || g.mat[above] === M.TIMBER || g.mat[above] === M.LIVEWOOD;
      const cs = [corner(x, y1, z, natural), corner(x + 1, y1, z, natural), corner(x + 1, y1, z + 1, natural), corner(x, y1, z + 1, natural)].map(thin);
      const uvTop = cs.map(v => [v[0], v[2]]);
      if (topOpen) {
        let tl = look;
        const market = above >= 0 && g.room[above] && marketIds.has(g.room[above]);   // a market square is paved
        const snowy = winter && g.top[z * W + x] === y && !(above >= 0 && g.flags[above] & (FL.ROAD | FL.ASH));
        if (snowy && roof) tl = [roofLook[0], roofLook[1], roofLook[2].map(v => v * 0.45 + 0.75)];
        else if (snowy && (natural || (above >= 0 && g.flags[above] & FL.GRASS))) tl = SNOW;
        else if (roof) tl = roofLook;
        else if (above >= 0 && g.top[z * W + x] > y + 1 && (g.flags[above] & FL.GRASS || m === M.SOIL || m === M.SAND)) tl = mirror.race === 'dwarf' ? FLOOR : PLANKS;
        else if (above >= 0 && !natural) tl = look;
        else if (above >= 0 && g.room[above] && g.top[z * W + x] > y + 1 && (m === M.SOIL || m === M.SAND)) tl = PLANKS;
        else if (market) tl = ROAD;
        else if (above >= 0) { const fl = g.flags[above]; const under = g.top[z * W + x] > y + 1; if (fl & FL.ROAD) tl = ROAD; else if (fl & FL.ASH) tl = ASH; else if (fl & FL.GRASS) tl = GRASS; else if (m !== M.SOIL && m !== M.SAND) tl = g.room[above] ? FLOOR : under || y < GROUND ? DUG : look; }
        // corner shade: darker where the next level up is solid round the corner
        const ao = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => { let n = 0; if (solid(x + (sx > 0 ? 1 : -1), y1, z)) n++; if (solid(x, y1, z + (sz > 0 ? 1 : -1))) n++; if (solid(x + (sx > 0 ? 1 : -1), y1, z + (sz > 0 ? 1 : -1))) n++; return 1 - n * 0.14; });
        // the order of corners above is (−x−z, +x−z, +x+z, −x+z); flip winding so the top faces up
        let jit = 0.9 + hash3(x, y, z + 11) * 0.2;
        if (tl === GRASS) jit *= 0.86 + 0.28 * (0.5 + 0.5 * Math.sin(x * 0.37 + z * 0.21) * Math.cos(z * 0.29 - x * 0.13));
        quad(main, [cs[0], cs[3], cs[2], cs[1]], [0, 1, 0], tl, [uvTop[0], uvTop[3], uvTop[2], uvTop[1]], jit, above, [ao[0], ao[3], ao[2], ao[1]]);
      } else {
        // the section face (only drawn when this is the level being looked at): darker, so it reads as cut rock
        const plain = m === M.STONE || m === M.DARK || m === M.SOIL || m === M.SAND || m === M.WALL;
        quad(cap, [cs[0], cs[3], cs[2], cs[1]], [0, 1, 0], plain ? CAP : look, [uvTop[0], uvTop[3], uvTop[2], uvTop[1]], plain ? 1.55 : 1.7, -1);
      }
      // sides toward open cells (and the map's outer edge: the diorama's cut showing the layers)
      for (let k = 0; k < 4; k++) {
        const [dx, dz] = CARD[k], nx = x + dx, nz = z + dz;
        const edge = !inMap(nx, nz);
        if (!edge && g.mat[idx(nx, y, nz)]) continue;
        if (roof && !edge && g.mat[idx(nx, y - 1, nz)] === 0) { /* an overhang edge over open air: still drawn, thin */ }
        const air = edge ? -1 : idx(nx, y, nz);
        let a, b;   // the edge's two corners, so the face looks outward
        if (dx === 1) { a = [x + 1, z + 1]; b = [x + 1, z]; } else if (dx === -1) { a = [x, z]; b = [x, z + 1]; } else if (dz === 1) { a = [x, z + 1]; b = [x + 1, z + 1]; } else { a = [x + 1, z]; b = [x, z]; }
        const q = [corner(a[0], y, a[1], natural), corner(b[0], y, b[1], natural), thin(corner(b[0], y1, b[1], natural)), thin(corner(a[0], y1, a[1], natural))];
        const along = dx !== 0 ? 2 : 0;
        const uvs = q.map(v => [v[along] * (dx + dz), v[1]]);
        const sl = (above >= 0 && g.flags[above] & FL.GRASS && m === M.SOIL) ? look : look;
        quad(main, q, [dx, 0, dz], sl, uvs, edge ? 0.62 / 0.44 * 0.8 : 1, air, [0.78, 0.78, 1, 1]);
      }
    }
    function ramp(x, yy, z, c) {
      const k = rampDir(g, c); if (k < 0) return;
      const [dx, dz] = CARD[k];
      const below = g.mat[c - LAYER];
      const look = g.flags[c] & FL.GRASS ? GRASS : (LOOK[below] || LOOK[M.STONE]);
      const lo = yy * LEVEL + 0.02, hi = (yy + 1) * LEVEL;
      const X0 = x * TILE, X1 = (x + 1) * TILE, Z0 = z * TILE, Z1 = (z + 1) * TILE;
      // the slope rises toward (dx, dz); corners low on the far side, high on the near side
      const hAt = (px, pz) => { const t = dx ? (dx > 0 ? (px - X0) / TILE : (X1 - px) / TILE) : (dz > 0 ? (pz - Z0) / TILE : (Z1 - pz) / TILE); return lo + (hi - lo) * t; };
      const cs = [[X0, 0, Z0], [X0, 0, Z1], [X1, 0, Z1], [X1, 0, Z0]].map(v => [v[0], hAt(v[0], v[2]), v[2]]);
      const n = new THREE.Vector3(-dx * LEVEL, TILE, -dz * LEVEL).normalize();
      quad(main, cs, [n.x, n.y, n.z], look, cs.map(v => [v[0], v[2] + v[1] * 0.6]), 1, c, [0.9, 0.9, 1, 1]);
      // the two triangles at its sides (as thin quads)
      for (const s of [-1, 1]) {
        const ax = dx ? null : (s < 0 ? X0 : X1), az = dz ? null : (s < 0 ? Z0 : Z1);
        let p0, p1, p2;
        if (dx) { const zz = s < 0 ? Z0 : Z1; const xl = dx > 0 ? X0 : X1, xh = dx > 0 ? X1 : X0; p0 = [xl, lo, zz]; p1 = [xh, lo, zz]; p2 = [xh, hi, zz]; }
        else { const xx = s < 0 ? X0 : X1; const zl = dz > 0 ? Z0 : Z1, zh = dz > 0 ? Z1 : Z0; p0 = [xx, lo, zl]; p1 = [xx, lo, zh]; p2 = [xx, hi, zh]; }
        const nn = dx ? [0, 0, s] : [s, 0, 0];
        const tri = (s > 0) === !!(dx ? dx > 0 : dz < 0) ? [p0, p2, p1, p1] : [p0, p1, p2, p2];
        quad(main, tri, nn, LOOK[below] || LOOK[M.STONE], tri.map(v => [v[0] + v[2], v[1]]), 0.9, c);
        void ax; void az;
      }
    }
    function stairs(x, yy, z, c) {
      if (!(g.flags[c] & FL.STAIRS) || yy + 1 >= H || !(g.flags[c + LAYER] & FL.STAIRS)) return;
      // six steps rising round the tile (a short spiral), dressed stone
      const look = LOOK[M.WALL];
      const cx = x * TILE + 1, cz = z * TILE + 1;
      for (let s = 0; s < 6; s++) {
        const a0 = (s / 6) * Math.PI * 2, a1 = ((s + 1) / 6) * Math.PI * 2, h = yy * LEVEL + (s + 1) * (LEVEL / 6);
        const p = (a, r) => [cx + Math.cos(a) * r, h, cz + Math.sin(a) * r];
        const cs = [p(a0, 0.12), p(a0, 0.98), p(a1, 0.98), p(a1, 0.12)];
        quad(main, [cs[0], cs[3], cs[2], cs[1]], [0, 1, 0], look, cs.map(v => [v[0], v[2]]), 1.1, c);
        const lo = h - LEVEL / 6, rim = [[...p(a0, 0.98)], [...p(a1, 0.98)]];
        quad(main, [[rim[0][0], lo, rim[0][2]], [rim[1][0], lo, rim[1][2]], rim[1], rim[0]], [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)], look, [[0, lo], [0.6, lo], [0.6, h], [0, h]], 0.9, c);
        const front = [p(a1, 0.12), p(a1, 0.98)];
        quad(main, [[front[0][0], lo, front[0][2]], [front[1][0], lo, front[1][2]], front[1], front[0]], [-Math.sin(a1), 0, Math.cos(a1)], look, [[0, lo], [1, lo], [1, h], [0, h]], 0.75, c);
      }
    }
    const make = (arr) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr[0], 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(arr[1], 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(arr[2], 2));
      geo.setAttribute('tile', new THREE.Float32BufferAttribute(arr[3], 4));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(arr[4], 3));
      geo.setAttribute('bake', new THREE.Float32BufferAttribute(arr[5], 3));
      geo.computeBoundingSphere();
      return geo;
    };
    const L = levels[y] ||= {};
    for (const [key, arr] of [['main', main], ['cap', cap]]) {
      if (L[key]) { group.remove(L[key]); L[key].geometry.dispose(); }
      const mesh = new THREE.Mesh(make(arr), material);
      mesh.customDepthMaterial = depth; mesh.castShadow = key === 'main'; mesh.receiveShadow = true;
      mesh.name = `level ${y} ${key}`; mesh.userData.level = y;
      group.add(mesh); L[key] = mesh; L[key + 'Air'] = Int32Array.from(arr[6]);
    }
    showLevels();
  }
  function rebakeLevel(y) {
    const L = levels[y]; if (!L) return;
    for (const key of ['main', 'cap']) {
      const mesh = L[key], air = L[key + 'Air'], bake = mesh.geometry.getAttribute('bake');
      for (let i = 0; i < air.length; i++) { const a = air[i]; if (a >= 0) bake.setXYZ(i, light[a * 3], light[a * 3 + 1], light[a * 3 + 2]); }
      bake.needsUpdate = true;
    }
  }
  function showLevels() {
    for (let y = 0; y < H; y++) { const L = levels[y]; if (!L) continue; L.main.visible = y <= view; L.cap.visible = y === view && view < H - 1; }
  }
  const api = {
    group, material, U, levels,
    get view() { return view; },
    setLevel(L) { view = Math.max(0, Math.min(H - 1, L)); U.uCut.value = view >= H - 1 ? 1e4 : view * LEVEL + 1.7; showLevels(); },
    cutY() { return U.uCut.value; },
    update(force = false) {
      if (!mirror.g) return;
      let relit = false;
      if (mirror.season !== lastSeason) { lastSeason = mirror.season; force = true; }
      if (mirror.itemsDirty || mirror.lavaMoved || force) { computeLight(); relit = true; mirror.lavaMoved = false; }
      if (force) { for (let y = 0; y < H; y++) mirror.dirtyLevels.add(y); for (const L of levels) if (L) for (const k of ["main", "cap"]) { group.remove(L[k]); L[k].geometry.dispose(); } levels.length = 0; }
      const list = [...mirror.dirtyLevels]; mirror.dirtyLevels.clear();
      for (const y of list) buildLevel(y);
      if (relit) for (let y = 0; y < H; y++) if (!list.includes(y)) rebakeLevel(y);
    },
    lightAt(c) { return [light[c * 3], light[c * 3 + 1], light[c * 3 + 2]]; },
    rect, art,
  };
  return api;
}
export const _ = { GROUND, TILE };
