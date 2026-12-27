// Mine Town: the town's rules, the data's promises (everything named exists, everything can be reached, every knob
// has a reader), the goal line, the saves, and a bot that plays the first projects.   node --test prototypes/minetown/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { newSim, run, rich, data, ROOT } from './helpers.mjs';
import { W, G, YARD, ROCK, buildDefs } from '../js/sim/defs.js';
import { genWorld, oreCensus } from '../js/sim/world.js';
import { layoutPlots } from '../js/render/town.js';
import { nextGoal, whereFrom } from '../js/ui/goals.js';
import { upgradeText } from '../js/ui/townui.js';
import { cleanSettings, defaultSettings, exportText, importText, looksLikeGame, createSaves } from '../js/save.js';
import { hasLongDecimal } from '../../../shared/format.js';
import { runBot } from '../tools/bot.mjs';

const at = (x, y) => y * W + x;
const D = buildDefs(data());

test('the data holds together: every name it points at exists', () => {
  for (const s of D.structs) { if (s.need) assert.ok(D.project[s.need], `${s.key} needs a project that exists`); for (const k of Object.keys(s.cost)) assert.ok(k === 'coins' || D.good[k], `${s.key} costs a real good: ${k}`); assert.ok(D.struct[s.key].text.length > 10); }
  for (const u of D.town.upgrades) for (const L of u.levels) { if (L.need) assert.ok(D.project[L.need], `${u.key} level needs a real project`); for (const k of Object.keys(L.cost || {})) assert.ok(k === 'coins' || D.good[k]); }
  for (const r of D.town.recipes) { assert.ok(D.project[r.at], `${r.key} is made somewhere real`); for (const k of [...Object.keys(r.in), ...Object.keys(r.out)]) assert.ok(D.good[k]); }
  for (const p of D.town.projects) for (const k of Object.keys(p.cost)) assert.ok(k === 'coins' || D.good[k], `${p.key} costs a real good: ${k}`);
  assert.deepEqual(D.town.projects.filter(p => p.era).map(p => p.era), [2, 3, 4], 'three projects open the next era, in order');
  assert.equal(D.town.projects.filter(p => p.end).length, 1);
  const ids = D.structs.filter(s => s.id).map(s => s.id); assert.equal(new Set(ids).size, ids.length, 'no two structures share an id');
});

test('nothing asks for a good before the town can make it', () => {
  // walk the project list in order: a good is "to hand" when it is dug, or made at a works already built
  const have = new Set(D.goods.filter(g => !g.made && !g.tank).map(g => g.key)), built = new Set(D.town.start.built);
  const learn = () => { for (const r of D.town.recipes) if (built.has(r.at) && Object.keys(r.in).every(k => have.has(k))) for (const k of Object.keys(r.out)) have.add(k); };
  for (const p of D.town.projects) {
    learn();
    for (const k of Object.keys(p.cost)) assert.ok(k === 'coins' || have.has(k), `${p.name} needs ${k}, which nothing built before it makes`);
    built.add(p.key); learn();
    for (const s of D.structs) if (s.need === p.key) for (const k of Object.keys(s.cost)) assert.ok(k === 'coins' || have.has(k), `${s.name} (from ${p.name}) costs ${k} too early`);
    for (const u of D.town.upgrades) for (const L of u.levels) if (L.need === p.key) for (const k of Object.keys(L.cost || {})) assert.ok(k === 'coins' || have.has(k), `${L.name} (from ${p.name}) costs ${k} too early`);
  }
});

