// Farhaul — bases and placed things (docs/haulroad.md §7.1, §7.2; H3). PURE (changes the state it is given).
//
// Base pieces are the Build Kit's (buildkit/js/base.js: the 4 m grid, snap, the ground rules, the support rule): the sim
// keeps each base as rows and runs the kit's own checks on every placement, so the same rules hold in the browser worker
// (solo) and on the co-op server (H19). Placed things (workbench, crate, bed, the yard machines: data/recipes.json
// fixtures) stand freely: on the ground or on a base's floor, clear of each other and of walls.
//
// The ground: the sim is given a ground source ({ heightAt, waterAt }: createSim(data, { ground }) — the co-op server's
// realm, the tests' realms) or, in the browser worker, a small height patch the page sends with each build command
// (`patch`: Realm Kit heights round the spot, 1 m apart). The realm is the same everywhere (seed + brief), so both agree.
//
//   state.bases    { [id]: { id, owner, at: [x, y, z], yaw, rows: [[i, j, k, face, pieceCode, tierCode, placedAt]…] } }
//   state.fixtures { [id]: { id, kind, owner, at, yaw, placedAt, machine? } }   crates also own state.containers[id]
//
//   kitBase(state, data, baseId)                  the Build Kit base for a saved one (cached while its rows are the same)
//   build(state, data, p, cmd, now, ground)       { base?, at?, yaw?, row: [i, j, k, face, piece, tier] } → { events } | { refused }
//   unbuild(state, data, p, cmd, now, ground)     { base, row } → refund into the bag
//   place(state, data, p, cmd, now, ground)       { kind, at, yaw } → a fixture
//   unplace(state, data, p, cmd, now)             { fixture } → refund (a crate must be empty)
//   surfaceUnder(state, data, x, z, y, ground)    the floor or ground a thing at (x, z) near height y stands on
//   patchGround(patch)                            a ground source from a page's height patch
//   refundOf(data, cost, placedAt, now)           100 % within build.refundWindow, build.refundLate after (rounded down)
import { createBase, PIECE_CODES, TIER_CODES } from '../../../../buildkit/js/base.js';
import { tune, tuneMs } from './tuning.js';
import { count, remove as takeFrom, newSlots } from './bag.js';
import { flatDist, validAt, giveOrDrop } from './drops.js';
import { nextId } from './world.js';
import { tierOpen } from './towns.js';
import { gate } from './levels.js';

const kits = new Map();      // base id → { sig, base }  (rebuilt when the rows change; never saved)

export const fixtureOf = (data, kind) => (typeof kind === 'string' && Object.hasOwn(data.recipes.fixtures, kind) ? data.recipes.fixtures[kind] : null);

/** A ground source from a page's height patch { x0, z0, step, nx, nz, h: [...], w: [...] } (row-major, z rows). */
export function patchGround(patch) {
  if (!patch || typeof patch !== 'object') return null;
  const { x0, z0, step, nx, nz, h, w } = patch;
  if (![x0, z0, step].every(Number.isFinite) || !(step > 0) || !(nx >= 2 && nz >= 2) || !Array.isArray(h) || h.length !== nx * nz || !h.every(Number.isFinite)) return null;
  const at = (a, b) => h[Math.max(0, Math.min(nz - 1, b)) * nx + Math.max(0, Math.min(nx - 1, a))];
  const heightAt = (x, z) => {
    const fx = Math.max(0, Math.min(nx - 1.000001, (x - x0) / step)), fz = Math.max(0, Math.min(nz - 1.000001, (z - z0) / step));
    const a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b;
    return (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v;
  };
  const waterAt = (x, z) => {
    if (!Array.isArray(w) || w.length !== h.length) return null;
    const a = Math.round((x - x0) / step), b = Math.round((z - z0) / step);
    const v = w[Math.max(0, Math.min(nz - 1, b)) * nx + Math.max(0, Math.min(nx - 1, a))];
    return Number.isFinite(v) ? v : null;
  };
  return { heightAt, waterAt };
}

/** The Build Kit base for a saved base (rows → pieces; each piece keeps when it was placed, for refunds). */
export function kitBase(state, data, id) {
  const b = state.bases[id]; if (!b) return null;
  const sig = JSON.stringify([b.at, b.yaw, b.rows]);
  let k = kits.get(id);
  if (!k || k.sig !== sig) {
    const base = createBase({ at: b.at, yaw: b.yaw, pieces: data.pieces, ground: null, now: () => 0 });
    base.load(b.rows.map(r => r.slice(0, 6)));
    k = { sig, base };
    kits.set(id, k);
  }
  return k.base;
}

/** A Build Kit base bound to a ground source (the kit reads its ground when it is made: a fresh one per check). */
function boundBase(state, data, id, ground, now) {
  const b = state.bases[id];
  const base = createBase({ at: b.at, yaw: b.yaw, pieces: data.pieces, ground, now: () => now });
  base.load(b.rows.map(r => r.slice(0, 6)));
  return base;
}

const pieceOf = (data, name) => (typeof name === 'string' && Object.hasOwn(data.pieces.pieces, name) ? data.pieces.pieces[name] : null);
const sameRow = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3] && a[4] === b[4];

