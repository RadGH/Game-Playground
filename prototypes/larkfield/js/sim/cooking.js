// Larkfield — cooking and the day's buff (PLAN §2.11). PURE. The farmhouse stove cooks recipes of up to 3 ingredients
// (the Cottage kitchen 5), a campfire 2. Ingredients come from the bag; staples are bought, never made. Every dish
// restores energy and some add ONE buff for the rest of the day (a new dish replaces it). Numbers: data/recipes.json
// (+ its _buffs), tuning cook.minutes.
//
//   recipeRows(data)                          [id, row] of every recipe
//   matchNeeds(bag, data, recipe)             → { ok, take: [{ slot, item, q, n }], missing: [need] } (specific needs first)
//   cookView(data, player, { kitchen })       the cooking window: every known recipe, can I cook it, what is missing
//   cook(player, recipeId, ctx)               → { ok, why?, dish: { item, q, n }, xp, minutes, used, first }
//   eatValue(data, player, itemId, q)         → { energy, buff } (Hearty, Cooking level, quality, a warm start's first meal)
//   eat(player, itemId, q, data, { minute })  restore energy and set the buff → { energy, buff }
//   buffValue(player, key, data)              the day's buff effect (hard_worker → maxEnergy 20 …)
//   tvRecipe(data, week)                      the Wednesday cooking show's dish for a week of the year
import { tune } from './clock.js';
import { itemOf, hasTag, take, add, room, count } from './items.js';

export const recipeRows = data => Object.entries(data?.recipes || {}).filter(([k]) => !k.startsWith('_'));
export const KITCHENS = Object.freeze({ stove: 3, kitchen: 5, campfire: 2 });

const matches = (data, need, id) => need.item ? id === need.item : need.any ? need.any.includes(id) : need.tags ? need.tags.some(t => hasTag(data, id, t)) : hasTag(data, id, need.tag);
const specificity = n => (n.item ? 0 : n.any ? 1 : n.tag ? 2 : 3);

/** Which bag slots a recipe would use (lowest quality first, specific needs first, an item never counts twice). */
export function matchNeeds(bag, data, recipe) {
  const left = bag.map(s => (s ? { ...s } : null));
  const takeList = [], missing = [];
  const needs = recipe.needs.map((n, i) => ({ ...n, i })).sort((a, b) => specificity(a) - specificity(b) || a.i - b.i);
  for (const need of needs) {
    let want = need.n || 1;
    const slots = left.map((s, i) => [s, i]).filter(([s]) => s && s.n > 0 && matches(data, need, s.item) && itemOf(data, s.item)?.kind !== 'seed').sort((a, b) => a[0].q - b[0].q || a[1] - b[1]);
    for (const [s, i] of slots) { if (!want) break; const k = Math.min(want, s.n); s.n -= k; want -= k; takeList.push({ slot: i, item: s.item, q: s.q, n: k }); }
    if (want) missing.push({ ...need, n: want });
  }
  return { ok: !missing.length, take: takeList, missing };
}

const slotsOf = r => r.needs.reduce((a, n) => a + (n.n || 1), 0);
export const knows = (p, id, data) => (p?.recipes || []).includes(id) || !!data.recipes?.[id]?.source?.start;

export function cookView(data, p, { kitchen = 'stove' } = {}) {
  const cap = KITCHENS[kitchen] ?? 3;
  const rows = [];
  for (const [id, r] of recipeRows(data)) {
    if (!knows(p, id, data)) continue;
    const m = matchNeeds(p.bag, data, r);
    const why = r.campfire && kitchen !== 'campfire' ? 'Cooked over a campfire' : slotsOf(r) > cap ? (kitchen === 'campfire' ? 'Needs a kitchen' : 'Needs the Cottage kitchen') : !m.ok ? 'Missing ingredients' : null;
    rows.push({ id, name: r.name, energy: r.energy, buff: r.buff || null, sell: r.sell, slots: slotsOf(r), ok: !why, ...(why ? { why } : {}), missing: m.missing.map(n => ({ item: n.item || null, tag: n.tag || null, any: n.any || n.tags || null, n: n.n || 1 })), uses: m.take.map(({ item, q, n }) => ({ item, q, n })), cooked: p.cooked?.[id] || 0 });
  }
  rows.sort((a, b) => Number(b.ok) - Number(a.ok) || (a.name < b.name ? -1 : 1));
  return { kitchen, slots: cap, rows, buffs: data.recipes?._buffs || {} };
}