test('every plot fits on the surface and none overlap; the world holds enough ore for the whole town twice over', () => {
  const plots = Object.values(layoutPlots(D.town)).sort((a, b) => a.x0 - b.x0);
  for (const p of plots) assert.ok(p.x0 >= 1 && p.x0 + p.w <= W - 1, `plot at ${p.x0} fits`);
  for (let i = 1; i < plots.length; i++) assert.ok(plots[i].x0 >= plots[i - 1].x0 + plots[i - 1].w, 'plots do not overlap');
  for (const p of plots) assert.ok(p.x0 + p.w <= YARD.x0 || p.x0 > YARD.x1, 'no plot in the mine yard');
  // what the whole list costs, turned back into ore through the recipes
  const need = {}; const add = (k, n) => { const r = D.town.recipes.find(q => q.out[k]); if (!r) { need[k] = (need[k] || 0) + n; return; } const batches = n / r.out[k]; for (const [g, v] of Object.entries(r.in)) add(g, v * batches); };
  for (const p of D.town.projects) for (const [k, v] of Object.entries(p.cost)) if (k !== 'coins') add(k, v);
  for (const u of D.town.upgrades) for (const L of u.levels) for (const [k, v] of Object.entries(L.cost || {})) if (k !== 'coins') add(k, v);
  for (const seed of [1, 2, 3]) { const census = oreCensus(D, genWorld(D, seed)); for (const [k, v] of Object.entries(need)) if (census[k] != null) assert.ok(census[k] >= v * 2, `seed ${seed}: ${k} ${census[k]} in the ground, the town needs ${Math.round(v)}`); }
});

test('orders pay better than the plain price; selling, passing and auto-sell work', () => {
  const sim = newSim(), t = sim.S.town, o = t.orders[0];
  assert.ok(t.orders.every(q => q.n <= 6), 'the first orders are small');
  assert.equal(sim.act('order', 0), false, 'nothing to deliver yet');
  sim.K.stockAdd(o.good, o.n + 5); const c0 = t.coins;
  assert.ok(sim.act('order', 0)); assert.equal(t.coins, c0 + o.reward); assert.ok(o.reward > o.n * sim.K.price(o.good), 'an order beats the plain price');
  assert.equal(t.stock[o.good], 5); assert.equal(t.orders[0], null);
  run(sim, sim.D.town.orders.refill + 1); assert.ok(t.orders[0], 'a new order came');
  const c1 = t.coins; assert.ok(sim.act('sell', o.good, 2)); assert.equal(t.coins, c1 + 2 * sim.K.price(o.good)); assert.equal(t.stock[o.good], 3);
  sim.act('auto', o.good, 1); run(sim, 3); assert.equal(t.stock[o.good], 1, 'auto-sell keeps 1');
  assert.ok(sim.act('skip', 1)); assert.equal(t.orders[1], null);
});

test('projects: paid from the yard, they unlock pieces, the gates open the eras', () => {
  const sim = newSim(), t = sim.S.town, K = sim.K;
  assert.equal(K.unlocked('chute'), false); assert.equal(sim.act('project', 'carpenter'), false, 'cannot afford it yet');
  K.stockAdd('stone', 8); assert.ok(sim.act('project', 'carpenter')); assert.equal(t.stock.stone, 0); assert.ok(K.unlocked('chute'));
  assert.equal(K.projectOpen('railyard'), false, 'a Steam Years project is shut in the Camp');
  for (const k of Object.keys(t.stock)) t.stock[k] = 999; t.coins = 99999;
  assert.equal(sim.act('project', 'railyard'), false); assert.equal(K.era(), 1);
  const ev = []; for (const p of sim.D.town.projects) { if (!t.built[p.key]) { assert.ok(sim.act('project', p.key), `built ${p.key}`); } }
  void ev; assert.equal(K.era(), 4); assert.ok(t.ended, 'the Beacon ends the list');
  for (const s of sim.D.structs) assert.ok(K.unlocked(s.key), `${s.key} is unlocked by the end`);
});

test('works turn goods into better goods, one batch at a time, and can be switched off', () => {
  const sim = newSim(), t = sim.S.town; t.built.kiln = 1; sim.K.stockAdd('clay', 4); sim.K.stockAdd('coal', 2);
  run(sim, 14); assert.equal(t.stock.brick, 8); assert.equal(t.stock.clay, 0); assert.equal(t.stock.coal, 0);
  sim.act('recipe', 'brick'); sim.K.stockAdd('clay', 4); sim.K.stockAdd('coal', 2); run(sim, 14); assert.equal(t.stock.brick, 8, 'switched off: nothing made');
  // water in the tank makes a batch quicker
  const a = newSim(), b = newSim(); for (const s of [a, b]) { s.S.town.built.kiln = 1; s.S.town.built.pumphouse = 1; s.K.stockAdd('clay', 2); s.K.stockAdd('coal', 1); } b.S.town.stock.water = 5;
  run(a, 5.2); run(b, 5.2); assert.equal(a.S.town.stock.brick, 0); assert.equal(b.S.town.stock.brick, 4, 'quicker with water'); assert.equal(b.S.town.stock.water, 4);
});

