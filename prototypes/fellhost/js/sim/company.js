// Fellhost — your company: silver, the roster (troop stacks with wounded and experience), the hero, spoils. Pure rules,
// no DOM: tests/company.test.mjs plays them through.
//
//   newCompany({ name, cls, T })            the company a new captain starts with
//   recruitCost / recruit(c, town, n, troops, T)      hire militia in a town (its recruits for the day)
//   upgradeQuote(c, from, to, n, troops, T) → { ok, why, n, xp, silver, max }   look before you commit (lessons 47)
//   upgrade(c, from, to, n, troops, T)      train n soldiers along the troop tree
//   dailyWages(c, troops) / payDay(c, troops, T) → { paid, left }   wages at the start of each day
//   healDay(c, T)                           a share of the wounded are fit again
//   fieldable(c) → { troopId: n }            healthy soldiers who can fight
//   pickField(c, cap) → { troopId: n }       who takes the field when the company is bigger than the battle cap
//   applyBattle(c, report, troops, T, rng)  → the results screen's numbers; changes the company
//   heroLevelFor(xp, T) / heroStats(c, T)    the hero's level, health, mana, power
import { gearBonus } from './gear.js';
export const TREE_ROOT = 'militia';

export function newCompany({ name = 'Captain', cls = 'stormcaller', banner = 'redmarch', T }) {
  return {
    name, cls, banner, silver: T.startSilver,
    roster: { militia: { n: T.startMilitia, wounded: 0, xp: 0 } },
    hero: { xp: 0, level: 1, mount: true },
    spoils: [],
    stats: { battles: 0, won: 0, lost: 0, foes: 0, lostMen: 0 },
  };
}

export const companySize = c => Object.values(c.roster).reduce((a, s) => a + s.n, 0);
export const woundedCount = c => Object.values(c.roster).reduce((a, s) => a + s.wounded, 0);
export function fieldable(c) { const out = {}; for (const [id, s] of Object.entries(c.roster)) { const k = s.n - s.wounded; if (k > 0) out[id] = k; } return out; }
function stack(c, id) { return c.roster[id] || (c.roster[id] = { n: 0, wounded: 0, xp: 0 }); }
function tidy(c) { for (const [id, s] of Object.entries(c.roster)) { s.wounded = Math.max(0, Math.min(s.wounded, s.n)); if (s.n <= 0) delete c.roster[id]; } }

// ------------------------------------------------------------------ hiring
export const recruitCost = (troops, n) => n * troops[TREE_ROOT].cost;
export function townRecruits(town, T) { return town.kind === 'town' ? T.recruitsTown : T.recruitsVillage; }
/** Recruits left in a town today (st.recruitsTaken = { townId: { day, n } }). */
export function recruitsLeft(st, town, T) { const t = st.recruitsTaken?.[town.id]; return Math.max(0, townRecruits(town, T) - (t && t.day === st.day ? t.n : 0)); }
export function recruit(c, st, town, n, troops, T) {
  const left = recruitsLeft(st, town, T);
  const can = Math.min(n, left, Math.floor(c.silver / troops[TREE_ROOT].cost));
  if (can <= 0) return { ok: false, why: left <= 0 ? 'No one left to hire here today' : 'Not enough silver', n: 0 };
  c.silver -= recruitCost(troops, can);
  stack(c, TREE_ROOT).n += can;
  st.recruitsTaken ||= {};
  const t = st.recruitsTaken[town.id];
  st.recruitsTaken[town.id] = { day: st.day, n: (t && t.day === st.day ? t.n : 0) + can };
  return { ok: true, n: can, cost: recruitCost(troops, can) };
}

