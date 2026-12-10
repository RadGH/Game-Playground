// Deepmark — walking in the open (round D2, Millbridge): the same handles the dungeon's walk gives play.js (Oathwild's
// js/world/dungeon/walk.js: y, walkable, settle, standAt) plus sight and paths, on a 0.5 m grid laid over a town's
// colliders. Pure (node tests, the browser). What blocks is what is drawn (lessons 22): every House Kit box (houses,
// fences, props, bridge rails) and every Biome Kit collider grown by a body's radius, deep water except on a bridge's
// deck, and the edge of the walked area.
//
//   const W = createTownWalk({ bounds, boxes, circles, groundAt, water, decks, radius })
//   W.y(x, z)  W.walkable(x, z)  W.settle(from, to)  W.standAt(x, z)  W.sees(p, q)  W.path(a, b)  W.towards(u, p)
import { inBox, lineDist } from './town.js';

/** decks: [{ deck: [[x, y, z]…], width }] (House Kit layout.bridges) — the walked line and its height. */
function deckAt(decks, x, z) {
  for (const b of decks) {
    const pts = b.deck;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i], dx = c[0] - a[0], dz = c[2] - a[2], L2 = dx * dx + dz * dz || 1;
      const raw = ((x - a[0]) * dx + (z - a[2]) * dz) / L2, t = Math.max(0, Math.min(1, raw));
      // (a point exactly on an inner joint belongs to the segment it ends: round D3 found the deck's middle knot walked as water)
      if (Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t) <= b.width / 2 && (t > 0 || i === 1) && (t < 1 || i === pts.length - 1 || raw <= 1 + 1e-9)) return a[1] + (c[1] - a[1]) * t;
    }
  }
  return null;
}

