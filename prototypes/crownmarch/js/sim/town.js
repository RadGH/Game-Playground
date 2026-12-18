// Crownmarch — what empires build on the 4 m grid (R2): footprints, the placement rules and their reasons in words,
// the road rule, wall lines, gates set into walls, the gate rules, construction stages. Pure (node, the sim worker,
// the room server): the sim owns one town for every seat; the page asks the same functions for the ghost, so the
// ghost's reason is exactly the sim's.
//
//   const town = createTown({ grid, M, data, ages })
//   town.check(E, seat, kind, ci, cj)        → { ok, reason, cost, i0, j0, w, d, cells, x, z }   (ci, cj = the cell under the pointer)
//   town.place(E, seat, kind, ci, cj)        → a building (a site: stage 1, nobody working on it yet) | null
//   town.lineCells(kind, a, b)               the cells a drag from cell a to cell b covers (walls: a straight line in 8
//                                            directions; roads: along one axis then the other)
//   town.checkLine(E, seat, kind, cells)     → { rows: [{ i, j, ok, reason }], count, cost, ok, reason }
//   town.checkUpgrade(E, b, to) / town.startUpgrade(E, b, to)
//   town.at(c) / town.buildings / town.road  what stands where; roads (0 none, 1 planned, 2 built)
//   stageOf(b)                               0 lot … 5 done (the House Kit's staged construction)
//   gateCloseRefusal(gate, units, items)     the reference's rule: a gate cannot close with anyone within 10 m
//                                            (or a dropped item within 20 m) → null | a reason
import { KIND, BLOCK } from './grid.js';
import { planTracks, trackCells } from './march.js';
import { fmt } from '../../../../shared/format.js';

/** Cells' kinds nothing may be built on, and why (plain words). */
const NO_BUILD = {
  [KIND.WATER]: 'Water: nothing can be built here.', [KIND.SHALLOW]: 'Water: nothing can be built here.',
  [KIND.RIDGE]: 'Rock: too steep to build on.', [KIND.CLIFF]: 'Rock: too steep to build on.',
  [KIND.KEEP]: "The Black Keep's land: nobody builds here.", [KIND.TOWN]: 'A trader town stands here.',
  [KIND.BRIDGE]: 'A bridge: nothing can be built on it.', [KIND.BURNT]: "The Burnt Fields are the Rebels' land: nobody builds here.",
};
export const GATE = { reachOpen: 6, clearRadius: 10, itemRadius: 20, holdOpen: 1.5 };

/** A building's stage for the House Kit's staged construction: 1 stakes (waiting for a worker), 2 foundation, 3 frame,
 *  4 walls, 5 done. */
export function stageOf(b) {
  if (!b.site) return 5;
  const p = b.need > 0 ? b.progress / b.need : 1;
  return p <= 0 ? 1 : p < 1 / 3 ? 2 : p < 2 / 3 ? 3 : 4;
}

/** The reference's gate rule (Open_and_Close_gates): a gate can always open; it closes only with no living unit within
 *  10 m (150) and no dropped item within 20 m (300 box). units: [{ x, z, dead? }]. → null (it may close) | why not. */
export function gateCloseRefusal(gate, units, items = [], { clearRadius = GATE.clearRadius, itemRadius = GATE.itemRadius } = {}) {
  let n = 0;
  for (const u of units) if (!u.dead && (u.x - gate.x) ** 2 + (u.z - gate.z) ** 2 < clearRadius * clearRadius) n++;
  if (n) return n === 1 ? 'Someone is in the gateway.' : `${fmt(n)} people are in the gateway.`;
  for (const it of items) if (Math.abs(it.x - gate.x) < itemRadius && Math.abs(it.z - gate.z) < itemRadius) return 'Something lies in the gateway.';
  return null;
}

