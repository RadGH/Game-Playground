// The clothier (O21, 2026-12-10): everyday clothes bought with gold and worn as town clothes — Tabard's civilian clothing
// tiers (Plain, Common, Fine, Rich, Splendid). Looks only: no outfit changes a number on the character sheet.
// Pure: the table is data/clothier.json (rules.data.clothier, made by tools/clothier-data.mjs from Tabard's trades.json).
//
//   clothierStock(T, vendors)        what a clothier who is these shop kinds (T.vendors: ragpicker, clothier, tailor,
//                                    courtier) sells: [{ id, name, tier, tierName, price, dress, colours }], Plain first,
//                                    cheapest first in a tier. An outfit two kinds both sell costs the lower price.
//   isBoughtClothes(T, id)           true for an outfit that is sold (a civilian tier outfit): the wardrobe only offers
//                                    these once bought. Town and trade outfits stay free in the wardrobe (O14b).
//   ownsClothes(c, id)               the character owns it (c.clothes = [outfit id, …], kept with the character)
//   buyClothes(T, c, vendors, id, { colour })   all-or-nothing: pays, adds it to c.clothes, puts it on (look.town +
//                                    look.townOn). An outfit already owned is put on for free. → { ok, price, wore, why }
//   keepWornClothes(T, c)            a hero who already wore a civilian outfit before the clothier opened keeps it (owned)
//   allowedTown(T, c, town)          the wardrobe's town clothes when the hero may wear them, else null

/** The outfits for sale at a clothier of these shop kinds. */
export function clothierStock(T, vendors) {
  const kinds = (Array.isArray(vendors) ? vendors : [vendors]).map(k => T?.vendors?.[k]).filter(Boolean);
  if (!kinds.length) return [];
  const out = [];
  for (const [id, o] of Object.entries(T.outfits || {})) {
    const prices = kinds.filter(v => v.tiers.includes(o.tier)).map(v => Math.max(1, Math.round(o.value * v.markup)));
    if (!prices.length) continue;
    out.push({ id, name: o.name, tier: o.tier, tierName: tierLabel(T, o.tier), price: Math.min(...prices), dress: !!o.dress, colours: o.colours || [] });
  }
  return out.sort((a, b) => a.tier - b.tier || a.price - b.price || a.name.localeCompare(b.name));
}

/** A tier's name ('Plain' … 'Splendid'), or ''. */
export function tierLabel(T, tier) { return T?.tiers?.find(t => t.tier === tier)?.name || ''; }

export const isBoughtClothes = (T, id) => !!id && !!T?.outfits?.[id];
export const ownsClothes = (c, id) => Array.isArray(c?.clothes) && c.clothes.includes(id);

/** Buy (or, when owned, just put on) an outfit. Changes `c` only when it succeeds. */
export function buyClothes(T, c, vendors, id, { colour = null } = {}) {
  const row = clothierStock(T, vendors).find(o => o.id === id);
  if (!row) return { ok: false, why: 'That is not sold here.' };
  const owned = ownsClothes(c, id);
  const price = owned ? 0 : row.price;
  if ((c.gold || 0) < price) return { ok: false, why: `${row.name} costs ${price} gold; you have ${c.gold || 0}.` };
  const col = colour && row.colours.includes(colour) ? colour : null;
  if (!owned) { c.gold -= price; c.clothes = [...(Array.isArray(c.clothes) ? c.clothes : []), id]; }
  const town = { id, ...(col ? { colour: col } : {}) };
  const hat = c.look?.town?.hat; if (hat) town.hat = hat;            // the hat picked in the wardrobe stays on
  c.look = { ...(c.look || {}), town, townOn: true };
  return { ok: true, price, wore: owned, name: row.name };
}

/** Heroes who wore a civilian outfit from the free wardrobe list (O20) keep it as theirs. → true when it changed `c`. */
export function keepWornClothes(T, c) {
  const id = c?.look?.town?.id;
  if (!isBoughtClothes(T, id) || ownsClothes(c, id)) return false;
  c.clothes = [...(Array.isArray(c.clothes) ? c.clothes : []), id];
  return true;
}

/** The wardrobe may put on any free town / trade outfit, and a sold one only when owned. */
export function allowedTown(T, c, town) {
  if (!town?.id) return null;
  return isBoughtClothes(T, town.id) && !ownsClothes(c, town.id) ? null : town;
}
