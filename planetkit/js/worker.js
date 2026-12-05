// Planet Kit — builds ground patches and plans near-ground chunks off the main thread.
//   { id, body, node, N }          → { id, patch }   (a ground patch, js/chunk.js)
//   { id, type: 'dress', key, spacing } → { id, chunk } (Biome Kit planting for one chunk, js/nearplan.js)
//   { id, type: 'forest', key } → { id, chunk } (far forest clumps of one level-9 tile, js/forest.js)
import { BODIES } from './data.js';
import { makePlanetGen } from './planetgen.js';
import { makeMoonGen } from './moongen.js';
import { buildPatch, patchBuffers } from './chunk.js';
import { makePlanetPass } from './planetpass.js';
import { planChunk } from './nearplan.js';
import { planForestTile } from './forest.js';
import { launchSite } from './spot.js';

const gens = { planet: makePlanetGen(BODIES.planet), moon: makeMoonGen(BODIES.moon) };
// the planet pass (rivers, towns, roads): the same in every worker and on the page, so every patch carves the same rivers
const pass = makePlanetPass(gens.planet);
gens.planet.setFeatures(pass);
// the launch pad is a clearing (the page works out the same site from the same pass)
const site = launchSite(gens.planet, pass); if (site) pass.pads = [site.dir];
self.onmessage = e => {
  const { id, type, body, node, N } = e.data;
  try {
    const t0 = performance.now();
    if (type === 'dress') {
      const ch = planChunk(gens.planet, e.data.key, { spacing: e.data.spacing, density: e.data.density ?? 1 });
      ch.ms = performance.now() - t0;
      self.postMessage({ id, chunk: ch }, [ch.heights.buffer, ch.blocked.buffer]);
      return;
    }
    if (type === 'heights') {     // sea depths under a list of directions (js/sea.js)
      const D = e.data.dirs, n = D.length / 3, depths = new Float32Array(n), d = [0, 0, 0];
      for (let k = 0; k < n; k++) { d[0] = D[k * 3]; d[1] = D[k * 3 + 1]; d[2] = D[k * 3 + 2]; depths[k] = Math.max(0, -gens.planet.heightAt(d, e.data.spacing || 8)); }
      self.postMessage({ id, chunk: { depths } }, [depths.buffer]);
      return;
    }
    if (type === 'forest') {
      const t = planForestTile(gens.planet, e.data.key); t.ms = performance.now() - t0;
      self.postMessage({ id, chunk: t }, t.rings.map(r => r.buffer));
      return;
    }
    const p = buildPatch(gens[body], node, N);
    p.ms = performance.now() - t0;
    self.postMessage({ id, patch: p }, patchBuffers(p));
  } catch (err) {
    self.postMessage({ id, error: String(err?.stack || err) });
  }
};
self.postMessage({ ready: true });
