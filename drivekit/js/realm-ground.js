// Drive Kit — what a Realm Kit realm gives the fleet (H6), without three.js or the page (the score tool runs it in Node):
//   realmSurface(realm) → (x, z) → 'paved' | 'gravel' | 'dirt' | 'grass' | 'mud' | 'sand' | 'rock' | 'snow' | a game's word
//     1. a player road / pad (Realm Kit's edits layer, realm.edits.surfaceAt — H5: its meta.surface)
//     2. a generated road by tier (Realm Kit draws them as bare worked earth: highways, graded wide, gravel; roads and
//        tracks dirt), a trail (dirt); a town's plateau is its land (the streets are House Kit pieces on top, drawn
//        over grass — not a surface of the ground)
//     3. the land: its strongest ground layer (grass and forest floor = grass, dirt, sand, mud, sandstone and rock = rock,
//        snow); shallow water over the ground = mud
//   realmRoads(realm) → { nearest(x, z, within) → { x, z, yaw, tier } | null }   the nearest point on a road's centre line
//     (generated roads and tracks, then the player's road edits; trails are not roads)
//   realmReachable(realm) → (x, z) → bool    the last-safe-spot rule "a way out": within 150 m of a road or a trail
export const ROAD_SURFACE = { highway: 'gravel', road: 'dirt', track: 'dirt' };
const LAYER_SURFACE = ['grass', 'grass', 'dirt', 'sand', 'mud', 'rock', 'rock', 'snow'];

export function realmSurface(realm) {
  const net = { road: 1e9, roadTier: '', trail: 1e9, town: 0 };
  const so = realm.newSurfaceOut ? realm.newSurfaceOut() : null;
  return (x, z) => {
    const e = realm.edits?.surfaceAt?.(x, z);
    if (e) return e;
    if (realm.netAt) {
      realm.netAt(x, z, net);
      if (net.road < 0) return ROAD_SURFACE[net.roadTier] || 'dirt';
      if (net.trail < 0) return 'dirt';
    }
    if (!so) return 'grass';
    const h = realm.groundAt(x, z);
    realm.surfaceAt(x, z, h, 0, so);
    if (so.water > h + 0.05) return 'mud';
    let k = 0; for (let i = 1; i < 8; i++) if (so.w[i] > so.w[k]) k = i;
    return LAYER_SURFACE[k];
  };
}

/** Nearest point on a polyline list: lines = [{ pts, stride, tier }]. */
function nearestOn(lines, x, z, within) {
  let best = null, bd = within;
  for (const L of lines) {
    const p = L.pts, s = L.stride, n = p.length / s;
    if (L.box && (x < L.box[0] - bd || x > L.box[2] + bd || z < L.box[1] - bd || z > L.box[3] + bd)) continue;
    for (let i = 0; i + 1 < n; i++) {
      const ax = p[i * s], az = p[i * s + 1], bx = p[(i + 1) * s], bz = p[(i + 1) * s + 1];
      if (Math.min(ax, bx) - bd > x || Math.max(ax, bx) + bd < x || Math.min(az, bz) - bd > z || Math.max(az, bz) + bd < z) continue;
      const dx = bx - ax, dz = bz - az, ll = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz, yaw: Math.atan2(dx, dz), tier: L.tier, d }; }
    }
  }
  return best;
}
const boxOf = (p, s) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += s) { a = Math.min(a, p[i]); b = Math.min(b, p[i + 1]); c = Math.max(c, p[i]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };

export function realmRoads(realm) {
  let gen = null, editsV = -1, edits = [];
  const generated = () => (gen ||= (realm.roads?.() || []).map(r => ({ pts: r.pts, stride: 4, tier: r.tier, box: boxOf(r.pts, 4) })));
  const player = () => {
    const E = realm.edits; if (!E) return [];
    if (E.version !== editsV) { editsV = E.version; edits = E.list().filter(r => r.kind === 'road').map(r => ({ pts: r.pts, stride: 3, tier: r.meta?.surface || 'player', box: boxOf(r.pts, 3) })); }
    return edits;
  };
  return { nearest: (x, z, within = 400) => nearestOn([...generated(), ...player()], x, z, within) };
}

export function realmReachable(realm, reach = 150) {
  const net = { road: 1e9, roadTier: '', trail: 1e9, town: 0 };
  const roads = realmRoads(realm);
  return (x, z) => {
    if (realm.netAt) { realm.netAt(x, z, net); if (net.road < reach || net.trail < reach || net.town > 0) return true; }
    return !!roads.nearest(x, z, reach);
  };
}
