// Planet Kit — data files, loaded once (fetch in a browser or worker, the file system in node — the Biome Kit's way).
async function load(file) {
  if (typeof process !== 'undefined' && process.versions?.node && typeof window === 'undefined' && typeof self === 'undefined') {
    const fs = await import('node:fs');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const r = await fetch(file);
  if (!r.ok) throw new Error(`planetkit: could not load ${file} (${r.status})`);
  return r.json();
}
export const BODIES = await load(new URL('../data/bodies.json', import.meta.url));