export function refundOf(data, cost, placedAt, now) {
  const share = now - placedAt <= tuneMs(data, 'build.refundWindow') ? 1 : tune(data, 'build.refundLate');
  const out = {};
  for (const [g, n] of Object.entries(cost)) { const k = Math.floor(n * share + 1e-9); if (k > 0) out[g] = k; }
  return out;
}
function canPay(p, cost) {
  for (const [g, n] of Object.entries(cost)) if (count(p.bag, g) < n) return { item: g, need: n, have: count(p.bag, g) };
  return null;
}
function pay(p, cost) { for (const [g, n] of Object.entries(cost)) takeFrom(p.bag, g, n); }
function giveBack(state, data, p, goods) {
  const events = [];
  for (const [g, n] of Object.entries(goods)) {
    const { drops } = giveOrDrop(state, data, p, g, n);
    for (const d of drops) events.push({ type: 'dropped', drop: { ...d } });
    if (drops.length) events.push({ type: 'bagFull', player: p.id, item: g, left: drops.reduce((s, d) => s + d.n, 0) });
  }
  return events;
}

/** The base pieces' reasons are the Build Kit's own sentences (already player words); the sim passes them on. */
const kitRefusal = text => ({ refused: 'buildRule', text });

export function build(state, data, p, cmd, now, ground) {
  const row0 = cmd.row;
  if (!Array.isArray(row0) || row0.length < 6 || !row0.slice(0, 4).every(Number.isInteger)) return { refused: 'badPiece' };
  const [, , , , piece, tier] = row0, d = pieceOf(data, piece);
  if (!d || !TIER_CODES.includes(tier)) return { refused: 'badPiece' };
  // H10: stone pieces open at the Landing's tier 3, alloy at tier 4 (recipes.json materials)
  const need = data.recipes.materials?.[tier] ?? 1;
  if (!tierOpen(state, need)) return { refused: 'tierLocked', tier: need };
  // H11: the material's and the piece's blueprints (levels.js)
  const bp = gate(state, data, p, 'material', tier) || gate(state, data, p, 'piece', piece); if (bp) return bp;
  if (!ground) return { refused: 'noGround' };
  let id = typeof cmd.base === 'string' ? cmd.base : null;
  let fresh = false;
  if (id) {
    if (!Object.hasOwn(state.bases, id)) return { refused: 'noBase' };
  } else {
    // a new base: its first piece is a foundation, its grid set by the page's aim (snapped by the kit)
    if (!d.foundation) return kitRefusal('Start with a foundation');
    if (!validAt(cmd.at) || !Number.isFinite(cmd.yaw)) return { refused: 'badPosition' };
    id = nextId(state, 'b');
    state.bases[id] = { id, owner: p.id, at: cmd.at.map(v => Math.round(v * 1000) / 1000), yaw: cmd.yaw, rows: [] };
    fresh = true;
  }
  const undo = () => { if (fresh) delete state.bases[id]; };
  const base = boundBase(state, data, id, ground, now);
  state.bases[id].yaw = base.yaw;
  const row = [row0[0], row0[1], row0[2], row0[3], piece, tier];
  const pl = base.place(row), w = base.toWorld(pl.x, pl.y, pl.z);
  if (flatDist(p.at, w) > tune(data, 'build.reach')) { undo(); return { refused: 'tooFar' }; }
  if (blockedByFixture(state, data, base, row)) { undo(); return kitRefusal('A placed thing stands there: move it first'); }
  const r = base.check(row, { have: g => count(p.bag, g) });
  if (!r.ok) { undo(); return kitRefusal(r.reason); }
  base.add(r.row);
  pay(p, r.cost);
  const n = r.row;
  state.bases[id].rows.push([n[0], n[1], n[2], n[3], PIECE_CODES.indexOf(n[4]), TIER_CODES.indexOf(n[5]), now]);
  const events = [{ type: 'built', player: p.id, base: id, row: n.slice(), cost: r.cost, fresh }];
  // H5: a foundation flattens the ground under it (a Realm Kit pad: no grass or bushes through the floor)
  if (d.foundation) { const pad = layPad(state, data, base, id, n); if (pad) events.push({ type: 'padLaid', base: id, pad: pad.id }); }
  return { events };
}

