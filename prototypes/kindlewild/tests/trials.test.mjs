// Daily Trials: generated levels must be deterministic and only reference things that exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './load.mjs';
import { prepareData, createSession } from '../js/game/session.js';
import { makeTrial } from '../js/game/trials.js';

const data = prepareData(loadData());
const days = Array.from({ length: 40 }, (_, k) => { const d = new Date(Date.UTC(2026, 9, 1 + k, 12)); return d.toISOString().slice(0, 10); });

test('same day gives the same trial; different days differ', () => {
  assert.deepEqual(makeTrial('2026-11-03', []), makeTrial('2026-11-03', []));
  const names = new Set(days.map(d => makeTrial(d, []).map.seed));
  assert.ok(names.size > 30);
});

test('every kind of trial turns up over a few weeks', () => {
  const kinds = new Set(days.map(d => makeTrial(d, []).kind));
  for (const k of ['swarm', 'lava', 'fire', 'flock', 'wyrm', 'siege']) assert.ok(kinds.has(k), k);
});

test('trials only name real species, pages, materials and recipes', () => {
  const pages = new Set(data.grimoire.pages.map(p => p.id));
  for (const d of days) {
    const T = makeTrial(d, ['spell:storm', 'spell:quake']);
    assert.ok(data.biomes.recipes[T.map.recipe], T.map.recipe);
    for (const sp of T.spawns) assert.ok(data.species[sp.species], sp.species);
    for (const p of T.loadout) assert.ok(pages.has(p), p);
    for (const op of T.map.ops) if (op.mat) assert.ok(data.compiled.id[op.mat] !== undefined, op.mat);
    assert.ok(T.goals.length >= 1 && T.stars.length === 3);
  }
});

test('owned spells join the loadout', () => {
  const T = makeTrial('2026-11-03', ['spell:storm', 'spell:quake', 'spell:smite']);
  assert.ok(T.loadout.filter(p => ['spell:storm', 'spell:quake', 'spell:smite'].includes(p)).length >= 1);
});

test('difficulty rises through the week', () => {
  assert.ok(makeTrial('2026-11-02', []).difficulty < makeTrial('2026-11-08', []).difficulty); // Monday < Sunday
});

test('a trial plays as a session', () => {
  const s = createSession(data, { mode: 'challenge', level: makeTrial('2026-11-01', []) });
  for (let k = 0; k < 150; k++) s.step();
  assert.ok(s.objectives.status().length >= 1);
  assert.equal(s.result, null);
});
