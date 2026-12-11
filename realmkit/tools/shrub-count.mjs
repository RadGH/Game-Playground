// R6: shrubs a hectare and the tile time, per biome, on a seed's tiles (before / after the denser understory).
//   node realmkit/tools/shrub-count.mjs [seed] [tiles]
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { loadRealms } = await import('../../drivekit/tools/score.mjs');
const { plantTile } = await import('../js/plant.js');
const { isShrub } = await import('../js/plant.js');
const seed = +(process.argv[2] || 1), n = +(process.argv[3] || 60);
const [R] = loadRealms([seed]);
const so = R.newSurfaceOut(), by = new Map();
let ms = 0;
for (let k = 0; k < n; k++) {
  const tx = Math.floor((0.1 + 0.8 * ((k * 0.618034) % 1)) * R.size / 128) * 128, tz = Math.floor((0.1 + 0.8 * ((k * 0.381966) % 1)) * R.size / 128) * 128;
  const t0 = performance.now(), T = plantTile(R, tx, tz, 128); ms += performance.now() - t0;
  const h = R.groundAt(tx + 64, tz + 64); R.surfaceAt(tx + 64, tz + 64, h, 0, so);
  let sh = 0; for (let o = 0; o < T.trees.length; o += 6) if (isShrub(T.kinds[T.trees[o + 5]].split('|')[0])) sh++;
  const b = by.get(so.biome) || { tiles: 0, shrubs: 0 }; b.tiles++; b.shrubs += sh; by.set(so.biome, b);
}
console.log('tile ms', (ms / n).toFixed(1));
for (const [b, v] of [...by].sort((a, b) => b[1].tiles - a[1].tiles)) console.log(b.padEnd(22), 'tiles', v.tiles, 'shrubs/ha', Math.round(v.shrubs / v.tiles / 1.6384));
