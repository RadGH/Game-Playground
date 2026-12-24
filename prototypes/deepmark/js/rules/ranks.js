// Deepmark — ranked skill trees and +skills (owner 2026-12-06). Pure. The ONE reader of data/skill-trees.json and
// data/ranks.json. Every skill is an Oathwild spell; this file decides how it is learned (a point a rank, tiers that
// open with the character's level, a soft prerequisite by tree position) and how strong each rank is. Oathwild's own
// rank nodes, talents and class points are left as they are in Oathwild; Deepmark heroes don't use them.
//
// The hero's record: char.dm = { cls, ranks: { spellId: hard points }, free: spellId (the starter, rank 1 free) }.
// Oathwild's combat finds a known spell through char.nodes (its rank-1 node of the class) — syncKnown keeps that in
// step — and every cast row passes through rules.rankLayer (js/rules/classes.js castRow), which this file installs.
//
//   treesOf(D, cls) / skillSpot(D, cls, id) → { tree, tier, level }      the class's trees; where a skill sits
//   hardRank(char, id) / plusRanks(D, char, id) / effectiveRank(D, char, id)
//   pointsEarned(D, char) / pointsSpent(char) / pointsLeft(D, char)
//   rankRefusal(D, char, id) → why not, or null        rankUp(rules, D, char, id) → { ok, why, rank }
//   powerAt(D, r) / mpAt(D, r) / radiusAt(D, r) / secondsAt(D, r)          the per-rank numbers
//   startSkills(rules, D, char, cls)      a new hero: the class, the starter skill at rank 1
//   syncKnown(rules, D, char)             char.nodes + the action bar follow the ranks
//   plusLines(D, item)                    the +skills an item carries ([{ kind, skill?, tree?, value }])
//   treeRows(tree) / allSkills / isPassive / skillName / passiveAt / passiveMods / passiveSources   ranked passives (round D4):
//                                         Oathwild's passive nodes of the class in the trees, ranked 1-20; rules.modsLayer
//                                         hands their mods to Oathwild's sheet (and so to combat)
import { classDef, addToBar, nodeKey } from '../../../oathwild/js/rules/classes.js';
import { scalePower } from '../../../oathwild/js/rules/spells.js';

const R = D => D.ranks;
const T = D => D.trees;

export const treesOf = (D, cls) => T(D).classes[cls]?.trees || [];
/** A tree's rows, skills then ranked passives (round D4): [[id, tier, passive]]. */
export const treeRows = tree => [...tree.skills.map(([s, t]) => [s, t, false]), ...(tree.passives || []).map(([s, t]) => [s, t, true])];
/** Every id that takes points in a class — skills and ranked passives (a "+1 to <skill>" line may name either). */
export const allSkills = (D, cls) => treesOf(D, cls).flatMap(t => treeRows(t).map(([s]) => s));
export const isPassive = (D, cls, id) => treesOf(D, cls).some(t => (t.passives || []).some(([s]) => s === id));
/** A skill's or passive's name for the player (Oathwild's spell name, or its passive node's name). */
export function skillName(rules, D, cls, id) {
  if (isPassive(D, cls, id)) return classDef(rules, cls)?.nodes.find(n => n.id === id)?.name || id;
  return rules.spells[id]?.base?.name || id;
}
/** The skills and passives whose tier opens exactly at character level `level` (the level-up card names them): [{ id, name, passive, tree }]. */
export function opensAt(rules, D, cls, level) {
  const tier = T(D).tierLevels.indexOf(level) + 1;
  if (tier < 1) return [];
  return treesOf(D, cls).flatMap(t => treeRows(t).filter(([, ti]) => ti === tier).map(([id, , passive]) => ({ id, name: skillName(rules, D, cls, id), passive, tree: t.name })));
}
/** The Oathwild passive node behind a ranked passive (its `mods` are one rank's worth). */
export const passiveNode = (rules, cls, id) => classDef(rules, cls)?.nodes.find(n => n.id === id && n.kind === 'passive') || null;
export const starterOf = (D, cls) => T(D).classes[cls]?.starter || null;
export const tierLevel = (D, tier) => T(D).tierLevels[Math.max(0, Math.min(T(D).tierLevels.length - 1, tier - 1))];

/** Where a skill sits in its class: { tree, tier, level } (level = the character level its tier opens at), or null. */
export function skillSpot(D, cls, id) {
  for (const tree of treesOf(D, cls)) {
    const row = treeRows(tree).find(([s]) => s === id);
    if (row) return { tree: tree.id, treeName: tree.name, tier: row[1], level: tierLevel(D, row[1]), passive: row[2] };
  }
  return null;
}
/** Every skill id of a class, tree by tree. */
export const classSkills = (D, cls) => treesOf(D, cls).flatMap(t => t.skills.map(([s]) => s));