// ------------------------------------------------------------------ H5: foundations flatten pads
// A foundation lays a Realm Kit pad (realmkit/js/groundedits.js) a little bigger than its 4 m square, at the lowest
// ground under it (never below the foundation's own bottom): the ground inside is flat under the floor, so grass and
// bushes no longer poke through it, and the uphill side is cut back at 1 : 1.5. Kept in state.edits with the roads
// (js/sim/roads.js editList); taken away with the foundation. The cut is at most the foundation's depth (≤ 4.5 m, inside
// Realm Kit's 6 m), checked here all the same.
export const PAD_SIZE = 4.4;
export function padFor(base, data, row) {
  const d = data.pieces.pieces[row[4]], pl = base.place(row), top = base.at[1] + pl.y;
  const g = base.groundUnderCell(row[0], row[1]);
  if (!Number.isFinite(g.min)) return null;
  const y = Math.max(g.min, top - d.depth);
  if (top - y > 6 + 1e-6 || g.max - y > 6 + 1e-6) return null;
  const c = base.toWorld(pl.x, pl.y, pl.z);
  const r2 = v => Math.round(v * 100) / 100;
  return { x: r2(c[0]), z: r2(c[2]), w: PAD_SIZE, d: PAD_SIZE, yaw: Math.round(base.yaw * 1e4) / 1e4, y: r2(y) };
}
function layPad(state, data, base, baseId, row) {
  const pad = padFor(base, data, row); if (!pad) return null;
  const id = nextId(state, 'g');
  state.edits ||= {};
  state.edits[id] = { id, kind: 'pad', base: baseId, cell: [row[0], row[1], row[2]], ...pad };
  return state.edits[id];
}
/** Remove a base's pads (one foundation's cell, or 'all') → their ids. */
function dropPads(state, baseId, cell) {
  if (!cell || !state.edits) return [];
  const out = [];
  for (const e of Object.values(state.edits)) {
    if (e.kind !== 'pad' || e.base !== baseId) continue;
    if (cell === 'all' || (e.cell[0] === cell[0] && e.cell[1] === cell[1] && e.cell[2] === cell[2])) { delete state.edits[e.id]; out.push(e.id); }
  }
  return out;
}

