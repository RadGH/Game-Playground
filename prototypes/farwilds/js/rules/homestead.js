// Far Wilds F5 — the home town that grows. Pure. The ONE reader of data/homestead.json.
//
// Hearthstead (the House Kit's hearth village) starts as a hamlet (tier 1). The hero claims it at the steward; then each
// project of the next tier can be funded with materials (any tier at or above the project's minTier, a bit at a time)
// and gold. A paid project is built over `buildSeconds` in the House Kit's five stages (stakes → foundation → frame and
// scaffold → walls → roof), going on while the hero is away. When every project of a tier stands, the town rises to it
// and the tier after is staked out. Finished projects open stations, people, townsfolk and the chapel's blessing.
//
//   homeState(fw)                       fw.homestead filled in: { claimed, tier, projects: { id: { paid: {}, gold, startedAt } } }
//   claim(fw)                           → { ok, why? }
//   tierOf(D, fw) / tierInfo(D, n)      the town's tier and its name
//   projectsOf(D, tier)                 the projects that raise the town to `tier`
//   projectRow(D, fw, p, now)           → { id, name, tier, need: { kind: left }, gold left, paid, stage 0-5, building, done, … }
//   fundRefusal(D, fw, char, id)        → why not, or null
//   fund(D, fw, char, id, now)          → { ok, paid: { kind: n }, gold, started, why? }  (pays what it can)
//   tick(D, fw, now)                    → { rose: tier | null, finished: [ids] } — builds go on, the town rises
//   stageOf(D, fw, id, now)             → 0-5 (House Kit stage of the project's sites)
//   opened(D, fw, now)                  → { stations: [], posts: [], folk: n, blessing, spellcraft }
//   siteStages(D, fw, now)              → { lotId: stage } for the next tier's sites (the town draws them)
//   bless(D, fw, now) / blessed(fw, now) → the chapel's blessing (more XP for a while)
import { payAnyTier, countOf } from './gather.js';

const H = D => D.homestead;

export function homeState(fw) {
  const h = (fw.homestead ||= {});
  h.claimed ??= false; h.tier ??= 1; h.projects ||= {}; h.blessUntil ??= 0;
  return h;
}
export const tierOf = (D, fw) => homeState(fw).tier;
export const tierInfo = (D, n) => H(D).tiers.find(t => t.tier === n) || H(D).tiers[0];
export const projectsOf = (D, tier) => H(D).projects.filter(p => p.tier === tier);
export const projectOf = (D, id) => H(D).projects.find(p => p.id === id) || null;
export const topTier = D => Math.max(...H(D).tiers.map(t => t.tier));

export function claim(fw) {
  const h = homeState(fw);
  if (h.claimed) return { ok: false, why: 'Hearthstead is already your home.' };
  h.claimed = true;
  return { ok: true };
}

function rec(fw, id) { const h = homeState(fw); return (h.projects[id] ||= { paid: {}, gold: 0, startedAt: 0 }); }
const left = (p, r) => { const out = {}; for (const [k, n] of Object.entries(p.cost)) { const l = n - (r.paid[k] || 0); if (l > 0) out[k] = l; } return out; };
const goldLeft = (p, r) => Math.max(0, (p.gold || 0) - (r.gold || 0));

export function stageOf(D, fw, id, now = Date.now()) {
  const p = projectOf(D, id), h = homeState(fw); if (!p) return 0;
  if (p.tier <= h.tier) return 5;
  const r = h.projects[id];
  if (!r?.startedAt) return 0;
  const f = (now - r.startedAt) / (H(D).buildSeconds * 1000);
  return Math.max(1, Math.min(5, 1 + Math.floor(f * 4.0001)));
}
export const isDone = (D, fw, id, now = Date.now()) => stageOf(D, fw, id, now) >= 5;

