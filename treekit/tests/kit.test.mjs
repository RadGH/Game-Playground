// Tree Kit — the door for any game (js/kit.js, README "Use it in another game"): what it promises, that it reaches into
// no game, that the three qualities really get cheaper, and the round-2 looks as numbers (spreading crowns, no bare
// pole above a conifer, every tree its own shade). The browser side (makeTree / makeForest drawing) is checked by
// tests/example-shots.mjs.
//   node --test treekit/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const kit = await import('../js/kit.js');
const { QUALITY, speciesList, buildStoryTree, storyPlan, groupTrees, treeTint, SPECIES } = kit;
const atlas = { cell: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }) };
const tris = t => Object.values(t.tris).reduce((a, b) => a + b, 0);
const JS = new URL('../js/', import.meta.url);

test('kit.js offers everything the README promises', () => {
  for (const name of ['makeTree', 'makeTreeLOD', 'makeForest', 'preloadTrees', 'speciesList', 'treeTint', 'createWind', 'WIND_PRESETS',
    'WEATHER_WIND', 'applyTreeWind', 'WIND_GLSL', 'buildStoryTree', 'storyPlan', 'tuftAtlas', 'treeMaterials', 'groupTrees', 'SPECIES', 'gameKinds'])
    assert.ok(kit[name] !== undefined, `kit.js exports ${name}`);
  assert.deepEqual(Object.keys(QUALITY), ['high', 'medium', 'low']);
  assert.deepEqual(Object.values(QUALITY).map(q => q.lod), [0, 1, 2]);
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /## Use it in another game/);
  for (const name of ['makeTree', 'makeForest', 'makeTreeLOD', 'treeTint']) assert.ok(readme.includes(name), `README explains ${name}`);
});

