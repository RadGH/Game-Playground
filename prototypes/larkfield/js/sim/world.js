// Larkfield — the farm world (PLAN §6.2, the sim contract). PURE: no DOM, no three.js, no Date.now / Math.random
// (seeded random from ./rng.js; `now` is passed in). The same module runs in the solo Worker (js/worker/sim-worker.js,
// rounds 1–3) and on the co-op server (round 4).
//
//   const world = createFarmWorld({ seed, save, data, now, town })
//     seed   32-bit farm seed (a new farm); ignored when `save` is given (save.seed wins)
//     save   a save object from export() (PLAN §2.23), or null for a new farm
//     data   every JSON in data/ by file name without .json: { tuning, crops, items, shops, people, … } + data.world
//            ({ brief, places, nav, … } from data/world/); tuning as the raw file, read through tune(data, key)
//     now    ms (the caller's clock; only used to stamp savedAt / playedAt — never for game time)
//     town   optional { resolve(place, spot), route(from, to) } for townsfolk (A's js/world places + nav); default:
//            createTownResolver over data.world.places / data.world.nav
//
//   world.step(dt, inputs)       advance dt real seconds; inputs: [{ player, seq, mx, mz, act, held }] (the 30 Hz `in`)
//   world.apply(player, msg)     a validated `use` / `ui` / `drive` message → { ok, why?, events: [DOWN messages] }
//   world.snapshot(forPlayer, { full }) → the `d` of an `s` message (that player + what's within 60 m)
//   world.tiles()                changed farm tiles since the last call → a `tiles` message (or null)
//   world.farmTiles()            every tile that isn't plain grass, in `tiles` messages ≤ ~200 KB each (a fresh join)
//   world.endDay()               the §2.1 overnight order → { summaries: { [player]: day.summary }, events: [] }
//   world.dayOver()              true when every player present is in bed, or it is 02:00
//   world.export()               the save object (§2.23), JSON-safe; createFarmWorld({ save: world.export() }) resumes it
//   world.events()               the `ev` messages since the last call (then cleared)
//   world.join(player, { name, look }) / world.leave(player) / world.welcome(player)
//   world.moveTo(player, [x, y, z])   set a player's position (load / bots / tests; never from the network)
import { createRng, hashSeed, daySeed, forkRng, SEASONS } from './rng.js';
import { tune, weekdayOf, advance, nextDay, isPaused, absDay as absDayOf, dayOfYear, bedRule, passOutWake, dayStartMinute, passOutMinute } from './clock.js';
import { nightness, timeName } from './sky.js';
import { spend, gain, sleepRefill, nap as napEnergy, passOutEnergy, actionTimeMul, walkMul, maxEnergy } from './energy.js';
import { STEPS, runOvernight } from './overnight.js';
import { createFarm, contextAt, toolTiles, useArea, rowNext, VERBS, tilesPatch, farmRect, tileAt, tileCentre, inFarm, idx, GROUND, layoutOf } from './farm.js';
import { growNight, soilNight, morningWater, seasonStart, isRipe, cropIdAt } from './crops.js';
import { newBag, add, take, count, room, itemOf, free } from './items.js';
import { startTools, area as toolArea, canHolds, tierOf } from './tools.js';
import { yearWeather, weatherView, farmOutlook, forecastLines, sorryLine, waters, forecastBonus, dayRecord, dayKind } from './weather-day.js';
import { newPrices, stepPrices, shipBin, saleValue, unitPrice } from './economy.js';
import * as shop from './shop.js';
import { friendOf, levelOf, addPoints, firstTalkPoints, decay } from './people.js';
import { gift as giveGift, giftCheck } from './gifts.js';
import { newNeeds, stepNeeds, moodOf } from './mood.js';
import { pickLine, remember, talkSlot } from './talk.js';
import { pathAt, createTownResolver } from './schedule.js';
import { addXp, skillLevel } from './skills.js';
import { earn, milestone, settle, levelFor } from './farm-level.js';
import { addLog } from './log.js';
import { post, take as takeMail, overnightMail, unread } from './mail.js';
import { pickToday } from './intro.js';
import { encodeFarm, decodeFarm, migrate, SAVE_VERSION } from './save.js';

export { tune, weekdayOf, SAVE_VERSION };
export const DAY_START = 360;    // 06:00 in minutes
export const DAY_END = 1560;     // 02:00 the next morning
const NEAR = 60;                 // metres: what a snapshot carries around a player
const REACH = 2.6;               // metres from the player to a tile's centre for a tool / hand action
const ACTION_SECONDS = 0.45;     // one swing (× energy.tiredActionTime when tired)

/** A brand-new farm's save (§2.23). */
export function newSave({ seed, data, now = 0, name = 'Lark Hollow', owner = 'p1' }) {
  const farm = createFarm({ seed, data });
  return {
    v: SAVE_VERSION, id: 'farm_' + hashSeed('farm', seed).toString(36), name, seed, owner, createdAt: now, savedAt: now, playedAt: now, playMs: 0,
    clock: { year: 1, season: 'spring', day: 1, minute: dayStartMinute(data) },
    weather: { forecastBonus: 0 },
    purse: tune(data, 'econ.startCoins', 500), ledger: [], farmLevel: { level: 1, points: 0, milestones: {}, coinCarry: 0 },
    farm: encodeFarm(farm), bin: [], woodpile: { capacity: 400, batches: [] }, forest: { felled: {}, stumps: {}, planted: [] },
    buildings: [], animals: [], pets: [], vehicles: [], crates: [],
    prices: newPrices(), orders: [], contracts: [],
    projects: {}, stateLayer: { open: [], looks: {} },
    mail: [], log: [], intros: { seen: [], queue: [], today: [] }, festivals: { results: {} },
    people: {}, talkMemory: {}, today: {},
    players: {}, options: { dayMinutes: null },
  };
}

