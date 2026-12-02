// Dungeon Kit — the tile layout. A theme brief (data/themes/*.json) + a seed → a grid Oathwild can walk.
// Pure: no DOM, no fetch, seeded dice only.
//
//   layoutDungeon(brief, purposes, seed) → grid
//
// The grid has every field Oathwild's createWalk(plan) reads (cols, rows, tile, cells, tiles, heights, ceiling,
// columns, stairs, features) plus the rooms, corridors, doors, entrances, exits and levels its renderer and encounter
// planner read — the same names and meanings as prototypes/oathwild/js/world/dungeon/plan.js. Additions: `region`
// (which room or corridor owns each tile), room `purpose`, `shape` (rect | cave | outdoor), `depth`, `heart`
// (the most open floor spot), corridor `loop` / `shortcut`, and pit features (water, lava, chasm).
//
// Like Oathwild, every level shares ONE plane: each level is lower than the one before and is joined to it by a long
// ramp, so floors never stack. The spacious rule holds: rooms ≥ 16 m, corridors 6-8 m wide, ceilings ≥ 7 m.
import {
  TILE, CODE, DIRS, OPP, DIR_FACING, r2, hashText, rngOf, noise2, rectM, rampY,
  distanceField, flood, roomLanes, tileOf, centre,
} from './grid.js';

const MARGIN = 2;           // tiles of rock between two unrelated rooms or corridors (4 m walls)
const BORDER = 4;           // tiles of rock round the whole plan
const RAMP_SLOPE = 0.27;    // the steepest ramp: 0.27 m rise per metre (~15°)
const OUTDOOR_CEILING = 60; // open sky: the camera's limit, not a roof

export function layoutDungeon(brief, purposes, seed = 1) {
  const base = ((seed >>> 0) ^ hashText(brief.id)) >>> 0;
  for (let attempt = 0; attempt < 200; attempt++) {
    const rng = rngOf((base + attempt * 7919) >>> 0);
    const laid = layOut(brief, purposes, rng);
    if (!laid) continue;
    const loops = findLoops(laid, brief, rng);
    if (brief.shortcut && !loops.some(loop => loop.shortcut)) continue;
    const grid = finish(brief, purposes, seed, attempt, laid, loops, rng);
    if (grid) return grid;
  }
  throw new Error(`Dungeon Kit could not lay out ${brief.id}`);
}

// ---------------------------------------------------------------- rooms on a tile plane

function makeRoom(spec, level, li, purposes, rng, n) {
  const K = purposes.purposes[spec.purpose];
  if (!K) throw new Error(`Unknown room purpose ${spec.purpose}`);
  const shape = spec.shape ?? K.shape ?? 'rect';
  const grow = shape === 'rect' ? 0 : 3;
  const pick = (range, want) => Math.max(8, Math.round((want ?? rng.range(range[0], range[1])) / TILE)) + grow;
  return {
    id: spec.id || `${level.id}-${spec.purpose}-${n}`, purpose: spec.purpose, shape,
    level: li + 1, levelIndex: li, levelId: level.id,
    w: pick(K.size[0], spec.size?.[0]), h: pick(K.size[1], spec.size?.[1]),
    y: level.y ?? -li * 8,
    ceiling: shape === 'outdoor' ? OUTDOOR_CEILING : r2(spec.ceiling ?? rng.range(K.ceil[0], K.ceil[1])),
    x: 0, z: 0, inDir: null, parent: null, spec,
  };
}
const inflate = (r, m) => ({ x: r.x - m, z: r.z - m, w: r.w + 2 * m, h: r.h + 2 * m });
const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.h && b.z < a.z + a.h;
const rampTiles = dy => Math.max(10, Math.ceil(Math.abs(dy) / TILE / RAMP_SLOPE));

