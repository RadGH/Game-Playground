// The sim worker. M0: owns the planet (macro map + chunk store) and hands chunks to the page.
// Later milestones add the cell rules, the town, logistics… — all PURE modules this file wires up.
//
// Messages in:  { t: 'init', settings, materials }      → { t: 'ready', macro: {...arrays} }
//               { t: 'chunks', want: [[cx, cy], ...] }    → { t: 'chunks', list: [chunk payloads] }
// Arrays are COPIED into the reply and transferred, so the worker's own chunk stays authoritative.

import { generateMacro } from '../planet/macro.js';
import { createChunkGen, LAYERS } from '../planet/chunkgen.js';
import { createChunkStore } from '../planet/chunks.js';
import { compileMaterials } from '../sim/materials.js';

let macro = null, gen = null, store = null;

self.onmessage = e => {
  const m = e.data;
  try {
    if (m.t === 'init') {
      const M = compileMaterials(m.materials);
      const t0 = performance.now();
      macro = generateMacro(m.settings);
      gen = createChunkGen(macro, M);
      store = createChunkStore(gen);
      const out = {
        seed: macro.seed, width: macro.width, height: macro.height, macroCell: macro.macroCell, mw: macro.mw, mh: macro.mh,
        sea: macro.sea, top: macro.top, iceRows: macro.iceRows,
        elev: macro.elev.slice(), biome: macro.biome.slice(), river: macro.river.slice(), site: macro.site.slice(),
        ms: performance.now() - t0,
      };
      self.postMessage({ t: 'ready', macro: out }, [out.elev.buffer, out.biome.buffer, out.river.buffer, out.site.buffer]);
    } else if (m.t === 'chunks') {
      const list = [], transfer = [];
      for (const [cx, cy] of m.want) {
        const c = store.get(cx, cy); if (!c) continue;
        const p = { cx: c.cx, cy: c.cy, version: c.version };
        for (const k of LAYERS) { p[k] = c[k].slice(); transfer.push(p[k].buffer); }
        list.push(p);
      }
      self.postMessage({ t: 'chunks', list }, transfer);
    }
  } catch (err) {
    self.postMessage({ t: 'error', message: String(err && err.stack || err) });
  }
};
