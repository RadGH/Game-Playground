// Far Wilds — the towns' people and where they stand (F1). Pure. The ONE reader of data/towns.json.
//
// Every town of the realm (Hearthstead + the towns of the outer rings, Realm Kit's records: { id, name, preset, x, z,
// yaw, R, gates }) gets the same posts: the three trainers, the smith, the innkeeper and the bounty board. Each post
// stands at a House Kit anchor of that town's own plan (housekit settlement.js planSettlement: lots + typed anchors in
// the town's frame), the first free one its data asks for; the plan's frame is turned onto the world exactly as Realm
// Kit draws the town (network.js townToWorld).
//
//   toWorld(t, lx, lz)                    → [x, z]   (the town's frame → the world)
//   townPosts(D, t, plan)                 → [{ id, post, kind, group?, name, x, z, facing }]   facing: Oathwild's (look along sin, cos)
//   townAt(towns, x, z, pad)              → the town (x, z) stands in, or null
//   placeOf({ towns, stones }, x, z, r)   → 'town' | 'waystone' | null   (where the loadout may change)
//   sellValue(sellPrice, rules, char, it) → gold the smith pays
export const toWorld = (t, lx, lz) => { const c = Math.cos(t.yaw || 0), s = Math.sin(t.yaw || 0); return [t.x + lx * c + lz * s, t.z - lx * s + lz * c]; };
/** A House Kit anchor's facing (it looks along −sin, −cos in the town's frame) → Oathwild's facing in the world. */
export function worldFacing(t, f) {
  const lx = -Math.sin(f), lz = -Math.cos(f), c = Math.cos(t.yaw || 0), s = Math.sin(t.yaw || 0);
  return Math.atan2(lx * c + lz * s, -lx * s + lz * c);
}

/** The nearest point of the town's streets to (lx, lz) (its own frame), or null. */
function nearestStreet(plan, lx, lz) {
  let best = null, bd = Infinity;
  for (const st of plan?.layout?.roads?.streets || []) {
    const P = st.pts || [];
    for (let i = 0; i + 1 < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const k = Math.max(0, Math.min(1, ((lx - ax) * dx + (lz - az) * dz) / L2)), px = ax + dx * k, pz = az + dz * k, d = Math.hypot(px - lx, pz - lz);
      if (d < bd) { bd = d; best = [px, pz]; }
    }
  }
  return best;
}

function findAnchor(plan, want, used) {
  const A = plan.anchors || [];
  for (const w of want) {
    const [k, v] = w.split(':');
    let hit = null;
    if (k === 'type') hit = A.find(a => a.type === v && !used.has(a.id));
    else if (k === 'id') hit = A.find(a => a.id.includes(v) && !used.has(a.id));
    else if (k === 'role' || k === 'lot' || k === 'kind') {
      // C5: `lot:` a lot whose id holds the word, `kind:` a lot whose building is that House Kit landmark
      const kindOf = l => (plan.desc?.houses || []).find(h => h.id === l.id)?.kind || null;
      const lots = (plan.lots || []).filter(l => (k === 'role' ? l.role === v : k === 'lot' ? l.id === v || l.id.includes(v) : kindOf(l) === v));
      for (const l of lots) { hit = A.find(a => a.lot === l.id && (a.type === 'door' || a.type === 'home') && !used.has(a.id)); if (hit) break; }
    }
    if (hit) return hit;
  }
  return null;
}

export function townPosts(D, t, plan) {
  const used = new Set(), out = [];
  let square = null;
  for (const post of D.towns.posts) {
    const a = plan ? findAnchor(plan, post.anchor, used) : null;
    let lx, lz, f;
    if (a) {
      used.add(a.id);
      // at a door: a step out toward the street (anchors' own facings are not reliable enough to step along)
      lx = a.at[0]; lz = a.at[1]; f = 0;
      const st0 = (a.type === 'door' || a.type === 'home') && nearestStreet(plan, lx, lz);
      if (st0) { const d = Math.hypot(st0[0] - lx, st0[1] - lz); if (d > 2) { lx += (st0[0] - lx) / d * 1.8; lz += (st0[1] - lz) / d * 1.8; } }
    } else {
      // no anchor of its kinds: round the board (or the town's middle) a few steps apart
      const k = out.length, b = square || [0, 0];
      lx = b[0] + Math.cos(k * 1.3) * 4; lz = b[1] + Math.sin(k * 1.3) * 4; f = k * 1.3 + Math.PI;
    }
    if (post.kind === 'board') square = [lx, lz];
    // people face the street (the open side, where a hero comes from): an anchor's own facing often looks at its building
    const st = nearestStreet(plan, lx, lz);
    const toward = st && Math.hypot(st[0] - lx, st[1] - lz) > 0.8 ? st : [0, 0];
    if (Math.hypot(toward[0] - lx, toward[1] - lz) > 0.5) f = Math.atan2(-(toward[0] - lx), -(toward[1] - lz));
    const [x, z] = toWorld(t, lx, lz);
    out.push({ id: `${t.id}:${post.id}`, post: post.id, kind: post.kind, group: post.group || null, name: post.name, body: post.body || null,
      x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, facing: worldFacing(t, f), anchor: a?.id || null });
  }
  return out;
}

export function townAt(towns, x, z, pad = 10) {
  for (const t of towns) if (Math.hypot(x - t.x, z - t.z) < (t.R || 90) + pad) return t;
  return null;
}

export function placeOf({ towns = [], stones = [], lit = [] }, x, z, r = 6) {
  if (townAt(towns, x, z)) return 'town';
  if (stones.some(s => lit.includes(s.id) && Math.hypot(s.x - x, s.z - z) <= r)) return 'waystone';
  return null;
}

export function sellValue(sellPrice, rules, char, it) {
  try { return Math.max(1, Math.round(sellPrice(rules, char, it))); } catch { return 1; }
}
