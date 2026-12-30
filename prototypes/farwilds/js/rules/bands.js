// Far Wilds — the rings of land and how dangerous a spot is. Pure. The ONE reader of data/bands.json.
// Danger comes from the distance to the start, never from a ring: a monster's level is 1 + (distance past the safe
// ground) / metresPerLevel, with no cap, so the last ring keeps getting harder the further you go.
//
//   REALM_SIZE, START                       the realm (20 km square since C1) and the start (its middle)
//   realmBrief(D)                           Realm Kit's brief: the rings become its zones (which lands grow where)
//   ringAt(D, d) / ringAtXZ(D, x, z)        the ring at a distance / a point → { id, name, about, from, to, index, … }
//   distanceOf(x, z)                        metres from the start
//   levelAt(T, d)                           the monster level at a distance (whole, ≥ 1)
//   levelSpread(T, d)                       → [lo, hi] the levels a pack here may have (shown on the map / HUD)

// C1 (2026-12-28): 20 km (was 12 km) so the three rings past the Far Wilds fit inside it — about 10 km from the start
// to each edge, 14 km to the corners. A realm over 12 km gets none of the Realm Kit's small-realm defaults, so
// realmBrief gives them itself (~1 km lands, mostly land, town gaps, gate roads).
export const REALM_SIZE = 20480;
export const START = Object.freeze([REALM_SIZE / 2, REALM_SIZE / 2]);

/** Metres from the start (the start village's middle once the realm is made; the realm's middle before that). */
export const distanceOf = (x, z, start = START) => Math.hypot(x - start[0], z - start[1]);

export function ringAt(D, d) {
  const R = D.bands.rings;
  let from = 0;
  for (let i = 0; i < R.length; i++) {
    const r = R[i];
    if (r.to == null || d < r.to) return { ...r, from, index: i };
    from = r.to;
  }
  const last = R[R.length - 1];
  return { ...last, from, index: R.length - 1 };
}
export const ringAtXZ = (D, x, z, start = START) => ringAt(D, distanceOf(x, z, start));

export function levelAt(T, d) {
  const past = Math.max(0, d - (T.safeRadius ?? 0));
  return Math.max(1, 1 + Math.floor(past / Math.max(1, T.metresPerLevel)));
}
export function levelSpread(T, d) { const L = levelAt(T, d); return [Math.max(1, L - 1), L + 1]; }

/** Realm Kit's brief for Far Wilds: a 12 km realm (the kit's small-realm defaults: ~1 km lands, mostly land, a calm
 *  middle), its zones made from our rings, a start village in the middle and no other towns yet (F1 adds them). */
export function realmBrief(D) {
  return {
    size: REALM_SIZE,
    // the Realm Kit's small-realm defaults, given here (a realm over 12 km does not get them by itself)
    regionSize: 1000, preset: 'inland', townGap: 1400, gateRoads: true,
    // C1: a ring with `alone` wears only its own lands (the Far Wilds' crystal fields and glowroot do not reach past it)
    zones: D.bands.rings.map(r => ({ id: r.id, label: r.name, ...(r.to != null ? { to: r.to } : {}), provinces: [...r.provinces], ...(r.only ? { only: [...r.only] } : {}), ...(r.alone ? { alone: true } : {}) })),
    calm: { r: [900, 2400] },
    // C4 (lead: lakes a flat turquoise): the Greenfold's meadows are dry enough that the Realm Kit made their lakes tropical
    // lagoons; here a lake in dry country is a clear lake (blue-green, deep blue in the middle), in wet country a lowland one
    lakeStyles: { dry: 'clear_lake' },
    // F1: `always` — Hearthstead stands on EVERY seed (a hilly middle is flattened for it: Realm Kit network.js)
    // F5: Hearthstead is the House Kit's hearth village, a hamlet (tier 1) that grows to tier 5 from the hero's projects
    // (js/rules/homestead.js; the town is planned again at its tier once the realm is made: js/client/homestead.js)
    start: { within: 700, preset: 'hearth-village', tier: 1, name: 'Hearthstead', always: true },
    towns: townsBrief(D),
    // R1 (reports 356, 366): a town keeps only its houses, streets, yards and props clear (grass and trees grow in between
    // and up to its edge), and a bridge end above the bank gets a ramp down to it
    townClearing: 'built', bridgeRamps: true,
  };
}

/** The towns of the outer rings (data/bands.json towns): Realm Kit places each kind inside its ring by fit and
 *  flattens the ground for it. Kinds not listed: none. */
export function townsBrief(D) {
  const out = { 'market-town': 0, 'farming-village': 0, 'frontier-outpost': 0, farmstead: 0 };
  // F5: a kind may stand in another House Kit preset at a tier (the Deepwood's farming villages are hearth villages at
  // tier 3: an old-world village, no fuel station)
  // C5: a row with `slot` is one more slot of its kind (Realm Kit 'kind#slot': the outer rings' forts), `culture` the
  // town's own House Kit culture (each ring's look), `bare` lets a bare land (salt, ash) take it
  for (const t of D.bands.towns || []) out[t.slot ? `${t.kind}#${t.slot}` : t.kind] = { count: t.count, zone: t.ring, ...(t.preset ? { preset: t.preset } : {}), ...(t.tier ? { tier: t.tier } : {}), ...(t.culture ? { culture: t.culture } : {}), ...(t.bare ? { bare: true } : {}) };
  return out;
}

/**
 * C4 (owner report: "I turned right and the map's arrow turned left"): the realm's walker yaw for a Far Wilds facing.
 * Far Wilds faces along (sin f, cos f) — f = 0 is south (+z); the Realm Kit walker along (-sin y, -cos y) — y = 0 is
 * north (-z) — so y = f + π. The game passed -f, which mirrored the arrow north-south: right turns showed as left.
 *   walkerYaw(f)  → the yaw for the Realm Kit walker (W.follow)
 *   mapHeading(f) → the arrow on the maps (Realm Kit you().yaw = -walker yaw: 0 = north, clockwise, 0..2π)
 */
export const walkerYaw = facing => (facing || 0) + Math.PI;
export const mapHeading = facing => { const a = -walkerYaw(facing) % (Math.PI * 2); return a < 0 ? a + Math.PI * 2 : a; };
