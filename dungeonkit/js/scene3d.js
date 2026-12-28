// Dungeon Kit — one populated dungeon plan as three.js meshes, shared by the review page (js/view3d.js) and Oathwild's
// dungeon drawing (prototypes/oathwild/js/client/render/dungeon-draw.js kit branch). Browser only. K4 (2026-12-04).
//
//   const S = await buildDungeonScene(plan, { quality, roof, kit })
//     plan   a buildDungeon / expandPlan plan            kit   a loaded House Kit (its part emitter + sink; optional)
//     roof   true = full-height walls + a stone ceiling over every room and corridor (inside a game); false = the
//            review's cutaway (lower walls; `upper` meshes hold the rest)
//   S.levels  Map n → { group, lower, upper, roof, pieces, biome, trees: [assets] }
//   S.lights  the plan's lights (no sun)       S.bake  the shared baked-light uniform { value }
//   S.movers  { gates: [{ f, mesh, y0, lift }], secrets: [{ f, mesh, y0, drop }], levers: [{ f, mesh, gate }], bars }
//   S.bakeAt(x, y, z) → [r, g, b]   S.plantTrees(stillWanted)   S.stats   S.dispose()
//
// Look (K4): the painted atlas (js/art.js) on everything the kit builds — floors, walls, columns, frames through the
// House Kit's emitter with looks that point into the painted atlas; furniture, loot, mechanisms, lights and trap tells
// as painted pieces, one instanced draw per kind. Biome Kit rocks / bones / crystals / fungus and Tree Kit trees are
// those kits' own pieces; fungus and crystals among them are repainted for the dark (js/glowpaint.js, S6).
// Light: every fire is baked once (per vertex on the stone, per instance on pieces,
// with a tile line-of-sight test so light never leaks through rock); the caller adds a few real lights near the camera.
import * as THREE from 'three';
import { loadHouseKit, addParts } from '../../housekit/js/build.js';
import { CODE, TILE, regionMap, heightAt, tileOf, noise2, hashText, rngOf } from './grid.js';
import { propParts, place } from './props.js';
import { loadDungeonArt, instancePieces, PIECE_OF, chestPiece, TELL_PIECE } from './art.js';
import { glowMaterials, paintGlow, tickGlow, bakeStone } from './glowpaint.js';

export const CUT = 3.2;
// a trap tell's own light (added to the fire baked at it): the fire jet's embers, the rest a faint pale light
const TELL_GLOW = { 'fire-jet': [0.75, 0.3, 0.07], 'gas-vent': [0.25, 0.4, 0.12], any: [0.28, 0.26, 0.22] };
// Biome Kit pieces: the size wanted (metres, along the kind's own measure)
const BIOME_SIZE = {
  bone_scatter: 1, beast_skull: 0.7, ribcage: 1.6, scree_patch: 2.6, rock_cluster: 2.2, mossy_boulder: 2.4, rock_spire: 3.4,
  crystal_cluster: 1.3, giant_crystal: 4.6, mushroom_cluster: 0.7, glow_mushroom: 0.8, giant_mushroom: 4.2, broken_column: 2.4,
  gravestone: 1.2, rune_stone: 1.3, skull_totem: 0.9, obsidian_shard: 1.6, lava_rock: 1.6, cliff_chunk: 3.6, standing_stone: 3.2,
};

