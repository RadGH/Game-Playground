// Realm Kit — how long one ground piece takes to build (Node, no browser): node realmkit/tools/nodetime.mjs [N]
import { generateRealm } from '../js/realm.js';
import { buildNode, setLatticeFilter } from '../js/nodebuild.js';
const realm = generateRealm({}, 1), N = +(process.argv[2] || 32);
for (const on of [false, true]) {
  setLatticeFilter(on);
  for (const size of [64, 512, 4096]) {
    const t0 = performance.now(); let k = 0;
    for (let i = 0; i < 24; i++) { const x0 = Math.floor((3000 + i * 1171) / size) * size, z0 = Math.floor((5000 + i * 913) / size) * size; buildNode(realm, { level: 0, i: 0, j: 0, size, x0, z0, N }); k++; }
    console.log(`filter ${on ? 'on ' : 'off'} piece ${size} m: ${((performance.now() - t0) / k).toFixed(1)} ms`);
  }
}
