// K10 (2026-12-04): the kit owns the visuals; Oathwild keeps only its mapping; Oathwild's whole spell catalogue is in
// the kit as look recipes with their own Sound Lab cues, browsable by element.
//   node --test avatar-3d/spellkit/tests/catalogue.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateCatalogue, catalogueDelivery, catalogueByElement, CAT_DELIVERIES } from '../js/recipes.js';
import { mergeVisuals } from '../js/visuals-data.js';

const PG = new URL('../../../', import.meta.url);
const json = p => JSON.parse(readFileSync(new URL(p, PG), 'utf8'));
const kitDoc = json('avatar-3d/spellkit/data/visuals.json');
const game = json('prototypes/oathwild/data/spell-visuals.json');
const visuals = mergeVisuals(kitDoc, game).visuals;
const doc = json('avatar-3d/spellkit/data/oathwild-catalogue.json');
const glyphs = json('iconkit/data/glyphs.json').glyphs.map(g => g.id);
const cat = json('sfx/data/catalog.json').sounds;
const sounds = (Array.isArray(cat) ? cat : Object.values(cat)).map(s => s.id);
const ctx = { visuals, glyphs, sounds };
const spells = json('prototypes/oathwild/data/spells.json').spells;
const clone = () => JSON.parse(JSON.stringify(doc));

test('the visuals live in the kit; Oathwild keeps only its mapping (and says kitVisuals)', () => {
  assert.equal(kitDoc.format, 'spell-visuals/1');
  assert.ok(Object.keys(kitDoc.visuals).length >= 70, `${Object.keys(kitDoc.visuals).length} visuals in the kit`);
  assert.equal(game.kitVisuals, true);
  assert.deepEqual(game.visuals, {}, 'no visuals of its own left in the game file');
  assert.ok(Object.keys(game.spells).length >= 200 && game.fallback);
  for (const [id, m] of Object.entries(game.spells)) assert.ok(kitDoc.visuals[typeof m === 'string' ? m : m.visual], `${id} maps to a kit visual`);
  // merge: the game's own visuals win by id, the kit's fill the rest, the mapping comes along, the flag goes
  const merged = mergeVisuals({ visuals: { a: { kind: 'self', label: 'kit' }, b: { kind: 'self' } } }, { kitVisuals: true, visuals: { a: { kind: 'self', label: 'game' } }, spells: { x: 'b' } });
  assert.equal(merged.visuals.a.label, 'game'); assert.ok(merged.visuals.b); assert.deepEqual(merged.spells, { x: 'b' }); assert.equal(merged.kitVisuals, undefined);
});

test('the Oathwild catalogue passes every look rule, one entry for every Oathwild spell', () => {
  assert.deepEqual(validateCatalogue(doc, ctx), []);
  assert.deepEqual(Object.keys(doc.recipes).sort(), Object.keys(spells).sort(), 'every spell of the game, nothing else');
  for (const [id, r] of Object.entries(doc.recipes)) {
    const m = game.spells[id]; if (!m) continue;
    assert.equal(r.visual, typeof m === 'string' ? m : m.visual, `${id}: the same look the game uses`);
  }
});

test('every spell has its own Sound Lab cues — wind-up, cast, impact, travel for what flies — and they differ by kind', () => {
  for (const [id, r] of Object.entries(doc.recipes)) {
    for (const k of ['windup', 'cast', 'impact']) assert.ok(sounds.includes(r.sounds[k]), `${id} ${k}: ${r.sounds[k]}`);
    if (r.delivery === 'projectile') assert.ok(sounds.includes(r.sounds.travel), `${id} flies: a travel cue`);
  }
  const sets = new Set(Object.values(doc.recipes).map(r => JSON.stringify(r.sounds)));
  assert.ok(sets.size >= 60, `${sets.size} different sets of sounds`);
  const R = doc.recipes;
  assert.equal(R.meteor_storm.sounds.travel, 'meteor.fall'); assert.equal(R.thunderstorm.sounds.impact, 'thunder');
  assert.equal(R.cleave.sounds.cast, 'melee.swing'); assert.equal(R.heal.sounds.impact, 'heal');
  assert.notEqual(R.fireball.sounds.impact, R.frost_nova.sounds.impact);
});

test('deliveries: shape + visual kind; the storm-like spells use the area / emitter looks', () => {
  assert.equal(catalogueDelivery('bolt'), 'projectile'); assert.equal(catalogueDelivery('ground', 'area'), 'storm');
  assert.equal(catalogueDelivery('ground', 'emitter'), 'emitter'); assert.equal(catalogueDelivery('melee'), 'cone');
  assert.equal(catalogueDelivery('around'), 'nova'); assert.equal(catalogueDelivery('dash'), 'charge');
  for (const r of Object.values(doc.recipes)) assert.ok(CAT_DELIVERIES.includes(r.delivery));
  for (const id of ['blizzard', 'meteor_storm', 'thunderstorm', 'lightning_storm', 'fire_storm', 'ice_storm', 'plague_cloud', 'curse_cloud', 'holy_ground', 'flame_pillar', 'volcano']) assert.equal(doc.recipes[id].delivery, 'storm', id);
  assert.equal(doc.recipes.static_field.delivery, 'emitter');
});

test('browsable by element: every element a tab, each sorted by name', () => {
  const by = catalogueByElement(doc);
  for (const el of ['fire', 'ice', 'lightning', 'arcane', 'shadow', 'holy', 'nature', 'poison', 'physical']) assert.ok(by[el]?.length, el);
  assert.equal(Object.values(by).reduce((s, l) => s + l.length, 0), Object.keys(doc.recipes).length);
  for (const l of Object.values(by)) for (let i = 1; i < l.length; i++) assert.ok(l[i - 1].name.localeCompare(l[i].name) <= 0);
});

const breaks = [
  ['unknown sound', d => { d.recipes.fireball.sounds.impact = 'boom.nope'; }, /"boom.nope" is not a Sound Lab id/],
  ['a projectile with no travel cue', d => { delete d.recipes.fireball.sounds.travel; }, /fireball: no travel sound/],
  ['no wind-up cue', d => { delete d.recipes.cleave.sounds.windup; }, /cleave: no windup sound/],
  ['unknown visual', d => { d.recipes.fireball.visual = 'nope'; }, /visual "nope" is not in the Spell Kit/],
  ['a storm whose visual has no storm', d => { d.recipes.blizzard.visual = 'fireball'; }, /has none of storm/],
  ['a ground spell with no radius', d => { delete d.recipes.flame_burst.shape.radius; }, /needs its true radius/],
  ['bad delivery', d => { d.recipes.fireball.delivery = 'teleport'; }, /delivery "teleport"/],
  ['unknown glyph', d => { d.recipes.fireball.icon.glyph = 'no-glyph'; }, /not an Icon Kit glyph/],
  ['no element', d => { delete d.recipes.fireball.element; }, /no element/],
];
for (const [name, mutate, want] of breaks) {
  test(`the catalogue check catches: ${name}`, () => {
    const d = clone(); mutate(d);
    const errs = validateCatalogue(d, ctx);
    assert.ok(errs.some(e => want.test(e)), `expected ${want} in:\n${errs.slice(0, 8).join('\n')}`);
  });
}
