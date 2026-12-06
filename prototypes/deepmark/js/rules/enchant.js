// Deepmark — disenchanting and enchanting (round D3, owner 2026-12-06: "Add: Gambling system, disenchant, and
// enchanting"). Pure (node tests, the browser). The ONE reader of data/enchanting.json.
//
// Materials live on the hero as stacks: char.dm.mats { dust, shard, heart } (the bag) and char.dm.stash.mats (the inn's
// strongbox); the enchanter spends from the bag first, then the stash.
// The one promise: an enchant never gives what the item's level could not roll. Every new or re-rolled number comes from
// Deepmark's tiers open at the item's level (affixes.js tiersOpen / data/affix-tiers.json), every new line is an affix
// the item's own maker could have put on it (Farhold's pool for that base + rarity + item level, Oathwild's own rows
// for that kind of piece), and +skills lines only where affix-tiers.json allows them for this slot and item level.
//
//   matsOf(char) / matsTotal(char) / addMats(char, m) / payMats(char, m)
//   disenchantYield(D, item)                → null (refused) | { dust: [lo, hi], shard?, heart? } the range it breaks into
//   disenchantRefusal(D, item)              → why not, or null
//   needsConfirm(D, item)                   → true for rare and better ('Break <name>? This cannot be undone.')
//   disenchant(rules, D, char, id, rng, { confirmed }) → { ok, why, ask?, got: { dust, shard, heart } }
//   enchantRefusal(D, item)                 → why this piece cannot be enchanted at all, or null
//   lineSlots(D, item) / linesOf(item)      → how many lines its rarity may carry / its rolled lines (index into affixes)
//   enchantCost(D, item, service, { plus }) → { dust, shard, heart, gold }
//   addOptions(rules, D, item, { plus, cls }) / replaceOptions(rules, D, item, i, { plus, cls })
//                                          → [{ stat, name, chance, tiers: [{ n, lo, hi, chance }], plus? }]  EXACTLY what can come out
//   rerollRange(D, item, i)                 → { lo, hi, tier, of } the number's range
//   canAfford(char, cost)                   → { ok, why }
//   enchant(rules, D, char, item, service, { line, plus, rng }) → { ok, why, line?, before? }   service = 'add' | 'reroll' | 'replace'
import { tiersOpen, tierWeights, rollTier, roundAffix } from './affixes.js';
import { itemSlot } from './slots.js';
import { treesOf } from './ranks.js';
import { gearClass, makeAffix, isRetired } from '../../../oathwild/js/rules/item-affixes.js';

const E = D => D.enchanting;
const MATS = ['dust', 'shard', 'heart'];
export const rarityOf = it => (it?.setId ? 'set' : it?.isUnique ? 'unique' : it?.rarity || 'normal');
const RANK = { normal: 0, magic: 1, rare: 2, legendary: 3, set: 3, unique: 3 };

// ---------------------------------------------------------------- materials (stacks)
export function matsOf(char) {
  char.dm ||= {};
  const m = char.dm.mats ||= {};
  for (const k of MATS) m[k] = Math.max(0, Math.floor(m[k] || 0));
  return m;
}
export function stashMats(char) {
  char.dm ||= {};
  const s = char.dm.stash ||= { items: [], mats: {} };
  s.items ||= []; s.mats ||= {};
  for (const k of MATS) s.mats[k] = Math.max(0, Math.floor(s.mats[k] || 0));
  return s.mats;
}
/** What the enchanter can spend: the bag's stacks and the stash's. */
export const matsTotal = char => { const a = matsOf(char), b = stashMats(char); return Object.fromEntries(MATS.map(k => [k, a[k] + b[k]])); };
export function addMats(char, got) { const m = matsOf(char); for (const k of MATS) m[k] += Math.max(0, Math.floor(got?.[k] || 0)); return m; }
/** Take `cost` from the bag first, then the stash (call canAfford first). */
export function payMats(char, cost) {
  const a = matsOf(char), b = stashMats(char);
  for (const k of MATS) { let n = cost?.[k] || 0; const fromBag = Math.min(a[k], n); a[k] -= fromBag; n -= fromBag; b[k] -= Math.min(b[k], n); }
}