// ---------------------------------------------------------------- the per-rank numbers

/** Power multiplier at rank r (1 = rank 1): soft breakpoints from data/ranks.json `power`. */
export function powerAt(D, r) {
  const P = R(D).power, n = Math.max(1, r);
  return 1 + P.early * (Math.min(n, P.earlyTo) - 1) + P.mid * Math.max(0, Math.min(n, P.midTo) - P.earlyTo) + P.late * Math.max(0, n - P.midTo);
}
export const mpAt = (D, r) => 1 + R(D).mp * (Math.max(1, r) - 1);
export const radiusAt = (D, r) => Math.min(R(D).radiusCap, 1 + R(D).radius * (Math.max(1, r) - 1));
export const secondsAt = (D, r) => Math.min(R(D).secondsCap, 1 + R(D).seconds * (Math.max(1, r) - 1));
/** A ranked passive's multiplier at rank r (data/ranks.json `passive`; 0 at rank 0): rank 1 = 1x, 5 = 5x, 10 = 8x, 20 = 11.5x. */
export function passiveAt(D, r) {
  const P = R(D).passive, n = Math.max(0, r);
  return P.early * Math.min(n, P.earlyTo) + P.mid * Math.max(0, Math.min(n, P.midTo) - P.earlyTo) + P.late * Math.max(0, n - P.midTo);
}
/** A passive's mods at rank r ({ stat: value }, Oathwild's per-rank numbers × passiveAt). */
export function passiveMods(rules, D, cls, id, r) {
  const node = passiveNode(rules, cls, id), k = passiveAt(D, r), out = {};
  for (const [s, v] of Object.entries(node?.mods || {})) out[s] = Math.round(v * k * 100) / 100;
  return out;
}
/** Every learned ranked passive as a sheet source ([{ source, mods }]) — Oathwild's sheet asks rules.modsLayer for these. */
export function passiveSources(rules, D, char) {
  const cls = char?.dm?.cls; if (!cls) return [];
  const out = [];
  for (const t of treesOf(D, cls)) for (const [id] of t.passives || []) {
    const r = effectiveRank(D, char, id); if (r < 1) continue;
    out.push({ source: `${skillName(rules, D, cls, id)} rank ${r}`, mods: passiveMods(rules, D, cls, id, r) });
  }
  const T = classTrait(D, char); if (T) out.push(T);
  const S = classStart(D, char); if (S) out.push(S);
  return out;
}
/**
 * A class's own trait in Deepmark (round D11, ranks.json classMods; Oathwild's class rows untouched): mods that grow a level
 * from `fromLevel` (the mage's arcane ward: health and armour, tests/boss-sim.mjs). → a sheet source { source, mods } or null.
 */
export function classTrait(D, char) {
  const C = R(D).classMods?.[char?.dm?.cls]; if (!C) return null;
  // (round D13) a trait may start sooner with a gentler step: `early` { fromLevel, toLevel, perLevel, fadeFrom } counts its own
  // levels (up to toLevel) and is added to the main ramp; from `fadeFrom` it gives one of those levels back a level, until
  // none is left — the main ramp has taken over (the bard's Road-hardened: a little from level 6, the full step from 11; the
  // early part folded away between 16 and 25, so from 25 on he is exactly as he was before it)
  const mods = {};
  for (const P of [C, C.early]) {
    if (!P) continue;
    let n = Math.max(0, Math.min(char.level || 1, P.toLevel ?? Infinity) - (P.fromLevel ?? 1) + 1);
    if (P.fadeFrom != null) n -= Math.min(n, Math.max(0, (char.level || 1) - P.fadeFrom + 1));
    if (!n) continue;
    for (const [k, v] of Object.entries(P.perLevel || {})) mods[k] = Math.round(((mods[k] || 0) + v * n) * 100) / 100;
  }
  if (!Object.keys(mods).length) return null;
  return { source: C.name || 'Class trait', mods };
}

/**
 * A light-armed class's first levels (round D16, ranks.json classStart, tests/masher-sim.mjs): the ranger, the rogue and
 * the bard start with the least health AND the weakest plain attack, so the first cellar's elite room took them twice as
 * long as a warrior and half of them fell there. Their own mods in full up to `toLevel`, then a share less each level,
 * nothing from `goneAt` on (before the first boss a sim knows: tests/boss-sim.mjs starts at level 6). → a sheet source or null.
 */
export function classStart(D, char) {
  const S = R(D).classStart, by = S?.by?.[char?.dm?.cls]; if (!by) return null;
  const lv = char.level || 1, to = S.toLevel ?? 1, gone = S.goneAt ?? to + 1;
  const k = lv <= to ? 1 : lv >= gone ? 0 : (gone - lv) / (gone - to);
  if (k <= 0) return null;
  const mods = {};
  for (const [key, v] of Object.entries(by)) { const n = Math.round(v * k); if (n) mods[key] = n; }
  return Object.keys(mods).length ? { source: S.name || 'A good start', mods } : null;
}