/** Does a placed thing stand inside the square a floor-layer piece would fill (or block a wall's line)? */
function blockedByFixture(state, data, base, row) {
  const d = pieceOf(data, row[4]); if (!d) return false;
  const pl = base.place(row), top = base.at[1] + pl.y;
  for (const f of Object.values(state.fixtures)) {
    const [lx, ly, lz] = base.toLocal(f.at[0], f.at[1], f.at[2]), r = fixtureOf(data, f.kind)?.radius ?? 1;
    if (d.slot === 'cell') {
      // a floor-layer piece over or under it: refused when its slab would cut through the thing
      if (Math.abs(lx - pl.x) < 2 + r * 0.7 && Math.abs(lz - pl.z) < 2 + r * 0.7 && f.at[1] > top - 2.6 && f.at[1] < top - 0.3) return true;
      if (d.foundation && Math.abs(lx - pl.x) < 2 + r * 0.7 && Math.abs(lz - pl.z) < 2 + r * 0.7 && Math.abs(f.at[1] - top) < 2.5 && f.at[1] < top - 0.05) return true;
    } else if (d.slot === 'edge') {
      const along = pl.yaw ? Math.abs(lz - pl.z) : Math.abs(lx - pl.x), across = pl.yaw ? Math.abs(lx - pl.x) : Math.abs(lz - pl.z);
      if (along < 2 + r * 0.5 && across < r * 0.8 && f.at[1] > top - 0.5 && f.at[1] < top + 2.8) return true;
    }
  }
  return false;
}

export function unbuild(state, data, p, cmd, now, ground) {
  const id = cmd.base;
  if (typeof id !== 'string' || !Object.hasOwn(state.bases, id)) return { refused: 'noBase' };
  const row0 = cmd.row;
  if (!Array.isArray(row0) || row0.length < 5 || !row0.slice(0, 4).every(Number.isInteger) || !pieceOf(data, row0[4])) return { refused: 'badPiece' };
  const base = boundBase(state, data, id, ground, now);
  const found = base.find(row0);
  if (!found) return kitRefusal('Nothing to take down here');
  const row = [found.i, found.j, found.k, found.face, found.piece, found.tier];
  const pl = base.place(row), w = base.toWorld(pl.x, pl.y, pl.z);
  if (flatDist(p.at, w) > tune(data, 'build.reach')) return { refused: 'tooFar' };
  // a placed thing standing on this floor or foundation stays up: take it away first
  const d = pieceOf(data, found.piece);
  if (d.slot === 'cell' && d.layer !== 'space') {
    for (const f of Object.values(state.fixtures)) {
      const [lx, , lz] = base.toLocal(f.at[0], f.at[1], f.at[2]);
      if (Math.abs(lx - pl.x) <= 2.05 && Math.abs(lz - pl.z) <= 2.05 && Math.abs(f.at[1] - (base.at[1] + pl.y)) < 0.4) return { refused: 'thingOnIt', fixture: f.id };
    }
  }
  const rc = base.removeCheck(row);
  if (!rc.ok) return kitRefusal(rc.reason);
  base.remove(row);
  const rows = state.bases[id].rows;
  const pc = PIECE_CODES.indexOf(row[4]), k = rows.findIndex(r => sameRow(r, [row[0], row[1], row[2], row[3], pc]));
  const placedAt = k >= 0 ? (rows[k][6] ?? -Infinity) : -Infinity;
  if (k >= 0) rows.splice(k, 1);
  const gone = dropPads(state, id, d.foundation ? [row[0], row[1], row[2]] : null);
  const cost = { ...(data.pieces.pieces[row[4]].cost?.[row[5]] || {}) };
  const refund = refundOf(data, cost, placedAt, now);
  const events = [{ type: 'unbuilt', player: p.id, base: id, row, refund }];
  for (const pid of gone) events.push({ type: 'padGone', base: id, pad: pid });
  if (!rows.length) { delete state.bases[id]; kits.delete(id); for (const pid of dropPads(state, id, 'all')) events.push({ type: 'padGone', base: id, pad: pid }); events.push({ type: 'baseGone', base: id }); }
  events.push(...giveBack(state, data, p, refund));
  return { events };
}

