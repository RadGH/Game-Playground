// T5 (tools overhaul): the "Came from" line shows display words, never code names (lessons rule 2).
//   node --test biomekit/tests/names.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceLine, plainWords } from '../js/names.js';

const tree = JSON.parse(readFileSync(new URL('../../treekit/data/biomes.json', import.meta.url))).biomes;
const labels = Object.fromEntries(Object.entries(tree).map(([id, b]) => [id, b.label]));
const sources = [...readFileSync(new URL('../data/biomes.json', import.meta.url), 'utf8').matchAll(/"sources": *"([^"]*)"/g)].map(m => m[1]);

test('plain words from code ids', () => {
  assert.equal(plainWords('temperateForest'), 'temperate forest');
  assert.equal(plainWords('temperate_deciduous'), 'temperate deciduous');
});
test('a known line reads in player words', () => {
  assert.equal(sourceLine('Tree Kit temperate_deciduous; World Forge temperateForest; World Build oldwood; Oathwild forest', labels),
    'Tree Kit: Broadleaf wood · World Forge: Temperate forest · World Build: Oldwood · Oathwild: Forest');
  assert.equal(sourceLine('World Forge hallowed (Hallowed Glade); the enchanted glade', labels), 'World Forge: Hallowed Glade · The enchanted glade');
});
test('no biome shows a code name or a developer note', () => {
  assert.ok(sources.length >= 40);
  for (const s of sources) {
    const line = sourceLine(s, labels);
    assert.ok(line.length > 3, s);
    assert.doesNotMatch(line, /[a-z][A-Z]|_|renamed|parked|for now/, `${s} → ${line}`);
  }
});