export function projectRow(D, fw, p, now = Date.now()) {
  const r = homeState(fw).projects[p.id] || { paid: {}, gold: 0, startedAt: 0 };
  const stage = stageOf(D, fw, p.id, now);
  const need = left(p, r);
  const total = Object.values(p.cost).reduce((s, v) => s + v, 0) + (p.gold ? 1 : 0);
  const have = Object.entries(p.cost).reduce((s, [k, n]) => s + Math.min(n, r.paid[k] || 0), 0) + (p.gold && !goldLeft(p, r) ? 1 : 0);
  const secondsLeft = r.startedAt && stage < 5 ? Math.max(0, Math.ceil((r.startedAt + H(D).buildSeconds * 1000 - now) / 1000)) : 0;
  return { id: p.id, name: p.name, tier: p.tier, gives: p.gives, lots: p.lots, cost: p.cost, minTier: p.minTier || 0, need, gold: goldLeft(p, r), goldAll: p.gold || 0, paid: { ...r.paid },
    share: total ? have / total : 1, stage, building: stage > 0 && stage < 5, done: stage >= 5, started: !!r.startedAt, secondsLeft };
}

export function fundRefusal(D, fw, char, id) {
  const h = homeState(fw), p = projectOf(D, id);
  if (!h.claimed) return 'Claim Hearthstead at the steward first.';
  if (!p) return 'There is no such project.';
  if (p.tier !== h.tier + 1) return p.tier <= h.tier ? 'That is built already.' : `That comes after the ${tierInfo(D, p.tier - 1).name.toLowerCase()} stands.`;
  const r = h.projects[id];
  if (r?.startedAt) return 'The builders are at it already.';
  const need = left(p, r || { paid: {}, gold: 0 });
  const can = Object.entries(need).some(([k]) => countOf(fw, k, p.minTier || 0) > 0) || (goldLeft(p, r || { gold: 0 }) > 0 && (char.gold || 0) > 0);
  if (!can) return `You carry none of what it still needs${p.minTier ? ` (${D.gather.kinds.wood.tiers[p.minTier].toLowerCase()} or better)` : ''}.`;
  return null;
}

/** Pay what you can toward a project (materials of its tier or better, then gold); a fully paid one starts building. */
export function fund(D, fw, char, id, now = Date.now()) {
  const why = fundRefusal(D, fw, char, id); if (why) return { ok: false, why };
  const p = projectOf(D, id), r = rec(fw, id);
  const paid = payAnyTier(fw, left(p, r), p.minTier || 0);
  for (const [k, n] of Object.entries(paid)) r.paid[k] = (r.paid[k] || 0) + n;
  const g = Math.min(goldLeft(p, r), Math.max(0, char.gold || 0));
  r.gold += g; char.gold = (char.gold || 0) - g;
  const started = !Object.keys(left(p, r)).length && !goldLeft(p, r);
  if (started) r.startedAt = now;
  return { ok: true, paid, gold: g, started };
}

/** The builders go on; a tier whose projects all stand raises the town. */
export function tick(D, fw, now = Date.now()) {
  const h = homeState(fw), finished = [];
  let rose = null;
  for (let guard = 0; guard < 5; guard++) {
    const next = h.tier + 1, list = projectsOf(D, next);
    if (!list.length) break;
    for (const p of list) { const r = h.projects[p.id]; if (r?.startedAt && !r.doneSeen && stageOf(D, fw, p.id, now) >= 5) { r.doneSeen = true; finished.push(p.id); } }
    if (list.every(p => stageOf(D, fw, p.id, now) >= 5)) { h.tier = next; rose = next; } else break;
  }
  return { rose, finished };
}

