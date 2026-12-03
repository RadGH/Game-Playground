// Larkfield — the sim standing on helper A's baked valley (PLAN §5.2, §2.18). PURE: it wires js/world (terrain, walk,
// nav, places, state-layer, interior) for js/sim/world.js. The farmer and co-op players move with js/sim/body.js over
// walk.js (water, building walls with door gaps, fences, rocks, trees, project barriers until their project opens);
// townsfolk follow nav.js routes between their schedule places (out through the door, along paths and roads, in through
// the next door — never through a house).
//
//   const G = createGround({ world, tiles, save })
//     world   data.world: { map, towns, places, state_layer, roads (nav/roads.json), interiors: { id → json }, dressing
//             (data/farm-dressing.json: its fences, props and trees block walking — js/world/dressing.js) }
//     tiles   { version, loaded(tx, tz), bytes(tx, tz), scatter(tx, tz), nav(tx, tz) } — see tileStore() below;
//             bump `version` when tiles arrive (terrain / walk / nav are rebuilt on the next call)
//     save    the save's stateLayer { open, looks }
//   G.state                     the js/world/state-layer.js instance (town projects open barriers: G.state.openProject(id))
//   G.syncOpen(save.stateLayer.open)  open what the save says is open (cheap when nothing changed; the sim calls it each step)
//   G.walk()                    the current js/world/walk.js instance (what the client predicts with too)
//   G.step(pos, mx, mz, speed, dt, r?) → stepBody's answer, refusing tiles not loaded yet
//   G.fits(x, z, r?) / G.groundY(x, z) / G.loadedAt(x, z, r?)
//   G.roadAt(x, z)              the road under a point { id, tier, surface, width, y, d } | null (vehicle grip, lane assist, verges)
//   G.wants(x, z, radius)       [[tx, tz]…] tiles around a point that are not loaded yet (the Worker fetches them)
//   G.town                      { resolve(place, spot), route(fromAt, toAt), places } for js/sim/schedule.js pathAt
//   G.routeMisses               legs nav could not route (drawn straight; tests keep it at 0)
//   G.walkRoute(from, to)       walking waypoints [[x, z]…] round walls, fences and trees, through doors (bots, browser tests)
//   G.trees(x, z, r)            standing-tree rows near a point: [{ key, species, stage, at: [x, z], farm }] (the bake's
//                               scatter + the farm dressing's trees) — js/sim/forest.js chops them by key
//   G.setFelled(keys)           trees cut down (forest.felled without a regrowing sapling) stop blocking the walk
//   G.setBuildings(boxes)       round 3: the farm buildings standing on their plots ([{ kind, at: [x, z], w, d, yaw }] world
//                               boxes — js/sim/world.js from data/building-boxes.json): they block walking, driving and the
//                               townsfolk's routes (cheap when nothing changed)
import { createTerrain } from '../world/terrain.js';
import { createWalk, PERSON_R } from '../world/walk.js';
import { createNav } from '../world/nav.js';
import { createPlaces } from '../world/places.js';
import { createStateLayer } from '../world/state-layer.js';
import { stepBody } from './body.js';
import { dressingColliders, colliderTest } from '../world/dressing.js';
import { treeKey } from './forest.js';

/**
 * A tile store the Worker fills as tiles arrive: put(kind, tx, tz, value) with kind 'bytes' | 'scatter' | 'nav'
 * (null = that file does not exist). A tile is loaded once its bytes are in (scatter / nav may be null).
 */
export function tileStore() {
  const m = { bytes: new Map(), scatter: new Map(), nav: new Map() };
  const k = (tx, tz) => tx + ',' + tz;
  const S = {
    version: 0,
    loaded: (tx, tz) => m.bytes.has(k(tx, tz)),
    bytes: (tx, tz) => m.bytes.get(k(tx, tz)) ?? null,
    scatter: (tx, tz) => m.scatter.get(k(tx, tz)) ?? null,
    nav: (tx, tz) => m.nav.get(k(tx, tz)) ?? null,
    has: (kind, tx, tz) => m[kind].has(k(tx, tz)),
    put(kind, tx, tz, v) { m[kind].set(k(tx, tz), v); S.version++; },
  };
  return S;
}

/** Can a ground be built from this world data? (fixture-only data walks free, as before) */
export const hasGround = world => !!(world?.map?.baked && world?.towns && world?.tiles);

/**
 * The baked road graph joined into one piece: where a road stops short of the next (the farm lane ends 128 m before the
 * town's first street), the gap is bridged by a 2 m-grid path over walkable ground, added as nodes + edges. Without it
 * nobody could route between the farm and the town.
 */
