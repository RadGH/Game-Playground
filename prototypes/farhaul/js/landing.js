// Farhaul — where a new settler stands at the Landing, and where the Landing's board is. PURE (reads a Realm Kit realm:
// realm.startTown / settlements / groundAt / waterAt), so the page (js/world.js), the tests (the canyon test) and later
// the co-op server pick the same spots.
//
//   landingSpot(realm)            → [x, y, z] just outside the Landing's gate, on dry ground that isn't steep
//   landingTown(realm)            → the start town (Realm Kit's start-town slot; else the town nearest the middle)
//   boardSpot(realm, at)          → { at: [x, y, z], yaw } the town board beside the start spot, facing the road out
//   isGentle(realm, x, z, s?)     → dry ground with less than s m of rise over 2 m both ways

export function landingTown(realm) {
  const mid = realm.size / 2;
  const towns = (realm.settlements?.() || []).slice().sort((a, b) => Math.hypot(a.x - mid, a.z - mid) - Math.hypot(b.x - mid, b.z - mid));
  return realm.startTown?.() || towns[0] || null;
}

export function isGentle(realm, x, z, s = 0.8) {
  if (realm.waterAt(x, z) !== null) return false;
  const h = realm.groundAt(x, z);
  return Math.abs(realm.groundAt(x + 2, z) - h) + Math.abs(realm.groundAt(x, z + 2) - h) < s;
}

export function landingSpot(realm) {
  const mid = realm.size / 2, t = landingTown(realm);
  let x = mid, z = mid;
  if (t) {
    const g = t.gates?.[0];
    if (g) { const l = Math.hypot(g.ox || 0, g.oz || 0) || 1; x = g.x + (g.ox || 0) / l * 14; z = g.z + (g.oz || 0) / l * 14; }
    else { x = t.x + (t.R || 60) + 12; z = t.z; }
  }
  // spiral out to the first dry spot that isn't steep
  for (let r = 0; r < 600; r += 6) {
    for (let a = 0; a < (r ? 12 : 1); a++) {
      const px = x + Math.cos(a / 12 * Math.PI * 2) * r, pz = z + Math.sin(a / 12 * Math.PI * 2) * r;
      if (isGentle(realm, px, pz)) return [Math.round(px * 100) / 100, Math.round(realm.groundAt(px, pz) * 100) / 100, Math.round(pz * 100) / 100];
    }
  }
  return [x, realm.groundAt(x, z), z];
}

/**
 * H8: the Landing's garage pad (bought vehicles appear on it; recalled ones come here when you have no pad of your own) —
 * a 5.6 × 9.6 m spot near the start spot, dry, its corners within 0.9 m of its middle (the pad levels it), clear of the
 * start spot, the board, the town and the roads, its long side along the road out of the gate. → { at: [x, y, z], yaw }
 */
export function garageSpot(realm, at, board = null) {
  const t = landingTown(realm);
  let ox = 1, oz = 0;
  const g = t?.gates?.[0];
  if (g) { const l = Math.hypot(g.ox || 0, g.oz || 0) || 1; ox = (g.ox || 0) / l; oz = (g.oz || 0) / l; }
  const yaw = Math.atan2(ox, oz);                                // long side (local z) along the way out of the gate
  const c = Math.cos(yaw), s = Math.sin(yaw), net = { road: 1e9, roadTier: '', trail: 1e9, town: 0 };
  const fits = (x, z) => {
    const h = realm.groundAt(x, z);
    for (const [a, b] of [[-2.8, -4.8], [2.8, -4.8], [-2.8, 4.8], [2.8, 4.8], [0, 0], [0, 4.8], [0, -4.8]]) {
      const px = x + a * c + b * s, pz = z - a * s + b * c;
      if (realm.waterAt(px, pz) !== null || Math.abs(realm.groundAt(px, pz) - h) > 0.9) return false;
      if (realm.netAt) { realm.netAt(px, pz, net); if (net.road < 3 || net.town > 0) return false; }
    }
    if (t && Math.hypot(x - t.x, z - t.z) < (t.R || 60) + 6) return false;
    if (board && Math.hypot(x - board.at[0], z - board.at[2]) < 8) return false;
    return Math.hypot(x - at[0], z - at[2]) >= 9;
  };
  // across the way out from the board first, then rings out to 120 m
  for (let r = 12; r <= 120; r += 4) {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, x = at[0] + Math.cos(a) * r, z = at[2] + Math.sin(a) * r;
      if (fits(x, z)) return { at: [Math.round(x * 100) / 100, Math.round(realm.groundAt(x, z) * 100) / 100, Math.round(z * 100) / 100], yaw: Math.round(yaw * 1e4) / 1e4 };
    }
  }
  return { at: [at[0] + 10, at[1], at[2]], yaw: Math.round(yaw * 1e4) / 1e4 };
}

/** The board: 5 m to the side of the start spot (across the way out of the gate), facing the start spot. */
export function boardSpot(realm, at) {
  const t = landingTown(realm);
  let ox = 1, oz = 0;
  const g = t?.gates?.[0];
  if (g) { const l = Math.hypot(g.ox || 0, g.oz || 0) || 1; ox = (g.ox || 0) / l; oz = (g.oz || 0) / l; }
  // across the road: the gate's outward direction turned a quarter
  for (const side of [1, -1, 2, -2]) {
    const x = at[0] - oz * 5 * side, z = at[2] + ox * 5 * side;
    if (!isGentle(realm, x, z, 1.2)) continue;
    const yaw = Math.atan2(-(at[0] - x), -(at[2] - z));        // its front (−z) toward the start spot
    return { at: [Math.round(x * 100) / 100, Math.round(realm.groundAt(x, z) * 100) / 100, Math.round(z * 100) / 100], yaw };
  }
  return { at: [at[0] + 4, at[1], at[2]], yaw: -Math.PI / 2 };
}
