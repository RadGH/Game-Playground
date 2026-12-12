// Farhaul — where each town's board and services stand (H10). PURE (reads a Realm Kit realm and the House Kit presets), so
// the page, the worker's sim (state.world.places), the Node tests and later the co-op server agree.
//
//   const places = await townPlaces(realm, data)   → { [townId]: { kind, name, realmId, x, z, level, yaw, R, preset,
//                                                       board: [x, y, z], boardYaw, services: { [serviceId]: [x, y, z] } } }
//   The Landing's id is 'landing' (the realm's start town); the others keep the realm's ids (town2 …). A town grows only when
//   its preset is one of data/towns.json kinds (frontier-town → landing, farming-village → village, frontier-camp → outpost);
//   farmsteads are left out.
//   Board: the House Kit lot named by the kind's `board` — its notice anchor (else its door), a metre toward the wall, facing
//   the street. A service: its lot's door anchor (its `prop`'s spot for the bike rack). Every lot of every tier is planned
//   (the preset's top tier), so a site's service has its spot before it is built.
import { planSettlement } from '../../../housekit/js/settlement.js';
import { loadJSON } from '../../../realmkit/js/provinces.js';
import { townToWorld } from '../../../realmkit/js/network.js';

const STYLES = await loadJSON(new URL('../../../housekit/data/styles.json', import.meta.url));
const PRESETS = await loadJSON(new URL('../../../housekit/data/settlements.json', import.meta.url));
const plans = new Map();
const r2 = v => Math.round(v * 100) / 100;

/** The kind of town (data/towns.json kinds) a realm town is, or null. */
export function kindOfTown(data, t) {
  for (const [k, K] of Object.entries(data.towns.kinds)) if (K.preset === t.preset && (k !== 'landing' || t.start)) return k;
  return null;
}

/** A House Kit plan of a preset at its top tier (all lots and anchors; the same for every seed — only the looks change). */
function planOf(preset) {
  if (!plans.has(preset)) plans.set(preset, planSettlement(preset, STYLES, PRESETS, { seed: 1, tier: PRESETS.presets[preset].tiers || null }));
  return plans.get(preset);
}

/** One town's places. */
export function townPlace(realm, data, t, kind) {
  const K = data.towns.kinds[kind], P = planOf(t.preset);
  const world = (lx, lz) => { const [x, z] = townToWorld(t, lx, lz); return [r2(x), r2(t.level), r2(z)]; };
  const lotOf = id => P.lots.find(l => l.id === id);
  const door = id => P.anchors.find(a => a.lot === id && a.type === 'door') || P.anchors.find(a => a.lot === id);
  // the board: the notice anchor of its lot, a metre toward the wall, facing out (the lot's front: −sin f, −cos f)
  const bl = lotOf(K.board), na = P.anchors.find(a => a.lot === K.board && a.type === 'notice') || door(K.board);
  const f = bl.facing || 0, dx = -Math.sin(f), dz = -Math.cos(f);
  const board = world(na.at[0] - dx * 1.0, na.at[1] - dz * 1.0);
  const [ox, oz] = townToWorld(t, 0, 0), [fx, fz] = townToWorld(t, dx, dz);
  const boardYaw = Math.round(Math.atan2(-(fx - ox), -(fz - oz)) * 1e4) / 1e4;
  const services = {};
  for (const tier of K.tiers) for (const s of tier.services || []) {
    const S = data.towns.services[s];
    if (S.prop) { const pr = P.desc.props.find(p => p.kind === S.prop); if (pr) services[s] = world(pr.at[0], pr.at[1]); continue; }
    const a = door(S.lot); if (a) services[s] = world(a.at[0], a.at[1]);
  }
  return { kind, name: kind === 'landing' ? (t.name || K.name) : null, realmId: t.id, x: t.x, z: t.z, level: t.level, yaw: t.yaw, R: t.R, preset: t.preset, board, boardYaw, services };
}

/** Every growing town of the realm → places (names from the realm's features when it has them). */
export function townPlaces(realm, data) {
  const out = {};
  const names = new Map((realm.features || []).filter(f => f.kind === 'town').map(f => [f.id, f.name]));
  for (const t of realm.settlements?.() || []) {
    const kind = kindOfTown(data, t); if (!kind) continue;
    const id = kind === 'landing' ? 'landing' : t.id;
    if (out[id]) continue;
    out[id] = townPlace(realm, data, t, kind);
    out[id].name ||= names.get(t.id) || t.name || data.towns.kinds[kind].name;
  }
  return out;
}
