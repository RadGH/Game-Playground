// The matrix (data/fauna.json) covers every Biome Kit biome and only names animals that exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAUNA, faunaList, faunaFor, drawnBy, BIRD_KINDS, CRITTER_KINDS } from '../js/plan.js';
import { biomeList } from '../../biomekit/js/plan.js';
import { BIRDS } from '../js/birds.js';
import { CRITTERS } from '../js/critters.js';

test('every Biome Kit biome has a row, and every row is a Biome Kit biome', () => {
  const ids = biomeList().map(b => b.id);
  for (const id of ids) assert.ok(FAUNA.biomes[id], `no fauna row for biome ${id}`);
  for (const id of Object.keys(FAUNA.biomes)) assert.ok(ids.includes(id), `fauna row for unknown biome ${id}`);
  for (const id of ids) assert.ok(Object.keys(FAUNA.biomes[id]).length >= 4, `${id}: too few animals`);
});

test('every animal named in a biome exists, with a valid level', () => {
  for (const [b, row] of Object.entries(FAUNA.biomes)) for (const [k, v] of Object.entries(row)) {
    assert.ok(FAUNA.kinds[k], `${b}: unknown animal ${k}`);
    const lv = typeof v === 'string' ? v : v.c;
    assert.ok(FAUNA.levels[lv], `${b}.${k}: unknown level ${lv}`);
  }
});

test('every animal lives somewhere and says where its model comes from', () => {
  const used = new Set(Object.values(FAUNA.biomes).flatMap(r => Object.keys(r)));
  const farmOnly = ['cow', 'bull', 'raccoon', 'dog', 'cat', 'chick', 'duckling', 'bee'];   // farm / village animals: placed by towns, not by biome
  for (const [id, k] of Object.entries(FAUNA.kinds)) {
    assert.ok(used.has(id) || farmOnly.includes(id), `${id} lives nowhere`);
    assert.ok(['procedural', 'code', 'fal', 'quaternius', 'needs-paid'].includes(k.source.kind), `${id}: source`);
    assert.ok(['ready', 'free-model', 'needs-paid'].includes(k.status), `${id}: status`);
    assert.ok(k.recommend && k.variations.length && k.anims.length, `${id}: recommend / variations / anims`);
    assert.ok(k.group[0] >= 1 && k.group[1] >= k.group[0] && k.perHa > 0, `${id}: group / perHa`);
    if (k.source.kind === 'procedural') assert.ok(drawnBy(id) !== 'model', `${id} says procedural but nothing draws it`);
  }
  assert.ok(faunaList().length >= 55);
});

test('the drawing tables match the matrix', () => {
  assert.deepEqual([...BIRD_KINDS].sort(), Object.keys(BIRDS).sort());
  assert.deepEqual([...CRITTER_KINDS].sort(), Object.keys(CRITTERS).sort());
  for (const k of [...BIRD_KINDS, ...CRITTER_KINDS]) assert.ok(FAUNA.kinds[k], `${k} drawn but not in the matrix`);
});

test('faunaFor: most common first, night animals only at night', () => {
  const day = faunaFor('temperate_deciduous', { time: 'day' }).map(f => f.id), night = faunaFor('temperate_deciduous', { time: 'night' }).map(f => f.id);
  assert.ok(day.includes('songbird') && !day.includes('owl') && !day.includes('bat'));
  assert.ok(night.includes('owl') && night.includes('bat') && !night.includes('songbird'));
  const all = faunaFor('meadow');
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].mult >= all[i].mult);
});

test('tracking: every animal says its role and which set it uses today and long term, and the models exist', async () => {
  const { readFileSync } = await import('node:fs');
  const R = JSON.parse(readFileSync(new URL('../data/rigs.json', import.meta.url), 'utf8'));
  for (const [id, k] of Object.entries(FAUNA.kinds)) {
    assert.ok(['scenery', 'farm', 'monster', 'mount'].includes(k.role), `${id}: role`);
    assert.ok(k.set && ['fal', 'cc0', 'procedural', 'none'].includes(k.set.today) && ['fal', 'cc0', 'procedural'].includes(k.set.longTerm), `${id}: set`);
    for (const m of [...k.set.fal, ...k.set.cc0]) assert.ok(R.models[m.model], `${id}: ${m.model} is not in rigs.json`);
    if (k.set.today === 'fal') assert.ok(k.set.fal.length, `${id}: today fal with no fal model`);
    if (k.set.fal.some(m => m.role !== 'monster') && k.set.today !== 'procedural') assert.equal(k.set.today, 'fal', `${id}: has a regular fal model but does not use it (fal is the default)`);
  }
});
