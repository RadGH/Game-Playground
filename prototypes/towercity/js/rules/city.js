// Tower City — the city inside the tower. Pure: the simulation, the page and the node tests all use it.
//
// Every fused piece is a few storey cells (4 m x 3.6 m). From where the cells stand (at rest) come:
//   neighbours  — side by side on one storey (a gap of 0.9 m or less, overlapping 1.8 m or more up and down), or one on
//                 the other (0.5 m or less apart, overlapping 1.5 m or more across);
//   upgrades    — a home beside a garden floor is a Garden home (+50% people), and so on (pieces.json "upgrades"); water
//                 tanks and power floors serve the nearest 6 homes or offices within 2 storeys;
//   merges      — patterns that join into one bigger part, match style (pieces.json "merges"): 3 homes in a row = an
//                 Apartment block, a 2 x 2 block of offices = Headquarters, 3 shops in a row = a Shopping arcade, 2
//                 garden floors one on the other = a Sky garden. A merged part is stronger (its joints) and worth more.
// A merge, once made, stays while all its members stand; a member lost breaks the merge up.

import { dsin, dcos } from '../sim/fmath.js';

export const SIDE_GAP = 0.9, SIDE_OVERLAP = 1.8, UP_GAP = 0.5, UP_OVERLAP = 1.5, ROW_STEP = 1.2;

/** The rest cells of a piece in the world: [{ x0, x1, y0, y1 }] (rest pose; small turns are ignored for the grid). */
export function cellsOf(p, cell) {
  const { x, y } = p.rest, c = dcos(p.rest.a || 0), s = dsin(p.rest.a || 0);
  return p.cellsLocal.map(([cx, cy]) => { const wx = x + c * cx - s * cy, wy = y + s * cx + c * cy; return { x0: wx - cell.w / 2, x1: wx + cell.w / 2, y0: wy - cell.h / 2, y1: wy + cell.h / 2 }; });
}
const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
const gap = (a0, a1, b0, b1) => Math.max(b0 - a1, a0 - b1);

/** How b sits against a: 'right' (b is to a's right), 'left', 'above', 'below' or null. */
export function relation(ca, cb) {
  let best = null;
  for (const a of ca) for (const b of cb) {
    if (gap(a.x0, a.x1, b.x0, b.x1) <= SIDE_GAP && overlap(a.y0, a.y1, b.y0, b.y1) >= SIDE_OVERLAP && overlap(a.x0, a.x1, b.x0, b.x1) < 1) return b.x0 > a.x0 ? 'right' : 'left';
    if (gap(a.y0, a.y1, b.y0, b.y1) <= UP_GAP && overlap(a.x0, a.x1, b.x0, b.x1) >= UP_OVERLAP && overlap(a.y0, a.y1, b.y0, b.y1) < 1) best = b.y0 > a.y0 ? 'above' : 'below';
  }
  return best;
}

/** pieces: fused city pieces [{ id, kind, rest, cellsLocal }]; data: pieces.json -> { links: Map(id -> [{ id, rel }]),
 *  cells: Map(id -> cells) } */
export function neighbours(pieces, data) {
  const cells = new Map(pieces.map(p => [p.id, cellsOf(p, data.cell)])), links = new Map(pieces.map(p => [p.id, []]));
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    const a = pieces[i], b = pieces[j], ca = cells.get(a.id), cb = cells.get(b.id);
    // (quick reject by the cells' box)
    const r = relation(ca, cb); if (!r) continue;
    links.get(a.id).push({ id: b.id, rel: r });
    links.get(b.id).push({ id: a.id, rel: { right: 'left', left: 'right', above: 'below', below: 'above' }[r] });
  }
  return { links, cells };
}

const useOf = (p, data) => data.kinds[p.kind]?.use || 'base';
const flat = p => p.cellsLocal.every(([, r]) => r === p.cellsLocal[0][1]);
const bottom = cells => Math.min(...cells.map(c => c.y0));

/** Keep the merges whose members all stand; find new ones among the rest (lowest piece id first, so the same tower
 *  always merges the same way). merges: [{ id, kind, members }] (mutated + returned with `made`: the new ones). */
