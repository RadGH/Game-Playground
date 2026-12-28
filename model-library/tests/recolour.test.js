// The shared recolour hook (js/recolour.js) and its named variants (data/recolours.json): the maths moves the hue and
// keeps light and shade, never makes new black (painter's rule), every variant's base body exists, Deepmark's mirrored
// rows stay equal to Deepmark's own data, and the hook patches a body's own copies of its materials.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { recolourRgb, fullSpec, hexHsl, checkSpec, recolourBody, recolourOf, useRecolours, variant, specOf } from '../js/recolour.js';

const root = new URL('../', import.meta.url);
const json = p => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const table = json('data/recolours.json');
const models = json('data/models.json').models;
const owMonsters = json('../prototypes/oathwild/data/monsters.json').monsters;
const deepmark = json('../prototypes/deepmark/data/bosses.json').monsters;
const hsv = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return { s: mx ? (mx - mn) / mx : 0, v: mx }; };
const hueOf = ([r, g, b]) => hexHsl('#' + [r, g, b].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')).h;

test('the maths: hue moves to the spec, brightness is kept, mix 0 changes nothing', () => {
  const spec = { hue: '#1f8f84', mix: 1, sat: 1, val: 1 };
  for (const c of [[0.5, 0.25, 0.1], [0.8, 0.6, 0.2], [0.3, 0.1, 0.4]]) {
    const o = recolourRgb(c, spec);
    assert.ok(Math.abs(hsv(o).v - hsv(c).v) < 1e-9, 'brightness kept');
    assert.ok(Math.abs(hueOf(o) - hexHsl('#1f8f84').h) < 0.01, `hue moved (${hueOf(o)})`);
  }
  assert.deepEqual(recolourRgb([0.5, 0.25, 0.1], { hue: '#1f8f84', mix: 0 }), [0.5, 0.25, 0.1]);
  // defaults: the same numbers the old Deepmark hook used (mix 0.9, sat/val 1, grey floor from the hue's saturation)
  const d = fullSpec({ hue: '#1f8f84' }), h = hexHsl('#1f8f84');
  assert.equal(d.mix, 0.9); assert.equal(d.sat, 1); assert.equal(d.val, 1); assert.equal(d.satFloor, Math.min(0.55, h.s * 0.6));
  assert.equal(d.lift, 0, 'lift is opt-in: Deepmark draws as before');
});

test('painter\'s rule: a dark recolour never makes new black; lift turns dark into a deep colour', () => {
  const dim = { hue: '#4a86c8', mix: 1, val: 0.6 };
  const o = recolourRgb([0.06, 0.05, 0.05], dim);
  assert.ok(hsv(o).v >= 0.06 - 1e-9, 'a dark pixel stays at least as bright as it was under the floor');
  const lifted = recolourRgb([0.01, 0.01, 0.01], { hue: '#4a86c8', mix: 1, lift: 0.12 });
  assert.ok(hsv(lifted).v >= 0.12 - 1e-9 && hsv(lifted).s > 0.2, `black became deep blue (${lifted.map(x => x.toFixed(2))})`);
  assert.ok(checkSpec({ hue: '#050505' }).length, 'a black hue is refused');
  assert.ok(checkSpec({ hue: '#4a86c8', val: 0.2 }).length, 'crushing brightness is refused');
  assert.ok(checkSpec({ hue: '#4a86c8', valFloor: 0 }).length, 'turning the floor off is refused');
});

test('every named variant: a real base body, a name, and a spec that passes the painter\'s rule', () => {
  const ids = Object.keys(table.variants);
  assert.ok(ids.length >= 15, `${ids.length} variants`);
  for (const [id, v] of Object.entries(table.variants)) {
    assert.ok(/^[a-z][a-z-]*$/.test(id), `${id}: kebab id`);
    assert.ok(v.name && !/_/.test(v.name), `${id}: a display name`);
    assert.ok(!!v.monster !== !!v.model, `${id}: one base (monster or model)`);
    if (v.monster) assert.ok(owMonsters[v.monster], `${id}: Oathwild monster ${v.monster} exists`);
    if (v.model) {
      const m = models.find(x => x.id === v.model);
      assert.ok(m?.status === 'ready' && existsSync(new URL(`models/${v.model}.glb`, root)), `${id}: Model Library ${v.model} is built`);
    }
    assert.deepEqual(checkSpec(v.recolour), [], `${id}: ${checkSpec(v.recolour).join('; ')}`);
  }
});

test('Deepmark\'s mirrored rows stay equal to Deepmark\'s own data (and every Deepmark recolour is in the table)', () => {
  const mirrored = new Set();
  for (const [id, v] of Object.entries(table.variants)) {
    if (!v.from?.startsWith('deepmark:')) continue;
    const key = v.from.slice(9), row = deepmark[key];
    assert.ok(row?.recolour, `${id}: Deepmark row ${key}`);
    const { _doc, ...spec } = row.recolour;
    assert.deepEqual(v.recolour, spec, `${id}: same colours as Deepmark's ${key}`);
    if (row.of && !deepmark[row.of]) assert.equal(v.monster, row.of, `${id}: same base`); // an `of` naming another Deepmark row (D13 crowned bosses): that row's body
    mirrored.add(key);
  }
  for (const [k, row] of Object.entries(deepmark)) if (row?.recolour) assert.ok(mirrored.has(k), `Deepmark's ${k} is in the shared table`);
});

test('variant names resolve: specOf, variant, recolourOf with a string', () => {
  useRecolours(table);
  assert.equal(variant('rime-wolf').monster, 'vale_wolf');
  assert.equal(specOf('frost-goblin').hue, table.variants['frost-goblin'].recolour.hue);
  const rules = { data: { monsters: { monsters: { a: { recolour: 'snow-bear' }, b: { recolour: { hue: '#123456' } }, c: {} } } } };
  assert.equal(recolourOf(rules, 'a').hue, table.variants['snow-bear'].recolour.hue);
  assert.equal(recolourOf(rules, 'b').hue, '#123456');
  assert.equal(recolourOf(rules, 'c'), null); assert.equal(recolourOf(rules, null), null);
  useRecolours(null);
});

// a body made of stand-in meshes (the hook needs only traverse, materials with colour, clone and the compile hook)
const mat = name => ({ name, color: {}, userData: {}, clone() { return mat(name); } });
const mesh = (name, material) => ({ isMesh: true, name, material, userData: {} });
const body = list => ({ traverse(f) { for (const m of list) f(m); } });

test('the hook: patches its own copies once, leaves shared materials alone, keeps parts on request', () => {
  const shared = mat('skin'), eye = mat('eye_glow');
  const a = mesh('Body', shared), b = mesh('Eyes', eye), outline = mesh('Outline', mat('x')); outline.userData.dmOutline = true;
  const g = body([a, b, outline]);
  const n = recolourBody(g, { hue: '#8a72e8', parts: [{ match: 'eye', keep: true }] });
  assert.equal(n, 2);
  assert.notEqual(a.material, shared, 'a fresh copy, never the catalogue\'s shared material');
  assert.ok(a.material.userData.dmRecol && typeof a.material.onBeforeCompile === 'function');
  assert.equal(shared.userData.dmRecol, undefined);
  assert.equal(b.material, eye, 'kept part untouched');
  assert.equal(outline.material.userData.dmRecol, undefined, 'outline shells skipped');
  assert.equal(recolourBody(g, { hue: '#8a72e8' }), 0, 'safe to call again');
  // the shader text gets the hue + floor maths
  const sh = { uniforms: {}, fragmentShader: '#include <common>\n#include <map_fragment>\n' };
  a.material.onBeforeCompile(sh, null);
  assert.ok(sh.uniforms.dmRcHue && sh.uniforms.dmRcVFloor && /dmRcVFloor/.test(sh.fragmentShader) && /dmRcHue/.test(sh.fragmentShader));
  assert.ok(Math.abs(sh.uniforms.dmRcHue.value - hexHsl('#8a72e8').h) < 1e-9);
  // a variant name works too
  useRecolours(table);
  assert.equal(recolourBody(body([mesh('B', mat('m'))]), 'glass-drake'), 1);
  useRecolours(null);
});

test('Deepmark keeps its door: its old path re-exports the shared hook', () => {
  const door = readFileSync(new URL('../prototypes/deepmark/js/client/recolour.js', root), 'utf8');
  assert.match(door, /export \{ recolourOf, recolourBody \} from '\.\.\/\.\.\/\.\.\/\.\.\/model-library\/js\/recolour\.js'/);
});
