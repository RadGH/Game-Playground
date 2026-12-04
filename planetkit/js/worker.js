// Planet Kit — builds ground patches off the main thread. One message in ({ id, body, node, N }), one patch out.
import { BODIES } from './data.js';
import { makePlanetGen } from './planetgen.js';
import { makeMoonGen } from './moongen.js';
import { buildPatch, patchBuffers } from './chunk.js';

const gens = { planet: makePlanetGen(BODIES.planet), moon: makeMoonGen(BODIES.moon) };
self.onmessage = e => {
  const { id, body, node, N } = e.data;
  try {
    const t0 = performance.now();
    const p = buildPatch(gens[body], node, N);
    p.ms = performance.now() - t0;
    self.postMessage({ id, patch: p }, patchBuffers(p));
  } catch (err) {
    self.postMessage({ id, error: String(err?.stack || err) });
  }
};
self.postMessage({ ready: true });
