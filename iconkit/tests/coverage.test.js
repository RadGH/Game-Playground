// Icon Kit coverage: the counting, the hotbar repeats, entry checks, reading a game's button list from its source,
// and every listed game's adapter run on that game's real data (read-only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createKit } from '../js/iconkit.js';
import { coverage, findRepeats, validateEntries, arrayLiteral, collectGame, kitSpellSource, kitItemSource, pct, SOURCE_IDS } from '../js/coverage.js';

const IK = new URL('../', import.meta.url), ROOT = new URL('../../', import.meta.url);
const read = n => JSON.parse(readFileSync(new URL(`data/${n}.json`, IK), 'utf8'));
const kit = createKit({ themes: read('themes'), glyphs: read('glyphs'), layers: read('layers'), items: read('items'), legacy: read('legacy'), abilities: read('abilities'), abilityMaps: Object.fromEntries(Object.entries(read('abilities').maps).map(([g, p]) => [g, JSON.parse(readFileSync(new URL(p, IK), 'utf8')).map])) });
const env = {
  kit, root: ROOT, base: IK,
  readJson: u => JSON.parse(readFileSync(new URL(u), 'utf8')),
  readText: u => readFileSync(new URL(u), 'utf8'),
  importModule: u => import(u),
};
const E = (id, source, picture, bars = [], group = 'spell') => ({ id, name: id, group, source, picture, bars });

test('coverage counts each thing once by source and by group, and the authored share', () => {
  const list = [
    E('a', 'authored', 'p1', ['bar:x']), E('a', 'authored', 'p1', ['bar:y']),   // one spell on two class bars
    E('b', 'generic', 'g'), E('c', 'legacy', 'l'), E('d', 'missing', null, [], 'button'), E('i', 'authored', 'i1', [], 'item'),
  ];
  const s = coverage(list);
  assert.equal(s.total, 5);
  assert.deepEqual(s.bySource, { authored: 2, legacy: 1, generic: 1, missing: 1 });
  assert.deepEqual(s.byGroup.spell, { authored: 1, legacy: 1, generic: 1, missing: 0 });
  assert.equal(s.byGroup.button.missing, 1);
  assert.equal(s.authoredShare, 2 / 5);
  assert.equal(coverage(list, { unique: false }).total, 6);
  assert.equal(coverage([]).authoredShare, 0);
});

test('repeats: the same picture twice on ONE bar; generic ones are marked and sorted first', () => {
  const list = [
    E('fire1', 'generic', 'kit:fire', ['bar:mage']), E('fire2', 'generic', 'kit:fire', ['bar:mage']),
    E('fire3', 'generic', 'kit:fire', ['bar:warrior']),                                  // other bar: not a repeat
    E('holy1', 'authored', 'kit:holy', ['bar:mage']), E('holy2', 'authored', 'kit:holy', ['bar:mage']),
    E('potion', 'legacy', 'ow:flask', ['bar:mage', 'bar:warrior']),                     // once per bar: fine
    E('x', 'missing', null, ['bar:mage']), E('y', 'missing', null, ['bar:mage']),       // missing is not a repeat
    E('bag1', 'generic', 'kit:bag'), E('bag2', 'generic', 'kit:bag'),                   // not on a bar
  ];
  const r = findRepeats(list);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { bar: 'bar:mage', picture: 'kit:fire', ids: ['fire1', 'fire2'], names: ['fire1', 'fire2'], generic: true });
  assert.equal(r[1].picture, 'kit:holy'); assert.equal(r[1].generic, false);
  const s = coverage(list);
  assert.equal(s.genericRepeats.length, 1);
  assert.ok(s.flagged.has('bar:mage|fire1') && !s.flagged.has('bar:warrior|fire3'));
  // a mixed repeat (a generic picture that happens to be a made-for-it picture elsewhere) counts as generic
  assert.equal(findRepeats([E('m1', 'authored', 'p', ['b']), E('m2', 'generic', 'p', ['b'])])[0].generic, true);
});

test('validateEntries names every bad row', () => {
  assert.deepEqual(validateEntries([E('a', 'authored', 'p')]), []);
  const errs = validateEntries([{ id: 'a', name: 'A', group: 'spells', source: 'painted', picture: 'p' }, { name: 'B', group: 'item', source: 'generic' }, E('c', 'legacy', 'q'), E('c', 'legacy', 'q')]);
  assert.ok(errs.some(e => /unknown group "spells"/.test(e)));
  assert.ok(errs.some(e => /unknown source "painted"/.test(e)));
  assert.ok(errs.some(e => /no id/.test(e)) && errs.some(e => /no picture key/.test(e)));
  assert.ok(errs.some(e => /listed twice/.test(e)));
  assert.deepEqual(validateEntries('nope'), ['entries is not a list']);
});

