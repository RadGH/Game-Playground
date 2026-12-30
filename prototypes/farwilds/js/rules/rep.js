// Far Wilds C5 — how well each town knows you, and its errands. Pure. The ONE reader of data/reputation.json.
//
//   repOf(fw, townId) → points          rankOf(D, points, town) → { i, name, at, next, discount, byName }
//   gainRep(D, fw, townId, why, n = 1) → { points, rose: rank | null }   why: 'bounty' | 'errand' | 'fund' | 'gold' (n = gold spent)
//   discounted(D, fw, town, price)     → the store's price with the town's discount
//   errandOf(D, seed, town, ringIndex, heroLevel, names, count) → { id, who, kind?, food?, n, tier, gold, xp, text }   the town's errand now
//   errandRefusal(D, fw, e) / doErrand(D, fw, char, e) → { ok, why?, paid }   takes the things, pays, the next errand comes up
import { matId, matOf, countOf, payAnyTier, TIERS } from './gather.js';
import { travelState } from './travel.js';

const R = D => D.reputation;
function hash(...a) { let h = 2166136261 >>> 0; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= 0x5bd1; h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
const fill = (s, ctx) => String(s).replace(/\{(\w+)\}/g, (m, k) => (ctx[k] != null ? String(ctx[k]) : m));

function state(fw) { fw.rep ||= {}; fw.errands ||= {}; return fw; }
export const repOf = (fw, id) => state(fw).rep[id] || 0;

export function rankOf(D, points, town = null) {
  const L = R(D).ranks; let i = 0;
  for (let k = 0; k < L.length; k++) if (points >= L[k].at) i = k;
  const r = L[i], nx = L[i + 1] || null;
  return { i, name: fill(r.name, { town: town?.name || 'the town' }), at: r.at, next: nx ? nx.at : null, discount: r.discount || 0, byName: !!r.byName };
}

export function gainRep(D, fw, townId, why, n = 1) {
  const P = R(D).points, S = state(fw);
  const add = why === 'gold' ? Math.floor(((S.repGold?.[townId] || 0) + n) / P.perGold) - Math.floor((S.repGold?.[townId] || 0) / P.perGold) : why === 'fund' ? P.perFund * n : (P[why] || 0) * n;
  if (why === 'gold') { S.repGold ||= {}; S.repGold[townId] = (S.repGold[townId] || 0) + n; }
  const before = rankOf(D, S.rep[townId] || 0).i;
  S.rep[townId] = (S.rep[townId] || 0) + Math.max(0, add);
  const after = rankOf(D, S.rep[townId]);
  return { points: S.rep[townId], added: Math.max(0, add), rose: after.i > before ? after : null };
}

export function discounted(D, fw, town, price) {
  const d = rankOf(D, repOf(fw, town.id), town).discount;
  return Math.max(1, Math.round(price * (1 - d)));
}

/** The town's errand now (the n-th: same world, town and count = the same errand). */
export function errandOf(D, seed, town, ringIndex = 0, heroLevel = 1, names = {}, count = 0) {
  const E = R(D).errands;
  const h = hash(seed, town.id, count), ask = E.asks[h % E.asks.length];
  const [lo, hi] = ask.n, amount = lo + (hash(seed, town.id, count, 'n') % (hi - lo + 1));
  const tier = Math.max(0, Math.min(TIERS - 1, Math.floor(ringIndex * E.tierPerRing)));
  const mat = ask.kind ? matOf(D, matId(ask.kind, tier)) : null;
  const what = ask.kind ? `${(amount === 1 ? mat.one : mat.name).toLowerCase()}` : '';
  const who = names[ask.who] || 'someone';
  return {
    id: `${town.id}:errand:${count}`, who: ask.who, kind: ask.kind || null, food: ask.food || null, n: amount, tier,
    gold: Math.round((E.gold + E.goldPerLevel * heroLevel) * amount / 3), xpLevels: E.xpLevels,
    text: fill(ask.text, { name: who, n: amount, mat: what }),
  };
}

export function errandRefusal(D, fw, e) {
  if (e.food) { const have = travelState(fw).food[e.food] || 0; return have >= e.n ? null : `You carry ${have} of ${e.n}.`; }
  const have = countOf(fw, e.kind, e.tier);
  return have >= e.n ? null : `You carry ${have} of ${e.n} (tier ${e.tier + 1} or better).`;
}

/** Hand the errand in: the things taken (lowest tier first), gold paid, the town's count up (its next errand). */
export function doErrand(D, fw, char, town, e) {
  const why = errandRefusal(D, fw, e);
  if (why) return { ok: false, why };
  let paid;
  if (e.food) { const t = travelState(fw); t.food[e.food] -= e.n; if (t.food[e.food] <= 0) delete t.food[e.food]; paid = { [e.food]: e.n }; }
  else paid = payAnyTier(fw, { [e.kind]: e.n }, e.tier);
  char.gold = (char.gold || 0) + e.gold;
  const S = state(fw); S.errands[town.id] = (S.errands[town.id] || 0) + 1;
  const g = gainRep(D, fw, town.id, 'errand');
  return { ok: true, paid, gold: e.gold, rep: g };
}
export const errandsDone = (fw, townId) => state(fw).errands[townId] || 0;