// ---------------------------------------------------------------- disenchant
export function disenchantRefusal(D, item) {
  if (!item) return 'Choose a piece from your bag.';
  const row = E(D).disenchant[rarityOf(item)];
  if (!row) return 'A common piece holds no magic to draw out. Sell it to the smith instead.';
  return null;
}
export function disenchantYield(D, item) {
  if (disenchantRefusal(D, item)) return null;
  const row = E(D).disenchant[rarityOf(item)], bonus = Math.floor((row.perIlvl || 0) * (item.ilvl || 1));
  const out = {};
  for (const k of MATS) if (row[k]) out[k] = k === 'dust' ? [row[k][0] + bonus, row[k][1] + bonus] : [row[k][0], row[k][1]];
  return out;
}
export const needsConfirm = (D, item) => RANK[rarityOf(item)] >= RANK[E(D).disenchant.confirmFrom || 'rare'];
export function disenchant(rules, D, char, id, rng, { confirmed = false } = {}) {
  const i = (char.bag || []).findIndex(x => x.id === id);
  if (i < 0) return { ok: false, why: 'That is not in your bag. Worn gear has to come off first.' };
  const it = char.bag[i], why = disenchantRefusal(D, it);
  if (why) return { ok: false, why };
  if (needsConfirm(D, it) && !confirmed) return { ok: false, ask: true, why: `Break ${it.name}? This cannot be undone.` };
  const Y = disenchantYield(D, it), got = {};
  for (const [k, [lo, hi]] of Object.entries(Y)) got[k] = lo + Math.floor(rng() * (hi - lo + 1));
  char.bag.splice(i, 1);
  addMats(char, got);
  return { ok: true, why: null, got, item: it };
}

// ---------------------------------------------------------------- the lines an item carries
/** Its rolled lines (not the base's own properties, not a caster's element): [{ i, a }]. */
export const linesOf = item => (item?.affixes || []).map((a, i) => ({ i, a })).filter(({ a }) => !a.baseIntrinsic && !a.intrinsic);
export const lineSlots = (D, item) => E(D).enchant.slots[rarityOf(item)] ?? 0;
export function enchantRefusal(D, item) {
  if (!item) return 'Choose a piece.';
  const r = rarityOf(item);
  if (E(D).enchant.never.includes(r)) return r === 'normal' ? 'A common piece cannot hold an enchantment. Find or buy a magic one.' : `A ${r === 'set' ? 'set piece' : 'unique piece'} keeps the powers it was made with.`;
  return null;
}