function layOut(brief, purposes, rng) {
  const rooms = [], corridors = [];
  const free = (rect, skip) => !rooms.some(r => !skip.includes(r) && hits(rect, r)) && !corridors.some(c => hits(rect, c.rect));
  function attach(P, C, ramp) {
    for (const d of rng.shuffle(Object.keys(DIRS)).filter(dir => dir !== OPP[P.inDir])) for (let t = 0; t < 6; t++) {
      const outdoor = P.shape === 'outdoor' && C.shape === 'outdoor';
      const cw = ramp ? 4 : outdoor ? 4 : rng.int(3, 4);
      const gl = ramp ? rampTiles(C.y - P.y) : outdoor ? rng.int(4, 8) : rng.int(3, 6);
      const horiz = d === 'E' || d === 'W';
      const pa = horiz ? P.x : P.z, pl = horiz ? P.w : P.h, pb = horiz ? P.z : P.x, pw = horiz ? P.h : P.w;
      const cl = horiz ? C.w : C.h, cwid = horiz ? C.h : C.w;
      // cave and outdoor rooms keep their doors away from the corners the carving eats
      const inset = P.shape === 'rect' ? 1 : Math.ceil(pw * 0.25);
      const cinset = C.shape === 'rect' ? 1 : Math.ceil(cwid * 0.25);
      if (pw - 2 * inset - cw < 0 || cwid - 2 * cinset - cw < 0) continue;
      const cb = pb + inset + rng.int(0, pw - 2 * inset - cw);
      const lo = cb + cw + cinset - cwid, hi = cb - cinset;
      if (hi < lo) continue;
      const childB = rng.int(lo, hi);
      const fwd = d === 'E' || d === 'S';
      const ca = fwd ? pa + pl : pa - gl;
      const childA = fwd ? pa + pl + gl : pa - gl - cl;
      const rect = horiz ? { x: ca, z: cb, w: gl, h: cw } : { x: cb, z: ca, w: cw, h: gl };
      const cr = horiz ? { x: childA, z: childB, w: C.w, h: C.h } : { x: childB, z: childA, w: C.w, h: C.h };
      if (!free(inflate(cr, MARGIN), [])) continue;
      const side = horiz ? { x: rect.x, z: rect.z - MARGIN, w: rect.w, h: rect.h + 2 * MARGIN } : { x: rect.x - MARGIN, z: rect.z, w: rect.w + 2 * MARGIN, h: rect.h };
      if (!free(side, [P])) continue;
      Object.assign(C, cr, { inDir: d, parent: P.id });
      rooms.push(C);
      corridors.push({ id: `c-${P.id}-${C.id}`, a: P.id, b: C.id, rect, width: cw, dir: d, level: C.level,
        ramp: ramp ? { y0: P.y, y1: C.y } : null, gate: C.spec.gate ? `gate-${C.id}` : null, secret: C.spec.secret ? `secret-${C.id}` : null });
      return true;
    }
    return false;
  }
  let previous = null, n = 0;
  for (const [li, level] of brief.levels.entries()) {
    const levelRooms = [];
    for (const spec of level.rooms) {
      const room = makeRoom(spec, level, li, purposes, rng, n++);
      if (!previous) { room.x = -Math.floor(room.w / 2); room.z = -Math.floor(room.h / 2); rooms.push(room); }
      else if (!attach(previous, room, previous.levelIndex !== li)) return null;
      levelRooms.push(room);
      previous = room;
    }
    for (const spec of level.branches ?? []) {
      const room = makeRoom(spec, level, li, purposes, rng, n++);
      const parents = spec.after ? rooms.filter(r => r.id === spec.after)
        : rng.shuffle(levelRooms.filter(r => !r.spec.gate && !r.spec.secret && !r.spec.boss && !r.spec.entrance));
      if (!parents.some(parent => attach(parent, room, parent.levelIndex !== li))) return null;
      levelRooms.push(room);
    }
  }
  return { rooms, corridors };
}

// ---------------------------------------------------------------- loops and the barred shortcut

