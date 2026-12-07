// Deepmark — Millbridge's trade (round D2): the smith's rack, buying and selling, spare draughts, the healer, gambling
// and the reeve's quest rewards to choose from. Pure (node tests, the browser). Reads data/town.json `shop`, `gamble`
// and `quest`. Prices are Oathwild's (js/game/gear.js buyPrice / sellPrice: value × 2.5 to buy, × 0.4 to sell), so a
// piece is worth the same here as there.
//
//   stockFor(rules, D, TOWN, char)          → the smith's rack (same hero + same trip = same rack)
//   priceToBuy / priceToSell(rules, char, item)
//   buy(rules, D, TOWN, char, id) / sell(rules, char, id)   → { ok, why, item?, gold? }
//   draughtPrice(TOWN, char) / buyDraught(TOWN, char)       → spare draughts (the flask refills from them)
//   heal(char)                                               → the healer: a full flask and full health (free)
//   gambleKinds(rules, D, TOWN, char) → [{ id, name, slot, price }]   gamble(rules, D, TOWN, char, kind, rng) → { ok, item }
//   gambleOdds(TOWN) → [{ rarity, share, words }]
//   questRewards(rules, D, TOWN, char, quest) → [{ id, kind: 'item' | 'gold' | 'draughts', item?, gold?, draughts? }]
import { buyPrice, sellPrice } from '../../../oathwild/js/game/gear.js';
import { canWear } from '../../../oathwild/js/rules/proficiency.js';
import { makeRng } from '../../../oathwild/js/rules/farhold.js';
import { poolAt, baseSlot, usableBase } from './loot.js';
import { slotOpen, openSlots, itemSlot } from './slots.js';
import { retier, addPlusSkill } from './affixes.js';
import { ensureTrip } from './journey.js';

const hashOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Every base the hero's level allows, by the slot it is worn in (only open slots). */
export function basesBySlot(rules, D, level, heroLevel = level) {
  const pool = poolAt(rules, D, level), out = {};
  for (const list of Object.values(pool)) for (const key of list) {
    const s = baseSlot(rules, key);
    if (!s || !slotOpen(D, s === 'ring2' ? 'ring' : s, heroLevel)) continue;
    (out[s] ||= []).push(key);
  }
  return out;
}

/** One piece of a base: Oathwild's maker, then Deepmark's tiers and maybe a +skills line. */
export function makePiece(rules, D, char, baseKey, rarity, ilvl, rng, id) {
  const it = rules.rpg.loot.generate(baseKey, rarity, 'medium', { rng, ilvl, level: ilvl });
  if (!it) return null;
  retier(D, it, rng);
  addPlusSkill(rules, D, it, char?.dm?.cls, rng);
  it.id = id;
  return it;
}

/**
 * Does this hero's class WANT this base (data/class-wants.json)? Armour of the tiers it fights in, its weapon kinds, its
 * off-hand kinds; jewellery always. Oathwild lets anyone wear cloth, so this is stricter than "can wear".
 */
export function wantsBase(rules, D, char, key) {
  const Wn = D.wants?.[char?.dm?.cls]; if (!Wn) return true;
  const I = rules.data.items, w = I.weaponBases[key], a = I.armorBases[key];
  if (w) return w.subtype === 'orb' || w.subtype === 'tome' ? Wn.offhand.includes(w.subtype) : Wn.weapons.includes(w.subtype);
  if (!a) return false;
  if (a.slot === 'ring' || a.slot === 'necklace') return true;
  if (a.slot === 'offhand') return Wn.offhand.includes(key);
  return Wn.armour.includes(a.tier);
}
/** The bases worth offering this hero: wanted by the class and wearable now. */
export const goodBases = (rules, D, char, list, lv) => list.filter(k => wantsBase(rules, D, char, k) && usableBase(rules, char, k, lv));

/** Can this hero wear this piece, in a slot open at their level? (the quest rewards' rule) */
export function fitsHero(rules, D, char, item) {
  const s = itemSlot(item);
  if (s && !slotOpen(D, s === 'ring2' ? 'ring' : s, char.level || 1)) return false;
  return canWear(rules, char, item, { slot: s }).ok;
}