// ---------------------------------------------------------------- what can come out
const fams = D => D.tiers.families;
const plusFams = D => D.tiers.plus;
/** The stats this piece's own maker could put on it at its item level: Farhold's pool + Oathwild's rows, Deepmark's tiers only. */
export function possibleStats(rules, D, item) {
  const ilvl = item.ilvl || 1, out = new Set();
  const base = rules.rpg.loot.base?.(item.baseKey);
  if (base) for (const a of rules.rpg.loot.pool(base, item.rarity || 'magic', { ilvl })) if (fams(D)[a.stat] && !isRetired(rules, a)) out.add(a.stat);
  const kind = gearClass(item);
  for (const r of rules.data.affixes.rows) {
    if (!fams(D)[r.stat] || ilvl < (r.minIlvl || 1)) continue;
    if (r.on.includes(kind) || (item.type === 'weapon' && r.on.includes('weapon'))) out.add(r.stat);
  }
  return [...out].filter(s => tiersOpen(D, s, ilvl).length);
}
const plusSlot = item => (item?.type === 'weapon' && itemSlot(item) === 'weapon' ? 'weapon' : itemSlot(item));
/** The +skills kinds this piece may take (slot, item level, rarity), with their drop chance as the weight. */
export function possiblePlus(D, item) {
  const s = plusSlot(item), r = rarityOf(item), ilvl = item.ilvl || 1;
  return Object.entries(plusFams(D)).filter(([stat, P]) => P.on.includes(s) && (P.chance[r] || 0) > 0 && tiersOpen(D, stat, ilvl).length).map(([stat, P]) => ({ stat, weight: P.chance[r] }));
}
function tierChances(D, stat, ilvl) {
  const open = tiersOpen(D, stat, ilvl), w = tierWeights(D, open.length), sum = w.reduce((a, b) => a + b, 0);
  return open.map((t, k) => ({ n: t.n, lo: t.lo, hi: t.hi, chance: w[k] / sum }));
}
function optionsFor(rules, D, item, exclude, { plus = false } = {}) {
  const ilvl = item.ilvl || 1;
  if (plus) {
    const have = new Set((item.affixes || []).map(a => a.stat));
    const P = possiblePlus(D, item).filter(p => !have.has(p.stat)), sum = P.reduce((a, b) => a + b.weight, 0);
    return P.map(p => ({ stat: p.stat, name: plusFams(D)[p.stat].name, plus: true, chance: p.weight / sum, tiers: tierChances(D, p.stat, ilvl) }));
  }
  const S = possibleStats(rules, D, item).filter(s => !exclude.has(s));
  return S.map(stat => ({ stat, name: fams(D)[stat].name, chance: 1 / S.length, tiers: tierChances(D, stat, ilvl) }));
}
export function addOptions(rules, D, item, { plus = false } = {}) {
  return optionsFor(rules, D, item, new Set((item.affixes || []).map(a => a.stat)), { plus });
}
/** A replaced line becomes a DIFFERENT affix (never the stat it had, never one the piece already carries). */
export function replaceOptions(rules, D, item, i, { plus = false } = {}) {
  return optionsFor(rules, D, item, new Set((item.affixes || []).map(a => a.stat)), { plus });
}
export function rerollRange(D, item, i) {
  const a = item?.affixes?.[i];
  if (!a?.dm || !(fams(D)[a.stat] || plusFams(D)[a.stat])) return null;
  return { lo: a.dm.lo, hi: a.dm.hi, tier: a.dm.tier, of: a.dm.of };
}

// ---------------------------------------------------------------- costs
export function enchantCost(D, item, service, { plus = false } = {}) {
  const C = E(D).enchant, S = C[service], r = rarityOf(item);
  const k = (1 + C.ilvlK * (item.ilvl || 1)) * (C.rarityK[r] ?? 1);
  const n = v => (v ? Math.max(1, Math.round(v * k)) : 0);
  return { dust: n(S.dust), shard: n(S.shard), heart: plus ? C.plusSkills.heart : 0, gold: n(S.gold) };
}
const MAT_NAME = { dust: 'Arcane dust', shard: 'Glimmer shards', heart: 'Starhearts' };
export function canAfford(char, cost) {
  const have = matsTotal(char);
  for (const k of MATS) if ((cost[k] || 0) > have[k]) return { ok: false, why: `You need ${cost[k] - have[k]} more ${MAT_NAME[k].toLowerCase()}.` };
  if ((cost.gold || 0) > (char.gold || 0)) return { ok: false, why: `You need ${cost.gold - (char.gold || 0)} more gold.` };
  return { ok: true, why: null };
}

