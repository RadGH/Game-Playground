// Oathwild — classes as masteries: unlocks, class points, single-rank nodes, modifiers. Pure.
// The ONE reader of data/classes.json. (Rules in its _doc; plain-language version in docs/RULES.md.)
//
// Tree rules (owner 2026-11-26): no paths / subclasses; a spell node is ONE rank (one icon = one buy); a spell's higher
// ranks are their own nodes deeper in the tree (`rank: 2`, `needs: [the rank before]`); `needs` = node ids that must
// be owned first; each weapon and armour training is its own node. Saved characters from the old ranked trees are
// cleaned on load (cleanNodes): unknown nodes go, ranks are capped, the points come back.
//
// D8 (owner 2026-11-29: "add synergies and passives to the class system, and passive points, like Diablo 2's skill
// tree. I have so many points remaining but it isn't worth spending them"):
//   - trainings are FREE: every `prof` node is `free` (tools/build-trees.mjs) and simply unlocks at its level;
//   - RANKED passives: a passive with `maxRank` (2-5) takes one point a rank, its `mods` are PER RANK, and rank r opens
//     at class level `level + r - 1` (rankCapAt — Diablo 2's "one rank a level");
//   - SYNERGIES: a spell node's `synergy: { nodeId: pct }` adds pct% to that spell per point in each listed node (a
//     passive's ranks, or how many of a spell's rank nodes are owned) — synergyOf, folded into castRow's classPower;
//   - one free respec for every hero saved before this (TREE_VERSION, char.treeVer, char.respecNotice).
//
// Character fields this module reads and writes (ARCH.md "Character record"):
//   classLevels { cls: n }    classOrder [cls…] (the order classes were first taken)
//   nodes { 'cls/node': 1 }   bar [spellId…]   (paths: gone — cleanNodes clears it)
//
//   classDef(rules, cls) / classIds(rules) / maxClassLevel(rules, cls)
//   classRefusal(rules, char, cls, { flags })   null or why this class cannot be levelled now (player words)
//   pointsLeft(rules, char, cls) / pointsEarned / pointsSpent
//   nodeRefusal(rules, char, cls, nodeId)       null or why the next rank of a node cannot be bought
//   classOutlook(rules, cls)                    { weapons, armour, spells } over the whole tree, by opening level
//   trainedElsewhere(rules, char, cls, node)    a training node already given by another class / a talent: its source
//                                                name ('Mage'), else null — shown owned, never bought twice (#154)
//   buyNode(rules, char, cls, nodeId)           { ok, why }
//   cleanNodes(rules, char)                     old saves → the current trees (safe to run more than once)
//   grantFree(rules, char, cls)                 gives every free node the class level has reached
//   rankCapAt(rules, cls, node, classLevel)     highest rank a class level allows
//   spellSources(rules, char)                   { spellId: { cls, node, rank } } (the best source wins)
//   castRow(rules, char, spellId)               the row a cast uses (rank + modifiers + class power)
//   passiveMods(rules, char)                    [{ source, mods }] for the sheet
//   classProfs(rules, char)                     { prof: [source names] }
//   refundPoints(rules, char)                   respec: every bought rank back, paths cleared
//   synergyOf(rules, char, spellId, cls)        { mult, pct, parts: [{ id, name, per, points }] } (D8)
//   nodePoints(rules, char, cls, nodeId)        points in a node for synergies (passive ranks / a spell's rank nodes)
//   seeRespecNotice(char)                       the one-time respec message was read (server act 'notice-seen')

import { spellRow, maxRankOf } from './spells.js';
import { bonusRanks } from './item-affixes.js';
import { spellPatch } from './item-powers.js';

