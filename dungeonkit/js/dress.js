// Dungeon Kit — the dressing pass: who lives where, what lies about, what lights it, what bites. Pure and seeded.
//
//   dressDungeon(grid, brief, purposes, seed, { purposeOf }) → {
//     rooms:      [{ id, name, purpose, condition, sets }]          what each room became (names are unique)
//     encounters: [{ id, kind, area, level, threat, home, notice, members: [{ monster, role, level, at, facing, lead? }], route? }]
//     loot:       [{ id, kind, area, at, facing, tier, hidden?, guardedBy? }]
//     hazards:    [{ id, kind, area, at, size, facing, trigger, tell, tier }]   traps + pits (pits come from the grid)
//     lights:     [{ id, kind, area, at, facing?, color, radius, intensity, flicker }]
//     assets:     [{ id, kit, kind, art?, area, at, facing, seed, scale, solid, r, h, set }]  set dressing anchors
//     events:     [{ id, kind, area, at, to?, facing?, width?, note }]  boss-fight anchors
//     optional:   [{ id, kind, area, name, at }]                  side objectives
//     colliders:  [{ id, kind: 'prop', prop, room, at: [x, z], r, h, solid: true }]  → grid.features (walk.js reads them)
//   }
//
// Every solid piece keeps off the room's walking lanes (door ↔ door ↔ heart, 3 tiles wide) and off door mouths, so a
// dressed room never blocks itself; validate.js checks that again on the finished grid. Same grid + seed → same result.
import { TILE, CODE, r2, hashText, rngOf, regionMap, regionTiles, roomLanes, distanceField, flood, tileOf, centre, heightAt, passMap } from './grid.js';

const ROLE_THREAT = { minion: 0.5, skirmisher: 0.8, melee: 1, ranged: 1, caster: 1.2, brute: 1.8, leader: 1.5 };
const NEAR = [[0, -1], [0, 1], [-1, 0], [1, 0]];
const CONDITIONS = {
  rect: [['kept', 3], ['worn', 4], ['ransacked', 2], ['collapsed', 1]],
  cave: [['wild', 5], ['settled', 2], ['collapsed', 1]],
  outdoor: [['wild', 4], ['scorched', 2]],
};
const CONDITION_WORDS = { kept: '', worn: 'Old', ransacked: 'Ransacked', collapsed: 'Fallen', wild: '', settled: 'Settled', scorched: 'Scorched' };
const CONDITION_DEBRIS = { kept: 0, worn: 2, ransacked: 5, collapsed: 6, wild: 2, settled: 3, scorched: 4 };

/** Oathwild's Catacombs room kinds → kit purposes (so the kit can dress a dungeon it did not lay out). */
export const CATACOMBS_PURPOSES = {
  entrance: 'entrance', crypt: 'crypt', ossuary: 'ossuary', chapel: 'shrine', hall: 'guard', pillared_hall: 'hall',
  goblin_den: 'den', troll_pit: 'bonepit', boss_hall: 'boss',
};

