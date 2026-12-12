// Farhaul — the page's pure parts (H1b): rock pile placement from the seed, the Export / Import file, the key table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pilesInCell } from '../js/play/piles.js';
import { exportText, readImport } from '../js/savestore.js';
import { importSave, exportSave } from '../js/sim/save.js';
import { findConflicts } from '../../../uikit/js/bindings.js';
import { KEYS, BELT } from '../js/keys.js';
import { loadData, setup } from './helpers.mjs';

const data = loadData();
const tuneOf = (over = {}) => k => (k in over ? over[k] : data.tuning[k].value);
const open = () => true;

test('rock piles: same seed and cell = same piles, same ids; a new seed moves them', () => {
  const a = [], b = [], c = [];
  for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) {
    a.push(...pilesInCell(77, i, j, tuneOf(), open));
    b.push(...pilesInCell(77, i, j, tuneOf(), open));
    c.push(...pilesInCell(78, i, j, tuneOf(), open));
  }
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.length > 0);
  assert.equal(new Set(a.map(p => p.id)).size, a.length, 'one pile a cell, unique ids');
  for (const p of a) assert.ok(p.kind === 'stone' || p.kind === 'iron');
});

test('rock piles: each stands inside its own cell, only on open ground', () => {
  const cell = data.tuning['pile.cell'].value;
  for (let j = 0; j < 15; j++) for (let i = 0; i < 15; i++) {
    for (const p of pilesInCell(5, i, j, tuneOf(), open)) {
      assert.ok(p.x >= i * cell && p.x < (i + 1) * cell && p.z >= j * cell && p.z < (j + 1) * cell);
    }
    assert.deepEqual(pilesInCell(5, i, j, tuneOf(), () => false), [], 'no open ground: no pile');
  }
  // only the left half of the land is open: no pile on the right half
  for (let i = 0; i < 30; i++) for (const p of pilesInCell(9, i, 3, tuneOf(), x => x < 15 * cell)) assert.ok(p.x < 15 * cell);
});

test('rock piles: chance and iron share are read from tuning (knobs moved)', () => {
  const count = over => { let n = 0, iron = 0; for (let j = 0; j < 30; j++) for (let i = 0; i < 30; i++) for (const p of pilesInCell(3, i, j, tuneOf(over), open)) { n++; if (p.kind === 'iron') iron++; } return { n, iron }; };
  assert.equal(count({ 'pile.chance': 0 }).n, 0);
  assert.equal(count({ 'pile.chance': 1 }).n, 900);
  assert.equal(count({ 'pile.chance': 1, 'pile.ironShare': 0 }).iron, 0);
  assert.equal(count({ 'pile.chance': 1, 'pile.ironShare': 1 }).iron, 900);
});

test('export file: the sim save plus the felled-tree records; import gives both back and the sim reads it', () => {
  const run = setup();
  run.do('grant', { item: 'log', n: 7 });
  const text = exportSave(run.state, { savedAt: 1234 });
  const treeEdits = { format: 'treekit-edits/1', trees: [['birch@10_20', 'stump', 0.5, 'felled', 19, 'chop', 1]] };
  const file = exportText({ text, treeEdits, describe: { seed: run.state.world.seed } });
  const back = readImport(file);
  assert.deepEqual(back.treeEdits, treeEdits);
  const state = importSave(data, back.text);
  assert.deepEqual(state.players.p1.bag, run.state.players.p1.bag);
  assert.equal(state.world.seed, run.state.world.seed);
  assert.throws(() => readImport('not json'));
  assert.throws(() => readImport(JSON.stringify({ format: 'something-else' })));
});

test('keys: one owner per key and pad button; every action is used by the page', () => {
  const b = Object.fromEntries(KEYS.map(r => [r.id, { keys: r.keys, pad: r.pad }]));
  assert.deepEqual(findConflicts(b), []);
  const src = ['../js/main.js', '../js/input.js'].map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  for (const r of KEYS) {
    const used = src.includes(`'${r.id}'`) || (/^belt\d$/.test(r.id) && src.includes('belt(\\d)'));
    assert.ok(used, `${r.id} is never read`);
  }
  assert.equal(BELT.length, 5);
});