/** Extra straight corridors between rooms that are far apart in the tree. Never into a gated, secret or boss part. */
function findLoops({ rooms, corridors }, brief, rng) {
  const byId = new Map(rooms.map(r => [r.id, r]));
  const neighbours = new Map(rooms.map(r => [r.id, []]));
  for (const c of corridors) { neighbours.get(c.a).push(c.b); neighbours.get(c.b).push(c.a); }
  const locked = new Set();
  for (const r of rooms) {
    let at = r;
    while (at) {
      if (at.spec.gate || at.spec.secret || at.spec.boss) { locked.add(r.id); break; }
      at = byId.get(at.parent);
    }
  }
  const depth = new Map([[rooms[0].id, 0]]);
  const order = [rooms[0].id];
  for (const id of order) for (const next of neighbours.get(id)) if (!depth.has(next)) { depth.set(next, depth.get(id) + 1); order.push(next); }
  const treeDistance = (a, b) => {
    const seen = new Map([[a, 0]]), queue = [a];
    for (const id of queue) { if (id === b) return seen.get(id); for (const next of neighbours.get(id)) if (!seen.has(next)) { seen.set(next, seen.get(id) + 1); queue.push(next); } }
    return Infinity;
  };
  const chosen = [];
  const blocked = rect => rooms.some(r => hits(rect, r)) || corridors.some(c => hits(rect, c.rect)) || chosen.some(c => hits(inflate(rect, 1), c.rect));
  const candidates = [];
  const open = rooms.filter(r => !locked.has(r.id) && r.shape !== 'outdoor');
  for (const A of open) for (const B of open) {
    if (A === B || neighbours.get(A.id).includes(B.id)) continue;
    for (const axis of ['z', 'x']) {
      const along = axis === 'z' ? ['z', 'h'] : ['x', 'w'], across = axis === 'z' ? ['x', 'w'] : ['z', 'h'];
      const gap = B[along[0]] - (A[along[0]] + A[along[1]]);
      if (gap < 3 || gap > 26) continue;
      const cw = 3;
      const insetA = A.shape === 'rect' ? 1 : Math.ceil(A[across[1]] * 0.25), insetB = B.shape === 'rect' ? 1 : Math.ceil(B[across[1]] * 0.25);
      const lo = Math.max(A[across[0]] + insetA, B[across[0]] + insetB), hi = Math.min(A[across[0]] + A[across[1]] - insetA, B[across[0]] + B[across[1]] - insetB);
      if (hi - lo < cw) continue;
      const dy = B.y - A.y;
      if (dy && Math.abs(dy) > gap * TILE * RAMP_SLOPE) continue;
      const c0 = lo + Math.floor((hi - lo - cw) / 2);
      const rect = axis === 'z' ? { x: c0, z: A.z + A.h, w: cw, h: gap } : { x: A.x + A.w, z: c0, w: gap, h: cw };
      const side = axis === 'z' ? { x: rect.x - MARGIN, z: rect.z, w: rect.w + 2 * MARGIN, h: rect.h } : { x: rect.x, z: rect.z - MARGIN, w: rect.w, h: rect.h + 2 * MARGIN };
      if (rooms.some(r => hits(side, r)) || corridors.some(c => hits(side, c.rect))) continue;
      const dist = treeDistance(A.id, B.id);
      if (dist < 3) continue;
      const deep = depth.get(B.id) >= depth.get(A.id);
      candidates.push({ A, B, rect, side, dist, dir: axis === 'z' ? 'S' : 'E', dy, shallow: deep ? A : B, deepRoom: deep ? B : A, width: cw });
    }
  }
  candidates.sort((p, q) => q.dist - p.dist || rng() - 0.5);
  const want = (brief.loops ?? 0) + (brief.shortcut ? 1 : 0);
  for (const cand of candidates) {
    if (chosen.length >= want) break;
    if (blocked(cand.side)) continue;
    if (chosen.some(c => (c.a === cand.A.id && c.b === cand.B.id) || (c.a === cand.B.id && c.b === cand.A.id))) continue;
    const shortcut = brief.shortcut && !chosen.some(c => c.shortcut);
    chosen.push({
      id: `${shortcut ? 'shortcut' : 'loop'}-${cand.A.id}-${cand.B.id}`, a: cand.A.id, b: cand.B.id, rect: cand.rect, width: cand.width,
      dir: cand.dir, level: cand.A.level, ramp: cand.dy ? { y0: cand.A.y, y1: cand.B.y } : null, loop: true, shortcut,
      // the bar sits at the deep end: from the shallow side you see the deep room through it but cannot lift it
      gate: shortcut ? `bar-${cand.A.id}-${cand.B.id}` : null, gateAt: shortcut ? (cand.deepRoom === cand.B ? 'b' : 'a') : null,
      barRoom: shortcut ? cand.deepRoom.id : null, secret: null,
    });
  }
  return chosen;
}

// ---------------------------------------------------------------- the grid

