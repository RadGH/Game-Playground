// Splat Town — the town: House Kit streets and landmarks, Tree Kit trees, grass, all turned into splats.
//
//   const W = await buildTown({ cell, viewDir, onProgress })
//   W.objects   [THREE.Points]   one per house chunk / tree / grass patch (each culls on its own)
//   W.walk      the walk map: blocked(x, z), path(from, to) (A* on a 0.5 m grid), push(x, z, r) (slide out of walls)
//   W.spots     places villagers like to stand (doors, the square)
//   W.built     the House Kit's houses / markets / roads / boxes (the Schedule Kit's lots + anchors come from these)
//   W.trunks    tree trunks as circles { x, z, r }
//   W.stats     { splats, houses, trees, grass }
//
// Everything is built from the kits' own data — nothing here draws a house or a tree by hand:
//   houses → housekit createHouseKit().build(): its one painted atlas is read back and each splat takes the colour
//            under it (the same tile + repeat rule as the kit's shader);
//   trees  → treekit storyPlan() + buildStoryTree(): the bark mesh becomes splats; the leaf clumps of the plan become
//            lumpy balls of splats in the species' own leaf colours (the kit's tufts are camera-facing cards — a card
//            makes a flat square of splats, a ball makes a crown).
import * as THREE from 'three';
import { createHouseKit } from '../../housekit/js/housekit.js';
import { buildStoryTree } from '../../treekit/js/build.js';
import { SplatBuf, sampleTriangles, sampleBall, rngOf, texel, densityFor } from './splats.js';
import { worldMats } from './shade.js';

export const BOUNDS = { x0: -72, x1: 84, z0: -56, z1: 56 };
export const SQUARE = { x0: 30, x1: 50, z0: -9, z1: 9 };          // the market square (cobbles in the ground shader)
const STREETS = [
  { from: [-46, 0], to: [30, 0], width: 6, seed: 4 },
  { from: [40, -46], to: [40, -10], width: 5, seed: 9, sides: 'both' },
];

export const TOWN = {
  seed: 12, culture: 'vale-town',
  streets: STREETS,
  houses: [
    { kind: 'inn', at: [58, -2], facing: Math.PI / 2, cells: [4, 3], storeys: 2, door: 2 },
    { kind: 'chapel', at: [40, 20], facing: 0 },
    { kind: 'smithy', at: [26, -17], facing: Math.PI, cells: [3, 2] },
    { kind: 'stable', at: [58, 18], facing: Math.PI / 2 },
  ],
  props: [
    { kind: 'fountain', at: [40, 0] },
    { kind: 'stall', at: [34, -6], facing: 0.2 }, { kind: 'stall-green', at: [46, -6], facing: -0.2 },
    { kind: 'stall', at: [34, 6.5], facing: Math.PI - 0.2 }, { kind: 'cart', at: [48, 6], facing: 1.2 },
    { kind: 'bench', at: [36, 3.5], facing: Math.PI / 2 }, { kind: 'barrel', at: [50, -5] }, { kind: 'crate', at: [50.8, -4.2] },
    { kind: 'lantern', at: [31, -8.5] }, { kind: 'lantern', at: [49, 8.5] },
  ],
};

// trees: ring round the town, some in yards; [species, height m]
const TREE_KINDS = [['oak', 13], ['maple', 12], ['beech', 14], ['apple', 6.5], ['cherry', 6], ['pear', 6.5], ['birch', 12], ['blossom_tree', 7], ['shrub', 1.8], ['lilac', 3]];

const yield_ = () => new Promise(r => setTimeout(r, 0));

