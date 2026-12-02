// B3 — the farm grid and its verbs (PLAN §2.3): the start field, every verb with its plain-words refusal, the one context
// button, hold-to-row, upgraded-tool areas, and the same verbs called by a fake 3-wide implement give the same farm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFarm, contextAt, rowNext, toolTiles, useArea, VERBS, idx, GROUND, tilesPatch, layoutOf, DEFAULT_LAYOUT, probeVerb, ARRAY_NAMES } from '../../js/sim/farm.js';
import { newBag, add, count } from '../../js/sim/items.js';
import { startTools } from '../../js/sim/tools.js';
import { data, withTune } from './helpers.mjs';

const farmer = () => { const bag = newBag(data); add(bag, data, 'radish_seed', 0, 15); return { bag, tools: startTools(), can: { water: 30, holds: 30 }, skills: {}, energy: 100 }; };
const ctx = (p = farmer(), extra = {}) => ({ data, player: p, season: 'spring', minute: 480, day: 0, weatherKind: 'clear', farmingLevel: 1, ...extra });
const T = DEFAULT_LAYOUT.tilled, F = DEFAULT_LAYOUT.field;

test('a new farm: 9 tilled tiles in a cleared 40 × 30 field; scrub and debris outside; same seed → same farm', () => {
  const f = createFarm({ seed: 3, data });
  assert.deepEqual([f.w, f.h], layoutOf(data).size);
  let tilled = 0, debrisIn = 0, debrisOut = 0;
  for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
    const k = idx(f, i, j), inField = i >= F[0] && i < F[0] + F[2] && j >= F[1] && j < F[1] + F[3];
    if (f.ground[k] === GROUND.tilled) tilled++;
    if (f.debris[k]) inField ? debrisIn++ : debrisOut++;
  }
  assert.equal(tilled, 9); assert.equal(debrisIn, 0); assert.ok(debrisOut > 2000, `${debrisOut} debris`);
  assert.equal(f.soil[idx(f, T[0], T[1])], 60); assert.equal(f.soil[idx(f, 150, 150)], 70);   // soil.start / startNew
  const g = createFarm({ seed: 3, data });
  for (const n of ARRAY_NAMES) assert.deepEqual(g[n], f[n], n);
  assert.equal(createFarm({ seed: 3, data: withTune(data, 'soil.start', 41) }).soil[idx(f, T[0], T[1])], 41);
});

test('verbs: till → plant → water → harvest, each refusal in plain words', () => {
  const f = createFarm({ seed: 1, data }), p = farmer(), c = ctx(p);
  const [i, j] = [T[0] + 3, T[1]];                                    // grass next to the tilled square
  assert.equal(VERBS.plant(f, i, j, c, 'radish_seed').why, 'Needs tilled soil');
  assert.equal(VERBS.water(f, i, j, c).why, 'Needs tilled soil');
  const t = VERBS.till(f, i, j, c); assert.equal(t.ok, true); assert.equal(t.energy, 2); assert.equal(t.tool, 'hoe');
  assert.equal(VERBS.till(f, i, j, c).why, 'Already tilled');
  assert.equal(VERBS.plant(f, i, j, c, 'tomato_seed').why, 'Tomato grows in summer');
  assert.equal(VERBS.plant(f, i, j, c, 'radish_seed').ok, true); assert.equal(count(p.bag, 'radish_seed'), 14);
  assert.equal(VERBS.plant(f, i, j, c, 'radish_seed').why, 'Something is growing here');
  assert.equal(VERBS.harvest(f, i, j, c).why, 'Not ripe yet');
  const w = VERBS.water(f, i, j, c); assert.equal(w.ok, true); assert.equal(w.energy, 1); assert.equal(p.can.water, 29);
  assert.equal(VERBS.water(f, i, j, c).why, 'Already watered');
  p.can.water = 0; f.watered[idx(f, i, j)] = 0;
  assert.match(VERBS.water(f, i, j, c).why, /can is empty/);
  // rule 32: tool energy is tuned
  assert.equal(VERBS.till(f, i + 1, j, ctx(p, { data: withTune(data, 'energy.hoe', 5) })).energy, 5);
  assert.equal(VERBS.till(f, -1, 0, c).why, 'Off the farm');
});

