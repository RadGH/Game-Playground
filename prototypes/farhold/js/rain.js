// Farhold round 23 — rain that looks like rain, snow that drifts, and things blowing in the wind.
//
//   const precip = createPrecipitation(scene, gfx);        // gfx from js/gfx.js
//   precip.update(dt, { camera, weather: blended, wind, terrain, colour, flash, indoors, biome });
//
// MOVED 2026-11-30: this rain now lives in the Tree Kit as the playground's ONE weather (treekit/js/weather-fx.js —
// streaks, splashes, sheets, snow and blown things, plus crowns, mist, spray, drips and wet ground there). Oathwild used
// this file by path and now imports the Tree Kit's; Farhold (abandoned 2026-11-30) keeps working through this door, with
// its own biome table deciding what the wind blows along the ground.
import { createPrecipitation as makePrecipitation } from '../../../treekit/js/weather-fx.js';
import { BIOMES } from '../../../worldgen/js/biomes.js';

/** What the wind blows along the ground here: `{ kind, a, b, amount }`, or null. */
export function debrisFor(biomeKey) {
  const b = BIOMES.find(x => x.key === biomeKey);
  const tags = b?.tags || [];
  if (!b || tags.includes('water')) return null;
  if (tags.includes('cold') && !tags.includes('forest')) return { kind: 'spindrift', a: '#f4f8ff', b: '#dce8f4', amount: 1 };
  if (biomeKey === 'volcanic' || biomeKey === 'ashPlain') return { kind: 'ash', a: '#6a6260', b: '#3a3432', amount: 1 };
  if (tags.includes('dry') || biomeKey === 'beach') return { kind: 'dust', a: '#c8a878', b: '#a88a60', amount: 1 };
  if (tags.includes('forest') || tags.includes('fertile') || tags.includes('open')) return { kind: 'leaves', a: '#6a8a3a', b: '#c0802a', amount: 1 };
  return { kind: 'dust', a: '#a09478', b: '#807058', amount: 0.6 };
}

export function createPrecipitation(scene, gfx) {
  return makePrecipitation(scene, gfx, { debrisFor });
}
