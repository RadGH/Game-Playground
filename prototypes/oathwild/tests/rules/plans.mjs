// Level 1-10 plans for every class reachable in round 1 (class ids, one per character level).
const rep = (c, n) => Array(n).fill(c);
export const PLANS = {
  warrior: rep('warrior', 10), ranger: rep('ranger', 10), rogue: rep('rogue', 10), mage: rep('mage', 10),
  cleric: rep('cleric', 10), druid: rep('druid', 10), bard: rep('bard', 10), shaman: rep('shaman', 10),
  paladin: [...rep('warrior', 3), 'cleric', ...rep('paladin', 6)],
  spellblade: [...rep('warrior', 2), ...rep('mage', 2), ...rep('spellblade', 6)],
  warlock: [...rep('mage', 3), ...rep('warlock', 7)],
  wayfarer: [...rep('rogue', 2), ...rep('druid', 2), ...rep('wayfarer', 6)],
  pyromancer: [...rep('mage', 3), ...rep('pyromancer', 7)],
  stormcaller: [...rep('mage', 2), ...rep('shaman', 2), ...rep('stormcaller', 6)],
  necromancer: [...rep('mage', 2), ...rep('necromancer', 8)],
  witch_hunter: [...rep('ranger', 2), 'cleric', ...rep('witch_hunter', 7)],
  duelist: [...rep('warrior', 2), ...rep('rogue', 2), ...rep('duelist', 5), 'warrior'],
  shadowdancer: [...rep('rogue', 4), ...rep('shadowdancer', 5), 'rogue'],
  spellfletcher: [...rep('ranger', 3), ...rep('mage', 2), ...rep('spellfletcher', 5)],
  bladesworn: [...rep('warrior', 4), ...rep('bladesworn', 5), 'warrior'],
  wrathborn: [...rep('warrior', 3), ...rep('wrathborn', 5), 'warrior', 'warrior'],
  gravecutter: [...rep('rogue', 3), ...rep('gravecutter', 5), 'rogue', 'rogue'],
};
/** Use-skills a plan needs raised before its class opens. */
export const PLAN_SKILLS = { shadowdancer: { sneak: 30 }, gravecutter: { sneak: 25 } };
/** A few more multiclass mixes (and one five-class spread, for the comparison report). */
export const MIXES = {
  'warrior 5 / cleric 5': [...rep('warrior', 5), ...rep('cleric', 5)],
  'mage 6 / rogue 4': [...rep('mage', 6), ...rep('rogue', 4)],
  'ranger 4 / druid 3 / shaman 3': [...rep('ranger', 4), ...rep('druid', 3), ...rep('shaman', 3)],
  'five-class spread': ['warrior', 'warrior', 'rogue', 'rogue', 'mage', 'mage', 'cleric', 'cleric', 'ranger', 'ranger'],
};
