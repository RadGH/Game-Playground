// Dungeon Kit — the checks a populated dungeon must pass before a game uses it. Pure.
//
//   validateDungeon(plan) → { ok, checks: [{ id, label, ok, detail, problems: [] }], curve: [{ area, name, level, threat }] }
//   assertDungeon(plan)   throws with the first failed check's details
//
// Checks (all on the finished grid, with every dressing collider standing):
//   route     the route graph is sound (js/plan.js assertPlan: objective references, locks have their keys on the near
//             side, nothing unreachable, the exit can be reached with jumping turned off)
//   boss      the boss objective can be reached and won with jumping turned off
//   doors     every door joins a room's floor to its corridor's floor; every corridor has a door at each end; every
//             room has at least one door — no doors to nowhere
//   floor     ≥ 97% of the open floor joins the entrance (every gate and secret door open)
//   anchors   every encounter member, loot spot, lever, key, trap, boss event, side objective, entrance and exit
//             stands on (or, for solid loot, beside) floor that joins the entrance
//   curve     monster levels never drop along the main route (the corridor tree from the entrance to the boss) and the
//             boss is the strongest thing in the dungeon
//   lights    every room under a roof has at least one light
//   spacious  corridors ≥ 6 m wide, rooms ≥ 16 m across (Oathwild's camera rule)
import { assertPlan, explore } from './plan.js';
import { CODE, TILE, regionMap, passMap, flood, tileOf, doorTile } from './grid.js';

