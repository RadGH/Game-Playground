#!/usr/bin/env node
// Larkfield — the season bot (PLAN §9 "Bots", B7 + B15). Plays spring and summer through the real sim
// (js/sim/world.js, the same apply / step calls the Worker makes), with walking and every swing costing game time, and
// writes a report:
//   test-results/larkfield/season-<seed>.json   (coins a day, energy, time per activity, tiles worked, Farm Level)
//
//   node prototypes/larkfield/tools/season-bot.mjs [seed] [--bot farmer|idle|lazy|best] [--days 28|56]
//
// Bots:
//   farmer  a player who plays every day: harvests, ships, buys the best seed the shop's own facts name (profit per day
//           that ripens in time), plants, waters by hand (refilling at the well), grows the field as energy allows;
//           from Farm Level 5 buys ring sprinklers with spare coins and plants round them; in summer builds a coop
//           (four hens) and, from Farm Level 6, a barn (cows): lets them out on fair days, feeds hay on wet ones,
//           waters, pets, collects and ships; sleeps
//   lazy    the same, but waters by hand only every other day (round 2: Farm Level 5 by summer 14)
//   best    the farmer, always planting the single best seed (the ceiling — an optimiser)
//   idle    tends only the 9 starting tiles with radishes (the "barely plays" player) — must stay under 20 % of target
// Targets (PLAN §2.12): spring ≈ 18,000 coins earned, summer ≈ 45,000 (± 25 %); Farm Level 5 by spring 22, 7 by
// summer 22. Exported as runSeason() for the bot tests.
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createFarmWorld } from '../js/sim/world.js';
import { tileCentre, idx, GROUND } from '../js/sim/farm.js';
import { isRipe } from '../js/sim/crops.js';
import { count, free } from '../js/sim/items.js';
import { view as shopView, isOpen } from '../js/sim/shop.js';
import { tune, weekdayOf } from '../js/sim/clock.js';

const HERE = new URL('../', import.meta.url);
export function loadData() {
  const D = new URL('data/', HERE);
  const out = Object.fromEntries(readdirSync(D).filter(f => f.endsWith('.json')).map(f => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(new URL(f, D), 'utf8'))]));
  out.world = {};
  // world/map.json too: the farm's build plots (the sim checks animal care reach against them)
  for (const f of ['brief', 'places', 'state-layer', 'town', 'nav', 'map']) { const u = new URL('world/' + f + '.json', D); if (existsSync(u)) out.world[f.replace('-', '_')] = JSON.parse(readFileSync(u, 'utf8')); }
  return out;
}

export const TARGET_SPRING = 18000;
export const TARGET_SUMMER = 45000;
const HAND_WATER_CAP = 40;                // tiles an average player waters by hand each day (PLAN §2.2's week-1 check: ~50 energy
                                          // a day, the bar barely noticed); sprinklers and the tractor come later
const OTHER_LIFE_HOURS = 3;               // talking to two people, the river, a look round town (not simulated here: time only)
const TOWN = [150, 0, 60];                // the square (town origin in data/world/town.json) — shops are a short walk from it
const SPRINKLERS_MAX = 10;                // PLAN §2.12 money sinks: ~25,000 of sprinklers in year 1 ≈ 14 ring sprinklers
const SEED_RESERVE = 1500;                // coins an average player keeps back for seed before buying anything big

