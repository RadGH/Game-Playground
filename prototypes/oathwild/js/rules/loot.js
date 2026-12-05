// Oathwild — INDIVIDUAL loot (owner 2026-11-23: no need/greed). Pure. The ONE reader of data/loot-tables.json.
//
// A container (corpse, chest or bag) holds separate contents for every player who may open it. A
// player's share is rolled the first time THAT player opens it, with a generator seeded by the
// container and the player — so the same player always sees the same roll, and nobody can see or
// take anyone else's. Gold sits in the window until it is taken: nothing adds gold to a character
// except takeGold / takeAll.
//
//   createContainer({ id, kind, at, level, table, eligible, seed, expires, name })   → container
//   openFor(rules, container, playerId, { char })   → the player's view { gold, items, empty } (rolls once)
//   takeItem(rules, container, playerId, char, itemId) → { ok, why, item }   (carry weight is only a slow-down)
//   takeGold(container, playerId, char)            → { ok, why, gold }
//   takeAll(rules, container, playerId, char)      → { ok, gold, items }
//   isEmptyFor / isEmpty(container)                  (a corpse vanishes when everyone's share is empty)
//   monsterTable(rules, monster)                   which table a monster's corpse uses (its rank's, else its family's)
//   monsterFamily(rules, monster)                  its family table (where its trophies come from, whatever its rank)
//   rollShare(rules, table, level, rng, { family, monster })  { gold, items } (also used by tests and the sim tool)
//   makeTrophy(rules, id, count) / stackInto(bag, item)  sellable goods (pelts, ears, bone dust) that stack in the bag
//   goldFindOf(rules, char)                           % more kill gold from worn gear (of Fortune, of the Plunderer)
//   gearPct(rules, char, stat)                        % from worn, unbroken gear's affixes (magicFind → better drops, xpFind → kill xp)
//   bestRarity(items) / shareBest(rules, c, playerId, char)  the best rarity inside (the glow + prompt colour), or null
//   chestOpenFor(rules, ws, chestId, playerId, now)  chests refill per player (world-state.js keeps the timers)
//   chestPeek(rules, ws, chestId, playerId, now)   { ready, best } what the next open will show, without opening it

import { makeRng, hashStr } from './farhold.js';
import { addProfAffix } from './proficiency.js';
import { namedDrop } from './casters.js';
import { isBroken } from './inventory.js';
import { rollOwnAffixes } from './item-affixes.js';
import { uniqueDrop } from './uniques.js';

const LT = rules => rules.data.lootTables;
const RARITY = ['normal', 'magic', 'rare', 'legendary'];

export function createContainer({ id, kind = 'corpse', at = [0, 0], level = 1, table = 'beast', eligible = [], seed = 1, expires = null, name = null, family = null, monster = null }) {
  return { id, kind, at, level, table, family, monster, eligible: [...new Set(eligible)], seed, expires, name, shares: {} };
}

/** A monster's family table: data/loot-tables.json `families` by monster id, else by its body's family, else the default. */
export function monsterFamily(rules, m) {
  const cfg = LT(rules), map = cfg.monsterTable;
  const byId = cfg.families?.[m.defId || m.id];
  if (byId && cfg.tables[byId]) return byId;
  return map[m.family] || map[m.kind] || map.default;
}
/** Which loot table a dead monster uses: its rank's (boss, rare, champion) when it has one, else its family's. */
export function monsterTable(rules, m) {
  const map = LT(rules).monsterTable;
  return (m.rank && map[m.rank]) || monsterFamily(rules, m);
}

