// Deepmark — a hero: Oathwild's character record (createCharacter: attributes, background, starter kit, use-skills)
// with Deepmark's class, ranked skills and level rules on top. Pure.
//
//   createHero(rules, D, { cls, name, look, id }, rng)  → char        one class for life (no multiclass in Deepmark)
//   gainXp(rules, D, char, n)                         → { added, levels: [{ level, slots, points }] } levels taken at once
//   heroClasses(rules, D)                             → the classes a new hero may pick ([{ id, name, role, blurb, starter }])
import { createCharacter, addXp, pendingLevels, levelCap } from '../../../oathwild/js/rules/levels.js';
import { classDef, grantFree } from '../../../oathwild/js/rules/classes.js';
import { suggestedSpread, attrPointsLeft, spendAttrPoint } from '../../../oathwild/js/rules/attributes.js';
import { startSkills, syncKnown, starterOf } from './ranks.js';
import { openedAt } from './slots.js';

export const CLASS_ORDER = ['warrior', 'ranger', 'rogue', 'mage', 'cleric', 'druid', 'bard', 'shaman'];

export function heroClasses(rules, D) {
  return CLASS_ORDER.filter(c => D.trees.classes[c] && classDef(rules, c)).map(c => {
    const d = classDef(rules, c);
    return { id: c, name: d.name, role: d.role, blurb: d.blurb, starter: starterOf(D, c), primary: d.primary || [] };
  });
}

export function createHero(rules, D, { cls, name = 'Hero', look = null, id = 'hero' }, rng) {
  const def = classDef(rules, cls);
  if (!def) throw new Error(`deepmark: no class ${cls}`);
  const attributes = suggestedSpread(rules, def.primary || []);
  const r = createCharacter(rules, { id, name, look, background: 'militia', attributes, cls }, rng);
  if (!r.ok) throw new Error(r.why);
  const char = r.char;
  char.bar = [];                       // Deepmark's ranks decide the bar (syncKnown)
  startSkills(rules, D, char, cls);
  char.dm.zone = null;
  return char;
}

/** Spend a waiting attribute point on the class's first primary attribute — only for a hero saved with attrsByHand false
 *  (round D3: the character sheet spends them by hand; a new hero and every old save keep their points for the sheet). */
function autoAttr(rules, char) {
  const prim = classDef(rules, char.dm.cls)?.primary || ['str'];
  for (let g = 0; g < 10 && attrPointsLeft(rules, char) > 0; g++) {
    const k = prim[g % prim.length];
    if (!spendAttrPoint(rules, char, k).ok) break;
  }
}

/**
 * XP in; every level it earns is taken at once into the hero's one class (Deepmark heroes don't pick a class each
 * level): class depth for health / mana growth and Oathwild's free trainings, a skill point (ranks.js counts them
 * from the level), the attribute point when one is earned, and the slots that open.
 */
export function gainXp(rules, D, char, n) {
  const res = addXp(rules, char, n);
  const levels = [];
  const cls = char.dm.cls;
  while (pendingLevels(rules, char) > 0 && char.level < levelCap(rules)) {
    char.classLevels[cls] = (char.classLevels[cls] || 0) + 1;
    char.level = Object.values(char.classLevels).reduce((s, v) => s + v, 0);
    grantFree(rules, char, cls);
    syncKnown(rules, D, char);
    if (char.dm.attrsByHand === false) autoAttr(rules, char);
    levels.push({ level: char.level, slots: openedAt(D, char.level), points: D.ranks.pointsPerLevel });
  }
  return { added: res.added, levels };
}