// ------------------------------------------------------------------ training along the tree
/** What training n soldiers costs, and how many you could train. Never changes the company. */
export function upgradeQuote(c, from, to, n, troops, T) {
  const a = troops[from], b = troops[to], s = c.roster[from];
  if (!a || !b) return { ok: false, why: 'Unknown troop', n: 0, max: 0 };
  if (!(a.upgrades || []).includes(to)) return { ok: false, why: `${a.name} cannot train into ${b.name}`, n: 0, max: 0 };
  const xpEach = a.xp, silverEach = Math.max(0, Math.round((b.cost - a.cost) * T.upgradeSilverShare));
  const fit = s ? s.n - s.wounded : 0;
  const byXp = xpEach > 0 ? Math.floor((s?.xp || 0) / xpEach) : fit;
  const bySilver = silverEach > 0 ? Math.floor(c.silver / silverEach) : fit;
  const max = Math.max(0, Math.min(fit, byXp, bySilver));
  const k = Math.min(n, max);
  let why = null;
  if (!fit) why = s && s.wounded ? 'They are all wounded' : 'None in your company';
  else if (byXp < 1) why = `Needs ${xpEach} experience each (has ${Math.floor(s?.xp || 0)})`;
  else if (bySilver < 1) why = `Needs ${silverEach} silver each`;
  return { ok: k > 0, why, n: k, max, xpEach, silverEach, xp: k * xpEach, silver: k * silverEach };
}
export function upgrade(c, from, to, n, troops, T) {
  const q = upgradeQuote(c, from, to, n, troops, T);
  if (!q.ok) return q;
  const s = c.roster[from];
  s.n -= q.n; s.xp -= q.xp; c.silver -= q.silver;
  stack(c, to).n += q.n;
  if (s.n <= 0) delete c.roster[from];
  return q;
}

// ------------------------------------------------------------------ days
export function dailyWages(c, troops) { let w = 0; for (const [id, s] of Object.entries(c.roster)) w += (troops[id]?.pay || 0) * s.n; return w; }
/** Pay the day's wages. Short of silver: a share of the unpaid troops leave (the cheapest first). */
export function payDay(c, troops, T) {
  const w = dailyWages(c, troops);
  if (c.silver >= w) { c.silver -= w; return { paid: w, left: 0 }; }
  const paid = c.silver, short = 1 - paid / Math.max(1, w);
  c.silver = 0;
  let leave = Math.ceil(companySize(c) * short * T.desertShare);
  const left = leave;
  const order = Object.keys(c.roster).sort((a, b) => (troops[a]?.cost || 0) - (troops[b]?.cost || 0));
  for (const id of order) { if (leave <= 0) break; const s = c.roster[id], fit = s.n - s.wounded, k = Math.min(fit, leave); s.n -= k; leave -= k; }
  tidy(c);
  return { paid, left: left - leave };
}
export function healDay(c, T) {
  let healed = 0;
  for (const s of Object.values(c.roster)) { if (!s.wounded) continue; const k = Math.min(s.wounded, Math.max(1, Math.round(s.wounded * T.healPerDay))); s.wounded -= k; healed += k; }
  return healed;
}

// ------------------------------------------------------------------ battles
/** Who takes the field: everyone fit, or (over the cap) the same share of every troop type. */
export function pickField(c, cap) {
  const fit = fieldable(c), total = Object.values(fit).reduce((a, b) => a + b, 0);
  if (total <= cap) return fit;
  const out = {}; let used = 0;
  const ids = Object.keys(fit).sort();
  for (const id of ids) { out[id] = Math.floor(fit[id] * cap / total); used += out[id]; }
  for (const id of ids) { if (used >= cap) break; if (out[id] < fit[id]) { out[id]++; used++; } }
  for (const id of ids) if (!out[id]) delete out[id];
  return out;
}

/** Scale a band down to the battle cap the same way (the rest are reserves who run when the field is lost). */
export function pickBand(band, cap) {
  const total = Object.values(band).reduce((a, b) => a + b, 0);
  if (total <= cap) return { ...band };
  const out = {}; let used = 0;
  const ids = Object.keys(band).sort();
  for (const id of ids) { out[id] = Math.max(1, Math.floor(band[id] * cap / total)); used += out[id]; }
  return out;
}

export function heroLevelFor(xp, T) { let lvl = 1, need = T.heroXpPerLevel; while (xp >= need && lvl < 50) { xp -= need; lvl++; need = T.heroXpPerLevel * lvl; } return lvl; }
export function heroStats(c, T) {
  const level = heroLevelFor(c.hero.xp, T);
  // worn spoils add their numbers (F1.9: js/sim/gear.js)
  const g = gearBonus(c);
  return { level, hp: T.heroHp + T.heroHpPerLevel * (level - 1) + g.hp, mana: T.heroMana, power: T.heroPower * (1 + T.heroPowerPerLevel * (level - 1)) * (1 + g.power), armor: T.heroArmor + g.armor, gear: g };
}