// ---------------------------------------------------------------- rarity (the glow on a bag / chest, the prompt colour)
/** Best first is last: a unique beats a legendary-colour piece the way the item colours read (win-bag.js rarityOf). */
export const RARITY_ORDER = ['normal', 'magic', 'rare', 'set', 'legendary', 'unique'];
const rarityOf = it => (it.setId ? 'set' : it.isUnique ? 'unique' : it.rarity || 'normal');
/** The best rarity among real gear (trophies and quest items do not glow), or null when there is none. */
export function bestRarity(items = []) {
  let best = -1;
  for (const it of items) {
    if (!it || it.type === 'trophy' || it.type === 'quest' || it.quest) continue;
    best = Math.max(best, RARITY_ORDER.indexOf(rarityOf(it)));
  }
  return best < 0 ? null : RARITY_ORDER[Math.max(0, best)];
}
/** The best rarity in one player's share of a container (rolls their share if they have not opened it yet). */
export function shareBest(rules, c, playerId, char = null) {
  if (!c?.eligible?.includes(playerId)) return null;
  return bestRarity(openFor(rules, c, playerId, { char }).items);
}

// ---------------------------------------------------------------- trophies (sellable goods; they stack)
/** A trophy item: one id per kind of goods, `count` of them. */
export function makeTrophy(rules, id, count = 1) {
  const def = LT(rules).trophies?.[id];
  if (!def) return null;
  return { id: `t${id}`, type: 'trophy', trophy: id, name: def.name, rarity: 'normal', value: def.value, weight: def.weight, count, affixes: [] };
}
/** Put an item into a bag; a trophy joins the same goods already there. → the item now in the bag. */
export function stackInto(bag, item) {
  if (item.type === 'trophy') {
    const have = bag.find(it => it.type === 'trophy' && it.trophy === item.trophy);
    if (have) { have.count = (have.count || 1) + (item.count || 1); return have; }
    item = { ...item, id: `tb_${item.trophy}` };     // one stack per kind of goods in a bag, so its id is the kind
  }
  bag.push(item);
  return item;
}
function rollTrophies(rules, t, { family = null, monster = null } = {}, rng) {
  const cfg = LT(rules);
  const list = (monster && cfg.trophiesOf?.[monster]) || (family && cfg.tables[family]?.trophies) || [];
  const got = new Map();
  for (let r = 0; r < (t.trophyRolls || 1); r++) for (const [id, chance] of list) if (rng() < chance) got.set(id, (got.get(id) || 0) + 1);
  return [...got].map(([id, n]) => { const it = makeTrophy(rules, id, n); if (it) it.id = `t${Math.floor(rng() * 1e9).toString(36)}`; return it; }).filter(Boolean);
}

function pickWeighted(weights, rng) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [k, w] of entries) { r -= w; if (r <= 0) return k; }
  return entries[entries.length - 1]?.[0];
}
const between = (rng, [a, b]) => a + Math.floor(rng() * (b - a + 1));

/**
 * One player's share of a table at `level`. `family` / `monster` (a corpse) add that monster's trophies — they come
 * from its FAMILY whatever its rank, so a named wolf still leaves a pelt. Trophies roll last, so a chest's roll is the same.
 */
export function rollShare(rules, tableId, level, rng, { family = null, monster = null, name = null, magicFind = 0 } = {}) {
  const cfg = LT(rules);
  const t = cfg.tables[tableId] || cfg.tables.beast;
  const goldK = 1 + cfg.goldPerLevel * (level - 1);
  const gold = Math.round(between(rng, t.gold) * goldK);
  const items = [];
  if (rng() < (t.items?.chance || 0)) {
    const n = between(rng, t.items.count);
    for (let i = 0; i < n; i++) {
      const it = rollItem(rules, t, level, rng, magicFind);
      if (it) items.push(it);
    }
  }
  // a boss's chance at a named caster ("Wand of the Ninth Star"; data/casters.json namedDrops)
  const named = namedDrop(rules, tableId, rng, level);
  if (named) { named.id = `n${Math.floor(rng() * 1e9).toString(36)}`; items.push(named); }
  // elites, bosses and boss chests: a chance at a unique or a set piece near this level (data/uniques.json drops, D7)
  const unique = uniqueDrop(rules, tableId, level, rng);
  if (unique) items.push(unique);
  // O7: a named boss's chance at one endgame armour piece (data/armour-sets.json bossDrops: Old Rootjaw…)
  const piece = (monster || name) ? setPieceDrop(rules, { monster, name }, level, rng) : null;
  if (piece) items.push(piece);
  if (family || monster) items.push(...rollTrophies(rules, t, { family, monster }, rng));
  return { gold, items };
}

