// Made once, at commit 752f6f10 (save version 7, the end of M7, before M8): a real save on the real map, so "old saves still load" is
// tested against a file the old code wrote. Do not run this again on newer code.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { buildWorld } from '../../js/world/build-world.js';
import { FIRST_MAP } from '../../js/world/first-map.js';
import { townFromWorld } from '../../js/sim/world-town.js';
import { createSim } from '../../js/sim/index.js';
import { DATA_FILES } from '../../js/sim/data.js';
const data = Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'))]));
const town = townFromWorld(buildWorld(FIRST_MAP), data.buildings), sim = createSim({ seed: 41, data, town });
for (let i = 0; i < 4200; i++) sim.tick(i % 40 ? [] : [{ kind: 'focus', points: [{ x: town.buildings[3].x, z: town.buildings[3].z }], party: [1, 2] }]);
sim.tick([{ kind: 'take', who: 1 }]);
for (let i = 0; i < 20; i++) sim.tick();
const text = sim.save(1000);
writeFileSync(new URL('save-v7.json.gz', import.meta.url), gzipSync(text));
console.log(JSON.parse(text).v, text.length, sim.hash());
