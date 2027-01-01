// From a hero and everything they wear, learned and carry to the numbers the fight uses. A mod: see docs/PLAN.md "The stat language".
import { SKILLS } from '../data/skills.js'; import { CLASSES } from '../data/classes.js'; import { STONES } from '../data/items.js'; import { WEB } from '../data/web.js';
import { modsOf } from './items.js'; import { heroLife, powerOf, armorOf } from './scale.js';
const BASE = { crit: .05, critx: .5, leech: 0, killHeal: 0, block: 0, thorns: 0, knock: 0, barrier: 0, proj: 1, pierce: 0, chains: 0, forks: 0, find: 0, potions: 0, take: 1, move: 1, cast: 1, cost: 1, gold: 1, xp: 1, area: 1, dmg: 1, hop: 1, ailtime: 1, potionPower: 1, dodgeWait: 1, wait: 1, rank: 0, hold: 0, heal: 1 };
const has = (m, tags) => !m.t || tags && m.t.every(t => tags.includes(t));
// (base + all adds) x (1 + all incs) x every more. tags / id: only what fits that skill. id undefined = the hero, mods for one skill left out
export function total(mods, s, base = 0, tags, id) { let a = base, i = 1, m = 1; for (const x of mods) { if (x.s !== s || !has(x, tags) || (x.k && x.k !== id)) continue; if (x.op === 'add') a += x.v; else if (x.op === 'inc') i += x.v; else m *= 1 + x.v; } return a * Math.max(.05, i) * m; }
export function gather(h, buffs = []) { // every list the hero has
  const out = []; for (const k in h.gear) if (h.gear[k]) out.push(...modsOf(h.gear[k])); for (const n of h.web ?? []) if (WEB[n]) out.push(...WEB[n].mods); for (const b of buffs) out.push(...b.mods); return out;
}
export const TYPES = ['physical', 'fire', 'cold', 'lightning', 'poison', 'shadow'];
export function sheetOf(h, buffs = []) {
  const C = CLASSES[h.cls], L = h.level, mods = gather(h, buffs), t = (s, b = BASE[s] ?? 0) => total(mods, s, b), S = { mods, level: L, cls: h.cls };
  // auras that are on give their gifts and hold mana back
  let held = 0; for (const id of h.auras ?? []) { const s = SKILLS[id]; if (!s?.aura || !h.bar?.includes(id)) continue; const n = skillOf({ ...S, h }, id); if (!n) continue; held += n.hold; for (const m of giftsOf(h, id, n)) mods.push({ ...m, aura: id }); for (const k in n.flags) mods.push({ f: k, v: n.flags[k], aura: id }); }
  S.h = h; S.life = Math.round(t('life', C.life * heroLife(L))); S.mana = Math.round(t('mana', C.mana * (1 + .03 * (L - 1)))); S.held = Math.min(.95, held); S.manaFree = Math.round(S.mana * (1 - S.held)); S.manaRegen = t('manaRegen', 4 + S.mana * .045); S.lifeRegen = t('lifeRegen', S.life * .006);
  S.armor = Math.round(t('armor', armorOf(L) * .8)); S.power = t('power', h.gear?.main ? 0 : powerOf(L) * .35); S.ward = Math.round(S.life * t('barrier', 0)); const all = t('res.all', 0); S.res = {}; for (const k of TYPES) if (k !== 'physical') S.res[k] = Math.min(.75, all + t('res.' + k, 0));
  for (const k of ['crit', 'critx', 'leech', 'killHeal', 'block', 'thorns', 'knock', 'find', 'take', 'move', 'cast', 'gold', 'xp', 'potionPower', 'dodgeWait', 'area', 'heal']) S[k] = t(k); S.move = Math.min(1.9, S.move); S.block = Math.min(.6, S.block); S.potions = 3 + Math.round(t('potions')); S.rank = Math.round(t('rank')); S.find = t('find', 1) - 1; S.breath = h.cls === 'monk' ? 7 + Math.round(t('breath', 0)) : 0;
  S.flags = {}; for (const m of mods) if (m.f && !m.k) S.flags[m.f] = typeof m.v === 'number' && typeof S.flags[m.f] === 'number' ? Math.max(S.flags[m.f], m.v) : m.v; return S;
}
// what an aura gives: its own gift and those of its upgrades
export const giftsOf = (h, id, n) => [...SKILLS[id].aura(1 + SKILLS[id].per * (n.rank - 1)), ...SKILLS[id].ups.flatMap(u => u.gift && h.ups?.[`${id}.${u.id}`] ? u.gift(Math.min(u.max, h.ups[`${id}.${u.id}`])) : [])];
export const learned = (h, id) => h.ranks?.[id] ?? 0;
// What a cast of this skill really uses, or null if the hero does not have it
export function skillOf(S, id, rankIs) {
  const s = SKILLS[id], h = S.h; if (!s || s.cls !== h.cls) return null; const own = rankIs ?? learned(h, id); if (!own) return null;
  const mods = S.mods.slice(); for (const u of s.ups) { const n = h.ups?.[`${id}.${u.id}`]; if (n) for (const m of u.mods(Math.min(n, u.max))) mods.push({ ...m, k: id }); } for (const st of h.stones?.[id] ?? []) if (st && STONES[st.k]) for (const m of STONES[st.k].mods(st.l)) mods.push({ ...m, k: id });
  const T = s.tags, t = (k, b) => total(mods, k, b, T, id), bonus = Math.round(t('rank', 0)), rank = own + bonus, per = 1 + s.per * (rank - 1), n = { id, name: s.name, kind: s.kind, tags: T, rank, own, bonus, per, shape: s.shape, dtype: s.dmg, ult: !!s.ult };
  n.flags = { ...s.flags }; for (const m of mods) if (m.f && (!m.k || m.k === id) && has(m, T)) { if (m.f === 'also') (n.flags.also ??= []).push(m.v); else n.flags[m.f] = typeof m.v === 'number' && typeof n.flags[m.f] === 'number' ? Math.max(n.flags[m.f], m.v) : m.v; }
  const pow = total(mods.filter(m => m.s === 'power'), 'power', h.gear?.main ? 0 : powerOf(h.level) * .35); n.power = pow;
  if (n.flags.turn) { n.dtype = n.flags.turn; n.tags = [...T.filter(x => x !== s.dmg), n.dtype]; }
  const D = n.tags, d = (k, b) => total(mods, k, b, D, id); n.dmg = s.kind === 'raise' || !s.mult ? 0 : pow * s.mult * per * d('dmg', 1) * (n.flags.selfLess ? 1 - n.flags.selfLess : 1);
  n.crit = Math.min(.95, d('crit', BASE.crit + (s.crit ?? 0))); n.critx = d('critx', BASE.critx); n.cast = (s.cast ?? .5) / Math.max(.2, t('cast', 1)); n.cost = Math.round((s.cost ?? 0) * Math.max(.1, t('cost', 1)) * (s.per && !s.mult && id === 'blink' ? 1 / per : 1)); n.gain = s.gain ? Math.round(t('gain', s.gain)) : 0;
  const area = t('area', 1), width = t('width', 1); n.proj = Math.round(t('proj', s.proj ?? 1)); n.pierce = Math.round(t('pierce', s.pierce ?? 0)); n.chains = Math.round(t('chains', s.chains ?? 0)); n.forks = t('forks', 0); n.hop = (s.hop ?? 6) * total(mods.filter(m => m.op !== 'add'), 'hop', 1, T, id) + total(mods.filter(m => m.op === 'add'), 'hop', 0, T, id); n.fade = (s.fade ?? 0) * Math.max(0, mods.filter(m => m.s === 'fade').reduce((a, m) => a + m.v, 1));
  n.range = t('range', s.range ?? 0); n.speed = s.speed; n.r = (s.r ?? .4) * width; n.blast = (s.blast ?? 0) * area; n.field = (s.field ?? 0) * area; n.length = t('length', s.length ?? 0); n.dur = t('dur', s.dur ?? 0); n.every = s.every ?? .5; n.count = Math.round(t('count', s.count ?? 0)); n.strikes = Math.round(t('strikes', s.strikes ?? 0)); n.reach = (s.reach ?? 0) * area; n.wait = s.wait ? Math.max(5, total(mods, 'wait', s.wait, T, id)) : 0; n.knock = t('knock', s.knock ?? 0); n.leech = t('leech', s.leech ?? 0); n.ailtime = t('ailtime', 1); n.aildmg = t('aildmg', 1); n.venom = D.includes('poison') ? 1 : 1 + mods.reduce((a, m) => a + (m.s === 'dmg' && m.op === 'inc' && m.t?.length === 1 && m.t[0] === 'poison' ? m.v : 0), 0); n.share = s.share; n.ward = (s.ward ?? 0) * per * total(mods.filter(m => m.op !== 'add'), 'ward', 1, T, id); n.take = (s.take ?? 0) * per; n.give = s.kind === 'raise' ? s.give ?? 1 : Math.min(.6, (s.kind === 'curse' ? s.give ?? 0 : 0) * per); n.hold = s.hold ? Math.max(.05, t('hold', s.hold)) : 0;
  n.arc = s.arc ? Math.min(6.2, t('arc', s.arc)) : 0; n.stun = s.stun ? t('stun', s.stun) : 0; n.boon = (s.boon ?? 0) * per; n.heal = (s.heal ?? 0) * per * t('heal', 1); n.cut = Math.min(.75, (s.cut ?? 0) * per);
  n.ail = {}; for (const a of ['burn', 'chill', 'freeze', 'shock', 'poison', 'bleed']) { const v = t('ail.' + a, s.ail?.[a] ?? 0); if (v > 0) n.ail[a] = Math.min(1, v); }
  if (s.kind === 'raise' || s.minion) { const m = k => total(mods, 'minion.' + k, k === 'max' ? s.max : 1, T, id); n.minion = s.minion; n.max = Math.max(1, Math.round(m('max'))); n.mdmg = pow * s.mult * per * m('dmg'); n.mlife = 55 * heroLife(h.level) * 1.1 * (1 + .18 * (rank - 1)) * m('life'); }
  if (n.flags.selfLess && s.kind !== 'raise') n.mored = -n.flags.selfLess; return n;
}
