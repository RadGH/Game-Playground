import { planDungeon } from '../../prototypes/oathwild/js/world/dungeon/plan.js';
import { planEncounters } from '../../prototypes/oathwild/js/world/dungeon/encounters.js';
import { assertPlan, FORMAT } from './plan.js';
import { dressGrid } from './dungeon.js';
import { CATACOMBS_PURPOSES } from './dress.js';
import { r2 } from './grid.js';

// Monster ids in the Catacombs spec → the kit's encounter roles (for the plan legend and the difficulty curve).
const ROLE = {
  skeleton_warrior: 'melee', skeleton_archer: 'ranged', crypt_zombie: 'brute', barrow_ghoul: 'caster', hollowborn: 'skirmisher',
  goblin_warrior: 'melee', goblin_sneak: 'skirmisher', goblin_shaman: 'caster', goblin_warchief: 'leader', bridge_troll: 'brute',
  the_sexton: 'leader', deep_king: 'boss', wraith_knight: 'leader', zombie: 'minion',
};
const THREAT = { minion: 0.5, skirmisher: 0.8, melee: 1, ranged: 1, caster: 1.2, brute: 1.8, leader: 1.5, boss: 6 };

/**
 * Oathwild's Catacombs as a kit plan. Without `purposes` it is the route graph only (as before). With `purposes` it
 * also carries the game's own tile grid (planDungeon), the game's own encounter plan (planEncounters) and the kit's
 * dressing pass (props, lights, loot, traps) laid over it — the kit dressing a dungeon it did not lay out.
 */
export function adaptCatacombs(spec, seed, purposes = null) {
  const source = planDungeon(spec, seed);
  const title = id => id.replaceAll('-', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  const levels = source.levels.map(level => ({ id: String(level.n), name: level.name, y: level.y, monsterLevel: level.monsterLevel }));
  const areas = source.rooms.map(room => {
    const [x0, z0, x1, z1] = room.rect;
    return {
      id: room.id, name: title(room.id), kind: 'interior', level: String(room.level),
      at: [(x0 + x1) / 2, room.y, (z0 + z1) / 2], size: [x1 - x0, z1 - z0],
    };
  });
  const rooms = new Map(areas.map(area => [area.id, area]));
  const features = new Map(source.features.map(feature => [feature.id, feature]));
  const objectives = [];
  const links = source.corridors.map(corridor => {
    const { id, a, b, width, ramp, gate, secret } = corridor;
    const endpoints = source.doors.filter(door => door.corridor === id);
    const doorAt = room => {
      const [x, z] = endpoints.find(door => door.room === room.id).at;
      return [x, room.at[1], z];
    };
    const from = rooms.get(a), to = rooms.get(b);
    if (gate) objectives.push({ id: gate, kind: 'switch', area: features.get(gate).leverRoom, name: 'Pull the chapel lever' });
    if (secret) objectives.push({ id: secret, kind: 'search', area: a, name: 'Find the hidden latch' });
    return {
      id, from: a, to: b, mode: ramp ? 'ramp' : 'walk', width,
      path: [from.at, doorAt(from), doorAt(to), to.at],
      requires: [gate, secret].filter(Boolean),
      gateAt: gate ? 2 : secret ? 1 : undefined,
    };
  });
  const boss = source.rooms.find(room => room.boss);
  const encounter = spec.levels.find(level => level.boss?.room === boss.id)?.boss;
  objectives.push({
    id: 'deep-king', kind: 'boss', area: boss.id, name: 'Banish the Deep King',
    encounter: encounter && { enemy: encounter.id, guards: encounter.guards ?? [] },
  });
  const plan = assertPlan({
    format: FORMAT, id: source.id, name: source.name, seed, environment: 'catacombs', theme: 'catacombs',
    levels, areas, links, objectives, assets: [],
    start: source.entrances.find(entrance => entrance.id === 'main').room,
    exit: source.exits[0].room, completion: ['deep-king'],
  });
  if (!purposes) return plan;

  // the game's own encounters, in the kit's shape
  const heightOf = room => source.rooms.find(r => r.id === room)?.y ?? 0;
  const packs = planEncounters(source, spec, seed).packs.map(pack => {
    const y = pack.room ? heightOf(pack.room) : heightOf(source.corridors.find(c => c.id === pack.corridor)?.a);
    const members = pack.members.map(member => {
      const role = member.boss ? 'boss' : member.lead && member.named ? 'leader' : ROLE[member.monster] ?? 'melee';
      return { monster: member.monster, role, level: pack.monsterLevel + (member.boss ? 2 : member.named || member.elite ? 1 : 0),
        at: [member.at[0], y, member.at[1]], facing: 0, ...(member.lead ? { lead: true } : {}), ...(member.named ? { name: member.named } : {}), ...(member.boss ? { boss: true } : {}) };
    });
    return {
      id: pack.id, kind: pack.kind, area: pack.room ?? source.corridors.find(c => c.id === pack.corridor)?.a, ...(pack.corridor ? { corridor: pack.corridor } : {}),
      level: pack.kind === 'boss' ? pack.monsterLevel + 2 : pack.monsterLevel, threat: r2(members.reduce((s, m) => s + (THREAT[m.role] ?? 1), 0)),
      home: [pack.home[0], y, pack.home[1]], notice: pack.notice, members,
      ...(pack.route ? { route: pack.route.map(([x, z]) => [x, y, z]) } : {}),
    };
  });
  const grid = { ...source, rooms: source.rooms.map(room => ({ ...room, purpose: CATACOMBS_PURPOSES[room.kind] ?? 'crypt', shape: 'rect' })), features: [...source.features] };
  return dressGrid(plan, grid, { id: spec.id, levels: [] }, purposes, seed, {
    purposeOf: room => room.purpose, encounters: packs, skipEncounters: true, reserve: packs.flatMap(pack => pack.members.map(m => [m.at[0], m.at[2]])),
  });
}
