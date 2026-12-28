// Far Wilds F5 — crafting. Pure. The ONE reader of data/crafting.json.
//
// A recipe is made at a station from materials of ONE tier (the ring they came from) and gold. Gear is made by
// Oathwild's own item maker (its bases, rarities, qualities and affixes: js/rules/loot.js rules.rpg.loot.generate +
// item-affixes.js rollOwnAffixes), at an item level held inside the material tier's band of levels (the levels of that
// ring) — so a hero far out needs far materials for far-strong gear. Crafted gear is never plain: magic at least, rarer
// with each tier. Draughts go on the belt; travel gear is kept for good and adds to the travel numbers.
//
//   tierBands(D, T)                         → [[lo, hi], …] the item levels of each tier's ring (the last has no top)
//   craftLevel(D, T, tier, heroLevel)       → the item level a crafted piece gets
//   stationsOf(D, ctx)                      → station ids a place offers: { smith, homestead: open stations }
//   recipesAt(D, station)                   → the station's recipes in its groups
//   craftRefusal(rules, D, char, id, tier, stations) → why not, or null
//   craft(rules, D, T, char, id, tier, rng, stations)  → { ok, item? | potion? | travel?, why? }
//   goldFor(D, tier)                        → gold a recipe costs at a tier
//   craftState(fw)                          → fw.craft { travel: { glider: tier }, made: n, xp: { forge: n } }
//   craftSkill(D, fw, station)              → { level, into, need, name } C1: the station's crafting skill
//   gainCraft(D, fw, station, tier)         → { level, up }  after one thing made
//   craftSkillRows(D, fw)                   → every station's skill (the Materials window)
//   beltState(fw) / potionId / potionOf / drink(D, fw, hero, id, now) / beltBest(D, fw, kind)
//   travelGearAdds(D, fw)                   → { glideSink: …, … } what crafted travel gear adds
import { rollOwnAffixes } from '../../../oathwild/js/rules/item-affixes.js';
import { finishCaster } from '../../../oathwild/js/rules/casters.js';
import { levelAt } from './bands.js';
import { hasCost, takeCost, costMissing, matId, TIERS } from './gather.js';

const C = D => D.crafting;

export function tierBands(D, T) {
  const R = D.bands.rings;
  let from = 0;
  return R.map((r, i) => { const lo = levelAt(T, from), hi = r.to != null ? Math.max(lo, levelAt(T, r.to) - 1) : Infinity; from = r.to ?? from; return [lo, i === R.length - 1 ? Infinity : hi]; });
}
export function craftLevel(D, T, tier, heroLevel) {
  const [lo, hi] = tierBands(D, T)[Math.max(0, Math.min(TIERS - 1, tier))];
  return Math.max(lo, Math.min(hi, Math.round(heroLevel || 1)));
}
export const goldFor = (D, tier) => C(D).goldPerTier * (tier + 1) * (tier + 1);
export const recipeOf = (D, id) => C(D).recipes.find(r => r.id === id) || null;
export function recipesAt(D, station) {
  const out = [];
  for (const [g, name] of Object.entries(C(D).groups)) {
    const list = C(D).recipes.filter(r => r.station === station && r.group === g);
    if (list.length) out.push({ group: g, name, list });
  }
  return out;
}
/** stations a place offers: every town's smith is a forge; Hearthstead's finished projects open the rest there. */
export function stationsOf(D, { smith = false, open = [] } = {}) { return [...new Set([...(smith ? ['forge'] : []), ...open])]; }

export function craftState(fw) { const c = (fw.craft ||= {}); c.travel ||= {}; c.made ||= 0; c.xp ||= {}; return c; }