export async function buildTown({ cell, viewDir, quality = 'medium', grass = true, onProgress = () => {} }) {
  const density = densityFor(cell);
  const V = viewDir.clone().normalize();
  const keep = (nx, ny, nz) => nx * V.x + ny * V.y + nz * V.z > -0.12;   // the camera never turns: back faces never show
  const objects = [], stats = { splats: 0, houses: 0, trees: 0, grass: 0 };
  const add = (buf, name) => {
    if (!buf.count) return null;
    const p = pointsOf(buf.arrays(), name); objects.push(p); stats.splats += buf.count; return p;
  };

  // ---------------------------------------------------------------- houses (House Kit)
  onProgress(0.02, 'Building the houses');
  const hk = await createHouseKit({ quality });
  const town = hk.build(TOWN, { chunk: 20, shadows: false });
  stats.houses = town.stats.houses;
  const atlas = await atlasPixels(hk.kit.texture.image);
  const meshes = town.group.children;
  for (let mi = 0; mi < meshes.length; mi++) {
    const g = meshes[mi].geometry;
    const UV = g.attributes.uv.array, T = g.attributes.tile.array, C = g.attributes.color.array;
    const buf = new SplatBuf();
    const colour = (t, a, b, c) => {
      const v0 = t * 3, v1 = v0 + 1, v2 = v0 + 2;
      const u = UV[v0 * 2] * c + UV[v1 * 2] * a + UV[v2 * 2] * b, v = UV[v0 * 2 + 1] * c + UV[v1 * 2 + 1] * a + UV[v2 * 2 + 1] * b;
      // the kit's shader: each atlas square repeats on its own — tile.xy + fract(uv) · tile.zw
      const tx = T[v0 * 4] / 65535, ty = T[v0 * 4 + 1] / 65535, tw = T[v0 * 4 + 2] / 65535, th = T[v0 * 4 + 3] / 65535;
      const s = texel(atlas, tx + (u - Math.floor(u)) * tw, ty + (v - Math.floor(v)) * th);
      // the tint is a vertex colour, which three.js multiplies in LINEAR light: do the same, then back to sRGB (an sRGB
      // multiply made every tinted wall darker than the kit draws it — found comparing with the "3D models" mode)
      return [srgb(lin(s[0]) * C[v0 * 4] / 255), srgb(lin(s[1]) * C[v0 * 4 + 1] / 255), srgb(lin(s[2]) * C[v0 * 4 + 2] / 255), 1, 0, 0.82, 0];
    };
    sampleTriangles({ pos: g.attributes.position.array, nrm: g.attributes.normal.array }, density, buf, { seed: 100 + mi, keep, colour });
    add(buf, 'houses ' + mi);
    onProgress(0.02 + 0.4 * (mi + 1) / meshes.length, 'Building the houses');
    await yield_();
  }
  const boxes = town.boxes.slice();
  town.dispose();

  // ---------------------------------------------------------------- trees (Tree Kit)
  const leaves = await fetch(new URL('../../treekit/data/leaves.json', import.meta.url)).then(r => r.json());
  const rng = rngOf(31);
  const trees = [];
  const free = (x, z, r) => !boxes.some(b => nearBox(b, x, z, r)) && !onRoad(x, z, r) && !trees.some(t => Math.hypot(t.x - x, t.z - z) < r + t.r * 0.6)
    && !(x > SQUARE.x0 - 2 && x < SQUARE.x1 + 2 && z > SQUARE.z0 - 2 && z < SQUARE.z1 + 2);
  for (let tries = 0; trees.length < 46 && tries < 4000; tries++) {
    const x = BOUNDS.x0 + 4 + rng() * (BOUNDS.x1 - BOUNDS.x0 - 8), z = BOUNDS.z0 + 4 + rng() * (BOUNDS.z1 - BOUNDS.z0 - 8);
    const edge = Math.min(x - BOUNDS.x0, BOUNDS.x1 - x, z - BOUNDS.z0, BOUNDS.z1 - z);
    // big trees out by the edge, fruit trees and bushes nearer the houses
    const kinds = edge < 16 ? TREE_KINDS.slice(0, 3).concat([TREE_KINDS[6]]) : TREE_KINDS.slice(3);
    const [id, h0] = kinds[Math.floor(rng() * kinds.length)];
    const h = h0 * (0.85 + rng() * 0.3), r = Math.max(1.2, h * 0.28);
    if (!free(x, z, r)) continue;
    trees.push({ id, x, z, h, r, seed: 1 + Math.floor(rng() * 50) });
  }
  const trunks = [];
  for (let i = 0; i < trees.length; i++) {
    const T = trees[i];
    const buf = new SplatBuf();
    const trunkR = treeSplats(T, buf, density, keep, leaves);
    trunks.push({ x: T.x, z: T.z, r: trunkR + 0.25 });
    add(buf, 'tree ' + T.id);
    if (i % 3 === 2) { onProgress(0.42 + 0.33 * (i + 1) / trees.length, 'Growing the trees'); await yield_(); }
  }
  stats.trees = trees.length;

  // ---------------------------------------------------------------- grass (blades of splats, swaying)
  if (grass) {
    const P = 16;
    for (let gx = BOUNDS.x0; gx < BOUNDS.x1; gx += P) {
      for (let gz = BOUNDS.z0; gz < BOUNDS.z1; gz += P) {
        const buf = new SplatBuf();
        grassPatch(buf, gx, gz, P, cell, (x, z) => !onRoad(x, z, 0.5) && !boxes.some(b => nearBox(b, x, z, 0.1)) && !trunks.some(t => Math.hypot(t.x - x, t.z - z) < t.r)
          && !(x > SQUARE.x0 && x < SQUARE.x1 && z > SQUARE.z0 && z < SQUARE.z1));
        stats.grass += buf.count;
        add(buf, 'grass');
      }
      onProgress(0.75 + 0.2 * (gx - BOUNDS.x0) / (BOUNDS.x1 - BOUNDS.x0), 'Planting the grass');
      await yield_();
    }
  }

  onProgress(0.97, 'Laying out the paths');
  const walk = walkMap(boxes, trunks);
  const doors = town.houses.map(h => h.door).filter(Boolean);
  const spots = [...doors.map(d => [d[0], d[1]]), [36, -2], [44, 3], [40, -5], [34, 2], [0, 1.5], [-20, -1], [15, 1]].filter(([x, z]) => !walk.blocked(x, z));
  // the houses, markets and roads as the House Kit planned them: the Schedule Kit reads its lots and anchors from these
  const built = { houses: town.houses, markets: town.markets, roads: town.roads, boxes };
  return { objects, walk, spots, stats, boxes, trees, trunks, built, smoke: town.smoke };
}

