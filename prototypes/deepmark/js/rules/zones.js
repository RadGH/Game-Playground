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
export function dungeonOf(D, zoneId, n = 0) { return (zoneOf(D, zoneId) || hubOf(D, zoneId))?.dungeons?.[n] || null; }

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

// ---------------------------------------------------------------- hubs, places and what is open (round D4)

/** A hub (a town) by id: { id, name, dungeons, act, actName } or null. */
export function hubOf(D, id) {
  for (const act of D.world.acts) if (act.hub?.id === id) return { ...act.hub, act: act.id, actName: act.name };
  return null;
}
/** A zone, or a hub seen as a place (its own dungeons; index = its act's first zone), or null. */
export function placeOf(D, id) {
  const z = zoneOf(D, id); if (z) return z;
  const h = hubOf(D, id); if (!h) return null;
  const first = zoneList(D).find(q => q.act === h.act);
  return { id: h.id, name: h.name, levels: h.dungeons?.[0]?.levels || first?.levels || [1, 1], dungeons: h.dungeons || [], act: h.act, actName: h.actName, index: first?.index ?? 0, hub: true };
}
/** The zones / hubs whose dungeon this hero has cleared at least once (char.dm.trip.cleared). */
export const clearedOf = char => char?.dm?.trip?.cleared || {};
/** The zones whose named elite this hero has slain (char.dm.trip.slain, round D5). */
export const slainOf = char => char?.dm?.trip?.slain || {};
/** Note a named elite's fall in a zone (round D5: it opens the next zone and counts for a quest, early or not). */
export function noteSlain(char, zoneId, name = null) {
  const t = (char.dm ||= {}).trip ||= {};
  (t.slain ||= {})[zoneId] = name || true;
}
/**
 * A zone's state for this hero: 'open' | 'closed' (its `opens` rule not met yet: `why` says what opens it) |
 * 'planned' (a later round). Hubs and zones without a rule are open.
 */
export function zoneState(D, char, id) {
  const z = zoneOf(D, id);
  if (!z) return { state: hubOf(D, id) ? 'open' : 'planned', why: null };
  if (z.planned) return { state: 'planned', why: 'Not open yet: a later part of the journey.' };
  if (z.opens?.cleared && !clearedOf(char)[z.opens.cleared]) return { state: 'closed', why: z.opens.why || 'Not open yet.' };
  if (z.opens?.slain && !slainOf(char)[z.opens.slain]) return { state: 'closed', why: z.opens.why || 'Not open yet.' };
  return { state: 'open', why: null };
}
/** The act's map for this hero: its hub and zones in order, each with its state and dungeons (the world map window). */
export function actMap(D, char, actId = D.world.acts[0].id) {
  const act = D.world.acts.find(a => a.id === actId);
  const cleared = clearedOf(char), ways = char?.dm?.trip?.waystones || [];
  const dung = (ownerId, rows) => (rows || []).map((d, n) => ({ ...d, n, cleared: !!cleared[ownerId] && n === 0, later: !!d.next }));
  return {
    id: act.id, name: act.name, levels: act.levels,
    hub: { id: act.hub.id, name: act.hub.name, state: 'open', waystone: true, dungeons: dung(act.hub.id, act.hub.dungeons) },
    zones: (act.zones || []).map(z => ({ id: z.id, name: z.name, levels: z.levels, biome: z.biome, ...zoneState(D, char, z.id), waystone: ways.includes(z.id), dungeons: dung(z.id, z.dungeons) })),
  };
}
