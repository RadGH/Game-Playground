// Farhaul — towns that grow (docs/haulroad.md §4.2, §12; H10). PURE (changes the state it is given).
//
// A town has a tier (the Landing 1-5, villages and the outer-ring camp 1-3). Each tier after the first has a shopping list
// (data/towns.json; other towns take the Landing's list for the same tier × listScale). Goods handed in at the town's board
// (from the bag, or from a vehicle of yours parked near it) fill the list; a full list starts the tier's building sites:
// up to town.sitesAtOnce at a time, each one stage every town.stageSeconds (1 stakes … 5 roof = finished); when the last
// site is finished the tier is reached and its services open (an event per service: the page shows a banner).
// Services: shops with a market (sell / buy goods; stock refills each game day; buy price = sell price × town.buyMarkup ×
// (1 − discount)), vehicle sales (the bought vehicle waits on the Landing's garage pad), the clinic (wake there with no bed).
// The weekly ask (the Landing, from tier 2): a small list every town.weekDays game days; met = bonus credits + a discount
// for the next week; missed = nothing at all (it never takes anything).
//
// Where things are comes from the realm (the page, or the co-op server): state.world.places =
//   { [townId]: { kind: 'landing' | 'village' | 'outpost', name, board: [x, y, z], services: { [serviceId]: [x, y, z] } } }
// The Landing's id is always 'landing'.
//
//   townDef / tierDef / listFor / servicesOpen / discountOf / buyUnit / sellUnit / stockFull / marketOf   (pure readers)
//   landingTier(state) · tierOpen(state, t)          the Landing's tier; is a tier-t part set open (debug worlds: always)
//   townHandlers: townDeliver { town, from: 'bag' | vehicleId } · townBuy { town, service, item, n } ·
//                 townSell { town, service, item, n } · grantTown { town, tier, given? } (debug)
//   advanceTowns(state, data, now)                   sites go up, tiers finish, stock refills, the weekly ask turns → events
//   ensureTowns(state, data)                         a town state for every place (old saves; new towns)
import { tune, tuneMs } from './tuning.js';
import { count, remove, room } from './bag.js';
import { itemOf, isGood } from './items.js';
import { flatDist, giveItem } from './drops.js';
import { hashSeed } from './rng.js';

const KINDS = ['landing', 'village', 'outpost'];
export const townDef = (data, kind) => data.towns.kinds[kind] || null;
export const serviceDef = (data, id) => (typeof id === 'string' && Object.hasOwn(data.towns.services, id) ? data.towns.services[id] : null);
export const tierDef = (data, kind, tier) => townDef(data, kind)?.tiers.find(t => t.tier === tier) || null;
export const topTier = (data, kind) => townDef(data, kind)?.tiers.length || 1;

/** The shopping list that reaches `tier` for a town of `kind` (the Landing's list × listScale, rounded; ≥ 1 each). */
export function listFor(data, kind, tier) {
  const T = townDef(data, kind); if (!T || tier < 2 || tier > T.tiers.length) return null;
  const own = tierDef(data, kind, tier)?.needs;
  if (own) return { ...own };
  const base = tierDef(data, 'landing', tier)?.needs; if (!base) return null;
  return Object.fromEntries(Object.entries(base).map(([g, n]) => [g, Math.max(1, Math.round(n * (T.listScale ?? 1)))]));
}

export const newTown = kind => ({ kind, tier: 1, given: {}, build: null, stock: {}, stockDay: -1, ask: null, bonusWeek: null });

/** A town state for every known place (and the Landing always). */
export function ensureTowns(state, data) {
  state.towns ||= {};
  if (!state.towns.landing) state.towns.landing = newTown('landing');
  for (const [id, pl] of Object.entries(state.world.places || {})) if (!state.towns[id] && KINDS.includes(pl.kind)) state.towns[id] = newTown(pl.kind);
  for (const t of Object.values(state.towns)) {
    // (a save from before H10: { tier, given } only)
    t.kind ||= 'landing'; t.given ||= {}; t.build ??= null; t.stock ||= {}; t.stockDay ??= -1; t.ask ??= null; t.bonusWeek ??= null;
  }
}

