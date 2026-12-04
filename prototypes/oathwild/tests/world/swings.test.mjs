// Basic-attack swing looks (owner report #138, 2026-11-26): every weapon the game can drop maps to a swing kind with a
// trail (or a bow's release / a wand's own caster attack), every trail follows a path measured from its real clip
// (tools/measure-swings.mjs) and runs the way that clip's blade moves, and the looks are textured, light-free and
// cheaper on Low.
//   node --test prototypes/oathwild/tests/world/swings.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);

const { weaponKind } = await import('../../js/client/render/swings.js');
const { pose } = await import('../../js/client/render/moves.js');
const { bootRules } = await import('../../js/rules/boot.js');
const data = JSON.parse(readFileSync(new URL('../../data/swing-visuals.json', import.meta.url), 'utf8'));
// Oathwild's mapping with the kit's visuals under it, as the game loads them (K10)
const { mergeVisuals } = await import('../../../../avatar-3d/spellkit/js/visuals-data.js');
const spells = mergeVisuals(JSON.parse(readFileSync(new URL('../../../../avatar-3d/spellkit/data/visuals.json', import.meta.url), 'utf8')), JSON.parse(readFileSync(new URL('../../data/spell-visuals.json', import.meta.url), 'utf8')));
const TEX = new URL('../../../../avatar-3d/spellkit/textures/', import.meta.url);
const rules = await bootRules({ seed: 1 });

test('every weapon base in the game maps to a swing kind that draws something', () => {
  const seen = new Set();
  for (const [key, b] of Object.entries(rules.data.items.weaponBases)) {
    const gear = { weapon: { b: key, s: b.subtype, c: b.weaponCategory, two: !!b.twoHanded } };
    const kind = weaponKind(data, gear), K = data.kinds[kind];
    assert.ok(K, `${key} (${b.subtype}) -> ${kind} has a kinds row`);
    seen.add(kind);
    if (b.weaponCategory === 'magic') { assert.equal(kind, 'caster', `${key}: a magic weapon draws its own caster attack`); continue; }
    if (kind === 'plain') continue;   // old look until its trail passes the in-game check (data.parked)
    assert.ok(K.visual || K.release, `${key} -> ${kind} draws a trail or a release flash`);
    assert.ok(K.hit && data.visuals[K.hit]?.impact?.length, `${key} -> ${kind} has a contact burst`);
  }
  seen.add(weaponKind(data, {}));
  // nothing in the table that no weapon ever reaches (lessons: no dead data)
  for (const k of Object.keys(data.kinds)) assert.ok(seen.has(k), `kind ${k} is reached by some weapon`);
  for (const [s, k] of Object.entries(data.weapons)) assert.ok(data.kinds[k], `weapons.${s} -> ${k} exists`);
});

test('kinds whose animation differs get their own look; the clip and the move exist', () => {
  const trails = new Map();
  for (const [id, K] of Object.entries(data.kinds)) {
    if (id === 'caster' || id === 'plain') continue;
    if (K.visual) { assert.ok(data.visuals[K.visual]?.sweep?.some(l => l.type === 'sweep'), `${id}: ${K.visual} has a sweep ribbon`); trails.set(id, K.visual); }
    if (K.move) assert.notDeepEqual(pose(K.move, 0.6), pose('nothing', 0.6), `${id}: move ${K.move} moves the body`);
    assert.ok(K.clip, `${id} names its clip`);
  }
  // kinds with a different animation (clip, speed or move) never share a trail with another animation
  const animOf = new Map();
  for (const [id, v] of trails) { const K = data.kinds[id], a = `${K.clip}|${K.speed}|${K.move}`; if (!animOf.has(v)) animOf.set(v, new Set()); animOf.get(v).add(a.replace('Punch_Jab', 'Punch_Cross')); }
  for (const [v, set] of animOf) assert.equal(set.size, 1, `${v} is used by one animation only (${[...set].join(', ')})`);
  const looks = new Set(trails.values());
  assert.ok(looks.size >= 2, `the shipped kinds have their own looks (${looks.size})`);
});

