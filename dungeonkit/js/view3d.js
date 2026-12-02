// Dungeon Kit — the 3D review view of a populated dungeon. Browser only.
//
//   const view = createDungeonView(canvas, { onPick(roomId), quality })
//   await view.setPlan(plan, purposes)   builds every level from the plan's grid (walls only where floor meets rock)
//   view.setLevel(n | 'all')  view.setCutaway(bool)  view.setLighting('torch' | 'day')  view.setLayers({ monsters, … })
//   view.focus(roomId)  view.frameAll()  view.render(session?)  view.stats  view.dispose()
//
// Look: the House Kit's painted atlas for stone, plank, iron and cloth (walls, floors, columns, doors, furniture,
// chests), Biome Kit rocks, bones, crystals and fungus, Tree Kit trees outdoors. Light: every torch, brazier, candle,
// glowcap, crystal and lava pool is baked into the stone once (per vertex, with a line-of-sight test on the tile grid
// so light never leaks through rock), and the nearest eight are also real lights from one fixed pool that is moved,
// never added or removed (lessons rule 29). Flames and glows are one point cloud each.
// Cutaway (default) stops walls, columns and frames at 3.2 m so a top-down camera sees into every room; full height
// raises them to the plan's ceiling. Markers (encounters, traps, boss events, objectives) are flat floor rings and
// zones — they mark where things are, they do not stand in for monsters.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadHouseKit, atlasMaterial } from '../../housekit/js/build.js';
import { CODE, TILE, regionMap, heightAt, tileOf, noise2, hashText, rngOf } from './grid.js';
import { propParts, place } from './props.js';

const CUT = 3.2;
const ROLE_COLOR = { boss: '#ff4d5e', leader: '#ff9a3c', brute: '#e8664a', melee: '#e65a5a', ranged: '#f2c94c', caster: '#b67cff', skirmisher: '#5fd0c0', minion: '#c9a0a0' };
// Biome Kit pieces: the size wanted (metres, along the kind's own measure)
const BIOME_SIZE = {
  bone_scatter: 1, beast_skull: 0.7, ribcage: 1.6, scree_patch: 2.6, rock_cluster: 2.2, mossy_boulder: 2.4, rock_spire: 3.4,
  crystal_cluster: 1.3, giant_crystal: 4.6, mushroom_cluster: 0.7, glow_mushroom: 0.8, giant_mushroom: 4.2, broken_column: 2.4,
  gravestone: 1.2, rune_stone: 1.3, skull_totem: 0.9, obsidian_shard: 1.6, lava_rock: 1.6, cliff_chunk: 3.6, standing_stone: 3.2,
};