export function joinGraph(graph, navOf) {
  const g = { nodes: graph.nodes.map(p => p.slice()), edges: graph.edges.map(e => e.slice()) };
  const nav = navOf(g), joins = [];
  for (let guard = 0; guard < 20; guard++) {
    const adj = g.nodes.map(() => []); for (const [a, b] of g.edges) { adj[a].push(b); adj[b].push(a); }
    const comp = new Int32Array(g.nodes.length).fill(-1), size = []; let c = 0;
    for (let i = 0; i < g.nodes.length; i++) if (comp[i] < 0) { const st = [i]; comp[i] = c; size[c] = 0; while (st.length) { const u = st.pop(); size[c]++; for (const v of adj[u]) if (comp[v] < 0) { comp[v] = c; st.push(v); } } c++; }
    if (c < 2) break;
    const main = size.indexOf(Math.max(...size));
    let best = null;
    for (let i = 0; i < g.nodes.length; i++) if (comp[i] !== main) for (let j = 0; j < g.nodes.length; j++) if (comp[j] === main) {
      const d = Math.hypot(g.nodes[i][0] - g.nodes[j][0], g.nodes[i][1] - g.nodes[j][1]); if (!best || d < best.d) best = { d, i, j };
    }
    const p = nav.gridPath(g.nodes[best.i], g.nodes[best.j], { maxNodes: 200000 });
    if (!p) { g.edges.push([best.i, best.j, best.d, 'join']); joins.push({ ...best, straight: true }); continue; }      // never leave a piece cut off
    let prev = best.i;
    for (const q of p.slice(1, -1)) { g.nodes.push([q[0], q[1]]); const k = g.nodes.length - 1; g.edges.push([prev, k, Math.hypot(q[0] - g.nodes[prev][0], q[1] - g.nodes[prev][1]), 'join']); prev = k; }
    g.edges.push([prev, best.j, Math.hypot(g.nodes[best.j][0] - g.nodes[prev][0], g.nodes[best.j][1] - g.nodes[prev][1]), 'join']);
    joins.push({ ...best, steps: p.length });
  }
  g.joins = joins;
  return g;
}

const statics = new WeakMap();
function staticOf(world, tiles) {
  let s = statics.get(world);
  if (!s || s.tiles !== tiles) { s = { tiles, ver: -1, terrain: null }; statics.set(world, s); }
  if (s.ver !== tiles.version) {
    s.ver = tiles.version;
    s.terrain = createTerrain(world.map, (tx, tz) => tiles.bytes(tx, tz));
  }
  if (!s.places) {
    s.places = createPlaces({ places: world.places || {}, towns: world.towns, interiors: world.interiors || {}, heightAt: (x, z) => staticOf(world, tiles).terrain.heightAt(x, z) });
    // a building whose planned interior doesn't fit its House Kit box (coldwell_farmhouse borrows the 12 m farmhouse plan for a 9 m house) stays solid
    const one = id => { try { return s.places.interiorOf(id); } catch { return null; } };
    s.furnished = [...new Set(s.places.ids().filter(id => world.places[id]?.interior).map(one).filter(Boolean))];
  }
  return s;
}

