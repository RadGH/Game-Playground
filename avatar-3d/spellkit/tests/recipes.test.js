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
const visuals = json('avatar-3d/spellkit/data/visuals.json').visuals;   // the kit's own (K10)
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

// ---------------------------------------------------------------- sky storms (2026-12-04: Blizzard, Meteor Storm)

test('sky storms ship: Blizzard (even, ticks) and Meteor Storm (marked pieces), both raining from a cloud layer', () => {
  const { recipes } = loadRecipes(doc, ctx);
  assert.equal(recipes.blizzard.delivery, 'storm'); assert.equal(recipes.blizzard.storm.drops, 'even');
  assert.equal(recipes.meteor_storm.delivery, 'storm'); assert.equal(recipes.meteor_storm.storm.drops, 'marked');
  for (const id of ['blizzard_storm', 'meteor_storm']) assert.ok(visuals[id].storm.layers.some(L => L.type === 'cloud'), `${id} has a cloud`);
  assert.ok(visuals.meteor_storm.storm.layers.find(L => L.type === 'cloud').rift, 'the meteor cloud has a burning rift');
});

const stormBreaks = [
  ['a storm with no cloud', d => { d.recipes.blizzard.storm.visual = 'ground_fissures'; }, /has no cloud layer/],
  ['a storm visual without a storm phase', d => { d.recipes.blizzard.storm.visual = 'fireball'; }, /"fireball" has no storm layers/],
  ['a too-short storm', d => { d.recipes.blizzard.storm.seconds = 1; }, /storm lasts 1 s, under/],
  ['an even storm with no tick', d => { delete d.recipes.blizzard.storm.tick; }, /needs tick/],
  ['a piece mark too short to dodge', d => { d.recipes.meteor_storm.storm.pieces.warn = 0.1; }, /too short to dodge/],
  ['a piece as big as the storm', d => { d.recipes.meteor_storm.storm.pieces.radius = 9; }, /blast radius must be above 0 and under/],
  ['no storm sound', d => { delete d.recipes.meteor_storm.storm.sound; }, /no storm sound/],
  ['bad drops', d => { d.recipes.meteor_storm.storm.drops = 'random'; }, /drops "random"/],
  ['a storm with a single marker', d => { d.recipes.meteor_storm.marker = { shape: 'circle', radius: 3, seconds: 1 }; }, /storm spell has no projectile or single marker/],
];
for (const [name, mutate, want] of stormBreaks) {
  test(`the validator catches: ${name}`, () => {
    const d = clone(); mutate(d);
    const errs = validateRecipes(d, ctx);
    assert.ok(errs.some(e => want.test(e)), `expected ${want} in:\n${errs.join('\n')}`);
  });
}

test('storm timeline: even ticks every tick s; marked pieces each land their warn after their mark, inside the storm', () => {
  const { recipes } = loadRecipes(doc, ctx);
  const b = recipeTimeline(recipes.blizzard), w = recipes.blizzard.windup.seconds;
  const ticks = b.filter(s => s.step === 'tick');
  assert.equal(b[0].step, 'windup'); assert.equal(b.find(s => s.step === 'storm').at, w);
  assert.equal(ticks.length, 8);                                   // 0.3, 0.8 … 3.8 inside 4 s
  for (let i = 1; i < ticks.length; i++) assert.ok(Math.abs(ticks[i].at - ticks[i - 1].at - 0.5) < 1e-6);
  const m = recipeTimeline(recipes.meteor_storm), P = recipes.meteor_storm.storm.pieces;
  const marks = m.filter(s => s.step === 'mark'), pieces = m.filter(s => s.step === 'piece');
  assert.equal(marks.length, P.count); assert.equal(pieces.length, P.count);
  for (const p of pieces) assert.ok(Math.abs(p.at - marks.find(k => k.i === p.i).at - P.warn) < 1e-6, 'lands warn s after its mark');
  assert.ok(pieces.at(-1).at <= m.at(-1).at + 1e-6, 'the last stone lands before the storm ends');
  for (let i = 1; i < m.length; i++) assert.ok(m[i].at >= m[i - 1].at, 'in time order');
});
