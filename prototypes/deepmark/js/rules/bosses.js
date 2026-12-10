// Deepmark — designed boss fights (round D5: act 1's lord in the Broken Keep). Pure. The ONE reader of data/bosses.json.
// The fight is Oathwild's own sim (its marked specials, windups and telegraphs: data/specials.json); this file only says
// WHICH specials a boss uses in each phase, when a phase starts (a share of its health), what it calls in, and what it drops.
//
//   installBossMonsters(rules, D)          lay Deepmark's boss rows into Oathwild's monster + specials tables in memory
//   fightOf(D, monsterId)                  → the fight row or null
//   phaseIndex(fight, hpShare)             → the phase the boss is in at this share of its health (never goes back)
//   phaseSpecials(rules, fight, n)         → the special rows of phase n (Oathwild's kinds + the phase's own timing)
//   addSpots(at, count, ring, n0)          → where the called-in monsters stand (a ring round the boss)
//   bossLoot(rules, D, char, monsterId, level, rng) → { gold, items, guaranteed }
import { basesBySlot, goodBases, makePiece, fitsHero, wantsBase } from './shop.js';
import { rollDrops } from './loot.js';

const strip = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !k.startsWith('_')));

export function installBossMonsters(rules, D) {
  const B = D.bosses; if (!B) return;
  const M = rules.data.monsters.monsters;
  const S = rules.data.specials;
  for (const [id, row] of Object.entries(strip(B.monsters))) {
    // (round D11) a variant: `of` an existing row (Oathwild's or an earlier one here), its fields laid over a copy — a new
    // name and look (`recolour`, js/client/recolour.js) on the same body, the same rules and marked specials
    const base = row.of ? M[row.of] : null;
    if (row.of && !base) throw new Error(`deepmark bosses.json: ${id} -> unknown monster ${row.of}`);
    const { of, ...own } = strip(row);
    M[id] = base ? { ...structuredClone(base), ...own, scale: { ...(base.scale || {}), ...(own.scale || {}) } } : { ...own };
    if (base && !own.scale && !base.scale) delete M[id].scale;
    if (of && S.monsters[of] && !S.monsters[id]) S.monsters[id] = structuredClone(S.monsters[of]);
  }
  for (const [id, f] of Object.entries(strip(B.fights))) {
    const p0 = f.phases[0];
    S.monsters[id] = { specials: [...p0.specials], every: p0.every, first: p0.first ?? 2 };
  }
}

export const fightOf = (D, monsterId) => D.bosses?.fights?.[monsterId] || null;

export function phaseIndex(fight, share, was = 0) {
  let n = 0;
  fight.phases.forEach((p, i) => { if (share <= p.from + 1e-9) n = i; });
  return Math.max(was, n);
}

export function phaseSpecials(rules, fight, n) {
  const S = rules.data.specials, p = fight.phases[n];
  // (round D10) a phase may retune a special for this boss alone: `kinds.<id>` over Oathwild's row (the herald's shorter pools)
  return p.specials.filter(id => S.kinds[id]).map(id => ({ id, every: p.every, first: p.first ?? 1, ...S.kinds[id], ...(p.kinds?.[id] || {}) }));
}

export function addSpots(at, count, ring = 7, n0 = 0) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = (n0 + i) * 2.399963 + 0.6;            // the golden angle: never two on top of each other
    out.push([at[0] + Math.cos(a) * ring, at[1] + Math.sin(a) * ring]);
  }
  return out;
}

/**
 * The boss's own drop: one guaranteed piece the hero's class wants and can wear now (a slot they have open), at the
 * boss's level, rare or legendary by weight; `extra` ordinary rolls of the boss table; gold.
 */
export function bossLoot(rules, D, char, monsterId, level, rng) {
  const H = { basesBySlot, goodBases, makePiece, fitsHero, wantsBase, rollDrops };
  const L = fightOf(D, monsterId)?.loot;
  if (!L) return { gold: 0, items: [], guaranteed: null };
  const w = L.guaranteed?.rarity || { rare: 1 };
  let roll = rng() * Object.values(w).reduce((s, v) => s + v, 0), rarity = 'rare';
  for (const [r, v] of Object.entries(w)) { if ((roll -= v) <= 0) { rarity = r; break; } }
  // the guaranteed piece is made to be worn now: at the boss's level, but never past what the hero can wear (their level + 1)
  const ilvl = Math.min(level, (char.level || 1) + 1);
  const by = H.basesBySlot(rules, D, ilvl, char.level || 1);
  const slots = Object.keys(by).sort(() => rng() - 0.5);
  let guaranteed = null;
  for (const slot of slots) {
    const use = H.goodBases(rules, D, char, by[slot], ilvl);
    if (!use.length) continue;
    for (let t = 0; t < 6 && !guaranteed; t++) {
      const key = use[Math.floor(rng() * use.length)];
      const it = H.makePiece(rules, D, char, key, rarity, ilvl, rng, `boss-${monsterId}-${Math.floor(rng() * 1e9)}`);
      if (it && H.fitsHero(rules, D, char, it) && H.wantsBase(rules, D, char, it.baseKey)) guaranteed = it;
    }
    if (guaranteed) break;
  }
  const items = guaranteed ? [guaranteed] : [];
  let gold = L.gold ? Math.round(L.gold[0] + rng() * (L.gold[1] - L.gold[0])) : 0;
  for (let i = 0; i < (L.extra || 0); i++) {
    const s = H.rollDrops(rules, D, { table: 'humanoid', level, char, rng, monster: monsterId });
    gold += s.gold || 0; items.push(...s.items);
  }
  return { gold, items, guaranteed };
}