test('debris: weeds pulled by hand, stones hauled, stumps need the axe (big ones the Sturdy axe)', () => {
  const f = createFarm({ seed: 2, data }), p = farmer(), c = ctx(p);
  const find = code => { for (let k = 0; k < f.debris.length; k++) if (f.debris[k] === code) return [k % f.w, Math.floor(k / f.w)]; };
  const weed = find(1), stone = find(2), big = find(5);
  assert.equal(VERBS.till(f, ...weed, c).why, 'Clear the weed first');
  assert.equal(contextAt(f, ...weed, c).label, 'Pull the weed');
  assert.equal(VERBS.clear(f, ...weed, c).ok, true); assert.equal(f.ground[idx(f, ...weed)], GROUND.grass);
  assert.equal(VERBS.clear(f, ...stone, c).energy, 2);
  assert.equal(VERBS.clear(f, ...big, c).why, 'Needs a Sturdy axe');
  p.tools.axe = 'sturdy'; assert.equal(VERBS.clear(f, ...big, c).ok, true);
});

test('the context button: grass → Till, tilled → Plant Radish, planted dry → Water, ripe → Harvest; a held tool forces its verb', () => {
  const f = createFarm({ seed: 1, data }), p = farmer(), c = ctx(p);
  const [i, j] = T;
  assert.deepEqual([contextAt(f, i + 3, j, c).verb, contextAt(f, i + 3, j, c).label], ['till', 'Till']);
  assert.deepEqual([contextAt(f, i, j, c).verb, contextAt(f, i, j, c).label, contextAt(f, i, j, c).item], ['plant', 'Plant Radish', 'radish_seed']);
  VERBS.plant(f, i, j, c, 'radish_seed');
  assert.equal(contextAt(f, i, j, c).label, 'Water');
  VERBS.water(f, i, j, c);
  assert.deepEqual([contextAt(f, i, j, c).verb, contextAt(f, i, j, c).why], ['none', 'Already watered']);
  f.growth[idx(f, i, j)] = 4;
  assert.equal(contextAt(f, i, j, c).label, 'Harvest Radish');
  assert.equal(contextAt(f, i + 3, j, { ...c, held: 'watering_can' }).verb, 'water');
  assert.equal(contextAt(f, i + 3, j, { ...c, held: 'watering_can' }).why, 'Needs tilled soil');
  const empty = { ...farmer(), bag: newBag(data) };
  assert.equal(contextAt(f, i + 1, j, ctx(empty)).why, 'Pick seeds from your bag');
  const L = DEFAULT_LAYOUT; assert.equal(contextAt(f, L.pond[0] + 1, L.pond[1] + 1, c).verb, 'refill');
  // probing never changes the farm or the player
  const before = ARRAY_NAMES.map(n => Array.from(f[n].slice(0, 2000)).join(','));
  contextAt(f, i + 1, j, c); probeVerb(f, i + 3, j + 1, c, 'till');
  assert.deepEqual(ARRAY_NAMES.map(n => Array.from(f[n].slice(0, 2000)).join(',')), before);
  assert.equal(count(p.bag, 'radish_seed'), 14); assert.equal(p.can.water, 29);
});