function finish(brief, purposes, seed, attempt, { rooms, corridors: tree }, loops, rng) {
  const corridors = [...tree, ...loops];
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const r of [...rooms, ...corridors.map(c => c.rect)]) {
    minX = Math.min(minX, r.x); minZ = Math.min(minZ, r.z); maxX = Math.max(maxX, r.x + r.w); maxZ = Math.max(maxZ, r.z + r.h);
  }
  const sx = BORDER - minX, sz = BORDER - minZ;
  for (const r of rooms) { r.x += sx; r.z += sz; }
  for (const c of corridors) { c.rect.x += sx; c.rect.z += sz; }
  const cols = maxX - minX + 2 * BORDER, rows = maxZ - minZ + 2 * BORDER, N = cols * rows;
  const cells = new Uint8Array(N), heights = new Float32Array(N), ceiling = new Float32Array(N), region = new Int16Array(N).fill(-1);
  const idx = (i, k) => k * cols + i;
  const byId = new Map(rooms.map(r => [r.id, r]));
  const roomIndex = new Map(rooms.map((r, i) => [r.id, i]));
  const features = [], doors = [], stairs = [];
  const grid = { cols, rows, tile: TILE, cells, heights, ceiling, region, rooms: [], corridors: [], doors, stairs, features, columns: [] };

  // rooms first as full rectangles; cave and outdoor rooms are carved down after the doors are known
  rooms.forEach((r, ri) => {
    for (let k = r.z; k < r.z + r.h; k++) for (let i = r.x; i < r.x + r.w; i++) {
      const t = idx(i, k); cells[t] = CODE.FLOOR; heights[t] = r.y; ceiling[t] = r.ceiling; region[t] = ri;
    }
  });
  // corridors (ramps slope from room a to room b)
  corridors.forEach((c, ci) => {
    const R = c.rect, horiz = c.dir === 'E' || c.dir === 'W', fwd = c.dir === 'E' || c.dir === 'S';
    const A = byId.get(c.a), B = byId.get(c.b);
    const outdoor = A.shape === 'outdoor' && B.shape === 'outdoor';
    c.ceiling = outdoor ? OUTDOOR_CEILING : r2(c.ramp ? 9 : rng.range(7, 8.5));
    let ramp = null;
    if (c.ramp) {
      const start = (fwd ? (horiz ? R.x : R.z) : (horiz ? R.x + R.w : R.z + R.h)) * TILE;
      ramp = { id: `stair-${c.a}-${c.b}`, from: A.level, to: B.level, rect: rectM(R), axis: horiz ? 'x' : 'z',
        start, sign: fwd ? 1 : -1, len: (horiz ? R.w : R.h) * TILE, y0: c.ramp.y0, y1: c.ramp.y1, tiles: { ...R } };
      stairs.push(ramp);
    }
    for (let k = R.z; k < R.z + R.h; k++) for (let i = R.x; i < R.x + R.w; i++) {
      const t = idx(i, k);
      cells[t] = CODE.FLOOR; ceiling[t] = c.ceiling; region[t] = rooms.length + ci;
      heights[t] = ramp ? r2(rampY(ramp, (i + 0.5) * TILE, (k + 0.5) * TILE)) : A.y;
    }
    const mid = horiz ? (R.z + R.h / 2) * TILE : (R.x + R.w / 2) * TILE;
    const endA = (fwd ? (horiz ? R.x : R.z) : (horiz ? R.x + R.w : R.z + R.h)) * TILE;
    const endB = (fwd ? (horiz ? R.x + R.w : R.z + R.h) : (horiz ? R.x : R.z)) * TILE;
    const pt = a => horiz ? [r2(a), r2(mid)] : [r2(mid), r2(a)];
    const gateEnd = c.gate ? (c.gateAt ?? 'b') : null;
    doors.push({ id: `door-${c.id}-a`, room: c.a, corridor: c.id, at: pt(endA), facing: DIR_FACING[c.dir], width: c.width * TILE,
      kind: c.secret ? 'secret' : gateEnd === 'a' ? 'gate' : 'open' });
    doors.push({ id: `door-${c.id}-b`, room: c.b, corridor: c.id, at: pt(endB), facing: DIR_FACING[OPP[c.dir]], width: c.width * TILE,
      kind: gateEnd === 'b' ? 'gate' : 'open' });
    const rowTiles = atStart => {
      const out = [];
      const a = atStart === fwd ? (horiz ? R.x : R.z) : (horiz ? R.x + R.w - 1 : R.z + R.h - 1);
      for (let b = 0; b < (horiz ? R.h : R.w); b++) out.push(horiz ? idx(a, R.z + b) : idx(R.x + b, a));
      return out;
    };
    if (c.gate) {
      const atA = gateEnd === 'a';
      const tiles = rowTiles(atA);
      for (const t of tiles) cells[t] = CODE.GATE;
      const end = atA ? endA + (fwd ? 1 : -1) : endB - (fwd ? 1 : -1);
      const spec = byId.get(c.b).spec.gate ?? {};
      features.push({ id: c.gate, kind: 'gate', room: atA ? c.a : c.b, corridor: c.id, tiles, at: pt(end), facing: DIR_FACING[c.dir],
        width: c.width * TILE, open: false, opens: c.shortcut ? 'bar' : spec.key ? 'key' : 'lever',
        controlRoom: c.shortcut ? c.barRoom : spec.key ?? spec.lever });
    }
    if (c.secret) {
      const tiles = rowTiles(true);
      for (const t of tiles) cells[t] = CODE.SECRET;
      features.push({ id: c.secret, kind: 'secret', room: c.b, from: c.a, corridor: c.id, tiles, at: pt(endA + (fwd ? 1 : -1)),
        facing: DIR_FACING[c.dir], width: c.width * TILE, open: false });
    }
  });

  // carve cave and outdoor rooms into rough shapes, always keeping a lane from every door to the middle
  rooms.forEach((r, ri) => {
    if (r.shape === 'rect') return;
    const salt = hashText(`${seed}:${r.id}`) & 0xffff;
    const cx = r.x + r.w / 2, cz = r.z + r.h / 2;
    const keep = new Uint8Array(r.w * r.h);
    const radial = (i, k) => Math.hypot((i + 0.5 - cx) / (r.w / 2), (k + 0.5 - cz) / (r.h / 2));
    for (let k = r.z; k < r.z + r.h; k++) for (let i = r.x; i < r.x + r.w; i++) {
      const rad = radial(i, k), n = noise2(i / 3.2, k / 3.2, salt);
      const limit = (r.shape === 'outdoor' ? 0.8 : 0.74) + 0.3 * n;
      if (rad < 0.6 || rad < limit) keep[(k - r.z) * r.w + (i - r.x)] = 1;
    }
    for (const door of doors.filter(d => d.room === r.id)) {
      const corridor = corridors.find(c => c.id === door.corridor), wide = corridor.width;
      const horiz = corridor.dir === 'E' || corridor.dir === 'W';
      const acrossStart = horiz ? corridor.rect.z : corridor.rect.x;
      for (let b = -1; b <= wide; b++) {
        for (let step = 0; step < Math.max(r.w, r.h); step++) {
          // walk inward from the door edge until the always-kept middle
          const inwardSign = -Math.sign(Math.sin(door.facing) || Math.cos(door.facing));
          let i, k;
          if (horiz) { k = acrossStart + b; i = Math.floor(door.at[0] / TILE) + (Math.sin(door.facing) > 0 ? -1 - step : step); }
          else { i = acrossStart + b; k = Math.floor(door.at[1] / TILE) + (Math.cos(door.facing) > 0 ? -1 - step : step); }
          void inwardSign;
          if (i < r.x || k < r.z || i >= r.x + r.w || k >= r.z + r.h) continue;
          if (b < 0 || b >= wide) { if (step > 3) break; }
          keep[(k - r.z) * r.w + (i - r.x)] = 1;
          if (radial(i, k) < 0.55) break;
        }
      }
    }
    // only what joins the middle stays
    const start = idx(Math.floor(cx), Math.floor(cz));
    const pass = new Uint8Array(N);
    for (let k = r.z; k < r.z + r.h; k++) for (let i = r.x; i < r.x + r.w; i++) if (keep[(k - r.z) * r.w + (i - r.x)]) pass[idx(i, k)] = 1;
    const joined = flood(grid, pass, [start]);
    for (let k = r.z; k < r.z + r.h; k++) for (let i = r.x; i < r.x + r.w; i++) {
      const t = idx(i, k);
      if (!joined[t]) { cells[t] = CODE.ROCK; heights[t] = 0; ceiling[t] = 0; region[t] = -1; }
    }
  });

  // rough tunnel walls between cave rooms: widen by a tile here and there, never at the ends (doors, gates)
  corridors.forEach((c, ci) => {
    const A = byId.get(c.a), B = byId.get(c.b);
    if (c.ramp || (A.shape === 'rect' && B.shape === 'rect')) return;
    const R = c.rect, horiz = c.dir === 'E' || c.dir === 'W', len = horiz ? R.w : R.h;
    const salt = hashText(c.id) & 0xffff;
    for (let s = 2; s < len - 2; s++) for (const side of [-1, 1]) {
      if (noise2(s / 2.5, side * 7, salt) < 0.5) continue;
      const i = horiz ? R.x + s : side < 0 ? R.x - 1 : R.x + R.w;
      const k = horiz ? (side < 0 ? R.z - 1 : R.z + R.h) : R.z + s;
      const t = idx(i, k);
      if (cells[t] !== CODE.ROCK) continue;
      let clear = true;
      for (let dk = -1; dk <= 1 && clear; dk++) for (let di = -1; di <= 1; di++) {
        const n = idx(i + di, k + dk);
        if (cells[n] !== CODE.ROCK && region[n] !== rooms.length + ci) { clear = false; break; }
      }
      if (!clear) continue;
      cells[t] = CODE.FLOOR; heights[t] = A.y; ceiling[t] = c.ceiling; region[t] = rooms.length + ci;
    }
  });

  // the heart of each room: the floor tile with the most room round it (ties: nearest the middle)
  const heartOf = (ri, field) => {
    const r = rooms[ri], cx = (r.x + r.w / 2) * TILE, cz = (r.z + r.h / 2) * TILE;
    let best = -1, score = -Infinity;
    for (let k = r.z; k < r.z + r.h; k++) for (let i = r.x; i < r.x + r.w; i++) {
      const t = idx(i, k);
      if (region[t] !== ri || cells[t] !== CODE.FLOOR) continue;
      const [x, z] = centre(grid, t);
      const s = Math.min(field[t], 6) * 10 - Math.hypot(x - cx, z - cz);
      if (s > score) { score = s; best = t; }
    }
    return best;
  };
  const floorOpen = () => { const open = new Uint8Array(N); for (let t = 0; t < N; t++) open[t] = cells[t] === CODE.FLOOR ? 1 : 0; return open; };
  grid.rooms = rooms.map(r => ({ id: r.id }));
  let field = distanceField(grid, floorOpen());
  let hearts = rooms.map((_, ri) => heartOf(ri, field));
  const lanesOf = ri => roomLanes(grid, ri, region, hearts[ri]);

  // pits: a chasm with one bridge, or pools of water / lava, never on a lane
  rooms.forEach((r, ri) => {
    const K = purposes.purposes[r.purpose];
    const fluid = r.spec.pool ?? (r.spec.chasm ? 'chasm' : K.pool);
    if (!fluid) return;
    const lanes = lanesOf(ri);
    const near = new Set();
    for (const t of lanes) for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) near.add(t + dk * cols + di);
    const pools = r.purpose === 'arena' ? rng.int(2, 3) : 1;
    for (let p = 0; p < pools; p++) {
      const spots = [];
      for (let k = r.z; k < r.z + r.h; k++) for (let i = r.x; i < r.x + r.w; i++) {
        const t = idx(i, k);
        if (region[t] === ri && cells[t] === CODE.FLOOR && field[t] >= 4 && !near.has(t)) spots.push(t);
      }
      if (!spots.length) break;
      const mid = rng.pick(spots), [mx, mz] = centre(grid, mid);
      const radius = (r.purpose === 'arena' ? rng.range(4, 6) : rng.range(2.6, 4.2)) * TILE;
      const salt = hashText(`${r.id}:pool${p}`) & 0xffff;
      const dug = [];
      for (let k = r.z; k < r.z + r.h; k++) for (let i = r.x; i < r.x + r.w; i++) {
        const t = idx(i, k);
        if (region[t] !== ri || cells[t] !== CODE.FLOOR || near.has(t)) continue;
        const [x, z] = centre(grid, t);
        if (Math.hypot(x - mx, z - mz) < radius * (0.75 + 0.45 * noise2(i / 2, k / 2, salt))) dug.push(t);
      }
      if (dug.length < 4) continue;
      for (const t of dug) cells[t] = CODE.CHASM;
      // the room must still join up: every lane tile reachable from the heart, any cut-off floor joins the pit
      const pass = new Uint8Array(N);
      for (let t = 0; t < N; t++) pass[t] = region[t] === ri && cells[t] === CODE.FLOOR ? 1 : 0;
      const joined = flood(grid, pass, [hearts[ri]]);
      if ([...lanes].some(t => !joined[t])) { for (const t of dug) cells[t] = CODE.FLOOR; continue; }
      for (let k = r.z; k < r.z + r.h; k++) for (let i = r.x; i < r.x + r.w; i++) {
        const t = idx(i, k);
        if (pass[t] && !joined[t]) { cells[t] = CODE.CHASM; dug.push(t); }
      }
      features.push({ id: `pit-${r.id}-${p}`, kind: 'pit', fluid, room: r.id, cells: dug, at: [r2(mx), r2(mz)],
        depth: fluid === 'water' ? 3 : fluid === 'lava' ? 1.5 : 30 });
    }
  });
  field = distanceField(grid, floorOpen());
  hearts = rooms.map((_, ri) => heartOf(ri, field));

  // columns: pillared halls in rows (Oathwild's spacing: ≥ 6 m lanes), stalagmites in caves (≥ 6 m clear round)
  const columns = [];
  rooms.forEach((r, ri) => {
    const K = purposes.purposes[r.purpose];
    if (r.shape === 'rect' && K.columns) columns.push(...rowsOfColumns(r, K.columns, rng));
    else if (r.shape === 'cave' && K.cave === 'stalagmites') {
      const lanes = lanesOf(ri), placed = [];
      const spots = rng.shuffle(Array.from({ length: N }, (_, t) => t).filter(t => region[t] === ri && cells[t] === CODE.FLOOR && field[t] >= 4 && !lanes.has(t)));
      for (const t of spots) {
        if (placed.length >= Math.min(4, 1 + Math.floor(r.w * r.h / 160))) break;
        const [x, z] = centre(grid, t);
        if (placed.some(p => Math.hypot(p.x - x, p.z - z) < 10)) continue;
        placed.push({ x: r2(x), z: r2(z), r: r2(rng.range(1.1, 1.7)), h: r.ceiling, room: r.id, kind: 'stalagmite' });
      }
      columns.push(...placed);
    }
  });
  grid.columns = columns;

  // levers, keys and bars for the gates
  for (const gate of features.filter(f => f.kind === 'gate')) {
    const ri = roomIndex.get(gate.controlRoom);
    if (ri === undefined) throw new Error(`Gate ${gate.id} names control room ${gate.controlRoom}, which is not in the plan`);
    const room = rooms[ri];
    let at, facing;
    if (gate.opens === 'bar') {
      // beside the barred door, on the deep side
      const door = doors.find(d => d.corridor === gate.corridor && d.room === room.id);
      const inward = [-Math.sin(door.facing), -Math.cos(door.facing)];
      const side = [inward[1], -inward[0]];
      at = [r2(door.at[0] + inward[0] * 2.5 + side[0] * (door.width / 2 + 1)), r2(door.at[1] + inward[1] * 2.5 + side[1] * (door.width / 2 + 1))];
      const t = tileOf(grid, at[0], at[1]);
      if (t < 0 || cells[t] !== CODE.FLOOR) at = [r2(door.at[0] + inward[0] * 3), r2(door.at[1] + inward[1] * 3)];
      facing = r2(door.facing);
    } else ({ at, facing } = wallSpot(grid, ri, region, hearts[ri], lanesOf(ri), doors, rng, columns));
    const id = `${gate.opens}-${gate.id}`;
    gate.lever = id;
    gate.leverRoom = room.id;
    features.push({ id, kind: gate.opens === 'key' ? 'key' : 'lever', mechanism: gate.opens, room: room.id, at, facing, gate: gate.id });
  }
  for (const secret of features.filter(f => f.kind === 'secret')) secret.searchAt = secret.at;

  // entrances and exits: the far side of the room from its first door, facing it
  const entrances = [], exits = [];
  const farSpot = (r, ri) => {
    const door = doors.find(d => d.room === r.id);
    const [hx, hz] = centre(grid, hearts[ri]);
    let dx = hx - door.at[0], dz = hz - door.at[1];
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    let best = hearts[ri];
    for (let reach = 2; reach < 40; reach += 1) {
      const t = tileOf(grid, hx + dx * reach, hz + dz * reach);
      if (t < 0 || region[t] !== ri || cells[t] !== CODE.FLOOR || field[t] < 2) break;
      best = t;
    }
    const at = centre(grid, best).map(r2);
    return { at, facing: r2(Math.atan2(door.at[0] - at[0], door.at[1] - at[1])), level: r.level, room: r.id };
  };
  rooms.forEach((r, ri) => {
    if (r.spec.entrance) entrances.push({ id: r.spec.entrance, ...farSpot(r, ri) });
    if (r.spec.exit) exits.push({ id: r.spec.exit, ...farSpot(r, ri) });
  });

  // where feet may stand with every gate and secret shut (Oathwild's `tiles`)
  const tiles = new Array(N).fill(0);
  for (let t = 0; t < N; t++) tiles[t] = cells[t] === CODE.FLOOR ? 1 : 0;
  for (const c of columns) {
    for (let k = Math.max(0, Math.floor((c.z - c.r) / TILE)); k <= Math.min(rows - 1, Math.floor((c.z + c.r) / TILE)); k++)
      for (let i = Math.max(0, Math.floor((c.x - c.r) / TILE)); i <= Math.min(cols - 1, Math.floor((c.x + c.r) / TILE)); i++)
        if (Math.hypot((i + 0.5) * TILE - c.x, (k + 0.5) * TILE - c.z) < c.r) tiles[idx(i, k)] = 0;
  }
  const depthOf = new Map([[rooms[0].id, 0]]);
  const queue = [rooms[0].id];
  for (const id of queue) for (const c of tree) {
    const other = c.a === id ? c.b : c.b === id ? c.a : null;
    if (other && !depthOf.has(other)) { depthOf.set(other, depthOf.get(id) + 1); queue.push(other); }
  }
  const levels = brief.levels.map((L, li) => ({
    n: li + 1, id: L.id, name: L.name, monsterLevel: L.monsterLevel, y: L.y ?? -li * 8,
    rooms: rooms.filter(r => r.levelIndex === li).map(r => r.id),
  }));
  return Object.assign(grid, {
    id: brief.id, name: brief.name, seed, attempt, origin: [0, 0],
    cells: Array.from(cells), tiles, heights: Array.from(heights, r2), ceiling: Array.from(ceiling, r2), region,
    levels, entrances, exits,
    rooms: rooms.map((r, ri) => ({
      id: r.id, kind: r.purpose, purpose: r.purpose, shape: r.shape, level: r.level, levelId: r.levelId,
      rect: rectM(r), tiles: { x: r.x, z: r.z, w: r.w, h: r.h }, y: r.y, ceiling: r.ceiling, inDir: r.inDir, parent: r.parent,
      depth: depthOf.get(r.id) ?? 0, heart: centre(grid, hearts[ri]).map(r2),
      gate: !!r.spec.gate, secret: !!r.spec.secret, boss: !!r.spec.boss, entrance: r.spec.entrance || null, exit: r.spec.exit || null,
      hoard: !!r.spec.hoard, spec: undefined,
    })),
    corridors: corridors.map(c => ({
      id: c.id, a: c.a, b: c.b, rect: rectM(c.rect), tiles: { ...c.rect }, width: c.width * TILE, dir: c.dir, level: c.level,
      ceiling: c.ceiling, ramp: !!c.ramp, gate: c.gate, secret: c.secret, loop: !!c.loop, shortcut: !!c.shortcut,
    })),
  });
}

