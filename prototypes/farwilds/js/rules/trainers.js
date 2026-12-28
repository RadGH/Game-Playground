// Far Wilds — trainers, class switching, talents and the loadout (F1). Pure.
//
// Three kinds of trainer only (owner 2026-12-28: "generalize them into magic trainers, faith trainers, combat
// trainers"): each teaches its group of classes (data/loadouts.json groups). At a trainer a hero can:
//   * switch class — the level carries over (the new class gets the hero's whole level), each class keeps its own
//     talents for when you come back to it (char.fw.trees), worn gear the new class cannot use goes to the bag and a
//     class with no weapon it can hold gets its starting kit once;
//   * see any class's spells and talents (Oathwild's talent nodes, described by Oathwild's describe.js);
//   * spend talent points in the class they are (Oathwild's buyNode: every level gives its points), or forget them.
// The loadout: which of the class's OWN known spells sit on finisher / tap / hold / ultimate — changed only in a town or
// at a waystone (`place`).
//
//   trainerKinds(D)                             → [{ id, name, classes }]  (combat, magic, faith)
//   trainerOf(D, cls)                           → 'combat' | 'magic' | 'faith' | null
//   knownClasses(char)                          → class ids this hero has been
//   switchClass(rules, D, char, cls, { locked, rng }) → { ok, why, moved: [items to bag], kit: [items given] }
//   talentRows(rules, char, cls)                → [{ id, kind, name, level, have, max, cost, state, why, spell }]
//   buyTalent(rules, char, nodeId)              → { ok, why }    (the class the hero is now)
//   forgetTalents(rules, D, char)               → points back (free nodes and the loadout's spells stay)
//   effectiveLoadout(rules, D, char)            → { finisher, tap, hold, ult, dodge, … } (the hero's choices over the data's)
//   loadoutChoices(rules, D, char)              → spell ids the hero may put in a slot (known spells of this class)
//   setLoadoutSlot(rules, D, char, slot, spell, place) → { ok, why }
//   loadoutPlaceRefusal(place)                  → null when the loadout may change here (town / waystone)
import { classDef, nodeKey, nodeOf, buyNode, nodeRefusal, grantFree, nodeMaxRank, nodeName, pointsLeft, castRow } from '../../../oathwild/js/rules/classes.js';
import { applyCrafted } from './spellcraft.js';
import { finishCaster } from '../../../oathwild/js/rules/casters.js';
import { canWear } from '../../../oathwild/js/rules/proficiency.js';
import { slotFor } from '../../../oathwild/js/game/gear.js';
import { loadoutOf, learnLoadout, SLOTS } from './hero.js';

export function trainerKinds(D) {
  return Object.entries(D.loadouts.groups).filter(([id]) => !id.startsWith('_')).map(([id, g]) => ({ id, name: g.name, classes: [...g.classes] }));
}
export function trainerOf(D, cls) {
  for (const t of trainerKinds(D)) if (t.classes.includes(cls)) return t.id;
  return null;
}
export const knownClasses = char => [...new Set([char.fw.cls, ...(char.fw.known || [])])];

const wears = (rules, char, it) => { try { return canWear(rules, char, it, { slot: slotFor(it, char) }).ok; } catch { return false; } };

/** The class's starting kit (Oathwild's `starter`, else the loadout's), made fresh at item level 1. */
export function starterKit(rules, D, cls, rng) {
  const keys = classDef(rules, cls)?.starter?.length ? classDef(rules, cls).starter : (loadoutOf(D, cls).starter || []);
  const out = [];
  for (const baseKey of keys) {
    const item = rules.rpg.loot.generate(baseKey, 'normal', 'medium', { rng, ilvl: 1, level: 1, raw: true });
    if (!item) continue;
    finishCaster(rules, item, { starter: true });
    out.push(item);
  }
  return out;
}

export function switchClass(rules, D, char, cls, { locked = null, rng = Math.random } = {}) {
  const def = classDef(rules, cls);
  if (!def || !D.loadouts.classes[cls]) return { ok: false, why: 'There is no such class.' };
  if (cls === char.fw.cls) return { ok: false, why: `You are already a ${def.name}.` };
  if (locked) return { ok: false, why: locked };
  const fw = char.fw;
  fw.trees ||= {};
  // this class's talents are kept for when the hero comes back to it
  fw.trees[fw.cls] = { ...(char.nodes || {}) };
  char.nodes = { ...(fw.trees[cls] || {}) };
  char.classLevels = { [cls]: char.level };
  fw.known = [...new Set([...(fw.known || [fw.cls]), cls])];
  fw.cls = cls;
  fw.ult = 0;
  grantFree(rules, char, cls);
  if (D.spellcraft) applyCrafted(rules, D, char);      // F5: crafted spells go with you into every class
  learnLoadout(rules, D, char);
  char.bar = [...new Set(SLOTS.map(s => effectiveLoadout(rules, D, char)[s]))];
  // gear the new class cannot use goes to the bag
  const moved = [];
  for (const [slot, it] of Object.entries(char.gear || {})) {
    if (!it || wears(rules, char, it)) continue;
    char.gear[slot] = null; (char.bag ||= []).push(it); moved.push(it);
  }
  // no weapon it can hold: its starting kit, once per class
  const kit = [];
  fw.kits ||= {};
  if (!char.gear.weapon && !fw.kits[cls]) {
    fw.kits[cls] = true;
    for (const it of starterKit(rules, D, cls, rng)) {
      const slot = it.type === 'weapon' ? (char.gear.weapon ? 'offhand' : 'weapon') : slotFor(it, char);
      if (!char.gear[slot] && wears(rules, char, it)) char.gear[slot] = it; else (char.bag ||= []).push(it);
      kit.push(it);
    }
  }
  return { ok: true, why: null, moved, kit };
}