test('hold-to-row: steps along the facing row, stops at the row end or at a tile needing another tool', () => {
  const f = createFarm({ seed: 1, data }), p = farmer(), c = ctx(p);
  // till a row of 6 eastwards from the square
  let tile = [T[0], T[1] + 5], n = 0;
  for (;;) { const r = VERBS.till(f, ...tile, c); if (r.ok) n++; const nx = rowNext(f, tile, [1, 0], 'till', c); if (!nx.tile || n >= 6) break; tile = nx.tile; }
  assert.equal(n, 6);
  // plant along the tilled square row (3 tiles), then the next tile is grass → stop
  tile = [T[0], T[1]]; n = 0; let stop;
  for (;;) { const r = VERBS.plant(f, ...tile, c, 'radish_seed'); if (r.ok) n++; const nx = rowNext(f, tile, [1, 0], 'plant', c); if (!nx.tile) { stop = nx.stop; break; } tile = nx.tile; }
  assert.equal(n, 3); assert.equal(stop, 'Needs another tool');
  assert.equal(rowNext(f, [f.w - 1, 5], [1, 0], 'till', c).stop, 'Row end');
});

test('upgraded tools cover their area (Sturdy 1 × 3 ahead, Master 3 × 3) for one swing of energy', () => {
  assert.deepEqual(toolTiles([5, 5], [1, 0], [1, 3]), [[5, 5], [6, 5], [7, 5]]);
  assert.equal(toolTiles([5, 5], [0, 1], [3, 3]).length, 9);
  assert.deepEqual(toolTiles([5, 5], [0, 1], [3, 1]).map(t => t.join()).sort(), ['4,5', '5,5', '6,5']);
  const f = createFarm({ seed: 1, data }), p = farmer(); p.tools.hoe = 'master';
  const r = useArea(f, toolTiles([T[0], T[1] + 6], [0, 1], [3, 3]), 'till', ctx(p));
  assert.equal(r.ok, true); assert.equal(r.results.filter(x => x.ok).length, 9); assert.equal(r.energy, 4);
});

test('a fake implement over a 3-wide strip gives exactly what the hand verbs give', () => {
  const a = createFarm({ seed: 9, data }), b = createFarm({ seed: 9, data });
  const strip = []; for (let s = 0; s < 20; s++) for (let w = 0; w < 3; w++) strip.push([F[0] + 2 + s, F[1] + 2 + w]);
  const imp = { data, season: 'spring', minute: 600, day: 0, weatherKind: 'clear', farmingLevel: 1, implement: true };
  for (const verb of ['till', 'water']) useArea(a, strip, verb, imp);
  const hand = farmer(); hand.can.water = 999;
  for (const verb of ['till', 'water']) for (const t of strip) VERBS[verb](b, ...t, ctx(hand));
  for (const n of ARRAY_NAMES) assert.deepEqual(a[n], b[n], n);
  // a seeder with its own seed box (no player bag) = planting by hand
  const seeder = { ...imp };
  useArea(a, strip, 'plant', seeder, 'radish_seed');
  const hp = farmer(); add(hp.bag, data, 'radish_seed', 0, 99);
  for (const t of strip) VERBS.plant(b, ...t, ctx(hp), 'radish_seed');
  for (const n of ARRAY_NAMES) assert.deepEqual(a[n], b[n], n);
});

test('the tiles patch: runs along i with ground, watered, crop, stage, ripe, debris', () => {
  const f = createFarm({ seed: 1, data }), c = ctx();
  VERBS.plant(f, T[0], T[1], c, 'radish_seed'); VERBS.water(f, T[0], T[1], c);
  const runs = tilesPatch(f, [[T[0], T[1]], [T[0] + 1, T[1]], [T[0] + 2, T[1]], [T[0], T[1] + 1]], data);
  assert.equal(runs.length, 2); assert.equal(runs[0].n, 3);
  assert.deepEqual([runs[0].g[0], runs[0].w[0], runs[0].c[0], runs[0].s[0], runs[0].r[0]], [1, 1, 'radish', 0, 0]);
  assert.equal(runs[0].p[0], null);
  assert.equal(tilesPatch(f, [[T[0], T[1]]], data, { soilWords: true })[0].p[0], 'fair');
});