const C = rules => rules.data.classes;
export const classDef = (rules, cls) => C(rules).classes[cls] || null;
export const classIds = rules => Object.keys(C(rules).classes);
export const classRules = rules => C(rules).rules;
export const maxClassLevel = (rules, cls) => classDef(rules, cls)?.maxLevel || C(rules).rules.maxClassLevel;
export const nodeKey = (cls, id) => `${cls}/${id}`;
export const nodeOf = (rules, cls, id) => classDef(rules, cls)?.nodes.find(n => n.id === id) || null;
export const totalLevel = char => Object.values(char.classLevels || {}).reduce((s, v) => s + v, 0);
export const isSpecialty = (rules, cls) => classDef(rules, cls)?.tier === 'specialty';

/** The trees' version: a hero saved on an older one gets every point back once (cleanNodes; D8 2026-11-29 = 2). */
export const TREE_VERSION = 2;

/** A spell / training / modifier is one rank (owner 2026-11-26: "each icon is a single rank"); a ranked passive has
 *  `maxRank` ranks (D8). */
export function nodeMaxRank(rules, node) { return node?.kind === 'passive' && node.maxRank > 1 ? node.maxRank : 1; }
/** The highest rank a class level allows: none below the node's level, then one more rank each class level (D8). */
export function rankCapAt(rules, cls, node, classLevel) {
  if (classLevel < node.level) return 0;
  return Math.min(nodeMaxRank(rules, node), classLevel - node.level + 1);
}
/** The class level rank `r` of a node opens at. */
export const rankLevel = (node, r) => node.level + Math.max(0, r - 1);
/** The class level a node opens at. */
export const levelForRank = (rules, node) => node.level;
/** Ids a node needs owned first: its own `needs`, and for a modifier the spell node it changes. */
export function nodeNeeds(node) {
  const out = [...(node.needs || [])];
  if (node.kind === 'mod' && node.on && !out.includes(node.on)) out.push(node.on);
  return out;
}
const ROMAN = ['', '', ' II', ' III', ' IV', ' V'];
/** "Cleave II" for a spell's rank-2 node. */
export const rankSuffix = r => ROMAN[r] || (r > 1 ? ` ${r}` : '');

// ---------------------------------------------------------------- taking a class

/**
 * Why `char` cannot put a level into `cls` right now, or null. `flags` = world/quest flags the
 * character has found (world-state.js flagsFor); `attrs` = attribute totals from the sheet
 * (sheet.js attrTotals). Requirements are checked against what the character has NOW.
 */
export function classRefusal(rules, char, cls, { flags = [], attrs = null } = {}) {
  const def = classDef(rules, cls);
  if (!def) return 'There is no such class.';
  const have = char.classLevels?.[cls] || 0;
  if (have >= maxClassLevel(rules, cls)) return `${def.name} is already at its highest level (${maxClassLevel(rules, cls)}).`;
  if (have > 0 || def.open) return null;
  const missing = requirementGaps(rules, char, def.requires || {}, { flags, attrs });
  if (def.round > 1) missing.unshift('it opens in a later round');
  return missing.length ? `${def.name} needs ${missing.join(', ')}.` : null;
}

/** Each unmet requirement as a short phrase ("Warrior 3 (you have 1)"). */
export function requirementGaps(rules, char, req, { flags = [], attrs = null, skills = null, talents = null } = {}) {
  const out = [];
  const names = rules.data.attributes.names;
  for (const [c, n] of Object.entries(req.classes || {})) {
    const h = char.classLevels?.[c] || 0;
    if (h < n) out.push(`${classDef(rules, c)?.name || c} ${n} (you have ${h})`);
  }
  const A = attrs || {};
  for (const [k, n] of Object.entries(req.attrs || {})) {
    const h = A[k] ?? char.attributes?.[k] ?? 0;
    if (h < n) out.push(`${names[k]} ${n} (you have ${h})`);
  }
  const S = skills || char.skills || {};
  for (const [k, n] of Object.entries(req.skills || {})) {
    const h = Math.floor(S[k]?.v || 0);
    if (h < n) out.push(`${rules.data.skillsUse.skills[k]?.name || k} ${n} (you have ${h})`);
  }
  const T = talents || char.talents || {};
  for (const t of req.talents || []) if (!T[t]) out.push(`the ${rules.data.talents.talents[t]?.name || t} talent`);
  for (const f of req.flags || []) if (!flags.includes(f)) out.push(flagText(f));
  if (req.characterLevel && (char.level || 1) < req.characterLevel) out.push(`character level ${req.characterLevel}`);
  return out;
}
const FLAG_TEXT = {
  pact_sealed: 'a pact sealed with something in the Thornmere Wilds',
  barrow_tome: 'the tome hidden in the undead barrow',
  gravecutter_contract: 'a Gravecutter contract (someone in the wilds is hiring)',
  broken_sundial: 'the broken sundial',
  seers_pool: "the seer's pool",
  fallen_star: 'a fallen star',
};
export const flagText = f => FLAG_TEXT[f] || 'something still hidden in the world';