/** Columns 2-3 m thick in rows, ≥ 6 m from the walls and from each other (Oathwild's columnsFor). */
function rowsOfColumns(r, pattern, rng) {
  const rad = r2(rng.range(1.0, 1.4));
  const inset = 6 + rad + 0.5;
  const s = r2(Math.max(2 * rad + 6.5, rng.range(10, 12.5)));
  const [x0, z0, x1, z1] = rectM(r), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const line = (lo, hi, c) => { const avail = hi - lo - 2 * inset; if (avail < 0) return []; const n = Math.floor(avail / s) + 1; return Array.from({ length: n }, (_, j) => c + (j - (n - 1) / 2) * s); };
  const xs = line(x0, x1, cx), zs = line(z0, z1, cz);
  const alongX = r.inDir === 'E' || r.inDir === 'W';
  const out = [];
  for (const [a, x] of xs.entries()) for (const [b, z] of zs.entries()) {
    if (pattern === 'aisles' && (alongX ? (b !== 0 && b !== zs.length - 1) : (a !== 0 && a !== xs.length - 1))) continue;
    out.push({ x: r2(x), z: r2(z), r: rad, h: r.ceiling, room: r.id, kind: 'column' });
  }
  return out;
}

/** A floor spot against a wall, off the lanes, as far from the doors as the room allows. */
export function wallSpot(grid, ri, region, heart, lanes, doors, rng, columns = []) {
  const room = grid.rooms[ri], { cols } = grid;
  const myDoors = doors.filter(d => d.room === room.id);
  let best = null, score = -Infinity;
  for (let t = 0; t < grid.cells.length; t++) {
    if (region[t] !== ri || grid.cells[t] !== CODE.FLOOR || lanes.has(t)) continue;
    const wall = [[0, -1], [0, 1], [-1, 0], [1, 0]].find(([di, dk]) => grid.cells[t + dk * cols + di] === CODE.ROCK);
    if (!wall) continue;
    const [x, z] = centre(grid, t);
    if (columns.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 1.5)) continue;
    const s = Math.min(...myDoors.map(d => Math.hypot(d.at[0] - x, d.at[1] - z)), 60) + rng() * 4;
    if (s > score) { score = s; best = { t, wall }; }
  }
  const [x, z] = centre(grid, best?.t ?? heart);
  const [di, dk] = best?.wall ?? [0, 0];
  const at = [r2(x + di * 0.4), r2(z + dk * 0.4)];
  return { at, facing: r2(Math.atan2(-di, -dk)) };
}
