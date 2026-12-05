// Fellhost — the overworld simulation. Pure: no three.js, no DOM, no clocks, no Math.random. Same seed → same map,
// same parties, same encounters (tests/overworld.test.mjs). The renderer (js/render/overworld-view.js) only draws it.
//
//   const map = worldMap(seed, W)            the fixed land: towns, lake, forests, hills, marsh, roads, lairs (never saved:
//                                            rebuilt from the seed)
//   heightAt(map, x, z) / terrainAt(map, x, z)   land height (map units) and kind: meadow forest hills lake marsh burnt road
//   const st = newWorld(seed, W, opts)        the moving part (saved): clock, player token, roaming parties, rng state
//   const ev = advance(st, map, W, hours, { strength, T, size })   move time on; → events
//        { k: 'meet', party }  a band reached you (or you reached it)    { k: 'arrive', town }   you rode into a town
//        { k: 'day', day }     a new day began (wages, healing)          { k: 'spawn', party }
//   setTarget(st, x, z) / setTargetTown(st, townId)  where the token rides (tap / click on the map)
//   steer(st, dx, dz)                         stick / WASD riding: a direction in map axes (north = -z)
//   bandStrength(party, troops) / troopPower(def)   strength numbers used for chase / flee and the encounter screen
//
// Map units: 1 unit ≈ 25 m of land. Speeds are units per game hour. North = -z (screen up, game-standards §1).
export const STEP_H = 0.1;                     // the sim moves in tenths of an hour

