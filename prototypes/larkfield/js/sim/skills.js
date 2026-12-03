// Larkfield — skills and perks (PLAN §2.13, G2). PURE. Seven skills, levels 1..10 on the tuning curve (skills.curve: XP
// to reach levels 2..10), per player. At levels 3, 6 and 9 a perk is offered: two cards from data/skills.json; the pick
// is kept per player and can be changed once a season at the library perk desk for skills.perkChangeCost coins. Every
// perk's numbers live in data/skills.json `effects` and are read through perkValue() — one place each (rule 33).
//
//   SKILLS                                   the seven ids
//   skillLevel(xp, data)                     → { level 1..10, into, need }
//   addXp(player, skill, n, data)            → { skill, xp: n, level, from, to, perkReady: [levels] } (mutates player.skills)
//   perksOf(player)                          → [perk ids] the player has picked
//   hasPerk(player, id)                      → bool
//   perkOffers(player, data)                 → [{ skill, level, options: [{ id, name, text }] }] waiting to be picked
//   pickPerk(player, skill, level, id, data) → { ok, why? }
//   changePerk(save, player, skill, level, id, data, { season, year, libraryOpen })  the perk desk → { ok, why?, coins }
//   perkValue(player, key, data)             the sum of `key` over the player's perks' effects (0 when none)
//   levelValue(player, skill, key, data)     the small automatic gain: perLevel[key] × (level − 1)
import { tune } from './clock.js';

export const SKILLS = Object.freeze(['farming', 'forestry', 'ranching', 'fishing', 'foraging', 'cooking', 'trade']);
export const PERK_LEVELS = Object.freeze([3, 6, 9]);

export function skillLevel(xp, data) {
  const curve = tune(data, 'skills.curve', [100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200]);
  let level = 1;
  for (const need of curve) if (xp >= need) level++;
  const prev = level >= 2 ? curve[level - 2] : 0, next = curve[level - 1];
  return { level, into: xp - prev, need: next != null ? next - prev : 0 };
}

export function addXp(p, skill, n, data) {
  p.skills ||= {};
  const s = (p.skills[skill] ||= { level: 1, xp: 0 });
  const from = s.level;
  s.xp += Math.max(0, Math.round(n));
  s.level = skillLevel(s.xp, data).level;
  const perkReady = PERK_LEVELS.filter(l => from < l && s.level >= l);
  return { skill, xp: n, level: s.level, from, to: s.level, perkReady };
}

/** p.perks = { [skill]: { '3': id, '6': id, '9': id } } */
export function perksOf(p) {
  const out = [];
  for (const byLevel of Object.values(p?.perks || {})) for (const id of Object.values(byLevel || {})) if (id) out.push(id);
  return out;
}
export const hasPerk = (p, id) => perksOf(p).includes(id);

const perkRow = (data, skill, id) => {
  const s = data.skills?.[skill];
  const t = s?.perkText?.[id] || {};
  return { id, name: t.name || id, text: t.text || '' };
};

export function perkOffers(p, data) {
  const out = [];
  for (const skill of SKILLS) {
    const lv = p?.skills?.[skill]?.level ?? 1, row = data.skills?.[skill];
    if (!row?.perks) continue;
    for (const l of PERK_LEVELS) if (lv >= l && !p.perks?.[skill]?.[l] && row.perks[l]) out.push({ skill, level: l, options: row.perks[l].map(id => perkRow(data, skill, id)) });
  }
  return out;
}

export function pickPerk(p, skill, level, id, data) {
  const row = data.skills?.[skill];
  if (!row) return { ok: false, why: 'No such skill' };
  const l = +level;
  if (!row.perks?.[l]?.includes(id)) return { ok: false, why: 'Not a choice here' };
  if ((p.skills?.[skill]?.level ?? 1) < l) return { ok: false, why: `Needs ${row.name} ${l}` };
  if (p.perks?.[skill]?.[l]) return { ok: false, why: 'Already chosen' };
  ((p.perks ||= {})[skill] ||= {})[l] = id;
  return { ok: true };
}

/** The library perk desk: once a season per player, for skills.perkChangeCost coins out of the farm purse. */
export function changePerk(save, p, skill, level, id, data, { season, year, libraryOpen = false } = {}) {
  if (!libraryOpen) return { ok: false, why: 'The perk desk opens with the library shelf' };
  const row = data.skills?.[skill], l = +level, cur = p.perks?.[skill]?.[l];
  if (!cur) return { ok: false, why: 'Nothing chosen there yet' };
  if (!row?.perks?.[l]?.includes(id) || id === cur) return { ok: false, why: 'Not a choice here' };
  const stamp = `${year}:${season}`;
  if (p.perkChanged === stamp) return { ok: false, why: 'Once a season' };
  const cost = tune(data, 'skills.perkChangeCost', 1000);
  if (save.purse < cost) return { ok: false, why: 'Not enough coins' };
  save.purse -= cost;
  p.perks[skill][l] = id;
  p.perkChanged = stamp;
  return { ok: true, coins: -cost };
}

/** Sum of one effect key over the player's perks (data/skills.json skills.<skill>.effects.<perk>.<key>). */
export function perkValue(p, key, data) {
  let v = 0;
  for (const [skill, byLevel] of Object.entries(p?.perks || {})) {
    const eff = data.skills?.[skill]?.effects || {};
    for (const id of Object.values(byLevel || {})) if (eff[id]?.[key] != null) v += eff[id][key];
  }
  return v;
}

export function levelValue(p, skill, key, data) {
  const per = data.skills?.[skill]?.perLevel?.[key] || 0;
  return per * ((p?.skills?.[skill]?.level ?? 1) - 1);
}