test('the kit reaches into no game (any game can import it)', () => {
  for (const f of fs.readdirSync(JS).filter(f => f.endsWith('.js'))) {
    const src = fs.readFileSync(new URL(f, JS), 'utf8');
    for (const m of src.matchAll(/^\s*(?:import|export)[^'"]*from\s*['"]([^'"]+)['"]/gm))
      assert.ok(!/prototypes\//.test(m[1]), `${f} imports ${m[1]} — a game's file`);
  }
});

test('speciesList lists every tree, the new ones too', () => {
  const ids = speciesList().map(r => r.id);
  assert.deepEqual(ids.sort(), Object.keys(SPECIES).sort());
  for (const id of ['autumn_maple', 'gnarled_oak', 'blossom_tree', 'poplar', 'cedar']) assert.ok(ids.includes(id), id);
  for (const r of speciesList()) assert.ok(r.label && r.form && r.height > 0, r.id);
});

test('each quality is cheaper than the one above it, for every tree', () => {
  for (const { id } of speciesList()) {
    const [h, m, l] = [0, 1, 2].map(lod => tris(buildStoryTree(id, { seed: 11, lod, tufts: atlas })));
    assert.ok(h > m && m > l, `${id}: High ${h} > Medium ${m} > Low ${l}`);
  }
});

test('a 200-tree wood: Low draws fewer than Medium, and Medium / Low stay within the round-1 budget', () => {
  const mix = ['oak', 'birch', 'pine', 'spruce', 'beech', 'oak', 'ancient_oak'];
  let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const list = Array.from({ length: 200 }, (_, i) => ({ id: mix[i % mix.length], x: rnd() * 220 - 110, z: rnd() * 220 - 110 }));
  const cost = q => {
    let draws = 0, t = 0;
    for (const [k, items] of groupTrees(list, { looks: QUALITY[q].looks })) {
      const [, id, look] = k.split('|'), b = buildStoryTree(id, { seed: 11 + look * 37, lod: QUALITY[q].lod, tufts: atlas });
      draws += [b.bark, b.foliage, b.tufts].filter(Boolean).length; t += tris(b) * items.length;
    }
    return { draws, t };
  };
  const m = cost('medium'), l = cost('low');
  assert.ok(l.draws < m.draws, `Low ${l.draws} draws < Medium ${m.draws}`);
  // the same wood cost 111k (Medium) and 59k (Low) triangles before the round-2 crowns: phones must not pay more
  assert.ok(m.t <= 111000 * 1.03, `Medium ${m.t} triangles`);
  assert.ok(l.t <= 59000 * 1.03, `Low ${l.t} triangles`);
});

test('a spreading crown (crown.spread) reaches further out (never higher), with a limb to each new clump', () => {
  const oak = structuredClone(SPECIES.oak), ball = structuredClone(SPECIES.oak);
  oak.branches.forks = 0; ball.branches.forks = 0;   // the old ball crown (forked crowns: the next test)
  oak.crown.spread = 0.6;
  ball.crown.spread = 0;
  const a = storyPlan('x', 11, oak), b = storyPlan('x', 11, ball);
  const low = p => Math.min(...p.clumps.map(c => c.c.y - c.r)), wide = p => Math.max(...p.clumps.map(c => Math.hypot(c.c.x, c.c.z) + c.r));
  assert.ok(low(a) <= low(b) + 0.01, `lowest leaves ${low(a).toFixed(2)} vs ball ${low(b).toFixed(2)}`);
  assert.ok(wide(a) > wide(b), 'reaches further out');
  assert.equal(a.limbs.length - b.limbs.length, a.clumps.length - b.clumps.length, 'one limb per skirt clump');
});

test('a forked crown (branches.forks): the trunk splits into that many thick limbs, each carrying its own leaf mass', () => {
  for (const [id, n] of [['oak', 3], ['ancient_oak', 5]]) {
    const p = storyPlan(id, 11);
    assert.equal(p.limbs.filter(l => l.fork).length, n, id + ' forks');
    for (const [i, l] of p.limbs.entries()) if (l.fork) assert.ok(p.clumps.some(c => c.limb === i), id + ': every fork ends in a clump');
    const top = p.trunk.ctrl[4].y, lowest = Math.min(...p.clumps.filter(c => !c.skirt).map(c => c.c.y - c.r));
    assert.ok(lowest > top - p.h * 0.05, id + ': the limbs show between the split and the leaves');
  }
});

test('no bare pole above a conifer: the trunk ends inside its needles', () => {
  for (const id of ['pine', 'spruce', 'fir', 'cedar']) for (const lod of [0, 1, 2]) {
    const t = buildStoryTree(id, { seed: 11, lod, tufts: atlas });
    const trunkTop = t.plan.trunk.ctrl[t.plan.trunk.ctrl.length - 1].y;
    assert.ok(t.tufts.userData.top >= trunkTop, `${id} lod ${lod}: needles reach ${t.tufts.userData.top.toFixed(2)}, trunk ${trunkTop.toFixed(2)}`);
  }
});

test('every clump its own shade (leaves.vary), and every tree in a wood its own (treeTint)', () => {
  const t = buildStoryTree('oak', { seed: 11, lod: 1, tufts: atlas });
  const shades = new Set(t.plan.clumps.map(c => c.tk.map(v => v.toFixed(3)).join()));
  assert.equal(shades.size, t.plan.clumps.length, 'no two clumps the same shade');
  const flat = structuredClone(SPECIES.oak); flat.leaves.vary = 0;
  assert.ok(storyPlan('x', 11, flat).clumps.every(c => c.tk.every(v => v === 1)), 'vary 0 = one shade');
  assert.deepEqual(treeTint(12.5, -40), treeTint(12.5, -40), 'same spot, same shade');
  assert.notDeepEqual(treeTint(12.5, -40), treeTint(80, 3));
  for (let i = 0; i < 50; i++) for (const v of treeTint(i * 7.3, i * -3.1)) assert.ok(v > 0.75 && v < 1.3, `shade ${v}`);
  assert.deepEqual(treeTint(5, 5, 0), [1, 1, 1]);
});

test('bareWinter (opt-in): an oak drops its last dead leaves in winter; without it the kit keeps them; summer is untouched', () => {
  const leaves = o => (o.foliage ? o.foliage.getAttribute('position').count : 0) + (o.tufts ? o.tufts.getAttribute('position').count : 0);
  const keep = buildStoryTree('oak', { seed: 3, season: 'winter' }), bare = buildStoryTree('oak', { seed: 3, season: 'winter', bareWinter: true });
  assert.ok(leaves(keep) > 0, 'by default an oak keeps a few dead leaves');
  assert.equal(leaves(bare), 0, 'bareWinter: none');
  assert.equal(leaves(buildStoryTree('oak', { seed: 3, season: 'summer', bareWinter: true })), leaves(buildStoryTree('oak', { seed: 3, season: 'summer' })), 'summer unchanged');
  assert.equal(leaves(buildStoryTree('spruce', { seed: 3, season: 'winter', bareWinter: true })), leaves(buildStoryTree('spruce', { seed: 3, season: 'winter' })), 'evergreens keep their needles');
});