// ---------------------------------------------------------------- ranks a hero has

const dmOf = char => (char.dm = char.dm || { cls: null, ranks: {}, free: null });
export const hardRank = (char, id) => char?.dm?.ranks?.[id] || 0;

/** The +skills an item carries, as plain rows (Deepmark's own affix lines: js/rules/affixes.js). */
export function plusLines(D, item) {
  const out = [];
  for (const a of item?.affixes || []) {
    if (a.stat === 'dmSkill') out.push({ kind: 'skill', skill: a.skill, value: a.value });
    else if (a.stat === 'dmTree') out.push({ kind: 'tree', cls: a.cls, tree: a.tree, value: a.value });
    else if (a.stat === 'dmAll') out.push({ kind: 'all', value: a.value });
  }
  return out;
}

/** Ranks worn gear adds to one skill: '+N to <skill>', '+N to <tree>' (that class's tree), '+N to all skills'. */
export function plusRanks(D, char, id) {
  const cls = char?.dm?.cls, spot = cls ? skillSpot(D, cls, id) : null;
  let n = 0;
  for (const it of Object.values(char?.gear || {})) {
    for (const p of plusLines(D, it)) {
      if (p.kind === 'skill' && p.skill === id) n += p.value;
      else if (p.kind === 'tree' && spot && p.cls === cls && p.tree === spot.tree) n += p.value;
      else if (p.kind === 'all') n += p.value;
    }
  }
  return n;
}

/** Hard points + gear (gear counts only on a skill you have a point in, when plusNeedsPoint). May pass the hard cap. */
export function effectiveRank(D, char, id) {
  const hard = hardRank(char, id);
  if (hard < 1 && R(D).plusNeedsPoint) return 0;
  return hard + plusRanks(D, char, id);
}

export const pointsEarned = (D, char) => R(D).pointsPerLevel * Math.max(1, char.level || 1);
export function pointsSpent(char) {
  const dm = char?.dm; if (!dm) return 0;
  let n = 0;
  for (const [id, r] of Object.entries(dm.ranks || {})) n += id === dm.free ? Math.max(0, r - 1) : r;
  return n;
}
export const pointsLeft = (D, char) => pointsEarned(D, char) - pointsSpent(char);

/** Why `id` cannot take a point now, in plain words (null = it can). */
export function rankRefusal(D, char, id) {
  const cls = char?.dm?.cls;
  const spot = cls && skillSpot(D, cls, id);
  if (!spot) return 'That is not one of your skills.';
  if (hardRank(char, id) >= R(D).hardCap) return `Rank ${R(D).hardCap} is the most points a skill can take (gear can add more).`;
  if ((char.level || 1) < spot.level) return `Opens at level ${spot.level}.`;
  if (spot.tier > 1) {
    const tree = treesOf(D, cls).find(t => t.id === spot.tree);
    const lower = treeRows(tree).filter(([s, tier]) => tier < spot.tier).map(([s]) => s);
    if (lower.length && !lower.some(s => hardRank(char, s) > 0)) return `Needs a point in an earlier ${spot.treeName} skill first.`;
  }
  if (pointsLeft(D, char) < 1) return 'No skill points left — one comes with every level.';
  return null;
}

export function rankUp(rules, D, char, id) {
  const why = rankRefusal(D, char, id);
  if (why) return { ok: false, why };
  const dm = dmOf(char);
  dm.ranks[id] = (dm.ranks[id] || 0) + 1;
  syncKnown(rules, D, char);
  return { ok: true, why: null, rank: dm.ranks[id] };
}

/** Has this hero ever put a point in by hand? (the points autoSpend placed are counted in dm.auto) */
export const spentByHand = char => pointsSpent(char) > (char?.dm?.auto || 0);

/**
 * Round D15 (feel-log D14 #13: a new player who never opens Skills fights the whole first cellar at rank 1). After a level,
 * a hero who has NEVER spent a point by hand and is at most ranks.json autoSpend.untilLevel keeps the newest
 * `autoSpend.keep` points to choose with; the older ones go in by themselves — the starter first, else the first skill of
 * the trees that can take one. Returns what was placed: [{ id, rank }] (the page says so in a toast).
 */
export function autoSpend(rules, D, char) {
  const A = R(D).autoSpend, out = [];
  if (!A || !char?.dm?.cls || (char.level || 1) > A.untilLevel || spentByHand(char)) return out;
  const dm = dmOf(char), order = [starterOf(D, dm.cls), ...treesOf(D, dm.cls).flatMap(t => treeRows(t).map(([id]) => id))].filter(Boolean);
  while (pointsLeft(D, char) > (A.keep ?? 1)) {
    const id = order.find(s => !rankRefusal(D, char, s));
    if (!id) break;
    const r = rankUp(rules, D, char, id);
    if (!r.ok) break;
    dm.auto = (dm.auto || 0) + 1;
    out.push({ id, rank: r.rank });
  }
  return out;
}

