// Far Wilds — what a beaten monster drops for the hero. Oathwild's loot rolls it (its tables, gold, rarities, item
// maker, uniques: js/rules/loot.js rollShare) at the monster's own level, so far monsters drop far stronger gear — and a
// piece keeps its numbers wherever it is worn (owner: "loot keeps its power everywhere"). Far Wilds adds one thing: a
// share of the rolls is steered toward gear the hero's class can wear (re-rolled up to twice when it can't). Trophies
// (Oathwild's sellable parts) are left out until towns buy them (F1). Pure.
//
//   rollLoot(rules, char, { level, table, family, monster, name, rng, steer }) → { gold, items }
//   wearable(rules, char, item)                                               → true when the hero can wear it now
import { rollShare } from '../../../oathwild/js/rules/loot.js';
import { canWear } from '../../../oathwild/js/rules/proficiency.js';
import { slotFor } from '../../../oathwild/js/game/gear.js';

export function wearable(rules, char, item) {
  try { return canWear(rules, char, item, { slot: slotFor(item, char) }).ok; } catch { return false; }
}
const gearOnly = items => items.filter(it => it && it.type !== 'trophy' && it.type !== 'quest');

export function rollLoot(rules, char, { level = 1, table = 'beast', family = null, monster = null, name = null, rng, steer = 0.55 }) {
  const roll = () => rollShare(rules, table, Math.max(1, Math.round(level)), rng, { family, monster, name });
  const first = roll();
  let items = gearOnly(first.items);
  if (items.length && char && rng() < steer) {
    for (let k = 0; k < 2 && !items.some(it => wearable(rules, char, it)); k++) {
      const again = gearOnly(roll().items);
      if (again.length) items = again;
    }
  }
  return { gold: first.gold, items };
}