export function dressDungeon(grid, brief, purposes, seed = 1, { purposeOf = room => room.purpose, skipEncounters = false, reserve = [] } = {}) {
  const { cols } = grid, N = cols * grid.rows;
  const region = regionMap(grid);
  const C = purposes.catalog, LOOT = purposes.loot, TRAPS = purposes.traps, LIGHTS = purposes.lights;
  const out = { rooms: [], encounters: [], loot: [], hazards: [], lights: [], assets: [], events: [], optional: [], colliders: [] };
  const usedNames = new Set();
  const levelOf = n => grid.levels.find(L => L.n === n);
  const briefLevel = n => brief.levels?.[n - 1] ?? {};
  const rosterFor = n => ({ ...(brief.roster ?? {}), ...(briefLevel(n).roster ?? {}) });

  // the blocking map: walkable now (all gates open); every solid placed below marks its tiles
  const pass = passMap(grid, 'all');
  const doorMouths = new Set();
  for (const d of grid.doors) {
    const t = tileOf(grid, d.at[0] - Math.sin(d.facing), d.at[1] - Math.cos(d.facing));
    if (t < 0) continue;
    const i = t % cols, k = Math.floor(t / cols);
    for (let dk = -2; dk <= 2; dk++) for (let di = -2; di <= 2; di++) doorMouths.add((k + dk) * cols + i + di);
  }
  const covered = (x, z, r) => {
    const list = [];
    for (let k = Math.floor((z - r - 1) / TILE); k <= Math.floor((z + r + 1) / TILE); k++)
      for (let i = Math.floor((x - r - 1) / TILE); i <= Math.floor((x + r + 1) / TILE); i++) {
        if (i < 0 || k < 0 || i >= cols || k >= grid.rows) continue;
        if (Math.hypot((i + 0.5) * TILE - x, (k + 0.5) * TILE - z) < r + 0.45) list.push(k * cols + i);
      }
    return list;
  };

  // the order rooms are met in: the corridor tree (no loops) from the main entrance
  const startRoom = grid.entrances.find(e => e.id === 'main')?.room ?? grid.entrances[0]?.room ?? grid.rooms[0].id;
  const treeDepth = new Map([[startRoom, 0]]);
  const queue = [startRoom];
  for (const id of queue) for (const c of grid.corridors) {
    if (c.loop) continue;
    const other = c.a === id ? c.b : c.b === id ? c.a : null;
    if (other && !treeDepth.has(other)) { treeDepth.set(other, treeDepth.get(id) + 1); queue.push(other); }
  }
  const levelDepths = new Map();
  for (const room of grid.rooms) {
    const d = treeDepth.get(room.id) ?? 0, span = levelDepths.get(room.level) ?? [Infinity, -Infinity];
    levelDepths.set(room.level, [Math.min(span[0], d), Math.max(span[1], d)]);
  }
  const maxDepth = Math.max(...treeDepth.values(), 1);
  const monsterLevel = room => {
    const [lo, hi] = levelDepths.get(room.level);
    const base = levelOf(room.level)?.monsterLevel ?? 1;
    return base + ((treeDepth.get(room.id) ?? lo) > (lo + hi) / 2 ? 1 : 0);
  };
  const tierOf = room => Math.min(2, Math.floor(3 * (treeDepth.get(room.id) ?? 0) / (maxDepth + 1)));

  let optionalCount = 0;
  grid.rooms.forEach((room, ri) => {
    const purpose = purposeOf(room);
    const K = purposes.purposes[purpose];
    if (!K) throw new Error(`No purpose recipe ${purpose} for room ${room.id}`);
    const rng = rngOf(hashText(`${seed}:${room.id}:dress`));
    const shape = room.shape ?? 'rect';
    const tiles = regionTiles(grid, region, ri).filter(t => grid.cells[t] === CODE.FLOOR);
    const field0 = distanceField(grid, pass);
    const heartTile = room.heart ? tileOf(grid, room.heart[0], room.heart[1])
      : tiles.reduce((best, t) => (field0[t] > field0[best] ? t : best), tiles[0]);
    const heart = centre(grid, heartTile);
    const lanes = roomLanes(grid, ri, region, heartTile);
    const myDoors = grid.doors.filter(d => d.room === room.id);
    const wallDir = t => NEAR.find(([di, dk]) => grid.cells[t + dk * cols + di] === CODE.ROCK);
    const isWall = t => !!wallDir(t);
    const isCorner = t => NEAR.filter(([di, dk]) => grid.cells[t + dk * cols + di] === CODE.ROCK).length >= 2;
    const solidsHere = [];
    const mounts = [];
    const conditionList = CONDITIONS[shape] ?? CONDITIONS.rect;
    const condition = weighted(conditionList, rng);
    const name = uniqueName(K, condition, usedNames, rng);
    const record = { id: room.id, name, purpose, label: K.label, condition, shape, level: room.level, depth: treeDepth.get(room.id) ?? 0, sets: [] };
    out.rooms.push(record);
    const yAt = (x, z) => r2(heightAt(grid, x, z));
    let n = 0;
    const newId = kind => `${kind}-${room.id}-${n++}`;

    /** Try to stand something of radius r on tile t at (x, z): it must not touch lanes, door mouths or other solids. */
    function fits(x, z, r, solid) {
      if (!solid) { const t = tileOf(grid, x, z); return t >= 0 && pass[t] && region[t] === ri && joins()[t] === 1; }
      for (const t of covered(x, z, r)) {
        if (region[t] !== ri || !pass[t] || lanes.has(t) || doorMouths.has(t) || grid.cells[t] !== CODE.FLOOR) return false;
      }
      return !solidsHere.some(s => Math.hypot(s.x - x, s.z - z) < s.r + r + 0.3);
    }
    let joined = null;
    const joins = () => (joined ??= flood(grid, pass, [heartTile]));
    /** Can a hero standing at (x, z) reach … reach out and touch something there (a free tile within reach that joins)? */
    const touchable = (x, z, reach) => covered(x, z, reach).some(t => pass[t] && joins()[t]);
    function claim(x, z, r) {
      joined = null;
      for (const t of covered(x, z, r)) pass[t] = 0;
      solidsHere.push({ x, z, r });
    }
    /** Candidate spots for a place rule, nearest to `near` first when given. */
    function spots(place, r, solid, near = null) {
      const field = place === 'centre' ? distanceField(grid, pass) : null;
      const list = [];
      for (const t of tiles) {
        if (!pass[t]) continue;
        let [x, z] = centre(grid, t), facing = rng() * Math.PI * 2;
        if (place === 'wall' || place === 'corner' || place === 'far' || place === 'edge' || place === 'mount') {
          const dir = wallDir(t);
          if (!dir) continue;
          if (place === 'corner' && !isCorner(t)) continue;
          const push = place === 'mount' ? 0.98 : Math.max(0, 0.95 - r * 0.75);
          x += dir[0] * push; z += dir[1] * push;
          facing = Math.atan2(-dir[0], -dir[1]);
          if (place === 'edge') facing = rng() * Math.PI * 2;
        } else if (place === 'centre') {
          if (field[t] < 2 || lanes.has(t)) continue;
        }
        if (place === 'mount') {
          if (mounts.some(m => Math.hypot(m[0] - x, m[1] - z) < 3.5) || myDoors.some(d => Math.hypot(d.at[0] - x, d.at[1] - z) < d.width / 2 + 1.5)) continue;
          list.push({ x, z, facing, score: rng() });
          continue;
        }
        if (!fits(x, z, r, solid)) continue;
        let score = rng() * 3;
        if (near) score += Math.hypot(near[0] - x, near[1] - z);
        if (place === 'far') score -= Math.min(...myDoors.map(d => Math.hypot(d.at[0] - x, d.at[1] - z)), 80) * 2;
        list.push({ x, z, facing, score });
      }
      return list.sort((a, b) => a.score - b.score);
    }
    function placeProp(kind, place = null, near = null, set = null) {
      const P = C[kind];
      if (!P) throw new Error(`No catalog entry ${kind}`);
      const rule = place ?? (P.place === 'near' ? (near ? 'scatter' : 'centre') : P.place);
      const candidates = spots(rule === 'near' ? 'scatter' : rule, P.r, P.solid, near);
      const spot = rule === 'scatter' && !near ? candidates[Math.floor(rng() * Math.min(candidates.length, 40))] : candidates[0];
      if (!spot) return null;
      const x = r2(spot.x), z = r2(spot.z);
      let facing = r2(spot.facing);
      if (P.place === 'near' && near) facing = r2(Math.atan2(near[0] - x, near[1] - z));
      if (rule === 'far' || kind === 'altar' || kind === 'statue') facing = r2(Math.atan2(heart[0] - x, heart[1] - z));
      const asset = {
        id: newId(kind), kit: P.kit ?? 'dungeonkit', kind, ...(P.art ? { art: P.art } : {}), area: room.id,
        at: [x, P.place === 'mount' ? r2(yAt(x, z) + (kind === 'banner' ? 2.2 : 1.6)) : yAt(x, z), z], facing,
        seed: Math.floor(rng() * 4294967296), scale: r2(0.85 + rng() * 0.3), solid: !!P.solid, r: P.r, h: P.h, ...(set !== null ? { set } : {}),
      };
      if (P.place === 'mount') mounts.push([x, z]);
      if (P.solid) {
        claim(x, z, P.r);
        out.colliders.push({ id: asset.id, kind: 'prop', prop: kind, room: room.id, at: [x, z], r: P.r, h: P.h, solid: true });
      }
      out.assets.push(asset);
      return asset;
    }

    // things already on the grid count as occupied (Oathwild's sarcophagi, levers; columns are already in `pass`)
    for (const f of grid.features) if (f.room === room.id && f.at && (f.solid || f.kind === 'lever' || f.kind === 'key')) solidsHere.push({ x: f.at[0], z: f.at[1], r: (f.r ?? 0.6) + 0.6 });
    for (const f of grid.features.filter(f => f.room === room.id && (f.kind === 'lever' || f.kind === 'key'))) for (const t of covered(f.at[0], f.at[1], 0.8)) pass[t] = 0;

    // spots that must stay clear: entrances, exits and any encounter the game planned itself
    for (const [x, z] of [...grid.entrances, ...grid.exits].filter(e => e.room === room.id).map(e => e.at).concat(reserve)) {
      const t = tileOf(grid, x, z);
      if (t >= 0 && region[t] === ri) solidsHere.push({ x, z, r: 1.2 });
    }

    // 1. set dressing: a few of the purpose's sets, each piece near the set's first one
    const area = tiles.length * TILE * TILE;
    // about one set per 110 m² (2 at least): big halls repeat their sets in new spots rather than stay bare
    const setCount = Math.max(2, Math.min(9, Math.round(area / 110)));
    const order = rng.shuffle(K.sets);
    const chosen = Array.from({ length: setCount }, (_, j) => order[j % order.length]);
    for (const [si, set] of chosen.entries()) {
      let anchor = null;
      const placed = [];
      for (const [pi, kind] of set.entries()) {
        if (pi > 0 && rng.chance(0.22)) continue;
        const P = C[kind];
        const asset = placeProp(kind, null, anchor && P.place !== 'mount' && P.place !== 'far' && P.place !== 'edge' ? anchor : null, si);
        if (!asset) continue;
        placed.push(kind);
        if (!anchor && P.place !== 'mount') anchor = [asset.at[0], asset.at[2]];
      }
      record.sets.push(placed);
    }
    // condition debris: a ransacked room has more on the floor than a kept one
    const debris = shape === 'outdoor' ? ['debris', 'bones'] : shape === 'cave' ? ['debris', 'rubble', 'mushrooms'] : ['debris', 'bones', 'rubble'];
    for (let j = 0; j < CONDITION_DEBRIS[condition] + Math.floor(area / 400); j++) placeProp(rng.pick(debris), null, null, 'condition');
    if (shape === 'outdoor') {
      for (let j = 0; j < 3 + Math.floor(area / 500); j++) placeProp(rng.pick(['pine', 'dead-tree', 'fir', 'boulder', 'cliff-rock']), 'edge', null, 'edge');
    }

    // 2. lights
    const lightAt = (kind, x, y, z, facing = null) => {
      const L = LIGHTS[kind];
      out.lights.push({ id: newId(`light-${kind}`), kind, area: room.id, at: [r2(x), r2(y), r2(z)], ...(facing !== null ? { facing: r2(facing) } : {}),
        color: L.color, radius: L.radius, intensity: L.intensity, flicker: L.flicker });
    };
    for (const [kind, rule] of Object.entries(K.lights ?? {})) {
      if (kind === 'torch') {
        const wallTiles = tiles.filter(t => isWall(t));
        const want = Math.max(shape === 'rect' ? 2 : 0, Math.round(wallTiles.length * rule));
        const used = [];
        for (const t of rng.shuffle(wallTiles)) {
          if (used.length >= want) break;
          const [dx, dz] = wallDir(t), [cx, cz] = centre(grid, t);
          const x = cx + dx * 0.95, z = cz + dz * 0.95;
          if (used.some(u => Math.hypot(u[0] - x, u[1] - z) < 7)) continue;
          if (myDoors.some(d => Math.hypot(d.at[0] - x, d.at[1] - z) < d.width / 2 + 1)) continue;
          used.push([x, z]);
          lightAt('torch', x, yAt(cx, cz) + LIGHTS.torch.height, z, Math.atan2(-dx, -dz));
        }
        continue;
      }
      const count = Array.isArray(rule) ? rng.int(rule[0], rule[1]) : rule;
      for (let j = 0; j < count; j++) {
        if (kind === 'sun' || kind === 'shaft') { lightAt(kind, heart[0], yAt(heart[0], heart[1]) + Math.min(LIGHTS[kind].height, room.ceiling ?? 8), heart[1]); continue; }
        if (kind === 'lava') {
          const pit = grid.features.filter(f => f.kind === 'pit' && f.fluid === 'lava' && f.room === room.id)[j];
          if (pit) lightAt('lava', pit.at[0], room.y + LIGHTS.lava.height, pit.at[1]);
          continue;
        }
        const propKind = { brazier: 'brazier', candles: 'candles', hearth: 'hearth', campfire: 'campfire', glow: 'glowcaps', crystal: 'crystal' }[kind];
        let asset = out.assets.find(a => a.area === room.id && a.kind === propKind && !a.lit);
        if (!asset && kind === 'candles') {
          const host = out.assets.find(a => a.area === room.id && ['altar', 'sarcophagus', 'table', 'statue'].includes(a.kind) && !a.candled);
          if (host) host.candled = true;
          asset = placeProp('candles', null, host ? [host.at[0], host.at[2]] : null, 'light');
        } else if (!asset) asset = placeProp(propKind, null, null, 'light');
        if (!asset) continue;
        asset.lit = true;
        lightAt(kind, asset.at[0], asset.at[1] + LIGHTS[kind].height, asset.at[2]);
      }
    }

    // every room under a roof gets at least one light, whatever its recipe rolled
    if (shape !== 'outdoor' && !out.lights.some(l => l.area === room.id)) {
      const kind = shape === 'cave' ? 'glow' : 'brazier';
      const asset = placeProp(kind === 'glow' ? 'glowcaps' : 'brazier', null, null, 'light') ?? placeProp('candles', 'scatter', null, 'light');
      if (asset) { asset.lit = true; lightAt(kind, asset.at[0], asset.at[1] + LIGHTS[kind].height, asset.at[2]); }
    }

    // 3. loot (chests open freely in Oathwild: no locks, so none here either)
    const tier = room.boss ? 3 : room.hoard ? 3 : tierOf(room);
    // a new chest must not wall off one already standing (S6: two sarcophagi and a column sealed a corner chest)
    const lootHere = [];
    // (flooded from the room's doors: a hoard may stand on the heart tile itself)
    const doorSeeds = myDoors.map(d => tileOf(grid, d.at[0] - Math.sin(d.facing), d.at[1] - Math.cos(d.facing))).filter(t => t >= 0);
    const keepsReach = (x, z, r, reach = 2.1) => {
      const seeds = () => doorSeeds.filter(t => pass[t]);
      // (sampled the way js/validate.js does: every half tile within reach of it, on floor that joins)
      const reaches = (l, map) => {
        for (let dz = -l.reach; dz <= l.reach + 0.01; dz += TILE / 2) for (let dx = -l.reach; dx <= l.reach + 0.01; dx += TILE / 2) {
          const t = tileOf(grid, l.x + dx, l.z + dz);
          if (t >= 0 && pass[t] && map[t]) return true;
        }
        return false;
      };
      const before = flood(grid, pass, seeds());
      const cover = covered(x, z, r), was = cover.map(t => pass[t]);
      for (const t of cover) pass[t] = 0;
      const after = flood(grid, pass, seeds());
      // the new one is reachable from a door once it stands, and no older one gets worse
      const ok = reaches({ x, z, reach }, after) && lootHere.every(l => !reaches(l, before) || reaches(l, after));
      cover.forEach((t, i) => { pass[t] = was[i]; });
      return ok;
    };
    for (const entry of K.loot ?? []) {
      const count = rng.int(entry.n[0], entry.n[1]);
      for (let j = 0; j < count; j++) {
        const L = LOOT[entry.kind];
        const spot = spots(L.place, L.r, L.solid).find(s => !L.solid || (touchable(s.x, s.z, L.r + 1.1) && keepsReach(s.x, s.z, L.r)));
        if (!spot) continue;
        const x = r2(spot.x), z = r2(spot.z);
        if (L.solid) { claim(x, z, L.r); out.colliders.push({ id: `loot-${room.id}-${n}`, kind: 'prop', prop: entry.kind, room: room.id, at: [x, z], r: L.r, h: L.h, solid: true }); }
        lootHere.push({ x, z, reach: 2.1 });   // (as the validator: a hero within ~2 m of it)
        out.loot.push({ id: `loot-${room.id}-${n++}`, kind: entry.kind, area: room.id, at: [x, yAt(x, z), z], facing: r2(spot.facing),
          tier: Math.max(tier, entry.tier ?? 0), ...(L.hidden ? { hidden: true } : {}) });
      }
    }
    if (room.hoard) {
      const spot = spots('centre', LOOT.hoard.r, true).find(s => keepsReach(s.x, s.z, LOOT.hoard.r, 2.8)) ?? spots('scatter', LOOT.hoard.r, true).find(s => keepsReach(s.x, s.z, LOOT.hoard.r, 2.8));
      if (spot) {
        const x = r2(spot.x), z = r2(spot.z);
        claim(x, z, LOOT.hoard.r);
        out.colliders.push({ id: `hoard-${room.id}`, kind: 'prop', prop: 'hoard', room: room.id, at: [x, z], r: LOOT.hoard.r, h: LOOT.hoard.h, solid: true });
        out.loot.push({ id: `hoard-${room.id}`, kind: 'hoard', area: room.id, at: [x, yAt(x, z), z], facing: 0, tier: 3, hidden: true });
      }
    }
    for (const f of grid.features.filter(f => f.room === room.id && f.loot)) {
      out.loot.push({ id: `loot-${f.id}`, kind: f.loot === 'hoard' ? 'hoard' : 'sarcophagus', area: room.id, at: [f.at[0], yAt(f.at[0], f.at[1]), f.at[1]], facing: f.facing ?? 0, tier: f.loot === 'hoard' ? 3 : tier, feature: f.id });
    }

    // 4. traps: on the lanes, where feet go; every one has a visible tell
    for (const entry of K.traps ?? []) {
      if (!rng.chance(entry.chance)) continue;
      const T = TRAPS[entry.kind];
      const onLane = ['spike-plate', 'dart-wall', 'tripwire', 'snare'].includes(entry.kind);
      const pool = tiles.filter(t => pass[t] && joins()[t] && (onLane ? lanes.has(t) && !doorMouths.has(t) : !lanes.has(t)));
      if (!pool.length) continue;
      const t = rng.pick(pool), [x, z] = centre(grid, t);
      out.hazards.push({ id: newId(`trap-${entry.kind}`), kind: entry.kind, area: room.id, at: [r2(x), yAt(x, z), r2(z)], size: T.size,
        facing: r2(rng.pick([0, Math.PI / 2])), trigger: T.trigger, tell: T.tell, tier: Math.max(1, tier) });
    }
    for (const pit of grid.features.filter(f => f.kind === 'pit' && f.room === room.id)) {
      out.hazards.push({ id: `hazard-${pit.id}`, kind: pit.fluid === 'lava' ? 'lava' : pit.fluid === 'water' ? 'deep-water' : 'chasm', area: room.id,
        at: [pit.at[0], room.y, pit.at[1]], size: null, trigger: 'fall', tell: pit.fluid === 'lava' ? 'Glowing rock and rising heat' : pit.fluid === 'water' ? 'Black still water' : 'An open drop', tier: 1, pit: pit.id });
    }

    // 5. encounters
    const roster = rosterFor(room.level);
    const level = monsterLevel(room);
    const field = distanceField(grid, pass);
    const centres = [];
    const doorsHere = myDoors.map(d => d.at);
    const spotFor = (minSep, doorGap = 8, minClear = 2) => {
      const list = tiles.filter(t => pass[t] && field[t] >= minClear && joins()[t]).map(t => centre(grid, t))
        .filter(([x, z]) => !crowded(x, z, 1.2) && doorsHere.every(([dx, dz]) => Math.hypot(x - dx, z - dz) >= doorGap) && centres.every(([cx, cz]) => Math.hypot(x - cx, z - cz) >= minSep));
      return list.length ? rng.pick(list) : null;
    };
    const memberSpot = (home, placed) => {
      for (let rad = 2.5; rad <= 7; rad += 0.75) {
        const a0 = rng() * Math.PI * 2;
        for (let j = 0; j < 10; j++) {
          const a = a0 + j * Math.PI * 2 / 10, x = home[0] + Math.sin(a) * rad, z = home[1] + Math.cos(a) * rad;
          const t = tileOf(grid, x, z);
          if (t < 0 || !pass[t] || region[t] !== ri || field[t] < 1 || !joins()[t]) continue;
          if (placed.some(p => Math.hypot(x - p[0], z - p[1]) < 2) || crowded(x, z, 0.9)) continue;
          return [r2(x), r2(z)];
        }
      }
      return null;
    };
    const crowded = (x, z, gap) => solidsHere.some(s => Math.hypot(s.x - x, s.z - z) < s.r + gap) || grid.columns.some(c => Math.hypot(c.x - x, c.z - z) < c.r + gap);
    const monsterFor = role => (roster[role] ?? roster.melee ?? ['unknown'])[Math.floor(rng() * (roster[role] ?? roster.melee ?? ['unknown']).length)];
    const placePack = (roles, { kind = 'pack', lead = null, named = null, bossLevel = null } = {}) => {
      const small = Math.min(room.rect[2] - room.rect[0], room.rect[3] - room.rect[1]);
      const home = spotFor(Math.min(12, small * 0.45)) ?? spotFor(6) ?? spotFor(4, 5, 1);
      if (!home) return null;
      centres.push(home);
      const members = [], placed = [];
      const face = (x, z) => r2(Math.atan2((myDoors[0]?.at[0] ?? heart[0]) - x, (myDoors[0]?.at[1] ?? heart[1]) - z));
      if (lead) {
        members.push({ monster: lead, role: kind === 'boss' ? 'boss' : 'leader', level: bossLevel ?? level + 1, at: [r2(home[0]), yAt(home[0], home[1]), r2(home[1])],
          facing: face(home[0], home[1]), lead: true, ...(named ? { name: named } : {}), ...(kind === 'boss' ? { boss: true } : { elite: true }) });
        placed.push(home);
      }
      for (const role of roles) {
        const at = placed.length ? memberSpot(home, placed) : [r2(home[0]), r2(home[1])];
        if (!at) continue;
        placed.push(at);
        members.push({ monster: monsterFor(role), role, level, at: [at[0], yAt(at[0], at[1]), at[1]], facing: face(at[0], at[1]) });
      }
      const threat = r2(members.reduce((sum, m) => sum + (m.boss ? 6 : (ROLE_THREAT[m.role] ?? 1) * (m.elite ? 1.5 : 1)), 0));
      const pack = { id: `${kind}-${room.id}-${out.encounters.length}`, kind, area: room.id, level: bossLevel ?? level, threat,
        home: [r2(home[0]), yAt(home[0], home[1]), r2(home[1])], notice: kind === 'ambush' ? 6 : 16, members,
        ...(kind === 'ambush' ? { hidden: true, trigger: 6 } : {}) };
      out.encounters.push(pack);
      return pack;
    };
    const named = (brief.named ?? []).filter(item => item.room === room.id);
    const bossSpec = room.bossSpec ?? brief.levels?.flatMap(L => L.rooms ?? []).find(r => r.id === room.id)?.boss;
    if (skipEncounters) { /* the game planned its own packs */ } else if (K.boss || room.boss) {
      const roles = K.boss?.guards ?? ['melee', 'ranged'];
      placePack(roles, { kind: 'boss', lead: bossSpec?.id ?? roster.leader?.[0] ?? 'boss', named: bossSpec?.name ?? `${record.name} Lord`, bossLevel: bossSpec?.level ?? level + 2 });
    } else if (K.encounter && !room.entrance) {
      const packs = rng.int(K.encounter.packs[0], K.encounter.packs[1]) - (named.length ? 1 : 0);
      for (const item of named) placePack(rng.pick(K.encounter.mix).slice(0, 2), { kind: 'named', lead: item.lead, named: item.name });
      for (let j = 0; j < packs; j++) placePack(rng.pick(K.encounter.mix), { kind: K.encounter.kind ?? 'pack' });
    }
    for (const pack of out.encounters.filter(p => p.area === room.id)) {
      const guarded = out.loot.filter(l => l.area === room.id && !l.guardedBy);
      for (const item of guarded) item.guardedBy = pack.id;
    }

    // 6. boss-fight anchors (the purpose's list, or the brief room's own events list — a boss in a plain cavern)
    const eventKinds = brief.levels?.flatMap(L => L.rooms ?? []).find(r => r.id === room.id)?.events ?? K.events;
    if (eventKinds?.length) {
      const entry = myDoors.find(d => grid.corridors.find(c => c.id === d.corridor && !c.loop && (c.b === room.id))) ?? myDoors[0];
      const landingSpots = [];
      for (const kind of eventKinds) {
        const id = newId(`event-${kind}`);
        if (kind === 'entry-seal') out.events.push({ id, kind, area: room.id, at: [entry.at[0], room.y, entry.at[1]], facing: entry.facing, width: entry.width, note: 'Shut behind the party when the fight starts; open again when it ends or the party wipes' });
        else if (kind === 'reinforcements') {
          const far = spots('far', 0.5, false)[0] ?? { x: heart[0], z: heart[1] };
          out.events.push({ id, kind, area: room.id, at: [r2(far.x), yAt(far.x, far.z), r2(far.z)], note: 'Adds arrive here at each phase change' });
        } else if (kind === 'phase-two') out.events.push({ id, kind, area: room.id, at: [r2(heart[0]), yAt(heart[0], heart[1]), r2(heart[1])], note: 'Phase two at half health', at_health: 0.5 });
        else if (kind === 'perch') {
          const far = spots('far', 0.5, false)[0] ?? { x: heart[0], z: heart[1] };
          out.events.push({ id, kind, area: room.id, at: [r2(far.x), r2(room.y + Math.min(10, (room.ceiling ?? 12) * 0.45)), r2(far.z)], facing: r2(Math.atan2(heart[0] - far.x, heart[1] - far.z)), note: 'High ledge the boss flies to between phases' });
        } else if (kind === 'landing') {
          const spot = tiles.filter(t => pass[t] && joins()[t] && field[t] >= 3).map(t => centre(grid, t))
            .filter(([x, z]) => landingSpots.every(([lx, lz]) => Math.hypot(lx - x, lz - z) >= 12));
          if (!spot.length) continue;
          const [x, z] = rng.pick(spot);
          landingSpots.push([x, z]);
          out.events.push({ id, kind, area: room.id, at: [r2(x), yAt(x, z), r2(z)], radius: 5, note: 'Landing spot: a shadow grows here before the boss lands' });
        } else if (kind === 'breath-lane') {
          const perch = out.events.find(e => e.area === room.id && e.kind === 'perch');
          const from = perch ? [perch.at[0], perch.at[2]] : heart;
          const dx = heart[0] - from[0], dz = heart[1] - from[1], L = Math.hypot(dx, dz) || 1;
          let to = [heart[0] + dx / L * 14, heart[1] + dz / L * 14];
          const t = tileOf(grid, to[0], to[1]);
          if (t < 0 || region[t] !== ri) to = heart;
          out.events.push({ id, kind, area: room.id, at: [r2(from[0]), room.y, r2(from[1])], to: [r2(to[0]), room.y, r2(to[1])], width: 6, note: 'Fire breath sweeps this 6 m lane; the ground glows first' });
        } else if (kind === 'collapse') {
          const pool = tiles.filter(t => pass[t] && joins()[t] && !lanes.has(t) && field[t] >= 2);
          if (!pool.length) continue;
          const [x, z] = centre(grid, rng.pick(pool));
          out.events.push({ id, kind, area: room.id, at: [r2(x), yAt(x, z), r2(z)], radius: 3, note: 'Ceiling falls here in phase two; dust trickles first' });
        }
      }
    }

    // 7. one side objective in a few rooms
    if (K.optional && optionalCount < 2 && !room.boss) {
      optionalCount++;
      const host = out.assets.find(a => a.area === room.id && ['cage', 'altar', 'egg-clutch'].includes(a.kind));
      const at = host ? host.at : [r2(heart[0]), yAt(heart[0], heart[1]), r2(heart[1])];
      out.optional.push({ id: `${K.optional.kind}-${room.id}`, kind: K.optional.kind, area: room.id, name: K.optional.name, at });
    }
  });

  // corridors: torches (built places), glowcaps (caves), traps and patrols
  const corridorOf = new Map(grid.corridors.map((c, ci) => [c.id, ci]));
  const caveTheme = !!brief.style?.cave;
  for (const c of grid.corridors) {
    const rng = rngOf(hashText(`${seed}:${c.id}:dress`));
    const ci = grid.rooms.length + corridorOf.get(c.id);
    const tiles = regionTiles(grid, region, ci).filter(t => grid.cells[t] === CODE.FLOOR);
    const a = grid.rooms.find(r => r.id === c.a), b = grid.rooms.find(r => r.id === c.b);
    if ((a.shape === 'outdoor' && b.shape === 'outdoor') || !tiles.length) continue;
    const wallTiles = tiles.filter(t => NEAR.some(([di, dk]) => grid.cells[t + dk * cols + di] === CODE.ROCK));
    const used = [];
    const useTorch = !caveTheme || c.ramp;
    for (const t of rng.shuffle(wallTiles)) {
      const [cx, cz] = centre(grid, t), dir = NEAR.find(([di, dk]) => grid.cells[t + dk * cols + di] === CODE.ROCK);
      const x = cx + dir[0] * 0.95, z = cz + dir[1] * 0.95;
      if (used.some(u => Math.hypot(u[0] - x, u[1] - z) < (useTorch ? 9 : 13))) continue;
      used.push([x, z]);
      const kind = useTorch ? 'torch' : 'glow';
      const L = LIGHTS[kind];
      if (kind === 'glow') out.assets.push({ id: `glowcaps-${c.id}-${used.length}`, kit: 'biomekit', kind: 'glowcaps', art: 'glow_mushroom', area: c.a, corridor: c.id, at: [r2(cx + dir[0] * 0.5), r2(heightAt(grid, cx, cz)), r2(cz + dir[1] * 0.5)], facing: 0, seed: Math.floor(rng() * 4294967296), scale: 1, solid: false, r: 0, h: 0.5 });
      out.lights.push({ id: `light-${kind}-${c.id}-${used.length}`, kind, area: c.a, corridor: c.id, at: [r2(x), r2(heightAt(grid, cx, cz) + L.height), r2(z)],
        facing: r2(Math.atan2(-dir[0], -dir[1])), color: L.color, radius: L.radius, intensity: L.intensity, flicker: L.flicker });
    }
  }
  const trapKinds = caveTheme ? ['rockfall', 'tripwire', 'gas-vent'] : ['blade', 'dart-wall', 'fire-jet', 'spike-plate'];
  for (const L of grid.levels) {
    const rng = rngOf(hashText(`${seed}:level${L.n}:traps`));
    const plain = rng.shuffle(grid.corridors.filter(c => c.level === L.n && !c.ramp && !c.gate && !c.secret && !c.loop
      && grid.rooms.find(r => r.id === c.a).shape !== 'outdoor'));
    for (const c of plain.slice(0, rng.int(1, 2))) {
      const kind = rng.pick(trapKinds), T = TRAPS[kind];
      const [x0, z0, x1, z1] = c.rect, x = r2((x0 + x1) / 2), z = r2((z0 + z1) / 2);
      out.hazards.push({ id: `trap-${kind}-${c.id}`, kind, area: c.a, corridor: c.id, at: [x, r2(heightAt(grid, x, z)), z], size: T.size,
        facing: c.dir === 'E' || c.dir === 'W' ? r2(Math.PI / 2) : 0, trigger: T.trigger, tell: T.tell, tier: 1 + Math.min(2, L.n - 1) });
    }
    for (const patrol of (skipEncounters ? [] : brief.patrols ?? []).filter(p => p.level === L.id)) {
      const roster = rosterFor(L.n);
      const routes = rng.shuffle(plain.filter(c => !out.encounters.some(e => e.corridor === c.id)));
      for (const c of routes.slice(0, patrol.count ?? 1)) {
        const da = grid.doors.find(d => d.corridor === c.id && d.room === c.a), db = grid.doors.find(d => d.corridor === c.id && d.room === c.b);
        const inside = d => { const x = d.at[0] - Math.sin(d.facing) * 6, z = d.at[1] - Math.cos(d.facing) * 6; return [r2(x), r2(heightAt(grid, x, z)), r2(z)]; };
        const [x0, z0, x1, z1] = c.rect, mid = [r2((x0 + x1) / 2), 0, r2((z0 + z1) / 2)];
        mid[1] = r2(heightAt(grid, mid[0], mid[2]));
        const route = [inside(da), mid, inside(db)];
        const level = Math.max(L.monsterLevel ?? 1, ...out.encounters.filter(e => e.area === c.a && e.kind !== 'boss').map(e => e.level));
        const members = patrol.roles.map((role, j) => ({ monster: (roster[role] ?? roster.melee)[0], role, level, at: [r2(mid[0] + (j - (patrol.roles.length - 1) / 2) * 2), mid[1], mid[2]], facing: 0 }));
        out.encounters.push({ id: `patrol-${c.id}`, kind: 'patrol', area: c.a, corridor: c.id, level, threat: r2(members.reduce((s, m) => s + (ROLE_THREAT[m.role] ?? 1), 0)),
          home: mid, notice: 16, members, route });
      }
    }
  }
  return out;
}

function weighted(list, rng) {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let roll = rng() * total;
  for (const [value, w] of list) { roll -= w; if (roll < 0) return value; }
  return list[0][0];
}

function uniqueName(K, condition, used, rng) {
  const word = CONDITION_WORDS[condition];
  const options = rng.shuffle(K.names);
  for (const base of options) {
    const name = word && rng.chance(0.5) ? `${word} ${base}` : base;
    if (!used.has(name)) { used.add(name); return name; }
  }
  for (const base of options) for (const prefix of ['Lower', 'Upper', 'East', 'West', 'North', 'South', 'Far', 'Inner']) {
    const name = `${prefix} ${base}`;
    if (!used.has(name)) { used.add(name); return name; }
  }
  return options[0];
}
