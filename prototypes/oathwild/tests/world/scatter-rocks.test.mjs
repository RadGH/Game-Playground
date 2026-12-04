// The scattered rocks are the Biome Kit's (K8, 2026-12-04): every rock the scatter places is drawn as the kit's rock for
// its region and ground (painted stone, moss, snow), the drawn outline at body height is the collider the server uses
// (lessons rule 22), and it sits on the lowest ground under its footprint (rule 25: nothing floats).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { createTerrain } = await import('../../js/world/terrain.js');
const { scatter, DECOR_KINDS } = await import('../../js/world/scatter.js');
const { rockItem, ROCK_SHAPE, ROCK_BIOME } = await import('../../js/client/render/scatter-rocks.js');
const { BIOMES } = await import('../../../../biomekit/js/data.js');

const T = createTerrain(JSON.parse(fs.readFileSync(new URL('../../data/map.json', import.meta.url), 'utf8')));
const S = scatter(T, JSON.parse(fs.readFileSync(new URL('../../data/placements.json', import.meta.url), 'utf8')));
const rocks = S.decor.filter(d => ROCK_SHAPE[d.art]);

test('every scattered rock id has a Biome Kit shape, and every region / ground names a real Biome Kit biome', () => {
  for (const k of DECOR_KINDS) if (/^(rock|boulder|cliff)/.test(k)) assert.ok(ROCK_SHAPE[k], `${k} has no Biome Kit shape`);
  for (const [region, table] of Object.entries(ROCK_BIOME)) for (const [g, b] of Object.entries(table)) assert.ok(BIOMES.biomes[b], `${region}.${g} → ${b} is not a Biome Kit biome`);
  assert.ok(rocks.length > 200, `${rocks.length} rocks on the map`);
});

test('drawn = collider, and nothing floats', () => {
  let n = 0;
  for (const d of rocks) {
    const it = rockItem(T, d);
    assert.ok(it, d.art);
    if (d.solid) assert.ok(Math.abs(it.reach - d.r) < 0.02, `${d.art} at ${d.x},${d.z}: drawn reach ${it.reach.toFixed(2)} vs collider ${d.r}`);
    if (n++ % 4) continue;   // the ground check on a quarter of them (it samples many points)
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      for (const f of [0, 0.5, 0.9]) {
        const x = d.x + Math.cos(a) * it.reach * f, z = d.z + Math.sin(a) * it.reach * f;
        if (it.normal[1] > 0.999) assert.ok(it.y <= T.heightAt(x, z) + 0.01, `${d.art} floats ${(it.y - T.heightAt(x, z)).toFixed(2)} m at ${x.toFixed(1)},${z.toFixed(1)}`);
      }
    }
  }
});

test('the rocks wear their place: mossy in the woods, pale on the shore, dark slate in the marsh', () => {
  const by = {};
  for (const d of rocks) { const g = T.biomeAt(d.x, d.z), it = rockItem(T, d); (by[g] ||= []).push(it); }
  for (const it of by.forest || []) assert.ok(it.moss >= 0.5, `a forest rock with moss ${it.moss}`);
  for (const it of by.marsh || []) assert.equal(it.stone, 'slate');
  for (const it of by.shore || []) assert.equal(it.stone, 'limestone');
  for (const d of rocks.filter(r => r.art === 'boulder-mossy')) assert.ok(rockItem(T, d).moss >= 0.9);
  const stones = new Set(rocks.map(d => rockItem(T, d).stone));
  assert.ok(stones.size >= 2, `stones used: ${[...stones]}`);
});
