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
import { createCombat, SIDE } from './combat.js';
import { createHeroes } from './hero.js';
import { createFoes } from './foes.js';
import { createPowers } from './powers.js';
import { createCoop } from './coop.js';
import { createQuests, placeName } from './quests.js';
import { createHappen } from './happen.js';
import { createWonders } from './wonders.js';
import { createTimeline, dayClock } from './timeline.js';
import { enc, dec, into, SAVE_FORMAT, upgrade } from './save.js';
export { REBELS } from './works.js';
export { SIDE } from './combat.js';

export const STEP = 0.05;
/** Animation states (the same numbers as Fellhost's army renderer reads: idle walk run attack hit die shoot). */
export const ACT = { idle: 0, walk: 1, run: 2, attack: 3, hit: 4, die: 5, shoot: 6 };
/** Floats a unit in a snapshot: x, z, yaw, act, actT, moving, seat, flags (FLAG bits), life share (0–1), badge (R3: a
 *  soldier's rank + 1, a hero's level). */
export const SNAP = 10;
export const FLAG = { dead: 1, gone: 2, carry: 4, working: 8, down: 16, camp: 32, fight: 64, aboard: 128 };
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

export function createSim({ march, kinds: unitKinds, tuning = {}, seed = 1, data = null, ages = null, foes = null, rules = null, research = null, heroes: heroData = null, items: itemData = null, quests: questData = null, keep: keepData = null }) {
  const grid = march.grid;
  // every kind the sim may spawn: the players' units, the foes (R3), the wave captains
  const kinds = { ...(foes || {}), ...(rules ? Object.fromEntries(Object.entries(rules.captains.rows).map(([k, v]) => [k, { ...v, speed: rules.captains.speed, marker: 'disc' }])) : {}), ...unitKinds };
  delete kinds._doc;
  const flows = createFlows(grid, { now: () => time });
  const T = tuning;
  const tn = (k, d) => (typeof T[k] === 'number' ? T[k] : d);
  const units = [], byId = new Map(), seats = [], orders = new Map(), events = [], free = [];
  let nextId = 1, nextOrder = 1, steps = 0, time = 0, simMs = 0;
  let rs = (seed >>> 0) || 1;
  const rand = () => { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /** A new seat (R4: any number — owner D2). empire: it gets the settlers' wagon; hero: its Warrior at the Crossing (or at). */
  function addSeat({ name = 'Player', livery = 'redmarch', team = '#c22c33', empire = false, hero = false, heroAt = null, heroClass = 'warrior', heroType = null } = {}) {
    seats.push({ name, livery, team, empire: !!empire, hero: !!hero, tp: 0, hire: null, share: [] });
    const seat = seats.length - 1;
    if (empire && works) works.addEmpire(seat);
    if (hero && heroes) heroes.spawnHero(seat, heroClass, heroAt, heroType);
    return seat;
  }

  function spawn(kind, x, z, seat = 0, opts = {}) {
    const K = kinds[kind]; if (!K) throw new Error('crownmarch sim: no unit kind ' + kind);
    let c = grid.cellAt(x, z);
    if (!grid.walkable(c)) { c = grid.nearestWalkable(c, 20); if (c < 0) return -1; [x, z] = grid.centre(c); }
    const u = { id: nextId++, kind, seat, x, z, px: x, pz: z, vx: 0, vz: 0, r: K.r || tn('unitRadius', 0.42), mass: K.r ? 3 : 1, yaw: rand() * Math.PI * 2, act: ACT.idle, actT: time - rand() * 3,
      look: Math.floor(rand() * 65536), state: 'idle', order: 0, slot: null, wp: null, facing: 0, best: Infinity, bestT: 0, detourT: 0, settled: false };
    if (K.flying) u.flying = true;
    // R10: a slot a long-dead body left is taken again (the list stays as long as the most ever alive at once, not every
    // unit a six-hour world has made)
    if (free.length) units[free.pop()] = u; else units.push(u);
    byId.set(u.id, u);
    if (combat) combat.arm(u, opts);
    return u.id;
  }
  function spawnGroup(kind, n, x, z, seat = 0) {
    const goal = grid.nearestWalkable(grid.cellAt(x, z), 30); if (goal < 0) return [];
    const slots = formationSlots(grid, goal, n, rand() * Math.PI * 2, { spacing: tn('formationSpacing', 1.7), r: tn('unitRadius', 0.42) });
    return slots.map(s => spawn(kind, s.x, s.z, seat));
  }

  function setAct(u, a) { if (u.act !== a) { u.act = a; u.actT = time; } }

  /** A move order. opts.mode: 'move' (walk, ignore enemies), 'amove' (fight what comes on the way), 'patrol' (attack-move
   *  back and forth); opts.side: 'raiders' (the foes' way: through players' walls, breaking them, when there is no other). */
  function order(ids, x, z, { mode = 'move', side = null, loose = false } = {}) {
    const list = ids.map(id => byId.get(id)).filter(u => u && !u.dead && !u.guided && !u.hd?.reviving && !u.hd?.camp);
    if (!list.length) return null;
    // the wagon keeps out of the Black Keep's land and the trader towns (the reference's "not allowed there")
    if (works && list.some(u => u.kind === 'wagon')) { const c0 = grid.cellAt(x, z); if (c0 >= 0 && works.town.forbid[c0]) { events.push({ t: 'cannot', x, z, ids, why: 'wagon' }); return null; } }
    for (const u of list) { u.job = null; u.working = false; u.path = null; if (!keepBoarding) u.boarding = null; }
    keepBoarding = false;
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
    const fside = side || (list[0].seat < 0 ? 'raiders' : 'players');
    // loose (an army sent at a place: the foes' waves, a bot's army): one field to the goal cell, kept and shared by every
    // order to that cell (a field for the whole map is ~25 ms; waves re-ordered every 12 s must not pay it each time)
    // (R10: an order's own field is searched only as far as its people stand, and a margin: js/sim/flow.js need)
    const need = list.map(u => grid.cellAt(u.x, u.z));
    const field = loose ? flows.field([goal], 'loose' + goal, fside, need) : flows.field(cells, 'order' + id, fside, need);
    const cols = Math.max(1, Math.ceil(Math.sqrt(list.length * 1.8)));
    for (const u of list) {
      u.order = id; u.state = 'move'; u.returning = false; u.phase = 0; u.mass = 1; u.wp = null; u.facing = facing; u.best = Infinity; u.bestT = time; u.stuckFrom = -1; u.detourT = 0; u.settled = false;
      u.mode = mode; u.target = null; u.resume = null; u.home = null;
      if (mode === 'patrol') u.patrol = { a: [u.x, u.z], b: [gx, gz], leg: 1 };
      else u.patrol = null;
    }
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
        if (!sl) return;             // (R10: no slot free — every one held, or the ground round the goal full: it keeps its own; a 45-minute world crashed here)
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
    const of = fieldOf(o), fd = u => { const c = grid.cellAt(u.x, u.z); const d = c >= 0 ? of.dist[c] : UNREACHED; return d === UNREACHED ? 1e9 : d; };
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
      const slots2 = turned > 0.4 && o.members.every(u => u.order !== o.id || u.state === 'move') ? formationSlots(grid, o.goal, o.members.length, face, { spacing: tn('formationSpacing', 1.7), r: tn('unitRadius', 0.42) }) : null;
      if (slots2?.length) {
        o.facing = face;
        o.slots = slots2;
        o.field = flows.field([...new Set(o.slots.map(s => grid.cellAt(s.x, s.z)))], 'order' + o.id + 'f', fieldOf(o).side, o.members.filter(m => !m.dead).map(m => grid.cellAt(m.x, m.z)));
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
  function stop(ids, mode = 'idle') {
    for (const id of ids) { const u = byId.get(id); if (!u || u.dead || u.hd?.reviving) continue; u.state = 'idle'; u.slot = { x: u.x, z: u.z }; u.order = 0; u.wp = null; u.settled = true; u.job = null; u.working = false; u.path = null; u.target = null; u.resume = null; u.mode = mode; u.home = [u.x, u.z]; u.patrol = null; }
  }
  /** Hold: stand here and fight only what comes within reach. */
  const hold = ids => stop(ids, 'hold');
  /** One step of a unit on an errand toward (x, z): its pace on this ground (roads 1.5×, wading slower). */
  function moveToward(u, x, z, dt) {
    if (u.flying) { const dx = x - u.x, dz = z - u.z, L = Math.hypot(dx, dz) || 1, k = Math.min(tn('footSpeed', 3.33) * (u.speedMul || 1) * (kinds[u.kind].speed || 1) * (u.slowUntil > time ? 1 - (u.slowBy || 0) : 1) * dt, L) / L; u.x += dx * k; u.z += dz * k; return; }      // R9: a flyer goes straight
    const c = grid.cellAt(u.x, u.z);
    const pace = (PACE[c >= 0 ? grid.kind[c] : 0] ?? 1) * (u.speedMul || 1) * (kinds[u.kind].speed || 1) * (c >= 0 && grid.road?.[c] === 2 ? tn('roadSpeed', 1.5) : 1) * (u.slowUntil > time ? 1 - (u.slowBy || 0) : 1);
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
    const ver = grid.version * 65536 + (grid.gateVersion || 0) + (grid.openVersion || 0) * 7919;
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
  const errand = a => (a.state === 'job' && !a.working) || a.state === 'fight';      // (R3: a fighter walks straight at its mark: a sidestep round the mark itself made melee units circle it)
  function step() {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const e0 = events.length;
    const dt = STEP;
    const speedBase = tn('footSpeed', 3.33), arriveR = tn('arriveRadius', 0.35), ret = tn('returnRadius', 2.4);
    flows.tick?.();
    for (const o of orders.values()) if (time >= o.nextRegroup) { o.nextRegroup = time + tn('regroupSecs', 2); regroup(o); }
    if (combat) combat.index();
    for (const u of units) {
      u.px = u.x; u.pz = u.z;
      if (u.dead) continue;
      // R5: carried in an airship (moves with it; a ship that falls takes its passengers with it), stunned (a Heavy Impact,
      // a Backstab), walking to board one
      if (u.aboard) { const sh = byId.get(u.aboard); if (!sh || sh.dead) { u.aboard = null; if (combat) combat.die(u, null, 'fell'); else u.dead = true; continue; } u.x = sh.x; u.z = sh.z; continue; }
      if (u.stunUntil > time) continue;
      if (u.boarding) boardStep(u);
      if (u.hd && (u.hd.reviving || u.hd.camp)) continue;
      if (combat) { combat.think(u); if (u.state === 'fight') { combat.stepFight(u, dt); continue; } }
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
      // R5: a flyer goes straight over walls, ridges and water
      if (u.flying) { const sp = speedBase * (u.speedMul || 1) * (kinds[u.kind].speed || 1) * (u.slowUntil > time ? 1 - (u.slowBy || 0) : 1), k = Math.min(sp * dt, d) / d; u.x += dx * k; u.z += dz * k; continue; }
      // progress: no ground gained for a while = stuck behind others or on a corner. Measured along the way the field
      // walks (going round a wall the straight-line distance grows for a while — that is not being stuck)
      const hc = grid.cellAt(u.x, u.z), fdist = o && hc >= 0 ? fieldOf(o).dist[hc] : UNREACHED;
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
      // (an army's shared field — the waves, a bot's army — is refreshed at most every 4 s: every felled tree and new wall
      // changes the grid, and a whole-map field is ~17 ms)
      const field = o ? (fieldOf(o).base?.startsWith('loose') && time - (o.freshAt || 0) < 4 ? o.field : flows.fresh(o.field)) : null;
      if (o && field !== o.field) { o.field = field; o.freshAt = time; }
      if (combat && field && field.side === 'raiders' && (steps + u.id) % THINK === 0 && works) {
        const hc0 = grid.cellAt(u.x, u.z), nx0 = flows.next(field, hc0);
        if (nx0 >= 0 && (grid.block[nx0] & (BLOCK.BUILD | BLOCK.GATE))) { const b = works.town.at(nx0); if (b && combat.engageBuilding(u, b)) continue; }
      }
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
      const pace = (PACE[c >= 0 ? grid.kind[c] : 0] ?? 1) * (u.speedMul || 1) * (kinds[u.kind].speed || 1) * (c >= 0 && grid.road?.[c] === 2 ? tn('roadSpeed', 1.5) : 1) * (u.slowUntil > time ? 1 - (u.slowBy || 0) : 1);
      let sp = speedBase * pace;
      if (u.wp.direct) sp *= Math.min(1, 0.35 + d / 2.2);       // ease into the slot
      const wx = u.wp.x - u.x, wz = u.wp.z - u.z, wl = Math.hypot(wx, wz) || 1;
      const k = Math.min(sp * dt, wl) / wl;
      u.x += wx * k; u.z += wz * k;
    }
    live.length = 0; for (const u of units) if (!u.dead && !u.flying && !u.aboard) live.push(u);
    for (const u of units) if (u.flying && !u.dead) { const mx = u.x - u.px, mz = u.z - u.pz, v = Math.hypot(mx, mz) / dt; if (v > 0.25) u.yaw = turn(u.yaw, Math.atan2(mx, -mz), dt * 3); setAct(u, v > 0.3 ? ACT.walk : ACT.idle); }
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
    if (combat) combat.step(dt);
    if (wonders) wonders.step(dt);
    if (heroes) heroes.step(dt);
    if (powers) powers.step(dt);
    if (foesW) foesW.step(dt);
    if (quests) quests.step(dt);
    if (happen) happen.step(dt);
    if (steps % REAP_EVERY === 0) reap();
    timeline.take(events, e0);
    while (pending.length) { const [id, to] = pending.shift(); const u = byId.get(id); if (u && !u.dead && u.patrol) { const P = u.patrol; order([id], to[0], to[1], { mode: 'patrol' }); u.patrol = P; } }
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
  function arrive(u) {
    u.state = 'idle'; u.wp = null; u.mass = tn('restMass', 0.25); setAct(u, ACT.idle);
    if (u.returning && u.mode === 'idle') u.returning = false;
    // attack-move and patrol end where they were going (a patrol turns round and walks back)
    if (u.patrol) { const P = u.patrol; P.leg ^= 1; const to = P.leg ? P.b : P.a; pending.push([u.id, to]); return; }
    if (u.mode === 'move' || u.mode === 'amove') { u.mode = 'idle'; u.home = [u.x, u.z]; }
  }
  const pending = [];        // patrols turning round (ordered after the step, one order each)
  const turn = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * Math.min(1, k); };

  // ---------------------------------------------------------------- R5: the airship carries people (the reference's zeppelin)
  let keepBoarding = false;
  const room = sh => (kinds[sh.kind].carry || 0) - units.filter(o => o.aboard === sh.id && !o.dead).length;
  /** Chosen people walk to the airship and board it (as many as it has room for). */
  function board(ids, shipId) {
    const sh = byId.get(shipId); if (!sh || sh.dead || !kinds[sh.kind].carry) return { ok: false, reason: 'That is not an airship.' };
    const list = ids.map(id => byId.get(id)).filter(u => u && !u.dead && !u.flying && !u.aboard && u.seat === sh.seat && !u.hd?.reviving && kinds[u.kind].draw !== 'wagon');
    if (!list.length) return { ok: false, reason: 'Nobody there can board it.' };
    if (room(sh) <= 0) return { ok: false, reason: 'The airship is full.' };
    keepBoarding = true;
    order(list.map(u => u.id), sh.x, sh.z, { mode: 'move' });
    for (const u of list) { u.boarding = sh.id; u.boardAt = time; }
    return { ok: true, n: Math.min(list.length, room(sh)) };
  }
  function boardStep(u) {
    const sh = byId.get(u.boarding);
    if (!sh || sh.dead || room(sh) <= 0 || time - (u.boardAt || 0) > 90) { u.boarding = null; return; }
    if ((sh.x - u.x) ** 2 + (sh.z - u.z) ** 2 < 5 * 5) { u.aboard = sh.id; u.boarding = null; u.state = 'idle'; u.order = 0; u.target = null; u.job = null; events.push({ t: 'boarded', id: u.id, ship: sh.id, seat: u.seat }); return; }
    if (u.state !== 'move' && u.state !== 'fight' && time - (u.boardAt || 0) > 3) { u.boardAt = time - 0.01; keepBoarding = true; order([u.id], sh.x, sh.z, { mode: 'move' }); u.boarding = sh.id; }
  }
  /** Everyone aboard steps off round the airship onto walkable ground below it. */
  function land(shipId) {
    const sh = byId.get(shipId); if (!sh || sh.dead) return { ok: false, reason: 'No airship.' };
    const on = units.filter(o => o.aboard === sh.id && !o.dead); if (!on.length) return { ok: false, reason: 'Nobody is aboard.' };
    const c = grid.cellAt(sh.x, sh.z), goal = c >= 0 && grid.walkable(c) ? c : grid.nearestWalkable(c, 3);
    if (goal < 0) return { ok: false, reason: 'Nowhere to set them down here: fly over open ground.' };
    const slots = formationSlots(grid, goal, on.length, sh.yaw || 0, { spacing: tn('formationSpacing', 1.7), r: tn('unitRadius', 0.42) });
    on.forEach((u, k) => { const sl = slots[k] || slots[0]; u.aboard = null; u.x = u.px = sl.x; u.z = u.pz = sl.z; u.slot = { x: sl.x, z: sl.z }; u.state = 'idle'; u.settled = true; u.home = [sl.x, sl.z]; });
    events.push({ t: 'landed', ship: sh.id, seat: sh.seat, n: on.length, at: [sh.x, sh.z] });
    return { ok: true, n: on.length };
  }

  /** R6: people set down round a spot on walkable ground (Call to Arms, travel to a campfire — the airship's landing). */
  function placeAround(ids, x, z) {
    const list = ids.map(id => byId.get(id)).filter(u => u && !u.dead);
    const c = grid.cellAt(x, z), goal = c >= 0 && grid.walkable(c) ? c : grid.nearestWalkable(c, 6);
    if (goal < 0 || !list.length) return 0;
    const slots = formationSlots(grid, goal, list.length, list[0].yaw || 0, { spacing: tn('formationSpacing', 1.7), r: tn('unitRadius', 0.42) });
    list.forEach((u, k) => { const sl = slots[k] || slots[0]; u.aboard = null; u.x = u.px = sl.x; u.z = u.pz = sl.z; u.slot = { x: sl.x, z: sl.z }; u.state = 'idle'; u.order = 0; u.target = null; u.settled = true; u.home = [sl.x, sl.z]; });
    return list.length;
  }

  // ---------------------------------------------------------------- R10: long worlds — the dead leave the list
  // A unit dead for `reapSecs` (60: its body has long sunk on every page) gives up its slot: the slot holds a small empty
  // record (dead, gone, id 0) until the next unit is made into it, its id leaves byId (a lookup of it finds nothing, as for
  // any id never made), and orders nobody alive follows any more are let go (each holds a whole-map flow field, 640 KB).
  // Heroes, wagons and the Iron Regent are never cleared (their ids are kept by the seats and the Keep). Pages are told
  // slot by slot (a slot whose unit changed is born again: js/net/snap.js, js/sim/worker.js).
  const hole = (x = 0, z = 0) => ({ id: 0, kind: null, seat: -99, x, z, px: x, pz: z, yaw: 0, act: ACT.die, actT: 0, dead: true, gone: true, state: 'dead', hp: 0, maxHp: 1, r: 0 });
  function reap() {
    const after = tn('reapSecs', 60);
    let n = 0;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u.dead || u.id === 0) continue;
      if (u.diedAt == null) { u.diedAt = time; continue; }
      if (time - u.diedAt < after || u.hd || u.boss || u.kind === 'wagon' || u.aboard) continue;
      byId.delete(u.id);
      units[i] = hole(u.x, u.z);
      free.push(i); n++;
    }
    if (n) free.sort((a, b) => b - a);          // (the lowest slot is taken first: pop from the end)
    for (const [oid, o] of orders) {
      o.members = o.members.filter(m => !m.dead);
      if (!o.members.some(m => m.order === oid)) { orders.delete(oid); continue; }
      // everyone of it standing: its field is let go (made again — from the flow cache when it is still there — the moment one
      // of them is pushed off his slot and walks back)
      if (o.field && !o.members.some(m => m.order === oid && m.state === 'move')) { o.cold = { goals: o.field.goals, base: o.field.base, side: o.field.side, need: o.field.need }; o.field = null; }
    }
    reaped += n;
    return n;
  }
  const REAP_EVERY = 200;                      // every 10 s
  /** An order's flow field (made again if it was let go: see reap). */
  function fieldOf(o) { if (!o.field) { o.field = flows.field(o.cold.goals, o.cold.base, o.cold.side, o.cold.need); o.cold = null; } return o.field; }
  let reaped = 0;

  function snapshot(out = null) {
    const n = units.length, need = n * SNAP;
    if (!out || out.length < need) out = new Float32Array(need);
    for (let i = 0; i < n; i++) {
      const u = units[i], o = i * SNAP;
      out[o] = u.x; out[o + 1] = u.z; out[o + 2] = u.yaw; out[o + 3] = u.act; out[o + 4] = u.actT; out[o + 5] = u.state === 'move' || (u.state === 'job' && !u.working) ? 1 : 0;
      out[o + 6] = u.seat; out[o + 7] = (u.dead ? FLAG.dead : 0) | (u.gone ? FLAG.gone : 0) | (u.job?.load > 0 ? FLAG.carry : 0) | (u.working ? FLAG.working : 0) | (u.hd?.reviving ? FLAG.down : 0) | (u.hd?.camp ? FLAG.camp : 0) | (u.state === 'fight' ? FLAG.fight : 0) | (u.aboard ? FLAG.aboard : 0);
      out[o + 8] = u.maxHp ? Math.max(0, u.hp / u.maxHp) : 1;
      out[o + 9] = u.hd ? u.hd.level : (u.kills >= 5 && combat ? combat.rules.ranks.list.filter(r => u.kills >= r.kills).length : 0);
    }
    return out;
  }
  const drain = () => events.splice(0);

  // R2: the empires (only when the building data is given: R1's tests run the bare walking sim)
  const works = data ? createWorks({
    grid, M: march, units, events, rand, ACT, T, tn, byId, seats,
    time: () => time, spawn, spawnGroup, order, setAct, moveToward, board: (ids, ship) => board(ids, ship), land: ship => land(ship),
  }, { data, ages, unitRows: unitKinds, research }) : null;
  // R3: fighting, the hero, the foes (only when the rules are given: R1 / R2 tests run without them)
  const cctx = { grid, M: march, units, byId, events, rand, tn, T, seats, works, ages, flows, time: () => time, steps: () => steps, spawn, order, setAct, moveToward };
  const combat = rules ? createCombat(cctx, { units: unitKinds, foes: foes || {}, rules, buildings: data?.kinds || {} }) : null;
  cctx.combat = combat;
  cctx.rand = rand; cctx.placeAround = placeAround;
  const heroes = rules ? createHeroes(cctx, rules, heroData, itemData) : null;
  cctx.heroes = heroes;
  if (heroes?.items && combat) combat.onDeath((u, by, why) => heroes.items.onDeath(u, by, why));
  // R8: the foes' powers (before the foes: the Keep's garrison is armed with them as it is raised)
  const powers = rules ? createPowers(cctx, rules) : null;
  cctx.powers = powers;
  const foesW = rules ? createFoes(cctx, rules, keepData) : null;
  // R7: quests and the random events (only with data/quests.json and the fighting rules)
  cctx.foes = foesW;
  cctx.questData = questData; cctx.placeName = (x, z) => placeName(march, x, z);
  const quests = rules && questData && heroes ? createQuests(cctx, questData, rules) : null;
  const happen = rules && questData ? createHappen(cctx, questData, rules) : null;
  cctx.quests = quests; cctx.happen = happen;
  // R9: the wonders, plant blasts, walking bombs
  const wonders = combat && data ? createWonders(cctx, { buildings: data.kinds }) : null;
  cctx.wonders = wonders;
  if (wonders) combat.onDeath(u => wonders.onDeath(u));
  if (combat && (quests || happen)) combat.onDeath((u, by, why) => { quests?.onDeath(u, by, why); happen?.onDeath(u, by, why); });
  // R10: the session's story (ages, war bands held, quests, the Keep's fights; the room adds who came and went)
  const timeline = createTimeline({ time: () => time, foes: foesW, byId, seats });
  // R4: playing together (hiring, gifts, shared command)
  const coop = createCoop({ seats, events, get works() { return works; }, get heroes() { return heroes; }, time: () => time });
  if (works) { works.wonders = wonders; works.combat = combat; works.heroes = heroes; works.foes = foesW; works.coop = coop; works.quests = quests; works.happen = happen; }
  // units that spawned before the rules existed (none: works makes nobody at creation) are armed on spawn

  // ---------------------------------------------------------------- R4: saving the whole world (js/sim/save.js)
  // Every module saves its own part; units are plain records (a Keep guard's spot is saved as its index), orders keep
  // their members' ids and how their flow field was asked for (the field itself is rebuilt on load: same grid, same field).
  function saveState({ build = null } = {}) {
    const spots = foesW?.keep.spots || [];
    // (R10: an empty slot is saved as null — slots keep their numbers, so a loaded world takes the same slots next)
    const us = units.map(u => { if (u.id === 0) return null; const o = { ...u }; if (u.guard) o.guard = { $spot: spots.indexOf(u.guard) }; return enc(o); });
    const os = [...orders.values()].map(o => enc({ ...o, members: o.members.map(m => m.id), field: o.field ? { goals: o.field.goals, base: o.field.base, side: o.field.side, need: o.field.need } : { ...o.cold }, cold: undefined }));
    return {
      format: SAVE_FORMAT, build, savedAt: Date.now(),
      time, steps, nextId, nextOrder, rs, simMs, free: [...free], reaped,
      seats: enc(seats), units: us, orders: os, pending: enc(pending),
      grid: { block: enc(grid.block), gatePass: enc(grid.gatePass), gates: [...grid.gates], version: grid.version, gateVersion: grid.gateVersion, openVersion: grid.openVersion },
      tuning: enc(T),
      works: works ? works.saveState() : null, combat: combat ? combat.saveState() : null, heroes: heroes ? heroes.saveState() : null,
      foes: foesW ? foesW.saveState() : null, coop: coop.saveState(), powers: powers ? powers.saveState() : null,
      quests: quests ? quests.saveState() : null, happen: happen ? happen.saveState() : null,
      wonders: wonders ? wonders.saveState() : null,
      timeline: timeline.saveState(),
    };
  }
  /** Carry on from a save, in a sim made fresh from the same March and data. */
  function loadState(blob) {
    const s = upgrade(blob);
    ({ time, steps, nextId, nextOrder, rs } = s); simMs = s.simMs || 0;
    seats.length = 0; seats.push(...dec(s.seats));
    if (s.tuning) Object.assign(T, dec(s.tuning));
    // the grid first (the town's arrays, the fields and the walls read it)
    into(grid.block, s.grid.block); into(grid.gatePass, s.grid.gatePass);
    grid.gates.clear(); for (const [c, open] of s.grid.gates) grid.gates.set(c, open);
    grid.version = s.grid.version; grid.gateVersion = s.grid.gateVersion; grid.openVersion = s.grid.openVersion;
    flows.clear(); walls = null; wallsVersion = -1;
    if (works && s.works) works.loadState(s.works);
    if (foesW && s.foes) foesW.loadState(s.foes);
    const spots = foesW?.keep.spots || [];
    units.length = 0; byId.clear();
    for (const e of s.units) {
      if (e == null) { units.push(hole()); continue; }
      const u = dec(e); if (u.guard && u.guard.$spot != null) u.guard = spots[u.guard.$spot] || null; units.push(u); byId.set(u.id, u);
    }
    free.length = 0; free.push(...(s.free || [])); reaped = s.reaped || 0;
    if (heroes && s.heroes) heroes.loadState(s.heroes);
    if (combat && s.combat) combat.loadState(dec(s.combat));
    if (powers) powers.loadState(s.powers ? dec(enc(s.powers)) : null);
    coop.loadState(s.coop);
    if (quests) quests.loadState(s.quests ? dec(enc(s.quests)) : null);
    if (happen) happen.loadState(s.happen ? dec(enc(s.happen)) : null);
    if (wonders) wonders.loadState(s.wonders ? dec(enc(s.wonders)) : null);
    // (R10: a world saved before the timeline: its story starts where this build first carries it on)
    if (s.timeline) timeline.loadState(s.timeline); else { timeline.loadState({ list: [{ t: 0, k: 'start' }] }); timeline.add({ k: 'upgraded', t: time }); }
    pending.length = 0; pending.push(...dec(s.pending));
    orders.clear();
    for (const e of s.orders) {
      const o = dec(e);
      o.members = o.members.map(id => byId.get(id)).filter(Boolean);
      o.field = flows.field(o.field.goals, o.field.base, o.field.side, o.field.need || null);
      orders.set(o.id, o);
    }
  }

  return {
    grid, flows, units, seats, orders, works, march, tuning: T, ages,
    get time() { return time; }, get steps() { return steps; },
    addSeat, spawn, spawnGroup, order, stop, hold, setCell, setGate, step, snapshot, drain, combat, heroes, foes: foesW, board, land, research,
    coop, saveState, loadState, quests, happen, questData, powers, keepData, wonders, timeline,
    /** R10: the March's day clock (js/sim/timeline.js: a 48-minute day, the Schedule Kit's pace) */
    get day() { return dayClock(time); },
    /** R10: a seat made an empire that plays as a hero alone after all (solo's "Play as: Hero", before the game starts): its
     *  wagon leaves and its empire with it — the seat is then what a room's hero-only seat is. */
    dropEmpire(seat) {
      const em = works?.emp(seat); if (!em) return false;
      const w = byId.get(em.wagon); if (w) { w.dead = true; w.gone = true; w.state = 'dead'; }
      works.empires.delete(seat); if (seats[seat]) seats[seat].empire = false;
      return true;
    },
    /** R8: a player's difficulty vote (0–7, or null = no vote). */
    vote: (seat, v) => foesW ? foesW.vote(seat, v) : { ok: false, reason: 'No vote here.' },
    questCmd: (seat, m) => quests ? quests.command(seat, m) : { ok: false, reason: 'No quests here.' },
    /** R4: may seat `by` command seat `owner`'s units and buildings? (yours, or a player who shares with you) */
    canControl: (by, owner) => coop.canControl(by, owner),
    coopCmd: (seat, m) => coop.command(seat, m),
    attack: (ids, target) => combat ? combat.attack(ids, target) : { ok: false, reason: 'No fighting here.' },
    heroCmd: (seat, m) => heroes ? heroes.command(seat, m) : { ok: false, reason: 'No heroes here.' },
    addHero: (seat, kind = 'warrior', at = null, type = null) => heroes ? heroes.spawnHero(seat, kind, at, type) : null,
    heroData, itemData,
    unit: id => byId.get(id),
    setTuning(next) { Object.assign(T, next); for (const u of units) u.r = tn('unitRadius', 0.42); if (next.difficulty != null && foesW && Math.round(next.difficulty) !== foesW.level) foesW.setDifficulty(Math.round(next.difficulty)); },
    /** R10: slots in the list, units held (alive, or still lying where they fell), slots waiting to be reused, cleared so far. */
    unitCount: () => ({ slots: units.length, held: byId.size, free: free.length, reaped }),
    reap,
    stats: () => ({ units: units.length, moving: units.filter(u => u.state === 'move').length, orders: orders.size, fields: flows.size, simMs: Math.round(simMs * 100) / 100, time }),
  };
}