/** A new hero of `cls`: the class's skills, the starter at rank 1 (free), on the bar. */
export function startSkills(rules, D, char, cls) {
  const dm = dmOf(char);
  dm.cls = cls; dm.ranks = dm.ranks || {};
  const s = starterOf(D, cls);
  if (s) { dm.free = s; dm.ranks[s] = Math.max(1, dm.ranks[s] || 0); }
  syncKnown(rules, D, char);
  return char;
}

/**
 * Oathwild's combat knows a spell through its rank-1 class node (char.nodes) and casts from char.bar: every skill with a
 * point gets its node and a bar button; a skill with none loses its node (Deepmark's points are the only way to learn).
 * Oathwild's own spell nodes of the class are cleared first, so its free rank nodes never stack with Deepmark's.
 */
export function syncKnown(rules, D, char) {
  const dm = dmOf(char), cls = dm.cls, def = classDef(rules, cls);
  if (!def) return char;
  char.nodes = char.nodes || {};
  for (const n of def.nodes) if (n.kind === 'spell') delete char.nodes[nodeKey(cls, n.id)];
  for (const id of classSkills(D, cls)) {
    if (hardRank(char, id) < 1) { char.bar = (char.bar || []).filter(s => s !== id); continue; }
    const node = def.nodes.find(n => n.kind === 'spell' && n.spell === id && !(n.rank > 1));
    if (!node) continue;
    char.nodes[nodeKey(cls, node.id)] = 1;
    if (!(char.bar || []).includes(id)) addToBar(rules, char, id);
  }
  return char;
}

// ---------------------------------------------------------------- the rank layer over every cast

/** Scale one Oathwild cast row to Deepmark rank `r` (power, mana, area, linger). Exported for the skill cards. */
export function rankRow(D, row, r) {
  if (!row || !(r >= 1)) return row;
  scalePower(row, powerAt(D, r));
  if (row.mp) row.mp = Math.round(row.mp * mpAt(D, r));
  const k = radiusAt(D, r), round2 = v => Math.round(v * 100) / 100;
  if (typeof row.radius === 'number') row.radius = round2(row.radius * k);
  if (typeof row.splash === 'number') row.splash = round2(row.splash * k);
  if (row.explode?.radius) row.explode.radius = round2(row.explode.radius * k);
  if (row.place?.radius) row.place.radius = round2(row.place.radius * k);
  if (row.place?.seconds) row.place.seconds = round2(row.place.seconds * secondsAt(D, r));
  return row;
}

/** rules.rankLayer: Oathwild's castRow hands every row here last (a no-op for spells Deepmark does not rank). */
export function installRankLayer(rules, D) {
  rules.modsLayer = char => passiveSources(rules, D, char);
  rules.rankLayer = (char, spellId, row) => {
    if (!char?.dm?.cls) return row;
    const hard = hardRank(char, spellId);
    if (hard < 1) return row;                       // a shape's own ability, a summon's: Oathwild's numbers
    const plus = effectiveRank(D, char, spellId) - hard;
    rankRow(D, row, hard + plus);
    // (round D8b) a few-big-spells class keeps up with the fast hitters as levels and gear grow (ranks.json levelPower)
    // (round D14) `fromLevelBy[cls]`: a class's own start (the cleric's holy spells from 25: the acts before stay as tuned)
    const LP = R(D).levelPower, k = LP?.classes?.[char.dm.cls] || 0, lv = (char.level || 1) - (LP?.fromLevelBy?.[char.dm.cls] ?? LP?.fromLevel ?? 10);
    // (round D9) past the level cap the hero stops levelling but the depths' gear keeps rising: the weapon's item level over
    // the cap counts on (pastCap a level) — the fast hitters' rare lines grow with item level, a few big spells did not
    const kp = LP?.pastCap?.[char.dm.cls] || 0, cap = D.levels?.cap ?? 30, wil = char.gear?.weapon?.ilvl || 0;
    const past = kp && (char.level || 1) >= cap ? Math.max(0, wil - cap) : 0;
    if (k && lv > 0 && row.mult) scalePower(row, 1 + k * lv + kp * past);
    // (round D11) a class's own reshaping of one of its spells for Deepmark (ranks.json rowTune; Oathwild's rows untouched)
    const RT = R(D).rowTune?.[char.dm.cls]?.[spellId];
    if (RT) for (const [key, v] of Object.entries(RT)) if (!key.startsWith('_') && typeof v === 'number' && typeof row[key] === 'number') row[key] = v;
    row.dmRank = { hard, plus, rank: hard + plus };
    return row;
  };
}
