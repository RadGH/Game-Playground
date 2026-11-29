// Radar jamming (owner report #119): army jammers — the Jammer Truck and the fixed Jamming Mast — cover the minimap
// and the mission map with static over a circle round them (`jamRadius` in data/enemies.json). Inside it, enemies
// don't show on the map. Read from the kinds data and the enemy list only, so a co-op copy of the mission (which
// carries kinds and positions, not sim flags) draws the same fields. Lock-jamming stays in mission.js (S.jammedAt).

/** Every live jamming field: [{ x, z, r, id }]. */
export function jamFields(S) {
  const out = [];
  for (const e of S.enemies || []) {
    if (e.dead || e.hidden || e.state === 'warn') continue;
    const r = S.kinds?.[e.kind]?.jamRadius; if (r) out.push({ x: e.x, z: e.z, r, id: e.id });
  }
  return out;
}

/** Is this spot inside any field? */
export const inJam = (fields, x, z) => fields.some(f => (f.x - x) ** 2 + (f.z - z) ** 2 < f.r * f.r);