/**
 * Cook one dish. ctx = { data, kitchen, rng, perks, level (Cooking) }. All-or-nothing: the bag must take the dish.
 * Quick cook: no game time and 15 % to keep an ingredient; Double serving: 20 % two dishes; Cooking 8: +1 tier.
 */
export function cook(p, id, { data, kitchen = 'stove', rng = null, perks = [], level = 1 } = {}) {
  const r = data.recipes?.[id];
  if (!r || id.startsWith('_')) return { ok: false, why: 'No such recipe' };
  if (!knows(p, id, data)) return { ok: false, why: "You don't know that one yet" };
  if (r.campfire && kitchen !== 'campfire') return { ok: false, why: 'Cooked over a campfire' };
  if (slotsOf(r) > (KITCHENS[kitchen] ?? 3)) return { ok: false, why: kitchen === 'campfire' ? 'Needs a kitchen' : 'Needs the Cottage kitchen' };
  const m = matchNeeds(p.bag, data, r);
  if (!m.ok) return { ok: false, why: 'Missing ingredients', missing: m.missing };
  const qs = m.take.flatMap(t => Array(t.n).fill(t.q));
  let q = Math.round(qs.reduce((a, b) => a + b, 0) / Math.max(1, qs.length));
  if (level >= 8) q = Math.min(3, q + 1);
  const n = perks.includes('double_serving') && rng?.chance(0.2) ? 2 : 1;
  // the dish needs room once the ingredients are gone
  const probe = p.bag.map(s => (s ? { ...s } : null));
  for (const t of m.take) take(probe, t.item, t.n, t.q);
  if (room(probe, data, id, q) < n) return { ok: false, why: 'Your bag is full' };
  const keep = perks.includes('quick_cook') && rng?.chance(0.15) ? m.take[Math.floor(rng.next() * m.take.length)] : null;
  for (const t of m.take) take(p.bag, t.item, t.n - (keep === t ? 1 : 0), t.q);
  add(p.bag, data, id, q, n);
  const first = !p.cooked?.[id];
  (p.cooked ||= {})[id] = (p.cooked[id] || 0) + n;
  return { ok: true, dish: { item: id, q, n }, xp: first ? 15 : 3, first, minutes: perks.includes('quick_cook') ? 0 : tune(data, 'cook.minutes', 10), used: m.take.map(({ item, q: qq, n: nn }) => ({ item, q: qq, n: nn })), kept: keep ? keep.item : null };
}

const QUALITY_ENERGY = [1, 1.1, 1.2, 1.35];
/** What eating it does: energy × (1 + Hearty 0.2 + 0.02 a Cooking level above 1) × quality; a warm start's first meal +50 %. */
export function eatValue(data, p, id, q = 0) {
  const it = itemOf(data, id);
  if (!it?.eat) return null;
  let e = it.eat.energy;
  if (it.kind === 'dish') {
    const lv = p?.skills?.cooking?.level ?? 1, perks = Object.values(p?.perks || {}).flatMap(x => Object.values(x || {}));
    e *= (1 + (perks.includes('hearty') ? 0.2 : 0) + 0.02 * (lv - 1)) * (QUALITY_ENERGY[q] || 1);
  }
  if (p?.warm && !p.warm.ate) e *= 1.5;
  return { energy: Math.round(e), buff: it.kind === 'dish' ? data.recipes?.[id]?.buff || null : null };
}

/** Eat: energy (never over the bar) and the dish's buff (until bed; Lasting flavour: until 12:00 tomorrow). */
export function eat(p, id, q, data, { minute = 0, perks = [] } = {}) {
  const v = eatValue(data, p, id, q);
  if (!v) return null;
  if (p.warm) p.warm.ate = true;
  if (v.buff) {
    const sig = perks.includes('signature_dish') && p.signature === id;
    p.buff = { id: v.buff, from: id, until: perks.includes('lasting_flavour') ? 'noon' : 'day', ...(sig ? { double: true } : {}), at: minute };
  }
  return v;
}

/** One effect of the day's buff (data/recipes.json _buffs[id][key]; Signature dish doubles it). */
export function buffValue(p, key, data) {
  const b = p?.buff;
  if (!b?.id) return 0;
  const row = data.recipes?._buffs?.[b.id];
  const v = row?.[key] ?? 0;
  return b.double ? v * 2 : v;
}

/** The Wednesday cooking show: the dish whose source.tv is this week of the year (else the latest one before it). */
export function tvRecipe(data, week) {
  let best = null;
  for (const [id, r] of recipeRows(data)) { const w = r.source?.tv; if (w && w <= week && (!best || w > best.w)) best = { id, w }; }
  return best?.id || null;
}
