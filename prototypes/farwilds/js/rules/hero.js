// Far Wilds — a hero: Oathwild's character record (createCharacter: attributes, background, starting kit, use-skills),
// any of the 27 classes, with the class's loadout (data/loadouts.json) learned from the start and levels with no cap.
// Pure. The ONE reader of data/loadouts.json.
//
//   heroClasses(rules, D)                          → [{ id, name, role, blurb, tier, loadout }] all 27, Oathwild's order
//   loadoutOf(D, cls)                              → the class's row (finisher, tap, hold, ult, dodge, starter)
//   loadoutSpells(D, cls)                          → the spell ids the loadout casts (no repeats)
//   spellNodeOf(rules, cls, spell)                 → the class tree node that teaches it (rank 1), or null
//   createHero(rules, D, { cls, name, look }, rng) → char
//   gainXp(rules, char, n)                         → { added, levels: [level…] }  every level taken at once
//   learnLoadout(rules, D, char)                   the loadout's spells known (old saves, a class change later)
import { createCharacter, addXp, pendingLevels, levelCap } from '../../../oathwild/js/rules/levels.js';
import { classDef, classIds, grantFree, nodeKey } from '../../../oathwild/js/rules/classes.js';
import { suggestedSpread, attrPointsLeft, spendAttrPoint } from '../../../oathwild/js/rules/attributes.js';
import { finishCaster } from '../../../oathwild/js/rules/casters.js';

export const SLOTS = ['finisher', 'tap', 'hold', 'ult'];

export function loadoutOf(D, cls) {
  const L = D.loadouts.classes[cls];
  if (!L) throw new Error(`far wilds: no loadout for ${cls}`);
  return L;
}
export function loadoutSpells(D, cls) {
  const L = loadoutOf(D, cls);
  return [...new Set(SLOTS.map(s => L[s]).filter(Boolean))];
}
export function spellNodeOf(rules, cls, spell) {
  return classDef(rules, cls)?.nodes.find(n => n.kind === 'spell' && n.spell === spell && !n.rank) || null;
}

/** A class's blurb as Far Wilds shows it: Oathwild's notes about its own unlock rules left out ("(Opens after …)"). */
export const cleanBlurb = b => String(b || '').replace(/\s*\((Opens|Unlocks)[^)]*\)/gi, '').trim();

export function heroClasses(rules, D) {
  return classIds(rules).filter(c => D.loadouts.classes[c]).map(c => {
    const d = classDef(rules, c);
    return { id: c, name: d.name, role: d.role, blurb: cleanBlurb(d.blurb), tier: d.tier || 'base', primary: d.primary || [], loadout: loadoutOf(D, c) };
  });
}

/**
 * C4 (owner report: the talent screen said "-1 points to spend"): the loadout's four spells are GIVEN (learnLoadout puts
 * their tree nodes at rank 1 whatever the level — a warrior has Earthquake, a level-10 node, at level 1), but Oathwild
 * counts a node's first rank as spent unless the node is free: 3 spent of 2 earned at level 1. In memory only, every
 * class's loadout nodes are free (their first rank costs nothing; a second rank costs as before). Safe to run twice.
 */
export function freeLoadoutNodes(rules, D) {
  for (const cls of Object.keys(rules.data.classes.classes)) {
    const def = classDef(rules, cls); if (!def?.nodes) continue;
    const want = new Set(loadoutSpells(D, cls).map(s => spellNodeOf(rules, cls, s)?.id).filter(Boolean));
    if (want.size) def.nodes = def.nodes.map(n => (want.has(n.id) && !n.free ? { ...n, free: true, fwGiven: true } : n));
  }
}

export function learnLoadout(rules, D, char) {
  const cls = char.fw.cls;
  for (const spell of loadoutSpells(D, cls)) {
    const n = spellNodeOf(rules, cls, spell);
    if (n) char.nodes[nodeKey(cls, n.id)] = Math.max(1, char.nodes[nodeKey(cls, n.id)] || 0);
  }
  const L = loadoutOf(D, cls);
  char.bar = [L.tap, L.hold, L.finisher, L.ult];
}

export function createHero(rules, D, { cls, name = 'Wanderer', look = null, id = 'hero' }, rng) {
  const def = classDef(rules, cls);
  if (!def) throw new Error(`far wilds: no class ${cls}`);
  const attributes = suggestedSpread(rules, def.primary || []);
  const r = createCharacter(rules, { id, name, look, background: 'militia', attributes, cls }, rng);
  if (!r.ok) throw new Error(r.why);
  const char = r.char;
  // a class Oathwild opens by play has no starting kit of its own: the loadout's (bases it is trained for)
  if (!def.starter?.length) {
    for (const baseKey of loadoutOf(D, cls).starter || []) {
      const item = rules.rpg.loot.generate(baseKey, 'normal', 'medium', { rng, ilvl: 1, level: 1, raw: true });
      if (!item) continue;
      finishCaster(rules, item, { starter: true });
      const slot = item.type === 'weapon' ? (char.gear.weapon ? 'offhand' : 'weapon') : item.slot;
      if (!char.gear[slot]) char.gear[slot] = item; else char.bag.push(item);
    }
  }
  char.fw = { cls, ult: 0, played: 0 };
  learnLoadout(rules, D, char);
  return char;
}

/** A waiting attribute point goes on the class's primary attributes in turn (F0 has no attribute screen). */
function autoAttr(rules, char) {
  const prim = classDef(rules, char.fw.cls)?.primary || ['str'];
  for (let g = 0; g < 20 && attrPointsLeft(rules, char) > 0; g++) {
    if (!spendAttrPoint(rules, char, prim[g % prim.length]).ok) break;
  }
}

/** XP in; every level it earns goes into the hero's class at once (health, mana and Oathwild's free trainings grow). */
export function gainXp(rules, char, n) {
  const res = addXp(rules, char, n);
  const levels = [];
  const cls = char.fw.cls;
  while (pendingLevels(rules, char) > 0 && char.level < levelCap(rules)) {
    char.classLevels[cls] = (char.classLevels[cls] || 0) + 1;
    char.level = Object.values(char.classLevels).reduce((s, v) => s + v, 0);
    grantFree(rules, char, cls);
    autoAttr(rules, char);
    levels.push(char.level);
  }
  return { added: res.added, levels };
}

/** The trainer group a class belongs to (data/loadouts.json groups: combat, magic, faith). */
export function groupOf(D, cls) {
  for (const [id, g] of Object.entries(D.loadouts.groups)) if (!id.startsWith('_') && g.classes.includes(cls)) return { id, name: g.name };
  return null;
}
/** The classes by group, in the group's own order: [{ id, name, classes: [heroClasses rows] }]. */
export function classGroups(rules, D) {
  const all = new Map(heroClasses(rules, D).map(c => [c.id, c]));
  return Object.entries(D.loadouts.groups).filter(([id]) => !id.startsWith('_')).map(([id, g]) => ({ id, name: g.name, classes: g.classes.map(c => all.get(c)).filter(Boolean) }));
}
