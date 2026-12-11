// Realm Kit W1b — one realm's world numbers (no browser): land share, lakes by size, the longest range, province
// (biome region) sizes, boat km, falls; and its land / provinces maps. node realmkit/tools/w1b-stats.mjs --seed N
//   [--size M] [--preset P] [--out dir] [--px 512] [--json file]
import { writeFileSync, mkdirSync } from 'node:fs';
import { generateRealm } from '../js/realm.js';
import { renderMap } from '../js/mapimage.js';
import { png, worldStats } from './w1b-measure.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const seed = +arg('seed', 1), out = arg('out', 'test-results/realmkit/w1b/maps'), px = +arg('px', 512);
const brief = {}; if (arg('size')) brief.size = +arg('size'); if (arg('preset')) brief.preset = arg('preset'); if (arg('grid')) brief.grid = +arg('grid');
mkdirSync(out, { recursive: true });
const t0 = performance.now();
const realm = generateRealm(brief, seed);
const ms = Math.round(performance.now() - t0);
const st = worldStats(realm);
console.log(JSON.stringify({ seed, ms, timings: realm.timings, ...st }));
if (arg('json')) writeFileSync(arg('json'), JSON.stringify({ seed, ms, ...st }, null, 1));
for (const mode of (arg('modes', 'land,provinces')).split(',')) writeFileSync(`${out}/seed${seed}${arg('tag', '')}-${mode}.png`, png(px, px, renderMap(realm, px, { mode })));
