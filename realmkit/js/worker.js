// Realm Kit — the one worker script. { op: 'generate', brief, seed } makes the realm (and sends its data back);
// { op: 'load', data } takes a realm's data; { op: 'node', node } builds one ground piece; { op: 'map', px, mode }
// paints the map. Every reply carries the request id.
import { generateRealm, realmFromData } from './realm.js';
import { buildNode, NODE_BUFFERS } from './nodebuild.js';
import { renderMap } from './mapimage.js';
import { plantTile } from './plant.js';

let realm = null;
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.op === 'generate') {
      realm = generateRealm(m.brief, m.seed, { onStage: (stage, ms) => self.postMessage({ id: m.id, progress: stage, ms }) });
      const data = realm.data();
      self.postMessage({ id: m.id, data: { json: data.json, buffers: Object.fromEntries(Object.entries(data.buffers).map(([k, v]) => [k, v.slice()])) } });
    } else if (m.op === 'load') {
      realm = realmFromData(m.data);
      self.postMessage({ id: m.id, ok: true });
    } else if (m.op === 'node') {
      const t0 = performance.now();
      const out = buildNode(realm, m.node);
      out.ms = performance.now() - t0;
      self.postMessage({ id: m.id, node: out }, NODE_BUFFERS.map(k => out[k].buffer));
    } else if (m.op === 'trees') {
      const r = plantTile(realm, m.tx, m.tz, m.size);
      self.postMessage({ id: m.id, trees: r.trees, kinds: r.kinds }, [r.trees.buffer]);
    } else if (m.op === 'map') {
      const img = renderMap(realm, m.px, m.opts || {});
      self.postMessage({ id: m.id, img }, [img.buffer]);
    }
  } catch (err) {
    self.postMessage({ id: m.id, error: String(err && err.stack || err) });
  }
};
self.postMessage({ ready: true });
