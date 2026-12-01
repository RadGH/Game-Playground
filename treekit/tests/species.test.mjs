// Tree Kit — the species data is read (rule 32: move each knob to an odd value and the built tree changes), the same
// seed always grows the same tree, the file stays tidy, and a game's colliders are the trunks it draws (rule 22).
//   node --test treekit/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { DATA, SPECIES, KNOBS, knobsFor, setKnob, getKnob, formatSpecies, rowOf, gameKinds, SPECIES_FILE } = await import('../js/species.js');
const { buildStoryTree, storyPlan } = await import('../js/build.js');
const { measureKinds, measureTree, MEASURE_SEED } = await import('../js/measure.js');

// a stand-in for the painted tuft atlas: four rows (leaf, needle, autumn, blossom — js/tufts.js TUFT_KINDS) of four looks
const ROW = { leaf: 0, needle: 1, autumn: 2, blossom: 3 };
const atlas = { cell: (k, i) => ({ u0: i * 0.25, v0: (ROW[k] ?? 0) * 0.25, u1: i * 0.25 + 0.25, v1: (ROW[k] ?? 0) * 0.25 + 0.25 }) };
const hashOf = t => {
  const h = crypto.createHash('sha1');
  for (const g of [t.bark, t.foliage, t.tufts]) if (g) for (const [k, a] of Object.entries(g.attributes)) { h.update(k); h.update(Buffer.from(a.array.buffer)); }
  h.update(String(t.barkPicture));   // bark.picture: which shared bark material draws the trunk
  return h.digest('hex');
};
const build = (sp, o = {}) => buildStoryTree('x', { seed: 11, lod: 0, tufts: atlas, species: sp, ...o });
/** an odd value inside the knob's range, different from the current one */
function odd(k, cur) {
  if (k.kind === 'b') return !cur;
  if (k.kind === 's') return k.of.find(v => v !== cur);
  if (k.kind === 'c') return cur.map((v, i) => Math.min(k.max, Math.max(k.min, +(v * [0.61, 1.37, 0.83][i]).toFixed(2))));
  const span = k.max - k.min;
  let v = cur + span * 0.23;
  if (v > k.max) v = cur - span * 0.23;
  if (k.kind === 'i') v = Math.round(v) === cur ? cur + (cur + 1 <= k.max ? 1 : -1) : Math.round(v);
  return Math.min(k.max, Math.max(k.min, v));
}

test('every knob of every species changes the built tree (no knob without a reader)', () => {
  const dead = [];
  for (const [id, sp0] of Object.entries(SPECIES)) {
    for (const k of knobsFor(sp0)) {
      const sp = structuredClone(sp0);
      if (k.path.startsWith('roots.') && k.path !== 'roots.count') setKnob(sp, 'roots.count', 4);   // roots need roots
      if (k.path.startsWith('branches.') && k.path !== 'branches.count' && sp.branches.count === 0) setKnob(sp, 'branches.count', 2);
      // a trunk so short that its whole root flare (the lowest 16%) is under the ground shows no flare: since the
      // Elder grove root fix (2026-11-30) nothing buried is drawn wider than the trunk where it meets the grass
      if (k.path === 'trunk.flare') { const c = storyPlan('x', 11, sp).trunk?.ctrl; if (c && c[0].y + 0.16 * (c[c.length - 1].y - c[0].y) < 0) continue; }
      const before = hashOf(build(sp));
      setKnob(sp, k.path, odd(k, getKnob(sp, k.path)));
      if (hashOf(build(sp)) === before) dead.push(`${id} ${k.path}`);
    }
  }
  assert.deepEqual(dead, [], `knobs that change nothing: ${dead.join(', ')}`);
});

test('every knob in the list is offered by at least one species, and each has a label and a range', () => {
  for (const k of KNOBS) {
    assert.ok(k.label && k.part, k.path);
    if (k.kind === 'n' || k.kind === 'i' || k.kind === 'c') assert.ok(k.max > k.min && k.step > 0, k.path);
    assert.ok(Object.values(SPECIES).some(sp => knobsFor(sp).includes(k)), `${k.path} is offered by no tree`);
  }
});

