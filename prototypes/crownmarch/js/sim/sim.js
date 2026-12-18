// Crownmarch — the world simulation (R1: units that walk the March on orders). Pure: no three.js, no DOM, no clocks, no
// Math.random. The page runs it in a worker (js/sim/worker.js); node tests run it directly; the room server (R4) will run
// this same file. Fixed step (STEP = 0.05 s, 20 Hz).
//
//   const S = createSim({ march, kinds, tuning, seed })
//   S.addSeat({ name, livery }) → seat number     (an open-ended list: no seat cap anywhere — owner D2 "any number")
//   S.spawn(kind, x, z, seat) → unit id           S.spawnGroup(kind, n, x, z, seat) → ids
//   S.order(ids, x, z) → { id, goal, slots } | null    a move order: one flow field to the formation's slots, then
//                                                     each unit walks to its own slot (Crowd Kit keeps them apart)
//   S.stop(ids)                                       stand where they are
//   S.setCell(i, j, 'wall' | 'gate' | null) / S.setGate(i, j, open)   blocking cells you can toggle (R2's walls / gates)
//   S.step()                                          one fixed step; S.drain() → events since the last drain
//   S.snapshot(out?) → Float32Array, SNAP floats a unit (x, z, yaw, act, actT, moving)
//   S.units, S.time, S.stats()
//
// Formation: a box facing the way the group travels (front rank at the click), slots that land on blocked or cut-off
// ground move to the nearest free spots round the goal. Pathing: flow fields (js/sim/flow.js) with straight-line
// shortcuts (a unit walks to the farthest field cell it can reach in a straight line), then straight to its slot.
import { createFlows, UNREACHED } from './flow.js';
import { KIND, BLOCK } from './grid.js';
import { steerMoves, Obstacles } from '../../../../shared/crowd.js';
import { createWorks, REBELS } from './works.js';
export { REBELS } from './works.js';

export const STEP = 0.05;
/** Animation states (the same numbers as Fellhost's army renderer reads: idle walk run attack hit die shoot). */
export const ACT = { idle: 0, walk: 1, run: 2, attack: 3, hit: 4, die: 5, shoot: 6 };
/** Floats a unit in a snapshot: x, z, yaw, act, actT, moving, seat, flags (FLAG bits). */
export const SNAP = 8;
export const FLAG = { dead: 1, gone: 2, carry: 4, working: 8 };
const THINK = 4;            // a unit re-picks its waypoint every 4th step (a quarter of the army each step)

/** Walking speed share by ground kind (wading slows). */
export const PACE = { [KIND.SHALLOW]: 0.62, [KIND.WOOD]: 0.9 };

/**
 * Formation slots for n bodies round a goal cell: a box `cols` wide facing `facing` (radians, 0 = north / -z), front
 * rank at the goal; slots that cannot be stood on, or are cut off from the goal, move to the nearest free spots.
 * → [{ x, z }] (n of them; fewer only if the ground round the goal is full).
 */