const KIND_ORDER = { spell: 0, passive: 1, mod: 2, prof: 3 };
/** Every node of a class's tree, as the trainer shows it. state: owned | open | locked | preview (not this class). */
export function talentRows(rules, char, cls) {
  const def = classDef(rules, cls); if (!def) return [];
  const mine = cls === char.fw.cls;
  // (F5: the crafted-spell slots' hidden nodes are never shown: js/rules/spellcraft.js)
  return def.nodes.filter(n => !n.fwHidden && (!(n.kind === 'spell' && n.rank > 1) || mine)).map(n => {
    const have = mine ? (char.nodes?.[nodeKey(cls, n.id)] || 0) : 0, max = nodeMaxRank(rules, n);
    const why = mine && have < max ? nodeRefusal(rules, char, cls, n.id) : null;
    return { id: n.id, kind: n.kind, name: nodeName(rules, n), level: n.level, have, max, cost: n.cost || 1, free: !!n.free, spell: n.spell || null,
      state: !mine ? 'preview' : have >= max ? 'owned' : why ? 'locked' : 'open', why };
  }).sort((a, b) => a.level - b.level || (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9));
}

export function buyTalent(rules, char, nodeId) {
  const r = buyNode(rules, char, char.fw.cls, nodeId);
  if (r.ok) char.fw.talents = (char.fw.talents || 0) + 1;
  return r;
}

/** Every bought node of the class the hero is now back; free nodes and the loadout's own spells stay. → points back. */
export function forgetTalents(rules, D, char) {
  const before = pointsLeft(rules, char, char.fw.cls);
  char.nodes = {};
  grantFree(rules, char, char.fw.cls);
  if (D.spellcraft) applyCrafted(rules, D, char);
  learnLoadout(rules, D, char);
  const keep = char.fw.loadouts?.[char.fw.cls];
  if (keep) for (const s of SLOTS) if (keep[s] && !castRow(rules, char, keep[s])) delete keep[s];
  return pointsLeft(rules, char, char.fw.cls) - before;
}

/** The spells this hero may put in a loadout slot: the class's own spells it knows (not shape-changes). */
export function loadoutChoices(rules, D, char) {
  const cls = char.fw.cls, def = classDef(rules, cls);
  const out = [];
  for (const n of def?.nodes || []) {
    if (n.kind !== 'spell' || n.rank > 1 || out.includes(n.spell)) continue;
    if (!(char.nodes?.[nodeKey(cls, n.id)] > 0)) continue;
    const base = rules.spells[n.spell]?.base;
    if (!base || base.form || base.formOnly || base.passive) continue;
    out.push(n.spell);
  }
  return out;
}

export function effectiveLoadout(rules, D, char) {
  const L = loadoutOf(D, char.fw.cls), mine = char.fw.loadouts?.[char.fw.cls] || {};
  const out = { ...L };
  for (const s of SLOTS) if (mine[s] && (!rules || castRow(rules, char, mine[s]))) out[s] = mine[s];
  return out;
}

export function loadoutPlaceRefusal(place) {
  return place === 'town' || place === 'waystone' ? null : 'You can change your spells in a town or at a waystone.';
}

export function setLoadoutSlot(rules, D, char, slot, spell, place) {
  if (!SLOTS.includes(slot)) return { ok: false, why: 'There is no such button.' };
  const where = loadoutPlaceRefusal(place); if (where) return { ok: false, why: where };
  if (!loadoutChoices(rules, D, char).includes(spell)) return { ok: false, why: `${rules.spells[spell]?.base?.name || 'That spell'} is not one of your ${classDef(rules, char.fw.cls)?.name || ''} spells.` };
  const fw = char.fw;
  fw.loadouts ||= {};
  fw.loadouts[fw.cls] = { ...(fw.loadouts[fw.cls] || {}), [slot]: spell };
  char.bar = [...new Set(SLOTS.map(s => effectiveLoadout(rules, D, char)[s]))];
  return { ok: true, why: null };
}

export { nodeOf };
