// Realm Kit — the one worker script. { op: 'generate', brief, seed } makes the realm (and sends its data back);
// { op: 'load', data } takes a realm's data; { op: 'node', node } builds one ground piece; { op: 'map', px, mode }
// paints the map; { op: 'tile', opts } one piece of the full map / minimap (W4, js/maptile.js); { op: 'heights', x0, z0, nx, nz, step } a grid of ground heights; { op: 'detail', tx, tz, step, low } one tile of grass, rocks and small props
// (js/detail.js). Every reply carries the request id.
import { generateRealm, realmFromData, realmFields, realmBaseRows } from './realm.js';
import { buildNode, NODE_BUFFERS } from './nodebuild.js';
import { renderMap } from './mapimage.js';
import { renderTile } from './maptile.js';
import { plantTile } from './plant.js';
import { detailTile, DETAIL_TILE } from './detail.js';
import { townPlan, townBatch, townShapes, bridgeParts } from './townbuild.js';

let realm = null;
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.op === 'fields') {
      // W1: the physics fields alone (plates, sea level, wind and rain), handed to the other workers
      const d = realmFields(m.brief, m.seed).data();
      self.postMessage({ id: m.id, fields: d });
    } else if (m.op === 'baseRows') {
      // W1: a band of the world grid's first stage (base + uplift, rock hardness, rain, lake bias)
      const rows = realmBaseRows(m.brief, m.seed, m.fields, m.j0, m.j1, m.o0, m.o1);
      delete rows.region;           // (kept in this worker for its next band)
      self.postMessage({ id: m.id, rows }, [rows.G.buffer, rows.E.buffer, rows.rain.buffer, rows.lakeBias.buffer, rows.outer.buffer]);
    } else if (m.op === 'generate') {
      realm = generateRealm(m.brief, m.seed, { fields: m.fields || null, base: m.base || null, onStage: (stage, ms) => self.postMessage({ id: m.id, progress: stage, ms }) });
      const data = realm.data();
      self.postMessage({ id: m.id, data: { json: data.json, buffers: Object.fromEntries(Object.entries(data.buffers).map(([k, v]) => [k, v.slice()])) } });
    } else if (m.op === 'load') {
      realm = realmFromData(m.data);
      self.postMessage({ id: m.id, ok: true });
    } else if (m.op === 'gedits') {
      // H4: the player edits list (js/groundedits.js toJSON) — every worker holds the same one as the page
      realm.edits.load(m.json);
      self.postMessage({ id: m.id, ok: true, n: realm.edits.count });
    } else if (m.op === 'clearedRocks') {
      // H4: rocks a clearing took (the felled list's 'rock.*' ids): left out of every detail tile, edit or none
      realm.clearedRocks = new Set(m.ids || []);
      self.postMessage({ id: m.id, ok: true });
    } else if (m.op === 'editCleared') {
      // H4: what one edit takes — every tree and shrub, and every rock (at the page's detail quality), standing on it
      const rec = realm.edits.get(m.edit), trees = [], rocks = [];
      if (rec) {
        const [x0, z0, x1, z1] = realm.edits.bounds(rec), T = 128;
        for (let j = Math.floor(z0 / T); j <= Math.floor(z1 / T); j++) for (let i = Math.floor(x0 / T); i <= Math.floor(x1 / T); i++)
          for (const c of plantTile(realm, i * T, j * T, T).cleared) if (c[3] === rec.id) trees.push(c);
        const D = DETAIL_TILE;
        for (let j = Math.floor(z0 / D); j <= Math.floor(z1 / D); j++) for (let i = Math.floor(x0 / D); i <= Math.floor(x1 / D); i++)
          for (const c of detailTile(realm, i * D, j * D, m.detail || {}).cleared) if (c[3] === rec.id) rocks.push(c);
      }
      self.postMessage({ id: m.id, trees, rocks });
    } else if (m.op === 'node') {
      const t0 = performance.now();
      const out = buildNode(realm, m.node);
      out.ms = performance.now() - t0;
      self.postMessage({ id: m.id, node: out }, NODE_BUFFERS.map(k => out[k].buffer));
    } else if (m.op === 'heights') {
      // a grid of ground heights (the near water window's ground: js/water3d.js)
      const { x0, z0, nx, nz, step } = m, out = new Float32Array(nx * nz), w = Math.max(2, step);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) out[j * nx + i] = realm.heightAt(x0 + i * step, z0 + j * step, w);
      self.postMessage({ id: m.id, heights: out }, [out.buffer]);
    } else if (m.op === 'trees') {
      const r = plantTile(realm, m.tx, m.tz, m.size);
      self.postMessage({ id: m.id, trees: r.trees, kinds: r.kinds, drawn: r.drawn }, [r.trees.buffer, r.drawn.buffer]);
    } else if (m.op === 'detail') {
      // the ground detail of one 64 m tile: lattice heights, what grows, rocks and small props (js/detail.js)
      const t0 = performance.now(), r = detailTile(realm, m.tx, m.tz, { step: m.step, low: m.low, lod: m.lod ?? (m.low ? 2 : 1) });
      self.postMessage({ id: m.id, h: r.h, mask: r.mask, items: r.items, cols: r.cols, cells: r.cells, counts: r.counts, ms: performance.now() - t0 }, [r.h.buffer, r.mask.buffer, r.items.buffer, r.cols.buffer]);
    } else if (m.op === 'tile') {
      // W4: one piece of the map at the zoom it is shown at (js/maptile.js)
      const t0 = performance.now(), r = renderTile(realm, m.opts);
      self.postMessage({ id: m.id, img: r.img, ms: performance.now() - t0 }, [r.img.buffer]);
    } else if (m.op === 'townShapes') {
      // W3 / S3: a town's stand-ins (js/townbuild.js), its layout (kept here), a batch of its parts, a bridge's parts
      self.postMessage({ id: m.id, shapes: townShapes(realm, m.town, m.tier) });
    } else if (m.op === 'townPlan') {
      self.postMessage({ id: m.id, ...townPlan(realm, m.town, m.quality, m.tier, m.sites) });
    } else if (m.op === 'townBatch') {
      self.postMessage({ id: m.id, items: townBatch(realm, m.town, m.k, m.quality, m.tier, m.sites) });
    } else if (m.op === 'bridgeParts') {
      self.postMessage({ id: m.id, ...bridgeParts(realm, m.i, m.quality) });
    } else if (m.op === 'map') {
      const img = renderMap(realm, m.px, m.opts || {});
      self.postMessage({ id: m.id, img }, [img.buffer]);
    }
  } catch (err) {
    self.postMessage({ id: m.id, error: String(err && err.stack || err) });
  }
};
self.postMessage({ ready: true });
