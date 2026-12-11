// Tree Kit — PERCHES (S7, 2026-12-11): where a bird can sit on a tree and be SEEN — on top of the leaves, not inside
// them. Measured from the tree as it is built: the leaf tufts are camera-facing cards round a centre (aSize = the card's
// size), so the top of the painted clump is about its centre + 0.6 × its size (corners at ±1 size; tufts.js reckons the leaves reach 0.8). The crown's highest tufts in each patch
// (~1.4 m) that stand above their neighbours are the perches; the trunk's top for a tree with no leaves (a snag).
//
//   crownPerches(t, { count = 8 })  → [[x, y, z], …] in the tree's own units (as buildStoryTree built it; a game that
//                                     scales and turns the tree applies the same to these points)
// The old rule (Fauna Kit / Realm Kit: 80–98 % of the height, near the trunk) put birds INSIDE the big crowns: the
// tufts reach 5–15 % above the tree's height (an oak 13.8 m tall has leaves to 15.4 m).
const CELL = 1.4;

export function crownPerches(t, { count = 8 } = {}) {
  const g = t.tufts || t.foliage;
  if (!g) {
    const h = t.height || t.scaleHeight || 5;
    return [[0, h, 0]];
  }
  const P = g.getAttribute('position'), S = g.getAttribute('aSize');
  const top = new Map();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), y = P.getY(i) + (S ? 0.6 * S.getX(i) : 0);
    const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL), c = top.get(k);
    if (!c || c[1] < y) top.set(k, [x, y, z]);
  }
  // a patch higher than every neighbouring patch: the bird is on a crest of the crown, visible from the side
  const peaks = [];
  for (const [k, p] of top) {
    const [i, j] = k.split(',').map(Number);
    let peak = true;
    for (let b = -1; b <= 1 && peak; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const n = top.get((i + a) + ',' + (j + b)); if (n && n[1] > p[1]) { peak = false; break; } }
    if (peak) peaks.push(p);
  }
  peaks.sort((a, b) => b[1] - a[1]);
  const out = [];
  // clear above: no tuft's middle within 0.6 m sideways higher than the perch (else the bird sits under leaves)
  const clear = p => { for (let i = 0; i < P.count; i++) if (P.getY(i) > p[1] && Math.abs(P.getX(i) - p[0]) < 0.6 && Math.abs(P.getZ(i) - p[2]) < 0.6 && Math.hypot(P.getX(i) - p[0], P.getZ(i) - p[2]) < 0.6) return false; return true; };
  const add = list => { for (const p of list) { if (out.length >= count) break; if (out.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < CELL * 1.5) || !clear(p)) continue; out.push([+p[0].toFixed(3), +p[1].toFixed(3), +p[2].toFixed(3)]); } };
  add(peaks);
  // a narrow crown (a birch, a poplar) has one crest: fill up with the highest patches round it (still on the leaves)
  if (out.length < Math.min(3, count)) add([...top.values()].sort((a, b) => b[1] - a[1]));
  return out;
}