// ---------------------------------------------------------------- the smith's rack
export function stockFor(rules, D, TOWN, char) {
  const trip = ensureTrip(char, TOWN);
  const C = TOWN.shop, lv = char.level || 1;
  const rng = makeRng((hashOf(`${char.name}|${char.dm?.cls}|${trip.restock}`) ^ (char.dm?.worldSeed || 1)) >>> 0);
  const by = basesBySlot(rules, D, lv), slots = Object.keys(by);
  const out = [];
  for (let n = 0; out.length < C.stock && n < C.stock * 6; n++) {
    const slot = slots[n % slots.length];
    let list = by[slot];
    if (rng() < C.usableShare) { const use = goodBases(rules, D, char, list, lv); if (use.length) list = use; }
    const key = list[Math.floor(rng() * list.length)];
    const it = makePiece(rules, D, char, key, rng() < C.magicShare ? 'magic' : 'normal', lv, rng, `shop-${trip.restock}-${out.length}`);
    if (it) out.push(it);
  }
  return out.filter(it => !trip.bought.includes(it.id));
}
export const priceToBuy = (rules, char, item) => buyPrice(rules, char, item);
export const priceToSell = (rules, char, item) => sellPrice(rules, char, item);

export function buy(rules, D, TOWN, char, id) {
  const it = stockFor(rules, D, TOWN, char).find(x => x.id === id);
  if (!it) return { ok: false, why: 'That piece is no longer on the rack.' };
  const price = priceToBuy(rules, char, it);
  if ((char.gold || 0) < price) return { ok: false, why: `You need ${price - (char.gold || 0)} more gold.` };
  char.gold -= price;
  ensureTrip(char, TOWN).bought.push(it.id);
  (char.bag ||= []).push(it);
  return { ok: true, why: null, item: it, gold: price };
}
export function sell(rules, char, id) {
  const i = (char.bag || []).findIndex(x => x.id === id);
  if (i < 0) return { ok: false, why: 'That is not in your bag.' };
  const it = char.bag[i], price = priceToSell(rules, char, it);
  char.bag.splice(i, 1);
  char.gold = (char.gold || 0) + price;
  return { ok: true, why: null, item: it, gold: price };
}

// ---------------------------------------------------------------- draughts and the healer
export const draughtPrice = (TOWN, char) => TOWN.shop.draught + TOWN.shop.draughtPerLevel * ((char.level || 1) - 1);
export function buyDraught(TOWN, char) {
  const trip = ensureTrip(char, TOWN), price = draughtPrice(TOWN, char);
  if (trip.draughts >= TOWN.shop.maxDraughts) return { ok: false, why: `You can carry ${TOWN.shop.maxDraughts} spare draughts.` };
  if ((char.gold || 0) < price) return { ok: false, why: `You need ${price - (char.gold || 0)} more gold.` };
  char.gold -= price; trip.draughts++;
  return { ok: true, why: null, gold: price };
}
/** The healer: the flask full and every wound closed, for nothing. → what changed. */
export function heal(char, TOWN, { hero = null, max = null } = {}) {
  const trip = ensureTrip(char, TOWN);
  const before = trip.flask;
  trip.flask = max ?? hero?.potion?.max ?? trip.flask;
  if (hero?.potion) { hero.potion.left = hero.potion.max; trip.flask = hero.potion.max; }
  const hurt = hero ? hero.maxHp - hero.hp : 0;
  if (hero) { hero.hp = hero.maxHp; hero.mp = hero.maxMp; }
  return { filled: (trip.flask ?? 0) - (before ?? 0), healed: Math.round(hurt) };
}

