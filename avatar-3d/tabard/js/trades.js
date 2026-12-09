// Town & trades wardrobe (O6, 2026-12-04): dress a Schedule Kit person by their job. Pure apart from loadTrades() (no
// three.js), so a page, a node test or a game server can use it; the same person (id / seed) always gets the same clothes.
//
//   const W = await loadTrades();                       // data/trades.json (tools/trades-wardrobe.mjs writes it)
//   const D = await loadTabardData();                   // js/tabard.js — the item table (colour copies, wip flags)
//   const d = dressFor(npc, W, D.items, { sex: 'female' });
//   // → { outfit: 'trade_smith', name: 'Blacksmith', colour: 'charcoal' | null, items: [...], why: 'job:smith', tool: 'hammer' }
//   createTabard({ body: 'female', items: d.items, … })
//
// npc = a Schedule Kit roster entry (shared/schedule.js makeRoster: { id, role, job, label, work, seed }) or anything with
// those fields. How an outfit is chosen (data/trades.json `dress`):
//   1. the person's JOB (smith, groom, innkeeper, priest, guard, trader, shopkeeper, …),
//   2. narrowed (or, for a job with no outfit, chosen) by a WORD in their work place's name ("Shopkeeper (Bakery)" → baker,
//      "Trader (Fish stall)" → fisher) — so a shopkeeper at the tailor's dresses as a tailor,
//   3. else their resident ROLE (villager, labourer, elder, child) — the regular town clothes and the labouring trades.
// Then one of the matching outfits and one of its colours (or as painted) by the person's seed. Picks within a list are even,
// except resident-role lists: an outfit listed for several roles (the everyday tunic, the linen shirt) counts 1 / (how many
// role lists it is in), so the shared clothes don't crowd a town (P3e, 2026-12-04: the coif + tunic were over-picked). Dresses and gowns go to
// female bodies only when `sex` is given (a player can still wear anything). Unfinished outfits (wip) are skipped.
//
// O20 (2026-12-08) civilian clothing tiers: every outfit has a `tier` (1 Plain, 2 Common, 3 Fine, 4 Rich, 5 Splendid) and a
// `value`; data/trades.json `tiers` holds the names, wealth words, Schedule Kit job / role -> tier and the extras per tier.
//   dressFor(npc, W, I, { wealth: 1-5 | 'beggar' | 'merchant' | 'noble' | … | 'auto' })
// narrows the person's outfits to that tier (a beggar -> Plain, a merchant -> Fine, a noble -> Rich / Splendid); 'auto' takes
// the tier from their job / resident role (W.tiers.roles), wobbling a step up or down by seed (W.tiers.spread) for residents.
// Nothing of the tier fits the person (no outfit of that tier for their job / body yet) -> the tier's town and civil
// clothes for anyone; still nothing -> the nearest tier. Then the tier's extras (W.tiers.extras: hat, neck piece, belt,
// cape, each by its chance and seed) are added to slots the outfit leaves empty (opts.extras: false = none).
// → also { tier, value }: the tier dressed at and the summed value of the worn pieces (items.json `value`).
const ROOT = new URL('../', import.meta.url);
let TRADES = null;
export function loadTrades() {
  if (!TRADES) TRADES = fetch(new URL('data/trades.json', ROOT)).then(r => { if (!r.ok) throw new Error('trades.json ' + r.status); return r.json(); });
  return TRADES;
}

