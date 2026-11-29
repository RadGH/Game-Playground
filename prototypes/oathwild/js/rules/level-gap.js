// Oathwild — the level gap in a fight (owner report #184, 2026-11-29: "Wraith knight is too strong. Higher level enemies
// scale so much. Lv 6 vs lv 8 and i'm reduced to like 2 damage a hit. It's unfair, too far").
//
// A monster's armour and magic resistance grow with its HEALTH curve (farholdEnemies.perLevel 1.316 a level), and its
// blows with dmgPerLevel (1.13) — so two levels above you it shrugged off ~30% more of every hit (and, with 73% more
// health, took 2.4x as many hits), while each of its blows landed 28% harder. The gap now costs a small, capped share
// instead (data/combat.json `levelGap`): each level a monster stands above you, your hits on it lose `perLevel`
// (8%) and its hits on you gain `perLevel`, both at most `max` (25%). Its armour and resistance are read as if it
// stood at your level, and its blows as if struck at your level, before that share. A monster at or below your level
// is untouched (lower levels already get easier on their own). Pure; js/rules/combat.js `hit` calls it.
//
//   gapOf(rules, attacker, target)          → levels the monster stands above the hero (0 when not a hero/monster pair)
//   heroHitsMonster(rules, hero, monster)   → { mult, armor, magicResist } to use for this one strike (or null: no gap)
//   monsterHitsHero(rules, monster, hero)   → x on the monster's blow (1 when no gap)
const G = rules => rules.data.combat.levelGap || { perLevel: 0.08, max: 0.25 };
const growth = rules => rules.data.combat.farholdEnemies || {};
const isMonster = u => u && u.kind === 'monster' && !u.equipment && Number.isFinite(u.level);
const isHero = u => u && u.kind === 'player' && Number.isFinite(u.level);

export function gapOf(rules, a, b) {
  const [hero, mon] = isHero(a) && isMonster(b) ? [a, b] : isMonster(a) && isHero(b) ? [b, a] : [null, null];
  if (!hero) return 0;
  return Math.max(0, Math.round(mon.level) - Math.round(hero.level));
}

/** The capped share: 1 - perLevel x gap, never below 1 - max (and the mirror for the monster's blows). */
export function gapShare(rules, gap) {
  const g = G(rules);
  return Math.min(g.max, Math.max(0, gap) * g.perLevel);
}

export function heroHitsMonster(rules, hero, mon) {
  const gap = gapOf(rules, hero, mon);
  if (!gap) return null;
  const back = Math.pow(growth(rules).perLevel ?? 1.13, -gap);   // its armour as at the hero's level
  return { mult: 1 - gapShare(rules, gap), armor: Math.round((mon.armor || 0) * back), magicResist: Math.round((mon.magicResist || 0) * back) };
}

export function monsterHitsHero(rules, mon, hero) {
  const gap = gapOf(rules, mon, hero);
  if (!gap) return 1;
  const E = growth(rules);
  const back = Math.pow(E.dmgPerLevel ?? E.perLevel ?? 1.09, -gap);   // its blow as at the hero's level
  return back * (1 + gapShare(rules, gap));
}
