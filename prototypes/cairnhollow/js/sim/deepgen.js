// Cairnhollow — carving the Deep Hall into a new world (R4b; pure, no sim: the page's preview uses it too). See js/sim/deep.js.
import { W, D, M, S as ST, idx } from './consts.js';
import { makeRng, hash } from './rng.js';

/** Carve the hall and its vault into the rock at y = 1 under the north-west. → spots.deep */
export function planDeep(g, seed) {
  const r = makeRng(hash(seed, 'deep'));
  const sx = W / 40, sz = D / 40, y = 1;
  const x0 = Math.round(4 * sx) + r.int(0, 2), z0 = Math.round(4 * sz) + r.int(0, 2);
  const HW = 9, HD = 6, VW = 4, VD = 3;                  // hall 9 × 6 inside, vault 4 × 3
  const hall = [], vault = [], ring = [];
  const ok = (x, z) => x > 0 && z > 0 && x < W - 1 && z < D - 1;
  const set = (x, z, m, list) => { if (!ok(x, z)) return; const i = idx(x, y, z); g.mat[i] = m; g.fluid[i] = 0; g.fkind[i] = 0; g.flags[i] = 0; if (list) list.push(i); };
  // the ring of ancient stone (one wider than the rooms), the ceiling over them, then the rooms
  for (let z = z0 - 1; z <= z0 + HD; z++) for (let x = x0 - 1; x <= x0 + HW + VW + 1; x++) { set(x, z, M.ANCIENT, ring); if (ok(x, z)) g.mat[idx(x, y + 1, z)] = M.ANCIENT; }
  for (let z = z0; z < z0 + HD; z++) for (let x = x0; x < x0 + HW; x++) set(x, z, M.AIR, hall);
  for (let z = z0 + 1; z < z0 + 1 + VD; z++) for (let x = x0 + HW + 1; x < x0 + HW + 1 + VW; x++) set(x, z, M.AIR, vault);
  // pillars: two rows down the hall
  for (const px of [x0 + 2, x0 + 4, x0 + 6]) for (const pz of [z0 + 1, z0 + HD - 2]) { const i = idx(px, y, pz); g.mat[i] = M.ANCIENT; const k = hall.indexOf(i); if (k >= 0) hall.splice(k, 1); }
  // the vault's sealed door, in the wall between them
  const door = idx(x0 + HW, y, z0 + 2); g.mat[door] = M.AIR; g.struct[door] = ST.VAULT;
  // deepsilver in the rock round about (never in the ancient stone itself)
  const silver = [];
  for (let z = z0 - 4; z <= z0 + HD + 3; z++) for (let x = x0 - 4; x <= x0 + HW + VW + 4; x++) for (const yy of [1, 2]) {
    if (!ok(x, z)) continue; const i = idx(x, yy, z);
    if ((g.mat[i] === M.STONE || g.mat[i] === M.DARK) && r.chance(0.07)) { g.mat[i] = M.DEEPSILVER; silver.push(i); }
  }
  return { hall, vault, door, ring: ring.filter(i => g.mat[i] === M.ANCIENT), silver, x0, z0, y };
}