export function opened(D, fw, now = Date.now()) {
  const out = { stations: [], posts: [], folk: 0, blessing: false, spellcraft: null, projects: [] };
  if (!homeState(fw).claimed) return out;
  for (const p of H(D).projects) {
    if (stageOf(D, fw, p.id, now) < 5) continue;
    out.projects.push(p.id);
    const o = p.opens || {};
    if (o.station) out.stations.push(o.station);
    if (o.post) out.posts.push({ ...o.post, project: p.id, lot: p.lots[0] });
    if (o.folk) out.folk += o.folk;
    if (o.blessing) out.blessing = true;
    if (o.spellcraft) out.spellcraft = o.spellcraft;
  }
  return out;
}

/** The next tier's sites and their stages (0 = staked out, nothing paid). */
export function siteStages(D, fw, now = Date.now()) {
  const h = homeState(fw), out = {};
  for (const p of projectsOf(D, h.tier + 1)) for (const lot of p.lots) out[lot] = stageOf(D, fw, p.id, now);
  return out;
}

export function bless(D, fw, now = Date.now()) { homeState(fw).blessUntil = now + H(D).blessing.seconds * 1000; return { ok: true, until: homeState(fw).blessUntil, xp: H(D).blessing.xp }; }
export const blessed = (D, fw, now = Date.now()) => (homeState(fw).blessUntil > now ? H(D).blessing.xp : 0);

// ------------------------------------------------------------------ C1: the outer towns grow too (lighter)
// Each outer town keeps its own record in fw.outer[townId] (the same shape as fw.homestead, claimed from the start) and
// takes projects through the very same rules above, on a view of the data made for it (outerView): a hearth village
// rises through Hearthstead's own tier 4-5 projects at a share of the cost (stations kept, workers left home), a town
// with no tiers takes its kind's works one after another. Use them as: const { D2, ofw } = outerView(D, fw, town).
const O = D => H(D).outer || null;
export function outerKind(D, town) {
  if (!town || town.start) return null;
  const kind = town.preset;
  return O(D)?.kinds?.[kind] ? kind : null;
}
export function outerRecord(fw, town) {
  const all = (fw.outer ||= {});
  const r = (all[town.id] ||= {});
  r.claimed = true; r.tier ??= town.tier || 1; r.projects ||= {}; r.blessUntil ??= 0;
  return r;
}
/** The data view and the stand-in hero record that make the rules above work for an outer town (or null). */
export function outerView(D, fw, town) {
  const kind = outerKind(D, town); if (!kind) return null;
  const K = O(D).kinds[kind], start = town.tier || 1;
  let projects, tiers;
  if (K.grow) {
    const sc = O(D).costScale ?? 0.6;
    projects = H(D).projects.filter(p => p.tier > start).map(p => ({ ...p, id: `${town.id}:${p.id}`, cost: Object.fromEntries(Object.entries(p.cost).map(([k, n]) => [k, Math.max(1, Math.round(n * sc))])), gold: Math.round((p.gold || 0) * sc), opens: { ...(p.opens?.station ? { station: p.opens.station } : {}), ...(p.opens?.folk ? { folk: p.opens.folk } : {}) } }));
    tiers = H(D).tiers;
  } else {
    projects = K.works.map(p => ({ ...p, id: `${town.id}:${p.id}` }));
    tiers = K.tiers;
  }
  const D2 = { ...D, homestead: { ...H(D), buildSeconds: O(D).buildSeconds ?? H(D).buildSeconds, projects, tiers } };
  const ofw = { homestead: outerRecord(fw, town), get gather() { return (fw.gather ||= {}); } };
  // C5: a kind whose works name House Kit lots (the stockade fort, the guild town: presets with tiers) grows on the map
  // too — its next tier staked out as building sites, each work built up through the stages
  return { D2, ofw, kind, grows: !!K.grow || K.works?.some(w => w.lots?.length) === true, top: Math.max(...tiers.map(t => t.tier)) };
}
/** The stations an outer town's finished projects opened there. */
export function outerStations(D, fw, town, now = Date.now()) {
  const v = outerView(D, fw, town); if (!v) return [];
  return opened(v.D2, v.ofw, now).stations;
}