/** Classes this character could level right now. */
export function classChoices(rules, char, opts = {}) {
  return classIds(rules).filter(c => !classRefusal(rules, char, c, opts));
}

// ---------------------------------------------------------------- points

export const pointsEarned = (rules, char, cls) => (char.classLevels?.[cls] || 0) * C(rules).rules.pointsPerLevel;
export function pointsSpent(rules, char, cls) {
  let s = 0;
  for (const node of classDef(rules, cls)?.nodes || []) {
    const r = char.nodes?.[nodeKey(cls, node.id)] || 0;
    s += Math.max(0, r - (node.free ? 1 : 0)) * (node.cost || 1);   // a free node's first rank costs nothing
  }
  return s;
}
export const pointsLeft = (rules, char, cls) => pointsEarned(rules, char, cls) - pointsSpent(rules, char, cls);

/** Give every free node the class level has reached (rank 1). Safe to run more than once. */
export function grantFree(rules, char, cls) {
  char.nodes = char.nodes || {};
  const lvl = char.classLevels?.[cls] || 0;
  for (const node of classDef(rules, cls)?.nodes || []) {
    if (!node.free || node.level > lvl) continue;
    const k = nodeKey(cls, node.id);
    if (!char.nodes[k]) char.nodes[k] = 1;
    if (node.kind === 'spell') addToBar(rules, char, node.spell);
  }
}

/** Put a newly learned spell on the first free bar slot. */
export function addToBar(rules, char, spellId) {
  char.bar = char.bar || [];
  if (char.bar.includes(spellId)) return;
  if (char.bar.length < C(rules).rules.barSlots) char.bar.push(spellId);
}

/**
 * A training node (`prof`) whose every training the hero already has from ANOTHER class's training node or a talent:
 * the source's name ("Mage", "Weapon Focus talent"), else null. Live report #154 (2026-11-27): "If you have a staff
 * speciality from another class already, it should be unlocked but disabled so that you don't waste a point". Such a
 * node counts as owned for whatever `needs` it (a mastery), and cannot be bought.
 */
export function trainedElsewhere(rules, char, cls, node) {
  if (node?.kind !== 'prof' || !node.grants?.length) return null;
  if (char.nodes?.[nodeKey(cls, node.id)] > 0) return null;
  let from = null;
  for (const g of node.grants) {
    let src = null;
    for (const [key, rank] of Object.entries(char.nodes || {})) {
      if (!rank) continue;
      const [c, id] = key.split('/');
      if (c === cls) continue;
      const n = nodeOf(rules, c, id);
      if (n?.kind === 'prof' && n.grants?.includes(g)) { src = classDef(rules, c).name; break; }
    }
    if (!src) {
      const TT = rules.data.talents?.talents || {};
      const t = Object.keys(char.talents || {}).find(id => char.talents[id] && TT[id]?.grants?.prof?.includes(g));
      if (t) src = `the ${TT[t].name} talent`;
    }
    if (!src) return null;
    from = from || src;
  }
  return from;
}
/**
 * What a class can come to use, over its whole tree (live report #165: "I want to know which classes can learn
 * scepters"): { weapons: [{ id, name, level, free }], armour: [...], spells: [{ id, name, level }] }, each by the class
 * level it opens at. Training ids are data/proficiency.json names; armour = its `armour` keys (+ shield).
 */
