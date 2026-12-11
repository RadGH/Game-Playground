// Water Kit — STYLES as data. Pure: no three.js, no DOM (a server or a test can run it).
// Two sources, one shape: the kit's own still / open water styles (data/styles.json: lakes, ponds, seas, puddles) and
// the Biome Kit's river styles (biomekit/data/rivers.json, K8 — read as they are, never copied). Every style comes out
// as the same numbers (README "Styles"), so the drawing never cares where a style came from.
//
//   waterStyles(kind?)            → [{ id, label, about, kinds, source: 'water' | 'river' }]   every style (or one kind's)
//   waterStyle(id)                → the full look { id, label, about, kinds, shallow, deep, murk, milk, foam, shoreFoam,
//                                   flow, ripple, scum, waves, wavelength, clarity, reflect, caustics, glow, riffles, ice }
//   styleFor(kind, biome, { frozen }) → the style a biome's lake / pond / sea / puddle / river wears (a look, as above);
//                                   frozen: true = its winter ice (data/styles.json frozen; rivers keep flowing)
//   KINDS                         → ['river', 'lake', 'pond', 'sea', 'puddle']
//   linearRGB('#rrggbb')          → [r, g, b] linear 0..1 (what a shader wants)
async function load(file) {
  if (typeof process !== 'undefined' && process.versions?.node && typeof window === 'undefined') {
    const fs = await import('node:fs');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const r = await fetch(file);
  if (!r.ok) throw new Error(`waterkit: could not load ${file} (${r.status})`);
  return r.json();
}
export const WATER_DATA = await load(new URL('../data/styles.json', import.meta.url));
export const RIVER_DATA = await load(new URL('../../biomekit/data/rivers.json', import.meta.url));
export const KINDS = Object.freeze(['river', 'lake', 'pond', 'sea', 'puddle']);
export const NUMBERS = Object.freeze(['murk', 'milk', 'foam', 'shoreFoam', 'flow', 'ripple', 'scum', 'waves', 'wavelength', 'clarity', 'reflect', 'caustics', 'glow', 'riffles', 'ice']);

const lerp = (a, b, t) => a + (b - a) * t;
export const linearRGB = h => { const n = parseInt(h.slice(1), 16); return [16, 8, 0].map(s => { const c = ((n >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); };

/** A Biome Kit river style as a water look: its own water numbers, plus what a river needs that rivers.json leaves to
 *  the drawer (no waves; clearer water shows the bed further down; riffles from its shallows). */
function riverLook(id, s) {
  const w = s.water, sh = s.shallows || {};
  return {
    id, label: s.label, about: s.about, kinds: ['river'], source: 'river',
    shallow: w.shallow, deep: w.deep, murk: w.murk, milk: w.milk, foam: w.foam, shoreFoam: Math.min(1, 0.1 + w.foam * 0.35), flow: w.flow,
    ripple: w.ripple, scum: w.scum, waves: 0, wavelength: 3, clarity: +lerp(3.2, 0.35, w.murk).toFixed(2), reflect: 0.5,
    caustics: +((1 - w.murk) * (1 - w.milk)).toFixed(2), glow: 0, ice: 0, riffles: sh.riffles ?? 0.3, shallowWidth: sh.width ?? 1.5,
  };
}
function waterLook(id, s) {
  return { id, label: s.label, about: s.about, kinds: s.kinds, source: 'water', ...Object.fromEntries(NUMBERS.map(k => [k, s[k] ?? 0])), shallow: s.shallow, deep: s.deep };
}

const ALL = new Map();
for (const [id, s] of Object.entries(RIVER_DATA.styles)) ALL.set(id, riverLook(id, s));
for (const [id, s] of Object.entries(WATER_DATA.styles)) {
  if (ALL.has(id)) throw new Error(`waterkit: style id "${id}" is both a river style and a water style`);
  ALL.set(id, waterLook(id, s));
}

export const waterStyles = (kind = null) => [...ALL.values()].filter(s => !kind || s.kinds.includes(kind)).map(({ id, label, about, kinds, source }) => ({ id, label, about, kinds, source }));
export function waterStyle(id) {
  if (id && typeof id === 'object') return id;                 // already a look
  const s = ALL.get(id);
  if (!s) throw new Error(`waterkit: no water style "${id}" (waterStyles() lists them)`);
  return { ...s };
}
/** The style a biome's water of one kind wears. Rivers follow the Biome Kit's own table (rivers.json biomes). */
export function styleFor(kind, biome = null, { frozen = false } = {}) {
  if (!KINDS.includes(kind)) throw new Error(`waterkit: no kind of water "${kind}" (${KINDS.join(', ')})`);
  if (kind === 'river') return waterStyle(RIVER_DATA.biomes[biome] || RIVER_DATA.default);
  if (frozen && WATER_DATA.frozen?.[kind]) return waterStyle(WATER_DATA.frozen[kind]);   // S7: the winter look (rivers keep flowing)
  const t = WATER_DATA.biomes[kind];
  return waterStyle(t[biome] || t.default);
}
