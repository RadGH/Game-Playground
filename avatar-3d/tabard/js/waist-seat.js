// Tabard O11 (owner 2026-12-05, ref agent/refs/owner-female-belt-2026-12-05.png: "Several of the women's farm & town
// clothes have pants too high for the belt while the male is generally OK"): the belt sits on the PAINTED waistline.
// Belts are built for the hips (tb_prop.py shape 'belt', 11.5 cm above the pelvis bone on both bodies). Many of the
// woman's paintings put the trousers' top at her natural waist, 3-6 cm higher, so the belt rode low on the jeans. Each
// outfit whose waistline is painted above the belt now raises the belt there: data/waist-seat.json
// `seat[body][item]` = { dz, kx, ky, dy } — up dz metres, and narrowed (kx across, ky front-to-back, dy back) to hug the
// body at that height as snugly as it hugs the hips. `item` = the item that paints the hips (the torso_lower box: the
// trousers, or a dress that paints it); a colour copy uses its source's row (reskinOf). Written by
// `node tests/qa-waist.mjs all --fit` (it measures the painted line and the body); checked by the same tool in qa.sh.

const IDENT = { dz: 0, kx: 1, ky: 1, dy: 0 };

/** The item worn that paints the hips (torso_lower): the legs item, else whatever paints that box (a dress). */
export function hipItem(D, worn) {
  const paintsHips = id => {
    const it = id && D.items.items[id]; if (!it?.paint) return false;
    return (it.boxes || D.regions.slots[it.slot] || []).includes('torso_lower');
  };
  return ['legs', 'chest', 'tabard'].map(s => worn[s]).find(paintsHips) || null;
}

/** The seat for the belt on this body with these clothes ({ dz, kx, ky, dy }; the identity when none). */
export function beltSeat(D, body, worn) {
  const rows = D.waistSeat?.seat?.[body]; if (!rows) return IDENT;
  const id = hipItem(D, worn); if (!id) return IDENT;
  const it = D.items.items[id];
  return rows[id] || (it.reskinOf && rows[it.reskinOf]) || IDENT;
}

/** Put a belt holder on its seat: its socket (holder.userData.socket, the file's matrix) x up / narrowed in its own frame. */
export function seatHolder(THREE, holder, seat) {
  const base = holder.userData.socket; if (!base) return;
  const s = seat || IDENT;
  holder.matrix.copy(base);
  if (s.dz || s.dy || s.kx !== 1 || s.ky !== 1) holder.matrix.multiply(new THREE.Matrix4().makeTranslation(0, s.dy || 0, s.dz || 0).multiply(new THREE.Matrix4().makeScale(s.kx || 1, s.ky || 1, 1)));
  holder.matrixWorldNeedsUpdate = true;
}

/**
 * The painted waistline from a colour profile up the hips (tests/qa-waist.mjs measures it on the composed body paint).
 * prof[i] = mean [r, g, b] (0..1) at height ys0 + i * step cm above the pelvis bone (null = no hit); band = the belt's
 * [bottom, top] cm. The trousers are what the belt sits on: the paint under the belt must match the paint just under the
 * belt (else the belt is worn over another garment — a tunic, a gambeson, a robe — and there is no waistline to line up).
 * Going up from the belt's middle, the waistline is the FIRST height where the paint stops being that colour: the
 * `win` cm under it still match (within `same`), the `win` cm over it do not (by `edge` or more). Returns
 * { edge (cm) | null, strength, why }.
 */
export function waistline(prof, ys0, step, band, { win = 2, same = 0.18, edge = 0.2, reach = 10, under = 0.22 } = {}) {
  const at = y => Math.round((y - ys0) / step), W = Math.max(1, Math.round(win / step));
  const mean = (i0, i1) => { const c = [0, 0, 0]; let n = 0; for (let i = Math.max(0, i0); i <= Math.min(prof.length - 1, i1); i++) if (prof[i]) { for (let j = 0; j < 3; j++) c[j] += prof[i][j]; n++; } return n ? c.map(x => x / n) : null; };
  const dist = (p, q) => (p && q ? Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) : 0);
  const onBelt = mean(at(band[0] + 0.5), at(band[1] - 0.5)), below = mean(at(band[0] - 6), at(band[0] - 1));
  if (dist(onBelt, below) > under) return { edge: null, strength: 0, why: 'the belt is worn over another garment' };
  let best = { s: 0, y: null };
  for (let i = at((band[0] + band[1]) / 2); i < prof.length - W && ys0 + i * step <= band[1] + reach; i++) {
    if (dist(mean(i - W, i - 1), onBelt) > same) break;
    const s = dist(mean(i + 1, i + W), onBelt);
    if (s > best.s) best = { s, y: ys0 + i * step };
    if (s >= edge) return { edge: ys0 + i * step, strength: s, why: 'trousers end' };
  }
  return { edge: null, strength: best.s, why: 'no clear end over the belt' };
}