export async function buildDungeonScene(plan, { quality = 'medium', roof = false, kit = null } = {}) {
  const t0 = performance.now();
  const [hk, art] = await Promise.all([kit || loadHouseKit({ quality }), loadDungeonArt()]);
  const painted = { ...hk, looks: { ...hk.looks, ...art.looks }, stats: { parts: 0, missing: new Set() } };   // the House Kit's emitter, the painted atlas's looks
  const bake = { value: 1 };
  const shellMat = art.shellMaterial(bake), pieceMat = art.pieceMaterial(bake), glowMats = glowMaterials(art, bake);
  const disposables = [shellMat, pieceMat, glowMats.fungus, glowMats.crystal];
  const stoneCopies = new Map();
  const stats = { triangles: 0, meshes: 0, pieces: 0, props: 0, glowing: 0, lights: 0, buildMs: 0 };
  const grid = plan.grid, { cols, rows } = grid;
  const region = grid.region instanceof Int16Array ? grid.region : regionMap(grid);
  const style = { wall: 'ashlar-grey', floor: 'flagstones', trim: 'dressed', column: 'limestone', wallTint: '#b3ada2', floorTint: '#a39d92',
    outdoorFloor: 'soil', outdoorTint: '#8d8068', cliff: 'granite', fog: '#0d0f13', ...(plan.style ?? {}) };
  // natural caves in a built dungeon may wear their own stone (S6: the barrow's dressed halls over raw ice caves)
  const caveWall = style.caveWall ?? style.wall, caveWallTint = style.caveWallTint ?? style.wallTint;
  const caveFloor = style.caveFloor ?? style.floor, caveFloorTint = style.caveFloorTint ?? style.floorTint;
  const look = { trim: style.trim, trimTint: '#cfc8bb', wall: style.wall, wallTint: style.wallTint };
  const cloth = { keep: '#7e2f2a', cavern: '#3e5a3a', lair: '#5a1f1c', catacombs: '#3d2f4a', barrow: '#2f4a66' }[plan.theme] ?? '#7e2f2a';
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
    if (!levels.has(n)) levels.set(n, { lower: [], upper: [], roof: [], biome: [], trees: [], lava: [], water: [], pieces: [] });
    return levels.get(n);
  };
  const levelAt = (x, z) => { const t = tileOf(grid, x, z); return t >= 0 ? levelOfTile(t) : 1; };
  const floorY = (x, z) => { const t = tileOf(grid, x, z); return t < 0 ? 0 : stairOf[t] >= 0 ? heightAt(grid, x, z) : grid.heights[t]; };
  const open = t => t >= 0 && grid.cells[t] !== CODE.ROCK;
  const floorish = c => c === CODE.FLOOR || c === CODE.GATE || c === CODE.SECRET;
  const tint = (hex, amount) => { const c = new THREE.Color(hex); c.multiplyScalar(amount); return `#${c.getHexString()}`; };
  const roomTint = new Map(grid.rooms.map(r => [r.id, 0.9 + (hashText(r.id) % 1000) / 1000 * 0.16]));
  const piece = (id, at, facing = 0, extra = {}) => { if (!art.pieces.has(id)) return false; L(levelAt(at[0], at[2])).pieces.push({ id, at, facing, ...extra }); return true; };

  // floors: runs along each row of the same height and look
  for (let k = 0; k < rows; k++) {
    let i = 0;
    while (i < cols) {
      const t = k * cols + i;
      if (!floorish(grid.cells[t]) || stairOf[t] >= 0) { i++; continue; }
      const y = grid.heights[t], shape = shapeOf(t), room = roomOfTile(t);
      let j = i + 1;
      while (j < cols) { const u = k * cols + j; if (!floorish(grid.cells[u]) || stairOf[u] >= 0 || grid.heights[u] !== y || shapeOf(u) !== shape || roomOfTile(u) !== room) break; j++; }
      const amount = room ? roomTint.get(room.id) : 0.86;
      const m = shape === 'outdoor' ? style.outdoorFloor : shape === 'cave' ? caveFloor : style.floor;
      const baseTint = shape === 'outdoor' ? style.outdoorTint : shape === 'cave' ? caveFloorTint : style.floorTint;
      L(levelOfTile(t)).lower.push({ s: 'box', w: (j - i) * TILE, h: 0.4, d: TILE, p: [(i + j) / 2 * TILE, y - 0.2, (k + 0.5) * TILE], r: [0, 0, 0], m, t: tint(baseTint, amount) });
      i = j;
    }
  }
  // ramps: one tilted slab each, steps across it every metre
  for (const s of grid.stairs) {
    const [x0, z0, x1, z1] = s.rect, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const slope = s.sign * (s.y1 - s.y0) / s.len, angle = Math.atan(slope), ym = (s.y0 + s.y1) / 2;
    const length = Math.hypot(s.len, s.y1 - s.y0);
    const lv = L(Math.max(s.from, s.to));
    if (s.axis === 'x') lv.lower.push({ s: 'box', w: length, h: 0.4, d: z1 - z0, p: [cx, ym - 0.2, cz], r: [0, 0, angle], m: style.floor, t: tint(style.floorTint, 0.82) });
    else lv.lower.push({ s: 'box', w: x1 - x0, h: 0.4, d: length, p: [cx, ym - 0.2, cz], r: [-angle, 0, 0], m: style.floor, t: tint(style.floorTint, 0.82) });
    for (let a = 0.5; a < s.len; a += 1) {
      const c = (s.sign > 0 ? s.start : s.start - s.len) + a;
      const x = s.axis === 'x' ? c : cx, z = s.axis === 'x' ? cz : c;
      const y = ym + (c - (s.axis === 'x' ? cx : cz)) * slope;
      lv.lower.push({ s: 'box', w: s.axis === 'x' ? 0.08 : x1 - x0 - 0.2, h: 0.06, d: s.axis === 'x' ? z1 - z0 - 0.2 : 0.08, p: [x, y + 0.01, z], r: [0, 0, 0], m: style.trim, t: '#8c857a' });
    }
  }
  // pits: dark sides down, a bottom, lava / water surfaces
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
      const fullTop = shape === 'outdoor' ? lowTop : ceil + (roof ? 0.6 : 0);
      const m = shape === 'outdoor' ? style.cliff : shape === 'cave' ? caveWall : style.wall;
      const t1 = shape === 'outdoor' ? tint('#a39e94', 0.85 + n * 0.25) : tint(shape === 'cave' ? caveWallTint : style.wallTint, shape === 'rect' ? 1 : 0.78 + n * 0.3);
      const ry = shape === 'rect' ? 0 : (n - 0.5) * 0.1;
      const first = start === 0, last = start + len === count;
      const grow = shape !== 'rect' ? 0.6 : horizontal ? (first ? thick : 0) + (last ? thick : 0) : 0;
      const shift = shape !== 'rect' || !horizontal ? 0 : ((last ? thick : 0) - (first ? thick : 0)) / 2;
      const at = (h0, h1) => horizontal ? [mid + shift, (h0 + h1) / 2, centreAcross] : [centreAcross, (h0 + h1) / 2, mid];
      const dims = h => horizontal ? { w: len * TILE + grow, h, d: thick } : { w: thick, h, d: len * TILE + grow };
      lv.lower.push({ s: 'box', ...dims(y + lowTop - bottom), p: at(bottom, y + lowTop), r: [0, ry, 0], m, t: t1, top: [shape === 'rect' ? style.trim : m, shape === 'rect' ? '#d4cdc0' : t1] });
      if (fullTop > lowTop) lv.upper.push({ s: 'box', ...dims(fullTop - lowTop + 0.02), p: at(y + lowTop - 0.01, y + fullTop + 0.01), r: [0, ry, 0], m, t: t1 });
      if (shape === 'rect') {
        const sk = horizontal ? [mid, y + 0.18, edge + dk * -0.03] : [edge + di * -0.03, y + 0.18, mid];
        lv.lower.push({ s: 'box', w: horizontal ? len * TILE : 0.12, h: horizontal ? 0.36 : 0.39, d: horizontal ? 0.12 : len * TILE, p: [sk[0], sk[1] + (horizontal ? 0 : 0.015), sk[2]], r: [0, 0, 0], m: style.trim, t: '#c4bdb0' });
      } else {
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
  // the roof (inside a game): a rock ceiling over every open tile, runs per row at the tile's ceiling; caves bumpy
  if (roof) {
    for (let k = 0; k < rows; k++) for (let i = 0; i < cols; i++) {
      const t = k * cols + i;
      if (!open(t) || shapeOf(t) === 'outdoor') continue;
      const y = stairOf[t] >= 0 ? heightAt(grid, (i + 0.5) * TILE, (k + 0.5) * TILE) : grid.heights[t];
      const ceil = Math.max(6, grid.ceiling[t] || 8), cave = shapeOf(t) !== 'rect';
      const bump = cave ? noise2(i * 0.45, k * 0.45, 33) * 2.2 : 0;
      L(levelOfTile(t)).roof.push({ s: 'box', w: TILE + 0.04, h: 1.2, d: TILE + 0.04, p: [(i + 0.5) * TILE, y + ceil + bump + 0.6, (k + 0.5) * TILE], r: [0, 0, 0], m: cave ? caveWall : style.wall, t: tint(cave ? caveWallTint : style.wallTint, 0.62 + (cave ? noise2(i, k, 5) * 0.2 : 0)) });
    }
  }
  // columns and stalagmites
  for (const c of grid.columns) {
    const t = tileOf(grid, c.x, c.z), y = grid.heights[t], lv = L(levelOfTile(t)), h = roof ? Math.max(c.h ?? 10, (grid.ceiling[t] || 8) + 0.8) : c.h ?? 10;
    if (c.kind === 'stalagmite') {
      lv.lower.push({ s: 'cyl', rt: c.r * 0.55, rb: c.r * 1.15, h: CUT + 0.4, n: 9, p: [c.x, y + (CUT + 0.4) / 2 - 0.2, c.z], r: [0, c.x, 0], m: caveWall, t: tint(caveWallTint, 0.85) });
      lv.upper.push({ s: 'cone', rb: c.r * 0.55, h: Math.max(1, h * 0.45 - CUT), n: 9, p: [c.x, y + CUT + Math.max(1, h * 0.45 - CUT) / 2, c.z], r: [0, 0, 0], m: caveWall, t: tint(caveWallTint, 0.85) });
      lv.upper.push({ s: 'cone', rb: c.r * 0.8, h: h * 0.4, n: 9, p: [c.x + 0.3, y + h - h * 0.2, c.z], r: [Math.PI, 0, 0], m: caveWall, t: tint(caveWallTint, 0.75) });
    } else {
      lv.lower.push({ s: 'box', w: c.r * 2.6, h: 0.5, d: c.r * 2.6, p: [c.x, y + 0.25, c.z], r: [0, 0, 0], m: style.trim, t: '#cfc8bb' });
      lv.lower.push({ s: 'cyl', rt: c.r, rb: c.r * 1.05, h: CUT - 0.5, n: 14, p: [c.x, y + 0.5 + (CUT - 0.5) / 2, c.z], r: [0, 0, 0], m: style.column, t: '#cfc9bd' });
      lv.upper.push({ s: 'cyl', rt: c.r * 0.95, rb: c.r, h: h - CUT - 0.8, n: 14, p: [c.x, y + CUT + (h - CUT - 0.8) / 2, c.z], r: [0, 0, 0], m: style.column, t: '#cfc9bd' });
      lv.upper.push({ s: 'box', w: c.r * 2.8, h: 0.8, d: c.r * 2.8, p: [c.x, y + h - 0.4, c.z], r: [0, 0, 0], m: style.trim, t: '#cfc8bb' });
    }
  }
  // door frames (built rooms)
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
  // mechanisms: the static parts are pieces; the moving parts (portcullis, bar, secret slab, lever arm) are movers
  const moverDefs = [];
  for (const f of grid.features) {
    if (!f.at) continue;
    const y = floorY(f.at[0], f.at[1]);
    if (f.kind === 'gate') moverDefs.push({ kind: f.opens === 'bar' ? 'bar' : 'gate', f, y });
    else if (f.kind === 'secret') moverDefs.push({ kind: 'secret', f, y });
    else if (f.kind === 'lever') { piece('lever-base', [f.at[0], y, f.at[1]], f.facing ?? 0); moverDefs.push({ kind: 'lever', f, y }); }
    else if (f.kind === 'key') { piece('key-pedestal', [f.at[0], y, f.at[1]], f.facing ?? 0); piece('key', [f.at[0], y, f.at[1]], f.facing ?? 0); }
  }
  // dressing: painted pieces, Biome Kit pieces, Tree Kit trees (a kind with no painted piece keeps its old parts)
  for (const a of plan.assets ?? []) {
    const lv = L(levelAt(a.at[0], a.at[2]));
    if (a.kit === 'biomekit') lv.biome.push({ kind: a.art, look: a.seed % 3, x: a.at[0], y: a.at[1], z: a.at[2], rot: a.facing, scale: (BIOME_SIZE[a.art] ?? 1) * (a.scale ?? 1) });
    else if (a.kit === 'treekit') lv.trees.push(a);
    else if (!(PIECE_OF[a.kind] && piece(PIECE_OF[a.kind], a.at, a.facing, { scale: a.scale ?? 1, lightY: Math.min(2, (a.h ?? 1) * 0.6) })))
      lv.lower.push(...place(propParts(a.kind, { look, rng: rngOf(a.seed), S: hk.S, cloth }), a.at, a.facing));
  }
  for (const item of plan.loot ?? []) {
    if (item.feature) continue;
    const id = item.kind === 'chest' ? chestPiece(item.tier ?? 0) : PIECE_OF[item.kind];
    if (!piece(id, item.at, item.facing ?? 0, { lightY: 0.5 }))
      L(levelAt(item.at[0], item.at[2])).lower.push(...place(propParts(item.kind, { look, rng: rngOf(hashText(item.id)), tier: item.tier, S: hk.S, cloth }), item.at, item.facing ?? 0));
  }
  // every trap shows itself (lessons rule 39): its tell as a painted piece on the trap's spot
  // (Far Wilds C4: a tell in an unlit corridor stood as a black lump — "a dark unpainted rock" — every tell now carries a
  // little light of its own, the fire jet's embers glowing, so it reads as the warning it is (lessons rule 39))
  for (const h of plan.hazards ?? []) if (!h.pit && TELL_PIECE[h.kind]) piece(TELL_PIECE[h.kind], h.at, h.facing ?? 0, { lightY: 0.3, glow: TELL_GLOW[h.kind] || TELL_GLOW.any });
  for (const light of (plan.lights ?? []).filter(l => l.kind === 'torch')) piece('torch', light.at, light.facing ?? 0, { lightY: 0 });

  // ------------------------------------------------------------ the geometry, baked
  const lights = (plan.lights ?? []).filter(l => l.kind !== 'sun');
  const outdoorTiles = new Uint8Array(cols * rows);
  for (let t = 0; t < outdoorTiles.length; t++) if (open(t) && shapeOf(t) === 'outdoor') outdoorTiles[t] = 1;
  const baker = makeBaker(grid, lights, outdoorTiles);
  const [{ buildProps }, { PROPS }] = await Promise.all([import('../../biomekit/js/build.js'), import('../../biomekit/js/data.js')]);
  for (const lv of levels.values()) for (const item of lv.biome) {
    const P = PROPS.kinds[item.kind];
    item.scale = P ? (P.sizeIs === 'scale' ? item.scale : item.scale / P.ref) : item.scale;
  }
  const out = new Map();
  let lastYield = performance.now();
  for (const [n, lv] of [...levels].sort((p, q) => p[0] - q[0])) {
    const group = new THREE.Group();
    group.name = `level ${n}`; group.userData.level = n;
    const rec = { group, lower: null, upper: null, roof: null, pieces: null, biome: null, trees: lv.trees };
    for (const name of ['lower', 'upper', 'roof']) {
      const parts = lv[name];
      if (!parts.length) continue;
      if (performance.now() - lastYield > 40) { await new Promise(r => setTimeout(r, 0)); lastYield = performance.now(); }
      const sink = hk.sink();
      addParts(painted, sink, parts, null);
      const geometry = sink.geometry();
      geometry.setAttribute('bake', new THREE.BufferAttribute(baker.vertices(geometry), 3));
      geometry.computeBoundingSphere(); geometry.computeBoundingBox();
      const mesh = new THREE.Mesh(geometry, shellMat);
      mesh.name = `${name} ${n}`; mesh.userData.kind = name; mesh.matrixAutoUpdate = false;
      group.add(mesh); rec[name] = mesh;
      disposables.push(geometry);
      stats.triangles += sink.triangles;
    }
    if (lv.pieces.length) {
      const g = instancePieces(art, lv.pieces, pieceMat, baker.at);
      g.userData.kind = 'pieces';
      group.add(g); rec.pieces = g;
      g.traverse(o => { if (o.isMesh) { disposables.push(o.geometry); stats.triangles += o.geometry.index ? o.geometry.index.count / 3 * o.count : 0; } });
      stats.pieces += g.userData.count;
    }
    if (lv.biome.length) {
      const built = buildProps(lv.biome, { quality });
      built.group.userData.kind = 'biome';
      // S6: fungus and crystals painted for the dark (dungeon materials: painted colour, glow, the baked fire)
      stats.glowing += paintGlow(built.group, { materials: glowMats, bakeAt: baker.at, palettes: style.glow }).count;
      // (Far Wilds C4: rocks, scree, bones and columns take the fire too — they stood dark and flat beside the painted stone)
      const sb = bakeStone(built.group, { bake, bakeAt: baker.at, copies: stoneCopies });
      stats.baked = (stats.baked || 0) + sb.count; disposables.push(...sb.materials);
      group.add(built.group); rec.biome = built.group;
      disposables.push(built);
      stats.props += built.stats.props;
    }
    if (lv.lava.length) group.add(surface(lv.lava, lavaMaterial, disposables));
    if (lv.water.length) group.add(surface(lv.water, waterMaterial, disposables));
    out.set(n, rec);
  }
  // the movers: their own meshes, painted and baked where they stand
  const movers = { gates: [], secrets: [], levers: [], bars: [] };
  const moverMesh = (id, at, facing, scale = 1) => {
    const src = art.pieces.get(id); if (!src) return null;
    const g = src.clone();
    const b = baker.at(at[0], at[1] + 1.5, at[2]) || [0, 0, 0], nV = g.getAttribute('position').count, arr = new Float32Array(nV * 3);
    for (let i = 0; i < nV; i++) arr.set(b, i * 3);
    g.setAttribute('iBake', new THREE.BufferAttribute(arr, 3));
    const m = new THREE.Mesh(g, pieceMat);
    m.position.set(at[0], at[1], at[2]); m.rotation.y = facing;
    if (Array.isArray(scale)) m.scale.set(...scale); else m.scale.setScalar(scale);
    disposables.push(g);
    out.get(levelAt(at[0], at[2]))?.group.add(m);
    return m;
  };
  for (const d of moverDefs) {
    const f = d.f, ceil = Math.max(5, (grid.ceiling[tileOf(grid, f.at[0], f.at[1])] || 8));
    // the gate's bars run across the corridor: facing points along the corridor, the piece's x runs across it
    if (d.kind === 'gate') { const m = moverMesh('portcullis', [f.at[0], d.y, f.at[1]], f.facing, [f.width / 6, Math.max(1, ceil / 5), 1]); if (m) movers.gates.push({ f, mesh: m, y0: d.y, lift: Math.min(ceil, 5) - 0.6 }); }
    else if (d.kind === 'bar') {
      const gm = moverMesh('portcullis', [f.at[0], d.y, f.at[1]], f.facing, [f.width / 6, Math.max(1, ceil / 5), 1]);
      const bm = moverMesh('bar', [f.at[0], d.y + 1.4, f.at[1]], f.facing, [f.width / 6.4, 1, 1]);
      if (gm) movers.gates.push({ f, mesh: gm, y0: d.y, lift: Math.min(ceil, 5) - 0.6 });
      if (bm) movers.bars.push({ f, mesh: bm, y0: d.y + 1.4 });
    } else if (d.kind === 'secret') { const m = moverMesh('secret-slab', [f.at[0], d.y, f.at[1]], f.facing, [f.width / 6.2, Math.max(1, ceil / 5.6), 1]); if (m) movers.secrets.push({ f, mesh: m, y0: d.y, drop: ceil + 0.5 }); }
    else if (d.kind === 'lever') { const m = moverMesh('lever-arm', [f.at[0], d.y + 0.5, f.at[1]], f.facing ?? 0); if (m) movers.levers.push({ f, mesh: m, gate: f.gate }); }
  }
  for (const r of out.values()) r.group.traverse(o => { if (o.isMesh) stats.meshes++; });
  stats.lights = lights.length;
  stats.buildMs = Math.round(performance.now() - t0);

  async function plantTrees(still = () => true) {
    const all = [...out.values()].flatMap(r => r.trees.map(a => ({ a, g: r.group })));
    if (!all.length) return;
    const { makeTree } = await import('../../treekit/js/kit.js');
    for (const { a, g } of all.slice(0, quality === 'low' ? 12 : 18)) {
      await new Promise(resolve => setTimeout(resolve, 30));
      if (!still()) return;
      try {
        const tree = await makeTree(a.art, { seed: a.seed, height: (a.h ?? 10) * (a.scale ?? 1), quality: 'low', shadows: false });
        if (!still()) { tree.userData.dispose?.(); return; }
        tree.position.set(...a.at); tree.rotation.y = a.facing; tree.userData.kind = 'tree';
        g.add(tree);
        disposables.push({ dispose: () => tree.userData.dispose?.() });
      } catch (error) { console.warn('tree', error); }
    }
  }
  return {
    levels: out, lights, bake, movers, stats, art, bakeAt: baker.at, plantTrees, materials: { shell: shellMat, piece: pieceMat, fungus: glowMats.fungus, crystal: glowMats.crystal },
    dispose() { for (const d of disposables) d.dispose?.(); },
  };
}

