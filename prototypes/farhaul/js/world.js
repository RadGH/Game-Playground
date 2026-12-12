// Farhaul — the realm on screen: Realm Kit's createRealmView (realmkit/js/view.js: the world to the horizon, towns,
// Tree Kit trees with felling, Biome Kit grass and rocks, the walker, the corner map and the full map) with the game's
// choices — the realm's size, the settler's look, the walker's speeds from tuning, no travel from the map — and the
// start spot.
//
//   const world = await createWorld({ canvas, seed, treeEdits, groundEdits, tune, onStage, onMapGo, onMapClose })
//                                groundEdits: the save's roads and pads as Realm Kit records (js/sim/roads.js editsJSON),
//                                laid before the ground is built
//   world.syncEdits(list)        the sim's edits list into realm.edits (only what changed: H5)
//   everything createRealmView gives (realm, ctl, trees, detail, towns, maps, hero, edits, ready, frame, placeWalker,
//   addColliders, screenshot…), plus:
//   world.landingFace(at)        → [x, z] the Landing's middle when `at` is within 400 m of it (face the town), else null
//   world.landing()              → [x, y, z] the start spot: just outside the Landing's gate (Realm Kit's start-town slot,
//                                  within 300 m of the middle — H0)
//   world.board()                → { at, yaw } the spot beside the start (H3's board; since H10 the boards stand in the towns,
//                                  js/places.js, and only the garage pad's pick still avoids this spot)
//   world.garage()               → { at, yaw } H8: the Landing's garage pad (bought vehicles, recalls with no pad of yours)
//   world.swingBody(x, z)        the settler turns to (x, z) and swings (the chop / pick swing)
//   world.setSpeeds()            the walker's speeds again from tuning (the tuning panel)
import { createRealmView, STAGES as RK_STAGES } from '../../../realmkit/js/view.js';
import { landingSpot, boardSpot, garageSpot } from './landing.js';

/** The realm's size in metres (8 km since H0): set in js/sim/world.js, so the worker and a co-op server read the same. */
import { REALM_SIZE } from './sim/world.js';
import { EDITS_FORMAT } from './sim/roads.js';
export { REALM_SIZE };
/** The realm's brief (js/brief.js): the Landing is House Kit's frontier town (H10), the villages and the outer-ring camp grow. */
import { REALM_BRIEF } from './brief.js';
export { REALM_BRIEF };

/** The settler's look: a plain work suit (coveralls, gloves, boots) with a wood axe. No medieval gear (design §0). */
export const SETTLER_LOOK = { body: 'male', items: ['farm_coveralls', 'farm_coverall_gloves', 'farm_coverall_legs', 'farm_black_boots', 'tool_axe'] };

export const STAGES = { ...RK_STAGES, traveller: 'Your settler' };

export async function createWorld({ canvas, seed, treeEdits = null, groundEdits = null, tune, quality = null, onStage = () => {}, onMapGo = () => {}, onMapClose = () => {} }) {
  const speeds = () => ({ run: tune('walk.runSpeed'), walk: tune('walk.walkSpeed') });
  const view = await createRealmView({ canvas, seed, brief: REALM_BRIEF, quality, treeEdits, groundEdits, hero: { look: SETTLER_LOOK }, speeds: speeds(), travel: false, onStage, onMapGo, onMapClose });
  const { realm } = view;

  /** Just outside the Landing's gate (Realm Kit's start-town slot; else the town nearest the middle), on dry, gentle ground. */
  const landing = () => landingSpot(realm);
  const board = () => boardSpot(realm, landing());
  const garage = () => garageSpot(realm, landing(), board());

  /** Where the Landing's middle is ([x, z]) when `at` is near it (within 400 m), so the settler starts facing the town. */
  function landingFace(at) {
    const t = realm.startTown?.(); if (!t) return null;
    return Math.hypot(t.x - at[0], t.z - at[2]) < 400 ? [t.x, t.z] : null;
  }

  /** H5: the sim's roads and pads (Realm Kit records, js/sim/roads.js editList) into realm.edits — only what changed,
   *  in the sim's order (the newest change on top), so each change rebuilds only its own ground. */
  function syncEdits(list) {
    const E = realm.edits, want = new Map(list.map(r => [r.id, JSON.stringify(r)]));
    const have = E.list();
    // many at once (H12: a world's nodes arrive with it): one load and one rebuild, not one per record
    if (list.filter(r => !have.some(h => h.id === r.id)).length > 4) { E.load({ format: EDITS_FORMAT, edits: list }); return; }
    for (const r of have) if (want.get(r.id) !== JSON.stringify(r)) E.remove(r.id);
    const kept = new Set(E.list().map(r => r.id));
    for (const r of list) if (!kept.has(r.id)) E.add(r);
  }

  return Object.assign(view, { syncEdits, landing, board, garage, landingFace, swingBody: view.swing, setSpeeds: () => view.ctl.setSpeeds(speeds()) });
}
