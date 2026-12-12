// Realm Kit — makes the clouds' 3D noise off the page's thread (js/cloudnoise.js), sends the pictures back (transferred).
import { cloudNoise3D } from './cloudnoise.js';
self.onmessage = e => {
  const { n = 64, m = 32, seed = 7 } = e.data || {};
  const t0 = performance.now();
  const r = cloudNoise3D(n, m, seed);
  self.postMessage({ ...r, ms: Math.round(performance.now() - t0) }, [r.base.buffer, r.detail.buffer]);
};
