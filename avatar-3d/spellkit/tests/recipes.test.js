// Spell presentation recipes: the shipped file passes every rule against the real Spell Kit visuals, Icon Kit glyphs
// and Sound Lab ids; each rule catches its own mistake; the timeline puts the pieces in the right order and time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateRecipes, loadRecipes, recipeTimeline, recipeIconSpec, FORMAT, MIN_WINDUP, MIN_LINGER } from '../js/recipes.js';
import { createKit } from '../../../iconkit/js/iconkit.js';

const PG = new URL('../../../', import.meta.url);
const json = p => JSON.parse(readFileSync(new URL(p, PG), 'utf8'));
const doc = json('avatar-3d/spellkit/data/recipes.json');
const visuals = json('prototypes/oathwild/data/spell-visuals.json').visuals;
const glyphs = json('iconkit/data/glyphs.json').glyphs.map(g => g.id);
const cat = json('sfx/data/catalog.json').sounds;
const sounds = Array.isArray(cat) ? cat.map(s => s.id) : Object.keys(cat);
const ctx = { visuals, glyphs, sounds };
const clone = () => JSON.parse(JSON.stringify(doc));

test('the shipped recipes pass every rule, with one projectile and one ground spell', () => {
  const { errors, list, recipes } = loadRecipes(doc, ctx);
  assert.deepEqual(errors, []);
  assert.ok(list.some(r => r.delivery === 'projectile'));
  assert.ok(list.some(r => r.delivery === 'ground'));
  assert.equal(recipes.fireball.id, 'fireball');
  assert.ok(Object.isFrozen(recipes.fireball));
});

const breaks = [
  ['format', d => { d.format = 'spell-recipe/0'; }, /format/],
  ['short wind-up', d => { d.recipes.fireball.windup.seconds = 0.1; }, new RegExp(`fireball: wind-up 0.1 s is under ${MIN_WINDUP}`)],
  ['short linger', d => { d.recipes.frost_field.linger.seconds = 0.5; }, new RegExp(`frost_field: linger 0.5 s is under ${MIN_LINGER}`)],
  ['no linger', d => { delete d.recipes.fireball.linger; }, /fireball: no linger/],
  ['wrong size', d => { d.recipes.frost_field.impact.radius = 2; }, /differs from the marker's 4.5 m/],
  ['unknown glyph', d => { d.recipes.fireball.icon.glyph = 'no-such-glyph'; }, /not an Icon Kit glyph/],
  ['unknown sound', d => { d.recipes.fireball.impact.sound = 'boom.nope'; }, /"boom.nope" is not a Sound Lab id/],
  ['missing cue', d => { delete d.recipes.frost_field.release.sound; }, /frost_field: no release sound/],
  ['unknown visual', d => { d.recipes.fireball.impact.visual = 'nope'; }, /visual "nope" is not in the Spell Kit/],
  ['visual without the phase', d => { d.recipes.fireball.projectile.visual = 'blizzard'; }, /"blizzard" has no travel layers/],
  ['projectile with a marker', d => { d.recipes.fireball.marker = { shape: 'circle', radius: 3, seconds: 1 }; }, /projectile spell has no ground marker/],
  ['ground with no marker', d => { delete d.recipes.frost_field.marker; }, /needs a marker/],
  ['bad delivery', d => { d.recipes.fireball.delivery = 'beam'; }, /delivery "beam"/],
  ['too much shake', d => { d.recipes.fireball.impact.shake = 2; }, /shake 2/],
  ['bad id', d => { d.recipes['Big Bang'] = d.recipes.fireball; }, /lower_snake_case/],
];
for (const [name, mutate, want] of breaks) {
  test(`the validator catches: ${name}`, () => {
    const d = clone(); mutate(d);
    const errs = validateRecipes(d, ctx);
    assert.ok(errs.some(e => want.test(e)), `expected ${want} in:\n${errs.join('\n')}`);
  });
}

test('checks are skipped for lists that are not given; junk input is named, not thrown', () => {
  const d = clone(); d.recipes.fireball.icon.glyph = 'anything';
  assert.deepEqual(validateRecipes(d, { visuals, sounds }), []);
  assert.deepEqual(validateRecipes(null), ['the recipe file is not an object']);
  assert.deepEqual(validateRecipes({ format: FORMAT, recipes: {} }), ['no recipes']);
});

test('timeline: wind-up, release, travel by distance / speed, impact, linger, end', () => {
  const { recipes } = loadRecipes(doc, ctx);
  const t = recipeTimeline(recipes.fireball, { distance: 8 });
  assert.deepEqual(t.map(s => s.step), ['windup', 'release', 'travel', 'impact', 'linger', 'end']);
  assert.equal(t[1].at, 0.55);
  assert.equal(t[2].seconds, 0.5);                 // 8 m at 16 m/s
  assert.equal(t[3].at, 1.05); assert.equal(t[3].radius, 3); assert.equal(t[3].sound, 'explosion.large');
  assert.equal(t.at(-1).at, 4.05);                 // + 3 s of scorch
  for (let i = 1; i < t.length; i++) assert.ok(t[i].at >= t[i - 1].at, 'in time order');
  const g = recipeTimeline(recipes.frost_field);
  assert.deepEqual(g.map(s => s.step), ['windup', 'release', 'marker', 'impact', 'linger', 'end']);
  assert.equal(g.find(s => s.step === 'impact').at, 1.5);   // 0.7 wind-up + 0.8 marker
  assert.equal(g.find(s => s.step === 'marker').radius, g.find(s => s.step === 'impact').radius);
});

test('the button icon uses the recipe glyph and the element glow', () => {
  const read = n => json(`iconkit/data/${n}.json`);
  const ik = createKit({ themes: read('themes'), glyphs: read('glyphs'), layers: read('layers'), items: read('items') });
  const { recipes } = loadRecipes(doc, ctx);
  const s = ik.normalize(recipeIconSpec(ik, recipes.frost_field, { size: 48 }));
  assert.equal(s.glyph, 'frost-area'); assert.equal(s.size, 48);
  assert.equal(s.glowColor, ik.themeFor('frost').glow);
  assert.equal(ik.normalize(recipeIconSpec(ik, recipes.fireball)).glyph, 'fireball');
});