test('setKnob clamps to the range, rounds to the step, refuses unknown knobs and bad values', () => {
  const sp = structuredClone(SPECIES.oak);
  assert.equal(setKnob(sp, 'trunk.radius', 99), 4);
  assert.equal(setKnob(sp, 'trunk.radius', 1.3012), 1.3);
  assert.equal(setKnob(sp, 'roots.count', 3.6), 4);
  assert.deepEqual(setKnob(sp, 'leaves.tint', '0.9 1.2 0.5'), [0.9, 1.2, 0.5]);
  assert.throws(() => setKnob(sp, 'trunk.colour', 1), /no knob/);
  assert.throws(() => setKnob(sp, 'trunk.radius', 'thick'), /number/);
  assert.throws(() => setKnob(sp, 'leaves.picture', 'plaid'), /one of/);
  assert.notEqual(rowOf(sp).rB, rowOf(SPECIES.oak).rB, 'the builder row follows the change');
});

test('the same seed grows the same tree; another seed a different one; detail levels share one plan', () => {
  for (const id of ['oak', 'spruce', 'willow', 'dead_pine', 'palm_fan']) {
    assert.equal(hashOf(build(SPECIES[id])), hashOf(build(structuredClone(SPECIES[id]))), `${id} twice`);
    assert.notEqual(hashOf(build(SPECIES[id])), hashOf(build(SPECIES[id], { seed: 12 })), `${id} seed 12`);
    const a = storyPlan(id, 5), b = storyPlan(id, 5);
    assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
  }
});

test('roots: adding them moves nothing else (their own random numbers) and they reach the ground', () => {
  const sp = structuredClone(SPECIES.oak), plain = storyPlan('oak', 11, sp);
  setKnob(sp, 'roots.count', 5);
  const rooted = storyPlan('oak', 11, sp);
  assert.equal(rooted.roots.length, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(rooted.clumps)), JSON.parse(JSON.stringify(plain.clumps)));
  const t = build(sp); let low = Infinity;
  const p = t.bark.getAttribute('position').array; for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]);
  assert.ok(low < 0, 'a root dives under the ground line');
});

test('the file on disk is in its tidy one-line-per-part form, and formatting round-trips', () => {
  const text = fs.readFileSync(SPECIES_FILE, 'utf8');
  assert.equal(text, formatSpecies(JSON.parse(text)), 'species.json was hand-edited out of shape: node -e "…formatSpecies" or save from the page');
  assert.deepEqual(JSON.parse(formatSpecies(DATA)), JSON.parse(text));
});

test('colliders = drawn trunks: the saved game sizes are the measured ones, for every look and detail level', () => {
  const m = measureKinds(DATA);
  for (const [id, row] of Object.entries(DATA.oathwild.trees)) {
    assert.equal(row.trunk, m[id].trunk, `${id} trunk ${row.trunk} but the drawn tree measures ${m[id].trunk} — run node treekit/tools/measure.mjs`);
    assert.equal(row.crown, m[id].crown, `${id} crown`);
    for (const seed of [11, 48]) for (const lod of [0, 1, 2]) {
      const v = measureTree(SPECIES[row.tree], row.height, { seed, lod });
      assert.ok(Math.abs(v.trunk - row.trunk) / row.trunk < 0.08, `${id} seed ${seed} lod ${lod}: trunk ${v.trunk} vs collider ${row.trunk}`);
    }
  }
});

test('the measured trunk is the trunk in the mesh: bark vertices 1 m up sit at the collider radius', () => {
  for (const [id, row] of Object.entries(DATA.oathwild.trees)) {
    if (row.small && row.height < 9) continue;   // a 7 m yard tree's ring 1 m up is still in its root flare (a few cm either way)
    // roots off: they rise round the foot (ancient oak, round 3) and are their own random numbers, so the trunk is the same
    const sp = structuredClone(SPECIES[row.tree]); if (sp.roots) sp.roots.count = 0;
    const t = buildStoryTree(row.tree, { seed: MEASURE_SEED, lod: 0, tufts: atlas, species: sp });
    const t0 = buildStoryTree(row.tree, { seed: MEASURE_SEED, lod: 0, tufts: atlas });
    const k = row.height / t0.height, p = t.bark.getAttribute('position').array;
    const ring = [];
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] * k - 1) < (row.small ? 0.45 : 0.7) && Math.hypot(p[i], p[i + 2]) * k < row.trunk * 1.8) ring.push([p[i] * k, p[i + 2] * k]);
    assert.ok(ring.length >= 5, `${id}: ${ring.length} trunk vertices near 1 m`);
    const cx = ring.reduce((s, v) => s + v[0], 0) / ring.length, cz = ring.reduce((s, v) => s + v[1], 0) / ring.length;
    const r = ring.reduce((s, v) => s + Math.hypot(v[0] - cx, v[1] - cz), 0) / ring.length;
    assert.ok(Math.abs(r - row.trunk) / row.trunk < 0.2, `${id}: mesh radius ${r.toFixed(2)} m vs collider ${row.trunk} m`);
  }
});