export function formationSlots(grid, goalCell, n, facing, { spacing = 1.7, r = 0.42 } = {}) {
  const [gx, gz] = grid.centre(goalCell);
  const fx = Math.sin(facing), fz = -Math.cos(facing), sx = -fz, sz = fx;      // forward, and to the right
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.8))), ranks = Math.ceil(n / cols);
  // the ground joined to the goal within reach of the formation
  const reachM = Math.max(cols, ranks) * spacing + 24;
  const rc = Math.ceil(reachM / grid.cell);
  const [gi, gj] = grid.ij(goalCell);
  const region = new Map();      // cell → BFS order
  const order = [goalCell];
  region.set(goalCell, 0);
  for (let h = 0; h < order.length; h++) {
    const c = order[h], [i, j] = grid.ij(c);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj;
      if (Math.abs(ii - gi) > rc || Math.abs(jj - gj) > rc) continue;
      const k = grid.idx(ii, jj); if (k < 0 || region.has(k) || !grid.walkable(k)) continue;
      region.set(k, order.length); order.push(k);
    }
  }
  const slots = [], need = [];
  const minD = spacing * 0.92;
  const clash = (x, z) => slots.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < minD * minD);
  const ok = (x, z) => { const c = grid.cellAt(x, z); return c >= 0 && region.has(c) && !grid.blockedAt(x, z, r); };
  for (let k = 0; k < n; k++) {
    const row = Math.floor(k / cols), col = k % cols, inRow = Math.min(cols, n - row * cols);
    const lat = (col - (inRow - 1) / 2) * spacing, back = row * spacing;
    const x = gx + sx * lat - fx * back, z = gz + sz * lat - fz * back;
    if (ok(x, z) && !clash(x, z)) slots.push({ x, z, row, lat }); else need.push({ row, lat });
  }
  // the rest: free spots in the cells nearest the goal (four to a cell)
  const sub = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]];
  for (let h = 0; h < order.length && need.length; h++) {
    const [cx, cz] = grid.centre(order[h]);
    for (const [a, b] of sub) {
      if (!need.length) break;
      const x = cx + a * grid.cell * 0.25, z = cz + b * grid.cell * 0.25;
      if (ok(x, z) && !clash(x, z)) { const w = need.shift(); slots.push({ x, z, row: w.row, lat: w.lat }); }
    }
  }
  return slots;
}

