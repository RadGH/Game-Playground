// Planet Kit — plans bridge regions off the main thread (js/crossings.js planCrossingRegion: ~0.4 s each, most of it
// sampling the drawn ground into the Net Kit's grid). Builds the same planet + planet pass as the page and js/worker.js.
//   → { type: 'region', id, crossing, opts }     ← { type: 'region', id, data }  |  { type: 'error', id, error }
import { BODIES } from './data.js';
import { makePlanetGen } from './planetgen.js';
import { makePlanetPass } from './planetpass.js';
import { planCrossingRegion } from './crossings.js';

const gen = makePlanetGen(BODIES.planet);
gen.setFeatures(makePlanetPass(gen));
self.onmessage = e => {
  const { type, id, crossing, opts } = e.data;
  if (type !== 'region') return;
  try { self.postMessage({ type: 'region', id, data: planCrossingRegion(gen, crossing, opts || {}) }); }
  catch (err) { self.postMessage({ type: 'error', id, error: String(err?.stack || err) }); }
};
self.postMessage({ type: 'ready' });