export function createFarmWorld({ seed = 1, save = null, data = {}, now = 0, town = null } = {}) {
  const S = save ? migrate(structuredClone(save)) : newSave({ seed, data, now });
  const farm = decodeFarm(S.farm, S.seed);
  if (!farm.layout) farm.layout = layoutOf(data);
  const townWorld = town || createTownResolver({ places: data.world?.places || {}, nav: data.world?.nav || { nodes: {}, edges: [] } });
  const rt = { players: {}, dirty: new Set(), pending: [], t: 0, tick: 0, passOut: false, refusedAt: {} };
  const years = new Map();
  const yearOf = y => { const k = `${y}:${S.weather.forecastBonus}`; if (!years.has(k)) years.set(k, yearWeather({ seed: S.seed, year: y, bonus: S.weather.forecastBonus, data })); return years.get(k); };

  // ------------------------------------------------------------------ helpers
  const clock = () => S.clock;
  const abs = () => absDayOf(S.clock, data);
  const dIdx = () => dayOfYear(S.clock, data);
  const todayRec = () => dayRecord(yearOf(S.clock.year), dIdx());
  const kindNow = () => dayKind(yearOf(S.clock.year), dIdx(), S.clock.minute);
  const P = id => S.players[id];
  const R = id => (rt.players[id] ||= { ui: null, here: true, cool: 0, row: null, lastAct: false, asleep: false, ack: 0, facing: [0, 1], held: false });
  const today = id => (S.today[id] ||= { shipped: [], xp: {}, people: {}, notes: [], before: S.purse, harvested: 0 });
  const ev = (kind, key, extra = {}) => { const e = { type: 'ev', kind, key, ...extra }; rt.pending.push(e); return e; };
  const farmingLevel = id => P(id)?.skills?.farming?.level ?? 1;
  const verbCtx = (id, extra = {}) => ({ data, player: P(id), season: S.clock.season, minute: S.clock.minute, day: abs(), weatherKind: kindNow(), farmingLevel: farmingLevel(id), held: heldItem(id), ...extra });
  const heldItem = id => { const p = P(id); const s = p?.bag[p.hotbar]; return s?.item || null; };
  const spawnPos = () => { const L = farm.layout; const t = tileCentre(farm, L.tilled[0] + 1, L.tilled[1] + L.tilled[3] + 2); return [t[0], 0, t[2]]; };
  const facingOf = yaw => { const s = Math.sin(yaw), c = Math.cos(yaw); return Math.abs(s) > Math.abs(c) ? [Math.sign(s), 0] : [0, Math.sign(c) || 1]; };
  const markTiles = tiles => { for (const [i, j] of tiles) if (inFarm(farm, i, j)) rt.dirty.add(j * farm.w + i); };
  const shopCtx = id => ({ save: S, data, prices: S.prices, player: P(id), playerId: id, clock: S.clock, absDay: abs() });

  function join(id, { name = 'Farmer', look = null } = {}) {
    if (!S.players[id]) {
      const bag = newBag(data);
      add(bag, data, 'radish_seed', 0, 15);                                 // the welcome sack (§1)
      S.players[id] = {
        name, look, pos: spawnPos(), yaw: Math.PI, energy: tune(data, 'energy.max', 100), max: tune(data, 'energy.max', 100), tired: false, buff: null,
        bag, hotbar: 0, tools: startTools(), can: { water: canHolds(data, 'basic'), holds: canHolds(data, 'basic') }, skills: {}, perks: {}, recipes: [], friends: {}, place: 'lark_hollow',
      };
      if (!S.intros.seen.length) pickToday(S, data, { absDay: abs(), farmLevel: S.farmLevel.level });
    }
    const r = R(id); r.here = true;
    today(id);
    ev('player_join', 'join:' + id, { data: { player: id, name: S.players[id].name } });
    return S.players[id];
  }
  function leave(id) { R(id).here = false; ev('player_leave', 'leave:' + id, { data: { player: id } }); }
  function moveTo(id, pos) { const p = P(id); if (p) p.pos = [pos[0], 0, pos[2]]; }

  // ------------------------------------------------------------------ views
  function clockView() {
    const c = S.clock, here = Object.keys(S.players).filter(k => R(k).here);
    return { year: c.year, season: c.season, day: c.day, weekday: weekdayOf(c.day), minute: Math.floor(c.minute), paused: isPaused(here.map(R), { coop: here.length > 1, data }), speed: 1 };
  }
  const weatherNow = () => weatherView(yearOf, S.clock, data);

  function targetTile(id) {
    const p = P(id), r = R(id);
    if (r.row) return r.row.tile;
    const [i, j] = tileAt(farm, p.pos[0], p.pos[2]), f = facingOf(p.yaw);
    return [i + f[0], j + f[1]];
  }
  function actView(id) {
    const tile = targetTile(id);
    if (!inFarm(farm, ...tile)) return { verb: 'none', label: '', ok: false, why: 'Nothing here' };
    const c = contextAt(farm, ...tile, verbCtx(id));
    const tool = c.tool, tier = tool ? tierOf(P(id), tool) || 'basic' : 'basic';
    return { verb: c.verb, label: c.label, ok: c.ok, ...(c.why && !c.ok ? { why: c.why } : {}), tile, area: tool ? toolArea(data, tool, tier) : [1, 1] };
  }

  function peopleNear(pos) {
    const out = [];
    for (const [pid, person] of Object.entries(data.people || {})) {
      if (pid.startsWith('_') || person.arrives) continue;
      const st = S.people[pid] || {};
      const at = pathAt(person, abs(), S.clock.minute, { data, world: townWorld, weather: kindNow(), mood: st.mood || 'fine' });
      if (!at.pos || Math.hypot(at.pos[0] - pos[0], at.pos[2] - pos[2]) > NEAR) continue;
      out.push({ id: pid, pos: at.pos.map(v => Math.round(v * 100) / 100), yaw: Math.round(at.yaw * 100) / 100, activity: at.activity, mood: st.mood || 'fine', talkable: at.activity !== 'sleep', talked: false, thought: null });
    }
    return out;
  }

  function snapshot(forPlayer, { full = true } = {}) {
    const p = P(forPlayer);
    const me = p ? {
      id: forPlayer, name: p.name, pos: p.pos.map(v => Math.round(v * 1000) / 1000), yaw: Math.round(p.yaw * 1000) / 1000, energy: p.energy, max: p.max, tired: p.energy <= 0, buff: p.buff,
      held: p.bag[p.hotbar] ? { slot: p.hotbar, item: p.bag[p.hotbar].item, n: p.bag[p.hotbar].n } : null, bag: p.bag.map(s => (s ? { ...s } : null)), hotbar: p.hotbar,
      tools: { ...p.tools }, can: { ...p.can }, act: actView(forPlayer), purse: S.purse, place: p.place, skills: structuredClone(p.skills), mail: unread(S, forPlayer),
    } : null;
    const people = p ? peopleNear(p.pos) : [];
    for (const x of people) x.talked = (p.friends?.[x.id]?.talkedDay ?? -1) === abs();
    const players = Object.entries(S.players).filter(([k, o]) => k !== forPlayer && rt.players[k]?.here && p && Math.hypot(o.pos[0] - p.pos[0], o.pos[2] - p.pos[2]) <= NEAR)
      .map(([k, o]) => ({ id: k, name: o.name, pos: o.pos.slice(), yaw: o.yaw, look: o.look, act: R(k).held ? 'work' : null }));
    return { clock: clockView(), weather: weatherNow(), me, players, people, animals: [], pets: [], vehicles: [], crates: [], ...(full ? {} : { gone: [] }) };
  }

  function welcome(id) {
    const lv = levelFor(S.farmLevel.points, abs(), data);
    return {
      type: 'welcome', you: id, code: null, v: 1,
      farm: { id: S.id, name: S.name, owner: S.owner, purse: S.purse, farmLevel: { level: S.farmLevel.level, points: S.farmLevel.points, next: lv.next ?? S.farmLevel.points }, playMs: S.playMs },
      clock: clockView(), weather: weatherNow(), stateLayer: structuredClone(S.stateLayer),
    };
  }

  function tiles() {
    if (!rt.dirty.size) return null;
    const list = [...rt.dirty].map(k => [k % farm.w, Math.floor(k / farm.w)]);
    rt.dirty.clear();
    return { type: 'tiles', farm: farmRect(farm), patch: tilesPatch(farm, list, data, { soilWords: S.farmLevel.level >= 4 }) };
  }
  function farmTiles() {
    const out = [];
    let batch = [];
    for (let j = 0; j < farm.h; j++) {
      for (let i = 0; i < farm.w; i++) { const k = j * farm.w + i; if (farm.ground[k] !== GROUND.grass || farm.crop[k]) batch.push([i, j]); }
      if (batch.length > 2500 || j === farm.h - 1) { if (batch.length) out.push({ type: 'tiles', farm: farmRect(farm), patch: tilesPatch(farm, batch, data, { soilWords: S.farmLevel.level >= 4 }) }); batch = []; }
    }
    return out;
  }

  // ------------------------------------------------------------------ doing things on the farm
  function refuse(id, why, key) {
    const t = rt.t, last = rt.refusedAt[id + why];
    if (last == null || t - last >= 10) { rt.refusedAt[id + why] = t; ev('refused', key || 'refused', { text: why, toast: true, data: { player: id } }); }
    return { ok: false, why, events: [] };
  }

  function useTile(id, tile, verb, item = null, { narrow = false } = {}) {
    const p = P(id), [ti, tj] = tile;
    if (!inFarm(farm, ti, tj)) return refuse(id, 'Off the farm');
    const c = tileCentre(farm, ti, tj);
    if (Math.hypot(c[0] - p.pos[0], c[2] - p.pos[2]) > REACH + 0.75) return refuse(id, 'Too far away');
    const ctx = verbCtx(id);
    if (verb === 'auto') { const c2 = contextAt(farm, ti, tj, ctx); verb = c2.verb; item = item || c2.item || null; if (verb === 'none') return refuse(id, c2.why || 'Nothing here'); }
    const fn = VERBS[verb]; if (!fn) return refuse(id, 'Nothing here');
    const probe = contextAt(farm, ti, tj, { ...ctx, held: item && VERBS[verb] && ['plant', 'fertilise', 'place'].includes(verb) ? item : ctx.held });
    const tool = { till: 'hoe', water: 'watering_can', scythe: 'scythe' }[verb] || null;
    const tier = tool ? tierOf(p, tool) || 'basic' : 'basic';
    const tilesHit = tool ? toolTiles(tile, facingOf(p.yaw), toolArea(data, tool, tier, narrow)) : [tile];
    const r = tilesHit.length > 1 ? useArea(farm, tilesHit, verb, ctx, item) : { ...fn(farm, ti, tj, ctx, item), results: null };
    if (!r.ok) return refuse(id, r.why || probe.why || 'Nothing here', `refused:${verb}`);
    spend(p, r.energy || 0, data);
    markTiles(r.results ? r.results.filter(x => x.ok).map(x => x.tile) : [tile]);
    const rs = r.results ? r.results.filter(x => x.ok) : [r];
    const events = [];
    for (const x of rs) {
      if (x.xp) for (const [skill, n] of Object.entries(x.xp)) { const t = today(id); t.xp[skill] = (t.xp[skill] || 0) + n; addXp(p, skill, n, data); }
      if (x.items?.length && (verb === 'harvest' || (verb === 'scythe' && x.crop))) {
        const t = today(id); t.harvested += x.items.reduce((a, b) => a + b.n, 0);
        for (const it of x.items) events.push(ev('harvested', `harvest:${it.item}`, { data: { item: it.item, q: it.q, n: it.n, tile: x.tile || tile, player: id } }));
        const year = S.clock.year;
        if (x.crop && farm.firsts[x.crop] !== year) {
          farm.firsts[x.crop] = year;
          events.push(ev('first', `first:${x.crop}`, { data: { crop: x.crop } }));
          addLog(S, { day: abs(), minute: S.clock.minute, kind: 'farm', key: 'first_harvest', data: { crop: x.crop }, player: id });
          milestone(S, 'first_harvest', data);
        }
      }
    }
    R(id).cool = ACTION_SECONDS * actionTimeMul(p, data);
    return { ok: true, verb, events, energy: r.energy || 0, items: r.items || r.results?.flatMap(x => x.items || []) || [] };
  }

  // ------------------------------------------------------------------ step
  function step(dt, inputs = []) {
    rt.tick++; rt.t += dt;
    const latest = {};
    for (const i of inputs) if (S.players[i.player]) latest[i.player] = i;
    for (const [id, inp] of Object.entries(latest)) {
      const p = P(id), r = R(id);
      r.ack = Math.max(r.ack, inp.seq | 0);
      if (r.asleep) continue;
      const mag = Math.hypot(inp.mx, inp.mz);
      if (mag > 0.05) {
        const speed = tune(data, 'move.jog', 5) * walkMul(p, data) * Math.min(1, mag);
        p.pos[0] += (inp.mx / mag) * speed * dt; p.pos[2] += (inp.mz / mag) * speed * dt;
        p.pos[0] = Math.max(-1280, Math.min(1280, p.pos[0])); p.pos[2] = Math.max(-1280, Math.min(1280, p.pos[2]));
        p.yaw = Math.atan2(inp.mx, inp.mz);
        if (r.row && !inp.held) r.row = null;
      }
      r.cool = Math.max(0, r.cool - dt);
      const pressed = inp.act && !r.lastAct;
      if ((pressed || (inp.act && inp.held)) && r.cool <= 0) act(id, inp.held);
      if (!inp.act) r.row = null;
      r.lastAct = inp.act; r.held = !!inp.held;
    }
    for (const [k, r] of Object.entries(rt.players)) if (!latest[k]) r.cool = Math.max(0, r.cool - dt);
    const here = Object.keys(S.players).filter(k => R(k).here);
    const paused = isPaused(here.map(R), { coop: here.length > 1, data });
    const before = Math.floor(S.clock.minute / 60);
    const a = advance(S.clock, dt, data, { paused, dayMinutes: here.length === 1 ? S.options?.dayMinutes : null });
    S.clock = a.clock;
    if (a.passOut) rt.passOut = true;
    if (!paused) S.playMs += dt * 1000;
    if (Math.floor(S.clock.minute / 60) !== before) hourly();
  }

  function act(id, held) {
    const p = P(id), r = R(id);
    const tile = targetTile(id);
    const c = contextAt(farm, ...tile, verbCtx(id));
    if (c.verb === 'none' || !c.ok) { r.row = null; refuse(id, c.why || 'Nothing here', `refused:${c.verb}`); return; }
    const res = useTile(id, tile, c.verb, c.item || null);
    if (!res.ok) { r.row = null; return; }
    if (held) { const n = rowNext(farm, tile, facingOf(p.yaw), c.verb, verbCtx(id)); r.row = n.tile ? { tile: n.tile, verb: c.verb } : null; }
    else r.row = null;
    // the player steps onto the row as it goes (the client predicts the same)
    if (r.row) { const t = tileCentre(farm, tile[0], tile[1]); p.pos = [t[0], 0, t[2]]; }
  }

  function hourly() {
    for (const [pid, person] of Object.entries(data.people || {})) {
      if (pid.startsWith('_')) continue;
      const st = (S.people[pid] ||= { mood: 'fine', needs: newNeeds(), gossip: [] });
      const at = pathAt(person, abs(), S.clock.minute, { data, world: townWorld, weather: kindNow(), mood: st.mood });
      const outdoors = at.place && !townWorld.places?.[at.place]?.box;
      st.needs = stepNeeds(st.needs, { activity: at.activity, outdoors, weather: kindNow(), person });
      st.mood = moodOf(st.needs, person, { weather: kindNow() }).mood;
    }
  }

  // ------------------------------------------------------------------ talking, gifts
  function talk(id, personId, { item = null, choice = null } = {}) {
    const person = data.people?.[personId];
    if (!person) return { ok: false, why: 'Nobody here', events: [] };
    const p = P(id), rec = friendOf(p, personId), day = abs();
    const st = (S.people[personId] ||= { mood: 'fine', needs: newNeeds(), gossip: [] });
    const at = pathAt(person, day, S.clock.minute, { data, world: townWorld, weather: kindNow(), mood: st.mood });
    if (at.pos && Math.hypot(at.pos[0] - p.pos[0], at.pos[2] - p.pos[2]) > 4) return { ok: false, why: 'Too far away', events: [] };
    if (at.activity === 'sleep') return { ok: false, why: `${person.short} is asleep`, events: [] };
    const have = { lvl: rec.level, season: S.clock.season, weather: kindNow(), time: timeName(S.clock.minute, S.clock.season, data), mood: st.mood, place: at.place, weekday: weekdayOf(S.clock.day), players: Object.keys(S.players).length };
    const mem = (S.talkMemory[personId] ||= {});
    const vars = { player: { short: p.name.split(' ')[0], name: p.name }, farm: { name: S.name } };
    const t = today(id);
    if (item && choice == null) {
      const chk = giftCheck(person, rec, item, { data, day, week: Math.floor(day / 7), clock: S.clock });
      return { ok: true, events: [{ type: 'ui', op: 'talk', id: personId, view: { person: personId, mode: 'gift_or_chat', item, choices: [{ id: 0, label: `Give the ${(itemOf(data, item)?.name || item).toLowerCase()}`, ok: chk.ok, why: chk.why }, { id: 1, label: 'Just chat', ok: true }] } }] };
    }
    if (item && choice === 0) {
      const slot = p.bag.find(s => s && s.item === item);
      if (!slot) return { ok: false, why: 'Not in your bag', events: [] };
      const g = giveGift(person, rec, item, slot.q, { data, day, week: Math.floor(day / 7), clock: S.clock, mood: st.mood });
      if (!g.ok) return { ok: false, why: g.why, events: [] };
      take(p.bag, item, 1, slot.q);
      t.people[personId] = (t.people[personId] || 0) + g.points;
      const line = pickLine(data.lines?.[personId], g.slot, { ...have, item }, mem, { day, seed: S.seed, person: personId, vars });
      remember(mem, line, day);
      ev('gift', `gift:${personId}`, { data: { person: personId, item, tier: g.tier, player: id } });
      addLog(S, { day, minute: S.clock.minute, kind: 'people', key: 'gift', data: { person: personId, item, tier: g.tier }, player: id });
      return { ok: true, events: [{ type: 'ui', op: 'talk', id: personId, view: { person: personId, slot: g.slot, text: line?.text || null, g: line?.g || null, e: line?.e || null, tier: g.tier, hearts: rec.level, known: g.known } }] };
    }
    const n = rec.talkedDay === day ? rec.talks : 0;
    const slot = talkSlot(n);
    if (n === 0) {
      const pts = firstTalkPoints(person, rec, data);
      addPoints(rec, pts, data); t.people[personId] = (t.people[personId] || 0) + pts;
    }
    rec.talkedDay = day; rec.talks = n + 1; rec.lastSeen = day;
    const line = pickLine(data.lines?.[personId], slot, have, mem, { day, seed: S.seed, person: personId, vars }) || pickLine(data.lines?.[personId], 'greet', have, mem, { day, seed: S.seed, person: personId, vars });
    remember(mem, line, day);
    return { ok: true, events: [{ type: 'ui', op: 'talk', id: personId, view: { person: personId, slot, text: line?.text || null, g: line?.g || null, e: line?.e || null, hearts: rec.level, shop: person.shop || null } }] };
  }

  // ------------------------------------------------------------------ apply (validated use / ui / drive messages)
  function apply(id, msg) {
    const p = P(id);
    if (!p) return { ok: false, why: 'Not on this farm', events: [] };
    const r = R(id);
    if (msg.type === 'use') {
      if (msg.person) return talk(id, msg.person, { item: msg.item || null });
      if (msg.thing) return useThing(id, msg.thing, msg.verb);
      if (msg.tile) { const res = useTile(id, msg.tile, msg.verb, msg.item || null, { narrow: !!msg.narrow }); return { ok: res.ok, why: res.why, events: [] }; }
      return { ok: false, why: 'Nothing here', events: [] };
    }
    if (msg.type === 'drive') return { ok: false, why: 'No vehicle yet', events: [] };
    if (msg.type !== 'ui') return { ok: false, why: 'Not ready yet', events: [] };
    const sctx = shopCtx(id);
    switch (msg.op) {
      case 'open': {
        if (msg.shop) { r.ui = 'shop'; const v = shop.view(sctx, msg.shop, msg.tab || 'buy'); return { ok: true, events: [{ type: 'ui', op: 'shop', id: msg.shop, view: v }] }; }
        if (msg.id === 'tv' || msg.id === 'radio') { r.ui = 'window'; return { ok: true, events: [{ type: 'ui', op: msg.id, id: msg.id, view: forecastView(msg.id) }] }; }
        if (msg.id === 'bin') { r.ui = 'window'; return { ok: true, events: [{ type: 'ui', op: 'bin', id: 'bin', view: binView() }] }; }
        r.ui = msg.id === 'map' ? 'map' : 'menu';
        return { ok: true, events: [] };
      }
      case 'close': r.ui = null; if (p.visit) p.visit.undo = []; return { ok: true, events: [] };
      case 'quote': { const q = shop.quote(sctx, shopOp(msg)); return { ok: q.ok, why: q.why, events: [{ type: 'ui', op: 'quote', id: q.id, quote: q }] }; }
      case 'buy': case 'sell': case 'buyback': {
        const res = shop.apply(sctx, shopOp(msg));
        if (res.ok) {
          const t = today(id);
          if (msg.op === 'sell') { for (const it of res.items) t.shipped.push({ item: it.item, q: it.q, n: -it.n, coins: 0, at: msg.shop }); t.market = (t.market || 0) + res.coins; earn(S, res.coins, data); milestone(S, 'first_sale', data); ev('sold', `sold:${msg.shop}`, { data: { coins: res.coins, player: id } }); }
          else ev('bought', `bought:${msg.shop}`, { data: { coins: -res.coins, player: id } });
          addLog(S, { day: abs(), minute: S.clock.minute, kind: 'money', key: msg.op, data: { shop: msg.shop, coins: res.coins, items: res.items }, player: id });
        }
        return { ok: res.ok, why: res.why, events: [{ type: 'ui', op: 'result', id: res.id, result: res }, { type: 'ui', op: 'shop', id: msg.shop, view: shop.view(sctx, msg.shop, msg.tab || (msg.op === 'buy' ? 'buy' : msg.op)) }] };
      }
      case 'undo': { const u = shop.undo(sctx); return { ok: u.ok, why: u.why, events: msg.shop ? [{ type: 'ui', op: 'shop', id: msg.shop, view: shop.view(sctx, msg.shop, msg.tab || 'buy') }] : [] }; }
      case 'ship': return ship(id, msg.item, msg.q ?? 0, msg.n ?? 1);
      case 'unship': return unship(id, msg.item, msg.q ?? 0, msg.n ?? 1);
      case 'gift': return talk(id, msg.person, { item: msg.item, choice: 0 });
      case 'talk_pick': return talk(id, msg.person, { item: msg.item || null, choice: msg.choice ?? 1 });
      case 'sleep': case 'nap': return sleep(id, msg.op);
      case 'mail_take': { const m = takeMail(S, id, msg.id, { data, playerRec: p }); return { ok: m.ok, why: m.why, events: [{ type: 'ui', op: 'mail', id: msg.id, result: m }] }; }
      case 'settings': {
        const v = msg.value || {};
        if ('dayMinutes' in v) S.options.dayMinutes = [12, 16, 20].includes(v.dayMinutes) ? v.dayMinutes : null;
        if (typeof v.hotbar === 'number') p.hotbar = Math.max(0, Math.min(p.bag.length - 1, v.hotbar | 0));
        if (typeof v.hidden === 'boolean') r.ui = v.hidden ? 'hidden' : null;
        return { ok: true, events: [] };
      }
      default: return { ok: false, why: 'Not ready yet', events: [] };
    }
  }
  const shopOp = m => ({ op: m.op === 'quote' ? (m.tab === 'sell' ? 'sell' : m.tab === 'buyback' ? 'buyback' : 'buy') : m.op, shop: m.shop, item: m.item, q: m.q, n: m.n, lines: m.lines, id: m.id });

  function useThing(id, thing, verb) {
    const p = P(id);
    if (thing === 'bin') { R(id).ui = 'window'; return { ok: true, events: [{ type: 'ui', op: 'bin', id: 'bin', view: binView() }] }; }
    if (thing === 'bed') return sleep(id, 'sleep');
    if (thing === 'tv' || thing === 'radio') return apply(id, { type: 'ui', op: 'open', id: thing });
    if (thing === 'well' || thing === 'pond') { const res = VERBS.refill(farm, -1, -1, { data, player: p, atWater: true }); return { ok: res.ok, why: res.why, events: [] }; }
    if (thing === 'mailbox') return { ok: true, events: [{ type: 'ui', op: 'mail', id: 'mailbox', view: { letters: S.mail.filter(m => !m.player || m.player === id) } }] };
    return { ok: false, why: 'Nothing here', events: [] };
  }

  function binView() {
    const ctx = { data, prices: S.prices };
    return { items: S.bin.map(s => ({ ...s, coins: saleValue(ctx, s.item, s.q, s.n, { buyer: 'bin' }).coins })), total: S.bin.reduce((a, s) => a + saleValue(ctx, s.item, s.q, s.n, { buyer: 'bin' }).coins, 0) };
  }
  function ship(id, item, q, n) {
    const p = P(id), it = itemOf(data, item);
    if (!it || !(it.base > 0)) return { ok: false, why: "That can't be sold", events: [] };
    if (count(p.bag, item, q) < n || n < 1) return { ok: false, why: `You have ${count(p.bag, item, q)}`, events: [] };
    take(p.bag, item, n, q);
    const s = S.bin.find(x => x.item === item && x.q === q && x.by === id);
    if (s) s.n += n; else S.bin.push({ item, q, n, by: id });
    return { ok: true, events: [{ type: 'ui', op: 'bin', id: 'bin', view: binView() }] };
  }
  function unship(id, item, q, n) {
    const p = P(id), s = S.bin.find(x => x.item === item && x.q === q && x.by === id);
    if (!s || s.n < n) return { ok: false, why: 'Not in the bin', events: [] };
    if (room(p.bag, data, item, q) < n) return { ok: false, why: 'Bag is full', events: [] };
    s.n -= n; add(p.bag, data, item, q, n);
    if (!s.n) S.bin.splice(S.bin.indexOf(s), 1);
    return { ok: true, events: [{ type: 'ui', op: 'bin', id: 'bin', view: binView() }] };
  }

  function forecastView(from) {
    const rows = farmOutlook(yearOf, S.clock.year, dIdx(), 3);
    return { show: from, lines: forecastLines(rows, data, { from }), sorry: from === 'radio' ? sorryLine(yearOf(S.clock.year), dIdx(), data) : null, today: kindNow() };
  }

  function sleep(id, op) {
    const p = P(id), r = R(id), rule = bedRule(S.clock.minute, data);
    if (op === 'nap' || !rule.canSleep) {
      if (S.clock.minute >= rule.napUntil) return { ok: false, why: 'Too late for a nap', events: [] };
      napEnergy(p, data);
      if (Object.keys(S.players).length === 1) S.clock = { ...S.clock, minute: rule.napUntil };
      return { ok: true, events: [] };
    }
    r.asleep = true; r.bedMinute = S.clock.minute; r.ui = null;
    return { ok: true, events: [] };
  }

  function dayOver() {
    if (rt.passOut) return true;
    const here = Object.keys(S.players).filter(k => R(k).here);
    return here.length > 0 && here.every(k => R(k).asleep);
  }

  // ------------------------------------------------------------------ the night (§2.1 order)
  function endDay() {
    const date = { year: S.clock.year, season: S.clock.season, day: S.clock.day };
    const day = abs(), next = nextDay(S.clock, data), rng = forkRng(daySeed(S.seed, date.year, date.season, date.day), 'night');
    const rec = todayRec(), events = [];
    const ids = Object.keys(S.players);
    const summaries = {};
    const purseBefore = S.purse;
    const nightCtx = { save: S, farm, data, rng, date, day, next, events, summaries };
    let ship = { lines: [], total: 0 }, grow = { ripeTomorrow: {} }, levelChange = null, xpUps = {}, peopleDelta = {};
    runOvernight(nightCtx, {
      lock() { for (const id of ids) { R(id).row = null; R(id).ui = null; } },
      ship() {
        ship = shipBin({ data, prices: S.prices }, S.bin);
        S.bin = [];
        if (ship.total) {
          S.purse += ship.total; earn(S, ship.total, data); milestone(S, 'first_sale', data);
          S.ledger.push({ day, player: null, coins: ship.total, op: 'bin' });
          addLog(S, { day, minute: 1500, kind: 'money', key: 'bin', data: { coins: ship.total } });
          events.push({ type: 'ev', kind: 'sold', key: 'sold:bin', data: { coins: ship.total } });
        }
      },
      crops() { grow = growNight(farm, { data, season: date.season, nextSeason: next.season, weatherKind: rec?.kind || 'clear', rng: forkRng(daySeed(S.seed, date.year, date.season, date.day), 'crops') }); },
      soil() { soilNight(farm, { data, season: date.season, weatherKind: rec?.kind || 'clear' }); },
      weather() { /* tomorrow becomes today: the year is cached; a project may raise the forecast bonus */ const b = forecastBonus(S.stateLayer.open, data); if (b !== S.weather.forecastBonus) S.weather.forecastBonus = b; },
      prices() { stepPrices(S.prices, data, { rng: forkRng(daySeed(S.seed, date.year, date.season, date.day), 'prices'), season: next.season, newWeek: weekdayOf(next.day) === 'mon', day: day + 1 }); },
      skills() {
        for (const id of ids) {
          const t = today(id), p = P(id);
          xpUps[id] = Object.entries(t.xp).map(([skill, xp]) => { const lv = p.skills[skill]?.level ?? 1, from = skillLevel(Math.max(0, (p.skills[skill]?.xp ?? 0) - xp), data).level; return { skill, xp, level: lv, from, to: lv }; });
          // friendship: a day without a talk (above level 4) slowly cools, never below the level's start
          for (const [pid, f] of Object.entries(p.friends || {})) { if (f.talkedDay !== day) decay(f, day, data); peopleDelta[id] ||= {}; }
        }
        levelChange = settle(S, day + 1, data);
        if (levelChange.to > levelChange.from) events.push({ type: 'ev', kind: 'farm_level', key: `farm_level:${levelChange.to}`, data: { level: levelChange.to } });
      },
      mail() {
        S.clock = { ...next };                                           // tomorrow's intro reads tomorrow's date
        const harvested = ids.some(id => today(id).harvested > 0) || Object.keys(farm.firsts).length > 0;
        const intros = pickToday(S, data, { absDay: day + 1, farmLevel: S.farmLevel.level, harvested }).map(i => ({ id: i, ...data.intros[i] }));
        for (const it of intros) {
          for (const g of it.gives || []) post(S, { id: `gift_${it.id}`, from: it.through?.person || 'council', day: day + 1, attach: [{ item: g.item, n: g.n }] }, data);
          if (it.recipes) for (const id of ids) for (const rcp of it.recipes) if (!P(id).recipes.includes(rcp)) P(id).recipes.push(rcp);
          events.push({ type: 'ev', kind: 'intro', key: `intro:${it.id}`, data: { id: it.id, through: it.through, page: it.page } });
        }
        const recap = weekdayOf(date.day) === 'sun' ? { coins: S.ledger.filter(l => l.day > day - 7 && l.coins > 0).reduce((a, l) => a + l.coins, 0), firsts: Object.keys(farm.firsts) } : null;
        for (const m of overnightMail(S, data, { absDay: day, weekday: weekdayOf(date.day), intros, recap })) events.push({ type: 'ev', kind: 'mail', key: `mail:${m.key}`, data: { id: m.id, from: m.from } });
      },
      save() { S.savedAt = now; },
      summary() {
        const outl = farmOutlook(yearOf, next.year, dayOfYear(next, data), 3);
        for (const id of ids) {
          const t = today(id), p = P(id);
          const shipped = ship.lines.filter(l => l.by === id || (!l.by && id === ids[0])).map(({ item, q, n, coins }) => ({ item, q, n, coins }));
          const people = Object.entries(t.people).map(([pid, delta]) => ({ id: pid, hearts: p.friends[pid]?.level ?? 0, delta: Math.round(delta), note: null }));
          const birthdays = Object.values(data.people || {}).filter(x => x?.birthday?.season === next.season && x.birthday.day === next.day).map(x => x.id);
          summaries[id] = {
            date, shipped, shippedTotal: shipped.reduce((a, l) => a + l.coins, 0), market: t.market || 0, skills: xpUps[id] || [], people,
            tomorrow: { weather: outl[0] ? { season: outl[0].season, day: outl[0].day, kind: outl[0].kind, sure: outl[0].sure } : null, ripen: Object.entries(grow.ripeTomorrow || {}).map(([crop, n]) => ({ crop, n })), birthdays, events: (S.intros.today || []).slice() },
            perks: [], purse: { before: t.before ?? purseBefore, after: S.purse }, farmPoints: S.farmLevel.points, farmLevel: levelChange && levelChange.to > levelChange.from ? levelChange : null, notes: t.notes.slice(),
          };
        }
      },
      morning() {
        const wake = rt.passOut ? passOutWake(data) : null;
        for (const id of ids) {
          const p = P(id), r = R(id);
          if (rt.passOut && !r.asleep) {
            p.energy = passOutEnergy(p, data);
            summaries[id].notes.push({ key: 'passed_out', text: 'Found you snoozing by the fence — walked you home.' });
            addLog(S, { day, minute: DAY_END, kind: 'farm', key: 'passed_out', player: id });
            events.push({ type: 'ev', kind: 'passed_out', key: 'passed_out', toast: true, text: 'You passed out. A neighbour walked you home.', data: { player: id } });
          } else p.energy = sleepRefill(p, r.bedMinute ?? DAY_START + 900, data);
          p.buff = null; p.max = maxEnergy(p, data); p.tired = p.energy <= 0;
          p.pos = spawnPos(); p.yaw = Math.PI; p.can.water = p.can.holds;
          r.asleep = false; r.bedMinute = null; r.row = null;
          S.today[id] = { shipped: [], xp: {}, people: {}, notes: [], before: S.purse, harvested: 0 };
        }
        S.clock = { ...next, minute: wake ? wake.minute : dayStartMinute(data) };
        if (next.season !== date.season) seasonStart(farm, { data, season: next.season, rng: forkRng(daySeed(S.seed, next.year, next.season, next.day), 'volunteers') });
        const w = waters(dayRecord(yearOf(next.year), dayOfYear(next, data)), data);
        morningWater(farm, w, data);
        sprinklers();
        rt.passOut = false;
        for (let k = 0; k < farm.ground.length; k++) if (farm.ground[k] !== GROUND.grass || farm.crop[k]) rt.dirty.add(k);
      },
    });
    S.farm = encodeFarm(farm);
    for (const e of events) rt.pending.push(e);
    return { summaries, events };
  }

  /** 06:00: every placed sprinkler waters its pattern (not on snow days). */
  function sprinklers() {
    const P4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const ring = n => { const o = []; for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) if (di || dj) o.push([di, dj]); return o; };
    const pattern = { sprinkler: P4, ring_sprinkler: ring(1), big_sprinkler: ring(2), drip_line: Array.from({ length: 10 }, (_, k) => [k + 1, 0]) };
    if (todayRec()?.kind === 'snow') return;
    for (const s of farm.placed.sprinklers) for (const [di, dj] of pattern[s.kind] || P4) {
      const i = s.i + di, j = s.j + dj; if (!inFarm(farm, i, j)) continue;
      const k = idx(farm, i, j); if (farm.ground[k] === GROUND.tilled) farm.watered[k] |= 1;
    }
  }

  function exportSave() { S.farm = encodeFarm(farm); S.savedAt = now; S.playedAt = now; return structuredClone(S); }
  function events() { const e = rt.pending; rt.pending = []; return e; }

  return { step, apply, snapshot, tiles, farmTiles, endDay, dayOver, export: exportSave, events, join, leave, welcome, moveTo,
    ack: id => R(id).ack, get tick() { return rt.tick; }, get time() { return rt.t; }, get farm() { return farm; }, get save() { return S; }, yearOf };
}
