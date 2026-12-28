// Far Wilds F3 — elites with named properties (owner-accepted, the hack-and-mine idea). Pure. The ONE reader of
// data/elites.json. A pack's lead may come out as an elite (Oathwild's champion rank) carrying 1-3 properties; each is
// seen on the monster (an aura in its colour, its name on the plate), does something real in the fight and earns
// better loot. Properties that Oathwild already has as elite affixes (fire, fast, strong, shielded, vampiric, teleport)
// run in Oathwild's sim through its own applyAffixes; Far Wilds' own three (split, chill, thorns) are small rules here
// that the page calls at the right moment (js/client/elites.js).
//
//   rollElite(D, seed, key, ringId, level, { night }) → null | [prop ids]    same seed + key → the same elite
//   eliteName(D, props, base)                         → "Fiery Swift Goblin"
//   makeElite(world, D, u, props)                     lays the properties on a spawned champion (numbers, name, flags)
//   propsOf(D, props)                                 → [{ id, name, colour, about }] for the plate and the card
//   eliteLoot(D, props)                               → { rolls, upgrade, goldK }   what it earns on top
//   thornsBack(D, u, amount)                          → damage that comes back to the striker (0 when none)
//   chillNear(D, u)                                   → { radius, every, seconds } | null
//   splitInto(D, u)                                   → [{ monster, level, hpK, at }]  what it breaks into
import { applyAffixes } from '../../../oathwild/js/rules/foes.js';
import { hash01 } from './packs.js';

const E = D => D.elites || { byRing: {}, props: {}, order: [] };
const hashKey = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h | 0; };

/** Does this pack's lead come out as an elite, and with which properties? (seeded: the same world gives the same elites) */
export function rollElite(D, seed, key, ringId, level, { night = false } = {}) {
  const R = E(D).byRing[ringId];
  if (!R || level < (R.minLevel ?? 1)) return null;
  const k = hashKey(key);
  const chance = Math.min(0.9, R.chance * (night ? E(D).nightChance ?? 1 : 1));
  if (hash01(seed, k, 71) >= chance) return null;
  const [lo, hi] = R.props || [1, 1];
  const n = lo + Math.floor(hash01(seed, k, 72) * (hi - lo + 1));
  const pool = [...E(D).order].filter(id => E(D).props[id]);
  const out = [];
  for (let i = 0; out.length < n && pool.length; i++) out.push(pool.splice(Math.floor(hash01(seed, k, 80 + i) * pool.length), 1)[0]);
  return sortProps(D, out);
}

export function sortProps(D, ids) {
  const order = E(D).order;
  return [...ids].filter(id => E(D).props[id]).sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

export function eliteName(D, props, base) {
  const words = sortProps(D, props || []).map(id => E(D).props[id].name);
  return words.length ? `${words.join(' ')} ${base}` : base;
}

export const propsOf = (D, props) => sortProps(D, props || []).map(id => ({ id, ...E(D).props[id] }));

/**
 * A champion just spawned (spawnScaled with rank champion): its Oathwild affixes for the properties that are Oathwild's
 * (their numbers and their fight rules), Far Wilds' own flags for the rest, and its name.
 */
export function makeElite(world, D, u, props) {
  const ids = sortProps(D, props);
  const P = E(D).props;
  const oath = ids.map(id => P[id].oath).filter(Boolean);
  const base = u.baseName || u.name;
  if (oath.length) applyAffixes(world, u, oath);
  u.elite = true;
  u.fwProps = ids;
  u.baseName = base;
  u.name = eliteName(D, ids, base);
  return u;
}

/** What it earns on top of its own drop: extra loot rolls, a chance per roll to roll a plain piece again, more gold. */
export function eliteLoot(D, props) {
  let rolls = 0, upgrade = 0;
  for (const id of props || []) { const L = E(D).props[id]?.loot || {}; rolls += L.rolls || 0; upgrade = 1 - (1 - upgrade) * (1 - (L.upgrade || 0)); }
  return { rolls, upgrade: Math.round(upgrade * 1000) / 1000, goldK: 1 + 0.5 * (props?.length || 0) };
}

const has = (u, id) => !!u?.fwProps?.includes(id);

/** Thorns: a share of a weapon blow comes back (never a spell's: thorns answer the hand that struck). */
export function thornsBack(D, u, amount, { spell = false } = {}) {
  if (!has(u, 'thorns') || spell || !(amount > 0)) return 0;
  return Math.max(1, Math.round(amount * (E(D).props.thorns.thorns.share ?? 0.2)));
}

export function chillNear(D, u) { return has(u, 'frozen') ? E(D).props.frozen.chill : null; }

/** Splitting: the smaller ones it breaks into (same kind, a level lower, a share of its health each, not elites). */
export function splitInto(D, u) {
  if (!has(u, 'splitting')) return [];
  const S = E(D).props.splitting.split;
  const out = [];
  for (let k = 0; k < (S.count ?? 2); k++) {
    const a = k * Math.PI + (u.facing || 0);
    out.push({ monster: u.defId, level: Math.max(1, (u.level || 1) - (S.levelDown ?? 1)), hpK: S.hp ?? 0.35, at: [u.x + Math.cos(a) * 1.6, u.z + Math.sin(a) * 1.6], name: `Lesser ${u.baseName || u.name}` });
  }
  return out;
}