export function createTownWalk({ bounds, boxes = [], circles = [], groundAt = () => 0, water = () => false, decks = [], radius = 0.35, cell = 0.5 }) {
  const [x0, z0, x1, z1] = bounds;
  const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell);
  const blocked = new Uint8Array(nx * nz);
  const cx = i => x0 + (i + 0.5) * cell, cz = j => z0 + (j + 0.5) * cell;
  const ix = x => Math.floor((x - x0) / cell), jz = z => Math.floor((z - z0) / cell);
  // boxes a body meets: from knee to head height (overhead signs and walk-on paving are left out)
  const solid = boxes.filter(b => (b.y1 ?? 2) - (b.y0 ?? 0) > 0.25 && (b.y0 ?? 0) < 1.8 && !/^(road|pad|drive)/.test(b.kind || ''));
  // a House Kit box marked `under` (an abutment, pier or pile row under a bridge deck) blocks only off the deck: on it the
  // hero walks over it (House Kit js/bridges.js bodyMeets; round D10 — long-trestle / flat-timber decks were walled off)
  const onDeck = (x, z) => decks.length > 0 && deckAt(decks, x, z) != null;
  for (const b of solid) {
    const R = Math.hypot(b.w, b.d) / 2 + radius + cell;
    for (let j = Math.max(0, jz(b.at[1] - R)); j <= Math.min(nz - 1, jz(b.at[1] + R)); j++) {
      for (let i = Math.max(0, ix(b.at[0] - R)); i <= Math.min(nx - 1, ix(b.at[0] + R)); i++) if (inBox(b, cx(i), cz(j), radius) && !(b.under && onDeck(cx(i), cz(j)))) blocked[j * nx + i] = 1;
    }
  }
  for (const c of circles) {
    const R = c.r + radius;
    for (let j = Math.max(0, jz(c.z - R)); j <= Math.min(nz - 1, jz(c.z + R)); j++) for (let i = Math.max(0, ix(c.x - R)); i <= Math.min(nx - 1, ix(c.x + R)); i++) if (Math.hypot(cx(i) - c.x, cz(j) - c.z) < R) blocked[j * nx + i] = 1;
  }
  const deckY = new Map();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = cx(i), z = cz(j);
    if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) { blocked[k] = 1; continue; }
    const dy = decks.length ? deckAt(decks.map(d => ({ ...d, width: d.width - 2 * radius - 0.4 })), x, z) : null;
    if (dy != null) { deckY.set(k, dy); continue; }
    if (water(x, z)) blocked[k] = 1;
  }
  const free = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && !blocked[j * nx + i];
  const walkable = (x, z) => free(ix(x), jz(z));
  const y = (x, z) => { const d = deckAt(decks, x, z); return d != null ? d : groundAt(x, z); };

  function sees(p, q) {
    const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz), n = Math.ceil(L / (cell * 0.5));
    for (let s = 1; s <= n; s++) if (!walkable(p.x + dx * s / n, p.z + dz * s / n)) return false;
    return true;
  }
  /** Slide along a wall rather than stop dead (the server's settle, in the open). */
  function settle(from, to) {
    if (walkable(to.x, to.z)) return { x: to.x, z: to.z };
    if (walkable(to.x, from.z)) return { x: to.x, z: from.z };
    if (walkable(from.x, to.z)) return { x: from.x, z: to.z };
    return walkable(from.x, from.z) ? { x: from.x, z: from.z } : standAt(from.x, from.z);
  }
  function standAt(x, z) {
    const i0 = ix(x), j0 = jz(z);
    for (let r = 0; r < 60; r++) {
      let best = null, bd = Infinity;
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r || !free(i, j)) continue;
        const d = Math.hypot(cx(i) - x, cz(j) - z); if (d < bd) { bd = d; best = { x: cx(i), z: cz(j) }; }
      }
      if (best) return { ...best, y: y(best.x, best.z) };
    }
    return { x, z, y: y(x, z) };
  }
  /** A* over the grid (8 ways, no corner cutting), pulled straight where the line is clear. → [{x, z}…] or null. */
  function path(a, b, { maxNodes = 60000 } = {}) {
    const s = standAt(a.x, a.z), g = standAt(b.x, b.z);
    const si = ix(s.x), sj = jz(s.z), gi = ix(g.x), gj = jz(g.z);
    if (si === gi && sj === gj) return [{ x: b.x, z: b.z }];
    const N = nx * nz, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), shut = new Uint8Array(N);
    const heap = [], push = (k, f) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const h = (i, j) => { const dx = Math.abs(i - gi), dz = Math.abs(j - gj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const s0 = sj * nx + si, goal = gj * nx + gi;
    gs[s0] = 0; push(s0, h(si, sj));
    let n = 0;
    while (heap.length && n++ < maxNodes) {
      const [, k] = pop();
      if (shut[k]) continue;
      shut[k] = 1;
      if (k === goal) break;
      const i = k % nx, j = (k - i) / nx;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a2 = i + di, b2 = j + dj;
        if (!free(a2, b2) || (di && dj && (!free(i + di, j) || !free(i, j + dj)))) continue;
        const k2 = b2 * nx + a2, ng = gs[k] + (di && dj ? 1.414 : 1);
        if (ng < gs[k2]) { gs[k2] = ng; from[k2] = k; push(k2, ng + h(a2, b2)); }
      }
    }
    if (from[goal] < 0) return null;
    const raw = [];
    for (let k = goal; k !== s0 && k >= 0; k = from[k]) raw.push({ x: cx(k % nx), z: cz(Math.floor(k / nx)) });
    raw.reverse();
    raw[raw.length - 1] = walkable(b.x, b.z) ? { x: b.x, z: b.z } : raw[raw.length - 1];
    const out = []; let at = { x: a.x, z: a.z };
    for (let i = 0; i < raw.length;) {
      let j = raw.length - 1;
      while (j > i && !sees(at, raw[j])) j--;
      out.push(raw[j]); at = raw[j]; i = j + 1;
    }
    return out;
  }
  /** The next point toward p round what is in the way (a path kept while its goal stays put). */
  let route = null;
  function towards(u, p) {
    if (sees(u, p)) { route = null; return p; }
    if (!route || Math.hypot(route.goal.x - p.x, route.goal.z - p.z) > 1 || route.i >= route.pts.length) {
      const pts = path(u, p);
      if (!pts) return p;
      route = { goal: { x: p.x, z: p.z }, pts, i: 0 };
    }
    while (route.i < route.pts.length - 1 && sees(u, route.pts[route.i + 1])) route.i++;
    if (Math.hypot(route.pts[route.i].x - u.x, route.pts[route.i].z - u.z) < 0.3 && route.i < route.pts.length - 1) route.i++;
    return route.pts[route.i];
  }
  return { nx, nz, cell, bounds, blocked, walkable, y, settle, standAt, sees, path, towards, deckAt: (x, z) => deckAt(decks, x, z), lineDist };
}
