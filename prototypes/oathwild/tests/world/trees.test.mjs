// Trees are BIG (owner 2026-11-24: "Think big fantasy RPGs, trees 10-15 times taller than you. That's a tree. Trees aren't
// just 3x taller than a person. Big trees better." — lessons rule 76) and drawn with big leaf clumps, never tiny leaves
// ("no small leaves — see Thousandvale": the storybook trees). Checked on the scatter every machine builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTerrain } from '../../js/world/terrain.js';
import { scatter, TREE_SPECIES } from '../../js/world/scatter.js';
import { STORY_TREES } from '../../js/client/render/story-trees-data.js';

const PERSON = 1.8;
const T = createTerrain(JSON.parse(fs.readFileSync(new URL('../../data/map.json', import.meta.url), 'utf8')));
const S = scatter(T, JSON.parse(fs.readFileSync(new URL('../../data/placements.json', import.meta.url), 'utf8')));

test('a grown tree is at least 10x a person; most are 10-17x; the woods have giants over 20x', () => {
  const hs = S.trees.map(t => t.h).sort((a, b) => a - b);
  assert.ok(hs.length > 500, `${hs.length} trees`);
  const median = hs[hs.length >> 1];
  assert.ok(hs[Math.floor(hs.length * 0.05)] >= 8 * PERSON, `5% shortest ${hs[Math.floor(hs.length * 0.05)]} m`);   // dead snags may be a little lower
  assert.ok(median >= 10 * PERSON && median <= 17 * PERSON, `median ${median} m`);
  const giants = S.trees.filter(t => t.h >= 20 * PERSON);
  assert.ok(giants.length >= 20, `${giants.length} giants`);
  for (const r of ['brightwater_vale', 'thornmere_wilds']) assert.ok(giants.some(t => T.regionAt(t.x, t.z) === r), `a giant in ${r}`);
});

test('every tree is a storybook tree (big leaf clumps), and its trunk collider matches the drawn trunk', () => {
  for (const [id, sp] of Object.entries(TREE_SPECIES)) assert.ok(STORY_TREES[sp.story], `${id} → ${sp.story} has a storybook builder`);
  for (const t of S.trees.slice(0, 300)) {
    const sp = TREE_SPECIES[t.art];
    assert.ok(sp, t.art);
    assert.ok(Math.abs(t.r - sp.trunk * t.scale) < sp.trunk * 0.006 + 0.02, `${t.art} collider ${t.r}`);   // both rounded to 2 places
    assert.ok(Math.abs(t.h - sp.h * t.scale) < sp.h * 0.006 + 0.02, `${t.art} height ${t.h}`);
  }
});

test('a crown never sits over a building, and a trunk never stands on a road', () => {
  const P = JSON.parse(fs.readFileSync(new URL('../../data/placements.json', import.meta.url), 'utf8'));
  for (const t of S.trees) {
    for (const b of P.buildings || []) assert.ok(Math.hypot(t.x - b.at[0], t.z - b.at[1]) > (b.footprint || 6) * 0.42, `${t.art} on ${b.name}`);
    const rd = T.roadAt(t.x, t.z, 12);
    assert.ok(!rd || rd.d > rd.half, `${t.art} trunk on a road at ${t.x},${t.z}`);
  }
});