// ------------------------------------------------------------ fluids
const lavaUniform = { value: 0 };
export const tickFluids = t => { lavaUniform.value = t; tickGlow(t); };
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
function surface(points, mat, disposables) {
  const geometry = new THREE.PlaneGeometry(TILE + 0.02, TILE + 0.02);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geometry, mat, points.length);
  const m = new THREE.Matrix4();
  points.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
  mesh.userData.kind = 'fluid';
  disposables.push(geometry);
  return mesh;
}

// ------------------------------------------------------------ baked light (per vertex / per point, tile line of sight)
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
  const light = (x, y, z, nx, ny, nz, any, skip = 0, cap = 2.2) => {
    const t = tileOf(grid, x + nx * 0.6, z + nz * 0.6);
    if (t < 0 || t >= cols * rows) return null;
    let r = 0, g = 0, b = 0;
    if (outdoor[t]) { const up = 0.55 + 0.45 * Math.max(0, ny); r += sky.r * up * 0.8; g += sky.g * up * 0.8; b += sky.b * up * 0.8; }
    const list = buckets.get(Math.floor(x / cell) * 100003 + Math.floor(z / cell));
    if (list) for (const li of list) {
      const L = lights[li];
      const lx = L.at[0] - x, ly = L.at[1] - y, lz = L.at[2] - z, d = Math.hypot(lx, ly, lz);
      if (d >= L.radius || d < skip) continue;
      const face = any ? 1 : d > 0.01 ? Math.max(0, (lx * nx + ly * ny + lz * nz) / d) : 1;
      if (face <= 0.02 || !sight(li, t)) continue;
      const fall = (1 - d / L.radius) ** 2 * L.intensity * (0.35 + 0.65 * face) * 1.6;
      r += colours[li].r * fall; g += colours[li].g * fall; b += colours[li].b * fall;
    }
    return [Math.min(r, cap), Math.min(g, cap), Math.min(b, cap)];
  };
  return {
    vertices(geometry) {
      const pos = geometry.getAttribute('position'), nrm = geometry.getAttribute('normal');
      const out = new Float32Array(pos.count * 3);
      for (let v = 0; v < pos.count; v++) { const c = light(pos.getX(v), pos.getY(v), pos.getZ(v), nrm.getX(v), nrm.getY(v), nrm.getZ(v), false); if (c) out.set(c, v * 3); }
      return out;
    },
    /** the light reaching a point from every side (a piece standing there) */
    // (a brazier, candles or a torch is not lit by its own flame: fires within 1.2 m are left out, and a piece takes
    // less than the stone, which faces the light — a piece is lit from all sides)
    at: (x, y, z) => light(x, y, z, 0, 0, 0, true, 1.2, 0.9),
  };
}

/** Rough walls: a run of edges split into pieces of 1-3 tiles (same split for the same run). */
function splitRun(count, seed) {
  const rng = rngOf(seed), out = [];
  let at = 0;
  while (at < count) { const len = Math.min(count - at, rng.int(1, 3)); out.push([at, len]); at += len; }
  return out;
}
