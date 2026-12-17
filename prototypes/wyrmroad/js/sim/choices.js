// R7 (owner 2026-12-16: "Choices could effect outcome or grant benefits for trade off"): choices with a price. Pure — the
// sim, the room server, the screens and the tests share it. The table is data/choices.json (merged as data.choices).
//
// A hero keeps what they chose in story.flags { choiceId: optionId } and the one-off gains they were given in story.got
// ['choiceId:optionId'] (a replay may choose again; a purse or a sword is never given twice). The road choices (Act I's
// chain, Act II's fork) stay in story.choices (js/sim/route.js) — those are the host's online, these are each hero's.
//
//   cond(flags, 'vessa_fate=spare' | '!grell_fate' | 'a=x|b=y')   → does it hold (| = any of them)
//   choiceOf(data, id) / optionOf(data, id, pick)
//   asksFor(data, chapterId, flags)        → the outro choices of a chapter still to ask (in order, their `if` holding)
//   boonsFor(data, flags, act)             → [{ choice, option, boon, k }] active while playing a chapter of that act
//   boonTotals(list)                       → { power, spell, hp, food, charge, price } summed k
//   effectText(data, e)                    → "+150 gold now", "−10% max health in Act I" … (numbers from the data, never typed twice)
//   effectLasts(e)                         → 'now' | 'Act I' | …
//   grantChoice(data, hero, choiceId, pick, { tier, rand, makeItem }) → { gold, items, notes } — sets the flag, pays / gives once
//   lineShown(line, flags)                 → a scene line [speaker, text, dir, cond] shown for these flags (the 4th = condition)
//   allyBoost(data, flags, allyId, act)    → k (the story ally's strength change from a choice)
//   cleanFlags(data, flags)                → only known choices with known options (saves, the wire)

import { rollItem } from './items.js';

const ACT_NAMES = ['', 'Act I', 'Act II', 'Act III'];
export const BOON_KEYS = ['power', 'spell', 'hp', 'food', 'charge', 'price'];

/** Does a condition hold for these flags? 'c=o' chosen o · 'c' chosen anything · '!c' not chosen · '!c=o' not o · 'x|y' either. */
export function cond(flags, s) {
  if (!s) return true;
  const F = flags || {};
  return String(s).split('|').some(part => {
    const t = part.trim(); if (!t) return true;
    const neg = t[0] === '!', body = neg ? t.slice(1) : t, [c, o] = body.split('=');
    const v = Object.hasOwn(F, c) ? F[c] : undefined;
    const ok = o == null ? v != null : v === o;
    return neg ? !ok : ok;
  });
}
export const choiceOf = (data, id) => (data?.choices?.choices && Object.hasOwn(data.choices.choices, id) ? data.choices.choices[id] : null);
export const optionOf = (data, id, pick) => choiceOf(data, id)?.options.find(o => o.id === pick) || null;
/** A choice is asked in this chapter (`chapter` may list several: 'brokenreach|kingsway'). */
export const askedIn = (c, chapterId) => String(c?.chapter || '').split('|').includes(chapterId);

/** The outro choices of a chapter still to ask now, in the table's order (their `if` holding for these flags). */
export function asksFor(data, chapterId, flags = {}) {
  const C = data?.choices?.choices || {};
  return Object.entries(C).filter(([, c]) => c.at === 'outro' && askedIn(c, chapterId) && cond(flags, c.if)).map(([id]) => id);
}

/** Saved flags made safe: known choices, known options only. */
export function cleanFlags(data, flags) {
  const out = {};
  if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return out;
  if (!data?.choices) { for (const [k, v] of Object.entries(flags)) if (typeof v === 'string') out[k] = v; return out; }   // no table loaded: keep as is
  for (const [k, v] of Object.entries(flags)) if (typeof v === 'string' && optionOf(data, k, v)) out[k] = v;
  return out;
}
export const cleanGot = (data, got) => (Array.isArray(got) ? [...new Set(got.filter(s => typeof s === 'string' && (!data?.choices || (([c, o]) => optionOf(data, c, o))(s.split(':')))))] : []);

/** Every lasting boon a hero's choices give while playing a chapter of act `act`. */
export function boonsFor(data, flags, act = 1) {
  const out = [];
  for (const [id, pick] of Object.entries(flags || {})) {
    const o = optionOf(data, id, pick); if (!o) continue;
    for (const e of [...(o.gains || []), ...(o.costs || [])]) if (e.boon && BOON_KEYS.includes(e.boon) && (!e.act || e.act.includes(act))) out.push({ choice: id, option: pick, boon: e.boon, k: e.k || 0, act: e.act || null, e });
  }
  return out;
}
export function boonTotals(list) {
  const t = Object.fromEntries(BOON_KEYS.map(k => [k, 0]));
  for (const b of list || []) t[b.boon] += b.k;
  return t;
}
/** The story ally's strength change from the world's (lead / host) choices in a chapter of this act. */
export function allyBoost(data, flags, allyId, act = 1) {
  let k = 0;
  for (const [id, pick] of Object.entries(flags || {})) {
    const o = optionOf(data, id, pick); if (!o) continue;
    for (const e of [...(o.gains || []), ...(o.costs || [])]) if (e.ally === allyId && (!e.act || e.act.includes(act))) k += e.k || 0;
  }
  return k;
}

