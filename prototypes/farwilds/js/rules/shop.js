// Far Wilds C5 — the general store and the travelling merchant. Pure. The ONE reader of data/shops.json.
//
//   storeStock(D, ringIndex)                       → [{ id, kind: 'draught' | 'food', ref, name, price, icon, colour }]
//   merchantStock(rules, D, seed, ev)              → [{ id, kind: 'gear' | 'mat' | 'draught', ref, name, price, item? }]
//   buyRefusal(D, char, row, { bagSize })          → null | a plain reason
//   buy(D, char, row, { bagSize, day })            → { ok, why?, got }   (gold taken, the thing given; a gear row once a day)
//   shopState(fw)                                  → fw.shop { day, bought: [ids] }
import { makeGear, potionId, potionOf, beltState } from './craft.js';
import { matId, matOf, addMats, TIERS } from './gather.js';
import { addFood } from './travel.js';

const S = D => D.shops;
function rngOf(...a) {
  let h = 2166136261 >>> 0;
  for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } }
  return () => { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function shopState(fw) { const s = (fw.shop ||= { day: -1, bought: [] }); s.bought ||= []; return s; }

export function storeStock(D, ringIndex = 0) {
  const out = [], top = Math.max(0, Math.min(S(D).draughtTiers, ringIndex | 0));
  for (const kind of S(D).storeKinds) for (let t = 0; t <= top; t++) {
    const p = potionOf(D, potionId(kind, t)); if (!p) continue;
    out.push({ id: `store-${p.id}`, kind: 'draught', ref: p.id, name: p.label.replace(/^./, c => c.toUpperCase()), price: S(D).draughtPrice * (t + 1) * (t + 1), icon: 'flask', colour: p.colour });
  }
  for (const [id, F] of Object.entries(D.travel.foods || {})) {
    if (id.startsWith('_') || !F?.name) continue;
    out.push({ id: `store-food-${id}`, kind: 'food', ref: id, name: F.name, price: S(D).foodPrice, icon: 'paw', colour: F.colour || '#c9a27a' });
  }
  return out;
}

function pickW(w, r) { const e = Object.entries(w), tot = e.reduce((s, [, v]) => s + v, 0); let x = r() * tot; for (const [k, v] of e) { x -= v; if (x <= 0) return k; } return e[e.length - 1][0]; }

/** The wagon's goods for one event (its day, ring and level): gear made like the forge's but rare or better. */
export function merchantStock(rules, D, seed, ev) {
  const M = S(D).merchant, r = rngOf(seed, ev.id, 'wagon'), out = [];
  const bases = [...new Set((D.crafting.recipes || []).filter(x => x.base).map(x => x.base))];
  const ri = Math.max(0, D.bands.rings.findIndex(x => x.id === ev.ring));
  for (let k = 0; k < M.gear && bases.length; k++) {
    const base = bases[Math.floor(r() * bases.length)], rarity = pickW(M.rarity, r), quality = pickW(M.quality, r);
    const gr = rngOf(seed, ev.id, 'gear', k);
    let it = null;
    try {
      it = rules.rpg.loot.generate(base, rarity, quality, { rng: gr, ilvl: ev.level, level: ev.level });
      if (it) it.id = `m${ev.id.replace(/\W/g, '')}${k}`;
    } catch { it = null; }
    if (!it) { try { it = makeGear(rules, D, base, ev.level, Math.min(4, ri), gr, 10); } catch { it = null; } }
    if (!it) continue;
    delete it.crafted;
    it.bought = 'merchant';
    const price = Math.max(10, Math.round(M.gearPrice * Math.max(1, ev.level) * (M.rarityMul[it.rarity] || M.rarityMul.rare) * (it.quality === 'elite' ? 1.4 : it.quality === 'high' ? 1.15 : 1)));
    out.push({ id: `${ev.id}-g${k}`, kind: 'gear', ref: it.id, name: it.name, price, item: it, once: true });
  }
  const kinds = ['ore', 'crystal', 'herb', 'hide', 'wood'];
  for (let k = 0; k < M.mats; k++) {
    const t = Math.min(TIERS - 1, ri + 1), id = matId(kinds[Math.floor(r() * kinds.length)], t), m = matOf(D, id);
    if (!m || out.some(o => o.ref === id)) continue;
    out.push({ id: `${ev.id}-m${k}`, kind: 'mat', ref: id, n: 3, name: `3 × ${m.name}`, price: M.matPrice * (t + 1) * (t + 1), once: true });
  }
  const dr = M.draughts, p = potionOf(D, potionId(dr.kind, Math.min(4, Math.max(0, ri) + dr.tierUp)));
  if (p) out.push({ id: `${ev.id}-d`, kind: 'draught', ref: p.id, n: dr.n, name: `${dr.n} × ${p.label}`, price: Math.round(S(D).draughtPrice * (p.tier + 1) * (p.tier + 1) * dr.n * dr.price), once: true, colour: p.colour });
  return out;
}

export function buyRefusal(D, char, row, { bagSize = 36, day = 0 } = {}) {
  if (!row) return 'Not for sale.';
  const st = shopState(char.fw);
  if (row.once && st.day === day && st.bought.includes(row.id)) return 'Sold. Come back another day.';
  if ((char.gold || 0) < row.price) return `It costs ${row.price} gold.`;
  if (row.kind === 'gear' && (char.bag || []).length >= bagSize) return 'Your bag is full.';
  if (row.kind === 'draught') { const B = beltState(char.fw); const have = Object.entries(B.potions).filter(([k]) => k.startsWith(potionOf(D, row.ref)?.kind || '?')).reduce((s, [, n]) => s + n, 0); if (have + (row.n || 1) > S(D).belt) return 'Your belt holds no more of those.'; }
  if (row.kind === 'food' && ((char.fw.travel?.food?.[row.ref] || 0) >= (D.travel.foodMax ?? 20))) return 'You carry as much as you can.';
  return null;
}

export function buy(D, char, row, { bagSize = 36, day = 0 } = {}) {
  const why = buyRefusal(D, char, row, { bagSize, day });
  if (why) return { ok: false, why };
  const st = shopState(char.fw);
  if (st.day !== day) { st.day = day; st.bought = []; }
  char.gold -= row.price;
  if (row.kind === 'gear') { char.bag ||= []; char.bag.push(JSON.parse(JSON.stringify(row.item))); }
  else if (row.kind === 'mat') addMats(char.fw, { [row.ref]: row.n || 1 });
  else if (row.kind === 'draught') { const B = beltState(char.fw); B.potions[row.ref] = (B.potions[row.ref] || 0) + (row.n || 1); }
  else if (row.kind === 'food') addFood(D, char.fw, row.ref, 1);
  if (row.once) st.bought.push(row.id);
  return { ok: true, got: row };
}