// ------------------------------------------------------------------ C1: a crafting skill per station
const SK = D => C(D).skill || { cap: 50, need: 30, xp: 12, xpTier: 6, rarePerLevel: 0, legendaryPerLevel: 0, qualityPerLevel: 0, ilvlPerLevels: 999, extraBrewEvery: 999, names: {} };
/** XP needed in all to stand at level n (level 1 = 0). */
const xpFor = (D, n) => Math.round(SK(D).need * Math.pow(Math.max(0, n - 1), 1.5));
export function craftSkill(D, fw, station) {
  const S = SK(D), xp = craftState(fw).xp[station] || 0;
  let L = 1; while (L < S.cap && xp >= xpFor(D, L + 1)) L++;
  const lo = xpFor(D, L), hi = L < S.cap ? xpFor(D, L + 1) : lo;
  return { station, name: S.names?.[station] || station, level: L, into: xp - lo, need: hi - lo, xp, max: S.cap };
}
export function gainCraft(D, fw, station, tier) {
  const before = craftSkill(D, fw, station).level, S = SK(D);
  craftState(fw).xp[station] = (craftState(fw).xp[station] || 0) + S.xp + S.xpTier * Math.max(0, tier | 0);
  const after = craftSkill(D, fw, station).level;
  return { level: after, up: after > before };
}
export const craftSkillRows = (D, fw) => Object.keys(C(D).stations).map(st => ({ ...craftSkill(D, fw, st), station: st, stationName: C(D).stations[st].name }));
/** What a skill level does to a piece: rarity and quality weights moved up, a few item levels inside the tier's band. */
export function skillBonus(D, level) {
  const S = SK(D), L = Math.max(0, (level || 1) - 1);
  return { rare: S.rarePerLevel * L, legendary: S.legendaryPerLevel * L, quality: S.qualityPerLevel * L, ilvl: Math.floor(L / Math.max(1, S.ilvlPerLevels)), brew: Math.floor(L / Math.max(1, S.extraBrewEvery)) };
}
export function beltState(fw) { const b = (fw.belt ||= {}); b.potions ||= {}; b.pick ||= 'healing'; b.next ||= 0; return b; }
export const potionId = (kind, tier) => `${kind}${tier}`;
export function potionOf(D, id) {
  const m = /^([a-z]+)(\d)$/.exec(id || ''); if (!m) return null;
  const P = C(D).potions[m[1]]; if (!P || typeof P !== 'object' || !P.name) return null;
  const tier = Number(m[2]);
  return { id, kind: m[1], tier, ...P, word: C(D).tierWords[tier], label: `${C(D).tierWords[tier]} ${P.name.toLowerCase()}` };
}

/** A recipe's name: its Oathwild base's, a draught's or a travel piece's. */
export function recipeName(rules, D, r) {
  if (r.potion) return C(D).potions[r.potion].name;
  if (r.travel) return C(D).travel[r.travel].name;
  return rules.rpg?.data?.items?.[r.base]?.name || rules.data.items?.bases?.[r.base]?.name || rules.data.items?.[r.base]?.name || r.base.replace(/_/g, ' ').replace(/\b\w/, c => c.toUpperCase());
}

export function craftRefusal(rules, D, char, id, tier, stations = []) {
  const r = recipeOf(D, id);
  if (!r) return 'There is no such recipe.';
  if (!stations.includes(r.station)) return `You need a ${C(D).stations[r.station].name.toLowerCase()} for that (${C(D).stations[r.station].where.toLowerCase()}).`;
  if (!(tier >= 0 && tier < TIERS)) return 'Pick a material tier.';
  const fw = char.fw;
  if (r.travel && (craftState(fw).travel[r.travel] ?? -1) >= tier) return `You already have ${C(D).travel[r.travel].name.toLowerCase()} this good or better.`;
  if (r.potion) { const id2 = potionId(r.potion, tier); if ((beltState(fw).potions[id2] || 0) >= C(D).potions.max) return 'Your belt holds no more of those.'; }
  const miss = costMissing(fw, r.cost, tier);
  if (Object.keys(miss).length) return `You need more: ${Object.entries(miss).map(([k, n]) => `${n} ${D.gather.kinds[k].one[tier].toLowerCase()}`).join(', ')}.`;
  if ((char.gold || 0) < goldFor(D, tier)) return `It costs ${goldFor(D, tier)} gold.`;
  if (r.base && (char.bag || []).length >= (D.T?.bagSize ?? 36)) return 'Your bag is full.';
  return null;
}

function pickW(w, rng) { const e = Object.entries(w), tot = e.reduce((s, [, v]) => s + v, 0); let x = rng() * tot; for (const [k, v] of e) { x -= v; if (x <= 0) return k; } return e[e.length - 1][0]; }
export function rarityWeights(D, tier, skill = 1) {
  const w = { ...C(D).rarity }, B = skillBonus(D, skill);
  for (const [k, v] of Object.entries(C(D).rarityPerTier)) w[k] = (w[k] || 0) + v * tier;
  w.rare = (w.rare || 0) + B.rare; w.legendary = (w.legendary || 0) + B.legendary;
  return w;
}
export function qualityWeights(D, skill = 1) {
  const w = { ...C(D).quality }, B = skillBonus(D, skill);
  if ('high' in w) w.high += B.quality; if ('elite' in w) w.elite += B.quality;
  return w;
}

