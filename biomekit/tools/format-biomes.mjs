// Biome Kit — rewrite data/biomes.json in its readable layout: one line per field of each biome, so an edit is a
// one-line diff. Run after a script changes the file:  node biomekit/tools/format-biomes.mjs
import fs from 'node:fs';
const file = new URL('../data/biomes.json', import.meta.url);
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const J = v => JSON.stringify(v).replace(/,"/g, ', "').replace(/":/g, '": ').replace(/,\{/g, ', {').replace(/\},/g, '},');
const biome = (id, b) => `    ${JSON.stringify(id)}: {\n` + Object.entries(b).map(([k, v]) => `      ${JSON.stringify(k)}: ${J(v)}`).join(',\n') + '\n    }';
let out = '{\n';
out += `  "_about": ${JSON.stringify(d._about)},\n  "surfaces": ${J(d.surfaces)},\n  "biomes": {\n`;
out += Object.entries(d.biomes).map(([id, b]) => biome(id, b)).join(',\n') + '\n  },\n';
out += '  "aliases": {\n' + Object.entries(d.aliases).map(([k, v]) => `    ${JSON.stringify(k)}: ${J(v)}`).join(',\n') + '\n  }\n}\n';
fs.writeFileSync(file, out);
console.log('biomes.json:', Object.keys(d.biomes).length, 'biomes');
