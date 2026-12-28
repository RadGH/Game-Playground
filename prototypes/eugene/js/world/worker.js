// Eugene Drive — the chunk worker: fetches a square and its neighbours, builds everything drawn in it with Road Kit
// (js/world/chunkbuild.js) and hands back plain arrays (transferred, not copied).
//   in:  { type: 'init', world, heights (ArrayBuffer), land (ArrayBuffer), base (URL of data/) }
//        { type: 'build', i, j, quality, id }
//   out: { type: 'ready' } · { type: 'chunk', id, i, j, chunk (decoded data), roads, buildings, ground, colors, items, trees, stats }
//        { type: 'empty', id, i, j } · { type: 'error', id, i, j, message }
import { decodeChunk, heightSampler, landSampler, chunkKey, LAND } from './format.js';
import { buildChunk, GN, GSTEP } from './chunkbuild.js';

let world = null, base = '', groundAt = null, landAt = null;
const decoded = new Map();          // key → Promise(decoded chunk | null)
const LANDRGB = LAND.map(l => { const n = parseInt(l.color.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; });

function getChunk(i, j) {
  const k = chunkKey(i, j);
  if (!world.chunks[k]) return Promise.resolve(null);
  if (!decoded.has(k)) decoded.set(k, fetch(`${base}chunks/c${i}_${j}.json`).then(r => r.ok ? r.json() : null).then(raw => (raw ? decodeChunk(raw, world) : null)).catch(() => null));
  // keep the cache small: forget the oldest
  if (decoded.size > 90) decoded.delete(decoded.keys().next().value);
  return decoded.get(k);
}

/** Ground colours per 4 m point from the land classes (blended over the 16 m cells), with a little world-space noise. */
function groundColors(G) {
  const n = G.n, col = new Float32Array(n * n * 3);
  const st = world.land.step;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = G.x0 + i * G.step, z = G.z0 + j * G.step;
    // bilinear over the four nearest cells' colours
    const fx = (x - world.land.x0) / st - 0.5, fz = (z - world.land.z0) / st - 0.5, ci = Math.floor(fx), cj = Math.floor(fz), tx = fx - ci, tz = fz - cj;
    let r = 0, g = 0, b = 0;
    for (const [a, c, w] of [[0, 0, (1 - tx) * (1 - tz)], [1, 0, tx * (1 - tz)], [0, 1, (1 - tx) * tz], [1, 1, tx * tz]]) {
      const L = landAt(world.land.x0 + (ci + a + 0.5) * st, world.land.z0 + (cj + c + 0.5) * st);
      const q = LANDRGB[L] || LANDRGB[0]; r += q[0] * w; g += q[1] * w; b += q[2] * w;
    }
    const v = 0.9 + 0.1 * Math.sin(x * 0.021 + Math.sin(z * 0.013) * 2) * Math.sin(z * 0.017 + x * 0.004) + 0.05 * Math.sin(x * 0.11 + z * 0.07);
    const k = (j * n + i) * 3;
    col[k] = r * v; col[k + 1] = g * v; col[k + 2] = b * v;
  }
  return col;
}

self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'init') {
    world = m.world; base = m.base;
    groundAt = heightSampler(world.height, new Int16Array(m.heights));
    landAt = landSampler(world.land, new Uint8Array(m.land));
    self.postMessage({ type: 'ready' });
    return;
  }
  if (m.type === 'build') {
    try {
      const c = await getChunk(m.i, m.j);
      if (!c) { self.postMessage({ type: 'empty', id: m.id, i: m.i, j: m.j }); return; }
      const nb = (await Promise.all([[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([a, b]) => getChunk(m.i + a, m.j + b)))).filter(Boolean);
      const r = buildChunk(c, nb, { groundAt, landAt, quality: m.quality, exits: world.exits });
      const roads = [], transfer = [];
      for (const [key, P] of r.roads) {
        if (!P.i.length) continue;
        const p = Float32Array.from(P.p), u = Float32Array.from(P.u), col = Float32Array.from(P.c), idx = Uint32Array.from(P.i);
        roads.push([key, p, u, col, idx]); transfer.push(p.buffer, u.buffer, col.buffer, idx.buffer);
      }
      const B = r.buildings; transfer.push(B.p.buffer, B.u.buffer, B.a.buffer, B.c.buffer, B.n.buffer, B.i.buffer);
      const colors = groundColors(r.ground); transfer.push(colors.buffer, r.ground.h.buffer);
      self.postMessage({ type: 'chunk', id: m.id, i: m.i, j: m.j, chunk: c, roads, buildings: B, ground: r.ground, colors, items: r.items, trees: r.trees, stats: r.stats }, transfer);
    } catch (err) {
      self.postMessage({ type: 'error', id: m.id, i: m.i, j: m.j, message: String(err?.stack || err) });
    }
  }
};
export { GN, GSTEP };