export function createGround({ world, tiles = world?.tiles, save = null }) {
  const map = world.map, TILE = map.baked.tile, B = map.bounds;
  const state = createStateLayer(world.state_layer || { sites: {}, locked: [] }, save || {});
  let ver = -1, stateVer = -1, walk = null, nav = null, felled = new Set(), felledVer = 0, builtFelled = -1;
  let buildings = [], buildKey = '', buildVer = 0, builtBuild = -1, navBuild = -1, navTest = null;
  const routes = new Map();
  const G = { state, routeMisses: 0 };
  function sync() {
    const s = staticOf(world, tiles);
    if (ver !== tiles.version || builtFelled !== felledVer || builtBuild !== buildVer) {
      const tilesChanged = ver !== tiles.version || navBuild !== buildVer;
      ver = tiles.version; builtFelled = felledVer; builtBuild = buildVer;
      s.extra ||= dressingColliders(world.dressing, map);       // the farm dressing (data/farm-dressing.json) the renderer draws
      // trees cut down stop blocking (their trunk collider is dropped by position; stumps are walked over)
      const scatterOf = !felled.size ? (tx, tz) => tiles.scatter(tx, tz) : (tx, tz) => {
        const sc = tiles.scatter(tx, tz); if (!sc) return sc;
        return { ...sc, colliders: sc.colliders.filter(c => c[4] !== 't' || !felled.has(treeKey(c[0], c[1]))) };
      };
      let extra = !felled.size ? s.extra : { ...s.extra, circles: s.extra.circles.filter(c => !felled.has(treeKey(c[0], c[1]))) };
      if (buildings.length) extra = { ...extra, boxes: [...extra.boxes, ...buildings] };
      walk = createWalk({ terrain: s.terrain, towns: world.towns, scatterOf, state, interiors: s.furnished, extra });
      if (!tilesChanged && nav) return s;
      s.graph ||= joinGraph(world.roads || { nodes: [], edges: [] }, graph => createNav({ map, graph, navTile: (tx, tz) => tiles.nav(tx, tz) }));
      s.extraTest ||= colliderTest(s.extra);
      navBuild = buildVer;
      navTest = buildings.length ? colliderTest({ boxes: [...s.extra.boxes, ...buildings], circles: s.extra.circles }) : s.extraTest;
      nav = createNav({ map, graph: s.graph, navTile: (tx, tz) => tiles.nav(tx, tz), state, cross: navTest.size ? navTest.cross : null });
      routes.clear();
    }
    if (stateVer !== state.version) { stateVer = state.version; routes.clear(); }
    return s;
  }
  /** the save's open sites (town projects done) → their projects opened here (barriers, the bridge, locked areas) */
  let openKey = '';
  G.syncOpen = (open = []) => { const k = open.join(); if (k === openKey) return; openKey = k; for (const id of open) { const p = state.sites[id]?.project; if (p && !state.isOpen(id)) state.openProject(p); } };
  const tileOf = v => Math.floor(v / TILE);
  const inMap = (tx, tz) => tx * TILE >= B.minX && tz * TILE >= B.minZ && tx * TILE < B.maxX && tz * TILE < B.maxZ;
  function loadedAt(x, z, r = 1) {
    for (let tx = tileOf(x - r); tx <= tileOf(x + r); tx++) for (let tz = tileOf(z - r); tz <= tileOf(z + r); tz++) if (inMap(tx, tz) && !tiles.loaded(tx, tz)) return false;
    return true;
  }
  G.loadedAt = loadedAt;
  G.walk = () => { sync(); return walk; };
  G.nav = () => { sync(); return nav; };
  G.fits = (x, z, r = PERSON_R) => { sync(); return loadedAt(x, z) && walk.fits(x, z, r); };
  G.groundY = (x, z) => { sync(); return walk.groundY(x, z); };
  G.roadAt = (x, z) => { sync(); return staticOf(world, tiles).terrain.roadAt(x, z); };
  G.step = (pos, mx, mz, speed, dt, r = PERSON_R) => { sync(); return stepBody(walk, pos, mx, mz, speed, dt, { r, canEnter: (x, z) => loadedAt(x, z) }); };
  G.wants = (x, z, radius) => {
    const out = [];
    for (let tx = tileOf(x - radius); tx <= tileOf(x + radius); tx++) for (let tz = tileOf(z - radius); tz <= tileOf(z + radius); tz++) if (inMap(tx, tz) && !tiles.loaded(tx, tz)) out.push([tx, tz]);
    return out;
  };
  /** the nearest standing spot to a point (spiral out to 12 m): spawn points, a body put down inside something */
  G.standAt = (x, z, r = PERSON_R) => {
    sync();
    if (walk.fits(x, z, r)) return [x, z];
    for (let d = 0.5; d <= 12; d += 0.5) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 8 * Math.PI) * d, pz = z + Math.sin(a / 8 * Math.PI) * d; if (walk.fits(px, pz, r)) return [px, pz]; }
    return [x, z];
  };

  // ------------------------------------------------------------------ townsfolk: places + routes
  const P = world.places || {};
  const placeOfPoint = at => { for (const [id, p] of Object.entries(P)) { if (id.startsWith('_') || !p?.box) continue; const [x0, z0, x1, z1] = p.box; if (at[0] > x0 && at[0] < x1 && at[2] > z0 && at[2] < z1) return id; } return null; };
  const doorOf = id => { const a = P[id]?.at; return Array.isArray(a) ? [a[0], a[2]] : null; };
  /** the nearest nav cell a body can be in (a door anchor sits against its wall) */
  function snap(p) {
    if (nav.passable(p[0], p[1])) return p;
    for (let d = 1; d <= 8; d += 1) for (let a = 0; a < 16; a++) { const q = [p[0] + Math.cos(a / 8 * Math.PI) * d, p[1] + Math.sin(a / 8 * Math.PI) * d]; if (nav.passable(q[0], q[1])) return q; }
    return null;
  }
  function outdoorLeg(a, b) {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.01) return [a];
    const sa = snap(a), sb = snap(b);
    const p = sa && sb ? nav.path(sa, sb) : null;
    if (!p) { G.routeMisses++; G.missed = [...(G.missed || []).slice(-20), [a, b, !!sa, !!sb]]; return [a, b]; }
    return [a, ...p, b];
  }
  function route(from, to) {
    sync();
    const key = `${from[0].toFixed(1)},${from[2].toFixed(1)}>${to[0].toFixed(1)},${to[2].toFixed(1)}`;
    if (routes.has(key)) return routes.get(key);
    const inA = placeOfPoint(from), inB = placeOfPoint(to);
    let pts;
    if (inA && inA === inB) pts = [[from[0], from[2]], [to[0], to[2]]];
    else {
      const a = (inA && doorOf(inA)) || [from[0], from[2]], b = (inB && doorOf(inB)) || [to[0], to[2]];
      pts = [[from[0], from[2]], ...outdoorLeg(a, b), [to[0], to[2]]];
    }
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-6);
    routes.set(key, pts);
    return pts;
  }
  // ------------------------------------------------------------------ a walker's route (bots, the browser path test)
  /** can a body walk straight from p to q ([x, z]) — sampled every 0.25 m with a little room to spare */
  const clear = (p, q, r = PERSON_R + 0.05) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.25)); for (let k = 0; k <= n; k++) if (!walk.fits(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, r)) return false; return true; };
  /** A* on a 0.5 m grid over the walk check, inside the box round p and q (+ pad m), string-pulled → [[x, z]…] | null */
  // r: the margin it walks through (a tight door still passes); roomy: cells closer than this to a wall cost 3× (the path
  // keeps to the middle of a gate or a doorway wherever there is room), and the string-pull keeps that margin too
  function finePath(p, q, { pad = 24, step = 0.5, r = PERSON_R + 0.1, roomy = PERSON_R + 0.25, maxNodes = 250000 } = {}) {
    sync();
    const x0 = Math.min(p[0], q[0]) - pad, z0 = Math.min(p[1], q[1]) - pad, W = Math.ceil((Math.abs(q[0] - p[0]) + 2 * pad) / step) + 1, H = Math.ceil((Math.abs(q[1] - p[1]) + 2 * pad) / step) + 1;
    const cell = (x, z) => [Math.round((x - x0) / step), Math.round((z - z0) / step)], at = (i, k) => [x0 + i * step, z0 + k * step];
    const okC = new Int8Array(W * H).fill(-1), fit = (i, k) => { if (i < 0 || k < 0 || i >= W || k >= H) return false; const c = k * W + i; if (okC[c] < 0) { const [x, z] = at(i, k); okC[c] = walk.fits(x, z, r) ? (walk.fits(x, z, roomy) ? 1 : 2) : 0; } return okC[c] > 0; };
    const cost = (i, k) => (okC[k * W + i] === 2 ? 3 : 1);
    const [si, sk] = cell(...p), [ei, ek] = cell(...q);
    const g = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), shut = new Uint8Array(W * H);
    const open = [[0, si, sk]]; g[sk * W + si] = 0; let n = 0, found = false;
    const push = e => { open.push(e); let i = open.length - 1; while (i > 0) { const pa = (i - 1) >> 1; if (open[pa][0] <= open[i][0]) break; [open[pa], open[i]] = [open[i], open[pa]]; i = pa; } };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, rr = l + 1; let m = i; if (l < open.length && open[l][0] < open[m][0]) m = l; if (rr < open.length && open[rr][0] < open[m][0]) m = rr; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return top; };
    while (open.length && n++ < maxNodes) {
      const [, i, k] = pop(), c = k * W + i;
      if (shut[c]) continue; shut[c] = 1;
      if (Math.abs(i - ei) <= 2 && Math.abs(k - ek) <= 2) { found = c; break; }      // within a metre: a spot by furniture may not fit the margin
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = i + di, nk = k + dk;
        if (!fit(ni, nk) || (di && dk && (!fit(i + di, k) || !fit(i, k + dk)))) continue;
        const nc = nk * W + ni, ng = g[c] + (di && dk ? Math.SQRT2 : 1) * cost(ni, nk);
        if (ng < g[nc]) { g[nc] = ng; from[nc] = c; push([ng + Math.hypot(ni - ei, nk - ek), ni, nk]); }
      }
    }
    if (found === false) return null;
    const cells = []; for (let c = found; c >= 0; c = from[c]) cells.push(at(c % W, (c - c % W) / W));
    cells.reverse(); cells[0] = p; cells.push(q);
    const out = [p]; let a = 0;                         // string-pull: the farthest point still in a straight line
    while (a < cells.length - 1) { let b = cells.length - 1; while (b > a + 1 && !clear(cells[a], cells[b], roomy)) b--; out.push(cells[b]); a = b; }
    return out;
  }
  /** from → to ([x, y, z] or [x, z]) as walking waypoints [[x, z]…]: the nav route for long trips (roads, doors), every leg
   *  that cannot be walked straight (an inner wall, a fence, a tree) replaced by a fine path round it */
  G.walkRoute = (from, to) => {
    sync();
    const a = [from[0], from.length > 2 ? from[2] : from[1]], b = [to[0], to.length > 2 ? to[2] : to[1]];
    // near and both outdoors: straight (then round what is in the way); else the town route (doors, paths, roads)
    const inA = placeOfPoint([a[0], 0, a[1]]), inB = placeOfPoint([b[0], 0, b[1]]);
    let pts = Math.hypot(b[0] - a[0], b[1] - a[1]) < 150 && (!inA || inA === inB) && !inB ? [a, b] : route([a[0], 0, a[1]], [b[0], 0, b[1]]);
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = out[out.length - 1], q = pts[i];
      if (clear(p, q, PERSON_R + 0.2)) { out.push(q); continue; }
      const f = finePath(p, q) || finePath(p, q, { step: 0.2, pad: 16, r: PERSON_R + 0.05 });     // a tight door: a finer grid
      if (f) out.push(...f.slice(1)); else out.push(q);
    }
    // drop the waypoints a straight walk skips
    const pull = [out[0]]; let i = 0;
    while (i < out.length - 1) { let j = out.length - 1; while (j > i + 1 && !(Math.hypot(out[j][0] - out[i][0], out[j][1] - out[i][1]) < 60 && clear(out[i], out[j], PERSON_R + 0.2))) j--; pull.push(out[j]); i = j; }
    return pull.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]);
  };

  const resolve = (place, spot) => { sync(); return staticOf(world, tiles).places.resolve(place, spot); };
  G.town = { resolve, route, placeOfPoint, places: P };

  // ------------------------------------------------------------------ trees (forestry)
  const dressTrees = () => {
    const o = world.dressing && map?.farm?.id === world.dressing.farm ? map.farm.origin : null;
    return o ? (world.dressing.trees || []).map(t => ({ key: treeKey(o[0] + t.at[0], o[1] + t.at[1]), species: t.id, stage: 'mature', at: [o[0] + t.at[0], o[1] + t.at[1]], farm: true })) : [];
  };
  let dressed = null;
  // the farm: map.farm.origin is its middle; the 260 × 220 m farm grid runs ±130 / ±110 m round it
  const onFarm = (x, z) => { const f = map?.farm; if (!f?.origin) return false; return Math.abs(x - f.origin[0]) <= 130 && Math.abs(z - f.origin[1]) <= 110; };
  G.trees = (x, z, r = 4) => {
    const out = [];
    for (let tx = tileOf(x - r); tx <= tileOf(x + r); tx++) for (let tz = tileOf(z - r); tz <= tileOf(z + r); tz++) {
      const sc = inMap(tx, tz) ? tiles.scatter(tx, tz) : null;
      for (const t of sc?.trees || []) if (Math.hypot(t[1] - x, t[2] - z) <= r) out.push({ key: treeKey(t[1], t[2]), species: t[0], stage: t[5], at: [t[1], t[2]], farm: onFarm(t[1], t[2]) });
    }
    dressed ||= dressTrees();
    for (const t of dressed) if (Math.hypot(t.at[0] - x, t.at[1] - z) <= r) out.push(t);
    return out.sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - z) - Math.hypot(b.at[0] - x, b.at[1] - z));
  };
  G.setBuildings = (boxes = []) => { const k = JSON.stringify(boxes); if (k === buildKey) return false; buildKey = k; buildings = boxes.map(b => ({ ...b })); buildVer++; return true; };
  G.setFelled = keys => { const k = [...keys].sort().join(); if (k === [...felled].sort().join()) return; felled = new Set(keys); felledVer++; };
  return G;
}