export function validateDungeon(plan) {
  const checks = [];
  const add = (id, label, problems, detail = '') => checks.push({ id, label, ok: problems.length === 0, detail, problems: problems.slice(0, 12) });

  let routeError = '';
  try { assertPlan(plan); } catch (error) { routeError = error.message; }
  add('route', 'Route graph is sound', routeError ? [routeError] : [], 'Locks, keys and the exit');

  const boss = plan.objectives.find(objective => objective.kind === 'boss');
  const walk = explore(plan, false);
  add('boss', 'Boss reachable without jumps', boss && walk.discovered.has(boss.id) ? [] : ['The boss cannot be reached on foot'],
    boss ? `${plan.areas.find(area => area.id === boss.area)?.name}` : 'No boss objective');

  const grid = plan.grid;
  if (!grid) return { ok: checks.every(check => check.ok), checks, curve: [] };
  const region = regionMap(grid);
  const roomIndex = new Map(grid.rooms.map((room, index) => [room.id, index]));

  // doors
  const doorProblems = [];
  for (const door of grid.doors) {
    const ci = grid.corridors.findIndex(corridor => corridor.id === door.corridor);
    const ri = roomIndex.get(door.room);
    if (ci < 0 || ri === undefined) { doorProblems.push(`${door.id} names a missing room or corridor`); continue; }
    const inside = doorTile(grid, door, region, ri);
    const outside = tileOf(grid, door.at[0] + Math.sin(door.facing) * 1, door.at[1] + Math.cos(door.facing) * 1);
    if (inside < 0 || grid.cells[inside] !== CODE.FLOOR) doorProblems.push(`${door.id} opens onto rock inside ${door.room}`);
    if (outside < 0 || grid.cells[outside] === CODE.ROCK || region[outside] !== grid.rooms.length + ci) doorProblems.push(`${door.id} leads to nowhere`);
  }
  for (const corridor of grid.corridors) {
    if (grid.doors.filter(door => door.corridor === corridor.id).length !== 2) doorProblems.push(`${corridor.id} lacks a door at each end`);
  }
  for (const room of grid.rooms) if (!grid.doors.some(door => door.room === room.id)) doorProblems.push(`${room.id} has no door`);
  add('doors', 'No doors to nowhere', doorProblems, `${grid.doors.length} doors`);

  // floor and anchors, with every collider standing and every gate open
  const pass = passMap(grid, 'all');
  const entrance = grid.entrances.find(e => e.id === 'main') ?? grid.entrances[0];
  const startTile = entrance ? tileOf(grid, entrance.at[0], entrance.at[1]) : -1;
  const joined = flood(grid, pass, [startTile]);
  let open = 0, reached = 0;
  for (let t = 0; t < pass.length; t++) if (pass[t]) { open++; if (joined[t]) reached++; }
  const share = open ? reached / open : 0;
  add('floor', 'Open floor joins the entrance', share >= 0.97 ? [] : [`Only ${Math.round(share * 100)}% of the floor joins the entrance`], `${Math.round(share * 100)}% of ${open} tiles`);

  const near = (x, z, reach) => {
    for (let dz = -reach; dz <= reach + 0.01; dz += TILE / 2) for (let dx = -reach; dx <= reach + 0.01; dx += TILE / 2) {
      const t = tileOf(grid, x + dx, z + dz);
      if (t >= 0 && joined[t]) return true;
    }
    return false;
  };
  const anchorProblems = [];
  let anchors = 0;
  const need = (label, at, reach = 0) => {
    anchors++;
    if (!near(at[0], at.length === 3 ? at[2] : at[1], reach)) anchorProblems.push(label);
  };
  for (const pack of plan.encounters ?? []) for (const member of pack.members) need(`${pack.id} ${member.monster}`, member.at);
  for (const item of plan.loot ?? []) need(item.id, item.at, (item.kind === 'hoard' ? 1.6 : 0.9) + 1.2);
  for (const f of grid.features.filter(f => f.kind === 'lever' || f.kind === 'key')) need(f.id, f.at, 1.5);
  for (const hazard of (plan.hazards ?? []).filter(h => !h.pit)) need(hazard.id, hazard.at);
  for (const event of (plan.events ?? []).filter(e => e.kind !== 'perch')) need(event.id, event.at, event.kind === 'entry-seal' ? 2 : 0);
  for (const side of plan.optional ?? []) need(side.id, side.at, 2.5);
  for (const spot of [...grid.entrances, ...grid.exits]) need(spot.id, spot.at);
  add('anchors', 'Every anchor can be reached', anchorProblems, `${anchors} anchors`);

  // the difficulty curve along the corridor tree from the entrance to the boss
  const curve = [];
  const curveProblems = [];
  if (boss) {
    const tree = grid.corridors.filter(c => !c.loop);
    const prev = new Map([[plan.start, null]]);
    const queue = [plan.start];
    for (const id of queue) for (const c of tree) {
      const other = c.a === id ? c.b : c.b === id ? c.a : null;
      if (other && !prev.has(other)) { prev.set(other, id); queue.push(other); }
    }
    const path = [];
    for (let at = boss.area; at; at = prev.get(at)) path.unshift(at);
    let best = 0;
    for (const area of path) {
      const packs = (plan.encounters ?? []).filter(pack => pack.area === area && !pack.corridor);
      if (!packs.length) continue;
      const level = Math.max(...packs.map(pack => pack.level));
      const threat = packs.reduce((sum, pack) => sum + pack.threat, 0);
      curve.push({ area, name: plan.areas.find(a => a.id === area)?.name ?? area, level, threat: Math.round(threat * 10) / 10 });
      if (level < best) curveProblems.push(`${area} drops to level ${level} after level ${best}`);
      best = Math.max(best, level);
    }
    const bossLevel = (plan.encounters ?? []).find(pack => pack.kind === 'boss')?.level;
    const top = Math.max(0, ...(plan.encounters ?? []).filter(pack => pack.kind !== 'boss').map(pack => pack.level));
    if (bossLevel !== undefined && bossLevel < top) curveProblems.push(`The boss (level ${bossLevel}) is weaker than a level ${top} pack`);
  }
  add('curve', 'Difficulty rises toward the boss', curveProblems, curve.length ? `Levels ${curve[0].level} to ${curve.at(-1).level}` : '');

  const unlit = grid.rooms.filter(room => room.shape !== 'outdoor' && !(plan.lights ?? []).some(light => light.area === room.id && !light.corridor));
  add('lights', 'Every room has a light', unlit.map(room => `${room.id} is dark`), `${(plan.lights ?? []).length} lights`);

  const tight = [
    ...grid.corridors.filter(c => c.width < 6).map(c => `${c.id} is ${c.width} m wide`),
    ...grid.rooms.filter(r => Math.min(r.rect[2] - r.rect[0], r.rect[3] - r.rect[1]) < 16).map(r => `${r.id} is under 16 m`),
  ];
  add('spacious', 'Room for the camera', tight, 'Corridors ≥ 6 m, rooms ≥ 16 m');

  return { ok: checks.every(check => check.ok), checks, curve };
}

export function assertDungeon(plan) {
  const report = validateDungeon(plan);
  const failed = report.checks.find(check => !check.ok);
  if (failed) throw new Error(`${failed.label}: ${failed.problems.join('; ')}`);
  return report;
}