export function runSeason({ seed = 1, bot = 'farmer', days = 28, data = loadData() } = {}) {
  const w = createFarmWorld({ seed, data, now: 0 });
  w.join('p1', { name: 'Bot' });
  const S = w.save, f = w.farm, L = f.layout, me = () => S.players.p1;
  const time = { walk: 0, work: 0, shop: 0, animals: 0, other: 0, idle: 0 };
  const perDay = [];
  let earned = 0, actions = 0;
  const sold = {};                        // season → item → units through the bin (the demand and glut reports)
  const secs = () => w.time;
  const hourSecs = () => tune(data, 'cal.realSecondsPerGameHour', 48);
  const jog = () => tune(data, 'move.jog', 5) * (me().energy <= 0 ? tune(data, 'energy.tiredWalk', 0.85) : 1);
  const pass = (dt, what) => { const t0 = secs(); for (let left = dt; left > 0; left -= 5) w.step(Math.min(5, left), []); time[what] += secs() - t0; };
  function walkTo(pos) {
    const p = me().pos, d = Math.hypot(pos[0] - p[0], pos[2] - p[2]);
    if (d > 0.3) { pass(d / jog(), 'walk'); w.moveTo('p1', pos); }
  }
  const stand = (i, j) => { const c = tileCentre(f, i, j); walkTo([c[0], 0, c[2] + 1]); };
  const swing = () => pass(0.45 * (me().energy <= 0 ? tune(data, 'energy.tiredActionTime', 1.6) : 1), 'work');
  const use = (i, j, verb, item) => { stand(i, j); const r = w.apply('p1', { type: 'use', tile: [i, j], verb, ...(item ? { item } : {}) }); if (r.ok) { swing(); actions++; } return r.ok; };
  const minute = () => S.clock.minute;
  const NEXT = { spring: 'summer', summer: 'autumn', autumn: 'winter', winter: 'spring' };
  const todayKind = () => w.yearOf(S.clock.year).days[['spring', 'summer', 'autumn', 'winter'].indexOf(S.clock.season) * 28 + S.clock.day - 1]?.kind || 'clear';
  const waitUntil = h => { if (minute() < h * 60) pass((h * 60 - minute()) * hourSecs() / 60, 'idle'); };
  const ctxOf = () => ({ save: S, data, prices: S.prices, player: me(), playerId: 'p1', clock: S.clock, absDay: (['spring', 'summer', 'autumn', 'winter'].indexOf(S.clock.season)) * 28 + S.clock.day - 1 });

  // the hand plot grows row by row through the home field from the starting square; ring-sprinkler blocks fill the
  // field south of it (3 × 3: the sprinkler in the middle, eight crop tiles round it)
  const [fx, fz, fw, fh] = L.field;
  const order = [];
  for (let j = fz; j < fz + fh; j++) for (let i = fx; i < fx + fw; i++) order.push([i, j]);
  order.sort((a, b) => (Math.abs(a[1] - L.tilled[1]) - Math.abs(b[1] - L.tilled[1])) || a[0] - b[0]);
  const blockCentres = [];
  for (let j = L.tilled[1] + 4; j + 1 < fz + fh; j += 3) for (let i = fx + 1; i + 1 < fx + fw; i += 3) blockCentres.push([i, j]);
  const ring = ([ci, cj]) => { const o = []; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (di || dj) o.push([ci + di, cj + dj]); return o; };
  const placed = () => f.placed.sprinklers.map(s => [s.i, s.j]);
  const sprinkled = new Set();
  const markSprinkled = () => { sprinkled.clear(); for (const c of placed()) for (const [i, j] of ring(c)) sprinkled.add(idx(f, i, j)); };
  const handOrder = order.filter(([i, j]) => !blockCentres.some(([ci, cj]) => Math.abs(ci - i) <= 1 && Math.abs(cj - j) <= 1));
  const plot = () => order.filter(([i, j]) => f.ground[idx(f, i, j)] === GROUND.tilled);
  const handPlot = () => plot().filter(([i, j]) => !sprinkled.has(idx(f, i, j)));
  const binPos = () => { const c = tileCentre(f, L.bin[0], L.bin[1]); return [c[0] + 1, 0, c[2]]; };
  const wellPos = () => { const c = tileCentre(f, L.well[0], L.well[1]); return [c[0] + 1, 0, c[2]]; };
  const farmPt = rect => { const o = data.world?.map?.farm?.origin || [-360, 60]; return [o[0] + (rect[0] + rect[2]) / 2, 0, o[1] + (rect[1] + rect[3]) / 2]; };

  function harvestAll() {
    for (const [i, j] of plot()) { const k = idx(f, i, j); if (f.crop[k] && isRipe(f, k, data)) { if (free(me().bag) < 2) shipAll(); use(i, j, 'harvest'); } }
  }
  function shipAll() {
    walkTo(binPos());
    for (const s of [...me().bag]) if (s && ['crop', 'product', 'forage'].includes(data.items[s.item]?.kind) && s.item !== 'hay' && s.item !== 'chicken_feed') w.apply('p1', { type: 'ui', op: 'ship', item: s.item, q: s.q, n: s.n });
    w.apply('p1', { type: 'ui', op: 'close' });
  }
  function bestSeed() {
    const v = shopView(ctxOf(), 'feed_seed', 'buy');
    const rows = v.rows.filter(r => r.ok && r.facts?.ripensInTime && data.items[r.item]?.plants && !data.crops[data.items[r.item].plants]?.cover && !data.crops[data.items[r.item].plants]?.trellis);
    rows.sort((a, b) => b.facts.profitPerDay - a.facts.profitPerDay);
    if (bot === 'best') return rows[0] || null;
    return rows[(S.clock.day + seed) % Math.min(3, rows.length)] || null;   // an average player varies: one of the top three
  }
  const seedsHeld = () => me().bag.filter(s => s && data.items[s.item]?.plants && data.crops[data.items[s.item].plants]?.seasons.includes(S.clock.season)).reduce((a, s) => a + s.n, 0);
  /** one trip to town: seeds (Feed & Seed), then whatever the farm is growing into (Pike's, Hugo's, Ruben's) */
  function townTrip(wantSeeds, only = null) {
    waitUntil(8);
    const anyOpen = ['feed_seed', 'pikes', 'yard', 'pens'].some(s => isOpen(data, s, S.clock).open);
    if (!anyOpen) return false;
    walkTo(TOWN);
    let bought = false;
    if (wantSeeds > 0 && isOpen(data, 'feed_seed', S.clock).open) {
      w.apply('p1', { type: 'ui', op: 'open', shop: 'feed_seed' });
      const best = only ? { item: only, price: shopView(ctxOf(), 'feed_seed', 'buy').rows.find(r => r.item === only)?.price ?? 1e9 } : bestSeed();
      if (best) {
        const n = Math.max(0, Math.min(wantSeeds, Math.floor(S.purse / best.price), 99 * Math.max(1, free(me().bag) - 3)));
        if (n > 0 && w.apply('p1', { type: 'ui', op: 'buy', shop: 'feed_seed', item: best.item, n }).ok) bought = true;
      }
      w.apply('p1', { type: 'ui', op: 'close' });
      pass(60, 'shop');                                       // browsing, the counter, a word with Mabel
    }
    if (bot !== 'idle') { growFarm(); }
    walkTo(binPos());
    return bought;
  }
  const buy = (shop, item, n = 1) => { if (!isOpen(data, shop, S.clock).open) return false; w.apply('p1', { type: 'ui', op: 'open', shop }); const r = w.apply('p1', { type: 'ui', op: 'buy', shop, item, n }); w.apply('p1', { type: 'ui', op: 'close' }); if (r.ok) pass(45, 'shop'); return r.ok; };
  const rowOk = (shop, item) => shopView(ctxOf(), shop, 'buy').rows.find(r => r.item === item)?.ok;
  /** spare coins → ring sprinklers (Farm Level 5), a coop + hens (summer 1), a barn + cows (summer 15, Farm Level 6) */
  function growFarm() {
    const spare = () => S.purse - SEED_RESERVE;
    if (S.clock.season === 'summer' && !S.buildings.some(b => /coop/.test(b.kind)) && spare() >= 4000 && rowOk('yard', 'build_coop')) buy('yard', 'build_coop');
    const coop = S.buildings.find(b => /coop/.test(b.kind));
    if (coop) while (S.animals.filter(a => a.kind === 'chicken').length + (S.animalOrders || []).length < 4 && spare() >= 400 && rowOk('pens', 'animal_chicken')) if (!buy('pens', 'animal_chicken')) break;
    if (S.clock.season === 'summer' && !S.buildings.some(b => /barn/.test(b.kind)) && spare() >= 6000 && rowOk('yard', 'build_barn')) buy('yard', 'build_barn');
    const barn = S.buildings.find(b => /barn/.test(b.kind));
    if (barn) while (S.animals.filter(a => a.kind === 'cow').length + (S.animalOrders || []).filter(o => o.kind === 'cow').length < 3 && spare() >= 1500 && rowOk('pens', 'animal_cow')) if (!buy('pens', 'animal_cow')) break;
    if ((coop || barn) && count(me().bag, 'hay') < 12 && spare() >= 600) buy('pens', 'hay', 12 - count(me().bag, 'hay'));
    const want = Math.min(SPRINKLERS_MAX, blockCentres.length) - placed().length - count(me().bag, 'ring_sprinkler');
    const n = Math.min(want, Math.floor(spare() / 1800));
    if (n > 0 && rowOk('pikes', 'ring_sprinkler')) buy('pikes', 'ring_sprinkler', n);
  }
  function placeSprinklers() {
    for (const c of blockCentres) {
      if (!count(me().bag, 'ring_sprinkler')) break;
      const k = idx(f, c[0], c[1]);
      if (f.placedAt[k]) continue;
      if (f.crop[k] || f.ground[k] === GROUND.tilled) continue;              // a planted centre waits for its harvest
      if (f.debris[k]) use(c[0], c[1], 'clear');
      use(c[0], c[1], 'place', 'ring_sprinkler');
    }
    markSprinkled();
  }
  function plantAll() {
    for (const [i, j] of plot()) {
      const k = idx(f, i, j); if (f.crop[k]) continue;
      const s = me().bag.find(x => x && data.items[x.item]?.plants && data.crops[data.items[x.item].plants].seasons.includes(S.clock.season) && (data.crops[data.items[x.item].plants].days <= 29 - S.clock.day || data.crops[data.items[x.item].plants].seasons.includes(NEXT[S.clock.season])));
      if (!s) break;
      use(i, j, 'plant', s.item);
    }
  }
  function waterAll() {
    for (const [i, j] of handPlot()) {
      const k = idx(f, i, j);
      if (!f.crop[k] || (f.watered[k] & 1) || isRipe(f, k, data)) continue;
      if (me().can.water <= 0) { walkTo(wellPos()); w.apply('p1', { type: 'use', thing: 'well', verb: 'refill' }); swing(); }
      if (me().energy <= 0) break;                              // a typical player stops when Tired (never blocked, just slow)
      use(i, j, 'water');
    }
  }
  function expand() {
    // till sprinkled block tiles first (no watering to come), then the hand plot while a day's can still covers it
    for (const c of placed()) for (const [i, j] of ring(c)) { if (me().energy < 12 || minute() > 17 * 60) return; const k = idx(f, i, j); if (f.ground[k] === GROUND.grass && !f.placedAt[k]) { if (f.debris[k]) use(i, j, 'clear'); use(i, j, 'till'); } }
    const dry = handPlot().filter(([i, j]) => { const k = idx(f, i, j); return f.crop[k] && !(f.watered[k] & 1); }).length;
    const cap = HAND_WATER_CAP - handPlot().length;
    const budget = Math.min(me().energy - dry - 10, cap * 3);
    let n = Math.floor(budget / 3);                           // till 2 + water 1 per new tile
    for (const [i, j] of handOrder) {
      if (n <= 0 || minute() > 17 * 60) break;
      const k = idx(f, i, j);
      if (f.ground[k] !== GROUND.grass || sprinkled.has(k)) continue;
      if (use(i, j, 'till')) n--;
    }
  }
  /** a short walk along the farm's edges: the wild finds within reach of the yard (part of the 'other life' hours) */
  function forageEdges(n = 2) {
    const home = binPos();
    const spots = (w.snapshot('p1') && S.forage?.spots || []).filter(s => s.area === 'meadow' && !S.forage.picked.includes(s.id) && Math.hypot(s.at[0] - home[0], s.at[1] - home[2]) < 160).sort((a, b) => Math.hypot(a.at[0] - home[0], a.at[1] - home[2]) - Math.hypot(b.at[0] - home[0], b.at[1] - home[2])).slice(0, n);
    let walked = 0;
    for (const s of spots) { const p = me().pos; walked += Math.hypot(s.at[0] - p[0], s.at[1] - p[2]); walkTo([s.at[0], 0, s.at[1]]); w.apply('p1', { type: 'use', thing: 'forage:' + s.id, verb: 'forage' }); }
    return walked;
  }
  /** the animals: out on fair days (they graze and drink), hay and water on wet ones, a pat each, collect, ship */
  function chores() {
    if (!S.buildings.some(b => data.buildings[b.kind]?.holds)) return;
    const fair = !['rain', 'storm', 'snow'].includes(todayKind());
    for (const b of S.buildings.filter(x => data.buildings[x.kind]?.holds)) {
      walkTo(farmPt(data.world?.map?.farm?.plots?.[data.buildings[b.kind].plot] || [0, 0, 0, 0]));
      if (!!b.out !== fair) w.apply('p1', { type: 'use', thing: 'building:' + b.id, verb: 'open' });
      if (!fair) { w.apply('p1', { type: 'use', thing: 'building:' + b.id, verb: 'feed' }); w.apply('p1', { type: 'use', thing: 'building:' + b.id, verb: 'refill' }); }
      for (const a of S.animals.filter(x => x.home === b.id)) {
        w.apply('p1', { type: 'use', thing: 'animal:' + a.id, verb: 'pet' });
        if (data.animals[a.kind]?.brush) w.apply('p1', { type: 'use', thing: 'animal:' + a.id, verb: 'brush' });
        w.apply('p1', { type: 'use', thing: 'animal:' + a.id, verb: 'collect' });
        pass(6, 'animals');
      }
    }
  }

  for (let d = 1; d <= days; d++) {
    const purse0 = S.purse, e0 = me().energy;
    const lazyDry = bot === 'lazy' && d % 2 === 0;
    if (bot === 'idle') {
      harvestAll(); shipAll();
      if (!count(me().bag, 'radish_seed') && S.purse >= 200 && S.clock.day % 7 !== 0 && S.clock.season === 'spring') townTrip(9, 'radish_seed');
      const nine = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) nine.push([L.tilled[0] + i, L.tilled[1] + j]);
      for (const [i, j] of nine) { const k = idx(f, i, j); if (f.ground[k] === GROUND.grass) use(i, j, 'till'); if (!f.crop[k] && count(me().bag, 'radish_seed')) use(i, j, 'plant', 'radish_seed'); }
      for (const [i, j] of nine) { const k = idx(f, i, j); if (f.crop[k] && !(f.watered[k] & 1)) use(i, j, 'water'); }
    } else {
      markSprinkled();
      chores();
      harvestAll(); shipAll();
      // spent crops at the season's turn are cleared (compost) so the tile can be planted again
      for (const [i, j] of plot()) { const k = idx(f, i, j); if (f.crop[k] && f.state[k] === 1) use(i, j, 'clear'); }
      placeSprinklers();
      const empty = plot().filter(([i, j]) => !f.crop[idx(f, i, j)]).length;
      const grow = Math.max(10, Math.floor(plot().length * 0.25)) + placed().length * 8 - plot().filter(([i, j]) => sprinkled.has(idx(f, i, j))).length;
      if (seedsHeld() < empty + grow || (count(me().bag, 'ring_sprinkler') === 0 && S.farmLevel.level >= 5 && S.purse > SEED_RESERVE + 1800 && placed().length < SPRINKLERS_MAX) || (S.clock.season === 'summer' && weekdayOf(S.clock.day) !== 'sun' && (!S.buildings.length || S.purse > SEED_RESERVE + 6000))) {
        townTrip(Math.max(0, empty + grow - seedsHeld()));
        placeSprinklers();
      }
      plantAll();
      if (!lazyDry) waterAll();
      if (seedsHeld() > 0) { expand(); plantAll(); if (!lazyDry) waterAll(); }
      const t0 = secs(); forageEdges(); shipAll();
      pass(Math.max(0, OTHER_LIFE_HOURS * hourSecs() - (secs() - t0)), 'other');
    }
    // evening: the day's end, then bed
    const bedAt = 21 * 60;
    if (minute() < bedAt) pass((bedAt - minute()) * hourSecs() / 60, 'idle');
    const before = S.purse;
    const eBed = me().energy;
    w.apply('p1', { type: 'ui', op: 'sleep' });
    const { summaries } = w.endDay();
    w.events();
    const sum = summaries.p1;
    const got = sum.shippedTotal + (sum.market || 0);
    for (const l of sum.shipped || []) (sold[sum.date.season] ||= {})[l.item] = (sold[sum.date.season][l.item] || 0) + l.n;
    earned += got;
    perDay.push({ day: d, season: sum.date.season, coins: S.purse, shipped: got, spent: Math.max(0, purse0 - before), energyUsed: Math.round(e0 - eBed), tiles: plot().length, sprinklers: placed().length, animals: S.animals.length, farmLevel: S.farmLevel.level, points: S.farmLevel.points, weather: w.yearOf(1).days[d - 1]?.kind });
  }
  const bySeason = s => perDay.filter(x => x.season === s).reduce((a, x) => a + x.shipped, 0);
  // the level ON a day = the level after the night before it
  const flOn = (season, day) => perDay.find(x => x.day === (season === 'summer' ? 28 : 0) + day - 1)?.farmLevel ?? null;
  return { seed, bot, days, earned, spring: bySeason('spring'), summer: bySeason('summer'), purse: S.purse, target: TARGET_SPRING, share: Math.round((bySeason('spring') / TARGET_SPRING) * 1000) / 1000,
    summerShare: Math.round((bySeason('summer') / TARGET_SUMMER) * 1000) / 1000, tiles: plot().length, sprinklers: placed().length, animals: S.animals.length, farmLevel: S.farmLevel.level, points: S.farmLevel.points,
    flSpring22: flOn('spring', 22), flSummer14: flOn('summer', 14), flSummer22: flOn('summer', 22), actions, sold, time: Object.fromEntries(Object.entries(time).map(([k, v]) => [k, Math.round(v)])), perDay };
}