test("Oathwild's scatter reads its tree sizes from this file (one source)", async () => {
  const { TREE_SPECIES, UNDERSTORY_SPECIES } = await import('../../prototypes/oathwild/js/world/scatter.js');
  const G = gameKinds('oathwild');
  assert.deepEqual(Object.keys(TREE_SPECIES), Object.keys(DATA.oathwild.trees));
  for (const [id, r] of Object.entries(DATA.oathwild.trees)) {
    assert.equal(TREE_SPECIES[id].trunk, r.trunk); assert.equal(TREE_SPECIES[id].crown, r.crown); assert.equal(TREE_SPECIES[id].h, r.height); assert.equal(TREE_SPECIES[id].story, r.tree);
  }
  assert.deepEqual(UNDERSTORY_SPECIES, G.understory);
  for (const r of Object.values({ ...DATA.oathwild.trees, ...DATA.oathwild.understory })) assert.ok(SPECIES[r.tree], `${r.tree} is a species`);
});

test('big trees with big leaves (rule 74): game trees are 8x+ a person (most 10x+) and a leaf tuft is sized for the drawn tree', () => {
  for (const [id, row] of Object.entries(DATA.oathwild.trees)) {
    if (/dead/.test(id)) continue;
    // fruit, blossom and yew trees are the marked small class (Tree Kit round 3, owner asked for apple trees): 3.3x+ a person
    assert.ok(row.height >= (row.small ? 3.3 : 8) * 1.8, `${id} ${row.height} m`);   // Oathwild tests/world/trees.test.mjs: 5% shortest ≥ 8×, median 10-17×
    const t = buildStoryTree(row.tree, { seed: 11, lod: 1, tufts: atlas });
    const k = row.height / t.height, s = t.tufts.getAttribute('aSize').array;
    const across = 2 * s.reduce((a, b) => a + b, 0) / s.length * k;        // aSize is half a tuft's width
    assert.ok(across > 1.2, `${id}: a leaf tuft is ${across.toFixed(2)} m across as drawn`);
  }
});

test('every built tree carries its wind numbers (height, gale bend by stiffness, sway speed, flutter)', () => {
  const t = build(SPECIES.birch), u = build(SPECIES.ancient_oak);
  for (const g of [t.bark, t.tufts]) assert.equal(g.getAttribute('aSway').count, g.getAttribute('position').count);
  const a = t.bark.getAttribute('aSway').array, b = u.bark.getAttribute('aSway').array;
  assert.ok(Math.abs(a[0] - t.height) < 1e-4);
  assert.ok(a[1] > b[1] * 2, 'a birch bends far more than an ancient oak');
  assert.ok(a[2] > b[2] * 2, 'and sways faster');
});

test('each tree wears its own bark picture (owner 2026-11-29): birches birch, oaks oak, dead trees dead, pines pine', async () => {
  const { BARK_PICTURES } = await import('../js/materials.js').catch(() => ({ BARK_PICTURES: ['pine', 'oak', 'birch', 'dead'] }));
  for (const [id, sp] of Object.entries(SPECIES)) assert.ok(BARK_PICTURES.includes(sp.bark.picture), `${id}: ${sp.bark.picture}`);
  const want = { birch: 'birch', silver_birch: 'birch', oak: 'oak', ancient_oak: 'oak', gnarled_oak: 'oak', dead_snag: 'dead', dead_pine: 'dead', pine: 'pine', spruce: 'pine', fir: 'pine' };
  for (const [id, pic] of Object.entries(want)) assert.equal(SPECIES[id].bark.picture, pic, id);
  // the builder hands the picture to the drawer with the tree (one shared material per picture: js/materials.js barkFor)
  for (const id of Object.keys(want)) assert.equal(buildStoryTree(id, { seed: 11, lod: 2, tufts: atlas }).barkPicture, want[id]);
});
