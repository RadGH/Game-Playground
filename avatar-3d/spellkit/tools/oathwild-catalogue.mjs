// K10 (owner 2026-12-04: "yes but use Oathwild spells, not Wyrmroad"): Oathwild's WHOLE spell catalogue as Spell Kit
// look recipes, so future games can take any of them. One entry per Oathwild spell (data/spells.json, every class),
// worked out from the game's own rules (js/rules/spells.js spellRow / targetKind) and its visual mapping
// (data/spell-visuals.json): how it is delivered, its true size, its wind-up, its visual, the Icon Kit glyph the game
// shows on its button, and its own Sound Lab cues — wind-up, cast, travel (things that fly), impact, linger (things
// that stay). Pure data out: avatar-3d/spellkit/data/oathwild-catalogue.json (`spell-catalogue/1`), checked by
// js/recipes.js validateCatalogue, played by js/recipe-player.js playCatalogue, browsed by element in the Recipe Range,
// and read by Oathwild for its spell sounds (js/client/play/spell-sounds.js). Safe to run again:
//   node avatar-3d/spellkit/tools/oathwild-catalogue.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mergeVisuals } from '../js/visuals-data.js';
import { validateCatalogue, catalogueDelivery } from '../js/recipes.js';

const HERE = dirname(fileURLToPath(import.meta.url)), KIT = join(HERE, '..'), PG = join(KIT, '..', '..'), OW = join(PG, 'prototypes', 'oathwild');
const json = p => JSON.parse(readFileSync(p, 'utf8'));
const { bootRules } = await import(pathToFileURL(join(OW, 'js', 'rules', 'boot.js')).href);
const { spellRow, targetKind, powerFrom } = await import(pathToFileURL(join(OW, 'js', 'rules', 'spells.js')).href);
const { createKit } = await import(pathToFileURL(join(PG, 'iconkit', 'js', 'iconkit.js')).href);
const rules = await bootRules({ seed: 1 });
const vis = mergeVisuals(json(join(KIT, 'data', 'visuals.json')), json(join(OW, 'data', 'spell-visuals.json')));
const ik = createKit(Object.fromEntries(['themes', 'glyphs', 'layers', 'items', 'legacy'].map(n => [n, json(join(PG, 'iconkit', 'data', `${n}.json`))])));
const cat = json(join(PG, 'sfx', 'data', 'catalog.json')).sounds;
const SOUNDS = new Set((Array.isArray(cat) ? cat : Object.values(cat)).map(s => s.id));
const classes = json(join(OW, 'data', 'classes.json')).classes;

// which classes teach it, at what level (the first one is the icon's class colour, as on the game's own bar)
const taughtBy = {};
for (const [cls, c] of Object.entries(classes)) for (const n of c.nodes || []) if (n.kind === 'spell' && !(n.rank > 1)) (taughtBy[n.spell] ||= []).push({ cls, level: n.level });