export const landingTier = state => state.towns?.landing?.tier ?? 1;
export const tierOpen = (state, t) => !!state.debug || landingTier(state) >= (t ?? 1);

/** The services standing at a town's tier (every tier up to it). */
export function servicesOpen(data, town) {
  const out = [];
  for (const t of townDef(data, town.kind)?.tiers || []) if (t.tier <= town.tier) out.push(...(t.services || []));
  return out;
}
export const dayOf = (data, now) => Math.floor(now / (tune(data, 'town.dayMinutes') * 60000));
const weekOf = (data, now) => Math.floor(dayOf(data, now) / Math.max(1, Math.floor(tune(data, 'town.weekDays'))));

/** The discount off buy prices at a service: the tier's, + the weekly ask's bonus week, + the exchange's. */
export function discountOf(data, town, svcId, now) {
  let d = tierDef(data, town.kind, town.tier)?.discount || 0;
  if (town.bonusWeek != null && town.bonusWeek === weekOf(data, now)) d += tune(data, 'town.askDiscount');
  if (serviceDef(data, svcId)?.best) d += tune(data, 'town.exchangeDiscount');
  return Math.min(0.9, d);
}
/** Extra pay for goods sold here: the kind's specialty × every reached tier's buys. */
export function sellMult(data, town, good) {
  let m = townDef(data, town.kind)?.specialty?.buys?.[good] ?? 1;
  for (const t of townDef(data, town.kind)?.tiers || []) if (t.tier <= town.tier && t.buys?.[good]) m *= t.buys[good];
  return m;
}
const price = (data, g) => data.towns.prices[g] ?? null;
/** Credits for one unit, to 2 decimals (the shown number is the rule: lessons 64). */
export const buyUnit = (data, town, svcId, g, now) => Math.round(price(data, g) * tune(data, 'town.buyMarkup') * (1 - discountOf(data, town, svcId, now)) * 100) / 100;
export const sellUnit = (data, town, g) => Math.round(price(data, g) * sellMult(data, town, g) * 100) / 100;
/** What n cost / pay in whole credits: a buy rounds up, a sale rounds down. */
export const buyTotal = (data, town, svcId, g, n, now) => Math.ceil(buyUnit(data, town, svcId, g, now) * n - 1e-6);
export const sellTotal = (data, town, g, n) => Math.floor(sellUnit(data, town, g) * n + 1e-6);

/** A town's tier market (every tier up to its own): { sells: Set, buys: Set }. */
function tierMarket(data, tier) {
  const sells = new Set(), buys = new Set();
  for (const [t, m] of Object.entries(data.towns.market)) if (+t <= tier) { m.sells.forEach(g => sells.add(g)); m.buys.forEach(g => buys.add(g)); }
  return { sells, buys };
}
/** What a service sells and buys at its town's tier → { sells: [goods], buys: [goods] } (sells: what has a price). */
export function marketOf(data, town, svcId) {
  const S = serviceDef(data, svcId); if (!S?.market) return { sells: [], buys: [] };
  const tm = tierMarket(data, town.tier);
  const pick = (w, set) => (w === 'tier' ? [...set] : w === 'all' ? Object.keys(data.towns.prices) : w || []).filter(g => price(data, g) != null && itemOf(data, g));
  const open = g => (data.towns.goodTier?.[g] ?? 1) <= town.tier;
  return { sells: pick(S.market.sells, tm.sells).filter(open), buys: pick(S.market.buys, tm.buys) };
}
/** A good's full daily stock at a town (stockBase by kind × the tier's stock). */
export function stockFull(data, town, g) {
  const kind = itemOf(data, g)?.kind, base = data.towns.stockBase[kind] ?? 0;
  return Math.max(1, Math.round(base * (tierDef(data, town.kind, town.tier)?.stock ?? 1)));
}
/** Stock left of g at a service today (a missing entry, or one from an earlier day, = full: stock refills each game day). */
export const stockLeft = (data, town, svcId, g, now) => (town.stockDay === dayOf(data, now) ? town.stock?.[svcId]?.[g] : null) ?? stockFull(data, town, g);

