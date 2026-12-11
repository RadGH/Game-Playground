// Clothes for Oathwild's people and heroes from Tabard's town & trades wardrobe (avatar-3d/tabard js/trades.js, owner O6).
// Pure: the tables come in as arguments (the client loads them; node tests read the JSON), no three.js, no DOM.
//
//   npcClothes(npc, W, I)        a named person of data/npcs.json → their Tabard items, or null to keep the armour outfit
//   townWear(town, W, I)         a hero's chosen town clothes (look.town) → the worn items (no tools), or [] when unknown
//   heroItems(gearItems, look, W, I)  what a hero shows: their armour, or their town clothes over it (look.townOn) with
//                                their own weapons still in the hands. Stats never change: only the drawing does.
//
// O14a (2026-12-06): each named person dresses by their job (npcs.json body.job — a Tabard trades job; body.role for a
// child; body.wear = an outfit id picked by hand, or 'armour' for guards, rangers and fighters who keep their armour).
// The same person gets the same outfit, colour and hat on every visit and for every player: the seed is their id.
// O14b (2026-12-06): a hero picks a town outfit, a colour and a hat in the wardrobe (look.town = { id, colour, hat }) and
// shows it with the "Town clothes" switch (look.townOn); the look travels with the hero, so everyone near sees it.
// O20 (2026-12-08): Tabard's civilian clothing tiers (Plain, Common, Fine, Rich, Splendid; trades.json `tier` / `value` /
// `tiers`): the wardrobe lists the outfits by tier (the new 'civil' ones included); a named person may carry body.wealth
// (a tier 1-5 or a word: 'beggar', 'merchant', 'noble', … or 'auto') to dress at that tier; clothierStock() lists what a
// clothes shop of a kind (trades.json tiers.vendors: ragpicker, clothier, tailor, courtier) could sell, with prices.
import { dressFor, outfitItems, hashOf } from '../../../../avatar-3d/tabard/js/trades.js';

/** The Schedule Kit-style person trades.js reads for one named person. */
export function npcPerson(npc) {
  const b = npc.body || {};
  const role = b.role || (b.age === 'child' ? 'child' : b.age === 'old' ? 'elder' : 'villager');
  return { id: 'oathwild:' + npc.id, job: b.job || null, role, seed: hashOf('oathwild-npc', npc.id) };
}

/** A named person's Tabard items by their job, or null (no table yet, a hand-dressed 'armour' person, nothing fits). */
export function npcClothes(npc, W, I) {
  const b = npc?.body;
  if (!W || !I || !b || b.kind !== 'tabard' || b.wear === 'armour') return null;
  if (!b.job && !b.role && !b.wear) return null;                       // nobody chose: the old outfit (npcs.json body.outfit)
  const d = dressFor(npcPerson(npc), W, I, { sex: b.sex === 'female' ? 'female' : 'male', tools: false, ...(b.wear ? { outfit: b.wear } : {}), ...(b.wealth != null ? { wealth: b.wealth } : {}) });
  return d.items.length ? d.items : null;
}

/** Every outfit a hero may pick in the wardrobe: professions, town clothes and the civilian tiers, finished ones only,
 *  Plain first and Splendid last (tier 0 = not tiered). */
export function townOutfits(W) {
  return Object.entries(W?.outfits || {}).filter(([, o]) => !o.wip && (o.category === 'trade' || o.category === 'town' || o.category === 'civil'))
    .map(([id, o]) => ({ id, name: o.name, category: o.category, colours: o.colours || [], dress: !!o.dress, tier: o.tier || 0, value: o.value || 0 }))
    .sort((a, b) => a.tier - b.tier);
}

/** A tier's name ('Plain' … 'Splendid'), or '' when the table has no tiers. */
export function tierName(W, tier) { return W?.tiers?.levels?.[tier - 1]?.name || ''; }

/** What a clothes shop of a kind (W.tiers.vendors: ragpicker, clothier, tailor, courtier) could sell: its tiers' finished
 *  outfits, cheapest first, priced value x markup (whole coins). [] for an unknown kind. */
export function clothierStock(W, kind) {
  const v = W?.tiers?.vendors?.[kind]; if (!v) return [];
  return townOutfits(W).filter(o => v.tiers.includes(o.tier) && o.category !== 'trade')
    .map(o => ({ ...o, price: Math.max(1, Math.round(o.value * v.markup)) })).sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
}

/** Every hat a hero may wear with town clothes: the hats, hoods and caps of the trades and town outfits (no helmets). */
export function townHats(W, I) {
  const items = I?.items || I || {}, seen = new Set();
  for (const { id } of townOutfits(W)) for (const pid of (I?.sets?.[id]?.items || [])) {
    const it = items[pid];
    if (it && !it.wip && it.slot === 'head' && !/helm/.test(pid)) seen.add(pid);
  }
  return [...seen].map(id => ({ id, name: items[id].name || id }));
}

/** A hero's town clothes (look.town = { id, colour, hat }): hat 'own' (or missing) = the outfit's own, 'none', or a hat id. */
export function townWear(town, W, I) {
  if (!town?.id || !W || !I) return [];
  const hat = !town.hat || town.hat === 'own' ? true : town.hat === 'none' ? false : town.hat;
  return outfitItems(town.id, W, I, { colour: town.colour || null, hat, tools: false }).items;
}

/** What a hero shows: the armour (gear items), or the town clothes over it with the hero's own weapons and shield kept. */
export function heroItems(gearItems, look, W, I) {
  if (!look?.townOn || !look.town) return gearItems;
  const wear = townWear(look.town, W, I);
  if (!wear.length) return gearItems;
  const items = I.items || I;
  const hands = gearItems.filter(id => ['mainhand', 'offhand'].includes(items[id]?.slot));
  return [...wear, ...hands];
}

// ---------------------------------------------------------------- hair (owner report #301, 2026-12-10: "All the NPCs have
// white hair. I don't want any NPCs except maybe specifically 'elders' having white hair.") A natural spread for
// everyone — mostly browns, some black, a few blonds and reds, none so pale it reads white — and grey or white only for
// an elder: the town's Elder (a title or name with "Elder") or a townsperson whose Schedule Kit role is 'elder'.
// Picked by the person's own hash, so the same person has the same hair for every player and on every visit.
export const NPC_HAIR = [
  ['#1f1712', 2], ['#2a1d14', 3], ['#3b2618', 4], ['#4a2e1a', 3], ['#5a3a22', 4], ['#6b4426', 3], ['#7a4f2a', 3],
  ['#8a5a30', 2], ['#a8733c', 2], ['#b98545', 1.5], ['#c89a4e', 1], ['#9a3a22', 1.2], ['#7a2e1a', 1], ['#c4542a', 0.5],
];
export const ELDER_HAIR = ['#c8c3ba', '#d9d5cc', '#a9a49b', '#e8e4dc'];
/** Is this person an elder (the only ones with grey or white hair)? */
export const isElder = npc => npc?.body?.role === 'elder' || /\belder\b/i.test(`${npc?.title || ''} ${npc?.name || ''}`);
/** A person's hair colour from their hash `h` (an unsigned 32-bit number). */
export function npcHair(npc, h) {
  if (isElder(npc)) return ELDER_HAIR[(h >>> 3) % ELDER_HAIR.length];
  const tot = NPC_HAIR.reduce((s, [, w]) => s + w, 0);
  let x = ((h >>> 9) % 10007) / 10007 * tot;
  for (const [c, w] of NPC_HAIR) if ((x -= w) < 0) return c;
  return NPC_HAIR[0][0];
}
