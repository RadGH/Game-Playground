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

// (M7) another planet: ?seed=N (and ?plan=0 / 1 to switch the world plan off / on). The page hands the same words to its
// workers (worldQuery below), so every thread builds the same planet.
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
if (Q?.has('seed') && Q.get('seed') !== '') BODIES.planet.seed = Number(Q.get('seed')) >>> 0;
if (Q?.has('plan')) BODIES.planet.plan = Q.get('plan') !== '0';
/** '' or '&seed=…&plan=…' — what a worker URL needs to build the same planet as this page. */
export const worldQuery = () => (Q ? ['seed', 'plan'].filter(k => Q.has(k)).map(k => '&' + k + '=' + encodeURIComponent(Q.get(k))).join('') : '');
