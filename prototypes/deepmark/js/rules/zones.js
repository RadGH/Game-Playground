// Deepmark — the linear world map and its level scaling (data/world.json). Pure. The ONE reader of world.json.
// Acts in a row, each a chain of zones with rising levels and a town hub at its start; every zone has generated
// dungeons. Monster levels come from WHERE you are, never from the hero (an old zone stays easy, a new one is a step
// up). The endless depths (PLAN §5) scale with no ceiling from the same numbers.
//
//   zoneList(D)                  → every zone in play order, with its act ({ id, name, levels, act, index })
//   zoneOf(D, id) / nextZone(D, id)
//   dungeonOf(D, zoneId, n)      → the zone's n-th dungeon row { template, levels, floors, rooms, actBoss }
//   floorLevels([lo, hi], floors) → the monster level of each floor (rising, first = lo, last = hi)
//   depthScale(D, depth)         → { level, hp, dmg, ilvl } for the endless depths (depth 1, 2, 3 … without end)
//   levelAt(D, zoneId, share)    → a zone's monster level part of the way (0..1) through it

export function zoneList(D) {
  const out = [];
  for (const act of D.world.acts) for (const z of act.zones || []) out.push({ ...z, act: act.id, actName: act.name, index: out.length });
  return out;
}
export const zoneOf = (D, id) => zoneList(D).find(z => z.id === id) || null;
export function nextZone(D, id) { const L = zoneList(D), i = L.findIndex(z => z.id === id); return i >= 0 ? L[i + 1] || null : null; }
export function dungeonOf(D, zoneId, n = 0) { return zoneOf(D, zoneId)?.dungeons?.[n] || null; }

export function floorLevels([lo, hi], floors) {
  if (floors <= 1) return [hi];
  return Array.from({ length: floors }, (_, i) => Math.round(lo + (hi - lo) * i / (floors - 1)));
}

export function levelAt(D, zoneId, share = 0) {
  const z = zoneOf(D, zoneId);
  if (!z) return 1;
  const k = Math.max(0, Math.min(1, share));
  return Math.round(z.levels[0] + (z.levels[1] - z.levels[0]) * k);
}

/** The endless depths: each depth one level deeper, health and damage a share higher on top, loot one item level up. */
export function depthScale(D, depth) {
  const E = D.world.endless, d = Math.max(1, Math.floor(depth));
  return {
    level: E.baseLevel + E.perDepth.level * (d - 1),
    hp: 1 + E.perDepth.hp * (d - 1),
    dmg: 1 + E.perDepth.dmg * (d - 1),
    ilvl: E.baseLevel + E.perDepth.ilvl * (d - 1),
  };
}
