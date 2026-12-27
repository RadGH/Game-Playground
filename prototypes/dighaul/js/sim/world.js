// Dig and Haul: the ground from a seed. Same seed, same ground. Layers by depth with wavy borders, patches of other
// rock, ore bodies from smooth noise (plentiful: digging is the easy part), caves in the clay and great hollows at the
// bottom, hot zones round hot rock, and a sure first seam beside HQ.
import { W, H, G, N, HQ, hash2 } from './defs.js';

const smooth = t => t * t * (3 - 2 * t);
function vnoise(x, y, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
  const a = hash2(x0, y0, s), b = hash2(x0 + 1, y0, s), c = hash2(x0, y0 + 1, s), d = hash2(x0 + 1, y0 + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
/** Two octaves, stretched back to about 0..1 so thresholds mean a share of tiles. */
export function field(x, y, f, s) { const v = vnoise(x * f, y * f, s) * 0.68 + vnoise(x * f * 2.3 + 17, y * f * 2.3 + 5, s + 101) * 0.32; return Math.min(1, Math.max(0, (v - 0.5) * 1.45 + 0.5)); }

export function generate(seed, D) {
  const tile = new Uint8Array(N), ore = new Uint8Array(N), rich = new Uint8Array(N), hot = new Uint8Array(N);
  const R = D.rockId, s0 = seed >>> 0;
  const layerOf = (x, y) => { const d = y - G + Math.round((vnoise(x * 0.11, 3, s0 + 7) - 0.5) * 5); let at = 0; for (let i = 0; i < D.layers.length; i++) if (d >= D.layers[i].from) at = i; return at; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = y * W + x, d = y - G;
    if (x === 0 || x === W - 1) { tile[c] = R.bedrock; continue; }
    if (y < G) { if (y >= G - 2 && x >= HQ.x0 && x <= HQ.x1) tile[c] = R.hqwall; continue; }
    if (d >= D.bedrock + Math.round((vnoise(x * 0.2, 9, s0) - 0.5) * 3)) { tile[c] = R.bedrock; continue; }
    if (d <= 1 && x >= HQ.intakes[0] && x <= HQ.intakes[1]) { tile[c] = R.foundation; continue; }
    const li = layerOf(x, y), L = D.layers[li];
    let rock = R[L.rock];
    L.patch.forEach((p, i) => { if (field(x, y, p.f, s0 + 31 + li * 13 + i * 7) > p.t) rock = R[p.k]; });
    if (L.caves && field(x, y * 1.25, L.caves.f, s0 + 977 + li) > L.caves.t && d < D.bedrock - 2) { tile[c] = 0; continue; }
    tile[c] = rock;
    if (D.rocks[rock].flows) continue;                                   // (gravel beds carry no ore: they are the hazard)
    let got = 0, best = 0;
    if (d >= D.vault.from) { const n = field(x, y, D.vault.f, s0 + 4441); if (n > D.vault.t) { got = D.lumpId[D.vault.ore]; best = n - D.vault.t; } }
    if (!got) L.ores.some((o, i) => { const n = field(x, y, o.f, s0 + 211 + li * 29 + i * 53); if (n > o.t) { got = D.lumpId[o.k]; best = n - o.t; return true; } return false; });
    if (got) { ore[c] = got; rich[c] = Math.min(6, 3 + Math.floor(best * 14) + (hash2(x, y, s0) > 0.7 ? 1 : 0)); }
  }
  // the first seam: a sure pocket of copper and coal a few tiles under the machine, in plain soil
  const set = (x, y, k, n) => { const c = y * W + x; tile[c] = R.soil; ore[c] = D.lumpId[k]; rich[c] = n; };
  for (let y = G; y < G + 8; y++) for (let x = 14; x <= 20; x++) { const c = y * W + x; tile[c] = R.soil; ore[c] = 0; rich[c] = 0; }
  set(16, G + 3, 'copper', 4); set(17, G + 3, 'copper', 5); set(18, G + 3, 'copper', 4); set(17, G + 4, 'copper', 4); set(16, G + 4, 'copper', 3);
  set(15, G + 5, 'coal', 4); set(16, G + 5, 'coal', 4); set(15, G + 6, 'coal', 3); set(18, G + 6, 'copper', 4); set(19, G + 6, 'coal', 4);
  // hot zones: within two tiles of hot rock
  for (let y = G; y < H; y++) for (let x = 1; x < W - 1; x++) if (tile[y * W + x] === R.hotrock) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx > 0 && xx < W - 1 && yy >= G && yy < H && Math.abs(dx) + Math.abs(dy) <= 3) hot[yy * W + xx] = 1; }
  return { tile, ore, rich, hot };
}