export function classOutlook(rules, cls) {
  const d = classDef(rules, cls);
  const P = rules.data.proficiency, out = { weapons: [], armour: [], spells: [] };
  if (!d) return out;
  for (const n of [...d.nodes].sort((a, b) => a.level - b.level)) {
    if (n.kind === 'prof') {
      for (const g of n.grants || []) {
        const list = P.armour?.[g] || g === 'shield' ? out.armour : out.weapons;
        if (!list.some(x => x.id === g)) list.push({ id: g, name: P.names?.[g] || g, level: n.level, free: !!n.free });
      }
    } else if (n.kind === 'spell' && !(n.rank > 1)) {
      out.spells.push({ id: n.spell, name: nodeName(rules, n), level: n.level });
    }
  }
  return out;
}

/** Owned for `needs`: bought in this class, or (a training) already known from another class. */
const ownedFor = (rules, char, cls, id) => char.nodes?.[nodeKey(cls, id)] > 0 || !!trainedElsewhere(rules, char, cls, nodeOf(rules, cls, id));

/** Why the next rank of `nodeId` cannot be bought now, or null. */
export function nodeRefusal(rules, char, cls, nodeId) {
  const def = classDef(rules, cls);
  const node = nodeOf(rules, cls, nodeId);
  if (!def || !node) return 'There is no such node.';
  const lvl = char.classLevels?.[cls] || 0;
  if (!lvl) return `You have no levels in ${def.name}.`;
  const key = nodeKey(cls, nodeId);
  const have = char.nodes?.[key] || 0;
  const max = nodeMaxRank(rules, node);
  const label = nodeName(rules, node);
  if (have >= max) return max > 1 ? `${label} is at its highest rank (${max}).` : `You already have ${label}.`;
  const from = trainedElsewhere(rules, char, cls, node);
  if (from) return `You already have ${label} from ${from}.`;
  if (lvl < node.level) return `${label} opens at ${def.name} level ${node.level}.`;
  if (have >= rankCapAt(rules, cls, node, lvl)) return `Rank ${have + 1} of ${label} opens at ${def.name} level ${rankLevel(node, have + 1)}.`;
  const missing = nodeNeeds(node).filter(id => !ownedFor(rules, char, cls, id)).map(id => nodeName(rules, nodeOf(rules, cls, id)));
  if (missing.length) return `${label} needs ${missing.join(' and ')} first.`;
  if (node.choice) {
    const other = def.nodes.find(n => n.choice === node.choice && n.id !== node.id && (char.nodes?.[nodeKey(cls, n.id)] || 0) > 0);
    if (other) return `You already chose ${nodeName(rules, other)}; only one of these can be taken.`;
  }
  if (node.free && have === 0) return null;   // granted with the level, costs nothing
  const cost = node.cost || 1;
  if (pointsLeft(rules, char, cls) < cost) return `No ${def.name} points left — each ${def.name} level gives ${C(rules).rules.pointsPerLevel}.`;
  return null;
}

export function buyNode(rules, char, cls, nodeId) {
  const why = nodeRefusal(rules, char, cls, nodeId);
  if (why) return { ok: false, why };
  char.nodes = char.nodes || {};
  const key = nodeKey(cls, nodeId);
  char.nodes[key] = (char.nodes[key] || 0) + 1;
  const node = nodeOf(rules, cls, nodeId);
  if (node.kind === 'spell') addToBar(rules, char, node.spell);
  return { ok: true, why: null };
}

/** Classes have no paths any more (owner 2026-11-26); kept so an old client's message gets a plain answer. */
export function choosePath() { return { ok: false, why: 'Classes no longer have paths — every node is open to you.' }; }

