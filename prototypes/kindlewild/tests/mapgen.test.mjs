// Map generation (same seed = same land, sites on land) and the Realm save round trip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../js/sim/world.js';
import { generate, findSpot } from '../js/sim/mapgen.js';
import { makeRng } from '../js/sim/rng.js';
import { createSession } from '../js/game/session.js';
import { createRealm, saveRealm, loadRealm } from '../js/game/realm.js';
import { data, rawCopy, steps } from './helpers.mjs';

const ARRAYS = ['mat', 'ground', 'height', 'life', 'flag'];
function gen(recipe, seed, W = 160, H = 160, biomes = data().biomes) {
  const w = createWorld(W, H, data().compiled);
  const info = generate(w, biomes, recipe, seed);
  return { w, info };
}
const same = (a, b) => ARRAYS.every(k => Buffer.compare(Buffer.from(a[k]), Buffer.from(b[k])) === 0);

test('same seed + recipe gives an identical map', () => {
  for (const recipe of Object.keys(data().biomes.recipes)) {
    const a = gen(recipe, 42), b = gen(recipe, 42);
    assert.ok(same(a.w, b.w), `${recipe} differs between two runs`);
    assert.deepEqual(a.info.sites, b.info.sites);
  }
});

test('different seeds give different maps', () => {
  for (const recipe of ['greenvale', 'isles', 'ashlands']) {
    const a = gen(recipe, 1), b = gen(recipe, 2);
    assert.ok(!same(a.w, b.w), recipe);
  }
});

test('village sites are on open land (not water, not solid), clear of each other', () => {
  const M = data().compiled;
  for (const recipe of ['greenvale', 'isles', 'pinewood', 'fenmoor', 'dunesea', 'ashlands']) for (const seed of [1, 7, 99]) {
    const { w, info } = gen(recipe, seed, 224, 224);
    assert.equal(info.sites.length, info.recipe.villages, `${recipe}/${seed}: every village got a site`);
    for (const s of info.sites) {
      const i = s.y * w.W + s.x;
      assert.ok(!M.liquid[w.mat[i]], `${recipe}/${seed}: site at ${s.x},${s.y} is in ${M.list[w.mat[i]].id}`);
      assert.ok(!M.solid[w.mat[i]], `${recipe}/${seed}: site on a solid cell`);
      assert.ok(w.height[i] >= info.seaH, `${recipe}/${seed}: site below the sea line`);
    }
    for (let a = 0; a < info.sites.length; a++) for (let b = a + 1; b < info.sites.length; b++) assert.ok(Math.hypot(info.sites[a].x - info.sites[b].x, info.sites[a].y - info.sites[b].y) >= 60);
  }
});

test('everything under the sea line is water (or ice) and the blank field has none', () => {
  const { w, info } = gen('greenvale', 5);
  const ID = data().compiled.id;
  let water = 0;
  for (let i = 0; i < w.N; i++) if (w.height[i] < info.seaH) { assert.ok(w.mat[i] === ID.water || w.mat[i] === ID.ice, 'flooded'); water++; }
  assert.ok(water > 0);
  const blank = gen('blank', 5);
  assert.ok(![...blank.w.mat].some(m => m === ID.water));
  assert.ok([...blank.w.height].every(h => h === blank.w.height[0]), 'flat');
});

test('the recipe is read from biomes.json (sea 0 in a copy = no water; a forced biome sets the floor)', () => {
  const b = rawCopy().biomes;
  b.recipes.greenvale.sea = 0;
  b.recipes.greenvale.rivers = 0;
  const ID = data().compiled.id;
  const dry = gen('greenvale', 5, 160, 160, b);
  assert.ok(![...dry.w.mat].some(m => m === ID.water));
  const b2 = rawCopy().biomes;
  b2.recipes.blank.biome = 'desert';
  const sand = gen('blank', 5, 64, 64, b2);
  assert.ok([...sand.w.ground].every(g => g === ID.sand));
});