export function createSim({ march, kinds, tuning = {}, seed = 1, data = null, ages = null }) {
  const grid = march.grid;
  const flows = createFlows(grid);
  const T = tuning;
  const tn = (k, d) => (typeof T[k] === 'number' ? T[k] : d);
  const units = [], byId = new Map(), seats = [], orders = new Map(), events = [];
  let nextId = 1, nextOrder = 1, steps = 0, time = 0, simMs = 0;
  let rs = (seed >>> 0) || 1;
  const rand = () => { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  function addSeat({ name = 'Player', livery = 'redmarch', team = '#c22c33', empire = false } = {}) {
    seats.push({ name, livery, team });
    const seat = seats.length - 1;
    if (empire && works) works.addEmpire(seat);
    return seat;
  }

  function spawn(kind, x, z, seat = 0) {
    const K = kinds[kind]; if (!K) throw new Error('crownmarch sim: no unit kind ' + kind);
    let c = grid.cellAt(x, z);
    if (!grid.walkable(c)) { c = grid.nearestWalkable(c, 20); if (c < 0) return -1; [x, z] = grid.centre(c); }
    const u = { id: nextId++, kind, seat, x, z, px: x, pz: z, vx: 0, vz: 0, r: K.r || tn('unitRadius', 0.42), mass: K.r ? 3 : 1, yaw: rand() * Math.PI * 2, act: ACT.idle, actT: time - rand() * 3,
      look: Math.floor(rand() * 65536), state: 'idle', order: 0, slot: null, wp: null, facing: 0, best: Infinity, bestT: 0, detourT: 0, settled: false };
    units.push(u); byId.set(u.id, u);
    return u.id;
  }
  function spawnGroup(kind, n, x, z, seat = 0) {
    const goal = grid.nearestWalkable(grid.cellAt(x, z), 30); if (goal < 0) return [];
    const slots = formationSlots(grid, goal, n, rand() * Math.PI * 2, { spacing: tn('formationSpacing', 1.7), r: tn('unitRadius', 0.42) });
    return slots.map(s => spawn(kind, s.x, s.z, seat));
  }

  function setAct(u, a) { if (u.act !== a) { u.act = a; u.actT = time; } }

  function order(ids, x, z) {
    const list = ids.map(id => byId.get(id)).filter(u => u && !u.dead);
    if (!list.length) return null;
    // the wagon keeps out of the Black Keep's land and the trader towns (the reference's "not allowed there")
    if (works && list.some(u => u.kind === 'wagon')) { const c0 = grid.cellAt(x, z); if (c0 >= 0 && works.town.forbid[c0]) { events.push({ t: 'cannot', x, z, ids, why: 'wagon' }); return null; } }
    for (const u of list) { u.job = null; u.working = false; u.path = null; }
    let goal = grid.cellAt(x, z);
    if (!grid.walkable(goal)) goal = grid.nearestWalkable(goal, 40);
    if (goal < 0) { events.push({ t: 'cannot', x, z, ids }); return null; }
    let cx = 0, cz = 0; for (const u of list) { cx += u.x; cz += u.z; } cx /= list.length; cz /= list.length;
    const [gx, gz] = grid.centre(goal);
    const dx = gx - cx, dz = gz - cz;
    const facing = Math.hypot(dx, dz) > 2 ? Math.atan2(dx, -dz) : (list[0].facing || 0);
    const slots = formationSlots(grid, goal, list.length, facing, { spacing: tn('formationSpacing', 1.7), r: tn('unitRadius', 0.42) });
    const id = nextOrder++;
    const cells = [...new Set(slots.map(s => grid.cellAt(s.x, s.z)))];
    const field = flows.field(cells, 'order' + id);
    const cols = Math.max(1, Math.ceil(Math.sqrt(list.length * 1.8)));
    for (const u of list) { u.order = id; u.state = 'move'; u.returning = false; u.phase = 0; u.mass = 1; u.wp = null; u.facing = facing; u.best = Infinity; u.bestT = time; u.stuckFrom = -1; u.detourT = 0; u.settled = false; }
    const o = { id, field, members: list, goal, facing, cols, slots, at: time, regroups: 0, nextRegroup: 0 };
    assignSlots(o, list, slots, (a, b) => (b.x * Math.sin(facing) - b.z * Math.cos(facing)) - (a.x * Math.sin(facing) - a.z * Math.cos(facing)));
    // an order replaces the old one: release fields nobody follows any more
    for (const [oid, o] of orders) if (!list.some(u => u.order === oid) && o.members.every(m => m.order !== oid)) orders.delete(oid);
    orders.set(id, o);
    const out = { id, goal: [gx, gz], facing, slots: slots.map(s => [s.x, s.z]), ids: list.map(u => u.id), fieldMs: Math.round(field.ms * 10) / 10 };
    events.push({ t: 'order', ...out });
    return out;
  }
  /** Who takes which slot: the units first in `first` order take the front ranks, and within a rank left goes left
   *  (paths don't cross). Slots are the formation's (row, lat). */
  function assignSlots(o, list, slots, first) {
    const fx = Math.sin(o.facing), fz = -Math.cos(o.facing), sx = -fz, sz = fx;
    const us = [...list].sort(first);
    const ss = [...slots].sort((a, b) => a.row - b.row || a.lat - b.lat);
    for (let r0 = 0; r0 < us.length; r0 += o.cols) {
      const ur = us.slice(r0, r0 + o.cols).sort((a, b) => (a.x * sx + a.z * sz) - (b.x * sx + b.z * sz));
      const sr = ss.slice(r0, r0 + o.cols).sort((a, b) => a.lat - b.lat);
      ur.forEach((u, k) => {
        const sl = sr[k] || ss[0];
        if (u.slot && u.slot.x === sl.x && u.slot.z === sl.z) return;
        u.slot = { x: sl.x, z: sl.z, row: sl.row, lat: sl.lat }; u.wp = null; u.best = Infinity; u.bestT = time; u.stuckFrom = -1;
      });
    }
  }
  /** Once, as the column comes in: the units nearest the goal (by the walked distance) take the front ranks, so the
   *  column fills the formation from the front instead of pushing through the ones already standing. (Re-slotting again
   *  and again on the way in made the standing ones shuffle for minutes.) */
  function regroup(o) {
    if (o.faced) return;
    const moving = o.members.filter(u => u.order === o.id && u.state === 'move' && !u.returning);
    if (moving.length < 2) return;
    const fd = u => { const c = grid.cellAt(u.x, u.z); const d = c >= 0 ? o.field.dist[c] : UNREACHED; return d === UNREACHED ? 1e9 : d; };
    const lead = Math.min(...moving.map(fd)) * grid.cell / 10;
    const depth = Math.ceil(o.members.length / o.cols) * tn('formationSpacing', 1.7);
    if (lead > depth + tn('regroupReach', 40)) return;
    // the first time the column comes near: face the formation the way it actually arrives (round a ridge, up a
    // causeway), so its front ranks are the far side and nobody walks through the ones already standing
    if (!o.faced) {
      o.faced = true;
      const near = [...moving].sort((a, b) => fd(a) - fd(b)).slice(0, 12);
      let cx = 0, cz = 0; for (const u of near) { cx += u.x; cz += u.z; } cx /= near.length; cz /= near.length;
      const [gx, gz] = grid.centre(o.goal);
      const face = Math.hypot(gx - cx, gz - cz) > 3 ? Math.atan2(gx - cx, -(gz - cz)) : o.facing;
      const turned = Math.abs(Math.atan2(Math.sin(face - o.facing), Math.cos(face - o.facing)));
      if (turned > 0.4 && o.members.every(u => u.order !== o.id || u.state === 'move')) {
        o.facing = face;
        o.slots = formationSlots(grid, o.goal, o.members.length, face, { spacing: tn('formationSpacing', 1.7), r: tn('unitRadius', 0.42) });
        o.field = flows.field([...new Set(o.slots.map(s => grid.cellAt(s.x, s.z)))], 'order' + o.id + 'f');
        for (const u of o.members) if (u.order === o.id) u.facing = face;
        events.push({ t: 'reface', id: o.id, facing: face, slots: o.slots.map(s => [s.x, s.z]) });
      }
    }
    const held = new Set(o.members.filter(u => u.order === o.id && (u.state !== 'move' || u.returning) && u.slot).map(u => u.slot.row * 10000 + Math.round(u.slot.lat * 10)));
    const free = o.slots.filter(sl => !held.has(sl.row * 10000 + Math.round(sl.lat * 10)));
    // nearest first: the walked distance to the formation, then how far forward a unit already is inside it (at the
    // formation's edge every unit is "there", so the walked distance alone cannot tell the front from the back)
    const [gx, gz] = grid.centre(o.goal), fx = Math.sin(o.facing), fz = -Math.cos(o.facing);
    const D = new Map(moving.map(u => [u, fd(u) * grid.cell / 10 - ((u.x - gx) * fx + (u.z - gz) * fz)]));
    assignSlots(o, moving, free, (a, b) => D.get(a) - D.get(b));
    o.regroups++;
  }
  function stop(ids) {
    for (const id of ids) { const u = byId.get(id); if (!u || u.dead) continue; u.state = 'idle'; u.slot = { x: u.x, z: u.z }; u.order = 0; u.wp = null; u.settled = true; u.job = null; u.working = false; u.path = null; }
  }
  /** One step of a unit on an errand toward (x, z): its pace on this ground (roads 1.5×, wading slower). */
  function moveToward(u, x, z, dt) {
    const c = grid.cellAt(u.x, u.z);
    const pace = (PACE[c >= 0 ? grid.kind[c] : 0] ?? 1) * (u.speedMul || 1) * (kinds[u.kind].speed || 1) * (c >= 0 && grid.road?.[c] === 2 ? tn('roadSpeed', 1.5) : 1);
    const dx = x - u.x, dz = z - u.z, L = Math.hypot(dx, dz) || 1;
    const k = Math.min(tn('footSpeed', 3.33) * pace * dt, L) / L;
    u.x += dx * k; u.z += dz * k;
  }
  function setCell(i, j, what) {
    const c = grid.idx(i, j); if (c < 0) return false;
    if (what === 'gate') { grid.addGate(c, false, 0); grid.setBlock(c, BLOCK.BUILD, false); }      // a hand-worked gate (R1 tool): nobody's, opens only when told
    else if (what === 'wall') { grid.removeGate(c); grid.setBlock(c, BLOCK.BUILD, true); }
    else { grid.removeGate(c); grid.setBlock(c, BLOCK.BUILD, false); }
    events.push({ t: 'cell', c, block: grid.block[c], gate: grid.isGate(c) ? grid.gateOpen(c) : null });
    return true;
  }
  function setGate(i, j, open) {
    const c = grid.idx(i, j); if (c < 0 || !grid.isGate(c)) return false;
    grid.setGate(c, open);
    events.push({ t: 'cell', c, block: grid.block[c], gate: open });
    return true;
  }

  // walls for the Crowd Kit: every run of blocked cells along a row as one box, so a body pressed against a wall slides
  // out along it (a proper push) instead of jumping back to where it stood (which put it inside a neighbour)
  let walls = null, wallsVersion = -1;
  function wallObstacles() {
    const ver = grid.version * 65536 + (grid.gateVersion || 0);
    if (walls && wallsVersion === ver) return walls;
    const boxes = [], { nx, nz, cell, minX, minZ, block } = grid;
    for (let j = 0; j < nz; j++) {
      let i = 0;
      while (i < nx) {
        if (!block[j * nx + i]) { i++; continue; }
        let e = i; while (e + 1 < nx && block[j * nx + e + 1]) e++;
        boxes.push({ minX: minX + i * cell, maxX: minX + (e + 1) * cell, minZ: minZ + j * cell, maxZ: minZ + (j + 1) * cell });
        i = e + 1;
      }
    }
    walls = new Obstacles(boxes, { cell: 4 }); wallsVersion = ver;
    return walls;
  }
  const blocked = (x, z) => grid.blockedAt(x, z, 0);
  const live = [];
  const errand = a => a.state === 'job' && !a.working;
  function step() {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const dt = STEP;
    const speedBase = tn('footSpeed', 3.33), arriveR = tn('arriveRadius', 0.35), ret = tn('returnRadius', 2.4);
    for (const o of orders.values()) if (time >= o.nextRegroup) { o.nextRegroup = time + tn('regroupSecs', 2); regroup(o); }
    for (const u of units) {
      u.px = u.x; u.pz = u.z;
      if (u.dead) continue;
      if (u.state === 'job') { works.stepUnit(u, dt); continue; }
      if (u.state !== 'move') {
        // an arrived unit pushed well off its slot walks back
        if (u.slot && u.settled === false && (u.x - u.slot.x) ** 2 + (u.z - u.slot.z) ** 2 > ret * ret) { u.state = 'move'; u.returning = true; u.mass = 1; u.wp = null; u.bestT = time; u.best = Infinity; }
        continue;
      }
      const o = orders.get(u.order);
      const s = u.slot;
      const dx = s.x - u.x, dz = s.z - u.z, d = Math.hypot(dx, dz);
      if (d < arriveR) { arrive(u); continue; }
      // progress: no ground gained for a while = stuck behind others or on a corner. Measured along the way the field
      // walks (going round a wall the straight-line distance grows for a while — that is not being stuck)
      const hc = grid.cellAt(u.x, u.z), fdist = o && hc >= 0 ? o.field.dist[hc] : UNREACHED;
      // two phases: walking the field to the formation, then inside it to the own slot (each its own measure)
      // (once a unit has reached the formation's ground it stays in the second phase: pushed in and out across the edge
      // must not count as progress)
      const phase = Math.max(u.phase || 0, fdist !== UNREACHED && fdist > 0 ? 0 : 1);
      if (phase !== u.phase) { u.phase = phase; u.best = Infinity; u.bestT = time; }
      const pd = phase === 0 ? fdist * grid.cell / 10 : d;
      if (pd < u.best - 0.4) { u.best = pd; u.bestT = time; u.stuckFrom = -1; }
      const since = time - u.bestT;
      if (since > tn('stuckSecs', 4)) {
        if (!(u.stuckFrom >= 0)) u.stuckFrom = u.bestT;
        // near the slot, coming back to it, or out of ideas near the formation after a detour or three: stand here
        // (far away a unit never gives up: a queue at a bridge clears by itself)
        if (u.returning || d < tn('settleRadius', 8) || (time - u.stuckFrom > tn('giveUpSecs', 15) && d < tn('giveUpRadius', 30)) || time - u.stuckFrom > tn('giveUpSecs', 15) * 4) { u.slot = { x: u.x, z: u.z }; arrive(u); u.settled = true; events.push({ t: 'settled', id: u.id, d: Math.round(d * 10) / 10, why: u.returning ? 'back' : d < tn('settleRadius', 8) ? 'near' : 'gave up' }); continue; }
        u.detourT = time + 2.5; u.bestT = time; u.wp = null;      // (best stays the best ever: jitter after a detour is not progress)
      }
      const field = o ? flows.fresh(o.field) : null;
      if (o && field !== o.field) o.field = field;
      if (!u.wp || (steps + u.id) % THINK === 0 || Math.hypot(u.wp.x - u.x, u.wp.z - u.z) < 0.7) {
        if (d < 30 && time > u.detourT && grid.sight(u.x, u.z, s.x, s.z, u.r)) u.wp = { x: s.x, z: s.z, direct: true };
        else if (field) {
          const w = time < u.detourT ? (() => { const n = flows.next(field, grid.cellAt(u.x, u.z)); if (n < 0) return flows.waypoint(field, u.x, u.z, u.r, 1); const [x, z] = grid.centre(n); return { x, z, cell: n }; })() : flows.waypoint(field, u.x, u.z, u.r);
          const here = grid.cellAt(u.x, u.z);
          if (here >= 0 && field.dist[here] === UNREACHED) {
            // pushed into a pocket the field does not reach (a corner cut, a wall just built): step to the nearest cell it does
            const back = nearestReached(field, here);
            if (back < 0) { u.state = 'idle'; u.wp = null; u.settled = true; setAct(u, ACT.idle); events.push({ t: 'cannot', id: u.id, why: 'pocket', x: u.x, z: u.z, cell: grid.cellAt(u.x, u.z) }); continue; }
            const [bx, bz] = grid.centre(back); u.wp = { x: bx, z: bz };
          } else if (!w || field.dist[here] === 0) {
            // inside the formation's ground but no straight line to my own slot (a trunk between): a short local search
            const nx = localStep(here, grid.cellAt(s.x, s.z));
            if (nx >= 0) { const [lx, lz] = grid.centre(nx); u.wp = { x: lx, z: lz }; }
            else if (w) u.wp = w;
            else { u.slot = { x: u.x, z: u.z }; arrive(u); u.settled = true; events.push({ t: 'settled', id: u.id, d: Math.round(d * 10) / 10, why: 'no way in' }); continue; }
          } else if (!w) { u.state = 'idle'; u.wp = null; u.settled = true; setAct(u, ACT.idle); events.push({ t: 'cannot', id: u.id, why: 'noway', x: u.x, z: u.z, cell: grid.cellAt(u.x, u.z) }); continue; }
          else u.wp = w;
        } else u.wp = { x: s.x, z: s.z, direct: true };
      }
      const c = grid.cellAt(u.x, u.z);
      const pace = (PACE[c >= 0 ? grid.kind[c] : 0] ?? 1) * (u.speedMul || 1) * (kinds[u.kind].speed || 1) * (c >= 0 && grid.road?.[c] === 2 ? tn('roadSpeed', 1.5) : 1);
      let sp = speedBase * pace;
      if (u.wp.direct) sp *= Math.min(1, 0.35 + d / 2.2);       // ease into the slot
      const wx = u.wp.x - u.x, wz = u.wp.z - u.z, wl = Math.hypot(wx, wz) || 1;
      const k = Math.min(sp * dt, wl) / wl;
      u.x += wx * k; u.z += wz * k;
    }
    live.length = 0; for (const u of units) if (!u.dead) live.push(u);
    // units on an errand skip the sidestep (in a one-cell lane between buildings two side-stepping workers wedge each
    // other against the walls); they are still pushed apart, never overlap
    steerMoves(live, dt, { obstacles: wallObstacles(), blocked, iterations: 8, gap: 0.16, skip: errand });
    for (const u of live) {
      const mx = u.x - u.px, mz = u.z - u.pz, v = Math.hypot(mx, mz) / dt;
      if (v > 0.25) { const want = Math.atan2(mx, -mz); u.yaw = turn(u.yaw, want, dt * 9); }
      else if (u.state !== 'move' && u.state !== 'job' && u.slot) u.yaw = turn(u.yaw, u.facing, dt * 4);
      setAct(u, u.working && v < 0.6 ? ACT.attack : v > 2.3 ? ACT.run : v > 0.3 ? ACT.walk : ACT.idle);
    }
    steps++; time = steps * STEP;
    if (works) works.step(dt);
    const ms = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
    simMs = simMs * 0.95 + ms * 0.05;
  }
  // an arrived unit gives way easily (a light body) so the ones still coming can reach the slots past it
  /** One step from cell a toward cell b over walkable cells within 16 cells (a small breadth-first search). */
  const LR = 16, LW = LR * 2 + 1, lseen = new Int32Array(LW * LW), lq = new Int32Array(LW * LW);
  let lstamp = 0;
  function localStep(a, b) {
    if (a < 0 || b < 0 || a === b) return -1;
    const [ai, aj] = grid.ij(a), [bi, bj] = grid.ij(b);
    if (Math.abs(ai - bi) > LR || Math.abs(aj - bj) > LR) return -1;
    lstamp++;
    const key = (i, j) => (j - bj + LR) * LW + (i - bi + LR);
    let h = 0, t = 0; lq[t++] = b; lseen[key(bi, bj)] = lstamp;
    while (h < t) {
      const c = lq[h++], [i, j] = grid.ij(c);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj;
        if (Math.abs(ii - bi) > LR || Math.abs(jj - bj) > LR) continue;
        const k = grid.idx(ii, jj); if (k < 0) continue;
        if (k === a) return c;                     // a's neighbour on the way to b
        if (grid.block[k] || lseen[key(ii, jj)] === lstamp) continue;
        lseen[key(ii, jj)] = lstamp; lq[t++] = k;
      }
    }
    return -1;
  }
  function nearestReached(field, c) {
    const [ci, cj] = grid.ij(c);
    for (let rad = 1; rad <= 4; rad++) for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== rad) continue;
      const k = grid.idx(ci + di, cj + dj); if (k >= 0 && !grid.block[k] && field.dist[k] !== UNREACHED) return k;
    }
    return -1;
  }
  function arrive(u) { u.state = 'idle'; u.wp = null; u.mass = tn('restMass', 0.25); setAct(u, ACT.idle); }
  const turn = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * Math.min(1, k); };

  function snapshot(out = null) {
    const n = units.length, need = n * SNAP;
    if (!out || out.length < need) out = new Float32Array(need);
    for (let i = 0; i < n; i++) {
      const u = units[i], o = i * SNAP;
      out[o] = u.x; out[o + 1] = u.z; out[o + 2] = u.yaw; out[o + 3] = u.act; out[o + 4] = u.actT; out[o + 5] = u.state === 'move' || (u.state === 'job' && !u.working) ? 1 : 0;
      out[o + 6] = u.seat; out[o + 7] = (u.dead ? FLAG.dead : 0) | (u.gone ? FLAG.gone : 0) | (u.job?.load > 0 ? FLAG.carry : 0) | (u.working ? FLAG.working : 0);
    }
    return out;
  }
  const drain = () => events.splice(0);

  // R2: the empires (only when the building data is given: R1's tests run the bare walking sim)
  const works = data ? createWorks({
    grid, M: march, units, events, rand, ACT, T, tn, byId,
    time: () => time, spawn, spawnGroup, order, setAct, moveToward,
  }, { data, ages }) : null;

  return {
    grid, flows, units, seats, orders, works, march, tuning: T,
    get time() { return time; }, get steps() { return steps; },
    addSeat, spawn, spawnGroup, order, stop, setCell, setGate, step, snapshot, drain,
    unit: id => byId.get(id),
    setTuning(next) { Object.assign(T, next); for (const u of units) u.r = tn('unitRadius', 0.42); },
    stats: () => ({ units: units.length, moving: units.filter(u => u.state === 'move').length, orders: orders.size, fields: flows.size, simMs: Math.round(simMs * 100) / 100, time }),
  };
}