// ------------------------------------------------------------------ seeded numbers (state is a plain number → saved)
export function rngNext(st) {
  let s = (st.rng = (st.rng + 0x6d2b79f5) >>> 0);
  let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function mulberry(seed) { const st = { rng: (seed >>> 0) || 1 }; return () => rngNext(st); }
const hash2 = (x, z, s) => { let h = Math.imul((x | 0) ^ Math.imul(z | 0, 0x27d4eb2d) ^ s, 0x165667b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// ------------------------------------------------------------------ the fixed land
/** The land from a seed. Pure and quick (~1 ms). `W` = data/world.json. */
export function worldMap(seed, W) {
  const r = mulberry(seed * 7919 + 13);
  const S = W.size, H = S / 2, M = 46;                       // M = margin from the edge
  const rand = (a, b) => a + (b - a) * r();
  const free = (x, z, list, d) => list.every(p => dist(x, z, p.x, p.z) >= d + (p.r || 0));
  // the burnt north (dragon country, M2): the top fifth of the map
  const burntZ = -H + S * 0.2;
  const lake = (() => { for (let k = 0; k < 60; k++) { const x = rand(-H + 120, H - 120), z = rand(burntZ + 80, H - 110); return { x, z, r: rand(42, 60) }; } })();
  const hills = [], forests = [], marshes = [];
  for (let k = 0; k < 40 && hills.length < 6; k++) { const x = rand(-H + M, H - M), z = rand(-H + M, H - M), h = { x, z, r: rand(40, 70), h: rand(5, 11) }; if (free(x, z, [lake], 40)) hills.push(h); }
  for (let k = 0; k < 80 && forests.length < 11; k++) { const x = rand(-H + M, H - M), z = rand(burntZ + 20, H - M), f = { x, z, r: rand(26, 52) }; if (free(x, z, [lake], 20) && free(x, z, forests, 10)) forests.push(f); }
  for (let k = 0; k < 40 && marshes.length < 2; k++) { const x = lake.x + rand(-1, 1) * 120, z = lake.z + rand(-1, 1) * 120, m = { x, z, r: rand(30, 44) }; if (Math.abs(x) < H - M && Math.abs(z) < H - M && dist(x, z, lake.x, lake.z) > lake.r + m.r * 0.4 && free(x, z, forests, 0)) marshes.push(m); }
  const map = { seed, size: S, burntZ, lake, hills, forests, marshes, towns: [], roads: [], lairs: [] };
  // towns: spread out, out of the lake / forests / burnt land
  const avoid = [{ ...lake, r: lake.r + 14 }];
  for (const t of W.towns) {
    let best = null;
    for (let k = 0; k < 400 && !best; k++) {
      const x = rand(-H + M + 10, H - M - 10), z = rand(burntZ + 40, H - M - 10);
      if (!free(x, z, avoid, 0)) continue;
      if (!free(x, z, map.towns, 120 - k * 0.15)) continue;
      if (forests.some(f => dist(x, z, f.x, f.z) < f.r + 6)) continue;
      best = { x, z };
    }
    best ||= { x: rand(-H + M, H - M), z: rand(burntZ + 40, H - M) };
    map.towns.push({ ...t, x: Math.round(best.x * 10) / 10, z: Math.round(best.z * 10) / 10, r: t.kind === 'town' ? 9 : 6 });
  }
  // roads: a spanning tree between towns (Prim), plus one loop between the two closest towns not yet joined
  const inTree = new Set([0]), edges = [];
  while (inTree.size < map.towns.length) {
    let bd = Infinity, bi = -1, bj = -1;
    for (const i of inTree) for (let j = 0; j < map.towns.length; j++) if (!inTree.has(j)) {
      const a = map.towns[i], b = map.towns[j], d = dist(a.x, a.z, b.x, b.z);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    inTree.add(bj); edges.push([bi, bj]);
  }
  let extra = null, ed = Infinity;
  for (let i = 0; i < map.towns.length; i++) for (let j = i + 1; j < map.towns.length; j++) {
    if (edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) continue;
    const d = dist(map.towns[i].x, map.towns[i].z, map.towns[j].x, map.towns[j].z); if (d < ed) { ed = d; extra = [i, j]; }
  }
  if (extra) edges.push(extra);
  // each road bends round the lake: a midpoint pushed out of it
  for (const [i, j] of edges) {
    const a = map.towns[i], b = map.towns[j];
    let mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const dl = dist(mx, mz, lake.x, lake.z);
    if (dl < lake.r + 18) { const k = (lake.r + 22) / (dl || 1); mx = lake.x + (mx - lake.x) * k; mz = lake.z + (mz - lake.z) * k; }
    map.roads.push({ a: a.id, b: b.id, pts: [[a.x, a.z], [Math.round(mx * 10) / 10, Math.round(mz * 10) / 10], [b.x, b.z]] });
  }
  // lairs: where each band kind comes from
  const zoneSpot = zone => {
    for (let k = 0; k < 300; k++) {
      let x, z;
      if (zone === 'forest' && forests.length) { const f = forests[Math.floor(r() * forests.length)]; x = f.x + rand(-0.5, 0.5) * f.r; z = f.z + rand(-0.5, 0.5) * f.r; }
      else if (zone === 'hills' && hills.length) { const h = hills[Math.floor(r() * hills.length)]; x = h.x + rand(-0.4, 0.4) * h.r; z = h.z + rand(-0.4, 0.4) * h.r; }
      else if (zone === 'marsh' && marshes.length) { const m = marshes[Math.floor(r() * marshes.length)]; x = m.x + rand(-0.4, 0.4) * m.r; z = m.z + rand(-0.4, 0.4) * m.r; }
      else if (zone === 'north') { x = rand(-H + M, H - M); z = rand(-H + M, burntZ + 30); }
      else { x = rand(-H + M, H - M); z = rand(-H + M, H - M); }
      if (Math.abs(x) > H - M || Math.abs(z) > H - M) continue;
      if (dist(x, z, lake.x, lake.z) < lake.r + 8) continue;
      if (map.towns.some(t => dist(x, z, t.x, t.z) < 90)) continue;
      return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
    }
    return { x: rand(-H + M, H - M), z: rand(-H + M, -H + 120) };
  };
  for (const [kind, b] of Object.entries(W.bands)) for (let k = 0; k < b.lairs; k++) map.lairs.push({ id: `${kind}-${k}`, kind, ...zoneSpot(b.zone) });
  // the dragon's lair: deep in the burnt north, from its own numbers (adding it moved nothing else on the map)
  if (W.dragon) { const r2 = mulberry(seed * 104729 + 7); map.dragonLair = { x: Math.round((r2() - 0.5) * (S - 2 * M - 60) * 10) / 10, z: Math.round((-H + M + 20 + r2() * Math.max(10, burntZ + H - M - 60)) * 10) / 10, name: W.dragon.name, place: W.dragon.place }; }
  return map;
}

/** Land height in map units (hills + a gentle roll; the lake bed dips). */
export function heightAt(map, x, z) {
  let h = (vnoise(x / 70, z / 70, map.seed) - 0.5) * 3 + (vnoise(x / 23, z / 23, map.seed + 9) - 0.5) * 0.8;
  for (const k of map.hills) { const d = dist(x, z, k.x, k.z) / k.r; if (d < 1.6) h += k.h * Math.exp(-d * d * 2.2); }
  const dl = dist(x, z, map.lake.x, map.lake.z) / map.lake.r;
  if (dl < 1.25) h = h * Math.min(1, Math.max(0, (dl - 0.8) / 0.45)) - 2.2 * Math.max(0, 1 - dl);
  return h;
}

/** What the land is at a point (drives speed, the battlefield and the renderer's dressing). */
export function terrainAt(map, x, z) {
  if (dist(x, z, map.lake.x, map.lake.z) < map.lake.r) return 'lake';
  if (onRoad(map, x, z)) return 'road';
  if (map.marshes.some(m => dist(x, z, m.x, m.z) < m.r)) return 'marsh';
  if (map.forests.some(f => dist(x, z, f.x, f.z) < f.r)) return 'forest';
  if (z < map.burntZ) return 'burnt';
  if (map.hills.some(h => dist(x, z, h.x, h.z) < h.r * 0.55)) return 'hills';
  return 'meadow';
}
export function onRoad(map, x, z, w = 5) {
  for (const rd of map.roads) for (let k = 0; k + 1 < rd.pts.length; k++) if (segDist(x, z, rd.pts[k][0], rd.pts[k][1], rd.pts[k + 1][0], rd.pts[k + 1][1]) < w) return true;
  return false;
}
const SPEED_K = { road: 1.25, meadow: 1, hills: 0.75, forest: 0.7, marsh: 0.6, burnt: 0.9, lake: 0 };

// ------------------------------------------------------------------ strength
/** One soldier's worth in a fight (a militia man ≈ 1). Riders and bows count a little more. */
export function troopPower(def) {
  if (!def) return 0;
  const p = (def.hp / 34) * (def.atk / 6) / ((def.every || 1.25) / 1.25) * (1 + (def.def || 0) * 0.06);
  return Math.sqrt(p) * (def.mount ? 1.35 : 1) * (def.range ? 1.1 : 1);
}
export function bandStrength(party, troops) {
  let s = 0; for (const [id, n] of Object.entries(party.troops)) s += troopPower(troops[id]) * n; return s;
}
export const bandCount = party => Object.values(party.troops).reduce((a, b) => a + b, 0);

// ------------------------------------------------------------------ the moving part
export function newWorld(seed, W, { start = null } = {}) {
  const map = worldMap(seed, W);
  const home = map.towns.find(t => t.id === start) || map.towns[0];
  const st = { seed, rng: (seed * 2654435761) >>> 0 || 1, day: 1, hour: 8, player: { x: home.x, z: home.z + home.r + 4, tx: null, tz: null, town: null, sx: 0, sz: 0 }, parties: [], nextId: 1, lastTown: home.id, recruitsDay: 0 };
  // a first few bands, already roaming, none near the start
  for (const l of map.lairs) { const b = W.bands[l.kind]; if ((b.fromDay || 1) <= 1) spawnAt(st, map, W, l); }
  return st;
}

function spawnAt(st, map, W, lair) {
  const b = W.bands[lair.kind];
  const scale = Math.min(b.maxScale || 3, 1 + (st.day - 1) * (b.growth || 0.05));
  const n = Math.max(4, Math.round((b.size[0] + (b.size[1] - b.size[0]) * rngNext(st)) * scale));
  const troops = {};
  let left = n;
  b.troops.forEach(([id, share], k) => { const c = k === b.troops.length - 1 ? left : Math.min(left, Math.round(n * share)); if (c > 0) troops[id] = c; left -= c; });
  const a = rngNext(st) * Math.PI * 2, d = 4 + rngNext(st) * 10;
  const p = { id: st.nextId++, kind: lair.kind, lair: lair.id, x: lair.x + Math.cos(a) * d, z: lair.z + Math.sin(a) * d, gx: lair.x, gz: lair.z, mode: 'wander', troops, born: st.day, wait: 0 };
  st.parties.push(p);
  return p;
}

export function setTarget(st, x, z) { st.player.tx = x; st.player.tz = z; st.player.town = null; st.player.sx = st.player.sz = 0; }
export function setTargetTown(st, map, townId) { const t = map.towns.find(q => q.id === townId); if (!t) return; st.player.tx = t.x; st.player.tz = t.z; st.player.town = t.id; st.player.sx = st.player.sz = 0; }
/** Stick / keys: ride in a direction (map axes, north = -z). (0, 0) stops. */
export function steer(st, dx, dz) { const l = Math.hypot(dx, dz); st.player.sx = l > 0.05 ? dx / Math.max(1, l) : 0; st.player.sz = l > 0.05 ? dz / Math.max(1, l) : 0; if (l > 0.05) { st.player.tx = st.player.tz = null; st.player.town = null; } }
export const moving = st => !!(st.player.sx || st.player.sz || st.player.tx != null);

/** Units per hour for the player's company: slower when big (owner: "time passes while you move"). */
export function playerSpeed(T, size) { return Math.max(T.mapSpeedMin, T.mapSpeed - size * T.mapSpeedPerMan); }

/**
 * Move time on by `hours` (in STEP_H pieces). Parties wander, chase or run by strength; the token rides toward its
 * target. Stops early at the first 'meet' or 'arrive' (the game opens a screen). `strength` = the player company's.
 */
export function advance(st, map, W, hours, { strength = 30, T, size = 30, troops, ignore = null } = {}) {
  const ev = [];
  const H = map.size / 2;
  let left = hours;
  while (left > 1e-6) {
    const dt = Math.min(STEP_H, left); left -= dt;
    st.hour += dt;
    if (st.hour >= 24) {
      st.hour -= 24; st.day++; ev.push({ k: 'day', day: st.day });
      // a dragon sighting: from some day on, now and then he finds a company in the northern half
      if (W.dragon && st.day >= W.dragon.sightFrom && dragonAwake(st, W) && st.player.z < 0 && rngNext(st) < W.dragon.sightChance && !map.towns.some(t => dist(st.player.x, st.player.z, t.x, t.z) < t.r + 2)) { ev.push({ k: 'dragon', why: 'sighting' }); return ev; }
    }
    // the token
    const P = st.player;
    let dx = 0, dz = 0;
    if (P.sx || P.sz) { dx = P.sx; dz = P.sz; }
    else if (P.tx != null) { dx = P.tx - P.x; dz = P.tz - P.z; }
    const dl = Math.hypot(dx, dz);
    if (dl > 0.01) {
      const ter = terrainAt(map, P.x, P.z);
      const sp = playerSpeed(T, size) * (SPEED_K[ter] ?? 1) * dt;
      const k = P.sx || P.sz ? sp / dl : Math.min(1, sp / dl);
      let nx = P.x + dx * k, nz = P.z + dz * k;
      if (terrainAt(map, nx, nz) === 'lake') { nx = P.x; nz = P.z; P.tx = P.tz = null; P.sx = P.sz = 0; }
      P.x = Math.max(-H + 6, Math.min(H - 6, nx)); P.z = Math.max(-H + 6, Math.min(H - 6, nz));
      if (P.tx != null && dist(P.x, P.z, P.tx, P.tz) < 0.6) { P.tx = P.tz = null; }
    }
    // the dragon: ride near his lair and he wakes (not while he is beaten and sleeping)
    if (map.dragonLair && W.dragon && dragonAwake(st, W) && dist(P.x, P.z, map.dragonLair.x, map.dragonLair.z) < W.dragon.range) { P.tx = P.tz = null; P.sx = P.sz = 0; P.town = null; ev.push({ k: 'dragon', why: 'lair' }); return ev; }
    // reached a town?
    if (P.town) {
      const t = map.towns.find(q => q.id === P.town);
      if (t && dist(P.x, P.z, t.x, t.z) < t.r) { P.town = null; P.tx = P.tz = null; st.lastTown = t.id; ev.push({ k: 'arrive', town: t.id }); return ev; }
    }
    // the bands
    for (const p of st.parties) {
      const b = W.bands[p.kind];
      if (p.wait > 0) { p.wait -= dt; continue; }
      const d = dist(p.x, p.z, P.x, P.z);
      const inTown = map.towns.some(t => dist(P.x, P.z, t.x, t.z) < t.r + 2);
      const ratio = bandStrength(p, troops) / Math.max(1, strength);
      if (d < b.sight && !inTown && ratio > T.chaseRatio) p.mode = 'chase';
      else if (d < b.sight * 0.8 && ratio < T.fleeRatio) p.mode = 'flee';
      else if (p.mode !== 'wander') { p.mode = 'wander'; p.gx = p.x; p.gz = p.z; }
      let tx = p.gx, tz = p.gz;
      if (p.mode === 'chase') { tx = P.x; tz = P.z; }
      else if (p.mode === 'flee') { tx = p.x + (p.x - P.x); tz = p.z + (p.z - P.z); }
      else if (dist(p.x, p.z, p.gx, p.gz) < 2) {
        const lair = map.lairs.find(l => l.id === p.lair) || { x: 0, z: 0 };
        const a = rngNext(st) * Math.PI * 2, rr = 20 + rngNext(st) * T.wanderRange;
        p.gx = lair.x + Math.cos(a) * rr; p.gz = lair.z + Math.sin(a) * rr;
        if (terrainAt(map, p.gx, p.gz) === 'lake' || map.towns.some(t => dist(p.gx, p.gz, t.x, t.z) < 30)) { p.gx = lair.x; p.gz = lair.z; }
        p.wait = rngNext(st) * 2;
        tx = p.gx; tz = p.gz;
      }
      const ddx = tx - p.x, ddz = tz - p.z, dd = Math.hypot(ddx, ddz);
      if (dd > 0.01) {
        const sp = b.speed * (SPEED_K[terrainAt(map, p.x, p.z)] || 0.5) * (p.mode === 'chase' ? 1 : p.mode === 'flee' ? 0.95 : 0.6) * dt;
        let nx = p.x + ddx / dd * Math.min(dd, sp), nz = p.z + ddz / dd * Math.min(dd, sp);
        if (terrainAt(map, nx, nz) === 'lake') { nx = p.x; nz = p.z; p.gx = p.x; p.gz = p.z; p.mode = 'wander'; }
        p.x = Math.max(-H + 8, Math.min(H - 8, nx)); p.z = Math.max(-H + 8, Math.min(H - 8, nz));
      }
      if (ignore !== p.id && dist(p.x, p.z, P.x, P.z) < T.meetRange && !inTown) { ev.push({ k: 'meet', party: p.id, chased: p.mode === 'chase' }); return ev; }
    }
    // spawning: each lair keeps its bands, checked once an hour
    if (Math.floor(st.hour) !== Math.floor(st.hour - dt)) {
      for (const l of map.lairs) {
        const b = W.bands[l.kind];
        if ((b.fromDay || 1) > st.day) continue;
        const have = st.parties.filter(p => p.lair === l.id).length;
        if (have < b.keep && rngNext(st) < T.spawnChance) {
          if (dist(l.x, l.z, P.x, P.z) < 50) continue;            // never pops out next to you
          ev.push({ k: 'spawn', party: spawnAt(st, map, W, l).id });
        }
      }
    }
  }
  return ev;
}

/** Is the dragon about? (Beaten, he sleeps W.dragon.sleepDays days.) */
export function dragonAwake(st, W) { const s = st.dragonSlain; return s == null || st.day - s >= (W.dragon?.sleepDays ?? 12); }
/** The dragon's battle: his health today and his brood (a band). Pure. */
export function dragonBattle(st, W, rnd = () => rngNext(st)) {
  const D = W.dragon, n = Math.round(D.broodSize[0] + (D.broodSize[1] - D.broodSize[0]) * rnd()) + Math.min(80, st.day * 2);
  const troops = {}; let left = n;
  D.brood.forEach(([id, share], k) => { const c = k === D.brood.length - 1 ? left : Math.round(n * share); if (c > 0) troops[id] = c; left -= c; });
  return { name: D.name, hp: D.hp + D.hpPerDay * (st.day - 1), troops };
}
/** After the dragon fight: beaten = he sleeps; the company is pushed back out of his reach either way. */
export function afterDragon(st, map, W, won) {
  if (won) st.dragonSlain = st.day;
  const L = map.dragonLair, P = st.player; if (!L) return;
  const d = dist(P.x, P.z, L.x, L.z) || 1, want = W.dragon.range + 12;
  if (d < want) { P.x = L.x + (P.x - L.x) / d * want; P.z = L.z + (P.z - L.z) / d * want; }
  P.tx = P.tz = null; P.sx = P.sz = 0;
}
export function removeParty(st, id) { const i = st.parties.findIndex(p => p.id === id); if (i >= 0) st.parties.splice(i, 1); }
/** After a battle the band that won stays, smaller; it waits a while before it moves again. */
export function shrinkParty(st, id, troopsLeft) {
  const p = st.parties.find(q => q.id === id); if (!p) return;
  p.troops = Object.fromEntries(Object.entries(troopsLeft).filter(([, n]) => n > 0));
  if (!bandCount(p)) removeParty(st, id); else { p.wait = 3; p.mode = 'wander'; }
}
/** Pull back from a band: the token is pushed away from it and the band waits (it lost sight of you). */
export function pullBack(st, map, id, T) {
  const p = st.parties.find(q => q.id === id); if (!p) return;
  const P = st.player, d = dist(P.x, P.z, p.x, p.z) || 1, H = map.size / 2 - 8;
  P.x = Math.max(-H, Math.min(H, P.x + (P.x - p.x) / d * T.pullBackDistance)); P.z = Math.max(-H, Math.min(H, P.z + (P.z - p.z) / d * T.pullBackDistance));
  if (terrainAt(map, P.x, P.z) === 'lake') { P.x -= (P.x - p.x) / d * T.pullBackDistance; P.z -= (P.z - p.z) / d * T.pullBackDistance; }
  P.tx = P.tz = null; P.sx = P.sz = 0; P.town = null;
  p.wait = T.pullBackHours; p.mode = 'wander'; p.gx = p.x; p.gz = p.z;
  st.hour += 1; if (st.hour >= 24) { st.hour -= 24; st.day++; }
}
/** Send the company back to a town (after a defeat). */
export function placeAtTown(st, map, townId) {
  const t = map.towns.find(q => q.id === townId) || map.towns[0];
  Object.assign(st.player, { x: t.x, z: t.z + t.r + 4, tx: null, tz: null, town: null, sx: 0, sz: 0 });
}
export function nearestTown(map, x, z) { let best = map.towns[0], bd = Infinity; for (const t of map.towns) { const d = dist(x, z, t.x, t.z); if (d < bd) { bd = d; best = t; } } return best; }
export const clockText = st => `Day ${st.day}, ${String(Math.floor(st.hour)).padStart(2, '0')}:${String(Math.floor((st.hour % 1) * 60)).padStart(2, '0')}`;
export const isNight = st => st.hour < 6 || st.hour >= 20;
