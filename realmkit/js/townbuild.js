// Realm Kit — the towns and bridges laid out for drawing (W3 / S3), in the workers. Pure (no three.js).
//
//   townShapes(realm, id)            the stand-ins seen from afar: per house its footprint, wall top, roof rise and colours
//   townPlan(realm, id, quality)     the House Kit layout of one town, kept in this worker → { batches, boxes }
//   townBatch(realm, id, k)          batch k of its parts (houses + world pieces, ~1,500 parts: each decodes in a few ms
//                                    on the page, so receiving a market town never holds a frame)
//   bridgeParts(realm, i, quality)   one bridge's House Kit parts (world coordinates) + its colliders
// H9 (2026-12-12): a growing town (a House Kit preset with tiers, e.g. frontier-town — the Landing) is planned at a tier:
// the call's tier, else the town record's (brief.start.tier), else the preset's default; sites: true adds the next tier's
// buildings as building sites (townPlan lists them; the page draws them at a stage: towns3d setStage).
//
// A town is planned in its own flat frame (the House Kit preset's x / z) on its plateau: the networks stage flattened the
// ground inside the town's radius to its level exactly (js/network.js), so the plan stands on the drawn ground; the page
// places the frame at the town's middle, turned by its yaw (THREE rotation.y = yaw maps the frame onto the world the
// same way js/network.js townToWorld does).
import { planSettlement } from '../../housekit/js/settlement.js';
import { describeLayout } from '../../housekit/js/layout.js';
import { describeBridgeRamp } from '../../housekit/js/bridges.js';
import { HK_PRESETS } from './network.js';
import { HK_STYLES as STYLES, townSeed } from './towngrounds.js';
export { townSeed };

const BATCH_PARTS = 1500;
const plans = new Map();               // town id → { P, batches } (the last few)

function planOf(realm, id, quality = 'medium', tier = null, sites = false) {
  const key = id + '|' + quality + '|' + (tier ?? '') + '|' + (sites ? 1 : 0);
  if (plans.has(key)) return plans.get(key);
  const t = realm.net.towns.find(o => o.id === id);
  if (!t) throw new Error('realmkit: no town ' + id);
  // C5 (Far Wilds): a town placed with its own culture (brief.towns spec `culture` → record `look`) is planned in it
  const P = planSettlement(t.preset, STYLES, HK_PRESETS, { seed: townSeed(realm, t), quality, groundAt: () => t.level, tier: tier ?? t.tier ?? null, sites: !!sites, ...(t.look ? { culture: t.look } : {}) });
  // batches: whole houses (a house's parts stay together: they share its frame), then the world pieces in runs
  const batches = []; let cur = [], n = 0;
  const flush = () => { if (cur.length) batches.push(cur); cur = []; n = 0; };
  P.layout.houses.forEach((h, i) => {
    const H = h.house;
    cur.push({ house: { id: H.id, at: H.at, facing: H.facing, floorY: H.floorY, baseY: H.baseY, w: H.w, d: H.d, cells: H.cells, storeys: H.storeys, style: H.style, ...(H.frontier ? { frontier: H.frontier } : {}), ...(H.site ? { site: true } : {}), tag: i + 1 }, parts: h.parts });
    n += h.parts.length; if (n > BATCH_PARTS) flush();
  });
  for (let k = 0; k < P.layout.world.length; k += 400) { cur.push({ world: P.layout.world.slice(k, k + 400) }); n += 400; if (n > BATCH_PARTS) flush(); }
  flush();
  const rec = { t, P, batches };
  plans.set(key, rec);
  if (plans.size > 4) plans.delete(plans.keys().next().value);
  return rec;
}

export function townPlan(realm, id, quality, tier = null, sites = false) {
  const { P, batches } = planOf(realm, id, quality, tier, sites);
  const boxes = P.layout.boxes.map(b => ({ kind: b.kind, at: b.at, w: b.w, d: b.d, yaw: b.yaw || 0, y0: b.y0, y1: b.y1, ...(b.r ? { r: b.r } : {}), ...(b.under ? { under: true } : {}) }));
  return { batches: batches.length, boxes, houses: P.layout.houses.length, tier: P.tier, tiers: P.tiers, sites: P.sites };
}
export function townBatch(realm, id, k, quality, tier = null, sites = false) { return planOf(realm, id, quality, tier, sites).batches[k] || []; }

const WALL = { stone: '#b2aa9a', timber: '#c9b58f', brick: '#a8644c', plaster: '#d6ccb6' };
const ROOF = { shingles: '#7a6250', thatch: '#b39c62', slate: '#5e6672', tiles: '#a65f45', clay: '#a65f45', 'red-tiles': '#a65f45', planks: '#7d664c', turf: '#6f7c4a' };
/** The stand-ins of one town (world coordinates): a box and a roof per house, in their colours. */
export function townShapes(realm, id, tier = null) {
  const { t, P } = planOf(realm, id, 'low', tier);
  const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
  const out = [];
  for (const h of P.layout.houses) {
    const H = h.house, look = h.look || {};
    if (H.site) continue;                                          // (a building site has no stand-in)
    const wallTop = H.floorY + (H.storeys || 1) * (STYLES.cell || 3);
    const ridge = h.parts.filter(p => p.tag === 'ridge' || p.tag === 'roof').reduce((m, p) => Math.max(m, p.p?.[1] ?? 0), wallTop);
    const x = t.x + H.at[0] * c + H.at[1] * s, z = t.z - H.at[0] * s + H.at[1] * c;
    const roofCol = ROOF[look.roof] || (/thatch/.test(look.roof || '') ? ROOF.thatch : /slate/.test(look.roof || '') ? ROOF.slate : ROOF.shingles);
    out.push({ x: +x.toFixed(2), z: +z.toFixed(2), yaw: +(H.facing + t.yaw).toFixed(4), w: H.w, d: H.d, y0: +(H.baseY ?? H.floorY - 0.3).toFixed(2), y1: +wallTop.toFixed(2),
      rise: +Math.max(0.6, Math.min(Math.min(H.w, H.d) * 0.6, ridge - wallTop)).toFixed(2), wall: look.plaster || WALL[look.family] || WALL.plaster, roof: roofCol });
  }
  return out;
}

/** One bridge's House Kit parts (world coordinates) and colliders. */
export function bridgeParts(realm, i, quality = 'medium') {
  const b = realm.net.bridges[i];
  const L = describeLayout({ seed: b.spec.seed || 1, bridges: [b.spec], quality }, STYLES, { quality });
  // brief.bridgeRamps: a ramp at each end that stands above the bank (js/decks.js, the same line the walkers use)
  const ramps = realm.brief.bridgeRamps ? realm.decks.ramps(i).flatMap(r => describeBridgeRamp(r, { timber: !/stone|viaduct|arch|humpback|culvert|road/.test(b.kind) })) : [];
  return { world: ramps.length ? [...L.world, ...ramps] : L.world, boxes: L.boxes.map(x => ({ kind: x.kind, at: x.at, w: x.w, d: x.d, yaw: x.yaw || 0, y0: x.y0, y1: x.y1, ...(x.under ? { under: true } : {}) })), deck: L.bridges?.[0]?.deck || null };
}