/**
 * Bring a saved character onto the current trees: nodes that no longer exist go, every node is rank 1 (the points
 * of old extra ranks come back), paths are cleared, free nodes are granted, the bar keeps only spells still known.
 * Returns true when anything changed. Safe to run more than once.
 */
export function cleanNodes(rules, char) {
  let changed = false;
  // D8: a hero saved on the older trees gets every class point back once, with a message for the Classes window
  if ((char.treeVer || 0) < TREE_VERSION) {
    const spent = Object.keys(char.classLevels || {}).reduce((s, c) => s + pointsSpent(rules, char, c), 0);
    if (Object.keys(char.classLevels || {}).length) {
      const keepBar = [...(char.bar || [])];
      refundPoints(rules, char);
      const known = spellSources(rules, char);
      char.bar = keepBar.filter(s => s && known[s]);
      char.respecNotice = { v: TREE_VERSION, points: spent };
    }
    char.treeVer = TREE_VERSION;
    changed = true;
  }
  const nodes = {};
  for (const [key, rank] of Object.entries(char.nodes || {})) {
    const [cls, id] = key.split('/');
    const node = nodeOf(rules, cls, id);
    if (!rank || !node) { changed = true; continue; }
    // ranks no higher than the node has, nor than the class level allows (the points of the rest come back)
    const cap = Math.max(node.free ? 1 : 0, rankCapAt(rules, cls, node, char.classLevels?.[cls] || 0));
    const r = Math.min(rank, nodeMaxRank(rules, node), cap);
    if (r !== rank) changed = true;
    if (r > 0) nodes[key] = r;
  }
  // a node whose needs are gone is refunded too (repeat: one removal can orphan the next)
  for (let guard = 0; guard < 8; guard++) {
    let drop = false;
    for (const key of Object.keys(nodes)) {
      const [cls, id] = key.split('/');
      const node = nodeOf(rules, cls, id);
      if (node.free) continue;
      if (nodeNeeds(node).some(n => !nodes[nodeKey(cls, n)] && !trainedElsewhere(rules, { ...char, nodes }, cls, nodeOf(rules, cls, n)))) { delete nodes[key]; drop = changed = true; }
    }
    if (!drop) break;
  }
  char.nodes = nodes;
  // talents from the old list (grouped trainings, several ranks) — unknown ones go, every talent is one rank
  const TT = rules.data.talents?.talents || {};
  for (const [id, r] of Object.entries(char.talents || {})) {
    if (!TT[id] || !r) { delete char.talents[id]; changed = true; } else if (r > (TT[id].ranks || 1)) { char.talents[id] = TT[id].ranks || 1; changed = true; }
  }
  if (char.paths && Object.keys(char.paths).length) changed = true;
  char.paths = {};
  for (const cls of Object.keys(char.classLevels || {})) grantFree(rules, char, cls);
  const known = spellSources(rules, char);
  const bar = (char.bar || []).filter(s => s && known[s]);
  if (bar.length !== (char.bar || []).length) changed = true;
  char.bar = bar;
  for (const s of Object.keys(known)) addToBar(rules, char, s);
  return changed;
}

/** A node's display name (spell nodes take the spell's name; a rank node adds II / III). */
export function nodeName(rules, node) {
  if (!node) return '';
  if (node.name) return node.name;
  if (node.kind === 'spell') return (rules.spells[node.spell]?.base.name || node.spell) + rankSuffix(node.rank || 1);
  if (node.kind === 'prof') return rules.data.proficiency.nodeNames?.[node.grants?.[0]] || rules.data.proficiency.names[node.grants?.[0]] || node.id;
  return node.id;
}

// ---------------------------------------------------------------- what the character has