// ---------------------------------------------------------------- gambling (owner 2026-12-06)
const SLOT_WORDS = { weapon: 'A weapon', offhand: 'An off-hand piece', chest: 'Body armour', legs: 'Leg armour', feet: 'Boots', hands: 'Gloves', ring: 'A ring', necklace: 'A necklace', head: 'A helmet' };
export function gambleKinds(rules, D, TOWN, char) {
  const G = TOWN.gamble, lv = char.level || 1, by = basesBySlot(rules, D, lv);
  return openSlots(D, lv).filter(s => s !== 'ring2' && by[s]?.length).map(s => ({ id: s, slot: s, name: SLOT_WORDS[s] || s, price: gamblePrice(TOWN, char, s) }));
}
export const gamblePrice = (TOWN, char, slot) => { const G = TOWN.gamble; return Math.round((G.base + G.perLevel * ((char.level || 1) - 1)) * (G.slotK[slot] ?? 1)); };
export const gambleOdds = TOWN => TOWN.gamble.odds.map(([rarity, share]) => ({ rarity, share, words: TOWN.gamble.words[rarity] }));
export function rollRarity(TOWN, rng) {
  let r = rng();
  for (const [rarity, share] of TOWN.gamble.odds) { r -= share; if (r <= 0) return rarity; }
  return TOWN.gamble.odds[0][0];
}
export function gamble(rules, D, TOWN, char, slot, rng) {
  const kind = gambleKinds(rules, D, TOWN, char).find(k => k.id === slot);
  if (!kind) return { ok: false, why: 'That is not on offer at your level.' };
  if ((char.gold || 0) < kind.price) return { ok: false, why: `You need ${kind.price - (char.gold || 0)} more gold.` };
  const G = TOWN.gamble, lv = char.level || 1;
  const ilvl = Math.max(1, lv + G.ilvl[0] + Math.floor(rng() * (G.ilvl[1] - G.ilvl[0] + 1)));
  let list = basesBySlot(rules, D, Math.max(lv, ilvl), lv)[slot] || [];
  if (rng() < G.usableShare) { const use = goodBases(rules, D, char, list, ilvl); if (use.length) list = use; }
  const key = list[Math.floor(rng() * list.length)];
  const rarity = rollRarity(TOWN, rng);
  const trip = ensureTrip(char, TOWN);
  const it = makePiece(rules, D, char, key, rarity, ilvl, rng, `gamble-${trip.gambles = (trip.gambles || 0) + 1}-${Math.floor(rng() * 1e6)}`);
  if (!it) return { ok: false, why: 'The deal fell through. Nothing was paid.' };
  char.gold -= kind.price;
  (char.bag ||= []).push(it);
  return { ok: true, why: null, item: it, gold: kind.price };
}

// ---------------------------------------------------------------- quest rewards to choose from (owner 2026-12-06)
/**
 * "Quests should give multiple rewards to choose from to help encourage getting correct gear, not stuff for other
 * classes": `count` pieces (data quest.reward.choices) the hero's class can wear now, each for a different open slot,
 * made at the quest's level (magic, one rare), plus one plain option (gold or spare draughts). Same hero + quest =
 * same offer (seeded), so closing the window and coming back shows the same choices.
 */
export function questRewards(rules, D, TOWN, char, quest = TOWN.quest) {
  const R = quest.reward, lv = Math.max(char.level || 1, quest.level || 1);
  const rng = makeRng((hashOf(`${quest.id}|${char.name}|${char.dm?.cls}`) ^ (char.dm?.worldSeed || 1)) >>> 0);
  const by = basesBySlot(rules, D, lv, char.level || 1);
  const slots = Object.keys(by).sort(() => rng() - 0.5);
  const out = [];
  for (const slot of slots) {
    if (out.length >= R.choices) break;
    const use = goodBases(rules, D, char, by[slot], lv);
    if (!use.length) continue;
    for (let t = 0; t < 6; t++) {
      const key = use[Math.floor(rng() * use.length)];
      const it = makePiece(rules, D, char, key, out.length === 0 ? 'rare' : 'magic', lv, rng, `q-${quest.id}-${out.length}`);
      if (it && fitsHero(rules, D, char, it) && wantsBase(rules, D, char, it.baseKey)) { out.push({ id: it.id, kind: 'item', item: it }); break; }
    }
  }
  out.push(rng() < 0.5 ? { id: `q-${quest.id}-gold`, kind: 'gold', gold: R.gold * 2 } : { id: `q-${quest.id}-draughts`, kind: 'draughts', draughts: R.draughts + 2 });
  return out;
}
