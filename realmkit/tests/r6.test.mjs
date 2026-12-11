// Realm Kit R6 (owner 2026-12-11): "foliage and trees are on point, but there is still a lack of bushes" (the
// understory was capped at ~75 a hectare whatever the biome asked for) — and the harbour / coast water edges, the
// rock variety and the cloud volume (browser: tools/r6-shots.mjs).   node --test realmkit/tests/r6.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { generateRealm } = await import('../js/realm.js');
const { plantTile, isShrub, shrubsPerHa, SHRUB_FLAG, SHRUB_MAX } = await import('../js/plant.js');

const realm = generateRealm({}, 1);
const so = realm.newSurfaceOut();

test('bushes: each biome gets its shrubs (no 75-a-hectare cap), more on open ground, flagged for the near shader', () => {
  assert.equal(shrubsPerHa(320), SHRUB_MAX, 'a moor asks for many (up to the cap)');
  assert.ok(shrubsPerHa(25) >= 75, 'a meadow has bushes to speak of');
  assert.equal(shrubsPerHa(6), 6 * 1.6, 'a dune sea stays nearly bare');
  const by = new Map();
  for (let k = 0; k < 70; k++) {
    const tx = Math.floor((0.1 + 0.8 * ((k * 0.618034) % 1)) * realm.size / 128) * 128, tz = Math.floor((0.1 + 0.8 * ((k * 0.381966) % 1)) * realm.size / 128) * 128;
    const T = plantTile(realm, tx, tz, 128);
    realm.surfaceAt(tx + 64, tz + 64, realm.groundAt(tx + 64, tz + 64), 0, so);
    let n = 0;
    for (let o = 0, t = 0; o < T.trees.length; o += 6, t++) {
      if (!isShrub(T.kinds[T.trees[o + 5]].split('|')[0])) { assert.ok(T.drawn[t * 4 + 3] < SHRUB_FLAG / 2, 'a tree carries no shrub flag'); continue; }
      n++;
      assert.ok(T.drawn[t * 4 + 3] > SHRUB_FLAG / 2, 'a shrub carries the flag');
    }
    const b = by.get(so.biome) || [0, 0]; b[0]++; b[1] += n; by.set(so.biome, b);
  }
  const ha = id => { const b = by.get(id); return b ? b[1] / b[0] / 1.6384 : null; };
  // seed 1's woods and scrub (old: temperate deciduous 68, mediterranean 65 a hectare)
  for (const [id, min] of [['temperate_deciduous', 150], ['mediterranean', 150], ['boreal_taiga', 80]]) if (ha(id) != null) assert.ok(ha(id) > min, `${id}: ${ha(id).toFixed(0)} shrubs a hectare`);
});