/**
 * O7 (2026-12-05): the endgame armour sets (data/armour-sets.json, the sets with the highest `fromLevel`) as a boss's
 * prize. `bossDrops.list` rows match a dead monster (`monster` id + `name`) or an arena champion (`champion` ids); on a
 * hit (`chance`) one piece of a random endgame set is made at item level max(the sets' level, `level`) — always the real
 * set piece, never its lower-level stand-in — at a rarity from `bossDrops.rarity`. Returns the item or null.
 */
export function setPieceDrop(rules, who, level, rng) {
  const S = rules.data.armourSets, D = S?.bossDrops;
  if (!D?.list) return null;
  const row = D.list.find(r => r.champion ? r.champion.includes(who.champion) : (r.monster === who.monster && (!r.name || r.name === who.name)));
  if (!row || !(rng() < row.chance)) return null;
  const top = Math.max(...Object.values(S.sets).map(s => s.fromLevel || S.fromLevel || 1));
  const sets = Object.keys(S.sets).filter(k => (S.sets[k].fromLevel || S.fromLevel) === top);
  const bases = Object.keys(S.bases).filter(k => sets.includes(S.bases[k].armourSet));
  if (!bases.length) return null;
  const baseKey = bases[Math.floor(rng() * bases.length)];
  const rarity = pickWeighted(D.rarity || { rare: 1 }, rng);
  const ilvl = Math.max(top, level);
  const quality = pickWeighted(LT(rules).qualityWeights, rng);
  const item = rules.rpg.loot.generate(baseKey, rarity, quality, { rng, ilvl, level: ilvl });
  if (!item) return null;
  item.id = `i${Math.floor(rng() * 1e9).toString(36)}`;
  rollOwnAffixes(rules, item, rarity, rng);
  return item;
}

/** One item: Emberveil base, Farhold affixes, item level near `level`, rarity weighted by the table. */
export function rollItem(rules, table, level, rng, magicFind = 0) {
  const cfg = LT(rules);
  const kind = pickWeighted(table.kinds || { armour: 1 }, rng);
  const bases = cfg.kinds[kind] || cfg.kinds.armour;
  const baseKey = bases[Math.floor(rng() * bases.length)];
  // rarity: the table's boost moves weight from normal toward the better ones
  const w = { ...cfg.rarityWeights };
  const boost = (table.rarityBoost || 1) * (1 + Math.max(0, magicFind) / 100);   // worn "magic find" gear lifts the same weights
  for (const r of ['magic', 'rare', 'legendary']) w[r] *= boost;
  let rarity = pickWeighted(w, rng);
  if (table.minRarity && RARITY.indexOf(rarity) < RARITY.indexOf(table.minRarity)) rarity = table.minRarity;
  const quality = pickWeighted(cfg.qualityWeights, rng);
  const [lo, hi] = cfg.itemLevelSpread;
  const ilvl = Math.max(1, level + lo + Math.floor(rng() * (hi - lo + 1)));
  const item = rules.rpg.loot.generate(baseKey, rarity, quality, { rng, ilvl, level });
  if (!item) return null;
  item.id = `i${Math.floor(rng() * 1e9).toString(36)}`;
  // Oathwild's own affixes: % damage, added fire / frost / lightning / poison, attack and cast speed, crushing blow…
  // (data/affixes.json, D6). A weapon gives up some Farhold rows for them; the name is rebuilt from the first of each.
  rollOwnAffixes(rules, item, rarity, rng);
  // proficiency enchantments ("of the Bulwark: can wear plate") on magic-or-better gear
  if (rarity !== 'normal' && item.type !== 'weapon' && rng() < cfg.profAffixChance) {
    const defs = rules.data.proficiency.affixes;
    const def = defs[Math.floor(rng() * defs.length)];
    addProfAffix(item, def);
    item.name = `${item.name.replace(/ of .*$/, '')} ${def.name}`;
  }
  return item;
}