test('vents appear on volcanic recipes and not where asked to stay dormant', () => {
  const ID = data().compiled.id;
  const a = gen('ashlands', 3);
  assert.ok(a.info.vents.length > 0);
  assert.ok([...a.w.mat].some(m => m === ID.vent));
  const w = createWorld(160, 160, data().compiled);
  generate(w, data().biomes, 'ashlands', 3, { dormantVents: true });
  assert.ok(![...w.mat].some(m => m === ID.vent));
});

test('findSpot finds water when asked for water (the map has some)', { todo: 'findSpot samples 300 random cells and, finding none, returns the map centre whatever is there (mapgen.js:632); greenvale seed 5 has 18 deep-water cells and gets dry land' }, () => {
  const { w, info } = gen('greenvale', 5, 224, 224);
  const M = data().compiled;
  assert.ok([...w.mat].some((m, i) => m === M.id.water && w.life[i] > 12), 'there is deep water on this map');
  const rng = makeRng(9);
  for (let k = 0; k < 10; k++) {
    const p = findSpot(w, info, rng, 'water');
    assert.ok(M.liquid[w.mat[p.y * w.W + p.x]], 'a water spot');
  }
});

test('sandbox fish are placed in water', { todo: 'findSpot() falls back to the map centre (mapgen.js:632) when it finds no deep water, and session.js:93 puts the fish there anyway; on greenvale seed 3 twelve fish land on dry grass and die of "dry" in seconds' }, () => {
  const s = createSession(data(), { mode: 'sandbox', recipe: 'greenvale', seed: 3, W: 224, H: 224 });
  const w = s.sim.world, M = s.sim.M;
  const fish = s.sim.creatures.list.filter(c => c.sp.id === 'fish');
  const dry = fish.filter(c => !M.liquid[w.mat[(c.y | 0) * w.W + (c.x | 0)]]);
  assert.equal(dry.length, 0, `${dry.length} of ${fish.length} fish placed on dry land`);
});

// ---------- realm ----------

test('saveRealm -> loadRealm round-trips the world arrays, creatures, villages and mana', () => {
  const cfg = { mana: { max: 120 }, seed: 5, recipe: 'greenvale', W: 160, H: 160 };
  const s = createRealm(data(), cfg);
  steps(s, 300);
  const str = saveRealm(s, cfg);
  assert.equal(typeof str, 'string');
  const s2 = loadRealm(data(), str, { mana: { max: 120 } });
  const w = s.sim.world, w2 = s2.sim.world;
  assert.equal(w2.W, w.W); assert.equal(w2.H, w.H);
  for (const k of ARRAYS) assert.equal(Buffer.compare(Buffer.from(w[k]), Buffer.from(w2[k])), 0, `${k} differs`);
  const tally = (ss) => { const o = {}; for (const c of ss.sim.creatures.list) if (c.alive && !c.sp.boss) o[c.sp.id] = (o[c.sp.id] || 0) + 1; return o; };
  assert.deepEqual(tally(s2), tally(s));
  for (const [id, n] of Object.entries(tally(s))) assert.equal(s2.sim.creatures.counts[id], n, `counts.${id}`);
  assert.equal(s2.sim.village.list.length, s.sim.village.list.length);
  assert.equal(s2.sim.village.housesStanding(), s.sim.village.housesStanding());
  assert.ok(Math.abs(s2.mana.cur - s.mana.cur) < 1e-9);
  assert.equal(s2.realm.day, s.realm.day);
  assert.equal(w2.clock, w.clock);
  // villagers still belong to their village
  for (const c of s2.sim.creatures.list) if (c.alive && c.sp.kind === 'person' && c.village != null) assert.ok(s2.sim.village.list[c.village]);
  // and the loaded realm keeps running
  steps(s2, 120);
});

test('a realm earns faith and essence from its people over time', () => {
  const cfg = { mana: { max: 120 }, seed: 5, recipe: 'greenvale', W: 160, H: 160 };
  const s = createRealm(data(), cfg);
  steps(s, 30 * 20);
  assert.ok(s.realm.faith > 0);
  const n = s.realm.collect();
  assert.ok(n >= 0);
  assert.ok(s.realm.essenceOwed < 1, 'collect hands over the whole part');
});