/** The floor (a base's) or the ground a thing at (x, z) near height y stands on → { y, on: 'base' | 'ground', water }. */
export function surfaceUnder(state, data, x, z, y, ground) {
  let best = null;
  for (const id of Object.keys(state.bases)) {
    const b = state.bases[id];
    if (Math.hypot(b.at[0] - x, b.at[2] - z) > 400) continue;
    const s = kitBase(state, data, id).surfaceAt(x, z, y + 0.4, 0.8);
    if (s != null && (best == null || s > best)) best = s;
  }
  const g = ground ? ground.heightAt(x, z) : null;
  const wl = ground?.waterAt?.(x, z);
  if (best != null && (g == null || best >= g - 0.05)) return { y: best, on: 'base', water: false };
  return g == null ? null : { y: g, on: 'ground', water: wl != null && wl > g + 0.05 };
}

/** Walls, posts and other solid pieces in the way of a thing of radius r standing at (x, y, z)? */
function wallInWay(state, data, x, y, z, r) {
  for (const id of Object.keys(state.bases)) {
    const b = state.bases[id];
    if (Math.hypot(b.at[0] - x, b.at[2] - z) > 400) continue;
    const [px, pz] = kitBase(state, data, id).push(x, z, y + 0.05, r * 0.8, 1.4, 0.3);
    if (Math.hypot(px - x, pz - z) > 0.02) return true;
  }
  return false;
}

export function place(state, data, p, cmd, now, ground) {
  const def = fixtureOf(data, cmd.kind);
  if (!def) return { refused: 'badThing' };
  if (!tierOpen(state, def.unlock)) return { refused: 'tierLocked', tier: def.unlock };
  const bp = gate(state, data, p, 'fixture', cmd.kind); if (bp) return bp;      // H11
  if (!validAt(cmd.at) || !Number.isFinite(cmd.yaw ?? 0)) return { refused: 'badPosition' };
  const [x, y, z] = cmd.at;
  if (flatDist(p.at, cmd.at) > tune(data, 'build.reach')) return { refused: 'tooFar' };
  const s = surfaceUnder(state, data, x, z, y, ground);
  if (!s) return { refused: 'noGround' };
  if (s.water) return { refused: 'onWater' };
  if (Math.abs(s.y - y) > 0.45) return { refused: 'notOnGround' };
  if (s.on === 'ground' && ground) {
    // not on a steep slope: the ground under its edge within 0.8 m of the middle
    const r = def.radius;
    for (let a = 0; a < 6; a++) { const gx = x + Math.cos(a * 1.047) * r, gz = z + Math.sin(a * 1.047) * r; if (!def.pad && Math.abs(ground.heightAt(gx, gz) - s.y) > 0.8) return { refused: 'tooSteep' }; }
    // H8: a vehicle pad levels the ground under it (a Realm Kit pad): its corners within padRise of the middle, dry
    if (def.pad) for (const [cx, cz] of padCorners(cmd, def)) { const g = ground.heightAt(cx, cz), w = ground.waterAt?.(cx, cz); if (Math.abs(g - s.y) > def.padRise || (w != null && w > g + 0.05)) return { refused: 'tooSteep' }; }
  } else if (def.pad && s.on === 'base') return { refused: 'notOnGround' };
  for (const f of Object.values(state.fixtures)) {
    const r2 = fixtureOf(data, f.kind)?.radius ?? 1;
    if (flatDist(f.at, cmd.at) < def.radius + r2 - 0.05 && Math.abs(f.at[1] - s.y) < 2) return { refused: 'thingInWay' };
  }
  if (wallInWay(state, data, x, s.y, z, def.radius)) return { refused: 'wallInWay' };
  const short = canPay(p, def.cost);
  if (short) return { refused: 'needGoods', ...short };
  pay(p, def.cost);
  const id = nextId(state, 'f');
  const yaw = Math.round((cmd.yaw ?? 0) * 1e4) / 1e4;
  const f = { id, kind: cmd.kind, owner: p.id, at: [Math.round(x * 100) / 100, Math.round(s.y * 1000) / 1000, Math.round(z * 100) / 100], yaw, placedAt: now };
  if (def.machine) f.machine = { status: 'idle', job: null, out: [], fuel: 0 };
  state.fixtures[id] = f;
  const events = [{ type: 'placed', player: p.id, fixture: id, kind: cmd.kind, cost: { ...def.cost } }];
  if (def.slots) state.containers[id] = { id, kind: cmd.kind, at: [...f.at], slots: newSlots(def.slots) };
  if (def.pad) { f.job = null; const e = fixturePad(state, f, def); events.push({ type: 'padLaid', fixture: id, pad: e.id }); }
  if (cmd.kind === 'bed') { p.bed = { id, at: bedWake(f) }; events.push({ type: 'bedSet', player: p.id, bed: id }); }
  return { events };
}

