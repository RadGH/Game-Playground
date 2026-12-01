// Dungeon Kit — one call from a theme brief to a finished, populated, checked dungeon plan. Pure.
//
//   buildDungeon(brief, purposes, seed) → plan       brief = data/themes/<id>.json, purposes = data/purposes.json
//   dressGrid(plan, grid, spec, purposes, seed, o)    adds a grid + dressing to a graph-only plan (the Catacombs)
//   compactPlan(plan) / expandPlan(json)              a smaller JSON form for export (tile arrays as row strings)
//
// The plan is the shared `dungeonkit/1` route graph (levels, areas, links, objectives, start, exit, completion —
// js/plan.js), so the reference route session (js/session.js) walks it unchanged, plus:
//   grid        the tile grid in the shape Oathwild's createWalk(plan) consumes (see js/layout.js)
//   rooms       what each room became: name, purpose, condition, dressing sets
//   encounters  packs, named, ambushes, patrols and the boss, members with role, level, spot and facing
//   loot        chests, urns, sarcophagi, caches and hoards with tiers (hidden ones flagged)
//   hazards     traps (each with a visible tell) and pits (lava, water, chasm)
//   lights      torches, braziers, candles, hearths, glowcaps, crystals, lava, daylight
//   assets      set dressing anchors (kit + kind + spot + facing + seed); the same contract Blackpine's scenery uses
//   events      boss-fight anchors (entry seal, reinforcements, phase two, perch, landings, breath lane, collapse)
import { FORMAT, assertPlan } from './plan.js';
import { layoutDungeon } from './layout.js';
import { dressDungeon } from './dress.js';
import { rowsOf, r2 } from './grid.js';

export function buildDungeon(brief, purposes, seed = 1) {
  const grid = layoutDungeon(brief, purposes, seed);
  const dressed = dressDungeon(grid, brief, purposes, seed);
  grid.features.push(...dressed.colliders);
  const names = new Map(dressed.rooms.map(room => [room.id, room.name]));
  const levelId = n => grid.levels.find(level => level.n === n).id;
  const areas = grid.rooms.map(room => ({
    id: room.id, name: names.get(room.id), level: levelId(room.level), kind: room.shape === 'rect' ? 'interior' : room.shape,
    purpose: room.purpose, at: [room.heart[0], room.y, room.heart[1]],
    size: [room.rect[2] - room.rect[0], room.rect[3] - room.rect[1]],
  }));
  const byArea = new Map(areas.map(area => [area.id, area]));
  const objectives = [];
  const nameOf = id => names.get(id) ?? id;
  for (const gate of grid.features.filter(f => f.kind === 'gate')) {
    const label = gate.opens === 'key' ? `Take the iron key in the ${nameOf(gate.leverRoom)}`
      : gate.opens === 'bar' ? `Lift the bar on the old door in the ${nameOf(gate.leverRoom)}`
        : `Pull the lever in the ${nameOf(gate.leverRoom)}`;
    objectives.push({ id: gate.id, kind: gate.opens === 'key' ? 'key' : 'switch', area: gate.leverRoom, name: label, feature: gate.lever });
  }
  for (const secret of grid.features.filter(f => f.kind === 'secret')) {
    objectives.push({ id: secret.id, kind: 'search', area: secret.from, name: `Find the hidden door in the ${nameOf(secret.from)}`, feature: secret.id });
  }
  const bossPack = dressed.encounters.find(pack => pack.kind === 'boss');
  const bossRoom = grid.rooms.find(room => room.boss) ?? grid.rooms.find(room => room.id === bossPack?.area);
  const bossId = `boss-${bossRoom.id}`;
  const bossLead = bossPack?.members.find(member => member.boss);
  objectives.push({ id: bossId, kind: 'boss', area: bossRoom.id, name: `Defeat ${bossLead?.name ?? 'the boss'}`,
    encounter: { enemy: bossLead?.monster, guards: bossPack?.members.filter(member => !member.boss).map(member => member.monster) ?? [], pack: bossPack?.id } });
  for (const side of dressed.optional) objectives.push({ id: side.id, kind: side.kind, area: side.area, name: side.name, optional: true });

  const links = grid.corridors.map(corridor => {
    const a = byArea.get(corridor.a), b = byArea.get(corridor.b);
    const door = room => {
      const d = grid.doors.find(item => item.corridor === corridor.id && item.room === room.id);
      return [d.at[0], room.at[1], d.at[1]];
    };
    const requires = [corridor.gate, corridor.secret].filter(Boolean);
    const gateFeature = grid.features.find(f => f.id === corridor.gate);
    return {
      id: corridor.id, from: corridor.a, to: corridor.b, mode: corridor.ramp ? 'ramp' : 'walk', width: corridor.width,
      path: [a.at, door(a), door(b), b.at], requires,
      ...(corridor.gate ? { gateAt: gateFeature?.room === corridor.a ? 1 : 2 } : corridor.secret ? { gateAt: 1 } : {}),
      ...(corridor.shortcut ? { shortcut: true } : corridor.loop ? { loop: true } : {}),
    };
  });
  const start = grid.entrances.find(entrance => entrance.id === 'main')?.room ?? grid.rooms[0].id;
  const exit = grid.exits[0]?.room ?? bossRoom.id;
  const plan = {
    format: FORMAT, id: brief.id, name: brief.name, theme: brief.theme, environment: brief.environment, summary: brief.summary,
    seed, style: brief.style ?? {},
    levels: grid.levels.map(level => ({ id: level.id, name: level.name, y: level.y, monsterLevel: level.monsterLevel })),
    areas, links, objectives, assets: dressed.assets,
    start, exit, completion: [bossId],
    grid, rooms: dressed.rooms, encounters: dressed.encounters, loot: dressed.loot, hazards: dressed.hazards,
    lights: dressed.lights, events: dressed.events, optional: dressed.optional,
    secrets: [
      ...grid.features.filter(f => f.kind === 'secret').map(f => ({ id: f.id, kind: 'door', area: f.from, leadsTo: f.room, at: [f.at[0], byArea.get(f.from).at[1], f.at[1]] })),
      ...dressed.loot.filter(item => item.hidden).map(item => ({ id: item.id, kind: item.kind === 'hoard' ? 'hoard' : 'cache', area: item.area, at: item.at })),
    ],
    shortcuts: grid.corridors.filter(c => c.loop).map(c => ({ id: c.id, from: c.a, to: c.b, barred: !!c.shortcut, gate: c.gate })),
  };
  assertPlan(plan);
  return plan;
}

