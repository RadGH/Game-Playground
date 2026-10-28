// Fog of war = sensor range (PLAN §0.10, M2). Pure, node-tested. The fog field is quarter-res (one value per 4×4
// cells): 0 never seen (static), 1 seen before (last picture, greyed), 2 live. A quarter cell is LIVE when its middle
// is inside a sensor circle AND no thick smoke/steam/ash sits on it AND it is either daytime or the spot is lit.
// Live never drops to 0: once seen it is remembered (1).
//
// This lives with the stub world until M1's js/world/fog.js (or M3's sim) owns the field; the rule is the same and its
// tests (tests/fog.test.js) should move with it.

export const FOG_NEVER = 0, FOG_SEEN = 1, FOG_LIVE = 2;

/** Can a quarter cell be seen right now? */
export function sightAt({ inSensor, gas, light, daylight }, sight) {
  if (!inSensor) return false;
  if (gas >= sight.smokeBlocks) return false;
  if (daylight < sight.darkBelow && light < sight.litAbove) return false;
  return true;
}

/**
 * Update the fog field in place.
 * @param {Uint8Array} fog quarter-res fog field (qw × qh)
 * @param {object} p { qw, qh, sensors: [{x, y, r}] in cells, gas: Uint8Array, light: Uint8Array, daylight: 0..255 }
 * @param {object} sight console.json `sight` block
 * @returns {number} how many quarter cells changed
 */
export function updateFog(fog, { qw, qh, sensors, gas, light, daylight }, sight) {
  let changed = 0;
  const inside = new Uint8Array(qw * qh);
  for (const s of sensors) {
    const qx0 = Math.max(0, Math.floor((s.x - s.r) / 4)), qx1 = Math.min(qw - 1, Math.floor((s.x + s.r) / 4));
    const qy0 = Math.max(0, Math.floor((s.y - s.r) / 4)), qy1 = Math.min(qh - 1, Math.floor((s.y + s.r) / 4));
    const r2 = s.r * s.r;
    for (let qy = qy0; qy <= qy1; qy++) {
      const dy = qy * 4 + 2 - s.y;
      for (let qx = qx0; qx <= qx1; qx++) {
        const dx = qx * 4 + 2 - s.x;
        if (dx * dx + dy * dy <= r2) inside[qy * qw + qx] = 1;
      }
    }
  }
  for (let q = 0; q < qw * qh; q++) {
    const f = fog[q];
    if (!inside[q] && f !== FOG_LIVE) continue;        // far away and not live: nothing to do
    const live = inside[q] === 1 && sightAt({ inSensor: true, gas: gas[q], light: light[q], daylight }, sight);
    const next = live ? FOG_LIVE : (f === FOG_NEVER ? FOG_NEVER : FOG_SEEN);
    if (next !== f) { fog[q] = next; changed++; }
  }
  return changed;
}

/** Fog state of a cell (x, y in cells). */
export const fogAtCell = (fog, qw, x, y) => fog[(y >> 2) * qw + (x >> 2)];
