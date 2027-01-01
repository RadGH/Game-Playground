// What a match is played by: an edition (Classic = the original's rules, Enhanced = ours) and the knobs turned on top of it.
// One table: the setup screen, the server's check, the saves and the rules all read it. `c` = Classic, `e` = Enhanced (left out when the same).
export const EDITIONS = {
  enhanced: { name: 'Enhanced', what: 'The same land, war and numbers, with helpers and early warnings' },
  classic: { name: 'Classic', what: 'The original map’s rules and numbers, nothing added' },
};
export const GROUPS = { helpers: 'Helpers', start: 'Start', economy: 'Economy', enemy: 'The Emperor', wild: 'Wilds and events', heroes: 'Heroes', changers: 'Game changers', cheats: 'Cheats' };
const on = (group, name, what, c, e = c) => ({ group, name, what, c, e, kind: 'switch' }), num = (group, name, what, c, lo, hi, step, unit = '', e = c) => ({ group, name, what, c, e, lo, hi, step, unit, kind: 'number' }), cheat = k => ({ ...k, cheat: true });
export const KNOBS = {
  autoWork: on('helpers', 'New workers cut wood', 'They go to the nearest trees unless the building has a gathering place', false, true),
  autoRepair: on('helpers', 'Idle workers repair', 'They mend damaged buildings close by', false, true),
  autoScience: on('helpers', 'Science goes on', 'When a project is done the cheapest one on offer begins', false, true),
  repeat: on('helpers', 'Repeat training', 'Right-click or hold a unit to keep training it', false, true),
  warnings: on('helpers', 'Early warnings', 'A minute before peace ends and 20 seconds before each attack', false, true),

  peace: num('start', 'Peace', 'Before the Emperor’s armies come', 10, 0, 60, 1, 'min'),
  gold: num('start', 'Gold', '', 700, 0, 10000, 100),
  wood: num('start', 'Wood', '', 6000, 0, 50000, 500),
  food: num('start', 'Food', '', 20000, 1000, 100000, 1000),
  workers: num('start', 'Workers', 'In the settler wagon', 5, 1, 20, 1),
  popCap: num('start', 'Population limit', 'For each empire. Very large armies can slow a match down', 75, 25, 150, 5),

  income: num('economy', 'Gold and wood income', '', 100, 25, 400, 25, '%'),
  harvest: num('economy', 'Food from farms', '', 100, 25, 400, 25, '%'),
  science: num('economy', 'Science speed', '', 100, 25, 400, 25, '%'),
  buildSpeed: num('economy', 'Building speed', '', 100, 50, 400, 25, '%'),
  trainSpeed: num('economy', 'Training speed', '', 100, 50, 400, 25, '%'),
  ageCost: num('economy', 'Cost of a new age', '', 100, 25, 300, 25, '%'),

  armySize: num('enemy', 'Army size', '', 100, 50, 300, 25, '%'),
  raidGap: num('enemy', 'Time between attacks', '', 100, 50, 400, 25, '%'),
  growth: num('enemy', 'How fast he grows stronger', '', 100, 0, 300, 25, '%'),
  strength: num('enemy', 'Strength at the start', '', 1, 1, 20, 1),
  greatArmy: on('enemy', 'The Great Army', 'Two leaders and their guard, every five minutes', true),
  guards: on('enemy', 'Fallen guards return', 'Ten minutes after they die', true),

  wildRest: num('wild', 'Time between monsters', 'At each place, once somebody is near', 90, 30, 600, 30, 's'),
  eventGap: num('wild', 'Time between event rolls', 'About one roll in three brings something', 56, 20, 300, 4, 's'),
  obelisk: on('wild', 'Obelisks of Power', '', true), rebelCamps: on('wild', 'Rebel camps', '', true), rats: on('wild', 'Rats in the food', '', true), plague: on('wild', 'Plague', '', true), babies: on('wild', 'Baby booms', '', true), fires: on('wild', 'House fires', '', true),

  xp: num('heroes', 'Experience', '', 100, 25, 400, 25, '%'),
  lives: num('heroes', 'Lives', '', 10, 1, 50, 1),

  armyWakes: on('changers', 'Armies meet wild monsters', 'Otherwise only heroes and cargo wagons do. Makes sending reinforcements dangerous', false),
  champions: on('changers', 'Champions in the wild', 'Every ten minutes a strong monster appears. An empire that kills it gets gold, heroes get experience', false),
  bounty: num('changers', 'Gold for each kill', 'For empires, times the level of the enemy', 0, 0, 20, 1),
  nights: on('changers', 'Dreadful nights', 'After dark the enemy hits half as hard again', false),
  battle: num('changers', 'Damage of every blow', 'Both sides. Higher: short, deadly fights', 100, 50, 300, 25, '%'),
  secondWind: on('changers', 'Second wind', 'An empire without a town hall lives on while it has workers to raise a new one', false),
  marches: num('changers', 'The Emperor marches', 'He leaves his fortress with his guards to end it himself', 0, 0, 240, 10, 'min'),

  free: cheat(on('cheats', 'Everything is free', 'Buildings, units and ages cost nothing', false)),
  quick: cheat(on('cheats', 'Instant work', 'Buildings, units and science are done at once', false)),
  reveal: cheat(on('cheats', 'See the whole land', '', false)),
  tough: cheat(num('cheats', 'Damage your side takes', '', 100, 0, 100, 10, '%')),
  might: cheat(num('cheats', 'Damage your side deals', '', 100, 100, 1000, 100, '%')),
  age: cheat(num('cheats', 'Start in age', '', 1, 1, 20, 1)),
  level: cheat(num('cheats', 'Heroes start at level', '', 1, 1, 100, 1)),
};
export const baseOf = (edition, k) => edition === 'enhanced' ? KNOBS[k].e : KNOBS[k].c;
// Only known knobs, in range, on a step, and only where they differ from the edition
export function cleanKnobs(edition, got) {
  const out = {}; if (!got || typeof got !== 'object') return out; for (const k of Object.keys(KNOBS)) { if (!Object.hasOwn(got, k)) continue; const d = KNOBS[k]; let v = got[k]; if (d.kind === 'switch') { if (typeof v !== 'boolean') continue; } else { if (!Number.isFinite(v)) continue; v = Math.max(d.lo, Math.min(d.hi, d.lo + Math.round((v - d.lo) / d.step) * d.step)); } if (v !== baseOf(edition, k)) out[k] = v; }
  return out;
}
// The numbers a match runs on. No edition (matches saved before there were any, tests): Classic.
export function rulesOf(options = {}) { const edition = options.edition === 'enhanced' ? 'enhanced' : 'classic', own = cleanKnobs(edition, options.knobs), r = {}; for (const k of Object.keys(KNOBS)) r[k] = own[k] ?? baseOf(edition, k); return r; }
export const cheatsIn = knobs => Object.keys(knobs ?? {}).filter(k => KNOBS[k]?.cheat);
// "Classic", "Classic, modified": modified means a rule was changed, cheats are told apart
export const editionName = (edition, knobs) => EDITIONS[edition === 'enhanced' ? 'enhanced' : 'classic'].name + (Object.keys(knobs ?? {}).some(k => !KNOBS[k]?.cheat) ? ', modified' : '');
export const showKnob = (k, v) => k === 'marches' && !v ? 'Never' : KNOBS[k].kind === 'switch' ? v ? 'On' : 'Off' : v.toLocaleString('en-US') + (KNOBS[k].unit === '%' ? '%' : KNOBS[k].unit ? ' ' + KNOBS[k].unit : '');
// The unit tables for this match: cheaper, faster. Untouched rules give the same table back.
export function tuneUnits(units, r) {
  if (!r.free && !r.quick && r.buildSpeed === 100 && r.trainSpeed === 100) return units; const out = {}; for (const [k, d] of Object.entries(units)) { const t = d.time ?? (d.building ? 5 : 10); out[k] = { ...d, ...(r.free ? { gold: 0, wood: 0 } : {}), time: r.quick ? .1 : Math.round(t * 1000 / (d.building ? r.buildSpeed : r.trainSpeed)) / 10 }; } return out;
}
export const ageCost = (r, cost) => cost && (r.free ? [0, 0] : r.ageCost === 100 ? cost : cost.map(v => Math.round(v * r.ageCost / 1000) * 10));
