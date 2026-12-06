// O16 (2026-12-06): face variety — marks as a list, face paint / tattoo designs, lip colour, eye paint, age — in the saved
// look (preset v5) and the face options the creators list. Node only (no browser): the painting itself is checked by eye
// in shots/faces/ (tests/o16-faces.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRESET_VERSION, normalizePreset, migratePreset, tabardLook, chibiLook, withLook, presetJSON, cleanMarks, toggleMark, MARK_IDS, MARKS_MAX,
  PAINT_IDS, EYE_PAINT_IDS, AGE_IDS, paintOf, eyePaintOf, ageOf, lipsOf } from '../js/preset.js';

// face.js imports three-free modules only at the top, but pulls tabard.js (browser code): read its option table as text
const FACE_SRC = readFileSync(new URL('../js/face.js', import.meta.url), 'utf8');
const optIds = key => {   // the ids of one FACE_OPTIONS row (it may run over two lines; it ends with ']],')
  const at = FACE_SRC.indexOf(`\n  ${key}: [`); if (at < 0) return null;
  const end = FACE_SRC.indexOf(']],', at);
  return [...FACE_SRC.slice(at, end + 2).matchAll(/\['([^']+)'/g)].map(x => x[1]);
};

test('preset v5: a v4 look\'s one mark becomes a list; the new face fields start as none', () => {
  assert.equal(PRESET_VERSION, 5);
  const old = migratePreset({ format: 'tabard-look', v: 4, body: 'male', face: { eyes: 'round', marks: 'scar', beard: 'full' } });
  assert.equal(old.v, 5);
  assert.deepEqual(old.face.marks, ['scar']);
  assert.deepEqual(old.face.paint, { id: 'none', color: '#2a4a8a' });
  assert.deepEqual(old.face.eyePaint, { id: 'none', color: '#1d1a1f' });
  assert.equal(old.face.lips, 'none'); assert.equal(old.face.age, 'none');
  const none = migratePreset({ format: 'tabard-look', v: 2, body: 'female', face: { marks: 'none' } });
  assert.deepEqual(none.face.marks, []);
  // the look Tabard draws keeps the same shape as before for an old look (no new keys: the same face picture key)
  const L = tabardLook(old);
  assert.deepEqual(L.extras, { id: 'scar' });
  for (const k of ['paint', 'lips', 'eyePaint', 'age']) assert.equal(L[k], undefined, k);
});

test('marks: several at once, one per kind (the later wins), at most three, junk dropped', () => {
  assert.deepEqual(cleanMarks(['freckles', 'scar', 'beauty_mark']), ['freckles', 'scar', 'beauty_mark']);
  assert.deepEqual(cleanMarks(['freckles', 'freckles_nose']), ['freckles_nose'], 'freckles or freckles over the nose');
  assert.deepEqual(cleanMarks(['warpaint', 'star_mark']), ['star_mark'], 'both are cheek paint');
  assert.deepEqual(cleanMarks(['none', 'tattoo', 'scar', 'scar']), ['scar']);
  assert.equal(cleanMarks(['freckles', 'scar', 'beauty_mark', 'blush_soft', 'scar_brow']).length, MARKS_MAX);
  assert.deepEqual(cleanMarks('blush_soft'), ['blush_soft']);
  assert.deepEqual(toggleMark(['freckles', 'scar'], 'scar'), ['freckles'], 'a chip toggles off');
  assert.deepEqual(toggleMark(['freckles', 'scar'], 'freckles_nose'), ['scar', 'freckles_nose'], 'its kind is replaced');
  for (const id of MARK_IDS) assert.deepEqual(cleanMarks([id]), [id]);
});

test('the new fields survive every path a look takes (preset, game look, traveller, Chibi look)', () => {
  const p = normalizePreset({ body: 'female', face: { marks: ['freckles', 'scar_brow'], paint: { id: 'leaf', color: '#3D6B3A' }, lips: '#A8121E',
    eyePaint: { id: 'winged', color: '#2a6a6a' }, age: 'older' } });
  assert.deepEqual(p.face.marks, ['freckles', 'scar_brow']);
  assert.deepEqual(p.face.paint, { id: 'leaf', color: '#3d6b3a' });
  assert.equal(p.face.lips, '#a8121e'); assert.equal(p.face.age, 'older');
  const L = tabardLook(p);
  assert.deepEqual(L.extras, { id: 'freckles', list: ['freckles', 'scar_brow'] });
  assert.deepEqual(L.paint, { id: 'leaf', color: '#3d6b3a' });
  assert.deepEqual(L.lips, { color: '#a8121e' });
  assert.deepEqual(L.eyePaint, { id: 'winged', color: '#2a6a6a' });
  assert.deepEqual(L.age, { id: 'older' });
  // a game's look (Oathwild / Wyrmroad: the Tabard look fields) back to a preset
  const back = migratePreset({ look: { body: 'female', ...L } });
  assert.deepEqual(back.face, p.face);
  assert.equal(presetJSON(migratePreset(JSON.parse(presetJSON(p)))), presetJSON(p), 'round trip');
  assert.deepEqual(withLook(normalizePreset({}), p).face, p.face, 'the traveller keeps them');
  assert.deepEqual(chibiLook(p).paint, L.paint, 'Wyrmroad\'s Chibi look carries them');
  // junk
  assert.deepEqual(paintOf({ id: 'skull', color: 'red' }), { id: 'none', color: '#2a4a8a' });
  assert.deepEqual(eyePaintOf('liner'), { id: 'liner', color: '#1d1a1f' });
  assert.equal(ageOf({ id: 'ancient' }), 'none'); assert.equal(lipsOf('pink'), 'none'); assert.equal(lipsOf({ color: '#B5605E' }), '#b5605e');
  // a newer save keeps what this version knows
  const newer = migratePreset({ format: 'tabard-look', v: 9, body: 'male', face: { marks: ['scar'], age: 'lines' } });
  assert.equal(newer.newer, 9); assert.deepEqual(newer.face.marks, ['scar']); assert.equal(newer.face.age, 'lines');
});

test('face options: the creators\' lists match the preset\'s ids; 8 face paint designs, plain names', () => {
  assert.deepEqual(optIds('extras').filter(x => x !== 'none'), MARK_IDS);
  assert.deepEqual(optIds('paint'), PAINT_IDS);
  assert.equal(PAINT_IDS.length - 1, 8);
  assert.deepEqual(optIds('eyePaint'), EYE_PAINT_IDS);
  assert.deepEqual(optIds('age'), AGE_IDS);
  for (const key of ['paintColor', 'lips', 'eyePaintColor']) {
    const ids = optIds(key); assert.ok(ids && ids.length >= 8, key);
    for (const v of ids) assert.ok(v === 'none' || /^#[0-9a-f]{6}$/.test(v), `${key} ${v}`);
  }
  assert.ok(!/\b(muster|ember|veil)\b/i.test(FACE_SRC.match(/paint: \[[\s\S]*?age: \[[^\n]*/)[0]), 'no reserved words in the new names');
});
