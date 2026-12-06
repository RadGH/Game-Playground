// Biome Kit — the data files, loaded once (fetch in a browser, the file system in node — the Tree Kit's way).
// Pure: no three.js, no DOM.
export async function load(file) {
  if (typeof process !== 'undefined' && process.versions?.node && typeof window === 'undefined') {
    const fs = await import('node:fs');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const r = await fetch(file);
  if (!r.ok) throw new Error(`biomekit: could not load ${file} (${r.status})`);
  return r.json();
}
export const BIOMES = await load(new URL('../data/biomes.json', import.meta.url));
export const PROPS = await load(new URL('../data/props.json', import.meta.url));
/** Painted stones, rock sets per biome and the generic shape names (data/rocks.json, README "Rocks"). */
export const ROCKS = await load(new URL('../data/rocks.json', import.meta.url));
/** River styles: bank ground, water colours for the water kit, bank decorations, shallows (data/rivers.json, README "Rivers"). */
export const RIVERS = await load(new URL('../data/rivers.json', import.meta.url));
export const TRUNKS = await load(new URL('../data/trunks.json', import.meta.url));
/** The drawn trunk at each age (root flare included) as a share of height — tools/measure-trunk-ages.mjs. Colliders use it. */
export const TRUNK_AGES = await load(new URL('../data/trunk-ages.json', import.meta.url));
/** How many looks (seeds) each prop kind has. A placed copy picks one; its colliders were measured from it. */
export const LOOKS = 3;
/** Weather kinds, seasons, forecast accuracy and farm rules (js/weather.js). */
export const WEATHER = await load(new URL('../data/weather.json', import.meta.url));