// ---------------------------------------------------------------- helpers
const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const srgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
function pointsOf(A, name) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(A.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(A.normal, 3, true));
  g.setAttribute('aAlb', new THREE.BufferAttribute(A.albedo, 3, true));
  g.setAttribute('aMat', new THREE.BufferAttribute(A.material, 3, true));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 0.4;                                  // leaves sway a little past their resting place
  const p = new THREE.Points(g, worldMats.main);
  p.name = name; p.userData.shadowMat = worldMats.shadow; p.matrixAutoUpdate = false;
  return p;
}

async function atlasPixels(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}

function onRoad(x, z, pad = 0) {
  for (const s of STREETS) {
    const [ax, az] = s.from, [bx, bz] = s.to, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < s.width / 2 + pad) return true;
  }
  return false;
}
function nearBox(b, x, z, r) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ox = x - b.at[0], oz = z - b.at[1];
  const lx = ox * c - oz * s, lz = ox * s + oz * c;
  return Math.abs(lx) <= b.w / 2 + r && Math.abs(lz) <= b.d / 2 + r;
}

/** One tree's splats: the bark mesh, then a lumpy ball per leaf clump. Returns the trunk radius in metres. */
function treeSplats(T, buf, density, keep, leaves) {
  const tree = buildStoryTree(T.id, { seed: T.seed, lod: 1 });
  const plan = tree.plan;
  const k = T.h / tree.height, S = plan.S;
  const rot = new THREE.Matrix4().makeRotationY(T.seed * 1.7);
  const M = new THREE.Matrix4().makeTranslation(T.x, 0, T.z).multiply(rot).multiply(new THREE.Matrix4().makeScale(k, k, k));
  const e = M.elements;
  // bark: the kit's tint × a bark brown, a little grain per splat
  const g = tree.bark, C = g.attributes.color.array, rb = rngOf(T.seed * 13);
  sampleTriangles({ pos: g.attributes.position.array, nrm: g.attributes.normal.array, index: g.index.array }, density, buf, {
    seed: T.seed, matrix: e, keep,
    colour: (t, a, b, c, i0) => { const n = 0.78 + rb() * 0.32; return [C[i0 * 3] * 0.26 * n, C[i0 * 3 + 1] * 0.26 * n, C[i0 * 3 + 2] * 0.26 * n, 1, 0, 0.9, 0]; },
  });
  // leaves: each clump a ball; splats inside another clump are hidden, so never made
  const pal = (leaves.tufts[S.leaves?.picture || plan.sp?.leaves?.picture] || leaves.tufts.leaf).palette.map(c => c.map(x => x / 255));
  const tint = plan.sp?.leaves?.tint || [1, 1, 1];
  const world = plan.clumps.map(cl => {
    const p = new THREE.Vector3(cl.c.x, cl.c.y, cl.c.z).applyMatrix4(M);
    return { x: p.x, y: p.y, z: p.z, r: cl.r * k, tk: cl.tk || [1, 1, 1] };
  });
  const can = plan.canopy ? new THREE.Vector3(plan.canopy.c.x, plan.canopy.c.y, plan.canopy.c.z).applyMatrix4(M) : new THREE.Vector3(T.x, T.h * 0.6, T.z);
  const canR = (plan.canopy?.R || 4) * k, canH = (plan.canopy?.H || 4) * k;
  const rl = rngOf(T.seed * 7 + 3);
  world.forEach((cl, ci) => {
    const bump = (dx, dy, dz) => 0.86 + 0.2 * (0.5 + 0.5 * Math.sin(dx * 5.1 + ci) * Math.sin(dy * 4.3 + ci * 2) * Math.sin(dz * 4.7 + ci * 3));
    sampleBall(cl.x, cl.y, cl.z, cl.r, density, buf, {
      seed: T.seed * 31 + ci, keep, bump, squash: 0.9,
      inside: (x, y, z) => world.some((o, oi) => oi !== ci && (x - o.x) ** 2 + (y - o.y) ** 2 + (z - o.z) ** 2 < (o.r * 0.84) ** 2),
      lean: (x, y, z) => { const d = new THREE.Vector3(x - can.x, (y - can.y) * 0.6, z - can.z).normalize(); return [d.x, d.y + 0.3, d.z]; },
      colour: (x, y, z) => {
        // the kit's canopy shade: darker inside and underneath, lighter on the upper rim, each clump its own tint
        const up = Math.max(-1, Math.min(1, (y - can.y) / Math.max(1, canH))), out = Math.min(1.2, Math.hypot(x - T.x, z - T.z) / Math.max(1, canR));
        let s = 0.74 + 0.28 * up + 0.16 * out;
        const leafy = rl();
        if (leafy < 0.18) s *= 0.72;                               // a gap between leaves: darker pixel
        else if (leafy > 0.93) s *= 1.18;                           // a leaf catching the light
        const p = pal[Math.floor(rl() * pal.length)];
        return [p[0] * tint[0] * s * cl.tk[0], p[1] * tint[1] * s * cl.tk[1], p[2] * tint[2] * s * cl.tk[2], 0.85, 0.35 + 0.65 * Math.min(1, (y) / Math.max(1, T.h))];
      },
    });
  });
  return (S.rB || 0.5) * k;
}