/** The weekly ask for a week (the Landing's tier picks the pool; the world seed and the week pick the list). */
function askFor(state, data, week) {
  const tier = landingTier(state), pool = data.towns.ask.pools[String(Math.min(tier, 5))];
  if (!pool?.length) return null;
  const k = hashSeed(state.world.seed, 'ask', week) % pool.length;
  return { week, needs: { ...pool[k] }, given: {}, met: false, bonus: data.towns.ask.bonus[String(Math.min(tier, 5))] || 0 };
}
const askOn = (data, town) => town.kind === 'landing' && (townDef(data, 'landing').tiers.find(t => t.ask)?.tier ?? 99) <= town.tier;

// ------------------------------------------------------------------ the sites
function startBuild(state, data, id, town, now) {
  const next = tierDef(data, town.kind, town.tier + 1);
  town.build = { tier: town.tier + 1, queue: [...(next?.sites || [])], sites: {}, startedAt: now };
  town.given = {};
  return [{ type: 'townBuilding', town: id, tier: town.tier + 1, sites: [...town.build.queue] }];
}
/** Sites go up: each active one is at stage 1 + (time since it started ÷ a stage), finished at 5; a finished site makes
 *  room for the next queued one, which starts at the moment the room was made (exact for any jump in time). */
function advanceBuild(state, data, id, town, now) {
  const B = town.build, events = [], stage = tuneMs(data, 'town.stageSeconds'), atOnce = Math.max(1, Math.floor(tune(data, 'town.sitesAtOnce')));
  const active = () => Object.entries(B.sites).filter(([, s]) => !s.done);
  // fill the free slots (at the start: all at once)
  const fill = at => { while (B.queue.length && active().length < atOnce) { const lot = B.queue.shift(); B.sites[lot] = { stage: 1, startedAt: at, done: false }; events.push({ type: 'siteStarted', town: id, site: lot, at }); } };
  if (!Object.keys(B.sites).length) fill(B.startedAt);
  for (let guard = 0; guard < 200; guard++) {
    // the next site to finish before now
    let first = null;
    for (const [lot, s] of active()) { const end = s.startedAt + 4 * stage; if (end <= now && (!first || end < first.end)) first = { lot, s, end }; }
    if (!first) break;
    first.s.stage = 5; first.s.done = true; first.s.doneAt = first.end;
    events.push({ type: 'siteDone', town: id, site: first.lot, tier: B.tier });
    fill(first.end);
  }
  for (const [lot, s] of active()) {
    const st = Math.min(5, 1 + Math.floor((now - s.startedAt) / stage));
    if (st !== s.stage) { s.stage = st; events.push({ type: 'siteStage', town: id, site: lot, stage: st }); }
  }
  if (!B.queue.length && !active().length) {
    const was = town.tier;
    town.tier = B.tier; town.build = null; town.given = {};
    const def = tierDef(data, town.kind, town.tier);
    events.push({ type: 'tierDone', town: id, tier: town.tier, from: was, name: def?.name || '' });
    for (const s of def?.services || []) events.push({ type: 'serviceOpened', town: id, service: s });
    town.stock = {};                                   // (the new tier's stock, from now)
  }
  return events;
}

export function advanceTowns(state, data, now) {
  if (!state.towns) return [];
  const events = [], week = weekOf(data, now);
  for (const [id, town] of Object.entries(state.towns)) {
    if (town.build) events.push(...advanceBuild(state, data, id, town, now));
    if (askOn(data, town) && (!town.ask || town.ask.week !== week)) {
      if (town.ask && !town.ask.met) events.push({ type: 'askMissed', town: id, week: town.ask.week });   // (nothing is taken: lead decision 7)
      town.ask = askFor(state, data, week);
      if (town.ask) events.push({ type: 'askNew', town: id, week, needs: { ...town.ask.needs } });
    }
  }
  return events;
}