/** H8: the corners of a placed thing's levelled pad (def.pad = [w, d]) at cmd.at / yaw. */
function padCorners(cmd, def) {
  const [w, d] = def.pad, c = Math.cos(cmd.yaw || 0), s = Math.sin(cmd.yaw || 0), out = [];
  for (const [a, b] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, -d / 2], [0, d / 2]]) out.push([cmd.at[0] + a * c + b * s, cmd.at[2] - a * s + b * c]);
  return out;
}
/** H8: the Realm Kit pad under a vehicle pad (flat at its foot; kept in state.edits like a foundation's). */
function fixturePad(state, f, def) {
  const id = nextId(state, 'g');
  state.edits ||= {};
  state.edits[id] = { id, kind: 'pad', fixture: f.id, x: f.at[0], z: f.at[2], w: def.pad[0], d: def.pad[1], yaw: f.yaw, y: f.at[1] };
  return state.edits[id];
}

/** Where you wake at a bed: beside it (its long side, 1.1 m out), on its floor. */
export function bedWake(f) {
  const ox = 1.1, c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return [Math.round((f.at[0] + ox * c) * 100) / 100, f.at[1], Math.round((f.at[2] - ox * s) * 100) / 100];
}

export function unplace(state, data, p, cmd, now) {
  const f = typeof cmd.fixture === 'string' && Object.hasOwn(state.fixtures, cmd.fixture) ? state.fixtures[cmd.fixture] : null;
  if (!f) return { refused: 'noThing' };
  if (flatDist(p.at, f.at) > tune(data, 'build.reach')) return { refused: 'tooFar' };
  const def = fixtureOf(data, f.kind);
  const box = state.containers[f.id];
  if (box && box.slots.some(Boolean)) return { refused: 'notEmpty' };
  const events = [];
  const back = refundOf(data, def.cost, f.placedAt, now);
  // what a machine was holding (a batch it had taken, output it could not put away) comes back whole
  const held = {};
  if (f.machine) {
    for (const [g, n] of Object.entries(f.machine.job?.took || {})) held[g] = (held[g] || 0) + n;
    for (const s of f.machine.out) held[s.item] = (held[s.item] || 0) + s.n;
  }
  // H8: a vehicle pad gives back the parts of a build under way, and its levelled ground goes with it
  for (const [g, n] of Object.entries(f.job?.took || {})) held[g] = (held[g] || 0) + n;
  for (const e of Object.values(state.edits || {})) if (e.kind === 'pad' && e.fixture === f.id) { delete state.edits[e.id]; events.push({ type: 'padGone', fixture: f.id, pad: e.id }); }
  delete state.fixtures[f.id];
  if (box) delete state.containers[f.id];
  for (const q of Object.values(state.players)) if (q.bed?.id === f.id) { q.bed = null; events.push({ type: 'bedLost', player: q.id, bed: f.id }); }
  events.unshift({ type: 'unplaced', player: p.id, fixture: f.id, kind: f.kind, refund: back });
  const all = { ...back };
  for (const [g, n] of Object.entries(held)) all[g] = (all[g] || 0) + n;
  events.push(...giveBack(state, data, p, all));
  return { events };
}