/** Grass blades: short columns of splats leaning a little, dark at the root, bright at the tip; tips sway. */
function grassPatch(buf, x0, z0, size, cell, ok) {
  const rng = rngOf((x0 * 73856093) ^ (z0 * 19349663));
  const n = Math.round(size * size * 2.2);                           // tufts per patch
  for (let i = 0; i < n; i++) {
    const x = x0 + rng() * size, z = z0 + rng() * size;
    if (!ok(x, z)) continue;
    const blades = 2 + Math.floor(rng() * 4), hue = rng();
    for (let b = 0; b < blades; b++) {
      const bx = x + (rng() - 0.5) * 0.25, bz = z + (rng() - 0.5) * 0.25;
      const h = 0.12 + rng() * 0.22, lx = (rng() - 0.5) * 0.12, lz = (rng() - 0.5) * 0.12;
      const steps = Math.max(2, Math.ceil(h / (cell * 0.7)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const r = (0.18 + 0.14 * t + hue * 0.06), g = (0.28 + 0.2 * t + hue * 0.05), bl = 0.08 + 0.06 * t;
        buf.push(bx + lx * t * t, h * t, bz + lz * t * t, lx * 2, 1, lz * 2, r, g, bl, 0, 0.9, t * 0.9);
      }
    }
  }
}

/** The walk map: a 0.5 m grid of blocked cells (house and prop boxes, tree trunks, the edge), A* and wall sliding. */
export function walkMap(boxes, trunks, R = 0.35) {
  const G = 0.5, W = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / G), H = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / G);
  const grid = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = BOUNDS.x0 + (i + 0.5) * G, z = BOUNDS.z0 + (j + 0.5) * G;
    if (i < 2 || j < 2 || i >= W - 2 || j >= H - 2) { grid[j * W + i] = 1; continue; }
    if (boxes.some(b => nearBox(b, x, z, R))) grid[j * W + i] = 1;
    else if (trunks.some(t => Math.hypot(t.x - x, t.z - z) < t.r + R)) grid[j * W + i] = 1;
  }
  const cellOf = (x, z) => [Math.floor((x - BOUNDS.x0) / G), Math.floor((z - BOUNDS.z0) / G)];
  const blockedCell = (i, j) => i < 0 || j < 0 || i >= W || j >= H || grid[j * W + i] === 1;
  const blocked = (x, z) => { const [i, j] = cellOf(x, z); return blockedCell(i, j); };
  const centre = (i, j) => [BOUNDS.x0 + (i + 0.5) * G, BOUNDS.z0 + (j + 0.5) * G];

  /** nearest open cell to (x, z), searching outward */
  function nearestOpen(x, z) {
    const [ci, cj] = cellOf(x, z);
    for (let r = 0; r < 40; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      if (!blockedCell(ci + di, cj + dj)) return [ci + di, cj + dj];
    }
    return null;
  }
  /** can you walk straight from a to b? (the grid along the line) */
  function clear(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / (G * 0.5));
    for (let s = 0; s <= n; s++) if (blocked(ax + (bx - ax) * s / n, az + (bz - az) * s / n)) return false;
    return true;
  }
  /** A* from a to b → [[x, z]…] with corners cut where the way is clear; null when there is no way */
  function path(a, b) {
    const s = blocked(a[0], a[1]) ? nearestOpen(a[0], a[1]) : cellOf(a[0], a[1]);
    const g0 = nearestOpen(b[0], b[1]);
    if (!s || !g0) return null;
    const goal = g0[1] * W + g0[0], start = s[1] * W + s[0];
    const cost = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), shut = new Uint8Array(W * H);
    const heap = [[0, start]]; cost[start] = 0;
    const hx = g0[0], hz = g0[1];
    const pushH = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const popH = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    let steps = 0;
    while (heap.length && steps++ < 60000) {
      const [, k] = popH();
      if (shut[k]) continue; shut[k] = 1;
      if (k === goal) break;
      const i = k % W, j = (k / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (blockedCell(ni, nj)) continue;
        if (di && dj && (blockedCell(i + di, j) || blockedCell(i, j + dj))) continue;    // no squeezing past a corner
        const nk = nj * W + ni, c = cost[k] + (di && dj ? 1.4142 : 1);
        if (c < cost[nk]) { cost[nk] = c; from[nk] = k; pushH(c + Math.hypot(ni - hx, nj - hz), nk); }
      }
    }
    if (from[goal] < 0 && goal !== start) return null;
    const cells = [];
    for (let k = goal; k >= 0 && k !== start; k = from[k]) cells.push(centre(k % W, (k / W) | 0));
    cells.reverse();
    if (!blocked(b[0], b[1])) cells[cells.length - 1] = [b[0], b[1]];
    // cut corners: keep a point only when the next one can't be seen from the last kept one
    const out = []; let at = a;
    for (let i = 0; i < cells.length; i++) {
      const nx = cells[i + 1];
      if (!nx || !clear(at[0], at[1], nx[0], nx[1])) { out.push(cells[i]); at = cells[i]; }
    }
    return out;
  }
  /** slide a walker of radius r out of every box and trunk it overlaps */
  function push(x, z, r = R) {
    for (const b of boxes) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ox = x - b.at[0], oz = z - b.at[1];
      const lx = ox * c - oz * s, lz = ox * s + oz * c, hw = b.w / 2 + r, hd = b.d / 2 + r;
      if (Math.abs(lx) >= hw || Math.abs(lz) >= hd) continue;
      let nx = lx, nz = lz;
      if (hw - Math.abs(lx) < hd - Math.abs(lz)) nx = Math.sign(lx || 1) * hw; else nz = Math.sign(lz || 1) * hd;
      x = b.at[0] + nx * c + nz * s; z = b.at[1] - nx * s + nz * c;
    }
    for (const t of trunks) {
      const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz), m = t.r + r * 0.6;
      if (d < m && d > 1e-4) { x = t.x + dx / d * m; z = t.z + dz / d * m; }
    }
    x = Math.max(BOUNDS.x0 + 1.2, Math.min(BOUNDS.x1 - 1.2, x)); z = Math.max(BOUNDS.z0 + 1.2, Math.min(BOUNDS.z1 - 1.2, z));
    return [x, z];
  }
  return { blocked, path, push, clear, grid, W, H, G };
}