// ------------------------------------------------------------------ commands
const placeOf = (state, id) => (typeof id === 'string' && Object.hasOwn(state.world.places || {}, id) ? state.world.places[id] : null);
function townOf(state, data, id) {
  const pl = placeOf(state, id); if (!pl) return null;
  ensureTowns(state, data);
  return state.towns[id] || null;
}

/** What `slots` can hand in to a town right now → { list: { g: n }, ask: { g: n } } (the list first, then the ask). */
export function handInPlan(data, town, slots) {
  const out = { list: {}, ask: {} };
  const have = g => count(slots, g) - (out.list[g] || 0);
  const need = !town.build ? listFor(data, town.kind, town.tier + 1) : null;
  if (need) for (const [g, n] of Object.entries(need)) { const k = Math.min(n - (town.given[g] || 0), count(slots, g)); if (k > 0) out.list[g] = k; }
  if (town.ask && !town.ask.met) for (const [g, n] of Object.entries(town.ask.needs)) { const k = Math.min(n - (town.ask.given[g] || 0), have(g)); if (k > 0) out.ask[g] = k; }
  return out;
}

export const townHandlers = {
  townDeliver(state, data, p, cmd, now) {
    const town = townOf(state, data, cmd.town); if (!town) return { refused: 'noTown' };
    const pl = placeOf(state, cmd.town);
    if (flatDist(p.at, pl.board) > tune(data, 'town.reach')) return { refused: 'tooFar' };
    let slots;
    if (cmd.from === 'bag' || cmd.from == null) slots = p.bag;
    else {
      const v = state.vehicles?.[cmd.from];
      if (!v) return { refused: 'noVehicle' };
      if (v.owner !== p.id) return { refused: 'notYourVehicle' };
      if (v.recall) return { refused: 'recalling' };
      if (flatDist(v.at, pl.board) > tune(data, 'town.vehicleReach')) return { refused: 'vehicleTooFar' };
      slots = state.containers[v.id]?.slots;
      if (!slots) return { refused: 'noVehicle' };
    }
    const plan = handInPlan(data, town, slots);
    if (!Object.keys(plan.list).length && !Object.keys(plan.ask).length) return { refused: town.build && (!town.ask || town.ask.met) ? 'townBuilding' : 'nothingWanted' };
    const events = [];
    for (const [g, n] of Object.entries(plan.list)) { remove(slots, g, n); town.given[g] = (town.given[g] || 0) + n; }
    for (const [g, n] of Object.entries(plan.ask)) { remove(slots, g, n); town.ask.given[g] = (town.ask.given[g] || 0) + n; }
    events.push({ type: 'delivered', player: p.id, town: cmd.town, from: cmd.from || 'bag', list: plan.list, ask: plan.ask });
    const need = listFor(data, town.kind, town.tier + 1);
    if (need && !town.build && Object.entries(need).every(([g, n]) => (town.given[g] || 0) >= n)) events.push(...startBuild(state, data, cmd.town, town, now), ...advanceBuild(state, data, cmd.town, town, now));
    if (town.ask && !town.ask.met && Object.entries(town.ask.needs).every(([g, n]) => (town.ask.given[g] || 0) >= n)) {
      town.ask.met = true;
      town.bonusWeek = town.ask.week + 1;
      p.credits = (p.credits || 0) + town.ask.bonus;
      events.push({ type: 'askMet', player: p.id, town: cmd.town, bonus: town.ask.bonus, discount: tune(data, 'town.askDiscount') });
    }
    return { events };
  },

  townBuy(state, data, p, cmd, now) {
    const r = atService(state, data, p, cmd); if (r.refused) return r;
    const { town } = r, g = cmd.item, n = Math.floor(cmd.n ?? 1);
    if (!(n >= 1)) return { refused: 'badAmount' };
    if (!marketOf(data, town, cmd.service).sells.includes(g)) return { refused: 'notSold' };
    const left = stockLeft(data, town, cmd.service, g, now);
    if (left < n) return { refused: 'noStock', left };
    const cost = buyTotal(data, town, cmd.service, g, n, now);
    if ((p.credits || 0) < cost) return { refused: 'noCredits', need: cost, have: p.credits || 0 };
    const tool = !isGood(data, g) && itemOf(data, g)?.belt && !p.belt[itemOf(data, g).belt];
    if (!tool && room(data, p.bag, g) < n) return { refused: 'bagFull' };
    p.credits -= cost;
    giveItem(state, data, p, g, n);
    const day = dayOf(data, now);
    if (town.stockDay !== day) { town.stock = {}; town.stockDay = day; }
    ((town.stock[cmd.service] ||= {}))[g] = left - n;
    return { events: [{ type: 'bought', player: p.id, town: cmd.town, service: cmd.service, item: g, n, paid: cost }] };
  },

  townSell(state, data, p, cmd) {
    const r = atService(state, data, p, cmd); if (r.refused) return r;
    const { town } = r, g = cmd.item, n = Math.floor(cmd.n ?? 1);
    if (!(n >= 1)) return { refused: 'badAmount' };
    if (!marketOf(data, town, cmd.service).buys.includes(g)) return { refused: 'notBought' };
    if (count(p.bag, g) < n) return { refused: 'needGoods', item: g, need: n, have: count(p.bag, g) };
    const pay = sellTotal(data, town, g, n);
    remove(p.bag, g, n);
    p.credits = (p.credits || 0) + pay;
    return { events: [{ type: 'sold', player: p.id, town: cmd.town, service: cmd.service, item: g, n, got: pay }] };
  },

  /** Debug worlds: set a town's tier (and what was given toward the next). */
  grantTown(state, data, p, cmd) {
    if (!state.debug) return { refused: 'notAllowed' };
    const town = townOf(state, data, cmd.town) || (cmd.town === 'landing' ? (ensureTowns(state, data), state.towns.landing) : null);
    if (!town) return { refused: 'noTown' };
    const t = Math.floor(cmd.tier ?? town.tier);
    if (!(t >= 1 && t <= topTier(data, town.kind))) return { refused: 'badAmount' };
    town.tier = t; town.build = null; town.given = { ...(cmd.given || {}) }; town.stock = {};
    return { events: [{ type: 'tierDone', town: cmd.town, tier: t, from: null, name: tierDef(data, town.kind, t)?.name || '', granted: true }] };
  },
};