test('every upgrade is read by the game: buy it and the thing it names changes', () => {
  const mk = () => { const s = newSim(); rich(s); return s; };
  const s = mk(), K = s.K, c = at(60, 40); s.S.tile[c] = ROCK.LIMESTONE; s.S.ore[c] = 0;
  const t0 = K.digTime(c); assert.ok(s.act('upgrade', 'pick')); assert.ok(K.digTime(c) < t0, 'a better pick digs quicker');
  const cap0 = K.lvl('bag').cap; s.act('upgrade', 'bag'); assert.ok(K.lvl('bag').cap > cap0);
  // boots: he walks further in the same time
  const walk = lv => { const q = mk(); q.S.town.upg.boots = lv; q.S.miner.x = 10.5; run(q, 1, 1, 0); return q.S.miner.x; }; assert.ok(walk(2) > walk(0) + 0.3);
  // lamp: more ground is seen
  const seen = lv => { const q = mk(); q.S.town.upg.lamp = lv; for (let y = 40; y <= 40; y++) for (let x = 40; x <= 70; x++) q.S.tile[at(x, y)] = 0; q.S.miner.x = 55.5; q.S.miner.y = 41; run(q, 0.2); let n = 0; for (let x = 40; x <= 70; x++) n += q.S.seen[at(x, 40)]; return n; }; assert.ok(seen(3) > seen(0));
  // winder and bucket: the hoist is faster and bigger; belts; carts; boiler; bellows; bits; pumps: each multiplier is used
  for (const key of ['winder', 'bucket', 'belts', 'carts', 'boiler', 'bellows', 'bits', 'pumps']) { const src = ['machines.js', 'sim.js', 'town.js'].map(f => readFileSync(join(ROOT, 'js/sim', f), 'utf8')).join('\n'); assert.ok(src.includes(`lvl('${key}')`), `${key} is read by the sim`); }
  const hoistSecs = lv => { const q = mk(); q.S.town.upg.winder = lv; const x = YARD.depot0 - 1; for (let y = G; y < G + 10; y++) q.S.tile[at(x, y)] = 0; q.act('place', 'winch', at(x, G - 1), 1); q.K.spawn(q.D.good.stone.id, at(x, G + 9)); const s0 = q.S.stats.delivered; let n = 0; while (q.S.stats.delivered === s0 && n < 3000) { q.step(); n++; } return n; };
  assert.ok(hoistSecs(3) < hoistSecs(0), 'a better winder brings the bucket up sooner');
  // canary and vest
  const q = mk(); q.S.town.upg.canary = 1; q.S.tile[at(60, 40)] = 0; q.S.tile[at(62, 40)] = 0; q.S.gas[at(62, 40)] = 8; q.S.miner.x = 60.5; q.S.miner.y = 41; const ev = run(q, 1.2); assert.ok(ev.some(e => e.type === 'canary') && q.S.miner.gasNear);
});

test('a tuning number is read live: move it and the game moves', () => {
  const dug = digBase => { const s = newSim({ tuning: { digBase } }); run(s, 3, 0, 1); return s.S.stats.dug; }; assert.ok(dug(0.2) > dug(1.2));
  const price = priceMult => newSim({ tuning: { priceMult } }).K.price('copper'); assert.equal(price(2), price(1) * 2);
  const heap = pileCap => { const s = newSim({ tuning: { pileCap } }); for (let y = 40; y <= 44; y++) for (let x = 58; x <= 62; x++) s.S.tile[at(x, y)] = y === 44 || x === 58 || x === 62 ? ROCK.LIMESTONE : 0; for (let i = 0; i < 12; i++) s.K.spawn(0, at(60, 40)); run(s, 3); return s.K.list(at(60, 43)).length; }; assert.ok(heap(4) < heap(10));
});