// ------------------------------------------------------------------------------------------------ words
const pct = k => `${Math.round(Math.abs(k) * 100)}%`;
const actList = a => (a && a.length ? a.map(n => ACT_NAMES[n] || `Act ${n}`).join(' and ') : null);
/** How long an effect lasts, in words: 'now' for one-off gains, else the acts it holds in. */
export const effectLasts = e => (e.gold != null || e.item ? 'now' : actList(e.act) || (e.boon || e.ally ? 'the whole road' : null));
const SLOT_WORD = { weapon: 'weapon', armour: 'armour set', offhand: 'off-hand piece', trinket: 'trinket' };
const RARITY_WORD = r => (r ? r[0].toUpperCase() + r.slice(1) : '');
/** One effect as the card shows it (gains and costs share the words; the sign of the number tells which way it goes). */
export function effectText(data, e) {
  const when = actList(e.act);
  const tail = when ? ` in ${when}` : '';
  if (e.gold != null) return e.gold >= 0 ? `+${e.gold} gold, now` : `Pay ${Math.abs(e.gold)} gold`;
  if (e.item) {
    if (e.item.base) { const b = data?.items?.items?.find(x => x.id === e.item.base); return `${b?.name || 'A piece of gear'} (${RARITY_WORD(e.item.rarity || 'legendary')}), for certain`; }
    return `A ${RARITY_WORD(e.item.rarity)} ${SLOT_WORD[e.item.slot] || 'piece'} for your class, now`;
  }
  if (e.boon) {
    const up = e.k >= 0, s = up ? '+' : '−';
    switch (e.boon) {
      case 'power': return `${s}${pct(e.k)} damage${tail}`;
      case 'spell': return `${s}${pct(e.k)} spell damage${tail}`;
      case 'hp': return `${s}${pct(e.k)} max health${tail}`;
      case 'food': return `Food heals ${pct(e.k)} ${up ? 'more' : 'less'}${tail}`;
      case 'charge': return `Your spell charges ${pct(e.k)} ${up ? 'slower' : 'faster'}${tail}`;
      case 'price': return `The Peddler charges ${pct(e.k)} ${up ? 'more' : 'less'}${tail}`;
    }
  }
  if (e.ally) {
    const a = data?.chapters?.allies?.[e.ally];
    return `${a?.name || 'Your ally'} fights beside you ${pct(e.k)} ${e.k >= 0 ? 'stronger' : 'weaker'}${tail}`;
  }
  return e.text || '';
}
/** Is an effect good for the hero? (a boon's sign; a price or a charge time going UP is bad) */
export function effectGood(e) {
  if (e.gold != null) return e.gold >= 0;
  if (e.boon === 'price' || e.boon === 'charge') return e.k < 0;
  if (e.boon || e.ally) return e.k >= 0;
  return true;
}

// ------------------------------------------------------------------------------------------------ granting
/**
 * A hero picked an option: record it, pay what it costs, give what it gives (once). hero = the SAVED hero (gold, bag,
 * story). opts.makeItem(spec, hero) → an owned item for { slot, rarity } / { base, rarity } (the caller rolls it: the
 * save and the sim each have their own roller). Returns { gold, items: [item], first } (first = its one-offs were new).
 */
export function grantChoice(data, hero, choiceId, pick, { makeItem = null } = {}) {
  const o = optionOf(data, choiceId, pick); if (!o || !hero) return { gold: 0, items: [], first: false };
  hero.story ||= {};
  const flags = (hero.story.flags ||= {}), got = (hero.story.got ||= []);
  flags[choiceId] = pick;
  const key = `${choiceId}:${pick}`, first = !got.includes(key);
  let gold = 0; const items = [];
  for (const e of [...(o.gains || []), ...(o.costs || [])]) {
    if (e.gold != null) {
      if (e.gold < 0) gold += e.gold;                        // a payment: every time
      else if (first) gold += e.gold;                        // a purse: once
    } else if (e.item && first && makeItem) { const it = makeItem(e.item, hero); if (it) items.push(it); }
  }
  if (first) got.push(key);
  hero.gold = Math.max(0, Math.round((hero.gold || 0) + gold));
  return { gold, items, first };
}

/** The item an option gives, rolled for the hero's class at the tier of the chapter the choice is asked in. */
export function choiceItem(data, spec, hero, chapterId, rand = Math.random) {
  const ch = data.chapters.chapters.find(c => c.id === String(chapterId || '').split('|')[0]);
  const tier = Math.max(0, Math.round(ch?.tier ?? 0));
  const it = rollItem(data.items, { chapter: tier, cls: hero.cls, slot: spec.slot || null, base: spec.base || null, minRarity: spec.rarity || 'common', rand });
  if (it && spec.rarity && it.rarity !== spec.rarity && !spec.base) { it.rarity = spec.rarity; }
  return it;
}

/** A scene line is shown for these flags: its 4th element is a condition (cond()). '@ask' lines are the choices. */
export const lineShown = (line, flags) => !line[3] || cond(flags, line[3]);
export const isAsk = line => line?.[0] === '@ask';
