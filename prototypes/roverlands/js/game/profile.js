// A player's saved profile (Expansion 1 M2, docs/EXPANSION-1.md "Profile"): gold, what they own, their look, job levels,
// achievements, stats. PURE (no DOM, no storage, no sockets): the room (js/net/room-core.js) is the only thing that
// changes it, on the server for online rooms and in the page (js/net/loopback.js) for solo play. Where it is kept:
// server/profiles.mjs (online, <data>/profiles.json keyed `acct:<id>` or `dev:<device id>`) and localStorage
// `roverlands.profile` (solo).
//
//   profile = { v: 1, gold, owned: { vehicles: [ids], clothes: ['slot:id'], items: [ids], kits: [ids] }, look,
//               jobs: { <jobId>: { level, done: [levels done at least once], upgrades: [ids], best } },
//               ach: { <achId>: timeDone }, stats: { metres, jumps, … }, seen: { jobs: [ids] } }
//
// Clothes are owned as 'slot:id' (the look editor's wear slots: 'top:tshirt', 'hat:ball_cap'), because the same part
// id can be in two slots ('wraps' is a top AND shoes). Rule 2 of the expansion: nothing bought is ever taken away —
// there is no sell and no loss here; gold only goes up through grant() and down through buy().
//
// These helpers change the profile they are handed IN PLACE (the room holds the one live copy) and say what happened.

export const PROFILE_V = 1;
export const START_GOLD = 200;
export const START_VEHICLES = Object.freeze(['trail_jeep']);
/** Plain everyday clothes everybody starts with (Chibi 2.5/2.6 part ids, avatar-2d/js/parts). */
export const START_CLOTHES = Object.freeze(['top:tshirt', 'bottom:jeans', 'shoes:sneakers', 'hat:ball_cap']);
export const OWN_KINDS = Object.freeze(['vehicles', 'clothes', 'items', 'kits']);
export const MAX_GOLD = 1_000_000_000;
export const MAX_GRANT = 100_000;                 // one grant (one job step) can never pay more than this
const MAX_OWNED = 400;                            // per kind
export const ITEM_ID = /^[a-z0-9_]{1,40}(:[a-z0-9_]{1,40})?$/;
const KEY = /^[a-z0-9_]{1,40}$/;

const intIn = (v, lo, hi, def) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : def;
const idList = (v, n = MAX_OWNED, re = ITEM_ID) => [...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && re.test(x)))].slice(0, n);

/** A brand-new player's profile. */
export function newProfile(look = null) {
  return { v: PROFILE_V, gold: START_GOLD, owned: { vehicles: [...START_VEHICLES], clothes: [...START_CLOTHES], items: [], kits: [] },
    look: look && typeof look === 'object' ? look : null, jobs: {}, ach: {}, stats: {}, seen: { jobs: [] } };
}

/**
 * Anything read back from storage, made into a valid profile (a broken or hand-edited save never crashes a room).
 * The starting vehicle and clothes are always owned (they were given, so they can never be lost).
 */
export function cleanProfile(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return newProfile();
  const p = newProfile(x.look && typeof x.look === 'object' && !Array.isArray(x.look) ? x.look : null);
  p.gold = intIn(x.gold, 0, MAX_GOLD, START_GOLD);
  for (const k of OWN_KINDS) p.owned[k] = idList([...(p.owned[k] || []), ...(x.owned?.[k] || [])]);
  if (x.jobs && typeof x.jobs === 'object') for (const [id, j] of Object.entries(x.jobs).slice(0, 100)) {
    if (!KEY.test(id) || !j || typeof j !== 'object') continue;
    p.jobs[id] = { level: intIn(j.level, 1, 999, 1), done: [...new Set((Array.isArray(j.done) ? j.done : []).filter(Number.isInteger))].slice(0, 100).sort((a, b) => a - b),
      upgrades: idList(j.upgrades, 50), ...(Number.isFinite(j.best) ? { best: j.best } : {}) };
  }
  if (x.ach && typeof x.ach === 'object') for (const [id, t] of Object.entries(x.ach).slice(0, 300)) if (KEY.test(id) && Number.isFinite(t)) p.ach[id] = t;
  if (x.stats && typeof x.stats === 'object') for (const [k, v] of Object.entries(x.stats).slice(0, 60)) if (KEY.test(k) && Number.isFinite(v)) p.stats[k] = v;
  p.seen.jobs = idList(x.seen?.jobs, 200, KEY);
  return p;
}

/**
 * data/shop.json -> Map(id -> { id, kind, name, price, soon }). `kind` is the owned list it goes in. Ids are unique across
 * the whole shop (a test checks); a row with no usable price is left out.
 */
export function shopTable(shop) {
  const T = new Map();
  for (const kind of OWN_KINDS) for (const r of Array.isArray(shop?.[kind]) ? shop[kind] : []) {
    if (!r || typeof r.id !== 'string' || !ITEM_ID.test(r.id) || T.has(r.id)) continue;
    if (!Number.isInteger(r.price) || r.price < 0) continue;
    T.set(r.id, { id: r.id, kind, name: r.name || r.id, price: r.price, soon: !!r.soon });
  }
  return T;
}

export const owns = (profile, kind, id) => !!profile?.owned?.[kind]?.includes(id);

/** null when `itemId` can be bought now, else a player-facing sentence saying why not. */
export function buyRefusal(profile, table, itemId) {
  const row = table.get(itemId);
  if (!row) return 'That is not for sale.';
  if (row.soon) return 'Not for sale yet — coming soon.';
  if (owns(profile, row.kind, itemId)) return 'You already own that.';
  if (profile.owned[row.kind].length >= MAX_OWNED) return 'You cannot carry any more of those.';
  if (profile.gold < row.price) return `You need ${row.price - profile.gold} more gold.`;
  return null;
}
/** Buy: -> { ok: true, row, price } (gold taken, the thing owned forever) | { ok: false, why }. */
export function applyBuy(profile, table, itemId) {
  const why = buyRefusal(profile, table, itemId);
  if (why) return { ok: false, why };
  const row = table.get(itemId);
  profile.gold -= row.price;
  profile.owned[row.kind].push(itemId);
  return { ok: true, row, price: row.price };
}
/** Pay: -> { ok: true, amount } | { ok: false }. Whole gold only, more than 0, at most MAX_GRANT, never past MAX_GOLD. */
export function applyGrant(profile, amount) {
  if (!Number.isFinite(amount)) return { ok: false };
  const n = Math.min(MAX_GRANT, Math.floor(amount), MAX_GOLD - profile.gold);
  if (n <= 0) return { ok: false };
  profile.gold += n;
  return { ok: true, amount: n };
}