test('every trail follows a path measured from its clip, and runs the way the blade moves', () => {
  const all = { ...data.kinds, ...Object.fromEntries(Object.entries(data.parked).filter(([k]) => k !== '_doc')) };
  for (const [id, K] of Object.entries(all)) {
    if (!K.visual) continue;
    assert.ok(K.speed === 1, `${id}: clip speed 1 (any other speed broke the match in swing-shots)`);
    assert.ok(Array.isArray(K.path) && K.path.length >= 4, `${id}: measured path (run tools/measure-swings.mjs)`);
    for (let i = 1; i < K.path.length; i++) assert.ok(K.path[i][0] > K.path[i - 1][0], `${id}: path times rise`);
    assert.ok(K.contact >= K.path[0][0] && K.contact <= K.path[K.path.length - 1][0], `${id}: the contact moment is inside the stroke`);
    assert.ok(K.path[0][0] > 0.02, `${id}: the stroke starts when the clip's blade moves, not at a fixed 0`);
  }
  // the shared sword clip: high over the RIGHT shoulder (the body's -x) down across the front to the LEFT hip (+x)
  for (const id of ['one_hand', 'blunt', 'two_hand', 'dagger', 'spear']) {
    const P = all[id].path, tip = q => [q[1] + q[4] * 0.9, q[2] + q[5] * 0.9, q[3] + q[6] * 0.9];
    const a = tip(P[0]), b = tip(P[P.length - 1]);
    assert.ok(a[1] > b[1] + 0.5, `${id}: the stroke falls (${a[1].toFixed(2)} -> ${b[1].toFixed(2)})`);
    assert.ok(a[0] < b[0] - 0.5, `${id}: right to left across the body (${a[0].toFixed(2)} -> ${b[0].toFixed(2)})`);
  }
  // a cross punches with the right hand, a jab with the left; both go FORWARD (+z)
  for (const id of ['fist', 'fist_jab']) {
    const P = all[id].path;
    assert.ok(P[P.length - 1][3] > P[0][3] + 0.15 || Math.max(...P.map(q => q[3])) > P[0][3] + 0.2, `${id}: the fist goes forward`);
  }
});

test('the looks are textured, light-free and cheaper on Low; monsters get a plain and a special slash', () => {
  for (const [vid, V] of Object.entries(data.visuals)) {
    assert.ok(!spells.visuals[vid], `${vid} does not overwrite a spell visual`);
    const layers = [...(V.sweep || []), ...(V.impact || [])];
    assert.ok(layers.length, `${vid} draws layers`);
    for (const L of layers) {
      assert.notEqual(L.type, 'light', `${vid}: no lights in a swing (too frequent for the pooled lights)`);
      for (const t of [L.tex, ...(L.texs || [])].filter(Boolean)) assert.ok(existsSync(new URL(`${t}.webp`, TEX)), `${vid}: texture ${t} exists`);
      if (L.type === 'sweep' || L.type === 'emitter') assert.ok(L.tex || L.texs, `${vid}: ${L.type} layer is textured`);
    }
    const high = layers.filter(L => L.quality === 'high').length, all = layers.length;
    if (all >= 4) assert.ok(high >= 1 && high < all, `${vid}: Low skips some layers but keeps most (${high} of ${all} high-only)`);
  }
  for (const m of ['plain', 'special']) {
    const M = data.monsters[m];
    assert.ok(data.visuals[M.visual]?.sweep?.length && data.visuals[M.hit]?.impact?.length, `monster ${m} blow has a slash and a hit`);
  }
  const count = v => (data.visuals[v].impact || []).reduce((n, L) => n + (L.burst || 0), 0);
  assert.ok(count('monster_heavy') > count('monster_claw') * 1.8, 'a special blow is clearly bigger than a plain one');
  const cleave = spells.visuals.cleave_arc.impact.reduce((n, L) => n + (L.burst || 0), 0);
  for (const v of ['swing_steel', 'swing_heavy', 'swing_fist']) assert.ok(count(v) < cleave * 0.5, `${v} is lighter than Cleave (${count(v)} vs ${cleave})`);
});
