// Deepmark — the linear world map and its level scaling (data/world.json). Pure. The ONE reader of world.json.
// Acts in a row, each a chain of zones with rising levels and a town hub at its start; every zone has generated
// dungeons. Monster levels come from WHERE you are, never from the hero (an old zone stays easy, a new one is a step
// up). The endless depths (PLAN §5) scale with no ceiling from the same numbers.
//
//   zoneList(D)                  → every zone in play order, with its act ({ id, name, levels, act, index })
//   zoneOf(D, id) / nextZone(D, id)
//   dungeonOf(D, zoneId, n)      → the zone's n-th dungeon row { template, levels, floors, rooms, actBoss }
//   floorLevels([lo, hi], floors) → the monster level of each floor (rising, first = lo, last = hi)
//   depthScale(D, depth)         → the endless depths' scaling (js/rules/deep.js, round D8)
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
  // each floor at least a level over the one above (round D8: the Dungeon Kit puts a floor's deeper rooms one level up, so
  // a next floor at the same level dipped and failed the kit's curve check — ?depth=odd never built)
  const out = [];
  for (let i = 0; i < floors; i++) out.push(Math.max(i ? out[i - 1] + 1 : lo, Math.round(lo + (hi - lo) * i / (floors - 1))));
  return out;
}

export function levelAt(D, zoneId, share = 0) {
  const z = zoneOf(D, zoneId);
  if (!z) return 1;
  const k = Math.max(0, Math.min(1, share));
  return Math.round(z.levels[0] + (z.levels[1] - z.levels[0]) * k);
}

/** The endless depths (round D8: js/rules/deep.js). */
export { depthScale } from './deep.js';

// ---------------------------------------------------------------- hubs, places and what is open (round D4)

/** A hub (a town) by id: { id, name, dungeons, act, actName } or null. */
export function hubOf(D, id) {
  for (const act of D.world.acts) if (act.hub?.id === id) return { ...act.hub, act: act.id, actName: act.name, planned: !!act.planned };
  return null;
}
/**
 * The town a place belongs to (round D9: a second act, a second town): a zone's act's hub, a hub itself; the Endless Deep
 * and anything unknown belong to the first act's town (Ione waits at Millbridge's waystone). Where you walk back to, wake
 * after a fall, and what the menu's "Return to …" names.
 */
export function homeOf(D, placeId) {
  const z = zoneOf(D, placeId);
  const act = z ? D.world.acts.find(a => a.id === z.act) : D.world.acts.find(a => a.hub?.id === placeId);
  return (act || D.world.acts[0]).hub.id;
}
/** Is this zone the first of its act (its west end is its town's road)? */
export function firstOfAct(D, zoneId) {
  const z = zoneOf(D, zoneId); if (!z) return false;
  return D.world.acts.find(a => a.id === z.act)?.zones?.[0]?.id === zoneId;
}
/** The acts a hero can look at on the world map (not a later round's), in order. */
export const actsShown = D => D.world.acts.filter(a => !a.planned);
/** The act a place belongs to (its zone's, its hub's; else the first). */
export function actOf(D, placeId) {
  const z = zoneOf(D, placeId); if (z) return z.act;
  return (D.world.acts.find(a => a.hub?.id === placeId) || D.world.acts[0]).id;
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
  if (!z) {
    // a hub (round D9: Stonecross opens once Lord Hadric falls — `opens` like a zone's)
    const h = hubOf(D, id);
    if (!h) return { state: 'planned', why: null };
    if (h.planned) return { state: 'planned', why: 'Not open yet: a later part of the journey.' };
    if (h.opens?.cleared && !clearedOf(char)[h.opens.cleared]) return { state: 'closed', why: h.opens.why || 'Not open yet.' };
    return { state: 'open', why: null };
  }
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
    hub: { id: act.hub.id, name: act.hub.name, ...zoneState(D, char, act.hub.id), waystone: act.hub.id === D.world.acts[0].hub.id || ways.includes(act.hub.id), dungeons: dung(act.hub.id, act.hub.dungeons) },
    zones: (act.zones || []).map(z => ({ id: z.id, name: z.name, levels: z.levels, biome: z.biome, ...zoneState(D, char, z.id), waystone: ways.includes(z.id), dungeons: dung(z.id, z.dungeons) })),
  };
}
