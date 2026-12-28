// Far Wilds C1 — each outer ring's own travel trouble (data/hazards.json; a ring names it with `challenge` in
// data/bands.json). Pure: the page says where you are and what eases the trouble; this says how full the meter is and
// what a full meter does. The ONE reader of data/hazards.json.
//
//   hazardOf(D, ringId)                      → the ring's trouble { id, name, fill, empty, ward, eases, full, … } or null
//   wardOf(D, fw, kind)                      → 0..wardCap: how much the hero's artifacts + travel gear slow the meter
//   hazardState(fw)                          → fw.hazard { v: 0..1 per kind, full: { kind: true } }
//   stepHazard(D, fw, dt, ctx)               → { kind, v, full, became, eased, rate } one step
//        ctx = { ring, water, night, shade, waystone, glide, dungeon }  (true = that eases it here)
//   hazardEffects(D, fw)                     → { hurt, element, slow, noRegen, kinds }  what the full meters do now
//   wardCount(D, fw)                         → how many kinds of trouble the hero carries a ward for (the ring artifacts)
import { artifactAdds } from './travel.js';

const H = D => D.hazards;

export function hazardOf(D, ringId) {
  const ring = D.bands.rings.find(r => r.id === ringId);
  const id = ring?.challenge;
  const K = id && H(D)?.kinds?.[id];
  return K ? { id, ...K } : null;
}

export function wardOf(D, fw, kind) {
  const K = H(D)?.kinds?.[kind];
  if (!K) return 0;
  const v = artifactAdds(D, fw)[K.ward] || 0;
  return Math.max(0, Math.min(H(D).wardCap ?? 0.85, v));
}

export function hazardState(fw) {
  const h = (fw.hazard ||= {});
  h.v ||= {}; h.full ||= {};
  return h;
}

/** One step. Every kind not in this ring empties as if eased (you left its ring). */
export function stepHazard(D, fw, dt, ctx = {}) {
  const st = hazardState(fw), here = hazardOf(D, ctx.ring);
  let out = null;
  for (const [id, K] of Object.entries(H(D)?.kinds || {})) {
    const v0 = st.v[id] || 0;
    const inRing = here?.id === id;
    const eased = !inRing || (K.eases || []).some(e => ctx[e]);
    const rate = eased ? -1 / Math.max(1, K.empty) : (1 - wardOf(D, fw, id)) / Math.max(1, K.fill) * (H(D).fillK || 1);      // (C2 fillK: the season's pace)
    const v = Math.max(0, Math.min(1, v0 + rate * dt));
    if (v <= 0) delete st.v[id]; else st.v[id] = Math.round(v * 10000) / 10000;
    const wasFull = !!st.full[id];
    if (v >= 1) st.full[id] = true;
    else if (v < (H(D).release ?? 0.6)) delete st.full[id];
    if (inRing) out = { kind: id, name: K.name, v, full: !!st.full[id], became: !wasFull && !!st.full[id], eased, rate };
  }
  return out || { kind: null, v: 0, full: false, became: false, eased: true, rate: 0 };
}

export function hazardEffects(D, fw) {
  const st = hazardState(fw), out = { hurt: 0, element: null, slow: 0, noRegen: false, kinds: [] };
  for (const id of Object.keys(st.full)) {
    const F = H(D)?.kinds?.[id]?.full; if (!F) continue;
    out.kinds.push(id);
    if (F.hurt) { out.hurt += F.hurt; out.element ||= F.element || null; }
    if (F.slow) out.slow = Math.max(out.slow, F.slow);
    if (F.noRegen) out.noRegen = true;
  }
  return out;
}

export function wardCount(D, fw) {
  const add = artifactAdds(D, fw);
  return Object.values(H(D)?.kinds || {}).filter(K => (add[K.ward] || 0) >= 0.5).length;
}
