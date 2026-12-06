// O15 (2026-12-06): beards with volume + hair extras — data and preset rules (no three.js). The look checks are
// tests/qa-beard.mjs (headwear, clips) and tests/beard-look.mjs (sheets).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// face.js needs three.js (tabard.js): its option tables are read from the source
const FACE_SRC = readFileSync(new URL('../js/face.js', import.meta.url), 'utf8');
// the object literal after "export const NAME = " up to its closing brace at the line start
const grab = name => { const i = FACE_SRC.indexOf('export const ' + name + ' = ') + ('export const ' + name + ' = ').length; const end = FACE_SRC.indexOf(name === 'FACE_OPTIONS' ? '\n};' : '};', i); return Function('return ' + FACE_SRC.slice(i, end + (name === 'FACE_OPTIONS' ? 3 : 2)).replace(/;\s*$/, ''))(); };
const FACE_OPTIONS = grab('FACE_OPTIONS'), BEARD_PAINT = grab('BEARD_PAINT'), HAIR_EXTRAS = FACE_OPTIONS.hairExtra.map(o => o[0]);
const DEF = FACE_SRC.slice(FACE_SRC.indexOf('export function defaultLook'), FACE_SRC.indexOf('export const EYE_SHAPES'));
const defaultLook = body => ({ facialHair: { id: [...DEF.matchAll(/facialHair: \{ id: '(\w+)' \}/g)].map(m => m[1])[body === 'female' ? 0 : 1] } });
import { beardLandmarks, linRGB } from '../js/beard.js';
import { HAIR_EXTRA_IDS, hairExtraOf, normalizePreset, migratePreset, tabardLook, PRESET_VERSION, withLook } from '../js/preset.js';
const B = JSON.parse(readFileSync(new URL('../data/beards.json', import.meta.url)));
const REGIONS_SRC = readFileSync(new URL('../js/hair-paint.js', import.meta.url), 'utf8');

test('every beard choice has a style; the older painted ones keep their picture, the new ones paint like a neighbour', () => {
  const ids = FACE_OPTIONS.facialHair.map(o => o[0]).filter(id => id !== 'none');
  assert.equal(ids.length, 14);
  for (const id of ids) assert.ok(B.styles[id], `beards.json has ${id}`);
  assert.deepEqual(B.styles.stubble.pieces, [], 'stubble stays painted only');
  for (const id of ids.filter(i => i !== 'stubble')) assert.ok(B.styles[id].pieces.length, `${id} has volume`);
  for (const [id, as] of Object.entries(BEARD_PAINT)) { assert.ok(ids.includes(id)); assert.ok(['short_beard', 'full', 'goatee', 'mustache'].includes(as)); }
  for (const s of Object.values(B.styles)) for (const p of s.pieces) assert.ok(['shell', 'stache', 'chain', 'curtain'].includes(p.kind), p.kind);
  // the woman's default look has no beard (still selectable)
  assert.equal(defaultLook('female').facialHair.id, 'none');
  assert.notEqual(defaultLook('male').facialHair.id, 'none');
});

test('hair extras: the same ids everywhere, painted pictures for each, dyeable colours', () => {
  assert.deepEqual(HAIR_EXTRAS, HAIR_EXTRA_IDS);
  for (const id of HAIR_EXTRA_IDS.filter(i => i !== 'none')) assert.ok(B.extras[id], id);
  for (const r of ['ribbon', 'band', 'metal', 'bead', 'petal', 'leaf']) assert.ok(REGIONS_SRC.includes(' ' + r + ': ['), r);
  for (const [hex] of FACE_OPTIONS.hairExtraColor) { const c = linRGB(hex); assert.ok(c.every(x => x >= 0 && x <= 1)); }
  assert.deepEqual(linRGB('#ffffff').map(x => +x.toFixed(3)), [1, 1, 1]);
});

test('beard landmarks: the mouth sits under the nose, the chin under the mouth, sideburns out past the mouth corners', () => {
  for (const body of ['male', 'female']) {
    const F = JSON.parse(readFileSync(new URL(`../models/${body}_face.json`, import.meta.url)));
    const id = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0.05, 0, 1] };   // bone frame → a head space 5 cm under the bone
    const L = beardLandmarks(F, id);
    assert.ok(L.sub.th < L.lu.th && L.lu.th < L.ll.th && L.ll.th < L.chin.th && L.chin.th < L.cbot.th, `${body}: nose → lips → chin going down`);
    assert.ok(L.mc.ph > 5 && L.sb.ph > L.mc.ph * 1.5, `${body}: sideburns wider than the mouth`);
    assert.ok(L.jawL.length >= 5 && L.jawR.length >= 5);
  }
});

test('preset v4: older looks load with no hair extra; an extra survives every path a look takes', () => {
  assert.ok(PRESET_VERSION >= 4);   // v5 (O16) adds face fields on top
  const old = migratePreset({ format: 'tabard-look', v: 3, body: 'male', hair: { id: 'short', color: '#3b2618' }, face: { beard: 'full' } });
  assert.deepEqual(old.hairExtra, { id: 'none', color: '#b8323a' });
  assert.equal(tabardLook(old).hairExtra, undefined, 'no extra: the look stays as it was');
  const p = normalizePreset({ body: 'female', face: { beard: 'long_full' }, hairExtra: { id: 'flower', color: '#7B4AA0' } });
  assert.equal(p.face.beard, 'long_full', 'a woman can pick a beard');
  assert.deepEqual(p.hairExtra, { id: 'flower', color: '#7b4aa0' });
  assert.deepEqual(tabardLook(p).hairExtra, { id: 'flower', color: '#7b4aa0' });
  assert.deepEqual(migratePreset(JSON.parse(JSON.stringify(p))).hairExtra, p.hairExtra);            // round trip
  assert.deepEqual(migratePreset({ look: { body: 'male', hairExtra: { id: 'rings', color: '#d9a441' } } }).hairExtra, { id: 'rings', color: '#d9a441' });   // a game look
  assert.deepEqual(withLook(normalizePreset({}), p).hairExtra, p.hairExtra);
  assert.deepEqual(hairExtraOf({ id: 'crown', color: 'red' }), { id: 'none', color: '#b8323a' }, 'junk is none');
  assert.equal(normalizePreset({ body: 'female' }).face.beard, 'none');
});
