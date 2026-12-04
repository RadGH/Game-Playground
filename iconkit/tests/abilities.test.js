// Icon Kit ability library (round 4, 2026-12-04): every library row has its picture and a known family; every game map
// points at real icons; and for Oathwild: EVERY ability on a class tree has its own icon and NO two abilities share one,
// and the Coverage tab shows every spell as authored with no repeated picture on any action bar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createKit } from '../js/iconkit.js';
import { collectGame } from '../js/coverage.js';

const IK = new URL('../', import.meta.url), ROOT = new URL('../../', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, IK), 'utf8'));
const lib = read('data/abilities.json');
const maps = Object.fromEntries(Object.entries(lib.maps).map(([g, p]) => [g, read(p).map]));
const kit = createKit({ themes: read('data/themes.json'), glyphs: read('data/glyphs.json'), layers: read('data/layers.json'), items: read('data/items.json'), legacy: read('data/legacy.json'), abilities: lib, abilityMaps: maps });

test('library: unique ids, a known family, a generic concept name, an SVG drawn in the small-size style', () => {
  const ids = lib.icons.map(a => a.id);
  assert.equal(new Set(ids).size, ids.length, 'library ids are unique');
  for (const a of lib.icons) {
    assert.match(a.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${a.id}: kebab-case concept id`);
    assert.ok(lib.families[a.family], `${a.id}: family ${a.family}`);
    assert.ok(a.name && a.tags?.length, `${a.id}: name and tags`);
    const svg = readFileSync(new URL(a.file, IK), 'utf8');
    assert.match(svg, /viewBox="0 0 100 100"/, `${a.id}: 100-unit box`);
    assert.ok(!/<image|<text|filter=/.test(svg), `${a.id}: no bitmaps, text or blur filters`);
    assert.ok(svg.length < 40000, `${a.id}: ${svg.length} bytes — too much detail for a 32 px icon`);
  }
});

test('maps: every game map points at real library icons and never uses one icon twice', () => {
  const ids = new Set(lib.icons.map(a => a.id));
  for (const [game, m] of Object.entries(maps)) {
    for (const [ab, icon] of Object.entries(m)) assert.ok(ids.has(icon), `${game}: ${ab} -> unknown icon ${icon}`);
    const seen = new Map();
    for (const [ab, icon] of Object.entries(m)) {
      assert.ok(!seen.has(icon), `${game}: ${ab} and ${seen.get(icon)} share the icon ${icon}`);
      seen.set(icon, ab);
    }
  }
});

const owClasses = JSON.parse(readFileSync(new URL('prototypes/oathwild/data/classes.json', ROOT), 'utf8')).classes;
const owSpells = [...new Set(Object.values(owClasses).flatMap(c => (c.nodes || []).filter(n => n.kind === 'spell').map(n => n.spell)))];

test('Oathwild: every ability on a class tree has its own library icon, none shared', () => {
  const missing = owSpells.filter(id => !maps.oathwild[id]);
  assert.deepEqual(missing, [], `abilities with no icon: ${missing.join(', ')}`);
  const icons = owSpells.map(id => maps.oathwild[id]);
  assert.equal(new Set(icons).size, icons.length, 'no two Oathwild abilities share an icon');
  for (const id of owSpells) {
    const pick = kit.iconFor({ id, name: id }, null, { game: 'oathwild' });
    assert.equal(pick.glyph, `ability:${maps.oathwild[id]}`, `${id}: the kit picks its mapped icon`);
    assert.equal(pick.fallback, false);
  }
});

test('Oathwild Coverage: every spell authored, zero repeated pictures on any action bar', async () => {
  const g = read('data/coverage-games.json').games.find(x => x.id === 'oathwild');
  const r = await collectGame(g, {
    kit, root: ROOT,
    readJson: u => JSON.parse(readFileSync(new URL(u), 'utf8')),
    readText: u => readFileSync(new URL(u), 'utf8'),
    importModule: u => import(u),
  });
  const spells = r.entries.filter(e => e.group === 'spell');
  assert.ok(spells.length >= owSpells.length);
  for (const e of spells) assert.equal(e.source, 'authored', `${e.id}: ${e.why}`);
  const spellRepeats = r.stats.repeats.filter(rep => rep.bar !== 'bar:windows' && rep.ids.some(id => spells.some(s => s.id === id)));
  assert.deepEqual(spellRepeats, [], 'no two spells on one action bar show the same picture');
  // and across the whole game: one picture per ability
  const byPic = new Map();
  for (const e of spells) { if (!byPic.has(e.picture)) byPic.set(e.picture, new Set()); byPic.get(e.picture).add(e.id); }
  for (const [pic, ids] of byPic) assert.equal(ids.size, 1, `${pic} is shared by ${[...ids].join(', ')}`);
});

test('a game with no map keeps the old name matcher (the library never leaks into it)', () => {
  const pick = kit.iconFor({ id: 'fireball', name: 'Fireball', element: 'fire', shape: 'bolt' }, 'mage');
  assert.ok(!pick.glyph.startsWith('ability:'));
  assert.equal(kit.abilityFor('oathwild', 'fireball'), 'fire-bolt');
  assert.equal(kit.abilityFor('nogame', 'fireball'), null);
});

test('every library picture exists on disk', () => {
  for (const a of lib.icons) assert.ok(existsSync(new URL(a.file, IK)), a.file);
});