test('arrayLiteral reads a simple button list from source text', () => {
  const src = "const X = 1;\nconst WINS = [['bag', 'bag', 'Bag'], ['map', \"map\", 'It\\'s a map'],\n  ['n', 3, 'Num'],\n];\nconst Y = [1];";
  assert.deepEqual(arrayLiteral(src, 'WINS'), [['bag', 'bag', 'Bag'], ['map', 'map', "It's a map"], ['n', 3, 'Num']]);
  assert.equal(arrayLiteral(src, 'NOPE'), null);
  assert.equal(arrayLiteral('const Z = [foo()];', 'Z'), null);
  assert.equal(pct(1, 3), '33%'); assert.equal(pct(0, 0), '0%');
});

test('kit sources: a painted name match is authored, a fallback is generic, item bases by their picture', () => {
  const named = kitSpellSource(kit, { id: 'fireball', name: 'Fireball', shape: 'bolt', element: 'fire' }, 'mage');
  assert.equal(named.source, 'authored'); assert.match(named.picture, /^kit:/);
  // the three spell branches on a stand-in kit: fallback → generic, painted → authored, drawn stand-in → legacy
  const fake = (fallback, file, glyphArt = 'best') => ({ iconFor: () => ({ glyph: 'g', fallback, why: 'w', spec: { glyphArt } }), glyph: () => ({ id: 'g', name: 'G', file }) });
  assert.equal(kitSpellSource(fake(true, 'x.webp'), {}).source, 'generic');
  assert.equal(kitSpellSource(fake(false, 'x.webp'), {}).source, 'authored');
  assert.equal(kitSpellSource(fake(false, 'x.svg'), {}).source, 'legacy');
  const wrong = kitSpellSource(fake(false, 'x.webp', 'drawn'), {});
  assert.equal(wrong.source, 'legacy'); assert.equal(wrong.picture, 'kit:g:drawn');
  assert.equal(kitItemSource(kit, { baseKey: 'dagger', slot: 'weapon' }).source, 'authored');
  assert.equal(kitItemSource(kit, { baseKey: 'no_such_base', slot: 'weapon' }).source, 'generic');
});

const games = read('coverage-games').games;
test('the game list: unique ids, each adapter file exists, a planned game has a note', () => {
  assert.equal(new Set(games.map(g => g.id)).size, games.length);
  for (const g of games) {
    if (g.adapter) readFileSync(new URL(g.adapter, IK));
    else assert.ok(g.note, `${g.id}: a game with no adapter says why`);
  }
  assert.ok(games.some(g => g.id === 'larkfield'), 'Larkfield is listed for when it has data');
});

for (const g of games.filter(x => x.adapter)) {
  test(`${g.name}: its adapter reads the real game data into valid rows`, async () => {
    const r = await collectGame(g, env);
    assert.deepEqual(r.problems, []);
    assert.ok(r.entries.length > 50, `${g.id}: only ${r.entries.length} rows`);
    for (const grp of ['spell', 'item', 'button']) assert.ok(r.stats.byGroup[grp], `${g.id}: no ${grp} rows`);
    assert.equal(SOURCE_IDS.reduce((a, s) => a + r.stats.bySource[s], 0), r.stats.total);
    for (const e of r.entries) for (const b of e.bars) assert.ok(r.bars[b], `${g.id}: ${e.id} sits on unknown bar ${b}`);
    assert.ok(Object.keys(r.bars).length >= 2);
    assert.equal(r.notes.filter(n => /Could not read/.test(n)).length, 0, r.notes.join(' '));
  });
}

test('Oathwild: every armour-set piece has its own picture drawn from the Tabard model (no borrowed or repeated ones)', async () => {
  const g = JSON.parse(readFileSync(new URL('../data/coverage-games.json', import.meta.url), 'utf8')).games.find(x => x.id === 'oathwild');
  const r = await collectGame(g, env);
  const sets = JSON.parse(readFileSync(new URL('../../prototypes/oathwild/data/armour-sets.json', import.meta.url), 'utf8'));
  const rows = r.entries.filter(e => e.group === 'item' && sets.bases[e.id]);
  assert.equal(rows.length, Object.keys(sets.bases).length, 'every set piece listed');
  for (const e of rows) assert.equal(e.source, 'authored', `${e.id}: ${e.why}`);
  assert.equal(new Set(rows.map(e => e.picture)).size, rows.length, 'no two set pieces share a picture');
  const plain = new Set(r.entries.filter(e => e.group === 'item' && !sets.bases[e.id]).map(e => e.picture));
  for (const e of rows) assert.ok(!plain.has(e.picture), `${e.id} shows a plain piece's picture`);
});

test('Wyrmroad (R5): every button, spell, upgrade, charm and gear piece is a painted picture — 0 generic, no bar repeats', async () => {
  const g = games.find(x => x.id === 'wyrmroad');
  const r = await collectGame(g, env);
  assert.equal(r.stats.bySource.generic, 0, r.entries.filter(e => e.source === 'generic').map(e => e.id).join(', '));
  assert.equal(r.stats.bySource.missing, 0);
  const notAuthored = r.entries.filter(e => e.source !== 'authored' && e.group !== 'item');
  assert.deepEqual(notAuthored.map(e => e.id), [], 'buttons, spells and upgrades are all painted');
  assert.deepEqual(findRepeats(r.entries).filter(x => x.bar), [], 'no two things on one class\'s buttons share a picture');
});