/** Percent from worn, unbroken gear's affixes of one stat (magicFind, xpFind: printed on cards, now real — 2026-11-28). */
export function gearPct(rules, char, stat) {
  let pct = 0;
  for (const it of Object.values(char?.gear || {})) for (const a of (it && !isBroken(rules, it) ? it.affixes : null) || []) if (a.stat === stat) pct += a.value || 0;
  return pct;
}

/** Percent more gold from kills from the worn gear's affixes (goldFind; cond_goldOnEliteKill is a share, so x100). */
export function goldFindOf(rules, char) {
  let pct = 0;
  for (const it of Object.values(char?.gear || {})) for (const a of (it && !isBroken(rules, it) ? it.affixes : null) || []) {
    if (a.stat === 'goldFind') pct += a.value || 0;
    else if (a.stat === 'cond_goldOnEliteKill') pct += (a.value || 0) * 100;
  }
  return pct;
}

/** The share for one player, rolled on their first open. */
export function openFor(rules, c, playerId, { char = null } = {}) {
  if (!c.eligible.includes(playerId)) return { allowed: false, why: 'Nothing in here is yours — you did not help with this one.', gold: 0, items: [], empty: true };
  if (!c.shares[playerId]) {
    const rng = makeRng((c.seed ^ hashStr(String(playerId))) >>> 0);
    const share = rollShare(rules, c.table, c.level, rng, { family: c.family, monster: c.monster, name: c.name, magicFind: char ? gearPct(rules, char, 'magicFind') : 0 });
    // worn "of Fortune" / "of the Plunderer" gear: more gold from every kill (they were printed on the card but did nothing)
    if (c.kind === 'corpse' && char) { const k = goldFindOf(rules, char); if (k) share.gold = Math.round(share.gold * (1 + k / 100)); }
    c.shares[playerId] = { gold: share.gold, items: share.items, opened: true };
  }
  const s = c.shares[playerId];
  return { allowed: true, why: null, gold: s.gold, items: s.items, empty: !s.gold && !s.items.length };
}

export function takeItem(rules, c, playerId, char, itemId) {
  const view = openFor(rules, c, playerId, { char });
  if (!view.allowed) return { ok: false, why: view.why };
  const s = c.shares[playerId];
  const i = s.items.findIndex(it => it.id === itemId);
  if (i < 0) return { ok: false, why: 'That item is not here any more.' };
  const [item] = s.items.splice(i, 1);
  char.bag = char.bag || [];
  return { ok: true, why: null, item: stackInto(char.bag, item) };
}

export function takeGold(c, playerId, char) {
  const s = c.shares[playerId];
  if (!s || !s.gold) return { ok: false, why: 'No gold left here.', gold: 0 };
  const gold = s.gold;
  s.gold = 0;
  char.gold = (char.gold || 0) + gold;
  return { ok: true, why: null, gold };
}

export function takeAll(rules, c, playerId, char) {
  const view = openFor(rules, c, playerId, { char });
  if (!view.allowed) return { ok: false, why: view.why, gold: 0, items: [] };
  const gold = takeGold(c, playerId, char).gold || 0;
  const items = [];
  for (const it of [...c.shares[playerId].items]) items.push(takeItem(rules, c, playerId, char, it.id).item);
  return { ok: true, why: null, gold, items };
}

export const isEmptyFor = (c, playerId) => { const s = c.shares[playerId]; return !!s && !s.gold && !s.items.length; };
/** Every eligible player has opened and emptied their share. */
export const isEmpty = c => c.eligible.every(p => isEmptyFor(c, p));