/** A small stable hash of anything (same input → same number on every machine). */
export function hashOf(...xs) {
  let h = 2166136261;
  for (const x of xs) for (const c of String(x)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}
const WORD = /[a-z]+/g;
/** Words of a person's work place: the label's brackets ("Shopkeeper (Seed shop)") and anchor id first; the lot id
 *  (often only a street name: "market-strip-l4") only when those name no trade. */
function placeWords(npc, W, general = false) {
  const words = s => (s.filter(Boolean).join(' ').toLowerCase().match(WORD) || []);
  const first = words([npc.label, npc.work?.anchor, npc.workplace]);
  if (general || first.some(w => W.dress.words[w])) return first;   // a shop on 'market strip' is not a market stall
  return [...first, ...words([npc.work?.lot])];
}

const USES = new WeakMap();
/** How many resident-role lists an outfit is in (cached per table). */
function roleUses(W, id) {
  let m = USES.get(W);
  if (!m) { m = {}; for (const list of Object.values(W.dress.roles)) for (const x of list) m[x] = (m[x] || 0) + 1; USES.set(W, m); }
  return m[id] || 1;
}
/** One of `list` by `weights` (even when none), chosen by the number h: same h → same pick. */
export function pickWeighted(list, weights, h) {
  if (!weights) return list[h % list.length];
  const total = weights.reduce((a, b) => a + b, 0);
  let r = (h % 1000003) / 1000003 * total;
  for (let i = 0; i < list.length; i++) { r -= weights[i]; if (r < 0) return list[i]; }
  return list[list.length - 1];
}

/** The tier (1-5) a wealth asks for: a number, a word of W.tiers.wealth, or 'auto' (the person's job / role; null = none). */
export function tierFor(npc, W, wealth) {
  const TT = W.tiers; if (wealth == null || wealth === false || !TT) return null;
  if (typeof wealth === 'number') return Math.max(1, Math.min(5, Math.round(wealth)));
  if (wealth !== 'auto') return TT.wealth[String(wealth).toLowerCase()] ?? null;
  const byJob = npc.job != null ? TT.roles['job:' + npc.job] : undefined;
  const base = byJob ?? TT.roles['role:' + npc.role] ?? 2;
  if (byJob != null) return base;                               // a job dresses at its own tier
  const seed = npc.seed ?? hashOf(npc.id || npc.name || '');
  const r = (hashOf(seed, 'wealth') % 1000) / 1000, sp = TT.spread || { down: 0, up: 0 };
  return Math.max(1, Math.min(5, base + (r < sp.down ? -1 : r > 1 - sp.up ? 1 : 0)));
}
/** Every finished town / civil outfit of a tier that fits the body (the tier's pool when the person's own list has none);
 *  from Rich up the nobles' outfits (category trade) count too: they are what the wealthy wear, not a work uniform. */
export function tierOutfits(W, tier, { sex = null } = {}) {
  return Object.keys(W.outfits).filter(id => { const o = W.outfits[id];
    return o.tier === tier && !o.wip && (o.category === 'town' || o.category === 'civil' || (o.category === 'trade' && tier >= 4)) && (!sex || sex === 'female' || !o.dress); });
}

/** The outfits that fit a person, best first, and why (weights: how likely each is, when not even). */
export function outfitsFor(npc, W, { sex = null } = {}) {
  const ok = id => { const o = W.outfits[id]; return o && !o.wip && (!sex || sex === 'female' || !o.dress); };
  const GEN = W.general || ['shopkeeper', 'trader', 'farmer', 'carpenter'];
  const words = placeWords(npc, W, GEN.includes(npc.job));
  const byWord = [...new Set(words.flatMap(w => W.dress.words[w] || []))].filter(ok);
  const byJob = (npc.job && W.dress.jobs[npc.job] || []).filter(ok);
  const byRole = (W.dress.roles[npc.role] || []).filter(ok);
  if (byJob.length) {
    const both = byJob.filter(id => byWord.includes(id));
    if (both.length) return { list: both, why: `job:${npc.job}+word` };
    // a general job (a shopkeeper, a trader) at a place with its own trade dresses for the place
    if (byWord.length && GEN.includes(npc.job)) return { list: byWord, why: `word (${npc.job})` };
    return { list: byJob, why: `job:${npc.job}` };
  }
  if (npc.job && byWord.length) return { list: byWord, why: 'word' };
  if (byRole.length) return { list: byRole, why: `role:${npc.role}`, weights: byRole.map(id => 1 / roleUses(W, id)) };
  const any = Object.keys(W.outfits).filter(id => W.outfits[id].category === 'town').filter(ok);
  return { list: any, why: 'any' };
}

/**
 * The clothes for one person: the outfit's pieces (in the chosen colour), its hat, tool and belt.
 * opts: sex ('male' | 'female'), colour: false (always as painted), tools: false (leave the hands empty: crowds that walk a
 * lot), hat: 0..1 chance to keep a town outfit's hat (professions always keep theirs; default 0.6), outfit: an outfit id
 * to wear whatever the job says (a game's named person dressed by hand; O14a 2026-12-06) — its colour and hat still by seed.
 */
export function dressFor(npc, W, I, opts = {}) {
  const seed = npc.seed ?? hashOf(npc.id || npc.name || '');
  const forced = opts.outfit && W.outfits[opts.outfit] && !W.outfits[opts.outfit].wip ? opts.outfit : null;
  let { list, why, weights } = forced ? { list: [forced], why: 'outfit' } : outfitsFor(npc, W, opts);
  // O20: a wealth narrows the list to one tier (see the top of this file)
  let tier = forced ? W.outfits[forced].tier ?? null : tierFor(npc, W, opts.wealth);
  if (!forced && tier != null) {
    const mine = list.filter(id => W.outfits[id].tier === tier);
    if (mine.length) { weights = weights && mine.map(id => weights[list.indexOf(id)]); list = mine; why += ` tier:${tier}`; }
    else if (opts.wealth === 'auto' && npc.job && W.dress.jobs[npc.job]?.length) { tier = W.outfits[list[0]]?.tier ?? tier; }   // a job's own clothes win over a guess
    else {
      let pool = [];
      for (const d of [0, -1, 1, -2, 2, -3, 3, -4, 4]) { const t = tier + d; if (t < 1 || t > 5) continue; pool = tierOutfits(W, t, opts); if (pool.length) { tier = t; break; } }
      if (pool.length) { list = pool; weights = null; why = `tier:${tier}`; }
    }
  }
  if (!list.length) return { outfit: null, name: null, colour: null, items: [], why, tier, value: 0 };
  const id = pickWeighted(list, weights, hashOf(seed, 'outfit')), o = W.outfits[id];
  const cols = opts.colour === false ? [] : (o.colours || []);
  const ci = hashOf(seed, 'colour') % (cols.length + 1);
  const colour = ci < cols.length ? cols[ci] : null;
  const keepHat = o.category === 'trade' || (hashOf(seed, 'hat') % 1000) / 1000 < (opts.hat ?? 0.6);
  const { items, tool } = outfitItems(id, W, I, { colour, hat: keepHat || (tier != null && tier >= 4), tools: opts.tools !== false });
  if (tier != null && opts.extras !== false) addExtras(items, tier, seed, W, I);
  const all = I.items || I;
  return { outfit: id, name: o.name, colour, items, why, tool, tier: tier ?? o.tier ?? null, value: items.reduce((a, x) => a + (all[x]?.value || 0), 0) };
}

/** O20: the tier's extras (hat, neck piece, belt, cape) into the slots the outfit leaves empty, each by its chance + seed. */
export function addExtras(items, tier, seed, W, I) {
  const all = I.items || I, ex = W.tiers?.extras?.[tier]; if (!ex) return items;
  const taken = new Set(items.map(x => all[x]?.slot));
  for (const slot of ['head', 'neck', 'belt', 'back']) {
    if (taken.has(slot) || !ex[slot]?.length) continue;
    if ((hashOf(seed, 'extra', slot) % 1000) / 1000 >= (ex.chance?.[slot] ?? 0.5)) continue;
    const ok = ex[slot].filter(x => all[x] && !all[x].wip);
    if (ok.length) items.push(ok[hashOf(seed, 'pick', slot) % ok.length]);
  }
  return items;
}

/**
 * One outfit's worn items, chosen by hand (a player's town clothes in a game's wardrobe; dressFor uses it too).
 * colour: one of the outfit's colours or null (as painted); hat: true (the outfit's own), false / 'none' (no hat) or a
 * head item id (any hat); tools: false leaves the hands empty. → { items: [...], tool } (unknown or unfinished: items []).
 */
export function outfitItems(id, W, I, { colour = null, hat = true, tools = true } = {}) {
  const items = I.items || I, o = W.outfits[id];
  if (!o || o.wip) return { items: [], tool: null };
  const set = I.sets ? I.sets[id] : null;
  const pieces = set ? set.items : (o.items || []);
  const col = colour && (o.colours || []).includes(colour) ? colour : null;
  const own = hat === true, other = typeof hat === 'string' && hat !== 'none' && items[hat] && !items[hat].wip && items[hat].slot === 'head' ? hat : null;
  const out = [];
  for (const pid of pieces) {
    const it = items[pid]; if (!it || it.wip) continue;
    if (it.slot === 'head' && !own) continue;
    if ((it.slot === 'mainhand' || it.slot === 'offhand') && !tools) continue;
    const c = col && items[pid + '_' + col];
    out.push(c && !c.wip ? pid + '_' + col : pid);
  }
  if (other) out.push(other);
  // the trade's hand tool (its work clip: js/anims-catalog.js TOOL_CLIPS[tool] — a bard's lute → lutePlay)
  const tool = pieces.map(pid => items[pid]?.tool).find(Boolean) || null;
  return { items: out, tool };
}

/** Every Schedule Kit job / role → the outfits it can wear (for the review page and the tests). */
export function roleTable(W) {
  return { jobs: W.dress.jobs, roles: W.dress.roles, words: W.dress.words, tiers: W.tiers?.roles || {} };
}
