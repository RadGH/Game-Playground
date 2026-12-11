// Realm Kit S3c — the Fauna Kit's bird and small-animal bodies built off the main thread (birdMesh / critterMesh are
// pure; the first group of a kind and look was a 5–35 ms build on the page). js/fauna3d.js asks with the needs from
// faunakit draw.js bodiesFor(); the answer is handed in with handBody().
import { birdMesh } from '../../faunakit/js/birds.js';
import { critterMesh } from '../../faunakit/js/critters.js';

self.onmessage = ({ data }) => {
  const { id, need } = data;
  try {
    const m = need.type === 'bird' ? birdMesh(need.spec, need.quality) : critterMesh(need.spec, need.quality);
    const a = m.arrays, out = {};
    for (const [k, v] of Object.entries(a)) out[k] = v;
    const transfer = Object.values(out).filter(v => ArrayBuffer.isView(v)).map(v => v.buffer).filter((b, i, l) => l.indexOf(b) === i);
    self.postMessage({ id, mesh: { arrays: out, wingSpan: m.wingSpan, height: m.height, tilt: m.tilt, flyNeck: m.flyNeck, measure: m.measure ? { length: m.measure.length } : null } }, transfer);
  } catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
};