// ------------------------------------------------------------------ CLI
if (/[\\/]tools[\\/]season-bot\.mjs$/.test(process.argv[1] || '')) {
  const args = process.argv.slice(2);
  const seed = +(args.find(a => /^\d+$/.test(a)) || 1);
  const bot = args[args.indexOf('--bot') + 1] && args.includes('--bot') ? args[args.indexOf('--bot') + 1] : null;
  const days = args.includes('--days') ? +args[args.indexOf('--days') + 1] : 56;
  const data = loadData();
  const bots = bot ? [bot] : ['farmer', 'lazy', 'idle'];
  const report = { seed, days, targets: { spring: TARGET_SPRING, summer: TARGET_SUMMER }, bots: {} };
  for (const b of bots) {
    const r = runSeason({ seed, bot: b, days, data }); report.bots[b] = r;
    console.log(`${b.padEnd(7)} spring ${r.spring} (${Math.round(r.share * 100)} %) · summer ${r.summer} (${Math.round(r.summerShare * 100)} %) · FL sp22 ${r.flSpring22} su14 ${r.flSummer14} su22 ${r.flSummer22} · ${r.tiles} tiles, ${r.sprinklers} sprinklers, ${r.animals} animals · purse ${r.purse} · time ${JSON.stringify(r.time)}`);
  }
  const dir = new URL('../../../test-results/larkfield/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(`season-${seed}.json`, dir), JSON.stringify(report, null, 1) + '\n');
  console.log(`report: test-results/larkfield/season-${seed}.json`);
}
