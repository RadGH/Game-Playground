// Larkfield — the round-2 activities wired into the farm world (PLAN §2.7–2.11, §2.13). PURE. js/sim/world.js builds one
// with its own helpers and calls it for `use { thing }` messages, a few `ui` ops, the night steps it owns and the
// snapshot fields the screens read. Each system's rules live in its own module (forest.js, fishing.js, forage.js,
// cooking.js, animals.js, orders.js); this file only moves items, energy, XP and events between them and the save.
//
//   const A = createActivities(env)
//     env = { S, data, P(id), R(id), today(id), ev(kind, key, extra), abs(), G (ground | null), farm, kindNow(), rng(tag) }
//   A.useThing(id, thing, verb, item) → a result { ok, why?, events } | null (not one of these things)
//   A.night.trees(ctx) / woodpile(ctx) …   the overnight steps (§2.1 order) this file owns
//   A.morning(id)                          per player at 06:00 (a warm night's start, …)
//   A.view(id)                             snapshot extras: forest, woodpile, …
import { addXp, perksOf, hasPerk, perkValue, levelValue } from './skills.js';
import { spend } from './energy.js';
import { add, room, count, take, itemOf } from './items.js';
import { toolEnergy, tierOf } from './tools.js';
import { chop, clearStump, splitLog, pileView, takeBundle, stoveNight, forestNight, forestView, plantTree, treeState, newForest, newWoodpile } from './forest.js';
import { warmStart } from './energy.js';
import { addLog } from './log.js';
import { newSession, stepSession, sessionView, isJunk } from './fishing.js';
import { createRng, hashSeed } from './rng.js';
import { moonPhase } from './sky.js';
import { spawnDay, glintRange, visible, pick as pickForage, dugFind, lostOwner } from './forage.js';
import { friendOf, addPoints } from './people.js';
import { cookView, cook as cookDish, eat as eatDish, buffValue, tvRecipe } from './cooking.js';
import { areaSpots } from './forage.js';
import * as An from './animals.js';
import { postOrders, deliver as deliverOrder, orderRows } from './orders.js';
import { lightningStrike, fruitOn, pickFruit } from './forest.js';
import { tune } from './clock.js';
import { book } from './economy.js';
import { earn } from './farm-level.js';

