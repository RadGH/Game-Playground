// Girderfall — how a part breaks into chunks. Pure. A box of size [sx, sy, sz] is cut by planes along its longer
// sides into at most eight boxes that fill it exactly (cuts a little off-centre, from the seed); a box already near
// the material's chunk size is not cut again.
const rnd = (seed, n) => { const x = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };

export function fracturePieces(size, mat, seed = 1, gen = 0) {
  if (!mat.piece || gen >= mat.gens) return null;
  const n = size.map(s => Math.max(1, Math.min(3, Math.round(s / mat.piece))));
  // thin sides are never split; keep the count at eight or fewer by trimming the busiest side
  for (let d = 0; d < 3; d++) if (size[d] < mat.piece * 0.6) n[d] = 1;
  while (n[0] * n[1] * n[2] > 8) { const d = n.indexOf(Math.max(...n)); n[d]--; }
  if (n[0] * n[1] * n[2] < 2) {
    const d = size.indexOf(Math.max(...size));
    if (size[d] < mat.piece * 0.9) return null;
    n[d] = 2;
  }
  const cuts = n.map((c, d) => { const at = [-size[d] / 2]; for (let i = 1; i < c; i++) at.push(-size[d] / 2 + size[d] * (i + (rnd(seed, d * 7 + i) - 0.5) * 0.36) / c); at.push(size[d] / 2); return at; });
  const out = [];
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    const lo = [cuts[0][i], cuts[1][j], cuts[2][k]], hi = [cuts[0][i + 1], cuts[1][j + 1], cuts[2][k + 1]];
    out.push({ at: lo.map((v, d) => (v + hi[d]) / 2), size: lo.map((v, d) => hi[d] - v) });
  }
  return out;
}

/** Energy (J) a hit needs to break a part of this size. By its volume — except a thin, wide slab (thinner than
 *  1/30 of its middle side: a high-rise floor plate; a house's roof boards are not), which breaks by bending: thickness squared times its long side.
 *  (R5, the owner on The Long Fall: "these flat rectangular pieces seem to be the toughest thing in the game" — a 14 m
 *  floor plate needed 1.5 MJ, more than its own fall from 40 m gave it.) */
export const breakEnergy = (size, mat) => {
  if (!mat.tough) return Infinity;
  const s = [...size].sort((a, b) => a - b), vol = s[0] * s[1] * s[2];
  return mat.tough * (0.5 + (s[0] < s[1] * 0.035 ? Math.min(vol, s[0] * s[0] * s[2] * (mat.slab ?? 6)) : vol));
};

/** The two halves of a part cut across its long side at `where` (-0.5..0.5 along it). The cut is moved toward the middle
 *  as far as it must be for both halves to keep some length (a cutter stuck near a column's foot still cuts it), and the
 *  gap closes up on a short part. */
export function cutInTwo(size, where = 0) {
  const d = size.indexOf(Math.max(...size)), L = size[d], least = Math.min(0.3, L * 0.12);
  const gap = Math.max(0, Math.min(2.2, L * 0.6, L - 2 * least)), room = Math.max(0, L / 2 - gap / 2 - least);
  const w = Math.max(-room, Math.min(room, where * L));
  const a = [...size], b = [...size], ca = [0, 0, 0], cb = [0, 0, 0];
  a[d] = L / 2 + w - gap / 2; b[d] = L / 2 - w - gap / 2;
  ca[d] = -L / 2 + a[d] / 2; cb[d] = L / 2 - b[d] / 2;
  return { axis: d, pieces: [{ at: ca, size: a }, { at: cb, size: b }] };
}