/**
 * Apply a finished battle to the company.
 * report: { won, retreated, bonusSilver, bonusFoes (a boss counts as this many foes for experience), field: { troopId: n fielded }, fallen: { troopId: n who fell }, fled: { troopId: n }, foesBeaten,
 *           foeTroops: { id: n } (the band), heroDown, loot: [items] }
 * Fallen troops are wounded (a share, T.woundedShare) or killed; the survivors share the experience; the hero gains
 * experience; a win brings silver + spoils; a defeat means captured: a share of the company and silver lost.
 * → { won, killed: { id: n }, wounded: { id: n }, xp: { id: n }, silver, items, heroXp, levelUp, captured: { troops, silver } }
 */
export function applyBattle(c, report, troops, T, rng) {
  const out = { won: report.won, killed: {}, wounded: {}, xp: {}, silver: 0, items: [], heroXp: 0, levelUp: 0, captured: null, foesBeaten: report.foesBeaten };
  for (const [id, n] of Object.entries(report.fallen || {})) {
    if (!n) continue;
    const s = stack(c, id);
    let w = 0; for (let k = 0; k < n; k++) if (rng() < T.woundedShare) w++;
    const dead = n - w;
    s.n = Math.max(0, s.n - dead); s.wounded = Math.min(s.n, s.wounded + w);
    if (dead) out.killed[id] = dead;
    if (w) out.wounded[id] = w;
  }
  // experience shared by everyone who stood on the field and is still standing
  const standing = {}; let totalStanding = 0;
  for (const [id, n] of Object.entries(report.field || {})) { const k = Math.max(0, n - (report.fallen?.[id] || 0)); if (k) { standing[id] = k; totalStanding += k; } }
  const xpPool = report.foesBeaten * T.troopXpPerFoe * (report.won ? 1 : 0.5);
  for (const [id, k] of Object.entries(standing)) {
    if (!(troops[id]?.upgrades || []).length) continue;            // the top of the tree has nothing to train into
    const g = Math.round(xpPool * k / Math.max(1, totalStanding));
    if (g > 0) { stack(c, id).xp += g; out.xp[id] = g; }
  }
  const before = heroLevelFor(c.hero.xp, T);
  out.heroXp = Math.round((report.foesBeaten + (report.won ? report.bonusFoes || 0 : 0)) * T.heroXpPerFoe * (report.won ? 1 : 0.5));
  c.hero.xp += out.heroXp;
  out.levelUp = heroLevelFor(c.hero.xp, T) - before;
  c.stats.battles++; c.stats.foes += report.foesBeaten;
  c.stats.lostMen += Object.values(out.killed).reduce((a, b) => a + b, 0);
  if (report.won) {
    c.stats.won++;
    out.silver = Math.round(report.foesBeaten * T.silverPerFoe * (0.8 + rng() * 0.4)) + (report.bonusSilver || 0);   // a boss adds its hoard
    c.silver += out.silver;
    out.items = (report.loot || []).slice();
    c.spoils.push(...out.items);
  } else if (report.retreated) {
    c.stats.lost++;                                              // left the field: no spoils, nobody taken
  } else {
    c.stats.lost++;
    // captured: they take a share of the company (healthy and wounded alike) and of the silver
    const lost = {};
    for (const [id, s] of Object.entries(c.roster)) {
      const k = Math.floor(s.n * T.defeatLoseShare);
      if (!k) continue;
      s.n -= k; s.wounded = Math.min(s.wounded, s.n); lost[id] = k;
    }
    const silver = Math.floor(c.silver * T.defeatSilverShare);
    c.silver -= silver;
    out.captured = { troops: lost, silver };
  }
  tidy(c);
  return out;
}

/** What a spoil sells for in a town (by rarity and level). */
export const RARITY_PRICE = { normal: 8, magic: 22, rare: 55, set: 90, legendary: 140, unique: 160 };
export const spoilPrice = it => Math.round((RARITY_PRICE[it.rarity] || 8) * (1 + (it.level || it.ilvl || 1) * 0.15));
export function sellSpoil(c, id) { const i = c.spoils.findIndex(s => s.id === id); if (i < 0) return 0; const p = spoilPrice(c.spoils[i]); c.spoils.splice(i, 1); c.silver += p; return p; }