/** Every spell the character knows: the best rank across classes, and which class it counts for. */
export function spellSources(rules, char) {
  const out = {};
  for (let [key, rank] of Object.entries(char.nodes || {})) {
    if (!rank) continue;
    const [cls, id] = key.split('/');
    const node = nodeOf(rules, cls, id);
    if (node?.kind !== 'spell') continue;
    rank = node.rank || 1;   // a rank node raises the spell it belongs to
    const lvl = char.classLevels?.[cls] || 0;
    const cur = out[node.spell];
    if (!cur || rank > cur.rank || (rank === cur.rank && lvl > (char.classLevels?.[cur.cls] || 0))) out[node.spell] = { cls, node: id, rank };
  }
  return out;
}
export const spellRanks = (rules, char) => Object.fromEntries(Object.entries(spellSources(rules, char)).map(([k, v]) => [k, v.rank]));

/** Modifier nodes the character owns that change `spellId`. */
export function modsForSpell(rules, char, spellId) {
  const out = [];
  for (const [key, rank] of Object.entries(char.nodes || {})) {
    if (!rank) continue;
    const [cls, id] = key.split('/');
    const node = nodeOf(rules, cls, id);
    if (node?.kind !== 'mod') continue;
    const target = nodeOf(rules, cls, node.on);
    if (target?.spell === spellId) out.push({ id: node.id, name: node.name, change: node.change, cls });
  }
  return out;
}

/** The share a spell gains from the depth of its class. */
export function classPower(rules, char, cls) {
  const lvl = char.classLevels?.[cls] || 1;
  return 1 + C(rules).rules.classPowerPerLevel * Math.max(0, lvl - 1);
}

// ---------------------------------------------------------------- shapes' own abilities (report #162)
// Owner 2026-11-27: "make druid shapeshift forms come with an attack or two unique to them". A shape spell's row lists
// `form.skills` (spell ids whose rows carry `formOnly: <form id>`): knowing the shape is knowing them, and while in
// the shape they take the action bar's first buttons (never a shape's own button, so you can always change back).
/** The shape spell (known by `char`) whose form id is `formId`, or null. */
function shapeSpell(rules, char, formId) {
  if (!formId) return null;
  for (const id of Object.keys(spellSources(rules, char))) if (rules.spells[id]?.base?.form?.id === formId) return id;
  return null;
}
/** A shape's display name ('Wolf') from its form id. */
export function formName(rules, formId) {
  for (const cat of Object.values(rules.spells)) if (cat.base?.form?.id === formId) return cat.base.form.name;
  return formId;
}
/** The abilities a shape gives (spell ids), for a character in `formId` (null: none). */
export function formSkills(rules, char, formId) {
  const s = shapeSpell(rules, char, formId);
  return s ? [...(rules.spells[s].base.form.skills || [])].filter(id => rules.spells[id]) : [];
}
/** The action bar as it is now: the saved bar, with the shape's abilities on its first buttons while in a shape. */
export function barFor(rules, char, formId = null) {
  const bar = [...(char.bar || [])];
  const skills = formSkills(rules, char, formId);
  if (!skills.length) return bar;
  const slots = C(rules).rules.barSlots || 8;
  while (bar.length < slots) bar.push(null);
  const isShape = id => !!(id && rules.spells[id]?.base?.form);
  let i = 0;
  for (const sk of skills) {
    while (i < bar.length && isShape(bar[i])) i++;
    if (i >= bar.length) break;
    bar[i++] = sk;
  }
  return bar;
}

/** The row a cast uses: rank, owned modifiers and class depth. null if the spell is not known. A shape's own ability
 *  is known with the shape (rank 1, the shape's class depth). */
