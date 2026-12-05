// Town & trades wardrobe (O6, 2026-12-04): dress a Schedule Kit person by their job. Pure apart from loadTrades() (no
// three.js), so a page, a node test or a game server can use it; the same person (id / seed) always gets the same clothes.
//
//   const W = await loadTrades();                       // data/trades.json (tools/trades-wardrobe.mjs writes it)
//   const D = await loadTabardData();                   // js/tabard.js — the item table (colour copies, wip flags)
//   const d = dressFor(npc, W, D.items, { sex: 'female' });
//   // → { outfit: 'trade_smith', name: 'Blacksmith', colour: 'charcoal' | null, items: [...], why: 'job:smith' }
//   createTabard({ body: 'female', items: d.items, … })
//
// npc = a Schedule Kit roster entry (shared/schedule.js makeRoster: { id, role, job, label, work, seed }) or anything with
// those fields. How an outfit is chosen (data/trades.json `dress`):
//   1. the person's JOB (smith, groom, innkeeper, priest, guard, trader, shopkeeper, …),
//   2. narrowed (or, for a job with no outfit, chosen) by a WORD in their work place's name ("Shopkeeper (Bakery)" → baker,
//      "Trader (Fish stall)" → fisher) — so a shopkeeper at the tailor's dresses as a tailor,
//   3. else their resident ROLE (villager, labourer, elder, child) — the regular town clothes and the labouring trades.
// Then one of the matching outfits and one of its colours (or as painted) by the person's seed. Dresses and gowns go to
// female bodies only when `sex` is given (a player can still wear anything). Unfinished outfits (wip) are skipped.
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
/** Words of a person's work place: the lot / anchor ids and the label's brackets ("Shopkeeper (Seed shop)"). */
function placeWords(npc) {
  const src = [npc.label, npc.work?.lot, npc.work?.anchor, npc.workplace].filter(Boolean).join(' ').toLowerCase();
  return src.match(WORD) || [];
}

/** The outfits that fit a person, best first, and why. */
export function outfitsFor(npc, W, { sex = null } = {}) {
  const ok = id => { const o = W.outfits[id]; return o && !o.wip && (!sex || sex === 'female' || !o.dress); };
  const words = placeWords(npc);
  const byWord = [...new Set(words.flatMap(w => W.dress.words[w] || []))].filter(ok);
  const byJob = (npc.job && W.dress.jobs[npc.job] || []).filter(ok);
  const byRole = (W.dress.roles[npc.role] || []).filter(ok);
  if (byJob.length) {
    const both = byJob.filter(id => byWord.includes(id));
    if (both.length) return { list: both, why: `job:${npc.job}+word` };
    // a general job (a shopkeeper, a trader) at a place with its own trade dresses for the place
    if (byWord.length && (W.general || ['shopkeeper', 'trader', 'farmer', 'carpenter']).includes(npc.job)) return { list: byWord, why: `word (${npc.job})` };
    return { list: byJob, why: `job:${npc.job}` };
  }
  if (npc.job && byWord.length) return { list: byWord, why: 'word' };
  if (byRole.length) return { list: byRole, why: `role:${npc.role}` };
  const any = Object.keys(W.outfits).filter(id => W.outfits[id].category === 'town').filter(ok);
  return { list: any, why: 'any' };
}

/**
 * The clothes for one person: the outfit's pieces (in the chosen colour), its hat, tool and belt.
 * opts: sex ('male' | 'female'), colour: false (always as painted), tools: false (leave the hands empty: crowds that walk a
 * lot), hat: 0..1 chance to keep a town outfit's hat (professions always keep theirs; default 0.6).
 */
export function dressFor(npc, W, I, opts = {}) {
  const items = I.items || I;
  const seed = npc.seed ?? hashOf(npc.id || npc.name || '');
  const { list, why } = outfitsFor(npc, W, opts);
  if (!list.length) return { outfit: null, name: null, colour: null, items: [], why };
  const id = list[hashOf(seed, 'outfit') % list.length], o = W.outfits[id];
  const set = I.sets ? I.sets[id] : null;
  const pieces = set ? set.items : (o.items || []);
  const cols = opts.colour === false ? [] : (o.colours || []);
  const ci = hashOf(seed, 'colour') % (cols.length + 1);
  const colour = ci < cols.length ? cols[ci] : null;
  const keepHat = o.category === 'trade' || (hashOf(seed, 'hat') % 1000) / 1000 < (opts.hat ?? 0.6);
  const out = [];
  for (const pid of pieces) {
    const it = items[pid]; if (!it || it.wip) continue;
    if (it.slot === 'head' && !keepHat) continue;
    if ((it.slot === 'mainhand' || it.slot === 'offhand') && opts.tools === false) continue;
    const c = colour && items[pid + '_' + colour];
    out.push(c && !c.wip ? pid + '_' + colour : pid);
  }
  return { outfit: id, name: o.name, colour, items: out, why };
}

/** Every Schedule Kit job / role → the outfits it can wear (for the review page and the tests). */
export function roleTable(W) {
  return { jobs: W.dress.jobs, roles: W.dress.roles, words: W.dress.words };
}