// ---------------------------------------------------------------------------------------------- sounds
// Sound Lab's element sets: spell.<school>.launch / .travel / .impact. Then a spell's own shape and words pick the cues
// that fit it better (a slam rumbles, a storm thunders, a heal chimes), so no two kinds of spell sound alike.
const SCHOOL = { fire: 'fire', ice: 'ice', lightning: 'lightning', arcane: 'arcane', shadow: 'shadow', holy: 'holy', nature: 'nature', poison: 'poison', physical: 'physical', bleed: 'bleed' };
const WINDUP = { fire: 'fire.crackle', ice: 'ice.form', lightning: 'cast.start', arcane: 'cast.start', shadow: 'status.curse.apply', holy: 'status.rally.apply', nature: 'status.regen.apply', poison: 'status.poison.apply', physical: 'melee.swing' };
const has = id => (SOUNDS.has(id) ? id : null);
function soundsOf(id, row, delivery) {
  const el = SCHOOL[row.element] || 'physical', name = `${id} ${row.name || ''}`.toLowerCase();
  const weapon = ['melee', 'blend', 'ranged', 'blendRanged'].includes(powerFrom(row) || '') && el === 'physical';
  const heal = !!(row.heal || row.healPower) && !row.mult;
  const s = { windup: WINDUP[el] || 'cast.start', cast: `spell.${el}.launch`, impact: `spell.${el}.impact` };
  if (delivery === 'projectile' || delivery === 'storm' || (delivery === 'ground' && (row.delay || 0) >= 0.3)) s.travel = `spell.${el}.travel`;
  // weapons: the swing, the blow, a crit-heavy thud for the big ones
  if (weapon) { s.windup = 'melee.swing'; s.cast = /shot|arrow|volley|bolt/.test(name) ? 'arrow.shot' : 'melee.swing'; s.impact = (row.knock?.down || 0) >= 1.5 ? 'melee.crit' : 'melee.hit'; if (s.travel) s.travel = 'arrow.shot'; }
  if (/whirl|spin|blade dance|knife storm|sword storm|flurry|steel/.test(name)) s.cast = 'blade.whirl';
  // report #271: thrown knives whirl off the body, fly, and thud into what they meet
  if (/fan of knives/.test(name)) { s.cast = 'blade.whirl'; s.travel = 'arrow.shot'; s.impact = 'arrow.hit.flesh'; }
  if (delivery === 'charge') { s.cast = 'fire.whoosh'; s.travel = 'travel.step'; }
  if (delivery === 'leap') { s.cast = 'travel.step'; s.impact = (row.radius || 0) >= 5 ? 'quake.rumble' : weapon ? 'melee.crit' : s.impact; }
  if (delivery === 'summon') { s.impact = /wolf|wolves|pack/.test(name) ? 'wolf.howl' : /bear|imp|demon|beast|spirit/.test(name) ? 'beast.growl' : s.impact; }
  if (heal) { s.impact = 'heal'; s.windup = 'cast.start'; }
  if (row.revive) s.impact = 'revive';
  if (row.barrier || /ward|shield|armou?r|skin/.test(name)) s.impact = 'status.barrier.apply';
  if (row.selfBuff?.haste || /haste|quicken|speed|rush/.test(name) && delivery === 'self') s.impact = 'status.haste.apply';
  if (/roar|cry|shout|hymn|rally|anthem|stance|frenzy|berserk|wrath|avatar/.test(name) && delivery === 'self') s.impact = 'status.rally.apply';
  if (row.form) s.impact = 'beast.growl';
  // the signatures: what a player would expect to hear
  const big = (row.radius || 0) >= 6 || (row.knock?.down || 0) >= 2;
  if (el === 'fire' && big && delivery !== 'self') s.impact = 'explosion.large';
  else if (el === 'fire' && /bomb|burst|blast|explo/.test(name)) s.impact = 'explosion.small';
  if (/meteor|star|comet/.test(name) && delivery !== 'self') { s.travel = 'meteor.fall'; s.impact = 'explosion.large'; }
  if (el === 'lightning' && (delivery === 'storm' || /storm|strike|thunder/.test(name))) s.impact = 'thunder';
  if (/quake|earth|slam|stomp|ground|fissure|splitter/.test(name) && el === 'physical') s.impact = 'quake.rumble';
  if (/tornado|whirlwind|wind/.test(name) && el !== 'physical') s.impact = 'tornado';
  if (el === 'ice' && big) s.impact = 'ice.crack';
  if (/volcano|lava/.test(name)) s.impact = 'lava.bubble';
  if (/trap|snare|net/.test(name)) s.impact = 'trap.snap';
  if (/bone|spike|crash|shatter/.test(name) && el !== 'ice') s.impact = s.impact === `spell.${el}.impact` ? 'fragment.crash.medium' : s.impact;
  // what stays on the ground keeps sounding
  if (row.place || delivery === 'storm' || (row.repeats || 1) >= 5 && delivery === 'ground') {
    s.linger = el === 'fire' ? 'ambience.fire' : el === 'lightning' || el === 'ice' ? 'ambience.storm' : el === 'poison' ? 'lava.bubble' : el === 'nature' ? 'ambience.wind' : 'ambience.void';
  }
  for (const k of Object.keys(s)) s[k] = has(s[k]) || has(`spell.${el}.${k === 'travel' ? 'travel' : k === 'cast' ? 'launch' : 'impact'}`) || 'cast.start';
  return s;
}