/** The player stands at an open service of a town → { town } or { refused }. */
export function atService(state, data, p, cmd) {
  const town = townOf(state, data, cmd.town); if (!town) return { refused: 'noTown' };
  const spot = placeOf(state, cmd.town).services?.[cmd.service];
  if (!serviceDef(data, cmd.service) || !spot) return { refused: 'noService' };
  if (!servicesOpen(data, town).includes(cmd.service)) return { refused: 'serviceClosed' };
  if (flatDist(p.at, spot) > tune(data, 'town.reach')) return { refused: 'tooFar' };
  return { town };
}

/** "Opens at the Landing's tier 2 (Camp)" — the words for a part set the Landing's tier hasn't opened yet. */
export const tierLockText = (data, t) => `Opens at the Landing’s tier ${t}${tierDef(data, 'landing', t)?.name ? ` (${tierDef(data, 'landing', t).name})` : ''}`;
/** Is a tier-t part set open in the world the page sees (its view: debug + the Landing's tier)? */
export const viewOpen = (view, t) => !!view?.debug || (view?.towns?.landing?.tier ?? 1) >= (t ?? 1);

/** The clinic where a player with no bed wakes (the Landing's, once it is open) → [x, y, z] | null. */
export function clinicSpot(state, data) {
  const L = state.towns?.landing, pl = placeOf(state, 'landing');
  if (!L || !pl) return null;
  const id = servicesOpen(data, L).find(s => serviceDef(data, s)?.wake);
  return id && pl.services?.[id] ? [...pl.services[id]] : null;
}