export function createDungeonView(canvas, { onPick = () => {}, quality = 'medium' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'low' ? 1.25 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 2000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.maxPolarAngle = 1.42;
  controls.minDistance = 6;
  controls.maxDistance = 600;
  controls.screenSpacePanning = false;
  const hemi = new THREE.HemisphereLight('#9fb0d0', '#3a3028', 1.2);
  const sun = new THREE.DirectionalLight('#ffe6c4', 0.5);
  sun.position.set(-60, 120, 40);
  scene.add(hemi, sun, sun.target);
  const pool = Array.from({ length: 8 }, () => { const light = new THREE.PointLight('#ffb36b', 0, 14, 1.6); scene.add(light); return light; });
  const bakeUniform = { value: 1 };
  const world = new THREE.Group();
  scene.add(world);
  let kit = null, material = null, plan = null, levelGroups = new Map(), disposables = [], markers = new Map(), flames = null, glows = null;
  let lightList = [], level = 'all', cutaway = true, lighting = 'torch', layers = { monsters: true, traps: true, events: true, objectives: true };
  let anim = null, poolTimer = 0, hero = null;
  const stats = { triangles: 0, meshes: 0, props: 0, lights: 0, buildMs: 0 };

  // ------------------------------------------------------------ material: the House Kit atlas + baked light
  function makeMaterial() {
    const size = kit.texture.image?.width ?? kit.A.size;
    const mat = atlasMaterial(kit.texture, size, kit.A);
    const base = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, r) => {
      base(shader, r);
      shader.uniforms.uBake = bakeUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 bake;\nvarying vec3 vBake;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvBake = bake;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBake;\nuniform float uBake;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vBake * uBake * diffuseColor.rgb;');
    };
    mat.customProgramCacheKey = () => 'dungeonkit-atlas-bake-v1';
    return mat;
  }

  // ------------------------------------------------------------ build
  async function setPlan(next, purposes) {
    const t0 = performance.now();
    clear();
    plan = next;
    if (!plan?.grid) return stats;
    kit ??= await loadHouseKit({ quality });
    material ??= makeMaterial();
    if (plan !== next) return stats;
    const grid = plan.grid, { cols, rows } = grid;
    const region = regionMap(grid);
    const style = { wall: 'ashlar-grey', floor: 'flagstones', trim: 'dressed', column: 'limestone', wallTint: '#b3ada2', floorTint: '#a39d92',
      outdoorFloor: 'soil', outdoorTint: '#8d8068', cliff: 'granite', fog: '#0d0f13', ...(plan.style ?? {}) };
    const look = { trim: style.trim, trimTint: '#cfc8bb', wall: style.wall, wallTint: style.wallTint };
    const cloth = { keep: '#7e2f2a', cavern: '#3e5a3a', lair: '#5a1f1c', catacombs: '#3d2f4a' }[plan.theme] ?? '#7e2f2a';
    scene.background = new THREE.Color(style.fog);
    hemi.color.set(style.fill ?? '#9fb0d0');
    scene.fog = new THREE.Fog(style.fog, 60, 420);
    const roomOfTile = t => { const v = region[t]; return v < 0 ? null : v < grid.rooms.length ? grid.rooms[v] : null; };
    const corridorOf = t => { const v = region[t]; return v >= grid.rooms.length ? grid.corridors[v - grid.rooms.length] : null; };
    const levelOfTile = t => roomOfTile(t)?.level ?? corridorOf(t)?.level ?? 1;
    const shapeOf = t => {
      const room = roomOfTile(t);
      if (room) return room.shape ?? 'rect';
      const c = corridorOf(t);
      if (!c) return 'rect';
      const a = grid.rooms.find(r => r.id === c.a), b = grid.rooms.find(r => r.id === c.b);
      if ((a.shape ?? 'rect') === 'outdoor' && (b.shape ?? 'rect') === 'outdoor') return 'outdoor';
      return (a.shape === 'rect' || b.shape === 'rect' || !a.shape || !b.shape) && !style.cave ? 'rect' : 'cave';
    };
    const stairOf = new Int16Array(cols * rows).fill(-1);
    grid.stairs.forEach((s, j) => { for (let k = s.tiles.z; k < s.tiles.z + s.tiles.h; k++) for (let i = s.tiles.x; i < s.tiles.x + s.tiles.w; i++) stairOf[k * cols + i] = j; });
    const pitOf = new Map();
    for (const f of grid.features.filter(f => f.kind === 'pit' || f.kind === 'chasm')) for (const t of f.cells ?? []) pitOf.set(t, f);
    const levels = new Map();
    const L = n => {
      if (!levels.has(n)) levels.set(n, { lower: [], upper: [], biome: [], trees: [], lava: [], water: [] });
      return levels.get(n);
    };
    const open = t => t >= 0 && grid.cells[t] !== CODE.ROCK;
    const floorish = c => c === CODE.FLOOR || c === CODE.GATE || c === CODE.SECRET;
    const tint = (hex, amount) => { const c = new THREE.Color(hex); c.multiplyScalar(amount); return `#${c.getHexString()}`; };
    const roomTint = new Map(grid.rooms.map(r => [r.id, 0.9 + (hashText(r.id) % 1000) / 1000 * 0.16]));

    // floors: runs along each row of the same height and look
    for (let k = 0; k < rows; k++) {
      let i = 0;
      while (i < cols) {
        const t = k * cols + i;
        if (!floorish(grid.cells[t]) || stairOf[t] >= 0) { i++; continue; }
        const y = grid.heights[t], shape = shapeOf(t), reg = region[t];
        let j = i + 1;
        void reg;
        const room = roomOfTile(t);
        const amount = room ? roomTint.get(room.id) : 0.86;
        const m = shape === 'outdoor' ? style.outdoorFloor : style.floor;
        const baseTint = shape === 'outdoor' ? style.outdoorTint : style.floorTint;
        L(levelOfTile(t)).lower.push({ s: 'box', w: (j - i) * TILE, h: 0.4, d: TILE, p: [(i + j) / 2 * TILE, y - 0.2, (k + 0.5) * TILE], r: [0, 0, 0], m, t: tint(baseTint, amount) });
        i = j;
      }
    }
    // ramps: one tilted slab each, with a kerb down each side
    for (const s of grid.stairs) {
      const [x0, z0, x1, z1] = s.rect, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const slope = s.sign * (s.y1 - s.y0) / s.len, angle = Math.atan(slope), ym = (s.y0 + s.y1) / 2;
      const length = Math.hypot(s.len, s.y1 - s.y0);
      const lv = L(Math.max(s.from, s.to));
      if (s.axis === 'x') lv.lower.push({ s: 'box', w: length, h: 0.4, d: z1 - z0, p: [cx, ym - 0.2, cz], r: [0, 0, angle], m: style.floor, t: tint(style.floorTint, 0.82) });
      else lv.lower.push({ s: 'box', w: x1 - x0, h: 0.4, d: length, p: [cx, ym - 0.2, cz], r: [-angle, 0, 0], m: style.floor, t: tint(style.floorTint, 0.82) });
      // steps cut across the slope every 1 m so it reads as stairs from above (proud of the slab: no shared plane)
      for (let a = 0.5; a < s.len; a += 1) {
        const c = (s.sign > 0 ? s.start : s.start - s.len) + a;
        const x = s.axis === 'x' ? c : cx, z = s.axis === 'x' ? cz : c;
        const y = ym + (c - (s.axis === 'x' ? cx : cz)) * slope;
        lv.lower.push({ s: 'box', w: s.axis === 'x' ? 0.08 : x1 - x0 - 0.2, h: 0.06, d: s.axis === 'x' ? z1 - z0 - 0.2 : 0.08, p: [x, y + 0.01, z], r: [0, 0, 0], m: style.trim, t: '#8c857a' });
      }
    }
    // pits: dark sides down, a bottom, and lava / water surfaces as their own meshes
    for (const [t, f] of pitOf) {
      const [x, z] = [(t % cols + 0.5) * TILE, (Math.floor(t / cols) + 0.5) * TILE];
      const y = grid.heights[t], depth = Math.min(f.depth ?? 4, 6), lv = L(levelOfTile(t));
      lv.lower.push({ s: 'box', w: TILE, h: 0.4, d: TILE, p: [x, y - depth - 0.2, z], r: [0, 0, 0], m: f.fluid === 'lava' ? 'charcoal' : style.wall, t: f.fluid === 'lava' ? '#5a2a1a' : '#3a3c40' });
      if (f.fluid === 'lava') lv.lava.push([x, y - 0.9, z]);
      else if (f.fluid === 'water') lv.water.push([x, y - 0.45, z]);
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = t + dk * cols + di;
        if (!floorish(grid.cells[n])) continue;
        lv.lower.push({ s: 'box', w: di ? 0.3 : TILE, h: depth, d: dk ? 0.3 : TILE, p: [x + di * (TILE / 2 - 0.15), y - depth / 2 - 0.01, z + dk * (TILE / 2 - 0.15)], r: [0, 0, 0], m: style.wall, t: '#5e5c58' });
      }
    }
    // walls: runs of edges where open floor meets rock
    const wallRun = (t0, count, side) => {
      const t = t0, i = t % cols, k = Math.floor(t / cols);
      const shape = shapeOf(t), y = stairOf[t] >= 0 ? heightAt(grid, (i + 0.5) * TILE, (k + 0.5) * TILE) : grid.heights[t];
      const pit = pitOf.get(t), bottom = pit ? y - Math.min(pit.depth ?? 4, 6) : y - 0.6;
      const [di, dk] = side, horizontal = dk !== 0;
      const ceil = Math.max(6, grid.ceiling[t] || 8);
      const thick = shape === 'rect' ? 0.8 : shape === 'outdoor' ? 2.4 : 1.6;
      const lv = L(levelOfTile(t));
      const pieces = shape === 'rect' ? Array.from({ length: count }, (_, s) => [s, 1]) : splitRun(count, hashText(`${t0}`));
      for (const [start, len] of pieces) {
        const along0 = (horizontal ? i : k) + start, mid = (along0 + len / 2) * TILE;
        const n = noise2(along0 * 0.7, (horizontal ? k : i) * 0.7 + di * 3 + dk * 5, 77);
        const out = shape === 'rect' ? 0 : 0.15 + n * 0.55;
        const edge = horizontal ? (k + (dk > 0 ? 1 : 0)) * TILE : (i + (di > 0 ? 1 : 0)) * TILE;
        const centreAcross = edge + (horizontal ? dk : di) * (thick / 2 + out);
        const lowTop = shape === 'rect' ? CUT : shape === 'outdoor' ? 1.2 + n : CUT - 0.3 + n * 0.9;
        const fullTop = shape === 'outdoor' ? lowTop : ceil;
        const m = shape === 'outdoor' ? style.cliff : style.wall;
        const t1 = shape === 'outdoor' ? tint('#a39e94', 0.85 + n * 0.25) : tint(style.wallTint, shape === 'rect' ? 1 : 0.78 + n * 0.3);
        const ry = shape === 'rect' ? 0 : (n - 0.5) * 0.1;
        const at = (h0, h1) => horizontal ? [mid + shift, (h0 + h1) / 2, centreAcross] : [centreAcross, (h0 + h1) / 2, mid];
        // a rect run's first and last pieces reach into the corner (horizontal runs only, so corners never overlap)
        const first = start === 0, last = start + len === count;
        const grow = shape !== 'rect' ? 0.6 : horizontal ? (first ? thick : 0) + (last ? thick : 0) : 0;
        const shift = shape !== 'rect' || !horizontal ? 0 : ((last ? thick : 0) - (first ? thick : 0)) / 2;
        const dims = h => horizontal ? { w: len * TILE + grow, h, d: thick } : { w: thick, h, d: len * TILE + grow };
        const lowH = y + lowTop - bottom;
        lv.lower.push({ s: 'box', ...dims(lowH), p: at(bottom, y + lowTop), r: [0, ry, 0], m, t: t1, top: [shape === 'rect' ? style.trim : m, shape === 'rect' ? '#d4cdc0' : t1] });
        if (fullTop > lowTop) lv.upper.push({ s: 'box', ...dims(fullTop - lowTop + 0.02), p: at(y + lowTop - 0.01, y + fullTop + 0.01), r: [0, ry, 0], m, t: t1 });
        if (shape === 'rect') {
          // skirting: a trim band standing 6 cm proud of the wall at its foot
          const sk = horizontal ? [mid, y + 0.18, edge + dk * -0.03] : [edge + di * -0.03, y + 0.18, mid];
          lv.lower.push({ s: 'box', w: horizontal ? len * TILE : 0.12, h: horizontal ? 0.36 : 0.39, d: horizontal ? 0.12 : len * TILE, p: [sk[0], sk[1] + (horizontal ? 0 : 0.015), sk[2]], r: [0, 0, 0], m: style.trim, t: '#c4bdb0' });
        } else {
          // rocks along rough walls (half sunk into the rock side) so caves and cliffs read as stone, not masonry
          for (let s = 0; s < len; s += shape === 'outdoor' ? 2 : 1.5) {
            const along = (along0 + s + 0.5) * TILE, m2 = noise2(along * 0.37, edge * 0.37, 91);
            const bx = horizontal ? along : edge + di * (0.35 + out), bz = horizontal ? edge + dk * (0.35 + out) : along;
            const kind = shape === 'outdoor' ? (m2 > 0.5 ? 'cliff_chunk' : 'mossy_boulder') : (m2 > 0.62 ? 'mossy_boulder' : 'rock_cluster');
            const size = shape === 'outdoor' ? 5 + m2 * 4 : 2.6 + m2 * 2.2;
            lv.biome.push({ kind, look: Math.floor(m2 * 3) % 3, x: bx, y: y - 0.3, z: bz, rot: m2 * 9, scale: size, tone: shape === 'outdoor' ? '#b5aa98' : style.rockTone ?? '#8f8a84' });
          }
        }
      }
    };
    for (const [di, dk] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const horizontal = dk !== 0;
      const outer = horizontal ? rows : cols, inner = horizontal ? cols : rows;
      for (let a = 0; a < outer; a++) {
        let b = 0;
        while (b < inner) {
          const tileAt = q => horizontal ? a * cols + q : q * cols + a;
          const t = tileAt(b);
          const ni = (t % cols) + di, nk = Math.floor(t / cols) + dk;
          const rock = ni < 0 || nk < 0 || ni >= cols || nk >= rows || grid.cells[nk * cols + ni] === CODE.ROCK;
          if (!open(t) || !rock) { b++; continue; }
          const y = grid.heights[t], reg = region[t], stair = stairOf[t] >= 0;
          let c = b + 1;
          while (!stair && c < inner) {
            const u = tileAt(c);
            const ui = (u % cols) + di, uk = Math.floor(u / cols) + dk;
            const urock = ui < 0 || uk < 0 || ui >= cols || uk >= rows || grid.cells[uk * cols + ui] === CODE.ROCK;
            if (!open(u) || !urock || grid.heights[u] !== y || region[u] !== reg || stairOf[u] >= 0 || pitOf.has(u) !== pitOf.has(t)) break;
            c++;
          }
          wallRun(t, c - b, [di, dk]);
          b = c;
        }
      }
    }
    // columns and stalagmites (cut at the cutaway line like the walls)
    for (const c of grid.columns) {
      const t = tileOf(grid, c.x, c.z), y = grid.heights[t], lv = L(levelOfTile(t)), h = c.h ?? 10;
      if (c.kind === 'stalagmite') {
        lv.lower.push({ s: 'cyl', rt: c.r * 0.55, rb: c.r * 1.15, h: CUT + 0.4, n: 9, p: [c.x, y + (CUT + 0.4) / 2 - 0.2, c.z], r: [0, c.x, 0], m: style.wall, t: tint(style.wallTint, 0.85) });
        lv.upper.push({ s: 'cone', rb: c.r * 0.55, h: Math.max(1, h * 0.45 - CUT), n: 9, p: [c.x, y + CUT + Math.max(1, h * 0.45 - CUT) / 2, c.z], r: [0, 0, 0], m: style.wall, t: tint(style.wallTint, 0.85) });
        lv.upper.push({ s: 'cone', rb: c.r * 0.8, h: h * 0.4, n: 9, p: [c.x + 0.3, y + h - h * 0.2, c.z], r: [Math.PI, 0, 0], m: style.wall, t: tint(style.wallTint, 0.75) });
      } else {
        lv.lower.push({ s: 'box', w: c.r * 2.6, h: 0.5, d: c.r * 2.6, p: [c.x, y + 0.25, c.z], r: [0, 0, 0], m: style.trim, t: '#cfc8bb' });
        lv.lower.push({ s: 'cyl', rt: c.r, rb: c.r * 1.05, h: CUT - 0.5, n: 14, p: [c.x, y + 0.5 + (CUT - 0.5) / 2, c.z], r: [0, 0, 0], m: style.column, t: '#cfc9bd' });
        lv.upper.push({ s: 'cyl', rt: c.r * 0.95, rb: c.r, h: h - CUT - 0.8, n: 14, p: [c.x, y + CUT + (h - CUT - 0.8) / 2, c.z], r: [0, 0, 0], m: style.column, t: '#cfc9bd' });
        lv.upper.push({ s: 'box', w: c.r * 2.8, h: 0.8, d: c.r * 2.8, p: [c.x, y + h - 0.4, c.z], r: [0, 0, 0], m: style.trim, t: '#cfc8bb' });
      }
    }
    // door frames, portcullises, secret doors, levers and keys
    for (const door of grid.doors) {
      const room = grid.rooms.find(r => r.id === door.room);
      if ((room.shape ?? 'rect') !== 'rect') continue;
      const t = tileOf(grid, door.at[0] - Math.sin(door.facing), door.at[1] - Math.cos(door.facing));
      const y = t >= 0 ? grid.heights[t] : room.y, lv = L(room.level);
      const ax = Math.cos(door.facing), az = -Math.sin(door.facing);
      for (const s of [-1, 1]) {
        const x = door.at[0] + ax * s * (door.width / 2 + 0.35), z = door.at[1] + az * s * (door.width / 2 + 0.35);
        lv.lower.push({ s: 'box', w: 0.7, h: CUT + 0.25, d: 1.1, p: [x, y + (CUT + 0.25) / 2, z], r: [0, door.facing, 0], m: style.trim, t: '#d2cbbe' });
        lv.upper.push({ s: 'box', w: 0.7, h: 2.2, d: 1.1, p: [x, y + CUT + 1.1 + 0.25, z], r: [0, door.facing, 0], m: style.trim, t: '#d2cbbe' });
      }
      lv.upper.push({ s: 'box', w: door.width + 1.6, h: 0.8, d: 1.2, p: [door.at[0], y + 5.4, door.at[1]], r: [0, door.facing, 0], m: style.trim, t: '#d2cbbe' });
    }
    for (const f of grid.features) {
      if (!f.at) continue;
      const t = tileOf(grid, f.at[0], f.at[1]);
      const y = t >= 0 ? (stairOf[t] >= 0 ? heightAt(grid, f.at[0], f.at[1]) : grid.heights[t]) : 0, lv = L(t >= 0 ? levelOfTile(t) : 1);
      if (f.kind === 'gate') {
        const ax = Math.cos(f.facing), az = -Math.sin(f.facing), bars = Math.round(f.width / 0.45);
        for (let b = 0; b <= bars; b++) {
          const o = -f.width / 2 + b * f.width / bars, x = f.at[0] + ax * o, z = f.at[1] + az * o;
          lv.lower.push({ s: 'cyl', rt: 0.05, rb: 0.05, h: CUT, n: 5, p: [x, y + CUT / 2, z], r: [0, 0, 0], m: 'iron', t: f.opens === 'bar' ? '#6a5a4a' : '#6a6a70' });
          lv.upper.push({ s: 'cyl', rt: 0.05, rb: 0.05, h: 1.4, n: 5, p: [x, y + CUT + 0.7, z], r: [0, 0, 0], m: 'iron', t: '#6a6a70' });
        }
        for (const h of [0.6, 2.2]) lv.lower.push({ s: 'box', w: f.width, h: 0.1, d: 0.12, p: [f.at[0], y + h, f.at[1]], r: [0, f.facing + Math.PI / 2 - Math.PI / 2, 0], m: 'iron', t: '#5a5a60' });
        if (f.opens === 'bar') lv.lower.push({ s: 'box', w: f.width + 0.6, h: 0.3, d: 0.3, p: [f.at[0], y + 1.4, f.at[1]], r: [0, f.facing, 0], m: 'planks', t: '#6a4f36' });
      } else if (f.kind === 'secret') {
        lv.lower.push({ s: 'box', w: f.width, h: CUT, d: 0.6, p: [f.at[0], y + CUT / 2, f.at[1]], r: [0, f.facing, 0], m: style.wall, t: tint(style.wallTint, 0.94) });
        lv.lower.push({ s: 'box', w: 0.05, h: CUT - 0.4, d: 0.64, p: [f.at[0], y + CUT / 2, f.at[1]], r: [0, f.facing, 0], m: 'charcoal', t: '#2a2624' });
      } else if (f.kind === 'lever' || f.kind === 'key') {
        lv.lower.push(...place(propParts(f.kind, { look, rng: rngOf(1), S: kit.S, cloth }), [f.at[0], y, f.at[1]], f.facing ?? 0));
      }
    }
    // dressing: House Kit-built pieces, Biome Kit pieces, Tree Kit trees
    for (const a of plan.assets) {
      const t = tileOf(grid, a.at[0], a.at[2]);
      const lv = L(t >= 0 ? levelOfTile(t) : 1);
      if (a.kit === 'biomekit') {
        const size = BIOME_SIZE[a.art] ?? 1;
        lv.biome.push({ kind: a.art, look: a.seed % 3, x: a.at[0], y: a.at[1], z: a.at[2], rot: a.facing, scale: size * (a.scale ?? 1) });
      } else if (a.kit === 'treekit') lv.trees.push(a);
      else {
        const rng = rngOf(a.seed);
        lv.lower.push(...place(propParts(a.kind, { look, rng, S: kit.S, cloth }), a.at, a.facing));
      }
    }
    for (const item of plan.loot ?? []) {
      if (item.feature) continue;
      const t = tileOf(grid, item.at[0], item.at[2]);
      L(t >= 0 ? levelOfTile(t) : 1).lower.push(...place(propParts(item.kind, { look, rng: rngOf(hashText(item.id)), tier: item.tier, S: kit.S, cloth }), item.at, item.facing ?? 0));
    }
    for (const light of (plan.lights ?? []).filter(l => l.kind === 'torch')) {
      const t = tileOf(grid, light.at[0], light.at[2]);
      L(t >= 0 ? levelOfTile(t) : 1).lower.push(...place(propParts('torch', { look, rng: rngOf(1), S: kit.S }), light.at, light.facing ?? 0));
    }
    // the review's own markers come later; now the geometry
    lightList = (plan.lights ?? []).filter(l => l.kind !== 'sun');
    const outdoorTiles = new Uint8Array(cols * rows);
    for (let t = 0; t < outdoorTiles.length; t++) if (open(t) && shapeOf(t) === 'outdoor') outdoorTiles[t] = 1;
    const baker = makeBaker(grid, lightList, outdoorTiles);
    const [{ buildProps }, { PROPS }] = await Promise.all([import('../../biomekit/js/build.js'), import('../../biomekit/js/data.js')]);
    // Biome Kit geometry is built at the kind's reference size: scale = wanted size ÷ reference (or the scale itself)
    for (const lv of levels.values()) for (const item of lv.biome) {
      const P = PROPS.kinds[item.kind];
      item.scale = P ? (P.sizeIs === 'scale' ? item.scale : item.scale / P.ref) : item.scale;
    }
    if (plan !== next) return stats;
    for (const [n, lv] of [...levels].sort((p, q) => p[0] - q[0])) {
      const group = new THREE.Group();
      group.name = `level ${n}`;
      group.userData.level = n;
      for (const [name, parts] of [['lower', lv.lower], ['upper', lv.upper]]) {
        if (!parts.length) continue;
        const sink = kit.sink();
        kit.addParts(sink, parts, null);
        const geometry = sink.geometry();
        geometry.setAttribute('bake', new THREE.BufferAttribute(baker(geometry), 3));
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = `${name} ${n}`;
        mesh.userData.kind = name;
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
        disposables.push(geometry);
        stats.triangles += sink.triangles;
      }
      if (lv.biome.length) {
        const built = buildProps(lv.biome, { quality });
        built.group.userData.kind = 'biome';
        group.add(built.group);
        disposables.push(built);
        stats.props += built.stats.props;
      }
      if (lv.lava.length) group.add(surface(lv.lava, lavaMaterial));
      if (lv.water.length) group.add(surface(lv.water, waterMaterial));
      group.userData.trees = lv.trees;
      world.add(group);
      levelGroups.set(n, group);
    }
    buildMarkers();
    buildFlames();
    hero = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1, 4, 10), new THREE.MeshStandardMaterial({ color: '#79e5c6', emissive: '#2a6a5a', roughness: 0.5 }));
    hero.visible = false;
    world.add(hero);
    disposables.push(hero.geometry, hero.material);
    stats.meshes = 0;
    world.traverse(o => { if (o.isMesh) stats.meshes++; });
    stats.lights = lightList.length;
    stats.buildMs = Math.round(performance.now() - t0);
    applyLevel();
    applyLighting();
    frameAll(false);
    plantTrees(next);
    return stats;
  }

  function surface(points, mat) {
    const geometry = new THREE.PlaneGeometry(TILE + 0.02, TILE + 0.02);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geometry, mat, points.length);
    const m = new THREE.Matrix4();
    points.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
    mesh.userData.kind = 'fluid';
    disposables.push(geometry);
    return mesh;
  }
  const lavaUniform = { value: 0 };
  const lavaMaterial = new THREE.MeshBasicMaterial({ color: '#ff6a2a' });
  lavaMaterial.onBeforeCompile = shader => {
    shader.uniforms.uTime = lavaUniform;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\nuniform float uTime;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wave = sin(vW.x * 0.9 + uTime * 0.7) * sin(vW.z * 0.8 - uTime * 0.5) + sin((vW.x + vW.z) * 0.35 + uTime * 0.3);
        diffuseColor.rgb = mix(vec3(0.55, 0.08, 0.02), vec3(1.0, 0.62, 0.18), smoothstep(-1.2, 1.6, wave));`);
  };
  lavaMaterial.customProgramCacheKey = () => 'dungeonkit-lava';
  const waterMaterial = new THREE.MeshStandardMaterial({ color: '#16303a', roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.88 });

  async function plantTrees(expected) {
    const trees = [...levelGroups.values()].flatMap(g => g.userData.trees.map(a => ({ a, g })));
    if (!trees.length) return;
    const { makeTree } = await import('../../treekit/js/kit.js');
    // a few at a time, yielding between, so a phone stays responsive while the valley fills in
    for (const { a, g } of trees.slice(0, quality === 'low' ? 12 : 18)) {
      await new Promise(resolve => setTimeout(resolve, 30));
      if (plan !== expected) return;
      try {
        const tree = await makeTree(a.art, { seed: a.seed, height: (a.h ?? 10) * (a.scale ?? 1), quality: 'low', shadows: false });
        if (plan !== expected) { tree.userData.dispose?.(); return; }
        tree.position.set(...a.at);
        tree.rotation.y = a.facing;
        tree.userData.kind = 'tree';
        g.add(tree);
        disposables.push({ dispose: () => tree.userData.dispose?.() });
      } catch (error) { console.warn('tree', error); }
    }
  }

  // ------------------------------------------------------------ baked light (per vertex, tile line of sight)
  function makeBaker(grid, lights, outdoor) {
    const { cols, rows } = grid;
    const cell = 12, buckets = new Map();
    lights.forEach((light, index) => {
      const r = light.radius;
      for (let gz = Math.floor((light.at[2] - r) / cell); gz <= Math.floor((light.at[2] + r) / cell); gz++)
        for (let gx = Math.floor((light.at[0] - r) / cell); gx <= Math.floor((light.at[0] + r) / cell); gx++) {
          const key = gx * 100003 + gz;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(index);
        }
    });
    const colours = lights.map(l => new THREE.Color(l.color).convertSRGBToLinear());
    const lightTile = lights.map(l => tileOf(grid, l.at[0] - Math.sin(l.facing ?? 0) * (l.kind === 'torch' ? 0.6 : 0), l.at[2] - Math.cos(l.facing ?? 0) * (l.kind === 'torch' ? 0.6 : 0)));
    const seen = new Map();
    const sight = (li, t) => {
      const key = li * 1e6 + t;
      if (seen.has(key)) return seen.get(key);
      const a = lightTile[li];
      let ok = a >= 0;
      if (ok) {
        let x0 = a % cols, z0 = Math.floor(a / cols);
        const x1 = t % cols, z1 = Math.floor(t / cols), dx = Math.abs(x1 - x0), dz = Math.abs(z1 - z0), sx = x0 < x1 ? 1 : -1, sz = z0 < z1 ? 1 : -1;
        let err = dx - dz;
        while (x0 !== x1 || z0 !== z1) {
          if (grid.cells[z0 * cols + x0] === CODE.ROCK) { ok = false; break; }
          const e2 = 2 * err;
          if (e2 > -dz) { err -= dz; x0 += sx; }
          if (e2 < dx) { err += dx; z0 += sz; }
        }
      }
      seen.set(key, ok);
      return ok;
    };
    const sky = new THREE.Color('#d8cdb8').convertSRGBToLinear();
    return geometry => {
      const pos = geometry.getAttribute('position'), nrm = geometry.getAttribute('normal');
      const out = new Float32Array(pos.count * 3);
      for (let v = 0; v < pos.count; v++) {
        const nx = nrm.getX(v), ny = nrm.getY(v), nz = nrm.getZ(v);
        const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
        // the tile in front of the face (walls look back into the room they face)
        const t = tileOf(grid, x + nx * 0.6, z + nz * 0.6);
        if (t < 0 || t >= cols * rows) continue;
        let r = 0, g = 0, b = 0;
        if (outdoor[t]) { const up = 0.55 + 0.45 * Math.max(0, ny); r += sky.r * up * 0.8; g += sky.g * up * 0.8; b += sky.b * up * 0.8; }
        const list = buckets.get(Math.floor(x / cell) * 100003 + Math.floor(z / cell));
        if (list) for (const li of list) {
          const light = lights[li];
          const lx = light.at[0] - x, ly = light.at[1] - y, lz = light.at[2] - z, d = Math.hypot(lx, ly, lz);
          if (d >= light.radius) continue;
          const face = d > 0.01 ? Math.max(0, (lx * nx + ly * ny + lz * nz) / d) : 1;
          if (face <= 0.02 || !sight(li, t)) continue;
          const fall = (1 - d / light.radius) ** 2 * light.intensity * (0.35 + 0.65 * face) * 1.6;
          r += colours[li].r * fall; g += colours[li].g * fall; b += colours[li].b * fall;
        }
        out[v * 3] = Math.min(r, 2.2); out[v * 3 + 1] = Math.min(g, 2.2); out[v * 3 + 2] = Math.min(b, 2.2);
      }
      return out;
    };
  }

  // ------------------------------------------------------------ flames and glows: two point clouds
  function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(c);
    disposables.push(texture);
    return texture;
  }
  function buildFlames() {
    const fires = lightList.filter(l => ['torch', 'brazier', 'candles', 'hearth', 'campfire', 'lava', 'glow', 'crystal'].includes(l.kind));
    const map = glowTexture();
    const make = (size, opacity, scale) => {
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(fires.length * 3), colours = new Float32Array(fires.length * 3);
      fires.forEach((l, i) => {
        positions.set([l.at[0] + Math.sin(l.facing ?? 0) * (l.kind === 'torch' ? 0.25 : 0), l.at[1] + (l.kind === 'torch' ? 0.28 : 0), l.at[2] + Math.cos(l.facing ?? 0) * (l.kind === 'torch' ? 0.25 : 0)], i * 3);
        const c = new THREE.Color(l.color);
        colours.set([c.r, c.g, c.b], i * 3);
      });
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      const materialPoints = new THREE.PointsMaterial({ size, map, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
      const points = new THREE.Points(geometry, materialPoints);
      points.userData = { fires, base: colours.slice(), scale };
      disposables.push(geometry, materialPoints);
      world.add(points);
      return points;
    };
    flames = make(0.9, 1, 1);
    glows = make(4.2, 0.35, 1);
  }

  // ------------------------------------------------------------ markers
  function buildMarkers() {
    markers = new Map();
    const grid = plan.grid;
    const ring = new THREE.RingGeometry(0.5, 0.68, 24); ring.rotateX(-Math.PI / 2);
    const pin = new THREE.ConeGeometry(0.28, 0.6, 4); pin.rotateX(Math.PI);
    const quad = new THREE.PlaneGeometry(1, 1); quad.rotateX(-Math.PI / 2);
    disposables.push(ring, pin, quad);
    const groupFor = kind => { const g = new THREE.Group(); g.userData.kind = kind; world.add(g); markers.set(kind, g); return g; };
    const basic = (color, opacity = 1) => { const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, fog: false }); disposables.push(m); return m; };
    const monsters = groupFor('monsters');
    for (const pack of plan.encounters ?? []) for (const m of pack.members) {
      const color = ROLE_COLOR[m.role] ?? ROLE_COLOR.melee, size = m.boss ? 2.6 : m.lead ? 1.4 : 1;
      const r = new THREE.Mesh(ring, basic(color)); r.position.set(m.at[0], m.at[1] + 0.06, m.at[2]); r.scale.setScalar(size); r.userData.area = pack.area; monsters.add(r);
      const p = new THREE.Mesh(pin, basic(color)); p.position.set(m.at[0], m.at[1] + (m.boss ? 3.4 : 2.0), m.at[2]); p.scale.setScalar(m.boss ? 2 : 1); p.userData.area = pack.area; p.userData.bob = true; monsters.add(p);
    }
    for (const pack of (plan.encounters ?? []).filter(p => p.route)) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pack.route.map(p => new THREE.Vector3(p[0], p[1] + 0.12, p[2]))), new THREE.LineDashedMaterial({ color: '#ff9a7a', dashSize: 1, gapSize: 0.6, fog: false }));
      line.computeLineDistances(); disposables.push(line.geometry, line.material); monsters.add(line);
    }
    const traps = groupFor('traps');
    for (const h of (plan.hazards ?? []).filter(h => !h.pit && h.size)) {
      const zone = new THREE.Mesh(quad, basic('#ff8a2a', 0.42));
      zone.scale.set(h.size[0], 1, h.size[1]); zone.rotation.y = h.facing ?? 0; zone.position.set(h.at[0], h.at[1] + 0.07, h.at[2]); traps.add(zone);
      const edge = new THREE.Mesh(ring, basic('#ffb15a')); edge.position.set(h.at[0], h.at[1] + 0.08, h.at[2]); edge.scale.setScalar(0.8); traps.add(edge);
    }
    const events = groupFor('events');
    for (const e of plan.events ?? []) {
      if (e.kind === 'breath-lane') {
        const len = Math.hypot(e.to[0] - e.at[0], e.to[2] - e.at[2]);
        const lane = new THREE.Mesh(quad, basic('#c070ff', 0.25));
        lane.scale.set(e.width ?? 6, 1, Math.max(1, len)); lane.rotation.y = Math.atan2(e.to[0] - e.at[0], e.to[2] - e.at[2]);
        lane.position.set((e.at[0] + e.to[0]) / 2, e.to[1] + 0.09, (e.at[2] + e.to[2]) / 2); events.add(lane);
        continue;
      }
      const r = new THREE.Mesh(ring, basic('#c98cff')); r.position.set(e.at[0], e.at[1] + 0.1, e.at[2]); r.scale.setScalar(e.radius ? e.radius * 1.4 : 1.8); events.add(r);
    }
    const objectives = groupFor('objectives');
    for (const f of grid.features.filter(f => ['lever', 'key', 'secret', 'gate'].includes(f.kind))) {
      const y = heightAt(grid, f.at[0], f.at[1]);
      const color = f.kind === 'secret' ? '#a78bfa' : f.kind === 'gate' ? '#ff6b5a' : '#ffd36b';
      const r = new THREE.Mesh(ring, basic(color)); r.position.set(f.at[0], y + 0.1, f.at[1]); r.scale.setScalar(f.kind === 'gate' || f.kind === 'secret' ? 3 : 1.6); objectives.add(r);
    }
    for (const e of grid.entrances) { const r = new THREE.Mesh(ring, basic('#79e5c6')); r.position.set(e.at[0], heightAt(grid, e.at[0], e.at[1]) + 0.1, e.at[1]); r.scale.setScalar(2.4); objectives.add(r); }
    for (const e of grid.exits) { const r = new THREE.Mesh(ring, basic('#79e5c6')); r.position.set(e.at[0], heightAt(grid, e.at[0], e.at[1]) + 0.1, e.at[1]); r.scale.setScalar(2.4); objectives.add(r); }
  }

  // ------------------------------------------------------------ state
  function clear() {
    anim = null;
    for (const d of disposables) d.dispose?.();
    disposables = [];
    world.clear();
    levelGroups = new Map();
    markers = new Map();
    flames = glows = hero = null;
    lightList = [];
    Object.assign(stats, { triangles: 0, meshes: 0, props: 0, lights: 0, buildMs: 0 });
  }
  const visibleLevel = n => level === 'all' || String(n) === String(level);
  function applyLevel() {
    for (const [n, group] of levelGroups) {
      group.visible = visibleLevel(n);
      for (const child of group.children) if (child.userData.kind === 'upper') child.visible = !cutaway;
    }
    const levelOfY = y => {
      let best = null, gap = Infinity;
      for (const L of plan?.grid?.levels ?? []) { const d = Math.abs(L.y - y); if (d < gap) { gap = d; best = L.n; } }
      return best;
    };
    for (const [kind, group] of markers) {
      group.visible = layers[kind] !== false;
      for (const child of group.children) {
        const y = child.position.y || child.geometry?.boundingSphere?.center?.y || 0;
        child.visible = level === 'all' || levelOfY(y - 0.5) === Number(level);
      }
    }
    for (const points of [flames, glows]) {
      if (!points) continue;
      const pos = points.geometry.getAttribute('position'), col = points.geometry.getAttribute('color');
      points.userData.hidden = points.userData.fires.map(l => level !== 'all' && levelOfY(l.at[1] - 2) !== Number(level));
      void pos; void col;
    }
  }
  function applyLighting() {
    const day = lighting === 'day';
    hemi.intensity = day ? 2.6 : 1.6;
    sun.intensity = day ? 1.8 : 0.55;
    bakeUniform.value = day ? 0.35 : 1.5;
    renderer.toneMappingExposure = day ? 1.0 : 1.1;
    if (scene.fog) { scene.fog.near = day ? 200 : 60; scene.fog.far = day ? 900 : 420; }
  }

  function boundsOf(filter = () => true) {
    const box = new THREE.Box3();
    const grid = plan.grid;
    for (const room of grid.rooms) {
      if (!filter(room)) continue;
      box.expandByPoint(new THREE.Vector3(room.rect[0], room.y, room.rect[1]));
      box.expandByPoint(new THREE.Vector3(room.rect[2], room.y + 2, room.rect[3]));
    }
    return box;
  }
  function flyTo(target, distance, instant) {
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1) dir.set(0.3, 1.1, 0.62);
    dir.normalize();
    if (dir.y < 0.55) { dir.y = 0.75; dir.normalize(); }
    const to = target.clone().add(dir.multiplyScalar(distance));
    if (instant) { controls.target.copy(target); camera.position.copy(to); controls.update(); return; }
    anim = { t: 0, fromTarget: controls.target.clone(), toTarget: target.clone(), fromPos: camera.position.clone(), toPos: to };
  }
  function frameAll(animate = true) {
    if (!plan?.grid) return;
    const box = boundsOf(room => visibleLevel(room.level));
    if (box.isEmpty()) return;
    const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const aspect = Math.max(0.4, canvas.clientWidth / Math.max(1, canvas.clientHeight));
    const span = Math.max(size.z, size.x / aspect);
    flyTo(centre, span * 0.78 + 14, !animate);
  }
  function focus(roomId) {
    const room = plan?.grid?.rooms.find(r => r.id === roomId);
    if (!room) return;
    const [x0, z0, x1, z1] = room.rect;
    const target = new THREE.Vector3(room.heart?.[0] ?? (x0 + x1) / 2, room.y, room.heart?.[1] ?? (z0 + z1) / 2);
    flyTo(target, Math.max(x1 - x0, z1 - z0) * 1.05 + 12, false);
  }

  // ------------------------------------------------------------ picking: a tap on the floor selects its room
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || !plan?.grid) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const targets = [...levelGroups.values()].filter(g => g.visible).flatMap(g => g.children.filter(c => c.userData.kind === 'lower'));
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return;
    const t = tileOf(plan.grid, hit.point.x, hit.point.z);
    const v = t >= 0 ? regionMap(plan.grid)[t] : -1;
    if (v >= 0 && v < plan.grid.rooms.length) onPick(plan.grid.rooms[v].id);
  });

  // ------------------------------------------------------------ frame
  let last = performance.now(), time = 0;
  const near = new THREE.Vector3();
  function render(session = null) {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now; time += dt;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    if (anim) {
      anim.t = Math.min(1, anim.t + dt / 0.6);
      const k = anim.t * anim.t * (3 - 2 * anim.t);
      controls.target.lerpVectors(anim.fromTarget, anim.toTarget, k);
      camera.position.lerpVectors(anim.fromPos, anim.toPos, k);
      if (anim.t >= 1) anim = null;
    }
    controls.update();
    lavaUniform.value = time;
    // flicker: one colour write per flame, hidden ones go black (never removed: rule 29)
    for (const points of [flames, glows]) {
      if (!points) continue;
      const col = points.geometry.getAttribute('color'), base = points.userData.base, fires = points.userData.fires, hidden = points.userData.hidden ?? [];
      for (let i = 0; i < fires.length; i++) {
        const f = hidden[i] ? 0 : 1 - fires[i].flicker * (0.5 + 0.5 * Math.sin(time * (9 + (i % 7)) + i * 1.7)) * Math.abs(Math.sin(time * 2.3 + i));
        col.setXYZ(i, base[i * 3] * f, base[i * 3 + 1] * f, base[i * 3 + 2] * f);
      }
      col.needsUpdate = true;
    }
    for (const group of markers.values()) for (const child of group.children) if (child.userData.bob) child.position.y += Math.sin(time * 3 + child.position.x) * 0.004;
    // the light pool follows the camera's target
    poolTimer -= dt;
    if (poolTimer <= 0 && lightList.length) {
      poolTimer = 0.25;
      near.copy(controls.target);
      const candidates = lightList.filter(l => level === 'all' || Math.abs(l.at[1] - (plan.grid.levels.find(L => L.n === Number(level))?.y ?? l.at[1])) < 6)
        .map(l => ({ l, d: Math.hypot(l.at[0] - near.x, l.at[2] - near.z) })).sort((a, b) => a.d - b.d).slice(0, pool.length);
      pool.forEach((light, i) => {
        const c = candidates[i];
        if (!c || lighting === 'day') { light.intensity = 0; return; }
        light.position.set(c.l.at[0] + Math.sin(c.l.facing ?? 0) * 0.4, c.l.at[1] + 0.3, c.l.at[2] + Math.cos(c.l.facing ?? 0) * 0.4);
        light.color.set(c.l.color);
        light.distance = c.l.radius * 1.2;
        light.userData.base = c.l.intensity * 14;
        light.userData.flicker = c.l.flicker;
      });
    }
    for (const [i, light] of pool.entries()) if (light.userData.base && lighting !== 'day') light.intensity = light.userData.base * (1 - (light.userData.flicker ?? 0) * 0.4 * Math.abs(Math.sin(time * 7 + i)));
    if (hero) {
      hero.visible = !!session;
      if (session) hero.position.set(session.state.at[0], session.state.at[1] + 1, session.state.at[2]);
    }
    renderer.render(scene, camera);
  }

  return {
    setPlan, render, focus, frameAll, stats, controls, camera,
    setLevel(value) { level = value; applyLevel(); frameAll(); },
    setCutaway(value) { cutaway = value; applyLevel(); },
    setLighting(value) { lighting = value; applyLighting(); poolTimer = 0; },
    setLayers(value) { Object.assign(layers, value); applyLevel(); },
    dispose() { clear(); renderer.dispose(); controls.dispose(); },
  };
}

/** Rough walls: a run of edges split into pieces of 1-3 tiles (same split for the same run). */
function splitRun(count, seed) {
  const rng = rngOf(seed), out = [];
  let at = 0;
  while (at < count) { const len = Math.min(count - at, rng.int(1, 3)); out.push([at, len]); at += len; }
  return out;
}