/** Dress a graph plan that already has a grid from somewhere else (Oathwild's planDungeon for the Catacombs). */
export function dressGrid(plan, grid, brief, purposes, seed, options = {}) {
  const dressed = dressDungeon(grid, brief, purposes, seed, options);
  grid.features.push(...dressed.colliders);
  const names = new Map(dressed.rooms.map(room => [room.id, room.name]));
  for (const area of plan.areas) {
    area.name = names.get(area.id) ?? area.name;
    area.purpose = dressed.rooms.find(room => room.id === area.id)?.purpose;
  }
  return Object.assign(plan, {
    grid, rooms: dressed.rooms, encounters: [...(options.encounters ?? []), ...dressed.encounters], loot: dressed.loot, hazards: dressed.hazards,
    lights: dressed.lights, events: dressed.events, assets: dressed.assets, optional: dressed.optional,
    objectives: [...plan.objectives, ...dressed.optional.map(side => ({ id: side.id, kind: side.kind, area: side.area, name: side.name, optional: true }))],
    secrets: grid.features.filter(f => f.kind === 'secret').map(f => ({ id: f.id, kind: 'door', area: f.from, leadsTo: f.room, at: [f.at[0], 0, f.at[1]] })),
    shortcuts: [],
  });
}

/** Export form: the per-tile arrays as one string per row (cells/tiles) or a flat list rounded to centimetres. */
export function compactPlan(plan) {
  if (!plan.grid) return plan;
  const { region, ...grid } = plan.grid;
  return {
    ...plan,
    grid: {
      ...grid, format: 'dungeon-plan-1',
      cells: rowsOf(grid, grid.cells), tiles: rowsOf(grid, grid.tiles),
      heights: Array.from(grid.heights, r2), ceiling: Array.from(grid.ceiling, r2),
      region: Array.from(region ?? []),
    },
  };
}

/** Back from the export form (also accepts Oathwild's own planToJSON grids). */
export function expandPlan(json) {
  if (json.grid?.format !== 'dungeon-plan-1') return json;
  const flat = rows => rows.join('').split('').map(Number);
  const { format, ...grid } = json.grid;
  return { ...json, grid: { ...grid, cells: flat(grid.cells), tiles: flat(grid.tiles), region: grid.region?.length ? Int16Array.from(grid.region) : undefined } };
}