/** Make a piece of gear from an Oathwild base at an item level (crafted: magic or better). */
export function makeGear(rules, D, base, ilvl, tier, rng, skill = 1) {
  const rarity = pickW(rarityWeights(D, tier, skill), rng), quality = pickW(qualityWeights(D, skill), rng);
  let it = rules.rpg.loot.generate(base, rarity, quality, { rng, ilvl, level: ilvl });
  if (!it) return null;
  it.id = `c${Math.floor(rng() * 1e9).toString(36)}`;
  rollOwnAffixes(rules, it, rarity, rng);
  try { it = finishCaster(rules, it) || it; } catch { /* not a caster */ }
  it.crafted = { tier, by: 'you', skill };
  return it;
}

export function craft(rules, D, T, char, id, tier, rng, stations = []) {
  const why = craftRefusal(rules, D, char, id, tier, stations);
  if (why) return { ok: false, why };
  const r = recipeOf(D, id), fw = char.fw;
  const sk = craftSkill(D, fw, r.station).level, B = skillBonus(D, sk);
  let out = null;
  if (r.base) {
    const [, hi] = tierBands(D, T)[Math.max(0, Math.min(TIERS - 1, tier))];
    const it = makeGear(rules, D, r.base, Math.min(hi, craftLevel(D, T, tier, char.level) + B.ilvl), tier, rng, sk);
    if (!it) return { ok: false, why: 'The work went wrong: nothing was used up.' };
    (char.bag ||= []).push(it);
    out = { item: it };
  } else if (r.potion) {
    const b = beltState(fw), pid = potionId(r.potion, tier);
    const n = (r.makes || 1) + B.brew;
    b.potions[pid] = Math.min(C(D).potions.max, (b.potions[pid] || 0) + n);
    out = { potion: potionOf(D, pid), made: n };
  } else if (r.travel) {
    craftState(fw).travel[r.travel] = tier;
    out = { travel: { id: r.travel, tier, ...C(D).travel[r.travel] } };
  }
  takeCost(fw, r.cost, tier);
  char.gold = (char.gold || 0) - goldFor(D, tier);
  craftState(fw).made++;
  const g = gainCraft(D, fw, r.station, tier);
  return { ok: true, ...out, skill: { station: r.station, name: SK(D).names?.[r.station] || r.station, ...g } };
}

/** What crafted travel gear adds to the travel numbers (tier 0 = ×1 … tier 4 = ×5). */
export function travelGearAdds(D, fw) {
  const out = {};
  for (const [id, tier] of Object.entries(fw?.craft?.travel || {})) { const g = C(D)?.travel?.[id]; if (g) for (const [k, v] of Object.entries(g.adds)) out[k] = (out[k] || 0) + v * (tier + 1); }
  return out;
}

// ------------------------------------------------------------------ the belt
/** The best (highest tier) draught of a kind on the belt, or null. */
export function beltBest(D, fw, kind) {
  const b = beltState(fw);
  for (let t = TIERS - 1; t >= 0; t--) if ((b.potions[potionId(kind, t)] || 0) > 0) return potionOf(D, potionId(kind, t));
  return null;
}
export const beltCount = (fw, kind) => Object.entries(beltState(fw).potions).filter(([k]) => k.startsWith(kind)).reduce((s, [, n]) => s + n, 0);
/**
 * Drink the best draught of `kind` (the belt's pick when none given): hero = { hp, maxHp, mp, maxMp } (changed in place).
 * → { ok, why?, potion, healed?, speed?, seconds? }
 */
export function drink(D, fw, hero, kind = null, now = 0) {
  const b = beltState(fw); kind = kind || b.pick;
  const p = beltBest(D, fw, kind);
  if (!p) return { ok: false, why: `No ${C(D).potions[kind]?.name?.toLowerCase() || 'draughts'} on your belt.` };
  if (now < b.next) return { ok: false, why: `Not yet (${Math.ceil(b.next - now)} s).` };
  if (p.heals === 'hp' && hero.hp >= hero.maxHp) return { ok: false, why: 'Your health is full.' };
  if (p.heals === 'mp' && hero.mp >= hero.maxMp) return { ok: false, why: 'Your mana is full.' };
  b.potions[p.id]--; if (b.potions[p.id] <= 0) delete b.potions[p.id];
  b.next = now + p.wait;
  const share = (p.amount || 0) + (p.perTier || 0) * p.tier;
  if (p.heals === 'hp') { const v = Math.round(hero.maxHp * share); hero.hp = Math.min(hero.maxHp, hero.hp + v); return { ok: true, potion: p, healed: v }; }
  if (p.heals === 'mp') { const v = Math.round(hero.maxMp * share); hero.mp = Math.min(hero.maxMp, hero.mp + v); return { ok: true, potion: p, healed: v }; }
  const speed = (p.speed || 0) + (p.perTier || 0) * p.tier, seconds = (p.seconds || 0) + (p.secondsPerTier || 0) * p.tier;
  return { ok: true, potion: p, speed, seconds };
}
export { matId };