test('the goal line: first steps, then always the next project; it says what is still missing', () => {
  const sim = newSim(), t = sim.S.town;
  assert.equal(nextGoal(sim).key, 'dig'); sim.S.stats.dug = 5; assert.equal(nextGoal(sim).key, 'carry');
  sim.S.stats.delivered = 9; assert.equal(nextGoal(sim).key, 'order'); t.filled = 1;
  let g = nextGoal(sim); assert.equal(g.key, 'carpenter'); assert.match(g.sub, /8 stone/); assert.match(g.sub, /breaks out of sandstone/, 'it says where stone comes from');
  for (const good of sim.D.goods) if (!good.tank) assert.ok(whereFrom(sim.D, good.key).length > 10 || good.key === 'obsidian', `${good.key} has a source line`);
  sim.K.stockAdd('stone', 8); g = nextGoal(sim); assert.match(g.sub, /build it/i);
  rich(sim); assert.equal(nextGoal(sim).key, 'done');
});

test('words: every upgrade says what it does with a number, no code names, no long decimals', () => {
  for (const u of D.town.upgrades) for (let i = 1; i < u.levels.length; i++) { const text = upgradeText(D, u.key, u.levels[i], u.levels[i - 1]); assert.match(text, /\d/, `${u.key} level ${i} states its number`); assert.ok(!hasLongDecimal(text) && !/undefined|NaN|\[object/.test(text), text); }
  const all = JSON.stringify(data()); const names = []; JSON.stringify(data(), (k, v) => { if ((k === 'name' || k === 'text' || k === 'gives') && typeof v === 'string') names.push(v); return v; });
  for (const n of names) { assert.ok(!/_|undefined|\{\w+\}.*\{\w+\}.*\{\w+\}.*\{\w+\}/.test(n) || /\{/.test(n), n); assert.ok(!/\bmuster|ember|veil\b/i.test(n), `banned word in "${n}"`); }
  void all;
});

test('saves: settings are cleaned, a mine exports and imports whole, junk is refused', () => {
  const s = cleanSettings({ sound: 'loud', quality: 'low', fps: 30, gfx: { glow: false, scale: 3 }, zoom: 500, told: { creak: 1 } });
  assert.equal(s.sound, defaultSettings().sound); assert.equal(s.quality, 'low'); assert.equal(s.fps, 30); assert.deepEqual(s.gfx, { glow: false }); assert.equal(s.zoom, 0); assert.deepEqual(s.told, { creak: 1 });
  const sim = newSim({ seed: 3 }); run(sim, 2, 0, 1); const g = sim.serialize(); g.at = 123;
  assert.ok(looksLikeGame(g)); const back = importText(exportText(g)); assert.deepEqual(back, JSON.parse(JSON.stringify(g)));
  assert.equal(importText('{"app":"other"}'), null); assert.equal(importText('not json'), null); assert.equal(importText(JSON.stringify({ app: 'minetown', game: { v: 1 } })), null);
  const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }, saves = createSaves(store);
  assert.equal(saves.game(), null); assert.ok(saves.writeGame(g)); assert.equal(saves.game().at, 123); saves.clearGame(); assert.equal(saves.game(), null);
  const loaded = newSim({ save: back }); assert.equal(loaded.S.stats.dug, sim.S.stats.dug);
});

test('a plain bot plays the first projects through the real controls, with no fall of rock', () => {
  let ok = 0;
  for (const seed of [2, 3, 4]) {
    const res = runBot(newSim({ seed }), { until: 'winchmaker', maxSecs: 14 * 60 });
    assert.ok(res.built.carpenter <= 6 * 60, `seed ${seed}: the Carpenter's shed by 6 minutes (${res.built.carpenter} s)`);
    assert.equal(res.falls, 0, `seed ${seed}: the props held`); assert.ok(!res.stuck, `seed ${seed}: never stuck`);
    if (res.built.winchmaker) ok++;
  }
  assert.ok(ok >= 2, `the Winch maker inside 14 minutes on at least two of three seeds (${ok})`);
});
