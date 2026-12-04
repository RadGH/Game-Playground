// Oathwild — a Dungeon Kit dungeon as the game's dungeon (K1, 2026-12-04). Pure.
// The kit (dungeonkit/js/dungeon.js) lays out and dresses a dungeon on a grid in exactly the shape this folder's
// walk grid reads (cells, tiles, heights, ceiling, columns, stairs, features: gates, levers, secret doors, solid props).
// tools/bake-dungeon.mjs bakes it once into data/dungeons/<id>.plan.json; this turns that plan into what
// index.js buildDungeon gives for the Catacombs, so place.js, the server and the page use it the same way:
//
//   const D = buildKitDungeon(json, saved?)   json = the baked compact plan, saved = { open } from the world save
//   D.plan      the grid (+ room names from the kit's dressing pass)       D.kit   the whole kit plan (loot, hazards,
//   D.state / D.walk / D.pather / D.pullLever / D.openSecret  as index.js   lights, events, assets, encounters…)
//   D.encounters.packs   { id, kind, name, room, home, monsterLevel, notice, members: [{ monster, at, level, rank?, name? }],
//                          patrol?: [[x, z]…], ambush?: { trigger } }
import { expandPlan } from '../../../../../dungeonkit/js/dungeon.js';
import { createWalk } from './walk.js';
import { createPather } from './path.js';
import { featureState, pullLever, openSecret } from './features.js';

const r2 = v => Math.round(v * 100) / 100;

export function buildKitDungeon(json, saved = null) {
  const kit = expandPlan(json);
  const grid = kit.grid;
  const names = new Map((kit.rooms || []).map(r => [r.id, r.name]));
  for (const r of grid.rooms) r.name = names.get(r.id) || r.name || null;
  grid.kit = true; grid.seed = kit.seed; grid.id = kit.id; grid.name = kit.name;
  const state = featureState(grid, saved);
  const walk = createWalk(grid, state);
  const pather = createPather(walk);
  return {
    plan: grid, kit, state, walk, pather, encounters: { packs: kitPacks(kit) },
    pullLever: id => pullLever(grid, state, id, walk),
    openSecret: id => openSecret(grid, state, id, walk),
  };
}

/** The kit's encounters as the game's packs (camps): [x, y, z] spots → [x, z]. */
export function kitPacks(kit) {
  return (kit.encounters || []).map(e => ({
    id: e.id, kind: e.kind, room: e.area, name: e.members.find(m => m.name)?.name || null,
    home: [r2(e.home[0]), r2(e.home[2])], monsterLevel: Math.max(...e.members.map(m => m.level)), notice: e.notice,
    members: e.members.map(m => ({
      monster: m.monster, at: [r2(m.at[0]), r2(m.at[2])], level: m.level, facing: m.facing ?? 0,
      ...(m.boss ? { rank: 'boss' } : m.lead && m.name ? { rank: 'rare' } : {}), ...(m.name ? { name: m.name } : {}),
    })),
    ...(e.route ? { patrol: e.route.map(p => [r2(p[0]), r2(p[2])]) } : {}),
    ...(e.hidden ? { ambush: { trigger: e.trigger || 6 } } : {}),
  }));
}
