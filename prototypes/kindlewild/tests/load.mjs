// Loads the game's JSON from disk for node tests (the browser fetches the same files).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'data', f + '.json'), 'utf8'));
export function loadData() {
  return {
    materials: read('materials'), reactions: read('reactions'), creatures: read('creatures'), spells: read('spells'),
    biomes: read('biomes'), buildings: read('buildings'), grimoire: read('grimoire'), discoveries: read('discoveries'), levels: levels(), structures: read('structures'), gamemodes: read('gamemodes'),
  };
}
function levels() {
  const idx = read('levels');
  return { ...idx, acts: idx.acts.map(id => read('acts/' + id)) };
}
