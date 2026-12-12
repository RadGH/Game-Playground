// Build Kit — a base: its 4 m grid, the pieces on it, the rules (snap, ground, support, cost), the compact rows it is
// saved as, and its colliders in the world (walker + Drive Kit). Pure (no three.js); the same rules run in a game's sim.
//
//   const base = createBase({ at: [x, y, z], yaw, pieces, ground, now })
//     at       the first foundation's middle; y = the base's floor level (storey 0's floor top)
//     yaw      radians, snapped to 15° steps (pieces.json grid.yawStep)
//     pieces   data/pieces.json (loadPieces())
//     ground   { heightAt(x, z), waterAt?(x, z) → level | null } — the world's ground (Realm Kit realm, a flat pad)
//     now      () → ms (refunds: 100 % within 60 s of placing, 75 % after)
//   base.check(row, { have }) → { ok, reason, cost, steps, kind }   would this piece go here? (the ghost's words)
//   base.add(row, opts) → result (as check; placed when ok)          base.remove(i, j, k, face, slotKind) → { ok, reason, refund }
//   base.removeCheck(row) → { ok, reason, refund }                    base.find(row) → the piece in that slot (or null)
//   base.snap(point, piece, turn) → row                               the row a world point aims at (the ghost)
//   base.rows() / base.load(rows)                                     compact rows [i, j, k, face, piece, tier] (codes below)
//   base.toJSON() → { v, at, yaw, rows }    fromJSON(json, opts) → base
//   base.list() → [{ i, j, k, face, piece, tier, steps, at, yaw }]    every piece, with its world place and support steps
//   base.instances() → { 'kind|tier': [{ x, y, z, yaw, sy }] }        what to draw (foundations as cap + stretched body,
//                                                                     the joint posts where walls / fences meet)
//   base.colliders() → [{ t: 'box' | 'slope' | 'hip', … }]            world colliders (js/shapes.js forms, placed)
//   base.surfaceAt(x, z, y, up) · base.push(x, z, y, r, h)            the walker: what it stands on, what stops it
//   base.near(x, z, r) → colliders near a point (a spatial hash, 8 m cells)
//   base.driveStatics(x, z, r) → [{ key, kind: 'box', at, half, quat }]   Drive Kit statics near a point
//   base.version                                                      bumps on every change (redraw / re-collide)
//   base.preview(row) → instances of that one piece (the ghost)     base.groundUnderCell(i, j) → { min, max, water }
//
// Rows: piece and tier are small numbers (PIECE_CODES / TIER_CODES below: append-only, never reordered — saves use them).
// face: a square's piece → its facing (0 north −z, 1 east +x, 2 south +z, 3 west −x); an edge piece → its edge of the
// square (stored as 0 north or 3 west: the east edge of (i, j) IS the west edge of (i + 1, j)); a corner piece → 0 (the
// square's north-west corner).
import { shapeOf, slopeTop, slopeBottom, hipTop } from './shapes.js';

export const PIECE_CODES = Object.freeze(['foundation-low', 'foundation-mid', 'foundation-tall', 'floor', 'wall', 'wall-half', 'wall-window', 'wall-door', 'wall-wide', 'roof-flat', 'roof-slope', 'roof-corner', 'ramp', 'stairs', 'pillar', 'fence', 'gate', 'light']);
export const TIER_CODES = Object.freeze(['timber', 'stone', 'alloy']);
export const DIR = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);
const EPS = 1e-6;

export async function loadPieces(url = new URL('../data/pieces.json', import.meta.url)) {
  if (typeof process !== 'undefined' && process.versions?.node && typeof window === 'undefined') {
    const fs = await import('node:fs');
    return JSON.parse(fs.readFileSync(url, 'utf8'));
  }
  const r = await fetch(url); if (!r.ok) throw new Error('buildkit: could not load pieces.json'); return r.json();
}

/** The base's turn: snapped to the grid's yaw step (15°). */
export const snapYaw = (yaw, step = 15) => { const s = step * Math.PI / 180; return Math.round(yaw / s) * s; };

/** The canonical slot of an edge: [i, j, f] with f 0 (north) or 3 (west). */
export function edgeKey(i, j, f) {
  f = ((f % 4) + 4) % 4;
  if (f === 1) return [i + 1, j, 3];
  if (f === 2) return [i, j + 1, 0];
  return [i, j, f];
}

/** Goods needed for one piece in one tier ({ id: n }); and a sentence for the ghost ("4 Planks · 2 Stone"). */
export const costOf = (P, piece, tier) => ({ ...(P.pieces[piece]?.cost?.[tier] || {}) });
export const costText = (P, cost) => Object.entries(cost).map(([k, n]) => `${n} ${P.goods?.[k] || k}`).join(' · ');

