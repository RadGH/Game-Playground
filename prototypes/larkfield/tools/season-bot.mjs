#!/usr/bin/env node
// Larkfield — the season bot (PLAN §9 "Bots", B7). Plays a whole spring through the real sim (js/sim/world.js, the same
// apply / step calls the Worker makes), with walking and every swing costing game time, and writes a report:
//   test-results/larkfield/season-<seed>.json   (coins a day, energy, time per activity, tiles worked, Farm Level)
//
//   node prototypes/larkfield/tools/season-bot.mjs [seed] [--bot farmer|idle|lazy] [--days 28]
//
// Bots:
//   farmer  a player who plays every day: harvests, ships, buys the best seed the shop's own facts name (profit per day
//           that ripens in time), plants, waters (refilling at the well), grows the field as energy allows, sleeps
//   lazy    the same, but waters only every other day (round 2 checks FL5 by summer 14 with it)
//   best    the farmer, always planting the single best seed (the ceiling)
//   idle    tends only the 9 starting tiles with radishes (the "barely plays" player) — must stay under 20 % of target
// Target (PLAN §2.12): spring ≈ 18,000 coins earned (± 25 %). Exported as runSeason() for the bot test.
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createFarmWorld } from '../js/sim/world.js';
import { tileCentre, idx, GROUND } from '../js/sim/farm.js';
import { isRipe, cropIdAt } from '../js/sim/crops.js';
import { count, free } from '../js/sim/items.js';
import { view as shopView, isOpen } from '../js/sim/shop.js';
import { tune } from '../js/sim/clock.js';

const HERE = new URL('../', import.meta.url);
export function loadData() {
  const D = new URL('data/', HERE);
  const out = Object.fromEntries(readdirSync(D).filter(f => f.endsWith('.json')).map(f => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(new URL(f, D), 'utf8'))]));
  out.world = {};
  for (const f of ['brief', 'places', 'state-layer', 'town', 'nav']) { const u = new URL('world/' + f + '.json', D); if (existsSync(u)) out.world[f.replace('-', '_')] = JSON.parse(readFileSync(u, 'utf8')); }
  return out;
}

export const TARGET_SPRING = 18000;
const HAND_WATER_CAP = 55;                // tiles an average player waters by hand each day (PLAN §2.2's week-1 check: ~50 energy
                                          // a day, the bar barely noticed); sprinklers and the tractor come later
const OTHER_LIFE_HOURS = 3;               // talking to two people, the river, a look round town (not simulated here: time only)
const TOWN = [150, 0, 60];                  // the square (town origin in data/world/town.json) — shops are a short walk from it