// ---------------------------------------------------------------- the work
function pickBy(list, w, rng) { const sum = list.reduce((s, x) => s + w(x), 0); let r = rng() * sum; for (const x of list) { r -= w(x); if (r <= 0) return x; } return list[list.length - 1]; }
/** A new line of `stat` rolled from the tiers open at the item's level, shaped like the line its own maker would write. */
function makeLine(rules, D, item, stat, rng, cls) {
  const ilvl = item.ilvl || 1, r = rollTier(D, stat, ilvl, rng);
  if (!r) return null;
  const dm = { tier: r.tier, of: r.of, lo: r.lo, hi: r.hi };
  if (plusFams(D)[stat]) {
    const line = { id: `dm:${stat}`, stat, value: r.value, dm, own: true, ench: true };
    if (stat === 'dmSkill') { const all = treesOf(D, cls).flatMap(t => t.skills.map(([s]) => s)); line.skill = all[Math.floor(rng() * all.length)]; line.cls = cls; }
    if (stat === 'dmTree') { const tr = treesOf(D, cls); line.tree = tr[Math.floor(rng() * tr.length)].id; line.cls = cls; }
    return line;
  }
  const base = rules.rpg.loot.base?.(item.baseKey);
  const def = base ? rules.rpg.loot.pool(base, item.rarity || 'magic', { ilvl }).find(a => a.stat === stat) : null;
  if (def) return { ...def, value: r.value, min: r.lo, max: r.hi, ilvl, tier: 'plain', dm, ench: true };
  return { ...makeAffix(rules, stat, r.value, { ilvl }), dm, ench: true };
}
/**
 * One service, paid for and done. `line` = the affix index for reroll / replace; `plus` = a +skills line (add / replace;
 * costs a Starheart on top). The item is changed in place (it stays where it is: bag, stash or worn).
 */
export function enchant(rules, D, char, item, service, { line = null, plus = false, rng } = {}) {
  const why0 = enchantRefusal(D, item);
  if (why0) return { ok: false, why: why0 };
  if (!['add', 'reroll', 'replace'].includes(service)) return { ok: false, why: 'The enchanter does not know that work.' };
  const cls = char?.dm?.cls;
  const lines = linesOf(item);
  if (service === 'add' && lines.length >= lineSlots(D, item)) return { ok: false, why: `A ${rarityOf(item)} piece carries ${lineSlots(D, item)} lines at most. Replace one instead.` };
  if (service !== 'add' && !lines.some(l => l.i === line)) return { ok: false, why: 'Choose one of its lines.' };
  if (service === 'reroll' && !rerollRange(D, item, line)) return { ok: false, why: 'That line has no tiers to roll in. Replace it instead.' };
  if (plus && service === 'reroll') plus = false;
  const opts = service === 'add' ? addOptions(rules, D, item, { plus }) : service === 'replace' ? replaceOptions(rules, D, item, line, { plus }) : null;
  if (opts && !opts.length) return { ok: false, why: plus ? 'No skill line can go on this piece at its level.' : 'Nothing else could go on this piece at its level.' };
  const cost = enchantCost(D, item, service, { plus });
  const pay = canAfford(char, cost);
  if (!pay.ok) return pay;
  let made = null, before = null;
  if (service === 'reroll') {
    const a = item.affixes[line], R = rerollRange(D, item, line);
    before = { ...a };
    const unit = fams(D)[a.stat]?.unit || 'flat';
    a.value = plusFams(D)[a.stat] ? R.lo + Math.floor(rng() * (R.hi - R.lo + 1)) : roundAffix(a.stat, unit, R.lo + rng() * (R.hi - R.lo));
    a.ench = true;
    made = a;
  } else {
    const pick = pickBy(opts, o => o.chance, rng);
    made = makeLine(rules, D, item, pick.stat, rng, cls);
    if (!made) return { ok: false, why: 'The enchantment would not take. Nothing was paid.' };
    if (service === 'add') item.affixes = [...(item.affixes || []), made];
    else { before = item.affixes[line]; item.affixes = item.affixes.map((a, k) => (k === line ? made : a)); }
  }
  payMats(char, cost);
  char.gold = (char.gold || 0) - cost.gold;
  item.enchanted = (item.enchanted || 0) + 1;
  return { ok: true, why: null, line: made, before, cost };
}