export function castRow(rules, char, spellId) {
  let src = spellSources(rules, char)[spellId];
  if (!src) {
    const formId = rules.spells[spellId]?.base?.formOnly;
    const shape = formId && shapeSpell(rules, char, formId);
    if (!shape) return null;
    src = { cls: spellSources(rules, char)[shape].cls, rank: 1 };
  }
  // worn "+1 rank to <class> spells" (data/affixes.json classSkills), never past the spell's top rank
  const bonus = bonusRanks(rules, char, src.cls);
  const rank = bonus ? Math.min(maxRankOf(rules, spellId), src.rank + bonus) : src.rank;
  let row = spellRow(rules, spellId, { rank, mods: modsForSpell(rules, char, spellId) });
  row.classPower = classPower(rules, char, src.cls);
  row.cls = src.cls;
  // D8 synergies: +x% per point in the listed nodes, on the same power the class depth multiplies (summons: petPower)
  const syn = synergyReads(row) ? synergyOf(rules, char, spellId, src.cls) : null;
  if (syn?.pct) {
    row.levelPower = row.classPower;
    row.synergy = syn;
    row.classPower = Math.round(row.classPower * syn.mult * 10000) / 10000;
    if (row.summon || row.pet) row.petPower = (row.petPower || 1) * syn.mult;
  }
  if (rank > src.rank) row.gearRanks = rank - src.rank;
  // a worn unique's change to this spell ("Fireball flies as 3 bolts", js/rules/item-powers.js spellPatch)
  row = spellPatch(rules, char, spellId, row);
  // a game built on these rules may lay its own rank system over the row (Deepmark js/rules/ranks.js); Oathwild sets none
  if (rules.rankLayer) row = rules.rankLayer(char, spellId, row) || row;
  return row;
}

/** Passive nodes (sheet numbers), each multiplied by its rank (a ranked passive's `mods` are per rank). */
export function passiveMods(rules, char) {
  const out = [];
  for (const [key, rank] of Object.entries(char.nodes || {})) {
    if (!rank) continue;
    const [cls, id] = key.split('/');
    const node = nodeOf(rules, cls, id);
    if (node?.kind !== 'passive') continue;
    const r = Math.min(rank, nodeMaxRank(rules, node));
    const mods = {};
    for (const [k, v] of Object.entries(node.mods || {})) mods[k] = Math.round(v * r * 100) / 100;
    out.push({ source: `${node.name}${r > 1 ? ` ${r}/${nodeMaxRank(rules, node)}` : ''} (${classDef(rules, cls).name})`, mods });
  }
  return out;
}

// ---------------------------------------------------------------- synergies (D8)

/** Points in a node, for synergies: a passive's ranks; for a spell node, how many of that spell's rank nodes (I, II,
 *  III) are owned in this class; anything else 1 when owned. */
export function nodePoints(rules, char, cls, nodeId) {
  const node = nodeOf(rules, cls, nodeId);
  if (!node) return 0;
  if (node.kind === 'spell') return classDef(rules, cls).nodes.filter(n => n.kind === 'spell' && n.spell === node.spell && char.nodes?.[nodeKey(cls, n.id)] > 0).length;
  return Math.min(char.nodes?.[nodeKey(cls, nodeId)] || 0, nodeMaxRank(rules, node));
}
/** The base node of a spell in a class (the one carrying its `synergy`). */
const spellNode = (rules, cls, spellId) => classDef(rules, cls)?.nodes.find(n => n.kind === 'spell' && n.spell === spellId && !(n.rank > 1)) || null;
/**
 * What a spell's synergies add for this hero: { mult, pct, parts: [{ id, name, per, points, pct }] }. `cls` = the class
 * whose tree the spell is learned from (castRow's source). Each listed node adds `per`% per point in it; the parts add
 * up (Diablo 2 style), never multiply.
 */