/**
 * Open a world chest for one player. Chests refill per player: `ws` (world-state.js) remembers when
 * each player last emptied it. Every chest opens freely (owner report #218, 2026-12-01: "Remove lockpicking entirely from
 * the game. Just make those pick-able chests free to open").
 */
export function chestOpenFor(rules, ws, chestId, playerId, now, { char = null } = {}) {
  const def = chestDef(rules, chestId);
  if (!def) return { ok: false, why: 'There is no such chest.' };
  const last = ws.chests?.[chestId]?.[playerId];
  const refill = def.refillMinutes * 60;
  if (last != null && now - last < refill) {
    // still this fill: what the player left behind is still there
    const kept = ws.chestLoot?.[chestId]?.[playerId];
    if (kept && !isEmptyFor(kept, playerId)) return { ok: true, why: null, container: kept, view: openFor(rules, kept, playerId, { char }) };
    const left = Math.ceil((refill - (now - last)) / 60);
    // (owner report #253: no "fills again in 20 minutes" — the page hides an emptied chest until it fills: chestsGone)
    return { ok: false, why: 'Nothing left in it.', refillIn: refill - (now - last), left };
  }
  const c = createContainer({ id: `${chestId}:${playerId}:${last ?? 0}`, kind: 'chest', at: def.at, level: def.level, table: def.table, eligible: [playerId], seed: hashStr(`${chestId}:${last ?? 0}`), name: def.name });
  ws.chests = ws.chests || {};
  (ws.chests[chestId] = ws.chests[chestId] || {})[playerId] = now;
  ws.chestLoot = ws.chestLoot || {};
  (ws.chestLoot[chestId] = ws.chestLoot[chestId] || {})[playerId] = c;
  return { ok: true, why: null, container: c, view: openFor(rules, c, playerId, { char }) };
}

/**
 * The world chests to HIDE for this player (owner report #253, 2026-12-03: "a looted chest says it fills again in 20
 * minutes" — an emptied chest is not drawn at all until it fills again). The server lists the chests within `view`
 * metres that hold something for me (`listed`: ids); a chest in that range and not listed is empty for me. A chest
 * further off keeps what was known of it (the server does not speak of it), so it does not pop in and out at the edge.
 *   chestsGone(prev: Set, chests: [{ id, at }], listed: Set|Map, me: { x, z }, view) → Set of ids
 */
export function chestsGone(prev, chests, listed, me, view) {
  const out = new Set();
  for (const c of chests || []) {
    const near = Math.hypot(c.at[0] - me.x, c.at[1] - me.z) < view - 3;   // (3 m inside the edge: no flicker on its line)
    if (near ? !listed.has(c.id) : prev?.has(c.id)) out.add(c.id);
  }
  return out;
}

/**
 * What a chest will show this player on their next open, without opening it (the glow and prompt colour): the same
 * seed chestOpenFor uses, so the colour never lies. { ready: false } while it refills and nothing is left in it.
 */
export function chestPeek(rules, ws, chestId, playerId, now) {
  const def = chestDef(rules, chestId);
  if (!def) return { ready: false, best: null };
  const last = ws.chests?.[chestId]?.[playerId];
  if (last != null && now - last < def.refillMinutes * 60) {
    const kept = ws.chestLoot?.[chestId]?.[playerId];
    if (kept && !isEmptyFor(kept, playerId)) return { ready: true, best: bestRarity(kept.shares[playerId].items) };
    return { ready: false, best: null };
  }
  const seed = hashStr(`${chestId}:${last ?? 0}`);
  const share = rollShare(rules, def.table, def.level, makeRng((seed ^ hashStr(String(playerId))) >>> 0));
  return { ready: true, best: bestRarity(share.items), key: `${chestId}|${playerId}|${last ?? 0}` };
}

export function chestDef(rules, chestId) {
  for (const r of Object.values(rules.data.regions.regions)) if (r.chests?.[chestId]) return { id: chestId, ...r.chests[chestId] };
  return null;
}