export function createTown({ grid, M, data, ages, research = null }) {
  const { N, nx, nz } = grid;
  const K = data.kinds;
  const owner = new Int32Array(N);              // building id on each cell
  const road = new Uint8Array(N);               // 0 none, 1 planned (a road site), 2 built
  grid.road = road;                             // the sim's pace reads it (roads are 1.5× as quick)
  grid.owner = owner;                           // R3: the raiders' flow fields break only the players' own walls
  // the March's own tracks (the trader towns and the bridges joined to the Crossing) are roads like any other
  if (M.places?.crossing) for (const c of trackCells(M, planTracks(M))) road[c] = 2;
  const buildings = new Map();
  let nextId = 1;
  const forbid = new Uint8Array(N);             // 1 = the Keep's land or a trader town (by area, not just its cells)
  {
    const K0 = M.places.keep, towns = M.places.towns, poly = M.places.burnt?.poly;
    const inPoly = (x, z) => { if (!poly) return false; let c = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const [xa, za] = poly[a], [xb, zb] = poly[b]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c; } return c; };
    for (let c = 0; c < N; c++) {
      const [x, z] = grid.centre(c);
      if (Math.hypot(x - K0.at[0], z - K0.at[1]) < K0.gorge.outer + 40 || inPoly(x, z)) forbid[c] = 1;
      else for (const t of towns) if (Math.hypot(x - t.at[0], z - t.at[1]) < t.r + 14) forbid[c] = 2;
    }
  }

  const footprint = (kind, ci, cj) => {
    const [w, d] = K[kind].size;
    const i0 = ci - Math.floor((w - 1) / 2), j0 = cj - Math.floor((d - 1) / 2);
    const cells = [];
    for (let j = j0; j < j0 + d; j++) for (let i = i0; i < i0 + w; i++) cells.push(grid.idx(i, j));
    const x = grid.minX + (i0 + w / 2) * grid.cell, z = grid.minZ + (j0 + d / 2) * grid.cell;
    return { i0, j0, w, d, cells, x, z };
  };
  /** The cells round a footprint (its 8-neighbourhood ring). */
  const ring = (i0, j0, w, d) => {
    const out = [];
    for (let j = j0 - 1; j <= j0 + d; j++) for (let i = i0 - 1; i <= i0 + w; i++) {
      if (i >= i0 && i < i0 + w && j >= j0 && j < j0 + d) continue;
      const c = grid.idx(i, j); if (c >= 0) out.push(c);
    }
    return out;
  };
  const isHall = b => !!b && !b.site && !!K[b.kind]?.hall;
  const hasHall = seat => { for (const b of buildings.values()) if (b.seat === seat && isHall(b)) return true; return false; };
  const costText = (gold, wood) => [gold ? `${fmt(gold)} gold` : '', wood ? `${fmt(wood)} wood` : ''].filter(Boolean).join(' and ');
  const ageName = n => ages.ages[n - 1]?.name || `age ${n}`;
  /** R9: a tech line's level a kind also needs (the reference's tiers: [line, level]) → null | the reason in words. */
  const techWhy = (E, tech) => { if (!tech) return null; const [line, at] = tech, have = E.research?.lv?.[line] || 0; if (have >= at) return null; const nm = research?.lines?.[line]?.name || line; return `Needs ${nm} research at level ${fmt(at)} (yours: ${fmt(have)}).`; };
  /** R9: a kind's 'from' may list several kinds (the Cannon Tower from a Stone Shooting Tower or a Royal Guard Tower). */
  const fromOk = (k, kind) => (Array.isArray(k.from) ? k.from.includes(kind) : k.from === kind);

  /** Can E's seat build `kind` with its pointer on cell (ci, cj)? The first reason that stops it, in words. */
  function check(E, seat, kind, ci, cj, { planned = null, free = false } = {}) {
    const k = K[kind];
    if (!k) return { ok: false, reason: 'Nothing to build.' };
    const f = footprint(kind, ci, cj);
    const res = { ...f, kind, cost: { gold: k.gold, wood: k.wood }, ok: false, reason: null };
    if (E.age < k.age) { res.reason = `Opens in the ${ageName(k.age)}.`; return res; }
    { const tw = techWhy(E, k.tech); if (tw) { res.reason = tw; return res; } }
    if (k.needs === 'townhall' && !hasHall(seat)) { res.reason = 'Build a town hall first.'; return res; }
    // the ground
    let lo = Infinity, hi = -Infinity;
    for (const c of f.cells) {
      if (c < 0) { res.reason = 'Off the edge of the March.'; return res; }
      if (forbid[c] === 1) { res.reason = "The Black Keep's land: nobody builds here."; return res; }
      if (forbid[c] === 2) { res.reason = 'Too close to a trader town.'; return res; }
      const why = NO_BUILD[grid.kind[c]]; if (why) { res.reason = why; return res; }
      if (grid.block[c] & BLOCK.TREE) { res.reason = 'A tree stands here: have it chopped first.'; return res; }
      if (grid.block[c] & BLOCK.TERRAIN) { res.reason = 'Rock: too steep to build on.'; return res; }
      if (road[c] && kind === 'road') { res.reason = 'There is a road here already.'; return res; }
      if (road[c] && kind !== 'road' && kind !== 'gate') { res.reason = 'A road runs here: build beside it.'; return res; }
      const o = owner[c] ? buildings.get(owner[c]) : null;
      if (o && !(kind === 'gate' && K[o.kind]?.wall && o.seat === seat)) { res.reason = `${o.seat === seat ? 'Your' : 'A'} ${K[o.kind].name} stands here.`; return res; }
      if (planned?.has(c)) { res.reason = 'Already planned.'; return res; }
      const [i, j] = grid.ij(c);
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const h = M.heights[(j + b) * (nx + 1) + i + a]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    }
    const steep = k.walk || k.wall || k.gate ? 6 : 2.5;
    if (hi - lo > steep) { res.reason = `Too steep here: the ground rises ${fmt(hi - lo, { decimals: 1 })} m across it.`; return res; }
    // the road rule (the reference's New_Building): a road touches a road or a town hall; huts and foundations need a
    // road beside them. A road still being built counts (a dragged road joins itself up).
    if (k.road) {
      const around = ring(f.i0, f.j0, f.w, f.d);
      const touch = around.some(c => road[c] || planned?.roads?.has(c) || (k.road === 'touch' && isHall(buildings.get(owner[c]))));
      if (!touch) { res.reason = k.road === 'touch' ? 'Roads must touch another road or a town hall.' : kind === 'hut' ? 'Houses need a road beside them.' : `${k.plural} need a road beside them.`; return res; }
    }
    if (!free && (E.gold < k.gold || E.wood < k.wood)) {
      res.reason = `Needs ${costText(k.gold, k.wood)} (you have ${costText(Math.floor(E.gold), Math.floor(E.wood)) || 'none'}).`;
      return res;
    }
    res.ok = true;
    return res;
  }

  /** Lay a site (the price is paid now, as the reference's construction start). */
  function place(E, seat, kind, ci, cj, opts = {}) {
    const r = check(E, seat, kind, ci, cj, opts);
    if (!r.ok) return null;
    const k = K[kind];
    if (!opts.free) { E.gold -= k.gold; E.wood -= k.wood; }
    // a gate set into your wall takes the wall's place
    if (kind === 'gate') { const o = buildings.get(owner[r.cells[0]]); if (o && K[o.kind]?.wall) remove(o, { silent: true }); }
    const b = {
      id: nextId++, seat, kind, i0: r.i0, j0: r.j0, w: r.w, d: r.d, x: r.x, z: r.z, cells: r.cells,
      site: true, progress: 0, need: k.build, life: Math.max(1, k.life * 0.1), maxLife: k.life, armour: k.armour,
      crew: 0, upgrading: null, placedAt: opts.time ?? 0,
    };
    if (k.house) b.house = { tier: 0, people: 0, rebuild: null };
    if (k.gate) b.gate = { open: false, locked: false, friendAt: -1e9, axis: gateAxis(r.cells[0], seat), refusal: null };
    // a gate across a road keeps the road under it (every road / wall crossing gets a gate: lessons rule 24)
    if (k.gate && road[r.cells[0]]) b.roadId = owner[r.cells[0]];
    buildings.set(b.id, b);
    for (const c of b.cells) owner[c] = b.id;
    if (kind === 'road') road[b.cells[0]] = 1;
    else for (const c of b.cells) grid.setBlock(c, BLOCK.BUILD, true);
    return b;
  }
  /** A gate's way through: along the road it sits on, else across the wall it sits in (walls east / west → the way runs north–south). */
  function gateAxis(c, seat) {
    const [i, j] = grid.ij(c);
    const roadAt = (di, dj) => { const k = grid.idx(i + di, j + dj); return k >= 0 && road[k] > 0; };
    if (road[c] && (roadAt(0, 1) || roadAt(0, -1)) && !(roadAt(1, 0) || roadAt(-1, 0))) return 'z';
    if (road[c] && (roadAt(1, 0) || roadAt(-1, 0)) && !(roadAt(0, 1) || roadAt(0, -1))) return 'x';
    const wallAt = (di, dj) => { const o = buildings.get(owner[grid.idx(i + di, j + dj)]); return !!o && o.seat === seat && (!!K[o.kind]?.wall || !!K[o.kind]?.tower); };
    if (wallAt(1, 0) || wallAt(-1, 0)) return 'z';
    if (wallAt(0, 1) || wallAt(0, -1)) return 'x';
    return 'z';
  }
  /** A site is finished: walls block, a gate becomes a gate (shut), a road is a road. */
  function finish(b) {
    b.site = false; b.progress = b.need; b.life = b.maxLife;
    const k = K[b.kind];
    if (b.kind === 'road') road[b.cells[0]] = 2;
    if (k.gate) { for (const c of b.cells) { grid.setBlock(c, BLOCK.BUILD, false); grid.addGate(c, false); } b.gate.axis = gateAxis(b.cells[0], b.seat); }
    if (k.house) b.house.people = Math.min(b.house.people || 0, 1e9);
  }
  /** Take a building away (destroyed, pulled down, replaced). */
  function remove(b, { silent = false } = {}) {
    if (!buildings.has(b.id)) return;
    buildings.delete(b.id);
    for (const c of b.cells) {
      if (owner[c] === b.id) owner[c] = b.roadId && buildings.has(b.roadId) ? b.roadId : 0;
      if (b.kind === 'road') road[c] = 0;
      else if (K[b.kind].gate) { grid.removeGate(c); grid.setBlock(c, BLOCK.BUILD, false); }
      else grid.setBlock(c, BLOCK.BUILD, false);
    }
    b.removed = true; b.silent = silent;
  }

  /** The cells a drag covers. Walls: a straight line in any of 8 directions (a diagonal wall is sealed: nobody slips
   *  between two cells that meet at a corner). Roads: along the longer axis, then the other (joined edge to edge). */
  function lineCells(kind, a, b) {
    const [ai, aj] = a, [bi, bj] = b, out = [];
    if (K[kind].drag === 'path') {
      const di = Math.sign(bi - ai), dj = Math.sign(bj - aj), first = Math.abs(bi - ai) >= Math.abs(bj - aj) ? 'i' : 'j';
      let i = ai, j = aj; out.push([i, j]);
      const go = ax => { if (ax === 'i') while (i !== bi) { i += di; out.push([i, j]); } else while (j !== bj) { j += dj; out.push([i, j]); } };
      go(first); go(first === 'i' ? 'j' : 'i');
      return out;
    }
    let di = bi - ai, dj = bj - aj;
    // snap to the nearest of the 8 directions
    const ang = Math.round(Math.atan2(dj, di) / (Math.PI / 4)), len = Math.max(Math.abs(di), Math.abs(dj));
    const si = Math.round(Math.cos(ang * Math.PI / 4)), sj = Math.round(Math.sin(ang * Math.PI / 4));
    for (let k = 0; k <= len; k++) out.push([ai + si * k, aj + sj * k]);
    return out;
  }
  /** Check every cell of a drag: what can be laid, the total price, why the rest cannot. */
  function checkLine(E, seat, kind, cells) {
    const k = K[kind], planned = new Set(), roads = new Set();
    planned.roads = roads;
    const rows = [];
    let count = 0, gold = 0, wood = 0;
    const pseudo = { ...E };
    for (const [i, j] of cells) {
      const c = grid.idx(i, j);
      const r = check(pseudo, seat, kind, i, j, { planned, free: true });
      let ok = r.ok, reason = r.reason;
      if (ok && (E.gold < gold + k.gold || E.wood < wood + k.wood)) { ok = false; reason = `Needs ${costText(gold + k.gold, wood + k.wood)} for this much (you have ${costText(Math.floor(E.gold), Math.floor(E.wood)) || 'none'}).`; }
      rows.push({ i, j, c, ok, reason });
      if (ok) { count++; gold += k.gold; wood += k.wood; planned.add(c); if (kind === 'road') roads.add(c); }
    }
    const firstBad = rows.find(r => !r.ok);
    return { rows, count, cost: { gold, wood }, ok: count > 0, reason: count ? (firstBad ? `${fmt(rows.length - count)} of ${fmt(rows.length)} cannot be built: ${firstBad.reason}` : null) : (firstBad?.reason || 'Nothing to build.') };
  }
  function placeLine(E, seat, kind, cells, opts = {}) {
    const L = checkLine(E, seat, kind, cells), out = [];
    for (const r of L.rows) if (r.ok) { const b = place(E, seat, kind, r.i, r.j, { ...opts }); if (b) out.push(b); }
    return out;
  }

  /** Upgrades (a foundation into a market, a campfire into a fire pit, the town hall into stone) and their reasons. */
  function checkUpgrade(E, b, to) {
    const k = K[to];
    if (!k || !fromOk(k, b.kind)) return 'It cannot become that.';
    if (b.site) return 'Finish building it first.';
    if (b.upgrading) return `It is already becoming a ${K[b.upgrading.to].name}.`;
    if (E.age < k.age) return `Opens in the ${ageName(k.age)}.`;
    const tw = techWhy(E, k.tech); if (tw) return tw;
    // R5: one science lab an empire (the reference's limit of one)
    if (k.one) for (const o of buildings.values()) if (o !== b && o.seat === b.seat && (o.kind === to || o.upgrading?.to === to)) return `Only one ${k.name} an empire: pull the other down to build it here.`;
    if (E.gold < k.gold || E.wood < k.wood) return `Needs ${costText(k.gold, k.wood)} (you have ${costText(Math.floor(E.gold), Math.floor(E.wood)) || 'none'}).`;
    return null;
  }
  function startUpgrade(E, b, to, time = 0) {
    if (checkUpgrade(E, b, to)) return false;
    const k = K[to];
    E.gold -= k.gold; E.wood -= k.wood;
    b.upgrading = { to, progress: 0, need: k.build, at: time };
    return true;
  }
  function finishUpgrade(b) {
    const k = K[b.upgrading.to], share = b.life / b.maxLife;
    b.kind = b.upgrading.to; b.maxLife = k.life; b.life = Math.max(1, k.life * share); b.armour = k.armour; b.upgrading = null;
  }

  /** The page's mirror: take a building as the sim reports it (new or changed) and lay its cells the same way. */
  function adopt(rec) {
    let b = buildings.get(rec.id);
    if (b && b.kind !== rec.kind && rec.kind === 'gate') { remove(b, { silent: true }); b = null; }
    if (!b) {
      b = { ...rec, cells: [] };
      for (let j = rec.j0; j < rec.j0 + rec.d; j++) for (let i = rec.i0; i < rec.i0 + rec.w; i++) b.cells.push(grid.idx(i, j));
      // a gate into a wall: the wall's record goes
      for (const c of b.cells) { const o = owner[c] ? buildings.get(owner[c]) : null; if (o && o.id !== b.id && K[o.kind]?.wall) remove(o, { silent: true }); else if (o && o.kind === 'road') b.roadId = o.id; }
      buildings.set(b.id, b);
      nextId = Math.max(nextId, b.id + 1);
      for (const c of b.cells) owner[c] = b.id;
      if (b.kind === 'road') road[b.cells[0]] = 1;
      else for (const c of b.cells) grid.setBlock(c, BLOCK.BUILD, true);
      b.site = true;
    }
    const wasSite = b.site;
    Object.assign(b, { ...rec, cells: b.cells });
    if (wasSite && !rec.site) { b.site = true; finish(b); Object.assign(b, { ...rec, cells: b.cells }); }
    return b;
  }

  return {
    buildings, owner, road, forbid, K, adopt,
    nextId: () => nextId, setNextId(n) { nextId = n; },          // (R4: saving)
    techWhy, fromOk, footprint, ring, check, place, finish, remove, lineCells, checkLine, placeLine, checkUpgrade, startUpgrade, finishUpgrade, hasHall, isHall,
    at: c => (c >= 0 && owner[c] ? buildings.get(owner[c]) : null),
    atXZ: (x, z) => { const c = grid.cellAt(x, z); return c >= 0 && owner[c] ? buildings.get(owner[c]) : null; },
    of: seat => [...buildings.values()].filter(b => b.seat === seat),
  };
}