export function runSeason({ seed = 1, bot = 'farmer', days = 28, data = loadData() } = {}) {
  const w = createFarmWorld({ seed, data, now: 0 });
  w.join('p1', { name: 'Bot' });
  const S = w.save, f = w.farm, L = f.layout, me = () => S.players.p1;
  const time = { walk: 0, work: 0, shop: 0, other: 0, idle: 0 };
  const perDay = [];
  let earned = 0, actions = 0;
  const secs = () => w.time;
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

  // the plot grows row by row through the home field from the starting square
  const [fx, fz, fw, fh] = L.field;
  const order = [];
  for (let j = fz; j < fz + fh; j++) for (let i = fx; i < fx + fw; i++) order.push([i, j]);
  order.sort((a, b) => (Math.abs(a[1] - L.tilled[1]) - Math.abs(b[1] - L.tilled[1])) || a[0] - b[0]);
  const plot = () => order.filter(([i, j]) => f.ground[idx(f, i, j)] === GROUND.tilled);
  const binPos = () => { const c = tileCentre(f, L.bin[0], L.bin[1]); return [c[0] + 1, 0, c[2]]; };
  const wellPos = () => { const c = tileCentre(f, L.well[0], L.well[1]); return [c[0] + 1, 0, c[2]]; };

  function harvestAll() {
    for (const [i, j] of plot()) { const k = idx(f, i, j); if (f.crop[k] && isRipe(f, k, data)) { if (free(me().bag) < 2) shipAll(); use(i, j, 'harvest'); } }
  }
  function shipAll() {
    walkTo(binPos());
    for (const s of [...me().bag]) if (s && data.items[s.item]?.kind === 'crop') w.apply('p1', { type: 'ui', op: 'ship', item: s.item, q: s.q, n: s.n });
    w.apply('p1', { type: 'ui', op: 'close' });
  }
  function bestSeed() {
    const ctx = { save: S, data, prices: S.prices, player: me(), playerId: 'p1', clock: S.clock, absDay: 0 };
    const v = shopView(ctx, 'feed_seed', 'buy');
    const rows = v.rows.filter(r => r.ok && r.facts?.ripensInTime && data.items[r.item]?.plants && !data.crops[data.items[r.item].plants]?.cover && !data.crops[data.items[r.item].plants]?.trellis);
    rows.sort((a, b) => b.facts.profitPerDay - a.facts.profitPerDay);
    if (bot === 'best') return rows[0] || null;
    return rows[(S.clock.day + seed) % Math.min(3, rows.length)] || null;   // an average player varies: one of the top three
  }
  function seedsHeld() { return me().bag.filter(s => s && data.items[s.item]?.plants).reduce((a, s) => a + s.n, 0); }
  function shopTrip(want, only = null) {
    if (minute() < 7 * 60) pass((7 * 60 - minute()) * tune(data, 'cal.realSecondsPerGameHour', 48) / 60, 'idle');
    if (!isOpen(data, 'feed_seed', S.clock).open) return false;
    walkTo(TOWN);
    const t0 = secs();
    w.apply('p1', { type: 'ui', op: 'open', shop: 'feed_seed' });
    const best = only ? { item: only, price: shopView({ save: S, data, prices: S.prices, player: me(), playerId: 'p1', clock: S.clock, absDay: 0 }, 'feed_seed', 'buy').rows.find(r => r.item === only)?.price ?? 1e9 } : bestSeed();
    if (best) {
      const n = Math.max(0, Math.min(want, Math.floor((S.purse - 0) / best.price), 99 * Math.max(1, free(me().bag) - 2)));
      if (n > 0) w.apply('p1', { type: 'ui', op: 'buy', shop: 'feed_seed', item: best.item, n });
    }
    w.apply('p1', { type: 'ui', op: 'close' });
    pass(60, 'shop');                                         // browsing, the counter, a word with Mabel
    walkTo(binPos());
    return !!best;
  }
  function plantAll() {
    for (const [i, j] of plot()) {
      const k = idx(f, i, j); if (f.crop[k]) continue;
      const seed = me().bag.find(s => s && data.items[s.item]?.plants && data.crops[data.items[s.item].plants].seasons.includes(S.clock.season));
      if (!seed) break;
      use(i, j, 'plant', seed.item);
    }
  }
  function waterAll() {
    for (const [i, j] of plot()) {
      const k = idx(f, i, j);
      if (!f.crop[k] || (f.watered[k] & 1) || isRipe(f, k, data)) continue;
      if (me().can.water <= 0) { walkTo(wellPos()); w.apply('p1', { type: 'use', thing: 'well', verb: 'refill' }); swing(); }
      if (me().energy <= 0) break;                              // a typical player stops when Tired (never blocked, just slow)
      use(i, j, 'water');
    }
  }
  function expand() {
    // till more only while there is energy left to water what is planted, and seeds (or coins) to fill it
    const planted = plot().length;
    const dry = plot().filter(([i, j]) => { const k = idx(f, i, j); return f.crop[k] && !(f.watered[k] & 1); }).length;
    const handWatered = plot().length;
    const cap = HAND_WATER_CAP - handWatered;                   // what one day's can comfortably covers (PLAN §2.2: the bar is barely noticed)
    const budget = Math.min(me().energy - dry - 10, cap * 3);
    let n = Math.floor(budget / 3);                           // till 2 + water 1 per new tile
    for (const [i, j] of order) {
      if (n <= 0 || minute() > 17 * 60) break;
      const k = idx(f, i, j);
      if (f.ground[k] !== GROUND.grass) continue;
      if (use(i, j, 'till')) n--;
    }
    return plot().length - planted;
  }

  for (let d = 1; d <= days; d++) {
    const purse0 = S.purse, e0 = me().energy;
    const lazyDry = bot === 'lazy' && d % 2 === 0;
    if (bot === 'idle') {
      harvestAll(); shipAll();
      if (!count(me().bag, 'radish_seed') && S.purse >= 200 && S.clock.day % 7 !== 0) shopTrip(9, 'radish_seed');
      const nine = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) nine.push([L.tilled[0] + i, L.tilled[1] + j]);
      for (const [i, j] of nine) { const k = idx(f, i, j); if (f.ground[k] === GROUND.grass) use(i, j, 'till'); if (!f.crop[k] && count(me().bag, 'radish_seed')) use(i, j, 'plant', 'radish_seed'); }
      for (const [i, j] of nine) { const k = idx(f, i, j); if (f.crop[k] && !(f.watered[k] & 1)) use(i, j, 'water'); }
    } else {
      harvestAll(); shipAll();
      const empty = plot().filter(([i, j]) => !f.crop[idx(f, i, j)]).length;
      const grow = Math.max(10, Math.floor(plot().length * 0.25));
      if (seedsHeld() < empty + grow && S.clock.season === 'spring') shopTrip(empty + grow - seedsHeld());
      plantAll();
      if (!lazyDry) waterAll();
      if (seedsHeld() > 0) { expand(); plantAll(); if (!lazyDry) waterAll(); }
      pass(OTHER_LIFE_HOURS * tune(data, 'cal.realSecondsPerGameHour', 48), 'other');
    }
    // evening: the day's end, then bed
    const bedAt = 21 * 60;
    if (minute() < bedAt) pass((bedAt - minute()) * tune(data, 'cal.realSecondsPerGameHour', 48) / 60, 'idle');
    const before = S.purse, eBed = me().energy;
    w.apply('p1', { type: 'ui', op: 'sleep' });
    const { summaries } = w.endDay();
    w.events();
    const sum = summaries.p1;
    earned += sum.shippedTotal + (sum.market || 0);
    perDay.push({ day: d, coins: S.purse, shipped: sum.shippedTotal, spent: purse0 - before + 0, energyUsed: Math.round(e0 - eBed), tiles: plot().length, farmLevel: S.farmLevel.level, weather: w.yearOf(1).days[d - 1]?.kind });
    perDay.at(-1).spent = Math.max(0, purse0 - before);
  }
  return { seed, bot, days, earned, purse: S.purse, target: TARGET_SPRING, share: Math.round((earned / TARGET_SPRING) * 1000) / 1000, tiles: plot().length, farmLevel: S.farmLevel.level,
    points: S.farmLevel.points, actions, time: Object.fromEntries(Object.entries(time).map(([k, v]) => [k, Math.round(v)])), perDay };
}

// ------------------------------------------------------------------ CLI
if (/[\\/]tools[\\/]season-bot\.mjs$/.test(process.argv[1] || '')) {
  const args = process.argv.slice(2);
  const seed = +(args.find(a => /^\d+$/.test(a)) || 1);
  const bot = args[args.indexOf('--bot') + 1] && args.includes('--bot') ? args[args.indexOf('--bot') + 1] : null;
  const days = args.includes('--days') ? +args[args.indexOf('--days') + 1] : 28;
  const data = loadData();
  const bots = bot ? [bot] : ['farmer', 'idle'];
  const report = { seed, date: 'spring', target: TARGET_SPRING, bots: {} };
  for (const b of bots) { const r = runSeason({ seed, bot: b, days, data }); report.bots[b] = r; console.log(`${b.padEnd(7)} earned ${r.earned} (${Math.round(r.share * 100)} % of ${TARGET_SPRING}) · purse ${r.purse} · ${r.tiles} tiles · Farm Level ${r.farmLevel} · time ${JSON.stringify(r.time)}`); }
  const dir = new URL('../../../test-results/larkfield/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(`season-${seed}.json`, dir), JSON.stringify(report, null, 1) + '\n');
  console.log(`report: test-results/larkfield/season-${seed}.json`);
}
