// Node helper: read Lodestar's data files from disk (tests and tools only).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
export const ROOT = root;
export function loadData() {
  return {
    materials: JSON.parse(readFileSync(root + 'data/materials.json', 'utf8')),
    mapgen: JSON.parse(readFileSync(root + 'data/mapgen.json', 'utf8')),
  };
}