export function createBase({ at, yaw = 0, pieces: P, ground = null, now = () => Date.now(), blocked = null } = {}) {
  if (!P?.pieces) throw new Error('buildkit: createBase needs pieces (loadPieces())');
  const G = P.grid, CELL = G.cell, STOREY = G.storey, MAXSTEP = G.supportSteps;
  const base = { at: [at[0], at[1], at[2]], yaw: snapYaw(yaw, G.yawStep), version: 0 };
  const cs = () => Math.cos(base.yaw), sn = () => Math.sin(base.yaw);
  /** base-local (lx, ly, lz) → world */
  const toWorld = (lx, ly, lz) => [base.at[0] + lx * cs() + lz * sn(), base.at[1] + ly, base.at[2] - lx * sn() + lz * cs()];
  const toLocal = (x, y, z) => { const dx = x - base.at[0], dz = z - base.at[2]; return [dx * cs() - dz * sn(), y - base.at[1], dx * sn() + dz * cs()]; };

  const pieces = new Map();       // slot key → piece { i, j, k, face, piece, tier, t }
  const blocks = new Map();       // slot key → slot key of the piece that keeps it clear (ramps, stairwells)
  let cacheCol = null, cacheHash = null;

  // ------------------------------------------------------------------ slots
  /** The slot kind of a piece: 'cell' (a square's floor layer: foundations, floors, roofs), 'space' (the room above a
   *  square's floor: ramps, stairs), 'edge' or 'corner'. */
  const slotOf = (piece) => { const d = P.pieces[piece]; return d?.layer === 'space' ? 'space' : d?.slot; };
  const keyOf = (slot, i, j, k, f = 0) => (slot === 'cell' ? `c${i},${j},${k}` : slot === 'space' ? `s${i},${j},${k}` : slot === 'edge' ? `e${i},${j},${k},${f}` : `v${i},${j},${k}`);
  /** The row normalised: edges canonical, corners face 0, squares without a facing face 0. */
  function norm(row) {
    let [i, j, k, face, piece, tier] = row;
    const d = P.pieces[piece]; if (!d) return null;
    if (d.slot === 'edge') [i, j, face] = edgeKey(i, j, face);
    else if (d.slot === 'corner') face = 0;
    else if (!d.turns) face = 0;
    else face = ((face % 4) + 4) % 4;
    return [i || 0, j || 0, k || 0, face || 0, piece, tier];
  }
  const rowKey = r => keyOf(slotOf(r[4]), r[0], r[1], r[2], r[3]);
  /** Every slot a piece fills, and the ones it keeps clear. */
  function footprint(r) {
    const [i, j, k, f, piece] = r, d = P.pieces[piece];
    if (d.slot !== 'cell') return { fills: [rowKey(r)], clears: [] };
    const n = d.cells || 1, [di, dj] = DIR[f], fills = [], clears = [];
    for (let s = 0; s < n; s++) fills.push(keyOf(slotOf(piece), i + di * s, j + dj * s, k));
    if (piece === 'ramp') {
      for (let s = 1; s < n; s++) clears.push(keyOf('cell', i + di * s, j + dj * s, k + 1));
      // the edges it runs across (between its squares) at its level
      for (let s = 0; s < n - 1; s++) { const [a, b, c] = edgeKey(i + di * s, j + dj * s, f); clears.push(keyOf('edge', a, b, k, c)); }
    }
    if (piece === 'stairs') clears.push(keyOf('cell', i, j, k + 1));
    return { fills, clears };
  }

  // ------------------------------------------------------------------ places
  /** Local anchor (metres) and turn of a row. */
  function place(r) {
    const [i, j, k, f, piece] = r, d = P.pieces[piece], y = k * STOREY;
    if (d.slot === 'edge') return f === 3 ? { x: i * CELL - CELL / 2, y, z: j * CELL, yaw: Math.PI / 2 } : { x: i * CELL, y, z: j * CELL - CELL / 2, yaw: 0 };
    if (d.slot === 'corner') return { x: i * CELL - CELL / 2, y, z: j * CELL - CELL / 2, yaw: 0 };
    return { x: i * CELL, y, z: j * CELL, yaw: -f * Math.PI / 2 };
  }
  /** Where a row's middle is, in squares (for the sideways steps of the support rule). */
  function anchor(r) {
    const [i, j, , f, piece] = r, d = P.pieces[piece];
    if (d.slot === 'edge') return f === 3 ? [i - 0.5, j] : [i, j - 0.5];
    if (d.slot === 'corner') return [i - 0.5, j - 0.5];
    const n = d.cells || 1, [di, dj] = DIR[f];
    return [i + di * (n - 1) / 2, j + dj * (n - 1) / 2];
  }
  /** World ground under a local footprint rectangle (9 samples) → { min, max, water } */
  function groundUnder(lx0, lz0, lx1, lz1) {
    if (!ground) return { min: -Infinity, max: -Infinity, water: false };
    let mn = Infinity, mx = -Infinity, water = false;
    for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) {
      const lx = lx0 + (lx1 - lx0) * a / 2, lz = lz0 + (lz1 - lz0) * b / 2, w = toWorld(lx, 0, lz);
      const h = ground.heightAt(w[0], w[2]); mn = Math.min(mn, h); mx = Math.max(mx, h);
      const wl = ground.waterAt?.(w[0], w[2]); if (wl != null && wl > h + 0.05) water = true;
    }
    return { min: mn, max: mx, water };
  }
  const groundAtLocal = (lx, lz) => { if (!ground) return -Infinity; const w = toWorld(lx, 0, lz); return ground.heightAt(w[0], w[2]); };

  // ------------------------------------------------------------------ contacts and the support rule
  /** The slots a row touches (pieces there hold it or are held by it). */
  function touches(r) {
    const [i, j, k, f, piece] = r, d = P.pieces[piece], out = [];
    const cellsOf = () => { const n = d.cells || 1, [di, dj] = DIR[f], c = []; for (let s = 0; s < n; s++) c.push([i + di * s, j + dj * s]); return c; };
    const edgesOfCell = (a, b, kk) => [0, 1, 2, 3].map(e => { const [x, y, z] = edgeKey(a, b, e); return keyOf('edge', x, y, kk, z); });
    const cornersOfCell = (a, b, kk) => [[a, b], [a + 1, b], [a, b + 1], [a + 1, b + 1]].map(([x, y]) => keyOf('corner', x, y, kk));
    if (d.slot === 'cell') {
      for (const [a, b] of cellsOf()) {
        out.push(...edgesOfCell(a, b, k), ...edgesOfCell(a, b, k - 1), ...cornersOfCell(a, b, k), ...cornersOfCell(a, b, k - 1));
        for (const [di, dj] of DIR) out.push(keyOf('cell', a + di, b + dj, k));
        out.push(keyOf('space', a, b, k), keyOf('space', a, b, k - 1));     // stairs or a ramp on this floor, or reaching it
      }
      if (slotOf(piece) === 'space') {
        // a ramp or stairs: stands on its squares' floors, reaches the next storey at its top end (the square beyond it
        // and that edge), walls beside it
        const c = cellsOf(), [di, dj] = DIR[f], [a, b] = c[c.length - 1];
        out.length = 0;
        for (const [x, y] of c) out.push(keyOf('cell', x, y, k), ...edgesOfCell(x, y, k));
        out.push(keyOf('cell', a + di, b + dj, k + 1), keyOf('cell', a, b, k + 1));
        const [x, y, z] = edgeKey(a, b, f); out.push(keyOf('edge', x, y, k + 1, z));
      }
    } else if (d.slot === 'edge') {
      const cells = f === 3 ? [[i - 1, j], [i, j]] : [[i, j - 1], [i, j]];
      for (const [a, b] of cells) out.push(keyOf('cell', a, b, k), keyOf('cell', a, b, k + 1), keyOf('space', a, b, k));
      out.push(keyOf('edge', i, j, k - 1, f), keyOf('edge', i, j, k + 1, f));
      const ends = f === 3 ? [[i, j], [i, j + 1]] : [[i, j], [i + 1, j]];
      for (const [a, b] of ends) {
        out.push(keyOf('corner', a, b, k));
        // every edge meeting at this corner, this storey
        out.push(keyOf('edge', a, b, k, 0), keyOf('edge', a - 1, b, k, 0), keyOf('edge', a, b, k, 3), keyOf('edge', a, b - 1, k, 3));
      }
    } else {
      for (const [a, b] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) out.push(keyOf('cell', a, b, k), keyOf('cell', a, b, k - 1));
      out.push(keyOf('edge', i, j, k, 0), keyOf('edge', i - 1, j, k, 0), keyOf('edge', i, j, k, 3), keyOf('edge', i, j - 1, k, 3));
      out.push(keyOf('corner', i, j, k - 1), keyOf('corner', i, j, k + 1));
    }
    const self = new Set(footprint(r).fills);
    return [...new Set(out)].filter(s => !self.has(s));
  }
  /** Does this piece stand on the ground by itself (a fence, a gate, a pillar, a light post, a ramp's or stairs' foot)? */
  function onGround(r) {
    const [i, j, k, f, piece] = r, d = P.pieces[piece];
    if (!d.ground || !ground) return false;
    const pl = place(r), foot = base.at[1] + k * STOREY;
    let gx = pl.x, gz = pl.z;
    if (d.slot === 'cell') { const [di, dj] = DIR[f]; gx = (i - di * 0.45) * CELL; gz = (j - dj * 0.45) * CELL; }   // the foot end
    const g = groundAtLocal(gx, gz);
    return g <= foot + 0.35 && g >= foot - 0.6;
  }
  /** The support graph of a set of pieces: who fills which slot (owner), who touches each slot (rev), and every
   *  piece's support steps (Dijkstra from foundations and ground-standing pieces; sideways moves cost their distance in
   *  squares, up and down cost nothing; contacts count both ways). */
  function supportGraph(map = pieces) {
    const owner = new Map(), rev = new Map(), T = new Map();
    for (const [k, p] of map) for (const s of footprint(rowOf(p)).fills) owner.set(s, k);
    for (const [k, p] of map) { const t = touches(rowOf(p)); T.set(k, t); for (const s of t) { let l = rev.get(s); if (!l) rev.set(s, l = []); l.push(k); } }
    const nb = k => { const out = new Set(); for (const s of T.get(k)) { const o = owner.get(s); if (o && o !== k) out.add(o); } for (const s of footprint(rowOf(map.get(k))).fills) for (const o of rev.get(s) || []) if (o !== k) out.add(o); return out; };
    const dist = new Map(), H = [];
    const push = (d, k) => { H.push([d, k]); let i = H.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
    const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < H.length && H[a][0] < H[m][0]) m = a; if (b < H.length && H[b][0] < H[m][0]) m = b; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return top; };
    const run = () => {
      while (H.length) {
        const [dd, k] = pop(); if (dd > (dist.get(k) ?? Infinity) + EPS) continue;
        const a0 = anchor(rowOf(map.get(k)));
        for (const o of nb(k)) {
          const a1 = anchor(rowOf(map.get(o))), nd = dd + Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
          if (nd < (dist.get(o) ?? Infinity) - EPS) { dist.set(o, nd); push(nd, o); }
        }
      }
    };
    for (const [k, p] of map) { const d = P.pieces[p.piece]; if (d.foundation || onGround(rowOf(p))) { dist.set(k, 0); push(0, k); } }
    run();
    /** A piece just added to `map` (steps known): into the graph, and any shorter ways it opens for the others. */
    const added = (k, steps) => {
      const p = map.get(k), r = rowOf(p), t = touches(r);
      for (const s of footprint(r).fills) owner.set(s, k);
      T.set(k, t); for (const s of t) { let l = rev.get(s); if (!l) rev.set(s, l = []); l.push(k); }
      dist.set(k, steps); push(steps, k); run();
    };
    return { owner, rev, dist, added };
  }
  const supportSteps = map => supportGraph(map).dist;
  let cacheGraph = null;
  const graphNow = () => (cacheGraph ||= supportGraph());
  /** A new piece's support steps against the base as it stands (its own contacts only: adding never lengthens others). */
  function stepsFor(row) {
    const d = P.pieces[row[4]];
    if (d.foundation || onGround(row)) return 0;
    const G = graphNow(), a0 = anchor(row), seen = new Set();
    for (const s of touches(row)) { const o = G.owner.get(s); if (o) seen.add(o); }
    for (const s of footprint(row).fills) for (const o of G.rev.get(s) || []) seen.add(o);
    let best = Infinity;
    for (const o of seen) { const dd = G.dist.get(o); if (dd === undefined) continue; const a1 = anchor(rowOf(pieces.get(o))); best = Math.min(best, dd + Math.hypot(a1[0] - a0[0], a1[1] - a0[1])); }
    return best;
  }
  const rowOf = p => [p.i, p.j, p.k, p.face, p.piece, p.tier];
  const stepsNow = () => graphNow().dist;

  // ------------------------------------------------------------------ the rules
  function check(row0, { have = null } = {}) {
    const row = norm(row0);
    if (!row) return { ok: false, reason: 'Unknown piece' };
    const [i, j, k, f, piece, tier] = row, d = P.pieces[piece];
    if (!d.cost?.[tier]) return { ok: false, reason: 'Not made in that material' };
    const cost = costOf(P, piece, tier), res = (ok, reason, extra = {}) => ({ ok, reason, cost, piece, tier, row, ...extra });
    // 1. the slots
    const fp = footprint(row);
    for (const s of fp.fills) {
      if (pieces.has(s)) return res(false, 'Something is already built here');
      if (blocks.has(s)) return res(false, P.pieces[pieces.get(blocks.get(s))?.piece]?.slot ? (pieces.get(blocks.get(s)).piece === 'stairs' ? 'Keep the stairwell clear' : 'The ramp runs through here') : 'Something is in the way');
    }
    for (const s of fp.clears) if (pieces.has(s)) return res(false, piece === 'stairs' ? 'The stairwell above must be clear' : 'Something stands in the ramp\'s way');
    // 2. the ground
    const pl = place(row), top = base.at[1] + k * STOREY;
    if (d.foundation) {
      const g = groundUnder(pl.x - CELL / 2, pl.z - CELL / 2, pl.x + CELL / 2, pl.z + CELL / 2);
      if (g.water) return res(false, 'Can\'t build on water');
      if (g.max > top + 0.05) return res(false, `The ground rises above the floor here (${fmt(g.max - top)} m): build a storey higher`);
      if (top - g.min > d.depth) {
        const taller = Object.entries(P.pieces).filter(([, q]) => q.foundation && q.depth >= top - g.min).sort((a, b) => a[1].depth - b[1].depth)[0];
        return res(false, taller ? `Too high above the ground (${fmt(top - g.min)} m): use ${taller[1].label}` : `Too high above the ground (${fmt(top - g.min)} m)`);
      }
    } else if (ground && d.slot === 'cell' && piece !== 'ramp' && piece !== 'stairs') {
      const g = groundUnder(pl.x - CELL / 2 + 0.2, pl.z - CELL / 2 + 0.2, pl.x + CELL / 2 - 0.2, pl.z + CELL / 2 - 0.2);
      if (g.max > top + 0.05 - (d.group === 'roof' ? 0 : 0)) return res(false, 'The ground is in the way: build a foundation here');
    } else if (ground && d.ground && d.slot !== 'cell') {
      const g = groundAtLocal(pl.x, pl.z);
      if (g > top + 0.35) return res(false, 'The ground is in the way');
    } else if (ground && (piece === 'ramp' || piece === 'stairs')) {
      const n = d.cells || 1, [di, dj] = DIR[f];
      for (let s = 0; s < n; s++) {
        const cx = (i + di * s) * CELL, cz = (j + dj * s) * CELL, g = groundUnder(cx - 1.6, cz - 1.6, cx + 1.6, cz + 1.6);
        // the slope's height over each square (its far end is the highest)
        const yAt = top + (d.rise || 3) * (s + 1) / n;
        if (g.max > yAt + 0.1) return res(false, 'The ground is in the way');
      }
    }
    if (blocked) { const why = blocked(row, { toWorld, place: pl }); if (why) return res(false, why); }
    // 3. support: the piece with the others (dist from foundations and ground support)
    const steps = stepsFor(row);
    if (!d.foundation && !Number.isFinite(steps)) return res(false, pieces.size ? 'Nothing here to hold it up' : 'Start with a foundation', { steps });
    if (steps > MAXSTEP + EPS) return res(false, `Too far from a foundation (${fmt(steps)} squares; ${MAXSTEP} at most)`, { steps });
    // 4. the goods
    if (have) {
      for (const [g, n] of Object.entries(cost)) { const h = have(g); if (h < n) return res(false, `Needs ${n} ${P.goods?.[g] || g} (you have ${Math.max(0, Math.floor(h))})`, { steps }); }
    }
    return res(true, '', { steps });
  }
  const fmt = v => (Math.round(v * 10) / 10).toString();

  function changed() { base.version++; cacheGraph = null; cacheCol = null; cacheHash = null; }
  function add(row0, opts = {}) {
    const r = check(row0, opts); if (!r.ok) return r;
    const [i, j, k, f, piece, tier] = r.row, fp = footprint(r.row), key = fp.fills[0];
    const p = { i, j, k, face: f, piece, tier, t: now() };
    pieces.set(key, p);
    for (const s of fp.fills.slice(1)) blocks.set(s, key);
    for (const s of fp.clears) blocks.set(s, key);
    const G = cacheGraph;
    changed();
    if (G && Number.isFinite(r.steps)) { G.added(key, r.steps); cacheGraph = G; }      // (removing rebuilds it)
    return r;
  }
  function find(row0) { const row = norm(row0); if (!row) return null; const s = rowKey(row); return pieces.get(s) || (blocks.has(s) ? pieces.get(blocks.get(s)) : null); }
  function removeCheck(row0) {
    const p = find(row0); if (!p) return { ok: false, reason: 'Nothing to take down here' };
    const r = rowOf(p), key = footprint(r).fills[0];
    const trial = new Map(pieces); trial.delete(key);
    const dist = supportSteps(trial);
    let held = 0; for (const k2 of trial.keys()) if (!(dist.get(k2) <= MAXSTEP + EPS)) held++;
    const cost = costOf(P, p.piece, p.tier), share = now() - p.t <= 60000 ? 1 : 0.75;
    const refund = Object.fromEntries(Object.entries(cost).map(([g, n]) => [g, Math.floor(n * share)]).filter(([, n]) => n > 0));
    if (held) return { ok: false, reason: `It holds up ${held} piece${held > 1 ? 's' : ''}: take ${held > 1 ? 'those' : 'that'} down first`, piece: p, refund };
    return { ok: true, reason: '', piece: p, refund, share };
  }
  function remove(row0) {
    const r = removeCheck(row0); if (!r.ok) return r;
    const row = rowOf(r.piece), fp = footprint(row);
    pieces.delete(fp.fills[0]);
    for (const [s, o] of [...blocks]) if (o === fp.fills[0]) blocks.delete(s);
    changed();
    return r;
  }

  // ------------------------------------------------------------------ the ghost's slot from a world point
  /** The row a world point (where the player aims) gives for this piece; `turn` 0–3 for pieces with a facing. */
  function snap(point, piece, turn = 0) {
    const d = P.pieces[piece], [lx, ly, lz] = toLocal(point[0], point[1], point[2]);
    const fi = lx / CELL, fj = lz / CELL;
    if (d.slot === 'cell') {
      const k = d.foundation ? Math.round(ly / STOREY) : Math.floor((ly + 0.5) / STOREY);
      return norm([Math.round(fi), Math.round(fj), k, turn, piece, null]);
    }
    const k = Math.floor((ly + 0.5) / STOREY);
    if (d.slot === 'corner') return norm([Math.round(fi + 0.5), Math.round(fj + 0.5), k, 0, piece, null]);
    // the nearest edge of the square under the point
    const i = Math.round(fi), j = Math.round(fj), u = fi - i, v = fj - j;
    const f = Math.abs(u) > Math.abs(v) ? (u > 0 ? 1 : 3) : (v > 0 ? 2 : 0);
    return norm([i, j, k, f, piece, null]);
  }

  // ------------------------------------------------------------------ rows
  const rows = () => [...pieces.values()].map(p => [p.i, p.j, p.k, p.face, PIECE_CODES.indexOf(p.piece), TIER_CODES.indexOf(p.tier)])
    .sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0] || a[3] - b[3] || a[4] - b[4]);
  /** Puts saved rows back as they were (no rules: a save is trusted; unknown codes are skipped and counted). */
  function load(R) {
    pieces.clear(); blocks.clear(); let skipped = 0;
    for (const r of R || []) {
      const piece = PIECE_CODES[r[4]], tier = TIER_CODES[r[5]];
      if (!piece || !tier || !Array.isArray(r) || r.length < 6) { skipped++; continue; }
      const row = norm([r[0], r[1], r[2], r[3], piece, tier]), fp = footprint(row);
      if (pieces.has(fp.fills[0])) { skipped++; continue; }
      pieces.set(fp.fills[0], { i: row[0], j: row[1], k: row[2], face: row[3], piece, tier, t: -Infinity });
      for (const s of fp.fills.slice(1)) blocks.set(s, fp.fills[0]);
      for (const s of fp.clears) blocks.set(s, fp.fills[0]);
    }
    changed();
    return { skipped };
  }
  const toJSON = () => ({ v: 1, at: base.at.map(v => Math.round(v * 1000) / 1000), yaw: Math.round(base.yaw * 1e6) / 1e6, rows: rows() });

  function list() {
    const st = stepsNow();
    return [...pieces.entries()].map(([key, p]) => { const pl = place(rowOf(p)), w = toWorld(pl.x, pl.y, pl.z); return { ...p, key, steps: st.get(key) ?? Infinity, at: w, yaw: base.yaw + pl.yaw }; });
  }

  // ------------------------------------------------------------------ drawing: instances per kind × tier
  function instances() {
    const out = {}, put = (kind, tier, lx, ly, lz, yaw, sy = 1) => { const w = toWorld(lx, ly, lz); (out[kind + '|' + tier] ||= []).push({ x: w[0], y: w[1], z: w[2], yaw: base.yaw + yaw, sy }); };
    const jointAt = new Map();     // corner key → { rank, tier }
    for (const p of [...pieces.keys()].sort().map(k => pieces.get(k))) {      // slot order: the same drawing however it was built
      const r = rowOf(p), pl = place(r), d = P.pieces[p.piece];
      if (d.foundation) {
        put('found-cap', p.tier, pl.x, pl.y, pl.z, 0);
        const top = base.at[1] + pl.y, g = groundUnder(pl.x - 2, pl.z - 2, pl.x + 2, pl.z + 2);
        const bottom = Math.min(top - d.height, (Number.isFinite(g.min) ? g.min : top - d.height) - 0.3);
        put('found-body', p.tier, pl.x, pl.y - 0.23, pl.z, 0, Math.max(0.05, top - 0.23 - bottom));
        continue;
      }
      put(p.piece, p.tier, pl.x, pl.y, pl.z, pl.yaw);
      if (d.slot === 'edge') {
        const rank = p.piece === 'fence' || p.piece === 'gate' ? 1 : 2;
        const ends = p.face === 3 ? [[p.i, p.j], [p.i, p.j + 1]] : [[p.i, p.j], [p.i + 1, p.j]];
        for (const [a, b] of ends) { const key = keyOf('corner', a, b, p.k), o = jointAt.get(key); if (!o || rank > o.rank) jointAt.set(key, { rank, tier: p.tier, a, b, k: p.k }); }
      }
    }
    for (const [key, J] of jointAt) {
      if (pieces.has(key)) continue;            // a pillar or light post stands there instead
      put(J.rank === 2 ? 'joint-wall' : 'joint-fence', J.tier, J.a * CELL - CELL / 2, J.k * STOREY, J.b * CELL - CELL / 2, 0);
    }
    return out;
  }

  // ------------------------------------------------------------------ colliders
  function colliders() {
    if (cacheCol) return cacheCol;
    const out = [], inst = instances();
    for (const [kt, list] of Object.entries(inst)) {
      const [kind, tier] = kt.split('|'), S = shapeOf(kind, tier);
      for (const o of list) for (const c of S.colliders) out.push(placeCollider(c, o));
    }
    return (cacheCol = out);
  }
  /** A piece-local collider placed at an instance { x, y, z, yaw, sy } (sy stretches y: foundation bodies). */
  function placeCollider(c, o) {
    const C = Math.cos(o.yaw), S = Math.sin(o.yaw), W = (lx, lz) => [o.x + lx * C + lz * S, o.z - lx * S + lz * C];
    if (c.box) {
      const [x, z] = W(c.box[0], c.box[2]);
      return { t: 'box', auto: !!c.auto, x, z, y0: o.y + (c.box[1] - c.half[1]) * o.sy, y1: o.y + (c.box[1] + c.half[1]) * o.sy, w: c.half[0] * 2, d: c.half[2] * 2, yaw: o.yaw + (c.yaw || 0), r: Math.hypot(c.half[0], c.half[2]) };
    }
    const L = c.slope || c.hip, cx = (L.x[0] + L.x[1]) / 2, cz = (L.z[0] + L.z[1]) / 2, [x, z] = W(cx, cz);
    return { t: c.slope ? 'slope' : 'hip', x, z, yaw: o.yaw, y: o.y, local: { ...(c.slope || c.hip), cx, cz },
      w: Math.abs(L.x[1] - L.x[0]), d: Math.abs(L.z[1] - L.z[0]), r: Math.hypot(L.x[1] - L.x[0], L.z[1] - L.z[0]) / 2 };
  }
  function hash() {
    if (cacheHash) return cacheHash;
    const H = new Map(), cellOf = v => Math.floor(v / 8);
    for (const c of colliders()) {
      const r = c.r + 0.1;
      for (let a = cellOf(c.x - r); a <= cellOf(c.x + r); a++) for (let b = cellOf(c.z - r); b <= cellOf(c.z + r); b++) { const k = a + ',' + b; if (!H.has(k)) H.set(k, []); H.get(k).push(c); }
    }
    return (cacheHash = H);
  }
  function near(x, z, r = 1) {
    const H = hash(), out = new Set();
    for (let a = Math.floor((x - r) / 8); a <= Math.floor((x + r) / 8); a++) for (let b = Math.floor((z - r) / 8); b <= Math.floor((z + r) / 8); b++) for (const c of H.get(a + ',' + b) || []) if (Math.hypot(c.x - x, c.z - z) <= c.r + r) out.add(c);
    return [...out];
  }
  /** A world point in a collider's own frame. */
  const localOf = (c, x, z) => { const C = Math.cos(c.yaw), S = Math.sin(c.yaw), dx = x - c.x, dz = z - c.z; return [dx * C - dz * S, dx * S + dz * C]; };
  /** The collider's top at a world point (null when the point is off its footprint). */
  function topOf(c, x, z, pad = 0) {
    const [lx, lz] = localOf(c, x, z);
    if (Math.abs(lx) > c.w / 2 + pad || Math.abs(lz) > c.d / 2 + pad) return null;
    if (c.t === 'box') return { top: c.y1, bottom: c.y0 };
    const L = c.local, px = lx + L.cx, pz = lz + L.cz;
    if (c.t === 'slope') return { top: c.y + slopeTop(L, pz), bottom: c.y + slopeBottom(L, pz) };
    const t = c.y + hipTop(L, Math.min(L.x[1], Math.max(L.x[0], px)), Math.min(L.z[1], Math.max(L.z[0], pz))); return { top: t, bottom: t - L.t };
  }
  /** The highest walkable top at (x, z) that the feet at y can reach (up `up` metres), or null. */
  function surfaceAt(x, z, y, up = 0.65) {
    let best = null;
    for (const c of near(x, z, 0.5)) { const T = topOf(c, x, z); if (T && T.top <= y + up && (best === null || T.top > best)) best = T.top; }
    return best;
  }
  /** Pushes a walker (feet y, radius r, height h) out of what it can't step onto → [x, z]. */
  function push(x, z, y, r = 0.35, h = 1.7, up = 0.65) {
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const c of near(x, z, r + 0.5)) {
        const T = topOf(c, x, z, r); if (!T) continue;
        if (T.top <= y + up || T.bottom >= y + h) continue;
        const [lx, lz] = localOf(c, x, z), hx = c.w / 2 + r, hz = c.d / 2 + r;
        let ox = lx, oz = lz;
        if (hx - Math.abs(lx) < hz - Math.abs(lz)) ox = Math.sign(lx || 1) * hx; else oz = Math.sign(lz || 1) * hz;
        const C = Math.cos(c.yaw), S = Math.sin(c.yaw);
        x = c.x + ox * C + oz * S; z = c.z - ox * S + oz * C; moved = true;
      }
      if (!moved) break;
    }
    return [x, z];
  }
  /** Drive Kit statics near (x, z): boxes (turned by the base) and the slopes as tilted boxes (ramps, stairs, roofs). */
  function driveStatics(x, z, r = 40) {
    const out = [];
    for (const c of near(x, z, r)) {
      const qy = [0, Math.sin(c.yaw / 2), 0, Math.cos(c.yaw / 2)];
      if (c.auto) continue;                // trims and strips: the walker's only
      if (c.t === 'box') { out.push({ key: `b${c.x.toFixed(2)},${c.z.toFixed(2)},${c.y0.toFixed(2)},${c.yaw.toFixed(3)}`, kind: 'box', at: [c.x, (c.y0 + c.y1) / 2, c.z], half: [c.w / 2, Math.max(0.02, (c.y1 - c.y0) / 2), c.d / 2], quat: qy }); continue; }
      if (c.t !== 'slope') continue;        // the roof corner: no vehicle goes there
      const L = c.local; if (L.yb) continue;     // stair side walls (no vehicle on stairs)
      const dy = L.y[1] - L.y[0], dz = L.z[1] - L.z[0], len = Math.hypot(dy, dz), tp = L.t * Math.abs(dz) / len;   // thickness across the slab
      const uy = (L.y[0] - L.y[1]) / len, uz = (L.z[0] - L.z[1]) / len;       // the box's long axis, high end → low end
      const th = Math.atan2(-uy, uz), qx = [Math.sin(th / 2), 0, 0, Math.cos(th / 2)];
      const zm = (L.z[0] + L.z[1]) / 2, ym = c.y + (L.y[0] + L.y[1]) / 2;
      // the centre: half the thickness below the top, along the box's own up
      const ly = ym - tp / 2 * Math.cos(th), lz = zm - L.cz - tp / 2 * Math.sin(th);
      const C = Math.cos(c.yaw), S = Math.sin(c.yaw), px = (L.x[0] + L.x[1]) / 2 - L.cx;
      out.push({ key: `s${c.x.toFixed(2)},${c.z.toFixed(2)},${c.y.toFixed(2)},${c.yaw.toFixed(3)}`, kind: 'box', at: [c.x + px * C + lz * S, ly, c.z - px * S + lz * C], half: [c.w / 2, tp / 2, len / 2], quat: qmul(qy, qx) });
    }
    return out;
  }

  Object.assign(base, { check, add, remove, removeCheck, find, snap, rows, load, toJSON, list, instances, colliders, near, surfaceAt, push, driveStatics, toWorld, toLocal, place, footprint, P, topOf });
  Object.defineProperty(base, 'size', { get: () => pieces.size });
  /** What one row would draw on this grid (the ghost), without the rules. */
  base.preview = row => { const r = norm(row); if (!r) return {}; const one = createBase({ at: base.at, yaw: base.yaw, pieces: P, ground }); one.load([[r[0], r[1], r[2], r[3], PIECE_CODES.indexOf(r[4]), TIER_CODES.indexOf(r[5])]]); return one.instances(); };
  base.ground = ground;
  /** The ground under a square of this grid: { min, max, water } (a first foundation sets the base's floor level by it). */
  base.groundUnderCell = (i, j) => groundUnder(i * CELL - CELL / 2, j * CELL - CELL / 2, i * CELL + CELL / 2, j * CELL + CELL / 2);
  return base;
}
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];

/** A base from its saved form. */
export function fromJSON(json, opts) {
  const b = createBase({ ...opts, at: json.at, yaw: json.yaw });
  b.load(json.rows);
  return b;
}
