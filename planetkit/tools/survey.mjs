// Planet Kit — survey a body: land share, height spread, biome shares, generator speed.
//   node planetkit/tools/survey.mjs [samples]
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makeRng } from '../js/noise.js';
const N = Number(process.argv[2] || 20000);
const gen = makePlanetGen(BODIES.planet);
const rnd = makeRng(5);
let land = 0; const hs = [], biomes = {};
const out = [0, 0, 0];
const t0 = performance.now();
for (let i = 0; i < N; i++) {
  let x, y, z, l;
  do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; l = Math.hypot(x, y, z); } while (l > 1 || l < 0.1);
  x /= l; y /= l; z /= l;
  gen.heights(x, y, z, 1, out);
  hs.push(out[0]);
  if (out[2] > 0) { land++; const id = gen.biomeOf(gen.climate(x, y, z, out[2])); biomes[id] = (biomes[id] || 0) + 1; }
}
const ms = performance.now() - t0;
hs.sort((a, b) => a - b);
const q = p => Math.round(hs[Math.floor(p * (hs.length - 1))]);
console.log(`land ${(land / N * 100).toFixed(1)}%  heights p0 ${q(0)} p10 ${q(0.1)} p50 ${q(0.5)} p90 ${q(0.9)} p99 ${q(0.99)} max ${q(1)}`);
console.log(`${(ms / N * 1000).toFixed(1)} µs per full-detail point (height + climate)`);
for (const [id, c] of Object.entries(biomes).sort((a, b) => b[1] - a[1])) console.log(id.padEnd(22), (c / land * 100).toFixed(1) + '%');