// ---------------------------------------------------------------------------------------------- one entry a spell
const OW_LOOK = { frame: 'hairline', frameColor: 'class', shape: 'circle' };
const recipes = {};
for (const id of Object.keys(rules.spells).sort()) {
  const row = spellRow(rules, id, { rank: 1 });
  if (!row) continue;
  const kind = targetKind(row);
  let m = vis.spells[id] || vis.fallback[`${kind}:${row.element || 'physical'}`] || vis.fallback[kind] || 'generic';
  if (typeof m === 'string') m = { visual: m };
  const def = vis.visuals[m.visual] || {};
  const delivery = catalogueDelivery(row.shape, def.kind);
  const by = taughtBy[id] || [];
  const icon = ik.iconFor({ id, ...row }, by[0]?.cls || null, OW_LOOK).spec;
  const r2 = v => (v == null ? undefined : Math.round(v * 100) / 100);
  const shape = Object.fromEntries(Object.entries({
    radius: r2(row.radius || row.explode?.radius || row.place?.radius || row.splash), reach: r2(row.reach), arc: r2(row.arc), range: r2(row.range || row.dash?.range), width: r2(row.width),
    delay: r2(row.delay), repeats: row.repeats > 1 ? row.repeats : undefined, every: row.repeats > 1 ? r2(row.repeatEvery || 0.3) : undefined,
    pieces: row.scatter ? { radius: row.scatter.radius, warn: row.scatter.warn } : undefined, zone: row.place ? { seconds: row.place.seconds, radius: row.place.radius || row.radius } : undefined,
  }).filter(([, v]) => v !== undefined));
  recipes[id] = {
    name: row.name || id, element: row.element || 'physical', kind, delivery,
    visual: m.visual, ...(m.school ? { school: m.school } : {}), ...(m.scale ? { scale: m.scale } : {}),
    shape, windup: { seconds: Math.max(0.25, r2(row.cast) || (delivery === 'cone' || delivery === 'nova' ? 0.22 : 0.3)), ...(row.channel ? { channel: true } : {}) },
    icon: { glyph: icon.glyph, element: row.element || 'physical' },
    sounds: soundsOf(id, row, delivery),
    classes: by,
  };
}
const doc = {
  format: 'spell-catalogue/1', game: 'oathwild',
  _doc: "Oathwild's whole spell catalogue as Spell Kit look recipes (K10, 2026-12-04; written by tools/oathwild-catalogue.mjs from the game's rules + its visual mapping — do not hand-edit, change the tool). One entry per spell: name, element, kind (the game's target kind), delivery (projectile | ground | storm | emitter | cone | nova | line | beam | charge | leap | self | summon), visual (+ school, scale), shape (the TRUE size: radius, reach, arc, range, width, delay, repeats + every, pieces, zone), windup, icon (the Icon Kit glyph Oathwild shows), sounds (Sound Lab ids: windup, cast, travel for what flies, impact, linger for what stays), classes (who teaches it, at what level). Another game takes an entry, keeps its own rules, and plays it with js/recipe-player.js playCatalogue.",
  recipes,
};
const errs = validateCatalogue(doc, { visuals: vis.visuals, glyphs: json(join(PG, 'iconkit', 'data', 'glyphs.json')).glyphs.map(g => g.id), sounds: SOUNDS });
if (errs.length) { console.error(errs.slice(0, 30).join('\n')); process.exit(1); }
writeFileSync(join(KIT, 'data', 'oathwild-catalogue.json'), JSON.stringify(doc, null, 1).replace(/\n {3,}/g, ' ').replace(/\[ /g, '[').replace(/ \]/g, ']').replace(/\{ /g, '{ ') + '\n');
const by = {}; for (const r of Object.values(recipes)) by[r.element] = (by[r.element] || 0) + 1;
const del = {}; for (const r of Object.values(recipes)) del[r.delivery] = (del[r.delivery] || 0) + 1;
const sets = new Set(Object.values(recipes).map(r => JSON.stringify(r.sounds)));
console.log(`${Object.keys(recipes).length} recipes; by element ${JSON.stringify(by)}; by delivery ${JSON.stringify(del)}; ${sets.size} different sound sets`);