export function updateMerges(pieces, data, merges, nb = neighbours(pieces, data)) {
  const here = new Set(pieces.map(p => p.id)), byId = new Map(pieces.map(p => [p.id, p]));
  const kept = merges.filter(m => m.members.every(id => here.has(id)));
  const taken = new Set(kept.flatMap(m => m.members)), made = [];
  let next = merges.reduce((n, m) => Math.max(n, m.id), 0) + 1;
  const free = (id, use) => !taken.has(id) && byId.has(id) && useOf(byId.get(id), data) === use && flat(byId.get(id));
  const nbr = (id, rel, use) => (nb.links.get(id) || []).filter(l => l.rel === rel && free(l.id, use)).map(l => l.id).sort((a, b) => a - b);
  const sameRow = (a, b) => Math.abs(bottom(nb.cells.get(a)) - bottom(nb.cells.get(b))) <= ROW_STEP;
  const sorted = [...pieces].sort((a, b) => a.id - b.id);
  for (const [kind, m] of Object.entries(data.merges)) {
    for (const p of sorted) {
      if (!free(p.id, m.of)) continue;
      let group = null;
      if (m.pattern === 'row3') {
        for (const b of nbr(p.id, 'right', m.of)) { if (!sameRow(p.id, b)) continue; const c = nbr(b, 'right', m.of).find(c => c !== p.id && sameRow(b, c)); if (c) { group = [p.id, b, c]; break; } }
      } else if (m.pattern === 'square2') {
        for (const b of nbr(p.id, 'right', m.of)) {
          if (!sameRow(p.id, b)) continue;
          for (const c of nbr(p.id, 'above', m.of)) { if (c === b) continue; const d = nbr(b, 'above', m.of).find(d => d !== c && d !== p.id && nbr(c, 'right', m.of).includes(d)); if (d) { group = [p.id, b, c, d]; break; } }
          if (group) break;
        }
      } else if (m.pattern === 'column2') {
        const b = nbr(p.id, 'above', m.of)[0]; if (b) group = [p.id, b];
      }
      if (!group) continue;
      for (const id of group) taken.add(id);
      const g = { id: next++, kind, members: group };
      kept.push(g); made.push(g);
    }
  }
  kept.made = made;
  return kept;
}

/** What the tower's city adds up to. -> { pop, jobs, beauty, merges, per: Map(id -> { pop, jobs, beauty, upgrades:
 *  [{ id, name, text }], merge }) } */
export function cityValue(pieces, data, merges, nb = neighbours(pieces, data)) {
  const byId = new Map(pieces.map(p => [p.id, p])), per = new Map();
  const mergeOf = new Map(); for (const m of merges) for (const id of m.members) mergeOf.set(id, m);
  // services: each tank / power floor serves its nearest eligible pieces within range
  const served = { water: new Set(), power: new Set() };
  const centre = p => { const cs = nb.cells.get(p.id); return [cs.reduce((s, c) => s + (c.x0 + c.x1) / 2, 0) / cs.length, cs.reduce((s, c) => s + (c.y0 + c.y1) / 2, 0) / cs.length]; };
  const wants = pieces.filter(p => ['home', 'office'].includes(useOf(p, data)));
  for (const src of [...pieces].sort((a, b) => a.id - b.id)) {
    const use = useOf(src, data); if (use !== 'water' && use !== 'power') continue;
    const [sx, sy] = centre(src), cap = data.kinds[src.kind].serves || 6;
    const near = wants.map(p => { const [x, y] = centre(p); return { p, dx: Math.abs(x - sx), dy: Math.abs(y - sy) }; })
      .filter(o => o.dx <= data.service.dx && o.dy <= data.service.dy).sort((a, b) => (a.dx + a.dy) - (b.dx + b.dy) || a.p.id - b.p.id);
    for (const o of near.slice(0, cap)) served[use].add(o.p.id);
  }
  let pop = 0, jobs = 0, beauty = 0;
  for (const p of pieces) {
    const k = data.kinds[p.kind]; if (!k) { per.set(p.id, { pop: 0, jobs: 0, beauty: 0, upgrades: [], merge: null }); continue; }
    const use = k.use, ups = [];
    let mp = 1, mj = 1, b = k.beauty || 0;
    const nUses = new Set((nb.links.get(p.id) || []).map(l => useOf(byId.get(l.id), data)));
    for (const [id, u] of Object.entries(data.upgrades)) {
      if (!u.who.includes(use)) continue;
      const on = u.service ? served[u.service].has(p.id) : u.near.some(n => nUses.has(n));
      if (!on) continue;
      mp *= u.pop ?? 1; mj *= u.jobs ?? 1; b += u.beauty ?? 0; ups.push({ id, name: u.name, text: u.text });
    }
    const m = mergeOf.get(p.id), md = m ? data.merges[m.kind] : null;
    if (md) { mp *= md.pop ?? 1; mj *= md.jobs ?? 1; }
    const v = { pop: Math.round((k.pop || 0) * mp), jobs: Math.round((k.jobs || 0) * mj), beauty: b, upgrades: ups, merge: m ? { id: m.id, kind: m.kind, name: md.name } : null, mult: { pop: mp, jobs: mj } };
    per.set(p.id, v); pop += v.pop; jobs += v.jobs; beauty += v.beauty;
  }
  for (const m of merges) beauty += data.merges[m.kind]?.beauty ?? 0;
  return { pop, jobs, beauty: Math.max(0, beauty), merges: merges.length, per };
}
