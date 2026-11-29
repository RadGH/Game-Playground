#!/usr/bin/env node
// Tree Kit — what a tree and a forest cost at each quality: triangles per tree (every species) and the draw calls and
// triangles of a 200-tree mixed wood (README "Numbers"). Counted from the built geometry, no browser needed.
//   node treekit/tools/perf.mjs [--trees 200] [--cell 0|64] [--json]
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { QUALITY, speciesList, buildStoryTree, groupTrees, lookSeed } = await import('../js/kit.js');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const N = +arg('trees', 200), cell = +arg('cell', 0);
const atlas = { cell: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }) };
const trisOf = t => Object.values(t.tris).reduce((a, b) => a + b, 0);
const partsOf = t => [t.bark, t.foliage, t.tufts].filter(Boolean).length;

// triangles per tree
const perTree = {};
for (const { id } of speciesList()) perTree[id] = Object.fromEntries(Object.entries(QUALITY).map(([q, Q]) => [q, trisOf(buildStoryTree(id, { seed: 11, lod: Q.lod, tufts: atlas }))]));

// a 200-tree mixed wood (the page's mix, with the new trees): same spots at every quality
const MIX = [['oak', 3], ['birch', 3], ['pine', 2], ['spruce', 2], ['beech', 1], ['autumn_maple', 1], ['ancient_oak', 0.25]];
let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const total = MIX.reduce((a, [, w]) => a + w, 0);
const list = [];
for (let i = 0; i < N; i++) { let r = rnd() * total, id = MIX[0][0]; for (const [k, w] of MIX) { r -= w; if (r <= 0) { id = k; break; } } list.push({ id, x: rnd() * 220 - 110, z: rnd() * 220 - 110 }); }
const forest = {};
for (const [q, Q] of Object.entries(QUALITY)) {
  const groups = groupTrees(list, { looks: Q.looks, cell });
  let draws = 0, tris = 0; const cache = new Map();
  for (const [k, items] of groups) {
    const [, id, look] = k.split('|');
    const key = id + look; if (!cache.has(key)) cache.set(key, buildStoryTree(id, { seed: lookSeed(+look), lod: Q.lod, tufts: atlas }));
    const t = cache.get(key); draws += partsOf(t); tris += trisOf(t) * items.length;
  }
  forest[q] = { drawCalls: draws, withShadows: draws * 2, triangles: tris };
}
if (process.argv.includes('--json')) { console.log(JSON.stringify({ perTree, forest }, null, 1)); process.exit(0); }
console.log('Triangles per tree (High / Medium / Low):');
for (const [id, r] of Object.entries(perTree)) console.log(`  ${id.padEnd(14)} ${String(r.high).padStart(5)} ${String(r.medium).padStart(5)} ${String(r.low).padStart(5)}`);
console.log(`\n${N}-tree mixed wood${cell ? `, ${cell} m blocks` : ', one block'} (draw calls = colour pass; shadows draw each caster once more):`);
for (const [q, f] of Object.entries(forest)) console.log(`  ${q.padEnd(7)} ${String(f.drawCalls).padStart(3)} draw calls (${f.withShadows} with shadows) · ${f.triangles.toLocaleString('en')} triangles`);