export function synergyOf(rules, char, spellId, cls) {
  const node = spellNode(rules, cls, spellId);
  const parts = [];
  for (const [id, per] of Object.entries(node?.synergy || {})) {
    const from = nodeOf(rules, cls, id);
    if (!from) continue;
    const points = nodePoints(rules, char, cls, id);
    parts.push({ id, name: from.kind === 'spell' ? (rules.spells[from.spell]?.base.name || from.spell) : nodeName(rules, from), per, points, pct: per * points, max: from.kind === 'spell' ? classDef(rules, cls).nodes.filter(n => n.kind === 'spell' && n.spell === from.spell).length : nodeMaxRank(rules, from) });
  }
  const pct = parts.reduce((s, p) => s + p.pct, 0);
  return { mult: 1 + pct / 100, pct, parts };
}
/** A spell's power is read through classPower (damage, heals, zones) or petPower (summons): only those can take a
 *  synergy (a printed bonus that does nothing is a known bug class). Shapes and plain buffs cannot. */
export function synergyReads(row) {
  if (!row || row.form) return false;
  return !!(row.mult || row.heal || row.healPower || row.place?.strike?.mult || row.place?.heal || row.summon || row.pet);
}

/** The one-time respec message was read (the Classes or Talents window's "Got it"). */
export function seeRespecNotice(char) { if (!char.respecNotice) return false; delete char.respecNotice; return true; }

/** Proficiencies from class nodes: { prof: [source names] }. */
export function classProfs(rules, char) {
  const out = {};
  for (const [key, rank] of Object.entries(char.nodes || {})) {
    if (!rank) continue;
    const [cls, id] = key.split('/');
    const node = nodeOf(rules, cls, id);
    if (node?.kind !== 'prof') continue;
    for (const g of node.grants || []) (out[g] = out[g] || []).push(`${nodeName(rules, node)} (${classDef(rules, cls).name} ${node.level})`);
  }
  return out;
}

/** Growth the character's class levels give: { hp, mp, attrs: { str: n } } (attributes rounded down). */
export function classGrowth(rules, char) {
  let hp = 0, mp = 0;
  const attrs = {};
  for (const [cls, lvl] of Object.entries(char.classLevels || {})) {
    const g = classDef(rules, cls)?.growth || {};
    hp += (g.hp || 0) * lvl;
    mp += (g.mp || 0) * lvl;
    for (const [k, v] of Object.entries(g.attrs || {})) attrs[k] = (attrs[k] || 0) + v * lvl;
  }
  for (const k of Object.keys(attrs)) attrs[k] = Math.floor(attrs[k]);
  return { hp, mp, attrs };
}

/** Respec (points): every bought node back, free nodes kept (rank 1). */
export function refundPoints(rules, char) {
  char.nodes = {};
  char.paths = {};
  char.bar = [];
  for (const cls of Object.keys(char.classLevels || {})) grantFree(rules, char, cls);
}

/**
 * Spend a class's points the simple way (bots, tests): spells and their ranks first, then passives, modifiers,
 * training last-but-one, capstone last. `prefer`: node ids to buy first when open. Returns the node ids bought.
 */
export function suggestSpend(rules, char, cls, { prefer = [] } = {}) {
  const def = classDef(rules, cls);
  if (!def) return [];
  // D8: among passives, ones that add damage first (a player raises the passive that hits harder before the safe one)
  const OFF = /^(melee|ranged|spell|physical|fire|ice|lightning|arcane|shadow|holy|nature|poison|haste|pet)Pct$|^crit/;
  const offence = node => node.kind === 'passive' && Object.keys(node.mods || {}).some(k => OFF.test(k)) ? 0 : 0.5;
  const order = node => (prefer.includes(node.id) ? -10 : 0) + (node.choice ? 50 : 0) + ({ spell: 0, passive: 2, mod: 3, prof: 4 }[node.kind] ?? 5) + (node.kind === 'passive' ? offence(node) : 0);
  const bought = [];
  for (let guard = 0; guard < 60 && pointsLeft(rules, char, cls) > 0; guard++) {
    const next = def.nodes.filter(n => !nodeRefusal(rules, char, cls, n.id)).sort((a, b) => order(a) - order(b) || a.level - b.level)[0];
    if (!next) break;
    buyNode(rules, char, cls, next.id);
    bought.push(next.id);
  }
  return bought;
}