export function createActivities(env) {
  const { S, data, P, today, ev } = env;
  S.forest = { ...newForest(), ...(S.forest || {}) };
  S.woodpile ||= newWoodpile();
  S.stove ||= { lit: false };

  const farmPerks = () => [...new Set(Object.values(S.players).flatMap(perksOf))];
  const no = why => ({ ok: false, why, events: [] });
  const gainXp = (id, skill, n) => { if (!n) return; const t = today(id); t.xp[skill] = (t.xp[skill] || 0) + n; const r = addXp(P(id), skill, n, data); if (r.perkReady.length) ev('perk_ready', `perk:${skill}`, { data: { player: id, skill, levels: r.perkReady } }); };
  /** all-or-nothing into the bag */
  const give = (id, items) => { const p = P(id); for (const it of items) if (room(p.bag, data, it.item, it.q ?? 0) < it.n) return false; for (const it of items) add(p.bag, data, it.item, it.q ?? 0, it.n); return true; };
  const toolE = (id, tool) => toolEnergy(data, tool, tierOf(P(id), tool) || 'basic') * (1 + levelValue(P(id), 'forestry', 'toolEnergy', data));
  const near = (id, at, r) => { const p = P(id).pos; return Math.hypot(at[0] - p[0], at[1] - p[2]) <= r; };

  // ------------------------------------------------------------------ forestry (§2.7)
  const keyPos = key => { const m = /^t(-?\d+)_(-?\d+)$/.exec(key); return m ? [+m[1] / 10, +m[2] / 10] : null; };
  /** the tree behind a key: the ground's (the bake's scatter + the farm dressing), a planted one, or a regrown one */
  function treeOf(key) {
    const at = keyPos(key); if (!at) return null;
    const planted = S.forest.planted.find(t => t.key === key);
    if (planted) return { key, species: planted.wood, stage: planted.stage === 'seed' ? null : planted.stage, at, farm: true, planted: true };
    const found = env.G?.trees(at[0], at[1], 0.5).find(t => t.key === key) || env.trees?.(key);
    if (found) return found;
    const g = S.forest.regrow[key];
    return g ? { key, species: g.wood, stage: g.stage, at } : null;
  }
  const syncFelled = () => env.G?.setFelled?.(Object.keys(S.forest.felled).filter(k => !S.forest.regrow[k]));

  function chopTree(id, key) {
    const p = P(id), t = treeOf(key);
    if (!t || !t.stage) return no('Nothing to chop');
    if (!near(id, t.at, 3.2)) return no('Too far away');
    const tier = tierOf(p, 'axe');
    if (!tier) return no('Needs an axe');
    if (treeState(S.forest, key) === 'stump') return clearTreeStump(id, key);
    const perks = perksOf(p);
    const r = chop(S.forest, t, { data, tier, day: env.abs(), rng: env.rng('chop:' + key), perks, energyPerSwing: toolE(id, 'axe'), from: [p.pos[0], p.pos[2]] });
    if (!r.ok) return no(r.why);
    if (r.felled && !give(id, r.items)) {                       // the logs need room: the last swing waits for it
      S.forest.felled[key] = undefined; delete S.forest.felled[key]; delete S.forest.stumps[key];
      S.forest.hits[key] = { n: 999, day: env.abs() };
      return no('Your bag is full');
    }
    spend(p, r.energy, data);
    const events = [];
    if (r.felled) {
      gainXp(id, 'forestry', r.xp);
      syncFelled();
      events.push(ev('harvested', `felled:${key}`, { data: { tree: key, items: r.items, fall: r.fall, player: id, wood: r.wood } }));
      addLog(S, { day: env.abs(), minute: S.clock.minute, kind: 'farm', key: 'felled', data: { wood: r.wood }, player: id });
      env.milestone?.('first_tree');
      env.count?.('trees', 1);
    }
    return { ok: true, events, felled: r.felled, left: r.left, items: r.items || [] };
  }
  function clearTreeStump(id, key) {
    const p = P(id), at = keyPos(key);
    if (!at || !near(id, at, 3.2)) return no('Too far away');
    const tier = tierOf(p, 'axe');
    if (!tier) return no('Needs an axe');
    const s = S.forest.stumps[key];
    if (!s) return no('No stump here');
    const items = data.trees?.[s.wood]?.log ? [{ item: data.trees[s.wood].log, q: 0, n: 1 }] : [];
    for (const it of items) if (room(p.bag, data, it.item, 0) < it.n) return no('Your bag is full');
    const r = clearStump(S.forest, key, { data, tier, day: env.abs(), energyPerSwing: toolE(id, 'axe') });
    if (!r.ok) return no(r.why);
    give(id, r.items);
    spend(p, r.energy, data);
    gainXp(id, 'forestry', r.xp);
    syncFelled();
    return { ok: true, events: [ev('harvested', `stump:${key}`, { data: { stump: key, items: r.items, player: id } })], items: r.items };
  }

  // ------------------------------------------------------------------ fruit trees (orchard): pick in season; struck = none this season
  const fruitCtx = () => ({ data, absDay: env.abs(), season: S.clock.season, day: S.clock.day, year: S.clock.year });
  const fruitAt = t => (t ? fruitOn(S.forest, t, fruitCtx()) : null);
  function pickTreeFruit(id, key) {
    const t = treeOf(key);
    if (!t || !fruitAt(t)) return no('Not a fruit tree');
    if (!near(id, t.at, 3.2)) return no('Too far away');
    const probe = structuredClone(S.forest);
    const r = pickFruit(probe, t, fruitCtx());
    if (!r.ok) return no(r.why);
    if (!give(id, r.items)) return no('Your bag is full');
    S.forest = probe;
    gainXp(id, 'farming', r.xp);
    return { ok: true, events: [ev('harvested', 'fruit:' + key, { data: { tree: key, item: r.items[0].item, q: r.items[0].q, n: r.items[0].n, player: id, fruit: true } })], items: r.items };
  }
  /** the farm's fruit trees (the dressing's and the bake's scatter on the farm), found once */
  let orchard = null;
  const orchardTrees = () => (orchard ||= (env.G?.trees(env.farm.x0 + env.farm.w / 2, env.farm.z0 + env.farm.h / 2, Math.hypot(env.farm.w, env.farm.h) / 2) || []).filter(t => t.farm && fruitAt(t)));
  /** fruit trees within r m of a point that hold fruit today: the renderer's fruit clumps */
  function fruitNear(at, r = 80) {
    if (!at) return [];
    const out = [];
    for (const t of orchardTrees()) {
      if (Math.hypot(t.at[0] - at[0], t.at[1] - at[1]) > r) continue;
      const f = fruitAt(t);
      if (f?.n) out.push({ key: t.key, at: t.at, item: f.item, n: f.n, q: f.q });
    }
    return out;
  }

  function split(id, logItem) {
    const p = P(id);
    const tier = tierOf(p, 'maul');
    if (!tier) return no('Needs a splitting maul');
    let log = logItem && count(p.bag, logItem) ? logItem : p.bag.find(s => s && itemOf(data, s.item)?.tags?.includes('log'))?.item;
    // none in the bag: the farm's log pile by the block (logs the grapple or a trailer dropped there)
    const fromPile = !log && (S.logPile || []).find(x => x.n > 0)?.item;
    if (fromPile) log = fromPile;
    if (!log) return no('No logs to split');
    const r = splitLog(S.woodpile, log, { data, tier, day: env.abs(), energyPerSwing: toolEnergy(data, 'maul', tier) * (1 + levelValue(p, 'forestry', 'toolEnergy', data)), perks: perksOf(p) });
    if (!r.ok) return no(r.why);
    if (fromPile) { const x = S.logPile.find(y => y.item === log); x.n--; if (!x.n) S.logPile.splice(S.logPile.indexOf(x), 1); } else take(p.bag, log, 1);
    spend(p, r.energy, data);
    gainXp(id, 'forestry', r.xp);
    env.count?.('split', 1);
    return { ok: true, events: [], pieces: r.pieces, swings: r.swings, woodpile: pileView(S.woodpile, env.abs(), data, farmPerks()) };
  }
  function bundle(id, seasoned = true) {
    const p = P(id);
    const probe = structuredClone(S.woodpile);
    const r = takeBundle(probe, data, env.abs(), { seasoned, perks: farmPerks() });
    if (!r.ok) return no(r.why);
    if (room(p.bag, data, r.item, 0) < 1) return no('Your bag is full');
    S.woodpile = probe;
    add(p.bag, data, r.item, 0, 1);
    return { ok: true, events: [], item: r.item, woodpile: pileView(S.woodpile, env.abs(), data, farmPerks()) };
  }

  // ------------------------------------------------------------------ fishing (§2.10)
  const fishRt = {};                                       // per player: { s: session, done: view, at: seconds, n: casts today }
  function startCast(id) {
    const p = P(id), r = env.R(id);
    const tier = tierOf(p, 'fishing_rod');
    if (!tier) return no('Needs a fishing rod');
    if (fishRt[id]?.s) return no('Already fishing');
    spend(p, toolEnergy(data, 'fishing_rod', tier), data);
    const bait = p.bait && count(p.bag, p.bait) ? p.bait : null;
    if (bait && !itemOf(data, bait)?.bait?.reused) take(p.bag, bait, 1);
    if (p.bait && !bait) p.bait = null;
    const f = (fishRt[id] ||= { n: 0 }); f.n++;
    f.rng = createRng(hashSeed(S.seed, env.abs(), id, f.n, 'cast'));
    f.s = newSession({ from: [p.pos[0], p.pos[2]], yaw: p.yaw, tier, perks: perksOf(p), level: p.skills?.fishing?.level ?? 1, bait, buff: p.buff?.id || null,
      season: S.clock.season, hour: S.clock.minute / 60, weather: env.kindNow(), moon: moonPhase(env.abs(), data, S.clock.season), ice: !!env.iceOn?.(), wind: 0, open: S.stateLayer?.open || [] });
    f.done = null;
    r.fishing = true;
    return { ok: true, events: [], fishing: sessionView(f.s) };
  }
  /** step a player's cast with the action button (world.step); moving away while aiming or waiting reels in */
  function stepFishing(id, act, moving, dt) {
    const f = fishRt[id]; if (!f?.s) return false;
    if (moving && (f.s.phase === 'aim' || f.s.phase === 'wait')) { endCast(id, { ...f.s, phase: 'done', result: 'reeled_in' }); return true; }
    f.s = stepSession(f.s, dt, !!act, f.rng, data);
    if (f.s.phase === 'done') endCast(id, f.s);
    return true;
  }
  function endCast(id, s) {
    const p = P(id), f = fishRt[id];
    f.s = null; env.R(id).fishing = false;
    f.done = { ...sessionView(s), t: env.time?.() ?? 0 };
    if (s.result !== 'caught') return;
    const item = s.fish, n = s.n || 1;
    if (room(p.bag, data, item, s.q) < n) { f.done.result = 'bag_full'; ev('refused', 'refused:bag', { text: 'Your bag is full: it swam off', toast: true, data: { player: id } }); return; }
    add(p.bag, data, item, s.q, n);
    gainXp(id, 'fishing', s.xp);
    if (!isJunk(data, item)) {
      const col = ((p.collection ||= {}).fish ||= {});
      const rec = (col[item] ||= { n: 0, best: null, first: env.abs() });
      rec.n += n;
      if (s.size && (!rec.best || s.size.cm > rec.best.cm)) rec.best = s.size;
      env.milestone?.('first_fish');
      env.count?.('fish', n);
      env.count?.('fish_kinds', Object.keys(col).length, { set: true });
      addLog(S, { day: env.abs(), minute: S.clock.minute, kind: 'farm', key: 'caught', data: { fish: item, q: s.q, size: s.size }, player: id });
    }
    ev('harvested', 'fish:' + item, { data: { item, q: s.q, n, size: s.size, player: id, fish: true } });
  }
  const fishingView = id => { const f = fishRt[id]; if (f?.s) return sessionView(f.s); if (f?.done && (env.time?.() ?? 0) - f.done.t < 3) return f.done; return null; };

  // ------------------------------------------------------------------ foraging (§2.11)
  S.requests ||= [];
  /** today's finds (spawned the first time anyone looks each day) */
  function forageToday() {
    if (S.forage?.day !== env.abs()) S.forage = spawnDay(data, { farmSeed: S.seed, absDay: env.abs(), season: S.clock.season, weather: env.kindNow(), perks: farmPerks() });
    return S.forage;
  }
  const glint = id => { const p = P(id); return glintRange(data, { weather: env.kindNow(), level: p.skills?.foraging?.level ?? 1, perks: perksOf(p) }); };
  function forage(id, spotId) {
    const p = P(id), st = forageToday();
    const s = st.spots.find(x => x.id === spotId);
    if (!s || st.picked.includes(spotId)) return no('Nothing here');
    if (Math.hypot(s.at[0] - p.pos[0], s.at[1] - p.pos[2]) > 2.5) return no('Too far away');
    const probe = structuredClone(st);
    const r = pickForage(probe, spotId, { data, rng: env.rng('forage:' + spotId), level: p.skills?.foraging?.level ?? 1, perks: perksOf(p), season: S.clock.season, from: [p.pos[0], p.pos[2]], lostHad: S.requests.filter(q => q.kind === 'lost').map(q => q.item) });
    if (!r.ok) return no(r.why);
    if (!give(id, r.items)) return no('Your bag is full');
    S.forage = probe;
    gainXp(id, 'foraging', r.xp);
    const col = ((p.collection ||= {}).forage ||= {});
    const rec = (col[s.item] ||= { n: 0, first: env.abs() }); rec.n += r.items[0].n;
    env.milestone?.('first_forage');
    env.count?.('forage', r.items[0].n);
    env.count?.('forage_kinds', Object.keys(col).length, { set: true });
    const events = [ev('harvested', 'forage:' + s.item, { data: { item: s.item, q: r.items[0].q, n: r.items[0].n, spot: spotId, player: id } })];
    if (r.lost) {
      S.requests.push({ id: 'lost_' + r.lost.item, from: r.lost.owner, kind: 'lost', item: r.lost.item, n: 1, reward: { coins: 0, friendship: 40, item: null }, daysLeft: null, fresh: true, player: id, day: env.abs() });
      events.push(ev('first', 'lost:' + r.lost.item, { text: `This looks like it belongs to someone in town.`, toast: true, data: { item: r.lost.item, owner: r.lost.owner, player: id } }));
    }
    return { ok: true, events, items: r.items };
  }
  /** a dug find under the hoe (1 % a tilled tile, seeded per tile per day) */
  function afterTill(id, tile) {
    const it = dugFind(env.rng(`dig:${tile[0]},${tile[1]}`), data);
    if (!it || !give(id, [{ item: it, q: 0, n: 1 }])) return null;
    const col = ((P(id).collection ||= {}).finds ||= {}); col[it] = (col[it] || 0) + 1;
    return ev('harvested', 'find:' + it, { text: 'The hoe turned something up.', toast: true, data: { item: it, find: true, player: id } });
  }
  /** a lost thing handed back to its owner: friendship, a thank-you, the request done */
  function returnLost(id, personId, item) {
    if (lostOwner(data, item) !== personId) return null;
    const p = P(id);
    if (!count(p.bag, item)) return no('Not in your bag');
    take(p.bag, item, 1);
    const q = S.requests.find(r => r.kind === 'lost' && r.item === item);
    const pts = q?.reward?.friendship ?? 40;
    addPoints(friendOf(p, personId), pts, data);
    const t = today(id); t.people[personId] = (t.people[personId] || 0) + pts;
    if (q) S.requests.splice(S.requests.indexOf(q), 1);
    env.count?.('returned', 1);
    return { ok: true, events: [{ type: 'ui', op: 'talk', id: personId, view: { person: personId, slot: 'lost_returned', item, lines: [], hearts: friendOf(p, personId).level, canGift: false } }, ev('gift', 'returned:' + item, { data: { person: personId, item, player: id, returned: true } })] };
  }

  // ------------------------------------------------------------------ cooking (§2.11)
  function openKitchen(id, kitchen) {
    env.R(id).kitchen = kitchen; env.R(id).ui = 'window';
    return { ok: true, events: [{ type: 'ui', op: 'cook', id: kitchen, view: { ...cookView(data, P(id), { kitchen }), stove: { lit: !!S.stove.lit } } }] };
  }
  /** a campfire by the water: one piece of kindling (kindling, driftwood, pine cones, a snow-split branch) lights it */
  function lightCampfire(id) {
    const p = P(id), r = env.R(id);
    if (r.campfire && r.campfire.until > S.clock.minute) return openKitchen(id, 'campfire');
    const fuel = p.bag.find(s => s && itemOf(data, s.item)?.tags?.includes('kindling'));
    if (!fuel) return no('Needs kindling to light');
    take(p.bag, fuel.item, 1);
    r.campfire = { until: S.clock.minute + 120, at: [p.pos[0], p.pos[2]] };
    return openKitchen(id, 'campfire');
  }
  /** cook n of one dish (1–20): the view after the last one; stops at the first that can't be made */
  function cookN(id, recipe, n = 1) {
    let last = null;
    for (let k = 0; k < Math.max(1, Math.min(20, n | 0)); k++) { const r = cookOp(id, recipe); if (!r.ok) return last ? { ...last, why: r.why } : r; last = r; }
    return last;
  }
  function cookOp(id, recipe) {
    const p = P(id), r = env.R(id);
    const kitchen = r.kitchen || 'stove';
    const res = cookDish(p, recipe, { data, kitchen, rng: env.rng('cook:' + id + ':' + recipe + ':' + (p.cooked?.[recipe] || 0)), perks: perksOf(p), level: p.skills?.cooking?.level ?? 1 });
    if (!res.ok) return no(res.why);
    gainXp(id, 'cooking', res.xp);
    if (res.first) { env.milestone?.('first_dish'); env.count?.('dishes', Object.keys(p.cooked).length, { set: true }); }
    if (res.minutes && Object.keys(S.players).length === 1) S.clock = { ...S.clock, minute: Math.min(S.clock.minute + res.minutes, 1559) };
    return { ok: true, events: [{ type: 'ui', op: 'cook', id: kitchen, view: { ...cookView(data, p, { kitchen }), stove: { lit: !!S.stove.lit }, result: res } }, ev('harvested', 'dish:' + recipe, { data: { item: recipe, q: res.dish.q, n: res.dish.n, player: id, dish: true } })] };
  }
  /** eat from the bag: energy + the dish's buff (Keen nose: one more forage spot an area today) */
  function eatOp(id, item, q) {
    const p = P(id);
    const slot = p.bag.find(s => s && s.item === item && (q == null || s.q === q));
    if (!slot) return no('Not in your bag');
    const before = p.buff?.id;
    const v = eatDish(p, item, slot.q, data, { minute: S.clock.minute, perks: perksOf(p) });
    if (!v) return no("That isn't food");
    take(p.bag, item, 1, slot.q);
    p.max = env.maxEnergy(p);
    p.energy = Math.min(p.max, p.energy + v.energy); p.tired = p.energy <= 0;
    if (v.buff === 'keen_nose' && before !== 'keen_nose') extraForage(id);
    return { ok: true, events: [], energy: v.energy, buff: v.buff };
  }
  function extraForage(id) {
    const st = forageToday(), rng = env.rng('forage-extra:' + id);
    for (const area of ['meadow', 'wood', 'river', 'isle', 'upper']) {
      const used = new Set(st.spots.map(s => s.id));
      const free = areaSpots(data, S.seed, area).filter(s => !used.has(s.id));
      const same = st.spots.filter(s => s.area === area);
      if (!free.length || !same.length) continue;
      const s = free[Math.floor(rng.next() * free.length)];
      st.spots.push({ id: s.id, area, at: s.at, item: same[Math.floor(rng.next() * same.length)].item });
    }
  }
  /** the Wednesday cooking show teaches its dish to whoever watches */
  function watchCooking(id) {
    const week = Math.floor(env.abs() / 7) + 1, rid = tvRecipe(data, week), p = P(id);
    if (!rid || p.recipes.includes(rid)) return null;
    p.recipes.push(rid);
    return ev('first', 'recipe:' + rid, { text: 'A new recipe for the kitchen.', toast: true, data: { recipe: rid, player: id } });
  }

  // ------------------------------------------------------------------ what perks and buffs do to the farm work (one place each)
  const sellMul = (id, item) => {
    const p = P(id); if (!p) return 1;
    const it = itemOf(data, item); if (!it) return 1;
    const k = it.kind === 'crop' ? 'cropSell' : it.kind === 'fish' ? 'fishSell' : it.kind === 'dish' ? 'dishSell' : it.kind === 'product' && it.tags?.includes('animal') ? 'productSell' : it.kind === 'wood' ? 'woodSell' : null;
    return k ? 1 + perkValue(p, k, data) : 1;
  };
  const toolMul = (id, tool) => {
    const p = P(id); if (!p) return 1;
    let m = 1 + buffValue(p, 'toolEnergy', data);
    if (tool === 'hoe' || tool === 'watering_can') m += perkValue(p, 'hoeWaterEnergy', data);
    if (tool === 'axe' || tool === 'maul') m += perkValue(p, 'axeEnergy', data);
    return Math.max(0.2, m);
  };
  const qualityBonus = id => { const p = P(id); return p ? perkValue(p, 'qualityScore', data) + buffValue(p, 'quality', data) : 0; };
  const walkBonus = id => { const p = P(id); if (!p) return 1; return 1 + buffValue(p, 'walk', data) + (env.kindNow() === 'snow' ? buffValue(p, 'walkSnow', data) : 0); };

  // ------------------------------------------------------------------ animals (§2.8)
  S.buildings ||= []; S.animals ||= []; S.ranch ||= An.newRanch();
  /** where a building's animals are, in world metres: its build plot (map.json farm.plots, farm-local) — the whole farm
   *  for one without a plot (a bee hive) or with no map — grown by animals.yardReach while the doors are open */
  function animalRect(b) {
    const F = env.farm, cx = F.x0 + F.w / 2, cz = F.z0 + F.h / 2;
    const plot = data.world?.map?.farm?.plots?.[data.buildings[b?.kind]?.plot];
    const r = plot ? [cx + plot[0], cz + plot[1], cx + plot[2], cz + plot[3]] : [F.x0, F.z0, F.x0 + F.w, F.z0 + F.h];
    const g = b?.out ? tune(data, 'animals.yardReach', 20) : 0;
    return [r[0] - g, r[1] - g, r[2] + g, r[3] + g];
  }
  /** the sim's own reach check (the client is not trusted): the farmer within animals.reach of the animal's place */
  function nearAnimal(id, an) {
    const p = P(id).pos, r = animalRect(S.buildings.find(b => b.id === an.home));
    const dx = Math.max(r[0] - p[0], 0, p[0] - r[2]), dz = Math.max(r[1] - p[2], 0, p[2] - r[3]);
    return Math.hypot(dx, dz) <= tune(data, 'animals.reach', 3);
  }
  function animalCare(id, aid, verb) {
    const p = P(id), an = S.animals.find(x => x.id === aid);
    if (!an) return no('No animal here');
    if (!nearAnimal(id, an)) return no('Too far away');
    if (verb === 'auto') verb = an.ready?.length ? 'collect' : !an.today.pet ? 'pet' : data.animals[an.kind]?.brush && !an.today.brush ? 'brush' : 'pet';
    const r = An.care(S, data, aid, verb, { player: p, perks: perksOf(p), petExtra: Math.round(levelValue(p, 'ranching', 'contentPet', data)) + buffValue(p, 'petBonus', data) });
    if (!r.ok) return no(r.why);
    if (r.items?.length && !give(id, r.items)) { an.ready = r.items; an.today.collected = false; return no('Your bag is full'); }
    gainXp(id, 'ranching', r.xp);
    const events = [];
    if (r.items?.length) { env.milestone?.('first_product'); events.push(ev('harvested', 'product:' + r.items[0].item, { data: { item: r.items[0].item, q: r.items[0].q, n: r.items[0].n, animal: aid, player: id } })); }
    return { ok: true, events, items: r.items || [], mood: An.mood(an.content) };
  }
  function buildingUse(id, bid, verb, item) {
    const p = P(id), b = S.buildings.find(x => x.id === bid);
    if (!b) return no('No building here');
    if (verb === 'feed' || (verb === 'auto' && (b.hopper || 0) < An.animalsIn(S, bid).length)) {
      const r = An.feedBuilding(S, data, bid, { takeFromBag: n => { let got = 0; for (const it of ['hay', 'chicken_feed']) { if (it === 'chicken_feed' && !b.kind.includes('coop')) continue; got += take(p.bag, it, n - got).reduce((s, x) => s + x.n, 0); if (got >= n) break; } return got; } });
      return r.ok ? { ok: true, events: [], fed: r.n } : no(r.why);
    }
    if (verb === 'refill' || verb === 'auto') { const r = An.waterBuilding(S, bid, env.abs()); if (r.ok || verb === 'refill') return r.ok ? { ok: true, events: [] } : no(r.why); }
    if (verb === 'open' || verb === 'auto') { const r = An.letOut(S, bid, !b.out); return { ok: true, events: [], out: r.out }; }
    return no('Nothing to do');
  }
  /** hay into the silo from the bag */
  function loadSilo(id) {
    const p = P(id), have = count(p.bag, 'hay');
    if (!have) return no('No hay in your bag');
    const k = An.addHay(S, data, have);
    if (!k) return no(An.siloCap(S, data) ? 'The silo is full' : 'Build a silo first');
    take(p.bag, 'hay', k);
    return { ok: true, events: [], hay: S.ranch.hay };
  }
  /** the scythe on plain grass: hay into the silo (Basic 50 %, Sturdy 75 %, Master every tile), the grass back in 3 days */
  function scytheGrass(id, tiles, k0) {
    if (!An.siloCap(S, data)) return null;
    const p = P(id), tier = tierOf(p, 'scythe') || 'basic', chance = data.tools?.scythe?.tiers?.find(t => t.id === tier)?.hay ?? 0.5;
    S.mown ||= {};
    let got = 0;
    for (const k of tiles) {
      if (S.mown[k] != null && env.abs() - S.mown[k] < (S.clock.season === 'winter' ? 999 : 3)) continue;
      S.mown[k] = env.abs();
      if (env.rng('hay:' + k).chance(chance)) got += An.addHay(S, data, 1);
    }
    return got;
  }
  function sellAnimal(id, aid) {
    const an = S.animals.find(x => x.id === aid);
    if (!an) return no('No animal here');
    if (data.animals[an.kind]?.feeds === false) return no("Bees aren't sold");
    const coins = An.sellValue(data, an);
    S.animals.splice(S.animals.indexOf(an), 1);
    S.purse += coins;
    book(S, { day: env.abs(), player: id, coins, op: 'animal' });
    addLog(S, { day: env.abs(), minute: S.clock.minute, kind: 'animals', key: 'sold_animal', data: { kind: an.kind, name: an.name, coins }, player: id });
    return { ok: true, events: [ev('sold', 'animal:' + aid, { data: { coins, player: id, animal: aid } })], coins };
  }
  function renameAnimal(id, aid, name) { const an = S.animals.find(x => x.id === aid); if (!an) return no('No animal here'); an.name = String(name || '').slice(0, 24) || null; return { ok: true, events: [] }; }
  /** "Move to…" on the Animals screen: another building of the farm that takes its kind and has a free space */
  function moveAnimal(id, aid, bid) {
    const an = S.animals.find(x => x.id === aid);
    if (!an) return no('No animal here');
    if (data.animals[an.kind]?.feeds === false) return no('Bees stay with their hive');
    const b = S.buildings.find(x => x.id === bid);
    if (!b) return no('No building here');
    if (an.home === bid) return no('Already lives there');
    if (!An.homeKinds(data, an.kind).includes(b.kind)) return no(`The ${(data.buildings[b.kind]?.name || b.kind).toLowerCase()} can't keep ${(data.animals[an.kind]?.name || an.kind).toLowerCase()}s`);
    if (An.animalsIn(S, bid).length >= (data.buildings[b.kind]?.spaces || 0)) return no('No room: the building is full');
    const from = an.home; an.home = bid;
    addLog(S, { day: env.abs(), minute: S.clock.minute, kind: 'animals', key: 'moved', data: { kind: an.kind, name: an.name, from, to: bid }, player: id });
    return { ok: true, events: [], animal: aid, home: bid };
  }
  function raiseYoung(id, bid, on) { const b = S.buildings.find(x => x.id === bid); if (!b) return no('No building here'); b.raise = !!on; return { ok: true, events: [] }; }
  // content 0..100 · q = the product tier it gives now (animals.js tier) · value = Ruben's price today (null: bees aren't sold) · born = absolute day
  const animalsView = () => S.animals.map(an => ({ id: an.id, kind: an.kind, name: an.name, adult: an.adult, born: an.born, home: an.home, mood: An.mood(an.content), content: an.content, q: An.tier(an.content), value: data.animals[an.kind]?.feeds === false ? null : An.sellValue(data, an), ready: an.ready.map(x => x.item), today: { ...an.today }, out: !!S.buildings.find(b => b.id === an.home)?.out }));
  const buildingsView = () => S.buildings.map(b => ({ id: b.id, kind: b.kind, plot: b.plot, built: b.built, out: !!b.out, raise: !!b.raise, hopper: b.hopper || 0, water: b.water === env.abs(), animals: An.animalsIn(S, b.id).length, spaces: data.buildings[b.kind]?.spaces || 0 }));

  function useThing(id, thing, verb, item) {
    const [kind, key] = String(thing).split(':');
    if (kind === 'animal') return animalCare(id, key, verb);
    if (kind === 'building') return buildingUse(id, key, verb, item);
    if (thing === 'silo') return loadSilo(id);
    if (kind === 'forage') return forage(id, key);
    if (kind === 'water' || verb === 'cast') return startCast(id);
    if (kind === 'tree') {
      if (verb === 'harvest' || verb === 'collect' || (verb === 'auto' && fruitAt(treeOf(key))?.n)) return pickTreeFruit(id, key);
      return verb === 'clear' ? clearTreeStump(id, key) : chopTree(id, key);
    }
    if (kind === 'stump') return clearTreeStump(id, key);
    if (thing === 'woodpile' || thing === 'chopping_block') {
      if (verb === 'split' || verb === 'auto') return split(id, item);
      if (verb === 'load' || verb === 'collect') return bundle(id, item !== 'green');
      return { ok: true, events: [], woodpile: pileView(S.woodpile, env.abs(), data, farmPerks()) };
    }
    if (thing === 'stove' && verb === 'open') {
      // light it for the night (it burns at step 8); "Light the stove" again puts it out
      S.stove.lit = !S.stove.lit;
      return { ok: true, events: [], stove: { lit: S.stove.lit, woodpile: pileView(S.woodpile, env.abs(), data, farmPerks()) } };
    }
    if (thing === 'stove' || thing === 'kitchen') return openKitchen(id, (S.house?.level ?? 0) >= 1 ? 'kitchen' : 'stove');
    if (thing === 'campfire') return lightCampfire(id);
    return null;
  }

  /** a tree seed planted on a farm tile (grass) — world.useTile hands tree seeds here */
  function plantSeed(id, itemId, at) {
    const p = P(id);
    if (!count(p.bag, itemId)) return no('None left in your bag');
    const r = plantTree(S.forest, itemId, at, { data, day: env.abs() });
    if (!r.ok) return no(r.why);
    take(p.bag, itemId, 1);
    return { ok: true, events: [] };
  }

  // ------------------------------------------------------------------ the night
  function animalsNight() {
    const flowers = {};
    const f = env.farm;
    for (let k = 0; k < f.crop.length; k++) if (f.crop[k]) { const c = f.cropIds[f.crop[k] - 1]; flowers[c] = (flowers[c] || 0) + 1; }
    const r = An.animalNight(S, data, { day: env.abs(), weather: env.kindNow(), season: S.clock.season, rng: env.rng('animals'), perks: farmPerks(), warm: new Set(S.stove?.warm ? S.buildings.filter(b => data.buildings[b.kind]?.stove).map(b => b.id) : []), flowers });
    for (const b of r.built) {
      if (data.buildings[b.kind]?.comes?.includes('ranch_kit')) for (const p of Object.values(S.players)) p.tools.ranch_kit ||= 'basic';
      addLog(S, { day: env.abs(), minute: 1500, kind: 'animals', key: 'built', data: { kind: b.kind }, player: b.player });
    }
    for (const x of r.arrived) { env.milestone?.('first_animal'); addLog(S, { day: env.abs(), minute: 1500, kind: 'animals', key: 'arrived', data: { kind: x.kind }, player: x.player }); }
    for (const x of r.born) addLog(S, { day: env.abs(), minute: 1500, kind: 'animals', key: 'born', data: { kind: x.kind } });
    env.count?.('animals', S.animals.filter(x => data.animals[x.kind]?.feeds !== false).length, { set: true });
    return r;
  }
  // ------------------------------------------------------------------ the orders board (§2.12)
  S.orders ||= [];
  function ordersNight() {
    if (!S.intros?.seen?.includes('orders_board')) return [];
    return postOrders(S, data, { absDay: env.abs(), season: env.nextSeason?.() || S.clock.season, rng: env.rng('orders'), perks: farmPerks(), farmLevel: S.farmLevel.level, hasAnimals: S.animals.some(x => data.animals[x.kind]?.product) });
  }
  function deliverOp(id, orderId) {
    const p = P(id);
    const at = data.world?.places?.post_office?.at;
    if (at && Math.hypot(at[0] - p.pos[0], at[2] - p.pos[2]) > 12) return no('Bring it to the board at the post office');
    const r = deliverOrder(S, data, orderId, p, { prices: S.prices });
    if (!r.ok) return no(r.why);
    earn(S, r.coins, data);
    book(S, { day: env.abs(), player: id, coins: r.coins, op: 'order' });
    const rec = friendOf(p, r.person); addPoints(rec, r.friendship, data);
    const t = today(id); t.people[r.person] = (t.people[r.person] || 0) + r.friendship; t.market = (t.market || 0) + r.coins;
    gainXp(id, 'trade', Math.floor(r.coins / 100) * 2);
    env.count?.('orders', 1); env.count?.('shipped', r.items.reduce((s, x) => s + x.n, 0));
    addLog(S, { day: env.abs(), minute: S.clock.minute, kind: 'money', key: 'order', data: { person: r.person, coins: r.coins, items: r.items }, player: id });
    return { ok: true, events: [{ type: 'ui', op: 'result', id: orderId, result: { ok: true, coins: r.coins, items: r.items.map(x => ({ ...x, n: -x.n })), label: `Order filled for ${r.coins}` } }, ev('sold', 'order:' + orderId, { data: { coins: r.coins, person: r.person, player: id } })], coins: r.coins };
  }
  const requestsFor = id => orderRows(S, data, P(id).bag, env.abs(), S.prices);

  // ------------------------------------------------------------------ lightning (B14): storm strikes on the farm
  /** a strike at [x, z] on the farm: fruit trees lose this season's fruit unless a rod is near; Settings can turn it off */
  function strike(at) {
    const f = env.farm;
    const rods = (f.placed?.rods || []).map(r => [f.x0 + r.i + 0.5, f.z0 + r.j + 0.5]);
    const trees = env.G ? env.G.trees(at[0], at[1], 14) : (env.trees?.near?.(at) || []);
    const r = lightningStrike(S.forest, { at, trees, rods, on: S.options?.lightning !== false, season: S.clock.season, year: S.clock.year, data });
    addLog(S, { day: env.abs(), minute: S.clock.minute, kind: 'farm', key: 'strike', data: { kind: r.kind, key: r.key || null } });
    return ev('strike', `strike:${env.abs()}:${Math.round(S.clock.minute)}`, { toast: r.kind === 'fruit_tree', ...(r.kind === 'fruit_tree' ? { text: 'Lightning hit a fruit tree: no fruit from it this season.' } : r.kind === 'rod' ? { text: 'The lightning rod took a strike.' } : {}), data: { at: r.at, kind: r.kind, tree: r.key || r.saved || null } });
  }

  const night = {
    orders: ordersNight,
    animals: animalsNight,
    trees() { const r = forestNight(S.forest, { data, day: env.abs(), perks: farmPerks() }); syncFelled(); return r; },
    woodpile() {
      const kindling = S.stove.lit && Object.values(S.players).some(p => count(p.bag, 'kindling_bundle') > 0 && S.stove.kindling);
      const r = stoveNight(S.woodpile, env.abs(), data, { perks: farmPerks(), lit: !!S.stove.lit, kindling });
      S.stove.warm = !!r.warm; S.stove.used = r.used; S.stove.lit = false;
      return r;
    },
  };
  /** 06:00 after a warm night: Warm start (+energy.warmStartBonus max energy today, Warm house +more), the extra filled */
  function morning(id) {
    const p = P(id);
    if (!S.stove.warm) return;
    const before = p.max;
    warmStart(p, data, perkValue(p, 'warmStart', data));
    p.energy = Math.min(p.max, p.energy + (p.max - before));
  }

  function view(id) {
    const p = P(id);
    const at = p ? [p.pos[0], p.pos[2]] : null;
    return { animals: animalsView(), buildings: buildingsView(), ranch: { hay: S.ranch.hay, cap: An.siloCap(S, data) }, fishing: p ? fishingView(id) : null, forage: p ? visible(forageToday(), at, glint(id)).map(s => ({ id: s.id, at: s.at, item: s.item, area: s.area })) : [], forest: { ...forestView(S.forest, at, 80), fruit: fruitNear(at) }, woodpile: pileView(S.woodpile, env.abs(), data, farmPerks()), stove: { lit: !!S.stove.lit, warm: !!S.stove.warm } };
  }

  syncFelled();
  // ------------------------------------------------------------------ orders from the shops (tool upgrades; animals and buildings in B13)
  S.toolOrders ||= [];
  function ordered(id, item, e, n = 1) {
    if (e.tool) { const o = { player: id, tool: e.tool, tier: e.tier, day: env.abs(), item }; S.toolOrders.push(o); return [o]; }
    if (e.building) return [An.orderBuilding(S, data, e.building, { player: id, day: env.abs() })];
    if (e.animal) { const out = []; for (let k = 0; k < n; k++) { const o = An.orderAnimal(S, data, e.animal, { player: id, day: env.abs() }); if (o) out.push(o); } return out; }
    return [];
  }
  function unorder(list) { for (const o of list) { const i = S.toolOrders.indexOf(o); if (i >= 0) S.toolOrders.splice(i, 1); An.unorder(S, o); } }
  /** the night: upgraded tools are handed over (the loaner goes back) */
  function deliverTools() {
    const done = [];
    for (const o of S.toolOrders) { const p = P(o.player); if (!p) continue; p.tools[o.tool] = o.tier; if (o.tool === 'watering_can') { p.can.holds = env.canHolds(o.tier); p.can.water = p.can.holds; } done.push(o); }
    S.toolOrders = [];
    return done;
  }
  const lockedWhy = (id, row, it) => {
    if (it.effect?.building) return An.lockedBuilding(S, data, it.effect.building, S.buildOrders || []);
    if (it.effect?.animal) return An.lockedAnimal(S, data, it.effect.animal, { pending: S.animalOrders || [], absDay: env.abs() });
    return null;
  };

  return { moveAnimal, cookN, pickTreeFruit, deliverOp, requestsFor, strike, scytheGrass, sellAnimal, renameAnimal, raiseYoung, cookOp, eatOp, watchCooking, sellMul, toolMul, qualityBonus, walkBonus, afterTill, returnLost, forageToday, ordered, unorder, deliverTools, lockedWhy, useThing, plantSeed, night, morning, view, farmPerks, treeOf, stepFishing, isFishing: id => !!fishRt[id]?.s };
}
