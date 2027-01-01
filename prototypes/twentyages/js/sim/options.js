import { grow } from './plus.js';
// What a match is played by: an edition (Classic = the original's rules, Enhanced = ours) and the knobs turned on top of it.
// One table: the setup screen, the server's check, the saves and the rules all read it. `c` = Classic, `e` = Enhanced (left out when the same).
export const EDITIONS = {
  enhanced: { name: 'Enhanced', what: 'The same war, grown: events, decisions, policies, other ways to win, and helpers' },
  classic: { name: 'Classic', what: 'The original map’s rules and numbers, nothing added' },
};
export const GROUPS = { helpers: 'Helpers', start: 'Start', goals: 'Ways to win', economy: 'Economy', enemy: 'The Emperor', events: 'Events', wild: 'The wild', people: 'People', heroes: 'Heroes', changers: 'Game changers', cheats: 'Cheats' };
// How hard an event strikes: its size, damage or length, times this. 2 is the original's own strength.
export const LEVELS = ['Off', 'Mild', 'Normal', 'Severe', 'Extreme'], FORCE = [0, .5, 1, 1.6, 2.5];
const on = (group, name, what, c, e = c) => ({ group, name, what, c, e, kind: 'switch' }), num = (group, name, what, c, lo, hi, step, unit = '', e = c) => ({ group, name, what, c, e, lo, hi, step, unit, kind: 'number' }), cheat = k => ({ ...k, cheat: true });
const level = (name, what, c, e = c) => ({ group: 'events', name, what, c, e, lo: 0, hi: 4, step: 1, kind: 'level' });
export const KNOBS = {
  autoWork: on('helpers', 'New workers cut wood', 'They go to the nearest trees unless the building has a gathering place', false, true),
  servantsFront: on('helpers', 'Servants keep in front', 'A Necromancer’s servants stay close ahead and turn with their hero', false, true),
  autoRepair: on('helpers', 'Idle workers repair', 'They mend damaged buildings close by', false, true),
  autoScience: on('helpers', 'Science goes on', 'When a project is done the cheapest one on offer begins', false, true),
  repeat: on('helpers', 'Repeat training', 'Right-click or hold a unit to keep training it', false, true),
  instantUp: on('economy', 'Instant upgrades', 'A building turns into the better one the moment you pay', true, true),
  earlyEvents: on('events', 'Events during peace', 'Rats, plague, baby booms and rebel camps may come before peace ends', true, false),
  autoGates: on('helpers', 'Gates open for friends', 'Your side walks through closed gates and plans its way through them. Enemies can’t', false, true),
  clearing: on('helpers', 'Build over trees', 'Trees in the way are cut down when building begins, and give wood', false, true),
  warnings: on('helpers', 'Early warnings', 'A minute before peace ends and 20 seconds before each attack', false, true),
  scouts: on('helpers', 'Scouts report raids', 'A countdown for every army on its way to you, and where it is on the small map', false, true),
  steward: on('helpers', 'Steward', 'You may hand taxes and food to a steward in the Town window', false, true),

  peace: num('start', 'Peace', 'Before the Emperor’s armies come', 10, 0, 60, 1, 'min', 12),
  gold: num('start', 'Gold', '', 700, 0, 10000, 100),
  wood: num('start', 'Wood', '', 6000, 0, 50000, 500),
  food: num('start', 'Food', '', 20000, 1000, 100000, 1000),
  workers: num('start', 'Workers', 'In the settler wagon', 5, 1, 20, 1),
  ageStart: num('start', 'Start in age', 'Everyone begins here', 1, 1, 20, 1),
  popCap: num('start', 'Population limit', 'For each empire. Very large armies can slow a match down', 75, 25, 150, 5),

  wonder: num('goals', 'Hold a Wonder', 'Raise one in the Middle age or later and keep it standing this long', 0, 0, 60, 5, 'min', 15),
  hill: num('goals', 'Hold the centre', 'Keep fighters in the ring in the middle of the land, and the others out', 0, 0, 60, 5, 'min'),
  crowns: num('goals', 'Gather crowns', 'Lost crowns lie in the wild. Carry this many home', 0, 0, 9, 1),
  survive: num('goals', 'Outlast him', 'Still stand when this much time has passed', 0, 0, 240, 10, 'min'),
  reign: num('goals', 'Rule the land', 'Hold this many mines, camps, shrines and villages at once for five minutes', 0, 0, 8, 1),
  lords: num('goals', 'Slay the lords of the wild', 'Kill this many of the great beasts that rule the lairs', 0, 0, 9, 1),
  sink: num('goals', 'Sink the pirates', 'They keep coming for a harbour. Sink this many of their ships', 0, 0, 30, 1),
  score: num('goals', 'Highest score', 'When time is up, the best score wins', 0, 0, 240, 10, 'min'),
  regicide: on('goals', 'Protect your king', 'Every empire has a king. If he dies, it falls', false),

  income: num('economy', 'Gold and wood income', '', 100, 25, 400, 25, '%'),
  harvest: num('economy', 'Food from farms', '', 100, 25, 400, 25, '%'),
  science: num('economy', 'Science speed', '', 100, 25, 400, 25, '%'),
  homeHealth: num('people', 'Strength of homes', 'How much they stand when raiders reach them', 100, 100, 1000, 50, '%', 300),
  buildSpeed: num('economy', 'Building speed', '', 100, 50, 400, 25, '%'),
  trainSpeed: num('economy', 'Training speed', '', 100, 50, 400, 25, '%'),
  ageCost: num('economy', 'Cost of a new age', '', 100, 25, 300, 25, '%'),

  armySize: num('enemy', 'Army size', '', 100, 50, 300, 25, '%'),
  raidGap: num('enemy', 'Time between attacks', '', 100, 50, 400, 25, '%', 175),
  growth: num('enemy', 'How fast he grows stronger', '', 100, 0, 300, 25, '%', 75),
  leaders: num('enemy', 'Strength of enemy heroes', 'Captains, warlords, champions and the masters of lairs. 100% is the original. Enhanced also takes the difficulty into account', 100, 10, 200, 10, '%', 20),
  greatAfter: num('enemy', 'First Great Army', 'This long after peace ends', 0, 0, 60, 5, 'min', 20),
  rebelGap: num('enemy', 'Time between rebel parties', 'From each camp', 89, 29, 629, 30, 's', 209),
  strength: num('enemy', 'Strength at the start', '', 1, 1, 20, 1),
  greatArmy: on('enemy', 'The Great Army', 'Two leaders and their guard, every five minutes', true),
  guards: on('enemy', 'Fallen guards return', 'Ten minutes after they die', true),

  wildRest: num('wild', 'Time between monsters', 'At each place, once somebody is near', 90, 30, 600, 30, 's'),

  eventGap: num('events', 'Time between rolls', 'For the original’s six. About one roll in three brings something', 56, 20, 300, 4, 's'),
  newsGap: num('events', 'Time between the other events', 'Everything from storms on down', 120, 40, 600, 20, 's'),
  obelisk: level('Obelisks of Power', 'Guards, and the strength he gains if it stands', 2),
  spawnGap: num('events', 'Nothing appears closer than', 'To your people, your buildings and the traders’ camps', 0, 0, 60, 5, 'm', 30),
  obeliskAfter: num('events', 'First Obelisk', 'This long after peace ends', 0, 0, 60, 5, 'min', 15), rebelCamps: level('Rebel camps', 'How many they send raiding', 2), rats: level('Rats in the food', '', 2), plague: level('Plague', '', 2), babies: level('Baby booms', '', 2), fires: level('House fires', 'Damage of a fire', 2),
  storm: level('Thunderstorms', 'Lightning strikes towns and armies', 0, 2), meteors: level('Meteor showers', 'Stones fall from the sky. Gold lies where they land', 0, 2), quake: level('Earthquakes', 'Buildings and walls crack', 0, 2), cold: level('Cold spells', 'Everyone walks slower and eats more', 0, 2), drought: level('Droughts', 'Farms give less', 0, 2), fog: level('Thick fog', 'Nobody sees far', 0, 2),
  harvest2: level('Rich harvests', 'Farms give more', 0, 2), goldRush: level('Gold rushes', 'More gold for a while', 0, 2), omen: level('Good omens', 'More experience for heroes, more science', 0, 2), aurora: level('Northern lights', 'Wounds close by themselves while they last', 0, 2), supplies: level('Lost supplies', 'Crates with wood, food and potions near every town', 0, 2), treasure: level('Lost treasure', 'Chests in the wild. Whoever gets there first', 0, 2), caravan: level('Trade caravans', 'They cross the land to your hall. Keep them alive for gold', 0, 2), choices: level('Visitors with a question', 'Refugees, merchants, soldiers for hire. You decide', 0, 2),
  bandits: level('Bandits', 'They come for your gold, not your hall', 0, 2), horde: level('Monster hordes', 'The wild comes to one town, with a warning', 0, 2), rift: level('Rifts', 'A rift opens near a town and monsters pour out until it is destroyed', 0, 2), locusts: level('Locusts', 'They eat what the farms grow', 0, 2), pirates: level('Pirates', 'They sail for a harbour, once somebody has one', 0, 2), darkMoon: level('Dark moons', 'The enemy strikes harder for a while', 0, 2),

  policies: on('people', 'Policies', 'Rules for your people: more gold, faster training, faster growth, each at a price', false, true),
  shops: on('people', 'Shops serve empires', 'Bring soldiers to a smith, a priestess or a trader and pay with gold. Otherwise only heroes can buy', false, true),
  arsenal: on('people', 'New units and buildings', 'Pikemen, rams, war elephants, granaries, banks, schools and more', false, true),
  boats: on('people', 'Boats and harbours', 'Fishing, trade by sea, transports and warships. Pirates too, if that event is on', false, true),
  sites: on('wild', 'Places worth taking', 'Gold mines, lumber camps, shrines and villages. Stand there with fighters and they work for you', false, true),
  lairs: on('wild', 'Lairs', 'Great beasts guard treasures found nowhere else. They come back stronger', false, true),
  wildlife: on('wild', 'Deer in the woods', 'They run when somebody comes near', false, true),
  veterans: on('people', 'Soldiers make a name', 'A soldier who becomes a Master gets a name, and you hear of his end', false, true),
  generals: on('people', 'Hired heroes lead armies', 'Soldiers near a hero their empire pays hit harder and take less', false, true),
  pace: on('people', 'Armies grow with their empire', 'Every age makes soldiers and towers stronger, older kinds most of all. Weapons research adds a share of the damage and cuts through armor. With up to four empires the population limit grows by 2 an age from the Dark age on', false, true),
  refit: on('people', 'New gear for old soldiers', 'Soldiers at home can become the next kind for the difference in price', false, true),

  xp: num('heroes', 'Experience', '', 100, 25, 400, 25, '%'),
  lives: num('heroes', 'Lives', '', 10, 1, 50, 1),
  bagSize: num('heroes', 'Places in the bag', 'A Storage Crate holds as many', 6, 6, 24, 6, '', 18),
  stacks: on('heroes', 'Materials stack', 'Wood, rock, herbs and the rest lie in one place, potions too. In return, carried materials no longer make a hero stronger', false, true),
  autoPick: on('heroes', 'Pick up by walking past', 'Heroes take what lies near them. What you lay down yourself stays', false, true),
  crateCraft: on('heroes', 'Make things from the crate', 'Materials in a Storage Crate close by count as if you carried them', false, true),
  talents: on('heroes', 'Talents', 'One of three at levels 5, 10, 15, 20, 30, 40 and 50', false, true),
  companions: on('heroes', 'Companions and riding', 'A hawk, a wolf or a bear at your side, and something to ride', false, true),
  bounties: on('heroes', 'Bounties', 'Three small jobs at a time, for trade points and experience', false, true),
  offers: on('heroes', 'Quests ask first', 'You read what a quest wants and pays, and say yes or no. Otherwise it begins as soon as you walk up', false, true),
  tradeIn: on('heroes', 'Trade in old gear', 'Buying better gear sells the old piece in the same step', false, true),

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
// Ready-made matches: a mode is only a set of knobs, so everything can still be changed afterwards. Keys not named go back to the edition's own.
const WAYS = { wonder: 0, hill: 0, crowns: 0, survive: 0, reign: 0, lords: 0, sink: 0, score: 0, regicide: false };
export const MODES = {
  war: { name: 'The long war', what: 'Kill the Emperor, or hold a Wonder', knobs: {} },
  outlast: { name: 'Last stand', what: 'Stand for an hour. He comes faster and grows quickly', knobs: { ...WAYS, survive: 60, peace: 5, raidGap: 100, growth: 125 } },
  hill: { name: 'King of the hill', what: 'Hold the centre for 15 minutes', knobs: { ...WAYS, hill: 15 } },
  crowns: { name: 'Crown hunt', what: 'Carry five lost crowns home', knobs: { ...WAYS, crowns: 5 } },
  kings: { name: 'Kings', what: 'Every empire has a king. Keep yours alive', knobs: { regicide: true } },
  race: { name: 'Two-hour race', what: 'The best score after two hours wins', knobs: { ...WAYS, score: 120, income: 150 } },
  rush: { name: 'Short war', what: 'A full chest, the Bronze age, little peace', knobs: { gold: 5000, wood: 30000, food: 60000, workers: 12, peace: 4, ageStart: 5, ageCost: 75, buildSpeed: 150, trainSpeed: 150 } },
  storms: { name: 'Wild weather', what: 'Every event at its worst, and often', knobs: { newsGap: 60, storm: 4, meteors: 4, quake: 4, cold: 4, drought: 4, fog: 4, horde: 4, darkMoon: 4 } },
  calm: { name: 'Peaceful building', what: 'No raids, no bad luck. Build as long as you like', knobs: { ...WAYS, pirates: 0, rift: 0, locusts: 0, armySize: 50, raidGap: 400, growth: 0, greatArmy: false, peace: 60, storm: 0, meteors: 0, quake: 0, cold: 0, drought: 0, fog: 0, bandits: 0, horde: 0, darkMoon: 0, plague: 0, rats: 0, fires: 0, rebelCamps: 0, obelisk: 0 } },
};
export const modeOf = (edition, knobs) => Object.keys(MODES).find(m => JSON.stringify(Object.entries(cleanKnobs(edition, MODES[m].knobs)).sort()) === JSON.stringify(Object.entries(knobs ?? {}).sort()));
export const endsSomehow = (rule, emperor, pvp) => emperor || pvp || rule.wonder || rule.hill || rule.crowns || rule.survive || rule.score || rule.reign || rule.lords || rule.sink;
export const baseOf = (edition, k) => edition === 'enhanced' ? KNOBS[k].e : KNOBS[k].c;
// Only known knobs, in range, on a step, and only where they differ from the edition
export function cleanKnobs(edition, got) {
  const out = {}; if (!got || typeof got !== 'object') return out; for (const k of Object.keys(KNOBS)) { if (!Object.hasOwn(got, k)) continue; const d = KNOBS[k]; let v = got[k]; if (d.kind === 'switch') { if (typeof v !== 'boolean') continue; } else { if (d.kind === 'level' && typeof v === 'boolean') v = v ? 2 : 0;   // they were switches once; saves remember
       if (!Number.isFinite(v)) continue; v = Math.max(d.lo, Math.min(d.hi, d.lo + Math.round((v - d.lo) / d.step) * d.step)); } if (v !== baseOf(edition, k)) out[k] = v; }
  return out;
}
// The numbers a match runs on. No edition (matches saved before there were any, tests): Classic.
export function rulesOf(options = {}) { const edition = options.edition === 'enhanced' ? 'enhanced' : 'classic', own = cleanKnobs(edition, options.knobs), r = {}; for (const k of Object.keys(KNOBS)) r[k] = own[k] ?? baseOf(edition, k); return r; }
export const cheatsIn = knobs => Object.keys(knobs ?? {}).filter(k => KNOBS[k]?.cheat);
// "Classic", "Classic, modified": modified means a rule was changed, cheats are told apart
export const editionName = (edition, knobs) => EDITIONS[edition === 'enhanced' ? 'enhanced' : 'classic'].name + (Object.keys(knobs ?? {}).some(k => !KNOBS[k]?.cheat) ? ', modified' : '');
export const showKnob = (k, v) => !v && (k === 'marches' || KNOBS[k].group === 'goals') ? k === 'marches' ? 'Never' : 'Off' : KNOBS[k].kind === 'level' ? LEVELS[v] : KNOBS[k].kind === 'switch' ? v ? 'On' : 'Off' : v.toLocaleString('en-US') + (KNOBS[k].unit === '%' ? '%' : KNOBS[k].unit ? ' ' + KNOBS[k].unit : '');
// The unit tables for this match: cheaper, faster. Untouched rules give the same table back.
export function tuneUnits(units, r) {
  units = grow(units, r); if (r.homeHealth > 100) { units = { ...units }; for (const k of ['hut-site', 'hut', 'small-house', 'house', 'large-house', 'apartment', 'villa', 'mansion']) units[k] = { ...units[k], hp: Math.round(units[k].hp * r.homeHealth / 100) }; } if (!r.free && !r.quick && r.buildSpeed === 100 && r.trainSpeed === 100) return units; const out = {}; for (const [k, d] of Object.entries(units)) { const t = d.time ?? (d.building ? 5 : 10); out[k] = { ...d, ...(r.free ? { gold: 0, wood: 0 } : {}), time: r.quick ? .1 : Math.round(t * 1000 / (d.building ? r.buildSpeed : r.trainSpeed)) / 10 }; } return out;
}
export const ageCost = (r, cost) => cost && (r.free ? [0, 0] : r.ageCost === 100 ? cost : cost.map(v => Math.round(v * r.ageCost / 1000) * 10));
